// Codex texts. `text` is real astronomy or biology in two or three sentences,
// `hint` is shown while an entry is still missing. `one` is roughly how many
// systems hold one, counted over 19,000 generated systems.
export const STAR_LORE = {
  O: { one: 46, text: 'The hottest ordinary stars, blue and brilliant. They burn through their fuel in a few million years, which is hardly time for life to begin.', hint: 'Look for the brightest blue points on your chart. They are rare.' },
  B: { one: 24, text: 'Blue-white and heavy, thousands of times brighter than the Sun. Rigel is one. They live fast and end as neutron stars or white dwarfs.', hint: 'Pale blue, a little dimmer than the O-types.' },
  A: { one: 12, text: 'White stars such as Sirius and Vega. They spin fast enough to bulge at the waist.', hint: 'Plain white points. Most surveys turn one up.' },
  F: { one: 8, text: 'A shade hotter than the Sun, with a wide temperate zone. Procyon is one of our neighbours.', hint: 'Cream-coloured and common.' },
  G: { one: 6, text: 'Stars like the Sun: steady for about ten billion years, which is long enough for something to look up and wonder.', hint: 'Yellow and common. You came from one.' },
  K: { one: 6, text: 'Orange, calm and long-lived. Many astronomers think they are better homes for life than the Sun.', hint: 'Orange and common.' },
  M: { one: 5, text: 'Small, cool and by far the most common stars there are. They can burn for trillions of years, though their flares can strip a close planet bare.', hint: 'The dim red ones. They are everywhere.' },
  RG: { one: 40, text: 'A star like the Sun near the end of its life, swollen to a hundred times its width. The Sun will do this in about five billion years.', hint: 'Big and red on the chart. You can skim fuel from one.' },
  BG: { one: 59, text: 'A massive star that has left middle age, hot and enormous at once. It will not last long.', hint: 'Large and blue. One of them will fill your cells.' },
  BIN: { one: 31, text: 'Two stars bound together, circling a point between them. When they are close enough, one can pull gas off the other.', hint: 'Two points of light almost touching.' },
  WD: { one: 25, text: 'The bare core of a dead star, as heavy as the Sun and as small as Earth. A teaspoon of it would weigh tonnes.', hint: 'A tiny white point. Nothing is left to feed on, but the crust is worth a visit.' },
  NS: { one: 47, text: 'A city-sized ball of neutrons, sweeping beams of radio across space as it spins. Some keep time as well as an atomic clock.', hint: 'Watch for a ring that pulses. Its beat can sharpen your bearings.' },
  BH: { one: 99, text: 'A mass so dense that light cannot leave. What you see is the gas around it, heated until it glows, and starlight bent into a ring.', hint: 'An orange glow with a dark heart, most often near the core. Leaving one is cheap.' },
  MAG: { one: 94, text: 'A neutron star with the strongest magnetic field known. From halfway to the Moon it would wipe every bank card on Earth.', hint: 'Pink, with a pulsing ring. Hold on to your reactor.' },
  SNR: { one: 107, text: 'The wreck of a star that exploded. Most of the iron in your blood was made in one of these.', hint: 'A violet cloud, and the rarest star on the chart. Bring an empty hold.' },
  ROGUE: { one: 51, text: 'A planet with no star, thrown out of the system that made it. There may be more of these than there are stars.', hint: 'Barely visible, grey, alone. Surveys do find them.' },
};

