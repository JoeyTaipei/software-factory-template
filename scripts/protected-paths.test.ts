// Testing strategy
// - changed files: none / only unprotected / one protected / mixed / a rename (old path protected)
// - the protected list: every member matches its representative file, and the list is exactly these members
// - CLI: exit code and output for a protected and an unprotected stdin
import { expect, test } from "bun:test"
import path from "node:path"
import table from "./risk-paths.json"
import { parseChanged, verdict } from "./protected-paths"

// Hand-written copy of the protected list: deleting a member from risk-paths.json fails the last table test.
const EXPECTED: [glob: string, example: string][] = [
  [".claude/hooks/**", ".claude/hooks/guard-bash.mjs"],
  [".claude/settings*.json", ".claude/settings.json"],
  [".claude/skills/verify-pr/**", ".claude/skills/verify-pr/SKILL.md"],
  [".github/**", ".github/pull_request_template.md"],
  [".husky/**", ".husky/pre-commit"],
  ["scripts/risk-paths.json", "scripts/risk-paths.json"],
  ["scripts/risk.ts", "scripts/risk.ts"],
  ["scripts/check.ts", "scripts/check.ts"],
  ["scripts/check-versions.ts", "scripts/check-versions.ts"],
  ["scripts/protected-paths.ts", "scripts/protected-paths.ts"],
  ["scripts/content-check.ts", "scripts/content-check.ts"],
  ["scripts/content-check.config.ts", "scripts/content-check.config.ts"],
  ["scripts/scope-check.ts", "scripts/scope-check.ts"],
  ["package.json", "package.json"],
  ["bun.lock", "bun.lock"],
  [".oxlintrc.json", ".oxlintrc.json"],
  ["tsconfig.json", "tsconfig.json"],
  ["bunfig.toml", "bunfig.toml"],
  ["stryker.config.json", "stryker.config.json"],
  ["playwright.config.ts", "playwright.config.ts"],
]

test.each(EXPECTED)("covers: %s is protected (%s)", (_glob, example) => {
  expect(verdict([example]).code).toBe(1)
})

test("covers: the protected list is exactly the expected members", () => {
  expect([...table.protected].sort()).toEqual(EXPECTED.map(([glob]) => glob).sort())
})

test("covers: no changed files passes", () => {
  expect(verdict([])).toEqual({ code: 0, lines: ["protected-paths: none"] })
})

test("covers: only unprotected files pass", () => {
  const files = [
    "src/server.ts",
    "README.md",
    "docs/decisions.md",
    ".claude/skills/quick-check/SKILL.md",
    "scripts/metrics.ts",
  ]
  expect(verdict(files)).toEqual({ code: 0, lines: ["protected-paths: none"] })
})

test("covers: one protected file among others fails and names only it", () => {
  expect(verdict(["src/server.ts", "scripts/check.ts", "README.md"])).toEqual({
    code: 1,
    lines: [
      "protected-paths: scripts/check.ts",
      "protected-paths: this PR changes protected files, so the owner merges it (GitHub bypass); /verify-pr never does",
    ],
  })
})

test("covers: a rename out of a protected path still fails (the API lists both paths)", () => {
  const files = parseChanged("docs/old-hook.mjs\n.claude/hooks/guard-bash.mjs\n")
  expect(verdict(files).code).toBe(1)
})

test("covers: parseChanged trims, drops blank lines and Windows line ends", () => {
  expect(parseChanged("  a.ts \r\n\r\nb.ts\n")).toEqual(["a.ts", "b.ts"])
})

const script = path.join(import.meta.dir, "protected-paths.ts")
async function run(stdin: string) {
  const proc = Bun.spawn([process.execPath, script], {
    stdin: new TextEncoder().encode(stdin),
    stdout: "pipe",
    stderr: "pipe",
  })
  const [code, stdout] = await Promise.all([proc.exited, new Response(proc.stdout).text()])
  return { code, stdout }
}

// Bun takes ~30 s to start a script on Windows, so the CLI tests get a long timeout.
test("covers: CLI exits 1 on a protected file and 0 otherwise", async () => {
  const hit = await run("src/server.ts\nscripts/check.ts\n")
  expect(hit.code).toBe(1)
  expect(hit.stdout).toContain("protected-paths: scripts/check.ts")
  const miss = await run("src/server.ts\n")
  expect(miss.code).toBe(0)
  expect(miss.stdout.trim()).toBe("protected-paths: none")
}, 180_000)
