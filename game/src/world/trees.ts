/**
 * Tree shapes, built in code from photo pictures:
 * - A bending trunk with a root flare, wrapped in photo bark.
 * - Branch cards with photo leaves: pine boughs, olive leaf clusters.
 * Each species has a few shapes. The far shape is a subset of the near shape
 * (same seed, same cards), so swapping between them does not show. The near
 * shape adds the branches themselves, extra leaves and dead stubs.
 * Groups: bark, then leaves.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32 } from './rng';

/** Shapes per species. Each one is its own set of draw calls, so keep this small. */
export const TREE_VARIANTS = 2;
export type TreeDetail = 'far' | 'near';
export const TREE_TEXTURES = '/assets/textures/trees/';

/**
 * Flat picture cards (leaves, branches), all in one geometry. Each card is a
 * quad from `base` along `along` (picture bottom to top) and across `side`.
 * Normals point away from a centre, so a crown lights like one soft shape.
 */
export class Cards {
  pos: number[] = [];
  nor: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  private v = new THREE.Vector3();
  private n = new THREE.Vector3();

  add(base: THREE.Vector3, along: THREE.Vector3, side: THREE.Vector3, center: THREE.Vector3, shadeAt: (y: number, t: number) => number, tint: THREE.Color): void {
    const corners: Array<[number, number]> = [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 0], [0.5, 1], [-0.5, 1]];
    for (const [s, t] of corners) {
      this.v.copy(base).addScaledVector(side, s).addScaledVector(along, t);
      this.pos.push(this.v.x, Math.max(this.v.y, 0.02), this.v.z);
      this.n.copy(this.v).sub(center).normalize();
      this.n.y += 0.35;
      this.n.normalize();
      this.nor.push(this.n.x, this.n.y, this.n.z);
      this.uv.push(s + 0.5, t);
      const k = shadeAt(this.v.y, t);
      this.col.push(tint.r * k, tint.g * k, tint.b * k);
    }
  }

  build(): THREE.BufferGeometry {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
    return geo;
  }
}

interface TubeOptions {
  sides: number;
  /** Bark pictures across the circumference at the base. */
  wraps: number;
  /** Extra radius at the foot (root flare), fading over the first metre. */
  flare?: number;
  /** Root lobes round the foot. */
  lobes?: number;
  /** Lumpiness all along (gnarled trunks). */
  knobs?: number;
  seed?: number;
  /** Height where the bark reaches full brightness: darker below. */
  lightAt: number;
  /** Green moss on the north side near the ground. */
  moss?: boolean;
  /** Filled with the first ring's points (for capping the end). */
  firstRing?: THREE.Vector3[];
  /** Filled with the last ring's points. */
  lastRing?: THREE.Vector3[];
}

const MOSS = new THREE.Color(0.52, 0.6, 0.36);

/**
 * A bark tube along a bent line, thinning as it goes. The picture keeps its
 * proportions (no stretching up the trunk). Returned without an index, ready
 * to merge with cards.
 */
