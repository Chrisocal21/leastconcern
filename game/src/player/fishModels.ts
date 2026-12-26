/**
 * Real fish models (made with Meshy, supplied by Chris; see CREDITS.md) for
 * the kinds that have one. A caught fish is held up with one of these; every
 * other kind keeps its built shape in fishing.ts until its model exists.
 *
 * Files load on the first cast, not at start, so they cost nothing until you
 * fish. Each is centred and sized to its kind's body length, head toward +X,
 * the same pose as the built shapes. Copies share geometry and material.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const BASE = '/assets/models/fish/';

/** Species id -> file. Add a line here when a new fish model arrives. */
export const FISH_MODEL_FILES: Record<string, string> = {
  bluegill: 'lc-bluegill.glb',
  flounder: 'lc-flounder.glb',
  northern_pike: 'lc-northern-pike.glb',
};

const loaded = new Map<string, THREE.Object3D>();
let started = false;

/** Start loading every fish file (once). */
export function loadFishModels(): void {
  if (started) return;
  started = true;
  for (const [id, file] of Object.entries(FISH_MODEL_FILES)) {
    new GLTFLoader().loadAsync(BASE + file).then((gltf) => {
      const root = gltf.scene;
      const box = new THREE.Box3().setFromObject(root);
      const center = box.getCenter(new THREE.Vector3());
      const length = Math.max(0.01, box.max.x - box.min.x);
      root.position.sub(center);
      const unit = new THREE.Group();
      unit.add(root);
      // Stored at 1 m long; fishModel() scales it to the kind's length.
      unit.scale.setScalar(1 / length);
      const holder = new THREE.Group();
      holder.add(unit);
      loaded.set(id, holder);
    }).catch((err) => console.warn(`[fish] ${file} did not load; using the built shape`, err));
  }
}

/** A copy of this kind's real model, `len` metres long and centred, or null if it has none (yet). */
export function fishModel(id: string, len: number): THREE.Group | null {
  const src = loaded.get(id);
  if (!src) return null;
  const copy = src.clone(true);
  copy.scale.setScalar(len);
  const wrap = new THREE.Group();
  wrap.add(copy);
  return wrap;
}
