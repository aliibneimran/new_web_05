#!/usr/bin/env bash
# Assemble the ZCode Sites stage for the gur-bazaar (Khati Bazar) Next.js app.
# Stage = Next standalone output + static assets + public/ + manually-added
# hidden packages NFT tracing missed (.prisma client, sharp).
set -euo pipefail

APP=/home/z/my-project/gur-bazaar
STAGE=$APP/.zcode-site/stage

echo "1) Cleaning old stage…"
rm -rf "$APP/.zcode-site"
mkdir -p "$STAGE"

echo "2) Copying standalone server (server.js, .next server files, traced node_modules)…"
# Next.js nests the standalone tree under the inferred workspace root when a
# parent dir looks like a workspace; detect whichever layout this build used.
if [ -f "$APP/.next/standalone/my-project/gur-bazaar/server.js" ]; then
  cp -r "$APP/.next/standalone/my-project/gur-bazaar/." "$STAGE/"
elif [ -f "$APP/.next/standalone/server.js" ]; then
  cp -r "$APP/.next/standalone/." "$STAGE/"
else
  echo "FATAL: standalone output not found in either layout" >&2
  exit 1
fi

echo "3) Copying client static assets…"
cp -r "$APP/.next/static" "$STAGE/.next/static"

echo "4) Copying public/…"
cp -r "$APP/public" "$STAGE/public"

echo "5) Dropping .next/cache and any .env copied by standalone build…"
rm -rf "$STAGE/.next/cache"
rm -f "$STAGE/.env" "$STAGE/.env.local"

echo "6) Adding Prisma generated client (hidden dir, missed by NFT trace)…"
cp -r "$APP/node_modules/.prisma" "$STAGE/node_modules/.prisma"

echo "7) Adding sharp (lazy-required by next/image, missed by trace)…"
cp -r "$APP/node_modules/sharp" "$STAGE/node_modules/sharp"
mkdir -p "$STAGE/node_modules/@img"
for d in "$APP/node_modules/@img/"*; do
  base=$(basename "$d")
  [ -d "$STAGE/node_modules/@img/$base" ] || cp -r "$d" "$STAGE/node_modules/@img/$base"
done

echo "8) Writing start.sh…"
cat > "$STAGE/start.sh" <<'EOF'
#!/usr/bin/env bash
# ZCode Sites start.sh — Next.js standalone server on 0.0.0.0:3000 (foreground).
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

export NODE_ENV=production
export PORT="${PORT:-3000}"
export HOST=0.0.0.0 HOSTNAME=0.0.0.0
export NODE_OPTIONS="${NODE_OPTIONS:---max-old-space-size=768}"
export DATA_DIR="${DATA_DIR:-$PWD/data}"
mkdir -p "$DATA_DIR"

# Non-secret demo-mode flag: with no Supabase/DB env present the storefront
# serves the bundled demo catalog and /admin opens in preview mode.
export KB_PREVIEW_MODE=1

exec node server.js
EOF
chmod +x "$STAGE/start.sh"

echo "9) Verifying stage…"
echo -n "   size: "; du -sh "$STAGE" | cut -f1
echo -n "   files: "; find "$STAGE" -type f | wc -l
echo -n "   env files: "; find "$STAGE" -maxdepth 2 -name ".env*" ! -name "*.example" | wc -l
echo -n "   .prisma engine: "; ls "$STAGE/node_modules/.prisma/client/" | grep "^libquery_engine" || echo MISSING
echo -n "   sharp: "; node -e "console.log(require('$STAGE/node_modules/sharp/package.json').version)" 2>/dev/null || echo MISSING
echo "Done."
