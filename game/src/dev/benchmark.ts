/**
 * Speed test (F9). Phase 0 of the Least Concern plan.
 *
 * Walks the camera through 5 fixed spots, at normal render resolution and at
 * +25%, and logs frame time, 1% low, draw calls and triangles for each. The
 * result is printed to the console, shown on screen, copied to the clipboard
 * as Markdown, and downloaded as a file ready to paste into docs/PERFORMANCE.md.
 *
 * Spots:
 *   1 Beach         the player's spawn beach, noon
 *   2 Forest        the spot with the most trees around it, noon
 *   3 Peak          the highest point, looking across the island, noon
 *   4 Base          wherever the player stood when F9 was pressed, noon
 *                   (stand at your built base first)
 *   5 Night         same place as the base, at midnight
 * A true raid night needs night 5 of a real save, so spot 5 is the base at
 * night. Load a save that is on a raid night to measure the real thing.
 */
import * as THREE from 'three';
import type { Terrain } from '../world/terrain';
import type { Vegetation } from '../world/vegetation';
import type { PlayerController } from '../player/controller';
import type { GameState } from '../core/GameState';

interface Spot { name: string; pos: THREE.Vector3; yaw: number; pitch: number; time: number }
interface Result {
  spot: string; scale: number; fps: number; ms: number; low1: number; calls: number; tris: number;
}

const SETTLE_S = 3;
const SAMPLE_S = 6;
const NOON = 0.25;
const MIDNIGHT = 0.75;
const SCALES = [1, 1.25];

export class Benchmark {
  running = false;
  private spots: Spot[] = [];
  private results: Result[] = [];
  private plan: Array<{ spot: number; scale: number }> = [];
  private step = 0;
  private t = 0;
  private samples: number[] = [];
  private calls = 0;
  private tris = 0;
  private saved: { pos: THREE.Vector3; yaw: number; pitch: number; time: number } | null = null;
  private overlay: HTMLDivElement;

  constructor(
    private terrain: Terrain,
    private vegetation: Vegetation,
    private player: PlayerController,
    private state: GameState,
    private setScale: (mult: number) => void,
    private backend: () => string,
    /** Puts the player's own graphics back after the test. */
    private restore: () => void = () => {},
    /** The player's graphics setting, for the report. */
    private graphics: () => string = () => 'unknown',
  ) {
    this.overlay = document.createElement('div');
    this.overlay.style.cssText =
      'position:fixed;left:12px;bottom:12px;z-index:9999;font:12px/1.4 monospace;color:#fff;' +
      'background:#000a;padding:8px 10px;white-space:pre;display:none;pointer-events:none';
    document.body.appendChild(this.overlay);
  }

  start(): void {
    if (this.running) return;
    const eye = new THREE.Vector3();
    this.player.getEyePosition(1, eye);
    this.saved = {
      pos: eye.clone().setY(eye.y - 1.6 + 0.1),
      yaw: this.player.yaw, pitch: this.player.pitch, time: this.state.timeOfDay,
    };
    this.spots = this.buildSpots(this.saved.pos, this.saved.yaw);
    this.plan = [];
    for (const scale of SCALES) this.spots.forEach((_, spot) => this.plan.push({ spot, scale }));
    this.results = [];
    this.step = -1;
    this.running = true;
    this.overlay.style.display = 'block';
    this.next();
  }

  /** Call once per rendered frame, after render. */
  onFrame(renderDt: number, calls: number, tris: number): void {
    if (!this.running) return;
    this.t += renderDt;
    if (this.t < SETTLE_S) {
      this.show(`Speed test ${this.step + 1}/${this.plan.length}: settling...`);
      return;
    }
    this.samples.push(renderDt * 1000);
    this.calls = calls;
    this.tris = tris;
    const left = Math.max(0, SETTLE_S + SAMPLE_S - this.t);
    this.show(`Speed test ${this.step + 1}/${this.plan.length}: measuring ${left.toFixed(0)}s`);
    if (this.t >= SETTLE_S + SAMPLE_S) {
      this.record();
      this.next();
    }
  }

  private show(line: string): void {
    const p = this.plan[this.step];
    this.overlay.textContent = `${line}\n${this.spots[p.spot]?.name} at ${p.scale * 100}% resolution`;
  }

  private next(): void {
    this.step++;
    if (this.step >= this.plan.length) return this.finish();
    const p = this.plan[this.step];
    const s = this.spots[p.spot];
    this.player.teleport(s.pos);
    this.player.yaw = s.yaw;
    this.player.pitch = s.pitch;
    this.state.timeOfDay = s.time;
    this.setScale(p.scale);
    this.t = 0;
    this.samples = [];
  }

