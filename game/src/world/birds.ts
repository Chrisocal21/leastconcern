/**
 * Birds that make the island feel lived in. They are scenery: they cannot be
 * hunted and are not saved.
 *  - Three gulls wheel high over Old Harbour, gliding with the odd few flaps,
 *    high enough to be seen from the trail on the way in.
 *  - A heron stands in the lake shallows. Walk close and it flies off over the
 *    trees; once you have gone, it comes back and lands in the same spot.
 * Placeholder models built from simple shapes until real ones exist.
 */
import * as THREE from 'three';
import type { Landmarks } from './landmarks';

const GULLS = 3;
/** The heron takes off when you come this close (metres). */
const SPOOK = 15;
/** ...and comes back once you are this far away... */
const CLEAR = 45;
/** ...for this long (seconds). */
const CLEAR_FOR = 12;
const HERON_SPEED = 9;
/** How far off it flies before it is out of sight. */
const HERON_AWAY = 170;

type Wings = { l: THREE.Object3D; r: THREE.Object3D };

function wingPair(parent: THREE.Object3D, span: number, chord: number, mat: THREE.Material, tip: THREE.Material | null, y: number): Wings {
  const make = (s: 1 | -1) => {
    const pivot = new THREE.Group();
    pivot.position.set(s * 0.05, y, 0);
    const wing = new THREE.Mesh(new THREE.BoxGeometry(span, 0.014, chord), mat);
    wing.position.x = s * span / 2;
    pivot.add(wing);
    if (tip) {
      const t = new THREE.Mesh(new THREE.BoxGeometry(span * 0.28, 0.016, chord * 0.75), tip);
      t.position.set(s * span * 0.86, 0, -chord * 0.1);
      pivot.add(t);
    }
    parent.add(pivot);
    return pivot;
  };
  return { l: make(1), r: make(-1) };
}

class Gull {
  readonly root = new THREE.Group();
  private wings: Wings;
  private angle: number;
  private flapT = 0;

  constructor(
    mats: { white: THREE.Material; grey: THREE.Material; dark: THREE.Material; beak: THREE.Material },
    private centre: THREE.Vector3,
    private radius: number,
    private height: number,
    private speed: number,
    phase: number,
  ) {
    this.angle = phase;
    this.root.rotation.order = 'YXZ';
    const body = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6), mats.white);
    body.scale.set(1, 0.9, 2.8);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 6), mats.white);
    head.position.set(0, 0.04, 0.27);
    const beak = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.09, 5).rotateX(Math.PI / 2), mats.beak);
    beak.position.set(0, 0.03, 0.37);
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.012, 0.12), mats.white);
    tail.position.set(0, 0, -0.3);
    this.root.add(body, head, beak, tail);
    this.wings = wingPair(this.root, 0.62, 0.2, mats.grey, mats.dark, 0.03);
    this.root.scale.setScalar(2.1);
  }

  update(dt: number, time: number): void {
    this.angle += (this.speed / this.radius) * dt;
    const a = this.angle;
    const c = this.centre;
    this.root.position.set(
      c.x + Math.cos(a) * this.radius,
      c.y + this.height + Math.sin(a * 0.7 + this.speed) * 1.6,
      c.z + Math.sin(a) * this.radius,
    );
    // Flying round the circle: the tangent, banked in toward the middle.
    const dx = -Math.sin(a);
    const dz = Math.cos(a);
    this.root.rotation.y = Math.atan2(dx, dz);
    this.root.rotation.z = -0.32;
    // Mostly gliding, with a few beats now and then.
    const beating = Math.sin(time * 0.35 + this.speed * 3) > 0.45;
    this.flapT += dt * (beating ? 11 : 0);
    const flap = beating ? Math.sin(this.flapT) * 0.55 : 0.08 * Math.sin(time * 1.3);
    this.wings.l.rotation.z = flap + 0.06;
    this.wings.r.rotation.z = -flap - 0.06;
  }
}

type HeronState = 'stand' | 'flying' | 'away';

