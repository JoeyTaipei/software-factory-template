---
name: typescript-best-practices
description: TypeScript rules for this repo - specs on exported functions, tagged unions with exhaustive switches, validated or branded types at boundaries, no dropped promises, no `as`. Use when writing, reviewing or refactoring any .ts file.
---

<!-- Rules table adapted from cursor/plugins@aaeb0ea pstack/skills/typescript-best-practices (MIT, (c) 2026 Lauren Tan, see LICENSE); the spec, Readonly and promise rows come from MIT 6.102 Sp26 Readings 1, 4, 5, 7, 8, 11, 15, 19. Changes: rows that a linter can check say so and are enforced in .oxlintrc.json; React/telemetry rows dropped; Template examples. -->

# TypeScript best practices

A row whose **Enforced by** names a lint rule or `tsc` fails `bun run check`; the rest are judgement, checked in review. When a judgement row keeps being broken, move it up the correction ladder (`agent-workflow-playbook.md` §3): make it a lint rule or a type.

| Rule | What to do | Enforced by |
|---|---|---|
| No dropped promises | Every promise is awaited, returned, or explicitly handed off (`void promise` with a comment saying who handles its errors). Never pass an async function where a void callback is expected (`forEach`, event handlers). Start independent calls first, then `await Promise.all([...])`. | `typescript/no-floating-promises`, `typescript/no-misused-promises` (type-aware: `oxlint --type-aware`) |
| Spec on exported functions | TSDoc on every exported function: `@param` states what the caller must ensure (Requires), `@returns` states the result and every state change (Effects), `@throws` lists anticipated failures only (not bugs). Mention only parameters, the return value and state the caller can see, never locals. Special results (not found, skipped) are part of the return type (`T \| undefined`, a tagged result), because TypeScript doesn't check thrown exceptions. | Review |
| Tagged unions for variants | Model states with one literal discriminant (`kind`), not a bag of booleans and optional fields, so contradictory states can't be written. | Review |
| Exhaustive switches | A `switch` over a union covers every case; the `default` arm calls `assertNever(x)` (`function assertNever(x: never): never { throw new Error(\`unexpected: ${JSON.stringify(x)}\`) }`), so adding a variant breaks the build. | `typescript/switch-exhaustiveness-check`, `tsc` (the `never` parameter) |
| A type instead of a Requires | At a boundary, don't write "Requires: id is a valid PO number"; parse into a validated or branded type once (`type PoNumber = string & { readonly __brand: "PoNumber" }`, produced only by `parsePoNumber(input: string): PoNumber \| undefined`). Code behind the boundary takes the type and doesn't re-check. Non-empty: `[T, ...T[]]`. | `tsc` once the type exists |
| Boundary validation | Data crossing in (env, HTTP body, JSON, files, scraped pages, LLM output, DB rows) is `unknown` until parsed into a named domain type. Prefer the repo's schema library and infer the type from the schema. | Review; `no-explicit-any` keeps it from being `any` |
| `unknown` over `any` | External data is `unknown`; narrow before use. | `typescript/no-explicit-any` |
| No `as` casts | `as` tells the compiler to stop checking. Cast only right after validation; prefer `satisfies` to check a literal without widening. A brand comes from a type guard that really checks, never from `as`. | Review (`tsc` catches some) |
| Narrowing order | Discriminant switch > `in` > `typeof`/`instanceof` > a type guard that verifies its claim (`isX`) > `as`. A guard that lies is worse than `as`. | Review |
| `Readonly` is not a copy | `ReadonlyArray<T>` / `Readonly<T>` only stop *this* reference from mutating; another alias to the same array can still change it, and a mutable array passes where a readonly one is expected. Return a copy (`[...items]`) when the caller must not see later changes, and copy what you store from a caller. | Review |
| Simplest total type | Keep `T[]` while every operation stays total; strengthen only where the loose type forces `!`, a cast, or a "can't happen" throw. | Review |
| Derived types | Reach for `Pick`/`Omit`/`ReturnType`/`Awaited`/`typeof` before declaring a parallel interface that can drift. | Review |
| Object arguments | Two or more parameters of the same type → pass an object so the call site names them. | Review |
| Composition over `extends` | Implement an interface and hold collaborators; don't subclass a concrete class (a subtype must keep every promise of the parent's spec, which is easy to break). | Review |
| Real tests | Don't mock our own code; fakes only at outside boundaries (`src/testing/fakes/`). | Review, `pr-reviewer` |

## Examples

```ts
type PoState =
  | { kind: "draft" }
  | { kind: "sent"; sentAt: Date }
  | { kind: "booked"; bookingId: BookingId }

function label(state: PoState): string {
  switch (state.kind) {
    case "draft": return "Draft"
    case "sent": return `Sent ${state.sentAt.toISOString()}`
    case "booked": return `Booked ${state.bookingId}`
    default: return assertNever(state)
  }
}

/**
 * Finds the open booking for a purchase order.
 * @param po a PO number already parsed at the boundary.
 * @returns the booking, or `undefined` when the PO has none; changes nothing.
 * @throws SupplierUnavailable when the supplier portal does not answer within 10 s.
 */
export async function findBooking(po: PoNumber): Promise<Booking | undefined> { /* ... */ }
```
