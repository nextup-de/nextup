#!/usr/bin/env bash
# Sammelzug (docs/ops/SAMMELZUG.md, Kevin 18 Dec 2026): work PRs land on the branch `sammel` with the light checks
# only. A train brings everything new there to main with ONE PR and ONE run of e2e and db-tests.
#
#   ops/sammelzug.sh ready           creates sammel from origin/main if it is missing
#   ops/sammelzug.sh status          what is new on sammel and how the open train stands
#   ops/sammelzug.sh tick [--merge]  one step; safe to run any time (launchd every 3 h, or by hand):
#       - main has what sammel lacks (a train, a hotfix, a Dependabot PR) -> merge main into sammel
#       - no train open, sammel has news   -> branch zug/<time> = sammel's tip, PR to main, auto-merge (squash) on
#       - train open, CI running           -> nothing (pushing to it would restart its CI)
#       - train open, red, sammel has news -> fast-forward the train to sammel (the fix came as a PR to sammel)
#       - train open and green             -> auto-merge lands it by itself; with --merge, squash it now
#   ops/sammelzug.sh after <pr>      after a train was merged by hand: bring main back into sammel
#
# Never a force-push: main comes back into sammel with a merge commit after every train. Runs on macOS (Bash 3.2, BSD
# tools); gh calls have a time limit, because a sleeping Mac can leave them hanging. Ported from the Stundenplaner's
# scripts/ci/sammelzug.sh (12 Dec 2026), which runs the same way.
set -euo pipefail

REPO="${SAMMELZUG_REPO:-nextup-de/nextup}"
SAMMEL=sammel
MARK='^sammel: train '   # subject of the merge commit that brings main back into sammel after a train

limit() { perl -e 'alarm shift; exec @ARGV' "$@"; }
gh_() { limit 120 gh "$@"; }
die() { echo "sammelzug: $*" >&2; exit 1; }

git fetch -q origin
has_sammel() { git rev-parse -q --verify "refs/remotes/origin/$SAMMEL" >/dev/null; }

# Head of the last train (named in the merge commit that brought main back), else where sammel left main
since() {
  local b
  b=$(git log --first-parent --format=%B -1 -E --grep="$MARK" "origin/$SAMMEL" | sed -n 's/.*(head \([0-9a-f]\{40\}\)).*/\1/p' | head -1)
  [ -n "$b" ] && echo "$b" || git merge-base origin/main "origin/$SAMMEL"
}
news() { git log --first-parent --no-merges --format='- %s' "$(since)..origin/$SAMMEL"; }
has_news() { ! git diff --quiet origin/main "origin/$SAMMEL"; }

