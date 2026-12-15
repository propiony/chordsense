import { midiToFrequency } from "../music/notes";

export type StrumDirection = "down" | "up";

export interface StrumNote {
  /** Index of the string from low E (0) to high e (5). */
  stringIndex: number;
  midi: number;
}

const SAMPLE_DURATION = 4; // seconds of audio rendered per note
const STRUM_SPREAD = 0.022; // seconds between adjacent strings in a strum

/**
 * Synthesised guitar engine.
 *
 * Each note is rendered once into an AudioBuffer using the Karplus–Strong
 * plucked-string algorithm and cached, so every string pluck is effectively
 * a sample playback. A strum schedules those samples a few milliseconds apart.
 */
class StrumEngine {
  private ctx: AudioContext | null = null;
  private output: GainNode | null = null;
  private samples = new Map<number, AudioBuffer>();
  /** Currently ringing voice per string — a string can only sound once. */
  private voices = new Map<number, { source: AudioBufferSourceNode; gain: GainNode }>();

  private ensureContext(): AudioContext {
    if (this.ctx) return this.ctx;

    const ctx = new AudioContext();

    // Light "guitar body" colouring: warm low-mid bump, tame the fizz, glue with a compressor.
    const body = ctx.createBiquadFilter();
    body.type = "peaking";
    body.frequency.value = 180;
    body.Q.value = 0.9;
    body.gain.value = 4;

    const presence = ctx.createBiquadFilter();
    presence.type = "peaking";
    presence.frequency.value = 2500;
    presence.Q.value = 1;
    presence.gain.value = 2;

    const lowpass = ctx.createBiquadFilter();
    lowpass.type = "lowpass";
    lowpass.frequency.value = 6000;

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -18;
    compressor.ratio.value = 3;

    const master = ctx.createGain();
    master.gain.value = 0.7;

    body.connect(presence).connect(lowpass).connect(compressor).connect(master).connect(ctx.destination);

    this.ctx = ctx;
    this.output = body;
    return ctx;
  }

  private getSample(midi: number): AudioBuffer {
    const cached = this.samples.get(midi);
    if (cached) return cached;
    const buffer = renderPluckedString(this.ensureContext(), midiToFrequency(midi));
    this.samples.set(midi, buffer);
    return buffer;
  }

  /** Render the samples for these notes ahead of time to avoid a hitch on first strum. */
  preload(midiNotes: number[]) {
    if (!this.ctx) return;
    midiNotes.forEach((midi) => this.getSample(midi));
  }

  /** Must be called from a user gesture the first time (browser autoplay policy). */
  async unlock() {
    const ctx = this.ensureContext();
    if (ctx.state === "suspended") await ctx.resume();
  }

  /** Current audio clock time in seconds (starts the audio context if needed). */
  now(): number {
    return this.ensureContext().currentTime;
  }

  /**
   * Strum the given notes. Returns the delay (seconds) applied to each string,
   * keyed by string index, so the UI can animate in sync.
   *
   * `when` schedules the strum on the audio clock (see `now()`), which keeps
   * strumming patterns in time; `accent` scales the loudness (1 = normal).
   */
  strum(
    notes: StrumNote[],
    direction: StrumDirection,
    { when, accent = 1 }: { when?: number; accent?: number } = {}
  ): Map<number, number> {
    const ctx = this.ensureContext();
    if (ctx.state === "suspended") void ctx.resume();

    const ordered = [...notes].sort((a, b) =>
      direction === "down" ? a.stringIndex - b.stringIndex : b.stringIndex - a.stringIndex
    );

    const delays = new Map<number, number>();
    const start = Math.max(when ?? 0, ctx.currentTime + 0.01);
    // Up strums are usually lighter and catch the treble strings hardest.
    const baseVelocity = (direction === "down" ? 0.9 : 0.7) * accent;

    ordered.forEach((note, order) => {
      const delay = order * STRUM_SPREAD * (0.85 + Math.random() * 0.3);
      const velocity = baseVelocity * (0.85 + Math.random() * 0.15);
      delays.set(note.stringIndex, delay);
      this.playNote(note, start + delay, velocity);
    });

    return delays;
  }

