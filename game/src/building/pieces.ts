/**
 * Structural building pieces (PLAN Phase 3): definitions, resource costs,
 * low-poly wooden meshes, and collider layouts. Grid unit is 3×3m
 * (foundation footprint), walls are 3m wide × 2.6m tall.
 */
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { ItemId } from '../survival/items';
import { isPieceModelKey, pieceModel } from './pieceModels';

export type BuildType =
  | 'foundation' | 'wall' | 'wall_door' | 'wall_window' | 'roof' | 'floor' | 'stairs'
  | 'chest' | 'bed';

/** Workspaces and other placeables that come from kits (not the build menu). */
export type StationType =
  | 'garden_plot' | 'workbench' | 'drying_rack' | 'forge' | 'fish_trap'
  | 'barricade' | 'electronics_bench' | 'radio' | 'tent';

/** Every placed piece that is built from boxes (all but the campfire and cooking fire). */
export type PieceType = BuildType | StationType;

export const GRID = 3; // foundation edge length
export const FOUNDATION_TOP = 0.3;
export const WALL_HEIGHT = 2.6;
/** Walking surface of a roof slab above the piece's base (collider top). */
export const ROOF_TOP = 0.14;
/** Floor deck walking surface above its base — kept equal to ROOF_TOP so
 *  floors and roofs form one continuous storey surface. */
export const FLOOR_TOP = ROOF_TOP;
/**
 * Stairs top out flush with the WALL top — nothing pokes above the wall
 * line. The remaining ROOF_TOP (0.14) onto the neighbouring roof slab is
 * absorbed by the controller's autostep.
 */
export const STAIR_RISE = WALL_HEIGHT;
const STAIR_STEPS = 7; // 0.39m per step — under the controller's 0.45 autostep

export interface BuildDef {
  type: BuildType;
  cost: Array<{ itemId: ItemId; count: number }>;
}

export const BUILD_DEFS: BuildDef[] = [
  { type: 'foundation', cost: [{ itemId: 'log', count: 4 }] },
  { type: 'wall', cost: [{ itemId: 'log', count: 3 }] },
  { type: 'wall_door', cost: [{ itemId: 'log', count: 3 }] },
  { type: 'wall_window', cost: [{ itemId: 'log', count: 3 }] },
  { type: 'roof', cost: [{ itemId: 'log', count: 3 }, { itemId: 'stick', count: 2 }] },
  { type: 'floor', cost: [{ itemId: 'log', count: 3 }, { itemId: 'stick', count: 2 }] },
  { type: 'stairs', cost: [{ itemId: 'log', count: 3 }, { itemId: 'stick', count: 2 }] },
  { type: 'chest', cost: [{ itemId: 'log', count: 2 }, { itemId: 'rope', count: 1 }] },
  { type: 'bed', cost: [{ itemId: 'log', count: 2 }, { itemId: 'fiber', count: 4 }] },
];

export function buildDefFor(type: BuildType): BuildDef {
  return BUILD_DEFS.find((d) => d.type === type)!;
}

/** Raid HP per structure type (destroyed when damage reaches it). */
export const STRUCTURE_HP: Record<string, number> = {
  foundation: 200,
  wall: 120,
  wall_door: 110,
  wall_window: 110,
  roof: 100,
  floor: 120,
  stairs: 100,
  chest: 60,
  bed: 60,
  campfire: 50,
  garden_plot: 80,
  workbench: 120,
  drying_rack: 60,
  forge: 220,
  fish_trap: 50,
  barricade: 260,
  electronics_bench: 120,
  radio: 80,
  tent: 60,
  cookfire: 80,
};

/** Hollow Ones that strike a spiked barricade take this much damage back. */
export const BARRICADE_SPIKE_DAMAGE = 14;

/** Axis-aligned local collider boxes; rotated by the piece's rotY at spawn. */
export interface ColliderBox {
  half: [number, number, number];
  offset: [number, number, number];
}

