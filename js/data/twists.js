// Conditions a run can start under. Each week's galaxy has one, the same for
// everyone, and each can be used in a custom launch once its achievement is
// earned. Plain data: what they do is read through systems/setup.js.
export const TWISTS = [
  { key: 'thin-air', label: 'Thin air', text: 'Oxygen and food tanks hold 8 less.', bonus: 150, unlock: 'origin-found', iconName: 'oxygen' },
  { key: 'radio-silence', label: 'Radio silence', text: 'No distress beacons. Nobody is listening.', bonus: 100, unlock: 'survive-stranding', iconName: 'beacon' },
  { key: 'quiet-sky', label: 'Quiet sky', text: 'Surveys pick up no hint of life.', bonus: 150, unlock: 'deduced', iconName: 'scan' },
  { key: 'rich-ground', label: 'Rich ground', text: 'Half of all sites hide a rich vein, and every deeper pass is a little riskier.', bonus: 0, unlock: 'rich-vein', iconName: 'ore' },
  { key: 'old-charts', label: 'Old charts', text: 'The stars within 24 light-years are on your map already, and the tank is half empty.', bonus: 0, unlock: 'ten-systems-mapped', iconName: 'map' },
];
export const THIN_AIR_LESS = 8;
export const RICH_VEIN_CHANCE = 0.5;
export const RICH_EXTRA_RISK = 0.05;
export const OLD_CHARTS_LY = 24;
export const OLD_CHARTS_FUEL = 14;
