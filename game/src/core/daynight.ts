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
import { clamp, dot, mix, normalize, positionLocal, pow, uniform } from 'three/tsl';
import type { ActionBus } from './actions';
import type { System } from './loop';
import { mulberry32 } from '../world/rng';

const SKY_DAY = new THREE.Color(0x7ec2ec);
const SKY_DUSK = new THREE.Color(0xe8905c);
const SKY_NIGHT = new THREE.Color(0x0b1226);
const FOG_DAY = new THREE.Color(0xbcd9ec);
const FOG_NIGHT = new THREE.Color(0x0d1524);
// Golden hour: the long stretch of low sun before sunset and after sunrise.
const SUN_DAY = new THREE.Color(0xfff2cc);
const SUN_GOLDEN = new THREE.Color(0xffc683);
const SUN_DUSK = new THREE.Color(0xff9a55);
const HAZE_GOLDEN = new THREE.Color(0xe6bd78);
const HEMI_SKY_DAY = new THREE.Color(0xbcd8f0);
const HEMI_SKY_GOLDEN = new THREE.Color(0xf2d6b4);
const HEMI_GROUND_DAY = new THREE.Color(0x6f7f62);
const HEMI_GROUND_GOLDEN = new THREE.Color(0x857252);
const SKY_GLOW_DAY = new THREE.Color(0xfff0d0);
const SKY_GLOW_GOLDEN = new THREE.Color(0xffa838);
const CLOUD_GOLDEN = new THREE.Color(0xffdcae);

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

/**
 * A cumulus cloud: a lumpy bright top, a flat shaded base, soft edges.
 * Two passes of puffs: a blue-grey shadow layer, then a white lit layer
 * shifted up and in, so the cloud reads as a solid shape with volume.
 * kind 0 = big cumulus, 1 = small cumulus, 2 = long thin stratus.
 */
function cloudTexture(rand: () => number, kind: number): THREE.CanvasTexture {
  const W = 512;
  const H = 192;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const g = c.getContext('2d')!;
  const base = H * 0.72;
  const puffs: { x: number; y: number; r: number }[] = [];
  if (kind === 2) {
    // Long, thin, flat streak made of low wide puffs.
    const n = 16;
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      const r = 14 + Math.sin(t * Math.PI) * 14 * (0.6 + rand() * 0.8);
      puffs.push({ x: 50 + t * (W - 100), y: base - r * 0.5 - rand() * 6, r });
    }
  } else {
    const span = kind === 0 ? W - 130 : W * 0.55;
    const x0 = (W - span) / 2;
    const n = kind === 0 ? 14 : 8;
    const maxR = kind === 0 ? 62 : 40;
    for (let i = 0; i < n; i++) {
      const t = 0.06 + 0.88 * ((i + rand() * 0.6) / n);
      // Taller in the middle, so the outline is a dome of bumps.
      const dome = Math.sin(Math.min(1, t) * Math.PI);
      const r = 26 + dome * maxR * (0.5 + rand() * 0.5);
      puffs.push({ x: x0 + t * span, y: base - r * 0.55 - rand() * dome * 14, r });
    }
    // A few small bumps stacked on top, clustered on the body (never alone).
    const tops = kind === 0 ? 5 : 2;
    for (let i = 0; i < tops; i++) {
      const p = puffs[2 + Math.floor(rand() * (puffs.length - 4))];
      const r = p.r * (0.45 + rand() * 0.25);
      puffs.push({ x: p.x + (rand() - 0.5) * p.r, y: p.y - p.r * 0.65, r });
    }
  }
  const draw = (dx: number, dy: number, shrink: number, rgb: string, edge: number) => {
    for (const p of puffs) {
      const r = p.r * shrink;
      const x = p.x + dx * p.r;
      const y = p.y + dy * p.r;
      const grad = g.createRadialGradient(x, y, 0, x, y, r);
      grad.addColorStop(0, 'rgba(' + rgb + ',1)');
      grad.addColorStop(edge, 'rgba(' + rgb + ',0.9)');
      grad.addColorStop(1, 'rgba(' + rgb + ',0)');
      g.fillStyle = grad;
      g.fillRect(x - r, y - r, r * 2, r * 2);
    }
  };
  draw(0, 0.12, 1.0, '120,138,170', 0.7); // shadow layer (the whole body)
  draw(-0.1, -0.12, 0.8, '255,255,255', 0.55); // lit layer, up and toward the sun
  // Soft warm-white highlight on top, only on the upper puffs.
  g.globalCompositeOperation = 'source-atop';
  const shade = g.createLinearGradient(0, base - 70, 0, base + 4);
  shade.addColorStop(0, 'rgba(255,255,255,0)');
  shade.addColorStop(1, 'rgba(110,125,155,0.45)');
  g.fillStyle = shade;
  g.fillRect(0, 0, W, H);
  // Flat base: fade everything out just under the base line.
  g.globalCompositeOperation = 'destination-out';
  const cut = g.createLinearGradient(0, base - 6, 0, base + 14);
  cut.addColorStop(0, 'rgba(0,0,0,0)');
  cut.addColorStop(1, 'rgba(0,0,0,1)');
  g.fillStyle = cut;
  g.fillRect(0, base - 6, W, H);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** The colour of a rainy sky at midday. */
