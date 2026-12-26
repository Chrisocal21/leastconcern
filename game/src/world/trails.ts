/**
 * Dirt trails worn into the island by the resort's guests, years ago: from the
 * boat landing up to the lake, on round to the old harbour, and a climb to the
 * summit. Each one is found by a path search over the ground (gentle grades,
 * round trees and rocks, away from water), smoothed into curves, and painted
 * into the ground as packed dirt. Weathered posts with a faded paint band mark
 * the way. Built from the seed after everything else is placed, so nothing
 * about it is saved.
 */
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COVES, ISLAND_SIZE, TRAIL_MASK_SIZE, type Terrain } from './terrain';
import type { Vegetation } from './vegetation';
import type { Landing } from './landing';
import { SimplexNoise2D } from './noise';
import { mulberry32 } from './rng';

/** Path search grid, in metres (the same as the ground mesh). */
const CELL = 3;
const G = Math.round(ISLAND_SIZE / CELL) + 1;
const HALF = ISLAND_SIZE / 2;
/** Half the width of the worn dirt, in metres. */
const HALF_WIDTH = 0.95;
/** Steepest grade a trail takes (rise over run). Retried steeper if nothing fits. */
const MAX_GRADE = 0.4;
/** Trails keep this far from a trunk. */
const TRUNK_CLEAR = 1.6;
const POST_SPACING = 70;

type V2 = THREE.Vector2;

export class Trails {
  readonly group = new THREE.Group();
  /** Each trail as a smooth line of points on the ground. */
  readonly paths: V2[][] = [];

  readonly destinations: { lake: V2; summit: V2; harbour: V2 };
  /** Each trail by where it ends: to the lake (from the landing), the summit and the harbour (both from the lake). */
  readonly routes: Partial<Record<'lake' | 'summit' | 'harbour', V2[]>> = {};

  private height = new Float32Array(G * G);
  private cost = new Float32Array(G * G);
  private blocked = new Uint8Array(G * G);
  private worn = new Uint8Array(G * G);
  private noise: SimplexNoise2D;
  private treeHash = new Map<string, V2[]>();

  constructor(
    seed: number,
    private terrain: Terrain,
    landing: Landing,
    vegetation: Vegetation,
    private rapier: typeof RAPIER,
    private physicsWorld: RAPIER.World,
  ) {
    this.noise = new SimplexNoise2D(seed ^ 0x7a11);
    this.buildGrid(vegetation);

    // The trailhead: a few steps inland from the landing shed.
    const shed = new THREE.Vector2(landing.group.position.x, landing.group.position.z);
    const inland = shed.clone().sub(new THREE.Vector2(landing.end.x, landing.end.z)).normalize();
    const start = shed.clone().addScaledVector(inland, 9);
    // The junction on the lake bank, on the side facing the landing.
    const lc = terrain.lakeCenter;
    const lake = lc.clone().addScaledVector(start.clone().sub(lc).normalize(), terrain.lakeRadius + 7);
    const harbour = this.coveShore(1);
    const summit = this.summit();
    this.destinations = { lake, summit, harbour };

    const legs: Array<[V2, V2, 'lake' | 'summit' | 'harbour']> = [[start, lake, 'lake'], [lake, summit, 'summit'], [lake, harbour, 'harbour']];
    for (const [a, b, to] of legs) {
      const cells = this.search(a, b, MAX_GRADE) ?? this.search(a, b, MAX_GRADE * 1.5);
      if (!cells) continue;
      for (const c of cells) this.worn[c] = 1;
      const path = this.shape(cells, a, b);
      this.paths.push(path);
      this.routes[to] = path;
    }
    this.paint();
    this.placePosts(seed);
  }

  private index(x: number, z: number): number {
    const ix = THREE.MathUtils.clamp(Math.round((x + HALF) / CELL), 0, G - 1);
    const iz = THREE.MathUtils.clamp(Math.round((z + HALF) / CELL), 0, G - 1);
    return iz * G + ix;
  }

