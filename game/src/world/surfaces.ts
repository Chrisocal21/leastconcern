/**
 * What fixed things are made of, for footsteps (player/footsteps.ts).
 * Colliders are labelled by their handle when they are made. 'terrain' means
 * "ask the terrain what the ground is here". Anything you can stand on that has
 * no label (built floors, the jetty, logs, crates) counts as wood.
 */
import type { StepGround } from '../core/footstepSynth';

export const colliderSurface = new Map<number, StepGround | 'terrain'>();
