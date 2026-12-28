## Mail through Resend, written down

```yaml
date: "2026-12-28"
contributor: "Y4NN777"
tool_or_model: "Claude Code (Claude Opus 5.6)"
purpose: "Describe how production sends and receives mail, and correct the documents that still named Gmail."
repository_or_source_context: "branch chore/ops/resend-mail; the history of the encrypted production file (names and dates only)"
files_or_sections_affected: ["docs/runbooks/mail.md", "docs/runbooks/deploy-setup.md", ".env.example", "compose.yaml", "ROADMAP.md", "TODO.md"]
third_party_sources_consulted: ["the DNS records shown by Resend for tiseo.tech"]
license_review: "no dependency added"
closure: "open"
human_reviewers: []
tests_or_evidence: ["scripts/check-docs.py", "the four DNS records read from two public resolvers"]
open_risks: ["no real mail has been sent from tiseo.tech yet", "the MX record and the two inboxes do not exist yet"]
```