  /** Heights, no-go cells (water, lake) and extra cost near trees and rocks. */
  private buildGrid(vegetation: Vegetation): void {
    const t = this.terrain;
    for (let iz = 0; iz < G; iz++) {
      for (let ix = 0; ix < G; ix++) {
        const x = ix * CELL - HALF;
        const z = iz * CELL - HALF;
        const i = iz * G + ix;
        const h = t.heightAt(x, z);
        this.height[i] = h;
        const inLake = Math.hypot(x - t.lakeCenter.x, z - t.lakeCenter.y) < t.lakeRadius + 3;
        this.blocked[i] = h < 1.3 || inLake ? 1 : 0;
        // Slow noise, so a trail wanders a little instead of running dead straight.
        this.cost[i] = 0.35 * (0.5 + 0.5 * this.noise.noise(x * 0.025, z * 0.025));
      }
    }
    const add = (x: number, z: number, own: number, around: number) => {
      const ix = Math.round((x + HALF) / CELL);
      const iz = Math.round((z + HALF) / CELL);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          const jx = ix + dx;
          const jz = iz + dz;
          if (jx < 0 || jz < 0 || jx >= G || jz >= G) continue;
          this.cost[jz * G + jx] += dx === 0 && dz === 0 ? own : around;
        }
      }
    };
    for (const obj of vegetation.objects.values()) {
      const p = obj.position;
      if (obj.kind === 'tree') {
        add(p.x, p.z, 8, 1.5);
        const key = `${Math.floor(p.x / 4)},${Math.floor(p.z / 4)}`;
        const list = this.treeHash.get(key);
        const v = new THREE.Vector2(p.x, p.z);
        if (list) list.push(v);
        else this.treeHash.set(key, [v]);
      } else if (obj.kind === 'rock') add(p.x, p.z, 4, 0.5);
      else if (obj.kind === 'junk') add(p.x, p.z, 6, 1);
      else add(p.x, p.z, 1, 0);
    }
  }

  /** The first dry ground walking in from the middle of a cove. */
  private coveShore(k: number): V2 {
    const c = COVES[k];
    const ux = Math.cos(c.angle);
    const uz = Math.sin(c.angle);
    let d = c.dist * HALF;
    while (d > 20 && this.terrain.heightAt(ux * d, uz * d) < 2.2) d -= 1;
    return new THREE.Vector2(ux * d, uz * d);
  }

  /** The highest point of the island. */
  private summit(): V2 {
    let best = 0;
    for (let i = 0; i < G * G; i++) if (this.height[i] > this.height[best]) best = i;
    return new THREE.Vector2((best % G) * CELL - HALF, Math.floor(best / G) * CELL - HALF);
  }

  /**
   * A* over the grid. Steep steps cost more and too steep ones are not taken;
   * cells already on a trail are cheaper, so trails share their way.
   */
  private search(a: V2, b: V2, maxGrade: number): number[] | null {
    const start = this.index(a.x, a.y);
    const goal = this.index(b.x, b.y);
    const gx = goal % G;
    const gz = Math.floor(goal / G);
    const g = new Float32Array(G * G).fill(Infinity);
    const from = new Int32Array(G * G).fill(-1);
    const closed = new Uint8Array(G * G);
    const heap: Array<[number, number]> = [];
    const push = (f: number, i: number) => {
      heap.push([f, i]);
      let k = heap.length - 1;
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (heap[p][0] <= heap[k][0]) break;
        [heap[p], heap[k]] = [heap[k], heap[p]];
        k = p;
      }
    };
    const pop = (): number => {
      const top = heap[0][1];
      const last = heap.pop()!;
      if (heap.length > 0) {
        heap[0] = last;
        let k = 0;
        for (;;) {
          const l = k * 2 + 1;
          const r = l + 1;
          let m = k;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === k) break;
          [heap[m], heap[k]] = [heap[k], heap[m]];
          k = m;
        }
      }
      return top;
    };
    const h = (i: number) => Math.hypot((i % G) - gx, Math.floor(i / G) - gz) * CELL * 0.5;
    g[start] = 0;
    push(h(start), start);
    while (heap.length > 0) {
      const i = pop();
      if (i === goal) {
        const cells: number[] = [];
        for (let c = goal; c !== -1; c = from[c]) cells.push(c);
        return cells.reverse();
      }
      if (closed[i]) continue;
      closed[i] = 1;
      const ix = i % G;
      const iz = Math.floor(i / G);
      for (let dz = -1; dz <= 1; dz++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dz === 0) continue;
          const jx = ix + dx;
          const jz = iz + dz;
          if (jx < 0 || jz < 0 || jx >= G || jz >= G) continue;
          const j = jz * G + jx;
          if (closed[j] || (this.blocked[j] && j !== goal)) continue;
          const d = CELL * (dx !== 0 && dz !== 0 ? Math.SQRT2 : 1);
          const grade = Math.abs(this.height[j] - this.height[i]) / d;
          if (grade > maxGrade && j !== goal) continue;
          const step = d * (1 + 14 * grade * grade + this.cost[j]) * (this.worn[j] ? 0.5 : 1);
          const ng = g[i] + step;
          if (ng >= g[j]) continue;
          g[j] = ng;
          from[j] = i;
          push(ng + h(j), j);
        }
      }
    }
    return null;
  }

  /** Grid steps to a smooth line that keeps clear of trunks. */
  private shape(cells: number[], a: V2, b: V2): V2[] {
    let pts = cells
      .filter((_, k) => k % 2 === 0 || k === cells.length - 1)
      .map((c) => new THREE.Vector2((c % G) * CELL - HALF, Math.floor(c / G) * CELL - HALF));
    pts[0] = a.clone();
    pts[pts.length - 1] = b.clone();
    pts = chaikin(chaikin(chaikin(pts)));
    for (let pass = 0; pass < 3; pass++) {
      for (const p of pts) {
        for (const t of this.treesNear(p.x, p.y)) {
          const d = p.distanceTo(t);
          if (d >= TRUNK_CLEAR) continue;
          if (d < 0.01) p.x += TRUNK_CLEAR;
          else p.sub(t).multiplyScalar(TRUNK_CLEAR / d).add(t);
        }
      }
      if (pass < 2) pts = chaikin(pts);
    }
    return pts;
  }

  private treesNear(x: number, z: number): V2[] {
    const out: V2[] = [];
    const cx = Math.floor(x / 4);
    const cz = Math.floor(z / 4);
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) out.push(...(this.treeHash.get(`${cx + dx},${cz + dz}`) ?? []));
    }
    return out;
  }

  /** Stamp each trail into the ground's trail mask, a little wider and narrower as it goes. */
  private paint(): void {
    const n = TRAIL_MASK_SIZE;
    const data = this.terrain.trailMap.image.data as Uint8Array;
    const texel = ISLAND_SIZE / n;
    const p = new THREE.Vector2();
    this.paths.forEach((path, k) => {
      let run = 0;
      for (let s = 0; s < path.length - 1; s++) {
        const a = path[s];
        const b = path[s + 1];
        const len = a.distanceTo(b);
        const steps = Math.max(1, Math.ceil(len / 0.35));
        for (let q = 0; q < steps; q++) {
          p.copy(a).lerp(b, q / steps);
          run += len / steps;
          const w = HALF_WIDTH * (0.8 + 0.4 * (0.5 + 0.5 * this.noise.noise(run * 0.045, k * 7.3)));
          // Fades out on the sand, where nothing stays worn.
          const keep = THREE.MathUtils.smoothstep(this.terrain.heightAt(p.x, p.y), 1.2, 2.2);
          if (keep <= 0) continue;
          const reach = w + 0.8;
          const cx = (p.x / ISLAND_SIZE + 0.5) * n - 0.5;
          const cz = (p.y / ISLAND_SIZE + 0.5) * n - 0.5;
          const r = Math.ceil(reach / texel);
          for (let iz = Math.floor(cz) - r; iz <= Math.ceil(cz) + r; iz++) {
            for (let ix = Math.floor(cx) - r; ix <= Math.ceil(cx) + r; ix++) {
              if (ix < 0 || iz < 0 || ix >= n || iz >= n) continue;
              const d = Math.hypot(ix - cx, iz - cz) * texel;
              const v = (1 - THREE.MathUtils.smoothstep(d, w * 0.55, reach)) * keep * 255;
              const i = iz * n + ix;
              if (v > data[i]) data[i] = v;
            }
          }
        }
      }
    });
    this.terrain.trailMap.needsUpdate = true;
  }

  /**
   * Plain timber posts beside the trail, every so often and at each end, with
   * a faded paint band (two at the ends and the junction). One merged mesh.
   */
  private placePosts(seed: number): void {
    const rand = mulberry32(seed ^ 0x9057);
    const at: Array<{ x: number; z: number; bands: number }> = [];
    const side = new THREE.Vector2();
    const besideTrail = (p: V2, dir: V2, bands: number) => {
      side.set(-dir.y, dir.x).normalize();
      for (const s of [1, -1]) {
        const x = p.x + side.x * 1.7 * s;
        const z = p.y + side.y * 1.7 * s;
        if (this.treesNear(x, z).some((t) => Math.hypot(t.x - x, t.y - z) < 1.3)) continue;
        if (at.some((q) => Math.hypot(q.x - x, q.z - z) < 8)) return;
        at.push({ x, z, bands });
        return;
      }
    };
    for (const path of this.paths) {
      let run = 0;
      let next = 0;
      for (let s = 0; s < path.length - 1; s++) {
        const dir = path[s + 1].clone().sub(path[s]);
        if (run >= next) {
          besideTrail(path[s], dir, s === 0 ? 2 : 1);
          next = run + POST_SPACING;
        }
        run += dir.length();
      }
      const end = path[path.length - 1];
      besideTrail(end, end.clone().sub(path[path.length - 2]), 2);
    }

    const wood = new THREE.Color(0x6e5f4e);
    const paint = new THREE.Color(0xa45a3a);
    const parts: THREE.BufferGeometry[] = [];
    for (const p of at) {
      const y = this.terrain.heightAt(p.x, p.z) - 0.25;
      const pieces = [colored(new THREE.BoxGeometry(0.13, 1.45, 0.13).translate(0, 0.72, 0), wood, 0.6, 1.0)];
      // A sloped top sheds rain: a squashed pyramid.
      pieces.push(colored(new THREE.ConeGeometry(0.092, 0.08, 4, 1).rotateY(Math.PI / 4).translate(0, 1.49, 0), wood, 1.0, 1.0));
      for (let b = 0; b < p.bands; b++) {
        pieces.push(colored(new THREE.BoxGeometry(0.135, 0.1, 0.135).translate(0, 1.24 - b * 0.16, 0), paint, 0.85, 0.85));
      }
      const geo = mergeGeometries(pieces)!;
      const tilt = new THREE.Euler((rand() - 0.5) * 0.08, rand() * Math.PI, (rand() - 0.5) * 0.08);
      geo.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(tilt).setPosition(p.x, y, p.z));
      parts.push(geo);
      const desc = this.rapier.ColliderDesc.cuboid(0.07, 0.6, 0.07).setTranslation(p.x, y + 0.85, p.z);
      this.physicsWorld.createCollider(desc);
    }
    if (parts.length === 0) return;
    const mesh = new THREE.Mesh(mergeGeometries(parts)!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }
}

/** Corner cutting: each pass rounds every bend a little. The ends stay put. */
function chaikin(pts: V2[]): V2[] {
  if (pts.length < 3) return pts;
  const out = [pts[0].clone()];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    out.push(a.clone().lerp(b, 0.25), a.clone().lerp(b, 0.75));
  }
  out.push(pts[pts.length - 1].clone());
  return out;
}

/** Vertex colours, darker at the foot: weathered and damp low down. */
function colored(geoIn: THREE.BufferGeometry, c: THREE.Color, lo: number, hi: number): THREE.BufferGeometry {
  const geo = geoIn.index ? geoIn.toNonIndexed() : geoIn;
  geo.deleteAttribute('uv');
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const k = lo + (hi - lo) * THREE.MathUtils.clamp(pos.getY(i) / 1.4, 0, 1);
    col[i * 3] = c.r * k;
    col[i * 3 + 1] = c.g * k;
    col[i * 3 + 2] = c.b * k;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}
