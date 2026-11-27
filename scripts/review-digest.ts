// Review digest from merged PRs: `bun scripts/review-digest.ts [weeks]` (default 4).
// Needs `gh` signed in to this repo. Gathers what reviewers said, so the owner can
// turn repeats into checks (agent-workflow-playbook.md, section 3 correction ladder
// and section 9 "Once per phase"). It only proposes; the owner decides each one.
// Sources per PR: inline review comments, reviews, PR comments, and list items or
// table rows in the PR body under a Risk, review, triage, findings or verify-pr
// heading (where /verify-pr and pr-reviewer findings are pasted). Plus "Proposed"
// rows of tasks/friction-log.md when it exists.
// Deterministic, no model calls: findings are grouped by the files they name (area =
// folder) and by repeated wording (two- and three-word phrases of content words).
// "Candidates for a check" = seen in two or more different PRs.

export type Author = { login?: string } | null
export type PrData = {
  number: number
  title: string
  url: string
  mergedAt: string
  body: string
  comments: { author?: Author; body: string }[]
  reviews: { author?: Author; state?: string; body: string }[]
  reviewComments: { path: string; body: string; login?: string }[]
}
export type Source = "review comment" | "review" | "comment" | "PR body"
export type Finding = { pr: number; url: string; source: Source; text: string; files: string[] }
export type Area = { area: string; findings: number; prs: number[]; files: string[] }
export type Phrase = { phrase: string; prs: number[]; example: string }
export type FrictionRow = { date: string; task: string; friction: string; promoted: string }

const NO_FILE = "(no file named)"
const SCOPE = /\b(risk|reviews?|reviewer|triage|findings?|verify-pr)\b/i
// File extensions that name a file; `env` and `log` are left out on purpose, so
// `process.env` and `console.log` stay code, not files.
const EXT =
  "ts|tsx|js|jsx|mjs|cjs|json|jsonc|md|mdx|yml|yaml|toml|py|ipynb|sql|html|htm|css|scss|sh|ps1|bat|lock|txt|csv|xml|svg|go|rs|java|kt|rb|php|c|h|cpp|cs|swift|vue|svelte|prisma|graphql|proto|tf|ini|cfg"
const PATH_LIKE = [
  /^[\w.-]+(?:\/[\w.-]+)*\/$/, // dir/ or dir/dir/
  new RegExp(`^(?:[\\w.-]+\\/)*[\\w.*-]+\\.(?:${EXT})$`, "i"), // [dir/]file.ext
  new RegExp(`^\\.(?!(?:${EXT})$)[a-z][\\w-]{2,}$`, "i"), // .dotfile (.env), not a bare extension (.ts)
]
// Paths outside backticks need a folder (`Node.js` is not a file); an optional :line follows.
const BARE_PATH = new RegExp(
  `(^|[\\s(\\[])((?:[\\w.-]+\\/)+[\\w.*-]*\\.(?:${EXT}))(?::\\d+(?:-\\d+)?)?(?=$|[\\s),.;:\\]])`,
  "gi",
)
// Common words, plus the kit's own review vocabulary (pr-reviewer's harm/likelihood/proof
// labels, triage labels, the Risk section's door and proof lines), so a template that every
// PR repeats never shows up as a "repeated finding".
const STOPWORDS = new Set(
  [
    "a an and are as at be but by can could do does for from has have here if in into is it its no not of on one or our should so than that the their then there these this those to too was we were when which will with would you also again please just only very",
    "harm likelihood walked through step suspected stated cited reproduced proven must-fix must fix should-fix nice-to-have overthinking important nit nits two-way one-way door revert undoes undo risk high medium low safe finding findings triage",
  ]
    .join(" ")
    .split(" "),
)
const isBot = (login: string | undefined) => /\[bot\]$/i.test(login ?? "")
const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0)
export const LIST_LIMIT = 500

const unique = <T>(xs: T[]): T[] => [...new Set(xs)]
const byNumber = (a: number, b: number) => a - b

/** Normalizes line ends, then drops HTML comments and fenced code blocks. */
function stripNoise(md: string): string {
  return md
    .replace(/\r\n?/g, "\n")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/^[ \t]*```[\s\S]*?^[ \t]*```.*$/gm, "")
}

const oneLine = (text: string) => stripNoise(text).replace(/\s+/g, " ").trim()

