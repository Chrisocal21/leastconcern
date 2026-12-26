/**
 * Places a guest can walk to and recognise, each worked out from this save's
 * own world so the brochure pins always match:
 *  - North Cove: a sandy bank in the north cove where a cast reaches the sea,
 *    with a weathered fishing sign.
 *  - Highland Rock Shelter: the cave mouth nearest a guest trail, with a rock
 *    overhang over it and a marker on the trail pointing the way.
 *  - Lake Fork: a signpost where the trail from the landing meets the lake,
 *    pointing down each way (and a second post where summit and harbour part).
 *  - Lakeside fishing: its own spot on the lake bank, away from the fork.
 *  - Old Harbour: a faded sign at the end of the harbour trail.
 * Signs are simple boxes with painted canvas faces (placeholders until real
 * models). Looking at one shows its words as the prompt.
 */
import * as THREE from 'three';
import type RAPIER from '@dimforge/rapier3d-compat';
import { COVES, ISLAND_SIZE, SEA_LEVEL, type Terrain } from './terrain';
import type { Trails } from './trails';
import type { CaveMouths } from './caves';
import type { Vegetation } from './vegetation';
import { mulberry32 } from './rng';
import { STRINGS } from '../i18n';

type V2 = THREE.Vector2;
const V2 = THREE.Vector2;
const HALF = ISLAND_SIZE / 2;
/** The cove facing north (−z, the top of the brochure map). */
const NORTH_COVE = 4;
/** How far out a rod cast lands, as in Fishing. */
const CAST = [7, 5.5, 4];
/** Canvas pixels per metre of sign face. */
const PX = 420;

export class Landmarks {
  readonly group = new THREE.Group();
  /** Where to stand at North Cove to cast into the sea. */
  readonly northCove: V2;
  /** The rock shelter's cave mouth. */
  readonly shelter: THREE.Vector3;
  /** Where the summit and harbour trails part. */
  readonly fork: V2;
  /** Where to stand on the lake bank to cast. */
  readonly lakeFishing: V2;
  /** The end of the harbour trail, by the water. */
  readonly harbour: V2;
  /** Middle of the harbour water, for the gulls. */
  readonly harbourWater: V2;
  /** A shallow spot in the lake for the heron, and the way it faces. */
  readonly heronSpot: THREE.Vector3;
  readonly heronFacing: number;

  private readable = new Map<number, () => string>();
  private wood = new THREE.MeshStandardMaterial({ color: 0x6e5f4e, roughness: 0.95 });
  private rand: () => number;

