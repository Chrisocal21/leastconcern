/**
 * Items are never lost or doubled. These run the real game rules
 * (applyAction) on a fresh save, with no browser and no 3D.
 *
 * A test marked `test.fails` is a known hole: it states what SHOULD happen
 * and currently does not. When the hole is fixed, vitest says so and the
 * marker comes off. (None right now: the two crafting holes are fixed.)
 */
import { describe, expect, test } from 'vitest';
import { applyAction, TRAP_MAX_FISH, type Action } from '../src/core/actions';
import { CONTAINER_SLOTS, createInitialState, INVENTORY_SLOTS, type GameState } from '../src/core/GameState';
import { ITEM_DEFS, type ItemId } from '../src/survival/items';
import { countItem, craftBlocker, RECIPES } from '../src/survival/crafting';

function fresh(items: Array<[ItemId, number]> = []): GameState {
  const s = createInitialState(1);
  for (const [itemId, count] of items) applyAction(s, { type: 'ADD_ITEM', itemId, count });
  return s;
}
const run = (s: GameState, ...actions: Action[]) => { for (const a of actions) applyAction(s, a); };
const inChest = (s: GameState, id: string, itemId: ItemId) =>
  (s.world.containers[id] ?? []).reduce((n, slot) => (slot.itemId === itemId ? n + slot.count : n), 0);
/** Every item the player owns: bag plus every chest. */
function totals(s: GameState): Map<ItemId, number> {
  const t = new Map<ItemId, number>();
  for (const slot of [...s.inventory, ...Object.values(s.world.containers).flat()]) {
    t.set(slot.itemId, (t.get(slot.itemId) ?? 0) + slot.count);
  }
  return t;
}
/** No empty slots, and one slot per item type, in the bag and in every chest. */
function tidy(s: GameState): void {
  for (const slots of [s.inventory, ...Object.values(s.world.containers)]) {
    expect(slots.every((x) => x.count > 0)).toBe(true);
    expect(new Set(slots.map((x) => x.itemId)).size).toBe(slots.length);
    for (const x of slots) expect(x.count).toBeLessThanOrEqual(ITEM_DEFS[x.itemId].stack);
  }
}

describe('the bag', () => {
  test('one slot per item type, counts add up', () => {
    const s = fresh([['log', 3], ['log', 4], ['stick', 2]]);
    expect(s.inventory).toEqual([{ itemId: 'log', count: 7 }, { itemId: 'stick', count: 2 }]);
  });

  test('removing more than you have takes what is there and leaves no empty slot', () => {
    const s = fresh([['log', 3]]);
    run(s, { type: 'REMOVE_ITEM', itemId: 'log', count: 10 });
    expect(s.inventory).toEqual([]);
  });

  test('a stack stops at its carry cap', () => {
    const s = fresh([['berries', 15], ['berries', 15]]);
    expect(countItem(s, 'berries')).toBe(ITEM_DEFS.berries.stack);
  });

  test('the bag holds at most INVENTORY_SLOTS item types', () => {
    const ids = (Object.keys(ITEM_DEFS) as ItemId[]).slice(0, INVENTORY_SLOTS + 3);
    const s = fresh(ids.map((id) => [id, 1]));
    expect(s.inventory.length).toBe(INVENTORY_SLOTS);
    tidy(s);
  });

  test('putting down the last held item unequips it', () => {
    const s = fresh([['axe_stone', 1]]);
    run(s, { type: 'EQUIP', itemId: 'axe_stone' });
    expect(s.player.equippedWeapon).toBe('axe_stone');
    run(s, { type: 'PLACE_OBJECT', objectType: 'chest', pos: [0, 0, 0], rotY: 0 });
    run(s, { type: 'STORE_ITEM', containerId: 'chest_p1', itemId: 'axe_stone', count: 1 });
    expect(s.player.equippedWeapon).toBe(null);
  });

  test('you cannot equip something you do not carry', () => {
    const s = fresh();
    run(s, { type: 'EQUIP', itemId: 'axe_stone' });
    expect(s.player.equippedWeapon).toBe(null);
  });
});

