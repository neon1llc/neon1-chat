#!/usr/bin/env bash

# scripts/deploy-prod.sh - Applies Neo's production stack, which ships its code, then checks what neon1.tech serves. From GitHub
# (.github/workflows/deploy.yml) or the Mac. Only after the owner's "deploy", and only from the newest commit on main.
# PREBUILT=1 uses the release folder already packaged.
# Usage: scripts/deploy-prod.sh [--plan-only | --approve <code>] [--allow-destroy] [--yes]
set -euo pipefail
cd "$(dirname "$0")/.."
if [ -z "${GITHUB_ACTIONS:-}" ]; then export AWS_PROFILE="${AWS_PROFILE:-neon1}"; git fetch -q origin main; fi
[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo "Uncommitted changes" >&2; exit 1; }
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] || { echo "HEAD is not the newest commit on main" >&2; exit 1; }
if [ -z "${PREBUILT:-}" ]; then npm ci; npm test; node scripts/package.mjs; fi
node scripts/apply-stack.mjs prod "$@"
[[ " $* " != *" --plan-only "* ]] || exit 0
# The live assistant reports this commit, corpus, and lockfile; an old version still serving fails here
node scripts/verify-release.mjs https://neon1.tech/chat/api/health
