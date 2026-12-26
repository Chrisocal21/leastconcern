/**
 * Wildlife (PLAN Phase 5α): rabbits & deer (prey — flee), boars (neutral —
 * retaliate when hit), wolves (night pack hunters, afraid of campfires).
 *
 * Animals notice the player by sight and sound (senses.ts), not at a fixed
 * distance: sneaking, standing still, rain and darkness all help the hunter.
 *
 * AI is a small FSM (idle → wander → flee/chase → attack) with cheap
 * steering: animals walk on the analytic terrain surface and turn away from
 * steep slopes and water — no physics bodies, no navmesh (per PLAN).
 *
 * Animals are transient runtime entities, NOT saved in GameState: the
 * population repopulates deterministically-enough from spawn rules on load.
 * Loot and player damage still flow through the action bus.
 */
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import type { ActionBus } from '../core/actions';
import { FIRE_TYPES, isNight } from '../core/GameState';
import type { System } from '../core/loop';
import type { Terrain } from '../world/terrain';
import type { Structures } from '../building/structures';
import { mulberry32 } from '../world/rng';
import { isSkinningBlade, type ItemId } from '../survival/items';
import { HealthBar } from './healthBar';
import { disposeObject3D } from '../core/three-utils';
import { HEARING, PREDATOR, SIGHT, TOUCH_RANGE, inView, sightRange, stepNoise, type PlayerSign } from './senses';
import { animalModelVersion, buildSkin, buildSolid, disposeSkin, disposeSolid, hasAnimalModel, poseSkin, type AnimalSkin } from './animalModels';

export type AnimalKind = 'rabbit' | 'deer' | 'boar' | 'wolf' | 'chicken';
type AnimalState = 'idle' | 'wander' | 'flee' | 'chase' | 'dead';

interface AnimalDef {
  hp: number;
  walkSpeed: number;
  runSpeed: number;
  attackDamage: number;
  attackRange: number;
  attackCooldown: number;
  giveUpRange: number;
  loot: Array<{ itemId: ItemId; count: number }>;
  cap: number;
  nightOnly: boolean;
  /** Terrain band the kind spawns in (biotope). */
  spawnHeight: [number, number];
  /** Health bar hover height. */
  barHeight: number;
}

const DEFS: Record<AnimalKind, AnimalDef> = {
  rabbit: {
    hp: 12, walkSpeed: 1.3, runSpeed: 5.2,
    attackDamage: 0, attackRange: 0, attackCooldown: 0, giveUpRange: 0,
    loot: [{ itemId: 'meat_raw', count: 1 }, { itemId: 'bone', count: 1 }],
    cap: 14, nightOnly: false, spawnHeight: [1.5, 12], barHeight: 0.75,
  },
  deer: {
    hp: 35, walkSpeed: 1.7, runSpeed: 6.6,
    attackDamage: 0, attackRange: 0, attackCooldown: 0, giveUpRange: 0,
    loot: [{ itemId: 'meat_raw', count: 2 }, { itemId: 'hide', count: 1 }, { itemId: 'bone', count: 1 }],
    cap: 12, nightOnly: false, spawnHeight: [2.5, 20], barHeight: 2.0,
  },
  boar: {
    hp: 55, walkSpeed: 1.4, runSpeed: 6.0,
    attackDamage: 12, attackRange: 1.9, attackCooldown: 1.3, giveUpRange: 32,
    loot: [{ itemId: 'meat_raw', count: 2 }, { itemId: 'hide', count: 1 }, { itemId: 'bone', count: 1 }],
    cap: 9, nightOnly: false, spawnHeight: [2.5, 22], barHeight: 1.2,
  },
  // Feral chickens on the low ground near the coast: quick, skittish, easy meat.
  chicken: {
    hp: 6, walkSpeed: 0.55, runSpeed: 3.4,
    attackDamage: 0, attackRange: 0, attackCooldown: 0, giveUpRange: 0,
    loot: [{ itemId: 'meat_raw', count: 1 }],
    cap: 9, nightOnly: false, spawnHeight: [1.2, 8], barHeight: 0.6,
  },
  wolf: {
    hp: 40, walkSpeed: 1.9, runSpeed: 6.9,
    attackDamage: 9, attackRange: 1.8, attackCooldown: 1.1, giveUpRange: 45,
    loot: [{ itemId: 'meat_raw', count: 1 }, { itemId: 'hide', count: 1 }, { itemId: 'bone', count: 1 }],
    cap: 3, nightOnly: true, spawnHeight: [2, 24], barHeight: 1.35,
  },
};

/** Wolves will not step closer than this to a campfire (LORE: fear of fire). */
const FIRE_FEAR_RADIUS = 8;
const PASSIVE_RESPAWN_INTERVAL = 30; // seconds between top-up attempts (was 45; more animals, Dec 26)
const DEAD_DESPAWN_TIME = 1.8;
/** Seconds between an animal's looks and listens (each gets a random part on top). */
const SENSE_EVERY = 0.25;
/** How far a hit or a kill is heard by other animals (m): the herd scatters. */
const HURT_NOISE = 14;
/** Stops a frightened animal running forever if it cannot get far enough away (s). */
const FLEE_MAX_OVERTIME = 8;

