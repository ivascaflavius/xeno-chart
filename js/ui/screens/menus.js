// Everything outside a run: title, new expedition, saves, settings, pause, ending.
import { el } from '../components/dom.js';
import {
  page, button, iconOnly, para, choices, confirm, dialog, liveCanvas, fact, copyText, tabs,
} from '../components/kit.js';
import {
  SAVE_SLOT_COUNT, HULL_COLORS, SHIP_CLASSES, LIFE_SUPPORT_COUNTDOWN_CYCLES, LIFE_FAMILIES, ACHIEVEMENTS,
} from '../../data/constants.js';
import * as saveManager from '../../save/saveManager.js';
import { isSupported as hapticsSupported } from '../../audio/hapticsManager.js';
import { drawShip, hullHex } from '../../render/shipArt.js';
import { generateShipName, generateGalaxyName } from '../../procgen/names.js';
import { seedToInt } from '../../procgen/prng.js';
import { score, originProgress, allFound, originsFound } from '../../systems/origin.js';
import { getSystem, distanceLy } from '../../procgen/galaxy.js';
import { journalList, codexItems } from './logs.js';
import { sharePicture } from '../../render/finaleArt.js';
import { commissionDef } from '../../systems/commissions.js';
import { twistDef } from '../../systems/setup.js';
import {
  dayId, weekId, weeklyTwist, weeklyOf,
} from '../../systems/calendar.js';
import { TWISTS } from '../../data/twists.js';
import { pastRuns } from '../charts.js';
import { routeMap } from '../routeMap.js';
import {
  installWay, install, onPwaChange, updateReady, updateLabel, updateButton, canUpdate, checkForUpdate, lookForUpdate,
} from '../../pwa.js';
import { APP_VERSION } from '../../version.js';
import { icon } from '../components/icons.js';

const prettyDate = (iso) => new Date(`${iso}T12:00:00`).toLocaleDateString('en', { day: 'numeric', month: 'long' });
const sharedSeed = () => new URLSearchParams(window.location.search).get('seed')?.trim().slice(0, 60) || null;
const sharedTwist = () => twistDef(new URLSearchParams(window.location.search).get('twist'))?.key || null;
/** A link to the same map under the same condition. A weekly seed carries its own. */
const linkFor = ({ seed, twist }) => `${window.location.origin}${window.location.pathname}?seed=${encodeURIComponent(seed)}${twist && !weeklyOf(seed) ? `&twist=${twist}` : ''}`;
const weekNumber = (id) => Number(id.slice(-2));
const randomSeed = () => String(Math.floor(Math.random() * 1e9));

/** Starts right away when a slot is free, otherwise asks which run to replace. */
export function launch(gs, options) {
  const slot = gs.firstEmptySlot();
  if (slot !== null) { gs.startNewExpedition({ ...options, slot }); return; }
  dialog((close) => [
    el('h2', { text: 'All three slots are in use' }),
    para('Choose an expedition to replace. It cannot be recovered afterwards.'),
    el('div', { className: 'event-choices' }, Array.from({ length: SAVE_SLOT_COUNT }, (_, i) => {
      const s = gs.peekSave(i);
      return button(s.galaxyName, () => { close(); gs.startNewExpedition({ ...options, slot: i }); }, {
        kind: 'danger', note: `${s.stats.systemsVisited.length} system${s.stats.systemsVisited.length === 1 ? '' : 's'}${s.gameOver ? ', ended' : ''}`,
      });
    })),
    el('div', { className: 'actions' }, [button('Cancel', close)]),
  ]);
}

const installSteps = () => dialog((close) => [
  el('h2', { text: 'Install Xeno-Voyage' }), para('Tap Share, then Add to Home Screen.'), para('It opens full screen and plays offline.', 'dim'),
  el('div', { className: 'actions' }, [button('Got it', close, { kind: 'primary' })]),
]);

/** A node that keeps up with installing and updates. The browser often decides a moment after the menu is up. */
function live(className, render) {
  const box = el('div', { className });
  const draw = () => { const nodes = render(draw); box.hidden = !nodes; box.replaceChildren(...(nodes || [])); };
  draw();
  const stop = onPwaChange(() => { if (box.isConnected) draw(); else stop(); });
  return box;
}
const whileInstallable = (className, render) => live(className, (draw) => render(installWay(), draw));

/** On the title screen for as long as something newer is out. */
const updateOffer = () => live('update-offer', () => (updateReady() ? [updateButton(updateLabel(), { iconName: 'resume' })] : null));

