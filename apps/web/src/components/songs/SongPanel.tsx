import { useEffect, useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowLeft, ClipboardPaste, ExternalLink, Loader2, Lock, Pause, Play, Search, Square, Star } from "lucide-react";
import { fetchSongSheet, searchSongs } from "../../lib/api/songs";
import { findLibraryChord } from "../../lib/music/chordLibrary";
import { buildChord } from "../../lib/music/chordBuilder";
import { parseChordSheet } from "../../lib/music/parseChordSheet";
import { buildPracticeSequence } from "../../lib/music/practice";
import { strumEngine } from "../../lib/audio/strumEngine";
import { STEPS_PER_CHORD_OPTIONS, usePlayback } from "../../store/playbackStore";
import { useCustomChords } from "../../store/customChordStore";
import { useBoardStore } from "../../store/boardStore";
import type { SheetLine, SongSearchResult, SongSheet } from "../../types/song";

/**
 * Song search needs the local song server, which is for personal use only and is
 * never deployed. Hosted builds set VITE_SONG_SEARCH=off: search mode is locked there
 * and the panel offers pasting a sheet instead.
 */
const SONG_SEARCH_ENABLED = import.meta.env.VITE_SONG_SEARCH !== "off";

type SearchView =
  | { kind: "idle" }
  | { kind: "loading"; label: string }
  | { kind: "error"; message: string }
  | { kind: "results"; query: string; results: SongSearchResult[] }
  | { kind: "sheet"; sheet: SongSheet };

type Mode = "search" | "paste";

const PASTE_STORAGE_KEY = "chordsense-pasted-sheet";

/** Library or custom fingering if there is one, otherwise a generated shape. */
function usePlayChord() {
  const [activeChord, setActiveChord] = useState<string | null>(null);
  const loadChord = useBoardStore((state) => state.loadChord);
  const customChords = useCustomChords((state) => state.chords);

  const playChord = (name: string) => {
    const known = findLibraryChord(name, customChords);
    const built = known ? null : buildChord(name);
    const chord = known ?? (built?.ok ? built.chord : null);
    if (!chord) return;
    loadChord(chord);
    setActiveChord(name);
  };

  return { activeChord, setActiveChord, playChord };
}