export function tube(spine: THREE.Vector3[], radii: number[], o: TubeOptions): THREE.BufferGeometry {
  const n = spine.length;
  const s = o.sides;
  const seed = o.seed ?? 0;
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const t = new THREE.Vector3();
  const nrm = new THREE.Vector3(1, 0, 0);
  const bin = new THREE.Vector3();
  const dir = new THREE.Vector3();
  const p = new THREE.Vector3();
  const c = new THREE.Color();
  const vScale = o.wraps / (2 * Math.PI * Math.max(radii[0], 0.03));
  let run = 0;
  for (let i = 0; i < n; i++) {
    if (i > 0) run += spine[i].distanceTo(spine[i - 1]);
    t.subVectors(spine[Math.min(i + 1, n - 1)], spine[Math.max(i - 1, 0)]).normalize();
    if (i === 0 && Math.abs(t.x) > 0.9) nrm.set(0, 0, 1);
    // Carry the ring's frame along the line, so the bark does not twist.
    nrm.addScaledVector(t, -nrm.dot(t)).normalize();
    bin.crossVectors(t, nrm);
    const flare = (o.flare ?? 0) * Math.exp(-run / 0.7);
    for (let j = 0; j <= s; j++) {
      const th = (j / s) * Math.PI * 2;
      const lobe = 1 + flare * (0.55 + 0.45 * Math.sin(th * (o.lobes ?? 5) + seed));
      const knob = 1 + (o.knobs ?? 0.05) * Math.sin(th * 3 + run * 2.3 + seed) * Math.cos(th * 2 - run * 1.7);
      dir.copy(nrm).multiplyScalar(Math.cos(th)).addScaledVector(bin, Math.sin(th));
      p.copy(spine[i]).addScaledVector(dir, radii[i] * lobe * knob);
      pos.push(p.x, p.y, p.z);
      if (i === 0) o.firstRing?.push(p.clone());
      if (i === n - 1) o.lastRing?.push(p.clone());
      nor.push(dir.x, dir.y, dir.z);
      uv.push((j / s) * o.wraps, run * vScale);
      const k = 0.5 + 0.5 * THREE.MathUtils.clamp(p.y / o.lightAt, 0, 1);
      c.setRGB(k, k, k);
      if (o.moss) {
        const m = THREE.MathUtils.clamp(1 - p.y / 1.4, 0, 1) * Math.max(0, -dir.z) * 0.75;
        c.lerp(new THREE.Color(MOSS.r * k, MOSS.g * k, MOSS.b * k), m);
      }
      col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < s; j++) {
      const a = i * (s + 1) + j;
      const b = a + s + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  return geo.toNonIndexed();
}

/** A straight-ish branch from `a` toward `b`, sagging a little in the middle. */
export function branch(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, sag: number, lightAt: number): THREE.BufferGeometry {
  const mid = a.clone().lerp(b, 0.5);
  mid.y -= sag;
  return tube([a, mid, b], [r0, (r0 + r1) / 2, r1], { sides: 4, wraps: 1, knobs: 0, lightAt });
}

function finish(parts: THREE.BufferGeometry[], cards: Cards): THREE.BufferGeometry {
  const bark = mergeGeometries(parts)!;
  return mergeGeometries([bark, cards.build()], true)!;
}

/**
 * Pine: a tall leaning trunk with a root flare, whorls of drooping boughs
 * that shorten toward the top, and a small cone of sprays at the tip.
 */
export function buildPine(variant: number, detail: TreeDetail): THREE.BufferGeometry {
  const rand = mulberry32(0x9e1 + variant * 7919);
  // Near-only extras use their own stream, so the far shape stays a subset.
  const extra = mulberry32(0x9e2 + variant * 7919);
  const near = detail === 'near';
  const H = 9.6 + rand() * 2.2;
  const leanA = rand() * Math.PI * 2;
  const lean = 0.25 + rand() * 0.45;
  const wob = rand() * 10;
  const spineAt = (y: number) => {
    const k = lean * Math.pow(Math.max(y, 0) / H, 1.6);
    return new THREE.Vector3(Math.cos(leanA) * k + 0.07 * Math.sin(y * 0.9 + wob), y, Math.sin(leanA) * k + 0.07 * Math.cos(y * 0.7 + wob));
  };
  const rings = near ? 16 : 6;
  const spine: THREE.Vector3[] = [];
  const radii: number[] = [];
  for (let i = 0; i < rings; i++) {
    // Closer rings at the foot, where the flare is.
    const y = -0.4 + (H + 0.4) * Math.pow(i / (rings - 1), 1.5);
    spine.push(spineAt(y));
    radii.push(0.035 + 0.3 * Math.pow(1 - Math.max(y, 0) / H, 1.1));
  }
  const parts = [tube(spine, radii, { sides: near ? 10 : 6, wraps: 2, flare: 0.9, lobes: 5, seed: variant * 2.1, lightAt: H * 0.45, moss: true })];
  const cards = new Cards();
  const center = spineAt(H * 0.55);
  // Cooler than the shared leaf grade: pine needles are blue-green, not olive.
  const tints = [new THREE.Color(0.84, 0.98, 0.9), new THREE.Color(0.78, 0.92, 0.86), new THREE.Color(0.9, 1.0, 0.88)];
  const shadeAt = (y: number, t: number) => 0.4 + 0.24 * t + 0.32 * Math.min(1, y / H);
  const whorls = 12 + Math.floor(rand() * 3);
  const crownBase = 2.4 + rand() * 1.2;
  for (let w = 0; w < whorls; w++) {
    const f = w / (whorls - 1);
    const y = crownBase + f * (H - 1.3 - crownBase) + (rand() - 0.5) * 0.3;
    const len = 3.5 * Math.pow(1 - f, 0.85) + 0.75;
    const count = Math.round(6 - f * 2.5);
    for (let c = 0; c < count; c++) {
      const a = ((c + rand() * 0.7) / count) * Math.PI * 2 + w * 2.39;
      const droop = 0.12 + rand() * 0.3 + (1 - f) * 0.22;
      const lenK = len * (0.8 + rand() * 0.4);
      const dir = new THREE.Vector3(Math.cos(a) * Math.cos(droop), -Math.sin(droop) + 0.12, Math.sin(a) * Math.cos(droop)).normalize();
      const base = spineAt(y).addScaledVector(dir, -0.1);
      // Tilt the card round its own branch, so it is seen from below and from the side.
      const flat = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
      const roll = (rand() - 0.5) * 1.2;
      const side = flat.clone().applyAxisAngle(dir, roll).multiplyScalar(lenK * 0.85);
      cards.add(base, dir.clone().multiplyScalar(lenK), side, center, shadeAt, tints[c % 3]);
      // A second spray crossing the first, so the bough has depth from the side.
      const side2 = flat.clone().applyAxisAngle(dir, roll + 1.35).multiplyScalar(lenK * 0.62);
      cards.add(base.clone().addScaledVector(dir, lenK * 0.12), dir.clone().multiplyScalar(lenK * 0.85), side2, center, shadeAt, tints[(c + 1) % 3]);
      if (!near) continue;
      // A small upturned spray near the trunk, filling the gap between whorls.
      const side3 = flat.clone().applyAxisAngle(dir, roll - 0.6 + extra() * 0.4).multiplyScalar(lenK * 0.5);
      const up = dir.clone().multiplyScalar(lenK * 0.55);
      up.y += 0.25;
      cards.add(base.clone().addScaledVector(dir, lenK * 0.3), up, side3, center, shadeAt, tints[(c + 2) % 3]);
      // The branch itself, under the needles.
      parts.push(branch(base, base.clone().addScaledVector(dir, lenK * 0.75), 0.05 * (1 - f * 0.5), 0.012, 0.08 * lenK, H * 0.45));
    }
  }
  if (near) {
    // Dead stubs low on the trunk, where the lowest branches fell off.
    for (let k = 0; k < 7; k++) {
      const y = 0.9 + extra() * (crownBase - 1.1);
      const a = extra() * Math.PI * 2;
      const L = 0.25 + extra() * 0.55;
      const from = spineAt(y);
      const to = from.clone().add(new THREE.Vector3(Math.cos(a) * L, -0.08 - extra() * 0.15, Math.sin(a) * L));
      parts.push(branch(from, to, 0.035, 0.01, 0.02, H * 0.45));
    }
  }
  // The top: a small cone of sprays angled up and out, closing the crown.
  const tip = spineAt(H - 1.5);
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * Math.PI * 2 + variant;
    const out = new THREE.Vector3(Math.cos(a) * 0.45, 1.5, Math.sin(a) * 0.45);
    const side = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)).multiplyScalar(0.75);
    cards.add(tip, out, side, center, shadeAt, tints[k]);
  }
  return finish(parts, cards);
}

