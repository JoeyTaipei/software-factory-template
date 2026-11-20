// Test helper: runs a hook exactly as Claude Code does, with the command from
// .claude/settings.json in a shell, so the tests cover the node-or-bun choice too.
import { readFileSync } from "node:fs"
import path from "node:path"

const projectDir = path.resolve(import.meta.dir, "..", "..")

export async function runHook(hook: string, payload: unknown, env: Record<string, string> = {}) {
  const settings = JSON.parse(readFileSync(path.join(projectDir, ".claude", "settings.json"), "utf8"))
  const commands: string[] = settings.hooks.PreToolUse.flatMap((m: any) => m.hooks.map((h: any) => h.command))
  const command = commands.find((c) => c.includes(`/.claude/hooks/${hook}`))
  if (!command) throw new Error(`no hook command for ${hook} in .claude/settings.json`)
  const proc = Bun.spawn([Bun.which("sh") ?? "/bin/sh", "-c", command], {
    stdin: new TextEncoder().encode(JSON.stringify(payload)),
    env: { ...process.env, CLAUDE_PROJECT_DIR: projectDir, ...env },
    stdout: "pipe",
    stderr: "pipe",
  })
  const [code, stdout, stderr] = await Promise.all([proc.exited, new Response(proc.stdout).text(), new Response(proc.stderr).text()])
  return { code, stdout, stderr }
}
