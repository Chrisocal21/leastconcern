/**
 * Hand tools and weapons built from parts that match the island: grained
 * wood, knapped stone (the same rock photo as the boulders), bark (the same
 * photo as the pines), twisted fiber cord, dark birch-tar resin, forged iron
 * with rust, and leather. Shared textures are made once; every call returns
 * fresh geometry and materials, so callers may dispose them freely.
 *
 * Each tool is built upright: handle along +Y, grip at y=0, head at the top,
 * blade or point toward +X, flat faces toward +Z and -Z.
 *
 * Some tools also have a hand-made model file, saved in that same upright
 * pose. Once it loads it replaces the built one; until then (or if it fails)
 * the built one stands in.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { ItemId } from '../survival/items';

const MODEL_URLS: Partial<Record<ItemId, string>> = {
  axe_stone: '/assets/models/tools/axe_stone.glb',
  knife_stone: '/assets/models/tools/knife_stone.glb',
  pickaxe_stone: '/assets/models/tools/pickaxe_stone.glb',
  axe_iron: '/assets/models/tools/axe_iron.glb',
  knife_iron: '/assets/models/tools/knife_iron.glb',
  pickaxe_iron: '/assets/models/tools/pickaxe_iron.glb',
  // Crafted on the island, so they use the hand-made models.
  torch: '/assets/models/tools/torch.glb',
  bow_wood: '/assets/models/tools/bow_wood.glb',
  spear_wood: '/assets/models/tools/spear_wood.glb',
  fishing_rod: '/assets/models/tools/fishing_rod.glb',
  // Found, factory-made.
  bow_recurve: '/assets/models/tools/bow_recurve.glb',
};
const models = new Map<ItemId, THREE.Object3D>();
let modelVersion = 0;

/** Goes up each time a model file finishes loading, so anything holding a tool can swap it in. */
export function toolModelVersion(): number {
  return modelVersion;
}

function loadModels(): void {
  const loader = new GLTFLoader();
  for (const [id, url] of Object.entries(MODEL_URLS) as Array<[ItemId, string]>) {
    loader.loadAsync(url).then((gltf) => {
      models.set(id, gltf.scene);
      modelVersion++;
    }).catch((err) => console.warn(`[tools] ${url} did not load; using the built ${id}`, err));
  }
}
loadModels();

/** A fresh copy of a loaded model: own geometry and materials (callers dispose them), shared textures. */
function fromModel(itemId: ItemId): THREE.Group | null {
  const src = models.get(itemId);
  if (!src) return null;
  const copy = src.clone(true);
  copy.traverse((n) => {
    const mesh = n as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry = mesh.geometry.clone();
    mesh.material = (mesh.material as THREE.Material).clone();
  });
  const g = new THREE.Group();
  g.add(copy);
  return g;
}

const v = (x: number, y: number, z = 0) => new THREE.Vector3(x, y, z);

function hash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/** Same answer for the same spot, so split vertices of one corner move together. */
function hashAt(x: number, y: number, z: number, seed: number): number {
  return hash(Math.round(x * 4000) * 0.0131 + Math.round(y * 4000) * 0.0719 + Math.round(z * 4000) * 0.0373 + seed * 1.37);
}

