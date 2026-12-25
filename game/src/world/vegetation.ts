/**
 * Seed-based procedural scattering of trees, rocks and bushes.
 * - InstancedMesh per object type (performance: a handful of draw calls total).
 * - Every instance has a stable string ID (`tree_0412`) so saves can record
 *   "this tree was chopped" as a world diff (CLAUDE.md conventions).
 * - Placeholder low-poly geometry for now; swapped for Quaternius GLBs later
 *   without touching the placement logic.
 */
import * as THREE from 'three';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { attribute, bumpMap, dot, float, mix, normalWorld, positionWorld, smoothstep, texture, vec3 } from 'three/tsl';
import type RAPIER from '@dimforge/rapier3d-compat';
import { mulberry32 } from './rng';
import type { Terrain } from './terrain';
import { GroundCover, gradedTexture, swayMaterial } from './groundCover';

export type WorldObjectKind = 'tree' | 'rock' | 'bush' | 'junk';

export interface WorldObject {
  id: string;
  kind: WorldObjectKind;
  position: THREE.Vector3;
  rotationY: number;
  scale: number;
  /** Which InstancedMesh + slot renders this object. */
  meshIndex: number;
  instanceIndex: number;
  colliderHandle: number | null;
  removed: boolean;
}

const TREE_COUNT = 1100;
const ROCK_COUNT = 320;
const BUSH_COUNT = 380;
/**
 * Junk piles near the shore: broken crates and drums, the resort's leftovers.
 * A stand-in source of scrap, cloth, wire and parts until the resort itself
 * is built (Phase 6). They do not come back once searched.
 */
const JUNK_COUNT = 34;
/** Boulders along the rocky stretches of coast. Scenery only: they cannot be mined. */
const SHORE_ROCK_COUNT = 340;

/** A broken crate, a rusty drum and a loose plank, one merged vertex-colored mesh. */
function buildJunkGeometry(): THREE.BufferGeometry {
  const crate = colorize(new THREE.BoxGeometry(0.7, 0.5, 0.6), new THREE.Color(0x7a5a38));
  crate.translate(-0.25, 0.25, 0);
  const lid = colorize(new THREE.BoxGeometry(0.75, 0.06, 0.3), new THREE.Color(0x5c4329));
  lid.rotateZ(0.35);
  lid.translate(-0.2, 0.58, 0.1);
  const drum = colorize(new THREE.CylinderGeometry(0.24, 0.24, 0.7, 8), new THREE.Color(0x4f5d63));
  drum.rotateZ(Math.PI / 2);
  drum.translate(0.4, 0.24, 0.25);
  const rust = colorize(new THREE.CylinderGeometry(0.245, 0.245, 0.12, 8), new THREE.Color(0x8a4b2a));
  rust.rotateZ(Math.PI / 2);
  rust.translate(0.55, 0.24, 0.25);
  const plank = colorize(new THREE.BoxGeometry(1.1, 0.04, 0.16), new THREE.Color(0x9a8160));
  plank.rotateY(0.6);
  plank.translate(0.1, 0.03, -0.35);
  return mergeGeometries([crate, lid, drum, rust, plank], false)!;
}
/** Plants are drawn in square tiles this big, so off-screen tiles can be skipped. */
const TILE_SIZE = 80;
/** The fog is solid at 420 m, so anything farther is invisible: do not draw it. */
const DRAW_DISTANCE = 430;
const ISLAND_SCATTER_RADIUS = 270;
/** Trees closer than this show the detailed model; farther ones show the simple tree. */
const NEAR_DISTANCE = 28;
/** Most detailed trees shown at once, per type (keeps the triangle count bounded). */
const NEAR_MAX = 10;

function colorize(geoIn: THREE.BufferGeometry, color: THREE.Color): THREE.BufferGeometry {
  // mergeGeometries refuses to mix indexed (cylinder/cone) with non-indexed
  // (icosahedron) geometry — normalize everything to non-indexed.
  const geo = geoIn.index ? geoIn.toNonIndexed() : geoIn;
  const count = geo.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geo;
}

/** Darker at the bottom of a part, lighter at the top, so shapes read as lit from above. */
function shade(geo: THREE.BufferGeometry, lo: number, hi: number): THREE.BufferGeometry {
  geo.computeBoundingBox();
  const { min, max } = geo.boundingBox!;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const col = geo.attributes.color as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const k = lo + (hi - lo) * THREE.MathUtils.clamp((pos.getY(i) - min.y) / Math.max(0.001, max.y - min.y), 0, 1);
    col.setXYZ(i, col.getX(i) * k, col.getY(i) * k, col.getZ(i) * k);
  }
  return geo;
}

/**
 * Flat picture cards (leaves, branches), all in one geometry. Each card is a
 * quad from `base` along `along` (picture bottom to top) and across `side`.
 * Normals point away from a centre, so a crown lights like one soft shape.
 */
class Cards {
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

/** A tapered bark cylinder with the bark picture wrapped round it, darker at the foot. */
function barkPart(rTop: number, rBottom: number, h: number, wraps: number): THREE.BufferGeometry {
  const cyl = new THREE.CylinderGeometry(rTop, rBottom, h, 7, 1, true).translate(0, h / 2, 0);
  const uv = cyl.attributes.uv as THREE.BufferAttribute;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * wraps, uv.getY(i) * h * 0.5);
  return shade(colorize(cyl, new THREE.Color(1, 1, 1)), 0.55, 1.0);
}

