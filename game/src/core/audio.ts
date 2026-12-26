/**
 * Audio system (SOUNDS.md): every sound has an ID matching a filename in
 * `public/assets/audio/<id>.ogg`. If the file exists it is used; until the
 * custom recordings land, a PROCEDURAL placeholder is synthesized per ID so
 * the game is never silent. Variants (`<id>_1.ogg`...) are picked randomly
 * when present. Master volume lives in Settings.
 *
 * One-shots: play(id). One-shots from a place: playAt(id, pos). Loops: setLoop(id, on, volume) — idempotent per frame.
 */

import { synthStep, type StepGround } from './footstepSynth';

export type SoundId =
  // ambience & fire
  | 'amb_waves' | 'wave_crash' | 'amb_day_cicadas' | 'amb_night' | 'amb_rain' | 'campfire_loop' | 'torch_loop' | 'fire_light'
  // player
  | 'step_grass' | 'step_dirt' | 'step_sand' | 'step_rock' | 'step_wood' | 'step_water'
  | 'hurt' | 'death' | 'eat' | 'drink' | 'sleep' | 'morning' | 'bandage_use'
  // harvesting & combat
  | 'chop_wood' | 'tree_fall' | 'hit_stone' | 'bush_rustle' | 'pickup' | 'swing'
  | 'bow_draw' | 'bow_release' | 'shield_block' | 'animal_die' | 'wolf_howl'
  // backpack & crafting
  | 'backpack_open' | 'backpack_close' | 'craft_done' | 'level_up'
  // fishing
  | 'fish_cast' | 'fish_plop' | 'fish_splash'
  // building
  | 'build_place' | 'door_open' | 'door_close' | 'chest_open' | 'chest_close'
  | 'repair' | 'structure_hit' | 'structure_break' | 'demolish'
  // hollows & story beats
  | 'hollow_whisper' | 'hollow_dissolve' | 'raid_start';

type StepSound = Extract<SoundId, `step_${string}`>;
const isStep = (id: SoundId): id is StepSound => id.startsWith('step_');
/** Placeholder footsteps come in a few versions each, so two steps in a row never match exactly. */
const STEP_VERSIONS = 3;

const AUDIO_BASE = '/assets/audio';
/**
 * Ambience loops are the one place a synthetic placeholder hurts more than it
 * helps: they play CONSTANTLY, so any artificial hiss/buzz becomes the sound of
 * the game. These ids stay SILENT until a real recording exists in
 * `public/assets/audio/` — then they fade in automatically. One-shots keep
 * their placeholders (short, informative, and never repeat for minutes).
 */
const FILE_ONLY_LOOPS = new Set<SoundId>(['amb_waves', 'amb_day_cicadas', 'amb_night']);
/**
 * One-shots that stay silent until a real recording exists (Chris, Dec 26):
 * the made-in-code footsteps and bush rustle sounded like rustling all the
 * time, and the game should be calm to listen to. A file in
 * public/assets/audio/ (step_grass.ogg and so on) turns each one back on.
 */
/**
 * Every hands-on action makes the same soft pickup click, the one used for
 * picking up stones and sticks (Chris, Dec 26: "lets not make everything
 * different"). Supply cases, chests, chopping, crafting, building, eating,
 * the backpack and fishing all share it. Kept until Chris picks real sounds.
 */
const ONE_SOUND = new Set<SoundId>([
  'chest_open', 'chest_close', 'chop_wood', 'hit_stone', 'craft_done', 'build_place',
  'door_open', 'door_close', 'demolish', 'repair', 'eat', 'drink', 'bandage_use',
  'fire_light', 'backpack_open', 'backpack_close', 'fish_cast', 'fish_plop', 'fish_splash',
]);
/** Recordings that are not .ogg (credited in CREDITS.md). */
const FILE_EXT: Partial<Record<SoundId, 'mp3' | 'flac'>> = { amb_night: 'mp3', wave_crash: 'flac' };
const FILE_ONLY_ONESHOTS = new Set<SoundId>([
  'step_grass', 'step_dirt', 'step_sand', 'step_rock', 'step_wood', 'step_water', 'bush_rustle', 'wave_crash',
]);
/** Seconds to fade a loop in/out — abrupt starts/stops read as bugs. */
const LOOP_FADE = 1.5;
/** Minimum ms between two plays of the SAME id (burst loot → one pickup). */
const REPLAY_GUARD_MS = 90;

