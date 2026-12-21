// Reading matter: codex, journal, achievements, help, credits.
import { el } from '../components/dom.js';
import { icon } from '../components/icons.js';
import { page, para, tabs } from '../components/kit.js';
import { starThumb, planetThumb, lifeThumb } from '../../render/thumbs.js';
import {
  STAR_CLASSES, PLANET_CLASSES, BIOCHEMISTRY_TYPES, LIFE_STAGES, ACHIEVEMENTS,
} from '../../data/constants.js';
import { generateCladeName } from '../../procgen/names.js';
import { getSystem } from '../../procgen/galaxy.js';

export function codexItems(track) {
  if (track === 'stellar') return STAR_CLASSES.map((c) => ({ key: c.key, name: c.short, image: () => starThumb(c.key) }));
  if (track === 'planetary') {
    return [
      ...PLANET_CLASSES.map((c) => ({ key: c.key, name: c.label, image: () => planetThumb({ id: `codex-${c.key}`, class: c.key }) })),
      { key: 'hot-jupiter', name: 'Hot Jupiter', image: () => planetThumb({ id: 'codex-hj', class: 'gas-giant', hotJupiter: true }) },
      { key: 'binary-planet', name: 'Binary planet', image: () => planetThumb({ id: 'codex-bin', class: 'rocky' }) },
    ];
  }
  return BIOCHEMISTRY_TYPES.flatMap((b) => LIFE_STAGES.map((s) => ({
    key: `${b.key}:${s.key}`, name: `${b.short}, ${s.short.toLowerCase()}`, image: () => lifeThumb({ biochemistry: b.key, stage: s.key }),
  })));
}

const grid = (save, track) => {
  const items = codexItems(track);
  const found = save.codex[track];
  const n = items.filter((i) => found[i.key]).length;
  return [
    para(`${n} of ${items.length} found on this chart.`, 'dim'),
    el('div', { className: 'codex-grid' }, items.map((i) => (found[i.key]
      ? el('figure', {}, [el('img', { src: i.image(), alt: '' }), el('figcaption', { text: i.name })])
      : el('figure', { className: 'missing' }, [el('span', { className: 'unknown' }), el('figcaption', { className: 'sr', text: 'Not yet found' })])))),
  ];
};

function lineage(gs) {
  const all = Object.values(gs.save.lifeDiscoveries);
  if (!all.length) return para('Sample life to start the family tree. Species found close together often share a branch.', 'dim');
  const clades = new Map();
  for (const d of all) clades.set(d.genesisMarkerId, [...(clades.get(d.genesisMarkerId) || []), d]);
  return [...clades].map(([id, members]) => el('section', { className: 'clade' }, [
    el('h2', { text: generateCladeName(gs.baseSeedInt, id) }),
    el('div', { className: 'clade-row' }, members.map((m) => el('figure', {}, [
      el('img', { src: lifeThumb(m), alt: '' }),
      el('figcaption', {}, [el('b', { text: m.speciesName }), el('span', { className: 'dim', text: `${m.stageLabel}, ${getSystem(gs.baseSeedInt, m.systemId)?.name || ''}` })]),
    ]))),
  ]));
}

export function codex(gs, stage, root) {
  root.replaceChildren(page('Codex', () => gs.back(), tabs([['stellar', 'Stars'], ['planetary', 'Planets'], ['biological', 'Life'], ['lineage', 'Lineage']], (k) => (k === 'lineage' ? lineage(gs) : grid(gs.save, k))), { wide: true }));
}

export const journalList = (save) => {
  const entries = [...save.journal].reverse();
  if (!entries.length) return para('Nothing yet. Scan, jump and drill, and it all ends up here.', 'dim');
  return el('ol', { className: 'journal' }, entries.map((e) => el('li', {}, [
    el('span', { className: 'dim', text: String(e.cycle) }), el('span', { html: icon(e.iconName || 'journal', 16) }), el('span', { text: e.text }),
  ])));
};

export function journal(gs, stage, root) {
  root.replaceChildren(page('Journal', () => gs.back(), [para('Newest first. Numbers are the cycle it happened.', 'dim'), journalList(gs.save)]));
}

export function achievements(gs, stage, root) {
  const got = ACHIEVEMENTS.filter((a) => gs.global.achievements[a.key]).length;
  root.replaceChildren(page('Achievements', () => gs.back(), [
    para(`${got} of ${ACHIEVEMENTS.length}, kept across every expedition.`, 'dim'),
    el('ul', { className: 'medals' }, ACHIEVEMENTS.map((a) => {
      const on = gs.global.achievements[a.key];
      return el('li', { className: on ? 'on' : '' }, [el('span', { className: 'medal', html: icon(a.iconName, 20) }), el('div', {}, [el('b', { text: a.label }), el('span', { className: 'dim', text: a.description })])]);
    })),
  ], { wide: true }));
}

const HELP = [
  ['Your goal', 'All life in this galaxy came from one world: the Origin. Every species you sample adds a bearing to your chart. Three bearings pin it down.'],
  ['Getting around', 'Drag to move the chart. Scroll or pinch to zoom, all the way from the galaxy down into the system you are in. Tap a star to plan a jump.'],
  ['Survey, then scan', 'A survey charts the stars around you. A scan reads the system you are in. Tune your wave to the signal: a good match shows life and wormholes, a clean one also enriches deposits.'],
  ['Drilling', 'Each pass brings up more and is likelier to collapse the shaft. The haul is only yours once you bring it up, and each planet gets one session.'],
  ['Staying alive', 'Jumps use fuel, oxygen and food. Modules refill the tanks from your hold: ore becomes fuel, ice becomes oxygen, water becomes food and some oxygen, and fuel becomes charge. They rest when a tank is full.'],
  ['When you run low', 'Drift for a cycle to let modules work. If no jump is in reach you can call for fuel, three times. If oxygen or food hits zero you have five cycles to fix it.'],
  ['Upgrades', 'New ones are offered as you visit new systems. They cost hydrogen, from ice, gas giants and encounters.'],
];

export function help(gs, stage, root) {
  root.replaceChildren(page('How to play', () => gs.back(), HELP.map(([h, t]) => el('section', { className: 'help' }, [el('h2', { text: h }), para(t)]))));
}

export function credits(gs, stage, root) {
  root.replaceChildren(page('Credits', () => gs.back(), [
    para('Xeno-Chart is an original concept, designed and refined through, and built with the assistance of, Claude Code (Anthropic).'),
    el('p', {}, ['Made by ', el('a', { href: 'https://github.com/ivascaflavius', target: '_blank', rel: 'noopener', text: 'ivascaflavius' }), '. Open source under the MIT license.']),
    para('Set in Forum by Denis Masharov and Albert Sans by Andreas Rasmussen, both under the SIL Open Font License.', 'dim'),
  ]));
}
