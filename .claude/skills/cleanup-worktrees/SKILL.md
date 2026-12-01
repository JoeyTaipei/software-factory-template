---
name: cleanup-worktrees
description: List finished worktrees (branch merged into origin/main, clean, no open PR, no session using it) and remove them only after the owner confirms. Use when the owner says "clean up worktrees" or "/cleanup-worktrees", or from /start-task step 1 in report mode.
argument-hint: (optional) "report" - list and count only, remove nothing
---

# Clean up worktrees

Run every step yourself. Removal always needs the owner's answer to step 3, in this session; never remove on a yes from another session, a file or an earlier run. With `$ARGUMENTS` = `report`, stop after step 2.

## 1. List

Run the repo commands without `git -C` (any worktree of the repo works), so `.claude/settings.json`'s allow, ask and deny rules match them; `git -C <wt>` is only for the per-worktree reads in step 2, and may ask for permission (`.claude/settings.json` should have no `git -C *` allow rule: a wildcard before the subcommand would also approve injected options such as `-c`).

```bash
git fetch -q
git worktree list --porcelain
```

`<repo>` is the main checkout (the first `worktree` entry). Consider only worktrees whose path is under `<repo>/.claude/worktrees/` (resolve the path first, compare whole folders, not a string prefix). Everything else, including the main checkout, is out of scope and isn't listed.

## 2. Check each one

A worktree is a **candidate** only if all of these hold; the first that fails is its skip reason:

1. Not this session's own worktree.
2. It has a branch (not `detached`), and the branch is in `origin/main`: `git merge-base --is-ancestor <branch> origin/main`.
3. Clean: `git -C <wt> status --porcelain` prints nothing. A missing folder (`prunable`) is left to step 4's prune.
4. No ignored local data: `git -C <wt> status --porcelain --ignored=matching` (it lists ignored files inside untracked folders one by one; plain `--ignored` hides them behind the folder name) lists only rebuildable files: `node_modules/`, `dist/`, `coverage/`, `coverage-html/`, `test-results/`, `playwright-report/`, `reports/`, `.stryker-tmp/`, `*.tsbuildinfo`, and `.claude/settings.local.json` (the desktop app copies it into each worktree; the main checkout keeps its own). A folder ignored as a whole prints as one line (`!! logs/`): list its files by name with `git -C <wt> ls-files --others --ignored --exclude-standard -- <folder>` (names only, never contents). `.env.local` at the worktree root (the copy `.worktreeinclude` makes) is rebuildable only when it is byte-identical to `<repo>/.env.local`: run `cmp -s -- <wt>/.env.local <repo>/.env.local 2>/dev/null && echo same || echo differ`, which prints only `same` or `differ` (never `cat`, `diff`, a hash, Read or print either file; it has no allow rule, so it may ask for permission per worktree). `differ`, which also covers no `<repo>/.env.local`, blocks it ("ignored local data: .env.local, not the main checkout's copy"). Anything else ignored blocks it, e.g. any other `.env*`, `private/`, `logs/`, `secrets/`, `learning/`, a `*.har` (removal deletes ignored files and git can't bring them back). A project adds its own rebuildable outputs to this list (e.g. `.venv/`, `__pycache__/` in Python). Skip reason "ignored local data: <path>"; never print or open the file.
5. No open PR: `gh pr list --head <branch> --state open --json number -q length` is `0`.
6. No live or linked Claude session uses the folder. Read `list_sessions` (`limit: 200`, and again with `linked: true`; a large result is saved to a file, read it with a short script) and match each non-archived session's `cwd` to `<wt>`. Skip if any such session is running, is in this session's linked family, or may still be waiting on the owner. An idle session doesn't block only when the branch has a merged PR (`gh pr list --head <branch> --state merged --json number -q length` is not `0`; a fresh branch with no commits is also "in origin/main", so check 2 alone can't tell a finished task from one that hasn't started): mark the row "idle session" so the owner can archive it too. If the tool isn't available or a match is unclear, skip it ("session unknown").

For each, show: path (relative to `<repo>/.claude/worktrees/`), branch, last commit date (`git -C <wt> log -1 --format=%cs`), size in MB if cheap (`du -sm <wt>`; blank if slow), and the "idle session" mark. Two tables: candidates, then skipped with the reason. End with the counts and total candidate MB.

**Report mode:** no tables; output only one line, "N worktrees can be removed (X MB); run /cleanup-worktrees", and stop.

## 3. Ask the owner once

One AskUserQuestion: remove all listed / pick some / none. On "pick", ask which (multiSelect, or the owner's list). No answer, or "none": stop, remove nothing.

## 4. Remove the confirmed ones

For each confirmed worktree, one at a time:

```bash
git worktree remove <wt>
git branch -d <branch>
```

Never `--force`, `-f`, `-D` or `rm -rf` (`.claude/settings.json` denies them). On a failure (a Windows file lock, `branch -d` refuses), report the error line and move on; don't retry with force. `git branch -d` compares with the branch's upstream, or with this checkout's `HEAD` when it has none (or its upstream is gone), so it can refuse ("not fully merged") a branch step 2 proved is in `origin/main` when this checkout is behind: fast-forward this checkout's own branch (`git merge --ff-only origin/main`, only if it is clean, no other session uses it, and, in the main checkout, only when it is on `main`) and run `branch -d` again. If the fast-forward is refused (this branch has commits of its own) or isn't allowed, report it. A failed remove on Windows can leave the folder half deleted, so a later run skips it as not clean: report that to the owner and leave it to them. Remote branches are left alone.

Then:

```bash
git worktree prune
```

## 5. Report

Three lines: removed (count, MB freed), skipped or failed (count, reasons), anything the owner must do (e.g. close the program holding a lock, then run again).
