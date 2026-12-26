/**
 * Ground cover: grass tufts, beach grass, ferns and lake reeds.
 * - Scenery only: no colliders, no ids, nothing saved.
 * - Own random stream, so no tree, rock or bush moves.
 * - Drawn only near the player and shrunk into the ground at the edge, so it
 *   does not pop in and stays cheap.
 */
import * as THREE from 'three';
import { MeshLambertNodeMaterial } from 'three/webgpu';
import { attribute, cameraPosition, cos, float, length, max, normalViewGeometry, positionLocal, sin, smoothstep, time, vec3 } from 'three/tsl';
import { mulberry32 } from './rng';
import type { Terrain } from './terrain';

const SCATTER_RADIUS = 270;
const TILE = 50;
/** Grass is dense, so its tiles are smaller: less hidden grass is drawn behind the player. */
const GRASS_TILE = 32;
/** Tries at a grass clump; roughly half land on grass. Each clump is 4 to 11 tufts. */
const GRASS_CLUMP_TRIES = 15000;
const FERN_COUNT = 1300;
const REED_CLUMP_TRIES = 420;

const GRASS_FADE: [number, number] = [34, 50];
const FERN_FADE: [number, number] = [60, 80];
const REED_FADE: [number, number] = [120, 140];

const COLOR_BEACH_GRASS = new THREE.Color(0x9aa070);

interface Placement {
  pos: THREE.Vector3;
  rotY: number;
  scale: number;
  color: THREE.Color;
}

interface CoverMesh {
  mesh: THREE.InstancedMesh;
  positions: THREE.Vector3[];
  distance: number;
}

/**
 * A picture graded to the island's palette, once, when it loads: leaves lose
 * their cartoon green and warm toward the dry olive ground; bark loses its
 * orange. Every leaf and bark picture on the island goes through this. Done
 * on the image (not in the shader) so bark and leaf materials stay the same
 * shape, which lets one mesh carry both without the shadow pass rebuilding.
 */
const graded = new Map<string, { textures: THREE.Texture[]; image?: HTMLCanvasElement }>();
export function gradedTexture(url: string, kind: 'leaf' | 'bark', flipY = true): THREE.Texture {
  let entry = graded.get(url);
  const tex = new THREE.Texture();
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.flipY = flipY;
  if (entry) {
    const same = entry.textures.find((t) => t.flipY === flipY);
    if (same) return same;
    entry.textures.push(tex);
    if (entry.image) {
      tex.image = entry.image;
      tex.needsUpdate = true;
    }
    return tex;
  }
  entry = { textures: [tex] };
  graded.set(url, entry);
  const e = entry;
  const [sat, mr, mg, mb] = kind === 'leaf' ? [0.55, 1.04, 1.0, 0.9] : [0.5, 0.8, 0.76, 0.72];
  new THREE.ImageLoader().load(url, (img) => {
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const p = data.data;
    for (let i = 0; i < p.length; i += 4) {
      const l = 0.3 * p[i] + 0.59 * p[i + 1] + 0.11 * p[i + 2];
      p[i] = (l + (p[i] - l) * sat) * mr;
      p[i + 1] = (l + (p[i + 1] - l) * sat) * mg;
      p[i + 2] = (l + (p[i + 2] - l) * sat) * mb;
    }
    ctx.putImageData(data, 0, 0);
    e.image = canvas;
    for (const t of e.textures) {
      t.image = canvas;
      t.needsUpdate = true;
    }
  });
  return tex;
}

/**
 * Plant material: a slow wind sway that grows with height above the root, and
 * the plant sinks into the ground as it nears the edge of its draw distance.
 */
