/**
 * Item definitions (data only — display names live in the locale files, i18n/).
 * Phase 2 v1: raw materials + berries. Tools arrive with crafting.
 */
export type ItemId =
  | 'log' | 'stick' | 'stone' | 'berries' | 'fiber' | 'rope' | 'axe_stone'
  | 'campfire_kit' | 'container_empty' | 'container_water' | 'container_boiled'
  | 'meat_raw' | 'meat_cooked' | 'hide' | 'club_wood' | 'bow_wood' | 'arrow'
  | 'bandage' | 'hide_vest' | 'hide_helmet' | 'knife_stone' | 'torch' | 'shield_wood'
  | 'pickaxe_stone' | 'spear_wood' | 'sickle_stone'
  | 'clay' | 'resin' | 'bone' | 'clay_pot_raw' | 'clay_pot' | 'tin_can' | 'stew' | 'fish_hook' | 'bone_needle' | 'sharp_stone'
  // Trades pass (Dec 22, 2026): food, medicine, metal, salvage, tools, workspaces.
  | 'herbs' | 'berry_seeds' | 'fish_raw' | 'fish_cooked' | 'dried_fish' | 'jerky' | 'hearty_meal'
  | 'herbal_tea' | 'herbal_salve' | 'cloth_bandage' | 'medkit'
  | 'charcoal' | 'iron_ore' | 'iron_ingot' | 'nails' | 'plank'
  | 'scrap_metal' | 'cloth' | 'copper_wire' | 'circuit_board' | 'battery'
  | 'battery_bank' | 'antenna' | 'solder_kit' | 'leather' | 'leather_vest'
  | 'hammer_stone' | 'fishing_rod' | 'axe_iron' | 'pickaxe_iron' | 'knife_iron' | 'machete'
  | 'repair_kit' | 'raft' | 'paddle' | 'sail'
  | 'garden_plot_kit' | 'workbench_kit' | 'drying_rack_kit' | 'forge_kit' | 'fish_trap_kit'
  | 'barricade_kit' | 'electronics_bench_kit' | 'radio_kit'
  // Workbench kits (Dec 25, 2026)
  | 'tent_kit' | 'cookfire_kit'
  // Found in supply cases, factory-made (Dec 25, 2026)
  | 'bow_recurve' | 'arrow_sport'
  // Garden crops (Dec 25, 2026)
  | 'carrot' | 'potato' | 'potato_baked';

/** Placed things a kit item turns into (campfire plus the workspaces). */
export type KitPlaceable =
  | 'campfire' | 'garden_plot' | 'workbench' | 'drying_rack' | 'forge' | 'fish_trap'
  | 'barricade' | 'electronics_bench' | 'radio' | 'tent' | 'cookfire';

export interface ItemDef {
  id: ItemId;
  /** Max units per inventory slot. */
  stack: number;
  /** If set, the item can be consumed from the hotbar (number keys). */
  consumable?: {
    hunger?: number;
    thirst?: number;
    energy?: number;
    /** Restores health (bandage). */
    health?: number;
    /** Probability of getting sick (health hit) — raw lake water. */
    sickChance?: number;
    /** Item left behind after consuming (drained container). */
    returnsItem?: ItemId;
  };
  /** Hotbar key starts placement mode for this structure instead of consuming. */
  placeable?: KitPlaceable;
  /**
   * Passive armor: incoming enemy damage is multiplied by this factor while
   * the item is carried (0.75 = −25%). Factors of different pieces stack
   * multiplicatively. Not equipped explicitly yet — carrying = wearing (v1).
   */
  armor?: { damageFactor: number };
}

