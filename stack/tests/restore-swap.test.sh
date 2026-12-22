#!/usr/bin/env bash
# Proof that `stack/backup.sh <slug> restore` never loses the live data: the snapshot is loaded into a second
# database, and a failure before the swap leaves the live one as it was. The database is a real, throwaway Postgres;
# compose and restic are a stub. Needs Docker, but no Docker-in-Docker host.
#   bash stack/tests/restore-swap.test.sh
cd "$(dirname "${BASH_SOURCE[0]}")/../.." || exit 1
export MSYS_NO_PATHCONV=1
source stack/tests/lib/assert.sh

t_init "OPS restore keeps the old data"
tmp="$(mktemp -d)"
export PG="nextup-restore-swap-$$" REAL_DOCKER DUMP="$tmp/db.dump" CALLS="$tmp/calls"
REAL_DOCKER="$(command -v docker)"
trap '"$REAL_DOCKER" rm -fv "$PG" >/dev/null 2>&1; rm -rf "$tmp"' EXIT

image="$(awk '/^  [A-Za-z0-9_-]+:/{f=($1=="db:")} f&&$1=="image:"{print $2; exit}' stack/compose.yml)"
"$REAL_DOCKER" run -d --name "$PG" -e POSTGRES_USER=nextup -e POSTGRES_PASSWORD=x -e POSTGRES_DB=nextup "$image" >/dev/null || exit 1
# Over TCP: the image's first, temporary server listens on the socket only.
for _ in $(seq 1 60); do "$REAL_DOCKER" exec "$PG" pg_isready -q -h 127.0.0.1 -U nextup && break; sleep 0.5; done

# docker compose ... exec -T db CMD runs CMD in the throwaway Postgres; stop/up are recorded; `docker run` is restic,
# whose restore hands out $DUMP. FAIL_SWAP=1 makes the renames fail, as with a session that will not go away.
mkdir "$tmp/bin"
cat > "$tmp/bin/docker" <<'F'
#!/usr/bin/env bash
case "$1" in
compose)
  while [ $# -gt 0 ]; do
    case "$1" in
      exec) shift 3
        if [ -n "${FAIL_SWAP:-}" ] && [[ "$*" == *"RENAME TO"* ]]; then echo "ERROR: database is being accessed" >&2; exit 1; fi
        exec "$REAL_DOCKER" exec -i "$PG" "$@" ;;
      stop|up) echo "$*" >> "$CALLS"; exit 0 ;;
    esac
    shift
  done ;;
run)
  prev=""
  for a in "$@"; do
    [ "$prev" = -v ] && [[ "$a" == *:/restore ]] && work="${a%:/restore}"
    prev="$a"
  done
  if [ -n "${work:-}" ]; then mkdir -p "$work/data/stack"; cp "$DUMP" "$work/data/stack/db.dump"; fi ;;
esac
exit 0
F
chmod +x "$tmp/bin/docker"

export NEXTUP_INSTANCES="$tmp/instances"
mkdir -p "$NEXTUP_INSTANCES/acme"
printf 'COMPANY_SLUG=acme\nRESTIC_PASSWORD=pw\nRESTIC_REPOSITORY=s3:example.invalid/bucket\n' > "$NEXTUP_INSTANCES/acme/.env"

sql() { "$REAL_DOCKER" exec "$PG" psql -q -U nextup -d "${2:-nextup}" -tAc "$1"; }
dbs() { sql "SELECT count(*) FROM pg_database WHERE datname LIKE '$1'" postgres; }
restore() { : > "$CALLS"; out="$(printf 'acme\n' | PATH="$tmp/bin:$PATH" bash stack/backup.sh acme restore abcd1234 2>&1)"; rc=$?; }
untouched() { # <case>: the live data is what it was, nothing is left over
  t_eq "$1: restore exits 1" 1 "$rc"
  t_eq "$1: the live data is still there" live "$(sql 'SELECT name FROM "Company"')"
  t_eq "$1: the half-loaded database is gone" 0 "$(dbs nextup_restore)"
  t_eq "$1: no second copy is left" 0 "$(dbs 'nextup_before_%')"
  t_ok "$1: it says the live database is unchanged" grep -q 'live database is unchanged' <<< "$out"
}

sql 'CREATE TABLE "Company" (name text); INSERT INTO "Company" VALUES ('"'snapshot'"');
     CREATE TABLE _prisma_migrations (finished_at timestamptz); INSERT INTO _prisma_migrations VALUES (now())'
"$REAL_DOCKER" exec "$PG" pg_dump -U nextup -d nextup -Fc > "$tmp/good.dump"
sql "UPDATE \"Company\" SET name = 'live'"

# --- a snapshot that does not load -------------------------------------------------------------------
head -c $(( $(wc -c < "$tmp/good.dump") * 7 / 10 )) "$tmp/good.dump" > "$DUMP"
restore; untouched "cut-off dump"
t_eq "cut-off dump: the app was never stopped" "" "$(cat "$CALLS")"

"$REAL_DOCKER" exec "$PG" sh -c 'createdb -U nextup empty && pg_dump -U nextup -d empty -Fc && dropdb -U nextup empty' > "$DUMP"
restore; untouched "dump without a company"
t_eq "dump without a company: the app was never stopped" "" "$(cat "$CALLS")"

# --- the swap does not work --------------------------------------------------------------------------
cp "$tmp/good.dump" "$DUMP"
export FAIL_SWAP=1; restore; unset FAIL_SWAP
untouched "failed swap"
t_eq "failed swap: the app is started again" "stop app|up -d --no-deps --no-recreate app|" "$(tr '\n' '|' < "$CALLS")"

# --- a good restore, with a session still open on the live database -----------------------------------
"$REAL_DOCKER" exec -d "$PG" psql -U nextup -d nextup -c 'SELECT pg_sleep(60)'
restore
[ "$rc" -eq 0 ] || printf '%s\n' "$out" >&2
t_eq "good restore exits 0" 0 "$rc"
t_eq "the live database holds the snapshot" snapshot "$(sql 'SELECT name FROM "Company"')"
kept="$(sql "SELECT datname FROM pg_database WHERE datname LIKE 'nextup_before_%'" postgres)"
t_ok "the output names the kept database" grep -q "kept as $kept\\." <<< "$out"
t_eq "the kept database holds the old data" live "$(sql 'SELECT name FROM "Company"' "$kept")"
t_eq "the app is stopped, then started" "stop app|up -d --no-deps --no-recreate app|" "$(tr '\n' '|' < "$CALLS")"

# --- no live database at all: the disaster case -------------------------------------------------------
sql 'DROP DATABASE nextup WITH (FORCE)' postgres
restore
t_eq "restore without a live database exits 0" 0 "$rc"
t_eq "and the snapshot is live" snapshot "$(sql 'SELECT name FROM "Company"')"

t_done
