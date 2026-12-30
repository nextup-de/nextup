# Runbook — NextUp stacks on the shared Hetzner box

Stage 1, step 3 of `docs/plans/2026-09-27_platform.md`. The box is `178.104.253.90` (`ssh hetzner`). It also
runs about 30 other sites, so it holds **demo data only**. This folder moves to `nextup-infra` as
`hosts/sellux-box/` later.

## How it fits together

```
internet ──443──▶ nginx + certbot (host, shared with the other sites)
                    │  acme.sellux.ch   → 127.0.0.1:3101
                    │  globex.sellux.ch → 127.0.0.1:3111
                    ▼
             stack nextup-<slug>: caddy (:80, plain http) → app → db   (+ mailpit, n8n)
```

- **Each stack is its own compose project:** separate network, volumes and secrets. Only its Caddy
  is published, and only on the loopback.
- **The rest of the stack is internal:** Postgres, mailpit and n8n are never on a public port.
  The one way in to n8n is its production webhooks, through the stack's Caddy, and only with
  `N8N_WEBHOOKS=public` in the stack's `.env` ("n8n webhooks for a company stack" below).
- **Client IPs:** nginx sets `X-Forwarded-For` to the client IP. Caddy trusts that hop
  (`TRUSTED_PROXIES=private_ranges`), so the app's rate limiter sees the real client.

## Where things are on the server

| Path | What |
|---|---|
| `~/nextup/stack/` | this repo's `stack/` folder, copied with `git archive` (no secrets) |
| `~/nextup/instances/<slug>/.env` | the stack's secrets, mode 600. **Never copy or commit.** |
| `~/nextup/nginx/nextup-<slug>` | generated nginx site, copied into `/etc/nginx` by hand |
| `/etc/nginx/sites-available/nextup-<slug>` | the live site; certbot adds the TLS part |

DNS: `*.sellux.ch` already points at the box (hostserv.eu nameservers). A new slug needs no DNS
change.

## Ship code and images (from the laptop)

```bash
# images: build and copy (until CI publishes to GHCR, step 4) - takes a few minutes
stack/push-images.sh hetzner --build
# stack files by hand (deploy.sh normally fetches them itself): the committed version, never the working tree
git archive HEAD stack | ssh hetzner 'cd ~/nextup && rm -rf stack && tar x'
```

## Add a stack

**Usually from admin.sellux.ch → Companies.** The box agent does the steps below itself and
stores the passwords in admin's vault; see `stack/provision/README.md`. By hand:

1. Add a row to `ports.md` and commit it.
2. On the server:
   ```bash
   ~/nextup/stack/nginx/add-stack.sh globex 3111 demo
   ```
   It writes `.env` with new secrets on the first run, starts the stack and waits until it's
   healthy. On the demo stage it prints the admin code and the demo login codes: every demo
   stack is seeded with the demo people under its own slug (`--name "Initech GmbH"` sets the name).
3. The first time only, run the three `sudo` lines it prints (nginx site + certificate).
4. **Real stage:** the stack has created the company at its first start; nobody creates it in
   `/admin`. The console opens with Microsoft, or with a window from `stack/break-glass.sh`.

Running `add-stack.sh` again restarts the stack. It keeps the secrets and picks up new images.

## Update to new images

CI publishes `ghcr.io/nextup-de/nextup-app` and `nextup-migrate` on every push to `main`
(`.github/workflows/images.yml`), tagged `sha-<7-char sha>`; the tag `main` moves once CI is green. Scripts take the plain sha and add the `sha-` prefix. On the box:

```bash
~/nextup/stack/nginx/deploy.sh stage a16bc06      # staging gets the commit first
~/nextup/stack/nginx/deploy.sh release a16bc06    # then every other stack - only a staged sha
~/nextup/stack/nginx/deploy.sh status             # what runs where; the last staged and released sha
~/nextup/stack/nginx/deploy.sh deploy a16bc06     # by hand only: both tracks at once, no gate
```

A `release` does three things, in order:
1. **Pulls the commit's images.** A commit CI hasn't published changes nothing.
2. **Swaps in `~/nextup/stack`** from that commit's `stack/` folder on GitHub. The previous copy
   stays in `~/nextup/stack.prev`, so scripts and images always come from the same commit.
