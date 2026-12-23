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
import {
  planetScatter, starBars, resourceLines, bars, pastRuns,
} from '../charts.js';
import { choices, button, dialog, amounts, liveCanvas } from '../components/kit.js';
import { starPortrait, planetPortrait } from '../../render/thumbs.js';
import { drawLife } from '../../render/lifeArt.js';
import { zoneForIndex } from '../../procgen/habitability.js';
import { score, originsFound } from '../../systems/origin.js';
import { QUESTION, FRAGMENTS, TRUTH } from '../../data/question.js';
import { routeMap, routeOf } from '../routeMap.js';
import {
  STAR_LORE, PLANET_LORE, CHEM_LORE, STAGE_LORE, LIFE_ONE_IN,
} from '../../data/lore.js';
import { APP_VERSION } from '../../version.js';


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

const oneIn = (n) => (n <= 1 ? 'In most systems' : `About 1 system in ${n.toLocaleString('en')}`);

/** Text, hint, rarity and this run's examples for one codex entry. */
function entryOf(gs, track, item) {
  const { stars, planets } = catalogue(gs.save, gs.baseSeedInt);
  if (track === 'stellar') {
    const seen = stars.filter((s) => s.sys.star.class === item.key);
    const heat = seen.map((s) => s.stats.temperatureK).filter(Boolean);
    return {
      title: STAR_CLASSES.find((c) => c.key === item.key).label, ...STAR_LORE[item.key], rarity: oneIn(STAR_LORE[item.key].one), n: seen.length, where: seen.map((s) => ({ name: s.sys.name, systemId: s.sys.id })), extra: heat.length ? ['Hottest seen', `${Math.max(...heat).toLocaleString('en')} K`] : null, portrait: () => starPortrait(item.key),
    };
  }
  if (track === 'planetary') {
    const seen = planets.filter(({ planet: p }) => (item.key === 'hot-jupiter' ? p.hotJupiter : item.key === 'binary-planet' ? p.binaryCompanion : p.class === item.key));
    const big = seen.reduce((a, b) => (!a || b.stats.radiusEarth > a.stats.radiusEarth ? b : a), null);
    return {
      title: item.name, ...PLANET_LORE[item.key], rarity: oneIn(PLANET_LORE[item.key].one), n: seen.length, where: seen.map((s) => ({ name: s.name, systemId: s.sys.id, planetId: s.planet.id })), extra: big ? ['Largest seen', `${big.stats.radiusEarth} Earths`] : null, portrait: () => planetPortrait(item.key),
    };
  }
  const [chem, stage] = item.key.split(':');
  const seen = Object.entries(gs.save.lifeDiscoveries).filter(([, d]) => d.biochemistry === chem && d.stage === stage);
  return {
    title: `${BIOCHEMISTRY_TYPES.find((b) => b.key === chem).label}, ${LIFE_STAGES.find((l) => l.key === stage).label.toLowerCase()}`, text: `${CHEM_LORE[chem].text} ${STAGE_LORE[stage]}`, hint: CHEM_LORE[chem].hint, rarity: oneIn(LIFE_ONE_IN[item.key]), n: seen.length, where: seen.map(([planetId, d]) => ({ name: d.speciesName, systemId: d.systemId, planetId })), extra: null, life: { biochemistry: chem, stage, speciesName: seen[0]?.[1].speciesName },
  };
}

// Wide enough to read an entry beside the grid instead of over it.
const roomy = () => window.matchMedia('(min-width: 1200px) and (min-height: 600px)').matches;

function openEntry(gs, track, item, found) {
  const pane = document.querySelector('.codex-pane');
  if (pane && pane.offsetParent) {
    pane.replaceChildren(...entryNodes(gs, track, item, found, null));
    pane.scrollTop = 0;
    document.querySelectorAll('.codex-entry.on').forEach((n) => n.classList.remove('on'));
    document.querySelector(`.codex-entry[data-entry="${CSS.escape(`${track}/${item.key}`)}"]`)?.classList.add('on');
    return;
  }
  dialog((close) => entryNodes(gs, track, item, found, close), { className: 'entry-dialog' });
}

