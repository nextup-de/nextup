#!/usr/bin/env bash
# Proof for OPS-E1: stage, release and deploy back each stack up (backup.sh pre-migrate) before its
# add-stack.sh, skip a stack whose backup fails, and move a stack without a backup as before.
# Also: a stack pinned by hand (promote) is skipped by release, and unpin puts it back on its track.
# Everything is stubs inside the container host (stack/tests/README.md); no real server.
#   bash stack/tests/box-release.test.sh
cd "$(dirname "${BASH_SOURCE[0]}")/../.." || exit 1
export MSYS_NO_PATHCONV=1
source stack/tests/lib/assert.sh
source stack/tests/lib/host.sh

t_init "OPS box release backs up before migrating"
trap host_down EXIT

host_up || { echo "host_up failed" >&2; exit 1; }

# The box: a copy of stack/ and three instances, all under one temp folder.
host_exec 'bash -s' <<'SETUP' || exit 1
set -e
BOX="$(mktemp -d)"; echo "$BOX" > /tmp/box-path
mkdir -p "$BOX/nextup" "$BOX/instances" "$BOX/bin" "$BOX/build"
cp -a /opt/nextup-src/stack "$BOX/nextup/stack"
rm -rf "$BOX/nextup/stack/instances"
: > "$BOX/calls"; : > "$BOX/fail"
mk() { # slug port track-has-restic
  mkdir -p "$BOX/instances/$1"
  printf 'PORT=%s\nSTAGE=demo\n' "$2" > "$BOX/instances/$1/stack.conf"
  printf 'NEXTUP_APP_IMAGE=x\n' > "$BOX/instances/$1/.env"
  [ "$3" != restic ] || echo 'RESTIC_PASSWORD=secret' >> "$BOX/instances/$1/.env"
}
mk acme 3101 restic; mk globex 3111 none; mk stg 3991 restic

# A stub stack: what a fetched commit holds. Every script only records its call.
cp -a /opt/nextup-src/stack "$BOX/build/stack"
rm -rf "$BOX/build/stack/instances"
cat > "$BOX/build/stack/nginx/ports.md" <<'EOS'
| Slug | Port | Stage | Track | Host | Notes |
|---|---|---|---|---|---|
| acme | 3101 | demo | release | acme.example | |
| globex | 3111 | demo | release | globex.example | |
| stg | 3991 | demo | main | stg.example | |
EOS
cp "$BOX/build/stack/nginx/ports.md" "$BOX/nextup/stack/nginx/ports.md"
for f in nginx/add-stack.sh backup.sh ctl.sh; do
  cat > "$BOX/build/stack/$f" <<'EOS'
#!/usr/bin/env bash
BOX="$(cat /tmp/box-path)"
echo "$(basename "$0") $*" >> "$BOX/calls"
echo "$0" >> "$BOX/call-paths"
if [ "$(basename "$0")" = backup.sh ] && grep -qx "$1" "$BOX/fail"; then exit 1; fi
if [ "$(basename "$0")" = add-stack.sh ] && grep -qx "$1 does not start" "$BOX/fail"; then exit 1; fi
exit 0
EOS
  chmod 755 "$BOX/build/stack/$f"
done
tar czf "$BOX/stack.tgz" -C "$BOX/build" --transform 's,^stack,nextup-x/stack,' stack

# curl hands out that tarball; docker pulls and prints nothing.
# GitHub's compare: eeeeeee is a PR's commit (its file list says "modified", as GitHub does), 0000000 gets no answer.
cat > "$BOX/bin/curl" <<'EOS'
#!/usr/bin/env bash
case "$*" in
  *main...eeeeeee*) echo '{"status": "ahead", "files": [{"status": "modified", "patch": "\"status\": \"behind\""}]}'; exit ;;
  *main...0000000*) exit 22 ;;
  *main...*) echo '{"status": "behind"}'; exit ;;
esac
cat "$(cat /tmp/box-path)/stack.tgz"
EOS
cat > "$BOX/bin/docker" <<'EOS'
#!/usr/bin/env bash
exit 0
EOS
chmod 755 "$BOX/bin/curl" "$BOX/bin/docker"
SETUP

