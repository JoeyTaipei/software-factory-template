# Night shift (optional)

Claude builds one small queued task in the cloud while the owner sleeps and **stops when the PR is open, checked and carries its evidence**. Nothing merges overnight: in the morning the advisor runs `/verify-pr` as usual.

**Status: a design, never run yet** (written 15 Dec 2026 from the Claude Code docs). The first watched run (step 6 below) is the test. Fix this file in the Template with what it teaches.

## Is it worth it here?

Turn it on only when all of these hold:

- `tasks/plan.md` has at least two weeks of small, independent tasks. A project that is finishing has nothing to queue.
- `bun run check` proves a change offline: no shared test site, no real data, no secret.
- `/verify-pr` has passed several daytime PRs without finding anything important.
- The repo rules of `agent-workflow-playbook.md` section 4 (Agent identity, step 7) are on.

## Where it runs

A Claude **cloud scheduled task** ([docs](https://code.claude.com/docs/en/routines)): it runs with the computer off, from a fresh clone, with no local files. Not on a machine that holds production secrets, and not on the owner's laptop (it must stay on, and it holds their credentials).

What reaches a cloud run ([docs](https://code.claude.com/docs/en/cloud-environments#what-carries-over-from-your-setup)):

| Part of the setup | In the cloud? |
|---|---|
| `CLAUDE.md`, `.claude/skills/`, `.claude/agents/` | Yes |
| `.claude/settings.json` hooks, `deny` and `ask` rules | Yes, if the task has exactly one repository |
| `.claude/settings.json` `allow` rules | No: auto mode decides |
| `~/.claude/` (the owner's own CLAUDE.md, rules, plugins) | No: what matters must be in the repo or the prompt |
| Git-ignored files (`.env.local`, `private/`) | No |

## Set it up (the owner, once)

1. **GitHub identity.** A run pushes and opens PRs as the GitHub user connected to claude.ai, and a branch rule that user can bypass doesn't stop it. Connected as the owner, only `guard-bash.mjs` and the prompt stand between a run and a merge, and it breaks Must never 6. Connect `<owner>-bot` instead (write access, never Admin).
2. **Cloud environment** `<project>-night`:
   - Network: **Limited**, "Allow package managers" checked. Add a host only when a run shows it is blocked. Never a production host or a third-party system the project writes to.
   - Environment variables: `BASH_DEFAULT_TIMEOUT_MS=600000` and `BASH_MAX_TIMEOUT_MS=1800000`, so a long check isn't cut off. **No secrets**: anyone who uses the environment can read its variables.
   - Setup script: only tools the VM lacks. Keep it under five minutes, or it isn't cached. Bun, Node, uv, `gh` and Chrome are pre-installed.
3. **Known risk, Bun:** the docs name Bun as a package manager that may not work through the cloud's proxy. If `bun install --frozen-lockfile` fails there, the night shift can't run the check: stop and solve that first. For a Python project, the docs list no such problem with uv.
4. **Queue:** create `tasks/night-queue.md` (shape below) and merge it to `main`.
5. **Scheduled task** at claude.ai/code/routines, with the prompt below:
   - One repository, the environment above, the model the project normally builds with.
   - Schedule: a few minutes past the hour, e.g. `CRON_TZ=<Area/City> 7 22 * * *`. Without `CRON_TZ=` the hours are UTC.
   - **Remove every connector.** All are included by default, and a run may write through them (send mail, post messages).
6. **First run:** queue one docs task, press **Run now** and watch it. It passes when the hooks loaded (a harmless blocked command is refused), the check ran to its last line, the PR's author is the bot, and nothing was merged.

## The queue

`tasks/night-queue.md` on `main`. Only what is in it may run: the saved prompt approves nothing by itself.

```markdown
# Night queue

- [ ] N1 | low | <one-line task> | Files: <paths> | Done when: <acceptance>
- [ ] N2 | medium | <one-line task> | Files: <paths> | Done when: <acceptance>
```

| Task | Who may queue it |
|---|---|
| Low risk (docs, `e2e/` tests; anything under `src/` or `scripts/`, tests included, is at least medium) | The advisor, on its own |
| Medium risk | The advisor, after the owner's "go" |
| High risk, provable offline | Not at first: see Rollout |
| A protected path (`scripts/risk-paths.json`) | Never |
| Needs a secret, real data, a shared test system or a step by the owner | Never |
| A behaviour choice the owner hasn't made | Never: ask in the daytime |

The risk is the tier the task's Files match in `scripts/risk-paths.json`. The advisor removes finished items in the morning.

## The saved prompt

```text
You are the night shift for this repo, in a cloud session on a fresh clone of main. Follow CLAUDE.md and AGENTS.md exactly. Reports in <owner's language>; code and repo text in English. Nobody is awake to answer: never wait for a reply. Never delete files, branches, tags or records.

1. Read tasks/night-queue.md. Take the first unchecked item that has no open or merged PR from branch claude/night-<id>. None left: end with "night shift: nothing queued".
2. Skip an item, and say why in the summary, if it touches a protected path in scripts/risk-paths.json or needs a secret, real data, a shared test system, a step by the owner or a behaviour choice nobody has made.
3. Check that `gh repo view --json viewerPermission` prints WRITE. ADMIN or MAINTAIN: stop and report it, push nothing. (scripts/whoami.ts expects the laptop's credential setup, so don't use it here.)
4. Install with `bun install --frozen-lockfile`. If it fails, stop and report the error.
5. On branch claude/night-<id> from main, build that one item the way .claude/skills/start-task/SKILL.md's brief says: failing test first, committed as test:, then the code; change only the item's Files plus tasks/todo.md (tick the task if it is listed there), docs/decisions.md and tasks/friction-log.md. `bun run check` must print "check: all passed".
6. Review once by risk (agent-workflow-playbook.md section 7, step 6) and fix the must-fixes once.
7. Push and open a PR to main, titled as a Conventional Commit, with the body from .github/pull_request_template.md. Start Intent with "Night shift, <id>". Testing holds the pasted end of the check. Anything not checked is written as "BLOCKED: <reason>", never as done.
8. Stop. Never merge, never push to main, never move a tag, never deploy.

Stuck after two different fixes: push what you have, open the PR as a draft with "BLOCKED: <reason>" as its first line, and stop.
```

## In the morning (the advisor)

1. List the night PRs (`gh pr list`, branches starting `claude/night-`) and read each run's summary.
2. `/verify-pr <n>` on each green one. High risk still gets the `pr-reviewer` pass first.
3. A blocked or failed run: one line to the owner; fix the item's wording or drop it.
4. A bug found in a night PR becomes a check, a test or a hook proposal (`agent-workflow-playbook.md` section 3), not one more line in the prompt.

## Rollout

- **Phase A:** one run a night, low and medium risk only.
- **Phase B**, after five nights with no important finding: a second run a few hours later. High-risk tasks only if the owner says so, recorded in `docs/decisions.md`.
- **Merging overnight is not part of this.** It would change Must never 1, which is the owner's decision.

Runs count against the owner's Claude plan like any other session.
