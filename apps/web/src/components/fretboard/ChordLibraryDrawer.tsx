import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Check, Plus, Search, X } from "lucide-react";
import { buildChord, parseChordName } from "../../lib/music/chordBuilder";
import { CHORD_LIBRARY, type ChordGroup, type ChordShape } from "../../lib/music/chordLibrary";
import { useBoardStore } from "../../store/boardStore";
import { useCustomChords } from "../../store/customChordStore";
import ChordDiagram from "./ChordDiagram";

type Tab = "All" | ChordGroup;

const TABS: Tab[] = ["All", "Major", "Minor", "7th", "Custom"];

interface Props {
  open: boolean;
  onClose: () => void;
  /** Name of the library chord the fretboard currently matches, if any. */
  activeName?: string;
}

/** Slide-in panel with every preset and custom chord, plus a search that can build any chord. */
export default function ChordLibraryDrawer({ open, onClose, activeName }: Props) {
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<Tab>("All");
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const loadChord = useBoardStore((state) => state.loadChord);
  const customChords = useCustomChords((state) => state.chords);
  const addCustom = useCustomChords((state) => state.add);
  const removeCustom = useCustomChords((state) => state.remove);

  const library = useMemo(() => [...CHORD_LIBRARY, ...customChords], [customChords]);
  const text = query.trim();

  const shown = library.filter(
    (chord) =>
      (tab === "All" || chord.group === tab) &&
      (!text || chord.name.toLowerCase().includes(text.toLowerCase()))
  );

  /** A chord built from the search text when the library doesn't have it. */
  const search = useMemo(() => {
    if (!text) return null;
    const parsed = parseChordName(text);
    if (parsed && library.some((chord) => chord.name === parsed.name)) return null;
    return buildChord(text);
  }, [text, library]);

  const built = search?.ok ? search.chord : null;
  const error = search && !search.ok && shown.length === 0 ? search.error : null;

  // Focus the search when the drawer opens; stop the page behind from scrolling.
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    inputRef.current?.focus();
    return () => {
      document.body.style.overflow = overflow;
      previous?.focus();
    };
  }, [open]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.stopPropagation();
      onClose();
      return;
    }
    // Keep Tab inside the drawer while it is open.
    if (event.key === "Tab" && panelRef.current) {
      const focusable = panelRef.current.querySelectorAll<HTMLElement>(
        "button:not([disabled]), input"
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    }
  };

  const onSearchKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return;
    event.preventDefault();
    const exact = shown.find((chord) => chord.name.toLowerCase() === text.toLowerCase());
    const pick = exact ?? built ?? shown[0];
    if (pick) loadChord(pick);
  };

  const customCount = customChords.length;

  return (
    <div
      className={`fixed inset-0 z-50 ${open ? "" : "pointer-events-none"}`}
      inert={!open}
      onKeyDown={onKeyDown}
    >
      <div
        className={`absolute inset-0 bg-ink/30 transition-opacity duration-200 ${open ? "opacity-100" : "opacity-0"}`}
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="chord-library-title"
        data-testid="chord-library"
        className={`absolute top-0 right-0 bottom-0 flex w-full max-w-[440px] flex-col border-l border-line bg-card shadow-2xl transition-transform duration-200 ease-out ${
          open ? "translate-x-0" : "translate-x-full"
        }`}
      >
        <div className="shrink-0 border-b border-line px-5 pt-5 pb-4">
          <div className="flex items-center justify-between gap-3">
            <h3 id="chord-library-title" className="ui-heading text-2xl text-ink">
              Chord library
            </h3>
            <button
              onClick={onClose}
              aria-label="Close chord library"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg border border-edge text-ink-soft transition hover:border-accent hover:text-accent"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <label htmlFor="chord-lookup" className="mt-3 block text-xs text-muted">
            Search or type any chord
          </label>
          <div className="mt-1.5 flex items-center gap-2 rounded-lg border border-edge bg-panel px-3 focus-within:border-accent">
            <Search className="h-4 w-4 shrink-0 text-subtle" aria-hidden="true" />
            <input
              id="chord-lookup"
              ref={inputRef}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value);
                setTab("All");
              }}
              onKeyDown={onSearchKey}
              placeholder="e.g. Am, G7 or Cadd9"
              autoComplete="off"
              spellCheck={false}
              className="w-full bg-transparent py-2.5 font-mono text-sm text-ink placeholder:font-sans placeholder:text-faint focus:outline-none focus-visible:outline-none"
            />
            {query && (
              <button
                onClick={() => {
                  setQuery("");
                  inputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="cursor-pointer text-subtle hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          <div role="tablist" aria-label="Chord groups" className="mt-3 flex flex-wrap gap-1.5">
            {TABS.map((name) => {
              const selected = tab === name;
              const disabled = name === "Custom" && customCount === 0;
              return (
                <button
                  key={name}
                  role="tab"
                  aria-selected={selected}
                  disabled={disabled}
                  onClick={() => setTab(name)}
                  className={`cursor-pointer rounded-full border px-3 py-1 text-sm transition disabled:cursor-not-allowed disabled:opacity-40 ${
                    selected
                      ? "border-accent bg-accent font-semibold text-on-accent"
                      : "border-edge text-ink-soft hover:border-edge-strong hover:text-ink"
                  }`}
                >
                  {name}
                  {name === "Custom" && customCount > 0 ? ` · ${customCount}` : ""}
                </button>
              );
            })}
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {built && (
            <div className="mb-4 rounded-xl border border-dashed border-accent/60 bg-panel p-3" data-testid="built-chord">
              <p className="mb-2 text-xs text-muted">Not in the library. Here's a shape for it:</p>
              <div className="flex items-center gap-3">
                <div className="w-28 shrink-0">
                  <ChordCard chord={built} active={activeName === built.name} onPick={() => loadChord(built)} />
                </div>
                <button
                  onClick={() => {
                    addCustom(built);
                    loadChord(built);
                  }}
                  className="flex cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-lg border border-edge bg-control px-3 py-2 text-sm text-ink-soft transition hover:border-accent hover:text-accent"
                >
                  <Plus className="h-4 w-4" />
                  Add to my chords
                </button>
              </div>
            </div>
          )}

          {error && (
            <p className="text-sm text-danger" role="alert">
              {error}
            </p>
          )}

          {shown.length > 0 && (
            <div className="grid grid-cols-3 gap-2.5">
              {shown.map((chord) => (
                <div key={chord.name} className="relative">
                  <ChordCard chord={chord} active={activeName === chord.name} onPick={() => loadChord(chord)} />
                  {chord.group === "Custom" && (
                    <button
                      onClick={() => removeCustom(chord.name)}
                      aria-label={`Remove ${chord.name} from your chords`}
                      title="Remove"
                      className="absolute top-1.5 right-1.5 flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-subtle hover:bg-control hover:text-danger"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}

          {!built && !error && shown.length === 0 && (
            <p className="text-sm text-muted">No chords here yet. Search for one to add it.</p>
          )}
        </div>

        <p className="shrink-0 border-t border-line px-5 py-3 text-xs text-muted">
          {activeName ? (
            <span className="flex items-center gap-1.5">
              <Check className="h-3.5 w-3.5 text-success" />
              <span className="font-semibold text-ink">{activeName}</span> is on the fretboard. Close the drawer to strum it.
            </span>
          ) : (
            "Click a chord to put it on the fretboard. The drawer stays open so you can compare shapes."
          )}
        </p>
      </div>
    </div>
  );
}

function ChordCard({ chord, active, onPick }: { chord: ChordShape; active: boolean; onPick: () => void }) {
  return (
    <button
      onClick={onPick}
      aria-pressed={active}
      title={`${chord.name} · ${chord.shape}`}
      data-testid={`chord-${chord.name}`}
      className={`flex w-full min-w-24 cursor-pointer flex-col items-center gap-1 rounded-xl border px-2 pt-2 pb-1.5 transition ${
        active
          ? "border-accent bg-accent/12"
          : "border-line bg-panel hover:border-edge-strong"
      }`}
    >
      <ChordDiagram shape={chord.shape} />
      <span className={`text-sm font-semibold ${active ? "text-accent-strong" : "text-ink"}`}>{chord.name}</span>
    </button>
  );
}
