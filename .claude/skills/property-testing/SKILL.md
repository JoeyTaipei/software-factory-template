---
name: property-testing
description: Turn requirements into fast-check property-based tests and land them through CI - review requirements for feasibility/conflict/checkability, pick a property kind (invariant, model, metamorphic, round-trip), design generators that reach the edge cases, mutation-check each property, triage failures (code vs test vs requirement), and confirm the properties actually run in CI. Use when the user wants property-based tests, fast-check, to test a requirement against many inputs, or to check that tests really catch bugs. Based on CMU 17-313 P4.
---

# Property-based testing (P4)

Human version: [kit/playbooks/property-testing-playbook.md](https://github.com/JoeyTaipei/software-factory-template/blob/main/kit/playbooks/property-testing-playbook.md).
Templates in the Template repo (https://github.com/JoeyTaipei/software-factory-template): `templates/property-test-template.ts`, `templates/traceability-template.md`, `.github/ISSUE_TEMPLATE/requirement-change.yml`.
Previous step: requirements with acceptance criteria (`requirements-elicitation` skill, P3).

Talk to the user in Traditional Chinese, plain language, one everyday analogy per new concept, minimal code in chat. Say explicitly whether a snippet goes into a file (📄), the terminal (💻), or the browser (🌐), and label expected output as output. Files you write (tests, traceability) stay technical.

## Workflow

1. **Pick the target and requirements.** Deterministic feature (same input → same output). Start from the P3 requirements table; if there is none, write 4–6 requirements with concrete acceptance criteria first. Find the implementing function and any defaults the app wraps around it.
2. **Review each requirement** (copy `templates/traceability-template.md` to `traceability/<name>.md`). Mark keep or revise:
   - Infeasible: the mechanism cannot do it (often "never", "100%", "always"). Narrow the promise; keep the user's underlying need via another mechanism.
   - Conflicting: two requirements demand different outputs for the same input. Pick one with a stated reason; turn the other side's need into a follow-up.
   - Uncheckable: no pass/fail ("fast", "intuitive"). Replace with a number or a concrete input → output.
   Record every revision in `## Requirement changes` (original, revised, why, evidence). Run each acceptance example against the real code before writing it as fact, and state the layer (function vs app with defaults).
3. **Install fast-check** in the package that owns the feature: `bun add -d fast-check`, using the bun version in `package.json` `packageManager` (e.g. `bunx bun@1.3.14 add -d fast-check`). Commit only `package.json` and `bun.lock`, in its own commit.
4. **Write one property per requirement** in `<feature>.property.test.ts` next to existing tests, starting from `templates/property-test-template.ts`. Above each test, comment: requirement ID + wording, `Kind:`, and why the generator looks the way it does. Choose the kind:
   - pair of inverse functions (save/load, encode/decode, undo) → Round-trip
   - a dumb, obviously-correct version exists (lookup table, reverse loop, brute force) → Model
   - you know how the output should change when the input changes → Metamorphic
   - otherwise → Invariant
   Use at least two kinds across the file.
   For a stateful object or ADT, write the rep invariant (RI) as an explicit predicate and make the invariant property assert it after every operation in a generated operation sequence: an external `checkRep()`.
5. **Partition first, then generate.** Above the `describe`, write a `// Testing strategy` comment listing the partitions of the input (disjoint, complete, nonempty) and the boundaries (empty, 0, max, off-by-one). Use those partition names as the `fc.statistics` labels, so the distribution check proves each partition is reached.
6. **Design generators in three layers** with `fc.oneof`: hand-picked edge values (from interview notes and from special cases in the code: `if`, `replace`, `endsWith`), structured values (`fc.tuple(...).map(...)`), and fully random (`fc.string()`). Check the distribution with `fc.statistics`; every important class should be ≥ 5 %.
7. **Mutation-check every property.** Break the code on purpose (e.g. `findLast` → `find`), run, confirm at least one property fails, then restore with `git checkout -- <file>`. A property that never fails proves nothing. Note which properties did not fail; they are weak for that kind of bug.
8. **Run and triage.** For each shrunk counterexample, compute the answer from the requirement text by hand, then:
   - code output wrong → code bug, fix the code
   - code right, `expect` wrong → test bug, fix the property
   - both match the text but the requirement is infeasible, conflicting, or environment-dependent → go back to step 2, add a Requirement changes row, update the property
   Add important counterexamples as fixed regression tests.
   If a counterexample is not explained within ~10 minutes, switch to the scientific method: write down hypothesis → prediction → observation, localize along the data flow, and diff a passing input against the failing one (delta debugging). Probes (logs, extra asserts) must have no side effects and must be gone from `git diff` before commit. Fix the cause; never mask the failure with `try`/`catch`.
9. **Before pushing,** in the package directory: `bun typecheck` and `bun test <file>`. `bun test` does not type-check.
10. **Land through CI.** PR with `Closes #N` and a `## Testing` section if the repo enforces it. Open the test job log and search for `.property.test`; every property name must appear. For each red check, compare with the latest run of the same workflow on `main`: red on `main` too = pre-existing; green on `main` = caused by this change.
11. Fill the Test column of the traceability table with `<file>` › `<test name>`.

## Hard rules

- Never state a behavior as fact (in chat, tables, or `expect`) without running it against the real code first.
- Never weaken a requirement silently; every revision keeps or explicitly re-homes the user's underlying need.
- Do not copy the course's examples into the user's project; derive properties from their own feature.
- Use the repo's pinned bun version for install/add/update; a different version can fail applying `patches/`.
- Never `git add .` in a repo with stray folders; add files by path.
- Generators may be glass-box (use implementation knowledge to pick inputs), but assertions must be black-box: check only behavior the requirement/spec promises, never incidental implementation behavior.
- Create state the property needs (caches, maps) inside the `fc.property` callback, not outside, or runs share state.
- In Template-based projects, put property tests under `src/`: `bunfig.toml` sets `[test] root = "./src"`, and test files elsewhere are silently skipped.

## When it is worth it

Write properties only where all three hold: error is costly, the rule is precise, the input combinations are many (permissions and tenant isolation, money/rounding, parsers and serialization, order-state machines). Use example tests elsewhere (UI, CRUD, third-party integration). For LLM agents, never test model output with properties; test the deterministic guardrail between the model and the real system (e.g. booked amount ≤ PO limit, a cancelled order never becomes confirmed).

## Verified facts

opencode permission rules (`packages/opencode/src/permission/index.ts`, `packages/core/src/util/wildcard.ts` (`evaluate` imports the core copy; `packages/opencode/src/util/wildcard.ts` is a separate copy used by `session/llm.ts`, so mutating it does not affect `evaluate`), checked 2026-11-17):
- Config is nested: `{"bash": {"*": "allow", "rm *": "deny"}}`. Flat `{"ls *": "deny"}` makes `ls *` a tool name.
- `evaluate` uses `findLast`: config order wins, not specificity. With no matching rule it returns `ask`, but the app merges a built-in `"*": "allow"` (`src/agent/agent.ts`) first, so at app level unmatched commands are `allow`.
- `"ls *"` matches `ls` and `ls -la`, not `lsof`. `find . -delete` is not blocked by `rm *`. Matching is case-insensitive only on `win32`.
- Typing: write `action: "deny" as const` in rule literals; use `rules.some((r) => r === result)` instead of `rules.includes(result)` when the result type is wider than the generated rule type.
- Local bun 1.4.4 fails `bun add` in opencode (photon-node patch); `bunx bun@1.3.14 add -d fast-check` works.
- fast-check counterexamples observed: JS `xs.sort()` on numbers → `[1000000000, 2]`; JSON round-trip of a `Date` fails at `new Date("1970-01-01")`; `fc.date()` over 2000–2030 produced 0 % Feb 29 in 1000 samples.

## Done when

At least 4 requirements reviewed and recorded, at least 4 properties using at least 2 kinds, each mutation-checked, every failure triaged with a fix or a requirement change, `bun typecheck` and `bun test` clean locally, and the CI log shows every property running.

## References

- MIT 6.102 Sp26 Reading 2, Testing (partitions, boundaries, black/glass box, property-based testing): https://web.mit.edu/6.102/www/sp26/classes/02-testing/
- MIT 6.102 Sp26 Reading 7, Abstraction Functions & Rep Invariants (RI, `checkRep`): https://web.mit.edu/6.102/www/sp26/classes/07-abstraction-functions-rep-invariants/
- MIT 6.102 Sp26 Reading 13, Debugging (reproduce, minimize, scientific method, delta debugging): https://web.mit.edu/6.102/www/sp26/classes/13-debugging/
