
export type GuitarString = 1 | 2 | 3 | 4 | 5 | 6;

export type Finger = "index" | "middle" | "ring" | "pinky";

export interface FingerPosition {
  string: GuitarString;
  fret: number;
  finger: Finger;
}
