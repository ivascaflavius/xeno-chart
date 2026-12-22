// Reading matter: codex, journal, achievements, help, credits.
import { el } from '../components/dom.js';
import { icon } from '../components/icons.js';
import { page, para, tabs } from '../components/kit.js';
import { starThumb, planetThumb, lifeThumb } from '../../render/thumbs.js';
import {
  STAR_CLASSES, PLANET_CLASSES, BIOCHEMISTRY_TYPES, LIFE_STAGES, ACHIEVEMENTS, LIFE_FAMILIES,
} from '../../data/constants.js';
import { generateCladeName } from '../../procgen/names.js';
import { getSystem } from '../../procgen/galaxy.js';
import { familyOf, originCell } from '../../procgen/origins.js';
import { planetDesignation } from '../../procgen/names.js';
import { isFound, originProgress } from '../../systems/origin.js';
import { runRecords, catalogue } from '../../systems/records.js';
import { planetScatter, starBars, resourceLines } from '../charts.js';
import { choices } from '../components/kit.js';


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

// --- Catalogue: everything found, one tab with a section per kind ---

const figure = (found, item) => (found
  ? el('figure', {}, [el('img', { src: item.image(), alt: '' }), el('figcaption', { text: item.name })])
  : el('figure', { className: 'missing' }, [el('span', { className: 'unknown' }), el('figcaption', { className: 'sr', text: 'Not yet found' })]));

function catalogueTab(save) {
  const section = (title, track, body) => {
    const items = codexItems(track);
    const n = items.filter((i) => save.codex[track][i.key]).length;
    return el('details', { className: 'cat', open: true }, [
      el('summary', {}, [el('h2', { text: title }), el('span', { className: 'dim', text: `${n} of ${items.length}` })]),
      body(items),
    ]);
  };
  const grid = (track) => (items) => el('div', { className: 'codex-grid' }, items.map((i) => figure(save.codex[track][i.key], i)));
  return [
    para('Every kind of star, world and life on this chart. Silhouettes are still out there.', 'dim'),
    section('Stars', 'stellar', grid('stellar')),
    section('Planets', 'planetary', grid('planetary')),
    section('Life', 'biological', (items) => el('div', { className: 'life-rows' }, BIOCHEMISTRY_TYPES.map((b) => el('div', { className: 'life-row-cat' }, [
      el('h3', { text: b.label }),
      el('div', { className: 'codex-grid' }, items.filter((i) => i.key.startsWith(`${b.key}:`)).map((i) => figure(save.codex.biological[i.key], { ...i, name: i.name.split(', ')[1] }))),
    ])))),
  ];
}

// --- Lineage: a family tree per kind of life, filling in as you sample ---

