# Contributing

Three of us work in this repo. Kevin (@selluxhenner) is the head engineer. Sam
(@Samito26) is the second maintainer: he decides design and normal changes and
merges his own pull requests. Kevin only needs to see the short list under
"Ask Kevin first". This page is the whole process — if you follow it, nothing you
do can break the project for anyone else.

The one rule that matters most: **nobody pushes to `main`.** Not even Kevin.
Everything goes through a branch and a pull request. GitHub is configured to
reject direct pushes, so if you ever see a "protected branch" error, that's
working as intended — you're on the wrong branch.

---

## First-time setup (once)

```bash
git clone https://github.com/nextup-de/nextup.git
cd nexthub
git config user.name "Your Name"
git config user.email "you@example.com"
```

Install and run the app (needs Node 20+):

```bash
npm install
npm run dev
```

Open http://localhost:3000.

If you use Claude Code: it reads `CLAUDE.md` automatically. Don't tell it to
ignore those rules; they are the same rules as on this page.

---

## Every task — the loop

### 1. Start from a fresh `sammel`

Work PRs go to the branch `sammel`, not to `main`; every 3 hours a train brings `sammel` to `main`
(`docs/ops/SAMMELZUG.md`).

```bash
git checkout sammel
git pull
```

### 2. Make a branch for this one task

```bash
git checkout -b feat/inbox-sort-by-age
```

Prefixes: `feat/` new thing · `fix/` bug · `chore/` housekeeping.
Short, lowercase, dashes. One task = one branch. If you get a second idea while
working, write it down and do it on a new branch afterwards.

### 3. Work and commit

```bash
git add <the files you changed>      # not "git add ." blindly — look at git status first
git commit -m "feat: sort inbox by age, oldest first"
```

Commit as often as you like. Messages: one line, say what and why.

