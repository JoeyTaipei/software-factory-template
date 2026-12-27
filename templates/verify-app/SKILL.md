---
name: verify
description: Drive <app> the way a user does and prove a change works - launch it from empty data, check it is healthy, drive one feature through its real <surface: web UI / CLI / API>, keep the evidence, clean up. Use before handing off any change that a user can see, or when a bug report names a screen or command.
---

<!-- Template for a project-local skill. Copy this folder to the project's .claude/skills/verify/ and keep the name exactly "verify" (only then does Claude Code tell Claude to run it before each commit: https://code.claude.com/docs/en/skills#run-your-checks-before-each-commit), replace every <...> with what the repo actually has (no placeholders left), and run it once end to end before handing it over (see "Proven" at the end).
Adapted from cursor/plugins@aaeb0ea pstack/skills/create-verification-skill and its feature-map example (MIT, (c) 2026 Lauren Tan, see LICENSE). Changes: Claude Code paths, Bun/Playwright defaults, the Template's data rules (no real client data, evidence outside the repo). -->

# Verify <app>

Read this cold, mid-task: every command below is real for this repo. Never drive an instance this run did not start.

## Launch

- From empty data: `<e.g. bun run reset && bun run dev>` - starts with migrations and seed data applied (`tests/fixtures/`), never real client data.
- Ready means usable, not just "port open": wait for `<log line, e.g. "listening on http://localhost:3000">` and then `<one request that needs the DB, e.g. GET /health returns {"db":"ok"}>`.
- Isolation: port `<derived from the branch, e.g. 3000 + hash>`, data dir `<path under the system temp dir, named for this run>`. <Say here if two instances cannot run side by side.>

## Doctor

One read-only check, run first and whenever anything looks off: `<e.g. bun scripts/verify-doctor.ts>` - prints the URL, the git commit it was built from, the data dir, and that the port belongs to the process this run started. Stop if any of them is not what you launched.

## Drive

- Harness: `<e.g. Playwright via bunx playwright test e2e/verify/<feature>.spec.ts, or curl, or the CLI in a fresh shell>`.
- Handles: the `data-testid` values, ARIA roles/names, routes and CLI prompts listed in `features/`. Never coordinates or tab order.
- Exercise the real user path, not internal setters or test-only endpoints. Mocks only where production already isolates an outside system (`src/testing/fakes/`).

## Web checks

The default for every change to a web screen (delete this section for a CLI or API). A feature file may drop one only with a line saying why.

- **Widths**: a full-page screenshot of the changed screen at 1440, 1920, 1280 and 390 px wide (`page.setViewportSize({ width, height: 900 })`; 844 high at 390), named `<width>.png`.
- **No horizontal scroll** at any of those widths: `document.documentElement.scrollWidth <= document.documentElement.clientWidth` (not `innerWidth`, which includes a scrollbar). On a failure, name the width and the elements whose right edge passes `clientWidth`.
- **Loading, empty and error states**, each shown and screenshotted (`loading.png`, `empty.png`, `error.png`), found by the `data-testid` or role listed in `features/`: loading by holding the screen's own API response (`page.route`, released after the screenshot); empty from data with no rows (a fresh data dir or an empty seed); error by answering that API call with a 500 through `page.route`. Those two `page.route` uses are the only interception allowed; everything else stays real.
- A screen with no loading, empty or error state of its own is a finding to report, not a check to skip.

## Evidence

- Capture the action and the state it produced, not just the last screen: <screenshot + ARIA snapshot / command, stdout, stderr, exit code / response body>.
- Check side effects too: <rows written, files created, messages sent to the fake>.
- A dry-run or test mode: verify what it really skips by observing (network, files), not by trusting its name.
- Evidence goes to `<system temp dir>/verify-<app>/<run id>/<feature>/`, outside the repo; it survives cleanup. No real client data or secrets in it.

## Cleanup

- Stop only the processes this run started (by PID), never by process name.
- Remove the run's data dir and scratch state; keep the evidence folder.
- Run cleanup after every failed attempt too, so no ports or processes are left behind.

## Feature map

`features/README.md` indexes one file per user-facing feature. A bug report that names a screen or command starts there. A new screen or flow updates the map in the same task.

## Proven

<date, the feature driven, the evidence path, and that the evidence still existed after cleanup. A skill that was never run end to end is a draft.>
