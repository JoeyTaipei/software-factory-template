// What scripts/content-check.ts skips. Edit per project; globs are repo-relative (Bun.Glob syntax).
// Adding an exemption loosens a check: it needs a dated docs/decisions.md entry in the same commit.
import type { ContentConfig } from "./content-check"

export const contentCheckConfig: ContentConfig = {
  // Not read by either check.
  exempt: [
    "templates/**", // copied into new projects, where the placeholders get filled in
    "scripts/content-check*.ts", // the check and its tests name what they look for
  ],
  // Read for secret names, not for placeholders.
  placeholderExempt: [
    ".github/ISSUE_TEMPLATE/**", // issue forms offer "TBD" as an answer
  ],
  // Server-only folders: code here never ships to a browser, so it may read secret env vars.
  // Add the project's server folders (e.g. "src/server/**", "src/app/api/**", "supabase/functions/**").
  serverOnly: [
    "src/server.ts", // the Template's Bun server
    "src/server/**",
    "**/*.server.ts",
    "scripts/**", // local tooling
    "e2e/**", // tests run in node, never shipped
    ".claude/**", // agent hooks name secret vars to block reading them
  ],
  // Only code files are read for secret names: docs and .env.example may name a variable.
  codeExtensions: [".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".mts", ".cts", ".vue", ".svelte", ".astro", ".html"],
  // Names that match a secret pattern but are public by design (e.g. "NEXT_PUBLIC_MAPBOX_TOKEN").
  publicNames: [],
}