const isPath = (s: string) => !s.includes("...") && PATH_LIKE.some((re) => re.test(s))
const withoutUrls = (text: string) => text.replace(/\b[a-z]+:\/\/\S+/gi, " ")

/** File paths named in backticks (`src/a.ts`, `.claude/hooks/`), then bare ones with a folder
 * (src/a.ts:42), without `:line` suffixes, in order, once each. */
export function filesIn(text: string): string[] {
  const spans = [...text.matchAll(/`([^`\n]+)`/g)].map((m) => m[1]!.trim().replace(/:\d+(-\d+)?$/, ""))
  const prose = withoutUrls(text.replace(/`[^`\n]+`/g, " "))
  const bare = [...prose.matchAll(BARE_PATH)].map((m) => m[2]!)
  return unique([...spans.filter((s) => !/^[a-z]+:\/\//i.test(s) && isPath(s)), ...bare])
}

/** The folder a path lives in (a path ending in "/" is its own folder); "(root)" for top-level files. */
export function areaOf(file: string): string {
  if (file.endsWith("/")) return file.slice(0, -1)
  const slash = file.lastIndexOf("/")
  return slash === -1 ? "(root)" : file.slice(0, slash)
}

const isSeparatorRow = (line: string) => /^\s*\|[\s|:-]+\|\s*$/.test(line) && line.includes("-")
const cells = (line: string) =>
  line
    .trim()
    .replace(/^\||\|$/g, "")
    .split("|")
    .map((c) => c.trim())

/** List items and table rows (not header rows) under headings that match Risk/review/triage/findings/verify-pr. */
export function bodyItems(body: string): string[] {
  const lines = stripNoise(body).split("\n")
  const items: string[] = []
  let inScope = false
  let scopeLevel = 0
  lines.forEach((line, i) => {
    const heading = /^(#{1,6})\s+(.*)$/.exec(line)
    if (heading) {
      const level = heading[1]!.length
      // A deeper heading inherits the scope (### Must-fix under ## Risk); a same or higher one re-decides.
      if (inScope && level > scopeLevel) return
      inScope = SCOPE.test(heading[2]!)
      scopeLevel = level
      return
    }
    if (!inScope) return
    const item = /^\s*(?:[-*+]|\d+[.)])\s+(.+)$/.exec(line)
    if (item) {
      items.push(item[1]!.trim())
      return
    }
    if (/^\s*\|.*\|\s*$/.test(line) && !isSeparatorRow(line) && !isSeparatorRow(lines[i + 1] ?? "")) {
      items.push(cells(line).join(" | "))
    }
  })
  return items
}

/** Every finding on one PR: review comments, reviews, comments, then PR-body items; empty text
 * and [bot] accounts (deploy previews, coverage) skipped. */
export function findingsOf(pr: PrData): Finding[] {
  const make = (source: Source, raw: string, extra: string[] = []): Finding[] => {
    const text = oneLine(raw)
    return text ? [{ pr: pr.number, url: pr.url, source, text, files: unique([...extra, ...filesIn(text)]) }] : []
  }
  return [
    ...pr.reviewComments.filter((c) => !isBot(c.login)).flatMap((c) => make("review comment", c.body, [c.path])),
    ...pr.reviews.filter((r) => !isBot(r.author?.login)).flatMap((r) => make("review", r.body)),
    ...pr.comments.filter((c) => !isBot(c.author?.login)).flatMap((c) => make("comment", c.body)),
    ...bodyItems(pr.body).flatMap((item) => make("PR body", item)),
  ]
}

/** Findings grouped by area, most PRs first, then most findings, then name. */
export function byArea(findings: Finding[]): Area[] {
  const map = new Map<string, { findings: number; prs: Set<number>; files: Set<string> }>()
  for (const f of findings) {
    const areas = f.files.length ? unique(f.files.map(areaOf)) : [NO_FILE]
    for (const area of areas) {
      const entry = map.get(area) ?? { findings: 0, prs: new Set(), files: new Set() }
      entry.findings++
      entry.prs.add(f.pr)
      for (const file of f.files) if (areaOf(file) === area) entry.files.add(file)
      map.set(area, entry)
    }
  }
  return [...map]
    .map(([area, e]) => ({ area, findings: e.findings, prs: [...e.prs].sort(byNumber), files: [...e.files].sort() }))
    .sort((a, b) => b.prs.length - a.prs.length || b.findings - a.findings || cmp(a.area, b.area))
}

/** Content words of a finding, with file paths removed (areas cover them). */
function words(text: string): string[] {
  const noFiles = withoutUrls(
    text.replace(/`([^`\n]+)`/g, (span, inner: string) => (filesIn(span).length ? " " : inner)),
  ).replace(BARE_PATH, "$1 ")
  return (noFiles.toLowerCase().match(/[a-z][a-z0-9-]*/g) ?? []).filter((w) => w.length > 1 && !STOPWORDS.has(w))
}

/** Two- and three-word phrases seen in `minPrs` or more PRs. Phrases on the same PRs that share two
 * words are one repeat: only the first (longest, then alphabetical) stays. */
export function repeated(findings: Finding[], minPrs = 2): Phrase[] {
  const seen = new Map<string, { prs: Set<number>; example: string }>()
  for (const f of findings) {
    const w = words(f.text)
    const grams = new Set<string>()
    for (const n of [2, 3]) for (let i = 0; i + n <= w.length; i++) grams.add(w.slice(i, i + n).join(" "))
    for (const g of grams) {
      const entry = seen.get(g) ?? { prs: new Set(), example: f.text }
      entry.prs.add(f.pr)
      seen.set(g, entry)
    }
  }
  const sorted = [...seen]
    .filter(([, e]) => e.prs.size >= minPrs)
    .map(([phrase, e]) => ({ phrase, prs: [...e.prs].sort(byNumber), example: e.example }))
    .sort(
      (a, b) =>
        b.prs.length - a.prs.length ||
        b.phrase.split(" ").length - a.phrase.split(" ").length ||
        cmp(a.phrase, b.phrase),
    )
  const kept: Phrase[] = []
  const covered: Phrase[] = []
  for (const p of sorted) {
    const mine = p.phrase.split(" ")
    const overlaps = covered.some(
      (q) => q.prs.join() === p.prs.join() && q.phrase.split(" ").filter((w) => mine.includes(w)).length >= 2,
    )
    covered.push(p)
    if (!overlaps) kept.push(p)
  }
  return kept
}

/** Rows of tasks/friction-log.md whose last column starts with "Proposed" (dated rows only). */
export function frictionProposed(md: string): FrictionRow[] {
  return stripNoise(md)
    .split(/\r?\n/)
    .filter((line) => /^\s*\|.*\|\s*$/.test(line) && !isSeparatorRow(line))
    .map(cells)
    .filter((c) => c.length >= 4 && /^\d{4}-\d{2}-\d{2}$/.test(c[0]!) && /^proposed\b/i.test(c[c.length - 1]!))
    .map((c) => ({ date: c[0]!, task: c[1]!, friction: c.slice(2, -1).join(" | "), promoted: c[c.length - 1]! }))
}

/** The date `weeks` weeks before `now`, as YYYY-MM-DD. */
export function windowStart(weeks: number, now: Date = new Date()): string {
  return new Date(now.getTime() - weeks * 7 * 86_400_000).toISOString().slice(0, 10)
}

export function parseWeeks(argv: string[]): number {
  const usage = "usage: bun scripts/review-digest.ts [weeks]"
  if (argv.length > 1) throw new Error(usage)
  if (!argv.length) return 4
  const weeks = Number(argv[0])
  if (!/^\d+$/.test(argv[0]!) || weeks < 1) throw new Error(usage)
  return weeks
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`
const clip = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1)}…` : text)
const cell = (text: string) => text.replace(/\|/g, "\\|")

export function digest(input: {
  prs: PrData[]
  weeks: number
  since: string
  until: string
  friction: string | null
  truncated?: boolean
}): string {
  const { prs, weeks, since, until, friction, truncated = false } = input
  const urls = new Map(prs.map((p) => [p.number, p.url]))
  const links = (numbers: number[]) => numbers.map((n) => `[#${n}](${urls.get(n) ?? ""})`).join(", ")
  const findings = prs.flatMap(findingsOf)
  const count = (s: Source) => findings.filter((f) => f.source === s).length
  const areas = byArea(findings)
  const phrases = repeated(findings)
  const areaCandidates = areas.filter((a) => a.area !== NO_FILE && a.prs.length >= 2)
  const out: string[] = [
    `# Review digest: ${since} to ${until} (${plural(weeks, "week")})`,
    "",
    `${plural(prs.length, "merged PR")}, ${plural(findings.length, "finding")} (${plural(count("review comment"), "review comment")}, ${plural(count("review"), "review")}, ${plural(count("comment"), "comment")}, ${count("PR body")} from PR bodies).`,
    ...(truncated
      ? [
          "",
          `Only the first ${LIST_LIMIT} merged PRs were read (the list limit): run it with fewer weeks for the rest.`,
        ]
      : []),
    "",
    "## Candidates for a check (seen in 2 or more PRs)",
    "",
    "The owner decides each: a check (lint rule, test, check step, hook), a skill line, or No with a reason (agent-workflow-playbook.md, section 3).",
    "",
  ]
  if (!areaCandidates.length && !phrases.length) out.push("No finding came up in two or more PRs.")
  for (const a of areaCandidates)
    out.push(
      `- area \`${a.area}\`: ${plural(a.findings, "finding")} in ${plural(a.prs.length, "PR")} (${links(a.prs)})`,
    )
  for (const p of phrases)
    out.push(`- "${p.phrase}": ${plural(p.prs.length, "PR")} (${links(p.prs)}), e.g. "${clip(p.example, 100)}"`)
  if (areas.length) {
    out.push("", "## By file or area", "", "| area | findings | PRs | files |", "|---|---|---|---|")
    for (const a of areas)
      out.push(
        `| \`${a.area}\` | ${a.findings} | ${links(a.prs)} | ${a.files.map((f) => `\`${f}\``).join(", ") || "-"} |`,
      )
  }
  if (friction !== null) {
    const rows = frictionProposed(friction)
    out.push("", "## Friction log: Proposed rows", "")
    if (!rows.length) out.push("None.")
    else {
      out.push("| Date | Task | Friction / blocker | Promoted to hook / test? |", "|---|---|---|---|")
      for (const r of rows) out.push(`| ${r.date} | ${r.task} | ${r.friction} | ${r.promoted} |`)
    }
  }
  if (findings.length) {
    out.push("", "## All findings", "")
    for (const f of findings) {
      const on = f.files.length ? ` on ${f.files.map((x) => `\`${x}\``).join(", ")}` : ""
      out.push(`- [#${f.pr}](${f.url}) ${f.source}${on}: ${cell(clip(f.text, 200))}`)
    }
  }
  return out.join("\n")
}

