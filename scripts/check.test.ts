import { expect, spyOn, test } from "bun:test"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { classify, repoDataViolations, runChecks, steps } from "./check"

const root = path.resolve(import.meta.dir, "..")
const repoDataScript = path.join(root, "scripts", "repo-data.mjs")
// The pre-commit hook prefers node (fast); fall back to this bun so the test still runs without node.
const node = Bun.which("node") ?? process.execPath

function runRepoData(cwd: string) {
  const proc = Bun.spawnSync([node, repoDataScript], { cwd, stdout: "pipe", stderr: "pipe" })
  return { code: proc.exitCode, stdout: proc.stdout.toString() }
}

function git(cwd: string, ...args: string[]) {
  expect(Bun.spawnSync(["git", ...args], { cwd }).exitCode).toBe(0)
}

test.each([
  [".env", "secret file"],
  [".env.local", "secret file"],
  ["config/.env.production", "secret file"],
  ["private/notes.md", "under private/"],
  ["src/Private/x.ts", "under private/"],
  ["logs/run.log", "under logs/"],
  ["secrets/key.pem", "under secrets/"],
  ["e2e/session.har", "HAR capture"],
  ["test-results/trace.zip", "trace or capture file"],
])("blocks %s", (file, reason) => {
  expect(classify(file)).toContain(reason)
})

test.each([".env.example", "src/server.ts", "docs/logs.md", "src/private-api.ts", "secrets.md"])(
  "allows %s",
  (file) => {
    expect(classify(file)).toBeNull()
  },
)

test("lists one line per violation", () => {
  expect(repoDataViolations(["src/a.ts", "logs/x.log", ".env"])).toEqual([
    "logs/x.log: under logs/",
    ".env: secret file (.env)",
  ])
})

test("modes pick their steps", () => {
  expect(steps([]).map((s) => s.name)).toEqual([
    "versions",
    "repo data",
    "content",
    "lint",
    "typecheck",
    "test",
    "build",
  ])
  expect(steps(["--quick", "src/a.test.ts", "./scripts/b.test.ts"]).map((s) => s.name)).toEqual([
    "repo data",
    "lint",
    "typecheck",
    "bun test ./src/a.test.ts ./scripts/b.test.ts",
  ])
  expect(steps(["--repo-data-only"]).map((s) => s.name)).toEqual(["repo data"])
  expect(() => steps(["--quick"])).toThrow()
  expect(() => steps(["--fast"])).toThrow()
})

test("stops at the first failing step and says which", () => {
  const log = spyOn(console, "log").mockImplementation(() => {})
  const ran: string[] = []
  const step = (name: string, ok: boolean) => ({ name, run: () => (ran.push(name), ok) })
  expect(runChecks([step("a", true), step("b", false), step("c", true)])).toBe(1)
  expect(ran).toEqual(["a", "b"])
  expect(log.mock.calls.at(-1)).toEqual(["check: failed at b"])
  expect(runChecks([step("a", true)])).toBe(0)
  expect(log.mock.calls.at(-1)).toEqual(["check: all passed"])
  log.mockRestore()
})

test("covers: repo-data.mjs passes on this repo under node", () => {
  const { code, stdout } = runRepoData(root)
  expect(stdout.trim()).toBe("repo-data: ok")
  expect(code).toBe(0)
})

test("covers: repo-data.mjs fails when a secret file is staged", () => {
  const repo = mkdtempSync(path.join(os.tmpdir(), "repo-data-"))
  try {
    git(repo, "init", "-q")
    writeFileSync(path.join(repo, ".env"), "PORT=1\n")
    writeFileSync(path.join(repo, "ok.ts"), "export {}\n")
    git(repo, "add", "-f", ".env", "ok.ts")
    const { code, stdout } = runRepoData(repo)
    expect(stdout.trim()).toBe("repo-data: .env: secret file (.env)")
    expect(code).toBe(1)
  } finally {
    rmSync(repo, { recursive: true, force: true })
  }
})

test("covers: the husky pre-commit hook runs repo-data.mjs", () => {
  const hook = readFileSync(path.join(root, ".husky", "pre-commit"), "utf8")
  expect(hook).toContain("node scripts/repo-data.mjs")
  expect(hook).toContain("bun scripts/repo-data.mjs")
})