# deploy.sh as deploy, on the box's own copy, with every state file under $BOX.
deploy() { # <args...>
  host_exec 'BOX="$(cat /tmp/box-path)"
    export PATH="$BOX/bin:$PATH" NEXTUP_INSTANCES="$BOX/instances" NEXTUP_DEPLOY_LOG="$BOX/deploy.log" \
      NEXTUP_BACKUP_LOG="$BOX/backup.log" NEXTUP_STAGED="$BOX/staged" NEXTUP_RELEASED="$BOX/released" \
      NEXTUP_DEPLOY_LOCK="$BOX/deploy.lock" NEXTUP_AUTOMATION="$BOX/automation"
    cd "$BOX/nextup" && stack/nginx/deploy.sh '"$*"' 2>&1'
}
calls() { host_exec 'cat "$(cat /tmp/box-path)/calls"'; }
reset_calls() { host_exec ': > "$(cat /tmp/box-path)/calls"; : > "$(cat /tmp/box-path)/call-paths"'; }
# Line number of the first call matching an exact line, or 0.
line_of() { calls | grep -nxF -- "$1" | head -n 1 | cut -d: -f1; }
before() { local a b; a="$(line_of "$1")"; b="$(line_of "$2")"; [ -n "$a" ] && [ -n "$b" ] && [ "$a" -lt "$b" ]; }

# --- release aaaaaaa: acme (restic) backs up first, globex (none) does not, stg is left to stage ---
reset_calls
out="$(deploy release aaaaaaa)"; rc=$?
t_eq "release aaaaaaa exits 0" 0 "$rc"
t_ok "acme: backup.sh pre-migrate before add-stack.sh" before \
  "backup.sh acme pre-migrate aaaaaaa" "add-stack.sh acme 3101 demo --images aaaaaaa"
t_ok "acme: backup taken is printed" grep -q 'backup taken' <<< "$out"
t_eq "globex: moved without a backup call" "1:0" \
  "$(calls | grep -c '^add-stack.sh globex 3111 demo --images aaaaaaa$'):$(calls | grep -c '^backup.sh globex')"
t_ok "output says no backup" grep -q 'no backup' <<< "$out"
t_eq "stg: not moved by release" 0 "$(calls | grep -c ' stg ')"

# --- stage bbbbbbb: stg backs up from its own copy before add-stack.sh ---
reset_calls
out="$(deploy stage bbbbbbb)"; rc=$?
t_eq "stage bbbbbbb exits 0" 0 "$rc"
t_ok "stg: backup.sh pre-migrate before add-stack.sh" before \
  "backup.sh stg pre-migrate bbbbbbb" "add-stack.sh stg 3991 demo --images bbbbbbb"
t_ok "stg: the backup ran from its own copy" bash -c \
  'grep -q "/instances/stg/stack/backup.sh$" <<< "$1"' _ \
  "$(host_exec 'cat "$(cat /tmp/box-path)/call-paths"')"
t_eq "stage touches neither acme nor globex" 0 "$(calls | grep -cE ' (acme|globex) ')"

# --- release ccccccc with acme's backup failing: acme is skipped, globex still moves ---
deploy stage ccccccc >/dev/null
host_exec 'echo acme > "$(cat /tmp/box-path)/fail"'
reset_calls
out="$(deploy release ccccccc)"; rc=$?
t_ok "release ccccccc exits non-zero" test "$rc" -ne 0
t_eq "acme: not moved after a failed backup" 0 "$(calls | grep -c '^add-stack.sh acme ')"
t_eq "globex: still moved" 1 "$(calls | grep -c '^add-stack.sh globex 3111 demo --images ccccccc$')"
t_ok "output names the failed backup" grep -q '!! acme: backup failed' <<< "$out"
t_ok "deploy.log records the failure" host_exec 'grep -q "release ccccccc done (failed=1)" "$(cat /tmp/box-path)/deploy.log"'
host_exec ': > "$(cat /tmp/box-path)/fail"'

# --- a stack that does not come up stops the release: the ones after it stay on the version that works ---
host_exec 'echo "acme does not start" > "$(cat /tmp/box-path)/fail"'
reset_calls
out="$(deploy release ccccccc)"; rc=$?
t_eq "acme does not come up: the release fails" 1 "$rc"
t_eq "globex, after it, is not moved" 0 "$(calls | grep -c '^add-stack.sh globex ')"
t_ok "the output says so" grep -q '!! acme failed - the stacks after it are not moved' <<< "$out"
t_ok "ccccccc does not count as released" host_exec '! grep -q "^ccccccc " "$(cat /tmp/box-path)/released"'
host_exec ': > "$(cat /tmp/box-path)/fail"'

