// The one check command (= CI): `bun run check`.
// Runs each step in order, stops on the first failure, and prints
// "check: all passed" when every step passes.
//   default:              versions, repo data, lint, typecheck, tests, build
//   --quick <test paths>: repo data, lint, typecheck, then only those tests (inner loop, not the gate)
//   --repo-data-only:     just the repo-data rule (for a pre-commit hook)
// Lint, typecheck, test and build run the package.json scripts, so a project
// changes a tool there, once, and the check and CI follow.

type Step = { name: string; run: () => boolean }

// Folder names that must never be tracked, at any depth (also in .gitignore).
const BANNED_DIRS = new Set(["private", "logs", "secrets", ".env"])
// File-name patterns banned in any folder.
const BANNED_NAMES: [string, string[]][] = [
  ["secret file", [".env", ".env.*"]],
  ["HAR capture (holds cookies and tokens)", ["*.har"]],
  ["trace or capture file", ["*trace*.zip"]],
]
const ALLOWED_NAMES = new Set([".env.example"])

/** Why a tracked path breaks the repo-data rule, or null if it's allowed. */
export function classify(file: string): string | null {
  const parts = file.toLowerCase().replaceAll("\\", "/").split("/")
  const dir = parts.slice(0, -1).find((part) => BANNED_DIRS.has(part))
  if (dir) return `under ${dir}/`
  const name = parts.at(-1)!
  if (ALLOWED_NAMES.has(name)) return null
  for (const [reason, globs] of BANNED_NAMES) {
    const glob = globs.find((g) => new Bun.Glob(g).match(name))
    if (glob) return `${reason} (${glob})`
  }
  return null
}

/** One "<path>: <reason>" line per tracked or staged path that breaks the rule. */
export function repoDataViolations(trackedFiles: string[]): string[] {
  return trackedFiles.flatMap((file) => {
    const reason = classify(file)
    return reason ? [`${file}: ${reason}`] : []
  })
}

function repoData(): boolean {
  const git = Bun.spawnSync(["git", "ls-files", "-z"])
  if (git.exitCode !== 0) {
    console.log("repo-data: git ls-files failed (not a git repo?)")
    return false
  }
  const violations = repoDataViolations(git.stdout.toString().split("\0").filter(Boolean))
  violations.forEach((line) => console.log(`repo-data: ${line}`))
  return violations.length === 0
}

const bun = (...args: string[]): Step["run"] => () =>
  Bun.spawnSync([process.execPath, ...args], { stdout: "inherit", stderr: "inherit" }).exitCode === 0

export function steps(argv: string[]): Step[] {
  const fast: Step[] = [
    { name: "repo data", run: repoData },
    { name: "lint", run: bun("run", "lint") },
    { name: "typecheck", run: bun("run", "typecheck") },
  ]
  if (argv[0] === "--repo-data-only") return [fast[0]!]
  if (argv[0] === "--quick") {
    // bunfig's test root is ./src, so bun reads a bare "scripts/x.test.ts" as a name
    // filter inside src/ and finds nothing; a "./" prefix makes it a path.
    const paths = argv.slice(1).map((p) => (/^(\.{1,2}[\\/]|[\\/]|[A-Za-z]:)/.test(p) ? p : `./${p}`))
    if (!paths.length) throw new Error("--quick needs at least one test path")
    return [...fast, { name: `bun test ${paths.join(" ")}`, run: bun("test", ...paths) }]
  }
  if (argv.length) throw new Error(`unknown arguments: ${argv.join(" ")} (use --quick <paths> or --repo-data-only)`)
  return [
    { name: "versions", run: bun("scripts/check-versions.ts") },
    ...fast,
    { name: "test", run: bun("run", "test") },
    { name: "build", run: bun("run", "build") },
  ]
}

export function runChecks(list: Step[]): number {
  for (const step of list) {
    console.log(`check: ${step.name}`)
    if (!step.run()) {
      console.log(`check: failed at ${step.name}`)
      return 1
    }
  }
  console.log("check: all passed")
  return 0
}

if (import.meta.main) process.exit(runChecks(steps(process.argv.slice(2))))
