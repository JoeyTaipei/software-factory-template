---
name: quick-check
description: Fast inner-loop check while coding - repo data, lint and typecheck, then only the tests that cover the changed files, in seconds. Not the gate - the full `bun run check` (and CI) still runs before every PR. Use while building a task, or when the user says "quick check" or "/quick-check".
argument-hint: (optional) extra test paths to include
---

# Quick check

Run every step yourself, in the current worktree. Read-only except for running the tools: never fix, format or commit here.

## 1. Changed files

```bash
git diff --name-only main...HEAD
git status --porcelain
```

Changed = the union of both (for `status`, the path after the two status letters; for a rename, the new path), plus `$ARGUMENTS`. Drop deleted files. Keep code files: `.ts`, `.tsx`, `.mjs`, `.js` (hooks and `scripts/repo-data.mjs` are plain JavaScript on purpose, so node can run them fast).

No changed code file: say so in one line and stop.

## 2. Which tests

- A changed `*.test.ts` runs itself.
- A changed `src/<path>/<name>.ts` runs `src/<path>/<name>.test.ts` if it exists, plus every test file that imports it:
  ```bash
  git grep -lE "from ['\"].*\b<name>['\"]" -- '*.test.ts'
  ```
- A changed `scripts/<name>.ts` or `scripts/<name>.mjs` runs `scripts/<name>.test.ts` if it exists, plus every test file that names it (a `.mjs` file is often spawned by path, not imported):
  ```bash
  git grep -lE "\b<name>(\.m?[jt]s)?['\"]" -- '*.test.ts'
  ```
- A changed `.claude/hooks/<name>.ts` or `.claude/hooks/<name>.mjs` runs `.claude/hooks/<name>.test.ts` if it exists, plus every test file that names it (same `git grep` as above).
- A changed shared helper or fixture (imported by many tests): the tests in its folder.
- `e2e/*.spec.ts` files are Playwright tests: never pass them to `bun test`; say "run `bun run test:e2e`" instead. If nothing else mapped, that line is the whole answer: skip step 3.
- Nothing mapped: say so, and suggest the full check.

## 3. Run

```bash
bun run check --quick <test paths>
```

It runs repo data, lint and typecheck on the whole repo, then `bun test` on only those paths, and ends with `check: all passed` or `check: failed at <step>`. It keeps the full check's settings for the tests it runs (`bunfig.toml`, the same `bun test`), and leaves out only the version check, the other tests and the build; those run in `bun run check`.

## 4. Report

Two or three lines: test files run, pass/fail (the first failure's test name and one line of why), seconds taken. End with: "quick-check is not the gate: run `bun run check` before opening a PR."
