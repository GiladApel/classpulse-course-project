#!/usr/bin/env bash
# Build here, ship one release folder, start it there (release.sh), with a rollback by itself when it does not work.
#   HOST=<ssh host> ROOT=<folder on it> deploy/deploy.sh        HOST=local runs on this computer (deploy/drill.sh)
# Both are asked for on purpose: there is no default that could replace a running site by mistake.
# The first run also creates $ROOT/.env (new PocketBase superuser; the AI and Sheets settings of the local .env) and
# copies secrets/google-sa.json. Secrets are piped over SSH, never printed. BUILD=no ships what was already built.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${HOST:?set HOST to an ssh host or local}" "${ROOT:?set ROOT to the folder of the stack on the host}"
on() { if [ "$HOST" = local ]; then bash -c "$1"; else ssh "$HOST" "$1"; fi; }
RELEASE=${RELEASE:-$(date -u +%Y%m%d-%H%M%S)-$(git rev-parse --short HEAD)$(git diff --quiet HEAD || echo -changed)}

if [ "${BUILD:-yes}" = yes ]; then
  npm run build -w apps/api
  # MSYS_NO_PATHCONV: Git Bash would otherwise rewrite /pb to C:/Program Files/Git/pb.
  MSYS_NO_PATHCONV=1 VITE_PB_URL=/pb VITE_API_URL=/api npm run build -w apps/web
fi
if grep -q 'Program Files' apps/web/dist/assets/*.js; then echo "Web build contains a Windows path; aborting"; exit 1; fi

STAGE=$(mktemp -d)
trap 'rm -rf "$STAGE"' EXIT
mkdir -p "$STAGE/src/apps/api" "$STAGE/src/apps/web"
cp deploy/{docker-compose.yml,pocketbase.Dockerfile,nginx.conf,security-headers.conf,proxy-headers.conf,release.sh,smoke.sh,backup.sh,watch.sh} "$STAGE/"
cp -R pocketbase/pb_migrations "$STAGE/pb_migrations"
cp -R apps/web/dist "$STAGE/web"
echo "$RELEASE" > "$STAGE/web/release.txt"
cp package.json package-lock.json "$STAGE/src/"
cp apps/api/package.json apps/api/Dockerfile "$STAGE/src/apps/api/"
cp -R apps/api/dist apps/api/models "$STAGE/src/apps/api/"
cp apps/web/package.json "$STAGE/src/apps/web/"

on "mkdir -p '$ROOT/secrets' '$ROOT/releases/$RELEASE' && chmod 700 '$ROOT/secrets'"
if ! on "test -f '$ROOT/.env'"; then
  echo "First deploy: creating $ROOT/.env"
  {
    echo "PB_SUPERUSER_EMAIL=admin@classpulse.local"
    echo "PB_SUPERUSER_PASSWORD=$(openssl rand -hex 24)"
    grep -E '^(LLM_PROVIDER|GEMINI_API_KEY|GEMINI_MODEL|GOOGLE_SHEETS_ID|QR_WINDOW_SEC|ADMIN_EMAILS)=' .env || true
  } | on "umask 077 && cat > '$ROOT/.env'"
fi
if [ -f secrets/google-sa.json ] && ! on "test -s '$ROOT/secrets/google-sa.json'"; then
  on "umask 077 && cat > '$ROOT/secrets/google-sa.json'" < secrets/google-sa.json
fi
on "test -e '$ROOT/secrets/google-sa.json' || (umask 077 && echo '{}' > '$ROOT/secrets/google-sa.json')"
on "chown 1000:1000 '$ROOT/secrets/google-sa.json'" # the api container runs as node (uid 1000)

tar -C "$STAGE" -cz . | on "tar -xz -C '$ROOT/releases/$RELEASE' --no-same-owner"
on "bash '$ROOT/releases/$RELEASE/release.sh' up"
