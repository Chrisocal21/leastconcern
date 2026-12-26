/**
 * Supply cases: orange hard cases left around the island from the resort's
 * better days. Press E to open one for salvage and, now and then, a piece of
 * factory-made gear (found things look manufactured; crafted things look
 * hand-made). An opened case fills up again after a few days.
 *
 * Spots are fixed for a given island: around the resort lobby, the landing,
 * each trail end, and a few seeded places inland.
 */
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { ActionBus } from '../core/actions';
import type { ItemId } from '../survival/items';
import { countItem } from '../survival/crafting';
import type { Terrain } from './terrain';
import type { Landing } from './landing';
import type { Resort } from './resort';
import type { Trails } from './trails';
import type { Vegetation } from './vegetation';
import { mulberry32 } from './rng';

const MODEL_URL = '/assets/models/props/lc-supply-case.glb';
/** The model is 0.65 m long; this makes it a sturdy 0.8 m case. */
const SCALE = 1.25;
const HALF: [number, number, number] = [0.41, 0.22, 0.29];
/** Days before an opened case is full again. */
export const CRATE_REFILL_DAYS = 4;

interface LootEntry {
  item: ItemId;
  min: number;
  max: number;
  weight: number;
}

/** Salvage first, gear rarely. Weights are relative. */
const LOOT: LootEntry[] = [
  { item: 'cloth', min: 1, max: 3, weight: 10 },
  { item: 'rope', min: 1, max: 2, weight: 9 },
  { item: 'nails', min: 2, max: 6, weight: 9 },
  { item: 'scrap_metal', min: 1, max: 3, weight: 8 },
  { item: 'battery', min: 1, max: 1, weight: 5 },
  { item: 'copper_wire', min: 1, max: 2, weight: 5 },
  { item: 'cloth_bandage', min: 1, max: 2, weight: 6 },
  // Seed stock from the resort kitchen: plant one to grow more.
  { item: 'carrot', min: 2, max: 3, weight: 6 },
  { item: 'potato', min: 2, max: 4, weight: 6 },
  { item: 'iron_ingot', min: 1, max: 2, weight: 4 },
  { item: 'circuit_board', min: 1, max: 1, weight: 2 },
  { item: 'medkit', min: 1, max: 1, weight: 2 },
  { item: 'arrow_sport', min: 4, max: 8, weight: 4 },
  { item: 'bow_recurve', min: 1, max: 1, weight: 2 },
];

export interface Crate {
  id: string;
  pos: THREE.Vector3;
  rotY: number;
  mesh: THREE.Group;
  colliderHandle: number;
}

export class LootCrates {
  readonly group = new THREE.Group();
  private crates: Crate[] = [];
  private byHandle = new Map<number, Crate>();
  private rand = Math.random;