/** Smooth noise on a gx-by-gy grid that wraps, sampled in pixels of a w-by-h canvas. */
function noise(w: number, h: number, gx: number, gy: number, seed: number): (x: number, y: number) => number {
  const cells = Array.from({ length: gx * gy }, (_, i) => hash(i * 1.618 + seed * 97.3));
  const at = (i: number, j: number) => cells[(((j % gy) + gy) % gy) * gx + (((i % gx) + gx) % gx)];
  return (x, y) => {
    const fx = (x / w) * gx;
    const fy = (y / h) * gy;
    const x0 = Math.floor(fx);
    const y0 = Math.floor(fy);
    const tx = fx - x0;
    const ty = fy - y0;
    const sx = tx * tx * (3 - 2 * tx);
    const sy = ty * ty * (3 - 2 * ty);
    const a = at(x0, y0);
    const b = at(x0 + 1, y0);
    const c = at(x0, y0 + 1);
    const d = at(x0 + 1, y0 + 1);
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}

function paint(w: number, h: number, fn: (x: number, y: number) => [number, number, number]): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const [r, g, b] = fn(x, y);
      const i = (y * w + x) * 4;
      img.data[i] = Math.max(0, Math.min(255, r * 255));
      img.data[i + 1] = Math.max(0, Math.min(255, g * 255));
      img.data[i + 2] = Math.max(0, Math.min(255, b * 255));
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function photo(url: string): THREE.Texture {
  const t = new THREE.TextureLoader().load(url);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const textures = new Map<string, THREE.Texture>();
function cached(key: string, make: () => THREE.Texture): THREE.Texture {
  let t = textures.get(key);
  if (!t) {
    t = make();
    textures.set(key, t);
  }
  return t;
}

/** Split, smoothed wood: fibres run down the length (v), with a few dark growth lines. */
const grainTex = () => cached('grain', () => {
  const warp = noise(128, 128, 4, 3, 1);
  const fibre = noise(128, 128, 36, 5, 2);
  const fine = noise(128, 128, 64, 32, 3);
  return paint(128, 128, (x, y) => {
    const f = fibre(x + warp(x, y) * 14, y);
    const line = Math.abs(((f * 6) % 1) - 0.5) < 0.06 ? 0.82 : 1;
    const k = (0.66 + 0.26 * f + 0.1 * fine(x, y)) * line;
    return [k, k * 0.95, k * 0.88];
  });
});

/** Twisted plant-fibre cord: diagonal plies with loose hairs. */
const cordTex = () => cached('cord', () => {
  const hair = noise(64, 64, 32, 32, 4);
  return paint(64, 64, (x, y) => {
    const s = (x / 64) * 3 + (y / 64) * 4;
    const ply = Math.pow(Math.abs(Math.sin(Math.PI * s)), 0.5);
    const k = 0.5 + 0.42 * ply + 0.14 * (hair(x, y) - 0.5);
    return [k, k * 0.93, k * 0.78];
  });
});

/** Hand-forged iron: dark scale, hammer marks and patches of rust. */
const ironTex = () => cached('iron', () => {
  const big = noise(128, 128, 5, 5, 5);
  const mid = noise(128, 128, 16, 16, 6);
  const pit = noise(128, 128, 48, 48, 7);
  return paint(128, 128, (x, y) => {
    const n = big(x, y) * 0.6 + mid(x, y) * 0.4;
    const base = 0.3 + 0.16 * mid(x, y) - (pit(x, y) < 0.18 ? 0.08 : 0);
    const rust = Math.max(0, Math.min(1, (n - 0.52) / 0.16)) * 0.85;
    const rv = 0.75 + 0.5 * pit(x, y);
    return [
      base * (1 - rust) + 0.45 * rv * rust,
      base * 1.02 * (1 - rust) + 0.24 * rv * rust,
      base * 1.06 * (1 - rust) + 0.12 * rv * rust,
    ];
  });
});

/** Worn leather: mottled brown with fine creases. */
const leatherTex = () => cached('leather', () => {
  const blot = noise(64, 64, 6, 6, 8);
  const crease = noise(64, 64, 20, 20, 9);
  return paint(64, 64, (x, y) => {
    const c = Math.abs(crease(x, y) - 0.5) < 0.035 ? 0.75 : 1;
    const k = (0.72 + 0.4 * blot(x, y)) * c;
    return [0.44 * k, 0.29 * k, 0.17 * k];
  });
});

const stoneTex = () => cached('stone', () => photo('/assets/textures/rocks/rock_boulder_dry.jpg'));
const barkTex = () => cached('bark', () => photo('/assets/textures/trees/pine_bark.jpg'));
const endGrainTex = () => cached('endgrain', () => photo('/assets/textures/trees/end_grain.jpg'));

type Mat = THREE.MeshStandardMaterial;
const std = (p: THREE.MeshStandardMaterialParameters): Mat => new THREE.MeshStandardMaterial(p);

/** Smoothed handle wood; the colour sets the kind (pale ash, brown olive, dark old wood). */
const wood = (color: number, rough = 0.78): Mat => std({ color, map: grainTex(), bumpMap: grainTex(), bumpScale: 1.5, roughness: rough });
/** Knapped stone. Flat shading keeps every flake scar a sharp facet. */
const stone = (color = 0x9b9387): Mat => std({ color, map: stoneTex(), bumpMap: stoneTex(), bumpScale: 2.5, roughness: 0.62, flatShading: true });
const cord = (color = 0xc9ad74): Mat => std({ color, map: cordTex(), bumpMap: cordTex(), bumpScale: 3, roughness: 0.95 });
const resin = (): Mat => std({ color: 0x24160b, roughness: 0.32 });
const iron = (shine = false): Mat => std({
  map: ironTex(), bumpMap: ironTex(), bumpScale: 1.2, metalness: 0.6, roughness: 0.5, flatShading: true, vertexColors: shine,
});
const leather = (color = 0xffffff): Mat => std({ color, map: leatherTex(), bumpMap: leatherTex(), bumpScale: 2, roughness: 0.72 });
const bark = (): Mat => std({ color: 0xc8bcae, map: barkTex(), bumpMap: barkTex(), bumpScale: 3, roughness: 0.95 });
const endGrain = (): Mat => std({ color: 0xd8c8b0, map: endGrainTex(), roughness: 0.9 });

const ASH = 0xa8957a; // pale split wood, sun-bleached
const OLIVE = 0x8e765c; // brown, close-grained
const OLD = 0x66533f; // darkened by hands and smoke

interface RodOptions {
  sides?: number;
  /** Points sampled along the line. */
  rings?: number;
  /** Random lumpiness of each ring. */
  wobble?: number;
  seed?: number;
  /** Texture repeats around the rod. */
  wraps?: number;
  /** Close the ends (group 1, so a second material can paint them). */
  caps?: boolean;
}

/**
 * A rod along a smooth line through `pts`, with radius `r(t)` (t from 0 to 1).
 * Texture u runs around and v along, scaled so the picture keeps its
 * proportions, the same way the tree trunks do it.
 */
function rod(pts: THREE.Vector3[] | THREE.Curve<THREE.Vector3>, r: (t: number) => number, o: RodOptions = {}): THREE.BufferGeometry {
  const curve = Array.isArray(pts) ? new THREE.CatmullRomCurve3(pts) : pts;
  const s = o.sides ?? 8;
  const n = (o.rings ?? 12) + 1;
  const wraps = o.wraps ?? 1;
  const seed = o.seed ?? 1;
  const spine = curve.getSpacedPoints(n - 1);
  const radii = spine.map((_, i) => r(i / (n - 1)));
  const vScale = wraps / (2 * Math.PI * Math.max(radii[0], 0.004));
  const pos: number[] = [];
  const nor: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const t = v(0, 0);
  const nrm = v(1, 0);
  const bin = v(0, 0);
  const dir = v(0, 0);
  const p = v(0, 0);
  const tangents: THREE.Vector3[] = [];
  let run = 0;
  for (let i = 0; i < n; i++) {
    if (i > 0) run += spine[i].distanceTo(spine[i - 1]);
    t.subVectors(spine[Math.min(i + 1, n - 1)], spine[Math.max(i - 1, 0)]).normalize();
    tangents.push(t.clone());
    if (i === 0 && Math.abs(t.x) > 0.9) nrm.set(0, 0, 1);
    nrm.addScaledVector(t, -nrm.dot(t)).normalize();
    bin.crossVectors(t, nrm);
    for (let j = 0; j <= s; j++) {
      const th = (j / s) * Math.PI * 2;
      const k = 1 + (o.wobble ?? 0) * (hash(i * 31.7 + (j % s) * 7.3 + seed * 13.1) - 0.5) * 2;
      dir.copy(nrm).multiplyScalar(Math.cos(th)).addScaledVector(bin, Math.sin(th));
      p.copy(spine[i]).addScaledVector(dir, radii[i] * k);
      pos.push(p.x, p.y, p.z);
      nor.push(dir.x, dir.y, dir.z);
      uv.push((j / s) * wraps, run * vScale);
    }
  }
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < s; j++) {
      const a = i * (s + 1) + j;
      const b = a + s + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const sideCount = idx.length;
  if (o.caps !== false) {
    for (const end of [0, n - 1]) {
      const out = tangents[end].clone().multiplyScalar(end === 0 ? -1 : 1);
      const c = pos.length / 3;
      pos.push(spine[end].x, spine[end].y, spine[end].z);
      nor.push(out.x, out.y, out.z);
      uv.push(0.5, 0.5);
      for (let j = 0; j <= s; j++) {
        const q = (end * (s + 1) + j) * 3;
        pos.push(pos[q], pos[q + 1], pos[q + 2]);
        nor.push(out.x, out.y, out.z);
        const th = (j / s) * Math.PI * 2;
        uv.push(0.5 + 0.5 * Math.cos(th), 0.5 + 0.5 * Math.sin(th));
      }
      // Wind each fan so it faces outward.
      const a = v(pos[c * 3 + 3], pos[c * 3 + 4], pos[c * 3 + 5]).sub(spine[end]);
      const b = v(pos[c * 3 + 6], pos[c * 3 + 7], pos[c * 3 + 8]).sub(spine[end]);
      const flip = a.cross(b).dot(out) < 0;
      for (let j = 0; j < s; j++) {
        if (flip) idx.push(c, c + 2 + j, c + 1 + j);
        else idx.push(c, c + 1 + j, c + 2 + j);
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.addGroup(0, sideCount, 0);
  if (idx.length > sideCount) geo.addGroup(sideCount, idx.length - sideCount, 1);
  return geo;
}

interface SlabOptions {
  seed?: number;
  /** How far each flake scar is pushed in or out, as a share of the thickness. */
  chip?: number;
  /** Width of the sharpened rim. */
  edge?: number;
  /** Thickness factor at a point (1 = full), for blades that thin toward the edge. */
  taper?: (x: number, y: number) => number;
  /** Texture repeats per metre. */
  uv?: number;
  /** Brighten where this returns 1 (a freshly honed edge), via vertex colours. */
  shine?: (x: number, y: number) => number;
}

/**
 * A flat blade or head from an outline in the XY plane, thick in Z, with a
 * bevelled rim so the edges come to a point. Flake scars are random dents in
 * the faces.
 */
function slab(outline: Array<[number, number]>, thick: number, o: SlabOptions = {}): THREE.BufferGeometry {
  const shape = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const edge = o.edge ?? thick * 0.6;
  const core = thick * 0.1;
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: core, bevelEnabled: true, bevelThickness: (thick - core) / 2,
    bevelSize: edge, bevelOffset: -edge, bevelSegments: 1, curveSegments: 1,
  });
  geo.translate(0, 0, -core / 2);
  const p = geo.attributes.position as THREE.BufferAttribute;
  const uv = geo.attributes.uv as THREE.BufferAttribute;
  const seed = o.seed ?? 1;
  const colors: number[] = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const y = p.getY(i);
    let z = p.getZ(i);
    if (o.taper) z *= o.taper(x, y);
    if (Math.abs(z) > core) z += Math.sign(z) * (hashAt(x, y, Math.sign(z), seed) - 0.5) * thick * (o.chip ?? 0.3);
    p.setZ(i, z);
    uv.setXY(i, uv.getX(i) * (o.uv ?? 6), uv.getY(i) * (o.uv ?? 6));
    if (o.shine) {
      const k = 0.78 + 0.5 * o.shine(x, y);
      colors.push(k, k, k);
    }
  }
  if (o.shine) geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  return geo;
}

/** A rough cobble: an icosphere with its corners pushed in and out. */
function cobble(r: number, sx: number, sy: number, sz: number, seed: number, rough = 0.22): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(r, 1);
  const p = geo.attributes.position as THREE.BufferAttribute;
  const d = v(0, 0);
  for (let i = 0; i < p.count; i++) {
    d.set(p.getX(i), p.getY(i), p.getZ(i));
    const k = 1 + (hashAt(d.x, d.y, d.z, seed) - 0.5) * 2 * rough;
    p.setXYZ(i, d.x * k * sx, d.y * k * sy, d.z * k * sz);
  }
  geo.computeVertexNormals();
  return geo;
}

/** Cord wound round a rod along Y, from y0 to y1. */
function wrap(y0: number, y1: number, r: number, turns: number, cordR = 0.003, cx = 0, cz = 0): THREE.BufferGeometry {
  const pts: THREE.Vector3[] = [];
  const steps = Math.max(8, Math.round(turns * 10));
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * turns * Math.PI * 2;
    pts.push(v(cx + Math.cos(a) * r, y0 + (y1 - y0) * (i / steps), cz + Math.sin(a) * r));
  }
  return rod(pts, () => cordR, { sides: 5, rings: steps * 2, wraps: 1 });
}

