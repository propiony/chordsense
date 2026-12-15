import assert from "node:assert/strict";
import { test } from "node:test";
import { parseSheet } from "../src/parseSheet.ts";
import { AMAZING_GRACE } from "./fixtures.ts";

test("parses sections, chord lines with columns, lyrics and blanks", () => {
  const { lines, chords } = parseSheet(AMAZING_GRACE);

  assert.deepEqual(chords, ["G", "C", "G7", "Em", "D", "D7"]);
  assert.deepEqual(lines[0], { kind: "section", label: "Intro" });
  assert.deepEqual(lines[1], {
    kind: "chords",
    text: "G  C  G",
    chords: [{ name: "G", col: 0 }, { name: "C", col: 3 }, { name: "G", col: 6 }],
  });

  const verse = lines.find((l) => l.kind === "chords" && l.text.trimStart().startsWith("G") && l.chords.length === 4);
  assert.ok(verse && verse.kind === "chords");
  // Chord columns line up with the lyric below once tags are removed.
  const lyric = lines[lines.indexOf(verse) + 1];
  assert.equal(lyric.kind, "text");
  assert.equal(verse.chords[0].col, 8);
  assert.equal(verse.text.slice(verse.chords[2].col, verse.chords[2].col + 1), "C");

  // Two blank lines collapse into one; trailing text after chords is kept.
  assert.equal(lines.filter((l) => l.kind === "blank").length, 2);
  const outro = lines[lines.length - 1];
  assert.ok(outro.kind === "chords" && outro.text === "G D7 G x2");
});
