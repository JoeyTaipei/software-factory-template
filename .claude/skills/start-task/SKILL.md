---
name: start-task
description: Start the next build task as a linked session in its own worktree, with the standard brief (tests first, no review stop, Must-never points, the decisions already made). Use when the owner says "start <N>", "start the next one", "next" after a merge, or "/start-task <N>".
argument-hint: <task number, e.g. 2.4> (optional - default is the next unchecked task)
---

# Start a task

Run every step yourself, from the advisor conversation. Ask the owner only where a step below says so. The flow this skill serves is `agent-workflow-playbook.md` → section 7 (Lifecycle map and build loop steps 0-1).

**Per-project inputs** (fill in once, when the project is created):

- Where tasks live: `tasks/plan.md` + `tasks/todo.md` (solo, from `templates/plan.md`) or GitHub Issues (team).
- **By-hand tasks**: the marker the plan uses for steps only the owner can do (e.g. "· by hand").
- **Brief add-ons**: project lines added to the brief when they apply (step 3), e.g. a shared test system, real data, a refactor.

## 1. Main is up to date and the last PR is merged

Run git without `-C` where any worktree of the repo will do: an allow rule with a wildcard before the subcommand (`git -C * ...`) would also approve injected options such as `-c`, so `.claude/settings.json` should have none, and `git -C` may ask for permission.

```bash
git fetch -q
gh pr list --state open --limit 5
git log --oneline -1 origin/main
```

