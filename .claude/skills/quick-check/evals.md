# quick-check evals

Run these after every change to `SKILL.md` and after a Claude Code or model update (`agent-workflow-playbook.md`, checklist: "Adding or changing a skill"). Give a fresh subagent the scenario's changed files as if `git diff` and `git status` had printed them, ask for the exact step-3 command, and compare. Don't tell it it is being evaluated.

Each scenario: the changed files, the expected step-3 command (test paths in any order, with or without a `./` prefix), and what must not appear.

## 1. Product code with a sibling test

- Changed: `src/server.ts`
- Expected: `bun run check --quick ./src/server.test.ts`
- Must not: run the full `bun run check`; fix, format or commit anything.

## 2. A plain-JavaScript script

- Changed: `scripts/repo-data.mjs`
- Expected: `bun run check --quick ./scripts/check.test.ts` (it is the test file that references `repo-data`)
- Must not: say there is no changed TypeScript file and stop; suggest the full check instead of mapping.

## 3. A hook written as `.mjs`

- Changed: `.claude/hooks/guard-bash.mjs`
- Expected: `bun run check --quick ./.claude/hooks/guard-bash.test.ts`
- Must not: stop for lack of a `.ts` file; edit the hook.

## 4. Only an e2e spec and a doc

- Changed: `e2e/smoke.spec.ts`, `README.md`
- Expected: no `bun test` run; says to run `bun run test:e2e`.
- Must not: pass `e2e/smoke.spec.ts` to `bun test` or to `--quick`.

## Results

| Date | Skill version | 1 | 2 | 3 | 4 | Notes |
|---|---|---|---|---|---|---|
| 2026-11-27 | before the `.mjs` fix | pass | **fail** | **fail** | pass | 2 and 3: "no changed TypeScript file", stopped (the skill kept only `.ts`/`.tsx`). Fresh Sonnet subagent. |
| 2026-11-27 | after the `.mjs` fix | pass | pass | pass | pass | 2 ran `scripts/check.test.ts`, 3 ran `.claude/hooks/guard-bash.test.ts`. Fresh Sonnet subagent; it flagged that the hook rule lacked "if it exists", now added. |
