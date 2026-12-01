// Testing strategy
// - taskFiles(plan, task): task found with Files (inline backticked paths, a folder, a glob, a
//   note after a path), found without Files (the next task's Files never leak in), not found,
//   a longer number sharing a prefix (2.4 vs 2.40), "./" and "\" in a path.
// - allowedPathsBlock(body): a list block, a list after a blank line, an inline block, a header
//   with no items, no block.
// - outOfScope(changed, allowed): exact file, "**" glob, "*" not crossing folders, the
//   always-allowed files with an empty list, docs/spec.md not always allowed, "\" separators,
//   a literal path with [brackets] (Next.js routes), order kept.
// - main(argv, cwd) in a real git repo: in scope (0), out of scope (1, one line per path),
//   the plan is read from the base so a branch can't widen its own Files, an Allowed paths block
//   from a body file, and every "can't check" case (2): no source, two sources, unknown task,
//   task without Files, body without a block. A move out of another task's area and a delete both
//   count, and a non-ASCII path prints as itself.
import { expect, spyOn, test } from "bun:test"
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { ALWAYS_ALLOWED, allowedPathsBlock, main, outOfScope, taskFiles } from "./scope-check"

const plan = `# Implementation plan

## Phase 2: Billing

### 2.3 Tax rules

**Description:** Tax per line.
**Files:** \`src/billing/tax.ts\`, \`src/billing/tax.test.ts\`. **Scope:** S. **Risk:** high (money).
**Ask first:** none.

### 2.4 Address form

**Files:** \`src/address/\`, \`src/forms/*.tsx\`, \`./docs/spec.md\` (Address section), \`e2e\\address.spec.ts\`. **Scope:** M.

### 2.5 By-hand setup · by hand

**Description:** The owner sets up the host.

### 2.40 Something else

**Files:** \`src/other.ts\`. **Scope:** S.
`

test("covers: a task's Files, with a folder, a glob, a note, ./ and \\ normalised", () => {
  expect(taskFiles(plan, "2.4")).toEqual(["src/address/**", "src/forms/*.tsx", "docs/spec.md", "e2e/address.spec.ts"])
  expect(taskFiles(plan, "2.3")).toEqual(["src/billing/tax.ts", "src/billing/tax.test.ts"])
})

test("covers: 2.4 and 2.40 share a prefix but are different tasks", () => {
  expect(taskFiles(plan, "2.40")).toEqual(["src/other.ts"])
  expect(taskFiles(plan, "2.4")).not.toContain("src/other.ts")
})

test("covers: a task without Files gives [] and never takes the next task's Files", () => {
  expect(taskFiles(plan, "2.5")).toEqual([])
})

test("covers: an unknown task gives null", () => {
  expect(taskFiles(plan, "9.9")).toBeNull()
  expect(taskFiles(plan, "2")).toBeNull()
})

test("covers: an Allowed paths list block in a PR body", () => {
  const body =
    "## What changed\n\nStuff.\n\nAllowed paths:\n- `src/a.ts`\n- docs/guide/\n* scripts/*.ts\n\nTesting: ran it.\n- not/a/path.ts\n"
  expect(allowedPathsBlock(body)).toEqual(["src/a.ts", "docs/guide/**", "scripts/*.ts"])
})

test("covers: an inline Allowed paths block, bold or not", () => {
  expect(allowedPathsBlock("**Allowed paths:** `src/a.ts`, `docs/`\n")).toEqual(["src/a.ts", "docs/**"])
  expect(allowedPathsBlock("allowed paths: `src/b.ts`\r\n")).toEqual(["src/b.ts"])
})

test("covers: a blank line between the header and the list", () => {
  expect(allowedPathsBlock("Allowed paths:\n\n- `src/a.ts`\n- src/b/\n\nDone.\n")).toEqual(["src/a.ts", "src/b/**"])
})

test("covers: a header with no items gives [], no header gives null", () => {
  expect(allowedPathsBlock("Allowed paths:\n\nnothing here\n")).toEqual([])
  expect(allowedPathsBlock("## Intent\n\nNo block.\n")).toBeNull()
})

test("covers: exact files, ** globs, and * that stays inside one folder", () => {
  const allowed = ["src/a.ts", "src/address/**", "src/forms/*.tsx"]
  const changed = ["src/a.ts", "src/address/deep/x.ts", "src/forms/f.tsx", "src/forms/sub/g.tsx", "src/b.ts"]
  expect(outOfScope(changed, allowed)).toEqual(["src/forms/sub/g.tsx", "src/b.ts"])
})

test("covers: the always-allowed files pass with an empty list; docs/spec.md does not", () => {
  expect(ALWAYS_ALLOWED).toEqual(["tasks/todo.md", "docs/decisions.md", "tasks/friction-log.md"])
  expect(outOfScope(["tasks/todo.md", "docs/decisions.md", "tasks/friction-log.md", "docs/spec.md"], [])).toEqual([
    "docs/spec.md",
  ])
})

test("covers: a literal path with [brackets] matches itself", () => {
  expect(outOfScope(["src/app/[id]/page.tsx", "src/app/i/page.tsx"], ["src/app/[id]/page.tsx"])).toEqual([
    "src/app/i/page.tsx",
  ])
})

test("covers: Windows separators in changed paths", () => {
  expect(outOfScope(["src\\address\\x.ts", "src\\c.ts"], ["src/address/**"])).toEqual(["src/c.ts"])
})

// --- main in a real git repo ---

function git(cwd: string, ...args: string[]) {
  const proc = Bun.spawnSync(
    ["git", "-c", "user.name=test", "-c", "user.email=test@example.invalid", "-c", "commit.gpgsign=false", ...args],
    { cwd },
  )
  expect(proc.exitCode).toBe(0)
}

