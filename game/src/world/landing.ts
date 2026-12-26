/**
 * The boat landing (docs/CHAPTER_ONE.md, Stage 2): a wooden dock and a cabin
 * on the beach, a short walk along the shore from where the player wakes. It
 * is where the supply boat should come, where the radio sits (Stage 3), and
 * later the way into the resort (Phase 6).
 *
 * Hand-placed by rule, not by hand: the spot is found from the seed, so every
 * world with the same seed has the landing in the same place.
 *
 * Dec 26 (Chris): the dock and cabin are now real models (Meshy, see
 * CREDITS.md) in place of the old box jetty and shed, and a fisherman stands
 * on the dock, relaxed. He does nothing else yet. Box shapes stand in until each
 * file arrives (or if it fails); the colliders are set from the start and
 * match the models, so nothing moves when they land.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { Terrain } from './terrain';
import { ISLAND_SIZE } from './terrain';

const R = ISLAND_SIZE / 2;
const MODELS = '/assets/models/landing/';
const DECK_Y = 1.25;
/** Dock width (was 2.4 m for the box jetty): the 5 m dock model at 60%. */
const DECK_W = 3.0;
/** The dock model is a 5 m square with its walking surface 2.08 m up. */
const DOCK_SIZE = 5;
const DOCK_TOP = 2.08;
/** Its four posts, in the file, from the middle. */
const DOCK_POST = 2.2;
/**
 * The site search still uses the old shed's depth, so the landing stays
 * exactly where it always was for every seed.
 */
const SITE_SHED_D = 3.4;
/**
 * The cabin (lc-dockside-cabin.glb), measured from the file: outer walls at
 * x ±2.05 and z -2.32..2.31, about 0.2 m thick, the doorway at x 0.3..1.5 on
 * the front (+z, facing the dock), 2.2 m high. Its floor top is 0.07 m up.
 */
const CABIN = { halfW: 2.05, back: -2.32, front: 2.31, wall: 0.2, doorL: 0.3, doorR: 1.5, floorTop: 0.07, height: 3.85 };
/** The fisherman only moves while you are this close; farther he is hidden. */
const FISHER_ANIM_DISTANCE = 70;
const FISHER_SHOW_DISTANCE = 140;

interface Box { w: number; h: number; d: number; x: number; y: number; z: number; rx?: number; collide?: boolean }

export class Landing {
  readonly group = new THREE.Group();
  /** Out at the end of the jetty: where you wait for the boat. */
  readonly end = new THREE.Vector3();
  /** Inside the cabin, on the table: the radio's spot (Stage 3). */
  readonly table = new THREE.Vector3();
  /** Middle of the whole landing, for the compass marker. */
  readonly center = new THREE.Vector3();
  /** Where the fisherman stands (world). */
  readonly fisherSpot = new THREE.Vector3();

  private mixer: THREE.AnimationMixer | null = null;
  private fisher: THREE.Object3D | null = null;

  constructor(terrain: Terrain, rapier: typeof RAPIER, world: RAPIER.World) {
    const site = findSite(terrain);
    const { angle, shedD, deckStart, deckEnd } = site;
    const ux = Math.cos(angle);
    const uz = Math.sin(angle);
    // Local frame: +z points out to sea along the jetty, origin at the cabin centre.
    const origin = new THREE.Vector3(ux * shedD, 0, uz * shedD);
    const rotY = Math.atan2(ux, uz);
    this.group.position.copy(origin);
    this.group.rotation.y = rotY;

    // Cabin floor sits on the highest ground under its footprint.
    let floor = -Infinity;
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) {
      const p = this.toWorld(lx * CABIN.halfW, lz * CABIN.front);
      floor = Math.max(floor, terrain.heightAt(p.x, p.z));
    }
    floor += 0.12;

    // Three sets of boxes: the stand-in jetty and stand-in cabin (dropped when
    // their models arrive), and the parts that always stay.
    const jetty: Box[] = [];
    const shed: Box[] = [];
    const shedRoof: Box[] = [];
    const keep: Box[] = [];

