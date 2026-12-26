/**
 * Rod fishing: cast a bobber, wait through nibbles, strike on the real bite,
 * then hold the fish up for a moment. Each catch is one of several kinds
 * (lake or sea, some only at night) with a weight; bigger fish give more raw
 * fish, so every fish recipe keeps working. The fish log saves in GameState.
 *
 * Bluegill, flounder and northern pike are held up with real models
 * (fishModels.ts); the other kinds use shapes built here until theirs exist.
 */
import * as THREE from 'three';
import type { ActionBus } from '../core/actions';
import { isNight } from '../core/GameState';
import type { Terrain } from '../world/terrain';
import { SEA_LEVEL } from '../world/terrain';
import { PRACTICE_XP, biteTime, tradeLevel } from '../survival/trades';
import { STRINGS } from '../i18n';
import { fishModel, loadFishModels } from './fishModels';

export type WaterKind = 'lake' | 'sea';
export type FishPhase = 'idle' | 'flying' | 'waiting' | 'bite' | 'catch';

interface Look {
  back: number;
  belly: number;
  fin: number;
  /** Body length, height and thickness in meters at a middle weight. */
  len: number;
  height: number;
  thick: number;
  stripe?: number;
  spots?: number;
  fork?: boolean;
  whiskers?: boolean;
}

export interface Species {
  id: string;
  water: WaterKind;
  min: number;
  max: number;
  /** How common it is (relative). */
  weight: number;
  /** Multiplies `weight` at night (catfish come out after dark). */
  night?: number;
  rare?: boolean;
  look: Look;
}

export const SPECIES: Species[] = [
  // Lake
  { id: 'bluegill', water: 'lake', min: 0.1, max: 0.5, weight: 30,
    look: { back: 0x4f6b5a, belly: 0xe0a040, fin: 0x2e4a5a, len: 0.2, height: 0.12, thick: 0.04, stripe: 0x3a5246 } },
  { id: 'rainbow_trout', water: 'lake', min: 0.4, max: 2.5, weight: 25,
    look: { back: 0x7d8c6a, belly: 0xece4d4, fin: 0x6a7258, len: 0.45, height: 0.1, thick: 0.06, stripe: 0xd77a8a, spots: 0x2a2a22 } },
  { id: 'largemouth_bass', water: 'lake', min: 0.6, max: 4, weight: 20,
    look: { back: 0x5d7040, belly: 0xe8e4c8, fin: 0x4a5a34, len: 0.45, height: 0.14, thick: 0.08, stripe: 0x2f3a20 } },
  { id: 'catfish', water: 'lake', min: 1, max: 8, weight: 6, night: 4,
    look: { back: 0x5a5048, belly: 0xcfc6b0, fin: 0x463e38, len: 0.6, height: 0.11, thick: 0.1, whiskers: true } },
  { id: 'northern_pike', water: 'lake', min: 1.5, max: 9, weight: 4, rare: true,
    look: { back: 0x6b7a45, belly: 0xe6e2c0, fin: 0x7a6a3a, len: 0.8, height: 0.09, thick: 0.07, spots: 0xd8d8a0 } },
  // Sea
  { id: 'mackerel', water: 'sea', min: 0.3, max: 1.2, weight: 30,
    look: { back: 0x2f6a7a, belly: 0xdfe6ea, fin: 0x2a4a55, len: 0.35, height: 0.08, thick: 0.05, stripe: 0x1a2e38, fork: true } },
  { id: 'red_snapper', water: 'sea', min: 1, max: 6, weight: 18,
    look: { back: 0xc8463c, belly: 0xf0b0a0, fin: 0xb83a34, len: 0.5, height: 0.17, thick: 0.07 } },
  { id: 'flounder', water: 'sea', min: 0.5, max: 3, weight: 15,
    look: { back: 0x8a7a5a, belly: 0xa89878, fin: 0x7a6a4a, len: 0.4, height: 0.26, thick: 0.035, spots: 0x5a4a3a } },
  { id: 'sea_bass', water: 'sea', min: 1, max: 5, weight: 15,
    look: { back: 0x4a5560, belly: 0xd8dde0, fin: 0x3a444c, len: 0.5, height: 0.13, thick: 0.07, stripe: 0x6a7680 } },
  { id: 'yellowfin_tuna', water: 'sea', min: 4, max: 18, weight: 3, rare: true,
    look: { back: 0x1f3550, belly: 0xd8e0e6, fin: 0xe8c840, len: 0.9, height: 0.2, thick: 0.13, stripe: 0xc8b040, fork: true } },
];