interface Animal {
  id: string;
  kind: AnimalKind;
  pos: THREE.Vector3;
  /** Position and heading at the previous logic tick, for smooth drawing between ticks. */
  prevPos: THREE.Vector3;
  prevYaw: number;
  /** Heading it is facing and moving along. Turns toward desiredYaw at a natural rate. */
  yaw: number;
  desiredYaw: number;
  /** Current ground speed (m/s): speeds up and slows down instead of snapping. */
  speed: number;
  /** Knock-back velocity from a hit, fading fast. */
  knockX: number;
  knockZ: number;
  /** Slope under it along its heading (radians, nose up positive). */
  pitch: number;
  visPitch: number;
  hp: number;
  state: AnimalState;
  stateTimer: number;
  attackTimer: number;
  /** Counts down through the lunge of a bite or charge. */
  attackAnim: number;
  flashTimer: number;
  deadTimer: number;
  moving: boolean;
  /** Head down, eating, while it stands still. */
  graze: boolean;
  /** Gait cycle position, in whole strides. */
  phase: number;
  /** Per-animal offset so a herd does not breathe in step. */
  seedOffset: number;
  rig: Rig;
  healthBar: HealthBar;
  /** Seconds until it next looks and listens for the player. */
  senseTimer: number;
  /** Seconds left standing alert, head up, watching where a noise came from. */
  alert: number;
  /** Where it last noticed the player or a noise: it runs from, or watches, this spot. */
  lastX: number;
  lastZ: number;
}

/**
 * A simple puppet: the root carries position and heading, the body carries
 * tilt and bob, and legs, head and tail hang from pivots so they can swing.
 * Shapes are placeholders until the real models arrive; the motion code only
 * needs the pivots.
 */
interface Rig {
  root: THREE.Group;
  body: THREE.Group;
  /** Hip pivots, in the order front-left, front-right, back-left, back-right. */
  legs: THREE.Object3D[];
  head: THREE.Object3D | null;
  tail: THREE.Object3D | null;
  /** Resting tail angle. */
  tailRest: number;
  legLen: number;
  mats: THREE.MeshStandardMaterial[];
  /** The real model and its clips, when it has loaded; then legs, head and tail are unused. */
  skin: AnimalSkin | null;
  /** Smoothed head bend for the model (radians, nose down positive). */
  headPose: number;
  /** A one-piece model with no bones: the whole body rocks, bobs and pecks. */
  solid: THREE.Object3D | null;
}

/** Leg timing as fractions of a stride (front-left, front-right, back-left, back-right). */
const WALK_GAIT = [0.25, 0.75, 0, 0.5]; // four-beat walk: back-left, front-left, back-right, front-right
const RUN_GAIT = [0.5, 0.6, 0, 0.1]; // gallop: back pair, then front pair
const LUNGE_TIME = 0.35;
/** Matches the 30 Hz logic tick in core/loop.ts. */
const LOGIC_DT = 1 / 30;

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const approach = (v: number, target: number, step: number) =>
  v < target ? Math.min(target, v + step) : Math.max(target, v - step);

