#!/usr/bin/env bash
# Proof that a demo stack on a shared machine gets small Postgres caches, once, and every other stack keeps the sizes of
# docs/ops/SIZING.md. Host-free; docker only renders the compose file.
#   bash stack/tests/demo-memory.test.sh
cd "$(dirname "${BASH_SOURCE[0]}")/../.." || exit 1
export MSYS_NO_PATHCONV=1
source stack/tests/lib/assert.sh

t_init "OPS small Postgres caches for a demo stack on a shared machine"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

# install.sh's own step, run on a bare .env: PROXY_PORT STAGE
step="$(sed -n '/^# A demo stack that shares its machine/,/^# The token vault/p' stack/install.sh | sed '$d')"
t_ok "the step is found in install.sh" grep -q 'DB_SHARED_BUFFERS=64MB' <<< "$step"
run() { env_file="$tmp/.env" proxy_port="$1" stage="$2" bash -euo pipefail -c "$step" >/dev/null; }
has() { grep -c "^DB_SHARED_BUFFERS=$1\$" "$tmp/.env"; }

echo "COMPANY_SLUG=acme" > "$tmp/.env"
run "" demo; t_eq "a demo stack on its own machine: unchanged" 0 "$(grep -c '^DB_' "$tmp/.env")"
run 3101 real; t_eq "a real stack on a shared machine: unchanged" 0 "$(grep -c '^DB_' "$tmp/.env")"
run 3101 demo; t_eq "a demo stack on a shared machine: 64MB" 1 "$(has 64MB)"
run 3101 demo; t_eq "the next release adds nothing" 2 "$(grep -c '^DB_' "$tmp/.env")"
printf 'COMPANY_SLUG=acme\nDB_SHARED_BUFFERS=1GB\n' > "$tmp/.env"
run 3101 demo; t_eq "a value set by hand stays" "1 0" "$(has 1GB) $(has 64MB)"

# What compose makes of it.
buffers() {  # [extra .env line]
  printf '%s\n' INSTANCE_DIR=/srv/nextup/t POSTGRES_PASSWORD=p AUTH_SECRET=s ADMIN_ACCESS_CODE=c COMPANY_SLUG=t \
    APP_ORIGIN=http://localhost:8080 SITE_ADDRESS=:80 N8N_ENCRYPTION_KEY=k "$@" > "$tmp/render.env"
  docker compose --env-file "$tmp/render.env" -f stack/compose.yml config | grep -oE '(shared_buffers|effective_cache_size)=[0-9A-Z]+' | tr '\n' ' '
}
t_eq "compose without the lines: the 16 GB VM" "shared_buffers=4GB effective_cache_size=10GB " "$(buffers "")"
t_eq "compose with the lines" "shared_buffers=64MB effective_cache_size=256MB " "$(buffers DB_SHARED_BUFFERS=64MB DB_EFFECTIVE_CACHE=256MB)"

t_done
