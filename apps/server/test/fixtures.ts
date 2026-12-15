import { createServer, type Server } from "node:http";

/** A public-domain song in Ultimate Guitar's wiki_tab markup. */
export const AMAZING_GRACE = [
  "[Intro]",
  "[ch]G[/ch]  [ch]C[/ch]  [ch]G[/ch]",
  "",
  "[Verse 1]",
  "[tab]        [ch]G[/ch]                 [ch]G7[/ch]         [ch]C[/ch]       [ch]G[/ch]",
  "Amazing grace, how sweet the sound, that saved a wretch like me[/tab]",
  "[tab]          [ch]G[/ch]              [ch]Em[/ch]       [ch]D[/ch]      [ch]G[/ch]",
  "I once was lost, but now am found, was blind but now I see[/tab]",
  "",
  "",
  "[Outro]",
  "[ch]G[/ch] [ch]D7[/ch] [ch]G[/ch] x2",
].join("\r\n");

/** Wrap page data the way Ultimate Guitar does: HTML-escaped JSON in a data attribute. */
export function storePage(data: unknown): string {
  const json = JSON.stringify({ store: { page: { data } } })
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/'/g, "&#39;");
  return `<!DOCTYPE html><html><body><div class="js-store" data-content="${json}"></div></body></html>`;
}

/** Serves a fake search page and song page on localhost. */
export async function startFixtureServer(): Promise<{ server: Server; base: string }> {
  let base = "";
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? "/", base);
    res.setHeader("Content-Type", "text/html");

    if (url.pathname === "/search.php") {
      res.end(
        storePage({
          results: [
            { id: 1, song_name: "Amazing Grace", artist_name: "Traditional", type: "Chords", version: 1, rating: 4.8, votes: 120, tab_url: `${base}/tab/amazing-grace-chords-1` },
            { id: 2, song_name: "Amazing Grace", artist_name: "Traditional", type: "Chords", version: 2, rating: 4.5, votes: 900, tab_url: `${base}/tab/amazing-grace-chords-2` },
            { id: 3, song_name: "Amazing Grace", artist_name: "Traditional", type: "Pro", version: 1, rating: 5, votes: 50, tab_url: `${base}/tab/pro` },
            { id: 4, song_name: "Ad", artist_name: "Ad", type: "Chords", marketing_type: "TabPro", tab_url: `${base}/tab/ad` },
            { id: 5, song_name: "Elsewhere", artist_name: "X", type: "Chords", votes: 1, tab_url: "https://evil.example.com/x" },
          ],
        })
      );
      return;
    }
    if (url.pathname.startsWith("/tab/amazing-grace")) {
      res.end(
        storePage({
          tab: { song_name: "Amazing Grace", artist_name: "Traditional", tonality_name: "G" },
          tab_view: {
            wiki_tab: { content: AMAZING_GRACE },
            meta: { capo: 2, tuning: { name: "Standard", value: "E A D G B E" }, difficulty: "novice" },
          },
        })
      );
      return;
    }
    if (url.pathname === "/blocked") {
      res.statusCode = 403;
      res.end("Forbidden");
      return;
    }
    res.statusCode = 404;
    res.end("<html>No store here</html>");
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("no address");
  base = `http://127.0.0.1:${address.port}`;
  return { server, base };
}
