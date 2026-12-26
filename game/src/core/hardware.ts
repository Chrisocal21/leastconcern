/**
 * First-visit hardware guess: which graphics start a new player gets.
 *
 * The browser names the graphics chip. A gaming card (RTX, GTX, Radeon RX)
 * starts sharp with shadows; a chip built into the processor starts a little
 * softer; phones, software drawing and old Intel chips start low. Few cores or
 * little memory move the guess down one step. It is only a starting point:
 * Auto then judges the real frame rate and moves from there.
 *
 * Pure functions, so they can be tested on their own.
 */
import { AUTO_START, type AutoState } from './quality';

export type HardwareTier = 'high' | 'medium' | 'low';

/** The first-visit guess is kept, so the speed test report can show it. */
export const TIER_KEY = 'least-concern:hardware-tier';

export interface HardwareInfo {
  /** What the browser reports for the graphics chip, or '' if it will not say. */
  gpu: string;
  /** navigator.hardwareConcurrency (processor threads), if known. */
  cores?: number;
  /** navigator.deviceMemory in GB (Chrome only, capped at 8), if known. */
  memory?: number;
  /** A phone or tablet. */
  mobile?: boolean;
}

const LOW = /swiftshader|llvmpipe|software|basic render|mali|adreno|powervr|intel.*\bu?hd graphics\b|geforce (gt |mx)?[1-9]\d{2}(?!\d)/i;
const HIGH = /\brtx\b|\bgtx\b|radeon (rx|pro)\b|\barc\(tm\) a\d|\barc a\d|quadro|apple m\d+ (pro|max|ultra)/i;

/** The chip alone, before cores and memory. */
export function chipTier(gpu: string): HardwareTier {
  if (!gpu) return 'medium';
  if (LOW.test(gpu)) return 'low';
  if (HIGH.test(gpu)) return 'high';
  // Built-in chips (Radeon Graphics, Vega, Iris Xe, Apple M1, Safari's plain
  // "Apple GPU") and anything unknown.
  return 'medium';
}

const ORDER: HardwareTier[] = ['low', 'medium', 'high'];

export function hardwareTier(info: HardwareInfo): HardwareTier {
  if (info.mobile) return 'low';
  let i = ORDER.indexOf(chipTier(info.gpu));
  if ((info.cores !== undefined && info.cores > 0 && info.cores <= 4) || (info.memory !== undefined && info.memory > 0 && info.memory <= 4)) {
    i = Math.max(0, i - 1);
  }
  return ORDER[i];
}

/** Where Auto starts for each tier. Auto sharpens up from here when there is room. */
export const TIER_START: Record<HardwareTier, { scale: number; shadows: boolean }> = {
  high: { scale: 1, shadows: true },
  medium: { scale: 0.85, shadows: true },
  low: { scale: 0.7, shadows: false },
};

export function autoStartFor(tier: HardwareTier): AutoState {
  return { ...AUTO_START, ...TIER_START[tier] };
}

/** Reads the chip name the browser reports. '' if it will not say. */
export function readGpuName(): string {
  try {
    const gl = document.createElement('canvas').getContext('webgl2') ?? document.createElement('canvas').getContext('webgl');
    const ext = gl?.getExtension('WEBGL_debug_renderer_info');
    const name = ext ? String(gl!.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : '';
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  } catch {
    return '';
  }
}

export function readHardware(): HardwareInfo {
  const nav = navigator as Navigator & { deviceMemory?: number; userAgentData?: { mobile?: boolean } };
  // iPads say they are Macs, so a touch screen on a "Mac" counts as a tablet.
  const mobile = nav.userAgentData?.mobile === true || /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent)
    || (/Macintosh/.test(nav.userAgent) && nav.maxTouchPoints > 1);
  return { gpu: readGpuName(), cores: nav.hardwareConcurrency, memory: nav.deviceMemory, mobile };
}
