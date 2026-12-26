/**
 * The fisherman at the boat landing (Dec 26, Chris: "he can walk around and
 * be active, maybe fishing on the end of the dock"). Made with Meshy, see
 * CREDITS.md. He has no words and no story yet (that is an open question).
 *
 * His day is a loop: he fishes by his office at the end of the dock, now and
 * then walks (or jogs) to the market to cook or mind the stall, or home to his
 * house on the boardwalk, then goes back to his rod. If you
 * walk up to him he turns to you and talks with his hands; if you stand in his
 * way he stops for you.
 *
 * All his clips play in place, so this code moves him and the clip only
 * animates the body. He works in the landing's local frame (+z out to sea).
 * He is a moving solid: a kinematic body (moved by code, pushed by nothing).
 */
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';

type ClipName = 'Walking' | 'Running' | 'Idle' | 'Talk_with_Hands_Open' | 'Listening_Gesture';

/** A place he spends time at: where he stands, which way he faces (local yaw), what he does. */
export interface FisherPlace {
  at: THREE.Vector2;
  face: number;
  clip: ClipName;
  /** Seconds he stays, min and max. */
  stay: [number, number];
}

export interface FisherRoute {
  /** Where he fishes: his home. */
  fish: FisherPlace;
  /** Trips from the fishing spot: the walk there (local xz points, last = the place) and the place. */
  trips: { path: THREE.Vector2[]; place: FisherPlace; weight: number }[];
}

const WALK_SPEED = 1.35;
const RUN_SPEED = 3.4;
/** About one trip in four he jogs. */
const RUN_CHANCE = 0.25;
const TURN_RATE = 4;
/** He turns and talks when you come this close while he is standing still. */
const TALK_DISTANCE = 4.5;
const TALK_COOLDOWN = 18;
/** While walking he stops for you when you are this close in front of him. */
const BLOCK_AHEAD = 1.3;
const ANIM_DISTANCE = 70;
const SHOW_DISTANCE = 140;

export class Fisherman {
  private readonly mixer: THREE.AnimationMixer;
  private readonly actions = new Map<ClipName, THREE.AnimationAction>();
  private current: THREE.AnimationAction | null = null;
  private readonly body: RAPIER.RigidBody;

  private readonly pos = new THREE.Vector2();
  private yaw: number;
  /** 'stay': at a place. 'walk': following path. 'talk': facing you. */
  private mode: 'stay' | 'walk' | 'talk' = 'stay';
  private place: FisherPlace;
  private timer: number;
  private path: THREE.Vector2[] = [];
  private nextPath: { path: THREE.Vector2[]; place: FisherPlace } | null = null;
  private running = false;
  private talkTimer = 0;
  private talkCooldown = 0;
  /** You are within talking distance: he greets you once when you arrive, not over and over. */
  private youNear = false;
  private resumeMode: 'stay' | 'walk' = 'stay';
  private readonly tmp = new THREE.Vector3();

  constructor(
    private readonly model: THREE.Object3D,
    clips: THREE.AnimationClip[],
    private readonly route: FisherRoute,
    /** Ground height in local coordinates (deck, ramp, sand or cabin floor). */
    private readonly heightAt: (lx: number, lz: number) => number,
    /** The landing group, for local/world. */
    private readonly frame: THREE.Object3D,
    rapier: typeof RAPIER,
    world: RAPIER.World,
  ) {
    this.mixer = new THREE.AnimationMixer(model);
    for (const name of ['Walking', 'Running', 'Idle', 'Talk_with_Hands_Open', 'Listening_Gesture'] as ClipName[]) {
      const clip = clips.find((c) => c.name === name);
      if (clip) this.actions.set(name, this.mixer.clipAction(clip));
    }
    this.place = route.fish;
    this.pos.copy(route.fish.at);
    this.yaw = route.fish.face;
    this.timer = rand(route.fish.stay) * Math.random();
    this.play(route.fish.clip, 0);
    this.mixer.update(Math.random() * 3);

    const w = this.worldFeet();
    this.body = world.createRigidBody(rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(w.x, w.y + 0.9, w.z));
    world.createCollider(rapier.ColliderDesc.capsule(0.6, 0.3), this.body);
    this.place3d();
  }

