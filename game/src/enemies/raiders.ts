/**
 * Raiders (LEAST_CONCERN_STORY.md, APPROVED): modern scavengers who come for
 * the base every fifth night (RAID_NIGHT_INTERVAL), once something is built.
 *
 * - They come ashore at one of four fixed spots on the coast, always one far
 *   from the player, so no boat is ever seen arriving or landing.
 * - They run the long way, walk in quietly, run the last stretch, smash what is built (barricade
 *   spikes hurt them) and fight the player when close. They do not fear fire.
 * - At dawn the living ones walk back to the shore and are gone.
 *
 * The model (characters/raider_a.glb) has Idle, Walking, Running, Attack,
 * Hit and Death clips, all in place. Each raider is a copy with its own
 * skeleton, mixer and material (so a hit flash stays on one), sharing
 * geometry and texture. Clip times are set by hand from the ground speed so
 * the feet stay planted, and the weights always add up to one so the model
 * never blends toward its T-pose.
 *
 * Raiders are transient runtime entities like wildlife; damage to the player
 * and to structures flows through the action bus. They drop nothing yet
 * (what they leave behind is undecided).
 */
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import type { ActionBus } from '../core/actions';
import { isNight, RAID_NIGHT_INTERVAL } from '../core/GameState';
import type { System } from '../core/loop';
import type { Terrain } from '../world/terrain';
import type { Structures } from '../building/structures';
import { BARRICADE_SPIKE_DAMAGE } from '../building/pieces';
import { mulberry32 } from '../world/rng';
import { buildTool } from '../ui/toolKit';
import { disposeObject3D } from '../core/three-utils';
import { HealthBar } from './healthBar';

const MODEL_URL = '/assets/models/characters/raider_a.glb';

const HP = 80;
const WALK_SPEED = 1.35;
const RUN_SPEED = 3.4;
/** Closer than this to what it is after, it runs in; farther than FAR_DISTANCE it runs to cover ground; between, it walks. */
const RUN_DISTANCE = 35;
const FAR_DISTANCE = 120;
/** It turns on the player when this close (or when hurt). */
const AGGRO_RADIUS = 12;
const ATTACK_RANGE = 1.7;
const ATTACK_DAMAGE = 12;
const STRUCTURE_DAMAGE = 10;
const ATTACK_COOLDOWN = 1.5;
/** Seconds into the Attack clip where the blow lands. */
const HIT_FRAME = 0.42;
const STAGGER_SECONDS = 0.4;
const CORPSE_SECONDS = 14;
const MAX_RAIDERS = 4;
/** Landing spots closer than this to the player are not used: nobody sees them come ashore. */
const UNSEEN_DISTANCE = 60;
/** Ground covered by one full Walking / Running cycle (two steps), measured from the clips. */
const WALK_STRIDE = 1.38;
const RUN_STRIDE = 1.96;
const TURN_RATE = 4.5;
const LOGIC_DT = 1 / 30;
/** Far raiders keep their last pose: nobody can see the legs from there. */
const POSE_DISTANCE = 90;

type RaiderState = 'advance' | 'smash' | 'fight' | 'retreat' | 'dead';
type ClipName = 'Idle' | 'Walking' | 'Running' | 'Attack' | 'Hit' | 'Death';
const CLIPS: ClipName[] = ['Idle', 'Walking', 'Running', 'Attack', 'Hit', 'Death'];

export interface Loaded {
  scene: THREE.Object3D;
  clips: Record<ClipName, THREE.AnimationClip>;
}

let loaded: Loaded | null = null;
/** The loaded person model and its clips, or null until it arrives. The night guard borrows it. */
export function personModel(): Loaded | null {
  return loaded;
}
new GLTFLoader().loadAsync(MODEL_URL).then((gltf) => {
  const clips = {} as Record<ClipName, THREE.AnimationClip>;
  for (const name of CLIPS) {
    const clip = gltf.animations.find((a) => a.name === name);
    if (!clip) throw new Error(`needs a ${name} clip`);
    clips[name] = clip;
  }
  loaded = { scene: gltf.scene, clips };
}).catch((err) => console.warn(`[raiders] ${MODEL_URL} did not load; raids wait for it`, err));

