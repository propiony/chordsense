import { create } from "zustand";
import { EMPTY_BAR, PRESETS, type Stroke } from "../lib/music/pattern";

/**
 * auto: each chord plays for its length, then the next one starts.
 * free: the chord keeps playing until you pick another (click it, or Previous / Next).
 */
export type PlayMode = "auto" | "free";

/** Where playback is: the pattern step, which deck chord, and how far into it. */
export interface PlayPosition {
  step: number;
  index: number;
  stepsIntoChord: number;
}

interface PlaybackState {
  bpm: number;
  setBpm: (bpm: number) => void;
  /** Two bars of eighth-note strokes; bar 2 only plays once it has a stroke. */
  pattern: Stroke[];
  setPattern: (updater: (pattern: Stroke[]) => Stroke[]) => void;
  /** Start again from the first chord after the last, or stop there. */
  loop: boolean;
  setLoop: (loop: boolean) => void;
  mode: PlayMode;
  setMode: (mode: PlayMode) => void;
  /** Freestyle: the deck chord to change to on the next step. */
  jump: number | null;
  requestJump: (index: number | null) => void;

  isPlaying: boolean;
  /** Paused: Play carries on from `position` instead of the start. */
  paused: boolean;
  position: PlayPosition | null;
  savePosition: (position: PlayPosition) => void;
  /** The step and deck chord heard last, for highlights. index is null with an empty deck. */
  current: { step: number; index: number | null } | null;
  setCurrent: (current: { step: number; index: number | null }) => void;

  play: () => void;
  pause: () => void;
  /** Stop and go back to the start. */
  stop: () => void;
  /** The deck changed under the player (a song loaded, another list chosen): start over. */
  restart: () => void;
}

/** The one player in the app. The dock runs it; everything else reads it. */
export const usePlayback = create<PlaybackState>((set) => ({
  bpm: 90,
  setBpm: (bpm) => set({ bpm }),
  pattern: [...PRESETS[0].pattern, ...EMPTY_BAR],
  setPattern: (updater) => set((state) => ({ pattern: updater(state.pattern) })),
  loop: true,
  setLoop: (loop) => set({ loop }),
  mode: "auto",
  setMode: (mode) => set({ mode }),
  jump: null,
  requestJump: (jump) => set({ jump }),

  isPlaying: false,
  paused: false,
  position: null,
  savePosition: (position) => set({ position }),
  current: null,
  setCurrent: (current) => set({ current }),

  play: () =>
    set((state) => ({ isPlaying: true, paused: false, position: state.paused ? state.position : null })),
  pause: () => set({ isPlaying: false, paused: true }),
  stop: () => set({ isPlaying: false, paused: false, position: null, current: null, jump: null }),
  restart: () => set({ paused: false, position: null, current: null, jump: null }),
}));