const versionSetting = () => {
  const status = para('', 'dim');
  status.setAttribute('role', 'status');
  const check = button('Check for updates', async () => {
    check.disabled = true;
    status.textContent = 'Checking';
    const found = await checkForUpdate();
    check.disabled = false;
    status.textContent = found === 'current' ? 'This is the newest version.' : 'Could not check. Try again when you are online.';
  }, { iconName: 'resume' });
  return live('version-setting', () => [
    el('h2', { text: 'Version' }),
    para(`You are playing ${APP_VERSION}.`),
    ...(!updateReady() ? [check, status]
      : canUpdate() ? [updateButton(updateLabel(), { kind: 'primary', iconName: 'resume' }), para('Takes a moment. Your expeditions stay as they are.', 'dim')]
        : [para('A newer version is out, but this expedition is not being saved and updating would lose it. Export it first.', 'bad')]),
  ]);
};

/** The offer in the corner of the title screen, until it is taken or waved away. Settings keeps it for good. */
const installChip = (gs) => whileInstallable('install-chip', (way, draw) => (gs.global.installDismissed || !['prompt', 'apple'].includes(way) ? null : [
  el('button', { type: 'button', className: 'install-go', title: 'Install: opens full screen, plays offline', onClick: () => (way === 'prompt' ? install() : installSteps()) }, [
    el('span', { html: icon('importIcon', 18) }), el('span', { text: 'Install' }),
  ]),
  el('button', { type: 'button', className: 'install-no', title: 'Not now. It stays in Settings', 'aria-label': 'Hide the install offer. It stays in Settings', html: icon('close', 14), onClick: () => { gs.global.installDismissed = true; gs.persistGlobal(); draw(); } }),
]));

const installSetting = () => whileInstallable('install-setting', (way) => (!way ? null : [
  el('h2', { text: 'Install' }),
  way === 'menu' ? para('Your browser is not offering it right now. If it can install games, look in its own menu for Install or Add to Home Screen.', 'dim')
    : button('Install Xeno-Voyage', () => (way === 'prompt' ? install() : installSteps()), { iconName: 'importIcon', note: 'full screen, plays offline' }),
]));

/** What this week is about, before it takes a save slot. */
const weeklyDialog = (gs, week, twist, best) => dialog((close) => [
  el('h2', { text: `Week ${weekNumber(week)}: ${twist.label.toLowerCase()}` }),
  para(twist.text),
  para(`One galaxy, the same for everyone until Monday.${twist.bonus ? ` Reaching the Origin is worth ${twist.bonus} extra points.` : ''}${best ? ` Your best so far is ${best.score}.` : ''}`, 'dim'),
  el('div', { className: 'actions' }, [button('Not now', close), button('Launch', () => { close(); launch(gs, { seedInput: `weekly-${week}` }); }, { kind: 'primary', iconName: 'rocket' })]),
]);

/** The conditions as choices. The ones not earned yet say what earns them. */
const twistChoices = (gs) => [{ key: '', label: 'None', note: 'The galaxy as it is' }, ...TWISTS.map((t) => {
  const open = !!gs.global.achievements[t.unlock];
  return {
    key: t.key, label: t.label, disabled: !open, note: open ? `${t.text}${t.bonus ? ` +${t.bonus} points for the Origin.` : ''}` : `Earn “${ACHIEVEMENTS.find((a) => a.key === t.unlock).label}” to open it`,
  };
})];

