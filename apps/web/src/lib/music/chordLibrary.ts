import type { Finger, FingerPosition, GuitarString } from "../../types/guitar";

export type ChordGroup = "Major" | "Minor" | "7th" | "Custom";

export interface ChordShape {
  /** Chord symbol, also the expected result of chord detection. */
  name: string;
  group: ChordGroup;
  /** Frets from low E to high e: digit = fret, "x" = muted, "0" = open. */
  shape: string;
  /**
   * Finger on each string's fretted note, low E to high e:
   * I = index, M = middle, R = ring, P = pinky, "-" = open or muted.
   */
  fingers: string;
  /** Index finger laid flat across several strings. */
  barre?: { fret: number; fromString: GuitarString; toString: GuitarString };
}

/** Standard open-position (and first/second-fret barre) fingerings. */
export const CHORD_LIBRARY: ChordShape[] = [
  // Major
  { name: "C", group: "Major", shape: "x32010", fingers: "-RM-I-" },
  { name: "D", group: "Major", shape: "xx0232", fingers: "---IRM" },
  { name: "E", group: "Major", shape: "022100", fingers: "-MRI--" },
  { name: "F", group: "Major", shape: "133211", fingers: "IRPMII", barre: { fret: 1, fromString: 6, toString: 1 } },
  { name: "G", group: "Major", shape: "320003", fingers: "MI---R" },
  { name: "A", group: "Major", shape: "x02220", fingers: "--IMR-" },

  // Minor
  { name: "Am", group: "Minor", shape: "x02210", fingers: "--MRI-" },
  { name: "Bm", group: "Minor", shape: "x24432", fingers: "-IRPMI", barre: { fret: 2, fromString: 5, toString: 1 } },
  { name: "Dm", group: "Minor", shape: "xx0231", fingers: "---MRI" },
  { name: "Em", group: "Minor", shape: "022000", fingers: "-MR---" },

  // Sevenths
  { name: "A7", group: "7th", shape: "x02020", fingers: "--M-R-" },
  { name: "B7", group: "7th", shape: "x21202", fingers: "-MIR-P" },
  { name: "C7", group: "7th", shape: "x32310", fingers: "-RMPI-" },
  { name: "D7", group: "7th", shape: "xx0212", fingers: "---MIR" },
  { name: "E7", group: "7th", shape: "020100", fingers: "-M-I--" },
  { name: "G7", group: "7th", shape: "320001", fingers: "RM---I" },
  { name: "Am7", group: "7th", shape: "x02010", fingers: "--M-I-" },
  { name: "Dm7", group: "7th", shape: "xx0211", fingers: "---MII", barre: { fret: 1, fromString: 2, toString: 1 } },
  { name: "Em7", group: "7th", shape: "022030", fingers: "-MR-P-" },
  { name: "Cmaj7", group: "7th", shape: "x32000", fingers: "-RM---" },
];

const FINGER_CODES: Record<string, Finger> = {
  I: "index",
  M: "middle",
  R: "ring",
  P: "pinky",
};

/** Strings in the order the shape strings are written: low E (6) → high e (1). */
const SHAPE_STRINGS: GuitarString[] = [6, 5, 4, 3, 2, 1];

/** Turn a library chord into fretboard finger positions and muted strings. */
export function chordToBoard(chord: ChordShape): {
  positions: FingerPosition[];
  mutedStrings: GuitarString[];
} {
  const positions: FingerPosition[] = [];
  const mutedStrings: GuitarString[] = [];

  SHAPE_STRINGS.forEach((string, index) => {
    const fretChar = chord.shape[index];
    if (fretChar === "x") {
      mutedStrings.push(string);
      return;
    }
    const fret = Number(fretChar);
    if (fret === 0) return;
    positions.push({ string, fret, finger: FINGER_CODES[chord.fingers[index]] });
  });

  // The barre finger also presses strings that a higher finger covers.
  if (chord.barre) {
    const { fret, fromString, toString } = chord.barre;
    for (let string = fromString; string >= toString; string--) {
      const covered = positions.some((p) => p.string === string && p.fret === fret);
      if (!covered) {
        positions.push({ string: string as GuitarString, fret, finger: "index" });
      }
    }
  }

  return { positions, mutedStrings };
}

/** Sounding fret per string (low E → high e, null = muted), as the fretboard computes it. */
export const shapeToFrets = (shape: string): (number | null)[] =>
  shape.split("").map((c) => (c === "x" ? null : Number(c)));

/** Library chord for a chord name from a song sheet, accepting common spellings ("Amin", "CM7"). */
export function findLibraryChord(
  name: string,
  extra: ChordShape[] = []
): ChordShape | undefined {
  const normalized = name
    .trim()
    .replace(/min(?!or)/, "m")
    .replace(/M7$/, "maj7")
    .replace(/^([A-G][#b]?)maj$/, "$1");
  return [...CHORD_LIBRARY, ...extra].find((chord) => chord.name === normalized);
}
