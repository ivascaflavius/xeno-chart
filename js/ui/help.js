// How to play, in pictures. Each topic is a title, a small moving diagram and
// two or three sentences. The same topics open on their own from the "?"
// buttons around the game.
import { el } from './components/dom.js';
import {
  dialog, button, para, liveCanvas, page, iconOnly,
} from './components/kit.js';
import { badge } from './components/icons.js';
import { drawLife } from '../render/lifeArt.js';
import { drawShip } from '../render/shipArt.js';

const BRASS = '#e3b35b';
const MINT = '#6ff0c0';
const CORAL = '#ff7a66';
const ICE = '#8fc4ff';
const VELLUM = '#f0e9d6';
const DIM = '#a6aecb';
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const label = (g, s, x, y, color = DIM, align = 'center', size = 12) => { g.font = `600 ${size}px "Albert Sans", system-ui, sans-serif`; g.textAlign = align; g.fillStyle = color; g.fillText(s, x, y); };
const dot = (g, x, y, r, color) => { g.fillStyle = color; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); };
function star(g, x, y, r, color) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r * 4);
  gr.addColorStop(0, '#fff'); gr.addColorStop(0.2, color); gr.addColorStop(0.45, `${color}44`); gr.addColorStop(1, `${color}00`);
  g.fillStyle = gr;
  g.fillRect(x - r * 4, y - r * 4, r * 8, r * 8);
}

// Three wedges sweep in one after another, and the stars outside them go dark.
function wedges(g, w, h, t) {
  const k = (t % 9) / 1.6;
  const home = { x: w * 0.68, y: h * 0.36 };
  const from = [{ x: w * 0.12, y: h * 0.3, s: 0.3 }, { x: w * 0.36, y: h * 0.9, s: 0.24 }, { x: w * 0.93, y: h * 0.88, s: 0.2 }];
  const inside = (p, f) => { const d = Math.atan2(p.y - f.y, p.x - f.x) - Math.atan2(home.y - f.y, home.x - f.x); return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) < f.s; };
  g.save();
  g.globalCompositeOperation = 'lighter';
  from.forEach((f, i) => {
    const a = clamp(k - i, 0, 1);
    if (!a) return;
    const dir = Math.atan2(home.y - f.y, home.x - f.x);
    g.fillStyle = `rgba(111,240,192,${0.17 * a})`;
    g.beginPath(); g.moveTo(f.x, f.y); g.arc(f.x, f.y, w * 0.95 * a, dir - f.s, dir + f.s); g.fill();
  });
  g.restore();
  let left = 0;
  for (let i = 0; i < 34; i++) {
    const p = { x: ((i * 0.7549) % 1) * w * 0.94 + w * 0.03, y: ((i * 0.5698 + 0.13) % 1) * h * 0.86 + h * 0.07 };
    const ok = from.every((f, j) => k < j + 0.6 || inside(p, f));
    if (ok) left += 1;
    dot(g, p.x, p.y, ok ? 2.4 : 1.6, ok ? VELLUM : 'rgba(143,152,189,.3)');
  }
  from.forEach((f, i) => { if (k > i - 0.2) drawLife(g, f.x, f.y, h * 0.09, { biochemistry: 'carbon-dna', stage: i === 1 ? 'simple' : 'microbial', speciesName: `help${i}` }, t); });
  const done = k > 3.2;
  star(g, home.x, home.y, done ? 6 : 2.6, done ? MINT : VELLUM);
  if (done) { g.strokeStyle = MINT; g.lineWidth = 1.5; const f = (t * 0.7) % 1; g.globalAlpha = 1 - f; g.beginPath(); g.arc(home.x, home.y, 8 + f * 20, 0, 7); g.stroke(); g.globalAlpha = 1; }
  label(g, k < 0.3 ? 'Every star is possible' : done ? 'The Origin' : `${left + 1} stars still fit`, w / 2, h - 8, done ? MINT : VELLUM);
}

