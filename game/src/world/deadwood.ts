/**
 * Dead wood on the forest floor: old stumps and fallen logs, built in code
 * with the same photo bark as the trees and a cut-ring picture on the ends.
 * Scenery only for now (they cannot be chopped). Groups: bark, then end grain.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type RAPIER from '@dimforge/rapier3d-compat';
import { mulberry32 } from './rng';
import type { Terrain } from './terrain';
import { gradedTexture, swayMaterial } from './groundCover';
import { TREE_TEXTURES, branch, tube } from './trees';

const STUMP_COUNT = 140;
const LOG_COUNT = 70;
/** Shapes per kind. */
const VARIANTS = 2;
const LOG_LENGTHS = [4.6, 3.4];
/** Small things: fade out well before the fog does. */
const FADE: [number, number] = [170, 190];

const MOSS = new THREE.Color(0.5, 0.58, 0.34);
/** End grain colour: weathered grey for old wood, pale and warm for a fresh cut. */
const OLD_CUT = new THREE.Color(0.78, 0.75, 0.7);
const FRESH_CUT = new THREE.Color(1.55, 1.38, 1.1);

let materials: THREE.Material[] | null = null;
/** Bark and end grain. Both are sway materials with a map, so they match in the shadow pass. */
export function deadwoodMaterials(): THREE.Material[] {
  materials ??= [
    swayMaterial({ map: gradedTexture(TREE_TEXTURES + 'pine_bark.jpg', 'bark'), sway: 0, fade: FADE }),
    swayMaterial({ map: gradedTexture(TREE_TEXTURES + 'end_grain.jpg', 'bark'), sway: 0, fade: FADE }),
  ];
  return materials;
}

/**
 * A flat cap over a ring of points, with the ring picture mapped across it.
 * `lift` raises (or sinks, if negative) the middle: old stumps rot hollow.
 */
function cap(ring: THREE.Vector3[], normal: THREE.Vector3, color: THREE.Color, lift = 0): THREE.BufferGeometry {
  const n = ring.length - 1;
  const center = new THREE.Vector3();
  for (let i = 0; i < n; i++) center.add(ring[i]);
  center.divideScalar(n);
  let radius = 0;
  for (let i = 0; i < n; i++) radius = Math.max(radius, ring[i].distanceTo(center));
  const mid = center.clone().addScaledVector(normal, lift);
  // Two axes across the cap, for the picture.
  const ax = new THREE.Vector3().subVectors(ring[0], center).normalize();
  const ay = new THREE.Vector3().crossVectors(normal, ax);
  const pos: number[] = [];
  const uv: number[] = [];
  const d = new THREE.Vector3();
  const push = (p: THREE.Vector3) => {
    pos.push(p.x, p.y, p.z);
    d.subVectors(p, center);
    uv.push(0.5 + (d.dot(ax) / radius) * 0.48, 0.5 + (d.dot(ay) / radius) * 0.48);
  };
  for (let i = 0; i < n; i++) {
    push(mid);
    push(ring[i]);
    push(ring[i + 1]);
  }
  const count = pos.length / 3;
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [normal.x, normal.y, normal.z]).flat(), 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [color.r, color.g, color.b]).flat(), 3));
  return geo;
}

/** Moss on whatever faces up, patchy along the length. */
function mossOnTop(geo: THREE.BufferGeometry, amount: number, seed: number): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const nor = geo.attributes.normal as THREE.BufferAttribute;
  const col = geo.attributes.color as THREE.BufferAttribute;
  const c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const patch = 0.5 + 0.5 * Math.sin(pos.getX(i) * 2.1 + seed) * Math.cos(pos.getZ(i) * 1.7 - seed);
    const m = THREE.MathUtils.clamp((nor.getY(i) - 0.15) * 1.6, 0, 1) * patch * amount;
    c.setRGB(col.getX(i), col.getY(i), col.getZ(i));
    const k = c.r;
    c.lerp(new THREE.Color(MOSS.r * k, MOSS.g * k, MOSS.b * k), m);
    col.setXYZ(i, c.r, c.g, c.b);
  }
}

