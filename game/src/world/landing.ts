/**
 * The boat landing (docs/CHAPTER_ONE.md, Stage 2): a small dock village on
 * the beach, a short walk along the shore from where the player wakes. It is
 * where the supply boat should come, where the radio sits (Stage 3), and
 * later the way into the resort (Phase 6).
 *
 * Hand-placed by rule, not by hand: the spot is found from the seed, so every
 * world with the same seed has the landing in the same place.
 *
 * Dec 26 (Chris): every deck and every cabin floor is at one height, and all
 * the decks join up. A boardwalk runs along the beach from bank to bank, with
 * four cabins side by side against its land side: a green cabin, the grey
 * cabin (the radio), the fisherman's house and another green cabin. The main
 * dock runs out from the boardwalk to the fisherman's little office at the
 * end, and a market deck beside it has two cabanas over a fish stall and a
 * cooking corner. The models are Meshy (see CREDITS.md); colliders are set
 * from the start and match them. The fisherman (fisherman.ts) fishes by his
 * office, cooks, sells, and goes home.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { Terrain } from './terrain';
import { ISLAND_SIZE, SEA_LEVEL } from './terrain';
import { Fisherman, type FisherRoute } from './fisherman';

const R = ISLAND_SIZE / 2;
const MODELS = '/assets/models/';
/** Deck tops and cabin floors, all one height (was 1.25 for the old jetty alone). */
const VY = 1.7;
/** Where the site search wants sand to meet a deck: kept from the old jetty, so the landing stays put. */
const SITE_DECK_Y = 1.25;
/** The dock model is a 5 m square with its walking surface 2.08 m up and posts 2.2 m from the middle. */
const DOCK_SIZE = 5;
const DOCK_TOP = 2.08;
const DOCK_POST = 2.2;
/** The site search still uses the old shed's depth, so the landing stays exactly where it always was. */
const SITE_SHED_D = 3.4;
/**
 * The grey cabin (lc-dockside-cabin.glb), measured from the file: outer walls
 * at x ±2.05 and z -2.32..2.31, about 0.2 m thick, the doorway at x 0.3..1.5
 * on the front (+z), 2.2 m high. Its floor top is 0.07 m up.
 */
const CABIN = { halfW: 2.05, back: -2.32, front: 2.31, wall: 0.2, doorL: 0.3, doorR: 1.5, floorTop: 0.07 };
/**
 * The green cabin (lc-dockside-cabin-b.glb): walls x -1.85..1.75, z
 * -2.35..2.2; its door is shut (part of the wall), so it is solid. Roof to 3.55 m.
 */
const GREEN = { cx: -0.05, cz: -0.07, hw: 1.8, hd: 2.28, front: 2.2, height: 3.55 };
/** The cabana (lc-covered-cabana.glb): four posts at x ±2.15, z -1.7 / 1.65, open underneath. */
const CABANA_POSTS = [[-2.15, -1.7], [2.15, -1.7], [-2.15, 1.65], [2.15, 1.65]];
const CABANA_SCALE = 0.85;
/** The fishing office: the green cabin, small. */
const OFFICE_SCALE = 0.65;

/** Landing layout, in metres from the old shed spot (+z out to sea). */
const WALK = { x0: -7.5, x1: 15.5, z0: 8, z1: 11 };
const DOCK_HW = 1.5;
const MARKET = { x0: DOCK_HW, x1: 11.5, z0: WALK.z1, z1: 17.5 };
/** The wide deck at the end of the dock, with the office on it. */
const END_DECK = { hw: 4.5, d: 5.5 };
const GAP = 0.25;
/** The cabins, left to right, fronts against the boardwalk. */
const ROW: { kind: 'grey' | 'green'; x: number; role: 'radio' | 'fisher' | 'empty' }[] = [
  { kind: 'green', x: -(CABIN.halfW + GAP + GREEN.hw), role: 'empty' },
  { kind: 'grey', x: 0, role: 'radio' },
  { kind: 'grey', x: CABIN.halfW * 2 + GAP, role: 'fisher' },
  { kind: 'green', x: CABIN.halfW * 3 + GAP * 2 + GREEN.hw, role: 'empty' },
];
const C1 = new THREE.Vector2(4.3, 14.3);
const C2 = new THREE.Vector2(9.4, 14.3);