// `stack` is the TOTAL carry cap per item type — each type occupies exactly
// one inventory slot (one pile on the Σακίδιο, one hotbar entry).
export const ITEM_DEFS: Record<ItemId, ItemDef> = {
  log: { id: 'log', stack: 30 },
  stick: { id: 'stick', stack: 60 },
  stone: { id: 'stone', stack: 60 },
  berries: { id: 'berries', stack: 20, consumable: { hunger: 14, thirst: 3 } },
  fiber: { id: 'fiber', stack: 60 },
  rope: { id: 'rope', stack: 20 },
  axe_stone: { id: 'axe_stone', stack: 1 },
  campfire_kit: { id: 'campfire_kit', stack: 3, placeable: 'campfire' },
  container_empty: { id: 'container_empty', stack: 3 },
  container_water: {
    id: 'container_water',
    stack: 3,
    consumable: { thirst: 35, sickChance: 0.3, returnsItem: 'container_empty' },
  },
  container_boiled: {
    id: 'container_boiled',
    stack: 3,
    consumable: { thirst: 65, returnsItem: 'container_empty' },
  },
  meat_raw: { id: 'meat_raw', stack: 12, consumable: { hunger: 10, sickChance: 0.35 } },
  meat_cooked: { id: 'meat_cooked', stack: 12, consumable: { hunger: 38 } },
  hide: { id: 'hide', stack: 20 },
  club_wood: { id: 'club_wood', stack: 1 },
  bow_wood: { id: 'bow_wood', stack: 1 },
  arrow: { id: 'arrow', stack: 60 }, // room for six bundles of 10 (was 30)
  bow_recurve: { id: 'bow_recurve', stack: 1 },
  arrow_sport: { id: 'arrow_sport', stack: 30 },
  carrot: { id: 'carrot', stack: 20, consumable: { hunger: 12, thirst: 3 } },
  potato: { id: 'potato', stack: 20, consumable: { hunger: 6 } },
  potato_baked: { id: 'potato_baked', stack: 12, consumable: { hunger: 30, energy: 4 } },
  bandage: { id: 'bandage', stack: 5, consumable: { health: 35 } },
  hide_vest: { id: 'hide_vest', stack: 1, armor: { damageFactor: 0.75 } },
  hide_helmet: { id: 'hide_helmet', stack: 1, armor: { damageFactor: 0.9 } },
  knife_stone: { id: 'knife_stone', stack: 1 },
  torch: { id: 'torch', stack: 5 },
  shield_wood: { id: 'shield_wood', stack: 1 },
  pickaxe_stone: { id: 'pickaxe_stone', stack: 1 },
  sickle_stone: { id: 'sickle_stone', stack: 1 },
  spear_wood: { id: 'spear_wood', stack: 1 },
  clay: { id: 'clay', stack: 30 },
  resin: { id: 'resin', stack: 20 },
  bone: { id: 'bone', stack: 30 },
  clay_pot_raw: { id: 'clay_pot_raw', stack: 3 },
  clay_pot: { id: 'clay_pot', stack: 3 },
  // Washed up on the beach: a first pot that boils one drink at a fire.
  tin_can: { id: 'tin_can', stack: 3 },
  stew: { id: 'stew', stack: 5, consumable: { hunger: 55, thirst: 15 } },
  fish_hook: { id: 'fish_hook', stack: 10 },
  bone_needle: { id: 'bone_needle', stack: 3 },
  sharp_stone: { id: 'sharp_stone', stack: 30 },
  // Food
  herbs: { id: 'herbs', stack: 30 },
  berry_seeds: { id: 'berry_seeds', stack: 30 },
  fish_raw: { id: 'fish_raw', stack: 12, consumable: { hunger: 8, sickChance: 0.35 } },
  fish_cooked: { id: 'fish_cooked', stack: 12, consumable: { hunger: 30 } },
  dried_fish: { id: 'dried_fish', stack: 20, consumable: { hunger: 26, thirst: -4 } },
  jerky: { id: 'jerky', stack: 20, consumable: { hunger: 32, thirst: -4, energy: 5 } },
  hearty_meal: { id: 'hearty_meal', stack: 5, consumable: { hunger: 65, energy: 20 } },
  // Medicine
  herbal_tea: { id: 'herbal_tea', stack: 3, consumable: { thirst: 40, health: 10, returnsItem: 'container_empty' } },
  herbal_salve: { id: 'herbal_salve', stack: 5, consumable: { health: 20 } },
  cloth_bandage: { id: 'cloth_bandage', stack: 5, consumable: { health: 50 } },
  medkit: { id: 'medkit', stack: 3, consumable: { health: 85 } },
  // Metal and salvage
  charcoal: { id: 'charcoal', stack: 30 },
  iron_ore: { id: 'iron_ore', stack: 30 },
  iron_ingot: { id: 'iron_ingot', stack: 20 },
  nails: { id: 'nails', stack: 60 },
  plank: { id: 'plank', stack: 30 },
  scrap_metal: { id: 'scrap_metal', stack: 30 },
  cloth: { id: 'cloth', stack: 20 },
  copper_wire: { id: 'copper_wire', stack: 20 },
  circuit_board: { id: 'circuit_board', stack: 10 },
  battery: { id: 'battery', stack: 10 },
  battery_bank: { id: 'battery_bank', stack: 2 },
  antenna: { id: 'antenna', stack: 2 },
  solder_kit: { id: 'solder_kit', stack: 1 },
  leather: { id: 'leather', stack: 20 },
  leather_vest: { id: 'leather_vest', stack: 1, armor: { damageFactor: 0.65 } },
  // Tools and weapons
  hammer_stone: { id: 'hammer_stone', stack: 1 },
  fishing_rod: { id: 'fishing_rod', stack: 1 },
  axe_iron: { id: 'axe_iron', stack: 1 },
  pickaxe_iron: { id: 'pickaxe_iron', stack: 1 },
  knife_iron: { id: 'knife_iron', stack: 1 },
  machete: { id: 'machete', stack: 1 },
  repair_kit: { id: 'repair_kit', stack: 5 },
  // Boats
  raft: { id: 'raft', stack: 1 },
  paddle: { id: 'paddle', stack: 1 },
  sail: { id: 'sail', stack: 1 },
  // Workspaces and placeables (a kit becomes the real thing when placed)
  garden_plot_kit: { id: 'garden_plot_kit', stack: 3, placeable: 'garden_plot' },
  workbench_kit: { id: 'workbench_kit', stack: 1, placeable: 'workbench' },
  drying_rack_kit: { id: 'drying_rack_kit', stack: 2, placeable: 'drying_rack' },
  forge_kit: { id: 'forge_kit', stack: 1, placeable: 'forge' },
  fish_trap_kit: { id: 'fish_trap_kit', stack: 3, placeable: 'fish_trap' },
  barricade_kit: { id: 'barricade_kit', stack: 6, placeable: 'barricade' },
  electronics_bench_kit: { id: 'electronics_bench_kit', stack: 1, placeable: 'electronics_bench' },
  radio_kit: { id: 'radio_kit', stack: 1, placeable: 'radio' },
  tent_kit: { id: 'tent_kit', stack: 1, placeable: 'tent' },
  cookfire_kit: { id: 'cookfire_kit', stack: 1, placeable: 'cookfire' },
};

