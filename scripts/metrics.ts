// Weekly factory metrics from merged PRs: `bun scripts/metrics.ts [weeks]` (default 4).
// Needs `gh` signed in to this repo. One row per week (Monday start, UTC):
//   merged      PRs merged that week
//   median h    median hours from PR opened to merged (cycle time)
//   touches/PR  human touches per PR (see `touches`)
//   no-touch    share of PRs that merged with zero human touches
//   fix PRs     PRs titled `fix:` (a rough count of after-the-fact repairs)
// Deliberately no lines-of-code or token counts: they reward volume, not flow.
// Watch the trend, not one week: touches/PR should fall and no-touch should rise
// as checks replace corrections (agent-workflow-playbook.md, correction ladder).

export type Commit = { messageHeadline: string; messageBody: string }
export type Pr = {
  number: number
  title: string
  createdAt: string
  mergedAt: string | null
  comments: unknown[]
  reviews: unknown[]
  commits: Commit[]
}
export type Row = {
  week: string
  merged: number
  medianHours: number | null
  touchesPerPr: number | null
  noTouch: number | null
  fixPrs: number
}

const CLAUDE_TRAILER = /co-authored-by:\s*claude/i

/** Human touches on one PR: every comment, every review, and every commit without
 * the Claude co-author trailer. In this kit the agent never comments on or reviews
 * a PR (/verify-pr is read-only), so those all come from a person. */
export function touches(pr: Pr): number {
  const humanCommits = pr.commits.filter((c) => !CLAUDE_TRAILER.test(c.messageBody)).length
  return pr.comments.length + pr.reviews.length + humanCommits
}

/** The Monday (UTC) that starts the week holding `iso`, as YYYY-MM-DD. */
export function weekStart(iso: string): string {
  const d = new Date(iso)
  d.setUTCHours(0, 0, 0, 0)
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7))
  return d.toISOString().slice(0, 10)
}

export function median(values: number[]): number | null {
  if (!values.length) return null
  const sorted = [...values].sort((a, b) => a - b)
  const mid = Math.floor(sorted.length / 2)
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2
}

/** One row per week for the `weeks` weeks ending with the week of `now`, oldest first; empty weeks included. */
export function summarize(prs: Pr[], weeks: number, now: Date = new Date()): Row[] {
  const starts: string[] = []
  for (let i = weeks - 1; i >= 0; i--)
    starts.push(weekStart(new Date(now.getTime() - i * 7 * 86_400_000).toISOString()))
  return starts.map((week) => {
    const merged = prs.filter((pr) => pr.mergedAt && weekStart(pr.mergedAt) === week)
    const hours = merged.map((pr) => (Date.parse(pr.mergedAt!) - Date.parse(pr.createdAt)) / 3_600_000)
    const counts = merged.map(touches)
    return {
      week,
      merged: merged.length,
      medianHours: median(hours),
      touchesPerPr: counts.length ? counts.reduce((a, b) => a + b, 0) / counts.length : null,
      noTouch: counts.length ? counts.filter((n) => n === 0).length / counts.length : null,
      fixPrs: merged.filter((pr) => /^fix(\(.+\))?!?:/i.test(pr.title)).length,
    }
  })
}

const fmt = (n: number | null, digits = 1) => (n === null ? "-" : n.toFixed(digits))

export function table(rows: Row[]): string[] {
  return [
    "| week of | merged | median h | touches/PR | no-touch | fix PRs |",
    "|---|---|---|---|---|---|",
    ...rows.map(
      (r) =>
        `| ${r.week} | ${r.merged} | ${fmt(r.medianHours)} | ${fmt(r.touchesPerPr)} | ${r.noTouch === null ? "-" : `${Math.round(r.noTouch * 100)}%`} | ${r.fixPrs} |`,
    ),
  ]
}

if (import.meta.main) {
  const weeks = Number(process.argv[2] ?? 4)
  if (!Number.isInteger(weeks) || weeks < 1) throw new Error("usage: bun scripts/metrics.ts [weeks]")
  const gh = (...args: string[]) => {
    const run = Bun.spawnSync(["gh", ...args])
    if (run.exitCode !== 0) {
      console.log(`metrics: gh ${args.slice(0, 2).join(" ")} failed (${run.stderr.toString().trim()})`)
      process.exit(2)
    }
    return JSON.parse(run.stdout.toString())
  }
  // Two steps: asking `pr list` for commits too exceeds GitHub's GraphQL node limit
  // at a few dozen PRs, so list the merged PRs first, then fetch details per PR.
  const since = summarize([], weeks)[0]!.week
  const listed: Pr[] = gh(
    "pr",
    "list",
    "--state",
    "merged",
    "--limit",
    "500",
    "--search",
    `merged:>=${since}`,
    "--json",
    "number,title,createdAt,mergedAt",
  )
  const prs = listed.map((pr) => ({
    ...pr,
    ...gh("pr", "view", String(pr.number), "--json", "comments,reviews,commits"),
  }))
  console.log(table(summarize(prs, weeks)).join("\n"))
}
