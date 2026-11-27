import { expect, test } from "bun:test"
import { gitVerdict, isAgentSession, verdict } from "./whoami"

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

const GH_HELPER = "!gh auth git-credential"

test.each([
  [
    "the bot's helper and author",
    { helpers: ["manager", "", GH_HELPER], author: "acme-bot <1+acme-bot@users.noreply.github.com> 1 +0000" },
    true,
  ],
  [
    "the owner's credential manager last",
    { helpers: ["manager"], author: "acme-bot <1+acme-bot@users.noreply.github.com> 1 +0000" },
    false,
  ],
  ["no helper at all", { helpers: [], author: "acme-bot <1+acme-bot@users.noreply.github.com> 1 +0000" }, false],
  [
    "the gh helper but the owner as author",
    { helpers: ["", GH_HELPER], author: "Owner Name <owner@example.com> 1 +0000" },
    false,
  ],
  ["no author ident", { helpers: ["", GH_HELPER], author: null }, false],
])("gitVerdict in an agent session with %s passes = %p", (_label, git, ok) => {
  expect(gitVerdict({ ...git, login: "acme-bot" }, true).ok).toBe(ok)
})

test("gitVerdict matches the login in the author case-insensitively", () => {
  expect(gitVerdict({ helpers: [GH_HELPER], author: "Acme-Bot <x@y> 1 +0000", login: "acme-bot" }, true).ok).toBe(true)
})

test("gitVerdict fails closed when the gh login is unknown", () => {
  expect(gitVerdict({ helpers: [GH_HELPER], author: "acme-bot <x@y> 1 +0000", login: null }, true).ok).toBe(false)
})

test("gitVerdict failure names what is wrong", () => {
  const v = gitVerdict({ helpers: ["manager"], author: "Owner <o@x> 1 +0000", login: "acme-bot" }, true)
  expect(v.message).toContain("credential helper")
  expect(v.message).toContain("author")
})

test("gitVerdict outside an agent session only reports", () => {
  expect(gitVerdict({ helpers: ["manager"], author: null, login: "owner" }, false).ok).toBe(true)
})
