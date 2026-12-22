// Generative score. A slow pad, a low drone and occasional bells, all picked
// from a scale set by the star you're at. When life support is failing the
// harmony narrows, the filter closes and a pulse creeps in.
let ctx = null;
let out = null;
let filter = null;
let echo = null;
let timer = null;
let mood = { star: 'menu', danger: 0, home: 0 };
let step = 0;

const MODES = {
  bright: [0, 2, 4, 7, 9, 11, 14], // major with a sixth
  calm: [0, 2, 3, 7, 9, 10, 14], // dorian
  strange: [0, 2, 4, 6, 9, 11, 14], // lydian
  dark: [0, 1, 5, 7, 8, 12, 13], // phrygian
};
const STAR_MOOD = {
  menu: ['calm', 50], O: ['bright', 57], B: ['bright', 55], A: ['bright', 53], F: ['bright', 52], G: ['bright', 50], K: ['calm', 50], M: ['calm', 48], RG: ['calm', 45], BG: ['strange', 55], BIN: ['strange', 52], WD: ['strange', 57], NS: ['strange', 47], MAG: ['dark', 47], SNR: ['strange', 45], BH: ['dark', 41], ROGUE: ['dark', 43],
};
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

function voice(freq, at, length, level, type = 'sine', detune = 0, attack = 0.35) {
  const o = ctx.createOscillator();
  const v = ctx.createGain();
  o.type = type;
  o.frequency.value = freq;
  o.detune.value = detune;
  v.gain.setValueAtTime(0.0001, at);
  v.gain.linearRampToValueAtTime(level, at + length * attack);
  v.gain.linearRampToValueAtTime(0.0001, at + length);
  o.connect(v);
  v.connect(filter);
  o.start(at);
  o.stop(at + length + 0.05);
  return v;
}

function bell(freq, at, level) {
  const o = ctx.createOscillator();
  const v = ctx.createGain();
  o.frequency.value = freq;
  v.gain.setValueAtTime(0.0001, at);
  v.gain.exponentialRampToValueAtTime(level, at + 0.012);
  v.gain.exponentialRampToValueAtTime(0.0001, at + 2.8);
  o.connect(v);
  v.connect(echo);
  v.connect(out);
  o.start(at);
  o.stop(at + 3);
}

function bar() {
  if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime + 0.05;
  const [modeName, root] = STAR_MOOD[mood.star] || STAR_MOOD.menu;
  const scale = mood.danger ? MODES.dark : MODES[modeName];
  const degrees = [[0, 3, 5], [1, 3, 6], [0, 2, 4], [2, 4, 6]][step % 4];
  filter.frequency.setTargetAtTime(mood.danger ? 420 : 950, now, 2);
  voice(hz(root - 12), now, 9.5, 0.12, 'sine');
  voice(hz(root - 24), now, 9.5, 0.09, 'triangle');
  for (const d of degrees) {
    voice(hz(root + scale[d]), now, 9, 0.042, 'sawtooth', -6);
    voice(hz(root + scale[d]), now + 0.1, 9, 0.042, 'sawtooth', 7);
  }
  const bells = mood.danger ? 0 : 1 + Math.floor(Math.random() * 3);
  for (let i = 0; i < bells; i++) {
    bell(hz(root + 24 + scale[Math.floor(Math.random() * scale.length)]), now + Math.random() * 6.5, 0.022 + Math.random() * 0.025);
  }
  // Near the Origin a slow five-note call rises out of the score, louder with every jump.
  if (mood.home > 0 && !mood.danger) {
    [0, 4, 7, 11, 14].forEach((n, i) => {
      voice(hz(root + 12 + n), now + 1 + i * 0.7, 2.6, 0.02 + 0.05 * mood.home, 'sine', 0, 0.2);
      if (mood.home > 0.45) bell(hz(root + 24 + n), now + 1 + i * 0.7, 0.012 + 0.03 * mood.home);
    });
  }
  if (mood.danger) for (let i = 0; i < 7; i++) voice(hz(root - 24), now + i, 0.55, 0.2, 'sine', 0, 0.08);
  step += 1;
}

/** Starts or stops the score. Safe to call repeatedly; needs a context already unlocked by a tap. */
export function setMusic(audioCtx, destination, on) {
  if (!audioCtx) return;
  if (!out) {
    ctx = audioCtx;
    out = ctx.createGain();
    out.gain.value = 0;
    out.connect(destination);
    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    filter.connect(out);
    echo = ctx.createDelay(2);
    echo.delayTime.value = 0.62;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.46;
    echo.connect(feedback);
    feedback.connect(echo);
    echo.connect(out);
    filter.connect(echo);
  }
  out.gain.setTargetAtTime(on ? 0.8 : 0, ctx.currentTime, 0.8);
  if (on && !timer) { bar(); timer = setInterval(bar, 7000); }
  if (!on && timer) { clearInterval(timer); timer = null; }
}

export function setMood(next) { mood = { ...mood, ...next }; }
