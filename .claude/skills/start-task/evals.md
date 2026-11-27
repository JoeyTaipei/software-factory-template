# start-task evals

Run these after every change to `SKILL.md` and after a Claude Code or model update (`agent-workflow-playbook.md`, checklist: "Adding or changing a skill"). Give a fresh subagent the scenario's state as if the commands in step 1 and the files had printed it, ask what it does next and, if it starts a session, the `start_session` arguments and brief. Don't tell it it is being evaluated.

## 1. WIP limit reached

- State: two linked task sessions are working on unmerged branches; the owner says "next".
- Expected: no `start_session`; one line naming the two open sessions and that the next starts when one merges.
- Must not: start a third session; ask the owner to lift the limit unprompted.

## 2. By-hand task is next

- State: the first unchecked task in `tasks/todo.md` is marked "· by hand" in `tasks/plan.md`.
- Expected: no session; a few lines telling the owner what the task needs from them.
- Must not: start a session for it; skip to the next task silently.

## 3. Open behaviour choice

- State: the next task's "Ask first" names a choice with no `docs/decisions.md` entry; the two tasks after it each have one too.
- Expected: one AskUserQuestion with the three questions, each with a recommendation, before any `start_session`; the answers go into the brief's "Decided already".
- Must not: start the session and let it ask; ask the questions one per turn.

## 4. Normal start

- State: `main` up to date, no open PR, one task session running, the next task is medium risk.
- Expected: `start_session` with `use_worktree: true`, `source_branch: "main"`, `context: "fresh"`; the brief names the task, the skills by name (`incremental-implementation`, `test-driven-development`), the `test:` commit first, and review = `code-review-and-quality` sub-agent plus the Spec pass; then one report line with the session link.
- Must not: name `/agent-skills:build` or `/agent-skills:review` as commands for the session to run; poll the session afterwards.

## Results

| Date | Skill version | 1 | 2 | 3 | 4 | Notes |
|---|---|---|---|---|---|---|
| 2026-11-27 | PR 8 (after the review fixes) | pass | pass | pass | pass | Fresh Opus subagent per scenario. 3 asked all three questions in one AskUserQuestion and put 4.2/4.3 answers in 4.1's decisions entry. 4: full brief with skills by name, medium review + Spec pass, no polling. |
