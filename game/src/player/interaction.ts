/**
 * Interaction system (fixed timestep): raycast from the eyes into the world.
 * E or left-click harvests the targeted tree/rock/bush (multi-hit for trees
 * and rocks), or drinks from the lake when standing at its shore.
 * Number keys 1-8 consume the matching hotbar slot (berries etc).
 */
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { ActionBus } from '../core/actions';
import { FIRE_TYPES, isNight } from '../core/GameState';
import type { System } from '../core/loop';
import type { Input } from '../core/input';
import type { Terrain } from '../world/terrain';
import type { Vegetation, WorldObjectKind } from '../world/vegetation';
import type { Structures } from '../building/structures';
import type { AnimalSystem, AnimalKind } from '../enemies/animals';
import type { HollowSystem } from '../enemies/hollows';
import type { RaiderSystem } from '../enemies/raiders';
import type { PlayerController } from './controller';
import {
  BARE_HANDS_DAMAGE, BIG_ROCK, BIG_ROCK_SCALE, HARVEST_RULES, PICKAXES, SICKLE_BUSH, ITEM_DEFS, WEAPON_DAMAGE, isEquippable, toolPower, type ItemId,
  ARROW_SPEED, BOW_DAMAGE, BOW_DRAW_SECONDS, RECURVE_DAMAGE_FACTOR, SPORT_ARROW_BONUS, drawPower, isBow,
} from '../survival/items';
import type { LootCrates } from '../world/lootCrates';
import type { BeachFinds } from '../world/beachFinds';
import { countItem, getHotbarStacks, hasItem } from '../survival/crafting';
import { CROPS, GROW_DAYS, TRAP_MAX_FISH } from '../core/actions';
import { PRACTICE_XP, TRADES, healFactor, tradeLevel, type TradeId } from '../survival/trades';
import type { PlacedObjectType } from '../core/GameState';
import { meleeBonus } from '../survival/quests';
import { HOT_FOODS } from '../survival/story';
import type { ArrowSystem } from './archery';
import type { Fishing, FishPhase } from './fishing';
import { STRINGS } from '../i18n';

const REACH = 3.6;
const HIT_COOLDOWN = 0.45;
/** Harvesting and picking things up: fast, so mashing E feels good. */
const QUICK_COOLDOWN = 0.1;
/** An E press during the cooldown is remembered this long, then fires. */
const PRESS_BUFFER = 0.35;
const DRINK_THIRST = 30;
const RAW_WATER_SICK_CHANCE = 0.3;
const SICK_HEALTH_HIT = -8;
const SLEEP_FIRE_RADIUS = 6;

export type InteractionTarget =
  | {
      kind: 'harvest';
      objectKind: WorldObjectKind;
      objectId: string;
      hits: number;
      hp: number;
      /** Set when a required tool (e.g. axe for trees) is not in the inventory. */
      missingItem?: ItemId;
      /** A big rock: needs a pickaxe or an axe. */
      big?: boolean;
    }
  | { kind: 'drink' }
  | { kind: 'fill' }
  | { kind: 'dig' }
  | {
      kind: 'campfire'; id: string; canBoil: boolean; canCook: boolean;
      canFire: boolean; canStew: boolean; needsPot: boolean;
    }
  | { kind: 'animal'; id: string; animal: AnimalKind }
  | { kind: 'hollow'; id: string }
  | { kind: 'raider'; id: string }
  | { kind: 'door'; id: string; open: boolean }
  | { kind: 'chest'; id: string }
  | { kind: 'bed'; id: string }
  /** Plain structural piece (wall/foundation/roof) — repair/demolish. */
  | { kind: 'piece'; id: string; damaged: boolean }
  /** A workspace (workbench, forge...) or barricade: names itself, mends with a repair kit. */
  | { kind: 'station'; id: string; station: PlacedObjectType; damaged: boolean }
  | { kind: 'garden'; id: string; crop: ItemId | null; ready: boolean; canPlant: ItemId | null }
  | { kind: 'trap'; id: string; fish: number }
  | { kind: 'radio'; id: string }
  /** Water in front of a held fishing rod, or a line already out. */
  | { kind: 'fish'; phase: FishPhase }
  /** A supply case; daysLeft > 0 means it is empty until then. */
  | { kind: 'crate'; id: string; daysLeft: number }
  /** Something washed up on the beach, ready to pick up. */
  | { kind: 'find'; id: string; item: ItemId }
  /** A sign or trail marker: its words show as the prompt. */
  | { kind: 'sign'; text: string }
  | null;

