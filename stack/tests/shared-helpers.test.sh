#!/usr/bin/env bash
# Proof for stack/lib: every script finds it through a symlink-free path from any folder, the helpers exist once, and
# the root helper's own copy of the slug rule is the shared one.
#   bash stack/tests/shared-helpers.test.sh
cd "$(dirname "${BASH_SOURCE[0]}")/../.." || exit 1
export MSYS_NO_PATHCONV=1
source stack/tests/lib/assert.sh

t_init "OPS shared helpers"
root="$PWD"
source stack/lib/common.sh

for s in ab acme acme-2 a1 "$(printf 'a%.0s' $(seq 32))"; do t_ok "slug '$s' is valid" valid_slug "$s"; done
for s in "" a -acme acme- Acme "a b" 'a;b' ../x a_b "$(printf 'a%.0s' $(seq 33))" $'ab\ncd'; do
  t_eq "slug $(printf %q "$s") is refused" 1 "$(valid_slug "$s"; echo $?)"
done

rule() { grep -oE '\^\[a-z0-9\]\[a-z0-9-\]\{0,30\}\[a-z0-9\]\$' "$1" | sort -u; }
t_ok "nextup-site.sh keeps the same slug rule" test -n "$(rule stack/provision/nextup-site.sh)" -a "$(rule stack/provision/nextup-site.sh)" = "$(rule stack/lib/common.sh)"
t_eq "nextup-site.sh, which runs as root, sources nothing" 0 "$(grep -cE '^ *(source|\.) ' stack/provision/nextup-site.sh)"
for def in 'hide_codes()' 'fetch_stack()' 'valid_slug()' 'restic_image=' 'RESTIC_CACHE_DIR='; do
  t_eq "$def is defined once" 1 "$(grep -rlF --include='*.sh' --exclude-dir=tests -- "$def" stack | wc -l | tr -d ' ')"
done

t_eq "login codes are dropped from a log" "kept" "$(printf 'admin code: x\nanna  acme-ab12-cd34-ef56\nkept\n' | hide_codes)"

# Each script reaches its own usage or first check, started from another folder by its absolute path.
cd /
export NEXTUP_INSTANCES=/nonexistent NEXTUP_HOME=/nonexistent NEXTUP_PROVISION_ENV=/nonexistent/.env NEXTUP_AUTOMATION=/nonexistent
out() { bash "$@" 2>&1 </dev/null; }
t_ok "backup.sh starts" grep -q "no stack 'acme'" <<< "$(out "$root/stack/backup.sh" acme backup)"
t_ok "rotate-keys.sh starts" grep -q "no stack 'acme'" <<< "$(out "$root/stack/rotate-keys.sh" acme auth)"
t_ok "automation.sh starts" grep -q "not installed" <<< "$(out "$root/stack/automation/automation.sh" backup)"
t_ok "nginx/deploy.sh starts" grep -q "^usage: stage" <<< "$(out "$root/stack/nginx/deploy.sh")"
t_ok "remote/host.sh starts" grep -q "SLUG in /nonexistent/host.conf" <<< "$(out "$root/stack/remote/host.sh" status)"
t_ok "install.sh starts" grep -q -- "--slug must be" <<< "$(out "$root/stack/install.sh" --slug A --origin http://x --stage demo)"
t_ok "agent.sh starts" grep -q "no config at" <<< "$(out "$root/stack/provision/agent.sh")"
cd "$root" || exit 1

t_done
