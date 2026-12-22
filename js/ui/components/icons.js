// Small monochrome icon set (24x24 viewBox, currentColor) for the HUD and
// action buttons — mainly to cut down on button-label clutter on narrow
// mobile viewports. Cheap inline SVG, consistent with the rest of the
// project's generated-art approach (no icon font/external assets).

const PATHS = {
  plus: '<path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  pin: '<path d="M6 22V3M6 4h12l-3.5 4.5L18 13H6" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/>',
  close: '<path d="M6 6l12 12M18 6 6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  daily: '<rect x="4" y="5" width="16" height="15" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 10h16M8 3v4M16 3v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  sliders: '<path d="M4 7h9M19 7h1M4 17h1M11 17h9" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="16" cy="7" r="2.6" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8" cy="17" r="2.6" fill="none" stroke="currentColor" stroke-width="2"/>',
  minus: '<path d="M5 12h14" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  fuel: '<path d="M12.6 1.5c.9 4.2-1.2 5.6-3 7.9C7.7 11.8 5.5 13.6 5.5 16.2 5.5 19.9 8.4 22.5 12 22.5s6.5-2.6 6.5-6.3c0-3.1-1.6-5.2-2.9-6.9-.3 1.5-.9 2.5-2 3.1.9-3.9.6-8-1-10.9z" fill="currentColor"/>',
  charge: '<path d="M14 1.5 4 13.6h6.2L9 22.5 20 9.8h-6.6z" fill="currentColor"/>',
  oxygen: '<circle cx="9" cy="14" r="6.7" fill="none" stroke="currentColor" stroke-width="2.6"/><circle cx="18.5" cy="6" r="3.2" fill="none" stroke="currentColor" stroke-width="2.4"/><circle cx="19.2" cy="17.2" r="1.9" fill="currentColor"/>',
  food: '<path d="M21.5 2.5C9.5 2 3 8 3.2 15.2c0 1.3.3 2.6.8 3.7L2.3 21.1l1.6 1.3 2-2.3C14.5 22.8 21.8 16 21.5 2.5zM7 17.1C9 12.9 12 10 15.8 8 12.9 10.9 10.3 13.7 8.2 17.7z" fill="currentColor" fill-rule="evenodd"/>',
  scan: '<circle cx="12" cy="12" r="2.5" fill="currentColor"/><circle cx="12" cy="12" r="6" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="12" cy="12" r="10" fill="none" stroke="currentColor" stroke-width="1.5" opacity="0.5"/>',
  closeScan: '<circle cx="10" cy="10" r="6" fill="none" stroke="currentColor" stroke-width="2"/><path d="M15 15 21 21" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  currentSystem: '<circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4" stroke="currentColor" stroke-width="2"/>',
  ship: '<path d="M12 2 20 20 12 16 4 20Z" fill="currentColor"/>',
  codex: '<path d="M4 5a2 2 0 0 1 2-2h5v18H6a2 2 0 0 1-2-2z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M20 5a2 2 0 0 0-2-2h-5v18h5a2 2 0 0 0 2-2z" fill="none" stroke="currentColor" stroke-width="2"/>',
  pause: '<rect x="6" y="4" width="4" height="16" rx="1" fill="currentColor"/><rect x="14" y="4" width="4" height="16" rx="1" fill="currentColor"/>',
  back: '<path d="M15 4 7 12l8 8" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>',
  harvest: '<path d="M12 3v12M7 10l5 5 5-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 19h16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  distress: '<path d="M12 3 2 20h20z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 9v5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><circle cx="12" cy="17" r="1" fill="currentColor"/>',
  // Distress beacon: a dot broadcasting arcs fanning outward — distinct from
  // `scan`'s concentric full-circle bullseye, since both now appear on the
  // same screens (header vs. health strip/action bar).
  beacon: '<circle cx="12" cy="16" r="2.2" fill="currentColor"/><path d="M8.8 12.2a4.5 4.5 0 0 1 6.4 0" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><path d="M6.2 9.6a8.2 8.2 0 0 1 11.6 0" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" opacity="0.65"/><path d="M3.6 7a11.8 11.8 0 0 1 16.8 0" stroke="currentColor" stroke-width="1.6" fill="none" stroke-linecap="round" opacity="0.4"/>',
  rocket: '<path d="M12 1.5c3.3 2.6 4.7 6.1 4.7 10.1V17H7.3v-5.4c0-4 1.4-7.5 4.7-10.1zM12 7.3a2 2 0 1 0 0 4 2 2 0 0 0 0-4z" fill="currentColor" fill-rule="evenodd"/><path d="M6 11.8 3.2 15.5V20L6 18zM18 11.8l2.8 3.7V20L18 18zM9.3 18.3h5.4L12 22.7z" fill="currentColor"/>',
  resume: '<path d="M4 12a8 8 0 1 1 2.5 5.8" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M4 12v5h5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  help: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M9.5 9.3a2.7 2.7 0 1 1 3.7 2.5c-.7.4-.9.9-.9 1.6" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round"/><circle cx="12" cy="16.3" r="1.1" fill="currentColor"/>',
  settings: '<circle cx="12" cy="12" r="5.4" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="1.8" fill="currentColor"/>'
    + [0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<rect x="10.8" y="1.6" width="2.4" height="3.6" rx="0.6" fill="currentColor" transform="rotate(${a} 12 12)"/>`).join(''),
  menu: '<path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/>',
  star: '<circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" stroke="currentColor" stroke-width="2"/>',
  credits: '<rect x="5" y="3" width="14" height="18" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 8h8M8 12h8M8 16h5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
  exportIcon: '<path d="M12 15V4M8 8l4-4 4 4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  importIcon: '<path d="M12 4v11M8 11l4 4 4-4" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M5 14v5a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  trash: '<path d="M5 7h14M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2m-8 0v13a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1V7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M10 11v6M14 11v6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>',
  home: '<path d="M4 11 12 4l8 7" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><path d="M6 10v9a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-9" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  wormhole: '<ellipse cx="12" cy="12" rx="9" ry="5" fill="none" stroke="currentColor" stroke-width="2"/><ellipse cx="12" cy="12" rx="4.5" ry="2.5" fill="currentColor" opacity="0.7"/>',
  sample: '<path d="M9 2v6.5L4.5 18a2 2 0 0 0 1.8 3h11.4a2 2 0 0 0 1.8-3L15 8.5V2" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M7 2h10" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M6.5 14h11" stroke="currentColor" stroke-width="1.5"/>',
  check: '<path d="M4 12.5 9.5 18 20 6" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>',
  // Mineral/buffer icons (ship cargo bar + planet resource bar).
  ore: '<path d="M7 3h10l5 6.5L12 22 2 9.5z" fill="currentColor"/><path d="M2.5 9.6h19M8.6 9.6 12 21M15.4 9.6 12 21M8.6 9.6 12 3.2l3.4 6.4" stroke="#0a1026" stroke-opacity=".55" stroke-width="1.3" fill="none"/>',
  ice: '<path d="M12 2v20M3.3 7l17.4 10M20.7 7 3.3 17M9 3.8l3 2.8 3-2.8M9 20.2l3-2.8 3 2.8M3.4 11.2l3.9-1.3-.8-4M20.6 12.8l-3.9 1.3.8 4M20.6 11.2l-3.9-1.3.8-4M3.4 12.8l3.9 1.3-.8 4" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
  water: '<path d="M12 1.5c4.6 5.5 7.5 9.5 7.5 13.3a7.5 7.5 0 0 1-15 0C4.5 11 7.4 7 12 1.5z" fill="currentColor"/>',
  hydrogen: '<circle cx="12" cy="12" r="3.7" fill="currentColor"/><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="18.4" cy="5.6" r="3" fill="currentColor"/>',
  // Cargo container (ship hold) and ringed-planet glyph (mirrors favicon.svg's brand mark) — used as
  // source/destination markers so the resource-flow arrow between them reads at a glance.
  cargo: '<path d="M3 8 12 3l9 5v9l-9 5-9-5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M3 8l9 5 9-5M12 13v9" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
  planet: '<circle cx="12" cy="13" r="6" fill="currentColor"/><ellipse cx="12" cy="13" rx="10" ry="3" fill="none" stroke="currentColor" stroke-width="1.8" transform="rotate(-20 12 13)"/>',
  dna: '<path d="M6.5 2c0 6.5 11 7 11 13.5V22M17.5 2c0 6.5-11 7-11 13.5V22" stroke="currentColor" stroke-width="2.1" fill="none" stroke-linecap="round"/><path d="M8 4.8h8M8 19.2h8M8.2 15.7h7.6" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/>',
  arrowUp: '<path d="M12 20V5M5.5 11.5 12 5l6.5 6.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  edit: '<path d="M4 20 5 15 16 4 20 8 9 19Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M13.5 6.5 17.5 10.5" stroke="currentColor" stroke-width="2"/>',
  lineage: '<circle cx="12" cy="4.5" r="2.5" fill="currentColor"/><circle cx="5" cy="19" r="2.5" fill="currentColor"/><circle cx="19" cy="19" r="2.5" fill="currentColor"/><path d="M12 7v4M12 11 5 16.5M12 11l7 5.5" stroke="currentColor" stroke-width="1.8" fill="none"/>',
  trophy: '<path d="M7 3h10v6a5 5 0 0 1-10 0Z" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7 5H4v2a3 3 0 0 0 3 3M17 5h3v2a3 3 0 0 1-3 3" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M12 14v3M8 21h8M9 21v-2.5a3 3 0 0 1 3-3 3 3 0 0 1 3 3V21" fill="none" stroke="currentColor" stroke-width="1.8"/>',
  cycle: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 7v5l3.5 3.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  save: '<path d="M5 3h11l3 3v15H5Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M8 3v6h7V3M7 14h10v7H7Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/>',
  difficulty: '<path d="M12 3 19 6v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/>',
  palette: '<path d="M12 3a9 8 0 1 0 0 16c1.4 0 2-1 2-2s-.6-1.6-.6-2.4c0-1.1.9-1.6 2-1.6H17a4 4 0 0 0 4-4c0-3.3-4-6-9-6Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><circle cx="7.5" cy="11" r="1.4" fill="currentColor"/><circle cx="9.5" cy="7.2" r="1.4" fill="currentColor"/><circle cx="14.5" cy="7.2" r="1.4" fill="currentColor"/>',
  shipClass: '<path d="M12 2 21 6v6c0 5-4 8.5-9 10-5-1.5-9-5-9-10V6Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M9 12.3l2 2 4-4.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>',
  seed: '<path d="M12 21c-4-2-6-5-6-9a6 6 0 0 1 12 0c0 4-2 7-6 9Z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M12 21V9" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/>',
  journal: '<rect x="4" y="3" width="16" height="18" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 8h8M8 12h8M8 16h5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M8 3v18" stroke="currentColor" stroke-width="1.6"/>',
  info: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><rect x="11" y="10.5" width="2" height="7" rx="1" fill="currentColor"/><circle cx="12" cy="7" r="1.3" fill="currentColor"/>',
  copy: '<rect x="9" y="9" width="11" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M6 15V6a2 2 0 0 1 2-2h9" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>',
  galaxy: '<ellipse cx="12" cy="12" rx="3.6" ry="2" fill="currentColor"/><path d="M12 4.5c-4.5 0-8.2 2.4-9.4 5.8M12 19.5c4.5 0 8.2-2.4 9.4-5.8M4.8 7.5c-1.2 2.2-1.2 5.3 0 7.5M19.2 7.5c1.2 2.2 1.2 5.3 0 7.5" stroke="currentColor" stroke-width="1.5" fill="none" stroke-linecap="round"/>',
  // Achievement icons (data/constants.js ACHIEVEMENTS.iconName).
  pulsar: '<circle cx="12" cy="12" r="2.5" fill="currentColor"/><path d="M12 12 2 8M12 12 22 16" stroke="currentColor" stroke-width="2" stroke-linecap="round"/><path d="M12 12 2 16M12 12 22 8" stroke="currentColor" stroke-width="1" stroke-linecap="round" opacity="0.5"/>',
  atom: '<circle cx="12" cy="12" r="2" fill="currentColor"/><ellipse cx="12" cy="12" rx="9" ry="3.5" fill="none" stroke="currentColor" stroke-width="1.5"/><ellipse cx="12" cy="12" rx="9" ry="3.5" fill="none" stroke="currentColor" stroke-width="1.5" transform="rotate(60 12 12)"/><ellipse cx="12" cy="12" rx="9" ry="3.5" fill="none" stroke="currentColor" stroke-width="1.5" transform="rotate(120 12 12)"/>',
  map: '<path d="M9 4 4 6v14l5-2 6 2 5-2V4l-5 2-6-2Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/><path d="M9 4v14M15 6v14" stroke="currentColor" stroke-width="1.5"/>',
  lifebuoy: '<circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M12 3v5M12 16v5M3 12h5M16 12h5" stroke="currentColor" stroke-width="2"/>',
  brain: '<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-1 5.8A3.5 3.5 0 0 0 8 18a3 3 0 0 0 3-3V6a2 2 0 0 0-2-2Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M15 4a3 3 0 0 1 3 3 3 3 0 0 1 1 5.8A3.5 3.5 0 0 1 16 18a3 3 0 0 1-3-3V6a2 2 0 0 1 2-2Z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>',
  blackhole: '<circle cx="12" cy="12" r="4" fill="currentColor"/><ellipse cx="12" cy="12" rx="10" ry="4" fill="none" stroke="currentColor" stroke-width="1.6"/><ellipse cx="12" cy="12" rx="10" ry="4" fill="none" stroke="currentColor" stroke-width="1" opacity="0.5" transform="rotate(35 12 12)"/>',
  magnetar: '<circle cx="12" cy="12" r="3" fill="currentColor"/><path d="M12 12C8 8 8 4 12 2M12 12C16 8 16 4 12 2M12 12C8 16 8 20 12 22M12 12C16 16 16 20 12 22" fill="none" stroke="currentColor" stroke-width="1.3"/>',
  binaryBadge: '<circle cx="9" cy="12" r="7" fill="currentColor" opacity="0.85"/><circle cx="15" cy="12" r="7" fill="currentColor" opacity="0.45"/>',
  moons: '<circle cx="12" cy="13" r="5" fill="currentColor"/><circle cx="4" cy="7" r="1.6" fill="currentColor"/><circle cx="20" cy="8" r="1.3" fill="currentColor"/><circle cx="19" cy="18" r="1.4" fill="currentColor"/>',
  remnant: '<circle cx="12" cy="12" r="4" fill="currentColor" opacity="0.65"/><circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="1.3" stroke-dasharray="2 3" opacity="0.7"/><circle cx="12" cy="12" r="11" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="1 4" opacity="0.4"/>',
};

/**
 * A resource, always as the same badge: its glyph in its own colour on a dark
 * disc with a thin ring. The disc is what lets the colour stay the same on a
 * gold button as on a dark panel. `size` is the whole badge.
 */
export const badge = (name, size = 20) => `<span class="res-badge res-${name}" style="--s:${size}px">${icon(name, Math.round(size * 0.66))}</span>`;

export function icon(name, size = 18) {
  const path = PATHS[name];
  if (!path) return '';
  return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">${path}</svg>`;
}
