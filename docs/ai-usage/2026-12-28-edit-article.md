## Correct or remove one's own article

```yaml
date: "2026-12-28"
contributor: "Y4NN777"
tool_or_model: "Claude Code (Claude Opus 5.6)"
purpose: "Give the author of an article the two actions the API already had (#407): correct it and take it off the site."
repository_or_source_context: "branch feature/learn/edit-article"
files_or_sections_affected: ["src/web/src/features/learn", "TODO.md", "docs/SPEC.md"]
third_party_sources_consulted: []
license_review: "no dependency added"
closure: "open"
human_reviewers: []
tests_or_evidence: ["learn/ArticleEdit.test.tsx, written before the code", "tsc, ESLint, Prettier and the learn suite: see the pull request"]
open_risks: ["after a 412 and a reload, saving again replaces the other version of the fields that differ"]
```
