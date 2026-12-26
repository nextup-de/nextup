#!/usr/bin/env bash
# Install (or start again) one company's NextUp stack.
#
#   stack/install.sh --slug acme --origin http://localhost:8080 --stage demo --build
#   stack/install.sh --slug globex --origin https://globex.sellux.ch --stage real
#   stack/install.sh --slug acme --origin https://acme.sellux.ch --stage demo --behind-proxy 3101
#
# First run: creates the instance folder with a .env holding freshly generated secrets.
# Later runs: keep that .env as it is (secrets are never regenerated) and start the stack again.
# Nothing here leaves the machine: secrets come from openssl, images are local or pulled.
#
# Options
#   --slug SLUG        the company, e.g. acme (lowercase, digits, dashes; 2-32 chars)
#   --origin URL       where people reach it: http://localhost:8080, https://acme.sellux.ch
#   --stage demo|real  demo seeds the demo company, turns on the demo login list and mailpit;
#                      real starts with the company alone: the stack creates it at its first start
#                      (empty, closed, no people) under --slug and --name
#   --landing URL      the public site, linked from /admin (optional)
#   --name NAME        the company's display name; a demo stack is seeded under it (default: slug)
#   --ops-url URL      admin.sellux.ch, where the bug icon sends tickets. The stack's token comes
#                      from the environment variable NEXTUP_OPS_TOKEN, never from the command line
#                      (ps and cron logs would show it). Both only on the first run.
#   --n8n              also run n8n inside this stack (editor on 127.0.0.1)
#   --brain            also run the brain and its model (services/brain): the AI proposes the
#                      routing row and spots repeats. Also works on an existing instance: adds
#                      the brain's lines to its .env once. BRAIN_MODEL in .env picks the model.
#   --brain-cloud      the brain without a model server: no ollama, the brain calls the AI provider with
#                      the AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY of this environment (set them in
#                      the .env). Writes the brain's lines once, no BRAIN_MODEL. Not with --brain.
#   --entra-client-id ID  turn on "Continue with Microsoft": the Entra app registration's client ID.
#                      The secret comes from the environment variable NEXTUP_ENTRA_CLIENT_SECRET, never
#                      the command line. Also works on an existing instance: sets the two lines in
#                      its .env. The company's tenant ID comes from --entra-tenant-id, or from /admin.
#   --entra-tenant-id ID  the customer's Entra tenant (Directory) ID. A real stage copies it into its
#                      company once, at the first start (audited, actor "install"); never over a tenant
#                      set or removed in /admin. Also works on an existing instance whose company has no
#                      tenant yet. A demo stage ignores it: its company comes from the seed.
#   --teams-app-id ID  turn on the Teams bot (ops/teams/README.md): the Azure Bot's Microsoft App ID.
#   --teams-tenant-id ID  the bot's tenant ID. Both flags go together, and the bot's client secret comes
#                      from the environment variable NEXTUP_TEAMS_APP_PASSWORD, never the command line.
#                      Also works on an existing instance: sets the three lines in its .env.
#   --build           build the images from this repo first (until CI publishes them)
#   --dir DIR          instance folder (default: stack/instances/SLUG, or $NEXTUP_INSTANCES/SLUG)
#   --images TAG       run the images CI publishes to GHCR (docs: .github/workflows/images.yml):
#                      main, or a commit's 7-char short sha. 'local' goes back to local builds. Also
#                      works on an existing instance: only the image lines change (app, migrate,
#                      and the brain's when the instance has one; a failed pull changes nothing).
#                      With --brain the new brain runs the registry's nextup-brain, not a local build.
#   --behind-proxy PORT  a server whose 80/443 already belong to a reverse proxy (nginx) that
#                      terminates TLS: Caddy serves plain http on 127.0.0.1:PORT, mailpit on
#                      PORT+1, n8n on PORT+2. Point the proxy at PORT (stack/nginx/site.sh).
#   --app-replicas N   run N app processes behind Caddy (a new instance only; 1-8). Default: one per CPU core,
#                      at most 4. One Node process renders about 20 pages a second (TST-FL1-1). Edit
#                      APP_REPLICAS in the instance's .env and run ctl.sh up -d to change it later.
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
source "$here/lib/common.sh"
repo="$(cd "$here/.." && pwd)"