/** How far out the bobber lands, tried in order until one is on water. */
const CAST_DISTANCES = [7, 5.5, 4];
const FLY_SECONDS = 0.55;
/** Seconds the bobber stays under on a real bite, before the fish lets go. */
const BITE_WINDOW = 1.0;
const CATCH_SECONDS = 2.4;
/** Walk this far from where you cast and the line comes in. */
const LEASH = 2.5;
/** The rod tip, in camera space (matches the held rod's pose). */
const ROD_TIP = new THREE.Vector3(0.37, -0.07, -1.15);
const LINE_POINTS = 18;

export class Fishing {
  phase: FishPhase = 'idle';
  onNotify: (text: string) => void = () => {};
  onSound: (id: 'cast' | 'nibble' | 'bite' | 'catch', volume: number) => void = () => {};
  onCatch: (species: Species, kg: number, isNew: boolean, best: number) => void = () => {};

  private t = 0;
  private waitLeft = 0;
  private nextNibble = 0;
  private nibbleT = 1;
  private castFrom = new THREE.Vector3();
  private castX = 0;
  private castZ = 0;
  private water: WaterKind = 'lake';
  private target = new THREE.Vector3();
  private bobber = new THREE.Group();
  private ripple: THREE.Mesh;
  private rippleT = 1;
  private line: THREE.Line;
  private linePos: Float32Array;
  private held: THREE.Group | null = null;
  private tip = new THREE.Vector3();
  private models = new Map<string, THREE.Group>();

