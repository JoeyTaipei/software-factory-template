// e2e tests (`bun run test:e2e`): the real server on a real port, started by webServer below.
// CI runs them after `bun run check` (.github/workflows/ci.yml). Tests that only use the
// `request` fixture need no browser; add a browser project when the app gets a UI.
import { defineConfig } from "@playwright/test"

const port = 3100

export default defineConfig({
  testDir: "./e2e",
  forbidOnly: !!process.env.CI,
  retries: 0, // a flaky e2e test is a finding, not something to retry away
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: `http://127.0.0.1:${port}` },
  webServer: {
    command: "bun src/server.ts",
    url: `http://127.0.0.1:${port}/health`,
    env: { PORT: String(port) },
    reuseExistingServer: !process.env.CI,
    timeout: 120_000, // bun can take ~30 s to start on Windows
  },
})
