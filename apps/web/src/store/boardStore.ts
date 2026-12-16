import { create } from "zustand";
import type { FingerPosition, GuitarString } from "../types/guitar";
import { chordToBoard, type ChordShape } from "../lib/music/chordLibrary";
import type { BoardState as Board } from "../lib/music/board";

type Updater<T> = T | ((current: T) => T);

const apply = <T,>(updater: Updater<T>, current: T): T =>
  typeof updater === "function" ? (updater as (value: T) => T)(current) : updater;

/** The latest strum, for the string animation: delay in seconds per string index. */
export interface StrumAnimation {
  id: number;
  delays: Map<number, number>;
}

interface BoardState {
  positions: FingerPosition[];
  mutedStrings: GuitarString[];
  setPositions: (updater: Updater<FingerPosition[]>) => void;
  setMutedStrings: (updater: Updater<GuitarString[]>) => void;
  /** Place a library chord's fingering on the fretboard. */
  loadChord: (chord: ChordShape) => void;
  /** Put a saved board (e.g. a deck chord) back on the fretboard. */
  setBoard: (board: Board) => void;
  clear: () => void;
  strum: StrumAnimation;
  /** Show strings vibrating: called when a strum actually sounds. */
  animate: (delays: Map<number, number>) => void;
}

/** Fretboard state, shared so other panels (the song sheet, the player) can load chords. */
export const useBoardStore = create<BoardState>((set) => ({
  positions: [],
  mutedStrings: [],
  setPositions: (updater) => set((state) => ({ positions: apply(updater, state.positions) })),
  setMutedStrings: (updater) =>
    set((state) => ({ mutedStrings: apply(updater, state.mutedStrings) })),
  loadChord: (chord) => set(chordToBoard(chord)),
  setBoard: ({ positions, mutedStrings }) => set({ positions, mutedStrings }),
  clear: () => set({ positions: [], mutedStrings: [] }),
  strum: { id: 0, delays: new Map() },
  animate: (delays) => set((state) => ({ strum: { id: state.strum.id + 1, delays } })),
}));