if (import.meta.main) {
  const weeks = parseWeeks(process.argv.slice(2))
  const run = (...args: string[]): string => {
    const r = Bun.spawnSync(["gh", ...args])
    if (r.exitCode !== 0) {
      console.error(`review-digest: gh ${args.slice(0, 2).join(" ")} failed (${r.stderr.toString().trim()})`)
      process.exit(2)
    }
    return r.stdout.toString()
  }
  const since = windowStart(weeks)
  // Two steps, like scripts/metrics.ts: list the merged PRs first, then fetch each one,
  // so a long window never hits GitHub's GraphQL node limit.
  const listed: Pick<PrData, "number" | "title" | "url" | "mergedAt">[] = JSON.parse(
    run(
      "pr",
      "list",
      "--state",
      "merged",
      "--limit",
      String(LIST_LIMIT),
      "--search",
      `merged:>=${since}`,
      "--json",
      "number,title,url,mergedAt",
    ),
  )
  const prs: PrData[] = listed
    .sort((a, b) => a.number - b.number)
    .map((pr) => ({
      ...pr,
      ...JSON.parse(run("pr", "view", String(pr.number), "--json", "body,comments,reviews")),
      // Inline review comments (with their file path) are only in the REST API; a read.
      reviewComments: run(
        "api",
        "--paginate",
        `repos/{owner}/{repo}/pulls/${pr.number}/comments`,
        "--jq",
        ".[] | {path, body, login: .user.login} | @json", // one JSON object per line, newlines escaped
      )
        .split("\n")
        .filter(Boolean)
        .map((line) => JSON.parse(line)),
    }))
  const frictionFile = Bun.file("tasks/friction-log.md")
  const friction = (await frictionFile.exists()) ? await frictionFile.text() : null
  const until = new Date().toISOString().slice(0, 10)
  console.log(digest({ prs, weeks, since, until, friction, truncated: listed.length >= LIST_LIMIT }))
}