export function mainMenu(gs, stage, root) {
  const latest = gs.latestSlot();
  const run = latest === null ? null : gs.peekSave(latest);
  const shared = sharedSeed();
  const date = dayId();
  const best = gs.global.daily[date];
  const week = weekId();
  const weekBest = gs.global.weekly[week];
  const weekTwist = twistDef(weeklyTwist(`weekly-${week}`));
  const streak = gs.streak();
  const fresh = { seedInput: randomSeed(), slot: null };
  const newRun = () => launch(gs, fresh);
  lookForUpdate();

  const first = shared
    ? button(`Launch ${generateGalaxyName(seedToInt(shared))}`, () => launch(gs, { seedInput: shared, twist: sharedTwist() }), { kind: 'primary big', iconName: 'rocket', note: 'shared map' })
    : run
      ? button('Continue', () => gs.loadExpedition(latest), { kind: 'primary big', iconName: 'resume', note: `${run.shipName}, ${run.galaxyName}` })
      : button('Launch', newRun, { kind: 'primary big', iconName: 'rocket' });
  root.replaceChildren(el('section', { className: 'title-screen' }, [
    installChip(gs),
    el('div', { className: 'title-block' }, [
      el('h1', { text: 'Xeno-Voyage' }),
      el('p', { className: 'tagline', text: 'The search for the first life' }),
      para('Every living thing in this galaxy came from one world. Go and find it.'),
    ]),
    el('div', { className: 'title-actions' }, [
      updateOffer(),
      first,
      shared && run ? button('Continue', () => gs.loadExpedition(latest), { iconName: 'resume', note: run.galaxyName }) : null,
      shared || run ? button('New expedition', newRun, { iconName: 'rocket' }) : null,
      el('div', { className: 'dated' }, [
        button('Daily map', () => launch(gs, { seedInput: `daily-${date}` }), { iconName: 'daily', note: streak > 1 ? `${streak} days in a row` : best ? `best ${best.score}` : prettyDate(date) }),
        button('Weekly', () => weeklyDialog(gs, week, weekTwist, weekBest), { iconName: 'galaxy', note: weekBest ? `best ${weekBest.score}` : weekTwist.label }),
      ]),
      button('Custom launch', () => gs.show('NEW_EXPEDITION'), { iconName: 'sliders', note: 'your ship, your seed' }),
    ]),
    el('nav', { className: 'title-nav' }, [
      ['save', 'Saves', 'SLOTS'], ['trophy', 'Achievements', 'ACHIEVEMENTS'], ['help', 'How to play', 'HELP'], ['settings', 'Settings', 'SETTINGS'], ['credits', 'Credits', 'CREDITS'],
    ].map(([i, label, screen]) => iconOnly(i, label, () => gs.show(screen)))),
  ]));
}

export function newExpedition(gs, stage, root) {
  const opts = {
    seedInput: sharedSeed() || randomSeed(), difficulty: 'expedition', shipClass: 'standard', hullColor: 'default', twist: sharedTwist() || '',
  };
  const conditions = twistChoices(gs).map((t) => (t.key === opts.twist ? { ...t, disabled: false } : t));
  const nameFor = () => generateShipName(seedToInt(opts.seedInput || '0'));
  const ship = el('input', { type: 'text', value: nameFor(), maxlength: 30, id: 'ship-name' });
  const galaxy = el('span', { className: 'dim', text: generateGalaxyName(seedToInt(opts.seedInput)) });
  const seed = el('input', {
    type: 'text',
    value: opts.seedInput,
    maxlength: 60,
    id: 'seed',
    onInput: () => {
      const wasDefault = ship.value === nameFor();
      opts.seedInput = seed.value.trim();
      if (wasDefault) ship.value = nameFor();
      galaxy.textContent = opts.seedInput ? generateGalaxyName(seedToInt(opts.seedInput)) : 'A random galaxy';
    },
  });
  const swatches = el('div', { className: 'swatches' });
  const drawSwatches = () => swatches.replaceChildren(...HULL_COLORS.map((c) => el('button', {
    type: 'button', className: `swatch${c.key === opts.hullColor ? ' on' : ''}`, style: `--c:${c.color}`, title: c.label, 'aria-label': c.label, 'aria-pressed': String(c.key === opts.hullColor), onClick: () => { opts.hullColor = c.key; drawSwatches(); },
  })));
  drawSwatches();

  root.replaceChildren(page('Custom launch', () => gs.back(), [
    liveCanvas('ship-art short', (g, w, h, t) => drawShip(g, w / 2, h * 0.44, h * 0.38, { hull: hullHex(opts.hullColor), shipClass: opts.shipClass, thrust: 0.25, t })),
    swatches,
    el('div', { className: 'field' }, [el('label', { for: 'ship-name', text: 'Ship name' }), ship]),
    choices(SHIP_CLASSES.map((c) => ({ key: c.key, label: c.label, note: c.note })), opts.shipClass, (k) => { opts.shipClass = k; }),
    el('div', { className: 'field' }, [el('label', { for: 'seed', text: 'Seed' }), seed, galaxy]),
    choices([
      { key: 'expedition', label: 'Expedition', note: 'Run out of air or food and it ends' },
      { key: 'relaxed', label: 'Relaxed', note: 'Your ship wears down instead' },
    ], opts.difficulty, (k) => { opts.difficulty = k; }),
    el('div', { className: 'field' }, [el('span', { className: 'label', text: 'Condition' }), choices(conditions, opts.twist, (k) => { opts.twist = k; })]),
  ], { footer: [button('Launch', () => launch(gs, { ...opts, twist: opts.twist || null, shipName: ship.value }), { kind: 'primary big', iconName: 'rocket' })] }));
}

