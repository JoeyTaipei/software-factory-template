// The one check command (= CI): `bun run check`.
// Runs each step in order, stops on the first failure, and prints
// "check: all passed" when every step passes.
//   default:              versions, repo data, content, lint, typecheck, tests, build
//   --quick <test paths>: repo data, lint, typecheck, then only those tests (inner loop, not the gate)
//   --repo-data-only:     just the repo-data rule (the pre-commit hook runs scripts/repo-data.mjs directly)
// Lint, typecheck, test and build run the package.json scripts, so a project
// changes a tool there, once, and the check and CI follow.

// The repo-data rule lives in repo-data.mjs so the pre-commit hook can run it with node.
import { classify, main as repoDataMain, repoDataViolations } from "./repo-data.mjs"
// Placeholder text and secret env-var names in tracked files (exemptions: content-check.config.ts).
import { main as contentCheckMain } from "./content-check"

export { classify, repoDataViolations }

type Step = { name: string; run: () => boolean }

const repoData = () => repoDataMain() === 0

const bun =
  (...args: string[]): Step["run"] =>
  () =>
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
    fast[0]!,
    { name: "content", run: () => contentCheckMain() === 0 },
    ...fast.slice(1),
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