describe('chests', () => {
  const chest = (items: Array<[ItemId, number]> = []) => {
    const s = fresh(items);
    run(s, { type: 'PLACE_OBJECT', objectType: 'chest', pos: [0, 0, 0], rotY: 0 });
    return { s, id: s.world.placedObjects[0].id };
  };

  test('store then take back: same totals', () => {
    const { s, id } = chest([['log', 10], ['rope', 4]]);
    run(s, { type: 'STORE_ITEM', containerId: id, itemId: 'log', count: 6 });
    expect(countItem(s, 'log')).toBe(4);
    expect(inChest(s, id, 'log')).toBe(6);
    run(s, { type: 'TAKE_ITEM', containerId: id, itemId: 'log', count: 6 });
    expect(countItem(s, 'log')).toBe(10);
    expect(s.world.containers[id]).toEqual([]);
  });

  test('storing more than you carry moves only what you carry', () => {
    const { s, id } = chest([['log', 3]]);
    run(s, { type: 'STORE_ITEM', containerId: id, itemId: 'log', count: 50 });
    expect(inChest(s, id, 'log')).toBe(3);
    expect(countItem(s, 'log')).toBe(0);
  });

  test('a full chest hands the item back instead of losing it', () => {
    const ids = (Object.keys(ITEM_DEFS) as ItemId[]).slice(0, CONTAINER_SLOTS + 1);
    const { s, id } = chest(ids.map((i) => [i, 1]));
    for (const i of ids) run(s, { type: 'STORE_ITEM', containerId: id, itemId: i, count: 1 });
    expect(s.world.containers[id].length).toBe(CONTAINER_SLOTS);
    expect(countItem(s, ids[CONTAINER_SLOTS])).toBe(1);
  });

  test('taking past your carry cap leaves the rest in the chest', () => {
    const { s, id } = chest([['berries', 20]]);
    run(s, { type: 'STORE_ITEM', containerId: id, itemId: 'berries', count: 20 });
    run(s, { type: 'ADD_ITEM', itemId: 'berries', count: 15 });
    run(s, { type: 'TAKE_ITEM', containerId: id, itemId: 'berries', count: 20 });
    expect(countItem(s, 'berries')).toBe(20);
    expect(inChest(s, id, 'berries')).toBe(15);
  });

  test('a chest with things in it cannot be taken down', () => {
    const { s, id } = chest([['log', 2]]);
    run(s, { type: 'STORE_ITEM', containerId: id, itemId: 'log', count: 2 });
    run(s, { type: 'DEMOLISH', objectId: id });
    expect(s.world.placedObjects.length).toBe(1);
    expect(inChest(s, id, 'log')).toBe(2);
  });

  test('2,000 random stores and takes never change what you own', () => {
    const pool: ItemId[] = ['log', 'stick', 'stone', 'berries', 'rope', 'fiber', 'hide', 'sharp_stone', 'axe_stone', 'arrow', 'torch', 'bone', 'cloth', 'leather'];
    const { s } = chest(pool.map((i) => [i, ITEM_DEFS[i].stack]));
    run(s, { type: 'PLACE_OBJECT', objectType: 'chest', pos: [2, 0, 0], rotY: 0 });
    const chests = s.world.placedObjects.map((o) => o.id);
    const before = totals(s);
    // mulberry32: a small, well-mixed random generator with a fixed seed, so a failure repeats.
    let seed = 12345;
    const rand = (n: number) => {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return Math.floor((((t ^ (t >>> 14)) >>> 0) / 4294967296) * n);
    };
    let mostStored = 0;
    for (let i = 0; i < 2000; i++) {
      const type = rand(2) ? 'STORE_ITEM' : 'TAKE_ITEM';
      run(s, { type, containerId: chests[rand(2)], itemId: pool[rand(pool.length)], count: 1 + rand(25) });
      expect(totals(s)).toEqual(before);
      mostStored = Math.max(mostStored, Object.values(s.world.containers).flat().reduce((n, x) => n + x.count, 0));
    }
    expect(mostStored).toBeGreaterThan(100); // things really moved
    tidy(s);
  });
});

