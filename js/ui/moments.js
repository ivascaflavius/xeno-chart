// The big beats: meeting a species, answering an encounter, finding the Origin.
import { el } from './components/dom.js';
import { button, dialog, para, liveCanvas, amounts } from './components/kit.js';
import { drawLife, chemColor } from '../render/lifeArt.js';
import { canAffordChoice } from '../systems/events.js';
import { drawTree, drawConvergence, sharePicture } from '../render/finaleArt.js';
import { getSystem } from '../procgen/galaxy.js';
import { LIFE_FAMILIES } from '../data/constants.js';
import { originsFound, allFound } from '../systems/origin.js';
import {
  QUESTION, FRAGMENTS, TRUTH, PERKS, WHEREABOUTS,
} from '../data/question.js';

const FAMILY_NAME = {
  carbon: 'carbon', silicon: 'silicon', mirror: 'mirror', polymer: 'polymer',
};

const STAGE_LINE = {
  microbial: 'Single cells, and a great many of them.',
  simple: 'Many cells, one purpose: drift, and eat.',
  complex: 'It has a front, a back and opinions about both.',
  intelligent: 'It noticed you first. This is how it signs its name.',
};
const CHEM_LINE = {
  'carbon-dna': 'Built on DNA, like you.',
  'carbon-rna': 'Built on RNA alone. It never needed the second strand.',
  silicon: 'Built on silicon. It grows in facets.',
  'mirror-chirality': 'Built from mirror-image molecules. You could not eat each other.',
  'invented-polymer': 'Built on a polymer nobody has named yet.',
};

/** Full-screen specimen reveal. */
export function showSpecimen(result, onClose) {
  const { life } = result;
  const lines = [CHEM_LINE[life.biochemistry], STAGE_LINE[life.stage]];
  const carbon = result.family === 'carbon';
  const target = carbon ? 'the Origin' : `the origin of ${FAMILY_NAME[result.family]} life`;
  let quest = null;
  if (result.deduce && carbon && result.gainedBearing) {
    const where = result.age?.key === 'ancient' ? `The genome is ancient: home is within ${result.age.far} light-years of here.` : `The genome is young: home is at least ${result.age.near} light-years from here.`;
    const left = result.pinpointed ? 'Only one star fits. The Origin is on your map.' : result.wasLeft ? `${result.left} of ${result.wasLeft} stars still fit.` : `${result.left} stars could be the Origin.`;
    quest = `${where} ${left}`;
  } else if (result.pinpointed) quest = `${result.needed === 3 ? 'Three' : 'Two'} bearings cross at one star. ${carbon ? 'The Origin' : `The origin of ${FAMILY_NAME[result.family]} life`} is on your map.`;
  else if (result.gainedBearing) quest = `Its genome points home. Bearing ${result.bearings} of ${result.needed} toward ${target}.`;
  if (!carbon && !result.origin && result.bearings === 1 && result.gainedBearing) quest += ' It did not come from the carbon Origin: this is a separate hunt.';
  dialog((close) => [
    liveCanvas('specimen-art', (g, w, h, t) => {
      const R = Math.min(w, h) * 0.41;
      const grow = 1 - (1 - Math.min(1, t / 1.1)) ** 3;
      const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, R * 1.9);
      gr.addColorStop(0, `${chemColor(life.biochemistry)}2e`);
      gr.addColorStop(1, `${chemColor(life.biochemistry)}00`);
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      g.globalAlpha = 1;
      drawLife(g, w / 2, h / 2, R * (0.72 + 0.28 * grow), life, t);
      // it resolves from the center outward
      if (grow < 1) {
        g.globalCompositeOperation = 'destination-in';
        const m = g.createRadialGradient(w / 2, h / 2, R * 1.7 * grow, w / 2, h / 2, R * 1.7 * grow + R * 0.35);
        m.addColorStop(0, '#000');
        m.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = m;
        g.fillRect(0, 0, w, h);
        g.globalCompositeOperation = 'source-over';
      }
    }),
    el('div', { className: 'specimen-text' }, [
      el('h2', { text: life.speciesName }),
      para(result.isNew ? 'New to science.' : 'You have met its kind before.', 'dim'),
      para(lines.join(' ')),
      result.contact ? para(result.contact.text, result.contact.hostile ? 'bad' : 'good') : null,
      quest ? el('p', { className: 'strong', style: `color:${chemColor(life.biochemistry)}`, text: quest }) : null,
      button('Continue', () => { close(); onClose?.(); }, { kind: 'primary' }),
    ]),
  ], { className: 'specimen', dismissable: false });
}

/** The name of the star this run set out from. */
const homeOf = (gs) => getSystem(gs.baseSeedInt, gs.save.stats.systemsVisited[0]).name;

/** The Origins still to find, and what is known of each. */
export function stillOut(gs) {
  const marks = gs.stillOutThere();
  return el('ul', { className: 'still-out' }, marks.map((q) => {
    const f = LIFE_FAMILIES.find((x) => x.key === q.family);
    const known = q.pinpointed ? 'On your map' : q.deduce && q.bearings ? `${q.left} star${q.left === 1 ? '' : 's'} left` : `${q.bearings} of ${q.needed} bearings`;
    return el('li', { style: `--fam:${f.color}` }, [el('i'), el('span', {}, [el('b', { text: f.label }), el('span', { className: 'dim', text: `Began ${WHEREABOUTS[f.key]}` })]), el('span', { className: 'num', text: known })]);
  }));
}

