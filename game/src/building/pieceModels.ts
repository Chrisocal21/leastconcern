/**
 * Hand-made models for placed pieces and the campfire (made with Meshy,
 * supplied by Chris; see CREDITS.md). Each file is loaded once at start;
 * every copy shares its geometry and material, which are marked `shared`
 * so demolishing a piece never frees them.
 *
 * Until a file loads (or if it fails) the built box shapes in pieces.ts
 * stand in. A save builds its pieces before the files arrive, so listeners
 * hear when each model lands and swap the pieces already standing.
 *
 * Every model's origin is the middle of its base and its front faces +Z,
 * the same as the built shapes.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const BASE = '/assets/models/pieces/';

export type PieceModelKey =
  | 'chest' | 'bed' | 'garden_plot' | 'workbench' | 'drying_rack'
  | 'electronics_bench' | 'radio' | 'campfire' | 'tent' | 'carrot_plant' | 'potato_plant'
  | 'fish_trap'
  // The cooking fire's iron rig: three parts set over a campfire (pieces.ts).
  | 'cook_tripod' | 'cook_pot' | 'cook_grate';

interface ModelDef {
  file: string;
  /** Size against the real-size file; most are 1. */
  scale: number;
}

const DEFS: Record<PieceModelKey, ModelDef> = {
  chest: { file: 'lc-chest.glb', scale: 1.15 },
  bed: { file: 'lc-bedroll.glb', scale: 1 },
  garden_plot: { file: 'lc-garden-plot.glb', scale: 1 },
  workbench: { file: 'lc-workbench.glb', scale: 1 },
  drying_rack: { file: 'lc-drying-rack.glb', scale: 0.85 },
  electronics_bench: { file: 'lc-electronics-bench.glb', scale: 1 },
  radio: { file: 'lc-radio.glb', scale: 1 },
  campfire: { file: 'lc-campfire.glb', scale: 1.25 },
  tent: { file: 'lc-tent.glb', scale: 1 },
  cook_tripod: { file: 'lc-cook-tripod.glb', scale: 1 },
  cook_pot: { file: 'lc-cook-pot.glb', scale: 1 },
  cook_grate: { file: 'lc-cook-grate.glb', scale: 1 },
  carrot_plant: { file: 'lc-carrot-plant.glb', scale: 1 },
  potato_plant: { file: 'lc-potato-plant.glb', scale: 1 },
  // Built by script (assets-library/leastconcern/procedural), a stand-in until Meshy.
  fish_trap: { file: 'lc-fish-trap.glb', scale: 1 },
};

/** Garden crops drawn with a plant model instead of built leaves. */
export const CROP_MODEL_KEYS: Partial<Record<string, PieceModelKey>> = {
  carrot: 'carrot_plant',
  potato: 'potato_plant',
};

/** The cooking fire's rig parts. */
export const COOK_RIG_KEYS: PieceModelKey[] = ['cook_tripod', 'cook_pot', 'cook_grate'];

/** Top of the soil in the garden plot model, where crops stand. */
export const PLOT_SOIL_Y = 0.3;

const loaded = new Map<PieceModelKey, THREE.Object3D>();
const listeners = new Set<(key: PieceModelKey) => void>();

function markShared(root: THREE.Object3D): void {
  root.traverse((n) => {
    const mesh = n as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.userData.shared = true;
    (mesh.material as THREE.Material).userData.shared = true;
  });
}

for (const key of Object.keys(DEFS) as PieceModelKey[]) {
  new GLTFLoader().loadAsync(BASE + DEFS[key].file).then((gltf) => {
    markShared(gltf.scene);
    loaded.set(key, gltf.scene);
    for (const cb of listeners) cb(key);
  }).catch((err) => console.warn(`[pieces] ${DEFS[key].file} did not load; using the built shape`, err));
}

export function isPieceModelKey(type: string): type is PieceModelKey {
  return type in DEFS;
}

export function hasPieceModel(key: PieceModelKey): boolean {
  return loaded.has(key);
}

/** Called once for each model as it finishes loading. Returns an unsubscribe. */
export function onPieceModel(cb: (key: PieceModelKey) => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

/** A copy that shares geometry and material with the loaded model, or null before it loads. */
export function pieceModel(key: PieceModelKey): THREE.Group | null {
  const src = loaded.get(key);
  if (!src) return null;
  const copy = src.clone(true);
  copy.scale.multiplyScalar(DEFS[key].scale);
  copy.traverse((n) => {
    const mesh = n as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
  });
  const g = new THREE.Group();
  g.add(copy);
  return g;
}