function buildAnimalRig(kind: AnimalKind): Rig {
  const mats: THREE.MeshStandardMaterial[] = [];
  const mat = (color: number) => {
    const m = new THREE.MeshStandardMaterial({ color, roughness: 1, flatShading: true });
    mats.push(m);
    return m;
  };
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const skin = buildSkin(kind, mats);
  if (skin) {
    // The model already faces +Z, the root's forward.
    body.add(skin.model);
    return { root, body, legs: [], head: null, tail: null, tailRest: 0, legLen: 0.3, mats, skin, headPose: 0, solid: null };
  }
  const solid = buildSolid(kind, mats);
  if (solid) {
    body.add(solid);
    return { root, body, legs: [], head: null, tail: null, tailRest: 0, legLen: 0.12, mats, skin: null, headPose: 0, solid };
  }
  // The shapes are built nose along +X; the root faces +Z (yaw 0).
  body.rotation.y = -Math.PI / 2;

  const add = (parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  };
  const pivot = (parent: THREE.Object3D, x: number, y: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    parent.add(g);
    return g;
  };
  const legs: THREE.Object3D[] = [];
  const addLegs = (fx: number, bx: number, hz: number, hipY: number, len: number, t: number, m: THREE.Material) => {
    for (const [x, z] of [[fx, -hz], [fx, hz], [bx, -hz], [bx, hz]]) {
      const hip = pivot(body, x, hipY, z);
      add(hip, new THREE.BoxGeometry(t, len, t), m, 0, -len / 2, 0);
      legs.push(hip);
    }
  };

  let head: THREE.Object3D | null = null;
  let tail: THREE.Object3D | null = null;
  let tailRest = 0;
  let legLen = 0.3;

  switch (kind) {
    case 'chicken': {
      const feathers = mat(0xb5824e);
      add(body, new THREE.SphereGeometry(0.13, 6, 5).scale(1.3, 1, 1), feathers, 0, 0.2, 0);
      head = pivot(body, 0.13, 0.3, 0);
      add(head, new THREE.SphereGeometry(0.06, 6, 5), feathers, 0.03, 0.03, 0);
      add(head, new THREE.BoxGeometry(0.05, 0.02, 0.02), mat(0xd9b25a), 0.1, 0.02, 0);
      legLen = 0.12;
      break;
    }
    case 'rabbit': {
      const fur = mat(0xb08d63);
      add(body, new THREE.SphereGeometry(0.16, 6, 5).scale(1.3, 1, 1), fur, 0, 0.16, 0);
      head = pivot(body, 0.14, 0.2, 0);
      add(head, new THREE.SphereGeometry(0.1, 6, 5), fur, 0.06, 0.04, 0);
      add(head, new THREE.BoxGeometry(0.03, 0.16, 0.05), fur, 0.1, 0.18, 0.04);
      add(head, new THREE.BoxGeometry(0.03, 0.16, 0.05), fur, 0.1, 0.18, -0.04);
      legLen = 0.15;
      break;
    }
    case 'deer': {
      const fur = mat(0xa8815a);
      add(body, new THREE.BoxGeometry(0.95, 0.5, 0.42), fur, 0, 0.85, 0);
      addLegs(0.35, -0.35, 0.14, 0.645, 0.65, 0.09, fur);
      head = pivot(body, 0.4, 0.98, 0);
      const neck = add(head, new THREE.BoxGeometry(0.16, 0.5, 0.16), fur, 0.1, 0.27, 0);
      neck.rotation.z = -0.5;
      add(head, new THREE.BoxGeometry(0.3, 0.16, 0.16), fur, 0.28, 0.52, 0);
      const antler = mat(0x6b4a2b);
      add(head, new THREE.BoxGeometry(0.04, 0.22, 0.04), antler, 0.22, 0.7, 0.07);
      add(head, new THREE.BoxGeometry(0.04, 0.22, 0.04), antler, 0.22, 0.7, -0.07);
      tail = pivot(body, -0.47, 1.0, 0);
      add(tail, new THREE.BoxGeometry(0.06, 0.13, 0.08), mat(0xe0d4bc), 0, -0.06, 0);
      legLen = 0.65;
      break;
    }
    case 'boar': {
      const fur = mat(0x5a4633);
      add(body, new THREE.BoxGeometry(0.9, 0.52, 0.48), fur, 0, 0.48, 0);
      addLegs(0.3, -0.3, 0.15, 0.345, 0.35, 0.1, fur);
      head = pivot(body, 0.4, 0.5, 0);
      add(head, new THREE.BoxGeometry(0.3, 0.32, 0.34), fur, 0.15, -0.05, 0);
      add(head, new THREE.BoxGeometry(0.12, 0.12, 0.14), mat(0x8f7a68), 0.34, -0.12, 0);
      legLen = 0.35;
      break;
    }
    case 'wolf': {
      const fur = mat(0x8a8f96);
      add(body, new THREE.BoxGeometry(0.85, 0.42, 0.36), fur, 0, 0.62, 0);
      addLegs(0.3, -0.3, 0.12, 0.445, 0.45, 0.08, fur);
      head = pivot(body, 0.4, 0.74, 0);
      add(head, new THREE.BoxGeometry(0.28, 0.24, 0.24), fur, 0.12, -0.02, 0);
      add(head, new THREE.BoxGeometry(0.16, 0.1, 0.12), fur, 0.3, -0.08, 0);
      add(head, new THREE.BoxGeometry(0.05, 0.09, 0.05), fur, 0.04, 0.16, 0.08);
      add(head, new THREE.BoxGeometry(0.05, 0.09, 0.05), fur, 0.04, 0.16, -0.08);
      tail = pivot(body, -0.42, 0.74, 0);
      add(tail, new THREE.BoxGeometry(0.35, 0.09, 0.09), fur, -0.175, 0, 0);
      tailRest = 0.4;
      tail.rotation.z = tailRest;
      legLen = 0.45;
      break;
    }
  }
  return { root, body, legs, head, tail, tailRest, legLen, mats, skin: null, headPose: 0, solid: null };
}

export class AnimalSystem implements System {
  readonly group = new THREE.Group();
  onPlayerHit: (() => void) | null = null;
  /** at: where it died, so the sound can come from there. */
  onKill: ((kind: AnimalKind, at: THREE.Vector3) => void) | null = null;
  /** Mobile firelight (the player's lit torch), or null. Set by main. */
  litTorch: { x: number; z: number } | null = null;
  /** Shield check: given the attacker's position, is this hit blocked? Set by main. */
  playerBlock: ((x: number, z: number) => boolean) | null = null;
  onBlocked: (() => void) | null = null;
  /** How the player moves right now. Set by main each frame. */
  playerSign: PlayerSign = { crouching: false, sprinting: false, moving: false, torchLit: false };
  /** 0 clear to 1 full rain. Set by main each frame. */
  rain = 0;

  private animals = new Map<string, Animal>();

  /** Position of the closest living animal of this kind, or null if none is out. */
  nearest(kind: AnimalKind, x: number, z: number): THREE.Vector3 | null {
    let best: THREE.Vector3 | null = null;
    let bestD = Infinity;
    for (const a of this.animals.values()) {
      if (a.kind !== kind || a.state === 'dead') continue;
      const d = (a.pos.x - x) ** 2 + (a.pos.z - z) ** 2;
      if (d < bestD) { bestD = d; best = a.pos; }
    }
    return best;
  }
  private nextId = 0;
  private rand: () => number;
  private respawnTimer = 0;
  private tmp = new THREE.Vector3();
  /** Seconds since the last logic tick: blends drawn animals between ticks. */
  private sinceTick = 0;
  private clock = 0;
  private skinVersion = animalModelVersion();
  private camPos = new THREE.Vector3();

