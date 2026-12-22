// The longer story. Finding one Origin is a complete game. Finding more of
// them, in any order, uncovers why there are four. Nothing here is hinted at
// until the first one is found.
export const QUESTION = 'Why did life begin four times?';

/** What each find adds, by how many Origins have been found. The fourth is TRUTH. */
export const FRAGMENTS = [
  'Part of its genome does nothing at all: 144 letters, perfectly regular, far too tidy to be chance. You make a note of it.',
  'The idle passage is here too, letter for letter, in a chemistry that has never met the first. Life did not carry it from one to the other. Something else did.',
  'This one ends with a number: a count of the galaxy’s slow turns. All of them began in the same year.',
];

export const TRUTH = {
  title: 'One hand',
  text: (home) => [
    'Laid side by side, the four passages are not a genome. They are a chart: this galaxy as it looked four billion years ago, with four stars marked.',
    `There is a fifth mark, smaller than the rest. It is ${home}, where you set out.`,
    'Somebody stood there once, with nobody left to talk to. So they planted four kinds of life, each so different that none could ever eat or sicken another, and hoped that one of them would last long enough to come looking.',
  ],
  last: 'The last line is a question. Is anyone there?',
};

/** What a cradle leaves the ship with, for the rest of the run. */
export const PERKS = {
  carbon: { label: 'Common ancestor', effect: 'Your crew breathes and eats like home, however far it is. Jumps use 1 less oxygen and 1 less food.' },
  silicon: { label: 'Stone skin', effect: 'Flares, radiation and asteroids no longer slow you, and drill collapses are a quarter less likely.' },
  mirror: { label: 'Half the distance', effect: 'Jumps use a quarter less fuel.' },
  polymer: { label: 'Self-mending', effect: 'Modules can no longer be knocked offline, and every tank holds 8 more.' },
};

/** Roughly where each kind began, told once the first Origin is found. */
export const WHEREABOUTS = {
  carbon: 'within 126 light-years of where you set out', silicon: 'near the crowded core', mirror: 'one spiral arm over', polymer: 'out on the cold rim',
};
