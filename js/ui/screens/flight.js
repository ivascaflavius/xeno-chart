// The flying interface: gauges and quest up top, one dock that always holds
// the next sensible actions for whatever the camera is looking at.
import { el } from '../components/dom.js';
import { icon } from '../components/icons.js';
import {
  button, iconOnly, amounts, para, fact, dialog,
} from '../components/kit.js';
import { getAmount, capFor } from '../../systems/resources.js';
import { pendingOffers } from '../../systems/upgrades.js';
import { originProgress, knownOrigins, allProgress } from '../../systems/origin.js';
import { canDrill } from '../../systems/drill.js';
import { getSystem, distanceLy } from '../../procgen/galaxy.js';
import { planetDesignation } from '../../procgen/names.js';
import { starStats, planetStats } from '../../procgen/stats.js';
import { planetThumb } from '../../render/thumbs.js';
import { hasAnyAffordableJump } from '../../systems/travel.js';
import {
  LONG_RANGE_SCAN_CHARGE_COST, DRILL_OXYGEN_DRAW, CLEAN_SCAN_CHARGE_REFUND, CLEAN_SCAN_HYDROGEN,
} from '../../data/constants.js';
import { openTuner } from '../tuner.js';
import { showSpecimen, showOrigin, showEvent } from '../moments.js';
import {
  playScanCue, playJumpCue, playWarpSwell, playHarvestCue, playDrillCue, playCollapseCue, playDistressCue, playStinger,
} from '../../audio/audioManager.js';
import { vibrateForTier } from '../../audio/hapticsManager.js';
import { toast, clearToasts } from '../components/toast.js';

const HAZARD_TEXT = {
  'solar-flare': 'Solar flares: surveys from here reach 40% less far.',
  'radiation-zone': 'Radiation: scanning here costs 75% more charge.',
  'asteroid-field': 'Asteroids: jumping here costs 40% more fuel.',
};
const QUALITY_TEXT = { rough: 'Rough scan', good: 'Good scan', clean: 'Clean scan' };

const isGas = (planet) => planet.class === 'gas-giant' || planet.class === 'ice-giant';
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// --- Gauges ---

function gauge(save, key) {
  const v = getAmount(save, key);
  const cap = capFor(save, key);
  const f = Math.max(0, Math.min(1, v / cap));
  const R = 19;
  const arc = 2 * Math.PI * R * 0.75;
  const level = f <= 0.12 ? 'critical' : f < 0.3 ? 'low' : '';
  return el('div', { className: `gauge res-${key} ${level}`, title: `${key}: ${v.toFixed(0)} of ${cap}` }, [
    el('span', {
      className: 'dial',
      html: `<svg viewBox="0 0 48 48" aria-hidden="true"><g transform="rotate(135 24 24)" fill="none" stroke-linecap="round"><circle cx="24" cy="24" r="${R}" class="track" stroke-dasharray="${arc} 999"/><circle cx="24" cy="24" r="${R}" class="fill" stroke-dasharray="${(arc * f).toFixed(1)} 999" ${f < 0.01 ? 'opacity="0"' : ''}/></g></svg>${icon(key, 17)}`,
    }),
    el('b', { text: String(Math.round(v)) }),
    el('span', { className: 'sr', text: ` ${key}` }),
  ]);
}

const USES = {
  ore: 'The refinery turns ore into fuel, about 3 a cycle.',
  ice: 'Electrolysis turns ice into oxygen, plus a little hydrogen.',
  water: 'Hydroponics turns water into food and some oxygen.',
  hydrogen: 'Hydrogen pays for ship upgrades.',
};
const SAFE_RISK = 0.2;