  constructor(
    private terrain: Terrain,
    private structures: Structures,
    private bus: ActionBus,
    seed: number,
    private rapier: typeof RAPIER,
    private physicsWorld: RAPIER.World,
  ) {
    this.rand = mulberry32(seed ^ 0x3010f);
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__animals = this;
    // Initial population, away from the player's start.
    for (const kind of ['rabbit', 'deer', 'boar', 'chicken'] as AnimalKind[]) {
      for (let i = 0; i < DEFS[kind].cap; i++) this.trySpawn(kind, 25, 240);
    }
  }

  /** Fixed-timestep AI. */
  update(dt: number): void {
    const [px, , pz] = this.bus.state.player.pos;
    const night = isNight(this.bus.state);

    this.respawnTimer += dt;
    if (this.respawnTimer >= PASSIVE_RESPAWN_INTERVAL) {
      this.respawnTimer = 0;
      this.topUpPopulation(night);
    }

    this.sinceTick = 0;
    for (const animal of this.animals.values()) {
      const def = DEFS[animal.kind];
      animal.prevPos.copy(animal.pos);
      animal.prevYaw = animal.yaw;
      animal.stateTimer -= dt;
      animal.attackTimer = Math.max(0, animal.attackTimer - dt);

      if (animal.state === 'dead') {
        animal.deadTimer -= dt;
        if (animal.deadTimer <= 0) this.despawn(animal.id);
        continue;
      }

      // Wolves melt away at dawn.
      if (def.nightOnly && !night) {
        this.kill(animal, false);
        continue;
      }

      const distToPlayer = Math.hypot(animal.pos.x - px, animal.pos.z - pz);
      animal.alert = Math.max(0, animal.alert - dt);
      animal.senseTimer -= dt;
      if (animal.senseTimer <= 0) {
        animal.senseTimer = SENSE_EVERY + this.rand() * 0.15;
        this.sense(animal, distToPlayer, px, pz, night);
      }
      this.think(animal, def, distToPlayer, px, pz);
      this.move(animal, def, dt, px, pz);
    }
  }

  /**
   * Per render frame: blend between logic ticks, then pose the puppet. Legs
   * swing in a four-beat walk or a gallop, timed to the real ground speed so
   * feet do not skate. Heads graze, lunge and bob; tails wag and flag.
   */
  updateVisual(dt: number, camera: THREE.Camera): void {
    this.sinceTick += dt;
    this.clock += dt;
    const alpha = Math.min(1, this.sinceTick / LOGIC_DT);
    if (this.skinVersion !== animalModelVersion()) {
      // A model finished loading: swap it in for the puppets already out.
      this.skinVersion = animalModelVersion();
      for (const animal of this.animals.values()) {
        if (!animal.rig.skin && !animal.rig.solid && animal.state !== 'dead' && hasAnimalModel(animal.kind)) this.swapRig(animal);
      }
    }
    camera.getWorldPosition(this.camPos);
    for (const animal of this.animals.values()) {
      animal.healthBar.update(dt, camera);
      const r = animal.rig;
      r.root.position.lerpVectors(animal.prevPos, animal.pos, alpha);
      r.root.rotation.y = animal.prevYaw + wrapAngle(animal.yaw - animal.prevYaw) * alpha;

      if (animal.flashTimer > 0) {
        animal.flashTimer -= dt;
        const k = Math.max(0, animal.flashTimer / 0.25);
        for (const m of r.mats) m.emissive.setRGB(k * 0.8, 0, 0);
      }

      if (animal.state === 'dead') {
        // Fall onto its side and sink.
        r.root.rotation.z += dt * 2.2 * (r.root.rotation.z < 1.4 ? 1 : 0);
        r.root.position.y = animal.pos.y - (DEAD_DESPAWN_TIME - animal.deadTimer) * 0.15;
        continue;
      }

      const def = DEFS[animal.kind];
      const sp = animal.speed;
      const running = sp > def.walkSpeed * 1.6;
      // One stride covers about this much ground, so the legs match the speed.
      const stride = r.legLen * (running ? 3.4 : 2.4);
      animal.phase += (sp / stride) * dt;
      const p = animal.phase * Math.PI * 2;
      const amt = Math.min(1, sp / def.walkSpeed);
      const t = this.clock + animal.seedOffset;

      let bob = 0;
      let rock = 0;
      if (r.skin) {
        // The model's own clips move the legs and body.
      } else if (r.solid) {
        // One solid piece: a quick waddle, rocking from foot to foot.
        bob = Math.abs(Math.sin(p)) * (running ? 0.04 : 0.02) * amt;
      } else if (animal.kind === 'rabbit' || animal.kind === 'chicken') {
        // Rabbits hop: up and nose-high on take-off, nose-down on landing.
        bob = Math.max(0, Math.sin(p)) * (running ? 0.2 : 0.09) * amt;
        rock = Math.cos(p) * 0.25 * amt;
      } else {
        const gait = running ? RUN_GAIT : WALK_GAIT;
        const amp = (running ? 0.75 : 0.42) * amt;
        for (let i = 0; i < r.legs.length; i++) {
          const target = Math.sin(p + gait[i] * Math.PI * 2) * amp;
          // Ease toward the pose so starting and stopping do not snap.
          r.legs[i].rotation.z += (target - r.legs[i].rotation.z) * Math.min(1, dt * 18);
        }
        bob = running ? Math.abs(Math.sin(p)) * 0.07 * amt : Math.abs(Math.sin(p * 2)) * 0.02 * amt;
        rock = running ? Math.sin(p) * 0.08 * amt : 0;
      }

      let lunge = 0;
      if (animal.attackAnim > 0) {
        animal.attackAnim = Math.max(0, animal.attackAnim - dt);
        lunge = Math.sin(Math.PI * (1 - animal.attackAnim / LUNGE_TIME));
      }

      animal.visPitch += (animal.pitch - animal.visPitch) * Math.min(1, dt * 6);
      // Slow breathing while standing.
      const breathe = sp < 0.05 ? Math.sin(t * 2.2) * 0.012 : 0;
      r.body.position.set(0, bob, lunge * 0.25);
      let tilt = animal.visPitch + rock - lunge * 0.1;
      if (r.solid) {
        // Pecking at the ground while it stands, head bobbing while it walks.
        if (animal.state === 'idle' && animal.graze) tilt -= Math.max(0, Math.sin(t * 5)) ** 3 * 0.6;
        else if (sp > 0.05) tilt -= Math.abs(Math.sin(p)) * 0.08 * amt;
        r.body.rotation.z = Math.sin(p) * (running ? 0.08 : 0.14) * amt;
      }
      // The puppet's body is turned a quarter, so its pitch axis is Z; the models' is X (nose down positive).
      if (r.skin || r.solid) r.body.rotation.x = -tilt;
      else r.body.rotation.z = tilt;
      r.body.scale.y = 1 + breathe;

      if (r.head || r.skin) {
        let target = 0;
        if (animal.state === 'idle' && animal.graze) {
          // Head down, nibbling.
          target = (animal.kind === 'deer' ? -1.25 : animal.kind === 'boar' ? -0.5 : -0.35) + Math.sin(t * 4) * 0.06;
        } else if (sp > 0.05) {
          target = Math.sin(p * 2) * (running ? 0.08 : 0.05);
        } else if (animal.state === 'idle') {
          // Looking about.
          target = Math.sin(t * 0.7) * 0.08;
        }
        if (animal.kind === 'wolf' && animal.state === 'chase') target -= 0.18; // head low, hunting
        if (animal.kind === 'deer' && animal.state === 'flee') target += 0.12; // head high, alarmed
        target += lunge * (animal.kind === 'boar' ? 0.55 : -0.35); // boar tosses up, wolf snaps down
        if (r.head) r.head.rotation.z += (target - r.head.rotation.z) * Math.min(1, dt * 6);
        else r.headPose += (-target - r.headPose) * Math.min(1, dt * 6);
      }

      // Far animals keep their last pose: no one can see the legs from there.
      if (r.skin && r.root.position.distanceToSquared(this.camPos) < 90 * 90) {
        poseSkin(r.skin, dt, sp, def.walkSpeed, def.runSpeed, r.headPose);
      }

      if (r.tail) {
        if (animal.kind === 'deer') {
          // The white tail flags up when a deer bolts.
          const up = animal.state === 'flee' ? -2.0 : Math.sin(t * 1.3) * 0.1;
          r.tail.rotation.z += (up - r.tail.rotation.z) * Math.min(1, dt * 8);
        } else {
          // Wolf: streams out at a run, sways when slow.
          const rest = running ? 0.1 : r.tailRest;
          r.tail.rotation.z += (rest - r.tail.rotation.z) * Math.min(1, dt * 5);
          r.tail.rotation.y = running ? Math.sin(p) * 0.1 : Math.sin(t * 2.5) * 0.22;
        }
      }
    }
  }

