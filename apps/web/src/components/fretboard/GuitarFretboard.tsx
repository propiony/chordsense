import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Hand } from "lucide-react";
import type { Finger, FingerPosition, GuitarString } from "../../types/guitar";
import { detectChord } from "../../lib/music/chordDetection";
import { OPEN_STRING_MIDI } from "../../lib/music/notes";
import {
  strumEngine,
  type StrumDirection,
  type StrumNote,
} from "../../lib/audio/strumEngine";
import ChordDisplay from "./ChordDisplay";

const STRINGS: GuitarString[] = [6, 5, 4, 3, 2, 1];

const STRING_NOTES = ["E", "A", "D", "G", "B", "e"];

const NUMBER_OF_FRETS = 5;

const START_X = 130;
const STRING_SPACING = 90;
const NUT_Y = 70;
const FRET_SPACING = 52;
const STATUS_Y = 50;

const FINGER_STYLES: Record<
  Finger,
  { button: string; marker: string }
> = {
  index: {
    button: "border-cyan-400 text-cyan-400",
    marker: "fill-[#45C6D8]",
  },
  middle: {
    button: "border-green-400 text-green-400",
    marker: "fill-[#4ADE80]",
  },
  ring: {
    button: "border-orange-400 text-orange-400",
    marker: "fill-[#FF8A35]",
  },
  pinky: {
    button: "border-purple-400 text-purple-400",
    marker: "fill-[#A78BFA]",
  },
};

const FINGERS: Finger[] = ["index", "middle", "ring", "pinky"];

interface StrumAnimation {
  id: number;
  /** Delay in seconds per string index (0 = low E). */
  delays: Map<number, number>;
}

const isInteractiveTarget = (target: EventTarget | null) =>
  target instanceof HTMLElement &&
  (target.isContentEditable ||
    ["BUTTON", "INPUT", "TEXTAREA", "SELECT", "A"].includes(target.tagName));