/**
 * Olive: a short, twisted, fluted trunk that splits into three or four
 * limbs, each ending in clusters of silvery leaves. The crown is wide and
 * open, with sky showing through.
 */
export function buildOlive(variant: number, detail: TreeDetail): THREE.BufferGeometry {
  const rand = mulberry32(0x011e + variant * 7919);
  const extra = mulberry32(0x011f + variant * 7919);
  const near = detail === 'near';
  const trunkH = 1.5 + rand() * 0.9;
  const ph = rand() * 10;
  const rings = near ? 9 : 4;
  const spine: THREE.Vector3[] = [];
  const radii: number[] = [];
  for (let i = 0; i < rings; i++) {
    const y = -0.35 + (trunkH + 0.35) * (i / (rings - 1));
    spine.push(new THREE.Vector3(0.16 * Math.sin(y * 2.1 + ph), y, 0.16 * Math.cos(y * 1.7 + ph)));
    radii.push(0.4 - 0.14 * (i / (rings - 1)));
  }
  const fork = spine[rings - 1];
  const sides = near ? 9 : 6;
  const lightAt = trunkH + 1.5;
  const parts = [tube(spine, radii, { sides, wraps: 2, flare: 0.7, lobes: 4, knobs: 0.13, seed: ph, lightAt, moss: true })];
  const clumps: Array<{ c: THREE.Vector3; r: number }> = [];
  const limbs = 3 + (rand() < 0.5 ? 1 : 0);
  for (let k = 0; k < limbs; k++) {
    const a = (k / limbs) * Math.PI * 2 + rand() * 0.8;
    const tilt = 0.45 + rand() * 0.35;
    const L = 1.8 + rand() * 0.9;
    const out = new THREE.Vector3(Math.sin(tilt) * Math.cos(a), Math.cos(tilt), Math.sin(tilt) * Math.sin(a));
    const wig = rand() * 6;
    const lRings = near ? 6 : 3;
    const lSpine: THREE.Vector3[] = [];
    const lRadii: number[] = [];
    for (let i = 0; i < lRings; i++) {
      const t = i / (lRings - 1);
      lSpine.push(fork.clone().addScaledVector(out, L * t).add(new THREE.Vector3(0.12 * Math.sin(t * 5 + wig), 0.35 * t * t, 0.12 * Math.cos(t * 4 + wig))));
      lRadii.push(0.2 - 0.14 * t);
    }
    parts.push(tube(lSpine, lRadii, { sides: near ? 7 : 5, wraps: 1, knobs: 0.1, seed: wig, lightAt }));
    const end = lSpine[lRings - 1];
    clumps.push({ c: end.clone().add(new THREE.Vector3(0, 0.45, 0)), r: 1.3 + rand() * 0.55 });
    // Two side shoots from the outer part of each limb.
    for (const turn of [-0.7, 0.7]) {
      const from = lSpine[Math.floor(lRings * 0.6)];
      const aa = a + turn + (rand() - 0.5) * 0.4;
      const to = from.clone().add(new THREE.Vector3(Math.cos(aa) * 1.1, 0.5 + rand() * 0.4, Math.sin(aa) * 1.1));
      if (near) parts.push(branch(from, to, 0.07, 0.025, -0.05, lightAt));
      clumps.push({ c: to.clone().add(new THREE.Vector3(0, 0.3, 0)), r: 0.85 + rand() * 0.35 });
    }
  }
  const cards = new Cards();
  const center = new THREE.Vector3(0, trunkH + 2.0, 0);
  const tints = [new THREE.Color(1.0, 1.0, 0.95), new THREE.Color(0.92, 0.96, 0.9), new THREE.Color(1.06, 1.04, 0.96)];
  const shadeAt = (y: number) => 0.42 + 0.62 * THREE.MathUtils.clamp((y - trunkH) / 3.2, 0, 1);
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const addClumpCards = (r: () => number, c: THREE.Vector3, rad: number, count: number, size: number, depth: number) => {
    for (let i = 0; i < count; i++) {
      const dir = new THREE.Vector3(r() * 2 - 1, r() * 1.3 - 0.4, r() * 2 - 1).normalize();
      const at = dir.clone().multiplyScalar(rad * (depth + r() * 0.45)).multiply(new THREE.Vector3(1, 0.7, 1)).add(c);
      const sz = size * (0.85 + r() * 0.35);
      // Mostly upright, so the twig in the picture points up and out.
      q.setFromEuler(e.set((r() - 0.5) * 1.6, r() * Math.PI * 2, (r() - 0.5) * 1.6));
      const along = new THREE.Vector3(0, sz, 0).applyQuaternion(q);
      const side = new THREE.Vector3(sz, 0, 0).applyQuaternion(q);
      cards.add(at.addScaledVector(along, -0.5), along, side, center, shadeAt, tints[i % 3]);
    }
  };
  for (const { c, r } of clumps) addClumpCards(rand, c, r, Math.round(8 * r * r), 1.5, 0.4);
  if (near) for (const { c, r } of clumps) addClumpCards(extra, c, r, Math.round(7 * r * r), 1.05, 0.2);
  return finish(parts, cards);
}
