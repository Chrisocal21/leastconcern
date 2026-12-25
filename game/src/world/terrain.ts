/**
 * Procedural island terrain: simplex-fbm heightmap with radial falloff so the
 * island sinks below sea level (y = 0) at the edges, plus one carved lake.
 * The analytic heightAt() is the single source of truth — the render mesh,
 * the Rapier trimesh collider, and vegetation placement all sample it, so
 * they can never disagree.
 */
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { MeshStandardNodeMaterial } from 'three/webgpu';
import { attribute, mix, positionWorld, texture, vec2, vec3, clamp, float, sin, abs, time, dot } from 'three/tsl';
import { SimplexNoise2D } from './noise';
import { mulberry32 } from './rng';

export const ISLAND_SIZE = 600;
export const SEA_LEVEL = 0;
const SEGMENTS = 200;
const ISLAND_RADIUS = ISLAND_SIZE / 2;

const COLOR_SAND = new THREE.Color(0xd9c58f);
const COLOR_GRASS = new THREE.Color(0x6f8a40);
const COLOR_DRY_GRASS = new THREE.Color(0xbcab6c);
const COLOR_ROCK = new THREE.Color(0x9a958c);

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.min(1, Math.max(0, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/** Real ground textures (Poly Haven, CC0), blended per vertex by height and slope. */
function buildGroundMaterial(): MeshStandardNodeMaterial {
  const loader = new THREE.TextureLoader();
  const load = (name: string) => {
    const t = loader.load(`/assets/textures/ground/${name}.jpg`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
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
  const sandTex = texture(sand, uv).rgb;
  // "rock.jpg" is really a green mossy grass, so it is the green layer.
  const green = texture(rock, uv).rgb.mul(vec3(1.05, 1.0, 0.78));
  // Golden dry grass: two textures at different scales, so the repeat is harder to spot.
  const golden = texture(grass, uv).rgb.add(texture(dirt, uv.mul(0.37)).rgb).mul(vec3(0.5, 0.5, 0.36));
  // Grey stone made from the sand texture's light and dark, so no extra file is needed.
  const stone = vec3(dot(sandTex, vec3(0.299, 0.587, 0.114))).mul(vec3(1.3, 1.27, 1.2));
  const blend = sandTex.mul(vec3(1.45, 1.3, 1.02)).mul(w.x)
    .add(green.mul(w.y))
    .add(golden.mul(w.z))
    .add(stone.mul(w.w));
  // The old vertex color still carries the large soft patches of color.
  const macro = attribute('color', 'vec3').mul(2.0);

  const mat = new MeshStandardNodeMaterial({ roughness: 1, metalness: 0 });
  const land = mix(blend, blend.mul(macro), 0.55);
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
  readonly lakeRadius = 26;
  /** Water surface height of the lake. */
  readonly lakeLevel = 0.9;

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

    this.mesh = this.buildMesh();
  }

  /** Analytic terrain height at world (x, z). */
  heightAt(x: number, z: number): number {
    const r = Math.hypot(x, z) / ISLAND_RADIUS;

    const base = this.noise.fbm(x * 0.004, z * 0.004, 4);
    const detail = this.detailNoise.fbm(x * 0.02, z * 0.02, 3);
    let h = base * 16 + detail * 2.2 + 9;

    // Central highland where the ΙΡΙΣ station will eventually sit.
    const peak = Math.exp(-(x * x + z * z) / (110 * 110));
    h += peak * 20;

    // Radial falloff: sink below sea level toward the rim.
    const mask = 1 - smoothstep(0.55, 0.98, r);
    h = h * mask - 14 * smoothstep(0.78, 1.05, r);

    // Inland only, so the coast and beaches keep their shape: soft rolling hills,
    // and low rounded knolls where the stone outcrops are coloured.
    const inland = (1 - smoothstep(0.5, 0.75, r)) * smoothstep(3, 9, h);
    if (inland > 0) {
      h += this.detailNoise.fbm(x * 0.011 + 50, z * 0.011 - 30, 3) * 5 * inland;
      const k = Math.max(0, this.noise.noise(x * 0.018 - 9, z * 0.018 + 21) - 0.3) / 0.7;
      h += k * k * 3.5 * inland;
    }

    // Carve the lake basin.
    const lakeDist = Math.hypot(x - this.lakeCenter.x, z - this.lakeCenter.y);
    const lakeInfluence = 1 - smoothstep(0.35, 1, lakeDist / this.lakeRadius);
    h = h * (1 - lakeInfluence) + (this.lakeLevel - 3.2) * lakeInfluence;

    return h;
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

  private buildMesh(): THREE.Mesh {
    const geo = new THREE.PlaneGeometry(ISLAND_SIZE, ISLAND_SIZE, SEGMENTS, SEGMENTS);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const splat = new Float32Array(pos.count * 4); // sand, grass, dry grass, rock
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
      const grassMix = smoothstep(1.7 + patch, 2.9 + patch, h);
      // Mostly golden dry grass, with green in scattered patches and around the lake.
      const lakeNear = 1 - smoothstep(1.3, 2.4, Math.hypot(x - this.lakeCenter.x, z - this.lakeCenter.y) / this.lakeRadius);
      const greenMix = Math.max(smoothstep(-0.05, 0.4, this.detailNoise.noise(x * 0.018 + 7, z * 0.018 + 3)), lakeNear);
      const dryMix = 1 - greenMix;
      const grass = COLOR_GRASS.clone().lerp(COLOR_DRY_GRASS, dryMix);
      tint.lerp(grass, grassMix);
      // Bare stone on steep ground, in scattered outcrops, and on the high peak.
      const outcrop = this.outcropAt(x, z) * smoothstep(3, 7, h);
      const rockMix = Math.max(smoothstep(0.38, 0.7, slope), outcrop, smoothstep(30, 40, h));
      tint.lerp(COLOR_ROCK, rockMix);
      // Small light and dark changes so large areas do not look flat.
      tint.multiplyScalar(0.88 + 0.24 * (0.5 + 0.5 * this.noise.noise(x * 0.07 + 3, z * 0.07 - 5)));

      // Texture weights follow the same rules as the tint above.
      const wRock = rockMix;
      const wSand = (1 - grassMix) * (1 - rockMix);
      const wGrass = grassMix * (1 - dryMix) * (1 - rockMix);
      const wDry = grassMix * dryMix * (1 - rockMix);
      splat[i * 4] = wSand;
      splat[i * 4 + 1] = wGrass;
      splat[i * 4 + 2] = wDry;
      splat[i * 4 + 3] = wRock;

      colors[i * 3] = tint.r;
      colors[i * 3 + 1] = tint.g;
      colors[i * 3 + 2] = tint.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('splat', new THREE.BufferAttribute(splat, 4));
    geo.computeVertexNormals();

    const mat = buildGroundMaterial();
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
    world.createCollider(rapier.ColliderDesc.trimesh(vertices, indices));
  }

  /** A walkable spawn point on the beach, deterministic for the seed. */
  findBeachSpawn(): THREE.Vector3 {
    for (let angle = 0; angle < Math.PI * 2; angle += 0.05) {
      for (let d = ISLAND_RADIUS * 0.95; d > ISLAND_RADIUS * 0.4; d -= 4) {
        const x = Math.cos(angle) * d;
        const z = Math.sin(angle) * d;
        const h = this.heightAt(x, z);
        if (h > 0.8 && h < 1.8 && this.slopeAt(x, z) < 0.3) {
          return new THREE.Vector3(x, h + 1.2, z);
        }
      }
    }
    return new THREE.Vector3(0, this.heightAt(0, 0) + 1.2, 0);
  }
}
