---
name: project-setup
description: Set up or audit a repo's day-1 engineering baseline - reproducible dev container, pinned Bun and dependencies, lint/typecheck/test/build scripts, hardened CI with a version-drift check, and proof that each automation really fires. Use when the user starts a new project from the Template, asks to set up CI, a dev container, a lockfile or bunfig, or wants to check whether existing automation actually works. Based on CMU 17-313 P1A.
---

# Project setup (P1A)

Human version: [kit/playbooks/production-playbook.md](https://github.com/JoeyTaipei/software-factory-template/blob/main/kit/playbooks/production-playbook.md) in the Template repo (rationale, analogies, opencode evidence).

## How to talk to the user

- Speak Traditional Chinese, plain language, short paragraphs. Keep commands, file names, and code in English.
- Introduce each new concept with one everyday analogy before any code (e.g. dev container = a standardized rented kitchen; lockfile = an exact shopping list; CI = an inspector who checks every change).
- Show only the code lines the user needs, with a one-line comment each. Define shell terms the first time they appear.
- Do one step at a time. After each step, say what changed and how it was verified.

## Template files and their job

All in the Template repo (https://github.com/JoeyTaipei/software-factory-template):

| File | Job |
|---|---|
| `.devcontainer/Dockerfile` | Pinned toolchain: `oven/bun:1.3.14`, git, lcov, Playwright Chromium in `/ms-playwright`, Qlty |
| `.devcontainer/devcontainer.json` | Builds the Dockerfile, runs `bun install --frozen-lockfile` after create, forwards port 3000 |
| `package.json` | `packageManager: bun@1.3.14`, scripts `dev build start lint format typecheck test test:e2e check check:versions prepare` (`lint` is `oxlint --type-aware` then `prettier --check` on `src scripts e2e playwright.config.ts`; `test` runs `bun test ./src ./scripts ./.claude/hooks`), exact devDependency versions (`oxlint-tsgolint` runs the type-aware rules) |
| `.oxlintrc.json` | Lint rules beyond oxlint's defaults: no floating or misused promises, exhaustive switches, no `any`; exceptions carry a reason and an expiry. Why each rule: `.claude/skills/typescript-best-practices/SKILL.md` |
| `bunfig.toml` | `[install] exact = true`, `minimumReleaseAge = 259200`; `[test] root = "./src"` (bare `bun test` sees only `src/`; use `bun run test`) |
| `tsconfig.json` | `strict`, `noEmit`, `moduleDetection: force`, includes `src`, `scripts`, `.claude/hooks`, `e2e` and `playwright.config.ts` |
| `playwright.config.ts`, `e2e/` | e2e smoke over a real port (webServer starts the server; request fixture, no browser), `retries: 0`; CI runs `bun run test:e2e` |
| `.husky/pre-commit`, `scripts/repo-data.mjs` | Pre-commit repo-data rule run with node (~0.2 s); `bun run check` uses the same rule |
| `.github/workflows/protected-paths.yml`, `scripts/protected-paths.ts` | Required check: fails when a PR changes a `risk-paths.json` protected path, so only the owner merges it; runs main's copy (`pull_request_target`) |
| `scripts/check-versions.ts` | Fails if Bun or Playwright versions differ between `package.json` and the Dockerfile |
| `.github/workflows/ci.yml` | check:versions, frozen install, `bun audit --audit-level=high`, `bun run check`, `bun run test:e2e`, gitleaks; checkout with `persist-credentials: false` |
| `scripts/check.ts` | `bun run check` (= CI): versions, repo data (no `.env`, `logs/`, `private/`, `secrets/`, `*.har`), lint, typecheck, test, build; `--quick <test paths>` |
| `scripts/risk.ts`, `scripts/risk-paths.json` | PR risk from changed files; the path table (high, medium, protected) is per-project config |
| `scripts/metrics.ts` | Weekly factory metrics from merged PRs (cycle time, human touches per PR; `--agent=<login>` skips the agent account); needs `gh` |
| `scripts/whoami.ts` | Fails when an agent session's `gh` has Admin or Maintain on the repo (agents act as their own Write account: playbook section 4, Agent identity) |
| `scripts/review-digest.ts` | Review findings of merged PRs grouped by area and repeated wording, with candidates for a check (seen in 2+ PRs) and friction-log Proposed rows; needs `gh` |
| `templates/AGENTS.md`, `templates/CLAUDE.md`, `docs/decisions.md` | Shared agent rules (AGENTS.md) and the Claude Code file that imports them, to copy and fill; the decision log stub |
| `.claude/settings.json`, `.claude/hooks/` | allow/ask/deny (dangerous commands in deny), `guard-bash.mjs` and `protect-paths.mjs` hooks (node first, else bun; fail closed) |
| `.claude/skills/verify-pr`, `quick-check`, `.claude/agents/pr-reviewer.md` | Verify and merge a PR; fast inner-loop check; second-model review for high risk |
| `src/server.ts`, `src/server.test.ts` | Minimal `/health` server and 2 tests so CI has something real to run |
| `.gitignore`, `.env.example` | Ignore `node_modules dist coverage .env`; document env vars with fake values |
| `.worktreeinclude`, `scripts/worktreeinclude.test.ts` | Claude Code copies the main checkout's git-ignored `.env.local` into each new worktree; the test keeps the list to ignored files (playbook section 4, Local env files in worktrees) |
| `scripts/paid-gate.ts`, `scripts/paid-gate.test.ts` | No paid API call until the owner says yes to the printed estimate (`<NAME>_CONFIRM_USD`) under a cap (`<NAME>_MAX_USD`); `templates/AGENTS.md` Must never 7, playbook section 12 |

## Workflow

1. **Audit before changing anything.** In the target repo, list what exists: `CLAUDE.md`/`AGENTS.md`, `package.json` scripts and `packageManager`, `bun.lock`, `bunfig.toml`, `.devcontainer/`, `.github/workflows/`, `.gitignore`, `.husky/`. Report a table: item | present? | actually works? | evidence. "Present" is not "works"; see Known traps.
   - Classify each failure mode by checking level: static (`strict`, `noUncheckedIndexedAccess`, typecheck gated in CI), dynamic (runtime validation at boundaries, `assert`), or none (code that silently yields `undefined`/`NaN`/`Infinity` or swallows errors). Record "none" areas as risks.
   - For each core domain type (e.g. `PurchaseOrder`, `Booking`), list its mutators and flag rep exposure: exported mutable state, or getters that return internal arrays/maps instead of copies.
2. **Copy Template files into the project** (project must live under `/home/...` on WSL, not `/mnt/c`). Copy each file by name with `install -m 644 SRC DEST` (create dirs with `install -d DIR` or `mkdir -p`).
   - A brand-new project on Windows follows `START-NEW-PROJECT.html` in the Template instead (a `git archive` copy, then remove the teaching files); there `/mnt/c` modes don't apply.
3. **Pin the toolchain.** The Bun version must be identical in `package.json` `packageManager` and the Dockerfile `FROM oven/bun:<version>`; the Playwright version must be identical in `devDependencies["@playwright/test"]` and the Dockerfile `playwright@<version>`. Run `bun run check:versions`.
4. **Generate the lockfile with the pinned Bun**, inside the dev container or with `bunx bun@<pinned version> install`. Commit `bun.lock`.
5. **Adapt scripts and CI to the project.** Every `run:` step in `ci.yml` must call a script that exists in `package.json`. Copy `templates/AGENTS.md` and `templates/CLAUDE.md` to the project root and fill every `<...>` (AGENTS.md: Now, Commands, Must never with what enforces each rule, Done means, How we work, Read before you start; CLAUDE.md imports it with `@AGENTS.md` and holds only Claude Code specifics); don't write either from scratch. Copy `docs/decisions.md` too, and edit `scripts/risk-paths.json` so its high and protected paths name this project's sensitive folders (auth, payments, migrations, and anything that writes to an outside system).
5b. **Write the quality floor down: `CONSTRAINTS.md`.** Ask the owner to type `/agent-skills:constraints` (or follow the `agent-skills:constraint-driven-development` skill): it interviews for the dimensions that matter, fills in default thresholds, and from then on watches each diff for a lowered bar (new `@ts-ignore`/`oxlint-disable`, skipped or deleted tests, removed assertions, thresholds edited down). It adds to, never replaces, the Template's own floor: CLAUDE.md Must never #5, `/verify-pr` (tests only in `test:` commits, protected files) and the lint config. Where the two disagree, the stricter rule wins.
6. **Run the CI sequence locally with the pinned Bun**, in this order, and report each result: `bun run check:versions`, `bun install --frozen-lockfile`, `bun run lint`, `bun run typecheck`, `bun test`, `bun run build`.
   - If a step fails, check the plug before debugging code: `bun --version` vs `packageManager`, `Cannot find package` errors, stale `dist/`. Reinstall with the pinned Bun and rerun; only a failure that survives this is a code bug.
7. **Prove each automation fires.** For lint, plant a dropped promise (`async function save() {}` then a bare `save()` call) in a scratch file under `src/`: `bun run lint` must fail with `no-floating-promises`; delete the file and it passes. For every other check you added, show one red run for the right reason and one green run (e.g. change a Dockerfile version to see check:versions fail, then revert). On GitHub, the user adds a ruleset on `main` requiring the `check` and `protected-paths` jobs, with only Repository admin (the owner) in the bypass list, never the agent's own account (web UI; you cannot do it from here; private repos need GitHub Pro or Team; agent account setup: `agent-workflow-playbook.md` section 4, Agent identity).

8. **Optional: module boundaries** (once `src/` has more than a few modules that should only be used through their entry files). Copy `dependency-cruiser.config.cjs` from this skill's folder to the project root as `.dependency-cruiser.cjs` (keep its header and copy `LICENSE-pocock` next to it), set `PACKAGES_ROOT`, `bun add -d dependency-cruiser`, add a `lint:boundaries` script (`depcruise src`) and a step for it in `scripts/check.ts`. Each package under the root exposes only its root files; anything in a subfolder (`lib/`, `tests/`) is private. Prove it bites: pass on a clean example package, fail with `tests-through-entrypoints` after adding `import { impl } from "../lib/impl"` to its test, pass again after reverting. (Matt Pocock setup-ts-deep-modules; vocabulary in `/codebase-design`.)

## Hard rules

- Run installs and tests with the pinned Bun version. If the machine's `bun --version` differs, use `bunx bun@<pinned version> ...`. A mismatched Bun (e.g. 1.4.4 against a 1.3.14 project) can fail on `patchedDependencies`.
- When experimenting in a temp copy, guard the directory change (`cd DIR || exit 1`, or `set -e` and check `$PWD`). A failed `cd` makes later commands run in, and modify, the real repo.
- Copy from `/mnt/c` with `install -m 644`, never plain `cp`: `/mnt/c` files are mode 777, so `cp` makes git record them as `100755`.
- Never `git add .`; add files by name. Never commit `.env`.
- Do not copy `ci.yml` unchanged into a project whose scripts differ.
- Do not invent evidence. Cite only files and command output you actually read or ran; label anything else as unverified.
- Commit, push, or change GitHub settings only when the user asks.
- Validate data at runtime wherever it crosses a system boundary (env vars, HTTP bodies, scraped pages, LLM output). TypeScript types are erased at compile time and give no runtime protection.
- Use `node:assert` only for internal invariants, never for external conditions (network, files, user input), and never put side effects inside `assert(...)`.
- Do not mask symptoms: no empty `catch {}` or `.catch(() => {})` unless a comment states why the failure is expected.
- Lint runs with `--type-aware`. Without it oxlint skips the promise and exhaustiveness rules silently and still exits 0.

## Known traps (each verified in the opencode repo)

| Trap | How to check | Evidence found in opencode |
|---|---|---|
| Tests exist but CI never runs them | Find the test file's name in the CI log; check the CI test task list | `turbo.json` declares `#test` for 5 packages only; `packages/desktop/package.json` has no `test` script |
| Tool config is gitignored | `git check-ignore -v <config file>` | `git check-ignore -v .qlty/qlty.toml` → `.gitignore:7:.qlty` |
| Git hook manager installed but no hooks | `ls -A .husky`; make one commit and confirm the hook ran | `.husky/` holds only `_/`; the stub `.husky/_/h` exits 0 when `.husky/<hook>` is missing |
| Setting silently ignored | Set an extreme value and observe | `[test] timeout = 20` in `bunfig.toml` did not stop a 300 ms test on Bun 1.3.14 or 1.4.4; `bun test --timeout 20` did. Put timeouts in the script |
| Hard-coded local paths | `grep -rn --include='*.ts' --include='*.json' --exclude-dir=node_modules --exclude-dir=test -e '/home/' -e 'C:\\Users' .` (expect some false positives in comments) | `packages/core/drizzle.config.ts:8` hard-codes `/home/thdxr/...` |
| Lint not gating | Count warnings; make lint a required CI step | `bunx oxlint` reported 698 warnings and 2 errors (measured 2026-11-13) |
| Type-aware rules silently off | Plant a dropped promise; run `bun run lint` | Template 2026-11-20: plain `oxlint` exit 0 on a bare `save()` call; `oxlint --type-aware` exit 1 with `no-floating-promises` and `no-misused-promises` |
| Errors swallowed | Run the swallowed-errors grep below the table | 111 matches in `packages/opencode/src` (2026-11-17) |
| Unchecked index access | Confirm `noUncheckedIndexedAccess` in `tsconfig.json` | Template scratch copy: `pos[0].length` on `string[]` → TS2532 with it, no error without it; at runtime `[1][5]` is `undefined`, `1/0` is `Infinity` |
| Environment mistaken for code bug | `bun --version` vs `packageManager`; look for `Cannot find package` | Host Bun 1.4.4 plus a missing `effect` package made desktop typecheck fail with TS2307 (2026-11-13) |

Swallowed-errors grep: `grep -rnE 'catch \{\s*\}|\.catch\(\(\) => (undefined|\{\})\)' --include='*.ts' src`

## Verified facts behind the Template (2026-11-17)

- With Bun 1.3.14 in a scratch copy of the Template: check:versions ok, frozen install ok, lint 0 warnings/0 errors, typecheck exit 0, `bun test` 2 pass, build exit 0.
- `bun install --frozen-lockfile` exits 1 with `lockfile had changes, but lockfile is frozen` when `package.json` changes without updating `bun.lock`.
- `check-versions.ts` exits 1 for a Bun mismatch, a Playwright mismatch, and a missing `packageManager`; exits 0 when all match.
- Pinned SHAs match their tags (`git ls-remote`): `actions/checkout` `34e1148…` = `v4.3.1`; `oven-sh/setup-bun` `0c5077e…` = `v2.2.0`.
- Without a `.gitignore`, oxlint also scanned `node_modules` (27,703 warnings).

- 2026-11-20, Template on Windows: oxlint 1.60.0 + oxlint-tsgolint 0.20.0 type-aware; a planted dropped promise and an async `forEach` callback failed lint (2 errors), removing them passed (0 errors).
- 2026-11-20, scratch project with dependency-cruiser 18.7.2 and this folder's config: clean example passed, a test importing `../lib/impl` failed with `tests-through-entrypoints` (exit 1), reverting passed.

## Not verified yet (say so if relevant)

- Building the dev container image (`docker build`), including the Playwright and Qlty install lines in the Dockerfile.
- The Template's `ci.yml` running on GitHub-hosted runners.
- That `minimumReleaseAge` actually blocks a fresh release (opencode uses it; not tested here).
- Branch protection setup.
- The type-aware lint on GitHub's Linux runners (the lockfile carries the linux-x64 `@oxlint-tsgolint` binary, not yet run there).

## Done when

- The audit table shows every item present and verified with evidence.
- The local CI sequence passes with the pinned Bun, and each added check was observed failing once for the right reason.
- `bun.lock` is committed, `.env` is not, and the user knows the remaining manual steps (branch protection, secrets).

## References

- MIT 6.102 Reading 1, Static Checking: https://web.mit.edu/6.102/www/sp26/classes/01-static-checking/
- MIT 6.102 Reading 6, Abstract Data Types (final section on testing read only as a summary): https://web.mit.edu/6.102/www/sp26/classes/06-abstract-data-types/
- MIT 6.102 Reading 13, Debugging: https://web.mit.edu/6.102/www/sp26/classes/13-debugging/