/** One codex entry. Without `close` it sits in the side pane and has no button to shut it. */
function entryNodes(gs, track, item, found, close) {
  const e = entryOf(gs, track, item);
  const row = (k, v) => el('div', { className: 'fact' }, [el('dt', { text: k }), el('dd', {}, [v])]);
  const shut = close ? el('div', { className: 'actions' }, [button('Close', close, { kind: 'primary' })]) : null;
  return (found ? [
    e.life ? liveCanvas('entry-art', (g, w, h, t) => drawLife(g, w / 2, h / 2, Math.min(w, h) * 0.42, e.life, t)) : el('div', { className: 'entry-art' }, [el('img', { src: e.portrait(), alt: '' })]),
    el('h2', { text: e.title }),
    para(e.text),
    el('dl', { className: 'facts' }, [row('How common', e.rarity), row(track === 'biological' ? 'Sampled this run' : 'Scanned this run', String(e.n)), e.extra ? row(...e.extra) : null].filter(Boolean)),
    // a finished run can be read, not flown
    e.where.length && gs.save.gameOver ? para(`Found at ${e.where.slice(0, 6).map((w) => w.name).join(', ')}.`, 'dim') : null,
    e.where.length && !gs.save.gameOver ? el('div', { className: 'filters' }, e.where.slice(0, 6).map((w) => el('button', { type: 'button', className: 'filter', text: w.name, title: 'Fly there', onClick: () => { close?.(); gs.flyTo(w.systemId, w.planetId); } }))) : null,
    shut,
  ] : [
    el('div', { className: 'entry-art' }, [el('span', { className: 'unknown big' })]),
    el('h2', { text: 'Not yet found' }),
    para(e.hint),
    el('dl', { className: 'facts' }, [row('How common', e.rarity)]),
    shut,
  ]).filter(Boolean);
}

const figure = (gs, track, found, item) => el('button', {
  type: 'button', 'data-entry': `${track}/${item.key}`, className: `codex-entry${found ? '' : ' missing'}`, 'aria-label': found ? item.name : 'Not yet found: see a hint', onClick: () => openEntry(gs, track, item, found),
}, [el('figure', {}, [found ? el('img', { src: item.image(), alt: '' }) : el('span', { className: 'unknown' }), el('figcaption', { text: found ? item.name : '?' })])]);

