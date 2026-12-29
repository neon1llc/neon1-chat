#!/usr/bin/env bash
# scripts/dev-live.sh - Runs a hand deploy to dev only when it would not undo what dev is running.
# The commit on dev is kept in SSM (/neon1/dev-live/<name>). HEAD must contain it, so a stale checkout
# can't overwrite newer work. --rollback ships an older or side commit on purpose.
# Usage: scripts/dev-live.sh <name> [--rollback] -- <deploy command...>
set -euo pipefail

usage="Usage: scripts/dev-live.sh <name> [--rollback] -- <deploy command...>"
die() { echo "dev-live: $*" >&2; exit 1; }

name=${1:?$usage}; shift
rollback=
if [ "${1:-}" = --rollback ]; then rollback=1; shift; fi
if [ "${1:-}" != -- ] || [ $# -lt 2 ]; then die "$usage"; fi
shift

# In GitHub Actions the workflow has signed in to its own role, and its checkout already holds every branch
[ -n "${GITHUB_ACTIONS:-}" ] || export AWS_PROFILE="${AWS_PROFILE:-neon1}"
export AWS_REGION="${AWS_REGION:-us-east-1}"
param="/neon1/dev-live/$name"

lock="${TMPDIR:-/tmp}/dev-live-$name.lock"
mkdir "$lock" 2>/dev/null || die "another $name dev deploy is running (if not, remove $lock)"
trap 'rm -rf "$lock"' EXIT

[ -n "${GITHUB_ACTIONS:-}" ] || git fetch -q origin
[ -z "$(git status --porcelain --untracked-files=no)" ] || die "uncommitted changes; commit and push first"
head=$(git rev-parse HEAD)
[ -n "$(git branch -r --contains "$head")" ] || die "${head:0:7} isn't pushed; push it first, so the next deploy can compare against it"

# What dev runs now. Before the first recorded deploy, the shared branch stands in for it
if live=$(aws ssm get-parameter --name "$param" --query Parameter.Value --output text 2>"$lock/err"); then
  from="on dev"
elif grep -q ParameterNotFound "$lock/err"; then
  live=
  for ref in origin/dev origin/release/next origin/main; do
    if live=$(git rev-parse -q --verify "$ref^{commit}"); then from="on $ref (no dev deploy recorded yet)"; break; fi
    live=
  done
else
  die "can't read $param: $(cat "$lock/err")"
fi

if [ -n "$live" ] && ! git merge-base --is-ancestor "$live" "$head" 2>/dev/null; then
  what=$(git log -1 --format='%h %s (%cr)' "$live" 2>/dev/null || echo "${live:0:7}, not in this clone")
  if [ -z "$rollback" ]; then
    die "refused. ${head:0:7} doesn't contain what's $from: $what. Merge it first, or add --rollback to replace it on purpose."
  fi
  echo "dev-live: rolling back past $what"
fi

"$@"

aws ssm put-parameter --name "$param" --type String --overwrite --value "$head" >/dev/null \
  || die "deployed ${head:0:7}, but couldn't record it in $param"
echo "dev-live: $name dev is on ${head:0:7}"
