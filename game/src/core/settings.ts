/**
 * Player settings (PLAN Phase 7 item, pulled forward with the game shell):
 * persisted in localStorage separately from game saves — they belong to the
 * device/player, not the playthrough.
 */
import type { LocalePreference } from '../i18n';
import { presetFor, type QualityChoice } from './quality';

export interface Settings {
  /** Mouse look multiplier (0.5–2). */
  sensitivity: number;
  /** Camera field of view in degrees (60–90). */
  fov: number;
  /** Graphics preset. Low, Medium and High set shadows and resolution; Auto adjusts them while you play. */
  quality: QualityChoice;
  shadows: boolean;
  /** Render resolution scale (0.75 = performance, 1 = normal). */
  pixelRatio: number;
  /** Master audio volume (0–1). */
  volume: number;
  /** HUD size multiplier (0.8-1.4). */
  hudScale: number;
  /** HUD opacity (0.4-1). */
  hudOpacity: number;
  /** Turn off HUD transitions and pulses. */
  reducedMotion: boolean;
  /** Show the corner tutorial key (control hints for new players). */
  tutorialHints: boolean;
  /** UI language; 'auto' follows the browser. */
  language: LocalePreference;
}

export const DEFAULT_SETTINGS: Settings = {
  sensitivity: 1,
  fov: 72,
  quality: 'high', // same look as before presets existed
  shadows: true,
  pixelRatio: 1,
  volume: 0.8,
  hudScale: 1,
  hudOpacity: 1,
  reducedMotion: false,
  tutorialHints: true,
  language: 'auto',
};

const KEY = 'island-survival:settings';

export function loadSettings(): Settings {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const saved = JSON.parse(raw) as Partial<Settings>;
    const merged = { ...DEFAULT_SETTINGS, ...saved };
    // Saved before presets existed: name whatever they had chosen.
    if (!saved.quality) merged.quality = presetFor(merged.shadows, merged.pixelRatio);
    return merged;
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

/** False on a player's first visit: nothing has been saved on this browser yet. */
export function hasSavedSettings(): boolean {
  try {
    return localStorage.getItem(KEY) !== null;
  } catch {
    return false;
  }
}

export function saveSettings(settings: Settings): void {
  localStorage.setItem(KEY, JSON.stringify(settings));
}
