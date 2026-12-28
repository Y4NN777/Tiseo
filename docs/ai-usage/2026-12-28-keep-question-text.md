## Keep the text of a question being edited

```yaml
date: "2026-12-28"
contributor: "Y4NN777"
tool_or_model: "Claude Code (Claude Opus 5.6)"
purpose: "Fix two defects of the edit of a question, found while building the edit of an article: text lost after a failed read, and another version reverted without a warning."
repository_or_source_context: "branch fix/solve/keep-question-text"
files_or_sections_affected: ["src/web/src/features/solve", "TODO.md"]
third_party_sources_consulted: []
license_review: "no dependency added"
closure: "open"
human_reviewers: []
tests_or_evidence: ["two tests in solve/QuestionPage.test.tsx, failing before the fix"]
open_risks: ["when both versions changed the same field, the last one saved wins, after a warning"]
```
