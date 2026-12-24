#!/bin/bash
set -euo pipefail

die() {
    echo "❌ $*" >&2
    exit 1
}

# ===== Paths =====
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

# ===== Local prerequisites =====
for cmd in ssh rsync; do
    command -v "$cmd" >/dev/null 2>&1 || die "'$cmd' is required but was not found."
done

# ===== Load deploy config =====
if [ ! -f "$SCRIPT_DIR/deploy.env" ]; then
    die "deploy.env not found! Copy deploy.env.example to deploy.env and fill it in."
<<<<<<< HEAD
fi

if [ ! -f "$PROJECT_ROOT/.env" ]; then
    die ".env not found! Copy .env.example to .env and fill it in before deploying."
=======
>>>>>>> 6146cfa3296d1e681963b87d9b5dcdb58fe1ff9d
fi

set -a
# shellcheck disable=SC1091
source "$SCRIPT_DIR/deploy.env"
set +a

: "${VPS_USER:?VPS_USER is required}"
: "${VPS_HOST:?VPS_HOST is required}"
: "${VPS_PATH:?VPS_PATH is required}"

case "$VPS_PATH" in
    /*) ;;
    *) die "VPS_PATH must be an absolute path (got: $VPS_PATH)" ;;
esac

FRONTEND_ONLY="${FRONTEND_ONLY:-false}"
case "$FRONTEND_ONLY" in
    true|false) ;;
    *) die "FRONTEND_ONLY must be true or false (got: $FRONTEND_ONLY)" ;;
esac

if [ "$FRONTEND_ONLY" = "true" ]; then
    COMPOSE_FILE="docker-compose.frontend.yaml"
else
    COMPOSE_FILE="docker-compose.yaml"
fi

for file in "$COMPOSE_FILE" ".env.example" "frontend/package.json" "frontend/package-lock.json"; do
    [ -f "$PROJECT_ROOT/$file" ] || die "Required project file is missing: $file"
done

SSH_TARGET="$VPS_USER@$VPS_HOST"
echo "🚀 Deploying to $SSH_TARGET:$VPS_PATH..."

# ===== VPS checks =====
if ! ssh "$SSH_TARGET" true; then
    die "Cannot SSH to $SSH_TARGET."
fi

if ! ssh "$SSH_TARGET" "docker compose version >/dev/null 2>&1"; then
    die "Docker Compose is not available for $VPS_USER on $VPS_HOST.
   Install Docker and make sure $VPS_USER is in the docker group."
fi

# Create the target directory before the first rsync.
if ! ssh "$SSH_TARGET" "mkdir -p $(printf '%q' "$VPS_PATH")"; then
    die "Cannot create or write $VPS_PATH as $VPS_USER.
   Run once on the VPS as root:
   install -d -o $VPS_USER -g $VPS_USER $(printf '%q' "$VPS_PATH")"
fi

<<<<<<< HEAD
# Fail early before syncing anything if the server has no runtime .env.
if ! ssh "$SSH_TARGET" "test -f $(printf '%q' "$VPS_PATH/.env")"; then
    die "Server .env not found at $VPS_PATH/.env.
   Create it on the VPS (copy .env.example to .env) and set strong, different AUTH_TOKEN and API_KEY values."
fi

=======
>>>>>>> 6146cfa3296d1e681963b87d9b5dcdb58fe1ff9d
# ===== Sync files =====
# Excluded files are also protected from --delete.
rsync -avz --delete \
  --exclude '.git' \
  --exclude '.idea/' \
  --exclude '.vscode/' \
  --exclude '.env' \
  --exclude 'deploy/deploy.env' \
  --exclude 'node_modules' \
  --exclude 'frontend/node_modules' \
  --exclude 'frontend/dist' \
  --exclude 'frontend/.angular' \
  --exclude 'backend/data' \
  --exclude 'backend/bin' \
  --exclude 'docs' \
  "$PROJECT_ROOT/" "$SSH_TARGET:$VPS_PATH/"

echo "📦 Files synced."

# ===== Remote setup + run =====
ssh "$SSH_TARGET" "VPS_PATH=$(printf '%q' "$VPS_PATH") FRONTEND_ONLY=$(printf '%q' "$FRONTEND_ONLY") bash -s" <<'EOF'
set -euo pipefail

fail() {
  echo "❌ $*" >&2
  exit 1
}

cd "$VPS_PATH"

if [ "$FRONTEND_ONLY" = "true" ]; then
  COMPOSE_FILE="docker-compose.frontend.yaml"
else
  COMPOSE_FILE="docker-compose.yaml"
fi

[ -f "$COMPOSE_FILE" ] || fail "Compose file not found on server: $VPS_PATH/$COMPOSE_FILE"
[ -f .env.example ] || fail ".env.example not found on server: $VPS_PATH/.env.example"

<<<<<<< HEAD
# Check the server runtime env file before building.
[ -f .env ] || fail "Server .env not found: $VPS_PATH/.env"
echo "✓ Using existing server .env: $VPS_PATH/.env"
=======
# Check the server runtime env file; create it on first deploy.
if [ ! -f .env ]; then
  cp .env.example .env
  echo "⚠️  Server .env was missing; created $VPS_PATH/.env from .env.example."
  echo "   Review it and set strong, different AUTH_TOKEN and API_KEY values."
else
  echo "✓ Using existing server .env: $VPS_PATH/.env"
fi
>>>>>>> 6146cfa3296d1e681963b87d9b5dcdb58fe1ff9d

if [ "$FRONTEND_ONLY" != "true" ]; then
  env_value() {
    { grep -E "^[[:space:]]*${1}=" .env || true; } \
      | tail -n 1 | cut -d= -f2- | tr -d '\r' \
      | sed -E "s/^[[:space:]]+//; s/[[:space:]]+$//; s/^[\"']//; s/[\"']$//"
  }

  AUTH_TOKEN_VALUE="$(env_value AUTH_TOKEN)"
  API_KEY_VALUE="$(env_value API_KEY)"

  if [ -z "$AUTH_TOKEN_VALUE" ]; then
    fail "AUTH_TOKEN is missing or empty in $VPS_PATH/.env"
  fi
  if [ -z "$API_KEY_VALUE" ]; then
    fail "API_KEY is missing or empty in $VPS_PATH/.env"
  fi
  if [ "$AUTH_TOKEN_VALUE" = "$API_KEY_VALUE" ]; then
    fail "AUTH_TOKEN and API_KEY must be different in $VPS_PATH/.env"
  fi
  if [ "$AUTH_TOKEN_VALUE" = "change-me-auth" ] || [ "$API_KEY_VALUE" = "change-me-sync" ]; then
    echo "⚠️  $VPS_PATH/.env still contains example tokens."
    echo "   Generate strong values with: openssl rand -hex 32"
  fi

  echo "✓ Server .env has AUTH_TOKEN and API_KEY."
fi

echo "🐳 Building & starting containers..."
docker compose -f "$COMPOSE_FILE" down || true
docker compose -f "$COMPOSE_FILE" build --no-cache
docker compose -f "$COMPOSE_FILE" up -d --remove-orphans

echo "✅ VPS deployment finished!"
EOF

echo "🎉 Deploy completed successfully!"
