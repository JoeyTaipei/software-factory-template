// A PR's risk level, computed from the files it changes: `bun scripts/risk.ts [ref]`.
// The path table is scripts/risk-paths.json; the highest file wins. It diffs the
// ref (default HEAD) against its merge base with origin/main (fetch first) and prints
// `risk: <level>`, the file that set it, any protected files (owner merges those)
// and a warning past `largePr` changed lines. A stated risk lower than this one is an
// Important finding in /verify-pr.
import table from "./risk-paths.json"

export type Level = "low" | "medium" | "high"
type Rule = { glob: string; why: string }
export type RiskTable = { high: Rule[]; medium: Rule[]; protected: string[]; largePr: number }

const LEVELS: Level[] = ["low", "medium", "high"]
const matches = (glob: string, file: string) => new Bun.Glob(glob).match(file)

/** The level of one changed file (repo-relative) and the rule that set it. */
export function classify(file: string, rules: RiskTable = table): { level: Level; why: string } {
  const normal = file.replaceAll("\\", "/")
  for (const level of ["high", "medium"] as const) {
    const rule = rules[level].find((r) => matches(r.glob, normal))
    if (rule) return { level, why: rule.why }
  }
  return { level: "low", why: "docs, tests or other low-risk files" }
}

/** The PR's level: its highest file's; no files is low. */
export function assess(files: string[], rules: RiskTable = table): Level {
  return files
    .map((f) => classify(f, rules).level)
    .reduce((a, b) => (LEVELS.indexOf(b) > LEVELS.indexOf(a) ? b : a), "low")
}

export function protectedFiles(files: string[], rules: RiskTable = table): string[] {
  return files.filter((f) => rules.protected.some((glob) => matches(glob, f.replaceAll("\\", "/"))))
}

/** Paths and total changed lines from `git diff --numstat` (binary files count 0). */
export function parseNumstat(text: string): { files: string[]; lines: number } {
  const rows = text.split("\n").filter((row) => row.trim())
  const files = rows.map((row) => row.split("\t").slice(2).join("\t"))
  const lines = rows.flatMap((row) => row.split("\t").slice(0, 2)).reduce((sum, n) => sum + (Number(n) || 0), 0)
  return { files, lines }
}

/** The report lines for a numstat; exported so tests need no git. */
export function report(numstat: string, rules: RiskTable = table): string[] {
  const { files, lines } = parseNumstat(numstat)
  const level = assess(files, rules)
  const top = files.filter((f) => classify(f, rules).level === level)
  const out = [`risk: ${level}`]
  out.push(
    top[0]
      ? `why: ${top[0]} (${classify(top[0], rules).why})${top.length > 1 ? ` (+${top.length - 1} more)` : ""}`
      : "why: no changes against origin/main",
  )
  const owner = protectedFiles(files, rules)
  out.push(owner.length ? `protected: ${owner.join(", ")} (the owner merges this PR)` : "protected: none")
  if (lines > rules.largePr)
    out.push(`warning: ${lines} lines changed (over ${rules.largePr}); consider splitting the PR`)
  return out
}

if (import.meta.main) {
  const head = process.argv[2] ?? "HEAD"
  // --no-renames: a move shows both paths, so moving a file out of a high folder is still high.
  const git = Bun.spawnSync(["git", "diff", "--numstat", "--no-renames", `origin/main...${head}`])
  if (git.exitCode !== 0) {
    console.log(`risk: unknown (git diff failed: ${git.stderr.toString().trim()})`)
    process.exit(2)
  }
  console.log(report(git.stdout.toString()).join("\n"))
}
