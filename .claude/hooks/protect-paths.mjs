// Claude Code PreToolUse hook for Edit/Write: blocks or asks before risky paths.
// Reads the tool call as JSON on stdin (https://code.claude.com/docs/en/hooks).
// Exit 2 blocks, with stderr saying why; to ask, it prints the
// `permissionDecision: "ask"` JSON and exits 0. Errors also exit 2 (fails closed).
// Every path is resolved first (absolute, `..` collapsed, symlinks followed) and
// then compared by whole folders, never as a string prefix, so `plans-evil/` is
// not inside `plans/`. A worktree under .claude/worktrees/<name>/ gets the repo
// rules measured from its own root.
// Plain JavaScript (types in JSDoc, checked by tsc) so any Node >= 18 or Bun runs it.
import { existsSync, readFileSync, realpathSync } from "node:fs"
import os from "node:os"
import path from "node:path"

/** @typedef {{ block: string } | { ask: string } | null} Decision */

const BLOCKED_DIRS = new Set(["secrets"])
const ASK_PREFIXES = [".github/workflows/"]

/** Absolute, `..` collapsed, symlinks followed on the longest existing part.
 * @param {string} raw @param {string} base @returns {string} */
export function resolvePath(raw, base) {
  let existing = path.resolve(base, raw.replaceAll("\\", "/"))
  /** @type {string[]} */
  const rest = []
  while (!existsSync(existing) && path.dirname(existing) !== existing) {
    rest.unshift(path.basename(existing))
    existing = path.dirname(existing)
  }
  return path.join(existsSync(existing) ? realpathSync.native(existing) : existing, ...rest)
}

/** @param {string} p */
const fold = (p) => (process.platform === "win32" ? p.toLowerCase() : p)

/** Whole-folder containment on resolved paths. @param {string} file @param {string} folder */
export function inside(file, folder) {
  const rel = path.relative(fold(folder), fold(file))
  return !path.isAbsolute(rel) && rel.split(path.sep)[0] !== ".."
}

/** @param {string} file @param {string} root @returns {Decision} */
function decideInRepo(file, root, inWorktree = false) {
  const original = path.relative(root, file).split(path.sep)
  const parts = original.map((p) => p.toLowerCase())
  if (!inWorktree && parts[0] === ".claude" && parts[1] === "worktrees" && parts.length > 3) {
    return decideInRepo(file, path.join(root, ...original.slice(0, 3)), true)
  }
  const skill = parts[2]
  if (parts[0] === ".claude" && parts[1] === "skills" && skill && skill !== "verify-pr" && !parts.slice(2).includes(".claude")) {
    return null
  }
  if (parts.includes(".claude")) return { block: ".claude/ is changed only by the owner, by hand (skills/ excepted)" }
  if (parts.some((p) => p.startsWith(".env") && p !== ".env.example")) return { block: ".env files hold secrets" }
  if (parts.slice(0, -1).some((p) => BLOCKED_DIRS.has(p))) return { block: "secrets/ never goes in the repo" }
  const rel = parts.join("/")
  if (ASK_PREFIXES.some((prefix) => rel.startsWith(prefix))) return { ask: "CI files are ask-first" }
  return null
}

/** Folders outside the repo Claude may write: plans, this project's memory, the Claude temp folder.
 * @param {string} projectRaw */
export function allowedOutside(projectRaw) {
  const home = os.homedir()
  const mangled = projectRaw.replace(/[^A-Za-z0-9]/g, "-") // how Claude Code names a project's folder
  return [
    path.join(home, ".claude", "plans"),
    path.join(home, ".claude", "projects", mangled, "memory"),
    path.join(os.tmpdir(), "claude"),
  ].map((folder) => resolvePath(folder, home))
}

/** @param {any} payload @param {string | undefined} projectDir @returns {Decision} */
export function decide(payload, projectDir = process.env.CLAUDE_PROJECT_DIR) {
  const raw = payload?.tool_input?.file_path ?? payload?.tool_input?.notebook_path
  if (typeof raw !== "string" || !raw) return { block: "no file path in the tool call" }
  /** @type {string} */
  const cwd = payload.cwd || process.cwd()
  const projectRaw = projectDir || cwd
  const project = resolvePath(projectRaw, cwd)
  const file = resolvePath(raw, cwd)
  if (inside(file, project)) return decideInRepo(file, project)
  if (allowedOutside(projectRaw).some((folder) => inside(file, folder))) return null
  return { block: `${file} is outside the repo and the allowed folders` }
}

// Run when started as the hook (by file name, so case or symlinks in the path can't
// make it skip and fail open); importing it from a test runs nothing.
if (/protect-paths\.mjs$/i.test(process.argv[1] ?? "")) {
  /** @type {Decision} */
  let decision
  try {
    decision = decide(JSON.parse(readFileSync(0, "utf8")))
  } catch (error) {
    decision = { block: `hook error (${error instanceof Error ? error.name : "unknown"})` }
  }
  if (decision && "block" in decision) {
    process.stderr.write(`protect-paths: blocked - ${decision.block}. The owner does this by hand.\n`)
    process.exit(2)
  }
  if (decision) {
    const reason = `protect-paths: ${decision.ask}`
    const hookSpecificOutput = { hookEventName: "PreToolUse", permissionDecision: "ask", permissionDecisionReason: reason }
    process.stdout.write(JSON.stringify({ hookSpecificOutput }))
  }
}
