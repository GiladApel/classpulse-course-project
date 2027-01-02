#!/usr/bin/env bash
# Is the release that should serve really serving? Usage: smoke.sh <url> <release>. Prints what failed.
set -uo pipefail
URL=$1 RELEASE=$2 BAD=0
HEAD=$(mktemp) BODY=$(mktemp)
trap 'rm -f "$HEAD" "$BODY"' EXIT
get() { curl -s -m 10 -D "$HEAD" -o "$BODY" -w '%{http_code}' "$@"; }
check() { if [ "$2" != "$3" ]; then echo "smoke: $1: expected $2, got $3"; BAD=1; fi; }

check "the release"                        "$RELEASE" "$(curl -s -m 10 "$URL/release.txt")"
check "the page"                           200 "$(get "$URL/")"
check "the page's security policy"         1   "$(grep -ci '^content-security-policy:' "$HEAD")"
ASSET=$(grep -o '/assets/[^"]*\.js' "$BODY" | head -1)
check "the app's code (${ASSET:-none})"    200 "$(get "$URL${ASSET:-/assets/none}")"
check "the database"                       200 "$(get "$URL/pb/api/health")"
check "the API"                            200 "$(get "$URL/api/health")"
# Each of these needs the API, its sign-in to the database and the access rules to work together.
check "a calendar that does not exist"     404 "$(get "$URL/api/calendar/smoke-test-no-such-calendar")"
check "the API without signing in"         401 "$(get "$URL/api/me")"
check "a visitor's list of courses"        200 "$(get "$URL/pb/api/collections/courses/records")"
check "courses a visitor sees"             0   "$(grep -o '"totalItems":[0-9]*' "$BODY" | cut -d: -f2)"
exit $BAD
