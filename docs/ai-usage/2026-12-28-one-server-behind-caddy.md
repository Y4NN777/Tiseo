## One server behind its Caddy, and one delivery path

```yaml
date: "2026-12-28"
contributor: "Y4NN777"
tool_or_model: "Claude Code (Claude Opus 5.6)"
purpose: "Remove Traefik and the staging path, put the API behind the site, and deliver main to one shared server (ADR-0026)."
repository_or_source_context: "branch chore/ops/caddy-edge"
files_or_sections_affected: ["compose.yaml", "compose.local.yaml", "src/web/nginx", ".github/workflows", "deploy", "scripts", "docs", "TODO.md"]
third_party_sources_consulted: []
license_review: "no dependency added; the Traefik and BusyBox images are no longer used"
closure: "open"
human_reviewers: []
tests_or_evidence: ["scripts/tests/deploy-plan_test.sh", "scripts/verify-containers.sh", "two whole deployments with scripts/deploy-remote.sh on a local machine, behind Caddy with HTTPS"]
open_risks: ["the server is shared and the deploy user can use Docker", "no copy of the backups outside the server yet", "nothing is tried on a deployed copy before production"]
```
