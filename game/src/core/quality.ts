/**
 * Graphics quality: Low, Medium and High presets, and Auto, which eases the
 * picture down when the frame rate drops and sharpens it again when there is room.
 *
 * Adapted from The Wilds `js/quality.js` (MIT, see game/licenses/the-wilds-LICENSE.txt):
 * judge the average fps over a short window, give up resolution first because it
 * is the cheapest loss to look at, and if fewer pixels bought nothing, the trouble
 * was never pixels, so give up shadows instead. Rewritten for our two existing
 * settings (shadows and resolution), so the presets simply set those.
 *
 * Pure functions with no game state, so they can be tested on their own.
 */

export type QualityLevel = 'low' | 'medium' | 'high';
export type QualityChoice = 'auto' | QualityLevel | 'custom';

/** What each preset sets: our existing Shadows and Resolution settings. */
export const QUALITY: Record<QualityLevel, { shadows: boolean; pixelRatio: number }> = {
  low: { shadows: false, pixelRatio: 0.75 },
  medium: { shadows: true, pixelRatio: 0.75 },
  high: { shadows: true, pixelRatio: 1 }, // the look the game had before presets
};

export const QUALITY_LEVELS: QualityLevel[] = ['low', 'medium', 'high'];

/** The preset these two settings match, or 'custom'. */
export function presetFor(shadows: boolean, pixelRatio: number): QualityLevel | 'custom' {
  for (const level of QUALITY_LEVELS) {
    const q = QUALITY[level];
    if (q.shadows === shadows && q.pixelRatio === pixelRatio) return level;
  }
  return 'custom';
}

export const AUTO = {
  /** Seconds of frames per judgement. */
  window: 2,
  /** Below this fps, ease off. Ours: the island runs about 40 fps on the test laptop, so only real trouble counts. */
  slow: 30,
  /** Below this the game is hard to play: act at once, and twice. */
  dire: 20,
  /** At or above this, there is room to sharpen up. */
  fast: 50,
  /** Slow windows in a row before easing off. */
  patience: 2,
  /** Fast windows in a row before sharpening. */
  confidence: 4,
  /** Each time shadows come back, the next return waits this many times longer, so they never blink on and off. */
  shadowBackoff: 4,
  /** Fewer pixels must buy this much more fps, or pixels are not the trouble. */
  gain: 1.08,
  minScale: 0.6,
  step: 0.85,
} as const;

/** Where Auto stands. scale multiplies the resolution (0.6 to 1). */
export interface AutoState {
  scale: number;
  shadows: boolean;
  slow: number;
  fast: number;
  /** The last thing given up, and the fps when it was. */
  eased?: 'pixels' | 'shadows';
  easedAt?: number;
  /** Learnt that fewer pixels do not help on this machine. */
  noPixels?: boolean;
  /** Times Auto has turned shadows back on this session. */
  shadowTries?: number;
}

export const AUTO_START: AutoState = { scale: 1, shadows: true, slow: 0, fast: 0 };

const round2 = (v: number) => Math.round(v * 100) / 100;

/** One judgement: fps is the average over the last window. Returns the next state. */
export function autoStep(state: AutoState, fps: number): AutoState {
  const next: AutoState = { ...state };
  if (!(fps > 0)) return next;
  if (fps < AUTO.slow) {
    next.fast = 0;
    const dire = fps < AUTO.dire;
    if (!dire && ++next.slow < AUTO.patience) return next;
    next.slow = 0;
    // Fewer pixels were tried last and bought nothing: a slow processor, not a
    // slow graphics chip. Stop blurring the picture and drop shadows instead.
    const pixelsSpent = !!next.noPixels || (next.eased === 'pixels' && fps < (next.easedAt ?? 0) * AUTO.gain);
    if (pixelsSpent) next.noPixels = true;
    for (let steps = dire ? 2 : 1; steps > 0; steps--) {
      const canShrink = next.scale > AUTO.minScale + 1e-6;
      const canDrop = next.shadows;
      if (canShrink && !(pixelsSpent && canDrop)) {
        next.scale = Math.max(AUTO.minScale, round2(next.scale * AUTO.step));
        next.eased = 'pixels';
      } else if (canDrop) {
        next.shadows = false;
        // Dropped for want of pixels: give one step of them back.
        if (pixelsSpent) next.scale = Math.min(1, round2(next.scale / AUTO.step));
        next.eased = 'shadows';
      }
    }
    next.easedAt = fps;
  } else if (fps >= AUTO.fast) {
    next.slow = 0;
    const bringShadows = next.scale >= 1 - 1e-6 && !next.shadows;
    const needed = AUTO.confidence * (bringShadows ? AUTO.shadowBackoff ** (next.shadowTries ?? 0) : 1);
    if (++next.fast < needed) return next;
    next.fast = 0;
    if (next.scale < 1 - 1e-6) next.scale = Math.min(1, round2(next.scale / AUTO.step));
    else if (!next.shadows) {
      next.shadows = true;
      next.shadowTries = (next.shadowTries ?? 0) + 1;
      next.scale = AUTO.minScale + 0.15; // come up gently: shadows cost more
    }
  } else {
    next.slow = 0;
    next.fast = 0;
  }
  // What was tried last only matters while things are still slow.
  if (fps >= AUTO.slow) {
    delete next.eased;
    delete next.easedAt;
    delete next.noPixels;
  }
  return next;
}

/** Auto's last settled place is kept, so a slow machine starts there next time. */
export const AUTO_KEY = 'least-concern:auto-quality';

export function rememberAuto(s: AutoState): string {
  return JSON.stringify({ scale: s.scale, shadows: s.shadows });
}

/** Reads what rememberAuto wrote, trusting none of it. */
export function recallAuto(raw: string | null): AutoState {
  try {
    const saved = raw ? (JSON.parse(raw) as Partial<AutoState>) : null;
    if (!saved || typeof saved.scale !== 'number' || !Number.isFinite(saved.scale) || typeof saved.shadows !== 'boolean') {
      return { ...AUTO_START };
    }
    return { ...AUTO_START, scale: Math.max(AUTO.minScale, Math.min(1, round2(saved.scale))), shadows: saved.shadows };
  } catch {
    return { ...AUTO_START };
  }
}