  /** Pluck a single string. */
  pluck(note: StrumNote) {
    const ctx = this.ensureContext();
    if (ctx.state === "suspended") void ctx.resume();
    this.playNote(note, ctx.currentTime + 0.005, 0.85);
  }

  /** Damp every ringing string (palm mute). */
  stopAll() {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.voices.forEach((voice) => this.release(voice, now));
    this.voices.clear();
  }

  private playNote(note: StrumNote, when: number, velocity: number) {
    const ctx = this.ctx!;
    const previous = this.voices.get(note.stringIndex);
    if (previous) this.release(previous, when);

    const source = ctx.createBufferSource();
    source.buffer = this.getSample(note.midi);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(velocity * 0.35, when);

    // Spread strings slightly across the stereo field, low strings left.
    const panner = ctx.createStereoPanner();
    panner.pan.value = (note.stringIndex - 2.5) * 0.08;

    source.connect(gain).connect(panner).connect(this.output!);
    source.start(when);

    const voice = { source, gain };
    this.voices.set(note.stringIndex, voice);
    source.onended = () => {
      if (this.voices.get(note.stringIndex) === voice) this.voices.delete(note.stringIndex);
      panner.disconnect();
    };
  }

  private release(voice: { source: AudioBufferSourceNode; gain: GainNode }, when: number) {
    const at = Math.max(when, this.ctx!.currentTime);
    voice.gain.gain.cancelScheduledValues(at);
    voice.gain.gain.setTargetAtTime(0, at, 0.015);
    try {
      voice.source.stop(at + 0.12);
    } catch {
      // already stopped
    }
  }
}

/**
 * Karplus–Strong plucked string with a fractional-delay allpass for accurate tuning,
 * a pick-position comb on the excitation and a frequency-dependent decay.
 */
export function renderPluckedString(ctx: BaseAudioContext, frequency: number): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.floor(sampleRate * SAMPLE_DURATION);
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const out = buffer.getChannelData(0);

  // Loop delay = N (delay line) + 0.5 (averaging filter) + d (allpass).
  const period = sampleRate / frequency;
  const N = Math.floor(period - 0.5 - 0.1);
  const d = period - 0.5 - N;
  const C = (1 - d) / (1 + d);

  // Excitation: filtered noise burst, then a comb to simulate picking ~1/8 along the string.
  const raw = new Float32Array(N);
  let lp = 0;
  for (let i = 0; i < N; i++) {
    lp += 0.55 * (Math.random() * 2 - 1 - lp);
    raw[i] = lp;
  }
  const pickOffset = Math.max(1, Math.round(N * 0.13));
  const line = new Float32Array(N);
  let mean = 0;
  for (let i = 0; i < N; i++) {
    line[i] = raw[i] - (i >= pickOffset ? raw[i - pickOffset] : 0);
    mean += line[i];
  }
  mean /= N;
  let peak = 0;
  for (let i = 0; i < N; i++) {
    line[i] -= mean; // remove DC
    peak = Math.max(peak, Math.abs(line[i]));
  }
  for (let i = 0; i < N; i++) line[i] /= peak || 1;

  // Low strings ring longer than high ones.
  const t60 = 2.2 + 2.5 * Math.max(0, Math.min(1, (400 - frequency) / 320));
  const loss = Math.pow(0.001, 1 / (t60 * frequency));

  let index = 0;
  let previous = 0;
  let apIn = 0;
  let apOut = 0;
  for (let n = 0; n < length; n++) {
    const current = line[index];
    out[n] = current;

    const averaged = loss * 0.5 * (current + previous);
    previous = current;

    const allpassed = C * averaged + apIn - C * apOut;
    apIn = averaged;
    apOut = allpassed;

    line[index] = allpassed;
    index = (index + 1) % N;
  }

  // Short fade-in avoids a click and a fade-out at the end of the buffer.
  const fadeIn = Math.floor(sampleRate * 0.002);
  for (let n = 0; n < fadeIn; n++) out[n] *= n / fadeIn;
  const fadeOut = Math.floor(sampleRate * 0.3);
  for (let n = 0; n < fadeOut; n++) out[length - 1 - n] *= n / fadeOut;

  return buffer;
}

export const strumEngine = new StrumEngine();
