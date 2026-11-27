
import { useState } from "react";
import type { Finger, FingerPosition, GuitarString } from "../../types/guitar";

const STRINGS: GuitarString[] = [6, 5, 4, 3, 2, 1];

const STRING_NOTES = ["E", "A", "D", "G", "B", "e"];

const NUMBER_OF_FRETS = 5;

const START_X = 130;
const STRING_SPACING = 90;
const NUT_Y = 70;
const FRET_SPACING = 52;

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

export default function GuitarFretboard() {
  const [selectedFinger, setSelectedFinger] =
    useState<Finger>("index");

  const [positions, setPositions] =
    useState<FingerPosition[]>([]);

  const handleFretClick = (
    string: GuitarString,
    fret: number
  ) => {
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

  return (
    <section className="w-full rounded-2xl border border-[#303541] bg-[#20242D] p-5 md:p-7">

      {/* Header */}
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold text-gray-100">
            Interactive Fretboard
          </h2>
          <p className="mt-1 text-sm text-gray-400">
            Select a finger and click a fret to place it.
          </p>
        </div>

        <button
          onClick={() => setPositions([])}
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

          {/* Guitar strings */}
          {STRINGS.map((string, index) => {
            const x = START_X + index * STRING_SPACING;

            return (
              <g key={string}>
                <line
                  x1={x}
                  y1={NUT_Y}
                  x2={x}
                  y2={NUT_Y + NUMBER_OF_FRETS * FRET_SPACING}
                  className="stroke-gray-300"
                  strokeWidth={1 + index * 0.35}
                />

                {/* String note */}
                <text
                  x={x}
                  y="45"
                  textAnchor="middle"
                  className="fill-gray-100 text-sm"
                >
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

            return (
              <g
                key={`${position.string}-${position.fret}`}
                className="pointer-events-none"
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
