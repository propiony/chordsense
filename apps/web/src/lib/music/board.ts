import type { FingerPosition, GuitarString } from "../../types/guitar";
import type { StrumNote } from "../audio/strumEngine";
import { OPEN_STRING_MIDI } from "./notes";

/** Strings from low E (top of the fretboard) to high e. */
export const STRINGS: GuitarString[] = [6, 5, 4, 3, 2, 1];

/** Finger positions and muted strings: everything the fretboard holds. */
export interface BoardState {
  positions: FingerPosition[];
  mutedStrings: GuitarString[];
}

/**
 * Fret that sounds on each string, low E first. A string sounds at the highest
 * fret pressed on it, open (0) when nothing is pressed, or not at all (null) when muted.
 */
export function soundingFrets({ positions, mutedStrings }: BoardState): (number | null)[] {
  return STRINGS.map((string) => {
    if (mutedStrings.includes(string)) return null;
    return positions
      .filter((position) => position.string === string)
      .reduce((highest, position) => Math.max(highest, position.fret), 0);
  });
}

/** The notes those frets sound, for the strum engine. */
export function fretsToNotes(frets: (number | null)[]): StrumNote[] {
  return frets.flatMap((fret, stringIndex) =>
    fret === null ? [] : [{ stringIndex, midi: OPEN_STRING_MIDI[STRINGS[stringIndex]] + fret }]
  );
}

/** Frets written as a chord shape, low E first, e.g. "x32010". */
export const fretsToShape = (frets: (number | null)[]) =>
  frets.map((fret) => (fret === null ? "x" : String(fret))).join("");
