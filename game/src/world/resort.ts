/**
 * The resort's first building: the open-air arrival lobby (Chris, Dec 25,
 * 2026: a luxury tropical family resort). Where the rest of the resort goes
 * is not decided yet (Phase 6); for now the lobby stands on the flattest
 * ground inland from the boat landing, its open gable facing the sea, as
 * the first thing guests reached after the jetty.
 *
 * - The spot is found from the seed, like the landing, so it never moves.
 * - The model is 20 x 16 m with a 0.8 m raised floor. A stone base under the
 *   floor hides any gap where the ground falls away.
 * - The collider is the model's own triangles (floor, steps, posts), made
 *   when the file lands. Trees, rocks and grass under it are cleared at once.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { Terrain } from './terrain';
import type { Landing } from './landing';
import type { Vegetation } from './vegetation';
import { colliderSurface } from './surfaces';

const LOBBY_URL = '/assets/models/resort/arrival_lobby.glb';
/** The raised floor's footprint in the model (metres), and its height. */
const FLOOR_W = 16.7;
const FLOOR_D = 12.6;
const FLOOR_H = 0.8;
/** Half-size of the whole model, roof included: what has to be clear of trees. */
const HALF_W = 10;
const HALF_D = 8.1;

export class Resort {
  readonly group = new THREE.Group();
  /** Centre of the lobby floor, on the ground. */
  readonly lobby = new THREE.Vector3();

  constructor(terrain: Terrain, landing: Landing, vegetation: Vegetation, rapier: typeof RAPIER, world: RAPIER.World) {
    const site = findSite(terrain, landing);
    this.lobby.set(site.x, site.y, site.z);
    this.group.position.copy(this.lobby);
    this.group.rotation.y = site.yaw;
    this.group.updateMatrixWorld(true);
    vegetation.clearAround(site.x, site.z, Math.hypot(HALF_W, HALF_D) + 1);

    // Stone base: from below the lowest ground up to the floor's underside.
    const baseDepth = site.y - site.low + 1.5;
    const base = new THREE.Mesh(
      new THREE.BoxGeometry(FLOOR_W - 0.1, baseDepth, FLOOR_D - 0.1),
      new THREE.MeshStandardMaterial({ color: 0x8a8174, roughness: 0.95 }),
    );
    base.position.y = 0.02 - baseDepth / 2;
    base.receiveShadow = true;
    this.group.add(base);
    const q = new THREE.Quaternion().setFromEuler(this.group.rotation);
    const bc = new THREE.Vector3(0, base.position.y, 0).applyMatrix4(this.group.matrixWorld);
    const baseCollider = world.createCollider(
      rapier.ColliderDesc.cuboid((FLOOR_W - 0.1) / 2, baseDepth / 2, (FLOOR_D - 0.1) / 2)
        .setTranslation(bc.x, bc.y, bc.z)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
    );
    colliderSurface.set(baseCollider.handle, 'rock');

    new GLTFLoader().loadAsync(LOBBY_URL).then((gltf) => {
      const model = gltf.scene;
      model.traverse((n) => {
        const mesh = n as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      });
      this.group.add(model);
      this.group.updateMatrixWorld(true);
      model.traverse((n) => {
        const mesh = n as THREE.Mesh;
        if (mesh.isMesh) createTrimesh(mesh, rapier, world);
      });
    }).catch((err) => console.warn(`[resort] ${LOBBY_URL} did not load`, err));
  }
}

/** A fixed collider from a mesh's own triangles, in world space. */
function createTrimesh(mesh: THREE.Mesh, rapier: typeof RAPIER, world: RAPIER.World): void {
  const geo = mesh.geometry;
  const pos = geo.attributes.position;
  const verts = new Float32Array(pos.count * 3);
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).applyMatrix4(mesh.matrixWorld);
    verts[i * 3] = v.x;
    verts[i * 3 + 1] = v.y;
    verts[i * 3 + 2] = v.z;
  }
  const index = geo.index
    ? new Uint32Array(geo.index.array)
    : Uint32Array.from({ length: pos.count }, (_, i) => i);
  // The lobby floor is grey stone, so footsteps on it sound like rock.
  colliderSurface.set(world.createCollider(rapier.ColliderDesc.trimesh(verts, index)).handle, 'rock');
}

/**
 * The flattest dry spot inland from the landing that the whole building
 * fits on, facing the sea. Its floor sits just above the highest ground
 * under it.
 */
function findSite(terrain: Terrain, landing: Landing): { x: number; y: number; z: number; yaw: number; low: number } {
  const yaw = landing.group.rotation.y;
  // The landing's local +z points out to sea.
  const sx = Math.sin(yaw);
  const sz = Math.cos(yaw);
  const shed = landing.group.position;
  let best: { x: number; y: number; z: number; yaw: number; low: number } | null = null;
  let bestScore = Infinity;
  for (let d = 16; d <= 80; d += 2) {
    for (let lat = -36; lat <= 36; lat += 3) {
      const cx = shed.x - sx * d + sz * lat;
      const cz = shed.z - sz * d - sx * lat;
      if (Math.hypot(cx - terrain.lakeCenter.x, cz - terrain.lakeCenter.y) < terrain.lakeRadius + HALF_W + 6) continue;
      let lo = Infinity;
      let hi = -Infinity;
      for (let i = -4; i <= 4; i++) {
        for (let j = -4; j <= 4; j++) {
          const lx = (i / 4) * HALF_W;
          const lz = (j / 4) * HALF_D;
          // Local (lx, lz) to world, with the lobby's +Z toward the sea.
          const wx = cx + lz * sx + lx * sz;
          const wz = cz + lz * sz - lx * sx;
          const h = terrain.heightAt(wx, wz);
          lo = Math.min(lo, h);
          hi = Math.max(hi, h);
        }
      }
      if (lo < 1.3) continue; // keep it out of the surf
      const score = (hi - lo) * 4 + d * 0.02 + Math.abs(lat) * 0.02;
      if (score < bestScore) {
        bestScore = score;
        best = { x: cx, y: hi - FLOOR_H + 0.25, z: cz, yaw, low: lo };
      }
    }
  }
  if (best) return best;
  const h = terrain.heightAt(shed.x - sx * 30, shed.z - sz * 30);
  return { x: shed.x - sx * 30, y: h, z: shed.z - sz * 30, yaw, low: h };
}
