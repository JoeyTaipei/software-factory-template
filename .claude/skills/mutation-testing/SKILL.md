---
name: mutation-testing
description: Check whether property-based tests actually catch bugs - hand-write mutants that target requirements with predictions, run Stryker scoped to the property tests, compare both, strengthen properties to kill survivors, argue equivalent mutants, and stress-test an AI-written property. Use when the user wants mutation testing, Stryker, to measure test strength, to find holes in tests, or to review agent-written tests. Based on CMU 17-313 P5.
---

# Mutation testing (P5)

Human version: [kit/playbooks/mutation-testing-playbook.md](https://github.com/JoeyTaipei/software-factory-template/blob/main/kit/playbooks/mutation-testing-playbook.md) in the Template repo.
Templates in the Template repo (https://github.com/JoeyTaipei/software-factory-template): `stryker.config.json`, `.github/workflows/mutation.yml`, `templates/traceability-template.md` (Hand-written mutants, Stryker comparison, Agent failure case sections; Mutants it kills column).
Previous step: property-based tests with a traceability table (`property-testing` skill, P4).

Talk to the user in Traditional Chinese, plain language, one everyday analogy per new concept, minimal code in chat. Keep technical terms in English (mutant, killed, survived, mutation score). Say explicitly whether a snippet goes into a file (📄), the terminal (💻), or the browser (🌐), and label expected output as output. Do mechanical work yourself (config files, `.gitignore`, installs, traceability boilerplate); leave predicting, running, and reading results to the user. Files you write stay technical.

## Workflow

1. **Prerequisite.** `node --version` must print v22+. Stryker crashes under the Bun runtime; if `node` is missing in WSL, ask the user to run `sudo apt install -y nodejs`.
2. **Read before mutating.** Open the function under test and list each thing it does. For each property, answer: what inputs does the generator never produce? which fields does `expect` not check? Confirm which file the function actually imports (monorepos can have copies).
3. **Hand-write 3–5 mutants.** Each targets one requirement ID and would plausibly pass code review (off-by-one, missing field, swallowed error, loop stops early, only one source of a merge). Draw from the 6.102 bug catalog: boundary off-by-one (`<`/`<=`, first/last element, empty collection), ordering (`find`/`findLast`, argument or iteration order), code clone (fix applied to one copy only), aliasing / mutating while iterating; for async code, a state claim moved after an `await`, a re-check after `await` removed, or an atomic section split by an `await`. Write the prediction in `## Hand-written mutants` before running. Save: edit → `git diff -- <file> > mutants/<name>/H<n>.patch` → `git checkout -- <file>`. Replay: `git apply`, run the property file, `git apply -R`. Record the actual result.
4. **Install Stryker in the package that owns the feature**, never the repo root, with the pinned bun: `cd <package> && bunx bun@<packageManager version> add -d @stryker-mutator/core`.
5. **Fix the fast-check seed** after the imports: `fc.configureGlobal({ seed: 42 })`.
6. **Config** `stryker.<name>.config.json` in the package: `testRunner: "command"`, `commandRunner.command` runs only the property test file, `mutate` lists only the lines the requirements cover (`file.ts:start-end`), `coverageAnalysis: "off"`. Add `reports` and `.stryker-tmp` to the package `.gitignore`. Run `bunx stryker run <config>`, then `git status`.
7. **Compare** in `## Stryker comparison`: seed, score, which hand-written mutants Stryker never generated and why, which Stryker survivors are surprising, what each finds that the other misses.
8. **Strengthen.** For each survivor decide: generator never reaches it → widen the generator; generator reaches it but `expect` does not check it → strengthen the assertion or compare against a model; behavior no requirement covers → add a requirement. Change properties only, not example tests. Replay the patch to prove it is killed. For equivalent mutants write 2–3 sentences and report the score raw and with equivalents excluded.
   - Name the missing subdomain: write the partition the survivor needs (black-box from the spec; glass-box from implementation branch points, e.g. ruleset count 0 / 1 / ≥2), add it as a generator layer, and list it in a `Testing strategy` comment above the property.
   - Keep the suite correct: a strengthened property must still accept every legal implementation. If a kill requires asserting behavior the spec does not promise, classify the mutant as equivalent or change the spec first.
   - Count a kill only after observing the transition: patch applied → fail, patch reverted → pass.
9. **Async or shared state.** A sequential test cannot kill a race mutant. Use `fc.asyncProperty(fc.scheduler(), ...)`, wrap every awaited dependency in `s.schedule(...)`, `await s.waitAll()`, and assert the safety invariant (e.g. a PO is booked at most once). Mutate by moving the state claim after the `await`. Treat a race that disappears when you add logging as masked, not fixed.
10. **Debug failures before fixing.** When a property or agent test fails: check the plug (is the test correct? is the running code the file you edited?); use the shrunk counterexample and a passing neighbor input as a delta-debugging pair; use `git bisect` when a property starts failing across commits; record hypothesis / prediction / observation in the traceability file.
11. **Agent failure case.** Ask a fresh AI chat (no access to existing tests) to write a property for one requirement from its wording and the function signature. Run it on the original code first, then against every patch. Record prompt, response excerpt, the surviving mutant, the weakness (weak oracle / restates implementation / generator never reaches the bug), and the strengthened version with evidence.
12. **Before pushing.** `bun test <property files>` and `bun typecheck` in the package; `git status` shows no Stryker side effects; add files by path.

## Hard rules

- Never claim a mutant's result without applying it and running the tests; restore with `git apply -R` or `git checkout -- <file>` and verify `git status`.
- Never run Stryker with `"inPlace": true` from a monorepo root: on restore it flipped 30 file modes (100755 → 100644) and replaced 2 symlinks with files. Sandbox mode from the root also fails (copies `.claude/worktrees`, `EISDIR`). Run from the package.
- A 100 % Stryker score is not evidence of a hole-free suite; hand-written semantic mutants can still survive.
- Do not kill survivors with example-based tests.
- Do not show the user an answer key before they predict.
- Never `git add .`; never commit or push without the user asking.

## Verified facts

opencode permission rules (checked 2026-11-17, Node 22.22.1, Stryker 10.1.1, seed 42):
- `evaluate` (`packages/opencode/src/permission/index.ts:28-38`) imports `Wildcard` from `packages/core/src/util/wildcard.ts`; `packages/opencode/src/util/wildcard.ts` is a separate copy used by `session/llm.ts`. Mutating the copy gives false survivors.
- The app calls `evaluate(request.permission, pattern, ruleset, approved)` (line 73), i.e. config plus session "always allow" approvals.
- Mutant `rulesets.flat()` → `(rulesets[0] ?? [])` survived all four P4 properties because every property passed exactly one ruleset. Widening R1 to `fc.array(fc.array(rule), { maxLength: 3 })` with `...rulesets` killed it; counterexample `[[{bash,"*",allow}],[{bash,"git *",ask}]]`, `"git push"`.
- Stryker on `src/permission/index.ts:28-38`: 9 mutants, 9 killed, ~5 s. It never generates the `rulesets[0]` mutant.
- `wildcard.ts` (in-place run, not repeatable safely): 24 mutants, 16 killed, 8 survived (`"/"` → `""` in backslash normalization, `"\\$&"` → `""`, `"."` → `""` for `?`, four variants of the `win32` flag).
- `bunx -p @stryker-mutator/core stryker` without a local install fails with `Cannot find package 'typescript'`; install it as a devDependency.
- An AI-written R1 property expected the last generated rule even when it did not match (fails on correct code). Its minimal fix used the fixed command `"rm -rf /"` and let `"( .*)?"` → `"(.*)?"` survive.
- `bun typecheck` can be SIGKILLed in WSL under memory pressure; `tsgo --noEmit --singleThreaded` succeeds. SIGKILL without `error TS` is not a type error.
- `fc.scheduler()` race check (2–4 concurrent `bookPO` calls, seed 42): with the status claim moved after the `await`, the sequential test passes (mutant survives) and the scheduler property fails (killed).
- Template `src/server.ts`: full-file mutate → 53.33 % (break threshold 60 fails the run); scoping to `src/server.ts:1-6` → 88.89 %. The `"Not Found"` body survives because the test checks only the status.

## Done when

- Each hand-written mutant has a target requirement, a prediction written before running, a patch, and an actual result.
- Stryker ran scoped to the property file and covered code, with the seed recorded, and the comparison answers all three questions.
- Every survivor is killed by a strengthened property (patch replayed as evidence) or argued equivalent.
- One agent-written property is documented with its failure, the surviving mutant, and a strengthened version that kills it.
- `bun test` and `bun typecheck` pass and `git status` contains only intended changes.

## References

- MIT 6.102 Reading 2, Testing: https://web.mit.edu/6.102/www/sp26/classes/02-testing/
- MIT 6.102 Reading 13, (Avoiding) Debugging: https://web.mit.edu/6.102/www/sp26/classes/13-debugging/
- MIT 6.102 Reading 14, Concurrency: https://web.mit.edu/6.102/www/sp26/classes/14-concurrency/
- MIT 6.102 Reading 16, Mutual Exclusion: https://web.mit.edu/6.102/www/sp26/classes/16-mutual-exclusion/
