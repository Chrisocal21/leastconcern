/**
 * Recipe definitions + matching for the backpack tarp.
 * A recipe crafts when the items placed in the tarp's center form EXACTLY
 * its ingredient multiset (a silent combo game: no hints for partial mixes).
 *
 * Every recipe belongs to a trade (survival, cooking, carpentry...) and asks
 * for a level in it. Some are made only near a workspace: a campfire, a
 * workbench, a drying rack, a forge or an electronics bench. Workspaces are
 * placed kits; standing within STATION_RADIUS of one while the tarp is open
 * unlocks its recipes. No two recipes share an ingredient mix.
 */
import type { GameState, InventorySlot, PlacedObjectType } from '../core/GameState';
import { HOTBAR_SLOTS, INVENTORY_SLOTS } from '../core/GameState';
import { ITEM_DEFS, isHotbarItem, type ItemId } from './items';
import { tradeLevel, type TradeId } from './trades';

/** Places that unlock recipes. 'fire' is any campfire. */
export type StationId = 'fire' | 'workbench' | 'drying_rack' | 'forge' | 'electronics_bench';

const STATION_OF: Partial<Record<PlacedObjectType, StationId>> = {
  campfire: 'fire',
  workbench: 'workbench',
  drying_rack: 'drying_rack',
  forge: 'forge',
  electronics_bench: 'electronics_bench',
  cookfire: 'fire',
};

/** How close (meters) the player must stand to a workspace to use it. */
export const STATION_RADIUS = 4.5;

export interface Recipe {
  id: string;
  ingredients: Array<{ itemId: ItemId; count: number; tool?: boolean }>;
  result: { itemId: ItemId; count: number };
  trade: TradeId;
  /** Trade level needed (1 = anyone). */
  level: number;
  /** Workspace that must be nearby; absent = tarp anywhere. */
  station?: StationId;
  /** Trade XP for each craft. Defaults to 6 + 4 × level. */
  xp?: number;
}

type I = Recipe['ingredients'];
const r = (
  id: string, ingredients: I, result: ItemId, count: number,
  trade: TradeId, level = 1, station?: StationId,
): Recipe => ({ id, ingredients, result: { itemId: result, count }, trade, level, station });
const n = (itemId: ItemId, count = 1) => ({ itemId, count });
const tool = (itemId: ItemId) => ({ itemId, count: 1, tool: true });

