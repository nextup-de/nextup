#!/usr/bin/env bash
# Proof that automation.sh does not call a backup good that is not: a restore test passes only when every workflow and
# credential of the backup comes back, and a failed n8n export stops the backup. docker is a stub.
#   bash stack/tests/automation-restore-test.test.sh
cd "$(dirname "${BASH_SOURCE[0]}")/../.." || exit 1
export MSYS_NO_PATHCONV=1
source stack/tests/lib/assert.sh

t_init "OPS automation restore test"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
export NEXTUP_AUTOMATION="$tmp/automation" CALLS="$tmp/calls"
mkdir -p "$NEXTUP_AUTOMATION" "$tmp/bin"
printf 'N8N_ENCRYPTION_KEY=k\nRESTIC_REPOSITORY=s3:example.invalid/b\nRESTIC_PASSWORD=pw\n' > "$NEXTUP_AUTOMATION/.env"

# restic restore writes automation.env; the throwaway n8n prints $N8N_OUT; compose exec exits with $EXEC_RC.
cat > "$tmp/bin/docker" <<'F'
#!/usr/bin/env bash
echo "$*" >> "$CALLS"
case "$1" in
compose) case "$*" in *"exec -T n8n sh"*) exit "${EXEC_RC:-0}" ;; esac ;;
run)
  case "$*" in
    *"--entrypoint sh"*) echo "$N8N_OUT" ;;
    *" restore "*) [ -z "${RESTIC_FAIL:-}" ] || exit 1
      for a in "$@"; do [[ "$a" == *:/restore ]] && { mkdir -p "${a%:/restore}/data/export"; echo N8N_ENCRYPTION_KEY=k > "${a%:/restore}/data/export/automation.env"; }; done ;;
  esac ;;
esac
exit 0
F
chmod +x "$tmp/bin/docker"
run() { : > "$CALLS"; out="$(PATH="$tmp/bin:$PATH" bash stack/automation/automation.sh "$@" 2>&1)"; rc=$?; last="$(tail -n 1 <<< "$out" | cut -d' ' -f2-)"; }

for good in "workflows=1/1 credentials=2/2" "workflows=0/0 credentials=0/0"; do
  N8N_OUT="$good" run restore-test
  t_eq "$good exits 0" 0 "$rc"
  t_eq "$good logs OK last" "automation: restore-test OK" "$last"
done
for bad in "workflows=1/1 credentials=0/2" "workflows=0/1 credentials=2/2" "workflows=1/1 credentials=0/unreadable" ""; do
  N8N_OUT="$bad" run restore-test
  t_eq "'$bad' exits 1" 1 "$rc"
  t_eq "'$bad' logs FAILED last" "automation: restore-test FAILED" "$last"
done
RESTIC_FAIL=1 run restore-test
t_ok "a snapshot that cannot be read exits non-zero" test "$rc" -ne 0
t_eq "and logs FAILED last" "automation: restore-test FAILED" "$last"

EXEC_RC=1 run backup
t_eq "a failed export stops the backup" 1 "$rc"
t_eq "and nothing is stored" 0 "$(grep -c 'restic.* backup ' "$CALLS")"
t_eq "and no 'backup done' is logged" 0 "$(grep -c 'backup done' <<< "$out")"
run backup
t_eq "a good backup exits 0" 0 "$rc"
t_ok "and logs 'backup done'" grep -q 'automation: backup done' <<< "$out"

t_done
