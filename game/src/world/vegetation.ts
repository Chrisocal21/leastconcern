/**
 * Seed-based procedural scattering of trees, rocks and bushes.
 * - InstancedMesh per object type (performance: a handful of draw calls total).
 * - Every instance has a stable string ID (`tree_0412`) so saves can record
 *   "this tree was chopped" as a world diff (CLAUDE.md conventions).
 * - Placeholder low-poly geometry for now; swapped for Quaternius GLBs later
 *   without touching the placement logic.
 */
import * as THREE from 'three';
import { colliderSurface } from './surfaces';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { MeshLambertNodeMaterial } from 'three/webgpu';
import { attribute, bumpMap, dot, float, mix, normalWorld, positionWorld, smoothstep, texture, vec3 } from 'three/tsl';
import type RAPIER from '@dimforge/rapier3d-compat';
import { mulberry32 } from './rng';
import type { Terrain } from './terrain';
import { GroundCover, gradedTexture, swayMaterial } from './groundCover';
import { TREE_TEXTURES, TREE_VARIANTS, buildOlive, buildPine } from './trees';
import { buildStump, deadwoodMaterials } from './deadwood';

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
 * Dec 26 (Chris): a few more small rocks and shrubs, not many (each one is
 * drawn every frame). They come from their own random stream and take ids
 * after the old ones, so old saves still name the same rocks and bushes.
 */
const EXTRA_SMALL_ROCKS = 60;
const EXTRA_BUSHES = 70;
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
/**
 * Plants are drawn in square tiles this big, so off-screen tiles can be skipped.
 * Dec 26: was 80 m (120 m for trees). Every tile is one draw call per material,
 * and the processor's cost of ~540 draw calls was what held the laptop back;
 * 240 m roughly halves them and keeps some off-screen skipping (bigger still drew
 * too many hidden triangles). Measured in docs/PERFORMANCE.md.
 */
const TILE_SIZE = 240;
/** The fog is solid at 420 m, so anything farther is invisible: do not draw it. */
const DRAW_DISTANCE = 430;
const ISLAND_SCATTER_RADIUS = 270;
/** Trees use the same tile size since Dec 26 (was bigger than the rest, 120 m). */
const TREE_TILE_SIZE = 240;
/** Trees closer than this show the detailed shape; farther ones show the simple one. */
const NEAR_DISTANCE = 34;
/** Most detailed trees shown at once, per shape (keeps the triangle count bounded). */
const NEAR_MAX = 12;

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

const NATURE = '/assets/models/quaternius-nature/';
/** Tree sway and fade. Bark and leaves use the same values, so the two materials match in the shadow pass. */
const TREE_SWAY = { sway: 0.002, fade: [DRAW_DISTANCE, DRAW_DISTANCE + 20] as [number, number] };

/** Photo bark and photo leaves for one species, graded to the island palette. */
function buildTreeMaterials(olive: boolean): THREE.Material[] {
  const [bark, leaves] = olive ? ['olive_bark.jpg', 'olive_cluster.png'] : ['pine_bark.jpg', 'pine_bough.png'];
  return [
    swayMaterial({ map: gradedTexture(TREE_TEXTURES + bark, 'bark'), ...TREE_SWAY }),
    swayMaterial({ map: gradedTexture(TREE_TEXTURES + leaves, 'leaf'), ...TREE_SWAY }),
  ];
}

