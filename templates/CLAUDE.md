<!-- How this file is written (sources: Anthropic "Steering Claude Code", HumanLayer "Writing a good CLAUDE.md", Factory AGENTS.md, Stanford CS146S):
- It loads in every session, so it holds only what nearly every task needs; keep it to ~60 lines of content (HTML comments are stripped before loading).
- Fewer instructions = better adherence to all of them; every line must earn its place.
- Pointers, not copies: details live in docs/ and skills.
- Procedures go in skills, "every time" actions in hooks, "never" rules in hooks/permissions/checks, style in the linter.
- Keep version history out of always-read files: what changed and when goes in docs/decisions.md and git, not here.
- Stale lines are worse than none: update this file in the same commit as the decision that changes what it says.
Copy to the new repo's root as CLAUDE.md, fill every <...>, delete lines that don't apply. -->

<!-- WHY + WHAT: one paragraph, so every session starts oriented. -->
# <Project name>

<One paragraph: what it does, for whom, and the one design idea that keeps it safe (e.g. "every write to the third-party system goes through one module").>

<!-- Current phase and where the source of truth is. Update when the phase changes: stale phase text misleads every session. -->
**Now:** <phase, e.g. "MVP, local only">. What's left: `tasks/todo.md` (solo) or the GitHub board (team). Spec: `docs/spec.md` (from the Template's `templates/SPEC.md`). Decisions: `docs/decisions.md` (wins over any spec).

<!-- HOW: only the commands most tasks need, each with what "healthy" looks like. -->
## Commands

- Check (= CI): `bun run check` - healthy: last line "check: all passed", exit 0
- Quick inner loop: `bun run check --quick <test paths>` (not the gate)
- Install: `bun install --frozen-lockfile`
- Dev server: `bun run dev`
- PR risk: `bun scripts/risk.ts` (after `git fetch`)
- Reset test data: `bun run reset` - healthy: "reset: done", exit 0; refuses any non-test target <delete if the project has no local test data>

<!-- Safety floor. Each rule says what enforces it; text covers only what the controls can't see. Loosening one needs a docs/decisions.md entry. -->
## Must never

1. Push to `main`, force-push, or merge any way except `/verify-pr` (enforced: `.claude/settings.json` deny, `.claude/hooks/guard-bash.mjs` pinned merge, branch protection). PRs touching a protected path (the agent's controls and the check's own rules: `scripts/risk-paths.json` → protected) are <owner>'s to merge (enforced: the required `protected-paths` check fails, so GitHub refuses the pinned merge).
2. Put a secret anywhere: code, config, docs, logs, chat (enforced: `Read(./.env*)` deny, the env-dump block in `guard-bash.mjs`, gitleaks in CI). Secrets come from env vars; `.env.example` holds names only.
3. Commit `.env*`, `private/`, `logs/`, `*.har` or real client data (enforced: `bun run check` repo-data step, `protect-paths.mjs`).
4. Edit `.claude/` except `.claude/skills/` (not `skills/verify-pr/`) (enforced: `protect-paths.mjs`). <Owner> changes hooks and settings by hand.
5. Edit a test or expected result to make it pass. An intended behaviour change changes it in its own `test:` commit with its `docs/decisions.md` entry (checked by `/verify-pr` step 2).
6. <Project rule, with what enforces it, e.g. "Call the payment API outside `src/payments/client.ts` (enforced: lint rule X)".>

<!-- Verification as numbered, checkable steps. -->
## Done means

1. `bun run check` passes; show its last lines.
2. <Project-specific evidence, e.g. "touched the booking flow → run the e2e smoke and show the result".>
3. Review the diff against Must never and the task at the depth its risk sets (`agent-workflow-playbook.md`, build loop steps 5-6). Important = breaks behaviour, leaks data or breaks a Must-never rule. At most five Nits.
4. Flag it when the change makes this file or a doc it points to out of date.

Do only what the task asks. An unrelated failure you notice: report it, don't fix it in this task.

<!-- Team norms for every task. Multi-step procedures live in skills. -->
## How we work

- TDD: failing test first, show it fails for the expected reason, commit it as `test:`, then code in a separate `feat:`/`fix:` commit (this overrides agent-skills' single combined commit). Run agent-skills by skill name (`incremental-implementation`, `test-driven-development`, `code-review-and-quality`): their slash commands are user-only from 0.6.14.
- TypeScript: `/typescript-best-practices` (TSDoc spec on exported functions, tagged unions + `assertNever`, a validated type instead of a Requires at boundaries, no dropped promises).
- Tests: partition each input by the spec and cover every part and its boundaries; name each test for what it covers; every bug gets a regression test named for it. No tautological test (expected value computed the way the code computes it: write the literal). No `as` in tests where a typed value or `fromPartial` works.
- Branch per task from up-to-date `main`; Conventional Commits (`feat:`, `fix:`, `test:`, `docs:`, `refactor:`, `chore:`).
- A behaviour change or a loosened control needs a dated `docs/decisions.md` entry in the same commit.
- PR description: Intent, What changed, Risk (at least what `scripts/risk.ts` computes), 如何測試 / Testing with pasted evidence.
- Ask <owner> only for a choice that is theirs, one question at a time, with your recommendation.
- Friction (stale doc, broken script, missing env var, a blocked permission) or the same mistake twice: log it in `tasks/friction-log.md` instead of working around it, then propose a check, hook or skill change that prevents it (`agent-workflow-playbook.md`, correction ladder); add a line here only if none fits. Every rule here says what enforces it (`review only` if nothing does); a correction on a `review only` rule moves it up the ladder in the same change, and each new check is shown failing on the real past mistake.
- <Language and style rules, e.g. "Reports to <owner> in Traditional Chinese; code and repo text in English.">

<!-- Index: each line says when to read the doc, so details load only when a task needs them. -->
## Read before you start

- Building and running: `docs/spec.md` → Commands
- What the product promises (types, operations, routes, boundaries): `docs/spec.md`; architecture and why: `docs/spec.md` → Architecture, `docs/decisions.md` (newest first)
- How a task flows from plan to merge: `agent-workflow-playbook.md`
- Current task: `tasks/plan.md`, `tasks/todo.md` (solo) or the linked Issue (team)
- Skills: `/verify-pr`, `/quick-check`, `/diagnosing-bugs` (any bug: reproduce first), `/grilling` (stress-test a plan), `/codebase-design` (module interfaces and seams), `/refactor-with-safety-net`, `/property-testing`, `/team-process`
