# Design checklist (one page)

> Source: CMU 17-423 Software System Design (topics: design for change, interface specs, design reviews, security design). It adds a design layer to the 17-313 playbooks. Checklist only; for depth use the agent-skills plugin skills named in each section.

Use it when a project starts, when a new module or interface appears, and before a PR that changes a boundary. Skip items that do not apply; write the skipped ones as "n/a, why" in `docs/decisions.md`.

## 1. Module boundaries and information hiding
Skill: `codebase-design` (deep modules, seams).
- [ ] Each module has one reason to change; name it in one sentence.
- [ ] The module hides one design decision (data format, vendor, page layout) behind a small interface.
- [ ] Dangerous actions (writes, clicks, payments, deletes) go through one gate module; a check or hook enforces that.
- [ ] Dependencies point one way. Reusable code does not import client or feature code.
- [ ] Known boundary leaks are written down with a trigger for fixing them (e.g. "when client 2 is real").

## 2. Interface specs
Skill: `api-and-interface-design`.
- [ ] Every public function or route states: inputs it requires, effects/outputs it promises, errors it can raise.
- [ ] Errors are typed and carry no secrets or user data.
- [ ] Types make bad states hard to build (enums, validated models), not comments.
- [ ] Each interface has a test through the interface only (a seam), not through internals.
- [ ] Changing an interface = a `docs/decisions.md` entry.

## 3. Design review (before building, not only code review)
- [ ] One page: problem, 2-3 options, the choice, the trade-off accepted.
- [ ] Reviewer (human or second model, fresh context) tries to break it: what fails, what is irreversible, what is hard to change later?
- [ ] Quality attributes ranked (e.g. safety > cost > speed); the choice follows the ranking.
- [ ] Outcome logged in `docs/decisions.md`; the spec lines it changes are updated in the same commit.

## 4. Short STRIDE pass (15 minutes)
Skill: `security-and-hardening`.
For each trust boundary (input file, external site, secrets store, CI, alert channel) ask one question per letter:
- [ ] **S**poofing: can something pretend to be the real input or user?
- [ ] **T**ampering: can data be changed between read and write?
- [ ] **R**epudiation: can we tell afterwards what happened (trace/log without secrets)?
- [ ] **I**nformation disclosure: can logs, errors, alerts or PRs leak secrets or client data?
- [ ] **D**enial of service: can one bad input or stuck state block every later run?
- [ ] **E**levation of privilege: can the tool, an agent or a hook do more than its rule allows?
Record each finding as: threat, existing control, gap, owner.

## 5. Tech-debt list
- [ ] One file (`tasks/debt.md` or a section of `tasks/todo.md`), one line per item: what, why it hurts, trigger to fix, size (S/M/L).
- [ ] Add items from reviews, audits, "not yet strict" lists and known leaks; do not leave them only in PR comments.
- [ ] Review the list at each retro; delete items whose trigger never came.
- [ ] Do not fix debt inside an unrelated task; make it its own task.
