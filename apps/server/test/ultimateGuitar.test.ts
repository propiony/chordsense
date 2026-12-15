import assert from "node:assert/strict";
import { after, test } from "node:test";
import { startFixtureServer } from "./fixtures.ts";

const { server, base } = await startFixtureServer();
process.env.UG_BASE_URL = base;
const ug = await import("../src/ultimateGuitar.ts");

after(() => server.close());

test("search keeps only chord sheets on allowed hosts, most voted first", async () => {
  const results = await ug.searchSongs("amazing grace");
  assert.deepEqual(results.map((r) => r.id), [2, 1]);
  assert.equal(results[0].song, "Amazing Grace");
  assert.equal(results[0].artist, "Traditional");
});

test("song sheet includes metadata, chords and lines", async () => {
  const sheet = await ug.getSongSheet(`${base}/tab/amazing-grace-chords-2`);
  assert.equal(sheet.key, "G");
  assert.equal(sheet.capo, 2);
  assert.equal(sheet.tuning, "E A D G B E");
  assert.equal(sheet.difficulty, "novice");
  assert.deepEqual(sheet.chords, ["G", "C", "G7", "Em", "D", "D7"]);
  assert.ok(sheet.lines.length > 5);
});

test("rejects URLs outside Ultimate Guitar", async () => {
  assert.equal(ug.isAllowedSongUrl("https://tabs.ultimate-guitar.com/tab/x"), true);
  assert.equal(ug.isAllowedSongUrl("http://tabs.ultimate-guitar.com/tab/x"), false);
  assert.equal(ug.isAllowedSongUrl("https://ultimate-guitar.com.evil.com/x"), false);
  assert.equal(ug.isAllowedSongUrl("file:///etc/passwd"), false);
  await assert.rejects(ug.getSongSheet("https://evil.example.com/x"), /Not an Ultimate Guitar/);
});

test("reports a refused request and a page without data", async () => {
  await assert.rejects(ug.getSongSheet(`${base}/blocked`), /HTTP 403/);
  await assert.rejects(ug.getSongSheet(`${base}/missing`), /HTTP 404/);
});