function write(repo: string, file: string, text: string) {
  mkdirSync(path.dirname(path.join(repo, file)), { recursive: true })
  writeFileSync(path.join(repo, file), text)
}

const basePlan = "### 1.1 First\n\n**Files:** `src/a.ts`, `src/lib/`. **Scope:** S.\n\n### 1.2 Bare\n\nNo files.\n"

/** A temp repo on branch "task" cut from "main" (holding basePlan); logs() reads what main printed. */
function withRepo(body: (repo: string, logs: () => string[]) => void) {
  const repo = mkdtempSync(path.join(os.tmpdir(), "scope-check-"))
  const spy = spyOn(console, "log").mockImplementation(() => {})
  try {
    git(repo, "init", "-q", "-b", "main")
    write(repo, "tasks/plan.md", basePlan)
    write(repo, "README.md", "readme\n")
    git(repo, "add", ".")
    git(repo, "commit", "-q", "-m", "base")
    git(repo, "switch", "-q", "-c", "task")
    body(repo, () => spy.mock.calls.map((call) => call.map(String).join(" ")))
  } finally {
    spy.mockRestore()
    rmSync(repo, { recursive: true, force: true })
  }
}

const outside = (logs: () => string[]) => logs().filter((line) => line.startsWith("scope-check: outside: "))

test("covers: main exits 0 when every changed file is allowed", () => {
  withRepo((repo, logs) => {
    write(repo, "src/a.ts", "export {}\n")
    write(repo, "src/lib/x/y.ts", "export {}\n")
    write(repo, "tasks/todo.md", "- [x] 1.1 First\n")
    git(repo, "add", ".")
    git(repo, "commit", "-q", "-m", "feat: a")
    expect(main(["--task", "1.1", "--base", "main"], repo)).toBe(0)
    expect(outside(logs)).toEqual([])
    expect(logs().at(-1)).toBe("scope-check: ok (3 changed files inside the allowed paths)")
  })
})

test("covers: main prints each path outside and exits 1; the plan is read from the base", () => {
  withRepo((repo, logs) => {
    write(repo, "src/a.ts", "export {}\n")
    write(repo, "src/b.ts", "export {}\n")
    // The branch widens its own Files: ignored, since the plan comes from the base.
    write(repo, "tasks/plan.md", basePlan.replace("`src/lib/`", "`src/lib/`, `src/b.ts`"))
    git(repo, "add", ".")
    git(repo, "commit", "-q", "-m", "feat: b")
    expect(main(["--task", "1.1", "--base", "main", "--head", "HEAD"], repo)).toBe(1)
    expect(outside(logs)).toEqual(["scope-check: outside: src/b.ts", "scope-check: outside: tasks/plan.md"])
  })
})

test("covers: main reads an Allowed paths block from a body file", () => {
  withRepo((repo, logs) => {
    write(repo, "docs/guide.md", "guide\n")
    write(repo, "src/c.ts", "export {}\n")
    git(repo, "add", ".")
    git(repo, "commit", "-q", "-m", "docs: guide")
    const bodyFile = path.join(repo, "..", `${path.basename(repo)}-body.md`)
    writeFileSync(bodyFile, "## Intent\n\nAllowed paths:\n- docs/\n")
    try {
      expect(main(["--body-file", bodyFile, "--base", "main"], repo)).toBe(1)
      expect(outside(logs)).toEqual(["scope-check: outside: src/c.ts"])
    } finally {
      rmSync(bodyFile, { force: true })
    }
  })
})

test.each([
  [[], "no source"],
  [["--task", "1.1", "--body-file", "x.md"], "two sources"],
  [["--task", "7.7", "--base", "main"], "unknown task"],
  [["--task", "1.2", "--base", "main"], "task without Files"],
  [["--task"], "flag without a value"],
  [["--tsak", "1.1"], "unknown flag"],
])("covers: main exits 2 when it can't check (%p: %s)", (argv) => {
  withRepo((repo) => {
    expect(main(argv, repo)).toBe(2)
  })
})

test("covers: main exits 2 for a body with no Allowed paths block", () => {
  withRepo((repo) => {
    const bodyFile = path.join(repo, "..", `${path.basename(repo)}-nobody.md`)
    writeFileSync(bodyFile, "## Intent\n\nNo block.\n")
    try {
      expect(main(["--body-file", bodyFile, "--base", "main"], repo)).toBe(2)
    } finally {
      rmSync(bodyFile, { force: true })
    }
  })
})

test("covers: a move out of another task's area, a delete and a non-ASCII path all count", () => {
  withRepo((repo, logs) => {
    git(repo, "switch", "-q", "main")
    write(repo, "src/billing/rules.ts", "export const rate = 0.1\n".repeat(20))
    write(repo, "src/old.ts", "export {}\n")
    git(repo, "add", ".")
    git(repo, "commit", "-q", "-m", "more base")
    git(repo, "switch", "-q", "-C", "task")
    git(repo, "mv", "src/billing/rules.ts", "src/a.ts")
    git(repo, "rm", "-q", "src/old.ts")
    write(repo, "src/lib/café.ts", "export {}\n")
    write(repo, "src/naïve.ts", "export {}\n")
    git(repo, "add", ".")
    git(repo, "commit", "-q", "-m", "feat: move")
    expect(main(["--task", "1.1", "--base", "main"], repo)).toBe(1)
    expect(outside(logs)).toEqual([
      "scope-check: outside: src/billing/rules.ts",
      "scope-check: outside: src/naïve.ts",
      "scope-check: outside: src/old.ts",
    ])
  })
})