/** The kit that builds each placeable (refunded when a workspace is pulled down). */
export const KIT_FOR: Record<KitPlaceable, ItemId> = {
  campfire: 'campfire_kit',
  garden_plot: 'garden_plot_kit',
  workbench: 'workbench_kit',
  drying_rack: 'drying_rack_kit',
  forge: 'forge_kit',
  fish_trap: 'fish_trap_kit',
  barricade: 'barricade_kit',
  electronics_bench: 'electronics_bench_kit',
  radio: 'radio_kit',
  tent: 'tent_kit',
  cookfire: 'cookfire_kit',
};

export const AXES: ItemId[] = ['axe_stone', 'axe_iron'];
export const PICKAXES: ItemId[] = ['pickaxe_stone', 'pickaxe_iron'];
export const KNIVES: ItemId[] = ['knife_stone', 'knife_iron', 'machete'];

/** Hits a held tool lands on its material: iron counts more than stone. */
export function toolPower(itemId: ItemId | null): number {
  return itemId === 'axe_iron' || itemId === 'pickaxe_iron' ? 3 : 2;
}

/** Energy spent to absorb one enemy hit with the wooden shield raised. */
export const BLOCK_ENERGY_COST = 6;

/** Held blade whose skinning bonus doubles hide dropped from a kill. */
export function isSkinningBlade(itemId: ItemId | null): boolean {
  return !!itemId && KNIVES.includes(itemId);
}

/**
 * Combined incoming-damage multiplier from all armor pieces carried (each
 * distinct piece counts once; multiples don't stack extra). 1 = no armor.
 */
export function armorDamageFactor(inventory: Array<{ itemId: ItemId; count: number }>): number {
  const worn = new Set<ItemId>();
  for (const slot of inventory) {
    if (slot.count > 0 && ITEM_DEFS[slot.itemId].armor) worn.add(slot.itemId);
  }
  let factor = 1;
  for (const id of worn) factor *= ITEM_DEFS[id].armor!.damageFactor;
  return factor;
}

export const BOW_DAMAGE = 26;
export const ARROW_SPEED = 30;
/**
 * Bow draw (H2, idea from The Wilds, MIT): hold to pull the string, let go
 * to shoot. A full pull takes BOW_DRAW_SECONDS and is exactly the old click
 * shot; a quick tap flies short and weak.
 */