  constructor(
    seed: number,
    private terrain: Terrain,
    private landing: Landing,
    resort: Resort,
    trails: Trails,
    vegetation: Vegetation,
    private bus: ActionBus,
    rapier: typeof RAPIER,
    world: RAPIER.World,
  ) {
    const pick = mulberry32(seed ^ 0xc8a7e);
    const wanted: Array<[number, number]> = [];
    // Two by the resort lobby, one by the landing shed.
    for (let k = 0; k < 2; k++) {
      const a = pick() * Math.PI * 2;
      wanted.push([resort.lobby.x + Math.cos(a) * 12, resort.lobby.z + Math.sin(a) * 12]);
    }
    wanted.push([landing.center.x + 4, landing.center.z + 4]);
    // One at the end of each trail.
    for (const path of trails.paths) {
      const end = path[path.length - 1];
      if (end) wanted.push([end.x, end.y]);
    }
    // A few out in the wild.
    for (let k = 0; k < 4; k++) {
      const a = pick() * Math.PI * 2;
      const r = 40 + pick() * 120;
      wanted.push([Math.cos(a) * r, Math.sin(a) * r]);
    }

    const placeholder = this.placeholder();
    wanted.forEach(([x, z], i) => {
      const spot = this.findSpot(x, z);
      if (!spot) return;
      const rotY = pick() * Math.PI * 2;
      const pos = new THREE.Vector3(spot[0], terrain.heightAt(spot[0], spot[1]), spot[1]);
      vegetation.clearAround(pos.x, pos.z, 1.2);
      const mesh = new THREE.Group();
      mesh.position.copy(pos);
      mesh.rotation.y = rotY;
      mesh.add(placeholder.clone());
      this.group.add(mesh);
      const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, rotY, 0));
      const collider = world.createCollider(
        rapier.ColliderDesc.cuboid(...HALF)
          .setTranslation(pos.x, pos.y + HALF[1], pos.z)
          .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
      );
      const crate: Crate = { id: `crate_${i}`, pos, rotY, mesh, colliderHandle: collider.handle };
      this.crates.push(crate);
      this.byHandle.set(collider.handle, crate);
    });

    new GLTFLoader().loadAsync(MODEL_URL).then((gltf) => {
      const model = gltf.scene;
      model.scale.setScalar(SCALE);
      model.traverse((n) => {
        const m = n as THREE.Mesh;
        if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; }
      });
      for (const c of this.crates) {
        c.mesh.clear();
        c.mesh.add(model.clone());
      }
    }).catch((err) => console.warn('[crates] model did not load; keeping the plain boxes', err));
  }

  get all(): readonly Crate[] {
    return this.crates;
  }

  byCollider(handle: number): Crate | undefined {
    return this.byHandle.get(handle);
  }

  /** Days until a case is full again; 0 means it can be opened now. */
  daysLeft(id: string): number {
    const at = this.bus.state.world.crates[id];
    if (at === undefined) return 0;
    return Math.max(0, CRATE_REFILL_DAYS - (this.bus.state.day - at));
  }

  /** Open a case: adds its loot to the pack and marks it empty. Returns what was found. */
  open(id: string): Array<{ item: ItemId; count: number }> {
    if (this.daysLeft(id) > 0) return [];
    const found = this.roll();
    for (const f of found) this.bus.dispatch({ type: 'ADD_ITEM', itemId: f.item, count: f.count });
    this.bus.dispatch({ type: 'LOOT_CRATE', crateId: id });
    return found;
  }

  private roll(): Array<{ item: ItemId; count: number }> {
    const state = this.bus.state;
    // One recurve bow is plenty: skip it once the player has one.
    const table = LOOT.filter((e) => !(e.item === 'bow_recurve' && countItem(state, 'bow_recurve') > 0));
    const rolls = 2 + (this.rand() < 0.4 ? 1 : 0);
    const out: Array<{ item: ItemId; count: number }> = [];
    for (let k = 0; k < rolls; k++) {
      const pool = table.filter((e) => !out.some((o) => o.item === e.item));
      const total = pool.reduce((s, e) => s + e.weight, 0);
      let r = this.rand() * total;
      const entry = pool.find((e) => (r -= e.weight) <= 0) ?? pool[pool.length - 1];
      const count = entry.min + Math.floor(this.rand() * (entry.max - entry.min + 1));
      out.push({ item: entry.item, count });
    }
    return out;
  }

  /** Land, not too steep, not in the lake: the nearest such spot within 12 m. */
  private findSpot(x: number, z: number): [number, number] | null {
    const t = this.terrain;
    const ok = (px: number, pz: number) => {
      const lake = Math.hypot(px - t.lakeCenter.x, pz - t.lakeCenter.y);
      return t.heightAt(px, pz) > 0.8 && t.slopeAt(px, pz) < 0.35 && lake > t.lakeRadius + 3 && !this.landing.blocks(px, pz);
    };
    if (ok(x, z)) return [x, z];
    for (let r = 2; r <= 12; r += 2) {
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2;
        const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        if (ok(px, pz)) return [px, pz];
      }
    }
    return null;
  }

  /** Orange box with a dark band, until the model loads. */
  private placeholder(): THREE.Group {
    const g = new THREE.Group();
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(HALF[0] * 2, HALF[1] * 2, HALF[2] * 2),
      new THREE.MeshStandardMaterial({ color: 0xc8542a, roughness: 0.7 }),
    );
    box.position.y = HALF[1];
    box.castShadow = true;
    g.add(box);
    return g;
  }
}
