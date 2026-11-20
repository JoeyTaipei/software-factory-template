import { afterAll, describe, expect, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmdirSync, rmSync, symlinkSync, unlinkSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { allowedOutside, decide, inside } from "./protect-paths"

const RUNTIME = Bun.which("node") ?? process.execPath // as .claude/settings.json: node first
const sandbox = mkdtempSync(path.join(os.tmpdir(), "protect-paths-"))
const repo = path.join(sandbox, "repo")
mkdirSync(path.join(repo, ".claude", "worktrees", "task-1"), { recursive: true })
afterAll(() => rmSync(sandbox, { recursive: true, force: true }))

const edit = (filePath: string, tool = "Edit") => decide({ tool_name: tool, cwd: repo, tool_input: { file_path: filePath } }, repo)

describe("protect-paths in the repo", () => {
  test.each([
    ".claude/settings.json",
    ".claude/settings.local.json",
    ".claude/hooks/guard-bash.ts",
    ".claude/agents/pr-reviewer.md",
    ".claude/skills/verify-pr/SKILL.md",
    ".claude/skills/../settings.json",
    ".claude/skills/x/.claude/settings.json",
    ".CLAUDE/Settings.json",
    ".env",
    ".env.local",
    "config/.env.production",
    "secrets/key.txt",
    "src/../.claude/settings.json",
  ])("blocks %s", (rel) => {
    expect(edit(rel)).toHaveProperty("block")
  })

  test.each([".github/workflows/ci.yml", ".github/workflows/new.yml"])("asks before %s", (rel) => {
    expect(edit(rel)).toHaveProperty("ask")
  })

  test.each(["src/server.ts", ".env.example", ".claude/skills/quick-check/SKILL.md", "docs/decisions.md", "secrets.md"])(
    "allows %s",
    (rel) => {
      expect(edit(rel)).toBeNull()
    },
  )

  test.each(["Write", "Edit", "MultiEdit"])("checks the %s tool", (tool) => {
    expect(edit(".claude/settings.json", tool)).toHaveProperty("block")
  })

  test("resolves a relative path against cwd", () => {
    expect(decide({ cwd: path.join(repo, "src"), tool_input: { file_path: "../.claude/settings.json" } }, repo)).toHaveProperty("block")
  })

  test("blocks a call with no file path", () => {
    expect(decide({ tool_input: {} }, repo)).toHaveProperty("block")
  })
})

describe("protect-paths in a worktree", () => {
  const wt = ".claude/worktrees/task-1"
  test("allows ordinary files", () => expect(edit(`${wt}/src/app.ts`)).toBeNull())
  test("allows skills", () => expect(edit(`${wt}/.claude/skills/quick-check/SKILL.md`)).toBeNull())
  test("blocks its own .claude/", () => expect(edit(`${wt}/.claude/settings.json`)).toHaveProperty("block"))
  test("blocks verify-pr", () => expect(edit(`${wt}/.claude/skills/verify-pr/SKILL.md`)).toHaveProperty("block"))
  test("asks before CI files", () => expect(edit(`${wt}/.github/workflows/ci.yml`)).toHaveProperty("ask"))
  test("blocks an escape into the repo's .claude/", () =>
    expect(edit(`${wt}/../../settings.json`)).toHaveProperty("block"))
})

describe("protect-paths outside the repo", () => {
  test("allows the allowed folders", () => {
    for (const folder of allowedOutside(repo)) expect(edit(path.join(folder, "note.md"))).toBeNull()
  })

  test.each([
    ["a sibling of the repo with the same prefix", () => path.join(sandbox, "repo-evil", "x.ts")],
    ["an escape out of the repo", () => path.join(repo, "..", "x.ts")],
    ["an escape out of the temp folder", () => path.join(os.tmpdir(), "claude", "..", "x.ts")],
    ["the home folder", () => path.join(os.homedir(), ".bashrc")],
  ])("blocks %s", (_label, file) => {
    expect(edit(file())).toHaveProperty("block")
  })

  test("follows a symlink out of an allowed folder", () => {
    const allowed = path.join(os.tmpdir(), "claude", `protect-paths-link-${process.pid}`)
    mkdirSync(path.dirname(allowed), { recursive: true })
    try {
      symlinkSync(sandbox, allowed, "junction")
    } catch {
      return // symlinks need extra rights on some Windows setups; the rule is covered on Linux CI
    }
    try {
      expect(edit(path.join(allowed, "x.ts"))).toHaveProperty("block")
    } finally {
      removeLink(allowed)
    }
  })

  test("whole folders, not string prefixes", () => {
    expect(inside(path.join(sandbox, "plans-evil", "a"), path.join(sandbox, "plans"))).toBe(false)
    expect(inside(path.join(sandbox, "plans", "a"), path.join(sandbox, "plans"))).toBe(true)
  })
})

test("as a process: exit 2 when blocked, ask JSON when asking", async () => {
  const run = async (file: string) => {
    const proc = Bun.spawn([RUNTIME, path.join(import.meta.dir, "protect-paths.ts")], {
      stdin: new TextEncoder().encode(JSON.stringify({ tool_name: "Edit", cwd: repo, tool_input: { file_path: file } })),
      env: { ...process.env, CLAUDE_PROJECT_DIR: repo },
      stdout: "pipe",
      stderr: "pipe",
    })
    return { code: await proc.exited, stdout: await new Response(proc.stdout).text() }
  }
  expect((await run(".claude/settings.json")).code).toBe(2)
  const asked = await run(".github/workflows/ci.yml")
  expect(asked.code).toBe(0)
  expect(JSON.parse(asked.stdout).hookSpecificOutput.permissionDecision).toBe("ask")
})

/** Remove a symlink or Windows junction without touching what it points to. */
function removeLink(link: string) {
  try {
    unlinkSync(link)
  } catch {
    rmdirSync(link)
  }
}
