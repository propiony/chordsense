import { useState, type FormEvent } from "react";
import { Check, Plus } from "lucide-react";
import { buildChord, parseChordName } from "../../lib/music/chordBuilder";
import { CHORD_LIBRARY, type ChordShape } from "../../lib/music/chordLibrary";
import { useBoardStore } from "../../store/boardStore";
import { useCustomChords } from "../../store/customChordStore";

type Result =
  | { kind: "shown"; chord: ChordShape; source: "library" | "custom" | "generated" }
  | { kind: "error"; message: string };

/** Type any chord name, show it on the fretboard, and optionally keep it for this session. */
export default function ChordLookup() {
  const [input, setInput] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const loadChord = useBoardStore((state) => state.loadChord);
  const customChords = useCustomChords((state) => state.chords);
  const addCustom = useCustomChords((state) => state.add);

  const onShow = (event: FormEvent) => {
    event.preventDefault();
    const text = input.trim();
    if (!text) return;

    const parsed = parseChordName(text);
    const name = parsed?.name;
    const builtIn = CHORD_LIBRARY.find((chord) => chord.name === name);
    const custom = customChords.find((chord) => chord.name === name);
    const known = builtIn ?? custom;

    if (known) {
      loadChord(known);
      setResult({ kind: "shown", chord: known, source: builtIn ? "library" : "custom" });
      return;
    }

    const built = buildChord(text);
    if (!built.ok) {
      setResult({ kind: "error", message: built.error });
      return;
    }
    loadChord(built.chord);
    setResult({ kind: "shown", chord: built.chord, source: "generated" });
  };

  const isSaved =
    result?.kind === "shown" &&
    (result.source !== "generated" || customChords.some((c) => c.name === result.chord.name));

  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <form onSubmit={onShow} className="flex gap-2">
        <label className="sr-only" htmlFor="chord-lookup">
          Chord name
        </label>
        <input
          id="chord-lookup"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          placeholder="Type a chord, e.g. Cadd9"
          autoComplete="off"
          spellCheck={false}
          className="w-52 rounded-lg border border-[#414653] bg-[#20242D] px-3 py-1.5 font-mono text-sm text-gray-100 placeholder:font-sans placeholder:text-gray-600 focus:border-orange-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!input.trim()}
          className="cursor-pointer rounded-lg bg-orange-500 px-3 py-1.5 text-sm font-semibold text-[#111318] transition hover:bg-orange-400 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Show on fretboard
        </button>
      </form>

      {result?.kind === "error" && (
        <p className="text-sm text-red-300" role="alert">
          {result.message}
        </p>
      )}

      {result?.kind === "shown" && (
        <div className="flex flex-wrap items-center gap-2 text-sm" role="status">
          <span className="text-gray-400">
            <span className="font-semibold text-gray-200">{result.chord.name}</span>{" "}
            <span className="font-mono text-gray-500">{result.chord.shape}</span>
          </span>

          {isSaved ? (
            <span className="flex items-center gap-1 text-xs text-green-400">
              <Check className="h-3.5 w-3.5" />
              {result.source === "library" ? "Already in the chord library" : "In your custom chords"}
            </span>
          ) : (
            <button
              onClick={() => addCustom(result.chord)}
              className="flex cursor-pointer items-center gap-1 rounded-md border border-[#414653] px-2 py-1 text-xs text-gray-300 transition hover:border-orange-400 hover:text-orange-400"
            >
              <Plus className="h-3.5 w-3.5" />
              Add to custom chords
            </button>
          )}
        </div>
      )}
    </div>
  );
}
