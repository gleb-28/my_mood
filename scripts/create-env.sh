#!/usr/bin/env bash
set -euo pipefail

# Creates the root .env from .env.example and fills API_KEY with a random
# 32-byte hex secret. Existing .env files are left untouched.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"
ENV_FILE="$PROJECT_ROOT/.env"
ENV_EXAMPLE="$PROJECT_ROOT/.env.example"

if [ ! -f "$ENV_EXAMPLE" ]; then
  echo "❌ .env.example not found at $ENV_EXAMPLE" >&2
  exit 1
fi

if [ -f "$ENV_FILE" ]; then
  echo "ℹ️  .env already exists at $ENV_FILE — leaving it unchanged."
  exit 0
fi

generate_api_key() {
  if command -v openssl >/dev/null 2>&1; then
    openssl rand -hex 32
  elif [ -r /dev/urandom ]; then
    od -An -N32 -tx1 /dev/urandom | tr -d ' \n'
  else
    echo "❌ Cannot generate API_KEY: install openssl or provide /dev/urandom." >&2
    return 1
  fi
}

API_KEY="$(generate_api_key)"
if [ -z "$API_KEY" ]; then
  echo "❌ Failed to generate API_KEY." >&2
  exit 1
fi

tmp_file="$(mktemp "${ENV_FILE}.XXXXXX")"
trap 'rm -f "$tmp_file"' EXIT

if grep -q '^API_KEY=' "$ENV_EXAMPLE"; then
  awk -v key="$API_KEY" '
    BEGIN { replaced = 0 }
    /^API_KEY=/ && !replaced { print "API_KEY=" key; replaced = 1; next }
    { print }
  ' "$ENV_EXAMPLE" > "$tmp_file"
else
  cat "$ENV_EXAMPLE" > "$tmp_file"
  printf '\nAPI_KEY=%s\n' "$API_KEY" >> "$tmp_file"
fi

chmod 600 "$tmp_file"
mv "$tmp_file" "$ENV_FILE"
trap - EXIT

echo "✅ Created $ENV_FILE with a generated API_KEY (permissions 600)."
echo "   Read it with: grep '^API_KEY=' .env"
