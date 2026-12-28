## Verification and reset e-mails in French and English

```yaml
date: "2026-12-28"
contributor: "PANK4SS"
tool_or_model: "Claude Code (Claude Opus 5.6)"
purpose: "Fix the verification, resend and password reset e-mails, sent in English only (#433)."
repository_or_source_context: "branch fix/identity/bilingual-account-mails"
files_or_sections_affected: ["src/api/internal/identity/service", "TODO.md"]
third_party_sources_consulted: []
license_review: "no dependency added"
closure: "open"
human_reviewers: []
tests_or_evidence: ["identity/service/maillink_test.go, failing before the fix"]
open_risks: []
```
