import { useEffect } from "react";
import { strumEngine } from "../../lib/audio/strumEngine";
import { fretsToNotes, soundingFrets } from "../../lib/music/board";
import { loopLength } from "../../lib/music/pattern";
import { useBoardStore } from "../../store/boardStore";
import { activeChords, deckKey, useDeck } from "../../store/deckStore";
import { usePlayback, type PlayPosition } from "../../store/playbackStore";

const SCHEDULE_AHEAD = 0.12; // seconds of audio scheduled in advance
const TICK_MS = 25;

/**
 * Runs the player: strums the pattern over the deck's chords, one after another,
 * or over the chord on the fretboard when the deck is empty. Mount it once.
 */
export function usePlayerEngine() {
  const isPlaying = usePlayback((state) => state.isPlaying);
  // A new song or the other list starts from the top.
  const listKey = useDeck(deckKey);

  useEffect(() => {
    if (!isPlaying) return;

    const playback = usePlayback.getState;
    const pendingTimeouts = new Set<number>();
    let nextStepTime = strumEngine.now() + 0.06;
    // A resumed deck carries on from where it was paused.
    const start = playback().position;
    let step = start?.step ?? 0;
    let index = start?.index ?? 0;
    let stepsIntoChord = start?.stepsIntoChord ?? 0;
    // Position after the last step actually heard, saved if playback is paused.
    let heard: PlayPosition | null = start;
    let firstStep = true;
    let finished = false;

    const schedule = () => {
      const now = strumEngine.now();

      while (!finished && nextStepTime < now + SCHEDULE_AHEAD) {
        // Read the deck fresh every step, so edits apply while it plays.
        const items = activeChords(useDeck.getState());
        // Freestyle: you picked another chord. It starts on this step.
        const jump = playback().jump;
        if (jump !== null) {
          playback().requestJump(null);
          index = jump;
          stepsIntoChord = 0;
        }
        if (index >= items.length) {
          index = 0;
          stepsIntoChord = 0;
        }
        const item = items.length > 0 ? items[index] : null;
        const stepIndex = step;
        const stroke = playback().pattern[stepIndex];
        // Deck chords are scheduled ahead of time, so they can't wait for the
        // fretboard: their notes come from the deck itself.
        const notes = fretsToNotes(soundingFrets(item ? item.board : useBoardStore.getState()));
        // Put the shape on the fretboard on each new chord, and on the first step after a resume.
        const chordChanged = item !== null && (stepsIntoChord === 0 || firstStep);
        firstStep = false;
        const playingIndex = item ? index : null;
        const afterStep: { position: PlayPosition | null } = { position: null };
        let delays: Map<number, number> | null = null;

        if (stroke !== "rest" && notes.length > 0) {
          // Accent the beat (1, 2, 3, 4) a little more than the "&".
          delays = strumEngine.strum(notes, stroke, {
            when: nextStepTime,
            accent: stepIndex % 2 === 0 ? 1 : 0.85,
          });
        }

        // Update the UI when the step is heard, not when it is scheduled.
        const timeout = window.setTimeout(() => {
          pendingTimeouts.delete(timeout);
          if (afterStep.position) heard = afterStep.position;
          playback().setCurrent({ step: stepIndex, index: playingIndex });
          if (chordChanged && item) useBoardStore.getState().setBoard(item.board);
          if (delays) useBoardStore.getState().animate(delays);
        }, Math.max(0, (nextStepTime - now) * 1000));
        pendingTimeouts.add(timeout);

        nextStepTime += 60 / playback().bpm / 2; // eighth notes
        // Re-check the length every step so filling or clearing bar 2 applies at once.
        step += 1;
        if (step >= loopLength(playback().pattern)) step = 0;

        if (item) {
          stepsIntoChord += 1;
          // Freestyle holds the chord until you pick another; auto moves on after its length.
          if (playback().mode === "auto" && stepsIntoChord >= item.steps) {
            stepsIntoChord = 0;
            index += 1;
            if (index >= items.length) {
              index = 0;
              if (!playback().loop) {
                // Let the last chord ring out, then stop.
                finished = true;
                const end = window.setTimeout(() => playback().stop(), Math.max(0, (nextStepTime - now) * 1000));
                pendingTimeouts.add(end);
              }
            }
          }
        }
        afterStep.position = { step, index, stepsIntoChord };
      }
    };

    schedule();
    const interval = window.setInterval(schedule, TICK_MS);

    return () => {
      window.clearInterval(interval);
      pendingTimeouts.forEach((timeout) => window.clearTimeout(timeout));
      // Paused (not stopped or restarted): remember where, so Play carries on.
      const state = playback();
      if (state.paused && heard) state.savePosition(heard);
    };
  }, [isPlaying, listKey]);
}
