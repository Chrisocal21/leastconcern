/**
 * Real animal models with Walking and Running clips, made for the game.
 * Each file stands on y=0 with the head toward +Z (the animals' forward).
 * They load in the background; until one arrives (or if it fails) that kind
 * keeps its built puppet, and AnimalSystem swaps the model in when it lands.
 *
 * Some models are one solid piece with no bones (the chicken): those are
 * scaled to a height, and the game moves the whole body (rock, bob, peck).
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import type { AnimalKind } from './animals';

interface SkinDef {
  url: string;
  /** Nose to tail in game metres; the model is scaled to it. */
  length: number;
  /** Ground speed (m/s) at which each clip, played at normal speed, keeps the feet planted. */
  walkRef: number;
  runRef: number;
  /** Bone that bends the head down to graze. */
  neck: string;
}

export const SKIN_DEFS: Partial<Record<AnimalKind, SkinDef>> = {
  deer: { url: '/assets/models/animals/deer.glb', length: 1.7, walkRef: 1.7, runRef: 6.5, neck: 'neck_01' },
  rabbit: { url: '/assets/models/animals/rabbit.glb', length: 0.45, walkRef: 0.7, runRef: 3.2, neck: 'head' },
  wolf: { url: '/assets/models/animals/wolf.glb', length: 1.5, walkRef: 1.5, runRef: 6.0, neck: 'neck1' },
  // Same rig as the wolf. Stride refs first guesses from the wolf's, scaled to the shorter body.
  boar: { url: '/assets/models/animals/boar.glb', length: 1.3, walkRef: 1.3, runRef: 5.2, neck: 'neck1' },
};

interface SolidDef {
  url: string;
  /** Height in game metres; the model is scaled to it. Must face +Z, up +Y. */
  height: number;
}

export const SOLID_DEFS: Partial<Record<AnimalKind, SolidDef>> = {
  chicken: { url: '/assets/models/animals/chicken.glb', height: 0.42 },
};

const solids = new Map<AnimalKind, { scene: THREE.Object3D; scale: number; lift: number }>();

interface Loaded {
  scene: THREE.Object3D;
  walk: THREE.AnimationClip;
  run: THREE.AnimationClip;
  scale: number;
  lift: number;
}

const loaded = new Map<AnimalKind, Loaded>();
let version = 0;

/** Goes up each time a model finishes loading. */
export function animalModelVersion(): number {
  return version;
}

export function hasAnimalModel(kind: AnimalKind): boolean {
  return loaded.has(kind) || solids.has(kind);
}

function load(): void {
  const loader = new GLTFLoader();
  for (const [kind, def] of Object.entries(SKIN_DEFS) as Array<[AnimalKind, SkinDef]>) {
    loader.loadAsync(def.url).then((gltf) => {
      const walk = gltf.animations.find((a) => /walk/i.test(a.name));
      const run = gltf.animations.find((a) => /run/i.test(a.name));
      if (!walk || !run) throw new Error('needs Walking and Running clips');
      const box = new THREE.Box3().setFromObject(gltf.scene);
      const scale = def.length / (box.max.z - box.min.z);
      loaded.set(kind, { scene: gltf.scene, walk, run, scale, lift: -box.min.y * scale });
      version++;
    }).catch((err) => console.warn(`[animals] ${def.url} did not load; keeping the built ${kind}`, err));
  }
  for (const [kind, def] of Object.entries(SOLID_DEFS) as Array<[AnimalKind, SolidDef]>) {
    loader.loadAsync(def.url).then((gltf) => {
      const box = new THREE.Box3().setFromObject(gltf.scene);
      const scale = def.height / (box.max.y - box.min.y);
      solids.set(kind, { scene: gltf.scene, scale, lift: -box.min.y * scale });
      version++;
    }).catch((err) => console.warn(`[animals] ${def.url} did not load; keeping the built ${kind}`, err));
  }
}
load();

export interface AnimalSkin {
  /** The scaled model, child of the rig body. */
  model: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  walk: THREE.AnimationAction;
  run: THREE.AnimationAction;
  def: SkinDef;
  /** Grazing bend: the neck bone, and its pitch axis in the bone's parent space. */
  neck: THREE.Bone | null;
  neckAxis: THREE.Vector3;
  /** The neck rotation the mixer last wrote, put back before each mixer update. */
  neckBase: THREE.Quaternion;
  /** Normalised stride position, shared by both clips so they blend in step. */
  cycle: number;
}

/**
 * A fresh copy of a loaded model with its own skeleton, materials (so a hit
 * flash stays on one animal) and mixer. Geometry and textures are shared:
 * dispose with disposeSkin, never disposeObject3D.
 */
