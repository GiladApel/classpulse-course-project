#!/usr/bin/env bash
# The drill of NFR-13, on a stack of its own (docker only, no server): a good release, two bad ones that must roll back
# by themselves, a return by hand, a backup and a restore. CI runs it on every change of the deploy; it stops at the
# first thing that is not as it should be. Needs apps/api/dist and apps/web/dist built for production.
#   deploy/drill.sh [empty folder for the stack]
set -euo pipefail
cd "$(dirname "$0")/.."
export HOST=local BUILD=no ROOT=${1:-$(mktemp -d)}
PORT=8099 URL=http://127.0.0.1:8099 STACK=classpulse-drill
[ -z "$(ls -A "$ROOT" 2>/dev/null)" ] || { echo "$ROOT is not empty"; exit 2; }
mkdir -p "$ROOT"
PASSWORD=$(openssl rand -hex 16)
printf '%s\n' "STACK=$STACK" "WEB_PORT=$PORT" PB_SUPERUSER_EMAIL=drill@classpulse.test "PB_SUPERUSER_PASSWORD=$PASSWORD" LLM_PROVIDER=mock > "$ROOT/.env"

RESULTS=()
step() { echo; echo "== $*"; }
passed() { RESULTS+=("$1"); echo "ok: $1"; }
fail() { echo "DRILL FAILED: $*"; exit 1; }
clean() {
  kill "$WATCH" 2> /dev/null || true
  docker ps -aq --filter "label=com.docker.compose.project=$STACK" | xargs -r docker rm -f > /dev/null
  docker network rm "${STACK}_default" > /dev/null 2>&1 || true
  docker images -q "$STACK-*" | sort -u | xargs -r docker image rm -f > /dev/null
}
WATCH=
trap clean EXIT
trap 'echo "DRILL FAILED at line $LINENO"' ERR

json() { curl -sf -H "Content-Type: application/json" -H "Authorization: ${TOKEN:-}" "$@"; }
field() { grep -o "\"$1\":\"[^\"]*\"" | head -1 | cut -d'"' -f4; }
sign_in() { TOKEN=; TOKEN=$(json "$URL/pb/api/collections/_superusers/auth-with-password" -d "{\"identity\":\"drill@classpulse.test\",\"password\":\"$PASSWORD\"}" | field token); }
courses() { sign_in; json "$URL/pb/api/collections/courses/records" | grep -o '"totalItems":[0-9]*' | cut -d: -f2; }
serving() { curl -s -m 5 "$URL/release.txt"; }
# Seconds in which the site did not answer since the watch started.
watch_site() { : > "$ROOT/down"; (while :; do curl -sf -m 1 -o /dev/null "$URL/api/health" || echo >> "$ROOT/down"; sleep 0.5; done) & WATCH=$!; }
down() { kill "$WATCH" 2> /dev/null || true; wait "$WATCH" 2> /dev/null || true; echo $(($(wc -l < "$ROOT/down") / 2)); }

step "1. The first release, on an empty server"
RELEASE=r1 bash deploy/deploy.sh
[ "$(serving)" = r1 ] || fail "r1 does not serve"
sign_in
LECTURER=$(json "$URL/pb/api/collections/users/records" -d '{"email":"drill-lecturer@classpulse.test","password":"drill-pass-1234","passwordConfirm":"drill-pass-1234","role":"lecturer","name":"Drill"}' | field id)
json "$URL/pb/api/collections/courses/records" -d "{\"code\":\"D1\",\"name\":\"Drill\",\"lecturer\":\"$LECTURER\"}" > /dev/null
[ "$(courses)" = 1 ] || fail "the course was not saved"
passed "first release from an empty folder"

step "2. A good release"
watch_site
RELEASE=r2 bash deploy/deploy.sh
DOWN=$(down)
[ "$(serving)" = r2 ] && [ "$(courses)" = 1 ] || fail "r2 does not serve, or the data changed"
passed "a good release; the site did not answer for about $DOWN s"