interface Look {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Record<ClipName, THREE.AnimationAction>;
  material: THREE.MeshStandardMaterial;
  weapon: THREE.Object3D | null;
}

interface Raider {
  id: string;
  pos: THREE.Vector3;
  prevPos: THREE.Vector3;
  yaw: number;
  prevYaw: number;
  desiredYaw: number;
  speed: number;
  hp: number;
  state: RaiderState;
  /** Where it came ashore, and where it goes back to at dawn. */
  home: THREE.Vector2;
  targetStructureId: string | null;
  /** Counts down after being hurt: it keeps after the player meanwhile. */
  angry: number;
  attackTimer: number;
  /** Time into the current swing, or -1 when not swinging. */
  swing: number;
  swingLanded: boolean;
  swingAtPlayer: boolean;
  stagger: number;
  /** Time since the Hit or Death clip started. */
  hitClock: number;
  deadClock: number;
  flashTimer: number;
  retreatTimer: number;
  /** Walk/run stride position (0..1), shared by both clips so they blend in step. */
  cycle: number;
  idleClock: number;
  look: Look;
  healthBar: HealthBar;
}

/** Runs the long way from the shore, walks in quietly, runs the last stretch. */
const pace = (d: number) => (d < RUN_DISTANCE || d > FAR_DISTANCE ? RUN_SPEED : WALK_SPEED);
const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const smooth = (lo: number, hi: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};

function buildLook(src: Loaded): Look {
  const root = new THREE.Group();
  const model = cloneSkinned(src.scene);
  root.add(model);
  let material: THREE.MeshStandardMaterial | null = null;
  let hand: THREE.Object3D | null = null;
  model.traverse((n) => {
    const mesh = n as THREE.SkinnedMesh;
    if (mesh.isMesh) {
      // Every part shares one atlas: one copy per raider, for the hit flash.
      material ??= (mesh.material as THREE.MeshStandardMaterial).clone();
      mesh.material = material;
      mesh.castShadow = true;
      // Posed bones move the skin outside its rest bounds; a raider is small, so never cull it alone.
      mesh.frustumCulled = false;
    }
    if (n.name === 'Hand_R') hand = n;
  });
  // A knife in the right hand. The hand bone points down the fingers (+Y),
  // with the thumb toward -X: the handle follows the thumb, the edge faces
  // where the fingers point.
  let weapon: THREE.Object3D | null = null;
  const grip = hand as THREE.Object3D | null;
  if (grip) {
    weapon = buildTool('knife_iron');
    if (weapon) {
      weapon.rotation.z = Math.PI / 2;
      weapon.position.set(0, 0.085, -0.025);
      weapon.traverse((n) => { if ((n as THREE.Mesh).isMesh) n.castShadow = true; });
      grip.add(weapon);
    }
  }
  const mixer = new THREE.AnimationMixer(model);
  const actions = {} as Record<ClipName, THREE.AnimationAction>;
  for (const name of CLIPS) {
    const a = mixer.clipAction(src.clips[name]);
    a.play();
    a.paused = true; // time is set by hand each frame
    a.setEffectiveWeight(name === 'Idle' ? 1 : 0);
    actions[name] = a;
  }
  mixer.update(0);
  return { root, mixer, actions, material: material!, weapon };
}

function disposeLook(look: Look): void {
  look.mixer.stopAllAction();
  look.mixer.uncacheRoot(look.mixer.getRoot());
  look.material.dispose();
  look.root.traverse((n) => {
    const mesh = n as THREE.SkinnedMesh;
    if (mesh.isSkinnedMesh) mesh.skeleton.dispose();
  });
  // The knife is its own copy (geometry and material), so it is freed whole.
  if (look.weapon) disposeObject3D(look.weapon);
  look.root.removeFromParent();
}

