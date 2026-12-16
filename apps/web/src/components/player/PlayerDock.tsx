import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Pause, Play, Plus, Repeat, SkipBack, SkipForward, Square, Trash2, X } from "lucide-react";
import { strumEngine } from "../../lib/audio/strumEngine";
import { fretsToNotes, fretsToShape, soundingFrets } from "../../lib/music/board";
import { detectChord } from "../../lib/music/chordDetection";
import { presetName } from "../../lib/music/pattern";
import { useBoardStore } from "../../store/boardStore";
import { activeChords, CHORD_LENGTHS, lengthLabel, useDeck, type ChordSteps } from "../../store/deckStore";
import { usePlayback, type PlayMode } from "../../store/playbackStore";
import { usePlayerEngine } from "./usePlayerEngine";

/**
 * The player, fixed to the bottom of the screen: the only Play button in the app.
 * It strums the pattern over the deck's chords, or over the chord on the fretboard
 * when the deck is empty.
 */
export default function PlayerDock() {
  usePlayerEngine();

  const isPlaying = usePlayback((state) => state.isPlaying);
  const paused = usePlayback((state) => state.paused);
  const current = usePlayback((state) => state.current);
  const bpm = usePlayback((state) => state.bpm);
  const setBpm = usePlayback((state) => state.setBpm);
  const loop = usePlayback((state) => state.loop);
  const setLoop = usePlayback((state) => state.setLoop);
  const pattern = usePlayback((state) => state.pattern);
  const mode = usePlayback((state) => state.mode);
  const setMode = usePlayback((state) => state.setMode);
  const { play, pause, stop } = usePlayback.getState();
  const free = mode === "free";

  const mine = useDeck((state) => state.mine);
  const song = useDeck((state) => state.song);
  const source = useDeck((state) => state.source);
  const items = useDeck(activeChords);
  const { add, use, clear, setAllSteps } = useDeck.getState();

  const positions = useBoardStore((state) => state.positions);
  const mutedStrings = useBoardStore((state) => state.mutedStrings);
  const setBoard = useBoardStore((state) => state.setBoard);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = items.find((item) => item.id === selectedId) ?? null;

  // The chord held on the fretboard, ready to add to the deck.
  const held = useMemo(() => {
    const frets = soundingFrets({ positions, mutedStrings });
    const notes = fretsToNotes(frets);
    if (notes.length === 0) return null;
    const shape = fretsToShape(frets);
    const name = detectChord(notes.map((note) => note.midi)).best?.symbol ?? shape;
    return { name, shape, notes };
  }, [positions, mutedStrings]);

  const isSong = source === "song" && song !== null;
  const playingIndex = current?.index ?? null;
  const active = isPlaying || paused;

  const toggle = async () => {
    if (isPlaying) {
      pause();
      return;
    }
    await strumEngine.unlock();
    // Show the first chord straight away rather than when its first strum sounds.
    if (!paused && items.length > 0) setBoard(items[0].board);
    play();
  };

  const addHeld = () => {
    if (!held) return;
    add({ name: held.name, shape: held.shape, board: { positions, mutedStrings } });
  };

  /** Freestyle: change to another chord now (or, while paused, when Play resumes). */
  const goTo = (index: number) => {
    const target = ((index % items.length) + items.length) % items.length;
    const playback = usePlayback.getState();
    if (playback.isPlaying) {
      playback.requestJump(target);
      return;
    }
    playback.savePosition({ step: playback.position?.step ?? 0, index: target, stepsIntoChord: 0 });
    playback.setCurrent({ step: playback.current?.step ?? 0, index: target });
    setBoard(items[target].board);
  };

  const pick = (id: string, index: number) => {
    // Freestyle, once started: clicking a chord moves to it.
    if (free && active) {
      setSelectedId(null);
      goTo(index);
      return;
    }
    setSelectedId((currentId) => (currentId === id ? null : id));
    const item = items.find((entry) => entry.id === id);
    // While playing, the player decides what is on the fretboard.
    if (item && !isPlaying) setBoard(item.board);
  };

  // Freestyle: ← and → move to the previous and next chord.
  useEffect(() => {
    if (!free || !active || items.length === 0) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return;
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      const from = usePlayback.getState().jump ?? usePlayback.getState().current?.index ?? 0;
      goTo(from + (event.key === "ArrowRight" ? 1 : -1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Every chord the same length? Then that length shows as chosen for "All chords".
  const sharedSteps: ChordSteps | null =
    items.length > 0 && items.every((item) => item.steps === items[0].steps) ? items[0].steps : null;

  // Keep the chord being played in view in the strip, without scrolling the page.
  const stripRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const strip = stripRef.current;
    const chip = strip?.querySelector<HTMLElement>(`[data-index="${playingIndex}"]`);
    if (!strip || !chip) return;
    const left = chip.offsetLeft - strip.offsetLeft;
    if (left < strip.scrollLeft || left + chip.offsetWidth > strip.scrollLeft + strip.clientWidth) {
      strip.scrollTo({ left: left - strip.clientWidth / 3, behavior: "smooth" });
    }
  }, [playingIndex]);

  const status = (() => {
    if (items.length === 0) {
      return held ? `Loops the ${held.name} on the fretboard` : "Place a chord on the fretboard, or add chords";
    }
    const position = playingIndex !== null && active ? playingIndex + 1 : null;
    const suffix = free ? " · freestyle" : loop ? " · looping" : "";
    if (position === null) return `${items.length} chord${items.length === 1 ? "" : "s"}${suffix}`;
    return `${paused ? "Paused at chord" : "Chord"} ${position} of ${items.length}${suffix}`;
  })();

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-40 border-t border-edge bg-card shadow-[0_-14px_30px_-18px_rgb(0_0_0/0.35)]"
      role="region"
      aria-label="Player"
      data-testid="player-dock"
    >
      <div className="relative mx-auto flex max-w-[1600px] flex-wrap items-center gap-x-5 gap-y-2.5 px-4 py-3 sm:px-6">
      {selected && (
        <ChordEditor
          key={selected.id}
          id={selected.id}
          name={selected.name}
          steps={selected.steps}
          first={items[0]?.id === selected.id}
          last={items[items.length - 1]?.id === selected.id}
          onClose={() => setSelectedId(null)}
        />
      )}

        {/* Transport */}
        <div className="flex shrink-0 items-center gap-2">
          {free && items.length > 0 && (
            <button
              onClick={() => goTo((usePlayback.getState().jump ?? playingIndex ?? 0) - 1)}
              disabled={!active}
              aria-label="Previous chord"
              title="Previous chord (←)"
              data-testid="player-prev"
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-edge bg-control text-ink-soft transition hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
            >
              <SkipBack className="h-4 w-4" fill="currentColor" />
            </button>
          )}
          <button
            onClick={toggle}
            disabled={items.length === 0 && !held && !isPlaying}
            aria-label={isPlaying ? "Pause" : paused ? "Resume" : "Play"}
            data-testid="player-toggle"
            className="flex h-13 w-13 cursor-pointer items-center justify-center rounded-full bg-accent text-on-accent transition hover:bg-accent-hover active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            {isPlaying ? <Pause className="h-6 w-6" fill="currentColor" /> : <Play className="ml-0.5 h-6 w-6" fill="currentColor" />}
          </button>
          {free && items.length > 0 && (
            <button
              onClick={() => goTo((usePlayback.getState().jump ?? playingIndex ?? 0) + 1)}
              disabled={!active}
              aria-label="Next chord"
              title="Next chord (→)"
              data-testid="player-next"
              className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-edge bg-control text-ink-soft transition hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
            >
              <SkipForward className="h-4 w-4" fill="currentColor" />
            </button>
          )}
          <button
            onClick={stop}
            disabled={!active}
            aria-label="Stop and go back to the start"
            title="Stop and go back to the start"
            data-testid="player-stop"
            className="flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-edge bg-control text-ink-soft transition hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Square className="h-4 w-4" fill="currentColor" />
          </button>
        </div>

        {/* What is playing */}
        <div className="min-w-0 flex-1 sm:w-44 sm:flex-none">
          <p className="text-xs text-muted">{isSong ? "Deck · song" : items.length > 0 ? "Deck · my chords" : "Deck is empty"}</p>
          <p className="truncate font-semibold text-ink" title={isSong ? song.title : undefined}>
            {isSong ? song.title : items.length > 0 ? "My chords" : "Fretboard chord"}
          </p>
          <p className="truncate text-xs text-muted" aria-live="polite" data-testid="player-status">
            {status}
          </p>
          {song && (
            <button
              onClick={() => use(isSong ? "mine" : "song")}
              className="cursor-pointer truncate text-xs font-medium text-accent-2 hover:underline"
              data-testid="player-switch"
            >
              {isSong ? `Back to my chords (${mine.length})` : `Back to ${song.title}`}
            </button>
          )}
        </div>

        {/* The deck */}
        <div className="order-last flex min-w-0 basis-full flex-col gap-1.5 lg:order-none lg:basis-0 lg:flex-1">
          {items.length > 0 && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
              <div role="radiogroup" aria-label="How the deck moves on" className="flex rounded-full border border-edge p-0.5">
                {(
                  [
                    ["auto", "Auto", "Each chord plays for its length, then the next one starts"],
                    ["free", "Freestyle", "A chord keeps playing until you pick the next one"],
                  ] as [PlayMode, string, string][]
                ).map(([value, label, hint]) => (
                  <button
                    key={value}
                    role="radio"
                    aria-checked={mode === value}
                    title={hint}
                    onClick={() => setMode(value)}
                    data-testid={`mode-${value}`}
                    className={`cursor-pointer rounded-full px-2.5 py-0.5 font-medium transition ${
                      mode === value ? "bg-accent text-on-accent" : "text-ink-soft hover:text-ink"
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {free ? (
                <span>
                  {active
                    ? "Click a chord, or use ← → or the skip buttons, to move on."
                    : "Press Play: the first chord keeps going until you pick the next."}
                </span>
              ) : (
                <div className="flex items-center gap-1.5">
                  <span>All chords</span>
                  <div role="radiogroup" aria-label="Length of every chord" className="flex gap-1">
                    {CHORD_LENGTHS.map((length) => (
                      <button
                        key={length.steps}
                        role="radio"
                        aria-checked={sharedSteps === length.steps}
                        onClick={() => setAllSteps(length.steps)}
                        data-testid={`all-${length.steps}`}
                        className={`cursor-pointer rounded-full border px-2 py-0.5 transition ${
                          sharedSteps === length.steps
                            ? "border-accent bg-accent/12 font-semibold text-accent-strong"
                            : "border-edge text-ink-soft hover:border-edge-strong"
                        }`}
                      >
                        {length.label}
                      </button>
                    ))}
                  </div>
                  {sharedSteps === null && <span className="text-subtle">mixed</span>}
                </div>
              )}
            </div>
          )}
          <div className="flex min-w-0 items-stretch gap-2">
          {items.length === 0 ? (
            <p className="flex flex-1 items-center rounded-lg border border-dashed border-edge px-3 py-2 text-xs leading-5 text-muted">
              <span className="sm:hidden">Add chords with + in the chord library.</span>
              <span className="hidden sm:inline">
                Your deck is empty. Add chords with + in the chord library, add the chord you&apos;re holding, or practise a song from the song panel.
              </span>
            </p>
          ) : (
            <ol
              ref={stripRef}
              className="flex min-w-0 flex-1 gap-2 overflow-x-auto pb-1"
              aria-label={`Deck, ${items.length} chords`}
              data-testid="deck"
            >
              {items.map((item, index) => {
                const now = active && index === playingIndex;
                const editing = item.id === selectedId;
                return (
                  <li key={item.id} className="shrink-0">
                    <button
                      onClick={() => pick(item.id, index)}
                      data-index={index}
                      data-testid={`deck-chord-${index}`}
                      aria-current={now ? "step" : undefined}
                      aria-expanded={editing}
                      title={
                        free && active
                          ? `${item.name} · ${item.shape}. Click to play it next.`
                          : `${item.name} · ${item.shape} · ${lengthLabel(item.steps)}. Click to edit.`
                      }
                      className={`flex h-14 w-18 cursor-pointer flex-col items-center justify-center rounded-lg border transition ${
                        now
                          ? "border-accent bg-accent text-on-accent"
                          : editing
                            ? "border-accent bg-accent/12 text-ink"
                            : "border-line bg-panel text-ink hover:border-edge-strong"
                      }`}
                    >
                      <span className="max-w-16 truncate font-mono text-[15px] font-semibold">{item.name}</span>
                      <span className={`text-[11px] ${now ? "text-on-accent/85" : "text-muted"}`}>
                        {free ? "hold" : lengthLabel(item.steps)}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ol>
          )}

          <div className="flex shrink-0 flex-col gap-1">
            <button
              onClick={addHeld}
              disabled={!held}
              title={held ? `Add ${held.name} (${held.shape}) to the deck` : "Place a chord on the fretboard first"}
              data-testid="add-held"
              className="flex h-full min-h-10 w-24 cursor-pointer items-center justify-center gap-1 rounded-lg border border-dashed border-edge-strong px-2 text-xs leading-4 text-ink-soft transition hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{held ? `Add ${held.name}` : "Add held chord"}</span>
            </button>
            {items.length > 0 && (
              <button
                onClick={() => {
                  setSelectedId(null);
                  clear();
                }}
                className="flex cursor-pointer items-center justify-center gap-1 text-[11px] text-muted hover:text-danger"
                data-testid="deck-clear"
              >
                <Trash2 className="h-3 w-3" /> {isSong ? "Unload song" : "Clear"}
              </button>
            )}
          </div>
          </div>
        </div>

        {/* Settings */}
        <div className="flex w-full items-center gap-3 sm:ml-auto sm:w-56 sm:flex-col sm:items-stretch sm:gap-1.5 lg:ml-0 lg:w-60">
          <label className="flex min-w-0 flex-1 items-center gap-2 text-xs text-muted">
            <span className="w-12">Tempo</span>
            <input
              type="range"
              min={50}
              max={200}
              value={bpm}
              onChange={(event) => setBpm(Number(event.target.value))}
              className="min-w-0 flex-1 accent-accent"
              data-testid="player-tempo"
            />
            <span className="w-14 text-right font-mono text-ink-soft">{bpm} BPM</span>
          </label>
          <div className="flex items-center gap-2 text-xs text-muted">
            <span className="hidden w-12 sm:inline">Pattern</span>
            <a href="#strumming-pattern" className="hidden flex-1 truncate font-semibold text-ink hover:text-accent sm:block">
              {presetName(pattern) ?? "Your own"}
            </a>
            <button
              onClick={() => setLoop(!loop)}
              disabled={free}
              aria-pressed={loop}
              title={loop ? "Looping: starts again after the last chord" : "Stops after the last chord"}
              className={`flex cursor-pointer items-center gap-1 rounded-full border px-2 py-0.5 font-medium transition ${
                loop ? "border-accent-2 bg-accent-2/12 text-accent-2" : "border-edge text-muted hover:text-ink"
              } disabled:cursor-not-allowed disabled:opacity-40`}
            >
              <Repeat className="h-3 w-3" /> Loop {loop ? "on" : "off"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/** Change a deck chord: how long it lasts, where it sits, or take it out. */
function ChordEditor({
  id,
  name,
  steps,
  first,
  last,
  onClose,
}: {
  id: string;
  name: string;
  steps: number;
  first: boolean;
  last: boolean;
  onClose: () => void;
}) {
  const { setSteps, move, remove } = useDeck.getState();

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const control =
    "flex cursor-pointer items-center gap-1 rounded-md border border-edge px-2.5 py-1.5 text-xs text-ink-soft transition hover:border-accent hover:text-accent disabled:cursor-not-allowed disabled:opacity-40";

  return (
    <div
      className="absolute bottom-full left-2 z-10 mb-3 flex max-w-[calc(100vw-1rem)] flex-wrap sm:left-6 lg:left-[19rem] items-center gap-2 rounded-xl border border-edge bg-card px-3 py-2 shadow-xl"
      role="group"
      aria-label={`Edit ${name}`}
      data-testid="deck-editor"
    >
      <span className="font-mono text-sm font-semibold text-ink">{name}</span>
      <div role="radiogroup" aria-label="How long it lasts" className="flex gap-1">
        {CHORD_LENGTHS.map((length) => (
          <button
            key={length.steps}
            role="radio"
            aria-checked={steps === length.steps}
            onClick={() => setSteps(id, length.steps)}
            className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs transition ${
              steps === length.steps
                ? "border-accent bg-accent font-semibold text-on-accent"
                : "border-edge text-ink-soft hover:border-edge-strong"
            }`}
          >
            {length.label}
          </button>
        ))}
      </div>
      <button onClick={() => move(id, -1)} disabled={first} className={control} aria-label={`Move ${name} earlier`}>
        <ArrowLeft className="h-3.5 w-3.5" /> Move
      </button>
      <button onClick={() => move(id, 1)} disabled={last} className={control} aria-label={`Move ${name} later`}>
        Move <ArrowRight className="h-3.5 w-3.5" />
      </button>
      <button
        onClick={() => {
          remove(id);
          onClose();
        }}
        className={`${control} hover:border-danger hover:text-danger`}
      >
        <Trash2 className="h-3.5 w-3.5" /> Remove
      </button>
      <button onClick={onClose} aria-label="Close" className="cursor-pointer rounded-md p-1 text-muted hover:text-ink">
        <X className="h-4 w-4" />
      </button>
    </div>
  );
}
