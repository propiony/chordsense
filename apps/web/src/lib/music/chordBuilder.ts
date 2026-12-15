import type { GuitarString } from "../../types/guitar";
import { CHORD_TEMPLATES, detectChord } from "./chordDetection";
import type { ChordShape } from "./chordLibrary";
import { NOTE_NAMES, OPEN_STRING_MIDI } from "./notes";

const LETTER_PC: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** Alternative spellings → the suffixes chord detection uses. */
const SUFFIX_ALIASES: Record<string, string> = {
  "": "",
  maj: "",
  M: "",
  major: "",
  min: "m",
  "-": "m",
  minor: "m",
  M7: "maj7",
  Maj7: "maj7",
  "Δ7": "maj7",
  "Δ": "maj7",
  "-7": "m7",
  min7: "m7",
  sus: "sus4",
  "7sus": "7sus4",
  "2": "sus2",
  add2: "add9",
  "°": "dim",
  o: "dim",
  "°7": "dim7",
  o7: "dim7",
  "ø": "m7b5",
  "ø7": "m7b5",
  "m7(b5)": "m7b5",
  "+": "aug",
  "m(maj7)": "mMaj7",
  mmaj7: "mMaj7",
  mM7: "mMaj7",
  "m(add9)": "madd9",
  "69": "6/9",
};

const KNOWN_SUFFIXES = new Set(CHORD_TEMPLATES.map((template) => template.suffix));

export interface ParsedChord {
  /** Name as it will be shown, e.g. "Bbmaj7" or "C/E". */
  name: string;
  rootPc: number;
  suffix: string;
  intervals: number[];
  bassPc: number;
}

const notePc = (letter: string, accidental: string) =>
  (LETTER_PC[letter] + (accidental === "#" ? 1 : accidental === "b" ? -1 : 0) + 12) % 12;

