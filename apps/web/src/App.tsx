
import { Guitar, Music2, Sparkles } from "lucide-react";
import GuitarFretboard from "./components/fretboard/GuitarFretboard";
import SongPanel from "./components/songs/SongPanel";

function App() {
  return (
    <div className="min-h-screen bg-[#111318] text-gray-100">

      {/* Top navigation */}
      <header className="border-b border-[#292D36] bg-[#191C23]">
        <div className="mx-auto flex max-w-[1600px] items-center justify-between px-6 py-4">

          <div className="flex items-center gap-3">
            <div className="rounded-lg bg-orange-500/10 p-2">
              <Guitar className="h-6 w-6 text-orange-400" />
            </div>

            <div>
              <h1 className="text-xl font-bold tracking-tight">
                FretSense
              </h1>
              <p className="text-xs text-gray-500">
                See it. Understand it. Play it.
              </p>
            </div>
          </div>

          <div className="hidden items-center gap-2 text-sm text-gray-400 sm:flex">
            <Sparkles className="h-4 w-4 text-orange-400" />
            Your AI Guitar Learning Studio
          </div>

        </div>
      </header>

      {/* Main content */}
      <main className="mx-auto max-w-[1600px] px-6 py-10">

        <div className="mb-8">
          <div className="mb-2 flex items-center gap-2 text-sm text-orange-400">
            <Music2 className="h-4 w-4" />
            Chord Studio
          </div>

          <h2 className="text-3xl font-bold tracking-tight">
            Explore the fretboard
          </h2>

          <p className="mt-2 max-w-2xl text-gray-400">
            Experiment with finger positions and start
            understanding how guitar chords are constructed.
          </p>
        </div>

        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
          <GuitarFretboard />
          <SongPanel />
        </div>

      </main>
    </div>
  );
}

export default App;
