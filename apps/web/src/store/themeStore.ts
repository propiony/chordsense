import { create } from "zustand";
import { persist } from "zustand/middleware";

export type ThemeId = "luthier" | "poster" | "desk";

export const THEMES: { id: ThemeId; name: string; tagline: string }[] = [
  { id: "luthier", name: "Luthier's Bench", tagline: "A workbench for learning chords" },
  { id: "poster", name: "Gig Poster", tagline: "Live tonight · one night only" },
  { id: "desk", name: "Mixing Desk", tagline: "Channel 01 · chord studio" },
];

interface ThemeState {
  theme: ThemeId;
  setTheme: (theme: ThemeId) => void;
}

/** The chosen theme is remembered in this browser across visits. */
export const useTheme = create<ThemeState>()(
  persist(
    (set) => ({
      theme: "luthier",
      setTheme: (theme) => set({ theme }),
    }),
    { name: "chordsense-theme" }
  )
);

/** Put the theme on <html> so the CSS variables for it apply everywhere. */
export function applyTheme(theme: ThemeId) {
  document.documentElement.dataset.theme = theme;
}