# Open train: "<number> <branch> <ci>" with ci = green | red | running | none
open_train() {
  gh_ pr list -R "$REPO" --base main --state open --json number,headRefName,statusCheckRollup --jq '
    [.[] | select(.headRefName | startswith("zug/"))][0] // empty
    | [.number, .headRefName,
       (if (.statusCheckRollup | length) == 0 then "none"
        elif any(.statusCheckRollup[]; (.conclusion // .state) as $c | $c == "FAILURE" or $c == "ERROR" or $c == "TIMED_OUT" or $c == "CANCELLED") then "red"
        elif all(.statusCheckRollup[]; (.conclusion // .state) as $c | $c == "SUCCESS" or $c == "NEUTRAL" or $c == "SKIPPED") then "green"
        else "running" end)] | @tsv'
}

open_new_train() {
  local name="zug/$(date -u +%Y%m%d-%H%M%S)" list count url
  list=$(news); count=$(printf '%s\n' "$list" | grep -c '^- ' || true)
  git push -q origin "origin/$SAMMEL:refs/heads/$name"
  url=$(gh_ pr create -R "$REPO" --base main --head "$name" --title "zug: $count PRs from sammel ($(date +%d.%m.%Y\ %H:%M))" \
    --body "$(printf 'Sammelzug (docs/ops/SAMMELZUG.md): everything merged on `sammel` since the last train, with one full PR run.\n\n## Paper\n\nNo Paper frame: a train; each of its PRs filled this on its way to sammel.\n\n## In this train\n\n%s\n' "$list")")
  echo "train opened: $url"
  # Lands by itself the moment the required checks are green. If it is red, the next tick fast-forwards it.
  gh_ pr merge "$url" -R "$REPO" --auto --squash || echo "sammelzug: could not turn on auto-merge for $url" >&2
}

# Bring main back into sammel after a train was squashed onto main. The base of the three-way merge is the train's head:
# main got exactly that content (squash), sammel got new work since. So only what main has besides (a hotfix) comes into
# sammel; a conflict means a hotfix and new work on sammel changed the same lines.
back_into_sammel() {
  local nr="$1" head tree commit
  head=$(gh_ pr view "$nr" -R "$REPO" --json headRefOid --jq .headRefOid)
  git fetch -q origin
  tree=$(git merge-tree --write-tree --merge-base="$head" "origin/$SAMMEL" origin/main) \
    || die "main does not merge into sammel without conflicts (train #$nr): resolve by hand"
  commit=$(git -c user.name=sammelzug -c user.email=sammelzug@localhost commit-tree "$tree" -p "origin/$SAMMEL" -p origin/main -m "sammel: train #$nr is on main (head $head)")
  git push -q origin "$commit:refs/heads/$SAMMEL"
  git fetch -q origin
  echo "sammel has main back after train #$nr"
}

# main comes into sammel when main has something sammel lacks: after a train (base = the train's head, see above), or
# after something was merged straight onto main (hotfix, Dependabot, a PR from before the train; plain three-way merge).
catch_up_main() {
  git merge-base --is-ancestor origin/main "origin/$SAMMEL" && return 0
  local train nr head tree commit
  train=$(gh_ pr list -R "$REPO" --base main --state merged --limit 20 --json number,headRefName,headRefOid,mergedAt --jq '
    [.[] | select(.headRefName | startswith("zug/"))] | sort_by(.mergedAt) | last // empty | [.number, .headRefOid] | @tsv')
  if [ -n "$train" ]; then
    nr=$(echo "$train" | cut -f1); head=$(echo "$train" | cut -f2)
    if git merge-base --is-ancestor "$head" "origin/$SAMMEL" \
       && ! grep -q "(head $head)" < <(git log --first-parent --format=%B "origin/$SAMMEL"); then
      back_into_sammel "$nr"; return 0
    fi
  fi
  tree=$(git merge-tree --write-tree "origin/$SAMMEL" origin/main) \
    || die "main does not merge into sammel without conflicts: resolve by hand"
  commit=$(git -c user.name=sammelzug -c user.email=sammelzug@localhost commit-tree "$tree" -p "origin/$SAMMEL" -p origin/main -m "sammel: main caught up ($(git rev-parse --short origin/main))")
  git push -q origin "$commit:refs/heads/$SAMMEL"
  git fetch -q origin
  echo "sammel caught up with main"
}

case "${1:-status}" in
  ready)
    if has_sammel; then echo "sammel exists"; else git push -q origin "origin/main:refs/heads/$SAMMEL"; echo "sammel created from origin/main"; fi
    ;;
  status)
    has_sammel || die "no branch $SAMMEL (first: $0 ready)"
    echo "New on sammel since the last train:"; news || true
    t=$(open_train); echo "Open train: ${t:-none}"
    ;;
  tick)
    has_sammel || die "no branch $SAMMEL (first: $0 ready)"
    catch_up_main
    t=$(open_train)
    if [ -z "$t" ]; then
      if has_news; then open_new_train; else echo "nothing new on sammel"; fi
      exit 0
    fi
    nr=$(echo "$t" | cut -f1); branch=$(echo "$t" | cut -f2); ci=$(echo "$t" | cut -f3)
    case "$ci" in
      running|none) echo "train #$nr ($branch): CI running" ;;
      red)
        if [ "$(git rev-parse "origin/$branch")" != "$(git rev-parse "origin/$SAMMEL")" ] \
           && git merge-base --is-ancestor "origin/$branch" "origin/$SAMMEL"; then
          git push -q origin "origin/$SAMMEL:refs/heads/$branch"
          echo "train #$nr was red: fast-forwarded to sammel, CI runs again"
        else
          echo "train #$nr is red: fix it with a PR to sammel, then tick (gh pr checks $nr -R $REPO)"; exit 1
        fi
        ;;
      green)
        if [ "${2:-}" = "--merge" ]; then
          gh_ pr merge "$nr" -R "$REPO" --squash
          back_into_sammel "$nr"
        else
          echo "train #$nr is green; auto-merge lands it (or: $0 tick --merge)"
        fi
        ;;
    esac
    ;;
  after)
    [ -n "${2:-}" ] || die "number of the merged train PR missing"
    back_into_sammel "$2"
    ;;
  *) die "unknown: $1 (ready | status | tick [--merge] | after <pr>)" ;;
esac