/** Read a chord name such as "F#m7", "Bbmaj7", "Csus", "D/F#". Returns null if unrecognised. */
export function parseChordName(input: string): ParsedChord | null {
  const match = input
    .trim()
    .replace(/\s+/g, "")
    .match(/^([A-Ga-g])([#b♯♭]?)(.*?)(?:\/([A-Ga-g])([#b♯♭]?))?$/);
  if (!match) return null;

  const [, letterRaw, accRaw, suffixRaw, bassLetterRaw, bassAccRaw] = match;
  const letter = letterRaw.toUpperCase();
  const accidental = accRaw.replace("♯", "#").replace("♭", "b");
  const suffix = SUFFIX_ALIASES[suffixRaw] ?? suffixRaw;
  if (!KNOWN_SUFFIXES.has(suffix)) return null;

  const template = CHORD_TEMPLATES.find((t) => t.suffix === suffix)!;
  const rootPc = notePc(letter, accidental);

  let bassPc = rootPc;
  let bassName = "";
  if (bassLetterRaw) {
    const bassLetter = bassLetterRaw.toUpperCase();
    const bassAcc = (bassAccRaw ?? "").replace("♯", "#").replace("♭", "b");
    bassPc = notePc(bassLetter, bassAcc);
    bassName = bassPc === rootPc ? "" : `/${bassLetter}${bassAcc}`;
  }

  return {
    name: `${letter}${accidental}${suffix}${bassName}`,
    rootPc,
    suffix,
    intervals: template.intervals,
    bassPc,
  };
}

const STRINGS: GuitarString[] = [6, 5, 4, 3, 2, 1];
const OPEN_MIDI = STRINGS.map((string) => OPEN_STRING_MIDI[string]);
const MAX_FRET = 5;
const MAX_SPAN = 3; // fretted notes within four frets
const FINGER_CODES = ["I", "M", "R", "P"];

interface Voicing {
  frets: (number | null)[];
  barre: { fret: number; from: number; to: number } | null;
  score: number;
}

/** Fingers needed for a set of frets, with an index-finger barre if that is the only way to fit. */
function fingering(frets: (number | null)[]): Voicing["barre"] | "plain" | null {
  const fretted = frets
    .map((fret, index) => ({ fret, index }))
    .filter((note): note is { fret: number; index: number } => note.fret !== null && note.fret > 0);
  if (fretted.length <= 4) return "plain";

  const barreFret = Math.min(...fretted.map((note) => note.fret));
  const atBarre = fretted.filter((note) => note.fret === barreFret).map((note) => note.index);
  const from = Math.min(...atBarre);
  const to = Math.max(...atBarre);
  for (let i = from; i <= to; i++) {
    const fret = frets[i];
    if (fret === null || fret < barreFret) return null; // nothing open or muted under the barre
  }
  const others = fretted.filter((note) => note.fret > barreFret).length;
  return others + 1 <= 4 ? { fret: barreFret, from, to } : null;
}

function* allFretCombos(): Generator<(number | null)[]> {
  const options: (number | null)[] = [null, 0, 1, 2, 3, 4, 5];
  const combo: (number | null)[] = new Array(6).fill(null);
  function* walk(i: number): Generator<(number | null)[]> {
    if (i === 6) {
      yield [...combo];
      return;
    }
    for (const option of options) {
      combo[i] = option;
      yield* walk(i + 1);
    }
  }
  yield* walk(0);
}

/** Find the most natural playable shape for a chord within the first five frets. */
function findVoicing(chord: ParsedChord): Voicing | null {
  const chordTones = new Set(chord.intervals.map((i) => (chord.rootPc + i) % 12));
  const minStrings = chord.suffix === "5" ? 2 : 3;
  let best: Voicing | null = null;

  for (const frets of allFretCombos()) {
    // Sounding strings must be one unbroken group so the chord can be strummed.
    const first = frets.findIndex((fret) => fret !== null);
    if (first === -1) continue;
    let last = 5;
    while (frets[last] === null) last--;
    if (frets.slice(first, last + 1).some((fret) => fret === null)) continue;
    const sounding = last - first + 1;
    if (sounding < minStrings) continue;

    const midis = frets.flatMap((fret, i) => (fret === null ? [] : [OPEN_MIDI[i] + fret]));
    if (midis.some((midi) => !chordTones.has(midi % 12))) continue;
    if (midis[0] % 12 !== chord.bassPc) continue;

    const frettedFrets = frets.filter((fret): fret is number => fret !== null && fret > 0);
    const span = frettedFrets.length ? Math.max(...frettedFrets) - Math.min(...frettedFrets) : 0;
    if (span > MAX_SPAN) continue;

    const hand = fingering(frets);
    if (hand === null) continue;

    // The chord detector must give the same name, which rules out missing or extra notes.
    const match = detectChord(midis).best;
    if (!match || match.suffix !== chord.suffix) continue;
    if (NOTE_NAMES.indexOf(match.root as (typeof NOTE_NAMES)[number]) !== chord.rootPc) continue;

    const opens = frets.filter((fret) => fret === 0).length;
    const highest = frettedFrets.length ? Math.max(...frettedFrets) : 0;
    // Lower is better: favour full, open-position shapes; avoid high frets, wide stretches and barres.
    const score =
      -2 * sounding -
      1 * opens +
      1.5 * highest +
      2 * Math.max(0, highest - 3) +
      1 * span +
      (hand === "plain" ? 0 : 3) +
      (match.omitsFifth ? 2 : 0);

    if (!best || score < best.score) {
      best = { frets, barre: hand === "plain" ? null : hand, score };
    }
  }
  return best;
}

/**
 * Pick a finger for each fretted note the way players do: one finger per fret
 * from the hand's position (index on fret 1 in open position), a higher fret
 * never takes a lower-numbered finger, and a barre is always the index finger.
 */
function assignFingers(voicing: Voicing): string[] {
  const fingers = new Array<string>(6).fill("-");
  let notes = voicing.frets
    .map((fret, index) => ({ fret, index }))
    .filter((note): note is { fret: number; index: number } => note.fret !== null && note.fret > 0);

  let available = [0, 1, 2, 3]; // I M R P
  let position = Math.min(...notes.map((note) => note.fret));
  if (voicing.barre) {
    const { fret } = voicing.barre;
    notes.filter((note) => note.fret === fret).forEach((note) => (fingers[note.index] = "I"));
    notes = notes.filter((note) => note.fret !== fret);
    available = [1, 2, 3];
    position = fret;
  } else if (voicing.frets.includes(0)) {
    position = 1; // open position: finger number follows the fret number
  }

  let best: { order: number[]; cost: number; sum: number } | null = null;
  const choose = (picked: number[]) => {
    if (picked.length === notes.length) {
      for (let a = 0; a < notes.length; a++) {
        for (let b = 0; b < notes.length; b++) {
          if (notes[a].fret < notes[b].fret && picked[a] > picked[b]) return;
          // Same fret: lower string gets the lower finger.
          if (notes[a].fret === notes[b].fret && notes[a].index < notes[b].index && picked[a] > picked[b]) return;
        }
      }
      const cost = notes.reduce((total, note, i) => total + Math.abs(picked[i] - (note.fret - position)), 0);
      const sum = picked.reduce((total, finger) => total + finger, 0);
      // On ties prefer lower fingers, or higher ones under a barre (leaves room for the reach).
      const better =
        !best || cost < best.cost || (cost === best.cost && (voicing.barre ? sum > best.sum : sum < best.sum));
      if (better) best = { order: [...picked], cost, sum };
      return;
    }
    for (const finger of available) {
      if (!picked.includes(finger)) choose([...picked, finger]);
    }
  };
  choose([]);

  const order = (best as { order: number[] } | null)?.order ?? notes.map((_, i) => available[i]);
  notes.forEach((note, i) => (fingers[note.index] = FINGER_CODES[order[i]]));
  return fingers;
}

/** Turn a voicing into a library entry. */
function toChordShape(name: string, voicing: Voicing): ChordShape {
  const fingers = assignFingers(voicing);

  return {
    name,
    group: "Custom",
    shape: voicing.frets.map((fret) => (fret === null ? "x" : String(fret))).join(""),
    fingers: fingers.join(""),
    barre: voicing.barre
      ? { fret: voicing.barre.fret, fromString: STRINGS[voicing.barre.from], toString: STRINGS[voicing.barre.to] }
      : undefined,
  };
}

export type BuildResult =
  | { ok: true; chord: ChordShape }
  | { ok: false; error: string };

const buildCache = new Map<string, BuildResult>();

/** Build a fretboard shape for any chord name the app understands (results are cached). */
export function buildChord(input: string): BuildResult {
  const key = input.trim();
  const cached = buildCache.get(key);
  if (cached) return cached;
  const result = buildChordUncached(key);
  buildCache.set(key, result);
  return result;
}

function buildChordUncached(input: string): BuildResult {
  const parsed = parseChordName(input);
  if (!parsed) {
    return { ok: false, error: `“${input.trim()}” isn't a chord name I recognise. Try e.g. Cadd9, F#m7 or D/F#.` };
  }
  const voicing = findVoicing(parsed);
  if (!voicing) {
    return { ok: false, error: `No playable ${parsed.name} shape fits in the first ${MAX_FRET} frets.` };
  }
  return { ok: true, chord: toChordShape(parsed.name, voicing) };
}
