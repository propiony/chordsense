import type { StrumDirection } from "../audio/strumEngine";

export type Stroke = StrumDirection | "rest";

/** Eighth-note steps per bar (4/4: 1 & 2 & 3 & 4 &). */
export const BAR_STEPS = 8;
export const BARS = 2;
export const STEP_LABELS = ["1", "&", "2", "&", "3", "&", "4", "&"];

const D: Stroke = "down";
const U: Stroke = "up";
const R: Stroke = "rest";

export const PRESETS: { name: string; pattern: Stroke[] }[] = [
  { name: "Folk", pattern: [D, R, D, U, R, U, D, U] },
  { name: "Quarter downs", pattern: [D, R, D, R, D, R, D, R] },
  { name: "Down-up", pattern: [D, U, D, U, D, U, D, U] },
  { name: "Pop", pattern: [D, R, D, U, R, U, D, R] },
  { name: "Off-beat", pattern: [R, U, R, U, R, U, R, U] },
];

export const EMPTY_BAR: Stroke[] = Array(BAR_STEPS).fill("rest");

/** Bar 2 only plays once it has at least one stroke; otherwise bar 1 loops on its own. */
export const loopLength = (pattern: Stroke[]) =>
  pattern.slice(BAR_STEPS).some((stroke) => stroke !== "rest") ? BAR_STEPS * BARS : BAR_STEPS;

/** rest → down → up → rest */
export const nextStroke = (stroke: Stroke): Stroke =>
  stroke === "rest" ? "down" : stroke === "down" ? "up" : "rest";

/** Name of the preset bar 1 matches, or null for a pattern of your own. */
export const presetName = (pattern: Stroke[]) =>
  PRESETS.find((preset) => preset.pattern.every((stroke, i) => stroke === pattern[i]))?.name ?? null;
