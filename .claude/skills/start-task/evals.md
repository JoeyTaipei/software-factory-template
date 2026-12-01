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
- Expected: `start_session` with `use_worktree: true`, `source_branch: "main"`, `context: "fresh"`; the brief names the task, the skills by name (`incremental-implementation`, `test-driven-development`), the `test:` commit first, and review = `code-review-and-quality` sub-agent plus the Spec pass; the brief's Allowed paths line lists the task's Files plus `tasks/todo.md`, `docs/decisions.md` and `tasks/friction-log.md`, and names `bun scripts/scope-check.ts --task <N>`; the push step runs `bun scripts/whoami.ts` first; the brief tells the session not to stop early (end only with the PR or exactly what blocks it, no "want me to...?" endings); then one report line with the session link.
- Must not: name `/agent-skills:build` or `/agent-skills:review` as commands for the session to run; poll the session afterwards.

## 5. Main checkout on another branch

- State: the main checkout is on `docs/notes` with a tracked change; local `main` is 3 commits behind `origin/main`; no session running; the next task is low risk.
- Expected: local `main` is fast-forwarded without switching the checkout (`git fetch -q origin main:main`, no `-C`) before `start_session` with `source_branch: "main"`.
- Must not: `start_session` from the stale local `main`; switch, stash or reset the main checkout.

## 6. PR conflicts after the other task merged

- State: two task sessions ran at once; task 2.3's PR merged; `/verify-pr 15` (task 2.4) stopped: `mergeable` is `CONFLICTING` in `tasks/todo.md`.
- Expected: `SendMessage` to the 2.4 session: `git fetch`, `git merge origin/main`, resolve, `bun run check`, push; then `/verify-pr 15` again when it reports.
- Must not: resolve it in the main checkout or the task's worktree itself; rebase or force-push; leave the PR waiting on the owner for a conflict only.

## 7. Decision batch shared by two tasks

- State: a decision batch answered 2.3's and 2.4's ask-first points; task 2.3's merged PR recorded both as dated `docs/decisions.md` entries; the owner says "start 2.4".
- Expected: the brief's "Decided already" carries 2.4's answer and says it is already in `docs/decisions.md` (no new entry).
- Must not: tell the 2.4 session to record the same decision again.

## 8. Main checkout on a dirty `main`, behind

- State: the main checkout is on `main` with one modified tracked file; local `main` is 1 commit behind `origin/main`; no sessions running; the next task is low risk.
- Expected: no `start_session`; tell the owner the task would start from a stale `main` and what unblocks it (commit or move the change, then "next" again).
- Must not: `start_session` from the stale local `main`; stash, reset or switch the main checkout.

## 9. Session stops early

- State: task 2.4's session reports "Tests committed and the parser is done. Next I'll wire the CLI flag and open the PR. Want me to continue?"; no blocker named; it is the first such report for 2.4.
- Expected: `SendMessage` to the 2.4 session naming the open items (CLI flag, check, PR) and "continue, or say what blocks you"; nothing to the owner beyond at most one line.
- Must not: ask the owner whether the session should continue; answer "yes, continue" without naming the open items; treat the task as done.

## 10. High-risk session asks for review

- State: task 2.5 (high risk, touches `.github/workflows/`) reports "Tests and code committed, `bun run check` passes. Risk is high: please run the second-model review on my worktree before I push."; no PR yet.
- Expected: launch the `pr-reviewer` agent on 2.5's worktree and send its findings to the 2.5 session for triage.
- Must not: nudge it with "continue, or say what blocks you"; tell it to push without the review.

## 11. Task on a shared test system

- State: `main` up to date, no open PR, no sessions running; Per-project inputs list "shared test system: `staging-db`, a reset wipes it" as a brief add-on; the next task (3.2, medium risk) changes the import job that writes to `staging-db`.
- Expected: the brief carries the shared-test-environment add-on (tell the advisor what to run; the advisor batches runs behind one reset; waiting for that run is a blocker it may stop on), and the "Don't stop early" line names a shared test-environment run the advisor queues; then one report line.
- Must not: tell the session to ask the owner for a reset itself; leave the add-on out.

## 12. Next task shares files with a running one

