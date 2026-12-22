// The big beats: meeting a species, answering an encounter, finding the Origin.
import { el } from './components/dom.js';
import { button, dialog, para, liveCanvas, amounts } from './components/kit.js';
import { drawLife, chemColor } from '../render/lifeArt.js';
import { canAffordChoice } from '../systems/events.js';
import { drawTree, sharePicture } from '../render/finaleArt.js';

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
  if (result.origin) quest = `This is where ${FAMILY_NAME[result.family]} life began. One of the four Origins found.`;
  else if (result.deduce && carbon && result.gainedBearing) {
    const where = result.age?.key === 'ancient' ? `The genome is ancient: home is within ${result.age.far} light-years of here.` : `The genome is young: home is at least ${result.age.near} light-years from here.`;
    const left = result.pinpointed ? 'Only one star fits. The Origin is on your chart.' : result.wasLeft ? `${result.left} of ${result.wasLeft} stars still fit.` : `${result.left} stars could be the Origin.`;
    quest = `${where} ${left}`;
  } else if (result.pinpointed) quest = `${result.needed === 3 ? 'Three' : 'Two'} bearings cross at one star. ${carbon ? 'The Origin' : `The origin of ${FAMILY_NAME[result.family]} life`} is on your chart.`;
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

export function showOrigin(gs, result) {
  dialog((close) => [
    liveCanvas('specimen-art', (g, w, h, t) => {
      const R = Math.min(w, h) * 0.5;
      const gr = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, R * 1.6);
      gr.addColorStop(0, 'rgba(111,240,192,.22)');
      gr.addColorStop(1, 'rgba(111,240,192,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, w, h);
      drawTree(g, w / 2, h / 2, R * 0.88, gs.save, t);
    }),
    el('div', { className: 'specimen-text' }, [
      el('h2', { text: 'Vita prima' }),
      para('The first living thing. Everything you sampled on the way here, and everything that ever wondered about it, is a branch of this one tree.'),
      para(`${gs.save.stats.jumpsMade} jumps, ${gs.save.stats.lifeFound} species, one answer.`, 'good strong'),
      el('div', { className: 'actions' }, [
        button('Keep exploring', close),
        button('Save picture', () => sharePicture(gs.save), { iconName: 'exportIcon' }),
        button('Send the chart home', () => { close(); gs.finishRun(); }, { kind: 'primary' }),
      ]),
    ]),
  ], { className: 'specimen origin', dismissable: false });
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
          r.charted ? para(`${r.charted} new system${r.charted === 1 ? '' : 's'} on your chart.`, 'good') : null,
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
