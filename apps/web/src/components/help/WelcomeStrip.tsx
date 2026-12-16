import type { ReactNode } from "react";
import { BookOpen, ListMusic, Music4, X } from "lucide-react";
import { strumEngine } from "../../lib/audio/strumEngine";
import { chordToBoard, findLibraryChord } from "../../lib/music/chordLibrary";
import { useBoardStore } from "../../store/boardStore";
import { useDeck } from "../../store/deckStore";
import { usePlayback } from "../../store/playbackStore";
import { useUi } from "../../store/uiStore";

/** A progression for "Try it": four chords that sound good in a loop. */
const EXAMPLE_PROGRESSION = ["G", "Em", "C", "D"];

/** Three ways to start, shown above the fretboard until dismissed. */
export default function WelcomeStrip() {
  const dismissed = useUi((state) => state.welcomeDismissed);
  const setDismissed = useUi((state) => state.setWelcomeDismissed);

  if (dismissed) return null;

  const learnChord = () => useUi.getState().setLibraryOpen(true);

  const buildProgression = async () => {
    await strumEngine.unlock();
    const deck = useDeck.getState();
    // Your own chords are never replaced: the example only fills an empty deck.
    if (deck.mine.length === 0) {
      EXAMPLE_PROGRESSION.forEach((name) => {
        const chord = findLibraryChord(name);
        if (chord) deck.add({ name: chord.name, shape: chord.shape, board: chordToBoard(chord) });
      });
    } else {
      deck.use("mine");
    }
    const first = useDeck.getState().mine[0];
    if (first) useBoardStore.getState().setBoard(first.board);
    const playback = usePlayback.getState();
    playback.setMode("auto");
    playback.stop();
    playback.play();
  };

  const practiseSong = () => useUi.getState().requestExampleSheet();

  return (
    <section aria-labelledby="welcome-title" className="ui-panel relative mb-8 rounded-2xl p-5 md:p-6" data-testid="welcome">
      <button
        onClick={() => setDismissed(true)}
        aria-label="Dismiss the welcome"
        title="Dismiss (you can find this in Help)"
        className="absolute top-3 right-3 flex h-9 w-9 cursor-pointer items-center justify-center rounded-lg text-muted transition hover:bg-control hover:text-ink"
        data-testid="welcome-dismiss"
      >
        <X className="h-4 w-4" />
      </button>

      <h2 id="welcome-title" className="ui-heading pr-10 text-xl text-ink">
        New here? Three ways to start
      </h2>
      <p className="mt-1 text-sm text-muted">
        Each takes a click. Help, under <span className="font-semibold text-ink-soft">?</span> at the top, has the rest.
      </p>

      <div className="mt-4 grid gap-3 md:grid-cols-3">
        <WelcomeCard
          icon={<BookOpen className="h-5 w-5" />}
          title="Learn a chord"
          text="Open the chord library, pick a shape and see where your fingers go. Strum it with Space."
          action="Open the library"
          onAction={learnChord}
          testId="welcome-learn"
        />
        <WelcomeCard
          icon={<ListMusic className="h-5 w-5" />}
          title="Build a progression"
          text="Put chords in the deck and the player strums through them in your pattern."
          action="Play G – Em – C – D"
          onAction={buildProgression}
          testId="welcome-progression"
        />
        <WelcomeCard
          icon={<Music4 className="h-5 w-5" />}
          title="Practise a song"
          text="Paste a song's chords, press Practise this song and play along as the sheet highlights."
          action="Try Saare Jahan Se Achha"
          onAction={practiseSong}
          testId="welcome-song"
        />
      </div>
    </section>
  );
}

function WelcomeCard({
  icon,
  title,
  text,
  action,
  onAction,
  testId,
}: {
  icon: ReactNode;
  title: string;
  text: string;
  action: string;
  onAction: () => void;
  testId: string;
}) {
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-line bg-card p-4">
      <div className="flex items-center gap-2 text-accent">
        {icon}
        <h3 className="font-semibold text-ink">{title}</h3>
      </div>
      <p className="flex-1 text-sm leading-6 text-muted">{text}</p>
      <button
        onClick={onAction}
        data-testid={testId}
        className="self-start cursor-pointer rounded-lg border border-accent px-3 py-1.5 text-sm font-semibold text-accent transition hover:bg-accent hover:text-on-accent"
      >
        {action}
      </button>
    </div>
  );
}
