/**
 * Waves crashing on the shore (Chris, Dec 26). Every few seconds one of four
 * real wave recordings plays FROM the nearest bit of sea, so you hear which
 * way the beach is, loud on the sand and faint inland. Real moving waves come
 * later; this is only the sound.
 */
import type { AudioSystem } from '../core/audio';
import { SEA_LEVEL, type Terrain } from './terrain';

/** Directions and distances (m) tried when looking for the sea. */
const DIRECTIONS = 16;
const RINGS = [6, 12, 20, 32, 48, 70, 100, 140];
/** Ground this far under the sea surface counts as open water. */
const SEA_DEPTH = 0.4;
/** Seconds between looks for the nearest sea. */
const LOOK_EVERY = 0.5;
/** Seconds from one wave to the next: random in this range. */
const GAP: [number, number] = [3.5, 7];
/** Full loudness within this many metres of the water; half at twice that. */
const NEAR = 14;
/** How loud a wave is next to the water, before the master volume. */
const LOUDNESS = 0.5;

/** The nearest open sea around (x, z), or null if none within reach. */
export function nearestSea(terrain: Terrain, x: number, z: number): { x: number; z: number; d: number } | null {
  for (const d of RINGS) {
    let best: { x: number; z: number; d: number } | null = null;
    for (let i = 0; i < DIRECTIONS; i++) {
      const a = (i / DIRECTIONS) * Math.PI * 2;
      const sx = x + Math.cos(a) * d;
      const sz = z + Math.sin(a) * d;
      if (terrain.heightAt(sx, sz) > SEA_LEVEL - SEA_DEPTH) continue;
      if (Math.hypot(sx - terrain.lakeCenter.x, sz - terrain.lakeCenter.y) < terrain.lakeRadius * 1.3) continue;
      best = { x: sx, z: sz, d };
      break;
    }
    if (best) return best;
  }
  return null;
}

export class Surf {
  private look = 0;
  private wait = 1;
  private sea: { x: number; z: number; d: number } | null = null;

  constructor(private terrain: Terrain, private audio: AudioSystem) {}

  /** Per render frame. `on` is false on the title screen and while paused. */
  update(dt: number, x: number, z: number, on: boolean): void {
    if (!on) return;
    this.look -= dt;
    if (this.look <= 0) {
      this.look = LOOK_EVERY;
      this.sea = nearestSea(this.terrain, x, z);
    }
    this.wait -= dt;
    if (this.wait > 0 || !this.sea) return;
    this.wait = GAP[0] + Math.random() * (GAP[1] - GAP[0]);
    this.audio.playAt('wave_crash', { x: this.sea.x, y: SEA_LEVEL + 0.5, z: this.sea.z }, LOUDNESS, 1, NEAR);
  }
}
