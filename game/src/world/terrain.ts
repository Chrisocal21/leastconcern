/**
 * Procedural island terrain: simplex-fbm heightmap with radial falloff so the
 * island sinks below sea level (y = 0) at the edges, plus one carved lake.
 * The analytic heightAt() is the single source of truth — the render mesh,
 * the Rapier trimesh collider, and vegetation placement all sample it, so
 * they can never disagree.
 */
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { MeshLambertNodeMaterial, type Node } from 'three/webgpu';
import { attribute, mix, positionWorld, texture, vec2, vec3, clamp, float, sin, abs, time, dot, max, smoothstep as smooth } from 'three/tsl';
import { SimplexNoise2D } from './noise';
import { mulberry32 } from './rng';
import { colliderSurface } from './surfaces';

export const ISLAND_SIZE = 600;
export const SEA_LEVEL = 0;
const SEGMENTS = 200;
const ISLAND_RADIUS = ISLAND_SIZE / 2;

/**
 * Round coves cut into the coastline: direction (radians from +x toward +z),
 * centre distance as a fraction of the island radius, size in metres, and
 * sea floor depth. Space only: nothing is built in them yet.
 */
export const COVES = [
  { angle: 0.55, dist: 0.8, radius: 62, floor: -3 }, // wide sheltered bay by the jetty: room for the resort (Phase 6)
  { angle: 3.75, dist: 0.7, radius: 46, floor: -4.5 }, // deep harbour on the far side: the old cannery and fishing village dock
  { angle: 1.85, dist: 0.8, radius: 28, floor: -2.5 },
  { angle: 2.75, dist: 0.81, radius: 24, floor: -2.5 },
  { angle: 4.7, dist: 0.78, radius: 32, floor: -2.5 },
  { angle: 5.55, dist: 0.82, radius: 22, floor: -2 },
];

const COLOR_SAND = new THREE.Color(0xd9c58f);
const COLOR_GRASS = new THREE.Color(0x6f8a40);
const COLOR_DRY_GRASS = new THREE.Color(0xbcab6c);
const COLOR_ROCK = new THREE.Color(0x9a958c);
const COLOR_EARTH = new THREE.Color(0x9c8160);
const COLOR_MOTTLE_GREEN = new THREE.Color(0x8c9150);
const COLOR_MOTTLE_BROWN = new THREE.Color(0xa8875a);

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Trail mask: one byte per texel over the whole island, painted by Trails. */
export const TRAIL_MASK_SIZE = 1024;

