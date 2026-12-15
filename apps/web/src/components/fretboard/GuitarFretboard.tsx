import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Hand, X } from "lucide-react";
import type { Finger, FingerPosition, GuitarString } from "../../types/guitar";
import { detectChord } from "../../lib/music/chordDetection";
import { OPEN_STRING_MIDI } from "../../lib/music/notes";
import {
  strumEngine,
  type StrumDirection,
  type StrumNote,
} from "../../lib/audio/strumEngine";
import {
  CHORD_LIBRARY,
  shapeToFrets,
  type ChordGroup,
} from "../../lib/music/chordLibrary";
import { useBoardStore } from "../../store/boardStore";
import { useCustomChords } from "../../store/customChordStore";
import ChordDisplay from "./ChordDisplay";
import ChordLookup from "./ChordLookup";
import StrumPatternBuilder from "./StrumPatternBuilder";

const STRINGS: GuitarString[] = [6, 5, 4, 3, 2, 1];

const STRING_NOTES = ["E", "A", "D", "G", "B", "e"];

const NUMBER_OF_FRETS = 5;

// Horizontal, mirrored layout: nut and string names on the right, frets 1→5 running right to left, low E on top.
const VIEW_WIDTH = 900;
const VIEW_HEIGHT = 340;
const NUT_X = VIEW_WIDTH - 110; // nut on the right, frets run right → left
const FRET_SPACING = 150;
const BOARD_END_X = NUT_X - NUMBER_OF_FRETS * FRET_SPACING;
const FIRST_STRING_Y = 50;
const STRING_SPACING = 46;
const BOARD_TOP = FIRST_STRING_Y - 20;
const BOARD_BOTTOM = FIRST_STRING_Y + 5 * STRING_SPACING + 20;
const LABEL_X = VIEW_WIDTH - 30;
const STATUS_X = VIEW_WIDTH - 72;
const INLAY_FRETS = [3, 5];

const stringY = (stringIndex: number) =>
  FIRST_STRING_Y + stringIndex * STRING_SPACING;

/** x of a fret wire: 0 is the nut, higher frets are further left. */
const fretX = (fret: number) => NUT_X - fret * FRET_SPACING;

const fretCenterX = (fret: number) => fretX(fret - 0.5);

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

const CHORD_GROUPS: ChordGroup[] = ["Major", "Minor", "7th", "Custom"];