export const PIECE_COLLIDERS: Record<PieceType, ColliderBox[]> = {
  foundation: [{ half: [1.5, 0.15, 1.5], offset: [0, 0.15, 0] }],
  wall: [{ half: [1.5, 1.3, 0.09], offset: [0, 1.3, 0] }],
  wall_door: [
    { half: [0.5, 1.3, 0.09], offset: [-1.0, 1.3, 0] },
    { half: [0.5, 1.3, 0.09], offset: [1.0, 1.3, 0] },
    { half: [0.5, 0.25, 0.09], offset: [0, 2.35, 0] },
  ],
  wall_window: [
    { half: [1.5, 0.525, 0.09], offset: [0, 0.525, 0] },
    { half: [1.5, 0.3, 0.09], offset: [0, 2.3, 0] },
    { half: [0.525, 0.45, 0.09], offset: [-0.975, 1.5, 0] },
    { half: [0.525, 0.45, 0.09], offset: [0.975, 1.5, 0] },
  ],
  roof: [{ half: [1.6, 0.07, 1.6], offset: [0, 0.07, 0] }],
  floor: [{ half: [1.5, 0.07, 1.5], offset: [0, 0.07, 0] }],
  stairs: stairTreads(),
  // Sized to the Meshy models (pieceModels.ts), which almost always load.
  chest: [{ half: [0.46, 0.21, 0.28], offset: [0, 0.21, 0] }],
  bed: [{ half: [0.5, 0.12, 1.0], offset: [0, 0.12, 0] }],
  garden_plot: [{ half: [0.75, 0.17, 0.75], offset: [0, 0.17, 0] }],
  workbench: [{ half: [0.85, 0.45, 0.45], offset: [0, 0.45, 0] }],
  drying_rack: [{ half: [0.9, 0.64, 0.4], offset: [0, 0.64, 0] }],
  forge: [{ half: [0.55, 0.6, 0.55], offset: [0, 0.6, 0] }],
  fish_trap: [{ half: [0.45, 0.25, 0.3], offset: [0, 0.25, 0] }],
  barricade: [{ half: [1.4, 0.6, 0.3], offset: [0, 0.6, 0] }],
  electronics_bench: [{ half: [0.93, 0.45, 0.41], offset: [0, 0.45, 0] }],
  radio: [{ half: [0.4, 0.45, 0.3], offset: [0, 0.45, 0] }],
  tent: [{ half: [0.95, 0.5, 1.15], offset: [0, 0.5, 0] }],
};

/**
 * Stair treads ascend from the -z edge to the +z edge of the cell, each
 * riser small enough for the character controller's autostep — climbing
 * needs no special player logic, the steps are just terraced ground.
 */
function stairTreads(): ColliderBox[] {
  const boxes: ColliderBox[] = [];
  const depth = GRID / STAIR_STEPS;
  for (let i = 0; i < STAIR_STEPS; i++) {
    boxes.push({
      half: [0.75, 0.045, depth / 2],
      offset: [0, ((i + 1) * STAIR_RISE) / STAIR_STEPS - 0.045, -GRID / 2 + (i + 0.5) * depth],
    });
  }
  return boxes;
}

const WOOD = 0x8a6a42;
const WOOD_DARK = 0x6b4a2b;

function box(w: number, h: number, d: number, x: number, y: number, z: number, color = WOOD): THREE.Mesh {
  const m = new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true }),
  );
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/**
 * One MeshStandardMaterial per distinct piece color, shared across EVERY
 * placed structure so the renderer batches them — and never disposed
 * (app-lifetime, like the vegetation instance materials). disposeObject3D
 * skips anything registered here, so demolishing a piece frees its merged
 * geometry without touching these.
 */
const pieceMaterials = new Map<number, THREE.MeshStandardMaterial>();

/**
 * Plank grain, drawn once and shared by every piece. Near-white so each
 * piece's own color still tints it. Horizontal boards with dark seams,
 * long grain streaks and a few knots. Procedural: no image, no license.
 */
