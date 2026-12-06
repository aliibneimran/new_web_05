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