const RAIN_GREY = new THREE.Color(0x8d949c);

export class DayNightCycle implements System {
  /** Settings master switch — combined with daylight in updateVisual. */
  shadowsEnabled = true;
  /** 0..1 grey-sky amount from the weather: dims the sun, greys the sky and pulls the fog in. */
  gloom = 0;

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
  private sunDirU = uniform(new THREE.Vector3(0, 1, 0));
  private skyGlowU = uniform(new THREE.Color());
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
    const cloudTex = [0, 0, 0, 1, 1, 2].map((k) => cloudTexture(cloudRand, k));
    const cloudKind = [0, 0, 0, 1, 1, 2];
    for (let i = 0; i < 14; i++) {
      const ti = i % cloudTex.length;
      const mat = new THREE.SpriteMaterial({
        map: cloudTex[ti], transparent: true, depthWrite: false, fog: false, opacity: 0.95,
      });
      this.cloudMats.push(mat);
      const sp = new THREE.Sprite(mat);
      const az = cloudRand() * Math.PI * 2;
      const kind = cloudKind[ti];
      // Thin streaks sit higher; big cumulus sit lower and nearer the horizon.
      const el = THREE.MathUtils.degToRad(kind === 2 ? 32 + cloudRand() * 26 : 8 + cloudRand() * 34);
      const r = 650;
      sp.position.set(Math.cos(az) * Math.cos(el) * r, Math.sin(el) * r, Math.sin(az) * Math.cos(el) * r);
      const w = (kind === 0 ? 300 : kind === 1 ? 190 : 420) + cloudRand() * 140;
      sp.scale.set(w, w * 0.375, 1);
      sp.frustumCulled = false;
      sp.renderOrder = -800;
      this.clouds.add(sp);
    }
    scene.add(this.clouds);