let woodMap: THREE.CanvasTexture | null = null;
function woodTexture(): THREE.CanvasTexture {
  if (woodMap) return woodMap;
  const W = 256, H = 256;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#e6e2da';
  g.fillRect(0, 0, W, H);
  const boards = 5;
  const bh = H / boards;
  for (let b = 0; b < boards; b++) {
    const tone = 0.9 + Math.random() * 0.1;
    g.fillStyle = `rgba(${Math.floor(255 * tone)},${Math.floor(240 * tone)},${Math.floor(215 * tone)},0.35)`;
    g.fillRect(0, b * bh, W, bh);
    for (let i = 0; i < 26; i++) {
      const y = b * bh + 2 + Math.random() * (bh - 4);
      g.strokeStyle = `rgba(60,40,20,${0.06 + Math.random() * 0.12})`;
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(0, y);
      g.bezierCurveTo(W * 0.3, y + (Math.random() - 0.5) * 3, W * 0.7, y + (Math.random() - 0.5) * 3, W, y);
      g.stroke();
    }
    if (Math.random() < 0.7) {
      const kx = 20 + Math.random() * (W - 40), ky = b * bh + bh / 2;
      g.fillStyle = 'rgba(50,32,15,0.28)';
      g.beginPath(); g.ellipse(kx, ky, 5, 3, 0, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = 'rgba(30,18,8,0.55)';
    g.fillRect(0, b * bh, W, 2);
  }
  woodMap = new THREE.CanvasTexture(c);
  woodMap.colorSpace = THREE.SRGBColorSpace;
  woodMap.wrapS = woodMap.wrapT = THREE.RepeatWrapping;
  woodMap.anisotropy = 4;
  return woodMap;
}
export const PIECE_SHARED_MATERIALS = new Set<THREE.Material>();

function sharedPieceMaterial(hex: number): THREE.MeshStandardMaterial {
  let m = pieceMaterials.get(hex);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color: hex, map: woodTexture(), roughness: 0.95, flatShading: true });
    pieceMaterials.set(hex, m);
    PIECE_SHARED_MATERIALS.add(m);
  }
  return m;
}

/**
 * Collapse a group of per-box meshes into ONE merged mesh per distinct color.
 * A wall goes from ~10 meshes/10 materials to 2 meshes/2 shared materials, so
 * a placed piece costs ~2 draw calls in each of the main and shadow passes
 * instead of 10–16. Each box's local transform is baked into the merged
 * geometry — no per-box node survives to runtime.
 */
function mergeByColor(src: THREE.Group): THREE.Group {
  const byColor = new Map<number, THREE.BufferGeometry[]>();
  src.updateMatrixWorld(true);
  src.traverse((n) => {
    if (!(n instanceof THREE.Mesh)) return;
    const hex = (n.material as THREE.MeshStandardMaterial).color.getHex();
    // Bake the box's transform, then normalize to non-indexed so mixed
    // geometries always merge (mirrors world/vegetation colorize()).
    const g = n.geometry.clone().applyMatrix4(n.matrixWorld).toNonIndexed();
    const list = byColor.get(hex);
    if (list) list.push(g);
    else byColor.set(hex, [g]);
  });

  const out = new THREE.Group();
  for (const [hex, geos] of byColor) {
    const merged = mergeGeometries(geos, false);
    for (const g of geos) g.dispose();
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, sharedPieceMaterial(hex));
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    out.add(mesh);
  }

  // Free the throwaway per-box geometries/materials we merged from.
  src.traverse((n) => {
    if (n instanceof THREE.Mesh) {
      n.geometry.dispose();
      (n.material as THREE.Material).dispose();
    }
  });
  return out;
}

const STONE = 0x8b8578;
const STONE_DARK = 0x6e6a60;
const CLAY = 0xa4623a;
const METAL = 0x5d6166;