// The point homes in, and the two waves become one.
function tuning(g, w, h, t) {
  const p = (t % 6) / 6;
  const m = p < 0.65 ? clamp(p / 0.6, 0, 1) ** 1.4 : 1;
  const wave = (f, ph, noise, color, lw) => {
    g.strokeStyle = color; g.lineWidth = lw; g.beginPath();
    for (let x = 0; x <= w; x += 3) g[x ? 'lineTo' : 'moveTo'](x, h * 0.3 + (Math.sin((x / w) * f + ph) * 0.7 + (noise ? (Math.sin(x * 12.9 + Math.floor(t * 18)) * noise) : 0)) * h * 0.17);
    g.stroke();
  };
  wave(26, 0.6, (1 - m) * 0.7, 'rgba(240,233,214,.65)', 1.4);
  wave(16 + 10 * m, 3 - 2.4 * m, 0, m > 0.95 ? MINT : BRASS, 2.2);
  const box = { x: w * 0.14, y: h * 0.56, w: w * 0.44, h: h * 0.36 };
  g.strokeStyle = 'rgba(227,179,91,.35)'; g.lineWidth = 1; g.strokeRect(box.x, box.y, box.w, box.h);
  const x = box.x + box.w * (0.12 + 0.62 * m);
  const y = box.y + box.h * (0.82 - 0.5 * m) + Math.sin(m * 9) * 6 * (1 - m);
  dot(g, x, y, 9 + m * 10, m > 0.95 ? 'rgba(111,240,192,.25)' : 'rgba(227,179,91,.2)');
  dot(g, x, y, 5, m > 0.95 ? MINT : VELLUM);
  const word = m > 0.95 ? ['Clean', MINT] : m > 0.7 ? ['Good', BRASS] : ['Rough', DIM];
  g.font = '400 24px Forum, Georgia, serif'; g.textAlign = 'left'; g.fillStyle = word[1]; g.fillText(word[0], w * 0.65, h * 0.78);
}

// The bore goes down, the pile and the risk go up.
function drilling(g, w, h, t) {
  const pass = Math.min(4, Math.floor((t % 8) / 1.5));
  const risk = [0, 7, 16, 28, 42][pass];
  const got = [9, 20, 33, 49, 69][pass];
  const cx = w * 0.3;
  const top = h * 0.3;
  g.fillStyle = '#3c2a26'; g.fillRect(0, top, w * 0.58, h - top);
  g.fillStyle = '#54382f'; g.fillRect(0, top, w * 0.58, 5);
  for (let i = 0; i < 16; i++) dot(g, ((i * 0.7549) % 1) * w * 0.56 + 6, top + 16 + ((i * 0.5698) % 1) * (h - top - 24), 2 + (i % 3), i % 4 ? '#6a4a3e' : BRASS);
  const depth = (h - top - 14) * ((pass + 0.4 + 0.6 * clamp(((t % 8) % 1.5) / 0.7, 0, 1)) / 5);
  g.fillStyle = '#0c0a14'; g.fillRect(cx - 7, top, 14, depth);
  if (risk >= 28) { g.strokeStyle = CORAL; g.lineWidth = 1.5; for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(cx + (i % 2 ? 8 : -8), top + depth * (0.25 + i * 0.16)); g.lineTo(cx + (i % 2 ? 1 : -1) * (20 + i * 5), top + depth * (0.2 + i * 0.17)); g.stroke(); } }
  g.strokeStyle = '#d7dbe6'; g.lineWidth = 2; g.beginPath(); g.moveTo(cx - 13, top); g.lineTo(cx, top - 32); g.lineTo(cx + 13, top); g.moveTo(cx - 7, top - 15); g.lineTo(cx + 7, top - 15); g.stroke();
  const x = w * 0.64;
  label(g, `Pass ${pass + 1}`, x, h * 0.26, VELLUM, 'left', 14);
  label(g, `In the hopper: ${got}`, x, h * 0.44, DIM, 'left');
  g.fillStyle = 'rgba(4,7,20,.8)'; g.fillRect(x, h * 0.5, w * 0.3, 8);
  g.fillStyle = BRASS; g.fillRect(x, h * 0.5, w * 0.3 * (got / 69), 8);
  label(g, `Chance of collapse: ${risk}%`, x, h * 0.72, DIM, 'left');
  g.fillStyle = 'rgba(4,7,20,.8)'; g.fillRect(x, h * 0.78, w * 0.3, 8);
  g.fillStyle = risk >= 28 ? CORAL : risk >= 14 ? BRASS : MINT; g.fillRect(x, h * 0.78, w * 0.3 * Math.max(0.03, risk / 55), 8);
}

