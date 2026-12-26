import { STRINGS } from '../i18n';
import { ISLAND_SIZE, SEA_LEVEL, type Terrain } from '../world/terrain';
import type { Trails } from '../world/trails';
import type { Landing } from '../world/landing';
import type { Resort } from '../world/resort';
import type { Landmarks } from '../world/landmarks';
import './resortMap.css';

/** The stops in the order they are numbered, map and directory alike. */
const STOPS = ['landing', 'lobby', 'fork', 'lakeFishing', 'summit', 'shelter', 'harbour', 'northCove'] as const;
type Stop = (typeof STOPS)[number];

/**
 * The ink is printed once from this island's terrain mesh and walking routes;
 * every pin is read from where the place really is in this save's world.
 */
export class ResortMap {
  private sheet = document.createElement('section');
  private chart = document.createElement('canvas');
  private printed = false;
  isOpen = false;

  constructor(
    private terrain: Terrain, private trails: Trails, private landing: Landing, private resort: Resort,
    private landmarks: Landmarks,
  ) {
    this.sheet.className = 'resort-map';
    this.sheet.setAttribute('aria-hidden', 'true');
    document.body.append(this.sheet);
  }

  open() {
    const s = STRINGS.brochure;
    this.sheet.innerHTML = `<div class="resort-chart"><header>${s.publisher}</header><h2>${s.title}</h2>
      <div class="resort-cartography"></div><footer><span>↑ ${s.north}</span><span>┄ ${s.trail}</span></footer></div>
      <aside><header>${s.guide}</header><img class="resort-art" src="/assets/resort-wildlife.png" alt="" draggable="false">
      <h3>${s.stops}</h3><ol>${STOPS.map((id) => {
        const [name, activity] = s.places[id];
        return `<li><strong>${name}</strong><small>${activity}</small></li>`;
      }).join('')}</ol><footer><kbd>M</kbd> ${s.close}</footer></aside>`;
    this.chart.setAttribute('aria-label', s.title);
    this.sheet.querySelector('.resort-cartography')!.append(this.chart);
    if (!this.printed) this.print();
    // Establish the folded pose before starting the opening transition.
    this.sheet.offsetWidth;
    this.isOpen = true;
    this.sheet.setAttribute('aria-hidden', 'false');
    this.sheet.classList.add('raised');
    document.body.classList.add('reading-map');
  }

  close() {
    this.isOpen = false;
    this.sheet.classList.remove('raised');
    this.sheet.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('reading-map');
  }

  private print() {
    const size = 900;
    this.chart.width = this.chart.height = size;
    const ctx = this.chart.getContext('2d')!;
    const positions = this.terrain.mesh.geometry.attributes.position;
    const samples = Math.round(Math.sqrt(positions.count));
    const tile = size / samples;
    const scale = size / ISLAND_SIZE;
    const project = (v: number) => size / 2 + v * scale;
    const bands = ['#d9cda6', '#b7c29c', '#9fae87', '#889c79', '#748a69', '#a59d7a'];
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i), z = positions.getZ(i), h = positions.getY(i);
      const lake = Math.hypot(x - this.terrain.lakeCenter.x, z - this.terrain.lakeCenter.y) < this.terrain.lakeRadius;
      const wet = h < (lake ? this.terrain.lakeLevel : SEA_LEVEL);
      ctx.fillStyle = wet ? '#b4c9c2' : bands[Math.min(bands.length - 1, Math.floor(Math.max(0, h) / 5))];
      ctx.fillRect((i % samples) * tile, Math.floor(i / samples) * tile, tile + 0.6, tile + 0.6);
    }
    for (const path of this.trails.paths) {
      ctx.beginPath();
      path.forEach((p, i) => i ? ctx.lineTo(project(p.x), project(p.y)) : ctx.moveTo(project(p.x), project(p.y)));
      ctx.strokeStyle = '#f7eed7';
      ctx.lineWidth = 7;
      ctx.setLineDash([]);
      ctx.stroke();
      ctx.strokeStyle = '#744831';
      ctx.lineWidth = 3.4;
      ctx.setLineDash([8, 6]);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    const m = this.landmarks;
    const at: Record<Stop, [number, number]> = {
      landing: [this.landing.end.x, this.landing.end.z],
      lobby: [this.resort.lobby.x, this.resort.lobby.z],
      fork: [m.fork.x, m.fork.y],
      lakeFishing: [m.lakeFishing.x, m.lakeFishing.y],
      summit: [this.trails.destinations.summit.x, this.trails.destinations.summit.y],
      shelter: [m.shelter.x, m.shelter.z],
      harbour: [m.harbour.x, m.harbour.y],
      northCove: [m.northCove.x, m.northCove.y],
    };
    const points = STOPS.map((id) => at[id]);
    ctx.font = 'bold 22px Georgia';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    points.forEach(([x, z], i) => {
      ctx.beginPath();
      ctx.arc(project(x), project(z), 14, 0, Math.PI * 2);
      ctx.fillStyle = '#283e35';
      ctx.fill();
      ctx.strokeStyle = '#f7eed7';
      ctx.lineWidth = 2.8;
      ctx.stroke();
      ctx.fillStyle = '#fff7df';
      ctx.fillText(String(i + 1), project(x), project(z) + 1);
    });
    this.printed = true;
  }
}
