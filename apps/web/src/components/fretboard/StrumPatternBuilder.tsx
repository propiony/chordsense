import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Minus, Play, Square } from "lucide-react";
import {
  strumEngine,
  type StrumDirection,
  type StrumNote,
} from "../../lib/audio/strumEngine";

export type Stroke = StrumDirection | "rest";

const STEP_COUNT = 8;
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
  const [pattern, setPattern] = useState<Stroke[]>(PRESETS[0].pattern);
  const [bpm, setBpm] = useState(90);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentStep, setCurrentStep] = useState<number | null>(null);

  // The scheduler reads the latest values through refs so that changing the
  // chord, pattern or tempo takes effect on the next step without restarting.
  const notesRef = useRef(notes);
  const patternRef = useRef(pattern);
  const bpmRef = useRef(bpm);
  const onStrumRef = useRef(onStrum);

  useEffect(() => {
    notesRef.current = notes;
    patternRef.current = pattern;
    bpmRef.current = bpm;
    onStrumRef.current = onStrum;
  });

  useEffect(() => {
    if (!isPlaying) return;

    const pendingTimeouts = new Set<number>();
    let step = 0;
    let nextStepTime = strumEngine.now() + 0.06;

    const schedule = () => {
      const now = strumEngine.now();

      while (nextStepTime < now + SCHEDULE_AHEAD) {
        const stepIndex = step;
        const stroke = patternRef.current[stepIndex];
        const chord = notesRef.current;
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
          setCurrentStep(stepIndex);
          if (delays) onStrumRef.current(delays);
        }, Math.max(0, (nextStepTime - now) * 1000));
        pendingTimeouts.add(timeout);

        nextStepTime += 60 / bpmRef.current / 2; // eighth notes
        step = (step + 1) % STEP_COUNT;
      }
    };

    schedule();
    const interval = window.setInterval(schedule, TICK_MS);

    return () => {
      window.clearInterval(interval);
      pendingTimeouts.forEach((timeout) => window.clearTimeout(timeout));
    };
  }, [isPlaying]);

  const togglePlay = async () => {
    if (isPlaying) {
      setIsPlaying(false);
      setCurrentStep(null);
      return;
    }
    await strumEngine.unlock();
    setIsPlaying(true);
  };

  const setStep = (index: number) =>
    setPattern((current) =>
      current.map((stroke, i) => (i === index ? nextStroke(stroke) : stroke))
    );

  const activePreset = PRESETS.find((preset) =>
    preset.pattern.every((stroke, i) => stroke === pattern[i])
  );

  const canPlay = notes.length > 0 || isPlaying;

  return (
    <div className="rounded-xl border border-[#303541] bg-[#191C23] p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium tracking-wider text-gray-500 uppercase">
            Strumming pattern
          </p>
          <p className="mt-1 text-xs text-gray-500">
            Click a step to cycle down · up · rest. It plays the chord your fingers hold.
          </p>
        </div>

        <button
          onClick={togglePlay}
          disabled={!canPlay}
          aria-pressed={isPlaying}
          className={`flex cursor-pointer items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
            isPlaying
              ? "border border-orange-400 bg-[#292D36] text-orange-400 hover:bg-[#2f343e]"
              : "bg-orange-500 text-[#111318] hover:bg-orange-400"
          }`}
        >
          {isPlaying ? <Square className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          {isPlaying ? "Stop" : "Play pattern"}
        </button>
      </div>

      {/* Steps */}
      <div className="grid grid-cols-8 gap-1.5" role="group" aria-label="Strumming pattern steps">
        {pattern.map((stroke, index) => {
          const isCurrent = currentStep === index;
          const Icon = stroke === "down" ? ArrowDown : stroke === "up" ? ArrowUp : Minus;

          return (
            <button
              key={index}
              onClick={() => setStep(index)}
              aria-label={`Beat ${STEP_LABELS[index]}: ${stroke}`}
              data-testid={`step-${index}`}
              className={`flex cursor-pointer flex-col items-center gap-1 rounded-lg border py-2 transition ${
                isCurrent
                  ? "border-orange-400 bg-orange-500/15"
                  : "border-[#303541] bg-[#20242D] hover:border-gray-500"
              }`}
            >
              <Icon
                className={`h-5 w-5 ${
                  stroke === "rest"
                    ? "text-gray-600"
                    : stroke === "down"
                      ? "text-orange-400"
                      : "text-cyan-400"
                }`}
              />
              <span
                className={`text-xs ${
                  index % 2 === 0 ? "font-semibold text-gray-300" : "text-gray-500"
                }`}
              >
                {STEP_LABELS[index]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Presets + tempo */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((preset) => (
            <button
              key={preset.name}
              onClick={() => setPattern(preset.pattern)}
              aria-pressed={activePreset === preset}
              className={`cursor-pointer rounded-md border px-2.5 py-1 text-xs transition ${
                activePreset === preset
                  ? "border-orange-400 text-orange-400"
                  : "border-[#414653] text-gray-400 hover:border-gray-500 hover:text-gray-200"
              }`}
            >
              {preset.name}
            </button>
          ))}
        </div>

        <label className="flex items-center gap-2 text-xs text-gray-400">
          Tempo
          <input
            type="range"
            min={50}
            max={160}
            value={bpm}
            onChange={(event) => setBpm(Number(event.target.value))}
            className="w-28 accent-orange-500"
          />
          <span className="w-14 font-mono text-gray-300">{bpm} BPM</span>
        </label>
      </div>
    </div>
  );
}
