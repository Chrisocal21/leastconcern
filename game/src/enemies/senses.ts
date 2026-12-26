/**
 * Seeing and hearing for wildlife: how far an animal notices the player.
 *
 * Idea from Popelyshche `js/entities.js` (`senseTick` and `makeNoise`, MIT,
 * see game/licenses/popelyshche-LICENSE.txt): sight shrinks when you sneak and
 * grows when you sprint, rain hides you, footsteps and other noises carry a
 * radius, and an animal remembers where it last noticed you. Rewritten for
 * prey with longer ranges, a blind spot behind, and a grazing head that sees less.
 *
 * Pure functions with no game state, so they can be tested on their own.
 */
import type { AnimalKind } from './animals';

/** What the animals can tell about the player this moment. */
export interface PlayerSign {
  crouching: boolean;
  sprinting: boolean;
  moving: boolean;
  /** Holding a lit torch. */
  torchLit: boolean;
}

/** The world around them: night and rain (0 clear to 1 full rain). */
export interface SenseWorld {
  night: boolean;
  rain: number;
}

/** Sight range (m) when it faces a player walking upright in clear daylight. 0 = never notices. */
export const SIGHT: Record<AnimalKind, number> = {
  rabbit: 13,
  deer: 24,
  chicken: 9,
  wolf: 26,
  boar: 0,
};

/** How well it hears, times the noise radius. 0 = deaf to you. */
export const HEARING: Record<AnimalKind, number> = {
  rabbit: 1,
  deer: 1.3,
  chicken: 0.8,
  wolf: 1.4,
  boar: 0,
};

/** Wolves hunt by nose as much as by eye: no blind spot, no line-of-sight check, night is their time. */
export const PREDATOR: Record<AnimalKind, boolean> = {
  rabbit: false,
  deer: false,
  chicken: false,
  wolf: true,
  boar: false,
};

/** Closer than this, anything notices you, whatever way it faces (m). */
export const TOUCH_RANGE = 2;

/** How far it can see the player right now (m). */
export function sightRange(kind: AnimalKind, p: PlayerSign, w: SenseWorld, grazing: boolean): number {
  let r = SIGHT[kind];
  if (r === 0) return 0;
  r *= p.crouching ? 0.5 : p.sprinting ? 1.25 : 1;
  r *= 1 - 0.2 * w.rain;
  if (PREDATOR[kind]) return r;
  if (!p.moving) r *= 0.65; // standing still is the hunter's best trick
  if (w.night) r *= p.torchLit ? 1.1 : 0.7;
  if (grazing) r *= 0.6; // head down in the grass
  return r;
}

/** How far the player's footsteps carry (m), before an animal's hearing. Rain covers them. */
export function stepNoise(p: PlayerSign, w: SenseWorld): number {
  if (!p.moving) return 0;
  const r = p.crouching ? 2 : p.sprinting ? 14 : 8;
  return r * (1 - 0.3 * w.rain);
}

/**
 * Is the player inside its view? About 210 degrees wide, with a blind spot
 * behind. yaw: its heading, forward = (sin yaw, cos yaw). dx, dz: from it to the player.
 */
export function inView(yaw: number, dx: number, dz: number, dist: number): boolean {
  return Math.sin(yaw) * dx + Math.cos(yaw) * dz > -0.25 * dist;
}
