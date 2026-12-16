import { ArrowDown, ArrowUp, Copy, Eraser, Minus } from "lucide-react";
import {
  BAR_STEPS,
  BARS,
  EMPTY_BAR,
  loopLength,
  nextStroke,
  PRESETS,
  STEP_LABELS,
  type Stroke,
} from "../../lib/music/pattern";
import { activeChords, useDeck } from "../../store/deckStore";
import { usePlayback } from "../../store/playbackStore";

/** Edit the strumming pattern. The player at the bottom of the screen plays it. */
export default function StrumPatternBuilder() {
  const pattern = usePlayback((state) => state.pattern);
  const setPattern = usePlayback((state) => state.setPattern);
  const isPlaying = usePlayback((state) => state.isPlaying);
  const current = usePlayback((state) => state.current);
  const deckSize = useDeck((state) => activeChords(state).length);

  // The highlight only shows while something is playing.
  const playingStep = isPlaying ? (current?.step ?? null) : null;

  const setStep = (index: number) =>
    setPattern((strokes) => strokes.map((stroke, i) => (i === index ? nextStroke(stroke) : stroke)));

  /** Presets fill bar 1 only, so a bar 2 the user built is kept. */
  const applyPreset = (preset: Stroke[]) =>
    setPattern((strokes) => [...preset, ...strokes.slice(BAR_STEPS)]);

  const setBar2 = (bar: Stroke[]) =>
    setPattern((strokes) => [...strokes.slice(0, BAR_STEPS), ...bar]);

  const activePreset = PRESETS.find((preset) =>
    preset.pattern.every((stroke, i) => stroke === pattern[i])
  );

  const steps = loopLength(pattern);
  const bar2Empty = steps === BAR_STEPS;

  return (
    <div id="strumming-pattern" className="ui-panel scroll-mt-6 rounded-xl p-5">
      <div className="mb-4">
        <p className="text-xs font-medium tracking-wider text-subtle uppercase">Strumming pattern</p>
        <p className="mt-1 text-xs text-subtle">
          Click a step to cycle down · up · rest. The player at the bottom plays it over{" "}
          {deckSize > 0 ? `your deck's ${deckSize} chord${deckSize === 1 ? "" : "s"}` : "the chord on the fretboard"},{" "}
          {steps} steps a loop.
        </p>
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

      {/* Presets */}
      <div className="mt-4 flex flex-wrap items-center gap-3">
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

      </div>
    </div>
  );
}