slug="" origin="" stage="demo" landing="" n8n=false brain=false brain_cloud=false build=false dir="" proxy_port="" images="" app_replicas="" name="" ops_url="" entra_id="" entra_tenant="" teams_id="" teams_tenant=""
while [ $# -gt 0 ]; do
  case "$1" in
    --slug) slug="$2"; shift 2 ;;
    --origin) origin="${2%/}"; shift 2 ;;
    --stage) stage="$2"; shift 2 ;;
    --landing) landing="$2"; shift 2 ;;
    --name) name="$2"; shift 2 ;;
    --ops-url) ops_url="${2%/}"; shift 2 ;;
    --entra-client-id) entra_id="$2"; shift 2 ;;
    --entra-tenant-id) entra_tenant="$(printf '%s' "$2" | tr 'A-F' 'a-f')"; shift 2 ;;
    --teams-app-id) teams_id="$2"; shift 2 ;;
    --teams-tenant-id) teams_tenant="$2"; shift 2 ;;
    --n8n) n8n=true; shift ;;
    --brain) brain=true; shift ;;
    --brain-cloud) brain_cloud=true; shift ;;
    --build) build=true; shift ;;
    --dir) dir="$2"; shift 2 ;;
    --behind-proxy) proxy_port="$2"; shift 2 ;;
    --images) images="$2"; shift 2 ;;
    --app-replicas) app_replicas="$2"; shift 2 ;;
    -h|--help) awk 'NR > 1 && /^set -euo pipefail/ { exit } NR > 1' "$0"; exit 0 ;;
    *) echo "Unknown option: $1 (see --help)" >&2; exit 2 ;;
  esac
done

die() { echo "install: $*" >&2; exit 1; }

if $brain && $brain_cloud; then die "--brain and --brain-cloud exclude each other: --brain runs its own model, --brain-cloud calls the AI provider"; fi

valid_slug "$slug" || die "--slug must be 2-32 of a-z, 0-9, '-' (got '$slug')"
case " www admin api n8n mail automation ops status app static assets _next login signup pricing contact imprint privacy forgot-password invite " in
  *" $slug "*) die "'$slug' is reserved by the app" ;;
