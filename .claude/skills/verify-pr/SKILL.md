---
name: verify-pr
description: Verify a pull request - commits, tests-only-in-test-commits, protected and safety files, repo data, scope against the task, computed risk, CI on the head commit - then merge it with a pinned merge commit if it passes, or report to the owner if not. Use when a task session reports a PR, or when the owner says "verify PR <n>" or "/verify-pr <n>".
argument-hint: <PR number>
---

# Verify a PR

Verify PR `$ARGUMENTS` in this repo. Read-only except for running the check and the merge in step 7: never push to `main`, approve, comment on the PR, or edit the branch. If something fails, report it; fixing is a separate step the task session or the owner does.

**Per-project inputs** (set up once when the project is created):

- `scripts/risk-paths.json`: the high, medium and **protected** path globs. Protected paths (default: `.claude/hooks/`, `.claude/settings*.json`, `.claude/skills/verify-pr/`, `.github/workflows/`, the risk table itself) are the owner's to merge.
- `CLAUDE.md` → Must never: the rules step 3 checks the diff against.
- Optional **forbidden strings**: list them in `CLAUDE.md` → Must never (e.g. a production host name, a raw client API call outside its module). Grep the diff's added lines for each.

## 1. Fetch

```bash
gh pr view $ARGUMENTS --json number,title,body,headRefName,headRefOid,baseRefName,mergeable,state
git fetch -q origin
```

- Base must be `main`, state `OPEN`. Note `headRefName` and `headRefOid`.
- If this checkout has uncommitted changes, or another session works in it on that branch, don't switch branches: run every check against `origin/<headRefName>` and skip step 5's local run, saying so in the report.

## 2. Commits

```bash
git log --format='%h %s' origin/main..origin/<headRefName>
```

For each commit, list its files (`git show --name-only --format= <sha>`).

- **Fail** if a commit whose subject doesn't start with `test` touches a test file (`*.test.ts`, `*.spec.ts`, `tests/`, `e2e/`): test changes go in their own commit (CLAUDE.md, TDD).
- **Fail** if a `test:` commit touches non-test code under `src/`.
- Every subject is a Conventional Commit (`feat:`, `fix:`, `test:`, `docs:`, `refactor:`, `chore:`, optional scope).
- Flag a `test:` commit that changes an **existing** expected result. It passes without asking the owner only if the PR explains it as an intended behaviour change **and** carries the `docs/decisions.md` entry for it: quote both. Otherwise it's Important (Must never: edit a test to make it pass).

## 3. Protected and safety files

```bash
git diff --name-only origin/main...origin/<headRefName>
bun scripts/risk.ts origin/<headRefName>
```

- `risk.ts` prints `protected: ...`. For each protected file, show its full diff and say plainly whether it **loosens or tightens** a control. A change under `.claude/` the owner didn't make is Important.
- Check the diff against every Must-never rule in `CLAUDE.md`, and grep the added lines (`git diff ... | grep '^+'`) for the project's forbidden strings. Any hit is Important.
- A loosened control (a deny rule removed, a hook rule dropped, a check step skipped, a review step cut) needs its `docs/decisions.md` entry in the same PR; without one it's Important.

## 4. Repo hygiene, risk and scope

- No `.env*` (except `.env.example`), `*.har`, logs, traces, or anything under `private/`, `logs/`, `secrets/`. `bun run check` enforces this; say so if CI is green.
- `package.json` dependencies and `bun.lock` unchanged, unless the PR says the owner approved the dependency.
- A behaviour change or loosened control: a dated `docs/decisions.md` entry is in the PR, in the same commit as the spec lines it changes.
- **Sections:** the body has Intent, What changed, Risk and 如何測試 / Testing with pasted evidence.
- **Risk:** the stated level is at least what `risk.ts` computed in step 3; lower is Important. Its large-PR warning is a Nit. The Risk section names the one fact the change's safety rests on and how far it is proven (stated / lines cited / walked through / run / reproduced) and whether it is a one-way door (playbook section 7, step 5): high risk proven no further than "stated", or a one-way door below "run", is Important. High risk: the second-model findings (`pr-reviewer`) and the must-fix triage are in the PR.
- **Scope** (the agent stayed inside its task): run `bun scripts/scope-check.ts --task <N> --head origin/<headRefName>` for a plan task (it reads the task's Files from `tasks/plan.md` on `origin/main`), or `bun scripts/scope-check.ts --pr $ARGUMENTS --head origin/<headRefName>` for a PR with no plan task whose body has an `Allowed paths:` block (team: compare that block with the linked Issue first; the agent wrote it). Exit 0: every changed file is allowed. Exit 1: each `outside:` path must be named in What changed with a reason tied to the task. Exit 2 with `--task` (unknown task, no Files), or any git or gh failure: Important, stop and report. Only `--pr` printing "no `Allowed paths:` block" on a PR with no plan task (docs, chore) falls back to checking every changed file against its Intent by hand; say so. A file with no reason, or a change the task didn't ask for even inside an allowed path (a drive-by refactor, a renamed helper, an unrelated fix), is Important: out of scope.
- Solo projects: a PR that builds a task in `tasks/todo.md` ticks it (`- [x]`); a missing tick is Important.

## 5. Local check (only when CI can't vouch for it)

CI runs `bun run check` on the PR's head commit, so a green CI in step 6 is the check. Run it locally only if the PR touches `scripts/check.ts`, `.github/workflows/`, `package.json` or `bun.lock`, or step 6 finds the runs aren't for `headRefOid`; otherwise say "local check skipped: CI on <sha>".

When it runs, on the PR branch (only if step 1 allowed switching): `bun run check 2>&1 | tail -3` must end with `check: all passed`. Run it in the background if it may take over 2 minutes.

## 6. CI on the latest commit

```bash
gh pr checks $ARGUMENTS --watch
gh pr view $ARGUMENTS --json headRefOid,mergeable -q '.headRefOid+" "+.mergeable'
```

Every check passes, the runs are for `headRefOid` (not an older push), and `mergeable` is `MERGEABLE`. If it reads `UNKNOWN`, wait briefly and read it again. Run `--watch` in the background if CI may take over 2 minutes. If the checks are still running when this step has to end, say so in the report and merge only on the owner's next message, after reading them green on `headRefOid`: a session can't poll CI, and a merge is never offered before green.

## 7. Merge

Merge only if all of these hold; otherwise report and ask the owner:

- Steps 2-6 found nothing Important; CI passed on `headRefOid` (plus the local check when step 5 required it); `mergeable` is `MERGEABLE`.
- `risk.ts` printed `protected: none`. A PR with protected files stays the owner's to merge.

```bash
gh pr merge $ARGUMENTS --merge --match-head-commit <headRefOid>
```

`<headRefOid>` is the full 40-character commit from step 6, so GitHub refuses the merge if anything was pushed after the check. Only that form, as the whole command (nothing before or after it, no `bash -c`): never squash, rebase, `--admin`, `--auto` or `--delete-branch` (`.claude/hooks/guard-bash.mjs` blocks every other merge). Then, if the main checkout is on `main` with no tracked changes, `git -C <repo> pull -q` (`<repo>` = the main checkout; a plain `git pull` would pull the advisor's own branch when it sits in a worktree; this one needs `-C` and may ask for permission), and say "merged" in the report.

## 8. Report

Three to five lines, in the owner's language:

- Merged, or not merged and the one reason why.
- The risk level and CI result (and the local check result if it ran).
- Anything Important from steps 2-4, then at most five Nits.
- Anything that makes `CLAUDE.md` or a doc it points to out of date.