/**
 * A stump: a short flared trunk with roots arching into the ground. An old
 * stump has a broken, rotted top with splinters; a fresh one is cut flat.
 * The origin is at ground level, in the middle of the trunk.
 */
export function buildStump(variant: number, fresh: boolean): THREE.BufferGeometry {
  const rand = mulberry32(0x57a0 + variant * 97 + (fresh ? 7 : 0));
  const height = fresh ? 0.42 : 0.55 + variant * 0.3;
  const r = fresh ? 0.3 : 0.32 + variant * 0.04;
  const rings = 5;
  const spine: THREE.Vector3[] = [];
  const radii: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    spine.push(new THREE.Vector3((rand() - 0.5) * 0.03, -0.15 + t * (height + 0.15), (rand() - 0.5) * 0.03));
    radii.push(r * (1 - t * 0.12));
  }
  const top: THREE.Vector3[] = [];
  const parts = [tube(spine, radii, { sides: 12, wraps: 2, flare: 1.1, lobes: 5, knobs: 0.04, seed: variant * 3.1, lightAt: 0.55, moss: !fresh, lastRing: top })];
  // Roots: thick where they leave the trunk, curving down into the ground within half a metre.
  const roots = 4 + (variant % 2);
  for (let k = 0; k < roots; k++) {
    const a = (k / roots) * Math.PI * 2 + rand() * 0.6;
    const len = 0.35 + rand() * 0.25;
    const ox = Math.cos(a);
    const oz = Math.sin(a);
    const at = (d: number, y: number) => new THREE.Vector3(ox * d, y, oz * d);
    parts.push(tube(
      [at(r * 0.6, 0.3), at(r + len * 0.3, 0.07), at(r + len * 0.7, -0.03), at(r + len, -0.24)],
      [0.16, 0.1, 0.065, 0.03],
      { sides: 6, wraps: 1, knobs: 0.08, seed: a, lightAt: 0.55, moss: !fresh },
    ));
  }
  if (!fresh) {
    // A broken top: thin splinters standing up round the rim.
    const n = top.length - 1;
    for (let k = 0; k < 11; k++) {
      const p = top[Math.floor(rand() * n)];
      const inward = new THREE.Vector3(-p.x, 0, -p.z).multiplyScalar(0.2);
      const tip = p.clone().add(inward).add(new THREE.Vector3((rand() - 0.5) * 0.04, 0.05 + rand() * 0.2, (rand() - 0.5) * 0.04));
      parts.push(branch(p.clone().add(inward.clone().multiplyScalar(0.3)), tip, 0.028, 0.003, 0, 0.55));
    }
  }
  const bark = mergeGeometries(parts)!;
  if (!fresh) mossOnTop(bark, 0.6, variant);
  const end = cap(top, new THREE.Vector3(0, 1, 0), fresh ? FRESH_CUT : OLD_CUT, fresh ? 0 : -0.05);
  return mergeGeometries([bark, end], true)!;
}

/**
 * A fallen log along x, lying on the ground (origin under its middle), with
 * a few broken-off branch stubs. The second shape has a snapped, splintered end.
 */