/**
 * Pine tree, the far stand-in for the detailed pine model: a bark trunk and
 * whorls of drooping branch cards that get shorter toward the top. Groups:
 * bark, then needles.
 */
function buildPineGeometry(): THREE.BufferGeometry {
  const rand = mulberry32(0x9e1);
  const trunk = barkPart(0.12, 0.34, 8.2, 2);
  const cards = new Cards();
  const center = new THREE.Vector3(0, 4.6, 0);
  const tints = [new THREE.Color(1.05, 1.05, 0.95), new THREE.Color(0.95, 1.0, 0.9), new THREE.Color(1.15, 1.1, 0.95)];
  const shadeAt = (y: number, t: number) => 0.45 + 0.35 * t + 0.35 * Math.min(1, y / 8.5);
  const whorls = 7;
  for (let w = 0; w < whorls; w++) {
    const f = w / (whorls - 1);
    const y = 1.7 + f * 6.0;
    const len = 3.4 * (1 - f) + 0.9;
    const count = Math.round(7 - f * 3);
    for (let c = 0; c < count; c++) {
      const a = ((c + rand() * 0.6) / count) * Math.PI * 2 + w * 0.9;
      const droop = 0.25 + rand() * 0.3 + (1 - f) * 0.15;
      const dir = new THREE.Vector3(Math.cos(a) * Math.cos(droop), -Math.sin(droop) + 0.15, Math.sin(a) * Math.cos(droop));
      const along = dir.clone().multiplyScalar(len * (0.85 + rand() * 0.3));
      // Tilt the card round its own branch, so it is seen from below and from the side.
      const flat = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a));
      const roll = (rand() - 0.5) * 1.2;
      const side = flat.applyAxisAngle(dir, roll).multiplyScalar(len * 0.8);
      cards.add(new THREE.Vector3(0, y + rand() * 0.4, 0).addScaledVector(dir, -0.15), along, side, center, shadeAt, tints[c % 3]);
    }
  }
  // The tip: two upright crossed cards.
  for (const a of [0, Math.PI / 2]) {
    cards.add(new THREE.Vector3(0, 7.2, 0), new THREE.Vector3(0, 1.6, 0), new THREE.Vector3(Math.cos(a), 0, Math.sin(a)).multiplyScalar(1.1), center, shadeAt, tints[2]);
  }
  return mergeGeometries([trunk, cards.build()], true)!;
}

/**
 * Olive tree, the far stand-in for the detailed leafy model: a short trunk,
 * three limbs, and a crown of leaf cards round three clumps. Groups: bark,
 * then leaves.
 */
function buildOliveGeometry(): THREE.BufferGeometry {
  const rand = mulberry32(0x011e);
  const parts = [barkPart(0.2, 0.38, 3.2, 2)];
  const clumps = [
    { c: new THREE.Vector3(0, 4.6, 0), r: 1.7 },
    { c: new THREE.Vector3(1.1, 4.1, 0.6), r: 1.25 },
    { c: new THREE.Vector3(-1.0, 4.0, -0.7), r: 1.2 },
  ];
  const fork = new THREE.Vector3(0, 2.6, 0);
  for (const { c } of clumps.slice(1)) {
    const reach = c.clone().sub(fork);
    const limb = barkPart(0.07, 0.15, reach.length() * 0.8, 1);
    limb.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), reach.normalize()));
    parts.push(limb.translate(fork.x, fork.y, fork.z));
  }
  const cards = new Cards();
  const center = new THREE.Vector3(0, 4.3, 0);
  const tints = [new THREE.Color(1.0, 1.0, 0.9), new THREE.Color(0.9, 0.95, 0.85), new THREE.Color(1.1, 1.05, 0.9)];
  const shadeAt = (y: number) => 0.4 + 0.65 * THREE.MathUtils.clamp((y - 2.6) / 3.6, 0, 1);
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  for (const { c, r } of clumps) {
    const n = Math.round(26 * r * r);
    for (let i = 0; i < n; i++) {
      const dir = new THREE.Vector3(rand() * 2 - 1, rand() * 1.4 - 0.5, rand() * 2 - 1).normalize();
      const at = dir.clone().multiplyScalar(r * (0.45 + rand() * 0.5)).multiply(new THREE.Vector3(1, 0.75, 1)).add(c);
      const size = 0.9 + rand() * 0.5;
      q.setFromEuler(e.set(rand() * Math.PI, rand() * Math.PI * 2, rand() * Math.PI));
      const along = new THREE.Vector3(0, size, 0).applyQuaternion(q);
      const side = new THREE.Vector3(size, 0, 0).applyQuaternion(q);
      cards.add(at.addScaledVector(along, -0.5), along, side, center, shadeAt, tints[i % 3]);
    }
  }
  const bark = mergeGeometries(parts)!;
  return mergeGeometries([bark, cards.build()], true)!;
}

