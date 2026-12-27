# Agent workflow playbook (reusable)

> 📖 **Why it is designed this way** (who each file is for, with diagrams): [kit/agent-kit-explained.md](https://github.com/JoeyTaipei/software-factory-template/blob/main/kit/agent-kit-explained.md).
> 🤖 **Claude Code version**: `.claude/skills/verify-pr/`, `.claude/skills/quick-check/`, `.claude/skills/start-task/`, `.claude/skills/handover/`, `.claude/skills/cleanup-worktrees/`, `.claude/agents/pr-reviewer.md`, `scripts/risk.ts`. This file is the full explanation for people to read.

> Drawn from the process actually run on the PO Agent project (October–November 2026), and from the Stanford CS146S "Software Factory" lecture (Lauren Tan's three talks). Everything about the client and its website has been removed; only practices that apply to any new project remain.
> Precedence: the project's `AGENTS.md` (with `CLAUDE.md`) and `docs/decisions.md` always win over this playbook.

---

## 1. Core idea (in one paragraph)

How much work you can hand to an agent depends on how much you trust it. You don't earn that trust by reading code line by line; you earn it by investing in the agent's working environment. The order of investment: **code structure itself → static checks and CI → verification → text rules last** (`AGENTS.md`, `CLAUDE.md`, skills). Every time you correct the agent, find a way to turn that correction into something a machine checks, so it never needs the same correction twice. When review stops finding new problems, review can shrink to "look at the verification evidence".

Analogy: rather than standing next to a new hire every day watching them write, design the form so it can only be filled in correctly.

## 2. Where to spend effort: the inverse pyramid

The higher the layer, the more it is worth the effort; the bottom layer is kept thin on purpose.

| Layer | Strength | Examples (this Template) |
|---|---|---|
| 1. Code structure: API design, architecture, conventions | Hard (the wrong code can't be written) | Writes to external systems live in one module only; printing happens only at the top level; one folder per feature (UI, logic and tests together, so an agent changing a feature mostly needs to read only that folder; Lauren Tan) |
| 2. Static analysis and CI | Hard (CI goes red) | oxlint, `tsc`, `bun run check`, gitleaks, hooks (`protect-paths`, `guard-bash`), `scripts/risk.ts` |
| 3. Verification (runtime or formal) | Empirical | Unit tests, property tests, e2e smoke, letting the agent run the app itself and look |
| 4. Text | Soft (agents forget) | `AGENTS.md`, `CLAUDE.md`, skills, review comments |

Rule of thumb: **a rule that lives only in text or review comments will be broken sooner or later.** If you keep catching the same kind of mistake in review, that's a warning sign.

## 3. Correction ladder

Every time you (or a reviewer, or `/verify-pr`) correct the agent, go down from the top and stop at the first rung you can reach:

1. **Remove the problem by design**: change the API or structure so the wrong code can't be written at all.
2. **Make CI fail on it**, with an error message that tells the agent to fix the root cause, not work around it: a lint rule, an import check, a test, a step in `scripts/check.ts`.
3. **Clean up the existing code of the same kind**: agents copy patterns already in the codebase, so weeds spread.
4. **Only then write it as text**: a line in `AGENTS.md` or a skill, used only for things that need judgment.

**Rule table: each rule says what enforces it** (Lauren Tan pstack correct). Each rule in the project `AGENTS.md` (Must never, How we work) ends with `enforced: <hook/lint rule/test/check step>`; if nothing enforces it, write `review only`.

| Rule | Enforced by | Proof that it holds |
|---|---|---|
| Example: don't drop promises | `.oxlintrc.json` `typescript/no-floating-promises` | 2026-11-20: deliberately wrote a `save()` with no await; lint failed |
| Example: <a judgment-call rule> | review only | — |

- **A correction that hits a rule already written down but enforced only by review** is a repeat offense: in the same change, move the rule up one rung (design, types, lint, test) instead of writing it down again.
- **Every new check must fail once on a real past mistake** (paste that commit or PR and the check's failing output), then pass on the fixed version. Failing on a made-up example doesn't count.
- **Exceptions go next to the offending line or config**, with a reason and an expiry condition (a date or "next time this file changes"), e.g. the `.oxlintrc.json` override for `hook-command.ts`. An exception with no reason or expiry is a finding.
- Delete a rule from the table once the mistake can no longer happen (design or types removed it).

**Scripts do the fixed steps; the agent does the judgment**: steps in a skill that need no judgment and are the same every time (build, launch the browser, grab logs or traces, run a codemod, compute risk) become scripts in `scripts/`, and the skill only says "run this script, read its output". A script gives the same result every time, has tests, and doesn't use the agent's context. That is where `scripts/check.ts` and `scripts/risk.ts` came from. (Lauren Tan)

Watch for the agent's "escape hatches": a comment that defends a workaround ("this is done this way because..."), or turning a one-off correction into a permanent rule. Treat such a comment as a finding, not as documentation.

Changing hooks, settings or CI is rung 1 or 2, but those files are the owner's to merge (`scripts/risk-paths.json` → protected), so the session only proposes a patch and the owner applies it.

## 4. Permissions and hooks (`.claude/settings.json`)

- **allow**: routine git, gh reads, `bun run check` and the like, so the agent doesn't keep asking.
- **ask**: actions with side effects that can be undone, such as opening an issue, editing a PR, `git checkout`/`reset`/`stash`, `bun add`.
- **deny**: actions that delete data or bypass review: `git reset --hard`, `clean`, `restore`, `rebase`, `branch -D`, force push, push to `main`, `gh api` writes, `rm -rf`, reading `.env`.
- ⚠️ **ask rules don't show a confirmation in Desktop auto mode (tested in PO Agent on 2026-11-19)**, so they effectively allow. So **put truly dangerous commands in deny, never in ask**.
- See every rule take effect once with your own eyes: one denied, one allowed (P1A's "red first, then green").
- Commit allow rules in `.claude/settings.json`: `settings.local.json` doesn't follow task sessions into their worktrees.
- Deny `PowerShell` entirely: `guard-bash` only looks at Bash commands, so allowing PowerShell adds an unguarded path.
- Hooks are plain JavaScript (`.mjs`, types in JSDoc, checked by `tsc`), run with node when it exists and with bun only when it doesn't. Why (tested 2026-11-20): on Windows, bun 1.3.14 takes about 31 seconds per script and node only 0.2 seconds; and the Node 22 from the Ubuntu package repo can't run `.ts` at all, so hooks can't be written in TypeScript. Both fail closed (if the hook can't run, it blocks).
- Needs Node ≥ 18 or bun. With neither, every Bash and Edit in this repo is blocked, on purpose.
- A hook acts only when it is "run under the hook's file name", not via `import.meta.main`: Node 22 doesn't have it, which would make the hook do nothing (fail open). The hook tests run the exact command in `settings.json`, so both the node and the bun paths are tested.
- A change to `.claude/settings.json` takes effect **immediately** in running sessions. Creating it on a machine with neither node nor bun locks you out (it happened on 2026-11-20 while building this Template).

### Agent identity: its own GitHub account, not the owner's

Without it, the agent runs `gh` and `git push` with the owner's token: GitHub records every PR, comment and merge as the owner, an admin who can bypass branch rules, so only `guard-bash.mjs` (text matching) stops `gh pr merge --admin`, and nobody can tell afterwards who did what. Give agents their own lower-permission identity (Qodo works this way: the bot acts as itself with less permission, and guarded paths always need a human).

**Recommended: a machine user** (decided 2026-11-27): a second GitHub account (e.g. `<owner>-bot`; GitHub allows one free machine account per person) added to each repo as a collaborator with write access, never Maintain or Admin. Agent sessions use it through their own `gh` config folder; the owner's terminal keeps the owner's account. `bun scripts/whoami.ts` checks it (step 6).

| | Machine user (recommended) | GitHub App (upgrade path) |
|---|---|---|
| Secret | One token in the agent's own `gh` config file, 90-day expiry | An App private key; tokens last 1 hour, minted per session by a script |
| Cost | Free on personal repos; one paid seat in a Team org | No seat |
| Audit trail | Everything shows as `<owner>-bot` | Everything shows as `<app>[bot]` |
| Setup on Windows | One `gh auth login` into the agent's `gh` config | A token-minting script, the key kept where the agent can't read it, re-mint when a session outlives the hour |
| Choose when | Solo, a few repos | An org with many repos or paid seats |

**Setup (the owner, by hand; an agent never creates accounts or tokens):**

1. Create the account with its own email; turn on 2FA.
2. Each repo: Settings → Collaborators → Add people → the bot. On a personal account's repo there is no role to pick: every collaborator gets write access (GitHub reports `WRITE`). In an org, pick **Write**. Accept the invitation signed in as the bot.
3. Signed in as the bot: Settings → Developer settings → Personal access tokens → **Tokens (classic)** → scopes `repo` and `read:org` (what `gh` needs), expiry 90 days. Leave out `workflow` (then the bot can't push changes to `.github/workflows/`; if `main` changed a workflow and the bot's branch merges `main`, GitHub refuses that push too: start the branch again from `main`, or the owner finishes it), `admin:*` and `delete_repo`. The Write role is the real limit: the account reaches only repos it was invited to. A fine-grained token is tighter, but GitHub's docs list collaborator access to another user's repo as a gap; use one if the repo shows up in its repository list.
4. Give agent sessions their own `gh` config, with the token in that folder's file, **not** the Windows credential store: `gh` keeps one active-token entry per host in the credential store, shared by every config folder, so a bot login there would turn the owner's terminal into the bot (and a later owner login would turn agents into the owner). PowerShell, once, with the bot's token on the clipboard (`--with-token` also skips the "authenticate Git" prompt, which would edit the owner's git config):
   `$env:GH_CONFIG_DIR = "$HOME\.config\gh-agent"; Get-Clipboard | gh auth login --hostname github.com --with-token --insecure-storage; gh auth status; Remove-Item Env:GH_CONFIG_DIR`
   Then, in the same terminal, `gh api user --jq .login` must still print the owner; if not, `gh auth switch --user <owner>`. The file holds only the bot's token, which can do no more than the agent may anyway; keep it out of transcripts with `"permissions": {"deny": ["Read(~/.config/gh-agent/**)"]}` in the same user-level settings as step 5.
5. Point every agent session at it. First an agent-only git config file, `C:\Users\<you>\.config\gh-agent\gitconfig` (next to the token, so step 4's deny rule covers it):
   ```ini
   [include]
   	path = ~/.gitconfig
   [credential]
   	helper =
   	helper = !gh auth git-credential
   [user]
   	name = <owner>-bot
   	email = <bot id>+<owner>-bot@users.noreply.github.com
   ```
   Then, in the user-level `~/.claude/settings.json` (all projects on this machine; not the repo's file, since the path is per machine), add
   ```json
   "env": {
     "GH_CONFIG_DIR": "C:\\Users\\<you>\\.config\\gh-agent",
     "GIT_CONFIG_GLOBAL": "C:\\Users\\<you>\\.config\\gh-agent\\gitconfig"
   }
   ```
   Agent sessions read that file in place of `~/.gitconfig`: it pulls in the owner's usual settings first, then the empty `helper =` drops every credential helper set before it (Git for Windows' credential manager included), `gh` supplies the bot's credential for `git push`, and commits are authored by the bot (the Claude trailer stays). The owner's own git config doesn't change. It applies to every agent session on this machine, on purpose: agents push only to GitHub repos the bot was invited to (any other remote fails), and commit as the bot in every project.
   - **Not `GIT_CONFIG_COUNT` / `GIT_CONFIG_KEY_<n>` / `GIT_CONFIG_VALUE_<n>` pairs** (this playbook's earlier advice): the reset needs `GIT_CONFIG_VALUE_0` set to `""`, and an empty variable can be lost on the way into a git hook's child process on Windows. In PO Agent (30 Nov 2026) every agent commit then failed in the Python pre-commit hook with "missing config value GIT_CONFIG_VALUE_0", and pre-commit didn't restore the unstaged changes it had set aside. `whoami.ts` now fails on an empty `GIT_CONFIG_VALUE_<n>`.
   - **No username in the remote URL**: `origin` must be `https://github.com/<owner>/<repo>.git`, not `https://<owner>@github.com/...` (some clone dialogs add it). With a username in the URL git asks the credential helper for that user, so agents' fetch and pull fail (or, without the reset, could get the owner's credential).
6. Check it in a new agent session: `bun scripts/whoami.ts` must print two `whoami: ok` lines (`gh runs as <owner>-bot with WRITE`, and git's helper `!gh auth git-credential` with the bot as author). It fails (exit 1) in an agent session whenever `gh` has Admin or Maintain on the repo or can't read its permission, git would push with another credential helper (`gh` must be the only helper after the last empty reset, since git takes the first helper that answers) or to a push URL that isn't plain `https://github.com/` (an SSH URL or `insteadOf` uses the owner's key; a username in it asks for that user), commits would be authored by anyone but the `gh` login or with an email that has spaces in it, or a `GIT_CONFIG_VALUE_<n>` is empty. It runs only when called: at the start of a session that will push, and before a merge. Also make one real commit from an agent session in a repo whose pre-commit hook runs another program (node, python): `whoami` sees only the session's own shell, and a hook's child process is where the old empty-variable setup broke. Then pass `--agent=<owner>-bot` to `scripts/metrics.ts` (section 10).
7. Repo rules, so the bot can't bypass:
   - **Public repo: add an Actions policy first** (private repos are not affected, skip this). Since 2 December 2026 GitHub blocks `pull_request_target` by default in public repos ([GitHub docs](https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target)), so `protected-paths` ends in `startup_failure` and, once it is a required check, blocks every PR. The owner (repo admin, not the bot) does this once per public repo (UI as of 15 December 2026):
     1. Settings → Actions → Policies → New policy. Name `allow protected-paths`, Enforcement status **Active** (the form opens as Disabled).
     2. Add target → Include by pattern → `.github/workflows/protected-paths.yml`.
     3. Tick Restrict events. It preselects every event, so click Deselect all, then Add values → `pull_request_target` only.
     4. Create.

     This is safe because the policy covers that one workflow file, which never checks out or runs PR code and has a read-only token. Do not widen it to other workflows. A PR whose `protected-paths` run failed before the policy existed cannot be re-run: close and reopen the PR, or push a new commit.
   - **Then the ruleset**: Settings → Rules → Rulesets → New branch ruleset, target the default branch, enforcement Active, **bypass list: Repository admin only** (the owner, never the bot); rules: Restrict deletions, Block force pushes, Require a pull request before merging, Require status checks `check` and `protected-paths`. If `protected-paths` is not offered in the list, type it and choose Add manually, then set its source from Any source to GitHub Actions; `check` should show GitHub Actions too. A PR touching a protected path fails `protected-paths`, so the bot can't merge it and only the owner can (bypass). Since PRs now come from the bot, the owner can also approve them (GitHub never lets you approve your own PR).

**Plan limit, plainly:** rulesets and branch protection on a **private** repo need **GitHub Pro** (personal account) or **Team** (org); GitHub Free has them only on public repos. On Free + private, an account with Write can push to `main` and merge any PR, so for the bot only `.claude/settings.json` deny rules and `guard-bash.mjs` stand in the way. Steps 1-6 still pay (audit trail, no admin token in agent hands); step 7 needs the upgrade.

**What this does not stop:** the owner's own credentials stay on the same Windows account (credential store, the default `gh` config). The separate config stops mistakes and keeps the record honest; it is not a wall against an agent that goes looking. A hard boundary means running agents where the owner's credentials don't exist (a dev container or another OS user).

### Local env files in worktrees (`.worktreeinclude`)

A worktree is a fresh checkout, so it has no `.env.local`. The repo-root `.worktreeinclude` (`.gitignore` syntax) lists `.env.local`, and Claude Code copies it from the main checkout into each worktree it creates. From the [Claude Code worktrees docs](https://code.claude.com/docs/en/worktrees#copy-gitignored-files-into-worktrees) (read 2026-12-01): "Only files that match a pattern and are also gitignored are copied, so tracked files are never duplicated", and "This applies to every worktree Claude Code creates with git: `--worktree` worktrees, subagent worktrees, and parallel sessions in the desktop app."

What it means for "never commit `.env*`" (`templates/AGENTS.md`, Must never 3): the rule and the repo-data check don't change, but every worktree now holds a real `.env.local`, not only the main checkout.

- The copy is git-ignored in the worktree too (`.gitignore`: `.env.*`), and `bun run check` and the pre-commit hook still refuse any tracked `.env*` except `.env.example`. `scripts/worktreeinclude.test.ts` fails if `.worktreeinclude` lists a file that isn't ignored, or anything besides `.env.local`.
- The agent never reads or edits it; the app does (Bun loads `.env.local` itself). `protect-paths.mjs` blocks edits to any `.env*`. For reads, a `./` rule like `Read(./.env.*)` resolves against the session's own folder ([permissions docs](https://code.claude.com/docs/en/permissions): `./path` is "Path relative to current directory"), so it doesn't cover another worktree's copy or the main checkout's read by absolute path. The deny that does is `Read(//**/.env)` and `Read(//**/.env.*)` ("any `.env` anywhere on the filesystem"); it also covers Grep, Glob and Bash file commands such as `cat` that name the file, but not a script that opens the file itself. Until a project's `.claude/settings.json` has it (the owner adds it), reading another folder's `.env*` is review only.
- List only local config there, never `private/`, `logs/`, `secrets/` or client data: each copy is one more place it lives.
- The copy is made once, when the worktree is created. Change `.env.local` in the main checkout (the owner, by hand); an edit made in a worktree is lost when the worktree goes (the docs: ignored files "don't count, so you can lose them at exit"). `/cleanup-worktrees` treats a worktree's `.env.local` as rebuildable only when its hash matches the main checkout's copy; a differing copy still blocks removal.
- Not copied for a worktree made with plain `git worktree add`, or when a `WorktreeCreate` hook replaces Claude Code's git step (copy it in the hook then).
- Never put a `*_CONFIRM_USD` in it (section 12).

## 5. Where tasks come from: solo vs team projects

| | Solo | Team |
|---|---|---|
| Task list | `tasks/plan.md` (from `templates/plan.md`: each task's files and acceptance criteria) + `tasks/todo.md` (checklist) | GitHub Issues + Project board (see [kit/playbooks/team-process-playbook.md](https://github.com/JoeyTaipei/software-factory-template/blob/main/kit/playbooks/team-process-playbook.md)) |
| PR link | The PR's Intent names the task number; `Closes #N` is optional | The PR says `Closes #N` |
| What `/verify-pr`'s scope check compares against | The Files in `tasks/plan.md` (`bun scripts/scope-check.ts --task <N>`) | An `Allowed paths:` block in the PR body, matching the Issue (`--pr <n>`) |

## 6. WIP limits

- **People**: one In Progress card at a time (`WORKING_AGREEMENT.md` section 4; optional, template in `templates/WORKING_AGREEMENT.md`).
- **Agent sessions**: at most 2 task sessions at once, each in its own worktree (its own folder and branch), with no overlap in the files they change. Two sessions never touch the same set of files (enforced: `/start-task` won't start a task whose Files overlap a running session's, the brief names its allowed paths, and `/verify-pr` runs `scripts/scope-check.ts`).
- These two don't conflict: the card "in your hands" is the one you are reviewing or answering questions on; the other session runs in the background, and you switch to it only when it reports.

## 7. Build loop (every task runs this)

You talk to one conversation only (the advisor). It opens task sessions, relays your answers, runs `/verify-pr`, and records what is waiting on your decision. You don't need to read every tool call in a task session, only its report and its PR.

**Lifecycle map: which skill when, who runs it, what it leaves.** "Owner types" = an agent-skills slash command, which only a human can run (0.6.14+, step 4); a model runs the same step by the skill name in brackets. Details live in the linked steps, not here.

| Stage | Skill or command | Who runs it | What it leaves |
|---|---|---|---|
| Idea | `/grilling`, or `agent-skills:interview-me` / `/requirements-elicitation` | Owner and advisor | Open questions answered; dated `docs/decisions.md` entries |
| Spec | `/agent-skills:spec` (`spec-driven-development`) | Owner types | A `docs/spec.md` slice (from `templates/SPEC.md`) |
| Plan | `/agent-skills:plan` (`planning-and-task-breakdown`), then `agent-skills:doubt-driven-development` on the plan in a fresh context | Owner types the plan; advisor runs the doubt review | `tasks/plan.md` (from `templates/plan.md`) + `tasks/todo.md`; the owner's approval freezes it |
| Decision batch | AskUserQuestion, up to four questions (step 0) | Advisor | Answers carried in each brief; the task session records them in `docs/decisions.md` in its PR |
| Task start | `/start-task <N>` (step 1, section 6 WIP limit) | Advisor, when the owner says "start N" or "next" | A linked task session in its own worktree, on a branch from up-to-date `main` |
| Build | `incremental-implementation` + `test-driven-development` by name; `/quick-check` while coding (steps 2-4) | Task session | A `test:` commit, then `feat:`/`fix:`; `bun run check` passing |
| Review | By risk (step 6): low none; medium `code-review-and-quality` + Spec pass; high `pr-reviewer` second model ([appendix](#appendix-second-model-reviewer-high-risk-prs)) | Medium: task session; high: advisor launches `pr-reviewer`, task session triages | Must-fix triage table in the PR |
| Verify and merge | `/verify-pr <n>` (step 7) | Advisor | A pinned merge commit, or a report to the owner (Important, red CI, protected paths) |
| Ship / release | `/agent-skills:ship` (`shipping-and-launch`) go/no-go, then the release summary ([production playbook](https://github.com/JoeyTaipei/software-factory-template/blob/main/kit/playbooks/production-playbook.md), before moving the `production` tag) | Owner types ship and moves the tag; advisor drafts the summary | Go/no-go checklist, release summary, the old SHA for rollback |
| Ops / handover | `/handover` ([when to clear context](#when-to-clear-context)) | Owner types it (model invocation is off) | A paste-ready block (at most 20 lines) for a fresh advisor chat |
| Close-out | `/cleanup-worktrees`; once per phase, the [checklist](#9-checklist) items | Advisor (report mode runs inside `/start-task`); removal only on the owner's yes | Merged worktrees and local branches removed |

**The build loop, step by step:**

0. **Decision batch (at the start of each phase or week)**: waiting for your answers is the slowest part of the whole flow, so the advisor first asks all the "ask the owner" points for the next few tasks at once (one AskUserQuestion, at most four questions, each with a recommendation), then starts work. The advisor never edits `main`: the next task session records all the batch's answers as dated `docs/decisions.md` entries in its PR, and later briefs mark them as already recorded. Each task's brief carries the **already decided** answers, so the session doesn't need to stop and ask. Ask only when a choice nobody foresaw really comes up; that is the exception.
1. **Start**: the advisor opens a task session from the latest `main`, **in its own worktree**. One task per session; small fixes to the same set of files can be combined, unrelated work can't. The brief names the one session that owns the task (its id): only that session commits and opens the PR for it, and its **allowed paths**: the task's Files plus `tasks/todo.md`, `docs/decisions.md` and `tasks/friction-log.md`, which every task may change. While coding, run `/quick-check` (seconds, only the changed files; not the gate).
2. **Research and plan before coding**: the session reads the task, the relevant code and the spec, and says in a few lines what it will change and how it will prove it. Design choices are asked **one question at a time**, with a recommendation. When the plan has several decisions that affect each other, use `/grilling` to ask them round by round; when deciding a module's interface or a test seam, use the vocabulary of `/codebase-design` (deep module, seam, adapter). (Matt Pocock) Decisions go into the PR's Intent, not only into the chat. When a design discussion runs long, compact first and say what to keep ("keep: decisions, files, test plan").
3. **Tests first**, on a budget:
   - Pin the acceptance criteria and the Must-never points with as few tests as possible. Don't write tests that restate the implementation, and don't mock your own code; use fakes only at the boundaries (external sites, the clock, the network).
   - **Partition by the spec** (MIT 6.102 Reading 2): split each input, by the spec, into parts that don't overlap and together cover everything; write at least one test for each part and for its boundary values; don't test every combination. Start the test file with a `// Testing strategy` block that lists the partitions, and name each test for the part it covers (`covers: empty list`, `covers: amount at the limit`).
   - **No tautological tests**: if the expected value is computed the same way the code computes it, it is wrong whenever the code is wrong, and it is always green. Write the expected value as a literal, or get it by an independent method. (Matt Pocock tdd)
   - **Avoid `as` in tests**: `as` lets wrongly typed fake data through. Use a fully typed value first; when you only need some of the fields, add `fromPartial` from `@total-typescript/shoehorn` only if you really need it. (Matt Pocock migrate-to-shoehorn)
   - Commit the tests as `test:` and keep going; don't stop to wait for review. Stop and ask only when a test forces a behavior choice that belongs to the owner.
   - **Fix bugs with `/diagnosing-bugs`** (not only bugs a test catches, but also ones reported by users or production): first build a command that goes red on this bug (a test, curl, a script), shrink it to the minimum, and list 3–5 falsifiable hypotheses before you touch anything; don't change the code before that. That minimal repro becomes a regression test named for the bug, **in its own `test:` commit**, before the fix; after the fix, grep for the same pattern to find similar bugs, and list them in the PR (fix them in this change or open follow-up tasks).
   - **When two fixes have failed and they share a premise**: stop. Write that premise as one sentence and test it directly (find an observation that would come out differently if the premise were wrong), then write the next fix. (Lauren Tan, pstack attack-the-premise)
   - Before a refactor, prove the tests really hold: use 1–2 hand-written mutants (`/refactor-with-safety-net` step 3). Every refactor goes through `/refactor-with-safety-net` first (prove coverage, Qlty before/after, tests and refactor in separate commits); `agent-skills:code-simplification` (command `/agent-skills:code-simplify`) is only for small cleanups after the safety net is proven, and doesn't replace it.
4. **Code** until `bun run check` prints `check: all passed`, the task's tests pass, and no test has changed since the `test:` commit. The check includes `scripts/content-check.ts`: placeholder text left in a shipped file, or a secret env-var name in code outside the server-only folders (exemptions in `scripts/content-check.config.ts`; adding one needs a `docs/decisions.md` entry).
   - **Steps the model runs itself name the skill, not the command**: from agent-skills 0.6.14, commands such as `/agent-skills:build` and `/agent-skills:review` set `disable-model-invocation`, so only a human can type them; a session that follows a doc saying "run /build" is refused. So code with `agent-skills:incremental-implementation` + `agent-skills:test-driven-development`, review with `agent-skills:code-review-and-quality`, and clean up with `agent-skills:code-simplification`. You can still type the commands yourself in the chat box.
   - **The `test:` commit always comes before `feat:`/`fix:`, each one separate**. This overrides the way `/build` (incremental-implementation) puts tests and code in one commit, because `/verify-pr` blocks a PR whose tests aren't in a `test:` commit.
5. **Evidence and risk**: before opening the PR, write four sections:
   - **Intent**: the task, which part of the spec, and the decisions the owner made. Open with three to five plain lines: what changed, and what the tests prove. Then one line on the spec change: unchanged, stronger, weaker or incomparable (which lines of `docs/spec.md`); when it is weaker or incomparable, list the callers and tests you checked again.
   - **What changed**: each file and why; which commits touch tests (only `test:`); anything close to a Must-never.
   - **Risk: low/medium/high**, with a one-line reason. Run `bun scripts/risk.ts` (the highest file sets the level; it warns above 400 lines); the level you write must be at least the one it computes. If unsure, pick the higher one. Then two more lines: **which one fact this change's safety rests on**, and how far that fact is proven (only stated / code lines pointed to / failure path walked through step by step / run: command and output / reproduced in the app); and whether the change is a **one-way door** (hard to undo: a migration, a sent message, a public API) or a **two-way door** (a revert undoes it). For a one-way door, that fact must be at least "run". (Lauren Tan pstack blast-radius; Matt Pocock pr)
   - **Testing**: paste the evidence: the last lines of `bun run check`, the relevant test output. No screenshots, real data or secrets.
6. **Review, once, scaled to risk**:

   | Risk | Review |
   |---|---|
   | Low (docs, tests only, no change to the control tooling) | No review beyond `bun run check` and `/verify-pr` |
   | Medium (other changes in `src/`, `scripts/`) | One review in the session with the `agent-skills:code-review-and-quality` skill (`/agent-skills:review` if you type it yourself), then one **Spec pass** (below), checked against the **MIT 6.102 PR review checklist** in [kit/playbooks/team-process-playbook.md](https://github.com/JoeyTaipei/software-factory-template/blob/main/kit/playbooks/team-process-playbook.md); that is the medium review |
   | High (auth, payments, migrations, CI, `.claude/`, writes to external systems) | Before coding, challenge the key decisions (how data is written, what happens on failure, whether it can be undone) once in a clean context with `agent-skills:doubt-driven-development`; at PR time, one **second-model review** (appendix below), plus the MIT checklist; when it touches auth, payments or writes to external systems, also run the built-in `/security-review` once |

   - **Spec pass** (for both medium and high, done separately from bug hunting): compare the diff against the spec lines the task cites (`docs/spec.md`, acceptance criteria), and mark each gap as **missing** (the spec asks for it, the diff doesn't do it), **unrequested** (the diff does it, but no spec line or task asks for it) or **wrong** (the opposite of the spec), quoting that spec line. A spec change the Intent doesn't state is also a finding. (Matt Pocock code-review)
   - **A finding counts only with evidence**: each finding from the in-session review comes with a command and its output (a failing test, a repro script); one that hasn't been run doesn't count. `pr-reviewer` can't run code, so it marks its findings "walked through step by step" or "suspected"; the coding session proves a suspected one with a test or drops it. Exception: anything that could break a Must-never follows the next rule and doesn't need proof first. (Lauren Tan pstack interrogate)
   - The reviewer scores each finding on two 1–5 scales: **harm** and **likelihood**. Anything that could break a Must-never rule, however unlikely, is must-fix.
   - The coding session answers each finding in one line: **must-fix or overthinking**, and why. It fixes the must-fixes once and pastes the triage table into the PR's Risk section (a table or list, so `scripts/review-digest.ts` can find it later; section 10).
   - No second round of review unless the fix is large. A reviewer asked to find bugs always finds something; more rounds only add noise.
   - For each must-fix, also ask: can it become a check, not just a one-time fix (section 3, correction ladder)? If so, the session lists it as a follow-up task in its report.
   - The second-model review runs in a clean, short context (the advisor's sub-agent), and doesn't inherit the long context and blind spots of the coding session.
   - **A change to code shared by several clients** (or tenants, sites, integrations) runs every client's integration seam, not only the one the task is about; if that can't be done now, the shared refactor goes in its own PR first, proven on its own. (PO Agent: a driver change made for one client merged with the other client's seam not run.)
7. **PR, then `/verify-pr <n>`** (in the advisor conversation): it checks commits, tests only in `test:` commits, protected files, repo hygiene, scope (`scripts/scope-check.ts` prints each changed file outside the allowed paths; each one needs a reason in What changed), risk, and CI on the head commit. When everything passes, with no Important and CI green, the advisor merges with `gh pr merge <n> --merge --match-head-commit <sha>` (a merge commit, pinned to the commit that was checked) and tells you in one line. With an Important, red CI, or a PR that touches protected files (`risk.ts`'s `protected:` is not none), the advisor stops and asks you. That last rule doesn't rely only on the advisor's self-discipline: the required check `protected-paths` (`.github/workflows/protected-paths.yml`, using the list and script on `main`) fails, GitHub refuses the merge, and only the owner can bypass it on the web.
8. **Report to the owner**: in the owner's language (code and repo text stay in English). Open with one line in plain words on what this session is doing (no abbreviations from deep in the code), ask **one question at a time**, and end with the next step. When you ask "where are we?", the advisor lists the running sessions, the PRs waiting to merge, and what is waiting on your decision.
9. **Important rules must be enforced, not just written down**: the longer the context, the more the agent drifts from `AGENTS.md` and `CLAUDE.md`. When the same mistake happens twice, apply the correction ladder; for anything about safety, add a hook, a check or a `/verify-pr` step (the owner changes `.claude/`).

### When to clear context

- **Clear**: after each task's PR is open; after reading real data; before a doubt review (it needs a context that didn't write this design).
- **Don't clear**: in the middle of a task, while waiting for tests to confirm.
- **Start a new advisor conversation**: when a big goal is done; when the conversation has been compacted once or is more than a day old; or when it starts asking again about decided things or mixes up PR numbers. Before switching, type `/handover` (merged, in progress, next task, waiting on your decision) and paste its block into the new conversation. The old advisor then messages every task session it started the new advisor's id, so their reports go to one place, and is archived; it merges nothing after the handover.

### Prompting Opus 5.5 in briefs and skills

Briefs, skills and agent prompts follow Anthropic's [Opus 5.5 prompting guide](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-5). The parts that change how this loop is written:

- **A text-only end of turn is a report, not completion** ([unattended agentic runs](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-5#unattended-agentic-runs)). A session keeps its steps in a checklist (its task list). When it reports with items open and no blocker named, the advisor replies with the open items and "continue, or say what blocks you". At most two or three such nudges per task; after that, the owner looks at it.
- **Background work must finish first**: while a background command (`bun run check`) or a sub-agent (`pr-reviewer`) is still running, the task isn't done. Wait for its result before reporting done.
- **Name the stops in the brief.** Unwanted: a summary that announces the next step instead of taking it, an offer to continue ("want me to…?"), a list of decisions none of which blocks the work, stopping because the turn got long or a milestone was reached. Wanted: a choice that is the owner's (an ask-first point, a behaviour choice, a protected file, anything irreversible), a step the session can't fix (a failed `whoami.ts`, a hook block), or the high-risk review hand-off (step 6). A status note goes with the next tool call, not instead of it.
- **Effort, not prompt text, sets how much it thinks** ([calibrate effort](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-5#calibrate-effort)). Opus 5.5 defaults to `medium` (Opus 5: `high`). Use `xhigh` or `max` only where a measured run shows a gain (e.g. a skill's `evals.md`, checklist in section 9). To make it think less, lower the effort; don't write "think less".
- **Drop thinking instructions** ([thinking in chat prompts](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-5#thinking-instructions-in-chat-system-prompts), [prompts written for thinking disabled](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-5#prompts-written-for-thinking-disabled)): no "think carefully" or "think hard" lines, no "don't think" rules (thinking is always on; `thinking: disabled` is rejected), and no request to write the reasoning into the reply (it can be refused as reasoning extraction). A short explanation of an answer, a finding's walked-through trace, or a summary of what was done is still fine.

### Night shift: queued tasks while the owner sleeps (optional)

A Claude cloud scheduled task builds one small task from `tasks/night-queue.md` each night and stops when the PR is open with its evidence. It never merges: the advisor runs `/verify-pr` on it in the morning.

- **Status:** a design, not yet run. The first run is watched.
- **Worth it when** the plan holds at least two weeks of small, independent tasks that `bun run check` proves offline, and `/verify-pr` has passed several daytime PRs with nothing important found.
- **Setup, who may queue what, the saved prompt and the rollout:** `templates/night-shift.md`.

## 8. How deep review goes

- **Push review effort up the pyramid**: the codebase itself is the memory; a rule written as lint costs no tokens on the next PR, while a rule kept in a reviewer's head costs them every time.
- **Multi-model adversarial review helps, but it overfits**: the reviewer doesn't know your goals and plan and can't tell good suggestions from bad ones, so you spend time polishing code you will throw away later. The "must-fix or overthinking" triage guards against this.
- **Keep a human in the loop for the sensitive parts** (infrastructure, databases, deploys, CI, permissions); other product code with good constraints can merge on the checks.
- **Small, atomic PRs**: git history is the next agent's context, and small PRs are easy to revert.

## 9. Checklist

Use each item at the matching step:

- [ ] **When correcting a session or triaging review findings** (steps 6, 9): can it become rung 1 or 2 of the correction ladder? If so, list it as a follow-up task; for anything that touches hooks, settings or CI, make it a patch for the owner.
- [ ] **A comment in the diff that defends a workaround**: ask what root cause it hides.
- [ ] **Adding or changing a skill**: first write two or three scenarios it must handle, and run them before you rely on it. Save the scenarios as a file in the skill folder (e.g. `evals.md`: input, expected result, approaches that must not appear), and run them again after every Claude Code or model update. When you run them with a sub-agent, don't say "this is a test" in the folder or the prompt: a model that knows it is being graded behaves differently. (Lauren Tan)
- [ ] **When the project has a user-facing interface (web, CLI, API), build a `verify` skill**: copy the Template's `templates/verify-app/` to the project's `.claude/skills/verify/`, and replace every `<...>` with real commands from the repo. Name it exactly `verify`: Claude Code then [tells Claude to run it before each commit](https://code.claude.com/docs/en/skills#run-your-checks-before-each-commit) that is not only docs or tests; with another name that check is silently missing. Five sections: **Launch** (start from empty data plus seed data; it is ready only when it "works"), **Doctor** (a read-only check: is it the instance this launch started, is the version right), **Drive** (operate it with real `data-testid`s, ARIA names, routes or CLI prompts, not coordinates), **Evidence** (keep evidence of both the action and the result, outside the repo, so it survives cleanup), **Cleanup** (stop only the processes it started). Also add a **feature map** (`features/`, one file per feature: what people call it, how to reach it, how to operate it, the pitfalls), so an agent handed a vague bug report can still walk to that screen and reproduce it. **Run it end to end once before handing it over** (launch, Doctor, operate one feature, keep evidence, clean up, then confirm the evidence is still there); one that hasn't been run is only a draft. A new screen or flow updates the feature map in the same task. From then on, run it once before handing over every user-visible change. (Lauren Tan pstack create-verification-skill)
- [ ] **Before widening automation** (broader auto-merge, new unattended schedules): is the inner loop already clean, with no problem that can still be caught only by reading the diff?
- [ ] **Once per phase**: run `bun scripts/review-digest.ts [weeks]` (section 10) to list the review findings that came up in two or more PRs, and decide each candidate: a check (correction ladder, section 3), a skill line, or No with a reason. The script only gathers; the decision is yours.
- [ ] **Post-merge spot check (once per phase)**: low-risk PRs are auto-merged by `/verify-pr`, and nobody has read their diff. Pick 1–2 merged low-risk PRs on `main` and read them. Every finding goes through the correction ladder (section 3) and becomes a check or a skill change, not a hand edit to that code; that way the same kind of mistake won't appear in later PRs. Only when every sampled PR is clean, consider loosening auto-merge further. (Lauren Tan: people move from line-by-line review before merge to spot checks after merge.)
- [ ] **Before making tests faster**: measure first (per-file time from `bun test`), and find the real cause of the slowness before acting. PO Agent thought browser startup was slow; measuring showed it was real timeouts on failure paths; what actually worked was parallelization (19.5 min → about 4 min).
- [ ] **Never run tests that operate a real shared external system (a test site, one account) in parallel**: enforce it in code, not with a text rule; and test that "this guard is wired up in the real repo", not only in a fake project. (PO Agent PR 136: the guard passed everything in a fake project but was never registered in the repo; the second-model review caught it.) `bun test` runs one file at a time by default, so a TS project only needs to not turn on `test.concurrent` for those tests; a Python project that uses pytest-xdist copies `templates/python/xdist_guard.py` and its tests.
- [ ] **Every safety invariant expressed as a tuple/allowlist/denylist**: one table-driven test row for each member of the list, plus one test that the list itself has exactly the expected members (so removing a member is caught too). Mutation testing found two holes in PO Agent that line coverage couldn't see, and both were lists like this.
- [ ] **Only one at a time on the same shared account/test site, across sessions too**: take a cross-process lock when the test starts (the lock file lives outside the repo); if it can't get the lock, fail at once and say who holds it; clear stale locks automatically. This covers "two worktrees running at the same time", which the parallelization guard can't.
- [ ] **Don't change production code or scripts to make tests faster**; first check whether parallelization already hides that slow file.
- [ ] **Low-urgency hardening** (e.g. making an exempted file strict): note it in the backlog and do it in the next task that has to change that file anyway, so the owner reviews it only once.
- [ ] **Memory trim**: cross-project preferences go in the global `CLAUDE.md`; project memory keeps only things that aren't obvious and are still true; when two entries overlap or one is stale, merge or delete them, and ask before deleting (memory has no git history).
- [ ] **Build checks for banned names** (e.g. a scan for "some APIs may be called only from one module"): one test for each banned name, and the test's list of names is a separate hand-written copy, unioned with the module's list; that way removing a name from the module's list is caught too.
- [ ] **Equivalent mutant** (changed, but with no visible difference in behavior): write one line on "why it is equivalent", and don't chase it.
- [ ] **Fakes for external systems live in one place** (e.g. `src/testing/fakes/`), not one copy in each test file.
- [ ] **Types**: `tsc --noEmit` with strict on; `@ts-ignore`/`@ts-expect-error` always needs a reason; new code starts strict.
- [ ] **Parallel PRs that change the same doc** (`docs/decisions.md`, this playbook): merge one at a time; each later one merges `main` first and is verified again.
- [ ] **After every Claude Code update**: run one command that should be denied and one that should be allowed, to confirm the permissions still work as configured.
- [ ] **On a new machine, or after renewing the agent's token**: run `bun scripts/whoami.ts` in an agent session; it must say `ok` and name the agent account with Write (section 4, Agent identity).
- [ ] **Where parallel PRs often conflict**: an "updated <date>" line at the top of each file, and the spec's version-number line. Don't add such lines; leave history to git and `docs/decisions.md`. A PR never bumps a shared version or changelog number itself; the number is assigned when it merges. (PO Agent: three parallel PRs all took SPEC v1.83, and every docs PR conflicted on a status line at the top of `docs/decisions.md`.)

## 10. Measuring the factory: weekly factory metrics

`bun scripts/metrics.ts [weeks]` (default 4 weeks) reads merged PRs with `gh` and prints one row per week:

| Column | Meaning | Desired trend |
|---|---|---|
| merged | How many PRs were merged that week | Steady is enough; more is not better |
| median h | Median time from PR open to merge (cycle time) | Down |
| touches/PR | Average number of human touches per PR: comments, reviews, or commits without `Co-Authored-By: Claude` | Down |
| no-touch | Share of PRs merged with no human touch at all | Up |
| fix PRs | Number of PRs titled `fix:`, a rough proxy for after-the-fact fixes | Down |

- **Watch the trend, not a single week**. If touches/PR doesn't go down, corrections are still stuck at the text layer and haven't become checks (section 3).
- **Lines of code and tokens are deliberately not counted**: they reward volume, not how smoothly the process runs.
- The definition of "human touch" rests on two facts: agents never comment on or review PRs (`/verify-pr` is read-only), and every agent commit carries Claude's co-author line. A commit made when you merge `main` into a branch by hand also counts as one human touch, on purpose.
- Once agents act as their own account (section 4, Agent identity), add `--agent=<owner>-bot` (`bun scripts/metrics.ts 4 --agent=<owner>-bot`): its comments, reviews and commits then never count as human touches, whatever they say.
- Run it once a week and paste the table into the retro (the Sprint retro template in `WORKING_AGREEMENT.md`; optional, template in `templates/WORKING_AGREEMENT.md`). The script calls `gh` once per PR; for PO Agent, 115 PRs over 4 weeks took about 2.5 minutes, so run it in the background.
- To automate it: a weekly GitHub Actions `schedule` that runs it and opens an issue. Remember that `schedule` is only best-effort (production playbook stage 11); missing a week doesn't matter.

(The approach draws on Ona's public Software Factory dashboard and Warp's Warpbench: both measure merge rate, cycle time and degree of autonomy.)

### Review digest: which corrections keep coming back

`bun scripts/review-digest.ts [weeks]` (default 4 weeks) reads the merged PRs with `gh` and prints a Markdown digest of what reviewers said: inline review comments, reviews, PR comments, and the list items and table rows in the PR body under a Risk, review, triage, findings or verify-pr heading (where `/verify-pr` and `pr-reviewer` findings and the must-fix triage are pasted), plus the "Proposed" rows of `tasks/friction-log.md` when it exists.

- **Candidates for a check**: a folder named in findings from 2 or more PRs, or a two- or three-word phrase (content words, file paths left out) repeated across 2 or more PRs. Repeats inside one PR don't count.
- Then findings by file or area (folder), and every finding with its PR link, so you can read the context. A path counts when it is in backticks or has a folder (`src/a.ts`, src/a.ts:42); code like `process.env` doesn't. Comments by `[bot]` accounts (deploy previews, coverage) and the kit's own review words (harm, likelihood, must-fix, two-way door ...) are left out.
- Deterministic, no model calls: the same PRs give the same digest. It only proposes; the owner decides each candidate (a check, a skill line, or No with a reason), as the correction ladder says (section 3).
- Findings count only if they are written down on the PR: paste the `pr-reviewer` list and the triage into the PR's Risk section as a list or table (step 6), not as prose, or the digest can't see them.
- Like `metrics.ts`, it lists PRs first and then fetches each one (`gh pr view` and one REST read for inline comments), so run it in the background on a busy repo. Paste its candidates into the retro next to the metrics table.

(Qodo mines rules from PR comments and reviewer decisions the same way; here the mining is a script and the rule is still your call.)

## 11. Let the agent reset the test environment itself

Goal: the agent can bring the test environment back to a known state at any time and run to the end on its own, without waiting for someone to clean up data for it.

**Convention: one `bun run reset` command**, listed under Commands in the project's `AGENTS.md`.

1. **Split it into three** (OpenInspect's setup/start split): `setup` installs and builds, and runs once per new worktree; `start` starts the services, with the same result however many times it runs (idempotent); `reset` restores the data to the seed data.
2. **Seed data is committed in the repo** (SQL or JSON in `tests/fixtures/`), and reset restores from it, so the result is the same every time and contains no real data.
3. **Pick the cheapest restore for the technology**: for SQLite, copy a clean `.db` file; for Postgres, use a template database or `docker compose down -v && up -d`, then migrate and seed; for plain files, delete the temp folder and rebuild it.
4. **Each worktree gets its own set**: the database name and port are derived from the branch name, so two task sessions don't wipe each other's data (section 6, WIP limits).
5. **reset checks its target first**: if the connection string's host isn't `localhost`/`127.0.0.1`, or the database name doesn't contain `test`, it refuses and exits, with an error message that says why. This line guards against "the agent wipes production data", and it needs a test proving that it refuses.
6. **Playwright's `webServer` and the e2e tests both run reset first**, so e2e always starts from the same point.
7. **Let the agent run it without asking**: the owner adds `Bash(bun run reset)` to allow in `.claude/settings.json` (the owner changes hooks and settings).

**External systems that can't be reset** (a shared test site, a shared account): the agent can't reset someone else's system. Use the two items from section 9 instead: never run in parallel, and a cross-session lock; plus one more: each test creates and cleans up the data it uses (names with a unique prefix), and doesn't depend on state left behind by an earlier test. The first time such a test environment is used, write the owner's by-hand setup steps (how to create fresh test records, how to reset them) in `docs/test-environment.md`, and ask the system's admin for reusable test records where possible: an agent can't log in with the owner's password, so a step only the owner can do must be written down before the test data runs out.

## 12. Paid calls: estimate first, the owner says yes

A convention for projects built from the Template (the Template's own check makes no paid calls). Code that calls a metered API (an LLM, SMS, maps, a paid data source) goes through `scripts/paid-gate.ts` before the first call:

1. Estimate the run from its size (items × the provider's listed price per call, rounded up) and pass it to `paidGate({ name, estimateUsd, env: process.env })`. `name` is one UPPER_SNAKE_CASE name per paid job (`OPENAI_EVAL`, `SMS_REMINDERS`).
2. Without the two variables below, the gate refuses and prints the estimate: `OPENAI_EVAL will cost about $1.24. Not run. After the owner says yes to $1.24, run again with OPENAI_EVAL_CONFIRM_USD=1.24 and OPENAI_EVAL_MAX_USD=<the owner's cap in USD>.`
3. The agent asks the owner in chat: the printed amount and what the run is for. Only after a yes to that amount does it run again with both variables set on that one command (`OPENAI_EVAL_CONFIRM_USD=1.24 OPENAI_EVAL_MAX_USD=5 bun run eval`).
4. During the run, `spendMeter(gate.maxUsd)` guards each call: `meter.allows(callEstimateUsd)` before it (no call that would take the total past the cap), `meter.add(realCostUsd)` after it (stop once the total passes the cap). A call that costs more than its own estimate can still overshoot by the difference, so estimate each call high.

| Variable | Meaning | Who sets it, where |
|---|---|---|
| `<NAME>_CONFIRM_USD` | Must equal the printed estimate, to the cent (`1.2` = `1.20`) | The agent, after the owner's yes to that amount, on that one command line. Never in `.env*`, CI or a script |
| `<NAME>_MAX_USD` | The most the run may spend: the gate refuses an estimate above it; the meter refuses a call whose estimate would pass it and stops once real spend passes it | The owner's figure; may live in `.env.local` |

- **Why the confirm repeats the amount instead of saying yes**: a bigger run prints a new estimate, the old confirm no longer matches, so the owner sees every new amount. Bun loads `.env.local` by itself, so a confirm saved there would approve every later run of the same size.
- **Tests**: code that calls the API is tested with a fake (section 9: fakes live in one place). A test that needs the real API is a paid run and goes through the gate. CI never sets a `*_CONFIRM_USD`, so a paid test in CI is refused, not billed.
- **Enforced**: the gate refuses in code. That every paid call goes through it, and that the yes came from the owner, is review only (`templates/AGENTS.md`, Must never 7); a project that wants more asks the owner for a `guard-bash.mjs` rule.

## 13. Next steps (not done yet; do them when they are really needed)

Gaps found by comparing against the Software Factory lecture, ordered by how worthwhile they are:

- **Tasks that turn alerts into proposals**: an issue opened by a failed scheduled job automatically becomes a backlog card.
- **Process rules live in the repo**, not only in Claude's memory files.

Too heavy for one person, not doing yet: replaying PR history as a benchmark (Warpbench's approach; one full run costs thousands of dollars; only worth a mini version on 10 old PRs when switching models or making big skill changes), an observer agent that changes the factory itself, Slack/Linear intake, an LLM judge on every run, a self-hosted background agent platform (OpenInspect, Warp Factories: Claude Code's worktree sessions already cover what one person needs).

---

## Appendix: Second-model reviewer (high-risk PRs)

The task session codes with Opus; the second review runs with Opus in a **brand-new sub-agent**, so it doesn't share the coding side's context and assumptions. No other account is needed, and the code doesn't leave Anthropic. A model from a different family would catch more blind spots; add one when there is an extra plan.

**How to run it**: the advisor launches the `pr-reviewer` sub-agent (`.claude/agents/pr-reviewer.md`: model `opus`, tools only Read, Grep, Glob, plus Bash that the prompt limits to `git diff` and `git log`, with `guard-bash` as the backstop; no Edit or Write), and gives it the task's worktree path and task number. It hands its findings back to the advisor, who passes them to the task session to triage.

**Data rule**: the reviewer **reads only the task's worktree** (a worktree has tracked files plus the `.env.local` copy that `.worktreeinclude` makes, which the reviewer must not open, see section 4, "Local env files in worktrees"; no `private/`, `logs/`). Don't point it at the main checkout or at logs, and don't paste real data into the prompt.

The coding session then triages each finding as "must-fix or overthinking" (step 6), and pastes the reviewer's list and the triage into the PR.

## References

- Anthropic, [Prompting Claude Opus 5.5](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-opus-5-5) (early stops, background work, effort, thinking instructions), read on 2026-11-30.
- PO Agent `docs/workflow.md` (build loop, appendix C) and `docs/factory-handbook.md` (sections 1, 3, 4, 8, 11), read on 2026-11-20.
- Lauren Tan, "All Code Is Slop (Except Mine)" ([video](https://www.youtube.com/watch?v=O_zcc6Xl12g)), workshop Q&A, YC Lightcone "The Rise Of AI Coworkers" ([video](https://www.youtube.com/watch?v=y1-9yeYLJUo)), Stanford CS146S Software Factory lecture.
- Review and testing rules: David Ondrej (second-model review, harm × likelihood, must-fix triage, test budget), Kun Chen (one orchestrator conversation, review depth by risk, risk and testing evidence in the PR), Brendan O'Leary (research, plan, implement; context hygiene), Jason Ku (probing questions before coding, report format, instruction drift).
