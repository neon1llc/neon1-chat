#!/usr/bin/env bash

# scripts/deploy-prod.sh - Applies Neo's production stack, which ships its code, then checks what neon1.tech serves. From GitHub
# (.github/workflows/deploy.yml) or the Mac. Only after the owner's "deploy", and only from the newest commit on main or, on the Mac, from an earlier release's tag, which puts
# that release back, even while GitHub is down.
# PREBUILT=1 uses the release folder already packaged.
# Usage: scripts/deploy-prod.sh [vX.Y.Z] [--plan-only | --approve <code>] [--allow-destroy] [--yes]
set -euo pipefail
cd "$(dirname "$0")/.."
# With a release's tag, exactly that release. When GitHub can't be reached, the copy here of main and the tag will do
tag=; if [[ "${1:-}" =~ ^v[0-9]+\.[0-9]+\.[0-9]+$ ]]; then tag=$1; shift; fi
if [ -z "${GITHUB_ACTIONS:-}" ]; then
  export AWS_PROFILE="${AWS_PROFILE:-neon1}"
  git fetch -q origin main ${tag:+"refs/tags/$tag:refs/tags/$tag"} || { [ -n "$tag" ] || exit 1; echo "GitHub can't be reached. Using the $tag already here" >&2; }
fi
want=origin/main; if [ -n "$tag" ]; then want="refs/tags/$tag^{commit}"; fi
[ -z "$(git status --porcelain --untracked-files=no)" ] || { echo "Uncommitted changes" >&2; exit 1; }
[ "$(git rev-parse HEAD)" = "$(git rev-parse "$want")" ] || { echo "HEAD is not ${tag:-the newest commit on main}" >&2; exit 1; }
git merge-base --is-ancestor HEAD origin/main || { echo "$tag is not on main" >&2; exit 1; }
# The recorded answer test must cover this code and be no worse than the one before it (app/eval/release-check.mjs).
# Putting an earlier release back isn't held: its version is already tagged on another commit
canary=neon1-chat-prod
version=$(grep -oE '^## v[0-9]+\.[0-9]+\.[0-9]+' CHANGELOG.md | head -1 | cut -c4-)
at=$(git rev-parse -q --verify "refs/tags/$version^{commit}" || true)
if [ -n "$tag" ] || { [ -n "$at" ] && [ "$at" != "$(git rev-parse HEAD)" ]; }; then canary=; echo "An earlier release, so the answer and model checks are skipped"; else node app/eval/release-check.mjs; fi
if [ -z "${PREBUILT:-}" ]; then npm ci --prefer-offline; npm test; node scripts/package.mjs; fi
node scripts/apply-stack.mjs prod "$@"
[[ " $* " != *" --plan-only "* ]] || exit 0
# The live assistant reports this commit, corpus, and lockfile; an old version still serving fails here
node scripts/verify-release.mjs https://neon1.tech/chat/api/health ${canary:+"$canary"}
