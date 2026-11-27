// Testing strategy: the real server over a real port (Bun.serve started by playwright.config.ts
// webServer), not handleRequest in-process. Partitions: a known route, an unknown route.
// Uses only the `request` fixture, so no browser is needed.
import { expect, test } from "@playwright/test"

test("covers: known route - GET /health over a real port returns ok", async ({ request }) => {
  const response = await request.get("/health")
  expect(response.status()).toBe(200)
  expect(await response.json()).toEqual({ status: "ok" })
})

test("covers: unknown route - GET /nope over a real port returns 404", async ({ request }) => {
  const response = await request.get("/nope")
  expect(response.status()).toBe(404)
})
