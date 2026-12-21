// Still portraits for lists and the codex, rendered by the same shaders as the
// live scene and cached as images.
import { createRenderer } from './gl/renderer.js';
import { planetLook, starLook } from './looks.js';
import { drawLife } from './lifeArt.js';

const SIZE = 144;
const cache = new Map();
let glCanvas;
let renderer;

function flat(color) {
  const c = document.createElement('canvas');
  c.width = SIZE;
  c.height = SIZE;
  const g = c.getContext('2d');
  g.fillStyle = `rgb(${color.map((v) => Math.round(v * 255)).join(',')})`;
  g.beginPath();
  g.arc(SIZE / 2, SIZE / 2, SIZE * 0.34, 0, 7);
  g.fill();
  return c.toDataURL();
}

function shoot(key, color, draw) {
  if (cache.has(key)) return cache.get(key);
  if (!glCanvas) {
    glCanvas = document.createElement('canvas');
    glCanvas.width = SIZE;
    glCanvas.height = SIZE;
    renderer = createRenderer(glCanvas, { preserve: true });
  }
  let url;
  if (renderer) {
    renderer.begin(SIZE, SIZE);
    draw(renderer);
    url = glCanvas.toDataURL();
  } else url = flat(color);
  cache.set(key, url);
  return url;
}

export function planetThumb(planet, seed = 0) {
  const look = planetLook(planet, seed);
  return shoot(`p${seed}:${planet.id}:${planet.class}`, look.uA, (r) => {
    r.planet(SIZE / 2, SIZE / 2, SIZE * (look.uRing ? 0.235 : 0.37), look, { light: [-0.6, -0.45, 0.62], time: 3, reveal: 1 });
  });
}

export function starThumb(cls, id = '') {
  const look = starLook(cls === 'BIN' ? 'G' : cls, 0.5, id || cls);
  return shoot(`s:${cls}:${id}`, look.uA, (r) => {
    if (cls === 'BIN') {
      r.star(SIZE * 0.36, SIZE * 0.42, SIZE * 0.14, look, { time: 2 });
      r.star(SIZE * 0.66, SIZE * 0.6, SIZE * 0.11, starLook('M', 0.5, 'twin'), { time: 2 });
    } else if (cls === 'ROGUE') {
      r.planet(SIZE / 2, SIZE / 2, SIZE * 0.34, planetLook({ id: 'rogue', class: 'ice' }), { light: [-0.75, -0.5, 0.12], time: 2, reveal: 1 });
    } else r.star(SIZE / 2, SIZE / 2, SIZE * { 0: 0.24, 1: 0.125, 2: 0.12, 3: 0.1 }[look.uKind], look, { time: 2 });
  });
}

export function lifeThumb(life) {
  const key = `l:${life.speciesName || ''}:${life.biochemistry}:${life.stage}`;
  if (cache.has(key)) return cache.get(key);
  const c = document.createElement('canvas');
  c.width = SIZE;
  c.height = SIZE;
  drawLife(c.getContext('2d'), SIZE / 2, SIZE / 2, SIZE * 0.41, life, 1.4);
  const url = c.toDataURL();
  cache.set(key, url);
  return url;
}
