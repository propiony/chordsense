import { NOTE_NAMES, pitchClass } from "./notes";

export interface ChordTemplate {
  suffix: string;
  name: string;
  intervals: number[];
}

/**
 * Ordered roughly from most to least common — earlier templates win ties.
 * Intervals are semitones above the root.
 */
export const CHORD_TEMPLATES: ChordTemplate[] = [
  { suffix: "", name: "major", intervals: [0, 4, 7] },
  { suffix: "m", name: "minor", intervals: [0, 3, 7] },
  { suffix: "7", name: "dominant 7th", intervals: [0, 4, 7, 10] },
  { suffix: "maj7", name: "major 7th", intervals: [0, 4, 7, 11] },
  { suffix: "m7", name: "minor 7th", intervals: [0, 3, 7, 10] },
  { suffix: "5", name: "power chord", intervals: [0, 7] },
  { suffix: "sus2", name: "suspended 2nd", intervals: [0, 2, 7] },
  { suffix: "sus4", name: "suspended 4th", intervals: [0, 5, 7] },
  { suffix: "7sus4", name: "dominant 7th sus4", intervals: [0, 5, 7, 10] },
  { suffix: "add9", name: "added 9th", intervals: [0, 2, 4, 7] },
  { suffix: "madd9", name: "minor added 9th", intervals: [0, 2, 3, 7] },
  { suffix: "6", name: "major 6th", intervals: [0, 4, 7, 9] },
  { suffix: "m6", name: "minor 6th", intervals: [0, 3, 7, 9] },
  { suffix: "dim", name: "diminished", intervals: [0, 3, 6] },
  { suffix: "aug", name: "augmented", intervals: [0, 4, 8] },
  { suffix: "m7b5", name: "half-diminished", intervals: [0, 3, 6, 10] },
  { suffix: "dim7", name: "diminished 7th", intervals: [0, 3, 6, 9] },
  { suffix: "mMaj7", name: "minor major 7th", intervals: [0, 3, 7, 11] },
  { suffix: "9", name: "dominant 9th", intervals: [0, 2, 4, 7, 10] },
  { suffix: "maj9", name: "major 9th", intervals: [0, 2, 4, 7, 11] },
  { suffix: "m9", name: "minor 9th", intervals: [0, 2, 3, 7, 10] },
  { suffix: "6/9", name: "6/9", intervals: [0, 2, 4, 7, 9] },
  { suffix: "add11", name: "added 11th", intervals: [0, 4, 5, 7] },
  { suffix: "m7add11", name: "minor 7th added 11th", intervals: [0, 3, 5, 7, 10] },
  { suffix: "7#9", name: "dominant 7th sharp 9", intervals: [0, 3, 4, 7, 10] },
];

const INTERVAL_NAMES = [
  "unison", "minor 2nd", "major 2nd", "minor 3rd", "major 3rd",
  "perfect 4th", "tritone", "perfect 5th", "minor 6th", "major 6th",
  "minor 7th", "major 7th",
];

export interface ChordMatch {
  /** Short chord symbol, e.g. "Am7" or "C/E". */
  symbol: string;
  /** Human readable name, e.g. "A minor 7th". */
  fullName: string;
  root: string;
  /** Chord-type suffix without root or bass, e.g. "m7". */
  suffix: string;
  bass: string;
  /** True when the 5th is implied rather than played. */
  omitsFifth: boolean;
}

export interface ChordAnalysis {
  /** Sounding MIDI notes, low to high. */
  midiNotes: number[];
  /** Unique note names in the order they first appear from the bass up. */
  noteNames: string[];
  bass: string | null;
  best: ChordMatch | null;
  alternatives: ChordMatch[];
  /** Description used when nothing matches a chord template. */
  fallback: string | null;
}

const sameSet = (a: Set<number>, b: Set<number>) =>
  a.size === b.size && [...a].every((value) => b.has(value));

/**
 * Identify the chord formed by a set of sounding MIDI notes.
 * Every pitch class is tried as a root; matches where the root is also
 * the bass note rank first, otherwise the result is named as a slash chord.
 */
export function detectChord(midiNotes: number[]): ChordAnalysis {
  const sorted = [...midiNotes].sort((a, b) => a - b);
  const pitchClasses = [...new Set(sorted.map(pitchClass))];
  const noteNames = pitchClasses.map((pc) => NOTE_NAMES[pc]);
  const bassPc = sorted.length > 0 ? pitchClass(sorted[0]) : null;
  const bass = bassPc === null ? null : NOTE_NAMES[bassPc];

  const empty: ChordAnalysis = {
    midiNotes: sorted,
    noteNames,
    bass,
    best: null,
    alternatives: [],
    fallback: null,
  };

  if (bassPc === null) return empty;

  if (pitchClasses.length === 1) {
    return { ...empty, fallback: `${noteNames[0]} (single note)` };
  }

  const noteSet = new Set(pitchClasses);
  const candidates: { match: ChordMatch; score: number }[] = [];

  for (const rootPc of pitchClasses) {
    CHORD_TEMPLATES.forEach((template, templateIndex) => {
      const full = new Set(template.intervals.map((i) => (rootPc + i) % 12));
      let omitsFifth = false;

      if (!sameSet(full, noteSet)) {
        // Allow the perfect 5th to be dropped from 7th chords (e.g. C7 = C E Bb).
        const isSeventh =
          template.intervals.includes(10) || template.intervals.includes(11);
        if (!isSeventh || !template.intervals.includes(7)) return;
        const withoutFifth = new Set(full);
        withoutFifth.delete((rootPc + 7) % 12);
        if (!sameSet(withoutFifth, noteSet)) return;
        omitsFifth = true;
      }

      const root = NOTE_NAMES[rootPc];
      const isRootPosition = rootPc === bassPc;
      const symbol = `${root}${template.suffix}${isRootPosition ? "" : `/${bass}`}`;
      const fullName = `${root} ${template.name}${
        isRootPosition ? "" : ` over ${bass}`
      }${omitsFifth ? " (no 5th)" : ""}`;

      const score =
        (isRootPosition ? 1000 : 0) -
        (omitsFifth ? 200 : 0) -
        templateIndex;

      candidates.push({
        match: { symbol, fullName, root, suffix: template.suffix, bass: bass!, omitsFifth },
        score,
      });
    });
  }

  candidates.sort((a, b) => b.score - a.score);

  if (candidates.length === 0) {
    const fallback =
      pitchClasses.length === 2
        ? `${noteNames[0]}–${noteNames[1]} (${
            INTERVAL_NAMES[(pitchClasses[1] - pitchClasses[0] + 12) % 12]
          })`
        : null;
    return { ...empty, fallback };
  }

  const [best, ...rest] = candidates.map((c) => c.match);
  return { ...empty, best, alternatives: rest.slice(0, 3) };
}