  /** Best living animal in the aim cone, for the interaction raycast. */
  findTarget(eye: THREE.Vector3, dir: THREE.Vector3, range = 3.2): { id: string; kind: AnimalKind } | null {
    let best: Animal | null = null;
    let bestDist = range;
    for (const animal of this.animals.values()) {
      if (animal.state === 'dead') continue;
      this.tmp.copy(animal.pos).setY(animal.pos.y + 0.5).sub(eye);
      const dist = this.tmp.length();
      if (dist > bestDist) continue;
      this.tmp.normalize();
      if (this.tmp.dot(dir) < 0.9) continue;
      best = animal;
      bestDist = dist;
    }
    return best ? { id: best.id, kind: best.kind } : null;
  }

  /** Nearest living animal within `radius` of a point (arrow impacts). */
  hitTest(point: THREE.Vector3, radius: number): string | null {
    for (const animal of this.animals.values()) {
      if (animal.state === 'dead') continue;
      this.tmp.copy(animal.pos);
      this.tmp.y += 0.5;
      if (this.tmp.distanceTo(point) < radius) return animal.id;
    }
    return null;
  }

  /** Horizontal probe: a solid collider (wall, tree trunk) within a step ahead. */
  /** Distance to the nearest firelight — placed campfires or the held torch. */
  private fireDistance(x: number, z: number): number {
    let d = this.structures.nearestDistance(x, z, FIRE_TYPES);
    if (this.litTorch) d = Math.min(d, Math.hypot(x - this.litTorch.x, z - this.litTorch.z));
    return d;
  }

  private solidAhead(pos: THREE.Vector3, yaw: number): boolean {
    const ray = new this.rapier.Ray(
      { x: pos.x, y: pos.y + 0.55, z: pos.z },
      { x: Math.sin(yaw), y: 0, z: Math.cos(yaw) },
    );
    return (
      this.physicsWorld.castRay(ray, 0.9, true, this.rapier.QueryFilterFlags.EXCLUDE_SENSORS) !== null
    );
  }

