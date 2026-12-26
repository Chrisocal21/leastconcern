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
 * CREDITS.md) in place of the old box jetty and shed. Box shapes stand in
 * until each file arrives (or if it fails); the colliders are set from the
 * start and match the models, so nothing moves when they land. A green cabin
 * and an open cabana stand one each side of the grey cabin, where the ground
 * allows, and a fisherman (fisherman.ts) fishes off the end of the dock and
 * potters about.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { Terrain } from './terrain';
import { ISLAND_SIZE, SEA_LEVEL } from './terrain';
import { Fisherman, type FisherRoute } from './fisherman';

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
/**
 * The green cabin (lc-dockside-cabin-b.glb), measured from the file: walls
 * x -1.85..1.75, z -2.35..2.2; its door is shut (part of the wall), so it is
 * solid. Roof to 3.55 m.
 */
const GREEN = { file: 'lc-dockside-cabin-b.glb', cx: -0.05, cz: -0.07, hw: 1.8, hd: 2.28, height: 3.55, turn: 0.15 };
/**
 * The cabana (lc-covered-cabana.glb): four posts at x ±2.15, z -1.7 / 1.65,
 * a roof from about 3 m. Open underneath, nothing to walk into but the posts.
 */
const CABANA = { file: 'lc-covered-cabana.glb', hw: 2.5, hd: 2.23, posts: [[-2.15, -1.7], [2.15, -1.7], [-2.15, 1.65], [2.15, 1.65]], turn: 0.25 };
/** Where the side buildings may go, in landing coordinates (metres from the grey cabin). */
const SIDE_AREA = { x: 15, zMin: -8, zMax: 11 };

interface Box { w: number; h: number; d: number; x: number; y: number; z: number; rx?: number; collide?: boolean }
/** A building's ground plan in landing coordinates: centre, half sizes, turn. */
interface Footprint { x: number; z: number; hw: number; hd: number; yaw: number }

export class Landing {
  readonly group = new THREE.Group();
  /** Out at the end of the jetty: where you wait for the boat. */
  readonly end = new THREE.Vector3();
  /** Inside the cabin, on the table: the radio's spot (Stage 3). */
  readonly table = new THREE.Vector3();
  /** Middle of the whole landing, for the compass marker. */
  readonly center = new THREE.Vector3();
  /** Where the fisherman fishes, at the end of the dock (world). */
  readonly fisherSpot = new THREE.Vector3();
  /** Ground to keep clear of trees and bushes around the side buildings (world x, z, radius). */
  readonly clearings: { x: number; z: number; r: number }[] = [];

  private fisher: Fisherman | null = null;
  /** Every building's ground plan, so loot and the like keep out of them. */
  private readonly footprints: Footprint[] = [];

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

    this.footprints.push({ x: 0, z: midZ, hw: CABIN.halfW, hd: depth / 2, yaw: 0 });

    // Ground height anywhere he walks, in landing coordinates: the deck, the
    // ramp, the cabin floor, or the sand.
    const heightLocal = (lx: number, lz: number): number => {
      if (lz >= z0 && Math.abs(lx) <= DECK_W / 2) return DECK_Y;
      if (ramp && lz >= z0 - RAMP && Math.abs(lx) <= DECK_W / 2) return footG + ((lz - (z0 - RAMP)) / RAMP) * rise;
      if (Math.abs(lx) < CABIN.halfW && lz > CABIN.back && lz < CABIN.front) return floor;
      return terrain.heightAt(...xz(this.toWorld(lx, lz)));
    };

