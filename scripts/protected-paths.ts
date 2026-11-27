// Fails when a PR changes a protected path (scripts/risk-paths.json → protected):
//   <changed files, one per line> | bun scripts/protected-paths.ts
// The required status check `protected-paths` (.github/workflows/protected-paths.yml) runs
// main's copy of this script and of the list, so a PR can't edit its way past the gate.
// A failing check makes GitHub refuse /verify-pr's pinned merge; the owner merges such a
// PR with GitHub's bypass. Exit 0 = no protected file, 1 = protected files found.
import { protectedFiles } from "./risk"

/** One repo-relative path per non-blank line (CRLF-safe). */
export function parseChanged(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
}

/** The exit code and report lines for a PR's changed files. */
export function verdict(files: string[]): { code: 0 | 1; lines: string[] } {
  const hits = protectedFiles(files)
  if (!hits.length) return { code: 0, lines: ["protected-paths: none"] }
  return {
    code: 1,
    lines: [
      ...hits.map((file) => `protected-paths: ${file}`),
      "protected-paths: this PR changes protected files, so the owner merges it (GitHub bypass); /verify-pr never does",
    ],
  }
}

if (import.meta.main) {
  const { code, lines } = verdict(parseChanged(await Bun.stdin.text()))
  console.log(lines.join("\n"))
  process.exit(code)
}
