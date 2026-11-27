<!-- Team projects: keep "Closes #N". Solo projects (tasks/plan.md): name the task in Intent and delete the line. -->
Closes #

## Intent

<!-- The task, the spec slice, and decisions made with the owner. Open with 3-5 plain lines: what changed and what the tests prove. -->

<!-- Add a line "Spec change: none / stronger / weaker / incomparable" naming the `docs/spec.md` lines; weaker or incomparable lists the callers and tests rechecked. -->

## What changed

<!-- Each file and why. Which commits touch tests (test: commits only). Anything near an AGENTS.md Must-never rule. -->

## Risk

<!-- low / medium / high, with one line on why. At least what `bun scripts/risk.ts` prints; paste its output. High: the pr-reviewer findings and the must-fix triage. -->

<!-- Then: the one fact this change is safe because of, and how far it was proven: stated / line cited / walked through / run (command + output) / reproduced in the app. One-way door (hard to undo: a migration, a sent message, a public API) or two-way door (a revert undoes it). -->

## Testing (what did you run? Why is that enough to prove it is right?)

<!-- Pasted evidence: the tail of `bun run check`, other test output. No screenshots of real data, no secrets. -->
