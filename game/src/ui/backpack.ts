/**
 * «Το Σακίδιο» — the game's signature inventory/crafting UI (PLAN Phase 2).
 *
 * Tab spreads the backpack as a cloth on the ground in front of the player.
 * The cloth lives in its OWN overlay scene, rendered after the world with the
 * depth buffer cleared (main.ts) — same trick as first-person viewmodels — so
 * a boulder or trunk standing where the cloth lands can never draw through
 * it. The camera, pitch tween and cursor raycasts are shared with the world,
 * so it still *reads* as laid out on the ground. Pointer lock is released so
 * a real cursor can pick the 3D item piles:
 *   - click a pile        → one unit glides into the crafting circle
 *   - click a center item → it glides back to its pile
 *   - exact recipe match  → a gear appears; clicking it crafts
 *   - anything else       → nothing happens (a silent combo game; the recipe
 *                           book only records what worked)
 *
 * The cloth is a VIEW of GameState.inventory: placing items in the center
 * changes nothing in the state — only CRAFT mutates it (action bus).
 */
import * as THREE from 'three';
import type { ActionBus } from '../core/actions';
import type { Input } from '../core/input';
import type { Terrain } from '../world/terrain';
import type { PlayerController } from '../player/controller';
import { ITEM_DEFS, isEquippable, type ItemId } from '../survival/items';
import { craftBlocker, matchRecipe, type Recipe } from '../survival/crafting';
import { buildItemUnit, pilePlacement, pileShown } from './itemMeshes';
import { buildBlanket, buildCog } from './propModels';
import { STRINGS } from '../i18n';
import { disposeObject3D } from '../core/three-utils';

interface Tween {
  t: number;
  dur: number;
  apply: (k: number) => void;
  onDone?: () => void;
  /** Set on position tweens, so a newer move of the same thing replaces an older one. */
  moves?: THREE.Object3D;
}

interface Pick {
  type: 'stack' | 'center' | 'gear';
  itemId?: ItemId;
}

const CLOTH_W = 2.6;
const CLOTH_H = 1.9;
const CLOTH_DISTANCE = 2.1;
const MAX_VISIBLE_UNITS = 6;
/** Big recipes (raft, forge, barricade) lay up to ten things in the middle. */
const MAX_CENTER_ITEMS = 10;
const CENTER_RADIUS = 0.16;
/** The craft cog sits just in front of the crafting circle, on the player's side. */
const GEAR_Z = CENTER_RADIUS + 0.26;
/** Furthest toward the player the cog may move to stay clear of a crowded circle (food row starts at 0.72). */
const GEAR_MAX_Z = 0.58;
const GEAR_HALF = 0.1;
/** Gap left between things laid in the circle, and the most the ring may widen to fit them. */
const CENTER_GAP = 0.015;
const CENTER_MAX_RADIUS = 0.42;
/** Cloth surface height when the model has not loaded (the built cloth rumples up to 1.2 cm). */
const FLAT_SURFACE = 0.017;
/** Items rest this far above the measured fabric so creases never poke through. */
const REST_LIFT = 0.003;
/** Spacing of the fabric height grid. */
const SURFACE_STEP = 0.1;
/** Narrower FOV while the cloth is open — leaning in over the backpack. */
const OPEN_FOV = 58;

/**
 * The cloth is an invisible grid (Chris, Dec 26: "dedicated areas"). Every
 * kind of thing has its own part of the cloth, each pile gets a whole cell to
 * itself, and the middle stays free for crafting, exactly as before:
 *
 *   far side       materials along the top, and either side of the circle
 *   left           tools and weapons
 *   middle         crafting circle, cog in front of it
 *   right          kits to place (campfire, workbench...)
 *   player's side  food, drink and medicine
 *
 * A pile keeps its cell for as long as it is carried.
 */
const COLS = [-1.02, -0.68, -0.34, 0, 0.34, 0.68, 1.02];
const ROWS = [-0.72, -0.36, 0, 0.36, 0.72];
const CELL_W = 0.34;
const CELL_H = 0.36;
/** The widest a pile may spread in its cell, and the smallest it is shown (m). */
const PILE_MAX = 0.27;
const PILE_MIN = 0.11;
/** How far a pile rises under the cursor (m). */
const HOVER_LIFT = 0.014;
type Zone = 'materials' | 'tools' | 'kits' | 'food';
const at = (c: number, r: number): [number, number] => [COLS[c], ROWS[r]];
const ZONE_CELLS: Record<Zone, Array<[number, number]>> = {
  materials: [at(0, 0), at(1, 0), at(2, 0), at(3, 0), at(4, 0), at(5, 0), at(6, 0), at(0, 1), at(1, 1), at(5, 1), at(6, 1)],
  tools: [at(0, 2), at(1, 2), at(0, 3), at(1, 3)],
  kits: [at(6, 2), at(5, 2), at(6, 3), at(5, 3)],
  food: [at(0, 4), at(1, 4), at(2, 4), at(4, 4), at(5, 4), at(6, 4)],
};
/** When its own part is full, a pile borrows a cell from these, in order. */
const BORROW: Zone[] = ['materials', 'kits', 'tools', 'food'];
const RAW_FOOD = new Set<ItemId>([
  'meat_raw', 'fish_raw', 'potato', 'carrot', 'container_empty', 'container_water', 'clay_pot', 'tin_can',
]);
/** Which part of the cloth an item belongs in. */
function zoneOf(itemId: ItemId): Zone {
  const def = ITEM_DEFS[itemId];
  if (def.placeable || itemId === 'raft' || itemId === 'sail') return 'kits';
  if (isEquippable(itemId) || def.armor || itemId === 'arrow' || itemId === 'arrow_sport') return 'tools';
  if (def.consumable || RAW_FOOD.has(itemId)) return 'food';
  return 'materials';
}