export const RECIPES: Recipe[] = [
  // ---- Survival: the tarp basics everyone can try ----
  r('rope', [n('fiber', 3)], 'rope', 1, 'survival'),
  r('sharp_stone', [n('stone', 2)], 'sharp_stone', 1, 'survival'),
  r('axe_stone', [n('stick'), n('sharp_stone'), n('rope')], 'axe_stone', 1, 'survival'),
  r('campfire_kit', [n('stick', 3), n('stone', 3)], 'campfire_kit', 1, 'survival'),
  r('container', [n('hide', 2), n('fiber', 2)], 'container_empty', 1, 'survival'),
  r('club_wood', [n('log'), n('fiber', 2)], 'club_wood', 1, 'survival'),
  r('bow_wood', [n('stick', 2), n('rope', 2)], 'bow_wood', 1, 'survival'),
  r('arrows', [n('stick'), n('stone'), n('fiber')], 'arrow', 10, 'survival'), // a bundle of 10 per craft (Chris, Dec 26; was 3)
  r('hide_vest', [n('hide', 4), n('rope', 2), tool('bone_needle')], 'hide_vest', 1, 'survival'),
  r('hide_helmet', [n('hide', 2), n('rope'), tool('bone_needle')], 'hide_helmet', 1, 'survival'),
  r('knife_stone', [n('stick'), n('sharp_stone'), n('fiber')], 'knife_stone', 1, 'survival'),
  r('torch', [n('stick'), n('fiber', 2)], 'torch', 1, 'survival'),
  r('pickaxe_stone', [n('stick', 2), n('sharp_stone', 2), n('rope')], 'pickaxe_stone', 1, 'survival'),
  // Stone chips set along a curved stick and lashed, like the oldest farm sickles.
  r('sickle_stone', [n('stick'), n('sharp_stone', 2), n('fiber', 2)], 'sickle_stone', 1, 'survival'),
  r('spear_wood', [n('stick', 2), n('sharp_stone'), n('fiber', 2)], 'spear_wood', 1, 'survival'),
  r('bone_needle', [n('bone')], 'bone_needle', 1, 'survival'),
  r('shield_wood', [n('log', 2), n('hide'), n('rope')], 'shield_wood', 1, 'survival'),
  r('leather', [n('hide', 2)], 'leather', 1, 'survival', 2, 'drying_rack'),
  r('leather_vest', [n('leather', 3), n('rope', 2), tool('bone_needle')], 'leather_vest', 1, 'survival', 3, 'workbench'),

  // ---- Cooking ----
  r('clay_pot_raw', [n('clay', 3)], 'clay_pot_raw', 1, 'cooking'),
  r('drying_rack_kit', [n('stick', 6), n('rope', 2)], 'drying_rack_kit', 1, 'cooking'),
  r('jerky', [n('meat_raw', 2)], 'jerky', 2, 'cooking', 2, 'drying_rack'),
  r('dried_fish', [n('fish_raw', 2)], 'dried_fish', 2, 'cooking', 2, 'drying_rack'),
  r('fish_stew', [n('fish_cooked'), n('herbs'), n('container_boiled'), tool('clay_pot')], 'stew', 1, 'cooking', 2, 'fire'),
  r('hearty_meal', [n('meat_cooked'), n('herbs'), n('berries', 2)], 'hearty_meal', 1, 'cooking', 3, 'fire'),
  // Baked potatoes now cook on the fire over time (survival/fire.ts), not as a recipe.
  // A campfire kit with two iron ingots: the tripod, pot and grate come with it.
  r('cookfire_kit', [n('stick', 3), n('stone', 3), n('iron_ingot', 2)], 'cookfire_kit', 1, 'cooking', 2, 'workbench'),

  // ---- Medicine ----
  r('bandage', [n('fiber', 3), n('resin')], 'bandage', 1, 'medicine'),
  r('herbal_salve', [n('herbs', 2), n('resin')], 'herbal_salve', 1, 'medicine'),
  r('herbal_tea', [n('herbs'), n('container_boiled')], 'herbal_tea', 1, 'medicine', 1, 'fire'),
  r('cloth_bandage', [n('cloth', 2), n('resin')], 'cloth_bandage', 1, 'medicine', 2),
  r('medkit', [n('cloth_bandage', 2), n('herbal_salve'), n('cloth')], 'medkit', 1, 'medicine', 3, 'workbench'),

  // ---- Farming ----
  r('berry_seeds', [n('berries', 3)], 'berry_seeds', 2, 'farming'),
  r('garden_plot_kit', [n('log', 2), n('stick', 2), n('clay', 2)], 'garden_plot_kit', 1, 'farming'),

  // ---- Fishing ----
  r('fish_hook', [n('bone'), n('fiber')], 'fish_hook', 1, 'fishing'),
  r('fishing_rod', [n('stick', 2), n('rope'), n('fish_hook')], 'fishing_rod', 1, 'fishing'),
  r('fish_trap_kit', [n('stick', 6), n('fiber', 4)], 'fish_trap_kit', 1, 'fishing', 2, 'workbench'),

  // ---- Carpentry ----
  r('workbench_kit', [n('log', 4), n('rope', 2), n('sharp_stone', 2)], 'workbench_kit', 1, 'carpentry'),
  r('hammer_stone', [n('stick'), n('stone'), n('rope')], 'hammer_stone', 1, 'carpentry'),
  r('plank', [n('log'), tool('axe_stone')], 'plank', 2, 'carpentry', 1, 'workbench'),
  r('plank_iron', [n('log'), tool('axe_iron')], 'plank', 4, 'carpentry', 2, 'workbench'),
  r('repair_kit', [n('plank', 2), n('nails', 4), tool('hammer_stone')], 'repair_kit', 1, 'carpentry', 2, 'workbench'),
  r('barricade_kit', [n('log', 2), n('stick', 6), n('rope', 2)], 'barricade_kit', 1, 'carpentry', 2, 'workbench'),
  r('electronics_bench_kit', [n('plank', 4), n('nails', 6)], 'electronics_bench_kit', 1, 'carpentry', 3, 'workbench'),
  r('tent_kit', [n('cloth', 3), n('stick', 4), n('rope', 2)], 'tent_kit', 1, 'carpentry', 2, 'workbench'),

  // ---- Metalwork ----
  r('forge_kit', [n('stone', 6), n('clay', 4)], 'forge_kit', 1, 'metalwork'),
  r('charcoal', [n('log', 2)], 'charcoal', 3, 'metalwork', 1, 'fire'),
  r('iron_ingot', [n('iron_ore', 2), n('charcoal')], 'iron_ingot', 1, 'metalwork', 1, 'forge'),
  r('ingot_scrap', [n('scrap_metal', 3), n('charcoal')], 'iron_ingot', 1, 'metalwork', 1, 'forge'),
  r('nails', [n('iron_ingot')], 'nails', 8, 'metalwork', 1, 'forge'),
  r('axe_iron', [n('iron_ingot', 2), n('stick'), n('rope')], 'axe_iron', 1, 'metalwork', 2, 'forge'),
  r('knife_iron', [n('iron_ingot'), n('stick'), n('leather')], 'knife_iron', 1, 'metalwork', 2, 'forge'),
  r('pickaxe_iron', [n('iron_ingot', 3), n('stick'), n('rope')], 'pickaxe_iron', 1, 'metalwork', 3, 'forge'),
  r('machete', [n('iron_ingot', 2), n('stick'), n('leather')], 'machete', 1, 'metalwork', 3, 'forge'),

  // ---- Electronics ----
  r('solder_kit', [n('scrap_metal'), n('copper_wire'), n('battery')], 'solder_kit', 1, 'electronics', 1, 'electronics_bench'),
  r('battery_bank', [n('battery', 3), n('copper_wire', 2), tool('solder_kit')], 'battery_bank', 1, 'electronics', 2, 'electronics_bench'),
  r('antenna', [n('scrap_metal', 3), n('copper_wire', 2)], 'antenna', 1, 'electronics', 2, 'electronics_bench'),
  r('radio_kit', [n('circuit_board', 2), n('copper_wire', 2), n('battery_bank'), n('antenna'), tool('solder_kit')], 'radio_kit', 1, 'electronics', 3, 'electronics_bench'),

  // ---- Boats ----
  r('raft', [n('log', 6), n('rope', 4)], 'raft', 1, 'boats', 1, 'workbench'),
  r('paddle', [n('plank'), n('stick')], 'paddle', 1, 'boats', 1, 'workbench'),
  r('sail', [n('cloth', 4), n('stick', 2), n('rope', 2)], 'sail', 1, 'boats', 2, 'workbench'),
];