export function buildLog(variant: number): THREE.BufferGeometry {
  const rand = mulberry32(0x1065 + variant * 131);
  const length = LOG_LENGTHS[variant];
  const r0 = 0.3 - variant * 0.03;
  const r1 = r0 * 0.7;
  const rings = 9;
  const spine: THREE.Vector3[] = [];
  const radii: number[] = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    const r = THREE.MathUtils.lerp(r0, r1, t);
    // A slight bow, so it reads as a trunk and not a pipe.
    spine.push(new THREE.Vector3(-length / 2 + t * length, r - 0.04, Math.sin(t * Math.PI) * 0.12 * (variant ? -1 : 1)));
    radii.push(r);
  }
  const first: THREE.Vector3[] = [];
  const last: THREE.Vector3[] = [];
  const bark = tube(spine, radii, { sides: 10, wraps: 2, knobs: 0.06, seed: 1.7 + variant, lightAt: 0.45, firstRing: first, lastRing: last });
  const parts = [bark];
  for (let k = 0; k < 3; k++) {
    const i = 2 + Math.floor(rand() * (rings - 3));
    const a = -0.4 + rand() * 2.2;
    const from = spine[i].clone();
    const out = new THREE.Vector3(0.35 + rand() * 0.4, Math.cos(a), Math.sin(a) * (rand() < 0.5 ? 1 : -1)).normalize();
    const len = 0.12 + rand() * 0.3;
    parts.push(branch(from, from.clone().addScaledVector(out, radii[i] + len), 0.1, 0.05, 0, 0.45));
  }
  if (variant === 1) {
    // Snapped end: long splinters reaching past the break.
    const n = last.length - 1;
    for (let k = 0; k < 9; k++) {
      const p = last[Math.floor((k / 9) * n + rand() * 1.5) % n];
      const c = spine[rings];
      const tip = p.clone().lerp(c, 0.35 + rand() * 0.3).add(new THREE.Vector3(0.15 + rand() * 0.45, 0, 0));
      parts.push(branch(p.clone().lerp(c, 0.2), tip, 0.05, 0.004, 0, 0.45));
    }
  }
  const wood = mergeGeometries(parts)!;
  mossOnTop(wood, 0.85, variant * 2.3);
  const ends = mergeGeometries([
    cap(first, new THREE.Vector3(-1, 0, 0), OLD_CUT),
    cap(last, new THREE.Vector3(1, 0, 0), OLD_CUT, variant === 1 ? -0.08 : 0),
  ])!;
  return mergeGeometries([wood, ends], true)!;
}

interface Placed {
  pos: THREE.Vector3;
  rotY: number;
  /** Tilt along the log, to follow the slope. */
  pitch: number;
  scale: number;
  variant: number;
}

/**
 * Old stumps and fallen logs scattered among the trees. Own random stream, so
 * nothing else on the island moves. Kept off the trails.
 */
export class Deadwood {
  readonly group = new THREE.Group();