export class AudioSystem {
  private ctx = new AudioContext();
  private master = this.ctx.createGain();
  private files = new Map<string, AudioBuffer[] | 'missing' | 'loading'>();
  private synths = new Map<string, AudioBuffer>();
  private loops = new Map<string, { src: AudioBufferSourceNode; gain: GainNode; id: SoundId }>();
  private lastPlay = new Map<string, number>();

  constructor(volume: number) {
    this.master.gain.value = volume;
    this.master.connect(this.ctx.destination);
    // Browsers start the context suspended until a user gesture.
    const resume = () => {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
    };
    window.addEventListener('pointerdown', resume);
    window.addEventListener('keydown', resume);
  }

  setVolume(v: number): void {
    this.master.gain.value = v;
  }

  /**
   * Silenced for now: the arm-swing whoosh would double up with the harvest
   * click, and the level-up, morning and tree-fall placeholders broke the
   * calm (Chris, Dec 26).
   */
  private static readonly PAUSED = new Set<SoundId>(['swing', 'level_up', 'morning', 'sleep', 'tree_fall']);

  play(id: SoundId, volume = 1, rate = 1): void {
    if (AudioSystem.PAUSED.has(id)) return;
    if (ONE_SOUND.has(id)) {
      id = 'pickup';
      volume = Math.min(volume, 0.7);
    }
    const now = performance.now();
    if (now - (this.lastPlay.get(id) ?? -1e9) < REPLAY_GUARD_MS) return;
    this.lastPlay.set(id, now);
    const buf = this.bufferFor(id, FILE_ONLY_ONESHOTS.has(id));
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    src.connect(gain).connect(this.master);
    src.start();
  }

  /**
   * Where the ears are. Call once a frame with the camera's position and the
   * way it faces, so playAt() sounds land on the correct side.
   */
  setListener(x: number, y: number, z: number, fx: number, fy: number, fz: number): void {
    const l = this.ctx.listener;
    if (l.positionX) {
      const t = this.ctx.currentTime;
      l.positionX.setValueAtTime(x, t);
      l.positionY.setValueAtTime(y, t);
      l.positionZ.setValueAtTime(z, t);
      l.forwardX.setValueAtTime(fx, t);
      l.forwardY.setValueAtTime(fy, t);
      l.forwardZ.setValueAtTime(fz, t);
      l.upX.setValueAtTime(0, t);
      l.upY.setValueAtTime(1, t);
      l.upZ.setValueAtTime(0, t);
    } else {
      // Older browsers (some Firefox builds) only have the method form.
      l.setPosition(x, y, z);
      l.setOrientation(fx, fy, fz, 0, 1, 0);
    }
    this.ear.x = x; this.ear.y = y; this.ear.z = z;
  }

  /** Last listener position, for the distance check and the air filter. */
  private ear = { x: 0, y: 0, z: 0 };

