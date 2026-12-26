/**
 * First-person player: Rapier kinematic character controller (capsule),
 * WASD + sprint + crouch + jump at fixed timestep, mouse look at render rate.
 * Visual camera position interpolates between the last two logic ticks.
 */
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { Input } from '../core/input';
import type { ActionBus } from '../core/actions';
import type { System } from '../core/loop';
import { cheats } from '../dev/cheats';
import { hasItem } from '../survival/crafting';
import { ISLAND_SIZE, SEA_LEVEL } from '../world/terrain';
import { BOW_DRAW_WALK_FACTOR } from '../survival/items';

const WALK_SPEED = 4.4;
const RUN_SPEED = 7.2;
const JUMP_VELOCITY = 6.8;
const GRAVITY = -18;
const EYE_HEIGHT = 0.72; // offset from capsule center (center ≈ 0.95m above feet)
const CAPSULE_HALF_HEIGHT = 0.6;
const CAPSULE_RADIUS = 0.35;
const MOUSE_SENSITIVITY = 0.0022;
/** Crouching (hold C): slower and quieter, and animals see you from half as far. */
const CROUCH_FACTOR = 0.5;
/** How far the eyes drop when crouched (m), and how fast they get there (per second). */
const CROUCH_DROP = 0.45;
const CROUCH_RATE = 6;
const MAX_PITCH = Math.PI / 2 - 0.05;
/** Sitting on the sand at the start of a new game: eyes this much lower than standing (m). */
const SEAT_DROP = 0.8;
/** Getting up takes about a second and a half: slow, like a stretch. */
const STAND_RATE = 0.7;

/** Ground this far below the waterline (m) is too deep to walk into. */
const WADE_LIMIT = -1.3;
/** Deeper than this you float: on a raft (paddle held) or swimming slowly. */
const FLOAT_DEPTH = -1.1;
/** Capsule center above the water while floating (feet just above the surface). */
const FLOAT_CENTER = SEA_LEVEL + 0.15 + CAPSULE_HALF_HEIGHT + CAPSULE_RADIUS;
const SWIM_FACTOR = 0.45;
const SAIL_FACTOR = 1.6;
/** Rafts turn back this far from the island center. */
const RAFT_RANGE = ISLAND_SIZE * 0.8;

export class PlayerController implements System {
  yaw = 0;
  pitch = 0;
  /** True while floating on the raft (main shows the raft mesh under the player). */
  onRaft = false;
  /** True while in deep water, on a raft or swimming. */
  floating = false;
  /** True while actually running (moving + Shift + energy left) — drains energy. */
  isSprinting = false;
  /** True while C is held on foot: slower, quieter, harder for animals to see. */
  crouching = false;
  /**
   * Sitting on the beach at the start of a new game (Chris, Dec 26). No walking
   * or jumping, only looking around, until main.ts calls standUp().
   */
  seated = false;
  /** 1 sitting to 0 standing, at the last two ticks, so getting up is smooth. */
  private prevSeat = 0;
  private currSeat = 0;
  /** Space that stood you up does not also jump: it must be let go first. */
  private jumpHeld = false;
  /** Mouse-look multiplier from the settings menu. */
  sensitivity = 1;

  /** Public so raycasts (interaction) can exclude the player's own body. */
  readonly body: RAPIER.RigidBody;
  private collider: RAPIER.Collider;
  private controller: RAPIER.KinematicCharacterController;
  private velocityY = 0;
  private grounded = false;
  /** True while standing on something (false in the air, mid-jump). */
  get onGround(): boolean {
    return this.grounded;
  }
  private prevPos = new THREE.Vector3();
  private currPos = new THREE.Vector3();
  /** 0 standing to 1 fully down, at the last two ticks, so the camera dips smoothly. */
  private prevCrouch = 0;
  private currCrouch = 0;

  constructor(
    rapier: typeof RAPIER,
    private world: RAPIER.World,
    private input: Input,
    private bus: ActionBus,
    spawn: THREE.Vector3,
  ) {
    this.body = world.createRigidBody(
      rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, spawn.y, spawn.z),
    );
    this.collider = world.createCollider(
      rapier.ColliderDesc.capsule(CAPSULE_HALF_HEIGHT, CAPSULE_RADIUS),
      this.body,
    );
    this.controller = world.createCharacterController(0.06);
    this.controller.enableAutostep(0.45, 0.25, true);
    this.controller.enableSnapToGround(0.35);
    this.controller.setMaxSlopeClimbAngle((55 * Math.PI) / 180);
    this.controller.setApplyImpulsesToDynamicBodies(false);