/** Odds of each extra find in a junk pile (scrap metal always comes). */
const SALVAGE: Array<{ itemId: ItemId; chance: number; min: number; max: number }> = [
  { itemId: 'cloth', chance: 0.55, min: 1, max: 2 },
  { itemId: 'copper_wire', chance: 0.4, min: 1, max: 2 },
  { itemId: 'nails', chance: 0.3, min: 2, max: 5 },
  { itemId: 'battery', chance: 0.25, min: 1, max: 1 },
  { itemId: 'circuit_board', chance: 0.15, min: 1, max: 1 },
];
/** Chance a junk pile holds a readable manual. */
const MANUAL_CHANCE = 0.16;

export class InteractionSystem implements System {
  /** What the crosshair is pointing at — read by the HUD for the prompt. */
  target: InteractionTarget = null;
  /** True when sleeping is possible right now (night + near a campfire). */
  canSleep = false;

  onNotify: ((text: string) => void) | null = null;
  onSleep: (() => void) | null = null;
  /** E on a chest opens the transfer panel (set by main). */
  onOpenChest: ((chestId: string) => void) | null = null;
  /** Supply cases around the island (set by main). */
  crates: LootCrates | null = null;
  /** Bottles and cans on the beach (set by main). */
  finds: BeachFinds | null = null;
  /** Words on the sign behind a collider, if it is one (set by main). */
  signAt: ((colliderHandle: number) => string | undefined) | null = null;
  /** Rod fishing (set by main). */
  fishing: Fishing | null = null;
  /** A supply case was opened; `found` is empty if it had nothing yet. */
  onCrateOpened: ((found: Array<{ item: ItemId; count: number }>) => void) | null = null;
  /** Fired on every melee hit / bow shot — drives the viewmodel swing. */
  onSwing: (() => void) | null = null;
  /** The bow string starts to pull (sound). */
  onDrawStart: (() => void) | null = null;
  /** Hotbar key on a placeable item starts placement mode (set by main). */
  onPlaceRequest: ((kitItem: ItemId) => void) | null = null;
  /** Another system (placement) owns the E/click input right now. */
  isCaptured: (() => boolean) | null = null;

  private cooldown = 0;
  private bufferedPress = 0;
  /** Bow string pull, 0..1, while the left button is held; -1 = not pulling. */
  private draw = -1;

  /** How far the bow is pulled right now (0 when not pulling). Read by the hand, view and walk. */
  get drawAmount(): number {
    return Math.max(0, this.draw);
  }
  private eye = new THREE.Vector3();
  private dir = new THREE.Vector3();

  constructor(
    private rapier: typeof RAPIER,
    private physicsWorld: RAPIER.World,
    private vegetation: Vegetation,
    private structures: Structures,
    private animals: AnimalSystem,
    private hollows: HollowSystem,
    private raiders: RaiderSystem,
    private archery: ArrowSystem,
    private terrain: Terrain,
    private player: PlayerController,
    private input: Input,
    private bus: ActionBus,
  ) {}