esac
[[ "$origin" =~ ^(https?)://([a-zA-Z0-9.-]+)(:([0-9]+))?$ ]] || die "--origin must look like http://host[:port] or https://host[:port]"
scheme="${BASH_REMATCH[1]}" host="${BASH_REMATCH[2]}" port="${BASH_REMATCH[4]}"
[ "$stage" = demo ] || [ "$stage" = real ] || die "--stage is demo or real"
# The name lands in a compose env file: no $ (interpolation), quotes, backslashes or backticks.
name="${name:-$slug}"
case "$name" in
  *'$'* | *'`'* | *'"'* | *\\* | *$'\n'* | *$'\r'*) die "--name must not contain \$, a backtick, a double quote, a backslash or a line break" ;;
esac
[ "${#name}" -le 80 ] || die "--name: at most 80 characters"
ops_token="${NEXTUP_OPS_TOKEN:-}"
if [ -n "$ops_url" ]; then
  [[ "$ops_url" =~ ^https?://[a-zA-Z0-9.-]+(:[0-9]+)?$ ]] || die "--ops-url must look like https://admin.sellux.ch"
  [[ "$ops_token" =~ ^nxs_[A-Za-z0-9_-]{20,100}$ ]] || die "--ops-url needs the stack's token in NEXTUP_OPS_TOKEN (nxs_...)"
fi
entra_secret="${NEXTUP_ENTRA_CLIENT_SECRET:-}"
if [ -n "$entra_id" ]; then
  [[ "$entra_id" =~ ^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$ ]] \
    || die "--entra-client-id must be the app registration's client ID (a GUID)"
  # The secret lands in a compose env file: no quotes, $, backslash, backtick or line break.
  [ -n "$entra_secret" ] || die "--entra-client-id needs the client secret in NEXTUP_ENTRA_CLIENT_SECRET"
  case "$entra_secret" in
    *'$'* | *'`'* | *'"'* | *"'"* | *\\* | *' '* | *$'\n'* | *$'\r'*) die "NEXTUP_ENTRA_CLIENT_SECRET must not contain \$, quotes, a backtick, a backslash, a space or a line break" ;;
  esac
fi
if [ -n "$entra_tenant" ]; then
  # Same rule as isTenantId() in apps/app/src/features/auth/entra.ts.
  [[ "$entra_tenant" =~ ^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$ ]] \
    || die "--entra-tenant-id must be the customer's Directory (tenant) ID (a GUID)"
fi
teams_password="${NEXTUP_TEAMS_APP_PASSWORD:-}"
if [ -n "$teams_id" ] || [ -n "$teams_tenant" ]; then
  guid='^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
  [ -n "$teams_id" ] && [ -n "$teams_tenant" ] || die "--teams-app-id and --teams-tenant-id go together: the bot needs both"
  [[ "$teams_id" =~ $guid ]] || die "--teams-app-id must be the bot's Microsoft App ID (a GUID)"
  [[ "$teams_tenant" =~ $guid ]] || die "--teams-tenant-id must be the bot's tenant ID (a GUID)"
  # The secret lands in a compose env file: no quotes, $, backslash, backtick or line break.
  [ -n "$teams_password" ] || die "--teams-app-id needs the bot's client secret in NEXTUP_TEAMS_APP_PASSWORD"
  case "$teams_password" in
    *'$'* | *'`'* | *'"'* | *"'"* | *\\* | *' '* | *$'\n'* | *$'\r'*) die "NEXTUP_TEAMS_APP_PASSWORD must not contain \$, quotes, a backtick, a backslash, a space or a line break" ;;
  esac
fi
if [ -n "$proxy_port" ]; then
  [[ "$proxy_port" =~ ^[0-9]{4,5}$ ]] && [ "$proxy_port" -le 65000 ] || die "--behind-proxy takes a port, e.g. 3101"
  [ "$scheme" = https ] || die "--behind-proxy expects an https --origin (the proxy terminates TLS)"
fi
registry="${NEXTUP_REGISTRY:-ghcr.io/nextup-de}"
case "$images" in
  ""|local) app_image=nextup-app:local; migrate_image=nextup-migrate:local; brain_image=nextup-brain:local ;;
  *) [[ "$images" =~ ^(main|[0-9a-f]{7})$ ]] || die "--images is main, a 7-char commit sha or local"
     $build && die "--images and --build exclude each other"
     # images.yml tags each build :sha-<7-char sha>, and :main once CI is green.
     tag="$images"; [ "$images" = main ] || tag="sha-$images"
     app_image="$registry/nextup-app:$tag"; migrate_image="$registry/nextup-migrate:$tag"
     brain_image="$registry/nextup-brain:$tag" ;;
esac
command -v docker >/dev/null || die "docker is not installed"
command -v openssl >/dev/null || die "openssl is not installed"

dir="${dir:-${NEXTUP_INSTANCES:-$here/instances}/$slug}"
env_file="$dir/.env"
compose=(docker compose -f "$here/compose.yml" --env-file "$env_file")

if [ -f "$env_file" ]; then
  echo "Keeping $env_file (secrets are never regenerated)."
  if [ -n "$images" ]; then
    # Pull first: if the tag doesn't exist, the .env still names images that do.
    # A brain only changes with the rest when this instance runs one (--brain or --brain-cloud:
    # both write BRAIN_API_KEY).
    has_brain=false; grep -q '^BRAIN_API_KEY=' "$env_file" && has_brain=true
    if [ "$images" != local ]; then
      docker pull -q "$app_image" >/dev/null && docker pull -q "$migrate_image" >/dev/null \
        || die "could not pull $app_image / $migrate_image - nothing changed"
      if $has_brain; then
        docker pull -q "$brain_image" >/dev/null || die "could not pull $brain_image - nothing changed"
      fi
    fi
    # Only the image lines change; sed -i keeps the file's owner and mode.
    sed -i -e "s|^NEXTUP_APP_IMAGE=.*|NEXTUP_APP_IMAGE=$app_image|" \
           -e "s|^NEXTUP_MIGRATE_IMAGE=.*|NEXTUP_MIGRATE_IMAGE=$migrate_image|" "$env_file"
    echo "Images: $app_image, $migrate_image"
    if $has_brain; then
      sed -i '/^NEXTUP_BRAIN_IMAGE=/d' "$env_file"
      printf 'NEXTUP_BRAIN_IMAGE=%s\n' "$brain_image" >> "$env_file"
      echo "Brain image: $brain_image"
    fi
  fi
