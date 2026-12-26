/**
 * Bow draw (H2): how hard a pull shoots, and that a fast arrow cannot fly
 * through a small animal between two frames.
 */
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { ArrowSystem } from '../src/player/archery';
import { ARROW_SPEED, drawPower } from '../src/survival/items';

describe('pull strength', () => {
  test('a full pull is exactly the old click shot', () => {
    expect(drawPower(1)).toEqual({ speed: 1, damage: 1 });
  });

  test('a quick tap flies short and weak', () => {
    const tap = drawPower(0);
    expect(tap.speed).toBeCloseTo(0.4);
    expect(tap.damage).toBeCloseTo(0.3);
  });

  test('more pull is never weaker', () => {
    let last = drawPower(0);
    for (let d = 0.05; d <= 1.0001; d += 0.05) {
      const p = drawPower(d);
      expect(p.speed).toBeGreaterThanOrEqual(last.speed);
      expect(p.damage).toBeGreaterThanOrEqual(last.damage);
      last = p;
    }
  });

  test('out-of-range pulls are clamped', () => {
    expect(drawPower(5)).toEqual(drawPower(1));
    expect(drawPower(-1)).toEqual(drawPower(0));
  });
});

/** One rabbit standing at `at`, with the same hit sphere as the real animals. */
function oneRabbit(at: THREE.Vector3) {
  const hits: string[] = [];
  const animals = {
    hitTest: (p: THREE.Vector3, r: number) => (p.distanceTo(new THREE.Vector3(at.x, at.y + 0.5, at.z)) < r ? 'rabbit' : null),
    damage: (id: string) => hits.push(id),
    makeNoise: () => {},
  };
  const none = { hitTest: () => null, damage: () => {} };
  const flat = { heightAt: () => 0 };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const sys = new ArrowSystem(flat as any, animals as any, none as any, none as any);
  return { sys, hits };
}

describe('arrows do not skip past small animals', () => {
  test('an edge shot hits a rabbit that sits between two game ticks', () => {
    const dt = 1 / 30; // the game rules tick 30 times a second: 1 m per tick at full speed
    // Just off to one side and halfway between two ticks: the old check,
    // which only looked at the end of each tick, missed this.
    const step = ARROW_SPEED * dt;
    const rabbit = new THREE.Vector3(0.6, 0, -(0.5 + step * 4.5));
    const { sys, hits } = oneRabbit(rabbit);
    sys.shoot(new THREE.Vector3(0, 0.5, 0), new THREE.Vector3(0, 0, -1));
    for (let i = 0; i < 20 && hits.length === 0; i++) sys.update(dt);
    expect(hits).toEqual(['rabbit']);
  });

  test('a miss to the side still misses', () => {
    const { sys, hits } = oneRabbit(new THREE.Vector3(2, 0, -8));
    sys.shoot(new THREE.Vector3(0, 0.5, 0), new THREE.Vector3(0, 0, -1));
    for (let i = 0; i < 60; i++) sys.update(1 / 30);
    expect(hits).toEqual([]);
  });
});
