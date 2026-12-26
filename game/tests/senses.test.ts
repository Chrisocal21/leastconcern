/** How far animals see and hear you (H1). */
import { describe, expect, test } from 'vitest';
import { HEARING, inView, PREDATOR, SIGHT, sightRange, stepNoise, type PlayerSign } from '../src/enemies/senses';

const walk: PlayerSign = { crouching: false, sprinting: false, moving: true, torchLit: false };
const still = { ...walk, moving: false };
const crouch = { ...walk, crouching: true };
const sprint = { ...walk, sprinting: true };
const day = { night: false, rain: 0 };

describe('seeing', () => {
  test('crouching halves how far a deer sees you; sprinting adds a quarter', () => {
    expect(sightRange('deer', crouch, day, false)).toBeCloseTo(SIGHT.deer * 0.5);
    expect(sightRange('deer', sprint, day, false)).toBeCloseTo(SIGHT.deer * 1.25);
  });

  test('standing still, night, rain and grazing each make you harder to see', () => {
    const base = sightRange('deer', walk, day, false);
    expect(sightRange('deer', still, day, false)).toBeLessThan(base);
    expect(sightRange('deer', walk, { night: true, rain: 0 }, false)).toBeLessThan(base);
    expect(sightRange('deer', walk, { night: false, rain: 1 }, false)).toBeLessThan(base);
    expect(sightRange('deer', walk, day, true)).toBeLessThan(base);
  });

  test('a lit torch at night gives you away', () => {
    const night = { night: true, rain: 0 };
    expect(sightRange('deer', { ...walk, torchLit: true }, night, false)).toBeGreaterThan(sightRange('deer', walk, night, false));
  });

  test('a wolf hunting is not fooled by standing still or the dark', () => {
    expect(PREDATOR.wolf).toBe(true);
    expect(sightRange('wolf', still, { night: true, rain: 0 }, true)).toBeCloseTo(SIGHT.wolf);
  });

  test('the boar ignores you by sight and sound (it has its own rules)', () => {
    expect(sightRange('boar', sprint, day, false)).toBe(0);
    expect(HEARING.boar).toBe(0);
  });
});

describe('hearing', () => {
  test('still is silent; crouch is quieter than walking, walking quieter than sprinting', () => {
    expect(stepNoise(still, day)).toBe(0);
    expect(stepNoise(crouch, day)).toBeLessThan(stepNoise(walk, day));
    expect(stepNoise(walk, day)).toBeLessThan(stepNoise(sprint, day));
  });

  test('rain covers footsteps', () => {
    expect(stepNoise(walk, { night: false, rain: 1 })).toBeLessThan(stepNoise(walk, day));
  });
});

describe('the view cone', () => {
  test('ahead and to the side are seen; straight behind is the blind spot', () => {
    // Facing +Z (yaw 0).
    expect(inView(0, 0, 10, 10)).toBe(true);
    expect(inView(0, 10, 0, 10)).toBe(true);
    expect(inView(0, 0, -10, 10)).toBe(false);
  });
  test('turning around flips it', () => {
    expect(inView(Math.PI, 0, -10, 10)).toBe(true);
  });
});
