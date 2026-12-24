/**
 * The boat landing (docs/CHAPTER_ONE.md, Stage 2): a small wooden jetty and a
 * shed on the beach, a short walk along the shore from where the player
 * wakes. It is where the supply boat should come, where the radio sits
 * (Stage 3), and later the way into the resort (Phase 6).
 *
 * Hand-placed by rule, not by hand: the spot is found from the seed, so every
 * world with the same seed has the landing in the same place.
 * Placeholder box geometry merged into two meshes (wood, roof): two draw calls.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { Terrain } from './terrain';
import { ISLAND_SIZE } from './terrain';

const R = ISLAND_SIZE / 2;
const DECK_Y = 1.25;
const DECK_W = 2.4;
const SHED_W = 4.2; // across
const SHED_D = 3.4; // along
const SHED_H = 2.5;

interface Box { w: number; h: number; d: number; x: number; y: number; z: number; rx?: number; collide?: boolean }

export class Landing {
  readonly group = new THREE.Group();
  /** Out at the end of the jetty: where you wait for the boat. */
  readonly end = new THREE.Vector3();
  /** Inside the shed, on the table: the radio's spot (Stage 3). */
  readonly table = new THREE.Vector3();
  /** Middle of the whole landing, for the compass marker. */
  readonly center = new THREE.Vector3();

  constructor(terrain: Terrain, rapier: typeof RAPIER, world: RAPIER.World) {
    const site = findSite(terrain);
    const { angle, shedD, deckStart, deckEnd } = site;
    const ux = Math.cos(angle);
    const uz = Math.sin(angle);
    // Local frame: +z points out to sea along the jetty, origin at the shed centre.
    const origin = new THREE.Vector3(ux * shedD, 0, uz * shedD);
    const rotY = Math.atan2(ux, uz);
    this.group.position.copy(origin);
    this.group.rotation.y = rotY;

    // Shed floor sits on the highest ground under its footprint.
    let floor = -Infinity;
    for (const [lx, lz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]]) {
      const p = this.toWorld(lx * SHED_W / 2, lz * SHED_D / 2);
      floor = Math.max(floor, terrain.heightAt(p.x, p.z));
    }
    floor += 0.12;

    const wood: Box[] = [];
    const roof: Box[] = [];

    // ---- jetty: deck, posts, two bollards at the end ----
    const z0 = deckStart - shedD;
    const z1 = deckEnd - shedD;
    const len = z1 - z0;
    wood.push({ w: DECK_W, h: 0.18, d: len, x: 0, y: DECK_Y - 0.09, z: z0 + len / 2, collide: true });
    for (let z = z0 + 1; z <= z1; z += 3) {
      for (const sx of [-1, 1]) {
        const p = this.toWorld(sx * (DECK_W / 2 - 0.1), z);
        const bottom = Math.min(terrain.heightAt(p.x, p.z), 0) - 0.6;
        const h = DECK_Y - bottom;
        wood.push({ w: 0.22, h, d: 0.22, x: sx * (DECK_W / 2 - 0.1), y: bottom + h / 2, z });
      }
    }
    for (const sx of [-1, 1]) wood.push({ w: 0.3, h: 0.5, d: 0.3, x: sx * 0.8, y: DECK_Y + 0.25, z: z1 - 0.4, collide: true });
    // A short ramp where the deck meets the sand, so walking on is smooth.
    const RAMP = 1.8;
    const footG = terrain.heightAt(...xz(this.toWorld(0, z0 - RAMP)));
    const ramp = DECK_Y - footG > 0.15;
    const rise = DECK_Y - footG;
    const tilt = Math.atan2(rise, RAMP);
    const rampLen = Math.hypot(RAMP, rise);
    if (ramp) {
      wood.push({ w: DECK_W, h: 0.1, d: rampLen, x: 0, y: footG + rise / 2 - 0.05, z: z0 - RAMP / 2, rx: -tilt });
    }

    // ---- shed: floor, walls with a door facing the jetty, gable roof ----
    const t = 0.14;
    const wallBottom = floor - 1.2; // walls reach into the ground: no gaps on slopes
    const wallH = floor + SHED_H - wallBottom;
    const wy = wallBottom + wallH / 2;
    wood.push({ w: SHED_W, h: 0.12, d: SHED_D, x: 0, y: floor - 0.06, z: 0, collide: true });
    wood.push({ w: SHED_W, h: wallH, d: t, x: 0, y: wy, z: -SHED_D / 2, collide: true }); // back
    wood.push({ w: t, h: wallH, d: SHED_D, x: -SHED_W / 2, y: wy, z: 0, collide: true });
    wood.push({ w: t, h: wallH, d: SHED_D, x: SHED_W / 2, y: wy, z: 0, collide: true });
    const door = 1.3;
    const side = (SHED_W - door) / 2;
    for (const sx of [-1, 1]) {
      wood.push({ w: side, h: wallH, d: t, x: sx * (door / 2 + side / 2), y: wy, z: SHED_D / 2, collide: true });
    }
    const lintel = 0.5;
    wood.push({ w: door, h: lintel, d: t, x: 0, y: floor + SHED_H - lintel / 2, z: SHED_D / 2 });
    // Roof: two slabs over the long axis, tilted 25 degrees, plus gable ends.
    const pitch = 0.44;
    const half = SHED_D / 2 + 0.35;
    const slab = half / Math.cos(pitch);
    for (const sz of [-1, 1]) {
      roof.push({
        w: SHED_W + 0.5, h: 0.08, d: slab,
        x: 0, y: floor + SHED_H + Math.tan(pitch) * half / 2 + 0.05, z: sz * half / 2, rx: sz * pitch,
      });
    }
    // Table and a crate inside.
    wood.push({ w: 1.4, h: 0.08, d: 0.7, x: -SHED_W / 2 + 0.9, y: floor + 0.8, z: -SHED_D / 2 + 0.55 });
    for (const [lx, lz] of [[-0.6, -0.28], [0.6, -0.28], [-0.6, 0.28], [0.6, 0.28]]) {
      wood.push({ w: 0.07, h: 0.8, d: 0.07, x: -SHED_W / 2 + 0.9 + lx, y: floor + 0.4, z: -SHED_D / 2 + 0.55 + lz });
    }
    wood.push({ w: 0.8, h: 0.6, d: 0.6, x: SHED_W / 2 - 0.6, y: floor + 0.3, z: -SHED_D / 2 + 0.5, collide: true });

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8a7258, roughness: 0.95, flatShading: true });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x6f7472, roughness: 0.7, metalness: 0.3, flatShading: true });
    for (const [boxes, mat] of [[wood, woodMat], [roof, roofMat]] as const) {
      const mesh = new THREE.Mesh(mergeGeometries(boxes.map(boxGeo), false), mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      this.group.add(mesh);
    }
    this.group.updateMatrixWorld(true);

    // Colliders: the deck, the walls, the floor, the crate, the bollards.
    const q = { x: 0, y: Math.sin(rotY / 2), z: 0, w: Math.cos(rotY / 2) };
    for (const b of wood) {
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
    this.table.copy(this.toWorld(-SHED_W / 2 + 0.9, -SHED_D / 2 + 0.55, floor + 0.85));
    this.center.copy(this.toWorld(0, z0, DECK_Y));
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
 * for the shed, sand that meets the deck, and deep water within ~20 m.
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
      // Shed sits a few metres behind the deck start, on dry flat ground.
      const shedD = deckStart - SHED_D / 2 - 3;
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
