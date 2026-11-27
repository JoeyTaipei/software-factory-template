---
name: requirements-elicitation
description: Turn vague wishes into testable, traceable requirements - pick a deterministic feature, write an interview script with Invariant/Round-trip/Metamorphic/Oracle questions, take numbered verbatim notes, write 5–8 requirements with acceptance criteria, then verify each against the real code (current vs desired, function vs app level). Use when the user wants to gather requirements, prepare user interviews, write acceptance criteria, or check whether a requirement is testable. Based on CMU 17-313 P3.
---

# Requirements elicitation (P3)

Human version: [kit/playbooks/requirements-playbook.md](https://github.com/JoeyTaipei/software-factory-template/blob/main/kit/playbooks/requirements-playbook.md).
Templates in the Template repo (https://github.com/JoeyTaipei/software-factory-template): `templates/interview-kit.md`, `templates/traceability-template.md`, `.github/ISSUE_TEMPLATE/requirement.yml` (optional).
Next step: property-based tests from these requirements ([kit/playbooks/property-testing-playbook.md](https://github.com/JoeyTaipei/software-factory-template/blob/main/kit/playbooks/property-testing-playbook.md), P4).

Talk to the user in Traditional Chinese, plain language, one analogy per new concept. You cannot interview people for the user; prepare the script and process the notes they bring back.

## Workflow

1. **Choose the target.** It must be deterministic (same input → same output; avoid LLM output, streaming, timing, network). Find the implementing files and any built-in defaults that wrap them.
2. **Script** (copy `templates/interview-kit.md` §2): warm-up, then at least one question of each kind, each with a follow-up that asks about a real past event ("When did that last happen?"):
   - Invariant: "What must **never** happen?"
   - Round-trip: "If you do X and undo it, what do you expect?" (may yield nothing if the feature has no undo; record that honestly)
   - Metamorphic: "If the input changes slightly, what should stay the same / change?"
   - Oracle: "How would you know it gave the wrong answer?"
3. **Interviews** (user does these): 3 people minimum — a peer user, an expert, an outsider; demo the feature live; notes verbatim, lines numbered `C-1`, `S-1`, `O-1`.
4. **Requirements table** (5–8 rows): `ID | Interview evidence | Requirement | Acceptance Criteria`. Each requirement cites note IDs; acceptance criteria are concrete input → expected output. Write requirements, not solutions. Write each Requirement as a declarative spec: `Requires:` (precondition, the caller's obligation; omit if none) and `Effects:` (postcondition: result, special results, state changes). State the end state, not the steps. Then run the Spec checks below on every row.
5. **Verify against the code before writing anything down as fact.** For each row, run the acceptance example against the real implementation (a small `bun` script in the scratchpad importing the module). Label each row:
   - status: `Current (verified)` / `Desired, not implemented yet` / `Not verified`
   - layer: function level vs app level (including defaults). The same requirement can hold at one level and fail at the other.
6. Hand off: each acceptance criterion becomes a `test.each` row (P1B) or a property (P4). Map Invariant → invariant property, Round-trip → `decode(encode(x)) == x`, Metamorphic → relation between `f(x)` and `f(x')`, Oracle → Model (compare with a simple reference implementation).

## Spec checks (MIT 6.102 Readings 4–5)

- **Precondition or checked failure.** Behavior is constrained only when `Requires` holds. At a public or safety boundary, don't use a precondition: move the condition into `Effects` as a checked, fail-fast failure. Keep a precondition only when checking it is too expensive (e.g. a sorted input for binary search) or the function is an internal helper.
- **Special results.** Outcomes the caller must handle (not found, skipped, uncertain) are explicit results in `Effects`. Exceptions that signal bugs never appear in a spec.
- **Strong enough.** For every failure path, state which state changed. A partial write is either ruled out ("no changes are made") or specified exactly.
- **Weak enough.** Don't promise what depends on systems outside your control (network, third-party site, permissions). Write "attempts X; on success …; on failure …".
- **Defaults.** Inputs are not mutated unless `Effects` says so. Empty inputs are allowed unless excluded; `null`/`None` is excluded unless allowed.
- **Underdetermined specs.** If several outputs are acceptable, acceptance criteria and tests assert the property (`arr[i] === val`), not one implementation's choice (`i === 0`). Never test outside the precondition.
- **Coherent.** One requirement covers one task. If its name needs "and", split it.
- **Changing a requirement** (P4 Requirement changes): a weaker precondition and/or a stronger postcondition is safe for existing clients and tests. Any other change (weaker or incomparable spec) must be re-checked against every client and test that relies on it.

## Hard rules

- Never put an unverified behavior claim in a playbook, table, or test expectation. Run it first and record the date.
- A requirement must be decidable by a third person ("did it hold or not?"). "Should be safe/intuitive/clear" is not a requirement; ask for a concrete example.
- Don't promise what the mechanism cannot do (e.g. string-matching rules cannot guarantee "files are never deleted"; that needs OS-level sandboxing).
- Mark course-specific practice vs common industry practice when advising (see the playbook's comparison table).

## opencode permission facts (verified 2026-11-17)

- Config shape: `{"permission": {"bash": {"*": "allow", "rm *": "deny"}}}`. A flat `{"rm *": "deny"}` treats `rm *` as a **tool name**.
- `evaluate` uses `findLast`: the last matching rule in config order wins (not the most specific).
- No user rule matches: `evaluate` returns `ask`, but the app merges defaults `"*": "allow"` (`src/agent/agent.ts`), so the real result is `allow`.
- `"ls *"` matches `ls` and `ls -la`, not `lsof`. `find . -delete` bypasses `rm *`.

## Done when

5–8 requirements, each with evidence IDs, `Requires`/`Effects`, concrete acceptance criteria, status, and layer; every row passes the Spec checks, and every "Current" row is backed by an actual run.

## References

- MIT 6.102 Reading 4, Specifications: https://web.mit.edu/6.102/www/sp26/classes/04-specifications/
- MIT 6.102 Reading 5, Designing Specifications: https://web.mit.edu/6.102/www/sp26/classes/05-designing-specs/
