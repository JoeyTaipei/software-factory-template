# <Project name> - decision log

Source of truth for the decisions behind the spec (`docs/spec.md`) and the docs. **If any spec or doc disagrees with this log, this log wins**; fix the spec in the same PR that notices it.

## Rules

- **When an entry is needed:** a change to what the product does (behaviour a user or the client would notice), or anything that **loosens** a control (a hook, a permission, a check, a review step, a Must-never rule). The entry goes in the **same commit** as the change, together with the spec lines it changes.
- **Not needed:** tightening a control or dev-tooling change; a clear commit message is enough.
- **Newest first.** Each entry is dated (`20 Nov 2026`) and names who decided, quoting their words when the decision came from chat.
- **Keep it out of always-read files.** `AGENTS.md` (and `CLAUDE.md` through it) points here; neither copies the history.
- An entry is never edited after its PR merges. A later decision that changes it is a new entry that names the old one.

## Entry shape

```markdown
## <date> - <short title> (<who decided>: "<their words>"; loosens <what> | loosens nothing)

- **Found:** what was noticed, by whom, with the evidence (PR, failing check, log line).
- **Decided:** the rule or behaviour now in force, precise enough to test.
- **Loosens?** No / Yes: which control, why that is acceptable, and what still guards it.
- **Carried in:** the files and spec lines changed in the same commit (e.g. `AGENTS.md` Must never #2, `.claude/settings.json` deny).
```

## Status

<!-- One line per decision, newest first: "- **<date>: <title>** (entry below)". -->

---

<!-- Entries go below, newest first. -->