/**
 * Overflow spots, used only once every cell is taken: a finer grid over the
 * cloth, skipping the crafting circle. Each takes the clearest one left.
 */
const FREE_SPOTS: Array<[number, number]> = [];
for (let z = -0.8; z <= 0.81; z += 0.2) {
  for (let x = -1.15; x <= 1.16; x += 0.23) {
    if (Math.abs(x) < 0.32 && Math.abs(z) < 0.32) continue;
    FREE_SPOTS.push([Math.round(x * 100) / 100, Math.round(z * 100) / 100]);
  }
}
const PILE_GAP = 0.27;

/**
 * Woven canvas look, drawn once: khaki weave, darker worn edges, a stitched
 * border. Procedural, so no image file and no license to track.
 */
function makeCanvasTexture(): THREE.CanvasTexture {
  const W = 512, H = 384;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#8d7d5c';
  g.fillRect(0, 0, W, H);
  for (let y = 0; y < H; y += 3) {
    g.fillStyle = y % 6 === 0 ? 'rgba(40,30,15,0.10)' : 'rgba(255,240,200,0.05)';
    g.fillRect(0, y, W, 1);
  }
  for (let x = 0; x < W; x += 3) {
    g.fillStyle = x % 6 === 0 ? 'rgba(40,30,15,0.10)' : 'rgba(255,240,200,0.05)';
    g.fillRect(x, 0, 1, H);
  }
  for (let i = 0; i < 2200; i++) {
    g.fillStyle = Math.random() < 0.5 ? 'rgba(30,22,10,0.10)' : 'rgba(255,245,210,0.08)';
    g.fillRect(Math.random() * W, Math.random() * H, 2, 1);
  }
  const edge = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, W * 0.62);
  edge.addColorStop(0, 'rgba(0,0,0,0)');
  edge.addColorStop(1, 'rgba(25,18,8,0.55)');
  g.fillStyle = edge;
  g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(226,205,160,0.7)';
  g.lineWidth = 2;
  g.setLineDash([9, 6]);
  g.strokeRect(16, 16, W - 32, H - 32);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

const easeOut = (k: number) => 1 - (1 - k) ** 3;

export class BackpackView {
  isOpen = false;

  /**
   * Rendered as a second pass over the world with depth cleared (see
   * main.ts render loop) — world geometry can never occlude the cloth.
   * Lights here replace the sun/hemi it lost by leaving the main scene,
   * which also makes the backpack equally readable at night.
   */
  readonly overlayScene = new THREE.Scene();

  private root = new THREE.Group();
  private itemsGroup = new THREE.Group();
  private centerGroup = new THREE.Group();
  private ghostGroup = new THREE.Group();
  private gear: THREE.Group;
  private cloth: THREE.Group;
  private ring: THREE.Mesh;
  private clothIsModel = false;
  private gearIsModel = false;
  /** Fabric height on a grid over the cloth, measured once the model loads. */
  private surface: Float32Array | null = null;
  private surfaceCols = 0;
  private surfaceRows = 0;
  private stacks = new Map<ItemId, THREE.Group>();
  /** The cell each carried item's pile sits in. */
  private cells = new Map<ItemId, [number, number]>();
  /** Soft tile under whatever the cursor is on. */
  private hoverTile: THREE.Mesh;
  /** Crafted things still flying to their pile: not shown on the pile until they land. */
  private incoming = new Map<ItemId, number>();
  /** Says why a recognised mix cannot be made here (level or workspace). */
  private needEl: HTMLElement;
  private centerUnits: Array<{ itemId: ItemId; mesh: THREE.Group }> = [];
  private matched: Recipe | null = null;
  private tweens: Tween[] = [];
  private savedPitch = 0;
  private savedFov = 72;
  private cameraRef: THREE.PerspectiveCamera | null = null;
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private tooltip: HTMLElement;
  private hovered: THREE.Group | null = null;
  private ghostMat = new THREE.MeshStandardMaterial({
    color: 0xdddddd,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
  });
  /** Shared material to spare when disposing ghost silhouettes. */
  private ghostKeep = new Set<THREE.Material>([this.ghostMat]);

