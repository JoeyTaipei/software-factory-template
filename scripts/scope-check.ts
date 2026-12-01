// The allowed-path check: did a PR change only the files its task allows?
//   bun scripts/scope-check.ts --task <N>          the task's **Files:** in tasks/plan.md (solo)
//   bun scripts/scope-check.ts --pr <n>            the `Allowed paths:` block in the PR body (team, or no plan task)
//   bun scripts/scope-check.ts --body-file <file>  the same block, from a file
//   options: --base <ref> (default origin/main; fetch first), --head <ref> (default HEAD)
// Compares the allowed paths with `git diff --name-only --no-renames <base>...<head>` and prints
// `scope-check: outside: <path>` per file outside them. Exit 0: all inside; 1: some outside;
// 2: can't check (no or two sources, unknown task, no Files, no block, git or gh failed).
// The plan is read from <base>, so a branch can't widen its own Files. A path ending in "/" means
// the whole folder. ALWAYS_ALLOWED files pass for every task. Exit 1 is not a verdict by itself:
// /verify-pr checks each printed path against the PR's What changed reasons.
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"

/**
 * Files every task may change: the todo tick, dated decision entries (AGENTS.md: a behaviour change
 * or loosened control records one in the same PR), and the friction log (AGENTS.md: log friction
 * instead of working around it). docs/spec.md is not here: a spec change is named in the task's Files
 * or explained in What changed.
 */
export const ALWAYS_ALLOWED = ["tasks/todo.md", "docs/decisions.md", "tasks/friction-log.md"]

