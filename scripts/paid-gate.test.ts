// Testing strategy
// paidGate({ name, estimateUsd, env }):
//   name: valid upper-snake | invalid (lower case, empty, leading digit)
//   estimateUsd: whole cents | fraction of a cent (rounds up) | float noise (1.1) | zero | negative | NaN | Infinity
//   <NAME>_CONFIRM_USD: missing | empty | equal to the printed estimate (same text, fewer decimals, padded with spaces)
//                       | different | malformed ("$1.24", "1.245", "abc", "-1")
//   <NAME>_MAX_USD: missing | malformed | estimate below it | estimate exactly at it | estimate above it
//   another gate's variables never count
// spendMeter(capUsd).add(costUsd): running total below the cap | exactly at the cap | over the cap | bad cost
// spendMeter(capUsd).allows(nextCostUsd), before the call is paid: total + next below | at | over the cap
//   | bad next cost | after the meter stopped; it never changes the total
import { expect, test } from "bun:test"
import { estimateText, paidGate, spendMeter, type PaidGateEnv, type PaidGateRefusal } from "./paid-gate"

const gate = (estimateUsd: number, env: PaidGateEnv) => paidGate({ name: "OPENAI_EVAL", estimateUsd, env })

test("covers: estimate text rounds up to the next cent and never shows float noise", () => {
  expect(estimateText(1.24)).toBe("1.24")
  expect(estimateText(1.231)).toBe("1.24")
  expect(estimateText(0.001)).toBe("0.01")
  expect(estimateText(1.1)).toBe("1.10")
  expect(estimateText(0)).toBe("0.00")
  expect(estimateText(12)).toBe("12.00")
})

test("covers: confirmed and under the cap -> allowed", () => {
  const r = gate(1.24, { OPENAI_EVAL_CONFIRM_USD: "1.24", OPENAI_EVAL_MAX_USD: "5" })
  expect(r).toEqual({ kind: "allowed", estimateUsd: "1.24", maxUsd: "5.00" })
})

test("covers: estimate exactly at the cap -> allowed", () => {
  expect(gate(5, { OPENAI_EVAL_CONFIRM_USD: "5.00", OPENAI_EVAL_MAX_USD: "5" }).kind).toBe("allowed")
})

test("covers: estimate one cent over the cap -> refused over-cap", () => {
  const r = gate(5.01, { OPENAI_EVAL_CONFIRM_USD: "5.01", OPENAI_EVAL_MAX_USD: "5" })
  expect(r.kind).toBe("refused")
  if (r.kind === "refused") {
    expect(r.reason).toBe("over-cap")
    expect(r.message).toContain("$5.01")
    expect(r.message).toContain("OPENAI_EVAL_MAX_USD")
  }
})

test("covers: confirm with fewer decimals or padding still equals the estimate", () => {
  expect(gate(1.2, { OPENAI_EVAL_CONFIRM_USD: "1.2", OPENAI_EVAL_MAX_USD: "5" }).kind).toBe("allowed")
  expect(gate(3, { OPENAI_EVAL_CONFIRM_USD: " 3 ", OPENAI_EVAL_MAX_USD: "5" }).kind).toBe("allowed")
})

test("covers: rounded-up estimate must be confirmed as printed, not as computed", () => {
  expect(gate(1.231, { OPENAI_EVAL_CONFIRM_USD: "1.23", OPENAI_EVAL_MAX_USD: "5" }).kind).toBe("refused")
  expect(gate(1.231, { OPENAI_EVAL_CONFIRM_USD: "1.24", OPENAI_EVAL_MAX_USD: "5" }).kind).toBe("allowed")
})

test.each([
  ["missing", {}],
  ["empty", { OPENAI_EVAL_CONFIRM_USD: "" }],
])("covers: confirm %s -> refused no-confirm, message prints the estimate and both names", (_, extra) => {
  const r = gate(1.24, { OPENAI_EVAL_MAX_USD: "5", ...extra })
  expect(r.kind).toBe("refused")
  if (r.kind === "refused") {
    expect(r.reason).toBe("no-confirm")
    expect(r.message).toContain("$1.24")
    expect(r.message).toContain("OPENAI_EVAL_CONFIRM_USD=1.24")
    expect(r.message).toContain("OPENAI_EVAL_MAX_USD")
  }
})