  /** Nothing solid (wall, tree, terrain) between attacker and player. */
  private hasLineOfSight(from: THREE.Vector3, px: number, py: number, pz: number): boolean {
    const dist = Math.hypot(px - from.x, py - from.y, pz - from.z);
    if (dist < 0.5) return true;
    this.tmp.set((px - from.x) / dist, (py - from.y) / dist, (pz - from.z) / dist);
    const ray = new this.rapier.Ray(
      { x: from.x, y: from.y + 0.6, z: from.z },
      { x: this.tmp.x, y: this.tmp.y, z: this.tmp.z },
    );
    return this.physicsWorld.castRay(ray, dist - 0.45, true) === null;
  }

  damage(id: string, amount: number): void {
    const animal = this.animals.get(id);
    if (!animal || animal.state === 'dead') return;
    animal.hp -= amount;
    animal.flashTimer = 0.25;
    this.makeNoise(animal.pos.x, animal.pos.z, HURT_NOISE, animal);
    animal.healthBar.ping(animal.hp / DEFS[animal.kind].hp);
    if (animal.hp <= 0) {
      this.kill(animal, true);
      return;
    }
    // Hit reaction: a quick shove away from the player (slides, no teleport).
    const [px, , pz] = this.bus.state.player.pos;
    this.tmp.set(animal.pos.x - px, 0, animal.pos.z - pz);
    if (this.tmp.lengthSq() > 0) {
      this.tmp.normalize().multiplyScalar(5);
      animal.knockX = this.tmp.x;
      animal.knockZ = this.tmp.z;
    }
    // Prey bolts; boars and wolves turn on you.
    animal.state = DEFS[animal.kind].attackDamage > 0 ? 'chase' : 'flee';
    animal.stateTimer = 6;
    animal.lastX = px;
    animal.lastZ = pz;
  }

  /**
   * A sound at (x, z) that carries radius metres: footsteps, an arrow landing,
   * a hit. Animals that hear it look up, or bolt if it was close. Not `from` itself.
   */
  makeNoise(x: number, z: number, radius: number, from?: Animal): void {
    const r = radius * (1 - 0.3 * this.rain);
    for (const animal of this.animals.values()) {
      if (animal === from || animal.state === 'dead') continue;
      const heard = r * HEARING[animal.kind];
      const d = Math.hypot(animal.pos.x - x, animal.pos.z - z);
      if (d < heard) this.hear(animal, x, z, d < heard * 0.4);
    }
  }

  /** Look and listen for the player. Line of sight is only checked when everything else says yes. */
  private sense(animal: Animal, dist: number, px: number, pz: number, night: boolean): void {
    const kind = animal.kind;
    if (SIGHT[kind] === 0) return;
    const sign = this.playerSign;
    const world = { night, rain: this.rain };
    const grazing = animal.graze && !animal.moving && animal.state === 'idle';
    let range = sightRange(kind, sign, world, grazing);
    if (animal.alert > 0) range *= 1.3; // already looking hard
    let seen = dist < TOUCH_RANGE;
    if (!seen && dist < range) {
      // An alert animal is turning toward the noise: it only sees you once it faces your way.
      const looking = PREDATOR[kind] || animal.state === 'flee'
        || inView(animal.yaw, px - animal.pos.x, pz - animal.pos.z, dist);
      if (looking) {
        const py = this.bus.state.player.pos[1] + 0.6;
        seen = PREDATOR[kind] || dist < 3.5 || this.hasLineOfSight(animal.pos, px, py, pz);
      }
    }
    if (seen) {
      this.notice(animal, px, pz);
      return;
    }
    const heard = stepNoise(sign, world) * HEARING[kind];
    if (dist < heard) this.hear(animal, px, pz, dist < heard * 0.4);
  }

  /** It knows where you are: prey runs, a wolf comes for you. */
  private notice(animal: Animal, x: number, z: number): void {
    animal.lastX = x;
    animal.lastZ = z;
    animal.alert = 0;
    if (PREDATOR[animal.kind]) {
      if (animal.state !== 'chase') {
        animal.state = 'chase';
        animal.stateTimer = 10;
      }
    } else if (animal.state === 'flee') {
      animal.stateTimer = Math.max(animal.stateTimer, 2); // still seen: keep running
    } else {
      animal.state = 'flee';
      animal.stateTimer = 4;
    }
  }

  /** It heard something: close or loud, it bolts; otherwise it stops and stares that way. */
  private hear(animal: Animal, x: number, z: number, close: boolean): void {
    if (animal.state === 'dead' || SIGHT[animal.kind] === 0) return;
    if (close || PREDATOR[animal.kind]) {
      this.notice(animal, x, z);
      return;
    }
    if (animal.state === 'flee' || animal.state === 'chase') return;
    animal.lastX = x;
    animal.lastZ = z;
    animal.alert = 4 + this.rand() * 2;
    animal.state = 'idle';
    animal.graze = false;
  }

  private kill(animal: Animal, withLoot: boolean): void {
    animal.state = 'dead';
    animal.deadTimer = DEAD_DESPAWN_TIME;
    if (!withLoot) {
      animal.deadTimer = 0.4; // dawn despawn: quick fade, no loot
      return;
    }
    const skinning = isSkinningBlade(this.bus.state.player.equippedWeapon);
    for (const drop of DEFS[animal.kind].loot) {
      // A stone knife in hand doubles the hide yield (skinning).
      const count = drop.itemId === 'hide' && skinning ? drop.count * 2 : drop.count;
      this.bus.dispatch({ type: 'ADD_ITEM', itemId: drop.itemId, count });
    }
    this.onKill?.(animal.kind, animal.pos);
  }