export default function SongPanel() {
  // The hosted site can't search, so it starts on (and stays in) paste mode.
  const [mode, setMode] = useState<Mode>(SONG_SEARCH_ENABLED ? "search" : "paste");

  return (
    <aside className="ui-card flex max-h-[calc(100vh-3rem)] flex-col rounded-2xl xl:sticky xl:top-6">
      <div className="p-5 pb-0">
        <h2 className="ui-heading text-2xl text-ink">Song chords</h2>
        <p className="mt-1 text-xs text-subtle">
          Get a song&apos;s chords, then click a chord to put it on the fretboard.
        </p>

        <div
          role="radiogroup"
          aria-label="How to get a song's chords"
          className="mt-4 grid grid-cols-2 gap-1 rounded-lg border border-edge bg-panel p-1"
        >
          <ModeButton
            selected={mode === "search"}
            disabled={!SONG_SEARCH_ENABLED}
            onSelect={() => setMode("search")}
            testId="mode-search"
            title={SONG_SEARCH_ENABLED ? undefined : "Only available when you run ChordSense on your computer"}
          >
            {SONG_SEARCH_ENABLED ? <Search className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
            Search Ultimate Guitar
          </ModeButton>
          <ModeButton
            selected={mode === "paste"}
            onSelect={() => setMode("paste")}
            testId="mode-paste"
          >
            <ClipboardPaste className="h-4 w-4" />
            Paste a sheet
          </ModeButton>
        </div>

      </div>

      {/* Both stay mounted so switching back keeps your results or your paste. */}
      {SONG_SEARCH_ENABLED && (
        <div className={mode === "search" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
          <SearchMode />
        </div>
      )}
      <div className={mode === "paste" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
        <PasteMode />
      </div>
    </aside>
  );
}

function ModeButton({
  selected,
  disabled = false,
  onSelect,
  testId,
  title,
  children,
}: {
  selected: boolean;
  disabled?: boolean;
  onSelect: () => void;
  testId: string;
  title?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onSelect}
      title={title}
      data-testid={testId}
      className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-md px-2 py-2 text-xs font-semibold whitespace-nowrap transition disabled:cursor-not-allowed disabled:opacity-50 ${
        selected ? "bg-accent text-on-accent" : "text-muted enabled:hover:bg-control enabled:hover:text-ink"
      }`}
    >
      {children}
    </button>
  );
}

/** Search Ultimate Guitar through the local song server (local runs only). */
function SearchMode() {
  const [query, setQuery] = useState("");
  const [view, setView] = useState<SearchView>({ kind: "idle" });
  const [lastResults, setLastResults] = useState<SongSearchResult[]>([]);
  const { activeChord, setActiveChord, playChord } = usePlayChord();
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

  return (
    <>
      <div className="border-b border-line p-5">
        <form onSubmit={onSearch} className="flex gap-2" role="search">
          <label className="relative flex-1">
            <span className="sr-only">Song or artist</span>
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-subtle" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Song title, e.g. Wonderwall"
              className="w-full rounded-lg border border-edge bg-panel py-2 pr-3 pl-9 text-sm text-ink placeholder:text-faint focus:border-accent focus:outline-none"
            />
          </label>
          <button
            type="submit"
            disabled={query.trim().length < 2 || view.kind === "loading"}
            className="cursor-pointer rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-on-accent transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
          >
            Search
          </button>
        </form>
      </div>

      <div className="flex min-h-48 flex-1 flex-col overflow-y-auto p-5">
        {view.kind === "idle" && (
          <p className="text-sm text-subtle">Search for a song to see its chords and lyrics here.</p>
        )}

        {view.kind === "loading" && (
          <p className="flex items-center gap-2 text-sm text-muted" role="status">
            <Loader2 className="h-4 w-4 animate-spin" /> {view.label}
          </p>
        )}

        {view.kind === "error" && (
          <div className="rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger" role="alert">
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
            backLabel="Back to results"
            onBack={
              lastResults.length > 0
                ? () => setView({ kind: "results", query: query.trim(), results: lastResults })
                : undefined
            }
          />
        )}
      </div>

      <p className="border-t border-line px-5 py-3 text-[11px] text-faint">
        Chord sheets come from Ultimate Guitar and belong to their authors. For personal use only.
      </p>
    </>
  );
}

const readStored = () => {
  try {
    return JSON.parse(sessionStorage.getItem(PASTE_STORAGE_KEY) ?? "null") as
      | { title: string; text: string }
      | null;
  } catch {
    return null;
  }
};

/** Paste chords and lyrics copied from anywhere; everything stays in the browser. */
function PasteMode() {
  const [stored] = useState(readStored);
  const [title, setTitle] = useState(stored?.title ?? "");
  const [text, setText] = useState(stored?.text ?? "");
  const [shown, setShown] = useState<SongSheet | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { activeChord, setActiveChord, playChord } = usePlayChord();

  // Keep the paste for this browser session, like the custom chords.
  useEffect(() => {
    sessionStorage.setItem(PASTE_STORAGE_KEY, JSON.stringify({ title, text }));
  }, [title, text]);

  const onShow = (event: FormEvent) => {
    event.preventDefault();
    const { lines, chords } = parseChordSheet(text);
    if (chords.length === 0) {
      setError("No chords found. Put chords on their own line above the lyrics, or inline like [G]Amazing [C]grace.");
      return;
    }
    setError(null);
    setActiveChord(null);
    setShown({
      song: title.trim() || "Pasted sheet",
      artist: "",
      key: null,
      capo: null,
      tuning: null,
      difficulty: null,
      chords,
      lines,
      url: "",
    });
  };

  const searchUrl = `https://www.ultimate-guitar.com/search.php?search_type=title&value=${encodeURIComponent(title.trim())}`;

  return (
    <div className="flex min-h-48 flex-1 flex-col overflow-y-auto p-5">
      {shown ? (
        <SheetView
          sheet={shown}
          activeChord={activeChord}
          onChord={playChord}
          backLabel="Edit sheet"
          onBack={() => setShown(null)}
        />
      ) : (
        <form onSubmit={onShow} className="flex flex-col gap-3" data-testid="paste-form">
          <label className="text-xs font-medium text-muted">
            Song title <span className="font-normal text-faint">(optional)</span>
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. Amazing Grace"
              className="mt-1 block w-full rounded-lg border border-edge bg-panel px-3 py-2 text-sm text-ink placeholder:text-faint focus:border-accent focus:outline-none"
            />
          </label>

          <label className="text-xs font-medium text-muted">
            Chords and lyrics
            <textarea
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setError(null);
              }}
              rows={12}
              spellCheck={false}
              placeholder={"Paste a chord sheet, e.g.\n\n[Verse]\nG              C        G\nAmazing grace, how sweet the sound"}
              className="mt-1 block w-full resize-y rounded-lg border border-edge bg-panel px-3 py-2 font-mono text-[13px] leading-5 text-ink placeholder:font-sans placeholder:text-faint focus:border-accent focus:outline-none"
            />
          </label>

          {error && (
            <p className="rounded-lg border border-danger/30 bg-danger/10 p-3 text-sm text-danger" role="alert">
              {error}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="submit"
              disabled={!text.trim()}
              className="cursor-pointer rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-on-accent transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
            >
              Show chords
            </button>
            {text && (
              <button
                type="button"
                onClick={() => {
                  setText("");
                  setTitle("");
                  setError(null);
                }}
                className="cursor-pointer rounded-lg border border-edge px-3 py-2 text-sm text-muted transition hover:border-edge-strong hover:text-ink"
              >
                Clear
              </button>
            )}
          </div>

          <p className="text-xs text-subtle">
            Copy a sheet from any site and paste it here. Works with chords above the lyrics, inline
            chords like <span className="font-mono">[G]Amazing</span>, and section headings like{" "}
            <span className="font-mono">[Chorus]</span>.{" "}
            <a href={searchUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-accent-2 hover:underline">
              Find {title.trim() ? `“${title.trim()}”` : "a song"} on Ultimate Guitar <ExternalLink className="h-3 w-3" />
            </a>
          </p>
        </form>
      )}
    </div>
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
    return <p className="text-sm text-subtle">No chord sheets found for “{query}”.</p>;
  }

  return (
    <ul className="space-y-1.5" aria-label="Search results">
      {results.map((result) => (
        <li key={result.id}>
          <button
            onClick={() => onOpen(result)}
            className="flex w-full cursor-pointer items-center justify-between gap-3 rounded-lg border border-transparent px-3 py-2 text-left transition hover:border-edge hover:bg-control"
          >
            <span className="min-w-0">
              <span className="block truncate text-sm font-medium text-ink">
                {result.song}
                {result.version > 1 && <span className="ml-1.5 text-xs text-subtle">v{result.version}</span>}
              </span>
              <span className="block truncate text-xs text-subtle">{result.artist}</span>
            </span>
            <span className="flex shrink-0 items-center gap-1 text-xs text-muted">
              <Star className="h-3 w-3 fill-accent text-accent" />
              {result.rating.toFixed(1)}
              <span className="text-faint">({result.votes})</span>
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
  backLabel = "Back",
}: {
  sheet: SongSheet;
  activeChord: string | null;
  onChord: (name: string) => void;
  onBack?: () => void;
  backLabel?: string;
}) {
  const owner = useId();
  const practice = usePlayback((state) => state.practice);
  const practiceIndex = usePlayback((state) => state.practiceIndex);
  const playing =
    practice?.owner === owner && practiceIndex !== null ? practice.items[practiceIndex] : null;

  // Leaving this sheet (back, edit, another song) stops its practice run.
  useEffect(
    () => () => {
      const { practice: running, stop } = usePlayback.getState();
      if (running?.owner === owner) stop();
    },
    [owner]
  );

  const facts = [
    sheet.key && `Key ${sheet.key}`,
    sheet.capo && `Capo ${sheet.capo}`,
    sheet.tuning && sheet.tuning.replace(/\s+/g, "") !== "EADGBE" && `Tuning ${sheet.tuning}`,
    sheet.difficulty && sheet.difficulty[0].toUpperCase() + sheet.difficulty.slice(1),
  ].filter(Boolean) as string[];

  // Everything down to the chord list stays in place; only the lyrics box scrolls,
  // both ways, so its scrollbars are always on screen.
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0">
        {onBack && (
          <button
            onClick={onBack}
            className="mb-3 flex cursor-pointer items-center gap-1 text-xs text-muted hover:text-accent"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> {backLabel}
          </button>
        )}

        <h3 className="ui-heading text-2xl text-ink">{sheet.song}</h3>
        {sheet.artist && <p className="text-sm text-muted">{sheet.artist}</p>}

        {facts.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {facts.map((fact) => (
              <span key={fact} className="rounded-md border border-line bg-control px-2 py-0.5 text-xs text-ink-soft">
                {fact}
              </span>
            ))}
          </div>
        )}

        {sheet.url && (
          <a
            href={sheet.url}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-flex items-center gap-1 text-xs text-accent-2 hover:underline"
          >
            Open on Ultimate Guitar <ExternalLink className="h-3 w-3" />
          </a>
        )}

        <PracticeBar sheet={sheet} owner={owner} />

        {/* Every chord in the song */}
        <div className="mt-4 flex flex-wrap gap-1.5" aria-label="Chords in this song">
          {sheet.chords.map((name) => (
            <ChordChip key={name} name={name} active={name === activeChord} onChord={onChord} pill />
          ))}
        </div>
      </div>

      <div
        className="mt-4 min-h-40 flex-1 overflow-auto rounded-lg bg-panel p-4 font-mono text-[13px] leading-5"
        data-sheet-scroll
        data-testid="sheet-lyrics"
      >
        {sheet.lines.map((line, index) => (
          <SheetLineView
            key={index}
            line={line}
            activeChord={activeChord}
            onChord={onChord}
            playingMark={playing?.line === index ? playing.mark : null}
          />
        ))}
      </div>
    </div>
  );
}

/**
 * Play the song through: its chords in order, each for half a bar to two bars,
 * in the strumming pattern and tempo of the pattern builder.
 */
function PracticeBar({ sheet, owner }: { sheet: SongSheet; owner: string }) {
  const customChords = useCustomChords((state) => state.chords);
  const { items, skipped } = useMemo(
    () => buildPracticeSequence(sheet.lines, customChords),
    [sheet.lines, customChords]
  );
  const practice = usePlayback((state) => state.practice);
  const practiceIndex = usePlayback((state) => state.practiceIndex);
  const bpm = usePlayback((state) => state.bpm);
  const setBpm = usePlayback((state) => state.setBpm);
  const stepsPerChord = usePlayback((state) => state.stepsPerChord);
  const setStepsPerChord = usePlayback((state) => state.setStepsPerChord);
  const playPractice = usePlayback((state) => state.playPractice);
  const isPlaying = usePlayback((state) => state.isPlaying);
  const pause = usePlayback((state) => state.pause);
  const resume = usePlayback((state) => state.resume);
  const stop = usePlayback((state) => state.stop);
  const loadChord = useBoardStore((state) => state.loadChord);

  const running = practice?.owner === owner;
  const index = running ? practiceIndex : null;
  const now = index !== null ? items[index] : null;
  const next = index !== null ? items[(index + 1) % items.length] : items[0];

  const paused = running && !isPlaying;

  const toggle = async () => {
    if (running) {
      if (paused) {
        await strumEngine.unlock();
        resume();
      } else {
        pause();
      }
      return;
    }
    await strumEngine.unlock();
    // Show the first shape straight away rather than when its first strum sounds.
    loadChord(items[0].shape);
    playPractice({ owner, items });
  };

  return (
    <section className="ui-panel mt-4 rounded-lg p-3" aria-label="Practice this song" data-testid="practice-bar">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold tracking-wider text-subtle uppercase">Practice this song</p>
          <p className="mt-0.5 text-xs text-muted" aria-live="polite">
            {items.length === 0
              ? "No playable chords in this sheet."
              : running && now
                ? `${paused ? "Paused at chord" : "Chord"} ${index! + 1} of ${items.length}`
                : `${items.length} chord changes, played in your strumming pattern`}
          </p>
        </div>
        <div className="flex shrink-0 gap-1.5">
          <button
            onClick={toggle}
            disabled={items.length === 0}
            aria-pressed={running && !paused}
            data-testid="practice-toggle"
            className="flex cursor-pointer items-center gap-1.5 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-on-accent transition hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-40"
          >
            {running && !paused ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
            {!running ? "Play song" : paused ? "Resume" : "Pause"}
          </button>
          {running && (
            <button
              onClick={stop}
              aria-label="Stop and go back to the start"
              title="Stop and go back to the start"
              data-testid="practice-stop"
              className="flex cursor-pointer items-center rounded-lg border border-edge bg-card px-2.5 py-2 text-muted transition hover:border-edge-strong hover:text-ink"
            >
              <Square className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {items.length > 0 && (
        <div className="mt-3 grid grid-cols-2 gap-2" aria-live="off">
          <div className="rounded-md border border-line bg-card px-3 py-2">
            <p className="text-[11px] tracking-wider text-subtle uppercase">Now</p>
            <p className="ui-heading truncate text-3xl leading-tight text-accent" data-testid="practice-now">
              {now?.name ?? "—"}
            </p>
          </div>
          <div className="rounded-md border border-line bg-card px-3 py-2">
            <p className="text-[11px] tracking-wider text-subtle uppercase">{running ? "Next" : "First"}</p>
            <p className="ui-heading truncate text-3xl leading-tight text-ink-soft" data-testid="practice-next">
              {next?.name ?? "—"}
            </p>
          </div>
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex items-center gap-2 text-xs text-muted">
          Each chord
          <div role="radiogroup" aria-label="How long each chord lasts" className="flex gap-1">
            {STEPS_PER_CHORD_OPTIONS.map((option) => (
              <button
                key={option.steps}
                role="radio"
                aria-checked={stepsPerChord === option.steps}
                onClick={() => setStepsPerChord(option.steps)}
                className={`cursor-pointer rounded-md border px-2 py-1 text-xs transition ${
                  stepsPerChord === option.steps
                    ? "border-accent text-accent"
                    : "border-edge text-muted hover:border-edge-strong hover:text-ink"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-muted">
          Tempo
          <input
            type="range"
            min={50}
            max={200}
            value={bpm}
            onChange={(event) => setBpm(Number(event.target.value))}
            className="w-24 accent-accent"
          />
          <span className="w-14 font-mono text-ink-soft">{bpm} BPM</span>
        </label>
      </div>

      {skipped.length > 0 && (
        <p className="mt-2 text-xs text-subtle">Skipped (no shape in the first five frets): {skipped.join(", ")}</p>
      )}
    </section>
  );
}

function SheetLineView({
  line,
  activeChord,
  onChord,
  playingMark = null,
}: {
  line: SheetLine;
  activeChord: string | null;
  onChord: (name: string) => void;
  /** Index of the chord on this line that practice mode is playing now. */
  playingMark?: number | null;
}) {
  const ref = useRef<HTMLDivElement>(null);

  // Keep the playing line in view inside the sheet, without scrolling the page.
  useEffect(() => {
    const element = ref.current;
    const container = element?.closest<HTMLElement>("[data-sheet-scroll]");
    if (playingMark === null || !element || !container) return;
    const box = container.getBoundingClientRect();
    const rect = element.getBoundingClientRect();
    if (rect.top < box.top + 40 || rect.bottom > box.bottom - 40) {
      container.scrollTo({
        top: container.scrollTop + rect.top - box.top - box.height / 3,
        behavior: "smooth",
      });
    }
  }, [playingMark]);

  if (line.kind === "blank") return <div className="h-4" />;

  if (line.kind === "section") {
    return <div className="mt-1 font-sans text-xs font-semibold tracking-wider text-subtle uppercase">{line.label}</div>;
  }

  if (line.kind === "text") {
    return <div className="whitespace-pre text-ink">{line.text}</div>;
  }

  // Chord line: keep every character in its column so chords sit over the right syllable.
  const parts: ReactNode[] = [];
  let cursor = 0;
  line.chords.forEach((mark, i) => {
    if (mark.col > cursor) parts.push(line.text.slice(cursor, mark.col));
    parts.push(
      <ChordChip
        key={i}
        name={mark.name}
        active={mark.name === activeChord}
        playing={i === playingMark}
        onChord={onChord}
      />
    );
    cursor = mark.col + mark.name.length;
  });
  parts.push(line.text.slice(cursor));

  return (
    <div ref={ref} className="whitespace-pre text-subtle">
      {parts}
    </div>
  );
}

function ChordChip({
  name,
  active,
  playing = false,
  onChord,
  pill = false,
}: {
  name: string;
  active: boolean;
  /** Practice mode is playing this exact chord of the sheet now. */
  playing?: boolean;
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
        className={`${base} font-bold text-accent/50 ${pill ? "border-line" : ""}`}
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
      aria-current={playing ? "step" : undefined}
      className={`cursor-pointer font-bold transition ${base} ${
        playing
          ? "rounded-sm bg-accent text-on-accent shadow-[0_0_0_3px_var(--color-accent)]"
          : active
          ? `text-accent-strong ${pill ? "border-accent bg-accent/15" : "underline"}`
          : `text-accent hover:text-accent-strong ${pill ? "border-edge hover:border-accent" : "hover:underline"}`
      }`}
    >
      {name}
    </button>
  );
}
