#!/usr/bin/env bash
# Tests for scripts/deploy-plan.sh (which push deploys, and what it refuses) and scripts/deploy-verify-quality.sh (the
# proof that Quality passed). A scratch git repository and a fake `gh` stand in for the real ones; no network.
# Usage: scripts/tests/deploy-plan_test.sh
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
root="$(cd "$here/../.." && pwd)"
# shellcheck source=scripts/tests/lib.sh
source "$here/lib.sh"
plan="$root/scripts/deploy-plan.sh"
proof="$root/scripts/deploy-verify-quality.sh"

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
repo="$tmp/repo"
g() { git -C "$repo" "$@"; }
commit() { printf '%s\n' "$1" >"$repo/$1"; g add -A; g commit -q -m "$1"; }
git init -q -b main "$repo"
g config user.email t@example.test
g config user.name t
g config commit.gpgsign false
commit base
g switch -q -c develop
commit feature
tip="$(g rev-parse HEAD)"
g switch -q main
g merge -q --no-ff -m release develop
release="$(g rev-parse HEAD)"
# main holds a change that develop does not have: its merge was never tested as such.
commit hotfix
direct="$(g rev-parse HEAD)"
g switch -q develop
commit other
g switch -q main
g merge -q --no-ff -m mixed develop
mixed="$(g rev-parse HEAD)"

run() { # VAR=value...
  : >"$tmp/out"
  rc=0
  msg="$(cd "$repo" && env -i PATH="$PATH" HOME="$tmp" GITHUB_OUTPUT="$tmp/out" "$@" "$plan" 2>&1)" || rc=$?
}
refused() { # <expected text> <description> VAR=value...
  local want="$1" what="$2"
  shift 2
  run "$@"
  [ "$rc" -eq 2 ] && grep -q "$want" <<<"$msg" && [ ! -s "$tmp/out" ] && ok "$what" || ko "$what (rc=$rc msg=$msg)"
}

run EVENT_NAME=push PUSH_REF=refs/heads/main "PUSH_SHA=$release"
[ "$rc" -eq 0 ] && grep -qx "sha=$release" "$tmp/out" && grep -qx "tested=$tip" "$tmp/out" &&
  ok "a develop to main merge is planned, with the develop commit to prove" || ko "release (rc=$rc msg=$msg)"
refused "not a merge commit" "a commit pushed straight to main is refused" EVENT_NAME=push PUSH_REF=refs/heads/main "PUSH_SHA=$direct"
refused "main differs" "a merge whose code is not the tested one is refused" EVENT_NAME=push PUSH_REF=refs/heads/main "PUSH_SHA=$mixed"
refused "only from refs/heads/main" "another branch is refused" EVENT_NAME=push PUSH_REF=refs/heads/develop "PUSH_SHA=$release"
refused "unexpected event" "another event is refused" EVENT_NAME=workflow_dispatch PUSH_REF=refs/heads/main "PUSH_SHA=$release"
refused "40-character" "a malformed commit is refused" EVENT_NAME=push PUSH_REF=refs/heads/main "PUSH_SHA=main; id"
refused "not in this checkout" "an unknown commit is refused" EVENT_NAME=push PUSH_REF=refs/heads/main "PUSH_SHA=$(printf 'a%.0s' {1..40})"

# The proof. The fake gh applies the real --jq filter to a canned answer.
if command -v jq >/dev/null 2>&1; then
  cat >"$tmp/gh" <<'GH'
#!/usr/bin/env bash
[ -s "$ANSWER" ] || exit 1
jq -r "${@: -1}" "$ANSWER"
GH
  chmod +x "$tmp/gh"
  check() { printf '{"status":"%s","conclusion":%s,"started_at":"%s","app":{"slug":"%s"}}' "$1" "$2" "$3" "${4:-github-actions}"; }
  proved() { # <expected exit code> <description> <check runs>
    printf '{"check_runs":[%s]}' "$3" >"$tmp/answer"
    [ "$3" != unreadable ] || : >"$tmp/answer"
    rc=0
    msg="$(env ANSWER="$tmp/answer" GH_BIN="$tmp/gh" GITHUB_REPOSITORY=o/r "$proof" "$tip" 2>&1)" || rc=$?
    [ "$rc" -eq "$1" ] && ok "$2" || ko "$2 (rc=$rc msg=$msg)"
  }
  proved 0 "a successful Quality is a proof" "$(check completed '"success"' 2026-01-01T00:00:00Z)"
  proved 0 "the latest run decides: success after a failure" "$(check completed '"failure"' 2026-01-01T00:00:00Z),$(check completed '"success"' 2026-01-02T00:00:00Z)"
  proved 2 "the latest run decides: failure after a success" "$(check completed '"failure"' 2026-01-02T00:00:00Z),$(check completed '"success"' 2026-01-01T00:00:00Z)"
  proved 2 "a running Quality is not a proof" "$(check in_progress null 2026-01-01T00:00:00Z)"
  proved 2 "a skipped Quality is not a proof" "$(check completed '"skipped"' 2026-01-01T00:00:00Z)"
  proved 2 "a check of the same name from another application does not count" "$(check completed '"success"' 2026-01-01T00:00:00Z other-app)"
  proved 2 "no run at all is refused" ""
  proved 2 "an unreadable answer is refused" unreadable
else
  ko "jq is needed by these tests"
fi

# The workflow: main only, proof before the build, no secret beside packages: write, the approval on the deploy.
if facts="$(python3 -I - "$root/.github/workflows/deploy.yml" <<'PY'
import sys, yaml
w = yaml.safe_load(open(sys.argv[1]))
on, jobs = w.get(True, w.get("on")), w["jobs"]
steps = "\n".join(s.get("run", "") for s in jobs["plan"]["steps"])
build = jobs["build"]
wrong = [t for t, good in {
    "the only trigger is a push to main": on == {"push": {"branches": ["main"]}},
    "plan, build, deploy and nothing else": set(jobs) == {"plan", "build", "deploy"},
    "the plan and the proof run first": "scripts/deploy-plan.sh" in steps and "scripts/deploy-verify-quality.sh" in steps,
    "the build waits for the plan": build["needs"] == "plan" and set(jobs["deploy"]["needs"]) == {"plan", "build"},
    "the images are scanned": any("scripts/image-scan.sh" in s.get("run", "") for s in build["steps"]),
    "the job that writes packages holds no secret": "secrets." not in yaml.safe_dump(build),
    "the deploy is the shared job": jobs["deploy"]["uses"] == "./.github/workflows/deploy-production.yml",
    "a running deploy is never cancelled": w["concurrency"] == {"group": "deploy-production", "cancel-in-progress": False},
}.items() if not good]
print("; ".join(wrong))
sys.exit(1 if wrong else 0)
PY
)"; then ok "deploy.yml: main only, proof first, scan, no secret in the build, one deploy at a time"; else ko "deploy.yml: $facts"; fi
finish