const STAGE_ORDER = ['microbial', 'simple', 'complex', 'intelligent'];
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function familyTree(gs, family, sampled, detected) {
  const { baseSeedInt: seed, save } = gs;
  const origin = originCell(seed, family.key);
  const cell = (systemId) => { const [x, y] = systemId.split(',').map(Number); return Math.hypot(x - origin.gx, y - origin.gy); };
  const clades = new Map();
  for (const d of [...sampled, ...detected]) {
    if (!clades.has(d.genesisMarkerId)) clades.set(d.genesisMarkerId, { id: d.genesisMarkerId, dist: cell(d.systemId), leaves: [] });
    clades.get(d.genesisMarkerId).leaves.push(d);
  }
  const list = [...clades.values()].sort((x, y) => x.dist - y.dist);
  for (const c of list) c.leaves.sort((x, y) => (x.unsampled - y.unsampled) || STAGE_ORDER.indexOf(x.stage) - STAGE_ORDER.indexOf(y.stage));
  list.push({ id: 'ghost', ghost: true, leaves: [{ ghost: true }] });

  const LW = 112;
  const leaves = list.flatMap((c) => c.leaves);
  const W = Math.max(leaves.length * LW, 300);
  const rootY = 46;
  const cladeY = 132;
  const leafY = 196;
  let i = 0;
  for (const c of list) {
    for (const l of c.leaves) { l.x = (i + 0.5) * LW + (W - leaves.length * LW) / 2; i += 1; }
    c.x = (c.leaves[0].x + c.leaves[c.leaves.length - 1].x) / 2;
  }
  const rootX = W / 2;
  const col = family.color;
  const found = isFound(save, family.key);
  const parts = [];
  for (const c of list) {
    const dash = c.ghost ? ' stroke-dasharray="3 5" opacity=".5"' : '';
    parts.push(`<path d="M${rootX} ${rootY + 16}V${(rootY + cladeY) / 2}H${c.x}V${cladeY - 6}" fill="none" stroke="${col}" stroke-width="1.6"${dash}/>`);
    for (const l of c.leaves) {
      const ld = l.ghost || l.unsampled ? ' stroke-dasharray="3 5" opacity=".6"' : '';
      parts.push(`<path d="M${c.x} ${cladeY + 6}V${(cladeY + leafY) / 2 - 6}H${l.x}V${leafY - 4}" fill="none" stroke="${col}" stroke-width="1.2"${ld}/>`);
    }
    if (!c.ghost) {
      parts.push(`<circle cx="${c.x}" cy="${cladeY}" r="5" fill="${col}"/>`);
      parts.push(`<text x="${c.x}" y="${cladeY - 12}" class="t-clade">${esc(generateCladeName(seed, c.id))}</text>`);
    } else parts.push(`<text x="${c.x}" y="${cladeY - 12}" class="t-dim">Still to find</text>`);
  }
  for (const l of leaves) {
    if (l.ghost) {
      parts.push(`<circle cx="${l.x}" cy="${leafY + 30}" r="26" fill="none" stroke="${col}" stroke-dasharray="3 5" opacity=".5"/><text x="${l.x}" y="${leafY + 36}" class="t-q">?</text>`);
      parts.push(`<text x="${l.x}" y="${leafY + 80}" class="t-dim">More branches</text>`);
    } else if (l.unsampled) {
      parts.push(`<circle cx="${l.x}" cy="${leafY + 30}" r="26" fill="none" stroke="${col}" stroke-dasharray="3 5"/><text x="${l.x}" y="${leafY + 36}" class="t-q" fill="${col}">?</text>`);
      parts.push(`<text x="${l.x}" y="${leafY + 80}" class="t-name">Not sampled</text><text x="${l.x}" y="${leafY + 96}" class="t-dim">${esc(l.where)}</text>`);
    } else {
      parts.push(`<image href="${lifeThumb(l)}" x="${l.x - 32}" y="${leafY - 2}" width="64" height="64"/>`);
      parts.push(`<text x="${l.x}" y="${leafY + 80}" class="t-name">${esc(l.speciesName)}</text><text x="${l.x}" y="${leafY + 96}" class="t-dim">${esc(`${l.stageLabel}${l.biochemistry === 'carbon-rna' ? ', RNA' : ''}`)}</text>`);
    }
  }
  parts.push(`<circle cx="${rootX}" cy="${rootY}" r="15" fill="${found ? col : 'none'}" stroke="${col}" stroke-width="2"${found ? '' : ' stroke-dasharray="4 4"'}/>`);
  if (!found) parts.push(`<text x="${rootX}" y="${rootY + 5}" class="t-q" fill="${col}" style="font-size:16px">?</text>`);
  parts.push(`<text x="${rootX}" y="${rootY - 24}" class="t-root" fill="${col}">${esc(found ? `${family.first}, the first` : `${family.label}: origin unknown`)}</text>`);
  const svg = `<svg viewBox="0 0 ${W} ${leafY + 104}" width="${W}" height="${leafY + 104}" role="img" aria-label="${esc(family.label)} family tree">${parts.join('')}</svg>`;
  const q = originProgress(save, seed, family.key);
  return el('section', { className: 'tree' }, [
    el('header', {}, [el('h2', { text: family.label }), el('span', { className: 'dim', text: found ? 'Origin found' : `${q.count} of ${q.needed} bearings` })]),
    centred(el('div', { className: 'tree-scroll', html: svg })),
  ]);
}

/** Scrolls a wide tree so its root starts in view on narrow screens. */
function centred(box) {
  requestAnimationFrame(() => { box.scrollLeft = (box.scrollWidth - box.clientWidth) / 2; });
  return box;
}

function lineage(gs) {
  const { save, baseSeedInt: seed } = gs;
  const sampled = Object.entries(save.lifeDiscoveries).map(([planetId, d]) => ({ ...d, planetId })).filter((d) => !getSystem(seed, d.systemId)?.originFamily);
  const detected = [];
  for (const [id, d] of Object.entries(save.discoveries)) {
    if (d.tier !== 'close' || !['good', 'clean'].includes(save.scanQuality[id])) continue;
    const sys = getSystem(seed, id);
    for (const p of sys?.planets || []) {
      if (!p.life || p.life.isOrigin || save.sampledPlanets[p.id]) continue;
      detected.push({ ...p.life, systemId: id, unsampled: true, where: planetDesignation(sys.name, p.index) });
    }
  }
  if (!sampled.length && !detected.length) return para('Sample life to start the family trees. Species that share a branch came from a common ancestor nearby.', 'dim');
  return [
    para('Each kind of life has its own tree, rooted at the world where it began. Branches nearest the root lie closest to it. Dashed question marks are life you have detected but not sampled, and the trees fill in as you go.', 'dim'),
    ...LIFE_FAMILIES.map((f) => {
      const mine = (d) => familyOf(d.biochemistry) === f.key;
      const s1 = sampled.filter(mine);
      const s2 = detected.filter(mine);
      return s1.length || s2.length || isFound(save, f.key) ? familyTree(gs, f, s1, s2) : null;
    }).filter(Boolean),
  ];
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
  root.replaceChildren(page('Codex', () => gs.back(), tabs([['catalogue', 'Catalogue'], ['lineage', 'Lineage'], ['records', 'Records']], (k) => {
    if (k === 'lineage') return lineage(gs);
    if (k === 'records') return records(gs);
    return catalogueTab(gs.save);
  }), { wide: true }));
}