  constructor(
    seed: number,
    private terrain: Terrain,
    trails: Trails,
    caves: CaveMouths,
    private vegetation: Vegetation,
    private rapier: typeof RAPIER,
    private physicsWorld: RAPIER.World,
  ) {
    this.rand = mulberry32(seed ^ 0x51a5);
    const t = terrain;

    // --- Lake Fork: where the trail up from the landing meets the lake and
    // the summit and harbour trails set off. A post there names every way.
    const lake = trails.destinations.lake;
    const up = trails.routes.summit;
    const coast = trails.routes.harbour;
    const arrival = trails.routes.lake;
    this.fork = lake.clone();

    // --- Lakeside fishing: a dry spot on the bank, round from the fork, where
    // a cast toward the middle lands in deep enough water.
    const lc = t.lakeCenter;
    const R = t.lakeRadius;
    const forkAngle = Math.atan2(lake.y - lc.y, lake.x - lc.x);
    let fishing: V2 | null = null;
    let fishingSide = 1;
    search: for (const off of [0.95, -0.95, 1.2, -1.2, 0.75, -0.75, 1.5, -1.5]) {
      for (const r of [R + 1.5, R + 2.5, R + 3.5]) {
        const a = forkAngle + off;
        const p = new V2(lc.x + Math.cos(a) * r, lc.y + Math.sin(a) * r);
        if (t.heightAt(p.x, p.y) < t.lakeLevel + 0.05 || t.slopeAt(p.x, p.y) > 0.4) continue;
        if (p.distanceTo(lake) < 18) continue;
        if (!this.castsInto(p, lc.clone().sub(p).normalize(), 'lake')) continue;
        fishing = p;
        fishingSide = Math.sign(off);
        break search;
      }
    }
    this.lakeFishing = fishing ?? new V2(lc.x + Math.cos(forkAngle + 1) * (R + 2), lc.y + Math.sin(forkAngle + 1) * (R + 2));
    {
      const out = this.lakeFishing.clone().sub(lc).normalize();
      const at = this.lakeFishing.clone().addScaledVector(out, 2.4);
      // Faces away from the water, toward someone walking up to the bank.
      this.sign(at, Math.atan2(out.x, out.y), 1.0, 0.5, () => [
        { text: STRINGS.signs.lakeFishing.toUpperCase(), size: 0.11 },
        { text: STRINGS.signs.lakeFishingLine, size: 0.07 },
      ], () => `${STRINGS.signs.lakeFishing} · ${STRINGS.signs.lakeFishingLine}`, { faded: 0.75, legs: 2 });
    }

    // The Lake Fork post. Each arrow points from the post down its own way;
    // summit and harbour may share the first stretch, and then point alike.
    {
      const ways: Array<{ to: V2; text: () => string }> = [];
      if (up) ways.push({ to: along(up, lake, 14), text: () => STRINGS.signs.summit });
      if (coast) ways.push({ to: along(coast, lake, 14), text: () => STRINGS.signs.harbour });
      if (arrival) ways.push({ to: along(arrival.slice().reverse(), lake, 14), text: () => STRINGS.signs.landing });
      ways.push({ to: this.lakeFishing.clone(), text: () => STRINGS.signs.lakeFishing });
      const post = this.besideJunction(lake, ways.map((w) => w.to));
      this.signpost(post, ways.map((w) => ({ dir: w.to.clone().sub(post).normalize(), text: w.text })));
    }

    // Where the summit and harbour trails really part, if that is further on:
    // walk the harbour trail while it still runs on the summit trail.
    if (up && coast) {
      let split = lake.clone();
      for (const p of coast) {
        if (nearestOn(up, p).d > 2.5) break;
        split = p.clone();
      }
      if (split.distanceTo(lake) > 25) {
        const ways = [
          { to: along(up, split, 14), text: () => STRINGS.signs.summit },
          { to: along(coast, split, 14), text: () => STRINGS.signs.harbour },
          { to: along(coast.slice().reverse(), split, 14), text: () => STRINGS.signs.lakeFork },
        ];
        const post = this.besideJunction(split, ways.map((w) => w.to));
        this.signpost(post, ways.map((w) => ({ dir: w.to.clone().sub(post).normalize(), text: w.text })));
      }
    }

    // --- The heron: shallow water round the other side of the fork.
    {
      const a = forkAngle - fishingSide * 1.25;
      let r = R - 1;
      while (r > R * 0.6 && t.lakeLevel - t.heightAt(lc.x + Math.cos(a) * r, lc.y + Math.sin(a) * r) < 0.34) r -= 0.25;
      const x = lc.x + Math.cos(a) * r;
      const z = lc.y + Math.sin(a) * r;
      this.heronSpot = new THREE.Vector3(x, t.heightAt(x, z), z);
      // A patch of open water round it, so the reeds do not hide it from the bank.
      vegetation.clearAround(x, z, 6);
      // Side-on to the shore, looking along the shallows.
      this.heronFacing = Math.atan2(-Math.sin(a), Math.cos(a)) + 0.4;
    }

    // --- North Cove.
    this.northCove = this.findNorthCove();
    {
      const c = COVES[NORTH_COVE];
      const centre = new V2(Math.cos(c.angle) * c.dist * HALF, Math.sin(c.angle) * c.dist * HALF);
      const inland = this.northCove.clone().sub(centre).normalize();
      const side = new V2(-inland.y, inland.x);
      const at = this.northCove.clone().addScaledVector(inland, 1.6).addScaledVector(side, 2.4);
      this.sign(at, Math.atan2(inland.x, inland.y), 1.2, 0.62, () => [
        { text: STRINGS.signs.northCove.toUpperCase(), size: 0.14 },
        { text: STRINGS.signs.northCoveLine, size: 0.075 },
      ], () => `${STRINGS.signs.northCove} · ${STRINGS.signs.northCoveLine}`, { faded: 0.6, legs: 2, tilt: 0.06 });
    }

    // --- Old Harbour: a faded sign beside the trail's end, read on arrival.
    {
      const c = COVES[1];
      this.harbourWater = new V2(Math.cos(c.angle) * c.dist * HALF, Math.sin(c.angle) * c.dist * HALF);
      const end = trails.destinations.harbour;
      this.harbour = end.clone();
      const back = coast ? along(coast.slice().reverse(), end, 9) : end.clone().multiplyScalar(0.95);
      const toward = back.clone().sub(end).normalize();
      const side = new V2(-toward.y, toward.x);
      const at = end.clone().addScaledVector(side, 2.6).addScaledVector(toward, 1.2);
      this.sign(at, Math.atan2(toward.x, toward.y), 1.25, 0.7, () => [
        { text: STRINGS.signs.harbour.toUpperCase(), size: 0.12 },
        { text: STRINGS.signs.harbourStory, size: 0.075 },
      ], () => `${STRINGS.signs.harbour} · “${STRINGS.signs.harbourStory}”`, { faded: 0.45, legs: 2, tilt: -0.05 });
    }

    // --- Highland Rock Shelter: the cave mouth closest to any trail.
    let bestCave = 0;
    let bestTrail = new V2();
    let bestD = Infinity;
    caves.positions.forEach((p, i) => {
      for (const path of trails.paths) {
        const n = nearestOn(path, new V2(p.x, p.z));
        if (n.d < bestD) { bestD = n.d; bestCave = i; bestTrail = n.p; }
      }
    });
    const cave = caves.positions[bestCave] ?? new THREE.Vector3(0, t.heightAt(0, 0), 0);
    this.shelter = cave.clone();
    if (caves.positions.length > 0) {
      this.overhang(cave, caves.facings[bestCave]);
      if (Number.isFinite(bestD)) {
        // Point at the open front of the shelter, not into the hillside behind it.
        const f = caves.facings[bestCave];
        const front = new V2(cave.x + Math.sin(f) * 5, cave.z + Math.cos(f) * 5);
        const to = front.clone().sub(bestTrail);
        const dist = to.length();
        to.normalize();
        const post = bestTrail.clone().addScaledVector(to, 1.8);
        const metres = Math.max(10, Math.round((dist - 1.8) / 10) * 10);
        this.signpost(post, [{
          dir: front.clone().sub(post).normalize(),
          text: () => `${STRINGS.signs.shelter}  ${metres} m`,
        }], 1.5);
      }
    }
  }

