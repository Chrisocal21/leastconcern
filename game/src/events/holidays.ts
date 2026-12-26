/**
 * Real-calendar events. The player's own clock decides, so Halloween comes
 * every year on its own.
 *
 * For testing, add ?holiday=halloween (or dayOfTheDead, or none) to the URL.
 */
export type HolidayId = 'halloween' | 'dayOfTheDead';

/** Events that wake the Hollow Ones at night. Later spooky events join this list. */
export const SPOOKY_HOLIDAYS: readonly HolidayId[] = ['halloween', 'dayOfTheDead'];

export function activeHoliday(now = new Date()): HolidayId | null {
  const forced = new URLSearchParams(window.location.search).get('holiday');
  if (forced === 'none') return null;
  if (forced === 'halloween' || forced === 'dayOfTheDead') return forced;
  const month = now.getMonth(); // 0 = January
  const day = now.getDate();
  if (month === 9 && day === 31) return 'halloween';
  if (month === 10 && (day === 1 || day === 2)) return 'dayOfTheDead';
  return null;
}

export function isSpooky(id: HolidayId | null): id is HolidayId {
  return id !== null && SPOOKY_HOLIDAYS.includes(id);
}