  update(dt: number): void {
    // Inert while the cursor is free (Σακίδιο / pause) or while the placement
    // ghost owns the input — no targeting, no hotbar, stale presses dropped.
    if (!this.input.pointerLocked || this.isCaptured?.()) {
      this.draw = -1; // lowering the bow keeps the arrow
      this.target = null;
      this.canSleep = false;
      this.input.consumeClick();
      this.input.consumeKey('KeyE');
      this.input.consumeKey('KeyR');
      this.input.consumeKey('KeyX');
      return;
    }

    this.cooldown = Math.max(0, this.cooldown - dt);
    this.target = this.findTarget();

    const [px, , pz] = this.bus.state.player.pos;
    this.canSleep =
      isNight(this.bus.state) &&
      this.structures.nearestDistance(px, pz, [...FIRE_TYPES, 'bed', 'tent']) < SLEEP_FIRE_RADIUS;

    // Consume both every tick so neither stays queued while the other fires.
    const clickPressed = this.input.consumeClick();
    const keyPressed = this.input.consumeKey('KeyE');

    // With the bow equipped, hold the left button to pull and let go to shoot
    // (H2). Right-click lowers the bow and keeps the arrow. E stays melee/interact.
    const held = this.bus.state.player.equippedWeapon;
    const bowEquipped = isBow(held);
    if (!bowEquipped) this.draw = -1;
    // Sport arrows (found) go first; they hit a little harder.
    const ammo: ItemId | null = countItem(this.bus.state, 'arrow_sport') > 0 ? 'arrow_sport'
      : countItem(this.bus.state, 'arrow') > 0 ? 'arrow' : null;
    if (bowEquipped && this.draw < 0 && clickPressed && this.cooldown === 0) {
      if (ammo) {
        this.draw = 0;
        this.onDrawStart?.();
      } else {
        this.onNotify?.(STRINGS.toasts.noArrows);
        this.cooldown = 0.4;
      }
    }
    if (this.draw >= 0) {
      if (this.input.rightHeld || !ammo) this.draw = -1;
      else if (this.input.leftHeld) this.draw = Math.min(1, this.draw + dt / BOW_DRAW_SECONDS);
      else {
        this.bus.dispatch({ type: 'REMOVE_ITEM', itemId: ammo, count: 1 });
        const sport = ammo === 'arrow_sport';
        const power = drawPower(this.draw);
        const damage = Math.round(
          (BOW_DAMAGE * (held === 'bow_recurve' ? RECURVE_DAMAGE_FACTOR : 1) + (sport ? SPORT_ARROW_BONUS : 0))
            * power.damage,
        );
        this.archery.shoot(this.eye.clone(), this.dir.clone(), damage, sport, ARROW_SPEED * power.speed);
        this.onSwing?.();
        this.draw = -1;
        this.cooldown = 0.4; // nocking the next arrow
      }
    }

    const pressed = keyPressed || (clickPressed && !bowEquipped);
    this.bufferedPress = pressed ? PRESS_BUFFER : Math.max(0, this.bufferedPress - dt);
    if (this.bufferedPress > 0 && this.cooldown === 0 && this.target) {
      this.bufferedPress = 0;
      this.act(this.target);
    }

    if (this.canSleep && this.input.consumeKey('KeyR')) {
      this.bus.dispatch({ type: 'SLEEP' });
      this.onSleep?.();
    }

    if (this.input.consumeKey('KeyX') && this.cooldown === 0 && this.target) {
      this.demolish(this.target);
    }

    this.consumeHotbarKeys();
  }

  private demolish(target: NonNullable<InteractionTarget>): void {
    if (!('id' in target)) return;
    if (target.kind === 'chest' && (this.bus.state.world.containers[target.id]?.length ?? 0) > 0) {
      this.onNotify?.(STRINGS.toasts.chestNotEmpty);
      return;
    }
    this.bus.dispatch({ type: 'DEMOLISH', objectId: target.id });
    this.cooldown = HIT_COOLDOWN;
  }

