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
import type { ItemId } from '../survival/items';
import { craftBlocker, matchRecipe, type Recipe } from '../survival/crafting';
import { buildItemUnit, pilePlacement } from './itemMeshes';
import { STRINGS } from '../i18n';
import { disposeObject3D } from '../core/three-utils';

interface Tween {
  t: number;
  dur: number;
  apply: (k: number) => void;
  onDone?: () => void;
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
/** Narrower FOV while the cloth is open — leaning in over the backpack. */
const OPEN_FOV = 58;

/**
 * Every item type owns a PERMANENT spot on the cloth (muscle memory — the
 * axe is always right, the logs always top-left), spaced ≥0.5m so piles
 * never overlap. Grouped: materials top, storage left, tools/weapons right
 * and inner, food & water bottom. The center stays free for crafting.
 */
const ITEM_ANCHORS: Partial<Record<ItemId, [number, number]>> = {
  // materials — top row
  log: [-1.0, -0.72],
  stick: [-0.5, -0.72],
  stone: [0, -0.72],
  fiber: [0.5, -0.72],
  rope: [1.0, -0.72],
  // storage/misc — left column
  hide: [-1.05, -0.25],
  campfire_kit: [-1.05, 0.25],
  // tools & weapons — inner ring + right column
  axe_stone: [-0.55, -0.3],
  club_wood: [0.55, -0.3],
  pickaxe_stone: [-0.3, -0.05],
  spear_wood: [0.3, -0.05],
  clay: [-0.8, -0.5],
  resin: [0.8, -0.5],
  bone: [-0.8, 0],
  clay_pot_raw: [0.8, 0],
  clay_pot: [-0.8, 0.5],
  stew: [0.8, 0.5],
  fish_hook: [0, -0.42],
  sharp_stone: [-0.3, -0.45],
  bone_needle: [1.0, 0.72],
  bow_wood: [-0.55, 0.3],
  arrow: [0.55, 0.3],
  container_empty: [1.05, -0.25],
  container_water: [1.05, 0.25],
  // food & drink — bottom row
  container_boiled: [-1.0, 0.72],
  berries: [-0.5, 0.72],
  meat_raw: [0, 0.72],
  meat_cooked: [0.5, 0.72],
};

/**
 * Candidate spots for item types without a fixed anchor: a grid over the
 * cloth, skipping the crafting circle. Each new item takes the first spot
 * clear of every pile already on the cloth, and keeps it while carried.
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
  private stacks = new Map<ItemId, THREE.Group>();
  private freeAnchors = new Map<ItemId, [number, number]>();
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
    this.root.add(this.buildCloth(), this.itemsGroup, this.centerGroup, this.ghostGroup);

    this.gear = this.buildGear();
    this.gear.visible = false;
    this.root.add(this.gear);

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

  private setHovered(obj: THREE.Group | null): void {
    if (this.hovered === obj) return;
    if (this.hovered) this.hovered.scale.setScalar(1);
    this.hovered = obj;
    if (obj) obj.scale.setScalar(1.09);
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
    this.tweenPos(mesh, new THREE.Vector3(anchor[0], 0.02, anchor[1]), 0.3, () => {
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

    const result = buildItemUnit(recipe.result.itemId);
    result.position.set(0, 0.05, 0);
    result.scale.setScalar(0.01);
    this.centerGroup.add(result);
    this.tweens.push({
      t: 0, dur: 0.35,
      apply: (k) => result.scale.setScalar(0.01 + 1.14 * k - 0.15 * k * k),
    });
    this.tweens.push({
      t: 0, dur: 1.1,
      apply: () => {},
      onDone: () => {
        disposeObject3D(result);
        this.centerGroup.remove(result);
        this.rebuildStacks();
      },
    });
  }

  // ---------- view building ----------

  /** Units of an item still on its pile (inventory minus what sits in the center). */
  private availableCount(itemId: ItemId): number {
    let count = 0;
    for (const slot of this.bus.state.inventory) if (slot.itemId === itemId) count += slot.count;
    for (const u of this.centerUnits) if (u.itemId === itemId) count--;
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
      group.position.set(ax, 0.02, az);
      for (let i = 0; i < Math.min(count, MAX_VISIBLE_UNITS); i++) {
        const unit = buildItemUnit(itemId);
        const p = pilePlacement(itemId, i);
        unit.position.set(p.x, p.y, p.z);
        unit.rotation.y = p.rotY;
        group.add(unit);
      }
      this.itemsGroup.add(group);
      this.stacks.set(itemId, group);
    }
  }

  private layoutCenter(): void {
    const n = this.centerUnits.length;
    // Up to six sit on the ring; more spread a little wider.
    const radius = n <= 1 ? 0 : n <= 6 ? CENTER_RADIUS : CENTER_RADIUS + 0.06;
    const slots = Math.max(6, n);
    this.centerUnits.forEach(({ mesh }, i) => {
      const a = (i / slots) * Math.PI * 2 - Math.PI / 2;
      const target = new THREE.Vector3(Math.cos(a) * radius, 0.02, Math.sin(a) * radius);
      this.tweenPos(mesh, target, 0.3);
    });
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
        : STRINGS.backpack.needStation.replace('{station}', STRINGS.stationNames[blocker.station]);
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

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(CENTER_RADIUS + 0.045, CENTER_RADIUS + 0.06, 40),
      new THREE.MeshStandardMaterial({ color: 0x3f2f1f, transparent: true, opacity: 0.85 }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.018;
    cloth.add(ring);

    return cloth;
  }

  private buildGear(): THREE.Group {
    const g = new THREE.Group();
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
    g.position.set(0, 0.06, CENTER_RADIUS + 0.19);
    g.userData.pick = { type: 'gear' } satisfies Pick;
    return g;
  }

  // ---------- tween helpers ----------

  private tweenPos(obj: THREE.Object3D, to: THREE.Vector3, dur: number, onDone?: () => void): void {
    const from = obj.position.clone();
    this.tweens.push({ t: 0, dur, apply: (k) => obj.position.lerpVectors(from, to, k), onDone });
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

  /** Permanent per-item spot; items without one take the first clear spot on the cloth. */
  private anchorFor(itemId: ItemId): [number, number] {
    const fixed = ITEM_ANCHORS[itemId];
    if (fixed) return fixed;
    const kept = this.freeAnchors.get(itemId);
    if (kept) return kept;
    const carried = new Set(this.bus.state.inventory.map((s) => s.itemId));
    // Spots freed by items no longer carried can be reused.
    for (const id of [...this.freeAnchors.keys()]) if (!carried.has(id)) this.freeAnchors.delete(id);
    const taken: Array<[number, number]> = [...this.freeAnchors.values()];
    for (const id of carried) {
      const a = ITEM_ANCHORS[id];
      if (a) taken.push(a);
    }
    const clearance = (p: [number, number]) =>
      taken.reduce((m, t) => Math.min(m, Math.hypot(p[0] - t[0], p[1] - t[1])), Infinity);
    let best = FREE_SPOTS[0];
    let bestGap = -1;
    for (const p of FREE_SPOTS) {
      const gap = clearance(p);
      if (gap >= PILE_GAP) { best = p; break; }
      if (gap > bestGap) { best = p; bestGap = gap; }
    }
    this.freeAnchors.set(itemId, best);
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
