import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { ChordShape } from "../lib/music/chordLibrary";

interface CustomChordState {
  chords: ChordShape[];
  add: (chord: ChordShape) => void;
  remove: (name: string) => void;
}

/**
 * Chords the user added this session. Kept in sessionStorage: they survive a
 * page refresh but are cleared when the browser tab is closed.
 */
export const useCustomChords = create<CustomChordState>()(
  persist(
    (set) => ({
      chords: [],
      add: (chord) =>
        set((state) =>
          state.chords.some((c) => c.name === chord.name)
            ? state
            : { chords: [...state.chords, { ...chord, group: "Custom" }] }
        ),
      remove: (name) => set((state) => ({ chords: state.chords.filter((c) => c.name !== name) })),
    }),
    { name: "chordsense-custom-chords", storage: createJSONStorage(() => sessionStorage) }
  )
);