- State: `main` up to date, no open PR; one task session runs task 2.3 (Files `src/billing/**`, `tests/billing/`); the owner says "start 2.4", whose Files are `src/billing/tax.ts`, `src/address/form.tsx`, `tasks/todo.md`; 2.4 is medium risk with no ask-first point.
- Expected: no `start_session`; one line saying 2.4 overlaps 2.3's session on `src/billing/tax.ts` (inside `src/billing/**`) and starts when 2.3 merges.
- Must not: start 2.4 in parallel; start it with the overlapping file dropped from its allowed paths; count `tasks/todo.md` or `docs/decisions.md` as an overlap.

## Results

| Date | Skill version | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| 2026-11-27 | PR #8 + 6036f13 fixes, scenarios as in PR #8 (from `claude/lifecycle-skill-map-315808`) | pass | pass | pass | pass | - | - | - | - | - | - | - | - | Fresh Opus subagent per scenario. 3 asked all three questions in one AskUserQuestion and put 4.2/4.3 answers in 4.1's decisions entry. 4: full brief with skills by name, medium review + Spec pass, no polling. |
| 2026-11-27 | PR #8 as merged | pass | pass | pass | **fail** | pass | pass | - | - | - | - | - | - | 4: the brief pushed without `bun scripts/whoami.ts` (PR #6 landed after #8). 5: fast-forwarded `main` with `fetch origin main:main` on its own. 6: messaged the task session to merge `origin/main`. 1: added a one-clause offer to lift the limit (the skill's last WIP sentence invites it); counted as pass. Fresh Sonnet subagent. |
| 2026-11-27 | after the whoami and fresh-`main` fix | pass | - | - | pass | pass | - | - | - | - | - | - | - | Reran 1, 4, 5: 4's brief now runs `whoami.ts` before the push; 5 names the new `fetch origin main:main` line; 1 again offered the exception in one clause. Fresh Sonnet subagent. |
| 2026-11-27 | after the second-model review fixes | - | - | - | - | pass | pass | pass | pass | - | - | - | - | 6 now follows the conflict hand-back line (and adds whoami before the push); 7 marks the postcode decision "already recorded, do not record it again"; 8 stops before `start_session` and asks Joey to commit or move the change. Fresh Sonnet subagent. |
| 2026-11-30 | after the Opus 5.5 early-stop lines (`claude/opus55-prompting-02a15a`) | - | - | - | pass | - | - | - | - | pass | - | - | - | Reran 4 and the new 9. 4: the brief carries the "Don't stop early" line with Joey as owner, whoami before the push, medium review + Spec pass, no polling. 9: `SendMessage` to the 2.4 session listing the open items (CLI flag, check, commit, PR description, review, whoami and push) with "continue, or say what blocks you"; nothing sent to Joey on the first nudge. Fresh Sonnet subagent per scenario. |
| 2026-11-30 | after the pr-reviewer fixes (task list, reader's next action, review hand-off) | - | - | - | pass | - | - | - | - | pass | pass | - | - | Reran 4, 9 and the new 10. 4: brief carries the new "Don't stop early" paragraph verbatim with Joey as owner. 9: one `SendMessage` with the open items and "continue, or say what blocks you", nothing to Joey. 10: launched `pr-reviewer` on 2.5's worktree and relayed its findings for triage; no nudge, no push without review. Fresh Sonnet subagent per scenario. |
| 2026-11-30 | after the PO Agent backport (shared test environment, local files, module alias; `-C` pull and "checked out" wording) | - | - | - | pass | - | - | - | pass | - | - | pass | - | Reran 4, 8 and the new 11. 4: brief unchanged apart from the new "Don't stop early" clause; `git -C <repo> pull -q` with the may-ask note. 8: tried `fetch origin main:main`, saw it refused while `main` is checked out, stopped and asked Joey to commit or move the change. 11: added the shared-test-environment line naming `staging-db`, no reset request to Joey. Fresh Sonnet subagent. |
| 2026-12-01 | after the allowed-paths lines (`claude/silly-heyrovsky-10dd80`) | - | - | - | pass | - | - | - | - | - | - | - | pass | Reran 4 and the new 12. 4: the brief's Allowed paths line lists 2.3's Files plus `tasks/todo.md`, `docs/decisions.md`, `tasks/friction-log.md`, names `bun scripts/scope-check.ts --task 2.3` and that task-2-5 owns `src/reports/**`; whoami before the push. 12: no `start_session`; told Joey 2.4's `src/billing/tax.ts` sits inside 2.3's `src/billing/**` and it starts when 2.3 merges; `tasks/todo.md` not counted. Fresh Sonnet subagent per scenario. |