else
  mkdir -p "$dir"
  rand() { openssl rand -hex "$1"; }

  # Only the laptop and proxy cases trust X-Forwarded-For from a private address; a public Caddy
  # sees clients directly and must not believe what they send.
  trusted="127.0.0.1/32" mail_port=8025 n8n_port=5678
  if [ -n "$proxy_port" ]; then
    # Everything on the loopback: only the proxy on this machine reaches Caddy. 443 stays unused
    # but needs a valid mapping, so it gets a loopback port of its own.
    site=":80"; http_port="127.0.0.1:$proxy_port"; https_port="127.0.0.1:$((proxy_port + 9))"
    secure=true; trusted="private_ranges"; mail_port=$((proxy_port + 1)); n8n_port=$((proxy_port + 2))
  elif [ "$scheme" = http ]; then
    site=":80"; http_port="${port:-80}"; https_port="8443"; secure=false
  else
    # Let's Encrypt needs the real 80/443; a different https port only makes sense behind NAT.
    site="$host"; http_port="80"; https_port="${port:-443}"; secure=true
  fi

  if [ -z "$app_replicas" ]; then
    app_replicas="$(nproc 2>/dev/null || getconf _NPROCESSORS_ONLN 2>/dev/null || echo 1)"
    [[ "$app_replicas" =~ ^[0-9]+$ ]] || app_replicas=1
    [ "$app_replicas" -le 4 ] || app_replicas=4
  fi
  [[ "$app_replicas" =~ ^[1-8]$ ]] || die "--app-replicas takes a number from 1 to 8"

  profiles=""; seed=false; demo_login=false; smtp=""
  if [ "$stage" = demo ]; then
    # Every demo stack is seeded: acme as acme, any other slug with the same demo people and
    # content under its own name (apps/app/prisma/seed.ts).
    profiles="demo"; demo_login=true; smtp="smtp://mailpit:1025"; seed=true
  fi
  if $n8n; then profiles="${profiles:+$profiles,}n8n"; fi

  (
    umask 077
    cat > "$env_file" <<ENV
# NextUp stack for "$slug" - written by stack/install.sh on $(date -u +%Y-%m-%dT%H:%MZ).
# Holds this stack's secrets. Never commit it, never copy it to another stack.
COMPANY_SLUG=$slug
COMPANY_NAME=$name
APP_ORIGIN=$origin
LANDING_URL=$landing
SITE_ADDRESS=$site
HTTP_PORT=$http_port
HTTPS_PORT=$https_port
COOKIE_SECURE=$secure
APP_REPLICAS=$app_replicas
TRUSTED_PROXIES=$trusted
MAILPIT_PORT=$mail_port
N8N_PORT=$n8n_port
COMPOSE_PROFILES=$profiles
SEED_DEMO=$seed
LOGIN_DEMO_FILL=$demo_login
SMTP_URL=$smtp

# Tickets from the bug icon go to admin.sellux.ch with this stack's own token (Stacks page there).
OPS_URL=$ops_url
OPS_TOKEN=$ops_token

POSTGRES_PASSWORD=$(rand 24)
AUTH_SECRET=$(rand 32)
ADMIN_ACCESS_CODE=$(rand 16)
N8N_ENCRYPTION_KEY=$(rand 32)

# Images: local builds, or GHCR with --images (change them with install.sh --images TAG).
NEXTUP_APP_IMAGE=$app_image
NEXTUP_MIGRATE_IMAGE=$migrate_image
ENV
  )
  echo "Wrote $env_file with new secrets."
fi

# A demo stack that shares its machine (--behind-proxy) holds ~10 MB of data: small Postgres caches, new or existing
# instance. Added once, so a value set by hand stays. Without the lines compose.yml sizes for a 16 GB VM (SIZING.md).
if [ -n "$proxy_port" ] && [ "$stage" = demo ] && ! grep -q '^DB_SHARED_BUFFERS=' "$env_file"; then
  printf '\n# Postgres caches of a demo stack on a shared machine (docs/ops/SIZING.md).\nDB_SHARED_BUFFERS=64MB\nDB_EFFECTIVE_CACHE=256MB\n' >> "$env_file"
  echo "Added small Postgres caches to $env_file (demo stack on a shared machine)."
fi