  private record(): void {
    const p = this.plan[this.step];
    const s = [...this.samples].sort((a, b) => a - b);
    const avg = s.reduce((a, b) => a + b, 0) / s.length;
    const worst = s.slice(Math.floor(s.length * 0.99));
    const low = worst.reduce((a, b) => a + b, 0) / worst.length;
    this.results.push({
      spot: this.spots[p.spot].name, scale: p.scale,
      fps: Math.round(1000 / avg), ms: +avg.toFixed(1), low1: Math.round(1000 / low),
      calls: this.calls, tris: this.tris,
    });
  }

  private finish(): void {
    this.running = false;
    this.setScale(1);
    this.restore();
    if (this.saved) {
      this.player.teleport(this.saved.pos);
      this.player.yaw = this.saved.yaw;
      this.player.pitch = this.saved.pitch;
      this.state.timeOfDay = this.saved.time;
    }
    const md = this.toMarkdown();
    console.log(md);
    navigator.clipboard?.writeText(md).catch(() => {});
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([md], { type: 'text/markdown' }));
    a.download = `speedtest-${new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-')}.md`;
    a.click();
    this.overlay.textContent = 'Speed test done. Results copied and downloaded.';
    setTimeout(() => (this.overlay.style.display = 'none'), 6000);
  }

  private toMarkdown(): string {
    const gl = document.createElement('canvas').getContext('webgl2');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    const gpu = ext ? String(gl!.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : 'unknown';
    const lines = [
      `## Speed test ${new Date().toISOString().slice(0, 16).replace('T', ' ')}`,
      '',
      `- Browser: ${navigator.userAgent}`,
      `- Graphics chip (browser reports): ${gpu}`,
      `- Backend: ${this.backend()}`,
      `- Window: ${window.innerWidth}x${window.innerHeight}, device pixel ratio ${window.devicePixelRatio}`,
      `- Seed: ${this.state.seed}`,
      `- Graphics setting: ${this.graphics()} (the test itself always runs as High)`,
      '',
      '| Spot | Resolution | fps | ms | 1% low fps | Draw calls | Triangles |',
      '|---|---|---|---|---|---|---|',
      ...this.results.map((r) =>
        `| ${r.spot} | ${r.scale * 100}% | ${r.fps} | ${r.ms} | ${r.low1} | ${r.calls} | ${r.tris} |`),
      '',
      'Browsers cap fps at the monitor refresh rate. The 125% rows show the real headroom: if fps holds there, there is room.',
    ];
    return lines.join('\n');
  }

  private buildSpots(base: THREE.Vector3, baseYaw: number): Spot[] {
    const t = this.terrain;
    const beach = t.findBeachSpawn();

    // Forest: the tree with the most other trees within 14 m.
    const trees = [...this.vegetation.objects.values()].filter((o) => o.kind === 'tree' && !o.removed);
    let best = trees[0], bestN = -1;
    for (let i = 0; i < trees.length; i += 3) {
      let n = 0;
      for (const o of trees) if (o.position.distanceToSquared(trees[i].position) < 196) n++;
      if (n > bestN) { bestN = n; best = trees[i]; }
    }
    const forest = best ? best.position.clone().add(new THREE.Vector3(2, 0, 2)) : new THREE.Vector3();
    forest.y = t.heightAt(forest.x, forest.z) + 1.2;

    // Peak: highest ground on a coarse grid.
    let peak = new THREE.Vector3(), ph = -Infinity;
    for (let x = -280; x <= 280; x += 6) for (let z = -280; z <= 280; z += 6) {
      const h = t.heightAt(x, z);
      if (h > ph) { ph = h; peak.set(x, h + 1.2, z); }
    }
    const toCenter = (p: THREE.Vector3) => Math.atan2(p.x, p.z);

    return [
      { name: 'Beach', pos: beach, yaw: toCenter(beach), pitch: 0, time: NOON },
      { name: 'Forest', pos: forest, yaw: 0, pitch: 0, time: NOON },
      { name: 'Peak', pos: peak, yaw: toCenter(peak) + Math.PI, pitch: -0.05, time: NOON },
      { name: 'Base (where you stood)', pos: base.clone().setY(base.y + 1), yaw: baseYaw, pitch: 0, time: NOON },
      { name: 'Night (same place)', pos: base.clone().setY(base.y + 1), yaw: baseYaw, pitch: 0, time: MIDNIGHT },
    ];
  }
}