  /**
   * A one-shot that comes FROM a place in the world: louder on the side it is
   * on, quieter and duller the further away it is.
   * Idea from Ocean Drive's src/audio/spatial.js (MIT, see game/licenses/ocean-drive-LICENSE.txt):
   * the browser's own 3D panner, plus a low-pass filter that closes with distance
   * ("air absorption": far sounds lose their high notes). Their reverb send is not used.
   * ref: metres within which it plays at full volume (it halves at twice that).
   */
  playAt(id: SoundId, at: { x: number; y: number; z: number }, volume = 1, rate = 1, ref = 5): void {
    if (AudioSystem.PAUSED.has(id)) return;
    const d = Math.hypot(at.x - this.ear.x, at.y - this.ear.y, at.z - this.ear.z);
    if (d > ref * 40) return; // under 1/40 volume: not worth the nodes
    const now = performance.now();
    if (now - (this.lastPlay.get(id) ?? -1e9) < REPLAY_GUARD_MS) return;
    this.lastPlay.set(id, now);
    const buf = this.bufferFor(id, FILE_ONLY_ONESHOTS.has(id));
    if (!buf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = rate * (0.94 + Math.random() * 0.12);
    const gain = this.ctx.createGain();
    gain.gain.value = volume;
    // Air absorption: fixed for the length of a short one-shot.
    const cutoff = Math.min(20000, Math.max(150, 20000 / (1 + d / 25)));
    const air = new BiquadFilterNode(this.ctx, { type: 'lowpass', frequency: cutoff, Q: 0.5 });
    const panner = new PannerNode(this.ctx, {
      panningModel: 'HRTF',
      distanceModel: 'inverse',
      refDistance: ref,
      rolloffFactor: 1,
      maxDistance: 10000,
      positionX: at.x,
      positionY: at.y,
      positionZ: at.z,
    });
    src.connect(gain).connect(air).connect(panner).connect(this.master);
    src.onended = () => {
      src.disconnect(); gain.disconnect(); air.disconnect(); panner.disconnect();
    };
    src.start();
  }

  /** Idempotent loop control — call every frame with the desired state. */
  setLoop(id: SoundId, on: boolean, volume = 1): void {
    const running = this.loops.get(id);
    if (!on) {
      if (running) this.stopLoop(id, running);
      return;
    }
    if (running) {
      // Ramp rather than jump: volume changes mid-loop (fire distance) glide.
      running.gain.gain.cancelScheduledValues(this.ctx.currentTime);
      running.gain.gain.linearRampToValueAtTime(volume, this.ctx.currentTime + 0.25);
      return;
    }
    const buf = this.bufferFor(id, FILE_ONLY_LOOPS.has(id));
    if (!buf) return; // ambience with no recording yet — stay silent
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    // An mp3 carries a few ms of silence at each end: loop only the sound, so there is no gap.
    const [start, end] = audibleRange(buf);
    src.loopStart = start;
    src.loopEnd = end;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0, this.ctx.currentTime);
    gain.gain.linearRampToValueAtTime(volume, this.ctx.currentTime + LOOP_FADE);
    src.connect(gain).connect(this.master);
    src.start(0, start);
    this.loops.set(id, { src, gain, id });
  }

  /** Fade a loop out and free it; the map entry goes immediately. */
  private stopLoop(id: SoundId, running: { src: AudioBufferSourceNode; gain: GainNode }): void {
    const t = this.ctx.currentTime;
    running.gain.gain.cancelScheduledValues(t);
    running.gain.gain.setValueAtTime(running.gain.gain.value, t);
    running.gain.gain.linearRampToValueAtTime(0, t + LOOP_FADE);
    running.src.stop(t + LOOP_FADE + 0.05);
    this.loops.delete(id);
  }

  /** Make the placeholder versions of these sounds now, so the first play never stutters a frame. */
  prepare(ids: SoundId[]): void {
    for (const id of ids) {
      if (FILE_ONLY_ONESHOTS.has(id)) continue; // never played as a placeholder
      const n = isStep(id) ? STEP_VERSIONS : 1;
      for (let v = 0; v < n; v++) {
        const key = n > 1 ? `${id}#${v}` : id;
        if (!this.synths.has(key)) this.synths.set(key, this.synthesize(id));
      }
    }
  }

  // ---------- buffer resolution: file → synth fallback ----------

  private bufferFor(id: SoundId, fileOnly = false): AudioBuffer | null {
    const state = this.files.get(id);
    if (Array.isArray(state) && state.length > 0) {
      return state[Math.floor(Math.random() * state.length)];
    }
    if (state === undefined) this.tryLoadFiles(id); // kick off once, play synth now
    if (fileOnly) return null;
    const key = isStep(id) ? `${id}#${Math.floor(Math.random() * STEP_VERSIONS)}` : id;
    let synth = this.synths.get(key);
    if (!synth) {
      synth = this.synthesize(id);
      this.synths.set(key, synth);
    }
    return synth;
  }

  private async tryLoadFiles(id: SoundId): Promise<void> {
    this.files.set(id, 'loading');
    const found: AudioBuffer[] = [];
    for (const name of [id, `${id}_1`, `${id}_2`, `${id}_3`]) {
      try {
        const res = await fetch(`${AUDIO_BASE}/${name}.${FILE_EXT[id] ?? 'ogg'}`);
        if (!res.ok) continue;
        const type = res.headers.get('content-type') ?? '';
        if (type.includes('text/html')) continue; // SPA fallback page, not audio
        found.push(await this.ctx.decodeAudioData(await res.arrayBuffer()));
      } catch {
        /* missing or undecodable — fall through to synth */
      }
    }
    this.files.set(id, found.length > 0 ? found : 'missing');
    // Hot-swap: a loop already running on its synth placeholder restarts on
    // the real recording — always-on loops (waves) would otherwise never
    // pick the file up.
    const running = this.loops.get(id);
    if (found.length > 0 && running) {
      const volume = running.gain.gain.value;
      this.stopLoop(id, running); // crossfades: old fades out while the file fades in
      this.setLoop(id, true, volume);
    }
  }