/** Lean a box: rotate about X then Z (used for stakes, rack legs, antennas). */
function tilt(m: THREE.Mesh, rx: number, rz = 0): THREE.Mesh {
  m.rotation.set(rx, 0, rz);
  return m;
}

/**
 * Piece origin: center of the footprint at its BASE (ground/platform level).
 * Uses the Meshy model when it has loaded, else the built box shape.
 */
export function buildPieceMesh(type: PieceType): THREE.Group {
  if (isPieceModelKey(type)) {
    const model = pieceModel(type);
    if (model && type === 'radio') return radioStation(model);
    if (model) return model;
  }
  const g = new THREE.Group();
  switch (type) {
    case 'foundation': {
      for (let i = 0; i < 5; i++) {
        g.add(box(3, 0.1, 0.55, 0, 0.25, -1.2 + i * 0.6));
      }
      g.add(box(3, 0.16, 0.22, 0, 0.1, -1.25, WOOD_DARK));
      g.add(box(3, 0.16, 0.22, 0, 0.1, 1.25, WOOD_DARK));
      for (const [x, z] of [[-1.3, -1.3], [1.3, -1.3], [-1.3, 1.3], [1.3, 1.3]]) {
        g.add(box(0.22, 0.8, 0.22, x, -0.2, z, WOOD_DARK));
      }
      break;
    }
    case 'wall': {
      g.add(framePost(-1.42), framePost(1.42), topBeam());
      for (let i = 0; i < 7; i++) {
        g.add(box(0.38, 2.45, 0.08, -1.2 + i * 0.4, 1.25, 0));
      }
      break;
    }
    case 'wall_door': {
      g.add(framePost(-1.42), framePost(1.42), topBeam());
      g.add(box(0.95, 2.45, 0.08, -0.98, 1.25, 0));
      g.add(box(0.95, 2.45, 0.08, 0.98, 1.25, 0));
      g.add(box(1.0, 0.4, 0.08, 0, 2.3, 0)); // lintel over the 1m opening
      g.add(box(0.08, 2.1, 0.12, -0.5, 1.05, 0, WOOD_DARK)); // door jambs
      g.add(box(0.08, 2.1, 0.12, 0.5, 1.05, 0, WOOD_DARK));
      break;
    }
    case 'wall_window': {
      g.add(framePost(-1.42), framePost(1.42), topBeam());
      g.add(box(2.85, 1.05, 0.08, 0, 0.525, 0)); // below sill
      g.add(box(2.85, 0.6, 0.08, 0, 2.3, 0)); // above header
      g.add(box(1.0, 0.9, 0.08, -0.95, 1.5, 0)); // left of window
      g.add(box(1.0, 0.9, 0.08, 0.95, 1.5, 0)); // right of window
      g.add(box(0.95, 0.07, 0.14, 0, 1.03, 0, WOOD_DARK)); // sill
      break;
    }
    case 'roof': {
      g.add(box(3.2, 0.12, 3.2, 0, 0.08, 0));
      g.add(box(3.2, 0.14, 0.24, 0, -0.04, -1.1, WOOD_DARK));
      g.add(box(3.2, 0.14, 0.24, 0, -0.04, 1.1, WOOD_DARK));
      break;
    }
    case 'floor': {
      // Plank deck: walking surface flush at FLOOR_TOP, joists framing below.
      for (let i = 0; i < 5; i++) {
        g.add(box(3, 0.1, 0.55, 0, FLOOR_TOP - 0.05, -1.2 + i * 0.6));
      }
      g.add(box(3, 0.1, 0.16, 0, 0.04, -1.42, WOOD_DARK));
      g.add(box(3, 0.1, 0.16, 0, 0.04, 1.42, WOOD_DARK));
      g.add(box(0.16, 0.1, 3, -1.42, 0.04, 0, WOOD_DARK));
      g.add(box(0.16, 0.1, 3, 1.42, 0.04, 0, WOOD_DARK));
      break;
    }
    case 'stairs': {
      const depth = GRID / STAIR_STEPS;
      const rise = STAIR_RISE / STAIR_STEPS;
      for (let i = 0; i < STAIR_STEPS; i++) {
        const y = (i + 1) * rise;
        const z = -GRID / 2 + (i + 0.5) * depth;
        g.add(box(1.5, 0.09, depth, 0, y - 0.045, z)); // tread
        g.add(box(1.4, rise, 0.06, 0, y - rise / 2, z - depth / 2 + 0.03, WOOD_DARK)); // riser
      }
      // Sloped side stringers carrying the treads.
      const slope = Math.atan2(STAIR_RISE, GRID);
      const len = Math.hypot(STAIR_RISE, GRID) + 0.2;
      for (const x of [-0.72, 0.72]) {
        const s = box(0.1, 0.14, len, x, STAIR_RISE / 2 - 0.12, 0, WOOD_DARK);
        s.rotation.x = -slope;
        g.add(s);
      }
      break;
    }
    case 'chest': {
      g.add(box(0.9, 0.5, 0.6, 0, 0.25, 0));
      g.add(box(0.94, 0.14, 0.64, 0, 0.57, 0, WOOD_DARK)); // lid
      g.add(box(0.06, 0.52, 0.62, -0.3, 0.26, 0, WOOD_DARK)); // bands
      g.add(box(0.06, 0.52, 0.62, 0.3, 0.26, 0, WOOD_DARK));
      g.add(box(0.1, 0.12, 0.05, 0, 0.42, 0.31, 0x3a3a3a)); // latch
      break;
    }
    case 'bed': {
      g.add(box(1.1, 0.18, 2.1, 0, 0.25, 0, WOOD_DARK)); // frame
      for (const [x, z] of [[-0.5, -1.0], [0.5, -1.0], [-0.5, 1.0], [0.5, 1.0]]) {
        g.add(box(0.12, 0.34, 0.12, x, 0.17, z, WOOD_DARK));
      }
      const mattress = box(1.0, 0.14, 1.95, 0, 0.41, 0, 0xc9bfa5);
      g.add(mattress);
      g.add(box(0.85, 0.12, 0.4, 0, 0.5, -0.75, 0xe8e0cc)); // pillow
      break;
    }
    case 'garden_plot': {
      // A log frame filled with dark soil.
      g.add(box(1.5, 0.12, 1.5, 0, 0.1, 0, 0x4a3524));
      for (const s of [-1, 1]) {
        g.add(box(1.7, 0.18, 0.12, 0, 0.12, s * 0.8, WOOD_DARK));
        g.add(box(0.12, 0.18, 1.5, s * 0.8, 0.12, 0, WOOD_DARK));
      }
      break;
    }
    case 'workbench': {
      g.add(box(1.6, 0.1, 0.8, 0, 0.85, 0)); // top
      for (const [x, z] of [[-0.7, -0.32], [0.7, -0.32], [-0.7, 0.32], [0.7, 0.32]]) {
        g.add(box(0.1, 0.8, 0.1, x, 0.4, z, WOOD_DARK));
      }
      g.add(box(1.4, 0.06, 0.6, 0, 0.25, 0, WOOD_DARK)); // lower shelf
      g.add(box(0.22, 0.14, 0.18, 0.55, 0.97, 0.2, STONE_DARK)); // a vise block
      g.add(box(0.4, 0.04, 0.12, -0.4, 0.92, -0.15, STONE)); // whetstone
      break;
    }
    case 'drying_rack': {
      // Two A-frames and crossbars with hide and meat strips hanging.
      for (const x of [-0.75, 0.75]) {
        g.add(tilt(box(0.07, 1.5, 0.07, x, 0.7, -0.18, WOOD_DARK), 0.25));
        g.add(tilt(box(0.07, 1.5, 0.07, x, 0.7, 0.18, WOOD_DARK), -0.25));
      }
      g.add(box(1.6, 0.06, 0.06, 0, 1.35, 0, WOOD_DARK));
      g.add(box(1.6, 0.05, 0.05, 0, 0.95, 0, WOOD_DARK));
      for (let i = 0; i < 5; i++) {
        g.add(box(0.12, 0.38, 0.02, -0.55 + i * 0.27, 1.14, 0, i % 2 ? 0x8a4a3a : 0xb39466));
      }
      break;
    }
    case 'forge': {
      // A squat stone hearth sealed with clay, a chimney, and a glowing mouth.
      g.add(box(1.0, 0.55, 1.0, 0, 0.28, 0, STONE));
      g.add(box(0.85, 0.35, 0.85, 0, 0.72, 0, CLAY));
      g.add(box(0.36, 0.5, 0.36, 0, 1.15, 0, CLAY));
      g.add(box(0.4, 0.22, 0.06, 0, 0.42, 0.5, 0xff7a1a)); // embers
      g.add(box(0.5, 0.08, 0.3, 0.75, 0.5, 0, STONE_DARK)); // anvil stone
      break;
    }
    case 'fish_trap': {
      // A woven stick cage, open at one end.
      for (let i = 0; i < 6; i++) g.add(box(0.03, 0.45, 0.03, -0.38 + i * 0.15, 0.22, -0.25, WOOD_DARK));
      for (let i = 0; i < 6; i++) g.add(box(0.03, 0.45, 0.03, -0.38 + i * 0.15, 0.22, 0.25, WOOD_DARK));
      g.add(box(0.86, 0.03, 0.56, 0, 0.45, 0, WOOD));
      g.add(box(0.86, 0.03, 0.56, 0, 0.02, 0, WOOD));
      break;
    }
    case 'barricade': {
      // Sharpened stakes leaning outward, lashed to two rails.
      for (let i = 0; i < 9; i++) {
        g.add(tilt(box(0.09, 1.5, 0.09, -1.2 + i * 0.3, 0.6, 0.1, WOOD_DARK), 0.55));
        g.add(tilt(box(0.05, 0.18, 0.05, -1.2 + i * 0.3, 1.25, 0.47, 0xc9b48a), 0.55)); // pale cut tips
      }
      g.add(box(2.8, 0.1, 0.1, 0, 0.35, -0.1));
      g.add(box(2.8, 0.1, 0.1, 0, 0.75, 0.1));
      break;
    }
    case 'electronics_bench': {
      g.add(box(1.6, 0.08, 0.8, 0, 0.85, 0, 0x4a4f55)); // metal-topped desk
      for (const [x, z] of [[-0.7, -0.32], [0.7, -0.32], [-0.7, 0.32], [0.7, 0.32]]) {
        g.add(box(0.08, 0.8, 0.08, x, 0.4, z, METAL));
      }
      g.add(box(0.36, 0.03, 0.26, -0.35, 0.905, 0, 0x2f6b3a)); // circuit board
      g.add(box(0.3, 0.18, 0.2, 0.4, 0.98, -0.15, 0x2b2b2b)); // a gutted set
      g.add(box(0.12, 0.08, 0.12, 0.1, 0.93, 0.2, 0xb87333)); // wire spool
      break;
    }
    case 'tent': {
      // Two canvas sides leaning on a ridge pole, with a pole at each end.
      for (const s of [-1, 1]) {
        const side = box(0.04, 1.35, 2.3, s * 0.48, 0.5, 0, 0x6f6a4a);
        side.rotation.z = s * 0.78;
        g.add(side);
      }
      g.add(box(0.05, 0.05, 2.4, 0, 0.98, 0, WOOD_DARK));
      g.add(box(0.05, 1.0, 0.05, 0, 0.5, -1.15, WOOD_DARK));
      g.add(box(0.05, 1.0, 0.05, 0, 0.5, 1.15, WOOD_DARK));
      break;
    }
    case 'radio': {
      g.add(box(0.8, 0.06, 0.55, 0, 0.62, 0)); // small table
      for (const [x, z] of [[-0.34, -0.22], [0.34, -0.22], [-0.34, 0.22], [0.34, 0.22]]) {
        g.add(box(0.06, 0.6, 0.06, x, 0.3, z, WOOD_DARK));
      }
      g.add(box(0.46, 0.26, 0.26, 0, 0.78, 0, 0x2b2b2b)); // the set
      g.add(box(0.36, 0.08, 0.02, 0, 0.8, 0.135, 0xd9c27a)); // dial
      g.add(box(0.03, 1.4, 0.03, 0.3, 1.5, -0.1, METAL)); // antenna mast
      g.add(box(0.5, 0.02, 0.02, 0.3, 2.1, -0.1, METAL));
      break;
    }
  }
  return mergeByColor(g);

  function framePost(x: number): THREE.Mesh {
    return box(0.16, 2.6, 0.16, x, 1.3, 0, WOOD_DARK);
  }
  function topBeam(): THREE.Mesh {
    return box(3, 0.16, 0.16, 0, 2.52, 0, WOOD_DARK);
  }
}

