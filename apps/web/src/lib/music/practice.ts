import type { StrumNote } from "../audio/strumEngine";
import type { SheetLine } from "../../types/song";
import { buildChord } from "./chordBuilder";
import { findLibraryChord, shapeToFrets, type ChordShape } from "./chordLibrary";
import { OPEN_STRING_MIDI } from "./notes";
import type { GuitarString } from "../../types/guitar";

/** One chord change in a song, in the order it is played. */
export interface PracticeItem {
  name: string;
  shape: ChordShape;
  /** Where the chord sits in the sheet, so the sheet can highlight it. */
  line: number;
  mark: number;
}

const STRINGS: GuitarString[] = [6, 5, 4, 3, 2, 1];

/** Library or custom fingering if there is one, otherwise a generated shape. */
export function resolveChord(name: string, customChords: ChordShape[]): ChordShape | null {
  const known = findLibraryChord(name, customChords);
  if (known) return known;
  const built = buildChord(name);
  return built.ok ? built.chord : null;
}

/**
 * Every chord of a sheet in reading order: top to bottom, left to right. Chords
 * that have no shape in the first five frets (e.g. "N.C.") are left out and listed.
 */
export function buildPracticeSequence(
  lines: SheetLine[],
  customChords: ChordShape[]
): { items: PracticeItem[]; skipped: string[] } {
  const items: PracticeItem[] = [];
  const skipped: string[] = [];
  const shapes = new Map<string, ChordShape | null>();

  lines.forEach((line, lineIndex) => {
    if (line.kind !== "chords") return;
    line.chords.forEach((mark, markIndex) => {
      if (!shapes.has(mark.name)) shapes.set(mark.name, resolveChord(mark.name, customChords));
      const shape = shapes.get(mark.name);
      if (shape) items.push({ name: mark.name, shape, line: lineIndex, mark: markIndex });
      else if (!skipped.includes(mark.name)) skipped.push(mark.name);
    });
  });

  return { items, skipped };
}

/** The notes a chord shape sounds, for the strum engine. */
export function shapeToNotes(shape: ChordShape): StrumNote[] {
  return shapeToFrets(shape.shape).flatMap((fret, stringIndex) =>
    fret === null ? [] : [{ stringIndex, midi: OPEN_STRING_MIDI[STRINGS[stringIndex]] + fret }]
  );
}
