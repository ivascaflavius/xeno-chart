import { LONG_LOOK_LY, LONG_LOOK_CHARGE } from './constants.js';

// What a special star is good for, once per star and after a scan. Plain data;
// state/gameState.js applies it. `fx` uses the same keys as encounters.
export const STAR_ACTIONS = {
  NS: { label: 'Set clocks by the pulsar', text: 'Its beat is steadier than anything aboard. Every bearing on your chart gets sharper.', cost: { charge: 4 }, fix: true, iconName: 'pulsar' },
  MAG: { label: 'Ride the field lines', text: 'Enough current to fill the cells, and to knock the reactor out for 2 cycles.', fx: { charge: 24 }, jam: ['reactor', 2], iconName: 'magnetar' },
  SNR: { label: 'Sweep the shell', text: 'The star threw out everything it ever made. Most of it is ore.', cost: { oxygen: 2 }, fx: { ore: 20 }, iconName: 'remnant' },
  RG: { label: 'Skim the outer layers', text: 'So swollen that its edge is thin enough to fly through.', cost: { oxygen: 2 }, fx: { fuel: 9 }, iconName: 'star' },
  BG: { label: 'Bask', text: 'Blinding, and generous with it.', cost: { food: 1 }, fx: { charge: 16 }, iconName: 'star' },
  WD: { label: 'Chip the crust', text: 'A diamond the size of Earth, dusted with frozen oxygen.', cost: { charge: 3 }, fx: { oxygen: 7 }, iconName: 'star' },
  ROGUE: { label: 'Mine the night side', text: 'It has been cold for a billion years. The ice is deep.', cost: { oxygen: 2 }, fx: { ice: 14 }, iconName: 'planet' },
};
export const SLINGSHOT_TEXT = 'Black hole: jumps from here use half the fuel.';

// Any living star that has no planets and no action of its own.
export const LONG_LOOK = { label: 'Take the long look', text: `No planets, no glare, no dust. Open the panels to the light and chart every star within ${LONG_LOOK_LY} light-years.`, fx: { charge: LONG_LOOK_CHARGE }, reveal: LONG_LOOK_LY, button: 'Look', iconName: 'scan' };