export function swayMaterial(o: { map?: THREE.Texture; sway: number; fade: [number, number] }): MeshLambertNodeMaterial {
  // Plain diffuse lighting (Lambert), not the full physical model: plants are
  // fully rough, so the look is the same, and on the laptop it was 29 to 38 fps
  // at 125% (Dec 26). Big games light foliage the cheap way for the same reason.
  const mat = new MeshLambertNodeMaterial({ vertexColors: true, side: THREE.DoubleSide });
  if (o.map) {
    mat.map = o.map;
    mat.alphaTest = 0.45;
  }
  // The same normal on both sides of a blade or leaf, so the back is not lit as if it faced the ground.
  mat.normalNode = normalViewGeometry;
  const h = max(attribute('position', 'vec3').y, 0);
  const p = positionLocal;
  const phase = p.x.mul(0.31).add(p.z.mul(0.23));
  const bend = h.mul(h).mul(o.sway);
  const wind = vec3(sin(time.mul(1.7).add(phase)), 0, cos(time.mul(1.3).add(phase.mul(1.4))).mul(0.6)).mul(bend);
  const keep = float(1).sub(smoothstep(o.fade[0], o.fade[1], length(p.xz.sub(cameraPosition.xz))));
  mat.positionNode = p.add(wind.mul(keep)).sub(vec3(0, h.mul(float(1).sub(keep)), 0));
  return mat;
}

/**
 * A tuft of thin tapered blades leaning outward. Colours are a dark-to-light
 * gradient; the hue comes from the per-instance colour.
 */
