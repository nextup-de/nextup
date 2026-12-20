#!/usr/bin/env bash
# Land a stack of PRs (each one based on the one below) with one CI run instead of one per PR.
#
#   ops/land-stack.sh <top PR number>            # do it
#   ops/land-stack.sh <top PR number> --dry-run  # only show what would happen
#
# Why: CI runs only for PRs against main, and main takes squash merges only. Landing a stack one PR at a time means
# a fresh CI run per PR, one after the other (42 PRs ≈ 5.5 hours on 4 Dec 2026). This script:
#   1. walks down from the top PR to the bottom one (the PR whose base is main, or sammel: docs/ops/SAMMELZUG.md),
#   2. squash-merges every PR above the bottom into its own base, top first (no CI on those bases, so this takes
#      seconds; each PR shows as merged),
#   3. turns on auto-merge (squash) for the bottom PR, which now holds the whole stack. Its CI runs once, and GitHub
#      merges it when the checks are green. The commit message lists every PR of the stack.
#
# A PR with the label `rights` is on the "Ask Kevin first" list (CLAUDE.md): the script stops unless --rights-ok is
# given. On a merge conflict it stops and says what to do; run it again with the same top PR number afterwards
# (PRs already merged are skipped).
set -euo pipefail

top="${1:?usage: ops/land-stack.sh <top PR number> [--dry-run] [--rights-ok]}"
shift
dry=false; rights_ok=false
for a in "$@"; do
  case "$a" in
    --dry-run) dry=true ;;
    --rights-ok) rights_ok=true ;;
    *) echo "unknown option: $a" >&2; exit 2 ;;
  esac
done

repo="$(gh repo view --json nameWithOwner --jq .nameWithOwner)"
main="$(gh repo view --json defaultBranchRef --jq .defaultBranchRef.name)"

# Every open PR: number, head, base, state of draft, labels, title.
open_prs="$(gh pr list --repo "$repo" --state open --limit 500 \
  --json number,headRefName,baseRefName,isDraft,labels,title \
  --jq '.[] | [.number, .headRefName, .baseRefName, .isDraft, ([.labels[].name] | join(",")), .title] | @tsv')"

pr_field() { # pr_field <number> <column 1-6>
  awk -F'\t' -v n="$1" -v c="$2" '$1 == n { print $c }' <<<"$open_prs"
}
pr_by_head() { # the open PR whose head is this branch
  awk -F'\t' -v h="$1" '$2 == h { print $1 }' <<<"$open_prs"
}

if [ -z "$(pr_field "$top" 1)" ]; then
  echo "PR #$top is not open. Give the highest PR of the stack that is still open." >&2
  exit 1
fi

chain=()   # top first
n="$top"
while :; do
  chain+=("$n")
  base="$(pr_field "$n" 3)"
  { [ "$base" = "$main" ] || [ "$base" = sammel ]; } && break
  below="$(pr_by_head "$base")"
  if [ -z "$below" ]; then
    echo "PR #$n is based on '$base', and no open PR has that branch as its head. Retarget #$n to sammel (or $main) first." >&2
    exit 1
  fi
  n="$below"
done
bottom="${chain[${#chain[@]}-1]}"

echo "Stack of ${#chain[@]} PRs, top first: ${chain[*]/#/#}"
echo "Bottom (lands on $(pr_field "$bottom" 3)): #$bottom $(pr_field "$bottom" 6)"

stop=false
for n in "${chain[@]}"; do
  if [ "$(pr_field "$n" 4)" = "true" ]; then echo "  #$n is a draft." >&2; stop=true; fi
  if [[ ",$(pr_field "$n" 5)," == *",rights,"* ]] && ! $rights_ok; then
    echo "  #$n has the label 'rights' (Ask Kevin first). Run again with --rights-ok once Kevin said yes." >&2
    stop=true
  fi
done
$stop && exit 1

if $dry; then
  for n in "${chain[@]}"; do
    [ "$n" = "$bottom" ] && echo "would turn on auto-merge for #$n" || echo "would squash-merge #$n into $(pr_field "$n" 3)"
  done
  exit 0
fi

for n in "${chain[@]}"; do
  [ "$n" = "$bottom" ] && break
  # GitHub needs a moment after the merge above to know whether this one is mergeable.
  for _ in 1 2 3 4 5 6; do
    state="$(gh pr view "$n" --repo "$repo" --json mergeable --jq .mergeable)"
    [ "$state" != "UNKNOWN" ] && break
    sleep 5
  done
  if ! gh pr merge "$n" --repo "$repo" --squash; then
    head="$(pr_field "$n" 2)"; base="$(pr_field "$n" 3)"
    cat >&2 <<EOF

#$n could not be merged into $base (state: $state). Fix it, then run this script again with #$n as the top:
  git fetch origin && git checkout $head && git merge origin/$base
  # resolve, commit, git push (no force)
  ops/land-stack.sh $n
EOF
    exit 1
  fi
  echo "  #$n merged into $(pr_field "$n" 3)"
done

body="$(mktemp)"
{
  echo "Lands a stack of ${#chain[@]} PRs in one squash (ops/land-stack.sh), bottom first:"
  echo
  for (( i=${#chain[@]}-1; i>=0; i-- )); do
    echo "- #${chain[$i]} $(pr_field "${chain[$i]}" 6)"
  done
} > "$body"

subject="$(pr_field "$bottom" 6) (#$bottom"
[ "${#chain[@]}" -gt 1 ] && subject="$subject–#$top"
subject="$subject)"

gh pr merge "$bottom" --repo "$repo" --auto --squash --subject "$subject" --body-file "$body" \
  || gh pr merge "$bottom" --repo "$repo" --squash --subject "$subject" --body-file "$body"
rm -f "$body"
echo "#$bottom holds the stack now: auto-merge is on, it lands when its checks are green."