bad_release() { mkdir "$ROOT/releases/$1" && cp -R "$ROOT/releases/r2/." "$ROOT/releases/$1/" && echo "$1" > "$ROOT/releases/$1/web/release.txt"; }

step "3. A release that deletes data and then crashes"
bad_release r3
cat > "$ROOT/releases/r3/pb_migrations/1999999999_drill.js" <<'JS'
migrate((app) => { app.db().newQuery("DELETE FROM courses").execute(); }, () => {});
JS
echo 'console.error("drill: crashing on purpose"); process.exit(1);' > "$ROOT/releases/r3/src/apps/api/dist/index.js"
watch_site
if bash "$ROOT/releases/r3/release.sh" up; then fail "r3 was accepted"; fi
DOWN=$(down)
[ "$(serving)" = r2 ] || fail "r2 did not return"
[ "$(courses)" = 1 ] || fail "the deleted course did not return"
passed "a release that deleted the courses and crashed: rolled back with its data by itself in about $DOWN s"

step "4. A release whose pages are broken"
bad_release r4
rm -r "$ROOT/releases/r4/web/assets"
if bash "$ROOT/releases/r4/release.sh" up; then fail "r4 was accepted"; fi
[ "$(serving)" = r2 ] && [ "$(courses)" = 1 ] || fail "r2 did not return as it was"
passed "a release without its code: the smoke test found it, rolled back by itself"

step "5. Back to the release before, by hand"
bash "$ROOT/current/release.sh" back
[ "$(serving)" = r1 ] && [ "$(courses)" = 1 ] || fail "r1 did not return as it was"
passed "back to the release before by one command"

step "6. Backup, loss, restore"
sign_in # every start of a release sets the superuser's password again, which ends the earlier sign-ins
PHOTOS=$(json "$URL/pb/api/collections/headcounts" | field id)
mkdir -p "$ROOT/pb_data/storage/$PHOTOS/x" "$ROOT/pb_data/storage/materials/x"
echo photo > "$ROOT/pb_data/storage/$PHOTOS/x/class.jpg"
echo slides > "$ROOT/pb_data/storage/materials/x/slides.pdf"
BACKUP=$(bash "$ROOT/current/release.sh" backup | tail -1 | tr -d '\r')
tar -tzf "$ROOT/backups/$BACKUP" > "$ROOT/list"
if grep -q class.jpg "$ROOT/list"; then fail "a class photo is in the backup"; fi
grep -q slides.pdf "$ROOT/list" || fail "the files are not in the backup"
COURSE=$(json "$URL/pb/api/collections/courses/records" | grep -o '"id":"[^"]*"' | head -1 | cut -d'"' -f4)
json -X DELETE "$URL/pb/api/collections/courses/records/$COURSE"
rm "$ROOT/pb_data/storage/materials/x/slides.pdf"
[ "$(courses)" = 0 ] || fail "the course was not deleted"
BEGAN=$SECONDS
bash "$ROOT/current/release.sh" restore "$ROOT/backups/$BACKUP"
[ "$(courses)" = 1 ] && [ -f "$ROOT/pb_data/storage/materials/x/slides.pdf" ] || fail "the restore did not bring everything back"
passed "a deleted course and its files restored from the daily backup in $((SECONDS - BEGAN)) s; no class photo in it"

step "7. Old backups go, seven days stay"
for DAY in 1 2 3 4 5 6 7 8; do echo old > "$ROOT/backups/daily-2020010$DAY-030000.tar.gz"; done
bash "$ROOT/current/release.sh" backup > /dev/null
[ "$(ls "$ROOT"/backups/daily-*.tar.gz | wc -l)" = 7 ] || fail "not seven backups"
passed "seven daily backups stay"

echo; echo "The drill passed ($((SECONDS / 60)) min $((SECONDS % 60)) s):"
printf -- '- %s\n' "${RESULTS[@]}"