export class RaiderSystem implements System {
  readonly group = new THREE.Group();
  onPlayerHit: (() => void) | null = null;
  /** Fired at nightfall of a raid night. */
  onRaidStart: (() => void) | null = null;
  /** Fired when the player brings one down. at: where it fell, for the sound. */
  onKill: ((at: THREE.Vector3) => void) | null = null;
  /** Shield check: given the attacker's position, is this hit blocked? Set by main. */
  playerBlock: ((x: number, z: number) => boolean) | null = null;
  onBlocked: (() => void) | null = null;

  /** The four spots on the coast where raiders come ashore (seeded). */
  readonly landings: THREE.Vector2[] = [];
  private raiders = new Map<string, Raider>();
  private nextId = 0;
  private rand: () => number;
  private wasNight = false;
  /** Raiders still to put ashore tonight (waits for the model to load). */
  private pending = 0;
  private pendingHome: THREE.Vector2 | null = null;
  private sinceTick = 0;
  private tmp = new THREE.Vector3();
  private camPos = new THREE.Vector3();

  constructor(
    private terrain: Terrain,
    private structures: Structures,
    private bus: ActionBus,
    seed: number,
    private rapier: typeof RAPIER,
    private physicsWorld: RAPIER.World,
  ) {
    this.rand = mulberry32(seed ^ 0x2a1d);
    this.findLandings(mulberry32(seed ^ 0x1a2d));
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__raiders = this;
  }

  update(dt: number): void {
    const night = isNight(this.bus.state);
    if (night && !this.wasNight) this.startRaidIfDue();
    this.wasNight = night;
    if (this.pending > 0 && loaded && this.pendingHome) {
      for (; this.pending > 0; this.pending--) this.spawn(this.pendingHome);
    }

    this.sinceTick = 0;
    const [px, py, pz] = this.bus.state.player.pos;
    for (const r of this.raiders.values()) {
      r.prevPos.copy(r.pos);
      r.prevYaw = r.yaw;
      if (r.state === 'dead') {
        r.deadClock += dt;
        if (r.deadClock > CORPSE_SECONDS) this.despawn(r.id);
        continue;
      }
      r.attackTimer = Math.max(0, r.attackTimer - dt);
      r.angry = Math.max(0, r.angry - dt);
      r.stagger = Math.max(0, r.stagger - dt);
      r.hitClock += dt;
      if (!night && r.state !== 'retreat') {
        r.state = 'retreat';
        r.retreatTimer = 0;
        r.swing = -1;
      }
      this.think(r, dt, px, py, pz);
    }
  }

  /**
   * Per render frame: blend between logic ticks, then pose the model from
   * the ground speed, with Attack, Hit and Death laid over the top.
   */
  updateVisual(dt: number, camera: THREE.Camera): void {
    this.sinceTick += dt;
    const alpha = Math.min(1, this.sinceTick / LOGIC_DT);
    camera.getWorldPosition(this.camPos);
    for (const r of this.raiders.values()) {
      const look = r.look;
      look.root.position.lerpVectors(r.prevPos, r.pos, alpha);
      look.root.rotation.y = r.prevYaw + wrapAngle(r.yaw - r.prevYaw) * alpha;
      r.healthBar.update(dt, camera);
      if (r.flashTimer > 0) {
        r.flashTimer -= dt;
        look.material.emissive.setRGB(Math.max(0, r.flashTimer / 0.25) * 0.7, 0, 0);
      }
      if (r.state === 'dead' && r.deadClock > CORPSE_SECONDS - 1.5) {
        // Sink out of sight before it is removed.
        look.root.position.y = r.pos.y - (r.deadClock - (CORPSE_SECONDS - 1.5)) * 0.5;
      }
      if (look.root.position.distanceToSquared(this.camPos) > POSE_DISTANCE * POSE_DISTANCE) continue;
      this.pose(r, dt);
    }
  }

