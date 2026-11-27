---
name: team-process
description: "Use when the user wants to plan and run work on GitHub in a lightweight solo or small-team way: set up issue/PR templates, labels and Sprint milestones, write user stories ranked by Impact/Effort, split them into tasks with acceptance criteria, run branch → PR (Closes #N) → CI → merge, or write a Keep/Start/Stop retro. Based on CMU 17-313 P2 (solo version). Default to the fast track."
---

# Team process (P2, solo version)

Human version: [kit/playbooks/team-process-playbook.md](https://github.com/JoeyTaipei/software-factory-template/blob/main/kit/playbooks/team-process-playbook.md) (the "⚡ 快速版" (fast track) section).
Source kit in the Template repo (https://github.com/JoeyTaipei/software-factory-template):
- `.github/ISSUE_TEMPLATE/user-story.yml`, `task.yml` (P2). `requirement.yml` and `requirement-change.yml` belong to P3/P4; copy them only if the user also uses that process.
- `.github/pull_request_template.md`, `.github/workflows/pr-check.yml`, `.github/workflows/setup-labels.yml`
- `templates/WORKING_AGREEMENT.md` (working agreement + Sprint retro table)

Talk to the user in Traditional Chinese, in plain language, with one analogy per new idea (e.g. the board is a restaurant's order board; a PR is letting someone taste the dish before serving). Keep commands, file names and code in English. The user prefers the fast track and concepts over exhaustive steps: do only the essential steps unless asked. If the user only wants to learn, explain and write things down; do not make them do hands-on steps.

## Workflow (fast track)

1. **Install templates** into the target repo with `install -m 644 <src>... <dest-dir>/`, not `cp` (files on `/mnt/c` are mode 777, so `cp` makes git record them as `100755`). Copy the P2 issue forms, the PR template, `pr-check.yml`, `setup-labels.yml`, and optionally `templates/WORKING_AGREEMENT.md` (to the repo root as `WORKING_AGREEMENT.md`). Do **not** copy `.github/workflows/ci.yml`; it needs the Template project's scripts (`check:versions`, etc.). If the repo already has a `pull_request_template.md`, tell the user it will be replaced. Stage files by name, commit (`chore: add team process templates`), and get it into the default branch.
2. **Enable repo features (web UI).** Ask the user to confirm Issues is ticked under Settings → General → Features, and to open the Actions tab and enable workflows if GitHub shows a banner asking to. Never assume either is on in a fork.
3. **Labels and milestones.** User runs Actions → `setup-labels` → Run workflow (manual trigger; safe to re-run).
4. **Board (web UI).** New project → Board. In ⋯ → Workflows, turn on **Auto-add to project** for this repo. Add extra Status options (e.g. `User Stories`, `Backlog`) only if the user wants them.
5. **Stories.** Write about 3 as "As a …, I want …, so that …" using `user-story.yml`. No purely cosmetic stories (e.g. changing a button color). Rank by Impact and Effort (high impact, low effort first) and give a one-line reason.
6. **Tasks.** Split the top story into 1–3 tasks with `task.yml`: estimated hours, T-shirt size (split anything XL), dependencies, checkable acceptance criteria. Set Milestone `Sprint 1` and the assignee in the sidebar (issue forms can't set the milestone).
7. **Per task:** branch named per the repo's own convention → small commits `type(scope): summary` → PR with `Closes #N` and a filled `## Testing (…)` section explaining why the tests are enough → CI green → merge.
8. **Sprint 1** = working implementation + PR + review against the PR review checklist below (solo: re-read the diff the next day and leave comments); merging is optional. **Sprint 2** = automated tests from the acceptance criteria, CI green on the branch, a `UserGuide.md` section (how to use and test the feature), merge, `main` stays green.
9. **Retro** at the end of each sprint, in the repo-root `WORKING_AGREEMENT.md` table (copy it from `templates/` first if step 1 skipped it): planned vs actual hours (from commit/PR history), what was re-planned or dropped and why, at least 3 Keep/Start/Stop items each linked to a PR, commit or issue.

## Hard rules

- **Forks: a PR may default to the upstream repo.** This happened in practice (an accidental PR went to the course repo). Always open PRs with `https://github.com/<owner>/<repo>/compare/<base>...<branch>`, and have the user confirm the base repository before clicking Create. Never open issues or PRs on an upstream course repo; if one is opened by mistake, close it with a short comment.
- The PR that adds the templates won't be pre-filled with the new template (templates apply once they are in the default branch). Give the user the body to paste, with `Closes #N` and non-empty `## Intent`, `## Risk` and `## Testing` sections, or `pr-check` fails.
- `pr-check` only checks the PR body: non-empty sections under `## Intent`, `## Risk` and a heading starting with `## Testing` (one-line `<!-- -->` comments don’t count). A missing `close/fix/resolve #N` keyword is only a notice, since solo projects track tasks in `tasks/plan.md`; team projects still link the Issue. It doesn't check code. Unrelated failing workflows (e.g. existing e2e tests) are not caused by template-only changes; say so instead of debugging them.
- **Contract first at shared boundaries.** When two tasks meet at an external boundary (supplier/ERP API, DB repository, LLM provider, email), merge an interface plus a factory function (`makeX(): X`) first, then implement behind it; callers never `new` the concrete class. A fake implementation of the same interface backs the tests. Do this at such boundaries only, not for every class.
- Never `git add .`; stage files by name.
- If `gh` is not installed, give web-UI steps instead of `gh` commands. If the user's local terminal has no GitHub credentials, push from the VS Code terminal.

## PR review checklist

Reviewer comments on each item that applies; the author fixes or replies before merge.
- Follows the repo's conventions; no unrelated reformatting in a feature PR (formatter-only changes get their own PR).
- DRY: no duplicated logic that would need the same bug fix twice.
- Fail fast: invalid input is rejected at the boundary (type error or thrown `Error`), not mapped to a silent default or `-1`.
- No magic numbers/strings: finite sets (e.g. PO status) are a string-literal union or enum; derived constants are named, not hand-computed.
- No mutable module-level state; pass parameters and return results. Lower layers return values; only the route/UI/CLI layer logs or renders.
- No special-case branch the general path already covers; functions fit on one screen; one purpose per variable; descriptive names (no `tmp`, `data`).
- Code adapted from the web or an AI answer carries a provenance comment (source URL).
- A new implementation of an interface satisfies the documented spec, not just the signature (the compiler checks signatures only).
- Equality: `toEqual` compares fields, not meaning; objects as `Set`/`Map` keys compare by reference; never mutate an object while it is a key.
- `reduce` always gets an initial value (an empty array without one throws).
- No mutating an array, `Set` or `Map` while iterating over it; `filter` into a new one instead.
- Number precision: no floats for money (integer cents or a decimal library); ids beyond `Number.MAX_SAFE_INTEGER` are `string` or `bigint`.
- Composition over `extends`: implement an interface and hold collaborators; don't subclass a concrete class.
- Early return over deep nesting: handle errors and special cases first, keep the main path at the top level.
- Shared state: no read-check-write in code; the check and the write are one atomic operation where the data lives (conditional update, unique constraint, idempotency key).
- `await`: no `await` inside a block that must not be interrupted (mark it `// no await here`); after any `await`, re-read and re-check before acting.
- Handlers: no CPU-heavy synchronous work; GET has no side effects; a POST that changes outside state is never blindly resent; errors return a clean 500 with no stack trace.

## Verified (2026-11-16 to 2026-11-17)

- `pr-check` ran on GitHub: failed when `## Testing` was empty, passed on a filled PR body.
- The compare URL opened the PR in the fork, and the new PR template was not used until merged.
- `cp` from `/mnt/c` → git mode `100755`; `install -m 644` → `100644`.
- `gh label create --force` updates an existing label (cli.github.com manual).
- GitHub docs: scheduled workflows are disabled by default in a fork of a public repo; new projects enable "closed → Done" and "merged → Done" by default; Auto-add is turned on from ⋯ → Workflows.

## Not verified

- `setup-labels` has **not** been run on GitHub yet. It should create labels `user-story`, `task`, `requirement`, `bug`, `priority:high`, `priority:mid`, `priority:low` and milestones `Sprint 1`, `Sprint 2`, `Stretch`. Ask the user to check Issues → Labels / Milestones after the first run.
- Whether Issues is off by default in a fork, and the default Status columns of the Board template. Ask the user to look instead of stating either.

## Done when

The templates are on the default branch, labels and milestones exist, every task has acceptance criteria and a milestone, every PR has `Closes #N`, a filled "Testing" section with `pr-check` green, and review comments against the checklist, `main` is green, and each Sprint has a retro with at least 3 Keep/Start/Stop items.

## References

- MIT 6.102 Reading 3, Code Review: https://web.mit.edu/6.102/www/sp26/classes/03-code-review/
- MIT 6.102 Reading 8, Interfaces and Subtyping: https://web.mit.edu/6.102/www/sp26/classes/08-interfaces-subtyping/
