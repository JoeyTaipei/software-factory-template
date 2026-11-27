---
name: handover
description: Write a paste-ready handover so the owner can continue in a fresh advisor chat. Only when the owner types /handover.
argument-hint: (optional) the focus or next step the owner wants
disable-model-invocation: true
---

# Handover

Focus or next step the owner wants (optional): $ARGUMENTS

When to use it: `agent-workflow-playbook.md` → When to clear context (a big goal done, the chat compacted once or more than a day old, or it re-asks decided things).

1. **Gather facts.** Don't guess:
   - `git fetch -q origin`; `git log --oneline --merges -15 origin/main`
   - `gh pr list --state open`
   - `tasks/todo.md` (what's ticked, what's next) or the board (team)
   - the open questions in `docs/decisions.md` and `tasks/plan.md`
   - the memory index, and the plan file in `~/.claude/plans/` if memory points to one
   - linked sessions (`list_sessions` with `linked: true`): any still working or waiting on the owner
2. **Before writing the block:** update the memory files if something durable changed (a new phase, a decision, a preference).
3. **Write one block, at most 20 lines,** in the language the owner used last. Name goals in plain words, not task numbers alone:
   - **First line:** "Handover from the previous advisor chat (<date>). Read CLAUDE.md, AGENTS.md, your memory files and <plan path> first."
   - **Where we are:** what works now, and the merged PR range.
   - **In flight:** open PRs and sessions (with their ids), and anything waiting on the owner.
   - **Next:** the steps in order.
   - **The owner is chasing:** outside answers, accounts, by-hand steps.
   - **Known doc drift,** if any.
   - **How we work:** linked task sessions on a fresh branch from `main` (`/start-task`); the advisor verifies each PR with `/verify-pr`; the owner gets only decisions, protected-path merges and releases; reply in the owner's language.
4. No secrets, real client data, addresses or personal details in the block.
5. After the block, outside it (the new chat doesn't need it), one line for the owner: "After pasting this, come back here with the new chat's session id." When they do, message every task session this chat started with that id, so reports go to one place. This chat merges nothing after the handover.
