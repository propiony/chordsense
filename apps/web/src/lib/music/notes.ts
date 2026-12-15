import type { GuitarString } from "../../types/guitar";

export const NOTE_NAMES = [
  "C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B",
] as const;

/** MIDI note numbers of each open string in standard tuning (E2 A2 D3 G3 B3 E4). */
export const OPEN_STRING_MIDI: Record<GuitarString, number> = {
  6: 40,
  5: 45,
  4: 50,
  3: 55,
  2: 59,
  1: 64,
};

export const pitchClass = (midi: number) => ((midi % 12) + 12) % 12;

export const noteName = (midi: number) => NOTE_NAMES[pitchClass(midi)];

export const midiToFrequency = (midi: number) =>
  440 * Math.pow(2, (midi - 69) / 12);
