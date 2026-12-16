import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Copy, Eraser, Minus, Play, Square } from "lucide-react";
import {
  strumEngine,
  type StrumDirection,
  type StrumNote,
} from "../../lib/audio/strumEngine";
import { shapeToNotes } from "../../lib/music/practice";
import { useBoardStore } from "../../store/boardStore";
import { usePlayback, type PlayPosition } from "../../store/playbackStore";

export type Stroke = StrumDirection | "rest";

/** Eighth-note steps per bar (4/4: 1 & 2 & 3 & 4 &). */
const BAR_STEPS = 8;
const BARS = 2;
const STEP_LABELS = ["1", "&", "2", "&", "3", "&", "4", "&"];

const D: Stroke = "down";
const U: Stroke = "up";
const R: Stroke = "rest";

const PRESETS: { name: string; pattern: Stroke[] }[] = [
  { name: "Folk", pattern: [D, R, D, U, R, U, D, U] },
  { name: "Quarter downs", pattern: [D, R, D, R, D, R, D, R] },
  { name: "Down-up", pattern: [D, U, D, U, D, U, D, U] },
  { name: "Pop", pattern: [D, R, D, U, R, U, D, R] },
  { name: "Off-beat", pattern: [R, U, R, U, R, U, R, U] },
];

const EMPTY_BAR: Stroke[] = Array(BAR_STEPS).fill("rest");

/** Bar 2 only plays once it has at least one stroke; otherwise bar 1 loops on its own. */
const loopLength = (pattern: Stroke[]) =>
  pattern.slice(BAR_STEPS).some((stroke) => stroke !== "rest") ? BAR_STEPS * BARS : BAR_STEPS;

/** rest → down → up → rest */
const nextStroke = (stroke: Stroke): Stroke =>
  stroke === "rest" ? "down" : stroke === "down" ? "up" : "rest";

const SCHEDULE_AHEAD = 0.12; // seconds of audio scheduled in advance
const TICK_MS = 25;

interface StrumPatternBuilderProps {
  /** Notes of the chord currently held on the fretboard. */
  notes: StrumNote[];
  /** Called when a scheduled strum actually sounds, for the string animation. */
  onStrum: (delays: Map<number, number>) => void;
}

