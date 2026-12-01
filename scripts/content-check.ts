// The content check: `bun scripts/content-check.ts` (`bun run check` runs it once wired in).
// Reads every tracked file (`git ls-files`) and fails on:
//   - placeholder text left in a shipped file: [CLIENT], [DATE], TBD, lorem
//   - a secret env-var name (*_SECRET*, *SERVICE_ROLE*, or ending _API_KEY, _PRIVATE_KEY, _TOKEN, _PASSWORD)
//     in code outside the server-only folders, where it could ship to a browser
// Prints `content-check: <file>:<line>: <reason>` per problem and never the matched name or any
// value from the line, so the output is safe to paste into a PR. What it skips (exempt paths,
// server-only folders, public names) is in scripts/content-check.config.ts.
import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import path from "node:path"
import { contentCheckConfig } from "./content-check.config"

export type ContentConfig = {
  /** Globs neither check reads. */
  exempt: string[]
  /** Globs read for secret names only. */
  placeholderExempt: string[]
  /** Globs whose code never ships to a browser, so it may name secret env vars. */
  serverOnly: string[]
  /** File extensions (with the dot) read for secret names. */
  codeExtensions: string[]
  /** Names that match a secret pattern but are public by design. */
  publicNames: string[]
}

export type TrackedFile = { path: string; text: string }

const PLACEHOLDERS: { label: string; pattern: RegExp }[] = [
  { label: "[CLIENT]", pattern: /\[CLIENT\]/ },
  { label: "[DATE]", pattern: /\[DATE\]/ },
  { label: "TBD", pattern: /\bTBD\b/ },
  { label: "lorem", pattern: /\blorem\b/i },
]

// An upper-case env-var name with at least one underscore; the labels say which part made it secret.
// SECRET and SERVICE_ROLE count anywhere in the name (STRIPE_SECRET_KEY, SUPABASE_SERVICE_ROLE_KEY);
// the others only at the end, so constants like MIN_PASSWORD_LENGTH or OAUTH_TOKEN_URL pass.
const ENV_NAME = /\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g
const SECRET_PARTS: { label: string; pattern: RegExp }[] = [
  { label: "*_SECRET*", pattern: /(?:^|_)SECRET(?:_|$)/ },
  { label: "*_API_KEY", pattern: /(?:^|_)API_KEY$/ },
  { label: "*_PRIVATE_KEY", pattern: /(?:^|_)PRIVATE_KEY$/ },
  { label: "*_TOKEN", pattern: /_TOKEN$/ },
  { label: "*_PASSWORD", pattern: /_PASSWORD$/ },
  { label: "*SERVICE_ROLE*", pattern: /(?:^|_)SERVICE_ROLE(?:_|$)/ },
]

const matchesAny = (globs: string[], file: string) => globs.some((glob) => new Bun.Glob(glob).match(file))

/** The secret pattern a name matches (its label), or null. */
function secretLabel(name: string, publicNames: string[]): string | null {
  if (publicNames.includes(name)) return null
  return SECRET_PARTS.find(({ pattern }) => pattern.test(name))?.label ?? null
}

/**
 * Every problem in the given files, one `<file>:<line>: <reason>` string per reason per line, in
 * file and line order (placeholders before secret names on the same line). Paths may use either
 * separator. A reason names the placeholder or the secret pattern, never the matched name or a value.
 */
export function contentProblems(files: TrackedFile[], config: ContentConfig): string[] {
  return files.flatMap(({ path: raw, text }) => {
    const file = raw.replaceAll("\\", "/")
    if (matchesAny(config.exempt, file)) return []
    const placeholders = !matchesAny(config.placeholderExempt, file)
    const secrets =
      config.codeExtensions.includes(path.posix.extname(file).toLowerCase()) && !matchesAny(config.serverOnly, file)
    if (!placeholders && !secrets) return []
    return text.split(/\r?\n/).flatMap((line, index) => {
      const at = `${file}:${index + 1}`
      const found = placeholders
        ? PLACEHOLDERS.filter(({ pattern }) => pattern.test(line)).map(
            ({ label }) => `${at}: placeholder ${label} left in a shipped file`,
          )
        : []
      if (secrets) {
        const labels = new Set(
          [...line.matchAll(ENV_NAME)].flatMap(([name]) => secretLabel(name, config.publicNames) ?? []),
        )
        for (const label of labels) found.push(`${at}: secret env-var name (${label}) outside the server-only folders`)
      }
      return found
    })
  })
}

/** Text of a tracked file, or null for a binary or unreadable one (e.g. deleted but still in the index). */
function readText(file: string): string | null {
  try {
    const bytes = readFileSync(file)
    return bytes.subarray(0, 8000).includes(0) ? null : bytes.toString("utf8")
  } catch {
    return null
  }
}

/** Checks the tracked files of the repo at `cwd` and prints the result. @returns 0 clean, 1 problems or git failed. */
export function main(cwd = process.cwd(), config: ContentConfig = contentCheckConfig): 0 | 1 {
  const git = spawnSync("git", ["ls-files", "-z"], { cwd, encoding: "utf8" })
  if (git.status !== 0) {
    console.log("content-check: git ls-files failed (not a git repo?)")
    return 1
  }
  const files = git.stdout
    .split("\0")
    .filter(Boolean)
    .flatMap((file) => {
      const text = readText(path.join(cwd, file))
      return text === null ? [] : [{ path: file, text }]
    })
  const problems = contentProblems(files, config)
  problems.forEach((problem) => console.log(`content-check: ${problem}`))
  if (!problems.length) console.log("content-check: ok")
  return problems.length ? 1 : 0
}

if (import.meta.main) process.exit(main())
