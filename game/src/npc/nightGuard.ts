/**
 * The night guard (Chris, Dec 25, 2026): a resort guard who stayed. On
 * ordinary nights he walks the old guest trails with a flashlight, so from
 * the camp you see a light moving along the paths. He is friendly but out of
 * reach for now: no talking until people arrive (Phase 10). Get close and he
 * stops, shines his light at you for a moment, then walks on, away from you.
 * He stays home on raid nights.
 *
 * There is only ever one, built once when the person model arrives and
 * hidden by day. He borrows the raiders' person model until he has his own.
 * The spotlight is in the scene from the start with no brightness, so the
 * number of lights never changes (a change would rebuild every shader).
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import type { ActionBus } from '../core/actions';
import { isNight, RAID_NIGHT_INTERVAL } from '../core/GameState';
import type { Terrain } from '../world/terrain';
import { personModel } from '../enemies/raiders';
import { mulberry32 } from '../world/rng';

const FLASHLIGHT_URL = '/assets/models/characters/flashlight.glb';
const WALK_SPEED = 1.2;
/** Ground covered by one full Walking cycle (two steps), the same clip as the raiders. */
const WALK_STRIDE = 1.38;
const TURN_RATE = 3;
/** He starts the night somewhere between these distances from the player. */
const SPAWN_MIN = 60;
const SPAWN_MAX = 220;
/** By day he walks on until the player is this far away, then he is gone. */
const LEAVE_DISTANCE = 45;
/** He notices the player this close, then waits this long before noticing again. */
const NOTICE_DISTANCE = 16;
const NOTICE_SECONDS = 3;
const NOTICE_COOLDOWN = 25;
/** At the end of a trail he looks around this long, then turns back. */
const LOOK_SECONDS = 5;
/** Trail ends closer than this meet (the junction on the lake bank). */
const JOIN_DISTANCE = 8;
const POSE_DISTANCE = 90;
/** The beam lands on the ground this far ahead of him. */
const AIM_AHEAD = 7;

type State = 'walk' | 'look' | 'notice';

interface Path {
  pts: THREE.Vector2[];
  /** Distance along the path at each point. */
  at: number[];
  length: number;
}

const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

let flashlight: THREE.Object3D | null = null;
new GLTFLoader().loadAsync(FLASHLIGHT_URL).then((gltf) => {
  // Centre it, lens toward +X as in the file.
  const box = new THREE.Box3().setFromObject(gltf.scene);
  const c = box.getCenter(new THREE.Vector3());
  gltf.scene.position.sub(c);
  const g = new THREE.Group();
  g.add(gltf.scene);
  flashlight = g;
}).catch((err) => console.warn(`[guard] ${FLASHLIGHT_URL} did not load; he walks without it`, err));

