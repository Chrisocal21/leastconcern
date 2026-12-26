/** Graphics presets and Auto, run against pretend machines. */
import { describe, expect, test } from 'vitest';
import { AUTO, AUTO_START, autoStep, presetFor, QUALITY, recallAuto, rememberAuto, type AutoState } from '../src/core/quality';

/** Ten minutes of Auto on a machine whose fps depends on the settings. */
function play(fps: (s: AutoState) => number, seconds = 600) {
  let s: AutoState = { ...AUTO_START };
  let changes = 0, shadowFlips = 0;
  for (let t = 0; t < seconds; t += AUTO.window) {
    const next = autoStep(s, fps(s));
    if (next.scale !== s.scale || next.shadows !== s.shadows) changes++;
    if (next.shadows !== s.shadows) shadowFlips++;
    s = next;
  }
  return { s, changes, shadowFlips };
}

describe('presets', () => {
  test('each preset is named back by its own settings', () => {
    for (const [level, q] of Object.entries(QUALITY)) expect(presetFor(q.shadows, q.pixelRatio)).toBe(level);
  });
  test('settings that match no preset are custom', () => {
    expect(presetFor(false, 1)).toBe('custom');
  });
});

describe('Auto on pretend machines', () => {
  test('a fast machine keeps full quality, untouched', () => {
    const r = play(() => 90);
    expect(r.s).toMatchObject({ scale: 1, shadows: true });
    expect(r.changes).toBe(0);
  });

  test('a machine at 40 fps (our laptop) is left alone', () => {
    expect(play(() => 40).changes).toBe(0);
  });

  test('a slow graphics chip gives up pixels, keeps shadows, and settles', () => {
    const r = play((s) => 48 / (s.scale * s.scale) * (s.shadows ? 0.6 : 1));
    expect(r.s.shadows).toBe(true);
    expect(r.s.scale).toBeLessThan(1);
    expect(r.changes).toBeLessThanOrEqual(3);
  });

  test('a slow processor drops shadows, not sharpness', () => {
    const r = play((s) => (s.shadows ? 25 : 45));
    expect(r.s).toMatchObject({ scale: 1, shadows: false });
  });

  test('shadows that cannot be afforded do not blink on and off', () => {
    // 60 fps without shadows, 25 with: every return of shadows fails.
    const r = play((s) => (s.shadows ? 25 : 60));
    expect(r.shadowFlips).toBeLessThanOrEqual(7); // was 48 in ten minutes before the backoff
  });

  test('a very bad reading acts at once, two steps', () => {
    const s = autoStep({ ...AUTO_START }, 12);
    expect(s.scale).toBeLessThan(AUTO.step);
  });

  test('never goes below the lowest resolution', () => {
    expect(play(() => 5).s.scale).toBeGreaterThanOrEqual(AUTO.minScale);
  });

  test('a broken fps reading changes nothing', () => {
    for (const bad of [0, -5, NaN, Infinity * 0]) expect(autoStep({ ...AUTO_START }, bad)).toEqual(AUTO_START);
  });
});

describe('remembering Auto', () => {
  test('what is saved comes back', () => {
    expect(recallAuto(rememberAuto({ ...AUTO_START, scale: 0.72, shadows: false }))).toMatchObject({ scale: 0.72, shadows: false });
  });
  test('junk in storage starts fresh, never crashes', () => {
    for (const junk of [null, '', '{', 'null', '{"scale":"big","shadows":true}', '{"scale":0.7}', '[]']) {
      expect(recallAuto(junk)).toEqual(AUTO_START);
    }
  });
  test('an out-of-range scale is pulled back into range', () => {
    expect(recallAuto('{"scale":9,"shadows":true}').scale).toBe(1);
    expect(recallAuto('{"scale":0.1,"shadows":true}').scale).toBe(AUTO.minScale);
  });
});
