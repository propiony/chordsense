import { parseSheet } from "./parseSheet.ts";
import type { SongSearchResult, SongSheet } from "./types.ts";

/** Overridable for local testing against fixture pages. */
const BASE_URL = process.env.UG_BASE_URL ?? "https://www.ultimate-guitar.com";
const USER_AGENT =
  process.env.UG_USER_AGENT ?? "ChordSense/0.1 (personal, non-commercial use)";

const CACHE_TTL_MS = 60 * 60 * 1000; // 1 hour
const CACHE_MAX_ENTRIES = 200;
const MIN_REQUEST_GAP_MS = 1500; // be gentle: at most one upstream request per 1.5 s

export class UpstreamError extends Error {
  constructor(
    message: string,
    readonly status: number
  ) {
    super(message);
  }
}

/** Hosts /api/tab may fetch, so the endpoint can't be used to reach arbitrary URLs. */
const ALLOWED_HOSTS = new Set([new URL(BASE_URL).hostname]);
export function isAllowedSongUrl(value: string): boolean {
  try {
    const url = new URL(value);
    const host = url.hostname;
    return (
      (url.protocol === "https:" &&
        (host === "ultimate-guitar.com" || host.endsWith(".ultimate-guitar.com"))) ||
      ALLOWED_HOSTS.has(host)
    );
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Fetching: cached and serialised so a burst of UI clicks can't hammer the site.

const cache = new Map<string, { expires: number; html: string }>();
let queue: Promise<unknown> = Promise.resolve();
let lastRequestAt = 0;

async function fetchPage(url: string): Promise<string> {
  const cached = cache.get(url);
  if (cached && cached.expires > Date.now()) return cached.html;

  const task = queue.then(async () => {
    const wait = lastRequestAt + MIN_REQUEST_GAP_MS - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    lastRequestAt = Date.now();

    const response = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "text/html" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!response.ok) {
      throw new UpstreamError(
        `Ultimate Guitar responded with HTTP ${response.status}` +
          (response.status === 403 ? " (the request was refused)" : ""),
        502
      );
    }
    return response.text();
  });
  queue = task.catch(() => undefined);

  const html = await task;
  if (cache.size >= CACHE_MAX_ENTRIES) cache.delete(cache.keys().next().value!);
  cache.set(url, { html, expires: Date.now() + CACHE_TTL_MS });
  return html;
}

// ---------------------------------------------------------------------------
// Parsing: pages embed their data as JSON in <div class="js-store" data-content="…">.

const ENTITIES: Record<string, string> = {
  quot: '"',
  amp: "&",
  lt: "<",
  gt: ">",
  apos: "'",
  "#39": "'",
  "#039": "'",
};

function decodeEntities(value: string): string {
  return value.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (entity, code: string) => {
    if (code in ENTITIES) return ENTITIES[code];
    if (code[0] === "#") {
      const n = code[1] === "x" || code[1] === "X" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return Number.isFinite(n) ? String.fromCodePoint(n) : entity;
    }
    return entity;
  });
}

type Json = any;

export function extractPageData(html: string): Json {
  const match = html.match(/<div[^>]*class="js-store"[^>]*data-content="([^"]*)"/);
  if (!match) {
    throw new UpstreamError("Could not find song data on the Ultimate Guitar page (the page layout may have changed).", 502);
  }
  try {
    return JSON.parse(decodeEntities(match[1]))?.store?.page?.data ?? {};
  } catch {
    throw new UpstreamError("Could not read song data from the Ultimate Guitar page.", 502);
  }
}

const CHORDS_TYPE = 300;

export async function searchSongs(query: string): Promise<SongSearchResult[]> {
  const url = `${BASE_URL}/search.php?title=${encodeURIComponent(query)}&type=${CHORDS_TYPE}`;
  const data = extractPageData(await fetchPage(url));
  const results: Json[] = Array.isArray(data.results) ? data.results : [];

  return results
    .filter(
      (r) =>
        r &&
        typeof r.tab_url === "string" &&
        r.marketing_type === undefined &&
        String(r.type ?? "").toLowerCase() === "chords" &&
        isAllowedSongUrl(r.tab_url)
    )
    .map((r) => ({
      id: Number(r.id),
      song: String(r.song_name ?? ""),
      artist: String(r.artist_name ?? ""),
      type: String(r.type),
      version: Number(r.version ?? 1),
      rating: Number(r.rating ?? 0),
      votes: Number(r.votes ?? 0),
      url: r.tab_url,
    }))
    .sort((a, b) => b.votes - a.votes)
    .slice(0, 25);
}

export async function getSongSheet(url: string): Promise<SongSheet> {
  if (!isAllowedSongUrl(url)) throw new UpstreamError("Not an Ultimate Guitar song URL.", 400);

  const data = extractPageData(await fetchPage(url));
  const content = data?.tab_view?.wiki_tab?.content;
  if (typeof content !== "string") {
    throw new UpstreamError("This page has no chord sheet (it may be a Pro or Official tab).", 404);
  }

  const tab = data.tab ?? {};
  const meta = data.tab_view?.meta ?? {};
  const capo = Number(meta.capo);
  const { lines, chords } = parseSheet(content);

  return {
    song: String(tab.song_name ?? ""),
    artist: String(tab.artist_name ?? ""),
    key: tab.tonality_name ? String(tab.tonality_name) : null,
    capo: Number.isFinite(capo) && capo > 0 ? capo : null,
    tuning: meta.tuning?.value ? String(meta.tuning.value) : null,
    difficulty: meta.difficulty ? String(meta.difficulty) : tab.difficulty ? String(tab.difficulty) : null,
    chords,
    lines,
    url,
  };
}