    // ---- the fisherman's places: his rod at the end of the dock, the cabin, the beach ----
    const fishAt = new THREE.Vector2(DECK_W / 2 - 0.6, z1 - 1.0);
    this.fisherSpot.copy(this.toWorld(fishAt.x, fishAt.y, DECK_Y));
    const lane = DECK_W / 2 - 0.6; // he walks the dock on this side, clear of your waiting spot
    const doorX = (CABIN.doorL + CABIN.doorR) / 2;
    // Into the cabin, if its doorway is a step he can take; else he stops at the door.
    const doorStep = floor - terrain.heightAt(...xz(this.toWorld(doorX, CABIN.front + 0.5)));
    const intoCabin = doorStep < 0.45;
    const cabinPath = intoCabin
      ? [new THREE.Vector2(lane, z0 + 0.6), new THREE.Vector2(doorX, CABIN.front + 0.6), new THREE.Vector2(doorX, CABIN.front - 0.8), new THREE.Vector2(0.2, 0.2)]
      : [new THREE.Vector2(lane, z0 + 0.6), new THREE.Vector2(doorX, CABIN.front + 0.55)];
    const route: FisherRoute = {
      fish: { at: fishAt, face: 0.25, clip: 'Listening_Gesture', stay: [45, 90] },
      trips: [
        {
          weight: 3,
          path: cabinPath,
          place: { at: cabinPath[cabinPath.length - 1], face: intoCabin ? Math.PI * 0.8 : Math.PI, clip: 'Idle', stay: [8, 16] },
        },
        {
          weight: 2,
          // Down the ramp to its foot first, then round onto the sand: never off its side.
          path: [new THREE.Vector2(lane, z0 + 0.6), new THREE.Vector2(lane, z0 - RAMP - 0.3), new THREE.Vector2(-DECK_W / 2 - 0.4, z0 - RAMP - 0.3), new THREE.Vector2(-3.4, z0 - 0.2)],
          place: { at: new THREE.Vector2(-3.4, z0 - 0.2), face: -0.3, clip: 'Idle', stay: [10, 20] },
        },
      ],
    };

