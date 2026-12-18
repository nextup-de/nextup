# Sammelzug: one full CI run per train, not per PR

Kevin, 18 Dec 2026. The same pattern runs in the Stundenplaner since 12 Dec 2026 (its `docs/effizienz.md` § 5).

```text
work PR ──squash──▶ sammel ──(ops/sammelzug.sh tick, every 3 h)──▶ PR zug/<time> ──squash──▶ main
          light CI ~3 min        one train = sammel's tip                full PR CI once, auto-merge
```

## Why

Measured on the PR runs of 4–7 Dec 2026: 6–9 minutes a run, nearly all of it the e2e job (117 Playwright tests on
2 workers, ~6.3 min, plus a ~90 s build) and db-tests (~4.5 min). Every push to every PR ran both, and every merge
ran the whole main tier again (9 jobs: e2e, e2e-db, load, zap, images, deploy). With the train:

| What | Before | Now |
|---|---|---|
| A work PR (base `sammel`) | guard, app, e2e, db-tests: 6–9 min | guard + lint, unit, build side by side: ~3 min |
| A docs-only PR | the same 6–9 min | guard + unit tests |
| e2e and db-tests | every PR push | once a train (3 + 2 shards, ~5 min) |
| main tier (e2e-db, load, zap) and a staging deploy | every merge | once a train |

## How it runs

- `ops/sammelzug.sh tick` runs every 3 hours on Kevin's Mac (launchd `ch.kev.sammelzug-nextup`, script read from
  `origin/sammel`). Anyone can run it by hand; `ops/sammelzug.sh status` shows what is waiting.
- A tick first brings main back into `sammel` (after a train, a hotfix or Dependabot), then opens a train when
  `sammel` has news and none is open. The train PR has auto-merge (squash) on: it lands the moment its required checks
  are green.
- A red train: fix it with a PR to `sammel`. The next tick fast-forwards the train to `sammel` and its CI runs again.
  Find which PR broke it from the train's failing test and the list in its description.
- Never a force-push. `sammel` gets main back with a merge commit (`sammel: train #N is on main (head …)`).

## Branch rules

- `sammel`: required checks guard and app, squash only; no deletion, no force-push. The tick pushes its merge commits
  directly (Kevin's account, bypass for org admins).
- `main`: unchanged ("Protect main"). Straight to `main` only: a fix for a red `main`, Dependabot, a release.

## Trade-off

A change reaches `main` and staging up to ~3 hours later than before, and a red train holds back everything in it
until the fix lands on `sammel`. A shorter cadence means smaller trains and less to search when one is red; a longer
one means fewer CI runs. To change it, edit `StartInterval` in the launchd job.