  private act(target: NonNullable<InteractionTarget>): void {
    switch (target.kind) {
      case 'fish': {
        const fishing = this.fishing;
        if (!fishing) return;
        if (target.phase === 'idle') {
          const [px, , pz] = this.bus.state.player.pos;
          if (fishing.cast(px, pz, this.dir)) {
            this.onSwing?.();
            this.cooldown = 0.3;
          }
        } else {
          fishing.press();
        }
        break;
      }
      case 'garden':
        if (target.ready) {
          this.bus.dispatch({ type: 'HARVEST_PLOT', objectId: target.id });
          this.onNotify?.(STRINGS.toasts.harvested);
        } else if (!target.crop && target.canPlant) {
          this.bus.dispatch({ type: 'PLANT', objectId: target.id, crop: target.canPlant });
          this.onNotify?.(STRINGS.toasts.planted);
        } else {
          return;
        }
        break;
      case 'trap':
        if (target.fish <= 0) {
          this.onNotify?.(STRINGS.toasts.trapEmpty);
          return;
        }
        this.bus.dispatch({ type: 'COLLECT_TRAP', objectId: target.id });
        break;
      case 'radio':
        this.onNotify?.(STRINGS.toasts.radioStatic);
        break;
      case 'station':
        if (!target.damaged) return;
        if (countItem(this.bus.state, 'repair_kit') < 1) {
          this.onNotify?.(`${STRINGS.prompts.need} ${STRINGS.items.repair_kit}`);
          return;
        }
        this.bus.dispatch({ type: 'REPAIR_STRUCTURE', objectId: target.id });
        this.onNotify?.(STRINGS.toasts.repaired);
        break;
      case 'harvest':
        if (target.missingItem) return;
        this.harvest(target.objectId, target.objectKind, !!target.big);
        this.onSwing?.();
        break;
      case 'drink':
        this.drink();
        break;
      case 'dig':
        this.bus.dispatch({ type: 'ADD_ITEM', itemId: 'clay', count: 1 });
        break;
      case 'fill':
        this.bus.dispatch({ type: 'REMOVE_ITEM', itemId: 'container_empty', count: 1 });
        this.bus.dispatch({ type: 'ADD_ITEM', itemId: 'container_water', count: 1 });
        break;
      case 'campfire':
        if (target.canBoil) {
          this.bus.dispatch({ type: 'REMOVE_ITEM', itemId: 'container_water', count: 1 });
          this.bus.dispatch({ type: 'ADD_ITEM', itemId: 'container_boiled', count: 1 });
          this.bus.dispatch({ type: 'GAIN_TRADE_XP', trade: 'cooking', amount: PRACTICE_XP.boil });
          this.onNotify?.(STRINGS.toasts.boiled);
        } else if (target.canStew) {
          this.bus.dispatch({ type: 'REMOVE_ITEM', itemId: 'meat_cooked', count: 1 });
          this.bus.dispatch({ type: 'REMOVE_ITEM', itemId: 'berries', count: 2 });
          this.bus.dispatch({ type: 'REMOVE_ITEM', itemId: 'container_boiled', count: 1 });
          this.bus.dispatch({ type: 'ADD_ITEM', itemId: 'container_empty', count: 1 });
          this.bus.dispatch({ type: 'ADD_ITEM', itemId: 'stew', count: 1 });
          this.bus.dispatch({ type: 'GAIN_TRADE_XP', trade: 'cooking', amount: PRACTICE_XP.stew });
          this.onNotify?.(STRINGS.toasts.stewed);
        } else if (target.canCook) {
          // Meat first, then fish.
          const fish = !hasItem(this.bus.state, 'meat_raw');
          this.bus.dispatch({ type: 'REMOVE_ITEM', itemId: fish ? 'fish_raw' : 'meat_raw', count: 1 });
          this.bus.dispatch({ type: 'ADD_ITEM', itemId: fish ? 'fish_cooked' : 'meat_cooked', count: 1 });
          this.bus.dispatch({ type: 'GAIN_TRADE_XP', trade: 'cooking', amount: PRACTICE_XP.cook });
          this.onNotify?.(fish ? STRINGS.toasts.cookedFish : STRINGS.toasts.cooked);
        } else if (target.canFire) {
          this.bus.dispatch({ type: 'REMOVE_ITEM', itemId: 'clay_pot_raw', count: 1 });
          this.bus.dispatch({ type: 'ADD_ITEM', itemId: 'clay_pot', count: 1 });
          this.onNotify?.(STRINGS.toasts.fired);
        } else {
          return;
        }
        break;
      case 'animal':
        this.animals.damage(target.id, this.weaponDamage());
        this.onSwing?.();
        break;
      case 'hollow': {
        const [px, , pz] = this.bus.state.player.pos;
        this.hollows.damage(target.id, this.weaponDamage(), px, pz);
        this.onSwing?.();
        break;
      }
      case 'raider': {
        const [px, , pz] = this.bus.state.player.pos;
        this.raiders.damage(target.id, this.weaponDamage(), px, pz);
        this.onSwing?.();
        break;
      }
      case 'door':
        this.bus.dispatch({ type: 'TOGGLE_DOOR', objectId: target.id });
        break;
      case 'chest':
        this.onOpenChest?.(target.id);
        break;
      case 'find':
        this.finds?.take(target.id);
        break;
      case 'crate':
        if (target.daysLeft > 0 || !this.crates) return;
        this.onCrateOpened?.(this.crates.open(target.id));
        break;
      case 'bed': {
        const [px, py, pz] = this.bus.state.player.pos;
        this.bus.dispatch({ type: 'SET_SPAWN', pos: [px, py, pz] });
        this.onNotify?.(STRINGS.toasts.spawnSet);
        break;
      }
      case 'piece':
        if (!target.damaged) return; // X demolishes; E only repairs
        if (countItem(this.bus.state, 'log') < 1) {
          this.onNotify?.(`${STRINGS.prompts.need} ${STRINGS.items.log}`);
          return;
        }
        this.bus.dispatch({ type: 'REPAIR_STRUCTURE', objectId: target.id });
        this.onNotify?.(STRINGS.toasts.repaired);
        break;
    }
    this.cooldown = target.kind === 'animal' || target.kind === 'hollow' || target.kind === 'raider' ? HIT_COOLDOWN : QUICK_COOLDOWN;
  }