# The token vault, new or existing instance: added once and never regenerated - a new key would make
# every stored Microsoft 365 connection unreadable (features/connectors/vault.ts).
if ! grep -q '^CONNECTOR_VAULT_KEY=' "$env_file"; then
  printf '\n# Seals people'"'"'s Microsoft 365 connections. Losing it disconnects everyone.\nCONNECTOR_VAULT_KEY=%s\n' "$(openssl rand -hex 32)" >> "$env_file"
  echo "Added CONNECTOR_VAULT_KEY to $env_file."
fi

# Where the instance lives and the two folders the app mounts (stack/compose.yml, SEC D5): the
# break-glass folder is read-only for the app, the logs folder is written by the app's user
# (nextjs, uid 1001). INSTANCE_DIR is written once and never overwritten; the rest is idempotent.
# >>> instance-dirs
if ! grep -q '^INSTANCE_DIR=' "$env_file"; then
  printf '\n# Where this instance lives; compose mounts break-glass/ and logs/ from here.\nINSTANCE_DIR=%s\n' "$(cd "$dir" && pwd)" >> "$env_file"
  echo "Added INSTANCE_DIR to $env_file."
fi
mkdir -p "$dir/break-glass" "$dir/logs"
chmod 0755 "$dir/break-glass"
# backup.sh writes backup-status/last.json here; the app reads it read-only.
mkdir -p "$dir/backup-status"
chmod 0755 "$dir/backup-status"
chmod 0750 "$dir/logs"
if [ "$(id -u)" = 0 ]; then chown 1001:1001 "$dir/logs"; fi
# <<< instance-dirs

# The brain, new or existing instance: its key and settings go in once, and its profile is added.
# --brain-cloud has no BRAIN_MODEL and no ollama; the brain uses the AWS values of the environment.
if { $brain || $brain_cloud; } && ! grep -q '^BRAIN_API_KEY=' "$env_file"; then
  brain_profile=brain; brain_model_line='BRAIN_MODEL=mistral-nemo'
  if $brain_cloud; then brain_profile=brain-cloud; brain_model_line=''; fi
  {
    printf '
# The brain (services/brain) - internal to this stack, called by the app only.
'
    printf 'BRAIN_URL=http://brain:8000
BRAIN_API_KEY=%s
' "$(openssl rand -hex 24)"
    if [ -n "$brain_model_line" ]; then printf '%s
' "$brain_model_line"; fi
    printf 'NEXTUP_BRAIN_IMAGE=%s
' "$brain_image"
  } >> "$env_file"
  sed -i -e "s/^COMPOSE_PROFILES=\$/COMPOSE_PROFILES=$brain_profile/" \
         -e "/^COMPOSE_PROFILES=.\{1,\}/{/\(=\|,\)$brain_profile\(,\|\$\)/!s/\$/,$brain_profile/;}" "$env_file"
  if $brain_cloud; then
    echo "Added the brain to $env_file (no model server: set AWS_ACCESS_KEY_ID and AWS_SECRET_ACCESS_KEY in it)."
  else
    echo "Added the brain to $env_file (model: mistral-nemo, pulled on first start)."
  fi
fi

# Microsoft sign-in, new or existing instance: both lines are set (or replaced) in the .env. The
# secret never appears on a command line (printf is a shell builtin, so ps cannot show it).
if [ -n "$entra_id" ]; then
  sed -i '/^ENTRA_CLIENT_ID=/d;/^ENTRA_CLIENT_SECRET=/d' "$env_file"
  printf 'ENTRA_CLIENT_ID=%s\nENTRA_CLIENT_SECRET=%s\n' "$entra_id" "$entra_secret" >> "$env_file"
  if [ -n "$entra_tenant" ] || grep -q '^ENTRA_TENANT_ID=.' "$env_file"; then
    echo "Set the Entra app in $env_file - add this callback to the app registration:"
  else
    echo "Set the Entra app in $env_file - add the company's tenant ID (--entra-tenant-id, or /admin), and this callback to the app registration:"
  fi
  echo "  $origin/login/microsoft/callback"
fi

