import type { ReactNode } from "react";
import { useUi } from "../../store/uiStore";
import Drawer from "../ui/Drawer";

/** How to use ChordSense, and ideas for practising with it. Opened with ? in the header. */
export default function HelpDrawer() {
  const open = useUi((state) => state.helpOpen);
  const setOpen = useUi((state) => state.setHelpOpen);
  const welcomeDismissed = useUi((state) => state.welcomeDismissed);
  const setWelcomeDismissed = useUi((state) => state.setWelcomeDismissed);

  return (
    <Drawer
      open={open}
      onClose={() => setOpen(false)}
      title="Help"
      titleId="help-title"
      testId="help"
      header={<p className="mt-1 text-sm text-muted">What you can do here, and how it helps you practise.</p>}
    >
      <div className="min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5 text-sm leading-6 text-ink-soft">
        <Section title="Quick start">
          <ol className="list-decimal space-y-1 pl-5">
            <li>
              Open the <b>Chord library</b> and pick a chord. It appears on the fretboard.
            </li>
            <li>
              Press <b>+</b> on a few chords to put them in the <b>deck</b>, the strip at the bottom.
            </li>
            <li>
              Press <b>Play</b>. The player strums your pattern through the deck, and the fretboard shows each shape.
            </li>
          </ol>
        </Section>

        <Section title="The fretboard">
          <p>
            Low E is on top and the nut is on the right, as you see your own guitar when you look down at it. Pick a
            finger, then click a fret to place it. Click a string name to pluck that string. <b>O</b> and <b>×</b> beside
            the nut play a string open or mute it. The chord you hold is named underneath.
          </p>
        </Section>

        <Section title="Chord library and the deck">
          <p>
            The library has 20 everyday chords with diagrams. Search it, or type any chord (Cadd9, F#m7, D/F#) and it
            works out a shape in the first five frets.
          </p>
          <p>
            <b>+</b> adds a chord to the deck. <b>Add held chord</b> in the player adds whatever shape is on the
            fretboard, so you can save your own voicings. Click a chord in the deck to change its length, move it or
            remove it.
          </p>
        </Section>

        <Section title="The player">
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <b>Auto</b>: each chord plays for its length (½, 1 or 2 bars), then the next starts. <b>All chords</b>{" "}
              sets one length for the whole deck. <b>Loop</b> starts again at the end.
            </li>
            <li>
              <b>Freestyle</b>: a chord keeps playing until you move on. Click the next chord, press ← / →, or use the
              skip buttons.
            </li>
            <li>
              With an empty deck, Play loops the chord on the fretboard. Edit the rhythm under{" "}
              <b>Strumming pattern</b>; tempo is in the player.
            </li>
          </ul>
        </Section>

        <Section title="Songs">
          <p>
            Paste a song&apos;s chords and lyrics in the song panel (chords on their own line above the words, or inline
            like <code className="font-mono text-ink">[G]Amazing</code>). Click any chord to see it, or press{" "}
            <b>Practise this song</b> to load the whole song into the deck. The sheet highlights the chord being played,
            and your own deck is kept for later.
          </p>
        </Section>

        <Section title="Practice ideas">
          <ul className="space-y-2">
            <Idea title="Chord-change drill">
              Put two chords you find hard to switch between in the deck (C and G, say). Use Freestyle and move on only
              when your fingers are ready.
            </Idea>
            <Idea title="Slow, then faster">
              Start a progression at 60 BPM. When it feels easy, raise the tempo by 5 and play it again.
            </Idea>
            <Idea title="Quick changes">
              Auto with All chords at ½ bar pushes you to change shape fast, a good warm-up.
            </Idea>
            <Idea title="Learn a song in parts">
              Load a song, slow it down, and loop it. Switch to Freestyle to linger on the tricky changes.
            </Idea>
            <Idea title="Just for fun">
              Build a four-chord loop (G, Em, C, D works), try each strumming preset, and play or sing along.
            </Idea>
          </ul>
        </Section>

        <Section title="Keyboard shortcuts">
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <Key k="Space / ↓">Strum down</Key>
            <Key k="↑">Strum up</Key>
            <Key k="M">Mute the strings</Key>
            <Key k="/">Open the chord library</Key>
            <Key k="← / →">Previous or next chord (Freestyle)</Key>
            <Key k="?">Open this help</Key>
            <Key k="Esc">Close a panel</Key>
          </dl>
        </Section>
      </div>

      <div className="shrink-0 border-t border-line px-5 py-3 text-xs text-muted">
        {welcomeDismissed ? (
          <button
            onClick={() => {
              setWelcomeDismissed(false);
              setOpen(false);
              window.scrollTo({ top: 0, behavior: "smooth" });
            }}
            className="cursor-pointer font-medium text-accent-2 hover:underline"
            data-testid="help-show-welcome"
          >
            Show the welcome cards again
          </button>
        ) : (
          "The welcome cards above the fretboard have one-click examples to try."
        )}
      </div>
    </Drawer>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h4 className="text-xs font-semibold tracking-wider text-subtle uppercase">{title}</h4>
      {children}
    </section>
  );
}

function Idea({ title, children }: { title: string; children: ReactNode }) {
  return (
    <li className="rounded-lg border border-line bg-panel px-3 py-2">
      <p className="font-semibold text-ink">{title}</p>
      <p>{children}</p>
    </li>
  );
}

function Key({ k, children }: { k: string; children: ReactNode }) {
  return (
    <>
      <dt>
        <kbd className="rounded bg-control px-1.5 py-0.5 font-mono text-xs text-ink">{k}</kbd>
      </dt>
      <dd>{children}</dd>
    </>
  );
}
