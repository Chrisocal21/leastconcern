/**
 * Day/night cycle (PLAN.md: 20 real minutes = 1 in-game day).
 * Advances GameState time via the action bus (fixed timestep), and drives
 * sun/moon lights, sky & fog color, and star visibility per render frame.
 *
 * timeOfDay mapping: 0 = 06:00, 0.25 = noon, 0.5 = 18:00, 0.75 = midnight.
 */
import * as THREE from 'three';
import { cheats } from '../dev/cheats';
import { MeshBasicNodeMaterial } from 'three/webgpu';
import { clamp, mix, normalize, positionLocal, pow, uniform } from 'three/tsl';
import type { ActionBus } from './actions';
import type { System } from './loop';
import { mulberry32 } from '../world/rng';

const SKY_DAY = new THREE.Color(0x7ec2ec);
const SKY_DUSK = new THREE.Color(0xe8905c);
const SKY_NIGHT = new THREE.Color(0x0b1226);
const FOG_DAY = new THREE.Color(0xbcd9ec);
const FOG_NIGHT = new THREE.Color(0x0d1524);

const SUN_DISTANCE = 400;

/** Soft round glow, drawn once on a canvas. */
function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.18, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.5, 'rgba(255,255,255,0.12)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A flat-bottomed cloud: overlapping soft puffs on a canvas. */
function cloudTexture(rand: () => number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 96;
  const g = c.getContext('2d')!;
  const puffs = 9 + Math.floor(rand() * 5);
  for (let i = 0; i < puffs; i++) {
    const x = 40 + rand() * 176;
    const r = 18 + rand() * 26;
    const y = 62 - r * 0.55 - rand() * 14;
    const grad = g.createRadialGradient(x, y, 0, x, y, r);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.6, 'rgba(255,255,255,0.55)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Slightly shaded underside.
  const under = g.createLinearGradient(0, 40, 0, 80);
  under.addColorStop(0, 'rgba(0,0,0,0)');
  under.addColorStop(1, 'rgba(70,85,110,0.35)');
  g.globalCompositeOperation = 'source-atop';
  g.fillStyle = under;
  g.fillRect(0, 0, 256, 96);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export class DayNightCycle implements System {
  /** Settings master switch — combined with daylight in updateVisual. */
  shadowsEnabled = true;

  private sun: THREE.DirectionalLight;
  private moon: THREE.DirectionalLight;
  private hemi: THREE.HemisphereLight;
  private stars: THREE.Points;
  private starsMat: THREE.PointsMaterial;
  private sunDisc: THREE.Mesh;
  private moonDisc: THREE.Mesh;
  private skyDome: THREE.Mesh;
  private sunGlow: THREE.Sprite;
  private moonGlow: THREE.Sprite;
  private clouds = new THREE.Group();
  private cloudMats: THREE.SpriteMaterial[] = [];
  private horizonU = uniform(new THREE.Color());
  private zenithU = uniform(new THREE.Color());
  private zenithTint = new THREE.Color(0.62, 0.8, 1.0);
  private skyColor = new THREE.Color();
  private fogColor = new THREE.Color();

  constructor(
    private scene: THREE.Scene,
    private bus: ActionBus,
    seed: number,
  ) {
    this.sun = new THREE.DirectionalLight(0xfff2cc, 2.6);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    const cam = this.sun.shadow.camera;
    cam.left = -70;
    cam.right = 70;
    cam.top = 70;
    cam.bottom = -70;
    cam.near = 50;
    cam.far = 700;
    this.sun.shadow.bias = -0.0005;
    scene.add(this.sun, this.sun.target);

    this.moon = new THREE.DirectionalLight(0x8fa8d0, 0.0);
    scene.add(this.moon, this.moon.target);

    this.hemi = new THREE.HemisphereLight(0xbcd8f0, 0x6f7f62, 0.6);
    scene.add(this.hemi);

    this.stars = this.buildStars(seed);
    this.starsMat = this.stars.material as THREE.PointsMaterial;
    scene.add(this.stars);

    // Visible celestial discs (the lights alone gave an empty sky).
    this.sunDisc = new THREE.Mesh(
      new THREE.SphereGeometry(24, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xfff3c0, fog: false }),
    );
    this.moonDisc = new THREE.Mesh(
      new THREE.SphereGeometry(15, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xe8edf5, fog: false }),
    );
    this.sunDisc.frustumCulled = false;
    this.moonDisc.frustumCulled = false;
    scene.add(this.sunDisc, this.moonDisc);

    // Glow around the sun and moon so they are not flat discs.
    const glowTex = glowTexture();
    const mkGlow = (size: number) => {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({
        map: glowTex, transparent: true, depthWrite: false, depthTest: false,
        blending: THREE.AdditiveBlending, fog: false,
      }));
      sp.scale.set(size, size, 1);
      sp.frustumCulled = false;
      sp.renderOrder = -900;
      scene.add(sp);
      return sp;
    };
    this.sunGlow = mkGlow(520);
    this.moonGlow = mkGlow(300);

    // A few clouds drifting slowly across the sky.
    const cloudRand = mulberry32(seed ^ 0xc10ad);
    const cloudTex = [cloudTexture(cloudRand), cloudTexture(cloudRand), cloudTexture(cloudRand)];
    for (let i = 0; i < 14; i++) {
      const mat = new THREE.SpriteMaterial({
        map: cloudTex[i % 3], transparent: true, depthWrite: false, fog: false, opacity: 0.9,
      });
      this.cloudMats.push(mat);
      const sp = new THREE.Sprite(mat);
      const az = cloudRand() * Math.PI * 2;
      const el = THREE.MathUtils.degToRad(10 + cloudRand() * 48);
      const r = 650;
      sp.position.set(Math.cos(az) * Math.cos(el) * r, Math.sin(el) * r, Math.sin(az) * Math.cos(el) * r);
      const w = 240 + cloudRand() * 220;
      sp.scale.set(w, w * 0.375, 1);
      sp.frustumCulled = false;
      sp.renderOrder = -800;
      this.clouds.add(sp);
    }
    scene.add(this.clouds);

    // Sky dome: pale at the horizon (matches the fog), deeper blue overhead.
    const domeMat = new MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false });
    const up = clamp(normalize(positionLocal).y, 0, 1);
    domeMat.colorNode = mix(this.horizonU, this.zenithU, pow(up, 0.55));
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(700, 24, 12), domeMat);
    this.skyDome.frustumCulled = false;
    this.skyDome.renderOrder = -1000;
    scene.add(this.skyDome);

    scene.background = this.skyColor;
    scene.fog = new THREE.Fog(this.fogColor, 60, 420);
  }

  /** Fixed-timestep: advance the clock through the action bus. */
  update(dt: number): void {
    if (cheats.freezeTime) return;
    this.bus.dispatch({ type: 'ADVANCE_TIME', dt });
  }

  /** In-game clock, e.g. "14:30". */
  get clockText(): string {
    const hours = (6 + this.bus.state.timeOfDay * 24) % 24;
    const h = Math.floor(hours);
    const m = Math.floor((hours - h) * 60);
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
  }

  /** Per render frame: position lights and blend sky colors. */
  updateVisual(playerPos: THREE.Vector3): void {
    const t = this.bus.state.timeOfDay;
    const sunAngle = t * Math.PI * 2; // 0 = sunrise (east horizon)
    const sunDir = new THREE.Vector3(Math.cos(sunAngle), Math.sin(sunAngle), 0.35).normalize();
    const moonDir = sunDir.clone().negate();

    const sunElev = sunDir.y; // -1..1
    const daylight = THREE.MathUtils.smoothstep(sunElev, -0.08, 0.25);
    const duskBand = Math.max(0, 1 - Math.abs(sunElev) / 0.28) * (sunElev > -0.15 ? 1 : 0);
    const night = 1 - daylight;

    this.sun.position.copy(playerPos).addScaledVector(sunDir, SUN_DISTANCE);
    this.sun.target.position.copy(playerPos);
    this.sun.intensity = 2.6 * daylight;
    this.sun.color.setHex(0xfff2cc).lerp(new THREE.Color(0xff9a55), duskBand);
    this.sun.castShadow = this.shadowsEnabled && daylight > 0.02;

    this.moon.position.copy(playerPos).addScaledVector(moonDir, SUN_DISTANCE);
    this.moon.target.position.copy(playerPos);
    this.moon.intensity = 0.35 * night * Math.max(0, moonDir.y);

    this.hemi.intensity = 0.15 + 0.75 * daylight;

    this.skyColor.copy(SKY_NIGHT).lerp(SKY_DAY, daylight).lerp(SKY_DUSK, duskBand * 0.7);
    this.fogColor.copy(FOG_NIGHT).lerp(FOG_DAY, daylight).lerp(SKY_DUSK, duskBand * 0.5);
    const fog = this.scene.fog as THREE.Fog;
    fog.color.copy(this.fogColor);
    this.horizonU.value.copy(this.fogColor);
    this.zenithU.value.copy(this.skyColor).multiply(this.zenithTint);
    this.skyDome.position.copy(playerPos);

    this.starsMat.opacity = Math.max(0, night - 0.25) / 0.75;
    this.stars.visible = this.starsMat.opacity > 0.01;
    this.stars.position.copy(playerPos);

    // Sun & moon discs ride the same directions as their lights.
    this.sunDisc.position.copy(playerPos).addScaledVector(sunDir, 750);
    this.sunDisc.visible = sunElev > -0.06;
    (this.sunDisc.material as THREE.MeshBasicMaterial).color
      .setHex(0xfff3c0)
      .lerp(new THREE.Color(0xff8c4a), duskBand);
    this.moonDisc.position.copy(playerPos).addScaledVector(moonDir, 750);
    this.moonDisc.visible = moonDir.y > -0.06;

    // Glows follow their discs.
    this.sunGlow.position.copy(this.sunDisc.position);
    this.sunGlow.visible = sunElev > -0.1;
    const sunGlowMat = this.sunGlow.material as THREE.SpriteMaterial;
    sunGlowMat.color.setHex(0xffe9b0).lerp(new THREE.Color(0xff7a35), duskBand);
    sunGlowMat.opacity = (0.55 + 0.35 * duskBand) * THREE.MathUtils.smoothstep(sunElev, -0.1, 0.1);
    this.moonGlow.position.copy(this.moonDisc.position);
    this.moonGlow.visible = moonDir.y > -0.06;
    const moonGlowMat = this.moonGlow.material as THREE.SpriteMaterial;
    moonGlowMat.color.setHex(0x9db6e0);
    moonGlowMat.opacity = 0.5 * night;

    // Clouds: white by day, warm at dusk, dark blue-grey at night. Slow drift.
    this.clouds.position.copy(playerPos);
    this.clouds.rotation.y += 0.00012;
    const cloudColor = new THREE.Color(0xffffff)
      .lerp(new THREE.Color(0xffb27a), duskBand * 0.8)
      .lerp(new THREE.Color(0x1b2640), night);
    for (const m of this.cloudMats) {
      m.color.copy(cloudColor);
      m.opacity = 0.35 + 0.55 * daylight;
    }
  }

  private buildStars(seed: number): THREE.Points {
    const rand = mulberry32(seed ^ 0x57a5);
    const count = 2400;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      // Random points on the upper hemisphere of a big dome.
      const theta = rand() * Math.PI * 2;
      const y = 0.08 + rand() * 0.92;
      const r = Math.sqrt(1 - y * y);
      positions[i * 3] = Math.cos(theta) * r * 800;
      positions[i * 3 + 1] = y * 800;
      positions[i * 3 + 2] = Math.sin(theta) * r * 800;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xdfe8ff,
      size: 2.1,
      sizeAttenuation: false,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      fog: false,
    });
    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    return points;
  }
}