export const BOW_DRAW_SECONDS = 0.8;
/** Walking speed while the string is fully pulled (no sprinting while pulling). */
export const BOW_DRAW_WALK_FACTOR = 0.55;
/** How hard and fast a shot is, from the pull (0 = a tap, 1 = full). */
export function drawPower(draw: number): { speed: number; damage: number } {
  const d = Math.min(1, Math.max(0, draw));
  const ease = d * (2 - d); // most of the power comes early in the pull
  return { speed: 0.4 + 0.6 * ease, damage: 0.3 + 0.7 * ease };
}
/** Found gear: the factory recurve hits harder and a sport arrow adds a little more. */
export const RECURVE_DAMAGE_FACTOR = 1.35;
export const SPORT_ARROW_BONUS = 8;

/** Either bow: the hand-made one or the found recurve. */
export function isBow(itemId: ItemId | null | undefined): boolean {
  return itemId === 'bow_wood' || itemId === 'bow_recurve';
}

/** Melee damage by best weapon in inventory (checked in this order). */
export const WEAPON_DAMAGE: Array<{ itemId: ItemId; damage: number }> = [
  { itemId: 'axe_iron', damage: 40 },
  { itemId: 'machete', damage: 38 },
  { itemId: 'axe_stone', damage: 30 },
  { itemId: 'pickaxe_iron', damage: 22 },
  { itemId: 'knife_iron', damage: 20 },
  { itemId: 'spear_wood', damage: 24 },
  { itemId: 'club_wood', damage: 20 },
  { itemId: 'pickaxe_stone', damage: 16 },
  { itemId: 'knife_stone', damage: 14 },
  { itemId: 'sickle_stone', damage: 12 },
];
export const BARE_HANDS_DAMAGE = 8;


/** Equippable weapons: melee list + the bow (ranged, handled separately). */
export function isWeapon(itemId: ItemId): boolean {
  return isBow(itemId) || WEAPON_DAMAGE.some((w) => w.itemId === itemId);
}

/** Held in-hand via the hotbar: weapons, the torch, the fishing rod and the paddle. */
export function isEquippable(itemId: ItemId): boolean {
  return isWeapon(itemId) || itemId === 'torch' || itemId === 'fishing_rod' || itemId === 'paddle';
}

/**
 * Only usable items occupy hotbar slots: consumables, placeables, weapons.
 * Raw materials (logs, stones, fiber, hide...) live in the bag alone.
 */
export function isHotbarItem(itemId: ItemId): boolean {
  const def = ITEM_DEFS[itemId];
  return !!def.consumable || !!def.placeable || isEquippable(itemId);
}

export interface HarvestRule {
  /** Hits needed before the object breaks and drops loot. */
  hp: number;
  loot: Array<{ itemId: ItemId; count: number }>;
  /** One of these tools must be HELD to harvest this (the first is named in the prompt). */
  requiresAny?: ItemId[];
}

/** What each world-object kind yields when harvested (LORE/PLAN Phase 2). */
export const HARVEST_RULES: Record<'tree' | 'rock' | 'bush' | 'junk', HarvestRule> = {
  tree: {
    hp: 4,
    loot: [{ itemId: 'log', count: 4 }, { itemId: 'stick', count: 2 }],
    requiresAny: AXES,
  },
  // Junk piles: the extra finds are rolled in interaction.ts (salvageRoll).
  junk: { hp: 2, loot: [{ itemId: 'scrap_metal', count: 1 }] },
  rock: { hp: 3, loot: [{ itemId: 'stone', count: 2 }] },
  bush: {
    hp: 1,
    loot: [{ itemId: 'stick', count: 2 }, { itemId: 'berries', count: 2 }, { itemId: 'fiber', count: 2 }],
  },
};

/**
 * A bush cut with a held sickle instead of grabbed by hand: more fiber and
 * berries, and herbs turn up more often.
 */
export const SICKLE_BUSH = {
  loot: [{ itemId: 'stick', count: 2 }, { itemId: 'berries', count: 3 }, { itemId: 'fiber', count: 5 }] as Array<{ itemId: ItemId; count: number }>,
  herbChance: 0.7,
};

/** Rocks bigger than this need a held pickaxe or axe. Smaller ones break by hand. */
export const BIG_ROCK_SCALE = 0.8;

/**
 * A big rock: hit points, the tools that can break it (pickaxe named first in
 * the prompt), and the stone each tool gets out of it. The pickaxe is the
 * right tool: fewer swings and more stone. An axe works, badly.
 */
export const BIG_ROCK = {
  hp: 6,
  tools: [...PICKAXES, ...AXES] as ItemId[],
  stone: { axe: 3, pickaxe_stone: 6, pickaxe_iron: 8 },
};
