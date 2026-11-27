<!-- Copy to the new repo as tasks/friction-log.md; AGENTS.md (How we work) points here. Delete this comment after copying. -->
# Friction log

Where a session writes down what slowed it or made it guess: a stale doc, a broken script, a missing env var, a blocked permission, or the same mistake made twice (AGENTS.md, How we work). Log it here instead of working around it.

Each entry then walks the correction ladder (`agent-workflow-playbook.md` §3): remove it by design, make CI fail on it, clean up old occurrences, and only then prose. Fill in "Promoted to" once a fix lands; a change to the hooks, settings or CI goes to <owner> as a patch.

Rules: newest first, one row per friction, no secrets or real client data, plain dash "-" only.

## Template

| Date | Task | Friction / blocker | Promoted to hook / test? |
|---|---|---|---|
| YYYY-MM-DD | task number or PR | What happened and what it cost, in one or two sentences | No / Proposed: <hook, test, skill or doc> / Yes: <PR or commit> |

## Entries

| Date | Task | Friction / blocker | Promoted to hook / test? |
|---|---|---|---|