  constructor(
    private terrain: Terrain,
    private player: PlayerController,
    private input: Input,
    private bus: ActionBus,
  ) {
    this.cloth = this.buildCloth();
    this.ring = this.buildRing();
    this.root.add(this.cloth, this.ring, this.itemsGroup, this.centerGroup, this.ghostGroup);

    this.gear = this.buildGear();
    this.gear.visible = false;
    this.root.add(this.gear);
    this.hoverTile = this.buildHoverTile();
    this.root.add(this.hoverTile);

    const light = new THREE.PointLight(0xffdcae, 8, 5);
    light.position.set(0, 1.1, 0.3);
    this.root.add(light);

    // Overlay lighting: steady dusk-lantern mood at any hour of the day.
    this.overlayScene.add(new THREE.HemisphereLight(0xe8f0fa, 0x59492f, 0.9));
    const key = new THREE.DirectionalLight(0xfff2dd, 1.3);
    key.position.set(0.5, 1, 0.6);
    this.overlayScene.add(key);

    this.tooltip = document.createElement('div');
    this.tooltip.id = 'bp-tooltip';
    document.body.appendChild(this.tooltip);

    this.needEl = document.createElement('div');
    this.needEl.id = 'bp-need';
    this.needEl.style.cssText =
      'position:fixed;left:50%;bottom:16%;transform:translateX(-50%);padding:6px 14px;' +
      'background:rgba(20,16,10,0.82);color:#f0dfb8;border:1px solid rgba(226,205,160,0.5);' +
      'border-radius:6px;font:14px/1.3 system-ui,sans-serif;pointer-events:none;display:none;z-index:30';
    document.body.appendChild(this.needEl);
  }

  toggle(camera: THREE.PerspectiveCamera): void {
    if (this.isOpen) this.close(true);
    else this.open(camera);
  }

  open(camera: THREE.PerspectiveCamera): void {
    if (this.isOpen) return;
    this.isOpen = true;

    // Lay the cloth on the ground in front of the player.
    const [px, , pz] = this.bus.state.player.pos;
    const yaw = this.player.yaw;
    const cx = px - Math.sin(yaw) * CLOTH_DISTANCE;
    const cz = pz - Math.cos(yaw) * CLOTH_DISTANCE;
    let ground = this.terrain.heightAt(cx, cz);
    for (const [dx, dz] of [[-1.3, -0.95], [1.3, -0.95], [-1.3, 0.95], [1.3, 0.95]]) {
      ground = Math.max(ground, this.terrain.heightAt(cx + dx, cz + dz));
    }
    this.root.position.set(cx, ground + 0.03, cz);
    this.root.rotation.y = yaw;
    this.overlayScene.add(this.root);
    // The overlay only renders after this frame's raycast — refresh matrices
    // now so first-frame cursor picks don't hit stale transforms.
    this.root.updateMatrixWorld(true);

    this.useLoadedModels();
    this.clearCenter();
    this.rebuildStacks();
    this.refreshCraftState();

    document.exitPointerLock();

    // Ease the view down toward the cloth; restore on close.
    this.savedPitch = this.player.pitch;
    const targetPitch = -Math.atan2(camera.position.y - this.root.position.y, CLOTH_DISTANCE);
    this.tweenPitch(targetPitch);

    // Lean in: narrower FOV makes the cloth fill the screen while open.
    this.cameraRef = camera;
    this.savedFov = camera.fov;
    this.tweenFov(camera, OPEN_FOV);

    this.root.scale.setScalar(0.85);
    this.tweens.push({
      t: 0, dur: 0.25,
      apply: (k) => this.root.scale.setScalar(0.85 + 0.15 * k),
    });
  }

  close(relock: boolean): void {
    if (!this.isOpen) return;
    this.isOpen = false;
    this.overlayScene.remove(this.root);
    // Free every backpack mesh so nothing lingers on the GPU while it's shut;
    // open() rebuilds the piles from state.
    for (const g of this.stacks.values()) disposeObject3D(g, this.ghostKeep);
    this.stacks.clear();
    this.itemsGroup.clear();
    this.disposeAndClear(this.centerGroup);
    this.centerUnits = [];
    this.incoming.clear();
    this.disposeAndClear(this.ghostGroup);
    this.tooltip.style.display = 'none';
    this.needEl.style.display = 'none';
    this.setHovered(null);
    this.tweenPitch(this.savedPitch);
    if (this.cameraRef) this.tweenFov(this.cameraRef, this.savedFov);
    if (relock) this.input.requestPointerLock();
  }

  /** Called every render frame (tweens run even while closed, for the pitch ease-back). */
  update(renderDt: number, camera: THREE.PerspectiveCamera): void {
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const tw = this.tweens[i];
      tw.t += renderDt;
      const k = Math.min(1, tw.t / tw.dur);
      tw.apply(easeOut(k));
      if (k >= 1) {
        this.tweens.splice(i, 1);
        tw.onDone?.();
      }
    }
    if (!this.isOpen) return;

    this.gear.rotation.y += renderDt * 0.9;

    const pick = this.raycastCursor(camera);
    this.updateTooltip(pick);

