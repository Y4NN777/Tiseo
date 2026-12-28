#!/usr/bin/env bash
# The proof before a deploy (ADR-0026): the check `quality` must have succeeded on this commit. Fail closed: no run, a
# running one, a failed or skipped one, or an unreadable answer stops the deploy.
#
# Usage: scripts/deploy-verify-quality.sh <commit>
# Env:   GITHUB_REPOSITORY, GH_TOKEN (checks: read), GH_BIN (default gh, for the tests).
# Only the runs of GitHub Actions count, and the latest one decides. Exit codes: 0 proved; 2 refused; 64 usage.
set -euo pipefail

[ $# -eq 1 ] || { printf 'usage: %s <commit>\n' "$0" >&2; exit 64; }
refuse() { printf 'deploy-verify-quality: REFUSED: %s\n' "$*" >&2; exit 2; }
sha="$1"
[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || refuse "not a 40-character commit SHA"
[ -n "${GITHUB_REPOSITORY-}" ] || refuse "GITHUB_REPOSITORY is not set"

answer="$("${GH_BIN:-gh}" api "repos/$GITHUB_REPOSITORY/commits/$sha/check-runs?check_name=quality&filter=latest&per_page=100" \
  --jq '[.check_runs[] | select(.app.slug == "github-actions")] | sort_by(.started_at) | last | "\(.status) \(.conclusion)"')" ||
  refuse "the checks of $sha cannot be read"
[ "$answer" = "completed success" ] || refuse "Quality has not passed on $sha (${answer:-no run}): wait for it, then run this workflow again"
printf 'deploy-verify-quality: Quality passed on %s\n' "$sha"