/** One finger pressing two or more strings on the same fret is a barre. */
function findBarres(positions: FingerPosition[]) {
  const groups = new Map<string, { finger: Finger; fret: number; indexes: number[] }>();
  positions.forEach((position) => {
    const key = `${position.finger}-${position.fret}`;
    const group = groups.get(key) ?? { finger: position.finger, fret: position.fret, indexes: [] };
    group.indexes.push(STRINGS.indexOf(position.string));
    groups.set(key, group);
  });
  return [...groups.values()]
    .filter((group) => group.indexes.length > 1)
    .map(({ finger, fret, indexes }) => ({
      finger,
      fret,
      from: Math.min(...indexes),
      to: Math.max(...indexes),
    }));
}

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

  // Board state lives in a shared store so the song panel can load chords.
  const positions = useBoardStore((state) => state.positions);
  const mutedStrings = useBoardStore((state) => state.mutedStrings);
  const setPositions = useBoardStore((state) => state.setPositions);
  const setMutedStrings = useBoardStore((state) => state.setMutedStrings);
  const loadChord = useBoardStore((state) => state.loadChord);
  const clearBoard = useBoardStore((state) => state.clear);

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

  const customChords = useCustomChords((state) => state.chords);
  const removeCustom = useCustomChords((state) => state.remove);
  const library = [...CHORD_LIBRARY, ...customChords];

  /** Library chord whose sounding notes match the board, if any. */
  const activeChord = library.find((chord) =>
    shapeToFrets(chord.shape).every((fret, index) => fret === soundingFrets[index])
  );


  return (
    <section className="@container w-full rounded-2xl border border-[#303541] bg-[#20242D] p-5 md:p-7">

      {/* Header */}
      <div className="mb-6 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-semibold text-gray-100">
            Interactive Fretboard
          </h2>
          <p className="mt-1 text-sm text-gray-400">
            Select a finger and click a fret to place it. Use
            {" "}<span className="text-gray-300">O / X</span> right of the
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

      {/* Chord library */}
      <div className="mb-6 rounded-xl border border-[#303541] bg-[#191C23] p-4">
        <p className="mb-3 text-xs font-medium tracking-wider text-gray-500 uppercase">
          Chord library · click a chord, then strum or play the pattern
        </p>

        <ChordLookup />

        <div className="flex flex-col gap-2">
          {CHORD_GROUPS.filter((group) => library.some((chord) => chord.group === group)).map((group) => (
            <div key={group} className="flex flex-wrap items-center gap-1.5">
              <span className="w-14 shrink-0 text-xs text-gray-500">{group}</span>
              {library.filter((chord) => chord.group === group).map((chord) => {
                const isActive = activeChord === chord;
                const isCustom = group === "Custom";

                return (
                  <span key={chord.name} className="relative">
                    <button
                      onClick={() => loadChord(chord)}
                      aria-pressed={isActive}
                      title={`${chord.name} · ${chord.shape}`}
                      data-testid={`chord-${chord.name}`}
                      className={`min-w-12 cursor-pointer rounded-lg border px-3 py-1.5 text-sm font-semibold transition ${
                        isActive
                          ? "border-orange-400 bg-orange-500/15 text-orange-300"
                          : "border-[#414653] bg-[#292D36] text-gray-300 hover:border-gray-500 hover:text-gray-100"
                      }`}
                    >
                      {chord.name}
                    </button>
                    {isCustom && (
                      <button
                        onClick={() => removeCustom(chord.name)}
                        aria-label={`Remove ${chord.name} from custom chords`}
                        title="Remove"
                        className="absolute -top-1.5 -right-1.5 flex h-4 w-4 cursor-pointer items-center justify-center rounded-full border border-[#414653] bg-[#191C23] text-gray-400 hover:border-red-400 hover:text-red-400"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    )}
                  </span>
                );
              })}
            </div>
          ))}
        </div>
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
          viewBox={`0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
          className="mx-auto block w-full min-w-[640px]"
          role="img"
          aria-label="Interactive six-string guitar fretboard, low E string on top"
        >
          {/* Fretboard background */}
          <rect
            x={BOARD_END_X}
            y={BOARD_TOP}
            width={NUT_X - BOARD_END_X}
            height={BOARD_BOTTOM - BOARD_TOP}
            rx="5"
            className="fill-[#292D36]"
          />

          {/* Position inlays */}
          {INLAY_FRETS.map((fret) => (
            <circle
              key={`inlay-${fret}`}
              cx={fretCenterX(fret)}
              cy={(stringY(2) + stringY(3)) / 2}
              r="7"
              className="fill-[#3A3F4B]"
            />
          ))}

          {/* Nut and fret wires */}
          {Array.from(
            { length: NUMBER_OF_FRETS + 1 },
            (_, index) => {
              const x = fretX(index);

              return (
                <line
                  key={`fret-${index}`}
                  x1={x}
                  y1={BOARD_TOP}
                  x2={x}
                  y2={BOARD_BOTTOM}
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
              x={fretCenterX(index + 1)}
              y={BOARD_BOTTOM + 24}
              textAnchor="middle"
              className="fill-gray-500 text-xs"
            >
              {index + 1}
            </text>
          ))}

          {/* Guitar strings, low E on top */}
          {STRINGS.map((string, index) => {
            const y = stringY(index);
            const isMuted = soundingFrets[index] === null;
            const delay = strumAnimation.delays.get(index);
            const isVibrating = delay !== undefined;

            return (
              <g key={string}>
                <line
                  key={isVibrating ? `vibrate-${strumAnimation.id}` : "still"}
                  x1={NUT_X}
                  y1={y}
                  x2={BOARD_END_X}
                  y2={y}
                  className={`${isMuted ? "stroke-gray-600" : "stroke-gray-300"} ${
                    isVibrating ? "string-vibrate" : ""
                  }`}
                  style={isVibrating ? { animationDelay: `${delay}s` } : undefined}
                  // Low E is the thickest string.
                  strokeWidth={1 + (STRINGS.length - 1 - index) * 0.4}
                  strokeDasharray={isMuted ? "4 6" : undefined}
                />

                {/* String note — click to pluck this string */}
                <text
                  x={LABEL_X}
                  y={y + 5}
                  textAnchor="middle"
                  className={`text-sm font-medium ${
                    isMuted
                      ? "fill-gray-600"
                      : "cursor-pointer fill-gray-100 hover:fill-orange-400"
                  }`}
                  onClick={() => pluckString(index)}
                >
                  <title>Pluck string {string}</title>
                  {STRING_NOTES[index]}
                </text>
              </g>
            );
          })}

          {/* Open / muted toggles beside the nut */}
          {STRINGS.map((string, index) => {
            const y = stringY(index);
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
                  x={STATUS_X - 18}
                  y={y - STRING_SPACING / 2}
                  width={36}
                  height={STRING_SPACING}
                  fill="transparent"
                />
                {label === "O" && (
                  <circle
                    cx={STATUS_X}
                    cy={y}
                    r="8"
                    fill="none"
                    className="stroke-gray-300"
                    strokeWidth="2"
                  />
                )}
                {label === "X" && (
                  <text
                    x={STATUS_X}
                    y={y + 6}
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
                const fret = fretIndex + 1;

                return (
                  <rect
                    key={`${string}-${fret}`}
                    x={fretX(fretIndex + 1)}
                    y={stringY(stringIndex) - STRING_SPACING / 2}
                    width={FRET_SPACING}
                    height={STRING_SPACING}
                    fill="transparent"
                    className="cursor-pointer"
                    data-testid={`fret-${string}-${fret}`}
                    onClick={() =>
                      handleFretClick(string, fret)
                    }
                  />
                );
              }
            )
          )}

          {/* Barres: one finger flat across several strings */}
          {findBarres(positions).map((barre) => (
            <rect
              key={`barre-${barre.finger}-${barre.fret}`}
              x={fretCenterX(barre.fret) - 11}
              y={stringY(barre.from) - 11}
              width={22}
              height={stringY(barre.to) - stringY(barre.from) + 22}
              rx={11}
              className={`${FINGER_STYLES[barre.finger].marker} pointer-events-none`}
              opacity={0.45}
            />
          ))}

          {/* Finger markers */}
          {positions.map((position) => {
            const stringIndex = STRINGS.indexOf(
              position.string
            );

            const x = fretCenterX(position.fret);
            const y = stringY(stringIndex);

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

      <div className="mt-2 flex flex-wrap items-center justify-between gap-3 px-1">
        <p className="text-xs text-gray-500">
          Low E on top · high e at the bottom · nut on the right
        </p>

        <p className="text-xs text-gray-400">
          {positions.length} finger position(s)
        </p>
      </div>

      {/* Chord, single strum and strumming pattern */}
      <div className="mt-5 grid gap-4 @2xl:grid-cols-2 @5xl:grid-cols-[250px_290px_minmax(0,1fr)]">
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
              className="flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#414653] bg-[#292D36] px-3 py-2 text-sm text-gray-300 transition hover:border-orange-400 hover:text-orange-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ArrowUp className="h-4 w-4" />
              Up strum
            </button>

            <button
              onClick={muteAll}
              className="flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-lg border border-[#414653] bg-[#292D36] px-3 py-2 text-sm text-gray-300 transition hover:border-orange-400 hover:text-orange-400"
            >
              <Hand className="h-4 w-4" />
              Mute
            </button>
          </div>

          <p className="mt-3 text-xs leading-6 text-gray-500">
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

        <div className="@2xl:col-span-2 @5xl:col-span-1">
          <StrumPatternBuilder notes={strumNotes} onStrum={animate} />
        </div>
      </div>
    </section>
  );
}
