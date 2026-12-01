// Testing strategy
// .worktreeinclude (Claude Code copies git-ignored files that match it into each new worktree):
//   the file exists at the repo root and lists .env.local
//   every listed entry is git-ignored here (Claude Code copies only ignored files, and a tracked entry would be a leak)
//   it lists nothing outside the allowlist below (a hand-written copy, so adding an entry needs a test change)
import { expect, test } from "bun:test"
import { readFileSync } from "node:fs"
import { join } from "node:path"

const root = join(import.meta.dir, "..")
const entries = () =>
  readFileSync(join(root, ".worktreeinclude"), "utf8")
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith("#"))

test("covers: .worktreeinclude lists exactly the allowed entries", () => {
  expect(entries()).toEqual([".env.local"])
})

test.each([".env.local"])("covers: %s is git-ignored, so it is copied and never committed", (entry) => {
  const r = Bun.spawnSync(["git", "check-ignore", "-q", "--no-index", entry], { cwd: root })
  expect(r.exitCode).toBe(0)
})