  // ---------- AI ----------

  private think(animal: Animal, def: AnimalDef, distToPlayer: number, px: number, pz: number): void {
    switch (animal.state) {
      case 'idle':
      case 'wander':
        if (animal.alert > 0) {
          // Head up, frozen, staring at where the noise came from.
          animal.state = 'idle';
          animal.graze = false;
          animal.desiredYaw = Math.atan2(animal.lastX - animal.pos.x, animal.lastZ - animal.pos.z);
        } else if (animal.stateTimer <= 0) {
          animal.state = animal.state === 'idle' ? 'wander' : 'idle';
          animal.stateTimer = 2 + this.rand() * 4;
          // A gentle new heading, not a spin on the spot.
          if (animal.state === 'wander') animal.desiredYaw = animal.yaw + (this.rand() - 0.5) * Math.PI * 1.4;
          else animal.graze = animal.kind !== 'wolf' && this.rand() < 0.6;
        }
        break;

      case 'flee': {
        // Away from where it last noticed you, not from where you are now.
        animal.desiredYaw = Math.atan2(animal.pos.x - animal.lastX, animal.pos.z - animal.lastZ);
        const fromThreat = Math.hypot(animal.pos.x - animal.lastX, animal.pos.z - animal.lastZ);
        const safe = fromThreat > SIGHT[animal.kind] * 1.2;
        if (animal.stateTimer <= 0 && (safe || animal.stateTimer < -FLEE_MAX_OVERTIME)) {
          animal.state = 'idle';
          animal.stateTimer = 1 + this.rand() * 2;
          animal.graze = false;
          animal.alert = 2 + this.rand() * 2; // stands looking back for a moment first
        }
        break;
      }

      case 'chase': {
        if (distToPlayer > def.giveUpRange || (animal.stateTimer <= 0 && distToPlayer > 12)) {
          animal.state = 'wander';
          animal.stateTimer = 3;
          break;
        }
        animal.desiredYaw = Math.atan2(px - animal.pos.x, pz - animal.pos.z);
        if (distToPlayer < def.attackRange && animal.attackTimer === 0) {
          // No biting through walls: a solid obstacle between blocks the hit.
          const py = this.bus.state.player.pos[1] + 0.6;
          if (this.hasLineOfSight(animal.pos, px, py, pz)) {
            animal.attackTimer = def.attackCooldown;
            animal.attackAnim = LUNGE_TIME;
            if (this.playerBlock?.(animal.pos.x, animal.pos.z)) {
              this.onBlocked?.();
            } else {
              this.bus.dispatch({ type: 'HURT_PLAYER', amount: def.attackDamage });
              this.onPlayerHit?.();
            }
          }
        }
        break;
      }
    }
  }

  private move(animal: Animal, def: AnimalDef, dt: number, px: number, pz: number): void {
    let target = 0;
    if (animal.state === 'wander') target = def.walkSpeed;
    else if (animal.state === 'flee') target = def.runSpeed;
    else if (animal.state === 'chase') {
      const dist = Math.hypot(animal.pos.x - px, animal.pos.z - pz);
      target = dist > def.attackRange * 0.85 ? def.runSpeed : 0;
    }

    // Turn toward the wanted heading at a natural rate (quicker at a run),
    // and ease off while coming round a sharp turn instead of sliding sideways.
    const urgent = animal.state === 'flee' || animal.state === 'chase';
    const turn = wrapAngle(animal.desiredYaw - animal.yaw);
    const maxTurn = (urgent ? 5 : 2.2) * dt;
    animal.yaw = wrapAngle(animal.yaw + Math.max(-maxTurn, Math.min(maxTurn, turn)));
    if (Math.abs(turn) > 1.2) target *= 0.35;

    // yaw convention: forward = (sin(yaw), cos(yaw)) — matches Math.atan2(dx, dz).
    const fx = Math.sin(animal.yaw);
    const fz = Math.cos(animal.yaw);
    const look = 1.2 + animal.speed * 0.4;
    const nx = animal.pos.x + fx * look;
    const nz = animal.pos.z + fz * look;

    // Slope/water avoidance, solid obstacles (walls, trees — animals must
    // not phase through geometry), and wolves refuse to approach campfires.
    const wall = this.solidAhead(animal.pos, animal.yaw);
    const blocked =
      wall ||
      this.terrain.slopeAt(nx, nz) > 0.75 ||
      this.terrain.heightAt(nx, nz) < 0.6 ||
      (animal.kind === 'wolf' && this.fireDistance(nx, nz) < FIRE_FEAR_RADIUS);
    if (blocked) {
      if (animal.state === 'chase') {
        target = 0; // wolf pacing at the firelight's edge
      } else {
        // Pick a way round once, then slow while turning onto it.
        if (Math.abs(turn) < 0.3) animal.desiredYaw = animal.yaw + (this.rand() > 0.5 ? 1 : -1) * (Math.PI / 2 + this.rand());
        target *= 0.2;
      }
    }

    // Speed up and slow down over a moment, not in one frame.
    const accel = target > animal.speed ? (target > def.walkSpeed * 1.5 ? 9 : 3) : 7;
    animal.speed = approach(animal.speed, target, accel * dt);
    animal.moving = animal.speed > 0.05;

    let moved = false;
    const step = wall ? 0 : animal.speed * dt;
    if (step > 0) {
      const sx = animal.pos.x + fx * step;
      const sz = animal.pos.z + fz * step;
      // Never step into the sea or up a cliff.
      if (this.terrain.heightAt(sx, sz) >= 0.6 && this.terrain.slopeAt(sx, sz) <= 0.85) {
        animal.pos.x = sx;
        animal.pos.z = sz;
        moved = true;
      } else {
        animal.speed = 0;
      }
    } else if (wall) {
      animal.speed = Math.min(animal.speed, 0.3);
    }

    // Knock-back from a hit slides it and fades fast.
    if (Math.abs(animal.knockX) + Math.abs(animal.knockZ) > 0.05) {
      const kx = animal.pos.x + animal.knockX * dt;
      const kz = animal.pos.z + animal.knockZ * dt;
      if (this.terrain.heightAt(kx, kz) >= 0.6) {
        animal.pos.x = kx;
        animal.pos.z = kz;
        moved = true;
      }
      const fade = Math.exp(-9 * dt);
      animal.knockX *= fade;
      animal.knockZ *= fade;
    }

    if (moved) {
      animal.pos.y = this.terrain.heightAt(animal.pos.x, animal.pos.z);
      // Lean with the ground: nose up going uphill.
      const ahead = this.terrain.heightAt(animal.pos.x + fx * 0.45, animal.pos.z + fz * 0.45);
      const behind = this.terrain.heightAt(animal.pos.x - fx * 0.45, animal.pos.z - fz * 0.45);
      animal.pitch = Math.max(-0.45, Math.min(0.45, Math.atan2(ahead - behind, 0.9)));
    }
  }