# The company's Entra tenant, new or existing instance: the line is set (or replaced) in the .env. The
# migrate service copies it into the company once (apps/app/src/server/bootstrap-company.ts); a tenant
# set or removed in /admin is never overwritten. A demo stage's company comes from the seed instead.
if [ -n "$entra_tenant" ]; then
  if grep -q '^SEED_DEMO=true$' "$env_file"; then
    echo "Not setting the Entra tenant: a demo stack's company comes from the seed. Set it in /admin -> Access."
  else
    sed -i '/^ENTRA_TENANT_ID=/d' "$env_file"
    printf 'ENTRA_TENANT_ID=%s\n' "$entra_tenant" >> "$env_file"
    echo "Set the Entra tenant in $env_file - the company takes it at this start unless /admin already set or removed one."
  fi
fi

# The Teams bot, new or existing instance: the three lines are set (or replaced) in the .env, the
# same way as the Entra app's. The `up` below restarts the app with them.
if [ -n "$teams_id" ]; then
  sed -i '/^TEAMS_APP_ID=/d;/^TEAMS_APP_PASSWORD=/d;/^TEAMS_TENANT_ID=/d' "$env_file"
  printf 'TEAMS_APP_ID=%s\nTEAMS_APP_PASSWORD=%s\nTEAMS_TENANT_ID=%s\n' "$teams_id" "$teams_password" "$teams_tenant" >> "$env_file"
  echo "Set the Teams bot in $env_file - the Azure Bot's messaging endpoint is:"
  echo "  $origin/api/$slug/teams/messages"
fi

if $build; then
  echo "Building images from $repo ..."
  docker build -q -f "$repo/ops/Dockerfile" --target build -t nextup-migrate:local "$repo" >/dev/null
  docker build -q -f "$repo/ops/Dockerfile" --target run -t nextup-app:local "$repo" >/dev/null
  if grep -q '^BRAIN_API_KEY=' "$env_file"; then
    docker build -q -t nextup-brain:local "$repo/services/brain" >/dev/null
  fi
fi

if grep -q '^NEXTUP_APP_IMAGE=nextup-app:local$' "$env_file"; then
  :   # local images: nothing to pull
else
  pull_services=(app migrate)
  if grep -q '^BRAIN_API_KEY=' "$env_file" && ! grep -q '^NEXTUP_BRAIN_IMAGE=nextup-brain:local$' "$env_file"; then
    pull_services+=(brain)
  fi
  "${compose[@]}" pull --quiet "${pull_services[@]}"
fi
"${compose[@]}" up -d --remove-orphans

# Three minutes for the first app process, two more for each further one: they start side by side
# and share the CPU and memory, so four on a busy box can take longer than three minutes.
replicas="$(sed -n 's/^APP_REPLICAS=\([1-8]\)$/\1/p' "$env_file" | tail -n 1)"
tries=$(( 60 + 40 * (${replicas:-1} - 1) ))
echo -n "Waiting for the app to be healthy "
for _ in $(seq 1 "$tries"); do
  # One line per app process (APP_REPLICAS): "healthy" only when they all say it.
  state="$("${compose[@]}" ps app --format '{{.Health}}' 2>/dev/null | sort -u || true)"
  [ "$state" = healthy ] && break
  echo -n "."; sleep 3
done
echo
[ "$state" = healthy ] || { "${compose[@]}" logs --tail 40 migrate app >&2; die "the app did not become healthy"; }

get() { grep -E "^$1=" "$env_file" | cut -d= -f2-; }
echo
echo "NextUp for '$slug' is up:  $(get APP_ORIGIN)"
# The shared code opens /admin on a demo stage only (adminSignIn); a real stage never shows it.
if [ "$(get SEED_DEMO)" = true ]; then
  echo "  Admin:        $(get APP_ORIGIN)/admin   code: $(get ADMIN_ACCESS_CODE)"
else
  echo "  Admin:        $(get APP_ORIGIN)/admin   with Microsoft (Entra role NextUp.Admin) or a console admin's code"
  echo "                no way in yet? the host's operator opens a window:"
  echo "                stack/break-glass.sh $slug open --hours 2 --reason \"<why>\""
fi
if [ "$(get SEED_DEMO)" = true ]; then
  "${compose[@]}" logs --no-log-prefix migrate 2>/dev/null | sed -n '/^login codes/,$p' | sed 's/^/  /' || true
fi
case "$(get COMPOSE_PROFILES)" in *demo*) echo "  Mail inbox:   http://127.0.0.1:$(get MAILPIT_PORT || echo 8025)" ;; esac
echo "  Manage:       stack/ctl.sh $slug ps | logs -f app | down"