/** Real ground textures (Poly Haven, CC0), blended per vertex by height and slope. */
function buildGroundMaterial(trailMap: THREE.Texture): MeshLambertNodeMaterial {
  const loader = new THREE.TextureLoader();
  const load = (name: string) => {
    const t = loader.load(`/assets/textures/ground/${name}.jpg`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 16;
    return t;
  };
  const sand = load('sand');
  const grass = load('grass');
  const dirt = load('dirt');
  const rock = load('rock');

  // World-space coordinates: a texture repeats every ~6 m, and the ground mesh
  // needs no UVs.
  const uv = positionWorld.xz.mul(vec2(0.16, 0.16));
  const w = attribute('splat', 'vec4');
  // x: which of two texture sizes shows (large soft patches), y: bare earth weight.
  const extra = attribute('extra', 'vec2');
  // A second, larger and rotated copy of each texture. Blending the two in big
  // patches hides the repeat.
  const ca = Math.cos(0.83), sa = Math.sin(0.83);
  const uvB = vec2(uv.x.mul(ca).sub(uv.y.mul(sa)), uv.x.mul(sa).add(uv.y.mul(ca))).mul(0.47).add(vec2(0.31, 0.77));
  const pick = (t: THREE.Texture) => mix(texture(t, uv).rgb, texture(t, uvB).rgb, extra.x);
  const sandTex = pick(sand);
  // "rock.jpg" is really a green mossy grass, so it is the green layer.
  const green = pick(rock).mul(vec3(1.05, 1.0, 0.78));
  // Golden dry grass: two textures at different scales, so the repeat is harder to spot.
  const golden = pick(grass).add(texture(dirt, uv.mul(0.37)).rgb).mul(vec3(0.5, 0.5, 0.36));
  const luma = vec3(0.299, 0.587, 0.114);
  // Grey stone made from the sand texture's light and dark, so no extra file is needed.
  const stone = vec3(dot(sandTex, luma)).mul(vec3(1.3, 1.27, 1.2));
  const beach = sandTex.mul(vec3(1.45, 1.3, 1.02));
  // Worn bare earth: the sand texture, darker and browner.
  const earth = sandTex.mul(vec3(0.92, 0.74, 0.54));
  // Height blending: where two layers meet, the brighter bits of each texture
  // (pebbles, grass tufts) win, so edges look ragged instead of smeared.
  const layers: [Node<'vec3'>, Node<'float'>][] = [
    [beach, w.x],
    [green, w.y],
    [golden, w.z.mul(float(1).sub(extra.y))],
    [stone, w.w],
    [earth, w.z.mul(extra.y)],
  ];
  const heights = layers.map(([c, wt]) => wt.add(dot(c, luma).mul(0.9)));
  let top = heights[0];
  for (const h of heights.slice(1)) top = max(top, h);
  const floor = top.sub(0.2);
  const parts = heights.map((h) => max(h.sub(floor), 0));
  let sum = parts[0];
  let blend = layers[0][0].mul(parts[0]);
  for (let i = 1; i < parts.length; i++) {
    sum = sum.add(parts[i]);
    blend = blend.add(layers[i][0].mul(parts[i]));
  }
  blend = blend.div(max(sum, 0.0001));
  // The old vertex color still carries the large soft patches of color.
  const macro = attribute('color', 'vec3').mul(2.0);

  // Plain diffuse lighting: the ground is fully rough, so it looks the same and
  // costs the laptop less on every pixel (Dec 26, with rocks: 40 to 42 fps at 125%).
  const mat = new MeshLambertNodeMaterial();
  const ground = mix(blend, blend.mul(macro), 0.55);
  // Trails: packed dirt, a little paler down the middle where feet wear it
  // smooth. The edge is ragged: bright grass bits poke into the dirt.
  const trail = texture(trailMap, positionWorld.xz.div(ISLAND_SIZE).add(0.5)).r;
  const raw = mix(sandTex.mul(vec3(0.88, 0.82, 0.72)), texture(dirt, uv.mul(1.7)).rgb.mul(vec3(1.2, 1.12, 1.0)), 0.5);
  // Dusty and a little grey, so it reads as bare earth and not orange clay.
  const packed = raw.mul(0.65).add(dot(raw, luma).mul(0.35)).mul(1.12);
  const worn = packed.mul(mix(float(0.92), float(1.08), smooth(0.75, 1.0, trail)));
  const trailW = smooth(0.3, 0.6, trail.add(dot(blend, luma).sub(0.4).mul(0.45)));
  const land = mix(ground, worn.mul(mix(vec3(1), macro, 0.2)), trailW);
  // Under the sea the ground fades from pale shallows to deep blue, so the far
  // edge of the ground mesh blends into the water instead of showing as a grey shape.
  const y = positionWorld.y;
  const depth = clamp(y.negate().div(7.0), 0, 1);
  const seabed = mix(vec3(0.42, 0.58, 0.55), vec3(0.04, 0.13, 0.2), depth);
  const lit = mix(land, seabed, clamp(y.negate().mul(1.2).add(0.2), 0, 1));
  // Wet sand just above the waterline, and a soft foam line that drifts with the waves.
  const wet = clamp(y.negate().add(0.9).div(0.9), 0, 1).mul(0.25);
  const wetted = lit.mul(float(1).sub(wet));
  const wobble = sin(positionWorld.x.mul(0.35).add(time.mul(0.8))).mul(0.12).add(sin(positionWorld.z.mul(0.3).sub(time.mul(0.6))).mul(0.1));
  const foam = clamp(float(1).sub(abs(y.sub(wobble).sub(0.05)).mul(9.0)), 0, 1).mul(0.4);
  mat.colorNode = mix(wetted, vec3(0.92, 0.96, 0.98), foam);
  return mat;
}

export class Terrain {
  readonly mesh: THREE.Mesh;
  readonly lakeCenter: THREE.Vector2;
  readonly lakeRadius = 32;
  /** Water surface height of the lake. */
  readonly lakeLevel = 0.9;
  /** Where the trails run (0 to 1), painted by Trails after the world is placed. */
  readonly trailMap: THREE.DataTexture;

  private noise: SimplexNoise2D;
  private detailNoise: SimplexNoise2D;

  constructor(seed: number) {
    this.noise = new SimplexNoise2D(seed);
    this.detailNoise = new SimplexNoise2D(seed ^ 0x51ab3e);

    // Lake position is seed-derived: somewhere mid-island, away from the center peak.
    const rand = mulberry32(seed ^ 0xa11ce);
    const lakeAngle = rand() * Math.PI * 2;
    const lakeDist = ISLAND_RADIUS * (0.3 + rand() * 0.15);
    this.lakeCenter = new THREE.Vector2(Math.cos(lakeAngle) * lakeDist, Math.sin(lakeAngle) * lakeDist);

    const n = TRAIL_MASK_SIZE;
    this.trailMap = new THREE.DataTexture(new Uint8Array(n * n), n, n, THREE.RedFormat, THREE.UnsignedByteType);
    this.trailMap.magFilter = this.trailMap.minFilter = THREE.LinearFilter;
    this.trailMap.needsUpdate = true;

    this.mesh = this.buildMesh();
  }

  /** How much trail is at (x, z), 0 to 1. */
  trailAt(x: number, z: number): number {
    const n = TRAIL_MASK_SIZE;
    const data = this.trailMap.image.data as Uint8Array;
    const fx = THREE.MathUtils.clamp((x / ISLAND_SIZE + 0.5) * n - 0.5, 0, n - 1.001);
    const fz = THREE.MathUtils.clamp((z / ISLAND_SIZE + 0.5) * n - 0.5, 0, n - 1.001);
    const ix = Math.floor(fx);
    const iz = Math.floor(fz);
    const tx = fx - ix;
    const tz = fz - iz;
    const i = iz * n + ix;
    const a = data[i] + (data[i + 1] - data[i]) * tx;
    const b = data[i + n] + (data[i + n + 1] - data[i + n]) * tx;
    return (a + (b - a) * tz) / 255;
  }

  /**
   * How far the coast reaches in this direction (1 = the old round island):
   * slow noise, so the outline has broad bulges and headlands.
   */
  private coastScale(x: number, z: number): number {
    const a = Math.atan2(z, x);
    const c = Math.cos(a);
    const s = Math.sin(a);
    const f = 0.97
      + 0.1 * this.noise.noise(c * 1.1 + 17, s * 1.1 - 4)
      + 0.045 * this.detailNoise.noise(c * 3.5 + 3, s * 3.5 + 9)
      + 0.012 * this.detailNoise.noise(x * 0.02 + 11, z * 0.02 - 6);
    return Math.min(1.04, f);
  }

  /** Analytic terrain height at world (x, z). */
  heightAt(x: number, z: number): number {
    const r = Math.hypot(x, z) / (ISLAND_RADIUS * this.coastScale(x, z));

    const base = this.noise.fbm(x * 0.004, z * 0.004, 4);
    const detail = this.detailNoise.fbm(x * 0.02, z * 0.02, 3);
    let h = base * 16 + detail * 2.2 + 9;

    // Central highland where the ΙΡΙΣ station will eventually sit.
    const peak = Math.exp(-(x * x + z * z) / (110 * 110));
    h += peak * 20;

    // Radial falloff: sink below sea level toward the rim.
    const mask = 1 - smoothstep(0.55, 0.98, r);
    h = h * mask - 14 * smoothstep(0.78, 1.05, r);

    // Coves: the sea floods a bowl that opens out to sea, and the land slopes down into it as a beach.
    for (const cove of COVES) {
      const ux = Math.cos(cove.angle);
      const uz = Math.sin(cove.angle);
      const cx = ux * cove.dist * ISLAND_RADIUS;
      const cz = uz * cove.dist * ISLAND_RADIUS;
      // Distance to a short line running from the cove centre out to sea, so the mouth is open.
      const along = Math.max(0, Math.min(cove.radius * 1.5, (x - cx) * ux + (z - cz) * uz));
      const edge = 1 + 0.1 * this.detailNoise.noise(x * 0.03 + cove.angle * 10, z * 0.03);
      const q = Math.hypot(x - cx - ux * along, z - cz - uz * along) / (cove.radius * edge);
      if (q >= 1) continue;
      const w = 1 - smoothstep(0.3, 1, q);
      h = Math.min(h, h * (1 - w) + cove.floor * w);
    }

    // Inland only, so the coast and beaches keep their shape: soft rolling hills,
    // and low rounded knolls where the stone outcrops are coloured.
    const inland = (1 - smoothstep(0.5, 0.75, r)) * smoothstep(3, 9, h);
    if (inland > 0) {
      h += this.detailNoise.fbm(x * 0.011 + 50, z * 0.011 - 30, 3) * 5 * inland;
      const k = Math.max(0, this.noise.noise(x * 0.018 - 9, z * 0.018 + 21) - 0.3) / 0.7;
      h += k * k * 3.5 * inland;
    }

    // The lake: a shallow bowl with banks that rise gently into the land around it.
    // Its water is a flat disc, so the bank may only push inward over it, never
    // pull back and leave a dry hole outside the disc.
    const raw = Math.hypot(x - this.lakeCenter.x, z - this.lakeCenter.y) / this.lakeRadius;
    const wobble = 0.5 + 0.5 * this.detailNoise.noise(x * 0.045 - 13, z * 0.045 + 27);
    const t = raw * (1 + 0.18 * wobble * (1 - smoothstep(0.9, 1.4, raw)));
    if (t < 2.4) {
      const target = t < 1
        ? this.lakeLevel + 0.1 - 2.3 * (1 - t * t)
        : this.lakeLevel + 0.1 + (t - 1) * this.lakeRadius * 0.09;
      const w = 1 - smoothstep(1, 2.4, t);
      h = h * (1 - w) + target * w;
    }

    return h;
  }

  /** 0 to 1: where the coast is rocky instead of sandy. The resort bay beach stays clear. */
  rockyShoreAt(x: number, z: number): number {
    const bay = COVES[0];
    const bx = Math.cos(bay.angle) * bay.dist * ISLAND_RADIUS;
    const bz = Math.sin(bay.angle) * bay.dist * ISLAND_RADIUS;
    const clear = smoothstep(bay.radius * 0.9, bay.radius * 1.3, Math.hypot(x - bx, z - bz));
    return smoothstep(0.05, 0.4, this.noise.noise(x * 0.012 + 70, z * 0.012 - 40)) * clear;
  }

  /** 0 to 1: where the rocky knolls and stone outcrops are. */
  private outcropAt(x: number, z: number): number {
    return smoothstep(0.35, 0.85, this.noise.noise(x * 0.018 - 9, z * 0.018 + 21));
  }

  /** Approximate slope (0 = flat, 1 = 45°) via finite differences. */
  slopeAt(x: number, z: number): number {
    const e = 1.5;
    const dx = (this.heightAt(x + e, z) - this.heightAt(x - e, z)) / (2 * e);
    const dz = (this.heightAt(x, z + e) - this.heightAt(x, z - e)) / (2 * e);
    return Math.hypot(dx, dz);
  }

  /**
   * Ground tint and cover at the nearest mesh point (3 m grid), so plants can
   * match the ground they stand on. Weights are 0 to 1.
   */
  groundAt(x: number, z: number, outColor?: THREE.Color): { sand: number; grass: number; dry: number; rock: number; earth: number } {
    const step = ISLAND_SIZE / SEGMENTS;
    const ix = THREE.MathUtils.clamp(Math.round((x + ISLAND_SIZE / 2) / step), 0, SEGMENTS);
    const iz = THREE.MathUtils.clamp(Math.round((z + ISLAND_SIZE / 2) / step), 0, SEGMENTS);
    const i = iz * (SEGMENTS + 1) + ix;
    const g = this.mesh.geometry;
    const c = g.attributes.color as THREE.BufferAttribute;
    const s = g.attributes.splat as THREE.BufferAttribute;
    const e = g.attributes.extra as THREE.BufferAttribute;
    if (outColor) outColor.setRGB(c.getX(i), c.getY(i), c.getZ(i));
    return { sand: s.getX(i), grass: s.getY(i), dry: s.getZ(i), rock: s.getW(i), earth: e.getY(i) };
  }

  private buildMesh(): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(ISLAND_SIZE, ISLAND_SIZE, SEGMENTS, SEGMENTS);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const splat = new Float32Array(pos.count * 4); // sand, grass, dry grass, rock
    const extra = new Float32Array(pos.count * 2); // texture size mix, bare earth
    const tint = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = this.heightAt(x, z);
      pos.setY(i, h);

      const slope = this.slopeAt(x, z);
      // Sand near the waterline, grass inland, rock on slopes and peaks.
      tint.copy(COLOR_SAND);
      // Patchy: noise pushes the sand/grass line up and down so sand reaches inland
      // in places and grass reaches down to the beach in others.
      const patch = this.detailNoise.noise(x * 0.028 + 41, z * 0.028 - 17) * 2.2;
      const lakeT = Math.hypot(x - this.lakeCenter.x, z - this.lakeCenter.y) / this.lakeRadius;
      // The lake has grassy banks, not a beach.
      const grassMix = Math.max(smoothstep(1.7 + patch, 2.9 + patch, h), 1 - smoothstep(2.2, 2.6, lakeT));
      // Mostly golden dry grass, with green in scattered patches and around the lake.
      const lakeNear = 1 - smoothstep(1.3, 2.4, lakeT);
      const greenMix = Math.max(smoothstep(-0.05, 0.4, this.detailNoise.noise(x * 0.018 + 7, z * 0.018 + 3)), lakeNear);
      const dryMix = 1 - greenMix;
      const grass = COLOR_GRASS.clone().lerp(COLOR_DRY_GRASS, dryMix);
      tint.lerp(grass, grassMix);
      // Bare stone on steep ground, in scattered outcrops, and on the high peak.
      const outcrop = this.outcropAt(x, z) * smoothstep(3, 7, h);
      // Broken stone along parts of the lake's waterline.
      const lakeStone = (1 - smoothstep(0.04, 0.14, Math.abs(lakeT - 1.0))) * smoothstep(-0.2, 0.3, this.noise.noise(x * 0.09, z * 0.09));
      // Stone instead of sand along the rocky stretches of coast.
      const shoreStone = this.rockyShoreAt(x, z) * (1 - smoothstep(2, 4, h)) * smoothstep(-3, -1, h);
      const rockMix = Math.max(smoothstep(0.38, 0.7, slope), outcrop, smoothstep(30, 40, h), lakeStone, shoreStone);
      // Worn bare earth in patches of the dry grass, away from the beach. Two noise
      // sizes so the patches have ragged, uneven outlines.
      const earthN = this.detailNoise.noise(x * 0.045 - 61, z * 0.045 + 37) * 0.7 + this.noise.noise(x * 0.11 + 17, z * 0.11 - 9) * 0.4;
      const earth = smoothstep(0.15, 0.45, earthN) * smoothstep(3, 5, h);
      tint.lerp(COLOR_EARTH, earth * grassMix * dryMix);
      // Small blotches of greener and browner grass every few metres, like real fields.
      const mottle = this.noise.noise(x * 0.13 - 7, z * 0.13 + 23);
      tint.lerp(mottle > 0 ? COLOR_MOTTLE_GREEN : COLOR_MOTTLE_BROWN, Math.abs(mottle) * 0.45 * grassMix);
      tint.lerp(COLOR_ROCK, rockMix);
      // Light and dark changes so large areas do not look flat.
      tint.multiplyScalar(0.84 + 0.32 * (0.5 + 0.5 * this.noise.noise(x * 0.07 + 3, z * 0.07 - 5)));

      // Texture weights follow the same rules as the tint above.
      const wRock = rockMix;
      const wSand = (1 - grassMix) * (1 - rockMix);
      const wGrass = grassMix * (1 - dryMix) * (1 - rockMix);
      const wDry = grassMix * dryMix * (1 - rockMix);
      splat[i * 4] = wSand;
      splat[i * 4 + 1] = wGrass;
      splat[i * 4 + 2] = wDry;
      splat[i * 4 + 3] = wRock;
      extra[i * 2] = smoothstep(-0.3, 0.3, this.noise.noise(x * 0.021 - 13, z * 0.021 + 29));
      extra[i * 2 + 1] = earth;

      colors[i * 3] = tint.r;
      colors[i * 3 + 1] = tint.g;
      colors[i * 3 + 2] = tint.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('splat', new THREE.BufferAttribute(splat, 4));
    geo.setAttribute('extra', new THREE.BufferAttribute(extra, 2));
    geo.computeVertexNormals();

    const mat = buildGroundMaterial(this.trailMap);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.name = 'terrain';
    return mesh;
  }

  /** Static trimesh collider matching the render geometry exactly. */
  createCollider(rapier: typeof RAPIER, world: RAPIER.World): void {
    const geo = this.mesh.geometry;
    const vertices = new Float32Array((geo.attributes.position as THREE.BufferAttribute).array);
    const indices = new Uint32Array(geo.index!.array);
    const c = world.createCollider(rapier.ColliderDesc.trimesh(vertices, indices));
    colliderSurface.set(c.handle, 'terrain');
  }

  /** A walkable spawn point on the beach, deterministic for the seed. */
  findBeachSpawn(): THREE.Vector3 {
    for (let angle = 0; angle < Math.PI * 2; angle += 0.05) {
      for (let d = ISLAND_RADIUS * 0.95; d > ISLAND_RADIUS * 0.4; d -= 4) {
        const x = Math.cos(angle) * d;
        const z = Math.sin(angle) * d;
        const h = this.heightAt(x, z);
        const nearLake = Math.hypot(x - this.lakeCenter.x, z - this.lakeCenter.y) < this.lakeRadius * 2.6;
        if (!nearLake && h > 0.8 && h < 1.8 && this.slopeAt(x, z) < 0.3) {
          return new THREE.Vector3(x, h + 1.2, z);
        }
      }
    }
    return new THREE.Vector3(0, this.heightAt(0, 0) + 1.2, 0);
  }
}
