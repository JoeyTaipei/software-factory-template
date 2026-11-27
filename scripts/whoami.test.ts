import { expect, test } from "bun:test"
import { isAgentSession, verdict } from "./whoami"

test.each([
  [{ CLAUDECODE: "1" }, true],
  [{ AGENT_SESSION: "1" }, true],
  [{ CLAUDECODE: "0" }, false],
  [{ CLAUDECODE: "" }, false],
  [{}, false],
])("isAgentSession(%p) = %p", (env, expected) => {
  expect(isAgentSession(env)).toBe(expected)
})

// One row per GitHub repository permission (GraphQL RepositoryPermission).
test.each([
  ["ADMIN", false],
  ["MAINTAIN", false],
  ["WRITE", true],
  ["TRIAGE", true],
  ["READ", true],
])("in an agent session, permission %s passes = %p", (permission, ok) => {
  expect(verdict({ login: "someone", permission }, true).ok).toBe(ok)
})

test("the permission table has exactly the five GitHub roles", () => {
  const roles = ["ADMIN", "MAINTAIN", "WRITE", "TRIAGE", "READ"]
  expect(roles.filter((p) => !verdict({ login: "x", permission: p }, true).ok)).toEqual(["ADMIN", "MAINTAIN"])
})

test("owner identity in an agent session fails and names the login and the fix", () => {
  const v = verdict({ login: "JoeyTaipei", permission: "ADMIN" }, true)
  expect(v.ok).toBe(false)
  expect(v.message).toContain("JoeyTaipei")
  expect(v.message).toContain("ADMIN")
  expect(v.message).toContain("agent account")
})

test("unknown permission in an agent session fails closed", () => {
  const v = verdict({ login: "bot", permission: null }, true)
  expect(v.ok).toBe(false)
  expect(v.message).toContain("bot")
})

test("unknown login and permission in an agent session fails closed", () => {
  const v = verdict({ login: null, permission: null }, true)
  expect(v.ok).toBe(false)
  expect(v.message).toContain("unknown")
})

test("unexpected permission text in an agent session fails closed", () => {
  expect(verdict({ login: "bot", permission: "OWNER" }, true).ok).toBe(false)
})

test("the agent account with write access passes and says who it is", () => {
  const v = verdict({ login: "acme-bot", permission: "WRITE" }, true)
  expect(v.ok).toBe(true)
  expect(v.message).toContain("acme-bot")
  expect(v.message).toContain("WRITE")
})

test("outside an agent session the owner identity passes (the owner's own terminal)", () => {
  const v = verdict({ login: "JoeyTaipei", permission: "ADMIN" }, false)
  expect(v.ok).toBe(true)
  expect(v.message).toContain("not an agent session")
})
