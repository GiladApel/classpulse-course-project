#!/usr/bin/env bash
# Runs on the server, from the folder of a release ($ROOT/releases/<id>/release.sh); $ROOT/current points to the live one
# and $ROOT/previous to the one before it.
#   release.sh up         start this release; when it does not start or fails the smoke test, the one before it returns
#   release.sh back       return to the release before the live one (the data stays as it is)
#   release.sh backup     the daily backup (cron)
#   release.sh restore <daily-….tar.gz>
# Nothing of the live data is deleted here: what a rollback or a restore replaces moves to $ROOT/replaced/.
set -euo pipefail
HERE=$(cd "$(dirname "$(readlink -f "$0")")" && pwd)
ROOT=$(cd "$HERE/../.." && pwd)
THIS=$(basename "$HERE")
cd "$ROOT"
setting() { sed -n "s/^$1=//p" .env | tail -1; }
STACK=$(setting STACK) WEB_PORT=$(setting WEB_PORT)
export STACK=${STACK:-classpulse} WEB_PORT=${WEB_PORT:-8092}
NOW=$(date -u +%Y%m%d-%H%M%S)
KEEP_RELEASES=3

live() { named current; }
named() { if [ -L "$1" ]; then basename "$(readlink "$1")"; fi; }
stack() { local release=$1; shift; RELEASE=$release docker compose --progress quiet --project-directory "$ROOT" --env-file .env -f "releases/$release/docker-compose.yml" "$@"; }
say() { echo "$(date -u +%T) $*"; }

# The database first, then the API, then the door: nobody comes in before the two behind it answer.
start() {
  stack "$1" up -d --no-build --wait --wait-timeout 90 pocketbase &&
    stack "$1" exec -T pocketbase /pb/pocketbase superuser upsert "$(setting PB_SUPERUSER_EMAIL)" "$(setting PB_SUPERUSER_PASSWORD)" --dir=/pb/pb_data > /dev/null &&
    stack "$1" up -d --no-build --wait --wait-timeout 90 api &&
    stack "$1" up -d --no-build --force-recreate web || return 1
  local said
  for _ in $(seq 10); do
    if said=$(bash "releases/$1/smoke.sh" "http://127.0.0.1:$WEB_PORT" "$1"); then return 0; fi
    sleep 1
  done
  echo "$said"
  return 1
}

same_migrations() { diff -rq "releases/$1/pb_migrations" "releases/$2/pb_migrations" > /dev/null; }

put_database_back() {
  say "the release changed the database: putting back the copy from before it"
  mkdir -p "replaced/$NOW"
  mv pb_data/data.db* "replaced/$NOW/"
  cp "backups/before-$THIS.db" pb_data/data.db
}

up() {
  local old; old=$(live)
  mkdir -p pb_data backups replaced
  chmod 700 backups replaced
  say "building $THIS (the live release goes on serving)"
  stack "$THIS" build --quiet
  if [ -n "$old" ]; then
    stack "$old" stop web api
    if ! stack "$old" exec -T pocketbase sh /backup.sh db "before-$THIS"; then
      say "no copy of the database, so no release"
      start "$old" && say "live: $old"
      return 1
    fi
  fi
  if start "$THIS"; then
    if [ -n "$old" ] && [ "$old" != "$THIS" ]; then ln -sfn "releases/$old" previous; fi
    ln -sfn "releases/$THIS" current
    say "live: $THIS"
    tidy
    return 0
  fi
  say "$THIS does not work:"
  stack "$THIS" logs --no-color --tail 15 api pocketbase web || true
  stack "$THIS" stop
  if [ -z "$old" ]; then say "there is no release to return to"; return 1; fi
  if ! same_migrations "$old" "$THIS"; then put_database_back; fi
  if start "$old"; then say "rolled back, live: $old"; else say "ROLLBACK FAILED, nothing is live"; fi
  return 1
}

back() {
  local now old; now=$(live) old=$(named previous)
  if [ -z "$old" ] || [ ! -d "releases/$old" ]; then say "there is no release before $now"; return 1; fi
  if ! same_migrations "$old" "$now"; then say "$now changed the database; a daily backup from before it must be restored first (runbook)"; return 1; fi
  stack "$now" stop web api
  start "$old" && ln -sfn "releases/$old" current && rm previous && say "live: $old"
}

restore() {
  local now file; now=$(live) file=$(readlink -f "$1")
  tar -tzf "$file" data.db > /dev/null
  stack "$now" stop
  mkdir -p "replaced/$NOW" && mv pb_data "replaced/$NOW/pb_data" && mkdir pb_data
  tar -xzf "$file" -C pb_data
  start "$now" && say "restored $(basename "$file"); what it replaced is in replaced/$NOW"
}

# Old releases are only code that git has; the newest stay, and always the live one and the one before it.
tidy() {
  local old
  for old in $(ls releases | sort -r | tail -n +$((KEEP_RELEASES + 1))); do
    if [ "$old" = "$(live)" ] || [ "$old" = "$(named previous)" ]; then continue; fi
    docker image rm "$STACK-pb:$old" "$STACK-api:$old" > /dev/null 2>&1 || true
    rm -rf "releases/${old:?}" "backups/before-$old.db"
  done
}

case "${1:-}" in
  up) up ;;
  back) back ;;
  backup) stack "$(live)" exec -T pocketbase sh /backup.sh daily ;;
  restore) restore "$2" ;;
  *) sed -n '2,9s/^# *//p' "$0"; exit 2 ;;
esac