/** A small, repeatable colour shift per tree (from its spot, no random number), so a stand is not all one green. */
function treeTint(pos: THREE.Vector3, out: THREE.Color): THREE.Color {
  const h = (k: number) => {
    const v = Math.sin(pos.x * 12.9898 + pos.z * 78.233 + k) * 43758.5453;
    return v - Math.floor(v);
  };
  const light = 0.9 + h(1) * 0.18;
  const warm = (h(2) - 0.5) * 0.1;
  return out.setRGB(light * (1 + warm), light, light * (1 - warm * 1.5));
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
function buildRockMaterial(): MeshLambertNodeMaterial {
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
  // Plain diffuse lighting, like the ground and plants (rocks were 0.92 rough).
  const mat = new MeshLambertNodeMaterial();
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
  private treeRecords: Array<{ obj: WorldObject; olive: boolean; variant: number }> = [];
  private near: Array<{ mesh: THREE.InstancedMesh; olive: boolean; variant: number; current: WorldObject[] }> = [];
  private nearDirty = true;
  private lastNearX = 1e9;
  private lastNearZ = 1e9;
  private cover: GroundCover;
  private tint = new THREE.Color();
  /** A fresh stump where each chopped tree stood. */
  private stumps: THREE.InstancedMesh;
  private stumpColliders = new Map<string, number>();
  private stumpsDirty = true;

  constructor(
    seed: number,
    terrain: Terrain,
    private rapier: typeof RAPIER,
    private physicsWorld: RAPIER.World,
  ) {
    const rand = mulberry32(seed ^ 0x7ee5);
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true });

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
    const extraRand = mulberry32(seed ^ 0x51ed);
    const baseRocks = rocks.length;
    const baseBushes = bushes.length;
    guard = 0;
    while (rocks.length < baseRocks + EXTRA_SMALL_ROCKS && guard++ < EXTRA_SMALL_ROCKS * 20) {
      const x = (extraRand() * 2 - 1) * ISLAND_SCATTER_RADIUS;
      const z = (extraRand() * 2 - 1) * ISLAND_SCATTER_RADIUS;
      const h = terrain.heightAt(x, z);
      if (h < 1 || terrain.slopeAt(x, z) > 0.8 || isNearLake(x, z)) continue;
      rocks.push(new THREE.Vector3(x, h, z));
    }
    guard = 0;
    while (bushes.length < baseBushes + EXTRA_BUSHES && guard++ < EXTRA_BUSHES * 20) {
      const x = (extraRand() * 2 - 1) * ISLAND_SCATTER_RADIUS;
      const z = (extraRand() * 2 - 1) * ISLAND_SCATTER_RADIUS;
      const h = terrain.heightAt(x, z);
      if (h < 1.6 || h > 20 || terrain.slopeAt(x, z) > 0.55 || isNearLake(x, z)) continue;
      bushes.push(new THREE.Vector3(x, h, z));
    }

    const pines = trees.filter((t) => !t.olive);
    const olives = trees.filter((t) => t.olive);

    // Shape picked by place in the list, so no random number is used and nothing else moves.
    const treeSlots = [pines, olives].map((list, listIndex) => {
      const olive = listIndex === 1;
      const mats = buildTreeMaterials(olive);
      return Array.from({ length: TREE_VARIANTS }, (_, v) => {
        const build = olive ? buildOlive : buildPine;
        const near = new THREE.InstancedMesh(build(v, 'near'), mats, NEAR_MAX);
        near.count = 0;
        near.castShadow = true;
        // Up close the crown shadows itself almost black; the far trees are soft enough not to.
        near.receiveShadow = false;
        near.frustumCulled = false;
        for (let i = 0; i < NEAR_MAX; i++) near.setColorAt(i, new THREE.Color(1, 1, 1));
        this.group.add(near);
        this.near.push({ mesh: near, olive, variant: v, current: [] });
        return this.buildTiles(build(v, 'far'), mats, list.filter((_, i) => i % TREE_VARIANTS === v).map((t) => t.pos), true, TREE_TILE_SIZE);
      });
    });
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
    const tint = new THREE.Color();
    for (const [listIndex, list] of [pines, olives].entries()) {
      list.forEach((t, i) => {
        const scale = 0.8 + rand() * 0.6;
        const rotY = rand() * Math.PI * 2;
        const id = `tree_${String(treeId++).padStart(4, '0')}`;
        const variant = i % TREE_VARIANTS;
        const slot = treeSlots[listIndex][variant](t.pos);
        this.setInstance(slot.mesh, slot.instanceIndex, t.pos, rotY, scale);
        slot.mesh.setColorAt(slot.instanceIndex, treeTint(t.pos, tint));
        const treeObj: WorldObject = {
          id, kind: 'tree', position: t.pos, rotationY: rotY, scale,
          meshIndex: slot.meshIndex, instanceIndex: slot.instanceIndex,
          colliderHandle: this.createTrunkCollider(t.pos, scale), removed: false,
        };
        this.register(treeObj);
        this.treeRecords.push({ obj: treeObj, olive: t.olive, variant });
      });
    }
    rocks.forEach((pos, i) => {
      // The extra rocks are all small (0.4-0.8): stones you walk past, not boulders.
      const extra = i >= baseRocks;
      const scale = extra ? 0.4 + extraRand() * 0.4 : 0.5 + rand() * 1.3;
      const rotY = (extra ? extraRand() : rand()) * Math.PI * 2;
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
      const r = i >= baseBushes ? extraRand : rand;
      const scale = 0.7 + r() * 0.8;
      const rotY = r() * Math.PI * 2;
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

    this.stumps = new THREE.InstancedMesh(buildStump(0, true), deadwoodMaterials(), TREE_COUNT);
    this.stumps.count = 0;
    this.stumps.castShadow = true;
    this.stumps.receiveShadow = true;
    this.stumps.frustumCulled = false;
    this.group.add(this.stumps);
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
    if (this.stumpsDirty) this.updateStumps();
  }

  /** Put a stump where every chopped tree stood (and take it away if the tree grows back). */
  private updateStumps(): void {
    this.stumpsDirty = false;
    let n = 0;
    const keep = new Set<string>();
    for (const r of this.treeRecords) {
      const o = r.obj;
      if (!o.removed || !this.objects.has(o.id)) continue;
      this.setInstance(this.stumps, n, o.position, o.rotationY, o.scale);
      this.stumps.setColorAt(n++, treeTint(o.position, this.tint));
      keep.add(o.id);
      if (!this.stumpColliders.has(o.id)) {
        const desc = this.rapier.ColliderDesc.cylinder(0.25 * o.scale, 0.3 * o.scale)
          .setTranslation(o.position.x, o.position.y + 0.25 * o.scale, o.position.z);
        this.stumpColliders.set(o.id, this.physicsWorld.createCollider(desc).handle);
      }
    }
    for (const [id, handle] of this.stumpColliders) {
      if (keep.has(id)) continue;
      const collider = this.physicsWorld.getCollider(handle);
      if (collider) this.physicsWorld.removeCollider(collider, false);
      this.stumpColliders.delete(id);
    }
    this.stumps.count = n;
    this.stumps.instanceMatrix.needsUpdate = true;
    if (this.stumps.instanceColor) this.stumps.instanceColor.needsUpdate = true;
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
        if (r.olive !== n.olive || r.variant !== n.variant || r.obj.removed) continue;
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
        n.mesh.setColorAt(i, treeTint(o.position, this.tint));
        const far = this.meshes[o.meshIndex];
        far.setMatrixAt(o.instanceIndex, this.zeroMatrix);
        touched.add(o.meshIndex);
      });
      for (const idx of touched) this.meshes[idx].instanceMatrix.needsUpdate = true;
      n.mesh.count = chosen.length;
      n.mesh.instanceMatrix.needsUpdate = true;
      if (n.mesh.instanceColor) n.mesh.instanceColor.needsUpdate = true;
      n.current = chosen;
    }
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
    tileSize = TILE_SIZE,
  ): (pos: THREE.Vector3) => { mesh: THREE.InstancedMesh; meshIndex: number; instanceIndex: number } {
    const keyOf = (p: THREE.Vector3) => `${Math.floor(p.x / tileSize)},${Math.floor(p.z / tileSize)}`;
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
    if (obj.kind === 'tree') this.stumpsDirty = true;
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
   * Clear a trail: grass where `cover` says, and bushes and rocks where
   * `objects` says. Trees and junk piles stay (the trails wind round them).
   * Like clearAround, they leave the map for good.
   */
  clearTrail(cover: (x: number, z: number) => boolean, objects: (x: number, z: number) => boolean): void {
    this.cover.clearWhere(cover);
    for (const obj of [...this.objects.values()]) {
      if (obj.kind === 'tree' || obj.kind === 'junk' || !objects(obj.position.x, obj.position.z)) continue;
      this.removeObject(obj.id);
      this.objects.delete(obj.id);
    }
  }

  /** Where every tree stands (chopped or not), for placing things around them. */
  treePositions(): THREE.Vector3[] {
    return this.treeRecords.filter((r) => this.objects.has(r.obj.id)).map((r) => r.obj.position);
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
      if (obj.kind === 'tree') {
        obj.colliderHandle = this.createTrunkCollider(obj.position, obj.scale);
        this.stumpsDirty = true;
        this.nearDirty = true;
      }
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
    const handle = this.physicsWorld.createCollider(desc).handle;
    colliderSurface.set(handle, 'rock');
    return handle;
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