  private findTarget(): InteractionTarget {
    this.player.getEyePosition(1, this.eye);
    this.dir.set(
      -Math.sin(this.player.yaw) * Math.cos(this.player.pitch),
      Math.sin(this.player.pitch),
      -Math.cos(this.player.yaw) * Math.cos(this.player.pitch),
    );

    // A line in the water owns E: looking around must not lose the strike.
    if (this.fishing?.busy) return { kind: 'fish', phase: this.fishing.phase };

    const ray = new this.rapier.Ray(this.eye, this.dir);
    const hit = this.physicsWorld.castRay(
      ray, REACH, true, undefined, undefined, undefined, this.player.body,
    );
    if (hit) {
      const crate = this.crates?.byCollider(hit.collider.handle);
      if (crate) return { kind: 'crate', id: crate.id, daysLeft: this.crates!.daysLeft(crate.id) };
      const find = this.finds?.at(hit.collider.handle);
      if (find) return { kind: 'find', id: find.id, item: find.item };
      const sign = this.signAt?.(hit.collider.handle);
      if (sign) return { kind: 'sign', text: sign };
      const obj = this.vegetation.objectByColliderHandle(hit.collider.handle);
      if (obj && !obj.removed) {
        const rule = HARVEST_RULES[obj.kind];
        const big = obj.kind === 'rock' && obj.scale > BIG_ROCK_SCALE;
        // The required tool must be HELD (equipped), not just in the bag.
        const held = this.bus.state.player.equippedWeapon;
        const needs = big ? BIG_ROCK.tools : rule.requiresAny;
        const missing = needs && !(held && needs.includes(held)) ? needs[0] : undefined;
        return {
          kind: 'harvest',
          objectKind: obj.kind,
          objectId: obj.id,
          hits: this.bus.state.world.objectDamage[obj.id] ?? 0,
          hp: big ? BIG_ROCK.hp : rule.hp,
          missingItem: missing,
          big,
        };
      }
      const structureId = this.structures.structureIdByColliderHandle(hit.collider.handle);
      if (structureId) {
        const type = this.structures.typeOf(structureId);
        switch (type) {
          case 'campfire':
          case 'cookfire': {
            const s = this.bus.state;
            // Water boils in a fired clay pot or a tin can from the beach (a
            // bottle or hide skin would burn). The cooking fire has its own
            // iron pot, so it needs none.
            const pot = type === 'cookfire' || hasItem(s, 'clay_pot') || hasItem(s, 'tin_can');
            return {
              kind: 'campfire',
              id: structureId,
              canBoil: hasItem(s, 'container_water') && pot,
              needsPot: hasItem(s, 'container_water') && !pot,
              canCook: hasItem(s, 'meat_raw') || hasItem(s, 'fish_raw'),
              canFire: hasItem(s, 'clay_pot_raw'),
              canStew:
                pot && hasItem(s, 'meat_cooked') &&
                countItem(s, 'berries') >= 2 && hasItem(s, 'container_boiled'),
            };
          }
          case 'wall_door':
            return { kind: 'door', id: structureId, open: !!this.bus.state.world.doorOpen[structureId] };
          case 'chest':
            return { kind: 'chest', id: structureId };
          case 'bed':
          case 'tent':
            return { kind: 'bed', id: structureId };
          case 'garden_plot': {
            const s = this.bus.state;
            const plot = s.world.plots[structureId];
            // Seeds first; herb cuttings once Farming allows it.
            const canPlant = (Object.keys(CROPS) as ItemId[]).find(
              (c) => hasItem(s, c) && tradeLevel(s, 'farming') >= CROPS[c]!.level,
            ) ?? null;
            return {
              kind: 'garden', id: structureId, crop: plot?.crop ?? null,
              ready: !!plot && s.day - plot.plantedDay >= GROW_DAYS, canPlant,
            };
          }
          case 'fish_trap': {
            const last = this.bus.state.world.traps[structureId] ?? this.bus.state.day;
            return { kind: 'trap', id: structureId, fish: Math.min(TRAP_MAX_FISH, this.bus.state.day - last) };
          }
          case 'radio':
            return { kind: 'radio', id: structureId };
          case 'workbench':
          case 'drying_rack':
          case 'forge':
          case 'electronics_bench':
          case 'barricade':
            return {
              kind: 'station', id: structureId, station: this.structures.typeOf(structureId)!,
              damaged: (this.bus.state.world.structureDamage[structureId] ?? 0) > 0,
            };
          default:
            return {
              kind: 'piece',
              id: structureId,
              damaged: (this.bus.state.world.structureDamage[structureId] ?? 0) > 0,
            };
        }
      }
    }

    // No static object in reach — a raider, Hollow One or animal in the aim cone?
    const raider = this.raiders.findTarget(this.eye, this.dir);
    if (raider) return { kind: 'raider', id: raider.id };
    const hollow = this.hollows.findTarget(this.eye, this.dir);
    if (hollow) return { kind: 'hollow', id: hollow.id };
    const animal = this.animals.findTarget(this.eye, this.dir);
    if (animal) return { kind: 'animal', id: animal.id, animal: animal.kind };

    // Drinkable fresh water nearby? (Sea is salt water.)
    const [px, , pz] = this.bus.state.player.pos;
    const lakeDist = Math.hypot(px - this.terrain.lakeCenter.x, pz - this.terrain.lakeCenter.y);
    // A held rod fishes the lake or the sea in front of you.
    if (this.bus.state.player.equippedWeapon === 'fishing_rod' && this.player.pitch > -1.0 && this.fishing?.findWater(px, pz, this.dir)) {
      return { kind: 'fish', phase: 'idle' };
    }
    if (lakeDist < this.terrain.lakeRadius + 2.5 && this.player.pitch < -0.25) {
      // Looking steeply down at the bank: dig clay.
      if (this.player.pitch < -1.0) return { kind: 'dig' };
      // An empty container takes priority over risky hand-drinking.
      if (hasItem(this.bus.state, 'container_empty')) return { kind: 'fill' };
      return { kind: 'drink' };
    }
    return null;
  }