3. **Runs `add-stack.sh ... --images TAG` for each release-track stack,** then `automation.sh up -d` so compose
   changes reach n8n and the login page as well.

Each stack's `.env` keeps its old image lines until the new images are pulled. That rewrites only the two image
lines in the stack's `.env`, pulls the images and restarts. `migrate` applies new migrations
before the app starts. For one stack only: `add-stack.sh acme 3101 demo --images main`.
`--images local` goes back to images copied with `stack/push-images.sh`.

## Staging and the release track

`staging.sellux.ch` is a copy of acme (same demo company and people) that gets every green merge
first. Everyone else gets a commit only after it ran on staging, the smoke test passed on it and
Kevin approved it in GitHub. The same image moves on; nothing is rebuilt in between.

```
merge → image sha-abc1234 and CI, side by side → CI green → stage abc1234 (staging) → e2e:live on staging → Approve → release abc1234 (everyone else)
```

Which stack gets what is the **Track** column of `ports.md`:

| Track | Stacks | Moved by | Runs from |
|---|---|---|---|
| `main` | staging | `stage <sha>`, after every green merge | its own copy, `instances/staging/stack` |
| `release` | acme, globex, every stack started from admin | `release <sha>`, after Approve | the shared `~/nextup/stack` (= the released commit) |
| (pinned) | demo | `promote demo <sha>` only | its own copy, `instances/demo/stack` |

- **The gate is on the box as well.** `stage` writes each sha to `~/nextup/staged`, `release` to
  `~/nextup/released`. Once `staged` exists, `release` refuses a sha that is in neither list, and
  over ssh so does `promote`. Stopping staging does not switch the gate off.
- **Only commits on main.** `stage` asks GitHub whether the commit is on `main` and refuses it otherwise, also when
  GitHub does not answer: its scripts run here as the user who owns every stack.
- **A stack that does not come up stops the release.** The stacks after it stay on their version. Fix it, then release
  the fixed commit (or the older one) again; that moves all of them.
- **A backup before every move.** `stage`, `release`, `deploy` and `promote` take a `pre-migrate` backup
  (`backup.sh <slug> pre-migrate <sha>`) of each stack they move, before its `migrate` runs. If that
  backup fails, that stack stays where it was and the move says so (a stack without backup settings
  yet, or with its database down, moves without one and says so). To go back across a migration,
  restore the snapshot ("Backups" below).
- **One move at a time.** `stage`, `release`, `deploy` and `promote` wait for
  `~/nextup/deploy.lock` (up to 25 minutes), so two migrations never run side by side.
- **New companies from admin** get the last released sha (`NEXTUP_IMAGES=released`,
  `stack/provision/README.md`), never one that only reached staging.
- **Roll back:** release an older sha that was released before (GitHub: Actions → deploy → Run,
  `release`, the sha; it asks for approval too). `release` accepts it because it is in `released`.
  Staging alone: run `stage` with the older sha.
- **Change staging only with `stage`.** `add-stack.sh staging ...` would start it from the shared
  `~/nextup/stack` again, which is usually older.
- **Memory and disk:** staging and the others are often on different commits, so the box holds
  more images. `prune_images` keeps the two newest sha tags plus any a container uses. A `stage` that moves
  nothing (staging stopped or pinned, or a pull that breaks off) prunes too, and with staging stopped it pulls nothing.

### Install staging (once)

After this section's commit was released to the box:

```bash
free -m && df -h /                         # about 700 MB available; the agent wants 600, health.sh alerts below 400
# admin.sellux.ch → Stacks: issue a ticket token for "staging" (not "Register a stack that already runs")
mkdir -p ~/nextup/instances/staging
printf 'PORT=3991\nSTAGE=demo\nTRACK=main\n' > ~/nextup/instances/staging/stack.conf
sha=$(~/nextup/stack/nginx/deploy.sh status | sed -n 's/^released: *//p')   # or the sha acme runs now
NEXTUP_OPS_TOKEN=nxs_... ~/nextup/stack/nginx/add-stack.sh staging 3991 demo --images "$sha" \
  --name "Acme Maschinenbau GmbH (staging)" --ops-url https://admin.sellux.ch
# the three sudo lines it prints (nginx site + certificate), then onto its own copy:
~/nextup/stack/nginx/deploy.sh stage "$sha"
```