  // ---------- spawning ----------

  private topUpPopulation(night: boolean): void {
    for (const kind of Object.keys(DEFS) as AnimalKind[]) {
      const def = DEFS[kind];
      if (def.nightOnly && !night) continue;
      const alive = [...this.animals.values()].filter(
        (a) => a.kind === kind && a.state !== 'dead',
      ).length;
      if (alive < def.cap) {
        // Wolves materialize closer, out of sight; prey far away.
        if (def.nightOnly) this.trySpawn(kind, 30, 55);
        else this.trySpawn(kind, 60, 130);
      }
    }
  }

  private trySpawn(kind: AnimalKind, minDist: number, maxDist: number): void {
    const def = DEFS[kind];
    const [px, , pz] = this.bus.state.player.pos;
    for (let attempt = 0; attempt < 12; attempt++) {
      const angle = this.rand() * Math.PI * 2;
      const dist = minDist + this.rand() * (maxDist - minDist);
      const x = px + Math.sin(angle) * dist;
      const z = pz + Math.cos(angle) * dist;
      const h = this.terrain.heightAt(x, z);
      if (h < def.spawnHeight[0] || h > def.spawnHeight[1]) continue;
      if (this.terrain.slopeAt(x, z) > 0.6) continue;
      const rig = buildAnimalRig(kind);
      const healthBar = new HealthBar();
      healthBar.group.position.y = def.barHeight;
      rig.root.add(healthBar.group);
      const yaw = this.rand() * Math.PI * 2;
      const animal: Animal = {
        id: `${kind}_${this.nextId++}`,
        kind,
        pos: new THREE.Vector3(x, h, z),
        prevPos: new THREE.Vector3(x, h, z),
        prevYaw: yaw,
        yaw,
        desiredYaw: yaw,
        speed: 0,
        knockX: 0,
        knockZ: 0,
        pitch: 0,
        visPitch: 0,
        hp: def.hp,
        state: 'idle',
        stateTimer: this.rand() * 3,
        attackTimer: 0,
        attackAnim: 0,
        flashTimer: 0,
        deadTimer: 0,
        moving: false,
        graze: kind !== 'wolf' && this.rand() < 0.6,
        phase: this.rand(),
        seedOffset: this.rand() * 10,
        rig,
        healthBar,
        senseTimer: this.rand() * SENSE_EVERY,
        alert: 0,
        lastX: x,
        lastZ: z,
      };
      rig.root.position.copy(animal.pos);
      rig.root.rotation.y = yaw;
      this.group.add(rig.root);
      this.animals.set(animal.id, animal);
      return;
    }
  }

  private despawn(id: string): void {
    const animal = this.animals.get(id);
    if (!animal) return;
    this.group.remove(animal.rig.root);
    // Frees the animal's geometries/materials AND its child health bar —
    // otherwise every dawn wolf-cull and every hunt leaks GPU memory.
    this.disposeRig(animal.rig);
    this.animals.delete(id);
  }

  /** A model's geometry is shared by every copy, so only its own parts are freed. */
  private disposeRig(rig: Rig): void {
    if (rig.skin) disposeSkin(rig.skin);
    if (rig.solid) disposeSolid(rig.solid);
    disposeObject3D(rig.root);
  }

  /** Replace a puppet with the loaded model, keeping its place, heading and health bar. */
  private swapRig(animal: Animal): void {
    const old = animal.rig;
    const rig = buildAnimalRig(animal.kind);
    rig.root.add(animal.healthBar.group);
    rig.root.position.copy(old.root.position);
    rig.root.rotation.copy(old.root.rotation);
    this.group.remove(old.root);
    this.disposeRig(old);
    this.group.add(rig.root);
    animal.rig = rig;
  }
}