class Heron {
  readonly root = new THREE.Group();
  private body = new THREE.Group();
  private legs = new THREE.Group();
  private neck = new THREE.Group();
  private wings: Wings;
  private state: HeronState = 'stand';
  private leaving = false;
  private from = new THREE.Vector3();
  private to = new THREE.Vector3();
  private t = 0;
  private dur = 1;
  private clearFor = 0;
  /** 0 standing, 1 flying: the pose blends between them. */
  private lift = 0;
  private flapT = 0;
  private idleT = Math.random() * 10;

  constructor(private home: THREE.Vector3, private facing: number) {
    const grey = new THREE.MeshStandardMaterial({ color: 0x7f8b96, roughness: 0.9 });
    const wingMat = new THREE.MeshStandardMaterial({ color: 0x6c7884, roughness: 0.9 });
    const pale = new THREE.MeshStandardMaterial({ color: 0xdcd8ce, roughness: 0.9 });
    const beak = new THREE.MeshStandardMaterial({ color: 0xc9a23c, roughness: 0.7 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0x5c5140, roughness: 0.9 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2c3036, roughness: 0.9 });

    this.root.rotation.order = 'YXZ';
    // Legs hang from the hip.
    this.legs.position.y = 0.64;
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.009, 0.64, 5), legMat);
      leg.position.set(s * 0.045, -0.32, 0);
      this.legs.add(leg);
    }
    this.root.add(this.legs);

    this.body.position.y = 0.72;
    const torso = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), grey);
    torso.scale.set(1.25, 1.15, 2.7);
    this.body.add(torso);
    this.wings = wingPair(this.body, 0.78, 0.32, wingMat, dark, 0.06);

    this.neck.position.set(0, 0.06, 0.22);
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.034, 0.4, 6), pale);
    neck.position.y = 0.2;
    neck.rotation.x = 0.25;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 6), pale);
    head.position.set(0, 0.4, 0.06);
    head.scale.set(1, 0.9, 1.4);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.012, 0.12), dark);
    crest.position.set(0, 0.425, -0.02);
    const bill = new THREE.Mesh(new THREE.ConeGeometry(0.018, 0.16, 5).rotateX(Math.PI / 2), beak);
    bill.position.set(0, 0.395, 0.17);
    this.neck.add(neck, head, crest, bill);
    this.body.add(this.neck);
    this.root.add(this.body);
    this.root.traverse((o) => { if (o instanceof THREE.Mesh) o.castShadow = true; });
    // A little over life size: the lake reeds are tall, and it should be seen from the bank.
    this.root.scale.setScalar(1.45);
    this.land();
  }

  private land(): void {
    this.state = 'stand';
    this.root.visible = true;
    this.root.position.copy(this.home);
    this.root.rotation.set(0, this.facing, 0);
  }

  private fly(from: THREE.Vector3, to: THREE.Vector3, leaving: boolean): void {
    this.state = 'flying';
    this.leaving = leaving;
    this.root.visible = true;
    this.from.copy(from);
    this.to.copy(to);
    this.t = 0;
    this.dur = from.distanceTo(to) / HERON_SPEED;
  }

  update(dt: number, px: number, pz: number): void {
    const toPlayer = Math.hypot(px - this.root.position.x, pz - this.root.position.z);
    if (this.state === 'stand') {
      this.lift = Math.max(0, this.lift - dt * 1.5);
      if (toPlayer < SPOOK) {
        // Away from the player, over the trees.
        const away = new THREE.Vector3(this.home.x - px, 0, this.home.z - pz);
        if (away.lengthSq() < 0.01) away.set(1, 0, 0);
        away.normalize().multiplyScalar(HERON_AWAY);
        this.fly(this.root.position, this.home.clone().add(away).setY(this.home.y + 34), true);
      } else {
        // Still, with a slow look around now and then.
        this.idleT += dt;
        this.neck.rotation.y = Math.sin(this.idleT * 0.25) * 0.5 * Math.max(0, Math.sin(this.idleT * 0.11));
        this.neck.rotation.x = Math.max(0, Math.sin(this.idleT * 0.17) - 0.85) * 4;
      }
    } else if (this.state === 'flying') {
      this.t += dt;
      const u = Math.min(1, this.t / this.dur);
      const p = this.root.position;
      // Leaving: steady across, climbing early. Landing: slowing down along a straight glide.
      const across = this.leaving ? u : 1 - (1 - u) * (1 - u);
      p.lerpVectors(this.from, this.to, across);
      p.y = THREE.MathUtils.lerp(this.from.y, this.to.y, this.leaving ? Math.sqrt(u) : across);
      const dx = this.to.x - this.from.x;
      const dz = this.to.z - this.from.z;
      this.root.rotation.set(0, Math.atan2(dx, dz), 0);
      const landing = !this.leaving && u > 0.88;
      this.lift = landing ? Math.max(0, this.lift - dt * 2) : Math.min(1, this.lift + dt * 2.5);
      if (u >= 1) {
        if (this.leaving) {
          this.state = 'away';
          this.root.visible = false;
          this.clearFor = 0;
        } else this.land();
      } else if (!this.leaving && toPlayer < SPOOK * 1.2) {
        this.fly(p.clone(), this.from.clone(), true);
      }
    } else {
      const fromHome = Math.hypot(px - this.home.x, pz - this.home.z);
      this.clearFor = fromHome > CLEAR ? this.clearFor + dt : 0;
      if (this.clearFor > CLEAR_FOR) this.fly(this.to.clone(), this.home, false);
    }
    this.pose(dt);
  }

  /** Blend standing (body up, wings folded, legs down) and flying (level, wings out, legs trailing). */
  private pose(dt: number): void {
    const f = THREE.MathUtils.smoothstep(this.lift, 0, 1);
    this.body.rotation.x = -0.55 * (1 - f);
    this.body.position.y = 0.72 - 0.05 * f;
    this.legs.rotation.x = 1.45 * f;
    this.neck.scale.y = 1 - 0.45 * f;
    this.flapT += dt * 7 * f;
    const beat = Math.sin(this.flapT) * 0.6 * f;
    const fold = 1 - f;
    for (const [w, s] of [[this.wings.l, 1], [this.wings.r, -1]] as Array<[THREE.Object3D, number]>) {
      w.scale.x = 0.32 + 0.68 * f;
      w.rotation.z = s * (beat - fold * 1.25);
    }
  }
}

