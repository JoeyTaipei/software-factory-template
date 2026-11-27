import { expect, test } from "bun:test"
import {
  areaOf,
  bodyItems,
  byArea,
  digest,
  filesIn,
  findingsOf,
  frictionProposed,
  parseWeeks,
  repeated,
  windowStart,
  type Finding,
  type PrData,
} from "./review-digest"

function pr(over: Partial<PrData>): PrData {
  return {
    number: 1,
    title: "feat: x",
    url: "https://github.com/o/r/pull/1",
    mergedAt: "2026-11-20T00:00:00Z",
    body: "",
    comments: [],
    reviews: [],
    reviewComments: [],
    ...over,
  }
}

function finding(over: Partial<Finding>): Finding {
  return { pr: 1, url: "https://github.com/o/r/pull/1", source: "comment", text: "x", files: [], ...over }
}

test.each([
  ["see `scripts/risk.ts`", ["scripts/risk.ts"]],
  ["in `.claude/hooks/` and `package.json`", [".claude/hooks/", "package.json"]],
  ["line `src/a/b.ts:42` and `src/a/b.ts:40-44`", ["src/a/b.ts"]],
  ["not paths: `bun run check`, `risk: high`, `0.2`, `v7.0.1`", []],
  ["a url `https://example.com/a.ts` is not a file", []],
  ["no code at all", []],
])("filesIn(%p)", (text, files) => {
  expect(filesIn(text)).toEqual(files)
})

test.each([
  ["scripts/risk.ts", "scripts"],
  [".claude/hooks/guard-bash.mjs", ".claude/hooks"],
  [".claude/hooks/", ".claude/hooks"],
  ["package.json", "(root)"],
])("areaOf(%p) = %p", (file, area) => {
  expect(areaOf(file)).toBe(area)
})

const BODY = `## Intent

- not a finding: Intent is out of scope

## Risk

high: \`bun scripts/risk.ts\` prints \`risk: high\`, a paragraph, not a finding.

\`\`\`
- inside a code fence, skipped
\`\`\`

<!-- - inside an HTML comment, skipped -->

pr-reviewer findings:
- Important: \`scripts/a.ts\` drops the promise
* Nit: rename x
1. must-fix: missing test for empty input

| finding | triage |
|---|---|
| \`src/b.ts\` swallows errors | must-fix |

### Must-fix triage

- overthinking: extract a helper

## Testing

- not a finding: Testing is out of scope
`

test("bodyItems takes list items and table rows under Risk and review/triage headings only", () => {
  expect(bodyItems(BODY)).toEqual([
    "Important: `scripts/a.ts` drops the promise",
    "Nit: rename x",
    "must-fix: missing test for empty input",
    "`src/b.ts` swallows errors | must-fix",
    "overthinking: extract a helper",
  ])
})

test.each([
  ["## Review findings", true],
  ["### Second-model review", true],
  ["## verify-pr report", true],
  ["## Findings", true],
  ["## What changed", false],
  ["## Risky business plan", false],
])("bodyItems scope for heading %p = %p", (heading, inScope) => {
  expect(bodyItems(`${heading}\n\n- item`).length).toBe(inScope ? 1 : 0)
})

test("findingsOf collects review comments, reviews, comments and body items, skipping empty text", () => {
  const found = findingsOf(
    pr({
      number: 7,
      url: "u7",
      body: "## Risk\n\n- check `src/c.ts`",
      comments: [{ body: "Please also cover `src/d.ts`" }, { body: "  " }],
      reviews: [
        { state: "APPROVED", body: "" },
        { state: "COMMENTED", body: "Looks off in `src/e.ts`" },
      ],
      reviewComments: [{ path: "src/f.ts", body: "off by one, see `src/g.ts`" }],
    }),
  )
  expect(found).toEqual([
    { pr: 7, url: "u7", source: "review comment", text: "off by one, see `src/g.ts`", files: ["src/f.ts", "src/g.ts"] },
    { pr: 7, url: "u7", source: "review", text: "Looks off in `src/e.ts`", files: ["src/e.ts"] },
    { pr: 7, url: "u7", source: "comment", text: "Please also cover `src/d.ts`", files: ["src/d.ts"] },
    { pr: 7, url: "u7", source: "PR body", text: "check `src/c.ts`", files: ["src/c.ts"] },
  ])
})

test("findingsOf collapses whitespace and drops HTML comments in comment text", () => {
  const [f] = findingsOf(pr({ comments: [{ body: "two\n\nlines <!-- hidden -->  here" }] }))
  expect(f!.text).toBe("two lines here")
})

test("byArea groups by area, counts distinct PRs, sorts by PRs then findings then name", () => {
  const areas = byArea([
    finding({ pr: 1, files: ["scripts/a.ts"] }),
    finding({ pr: 2, files: ["scripts/b.ts", "src/x.ts"] }),
    finding({ pr: 2, files: ["src/x.ts"] }),
    finding({ pr: 3, files: [] }),
  ])
  expect(areas).toEqual([
    { area: "scripts", findings: 2, prs: [1, 2], files: ["scripts/a.ts", "scripts/b.ts"] },
    { area: "src", findings: 2, prs: [2], files: ["src/x.ts"] },
    { area: "(no file named)", findings: 1, prs: [3], files: [] },
  ])
})

