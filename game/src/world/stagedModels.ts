/**
 * Staged models: real files that are ready for the game but NOT shown yet.
 * Nothing imports this file, so none of these load or cost anything until
 * Chris says where each one goes. Made with Meshy, supplied by Chris
 * (see CREDITS.md); textures shrunk to 1024 px for the game.
 *
 * Why each waits: the cabana and the green cabin are resort buildings. The
 * resort is Phase 6, and where its buildings stand is not decided yet.
 * (The dock, the grey cabin and the fisherman went into the game at the boat
 * landing on Dec 26: see landing.ts.)
 *
 * To use one: import loadStagedModel, then place the returned copy. Every
 * model's origin is the middle of its base, at real size (metres).
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const BASE = '/assets/models/staged/';

export type StagedModelKey =
  | 'covered_cabana' | 'dockside_cabin_b';

export interface StagedModelDef {
  file: string;
  /** Width x height x depth in metres. */
  size: [number, number, number];
  triangles: number;
  /** Animation clip names, for a model that moves. */
  clips?: string[];
  note: string;
}

export const STAGED_MODELS: Record<StagedModelKey, StagedModelDef> = {
  covered_cabana: {
    file: 'lc-covered-cabana.glb', size: [5, 3.8, 4.5], triangles: 3321,
    note: 'An open cabana on four posts with a thatched roof. Resort beach.',
  },
  dockside_cabin_b: {
    file: 'lc-dockside-cabin-b.glb', size: [4, 3.6, 5], triangles: 4290,
    note: 'A green cabin with an open doorway and a loft window.',
  },
};

const cache = new Map<StagedModelKey, Promise<{ scene: THREE.Object3D; clips: THREE.AnimationClip[] }>>();

/**
 * Load a staged model (once) and get a copy to place. Copies share geometry
 * and material.
 */
export async function loadStagedModel(key: StagedModelKey): Promise<{ object: THREE.Object3D; clips: THREE.AnimationClip[] }> {
  let p = cache.get(key);
  if (!p) {
    p = new GLTFLoader().loadAsync(BASE + STAGED_MODELS[key].file).then((gltf) => ({ scene: gltf.scene, clips: gltf.animations }));
    cache.set(key, p);
  }
  const { scene, clips } = await p;
  return { object: STAGED_MODELS[key].clips ? scene : scene.clone(true), clips };
}