/** Lashing that crosses over a head where it meets the haft: an X on each face. */
function crossLash(g: THREE.Group, y: number, half: number, z: number, cordR = 0.0032): void {
  const m = cord();
  for (const side of [1, -1]) {
    for (const lean of [1, -1]) {
      add(g, rod([v(lean * 0.024, y - half, side * z * 0.8), v(0, y, side * z), v(-lean * 0.024, y + half, side * z * 0.8)], () => cordR, { sides: 5, rings: 8 }), m);
    }
  }
}

function add(g: THREE.Group, geo: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0, rz = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  mesh.rotation.z = rz;
  g.add(mesh);
  return mesh;
}

/** Torch flame: two glowing cones, named so the held copy keeps them bright. */
function flame(g: THREE.Group, y: number): void {
  const outer = new THREE.MeshStandardMaterial({
    color: 0xff8c2a, emissive: 0xff6a00, emissiveIntensity: 1.8, transparent: true, opacity: 0.9, depthWrite: false,
  });
  const inner = outer.clone();
  inner.color.setHex(0xffd45c);
  add(g, new THREE.ConeGeometry(0.04, 0.14, 7), outer, 0, y + 0.06).name = 'flame';
  add(g, new THREE.ConeGeometry(0.024, 0.08, 7), inner, 0, y + 0.035).name = 'flame';
}

