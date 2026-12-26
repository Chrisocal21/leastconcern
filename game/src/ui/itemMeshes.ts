/**
 * Small 3D representations of inventory items for the Σακίδιο cloth.
 * Each call returns a fresh group (~unit scale in meters, sitting on y=0),
 * plus pile placement patterns so stacks read as piles, not grids. Tools and
 * weapons come from toolKit, the same models the player holds.
 */
import * as THREE from 'three';
import { ITEM_DEFS, type ItemId } from '../survival/items';
import { buildCookRig, buildPieceMesh, type PieceType } from '../building/pieces';
import { buildArrow, buildShield, buildSportArrow, buildTool, layFlat } from './toolKit';
import { buildItemProp, propPileSize, propPlacement } from './propModels';

function mat(color: number, opts: { rough?: number; metal?: number } = {}): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: opts.rough ?? 0.9,
    metalness: opts.metal ?? 0,
    flatShading: true,
  });
}

/** A mesh at a position, rotated, added to a group (keeps the shapes below short). */
function put(
  g: THREE.Group, geo: THREE.BufferGeometry, color: number,
  x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, opts?: { rough?: number; metal?: number },
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat(color, opts));
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  g.add(m);
  return m;
}

const IRON = 0x9aa0a6;
const HANDLE = 0x7a5c39;
const H = Math.PI / 2;

/** Handle along +X with a head at the far end; the common shape of every hafted tool. */
function handleAlongX(g: THREE.Group, len: number, color = HANDLE): void {
  put(g, new THREE.CylinderGeometry(0.016, 0.02, len, 6), color, 0, 0.025, 0, 0, 0, H);
}

/**
 * A workspace kit on the tarp: a small copy of the workspace it becomes.
 * Built-shape materials are cloned, so the tarp may dispose them without
 * touching the shared materials of real placed pieces. Loaded models are
 * marked shared already, so the tarp leaves them alone as they are.
 */
function miniature(type: PieceType | 'cookfire'): THREE.Group {
  // The cooking fire kit shows its iron rig (tripod, pot and grate).
  const model = type === 'cookfire' ? buildCookRig() : buildPieceMesh(type);
  model.traverse((n) => {
    const mesh = n as THREE.Mesh;
    if (!mesh.isMesh) return;
    const mat = mesh.material as THREE.Material;
    if (!mat.userData.shared) mesh.material = mat.clone();
  });
  const box = new THREE.Box3().setFromObject(model);
  const size = Math.max(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z);
  model.scale.setScalar(0.26 / size);
  const g = new THREE.Group();
  g.add(model);
  return g;
}