  constructor(seed: number, terrain: Terrain, trees: THREE.Vector3[], rapier: typeof RAPIER, world: RAPIER.World) {
    const rand = mulberry32(seed ^ 0xdeadd);
    const cell = 4;
    const grid = new Map<string, THREE.Vector3[]>();
    const add = (p: THREE.Vector3) => {
      const key = `${Math.floor(p.x / cell)},${Math.floor(p.z / cell)}`;
      const list = grid.get(key);
      if (list) list.push(p);
      else grid.set(key, [p]);
    };
    const near = (x: number, z: number, r: number) => {
      const cx = Math.floor(x / cell);
      const cz = Math.floor(z / cell);
      for (let i = -1; i <= 1; i++) {
        for (let j = -1; j <= 1; j++) {
          for (const p of grid.get(`${cx + i},${cz + j}`) ?? []) if (Math.hypot(p.x - x, p.z - z) < r) return true;
        }
      }
      return false;
    };
    for (const t of trees) add(t);
    const ok = (x: number, z: number, maxSlope: number) => {
      const h = terrain.heightAt(x, z);
      return h > 2.4 && h < 26 && terrain.slopeAt(x, z) < maxSlope && terrain.trailAt(x, z) < 0.05
        && Math.hypot(x - terrain.lakeCenter.x, z - terrain.lakeCenter.y) > terrain.lakeRadius + 4;
    };

    const stumps: Placed[] = [];
    const logs: Placed[] = [];
    let guard = 0;
    while (stumps.length < STUMP_COUNT && guard++ < STUMP_COUNT * 20 && trees.length) {
      const t = trees[Math.floor(rand() * trees.length)];
      const a = rand() * Math.PI * 2;
      const d = 2 + rand() * 6;
      const x = t.x + Math.cos(a) * d;
      const z = t.z + Math.sin(a) * d;
      const scale = 0.8 + rand() * 0.5;
      const rotY = rand() * Math.PI * 2;
      const variant = Math.floor(rand() * VARIANTS);
      if (!ok(x, z, 0.5) || near(x, z, 1.4)) continue;
      const pos = new THREE.Vector3(x, terrain.heightAt(x, z) - 0.04, z);
      stumps.push({ pos, rotY, pitch: 0, scale, variant });
      add(pos);
    }
    guard = 0;
    while (logs.length < LOG_COUNT && guard++ < LOG_COUNT * 30 && trees.length) {
      const t = trees[Math.floor(rand() * trees.length)];
      const a = rand() * Math.PI * 2;
      const d = 3 + rand() * 7;
      const x = t.x + Math.cos(a) * d;
      const z = t.z + Math.sin(a) * d;
      const scale = 0.85 + rand() * 0.35;
      const rotY = rand() * Math.PI * 2;
      const variant = Math.floor(rand() * VARIANTS);
      const half = (LOG_LENGTHS[variant] / 2) * scale;
      // Local +x after turning by rotY.
      const dx = Math.cos(rotY);
      const dz = -Math.sin(rotY);
      const ends = [-1, -0.5, 0, 0.5, 1].map((s) => [x + dx * half * s, z + dz * half * s]);
      if (!ends.every(([ex, ez]) => ok(ex, ez, 0.35) && !near(ex, ez, 1.3))) continue;
      const h1 = terrain.heightAt(ends[0][0], ends[0][1]);
      const h2 = terrain.heightAt(ends[4][0], ends[4][1]);
      const mid = (h1 + h2) / 2;
      // The ground must not bulge up through it or drop away under it.
      if (ends.slice(1, 4).some(([ex, ez]) => Math.abs(terrain.heightAt(ex, ez) - mid) > 0.22)) continue;
      const pos = new THREE.Vector3(x, mid - 0.05, z);
      logs.push({ pos, rotY, pitch: Math.atan2(h2 - h1, half * 2), scale, variant });
      for (const [ex, ez] of ends) add(new THREE.Vector3(ex, 0, ez));
    }

    const mats = deadwoodMaterials();
    const color = new THREE.Color();
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const e = new THREE.Euler();
    for (let v = 0; v < VARIANTS; v++) {
      for (const [list, geo] of [[stumps, buildStump(v, false)], [logs, buildLog(v)]] as const) {
        const mine = list.filter((p) => p.variant === v);
        const mesh = new THREE.InstancedMesh(geo, mats, Math.max(mine.length, 1));
        mesh.count = mine.length;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mine.forEach((p, i) => {
          e.set(0, p.rotY, p.pitch, 'YXZ');
          q.setFromEuler(e);
          m.compose(p.pos, q, new THREE.Vector3(p.scale, p.scale, p.scale));
          mesh.setMatrixAt(i, m);
          // Weathering: some darker and damp, some bleached grey.
          const k = 1.0 + rand() * 0.35;
          mesh.setColorAt(i, color.setRGB(k, k * (0.97 + rand() * 0.04), k * (0.93 + rand() * 0.06)));
          const desc = list === stumps
            ? rapier.ColliderDesc.cylinder(0.35 * p.scale, 0.3 * p.scale).setTranslation(p.pos.x, p.pos.y + 0.35 * p.scale, p.pos.z)
            : rapier.ColliderDesc.cuboid((LOG_LENGTHS[v] / 2) * p.scale, 0.22 * p.scale, 0.24 * p.scale)
              .setTranslation(p.pos.x, p.pos.y + 0.24 * p.scale, p.pos.z)
              .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
          world.createCollider(desc);
        });
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
        this.group.add(mesh);
      }
    }
  }
}
