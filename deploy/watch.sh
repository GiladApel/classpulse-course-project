#!/usr/bin/env bash
# Runs every minute on the server (cron). Says so once when the site is down or the last hour missed an objective of
# NFR-13, and once when it is well again. ALERT_WEBHOOK in .env gets {"text": "..."}; without it the log is all there is.
set -uo pipefail
ROOT=${ROOT:-$(cd "$(dirname "$(readlink -f "$0")")/../.." && pwd)}
URL=${URL:-http://127.0.0.1:8092}
STATE=${STATE:-$ROOT/watch.state}
LOG=${LOG:-$ROOT/watch.log}
WEBHOOK=${ALERT_WEBHOOK:-$(sed -n 's/^ALERT_WEBHOOK=//p' "$ROOT/.env" 2>/dev/null)}

ask() { curl -s -m 10 -o "$1" -w '%{http_code}' "$2"; }
BODY=$(mktemp)
trap 'rm -f "$BODY"' EXIT

NOW=ok
if [ "$(ask /dev/null "$URL/pb/api/health")" != 200 ]; then NOW="the database does not answer"
else
  case "$(ask "$BODY" "$URL/api/objectives")" in
    200) ;;
    503) NOW=$(grep -o '"broken":\[[^]]*\]' "$BODY" | tr -d '"[]' | sed 's/^broken://') ;;
    *) NOW="the API does not answer" ;;
  esac
fi

# The daily backup runs at night; 26 hours without one is a missed night.
if [ "$NOW" = ok ] && [ -d "$ROOT/backups" ] && [ -z "$(find "$ROOT/backups" -name 'daily-*.tar.gz' -mmin -1560)" ]; then NOW="no backup for a day"; fi

# One miss may be a restart in the middle of a deploy, so the second one in a row is the news. Counts in a message change
# every minute; what was already reported is only that something is wrong.
MISSES=0 REPORTED=no
[ -f "$STATE" ] && read -r MISSES REPORTED < "$STATE"
if [ "$NOW" = ok ]; then MISSES=0; else MISSES=$((MISSES + 1)); fi
TEXT=
if [ "$MISSES" -ge 2 ] && [ "$REPORTED" = no ]; then TEXT="ClassPulse: $NOW"; REPORTED=yes
elif [ "$NOW" = ok ] && [ "$REPORTED" = yes ]; then TEXT="ClassPulse: well again"; REPORTED=no; fi
echo "$MISSES $REPORTED" > "$STATE"

if [ -n "$TEXT" ]; then
  echo "$(date -u +%FT%TZ) $TEXT" >> "$LOG"
  if [ -n "$WEBHOOK" ] && ! curl -sf -m 10 -o /dev/null -H 'Content-Type: application/json' -d "{\"text\":\"$TEXT\"}" "$WEBHOOK"; then
    echo "$(date -u +%FT%TZ) the alert was not delivered" >> "$LOG"
  fi
fi