const NATURE = '/assets/models/quaternius-nature/';
/** Tree sway and fade. Bark and leaves use the same values, so the two materials match in the shadow pass. */
const TREE_SWAY = { sway: 0.002, fade: [DRAW_DISTANCE, DRAW_DISTANCE + 20] as [number, number] };

/** Bark: the same graded bark picture as the detailed models, swaying with the crown.
 *  The detailed models (glTF) expect pictures the other way up: `flipY` false. */
function buildBarkMaterial(flipY = true): THREE.Material {
  return swayMaterial({ map: gradedTexture(NATURE + 'Bark_NormalTree.png', 'bark', flipY), ...TREE_SWAY });
}

function buildLeafMaterial(file: string, flipY = true): THREE.Material {
  return swayMaterial({ map: gradedTexture(NATURE + file, 'leaf', flipY), ...TREE_SWAY });
}

/** Push each corner in or out by a repeatable amount. Corners that share a spot
 *  move together, so the shape stays closed. */
function roughen(geoIn: THREE.BufferGeometry, amount: number): THREE.BufferGeometry {
  const geo = geoIn.index ? geoIn.toNonIndexed() : geoIn;
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const k = Math.sin(v.x * 12.9898 + v.y * 78.233 + v.z * 37.719) * 43758.5453;
    const n = (k - Math.floor(k)) * 2 - 1;
    v.multiplyScalar(1 + n * amount);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

const ROCK_SHAPES = 4;

/**
 * One rock shape. A lumpy ball with flat slices cut off it, like split stone:
 * flat faces, sharp edges where faces meet, rounded where they do not.
 * About a third sits below y 0, so placed rocks look settled into the ground.
 */
function buildRockGeometry(variant: number): THREE.BufferGeometry {
  const rand = mulberry32(0x70c4 + variant * 977);
  let geo: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, 3);
  geo.deleteAttribute('normal');
  geo.deleteAttribute('uv');
  geo = mergeVertices(geo);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  const sx = 0.95 + rand() * 0.35;
  const sy = 0.6 + rand() * 0.35;
  const sz = 0.8 + rand() * 0.3;
  const ph = [rand() * 6, rand() * 6, rand() * 6];
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const n = 0.5 * Math.sin(v.x * 2.3 + v.y * 1.1 + ph[0]) + 0.3 * Math.sin(v.z * 3.7 - v.x * 1.9 + ph[1]) + 0.2 * Math.sin(v.y * 5.3 + v.z * 4.1 + ph[2]);
    v.multiplyScalar(1 + n * 0.14);
    pos.setXYZ(i, v.x * sx, v.y * sy, v.z * sz);
  }
  // Slice off flat faces. Mostly from the sides and top; the bottom is buried anyway.
  const cut = new THREE.Vector3();
  const cuts = 10 + Math.floor(rand() * 4);
  for (let c = 0; c < cuts; c++) {
    cut.set(rand() * 2 - 1, rand() * 1.6 - 0.4, rand() * 2 - 1).normalize();
    let reach = 0;
    for (let i = 0; i < pos.count; i++) reach = Math.max(reach, v.fromBufferAttribute(pos, i).dot(cut));
    const d = reach * (0.62 + rand() * 0.22);
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const s = v.dot(cut);
      if (s > d) pos.setXYZ(i, v.x - cut.x * (s - d), v.y - cut.y * (s - d), v.z - cut.z * (s - d));
    }
  }
  // Fit to the old size (about 1 m across at scale 1) and sink a third into the ground.
  geo.computeBoundingBox();
  const box = geo.boundingBox!;
  const k = 1.05 / Math.max(box.max.x - box.min.x, box.max.z - box.min.z) * 2;
  geo.scale(k, k, k);
  geo.computeBoundingBox();
  const lo = box.min.y;
  const hi = box.max.y;
  geo.translate(0, -(lo + 0.35 * (hi - lo)), 0);
  // Darker low down and in the hollows, plus a little variety per corner.
  const colors = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const up = THREE.MathUtils.clamp((v.y + 0.2) / 1.0, 0, 1);
    const tone = (0.78 + 0.22 * up) * (0.93 + 0.07 * rand());
    colors[i * 3] = tone;
    colors[i * 3 + 1] = tone;
    colors[i * 3 + 2] = tone;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return toCreasedNormals(geo, 0.5);
}

/**
 * Weathered pale stone (Poly Haven rock_boulder_dry) projected from three
 * sides so it does not stretch on steep faces, at two sizes so it has detail
 * up close. The picture's light and dark also bump the lighting, so cracks
 * and pits catch the sun. Moss on the tops and damp earth at the foot tie it
 * into the ground.
 */
