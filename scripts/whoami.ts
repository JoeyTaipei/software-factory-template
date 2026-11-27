// Which GitHub identity `gh` acts as here: `bun scripts/whoami.ts`. Exit 1 when an
// agent session runs `gh` with Admin or Maintain on this repo (the owner's identity),
// or when it can't tell; exit 0 otherwise. Reads no secret: only the login and the
// repo permission GitHub reports for the active `gh` account.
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

if (import.meta.main) {
  const gh = (...args: string[]): string | null => {
    const run = Bun.spawnSync(["gh", ...args])
    const out = run.stdout.toString().trim()
    return run.exitCode === 0 && out ? out : null
  }
  const id: Identity = {
    login: gh("api", "user", "--jq", ".login"),
    permission: gh("repo", "view", "--json", "viewerPermission", "--jq", ".viewerPermission"),
  }
  const v = verdict(id, isAgentSession(process.env))
  console.log(v.message)
  process.exit(v.ok ? 0 : 1)
}