function questStrip(gs, stage) {
  const all = allProgress(gs.save, gs.baseSeedInt);
  const q = all[0];
  let label = `${q.count} of ${q.needed} bearings to the Origin`;
  if (q.pinpointed) {
    const d = distanceLy(gs.currentSystem().pos, getSystem(gs.baseSeedInt, gs.originId()).pos);
    label = d < 0.5 ? 'You are at the Origin' : `Origin found on chart, ${d.toFixed(0)} ly away`;
  }
  if (q.found) label = 'Origin sampled';
  const side = all.slice(1).filter((f) => f.count || f.found);
  return el('button', {
    className: `quest${q.pinpointed ? ' hot' : ''}`,
    type: 'button',
    onClick: () => dialog((close) => [
      el('h2', { text: 'Find the Origin' }),
      para('Every carbon-based species here, DNA or RNA, descends from one world. Find it to complete your chart.'),
      para('Sample life to draw a bearing: a cone on your chart that always contains the Origin of that kind of life. Advanced life, RNA life and hand-tuned scans give narrower cones. Where three cones cross, you will find it.'),
      para('Silicon, mirror and polymer life did not come from there. Each began somewhere else, usually far away, and two of their bearings are enough to find it. Their cones have their own colours. These hunts are optional and worth a big bonus.'),
      el('dl', { className: 'facts' }, all.map((f) => fact(LIFE_NAMES[f.family], f.found ? 'Found' : f.pinpointed ? 'On your chart' : `${f.count} of ${f.needed} bearings`))),
      el('div', { className: 'actions' }, [
        button('Show me the bearings', () => { close(); gs.focus('galaxy'); stage.overview(); }),
        button('Got it', close, { kind: 'primary' }),
      ]),
    ]),
  }, [
    el('span', { className: 'pips' }, Array.from({ length: q.needed }, (_, i) => el('i', { className: i < q.count ? 'on' : '' }))),
    el('span', { text: label }),
    ...side.map((f) => el('span', { className: `side-pips fam-${f.family}`, title: `${LIFE_NAMES[f.family]}: ${f.found ? 'found' : `${f.count} of ${f.needed}`}` }, Array.from({ length: f.needed }, (_, i) => el('i', { className: f.found || i < f.count ? 'on' : '' })))),
  ]);
}
const LIFE_NAMES = {
  carbon: 'Carbon life', silicon: 'Silicon life', mirror: 'Mirror life', polymer: 'Polymer life',
};

// --- Alerts ---

function alertFor(gs) {
  const { save } = gs;
  if (save.lifeSupportCountdown !== null) {
    const what = save.resources.oxygen <= 0 ? 'oxygen' : 'food';
    const fix = what === 'oxygen' ? 'ice or water' : 'water';
    return { bad: true, text: `Out of ${what}. ${plural(save.lifeSupportCountdown, 'cycle')} left. Drill ${fix}, or drift if there is some in the hold.` };
  }
  if (save.stranded) {
    const left = gs.beaconMax() - save.distressBeaconsUsed;
    if (getAmount(save, 'ore') > 0.5) return { text: 'Not enough fuel to jump. Drift a cycle and the refinery will turn your ore into fuel.', act: 'drift' };
    if (left > 0) return { bad: true, text: `Not enough fuel to jump. ${plural(left, 'distress beacon')} left.`, act: 'beacon' };
    return { bad: true, text: 'Not enough fuel to jump, and no beacons left. Look for ore here.' };
  }
  if (save.moduleDisabled) return { text: `Your ${save.moduleDisabled.key} is offline for ${plural(save.moduleDisabled.cyclesLeft, 'more cycle')}.` };
  return null;
}

// --- The dock's four faces ---