    // Sky dome: pale at the horizon (matches the fog), deeper blue overhead.
    const domeMat = new MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false });
    // Plus a wide warm wash on the side of the sky the sun is on.
    const dir = normalize(positionLocal);
    const up = clamp(dir.y, 0, 1);
    const towardSun = pow(clamp(dot(dir, this.sunDirU), 0, 1), 3);
    domeMat.colorNode = mix(this.horizonU, this.zenithU, pow(up, 0.55)).add(this.skyGlowU.mul(towardSun));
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
    // 1 while the sun is low but up, 0 by mid-afternoon and once it has set.
    const golden = (1 - THREE.MathUtils.smoothstep(sunElev, 0.3, 0.8))
      * THREE.MathUtils.smoothstep(sunElev, -0.12, 0.02);

    this.sun.position.copy(playerPos).addScaledVector(sunDir, SUN_DISTANCE);
    this.sun.target.position.copy(playerPos);
    this.sun.intensity = 2.6 * daylight;
    this.sun.color.copy(SUN_DAY).lerp(SUN_GOLDEN, golden).lerp(SUN_DUSK, duskBand);
    // Never switched off: toggling castShadow disposes the shadow map while some
    // materials still point at it (the next sunrise crashed the render), and
    // rebuilds every material, which froze the game for about 13 s. Instead,
    // "shadows off" fades them to nothing and stops drawing the shadow map, so
    // the saving is the same with no rebuild. At night the sun has no
    // intensity, so its shadows do not show anyway.
    const shadow = this.sun.shadow;
    if (shadow.autoUpdate !== this.shadowsEnabled) {
      shadow.autoUpdate = this.shadowsEnabled;
      shadow.intensity = this.shadowsEnabled ? 1 : 0;
      shadow.needsUpdate = this.shadowsEnabled;
    }

    this.moon.position.copy(playerPos).addScaledVector(moonDir, SUN_DISTANCE);
    this.moon.target.position.copy(playerPos);
    this.moon.intensity = 0.35 * night * Math.max(0, moonDir.y);

    this.hemi.intensity = 0.15 + 0.75 * daylight;
    this.hemi.color.copy(HEMI_SKY_DAY).lerp(HEMI_SKY_GOLDEN, golden * 0.8);
    this.hemi.groundColor.copy(HEMI_GROUND_DAY).lerp(HEMI_GROUND_GOLDEN, golden * 0.8);

    this.skyColor.copy(SKY_NIGHT).lerp(SKY_DAY, daylight).lerp(SKY_DUSK, duskBand * 0.7);
    this.fogColor.copy(FOG_NIGHT).lerp(FOG_DAY, daylight)
      .lerp(HAZE_GOLDEN, golden * 0.75 * daylight)
      .lerp(SKY_DUSK, duskBand * 0.5);
    // Rain: a flat grey sky, a weak sun and closer fog.
    const g = this.gloom;
    if (g > 0) {
      const grey = RAIN_GREY.clone().multiplyScalar(0.18 + 0.82 * daylight);
      this.skyColor.lerp(grey, 0.7 * g);
      this.fogColor.lerp(grey, 0.6 * g);
      this.sun.intensity *= 1 - 0.7 * g;
      this.hemi.intensity *= 1 - 0.2 * g;
    }
    const fog = this.scene.fog as THREE.Fog;
    fog.near = 60 - 35 * g;
    fog.far = 420 - 250 * g;
    fog.color.copy(this.fogColor);
    this.horizonU.value.copy(this.fogColor);
    this.zenithU.value.copy(this.skyColor).multiply(this.zenithTint);
    // The zenith tint is blue; grey it again so a rainy sky reads as overcast.
    if (g > 0) this.zenithU.value.lerp(RAIN_GREY.clone().multiplyScalar(0.18 + 0.82 * daylight), 0.8 * g);
    this.sunDirU.value.copy(sunDir);
    this.skyGlowU.value.copy(SKY_GLOW_DAY).lerp(SKY_GLOW_GOLDEN, golden)
      .multiplyScalar((0.12 + 0.5 * golden) * THREE.MathUtils.smoothstep(sunElev, -0.15, 0.02));
    this.skyDome.position.copy(playerPos);

    this.starsMat.opacity = (Math.max(0, night - 0.25) / 0.75) * (1 - this.gloom);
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
    sunGlowMat.opacity = (0.55 + 0.35 * duskBand) * THREE.MathUtils.smoothstep(sunElev, -0.1, 0.1) * (1 - g);
    if (g > 0.5) this.sunDisc.visible = false;
    this.moonGlow.position.copy(this.moonDisc.position);
    this.moonGlow.visible = moonDir.y > -0.06;
    const moonGlowMat = this.moonGlow.material as THREE.SpriteMaterial;
    moonGlowMat.color.setHex(0x9db6e0);
    moonGlowMat.opacity = 0.5 * night;

    // Clouds: white by day, warm at dusk, dark blue-grey at night. Slow drift.
    this.clouds.position.copy(playerPos);
    this.clouds.rotation.y += 0.00012;
    const cloudColor = new THREE.Color(0xffffff)
      .lerp(CLOUD_GOLDEN, golden * 0.6)
      .lerp(new THREE.Color(0xffb27a), duskBand * 0.8)
      .lerp(new THREE.Color(0x1b2640), night)
      .lerp(RAIN_GREY.clone().multiplyScalar(0.25 + 0.6 * daylight), 0.75 * g);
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
