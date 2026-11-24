<!-- How this file is written (sources: MIT 6.102 Sp26 Readings 4, 5, 18; addyosmani/agent-skills spec-driven-development):
- Copy to the new repo as docs/spec.md before the first `/agent-skills:plan`; the plan's tasks cite its sections.
- Declarative, not operational: say what holds when an operation ends (return value, special results, state changed), never the steps to get there.
- Requires = the caller's duty; Effects = what the operation promises when Requires holds. At a trust boundary (user input, another system) prefer a checked failure in Effects, or a validated type, over a Requires.
- Only public operations and web routes get a spec here; internal helpers carry a TSDoc comment in code instead.
- docs/decisions.md wins: when they disagree, fix this file in the same commit as the decision. Any change to a spec line goes in the same commit as the code that implements it.
- Every PR's Intent says whether the spec got stronger (weaker Requires or stronger Effects: callers and tests stay safe), weaker or incomparable (recheck every caller and test that relies on it), or didn't change.
- Delete sections that don't apply; keep the headings that do in this order. Keep it short: a page per area, not a book. -->

# <Project name> - spec

## Goals

<!-- What the product does for whom, in 3-5 bullets a user would recognise. -->
- <goal>

## Non-goals

<!-- What it deliberately does not do, so a task can't drift into it. -->
- <non-goal>

## Domain types

<!-- One row per core type (e.g. PurchaseOrder, Booking). Meaning = what a value stands for in the real world
(the abstraction function). Rules = which values are legal (the rep invariant); enforce each one with the type
itself where you can (tagged union, branded/validated type, non-empty tuple), else with a check at creation. -->

| Type | Meaning | Rules (always true) | Enforced by |
|---|---|---|---|
| `<Type>` | <what one value stands for> | <e.g. `status` is one of draft/sent/booked; `bookedAt` set iff status is booked> | <type / constructor check / DB constraint> |

## Operations

<!-- One block per public operation (exported function, CLI command, job). Special results (not found, skipped,
unknown outcome) are written as return values (`T | undefined`, a tagged result), not exceptions. Say what is
mutated; default: inputs are not mutated, empty is allowed, null is not. -->

### `<operationName>(<params>)`

- **Requires:** <caller's duty, or "nothing">
- **Effects:** <return value and every state change on success; on each failure, what changed (prefer "nothing")>
- **Special results:** <e.g. `undefined` when no PO matches>
- **Throws:** <anticipated failures only, e.g. `SupplierUnavailable`; bugs are not listed>

## Web routes

<!-- One block per route. GET has no side effects and is safe to repeat; a POST that changes outside state is
never resent blindly (idempotency key, or query before retry). Every handler returns a clean error body: no stack
trace, no internal path, no secret. -->

### `<METHOD> <path>`

- **Params:** <path, query and body fields with types and limits>
- **Auth:** <who may call it>
- **Effects:** <state change, or "none (GET)">
- **Responses:** `200` <body> · `400` <which validation> · `401/403` <when> · `404` <when> · `409` <conflict, e.g. already booked> · `500` <generic message, logged with a request id>
- **Idempotent:** <yes / no; how a retry is made safe>

## External boundaries

<!-- Every place data crosses in or out, and who is trusted. Data from an untrusted side is parsed into a
domain type at the boundary; nothing behind the boundary re-checks it. -->

| Boundary | Direction | Trusted? | Parsed/validated where | Failure handling |
|---|---|---|---|---|
| <e.g. supplier portal> | out (writes) | no | `src/supplier/client.ts` | <timeout, retry limit, query-before-retry> |

## Commands

<!-- The commands a developer or agent runs, each with what "healthy" looks like. CLAUDE.md → Commands points here. -->
- Check (= CI): `bun run check` - healthy: "check: all passed"
- <command> - <healthy output>

## Architecture

<!-- Modules and the one rule each enforces (e.g. "only src/supplier/ writes to the supplier"). Why: docs/decisions.md. -->
<!-- Optional: a Mermaid `flowchart LR` of how data flows between these modules and the external boundaries; delete it rather than let it go stale. -->
- `<src/module/>`: <its job and the rule it owns>
