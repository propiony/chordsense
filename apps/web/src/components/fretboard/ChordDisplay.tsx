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
      className="ui-panel rounded-xl p-5"
      aria-live="polite"
    >
      <p className="text-xs font-medium tracking-wider text-subtle uppercase">
        Chord held
      </p>

      <p
        className={`ui-heading mt-2 truncate leading-tight ${
          best
            ? `${symbolSize(best.symbol)} text-accent`
            : "text-2xl text-ink-soft"
        }`}
        data-testid="chord-symbol"
      >
        {best?.symbol ?? (hasNotes ? fallback ?? "Unknown shape" : "—")}
      </p>

      <p className="mt-1 min-h-5 text-sm text-muted">
        {best?.fullName ?? (hasNotes ? (fallback ? "" : "No standard chord name") : "All strings muted")}
      </p>

      <dl className="mt-5 space-y-3 text-sm">
        <div className="flex items-center justify-between gap-3">
          <dt className="text-subtle">Notes</dt>
          <dd className="flex flex-wrap justify-end gap-1">
            {hasNotes
              ? noteNames.map((note) => (
                  <span
                    key={note}
                    className={`rounded-md px-2 py-0.5 font-mono text-xs ${
                      note === best?.root
                        ? "bg-accent/15 text-accent-strong"
                        : "bg-control text-ink-soft"
                    }`}
                  >
                    {note}
                  </span>
                ))
              : <span className="text-faint">none</span>}
          </dd>
        </div>

        <div className="flex items-center justify-between gap-3">
          <dt className="text-subtle">Bass</dt>
          <dd className="font-mono text-ink-soft">{bass ?? "—"}</dd>
        </div>

        <div className="flex items-center justify-between gap-3">
          <dt className="text-subtle">Shape</dt>
          <dd className="font-mono tracking-widest text-ink-soft">
            {tab.map((fret) => (fret === null ? "x" : fret)).join("")}
          </dd>
        </div>

        {alternatives.length > 0 && (
          <div className="flex items-start justify-between gap-3">
            <dt className="text-subtle">Also</dt>
            <dd className="text-right font-mono text-muted">
              {alternatives.map((alt) => alt.symbol).join(" · ")}
            </dd>
          </div>
        )}
      </dl>
    </div>
  );
}
