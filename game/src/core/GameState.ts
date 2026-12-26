/**
 * Central serializable game state. Everything that must survive a save/load
 * lives here — never Three.js or Rapier objects. Meshes and colliders are
 * recreated from this state (+ the world seed) on load.
 */
import type { ItemId } from '../survival/items';
import type { TradeId } from '../survival/trades';
import type { FireState } from '../survival/fire';

export interface PlayerState {
  pos: [number, number, number];
  yaw: number;
  pitch: number;
  /** Weapon toggled active from the hotbar; null = auto-best when attacking. */
  equippedWeapon: ItemId | null;
}

export interface SurvivalStats {
  /** All 0–100. At 0 hunger/thirst, health starts draining. */
  health: number;
  hunger: number;
  thirst: number;
  energy: number;
}

export interface InventorySlot {
  itemId: ItemId;
  count: number;
}

export type PlacedObjectType =
  | 'campfire'
  | 'foundation'
  | 'wall'
  | 'wall_door'
  | 'wall_window'
  | 'roof'
  | 'floor'
  | 'stairs'
  | 'chest'
  | 'bed'
  // Workspaces and placeables from kits (trades pass).
  | 'garden_plot'
  | 'workbench'
  | 'drying_rack'
  | 'forge'
  | 'fish_trap'
  | 'barricade'
  | 'electronics_bench'
  | 'radio'
  | 'tent'
  /** A campfire with an iron tripod, pot and grate: cooks and boils without a clay pot. */
  | 'cookfire';

/** Everything that burns: a campfire, or a cooking fire (a campfire with an iron rig). */
export const FIRE_TYPES: PlacedObjectType[] = ['campfire', 'cookfire'];

export interface PlacedObject {
  id: string;
  type: PlacedObjectType;
  pos: [number, number, number];
  rotY: number;
}

export interface WorldState {
  /** IDs of world objects (trees/rocks/bushes) that no longer exist. */
  removedObjectIds: string[];
  /** Accumulated harvest damage per object ID (partial chops). */
  objectDamage: Record<string, number>;
  /** Player-built structures (campfires now; Phase 3 buildings later). */
  placedObjects: PlacedObject[];
  /** Monotonic counter so placed-object IDs stay unique across removals. */
  nextPlacedId: number;
  /** Open/closed state per wall_door ID (absent = closed). */
  doorOpen: Record<string, boolean>;
  /** Chest contents per chest ID. */
  containers: Record<string, InventorySlot[]>;
  /** Accumulated raid damage per placed-structure ID. */
  structureDamage: Record<string, number>;
  /** Day a bush was harvested — bushes regrow BUSH_REGROW_DAYS later. */
  removedAtDay: Record<string, number>;
  /** What grows in each garden plot, and the day it was planted. */
  plots: Record<string, { crop: ItemId; plantedDay: number }>;
  /** Day each fish trap was last emptied (it fills one fish a day, up to 3). */
  traps: Record<string, number>;
  /** Supply case id → day it was last opened (world/lootCrates.ts). */
  crates: Record<string, number>;
  /** Each fire's wood, pot, cooking stacks and ready food (survival/fire.ts). */
  fires: Record<string, FireState>;
}

export interface ProgressState {
  /** XP toward the NEXT level (resets on level-up). */
  xp: number;
  level: number;
  /** Lifetime event counters (trees chopped, kills...) — quests read these. */
  counters: Record<string, number>;
  completedQuests: string[];
}

export interface LoreState {
  /** Finding IDs the player has collected (Phase 6). Drives Hollow One escalation. */
  collectedFindings: string[];
}

export interface GameState {
  version: 1;
  seed: number;
  /** Days survived, starting at 1. */
  day: number;
  /** 0..1 — 0 = 06:00 (sunrise), 0.25 = noon, 0.5 = 18:00, 0.75 = midnight. */
  timeOfDay: number;
  player: PlayerState;
  /** Respawn point (beach), set once at world creation. */
  spawn: [number, number, number];
  survival: SurvivalStats;
  /** Hotbar-sized inventory for Phase 2 v1 (the Σακίδιο expands this later). */
  inventory: InventorySlot[];
  world: WorldState;
  lore: LoreState;
  progress: ProgressState;
  /** Knowledge the player has learned (recipe ids etc). Present = known. */
  knowledge: Record<string, { uses: number; fromManual?: boolean }>;
  /** Every item id the player has ever held. Recipes made only of these show in the book as "not made yet". */
  seen: Record<string, true>;
  /** Trade XP (survival, cooking, carpentry...). Level comes from XP. */
  trades: Partial<Record<TradeId, number>>;
  /** Story stage index (survival/story.ts STAGES) and finished beat ids. */
  story: { stage: number; done: string[] };
  /** Tutorial key tips the player has already learned (ui/tutorial.ts). */
  tutorial: string[];
  /** Fish caught by kind: how many, and the heaviest in kg (player/fishing.ts). */
  fishLog: Record<string, { n: number; best: number }>;
  /** The latest catches, newest first, with what was used (ui/journal.ts fish log). */
  fishCatches: FishCatch[];
}

/** One catch in the fish log: what, where, when, and the gear used. */
export interface FishCatch {
  species: string;
  kg: number;
  water: 'lake' | 'sea';
  day: number;
  night: boolean;
  rod: ItemId;
  /** Bait item used, or null for a bare hook (no bait exists yet). */
  bait: ItemId | null;
}

/** How many catches the fish log keeps. */
export const FISH_CATCHES_KEPT = 12;

/** Total bag capacity (materials & everything — shown on the Σακίδιο cloth). */
export const INVENTORY_SLOTS = 32;
/** Hotbar slots — a FILTERED view of the bag: only usable items claim one. */
export const HOTBAR_SLOTS = 8;
export const CONTAINER_SLOTS = 12;

export function createInitialState(seed: number): GameState {
  return {
    version: 1,
    seed,
    day: 1,
    timeOfDay: 0.08, // early morning
    player: { pos: [0, 5, 0], yaw: 0, pitch: 0, equippedWeapon: null },
    spawn: [0, 5, 0],
    survival: { health: 100, hunger: 100, thirst: 100, energy: 100 },
    inventory: [],
    world: {
      removedObjectIds: [],
      objectDamage: {},
      placedObjects: [],
      nextPlacedId: 1,
      doorOpen: {},
      containers: {},
      structureDamage: {},
      removedAtDay: {},
      plots: {},
      traps: {},
      crates: {},
      fires: {},
    },
    lore: { collectedFindings: [] },
    progress: { xp: 0, level: 1, counters: { day: 1 }, completedQuests: [] },
    knowledge: {},
    seen: {},
    trades: {},
    story: { stage: 0, done: [] },
    tutorial: [],
    fishLog: {},
    fishCatches: [],
  };
}

/** Night begins ~19:10 (timeOfDay 0 = 06:00). Sleep & Hollow Ones key off this. */
export const NIGHT_START = 0.54;

/** Harvested bushes regrow after this many days (fiber/berries stay renewable). */
export const BUSH_REGROW_DAYS = 3;

/** Every Nth night is a raid night: raiders come for the base (enemies/raiders.ts). */
export const RAID_NIGHT_INTERVAL = 5;

export function isNight(state: GameState): boolean {
  return state.timeOfDay >= NIGHT_START;
}