// A jump arcs from one star to the next, inside the ring of reach.
function jumping(g, w, h, t) {
  const a = { x: w * 0.26, y: h * 0.62 };
  const stars = [{ x: w * 0.55, y: h * 0.34, c: '#ffd68a', hint: true }, { x: w * 0.46, y: h * 0.84, c: '#ff9a6c' }, { x: w * 0.86, y: h * 0.5, c: '#aebfff' }];
  g.setLineDash([2, 6]); g.strokeStyle = 'rgba(227,179,91,.65)'; g.lineWidth = 1.5; g.beginPath(); g.arc(a.x, a.y, w * 0.4, 0, 7); g.stroke(); g.setLineDash([]);
  label(g, 'Fuel reach', a.x + w * 0.31, a.y - w * 0.31 > 12 ? a.y - w * 0.3 : 14, BRASS, 'left');
  star(g, a.x, a.y, 5, '#ffe9a4');
  stars.forEach((s) => star(g, s.x, s.y, 4.4, s.c));
  g.strokeStyle = MINT; g.lineWidth = 1.6; g.beginPath(); g.arc(stars[0].x - 13, stars[0].y - 11, 3.6, 0, 7); g.stroke();
  label(g, 'hint of life', stars[0].x, stars[0].y + 26, MINT);
  label(g, 'out of reach', stars[2].x, stars[2].y + 26, DIM);
  const f = clamp(((t % 5) - 1) / 1.6, 0, 1);
  const e = f < 0.5 ? 4 * f ** 3 : 1 - ((-2 * f + 2) ** 3) / 2;
  const x = a.x + (stars[0].x - a.x) * e + 12 * (1 - e);
  const y = a.y + (stars[0].y - a.y) * e - 14 * (1 - e);
  drawShip(g, x, y, 11, { angle: Math.atan2(stars[0].y - a.y, stars[0].x - a.x) + Math.PI / 2, thrust: f > 0 && f < 1 ? 1 : 0.2, t });
}

// From the whole spiral down to one world.
function zooming(g, w, h, t) {
  const steps = ['Galaxy', 'System', 'Planet'];
  const now = Math.floor(t / 1.8) % 3;
  steps.forEach((s, i) => {
    const x = w * (0.18 + i * 0.32);
    const y = h * 0.44;
    const R = Math.min(w * 0.13, h * 0.34);
    g.globalAlpha = i === now ? 1 : 0.5;
    g.strokeStyle = i === now ? BRASS : 'rgba(143,152,189,.4)'; g.lineWidth = 1.5; g.beginPath(); g.arc(x, y, R, 0, 7); g.stroke();
    if (i === 0) for (let j = 0; j < 90; j++) { const r = (j / 90) * R * 0.88; const a = Math.log(j + 2) * 2.3 + (j % 2) * Math.PI + t * 0.08; dot(g, x + Math.cos(a) * r + Math.sin(j * 9) * 2, y + Math.sin(a) * r + Math.cos(j * 7) * 2, 1, j < 16 ? '#ffe9c0' : ICE); }
    if (i === 1) { star(g, x, y, 4.5, '#ffd68a'); for (let j = 1; j < 4; j++) { g.strokeStyle = j === 2 ? 'rgba(111,240,192,.5)' : 'rgba(143,152,189,.4)'; g.lineWidth = 1; g.beginPath(); g.ellipse(x, y, R * 0.27 * j, R * 0.19 * j, 0, 0, 7); g.stroke(); const a = t / j + j; dot(g, x + Math.cos(a) * R * 0.27 * j, y + Math.sin(a) * R * 0.19 * j, 2.6, j === 2 ? MINT : VELLUM); } }
    if (i === 2) { const gr = g.createRadialGradient(x - R * 0.25, y - R * 0.25, 2, x, y, R * 0.66); gr.addColorStop(0, '#6cb8ff'); gr.addColorStop(0.6, '#24608c'); gr.addColorStop(1, '#081028'); g.fillStyle = gr; g.beginPath(); g.arc(x, y, R * 0.62, 0, 7); g.fill(); }
    label(g, s, x, h - 10, i === now ? VELLUM : DIM);
    if (i < 2) { g.strokeStyle = DIM; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x + R + 5, y); g.lineTo(x + w * 0.32 - R - 6, y); g.moveTo(x + w * 0.32 - R - 11, y - 4); g.lineTo(x + w * 0.32 - R - 6, y); g.lineTo(x + w * 0.32 - R - 11, y + 4); g.stroke(); }
  });
  g.globalAlpha = 1;
}

