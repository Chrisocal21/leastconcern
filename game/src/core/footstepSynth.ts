/**
 * Placeholder footstep sounds, made in code until real recordings exist. A file
 * at public/assets/audio/step_<ground>.ogg replaces any of them automatically.
 *
 * The recipes come from Ocean Drive's src/audio/footsteps.js (MIT, see
 * game/licenses/ocean-drive-LICENSE.txt): a heel strike, then a softer toe
 * roll-off, each built from filtered noise, crackle and short low thumps, with
 * every number a little random. Theirs run live in the browser's audio graph;
 * ours are worked out sample by sample once (a few versions per ground) and
 * kept, like our other placeholders. Dirt is ours, between grass and sand.
 */
export type StepGround = 'grass' | 'dirt' | 'sand' | 'rock' | 'wood' | 'water';

/** Loudest 0.1 s of every step lands here, so short clicks and long scuffs sound equally loud. */
const TARGET_RMS = 0.016;
const MAX_SECONDS = 0.7;

const rr = (a: number, b: number) => a + Math.random() * (b - a);

type FilterType = 'lowpass' | 'highpass' | 'bandpass';
interface FilterSpec { type: FilterType; freq: number; q?: number; to?: number; from?: number; over?: number }
type Noise = 'white' | 'pink' | 'brown' | 'crackle';

/** A filter spec; `to` sweeps the frequency to that value from `from` s to `from + over` s into the layer. */
const f = (type: FilterType, freq: number, q = 0.707, sweep?: { to: number; from?: number; over: number }): FilterSpec =>
  ({ type, freq, q, ...sweep });

class Mix {
  readonly out: Float32Array<ArrayBuffer>;
  private end = 0;
  constructor(readonly rate: number) {
    this.out = new Float32Array(Math.ceil(MAX_SECONDS * rate));
  }

  /** Filtered noise with a quick attack `a` and a decay of about `d` seconds. */
  burst(t: number, noise: Noise, filters: FilterSpec[], peak: number, a: number, d: number, into = this.out): void {
    const start = Math.floor(t * this.rate);
    const len = Math.floor((a + d * 1.5) * this.rate);
    const chain = filters.map((s) => new Biquad(s, this.rate));
    const src = makeNoise(noise);
    const tau = d / 3;
    for (let i = 0; i < len && start + i < into.length; i++) {
      const lt = i / this.rate;
      let x = src();
      for (const c of chain) x = c.run(x, lt);
      const env = lt < a ? lt / a : Math.exp(-(lt - a) / tau);
      into[start + i] += x * env * peak;
    }
    this.end = Math.max(this.end, start + len);
  }

  /** A short tone gliding from f0 to f1: the low "thump" of a heel. */
  tone(t: number, f0: number, f1: number, peak: number, a: number, d: number, wave: 'sine' | 'triangle', into = this.out): void {
    const start = Math.floor(t * this.rate);
    const len = Math.floor((a + d * 1.5) * this.rate);
    const tau = d / 3;
    let phase = 0;
    for (let i = 0; i < len && start + i < into.length; i++) {
      const lt = i / this.rate;
      const fr = f0 * Math.pow(f1 / f0, Math.min(1, lt / (a + d)));
      phase += fr / this.rate;
      const p = phase % 1;
      const x = wave === 'sine' ? Math.sin(2 * Math.PI * p) : 1 - 4 * Math.abs(p - 0.5);
      const env = lt < a ? lt / a : Math.exp(-(lt - a) / tau);
      into[start + i] += x * env * peak;
    }
    this.end = Math.max(this.end, start + len);
  }

  /** Mix `src` in, plus one copy `delay` seconds later: the hollow sound of boards over air. */
  addWithEcho(src: Float32Array, delay: number, gain: number): void {
    const k = Math.floor(delay * this.rate);
    for (let i = 0; i < this.out.length; i++) {
      this.out[i] += src[i] + (i >= k ? src[i - k] * gain : 0);
    }
    this.end = Math.min(this.out.length, this.end + k);
  }