function buildRockMaterial(): MeshStandardNodeMaterial {
  const t = new THREE.TextureLoader().load('/assets/textures/rocks/rock_boulder_dry.jpg');
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const n = normalWorld.abs();
  const w = n.div(n.x.add(n.y).add(n.z));
  const tri = (scale: number) => {
    const p = positionWorld.mul(scale);
    return texture(t, p.zy).rgb.mul(w.x)
      .add(texture(t, p.xz).rgb.mul(w.y))
      .add(texture(t, p.xy).rgb.mul(w.z));
  };
  const lum = vec3(0.3, 0.59, 0.11);
  const big = tri(0.4);
  const fine = dot(tri(1.6), lum);
  // The fine layer only adds light and dark (the picture averages about 0.34).
  const detail = fine.div(0.34).sub(1).mul(0.5).add(1);
  const stone = big.mul(detail).mul(vec3(1.0, 0.98, 0.94)).mul(attribute('color', 'vec3'));
  const grey = dot(stone, lum).mul(2.6);
  const moss = smoothstep(0.65, 0.92, normalWorld.y).mul(smoothstep(0.3, 0.7, grey)).mul(0.5);
  const mossy = mix(stone, vec3(0.2, 0.23, 0.1).mul(grey.add(0.4)), moss);
  const foot = smoothstep(-0.05, 0.3, attribute('position', 'vec3').y);
  const mat = new MeshStandardNodeMaterial({ roughness: 0.92, metalness: 0 });
  mat.colorNode = mix(vec3(0.16, 0.12, 0.08).mul(grey.add(0.5)), mossy, foot.mul(0.7).add(0.3));
  mat.normalNode = bumpMap(dot(big, lum).mul(0.5).add(fine), float(1.2));
  return mat;
}

/**
 * Bush: a small dark core (so you cannot see through it) wrapped in leaf cards
 * that carry a photo of real leaves. Two material groups: core, then leaves.
 */
function buildBushGeometry(): THREE.BufferGeometry {
  const lump = (r: number, x: number, y: number, z: number, c: number) =>
    shade(colorize(roughen(new THREE.IcosahedronGeometry(r, 0).scale(1, 0.8, 1).translate(x, y, z), 0.3), new THREE.Color(c)), 0.55, 0.9);
  const core = mergeGeometries([
    lump(0.3, 0, 0.42, 0, 0x4f5a34),
    lump(0.22, 0.2, 0.36, 0.08, 0x56603a),
    lump(0.2, -0.18, 0.34, 0.06, 0x4a5430),
    lump(0.2, 0.03, 0.36, -0.2, 0x525c36),
  ]);
  return mergeGeometries([core, buildBushLeaves()], true);
}