Before you commit, run `git status` and read it. If you see a file you didn't
mean to change (especially `.gitignore`, anything in `.github/`, `package-lock.json`
you didn't intend to touch, or a file ending in `.env`) — **don't add it**, and ask Kevin what happened.

### 4. Push the branch

```bash
git push -u origin feat/inbox-sort-by-age
```

(After the first push, plain `git push` is enough.)

### 5. Open a pull request

Go to the repo on GitHub — there'll be a yellow "Compare & pull request" banner.
Set **base** to `sammel` (or run `gh pr create --base sammel`), fill in the template (what / why / how tested), click
**Create**. Then click **Enable auto-merge**
(or run `gh pr merge --auto --squash`): it merges by itself once the checks are green.
Kevin is added as reviewer automatically only when the PR touches a critical file
(`.github/CODEOWNERS`).

### 6. Wait for the checks and the review

Green checkmark = automated checks passed. Red X = click "Details", read the
error, fix it on your branch, push again — the PR updates by itself.

If someone leaves comments, fix what's asked, push again, reply "done" and resolve
the thread (GitHub won't merge with open threads). When the checks are green, it gets
merged with **Squash and merge**: Sam merges his own, Kevin or Sam the others. A PR on
the "Ask Kevin first" list waits for Kevin's yes.

### 7. Clean up

```bash
git checkout sammel
git pull
git branch -d feat/inbox-sort-by-age
```

Back to step 1 for the next task.

---

## Keeping your branch fresh

If `sammel` moved while you were working (someone else's PR got merged), pull it
into your branch **before** opening the PR, so conflicts land on your machine
and not in the review:

```bash
git checkout sammel && git pull
git checkout feat/your-branch
git merge sammel
```

If git says CONFLICT: open the file(s) it names, look for `<<<<<<<` /
`=======` / `>>>>>>>` markers, decide what the file should look like, delete
the markers, then `git add <file>` and `git commit`. If you're not sure how to
resolve it, stop and ask Kevin or Sam — don't guess and don't delete the other
person's code to make the error go away.

---

## Rights — who may do what

Who may do what (add a step, revise an idea, stop a project …) is Kevin's call, even when the change is small and
comes as part of a feature. Everyone may still build features that need a rights change; the change just has to
be visible. The table of all rights is `docs/RIGHTS.md`. It is generated from the rights code, and a unit test fails
when the two disagree.

The rights code: `apps/app/src/features/*/permissions.ts`, `features/*/rights.ts`, `features/cases/reducer.ts` and
`visibility.ts`, `features/projects/views.ts` and `confirm.ts`, `features/auth/`, `config/roles.ts`.

1. **Rights get their own PR.** Never inside a design or feature PR. Build the feature on the rights as they are,
   and open a small `rights:` PR for what it needs (`fix(rights): the raiser may add steps to their project`).
2. **Change the table with the code.** Run `npm run rights:write -w @nextup/app` and commit `docs/RIGHTS.md`.
   A new action or a new kind of person gets its row or column in `apps/app/tests/unit/rights-table.test.ts`.
3. **Say it in the PR**, under "Rights" in the template: which row changes from what to what, and why. "Kevin said
   yes" is not enough — name the rows, so the answer was to the actual change.
4. **Don't loosen a rights test to make it pass.** If a rights test fails, the rights changed: that is rule 1–3,
   not a test fix.

A PR that touches the rights code gets the `rights` label and a comment with the changed table rows from the
`Rights` workflow, and Kevin is mentioned on it. It doesn't block the merge: approvals stay optional. Merging
it without the table and the PR note is what is not OK.

---

## Merging fast — 50 PRs an hour

Goal: 50 green PRs land within the hour, without anyone clicking.

- **Auto-merge on every PR.** Right after `gh pr create`, run `gh pr merge --auto --squash`. GitHub merges it the moment
  the required checks are green and threads are resolved. Not for a PR on the "Ask Kevin first" list: that one waits
  for Kevin's yes. A draft gets it when it is marked ready.
- **Against `sammel`, side by side** (the Sammelzug, `docs/ops/SAMMELZUG.md`, since 18 Dec 2026). Branch from `sammel`
  and open the PR against it: `gh pr create --base sammel`. It runs the light checks (guard, lint, typecheck, unit
  tests, build, ~3 min) and merges. Every 3 hours one train PR `zug/<time>` brings everything on `sammel` to `main`,
  runs e2e and db-tests once for all of it and lands by itself. A PR does not need to be up to date with `sammel` to
  merge, so independent PRs check and merge in parallel with no rebase. Straight to `main` only: a fix for a red
  `main` or a red train, Dependabot, and a release. A red train: fix it with a PR to `sammel`; the next tick takes it.
- **Stack only when a PR truly needs the one below, and at most 3 deep.** Land a stack with
  `ops/land-stack.sh <top PR>`: it squash-merges the upper PRs into their bases top first and turns on auto-merge for
  the bottom one (based on `sammel`), so the whole stack needs one CI run instead of one per PR. `--dry-run` shows the plan.
- **What a PR's CI costs.** On `sammel` about 3 minutes (guard and three app jobs side by side); a docs-only PR runs
  only guard and the unit tests. A PR to `main` adds e2e in 3 shards and db-tests in 2, about 5 minutes. The image
  build runs on a PR to `main` only when it changes the image (Dockerfile, dependencies, Prisma, Next config, the
  brain), and on any PR with the label `preview`. Before you push, run the checks locally (above): CI is the second
  check, not the first. Collect commits and push once; never push only to start CI.

---

## Ask Kevin first — the short list

Only these need Kevin. Everything else (design, screens, copy, new features, new events and fields, dependencies,
config, refactors) Sam decides and merges.

- **Rights:** who may do what or who sees what (`docs/RIGHTS.md`, its code, `visibility.ts`). Own `rights:` PR.
- **Sign-in and access:** `src/features/auth`, `src/config/roles.ts`, `src/proxy.ts`, a new role.
- **Data that can be lost:** a migration that drops or renames data, or changing what an existing event in
  `features/cases/reducer.ts` means. Adding a field or a new event is normal work.
- **Data leaving the app:** a new external request or AI provider (the list under Code rules).
- **Production and the repo itself:** hosting, deploy, customer releases, secrets, `.github/`, the branch ruleset;
  force-push or anything on `main`. A committed secret: remove it, rotate it, tell Kevin.

---

## What not to do — and why

| Don't | Because |
|---|---|
| `git push origin main` | Blocked, and it bypasses review. |
| `git push --force` / `-f` | Overwrites other people's work. Never on a shared branch. |
| `git add -f something` | Force-adding an ignored file. The ignore is on purpose. |
| Edit anything in `.github/` | CI, deploy and review settings. Ask Kevin. |
| Add a new dependency without a reason | Changes how everyone runs the project. Say why in the PR. |
| Change who may do what inside a feature or design PR | Rights are Kevin's call; mixed in, 20 lines hide in 600. See "Rights" above. |
| Reformat a whole file "to clean it up" | 400-line diffs hide the 3 lines that matter. |
| Commit `.env`, keys, passwords, tokens | It's public the second it's pushed. Rotate it and tell Kevin. |
| Click "bypass" on a push-protection warning | It's telling you there's a secret. Remove it instead. |
| Keep a branch alive for weeks | It will conflict. Ship small, ship often. |

---

## Before you open a PR — checklist

- [ ] `npm run lint`, `npm run typecheck`, `npm test` all pass
- [ ] `npm run build` succeeds
- [ ] The pages you touched load with no console errors
- [ ] Below 760px still works (drag the window narrow)
- [ ] `git status` shows only files you meant to change
- [ ] PR description says what, why, and how you tested it

---

## Getting help

Stuck on git → message Kevin or Sam with the exact command you ran and the exact error.
Stuck on the code → open a **draft** PR with what you have and ask there; it's
easier to help when the code is visible.