    if (this.input.consumeUnlockedClick() && pick) {
      if (pick.obj.userData.pick.type === 'stack') this.moveToCenter(pick.obj.userData.pick.itemId);
      else if (pick.obj.userData.pick.type === 'center') this.returnFromCenter(pick.obj);
      else if (pick.obj.userData.pick.type === 'gear') this.craft();
    }

    // Right-click a pile: drop 1 (Shift: the whole pile). Discards for now —
    // ground-item pickups arrive with the asset pass.
    if (this.input.consumeUnlockedRightClick() && pick) {
      const data = pick.obj.userData.pick as Pick;
      if (data.type === 'stack' && data.itemId) {
        const all = this.input.isDown('ShiftLeft') || this.input.isDown('ShiftRight');
        const count = all ? this.availableCount(data.itemId) : 1;
        if (count > 0) {
          this.bus.dispatch({ type: 'REMOVE_ITEM', itemId: data.itemId, count });
          this.rebuildStacks();
          this.refreshCraftState();
        }
      }
    }
  }

  // ---------- interaction ----------

  private raycastCursor(camera: THREE.PerspectiveCamera): { obj: THREE.Group } | null {
    this.pointerNdc.set(
      (this.input.cursorX / window.innerWidth) * 2 - 1,
      -(this.input.cursorY / window.innerHeight) * 2 + 1,
    );
    this.raycaster.setFromCamera(this.pointerNdc, camera);
    const hits = this.raycaster.intersectObject(this.root, true);
    for (const hit of hits) {
      let node: THREE.Object3D | null = hit.object;
      while (node && node !== this.root) {
        if ((node.userData.pick as Pick | undefined)) {
          this.setHovered(node as THREE.Group);
          return { obj: node as THREE.Group };
        }
        node = node.parent;
      }
    }
    this.setHovered(null);
    return null;
  }

  /**
   * The thing under the cursor rises a little and grows, a soft light tile
   * shows under it, and the cursor turns to a hand (Chris, Dec 26: know you
   * have the right item before you click).
   */
  private setHovered(obj: THREE.Group | null): void {
    if (this.hovered === obj) return;
    const prev = this.hovered;
    if (prev) {
      prev.scale.setScalar((prev.userData.baseScale as number | undefined) ?? 1);
      if (prev.userData.lifted) {
        prev.position.y -= HOVER_LIFT;
        prev.userData.lifted = false;
      }
    }
    this.hovered = obj;
    this.hoverTile.visible = false;
    document.body.style.cursor = obj ? 'pointer' : '';
    if (!obj) return;
    obj.scale.setScalar(((obj.userData.baseScale as number | undefined) ?? 1) * 1.08);
    const data = obj.userData.pick as Pick;
    if (data.type === 'stack') {
      obj.position.y += HOVER_LIFT;
      obj.userData.lifted = true;
      this.placeTile(obj.position.x, obj.position.z, CELL_W - 0.03, CELL_H - 0.03);
    } else if (data.type === 'center') {
      const r = (obj.userData.foot as { r: number } | undefined)?.r ?? 0.06;
      this.placeTile(obj.position.x, obj.position.z, r * 2 + 0.05, r * 2 + 0.05);
    } else {
      this.placeTile(obj.position.x, obj.position.z, GEAR_HALF * 2 + 0.06, GEAR_HALF * 2 + 0.06);
    }
  }

  /** Lay the hover tile flat on the fabric at a spot, just over its highest crease. */
  private placeTile(x: number, z: number, w: number, h: number): void {
    let y = this.surfaceAt(x, z);
    for (const fx of [-0.5, 0, 0.5]) {
      for (const fz of [-0.5, 0, 0.5]) y = Math.max(y, this.surfaceAt(x + fx * w, z + fz * h));
    }
    this.hoverTile.position.set(x, y + 0.002, z);
    this.hoverTile.scale.set(w, 1, h); // the tile lies flat: its depth is z
    this.hoverTile.visible = true;
  }

  /** A rounded light square with soft edges, drawn once. */
  private buildHoverTile(): THREE.Mesh {
    const S = 128;
    const canvas = document.createElement('canvas');
    canvas.width = S;
    canvas.height = S;
    const g = canvas.getContext('2d')!;
    const r = 26;
    const path = (inset: number) => {
      const a = inset;
      const b = S - inset;
      g.beginPath();
      g.moveTo(a + r, a);
      g.arcTo(b, a, b, b, r);
      g.arcTo(b, b, a, b, r);
      g.arcTo(a, b, a, a, r);
      g.arcTo(a, a, b, a, r);
      g.closePath();
    };
    g.fillStyle = 'rgba(255, 244, 214, 0.3)';
    path(6);
    g.fill();
    g.lineWidth = 5;
    g.strokeStyle = 'rgba(255, 250, 235, 0.85)';
    path(6);
    g.stroke();
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      map: tex, transparent: true, opacity: 0.6, depthWrite: false, toneMapped: false,
    }));
    mesh.visible = false;
    return mesh;
  }

  private updateTooltip(pick: { obj: THREE.Group } | null): void {
    if (!pick) {
      this.tooltip.style.display = 'none';
      return;
    }
    const data = pick.obj.userData.pick as Pick;
    let text = '';
    if (data.type === 'stack' && data.itemId) {
      text = `${STRINGS.items[data.itemId]} ×${this.availableCount(data.itemId)} — ${STRINGS.backpack.dropHint}`;
    } else if (data.type === 'center' && data.itemId) {
      text = `${STRINGS.items[data.itemId]} — ${STRINGS.backpack.clickToReturn}`;
    } else if (data.type === 'gear' && this.matched) {
      text = `${STRINGS.backpack.craft} ${STRINGS.items[this.matched.result.itemId]}`;
    }
    this.tooltip.textContent = text;
    this.tooltip.style.display = 'block';
    this.tooltip.style.left = `${this.input.cursorX + 14}px`;
    this.tooltip.style.top = `${this.input.cursorY + 12}px`;
  }

  private moveToCenter(itemId: ItemId | undefined): void {
    if (!itemId || this.centerUnits.length >= MAX_CENTER_ITEMS) return;
    if (this.availableCount(itemId) <= 0) return;

    const stack = this.stacks.get(itemId);
    const unit = buildItemUnit(itemId);
    unit.userData.pick = { type: 'center', itemId } satisfies Pick;
    unit.position.copy(stack ? stack.position : new THREE.Vector3());
    unit.position.y += 0.05;
    this.footprint(unit);
    this.centerGroup.add(unit);
    this.centerUnits.push({ itemId, mesh: unit });

    this.rebuildStacks();
    this.layoutCenter();
    this.refreshCraftState();
  }

  private returnFromCenter(mesh: THREE.Group): void {
    const idx = this.centerUnits.findIndex((u) => u.mesh === mesh);
    if (idx === -1) return;
    const { itemId } = this.centerUnits[idx];
    this.centerUnits.splice(idx, 1);
    delete mesh.userData.pick; // no longer clickable mid-flight

    const anchor = this.anchorFor(itemId);
    this.tweenPos(mesh, new THREE.Vector3(anchor[0], this.restY(anchor[0], anchor[1], 0.08), anchor[1]), 0.3, () => {
      disposeObject3D(mesh);
      this.centerGroup.remove(mesh);
      this.rebuildStacks();
    });
    this.layoutCenter();
    this.refreshCraftState();
  }

  private craft(): void {
    const recipe = this.matched;
    if (!recipe) return;
    this.bus.dispatch({ type: 'CRAFT', recipeId: recipe.id });

    // Ingredients shrink away, the result pops in the circle, then joins its pile.
    for (const { mesh } of this.centerUnits) {
      this.tweens.push({
        t: 0, dur: 0.22,
        apply: (k) => mesh.scale.setScalar(1 - k),
        onDone: () => { disposeObject3D(mesh); this.centerGroup.remove(mesh); },
      });
    }
    this.centerUnits = [];
    this.rebuildStacks();
    this.refreshCraftState();

    // The result pops up in the circle, then flies to its own cell and joins
    // the pile there, so you see where it went and the middle is clear again.
    const made = recipe.result.itemId;
    this.incoming.set(made, (this.incoming.get(made) ?? 0) + recipe.result.count);
    this.rebuildStacks();
    const result = buildItemUnit(made);
    result.position.set(0, 0.05, 0);
    result.scale.setScalar(0.01);
    this.centerGroup.add(result);
    this.tweens.push({
      t: 0, dur: 0.35,
      apply: (k) => result.scale.setScalar(0.01 + 1.14 * k - 0.15 * k * k),
    });
    this.tweens.push({
      t: 0, dur: 0.6,
      apply: () => {},
      onDone: () => {
        const [cx, cz] = this.anchorFor(made);
        this.tweenPos(result, new THREE.Vector3(cx, this.restY(cx, cz, 0.08) + 0.03, cz), 0.4, () => {
          disposeObject3D(result);
          this.centerGroup.remove(result);
          const left = (this.incoming.get(made) ?? 0) - recipe.result.count;
          if (left > 0) this.incoming.set(made, left);
          else this.incoming.delete(made);
          if (this.isOpen) this.rebuildStacks();
        });
      },
    });
  }

  // ---------- view building ----------

  /** Units of an item still on its pile (inventory minus what sits in the center). */
  private availableCount(itemId: ItemId): number {
    let count = 0;
    for (const slot of this.bus.state.inventory) if (slot.itemId === itemId) count += slot.count;
    for (const u of this.centerUnits) if (u.itemId === itemId) count--;
    count -= this.incoming.get(itemId) ?? 0;
    return count;
  }

  private rebuildStacks(): void {
    // Dispose the old pile meshes — this runs on every open/click/drop/craft,
    // so skipping it was the game's fastest interactive GPU leak.
    for (const g of this.stacks.values()) {
      disposeObject3D(g, this.ghostKeep);
      this.itemsGroup.remove(g);
    }
    this.stacks.clear();
    if (this.hovered && !this.centerUnits.some((u) => u.mesh === this.hovered)) this.setHovered(null);

    const seen: ItemId[] = [];
    for (const slot of this.bus.state.inventory) {
      if (!seen.includes(slot.itemId)) seen.push(slot.itemId);
    }
    for (const itemId of seen) {
      const count = this.availableCount(itemId);
      if (count <= 0) continue;
      const [ax, az] = this.anchorFor(itemId);
      const group = new THREE.Group();
      group.userData.pick = { type: 'stack', itemId } satisfies Pick;
      for (let i = 0; i < pileShown(itemId, count, MAX_VISIBLE_UNITS); i++) {
        const unit = buildItemUnit(itemId);
        const p = pilePlacement(itemId, i);
        unit.position.set(p.x, p.y, p.z);
        unit.rotation.y = p.rotY;
        group.add(unit);
      }
      // Every pile fits its own cell: big ones shrink to stay out of the next
      // cell, tiny ones (a rope coil, a hook) grow a little so they can be seen.
      const box = new THREE.Box3().setFromObject(group);
      const wide = Math.max(box.max.x - box.min.x, box.max.z - box.min.z);
      const fit = wide > PILE_MAX ? PILE_MAX / wide : wide > 0 && wide < PILE_MIN ? Math.min(1.6, PILE_MIN / wide) : 1;
      group.scale.setScalar(fit);
      group.userData.baseScale = fit;
      group.position.set(ax, this.restY(ax, az, 0.08), az);
      this.itemsGroup.add(group);
      this.stacks.set(itemId, group);
    }
  }

  private layoutCenter(): void {
    const n = this.centerUnits.length;
    // Spread evenly round the circle, long side along the ring like a clock
    // face. The ring widens just enough that neighbours never touch (each
    // thing counts as the circle round its footprint).
    const feet = this.centerUnits.map(({ mesh }) => this.footprint(mesh));
    let radius = 0;
    if (n > 1) {
      const sin = Math.sin(Math.PI / n);
      radius = CENTER_RADIUS;
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        radius = Math.max(radius, (feet[i].r + feet[j].r + CENTER_GAP) / (2 * sin));
      }
      radius = Math.min(radius, CENTER_MAX_RADIUS);
    }
    // An even count turns half a slot, so nothing sits straight in front where the cog is.
    const turn = n % 2 === 0 ? 0.5 : 0;
    let front = 0;
    this.centerUnits.forEach(({ mesh }, i) => {
      const a = ((i + turn) / Math.max(n, 1)) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(a) * radius;
      const z = Math.sin(a) * radius;
      if (Math.abs(x) < feet[i].r + GEAR_HALF) front = Math.max(front, z + feet[i].r);
      mesh.rotation.y = feet[i].longX ? -(a + Math.PI / 2) : -a;
      this.tweenPos(mesh, new THREE.Vector3(x, this.restY(x, z, feet[i].r * 0.7), z), 0.3);
    });
    // The cog sits just in front of whatever is in the circle.
    const gz = Math.min(GEAR_MAX_Z, Math.max(GEAR_Z, front + GEAR_HALF + CENTER_GAP));
    this.gear.position.set(0, this.restY(0, gz, GEAR_HALF * 0.9), gz);
  }

  /** Size of a thing lying on the cloth, measured once before it is turned: its footprint circle and long side. */
  private footprint(mesh: THREE.Group): { r: number; longX: boolean } {
    let foot = mesh.userData.foot as { r: number; longX: boolean } | undefined;
    if (!foot) {
      const keepRot = mesh.rotation.y;
      const keepScale = mesh.scale.x;
      mesh.rotation.y = 0;
      mesh.scale.setScalar(1);
      const holder = mesh.parent;
      mesh.removeFromParent();
      const keepPos = mesh.position.clone();
      mesh.position.set(0, 0, 0);
      const box = new THREE.Box3().setFromObject(mesh);
      mesh.position.copy(keepPos);
      holder?.add(mesh);
      mesh.rotation.y = keepRot;
      mesh.scale.setScalar(keepScale);
      const sx = box.max.x - box.min.x;
      const sz = box.max.z - box.min.z;
      foot = { r: Math.hypot(sx, sz) / 2, longX: sx >= sz };
      mesh.userData.foot = foot;
    }
    return foot;
  }

  /** Fabric height at a cloth-local spot (the measured grid, or the built cloth's flat height). */
  private surfaceAt(x: number, z: number): number {
    const grid = this.surface;
    if (!grid) return FLAT_SURFACE;
    const fx = Math.min(this.surfaceCols - 1.001, Math.max(0, (x + CLOTH_W / 2) / SURFACE_STEP));
    const fz = Math.min(this.surfaceRows - 1.001, Math.max(0, (z + CLOTH_H / 2) / SURFACE_STEP));
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    const tx = fx - i;
    const tz = fz - j;
    const at = (a: number, b: number) => grid[b * this.surfaceCols + a];
    return (at(i, j) * (1 - tx) + at(i + 1, j) * tx) * (1 - tz)
      + (at(i, j + 1) * (1 - tx) + at(i + 1, j + 1) * tx) * tz;
  }

  /** Height to rest a thing of about `spread` half-width at a spot: its highest fabric point plus a hair. */
  private restY(x: number, z: number, spread: number): number {
    let y = this.surfaceAt(x, z);
    for (const [dx, dz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      y = Math.max(y, this.surfaceAt(x + dx * spread, z + dz * spread));
    }
    return y + REST_LIFT;
  }

  /** Measure the loaded cloth's fabric height on a grid, once, by casting straight down onto it. */
  private measureSurface(model: THREE.Group): void {
    model.updateMatrixWorld(true);
    this.surfaceCols = Math.round(CLOTH_W / SURFACE_STEP) + 1;
    this.surfaceRows = Math.round(CLOTH_H / SURFACE_STEP) + 1;
    const grid = new Float32Array(this.surfaceCols * this.surfaceRows);
    const ray = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    const from = new THREE.Vector3();
    for (let j = 0; j < this.surfaceRows; j++) {
      for (let i = 0; i < this.surfaceCols; i++) {
        // Edge samples step a hair inside, so they land on the fabric, not past its hem.
        const x = Math.min(CLOTH_W / 2 - 0.01, Math.max(-CLOTH_W / 2 + 0.01, i * SURFACE_STEP - CLOTH_W / 2));
        const z = Math.min(CLOTH_H / 2 - 0.01, Math.max(-CLOTH_H / 2 + 0.01, j * SURFACE_STEP - CLOTH_H / 2));
        ray.set(from.set(x, 1, z), down);
        const hit = ray.intersectObject(model, true)[0];
        grid[j * this.surfaceCols + i] = hit ? hit.point.y : 0;
      }
    }
    this.surface = grid;
  }

  /**
   * Swap in the cloth and cog models once their files have loaded (checked
   * each time the cloth opens; the built ones stand in until then).
   */
  private useLoadedModels(): void {
    if (!this.clothIsModel) {
      const blanket = buildBlanket(CLOTH_W, CLOTH_H);
      if (blanket) {
        this.measureSurface(blanket);
        this.root.remove(this.cloth);
        this.cloth.traverse((n) => ((n as THREE.Mesh).material as THREE.MeshStandardMaterial | undefined)?.map?.dispose());
        disposeObject3D(this.cloth);
        this.cloth = blanket;
        this.clothIsModel = true;
        // The circle mark follows the new fabric (measured before the cloth joins the root, in its own frame).
        this.root.remove(this.ring);
        disposeObject3D(this.ring);
        this.ring = this.buildRing();
        this.root.add(blanket, this.ring);
      }
    }
    if (!this.gearIsModel) {
      const cog = buildCog();
      if (cog) {
        for (const c of this.gear.children) disposeObject3D(c);
        this.gear.clear();
        this.gear.add(cog);
        this.gearIsModel = true;
      }
    }
    this.gear.position.set(0, this.restY(0, GEAR_Z, 0.09), GEAR_Z);
  }

  /** Dispose a group's item meshes (sparing the shared ghost material) then detach them. */
  private disposeAndClear(group: THREE.Group): void {
    for (const c of group.children) disposeObject3D(c, this.ghostKeep);
    group.clear();
  }

  private refreshCraftState(): void {
    const ids = this.centerUnits.map((u) => u.itemId);
    const found = matchRecipe(ids);
    // A known mix the player cannot make here yet: say why, no gear.
    const blocker = found ? craftBlocker(this.bus.state, found) : null;
    this.matched = found && !blocker ? found : null;
    this.gear.visible = this.matched !== null;
    if (blocker) {
      this.needEl.textContent = blocker.kind === 'level'
        ? STRINGS.backpack.needLevel
          .replace('{trade}', STRINGS.trades.names[blocker.trade])
          .replace('{level}', String(blocker.level))
        : blocker.kind === 'station'
          ? STRINGS.backpack.needStation.replace('{station}', STRINGS.stationNames[blocker.station])
          : STRINGS.backpack.noRoom;
      this.needEl.style.display = 'block';
    } else {
      this.needEl.style.display = 'none';
    }

    // Silent combo game: no ghost hints for partial matches.
    this.disposeAndClear(this.ghostGroup);
  }

  private buildCloth(): THREE.Group {
    const cloth = new THREE.Group();

    const geo = new THREE.PlaneGeometry(CLOTH_W, CLOTH_H, 12, 9);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      // Slight rumple so it reads as fabric, not a board (cosmetic randomness).
      pos.setY(i, Math.random() * 0.012);
    }
    geo.computeVertexNormals();
    const base = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({ map: makeCanvasTexture(), roughness: 1, side: THREE.DoubleSide }),
    );
    base.receiveShadow = true;
    cloth.add(base);
    return cloth;
  }

  /**
   * The crafting circle's mark: flat, just above the highest fabric under it.
   * Draping it over the tarp's centre fold bent it out of round, so it stays
   * level and reads as a circle; the fold dips at most a centimetre below.
   */
  private buildRing(): THREE.Mesh {
    const geo = new THREE.RingGeometry(CENTER_RADIUS + 0.045, CENTER_RADIUS + 0.06, 48, 1);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    // The ring is small next to the height grid, so the fabric under each of
    // its points is measured directly.
    const ray = new THREE.Raycaster();
    const down = new THREE.Vector3(0, -1, 0);
    const from = new THREE.Vector3();
    if (this.clothIsModel) this.cloth.updateMatrixWorld(true);
    let top = 0;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      let y = this.surfaceAt(x, z);
      if (this.clothIsModel) {
        ray.set(from.set(x, 1, z), down);
        const hit = ray.intersectObject(this.cloth, true)[0];
        if (hit) y = hit.point.y;
      }
      top = Math.max(top, y);
    }
    geo.translate(0, top + 0.002, 0);
    return new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
      color: 0x3f2f1f, transparent: true, opacity: 0.85,
      polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    }));
  }

  /** The built cog, until the model loads. Its parts rest on y=0. */
  private buildGear(): THREE.Group {
    const holder = new THREE.Group();
    const g = new THREE.Group();
    g.position.y = 0.015;
    holder.add(g);
    const metal = new THREE.MeshStandardMaterial({
      color: 0xc9a227,
      roughness: 0.4,
      metalness: 0.6,
      emissive: 0x4a3a08,
    });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.024, 12), metal);
    g.add(disc);
    for (let i = 0; i < 8; i++) {
      const tooth = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.022, 0.022), metal);
      const a = (i / 8) * Math.PI * 2;
      tooth.position.set(Math.cos(a) * 0.068, 0, Math.sin(a) * 0.068);
      tooth.rotation.y = -a;
      g.add(tooth);
    }
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.03, 8),
      new THREE.MeshStandardMaterial({ color: 0x3a2f10, roughness: 0.6 }));
    g.add(hub);
    holder.position.set(0, FLAT_SURFACE + REST_LIFT, GEAR_Z);
    holder.userData.pick = { type: 'gear' } satisfies Pick;
    return holder;
  }

  // ---------- tween helpers ----------

  private tweenPos(obj: THREE.Object3D, to: THREE.Vector3, dur: number, onDone?: () => void): void {
    // A newer move replaces an older one (a slow frame could otherwise finish
    // both at once and leave the thing at the old spot). Its onDone still runs.
    for (let i = this.tweens.length - 1; i >= 0; i--) {
      const old = this.tweens[i];
      if (old.moves !== obj) continue;
      this.tweens.splice(i, 1);
      old.onDone?.();
    }
    const from = obj.position.clone();
    this.tweens.push({ t: 0, dur, moves: obj, apply: (k) => obj.position.lerpVectors(from, to, k), onDone });
  }

  private tweenPitch(to: number): void {
    const from = this.player.pitch;
    this.tweens.push({ t: 0, dur: 0.35, apply: (k) => (this.player.pitch = from + (to - from) * k) });
  }

  private tweenFov(camera: THREE.PerspectiveCamera, to: number): void {
    const from = camera.fov;
    this.tweens.push({
      t: 0,
      dur: 0.35,
      apply: (k) => {
        camera.fov = from + (to - from) * k;
        camera.updateProjectionMatrix();
      },
    });
  }

  /** The cell an item's pile sits in: kept while carried, else the first free cell in its own part of the cloth. */
  private anchorFor(itemId: ItemId): [number, number] {
    const kept = this.cells.get(itemId);
    if (kept) return kept;
    const carried = new Set(this.bus.state.inventory.map((s) => s.itemId));
    // Cells freed by items no longer carried can be reused.
    for (const id of [...this.cells.keys()]) if (!carried.has(id) && !this.incoming.has(id)) this.cells.delete(id);
    const taken = [...this.cells.values()];
    const free = (p: [number, number]) => !taken.some((t) => t[0] === p[0] && t[1] === p[1]);
    const own = zoneOf(itemId);
    for (const zone of [own, ...BORROW.filter((z) => z !== own)]) {
      const cell = ZONE_CELLS[zone].find(free);
      if (cell) {
        this.cells.set(itemId, cell);
        return cell;
      }
    }
    // Every cell taken (a very full backpack): the clearest spot left.
    const clearance = (p: [number, number]) =>
      taken.reduce((m, t) => Math.min(m, Math.hypot(p[0] - t[0], p[1] - t[1])), Infinity);
    let best = FREE_SPOTS[0];
    let bestGap = -1;
    for (const p of FREE_SPOTS) {
      const gap = clearance(p);
      if (gap >= PILE_GAP) { best = p; break; }
      if (gap > bestGap) { best = p; bestGap = gap; }
    }
    this.cells.set(itemId, best);
    return best;
  }

  private clearCenter(): void {
    this.disposeAndClear(this.centerGroup);
    this.centerUnits = [];
    this.matched = null;
    this.gear.visible = false;
    this.disposeAndClear(this.ghostGroup);
  }
}
