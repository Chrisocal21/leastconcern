/**
 * First-person held-item view: the equipped weapon/tool rendered as a child
 * of the camera (lower right), with walk bob and a swing animation on every
 * hit/shot. Reuses the Σακίδιο item builders so the thing in your hand is
 * the same object you see on the cloth. (Phase 7's full version adds arms
 * and per-weapon poses; this is the playable v1.)
 */
import * as THREE from 'three';
import { buildItemUnit } from '../ui/itemMeshes';
import { buildTool, toolModelVersion } from '../ui/toolKit';
import { disposeObject3D } from '../core/three-utils';
import type { ItemId } from '../survival/items';

const REST_POS = new THREE.Vector3(0.38, -0.34, -0.62);
const SWING_SECONDS = 0.28;

interface HeldPose {
  rot: [number, number, number];
  pos: [number, number, number];
  scale: number;
}

/**
 * How each item sits in the hand. Upright models have the grip at the
 * origin and the head up; the default turns a blade forward-left so its
 * profile reads, leaning a little forward.
 */
const DEFAULT_POSE: HeldPose = { rot: [-0.3, -0.55, 0.3], pos: [0, -0.16, 0], scale: 1.25 };
const HELD_POSES: Partial<Record<ItemId, HeldPose>> = {
  knife_stone: { rot: [-0.45, -0.9, 0.2], pos: [0, -0.15, 0], scale: 1.5 },
  torch: { rot: [-0.15, 0, 0.22], pos: [0, -0.2, 0], scale: 1.25 },
  bow_wood: { rot: [0.05, 0.3, 0.3], pos: [-0.04, 0.1, 0], scale: 1 },
  bow_recurve: { rot: [0.05, 0.3, 0.3], pos: [-0.04, 0.1, 0], scale: 1 },
  pickaxe_stone: { rot: [-0.3, -0.4, 0.3], pos: [0, -0.18, 0], scale: 1.1 },
  sickle_stone: { rot: [-0.3, -0.5, 0.25], pos: [0, -0.16, 0], scale: 1.2 },
  spear_wood: { rot: [-0.2, -0.3, 0.2], pos: [0, -0.2, 0], scale: 0.95 },
  club_wood: { rot: [-0.3, -0.4, 0.3], pos: [0, -0.18, 0], scale: 1.1 },
  axe_iron: { rot: [-0.3, -0.4, 0.3], pos: [0, -0.18, 0], scale: 1.1 },
  pickaxe_iron: { rot: [-0.3, -0.4, 0.3], pos: [0, -0.18, 0], scale: 1.1 },
  knife_iron: { rot: [-0.45, -0.9, 0.2], pos: [0, -0.15, 0], scale: 1.5 },
  machete: { rot: [-0.35, -0.7, 0.25], pos: [0, -0.17, 0], scale: 1.15 },
  fishing_rod: { rot: [-0.55, -0.2, 0.15], pos: [0, -0.22, 0], scale: 0.9 },
  paddle: { rot: [-0.25, -0.3, 0.35], pos: [0, -0.24, 0], scale: 0.9 },
};

/**
 * A procedural item (laid along +X, head at +X) stood upright with its grip
 * at the origin, so it uses the same poses as the real models.
 */
function uprightUnit(itemId: ItemId): THREE.Group {
  const unit = buildItemUnit(itemId);
  unit.rotation.z = Math.PI / 2;
  const box = new THREE.Box3().setFromObject(unit);
  unit.position.set(-(box.min.x + box.max.x) / 2, -box.min.y - 0.06, -(box.min.z + box.max.z) / 2);
  const g = new THREE.Group();
  g.add(unit);
  return g;
}

/**
 * The torch's point light sits a few cm from the held torch, which blows its
 * lit materials out to white. Swap the held copy to unlit colors instead.
 */
function unlitHandle(root: THREE.Object3D): void {
  root.traverse((n) => {
    const mesh = n as THREE.Mesh;
    if (!mesh.isMesh) return;
    const old = mesh.material as THREE.MeshStandardMaterial;
    const color = old.color.clone();
    if (mesh.name !== 'flame') color.multiplyScalar(0.75);
    mesh.material = new THREE.MeshBasicMaterial({
      color, map: old.map, transparent: old.transparent, opacity: old.opacity, depthWrite: old.depthWrite,
    });
    old.dispose();
  });
}

export class Viewmodel {
  private holder = new THREE.Group();
  private root = new THREE.Group();
  private current: ItemId | null = null;
  private swingT = 1; // >= 1 means idle
  private bobPhase = 0;
  /** Bow pull, 0..1: the bow comes back toward the eye and steadies. */
  draw = 0;
  private modelVersion = toolModelVersion();

  constructor(camera: THREE.Camera) {
    this.root.position.copy(REST_POS);
    this.root.add(this.holder);
    camera.add(this.root);
  }

  setVisible(visible: boolean): void {
    this.root.visible = visible;
  }

  setItem(itemId: ItemId | null): void {
    if (itemId === this.current) return;
    this.current = itemId;
    // Free the previously held item before swapping (fires only on real
    // weapon changes since we early-return above when unchanged).
    for (const child of this.holder.children) disposeObject3D(child);
    this.holder.clear();
    if (!itemId) return;
    const mesh = buildTool(itemId) ?? uprightUnit(itemId);
    const pose = HELD_POSES[itemId] ?? DEFAULT_POSE;
    mesh.rotation.set(...pose.rot);
    mesh.position.set(...pose.pos);
    mesh.scale.setScalar(pose.scale);
    mesh.traverse((n) => {
      n.frustumCulled = false;
      if ((n as THREE.Mesh).isMesh) n.castShadow = false;
    });
    if (itemId === 'torch') unlitHandle(mesh);
    this.holder.add(mesh);
  }

  swing(): void {
    this.swingT = 0;
  }

  update(dt: number, moving: boolean): void {
    if (this.modelVersion !== toolModelVersion()) {
      // A model file finished loading: rebuild what is in the hand so it shows.
      this.modelVersion = toolModelVersion();
      const held = this.current;
      this.current = null;
      this.setItem(held);
    }
    if (this.swingT < 1) {
      this.swingT = Math.min(1, this.swingT + dt / SWING_SECONDS);
      const k = Math.sin(this.swingT * Math.PI);
      this.holder.rotation.x = -k * 1.25;
      this.holder.position.z = -k * 0.28;
      this.holder.position.y = -k * 0.08;
    } else {
      // ease back to rest, or toward the pulled pose while drawing the bow
      this.holder.rotation.x *= 0.75;
      this.holder.position.x *= 0.75;
      this.holder.position.y += (this.draw * 0.03 - this.holder.position.y) * 0.25;
      this.holder.position.z += (this.draw * 0.14 - this.holder.position.z) * 0.25;
    }
    const steady = 1 - 0.7 * this.draw; // a pulled bow is held still
    this.bobPhase += dt * (moving ? 9 : 2.2);
    this.root.position.y = REST_POS.y + Math.sin(this.bobPhase) * (moving ? 0.016 : 0.005) * steady;
    this.root.position.x = REST_POS.x + Math.cos(this.bobPhase * 0.5) * (moving ? 0.008 : 0.002) * steady;
  }
}