  /** A spot 2.2 m from a junction, off the worn trail, in the widest gap between the ways out. */
  private besideJunction(at: V2, ways: V2[]): V2 {
    const angles = ways.map((w) => Math.atan2(w.y - at.y, w.x - at.x));
    let best = at.clone().add(new V2(2.2, 0));
    let bestGap = -Infinity;
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      const p = new V2(at.x + Math.cos(a) * 2.2, at.y + Math.sin(a) * 2.2);
      if (this.terrain.trailAt(p.x, p.y) > 0.3) continue;
      const gap = Math.min(...angles.map((w) => Math.abs(Math.atan2(Math.sin(a - w), Math.cos(a - w)))));
      if (gap > bestGap) { bestGap = gap; best = p; }
    }
    return best;
  }

  /** The words on a sign, for the prompt when one is looked at. */
  readAt(colliderHandle: number): string | undefined {
    return this.readable.get(colliderHandle)?.();
  }

  /** Would a cast from `p` along `dir` land on this kind of water? (As Fishing.findWater does.) */
  private castsInto(p: V2, dir: V2, kind: 'lake' | 'sea'): boolean {
    const t = this.terrain;
    for (const d of CAST) {
      const x = p.x + dir.x * d;
      const z = p.y + dir.y * d;
      const inLake = Math.hypot(x - t.lakeCenter.x, z - t.lakeCenter.y) < t.lakeRadius - 1;
      if (kind === 'lake' && inLake && t.heightAt(x, z) < t.lakeLevel - 0.2) return true;
      if (kind === 'sea' && !inLake && t.heightAt(x, z) < SEA_LEVEL - 0.4) return true;
    }
    return false;
  }

  /**
   * Round the north cove's rim: the first dry sand walking out from the middle,
   * where a cast back toward the middle reaches the sea and the ground behind
   * climbs gently (no cliff). The back of the cove, facing the island, wins.
   */
  private findNorthCove(): V2 {
    const t = this.terrain;
    const c = COVES[NORTH_COVE];
    const centre = new V2(Math.cos(c.angle) * c.dist * HALF, Math.sin(c.angle) * c.dist * HALF);
    const toIsland = centre.clone().negate().normalize();
    let best: V2 | null = null;
    let bestScore = -Infinity;
    for (let k = 0; k < 72; k++) {
      const a = (k / 72) * Math.PI * 2;
      const u = new V2(Math.cos(a), Math.sin(a));
      let r = 0;
      while (r < c.radius * 1.8 && t.heightAt(centre.x + u.x * r, centre.y + u.y * r) < 0.35) r += 0.5;
      if (r >= c.radius * 1.8) continue;
      const stand = centre.clone().addScaledVector(u, r + 0.8);
      const h = t.heightAt(stand.x, stand.y);
      if (h > 2.5 || t.slopeAt(stand.x, stand.y) > 0.35) continue;
      if (!this.castsInto(stand, u.clone().negate(), 'sea')) continue;
      const h6 = t.heightAt(stand.x + u.x * 6, stand.y + u.y * 6);
      const h12 = t.heightAt(stand.x + u.x * 12, stand.y + u.y * 12);
      if (h6 - h > 2.5 || h6 < h - 0.3 || h12 - h6 > 3) continue;
      const score = u.dot(toIsland);
      if (score > bestScore) { bestScore = score; best = stand; }
    }
    if (best) return best;
    // Fallback: walk in from the middle toward the island to dry ground.
    let d = 0;
    while (d < 80 && t.heightAt(centre.x + toIsland.x * d, centre.y + toIsland.y * d) < 0.35) d += 0.5;
    return centre.clone().addScaledVector(toIsland, d + 0.8);
  }

  /** A flat slab of rock jutting out over a cave mouth: the shelter's roof. */
  private overhang(cave: THREE.Vector3, facing: number): void {
    const rock = new THREE.MeshStandardMaterial({ color: 0x6f6a60, roughness: 1, flatShading: true });
    const slab = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 1), rock);
    const fx = Math.sin(facing);
    const fz = Math.cos(facing);
    slab.scale.set(2.9, 0.55, 2.1);
    slab.position.set(cave.x + fx * 0.7, cave.y + 2.85, cave.z + fz * 0.7);
    slab.rotation.set(0.12, facing, (this.rand() - 0.5) * 0.12);
    slab.castShadow = true;
    slab.receiveShadow = true;
    this.group.add(slab);
    const q = new THREE.Quaternion().setFromEuler(slab.rotation);
    this.physicsWorld.createCollider(
      this.rapier.ColliderDesc.cuboid(2.6, 0.4, 1.8)
        .setTranslation(slab.position.x, slab.position.y, slab.position.z)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
    );
    // Clear scrub from under the roof, so there is room to stand.
    this.vegetation.clearAround(cave.x + fx * 2.6, cave.z + fz * 2.6, 3.6);
  }

  /**
   * A board on legs, its painted face toward `yaw` (forward is +z turned by yaw).
   * `lines` are painted on the face; `read` is the prompt text.
   */
  private sign(
    at: V2, yaw: number, w: number, h: number,
    lines: () => Array<{ text: string; size: number }>, read: () => string,
    o: { faded: number; legs: 1 | 2; tilt?: number },
  ): void {
    this.vegetation.clearAround(at.x, at.y, 1.4);
    const g = new THREE.Group();
    g.position.set(at.x, this.terrain.heightAt(at.x, at.y) - 0.3, at.y);
    g.rotation.set(0, yaw, o.tilt ?? 0, 'YXZ');
    const bottom = 1.05;
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, bottom + h + 0.3, 0.1), this.wood);
      leg.position.set(s * (w / 2 - 0.12), (bottom + h + 0.3) / 2, -0.06);
      leg.castShadow = true;
      g.add(leg);
    }
    const face = this.paint(w, h, lines(), o.faded);
    const board = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.05), [this.wood, this.wood, this.wood, this.wood, face, this.wood]);
    board.position.set(0, 0.3 + bottom + h / 2, 0);
    board.castShadow = true;
    board.receiveShadow = true;
    g.add(board);
    this.group.add(g);
    g.updateMatrixWorld(true);
    this.collide(board, read);
    for (const leg of g.children.slice(0, 2)) this.collide(leg as THREE.Mesh, read);
  }

  /** A single post with arrow boards, each pointing along `dir` and naming its place on both faces. */
  private signpost(at: V2, arrows: Array<{ dir: V2; text: () => string }>, length = 1.15): void {
    this.vegetation.clearAround(at.x, at.y, 1.2);
    const g = new THREE.Group();
    g.position.set(at.x, this.terrain.heightAt(at.x, at.y) - 0.3, at.y);
    const tall = 2.35;
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, tall, 0.14), this.wood);
    post.position.y = tall / 2;
    post.castShadow = true;
    g.add(post);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.09, 4).rotateY(Math.PI / 4), this.wood);
    cap.position.y = tall + 0.045;
    g.add(cap);
    this.group.add(g);
    const read = () => arrows.map((a) => a.text()).join('  ·  ');
    const boards: THREE.Mesh[] = [post];
    arrows.forEach((a, i) => {
      const h = 0.2;
      const arm = new THREE.Group();
      arm.position.y = tall - 0.28 - i * 0.3;
      // Local +x is the arrow's point: turn it onto dir. (+x turned by yaw is (cos, −sin).)
      arm.rotation.y = Math.atan2(-a.dir.y, a.dir.x);
      arm.userData.label = a.text();
      const face = this.paint(length, h, [{ text: a.text(), size: 0.105 }], 0.7, true);
      const board = new THREE.Mesh(new THREE.BoxGeometry(length, h, 0.045), [this.wood, this.wood, this.wood, this.wood, face, face]);
      board.position.x = 0.1 + length / 2;
      const tipShape = new THREE.Shape([new THREE.Vector2(0, -h / 2 - 0.035), new THREE.Vector2(0.16, 0), new THREE.Vector2(0, h / 2 + 0.035)]);
      const tip = new THREE.Mesh(new THREE.ExtrudeGeometry(tipShape, { depth: 0.045, bevelEnabled: false }).translate(0, 0, -0.0225), this.wood);
      tip.position.x = 0.1 + length;
      board.castShadow = tip.castShadow = true;
      arm.add(board, tip);
      g.add(arm);
      boards.push(board);
    });
    g.updateMatrixWorld(true);
    for (const b of boards) this.collide(b, read);
  }

  /** A box collider matching a mesh's box, and its words for the prompt. */
  private collide(mesh: THREE.Mesh, read: () => string): void {
    mesh.geometry.computeBoundingBox();
    const size = mesh.geometry.boundingBox!.getSize(new THREE.Vector3());
    const p = mesh.getWorldPosition(new THREE.Vector3());
    const q = mesh.getWorldQuaternion(new THREE.Quaternion());
    const c = this.physicsWorld.createCollider(
      this.rapier.ColliderDesc.cuboid(size.x / 2, size.y / 2, Math.max(0.04, size.z / 2))
        .setTranslation(p.x, p.y, p.z)
        .setRotation({ x: q.x, y: q.y, z: q.z, w: q.w }),
    );
    this.readable.set(c.handle, read);
  }

  /** Weathered boards with painted words, worn and flaking. */
  private paint(w: number, h: number, lines: Array<{ text: string; size: number }>, faded: number, single = false): THREE.MeshStandardMaterial {
    const cw = Math.round(w * PX);
    const ch = Math.round(h * PX);
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d')!;
    const r = this.rand;
    ctx.fillStyle = '#7d6a52';
    ctx.fillRect(0, 0, cw, ch);
    // Plank seams and grain.
    const planks = single ? 1 : Math.max(2, Math.round(h / 0.2));
    for (let i = 1; i < planks; i++) {
      ctx.fillStyle = '#4a3d2e';
      ctx.fillRect(0, (i * ch) / planks - 1.5, cw, 3);
    }
    for (let i = 0; i < 70; i++) {
      ctx.strokeStyle = r() < 0.5 ? 'rgba(60,45,30,0.18)' : 'rgba(190,170,140,0.12)';
      ctx.lineWidth = 1 + r() * 2;
      const y = r() * ch;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(cw * 0.3, y + (r() - 0.5) * 12, cw * 0.7, y + (r() - 0.5) * 12, cw, y + (r() - 0.5) * 8);
      ctx.stroke();
    }
    // Paint: pale, faded, the words centred and wrapped to fit.
    ctx.fillStyle = `rgba(238,228,204,${faded})`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const pad = 0.07 * PX;
    const rows: Array<{ text: string; px: number }> = [];
    for (const line of lines) {
      let px = line.size * PX;
      ctx.font = `bold ${px}px Georgia, serif`;
      const words = wrap(ctx, line.text, cw - pad * 2);
      if (words.length === 1 && ctx.measureText(words[0]).width > cw - pad * 2) {
        px *= (cw - pad * 2) / ctx.measureText(words[0]).width;
      }
      for (const w of words) rows.push({ text: w, px });
    }
    // Shrink everything a little if the words would run off the board.
    const room = ch - pad * 1.2;
    const fit = Math.min(1, room / rows.reduce((s, row) => s + row.px * 1.2, 0));
    for (const row of rows) row.px *= fit;
    const total = rows.reduce((s, row) => s + row.px * 1.2, 0);
    let y = (ch - total) / 2;
    for (const row of rows) {
      ctx.font = `bold ${row.px}px Georgia, serif`;
      ctx.fillText(row.text, cw / 2, y + row.px * 0.6);
      y += row.px * 1.2;
    }
    // Weather: flakes of bare wood through the paint, and a damp lower edge.
    for (let i = 0; i < 260; i++) {
      ctx.fillStyle = `rgba(125,106,82,${0.4 + r() * 0.5})`;
      ctx.fillRect(r() * cw, r() * ch, 1 + r() * 4, 1 + r() * 2);
    }
    const damp = ctx.createLinearGradient(0, ch * 0.6, 0, ch);
    damp.addColorStop(0, 'rgba(40,32,24,0)');
    damp.addColorStop(1, 'rgba(40,32,24,0.35)');
    ctx.fillStyle = damp;
    ctx.fillRect(0, 0, cw, ch);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 });
  }
}

/** Break text into lines no wider than `max`. */
function wrap(ctx: CanvasRenderingContext2D, text: string, max: number): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > max) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

/** The nearest point of a line of points, and how far it is. */
function nearestOn(path: V2[], p: V2): { p: V2; d: number; i: number } {
  let best = 0;
  let bestD = Infinity;
  path.forEach((q, i) => {
    const d = q.distanceTo(p);
    if (d < bestD) { bestD = d; best = i; }
  });
  return { p: path[best].clone(), d: bestD, i: best };
}

/** The first point of `path` at least `dist` from `from`, going on from the point nearest it. */
function along(path: V2[], from: V2, dist: number): V2 {
  const start = nearestOn(path, from).i;
  for (let i = start; i < path.length; i++) if (path[i].distanceTo(from) >= dist) return path[i].clone();
  return path[path.length - 1].clone();
}
