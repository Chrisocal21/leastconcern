/**
 * Hand-made models for raw materials and the crafting cloth (made with
 * Meshy, supplied by Chris; see CREDITS.md). Each file is loaded once at
 * start; every copy shares its geometry and material, which are marked
 * `shared` so disposeObject3D leaves them alone.
 *
 * Until a file loads (or if it fails) the built shapes in itemMeshes stand in.
 *
 * Some models are a bundle (three logs, a handful of sticks), so one copy
 * stands for several items: a pile of six logs shows two bundles, not six.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { ItemId } from '../survival/items';

const BASE = '/assets/models/props/';

interface PropDef {
  file: string;
  /** How many items one copy of the model stands for. */
  perModel: number;
  /** Most copies shown in one pile. */
  max: number;
}

const ITEM_PROPS: Partial<Record<ItemId, PropDef>> = {
  log: { file: 'lc-logs.glb', perModel: 3, max: 3 },
  stick: { file: 'lc-sticks.glb', perModel: 5, max: 3 },
  bone: { file: 'lc-bones.glb', perModel: 3, max: 3 },
  cloth: { file: 'lc-cloth.glb', perModel: 3, max: 3 },
  leather: { file: 'lc-leather.glb', perModel: 3, max: 3 },
  fiber: { file: 'lc-fiber.glb', perModel: 1, max: 4 },
  rope: { file: 'lc-rope.glb', perModel: 1, max: 5 },
  sharp_stone: { file: 'lc-sharp-stone.glb', perModel: 1, max: 6 },
};

const loaded = new Map<string, THREE.Object3D>();

function markShared(root: THREE.Object3D): void {
  root.traverse((n) => {
    const mesh = n as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.userData.shared = true;
    (mesh.material as THREE.Material).userData.shared = true;
  });
}

function load(file: string): void {
  new GLTFLoader().loadAsync(BASE + file).then((gltf) => {
    markShared(gltf.scene);
    loaded.set(file, gltf.scene);
  }).catch((err) => console.warn(`[props] ${file} did not load; using the built shape`, err));
}

for (const def of Object.values(ITEM_PROPS)) load(def!.file);
load('lc-crafting-blanket.glb');
load('lc-crafting-cogwheel.glb');

/** A copy that shares geometry and material with the loaded model. */
function copyOf(file: string): THREE.Group | null {
  const src = loaded.get(file);
  if (!src) return null;
  const g = new THREE.Group();
  g.add(src.clone(true));
  return g;
}

/** The model for one unit of an item, resting on y=0, or null (use the built shape). */
export function buildItemProp(itemId: ItemId): THREE.Group | null {
  const def = ITEM_PROPS[itemId];
  return def ? copyOf(def.file) : null;
}

/** How many copies of the model a pile of `count` items shows (null: not a model item). */
export function propPileSize(itemId: ItemId, count: number): number | null {
  const def = ITEM_PROPS[itemId];
  if (!def || !loaded.has(def.file)) return null;
  return Math.min(def.max, Math.ceil(count / def.perModel));
}

/**
 * Where the i-th copy in a pile sits. Logs cross like a woodpile, sticks
 * and fiber lie in a loose crossing heap, flat things stack with a twist,
 * small stones scatter.
 */
export function propPlacement(itemId: ItemId, i: number): { x: number; y: number; z: number; rotY: number } {
  switch (itemId) {
    case 'log':
      return { x: 0, y: i * 0.074, z: 0, rotY: i % 2 ? Math.PI / 2 : 0 };
    case 'stick':
    case 'fiber':
      return { x: (i % 2) * 0.02, y: i * (itemId === 'stick' ? 0.03 : 0.04), z: i * 0.015, rotY: [0, 0.7, -0.5, 1.2][i % 4] };
    case 'bone':
    case 'cloth':
    case 'leather':
    case 'rope':
      return { x: ((i * 37) % 5 - 2) * 0.006, y: i * (itemId === 'bone' ? 0.024 : 0.012), z: ((i * 53) % 5 - 2) * 0.006, rotY: i * 1.1 };
    default: {
      const r = 0.035 * Math.sqrt(i);
      const a = i * 2.4;
      return { x: Math.cos(a) * r, y: 0, z: Math.sin(a) * r, rotY: i * 1.7 };
    }
  }
}

/**
 * The crafting cloth stretched to w by d metres, its underside on y=0, or
 * null while the file loads. The model is a square tarp; stretching keeps
 * the cloth's long-standing layout.
 */
export function buildBlanket(w: number, d: number): THREE.Group | null {
  const g = copyOf('lc-crafting-blanket.glb');
  if (!g) return null;
  const box = new THREE.Box3().setFromObject(g);
  const size = box.getSize(new THREE.Vector3());
  const inner = g.children[0];
  inner.scale.set(w / size.x, 1, d / size.z);
  inner.position.set(
    -((box.min.x + box.max.x) / 2) * (w / size.x),
    -box.min.y,
    -((box.min.z + box.max.z) / 2) * (d / size.z),
  );
  g.traverse((n) => { if ((n as THREE.Mesh).isMesh) n.receiveShadow = true; });
  return g;
}

/** The craft cog lying flat, centred on its own Y axis so it spins true, or null while it loads. */
export function buildCog(): THREE.Group | null {
  const g = copyOf('lc-crafting-cogwheel.glb');
  if (!g) return null;
  const box = new THREE.Box3().setFromObject(g);
  g.children[0].position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  return g;
}
