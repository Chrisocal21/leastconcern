/**
 * Things the sea washes up: plastic bottles and old tin cans lying on the
 * sand. A bottle carries water; a tin can is a first pot that boils one drink
 * at a fire. They let a player survive from the very start with nothing but
 * what the beach gives, before any clay or building (Chris, Dec 26).
 *
 * Spots are fixed for a given island: two on the sand in front of where you
 * wake up, and more spread round the shore. A spot that has been picked up
 * gets something new after a few days. Which thing it is comes from the spot
 * and the day it was emptied, so nothing extra needs saving: the day taken
 * is kept in world.crates under the spot's id, like the supply cases.
 *
 * Placeholder models built from simple shapes until real ones exist.
 */
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { ActionBus } from '../core/actions';
import type { ItemId } from '../survival/items';
import { ISLAND_SIZE, type Terrain } from './terrain';
import { nearestSea } from './surf';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Vegetation } from './vegetation';
import { mulberry32 } from './rng';

/** Days before an emptied spot has something new on it. */
export const FIND_REFILL_DAYS = 3;
/** Spots round the shore, besides the two where you wake up. */
const SHORE_SPOTS = 16;
/** Beyond this the things are too small to see, so they are not drawn. */
const DRAW_DIST = 70;
/** The pick-up box is a little bigger than the thing, so it is easy to aim at. */
const HALF: [number, number, number] = [0.24, 0.12, 0.24];

export type FindKind = 'bottle' | 'tin_can';
const FIND_ITEM: Record<FindKind, ItemId> = { bottle: 'container_empty', tin_can: 'tin_can' };

interface Spot {
  id: string;
  index: number;
  pos: THREE.Vector3;
  mesh: THREE.Group;
  parts: Record<FindKind, THREE.Object3D>;
  collider: RAPIER.Collider;
  /** Always the same thing (the two by the wake-up spot). */
  fixed?: FindKind;
}

export class BeachFinds {
  readonly group = new THREE.Group();
  private spots: Spot[] = [];
  private byHandle = new Map<number, Spot>();
  private checkIn = 0;
  /** Where the player is, for drawing only the near ones. */
  private px = 0;
  private pz = 0;

  constructor(
    seed: number,
    private terrain: Terrain,
    vegetation: Vegetation,
    private bus: ActionBus,
    rapier: typeof RAPIER,
    world: RAPIER.World,
  ) {
    const pick = mulberry32(seed ^ 0xbea7f1);
    const wanted: Array<{ x: number; z: number; fixed?: FindKind }> = [];

    // Two on the sand in front of where you wake up: a bottle to your right, a can to your left.
    const wake = terrain.findBeachSpawn();
    const sea = nearestSea(terrain, wake.x, wake.z);
    if (sea) {
      const fx = sea.x - wake.x, fz = sea.z - wake.z;
      const len = Math.hypot(fx, fz) || 1;
      const ux = fx / len, uz = fz / len; // toward the sea
      const sx = -uz, sz = ux; // along the beach
      // First dry spot from a few tries, nearest the sea first.
      const near = (side: number): { x: number; z: number } | null => {
        for (const ahead of [1.8, 1.2, 2.4, 0.6, 0]) {
          for (const s of [side, side * 1.5, side * 0.6, side * 2]) {
            const x = wake.x + ux * ahead + sx * s, z = wake.z + uz * ahead + sz * s;
            if (this.dry(x, z)) return { x, z };
          }
        }
        return null;
      };
      const right = near(1.7), left = near(-2.2);
      if (right) wanted.push({ ...right, fixed: 'bottle' });
      if (left) wanted.push({ ...left, fixed: 'tin_can' });
    }

    // The rest round the shore, at the top of the wet sand.
    for (let k = 0; k < SHORE_SPOTS; k++) {
      const angle = ((k + 0.2 + pick() * 0.6) / SHORE_SPOTS) * Math.PI * 2;
      const inland = 1.5 + pick() * 4;
      // A rocky or steep bit of coast: try a little to either side.
      const spot = this.shoreSpot(angle, inland) ?? this.shoreSpot(angle + 0.05, inland) ?? this.shoreSpot(angle - 0.05, inland)
        ?? this.shoreSpot(angle + 0.1, inland) ?? this.shoreSpot(angle - 0.1, inland);
      if (spot) wanted.push(spot);
    }

    const bottle = makeBottle();
    const can = makeCan();
    wanted.forEach((w, index) => {
      if (!this.dry(w.x, w.z)) return;
      const pos = new THREE.Vector3(w.x, terrain.heightAt(w.x, w.z), w.z);
      vegetation.clearAround(pos.x, pos.z, 0.8);
      const mesh = new THREE.Group();
      mesh.position.copy(pos);
      mesh.rotation.y = pick() * Math.PI * 2;
      const parts = { bottle: bottle.clone(), tin_can: can.clone() };
      mesh.add(parts.bottle, parts.tin_can);
      this.group.add(mesh);
      const collider = world.createCollider(
        rapier.ColliderDesc.cuboid(...HALF).setSensor(true).setTranslation(pos.x, pos.y + HALF[1] * 0.6, pos.z),
      );
      const spot: Spot = { id: `beach_${index}`, index, pos, mesh, parts, collider, fixed: w.fixed };
      this.spots.push(spot);
      this.byHandle.set(collider.handle, spot);
    });
    this.refresh();
  }

  get all(): readonly Spot[] {
    return this.spots;
  }

