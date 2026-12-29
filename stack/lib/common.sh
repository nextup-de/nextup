# shellcheck shell=bash
# Helpers several stack scripts share. Sourced, never run. Defines functions only: sourcing changes nothing.
#
# stack/provision/nextup-site.sh is the one script that may NOT source this file: it runs as root from a root-owned
# copy in /usr/local/sbin, and stack/ belongs to the deploy user. It keeps its own slug rule;
# stack/tests/shared-helpers.test.sh fails when the two differ.

# The slug of a company stack. The same rule as isValidSlug() in apps/app/src/features/auth/request.ts.
valid_slug() { [[ "$1" =~ ^[a-z0-9][a-z0-9-]{0,30}[a-z0-9]$ ]]; }

# CI logs are no place for secrets: drop the admin code and any login codes.
hide_codes() { grep -vE 'code:|[a-z0-9]+-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}\s*$' || true; }

# stack/ of one commit into DEST (replaced when it exists), from the commit's tarball. Returns 1, without a DEST, when
# the download fails or one of the FILEs is missing in it.
fetch_stack() {  # url dest file...
  local url="$1" dest="$2" tmp f; shift 2
  tmp="$(mktemp -d)" || return 1
  curl -fsSL --max-time 60 "$url" | tar xz -C "$tmp" --wildcards '*/stack/' || { rm -rf "$tmp"; return 1; }
  rm -rf "$dest"
  mv "$tmp"/*/stack "$dest" || { rm -rf "$tmp"; return 1; }
  rm -rf "$tmp"
  # Never let a download carry secrets or instances in. What is left holds no secret, so everyone may read it (the
  # containers mount files from it).
  rm -rf "$dest/instances"
  chmod -R go+rX "$dest"
  for f in "$@"; do [ -f "$dest/$f" ] || { rm -rf "$dest"; return 1; }; done
}

# Every release pulls a new app (~0.4 GB) and migrate (~2.8 GB) image; left alone they filled a 75 GB disk in one day
# (28 Sep: Postgres of a new stack could not start). Keep :main and the two newest sha tags of each (for a rollback);
# never one a container still uses. All of them can be pulled again.
prune_images() {
  local registry="${NEXTUP_REGISTRY:-ghcr.io/nextup-de}" repo used t n
  used="$(docker ps -a --format '{{.Image}}' | sort -u)"
  for repo in nextup-app nextup-migrate nextup-brain; do
    n=0
    while read -r t; do
      n=$((n + 1)); [ "$n" -le 2 ] && continue
      grep -qxF "$registry/$repo:$t" <<< "$used" && continue
      docker rmi "$registry/$repo:$t" >/dev/null 2>&1 || true
    done < <(docker images "$registry/$repo" --format '{{.Tag}}' | grep '^sha-')
  done
  docker image prune -f >/dev/null 2>&1 || true
  echo "images pruned; disk: $(df -h / | awk 'NR==2 { print $4 " free" }')"
}
