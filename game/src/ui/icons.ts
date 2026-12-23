/**
 * Small line icons for the HUD (24x24, drawn with a stroke so they all match).
 * Hand-made for this project. No outside art.
 */
const wrap = (body: string, cls = 'ic') =>
  `<svg class="${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

const BOTTLE = '<path d="M10 3h4v3l2 3v11a1 1 0 0 1-1 1H9a1 1 0 0 1-1-1V9l2-3z"/>';
const DRUM = '<path d="M14 4a5.5 5.5 0 0 1 0 8l-2 2-5-5 2-2a5.5 5.5 0 0 1 5-3z"/><path d="M8 13l-4 4M6 17l2 2"/>';

const BODIES: Record<string, string> = {
  // vitals and status
  health: '<path d="M12 5v14M5 12h14"/>',
  food: '<path d="M12 8c-2-2-6-1-6 4 0 4 3 8 6 8s6-4 6-8c0-5-4-6-6-4z"/><path d="M12 8c0-2 1-3 2-4"/>',
  water: '<path d="M12 3c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z"/>',
  energy: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>',
  warn: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17v.5"/>',
  moon: '<path d="M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M5 5l2 2M17 17l2 2M5 19l2-2M17 7l2-2"/>',
  fire: '<path d="M12 3c3 4 5 6 5 9a5 5 0 0 1-10 0c0-2 1-3 2-5 1 1 1 2 2 2 0-2 0-4 1-6z"/>',
  shield: '<path d="M12 3l7 3v6c0 5-3 8-7 9-4-1-7-4-7-9V6z"/>',
  // items
  log: '<rect x="3" y="8" width="16" height="9" rx="2"/><ellipse cx="19" cy="12.5" rx="2" ry="4.5"/>',
  stick: '<path d="M5 19L19 5M9 9L7 6M14 14l3 1"/>',
  stone: '<path d="M5 16l2-7 5-3 6 3 1 6-5 3H9z"/>',
  berries: '<circle cx="8" cy="15" r="3.2"/><circle cx="15" cy="15" r="3.2"/><circle cx="11.5" cy="9.5" r="3.2"/><path d="M11.5 6.3c0-2 1-3 3-3"/>',
  fiber: '<path d="M5 4c4 4-4 6 0 10s-2 5 0 6M12 4c4 4-4 6 0 10s-2 5 0 6M19 4c-3 4 3 6 0 10"/>',
  rope: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.5"/><path d="M12 4c3 0 5-1 7 1"/>',
  axe_stone: '<path d="M6 20L17 7"/><path d="M13 5l5-1 2 5-4 1z"/>',
  campfire_kit: '<path d="M12 3c3 4 5 6 5 9a5 5 0 0 1-10 0c0-2 1-3 2-5 1 1 1 2 2 2 0-2 0-4 1-6z"/><path d="M4 21l16-3M4 18l16 3"/>',
  container_empty: BOTTLE,
  container_water: BOTTLE + '<path d="M8 14c2-1 3 1 4 0s2-1 4 0"/>',
  container_boiled: BOTTLE + '<path d="M8 14c2-1 3 1 4 0s2-1 4 0"/><circle cx="11" cy="17" r=".8"/><circle cx="14" cy="18" r=".8"/>',
  meat_raw: DRUM,
  meat_cooked: DRUM + '<path d="M13 7l2 2"/>',
  hide: '<path d="M4 7l4-3 4 2 4-2 4 3-2 4 1 5-4 3H9l-4-3 1-5z"/>',
  club_wood: '<path d="M4 20l8-8"/><path d="M12 12l3-8 5 5-8 3z"/>',
  bow_wood: '<path d="M7 4c9 3 9 13 0 16"/><path d="M7 4v16"/><path d="M7 12h13M17 9l3 3-3 3"/>',
  arrow: '<path d="M4 20L19 5M19 5h-5M19 5v5M4 20l-1-4M4 20l4 1"/>',
  bandage: '<rect x="2" y="9" width="20" height="6" rx="3" transform="rotate(-35 12 12)"/><path d="M10 10l4 4"/>',
  hide_vest: '<path d="M8 3l4 3 4-3 4 4-2 3v11H6V10L4 7z"/>',
  hide_helmet: '<path d="M4 15a8 8 0 0 1 16 0v3H4z"/><path d="M4 18h16"/>',
  pickaxe_stone: '<path d="M5 20L16 9"/><path d="M7 6c5-3 11-1 13 5-3-3-8-4-13-5z"/>',
  spear_wood: '<path d="M4 20L17 7"/><path d="M17 7l1-5 4 4z" transform="rotate(0)"/>',
  clay: '<path d="M4 16c0-4 3-8 8-8s8 4 8 8-4 4-8 4-8 0-8-4z"/>',
  resin: '<path d="M12 4c3 4 6 7 6 11a6 6 0 0 1-12 0c0-4 3-7 6-11z"/>',
  bone: '<path d="M7 17l10-10M5 15a2 2 0 1 0 2 2M17 7a2 2 0 1 0 2-2"/>',
  clay_pot_raw: '<path d="M8 5h8M7 8c-2 3-2 8 1 11h8c3-3 3-8 1-11z"/>',
  clay_pot: '<path d="M8 5h8M7 8c-2 3-2 8 1 11h8c3-3 3-8 1-11z"/><path d="M8 12h8"/>',
  stew: '<path d="M4 11h16c0 5-3 8-8 8s-8-3-8-8z"/><path d="M9 8c0-1 1-1 1-3M14 8c0-1 1-1 1-3"/>',
  fish_hook: '<path d="M12 3v12a4 4 0 0 1-8 0M12 3l-2 2"/>',
  sharp_stone: '<path d="M4 15l6-10 4 3 6 8-6 3z"/><path d="M10 5l3 9"/>',
  bone_needle: '<path d="M5 20L19 4"/><ellipse cx="17" cy="6" rx="1" ry="2" transform="rotate(45 17 6)"/>',
  knife_stone: '<path d="M5 19l11-14 3 3-14 11z"/>',
  torch: '<path d="M12 3c2 2 3 3 3 5a3 3 0 0 1-6 0c0-1 1-2 1-3z"/><path d="M10 12h4l-1 9h-2z"/>',
  book: '<path d="M5 4h10a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z"/><path d="M5 17a3 3 0 0 1 3-3h10"/>',
  // structures
  foundation: '<path d="M3 17h18v3H3z"/><path d="M6 17v-3h12v3"/>',
  wall: '<rect x="4" y="5" width="16" height="14"/><path d="M4 12h16M12 5v7M8 12v7M16 12v7"/>',
  wall_door: '<rect x="4" y="4" width="16" height="16"/><rect x="9" y="9" width="6" height="11"/><path d="M13.5 15h.5"/>',
  wall_window: '<rect x="4" y="4" width="16" height="16"/><rect x="8" y="8" width="8" height="7"/><path d="M12 8v7M8 11.5h8"/>',
  roof: '<path d="M3 14l9-8 9 8"/><path d="M6 12v7h12v-7"/>',
  floor: '<path d="M3 10l9-4 9 4-9 4z"/><path d="M3 14l9 4 9-4"/>',
  stairs: '<path d="M4 20h5v-4h5v-4h6V8"/><path d="M4 20V4"/>',
  chest: '<rect x="4" y="9" width="16" height="10" rx="1"/><path d="M4 9a8 5 0 0 1 16 0M12 12v3"/>',
  bed: '<path d="M3 19V8M21 19v-6H3M3 13h18"/><rect x="5" y="9" width="6" height="4" rx="1"/>',
  shield_wood: '<path d="M12 3l7 3v6c0 5-3 8-7 9-4-1-7-4-7-9V6z"/>',
};

/** Icon markup for a name above (an item id or a vitals/status name). */
export function icon(name: string, cls = 'ic'): string {
  return wrap(BODIES[name] ?? '<circle cx="12" cy="12" r="6"/>', cls);
}