test("repeated finds a three-word phrase seen in two PRs, ignoring stopwords, case and code marks", () => {
  const out = repeated([
    finding({ pr: 1, text: "Missing test for the empty input case" }),
    finding({ pr: 2, text: "`missing` TEST for empty input, again" }),
    finding({ pr: 2, text: "missing test for empty input twice in one PR" }),
  ])
  // "test empty input" and the two-word phrases cover the same PRs and overlap it, so only the first stays.
  expect(out).toEqual([{ phrase: "missing test empty", prs: [1, 2], example: "Missing test for the empty input case" }])
})

test("repeated keeps two phrases on the same PRs when they share fewer than two words", () => {
  const out = repeated([
    finding({ pr: 1, text: "swallows network error. Separately: flaky retry loop" }),
    finding({ pr: 2, text: "flaky retry loop; unrelated: swallows network error" }),
  ])
  expect(out.map((r) => r.phrase)).toEqual(["flaky retry loop", "swallows network error"])
})

test("repeated drops file paths from wording (areas cover them)", () => {
  const out = repeated([
    finding({ pr: 1, text: "see `src/pay/client.ts`" }),
    finding({ pr: 2, text: "also `src/pay/client.ts`" }),
  ])
  expect(out).toEqual([])
})

test("repeated ignores a phrase repeated inside one PR only", () => {
  const out = repeated([
    finding({ pr: 1, text: "swallows the error silently" }),
    finding({ pr: 1, text: "swallows the error silently again" }),
  ])
  expect(out).toEqual([])
})

test("repeated keeps one phrase per identical PR set when the phrases overlap", () => {
  const out = repeated([
    finding({ pr: 1, text: "alpha beta gamma delta" }),
    finding({ pr: 2, text: "alpha beta gamma delta" }),
  ])
  expect(out.map((r) => r.phrase)).toEqual(["alpha beta gamma"])
})

const FRICTION = `# Friction log

## Template

| Date | Task | Friction / blocker | Promoted to hook / test? |
|---|---|---|---|
| YYYY-MM-DD | task number or PR | What happened | No / Proposed: <hook> |

## Entries

| Date | Task | Friction / blocker | Promoted to hook / test? |
|---|---|---|---|
| 2026-11-25 | #12 | bun slow on Windows | Proposed: run hooks with node |
| 2026-11-24 | #11 | stale doc | Yes: PR 13 |
| 2026-11-23 | #10 | flaky e2e | No |
`

test("frictionProposed returns Proposed rows and skips the template placeholder row", () => {
  expect(frictionProposed(FRICTION)).toEqual([
    { date: "2026-11-25", task: "#12", friction: "bun slow on Windows", promoted: "Proposed: run hooks with node" },
  ])
})

test("windowStart is the date `weeks` weeks before now", () => {
  expect(windowStart(4, new Date("2026-11-27T10:00:00Z"))).toBe("2026-10-30")
})

test.each([
  [[], 4],
  [["2"], 2],
])("parseWeeks(%p) = %p", (argv, weeks) => {
  expect(parseWeeks(argv)).toBe(weeks)
})

test.each([[["0"]], [["x"]], [["2", "3"]]])("parseWeeks(%p) throws usage", (argv) => {
  expect(() => parseWeeks(argv)).toThrow("usage")
})

test("digest prints the window, counts, candidates seen in two or more PRs, areas, phrases, friction and all findings", () => {
  const prs = [
    pr({
      number: 1,
      url: "https://github.com/o/r/pull/1",
      reviewComments: [{ path: "src/pay.ts", body: "missing test for empty input" }],
    }),
    pr({
      number: 2,
      url: "https://github.com/o/r/pull/2",
      comments: [{ body: "missing test for empty `src/pay.ts`" }],
    }),
    pr({ number: 3, url: "https://github.com/o/r/pull/3" }),
  ]
  const md = digest({ prs, weeks: 4, since: "2026-10-30", until: "2026-11-27", friction: FRICTION })
  expect(md).toContain("# Review digest: 2026-10-30 to 2026-11-27 (4 weeks)")
  expect(md).toContain("3 merged PRs, 2 findings (1 review comment, 0 reviews, 1 comment, 0 from PR bodies)")
  expect(md).toContain(
    "- area `src`: 2 findings in 2 PRs ([#1](https://github.com/o/r/pull/1), [#2](https://github.com/o/r/pull/2))",
  )
  expect(md).toContain(
    '- "missing test empty": 2 PRs ([#1](https://github.com/o/r/pull/1), [#2](https://github.com/o/r/pull/2))',
  )
  expect(md).toContain(
    "| `src` | 2 | [#1](https://github.com/o/r/pull/1), [#2](https://github.com/o/r/pull/2) | `src/pay.ts` |",
  )
  expect(md).toContain("| 2026-11-25 | #12 | bun slow on Windows | Proposed: run hooks with node |")
  expect(md).toContain(
    "- [#1](https://github.com/o/r/pull/1) review comment on `src/pay.ts`: missing test for empty input",
  )
})

