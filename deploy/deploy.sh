#!/bin/bash
set -euo pipefail

# ===== Load deploy config =====
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

if [ ! -f "$SCRIPT_DIR/deploy.env" ]; then
    echo "❌ deploy.env not found! Copy deploy.env.example to deploy.env and fill it in."
    exit 1
fi
# if [ ! -f "$SCRIPT_DIR/prod.env" ]; then
#     echo "❌ prod.env not found! Copy prod.env.example to prod.env and fill it in."
#     exit 1
# fi

set -a
# shellcheck disable=SC1091
source "$SCRIPT_DIR/deploy.env"
set +a

: "${VPS_USER:?VPS_USER is required}"
: "${VPS_HOST:?VPS_HOST is required}"
: "${VPS_PATH:?VPS_PATH is required}"

case "$VPS_PATH" in
    /*) ;;
    *) echo "❌ VPS_PATH must be an absolute path (got: $VPS_PATH)"; exit 1 ;;
esac

SSH_TARGET="$VPS_USER@$VPS_HOST"
FRONTEND_ONLY="${FRONTEND_ONLY:-false}"
case "$FRONTEND_ONLY" in
    true|false) ;;
    *) echo "❌ FRONTEND_ONLY must be true or false (got: $FRONTEND_ONLY)"; exit 1 ;;
esac
echo "🚀 Deploying to $SSH_TARGET:$VPS_PATH..."

if ! ssh "$SSH_TARGET" true; then
    echo "❌ Cannot SSH to $SSH_TARGET."
    exit 1
fi

if ! ssh "$SSH_TARGET" "docker compose version >/dev/null 2>&1"; then
    echo "❌ Docker Compose is not available for $VPS_USER on $VPS_HOST."
    echo "   Install Docker and make sure $VPS_USER is in the docker group."
    exit 1
fi

# Create the target directory before the first rsync.
if ! ssh "$SSH_TARGET" "mkdir -p $(printf '%q' "$VPS_PATH")"; then
    echo "❌ Cannot create or write $VPS_PATH as $VPS_USER."
    echo "   Run once on the VPS as root:"
    echo "   install -d -o $VPS_USER -g $VPS_USER $(printf '%q' "$VPS_PATH")"
    exit 1
fi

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

# ---------- Remote setup + run ----------
ssh "$SSH_TARGET" "VPS_PATH=$(printf '%q' "$VPS_PATH") FRONTEND_ONLY=$(printf '%q' "$FRONTEND_ONLY") bash -s" <<'EOF'
set -euo pipefail

echo "🐳 Building & starting containers..."
cd "$VPS_PATH"

if [ ! -f .env ]; then
  bash scripts/create-env.sh
fi

if [ "$FRONTEND_ONLY" = "true" ]; then
  COMPOSE_FILE="docker-compose.frontend.yaml"
else
  COMPOSE_FILE="docker-compose.yaml"
fi

docker compose -f "$COMPOSE_FILE" down || true
docker compose -f "$COMPOSE_FILE" build --no-cache
docker compose -f "$COMPOSE_FILE" up -d

echo "✅ VPS deployment finished!"
EOF

echo "🎉 Deploy completed successfully!"
