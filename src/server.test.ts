import { expect, test } from "bun:test"
import { handleRequest } from "./server"

test("health check returns ok", async () => {
  const response = handleRequest(new Request("http://localhost/health"))
  expect(response.status).toBe(200)
  expect(await response.json()).toEqual({ status: "ok" })
})

test("unknown path returns 404", () => {
  expect(handleRequest(new Request("http://localhost/nope")).status).toBe(404)
})