test("digest with no findings says so instead of printing empty tables", () => {
  const md = digest({ prs: [pr({})], weeks: 1, since: "2026-11-20", until: "2026-11-27", friction: null })
  expect(md).toContain("1 merged PR, 0 findings")
  expect(md).toContain("No finding came up in two or more PRs.")
  expect(md).not.toContain("| area |")
  expect(md).not.toContain("## Friction log")
})

test("digest truncates long finding text in the full list", () => {
  const long = "word ".repeat(100).trim()
  const md = digest({
    prs: [pr({ comments: [{ body: long }] })],
    weeks: 1,
    since: "2026-11-20",
    until: "2026-11-27",
    friction: null,
  })
  const line = md.split("\n").find((l) => l.startsWith("- [#1]"))!
  expect(line.endsWith("…")).toBe(true)
  expect(line.length).toBeLessThan(260)
})

// Regressions from the pr-reviewer findings on this script.

test.each([
  ["code identifiers are not files: `process.env`, `console.log`, `JSON.parse`, `req.body`", []],
  ["refs and packages are not files: `origin/main`, `origin/main...HEAD`, `@types/node`, `owner/repo`", []],
  ["`src/auth/` and `docs/spec.md`", ["src/auth/", "docs/spec.md"]],
  ["bare path scripts/review-digest.ts:42 and (src/a.ts)", ["scripts/review-digest.ts", "src/a.ts"]],
  ["a bare url https://example.com/a.ts is not a file", []],
])("filesIn(%p) regression", (text, files) => {
  expect(filesIn(text)).toEqual(files)
})

test("bodyItems reads CRLF bodies, including a fence right after a heading or an item", () => {
  const body = [
    "## What changed",
    "",
    "- not a finding",
    "",
    "## Risk",
    "",
    "```",
    "risk: high",
    "```",
    "",
    "- `src/a.ts` drops the promise",
    "- after",
    "```",
    "code",
    "```",
    "",
    "## Testing",
    "",
    "```",
    "tail",
    "```",
    "- not a finding either",
  ].join("\r\n")
  expect(bodyItems(body)).toEqual(["`src/a.ts` drops the promise", "after"])
})

test("a sub-heading inherits its parent's scope until a heading at the same or a higher level", () => {
  expect(bodyItems("## Risk\n\n### Must-fix\n- a\n\n### Spec pass\n- b\n\n## Testing\n- no")).toEqual(["a", "b"])
  expect(bodyItems("## Intent\n### Review notes\n- yes\n#### Details\n- also\n## Testing\n- no")).toEqual([
    "yes",
    "also",
  ])
})

test("the kit's own review wording is never a repeated phrase", () => {
  const out = repeated([
    finding({ pr: 1, text: "`src/a.ts:10` drops the promise; harm 4, likelihood 3, walked through | must-fix" }),
    finding({ pr: 2, text: "`lib/b.ts:5` wrong date parse; harm 3, likelihood 4, walked through | must-fix" }),
    finding({ pr: 1, text: "Two-way door: a revert undoes it. Suspected, overthinking, Important, Nit." }),
    finding({ pr: 2, text: "two-way door, a revert undoes it; suspected; overthinking; important; nit" }),
  ])
  expect(out).toEqual([])
})

test("findingsOf skips comments, reviews and review comments by [bot] accounts", () => {
  const found = findingsOf(
    pr({
      comments: [
        { author: { login: "vercel[bot]" }, body: "Preview ready" },
        { author: { login: "joey" }, body: "real one" },
      ],
      reviews: [{ author: { login: "github-actions[bot]" }, state: "COMMENTED", body: "Coverage 90%" }],
      reviewComments: [{ path: "src/a.ts", body: "auto note", login: "some-linter[bot]" }],
    }),
  )
  expect(found.map((f) => f.text)).toEqual(["real one"])
})

test("a phrase chained to a kept one through a dropped one on the same PRs collapses into it", () => {
  // Pinned on purpose: both point the owner to the same PRs, where the second one is in plain view.
  const out = repeated([
    finding({ pr: 1, text: "missing retry on network error" }),
    finding({ pr: 1, text: "swallows network error" }),
    finding({ pr: 2, text: "missing retry on network error" }),
    finding({ pr: 2, text: "swallows network error" }),
  ])
  expect(out.map((r) => r.phrase)).toEqual(["missing retry network"])
})

test("digest warns when the PR list hit the fetch limit", () => {
  const md = digest({ prs: [], weeks: 4, since: "2026-10-30", until: "2026-11-27", friction: null, truncated: true })
  expect(md).toContain("Only the first 500 merged PRs were read")
})

test.each([
  ["`.env` and `.gitignore` are dotfiles", [".env", ".gitignore"]],
  ["a bare extension `.ts` or `.json` is not a file", []],
])("filesIn(%p) dotfiles", (text, files) => {
  expect(filesIn(text)).toEqual(files)
})