  constructor(
    scene: THREE.Scene,
    private camera: THREE.Camera,
    private terrain: Terrain,
    private bus: ActionBus,
  ) {
    const red = new THREE.MeshStandardMaterial({ color: 0xd8382c, roughness: 0.5 });
    const white = new THREE.MeshStandardMaterial({ color: 0xf2f0ea, roughness: 0.5 });
    const top = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), red);
    const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.09, 12, 6, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), white);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 5), red);
    stem.position.y = 0.12;
    this.bobber.add(top, bottom, stem);
    this.bobber.visible = false;
    scene.add(this.bobber);

    this.ripple = new THREE.Mesh(
      new THREE.RingGeometry(0.85, 1, 32),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false }),
    );
    this.ripple.rotation.x = -Math.PI / 2;
    this.ripple.visible = false;
    scene.add(this.ripple);

    this.linePos = new Float32Array(LINE_POINTS * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.linePos, 3));
    this.line = new THREE.Line(g, new THREE.LineBasicMaterial({ color: 0xe8e8e0, transparent: true, opacity: 0.75 }));
    this.line.frustumCulled = false;
    this.line.visible = false;
    scene.add(this.line);
  }

  get busy(): boolean {
    return this.phase !== 'idle';
  }

  /** Where a cast from here would land, or null if there is no water ahead. */
  findWater(px: number, pz: number, dir: THREE.Vector3): { x: number; z: number; y: number; kind: WaterKind } | null {
    const len = Math.hypot(dir.x, dir.z) || 1;
    for (const d of CAST_DISTANCES) {
      const x = px + (dir.x / len) * d;
      const z = pz + (dir.z / len) * d;
      const t = this.terrain;
      const inLake = Math.hypot(x - t.lakeCenter.x, z - t.lakeCenter.y) < t.lakeRadius - 1;
      if (inLake && t.heightAt(x, z) < t.lakeLevel - 0.2) return { x, z, y: t.lakeLevel, kind: 'lake' };
      if (!inLake && t.heightAt(x, z) < SEA_LEVEL - 0.4) return { x, z, y: SEA_LEVEL, kind: 'sea' };
    }
    return null;
  }

  cast(px: number, pz: number, dir: THREE.Vector3): boolean {
    if (this.phase !== 'idle') return false;
    const spot = this.findWater(px, pz, dir);
    if (!spot) return false;
    this.water = spot.kind;
    this.target.set(spot.x, spot.y, spot.z);
    this.castX = px;
    this.castZ = pz;
    this.castFrom.copy(ROD_TIP);
    this.camera.localToWorld(this.castFrom);
    this.phase = 'flying';
    loadFishModels();
    this.t = 0;
    this.bobber.visible = true;
    this.line.visible = true;
    this.onSound('cast', 0.6);
    return true;
  }

  /** E or click while a line is out. */
  press(): void {
    if (this.phase === 'bite') {
      this.land();
    } else if (this.phase === 'waiting' || this.phase === 'flying') {
      this.onNotify(STRINGS.fishing.tooSoon);
      this.reset();
    }
  }

  cancel(): void {
    if (this.phase === 'flying' || this.phase === 'waiting' || this.phase === 'bite') {
      this.onNotify(STRINGS.toasts.reeledIn);
      this.reset();
    }
  }

  /** Per render frame. `active` is false in menus: everything holds still. */
  update(dt: number, active: boolean): void {
    if (!active) return;
    const s = this.bus.state;
    if (this.phase !== 'idle' && this.phase !== 'catch') {
      const [px, , pz] = s.player.pos;
      if (s.player.equippedWeapon !== 'fishing_rod' || Math.hypot(px - this.castX, pz - this.castZ) > LEASH) this.cancel();
    }
    this.t += dt;
    const bob = this.bobber.position;
    switch (this.phase) {
      case 'flying': {
        const k = Math.min(1, this.t / FLY_SECONDS);
        bob.lerpVectors(this.castFrom, this.target, k);
        bob.y += Math.sin(Math.PI * k) * 1.6;
        if (k >= 1) {
          this.phase = 'waiting';
          this.t = 0;
          this.waitLeft = biteTime(s) * (0.7 + Math.random() * 0.8);
          this.nextNibble = 0.8 + Math.random() * 1.2;
          this.splash(0.5);
          this.onSound('nibble', 0.5);
        }
        break;
      }
      case 'waiting': {
        this.waitLeft -= dt;
        this.nextNibble -= dt;
        // Small fake twitches: they keep you watching, and pressing on one spooks the fish.
        if (this.nextNibble <= 0 && this.waitLeft > 0.6) {
          this.nibbleT = 0;
          this.nextNibble = 1.1 + Math.random() * 1.6;
          this.onSound('nibble', 0.25);
        }
        this.nibbleT += dt;
        const twitch = this.nibbleT < 0.25 ? -Math.sin((this.nibbleT / 0.25) * Math.PI) * 0.05 : 0;
        bob.set(this.target.x, this.target.y + Math.sin(this.t * 2.2) * 0.015 + twitch, this.target.z);
        if (this.waitLeft <= 0) {
          this.phase = 'bite';
          this.t = 0;
          this.splash(1);
          this.onSound('bite', 0.9);
        }
        break;
      }
      case 'bite': {
        // Pulled under and jerked around: the moment to strike.
        bob.set(
          this.target.x + Math.sin(this.t * 31) * 0.04,
          this.target.y - 0.12 + Math.sin(this.t * 23) * 0.03,
          this.target.z + Math.cos(this.t * 27) * 0.04,
        );
        if (this.t > BITE_WINDOW + 0.08 * (tradeLevel(s, 'fishing') - 1)) {
          this.onNotify(STRINGS.toasts.gotAway);
          this.reset();
        }
        break;
      }
      case 'catch': {
        if (this.held) {
          // Held up, wriggling, then put away.
          const k = this.t / CATCH_SECONDS;
          this.held.rotation.y = Math.sin(this.t * 14) * 0.35 * (1 - k);
          this.held.position.y = -0.18 + Math.min(1, this.t * 4) * 0.08 - Math.max(0, k - 0.8) * 1.5;
        }
        if (this.t > CATCH_SECONDS) this.reset();
        break;
      }
    }
    this.updateRipple(dt);
    this.updateLine();
  }

  private land(): void {
    const s = this.bus.state;
    const level = tradeLevel(s, 'fishing');
    const night = isNight(s);
    const pool = SPECIES.filter((f) => f.water === this.water);
    const weights = pool.map((f) => f.weight * (night && f.night ? f.night : 1) * (f.rare ? 1 + 0.25 * (level - 1) : 1));
    let r = Math.random() * weights.reduce((a, b) => a + b, 0);
    let species = pool[0];
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r <= 0) { species = pool[i]; break; }
    }
    // Mostly small ones; skill tips the scale toward bigger.
    const roll = Math.pow(Math.random(), Math.max(1, 2 - 0.1 * (level - 1)));
    const kg = Math.round((species.min + (species.max - species.min) * roll) * 10) / 10;
    const before = s.fishLog[species.id];
    const isNew = !before;
    const best = Math.max(before?.best ?? 0, kg);

    this.bus.dispatch({ type: 'ADD_ITEM', itemId: 'fish_raw', count: Math.min(4, 1 + Math.floor(kg / 2.5)) });
    this.bus.dispatch({ type: 'GAIN_TRADE_XP', trade: 'fishing', amount: PRACTICE_XP.fish + (species.rare ? 6 : 0) });
    this.bus.dispatch({
      type: 'RECORD_FISH',
      catch: {
        species: species.id,
        kg,
        water: this.water,
        day: s.day,
        night,
        rod: s.player.equippedWeapon ?? 'fishing_rod',
        bait: null,
      },
    });

    this.bobber.visible = false;
    this.line.visible = false;
    this.splash(1.2);
    this.onSound('catch', 0.8);
    this.showHeld(species, kg);
    this.phase = 'catch';
    this.t = 0;
    this.onCatch(species, kg, isNew, best);
  }

  private reset(): void {
    this.phase = 'idle';
    this.t = 0;
    this.bobber.visible = false;
    this.line.visible = false;
    if (this.held) {
      this.camera.remove(this.held);
      this.held = null;
    }
  }

  private showHeld(species: Species, kg: number): void {
    const model = this.modelFor(species);
    const mid = (species.min + species.max) / 2;
    // Weight grows with size cubed; keep the biggest from filling the screen.
    const scale = Math.min(1.4, Math.cbrt(kg / mid));
    const fit = Math.min(1, 0.55 / (species.look.len * scale));
    model.scale.setScalar(scale * fit);
    model.position.set(0.05, -0.18, -0.75);
    model.rotation.set(0, 0, 0.15);
    this.held = model;
    this.camera.add(model);
  }

  private splash(size: number): void {
    this.ripple.position.set(this.target.x, this.target.y + 0.02, this.target.z);
    this.ripple.userData.size = size;
    this.rippleT = 0;
    this.ripple.visible = true;
  }

  private updateRipple(dt: number): void {
    if (!this.ripple.visible) return;
    this.rippleT += dt;
    const k = this.rippleT / 1.1;
    if (k >= 1) {
      this.ripple.visible = false;
      return;
    }
    this.ripple.scale.setScalar((0.15 + k * 0.9) * (this.ripple.userData.size as number));
    (this.ripple.material as THREE.MeshBasicMaterial).opacity = 0.55 * (1 - k);
  }

  /** A sagging line from the rod tip to the bobber. */
  private updateLine(): void {
    if (!this.line.visible) return;
    this.tip.copy(ROD_TIP);
    this.camera.localToWorld(this.tip);
    const b = this.bobber.position;
    const span = this.tip.distanceTo(b);
    const sag = this.phase === 'bite' ? 0.05 : Math.min(0.9, span * 0.08);
    for (let i = 0; i < LINE_POINTS; i++) {
      const k = i / (LINE_POINTS - 1);
      this.linePos[i * 3] = this.tip.x + (b.x - this.tip.x) * k;
      // Never below the water: a slack line floats on it.
      const y = this.tip.y + (b.y + 0.1 - this.tip.y) * k - Math.sin(Math.PI * k) * sag;
      this.linePos[i * 3 + 1] = Math.max(this.target.y + 0.02, y);
      this.linePos[i * 3 + 2] = this.tip.z + (b.z - this.tip.z) * k;
    }
    (this.line.geometry.getAttribute('position') as THREE.BufferAttribute).needsUpdate = true;
  }

  // ---------- placeholder fish models ----------

  /** The real model if this kind has one, else a cached built shape. Cloned for each catch. */
  modelFor(species: Species): THREE.Group {
    const real = fishModel(species.id, species.look.len);
    if (real) return real;
    let m = this.models.get(species.id);
    if (!m) {
      m = buildFish(species.look);
      this.models.set(species.id, m);
    }
    return m.clone();
  }
}