  private pose(r: Raider, dt: number): void {
    const { actions, mixer } = r.look;
    const sp = r.speed;
    const w = smooth(WALK_SPEED * 1.2, RUN_SPEED * 0.85, sp);
    const moving = Math.min(1, sp / 0.6);
    r.cycle = (r.cycle + ((1 - w) * sp / WALK_STRIDE + w * sp / RUN_STRIDE) * dt) % 1;
    r.idleClock += dt;
    actions.Idle.time = r.idleClock % actions.Idle.getClip().duration;
    actions.Walking.time = r.cycle * actions.Walking.getClip().duration;
    actions.Running.time = r.cycle * actions.Running.getClip().duration;

    // One move at a time laid over the walk: dying, a swing, or flinching.
    let over: ClipName | null = null;
    let overTime = 0;
    let o = 0;
    if (r.state === 'dead') {
      over = 'Death';
      overTime = Math.min(r.deadClock, actions.Death.getClip().duration - 0.001);
      o = Math.min(1, r.deadClock / 0.12);
    } else if (r.swing >= 0) {
      over = 'Attack';
      const d = actions.Attack.getClip().duration;
      overTime = Math.min(r.swing, d - 0.001);
      o = Math.min(1, r.swing / 0.08, (d - r.swing) / 0.12);
    } else if (r.hitClock < actions.Hit.getClip().duration) {
      over = 'Hit';
      const d = actions.Hit.getClip().duration;
      overTime = r.hitClock;
      o = Math.min(1, r.hitClock / 0.05, (d - r.hitClock) / 0.1);
    }
    o = Math.max(0, o);
    const base = 1 - o;
    actions.Idle.setEffectiveWeight(base * (1 - moving));
    actions.Walking.setEffectiveWeight(base * moving * (1 - w));
    actions.Running.setEffectiveWeight(base * moving * w);
    for (const name of ['Attack', 'Hit', 'Death'] as ClipName[]) {
      actions[name].setEffectiveWeight(name === over ? o : 0);
      if (name === over) actions[name].time = overTime;
    }
    mixer.update(0);
  }

  /** Best living raider in the aim cone, for the interaction raycast. */
  findTarget(eye: THREE.Vector3, dir: THREE.Vector3, range = 3.2): { id: string } | null {
    let best: Raider | null = null;
    let bestDist = range;
    for (const r of this.raiders.values()) {
      if (r.state === 'dead') continue;
      this.tmp.copy(r.pos).setY(r.pos.y + 1.1).sub(eye);
      const dist = this.tmp.length();
      if (dist > bestDist) continue;
      this.tmp.normalize();
      if (this.tmp.dot(dir) < 0.9) continue;
      best = r;
      bestDist = dist;
    }
    return best ? { id: best.id } : null;
  }

  /** Nearest living raider within `radius` of a point (arrow impacts). */
  hitTest(point: THREE.Vector3, radius: number): string | null {
    for (const r of this.raiders.values()) {
      if (r.state === 'dead') continue;
      this.tmp.copy(r.pos);
      this.tmp.y += 1.0;
      if (this.tmp.distanceTo(point) < radius) return r.id;
    }
    return null;
  }

  /** keepRaid: spikes hurt it but it keeps on at the base instead of turning on the player. */
  damage(id: string, amount: number, fromX: number, fromZ: number, keepRaid = false): void {
    const r = this.raiders.get(id);
    if (!r || r.state === 'dead') return;
    r.hp -= amount;
    r.flashTimer = 0.25;
    r.healthBar.ping(r.hp / HP);
    if (r.hp <= 0) {
      r.state = 'dead';
      r.deadClock = 0;
      r.speed = 0;
      r.swing = -1;
      r.healthBar.group.visible = false;
      this.onKill?.(r.pos);
      return;
    }
    // A short flinch and a step back, then it comes for whoever hurt it.
    r.stagger = STAGGER_SECONDS;
    r.hitClock = 0;
    r.swing = -1;
    const kb = this.tmp.set(r.pos.x - fromX, 0, r.pos.z - fromZ);
    if (kb.lengthSq() > 0) {
      kb.normalize().multiplyScalar(0.4);
      if (this.terrain.heightAt(r.pos.x + kb.x, r.pos.z + kb.z) > 0.6) {
        r.pos.x += kb.x;
        r.pos.z += kb.z;
        r.pos.y = this.terrain.heightAt(r.pos.x, r.pos.z);
      }
    }
    if (keepRaid || r.state === 'retreat') return;
    r.angry = 12;
    r.state = 'fight';
  }