- If the previous task's PR is still open and this task builds on it, say so in one line and stop.
- If the main checkout is on `main` with no tracked changes, `git -C <repo> pull -q` (this one needs `-C`, since it pulls the main checkout from wherever the advisor sits, and may ask for permission); otherwise fast-forward local `main` without switching: `git fetch -q origin main:main` (step 3 cuts the worktree from the local `main` branch; git refuses it while `main` is checked out in any worktree, clean or not). If either fails, stop and tell the owner the task would start from a stale `main` (commit or move the change, then say "next" again). Never switch a branch another session is using.
- **WIP limit: at most 2 coding task sessions at once** (playbook section 6; advisor and read-only sessions don't count). Count task sessions that are working or waiting on a task branch with no merged PR: linked sessions (`list_sessions` with `linked: true`) plus any session named under "In flight" in the handover this chat started from (a previous advisor's sessions aren't linked to this chat). At 2, don't start: say in one line which two are open and that the next starts when one merges. The owner can lift it for one start by saying so.
- Run `/cleanup-worktrees report`. Under 5 candidates: mention the count in the step 4 report line. 5 or more: run `/cleanup-worktrees` (it asks the owner once) before step 2.

## 2. Pick the task

`$ARGUMENTS`, or the first unchecked task in `tasks/todo.md` in the order of `tasks/plan.md` (team: the top Ready Issue).

- **By-hand task:** don't start a session. Tell the owner in a few lines what the task needs from them.
- **Needs not met** (the task's **Needs** names an unmerged task or an unanswered decision): say which, and start that first or stop.
- **Decision batch first** (build loop step 0): if this task has an ask-first point or an open behaviour choice not yet answered in `docs/decisions.md`, ask it now together with the same kind of question for the next two or three tasks (one AskUserQuestion, at most four questions, each with a recommendation). The answers go into the brief's "Decided already", and the task session records each as a dated `docs/decisions.md` entry in its PR; answers for later tasks also go in that entry, so they survive a handover, and a later brief marks them as already recorded. Never edit the main checkout yourself.
- Read the task's section: Description, Needs, Acceptance, Files, Risk, Ask first.
- **Same files as a running task** (no two sessions on the same files): its allowed paths are its Files (team: the Issue's files). If one overlaps a running task session's allowed paths (the same file, or one glob covers the other's path; the always-allowed `tasks/todo.md`, `docs/decisions.md`, `tasks/friction-log.md` don't count), don't start it: say which session holds them and that it starts when that one merges. A task with no Files: tell the owner it needs them first.

## 3. Start the session

`start_session` with `initiation: "user_asked"`, `context: "fresh"`, `use_worktree: true`, `source_branch: "main"`, `branch_name: "<phase>-<N>-<slug>"` (e.g. `p2-2.4-address`; the app adds its branch prefix and a suffix), a short `name` (`task-2-4`). Write a bold title line and one sentence just before the call.

**Brief (`prompt`)**, filled in for the task:

```text
You're in your own git worktree on a new branch cut from up-to-date main. Follow CLAUDE.md and AGENTS.md exactly. You are the one session that owns this task: only you commit and open its PR.

Task: <N> in tasks/plan.md (<title>), this one task only. Use the incremental-implementation and test-driven-development skills by name; AGENTS.md and the commit rule below win over them. Read its Acceptance, docs/spec.md <sections>, and the code it builds on: <files>.

Allowed paths: <the task's Files, one path or glob each>, plus tasks/todo.md, docs/decisions.md and tasks/friction-log.md (always allowed). Another session may own other files, so change nothing else; a file the task really needs outside them gets a reason in the PR's What changed. /verify-pr runs `bun scripts/scope-check.ts --task <N>` on the PR. <Team (an Issue, no plan task): put the same list in an `Allowed paths:` block in the PR body; /verify-pr runs it with `--pr <n>`.>

Key points: <3-6 lines from the task's Acceptance and any notes carried over from the previous PR's review>.

Decided already (<owner>, <date>; don't ask again): <each answer from the decision batch, one line each, or "none">. Record each not yet in docs/decisions.md as a dated entry in this PR. Ask <owner> only about a choice not covered here.

Tests: the fewest that pin the acceptance criteria and Must-never points; no mocking our own code, fakes only at the boundaries (outside systems, the clock, the network). No tautological test: write expected values from docs/spec.md or the plan, never computed the way the code computes them. Pick cases by partitioning the spec (each rule's in, out and boundary). Every bug gets a regression test that fails without the fix; for a bug that isn't obvious, use the diagnosing-bugs skill.

Reports: <owner's language> (code and repo text stay English); open with a one-line recap in plain words, ask one question at a time, end with the next action.

Don't stop early: keep the workflow steps below as your task list, and end a turn only with the PR open, with the high-risk review request in step 4, or with exactly what blocks you (a choice that is <owner>'s, a protected file, a shared test-environment run the advisor queues, a step you can't fix). A report's "next action" is the reader's (the answer you need, the review, /verify-pr), never your own next step: do that instead of announcing it. No "want me to...?" endings. Background commands and sub-agents must finish before you call anything done.

Workflow (agent-workflow-playbook.md, build loop):
1. Write the failing tests, show they fail for the expected reason, commit them as test:, and carry on (no review stop). Stop and ask only for a behaviour choice that is <owner>'s, with your recommendation. Use /quick-check while coding.
2. Code until `bun run check` prints "check: all passed", the task's tests pass and `git diff <test commit>..HEAD -- <test paths>` is empty. Commit as feat: (fix: for a bug). A behaviour change or a loosened control adds a dated docs/decisions.md entry plus the docs/spec.md lines in the same commit; tick the task in tasks/todo.md.
3. Write the PR description per .github/pull_request_template.md (build loop step 5): Intent opening with 3-5 plain lines, What changed, Risk (at least what `bun scripts/risk.ts` prints), Testing with the pasted check tail.
4. Review once, by risk (step 6, with its MIT checklist): low = none; medium = one review with the code-review-and-quality skill (in this session or a read-only sub-agent) on `git diff origin/main...HEAD`, AGENTS.md Must never and the PR's Intent, plus the Spec pass; high = tell the advisor, who runs the pr-reviewer second-model review on your worktree, and if it touches auth, payments or writes to an outside system, also run /security-review once. Answer each finding "must-fix or overthinking" in one line, fix the must-fixes once, and paste the triage into the PR.
5. Run `bun scripts/whoami.ts` (two `whoami: ok` lines; on FAIL stop and report it, never push as <owner>), then push, open a PR to main (don't merge), report the URL. The advisor verifies it with /verify-pr.
```

Add when they apply:

- **Ask-first points** from the task not covered by the decision batch: `Stop and ask <owner> before <point>.`
- **High risk** (the plan's Risk, or any of the task's Files matching a `high` glob in `scripts/risk-paths.json`; `bun scripts/risk.ts` needs a branch, so it can't run before the session exists): `Before coding, challenge the key decisions (how data is written, what happens on failure, whether it can be undone) once with the doubt-driven-development skill in a fresh sub-agent.`
- **Refactor** (Acceptance says behaviour unchanged): `Use /refactor-with-safety-net: prove coverage first, hand-written mutants per function, tests and refactor in separate commits.`
- **Touches code shared by several clients** (or sites, tenants, integrations): `Run every client's integration seam, or put the shared refactor in its own PR first.`
- **Needs a shared test environment** (one test system that a reset wipes, used by several sessions): `Don't ask <owner> for a reset yourself: tell the advisor what you need to run; the advisor batches runs behind one reset. Waiting for that run is a blocker you may stop on.`
- **Writes git-ignored local files the main checkout needs** (private fixtures, local config): `Hooks block writes into the main checkout, so draft them in this worktree's git-ignored folder (same layout) and point your run at it. Then give <owner> one paste-ready PowerShell line to copy it into the main checkout, creating the parent first so the folder lands inside it (New-Item -ItemType Directory -Force <main checkout>\<parent> | Out-Null; Copy-Item -Recurse -Force <worktree>\<folder> <main checkout>\<parent>), say that it overwrites same-named files there, and rerun once they have. Nothing from it goes into a commit or the PR.`
- **Moves or renames a module:** `Import a moved module under a distinct alias (import * as billingTax from "./billing/tax"), so a local name can't shadow it.`
- **Brief add-ons** from the per-project inputs.

**`background`** (80+ characters): the project in one line, the current phase, which tasks have merged, and "this session does <N> only; an advisor relays <owner>'s answers, verifies your PR and merges it once it passes."

## 4. Report

One line to the owner: the task, the session link `[title](#<session id>)`, and when they'll hear next (a choice that is theirs, or the PR). Then end the turn; don't poll.

## When the session reports

- **A report with open items and no blocker named** (an early stop, playbook section 7, "Prompting Opus 5.5"; a high-risk review request is not one, see below): `SendMessage` the open items and "continue, or say what blocks you". After two or three such nudges on one task, tell the owner instead.
- **A choice for the owner:** bring it to them in plain words, one question, with your recommendation. Relay the answer with `SendMessage`, quoting the owner's words.
- **High risk:** launch the `pr-reviewer` agent on the task's worktree (playbook appendix); send its findings to the task session for triage.
- **PR:** run `/verify-pr <n>`.
- **`/verify-pr` stopped only because the PR is `CONFLICTING`** (often `tasks/todo.md` or `docs/decisions.md` after the other task merged): ask the task session to `git fetch`, `git merge origin/main` (never rebase or force-push), resolve, rerun `bun run check` and push; tell the owner in one line; then `/verify-pr <n>` again.
- **Blocked by a hook:** don't let it work around the hook (`cp`, another tool, another path). Report it to the owner; hooks are theirs.
