#!/usr/bin/env bash
# Deploy planner (ADR-0026): decides from the triggering event which commit goes to production, before any image is built
# or any secret is read. Fail closed: an unexpected event, ref or commit is an error, not a skip.
#
# Only a push to main deploys, and only when it is a merge that brings a develop commit without changing it: the tree of
# main must be the tree of its second parent. That parent is the commit whose Quality run is the proof
# (scripts/deploy-verify-quality.sh), so nothing that was never tested as such can be deployed.
#
# Environment (set by the workflow through `env:`): EVENT_NAME, PUSH_REF, PUSH_SHA. Needs a checkout with full history.
# Output (GITHUB_OUTPUT, or stdout when unset): sha (the commit to deploy), tested (the develop commit it brings).
# Exit codes: 0 planned; 2 refused.
set -euo pipefail

die() { printf 'deploy-plan: REFUSED: %s\n' "$*" >&2; exit 2; }
out="${GITHUB_OUTPUT:-/dev/stdout}"

[ "${EVENT_NAME-}" = push ] || die "unexpected event '${EVENT_NAME-}' (push expected)"
[ "${PUSH_REF-}" = refs/heads/main ] || die "a push deploys only from refs/heads/main (got '${PUSH_REF-}')"
sha="${PUSH_SHA-}"
[[ "$sha" =~ ^[0-9a-f]{40}$ ]] || die "PUSH_SHA is not a 40-character commit SHA"
git cat-file -e "$sha^{commit}" 2>/dev/null || die "commit $sha is not in this checkout"
tested="$(git rev-parse --verify --quiet "$sha^2" || true)"
[ -n "$tested" ] || die "$sha is not a merge commit: merge develop into main with a merge commit"
[ "$(git rev-parse "$sha^{tree}")" = "$(git rev-parse "$tested^{tree}")" ] ||
  die "main differs from the develop commit it merges ($tested): bring main back into develop first, then merge again"

printf 'sha=%s\ntested=%s\n' "$sha" "$tested" >>"$out"
printf 'deploy-plan: production, commit %s, tested as %s\n' "$sha" "$tested" >&2