- If `released:` is empty, the release this section came with ran the old script: write the sha
  acme runs (`status`) into `~/nextup/released` by hand first (`echo "<sha> $(date -u +%FT%TZ)" >> ~/nextup/released`),
  or a rollback to it is refused later.
- Remove an explicit `NEXTUP_IMAGES=` from `~/nextup/provision/.env`, so the agent's new default
  (`released`) applies.
- Leave the LLM keys out of staging's `.env` unless a model call on every merge is fine.
- From a laptop: `INTERVIEW_URL=https://staging.sellux.ch npm run e2e:live`.

### Reset staging

The smoke test leaves an idea behind on every run. To start clean:
`~/nextup/stack/nginx/remove-stack.sh staging --purge`, then the install above again (keep its
`stack.conf`).

### Deploy from CI (restricted key)

The box hosts other sites, so the CI key never gets a shell. Put this one line in
`~/.ssh/authorized_keys` (the key's private half goes into a GitHub secret, nowhere else):

```
command="~/nextup/stack/nginx/deploy.sh",no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-pty ssh-ed25519 AAAA... nextup-deploy
```

That key can then only run `ssh hetzner stage <sha>`, `ssh hetzner release <sha>`,
`ssh hetzner promote <slug> <sha>` (a staged or released sha) or `ssh hetzner status`, each with
exactly its own arguments. Everything else is refused, `deploy` too: it skips the gate. Deploys
are logged in `~/nextup/deploy.log`. The admin code and login codes never reach the CI log.

What CI does with it (`.github/workflows/images.yml`, `deploy.yml`):

1. **staging** - `stage <sha>` as soon as CI is green and the images are pushed. No approval.
2. **smoke** - `npm run e2e:live` against `STAGING_URL` (the interview script). Red here = no release.
3. **release** - waits in the GitHub environment `production` until Kevin clicks **Review
   deployments → Approve**, then `release <sha>`. A newer merge replaces a release still waiting.

- **Roll back:** Actions → deploy → Run workflow → `release`, the older sha → approve.
- **Settings it needs:** environment `production` with Kevin as required reviewer ("Prevent
  self-review" off) and `main` as the only deployment branch; environment `hetzner` without
  reviewers, `main` only, with `STAGING_HEALTH_URLS` next to `DEPLOY_HEALTH_URLS`; repository
  variable `STAGING_URL=https://staging.sellux.ch`. The header of `deploy.yml` lists them.
- **A change to `deploy.sh` takes effect one release later:** the release that brings it still
  runs the old copy. If a new `deploy.sh` breaks, run the previous one by hand:
  `~/nextup/stack.prev/nginx/deploy.sh release <sha>`.

## The interview stack (demo.sellux.ch)

`staging` gets every green merge, `acme` and `globex` every release. Both move without anyone
asking, which is right for building and wrong for showing. `demo.sellux.ch` is the stack to show: acme's demo
company and people, **pinned** to one commit. A deploy skips it.

```bash
# first install, and every later move - always a 7-char sha that CI has published, never `main`
~/nextup/stack/nginx/deploy.sh promote demo a16bc06 --name "Acme Maschinenbau GmbH"
~/nextup/stack/nginx/deploy.sh promote demo 4c952d9      # later: --name is only read the first time
~/nextup/stack/nginx/deploy.sh status                    # demo shows "(pinned)"
```

`promote` does this, in order:
1. **Pulls that commit's images.** A sha CI hasn't published changes nothing.
2. **Backs up the database** (`backup.sh demo backup`), once the nightly backup has set the stack up.
3. **Copies that commit's `stack/` into `~/nextup/instances/demo/stack`.** The pinned stack runs
   from this copy, so its compose file and Caddyfile are as old as its images. `ctl.sh demo ...`
   uses it too.
4. **Writes `PINNED=<sha>` into `~/nextup/instances/demo/stack.conf`** and restarts the stack.

The first install prints the admin code, the login codes and the three `sudo` lines for nginx and
the certificate. `nextup-site` refuses the slug `demo`, so those are run by hand.

- **From admin.sellux.ch:** the demo stack's **Version** card lists the released shas (and the one
  staging runs); **Install this version** does the `promote` below through the box agent and
  shows its log (`stack/provision/README.md`, "Picking the demo's version").
- **Before an interview:** promote the evening before, click through the script once on
  `demo.sellux.ch`, then leave it. Pick the `released:` sha from `status` (or the staged one, once
  it looks right on `staging.sellux.ch`).
- **Go back:** `promote demo <old sha>`; the last line of a promote and `~/nextup/deploy.log`
  name it. If a migration ran in between, the old code meets a newer database: also
  `backup.sh demo restore <snapshot>` (the one taken in step 2).
- **Change it only with `promote`.** `add-stack.sh demo ...` would start it from the shared
  `~/nextup/stack` again.
- **Every stack follows its track by default; pinning is always by hand.** Any release-track stack
  can be pinned the same way (`promote`, or admin's Version card: **Pin to this version**). To put
  one back on its track: `deploy.sh unpin <slug>`, or **Follow releases again** on its Version card.
  It takes a backup, moves the stack to the last released sha at once (a main-track stack: the last
  staged one), removes `PINNED=` and its own copy of `stack/`; every later release moves it.
- **Memory:** one more stack is an app, a Postgres, a Caddy and a mailpit. Check `free -m` first
  (see "When something is wrong").

## PR previews (preview1-3.sellux.ch)

A PR with the label **`preview`** gets its own demo stack at the PR's commit: acme's demo company
and people, signed in from the demo login list, at `https://previewN.sellux.ch`. A comment on the
PR has the link. It replaced the Vercel previews (gone since #136, 29 Sep: the app moved to this box).

- **Start one:** add the label. Every later push to the PR builds its images and replaces the
  stack (images.yml pushes a PR's images only with the label; job `preview` calls preview.yml).
- **Gone:** when the PR closes, merged or not, or loses the label (preview.yml).
- **Three slots** (`ports.md`, stage `preview`). With all three taken, the slot updated longest ago
  goes to the new PR; the old PR's comment says so, and a push there takes one back.
- **Every push is a new install**: containers, volumes and `.env` of the slot are wiped first, so
  a PR's migrations always run on fresh demo data. Nothing in a slot is kept or backed up.
- **What it runs:** the PR's own images, with `stack/` of the commit last staged
  (`instances/previewN/stack`). Never the PR's own `stack/`: those scripts would run on the box as the
  user who owns every other stack. So a PR that changes `stack/` shows that change on staging, not in its
  preview, and before the first `stage` there is no preview. Stage, release and promote never touch a slot, and the slots never reach
  `staged`/`released`. backup.sh and health.sh skip them (`PREVIEW_PR=` in their stack.conf).
- **Cost on the box:** each slot is an app, a Postgres, a Caddy and a mailpit, plus its images
  (~3.3 GB until pruned). A preview refuses to start below 8 GB free disk (after pruning).

```bash
~/nextup/stack/nginx/deploy.sh status               # previewN: PR #123 at abc1234, or free
~/nextup/stack/nginx/deploy.sh preview 123 abc1234  # by hand: what CI does
~/nextup/stack/nginx/deploy.sh unpreview 123        # by hand: empty PR #123's slot
```

### Set up previews (once)

Each slot keeps one nginx site and one certificate; the first preview in a slot makes them with
the root helper the box agent already uses (`/usr/local/sbin/nextup-site add previewN PORT`;
unchanged, nothing to reinstall). The new verbs exist on the box once this commit is **released**
(`~/nextup/stack` is the released commit). Then a key that can do nothing but previews:

```bash
# on the laptop: a new key, only for previews
ssh-keygen -t ed25519 -N '' -C nextup-preview -f nextup-preview
# on the box, one line in ~/.ssh/authorized_keys:
command="~/nextup/stack/nginx/deploy.sh --previews-only",no-port-forwarding,no-agent-forwarding,no-X11-forwarding,no-pty ssh-ed25519 AAAA... nextup-preview
```

GitHub → Settings → Environments → **`preview`** (no reviewers, any branch - PR runs use it):
secret `PREVIEW_SSH_KEY` (the private half), secret `DEPLOY_KNOWN_HOSTS`, vars `DEPLOY_HOST` and
`DEPLOY_USER` - the same values as in `hetzner`. Until the key is set, preview.yml skips itself
with a notice. Then create the label `preview` (Issues → Labels) and put it on a PR.

A PR's workflow runs with this key, so anyone who can push a branch can use it - which is why it
is its own key and `--previews-only`: it can fill and empty the preview slots and read `status`,
never move a customer stack. It does run the PR's code on this box, in its own containers.

## Backups

`stack/backup.sh` makes an encrypted restic snapshot per stack. Each snapshot holds the database
dump (`pg_dump -Fc`), the instance `.env` and, if the stack runs n8n, its data volume. Each stack
has its own repository and password: `RESTIC_REPOSITORY` and `RESTIC_PASSWORD` in its `.env`.
They're added on the first backup.

- **Cron (installed in `crontab -l` of the deploy user):**
  - 03:17 nightly `backup.sh all backup`
  - Sunday 04:47 `backup.sh all restore-test`
  - Both log to `~/nextup/backup.log`.
- **Retention:** 7 daily, 4 weekly and 6 monthly snapshots. `pre-migrate` snapshots (tags
  `<slug>-pre-migrate` and `release-<sha>`, taken before each move) are separate: the nightly forget
  never prunes them, and the last 10 per stack are kept. List them with `backup.sh <slug> snapshots`
  (`--json` for scripts).
- **Target: local only for now** (`~/nextup/backups/<slug>`), Kevin's decision, 28 Sep 2026. The same
  disk isn't a real backup. For off-box, set these keys in the stack's `.env` and run
  `backup.sh <slug> backup`: `RESTIC_REPOSITORY=s3:https://<endpoint>/<bucket>` (or Storage Box
  `sftp:...`), and for S3 `BACKUP_S3_ACCESS_KEY_ID` and `BACKUP_S3_SECRET_ACCESS_KEY`. Add
  `BACKUP_OFFBOX=required` so no action falls back to a local folder. The app's own `AWS_*` keys
  (Bedrock) are never used for backups. Existing snapshots stay in the old repository; run a backup
  against the new one before relying on it.
- **Copy each `RESTIC_PASSWORD` into the password manager.** Without it, no snapshot can be read.

```bash
export NEXTUP_INSTANCES=~/nextup/instances
~/nextup/stack/backup.sh acme backup
~/nextup/stack/backup.sh acme snapshots
~/nextup/stack/backup.sh acme restore-test          # throwaway container; the live stack is untouched
~/nextup/stack/backup.sh acme restore b4dd1a68      # REPLACES the live database (asks for the slug)
```

**Restore rehearsal (step 5 "done when"), 28 Sep 2026, acme:**
1. `backup.sh acme backup` created snapshot `b4dd1a68`.
2. `DROP DATABASE nextup WITH (FORCE)` on acme. `/login` then returned 500.
3. `backup.sh acme restore b4dd1a68`.
4. Afterwards: 5 users, company `acme`, 7 migrations. `/login` and `/api/health` returned 200 over https.

The actual restore takes about 10 s. `restore-test` and `restore` log `seconds=<n>`; `restore-test`
fails when `n` is over `RTO_SECONDS` (default 3600, `docs/ops/RPO_RTO.md`).

## automation.sellux.ch (n8n)

This n8n is for building and testing workflows (step 8), **with fake data only**. It isn't a
company stack: company stacks run their own n8n with `install.sh --n8n`. It lives in
`stack/automation/`, a compose project `nextup-automation` on `127.0.0.1:3141`.

There are two logins:
1. **The NextUp login page** (`stack/automation/gate/`, Node with no dependencies, on
   `127.0.0.1:3142`). nginx asks it about every request (`auth_request`) and sends visitors
   without a session to `/_gate/login`.
   - User `nextup`, password in `~/nextup/automation/login.txt`.
   - Sessions last 12 h (signed, HttpOnly, Secure cookie).
   - 10 failed attempts per IP lock the form for 15 min.
   - `automation.sh set-password` issues a new password and ends every session.
2. **n8n's own accounts.** The first visitor past the login page creates the owner, so do that
   right after enabling the site.

```bash
~/nextup/stack/automation/automation.sh install        # key, login, nginx site; prints the sudo lines if nginx needs updating
~/nextup/stack/automation/automation.sh set-password   # new login password
~/nextup/stack/automation/automation.sh ps | logs -f   # anything else goes to docker compose
~/nextup/stack/automation/automation.sh backup         # workflows + credentials (still encrypted) + volume
~/nextup/stack/automation/automation.sh restore-test   # fresh n8n imports them and decrypts the credentials
```

The nginx site is written from `stack/automation/nginx-https.conf`, or `nginx-http.conf` until a
certificate exists. For a new host, run `sudo certbot certonly --nginx -d <host>` first, then
`install` again.

- **Keys to keep off the box:** `N8N_ENCRYPTION_KEY` and `RESTIC_PASSWORD` in
  `~/nextup/automation/.env` go into the password manager. Without the key, stored credentials
  can't be decrypted.
- **Cron:** backup at 03:18 nightly, restore test on Sundays at 04:48. Both log to `backup.log`.
- **First restore test, 28 Sep 2026:** 1 workflow (`ops/n8n/erp-knowledge-sync.json`, imported
  inactive) and 1 dummy credential restored; the credential decrypted.
- **Importing a workflow from `ops/n8n/`:** n8n 2.x needs an `id` in the JSON. The exported files
  in git should keep theirs.
- **Webhooks:** `POST /webhook/<letters, digits, - and _>` gets past the login page, so Jira can
  call n8n (`gate/server.mjs`, checked on the raw path). Every *active* production webhook is
  therefore open to the internet and must have Header Auth. `/webhook-test/` and everything else
  still need the login. Webhook answers are sandboxed and carry no cookies either way (below).

### Webhook pass-through and the Jira test site (plan step 6)

The pass-through reaches the box with the next `deploy.sh release`, which brings the new
`stack/automation/`. The gate reads `server.mjs` only when it starts, and the nginx site is written
by `install`:

```bash
~/nextup/stack/automation/automation.sh restart gate   # the gate that knows /webhook/
~/nextup/stack/automation/automation.sh install        # rewrites ~/nextup/automation/nginx-site, prints the sudo lines
```

**Webhook answers are sandboxed (15 Oct 2026).** The site has its own `location ~* ^/webhook/`.
The gate still decides who gets through, but nginx sends n8n no cookies, drops any `Set-Cookie`
from n8n and adds `Content-Security-Policy: sandbox; default-src 'none'` and
`X-Content-Type-Options: nosniff`. A workflow that echoes HTML then can't act on the editor with a
signed-in user's cookies. Only the nginx site changes: after the release, `install` rewrites it and
prints the lines below (`restart gate` is only needed where the pass-through itself is new). Run
them as a sudoer:

```bash
sudo install -m 644 ~/nextup/automation/nginx-site /etc/nginx/sites-available/nextup-automation
sudo ln -sf /etc/nginx/sites-available/nextup-automation /etc/nginx/sites-enabled/
sudo nginx -t && sudo systemctl reload nginx
```

Before the sudo lines, check in n8n that every active workflow with a Webhook node has
authentication set. After `nginx -t` and the reload, check from the laptop:

```bash
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://automation.sellux.ch/webhook/nothing-here    # 404 from n8n: past the gate
curl -s -o /dev/null -w '%{http_code}\n' -X POST https://automation.sellux.ch/webhook-test/x          # 302: login page
curl -s -o /dev/null -w '%{http_code}\n' https://automation.sellux.ch/webhook/x                        # 302: only POST passes
curl -s -o /dev/null -w '%{http_code}\n' --path-as-is -X POST https://automation.sellux.ch/webhook/../rest/login   # 302
curl -s -o /dev/null -D - -X POST https://automation.sellux.ch/webhook/nothing-here | grep -iE '^(content-security-policy|x-content-type-options|set-cookie):'
# two lines: content-security-policy: sandbox; default-src 'none'  and  x-content-type-options: nosniff (no set-cookie)
```

The Jira test site, at Atlassian (fake data only):

1. Sign up for Jira Free (up to 10 users) with a team address, site `nextup-test` →
   `https://nextup-test.atlassian.net`. A spare account just for n8n keeps your own rights out of
   the token.
2. Create a software project (Kanban), name "NextUp test", key `NUP`.
3. As the account n8n will use: id.atlassian.com → Security → API tokens → **Create API token**
   (the plain one; tokens *with scopes* need the `api.atlassian.com` address, which the workflow
   doesn't use). Pick an expiry, then store it in n8n as the `<slug>-jira` credential with the
   account's e-mail. It goes nowhere else.
4. Set up the workflow and its two automation rules: `ops/n8n/README.md`, `jira-projects.json`.

## n8n webhooks for a company stack (Jira in production)

Needed only before a pilot connects its own Jira. In production the Jira workflow runs in the
company's own n8n (`install.sh --n8n`), which is on the loopback. Jira's calls get in through
the stack's Caddy, on the company's own host: `POST /webhook/<letters, digits, - and _>` and
nothing else, checked on the raw request line (`stack/caddy/Caddyfile`). nginx needs no change:
`site.sh` passes every path to Caddy as the client sent it.

Which hosts let n8n's production webhooks through without a login:

| Host | Where the exception lives | On when |
|---|---|---|
| `automation.sellux.ch` (fake data) | its login page, `stack/automation/gate/server.mjs` | always |
| `<slug>.sellux.ch`, a company stack on this box | the stack's Caddy, `stack/caddy/Caddyfile` | its `.env` has `N8N_WEBHOOKS=public` |
| a company stack on its own server or on-prem | the same Caddyfile | the same |
| `n8n.<domain>`, the older `ops/` deployment | `ops/caddy/Caddyfile`, before `basic_auth` | its `.env` has `N8N_WEBHOOKS=public` |

Nowhere else: not `mail.<domain>`, `admin.sellux.ch` or any stack without the line. The editor,
`/rest` and `/webhook-test/` stay off the internet on every host.

The Caddyfile and compose change reach the box with the next `deploy.sh release`. That restarts
every release-track stack's Caddy (and n8n, which now gets `WEBHOOK_URL`), with the exception off.
Then, for the pilot's stack only (`<slug>`, its port block `<PORT>`):

```bash
# 1. the stack runs n8n? If not: add ",n8n" to COMPOSE_PROFILES in its .env, then ctl.sh <slug> up -d
~/nextup/stack/ctl.sh <slug> ps n8n
# 2. from the laptop, the editor: ssh -L <PORT+2>:127.0.0.1:<PORT+2> hetzner, then http://localhost:<PORT+2>.
#    Every *active* workflow with a Webhook node must have Authentication set (Header Auth).
# 3. turn the exception on and restart Caddy
grep -q '^N8N_WEBHOOKS=' ~/nextup/instances/<slug>/.env || echo 'N8N_WEBHOOKS=public' >> ~/nextup/instances/<slug>/.env
~/nextup/stack/ctl.sh <slug> up -d caddy
```

No sudo: nginx and the certificate stay as they are. Then from the laptop:

```bash
curl -s -X POST https://<slug>.sellux.ch/webhook/nothing-here; echo     # n8n's JSON: "... is not registered" - n8n is reached
curl -s -D - -o /dev/null -X POST https://<slug>.sellux.ch/webhook/nothing-here | grep -i '^content-security-policy'   # sandbox; default-src 'none'
curl -s -o /dev/null -w '%{http_code}\n' https://<slug>.sellux.ch/webhook/x                        # 404 from the app: only POST passes
curl -s -X POST https://<slug>.sellux.ch/webhook-test/x | head -c 60; echo                         # the app's page, never n8n's JSON
curl -s -X POST --path-as-is https://<slug>.sellux.ch/webhook/../rest/login | head -c 60; echo     # the app's page as well
```

In Jira the automation rules then call `https://<slug>.sellux.ch/webhook/jira-<slug>`
(`ops/n8n/README.md`). To close it again, delete the `N8N_WEBHOOKS` line and run
`ctl.sh <slug> up -d caddy`. The self-check needs Node 22 and docker, from a full checkout:
`node --test stack/caddy/webhook.test.mjs`.

## Health checks and alerts

`stack/health.sh` runs from cron every 5 minutes and pushes to Kevin's phone through
[ntfy](https://ntfy.sh) and, if configured, by mail. Recipients are in `~/nextup/health.env`
(mode 600): `NTFY_URLS` (space-separated topics; the old `NTFY_URL` still counts) and `ALERT_EMAILS`
with `ALERT_SMTP_URL` and `ALERT_MAIL_FROM`. Every alert, recovery and summary goes to every
recipient; one failing never stops the others. Subscribe to the topics in the ntfy app.

| Check | Fails when |
|---|---|
| web | a stack's `APP_ORIGIN/api/health`, automation's login page or a `HEALTH_URLS` entry isn't 200 |
| cert | an https certificate has 14 days or less left (checked hourly) |
| backup | no `<name>: backup done` in `backup.log` for 26 h, for each stack, automation and `BACKUP_NAMES` |
| restore-test | the latest restore test of a name did not end with `restore-test OK`, is older than 9 days, or never ran |
| disk / memory | `/` is 85% full or more / less than 400 MB available |

- A check must fail **twice in a row** before it alerts, so a deploy doesn't page anyone.
- A recovered check sends one "Recovered" push. On Mondays at 08:00 UTC a summary arrives, so a
  silent week means the checks are still running.
- Alerts never contain secrets.
- If the box itself is down, nothing can push. `HEARTBEAT_URL` in `health.env` is requested at the end
  of every run; an external dead-man's-switch monitor alerts when the pings stop. Setup:
  `docs/ops/monitoring.md`.

```bash
~/nextup/stack/health.sh --list      # state of every check now
~/nextup/stack/health.sh install     # once: health.env, cron, a test push (keeps an existing health.env)
tail ~/nextup/health.log             # every alert and recovery
```

## Day to day

```bash
export NEXTUP_INSTANCES=~/nextup/instances
~/nextup/stack/ctl.sh acme ps
~/nextup/stack/ctl.sh acme logs -f app
ssh -L 3102:127.0.0.1:3102 hetzner       # then http://localhost:3102 = acme's mailpit
```

## Remove a stack

```bash
~/nextup/stack/nginx/remove-stack.sh globex            # stop; database and secrets stay
~/nextup/stack/nginx/remove-stack.sh globex --purge    # delete everything (asks for the slug)
```

Then run the `sudo` lines it prints, and delete the row from `ports.md`.

## Checks (step 3 "done when")

```bash
# 1. https answers
curl -sI https://acme.sellux.ch/api/health | head -1
curl -sI https://globex.sellux.ch/api/health | head -1
# 2. acme can't reach globex's database (different networks - must fail)
docker exec nextup-acme-app-1 node -e "require('net').connect(5432,'nextup-globex-db-1').on('error',e=>{console.log('blocked:',e.code);process.exit(0)}).on('connect',()=>{console.log('REACHABLE');process.exit(1)})"
# 3. from outside, only nginx: run from the laptop - every port must be closed/filtered
for p in 3101 3102 3111 3112 5432; do nc -zvw3 178.104.253.90 $p; done
# 4. remove + reinstall from this runbook alone
~/nextup/stack/nginx/remove-stack.sh globex --purge && ~/nextup/stack/nginx/add-stack.sh globex 3111 demo
```

## When something is wrong

| Symptom | Look at |
|---|---|
| 502 from nginx | the stack is down: `ctl.sh <slug> ps`, then `logs migrate app` |
| app never healthy | `ctl.sh <slug> logs migrate`: a failed migration stops the app on purpose |
| login loops / cookie not set | `APP_ORIGIN` in the `.env` must be `https://<slug>.sellux.ch` |
| everyone rate-limited together | nginx site lost `X-Forwarded-For $remote_addr`, or `TRUSTED_PROXIES` missing from the `.env` |
| backup failed | `tail ~/nextup/backup.log`; `backup.sh <slug> snapshots` must list recent ones |
| disk filling up | `docker system df`; container logs are capped at 3 x 10 MB (compose `x-logging`) |
| box short on memory | `docker stats --no-stream`. The box has ~2 GB free; stop stacks you don't need |
