/**
 * Fires burn wood and cook over time. These run the real game rules
 * (applyAction) on a fresh save, with no browser and no 3D.
 */
import { describe, expect, test } from 'vitest';
import { applyAction, DAY_LENGTH_SECONDS, type Action } from '../src/core/actions';
import { createInitialState, NIGHT_START, type GameState } from '../src/core/GameState';
import { countItem, stationsNear } from '../src/survival/crafting';
import { COOKS, FIRE_MAX_FUEL, FIRE_START_FUEL, FUEL_SECONDS } from '../src/survival/fire';
import type { ItemId } from '../src/survival/items';
import { decodeSave, encodeSave } from '../src/save/persistence';

function withFire(items: Array<[ItemId, number]> = []): { s: GameState; id: string } {
  const s = createInitialState(1);
  for (const [itemId, count] of items) applyAction(s, { type: 'ADD_ITEM', itemId, count });
  applyAction(s, { type: 'PLACE_OBJECT', objectType: 'campfire', pos: [0, 5, 0], rotY: 0 });
  return { s, id: s.world.placedObjects[0].id };
}
const run = (s: GameState, ...actions: Action[]) => { for (const a of actions) applyAction(s, a); };
/** Let game time pass in ticks, like the game loop does. */
function wait(s: GameState, seconds: number): void {
  for (let t = 0; t < seconds; t += 0.5) applyAction(s, { type: 'ADVANCE_TIME', dt: 0.5 });
}

describe('fire wood', () => {
  test('a new fire comes lit with some wood, and goes out when it burns away', () => {
    const { s, id } = withFire();
    expect(s.world.fires[id].fuel).toBe(FIRE_START_FUEL);
    wait(s, FIRE_START_FUEL - 1);
    expect(s.world.fires[id].fuel).toBeGreaterThan(0);
    wait(s, 2);
    expect(s.world.fires[id].fuel).toBe(0);
  });

  test('wood lights it again, and it takes only as much as fits', () => {
    const { s, id } = withFire([['log', 10], ['stick', 5]]);
    wait(s, FIRE_START_FUEL + 1);
    run(s, { type: 'FIRE_FUEL', fireId: id, itemId: 'stick' });
    expect(s.world.fires[id].fuel).toBe(5 * FUEL_SECONDS.stick!);
    expect(countItem(s, 'stick')).toBe(0);
    run(s, { type: 'FIRE_FUEL', fireId: id, itemId: 'log' });
    const logsUsed = Math.floor((FIRE_MAX_FUEL - 5 * FUEL_SECONDS.stick!) / FUEL_SECONDS.log!);
    expect(countItem(s, 'log')).toBe(10 - logsUsed);
    expect(s.world.fires[id].fuel).toBeLessThanOrEqual(FIRE_MAX_FUEL);
  });

  test('a cold fire is no fire to cook at', () => {
    const { s } = withFire();
    expect(stationsNear(s).has('fire')).toBe(true);
    wait(s, FIRE_START_FUEL + 1);
    expect(stationsNear(s).has('fire')).toBe(false);
  });

  test('the fire burns on while you sleep', () => {
    const { s, id } = withFire([['log', 4]]);
    run(s, { type: 'FIRE_FUEL', fireId: id, itemId: 'log' }, { type: 'SET_TIME', timeOfDay: NIGHT_START + 0.05 });
    const before = s.world.fires[id].fuel;
    const night = (1 - s.timeOfDay + 0.021) * DAY_LENGTH_SECONDS;
    run(s, { type: 'SLEEP' });
    expect(s.world.fires[id].fuel).toBe(Math.max(0, before - night));
  });
});

describe('cooking', () => {
  test('meat cooks one piece at a time, over time, and is taken out', () => {
    const { s, id } = withFire([['meat_raw', 3]]);
    run(s, { type: 'FIRE_PUT', fireId: id, itemId: 'meat_raw' });
    expect(countItem(s, 'meat_raw')).toBe(0);
    const t = COOKS.meat_raw!.seconds;
    wait(s, t - 1);
    expect(s.world.fires[id].done).toEqual([]);
    wait(s, 2);
    expect(s.world.fires[id].done).toEqual([{ itemId: 'meat_cooked', count: 1 }]);
    run(s, { type: 'FIRE_TAKE', fireId: id, part: 'done', itemId: 'meat_cooked' });
    expect(countItem(s, 'meat_cooked')).toBe(1);
    expect(s.progress.counters.cook).toBe(1);
    expect(s.trades.cooking ?? 0).toBeGreaterThan(0);
  });

  test('nothing cooks on a fire that is out', () => {
    const { s, id } = withFire([['fish_raw', 1]]);
    wait(s, FIRE_START_FUEL + 1);
    run(s, { type: 'FIRE_PUT', fireId: id, itemId: 'fish_raw' });
    wait(s, 60);
    expect(s.world.fires[id].done).toEqual([]);
    expect(s.world.fires[id].cook[0].count).toBe(1);
  });

  test('water boils only with a pot in the fire, and the pot comes back', () => {
    const { s, id } = withFire([['container_water', 1], ['tin_can', 1]]);
    run(s, { type: 'FIRE_PUT', fireId: id, itemId: 'container_water' });
    wait(s, COOKS.container_water!.seconds + 2);
    expect(s.world.fires[id].done).toEqual([]);
    run(s, { type: 'FIRE_PUT', fireId: id, itemId: 'tin_can' });
    expect(s.world.fires[id].pot).toBe('tin_can');
    wait(s, COOKS.container_water!.seconds + 2);
    run(s,
      { type: 'FIRE_TAKE', fireId: id, part: 'done', itemId: 'container_boiled' },
      { type: 'FIRE_TAKE', fireId: id, part: 'pot', itemId: 'tin_can' },
    );
    expect(countItem(s, 'container_boiled')).toBe(1);
    expect(countItem(s, 'tin_can')).toBe(1);
  });

  test('taking a fire down gives back what sat on it', () => {
    const { s, id } = withFire([['meat_raw', 4], ['tin_can', 1]]);
    run(s, { type: 'FIRE_PUT', fireId: id, itemId: 'meat_raw' }, { type: 'FIRE_PUT', fireId: id, itemId: 'tin_can' });
    wait(s, COOKS.meat_raw!.seconds + 1);
    run(s, { type: 'DEMOLISH', objectId: id });
    expect(countItem(s, 'meat_raw')).toBe(3);
    expect(countItem(s, 'meat_cooked')).toBe(1);
    expect(countItem(s, 'tin_can')).toBe(1);
    expect(s.world.fires[id]).toBeUndefined();
  });

  test('stew needs the pot at the fire', () => {
    const { s, id } = withFire([['meat_cooked', 1], ['berries', 2], ['container_boiled', 1], ['tin_can', 1]]);
    run(s, { type: 'FIRE_STEW', fireId: id });
    expect(countItem(s, 'stew')).toBe(0);
    run(s, { type: 'FIRE_PUT', fireId: id, itemId: 'tin_can' }, { type: 'FIRE_STEW', fireId: id });
    expect(countItem(s, 'stew')).toBe(1);
    expect(countItem(s, 'container_empty')).toBe(1);
  });
});

describe('old saves', () => {
  test('a fire from before wood burned wakes up lit', () => {
    const { s, id } = withFire();
    delete (s.world as Partial<GameState['world']>).fires;
    const loaded = decodeSave(encodeSave(s))!.state;
    expect(loaded.world.fires[id].fuel).toBe(FIRE_START_FUEL);
  });
});