test.each(["1.25", "1.23", "0", "124"])(
  "covers: confirm %p differs from the estimate 1.24 -> refused mismatch",
  (c) => {
    const r = gate(1.24, { OPENAI_EVAL_CONFIRM_USD: c, OPENAI_EVAL_MAX_USD: "5" })
    expect(r.kind === "refused" && r.reason).toBe("confirm-mismatch")
  },
)

test.each(["$1.24", "1.245", "abc", "-1.24", "1,24", "1.24usd"])("covers: malformed confirm %p -> refused", (c) => {
  const r = gate(1.24, { OPENAI_EVAL_CONFIRM_USD: c, OPENAI_EVAL_MAX_USD: "5" })
  expect(r.kind === "refused" && r.reason).toBe("confirm-mismatch")
})

test.each<[string, string | undefined, PaidGateRefusal]>([
  ["missing", undefined, "no-cap"],
  ["empty", "", "no-cap"],
  ["malformed", "five", "bad-cap"],
  ["negative", "-5", "bad-cap"],
])("covers: cap %s -> refused %s", (_, cap, reason) => {
  const env: PaidGateEnv = { OPENAI_EVAL_CONFIRM_USD: "1.24" }
  if (cap !== undefined) env.OPENAI_EVAL_MAX_USD = cap
  const r = gate(1.24, env)
  expect(r.kind === "refused" && r.reason).toBe(reason)
})

test.each([-0.01, Number.NaN, Number.POSITIVE_INFINITY])("covers: bad estimate %p -> refused bad-estimate", (e) => {
  const r = gate(e, { OPENAI_EVAL_CONFIRM_USD: "1.24", OPENAI_EVAL_MAX_USD: "5" })
  expect(r.kind === "refused" && r.reason).toBe("bad-estimate")
})

test("covers: zero estimate still needs the confirm and the cap", () => {
  expect(gate(0, {}).kind).toBe("refused")
  expect(gate(0, { OPENAI_EVAL_CONFIRM_USD: "0.00", OPENAI_EVAL_MAX_USD: "1" }).kind).toBe("allowed")
})

test.each(["openai_eval", "", "1API", "OPENAI-EVAL"])("covers: invalid gate name %p -> refused bad-name", (name) => {
  const r = paidGate({ name, estimateUsd: 1, env: { [`${name}_CONFIRM_USD`]: "1", [`${name}_MAX_USD`]: "5" } })
  expect(r.kind === "refused" && r.reason).toBe("bad-name")
})

test("covers: another gate's confirm and cap never count", () => {
  const r = gate(1.24, { MAPS_CONFIRM_USD: "1.24", MAPS_MAX_USD: "5" })
  expect(r.kind === "refused" && r.reason).toBe("no-confirm")
})

test("covers: spend meter allows up to the cap, stops past it, and keeps the running total", () => {
  const meter = spendMeter("1.00")
  expect(meter.add(0.4)).toEqual({ kind: "ok", spentUsd: "0.40" })
  expect(meter.add(0.6)).toEqual({ kind: "ok", spentUsd: "1.00" })
  const over = meter.add(0.01)
  expect(over.kind).toBe("stop")
  if (over.kind === "stop") expect(over.message).toContain("$1.01")
  expect(meter.add(0).kind).toBe("stop")
})

test.each([-0.01, Number.NaN])("covers: spend meter stops on a bad cost %p", (cost) => {
  expect(spendMeter("1.00").add(cost).kind).toBe("stop")
})

test("covers: allows() says no to a call that would take the total past the cap, before it is paid", () => {
  const meter = spendMeter("5.00")
  expect(meter.allows(3)).toBe(true)
  expect(meter.add(3)).toEqual({ kind: "ok", spentUsd: "3.00" })
  expect(meter.allows(2)).toBe(true)
  expect(meter.allows(2.01)).toBe(false)
  expect(meter.allows(3)).toBe(false)
  expect(meter.add(2)).toEqual({ kind: "ok", spentUsd: "5.00" })
})

test.each([-0.01, Number.NaN, Number.POSITIVE_INFINITY])("covers: allows() says no to a bad next cost %p", (cost) => {
  expect(spendMeter("5.00").allows(cost)).toBe(false)
})

test("covers: allows() says no after the meter stopped, even for a free call", () => {
  const meter = spendMeter("1.00")
  meter.add(1.5)
  expect(meter.allows(0)).toBe(false)
})