  // ---------- the raid ----------

  private startRaidIfDue(): void {
    const s = this.bus.state;
    if (s.day % RAID_NIGHT_INTERVAL !== 0 || s.world.placedObjects.length === 0) return;
    const [px, , pz] = s.player.pos;
    // Any landing the player cannot see from where they stand; else the farthest one.
    const unseen = this.landings.filter((l) => Math.hypot(l.x - px, l.y - pz) > UNSEEN_DISTANCE);
    const home = unseen.length
      ? unseen[Math.floor(this.rand() * unseen.length)]
      : [...this.landings].sort((a, b) => Math.hypot(b.x - px, b.y - pz) - Math.hypot(a.x - px, a.y - pz))[0];
    if (!home) return;
    this.pendingHome = home;
    // Two to start with, one more every two raids, up to four.
    this.pending = Math.min(MAX_RAIDERS, 2 + Math.floor(s.day / (RAID_NIGHT_INTERVAL * 2)));
    this.onRaidStart?.();
  }

  /** Four beach spots, one per quarter of the coast, a few metres inland from the waterline. */
  private findLandings(rand: () => number): void {
    for (let k = 0; k < 4; k++) {
      for (let attempt = 0; attempt < 12; attempt++) {
        const angle = (k + 0.2 + rand() * 0.6) * (Math.PI / 2);
        const dx = Math.sin(angle);
        const dz = Math.cos(angle);
        // Walk in from the open sea to the first dry ground.
        let shore = -1;
        for (let d = 330; d > 20; d -= 2) {
          if (this.terrain.heightAt(dx * d, dz * d) >= 1.0) {
            shore = d;
            break;
          }
        }
        if (shore < 0) continue;
        const d = shore - 5;
        const x = dx * d;
        const z = dz * d;
        if (this.terrain.slopeAt(x, z) > 0.45 || this.terrain.heightAt(x, z) < 1) continue;
        this.landings.push(new THREE.Vector2(x, z));
        break;
      }
    }
  }

  private think(r: Raider, dt: number, px: number, py: number, pz: number): void {
    if (r.swing >= 0) {
      this.continueSwing(r, dt, px, py, pz);
      r.speed = 0;
      return;
    }
    if (r.stagger > 0) {
      r.speed = 0;
      return;
    }
    const distToPlayer = Math.hypot(r.pos.x - px, r.pos.z - pz);

    if (r.state === 'retreat') {
      r.retreatTimer += dt;
      const dHome = Math.hypot(r.home.x - r.pos.x, r.home.y - r.pos.z);
      // Gone once back at the shore, or after a while once out of the player's way.
      if (dHome < 3 || (r.retreatTimer > 60 && distToPlayer > 50) || r.retreatTimer > 180) {
        this.despawn(r.id);
        return;
      }
      r.desiredYaw = Math.atan2(r.home.x - r.pos.x, r.home.y - r.pos.z);
      this.step(r, dHome > 20 ? RUN_SPEED : WALK_SPEED, dt);
      return;
    }

    // Close, or hurt: it fights the player. Otherwise it goes for the base.
    if (r.angry > 0 || distToPlayer < AGGRO_RADIUS) r.state = 'fight';
    else if (r.state === 'fight') r.state = 'advance';

    if (r.state === 'fight') {
      r.desiredYaw = Math.atan2(px - r.pos.x, pz - r.pos.z);
      if (distToPlayer < ATTACK_RANGE) {
        r.speed = 0;
        this.face(r, dt);
        if (r.attackTimer === 0) {
          const blocker = this.lineOfSightBlocker(r, px, py, pz);
          if (blocker === null) this.startSwing(r, true);
          else if (blocker) {
            r.targetStructureId = blocker; // a wall in between: it goes through the wall
            r.state = 'smash';
          }
        }
      } else {
        this.step(r, pace(distToPlayer), dt);
      }
      return;
    }

    // advance / smash: the nearest piece of the base.
    let targetPos = r.targetStructureId ? this.structures.positionOf(r.targetStructureId) : undefined;
    if (!targetPos) {
      r.targetStructureId = this.structures.nearestStructureTo(r.pos.x, r.pos.z, 600);
      targetPos = r.targetStructureId ? this.structures.positionOf(r.targetStructureId) : undefined;
      if (!targetPos) {
        // Nothing left standing: the player, then.
        r.angry = 30;
        r.state = 'fight';
        return;
      }
    }
    const sd = Math.hypot(targetPos.x - r.pos.x, targetPos.z - r.pos.z);
    r.desiredYaw = Math.atan2(targetPos.x - r.pos.x, targetPos.z - r.pos.z);
    if (sd < 2.3) {
      r.state = 'smash';
      r.speed = 0;
      this.face(r, dt);
      if (r.attackTimer === 0) this.startSwing(r, false);
    } else {
      this.step(r, pace(sd), dt);
    }
  }