describe('crafting', () => {
  test('uses exactly the ingredients and gives exactly the result', () => {
    const s = fresh([['stick', 5], ['sharp_stone', 2], ['rope', 2]]);
    run(s, { type: 'CRAFT', recipeId: 'axe_stone' });
    expect(countItem(s, 'stick')).toBe(4);
    expect(countItem(s, 'sharp_stone')).toBe(1);
    expect(countItem(s, 'rope')).toBe(1);
    expect(countItem(s, 'axe_stone')).toBe(1);
  });

  test('missing one ingredient: nothing changes at all', () => {
    const s = fresh([['stick', 5], ['sharp_stone', 2]]);
    const before = JSON.stringify(s.inventory);
    run(s, { type: 'CRAFT', recipeId: 'axe_stone' });
    expect(JSON.stringify(s.inventory)).toBe(before);
  });

  test('the same craft sent twice with ingredients for one makes one', () => {
    const s = fresh([['fiber', 3]]);
    run(s, { type: 'CRAFT', recipeId: 'rope' }, { type: 'CRAFT', recipeId: 'rope' });
    expect(countItem(s, 'rope')).toBe(1);
    expect(countItem(s, 'fiber')).toBe(0);
  });

  test('a tool like the bone needle is kept', () => {
    const s = fresh([['hide', 2], ['rope', 1], ['bone_needle', 1]]);
    run(s, { type: 'CRAFT', recipeId: 'hide_helmet' });
    expect(countItem(s, 'bone_needle')).toBe(1);
    expect(countItem(s, 'hide_helmet')).toBe(1);
  });

  test('a recipe that needs a workspace does nothing without one', () => {
    const s = fresh([['hide', 2]]);
    s.trades.survival = 10_000;
    run(s, { type: 'CRAFT', recipeId: 'leather' });
    expect(countItem(s, 'hide')).toBe(2);
    expect(countItem(s, 'leather')).toBe(0);
  });

  test('a second stone axe is refused and the ingredients stay', () => {
    const s = fresh([['axe_stone', 1], ['stick', 1], ['sharp_stone', 1], ['rope', 1]]);
    run(s, { type: 'CRAFT', recipeId: 'axe_stone' });
    expect(countItem(s, 'axe_stone')).toBe(1);
    expect(countItem(s, 'stick')).toBe(1);
    expect(countItem(s, 'rope')).toBe(1);
  });

  test('rope with a full rope stack is refused and the fiber stays', () => {
    const s = fresh([['rope', 20], ['fiber', 3]]);
    run(s, { type: 'CRAFT', recipeId: 'rope' });
    expect(countItem(s, 'fiber')).toBe(3);
    expect(countItem(s, 'rope')).toBe(20);
  });

  test('the backpack is told why: no room', () => {
    const s = fresh([['rope', 20], ['fiber', 3]]);
    const recipe = RECIPES.find((r) => r.id === 'rope')!;
    expect(craftBlocker(s, recipe)).toEqual({ kind: 'full' });
  });

  test('a full bag still crafts when an ingredient frees its slot', () => {
    const s = fresh([['fiber', 3]]);
    const filler = (Object.keys(ITEM_DEFS) as ItemId[]).filter((id) => id !== 'fiber' && id !== 'rope');
    for (const id of filler.slice(0, INVENTORY_SLOTS - 1)) s.inventory.push({ itemId: id, count: 1 });
    expect(s.inventory.length).toBe(INVENTORY_SLOTS);
    run(s, { type: 'CRAFT', recipeId: 'rope' });
    expect(countItem(s, 'rope')).toBe(1);
  });

  test('a full bag refuses a new item when nothing frees a slot', () => {
    const s = fresh([['rope', 20], ['fiber', 3]]);
    const recipe = RECIPES.find((r) => r.id === 'rope')!;
    s.inventory = s.inventory.filter((x) => x.itemId !== 'rope');
    const filler = (Object.keys(ITEM_DEFS) as ItemId[]).filter((id) => id !== 'fiber' && id !== 'rope');
    for (const id of filler.slice(0, INVENTORY_SLOTS - 1)) s.inventory.push({ itemId: id, count: 1 });
    s.inventory.find((x) => x.itemId === 'fiber')!.count = 6; // fiber stays after the craft
    expect(s.inventory.length).toBe(INVENTORY_SLOTS);
    expect(craftBlocker(s, recipe)).toEqual({ kind: 'full' });
    run(s, { type: 'CRAFT', recipeId: 'rope' });
    expect(countItem(s, 'fiber')).toBe(6);
  });
});