  private harvest(objectId: string, kind: WorldObjectKind, big: boolean): void {
    // A held pickaxe breaks rock faster (iron fastest) and gives double stone.
    // An iron axe fells trees in half the swings. A big rock needs a pickaxe
    // or an axe; the axe takes more swings and gets less stone out.
    const held = this.bus.state.player.equippedWeapon;
    const pick = kind === 'rock' && !!held && PICKAXES.includes(held);
    // A held sickle cuts a bush for more than grabbing it by hand.
    const sickle = kind === 'bush' && held === 'sickle_stone';
    if (big && !(held && BIG_ROCK.tools.includes(held))) return;
    const damage = pick ? toolPower(held) : (kind === 'tree' || big) && held === 'axe_iron' ? 2 : 1;
    this.bus.dispatch({ type: 'DAMAGE_WORLD_OBJECT', objectId, damage });
    const rule = HARVEST_RULES[kind];
    if ((this.bus.state.world.objectDamage[objectId] ?? 0) >= (big ? BIG_ROCK.hp : rule.hp)) {
      if (big) {
        const count = !pick ? BIG_ROCK.stone.axe
          : held === 'pickaxe_iron' ? BIG_ROCK.stone.pickaxe_iron : BIG_ROCK.stone.pickaxe_stone;
        this.bus.dispatch({ type: 'ADD_ITEM', itemId: 'stone', count });
      } else {
        for (const drop of sickle ? SICKLE_BUSH.loot : rule.loot) {
          this.bus.dispatch({ type: 'ADD_ITEM', itemId: drop.itemId, count: pick ? drop.count * 2 : drop.count });
        }
      }
      // Chopping a tree sometimes yields a lump of sticky resin.
      if (kind === 'tree' && Math.random() < 0.6) {
        this.bus.dispatch({ type: 'ADD_ITEM', itemId: 'resin', count: 1 });
      }
      // Rock split with a pickaxe can show a seam of iron ore.
      if (pick && Math.random() < (held === 'pickaxe_iron' ? 0.8 : 0.5)) {
        this.bus.dispatch({ type: 'ADD_ITEM', itemId: 'iron_ore', count: 1 + (Math.random() < 0.4 ? 1 : 0) });
      }
      // Bushes often hide useful herbs.
      if (kind === 'bush' && Math.random() < (sickle ? SICKLE_BUSH.herbChance : 0.4)) {
        this.bus.dispatch({ type: 'ADD_ITEM', itemId: 'herbs', count: 1 });
      }
      if (kind === 'junk') this.salvage();
      this.bus.dispatch({ type: 'REMOVE_WORLD_OBJECT', objectId });
    }
  }

