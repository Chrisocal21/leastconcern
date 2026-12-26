/**
 * Footsteps that sound like the ground under you: grass, a worn dirt trail,
 * sand, rock, wood, or a splash when wading. Swimming and mid-air make none.
 *
 * - Step timing is the same as before (0.45 s walking, 0.3 s sprinting); crouched steps are 0.6 s and softer.
 * - What you stand on is checked twice a second, not every frame: a ray
 *   straight down finds what is under you. The terrain is asked for its ground
 *   at that spot; anything else uses its label from world/surfaces.ts.
 *   Idea from Leonida's src/systems/audio/footstepDriver.ts (MIT, see
 *   game/licenses/leonida-LICENSE.txt), rewritten for our terrain.
 */
import type RAPIER from '@dimforge/rapier3d-compat';
import type { AudioSystem, SoundId } from '../core/audio';
import type { StepGround } from '../core/footstepSynth';
import { ISLAND_SIZE, SEA_LEVEL, TRAIL_MASK_SIZE, type Terrain } from '../world/terrain';
import { colliderSurface } from '../world/surfaces';
import type { PlayerController } from './controller';

const LOOK_EVERY = 0.5;
/** Feet are this far below the body's middle; the ray reaches a little further. */
const RAY_LENGTH = 1.6;
/** Off the ground longer than this counts as in the air (a short step down still makes a sound). */
const AIR_GRACE = 0.2;
/** Water at least this deep over the ground splashes. */
const WADE_DEPTH = 0.1;
/** Trail wear (0 to 1) from which a path counts as dirt. */
const TRAIL_DIRT = 0.45;

const SOUND: Record<StepGround, SoundId> = {
  grass: 'step_grass', dirt: 'step_dirt', sand: 'step_sand',
  rock: 'step_rock', wood: 'step_wood', water: 'step_water',
};

export class Footsteps {
  /** What you are standing on, as of the last check. */
  ground: StepGround = 'grass';
  private timer = 0;
  private look = 0;
  private air = 0;
  private ray: RAPIER.Ray;

  constructor(
    private rapier: typeof RAPIER,
    private world: RAPIER.World,
    private terrain: Terrain,
    private player: PlayerController,
    private audio: AudioSystem,
  ) {
    this.ray = new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 });
    audio.prepare(Object.values(SOUND)); // made while loading, so the first step never stutters
  }

  update(dt: number, moving: boolean): void {
    this.air = this.player.onGround ? 0 : this.air + dt;
    this.look -= dt;
    this.timer -= dt;
    if (moving && this.look <= 0) {
      this.look = LOOK_EVERY;
      this.ground = this.check();
    }
    // "floating" is also true on the jetty over deep water, so swimming means feet down at the surface.
    const swimming = this.player.floating && this.player.body.translation().y - 0.95 < SEA_LEVEL + 0.5;
    const onFoot = !swimming && this.air < AIR_GRACE;
    if (moving && onFoot && this.timer <= 0) {
      const crouching = this.player.crouching;
      this.audio.play(SOUND[this.ground], crouching ? 0.2 : 0.45); // crouched steps are soft and slow
      this.timer = this.player.isSprinting ? 0.3 : crouching ? 0.6 : 0.45;
    }
    if (!moving) this.timer = Math.max(this.timer, 0.12);
  }

  private check(): StepGround {
    const p = this.player.body.translation();
    const t = this.terrain;
    const h = t.heightAt(p.x, p.z);
    const inLake = Math.hypot(p.x - t.lakeCenter.x, p.z - t.lakeCenter.y) < t.lakeRadius;
    const water = inLake ? t.lakeLevel : SEA_LEVEL;
    const feet = p.y - 0.95;
    // Wading: the ground under you is under water, and you are not up on a jetty.
    if (h < water - WADE_DEPTH && feet < water + 0.3) return 'water';

    this.ray.origin = { x: p.x, y: p.y, z: p.z };
    const hit = this.world.castRay(
      this.ray, RAY_LENGTH, true, this.rapier.QueryFilterFlags.EXCLUDE_SENSORS,
      undefined, undefined, this.player.body,
    );
    if (!hit) return this.ground; // in the air: keep the last one
    const label = colliderSurface.get(hit.collider.handle);
    if (label === 'terrain') return this.terrainGround(p.x, p.z);
    return label ?? 'wood';
  }

  private terrainGround(x: number, z: number): StepGround {
    const n = TRAIL_MASK_SIZE;
    const ix = Math.round((x / ISLAND_SIZE + 0.5) * n - 0.5);
    const iz = Math.round((z / ISLAND_SIZE + 0.5) * n - 0.5);
    if (ix >= 0 && iz >= 0 && ix < n && iz < n) {
      const wear = (this.terrain.trailMap.image.data as Uint8Array)[iz * n + ix] / 255;
      if (wear > TRAIL_DIRT) return 'dirt';
    }
    const g = this.terrain.groundAt(x, z);
    const grass = g.grass + g.dry;
    if (g.rock >= g.sand && g.rock >= grass) return 'rock';
    if (g.sand >= grass) return 'sand';
    return g.earth > 0.5 ? 'dirt' : 'grass';
  }
}