    // ---- jetty ----
    const z0 = deckStart - shedD;
    const z1 = deckEnd - shedD;
    const len = z1 - z0;
    jetty.push({ w: DECK_W, h: 0.18, d: len, x: 0, y: DECK_Y - 0.09, z: z0 + len / 2, collide: true });
    for (let z = z0 + 1; z <= z1; z += 3) {
      for (const sx of [-1, 1]) {
        const p = this.toWorld(sx * (DECK_W / 2 - 0.1), z);
        const bottom = Math.min(terrain.heightAt(p.x, p.z), 0) - 0.6;
        const h = DECK_Y - bottom;
        jetty.push({ w: 0.22, h, d: 0.22, x: sx * (DECK_W / 2 - 0.1), y: bottom + h / 2, z });
      }
    }
    // A short ramp where the deck meets the sand, so walking on is smooth.
    const RAMP = 1.8;
    const footG = terrain.heightAt(...xz(this.toWorld(0, z0 - RAMP)));
    const ramp = DECK_Y - footG > 0.15;
    const rise = DECK_Y - footG;
    const tilt = Math.atan2(rise, RAMP);
    const rampLen = Math.hypot(RAMP, rise);
    if (ramp) {
      keep.push({ w: DECK_W, h: 0.1, d: rampLen, x: 0, y: footG + rise / 2 - 0.05, z: z0 - RAMP / 2, rx: -tilt });
    }

