import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, ExternalLink, Loader2, Search, Star } from "lucide-react";
import { fetchSongSheet, searchSongs } from "../../lib/api/songs";
import { findLibraryChord } from "../../lib/music/chordLibrary";
import { buildChord } from "../../lib/music/chordBuilder";
import { useCustomChords } from "../../store/customChordStore";
import { useBoardStore } from "../../store/boardStore";
import type { SheetLine, SongSearchResult, SongSheet } from "../../types/song";

type View =
  | { kind: "idle" }
  | { kind: "loading"; label: string }
  | { kind: "error"; message: string }
  | { kind: "results"; query: string; results: SongSearchResult[] }
  | { kind: "sheet"; sheet: SongSheet };

export default function SongPanel() {
  const [query, setQuery] = useState("");
  const [view, setView] = useState<View>({ kind: "idle" });
  const [lastResults, setLastResults] = useState<SongSearchResult[]>([]);
  const [activeChord, setActiveChord] = useState<string | null>(null);
  const loadChord = useBoardStore((state) => state.loadChord);
  const request = useRef<AbortController | null>(null);

  useEffect(() => () => request.current?.abort(), []);

  /** Run one request at a time; a new search or click cancels the previous one. */
  const run = async <T,>(label: string, task: (signal: AbortSignal) => Promise<T>) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    setView({ kind: "loading", label });
    try {
      return await task(controller.signal);
    } catch (error) {
      if (controller.signal.aborted) return undefined;
      setView({ kind: "error", message: error instanceof Error ? error.message : String(error) });
      return undefined;
    }
  };

  const onSearch = async (event: FormEvent) => {
    event.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) return;
    const results = await run(`Searching for “${trimmed}”…`, (signal) => searchSongs(trimmed, signal));
    if (!results) return;
    setLastResults(results);
    setView({ kind: "results", query: trimmed, results });
  };

  const openSong = async (result: SongSearchResult) => {
    const sheet = await run(`Loading ${result.song}…`, (signal) => fetchSongSheet(result.url, signal));
    if (!sheet) return;
    setActiveChord(null);
    setView({ kind: "sheet", sheet });
  };

  const customChords = useCustomChords((state) => state.chords);

  /** Library or custom fingering if there is one, otherwise a generated shape. */
  const playChord = (name: string) => {
    const known = findLibraryChord(name, customChords);
    const built = known ? null : buildChord(name);
    const chord = known ?? (built?.ok ? built.chord : null);
    if (!chord) return;
    loadChord(chord);
    setActiveChord(name);
  };

  return (
    <aside className="flex max-h-[calc(100vh-3rem)] flex-col rounded-2xl border border-[#303541] bg-[#20242D] xl:sticky xl:top-6">
      <div className="border-b border-[#303541] p-5">
        <h2 className="text-lg font-semibold text-gray-100">Song chords</h2>
        <p className="mt-1 text-xs text-gray-500">
          Search Ultimate Guitar, then click a chord to put it on the fretboard.
        </p>

        <form onSubmit={onSearch} className="mt-4 flex gap-2" role="search">
          <label className="relative flex-1">
            <span className="sr-only">Song or artist</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-gray-500" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Song title, e.g. Wonderwall"
              className="w-full rounded-lg border border-[#414653] bg-[#191C23] py-2 pr-3 pl-9 text-sm text-gray-100 placeholder:text-gray-600 focus:border-orange-400 focus:outline-none"
            />
          </label>
          <button
            type="submit"
            disabled={query.trim().length < 2 || view.kind === "loading"}
            className="cursor-pointer rounded-lg bg-orange-500 px-4 py-2 text-sm font-semibold text-[#111318] transition hover:bg-orange-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            Search
          </button>
        </form>
      </div>

      <div className="min-h-48 flex-1 overflow-y-auto p-5">
        {view.kind === "idle" && (
          <p className="text-sm text-gray-500">Search for a song to see its chords and lyrics here.</p>
        )}

        {view.kind === "loading" && (
          <p className="flex items-center gap-2 text-sm text-gray-400" role="status">
            <Loader2 className="h-4 w-4 animate-spin" /> {view.label}
          </p>
        )}

        {view.kind === "error" && (
          <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-sm text-red-300" role="alert">
            {view.message}
          </div>
        )}

        {view.kind === "results" && (
          <ResultsList query={view.query} results={view.results} onOpen={openSong} />
        )}

        {view.kind === "sheet" && (
          <SheetView
            sheet={view.sheet}
            activeChord={activeChord}
            onChord={playChord}
            onBack={
              lastResults.length > 0
                ? () => setView({ kind: "results", query: query.trim(), results: lastResults })
                : undefined
            }
          />
        )}
      </div>

      <p className="border-t border-[#303541] px-5 py-3 text-[11px] text-gray-600">
        Chord sheets come from Ultimate Guitar and belong to their authors. For personal use only.
      </p>
    </aside>
  );
}

