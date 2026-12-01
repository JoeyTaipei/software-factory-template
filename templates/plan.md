<!-- How this file is written (written by `/agent-skills:plan` from the spec):
- Copy to the new repo as tasks/plan.md when <owner> types `/agent-skills:plan`; the plan fills it from docs/spec.md and docs/decisions.md.
- Before <owner> approves it, challenge the key decisions once in a fresh context with `agent-workflow-playbook.md`'s doubt review (agent-skills:doubt-driven-development); record what changed under "Decisions from the doubt review".
- Approval freezes it: after that, a behaviour change needs a dated docs/decisions.md entry plus the docs/spec.md lines and this file, in the same commit.
- One task = one session, one branch, one PR. Each task names its Files, each path in backticks (a path ending in `/` is the whole folder): `/verify-pr`'s scope check (`bun scripts/scope-check.ts --task <N>`) compares the PR's diff against them, and `/start-task` won't run two tasks whose Files overlap.
- tasks/todo.md is the live checklist: one `- [ ] <N> <title>` line per task, in plan order; tick it there in the task's PR, not here.
- Keep history out: no "Built" paragraph per task; git and docs/decisions.md hold what happened.
Delete sections that don't apply; keep the headings that do in this order. -->

# Implementation plan: <project or phase>

**Status:** <draft / approved by <owner>, <date>> · written by `/agent-skills:plan`; doubt review <date or "not yet">
**Planned from:** `docs/spec.md` (<sections>), `docs/decisions.md` (<newest date read>), `AGENTS.md`.
**Freeze point:** when <owner> approves this file.

## Overview

<What the phase delivers, for whom, and the order the phases run in. One paragraph.>

## Architecture decisions

<!-- Restated from the spec so each task can lean on them without reopening it. One bullet each: the decision and why. -->
- **<Decision>.** <Why; which spec line or decision entry.>

## Decisions from the doubt review

<!-- What the fresh-context review challenged, and <owner>'s answer. Delete if no review ran. -->
- **D1 <topic>:** <decision>.

## Cross-cutting rules (apply to every task)

- **TDD:** failing test first, shown failing for the expected reason, in its own `test:` commit; then the code in `feat:`/`fix:`.
- **Done means:** `bun run check` ends with `check: all passed`, shown in the PR. <Project evidence, e.g. "touches the shared client code: run every client's seam".>
- **Ask-first files and new dependencies:** <list>. They can appear in a task's Files; the task still says what changes in them.
- <Any rule every task needs, e.g. "no real data in test output: assert on booleans, counts and enum values".>

## Dependency graph

```
<1.1 short name> ─► <1.2 short name> ─► <2.1 short name>
                         └──────────────► <2.2 short name>
```

## Phase 1: <name>

### 1.1 <task title>

**Description:** <one or two sentences: what it builds and why it comes now.>
**Needs:** <tasks or decisions it depends on, or "none">. **Blocks:** <tasks waiting on it>.
**Acceptance:**
- <A checkable outcome, citing the spec line (`docs/spec.md` → <section>).>
- <Each Must-never point this task comes near, and the test that pins it.>

**Verify:** `bun run check` → `check: all passed`; <the task's own evidence>.
**Files:** `<path>`, `<path>`. **Scope:** <S / M / L>. **Risk:** <low / medium / high, with the reason; at least the highest tier these Files match in `scripts/risk-paths.json`>.
**Ask first:** <a choice that is <owner>'s, or "none">.

### Checkpoint: Phase 1

- [ ] <What is true when every task in the phase has merged, and how it was shown.>

## Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| <what could go wrong> | <who or what is hurt> | <the task, test or control that covers it> |

## Open questions (<owner>)

1. <Question> - recommendation: <answer>. <Answered <date> → docs/decisions.md.>
