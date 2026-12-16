import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

interface UiState {
  libraryOpen: boolean;
  setLibraryOpen: (open: boolean) => void;
  helpOpen: boolean;
  setHelpOpen: (open: boolean) => void;
  /** The welcome strip shows until it is dismissed, then never again in this browser. */
  welcomeDismissed: boolean;
  setWelcomeDismissed: (dismissed: boolean) => void;
  /** Bumped to ask the song panel to load the example sheet. */
  exampleSheetRequest: number;
  requestExampleSheet: () => void;
}

/** Panels and requests that more than one part of the page can open. */
export const useUi = create<UiState>()(
  persist(
    (set) => ({
      libraryOpen: false,
      setLibraryOpen: (libraryOpen) => set({ libraryOpen }),
      helpOpen: false,
      setHelpOpen: (helpOpen) => set({ helpOpen }),
      welcomeDismissed: false,
      setWelcomeDismissed: (welcomeDismissed) => set({ welcomeDismissed }),
      exampleSheetRequest: 0,
      requestExampleSheet: () => set((state) => ({ exampleSheetRequest: state.exampleSheetRequest + 1 })),
    }),
    {
      name: "chordsense-ui",
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ welcomeDismissed: state.welcomeDismissed }),
    }
  )
);