  /** The thing lying at the spot behind this collider, or null if it is bare. */
  at(handle: number): { id: string; item: ItemId } | null {
    const spot = this.byHandle.get(handle);
    if (!spot || this.daysLeft(spot) > 0) return null;
    return { id: spot.id, item: FIND_ITEM[this.kindOf(spot)] };
  }

  /** Pick it up: into the pack, and the spot is bare for a few days. */
  take(id: string): ItemId | null {
    const spot = this.spots.find((s) => s.id === id);
    if (!spot || this.daysLeft(spot) > 0) return null;
    const item = FIND_ITEM[this.kindOf(spot)];
    this.bus.dispatch({ type: 'ADD_ITEM', itemId: item, count: 1 });
    this.bus.dispatch({ type: 'LOOT_CRATE', crateId: spot.id });
    this.refresh();
    return item;
  }

  /** Show what is lying where, once a second (new things arrive with the days). */
  update(dt: number, px: number, pz: number): void {
    this.px = px;
    this.pz = pz;
    this.checkIn -= dt;
    if (this.checkIn > 0) return;
    this.checkIn = 1;
    this.refresh();
  }

  private refresh(): void {
    for (const s of this.spots) {
      const bare = this.daysLeft(s) > 0;
      s.mesh.visible = !bare && Math.hypot(s.pos.x - this.px, s.pos.z - this.pz) < DRAW_DIST;
      s.collider.setEnabled(!bare);
      if (bare) continue;
      const kind = this.kindOf(s);
      s.parts.bottle.visible = kind === 'bottle';
      s.parts.tin_can.visible = kind === 'tin_can';
    }
  }

  private daysLeft(spot: Spot): number {
    const at = this.bus.state.world.crates[spot.id];
    if (at === undefined) return 0;
    return Math.max(0, FIND_REFILL_DAYS - (this.bus.state.day - at));
  }

  /** Bottles a bit more often than cans; the same answer every time for a spot and day. */
  private kindOf(spot: Spot): FindKind {
    if (spot.fixed) return spot.fixed;
    const taken = this.bus.state.world.crates[spot.id] ?? -1;
    const r = mulberry32((spot.index + 1) * 7919 + (taken + 2) * 104729)();
    return r < 0.6 ? 'bottle' : 'tin_can';
  }

  /** Walk in from the sea along this angle to the first dry sand, then a little further. */
  private shoreSpot(angle: number, inland: number): { x: number; z: number } | null {
    const t = this.terrain;
    const ux = Math.cos(angle), uz = Math.sin(angle);
    for (let d = ISLAND_SIZE * 0.55; d > ISLAND_SIZE * 0.2; d -= 1) {
      if (t.heightAt(ux * d, uz * d) < 0.25) continue;
      for (const extra of [0, 2, 4, -1, 7, 10]) {
        const x = ux * (d - inland - extra), z = uz * (d - inland - extra);
        if (this.dry(x, z)) return { x, z };
      }
      return null;
    }
    return null;
  }

  /** Low dry sand, not rocks and not a cliff. */
  private dry(x: number, z: number): boolean {
    const t = this.terrain;
    const h = t.heightAt(x, z);
    return h > 0.3 && h < 2 && t.slopeAt(x, z) < 0.35 && t.rockyShoreAt(x, z) < 0.5;
  }
}

/** One part of a placeholder: a geometry painted one colour, for merging. */
function part(geo: THREE.BufferGeometry, color: number, y = 0, rotX = 0): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo;
  if (rotX) g.rotateX(rotX);
  g.translate(0, y, 0);
  const c = new THREE.Color(color);
  const n = g.getAttribute('position').count;
  const cols = new Float32Array(n * 3);
  for (let k = 0; k < n; k++) cols.set([c.r, c.g, c.b], k * 3);
  g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal' && name !== 'color') g.deleteAttribute(name);
  return g;
}

/** Parts stood upright, merged into one mesh and laid on its side, a little sunk in the sand. */
function laidDown(parts: THREE.BufferGeometry[], tilt: number, lift: number, mat: THREE.Material): THREE.Mesh {
  const mesh = new THREE.Mesh(mergeGeometries(parts, false)!, mat);
  mesh.rotation.z = tilt;
  mesh.position.y = lift;
  mesh.castShadow = true;
  return mesh;
}

/** A clear-blue plastic bottle lying on its side. One draw call. */
function makeBottle(): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35 });
  return laidDown([
    part(new THREE.CylinderGeometry(0.038, 0.038, 0.17, 10), 0xb7d2da),
    part(new THREE.CylinderGeometry(0.0395, 0.0395, 0.06, 10, 1, true), 0x5f7f96),
    part(new THREE.CylinderGeometry(0.016, 0.038, 0.04, 10, 1, true), 0xb7d2da, 0.105),
    part(new THREE.CylinderGeometry(0.017, 0.017, 0.022, 8), 0x2f6fae, 0.136),
  ], Math.PI / 2 - 0.08, 0.03, mat);
}

/** An old rusty tin can on its side, open end showing. One draw call. */
function makeCan(): THREE.Mesh {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.5, side: THREE.DoubleSide });
  return laidDown([
    part(new THREE.CylinderGeometry(0.042, 0.042, 0.11, 12, 1, true), 0x8c8378),
    part(new THREE.CylinderGeometry(0.0435, 0.0435, 0.03, 12, 1, true), 0x7a4a2a, -0.025),
    part(new THREE.CircleGeometry(0.042, 12), 0x7a4a2a, -0.055, Math.PI / 2),
    part(new THREE.CircleGeometry(0.04, 12), 0x2a2622, 0.045, -Math.PI / 2),
  ], Math.PI / 2 + 0.12, 0.036, mat);
}
