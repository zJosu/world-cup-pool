#!/usr/bin/env bash
# Runs a command with the environment pointing at the LOCAL Supabase stack.
# Variables exported here take precedence over .env.local, so production is never used.
set -euo pipefail
eval "$(npx supabase status -o env | grep -E '^(API_URL|PUBLISHABLE_KEY|SECRET_KEY|SERVICE_ROLE_KEY)=')"
export NEXT_PUBLIC_SUPABASE_URL="$API_URL"
export NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY="${PUBLISHABLE_KEY:-}"
export SUPABASE_SERVICE_ROLE_KEY="${SERVICE_ROLE_KEY:-${SECRET_KEY:-}}"
export ADMIN_EMAILS="admin@example.com"
exec "$@"