function buildFish(look: Look): THREE.Group {
  const group = new THREE.Group();
  // Body: a stretched sphere painted dark on top, pale below, with a side stripe and spots.
  const geo = new THREE.SphereGeometry(0.5, 28, 16);
  const pos = geo.getAttribute('position') as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const back = new THREE.Color(look.back);
  const belly = new THREE.Color(look.belly);
  const stripe = look.stripe !== undefined ? new THREE.Color(look.stripe) : null;
  const spots = look.spots !== undefined ? new THREE.Color(look.spots) : null;
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    // Taper toward the tail (−x) so it reads as a fish, not an egg.
    const taper = x < 0 ? 1 - Math.pow(-x * 2, 1.6) * 0.55 : 1 - Math.pow(x * 2, 3) * 0.25;
    pos.setY(i, y * taper);
    pos.setZ(i, pos.getZ(i) * taper);
    c.copy(belly).lerp(back, THREE.MathUtils.smoothstep(y, -0.12, 0.22));
    if (stripe && Math.abs(y + Math.sin(x * 18) * 0.02) < 0.05) c.lerp(stripe, 0.7);
    if (spots && y > -0.05 && Math.sin(x * 61) * Math.sin(y * 53 + x * 7) > 0.82) c.copy(spots);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const skin = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.15 });
  const body = new THREE.Mesh(geo, skin);
  body.scale.set(look.len, look.height, look.thick);
  group.add(body);

  const finMat = new THREE.MeshStandardMaterial({ color: look.fin, roughness: 0.6, side: THREE.DoubleSide });
  // Tail fin: forked for fast swimmers, a fan for the rest.
  const tail = new THREE.Shape();
  const L = look.len;
  const H = look.height;
  tail.moveTo(0, 0);
  if (look.fork) {
    tail.lineTo(-L * 0.28, H * 0.75);
    tail.lineTo(-L * 0.18, 0);
    tail.lineTo(-L * 0.28, -H * 0.75);
  } else {
    tail.lineTo(-L * 0.24, H * 0.55);
    tail.quadraticCurveTo(-L * 0.3, 0, -L * 0.24, -H * 0.55);
  }
  tail.lineTo(0, 0);
  const tailMesh = new THREE.Mesh(new THREE.ShapeGeometry(tail), finMat);
  tailMesh.position.x = -L * 0.44;
  group.add(tailMesh);
  // Back fin.
  const dorsal = new THREE.Shape();
  dorsal.moveTo(L * 0.15, 0);
  dorsal.lineTo(-L * 0.02, H * 0.42);
  dorsal.lineTo(-L * 0.2, 0);
  dorsal.lineTo(L * 0.15, 0);
  const dorsalMesh = new THREE.Mesh(new THREE.ShapeGeometry(dorsal), finMat);
  dorsalMesh.position.y = H * 0.38;
  group.add(dorsalMesh);
  // Belly fin.
  const ventral = dorsalMesh.clone();
  ventral.scale.set(0.6, -0.6, 1);
  ventral.position.set(-L * 0.05, -H * 0.36, 0);
  group.add(ventral);
  // Eyes.
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.2 });
  const eyeGeo = new THREE.SphereGeometry(Math.max(0.008, H * 0.09), 8, 6);
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(eyeGeo, eyeMat);
    eye.position.set(L * 0.36, H * 0.1, side * look.thick * 0.36);
    group.add(eye);
  }
  // Whiskers (catfish).
  if (look.whiskers) {
    const wMat = new THREE.MeshStandardMaterial({ color: 0x3a342e });
    const wGeo = new THREE.CylinderGeometry(0.003, 0.002, L * 0.25, 4);
    for (const side of [-1, 1]) {
      const w = new THREE.Mesh(wGeo, wMat);
      w.position.set(L * 0.5, -H * 0.05, side * look.thick * 0.4);
      w.rotation.set(side * 0.6, 0, Math.PI / 2 - 0.3);
      group.add(w);
    }
  }
  return group;
}