function buildBushLeaves(): THREE.BufferGeometry {
  const rand = mulberry32(0xb05);
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const col: number[] = [];
  const center = new THREE.Vector3(0, 0.38, 0);
  const tints = [new THREE.Color(1.1, 1.1, 0.95), new THREE.Color(0.95, 1.0, 0.88), new THREE.Color(1.2, 1.15, 0.95)];
  const corners: Array<[number, number]> = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];
  const q = new THREE.Quaternion();
  const e = new THREE.Euler();
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let c = 0; c < 30; c++) {
    const dir = new THREE.Vector3(rand() * 2 - 1, rand() * 1.1 - 0.35, rand() * 2 - 1).normalize();
    const at = dir.clone().multiplyScalar(0.42 + rand() * 0.22).multiply(new THREE.Vector3(1, 0.8, 1)).add(center);
    const size = 0.5 + rand() * 0.3;
    q.setFromEuler(e.set(rand() * Math.PI, rand() * Math.PI * 2, rand() * Math.PI));
    const tint = tints[Math.floor(rand() * tints.length)];
    for (const [cx, cy] of corners) {
      v.set(cx * size, cy * size, 0).applyQuaternion(q).add(at);
      pos.push(v.x, Math.max(v.y, 0.02), v.z);
      // Normals point away from the middle, so the bush lights like one soft round shape.
      n.copy(v).sub(center).normalize().add(dir).normalize();
      nor.push(n.x, n.y, n.z);
      uv.push(cx + 0.5, cy + 0.5);
      // Darker low and inside, brighter on top.
      const k = 0.55 + 0.5 * THREE.MathUtils.clamp(v.y / 0.9, 0, 1);
      col.push(tint.r * k, tint.g * k, tint.b * k);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return geo;
}

function buildBushLeafMaterial(): THREE.Material {
  return swayMaterial({ map: gradedTexture(NATURE + 'Leaves_NormalTree_C.png', 'leaf'), sway: 0.05, fade: [DRAW_DISTANCE, DRAW_DISTANCE + 20] });
}

export class Vegetation {
  readonly group = new THREE.Group();
  readonly objects = new Map<string, WorldObject>();

  private meshes: THREE.InstancedMesh[] = [];
  private zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
  private handleToId = new Map<number, string>();
  private treeRecords: Array<{ obj: WorldObject; olive: boolean }> = [];
  private near: Array<{ mesh: THREE.InstancedMesh; olive: boolean; current: WorldObject[] }> = [];
  private nearDirty = true;
  private lastNearX = 1e9;
  private lastNearZ = 1e9;
  private cover: GroundCover;

  constructor(
    seed: number,
    terrain: Terrain,
    private rapier: typeof RAPIER,
    private physicsWorld: RAPIER.World,
  ) {
    const rand = mulberry32(seed ^ 0x7ee5);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true });

    const pineGeo = buildPineGeometry();
    const oliveGeo = buildOliveGeometry();
    const rockGeos = Array.from({ length: ROCK_SHAPES }, (_, k) => buildRockGeometry(k));
    const bushGeo = buildBushGeometry();

    // Deterministic placement: sample candidate spots, keep the valid ones.
    const trees: Array<{ pos: THREE.Vector3; olive: boolean }> = [];
    const rocks: THREE.Vector3[] = [];
    const bushes: THREE.Vector3[] = [];

    const isNearLake = (x: number, z: number) =>
      Math.hypot(x - terrain.lakeCenter.x, z - terrain.lakeCenter.y) < terrain.lakeRadius + 4;

    let guard = 0;
    while (trees.length < TREE_COUNT && guard++ < TREE_COUNT * 12) {
      const x = (rand() * 2 - 1) * ISLAND_SCATTER_RADIUS;
      const z = (rand() * 2 - 1) * ISLAND_SCATTER_RADIUS;
      const h = terrain.heightAt(x, z);
      if (h < 2.4 || h > 26 || terrain.slopeAt(x, z) > 0.5 || isNearLake(x, z)) continue;
      // Olives near the coast, pines higher up.
      trees.push({ pos: new THREE.Vector3(x, h, z), olive: h < 7 ? rand() < 0.7 : rand() < 0.15 });
    }
    guard = 0;
    while (rocks.length < ROCK_COUNT && guard++ < ROCK_COUNT * 12) {
      const x = (rand() * 2 - 1) * ISLAND_SCATTER_RADIUS;
      const z = (rand() * 2 - 1) * ISLAND_SCATTER_RADIUS;
      const h = terrain.heightAt(x, z);
      if (h < 1 || terrain.slopeAt(x, z) > 0.8 || isNearLake(x, z)) continue;
      rocks.push(new THREE.Vector3(x, h, z));
    }
    guard = 0;
    while (bushes.length < BUSH_COUNT && guard++ < BUSH_COUNT * 12) {
      const x = (rand() * 2 - 1) * ISLAND_SCATTER_RADIUS;
      const z = (rand() * 2 - 1) * ISLAND_SCATTER_RADIUS;
      const h = terrain.heightAt(x, z);
      if (h < 1.6 || h > 20 || terrain.slopeAt(x, z) > 0.55 || isNearLake(x, z)) continue;
      bushes.push(new THREE.Vector3(x, h, z));
    }

    const pines = trees.filter((t) => !t.olive);
    const olives = trees.filter((t) => t.olive);

    const barkMat = buildBarkMaterial();
    const pineSlot = this.buildTiles(pineGeo, [barkMat, buildLeafMaterial('Leaf_Pine_C.png')], pines.map((t) => t.pos), true);
    const oliveSlot = this.buildTiles(oliveGeo, [barkMat, buildLeafMaterial('Leaves_NormalTree_C.png')], olives.map((t) => t.pos), true);
    // Shape picked by placement order, so no random number is used and nothing else moves.
    const rockMat = buildRockMaterial();
    const rockSlots = rockGeos.map((g, k) => this.buildTiles(g, rockMat, rocks.filter((_, i) => i % ROCK_SHAPES === k), true));
    const bushSlot = this.buildTiles(bushGeo, [mat, buildBushLeafMaterial()], bushes, false);
    this.cover = new GroundCover(seed, terrain, trees.map((t) => t.pos));
    this.group.add(this.cover.group);

    // Junk piles use their own random stream, so adding them never moves an
    // existing tree, rock or bush (old saves name those by placement order).
    const junkRand = mulberry32(seed ^ 0x5a1e);
    const junk: THREE.Vector3[] = [];
    guard = 0;
    while (junk.length < JUNK_COUNT && guard++ < JUNK_COUNT * 40) {
      const a = junkRand() * Math.PI * 2;
      const d = ISLAND_SCATTER_RADIUS * (0.55 + junkRand() * 0.5);
      const x = Math.cos(a) * d;
      const z = Math.sin(a) * d;
      const h = terrain.heightAt(x, z);
      if (h < 1.2 || h > 6 || terrain.slopeAt(x, z) > 0.35 || isNearLake(x, z)) continue;
      junk.push(new THREE.Vector3(x, h, z));
    }
    const junkSlot = this.buildTiles(buildJunkGeometry(), mat, junk, true);
    this.placeShoreRocks(seed, terrain, rockGeos, rockMat);
    junk.forEach((pos, i) => {
      const rotY = junkRand() * Math.PI * 2;
      const id = `junk_${String(i).padStart(4, '0')}`;
      const slot = junkSlot(pos);
      this.setInstance(slot.mesh, slot.instanceIndex, pos, rotY, 1);
      this.register({
        id, kind: 'junk', position: pos, rotationY: rotY, scale: 1,
        meshIndex: slot.meshIndex, instanceIndex: slot.instanceIndex,
        colliderHandle: this.createJunkCollider(pos, rotY), removed: false,
      });
    });

    // IDs are assigned in deterministic placement order.
    let treeId = 0;
    for (const [listIndex, list] of [pines, olives].entries()) {
      const slotFor = listIndex === 0 ? pineSlot : oliveSlot;
      list.forEach((t) => {
        const scale = 0.8 + rand() * 0.6;
        const rotY = rand() * Math.PI * 2;
        const id = `tree_${String(treeId++).padStart(4, '0')}`;
        const slot = slotFor(t.pos);
        this.setInstance(slot.mesh, slot.instanceIndex, t.pos, rotY, scale);
        const treeObj: WorldObject = {
          id, kind: 'tree', position: t.pos, rotationY: rotY, scale,
          meshIndex: slot.meshIndex, instanceIndex: slot.instanceIndex,
          colliderHandle: this.createTrunkCollider(t.pos, scale), removed: false,
        };
        this.register(treeObj);
        this.treeRecords.push({ obj: treeObj, olive: t.olive });
      });
    }
    rocks.forEach((pos, i) => {
      const scale = 0.5 + rand() * 1.3;
      const rotY = rand() * Math.PI * 2;
      const id = `rock_${String(i).padStart(4, '0')}`;
      const slot = rockSlots[i % ROCK_SHAPES](pos);
      this.setInstance(slot.mesh, slot.instanceIndex, pos, rotY, scale);
      // Big rocks block movement; small ones get a sensor so they are still
      // raycast-harvestable without tripping the character controller.
      this.register({
        id, kind: 'rock', position: pos, rotationY: rotY, scale,
        meshIndex: slot.meshIndex, instanceIndex: slot.instanceIndex,
        colliderHandle: this.createRockCollider(pos, scale, scale <= 0.8), removed: false,
      });
    });
    bushes.forEach((pos, i) => {
      const scale = 0.7 + rand() * 0.8;
      const rotY = rand() * Math.PI * 2;
      const id = `bush_${String(i).padStart(4, '0')}`;
      const slot = bushSlot(pos);
      this.setInstance(slot.mesh, slot.instanceIndex, pos, rotY, scale);
      this.register({
        id, kind: 'bush', position: pos, rotationY: rotY, scale,
        meshIndex: slot.meshIndex, instanceIndex: slot.instanceIndex,
        colliderHandle: this.createBushSensor(pos, scale), removed: false,
      });
    });

    for (const mesh of this.meshes) {
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }

  /**
   * Call every frame with the player's position: tiles farther than the fog
   * distance are not drawn at all. (Tiles outside the camera view are skipped
   * by Three.js itself, because each tile has its own bounding sphere.)
   */
  updateCulling(px: number, pz: number): void {
    for (const mesh of this.meshes) {
      const b = mesh.boundingSphere;
      if (!b) continue;
      mesh.visible = Math.hypot(b.center.x - px, b.center.z - pz) - b.radius < DRAW_DISTANCE;
    }
    this.cover.update(px, pz);
    this.updateNear(px, pz);
  }

  /**
   * Per-tree detail: the nearest trees use the detailed model, and their simple
   * stand-ins are hidden. Rechecked only when the player has moved a few metres.
   */
  private updateNear(px: number, pz: number): void {
    if (this.near.length === 0) return;
    if (!this.nearDirty && Math.hypot(px - this.lastNearX, pz - this.lastNearZ) < 3) return;
    this.nearDirty = false;
    this.lastNearX = px;
    this.lastNearZ = pz;
    for (const n of this.near) {
      const candidates: Array<{ obj: WorldObject; d: number }> = [];
      for (const r of this.treeRecords) {
        if (r.olive !== n.olive || r.obj.removed) continue;
        const d = Math.hypot(r.obj.position.x - px, r.obj.position.z - pz);
        if (d < NEAR_DISTANCE) candidates.push({ obj: r.obj, d });
      }
      candidates.sort((a, b) => a.d - b.d);
      const chosen = candidates.slice(0, NEAR_MAX).map((c) => c.obj);
      const chosenSet = new Set(chosen);
      const touched = new Set<number>();
      for (const o of n.current) {
        if (chosenSet.has(o) || o.removed) continue;
        const far = this.meshes[o.meshIndex];
        this.setInstance(far, o.instanceIndex, o.position, o.rotationY, o.scale);
        touched.add(o.meshIndex);
      }
      chosen.forEach((o, i) => {
        this.setInstance(n.mesh, i, o.position, o.rotationY, o.scale);
        const far = this.meshes[o.meshIndex];
        far.setMatrixAt(o.instanceIndex, this.zeroMatrix);
        touched.add(o.meshIndex);
      });
      for (const idx of touched) this.meshes[idx].instanceMatrix.needsUpdate = true;
      n.mesh.count = chosen.length;
      n.mesh.instanceMatrix.needsUpdate = true;
      n.current = chosen;
    }
  }

  /**
   * Add detailed tree models for trees near the player. Loads in the
   * background: until it finishes (or if it fails) the simple trees are used.
   */
  async upgradeTrees(): Promise<void> {
    const loader = new GLTFLoader();
    const base = '/assets/models/quaternius-nature/';
    const load = async (file: string) => {
      const gltf = await loader.loadAsync(base + file);
      gltf.scene.updateMatrixWorld(true);
      const geos: THREE.BufferGeometry[] = [];
      const mats: THREE.Material[] = [];
      gltf.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        const g = m.geometry.clone().applyMatrix4(m.matrixWorld);
        for (const name of Object.keys(g.attributes)) {
          if (!['position', 'normal', 'uv'].includes(name)) g.deleteAttribute(name);
        }
        const src = m.material as THREE.MeshStandardMaterial;
        if (!src.name.startsWith('Bark')) {
          // Leaf normals point out from the crown, like the far trees, so the underside is not black.
          g.computeBoundingBox();
          const c = g.boundingBox!.getCenter(new THREE.Vector3());
          const p = g.attributes.position as THREE.BufferAttribute;
          const nrm = g.attributes.normal as THREE.BufferAttribute;
          const v = new THREE.Vector3();
          for (let i = 0; i < p.count; i++) {
            v.fromBufferAttribute(p, i).sub(c).normalize();
            v.y += 0.35;
            v.normalize();
            nrm.setXYZ(i, v.x, v.y, v.z);
          }
        }
        geos.push(g);
        // Same graded bark and leaves as the far trees, so the swap does not show.
        if (src.name.startsWith('Bark')) mats.push(buildBarkMaterial(false));
        else if (src.name === 'Leaves_Pine') mats.push(buildLeafMaterial('Leaf_Pine_C.png', false));
        else mats.push(buildLeafMaterial('Leaves_NormalTree_C.png', false));
      });
      return { geo: mergeGeometries(geos, true), mats };
    };
    const models = [
      { olive: false, ...(await load('Pine_5.gltf')) },
      { olive: true, ...(await load('CommonTree_5.gltf')) },
    ];
    for (const m of models) {
      const mesh = new THREE.InstancedMesh(m.geo, m.mats, NEAR_MAX);
      mesh.count = 0;
      mesh.castShadow = true;
      // Up close the crown shadows itself almost black; the far trees are soft enough not to.
      mesh.receiveShadow = false;
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.near.push({ mesh, olive: m.olive, current: [] });
    }
    this.nearDirty = true;
  }

  /**
   * Clusters of boulders at the waterline on the rocky stretches of coast,
   * half in the sea. Own random stream, so no tree, rock or bush moves.
   */
  private placeShoreRocks(seed: number, terrain: Terrain, geos: THREE.BufferGeometry[], mat: THREE.Material): void {
    const rand = mulberry32(seed ^ 0x5407e);
    const placed: Array<{ pos: THREE.Vector3; scale: number; rotY: number }> = [];
    let guard = 0;
    while (placed.length < SHORE_ROCK_COUNT && guard++ < SHORE_ROCK_COUNT * 30) {
      // Walk in from the open sea to the first ground near the waterline.
      const a = rand() * Math.PI * 2;
      const ux = Math.cos(a);
      const uz = Math.sin(a);
      let d = 298;
      while (d > 120 && terrain.heightAt(ux * d, uz * d) < -0.8) d -= 1.5;
      if (d <= 120 || terrain.rockyShoreAt(ux * d, uz * d) < 0.45) continue;
      const cluster = 2 + Math.floor(rand() * 4);
      for (let k = 0; k < cluster && placed.length < SHORE_ROCK_COUNT; k++) {
        const x = ux * d + (rand() * 2 - 1) * 5;
        const z = uz * d + (rand() * 2 - 1) * 5;
        const h = terrain.heightAt(x, z);
        if (h < -1.6 || h > 1.8) continue;
        const scale = 0.6 + rand() * rand() * 2.2;
        // Sunk into the ground, so they look settled and not dropped on top.
        placed.push({ pos: new THREE.Vector3(x, h - 0.15 * scale, z), scale, rotY: rand() * Math.PI * 2 });
      }
    }
    const slotFors = geos.map((g, k) => this.buildTiles(g, mat, placed.filter((_, i) => i % geos.length === k).map((p) => p.pos), true));
    placed.forEach((p, i) => {
      const slot = slotFors[i % geos.length](p.pos);
      this.setInstance(slot.mesh, slot.instanceIndex, p.pos, p.rotY, p.scale);
      if (p.scale > 0.8) this.createRockCollider(p.pos, p.scale, false);
    });
  }

  /**
   * One InstancedMesh per tile. Returns a function that hands out the next free
   * slot in the right tile for a given position.
   */
  private buildTiles(
    geo: THREE.BufferGeometry,
    mat: THREE.Material | THREE.Material[],
    positions: THREE.Vector3[],
    castShadow: boolean,
  ): (pos: THREE.Vector3) => { mesh: THREE.InstancedMesh; meshIndex: number; instanceIndex: number } {
    const keyOf = (p: THREE.Vector3) => `${Math.floor(p.x / TILE_SIZE)},${Math.floor(p.z / TILE_SIZE)}`;
    const counts = new Map<string, number>();
    for (const p of positions) counts.set(keyOf(p), (counts.get(keyOf(p)) ?? 0) + 1);
    const tiles = new Map<string, { mesh: THREE.InstancedMesh; meshIndex: number; next: number }>();
    for (const [key, count] of counts) {
      const mesh = this.createInstancedMesh(geo, mat, count, castShadow);
      tiles.set(key, { mesh, meshIndex: this.meshes.length - 1, next: 0 });
    }
    return (pos) => {
      const t = tiles.get(keyOf(pos))!;
      return { mesh: t.mesh, meshIndex: t.meshIndex, instanceIndex: t.next++ };
    };
  }

  /** Apply a saved world diff: hide every object recorded as removed. */
  applyRemovedIds(removedIds: string[]): void {
    for (const id of removedIds) this.removeObject(id);
  }

  removeObject(id: string): void {
    const obj = this.objects.get(id);
    if (!obj || obj.removed) return;
    obj.removed = true;
    const mesh = this.meshes[obj.meshIndex];
    mesh.setMatrixAt(obj.instanceIndex, this.zeroMatrix);
    mesh.instanceMatrix.needsUpdate = true;
    this.nearDirty = true;
    if (obj.colliderHandle !== null) {
      const collider = this.physicsWorld.getCollider(obj.colliderHandle);
      if (collider) this.physicsWorld.removeCollider(collider, false);
      this.handleToId.delete(obj.colliderHandle);
      obj.colliderHandle = null;
    }
  }

  /**
   * Take every object within `r` of (x, z) out of the world for good (a
   * hand-placed building stands there). They leave the map, so they never
   * regrow and old saves keep their ids.
   */
  clearAround(x: number, z: number, r: number): void {
    this.cover.clearAround(x, z, r);
    for (const obj of [...this.objects.values()]) {
      if (Math.hypot(obj.position.x - x, obj.position.z - z) > r) continue;
      this.removeObject(obj.id);
      this.objects.delete(obj.id);
    }
  }

  /**
   * Restore objects whose IDs left the removed list (bush regrowth):
   * re-show the instance and recreate its collider.
   */
  syncRegrown(removedIds: string[]): void {
    const removedSet = new Set(removedIds);
    for (const obj of this.objects.values()) {
      if (!obj.removed || removedSet.has(obj.id)) continue;
      obj.removed = false;
      const mesh = this.meshes[obj.meshIndex];
      this.setInstance(mesh, obj.instanceIndex, obj.position, obj.rotationY, obj.scale);
      mesh.instanceMatrix.needsUpdate = true;
      if (obj.kind === 'tree') obj.colliderHandle = this.createTrunkCollider(obj.position, obj.scale);
      else if (obj.kind === 'rock') obj.colliderHandle = this.createRockCollider(obj.position, obj.scale, obj.scale <= 0.8);
      else if (obj.kind === 'junk') obj.colliderHandle = this.createJunkCollider(obj.position, obj.rotationY);
      else obj.colliderHandle = this.createBushSensor(obj.position, obj.scale);
      this.handleToId.set(obj.colliderHandle, obj.id);
    }
  }

  /** Look up the world object a Rapier raycast hit. */
  objectByColliderHandle(handle: number): WorldObject | undefined {
    const id = this.handleToId.get(handle);
    return id ? this.objects.get(id) : undefined;
  }

  private register(obj: WorldObject): void {
    this.objects.set(obj.id, obj);
    if (obj.colliderHandle !== null) this.handleToId.set(obj.colliderHandle, obj.id);
  }

  private createInstancedMesh(
    geo: THREE.BufferGeometry,
    mat: THREE.Material | THREE.Material[],
    count: number,
    castShadow: boolean,
  ): THREE.InstancedMesh {
    const mesh = new THREE.InstancedMesh(geo, mat, Math.max(count, 1));
    mesh.castShadow = castShadow;
    mesh.receiveShadow = true;
    this.meshes.push(mesh);
    this.group.add(mesh);
    return mesh;
  }

  private setInstance(mesh: THREE.InstancedMesh, index: number, pos: THREE.Vector3, rotY: number, scale: number): void {
    const m = new THREE.Matrix4()
      .makeRotationY(rotY)
      .scale(new THREE.Vector3(scale, scale, scale))
      .setPosition(pos.x, pos.y, pos.z);
    mesh.setMatrixAt(index, m);
  }

  private createTrunkCollider(pos: THREE.Vector3, scale: number): number {
    const desc = this.rapier.ColliderDesc.cylinder(2.2 * scale, 0.35 * scale)
      .setTranslation(pos.x, pos.y + 2.2 * scale, pos.z);
    return this.physicsWorld.createCollider(desc).handle;
  }

  private createRockCollider(pos: THREE.Vector3, scale: number, sensor: boolean): number {
    const desc = this.rapier.ColliderDesc.ball(0.85 * scale)
      .setTranslation(pos.x, pos.y + 0.3 * scale, pos.z)
      .setSensor(sensor);
    return this.physicsWorld.createCollider(desc).handle;
  }

  private createJunkCollider(pos: THREE.Vector3, rotY: number): number {
    const desc = this.rapier.ColliderDesc.cuboid(0.6, 0.3, 0.45)
      .setTranslation(pos.x, pos.y + 0.3, pos.z)
      .setRotation({ x: 0, y: Math.sin(rotY / 2), z: 0, w: Math.cos(rotY / 2) });
    return this.physicsWorld.createCollider(desc).handle;
  }

  private createBushSensor(pos: THREE.Vector3, scale: number): number {
    const desc = this.rapier.ColliderDesc.ball(0.8 * scale)
      .setTranslation(pos.x, pos.y + 0.5 * scale, pos.z)
      .setSensor(true);
    return this.physicsWorld.createCollider(desc).handle;
  }
}
