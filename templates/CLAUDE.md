<!-- How this file is written: the shared rules live in AGENTS.md (tool-neutral, read by every agent); this file imports
them and adds only what is specific to Claude Code (skills, hooks, agent-skills names). Keep it short for the same reason
AGENTS.md is short: it loads in every session.
Copy to the new repo's root as CLAUDE.md, next to AGENTS.md (from templates/AGENTS.md), and delete lines that don't apply. -->

@AGENTS.md

Must never, Done means and How we work are in `AGENTS.md` (imported above): a tool or agent reading this file as plain text must open it.

## Claude Code specifics

- Hooks and permissions: `.claude/settings.json` (allow/ask/deny) and `.claude/hooks/` (`guard-bash.mjs`: the only merge is `gh pr merge <n> --merge --match-head-commit <sha>`; `protect-paths.mjs`: no edits to `.claude/` outside `skills/`, `.env*` or `secrets/`). Both fail closed. <Owner> changes them by hand.
- A new feature or phase not yet in `docs/spec.md` starts with `/agent-skills:spec`, then `/agent-skills:plan` (<owner> types them; plan in `tasks/plan.md`); a task already in the plan follows the build loop. Steps a model runs use the skill by name. Which skill at which stage, and who runs it: `agent-workflow-playbook.md` → Lifecycle map.
- Run agent-skills by skill name (`incremental-implementation`, `test-driven-development`, `code-review-and-quality`): their slash commands are user-only from 0.6.14. The TDD rule in AGENTS.md (a separate `test:` commit first) overrides agent-skills' single combined commit.
- TypeScript: `/typescript-best-practices` (TSDoc spec on exported functions, tagged unions + `assertNever`, a validated type instead of a Requires at boundaries, no dropped promises).
- Skills: `/start-task`, `/verify-pr`, `/handover` (owner types it), `/cleanup-worktrees`, `/quick-check`, `/diagnosing-bugs` (any bug: reproduce first), `/grilling` (stress-test a plan), `/codebase-design` (module interfaces and seams), `/refactor-with-safety-net`, `/property-testing`, `/team-process`.
- High-risk PRs get a second-model review from the `pr-reviewer` agent (`.claude/agents/pr-reviewer.md`).
