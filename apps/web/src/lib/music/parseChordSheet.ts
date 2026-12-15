import type { ChordMark, SheetLine } from "../../types/song";

/**
 * A chord symbol as people write it in chord sheets: root, optional quality and
 * extensions, optional bass note. Deliberately strict so lyric words don't match.
 * Examples: C, F#m7, Bbmaj7, Dsus4, Cadd9, G7(b9), D/F#, A7sus4, E°, Cø7.
 */
const CHORD_TOKEN =
  /^[A-G][#b♯♭]?(?:maj|min|m|M|dim|aug|sus|add|\+|°|ø|-)?(?:\d{1,2})?(?:(?:sus|add|maj|no|b|#|\+|-)\d{1,2})*(?:\([^)\s]*\))?(?:\/[A-G][#b♯♭]?)?$/;

/** Tokens that can sit on a chord line without making it lyrics. */
const CHORD_LINE_EXTRAS = /^(?:\||\|\||\/|-+|x\d+|\(?x\d+\)?|\d+x|N\.?C\.?|\(|\)|%|\.+)$/i;

const UG_CHORD_TAG = /\[ch\](.*?)\[\/ch\]/g;
const INLINE_CHORD = /\[([^\]\s]+)\]/g;
/** "[Verse 1]", "[Chorus]" … on a line of their own; also "Verse 1:" style headings. */
const BRACKET_SECTION = /^\s*\[([^\]]+)\]\s*$/;
const COLON_SECTION =
  /^\s*((?:intro|verse|pre-?chorus|chorus|bridge|outro|interlude|solo|instrumental|refrain|hook|coda|tag|ending)(?:\s*\d+)?)\s*:?\s*$/i;

export const isChordToken = (token: string) => CHORD_TOKEN.test(token);

/** Every token is a chord (or a bar line / repeat mark) and at least one is a chord. */
function isChordLine(line: string): boolean {
  const tokens = line.trim().split(/\s+/);
  let chords = 0;
  for (const token of tokens) {
    if (isChordToken(token)) chords += 1;
    else if (!CHORD_LINE_EXTRAS.test(token)) return false;
  }
  return chords > 0;
}

/** Marks for each chord token on a chords-over-lyrics line, keeping its column. */
function chordMarks(line: string): ChordMark[] {
  const marks: ChordMark[] = [];
  for (const match of line.matchAll(/\S+/g)) {
    if (isChordToken(match[0])) marks.push({ name: match[0], col: match.index });
  }
  return marks;
}

/**
 * ChordPro-style inline chords, "[G]Amazing [C]grace", become a chord line above
 * a lyric line. Returns null if the brackets on the line aren't all chords.
 */
function splitInlineChords(line: string): { chords: SheetLine; lyrics: SheetLine | null } | null {
  const matches = [...line.matchAll(INLINE_CHORD)];
  if (matches.length === 0 || !matches.every((m) => isChordToken(m[1]))) return null;

  let lyrics = "";
  let chordText = "";
  const marks: ChordMark[] = [];
  let last = 0;
  for (const match of matches) {
    lyrics += line.slice(last, match.index);
    // Keep chords from overlapping when two sit on the same syllable.
    const col = Math.max(lyrics.length, chordText.length === 0 ? 0 : chordText.length + 1);
    chordText = chordText.padEnd(col) + match[1];
    marks.push({ name: match[1], col });
    last = match.index + match[0].length;
  }
  lyrics += line.slice(last);

  return {
    chords: { kind: "chords", text: chordText, chords: marks },
    lyrics: lyrics.trim() ? { kind: "text", text: lyrics.replace(/\s+$/, "") } : null,
  };
}

/** Ultimate Guitar's own markup, "[ch]G[/ch]", as found in its page source. */
function parseUgTags(line: string): SheetLine {
  const marks: ChordMark[] = [];
  let text = "";
  let last = 0;
  for (const match of line.matchAll(UG_CHORD_TAG)) {
    text += line.slice(last, match.index);
    const name = match[1].trim();
    marks.push({ name, col: text.length });
    text += name;
    last = match.index + match[0].length;
  }
  text += line.slice(last);
  return { kind: "chords", text, chords: marks };
}

/**
 * Parse a pasted chord sheet into display lines. Understands the three common
 * layouts: chords on their own line above the lyrics (what you get when you copy
 * a sheet from a web page), ChordPro inline chords like "[G]Amazing", and
 * Ultimate Guitar's [ch]…[/ch] markup. Section headings like "[Chorus]" or
 * "Verse 2:" are kept; ChordPro directives like "{title: …}" are dropped.
 */
export function parseChordSheet(content: string): { lines: SheetLine[]; chords: string[] } {
  const lines: SheetLine[] = [];

  const rawLines = content
    .replace(/\r\n?/g, "\n")
    .replace(/\t/g, "    ")
    .replace(/\[\/?tab\]/g, "")
    .split("\n");

  for (const raw of rawLines) {
    const line = raw.replace(/\s+$/, "");

    if (line.trim() === "") {
      // Collapse runs of blank lines.
      if (lines.length > 0 && lines[lines.length - 1].kind !== "blank") lines.push({ kind: "blank" });
      continue;
    }

    // ChordPro directives: {title: …}, {c: Chorus}, {soc} …
    const directive = line.trim().match(/^\{\s*(\w+)\s*(?::\s*(.*?))?\s*\}$/);
    if (directive) {
      const [, name, value] = directive;
      if (/^(c|comment|ci|start_of_\w+|so\w)$/i.test(name) && value) {
        lines.push({ kind: "section", label: value });
      }
      continue;
    }

    if (line.includes("[ch]")) {
      lines.push(parseUgTags(line));
      continue;
    }

    const bracketSection = line.match(BRACKET_SECTION);
    if (bracketSection && !isChordToken(bracketSection[1].trim())) {
      lines.push({ kind: "section", label: bracketSection[1].trim() });
      continue;
    }

    const colonSection = line.match(COLON_SECTION);
    if (colonSection) {
      lines.push({ kind: "section", label: colonSection[1] });
      continue;
    }

    const inline = splitInlineChords(line);
    if (inline) {
      lines.push(inline.chords);
      if (inline.lyrics) lines.push(inline.lyrics);
      continue;
    }

    if (isChordLine(line)) {
      lines.push({ kind: "chords", text: line, chords: chordMarks(line) });
      continue;
    }

    lines.push({ kind: "text", text: line });
  }

  while (lines.length > 0 && lines[lines.length - 1].kind === "blank") lines.pop();

  const chords: string[] = [];
  for (const line of lines) {
    if (line.kind !== "chords") continue;
    for (const mark of line.chords) {
      if (mark.name && !chords.includes(mark.name)) chords.push(mark.name);
    }
  }

  return { lines, chords };
}