  // ---------- procedural placeholders ----------

  private synthesize(id: SoundId): AudioBuffer {
    if (isStep(id)) {
      const data = synthStep(id.slice(5) as StepGround, this.ctx.sampleRate);
      const buf = this.ctx.createBuffer(1, data.length, this.ctx.sampleRate);
      buf.copyToChannel(data, 0);
      return buf;
    }
    switch (id) {
      // loops
      case 'amb_waves': return this.noiseLoop(6, 0.16, 400, (t) => 0.55 + 0.45 * Math.sin(t * 0.9));
      case 'wave_crash': return this.softClick(300); // never played: recording only (FILE_ONLY_ONESHOTS)
      // Rain: bright hiss with a slow swell. Fine as a placeholder; a recording replaces it.
      case 'amb_rain': return this.noiseLoop(5, 0.22, 3200, (t) => 0.8 + 0.2 * Math.sin(t * 1.3));
      case 'amb_day_cicadas': return this.cicadas();
      case 'amb_night': return this.crickets();
      case 'campfire_loop': return this.crackle(4, 0.5);
      case 'torch_loop': return this.crackle(3, 0.35);
      // impacts & materials
      // Harvest placeholders: one soft click each, a little different in pitch.
      case 'chop_wood': return this.softClick(850);
      case 'hit_stone': return this.softClick(1100);
      case 'pickup': return this.softClick(1400);
      case 'build_place': return this.thud(0.22, 300, 0.8);
      case 'repair': return this.thud(0.1, 700, 0.5);
      case 'structure_hit': return this.thud(0.25, 200, 0.9);
      case 'structure_break': return this.noiseBurst(0.6, 500, 0.8);
      case 'demolish': return this.noiseBurst(0.45, 700, 0.6);
      case 'tree_fall': return this.softClick(650);
      case 'shield_block': return this.thud(0.12, 500, 0.7);
      // soft / cloth / foliage
      case 'bush_rustle': return this.softClick(1250);
      case 'backpack_open': return this.noiseBurst(0.3, 2200, 0.3);
      case 'backpack_close': return this.noiseBurst(0.22, 1800, 0.3);
      case 'bandage_use': return this.noiseBurst(0.35, 2600, 0.3);
      case 'sleep': return this.noiseBurst(0.5, 900, 0.25);
      // whooshes
      case 'swing': return this.whoosh(0.18);
      case 'bow_draw': return this.stringPull(0.6);
      case 'bow_release': return this.whoosh(0.12);
      case 'hollow_dissolve': return this.whoosh(0.7);
      // tonal blips & stings
      case 'craft_done': return this.blip([520, 660, 880], 0.1);
      case 'morning': return this.blip([660, 880, 1100], 0.14);
      case 'fish_cast': return this.whoosh(0.3);
      case 'fish_plop': return this.thud(0.08, 520, 0.35);
      case 'fish_splash': return this.noiseBurst(0.45, 2400, 0.55);
      case 'level_up': return this.chime([523, 659, 784, 1047], 0.11, 1.4);
      case 'eat': return this.noiseBurst(0.3, 1100, 0.3);
      case 'drink': return this.blip([300, 260, 300], 0.1);
      case 'fire_light': return this.noiseBurst(0.4, 1600, 0.4);
      // doors & chests (creaks)
      case 'door_open': return this.creak(0.4, 160, 220);
      case 'door_close': return this.creak(0.28, 220, 140);
      case 'chest_open': return this.creak(0.3, 180, 240);
      case 'chest_close': return this.thud(0.12, 400, 0.5);
      // voices & creatures
      case 'hurt': return this.moan(0.25, 180, 0.5);
      case 'death': return this.moan(0.9, 140, 0.7);
      case 'animal_die': return this.moan(0.4, 220, 0.5);
      case 'wolf_howl': return this.howl();
      case 'hollow_whisper': return this.whisper(1.6);
      case 'raid_start': return this.drone(1.8, 55);
    }
  }