/** An Origin found. The first is a win; each one after it adds to a longer story. */
export function showOrigin(gs, result, onDone) {
  const { save } = gs;
  if (allFound(save)) { showConvergence(gs, onDone); return; }
  const n = originsFound(save).length;
  const family = LIFE_FAMILIES.find((f) => f.key === result.family);
  const carbon = family.key === 'carbon';
  const rgb = [1, 3, 5].map((i) => parseInt(family.color.slice(i, i + 2), 16)).join(',');
  dialog((close) => {
    const stay = () => { close(); onDone?.(); };
    return [
      liveCanvas('specimen-art', (g, w, h, t) => {
        const R = Math.min(w, h) * 0.5;
        const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, R * 1.6);
        gr.addColorStop(0, `rgba(${rgb},.22)`);
        gr.addColorStop(1, `rgba(${rgb},0)`);
        g.fillStyle = gr;
        g.fillRect(0, 0, w, h);
        if (carbon) drawTree(g, w / 2, h / 2, R * 0.88, save, t);
        else drawLife(g, w / 2, h / 2, R * 0.86 * (0.3 + 0.7 * (1 - (1 - Math.min(1, t / 2)) ** 3)), result.life, t);
      }),
      el('div', { className: 'specimen-text' }, [
        el('h2', { text: family.first }),
        para(carbon ? 'The first living thing of your own kind. Everything you sampled on the way here, and everything that ever wondered about it, is a branch of this one tree.' : `Where ${family.label.toLowerCase()} began. Its chemistry owes nothing to yours.`),
        carbon ? el('p', { className: 'locked-in' }, [el('b', { text: `Found in ${save.stats.originJump} jumps. ` }), 'The win is yours, and nothing that happens next can take it back.']) : null,
        el('div', { className: 'fragment' }, [el('b', { text: QUESTION }), para(FRAGMENTS[n - 1])]),
        save.rules >= 4 ? el('div', { className: 'perk' }, [el('b', { text: PERKS[family.key].label }), para(PERKS[family.key].effect, 'dim')]) : null,
        n === 1 && save.rules >= 5 ? para('From now on, being far from home costs no extra air.', 'good') : null,
        el('h3', { text: 'Still out there' }),
        stillOut(gs),
        save.rules >= 4 ? para('Old roads lead from this star to within a few jumps of each. You will find them on the system card.', 'fine') : null,
        el('div', { className: 'actions' }, [
          button('Keep exploring', stay, { kind: save.originFound ? '' : 'primary' }),
          save.originFound ? button('Send the map home', () => { close(); gs.finishRun(); }, { kind: 'primary' }) : null,
        ].filter(Boolean)),
        save.originFound ? button('Save picture', () => sharePicture(save, homeOf(gs)), { kind: 'quiet', iconName: 'exportIcon' }) : null,
      ].filter(Boolean)),
    ];
  }, { className: 'specimen origin', dismissable: false });
}

/** All four found: what the passages were for. */
export function showConvergence(gs, onDone) {
  const home = homeOf(gs);
  dialog((close) => [
    liveCanvas('specimen-art tall', (g, w, h, t) => drawConvergence(g, w / 2, h / 2, Math.min(w, h) * 0.5, gs.save, t, { home })),
    el('div', { className: 'specimen-text' }, [
      el('h2', { text: TRUTH.title }),
      ...TRUTH.text(home).map((p) => para(p)),
      para(TRUTH.last, 'good strong'),
      el('div', { className: 'actions' }, [
        button('Keep exploring', () => { close(); onDone?.(); }),
        button('Answer', () => { close(); gs.finishRun(); }, { kind: 'primary' }),
      ]),
      button('Save picture', () => sharePicture(gs.save, home), { kind: 'quiet', iconName: 'exportIcon' }),
    ]),
  ], { className: 'specimen origin convergence', dismissable: false });
}

/** An encounter. Costs are shown up front; gambles say that they are gambles. */
export function showEvent(gs, onDone) {
  const event = gs.pendingEvent();
  if (!event) return;
  dialog((close) => {
    const wrap = el('div', { className: 'event' });
    const finish = () => { close(); onDone?.(); };
    const answer = (i) => {
      const r = gs.answerEvent(i);
      wrap.replaceChildren(
        el('h2', { text: event.title }),
        para(r.text, 'event-text'),
        ...[
          Object.keys(r.changes).length ? amounts(r.changes) : null,
          r.charted ? para(`${r.charted} new system${r.charted === 1 ? '' : 's'} on your map.`, 'good') : null,
          r.jam ? para(`${r.jam} offline for a few cycles.`, 'bad') : null,
        ].filter(Boolean),
        el('div', { className: 'actions' }, [button('Continue', finish, { kind: 'primary' })]),
      );
      wrap.querySelector('button').focus({ preventScroll: true });
    };
    wrap.append(
      el('h2', { text: event.title }),
      para(event.text, 'event-text'),
      el('div', { className: 'event-choices' }, event.choices.map((c, i) => {
        const cost = Object.fromEntries(Object.entries(c.cost || {}).map(([k, v]) => [k, -v]));
        const notes = [];
        if (c.cost) notes.push(amounts(cost));
        if (c.outcomes.length > 1) notes.push(el('em', { text: 'could go either way' }));
        return button(c.label, () => answer(i), { disabled: !canAffordChoice(gs.save, c), note: notes.length ? notes : null });
      })),
    );
    return wrap;
  }, { className: 'event-dialog', dismissable: false });
}
