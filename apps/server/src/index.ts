import { createServer, type ServerResponse } from "node:http";
import { getSongSheet, searchSongs, UpstreamError } from "./ultimateGuitar.ts";

/**
 * Local-only API for the ChordSense web app (personal use).
 * Bound to 127.0.0.1 so it isn't reachable from other machines.
 */
const PORT = Number(process.env.PORT ?? 8787);
const HOST = "127.0.0.1";

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(body));
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", `http://${HOST}`);

  if (req.method !== "GET") return send(res, 405, { error: "Method not allowed" });

  try {
    if (url.pathname === "/api/search") {
      const query = (url.searchParams.get("q") ?? "").trim();
      if (query.length < 2) return send(res, 400, { error: "Enter at least 2 characters." });
      if (query.length > 100) return send(res, 400, { error: "Search is too long." });
      return send(res, 200, { results: await searchSongs(query) });
    }

    if (url.pathname === "/api/tab") {
      const songUrl = url.searchParams.get("url") ?? "";
      return send(res, 200, await getSongSheet(songUrl));
    }

    if (url.pathname === "/api/health") return send(res, 200, { ok: true });

    return send(res, 404, { error: "Not found" });
  } catch (error) {
    if (error instanceof UpstreamError) return send(res, error.status, { error: error.message });
    console.error(error);
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    return send(res, 502, {
      error: timedOut ? "Ultimate Guitar took too long to respond." : "Could not reach Ultimate Guitar.",
    });
  }
});

server.listen(PORT, HOST, () => {
  console.log(`ChordSense song server on http://${HOST}:${PORT}`);
});
