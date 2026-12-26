/**
 * Fires that burn wood and cook over time (Chris, Dec 26: "more than just
 * instant ... an inventory to throw things into like wood for burning and
 * food to cook in stacks").
 *
 * Each placed fire keeps, in the save:
 *   fuel  seconds of wood left. At 0 the fire is out: no light, no warmth,
 *         wolves stop keeping away. More wood lights it again.
 *   pot   a tin can or clay pot set in the stones, for boiling water.
 *         The cooking fire has its own iron pot.
 *   cook  up to three stacks, all cooking at once, one piece at a time.
 *   done  what is cooked, waiting to be taken.
 *
 * Pure rules on GameState. The reducer (core/actions.ts) calls them and the
 * fire panel (ui/firePanel.ts) shows them. Times are real seconds, the same
 * clock as ADVANCE_TIME: a game hour is 50 of them.
 */
import { INVENTORY_SLOTS, type GameState, type InventorySlot } from '../core/GameState';
import { ITEM_DEFS, type ItemId } from './items';

export interface CookSlot {
  itemId: ItemId;
  count: number;
  /** Seconds the piece at the front of the stack has cooked. */
  progress: number;
}

export interface FireState {
  fuel: number;
  pot: ItemId | null;
  cook: CookSlot[];
  done: InventorySlot[];
}

/** A new fire is lit with the sticks of its kit: about three game hours. */
export const FIRE_START_FUEL = 150;
/** The most wood a fire holds: about twelve game hours, a whole night. */
export const FIRE_MAX_FUEL = 600;
/** Seconds of burning each piece of wood gives. */
export const FUEL_SECONDS: Partial<Record<ItemId, number>> = { stick: 40, log: 150 };
/** Things that boil water: set one in the fire's pot place. */
export const POTS: ItemId[] = ['tin_can', 'clay_pot'];
export const COOK_SLOTS = 3;
export const DONE_SLOTS = 4;

export interface CookRule {
  into: ItemId;
  /** Seconds for one piece. */
  seconds: number;
  /** Water boils only with a pot at the fire. */
  needsPot?: boolean;
  /** Cooking XP for each finished piece. */
  xp: 'cook' | 'boil' | null;
}

/** What the fire changes, and how long one piece takes. */
export const COOKS: Partial<Record<ItemId, CookRule>> = {
  meat_raw: { into: 'meat_cooked', seconds: 30, xp: 'cook' },
  fish_raw: { into: 'fish_cooked', seconds: 20, xp: 'cook' },
  potato: { into: 'potato_baked', seconds: 25, xp: 'cook' },
  container_water: { into: 'container_boiled', seconds: 25, needsPot: true, xp: 'boil' },
  clay_pot_raw: { into: 'clay_pot', seconds: 60, xp: null },
};

export function newFire(): FireState {
  return { fuel: FIRE_START_FUEL, pot: null, cook: [], done: [] };
}

export function fireLit(state: GameState, id: string): boolean {
  return (state.world.fires[id]?.fuel ?? 0) > 0;
}

/** A pot in the stones, or the cooking fire's own iron one. */
export function fireHasPot(state: GameState, id: string): boolean {
  if (state.world.fires[id]?.pot) return true;
  return state.world.placedObjects.some((o) => o.id === id && o.type === 'cookfire');
}

/** How many of an item still fit in the bag (one slot per item type). */
export function bagRoom(state: GameState, itemId: ItemId): number {
  const slot = state.inventory.find((s) => s.itemId === itemId);
  if (slot) return ITEM_DEFS[itemId].stack - slot.count;
  return state.inventory.length < INVENTORY_SLOTS ? ITEM_DEFS[itemId].stack : 0;
}

/** Room for one more cooked piece of this kind on the ready side. */
function doneRoom(fire: FireState, itemId: ItemId): boolean {
  const slot = fire.done.find((s) => s.itemId === itemId);
  if (slot) return slot.count < ITEM_DEFS[itemId].stack;
  return fire.done.length < DONE_SLOTS;
}

function addDone(fire: FireState, itemId: ItemId): void {
  const slot = fire.done.find((s) => s.itemId === itemId);
  if (slot) slot.count += 1;
  else fire.done.push({ itemId, count: 1 });
}

/**
 * Burn every fire for `seconds` and cook what sits on the lit ones. Works for
 * one game tick or a whole night's sleep. Returns the raw items that finished
 * cooking, one entry per piece, so the reducer can give the XP.
 */
export function tickFires(state: GameState, seconds: number): ItemId[] {
  const finished: ItemId[] = [];
  for (const [id, fire] of Object.entries(state.world.fires)) {
    if (fire.fuel <= 0) continue;
    const burn = Math.min(seconds, fire.fuel);
    fire.fuel = Math.max(0, fire.fuel - burn);
    if (fire.fuel < 1e-6) fire.fuel = 0;
    if (fire.cook.length === 0) continue;
    const pot = fireHasPot(state, id);
    for (const slot of [...fire.cook]) {
      const rule = COOKS[slot.itemId];
      if (!rule || (rule.needsPot && !pot)) continue;
      slot.progress += burn;
      while (slot.count > 0 && slot.progress >= rule.seconds) {
        // The ready side is full: the piece waits, done, until something is taken.
        if (!doneRoom(fire, rule.into)) {
          slot.progress = rule.seconds;
          break;
        }
        addDone(fire, rule.into);
        slot.progress -= rule.seconds;
        slot.count -= 1;
        finished.push(slot.itemId);
      }
      if (slot.count === 0) fire.cook.splice(fire.cook.indexOf(slot), 1);
    }
  }
  return finished;
}

/** Why a cooking stack is not moving right now, or null when it is. */
export function cookWait(state: GameState, id: string, slot: CookSlot): 'fire' | 'pot' | 'full' | null {
  const fire = state.world.fires[id];
  const rule = COOKS[slot.itemId];
  if (!fire || !rule) return null;
  if (fire.fuel <= 0) return 'fire';
  if (rule.needsPot && !fireHasPot(state, id)) return 'pot';
  if (slot.progress >= rule.seconds && !doneRoom(fire, rule.into)) return 'full';
  return null;
}
