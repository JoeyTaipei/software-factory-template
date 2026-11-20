// Fails when a tool version is pinned differently in two places.
// Runs before `bun install` in CI, so it must not import any dependency.

const pkg = await Bun.file("package.json").json()
const dockerfile = await Bun.file(".devcontainer/Dockerfile").text()

const checks = [
  {
    name: "Bun",
    expected: pkg.packageManager?.replace(/^bun@/, ""),
    expectedFrom: 'package.json "packageManager"',
    actual: dockerfile.match(/^FROM oven\/bun:(\S+)/m)?.[1],
    actualFrom: ".devcontainer/Dockerfile FROM oven/bun:<version>",
  },
  {
    name: "Playwright",
    expected: pkg.devDependencies?.["@playwright/test"],
    expectedFrom: 'package.json devDependencies["@playwright/test"]',
    actual: dockerfile.match(/playwright@(\S+)/)?.[1],
    actualFrom: ".devcontainer/Dockerfile playwright@<version>",
  },
]

const failures = checks.filter((check) => !check.expected || check.expected !== check.actual)

checks
  .filter((check) => !failures.includes(check))
  .forEach((check) => console.log(`ok   ${check.name} ${check.expected}`))

failures.forEach((check) =>
  console.error(
    `FAIL ${check.name}: ${check.expectedFrom} = ${check.expected ?? "missing"}, ${check.actualFrom} = ${check.actual ?? "missing"}`,
  ),
)

if (failures.length > 0) process.exit(1)
