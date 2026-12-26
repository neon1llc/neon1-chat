#!/usr/bin/env bash

# scripts/deploy-dev.sh - Packages and applies dev Neo (neon1-chat-dev). The one way it reaches dev: scripts/dev-live.sh refuses a checkout that would undo
# what dev runs, and --rollback replaces it on purpose.
# Usage: scripts/deploy-dev.sh [--rollback] [terraform apply options]
set -euo pipefail
cd "$(dirname "$0")/.."
rollback=(); if [ "${1:-}" = --rollback ]; then rollback=(--rollback); shift; fi
exec scripts/dev-live.sh chat ${rollback[@]+"${rollback[@]}"} -- bash -euo pipefail -c '
  export TF_DATA_DIR=.terraform-dev
  node scripts/package.mjs
  terraform -chdir=infra init -input=false -reconfigure -backend-config="key=neon1-chat/dev/terraform.tfstate"
  terraform -chdir=infra apply -var env=dev "$@"
' _ "$@"
