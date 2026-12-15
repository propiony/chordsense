import { create } from "zustand";
import type { FingerPosition, GuitarString } from "../types/guitar";
import { chordToBoard, type ChordShape } from "../lib/music/chordLibrary";

type Updater<T> = T | ((current: T) => T);

const apply = <T,>(updater: Updater<T>, current: T): T =>
  typeof updater === "function" ? (updater as (value: T) => T)(current) : updater;

interface BoardState {
  positions: FingerPosition[];
  mutedStrings: GuitarString[];
  setPositions: (updater: Updater<FingerPosition[]>) => void;
  setMutedStrings: (updater: Updater<GuitarString[]>) => void;
  /** Place a library chord's fingering on the fretboard. */
  loadChord: (chord: ChordShape) => void;
  clear: () => void;
}

/** Fretboard state, shared so other panels (e.g. a song sheet) can load chords. */
export const useBoardStore = create<BoardState>((set) => ({
  positions: [],
  mutedStrings: [],
  setPositions: (updater) => set((state) => ({ positions: apply(updater, state.positions) })),
  setMutedStrings: (updater) =>
    set((state) => ({ mutedStrings: apply(updater, state.mutedStrings) })),
  loadChord: (chord) => set(chordToBoard(chord)),
  clear: () => set({ positions: [], mutedStrings: [] }),
}));