function flows() {
  const row = (from, to, by) => el('div', { className: 'flow-row' }, [
    el('span', { className: `flow-end res-${from}` }, [el('span', { html: badge(from, 26) }), el('b', { text: from })]),
    el('span', { className: 'flow-mid' }, [el('i'), el('small', { text: by })]),
    el('span', { className: 'flow-end' }, to.map((k) => el('span', { className: `flow-out res-${k}` }, [el('span', { html: badge(k, 26) }), el('b', { text: k })]))),
  ]);
  return el('div', { className: 'flows' }, [row('ore', ['fuel'], 'Refinery'), row('ice', ['oxygen', 'hydrogen'], 'Electrolysis'), row('water', ['food', 'oxygen'], 'Hydroponics'), row('fuel', ['charge'], 'Reactor')]);
}

const art = (draw) => () => liveCanvas('help-art', draw);

export const TOPICS = [
  {
    key: 'goal', title: 'Your goal', art: art(wedges),
    text: ['Carbon life here, DNA and RNA alike, came from one world: the Origin. Each species you sample draws a wedge on your map, and the Origin is always inside it.', 'In Expedition mode nobody marks it for you. Diamonds show the stars that still fit. In Relaxed mode the map marks it after three bearings.'],
    facts: ['It circles a living star, not a dead one.', 'It has exactly three planets.', 'It lies within 126 light-years of where you set out.', 'An ancient genome means home is within 45 light-years. A young one means it is further than that.'],
  },
  {
    key: 'around', title: 'Getting around', art: art(zooming),
    text: ['It is all one view. Scroll or pinch to go from the whole galaxy down to a single planet, and drag to move the map.', 'Tap a star to plan a jump, or a planet to visit it.'],
  },
  {
    key: 'scan', title: 'Survey, then scan', art: art(tuning),
    text: ['A survey charts the stars around you and picks up clues. Oxygen is often life, though not always.', 'A scan reads the system you are in. Drag the point and follow the heat: colour, sound and small buzzes all say warmer or colder. On a good signal the pad closes in so you can fine-tune. Good shows life and wormholes. Clean also enriches deposits, gives hydrogen back and sharpens the bearings you take there.', 'Auto-tune costs extra charge and stops at good.'],
  },
  {
    key: 'drill', title: 'Drilling', art: art(drilling),
    text: ['Each pass brings up more and is likelier to bring the shaft down. Nothing is yours until you haul it up, and each planet gets one session.', 'Now and then a pass hits a rich vein: much more ore, and more risk. Fill the hold does the safe part for you.'],
  },
  {
    key: 'fill', title: 'Fill the hold',
    text: ['Drills every planet here with safe or nearly safe passes, one after another, until the hold is full or air runs low.', 'It closes the planets it works, so drill a rich one by hand first to get more from it.'],
  },
  {
    key: 'supplies', title: 'Staying alive', art: flows,
    text: ['What you drill feeds the ship. Modules turn it into what you need, a little each cycle, and rest when a tank is full.', 'Longer jumps use more air and food, and past 14 light-years they burn fuel twice as fast.', 'The further you are from where you set out, the harder the recyclers work, so every jump out there takes more oxygen and food. Leave with ice and water in the hold.'],
  },
  {
    key: 'jump', title: 'Choosing a jump', art: art(jumping),
    text: ['The dotted ring is as far as your fuel goes. Tap a star to see the cost, what you would arrive with, the clues, and whether it could be the Origin.', 'Pin a star to come back to, or cross out one you do not believe in. Your notes stay on the map and change nothing else.'],
  },
  {
    key: 'trouble', title: 'When you run low',
    text: ['Drift for a cycle to let the modules work. Burn 5 hydrogen for 5 fuel, or spend 4 to restart a broken module. The Standard ship repairs for free.', 'If no jump is in reach you can call for fuel, three times a run. If oxygen or food hits zero you have five cycles to fix it.'],
  },
  {
    key: 'stars', title: 'Special stars',
    text: ['Leaving a black hole takes half the fuel. A pulsar sharpens every bearing. Red giants give fuel, remnants give ore, white dwarfs oxygen, rogue planets ice, and magnetars and blue giants charge.', 'A star with no planets has nothing to scan, so it goes in your codex on arrival. A living one has a clear view: it tops up your charge and charts every star within 26 light-years.', 'Apart from black holes, each star can be used once.'],
  },
  {
    key: 'others', title: 'Other kinds of life',
    text: ['Silicon, mirror and polymer life each began somewhere else. Their wedges have their own colours, and two are enough for the map to mark the spot. ', 'Finding the carbon Origin wins the run, and nothing after that can undo it. Every Origin you find also gives the ship a lasting gift, points toward the others, and opens old roads that come out a few jumps short of them.', 'Together they answer a question the first one raises.'],
  },
  {
    key: 'refits', title: 'Upgrades and extra goals',
    text: ['Upgrades are offered as you visit new systems, and paid for in hydrogen from ice, gas giants and clean scans.', 'A commission is an extra goal you can take before your first jump, worth 150 points.', 'The daily map and the weekly galaxy are the same for everyone. Each week flies under a condition, such as thinner air. Earn achievements to use conditions in a custom launch.'],
  },
];