export function slots(gs, stage, root) {
  const draw = () => {
    root.replaceChildren(page('Saves', () => gs.back(), Array.from({ length: SAVE_SLOT_COUNT }, (_, i) => {
      const s = gs.peekSave(i);
      const file = el('input', { type: 'file', accept: 'application/json', className: 'sr', tabindex: '-1', 'aria-hidden': 'true' });
      file.addEventListener('change', async () => {
        if (!file.files[0]) return;
        const r = await saveManager.importSaveFromFile(file.files[0]);
        file.value = '';
        if (!r.ok) { dialog((close) => [el('h2', { text: 'That file is not a Xeno-Voyage save' }), para('Nothing was changed. Pick a .json file made with Export.'), el('div', { className: 'actions' }, [button('OK', close, { kind: 'primary' })])]); return; }
        const go = () => { gs.importSave(r.save, i); draw(); };
        if (s) confirm('Replace this expedition?', `${s.galaxyName} will be overwritten.`, 'Replace', go); else go();
      });
      const load = button('Import', () => file.click(), { kind: 'quiet' });
      if (!s) return el('section', { className: 'slot empty' }, [el('h2', { text: `Slot ${i + 1}` }), para('Empty', 'dim'), el('div', { className: 'actions' }, [load, file])]);
      return el('section', { className: 'slot' }, [
        el('h2', { text: s.galaxyName }),
        para(`${s.shipName}, ${s.stats.systemsVisited.length} system${s.stats.systemsVisited.length === 1 ? '' : 's'}, cycle ${s.cycle}${s.gameOver ? ', ended' : ''}`, 'dim'),
        el('div', { className: 'actions' }, [
          button(s.gameOver ? 'See ending' : 'Resume', () => gs.loadExpedition(i), { kind: 'primary' }),
          s.gameOver ? button('Codex', () => { gs.loadExpedition(i); gs.show('CODEX'); }, { iconName: 'codex' }) : null,
          button('Export', () => saveManager.exportSaveToFile(s), { kind: 'quiet' }), load, file,
          button('Delete', () => confirm('Delete this expedition?', 'This cannot be undone.', 'Delete', () => { gs.deleteSave(i); draw(); }), { kind: 'quiet' }),
        ]),
      ]);
    }), { className: 'slots-page' }));
  };
  draw();
}

export function settings(gs, stage, root) {
  const { global } = gs;
  const toggle = (label, get, set) => {
    const input = el('input', { type: 'checkbox', role: 'switch', checked: get(), onChange: () => { set(input.checked); gs.applyGlobalSettings(); } });
    return el('label', { className: 'switch' }, [el('span', { text: label }), input]);
  };
  const volume = el('input', { type: 'range', min: '0', max: '1', step: '0.05', value: global.audio.volume, id: 'volume', onInput: () => { global.audio.volume = Number(volume.value); gs.applyGlobalSettings(); } });
  const name = el('input', { type: 'text', value: global.commanderName || '', maxlength: 30, id: 'cmdr', onChange: () => { global.commanderName = name.value.trim(); gs.applyGlobalSettings(); } });
  root.replaceChildren(page('Settings', () => gs.back(), [
    el('div', { className: 'field' }, [el('label', { for: 'cmdr', text: 'Commander name' }), name]),
    toggle('Sound', () => global.audio.enabled, (v) => { global.audio.enabled = v; }),
    toggle('Music', () => global.audio.music !== false, (v) => { global.audio.music = v; }),
    el('div', { className: 'field' }, [el('label', { for: 'volume', text: 'Volume' }), volume]),
    hapticsSupported() ? toggle('Vibration', () => global.haptics.enabled, (v) => { global.haptics.enabled = v; }) : null,
    installSetting(),
    el('section', {}, [
      el('h2', { text: 'Graphics' }),
      choices([
        { key: 'auto', label: 'Auto', note: global.graphics.mode === 'auto' ? `Now using ${stage.level}` : 'Finds what runs smoothly' },
        { key: 'high', label: 'High', note: 'Sharpest worlds and sky' },
        { key: 'medium', label: 'Medium', note: 'Softer, much lighter work' },
        { key: 'low', label: 'Low', note: 'For older graphics cards' },
      ], global.graphics.mode, (k) => { global.graphics.mode = k; if (k === 'auto') global.graphics.level = null; gs.applyGlobalSettings(); }),
      toggle('Limit to about 60 frames a second', () => global.graphics.cap, (v) => { global.graphics.cap = v; }),
      toggle('Show frame rate', () => global.graphics.fps, (v) => { global.graphics.fps = v; }),
      para('The limit saves battery on screens that refresh faster than that. The scene also slows down by itself while you are not touching anything.', 'dim'),
    ]),
    versionSetting(),
    para('Long animations shorten themselves if your device asks for reduced motion.', 'dim'),
    button('Erase everything', () => confirm('Erase everything?', 'Every save, achievement and daily result on this device. This cannot be undone.', 'Erase', () => {
      saveManager.resetAllData();
      gs.global = saveManager.loadGlobal();
      gs.save = null;
      gs.applyGlobalSettings();
      gs.show('MAIN_MENU');
    }), { kind: 'quiet' }),
  ].filter(Boolean)));
}

