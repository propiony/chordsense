import { shapeToFrets } from "../../lib/music/chordLibrary";

const STRING_GAP = 12;
const FRET_GAP = 13;
const LEFT = 6;
const TOP = 16;

/**
 * A small chord box in the usual chart orientation: low E on the left,
 * the nut on top, × for a muted string and ○ for an open one.
 */
export default function ChordDiagram({ shape, className = "" }: { shape: string; className?: string }) {
  const frets = shapeToFrets(shape);
  const fretCount = Math.max(4, ...frets.map((fret) => fret ?? 0));
  const width = LEFT * 2 + STRING_GAP * 5;
  const height = TOP + FRET_GAP * fretCount + 4;
  const bottom = TOP + FRET_GAP * fretCount;

  return (
    <svg
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      className={className}
      aria-hidden="true"
    >
      {Array.from({ length: fretCount + 1 }, (_, index) => (
        <line
          key={`fret-${index}`}
          x1={LEFT}
          x2={LEFT + STRING_GAP * 5}
          y1={TOP + index * FRET_GAP}
          y2={TOP + index * FRET_GAP}
          className={index === 0 ? "stroke-ink" : "stroke-edge-strong"}
          strokeWidth={index === 0 ? 3 : 1}
        />
      ))}
      {frets.map((_, index) => (
        <line
          key={`string-${index}`}
          x1={LEFT + index * STRING_GAP}
          x2={LEFT + index * STRING_GAP}
          y1={TOP}
          y2={bottom}
          className="stroke-edge-strong"
          strokeWidth={1}
        />
      ))}
      {frets.map((fret, index) => {
        const x = LEFT + index * STRING_GAP;
        if (fret === null) {
          return (
            <text key={`mark-${index}`} x={x} y={TOP - 5} textAnchor="middle" className="fill-muted text-[10px]">
              ×
            </text>
          );
        }
        if (fret === 0) {
          return (
            <circle key={`mark-${index}`} cx={x} cy={TOP - 8} r={3} fill="none" className="stroke-muted" strokeWidth={1.2} />
          );
        }
        return (
          <circle key={`dot-${index}`} cx={x} cy={TOP + (fret - 0.5) * FRET_GAP} r={4.5} className="fill-accent" />
        );
      })}
    </svg>
  );
}