    // ---- cabin: floor, walls with the doorway facing the jetty ----
    const t = CABIN.wall;
    const wallBottom = floor - 1.2; // colliders reach into the ground: no gaps on slopes
    const wallH = floor + 2.9 - wallBottom;
    const wy = wallBottom + wallH / 2;
    const depth = CABIN.front - CABIN.back;
    const midZ = (CABIN.front + CABIN.back) / 2;
    const W = CABIN.halfW * 2;
    shed.push({ w: W, h: 0.12, d: depth, x: 0, y: floor - 0.06, z: midZ, collide: true });
    shed.push({ w: W, h: wallH, d: t, x: 0, y: wy, z: CABIN.back + t / 2, collide: true });
    shed.push({ w: t, h: wallH, d: depth, x: -CABIN.halfW + t / 2, y: wy, z: midZ, collide: true });
    shed.push({ w: t, h: wallH, d: depth, x: CABIN.halfW - t / 2, y: wy, z: midZ, collide: true });
    const leftW = CABIN.doorL + CABIN.halfW;
    const rightW = CABIN.halfW - CABIN.doorR;
    shed.push({ w: leftW, h: wallH, d: t, x: -CABIN.halfW + leftW / 2, y: wy, z: CABIN.front - t / 2, collide: true });
    shed.push({ w: rightW, h: wallH, d: t, x: CABIN.halfW - rightW / 2, y: wy, z: CABIN.front - t / 2, collide: true });
    // Stand-in roof: one flat slab.
    shedRoof.push({ w: W + 0.6, h: 0.1, d: depth + 0.4, x: 0, y: floor + 2.9, z: midZ });
    // A plinth under the cabin, so it never floats where the ground falls away.
    keep.unshift({ w: W - 0.1, h: 1.25, d: depth - 0.1, x: 0, y: floor - CABIN.floorTop - 0.625, z: midZ });
    // Table and a crate inside, against the back wall.
    const tableX = -CABIN.halfW + 0.95;
    const tableZ = CABIN.back + t + 0.5;
    keep.push({ w: 1.4, h: 0.08, d: 0.7, x: tableX, y: floor + 0.8, z: tableZ });
    for (const [lx, lz] of [[-0.6, -0.28], [0.6, -0.28], [-0.6, 0.28], [0.6, 0.28]]) {
      keep.push({ w: 0.07, h: 0.8, d: 0.07, x: tableX + lx, y: floor + 0.4, z: tableZ + lz });
    }
    keep.push({ w: 0.8, h: 0.6, d: 0.6, x: CABIN.halfW - 0.65, y: floor + 0.3, z: CABIN.back + t + 0.45, collide: true });

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8a7258, roughness: 0.95, flatShading: true });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x6f7472, roughness: 0.7, metalness: 0.3, flatShading: true });
    const addMesh = (boxes: Box[], mat: THREE.Material): THREE.Mesh => {
      const mesh = new THREE.Mesh(mergeGeometries(boxes.map(boxGeo), false), mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    const jettyStandIn = addMesh(jetty, woodMat);
    const shedStandIn = [addMesh(shed, woodMat), addMesh(shedRoof, roofMat)];
    // The plinth is stone grey, the furniture and ramp wood.
    const plinth = keep.shift()!;
    addMesh(keep, woodMat);
    addMesh([plinth], new THREE.MeshStandardMaterial({ color: 0x6e6a64, roughness: 1, flatShading: true }));
    this.group.updateMatrixWorld(true);

    // Colliders: the deck, the cabin walls and floor, the crate.
    const q = { x: 0, y: Math.sin(rotY / 2), z: 0, w: Math.cos(rotY / 2) };
    for (const b of [...jetty, ...shed, ...keep]) {
      if (!b.collide) continue;
      const c = this.group.localToWorld(new THREE.Vector3(b.x, b.y, b.z));
      world.createCollider(
        rapier.ColliderDesc.cuboid(b.w / 2, b.h / 2, b.d / 2).setTranslation(c.x, c.y, c.z).setRotation(q),
      );
    }
    // The ramp: same tilted box for the capsule to walk up.
    if (ramp) {
      const mid = this.toWorld(0, z0 - RAMP / 2, footG + rise / 2 - 0.05);
      const rq = new THREE.Quaternion().setFromEuler(new THREE.Euler(-tilt, rotY, 0, 'YXZ'));
      world.createCollider(
        rapier.ColliderDesc.cuboid(DECK_W / 2, 0.05, rampLen / 2).setTranslation(mid.x, mid.y, mid.z).setRotation(rq),
      );
    }

    this.end.copy(this.toWorld(0, z1 - 1.5, DECK_Y));
    this.table.copy(this.toWorld(tableX, tableZ, floor + 0.85));
    this.center.copy(this.toWorld(0, z0, DECK_Y));

    // The fisherman: on the dock, near the side, looking out over the water.
    const fisherZ = z0 + len * 0.55;
    const fisherX = DECK_W / 2 - 0.55;
    this.fisherSpot.copy(this.toWorld(fisherX, fisherZ, DECK_Y));
    world.createCollider(
      rapier.ColliderDesc.capsule(0.6, 0.3).setTranslation(this.fisherSpot.x, DECK_Y + 0.9, this.fisherSpot.z),
    );

    // ---- the real models ----
    const loader = new GLTFLoader();
    const prepare = (root: THREE.Object3D) => root.traverse((n) => {
      const mesh = n as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    });
    loader.loadAsync(MODELS + 'lc-dock-platform.glb').then((gltf) => {
      prepare(gltf.scene);
      const n = Math.max(1, Math.round(len / DOCK_SIZE));
      const sec = len / n;
      const posts: Box[] = [];
      const fileBottom = DECK_Y - DOCK_TOP;
      for (let i = 0; i < n; i++) {
        const piece = i === 0 ? gltf.scene : gltf.scene.clone(true);
        const z = z0 + sec * (i + 0.5);
        piece.position.set(0, fileBottom, z);
        piece.scale.set(DECK_W / DOCK_SIZE, 1, sec / DOCK_SIZE);
        this.group.add(piece);
        // Carry the posts down to the sea floor where the water is deeper than the file's posts.
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const lx = sx * DOCK_POST * (DECK_W / DOCK_SIZE);
          const lz = z + sz * DOCK_POST * (sec / DOCK_SIZE);
          const ground = terrain.heightAt(...xz(this.toWorld(lx, lz)));
          if (ground >= fileBottom) continue;
          const bottom = ground - 0.4;
          posts.push({ w: 0.26, h: fileBottom + 0.1 - bottom, d: 0.26, x: lx, y: (fileBottom + 0.1 + bottom) / 2, z: lz });
        }
      }
      if (posts.length) addMesh(posts, new THREE.MeshStandardMaterial({ color: 0x5e4f3e, roughness: 1 }));
      this.group.remove(jettyStandIn);
      jettyStandIn.geometry.dispose();
    }).catch((err) => console.warn('[landing] dock model did not load; keeping the box jetty', err));

    loader.loadAsync(MODELS + 'lc-dockside-cabin.glb').then((gltf) => {
      prepare(gltf.scene);
      gltf.scene.position.set(0, floor - CABIN.floorTop, 0);
      this.group.add(gltf.scene);
      for (const m of shedStandIn) {
        this.group.remove(m);
        m.geometry.dispose();
      }
    }).catch((err) => console.warn('[landing] cabin model did not load; keeping the box shed', err));

    loader.loadAsync(MODELS + 'lc-fisherman.glb').then((gltf) => {
      const model = gltf.scene;
      model.traverse((n) => {
        const mesh = n as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = true;
        // A posed body's box is wrong for culling; he is hidden by distance instead.
        mesh.frustumCulled = false;
      });
      model.position.set(fisherX, DECK_Y, fisherZ);
      // The file faces +z (out to sea); a quarter turn faces him over the side.
      model.rotation.y = Math.PI / 2;
      this.group.add(model);
      this.fisher = model;
      this.mixer = new THREE.AnimationMixer(model);
      // "Listening_Gesture" is a calm, relaxed stand; his "Idle" turns and
      // shifts his feet, which reads as walking from a distance.
      const chill = gltf.animations.find((c) => c.name === 'Listening_Gesture')
        ?? gltf.animations.find((c) => c.name === 'Idle');
      if (chill) this.mixer.clipAction(chill).play();
      this.mixer.update(Math.random() * 3);
    }).catch((err) => console.warn('[landing] fisherman did not load', err));
  }

  /** Each drawn frame: the fisherman's idle moves, only when you are near enough to see them. */
  update(dt: number, camera: THREE.Camera): void {
    if (!this.fisher || !this.mixer) return;
    const d = camera.position.distanceTo(this.fisherSpot);
    this.fisher.visible = d < FISHER_SHOW_DISTANCE;
    if (d < FISHER_ANIM_DISTANCE) this.mixer.update(dt);
  }

  /** Local landing coordinates to world (y given, or 0). */
  private toWorld(lx: number, lz: number, y = 0): THREE.Vector3 {
    const r = this.group.rotation.y;
    const c = Math.cos(r);
    const s = Math.sin(r);
    return new THREE.Vector3(
      this.group.position.x + lx * c + lz * s,
      y,
      this.group.position.z - lx * s + lz * c,
    );
  }

  /** True while (x, z) is out on the jetty (the waiting spot). */
  onJetty(x: number, z: number): boolean {
    return Math.hypot(x - this.end.x, z - this.end.z) < 6;
  }
}