interface Box { w: number; h: number; d: number; x: number; y: number; z: number; rx?: number; collide?: boolean }
/** A ground plan in landing coordinates: centre, half sizes, turn. */
interface Footprint { x: number; z: number; hw: number; hd: number; yaw: number }
interface Rect { x0: number; x1: number; z0: number; z1: number }
interface Ramp extends Rect { foot: number }

export class Landing {
  readonly group = new THREE.Group();
  /** Out at the end of the dock: where you wait for the boat. */
  readonly end = new THREE.Vector3();
  /** Inside the grey cabin, on the table: the radio's spot (Stage 3). */
  readonly table = new THREE.Vector3();
  /** Middle of the whole landing, for the compass marker. */
  readonly center = new THREE.Vector3();
  /** Where the fisherman fishes, by his office (world). */
  readonly fisherSpot = new THREE.Vector3();
  /** Ground to keep clear of trees and bushes (world x, z, radius). */
  readonly clearings: { x: number; z: number; r: number }[] = [];

  private fisher: Fisherman | null = null;
  /** Every building's and deck's ground plan, so loot and the like keep out of them. */
  private readonly footprints: Footprint[] = [];
  private readonly loader = new GLTFLoader();
  private readonly models = new Map<string, Promise<THREE.Object3D>>();