  /** Trimmed and scaled so every ground plays at about the same loudness. */
  finish(): Float32Array<ArrayBuffer> {
    const data = this.out.slice(0, Math.max(1, this.end));
    const win = Math.floor(0.1 * this.rate);
    let sum = 0;
    let loudest = 0;
    for (let i = 0; i < data.length; i++) {
      sum += data[i] * data[i];
      if (i >= win) sum -= data[i - win] * data[i - win];
      loudest = Math.max(loudest, sum);
    }
    const rms = Math.sqrt(loudest / win);
    const k = rms > 0 ? TARGET_RMS / rms : 1;
    for (let i = 0; i < data.length; i++) data[i] *= k;
    // Fade the very end so trimming never clicks.
    const fade = Math.min(data.length, Math.floor(0.01 * this.rate));
    for (let i = 0; i < fade; i++) data[data.length - 1 - i] *= i / fade;
    return data;
  }
}

/** One filter (the standard "biquad" recipe), with an optional frequency sweep. */
class Biquad {
  private b0 = 0; private b1 = 0; private b2 = 0; private a1 = 0; private a2 = 0;
  private x1 = 0; private x2 = 0; private y1 = 0; private y2 = 0;
  private n = 0;
  constructor(private s: FilterSpec, private rate: number) {
    this.set(s.freq);
  }

  run(x: number, t: number): number {
    const s = this.s;
    if (s.to !== undefined && this.n++ % 32 === 0) {
      const u = Math.min(1, Math.max(0, (t - (s.from ?? 0)) / (s.over ?? 1)));
      this.set(s.freq * Math.pow(s.to / s.freq, u));
    }
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1; this.x1 = x;
    this.y2 = this.y1; this.y1 = y;
    return y;
  }

  private set(freq: number): void {
    const w = (2 * Math.PI * Math.min(freq, this.rate * 0.45)) / this.rate;
    const cos = Math.cos(w);
    const alpha = Math.sin(w) / (2 * (this.s.q ?? 0.707));
    let b0: number, b1: number, b2: number;
    if (this.s.type === 'lowpass') { b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = b0; }
    else if (this.s.type === 'highpass') { b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = b0; }
    else { b0 = alpha; b1 = 0; b2 = -alpha; }
    const a0 = 1 + alpha;
    this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0;
    this.a1 = (-2 * cos) / a0; this.a2 = (1 - alpha) / a0;
  }
}

function makeNoise(kind: Noise): () => number {
  const w = () => Math.random() * 2 - 1;
  if (kind === 'white') return w;
  if (kind === 'crackle') return () => (Math.random() < 0.08 ? w() * 2.5 : 0); // dense tiny clicks: grit
  if (kind === 'brown') {
    let b = 0;
    return () => { b = (b + 0.02 * w()) / 1.02; return b * 3.5; };
  }
  let p0 = 0, p1 = 0, p2 = 0; // pink: softer highs than white
  return () => {
    const x = w();
    p0 = 0.99765 * p0 + x * 0.099046;
    p1 = 0.963 * p1 + x * 0.2965164;
    p2 = 0.57 * p2 + x * 1.0526913;
    return (p0 + p1 + p2 + x * 0.1848) * 0.2;
  };
}

