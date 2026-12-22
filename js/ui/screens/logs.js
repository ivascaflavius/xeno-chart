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
import { familyOf } from '../../procgen/origins.js';
import { runRecords, catalogue } from '../../systems/records.js';
import { planetScatter, starBars, resourceLines } from '../charts.js';
import { choices } from '../components/kit.js';
import { LIFE_FAMILIES } from '../../data/constants.js';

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
  for (const d of all) {
    const key = `${familyOf(d.biochemistry)}|${d.genesisMarkerId}`;
    clades.set(key, [...(clades.get(key) || []), d]);
  }
  return [...clades].map(([key, members]) => el('section', { className: 'clade' }, [
    el('h2', { text: generateCladeName(gs.baseSeedInt, key.split('|')[1]) }),
    para(LIFE_FAMILIES.find((f) => f.key === key.split('|')[0]).label, 'dim'),
    el('div', { className: 'clade-row' }, members.map((m) => el('figure', {}, [
      el('img', { src: lifeThumb(m), alt: '' }),
      el('figcaption', {}, [el('b', { text: m.speciesName }), el('span', { className: 'dim', text: `${m.stageLabel}, ${getSystem(gs.baseSeedInt, m.systemId)?.name || ''}` })]),
    ]))),
  ]));
}

function recordList(entries, onPick) {
  if (!entries.length) return para('Scan a few systems and the records fill in.', 'dim');
  return el('ul', { className: 'records' }, entries.map((r) => {
    const body = [el('span', { className: 'dim', text: r.label }), el('b', { text: r.text }), r.where ? el('span', { className: 'where', text: r.where }) : null];
    return el('li', {}, [onPick && r.systemId ? el('button', { type: 'button', onClick: () => onPick(r) }, body) : el('div', {}, body)]);
  }));
}

function records(gs) {
  const wrap = el('div', { className: 'tab-body' });
  const draw = (which) => {
    if (which === 'all') {
      gs.updateLifetime();
      const all = Object.entries(gs.global.records || {}).map(([key, r]) => ({ key, ...r, where: [r.where, r.galaxy].filter(Boolean).join(', ') }));
      wrap.replaceChildren(choicesEl, para('Your best across every expedition.', 'dim'), recordList(all));
      return;
    }
    const { stars, planets } = catalogue(gs.save, gs.baseSeedInt);
    wrap.replaceChildren(...[
      choicesEl,
      para('Tap one to fly there.', 'dim'),
      recordList(runRecords(gs.save, gs.baseSeedInt), (r) => gs.flyTo(r.systemId, r.planetId)),
      planets.length > 1 ? planetScatter(planets) : null,
      stars.length > 1 ? starBars(stars) : null,
      gs.save.track.length > 2 ? resourceLines(gs.save.track) : null,
    ].filter(Boolean));
  };
  const choicesEl = choices([{ key: 'run', label: 'This expedition' }, { key: 'all', label: 'All expeditions' }], 'run', draw);
  draw('run');
  return wrap;
}

export function codex(gs, stage, root) {
  root.replaceChildren(page('Codex', () => gs.back(), tabs([['stellar', 'Stars'], ['planetary', 'Planets'], ['biological', 'Life'], ['lineage', 'Lineage'], ['records', 'Records']], (k) => {
    if (k === 'lineage') return lineage(gs);
    if (k === 'records') return records(gs);
    return grid(gs.save, k);
  }), { wide: true }));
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
  ['Your goal', 'Carbon life, DNA and RNA alike, came from one world: the Origin. Every carbon species you sample draws a bearing on your chart, and three bearings pin it down.'],
  ['Other kinds of life', 'Silicon, mirror and polymer life each began somewhere else. Their bearings have their own colours, and two are enough. Finding all four Origins completes the chart.'],
  ['The galaxy', 'Stars crowd the core and the spiral arms, and thin out between them. Zoom all the way out to see the whole spiral. The buttons in the corner zoom, bring you back to your ship, or show the whole galaxy.'],
  ['Getting around', 'Drag to move the chart. Scroll or pinch to zoom, all the way from the galaxy down into the system you are in. Tap a star to plan a jump.'],
  ['Survey, then scan', 'A survey charts the stars around you. A scan reads the system you are in: drag the point on the pad until the static clears. A good match shows life and wormholes. A clean one also enriches deposits, gives hydrogen back and sharpens the bearings you take there. Auto-tune costs extra charge and never does better than good.'],
  ['Drilling', 'Each pass brings up more and is likelier to collapse the shaft. The haul is only yours once you bring it up, and each planet gets one session. Planets whose deposits your hold has no room for are dimmed.'],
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