export function paused(gs, stage, root) {
  const link = button('Copy link to this map', () => copyText(linkFor(gs.save), link), { iconName: 'copy' });
  root.replaceChildren(page(gs.save.galaxyName, () => gs.back(), [
    para(`Cycle ${gs.save.cycle}, seed ${gs.save.seed}. ${gs.unsaved ? 'Not being saved: this browser has no room for it.' : 'Saved after every action.'}`, gs.unsaved ? 'bad' : 'dim'),
    gs.save.twist ? para(`${twistDef(gs.save.twist).label}: ${twistDef(gs.save.twist).text}`, 'dim') : null,
    el('div', { className: 'menu-list' }, [
      button('Resume', () => gs.show('FLIGHT'), { kind: 'primary', iconName: 'resume' }),
      button('Codex', () => gs.show('CODEX'), { iconName: 'codex' }),
      button('Journal', () => gs.show('JOURNAL'), { iconName: 'journal' }),
      button('How to play', () => gs.show('HELP'), { iconName: 'help' }),
      button('Settings', () => gs.show('SETTINGS'), { iconName: 'settings' }),
      link,
      gs.save.originFound ? button(allFound(gs.save) ? 'Answer, and go home' : 'Send the map home', () => gs.finishRun(), { iconName: 'lineage' }) : null,
      button('Main menu', () => gs.show('MAIN_MENU'), { iconName: 'home' }),
    ]),
  ].filter(Boolean)));
}

const ENDINGS = {
  convergence: (s) => ['Somebody answered', `${s.shipName} sends four trees home as one, and a reply to a very old question. Yes. Somebody is here.`],
  origin: (s) => ['You found where it began', `${s.shipName} sends its map home. Somebody will spend a lifetime reading it.`],
  'life-support': (s) => [s.resources.oxygen <= 0 ? 'Out of air' : 'Out of food', `${s.resources.oxygen <= 0 ? 'Oxygen' : 'Food'} sat at zero for ${LIFE_SUPPORT_COUNTDOWN_CYCLES} cycles. ${s.resources.oxygen <= 0 ? 'Ice and water both make more, so keep some in the hold before drilling deep.' : 'Water makes more, so look for ocean and earth-like worlds.'}`],
  deadlock: () => ['Adrift', 'No fuel, no ore to refine and no beacons left. Next time, save a beacon and leave a system with enough fuel for two jumps.'],
};

/** A run that found the Origin is a win, however it ended. */
function endingOf(save) {
  const [title, text] = (ENDINGS[save.gameOverReason] || ENDINGS['life-support'])(save);
  if (!save.originFound || ['origin', 'convergence'].includes(save.gameOverReason)) return [title, text];
  const how = save.gameOverReason === 'deadlock' ? 'the fuel ran out' : save.resources.oxygen <= 0 ? 'the air ran out' : 'the food ran out';
  return allFound(save)
    ? ['Somebody answered', `${save.shipName} had already sent the reply when ${how}. It is still on its way.`]
    : ['You found where it began', `The map was already on its way home when ${how}, some way past the Origin. The find is safe.`];
}

function sideLine(save) {
  if (allFound(save)) return para('All four Origins found, in one galaxy.', 'good');
  const found = LIFE_FAMILIES.filter((f) => f.key !== 'carbon' && save.originsFound?.[f.key]).map((f) => f.short.toLowerCase());
  if (!found.length) return null;
  return para(`You also found where ${found.join(' and ')} life began.`, 'good');
}