export function buildTuft(
  rand: () => number,
  o: { blades: number; hMin: number; hMax: number; width: number; lean: number; spread: number; base: THREE.Color; tip: THREE.Color },
): THREE.BufferGeometry {
  const pos: number[] = [];
  const col: number[] = [];
  const nor: number[] = [];
  for (let b = 0; b < o.blades; b++) {
    const a = rand() * Math.PI * 2;
    const r = rand() * o.spread;
    const bx = Math.cos(a) * r;
    const bz = Math.sin(a) * r;
    const h = o.hMin + rand() * (o.hMax - o.hMin);
    const la = a + (rand() - 0.5) * 1.2;
    const lean = o.lean * (0.4 + rand() * 0.8) * h;
    const lx = Math.cos(la);
    const lz = Math.sin(la);
    const w = o.width * (0.7 + rand() * 0.6);
    const sx = (-lz * w) / 2;
    const sz = (lx * w) / 2;
    const mx = bx + lx * lean * 0.3;
    const mz = bz + lz * lean * 0.3;
    const tipY = h * (1 - 0.25 * (lean / Math.max(h, 0.01)));
    const v = [
      [bx - sx, 0, bz - sz], [bx + sx, 0, bz + sz],
      [mx - sx * 0.7, h * 0.5, mz - sz * 0.7], [mx + sx * 0.7, h * 0.5, mz + sz * 0.7],
      [bx + lx * lean, tipY, bz + lz * lean],
    ];
    const t = [0, 0, 0.5, 0.5, 1];
    // Normals lean up so blades light like the ground under them.
    const n = new THREE.Vector3(lx * 0.35, 1, lz * 0.35).normalize();
    const c = new THREE.Color();
    for (const i of [0, 1, 3, 0, 3, 2, 2, 3, 4]) {
      pos.push(v[i][0], v[i][1], v[i][2]);
      c.copy(o.base).lerp(o.tip, t[i]);
      col.push(c.r, c.g, c.b);
      nor.push(n.x, n.y, n.z);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return geo;
}

/** A fern: a ring of arching fronds, each a bent strip carrying the frond picture. */
function buildFern(rand: () => number): THREE.BufferGeometry {
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const idx: number[] = [];
  const fronds = 8;
  const rows = 4;
  for (let f = 0; f < fronds; f++) {
    const a = (f / fronds) * Math.PI * 2 + (rand() - 0.5) * 0.6;
    const len = 0.55 + rand() * 0.4;
    const wid = len * 0.42;
    const rise = 0.75 + rand() * 0.35;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const base = pos.length / 3;
    for (let r = 0; r < rows; r++) {
      const t = r / (rows - 1);
      const d = len * t + 0.03;
      const y = len * (rise * t - 0.85 * t * t) + 0.05;
      const n = new THREE.Vector3(dx * 0.3, 1, dz * 0.3).normalize();
      const shade = 0.5 + 0.55 * t;
      for (const s of [-1, 1]) {
        pos.push(dx * d - dz * s * wid * 0.5, y, dz * d + dx * s * wid * 0.5);
        nor.push(n.x, n.y, n.z);
        uv.push(s < 0 ? 0 : 1, t);
        col.push(shade * 1.5, shade * 1.55, shade * 1.25);
      }
      if (r > 0) {
        const i = base + r * 2;
        idx.push(i - 2, i - 1, i + 1, i - 2, i + 1, i);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  geo.setIndex(idx);
  return geo;
}

export class GroundCover {
  readonly group = new THREE.Group();
  private meshes: CoverMesh[] = [];
  private zero = new THREE.Matrix4().makeScale(0, 0, 0);

  constructor(seed: number, terrain: Terrain, trees: THREE.Vector3[]) {
    const rand = mulberry32(seed ^ 0x6a55);
    const inLake = (x: number, z: number, pad: number) =>
      Math.hypot(x - terrain.lakeCenter.x, z - terrain.lakeCenter.y) < terrain.lakeRadius * pad;

    // Grass: clumps of tufts in the colour of the ground under them, and a
    // few sparse tufts of pale dune grass on the upper beach.
    const grass: Placement[] = [];
    const tint = new THREE.Color();
    for (let c = 0; c < GRASS_CLUMP_TRIES; c++) {
      const x = (rand() * 2 - 1) * SCATTER_RADIUS;
      const z = (rand() * 2 - 1) * SCATTER_RADIUS;
      const h = terrain.heightAt(x, z);
      if (h < 1 || h > 34 || inLake(x, z, 1.05)) continue;
      const g = terrain.groundAt(x, z);
      const beach = g.sand > 0.6 && h < 2.6;
      if (beach) {
        if (rand() > 0.3) continue;
      } else if (g.grass + g.dry < 0.55 || g.rock > 0.3 || g.earth > 0.6 || terrain.slopeAt(x, z) > 0.6) continue;
      const n = beach ? 1 + Math.floor(rand() * 2) : 4 + Math.floor(rand() * 8);
      for (let k = 0; k < n; k++) {
        const px = x + (rand() * 2 - 1) * 2.2;
        const pz = z + (rand() * 2 - 1) * 2.2;
        const ph = terrain.heightAt(px, pz);
        if (ph < 0.9) continue;
        if (beach) tint.copy(COLOR_BEACH_GRASS);
        else terrain.groundAt(px, pz, tint);
        grass.push({
          pos: new THREE.Vector3(px, ph - 0.03, pz),
          rotY: rand() * Math.PI * 2,
          scale: 0.7 + rand() * 0.8,
          color: tint.clone().multiplyScalar(1.05 + rand() * 0.3),
        });
      }
    }

    // Ferns in the shade near trees.
    const ferns: Placement[] = [];
    for (let i = 0, guard = 0; i < FERN_COUNT && trees.length > 0 && guard++ < FERN_COUNT * 6; ) {
      const t = trees[Math.floor(rand() * trees.length)];
      const a = rand() * Math.PI * 2;
      const d = 1.2 + rand() * 3.5;
      const x = t.x + Math.cos(a) * d;
      const z = t.z + Math.sin(a) * d;
      const h = terrain.heightAt(x, z);
      if (h < 3 || inLake(x, z, 1.1) || terrain.slopeAt(x, z) > 0.6) continue;
      const g = terrain.groundAt(x, z);
      if (g.rock > 0.3 || g.sand > 0.4) continue;
      const k = 0.8 + rand() * 0.35;
      ferns.push({
        pos: new THREE.Vector3(x, h - 0.02, z),
        rotY: rand() * Math.PI * 2,
        scale: 0.75 + rand() * 0.6,
        color: new THREE.Color(k, k * (0.95 + rand() * 0.1), k * 0.85),
      });
      i++;
    }

    // Reeds in the shallows and on the wet bank of the lake.
    const reeds: Placement[] = [];
    for (let c = 0; c < REED_CLUMP_TRIES; c++) {
      const a = rand() * Math.PI * 2;
      const r = terrain.lakeRadius * (0.86 + rand() * 0.24);
      const x = terrain.lakeCenter.x + Math.cos(a) * r;
      const z = terrain.lakeCenter.y + Math.sin(a) * r;
      const n = 2 + Math.floor(rand() * 5);
      for (let k = 0; k < n; k++) {
        const px = x + (rand() * 2 - 1) * 1.3;
        const pz = z + (rand() * 2 - 1) * 1.3;
        const ph = terrain.heightAt(px, pz);
        if (ph < terrain.lakeLevel - 0.45 || ph > terrain.lakeLevel + 0.4) continue;
        const k2 = 0.85 + rand() * 0.3;
        reeds.push({
          pos: new THREE.Vector3(px, ph - 0.05, pz),
          rotY: rand() * Math.PI * 2,
          scale: 0.8 + rand() * 0.45,
          color: new THREE.Color(k2, k2, k2 * 0.9),
        });
      }
    }

    const geoRand = mulberry32(seed ^ 0x7e1d);
    const grassGeo = buildTuft(geoRand, {
      blades: 9, hMin: 0.2, hMax: 0.5, width: 0.055, lean: 0.45, spread: 0.18,
      base: new THREE.Color(0.42, 0.4, 0.34), tip: new THREE.Color(1.12, 1.1, 0.96),
    });
    const reedGeo = buildTuft(geoRand, {
      blades: 9, hMin: 1.0, hMax: 1.8, width: 0.045, lean: 0.18, spread: 0.22,
      base: new THREE.Color(0.16, 0.24, 0.1), tip: new THREE.Color(0.42, 0.55, 0.24),
    });
    const fernGeo = buildFern(geoRand);

    const frond = gradedTexture('/assets/models/quaternius-nature/Leaf_Pine_C.png', 'leaf');

    this.addLayer(grassGeo, swayMaterial({ sway: 0.35, fade: GRASS_FADE }), grass, GRASS_FADE[1], GRASS_TILE);
    this.addLayer(fernGeo, swayMaterial({ map: frond, sway: 0.18, fade: FERN_FADE }), ferns, FERN_FADE[1], TILE);
    this.addLayer(reedGeo, swayMaterial({ sway: 0.05, fade: REED_FADE }), reeds, REED_FADE[1], TILE);
  }

  /** Call every frame: tiles beyond their draw distance are not drawn. */
  update(px: number, pz: number): void {
    for (const m of this.meshes) {
      const b = m.mesh.boundingSphere;
      if (!b) continue;
      m.mesh.visible = Math.hypot(b.center.x - px, b.center.z - pz) - b.radius < m.distance;
    }
  }

  /** Hide every plant within `r` of (x, z): a hand-placed building stands there. */
  clearAround(x: number, z: number, r: number): void {
    this.clearWhere((px, pz) => Math.hypot(px - x, pz - z) <= r);
  }

  /** Take out every plant standing where `inside` says so (trails, buildings). */
  clearWhere(inside: (x: number, z: number) => boolean): void {
    for (const m of this.meshes) {
      let changed = false;
      m.positions.forEach((p, i) => {
        if (!inside(p.x, p.z)) return;
        m.mesh.setMatrixAt(i, this.zero);
        changed = true;
      });
      if (changed) m.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  /** One InstancedMesh per tile, so whole tiles can be skipped when far away. */
  private addLayer(geo: THREE.BufferGeometry, mat: THREE.Material, items: Placement[], distance: number, tile: number): void {
    const tiles = new Map<string, Placement[]>();
    for (const it of items) {
      const key = `${Math.floor(it.pos.x / tile)},${Math.floor(it.pos.z / tile)}`;
      const list = tiles.get(key);
      if (list) list.push(it);
      else tiles.set(key, [it]);
    }
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const s = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    for (const list of tiles.values()) {
      const mesh = new THREE.InstancedMesh(geo, mat, list.length);
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      list.forEach((it, i) => {
        q.setFromAxisAngle(up, it.rotY);
        s.setScalar(it.scale);
        mesh.setMatrixAt(i, m.compose(it.pos, q, s));
        mesh.setColorAt(i, it.color);
      });
      mesh.computeBoundingSphere();
      this.group.add(mesh);
      this.meshes.push({ mesh, positions: list.map((it) => it.pos), distance });
    }
  }
}
