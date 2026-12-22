# shellcheck shell=bash
# restic in its image, for the scripts that back up. Sourced, never run.
restic_image="restic/restic:0.19.1"
# More `docker run` options of the next call (mounts, --hostname), set by the caller.
restic_opts=()
# Set by restic_s3: credentials for an s3: repository, passed by name so that no value shows in `ps`.
restic_s3_opts=()

# Key and secret of an s3: repository; without both, restic gets none - never the app's own AWS_* lines (Bedrock).
restic_s3() {  # access-key-id secret-access-key
  restic_s3_opts=()
  unset AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY
  [ -n "$1" ] && [ -n "$2" ] || return 0
  export AWS_ACCESS_KEY_ID="$1" AWS_SECRET_ACCESS_KEY="$2"
  restic_s3_opts=(-e AWS_ACCESS_KEY_ID -e AWS_SECRET_ACCESS_KEY)
}

# As the calling user, so restored files and a local repository stay theirs, not root's. An absolute path is a
# repository on this machine and is mounted at /repo; any other kind (s3:, sftp:, rest:) is passed on as it is.
# Docker is $docker_cmd when the caller sets it.
restic_run() {  # repository password restic-args...
  local repo="$1" pw="$2" target="$1" mounts=(); shift 2
  if [[ "$repo" = /* ]]; then mkdir -p "$repo"; mounts=(-v "$repo:/repo"); target=/repo; fi
  RESTIC_PASSWORD="$pw" "${docker_cmd:-docker}" run --rm --user "$(id -u):$(id -g)" -e RESTIC_CACHE_DIR=/tmp/restic-cache \
    -e RESTIC_PASSWORD -e RESTIC_REPOSITORY="$target" ${restic_s3_opts[@]+"${restic_s3_opts[@]}"} \
    ${mounts[@]+"${mounts[@]}"} ${restic_opts[@]+"${restic_opts[@]}"} "$restic_image" "$@"
}
