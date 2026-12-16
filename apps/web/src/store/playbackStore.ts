import { create } from "zustand";
import type { PracticeItem } from "../lib/music/practice";

/** A song being played through, chord by chord, in the strumming pattern. */
export interface PracticeSession {
  /** Which sheet started it, so only that sheet shows it as running. */
  owner: string;
  items: PracticeItem[];
}

/** Where a paused song picks up again: pattern step and chord progress. */
export interface PlayPosition {
  step: number;
  chordIndex: number;
  stepsIntoChord: number;
}

/** Eighth-note steps each chord lasts: half a bar, one bar or two bars. */
export const STEPS_PER_CHORD_OPTIONS = [
  { steps: 4, label: "½ bar" },
  { steps: 8, label: "1 bar" },
  { steps: 16, label: "2 bars" },
] as const;

interface PlaybackState {
  bpm: number;
  setBpm: (bpm: number) => void;
  isPlaying: boolean;
  /** Set while a song is practised; null when the pattern loops the held chord. */
  practice: PracticeSession | null;
  /** Index into practice.items of the chord sounding now. */
  practiceIndex: number | null;
  stepsPerChord: number;
  setStepsPerChord: (steps: number) => void;
  /** Loop the strumming pattern on whatever chord the fretboard holds. */
  playPattern: () => void;
  /** Play the song's chords one after another in the strumming pattern. */
  playPractice: (session: PracticeSession) => void;
  setPracticeIndex: (index: number) => void;
  /** Saved by the scheduler when a song is paused. */
  position: PlayPosition | null;
  savePosition: (position: PlayPosition) => void;
  /** Pause a song: keeps the session and where it was, so resume carries on. */
  pause: () => void;
  resume: () => void;
  stop: () => void;
}

/** Shared by the pattern builder (which runs the scheduler) and the song panel. */
export const usePlayback = create<PlaybackState>((set) => ({
  bpm: 90,
  setBpm: (bpm) => set({ bpm }),
  isPlaying: false,
  practice: null,
  practiceIndex: null,
  stepsPerChord: 8,
  setStepsPerChord: (stepsPerChord) => set({ stepsPerChord }),
  playPattern: () => set({ isPlaying: true, practice: null, practiceIndex: null, position: null }),
  playPractice: (practice) => set({ isPlaying: true, practice, practiceIndex: 0, position: null }),
  setPracticeIndex: (practiceIndex) => set({ practiceIndex }),
  position: null,
  savePosition: (position) => set({ position }),
  pause: () => set({ isPlaying: false }),
  resume: () => set({ isPlaying: true }),
  stop: () => set({ isPlaying: false, practice: null, practiceIndex: null, position: null }),
}));