  update(dt: number, camera: THREE.Camera): void {
    const d = camera.position.distanceTo(this.frame.localToWorld(this.tmp.set(this.pos.x, this.model.position.y, this.pos.y)));
    this.model.visible = d < SHOW_DISTANCE;
    // Far away he waits where he is: nobody sees him, and nothing depends on him.
    if (d > SHOW_DISTANCE) return;
    dt = Math.min(dt, 0.1);
    const you = this.frame.worldToLocal(this.tmp.copy(camera.position));
    const toYou = new THREE.Vector2(you.x - this.pos.x, you.z - this.pos.y);
    const youDist = toYou.length();
    this.talkCooldown -= dt;
    const arrived = youDist < TALK_DISTANCE && !this.youNear;
    if (youDist < TALK_DISTANCE) this.youNear = true;
    else if (youDist > TALK_DISTANCE + 1.5) this.youNear = false;

    if (this.mode === 'talk') {
      this.turnTo(Math.atan2(toYou.x, toYou.y), dt);
      this.talkTimer -= dt;
      if (this.talkTimer <= 0 || youDist > TALK_DISTANCE + 2) {
        this.mode = this.resumeMode;
        this.talkCooldown = TALK_COOLDOWN;
        this.play(this.mode === 'walk' ? this.walkClip() : this.place.clip);
      }
    } else if (this.mode === 'stay') {
      this.turnTo(this.place.face, dt);
      this.timer -= dt;
      if (arrived && this.talkCooldown <= 0) {
        this.startTalk('stay');
      } else if (this.timer <= 0) {
        this.leave();
      }
    } else {
      // Walking: stop for you if you are just in front of him.
      const target = this.path[0];
      const step = new THREE.Vector2(target.x - this.pos.x, target.y - this.pos.y);
      const left = step.length();
      const ahead = left > 1e-4 ? toYou.dot(step) / left : 0;
      if (ahead > 0 && ahead < BLOCK_AHEAD && Math.abs(toYou.cross(step) / Math.max(left, 1e-4)) < 0.7) {
        // Blocked: a word first, then he just waits for you to move.
        if (this.talkCooldown <= 0) this.startTalk('walk');
        else this.play('Idle');
        this.turnTo(Math.atan2(toYou.x, toYou.y), dt);
      } else {
        this.play(this.walkClip());
        const speed = this.running ? RUN_SPEED : WALK_SPEED;
        const move = speed * dt;
        if (move >= left) {
          this.pos.copy(target);
          this.path.shift();
          if (!this.path.length) this.arrive();
        } else {
          this.pos.addScaledVector(step, move / left);
        }
        if (left > 0.05) this.turnTo(Math.atan2(step.x, step.y), dt);
      }
    }

    this.place3d();
    if (d < ANIM_DISTANCE) this.mixer.update(dt);
  }

  /** Where he is now, in world space. */
  worldPosition(out: THREE.Vector3): THREE.Vector3 {
    return this.frame.localToWorld(out.set(this.pos.x, this.model.position.y, this.pos.y));
  }

  private leave(): void {
    if (this.place === this.route.fish) {
      const total = this.route.trips.reduce((s, t) => s + t.weight, 0);
      let r = Math.random() * total;
      const trip = this.route.trips.find((t) => (r -= t.weight) < 0) ?? this.route.trips[0];
      this.walk(trip.path, trip.place);
    } else {
      const trip = this.route.trips.find((t) => t.place === this.place)!;
      const back = [...trip.path].reverse().slice(1);
      this.walk([...back, this.route.fish.at], this.route.fish);
    }
  }

  private walk(path: THREE.Vector2[], place: FisherPlace): void {
    this.path = path.map((p) => p.clone());
    this.nextPath = { path, place };
    this.running = Math.random() < RUN_CHANCE;
    this.mode = 'walk';
    this.play(this.walkClip());
  }

  private arrive(): void {
    this.place = this.nextPath!.place;
    this.nextPath = null;
    this.mode = 'stay';
    this.timer = rand(this.place.stay);
    this.play(this.place.clip);
  }

  private startTalk(resume: 'stay' | 'walk'): void {
    this.resumeMode = resume;
    this.mode = 'talk';
    const talk = this.actions.get('Talk_with_Hands_Open');
    this.talkTimer = talk ? talk.getClip().duration : 3;
    this.play('Talk_with_Hands_Open');
  }

  private walkClip(): ClipName {
    return this.running ? 'Running' : 'Walking';
  }

  private play(name: ClipName, fade = 0.35): void {
    const next = this.actions.get(name) ?? this.actions.get('Idle');
    if (!next || next === this.current) return;
    next.reset().setEffectiveWeight(1).fadeIn(fade).play();
    if (this.current) this.current.fadeOut(fade);
    this.current = next;
  }

  private turnTo(target: number, dt: number): void {
    let diff = target - this.yaw;
    diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    const max = TURN_RATE * dt;
    this.yaw += Math.max(-max, Math.min(max, diff));
  }

  private place3d(): void {
    const y = this.heightAt(this.pos.x, this.pos.y);
    this.model.position.set(this.pos.x, y, this.pos.y);
    this.model.rotation.y = this.yaw;
    const w = this.worldFeet();
    this.body.setNextKinematicTranslation({ x: w.x, y: w.y + 0.9, z: w.z });
  }

  private worldFeet(): THREE.Vector3 {
    const y = this.heightAt(this.pos.x, this.pos.y);
    return this.frame.localToWorld(new THREE.Vector3(this.pos.x, y, this.pos.y));
  }
}

function rand([lo, hi]: [number, number]): number {
  return lo + Math.random() * (hi - lo);
}
