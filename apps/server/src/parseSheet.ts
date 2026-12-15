import type { ChordMark, SheetLine } from "./types.ts";

const CHORD_TAG = /\[ch\](.*?)\[\/ch\]/g;
const SECTION = /^\s*\[([^\]]+)\]\s*$/;

/**
 * Parse an Ultimate Guitar "wiki_tab" body into display lines.
 *
 * The format wraps chords in [ch]…[/ch] and chord/lyric pairs in [tab]…[/tab];
 * the tags take no space on screen, so chord columns are measured on the text
 * with the tags removed. Section headings look like "[Verse 1]".
 */
export function parseSheet(content: string): { lines: SheetLine[]; chords: string[] } {
  const lines: SheetLine[] = [];
  const seen = new Set<string>();
  const chords: string[] = [];

  const rawLines = content
    .replace(/\r\n?/g, "\n")
    .replace(/\[\/?tab\]/g, "")
    .split("\n");

  for (const raw of rawLines) {
    const line = raw.replace(/\s+$/, "");

    if (line.trim() === "") {
      // Collapse runs of blank lines.
      if (lines.length > 0 && lines[lines.length - 1].kind !== "blank") {
        lines.push({ kind: "blank" });
      }
      continue;
    }

    const section = line.match(SECTION);
    if (section && !line.includes("[ch]")) {
      lines.push({ kind: "section", label: section[1].trim() });
      continue;
    }

    if (line.includes("[ch]")) {
      const marks: ChordMark[] = [];
      let text = "";
      let last = 0;
      for (const match of line.matchAll(CHORD_TAG)) {
        text += line.slice(last, match.index);
        const name = match[1].trim();
        marks.push({ name, col: text.length });
        text += name;
        last = match.index + match[0].length;
        if (name && !seen.has(name)) {
          seen.add(name);
          chords.push(name);
        }
      }
      text += line.slice(last);
      lines.push({ kind: "chords", text, chords: marks });
      continue;
    }

    lines.push({ kind: "text", text: line });
  }

  while (lines.length > 0 && lines[lines.length - 1].kind === "blank") lines.pop();
  return { lines, chords };
}
