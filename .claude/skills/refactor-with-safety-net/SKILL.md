---
name: refactor-with-safety-net
description: "Refactor one complex function without changing its behavior: pick a Qlty smell, prove current behavior is covered by tests (coverage, not just a test file), refactor in small steps, verify with tests, typecheck and a Qlty before/after diff, then commit tests and refactor separately. Use when the user wants to refactor, reduce complexity or returns, clean up a function, fix a Qlty smell, or redo the CMU 17-313 P1B starter task."
---

# Refactor with a safety net (P1B)

Human version (Traditional Chinese, full explanations): [kit/playbooks/refactoring-playbook.md](https://github.com/JoeyTaipei/software-factory-template/blob/main/kit/playbooks/refactoring-playbook.md). Step-by-step course guide: [kit/course/P1B-step-by-step-guide.md](https://github.com/JoeyTaipei/software-factory-template/blob/main/kit/course/P1B-step-by-step-guide.md).

## How to talk to the user

- Speak Traditional Chinese in plain language. Introduce each new concept with one everyday analogy, then a short paragraph. Keep code in chat to the few lines that matter. Commands, file names, and code stay in English.
- Go one step at a time. Give the command, explain what each part does, and wait for the user's output before moving on.
- If the user is learning, guide them and let them type commands and commits. If they say "just tell me the answer" / "finish it for me", do the work, then explain what you did and why.
- Tell the user when VS Code genuinely helps (reading a function, the diff view in Source Control, writing tests). Otherwise the terminal is enough.

## Workflow

Commands below were verified on 2026-11-17 in `~/projects/opencode` (WSL, qlty 0.668.0, bun 1.4.4) unless a different date is given.

1. **Find candidates.**
   - `qlty smells --all --no-snippets > ~/qlty-all.txt` takes about 30 s. Progress lines go to stderr, so the file holds only results. Test files are excluded by default (`--include-tests` adds them).
   - Qlty's output groups smells under a file-path header line, so grepping for `path:line` finds nothing. Flatten it first:
     `awk '/^[^ ]/ {file=$0; next} /^ *[0-9]+ / {print file ":" $0}' ~/qlty-all.txt > ~/qlty-flat.txt`
     Each line becomes `packages/x/file.ts: 269  Function with high complexity (count = 29): name`.
   - `--all` also scans `.claude/worktrees/*` copies. In opencode these made up about 2/3 of all lines. Keep only real source: `grep '^packages/' ~/qlty-flat.txt`.
   - Shortlist pure, input-to-output functions with complexity 18–40:
     `grep "high complexity" ~/qlty-flat.txt | grep '^packages/' | grep -E ": (parse|normalize|unwrap|coerce|build|is|to|from)[A-Za-z]*$" | awk -F'count = ' '{split($2,a,")"); if (a[1]>=18 && a[1]<=40) print}'`
   - Have the user read each candidate for about 30 s. If they can't explain it in two sentences, drop it. Avoid code full of `any`, `Math.random()` or `Date.now()` on a first attempt.
   - Course only: search the course repo's issues (all states) for the file and smell. The same file with a different smell is allowed.
2. **Save "before" evidence** before touching code:
   `qlty smells --quiet --no-snippets --no-duplication <file> > ~/qlty-before.txt`
   `--quiet` drops progress lines. `--no-duplication` keeps the diff stable, because duplication results pair with whatever copies exist, including `.claude/worktrees`. Drop it only if the target smell *is* duplication.
3. **Build the safety net.**
   - Find tests and read each test file's `import`. A matching file name is not enough: in opencode, `packages/opencode/test/patch/patch.test.ts` tests `packages/opencode/src/patch`, not `packages/core/src/patch.ts`.
   - Run coverage from the package dir, never the repo root: `bun test --coverage <test file>`. If the package's `test` script uses extra flags (`packages/app` uses `--conditions=solid --preload ./happydom.ts`), copy them. In `packages/app`, both forms gave the same result.
   - Treat "Uncovered Line #s" as the to-do list. Every line of the target function must be covered. A passing test file proves nothing on its own: in P1B, 5 tests passed with 0 lines of `unwrapErrorMessage` covered.
   - If the target isn't exported, test it through the exported function that calls it. Don't add `export` just for tests. Trace which input reaches the call site. In P1B, the error had to be on the **last** assistant message and not an abort.
   - Use one `test.each([[label, input, expected], ...])` table, with one row per branch.
   - Add rows for values that JS/TS does not check at runtime: missing key, `undefined`, `""`, `[]`, `NaN`. These flow through silently instead of throwing. Check the package's tsconfig: without `noUncheckedIndexedAccess`, `record[key]` is typed as present (verified: `packages/app` has it off, `packages/core` has it on). [R1]
   - Assert what the code does **now**, even when it looks wrong. P1B example: a non-JSON message keeps its `Error: ` prefix, because the original returns `message`, not the trimmed `text`. Write it down and fix it later in a separate commit.
   - **Prove the net with 1-2 hand-written mutants per function** you will move or rewrite (from PO Agent, 18 Nov 2026). Coverage shows a line ran, not that a test would notice it changing. In a scratch copy outside the repo, change one thing a real bug would (drop a condition, swap `<` for `<=`, return the wrong field), run the covering tests, and put the original back. Each survivor gets a new test row before you go on. Report killed/survived per mutant in the PR's Testing section. Never leave a mutant in the working tree. A mutant that changes nothing observable is equivalent: record it with one line why and move on. Full Stryker runs are the `/mutation-testing` skill, not this step.
   - Commit the tests before refactoring, so they are proven green on the old code.
4. **Refactor in small steps.** Re-run the tests after each step. On red, undo that step.
   - Extract each job into a named helper, so the main function reads like one sentence.
   - Many returns: put the candidates in priority order in an array and call `.find(Boolean)`. It returns the first truthy value, and `undefined` if there is none.
   - Deep nesting: use early `return` / `continue`.
   - Before swapping `||` for `??`, check how `""`, `0` and `false` behave. Verified: `"" || "x"` is `"x"`, but `"" ?? "x"` is `""`. The original `if (msg) return msg` skips `""`, so `??` would change behavior.
   - A long `a || b || c || d || e` chain triggers a new Qlty smell, "Complex binary expression" (verified). The array plus `.find(Boolean)` avoids it.
   - Follow the repo's `AGENTS.md` / `CLAUDE.md` style: `const`, no `else`, and no single-use helpers unless they name a real concept.
   - Signature changes: edit the definition, then run `bun typecheck` and fix each reported call site, rather than searching for call sites by hand (verified: a missing argument gives TS2554). [R1, R3]
   - If a reassigned `let` holds several meanings over time (P1B: `let json`), replace it with a helper that returns early. Never reassign a parameter. [R3]
   - Extracted helpers must not mutate their arguments or return internal mutable state. Type their params as `Readonly<...>` / `ReadonlyArray<...>`, so mutation becomes a compile error (verified: TS2542, TS2339). [R7]
   - Delete a "redundant" special case only if the test table shows identical output without it. If the output differs, the special case is behavior: keep it and log a follow-up. [R3]
   - If the target is a class or a stateful module, first write its rep invariant as a comment next to the fields and assert it in tests. Skip this for pure functions. [R7]
5. **Verify.**
   - `bun test --coverage <test file>`: everything green, and the function fully covered.
   - `bun typecheck` from the package dir (`packages/app` runs `tsgo -b`; verified 2026-11-16).
   - `qlty smells --quiet --no-snippets --no-duplication <file> > ~/qlty-after.txt` and `diff ~/qlty-before.txt ~/qlty-after.txt`. The target smell must shrink or disappear, and no new smell may appear.
   - `bun lint` from the repo root (verified 2026-11-16). opencode already had 2 errors in unrelated files, so judge only the files you changed.
   - Self-review the diff for what Qlty does not measure: magic numbers, vague or abbreviated names (`tmp`, `data`, `msg`), one variable with several purposes, printing instead of returning, and comments that restate the code. Report findings outside the refactor's scope instead of fixing them. [R3]
6. **Commit and push.**
   - `git checkout -b <≤3-words-with-hyphens>`, then add files **by name**. Commit `test(scope): cover ...` first, then one `refactor(scope): ...` commit per green step. Every commit must pass the tests. [R3]
   - On a machine's first commit, git fails with "Author identity unknown". Have the user run `git config --global user.name "..."` and `git config --global user.email "..."` (suggest their GitHub noreply address). Then rerun only `git commit`.
   - Push to the user's own fork: `git push -u origin <branch>`. This WSL setup has no credential helper, so push from the VS Code terminal, which handles GitHub login. Tell the user not to click "Compare & pull request", "Contribute" or "Sync fork → Discard" on a fork of a course repo.

## Worked example (P1B, opencode)

`packages/app/src/pages/session/timeline/rows.ts:269` `unwrapErrorMessage`, complexity 29 with 12 returns, refactored into `unwrapErrorMessage` → `findJson` → `readJson` → `parseJson`, plus `describeError` and `asString`.

- **Before:** 5 tests; `rows.ts` 53.01% lines covered; `unwrapErrorMessage` 0% covered.
- **After:** 18 tests passing on both the old and new code (re-verified 2026-11-17); the function is 100% covered; both smells gone; file total complexity 96 → 76; no new smells.
- **Commits** on branch `refactor-unwrap-error`: `d2a5c80` (tests), `1b8819e` (refactor).

## Where the user got stuck (anticipate these)

- Grepping for `path:line` returned nothing, because the Qlty output groups smells under file headers. Use the awk flatten from step 1.
- They typed `grep ... > less` instead of `| less`. That created an empty file named `less`, and the screen showed nothing. Explain that `|` hands the output to a program, while `>` saves it into a file.
- After clearing the terminal, they thought they had to redo the scan. Clearing the screen does not delete files: re-read `~/qlty-*.txt`.
- They confused the source file's own imports with the test's imports.
- An untracked `node_modules.incomplete-backup/` sits in the repo root, so never use `git add .`.
- `gh` is not installed. Give web UI steps instead.

## Hard rules

- A refactor never changes behavior. If an existing assertion must change, stop and tell the user.
- Never change tests and implementation in the same step.
- Never `git add .`. Never run tests from the repo root.
- Never open issues or PRs on an upstream course repo unless the user explicitly asks.
- Don't claim a command works unless you ran it in this environment. Otherwise label it unverified.

## Done when

The target function is fully covered, all tests are green on both the old and new code, typecheck is clean, the Qlty diff shows the target smell reduced or gone with no new smells, the self-review found nothing new in scope, and a tests commit is followed by one or more refactor commits (each green) on a short branch, pushed to the user's own fork if they asked.

## References

- [R1] MIT 6.102 Reading 1, Static Checking: https://web.mit.edu/6.102/www/sp26/classes/01-static-checking/
- [R3] MIT 6.102 Reading 3, Code Review (incl. "Refactoring"): https://web.mit.edu/6.102/www/sp26/classes/03-code-review/
- [R7] MIT 6.102 Reading 7, Abstraction Functions & Rep Invariants: https://web.mit.edu/6.102/www/sp26/classes/07-abstraction-functions-rep-invariants/
