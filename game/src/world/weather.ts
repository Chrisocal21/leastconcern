/**
 * Rain. Some days bring a shower: the sky goes grey, drops fall around the
 * player, and standing in the open away from a fire makes you wet, which
 * wears your energy down instead of letting it recover. A roof overhead or
 * firelight keeps you dry, so shelter and fire matter more.
 *
 * Each day's weather comes from the island seed and the day number, so a
 * reload brings the same shower back. Day 1 is always dry.
 *
 * For testing, add ?weather=rain (or clear) to the URL.
 */
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { ActionBus } from '../core/actions';
import { mulberry32 } from './rng';

/** Chance that a day has a shower. */
const RAIN_CHANCE = 0.3;
/** A shower lasts this share of a day (a day is 20 real minutes): about 2 to 4 minutes. */
const DURATION_MIN = 0.09;
const DURATION_MAX = 0.2;
/** Seconds for rain to build up or ease off. */
const FADE_SECONDS = 8;
/** Energy lost per second while wet (it also stops recovering, about -0.16 net). */
const WET_ENERGY_PER_SECOND = 0.4;

const DROPS = 1600;
const BOX = 22; // half-width of the rain box around the camera
const TOP = 16;
const FALL_SPEED = 17;
const DROP_LENGTH = 0.55;
/** Drops keep this far away while you stand under a roof, so none fall indoors. */
const SHELTER_CLEAR = 5;

export class Weather {
  readonly group = new THREE.Group();
  /** 0 = clear, 1 = full rain (eases in and out). */
  amount = 0;
  /** A roof is overhead. */
  sheltered = false;
  /** In the rain, in the open, away from a fire. */
  wet = false;

  private forced: 'rain' | 'clear' | null;
  private positions: Float32Array;
  private lines: THREE.LineSegments;
  private mat: THREE.LineBasicMaterial;
  private rand = mulberry32(0x5eed);
  private shelterTimer = 0;
  private wetTimer = 0;
  private ray: RAPIER.Ray;

  constructor(
    private seed: number,
    private bus: ActionBus,
    rapier: typeof RAPIER,
    private physicsWorld: RAPIER.World,
    private playerBody: () => RAPIER.RigidBody | undefined,
  ) {
    const q = new URLSearchParams(window.location.search).get('weather');
    this.forced = q === 'rain' || q === 'clear' ? q : null;

    this.positions = new Float32Array(DROPS * 6);
    for (let i = 0; i < DROPS; i++) this.respawn(i, 0, 0, 0, true);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.positions, 3));
    this.mat = new THREE.LineBasicMaterial({ color: 0xc4ccd6, transparent: true, opacity: 0, depthWrite: false });
    this.lines = new THREE.LineSegments(geo, this.mat);
    this.lines.frustumCulled = false;
    this.lines.visible = false;
    this.group.add(this.lines);
    this.ray = new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 1, z: 0 });
  }

  /** Is it meant to be raining right now (before easing)? */
  rainingNow(): boolean {
    if (this.forced) return this.forced === 'rain';
    const { day, timeOfDay } = this.bus.state;
    if (day <= 1) return false;
    const r = mulberry32((this.seed ^ Math.imul(day, 0x9e3779b1)) >>> 0);
    if (r() >= RAIN_CHANCE) return false;
    const start = 0.05 + r() * 0.75;
    const length = DURATION_MIN + r() * (DURATION_MAX - DURATION_MIN);
    return timeOfDay >= start && timeOfDay < start + length;
  }

  /** Per render frame. `active` is false at menus and while paused. */
  update(dt: number, camPos: THREE.Vector3, nearFire: boolean, active: boolean): void {
    if (!active) return;
    const target = this.rainingNow() ? 1 : 0;
    const step = dt / FADE_SECONDS;
    this.amount = target > this.amount ? Math.min(target, this.amount + step) : Math.max(target, this.amount - step);

    // Roof check four times a second: a ray straight up from the head.
    this.shelterTimer -= dt;
    if (this.shelterTimer <= 0) {
      this.shelterTimer = 0.25;
      this.ray.origin = { x: camPos.x, y: camPos.y + 0.2, z: camPos.z };
      const hit = this.physicsWorld.castRay(this.ray, 20, true, undefined, undefined, undefined, this.playerBody());
      this.sheltered = !!hit;
    }

    this.wet = this.amount > 0.3 && !this.sheltered && !nearFire;
    if (this.wet) {
      this.wetTimer += dt;
      if (this.wetTimer >= 1) {
        this.bus.dispatch({ type: 'MODIFY_STATS', energy: -WET_ENERGY_PER_SECOND * this.wetTimer });
        this.wetTimer = 0;
      }
    } else {
      this.wetTimer = 0;
    }

    this.lines.visible = this.amount > 0.01;
    if (!this.lines.visible) return;
    this.mat.opacity = 0.32 * this.amount;
    const shown = Math.floor(DROPS * this.amount);
    this.lines.geometry.setDrawRange(0, shown * 2);
    const p = this.positions;
    const fall = FALL_SPEED * dt;
    for (let i = 0; i < shown; i++) {
      const o = i * 6;
      p[o + 1] -= fall;
      p[o + 4] -= fall;
      const dx = p[o] - camPos.x, dz = p[o + 2] - camPos.z;
      const away = Math.abs(dx) > BOX || Math.abs(dz) > BOX;
      if (p[o + 4] < camPos.y - 4 || away) this.respawn(i, camPos.x, camPos.y, camPos.z, false);
    }
    (this.lines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }

  private respawn(i: number, cx: number, cy: number, cz: number, anywhere: boolean): void {
    let x = 0, z = 0;
    for (let k = 0; k < 4; k++) {
      x = (this.rand() * 2 - 1) * BOX;
      z = (this.rand() * 2 - 1) * BOX;
      if (!this.sheltered || Math.hypot(x, z) > SHELTER_CLEAR) break;
    }
    const y = cy + (anywhere ? this.rand() * (TOP + 4) - 4 : TOP * (0.6 + this.rand() * 0.4));
    const o = i * 6;
    // A little slant, like wind.
    this.positions[o] = cx + x;
    this.positions[o + 1] = y;
    this.positions[o + 2] = cz + z;
    this.positions[o + 3] = cx + x + 0.06;
    this.positions[o + 4] = y - DROP_LENGTH;
    this.positions[o + 5] = cz + z + 0.03;
  }
}
