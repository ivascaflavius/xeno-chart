import { el } from '../components/dom.js';
import { icon, badge } from '../components/icons.js';
import {
  page, button, amounts, para, liveCanvas,
} from '../components/kit.js';
import { drawShip, hullHex } from '../../render/shipArt.js';
import { getAmount, capFor } from '../../systems/resources.js';
import { getModuleStatuses } from '../../systems/modules.js';
import { pendingOffers, nextMilestone } from '../../systems/upgrades.js';
import { UPGRADES } from '../../data/upgrades.js';
import {
  DRIFT_OXYGEN_DRAW, DRIFT_FOOD_DRAW, BURN_HYDROGEN_COST, BURN_HYDROGEN_FUEL,
} from '../../data/constants.js';
import { commissionDef } from '../../systems/commissions.js';
import { shipOf, twistDef } from '../../systems/setup.js';
import { helpButton } from '../help.js';
import { hasPerk } from '../../systems/perks.js';
import { PERKS } from '../../data/question.js';
import { playStinger, playDistressCue } from '../../audio/audioManager.js';

const store = (save, key) => {
  const v = getAmount(save, key);
  const cap = capFor(save, key);
  return el('div', { className: `store res-${key}` }, [
    el('span', { html: badge(key, 22) }), el('span', { text: key }),
    el('span', { className: 'bar' }, [el('i', { className: 'left', style: `width:${(v / cap) * 100}%` })]),
    el('span', { className: 'num', text: `${Math.round(v)}/${cap}` }),
  ]);
};

export function render(gs, stage, root) {
  const { save } = gs;
  const draw = () => {
    if (gs.screen !== 'SHIP') return;
    const offer = gs.offer();
    const hydrogen = getAmount(save, 'hydrogen');
    const cls = shipOf(save);
    const next = nextMilestone(save);
    const canBeacon = save.stranded && save.distressBeaconsUsed < gs.beaconMax();

    const offers = offer.length ? el('section', { className: 'offers' }, [
      el('h2', { text: pendingOffers(save) > 1 ? `Choose an upgrade (${pendingOffers(save)} waiting)` : 'Choose an upgrade' }),
      para(`Paid in hydrogen. You have ${Math.floor(hydrogen)}. Ice and gas giants give more.`, 'dim'),
      el('div', { className: 'offer-grid' }, offer.map((u) => el('div', { className: 'offer' }, [
        el('span', { className: 'offer-icon', html: icon(u.iconName, 24) }),
        el('b', { text: u.label }), para(u.effect),
        button('Install', () => { if (gs.installUpgrade(u.key).ok) { playStinger('notable'); draw(); } }, { kind: 'primary', disabled: hydrogen < u.cost, note: amounts({ hydrogen: -u.cost }) }),
      ]))),
      button('Pass on these three', () => { gs.skipOffer(); draw(); }, { kind: 'quiet' }),
    ]) : para(next ? `Next upgrade after ${next - save.stats.systemsVisited.length} more new system${next - save.stats.systemsVisited.length === 1 ? '' : 's'}.` : 'You have seen every upgrade offer.', 'dim');

    root.replaceChildren(page(save.shipName, () => gs.back(), [
      el('div', { className: 'ship-top' }, [
        liveCanvas('ship-art', (g, w, h, t) => {
          drawShip(g, w / 2, h * 0.45, Math.min(w * 0.5, h * 0.4), {
            hull: hullHex(save.hullColor), shipClass: save.shipClass, upgrades: save.upgrades, thrust: 0.12, t,
          });
        }),
        el('div', { className: 'ship-stores' }, [
          el('h2', { text: 'Tanks' }), ...['fuel', 'charge', 'oxygen', 'food'].map((k) => store(save, k)),
          el('h2', { text: 'Hold' }), ...['ore', 'ice', 'water', 'hydrogen'].map((k) => store(save, k)),
        ]),
      ]),
      offers,
      el('section', {}, [
        el('div', { className: 'title-row' }, [el('h2', { text: 'Modules' }), helpButton('supplies')]),
        el('ul', { className: 'modules' }, getModuleStatuses(save).map((m) => el('li', { className: m.disabled ? 'bad' : m.active ? 'on' : '' }, [
          el('span', { className: 'flow', html: `${badge(m.input, 22)}<svg viewBox="0 0 24 10" width="22"><path d="M1 5h20m-5-4 5 4-5 4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>${badge(m.output, 22)}` }),
          el('b', { text: m.label }), el('span', { className: 'dim', text: m.state }),
        ]))),
        el('div', { className: 'actions' }, [
          button('Drift 1 cycle', () => { gs.drift(); draw(); }, { note: amounts({ oxygen: -DRIFT_OXYGEN_DRAW, food: -DRIFT_FOOD_DRAW }), title: 'Wait while the modules work' }),
          save.rules >= 4 ? button('Burn hydrogen', () => { gs.burnHydrogen(); draw(); }, { disabled: !gs.canBurn(), note: amounts({ hydrogen: -BURN_HYDROGEN_COST, fuel: BURN_HYDROGEN_FUEL }) }) : null,
          save.moduleDisabled ? button('Repair', () => { gs.repairModule(); draw(); }, { disabled: !gs.canRepair(), note: gs.repairCost() ? amounts({ hydrogen: -gs.repairCost() }) : 'free' }) : null,
          button(`Send beacon (${gs.beaconMax() - save.distressBeaconsUsed} left)`, () => { if (gs.beacon().ok) playDistressCue(); draw(); }, { kind: canBeacon ? 'danger' : '', disabled: !canBeacon, title: canBeacon ? '' : 'Only when no jump is within reach' }),
        ]),
      ]),
      save.commission ? el('section', {}, [
        el('h2', { text: 'Commission' }),
        el('div', { className: `commission ${save.commission.state}` }, [el('b', { text: commissionDef(save.commission.key).label }), el('span', { className: 'dim', text: commissionDef(save.commission.key).text }), el('span', { className: 'num', text: { active: 'Under way', done: 'Complete', failed: 'Lost' }[save.commission.state] })]),
      ]) : null,
      el('section', {}, [
        el('h2', { text: 'Fittings' }),
        el('ul', { className: 'fittings' }, [
          el('li', {}, [el('b', { text: `${cls.label} hull` }), el('span', { className: 'dim', text: save.rules >= 5 ? cls.description : cls.before })]),
          save.twist ? el('li', {}, [el('b', { text: `Condition: ${twistDef(save.twist).label.toLowerCase()}` }), el('span', { className: 'dim', text: twistDef(save.twist).text })]) : null,
          ...Object.entries(PERKS).filter(([k]) => hasPerk(save, k)).map(([, p]) => el('li', { className: 'gift' }, [el('b', { text: p.label }), el('span', { className: 'dim', text: p.effect })])),
          ...save.upgrades.map((k) => UPGRADES.find((u) => u.key === k)).map((u) => el('li', {}, [el('b', { text: u.label }), el('span', { className: 'dim', text: u.effect })])),
        ]),
      ]),
    ].filter(Boolean), { wide: true, className: 'broad ship-page' }));
  };
  draw();
}