  private startSwing(r: Raider, atPlayer: boolean): void {
    r.swing = 0;
    r.swingLanded = false;
    r.swingAtPlayer = atPlayer;
    r.attackTimer = ATTACK_COOLDOWN;
  }

  /** The blow lands partway through the swing, if what it swung at is still there. */
  private continueSwing(r: Raider, dt: number, px: number, py: number, pz: number): void {
    r.swing += dt;
    if (!r.swingLanded && r.swing >= HIT_FRAME) {
      r.swingLanded = true;
      if (r.swingAtPlayer) {
        const reach = Math.hypot(px - r.pos.x, pz - r.pos.z) < ATTACK_RANGE + 0.5;
        if (reach && this.lineOfSightBlocker(r, px, py, pz) === null) {
          if (this.playerBlock?.(r.pos.x, r.pos.z)) {
            this.onBlocked?.();
          } else {
            this.bus.dispatch({ type: 'HURT_PLAYER', amount: ATTACK_DAMAGE });
            this.onPlayerHit?.();
          }
        }
      } else if (r.targetStructureId) {
        const struck = r.targetStructureId;
        const at = this.structures.positionOf(struck);
        const spiked = this.structures.typeOf(struck) === 'barricade';
        this.bus.dispatch({ type: 'DAMAGE_STRUCTURE', objectId: struck, damage: STRUCTURE_DAMAGE });
        // Sharpened stakes bite back.
        if (spiked && at) this.damage(r.id, BARRICADE_SPIKE_DAMAGE, at.x, at.z, true);
      }
    }
    const clip = loaded?.clips.Attack.duration ?? 0.83;
    if (r.swing >= clip) r.swing = -1;
  }

  /** Turn on the spot toward desiredYaw. */
  private face(r: Raider, dt: number): void {
    const turn = wrapAngle(r.desiredYaw - r.yaw);
    const max = TURN_RATE * dt;
    r.yaw = wrapAngle(r.yaw + Math.max(-max, Math.min(max, turn)));
  }

  /**
   * null = clear reach; a structure id = that structure is in the way;
   * '' = blocked by something unbreakable (terrain, tree).
   */
  private lineOfSightBlocker(r: Raider, px: number, py: number, pz: number): string | null {
    const from = { x: r.pos.x, y: r.pos.y + 1.3, z: r.pos.z };
    const ty = py + 0.6;
    const dist = Math.hypot(px - from.x, ty - from.y, pz - from.z);
    if (dist < 0.5) return null;
    const dir = { x: (px - from.x) / dist, y: (ty - from.y) / dist, z: (pz - from.z) / dist };
    const hit = this.physicsWorld.castRay(new this.rapier.Ray(from, dir), dist - 0.45, true, this.rapier.QueryFilterFlags.EXCLUDE_SENSORS);
    if (!hit) return null;
    return this.structures.structureIdByColliderHandle(hit.collider.handle) ?? '';
  }

