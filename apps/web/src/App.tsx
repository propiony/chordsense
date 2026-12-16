import { useEffect } from "react";
import { CircleHelp } from "lucide-react";
import GuitarFretboard from "./components/fretboard/GuitarFretboard";
import PlayerDock from "./components/player/PlayerDock";
import HelpDrawer from "./components/help/HelpDrawer";
import WelcomeStrip from "./components/help/WelcomeStrip";
import SongPanel from "./components/songs/SongPanel";
import ThemeSwitcher from "./components/ThemeSwitcher";
import { applyTheme, THEMES, useTheme } from "./store/themeStore";
import { useUi } from "./store/uiStore";

function App() {
  const theme = useTheme((state) => state.theme);
  const tagline = THEMES.find((option) => option.id === theme)?.tagline;

  useEffect(() => applyTheme(theme), [theme]);

  return (
    <div className="min-h-screen bg-page text-ink">

      {/* Top navigation */}
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-[1600px] flex-wrap items-center gap-4 px-6 py-5">
          <div className="order-first flex min-w-0 flex-1 flex-wrap items-baseline gap-x-4 gap-y-1">
            <h1 className="ui-heading text-4xl leading-none text-ink">
              Chord<span className="text-accent">Sense</span>
            </h1>
            <p className="text-sm text-muted">{tagline}</p>
          </div>

          <ThemeSwitcher />
          <button
            onClick={() => useUi.getState().setHelpOpen(true)}
            aria-label="Help"
            title="Help (?)"
            className="order-first flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-edge text-ink-soft transition hover:border-accent hover:text-accent sm:order-none"
            data-testid="open-help"
          >
            <CircleHelp className="h-5 w-5" />
          </button>
        </div>
      </header>

      {/* Main content */}
      {/* Bottom padding keeps the end of the page clear of the player. */}
      <main className="mx-auto max-w-[1600px] px-6 pt-8 pb-48 lg:pb-32">

        <div className="mb-8">
          <p className="mb-1 text-xs font-semibold tracking-widest text-accent uppercase">
            Chord Studio
          </p>

          <h2 className="ui-heading text-3xl text-ink">
            Explore the fretboard
          </h2>

          <p className="mt-2 max-w-2xl text-muted">
            Experiment with finger positions and start
            understanding how guitar chords are constructed.
          </p>
        </div>

        <WelcomeStrip />

        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
          <GuitarFretboard />
          <SongPanel />
        </div>

      </main>

      <PlayerDock />
      <HelpDrawer />
    </div>
  );
}

export default App;
