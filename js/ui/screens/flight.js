// The flying interface: gauges and quest up top, one dock that always holds
// the next sensible actions for whatever the camera is looking at.
import { el } from '../components/dom.js';
import { icon, badge } from '../components/icons.js';
import {
  button, iconOnly, amounts, para, fact, dialog, confirm,
} from '../components/kit.js';
import { getAmount, capFor } from '../../systems/resources.js';
import { pendingOffers } from '../../systems/upgrades.js';
import {
  originProgress, knownOrigins, allProgress, fitOf, originsFound, planetsCounted,
} from '../../systems/origin.js';
import { CLUES } from '../../systems/clues.js';
import { commissionDef } from '../../systems/commissions.js';
import { SLINGSHOT_TEXT } from '../../data/starActions.js';
import { helpButton } from '../help.js';
import { coachCard, coachStep, markTarget } from '../tutorial.js';
import { canDrill } from '../../systems/drill.js';
import { getSystem, distanceLy } from '../../procgen/galaxy.js';
import { planetDesignation } from '../../procgen/names.js';
import { starStats, planetStats } from '../../procgen/stats.js';
import { planetThumb } from '../../render/thumbs.js';
import { hasAnyAffordableJump } from '../../systems/travel.js';
import {
  LONG_RANGE_SCAN_CHARGE_COST, DRILL_OXYGEN_DRAW, CLEAN_SCAN_CHARGE_REFUND, CLEAN_SCAN_HYDROGEN,
  ORIGIN_MAX_FROM_START_LY, BURN_HYDROGEN_COST, BURN_HYDROGEN_FUEL, THIN_RESERVE, LIFE_SUPPORT_COUNTDOWN_CYCLES,
} from '../../data/constants.js';
import { openTuner } from '../tuner.js';
import {
  showSpecimen, showOrigin, showEvent, stillOut,
} from '../moments.js';
import { shrugsOff } from '../../systems/hazards.js';
import { QUESTION, FRAGMENTS, WHEREABOUTS } from '../../data/question.js';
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

/** Two or three numbers on one line, where a table would push the useful part off a phone. */
const statLine = (pairs) => (pairs.length ? el('dl', { className: 'statline' }, pairs.map(([k, v]) => el('div', {}, [el('dt', { text: k }), el('dd', {}, [v])]))) : null);

const touch = () => window.matchMedia('(pointer: coarse)').matches;
// How far up the phone sheet is pulled. Kept for the session, whatever it shows.
const SHEET = ['peek', 'half', 'full'];
let sheet = 'half';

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
  hydrogen: 'Hydrogen pays for upgrades and repairs, and burns as fuel in a pinch.',
};

/** The hold at a glance, under the tanks. Opens the ship page. */
function holdStrip(gs) {
  const { save } = gs;
  const list = ['ore', 'ice', 'water', 'hydrogen'];
  return el('button', {
    type: 'button', className: 'hold-strip', title: 'In the hold', 'aria-label': `In the hold: ${list.map((k) => `${Math.round(getAmount(save, k))} ${k}`).join(', ')}`, onClick: () => gs.show('SHIP'),
  }, list.map((k) => {
    const v = getAmount(save, k);
    return el('span', { className: `hold res-${k}${v < 0.5 ? ' none' : ''}` }, [
      el('span', { html: badge(k, 18) }), el('b', { text: String(Math.round(v)) }),
      el('i', { style: `--f:${Math.min(1, v / capFor(save, k))}` }),
    ]);
  }));
}

/** Choosing a commission: three on offer, none required. */
function commissionDialog(gs, onDone) {
  dialog((close) => [
    el('h2', { text: 'Take a commission?' }),
    para('An extra goal for this run, worth 150 points. You can pick one before your first jump, or fly without.', 'dim'),
    el('div', { className: 'event-choices' }, gs.commissionOffer().map((c) => button(c.label, () => { gs.takeCommission(c.key); close(); onDone(); }, { note: c.text }))),
    el('div', { className: 'actions' }, [button('Not this time', close, { kind: 'quiet' })]),
  ], { className: 'commissions' });
}

function commissionFact(save) {
  if (!save.commission) return null;
  const def = commissionDef(save.commission.key);
  const { state } = save.commission;
  const p = def.progress?.(save);
  const value = state === 'done' ? 'Complete' : state === 'failed' ? 'Lost' : p ? `${Math.min(p[0], p[1])} of ${p[1]}` : 'On track';
  return el('div', { className: `commission ${state}` }, [el('b', { text: def.label }), el('span', { className: 'dim', text: def.text }), el('span', { className: 'num', text: value })]);
}
const SAFE_RISK = 0.2;