    this.prevPos.copy(spawn);
    this.currPos.copy(spawn);
    const [x, y, z] = bus.state.player.pos;
    if (x !== 0 || y !== 5 || z !== 0) {
      // Restored state overrides the fresh spawn.
      this.teleport(new THREE.Vector3(x, y, z));
    }
    this.yaw = bus.state.player.yaw;
    this.pitch = bus.state.player.pitch;
  }

  /** Set by main.ts: terrain height at (x, z), used to rescue a player who fell through. */
  groundHeight: ((x: number, z: number) => number) | null = null;
  /** Set by main.ts: how far the bow is pulled (0..1). Pulling slows you and stops a sprint. */
  bowDraw: (() => number) | null = null;

  /** Fixed-timestep movement. */
  update(dt: number): void {
    const input = this.input;
    // Movement input only while pointer-locked — with a free cursor (Σακίδιο,
    // pause) gravity still applies but keys are ignored.
    const locked = input.pointerLocked && this.currSeat === 0;
    let forward = 0;
    let strafe = 0;
    if (locked && input.isDown('KeyW')) forward += 1;
    if (locked && input.isDown('KeyS')) forward -= 1;
    if (locked && input.isDown('KeyD')) strafe += 1;
    if (locked && input.isDown('KeyA')) strafe -= 1;

    const wantSprint = input.isDown('ShiftLeft') || input.isDown('ShiftRight');
    const canSprint = this.bus.state.survival.energy > 2;
    const flying = cheats.fly;
    // Afloat: a raft with the paddle held goes anywhere near the island; without one you swim.
    const st = this.bus.state;
    const p = this.body.translation();
    const groundHere = this.groundHeight ? this.groundHeight(p.x, p.z) : 0;
    const rafting = hasItem(st, 'raft') && st.player.equippedWeapon === 'paddle';
    this.floating = !flying && groundHere < FLOAT_DEPTH;
    this.onRaft = this.floating && rafting;
    // Ctrl is left out on purpose: Ctrl+W while walking would close the browser tab.
    this.crouching = locked && !flying && !this.floating && input.isDown('KeyC');
    const draw = this.bowDraw?.() ?? 0;
    const sprintOk = canSprint && !this.floating && !this.crouching && draw === 0;
    const waterFactor = !this.floating ? 1 : this.onRaft ? (hasItem(st, 'sail') ? SAIL_FACTOR : 1) : SWIM_FACTOR;
    const drawFactor = 1 - (1 - BOW_DRAW_WALK_FACTOR) * draw;
    const speed = (wantSprint && sprintOk ? RUN_SPEED : WALK_SPEED)
      * (this.crouching ? CROUCH_FACTOR : 1) * cheats.speed * (flying ? 1.6 : 1) * waterFactor * drawFactor;
    const move = new THREE.Vector3(strafe, 0, -forward);
    this.isSprinting = wantSprint && sprintOk && move.lengthSq() > 0;
    if (move.lengthSq() > 0) {
      move.normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw).multiplyScalar(speed * dt);
    }

    // The sea is deep past a certain point: stop at the water's edge (waist deep).
    // Try to slide along the shore instead of stopping dead.
    if (!flying && !rafting && this.groundHeight && (move.x !== 0 || move.z !== 0)) {
      const p0 = this.body.translation();
      const here = this.groundHeight(p0.x, p0.z);
      const blocked = (dx: number, dz: number) => {
        const g = this.groundHeight!(p0.x + dx, p0.z + dz);
        return g < WADE_LIMIT && g < here;
      };
      if (blocked(move.x, move.z)) {
        if (!blocked(move.x, 0)) move.z = 0;
        else if (!blocked(0, move.z)) move.x = 0;
        else { move.x = 0; move.z = 0; }
      }
    }

    // The raft stays near the island: no paddling out of the world.
    if (rafting && Math.hypot(p.x + move.x, p.z + move.z) > RAFT_RANGE) {
      move.x = 0;
      move.z = 0;
    }

    if (this.floating) {
      // Bob on the surface: no gravity, no jumping.
      this.velocityY = 0;
      move.y = FLOAT_CENTER - p.y;
    } else if (flying) {
      const up = (locked && input.isDown('Space') ? 1 : 0)
        - (locked && (input.isDown('KeyC') || input.isDown('ControlLeft')) ? 1 : 0);
      this.velocityY = 0;
      move.y = up * 9 * cheats.speed * dt;
    } else {
      if (!input.isDown('Space')) this.jumpHeld = false;
      if (locked && this.grounded && input.isDown('Space') && !this.jumpHeld) {
        this.velocityY = JUMP_VELOCITY;
        this.grounded = false;
      }
      this.velocityY += GRAVITY * dt;
      move.y = this.velocityY * dt;
    }

    this.controller.computeColliderMovement(this.collider, { x: move.x, y: move.y, z: move.z });
    const corrected = this.controller.computedMovement();
    this.grounded = this.controller.computedGrounded();
    if (this.grounded && this.velocityY < 0) this.velocityY = 0;

    const pos = this.body.translation();
    const next = { x: pos.x + corrected.x, y: pos.y + corrected.y, z: pos.z + corrected.z };
    // Safety net: if the player ever ends up under the ground (bad save, physics
    // hiccup), put them back on the surface instead of falling forever.
    if (this.groundHeight) {
      const ground = this.groundHeight(next.x, next.z);
      if (next.y < ground - 2) {
        this.teleport(new THREE.Vector3(next.x, ground + 1.5, next.z));
        return;
      }
    }
    this.body.setNextKinematicTranslation(next);

    this.prevPos.copy(this.currPos);
    this.currPos.set(next.x, next.y, next.z);
    this.prevCrouch = this.currCrouch;
    const step = CROUCH_RATE * dt;
    this.currCrouch = this.crouching ? Math.min(1, this.currCrouch + step) : Math.max(0, this.currCrouch - step);
    this.prevSeat = this.currSeat;
    this.currSeat = this.seated ? 1 : Math.max(0, this.currSeat - STAND_RATE * dt);

    this.bus.dispatch({
      type: 'SET_PLAYER_TRANSFORM',
      pos: [next.x, next.y, next.z],
      yaw: this.yaw,
      pitch: this.pitch,
    });
  }

  /** Render-rate mouse look. */
  applyLook(): void {
    const { dx, dy } = this.input.consumeMouseDelta();
    const factor = MOUSE_SENSITIVITY * this.sensitivity;
    this.yaw -= dx * factor;
    this.pitch = THREE.MathUtils.clamp(this.pitch - dy * factor, -MAX_PITCH, MAX_PITCH);
  }

  /** Interpolated eye position for the camera (alpha ∈ [0,1] between ticks). */
  getEyePosition(alpha: number, out: THREE.Vector3): THREE.Vector3 {
    out.lerpVectors(this.prevPos, this.currPos, alpha);
    const crouch = this.prevCrouch + (this.currCrouch - this.prevCrouch) * alpha;
    const seat = this.prevSeat + (this.currSeat - this.prevSeat) * alpha;
    // Ease in and out, so the rise starts and ends gently.
    const s = seat * seat * (3 - 2 * seat);
    out.y += EYE_HEIGHT - CROUCH_DROP * crouch - SEAT_DROP * s;
    return out;
  }

  /** Sit down at once (new game). */
  sitDown(): void {
    this.seated = true;
    this.prevSeat = 1;
    this.currSeat = 1;
  }

  /** Get up from the sand; walking comes back once fully up. */
  standUp(): void {
    if (!this.seated) return;
    this.seated = false;
    this.jumpHeld = true;
  }

  /** Sitting, or still getting up. */
  get sitting(): boolean {
    return this.currSeat > 0;
  }

  teleport(pos: THREE.Vector3): void {
    this.body.setTranslation({ x: pos.x, y: pos.y, z: pos.z }, true);
    this.prevPos.copy(pos);
    this.currPos.copy(pos);
    this.velocityY = 0;
  }

  /** Keep unused param warnings away — world reserved for future queries (water, raycasts). */
  get physicsWorld(): RAPIER.World {
    return this.world;
  }
}