export function recipeXp(recipe: Recipe): number {
  return recipe.xp ?? 6 + 4 * recipe.level;
}

function toCounts(items: ItemId[]): Map<ItemId, number> {
  const counts = new Map<ItemId, number>();
  for (const id of items) counts.set(id, (counts.get(id) ?? 0) + 1);
  return counts;
}

/** Exact multiset match → the recipe the mix makes, else null. */
export function matchRecipe(centerItems: ItemId[]): Recipe | null {
  const counts = toCounts(centerItems);
  outer: for (const recipe of RECIPES) {
    if (recipe.ingredients.length !== counts.size) continue;
    for (const ing of recipe.ingredients) {
      if (counts.get(ing.itemId) !== ing.count) continue outer;
    }
    return recipe;
  }
  return null;
}

/** Workspaces within reach of the player right now. */
export function stationsNear(state: GameState): Set<StationId> {
  const [px, py, pz] = state.player.pos;
  const out = new Set<StationId>();
  for (const o of state.world.placedObjects) {
    const s = STATION_OF[o.type];
    if (!s || out.has(s)) continue;
    // A fire that has gone out cooks nothing.
    if (s === 'fire' && !((state.world.fires[o.id]?.fuel ?? 0) > 0)) continue;
    if (Math.hypot(o.pos[0] - px, o.pos[2] - pz) <= STATION_RADIUS && Math.abs(o.pos[1] - py) < 3) out.add(s);
  }
  return out;
}

/** Why a matched recipe cannot be made here and now, or null when it can. */
export function craftBlocker(
  state: GameState, recipe: Recipe,
):
  | { kind: 'level'; trade: TradeId; level: number }
  | { kind: 'station'; station: StationId }
  | { kind: 'full' }
  | null {
  if (tradeLevel(state, recipe.trade) < recipe.level) {
    return { kind: 'level', trade: recipe.trade, level: recipe.level };
  }
  if (recipe.station && !stationsNear(state).has(recipe.station)) {
    return { kind: 'station', station: recipe.station };
  }
  if (!resultFits(state, recipe)) return { kind: 'full' };
  return null;
}

/**
 * Would the result fit in the bag once the ingredients are used up? Without
 * this check a craft ate the ingredients and the result was thrown away
 * (a second stone axe, rope past a full stack).
 */
export function resultFits(state: GameState, recipe: Recipe): boolean {
  const used = (id: ItemId): number => recipe.ingredients
    .reduce((n, ing) => (!ing.tool && ing.itemId === id ? n + ing.count : n), 0);
  const { itemId, count } = recipe.result;
  const left = countItem(state, itemId) - used(itemId);
  if (left + count > ITEM_DEFS[itemId].stack) return false;
  if (left > 0) return true; // its slot is already there
  const slotsAfter = state.inventory.filter((s) => s.count - used(s.itemId) > 0).length;
  return slotsAfter < INVENTORY_SLOTS;
}

/** The hotbar view: first usable stacks from the bag, in bag order. */
export function getHotbarStacks(state: GameState): InventorySlot[] {
  return state.inventory.filter((slot) => isHotbarItem(slot.itemId)).slice(0, HOTBAR_SLOTS);
}

export function canAfford(state: GameState, cost: Array<{ itemId: ItemId; count: number }>): boolean {
  return cost.every((c) => countItem(state, c.itemId) >= c.count);
}

export function countItem(state: GameState, itemId: ItemId): number {
  return state.inventory.reduce((sum, slot) => (slot.itemId === itemId ? sum + slot.count : sum), 0);
}

export function hasItem(state: GameState, itemId: ItemId): boolean {
  return countItem(state, itemId) > 0;
}

export function hasAny(state: GameState, itemIds: ItemId[]): boolean {
  return itemIds.some((id) => hasItem(state, id));
}
