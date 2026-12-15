import type { ChordAnalysis } from "../../lib/music/chordDetection";

interface ChordDisplayProps {
  analysis: ChordAnalysis;
  /** Fret per string from low E to high e; null = muted. */
  tab: (number | null)[];
}

/** Keep long symbols such as "Em7add11" or "Cmaj7/E" on one line. */
const symbolSize = (symbol: string) =>
  symbol.length <= 4 ? "text-5xl" : symbol.length <= 6 ? "text-4xl" : "text-3xl";

export default function ChordDisplay({ analysis, tab }: ChordDisplayProps) {
  const { best, alternatives, fallback, noteNames, bass } = analysis;
  const hasNotes = noteNames.length > 0;

  return (
    <div
      className="rounded-xl border border-[#303541] bg-[#191C23] p-5"
      aria-live="polite"
    >
      <p className="text-xs font-medium tracking-wider text-gray-500 uppercase">
        Chord held
      </p>

      <p
        className={`mt-2 truncate font-bold tracking-tight ${
          best
            ? `${symbolSize(best.symbol)} text-orange-400`
            : "text-2xl text-gray-300"
        }`}
        data-testid="chord-symbol"
      >
        {best?.symbol ?? (hasNotes ? fallback ?? "Unknown shape" : "—")}
      </p>

      <p className="mt-1 min-h-5 text-sm text-gray-400">
        {best?.fullName ?? (hasNotes ? (fallback ? "" : "No standard chord name") : "All strings muted")}
      </p>

      <dl className="mt-5 space-y-3 text-sm">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-gray-500">Notes</dt>
          <dd className="flex flex-wrap justify-end gap-1">
            {hasNotes
              ? noteNames.map((note) => (
                  <span
                    key={note}
                    className={`rounded-md px-2 py-0.5 font-mono text-xs ${
                      note === best?.root
                        ? "bg-orange-500/15 text-orange-300"
                        : "bg-[#292D36] text-gray-300"
                    }`}
                  >
                    {note}
                  </span>
                ))
              : <span className="text-gray-600">none</span>}
          </dd>
        </div>

        <div className="flex items-center justify-between gap-3">
          <dt className="text-gray-500">Bass</dt>
          <dd className="font-mono text-gray-300">{bass ?? "—"}</dd>
        </div>

        <div className="flex items-center justify-between gap-3">
          <dt className="text-gray-500">Shape</dt>
          <dd className="font-mono tracking-widest text-gray-300">
            {tab.map((fret) => (fret === null ? "x" : fret)).join("")}
          </dd>
        </div>

        {alternatives.length > 0 && (
          <div className="flex items-start justify-between gap-3">
            <dt className="text-gray-500">Also</dt>
            <dd className="text-right font-mono text-gray-400">
              {alternatives.map((alt) => alt.symbol).join(" · ")}
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}