function ResultsList({
  query,
  results,
  onOpen,
}: {
  query: string;
  results: SongSearchResult[];
  onOpen: (result: SongSearchResult) => void;
}) {
  if (results.length === 0) {
    return <p className="text-sm text-gray-500">No chord sheets found for “{query}”.</p>;
  }

  return (
    <ul className="space-y-1.5" aria-label="Search results">
      {results.map((result) => (
        <li key={result.id}>
          <button
            onClick={() => onOpen(result)}
            className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-transparent px-3 py-2 text-left transition hover:border-[#414653] hover:bg-[#292D36]"
          >
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-gray-100">
                {result.song}
                {result.version > 1 && <span className="ml-1.5 text-xs text-gray-500">v{result.version}</span>}
              </span>
              <span className="block truncate text-xs text-gray-500">{result.artist}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1 text-xs text-gray-400">
              <Star className="h-3 w-3 fill-orange-400 text-orange-400" />
              {result.rating.toFixed(1)}
              <span className="text-gray-600">({result.votes})</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function SheetView({
  sheet,
  activeChord,
  onChord,
  onBack,
}: {
  sheet: SongSheet;
  activeChord: string | null;
  onChord: (name: string) => void;
  onBack?: () => void;
}) {
  const facts = [
    sheet.key && `Key ${sheet.key}`,
    sheet.capo && `Capo ${sheet.capo}`,
    sheet.tuning && sheet.tuning.replace(/\s+/g, "") !== "EADGBE" && `Tuning ${sheet.tuning}`,
    sheet.difficulty && sheet.difficulty[0].toUpperCase() + sheet.difficulty.slice(1),
  ].filter(Boolean) as string[];

  return (
    <div>
      {onBack && (
        <button
          onClick={onBack}
          className="mb-3 flex cursor-pointer items-center gap-1 text-xs text-gray-400 hover:text-orange-400"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back to results
        </button>
      )}

      <h3 className="text-xl font-bold text-gray-100">{sheet.song}</h3>
      <p className="text-sm text-gray-400">{sheet.artist}</p>

      {facts.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {facts.map((fact) => (
            <span key={fact} className="rounded-md bg-[#292D36] px-2 py-0.5 text-xs text-gray-300">
              {fact}
            </span>
          ))}
        </div>
      )}

      <a
        href={sheet.url}
        target="_blank"
        rel="noreferrer"
        className="mt-2 inline-flex items-center gap-1 text-xs text-cyan-400 hover:underline"
      >
        Open on Ultimate Guitar <ExternalLink className="h-3 w-3" />
      </a>

      {/* Every chord in the song */}
      <div className="mt-4 flex flex-wrap gap-1.5" aria-label="Chords in this song">
        {sheet.chords.map((name) => (
          <ChordChip key={name} name={name} active={name === activeChord} onChord={onChord} pill />
        ))}
      </div>

      <div className="mt-4 overflow-x-auto rounded-lg bg-[#191C23] p-4 font-mono text-[13px] leading-5">
        {sheet.lines.map((line, index) => (
          <SheetLineView key={index} line={line} activeChord={activeChord} onChord={onChord} />
        ))}
      </div>
    </div>
  );
}

function SheetLineView({
  line,
  activeChord,
  onChord,
}: {
  line: SheetLine;
  activeChord: string | null;
  onChord: (name: string) => void;
}) {
  if (line.kind === "blank") return <div className="h-4" />;

  if (line.kind === "section") {
    return <div className="mt-1 font-sans text-xs font-semibold tracking-wider text-gray-500 uppercase">{line.label}</div>;
  }

  if (line.kind === "text") {
    return <div className="whitespace-pre text-gray-200">{line.text}</div>;
  }

  // Chord line: keep every character in its column so chords sit over the right syllable.
  const parts: ReactNode[] = [];
  let cursor = 0;
  line.chords.forEach((mark, i) => {
    if (mark.col > cursor) parts.push(line.text.slice(cursor, mark.col));
    parts.push(<ChordChip key={i} name={mark.name} active={mark.name === activeChord} onChord={onChord} />);
    cursor = mark.col + mark.name.length;
  });
  parts.push(line.text.slice(cursor));

  return <div className="whitespace-pre text-gray-500">{parts}</div>;
}

function ChordChip({
  name,
  active,
  onChord,
  pill = false,
}: {
  name: string;
  active: boolean;
  onChord: (name: string) => void;
  pill?: boolean;
}) {
  const customChords = useCustomChords((state) => state.chords);
  // Unknown spellings (e.g. "N.C.", unusual extensions) can't be shown.
  const inLibrary = useMemo(
    () => Boolean(findLibraryChord(name, customChords)) || buildChord(name).ok,
    [name, customChords]
  );
  const base = pill ? "rounded-md border px-2 py-0.5 font-mono text-sm" : "";

  if (!inLibrary) {
    return (
      <span
        title={`${name}: no shape found in the first five frets`}
        className={`${base} font-bold text-orange-300/50 ${pill ? "border-[#303541]" : ""}`}
      >
        {name}
      </span>
    );
  }

  return (
    <button
      onClick={() => onChord(name)}
      title={`Show ${name} on the fretboard`}
      aria-pressed={active}
      className={`cursor-pointer font-bold transition ${base} ${
        active
          ? `text-orange-300 ${pill ? "border-orange-400 bg-orange-500/15" : "underline"}`
          : `text-orange-400 hover:text-orange-300 ${pill ? "border-[#414653] hover:border-orange-400" : "hover:underline"}`
      }`}
    >
      {name}
    </button>
  );
}