/** New items from the trades pass. Returns false when the id is not one of them. */
function buildTradeItem(g: THREE.Group, itemId: ItemId): boolean {
  const placeable = ITEM_DEFS[itemId].placeable;
  if (placeable && placeable !== 'campfire') {
    g.add(miniature(placeable));
    return true;
  }
  switch (itemId) {
    case 'herbs':
      for (let i = 0; i < 3; i++) {
        const leaf = put(g, new THREE.ConeGeometry(0.025, 0.12, 4), 0x5d8a3a, Math.cos(i * 2.1) * 0.03, 0.012, Math.sin(i * 2.1) * 0.03, H, i * 2.1, 0);
        leaf.scale.set(1, 1, 0.3);
      }
      return true;
    case 'berry_seeds':
      for (let i = 0; i < 6; i++) {
        put(g, new THREE.SphereGeometry(0.009, 5, 4), 0xc9a66b, Math.cos(i * 1.7) * 0.025, 0.009, Math.sin(i * 1.7) * 0.025);
      }
      return true;
    case 'fish_raw':
    case 'fish_cooked':
    case 'dried_fish': {
      const c = itemId === 'fish_raw' ? 0xa7b4bd : itemId === 'fish_cooked' ? 0xb07a45 : 0x7d6443;
      const body = put(g, new THREE.SphereGeometry(0.05, 8, 6), c, 0, 0.025, 0, 0, 0, 0, { rough: 0.5 });
      body.scale.set(2.2, 0.55, 0.8);
      put(g, new THREE.ConeGeometry(0.035, 0.06, 4), c, -0.13, 0.025, 0, 0, 0, -H).scale.set(1, 1, 0.3);
      return true;
    }
    case 'jerky':
      put(g, new THREE.BoxGeometry(0.14, 0.012, 0.04), 0x6e2f22, 0, 0.006, 0, 0, 0.3, 0);
      put(g, new THREE.BoxGeometry(0.12, 0.012, 0.035), 0x5c271c, 0.02, 0.018, 0.03, 0, -0.4, 0);
      return true;
    case 'hearty_meal':
      put(g, new THREE.CylinderGeometry(0.09, 0.08, 0.02, 12), 0x8a6a42, 0, 0.01, 0);
      put(g, new THREE.IcosahedronGeometry(0.035, 0), 0x7a4a26, -0.02, 0.035, 0);
      put(g, new THREE.IcosahedronGeometry(0.02, 0), 0x8e3b6b, 0.04, 0.03, 0.02);
      put(g, new THREE.ConeGeometry(0.015, 0.05, 4), 0x5d8a3a, 0.03, 0.03, -0.03, H, 0, 0);
      return true;
    case 'herbal_tea':
      put(g, new THREE.CylinderGeometry(0.04, 0.034, 0.07, 10), 0xb0522e, 0, 0.035, 0);
      put(g, new THREE.CircleGeometry(0.035, 10), 0x7c8a3a, 0, 0.069, 0, -H, 0, 0);
      return true;
    case 'herbal_salve':
      put(g, new THREE.CylinderGeometry(0.035, 0.035, 0.03, 10), 0x9a9a90, 0, 0.015, 0, 0, 0, 0, { metal: 0.3 });
      put(g, new THREE.CylinderGeometry(0.036, 0.036, 0.01, 10), 0x5d8a3a, 0, 0.033, 0);
      return true;
    case 'cloth_bandage':
      put(g, new THREE.CylinderGeometry(0.03, 0.03, 0.06, 10), 0xe8e2d0, 0, 0.03, 0, H, 0, 0);
      return true;
    case 'medkit':
      put(g, new THREE.BoxGeometry(0.16, 0.07, 0.11), 0xb23a32, 0, 0.035, 0);
      put(g, new THREE.BoxGeometry(0.06, 0.005, 0.02), 0xf2efe6, 0, 0.073, 0);
      put(g, new THREE.BoxGeometry(0.02, 0.005, 0.06), 0xf2efe6, 0, 0.073, 0);
      return true;
    case 'charcoal':
      put(g, new THREE.IcosahedronGeometry(0.035, 0), 0x2a2725, 0, 0.025, 0).scale.set(1.3, 0.7, 1);
      return true;
    case 'iron_ore': {
      put(g, new THREE.IcosahedronGeometry(0.045, 0), 0x7a5a48, 0, 0.032, 0).scale.set(1.1, 0.8, 1);
      put(g, new THREE.IcosahedronGeometry(0.015, 0), 0x9a6b4a, 0.03, 0.05, 0.01);
      return true;
    }
    case 'iron_ingot':
      put(g, new THREE.CylinderGeometry(0.05, 0.07, 0.035, 4), IRON, 0, 0.018, 0, 0, Math.PI / 4, 0, { rough: 0.5, metal: 0.5 })
        .scale.set(1.6, 1, 0.8);
      return true;
    case 'nails':
      for (let i = 0; i < 4; i++) {
        put(g, new THREE.CylinderGeometry(0.003, 0.003, 0.07, 4), IRON, (i - 1.5) * 0.015, 0.004, i * 0.01, H, 0, 0.2 * i, { metal: 0.5 });
      }
      return true;
    case 'plank':
      put(g, new THREE.BoxGeometry(0.4, 0.025, 0.08), 0xa98257, 0, 0.0125, 0);
      return true;
    case 'scrap_metal':
      put(g, new THREE.BoxGeometry(0.12, 0.01, 0.08), 0x6d7378, 0, 0.02, 0, 0.3, 0.4, 0.1, { metal: 0.4 });
      put(g, new THREE.BoxGeometry(0.06, 0.01, 0.05), 0x8a4b2a, 0.04, 0.03, 0.02, -0.2, 0, 0.3);
      return true;
    case 'cloth':
      put(g, new THREE.BoxGeometry(0.14, 0.02, 0.1), 0x5b7c99, 0, 0.01, 0);
      put(g, new THREE.BoxGeometry(0.14, 0.012, 0.1), 0x4d6a85, 0, 0.026, 0.004);
      return true;
    case 'copper_wire':
      put(g, new THREE.TorusGeometry(0.04, 0.008, 5, 14), 0xb87333, 0, 0.01, 0, H, 0, 0, { metal: 0.6, rough: 0.4 });
      return true;
    case 'circuit_board':
      put(g, new THREE.BoxGeometry(0.14, 0.008, 0.1), 0x2f6b3a, 0, 0.004, 0);
      put(g, new THREE.BoxGeometry(0.03, 0.012, 0.03), 0x1e1e1e, -0.03, 0.014, 0);
      put(g, new THREE.BoxGeometry(0.02, 0.012, 0.04), 0x1e1e1e, 0.035, 0.014, 0.01);
      return true;
    case 'battery':
      put(g, new THREE.CylinderGeometry(0.018, 0.018, 0.08, 10), 0x2b2b2b, 0, 0.018, 0, 0, 0, H);
      put(g, new THREE.CylinderGeometry(0.0185, 0.0185, 0.02, 10), 0xc9a227, 0.03, 0.018, 0, 0, 0, H, { metal: 0.5 });
      return true;
    case 'battery_bank':
      put(g, new THREE.BoxGeometry(0.06, 0.08, 0.09), 0x2b2b2b, -0.035, 0.04, 0);
      put(g, new THREE.BoxGeometry(0.06, 0.08, 0.09), 0x2b2b2b, 0.035, 0.04, 0);
      put(g, new THREE.BoxGeometry(0.08, 0.008, 0.01), 0xb87333, 0, 0.083, 0);
      return true;
    case 'antenna':
      put(g, new THREE.CylinderGeometry(0.005, 0.005, 0.34, 5), IRON, 0, 0.01, 0, 0, 0, H, { metal: 0.6 });
      put(g, new THREE.CylinderGeometry(0.004, 0.004, 0.12, 5), IRON, 0.1, 0.01, 0, H, 0, 0, { metal: 0.6 });
      return true;
    case 'solder_kit':
      handleAlongX(g, 0.12, 0x2b2b2b);
      put(g, new THREE.ConeGeometry(0.01, 0.08, 5), IRON, 0.1, 0.025, 0, 0, 0, -H, { metal: 0.6 });
      return true;
    case 'leather':
      put(g, new THREE.BoxGeometry(0.16, 0.012, 0.12), 0x7a4e2c, 0, 0.006, 0, 0, 0.2, 0);
      return true;
    case 'leather_vest':
      put(g, new THREE.BoxGeometry(0.24, 0.26, 0.08), 0x5a3a22, 0, 0.14, 0);
      for (const x of [-0.07, 0.07]) put(g, new THREE.BoxGeometry(0.03, 0.28, 0.09), 0x3a2414, x, 0.14, 0);
      return true;
    case 'repair_kit':
      put(g, new THREE.BoxGeometry(0.16, 0.07, 0.1), 0x8a6a42, 0, 0.035, 0);
      put(g, new THREE.TorusGeometry(0.025, 0.005, 4, 8, Math.PI), IRON, 0, 0.07, 0, 0, 0, 0, { metal: 0.5 });
      return true;
    case 'raft':
      for (let i = 0; i < 4; i++) put(g, new THREE.CylinderGeometry(0.022, 0.022, 0.3, 6), 0x6b4a2b, 0, 0.022, (i - 1.5) * 0.045, 0, 0, H);
      put(g, new THREE.BoxGeometry(0.02, 0.01, 0.2), 0xa98653, 0.1, 0.045, 0);
      return true;
    case 'sail':
      put(g, new THREE.BoxGeometry(0.18, 0.03, 0.12), 0xe2dccb, 0, 0.015, 0);
      handleAlongX(g, 0.36);
      return true;
  }
  return false;
}