/** A plain straight handle from just below the grip up to `top`. */
function haft(top: number, r0: number, r1: number, color: number, seed: number, crook = 0.006): THREE.BufferGeometry {
  return rod(
    [v(0, -0.05), v(crook, top * 0.3), v(-crook * 0.7, top * 0.65), v(crook * 0.3, top)],
    (t) => r0 + (r1 - r0) * t,
    { wobble: 0.04, seed, rings: 14 },
  );
}

const BUILDERS: Partial<Record<ItemId, () => THREE.Group>> = {
  axe_stone: () => {
    const g = new THREE.Group();
    add(g, haft(0.38, 0.016, 0.02, ASH, 3), wood(ASH));
    const head = slab([
      [-0.05, 0], [-0.042, -0.017], [0, -0.024], [0.05, -0.031], [0.092, -0.042], [0.108, -0.026], [0.115, 0],
      [0.108, 0.026], [0.092, 0.042], [0.05, 0.031], [0, 0.024], [-0.042, 0.017],
    ], 0.034, { seed: 5, chip: 0.35, edge: 0.012, taper: (x) => (x < 0.02 ? 1 : 1 - ((x - 0.02) / 0.1) * 0.6) });
    add(g, head, stone(), 0, 0.31);
    crossLash(g, 0.31, 0.04, 0.023);
    add(g, wrap(0.255, 0.272, 0.0195, 3), cord());
    add(g, wrap(0.348, 0.365, 0.0205, 3), cord());
    return g;
  },
  pickaxe_stone: () => {
    const g = new THREE.Group();
    add(g, haft(0.42, 0.017, 0.021, ASH, 4), wood(ASH));
    add(g, rod(
      [v(-0.145, 0.372), v(-0.075, 0.402), v(0, 0.414), v(0.075, 0.402), v(0.145, 0.372)],
      (t) => 0.004 + 0.027 * Math.pow(Math.sin(Math.PI * t), 0.75),
      { sides: 7, rings: 16, wobble: 0.16, seed: 9, wraps: 2 },
    ), stone(0x8f887d));
    crossLash(g, 0.41, 0.042, 0.032);
    add(g, wrap(0.35, 0.37, 0.022, 3), cord());
    return g;
  },
  knife_stone: () => {
    const g = new THREE.Group();
    add(g, rod([v(0, -0.04), v(0.002, 0.03), v(0, 0.095)], (t) => 0.014 + 0.002 * Math.sin(Math.PI * t), { seed: 6 }), wood(OLIVE));
    add(g, wrap(-0.018, 0.075, 0.0158, 13, 0.0027), cord());
    add(g, rod([v(0, 0.074), v(0, 0.094)], (t) => 0.017 - 0.003 * t, { sides: 9, rings: 3 }), resin());
    add(g, slab([
      [-0.015, 0.082], [0.015, 0.082], [0.022, 0.11], [0.021, 0.15], [0.013, 0.19], [0.002, 0.236],
      [-0.006, 0.205], [-0.012, 0.165], [-0.017, 0.12],
    ], 0.01, { seed: 7, chip: 0.45, edge: 0.007 }), stone(0x7d756b));
    return g;
  },
  sickle_stone: () => {
    // A crescent of knapped flint set into the top of a short haft with
    // birch tar and cord: the oldest kind of sickle.
    const g = new THREE.Group();
    add(g, haft(0.15, 0.016, 0.017, OLIVE, 11, 0.004), wood(OLIVE));
    const outer: Array<[number, number]> = [];
    const inner: Array<[number, number]> = [];
    const c = v(0.09, 0.14);
    const ro = 0.1;
    for (let i = 0; i <= 14; i++) {
      const s = i / 14;
      const a = THREE.MathUtils.degToRad(190 - s * 205);
      const w = 0.024 * Math.pow(1 - s, 0.6) + 0.001;
      outer.push([c.x + Math.cos(a) * ro, c.y + Math.sin(a) * ro]);
      inner.push([c.x + Math.cos(a) * (ro - w), c.y + Math.sin(a) * (ro - w)]);
    }
    add(g, slab([...outer, ...inner.reverse()], 0.009, { seed: 10, chip: 0.4, edge: 0.006 }), stone(0x8a8277));
    add(g, rod([v(0, 0.112), v(0, 0.152)], (t) => 0.0185 - 0.002 * t, { sides: 9, rings: 3 }), resin());
    add(g, wrap(0.095, 0.118, 0.018, 4, 0.003), cord());
    add(g, wrap(-0.025, 0.06, 0.0175, 9, 0.003), cord());
    return g;
  },
  spear_wood: () => {
    const g = new THREE.Group();
    add(g, rod([v(0, -0.05), v(0.004, 0.2), v(-0.003, 0.45), v(0, 0.66)], (t) => 0.013 - 0.002 * t, { rings: 18, wobble: 0.04, seed: 12 }), wood(ASH));
    add(g, slab([
      [-0.012, 0.628], [0.012, 0.628], [0.02, 0.665], [0.021, 0.7], [0.013, 0.742], [0, 0.79],
      [-0.013, 0.742], [-0.021, 0.7], [-0.02, 0.665],
    ], 0.011, { seed: 13, chip: 0.45, edge: 0.008 }), stone(0x857d72));
    add(g, rod([v(0, 0.622), v(0, 0.64)], () => 0.0145, { sides: 9, rings: 2 }), resin());
    add(g, wrap(0.595, 0.632, 0.0138, 7, 0.0028), cord());
    return g;
  },
  club_wood: () => {
    // A branch still in its bark, with an end-grain top and a bound grip.
    const g = new THREE.Group();
    add(g, rod(
      [v(0, -0.05), v(0.008, 0.12), v(-0.006, 0.27), v(0.004, 0.41)],
      (t) => 0.018 + 0.004 * t + 0.03 * t * t,
      { sides: 10, rings: 16, wobble: 0.08, seed: 14, wraps: 1 },
    ), [bark(), endGrain()]);
    for (const [y, a] of [[0.18, 0.5], [0.27, 2.7], [0.33, 4.4]]) {
      const r = 0.018 + 0.004 * (y / 0.46) + 0.03 * (y / 0.46) ** 2;
      add(g, cobble(0.011, 1, 1.3, 1, y * 100), bark(), Math.cos(a) * r, y, Math.sin(a) * r);
    }
    add(g, wrap(-0.035, 0.07, 0.0195, 9, 0.0032), cord());
    return g;
  },
  torch: () => {
    const g = new THREE.Group();
    add(g, haft(0.3, 0.015, 0.017, OLD, 15), wood(OLD));
    add(g, rod([v(0, 0.22), v(0, 0.28), v(0, 0.34)], (t) => 0.02 + 0.014 * Math.sin(Math.PI * t), { sides: 9, rings: 8, wobble: 0.12, seed: 16 }), cord(0x5a4632));
    add(g, wrap(0.225, 0.335, 0.03, 4, 0.004), cord(0x3e3022));
    flame(g, 0.33);
    return g;
  },
  bow_wood: () => {
    // A self bow centred on the grip; the limbs bend away from the string.
    const g = new THREE.Group();
    const tip = 0.235;
    add(g, rod(
      [v(-0.046, -tip), v(-0.012, -0.15), v(0.014, -0.06), v(0.019, 0), v(0.014, 0.06), v(-0.012, 0.15), v(-0.046, tip)],
      (t) => 0.005 + 0.009 * (1 - Math.pow(Math.abs(2 * t - 1), 1.6)),
      { rings: 28, seed: 17 },
    ), wood(OLIVE, 0.6));
    add(g, wrap(-0.04, 0.04, 0.0145, 10, 0.0026, 0.018), leather());
    add(g, rod([v(-0.047, -tip + 0.004), v(-0.047, tip - 0.004)], () => 0.0018, { sides: 4, rings: 1 }), cord(0xe0d4b4));
    return g;
  },
  hammer_stone: () => {
    const g = new THREE.Group();
    add(g, haft(0.3, 0.016, 0.019, OLIVE, 18), wood(OLIVE));
    add(g, cobble(0.04, 1.5, 0.95, 1, 19), stone(0x8d877c), 0.012, 0.285);
    crossLash(g, 0.285, 0.035, 0.04);
    return g;
  },
  fishing_rod: () => {
    const g = new THREE.Group();
    const tip = v(0.045, 0.68);
    add(g, rod([v(0, -0.05), v(0, 0.25), v(0.012, 0.5), tip], (t) => 0.015 - 0.011 * t, { rings: 20, seed: 21 }), wood(0xb3a07a, 0.55));
    for (const y of [0.16, 0.36, 0.55]) add(g, wrap(y - 0.005, y + 0.005, 0.015 - 0.011 * (y / 0.73) + 0.001, 2, 0.002, y > 0.5 ? 0.01 : 0), cord(0x6b5638));
    add(g, wrap(0.02, 0.085, 0.0195, 16, 0.0024), cord(0xddd5bf));
    add(g, rod([tip, v(0.06, 0.6), v(0.066, 0.52)], () => 0.001, { sides: 3, rings: 6, caps: false }), cord(0xe8e2d0));
    return g;
  },
  axe_iron: () => {
    const g = new THREE.Group();
    add(g, rod([v(0, -0.05), v(-0.006, 0.12), v(0.004, 0.27), v(-0.004, 0.39)], (t) => 0.017 + 0.004 * Math.sin(Math.PI * t * 0.8), { rings: 16, seed: 22 }), wood(OLD, 0.6));
    const head = slab([
      [-0.042, -0.024], [0.02, -0.024], [0.058, -0.034], [0.098, -0.062], [0.124, -0.056], [0.132, -0.01],
      [0.128, 0.03], [0.118, 0.046], [0.07, 0.03], [0.02, 0.024], [-0.042, 0.024],
    ], 0.032, {
      seed: 23, chip: 0.05, edge: 0.004,
      taper: (x) => (x < 0.02 ? 1 : 1 - ((x - 0.02) / 0.11) * 0.82),
      shine: (x) => (x > 0.118 ? 1 : 0),
    });
    add(g, head, iron(true), 0, 0.355);
    return g;
  },
  pickaxe_iron: () => {
    const g = new THREE.Group();
    add(g, haft(0.42, 0.017, 0.021, OLD, 24), wood(OLD, 0.6));
    add(g, rod(
      [v(-0.155, 0.382), v(-0.08, 0.412), v(0, 0.424), v(0.08, 0.412), v(0.155, 0.382)],
      (t) => 0.003 + 0.017 * Math.pow(Math.sin(Math.PI * t), 0.55),
      { sides: 4, rings: 16, seed: 25, wraps: 2 },
    ), iron());
    add(g, rod([v(0, 0.4), v(0, 0.448)], () => 0.025, { sides: 8, rings: 2 }), iron());
    return g;
  },
  knife_iron: () => {
    const g = new THREE.Group();
    add(g, rod([v(0, -0.04), v(0, 0.03), v(0, 0.09)], (t) => 0.014 + 0.002 * Math.sin(Math.PI * t), { seed: 26 }), wood(OLIVE, 0.55));
    for (const y of [-0.01, 0.05]) add(g, rod([v(0, y, -0.016), v(0, y, 0.016)], () => 0.0028, { sides: 6, rings: 1 }), std({ color: 0xb08d57, metalness: 0.8, roughness: 0.35 }));
    add(g, slab([
      [0.013, 0.088], [-0.006, 0.09], [-0.008, 0.2], [-0.002, 0.232], [0.008, 0.212], [0.018, 0.16], [0.02, 0.11],
    ], 0.006, {
      seed: 27, chip: 0.02, edge: 0.003,
      taper: (x) => (x < -0.002 ? 1 : 1 - ((x + 0.002) / 0.022) * 0.75),
      shine: (x) => (x > 0.012 ? 1 : 0),
    }), iron(true));
    add(g, rod([v(0, 0.084), v(0, 0.096)], () => 0.016, { sides: 8, rings: 1 }), iron());
    return g;
  },
  machete: () => {
    // The resort's grounds machete: a black grip with brass rivets, a long
    // thin blade that has been left out in the rain.
    const g = new THREE.Group();
    add(g, rod([v(0, -0.045), v(0.003, 0.03), v(0, 0.1)], (t) => 0.015 + 0.003 * Math.sin(Math.PI * t), { sides: 8, seed: 28 }), wood(0x3a2c22, 0.5));
    for (const y of [-0.015, 0.035, 0.08]) add(g, rod([v(0, y, -0.017), v(0, y, 0.017)], () => 0.0026, { sides: 6, rings: 1 }), std({ color: 0xb08d57, metalness: 0.8, roughness: 0.35 }));
    add(g, slab([
      [-0.01, 0.1], [0.018, 0.1], [0.026, 0.2], [0.032, 0.32], [0.03, 0.4], [0.016, 0.45], [-0.012, 0.44], [-0.012, 0.3],
    ], 0.005, {
      seed: 29, chip: 0.02, edge: 0.003,
      taper: (x) => (x < -0.004 ? 1 : 1 - ((x + 0.004) / 0.035) * 0.7),
      shine: (x, y) => (x > 0.02 || y > 0.43 ? 1 : 0),
    }), iron(true));
    return g;
  },
  paddle: () => {
    const g = new THREE.Group();
    add(g, rod([v(0, -0.06), v(0.003, 0.15), v(0, 0.32)], () => 0.014, { rings: 12, seed: 30 }), wood(ASH, 0.7));
    add(g, rod([v(-0.035, -0.06), v(0.035, -0.06)], () => 0.012, { rings: 3 }), wood(ASH, 0.7));
    add(g, slab([
      [-0.012, 0.29], [0.012, 0.29], [0.045, 0.34], [0.05, 0.46], [0.04, 0.53], [0, 0.55], [-0.04, 0.53], [-0.05, 0.46], [-0.045, 0.34],
    ], 0.014, { seed: 31, chip: 0.04, edge: 0.012, uv: 4 }), wood(ASH, 0.7));
    return g;
  },
};