export default function GuitarFretboard() {
  const [selectedFinger, setSelectedFinger] =
    useState<Finger>("index");

  const [positions, setPositions] =
    useState<FingerPosition[]>([]);

  const [mutedStrings, setMutedStrings] =
    useState<GuitarString[]>([]);

  const [strumAnimation, setStrumAnimation] =
    useState<StrumAnimation>({ id: 0, delays: new Map() });

  const animationId = useRef(0);

  /**
   * Fret that sounds on each string, low E first. A string sounds at the
   * highest fret pressed on it, open (0) when nothing is pressed, or not at
   * all (null) when muted.
   */
  const soundingFrets = useMemo(
    () =>
      STRINGS.map((string) => {
        if (mutedStrings.includes(string)) return null;
        return positions
          .filter((position) => position.string === string)
          .reduce((highest, position) => Math.max(highest, position.fret), 0);
      }),
    [positions, mutedStrings]
  );

  const strumNotes = useMemo<StrumNote[]>(
    () =>
      soundingFrets.flatMap((fret, stringIndex) =>
        fret === null
          ? []
          : [{ stringIndex, midi: OPEN_STRING_MIDI[STRINGS[stringIndex]] + fret }]
      ),
    [soundingFrets]
  );

  const analysis = useMemo(
    () => detectChord(strumNotes.map((note) => note.midi)),
    [strumNotes]
  );

  // Render the samples for the current shape in the background once audio is running.
  useEffect(() => {
    strumEngine.preload(strumNotes.map((note) => note.midi));
  }, [strumNotes]);

  const animate = useCallback((delays: Map<number, number>) => {
    animationId.current += 1;
    setStrumAnimation({ id: animationId.current, delays });
  }, []);

  const strum = useCallback(
    (direction: StrumDirection) => {
      if (strumNotes.length === 0) return;
      const delays = strumEngine.strum(strumNotes, direction);
      animate(delays);
    },
    [strumNotes, animate]
  );

  const pluckString = (stringIndex: number) => {
    const note = strumNotes.find((n) => n.stringIndex === stringIndex);
    if (!note) return;
    strumEngine.pluck(note);
    animate(new Map([[stringIndex, 0]]));
  };

  const muteAll = () => {
    strumEngine.stopAll();
    animate(new Map());
  };

  // Keyboard: Space / ↓ = down strum, ↑ = up strum, M = mute.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (isInteractiveTarget(event.target)) return;

      if (event.key === " " || event.key === "ArrowDown") {
        event.preventDefault();
        strum("down");
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        strum("up");
      } else if (event.key === "m" || event.key === "M") {
        muteAll();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  const handleFretClick = (
    string: GuitarString,
    fret: number
  ) => {
    // Pressing a fret means the string is played.
    setMutedStrings((current) => current.filter((s) => s !== string));

    setPositions((current) => {
      const existing = current.find(
        (position) =>
          position.string === string &&
          position.fret === fret
      );

      if (existing) {
        return current.filter(
          (position) =>
            !(
              position.string === string &&
              position.fret === fret
            )
        );
      }

      return [
        ...current,
        {
          string,
          fret,
          finger: selectedFinger,
        },
      ];
    });
  };

  const toggleMute = (string: GuitarString) => {
    setMutedStrings((current) =>
      current.includes(string)
        ? current.filter((s) => s !== string)
        : [...current, string]
    );
  };

  const clearBoard = () => {
    setPositions([]);
    setMutedStrings([]);
  };

  return (
    <section className="w-full rounded-2xl border border-[#303541] bg-[#20242D] p-5 md:p-7">

      {/* Header */}
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold text-gray-100">
            Interactive Fretboard
          </h2>
          <p className="mt-1 text-sm text-gray-400">
            Select a finger and click a fret to place it. Use
            {" "}<span className="text-gray-300">O / X</span> above the
            nut to play a string open or mute it.
          </p>
        </div>

        <button
          onClick={clearBoard}
          className="cursor-pointer rounded-lg border border-[#414653] bg-[#292D36] px-4 py-2 text-sm text-gray-300 transition hover:border-orange-400 hover:text-orange-400"
        >
          Clear board
        </button>
      </div>

      {/* Finger selector */}
      <div className="mb-6 flex flex-wrap gap-2">
        {FINGERS.map((finger) => {
          const isSelected = selectedFinger === finger;

          return (
            <button
              key={finger}
              onClick={() => setSelectedFinger(finger)}
              aria-pressed={isSelected}
              className={`
                cursor-pointer rounded-lg border px-4 py-2 text-sm font-medium
                capitalize transition-all duration-200
                ${
                  isSelected
                    ? `${FINGER_STYLES[finger].button} bg-[#292D36]`
                    : "border-[#414653] text-gray-400 hover:border-gray-500 hover:text-gray-200"
                }
              `}
            >
              {finger}
            </button>
          );
        })}
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">

        {/* Fretboard */}
        <div className="w-full overflow-x-auto rounded-xl bg-[#191C23] p-2 sm:p-4">
          <svg
            viewBox="0 0 720 390"
            className="mx-auto block w-full min-w-[560px]"
            role="img"
            aria-label="Interactive six-string guitar fretboard"
          >
            {/* Fretboard background */}
            <rect
              x="90"
              y={NUT_Y}
              width="540"
              height={NUMBER_OF_FRETS * FRET_SPACING}
              rx="5"
              className="fill-[#292D36]"
            />

            {/* Fret lines */}
            {Array.from(
              { length: NUMBER_OF_FRETS + 1 },
              (_, index) => {
                const y = NUT_Y + index * FRET_SPACING;

                return (
                  <line
                    key={`fret-${index}`}
                    x1="90"
                    y1={y}
                    x2="630"
                    y2={y}
                    className={
                      index === 0
                        ? "stroke-gray-200"
                        : "stroke-gray-500"
                    }
                    strokeWidth={index === 0 ? 7 : 2}
                  />
                );
              }
            )}

            {/* Fret numbers */}
            {Array.from({ length: NUMBER_OF_FRETS }, (_, index) => (
              <text
                key={`fret-number-${index}`}
                x="70"
                y={NUT_Y + (index + 0.5) * FRET_SPACING + 4}
                textAnchor="middle"
                className="fill-gray-500 text-xs"
              >
                {index + 1}
              </text>
            ))}

            {/* Guitar strings */}
            {STRINGS.map((string, index) => {
              const x = START_X + index * STRING_SPACING;
              const isMuted = soundingFrets[index] === null;
              const delay = strumAnimation.delays.get(index);
              const isVibrating = delay !== undefined;

              return (
                <g key={string}>
                  <line
                    key={isVibrating ? `vibrate-${strumAnimation.id}` : "still"}
                    x1={x}
                    y1={NUT_Y}
                    x2={x}
                    y2={NUT_Y + NUMBER_OF_FRETS * FRET_SPACING}
                    className={`${isMuted ? "stroke-gray-600" : "stroke-gray-300"} ${
                      isVibrating ? "string-vibrate" : ""
                    }`}
                    style={isVibrating ? { animationDelay: `${delay}s` } : undefined}
                    strokeWidth={1 + index * 0.35}
                    strokeDasharray={isMuted ? "4 6" : undefined}
                  />

                  {/* String note — click to pluck this string */}
                  <text
                    x={x}
                    y="22"
                    textAnchor="middle"
                    className={`text-sm ${
                      isMuted
                        ? "fill-gray-600"
                        : "cursor-pointer fill-gray-100 hover:fill-orange-400"
                    }`}
                    onClick={() => pluckString(index)}
                  >
                    <title>Pluck string {string}</title>
                    {STRING_NOTES[index]}
                  </text>

                  {/* String number */}
                  <text
                    x={x}
                    y="355"
                    textAnchor="middle"
                    className="fill-gray-400 text-xs"
                  >
                    {string}
                  </text>
                </g>
              );
            })}

            {/* Open / muted toggles above the nut */}
            {STRINGS.map((string, index) => {
              const x = START_X + index * STRING_SPACING;
              const fret = soundingFrets[index];
              const label = fret === null ? "X" : fret === 0 ? "O" : "";

              return (
                <g
                  key={`status-${string}`}
                  className="cursor-pointer"
                  onClick={() => toggleMute(string)}
                >
                  <title>
                    {fret === null ? `Unmute string ${string}` : `Mute string ${string}`}
                  </title>
                  <rect
                    x={x - STRING_SPACING / 2}
                    y={STATUS_Y - 14}
                    width={STRING_SPACING}
                    height={28}
                    fill="transparent"
                  />
                  {label === "O" && (
                    <circle
                      cx={x}
                      cy={STATUS_Y}
                      r="8"
                      fill="none"
                      className="stroke-gray-300"
                      strokeWidth="2"
                    />
                  )}
                  {label === "X" && (
                    <text
                      x={x}
                      y={STATUS_Y + 6}
                      textAnchor="middle"
                      className="fill-red-400 text-lg font-bold"
                    >
                      ×
                    </text>
                  )}
                </g>
              );
            })}

            {/* Clickable fret areas */}
            {STRINGS.map((string, stringIndex) =>
              Array.from(
                { length: NUMBER_OF_FRETS },
                (_, fretIndex) => {
                  const x =
                    START_X + stringIndex * STRING_SPACING;

                  const fret = fretIndex + 1;

                  return (
                    <rect
                      key={`${string}-${fret}`}
                      x={x - STRING_SPACING / 2}
                      y={NUT_Y + fretIndex * FRET_SPACING}
                      width={STRING_SPACING}
                      height={FRET_SPACING}
                      fill="transparent"
                      className="cursor-pointer"
                      onClick={() =>
                        handleFretClick(string, fret)
                      }
                    />
                  );
                }
              )
            )}

            {/* Finger markers */}
            {positions.map((position) => {
              const stringIndex = STRINGS.indexOf(
                position.string
              );

              const x =
                START_X + stringIndex * STRING_SPACING;

              const y =
                NUT_Y +
                (position.fret - 0.5) * FRET_SPACING;

              // A lower fret on the same string is covered by a higher one.
              const isSounding =
                soundingFrets[stringIndex] === position.fret;

              return (
                <g
                  key={`${position.string}-${position.fret}`}
                  className="pointer-events-none"
                  opacity={isSounding ? 1 : 0.35}
                >
                  <circle
                    cx={x}
                    cy={y}
                    r="17"
                    className={`${FINGER_STYLES[position.finger].marker} stroke-white`}
                    strokeWidth="2"
                  />

                  <text
                    x={x}
                    y={y + 5}
                    textAnchor="middle"
                    className="fill-[#111318] text-sm font-bold"
                  >
                    {position.finger[0].toUpperCase()}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Chord + strum panel */}
        <div className="flex flex-col gap-4">
          <ChordDisplay analysis={analysis} tab={soundingFrets} />

          <div className="rounded-xl border border-[#303541] bg-[#191C23] p-5">
            <p className="mb-3 text-xs font-medium tracking-wider text-gray-500 uppercase">
              Strum
            </p>

            <button
              onClick={() => strum("down")}
              disabled={strumNotes.length === 0}
              className="flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-orange-500 px-4 py-3 text-base font-semibold text-[#111318] transition hover:bg-orange-400 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ArrowDown className="h-5 w-5" />
              Strum {analysis.best ? analysis.best.symbol : "chord"}
            </button>

            <div className="mt-2 grid grid-cols-2 gap-2">
              <button
                onClick={() => strum("up")}
                disabled={strumNotes.length === 0}
                className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#414653] bg-[#292D36] px-3 py-2 text-sm text-gray-300 transition hover:border-orange-400 hover:text-orange-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowUp className="h-4 w-4" />
                Up strum
              </button>

              <button
                onClick={muteAll}
                className="flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[#414653] bg-[#292D36] px-3 py-2 text-sm text-gray-300 transition hover:border-orange-400 hover:text-orange-400"
              >
                <Hand className="h-4 w-4" />
                Mute
              </button>
            </div>

            <p className="mt-3 text-xs text-gray-500">
              <kbd className="rounded bg-[#292D36] px-1.5 py-0.5 text-gray-300">Space</kbd>
              {" / "}
              <kbd className="rounded bg-[#292D36] px-1.5 py-0.5 text-gray-300">↓</kbd>
              {" down · "}
              <kbd className="rounded bg-[#292D36] px-1.5 py-0.5 text-gray-300">↑</kbd>
              {" up · "}
              <kbd className="rounded bg-[#292D36] px-1.5 py-0.5 text-gray-300">M</kbd>
              {" mute. Click a string name to pluck it."}
            </p>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-gray-500">
          Low E is on the left · High e is on the right
        </p>

        <p className="text-xs text-gray-400">
          {positions.length} finger position(s)
        </p>
      </div>
    </section>
  );
}