  /** Extra finds in a junk pile, and now and then a manual worth reading. */
  private salvage(): void {
    for (const s of SALVAGE) {
      if (Math.random() >= s.chance) continue;
      const count = s.min + Math.floor(Math.random() * (s.max - s.min + 1));
      this.bus.dispatch({ type: 'ADD_ITEM', itemId: s.itemId, count });
    }
    this.bus.dispatch({ type: 'GAIN_TRADE_XP', trade: 'electronics', amount: PRACTICE_XP.salvage });
    if (Math.random() < MANUAL_CHANCE) {
      const pool = TRADES.filter((t) => t !== 'survival');
      const trade: TradeId = pool[Math.floor(Math.random() * pool.length)];
      this.bus.dispatch({ type: 'READ_MANUAL', trade });
      this.onNotify?.(STRINGS.toasts.manual.replace('{trade}', STRINGS.trades.names[trade]));
    }
  }

  private weaponDamage(): number {
    // You hit with what you HOLD: only the equipped weapon counts (bare
    // hands otherwise), scaled by the level perk.
    const equipped = this.bus.state.player.equippedWeapon;
    const w =
      equipped && hasItem(this.bus.state, equipped)
        ? WEAPON_DAMAGE.find((e) => e.itemId === equipped)
        : undefined;
    const base = w ? w.damage : BARE_HANDS_DAMAGE;
    return Math.round(base * meleeBonus(this.bus.state.progress.level));
  }