/** The tool upright in the hand frame, or null if it is not a built tool. */
export function buildTool(itemId: ItemId): THREE.Group | null {
  const model = fromModel(itemId);
  if (model) {
    if (itemId === 'torch') flame(model, 0.33); // the model is the unlit head
    return model;
  }
  // Until the recurve model loads, the self bow stands in.
  const make = BUILDERS[itemId === 'bow_recurve' ? 'bow_wood' : itemId];
  return make ? make() : null;
}

/**
 * Lie an upright tool flat on the cloth: handle along +X, blade toward +Z,
 * flat face down, resting on y=0.
 */
export function layFlat(tool: THREE.Group): THREE.Group {
  tool.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(v(0, 0, 1), v(1, 0, 0), v(0, 1, 0)));
  tool.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(tool);
  tool.position.set(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  const g = new THREE.Group();
  g.add(tool);
  return g;
}

/** Shield: split logs side by side, a hide stretched over them, rope round the rim. Already flat. */
export function buildShield(): THREE.Group {
  const g = new THREE.Group();
  const m = bark();
  for (let i = 0; i < 4; i++) {
    const z = (i - 1.5) * 0.052;
    const half = 0.1 + (i === 0 || i === 3 ? -0.02 : 0);
    add(g, rod([v(-half, 0.025, z), v(half, 0.025, z)], () => 0.026, { sides: 8, rings: 3, wobble: 0.05, seed: 40 + i }), [m, endGrain()]);
  }
  const hide = slab([
    [-0.08, -0.07], [0, -0.085], [0.08, -0.07], [0.09, 0], [0.08, 0.07], [0, 0.085], [-0.08, 0.07], [-0.09, 0],
  ], 0.008, { seed: 44, chip: 0.2, edge: 0.004, uv: 5 });
  hide.rotateX(-Math.PI / 2);
  add(g, hide, leather(0xd9c3a3), 0, 0.054);
  for (const x of [-0.06, 0.06]) {
    add(g, rod([v(x, 0.05, -0.105), v(x, 0.06, 0), v(x, 0.05, 0.105)], () => 0.004, { sides: 5, rings: 8 }), cord());
  }
  return g;
}

