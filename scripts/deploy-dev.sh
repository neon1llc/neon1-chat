#!/usr/bin/env bash

# scripts/deploy-dev.sh - Packages and applies dev Neo (neon1-chat-dev), from GitHub (.github/workflows/deploy.yml) or the Mac. The one way it
# reaches dev: scripts/dev-live.sh refuses a checkout that would undo what dev runs, and --rollback replaces it on purpose.
# It stops when the plan would delete anything (scripts/apply-stack.mjs); --allow-destroy goes on. PREBUILT=1 uses the release folder already packaged.
# Usage: scripts/deploy-dev.sh [--rollback] [--allow-destroy] [--yes] [terraform plan options]
set -euo pipefail
cd "$(dirname "$0")/.."
rollback=(); if [ "${1:-}" = --rollback ]; then rollback=(--rollback); shift; fi
exec scripts/dev-live.sh chat ${rollback[@]+"${rollback[@]}"} -- bash -euo pipefail -c '
  if [ -z "${PREBUILT:-}" ]; then node scripts/package.mjs; fi
  node scripts/apply-stack.mjs dev "$@"
' _ "$@"
