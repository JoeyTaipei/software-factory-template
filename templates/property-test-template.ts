// Property test template (see https://github.com/JoeyTaipei/software-factory-template/blob/main/kit/playbooks/property-testing-playbook.md)
//
// Usage:
//   1. Run `bun add -d fast-check` in the package that holds the feature (in a team project, only one person installs it)
//   2. Copy this file next to the existing tests and rename it to <feature>.property.test.ts
//   3. Delete the "toy feature" block and import your own functions instead
//   4. Turn each test into one of your requirements: change the comment (requirement ID, wording, Kind), the generator and what it checks
//   5. Delete the kinds you don't need; don't force them
//
// This file runs as is: the toy feature is "the last matching rule wins; if none match, return ask".

import { test, expect } from "bun:test"
import fc from "fast-check"

// ── Toy feature (replace with: import { myFunction } from "./my-feature") ───────
type Rule = { key: string; action: string }
const evaluate = (key: string, rules: Rule[]) => rules.findLast((r) => r.key === key || r.key === "*")?.action ?? "ask"
const serialize = (rules: Rule[]) => rules.map((r) => `${r.key}=${r.action}`).join("\n")
const parse = (text: string): Rule[] =>
  text === ""
    ? []
    : text.split("\n").map((line) => {
        const [key = "", action = ""] = line.split("=")
        return { key, action }
      })

// ── Generators: produce "meaningful" inputs ─────────────────────────────────────
// Use a small constantFrom so rules often collide (the same key appears several times);
// that is exactly where "last one wins" most often goes wrong. With fc.string() they almost never collide.
const action = fc.constantFrom("allow", "deny", "ask")
const key = fc.constantFrom("bash", "edit", "*")
const rule = fc.record({ key, action })
const rules = fc.array(rule) // includes the empty array: the case with no rules at all

// String inputs use a "three-layer mix": fc.string() alone almost never produces a key value like "rm".
const cmd = fc.oneof(
  fc.constantFrom("", "rm", "rm ", "rmdir", "RM -rf"), // ① hand-picked boundary values (from the interview notes and special cases in the code)
  fc
    .tuple(fc.constantFrom("rm", "ls", "git"), fc.constantFrom("", " ", " -rf"), fc.string())
    .map(([c, flag, rest]) => c + flag + rest), // ② built from the structure: command + flags + random tail
  fc.string(), // ③ fully random, to keep surprises
)

// G: a check on the generator itself: the important cases must show up often enough, or no number of properties will test them.
// A fixed seed gives the same result every run, so it never flakes. To see the distribution, use fc.statistics(cmd, classify).
test("G: cmd generator hits the key cases", () => {
  const samples = fc.sample(cmd, { numRuns: 1000, seed: 42 })
  expect(samples.filter((c) => c === "rm").length).toBeGreaterThan(30)
  expect(samples.filter((c) => c.startsWith("rm ")).length).toBeGreaterThan(50)
})

// R1: <requirement wording, e.g. "when the last rule is a * rule, it always wins">
// Kind: invariant (must hold for every input)
test("R1: a trailing catch-all rule always wins", () => {
  fc.assert(
    fc.property(rules, key, action, (rs, k, last) => {
      expect(evaluate(k, [...rs, { key: "*", action: last }])).toBe(last)
    }),
  )
})

// R2: <requirement wording, e.g. "the last matching rule decides the result; if none match, it is ask">
// Kind: model (compare with a dumb version that is obviously right)
test("R2: same result as a for loop run backwards", () => {
  fc.assert(
    fc.property(rules, key, (rs, k) => {
      const model = () => {
        for (const r of [...rs].reverse()) if (r.key === k || r.key === "*") return r.action
        return "ask"
      }
      expect(evaluate(k, rs)).toBe(model())
    }),
  )
})

// R3: <requirement wording, e.g. "adding a rule for another key does not change this key's result">
// Kind: metamorphic (no need to know the right answer; only compare before and after the change)
test("R3: adding an unrelated rule leaves the result unchanged", () => {
  fc.assert(
    fc.property(rules, action, (rs, a) => {
      const before = evaluate("bash", rs)
      const after = evaluate("bash", [...rs, { key: "edit", action: a }])
      expect(after).toBe(before)
    }),
  )
})

// R4: <requirement wording, e.g. "rules saved as text and read back are exactly the same">
// Kind: round-trip (do it once, then reverse it, and you are back where you started)
test("R4: serialize then parse gives back the same rules", () => {
  fc.assert(
    fc.property(rules, (rs) => {
      expect(parse(serialize(rs))).toEqual(rs)
    }),
  )
})