export class Birds {
  readonly group = new THREE.Group();
  private gulls: Gull[] = [];
  private heron: Heron;
  private time = 0;

  constructor(landmarks: Landmarks) {
    const mats = {
      white: new THREE.MeshStandardMaterial({ color: 0xf2f2ee, roughness: 0.8 }),
      grey: new THREE.MeshStandardMaterial({ color: 0xaeb4ba, roughness: 0.8 }),
      dark: new THREE.MeshStandardMaterial({ color: 0x24262a, roughness: 0.8 }),
      beak: new THREE.MeshStandardMaterial({ color: 0xd8b040, roughness: 0.7 }),
    };
    // Over the water just off the trail's end, so they read as "the harbour".
    const w = landmarks.harbourWater;
    const e = landmarks.harbour;
    const centre = new THREE.Vector3(e.x + (w.x - e.x) * 0.55, 0, e.y + (w.y - e.y) * 0.55);
    for (let i = 0; i < GULLS; i++) {
      const g = new Gull(mats, centre, 11 + i * 5, 17 + i * 4, 7 + i * 1.3, (i / GULLS) * Math.PI * 2);
      this.gulls.push(g);
      this.group.add(g.root);
    }
    this.heron = new Heron(landmarks.heronSpot, landmarks.heronFacing);
    this.group.add(this.heron.root);
  }

  update(dt: number, px: number, pz: number, active: boolean): void {
    if (!active) return;
    this.time += dt;
    for (const g of this.gulls) g.update(dt, this.time);
    this.heron.update(dt, px, pz);
  }
}