const body = (t) => [
  t.art ? t.art() : null,
  ...t.text.map((p) => para(p)),
  t.facts ? el('ul', { className: 'help-facts' }, t.facts.map((f) => el('li', { text: f }))) : null,
].filter(Boolean);

/** One topic on its own, over whatever is on screen. */
export function helpDialog(key) {
  const t = TOPICS.find((q) => q.key === key);
  dialog((close) => [el('h2', { text: t.title }), ...body(t), el('div', { className: 'actions' }, [button('Got it', close, { kind: 'primary' })])], { className: 'help-dialog' });
}

/** A small "?" that opens one topic. */
export const helpButton = (key) => iconOnly('help', `Help: ${TOPICS.find((q) => q.key === key).title.toLowerCase()}`, () => helpDialog(key), { className: 'small ask' });

export function help(gs, stage, root, { onGuide }) {
  const jump = (key) => root.querySelector(`#help-${key}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  root.replaceChildren(page('How to play', () => gs.back(), [
    el('div', { className: 'help-side' }, [
      el('div', { className: 'help-top' }, [
        para('Prefer to learn by doing? The guided flight takes about three minutes.'),
        button('Start a guided flight', onGuide, { kind: 'primary', iconName: 'rocket' }),
      ]),
      el('nav', { className: 'filters', 'aria-label': 'Topics' }, TOPICS.map((t) => el('button', { type: 'button', className: 'filter', text: t.title, onClick: () => jump(t.key) }))),
    ]),
    el('div', { className: 'help-topics' }, TOPICS.map((t) => el('section', { className: 'help', id: `help-${t.key}` }, [el('h2', { text: t.title }), ...body(t)]))),
  ], { className: 'broad help-page' }));
}
