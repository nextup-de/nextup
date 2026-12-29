#!/usr/bin/env bash
# Proof for `deploy.sh stage`: a stage that moves nothing leaves no images behind. On 24 Dec 2026 staging was stopped
# on purpose, every merge to main still pulled ~3 GB and nothing pruned them, until the box's disk was full.
#   bash stack/tests/stage-disk.test.sh
cd "$(dirname "${BASH_SOURCE[0]}")/../.." || exit 1
export MSYS_NO_PATHCONV=1
source stack/tests/lib/assert.sh

t_init "OPS a stage that moves nothing leaves no images behind"
box="$(mktemp -d)"
trap 'rm -rf "$box"' EXIT
mkdir -p "$box/bin" "$box/instances/staging"

# Stub docker: every call is one line in calls; the box holds four sha tags; a pull works unless PULL_FAILS is set.
cat > "$box/bin/docker" <<'EOF'
#!/usr/bin/env bash
echo "$*" >> "$BOX/calls"
case "$1" in
  pull) [ -z "${PULL_FAILS:-}" ] || exit 1 ;;
  images) printf 'sha-4444444\nsha-3333333\nsha-2222222\nsha-1111111\n' ;;
  ps) echo "ghcr.io/nextup-de/nextup-app:sha-1111111" ;;
esac
EOF
printf '#!/usr/bin/env bash\nexit 0\n' > "$box/bin/flock"
printf '#!/usr/bin/env bash\necho "{\\"status\\": \\"behind\\"}"\n' > "$box/bin/curl"  # GitHub: the commit is on main
chmod +x "$box/bin/docker" "$box/bin/flock" "$box/bin/curl"

stage() {  # [VAR=value...]: runs `stage 5555555`, prints its output and its exit code
  : > "$box/calls"
  env PATH="$box/bin:$PATH" BOX="$box" HOME="$box" NEXTUP_INSTANCES="$box/instances" NEXTUP_DEPLOY_LOG="$box/deploy.log" \
    NEXTUP_STAGED="$box/staged" NEXTUP_RELEASED="$box/released" NEXTUP_DEPLOY_LOCK="$box/lock" "$@" \
    bash stack/nginx/deploy.sh stage 5555555 2>&1
  echo "rc=$?"
}
calls() { grep -c "^$1" "$box/calls"; }

touch "$box/instances/staging/.env"
printf 'PORT=3991\nSTAGE=demo\nTRACK=main\nSTOPPED=true\n' > "$box/instances/staging/stack.conf"
out="$(stage)"
t_eq "staging stopped: the stage fails" "rc=1" "$(tail -n 1 <<< "$out")"
t_ok "staging stopped: it says so" grep -q "no main-track stack is running" <<< "$out"
t_eq "staging stopped: nothing is pulled" 0 "$(calls pull)"
t_ok "staging stopped: an old, unused tag goes" grep -qx "rmi ghcr.io/nextup-de/nextup-migrate:sha-2222222" "$box/calls"
t_ok "staging stopped: the brain's old tags go too" grep -qx "rmi ghcr.io/nextup-de/nextup-brain:sha-2222222" "$box/calls"
t_eq "staging stopped: a tag a container uses stays" 0 "$(calls "rmi ghcr.io/nextup-de/nextup-app:sha-1111111")"
t_ok "staging stopped: nothing counts as staged" test ! -e "$box/staged"

printf 'PORT=3991\nSTAGE=demo\nTRACK=main\n' > "$box/instances/staging/stack.conf"
out="$(stage PULL_FAILS=1)"
t_eq "a pull that breaks off: the stage fails" "rc=1" "$(tail -n 1 <<< "$out")"
t_eq "a pull that breaks off: staging runs, so it was tried" 1 "$(calls pull)"
t_ok "a pull that breaks off: old tags go all the same" grep -q "^rmi " "$box/calls"

printf 'PORT=3991\nSTAGE=demo\nTRACK=main\nPINNED=1111111\n' > "$box/instances/staging/stack.conf"
out="$(stage)"
t_eq "staging pinned: the stage fails" "rc=1" "$(tail -n 1 <<< "$out")"
t_ok "staging pinned: old tags go all the same" grep -q "^rmi " "$box/calls"

t_done