const RECIPES: Record<StepGround, (m: Mix, v: number) => void> = {
  grass(m, v) {
    m.burst(0, 'white', [f('bandpass', rr(3000, 5000), 0.6)], 0.16 * v, rr(0.025, 0.04), rr(0.1, 0.15));
    m.burst(0, 'crackle', [f('highpass', rr(2000, 3000))], 0.35 * v, 0.02, 0.1);
    m.burst(0, 'brown', [f('lowpass', 200)], 0.4 * v, 0.01, 0.07);
    m.burst(rr(0.07, 0.1), 'white', [f('bandpass', rr(3500, 6000), 0.7)], 0.08 * v, 0.02, 0.08);
  },
  // Ours: a dull pat with a little grit, then a quieter scuff.
  dirt(m, v) {
    m.burst(0, 'brown', [f('lowpass', rr(260, 340))], 0.55 * v, 0.008, 0.08);
    m.burst(0, 'crackle', [f('bandpass', rr(1000, 1700), 1)], 0.5 * v, 0.01, rr(0.07, 0.1));
    m.burst(0, 'white', [f('bandpass', rr(2500, 3500), 0.8)], 0.06 * v, 0.01, 0.06);
    m.burst(rr(0.07, 0.1), 'crackle', [f('bandpass', rr(1400, 2000), 1)], 0.25 * v, 0.012, 0.06);
  },
  sand(m, v) {
    const a = rr(0.02, 0.04), d = rr(0.13, 0.2);
    m.burst(0, 'crackle', [f('bandpass', rr(1300, 2300), 0.9)], 0.9 * v, a, d);
    m.burst(0, 'white', [f('bandpass', rr(3500, 5500), 0.8)], 0.08 * v, a, d * 0.8);
    m.burst(0, 'brown', [f('lowpass', 260)], 0.45 * v, 0.012, 0.09);
    if (Math.random() < 0.35) { const s = rr(650, 1000); m.tone(a * 0.6, s, s * rr(1.05, 1.2), 0.02 * v, 0.02, 0.06, 'triangle'); }
    m.burst(rr(0.07, 0.11), 'crackle', [f('bandpass', rr(1800, 2800), 1)], 0.45 * v, 0.015, rr(0.08, 0.12));
  },
  // Their "pavement": a hard heel click and thump, then the toe.
  rock(m, v) {
    m.burst(0, 'white', [f('bandpass', rr(2200, 3800), 1.3)], 0.35 * v * rr(0.8, 1.2), 0.0008, 0.02);
    m.tone(0, rr(95, 130), rr(60, 75), 0.4 * v, 0.002, 0.05, 'sine');
    m.burst(0, 'pink', [f('bandpass', rr(700, 1100), 1.1)], 0.35 * v, 0.001, 0.035);
    m.burst(0.002, 'crackle', [f('highpass', rr(2200, 3200))], 0.35 * v, 0.004, rr(0.05, 0.09));
    const tt = rr(0.06, 0.1);
    m.burst(tt, 'white', [f('bandpass', rr(3000, 5200), 1.5)], 0.28 * v * rr(0.7, 1.2), 0.0008, 0.014);
    m.burst(tt, 'pink', [f('bandpass', rr(1100, 1600), 1.2)], 0.18 * v, 0.001, 0.025);
    m.burst(tt, 'crackle', [f('highpass', 2800)], 0.2 * v, 0.003, 0.05);
  },
  // Two knocks that ring at a board's own pitches, with a hollow echo under them.
  wood(m, v) {
    const hollow = new Float32Array(m.out.length);
    const knock = (tt: number, scale: number) => {
      const f1 = rr(130, 175);
      for (const [mult, q, g, dec] of [[1, 14, 1.5, 0.18], [2.32, 11, 0.9, 0.12], [3.87, 8, 0.55, 0.08]]) {
        m.burst(tt, 'pink', [f('bandpass', f1 * mult * rr(0.97, 1.03), q)], g * v * scale, 0.001, dec, hollow);
      }
      m.tone(tt, rr(95, 120), rr(70, 85), 0.3 * v * scale, 0.002, 0.1, 'sine', hollow);
      m.burst(tt, 'white', [f('bandpass', 2800, 1.2)], 0.3 * v * scale, 0.0008, 0.012);
    };
    knock(0, 1);
    knock(rr(0.06, 0.09), 0.45);
    m.addWithEcho(hollow, rr(0.009, 0.014), 0.35);
  },
  // Their "splash", at ankle depth: a wet slap, water sloshing off, fizzing foam.
  water(m, v) {
    m.burst(0, 'brown', [f('lowpass', rr(260, 360), 0.8)], 0.45 * v, 0.004, 0.08);
    m.burst(0, 'pink', [f('bandpass', rr(500, 800), 1.2)], 0.7 * v, 0.006, rr(0.12, 0.2));
    m.burst(0.03, 'white', [f('bandpass', rr(900, 1300), 2.5, { to: rr(400, 600), over: 0.27 })], 0.35 * v, 0.03, rr(0.2, 0.3));
    m.burst(0.05, 'crackle', [f('highpass', rr(2500, 3500))], 0.5 * v, 0.03, rr(0.25, 0.4));
    for (let i = 0; i < 3; i++) { const b = rr(700, 1600); m.tone(rr(0.04, 0.2), b, b * 1.6, 0.04 * v, 0.002, 0.03, 'sine'); }
  },
};

/** One version of a step on this ground, as raw samples (mono). */
export function synthStep(ground: StepGround, sampleRate: number): Float32Array<ArrayBuffer> {
  const m = new Mix(sampleRate);
  RECIPES[ground](m, rr(0.8, 1.1));
  return m.finish();
}
