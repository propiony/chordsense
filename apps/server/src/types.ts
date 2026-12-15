/** API response shapes. Mirrored in apps/web/src/types/song.ts. */

export interface SongSearchResult {
  id: number;
  song: string;
  artist: string;
  type: string;
  version: number;
  rating: number;
  votes: number;
  /** Page on Ultimate Guitar; also the key for /api/tab. */
  url: string;
}

export interface ChordMark {
  name: string;
  /** Column (0-based) where the chord name starts in the line text. */
  col: number;
}

export type SheetLine =
  | { kind: "section"; label: string }
  | { kind: "chords"; text: string; chords: ChordMark[] }
  | { kind: "text"; text: string }
  | { kind: "blank" };

export interface SongSheet {
  song: string;
  artist: string;
  key: string | null;
  capo: number | null;
  tuning: string | null;
  difficulty: string | null;
  /** Unique chords in order of first appearance. */
  chords: string[];
  lines: SheetLine[];
  url: string;
}