export function gameOver(gs, stage, root) {
  const { save } = gs;
  const [title, text] = endingOf(save);
  const q = originProgress(save, gs.baseSeedInt);
  const total = score(save);
  const daily = save.dailyDate;
  const share = [
    daily ? `Xeno-Voyage daily, ${prettyDate(daily)}` : save.weekId ? `Xeno-Voyage weekly, week ${weekNumber(save.weekId)}` : `Xeno-Voyage: ${save.galaxyName}`,
    save.twist ? `Condition: ${twistDef(save.twist).label.toLowerCase()}` : null,
    save.originFound ? `Found the Origin in ${save.stats.originJump ?? save.stats.jumpsMade} jumps${originsFound(save).length > 1 ? `, and ${originsFound(save).length} of 4 in all` : ''}` : `${save.stats.systemsVisited.length} systems, ${q.bearings} bearings`,
    `Score ${total}`, linkFor(save),
  ].filter(Boolean).join('\n');
  const originSys = getSystem(gs.baseSeedInt, gs.originId());
  const away = distanceLy(gs.currentSystem().pos, originSys.pos);
  const found = ['stellar', 'planetary', 'biological'].reduce((n, t) => n + Object.keys(save.codex[t]).length, 0);
  const all = ['stellar', 'planetary', 'biological'].reduce((n, t) => n + codexItems(t).length, 0);
  const shareBtn = button('Copy result', () => copyText(share, shareBtn), { iconName: 'copy' });
  root.replaceChildren(el('section', { className: `page ending ${save.originFound ? 'won' : ''}` }, [
    el('header', {}, [el('h1', { text: title }), para(text), el('p', { className: 'score' }, [el('span', { text: 'Score' }), el('b', { text: total.toLocaleString('en') })])]),
    el('div', { className: 'page-body' }, tabs([['run', 'This run'], ['journal', 'Journal']], (k) => (k === 'journal' ? journalList(save, gs.baseSeedInt) : [
      el('dl', { className: 'facts two' }, [
        fact('Systems visited', String(save.stats.systemsVisited.length)), fact('Jumps', String(save.stats.jumpsMade)),
        fact('Species sampled', String(save.stats.lifeFound)), fact('Codex', `${found} of ${all}`),
        fact('Distance', `${save.stats.distanceTraveled.toFixed(0)} ly`), fact('Cycles', String(save.cycle)),
      ]),
      save.commission ? para(`Commission: ${commissionDef(save.commission.key).label}. ${{ done: 'Complete, 150 points.', failed: 'Lost along the way.', active: 'Left unfinished.' }[save.commission.state]}`, save.commission.state === 'done' ? 'good' : 'dim') : null,
      save.twist ? para(`Condition: ${twistDef(save.twist).label}.${save.originFound && twistDef(save.twist).bonus ? ` ${twistDef(save.twist).bonus} points.` : ''}`, 'dim') : null,
      daily && gs.streak() > 1 ? para(`${gs.streak()} daily maps in a row.`, 'good') : null,
      sideLine(save),
      save.originFound ? null : para(q.pinpointed || q.deduce ? `The Origin was ${away.toFixed(0)} ly away, at ${originSys.name}.` : `You had ${q.count} of ${q.needed} bearings. The Origin is still out there on this seed.`, 'strong'),
      el('figure', { className: 'chart-figure' }, [el('figcaption', {}, [el('b', { text: 'Your route' }), el('span', { className: 'dim', text: 'Green rings are systems where you sampled life.' })]), routeMap(save, gs.baseSeedInt, { height: 240 }).node]),
      gs.global.runs.length > 1 ? pastRuns(gs.global.runs) : null,
    ].filter(Boolean)))),
    el('footer', { className: 'page-foot' }, [
      button('New expedition', () => launch(gs, { seedInput: randomSeed() }), { kind: 'primary', iconName: 'rocket' }),
      button('Same map again', () => gs.startNewExpedition({
        seedInput: save.seed, difficulty: save.difficulty, shipName: save.shipName, hullColor: save.hullColor, shipClass: save.shipClass, twist: save.twist, slot: gs.currentSlot,
      })),
      button('Codex', () => gs.show('CODEX'), { iconName: 'codex' }),
      shareBtn, button('Save picture', () => sharePicture(save, getSystem(gs.baseSeedInt, save.stats.systemsVisited[0]).name), { iconName: 'exportIcon' }), button('Main menu', () => gs.show('MAIN_MENU'), { kind: 'quiet' }),
    ]),
  ]));
}