  constructor(terrain: Terrain, rapier: typeof RAPIER, world: RAPIER.World) {
    const site = findSite(terrain);
    const { angle, shedD, deckEnd } = site;
    const ux = Math.cos(angle);
    const uz = Math.sin(angle);
    const origin = new THREE.Vector3(ux * shedD, 0, uz * shedD);
    const rotY = Math.atan2(ux, uz);
    this.group.position.copy(origin);
    this.group.rotation.y = rotY;
    this.group.updateMatrixWorld(true);
    const ground = (lx: number, lz: number) => terrain.heightAt(...xz(this.toWorld(lx, lz)));

    // The end of the dock, in deep water; never so short that it runs into the market.
    const z1 = Math.max(deckEnd - shedD, MARKET.z1 + END_DECK.d + 3);
    const endDeck: Rect = { x0: -END_DECK.hw, x1: END_DECK.hw, z0: z1 - END_DECK.d, z1 };
    const decks: Rect[] = [
      WALK,
      { x0: -DOCK_HW, x1: DOCK_HW, z0: WALK.z1, z1: endDeck.z0 },
      MARKET,
      endDeck,
    ];

    const wood: Box[] = [];
    const stone: Box[] = [];
    const solid: Box[] = [];
    const deckStandIn: Box[] = [];

    // ---- decks: one collider each, thick enough that nothing slips under ----
    for (const r of decks) {
      const w = r.x1 - r.x0;
      const d = r.z1 - r.z0;
      deckStandIn.push({ w, h: 0.18, d, x: (r.x0 + r.x1) / 2, y: VY - 0.09, z: (r.z0 + r.z1) / 2 });
      solid.push({ w, h: 1.2, d, x: (r.x0 + r.x1) / 2, y: VY - 0.6, z: (r.z0 + r.z1) / 2 });
      this.footprints.push({ x: (r.x0 + r.x1) / 2, z: (r.z0 + r.z1) / 2, hw: w / 2, hd: d / 2, yaw: 0 });
    }

    // ---- ramps down to the beach, either side of the dock and market ----
    const ramps: Ramp[] = [];
    for (const [x0, x1] of [[-5.5, -3], [12, 14.5]]) {
      const xc = (x0 + x1) / 2;
      let len = 2;
      let foot = ground(xc, WALK.z1 + len);
      len = THREE.MathUtils.clamp((VY - foot) * 1.8, 1.2, 4);
      foot = ground(xc, WALK.z1 + len);
      const rise = VY - foot;
      if (rise < 0.15) continue;
      ramps.push({ x0, x1, z0: WALK.z1, z1: WALK.z1 + len, foot });
      const tilt = Math.atan2(rise, len);
      const slope = Math.hypot(len, rise);
      wood.push({ w: x1 - x0, h: 0.1, d: slope, x: xc, y: foot + rise / 2 - 0.05, z: WALK.z1 + len / 2, rx: tilt });
      const mid = this.toWorld(xc, WALK.z1 + len / 2, foot + rise / 2 - 0.05);
      const rq = new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt, rotY, 0, 'YXZ'));
      world.createCollider(rapier.ColliderDesc.cuboid((x1 - x0) / 2, 0.05, slope / 2).setTranslation(mid.x, mid.y, mid.z).setRotation(rq));
    }

    // ---- the cabins, side by side, floors at deck height ----
    const cabinZ = { grey: WALK.z0 - CABIN.front, green: WALK.z0 - GREEN.front };
    const walkIn: Rect[] = [];
    let radioAt = new THREE.Vector2();
    let fisherHouse = new THREE.Vector2();
    for (const slot of ROW) {
      const grey = slot.kind === 'grey';
      const cz = grey ? cabinZ.grey : cabinZ.green;
      const hw = grey ? CABIN.halfW : GREEN.hw;
      const midZ = grey ? cz + (CABIN.front + CABIN.back) / 2 : cz + GREEN.cz;
      const hd = grey ? (CABIN.front - CABIN.back) / 2 : GREEN.hd;
      // A stone base down to the lowest ground under it.
      let lo = Infinity;
      for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) lo = Math.min(lo, ground(slot.x + (i / 2) * hw, midZ + (j / 2) * hd));
      const baseTop = grey ? VY - CABIN.floorTop : VY;
      if (baseTop - lo > 0.05) stone.push({ w: hw * 2 - 0.1, h: baseTop - lo + 0.4, d: hd * 2 - 0.1, x: slot.x, y: (baseTop + lo - 0.4) / 2, z: midZ });
      this.footprints.push({ x: slot.x, z: midZ, hw, hd, yaw: 0 });
      if (grey) {
        this.greyCabinColliders(slot.x, cz, solid);
        walkIn.push({ x0: slot.x - CABIN.halfW, x1: slot.x + CABIN.halfW, z0: cz + CABIN.back, z1: cz + CABIN.front });
        this.put('landing/lc-dockside-cabin.glb', slot.x, baseTop, cz);
        if (slot.role === 'radio') radioAt = new THREE.Vector2(slot.x, cz);
        if (slot.role === 'fisher') fisherHouse = new THREE.Vector2(slot.x, cz);
      } else {
        solid.push({ w: hw * 2, h: GREEN.height - 0.4 + 0.6, d: hd * 2, x: slot.x, y: VY - 0.6 + (GREEN.height - 0.4 + 0.6) / 2, z: midZ });
        this.put('landing/lc-dockside-cabin-b.glb', slot.x - GREEN.cx, VY, cz);
      }
    }

    // ---- inside the grey cabin: the radio table and a crate ----
    const t = CABIN.wall;
    const tableX = radioAt.x - CABIN.halfW + 0.95;
    const tableZ = radioAt.y + CABIN.back + t + 0.5;
    this.table3(wood, tableX, tableZ, 1.4, 0.7, 0.8);
    solid.push({ w: 0.8, h: 0.6, d: 0.6, x: radioAt.x + CABIN.halfW - 0.65, y: VY + 0.3, z: radioAt.y + CABIN.back + t + 0.45 });
    wood.push({ ...solid[solid.length - 1] });

    // ---- the market: a fish stall and a cooking corner under two cabanas, a table by the water ----
    for (const c of [C1, C2]) {
      this.put('landing/lc-covered-cabana.glb', c.x, VY, c.y, 0, CABANA_SCALE);
      for (const [px, pz] of CABANA_POSTS) solid.push({ w: 0.24, h: 3, d: 0.24, x: c.x + px * CABANA_SCALE, y: VY + 1.5, z: c.y + pz * CABANA_SCALE });
    }
    // The stall: a bench of fish, facing the boardwalk.
    const stall = new THREE.Vector2(C1.x, 13.4);
    this.put('pieces/lc-workbench.glb', stall.x, VY, stall.y);
    solid.push({ w: 1.75, h: 0.9, d: 1.07, x: stall.x, y: VY + 0.45, z: stall.y });
    const top = VY + 0.9;
    this.fish('lc-bluegill', stall.x - 0.72, top, stall.y - 0.1, 0.3);
    this.fish('lc-bluegill', stall.x - 0.52, top, stall.y + 0.15, -0.2);
    this.fish('lc-bluegill', stall.x - 0.32, top, stall.y - 0.05, 0.1);
    this.fish('lc-flounder', stall.x - 0.02, top, stall.y, -0.15);
    this.fish('lc-flounder', stall.x + 0.25, top, stall.y + 0.22, 0.25);
    this.fish('lc-northern-pike', stall.x + 0.4, top, stall.y - 0.12, 0.05);
    this.put('pieces/lc-chest.glb', 2.25, VY, 14.2, Math.PI / 2);
    solid.push({ w: 0.5, h: 0.4, d: 0.8, x: 2.25, y: VY + 0.2, z: 14.2 });
    // The cooking corner: a stone fire box with a grate and a pot, and a prep bench.
    const grill = new THREE.Vector2(C2.x - 0.7, 13.4);
    stone.push({ w: 1.0, h: 0.75, d: 0.8, x: grill.x, y: VY + 0.375, z: grill.y });
    solid.push({ w: 1.0, h: 0.8, d: 0.8, x: grill.x, y: VY + 0.4, z: grill.y });
    this.put('pieces/lc-cook-grate.glb', grill.x, VY + 0.75, grill.y);
    this.put('pieces/lc-cook-pot.glb', grill.x - 0.15, VY + 0.83, grill.y);
    this.fish('lc-bluegill', grill.x + 0.2, VY + 0.84, grill.y + 0.1, 0.4);
    const coals = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.05, 0.6), new THREE.MeshStandardMaterial({ color: 0x3a1a10, emissive: 0xff5a1e, emissiveIntensity: 1.1, roughness: 1 }));
    coals.position.set(grill.x, VY + 0.72, grill.y);
    this.group.add(coals);
    this.put('pieces/lc-workbench.glb', C2.x + 0.9, VY, 13.55);
    solid.push({ w: 1.75, h: 0.9, d: 1.07, x: C2.x + 0.9, y: VY + 0.45, z: 13.55 });
    this.fish('lc-northern-pike', C2.x + 0.9, VY + 0.9, 13.45, 0.1);
    this.fish('lc-flounder', C2.x + 1.4, VY + 0.9, 13.6, -0.3);
    // By the water: a table with benches, and fish drying on a rack.
    this.table3(wood, C1.x, 16.6, 1.8, 0.7, 0.75, solid);
    for (const bz of [15.95, 17.25]) {
      wood.push({ w: 1.8, h: 0.06, d: 0.3, x: C1.x, y: VY + 0.44, z: bz });
      for (const sx of [-0.75, 0.75]) wood.push({ w: 0.08, h: 0.42, d: 0.22, x: C1.x + sx, y: VY + 0.21, z: bz });
    }
    this.put('pieces/lc-drying-rack.glb', C2.x, VY, 16.8, 0, 0.85);
    solid.push({ w: 1.85, h: 1.3, d: 0.8, x: C2.x, y: VY + 0.65, z: 16.8 });
    for (const [dx, f] of [[-0.6, 'lc-flounder'], [0, 'lc-northern-pike'], [0.6, 'lc-flounder']] as [number, string][]) this.hangFish(f, C2.x + dx, VY + 1.2, 16.8);
    this.put('pieces/lc-fish-trap.glb', 11.0, VY, 16.0, 0.6);
    this.put('props/lc-rope.glb', 10.9, VY + 0.48, 16.0, 0, 3);

    // ---- the fisherman's house: his things inside and out ----
    const fh = fisherHouse;
    const doorX = fh.x + (CABIN.doorL + CABIN.doorR) / 2;
    const wallZ = fh.y + CABIN.front;
    // Outside, against the front wall: a trap, a coil of rope, a life ring, rods, a net.
    // (The front window is at x -1.4..-0.5, 1.3 to 2.2 m up; the door at x 0.3..1.5.)
    this.put('pieces/lc-fish-trap.glb', fh.x - 1.2, VY, wallZ + 0.4, 0.1);
    this.put('props/lc-rope.glb', fh.x - 0.15, VY, wallZ + 0.3, 0, 3.5);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.07, 8, 20), new THREE.MeshStandardMaterial({ color: 0xc0583a, roughness: 0.8 }));
    ring.position.set(fh.x - 0.1, VY + 1.55, wallZ + 0.08);
    ring.castShadow = true;
    this.group.add(ring);
    this.net(fh.x - 0.95, VY + 0.65, wallZ + 0.04, 0.9, 1.0);
    for (const [dx, lean] of [[CABIN.doorR + 0.25, 0.12], [CABIN.doorR + 0.38, 0.08]]) this.rod(fh.x + dx, wallZ + 0.12, 2.4, lean);
    // Inside: a bed, a bench of tackle and fish, a trophy pike on the wall, a chest, rods in the corner.
    const back = fh.y + CABIN.back + t;
    this.put('pieces/lc-bedroll.glb', fh.x - CABIN.halfW + t + 0.55, VY, back + 1.05);
    this.put('pieces/lc-workbench.glb', fh.x + CABIN.halfW - t - 0.55, VY, back + 1.0, -Math.PI / 2);
    solid.push({ w: 1.07, h: 0.9, d: 1.75, x: fh.x + CABIN.halfW - t - 0.55, y: VY + 0.45, z: back + 1.0 });
    this.fish('lc-flounder', fh.x + CABIN.halfW - t - 0.5, VY + 0.9, back + 0.7, 1.4);
    this.put('pieces/lc-fish-trap.glb', fh.x + CABIN.halfW - t - 0.5, VY + 0.9, back + 1.5, Math.PI / 2, 0.6);
    this.put('fish/lc-northern-pike.glb', fh.x - 0.2, VY + 1.6, back + 0.1, 0, 1.2);
    this.put('pieces/lc-chest.glb', fh.x - CABIN.halfW + t + 0.3, VY, wallZ - t - 0.6, Math.PI / 2);
    solid.push({ w: 0.5, h: 0.4, d: 0.8, x: fh.x - CABIN.halfW + t + 0.3, y: VY + 0.2, z: wallZ - t - 0.6 });
    for (const [dx, lean] of [[0.15, 0.1], [0.3, 0.06], [0.22, 0.14]]) this.rod(fh.x + CABIN.halfW - t - dx, wallZ - t - 0.12, 2.2, lean, 0, 1);

    // ---- the office at the end of the dock, a cabana over his fishing spot ----
    const office = new THREE.Vector2(-2.6, z1 - 2.6);
    const ow = GREEN.hw * OFFICE_SCALE;
    const od = GREEN.hd * OFFICE_SCALE;
    // Turned so its front faces along the deck toward his spot (+x).
    this.put('landing/lc-dockside-cabin-b.glb', office.x - GREEN.cz * OFFICE_SCALE, VY, office.y + GREEN.cx * OFFICE_SCALE, Math.PI / 2, OFFICE_SCALE);
    solid.push({ w: od * 2, h: GREEN.height * OFFICE_SCALE + 0.6, d: ow * 2, x: office.x, y: VY - 0.6 + (GREEN.height * OFFICE_SCALE + 0.6) / 2, z: office.y });
    this.footprints.push({ x: office.x, z: office.y, hw: od, hd: ow, yaw: 0 });
    const shade = new THREE.Vector2(2.3, z1 - 2.3);
    this.put('landing/lc-covered-cabana.glb', shade.x, VY, shade.y, 0, CABANA_SCALE);
    for (const [px, pz] of CABANA_POSTS) solid.push({ w: 0.24, h: 3, d: 0.24, x: shade.x + px * CABANA_SCALE, y: VY + 1.5, z: shade.y + pz * CABANA_SCALE });

    const fishAt = new THREE.Vector2(2.7, z1 - 0.6);
    this.fisherSpot.copy(this.toWorld(fishAt.x, fishAt.y, VY));
    // His rod, propped at the edge with the line in the water; a bucket, a stool, a tackle box.
    const rodBase = new THREE.Vector3(fishAt.x + 0.35, VY, z1 - 0.2);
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
    bucket.position.set(fishAt.x - 0.7, VY + 0.15, fishAt.y - 0.3);
    bucket.castShadow = true;
    this.group.add(bucket);
    wood.push({ w: 0.4, h: 0.05, d: 0.4, x: fishAt.x + 0.9, y: VY + 0.45, z: fishAt.y - 1.0 });
    for (const [sx, sz] of [[-0.15, -0.15], [0.15, -0.15], [-0.15, 0.15], [0.15, 0.15]]) wood.push({ w: 0.05, h: 0.45, d: 0.05, x: fishAt.x + 0.9 + sx, y: VY + 0.225, z: fishAt.y - 1.0 + sz });
    this.put('pieces/lc-chest.glb', office.x + od + 0.35, VY, office.y + 0.2, Math.PI / 2, 0.6);
    for (const [dz, lean] of [[-0.6, 0.1], [-0.45, 0.06]]) this.rod(office.x + od + 0.1, office.y + dz, 1.5, lean, -1, 0);

    // ---- draw it all ----
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8a7258, roughness: 0.95, flatShading: true });
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x6e6a64, roughness: 1, flatShading: true });
    const addMesh = (boxes: Box[], mat: THREE.Material): THREE.Mesh => {
      const mesh = new THREE.Mesh(mergeGeometries(boxes.map(boxGeo), false), mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    addMesh(wood, woodMat);
    if (stone.length) addMesh(stone, stoneMat);
    const decksStandIn = addMesh(deckStandIn, woodMat);
    const q = { x: 0, y: Math.sin(rotY / 2), z: 0, w: Math.cos(rotY / 2) };
    for (const b of solid) {
      const c = this.toWorld(b.x, b.z, b.y);
      world.createCollider(rapier.ColliderDesc.cuboid(b.w / 2, b.h / 2, b.d / 2).setTranslation(c.x, c.y, c.z).setRotation(q));
    }

    // The real decks: dock model tiles, stretched to each deck, posts carried down to the sea floor.
    this.model('landing/lc-dock-platform.glb').then((src) => {
      const posts: Box[] = [];
      const fileBottom = VY - DOCK_TOP;
      for (const r of decks) {
        const nx = Math.max(1, Math.round((r.x1 - r.x0) / DOCK_SIZE));
        const nz = Math.max(1, Math.round((r.z1 - r.z0) / DOCK_SIZE));
        const sx = (r.x1 - r.x0) / nx;
        const sz = (r.z1 - r.z0) / nz;
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
          const x = r.x0 + sx * (i + 0.5);
          const z = r.z0 + sz * (j + 0.5);
          const piece = src.clone(true);
          piece.position.set(x, fileBottom, z);
          piece.scale.set(sx / DOCK_SIZE, 1, sz / DOCK_SIZE);
          this.group.add(piece);
          for (const px of [-1, 1]) for (const pz of [-1, 1]) {
            const lx = x + px * DOCK_POST * (sx / DOCK_SIZE);
            const lz = z + pz * DOCK_POST * (sz / DOCK_SIZE);
            const g = ground(lx, lz);
            if (g >= fileBottom) continue;
            posts.push({ w: 0.26, h: fileBottom + 0.1 - (g - 0.4), d: 0.26, x: lx, y: (fileBottom + 0.1 + g - 0.4) / 2, z: lz });
          }
        }
      }
      if (posts.length) addMesh(posts, new THREE.MeshStandardMaterial({ color: 0x5e4f3e, roughness: 1 }));
      this.group.remove(decksStandIn);
      decksStandIn.geometry.dispose();
    }).catch((err) => console.warn('[landing] dock model did not load; keeping the plain decks', err));

    // ---- where things are ----
    this.end.copy(this.toWorld(-0.3, z1 - 1.2, VY));
    this.table.copy(this.toWorld(tableX, tableZ, VY + 0.85));
    this.center.copy(this.toWorld(0, (WALK.z0 + WALK.z1) / 2, VY));
    for (const f of this.footprints) {
      // Long decks get a row of circles; buildings one each.
      const long = Math.max(f.hw, f.hd);
      const short = Math.min(f.hw, f.hd);
      const n = Math.max(1, Math.round(long / (short + 1.5)));
      const seg = long / n;
      for (let k = 0; k < n; k++) {
        const u = (k + 0.5) / n * 2 - 1;
        const lx = f.x + (f.hw >= f.hd ? u * long : 0);
        const lz = f.z + (f.hw < f.hd ? u * long : 0);
        const w = this.toWorld(lx, lz);
        this.clearings.push({ x: w.x, z: w.z, r: Math.hypot(seg, short) + 1 });
      }
    }

    // ---- the fisherman ----
    const inside = (r: Rect, lx: number, lz: number) => lx >= r.x0 && lx <= r.x1 && lz >= r.z0 && lz <= r.z1;
    // Ground height anywhere he walks, in landing coordinates: a deck or cabin floor, a ramp, or the sand.
    const heightLocal = (lx: number, lz: number): number => {
      if (decks.some((r) => inside(r, lx, lz)) || walkIn.some((r) => inside(r, lx, lz))) return VY;
      for (const r of ramps) if (inside(r, lx, lz)) return VY - ((lz - r.z0) / (r.z1 - r.z0)) * (VY - r.foot);
      return ground(lx, lz);
    };
    const v = (x: number, z: number) => new THREE.Vector2(x, z);
    const lane = 0.9; // he walks the dock on this side, clear of your waiting spot
    const offDeck = [v(lane, endDeck.z0 + 0.2), v(lane, WALK.z1 + 0.9)];
    const aisle = (C1.x + C2.x) / 2; // between the two cabanas
    const intoMarket = [...offDeck, v(aisle, WALK.z1 + 0.9), v(aisle, C1.y)];
    const route: FisherRoute = {
      fish: { at: fishAt, face: 0.25, clip: 'Listening_Gesture', stay: [45, 90] },
      trips: [
        {
          // Cooking at the fire box.
          weight: 3,
          path: [...intoMarket, v(grill.x + 0.2, C2.y)],
          place: { at: v(grill.x + 0.2, C2.y), face: Math.PI, clip: 'Idle', stay: [20, 35] },
        },
        {
          // Behind the stall, facing the boardwalk.
          weight: 2,
          path: [...intoMarket, v(stall.x, C1.y)],
          place: { at: v(stall.x, C1.y), face: Math.PI, clip: 'Idle', stay: [20, 35] },
        },
        {
          // Home: along the boardwalk, in at his door, to his bench.
          weight: 2,
          path: [v(lane, endDeck.z0 + 0.2), v(lane, 9.9), v(doorX, 9.9), v(doorX, wallZ - 0.8), v(fh.x + 0.4, back + 1.0)],
          place: { at: v(fh.x + 0.4, back + 1.0), face: Math.PI / 2, clip: 'Idle', stay: [12, 25] },
        },
      ],
    };
    this.loader.loadAsync(MODELS + 'landing/lc-fisherman.glb').then((gltf) => {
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

  /** True when (x, z) is inside one of the landing's buildings or decks (with a margin). */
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

  /** True while (x, z) is out on the dock end (the waiting spot). */
  onJetty(x: number, z: number): boolean {
    return Math.hypot(x - this.end.x, z - this.end.z) < 6;
  }

  /** A model file, loaded once; each call gets the same original (clone it to place it). */
  private model(file: string): Promise<THREE.Object3D> {
    let p = this.models.get(file);
    if (!p) {
      p = this.loader.loadAsync(MODELS + file).then((gltf) => {
        gltf.scene.traverse((n) => {
          const mesh = n as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
        });
        return gltf.scene;
      });
      this.models.set(file, p);
    }
    return p;
  }

  /** Place a copy of a model (landing coordinates, turned and scaled). */
  private put(file: string, x: number, y: number, z: number, yaw = 0, scale = 1, flat = false): void {
    this.model(file).then((src) => {
      const o = src.clone(true);
      o.position.set(x, y, z);
      if (flat) o.rotation.set(-Math.PI / 2, yaw, 0, 'YXZ');
      else o.rotation.y = yaw;
      o.scale.setScalar(scale);
      this.group.add(o);
    }).catch((err) => console.warn('[landing] model did not load', file, err));
  }

  /** A fish lying on its side on a table top. */
  private fish(name: string, x: number, y: number, z: number, yaw: number): void {
    this.put(`fish/${name}.glb`, x, y + 0.03, z, yaw, 1, true);
  }

  /** A fish hanging head up from a rail. */
  private hangFish(name: string, x: number, railY: number, z: number): void {
    this.model(`fish/${name}.glb`).then((src) => {
      const o = src.clone(true);
      const len = new THREE.Box3().setFromObject(src).getSize(new THREE.Vector3()).x;
      o.rotation.set(0, Math.PI / 2, Math.PI / 2, 'YXZ');
      o.position.set(x, railY - len / 2, z);
      this.group.add(o);
    }).catch((err) => console.warn('[landing] fish did not load', name, err));
  }

  /** A plain table (top and four legs); solid if a collider list is given. */
  private table3(wood: Box[], x: number, z: number, w: number, d: number, h: number, solid?: Box[]): void {
    wood.push({ w, h: 0.07, d, x, y: VY + h - 0.035, z });
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      wood.push({ w: 0.07, h: h - 0.07, d: 0.07, x: x + sx * (w / 2 - 0.08), y: VY + (h - 0.07) / 2, z: z + sz * (d / 2 - 0.08) });
    }
    if (solid) solid.push({ w, h, d, x, y: VY + h / 2, z });
  }

  /** A fishing rod leaning against a wall (base on the floor); the wall is toward (wx, wz). */
  private rod(x: number, z: number, len: number, lean: number, wx = 0, wz = -1): void {
    const dir = new THREE.Vector3(wx * lean, 1, wz * lean).normalize();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.018, len, 5), new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.6 }));
    m.position.set(x, VY, z).addScaledVector(dir, len / 2);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
    m.castShadow = true;
    this.group.add(m);
  }

  /** A fishing net hung flat on a wall: a see-through mesh of cord. */
  private net(x: number, y: number, z: number, w: number, h: number): void {
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    g.strokeStyle = '#8f8a78';
    g.lineWidth = 2;
    for (let k = 0; k <= 64; k += 8) {
      g.beginPath(); g.moveTo(k, 0); g.lineTo(k, 64); g.stroke();
      g.beginPath(); g.moveTo(0, k); g.lineTo(64, k); g.stroke();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(w * 3, h * 3);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: tex, alphaTest: 0.5, transparent: false, side: THREE.DoubleSide, roughness: 1 }));
    m.position.set(x, y, z);
    this.group.add(m);
  }

  /** Walls and floor of a grey cabin centred at (x, cz), doorway to the front. */
  private greyCabinColliders(x: number, cz: number, solid: Box[]): void {
    const t = CABIN.wall;
    const bottom = VY - 1.2;
    const h = VY + 2.9 - bottom;
    const y = bottom + h / 2;
    const depth = CABIN.front - CABIN.back;
    const midZ = cz + (CABIN.front + CABIN.back) / 2;
    const W = CABIN.halfW * 2;
    solid.push({ w: W, h: 1.2, d: depth, x, y: VY - 0.6, z: midZ });
    solid.push({ w: W, h, d: t, x, y, z: cz + CABIN.back + t / 2 });
    solid.push({ w: t, h, d: depth, x: x - CABIN.halfW + t / 2, y, z: midZ });
    solid.push({ w: t, h, d: depth, x: x + CABIN.halfW - t / 2, y, z: midZ });
    const leftW = CABIN.doorL + CABIN.halfW;
    const rightW = CABIN.halfW - CABIN.doorR;
    solid.push({ w: leftW, h, d: t, x: x - CABIN.halfW + leftW / 2, y, z: cz + CABIN.front - t / 2 });
    solid.push({ w: rightW, h, d: t, x: x + CABIN.halfW - rightW / 2, y, z: cz + CABIN.front - t / 2 });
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
      while (deckStart > shore - 12 && at(deckStart) < SITE_DECK_Y - 0.25) deckStart -= 0.5;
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