/** Top of the campfire model's stones, where the cooking fire's grate rests. */
const COOK_GRATE_Y = 0.27;
/** The tripod model's top is 0.15 m off its own center: shift it over the fire. */
const COOK_TRIPOD_X = 0.15;
/** The bottom of the pot, hung so its handle sits in the hook (lowest at y 0.79). */
const COOK_POT_Y = 0.46;
const COOK_POT_X = -0.02;

/**
 * The cooking fire's iron rig, without the fire under it: a tripod over the
 * fire, a pot on its hook and a grate on the stones. Each part is its Meshy
 * model once loaded, else a few plain shapes.
 */
export function buildCookRig(): THREE.Group {
  const g = new THREE.Group();
  const tripod = pieceModel('cook_tripod');
  const pot = pieceModel('cook_pot');
  const grate = pieceModel('cook_grate');
  const built = new THREE.Group();
  if (tripod) {
    tripod.position.x = COOK_TRIPOD_X;
    g.add(tripod);
  } else {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const leg = box(0.03, 1.45, 0.03, Math.cos(a) * 0.25, 0.68, Math.sin(a) * 0.25, METAL);
      leg.rotation.set(Math.sin(a) * 0.36, 0, -Math.cos(a) * 0.36);
      built.add(leg);
    }
  }
  if (pot) {
    pot.position.set(COOK_POT_X, COOK_POT_Y, 0);
    g.add(pot);
  } else {
    built.add(box(0.3, 0.24, 0.3, 0, COOK_POT_Y + 0.12, 0, 0x3a3a3a));
  }
  if (grate) {
    grate.position.y = COOK_GRATE_Y;
    g.add(grate);
  } else {
    built.add(box(0.66, 0.03, 0.66, 0, COOK_GRATE_Y + 0.015, 0, METAL));
  }
  if (built.children.length) g.add(mergeByColor(built));
  return g;
}

/**
 * The radio model is a hand-held set, so it stands at real size on the small
 * table, next to the same mast as the built shape.
 */
function radioStation(handset: THREE.Group): THREE.Group {
  const t = new THREE.Group();
  t.add(box(0.8, 0.06, 0.55, 0, 0.62, 0));
  for (const [x, z] of [[-0.34, -0.22], [0.34, -0.22], [-0.34, 0.22], [0.34, 0.22]]) {
    t.add(box(0.06, 0.6, 0.06, x, 0.3, z, WOOD_DARK));
  }
  t.add(box(0.03, 1.4, 0.03, 0.3, 1.5, -0.1, METAL)); // antenna mast
  t.add(box(0.5, 0.02, 0.02, 0.3, 2.1, -0.1, METAL));
  const out = mergeByColor(t);
  handset.position.set(-0.05, 0.65, 0.05);
  handset.rotation.y = 0.25;
  out.add(handset);
  return out;
}
