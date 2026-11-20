// Claude Code PreToolUse hook for Bash: blocks commands that break a Must-never rule.
// Reads the tool call as JSON on stdin; exit 2 blocks it and stderr says why
// (https://code.claude.com/docs/en/hooks, "Exit code output"). Anything that goes
// wrong in here also exits 2, so the hook fails closed.
// It matches text, so it is a backstop: the deny rules in .claude/settings.json,
// branch protection and gitleaks in CI are the main controls.
// Plain JavaScript (types in JSDoc, checked by tsc) so any Node >= 18 or Bun runs it.
import { readFileSync } from "node:fs"

/** @type {{ name: string, why: string, pattern: RegExp }[]} */
const RULES = [
  {
    name: "gh pr merge",
    why: "only `gh pr merge <n> --merge --match-head-commit <40-char sha>`, alone, after /verify-pr",
    pattern: /\bpr\s+merge\b/i,
  },
  { name: "gh alias", why: "an alias could hide a forbidden merge", pattern: /\bgh(\.exe)?\s+alias\b/i },
  {
    name: "API merge",
    why: "a merge through the GitHub API skips the pinned form",
    pattern: /pulls\/\d+\/merge\b|\bmergePullRequest\b/i,
  },
  {
    name: "environment dump",
    why: "it can print secrets",
    pattern:
      /\bprintenv\b|\/proc\/[^\s/]+\/environ|\bexport\s+-p\b|\bdeclare\s+-x\b|\$env:|\b(gci|ls|dir|Get-ChildItem)\s+env:|(console\.log|JSON\.stringify)\(\s*process\.env\s*\)|\bos\.environ\b/i,
  },
  {
    name: "bare env or set",
    why: "it prints every variable",
    pattern: /(^|[;&|(`]|\$\()\s*(env|set)\s*($|[;&|)>`])/m,
  },
  {
    name: "secret in a command",
    why: "secrets never go in a command; use an env var the app reads itself",
    pattern: /sk-ant-[\w-]{20,}|\bghp_[A-Za-z0-9]{36}\b|\bgithub_pat_\w{20,}|\bAKIA[0-9A-Z]{16}\b/,
  },
]

// The one merge Claude may run, as the whole command, pinned to the full commit
// /verify-pr checked so a later push can't slip in. Spaces and tabs only: a pin
// on a second line would pin nothing.
const ALLOWED_MERGE = /^gh(\.exe)?[ \t]+pr[ \t]+merge[ \t]+\d+[ \t]+--merge[ \t]+--match-head-commit[ \t]+[0-9a-f]{40}$/

const TOOLS = new Set(["Bash", "PowerShell"])

/** Why the command is blocked, or null to let it run. @param {string} command @returns {string | null} */
export function check(command) {
  if (ALLOWED_MERGE.test(command.trim())) return null
  const rule = RULES.find((r) => r.pattern.test(command))
  return rule ? `${rule.name}: ${rule.why}` : null
}

/** The block message for one hook payload (raw stdin text), or null to allow. @param {string} stdin @returns {string | null} */
export function decide(stdin) {
  try {
    const payload = JSON.parse(stdin)
    if (!TOOLS.has(payload?.tool_name)) return `unexpected tool ${JSON.stringify(payload?.tool_name)}`
    const command = payload.tool_input?.command
    if (typeof command !== "string") return "hook error (no command text), so the command is not run"
    return check(command)
  } catch (error) {
    return `hook error (${error instanceof Error ? error.name : "unknown"}), so the command is not run`
  }
}

// Run when started as the hook (by file name, so case or symlinks in the path can't
// make it skip and fail open); importing it from a test runs nothing.
if (/guard-bash\.mjs$/i.test(process.argv[1] ?? "")) {
  const reason = decide(readFileSync(0, "utf8"))
  if (reason) {
    process.stderr.write(`guard-bash: blocked - ${reason}. The owner does this by hand, outside Claude Code.\n`)
    process.exit(2)
  }
}
