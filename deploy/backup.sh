#!/bin/sh
# Runs inside the PocketBase container, beside the open database (sqlite3 copies it safely while it is in use).
#   backup.sh db <name>   the database alone, just before a release, for a rollback
#   backup.sh daily       database and files in one archive; the last KEEP days stay
# Class photos are left out: they are deleted a day after the lesson (ADR-016), and a copy would outlive that.
set -eu
umask 077
DATA=/pb/pb_data OUT=/backups KEEP=${KEEP:-7}

copy() {
  rm -f "$1"
  sqlite3 "$DATA/data.db" ".timeout 10000" ".backup '$1'"
  [ "$(sqlite3 "$1" 'pragma integrity_check')" = ok ] || { echo "the copy of the database is damaged" >&2; exit 1; }
}

case "$1" in
  db) copy "$OUT/$2.db" ;;
  daily)
    WORK=$OUT/.work NAME=daily-$(date -u +%Y%m%d-%H%M%S).tar.gz
    rm -rf "$WORK" && mkdir -p "$WORK" "$DATA/storage"
    copy "$WORK/data.db"
    sqlite3 "$WORK/data.db" "select 'storage/' || id || '/*' from _collections where name in ('headcounts', 'challenges')" > "$WORK/photos"
    [ -s "$WORK/photos" ] || { echo "the photo collections were not found" >&2; exit 1; }
    tar -czf "$WORK/$NAME" -X "$WORK/photos" -C "$WORK" data.db -C "$DATA" storage
    mv "$WORK/$NAME" "$OUT/$NAME" && rm -rf "$WORK"
    ls "$OUT"/daily-*.tar.gz | sort -r | tail -n +$((KEEP + 1)) | xargs -r rm --
    echo "$NAME" ;;
  *) echo "backup.sh db <name> | daily" >&2; exit 2 ;;
esac
