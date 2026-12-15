import type { SongSearchResult, SongSheet } from "../../types/song";

async function getJson<T>(path: string, signal?: AbortSignal): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, { signal });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new Error("Song server is not running. Start it with `pnpm dev:server`.", {
      cause: error,
    });
  }
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    // The Vite proxy answers 5xx with no JSON body when the server is down.
    if (response.status >= 500 && !body) {
      throw new Error("Song server is not running. Start it with `pnpm dev:server`.");
    }
    throw new Error(body?.error ?? `Request failed (HTTP ${response.status})`);
  }
  return body as T;
}

export const searchSongs = (query: string, signal?: AbortSignal) =>
  getJson<{ results: SongSearchResult[] }>(
    `/api/search?q=${encodeURIComponent(query)}`,
    signal
  ).then((body) => body.results);

export const fetchSongSheet = (url: string, signal?: AbortSignal) =>
  getJson<SongSheet>(`/api/tab?url=${encodeURIComponent(url)}`, signal);
