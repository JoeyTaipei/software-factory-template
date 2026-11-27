// The repo-data rule: folder and file names that must never be tracked (also in .gitignore).
//   node scripts/repo-data.mjs   (the husky pre-commit hook; `bun run check` runs the same rule)
// Checks every path in the git index, so a staged file counts before the commit exists.
// Plain JavaScript (types in JSDoc, checked by tsc) so the pre-commit hook runs it with node in
// well under a second; bun takes ~30 s to start a script on Windows.
import { spawnSync } from "node:child_process"

// Folder names that must never be tracked, at any depth.
const BANNED_DIRS = new Set(["private", "logs", "secrets", ".env"])
/** File-name patterns banned in any folder: `*` matches any run of characters. @type {[string, string[]][]} */
const BANNED_NAMES = [
  ["secret file", [".env", ".env.*"]],
  ["HAR capture (holds cookies and tokens)", ["*.har"]],
  ["trace or capture file", ["*trace*.zip"]],
]
const ALLOWED_NAMES = new Set([".env.example"])

/** @param {string} glob */
const nameMatcher = (glob) =>
  new RegExp(
    `^${glob
      .split("*")
      .map((part) => part.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
      .join(".*")}$`,
  )

/** Why a tracked path breaks the repo-data rule, or null if it's allowed. @param {string} file @returns {string | null} */
export function classify(file) {
  const parts = file.toLowerCase().replaceAll("\\", "/").split("/")
  const dir = parts.slice(0, -1).find((part) => BANNED_DIRS.has(part))
  if (dir) return `under ${dir}/`
  const name = parts.at(-1) ?? ""
  if (ALLOWED_NAMES.has(name)) return null
  for (const [reason, globs] of BANNED_NAMES) {
    const glob = globs.find((g) => nameMatcher(g).test(name))
    if (glob) return `${reason} (${glob})`
  }
  return null
}

/** One "<path>: <reason>" line per tracked or staged path that breaks the rule. @param {string[]} trackedFiles */
export function repoDataViolations(trackedFiles) {
  return trackedFiles.flatMap((file) => {
    const reason = classify(file)
    return reason ? [`${file}: ${reason}`] : []
  })
}

/** Checks the git index of the current folder; prints the result. @returns {0 | 1} */
export function main() {
  const git = spawnSync("git", ["ls-files", "-z"], { encoding: "utf8" })
  if (git.status !== 0) {
    console.log("repo-data: git ls-files failed (not a git repo?)")
    return 1
  }
  const violations = repoDataViolations(git.stdout.split("\0").filter(Boolean))
  violations.forEach((line) => console.log(`repo-data: ${line}`))
  if (!violations.length) console.log("repo-data: ok")
  return violations.length ? 1 : 0
}

// Run when started by file name (as the hooks do), so importing it from check.ts runs nothing.
if (/repo-data\.mjs$/i.test(process.argv[1] ?? "")) process.exit(main())