    // His rod, propped at the end of the dock with the line in the water, and a bucket.
    const rodBase = new THREE.Vector3(fishAt.x + 0.35, DECK_Y, z1 - 0.25);
    const rodDir = new THREE.Vector3(0.25, 0.75, 0.62).normalize();
    const rodTip = rodBase.clone().addScaledVector(rodDir, 2.6);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.02, 2.6, 5), new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.6 }));
    rod.position.copy(rodBase).addScaledVector(rodDir, 1.3);
    rod.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), rodDir);
    rod.castShadow = true;
    this.group.add(rod);
    const line = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([rodTip, new THREE.Vector3(rodTip.x + 0.1, SEA_LEVEL, rodTip.z + 0.4)]),
      new THREE.LineBasicMaterial({ color: 0xb8b8b0, transparent: true, opacity: 0.35 }),
    );
    this.group.add(line);
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.3, 10, 1, true), new THREE.MeshStandardMaterial({ color: 0x5a6e78, roughness: 0.5, metalness: 0.4, side: THREE.DoubleSide }));
    bucket.position.set(fishAt.x - 0.7, DECK_Y + 0.15, fishAt.y - 0.3);
    bucket.castShadow = true;
    this.group.add(bucket);

    // ---- the green cabin and the cabana, beside the grey cabin ----
    this.placeSideBuildings(terrain, rapier, world, rotY, z0 - RAMP, [new THREE.Vector2(-3.4, z0 - 0.2)]);
    // The beach spot must be dry and clear of the new buildings; if not, he keeps to the cabin.
    const beach = this.toWorld(-3.4, z0 - 0.2);
    if (heightLocal(-3.4, z0 - 0.2) < SEA_LEVEL + 0.3 || this.blocks(beach.x, beach.z, 0.5)) route.trips.pop();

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
      this.group.add(model);
      this.fisher = new Fisherman(model, gltf.animations, route, heightLocal, this.group, rapier, world);
    }).catch((err) => console.warn('[landing] fisherman did not load', err));
  }

  /** Each drawn frame: the fisherman's day, only while you are near enough to see him. */
  update(dt: number, camera: THREE.Camera): void {
    this.fisher?.update(dt, camera);
  }

  /** True when (x, z) is inside one of the landing's buildings (with a margin). */
  blocks(x: number, z: number, margin = 0.8): boolean {
    const [lx, lz] = this.toLocal(x, z);
    return this.footprints.some((f) => {
      const c = Math.cos(f.yaw);
      const s = Math.sin(f.yaw);
      const dx = lx - f.x;
      const dz = lz - f.z;
      const u = dx * c - dz * s;
      const v = dx * s + dz * c;
      return Math.abs(u) < f.hw + margin && Math.abs(v) < f.hd + margin;
    });
  }

  /**
   * The green cabin and the cabana near the grey one: each on the most level
   * dry ground close by, clear of the dock, the trail and each other; a
   * stone base under the cabin where the ground falls away, like the grey one.
   * Found by rule from the terrain, so they are always in the same place.
   */
  private placeSideBuildings(terrain: Terrain, rapier: typeof RAPIER, world: RAPIER.World, rotY: number, dockFrom: number, keepOut: THREE.Vector2[]): void {
    const loader = new GLTFLoader();
    const stone = new THREE.MeshStandardMaterial({ color: 0x6e6a64, roughness: 1, flatShading: true });
    // Ground under a turned rectangle: lowest and highest, and whether any of it is in the lake.
    const survey = (f: Footprint, pts?: number[][]) => {
      let lo = Infinity;
      let hi = -Infinity;
      let lake = false;
      const samples = pts ?? [[-1, -1], [0, -1], [1, -1], [-1, 0], [0, 0], [1, 0], [-1, 1], [0, 1], [1, 1]].map(([a, b]) => [a * f.hw, b * f.hd]);
      for (const [px, pz] of samples) {
        const [lx, lz] = this.turn(f, px, pz);
        const w = this.toWorld(lx, lz);
        const h = terrain.heightAt(w.x, w.z);
        lo = Math.min(lo, h);
        hi = Math.max(hi, h);
        if (Math.hypot(w.x - terrain.lakeCenter.x, w.z - terrain.lakeCenter.y) < terrain.lakeRadius + 2) lake = true;
      }
      return { lo, hi, lake };
    };
    const collider = (f: Footprint, px: number, pz: number, hw: number, hd: number, y0: number, y1: number) => {
      const [lx, lz] = this.turn(f, px, pz);
      const c = this.toWorld(lx, lz, (y0 + y1) / 2);
      const a = (rotY + f.yaw) / 2;
      world.createCollider(
        rapier.ColliderDesc.cuboid(hw, (y1 - y0) / 2, hd).setTranslation(c.x, c.y, c.z).setRotation({ x: 0, y: Math.sin(a), z: 0, w: Math.cos(a) }),
      );
    };
    const load = (file: string, f: Footprint, y: number) => {
      loader.loadAsync(MODELS + file).then((gltf) => {
        gltf.scene.traverse((n) => {
          const mesh = n as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        });
        gltf.scene.position.set(f.x, y, f.z);
        gltf.scene.rotation.y = f.yaw;
        this.group.add(gltf.scene);
      }).catch((err) => console.warn('[landing] side building did not load', file, err));
    };
    const keep = (f: Footprint) => {
      this.footprints.push(f);
      const w = this.toWorld(f.x, f.z);
      this.clearings.push({ x: w.x, z: w.z, r: Math.hypot(f.hw, f.hd) + 1 });
    };

    // Keep clear of the dock and its ramp, the trail start inland, and any spot he stands on.
    const free = (f: Footprint, margin: number): boolean => {
      for (const [px, pz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0], [0, -1], [0, 1], [-1, 0], [1, 0]]) {
        const [lx, lz] = this.turn(f, px * (f.hw + margin), pz * (f.hd + margin));
        if (Math.abs(lx) < DECK_W / 2 + 1 && lz > dockFrom - 1) return false;
        if (Math.abs(lx) < 3 && lz < -CABIN.halfW) return false;
        if (keepOut.some((k) => Math.hypot(lx - k.x, lz - k.y) < 1.2)) return false;
      }
      const w = this.toWorld(f.x, f.z);
      return !this.blocks(w.x, w.z, 0) && !this.footprints.some((o) => Math.hypot(o.x - f.x, o.z - f.z) < Math.hypot(o.hw, o.hd) + Math.hypot(f.hw, f.hd) + margin);
    };
    // The best spot: level ground first, then close to the grey cabin.
    const search = (hw: number, hd: number, turn: number, ok: (g: { lo: number; hi: number }) => boolean, pts?: number[][]): { f: Footprint; lo: number; hi: number } | null => {
      let best: { f: Footprint; lo: number; hi: number } | null = null;
      let bestScore = Infinity;
      for (let x = -SIDE_AREA.x; x <= SIDE_AREA.x; x += 1) {
        for (let z = SIDE_AREA.zMin; z <= SIDE_AREA.zMax; z += 1) {
          // Turned a little toward the dock.
          const f: Footprint = { x, z, hw, hd, yaw: -Math.sign(x) * turn };
          if (!free(f, 0.8)) continue;
          const g = survey(f, pts);
          if (g.lake || !ok(g)) continue;
          const score = (g.hi - g.lo) * 3 + Math.hypot(x, z - 2) * 0.12;
          if (score < bestScore) {
            bestScore = score;
            best = { f, lo: g.lo, hi: g.hi };
          }
        }
      }
      return best;
    };

    const cabin = search(GREEN.hw, GREEN.hd, GREEN.turn, (g) => g.lo > SEA_LEVEL + 0.6 && g.hi - g.lo < 1.2);
    if (cabin) {
      const { f, lo } = cabin;
      const base = cabin.hi + 0.02;
      // Model origin is the middle of its base; the walls sit a little off-centre.
      const [ox, oz] = this.turn(f, -GREEN.cx, -GREEN.cz);
      load(GREEN.file, { ...f, x: ox, z: oz }, base);
      collider(f, 0, 0, GREEN.hw, GREEN.hd, lo - 0.6, base + GREEN.height - 0.4);
      if (base - lo > 0.08) {
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(GREEN.hw * 2 - 0.1, base - lo + 0.4, GREEN.hd * 2 - 0.1), stone);
        plinth.position.set(f.x, (base + lo - 0.4) / 2, f.z);
        plinth.rotation.y = f.yaw;
        plinth.receiveShadow = true;
        this.group.add(plinth);
      }
      keep(f);
    }

    const cabana = search(CABANA.hw, CABANA.hd, CABANA.turn, (g) => g.lo > SEA_LEVEL + 0.3 && g.hi - g.lo < 0.8, [...CABANA.posts, [0, 0]]);
    if (cabana) {
      const { f, lo } = cabana;
      // Posts stand on the lowest ground and sink a little into the higher.
      load(CABANA.file, f, lo);
      for (const [px, pz] of CABANA.posts) collider(f, px, pz, 0.15, 0.15, lo - 0.5, lo + 3);
      keep(f);
    }
  }

  /** A point given in a building's own frame, to landing coordinates. */
  private turn(f: Footprint, px: number, pz: number): [number, number] {
    const c = Math.cos(f.yaw);
    const s = Math.sin(f.yaw);
    return [f.x + px * c + pz * s, f.z - px * s + pz * c];
  }

  /** World (x, z) to landing coordinates. */
  private toLocal(x: number, z: number): [number, number] {
    const r = this.group.rotation.y;
    const c = Math.cos(r);
    const s = Math.sin(r);
    const dx = x - this.group.position.x;
    const dz = z - this.group.position.z;
    return [dx * c - dz * s, dx * s + dz * c];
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