  private makeBuffer(dur: number, fill: (t: number, i: number) => number): AudioBuffer {
    const rate = this.ctx.sampleRate;
    const buf = this.ctx.createBuffer(1, Math.max(1, Math.floor(dur * rate)), rate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = fill(i / rate, i);
    return buf;
  }

  /** One-pole lowpassed noise burst with exponential decay. */
  private noiseBurst(dur: number, cutoff: number, vol: number): AudioBuffer {
    let lp = 0;
    const k = Math.min(1, (cutoff * 2 * Math.PI) / this.ctx.sampleRate);
    return this.makeBuffer(dur, (t) => {
      lp += k * ((Math.random() * 2 - 1) - lp);
      return lp * vol * Math.exp(-3.5 * (t / dur));
    });
  }

  /** Punchy hit: noise attack + descending sine body. */
  /** A short, quiet, easy-on-the-ears click. Placeholder until real recordings. */
  private softClick(freq: number): AudioBuffer {
    return this.makeBuffer(0.05, (t) => Math.sin(2 * Math.PI * freq * t) * 0.18 * Math.exp(-90 * t));
  }

  private thud(dur: number, cutoff: number, vol: number): AudioBuffer {
    let lp = 0;
    const k = Math.min(1, (cutoff * 2 * Math.PI) / this.ctx.sampleRate);
    return this.makeBuffer(dur, (t) => {
      lp += k * ((Math.random() * 2 - 1) - lp);
      const body = Math.sin(2 * Math.PI * (90 + 60 * (1 - t / dur)) * t) * 0.5;
      return (lp + body) * vol * Math.exp(-14 * t);
    });
  }

  private whoosh(dur: number): AudioBuffer {
    let lp = 0;
    return this.makeBuffer(dur, (t) => {
      const env = Math.sin((Math.PI * t) / dur);
      const k = 0.05 + 0.25 * env;
      lp += k * ((Math.random() * 2 - 1) - lp);
      return lp * env * 0.5;
    });
  }

  /** Wood and string under strain: tiny clicks that come faster, over a low hum. */
  private stringPull(dur: number): AudioBuffer {
    let next = 0;
    let tick = 0;
    return this.makeBuffer(dur, (t) => {
      if (t >= next) {
        tick = 1;
        next = t + 0.045 - 0.03 * (t / dur);
      }
      tick *= 0.9;
      const fade = Math.min(1, t * 12) * Math.min(1, (dur - t) * 10);
      const hum = Math.sin(2 * Math.PI * (110 + 60 * t / dur) * t) * 0.05;
      return (tick * (Math.random() * 2 - 1) * 0.35 + hum) * fade;
    });
  }

  /** Short ascending tone sequence (positive feedback blip). */
  private blip(freqs: number[], noteDur: number): AudioBuffer {
    const dur = freqs.length * noteDur;
    return this.makeBuffer(dur, (t) => {
      const i = Math.min(freqs.length - 1, Math.floor(t / noteDur));
      const local = t - i * noteDur;
      const env = Math.exp(-9 * local) * Math.min(1, local * 200);
      return Math.sin(2 * Math.PI * freqs[i] * t) * env * 0.3;
    });
  }

  /**
   * A rising arpeggio whose notes ring on and overlap, with a soft octave
   * shimmer: warmer and longer than a blip, for big moments.
   */
  private chime(freqs: number[], step: number, ring: number): AudioBuffer {
    const dur = (freqs.length - 1) * step + ring;
    return this.makeBuffer(dur, (t) => {
      let s = 0;
      for (let i = 0; i < freqs.length; i++) {
        const local = t - i * step;
        if (local < 0) continue;
        const env = Math.exp(-3.2 * local) * Math.min(1, local * 300);
        const f = freqs[i];
        s += (Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(2 * Math.PI * f * 2.003 * t)) * env;
      }
      return s * 0.12;
    });
  }

  private creak(dur: number, from: number, to: number): AudioBuffer {
    return this.makeBuffer(dur, (t) => {
      const f = from + (to - from) * (t / dur) + Math.sin(t * 90) * 14;
      const saw = 2 * ((t * f) % 1) - 1;
      return saw * 0.16 * Math.sin((Math.PI * t) / dur);
    });
  }

  private moan(dur: number, freq: number, vol: number): AudioBuffer {
    return this.makeBuffer(dur, (t) => {
      const vib = Math.sin(t * 30) * 8;
      const env = Math.sin((Math.PI * t) / dur);
      const tone = Math.sin(2 * Math.PI * (freq - 40 * (t / dur) + vib) * t);
      return (tone * 0.7 + (Math.random() * 2 - 1) * 0.12) * env * vol * 0.4;
    });
  }

  private howl(): AudioBuffer {
    const dur = 1.8;
    return this.makeBuffer(dur, (t) => {
      const p = t / dur;
      const f = 300 + 240 * Math.sin(Math.PI * Math.min(1, p * 1.3));
      const env = Math.sin(Math.PI * p) ** 1.5;
      return Math.sin(2 * Math.PI * f * t) * env * 0.22;
    });
  }

  private whisper(dur: number): AudioBuffer {
    let lp = 0;
    return this.makeBuffer(dur, (t) => {
      const breath = 0.4 + 0.6 * Math.abs(Math.sin(t * 3.1) * Math.sin(t * 1.7));
      lp += 0.35 * ((Math.random() * 2 - 1) - lp);
      return lp * breath * 0.22 * Math.sin((Math.PI * t) / dur);
    });
  }

  private drone(dur: number, freq: number): AudioBuffer {
    return this.makeBuffer(dur, (t) => {
      const env = Math.sin((Math.PI * t) / dur);
      return (Math.sin(2 * Math.PI * freq * t) + Math.sin(2 * Math.PI * (freq * 1.02) * t)) * env * 0.25;
    });
  }

  /** Seamless-ish noise loop with a slow amplitude LFO (waves, wind). */
  private noiseLoop(dur: number, vol: number, cutoff: number, lfo: (t: number) => number): AudioBuffer {
    let lp = 0;
    const k = Math.min(1, (cutoff * 2 * Math.PI) / this.ctx.sampleRate);
    return this.makeBuffer(dur, (t) => {
      lp += k * ((Math.random() * 2 - 1) - lp);
      const edge = Math.min(1, Math.min(t, dur - t) * 4); // fade loop seam
      return lp * vol * lfo(t) * edge;
    });
  }

  /** Daytime: dense high-frequency pulsing (placeholder cicadas). */
  private cicadas(): AudioBuffer {
    return this.makeBuffer(5, (t) => {
      const pulse = 0.5 + 0.5 * Math.sin(2 * Math.PI * 24 * t);
      const carrier = (Math.random() * 2 - 1) * 0.5 + Math.sin(2 * Math.PI * 4200 * t) * 0.5;
      const edge = Math.min(1, Math.min(t, 5 - t) * 4);
      return carrier * pulse * 0.045 * edge;
    });
  }

  /** Night: sparse cricket chirps over near-silence. */
  private crickets(): AudioBuffer {
    return this.makeBuffer(6, (t) => {
      const cycle = t % 1.5;
      const chirp = cycle < 0.35 ? Math.abs(Math.sin(2 * Math.PI * 22 * cycle)) : 0;
      const edge = Math.min(1, Math.min(t, 6 - t) * 4);
      return Math.sin(2 * Math.PI * 3400 * t) * chirp * 0.05 * edge;
    });
  }

  /** Fire: lowpassed noise bed + random pops. */
  private crackle(dur: number, vol: number): AudioBuffer {
    let lp = 0;
    let pop = 0;
    return this.makeBuffer(dur, (t) => {
      lp += 0.04 * ((Math.random() * 2 - 1) - lp);
      if (Math.random() < 0.0004) pop = 1;
      pop *= 0.994;
      const edge = Math.min(1, Math.min(t, dur - t) * 4);
      return (lp * 0.8 + (Math.random() * 2 - 1) * pop * 0.5) * vol * 0.3 * edge;
    });
  }
}

const audibleCache = new WeakMap<AudioBuffer, [number, number]>();
/** Seconds from the first to the last sample that is not silence. */
function audibleRange(buf: AudioBuffer): [number, number] {
  const hit = audibleCache.get(buf);
  if (hit) return hit;
  const data = buf.getChannelData(0);
  const quiet = 1e-3;
  let a = 0;
  let b = data.length - 1;
  while (a < b && Math.abs(data[a]) < quiet) a++;
  while (b > a && Math.abs(data[b]) < quiet) b--;
  const range: [number, number] = b - a > buf.sampleRate ? [a / buf.sampleRate, (b + 1) / buf.sampleRate] : [0, buf.duration];
  audibleCache.set(buf, range);
  return range;
}
