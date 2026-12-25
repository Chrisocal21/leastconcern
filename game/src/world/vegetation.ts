/**
 * Seed-based procedural scattering of trees, rocks and bushes.
 * - InstancedMesh per object type (performance: a handful of draw calls total).
 * - Every instance has a stable string ID (`tree_0412`) so saves can record
 *   "this tree was chopped" as a world diff (CLAUDE.md conventions).
 * - Placeholder low-poly geometry for now; swapped for Quaternius GLBs later
 *   without touching the placement logic.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { attribute, dot, mix, normalWorld, positionWorld, texture, vec3 } from 'three/tsl';
import type RAPIER from '@dimforge/rapier3d-compat';
import { mulberry32 } from './rng';
import type { Terrain } from './terrain';
import { GroundCover, swayMaterial } from './groundCover';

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

/** Pine tree: bark trunk and three ragged tiers of needles that get lighter toward the tip. */
function buildPineGeometry(): THREE.BufferGeometry {
  const trunk = shade(colorize(roughen(new THREE.CylinderGeometry(0.2, 0.4, 3.4, 6, 2).translate(0, 1.7, 0), 0.08), new THREE.Color(0x5a3d24)), 0.6, 1.0);
  const tier = (r: number, h: number, y: number, c: number) =>
    shade(colorize(roughen(new THREE.ConeGeometry(r, h, 8, 1).translate(0, y, 0), 0.12), new THREE.Color(c)), 0.55, 1.15);
  return mergeGeometries([
    trunk,
    tier(2.3, 3.0, 3.6, 0x2a6232),
    tier(1.75, 2.7, 5.2, 0x2f6e37),
    tier(1.15, 2.4, 6.7, 0x367b3f),
  ]);
}

/** Olive tree: twisted short trunk and a lumpy crown made of three blobs. */
function buildOliveGeometry(): THREE.BufferGeometry {
  const trunk = shade(colorize(roughen(new THREE.CylinderGeometry(0.26, 0.46, 2.4, 6, 2).translate(0, 1.2, 0), 0.12), new THREE.Color(0x6e5233)), 0.6, 1.0);
  const blob = (r: number, x: number, y: number, z: number, c: number, d = 0) =>
    shade(colorize(roughen(new THREE.IcosahedronGeometry(r, d).scale(1, 0.72, 1).translate(x, y, z), 0.14), new THREE.Color(c)), 0.6, 1.15);
  return mergeGeometries([
    trunk,
    blob(1.9, 0, 3.1, 0, 0x657f46, 1),
    blob(1.2, 1.0, 3.7, 0.5, 0x738f50),
    blob(1.0, -1.0, 3.4, -0.6, 0x5c7840),
  ]);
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

function buildRockGeometry(): THREE.BufferGeometry {
  const base = roughen(new THREE.IcosahedronGeometry(1, 1), 0.22).scale(1, 0.72, 1.15);
  return colorize(base, new THREE.Color(0xb9b3a6));
}

/** Rock texture projected from three sides so it does not stretch on steep faces. */
function buildRockMaterial(): MeshStandardNodeMaterial {
  const t = new THREE.TextureLoader().load('/assets/textures/ground/rock.jpg');
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  const p = positionWorld.mul(0.35);
  const n = normalWorld.abs();
  const w = n.div(n.x.add(n.y).add(n.z));
  const tri = texture(t, p.zy).rgb.mul(w.x)
    .add(texture(t, p.xz).rgb.mul(w.y))
    .add(texture(t, p.xy).rgb.mul(w.z));
  const mat = new MeshStandardNodeMaterial({ roughness: 1, metalness: 0, flatShading: true });
  // Drop the green of the photo: keep only its light and dark, then tint warm grey.
  const grey = dot(tri, vec3(0.3, 0.59, 0.11)).mul(2.4);
  const stone = vec3(grey.add(0.12)).mul(vec3(1.08, 1.0, 0.9));
  mat.colorNode = mix(stone, stone.mul(attribute('color', 'vec3')), 0.5);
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
    lump(0.3, 0, 0.42, 0, 0x4a7a32),
    lump(0.22, 0.2, 0.36, 0.08, 0x557f36),
    lump(0.2, -0.18, 0.34, 0.06, 0x46722e),
    lump(0.2, 0.03, 0.36, -0.2, 0x4f7c34),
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
  const tints = [new THREE.Color(1.35, 1.4, 1.05), new THREE.Color(1.15, 1.3, 0.95), new THREE.Color(1.5, 1.45, 0.95)];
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
  const leaves = new THREE.TextureLoader().load('/assets/models/quaternius-nature/Leaves_NormalTree_C.png');
  leaves.colorSpace = THREE.SRGBColorSpace;
  return swayMaterial({ map: leaves, sway: 0.05, fade: [DRAW_DISTANCE, DRAW_DISTANCE + 20] });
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
    const rockGeo = buildRockGeometry();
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

    const pineSlot = this.buildTiles(pineGeo, mat, pines.map((t) => t.pos), true);
    const oliveSlot = this.buildTiles(oliveGeo, mat, olives.map((t) => t.pos), true);
    const rockSlot = this.buildTiles(rockGeo, buildRockMaterial(), rocks, true);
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
    this.placeShoreRocks(seed, terrain, rockGeo);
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
      const slot = rockSlot(pos);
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
        geos.push(g);
        const mat = (m.material as THREE.MeshStandardMaterial).clone();
        mat.alphaTest = 0.4;
        mat.side = THREE.DoubleSide;
        mat.roughness = 1;
        mat.metalness = 0;
        // The bark photo is quite orange: pull it toward grey-brown.
        if (mat.name.startsWith('Bark')) mat.color.setRGB(0.5, 0.5, 0.5);
        mats.push(mat);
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
      mesh.receiveShadow = true;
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
  private placeShoreRocks(seed: number, terrain: Terrain, geo: THREE.BufferGeometry): void {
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
        placed.push({ pos: new THREE.Vector3(x, h - 0.25 * scale, z), scale, rotY: rand() * Math.PI * 2 });
      }
    }
    const slotFor = this.buildTiles(geo, buildRockMaterial(), placed.map((p) => p.pos), true);
    for (const p of placed) {
      const slot = slotFor(p.pos);
      this.setInstance(slot.mesh, slot.instanceIndex, p.pos, p.rotY, p.scale);
      if (p.scale > 0.8) this.createRockCollider(p.pos, p.scale, false);
    }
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
