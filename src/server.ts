// Exported separately from Bun.serve so tests can call it without opening a port.
export function handleRequest(request: Request) {
  const url = new URL(request.url)
  if (url.pathname === "/health") return Response.json({ status: "ok" })
  return new Response("Not Found", { status: 404 })
}

// Only start the server when this file is run directly (bun dev / bun start), not when imported by tests.
if (import.meta.main) {
  const server = Bun.serve({ port: Number(process.env.PORT ?? 3000), fetch: handleRequest })
  console.log(`Listening on ${server.url.href}`)
}
