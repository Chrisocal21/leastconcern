/**
 * Hand-made models for raw materials and the crafting cloth (made with
 * Meshy, supplied by Chris; a few built by script, see ITEM_PROPS; see CREDITS.md). Each file is loaded once at
 * start; every copy shares its geometry and material, which are marked
 * `shared` so disposeObject3D leaves them alone.
 *
 * Until a file loads (or if it fails) the built shapes in itemMeshes stand in.
 *
 * Some models are a bundle (three logs, a handful of sticks), so one copy
 * stands for several items: a pile of six logs shows two bundles, not six.
 *
 * Stew is two models: the stew from Meshy sits inside the coconut bowl.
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
  /** Bulky things sit side by side this far apart (spiral step, m) instead of in a small heap. */
  spread?: number;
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
  meat_raw: { file: 'lc-meat-raw.glb', perModel: 1, max: 4 },
  meat_cooked: { file: 'lc-meat-cooked.glb', perModel: 1, max: 4 },
  jerky: { file: 'lc-jerky.glb', perModel: 1, max: 6 },
  cloth_bandage: { file: 'lc-cloth-bandage.glb', perModel: 1, max: 4, spread: 0.07 },
  medkit: { file: 'lc-medkit.glb', perModel: 1, max: 2, spread: 0.2 },
  battery: { file: 'lc-batteries.glb', perModel: 2, max: 4, spread: 0.05 },
  container_empty: { file: 'lc-waterskin.glb', perModel: 1, max: 2, spread: 0.15 },
  container_water: { file: 'lc-waterskin.glb', perModel: 1, max: 2, spread: 0.15 },
  container_boiled: { file: 'lc-waterskin.glb', perModel: 1, max: 2, spread: 0.15 },
  stew: { file: 'lc-coconut-bowl.glb', perModel: 1, max: 2, spread: 0.21 },
  carrot: { file: 'lc-carrot.glb', perModel: 1, max: 5, spread: 0.06 },
  potato: { file: 'lc-potato.glb', perModel: 1, max: 5, spread: 0.08 },
  potato_baked: { file: 'lc-potato.glb', perModel: 1, max: 4, spread: 0.08 },
  // Stand-ins built in code by ChatGPT until Meshy tokens are back (procedural/ in assets-library).
  circuit_board: { file: 'lc-circuit-board.glb', perModel: 1, max: 3, spread: 0.12 },
  copper_wire: { file: 'lc-copper-wire.glb', perModel: 1, max: 4, spread: 0.09 },
  scrap_metal: { file: 'lc-scrap-metal.glb', perModel: 1, max: 4, spread: 0.11 },
  berry_seeds: { file: 'lc-berry-seeds.glb', perModel: 1, max: 5, spread: 0.035 },
};

/** Extra files a model is built from (stew = bowl + stew). */
const EXTRA_FILES = ['lc-stew.glb'];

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

for (const file of new Set([...Object.values(ITEM_PROPS).map((d) => d!.file), ...EXTRA_FILES])) load(file);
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
  if (itemId === 'stew') return buildStew();
  const def = ITEM_PROPS[itemId];
  return def ? copyOf(def.file) : null;
}

/** The stew model shrunk to sit inside the coconut bowl (bowl 18 cm across, 9 cm deep). */
function buildStew(): THREE.Group | null {
  const bowl = copyOf('lc-coconut-bowl.glb');
  const stew = loaded.get('lc-stew.glb');
  if (!bowl || !stew) return null;
  const s = stew.clone(true);
  const box = new THREE.Box3().setFromObject(s);
  const k = 0.135 / (box.max.x - box.min.x);
  s.scale.setScalar(k);
  s.position.set(-((box.min.x + box.max.x) / 2) * k, 0.058 - box.min.y * k, -((box.min.z + box.max.z) / 2) * k);
  bowl.add(s);
  return bowl;
}

function isLoaded(itemId: ItemId): boolean {
  const def = ITEM_PROPS[itemId];
  if (!def || !loaded.has(def.file)) return false;
  return itemId !== 'stew' || loaded.has('lc-stew.glb');
}

/** How many copies of the model a pile of `count` items shows (null: not a model item). */
export function propPileSize(itemId: ItemId, count: number): number | null {
  const def = ITEM_PROPS[itemId];
  if (!def || !isLoaded(itemId)) return null;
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
    case 'meat_raw':
    case 'meat_cooked':
    case 'jerky':
      return { x: ((i * 37) % 5 - 2) * 0.01, y: i * (itemId === 'jerky' ? 0.008 : 0.034), z: ((i * 53) % 5 - 2) * 0.01, rotY: i * 1.3 };
    default: {
      const r = (ITEM_PROPS[itemId]?.spread ?? 0.035) * Math.sqrt(i);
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