  /** Turn toward desiredYaw and walk on, round slopes and water; a built wall in the way gets smashed. */
  private step(r: Raider, target: number, dt: number): void {
    const turn = wrapAngle(r.desiredYaw - r.yaw);
    this.face(r, dt);
    // Ease off while coming round a sharp turn instead of sliding sideways.
    if (Math.abs(turn) > 1.2) target *= 0.35;
    const accel = target > r.speed ? 6 : 8;
    r.speed = target > r.speed ? Math.min(target, r.speed + accel * dt) : Math.max(target, r.speed - accel * dt);

    const fx = Math.sin(r.yaw);
    const fz = Math.cos(r.yaw);
    const ray = new this.rapier.Ray({ x: r.pos.x, y: r.pos.y + 1.0, z: r.pos.z }, { x: fx, y: 0, z: fz });
    const hit = this.physicsWorld.castRay(ray, 0.9, true, this.rapier.QueryFilterFlags.EXCLUDE_SENSORS);
    if (hit) {
      const structureId = this.structures.structureIdByColliderHandle(hit.collider.handle);
      if (structureId && r.state !== 'retreat') {
        r.targetStructureId = structureId;
        r.state = 'smash';
        r.speed = 0;
        return;
      }
      // A tree or rock: pick a way round.
      if (Math.abs(turn) < 0.3) r.desiredYaw = r.yaw + (this.rand() > 0.5 ? 1 : -1) * (Math.PI / 2 + this.rand() * 0.6);
      r.speed = Math.min(r.speed, 0.3);
      return;
    }
    const look = 1.2 + r.speed * 0.4;
    const nx = r.pos.x + fx * look;
    const nz = r.pos.z + fz * look;
    if (this.terrain.slopeAt(nx, nz) > 0.8 || this.terrain.heightAt(nx, nz) < 0.6) {
      if (Math.abs(turn) < 0.3) r.desiredYaw = r.yaw + (this.rand() > 0.5 ? 1 : -1) * (Math.PI / 2 + this.rand());
      r.speed *= 0.5;
    }
    const sx = r.pos.x + fx * r.speed * dt;
    const sz = r.pos.z + fz * r.speed * dt;
    if (this.terrain.heightAt(sx, sz) >= 0.6 && this.terrain.slopeAt(sx, sz) <= 0.85) {
      r.pos.set(sx, this.terrain.heightAt(sx, sz), sz);
    } else {
      r.speed = 0;
    }
  }

  // ---------- lifecycle ----------

  private spawn(home: THREE.Vector2): void {
    if (!loaded) return;
    const a = this.rand() * Math.PI * 2;
    const x = home.x + Math.sin(a) * (1 + this.rand() * 2.5);
    const z = home.y + Math.cos(a) * (1 + this.rand() * 2.5);
    const y = this.terrain.heightAt(x, z);
    const look = buildLook(loaded);
    const healthBar = new HealthBar();
    healthBar.group.position.y = 2.05;
    look.root.add(healthBar.group);
    const yaw = Math.atan2(-x, -z); // facing inland
    const r: Raider = {
      id: `raider_${this.nextId++}`,
      pos: new THREE.Vector3(x, y, z),
      prevPos: new THREE.Vector3(x, y, z),
      yaw, prevYaw: yaw, desiredYaw: yaw,
      speed: 0,
      hp: HP,
      state: 'advance',
      home: home.clone(),
      targetStructureId: null,
      angry: 0,
      attackTimer: 0,
      swing: -1,
      swingLanded: false,
      swingAtPlayer: false,
      stagger: 0,
      hitClock: 99,
      deadClock: 0,
      flashTimer: 0,
      retreatTimer: 0,
      cycle: this.rand(),
      idleClock: this.rand() * 3,
      look,
      healthBar,
    };
    look.root.position.copy(r.pos);
    look.root.rotation.y = yaw;
    this.group.add(look.root);
    this.raiders.set(r.id, r);
  }

  private despawn(id: string): void {
    const r = this.raiders.get(id);
    if (!r) return;
    disposeObject3D(r.healthBar.group);
    disposeLook(r.look);
    this.raiders.delete(id);
  }
}