/** Arrow: a thin shaft, a knapped point and three feathers. Already flat. */
/** A factory sport arrow: black carbon shaft, steel point, orange and white vanes. */
export function buildSportArrow(): THREE.Group {
  const g = new THREE.Group();
  add(g, rod([v(-0.16, 0.008), v(0.16, 0.008)], () => 0.004, { sides: 6, rings: 2 }), std({ color: 0x1c1d20, roughness: 0.45 }));
  add(g, rod([v(0.155, 0.008), v(0.19, 0.008)], (t) => 0.0055 * (1 - t), { sides: 6, rings: 2 }), std({ color: 0xb8bcc2, roughness: 0.3, metalness: 0.8 }));
  for (let i = 0; i < 3; i++) {
    const vane = new THREE.Mesh(
      new THREE.PlaneGeometry(0.045, 0.012),
      std({ color: i === 0 ? 0xe07a2e : 0xeeeae0, roughness: 0.6, side: THREE.DoubleSide }),
    );
    vane.position.set(-0.13, 0.008, 0);
    vane.rotation.x = (i / 3) * Math.PI * 2;
    vane.translateY(0.006);
    g.add(vane);
  }
  return g;
}

export function buildArrow(): THREE.Group {
  const g = new THREE.Group();
  add(g, rod([v(-0.15, 0.008), v(0.15, 0.008)], () => 0.0045, { sides: 5, rings: 2 }), wood(ASH, 0.6));
  const point = slab([[-0.006, 0], [0.006, 0], [0.008, 0.012], [0, 0.04], [-0.008, 0.012]], 0.004, { seed: 45, chip: 0.4, edge: 0.003 });
  point.rotateZ(-Math.PI / 2);
  point.rotateX(Math.PI / 2);
  add(g, point, stone(0x7d756b), 0.148, 0.008);
  const feather = std({ color: 0xd9d0bd, roughness: 0.9, side: THREE.DoubleSide });
  for (let i = 0; i < 3; i++) {
    const vane = new THREE.Mesh(new THREE.PlaneGeometry(0.055, 0.014), feather.clone());
    vane.position.set(-0.12, 0.008, 0);
    vane.rotation.x = (i / 3) * Math.PI * 2;
    vane.translateY(0.007);
    g.add(vane);
  }
  feather.dispose();
  return g;
}