function catalogueTab(gs) {
  const { save } = gs;
  const section = (title, track, body) => {
    const items = codexItems(track);
    const n = items.filter((i) => save.codex[track][i.key]).length;
    return el('details', { className: 'cat', open: true }, [
      el('summary', {}, [el('h2', { text: title }), el('span', { className: 'dim', text: `${n} of ${items.length}` })]),
      body(items),
    ]);
  };
  const grid = (track) => (items) => el('div', { className: 'codex-grid' }, items.map((i) => figure(gs, track, save.codex[track][i.key], i)));
  const pane = el('aside', { className: 'codex-pane', 'aria-live': 'polite' });
  // Start on something found, so the pane is never an empty box.
  requestAnimationFrame(() => {
    if (!pane.offsetParent) return;
    for (const track of ['biological', 'planetary', 'stellar']) {
      const item = codexItems(track).find((i) => save.codex[track][i.key]);
      if (item) { openEntry(gs, track, item, true); return; }
    }
    pane.append(para('Choose anything to read about it, or a gap for a hint.', 'dim'));
  });
  return el('div', { className: 'codex-split' }, [
    el('div', { className: 'cats' }, [
      para('Tap anything to read about it. Tap a gap for a hint.', 'dim'),
      section('Stars', 'stellar', grid('stellar')),
      section('Planets', 'planetary', grid('planetary')),
      section('Life', 'biological', (items) => el('div', { className: 'life-rows' }, BIOCHEMISTRY_TYPES.map((b) => el('div', { className: 'life-row-cat' }, [
        el('h3', { text: b.label }),
        el('div', { className: 'codex-grid' }, items.filter((i) => i.key.startsWith(`${b.key}:`)).map((i) => figure(gs, 'biological', save.codex.biological[i.key], { ...i, name: i.name.split(', ')[1] }))),
      ])))),
    ]),
    pane,
  ]);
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
  const marked = originProgress(save, seed, family.key).pinpointed;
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
  parts.push(`<text x="${rootX}" y="${rootY - 24}" class="t-root" fill="${col}">${esc(found ? `${family.first}, the first` : marked ? `${family.label}: origin on your map` : `${family.label}: origin unknown`)}</text>`);
  const svg = `<svg viewBox="0 0 ${W} ${leafY + 104}" style="width:100%;max-width:${W}px;min-width:${Math.round(W * 0.8)}px" role="img" aria-label="${esc(family.label)} family tree">${parts.join('')}</svg>`;
  const q = originProgress(save, seed, family.key);
  return el('section', { className: 'tree' }, [
    el('header', {}, [el('h2', { text: family.label }), el('span', { className: 'dim', text: found ? 'Origin found' : q.deduce ? (q.pinpointed ? 'Origin on your map' : `${q.bearings} bearing${q.bearings === 1 ? '' : 's'}, ${q.left} star${q.left === 1 ? '' : 's'} left`) : q.pinpointed ? 'Origin on your map' : `${q.count} of ${q.needed} bearings` })]),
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
  const n = originsFound(save).length;
  const story = n ? el('section', { className: 'fragment' }, [
    el('b', { text: QUESTION }),
    ...(n === 4 ? [...FRAGMENTS, ...TRUTH.text(getSystem(seed, save.stats.systemsVisited[0]).name), TRUTH.last] : FRAGMENTS.slice(0, n)).map((t) => para(t)),
    n < 4 ? para(`${4 - n} more to find.`, 'dim') : null,
  ]) : null;
  return [
    story,
    para('Each kind of life has its own tree, rooted at the world where it began. Branches nearest the root lie closest to it. Dashed question marks are life you have detected but not sampled, and the trees fill in as you go.', 'dim'),
    ...LIFE_FAMILIES.map((f) => {
      const mine = (d) => familyOf(d.biochemistry) === f.key;
      const s1 = sampled.filter(mine);
      const s2 = detected.filter(mine);
      return s1.length || s2.length || isFound(save, f.key) ? familyTree(gs, f, s1, s2) : null;
    }).filter(Boolean),
  ].filter(Boolean);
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
    wrap.replaceChildren(choicesEl, gs.save.gameOver ? '' : para('Tap one to fly there.', 'dim'), recordList(runRecords(gs.save, gs.baseSeedInt), gs.save.gameOver ? null : (r) => gs.flyTo(r.systemId, r.planetId)));
  };
  const choicesEl = choices([{ key: 'run', label: 'This expedition' }, { key: 'all', label: 'All expeditions' }], 'run', draw);
  draw('run');
  return wrap;
}

// --- Statistics: what the run adds up to ---

const stat = (value, label, note) => el('div', { className: 'stat' }, [el('b', { text: value }), el('span', { text: label }), note ? el('span', { className: 'dim', text: note }) : null]);

const card = (order, node) => { node.style.order = order; return node; };
const col = (cards, name = '') => { const list = cards.filter(Boolean); return list.length ? el('div', { className: `stat-col ${name}` }, list) : null; };

function statistics(gs) {
  const { save, baseSeedInt: seed } = gs;
  const { stars, planets } = catalogue(save, seed);
  if (!stars.length) return para('Scan a system or two and the numbers start to add up.', 'dim');
  const st = save.stats;
  const scans = Object.keys(save.handTuned).length;
  const clean = Object.values(save.handTuned).filter((q) => q === 'clean').length;
  const alive = stars.filter(({ sys }) => ['good', 'clean'].includes(save.scanQuality[sys.id]) && sys.planets.some((p) => p.life));
  const share = Math.round((alive.length / stars.length) * 100);
  const luck = st.expectedCollapses - st.collapses;
  const byStar = STAR_CLASSES.map((c) => ({ label: c.short, n: alive.filter(({ sys }) => sys.star.class === c.key).length })).filter((q) => q.n);
  const zones = { inner: 'Close in', habitable: 'Temperate zone', outer: 'Far out' };
  const live = alive.flatMap(({ sys }) => sys.planets.filter((p) => p.life).map((p) => zoneForIndex(p.index, sys.planets.length, sys.star.class)));
  const byZone = Object.entries(zones).map(([k, label]) => ({ label, n: live.filter((z) => z === k).length }));
  const big = window.matchMedia('(min-width: 1800px) and (min-height: 700px)').matches;
  const map = routeMap(save, seed, { height: big ? (gs.global.runs.length ? 480 : 620) : 280 });
  return [
    el('div', { className: 'stats' }, [
      stat(`${share}%`, 'of scanned systems had life', 'The galaxy averages about 19%'),
      st.lyByFuel ? stat((st.fuelSpent / st.lyByFuel).toFixed(2), 'fuel per light-year', 'Short hops of 14 ly run near 1.0') : null,
      scans ? stat(`${Math.round((clean / scans) * 100)}%`, 'of hand-tuned scans were clean', `${clean} of ${scans}`) : null,
      st.drillPasses ? stat(luck >= 0.5 ? 'Lucky' : luck <= -0.5 ? 'Unlucky' : 'Even', 'with the drill', `${st.collapses} collapse${st.collapses === 1 ? '' : 's'}, ${st.expectedCollapses.toFixed(1)} expected`) : null,
      stat(String(planets.length), 'worlds scanned', `${(planets.length / stars.length).toFixed(1)} per system`),
      stat(score(save).toLocaleString('en'), 'points so far', null),
    ].filter(Boolean)),
    // Three columns when there is room: the voyage, the worlds, the counts.
    // On a phone the wrappers dissolve and each card keeps its own place in line.
    el('div', { className: 'stat-cols' }, [
      col([
        st.jumpsMade ? card(0, el('figure', { className: 'chart-figure' }, [
          el('figcaption', { className: 'split' }, [el('span', {}, [el('b', { text: 'Your route' }), el('span', { className: 'dim', text: 'Green rings: life sampled. Violet dashes: wormholes.' })]), button('Replay', () => map.play(), { iconName: 'resume' })]), map.node,
        ])) : null,
        gs.global.runs.length ? card(6, pastRuns(gs.global.runs, save.gameOver ? null : score(save))) : null,
      ]),
      col([
        planets.length > 1 ? card(1, planetScatter(planets)) : null,
        save.track.length > 2 ? card(5, resourceLines(save.track)) : null,
      ]),
      col([
        stars.length > 1 ? card(2, starBars(stars)) : null,
        byStar.length ? card(3, bars('Where life turned up, by star', 'Systems with life, among those you scanned well.', byStar, 'systems')) : null,
        live.length ? card(4, bars('Where life turned up, by distance from its star', 'Worlds with life.', byZone, 'worlds')) : null,
      ], 'counts'),
    ].filter(Boolean)),
  ];
}

export function codex(gs, stage, root) {
  root.replaceChildren(page(gs.save.gameOver ? `Codex of ${gs.save.galaxyName}` : 'Codex', () => gs.back(), tabs([['catalogue', 'Catalogue'], ['lineage', 'Lineage'], ['records', 'Records'], ['statistics', 'Statistics']], (k) => {
    if (k === 'lineage') return lineage(gs);
    if (k === 'records') return records(gs);
    if (k === 'statistics') return statistics(gs);
    return catalogueTab(gs);
  }), { wide: true, className: 'broad codex-page' }));
}

// --- Journal: the voyage, one stop at a time ---

const KINDS = {
  'scan-long': ['travel', 'scan'], 'scan-close': ['find', 'scan'], sample: ['find', 'life'], harvest: ['mine', 'mine'], jump: ['travel', 'travel'],
  distress: ['travel', 'danger'], event: ['meet', 'meet'], upgrade: ['mine', 'mine'], star: ['find', 'scan'], commission: ['find', 'mine'],
};
const FILTERS = [['all', 'All'], ['find', 'Discoveries'], ['travel', 'Travel'], ['mine', 'Mining and refits'], ['meet', 'Encounters']];

/** A chapter title from the most memorable thing that happened at a stop. */
function chapterTitle(entries, sys, first) {
  const of = (test) => entries.find(test);
  const last = (text) => text.split(' ').pop();
  const origin = of((e) => e.type === 'sample' && e.text.startsWith('Found the Origin'));
  if (origin) return origin.text.includes('carbon') ? 'Where it all began' : 'Another beginning';
  const won = of((e) => e.type === 'commission' && e.text.startsWith('Commission complete'));
  const met = of((e) => e.type === 'event');
  if (met) return met.title || met.text.split(':')[0];
  const life = of((e) => e.type === 'sample');
  if (life) return first ? 'Something alive, already' : `The ${life.text.split(' ')[1].toLowerCase()} of planet ${last(life.text)}`;
  const fell = of((e) => e.type === 'harvest' && e.text.startsWith('Shaft collapsed'));
  if (fell) return `The shaft on ${/ on (.+?), saved/.exec(fell.text)?.[1].split(' ').pop() || 'the surface'}`;
  if (of((e) => e.type === 'distress')) return 'A call for help';
  if (won) return 'As agreed';
  if (of((e) => e.type === 'star')) return { BH: 'Round the dark', NS: 'Setting the clocks', MAG: 'In the field', SNR: 'What the star left', RG: 'Skimming the giant', WD: 'The diamond', ROGUE: 'Night side', BG: 'Too bright to look at' }[sys?.star.class] || 'A useful star';
  if (of((e) => e.type === 'upgrade')) return 'A refit';
  if (first) return 'Setting out';
  if (of((e) => e.type === 'harvest')) return 'Filling the hold';
  if (sys && !sys.planets.length) return 'An empty sky';
  return of((e) => e.type === 'scan-close') ? 'Nothing but rock' : 'Passing through';
}

/** The journal, grouped by stop: each jump opens a new chapter headed by its star. */
export function journalList(save, seed, { map = false } = {}) {
  if (!save.journal.length) return para('Nothing yet. Scan, jump and drill, and it all ends up here.', 'dim');
  const stops = [];
  let stop = { systemId: save.stats.systemsVisited[0], cycle: 0, how: 'Set out from here', entries: [] };
  for (const e of save.journal) {
    if (e.type === 'jump') {
      stops.push(stop);
      stop = { systemId: e.systemId, cycle: e.cycle, how: e.text.startsWith('Took the old road') ? `Arrived by the old road, cycle ${e.cycle}` : e.iconName === 'wormhole' ? `Arrived through a wormhole, cycle ${e.cycle}` : `Arrived on cycle ${e.cycle}`, entries: [] };
    } else stop.entries.push(e);
  }
  stops.push(stop);
  const n = (t) => save.journal.filter((e) => e.type === t).length;
  const hauled = Math.round(save.stats.totalHauled || 0);
  const summary = el('p', { className: 'voyage' }, [`${save.stats.systemsVisited.length} system${save.stats.systemsVisited.length === 1 ? '' : 's'}, ${save.stats.lifeFound} species sampled, ${hauled} units hauled and ${n('event')} encounter${n('event') === 1 ? '' : 's'}, over ${save.stats.distanceTraveled.toFixed(0)} light-years.`]);
  const body = el('div', { className: 'voyage-body' });
  const draw = (filter) => {
    const keep = (e) => filter === 'all' || KINDS[e.type]?.[0] === filter;
    body.replaceChildren(...[...stops].reverse().map((st, idx) => {
      const sys = st.systemId && seed !== undefined ? getSystem(seed, st.systemId) : null;
      const rows = [...st.entries].reverse().filter(keep);
      if (filter !== 'all' && !rows.length) return null;
      const chapter = stops.length - idx;
      return el('section', { className: `stop${idx === 0 ? ' now' : ''}` }, [
        el('header', {}, [
          sys ? el('img', { src: starThumb(sys.star.class, sys.id), alt: '' }) : el('span', { className: 'unknown' }),
          el('div', {}, [el('h3', { text: `${chapter}. ${chapterTitle(st.entries, sys, chapter === 1)}` }), el('span', { className: 'dim', text: `${sys ? sys.name : 'Unknown'}. ${idx === 0 && !save.gameOver ? `You are here. ${st.how}.` : `${st.how}.`}` })]),
        ]),
        rows.length ? el('ol', {}, rows.map((e) => {
          const life = e.type === 'sample' && e.planetId ? save.lifeDiscoveries[e.planetId] : null;
          const kind = e.type === 'harvest' && e.text.startsWith('Shaft collapsed') ? 'danger' : KINDS[e.type]?.[1] || 'scan';
          return el('li', { className: `entry k-${kind}` }, [
            el('span', { className: 'entry-icon', html: icon(kind === 'danger' ? 'distress' : e.iconName || 'journal', 15) }),
            el('span', { className: 'entry-text' }, [e.type === 'event' && e.title ? e.text.slice(e.title.length + 2).replace(/^./, (c) => c.toUpperCase()) : e.text, e.note ? el('small', { text: e.note }) : null, e.changes && Object.keys(e.changes).length ? amounts(e.changes) : null]),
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
  const replay = routeOf(save).length > 1 && seed !== undefined ? button('Replay the voyage', () => {
    const caption = el('p', { className: 'replay-line', 'aria-live': 'polite' });
    const map = routeMap(save, seed, {
      height: Math.min(380, window.innerHeight * 0.5),
      onStop: (i) => { const s = stops[i]; if (s) caption.replaceChildren(el('b', { text: `${i + 1}. ${chapterTitle(s.entries, getSystem(seed, s.systemId), i === 0)}` }), ` ${getSystem(seed, s.systemId)?.name || ''}, cycle ${s.cycle}`); },
    });
    dialog((close) => [el('h2', { text: 'The voyage so far' }), map.node, caption, el('div', { className: 'actions' }, [button('Again', () => map.play()), button('Close', close, { kind: 'primary' })])], { className: 'replay' });
    setTimeout(() => map.play(), 500);
  }, { iconName: 'resume' }) : null;
  // With room beside the list, the route stays in view while you read.
  const beside = map && roomy() && routeOf(save).length > 1 && seed !== undefined
    ? el('figure', { className: 'chart-figure' }, [el('figcaption', {}, [el('b', { text: 'Your route' }), el('span', { className: 'dim', text: 'Green rings: life sampled. Violet dashes: wormholes.' })]), routeMap(save, seed, { height: Math.round(Math.min(560, window.innerHeight * 0.5)) }).node]) : null;
  return el('div', { className: 'voyage-wrap' }, [el('div', { className: 'voyage-top' }, [summary, replay, beside]), el('div', { className: 'voyage-list' }, [strip, body])]);
}

export function journal(gs, stage, root) {
  root.replaceChildren(page('Journal', () => gs.back(), [journalList(gs.save, gs.baseSeedInt, { map: true })], { wide: true, className: 'broad journal-page' }));
}

export function achievements(gs, stage, root) {
  const got = ACHIEVEMENTS.filter((a) => gs.global.achievements[a.key]).length;
  root.replaceChildren(page('Achievements', () => gs.back(), [
    para(`${got} of ${ACHIEVEMENTS.length}, kept across every expedition.`, 'dim'),
    el('ul', { className: 'medals' }, ACHIEVEMENTS.map((a) => {
      const on = gs.global.achievements[a.key];
      return el('li', { className: on ? 'on' : '' }, [el('span', { className: 'medal', html: icon(a.iconName, 20) }), el('div', {}, [el('b', { text: a.label }), el('span', { className: 'dim', text: a.description })])]);
    })),
  ], { wide: true, className: 'broad' }));
}

export function credits(gs, stage, root) {
  root.replaceChildren(page('Credits', () => gs.back(), [
    para('Xeno-Voyage is an original concept, designed and refined through, and built with the assistance of, Claude Code (Anthropic).'),
    el('p', {}, ['Made by ', el('a', { href: 'https://github.com/ivascaflavius', target: '_blank', rel: 'noopener', text: 'Flavius Ivașca' }), '. Open source under the MIT license.']),
    para('Set in Forum by Denis Masharov and Albert Sans by Andreas Rasmussen, both under the SIL Open Font License.', 'dim'),
    para(`Version ${APP_VERSION}`, 'dim'),
  ]));
}