function questStrip(gs, stage) {
  const all = allProgress(gs.save, gs.baseSeedInt);
  const q = all[0];
  let label = `${q.count} of ${q.needed} bearings to the Origin`;
  if (q.deduce) label = q.bearings ? `${plural(q.left, 'star')} could be the Origin` : 'Find life to take a bearing';
  if (q.pinpointed) {
    const d = distanceLy(gs.currentSystem().pos, getSystem(gs.baseSeedInt, gs.originId()).pos);
    label = d < 0.5 ? 'You are at the Origin' : `Origin on your map, ${d.toFixed(0)} ly away`;
  }
  const found = originsFound(gs.save).length;
  // phones get the number and one word
  let short = q.deduce ? (q.bearings ? `${plural(q.left, 'star')} left` : 'Find life') : `${q.count} of ${q.needed} bearings`;
  if (q.pinpointed) short = label === 'You are at the Origin' ? 'At the Origin' : `Origin ${distanceLy(gs.currentSystem().pos, getSystem(gs.baseSeedInt, gs.originId()).pos).toFixed(0)} ly`;
  if (q.found) short = `${found} of 4 Origins`;
  if (q.found) label = found === 4 ? 'All four Origins found' : `${found} of 4 Origins found`;
  const side = all.slice(1).filter((f) => f.count || f.found);
  return el('button', {
    className: `quest${q.pinpointed ? ' hot' : ''}`,
    type: 'button',
    'aria-label': label,
    onClick: () => dialog((close) => (found ? [
      el('div', { className: 'title-row' }, [el('h2', { text: found === 4 ? 'All four, found' : QUESTION }), helpButton('others')]),
      ...FRAGMENTS.slice(0, found).map((t) => para(t)),
      found < 4 ? el('h3', { text: 'Still out there' }) : para('Four beginnings, one hand. Send the map home from the menu whenever you are ready.', 'good'),
      found < 4 ? stillOut(gs) : null,
      q.found ? null : para(q.deduce ? `The carbon Origin, the one that wins the run, circles a living star with exactly three planets, within ${ORIGIN_MAX_FROM_START_LY} light-years of where you set out.` : 'The carbon Origin is the one that wins the run.', 'dim'),
      found < 4 && gs.save.rules >= 4 ? para('The old roads start at every Origin you have found.', 'fine') : null,
      commissionFact(gs.save),
      el('div', { className: 'actions' }, [
        found < 4 ? button('Show me the bearings', () => { close(); gs.focus('galaxy'); stage.wholeGalaxy(); }) : null,
        button('Got it', close, { kind: 'primary' }),
      ].filter(Boolean)),
    ] : [
      el('div', { className: 'title-row' }, [el('h2', { text: 'Find the Origin' }), helpButton('goal')]),
      para('Every carbon-based species here, DNA or RNA, descends from one world. Find it to complete your map.'),
      ...(q.deduce ? [
        para('Each sample draws a wedge that always contains it. Diamonds on the map are the stars that still fit. Survey them, scan them, and take more samples until one is left.'),
        el('ul', { className: 'help-facts' }, [
          el('li', { text: 'It circles a living star.' }), el('li', { text: 'It has exactly three planets.' }), el('li', { text: `It is within ${ORIGIN_MAX_FROM_START_LY} light-years of where you set out.` }),
        ]),
      ] : [para('Sample life to draw a bearing: a wedge on your map that always contains the Origin of that kind of life. Advanced life, RNA life and hand-tuned scans give narrower wedges. Three of them mark it.')]),
      el('dl', { className: 'facts' }, all.map((f) => fact(LIFE_NAMES[f.family], f.found ? 'Found' : f.pinpointed ? 'On your map' : f.deduce ? (f.bearings ? `${plural(f.bearings, 'bearing')}, ${plural(f.left, 'star')} left` : 'No bearings yet') : `${f.count} of ${f.needed} bearings`))),
      para('Silicon, mirror and polymer life each began somewhere else. Two bearings mark the spot, and each is worth a big bonus.', 'fine'),
      commissionFact(gs.save),
      el('div', { className: 'actions' }, [
        button(q.deduce && q.bearings ? 'Show me the stars' : 'Show me the bearings', () => { close(); gs.focus('galaxy'); stage.showCandidates(); }),
        button('Got it', close, { kind: 'primary' }),
      ]),
    ])),
  }, [
    el('span', { className: 'pips' }, Array.from({ length: q.needed }, (_, i) => el('i', { className: i < q.count ? 'on' : '' }))),
    el('span', { className: 'long', text: label }), el('span', { className: 'short', text: short, 'aria-hidden': 'true' }),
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
    if (gs.canBurn()) return { text: 'Not enough fuel to jump. There is hydrogen in the hold, and it burns.', act: 'burn' };
    if (getAmount(save, 'ore') > 0.5) return { text: 'Not enough fuel to jump. Drift a cycle and the refinery will turn your ore into fuel.', act: 'drift' };
    if (left > 0) return { bad: true, text: `Not enough fuel to jump. ${plural(left, 'distress beacon')} left.`, act: 'beacon' };
    return { bad: true, text: 'Not enough fuel to jump, and no beacons left. Look for ore here.' };
  }
  if (save.moduleDisabled) return { text: `Your ${save.moduleDisabled.key} is offline for ${plural(save.moduleDisabled.cyclesLeft, 'more cycle')}.`, act: gs.canRepair() ? 'repair' : null };
  return null;
}

// --- The dock's four faces ---

export function render(gs, stage, root) {
  const { save } = gs;
  let locked = false; // while something is animating

  const hud = el('div', { className: 'hud' });
  // Name on top, actions at the bottom, and only what is between them scrolls.
  const top = el('div', { className: 'dock-top' });
  const body = el('div', { className: 'dock-body' });
  const foot = el('div', { className: 'dock-foot' });
  const grip = el('button', { type: 'button', className: 'grip', 'aria-label': 'Resize this panel' });
  const dock = el('aside', { className: 'dock' }, [top, body, foot]);
  const zoom = el('div', { className: 'zoom', role: 'group', 'aria-label': 'Zoom' }, [
    iconOnly('plus', 'Zoom in', () => stage.zoomStep(1.7), { className: 'by-mouse' }),
    iconOnly('minus', 'Zoom out', () => stage.zoomStep(1 / 1.7), { className: 'by-mouse' }),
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
      el('div', { className: 'stores' }, [
        el('div', { className: 'gauges' }, ['fuel', 'charge', 'oxygen', 'food'].map((k) => gauge(save, k))),
        holdStrip(gs),
      ]),
      questStrip(gs, stage),
      offers ? el('button', { className: 'upgrade-pill', type: 'button', 'aria-label': offers > 1 ? `${offers} upgrades ready` : 'Upgrade ready', onClick: () => gs.show('SHIP') }, [el('span', { html: icon('settings', 16) }), el('span', { className: 'pill-long', text: offers > 1 ? `${offers} upgrades ready` : 'Upgrade ready' }), el('span', { className: 'pill-short', text: String(offers) })]) : null,
      el('nav', { className: 'tools' }, [
        iconOnly('ship', offers ? 'Ship: upgrade ready' : 'Ship', () => gs.show('SHIP'), { badge: offers > 0 }),
        iconOnly('codex', 'Codex', () => gs.show('CODEX')),
        iconOnly('journal', 'Journal', () => gs.show('JOURNAL')),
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
      if (gs.currentSystem().originFamily && r.life) toast({ tier: 'rare', title: 'It is here', body: 'Every wedge, every sample, all of it points at this star', iconName: 'lineage' });
      else if (r.life) toast({ tier: 'rare', title: r.life === 1 ? 'Life signs' : `Life signs on ${r.life} worlds`, body: 'Look for the green mark', iconName: 'dna' });
      if (r.wormhole) toast({ tier: 'rare', title: 'Wormhole', body: 'At the edge of the system', iconName: 'wormhole' });
      if (r.finds.length || r.life) { playStinger(r.life ? 'rare' : 'minor'); vibrateForTier(r.life ? 'rare' : 'minor'); }
    });
  }

  /** What the ship would arrive with, and a word about it when that is not much. */
  function arrivalOf(cost) {
    const tanks = gs.arrivalAfter(cost);
    const low = ['oxygen', 'food'].filter((k) => tanks[k] < THIN_RESERVE).sort((a, b) => tanks[a] - tanks[b])[0];
    const out = !!low && tanks[low] <= 0;
    const makes = low === 'food' ? 'water' : 'ice or water';
    const text = !low ? null : out
      ? `You would arrive with no ${low}, and ${LIFE_SUPPORT_COUNTDOWN_CYCLES} cycles to find some ${makes}.`
      : `You would arrive with only ${Math.max(1, Math.round(tanks[low]))} ${low} left.`;
    return { tanks, out, text };
  }
  /** Jumps, but asks first when the tanks would run dry on the way. */
  function tryJump(cost, go) {
    const { out, text } = arrivalOf(cost);
    if (out && save.lifeSupportCountdown === null) confirm('Jump on empty?', text, 'Jump anyway', go); else go();
  }

  function jump(id, viaWormhole, road = null) {
    const r = road ? gs.takeRoad(road) : gs.jump(id, { viaWormhole });
    if (!r.ok) return;
    if (save.gameOver) return;
    playJumpCue();
    playWarpSwell();
    root.classList.add('warping');
    clearToasts();
    during((done) => stage.jump(r.fromPos, r.target, { onArrive: () => { root.classList.remove('warping'); again(); }, onDone: done }), () => {
      root.classList.remove('warping');
      if (r.target.originFamily && !r.revisit && knownOrigins(save, gs.baseSeedInt).some((o) => o.family === r.target.originFamily)) toast({ tier: 'rare', title: 'This is it', body: 'Every bearing ends here', iconName: 'lineage' });
      for (const f of r.finds) toast({ tier: f.rare ? 'notable' : 'minor', title: f.label, body: 'New in your codex', iconName: 'star' });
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
      if (r.origin) showOrigin(gs, r, again); else showSpecimen(r, again);
    });
  }

  function drill(planet, next) {
    playDrillCue(gs.drillPreview(planet).pass);
    during((done) => stage.drill(done), () => {
      const r = gs.drillPass(planet);
      if (r.vein) toast({ tier: 'notable', title: 'Rich vein', body: `${Object.entries(r.gain).map(([k, v]) => `${Math.round(v)} ${k}`).join(', ')} in one pass`, iconName: 'ore' });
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
      if (save.drill && !v.blocked && !v.vein && v.risk <= SAFE_RISK && gs.screen === 'FLIGHT' && gs.selectedPlanetId === planet.id) step();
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

  /** Every safe site in the system, in one go. */
  function fill() {
    const r = gs.fillHold();
    if (!r.ok || save.gameOver) return;
    const list = (map) => Object.entries(map).filter(([, v]) => v >= 0.5).map(([k, v]) => `${Math.round(v)} ${k}`).join(', ');
    during((done) => stage.gather(r.worked, r.hauled, done), () => {
      playHarvestCue();
      toast({ tier: r.collapses ? 'notable' : 'minor', title: r.collapses ? `Hold filled, with ${plural(r.collapses, 'shaft')} lost` : 'Hold filled', body: `${list(r.hauled) || 'Nothing'} from ${plural(r.sites, 'planet')}${r.collapses ? `. Lost ${list(r.lost)}` : ''}`, iconName: 'cargo' });
    });
    playDrillCue(1);
  }

  function useStar() {
    const r = gs.useStar();
    if (!r.ok) return;
    playStinger('notable');
    if (r.range) {
      const got = Object.entries(r.changes).map(([k, v]) => `+${Math.round(v)} ${k}`).join(', ');
      const say = () => toast({ tier: 'notable', title: r.ids.length ? `${plural(r.ids.length, 'new star')} on your map` : 'Cells topped up', body: got || 'Clear sky in every direction', iconName: 'scan' });
      if (!r.ids.length) { say(); again(); return; }
      playScanCue();
      gs.focus('galaxy');
      stage.recentre(r.range);
      during((done) => stage.survey(r.ids, r.range, done), say);
      return;
    }
    toast({ tier: 'notable', title: r.fix ? 'Bearings sharpened' : 'Worth the detour', body: r.fix ? 'Every wedge on your map just got narrower' : Object.entries(r.changes).map(([k, v]) => `${v > 0 ? '+' : '−'}${Math.round(Math.abs(v))} ${k}`).join(', '), iconName: 'star' });
    again();
  }

  const scanNow = () => { if (gs.view !== 'system') gs.focus('system'); openTuner(gs, scan); };

  const act = {
    burn: () => { if (gs.burnHydrogen().ok) { playHarvestCue(); toast({ tier: 'minor', title: 'Burned hydrogen', body: `+${BURN_HYDROGEN_FUEL} fuel`, iconName: 'fuel' }); } again(); },
    repair: () => { if (gs.repairModule().ok) { playStinger('minor'); toast({ tier: 'minor', title: 'Module repaired', iconName: 'settings' }); } again(); },
    drift: () => { gs.drift(); again(); },
    beacon: () => { if (gs.beacon().ok) { playDistressCue(); toast({ tier: 'notable', title: 'Help arrived', body: '+10 fuel', iconName: 'beacon' }); } again(); },
  };

  function alertNode() {
    const a = alertFor(gs);
    if (!a) return null;
    return el('div', { className: `alert${a.bad ? ' bad' : ''}` }, [
      para(a.text),
      a.act ? button({ drift: 'Drift 1 cycle', beacon: 'Send beacon', burn: 'Burn hydrogen', repair: 'Repair it now' }[a.act], act[a.act], {
        kind: a.act === 'beacon' ? 'danger' : '', disabled: locked, note: { burn: amounts({ hydrogen: -BURN_HYDROGEN_COST, fuel: BURN_HYDROGEN_FUEL }), repair: gs.repairCost() ? amounts({ hydrogen: -gs.repairCost() }) : 'free' }[a.act],
      }) : null,
    ]);
  }

  const head = (title, sub, back, extra = null) => el('div', { className: 'dock-head' }, [
    back ? backButton(back) : null,
    el('div', { className: 'dock-title' }, [el('h2', { text: title }), sub ? para(sub, 'dim') : null]),
    extra,
  ]);
  const backButton = ([label, go, key]) => { const b = iconOnly('back', label, go, { className: 'small' }); if (key) b.dataset.coach = key; return b; };
  const lit = (node, key) => { node.dataset.coach = key; return node; };

  /** What the survey picked up, as small labelled marks. */
  const clueRow = (id) => {
    const list = gs.clues(id);
    if (!list.length || gs.isScanned(id)) return null;
    return el('div', { className: 'clues' }, [
      ...list.map((c) => el('span', { className: `clue clue-${c}${CLUES[c].res ? ` res-${CLUES[c].res}` : ''}` }, [el('span', { html: icon(CLUES[c].iconName, 16) }), CLUES[c].label])),
      para(CLUES[list[0]].text, 'fine'),
    ]);
  };

  /** Whether a star could be the Origin, and why not. */
  const fitRow = (id) => {
    const q = originProgress(save, gs.baseSeedInt);
    if (!q.deduce || !q.bearings || q.pinpointed || q.found) return null;
    const fit = fitOf(save, gs.baseSeedInt, id);
    if (!fit.fits) return para(`Not the Origin. ${fit.reason}`, 'fine');
    return el('p', { className: 'fit' }, [el('i'), fit.sure ? 'Could be the Origin: right star, three planets, inside every wedge.' : 'Could be the Origin. A survey would show its star and planets.']);
  };

  function galaxyHome() {
    const sys = gs.currentSystem();
    const fresh = gs.unchartedNearby().length;
    const canSurvey = fresh > 0 && getAmount(save, 'charge') >= LONG_RANGE_SCAN_CHARGE_COST;
    const scanned = gs.isScanned();
    let hint;
    if (!scanned && fresh && save.stats.systemsVisited.length === 1) hint = 'Start here: scan the system you are in.';
    else if (fresh) hint = `${plural(fresh, 'uncharted star')} in range.`;
    else if (!hasAnyAffordableJump(save, gs.baseSeedInt)) hint = '';
    else hint = 'Tap a star to plan a jump.';
    const canScan = !scanned && sys.planets.length > 0 && getAmount(save, 'charge') >= gs.scanCost();
    const enter = button('Enter system', () => gs.focus('system'), { short: 'Enter', kind: scanned || canScan ? '' : 'primary', iconName: 'planet' });
    const listen = canScan ? lit(button('Scan system', scanNow, { short: 'Scan', kind: 'primary wide', iconName: 'closeScan', disabled: locked, note: amounts({ charge: -gs.scanCost() }) }), 'scan') : null;
    const look = button('Survey', survey, {
      kind: scanned && canSurvey ? 'primary' : '', iconName: 'scan', disabled: !canSurvey || locked, note: amounts({ charge: -LONG_RANGE_SCAN_CHARGE_COST }),
    });
    const step = coachStep(gs);
    const offer = gs.commissionOffer().length && (!step || step.n === 5);
    return [
      head(sys.name, hint), alertNode(),
      offer ? button('Take a commission', () => commissionDialog(gs, again), { kind: 'quiet slim', iconName: 'check', note: 'optional' }) : null,
      el('div', { className: 'actions trio' }, [listen, enter, lit(look, 'survey')].filter(Boolean)),
    ];
  }

  function targetCard() {
    const id = gs.selectedSystemId;
    const sys = getSystem(gs.baseSeedInt, id);
    const known = save.discoveries[id];
    const p = gs.previewJump(id);
    const visited = save.stats.systemsVisited.includes(id);
    const origin = knownOrigins(save, gs.baseSeedInt).find((o) => o.id === id);
    const isOrigin = !!origin;
    let sub = known ? `${sys.star.label}, ${sys.planets.length ? plural(sys.planets.length, 'planet') : 'no planets'}`
      : planetsCounted(save, sys.pos) ? `Uncharted, but you can count ${sys.planets.length ? plural(sys.planets.length, 'planet') : 'no planets'} from here.` : 'Uncharted. Survey first to see what is there.';
    if (isOrigin) sub = origin.family === 'carbon' ? 'Every bearing crosses here.' : `Where ${LIFE_NAMES[origin.family].toLowerCase()} began.`;
    const facts = [['Distance', `${p.distance.toFixed(1)} ly`]];
    const arrive = arrivalOf(p.cost);
    if (p.canAfford) facts.push(['On arrival', amounts(arrive.tanks, { plain: true, zeros: true })]);
    const far = gs.farCost(id);
    let leftHere = null;
    const left = known?.tier === 'close' ? sys.planets.filter((q) => Object.keys(q.minerals).length && !save.sealedSites[q.id]) : [];
    if (left.length) {
      const kinds = [...new Set(left.flatMap((q) => Object.keys(q.minerals)))];
      leftHere = para(`Left to drill: ${kinds.map((m) => (room(m) < 0.5 ? `${m} (hold full)` : m)).join(', ')}.`, 'dim');
    }
    return [
      head(known || isOrigin ? sys.name : 'Unknown star', sub, ['Clear', () => gs.focus('galaxy')]),
      known && sys.hazard && !shrugsOff(save) ? para(HAZARD_TEXT[sys.hazard.type], 'warn') : null,
      isOrigin ? null : fitRow(id),
      statLine(facts),
      clueRow(id),
      leftHere,
      gs.currentSystem().star.class === 'BH' && save.rules >= 4 ? para(SLINGSHOT_TEXT, 'good') : null,
      !p.canAfford ? para('Not enough fuel for this jump.', 'bad') : arrive.text ? para(arrive.text, arrive.out ? 'bad' : 'warn') : null,
      p.canAfford && far ? para(`${far} of that oxygen is for being so far from home.`, 'fine') : null,
      isOrigin ? null : markRow(id),
      el('div', { className: 'actions' }, [lit(button(visited ? 'Jump back' : 'Jump', () => tryJump(p.cost, () => jump(id, false)), {
        kind: arrive.out && p.canAfford ? 'danger' : 'primary', iconName: 'rocket', disabled: !p.canAfford || locked, note: amounts({ fuel: -p.cost.fuel, oxygen: -p.cost.oxygen, food: -p.cost.food }),
      }), 'jump')]),
    ];
  }

  /** The player's own notes. They never change what the map works out, only how a star is drawn. */
  const markRow = (id) => el('div', { className: 'marks', role: 'group', 'aria-label': 'Your note on this star' }, [['pin', 'Pin', 'pin'], ['out', 'Cross out', 'close']].map(([kind, label, iconName]) => {
    const on = save.marks[id] === kind;
    return el('button', { type: 'button', className: `mark ${kind}${on ? ' on' : ''}`, 'aria-pressed': String(on), onClick: () => gs.mark(id, kind) }, [el('span', { html: icon(iconName, 16) }), el('span', { text: on ? { pin: 'Pinned', out: 'Crossed out' }[kind] : label })]);
  }));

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
          tags.push(el('i', { className: `tag res-${m}${full ? ' full' : ''}`, title: full ? `${m}: hold full` : m, html: badge(m, 22) }));
        });
        if (Object.keys(planet.minerals).length && !canDrill(save, planet) && save.drill?.planetId !== planet.id) tags.push(el('i', { className: 'tag done', text: 'hold full' }));
      }
      spent = !liveSample && (!Object.keys(planet.minerals).length || !canDrill(save, planet)) && save.drill?.planetId !== planet.id;
    }
    return el('button', { 'data-coach': `planet-${planet.id}`, className: `planet-row${spent ? ' spent' : ''}`, type: 'button', onClick: () => gs.focus('planet', { planetId: planet.id }) }, [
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
    if (st.temperatureK) facts.push(['Surface', `${st.temperatureK.toLocaleString('en')} K`]);
    if (st.massSolar >= 0.01) facts.push(['Mass', `${st.massSolar} suns`]);
    if (quality && sys.planets.length) facts.push(['Signal', QUALITY_TEXT[quality].replace(' scan', '')]);
    const needScan = !quality || quality === 'rough';
    const plan = needScan ? null : gs.planFill();
    const starved = needScan && !canScan;
    // On a phone the arrow beside the name already goes back, so the planets get the room.
    const toChart = lit(button('Back to map', () => gs.focus('galaxy'), { kind: `primary${sys.planets.length ? ' desk-only' : ''}`, iconName: 'map' }), 'chart');
    return [
      head(sys.name, sys.star.class === 'ROGUE' ? 'Rogue planet, no star of its own' : `${sys.star.label}, ${sys.planets.length ? plural(sys.planets.length, 'planet') : 'no planets'}`, ['Back to map', () => gs.focus('galaxy'), 'chart']),
      alertNode(),
      statLine(facts),
      sys.hazard && !shrugsOff(save) ? para(HAZARD_TEXT[sys.hazard.type].replace('jumping here costs', 'jumps to this system cost'), 'warn') : null,
      sys.star.class === 'BH' && save.rules >= 4 ? para(SLINGSHOT_TEXT, 'good') : null,
      quality === 'rough' ? para('Something is still hidden in the static.', 'warn') : null,
      !quality && sys.planets.length ? para('Scan to learn what these worlds are made of, and whether anything lives here.')
        : sys.planets.length ? el('div', { className: 'planet-list' }, sys.planets.map((p) => planetRow(sys, p))) : para(sys.star.class === 'ROGUE' ? 'It drifts alone. Nothing to land on.' : 'No planets, so there is nothing to scan. The star is in your codex.', 'dim'),
      starRow(),
      gs.wormholeKnownHere() ? wormholeRow(sys) : null,
      roadRows(),
      plan ? para(`Fill the hold works ${plural(plan.sites.length, 'planet')} and closes ${plan.sites.length === 1 ? 'it' : 'them'} afterwards. Drill a rich one by hand first to get more from it.`, 'fine desk-only') : null,
      starved ? para('Not enough charge. Drifting lets the reactor make more from fuel.', 'warn') : null,
      starved ? button('Drift 1 cycle', act.drift, { disabled: locked, note: amounts({ oxygen: -1, food: -1 }) }) : null,
      el('div', { className: 'actions' }, needScan ? [
        lit(button(quality ? 'Scan again' : 'Scan system', () => openTuner(gs, scan), {
          kind: 'primary', iconName: 'closeScan', disabled: !canScan || locked, note: amounts({ charge: -cost }), title: canScan ? '' : 'Not enough charge. Drift and the reactor will make more.',
        }), 'scan'),
      ] : [
        plan ? el('div', { className: 'fill' }, [lit(button('Fill the hold', fill, {
          iconName: 'harvest', disabled: locked, title: `Works ${plural(plan.sites.length, 'planet')} with safe or nearly safe passes`, note: amounts({ oxygen: -plan.passes, ...plan.gain }),
        }), 'fill'), helpButton('fill')]) : null,
        toChart,
      ].filter(Boolean)),
    ];
  }

  /** What the star itself is good for. */
  function starRow() {
    const a = gs.starAction();
    if (!a) return null;
    return el('div', { className: 'star-row' }, [
      el('div', {}, [el('b', { text: a.label }), para(a.text, 'dim')]),
      button(a.button || (a.fix ? 'Sharpen' : 'Do it'), useStar, { disabled: !a.ok || locked, title: a.why, note: amounts({ ...Object.fromEntries(Object.entries(a.cost || {}).map(([k, v]) => [k, -v])), ...a.fx }) }),
    ]);
  }

  /** The old roads, at an Origin you have found. */
  function roadRows() {
    const roads = gs.roads();
    if (!roads.length) return null;
    return el('div', { className: 'roads' }, [
      el('b', { text: 'The old roads' }),
      para('Whoever was here first left ways through. Each comes out a few jumps short of another beginning.', 'dim'),
      ...roads.map((r) => el('div', { className: `road fam-${r.family}` }, [
        el('span', {}, [el('b', { text: LIFE_NAMES[r.family] }), el('span', { className: 'dim', text: `${Math.round(r.distance)} ly, ${WHEREABOUTS[r.family].replace(' of where you set out', ' of home')}` })]),
        button('Take it', () => tryJump(r.cost, () => jump(r.exitId, true, r.family)), { disabled: !r.canAfford || locked, note: amounts({ fuel: -r.cost.fuel, oxygen: -r.cost.oxygen, food: -r.cost.food }) }),
      ])),
    ]);
  }

  function wormholeRow(sys) {
    const target = getSystem(gs.baseSeedInt, sys.wormholeTo);
    const p = gs.previewJump(target.id, { viaWormhole: true });
    return el('div', { className: 'wormhole-row' }, [
      el('div', {}, [el('b', { text: 'Wormhole' }), para(`Comes out ${p.distance.toFixed(0)} ly away, at ${target.name}.`, 'dim')]),
      button('Cross', () => tryJump(p.cost, () => jump(target.id, true)), { disabled: !p.canAfford || locked, note: amounts({ fuel: -p.cost.fuel, oxygen: -p.cost.oxygen, food: -p.cost.food }) }),
    ]);
  }

  function planetCard() {
    const sys = gs.currentSystem();
    const planet = gs.selectedPlanet();
    const scanned = gs.isScanned();
    const name = planetDesignation(sys.name, planet.index);
    const n = sys.planets.length;
    const step = (d) => gs.focus('planet', { planetId: sys.planets[(planet.index + d + n) % n].id });
    const hop = n > 1 ? el('div', { className: 'hop' }, [iconOnly('back', 'Previous planet', () => { if (!locked) step(-1); }, { className: 'small' }), iconOnly('back', 'Next planet', () => { if (!locked) step(1); }, { className: 'small flip' })]) : null;
    const back = ['Back to system', () => gs.focus('system')];
    if (!scanned) {
      return [
        head(name, 'Unscanned', back, hop),
        para('Too much static to make anything out. Scan the system first.'),
        el('div', { className: 'actions' }, [button('Scan system', scanNow, {
          kind: 'primary', iconName: 'closeScan', disabled: locked || getAmount(save, 'charge') < gs.scanCost(), note: amounts({ charge: -gs.scanCost() }),
        })]),
      ];
    }
    const st = planetStats(planet);
    const out = [
      head(name, planet.isOriginWorld ? planet.label : `${planet.hotJupiter ? 'Hot Jupiter' : planet.label}${planet.binaryCompanion ? ', one of a pair' : ''}${planet.moonCount ? `, ${plural(planet.moonCount, 'moon')}` : ''}`, back, hop),
      alertNode(),
      statLine([['Surface', `${st.surfaceTempK.toLocaleString('en')} K`], ['Size', `${st.radiusEarth} Earths`]]),
    ];
    if (gs.lifeVisible(planet)) {
      out.push(save.sampledPlanets[planet.id]
        ? el('div', { className: 'life-row done' }, [el('b', { text: planet.life.speciesName }), para('Sampled', 'dim')])
        : el('div', { className: 'life-row' }, [
          el('div', {}, [el('b', { text: planet.isOriginWorld ? 'It was here all along' : 'Something lives here' }), para(planet.isOriginWorld ? 'One sample ends this search.' : 'A sample gives a bearing to where its kind began.', 'dim')]),
          lit(button('Take sample', () => sample(planet), { kind: 'life', iconName: 'dna', disabled: locked }), 'sample'),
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
        el('span', { className: 'deposit-name' }, [el('span', { html: badge(m, 22) }), el('span', { text: m })]),
        el('span', { className: 'bar' }, [el('i', { className: 'left', style: `width:${(left / total) * 100}%` }), el('i', { className: 'hopper', style: `width:${(inHopper / total) * 100}%` })]),
        el('span', { className: 'num', text: `${Math.round(left)}` }),
        el('span', { className: `space${space < 0.5 ? ' full' : ''}`, text: space < 0.5 ? 'hold full' : `room ${Math.floor(space)}` }),
      ]);
    })));
    if (active) out.push(el('p', { className: 'hopper-line' }, [el('span', { text: 'In the hopper, not yours until hauled: ' }), amounts(v.hopper, { plain: true })]));
    const pct = Math.round(v.risk * 100);
    if (!v.blocked) {
      if (v.vein) out.push(el('p', { className: 'vein' }, [el('span', { html: badge('ore', 22) }), 'The bit is singing. A rich vein, right below: a much bigger pass, and a riskier one.']));
      out.push(el('div', { className: 'risk' }, [
        el('span', { text: pct === 0 ? 'Next pass is safe' : `Next pass: ${pct}% chance ${gas ? 'the scoop tears' : 'the shaft collapses'}` }),
        el('span', { className: 'risk-bar' }, [el('i', { style: `width:${Math.max(2, pct)}%`, className: pct >= 28 ? 'high' : pct >= 14 ? 'mid' : '' })]),
      ]));
    } else out.push(para(v.blocked, 'warn'));
    const verb = gas ? 'Skim' : 'Drill';
    const deeper = lit(button(active ? `${verb} again` : verb, () => drill(planet), {
      kind: !active || pct < 28 ? 'primary' : '', iconName: 'harvest', disabled: locked, note: amounts({ ...v.gain, oxygen: -DRILL_OXYGEN_DRAW }),
    }), 'drill');
    const haulBtn = active ? lit(button('Haul it up', haul, { kind: v.blocked || pct >= 28 ? 'primary' : '', iconName: 'cargo', disabled: locked, note: amounts(v.hopper) }), 'haul') : null;
    if (!v.blocked && v.risk <= SAFE_RISK) out.push(button(`${verb} safe passes`, () => drillSafe(planet), { kind: 'quiet', disabled: locked, note: 'stops at 20% risk' }));
    if (!active) out.push(el('div', { className: 'note-row' }, [para(gas ? 'One session per planet. A torn scoop spills most of the hopper.' : 'One session per planet. A collapse spills most of the hopper.', 'fine'), helpButton('drill')]));
    // The safe choice sits first once the gamble turns risky.
    out.push(el('div', { className: 'actions drill-actions stack' }, (pct >= 28 ? [haulBtn, v.blocked ? null : deeper] : [v.blocked ? null : deeper, haulBtn]).filter(Boolean)));
    return out;
  }

  /** The part that scrolls: the middle, or the whole card on a phone held sideways. */
  const scroller = () => (getComputedStyle(body).overflowY === 'visible' ? dock : body);

  /** Scrolls so the control the guide is pointing at can be seen. */
  function showLit() {
    const target = body.querySelector('.lit');
    if (!target) return;
    const box = scroller();
    const over = target.getBoundingClientRect().bottom + 12 - box.getBoundingClientRect().bottom;
    if (over > 0) box.scrollTop += over;
  }

  function draw() {
    drawHud();
    let content;
    if (gs.view === 'planet' && gs.selectedPlanet()) content = planetCard();
    else if (gs.view === 'system') content = systemCard();
    else if (gs.selectedSystemId) content = targetCard();
    else content = galaxyHome();
    const face = gs.view + gs.selectedPlanetId;
    const scroll = dock.dataset.face === face ? scroller().scrollTop : 0;
    dock.dataset.face = face;
    dock.dataset.view = gs.view;
    const guided = !locked && !!coachStep(gs);
    dock.classList.toggle('guided', guided);
    dock.dataset.sheet = guided && sheet === 'peek' ? 'half' : sheet;
    const coach = locked ? null : coachCard(gs, stage, again);
    const parts = content.filter(Boolean);
    const title = parts.shift();
    const last = parts.at(-1)?.matches('.actions') ? parts.pop() : null;
    top.replaceChildren(grip, title);
    body.replaceChildren(...[coach, ...parts].filter(Boolean));
    foot.replaceChildren(...[last].filter(Boolean));
    foot.classList.toggle('desk-only', !!last && [...last.children].every((n) => n.matches('.desk-only')));
    markTarget(gs, root);
    scroller().scrollTop = scroll;
    showLit();
    fit();
  }

  // Pulling the sheet on a phone: up for more, down for less. A tap switches between half and full.
  let pull = null;
  const setSheet = (next) => { sheet = next; dock.style.height = ''; dock.dataset.sheet = next; fit(); };
  top.addEventListener('pointerdown', (e) => {
    if (getComputedStyle(grip).display === 'none' || (e.target.closest('button') && e.target !== grip)) return;
    pull = { id: e.pointerId, y: e.clientY, h: dock.offsetHeight, dy: 0 };
    try { top.setPointerCapture(e.pointerId); } catch { /* the pull just ends at the edge */ }
  });
  top.addEventListener('pointermove', (e) => {
    if (pull?.id !== e.pointerId) return;
    pull.dy = pull.y - e.clientY;
    if (Math.abs(pull.dy) > 6) dock.style.height = `${Math.max(90, Math.min(window.innerHeight - hud.getBoundingClientRect().bottom - 10, pull.h + pull.dy))}px`;
  });
  const letGo = (e) => {
    if (pull?.id !== e.pointerId) return;
    const { dy } = pull;
    pull = null;
    const i = SHEET.indexOf(dock.dataset.sheet);
    if (Math.abs(dy) > 28) setSheet(SHEET[Math.max(0, Math.min(2, i + Math.sign(dy) * (Math.abs(dy) > window.innerHeight * 0.35 ? 2 : 1)))]);
    else if (e.type === 'pointerup' && Math.abs(dy) <= 6 && e.target.closest('.grip, .dock-top') && !e.target.closest('.round')) setSheet(i === 1 ? 'full' : 'half');
    else setSheet(SHEET[i]);
  };
  top.addEventListener('pointerup', letGo);
  top.addEventListener('pointercancel', letGo);
  grip.addEventListener('keydown', (e) => {
    const d = { ArrowUp: 1, ArrowDown: -1 }[e.key];
    if (d) { e.preventDefault(); setSheet(SHEET[Math.max(0, Math.min(2, SHEET.indexOf(sheet) + d))]); }
  });

  /** Tells the stage how much of the window the panels cover. */
  function fit() {
    const d = dock.getBoundingClientRect();
    const h = hud.getBoundingClientRect();
    const side = d.left > 60; // a column beside the scene, or a sheet under it
    // A sheet pulled right up leaves the camera where it was.
    const edge = Math.max(d.top, h.bottom + 90);
    stage.setInsets(side
      ? { l: 0, r: window.innerWidth - d.left, t: Math.min(70, window.innerHeight * 0.16), b: 10 }
      : { l: 0, r: gs.view === 'system' && !touch() ? 52 : 0, t: h.bottom, b: window.innerHeight - edge }); // clear of the zoom buttons
    zoom.style.bottom = side ? '' : `${Math.round(window.innerHeight - d.top + 12)}px`;
    zoom.classList.toggle('beside', side);
    // no room for the buttons between the panels: pinching still works
    zoom.classList.toggle('cramped', !side && d.top - h.bottom < (touch() ? 112 : 215));
  }

  draw();
  if (save.pendingEvent && !document.querySelector('.event-dialog')) setTimeout(() => { if (gs.screen === 'FLIGHT' && !stage.busy() && !document.querySelector('.event-dialog')) showEvent(gs, again); }, 600);
  return { draw: again, fit, isLocked: () => locked, moveTo: (id) => jump(id, false) };
}
