#!/usr/bin/env bash
# Proof that health.sh notices a restore test that did not pass: only a recent "restore-test OK" counts.
# health.sh is a Linux script (GNU date, /proc); elsewhere the test runs itself in a container.
#   bash stack/tests/health-backups.test.sh
cd "$(dirname "${BASH_SOURCE[0]}")/../.." || exit 1
if [ "$(uname)" != Linux ]; then
  image="$(awk '/^  [A-Za-z0-9_-]+:/{f=($1=="db:")} f&&$1=="image:"{print $2; exit}' stack/compose.yml)"
  MSYS_NO_PATHCONV=1 exec docker run --rm --network none -v "$PWD/stack:/m/stack:ro" --entrypoint bash "$image" /m/stack/tests/health-backups.test.sh
fi
source stack/tests/lib/assert.sh

t_init "OPS health: backups and restore tests"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/instances" "$tmp/bin"
printf '#!/bin/sh\nprintf 200\n' > "$tmp/bin/curl"; chmod +x "$tmp/bin/curl"
printf 'BACKUP_NAMES=acme\n' > "$tmp/health.env"

at() { date -u -d "$1" +%FT%TZ; }
# state <log lines...>: what `health.sh --list` says about acme's restore test ("" = no such check)
state() {
  { echo "$(at '-20 days') acme: backup done (1M)"; printf '%s\n' "$@"; echo "$(at '-1 hour') acme: backup done (1M)"; } > "$tmp/backup.log"
  PATH="$tmp/bin:$PATH" NEXTUP_HOME="$tmp" NEXTUP_INSTANCES="$tmp/instances" bash stack/health.sh --list | awk '/restore-test acme/ {print $1}'
}
t_eq "a recent OK passes" ok "$(state "$(at '-2 days') acme: restore-test latest: companies=1" "$(at '-2 days') acme: restore-test OK")"
t_eq "FAILED fails" FAIL "$(state "$(at '-9 days') acme: restore-test OK" "$(at '-2 days') acme: restore-test FAILED")"
t_eq "credentials=0 without a verdict fails" FAIL "$(state "$(at '-2 days') acme: restore-test: workflows=1 credentials=0")"
t_eq "a test that broke off after its numbers fails" FAIL "$(state "$(at '-9 days') acme: restore-test OK" "$(at '-2 days') acme: restore-test latest: companies=1")"
t_eq "an OK from 10 days ago fails: the weekly test stopped" FAIL "$(state "$(at '-10 days') acme: restore-test OK")"
t_eq "backed up for 20 days and never tested fails" FAIL "$(state)"
echo "$(at '-1 day') acme: backup done (1M)" > "$tmp/backup.log"
t_eq "a stack from yesterday has no restore-test check yet" "" \
  "$(PATH="$tmp/bin:$PATH" NEXTUP_HOME="$tmp" NEXTUP_INSTANCES="$tmp/instances" bash stack/health.sh --list | awk '/restore-test acme/ {print $1}')"

t_done
