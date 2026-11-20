import { expect, spyOn, test } from "bun:test"
import { classify, repoDataViolations, runChecks, steps } from "./check"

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

test.each([".env.example", "src/server.ts", "docs/logs.md", "src/private-api.ts", "secrets.md"])("allows %s", (file) => {
  expect(classify(file)).toBeNull()
})

test("lists one line per violation", () => {
  expect(repoDataViolations(["src/a.ts", "logs/x.log", ".env"])).toEqual(["logs/x.log: under logs/", ".env: secret file (.env)"])
})

test("modes pick their steps", () => {
  expect(steps([]).map((s) => s.name)).toEqual(["versions", "repo data", "lint", "typecheck", "test", "build"])
  expect(steps(["--quick", "src/a.test.ts", "./scripts/b.test.ts"]).map((s) => s.name)).toEqual(["repo data", "lint", "typecheck", "bun test ./src/a.test.ts ./scripts/b.test.ts"])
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