function xz(v: THREE.Vector3): [number, number] {
  return [v.x, v.z];
}

function boxGeo(b: Box): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(b.w, b.h, b.d);
  if (b.rx) g.rotateX(b.rx);
  g.translate(b.x, b.y, b.z);
  return g;
}

/**
 * A stretch of beach a short walk along the shore from the spawn: a flat spot
 * for the cabin, sand that meets the deck, and deep water within ~20 m.
 */
function findSite(terrain: Terrain): { angle: number; shedD: number; deckStart: number; deckEnd: number } {
  const spawn = terrain.findBeachSpawn();
  const a0 = Math.atan2(spawn.z, spawn.x);
  const flat = (x: number, z: number) => terrain.slopeAt(x, z) < 0.3;
  for (const dir of [1, -1]) {
    for (let k = 0.25; k < 1.6; k += 0.015) {
      const a = a0 + dir * k;
      const ux = Math.cos(a);
      const uz = Math.sin(a);
      const at = (d: number) => terrain.heightAt(ux * d, uz * d);
      // Waterline: walk inward from the edge to the first dry sand.
      let shore = -1;
      for (let d = R * 0.98; d > R * 0.5; d -= 0.5) {
        if (at(d) > 0.2) { shore = d; break; }
      }
      if (shore < 0) continue;
      // Deck starts where the sand is near deck height.
      let deckStart = shore;
      while (deckStart > shore - 12 && at(deckStart) < DECK_Y - 0.25) deckStart -= 0.5;
      // The cabin sits a few metres behind the deck start, on dry flat ground.
      const shedD = deckStart - SITE_SHED_D / 2 - 3;
      const sh = at(shedD);
      if (sh < 0.9 || sh > 3.5 || !flat(ux * shedD, uz * shedD)) continue;
      if (Math.hypot(ux * shedD - terrain.lakeCenter.x, uz * shedD - terrain.lakeCenter.y) < terrain.lakeRadius + 10) continue;
      // Deep water at the end, within a sensible jetty length.
      let deckEnd = -1;
      for (let d = shore + 6; d < shore + 24; d += 0.5) {
        if (at(d) < -1.2) { deckEnd = d + 2; break; }
      }
      if (deckEnd < 0 || deckEnd - deckStart < 10) continue;
      return { angle: a, shedD, deckStart, deckEnd };
    }
  }
  // Fallback: next to the spawn, straight out to sea.
  const d = Math.hypot(spawn.x, spawn.z);
  return { angle: a0, shedD: d - 6, deckStart: d, deckEnd: d + 14 };
}
