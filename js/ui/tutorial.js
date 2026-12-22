// The guided first flight: five short prompts inside a real run. Each one is
// worked out from the save, so it never gets out of step with what the player
// actually did, and any of it can be done early or in another order.
import { el } from './components/dom.js';
import { button, para } from './components/kit.js';
import { canDrill } from '../systems/drill.js';

const TOTAL = 5;

/** The prompt that fits right now, or null. `target` names the control to light up. */
export function coachStep(gs) {
  const { save } = gs;
  const t = save.tutorial;
  if (!t || t.done || save.gameOver) return null;
  const here = gs.currentSystem();
  const sampled = Object.keys(save.sampledPlanets).length;
  const quality = save.scanQuality[here.id];
  if (save.stats.jumpsMade > 0) {
    return {
      key: 'done', n: TOTAL, title: 'That is the whole loop', text: 'Scan, sample, drill, jump. Every sample rules out more stars, until one is left. Good hunting.', next: 'Finish',
    };
  }
  if (!quality) return { key: 'scan', n: 1, title: 'Listen to this system', text: 'Tap Scan system, then drag the point and follow the heat. Lift your finger when it says Clean.', target: 'scan' };
  if (quality === 'rough') return { key: 'rescan', n: 1, title: 'Still some static', text: 'Something is hiding in it. Scan again and get closer, or let the ship auto-tune.', target: 'scan' };
  if (!sampled) {
    const alive = here.planets.find((p) => gs.lifeVisible(p));
    if (alive) {
      const letter = String.fromCharCode(65 + alive.index);
      return gs.view === 'planet' && gs.selectedPlanetId === alive.id
        ? { key: 'sample', n: 2, title: 'Something lives here', text: 'Take a sample. Its genome remembers which way home is.', target: 'sample' }
        : { key: 'visit', n: 2, title: 'Something lives here', text: `Planet ${letter} has a green mark. Go and look.`, target: `planet-${alive.id}` };
    }
  }
  if (sampled && !t.seen.wedge) return { key: 'wedge', n: 3, title: 'Now you have a bearing', text: 'It is drawn on your chart as a green wedge. The first life is somewhere inside it.', next: 'Show me', show: true };
  if (sampled && !t.seen.read) return { key: 'read', n: 3, title: 'Read the wedge', text: 'Every star outside it is ruled out. A second sample, from another system, cuts the rest down again.', next: 'Got it' };
  if (!save.stats.totalHauled && (save.drill || here.planets.some((p) => canDrill(save, p)))) {
    if (save.drill) return { key: 'haul', n: 4, title: 'Not yours yet', text: 'Each pass brings up more and is likelier to collapse the shaft. Haul it up while you are ahead. This ground is soft, so three passes are safe.', target: 'haul' };
    const site = here.planets.find((p) => canDrill(save, p) && 'ore' in p.minerals) || here.planets.find((p) => canDrill(save, p));
    return gs.view === 'planet' && gs.selectedPlanet() && canDrill(save, gs.selectedPlanet())
      ? { key: 'drill', n: 4, title: 'Stock up before you leave', text: 'Ore becomes fuel, ice becomes air, water becomes food. Tap Drill.', target: 'drill' }
      : { key: 'site', n: 4, title: 'Stock up before you leave', text: `Planet ${String.fromCharCode(65 + site.index)} has something worth drilling for. Or tap Fill the hold to work every safe site at once.`, target: `planet-${site.id}` };
  }
  if (gs.view !== 'galaxy') return { key: 'chart', n: 5, title: 'Time to move on', text: 'Go back to the chart to choose where next.', target: 'chart' };
  const known = Object.keys(save.discoveries).length > 1;
  if (!known && gs.unchartedNearby().length) return { key: 'survey', n: 5, title: 'See what is near', text: 'A survey charts the stars around you and picks up clues, such as oxygen in the light.', target: 'survey' };
  return gs.selectedSystemId
    ? { key: 'jump', n: 5, title: 'Ready when you are', text: 'The card shows what the jump costs and what you would have left.', target: 'jump' }
    : { key: 'pick', n: 5, title: 'Pick a star', text: 'Tap one inside the wedge. A small green ring beside a star means a hint of life. Diamonds mark stars that could be the Origin.' };
}

export function endTutorial(gs) {
  gs.save.tutorial = { ...gs.save.tutorial, done: true };
  gs.global.tutorialDone = true;
  gs.persistSave();
  gs.persistGlobal();
}

/** The prompt as a card, or null when there is nothing to say. */
export function coachCard(gs, stage, redraw) {
  const step = coachStep(gs);
  if (!step) return null;
  const go = () => {
    if (step.key === 'done') endTutorial(gs);
    if (step.key === 'wedge') { gs.save.tutorial.seen.wedge = true; gs.focus('galaxy'); stage.overview(); }
    if (step.key === 'read') { gs.save.tutorial.seen.read = true; stage.recentre(); }
    gs.persistSave();
    redraw();
  };
  return el('section', { className: 'coach', role: 'status', 'aria-label': 'Guided flight' }, [
    step.key === 'done' ? null : el('button', { type: 'button', className: 'coach-skip', text: 'Skip', 'aria-label': 'Skip the guide', onClick: () => { endTutorial(gs); redraw(); } }),
    el('div', { className: 'coach-steps', 'aria-label': `Step ${step.n} of ${TOTAL}` }, Array.from({ length: TOTAL }, (_, i) => el('i', { className: i < step.n ? 'on' : '' }))),
    el('h3', { text: step.title }),
    para(step.text),
    step.next ? button(step.next, go, { kind: 'primary' }) : null,
  ]);
}

/** Lights up the control the current prompt is about. */
export function markTarget(gs, root) {
  root.querySelectorAll('.lit').forEach((n) => n.classList.remove('lit'));
  const target = coachStep(gs)?.target;
  // the same action can be offered twice, such as the arrow and the button back to the chart
  if (target) root.querySelectorAll(`[data-coach="${CSS.escape(target)}"]`).forEach((n) => n.classList.add('lit'));
  if (target?.startsWith('planet-') && coachStep(gs).key === 'site') root.querySelector('[data-coach="fill"]')?.classList.add('lit');
}