describe('building and taking down', () => {
  test('building takes the cost; too poor means nothing happens', () => {
    const s = fresh([['log', 1], ['rope', 1]]);
    run(s, { type: 'BUILD', buildType: 'chest', pos: [0, 0, 0], rotY: 0 });
    expect(s.world.placedObjects.length).toBe(0);
    expect(countItem(s, 'log')).toBe(1);
    run(s, { type: 'ADD_ITEM', itemId: 'log', count: 1 });
    run(s, { type: 'BUILD', buildType: 'chest', pos: [0, 0, 0], rotY: 0 });
    expect(s.world.placedObjects.length).toBe(1);
    expect(countItem(s, 'log')).toBe(0);
    expect(countItem(s, 'rope')).toBe(0);
  });

  test('a workspace folds back into exactly one kit', () => {
    const s = fresh();
    run(s, { type: 'PLACE_OBJECT', objectType: 'workbench', pos: [0, 0, 0], rotY: 0 });
    run(s, { type: 'DEMOLISH', objectId: s.world.placedObjects[0].id });
    run(s, { type: 'DEMOLISH', objectId: 'workbench_p1' });
    expect(countItem(s, 'workbench_kit')).toBe(1);
  });

  test('taking down an empty chest refunds half its cost, once', () => {
    const s = fresh([['log', 2], ['rope', 1]]);
    run(s, { type: 'BUILD', buildType: 'chest', pos: [0, 0, 0], rotY: 0 });
    const id = s.world.placedObjects[0].id;
    run(s, { type: 'DEMOLISH', objectId: id }, { type: 'DEMOLISH', objectId: id });
    expect(countItem(s, 'log')).toBe(1);
    expect(countItem(s, 'rope')).toBe(0);
  });
});

describe('traps, gardens and death', () => {
  test(`a fish trap gives one fish a day, at most ${TRAP_MAX_FISH}, and only once`, () => {
    const s = fresh();
    run(s, { type: 'PLACE_OBJECT', objectType: 'fish_trap', pos: [0, 0, 0], rotY: 0 });
    const id = s.world.placedObjects[0].id;
    run(s, { type: 'COLLECT_TRAP', objectId: id });
    expect(countItem(s, 'fish_raw')).toBe(0);
    s.day += 2;
    run(s, { type: 'COLLECT_TRAP', objectId: id }, { type: 'COLLECT_TRAP', objectId: id });
    expect(countItem(s, 'fish_raw')).toBe(2);
    s.day += 10;
    run(s, { type: 'COLLECT_TRAP', objectId: id });
    expect(countItem(s, 'fish_raw')).toBe(2 + TRAP_MAX_FISH);
  });

  test('a garden gives its harvest once, and not before it is grown', () => {
    const s = fresh([['berry_seeds', 1]]);
    run(s, { type: 'PLACE_OBJECT', objectType: 'garden_plot', pos: [0, 0, 0], rotY: 0 });
    const id = s.world.placedObjects[0].id;
    run(s, { type: 'PLANT', objectId: id, crop: 'berry_seeds' });
    expect(countItem(s, 'berry_seeds')).toBe(0);
    run(s, { type: 'HARVEST_PLOT', objectId: id });
    expect(countItem(s, 'berries')).toBe(0);
    s.day += 5;
    run(s, { type: 'HARVEST_PLOT', objectId: id }, { type: 'HARVEST_PLOT', objectId: id });
    const got = countItem(s, 'berries');
    expect(got).toBeGreaterThan(0);
    run(s, { type: 'HARVEST_PLOT', objectId: id });
    expect(countItem(s, 'berries')).toBe(got);
  });

  test('dying keeps half of every stack, rounded down', () => {
    const s = fresh([['log', 7], ['rope', 1], ['stick', 10]]);
    run(s, { type: 'RESPAWN' });
    expect(s.inventory).toEqual([{ itemId: 'log', count: 3 }, { itemId: 'stick', count: 5 }]);
  });
});

describe('the item and recipe lists themselves', () => {
  test('every recipe uses and makes real items', () => {
    for (const r of RECIPES) {
      for (const ing of r.ingredients) expect(ITEM_DEFS[ing.itemId], `${r.id} needs ${ing.itemId}`).toBeDefined();
      expect(ITEM_DEFS[r.result.itemId], `${r.id} makes ${r.result.itemId}`).toBeDefined();
    }
  });

  test('no two recipes share an id', () => {
    const ids = RECIPES.map((r) => r.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('no two recipes use the same mix (the second could never be made)', () => {
    const key = (r: (typeof RECIPES)[number]) => r.ingredients.map((i) => `${i.itemId}x${i.count}`).sort().join('+');
    const seen = new Map<string, string>();
    for (const r of RECIPES) {
      const k = key(r);
      expect(seen.get(k), `${r.id} has the same mix as ${seen.get(k)}`).toBeUndefined();
      seen.set(k, r.id);
    }
  });

  test('every item def is filed under its own id and can stack at least once', () => {
    for (const [id, def] of Object.entries(ITEM_DEFS)) {
      expect(def.id).toBe(id);
      expect(def.stack).toBeGreaterThanOrEqual(1);
    }
  });
});