# --- only a commit on main may be staged: its scripts run as the owner of every stack ---
for sha in eeeeeee 0000000; do
  reset_calls
  out="$(deploy stage "$sha")"; rc=$?
  t_eq "stage $sha (a PR's commit / no answer) fails" 1 "$rc"
  t_ok "stage $sha says why" grep -q 'is not on main' <<< "$out"
  t_ok "stage $sha runs nothing" test -z "$(calls)"
  t_ok "stage $sha does not count as staged" host_exec "! grep -q '^$sha ' \"\$(cat /tmp/box-path)/staged\""
done

# --- promote with a failing backup: nothing moves, and deploy.log says so ---
host_exec 'echo acme > "$(cat /tmp/box-path)/fail"'
reset_calls
out="$(deploy promote acme ccccccc)"; rc=$?
t_eq "promote with a failed backup exits 1" 1 "$rc"
t_eq "promote with a failed backup moves nothing" 0 "$(calls | grep -c '^add-stack.sh')"
t_ok "deploy.log records the failed promote" host_exec 'grep -q "promote acme ccccccc failed: backup failed" "$(cat /tmp/box-path)/deploy.log"'
host_exec ': > "$(cat /tmp/box-path)/fail"'

# --- pinned by hand: release skips it; unpin puts it back on the last released sha ---
deploy promote globex ccccccc >/dev/null
reset_calls
out="$(deploy release ccccccc)"; rc=$?
t_eq "release with globex pinned: no add-stack.sh for globex" 0 "$(calls | grep -c '^add-stack.sh globex ')"
t_ok "release says globex stays pinned" grep -q '== globex stays at ccccccc (pinned' <<< "$out"
host_exec 'BOX="$(cat /tmp/box-path)"; echo "ddddddd $(date -u +%FT%TZ)" >> "$BOX/released"'
reset_calls
out="$(deploy unpin globex)"; rc=$?
t_eq "unpin globex exits 0" 0 "$rc"
t_eq "unpin: globex moved to the last released sha" 1 "$(calls | grep -c '^add-stack.sh globex 3111 demo --images ddddddd$')"
t_ok "unpin: PINNED= gone from stack.conf" host_exec '! grep -q "^PINNED=" "$(cat /tmp/box-path)/instances/globex/stack.conf"'
t_ok "unpin: its own stack/ copy is gone" host_exec '[ ! -d "$(cat /tmp/box-path)/instances/globex/stack" ]'
t_ok "unpin: ran the shared stack/'s add-stack.sh" bash -c \
  'grep -q "/nextup/stack/nginx/add-stack.sh$" <<< "$1"' _ \
  "$(host_exec 'cat "$(cat /tmp/box-path)/call-paths"')"
t_ok "deploy.log records the unpin" host_exec 'grep -q "unpin globex done" "$(cat /tmp/box-path)/deploy.log"'
reset_calls
out="$(deploy unpin globex)"; rc=$?
t_eq "unpin of a stack that is not pinned exits 0" 0 "$rc"
t_ok "and says it already follows its track" grep -q 'already follows its track' <<< "$out"
t_eq "and moves nothing" 0 "$(calls | grep -c '^add-stack.sh')"
host_exec 'BOX="$(cat /tmp/box-path)"; cd "$BOX/nextup"
  SSH_ORIGINAL_COMMAND="unpin globex" NEXTUP_DEPLOY_LOG="$BOX/deploy.log" stack/nginx/deploy.sh >/dev/null 2>&1'
t_eq "forced command 'unpin globex' is refused with exit 2" 2 "$?"

# --- a forced command still cannot deploy ---
host_exec 'BOX="$(cat /tmp/box-path)"; cd "$BOX/nextup"
  SSH_ORIGINAL_COMMAND="deploy main" NEXTUP_DEPLOY_LOG="$BOX/deploy.log" stack/nginx/deploy.sh >/dev/null 2>&1'
t_eq "forced command 'deploy main' is refused with exit 2" 2 "$?"

t_done
