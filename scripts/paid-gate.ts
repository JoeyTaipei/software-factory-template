// Paid-call gate: no paid API call (LLM, SMS, maps, any metered API) runs until the owner
// has seen its cost estimate and said yes to that exact amount.
//   <NAME>_CONFIRM_USD  must equal the estimate this gate prints (set per run, after the owner's yes)
//   <NAME>_MAX_USD      the most this run may spend (the owner's figure)
// Usage (see agent-workflow-playbook.md, "Paid calls"):
//   const gate = paidGate({ name: "OPENAI_EVAL", estimateUsd: items.length * 0.004, env: process.env })
//   if (gate.kind === "refused") { console.log(gate.message); process.exit(1) }
//   const meter = spendMeter(gate.maxUsd)
//   for each call: if (!meter.allows(callEstimateUsd)) break; call it;
//                  const s = meter.add(actualCostUsd); if (s.kind === "stop") { console.log(s.message); break }

export type PaidGateEnv = Record<string, string | undefined>

export type PaidGateRefusal =
  | "bad-name"
  | "bad-estimate"
  | "no-confirm"
  | "confirm-mismatch"
  | "no-cap"
  | "bad-cap"
  | "over-cap"

export type PaidGateResult =
  | { kind: "allowed"; estimateUsd: string; maxUsd: string }
  | { kind: "refused"; reason: PaidGateRefusal; message: string }

export type SpendResult = { kind: "ok"; spentUsd: string } | { kind: "stop"; message: string }

const NAME = /^[A-Z][A-Z0-9_]*$/
const USD = /^\d+(\.\d{1,2})?$/

/** Whole cents for a non-negative finite dollar amount, rounded up (float noise removed first). Null if not one. */
function toCents(usd: number): number | null {
  if (!Number.isFinite(usd) || usd < 0) return null
  return Math.ceil(Math.round(usd * 1e6) / 1e4)
}

/** Whole cents for env text like "5", "1.2" or "1.24" (spaces trimmed); null for anything else. */
function parseCents(text: string | undefined): number | null {
  const t = text?.trim() ?? ""
  if (!USD.test(t)) return null
  const [whole = "0", frac = ""] = t.split(".")
  return Number(whole) * 100 + Number(frac.padEnd(2, "0"))
}

const show = (cents: number) => `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, "0")}`

/**
 * The estimate as the gate prints it: dollars rounded up to the next cent, two decimals.
 * Requires: estimateUsd is finite and >= 0.
 */
export function estimateText(estimateUsd: number): string {
  const cents = toCents(estimateUsd)
  if (cents === null) throw new Error(`not a cost estimate: ${estimateUsd}`)
  return show(cents)
}

/**
 * Decides whether a paid run may start. Allowed only when `<name>_CONFIRM_USD` equals the printed
 * estimate (to the cent) and the estimate is at most `<name>_MAX_USD`; anything missing,
 * malformed or different is refused, with a message that prints the estimate and the two names.
 * Pure: reads only `env`, prints nothing.
 */
export function paidGate(input: { name: string; estimateUsd: number; env: PaidGateEnv }): PaidGateResult {
  const { name, estimateUsd, env } = input
  const refuse = (reason: PaidGateRefusal, message: string): PaidGateResult => ({
    kind: "refused",
    reason,
    message: `paid-gate: ${message}`,
  })
  if (!NAME.test(name)) return refuse("bad-name", `gate name ${JSON.stringify(name)} must be UPPER_SNAKE_CASE`)
  const estimate = toCents(estimateUsd)
  if (estimate === null) return refuse("bad-estimate", `${name}: the estimate ${estimateUsd} is not a cost; not run`)
  const est = show(estimate)
  const confirmVar = `${name}_CONFIRM_USD`
  const capVar = `${name}_MAX_USD`
  const ask = `${name} will cost about $${est}. Not run. After the owner says yes to $${est}, run again with ${confirmVar}=${est} and ${capVar}=<the owner's cap in USD>.`
  const confirmText = env[confirmVar]
  if (!confirmText?.trim()) return refuse("no-confirm", ask)
  if (parseCents(confirmText) !== estimate)
    return refuse("confirm-mismatch", `${confirmVar} does not equal this run's estimate. ${ask}`)
  const capText = env[capVar]
  if (!capText?.trim()) return refuse("no-cap", `${capVar} is not set. ${ask}`)
  const cap = parseCents(capText)
  if (cap === null) return refuse("bad-cap", `${capVar} must be dollars like 5 or 5.00. ${ask}`)
  if (estimate > cap)
    return refuse("over-cap", `${name} would cost about $${est}, over ${capVar} ($${show(cap)}). Not run.`)
  return { kind: "allowed", estimateUsd: est, maxUsd: show(cap) }
}

/**
 * A running total of what a run has really spent, checked against its cap around every paid call.
 * `allows(next)` (before a call): true only when the total plus that call's estimate stays at or
 * under the cap; it changes nothing. `add(cost)` (after the call): adds its real cost; returns
 * "stop" once the total goes over the cap (and on any bad cost), and keeps returning "stop" from
 * then on. A call whose real cost beats its estimate can still overshoot by that difference.
 * Requires: capUsd is dollar text like "5" or "5.00" (pass the gate's `maxUsd`).
 */
export function spendMeter(capUsd: string): {
  allows: (nextCostUsd: number) => boolean
  add: (costUsd: number) => SpendResult
} {
  const cap = parseCents(capUsd)
  if (cap === null) throw new Error(`not a cap: ${JSON.stringify(capUsd)}`)
  let spentMicros = 0
  let stopped = false
  return {
    allows(nextCostUsd) {
      if (stopped || !Number.isFinite(nextCostUsd) || nextCostUsd < 0) return false
      return Math.ceil((spentMicros + Math.round(nextCostUsd * 1e6)) / 1e4) <= cap
    },
    add(costUsd) {
      if (stopped) return { kind: "stop", message: "paid-gate: already stopped at the cap" }
      if (!Number.isFinite(costUsd) || costUsd < 0) {
        stopped = true
        return { kind: "stop", message: `paid-gate: ${costUsd} is not a cost; stopped` }
      }
      spentMicros += Math.round(costUsd * 1e6)
      const spent = Math.ceil(spentMicros / 1e4)
      if (spent > cap) {
        stopped = true
        return { kind: "stop", message: `paid-gate: spent $${show(spent)}, over the $${show(cap)} cap; stopped` }
      }
      return { kind: "ok", spentUsd: show(spent) }
    },
  }
}
