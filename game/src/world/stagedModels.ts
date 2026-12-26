/**
 * Staged models: real files that are ready for the game but NOT shown yet.
 * Nothing imports this file, so none of these load or cost anything until
 * Chris says where each one goes. Made with Meshy, supplied by Chris
 * (see CREDITS.md); textures shrunk to 1024 px for the game.
 *
 * Why each waits:
 * - The cabins, cabana and dock are resort and harbour buildings. The resort
 *   is Phase 6, and where its buildings stand is not decided yet.
 * - The fisherman is a person. Characters you meet and talk to are on the
 *   "far later" list, and his story is not written or approved.
 *
 * To use one: import loadStagedModel, then place the returned copy. Every
 * model's origin is the middle of its base, at real size (metres).
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const BASE = '/assets/models/staged/';

export type StagedModelKey =
  | 'dock_platform' | 'covered_cabana' | 'dockside_cabin_a' | 'dockside_cabin_b' | 'fisherman';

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
  dock_platform: {
    file: 'lc-dock-platform.glb', size: [5, 2.1, 5], triangles: 2434,
    note: 'A 5 m square wooden dock section on cross-braced posts. Sections could join into a longer dock.',
  },
  covered_cabana: {
    file: 'lc-covered-cabana.glb', size: [5, 3.8, 4.5], triangles: 3321,
    note: 'An open cabana on four posts with a thatched roof. Resort beach.',
  },
  dockside_cabin_a: {
    file: 'lc-dockside-cabin-a.glb', size: [4.7, 3.9, 5], triangles: 5632,
    note: 'A small grey board cabin with a door and one window. Closed shape: no inside yet.',
  },
  dockside_cabin_b: {
    file: 'lc-dockside-cabin-b.glb', size: [4, 3.6, 5], triangles: 4290,
    note: 'A green cabin with an open doorway and a loft window.',
  },
  fisherman: {
    file: 'lc-fisherman.glb', size: [1.7, 1.78, 0.41], triangles: 12358,
    clips: ['Idle', 'Walking', 'Running', 'Talk_with_Hands_Open', 'Listening_Gesture'],
    note: 'A bearded man in a beanie and rain jacket, rigged. The four source files were merged into one with all five moves.',
  },
};

const cache = new Map<StagedModelKey, Promise<{ scene: THREE.Object3D; clips: THREE.AnimationClip[] }>>();

/**
 * Load a staged model (once) and get a copy to place. Static buildings share
 * geometry and material between copies. For the rigged fisherman, use
 * SkeletonUtils.clone on the scene instead if more than one is ever placed.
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