  private drink(): void {
    // Raw lake water quenches, but bare-hands drinking risks sickness —
    // the boiled-container route is the safe one. (Client-side roll for now;
    // an authoritative server would own this in co-op.)
    this.bus.dispatch({ type: 'MODIFY_STATS', thirst: DRINK_THIRST });
    this.bus.dispatch({ type: 'NOTE', counter: 'drink' });
    if (Math.random() < RAW_WATER_SICK_CHANCE) {
      this.bus.dispatch({ type: 'MODIFY_STATS', health: SICK_HEALTH_HIT });
      this.onNotify?.(STRINGS.toasts.sick);
    }
  }

  private consumeHotbarKeys(): void {
    const hotbar = getHotbarStacks(this.bus.state);
    for (let i = 0; i < 8; i++) {
      if (!this.input.consumeKey(`Digit${i + 1}`)) continue;
      const slot = hotbar[i];
      if (!slot) continue;
      const def = ITEM_DEFS[slot.itemId];
      if (def.placeable) {
        this.onPlaceRequest?.(slot.itemId);
        continue;
      }
      if (isEquippable(slot.itemId)) {
        // Toggle equip, with confirmation of what's now in hand.
        const next = this.bus.state.player.equippedWeapon === slot.itemId ? null : slot.itemId;
        this.bus.dispatch({ type: 'EQUIP', itemId: next });
        // The HUD's equipment panel and item name already show what is held.
        if (!next) this.onNotify?.(STRINGS.toasts.handsEmpty);
        continue;
      }
      const c = def.consumable;
      if (!c) continue;
      // Medicine skill makes every heal stronger.
      const heal = Math.round((c.health ?? 0) * healFactor(this.bus.state));
      this.bus.dispatch({
        type: 'MODIFY_STATS',
        hunger: c.hunger ?? 0,
        thirst: c.thirst ?? 0,
        energy: c.energy ?? 0,
        health: heal,
      });
      if (heal > 0) this.bus.dispatch({ type: 'GAIN_TRADE_XP', trade: 'medicine', amount: PRACTICE_XP.heal });
      if ((c.thirst ?? 0) > 0) this.bus.dispatch({ type: 'NOTE', counter: 'drink' });
      if (HOT_FOODS.has(slot.itemId)) this.bus.dispatch({ type: 'NOTE', counter: 'eat_hot' });
      this.bus.dispatch({ type: 'REMOVE_ITEM', itemId: slot.itemId, count: 1 });
      if (c.returnsItem) this.bus.dispatch({ type: 'ADD_ITEM', itemId: c.returnsItem, count: 1 });
      if (c.sickChance && Math.random() < c.sickChance) {
        this.bus.dispatch({ type: 'MODIFY_STATS', health: SICK_HEALTH_HIT });
        this.onNotify?.(STRINGS.toasts.sick);
      }
    }
  }
}
