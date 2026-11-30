// Which GitHub identity `gh` and git act as here: `bun scripts/whoami.ts`. Exit 1 when
// an agent session runs `gh` with Admin or Maintain on this repo (the owner's identity),
// when git would push with another credential helper than gh's or commit under another
// author than the gh login, or when it can't tell; exit 0 otherwise. Reads no secret:
// the login and repo permission GitHub reports, git's helper names and author ident.
// Why: agents act as their own Write-only account, so GitHub can tell their actions
// from the owner's and branch rules hold them (agent-workflow-playbook.md, section 4,
// "Agent identity"). Outside an agent session it only reports.

export type Identity = { login: string | null; permission: string | null }
export type Verdict = { ok: boolean; message: string }

/** Permissions an agent account may hold (GitHub's RepositoryPermission values). */
const AGENT_OK = new Set(["WRITE", "TRIAGE", "READ"])

/** Claude Code sets CLAUDECODE=1 in the shells it starts; other agents set AGENT_SESSION=1. */
export function isAgentSession(env: Record<string, string | undefined>): boolean {
  return env.CLAUDECODE === "1" || env.AGENT_SESSION === "1"
}

export function verdict(id: Identity, agentSession: boolean): Verdict {
  const who = `gh runs as ${id.login ?? "an unknown account"} with ${id.permission ?? "unknown"} permission on this repo`
  if (!agentSession) return { ok: true, message: `whoami: ${who}; not an agent session, nothing to check` }
  if (id.permission !== null && AGENT_OK.has(id.permission)) return { ok: true, message: `whoami: ok, ${who}` }
  const why =
    id.permission === null
      ? "can't read this repo's permission, so it can't prove this isn't the owner"
      : "that is an owner identity, and an agent session must not act as the owner"
  return {
    ok: false,
    message:
      `whoami: FAIL, ${who}: ${why}. Sign gh in as the agent account (Write, not Admin) ` +
      "for agent sessions: agent-workflow-playbook.md, section 4, Agent identity.",
  }
}

export type GitIdentity = {
  helpers: string[]
  author: string | null
  login: string | null
  /** Names of `GIT_CONFIG_VALUE_<n>` variables set to "" (see emptyConfigValues). */
  emptyConfigValues?: string[]
  /** `git remote get-url --push origin` (insteadOf applied); null when it can't be read. */
  pushUrl?: string | null
}

const GH_HELPER = "!gh auth git-credential"

/** The `GIT_CONFIG_VALUE_<n>` (n below `GIT_CONFIG_COUNT`) set to the empty string. An empty
 * variable can be lost on the way into a git hook's child process on Windows, whose git then
 * fails with "missing config value" (PO Agent's pre-commit, 30 Nov 2026). */
export function emptyConfigValues(vars: Record<string, string | undefined>): string[] {
  const count = Number.parseInt(vars.GIT_CONFIG_COUNT ?? "", 10)
  if (!Number.isInteger(count) || count < 1) return []
  const names = Array.from({ length: count }, (_, n) => `GIT_CONFIG_VALUE_${n}`)
  return names.filter((name) => vars[name] === "")
}

/** In an agent session, `git push` must get its credential from `gh` alone (git asks the helpers
 * in order and takes the first answer, and an empty value clears the ones before it, so `gh` must
 * be the only helper after the last empty one), commits must be authored by the same login `gh`
 * acts as with a well-formed email, no `GIT_CONFIG_VALUE_<n>` may be empty, and the push URL must
 * be plain HTTPS to github.com (an SSH URL uses the owner's key; a username in it asks the helper
 * for that user). */
export function gitVerdict(git: GitIdentity, agentSession: boolean): Verdict {
  const active = git.helpers.slice(git.helpers.lastIndexOf("") + 1)
  const helper = active.length ? active.join(", ") : "none"
  const who = `git uses credential helper "${helper}", author ${git.author?.replace(/ \d+ [+-]\d{4}$/, "") ?? "unknown"}`
  if (!agentSession) return { ok: true, message: `whoami: ${who}` }
  const problems: string[] = []
  if (active.length !== 1 || active[0] !== GH_HELPER)
    problems.push(`the only credential helper after an empty reset must be "${GH_HELPER}"`)
  if (git.pushUrl !== undefined && !/^https:\/\/github\.com\//.test(git.pushUrl ?? ""))
    problems.push(
      `the push URL must be https://github.com/<owner>/<repo>.git with no username (it is ${git.pushUrl ?? "unreadable"})`,
    )
  if (!git.login || !git.author?.toLowerCase().includes(git.login.toLowerCase()))
    problems.push(`the commit author must name the gh login (${git.login ?? "unknown"})`)
  const email = git.author?.match(/<([^>]*)>/)?.[1]
  if (git.author && (!email || /\s/.test(email)))
    problems.push("the author email must be one address with no spaces (check user.email)")
  const empty = git.emptyConfigValues ?? []
  if (empty.length)
    problems.push(
      `${empty.join(", ")} is empty, which a hook's child process on Windows can lose; ` +
        "move the git settings into a file named by GIT_CONFIG_GLOBAL",
    )
  if (!problems.length) return { ok: true, message: `whoami: ok, ${who}` }
  return {
    ok: false,
    message: `whoami: FAIL, ${who}: ${problems.join("; ")}. See agent-workflow-playbook.md, section 4, Agent identity, step 5.`,
  }
}

if (import.meta.main) {
  const run = (cmd: string[]): string | null => {
    try {
      const r = Bun.spawnSync(cmd)
      const out = r.stdout.toString().trim()
      return r.exitCode === 0 && out ? out : null
    } catch {
      return null // the tool isn't installed: unknown, so an agent session fails closed
    }
  }
  const id: Identity = {
    login: run(["gh", "api", "user", "--jq", ".login"]),
    permission: run(["gh", "repo", "view", "--json", "viewerPermission", "--jq", ".viewerPermission"]),
  }
  const agent = isAgentSession(process.env)
  const results = [
    verdict(id, agent),
    gitVerdict(
      {
        // Keep the empty lines: each is a reset, and gitVerdict reads what follows the last one.
        helpers: (run(["git", "config", "--get-all", "credential.helper"]) ?? "").split(/\r?\n/),
        author: run(["git", "var", "GIT_AUTHOR_IDENT"]),
        login: id.login,
        emptyConfigValues: emptyConfigValues(process.env),
        pushUrl: run(["git", "remote", "get-url", "--push", "origin"]),
      },
      agent,
    ),
  ]
  for (const v of results) console.log(v.message)
  process.exit(results.every((v) => v.ok) ? 0 : 1)
}