export function buildSkin(kind: AnimalKind, mats: THREE.MeshStandardMaterial[]): AnimalSkin | null {
  const src = loaded.get(kind);
  const def = SKIN_DEFS[kind];
  if (!src || !def) return null;
  const model = cloneSkinned(src.scene);
  model.scale.setScalar(src.scale);
  model.position.y = src.lift;
  let neck: THREE.Bone | null = null;
  model.traverse((n) => {
    const mesh = n as THREE.SkinnedMesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      const m = (mesh.material as THREE.MeshStandardMaterial).clone();
      mesh.material = m;
      mats.push(m);
    }
    if ((n as THREE.Bone).isBone && n.name === def.neck) neck = n as THREE.Bone;
  });
  // Pitch is about the model's X axis (head toward +Z, up +Y); express it in
  // the neck's parent frame once, from the rest pose.
  const neckAxis = new THREE.Vector3(1, 0, 0);
  const found = neck as THREE.Bone | null;
  if (found?.parent) {
    model.updateMatrixWorld(true);
    const parentRot = new THREE.Quaternion();
    found.parent.getWorldQuaternion(parentRot);
    const modelRot = new THREE.Quaternion();
    model.getWorldQuaternion(modelRot);
    neckAxis.applyQuaternion(modelRot).applyQuaternion(parentRot.invert()).normalize();
  }
  const mixer = new THREE.AnimationMixer(model);
  const walk = mixer.clipAction(src.walk);
  const run = mixer.clipAction(src.run);
  for (const a of [walk, run]) {
    a.play();
    a.paused = true; // time is set by hand each frame
    a.setEffectiveWeight(0);
  }
  return {
    model, mixer, walk, run, def,
    neck: found, neckAxis, neckBase: found ? found.quaternion.clone() : new THREE.Quaternion(),
    cycle: Math.random(),
  };
}

const bend = new THREE.Quaternion();

/**
 * Pose the legs from ground speed: walk and run clips blend by speed and
 * play at the rate that keeps the feet planted. Standing still shows the
 * rest pose. `headDown` bends the neck (radians, positive = nose down).
 */
export function poseSkin(skin: AnimalSkin, dt: number, speed: number, walkSpeed: number, runSpeed: number, headDown: number): void {
  const { def, walk, run } = skin;
  const lo = walkSpeed * 1.25;
  const hi = runSpeed * 0.7;
  const x = Math.min(1, Math.max(0, (speed - lo) / (hi - lo)));
  const w = x * x * (3 - 2 * x);
  const amt = Math.min(1, speed / (walkSpeed * 0.5));
  const walkRate = speed / (def.walkRef * walk.getClip().duration);
  const runRate = speed / (def.runRef * run.getClip().duration);
  skin.cycle = (skin.cycle + ((1 - w) * walkRate + w * runRate) * dt) % 1;
  walk.time = skin.cycle * walk.getClip().duration;
  run.time = skin.cycle * run.getClip().duration;
  walk.setEffectiveWeight(amt * (1 - w));
  run.setEffectiveWeight(amt * w);
  if (skin.neck) skin.neck.quaternion.copy(skin.neckBase);
  skin.mixer.update(0);
  if (skin.neck) {
    skin.neckBase.copy(skin.neck.quaternion);
    if (Math.abs(headDown) > 0.001) skin.neck.quaternion.premultiply(bend.setFromAxisAngle(skin.neckAxis, headDown));
  }
}

/**
 * A copy of a one-piece model with its own materials (for the hit flash);
 * geometry and textures are shared, so free it with disposeSolid.
 */
export function buildSolid(kind: AnimalKind, mats: THREE.MeshStandardMaterial[]): THREE.Object3D | null {
  const src = solids.get(kind);
  if (!src) return null;
  const model = src.scene.clone(true);
  model.scale.setScalar(src.scale);
  model.position.y = src.lift;
  model.traverse((n) => {
    const mesh = n as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    const m = (mesh.material as THREE.MeshStandardMaterial).clone();
    mesh.material = m;
    mats.push(m);
  });
  return model;
}

/** Free a one-piece copy's own materials. Shared geometry stays. */
export function disposeSolid(model: THREE.Object3D): void {
  model.traverse((n) => {
    const mesh = n as THREE.Mesh;
    if (mesh.isMesh) (mesh.material as THREE.Material).dispose();
  });
  model.removeFromParent();
}

/** Free what this copy owns: its materials and mixer. Shared geometry stays. */
export function disposeSkin(skin: AnimalSkin): void {
  skin.mixer.stopAllAction();
  skin.mixer.uncacheRoot(skin.model);
  skin.model.traverse((n) => {
    const mesh = n as THREE.SkinnedMesh;
    if (mesh.isMesh) (mesh.material as THREE.Material).dispose();
    if (mesh.isSkinnedMesh) mesh.skeleton.dispose();
  });
  skin.model.removeFromParent();
}
