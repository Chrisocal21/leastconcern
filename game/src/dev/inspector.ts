/**
 * Speed inspector (G1 in docs/LEAST_CONCERN_FRANKENSTEIN_LAB.md).
 *
 * Source: three.js r186, examples/jsm/inspector/Inspector.js (MIT, see
 * game/licenses/three-LICENSE.txt). Ships with the three package; nothing extra
 * is installed.
 *
 * Development only: main.ts calls this behind import.meta.env.DEV, so the
 * dynamic import below is dropped from the player build. It only turns on when
 * the page address has ?inspect, so normal dev play is unchanged.
 *
 * What it shows: frame time, CPU and GPU time per render pass, draw calls,
 * memory, and the three.js console. Click its bar at the bottom to open it.
 * The game holds the mouse while playing: press Escape to free it first.
 */
import type { WebGPURenderer } from 'three/webgpu';

export async function maybeAttachInspector(renderer: WebGPURenderer): Promise<void> {
  if (!new URLSearchParams(location.search).has('inspect')) return;
  const { Inspector } = await import('three/addons/inspector/Inspector.js');
  renderer.inspector = new Inspector();
  console.info('[inspector] on (remove ?inspect from the address to turn it off)');
}
