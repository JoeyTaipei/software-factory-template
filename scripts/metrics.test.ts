import { expect, test } from "bun:test"
import { median, parseArgs, summarize, table, touches, weekStart, type Pr } from "./metrics"

const agent = { messageHeadline: "feat: x", messageBody: "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>" }
const human = { messageHeadline: "fix: typo", messageBody: "" }

function pr(over: Partial<Pr>): Pr {
  return {
    number: 1,
    title: "feat: x",
    createdAt: "2026-11-16T00:00:00Z",
    mergedAt: "2026-11-16T06:00:00Z",
    comments: [],
    reviews: [],
    commits: [agent],
    ...over,
  }
}

test.each([
  ["2026-11-16T09:00:00Z", "2026-11-16"], // Monday
  ["2026-11-22T23:59:00Z", "2026-11-16"], // Sunday belongs to the Monday before
  ["2026-11-23T00:00:00Z", "2026-11-23"],
  ["2027-01-01T12:00:00Z", "2026-12-28"], // across a year end
])("weekStart(%s) = %s", (iso, monday) => {
  expect(weekStart(iso)).toBe(monday)
})

test("touches counts comments, reviews and commits without the Claude trailer", () => {
  expect(touches(pr({}))).toBe(0)
  expect(touches(pr({ comments: [{}], reviews: [{}, {}], commits: [agent, human] }))).toBe(4)
})

test("median of odd, even and empty lists", () => {
  expect(median([5, 1, 3])).toBe(3)
  expect(median([4, 1, 3, 2])).toBe(2.5)
  expect(median([])).toBeNull()
})

test("summarize groups by merge week, keeps empty weeks and skips unmerged PRs", () => {
  const now = new Date("2026-11-20T12:00:00Z")
  const rows = summarize(
    [
      pr({ number: 1 }),
      pr({
        number: 2,
        title: "fix(auth): y",
        createdAt: "2026-11-17T00:00:00Z",
        mergedAt: "2026-11-17T10:00:00Z",
        comments: [{}, {}],
      }),
      pr({ number: 3, mergedAt: null }),
      pr({ number: 4, createdAt: "2026-11-02T00:00:00Z", mergedAt: "2026-11-03T00:00:00Z" }),
    ],
    3,
    now,
  )
  expect(rows.map((r) => r.week)).toEqual(["2026-11-02", "2026-11-09", "2026-11-16"])
  expect(rows[0]).toMatchObject({ merged: 1, medianHours: 24, touchesPerPr: 0, noTouch: 1, fixPrs: 0 })
  expect(rows[1]).toMatchObject({ merged: 0, medianHours: null, touchesPerPr: null, noTouch: null, fixPrs: 0 })
  expect(rows[2]).toMatchObject({ merged: 2, medianHours: 8, touchesPerPr: 1, noTouch: 0.5, fixPrs: 1 })
})

test("table prints dashes for empty weeks", () => {
  const lines = table([
    { week: "2026-11-09", merged: 0, medianHours: null, touchesPerPr: null, noTouch: null, fixPrs: 0 },
  ])
  expect(lines[2]).toBe("| 2026-11-09 | 0 | - | - | - | 0 |")
})

test("touches skips comments, reviews and commits by an agent account login", () => {
  const byBot = { author: { login: "acme-bot" } }
  const byOwner = { author: { login: "owner" } }
  const botCommit = { messageHeadline: "feat: y", messageBody: "", authors: [{ login: "acme-bot" }] }
  const ownerCommit = { messageHeadline: "fix: z", messageBody: "", authors: [{ login: "owner" }] }
  const p = pr({ comments: [byBot, byOwner], reviews: [byBot, byOwner], commits: [botCommit, ownerCommit, agent] })
  expect(touches(p, ["acme-bot"])).toBe(3)
  expect(touches(p)).toBe(6) // without the agent login, only the trailer marks agent work
})

test("touches matches the agent login case-insensitively and ignores missing authors", () => {
  const p = pr({ comments: [{ author: { login: "Acme-Bot" } }, { author: null }, {}], commits: [] })
  expect(touches(p, ["acme-bot"])).toBe(2)
})

test("summarize passes the agent logins to touches", () => {
  const now = new Date("2026-11-20T12:00:00Z")
  const rows = summarize([pr({ reviews: [{ author: { login: "acme-bot" } }] })], 1, now, ["acme-bot"])
  expect(rows[0]).toMatchObject({ merged: 1, touchesPerPr: 0, noTouch: 1 })
})

test.each([
  [["4"], { weeks: 4, agents: [] }],
  [[], { weeks: 4, agents: [] }],
  [["2", "--agent=acme-bot,other-bot"], { weeks: 2, agents: ["acme-bot", "other-bot"] }],
  [["--agent=acme-bot"], { weeks: 4, agents: ["acme-bot"] }],
])("parseArgs(%p)", (argv, expected) => {
  expect(parseArgs(argv)).toEqual(expected)
})

test.each([[["0"]], [["x"]], [["2", "--bogus"]]])("parseArgs(%p) throws usage", (argv) => {
  expect(() => parseArgs(argv)).toThrow("usage")
})