export default function StrumPatternBuilder({ notes, onStrum }: StrumPatternBuilderProps) {
  const [pattern, setPattern] = useState<Stroke[]>([...PRESETS[0].pattern, ...EMPTY_BAR]);
  const [currentStep, setCurrentStep] = useState<number | null>(null);
  // Tempo and play state are shared with the song panel's practice mode.
  const bpm = usePlayback((state) => state.bpm);
  const setBpm = usePlayback((state) => state.setBpm);
  const isPlaying = usePlayback((state) => state.isPlaying);
  const practice = usePlayback((state) => state.practice);
  const stepsPerChord = usePlayback((state) => state.stepsPerChord);
  const playPattern = usePlayback((state) => state.playPattern);
  const stop = usePlayback((state) => state.stop);
  const setPracticeIndex = usePlayback((state) => state.setPracticeIndex);
  const loadChord = useBoardStore((state) => state.loadChord);

  // The scheduler reads the latest values through refs so that changing the
  // chord, pattern or tempo takes effect on the next step without restarting.
  const notesRef = useRef(notes);
  const patternRef = useRef(pattern);
  const bpmRef = useRef(bpm);
  const onStrumRef = useRef(onStrum);
  const stepsPerChordRef = useRef(stepsPerChord);

  useEffect(() => {
    notesRef.current = notes;
    patternRef.current = pattern;
    bpmRef.current = bpm;
    onStrumRef.current = onStrum;
    stepsPerChordRef.current = stepsPerChord;
  });

  useEffect(() => {
    if (!isPlaying) return;

    const pendingTimeouts = new Set<number>();
    let nextStepTime = strumEngine.now() + 0.06;
    // A resumed song carries on from where it was paused.
    const start = practice ? usePlayback.getState().position : null;
    let step = start?.step ?? 0;
    // Practice mode: which of the song's chords is playing, and for how many steps so far.
    let chordIndex = start?.chordIndex ?? 0;
    let stepsIntoChord = start?.stepsIntoChord ?? 0;
    // Position after the last step actually heard, saved if the song is paused.
    let heard: PlayPosition | null = start;
    let firstStep = true;

    const schedule = () => {
      const now = strumEngine.now();

      while (nextStepTime < now + SCHEDULE_AHEAD) {
        const stepIndex = step;
        const stroke = patternRef.current[stepIndex];
        const songChord = practice ? practice.items[chordIndex] : null;
        // In practice mode the chord comes from the song, not the fretboard, so the
        // strums scheduled ahead of time already use the next chord.
        const chord = songChord ? shapeToNotes(songChord.shape) : notesRef.current;
        // Load the shape on each new chord, and on the first step after a resume.
        const chordChanged = songChord !== null && (stepsIntoChord === 0 || firstStep);
        firstStep = false;
        const afterStep: { position: PlayPosition | null } = { position: null };
        const playingIndex = chordIndex;
        let delays: Map<number, number> | null = null;

        if (stroke !== "rest" && chord.length > 0) {
          // Accent the beat (1, 2, 3, 4) a little more than the "&".
          delays = strumEngine.strum(chord, stroke, {
            when: nextStepTime,
            accent: stepIndex % 2 === 0 ? 1 : 0.85,
          });
        }

        // Update the UI when the step is heard, not when it is scheduled.
        const timeout = window.setTimeout(() => {
          pendingTimeouts.delete(timeout);
          if (afterStep.position) heard = afterStep.position;
          setCurrentStep(stepIndex);
          if (chordChanged && songChord) {
            loadChord(songChord.shape);
            setPracticeIndex(playingIndex);
          }
          if (delays) onStrumRef.current(delays);
        }, Math.max(0, (nextStepTime - now) * 1000));
        pendingTimeouts.add(timeout);

        nextStepTime += 60 / bpmRef.current / 2; // eighth notes
        // Re-check the length every step so filling or clearing bar 2 applies at once.
        step += 1;
        if (step >= loopLength(patternRef.current)) step = 0;

        if (practice) {
          stepsIntoChord += 1;
          if (stepsIntoChord >= stepsPerChordRef.current) {
            stepsIntoChord = 0;
            chordIndex = (chordIndex + 1) % practice.items.length; // loop the song
          }
        }
        afterStep.position = { step, chordIndex, stepsIntoChord };
      }
    };

    schedule();
    const interval = window.setInterval(schedule, TICK_MS);

    return () => {
      window.clearInterval(interval);
      pendingTimeouts.forEach((timeout) => window.clearTimeout(timeout));
      // Paused (not stopped or replaced): remember where, so resume carries on.
      const state = usePlayback.getState();
      if (practice && state.practice === practice && !state.isPlaying && heard) {
        state.savePosition(heard);
      }
    };
  }, [isPlaying, practice, loadChord, setPracticeIndex]);

  const togglePlay = async () => {
    if (isPlaying) {
      stop();
      return;
    }
    await strumEngine.unlock();
    playPattern();
  };

  // The highlight only shows while something is playing.
  const playingStep = isPlaying ? currentStep : null;

  const setStep = (index: number) =>
    setPattern((current) =>
      current.map((stroke, i) => (i === index ? nextStroke(stroke) : stroke))
    );

  /** Presets fill bar 1 only, so a bar 2 the user built is kept. */
  const applyPreset = (preset: Stroke[]) =>
    setPattern((current) => [...preset, ...current.slice(BAR_STEPS)]);

  const setBar2 = (bar: Stroke[]) =>
    setPattern((current) => [...current.slice(0, BAR_STEPS), ...bar]);

  const activePreset = PRESETS.find((preset) =>
    preset.pattern.every((stroke, i) => stroke === pattern[i])
  );

  const steps = loopLength(pattern);
  const bar2Empty = steps === BAR_STEPS;

  const canPlay = notes.length > 0 || isPlaying;

  return (
    <div className="ui-panel rounded-xl p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium tracking-wider text-subtle uppercase">
            Freestyle strumming
          </p>
          <p className="mt-1 text-xs text-subtle">
            {practice
              ? isPlaying
                ? "Playing your song's chords in this pattern. Change the pattern or tempo while it plays."
                : "Song paused. Resume it in the song panel, or play this pattern on its own."
              : `Click a step to cycle down · up · rest. Loops ${steps} steps of the chord your fingers hold.`}
          </p>
        </div>

        <button
          onClick={togglePlay}
          disabled={!canPlay}
          aria-pressed={isPlaying}
          className={`flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
            isPlaying
              ? "border border-accent bg-control text-accent hover:bg-control-hover"
              : "bg-accent text-on-accent hover:bg-accent-hover"
          }`}
        >
          {isPlaying ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          {isPlaying ? (practice ? "Stop song" : "Stop") : "Play pattern"}
        </button>
      </div>

      {/* Steps: bar 1, then bar 2 (only looped once it has a stroke) */}
      <div className="space-y-3">
        {Array.from({ length: BARS }, (_, bar) => {
          const isBar2 = bar === 1;
          const inactive = isBar2 && bar2Empty;

          return (
            <div key={bar}>
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <span className="text-[11px] font-medium tracking-wider text-subtle uppercase">
                  Bar {bar + 1}
                  {isBar2 && (
                    <span className="ml-2 font-normal tracking-normal normal-case text-faint">
                      {bar2Empty ? "empty: only bar 1 loops" : "looping both bars (16 steps)"}
                    </span>
                  )}
                </span>

                {isBar2 && (
                  <span className="flex gap-1.5">
                    <button
                      onClick={() => setBar2(pattern.slice(0, BAR_STEPS))}
                      className="flex cursor-pointer items-center gap-1 rounded-md border border-edge px-2 py-0.5 text-[11px] text-muted transition hover:border-edge-strong hover:text-ink"
                    >
                      <Copy className="h-3 w-3" /> Copy bar 1
                    </button>
                    <button
                      onClick={() => setBar2(EMPTY_BAR)}
                      disabled={bar2Empty}
                      className="flex cursor-pointer items-center gap-1 rounded-md border border-edge px-2 py-0.5 text-[11px] text-muted transition hover:border-edge-strong hover:text-ink disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <Eraser className="h-3 w-3" /> Clear
                    </button>
                  </span>
                )}
              </div>

              <div
                className={`grid grid-cols-8 gap-1.5 transition-opacity ${inactive ? "opacity-60" : ""}`}
                role="group"
                aria-label={`Bar ${bar + 1} strumming steps`}
              >
                {pattern.slice(bar * BAR_STEPS, (bar + 1) * BAR_STEPS).map((stroke, offset) => {
                  const index = bar * BAR_STEPS + offset;
                  const isCurrent = playingStep === index;
                  const Icon = stroke === "down" ? ArrowDown : stroke === "up" ? ArrowUp : Minus;

                  return (
                    <button
                      key={index}
                      onClick={() => setStep(index)}
                      aria-label={`Bar ${bar + 1}, beat ${STEP_LABELS[offset]}: ${stroke}`}
                      data-testid={`step-${index}`}
                      className={`flex cursor-pointer flex-col items-center gap-1 rounded-lg border py-2 transition ${
                        isCurrent
                          ? "border-accent bg-accent/15"
                          : "border-line bg-card hover:border-edge-strong"
                      }`}
                    >
                      <Icon
                        className={`h-5 w-5 ${
                          stroke === "rest"
                            ? "text-faint"
                            : stroke === "down"
                              ? "text-accent"
                              : "text-accent-2"
                        }`}
                      />
                      <span
                        className={`text-xs ${
                          offset % 2 === 0 ? "font-semibold text-ink-soft" : "text-subtle"
                        }`}
                      >
                        {STEP_LABELS[offset]}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {/* Presets + tempo */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((preset) => (
            <button
              key={preset.name}
              onClick={() => applyPreset(preset.pattern)}
              aria-pressed={activePreset === preset}
              className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs transition ${
                activePreset === preset
                  ? "border-accent text-accent"
                  : "border-edge text-muted hover:border-edge-strong hover:text-ink"
              }`}
            >
              {preset.name}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2 text-xs text-muted">
          Tempo
          <input
            type="range"
            min={50}
            max={200}
            value={bpm}
            onChange={(event) => setBpm(Number(event.target.value))}
            className="w-28 accent-accent"
          />
          <span className="w-14 font-mono text-ink-soft">{bpm} BPM</span>
        </label>
      </div>
    </div>
  );
}
