import { expect, test } from "bun:test"
import { assess, classify, parseNumstat, protectedFiles, report } from "./risk"

test.each([
  ["src/auth/session.ts", "high"],
  ["src/features/billing/invoice.ts", "high"],
  ["payments/stripe.ts", "high"],
  ["db/migrations/0001_init.sql", "high"],
  [".github/workflows/ci.yml", "high"],
  [".claude/settings.json", "high"],
  [".claude/skills/quick-check/SKILL.md", "high"],
  ["scripts/check.ts", "high"],
  ["scripts/risk-paths.json", "high"],
  ["src\\auth\\login.ts", "high"],
  [".github/pull_request_template.md", "high"],
  ["scripts/protected-paths.ts", "high"],
  ["scripts/content-check.ts", "high"],
  ["scripts/content-check.config.ts", "high"],
  ["scripts/scope-check.ts", "high"],
  ["scripts/content-check.test.ts", "medium"],
  [".oxlintrc.json", "high"],
  ["tsconfig.json", "high"],
  ["bunfig.toml", "high"],
  ["stryker.config.json", "high"],
  [".husky/pre-commit", "high"],
  ["playwright.config.ts", "high"],
  ["src/server.ts", "medium"],
  ["scripts/check-versions.ts", "medium"],
  ["package.json", "medium"],
  ["bun.lock", "medium"],
  ["README.md", "low"],
  ["docs/decisions.md", "low"],
  ["e2e/smoke.spec.ts", "low"],
  ["src-notes.md", "low"],
])("%s is %s", (file, level) => {
  expect(classify(file).level).toBe(level as ReturnType<typeof classify>["level"])
})

test("the highest file wins; no files is low", () => {
  expect(assess(["README.md", "src/server.ts", "src/auth/x.ts"])).toBe("high")
  expect(assess(["README.md", "src/server.ts"])).toBe("medium")
  expect(assess([])).toBe("low")
})

test("protected files are the owner's to merge", () => {
  expect(protectedFiles([".claude/hooks/guard-bash.mjs", "src/server.ts", ".claude/settings.local.json"])).toEqual([
    ".claude/hooks/guard-bash.mjs",
    ".claude/settings.local.json",
  ])
  expect(protectedFiles([".claude/skills/quick-check/SKILL.md"])).toEqual([])
  expect(protectedFiles([".claude/skills/verify-pr/SKILL.md"])).toEqual([".claude/skills/verify-pr/SKILL.md"])
})

test("parses numstat, counting binary files as 0 lines", () => {
  expect(parseNumstat("10\t2\tsrc/a.ts\n-\t-\tlogo.png\n\n3\t0\tdocs/a b.md\n")).toEqual({
    files: ["src/a.ts", "logo.png", "docs/a b.md"],
    lines: 15,
  })
})

test("report names the deciding file, protected files and a large PR", () => {
  const lines = report("300\t0\tsrc/server.ts\n200\t1\t.github/workflows/ci.yml\n1\t0\tREADME.md\n")
  expect(lines).toEqual([
    "risk: high",
    "why: .github/workflows/ci.yml (CI)",
    "protected: .github/workflows/ci.yml (the owner merges this PR)",
    "warning: 502 lines changed (over 400); consider splitting the PR",
  ])
  expect(report("")).toEqual(["risk: low", "why: no changes against origin/main", "protected: none"])
})
