// Testing strategy
// - placeholder text: each of the four placeholders flagged; near-misses not flagged (lower-case
//   "tbd", "TBDX", "dolorem"); "Lorem" flagged in any case; exempt paths not read for placeholders.
// - secret env-var names: each suffix kind flagged in a shipped code file; not flagged in a
//   server-only path, in a non-code file, for a listed public name, for lower-case or
//   underscore-free words.
// - output: "file:line: reason", 1-based lines (CRLF too), one line per reason per line, never the
//   matched name or any value on the line.
// - the whole Template passes with the committed config.
import { expect, spyOn, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { type ContentConfig, contentProblems, main } from "./content-check"

const root = path.resolve(import.meta.dir, "..")

// Every test sets its own config, so a later edit to the committed config can't make one pass vacuously.
const config: ContentConfig = {
  exempt: ["templates/**"],
  placeholderExempt: [".github/ISSUE_TEMPLATE/**"],
  serverOnly: ["src/server/**", "scripts/**"],
  codeExtensions: [".ts", ".tsx", ".js"],
  publicNames: ["NEXT_PUBLIC_MAP_TOKEN"],
}

const check = (file: string, text: string, cfg: ContentConfig = config) => contentProblems([{ path: file, text }], cfg)

test.each([
  ["Hello [CLIENT],", "[CLIENT]"],
  ["Signed on [DATE].", "[DATE]"],
  ["Price: TBD", "TBD"],
  ["Lorem ipsum dolor sit amet", "lorem"],
  ["some lorem text", "lorem"],
])("covers: placeholder in %p is flagged", (line, label) => {
  expect(check("docs/offer.md", `# Offer\n${line}\n`)).toEqual([
    `docs/offer.md:2: placeholder ${label} left in a shipped file`,
  ])
})

test.each(["to be decided (tbd)", "TBDX is a product code", "dolorem", "[client] lower case", "CLIENT and DATE"])(
  "covers: near-miss %p is not a placeholder",
  (line) => {
    expect(check("docs/offer.md", line)).toEqual([])
  },
)

test("covers: templates/** and placeholder-exempt paths are not read for placeholders", () => {
  expect(check("templates/SPEC.md", "Client: [CLIENT], due [DATE], TBD")).toEqual([])
  expect(check(".github/ISSUE_TEMPLATE/requirement.yml", 'options: ["Other", "TBD"]')).toEqual([])
})

test("covers: a fully exempt path is not read for secret names either", () => {
  expect(check("templates/app/page.tsx", "process.env.STRIPE_SECRET_KEY")).toEqual([])
})

test("covers: a placeholder-exempt path is still read for secret names", () => {
  const cfg: ContentConfig = { ...config, placeholderExempt: ["src/app/**"] }
  expect(check("src/app/page.tsx", "TBD process.env.OPENAI_API_KEY", cfg)).toEqual([
    "src/app/page.tsx:1: secret env-var name (*_API_KEY) outside the server-only folders",
  ])
})

test.each([
  ["process.env.STRIPE_SECRET_KEY", "*_SECRET*"],
  ["process.env.OPENAI_API_KEY", "*_API_KEY"],
  ["Bun.env.GITHUB_TOKEN", "*_TOKEN"],
  ["process.env.SUPABASE_SERVICE_ROLE_KEY", "*SERVICE_ROLE*"],
  ["const role = env.SERVICE_ROLE", "*SERVICE_ROLE*"],
  ["process.env.DB_PASSWORD", "*_PASSWORD"],
  ["process.env.GCP_PRIVATE_KEY", "*_PRIVATE_KEY"],
])("covers: %p in shipped code is flagged as %p", (line, label) => {
  expect(check("src/app/page.tsx", `export {}\n\n${line}\n`)).toEqual([
    `src/app/page.tsx:3: secret env-var name (${label}) outside the server-only folders`,
  ])
})

test.each([
  ["src/server/db.ts", "process.env.SUPABASE_SERVICE_ROLE_KEY", "server-only folder"],
  ["scripts/seed.ts", "process.env.DB_PASSWORD", "server-only folder"],
  ["docs/setup.md", "Set STRIPE_SECRET_KEY in the host's settings.", "not a code file"],
  ["src/app/map.tsx", "process.env.NEXT_PUBLIC_MAP_TOKEN", "listed public name"],
  ["src/app/a.ts", "const api_token = 1", "lower case"],
  ["src/app/b.ts", "const TOKEN = 1; const SECRET = 2", "no underscore"],
  ["src/app/c.ts", "const MAX_TOKENS = 4096", "TOKENS is not TOKEN"],
  ["src/app/d.ts", "const MIN_PASSWORD_LENGTH = 12", "PASSWORD not at the end"],
  ["src/app/e.ts", 'const OAUTH_TOKEN_URL = "/oauth/token"', "TOKEN not at the end"],
  ["src/app/f.ts", 'headers[API_KEY_HEADER] = "x"', "API_KEY not at the end"],
  ["src/app/g.ts", "if (s.length > MAX_TOKEN_LENGTH) throw", "TOKEN not at the end"],
  ["src/app/h.ts", "const GCP_PRIVATE_KEY_ID = 1", "PRIVATE_KEY not at the end"],
])("covers: %s with %p is not flagged (%s)", (file, line) => {
  expect(check(file, line)).toEqual([])
})

test("covers: output never holds the matched name or a value from the line", () => {
  const out = check("src/app/page.tsx", 'const key = process.env.STRIPE_SECRET_KEY ?? "sk_live_abc123" // TBD')
  expect(out).toEqual([
    "src/app/page.tsx:1: placeholder TBD left in a shipped file",
    "src/app/page.tsx:1: secret env-var name (*_SECRET*) outside the server-only folders",
  ])
  expect(out.join("\n")).not.toContain("STRIPE")
  expect(out.join("\n")).not.toContain("sk_live")
})

test("covers: one line per reason per line, 1-based line numbers with CRLF endings", () => {
  expect(check("docs/a.md", "ok\r\nTBD and TBD again\r\nok\r\n[DATE] [DATE]\r\n")).toEqual([
    "docs/a.md:2: placeholder TBD left in a shipped file",
    "docs/a.md:4: placeholder [DATE] left in a shipped file",
  ])
})

test("covers: Windows separators in a path still match the config globs", () => {
  expect(check("templates\\SPEC.md", "TBD")).toEqual([])
})

test("covers: the Template passes with the committed config", () => {
  const log = spyOn(console, "log").mockImplementation(() => {})
  try {
    expect(main(root)).toBe(0)
    expect(log.mock.calls).toEqual([["content-check: ok"]])
  } finally {
    log.mockRestore()
  }
})

test("covers: main prints one line per problem in a git repo and exits 1", () => {
  const repo = mkdtempSync(path.join(os.tmpdir(), "content-check-"))
  const log = spyOn(console, "log").mockImplementation(() => {})
  try {
    expect(Bun.spawnSync(["git", "init", "-q"], { cwd: repo }).exitCode).toBe(0)
    mkdirSync(path.join(repo, "docs"))
    writeFileSync(path.join(repo, "docs", "offer.md"), "Dear [CLIENT]\n")
    writeFileSync(path.join(repo, "untracked.md"), "TBD\n")
    expect(Bun.spawnSync(["git", "add", "docs/offer.md"], { cwd: repo }).exitCode).toBe(0)
    expect(main(repo, config)).toBe(1)
    expect(log.mock.calls).toEqual([["content-check: docs/offer.md:1: placeholder [CLIENT] left in a shipped file"]])
  } finally {
    log.mockRestore()
    rmSync(repo, { recursive: true, force: true })
  }
})