export function render(gs, stage, root) {
  const { save } = gs;
  let locked = false; // while something is animating

  const hud = el('div', { className: 'hud' });
  const dock = el('aside', { className: 'dock' });
  const zoom = el('div', { className: 'zoom', role: 'group', 'aria-label': 'Zoom' }, [
    iconOnly('plus', 'Zoom in', () => stage.zoomStep(1.7)),
    iconOnly('minus', 'Zoom out', () => stage.zoomStep(1 / 1.7)),
    iconOnly('currentSystem', 'Back to your ship', () => { if (gs.view !== 'planet') stage.recentre(); else gs.focus('system'); }),
    iconOnly('galaxy', 'Whole galaxy', () => { gs.focus('galaxy'); stage.wholeGalaxy(); }),
  ]);
  let lastHaul = null;
  root.replaceChildren(hud, zoom, dock);

  const again = () => { if (gs.screen === 'FLIGHT') draw(); };
  /** Plays an animation with controls off, then continues. */
  const during = (start, after) => {
    locked = true;
    root.classList.add('busy');
    start(() => {
      locked = false;
      root.classList.remove('busy');
      if (gs.screen === 'FLIGHT') after?.();
      again();
    });
    again();
  };

  function drawHud() {
    const offers = pendingOffers(save);
    if (gs.offersAnnounced === undefined) gs.offersAnnounced = offers;
    gs.offersAnnounced = Math.min(gs.offersAnnounced, offers);
    hud.replaceChildren(...[
      el('div', { className: 'gauges' }, ['fuel', 'charge', 'oxygen', 'food'].map((k) => gauge(save, k))),
      questStrip(gs, stage),
      offers ? el('button', { className: 'upgrade-pill', type: 'button', 'aria-label': offers > 1 ? `${offers} upgrades ready` : 'Upgrade ready', onClick: () => gs.show('SHIP') }, [el('span', { html: icon('settings', 16) }), el('span', { className: 'pill-long', text: offers > 1 ? `${offers} upgrades ready` : 'Upgrade ready' }), el('span', { className: 'pill-short', text: String(offers) })]) : null,
      el('nav', { className: 'tools' }, [
        iconOnly('ship', offers ? 'Ship: upgrade ready' : 'Ship', () => gs.show('SHIP'), { badge: offers > 0 }),
        iconOnly('codex', 'Codex', () => gs.show('CODEX'), { className: 'desk' }),
        iconOnly('journal', 'Journal', () => gs.show('JOURNAL'), { className: 'desk' }),
        iconOnly('menu', 'Menu', () => gs.show('PAUSED')),
      ]),
    ].filter(Boolean));
  }

  function survey() {
    const r = gs.survey();
    if (!r.ok) return;
    playScanCue();
    if (save.gameOver) return;
    during((done) => stage.survey(r.ids, r.range, done));
  }

  function scan(opts) {
    const r = gs.scan(opts);
    if (!r.ok) return;
    playScanCue();
    if (save.gameOver) return;
    during((done) => stage.scan(done), () => {
      if (r.quality === 'clean' && !r.auto) toast({ tier: 'notable', title: r.streak > 1 ? `Clean signal, ${r.streak} in a row` : 'Clean signal', body: `${CLEAN_SCAN_CHARGE_REFUND} charge and ${CLEAN_SCAN_HYDROGEN} hydrogen back, richer deposits, sharper bearings`, iconName: 'scan' });
      else if (r.quality === 'good' && !r.auto) toast({ tier: 'minor', title: 'Good signal', body: 'Bearings from here will be sharper', iconName: 'scan' });
      for (const f of r.finds) toast({ tier: f.rare ? 'notable' : 'minor', title: f.label, body: 'New in your codex', iconName: f.track === 'stellar' ? 'star' : 'planet' });
      if (r.life) toast({ tier: 'rare', title: r.life === 1 ? 'Life signs' : `Life signs on ${r.life} worlds`, body: 'Look for the green mark', iconName: 'dna' });
      if (r.wormhole) toast({ tier: 'rare', title: 'Wormhole', body: 'At the edge of the system', iconName: 'wormhole' });
      if (r.finds.length || r.life) { playStinger(r.life ? 'rare' : 'minor'); vibrateForTier(r.life ? 'rare' : 'minor'); }
    });
  }

  function jump(id, viaWormhole) {
    const r = gs.jump(id, { viaWormhole });
    if (!r.ok) return;
    if (save.gameOver) return;
    playJumpCue();
    playWarpSwell();
    root.classList.add('warping');
    clearToasts();
    during((done) => stage.jump(r.fromPos, r.target, { onArrive: () => { root.classList.remove('warping'); again(); }, onDone: done }), () => {
      root.classList.remove('warping');
      if (r.target.isOrigin) toast({ tier: 'rare', title: 'This is it', body: 'Every bearing ends here', iconName: 'lineage' });
      if (save.pendingEvent) showEvent(gs, again);
      const offers = pendingOffers(save);
      if (offers > (gs.offersAnnounced || 0)) {
        toast({ tier: 'rare', title: 'Upgrade ready', body: 'Three refits to choose from. Tap the gold button up top.', iconName: 'settings' });
        playStinger('notable');
      }
      gs.offersAnnounced = offers;
    });
  }

  function sample(planet) {
    const { life } = planet;
    during((done) => stage.sample(life, done), () => {
      const r = gs.sample(planet);
      if (!r.ok) return;
      playStinger(r.origin ? 'landmark' : 'rare');
      vibrateForTier(r.origin ? 'landmark' : 'rare');
      if (r.origin && r.family === 'carbon') showOrigin(gs, r); else showSpecimen(r, again);
    });
  }

  function drill(planet, next) {
    playDrillCue(gs.drillPreview(planet).pass);
    during((done) => stage.drill(done), () => {
      const r = gs.drillPass(planet);
      if (r.ok && !r.collapsed && !save.gameOver) next?.();
      if (r.collapsed) {
        playCollapseCue();
        vibrateForTier('landmark');
        const list = (map) => Object.entries(map).filter(([, v]) => v >= 0.5).map(([k, v]) => `${Math.round(v)} ${k}`).join(', ');
        lastHaul = { planetId: planet.id, hauled: r.hauled, lost: r.lost };
        during((done) => stage.collapse(r.lost, r.hauled, done), () => {
          toast({ tier: 'notable', title: isGas(planet) ? 'The scoop tore' : 'The shaft collapsed', body: `Lost ${list(r.lost) || 'nothing'}. Saved ${list(r.hauled) || 'nothing'}.`, iconName: 'distress' });
        });
      }
    });
  }

  /** Keeps drilling while the next pass is still fairly safe, then stops for the player to decide. */
  function drillSafe(planet) {
    const step = () => drill(planet, () => {
      const v = gs.drillPreview(planet);
      if (save.drill && !v.blocked && v.risk <= SAFE_RISK && gs.screen === 'FLIGHT' && gs.selectedPlanetId === planet.id) step();
    });
    step();
  }

  function haul() {
    const planetId = save.drill?.planetId;
    const r = gs.haulDrill();
    if (!r.ok) return;
    lastHaul = { planetId, hauled: r.hauled };
    during((done) => stage.haul(r.hauled, done));
    playHarvestCue();
    toast({ tier: 'minor', title: 'Hauled aboard', body: Object.entries(r.hauled).map(([k, v]) => `${Math.round(v)} ${k}`).join(', ') || 'Empty', iconName: 'cargo' });
    again();
  }

  const act = {
    drift: () => { gs.drift(); again(); },
    beacon: () => { if (gs.beacon().ok) { playDistressCue(); toast({ tier: 'notable', title: 'Help arrived', body: '+10 fuel', iconName: 'beacon' }); } again(); },
  };

  function alertNode() {
    const a = alertFor(gs);
    if (!a) return null;
    return el('div', { className: `alert${a.bad ? ' bad' : ''}` }, [
      para(a.text),
      a.act ? button(a.act === 'drift' ? 'Drift 1 cycle' : 'Send beacon', act[a.act], { kind: a.act === 'beacon' ? 'danger' : '', disabled: locked }) : null,
    ]);
  }

  const head = (title, sub, back) => el('div', { className: 'dock-head' }, [
    back ? iconOnly('back', back[0], back[1], { className: 'small' }) : null,
    el('div', {}, [el('h2', { text: title }), sub ? para(sub, 'dim') : null]),
  ]);

  function galaxyHome() {
    const sys = gs.currentSystem();
    const fresh = gs.unchartedNearby().length;
    const canSurvey = fresh > 0 && getAmount(save, 'charge') >= LONG_RANGE_SCAN_CHARGE_COST;
    const scanned = gs.isScanned();
    let hint;
    if (!scanned && fresh && save.stats.systemsVisited.length === 1) hint = 'Start here: enter the system and scan it.';
    else if (fresh) hint = `${plural(fresh, 'uncharted star')} in range.`;
    else if (!hasAnyAffordableJump(save, gs.baseSeedInt)) hint = '';
    else hint = 'Tap a star to plan a jump.';
    const enter = button('Enter system', () => gs.focus('system'), { kind: scanned ? '' : 'primary', iconName: 'closeScan' });
    const look = button('Survey', survey, {
      kind: scanned && canSurvey ? 'primary' : '', iconName: 'scan', disabled: !canSurvey || locked, note: amounts({ charge: -LONG_RANGE_SCAN_CHARGE_COST }),
    });
    return [head(sys.name, hint), alertNode(), el('div', { className: 'actions' }, [enter, look])];
  }

  function targetCard() {
    const id = gs.selectedSystemId;
    const sys = getSystem(gs.baseSeedInt, id);
    const known = save.discoveries[id];
    const p = gs.previewJump(id);
    const visited = save.stats.systemsVisited.includes(id);
    const origin = knownOrigins(save, gs.baseSeedInt).find((o) => o.id === id);
    const isOrigin = !!origin;
    let sub = known ? `${sys.star.label}, ${plural(sys.planets.length, 'planet')}` : 'Uncharted. Survey first to see what is there.';
    if (isOrigin) sub = origin.family === 'carbon' ? 'Every bearing crosses here.' : `Where ${LIFE_NAMES[origin.family].toLowerCase()} began.`;
    const facts = [fact('Distance', `${p.distance.toFixed(1)} ly`), fact('Jump costs', amounts({ fuel: -p.cost.fuel, oxygen: -p.cost.oxygen, food: -p.cost.food }))];
    if (p.canAfford) facts.push(fact('Fuel after', `${Math.round(p.fuelAfter)} of ${capFor(save, 'fuel')}`));
    const left = known?.tier === 'close' ? sys.planets.filter((q) => Object.keys(q.minerals).length && !save.sealedSites[q.id]) : [];
    if (left.length) {
      const kinds = [...new Set(left.flatMap((q) => Object.keys(q.minerals)))];
      facts.push(fact('Left to drill', kinds.map((m) => (room(m) < 0.5 ? `${m} (hold full)` : m)).join(', ')));
    }
    return [
      head(known || isOrigin ? sys.name : 'Unknown star', sub, ['Clear', () => gs.focus('galaxy')]),
      known && sys.hazard && !save.upgrades.includes('plating') ? para(HAZARD_TEXT[sys.hazard.type], 'warn') : null,
      el('dl', { className: 'facts' }, facts),
      p.canAfford ? null : para('Not enough fuel for this jump.', 'bad'),
      el('div', { className: 'actions' }, [button(visited ? 'Jump back' : 'Jump', () => jump(id, false), { kind: 'primary', iconName: 'rocket', disabled: !p.canAfford || locked })]),
    ];
  }

  /** How much more of a mineral the hold can take, after what is in the hopper. */
  const room = (m) => capFor(save, m) - getAmount(save, m) - (save.drill?.hopper?.[m] || 0);

  function planetRow(sys, planet) {
    const scanned = gs.isScanned();
    const tags = [];
    let spent = false;
    if (scanned) {
      const liveSample = gs.lifeVisible(planet) && !save.sampledPlanets[planet.id];
      if (gs.lifeVisible(planet)) tags.push(el('i', { className: save.sampledPlanets[planet.id] ? 'tag life done' : 'tag life', text: save.sampledPlanets[planet.id] ? 'sampled' : 'life' }));
      if (save.sealedSites[planet.id]) tags.push(el('i', { className: 'tag done', text: 'worked' }));
      else {
        Object.keys(planet.minerals).forEach((m) => {
          const full = room(m) < 0.5;
          tags.push(el('i', { className: `tag res-${m}${full ? ' full' : ''}`, title: full ? `${m}: hold full` : m, html: icon(m, 13) }));
        });
        if (Object.keys(planet.minerals).length && !canDrill(save, planet) && save.drill?.planetId !== planet.id) tags.push(el('i', { className: 'tag done', text: 'hold full' }));
      }
      spent = !liveSample && (!Object.keys(planet.minerals).length || !canDrill(save, planet)) && save.drill?.planetId !== planet.id;
    }
    return el('button', { className: `planet-row${spent ? ' spent' : ''}`, type: 'button', onClick: () => gs.focus('planet', { planetId: planet.id }) }, [
      scanned ? el('img', { src: planetThumb(planet, gs.baseSeedInt), alt: '' }) : el('span', { className: 'unknown' }),
      el('span', { className: 'planet-name' }, [el('b', { text: String.fromCharCode(65 + planet.index) }), el('span', { text: scanned ? (planet.hotJupiter ? 'Hot Jupiter' : planet.label) : 'Unscanned' })]),
      el('span', { className: 'tags' }, tags),
    ]);
  }

  function systemCard() {
    const sys = gs.currentSystem();
    const st = starStats(sys.star);
    const quality = save.scanQuality[sys.id];
    const cost = gs.scanCost();
    const canScan = getAmount(save, 'charge') >= cost;
    const facts = [];
    if (st.temperatureK) facts.push(fact('Surface', `${st.temperatureK.toLocaleString('en')} K`));
    if (st.massSolar >= 0.01) facts.push(fact('Mass', `${st.massSolar} suns`));
    if (quality) facts.push(fact('Signal', QUALITY_TEXT[quality].replace(' scan', '')));
    const needScan = !quality || quality === 'rough';
    return [
      head(sys.name, sys.star.class === 'ROGUE' ? 'Rogue planet, no star of its own' : `${sys.star.label}, ${plural(sys.planets.length, 'planet')}`, ['Back to chart', () => gs.focus('galaxy')]),
      alertNode(),
      sys.hazard && !save.upgrades.includes('plating') ? para(HAZARD_TEXT[sys.hazard.type], 'warn') : null,
      el('dl', { className: 'facts' }, facts),
      quality === 'rough' ? para('Something is still hidden in the static.', 'warn') : null,
      !quality && sys.planets.length ? para('Scan to learn what these worlds are made of, and whether anything lives here.')
        : sys.planets.length ? el('div', { className: 'planet-list' }, sys.planets.map((p) => planetRow(sys, p))) : para(sys.star.class === 'ROGUE' ? 'It drifts alone. Nothing to land on.' : 'No planets here, just the star.', 'dim'),
      gs.wormholeKnownHere() ? wormholeRow(sys) : null,
      el('div', { className: 'actions' }, [
        needScan ? button(quality ? 'Scan again' : 'Scan system', () => openTuner(gs, scan), {
          kind: 'primary', iconName: 'closeScan', disabled: !canScan || locked, note: amounts({ charge: -cost }), title: canScan ? '' : 'Not enough charge. Drift and the reactor will make more.',
        }) : button('Back to chart', () => gs.focus('galaxy'), { kind: 'primary', iconName: 'map' }),
      ]),
      needScan && !canScan ? para('Not enough charge. Drifting lets the reactor make more from fuel.', 'warn') : null,
      needScan && !canScan ? button('Drift 1 cycle', act.drift, { disabled: locked, note: amounts({ oxygen: -1, food: -1 }) }) : null,
    ];
  }

  function wormholeRow(sys) {
    const target = getSystem(gs.baseSeedInt, sys.wormholeTo);
    const p = gs.previewJump(target.id, { viaWormhole: true });
    return el('div', { className: 'wormhole-row' }, [
      el('div', {}, [el('b', { text: 'Wormhole' }), para(`Comes out ${p.distance.toFixed(0)} ly away, at ${target.name}.`, 'dim')]),
      button('Cross', () => jump(target.id, true), { disabled: !p.canAfford || locked, note: amounts({ fuel: -p.cost.fuel }) }),
    ]);
  }

  function planetCard() {
    const sys = gs.currentSystem();
    const planet = gs.selectedPlanet();
    const scanned = gs.isScanned();
    const name = planetDesignation(sys.name, planet.index);
    const back = ['Back to system', () => gs.focus('system')];
    if (!scanned) {
      return [
        head(name, 'Unscanned', back),
        para('Too much static to make anything out. Scan the system first.'),
        el('div', { className: 'actions' }, [button('Scan system', () => { gs.focus('system'); openTuner(gs, scan); }, {
          kind: 'primary', iconName: 'closeScan', disabled: locked || getAmount(save, 'charge') < gs.scanCost(), note: amounts({ charge: -gs.scanCost() }),
        })]),
      ];
    }
    const st = planetStats(planet);
    const out = [
      head(name, planet.isOriginWorld ? planet.label : `${planet.hotJupiter ? 'Hot Jupiter' : planet.label}${planet.binaryCompanion ? ', one of a pair' : ''}${planet.moonCount ? `, ${plural(planet.moonCount, 'moon')}` : ''}`, back),
      alertNode(),
      el('dl', { className: 'facts' }, [fact('Surface', `${st.surfaceTempK.toLocaleString('en')} K`), fact('Size', `${st.radiusEarth} Earths`)]),
    ];
    if (gs.lifeVisible(planet)) {
      out.push(save.sampledPlanets[planet.id]
        ? el('div', { className: 'life-row done' }, [el('b', { text: planet.life.speciesName }), para('Sampled', 'dim')])
        : el('div', { className: 'life-row' }, [
          el('div', {}, [el('b', { text: planet.isOriginWorld ? 'It was here all along' : 'Something lives here' }), para(planet.isOriginWorld ? 'One sample ends this search.' : 'A sample gives a bearing to where its kind began.', 'dim')]),
          button('Take sample', () => sample(planet), { kind: 'life', iconName: 'dna', disabled: locked }),
        ]));
    } else if (save.scanQuality[sys.id] === 'rough') out.push(para('A better scan might show whether anything lives here.', 'dim'));
    if (lastHaul?.planetId === planet.id) out.push(haulReport(planet));
    out.push(...drillCard(planet));
    return out;
  }

  /** What the last haul from this planet was for, and where to go next. */
  function haulReport(planet) {
    const kinds = Object.keys(lastHaul.hauled);
    const sys = gs.currentSystem();
    const next = sys.planets.find((q) => q.id !== planet.id && canDrill(save, q));
    return el('div', { className: 'haul-report' }, [
      lastHaul.lost ? el('p', {}, [el('b', { className: 'bad', text: 'Lost in the collapse ' }), amounts(Object.fromEntries(Object.entries(lastHaul.lost).map(([k, v]) => [k, -v])))]) : null,
      kinds.length ? el('p', {}, [el('b', { text: lastHaul.lost ? 'Saved ' : 'Hauled aboard ' }), amounts(lastHaul.hauled)]) : para('Nothing came up.', 'dim'),
      ...kinds.map((m) => para(USES[m], 'dim')),
      next ? button(`Next: ${String.fromCharCode(65 + next.index)}, ${Object.keys(next.minerals).filter((m) => room(m) >= 0.5).join(' and ')}`, () => gs.focus('planet', { planetId: next.id }), { kind: 'quiet', iconName: 'planet' }) : para('Nothing else here has anything your hold can take.', 'fine'),
    ]);
  }

  function drillCard(planet) {
    if (!Object.keys(planet.minerals).length) return [para('No deposits here.', 'dim')];
    const gas = isGas(planet);
    const v = gs.drillPreview(planet);
    const active = save.drill?.planetId === planet.id;
    if (v.blocked && !active) {
      const full = Object.keys(v.left).filter((m) => room(m) < 0.5);
      return [para(v.blocked, 'dim'), full.length && !save.sealedSites[planet.id] ? para(`Use some ${full.join(' and ')} first: ${full.map((m) => USES[m].toLowerCase()).join(' ')}`, 'fine') : null].filter(Boolean);
    }
    const out = [];
    out.push(el('div', { className: 'deposits' }, Object.entries(planet.minerals).map(([m, total]) => {
      const inHopper = v.hopper[m] || 0;
      const left = v.left[m] || 0;
      const space = room(m);
      return el('div', { className: `deposit res-${m}` }, [
        el('span', { className: 'deposit-name' }, [el('span', { html: icon(m, 15) }), el('span', { text: m })]),
        el('span', { className: 'bar' }, [el('i', { className: 'left', style: `width:${(left / total) * 100}%` }), el('i', { className: 'hopper', style: `width:${(inHopper / total) * 100}%` })]),
        el('span', { className: 'num', text: `${Math.round(left)}` }),
        el('span', { className: `space${space < 0.5 ? ' full' : ''}`, text: space < 0.5 ? 'hold full' : `room ${Math.floor(space)}` }),
      ]);
    })));
    if (active) out.push(el('p', { className: 'hopper-line' }, [el('span', { text: 'In the hopper, not yours until hauled: ' }), amounts(v.hopper, { plain: true })]));
    const pct = Math.round(v.risk * 100);
    if (!v.blocked) {
      out.push(el('div', { className: 'risk' }, [
        el('span', { text: pct === 0 ? 'Next pass is safe' : `Next pass: ${pct}% chance ${gas ? 'the scoop tears' : 'the shaft collapses'}` }),
        el('span', { className: 'risk-bar' }, [el('i', { style: `width:${Math.max(2, pct)}%`, className: pct >= 28 ? 'high' : pct >= 14 ? 'mid' : '' })]),
      ]));
    } else out.push(para(v.blocked, 'warn'));
    const verb = gas ? 'Skim' : 'Drill';
    const deeper = button(active ? `${verb} again` : `Start ${gas ? 'skimming' : 'drilling'}`, () => drill(planet), {
      kind: !active || pct < 28 ? 'primary' : '', iconName: 'harvest', disabled: locked, note: amounts({ ...v.gain, oxygen: -DRILL_OXYGEN_DRAW }),
    });
    const haulBtn = active ? button('Haul it up', haul, { kind: v.blocked || pct >= 28 ? 'primary' : '', iconName: 'cargo', disabled: locked, note: amounts(v.hopper) }) : null;
    // The safe choice sits first once the gamble turns risky.
    out.push(el('div', { className: 'actions drill-actions' }, (pct >= 28 ? [haulBtn, v.blocked ? null : deeper] : [v.blocked ? null : deeper, haulBtn]).filter(Boolean)));
    if (!v.blocked && v.risk <= SAFE_RISK) out.push(button(`${verb} safe passes`, () => drillSafe(planet), { kind: 'quiet', disabled: locked, note: 'stops at 20% risk' }));
    if (!active) out.push(para(gas ? 'One session per planet. A torn scoop spills most of the hopper.' : 'One session per planet. A collapse spills most of the hopper.', 'fine'));
    return out;
  }

  function draw() {
    drawHud();
    let content;
    if (gs.view === 'planet' && gs.selectedPlanet()) content = planetCard();
    else if (gs.view === 'system') content = systemCard();
    else if (gs.selectedSystemId) content = targetCard();
    else content = galaxyHome();
    const scroll = dock.dataset.face === gs.view + gs.selectedPlanetId ? dock.scrollTop : 0;
    dock.dataset.face = gs.view + gs.selectedPlanetId;
    dock.replaceChildren(...content.filter(Boolean));
    dock.scrollTop = scroll;
    fit();
  }

  /** Tells the stage how much of the window the panels cover. */
  function fit() {
    const d = dock.getBoundingClientRect();
    const h = hud.getBoundingClientRect();
    const side = d.left > 60; // a column beside the scene, or a sheet under it
    stage.setInsets(side
      ? { l: 0, r: window.innerWidth - d.left, t: Math.min(70, window.innerHeight * 0.16), b: 10 }
      : { l: 0, r: 0, t: h.bottom, b: window.innerHeight - d.top });
    zoom.style.bottom = side ? '' : `${Math.round(window.innerHeight - d.top + 12)}px`;
    zoom.classList.toggle('beside', side);
  }

  draw();
  if (save.pendingEvent && !document.querySelector('.event-dialog')) setTimeout(() => { if (gs.screen === 'FLIGHT' && !stage.busy() && !document.querySelector('.event-dialog')) showEvent(gs, again); }, 600);
  return { draw: again, fit, isLocked: () => locked, moveTo: (id) => jump(id, false) };
}