export function buildItemUnit(itemId: ItemId): THREE.Group {
  const tool = buildTool(itemId);
  if (tool) return layFlat(tool);
  if (itemId === 'shield_wood') return buildShield();
  if (itemId === 'arrow') return buildArrow();
  if (itemId === 'arrow_sport') return buildSportArrow();
  const prop = buildItemProp(itemId);
  if (prop) return prop;
  const g = new THREE.Group();
  if (buildTradeItem(g, itemId)) return g;
  switch (itemId) {
    case 'log': {
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.4, 7), mat(0x6b4a2b));
      log.rotation.z = Math.PI / 2;
      log.position.y = 0.05;
      g.add(log);
      break;
    }
    case 'stick': {
      const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.017, 0.34, 5), mat(0x8a6a42));
      stick.rotation.z = Math.PI / 2;
      stick.position.y = 0.017;
      g.add(stick);
      break;
    }
    case 'stone': {
      const stone = new THREE.Mesh(new THREE.IcosahedronGeometry(0.055, 0), mat(0x8b8578));
      stone.scale.set(1, 0.75, 1.15);
      stone.position.y = 0.04;
      g.add(stone);
      break;
    }
    case 'sharp_stone': {
      const flake = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.14, 4), mat(0x9d978a));
      flake.rotation.z = -Math.PI / 2;
      flake.scale.set(1, 0.45, 1);
      flake.position.y = 0.025;
      g.add(flake);
      break;
    }
    case 'berries': {
      const m = mat(0x8e3b6b, { rough: 0.6 });
      const offsets: Array<[number, number, number]> = [
        [0, 0.025, 0], [0.04, 0.025, 0.02], [-0.03, 0.025, 0.03], [0.01, 0.06, 0.02],
      ];
      for (const [x, y, z] of offsets) {
        const b = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 5), m);
        b.position.set(x, y, z);
        g.add(b);
      }
      break;
    }
    case 'fiber': {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.045, 0.012, 5, 10), mat(0xc9b46a));
      coil.rotation.x = -Math.PI / 2;
      coil.position.y = 0.012;
      g.add(coil);
      break;
    }
    case 'rope': {
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.022, 6, 12), mat(0xa98653));
      coil.rotation.x = -Math.PI / 2;
      coil.position.y = 0.022;
      g.add(coil);
      break;
    }
    case 'campfire_kit': {
      const s1 = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.016, 0.26, 5), mat(0x8a6a42));
      s1.rotation.set(0, 0, Math.PI / 2 - 0.3);
      s1.position.y = 0.03;
      const s2 = s1.clone();
      s2.rotation.set(0.4, 1.2, Math.PI / 2 + 0.2);
      g.add(s1, s2);
      const stoneM = mat(0x8b8578);
      for (const [x, z] of [[0.05, 0.04], [-0.05, 0.02], [0, -0.05]]) {
        const st = new THREE.Mesh(new THREE.IcosahedronGeometry(0.032, 0), stoneM);
        st.position.set(x, 0.025, z);
        g.add(st);
      }
      break;
    }
    case 'container_empty':
    case 'container_water':
    case 'container_boiled': {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.036, 0.075, 8, 1, true), mat(0x7a5c39));
      cup.material.side = THREE.DoubleSide;
      cup.position.y = 0.04;
      const bottom = new THREE.Mesh(new THREE.CircleGeometry(0.036, 8), mat(0x6b4a2b));
      bottom.rotation.x = -Math.PI / 2;
      bottom.position.y = 0.004;
      g.add(cup, bottom);
      if (itemId !== 'container_empty') {
        const water = new THREE.Mesh(
          new THREE.CircleGeometry(0.042, 8),
          mat(itemId === 'container_water' ? 0x3a86a8 : 0x7fc4de, { rough: 0.2 }),
        );
        water.rotation.x = -Math.PI / 2;
        water.position.y = 0.068;
        g.add(water);
      }
      break;
    }
    case 'bandage': {
      const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.07, 10), mat(0xf3ece0, { rough: 0.8 }));
      roll.rotation.x = Math.PI / 2;
      roll.position.y = 0.05;
      g.add(roll);
      const crossM = mat(0xc0392b, { rough: 0.6 });
      g.add(new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.016, 0.012), crossM).translateY(0.05).translateZ(0.036));
      const v = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.05, 0.012), crossM);
      v.position.set(0, 0.05, 0.036);
      g.add(v);
      break;
    }
    case 'hide_vest': {
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.26, 0.08), mat(0x6f4a2c));
      body.position.y = 0.14;
      g.add(body);
      for (const x of [-0.07, 0.07]) {
        const strap = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.28, 0.09), mat(0x4f3420));
        strap.position.set(x, 0.14, 0);
        g.add(strap);
      }
      break;
    }
    case 'hide_helmet': {
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), mat(0x6f4a2c));
      cap.scale.set(1, 0.85, 1);
      cap.position.y = 0.03;
      g.add(cap);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.014, 6, 14), mat(0x4f3420));
      band.rotation.x = -Math.PI / 2;
      band.position.y = 0.035;
      g.add(band);
      break;
    }
    case 'clay': {
      const lump = new THREE.Mesh(new THREE.IcosahedronGeometry(0.05, 1), mat(0xa4623a, { rough: 0.95 }));
      lump.scale.set(1.2, 0.7, 1);
      lump.position.y = 0.035;
      g.add(lump);
      break;
    }
    case 'resin': {
      const drop = new THREE.Mesh(new THREE.IcosahedronGeometry(0.03, 1), mat(0xd29a2c, { rough: 0.25 }));
      drop.scale.set(1, 0.8, 1);
      drop.position.y = 0.025;
      g.add(drop);
      break;
    }
    case 'bone': {
      const boneM = mat(0xe8dcc0, { rough: 0.7 });
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), boneM);
      shaft.rotation.z = Math.PI / 2;
      shaft.position.y = 0.014;
      g.add(shaft);
      for (const x of [-0.08, 0.08]) {
        for (const z of [-0.011, 0.011]) {
          const knob = new THREE.Mesh(new THREE.SphereGeometry(0.017, 6, 5), boneM);
          knob.position.set(x, 0.014, z);
          g.add(knob);
        }
      }
      break;
    }
    case 'clay_pot_raw':
    case 'clay_pot':
    case 'stew': {
      const fired = itemId !== 'clay_pot_raw';
      const profile = [
        new THREE.Vector2(0.001, 0), new THREE.Vector2(0.05, 0), new THREE.Vector2(0.075, 0.05),
        new THREE.Vector2(0.065, 0.1), new THREE.Vector2(0.05, 0.12),
      ];
      const pot = new THREE.Mesh(
        new THREE.LatheGeometry(profile, 12),
        mat(fired ? 0xb0522e : 0x9d8467, { rough: 0.9 }),
      );
      pot.material.side = THREE.DoubleSide;
      g.add(pot);
      if (itemId === 'stew') {
        const broth = new THREE.Mesh(new THREE.CircleGeometry(0.055, 12), mat(0x6e4a22, { rough: 0.4 }));
        broth.rotation.x = -Math.PI / 2;
        broth.position.y = 0.105;
        g.add(broth);
      }
      break;
    }
    case 'fish_hook': {
      const hookM = mat(0xcfc6ae, { rough: 0.6 });
      const bend = new THREE.Mesh(new THREE.TorusGeometry(0.025, 0.005, 5, 10, Math.PI * 1.3), hookM);
      bend.position.set(0, 0.03, 0);
      g.add(bend);
      const shank = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.07, 5), hookM);
      shank.position.set(0.025, 0.065, 0);
      g.add(shank);
      break;
    }
    case 'bone_needle': {
      const nm = mat(0xe8dcc0, { rough: 0.6 });
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.002, 0.13, 5), nm);
      body.rotation.z = Math.PI / 2;
      body.position.y = 0.006;
      g.add(body);
      break;
    }
  }
  return g;
}

/** How many units a pile of `count` shows: model bundles stand for several items each. */
export function pileShown(itemId: ItemId, count: number, maxUnits: number): number {
  return propPileSize(itemId, count) ?? Math.min(count, maxUnits);
}

/** Where the i-th visible unit of a stack sits (cloth-local offsets). */
export function pilePlacement(itemId: ItemId, i: number): { x: number; y: number; z: number; rotY: number } {
  if (propPileSize(itemId, 1) !== null) return propPlacement(itemId, i);
  if (itemId === 'log') {
    // Two neat layers of logs.
    if (i < 3) return { x: 0, y: 0, z: (i - 1) * 0.115, rotY: 0 };
    return { x: 0, y: 0.095, z: (i - 3.5) * 0.115, rotY: 0 };
  }
  if (itemId === 'stick') {
    return { x: 0, y: i * 0.012, z: (i % 3 - 1) * 0.045, rotY: (i * 37) % 10 * 0.06 - 0.3 };
  }
  // Loose cluster on a golden-angle spiral for everything else.
  const r = 0.055 * Math.sqrt(i);
  const a = i * 2.4;
  return { x: Math.cos(a) * r, y: 0, z: Math.sin(a) * r, rotY: i * 1.7 };
}
