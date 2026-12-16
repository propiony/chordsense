import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { BoardState } from "../lib/music/board";
import { chordToBoard, type ChordShape } from "../lib/music/chordLibrary";
import { usePlayback } from "./playbackStore";

/** Eighth-note steps a deck chord lasts: half a bar, one bar or two bars. */
export type ChordSteps = 4 | 8 | 16;

export const CHORD_LENGTHS: { steps: ChordSteps; label: string }[] = [
  { steps: 4, label: "½ bar" },
  { steps: 8, label: "1 bar" },
  { steps: 16, label: "2 bars" },
];

export const lengthLabel = (steps: ChordSteps) =>
  CHORD_LENGTHS.find((length) => length.steps === steps)?.label ?? "";

/** One chord in the deck: its name, the fingering to put on the fretboard, and how long it lasts. */
export interface DeckChord {
  id: string;
  name: string;
  /** Frets low E first, e.g. "x32010". */
  shape: string;
  board: BoardState;
  steps: ChordSteps;
  /** For a song's chords: where the chord sits in the sheet, for the highlight. */
  line?: number;
  mark?: number;
}

/** A song loaded into the deck. `key` tells which sheet it came from. */
export interface SongDeck {
  key: string;
  title: string;
  items: DeckChord[];
}

export type DeckSource = "mine" | "song";

let nextId = 0;
export const deckId = () => `${Date.now().toString(36)}-${(nextId++).toString(36)}`;

/** A deck chord from a library or generated chord shape. */
export function deckChordFromShape(
  chord: ChordShape,
  steps: ChordSteps,
  extra: Partial<DeckChord> = {}
): DeckChord {
  return { id: deckId(), name: chord.name, shape: chord.shape, board: chordToBoard(chord), steps, ...extra };
}

interface DeckState {
  /** Chords you added yourself. Kept for the session, even while a song is loaded. */
  mine: DeckChord[];
  song: SongDeck | null;
  /** Which list the player plays. */
  source: DeckSource;
  /** Length for newly added chords: the one you picked last. */
  defaultSteps: ChordSteps;
  add: (chord: Omit<DeckChord, "id" | "steps">) => void;
  setSteps: (id: string, steps: ChordSteps) => void;
  /** Give every chord in the list being played the same length. */
  setAllSteps: (steps: ChordSteps) => void;
  move: (id: string, by: -1 | 1) => void;
  remove: (id: string) => void;
  /** Empty the list being played: your chords, or unload the song. */
  clear: () => void;
  loadSong: (song: SongDeck) => void;
  use: (source: DeckSource) => void;
}

/** The chords the player plays now. */
export const activeChords = (state: Pick<DeckState, "source" | "song" | "mine">) =>
  state.source === "song" && state.song ? state.song.items : state.mine;

/** Changes whenever the player should start the list again from the top. */
export const deckKey = (state: Pick<DeckState, "source" | "song">) =>
  state.source === "song" && state.song ? `song:${state.song.key}` : "mine";

/** Apply a change to whichever list is active. */
const updateActive = (state: DeckState, change: (items: DeckChord[]) => DeckChord[]) =>
  state.source === "song" && state.song
    ? { song: { ...state.song, items: change(state.song.items) } }
    : { mine: change(state.mine) };

/**
 * The deck: the chords the player strums through, in order. It holds either your
 * own chords or a song's, and switching between them keeps both.
 */
export const useDeck = create<DeckState>()(
  persist(
    (set, get) => ({
      mine: [],
      song: null,
      source: "mine",
      defaultSteps: 8,
      add: (chord) => {
        const wasPlayingSong = deckKey(get()) !== "mine";
        set((state) => ({
          mine: [...state.mine, { ...chord, id: deckId(), steps: state.defaultSteps }],
          source: "mine",
        }));
        if (wasPlayingSong) usePlayback.getState().restart();
      },
      setSteps: (id, steps) =>
        set((state) => ({
          ...updateActive(state, (items) => items.map((item) => (item.id === id ? { ...item, steps } : item))),
          defaultSteps: steps,
        })),
      setAllSteps: (steps) =>
        set((state) => ({
          ...updateActive(state, (items) => items.map((item) => ({ ...item, steps }))),
          defaultSteps: steps,
        })),
      move: (id, by) =>
        set((state) =>
          updateActive(state, (items) => {
            const from = items.findIndex((item) => item.id === id);
            const to = from + by;
            if (from < 0 || to < 0 || to >= items.length) return items;
            const next = [...items];
            [next[from], next[to]] = [next[to], next[from]];
            return next;
          })
        ),
      remove: (id) => set((state) => updateActive(state, (items) => items.filter((item) => item.id !== id))),
      clear: () => {
        set((state) => (state.source === "song" ? { song: null, source: "mine" } : { mine: [] }));
        usePlayback.getState().restart();
      },
      loadSong: (song) => {
        set({ song, source: "song" });
        usePlayback.getState().restart();
      },
      use: (source) => {
        if (get().source === source) return;
        set({ source });
        usePlayback.getState().restart();
      },
    }),
    {
      name: "chordsense-deck",
      storage: createJSONStorage(() => sessionStorage),
      // The song comes back with its sheet; only your own chords are kept.
      partialize: (state) => ({ mine: state.mine, defaultSteps: state.defaultSteps }),
    }
  )
);