/** A soft round glow for the lens, seen from far away. */
function glowTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, 'rgba(255,250,235,1)');
  grad.addColorStop(0.25, 'rgba(255,236,200,0.55)');
  grad.addColorStop(1, 'rgba(255,220,170,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A faint cone of light: bright at the lens, fading to nothing at the ground. Apex at the origin, opening toward -Y. */
function beamGeometry(): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(1, 1, 18, 1, true);
  geo.translate(0, -0.5, 0);
  const pos = geo.getAttribute('position');
  const col = new Float32Array(pos.count * 3);
  for (let i = 0; i < pos.count; i++) {
    const k = 1 + pos.getY(i); // 1 at the lens, 0 at the far end
    col.set([k * 0.065, k * 0.06, k * 0.048], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  return geo;
}

export class NightGuard {
  readonly group = new THREE.Group();

  private paths: Path[] = [];
  private rand: () => number;
  private active = false;
  private built = false;
  private state: State = 'walk';
  private stateTimer = 0;
  private noticeCooldown = 0;
  private path = 0;
  private s = 0;
  private dir = 1;
  private pos = new THREE.Vector3();
  private yaw = 0;
  private desiredYaw = 0;
  private speed = 0;
  private cycle = 0;
  private idleClock = 0;

  private root = new THREE.Group();
  private mixer: THREE.AnimationMixer | null = null;
  private idle: THREE.AnimationAction | null = null;
  private walking: THREE.AnimationAction | null = null;
  private lens = new THREE.Object3D();
  private holder = new THREE.Group();
  private hasFlashlight = false;

  private light = new THREE.SpotLight(0xfff1d6, 0, 32, 0.42, 0.55, 1.4);
  private aim = new THREE.Vector3();
  private beam: THREE.Mesh;
  private glow: THREE.Sprite;
  private tmp = new THREE.Vector3();
  private camPos = new THREE.Vector3();

  constructor(
    private terrain: Terrain,
    private bus: ActionBus,
    trails: THREE.Vector2[][],
    seed: number,
  ) {
    this.rand = mulberry32(seed ^ 0x6a2d);
    for (const pts of trails) {
      if (pts.length < 2) continue;
      const at = [0];
      for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + pts[i].distanceTo(pts[i - 1]));
      this.paths.push({ pts, at, length: at[at.length - 1] });
    }

    this.light.castShadow = false;
    this.group.add(this.light, this.light.target);
    this.beam = new THREE.Mesh(beamGeometry(), new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: false, side: THREE.DoubleSide,
    }));
    this.beam.frustumCulled = false;
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, fog: false,
    }));
    this.glow.scale.setScalar(0.45);
    this.root.visible = false;
    this.beam.visible = false;
    this.glow.visible = false;
    this.group.add(this.root, this.beam, this.glow);
    if (import.meta.env.DEV) (window as unknown as Record<string, unknown>).__guard = this;
  }

  /** Per render frame. `running` is false while paused or in a cutscene. */
  update(dt: number, camera: THREE.Camera, running: boolean): void {
    if (!running || this.paths.length === 0) return;
    if (!this.built) this.build();
    if (!this.built) return;
    if (!this.hasFlashlight && flashlight) {
      this.holder.add(flashlight.clone(true));
      this.hasFlashlight = true;
    }
    const s = this.bus.state;
    const night = isNight(s);
    const raidNight = s.day % RAID_NIGHT_INTERVAL === 0 && s.world.placedObjects.length > 0;
    const [px, , pz] = s.player.pos;

    if (!this.active) {
      if (night && !raidNight) this.spawn(px, pz);
      else return;
    }

    const dist = Math.hypot(this.pos.x - px, this.pos.z - pz);
    if (!night && dist > LEAVE_DISTANCE) {
      this.hide();
      return;
    }
    this.think(dt, px, pz, dist);
    this.move(dt);
    this.pose(dt, camera);
    this.shine(dt, px, pz);
  }

  private build(): void {
    const src = personModel();
    if (!src) return;
    const model = cloneSkinned(src.scene);
    model.traverse((n) => {
      const mesh = n as THREE.SkinnedMesh;
      if (mesh.isMesh) {
        const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
        mat.color.setHex(0xb4c0d2); // a cooler, uniform-like cast so he does not read as a raider
        mesh.material = mat;
        mesh.castShadow = true;
        mesh.frustumCulled = false;
      }
    });
    this.root.add(model);
    // The flashlight in the right hand: the hand bone points down the
    // fingers (+Y) with the thumb toward -X, so the lens looks past the thumb.
    const hand = model.getObjectByName('Hand_R');
    const holder = this.holder;
    holder.rotation.z = Math.PI;
    holder.position.set(0, 0.085, -0.025);
    (hand ?? this.root).add(holder);
    this.lens.position.set(0.1, 0, 0);
    holder.add(this.lens);

    this.mixer = new THREE.AnimationMixer(model);
    this.idle = this.mixer.clipAction(src.clips.Idle);
    this.walking = this.mixer.clipAction(src.clips.Walking);
    for (const a of [this.idle, this.walking]) {
      a.play();
      a.paused = true; // time is set by hand each frame
    }
    this.built = true;
  }

  private pointAt(path: Path, s: number, out: THREE.Vector3): THREE.Vector3 {
    const { pts, at } = path;
    let i = 1;
    while (i < at.length - 1 && at[i] < s) i++;
    const t = THREE.MathUtils.clamp((s - at[i - 1]) / Math.max(1e-6, at[i] - at[i - 1]), 0, 1);
    const x = pts[i - 1].x + (pts[i].x - pts[i - 1].x) * t;
    const z = pts[i - 1].y + (pts[i].y - pts[i - 1].y) * t;
    return out.set(x, this.terrain.heightAt(x, z), z);
  }

  private spawn(px: number, pz: number): void {
    let best: { path: number; s: number; score: number } | null = null;
    for (let k = 0; k < 40; k++) {
      const path = Math.floor(this.rand() * this.paths.length);
      const s = this.rand() * this.paths[path].length;
      this.pointAt(this.paths[path], s, this.tmp);
      const d = Math.hypot(this.tmp.x - px, this.tmp.z - pz);
      const score = d >= SPAWN_MIN && d <= SPAWN_MAX ? 1000 - Math.abs(d - 110) : -Math.abs(d - SPAWN_MIN);
      if (!best || score > best.score) best = { path, s, score };
    }
    this.path = best!.path;
    this.s = best!.s;
    this.dir = this.rand() < 0.5 ? 1 : -1;
    this.pointAt(this.paths[this.path], this.s, this.pos);
    this.state = 'walk';
    this.noticeCooldown = 0;
    this.yaw = this.desiredYaw = this.headingYaw();
    this.active = true;
    this.root.visible = this.beam.visible = this.glow.visible = true;
    this.aim.copy(this.pos);
  }

  private hide(): void {
    this.active = false;
    this.root.visible = this.beam.visible = this.glow.visible = false;
    this.light.intensity = 0;
  }

  /** Which way the path runs here, in his direction of travel. */
  private headingYaw(): number {
    const p = this.paths[this.path];
    const a = this.pointAt(p, this.s, new THREE.Vector3());
    const b = this.pointAt(p, THREE.MathUtils.clamp(this.s + this.dir * 2, 0, p.length), new THREE.Vector3());
    if (a.distanceToSquared(b) < 1e-6) return this.yaw;
    return Math.atan2(b.x - a.x, b.z - a.z);
  }

  private think(dt: number, px: number, pz: number, dist: number): void {
    this.noticeCooldown = Math.max(0, this.noticeCooldown - dt);
    this.stateTimer -= dt;
    if (this.state !== 'notice' && dist < NOTICE_DISTANCE && this.noticeCooldown <= 0) {
      this.state = 'notice';
      this.stateTimer = NOTICE_SECONDS;
    }
    if (this.state === 'notice') {
      this.speed = 0;
      this.desiredYaw = Math.atan2(px - this.pos.x, pz - this.pos.z);
      if (this.stateTimer <= 0) {
        // Walk on, away from the player.
        const heading = this.headingYaw();
        const toPlayer = Math.atan2(px - this.pos.x, pz - this.pos.z);
        if (Math.cos(wrapAngle(heading - toPlayer)) > 0) this.dir = -this.dir;
        this.noticeCooldown = NOTICE_COOLDOWN;
        this.state = 'walk';
      }
      return;
    }
    if (this.state === 'look') {
      this.speed = 0;
      // Sweep the light slowly across the dark.
      this.desiredYaw = this.headingYaw() + Math.PI + Math.sin(this.stateTimer * 1.3) * 0.9;
      if (this.stateTimer <= 0) {
        this.dir = -this.dir;
        this.state = 'walk';
      }
      return;
    }
    this.speed = WALK_SPEED;
    this.desiredYaw = this.headingYaw();
  }

  private move(dt: number): void {
    this.yaw += wrapAngle(this.desiredYaw - this.yaw) * Math.min(1, TURN_RATE * dt);
    if (this.speed <= 0) return;
    // Walk slower while still turning onto the path.
    const facing = Math.max(0.2, Math.cos(wrapAngle(this.desiredYaw - this.yaw)));
    const path = this.paths[this.path];
    this.s += this.dir * this.speed * facing * dt;
    if (this.s <= 0 || this.s >= path.length) this.reachEnd();
    this.pointAt(this.paths[this.path], this.s, this.pos);
  }

  /** At the end of a trail: take another trail from the junction, or look around and turn back. */
  private reachEnd(): void {
    const path = this.paths[this.path];
    const atEnd = this.s >= path.length;
    this.s = THREE.MathUtils.clamp(this.s, 0, path.length);
    const here = atEnd ? path.pts[path.pts.length - 1] : path.pts[0];
    const options: Array<{ path: number; fromStart: boolean }> = [];
    this.paths.forEach((p, i) => {
      if (i === this.path) return;
      if (p.pts[0].distanceTo(here) < JOIN_DISTANCE) options.push({ path: i, fromStart: true });
      else if (p.pts[p.pts.length - 1].distanceTo(here) < JOIN_DISTANCE) options.push({ path: i, fromStart: false });
    });
    if (options.length > 0) {
      const pick = options[Math.floor(this.rand() * options.length)];
      this.path = pick.path;
      this.s = pick.fromStart ? 0 : this.paths[pick.path].length;
      this.dir = pick.fromStart ? 1 : -1;
      return;
    }
    this.state = 'look';
    this.stateTimer = LOOK_SECONDS;
  }

  private pose(dt: number, camera: THREE.Camera): void {
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    camera.getWorldPosition(this.camPos);
    if (!this.mixer || !this.idle || !this.walking) return;
    if (this.pos.distanceToSquared(this.camPos) > POSE_DISTANCE * POSE_DISTANCE) {
      this.root.updateMatrixWorld(true);
      return;
    }
    const moving = Math.min(1, this.speed / 0.6);
    this.cycle = (this.cycle + (this.speed / WALK_STRIDE) * dt) % 1;
    this.idleClock += dt;
    this.idle.time = this.idleClock % this.idle.getClip().duration;
    this.walking.time = this.cycle * this.walking.getClip().duration;
    this.idle.setEffectiveWeight(1 - moving);
    this.walking.setEffectiveWeight(moving);
    this.mixer.update(0);
    this.root.updateMatrixWorld(true);
  }

  /** Light from the lens onto the ground ahead, or onto the player while noticing them. */
  private shine(dt: number, px: number, pz: number): void {
    const lensPos = this.lens.getWorldPosition(this.tmp);
    const want = new THREE.Vector3();
    if (this.state === 'notice') {
      want.set(px, this.bus.state.player.pos[1] + 0.6, pz);
    } else {
      want.set(this.pos.x + Math.sin(this.yaw) * AIM_AHEAD, 0, this.pos.z + Math.cos(this.yaw) * AIM_AHEAD);
      want.y = this.terrain.heightAt(want.x, want.z);
    }
    this.aim.lerp(want, Math.min(1, dt * 4));
    this.light.position.copy(lensPos);
    this.light.target.position.copy(this.aim);
    this.light.target.updateMatrixWorld();
    const flicker = 1 - 0.04 * Math.max(0, Math.sin(performance.now() * 0.0131) * Math.sin(performance.now() * 0.0071));
    this.light.intensity = 45 * flicker;
    this.glow.position.copy(lensPos);

    const d = new THREE.Vector3().subVectors(this.aim, lensPos);
    // Stop the visible cone short of the camera: from inside it, it would fog the whole view.
    const len = Math.max(0.5, Math.min(d.length(), 14, lensPos.distanceTo(this.camPos) - 3));
    d.normalize();
    const r = len * Math.tan(this.light.angle * 0.75);
    this.beam.position.copy(lensPos);
    this.beam.scale.set(r, len, r);
    this.beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), d);
  }
}
