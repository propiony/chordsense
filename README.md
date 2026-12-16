# chordsense
Interactive guitar fretboard with chord detection, strumming, a strumming-pattern builder, a chord library and a song-chord lookup.

**Live:** https://propiony.github.io/chordsense/

The live site has everything except Ultimate Guitar search, which only runs on your own
computer (see below). There, the song panel's **Paste a sheet** mode takes chords and lyrics
copied from anywhere (chords above the lyrics, ChordPro `[G]inline` chords or `[Chorus]`
headings) and makes every chord clickable. It all runs in the browser.

**The deck and player.** The player at the bottom of the screen is the only Play button. It
strums your pattern over the chords in the deck, one after another, changing the fretboard's
shape with each chord. Add chords to the deck with + in the chord library or **Add held chord**
for any shape you finger, or press **Practise this song** on a sheet to load its chords (the
sheet highlights along, and your own chords are kept for later). Click a chord in the deck to
set its length (half a bar, one bar or two), move it or remove it, or give every chord the same
length with **All chords**. In **Auto** mode each chord plays for its length and then the next
starts; in **Freestyle** mode a chord keeps playing until you pick the next one (click it, press
← / →, or use the skip buttons). With an empty deck the player loops the chord on the fretboard.

**Getting started and help.** First-time visitors see three "Try it" cards above the
fretboard: open the chord library, play a G – Em – C – D progression, or load the chords of *Gulabi Aankhen*
(chords only; its lyrics are copyrighted) as a sheet to practise. Dismiss them with ×. The **?** button in the header (or
the ? key) opens a Help drawer with a quick start, how each part works, practice ideas and the
keyboard shortcuts, plus a link to bring the welcome cards back.

Every push to `main` redeploys it through GitHub Actions
(`.github/workflows/deploy-pages.yml`).

## Run it

```bash
pnpm install
pnpm dev          # web app (http://localhost:5173) + song server (127.0.0.1:8787)
```

`pnpm dev:web` and `pnpm dev:server` start them separately; `pnpm test:server` runs the server tests.

## Song chords (personal use only)

Ultimate Guitar has no public developer API. The song panel works through a small
local server (`apps/server`) that reads Ultimate Guitar's public pages when you search
or open a song. It binds to 127.0.0.1, caches pages for an hour and sends at most one
request every 1.5 s.

Chord sheets and lyrics are copyrighted and licensed to Ultimate Guitar, so keep this
to personal, local use: don't deploy the song server publicly or redistribute sheets.
Ultimate Guitar may block automated requests or change its page layout; the panel then
shows the error instead of results.