export const PLANET_LORE = {
  rocky: { one: 2, text: 'Bare rock with little or no air, like Mercury or Mars. Ore lies close to the surface.', hint: 'Close to the star, or in the temperate zone.' },
  molten: { one: 9, text: 'So near its star that the ground runs. Some real ones are thought to rain rock.', hint: 'The innermost worlds of a crowded system.' },
  ice: { one: 4, text: 'Frozen solid on top, often with an ocean underneath, like Europa and Enceladus.', hint: 'Out beyond the temperate zone.' },
  ocean: { one: 6, text: 'Water from pole to pole, perhaps hundreds of kilometres deep.', hint: 'In the temperate zone, marked green in a system.' },
  'gas-giant': { one: 1, text: 'Mostly hydrogen and helium with no surface to stand on. Jupiter is one, and its storms outlive empires.', hint: 'You will meet one soon.' },
  barren: { one: 3, text: 'Airless, cratered and very quiet. Nothing has changed here for four billion years.', hint: 'Anywhere but the temperate zone.' },
  'earth-like': { one: 8, text: 'Land, sea, clouds and mild weather. The most promising place there is to look for life.', hint: 'In the temperate zone. An oxygen clue is a good start.' },
  'ice-giant': { one: 6, text: 'Smaller and colder than a gas giant, with a slush of water and ammonia below the clouds. Uranus and Neptune are ours.', hint: 'The far, cold edge of a system.' },
  'super-earth': { one: 4, text: 'Rock and water, up to ten times as heavy as Earth. They are among the most common planets known, though our own system has none.', hint: 'In the temperate zone or just inside it.' },
  iron: { one: 13, text: 'A planet with its mantle knocked off, leaving the metal core. Mercury is halfway there.', hint: 'Close in, and small.' },
  dwarf: { one: 4, text: 'Round, but too small to clear its own orbit, like Pluto and Ceres.', hint: 'Far out, where the light is thin.' },
  'hot-jupiter': { one: 5, text: 'A gas giant that wandered in until its year lasted days. 51 Pegasi b, one of the first planets found around another sun, is one.', hint: 'A gas giant inside the temperate zone.' },
  'binary-planet': { one: 19, text: 'Two worlds circling each other as they circle their star. Pluto and Charon come close.', hint: 'Check small, rocky worlds. Now and then there are two.' },
};

export const CHEM_LORE = {
  'carbon-dna': { text: 'Two strands, four letters, one shared ancestor. This is the chemistry you are made of.', hint: 'The most common kind of life. Follow the oxygen clues.' },
  'carbon-rna': { text: 'One strand that stores the message and does the work as well. Life on Earth may have started like this.', hint: 'Found among DNA life. It gives sharper bearings.' },
  silicon: { text: 'Silicon bonds much like carbon, but its oxide is sand, not a gas, so this life breathes out stone. Nobody has found any outside a game.', hint: 'It began near the core. Watch for odd chemistry.' },
  'mirror-chirality': { text: 'Earth life uses left-handed amino acids and right-handed sugars. This life is the other way round, and neither can digest the other.', hint: 'It began one spiral arm over. Watch for odd chemistry.' },
  'invented-polymer': { text: 'Neither DNA nor RNA, but another long molecule that can copy itself. Chemists have built a few and call them XNA.', hint: 'It began out on the rim. It is the rarest kind there is.' },
};
export const STAGE_LORE = {
  microbial: 'For most of Earth’s history, single cells were all there was.',
  simple: 'Cells that learned to live together, and never stopped.',
  complex: 'Front, back, eyes, appetite.',
  intelligent: 'It leaves marks that mean something.',
};
/** Roughly how many systems hold one of these. */
export const LIFE_ONE_IN = {
  'carbon-dna:microbial': 13, 'carbon-dna:simple': 26, 'carbon-dna:complex': 112, 'carbon-dna:intelligent': 39,
  'carbon-rna:microbial': 59, 'carbon-rna:simple': 136, 'carbon-rna:complex': 571, 'carbon-rna:intelligent': 211,
  'silicon:microbial': 138, 'silicon:simple': 262, 'silicon:complex': 1764, 'silicon:intelligent': 404,
  'mirror-chirality:microbial': 266, 'mirror-chirality:simple': 539, 'mirror-chirality:complex': 4852, 'mirror-chirality:intelligent': 746,
  'invented-polymer:microbial': 1078, 'invented-polymer:simple': 1764, 'invented-polymer:complex': 6469, 'invented-polymer:intelligent': 2773,
};