/** A path or glob as written in a plan or PR body, made repo-relative with "/" ("dir/" → "dir/**"). */
function normalise(entry: string): string {
  const p = entry.trim().replaceAll("\\", "/").replace(/^\.\//, "")
  return p.endsWith("/") ? `${p}**` : p
}

const backticked = (text: string) => [...text.matchAll(/`([^`]+)`/g)].map(([, inner]) => normalise(inner ?? ""))

/**
 * The allowed paths in task `task`'s `**Files:**` line of a plan (from templates/plan.md): every
 * backticked path up to the next `**Field:**`. A task heading is `##`-`####` then the number, as in
 * `### 2.4 Address form`. @returns null if no heading has that number; [] if the task has no Files.
 */
export function taskFiles(plan: string, task: string): string[] | null {
  const lines = plan.split(/\r?\n/)
  const number = task.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  const start = lines.findIndex((line) => new RegExp(`^#{2,4}\\s+(?:Task\\s+)?${number}(?=[\\s:]|$)`).test(line))
  if (start === -1) return null
  const end = lines.findIndex((line, i) => i > start && /^#{1,4}\s/.test(line))
  const section = lines.slice(start + 1, end === -1 ? undefined : end)
  const filesLine = section.find((line) => line.includes("**Files:**"))
  if (!filesLine) return []
  const after = filesLine.slice(filesLine.indexOf("**Files:**") + "**Files:**".length)
  const next = after.search(/\*\*[A-Z][\w ]*:\*\*/)
  return backticked(next === -1 ? after : after.slice(0, next))
}

/**
 * The allowed paths in a PR body's `Allowed paths:` block: backticked paths on the header line,
 * then the `-`/`*` list items right under it (backticks optional). Case and bold are ignored.
 * @returns null if the body has no such header; [] if it has no items.
 */
export function allowedPathsBlock(body: string): string[] | null {
  const lines = body.split(/\r?\n/)
  const start = lines.findIndex((line) => /^\s*(?:\*\*)?allowed paths(?::\*\*|\*\*:|:)/i.test(line))
  if (start === -1) return null
  const paths = backticked(lines[start] ?? "")
  let first = start + 1
  while (first < lines.length && !lines[first]?.trim()) first++
  for (const line of lines.slice(first)) {
    const item = /^\s*[-*]\s+(.+)$/.exec(line)?.[1]
    if (!item) break
    const inner = backticked(item)
    paths.push(...(inner.length ? inner : [normalise(item)]))
  }
  return paths
}

/**
 * The changed files (either separator) that match neither `allowed` nor ALWAYS_ALLOWED, in order.
 * `[` and `]` are literal (a Next.js route like `[id]`), never a glob class: both sides swap them for
 * inert characters before matching.
 */
export function outOfScope(changed: string[], allowed: string[]): string[] {
  const literalBrackets = (p: string) => p.replaceAll("[", "\u0001").replaceAll("]", "\u0002")
  const globs = [...allowed, ...ALWAYS_ALLOWED].map((glob) => new Bun.Glob(literalBrackets(glob)))
  return changed
    .map((file) => file.replaceAll("\\", "/"))
    .filter((file) => !globs.some((glob) => glob.match(literalBrackets(file))))
}

type Source = { kind: "task"; task: string } | { kind: "pr"; pr: string } | { kind: "body-file"; file: string }
type Args = { source: Source; base: string; head: string }

function parseArgs(argv: string[]): Args | string {
  const flags = new Map<string, string>()
  for (let i = 0; i < argv.length; i += 2) {
    const flag = argv[i] ?? ""
    const value = argv[i + 1]
    if (!["--task", "--pr", "--body-file", "--base", "--head"].includes(flag)) return `unknown argument ${flag}`
    if (value === undefined || value.startsWith("--")) return `${flag} needs a value`
    flags.set(flag, value)
  }
  const sources: Source[] = []
  const task = flags.get("--task")
  const pr = flags.get("--pr")
  const file = flags.get("--body-file")
  if (task !== undefined) sources.push({ kind: "task", task })
  if (pr !== undefined) sources.push({ kind: "pr", pr })
  if (file !== undefined) sources.push({ kind: "body-file", file })
  const [source] = sources
  if (sources.length !== 1 || !source) return "give exactly one of --task <N>, --pr <n>, --body-file <file>"
  return { source, base: flags.get("--base") ?? "origin/main", head: flags.get("--head") ?? "HEAD" }
}

function run(cmd: string, args: string[], cwd: string): { ok: true; out: string } | { ok: false; err: string } {
  const proc = spawnSync(cmd, args, { cwd, encoding: "utf8" })
  if (proc.error) return { ok: false, err: proc.error.message }
  return proc.status === 0 ? { ok: true, out: proc.stdout } : { ok: false, err: proc.stderr.trim() }
}

/** The allowed paths and where they came from, or why they can't be read. */
function allowedPaths(args: Args, cwd: string): { paths: string[]; from: string } | string {
  const { source } = args
  switch (source.kind) {
    case "task": {
      const plan = run("git", ["show", `${args.base}:tasks/plan.md`], cwd)
      if (!plan.ok) return `can't read tasks/plan.md on ${args.base} (${plan.err})`
      const paths = taskFiles(plan.out, source.task)
      if (paths === null) return `no task ${source.task} in tasks/plan.md on ${args.base}`
      if (!paths.length) return `task ${source.task} has no **Files:** to check against`
      return { paths, from: `task ${source.task}'s Files in tasks/plan.md on ${args.base}` }
    }
    case "pr":
    case "body-file": {
      let body: string
      if (source.kind === "pr") {
        const view = run("gh", ["pr", "view", source.pr, "--json", "body", "-q", ".body"], cwd)
        if (!view.ok) return `can't read PR ${source.pr}'s body (${view.err})`
        body = view.out
      } else {
        try {
          body = readFileSync(source.file, "utf8")
        } catch {
          return `can't read ${source.file}`
        }
      }
      const paths = allowedPathsBlock(body)
      if (paths === null) return "no `Allowed paths:` block in the PR body"
      return { paths, from: "the PR body's Allowed paths block" }
    }
  }
}

/** Runs the check for `argv` in the repo at `cwd` and prints the result. @returns the exit code. */
export function main(argv: string[], cwd = process.cwd()): 0 | 1 | 2 {
  const args = parseArgs(argv)
  if (typeof args === "string") {
    console.log(`scope-check: ${args}`)
    return 2
  }
  const allowed = allowedPaths(args, cwd)
  if (typeof allowed === "string") {
    console.log(`scope-check: can't check: ${allowed}`)
    return 2
  }
  // --no-renames: a move lists both paths, so moving a file out of another task's area counts.
  // -z: paths unquoted, so a non-ASCII name prints as itself.
  const diff = run("git", ["diff", "--name-only", "--no-renames", "-z", `${args.base}...${args.head}`], cwd)
  if (!diff.ok) {
    console.log(`scope-check: can't check: git diff failed (${diff.err})`)
    return 2
  }
  const changed = diff.out.split("\0").filter(Boolean)
  console.log(`scope-check: allowed (${allowed.from}, plus ${ALWAYS_ALLOWED.join(", ")}): ${allowed.paths.join(", ")}`)
  const outside = outOfScope(changed, allowed.paths)
  outside.forEach((file) => console.log(`scope-check: outside: ${file}`))
  if (outside.length) {
    console.log(`scope-check: ${outside.length} of ${changed.length} changed files outside the allowed paths`)
    return 1
  }
  console.log(`scope-check: ok (${changed.length} changed files inside the allowed paths)`)
  return 0
}

if (import.meta.main) process.exit(main(process.argv.slice(2)))
