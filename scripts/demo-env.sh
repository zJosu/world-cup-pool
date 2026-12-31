#!/usr/bin/env bash
# Runs a command with the environment pointing at the LOCAL Supabase stack.
# Variables exported here take precedence over .env.local, so production is never used.
set -euo pipefail
eval "$(npx supabase status -o env | grep -E '^(API_URL|PUBLISHABLE_KEY|SECRET_KEY|SERVICE_ROLE_KEY)=')"
case "${API_URL:-}" in
  http://127.0.0.1:*|http://localhost:*|http://\[::1\]:*) ;;
  *) echo "demo-env: refusing to run, Supabase URL is not local: '${API_URL:-}' (is \`npm run demo:db\` running?)" >&2; exit 1 ;;
esac

# NEXT_PUBLIC_* values are baked into the client bundle at build time, so a production
# build made without this script would keep talking to the production database.
if [ "${1:-}" = "next" ] && [ "${2:-}" = "start" ] && [ -d .next/static ] && ! grep -rqF "$API_URL" .next/static; then
  echo "demo-env: the current build does not point at $API_URL. Rebuild it with: bash scripts/demo-env.sh next build" >&2
  exit 1
fi

export NEXT_PUBLIC_SUPABASE_URL="$API_URL"
export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="${PUBLISHABLE_KEY:-}"
export SUPABASE_SERVICE_ROLE_KEY="${SERVICE_ROLE_KEY:-${SECRET_KEY:-}}"
export ADMIN_EMAILS="admin@example.com"
exec "$@"