// --- Journal: the voyage, one stop at a time ---

const KINDS = {
  'scan-long': ['travel', 'scan'], 'scan-close': ['find', 'scan'], sample: ['find', 'life'], harvest: ['mine', 'mine'], jump: ['travel', 'travel'],
  distress: ['travel', 'danger'], event: ['meet', 'meet'], upgrade: ['mine', 'mine'],
};
const FILTERS = [['all', 'All'], ['find', 'Discoveries'], ['travel', 'Travel'], ['mine', 'Mining and refits'], ['meet', 'Encounters']];

/** The journal, grouped by stop: each jump opens a new chapter headed by its star. */
export function journalList(save, seed) {
  if (!save.journal.length) return para('Nothing yet. Scan, jump and drill, and it all ends up here.', 'dim');
  const stops = [];
  let stop = { systemId: save.stats.systemsVisited[0], cycle: 0, how: 'Set out from here', entries: [] };
  for (const e of save.journal) {
    if (e.type === 'jump') {
      stops.push(stop);
      stop = { systemId: e.systemId, cycle: e.cycle, how: e.iconName === 'wormhole' ? `Arrived through a wormhole, cycle ${e.cycle}` : `Arrived on cycle ${e.cycle}`, entries: [] };
    } else stop.entries.push(e);
  }
  stops.push(stop);
  const n = (t) => save.journal.filter((e) => e.type === t).length;
  const hauled = Math.round(save.stats.totalHauled || 0);
  const summary = el('p', { className: 'voyage' }, [`${save.stats.systemsVisited.length} systems, ${save.stats.lifeFound} species sampled, ${hauled} units hauled and ${n('event')} encounters, over ${save.stats.distanceTraveled.toFixed(0)} light-years.`]);
  const body = el('div', { className: 'voyage-body' });
  const draw = (filter) => {
    const keep = (e) => filter === 'all' || KINDS[e.type]?.[0] === filter;
    body.replaceChildren(...[...stops].reverse().map((st, idx) => {
      const sys = st.systemId && seed !== undefined ? getSystem(seed, st.systemId) : null;
      const rows = [...st.entries].reverse().filter(keep);
      if (filter !== 'all' && !rows.length) return null;
      return el('section', { className: `stop${idx === 0 ? ' now' : ''}` }, [
        el('header', {}, [
          sys ? el('img', { src: starThumb(sys.star.class, sys.id), alt: '' }) : el('span', { className: 'unknown' }),
          el('div', {}, [el('h3', { text: sys ? sys.name : 'Unknown' }), el('span', { className: 'dim', text: idx === 0 ? `You are here. ${st.how}.` : st.how })]),
        ]),
        rows.length ? el('ol', {}, rows.map((e) => {
          const life = e.type === 'sample' && e.planetId ? save.lifeDiscoveries[e.planetId] : null;
          const kind = e.type === 'harvest' && e.text.startsWith('Shaft collapsed') ? 'danger' : KINDS[e.type]?.[1] || 'scan';
          return el('li', { className: `entry k-${kind}` }, [
            el('span', { className: 'entry-icon', html: icon(kind === 'danger' ? 'distress' : e.iconName || 'journal', 15) }),
            el('span', { className: 'entry-text', text: e.text }),
            life ? el('img', { className: 'entry-life', src: lifeThumb(life), alt: '' }) : null,
            el('span', { className: 'entry-cycle', text: `c${e.cycle}` }),
          ]);
        })) : para('Passed through.', 'fine'),
      ]);
    }).filter(Boolean));
  };
  const strip = el('div', { className: 'filters' });
  const pick = (k) => {
    strip.replaceChildren(...FILTERS.map(([key, label]) => el('button', {
      type: 'button', className: `filter${key === k ? ' on' : ''}`, 'aria-pressed': String(key === k), text: label, onClick: () => pick(key),
    })));
    draw(k);
  };
  pick('all');
  return el('div', { className: 'voyage-wrap' }, [summary, strip, body]);
}

export function journal(gs, stage, root) {
  root.replaceChildren(page('Journal', () => gs.back(), [journalList(gs.save, gs.baseSeedInt)], { wide: true }));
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
