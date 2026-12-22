import {
  QUAD_VS, PLANET_FS, STAR_FS, NEBULA_FS, SKY_FS,
} from './shaders.js';

const NEBULA_DOWNSCALE = 4;
const MASK_SIZE = 192;

function compile(gl, vs, fs) {
  const prog = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(sh));
    gl.attachShader(prog, sh);
  }
  gl.bindAttribLocation(prog, 0, 'aPos');
  gl.linkProgram(prog);
  const uniforms = {};
  const n = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS) || 0;
  for (let i = 0; i < n; i++) {
    const { name } = gl.getActiveUniform(prog, i);
    uniforms[name] = gl.getUniformLocation(prog, name);
  }
  return { prog, uniforms };
}

/** One seamless tile of stars, shared by all three parallax layers. */
function starTile() {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const g = c.getContext('2d');
  g.fillStyle = '#000';
  g.fillRect(0, 0, 512, 512);
  let s = 9137;
  const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const tints = ['#ffffff', '#cfe0ff', '#ffe6c4', '#ffd0c0'];
  for (let i = 0; i < 300; i++) {
    const big = rnd() > 0.965;
    g.globalAlpha = big ? 0.9 : 0.12 + rnd() ** 3 * 0.65;
    g.fillStyle = tints[Math.floor(rnd() * tints.length)];
    g.beginPath();
    g.arc(4 + rnd() * 504, 4 + rnd() * 504, big ? 1.15 : 0.4 + rnd() * 0.45, 0, 7);
    g.fill();
  }
  return c;
}

/** Thin WebGL layer: draws the sky and bodies in pixel coordinates. Returns null when WebGL is unavailable. */
export function createRenderer(canvas, { preserve = false } = {}) {
  const gl = canvas.getContext('webgl', {
    alpha: preserve, antialias: false, premultipliedAlpha: true, preserveDrawingBuffer: preserve, powerPreference: 'high-performance',
  });
  if (!gl) return null;

  let programs;
  let quad;
  let starTex;
  let maskTex;
  let nebTex;
  let nebFbo;
  let nebSize = [0, 0];

  function texture(repeat) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    return t;
  }

  function init() {
    programs = {
      planet: compile(gl, QUAD_VS, PLANET_FS),
      star: compile(gl, QUAD_VS, STAR_FS),
    };
    if (!preserve) {
      programs.nebula = compile(gl, QUAD_VS, NEBULA_FS);
      programs.sky = compile(gl, QUAD_VS, SKY_FS);
      starTex = texture(true);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, starTile());
      maskTex = texture(false);
      nebTex = texture(false);
      nebFbo = gl.createFramebuffer();
      nebSize = [0, 0];
    }
    quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  init();
  canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
  canvas.addEventListener('webglcontextrestored', init);

  function use(name, values) {
    const { prog, uniforms } = programs[name];
    gl.useProgram(prog);
    for (const [k, v] of Object.entries(values)) {
      const loc = uniforms[k];
      if (!loc) continue;
      if (typeof v === 'number') gl.uniform1f(loc, v);
      else if (v.length === 2) gl.uniform2f(loc, v[0], v[1]);
      else gl.uniform3f(loc, v[0], v[1], v[2]);
    }
    return uniforms;
  }
  function bind(uniforms, name, unit, tex) {
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.uniform1i(uniforms[name], unit);
  }
  const draw = () => gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

  return {
    gl,
    maskSize: MASK_SIZE,
    begin(w, h) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      this.view = [w, h];
      if (preserve) {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
      }
    },
    sky({
      cam, half, pan, time, seed, mask, tint, focus, dim = 1, home = 0,
    }) {
      const [w, h] = this.view;
      const nw = Math.max(2, Math.round(w / NEBULA_DOWNSCALE));
      const nh = Math.max(2, Math.round(h / NEBULA_DOWNSCALE));
      if (nebSize[0] !== nw || nebSize[1] !== nh) {
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, nebTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, nw, nh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        gl.bindFramebuffer(gl.FRAMEBUFFER, nebFbo);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, nebTex, 0);
        nebSize = [nw, nh];
      }
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, maskTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, mask);
      gl.disable(gl.BLEND);
      gl.bindFramebuffer(gl.FRAMEBUFFER, nebFbo);
      gl.viewport(0, 0, nw, nh);
      const full = { uCenter: [w / 2, h / 2], uSize: [w / 2, h / 2], uView: [w, h] };
      let u = use('nebula', {
        ...full, uHalf: half, uCam: cam, uTime: time, uSeed: seed, uTint: tint, uFocus: focus, uHome: home,
      });
      bind(u, 'uMask', 1, maskTex);
      draw();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      u = use('sky', { ...full, uPan: pan, uTime: time, uDim: dim });
      bind(u, 'uNeb', 0, nebTex);
      bind(u, 'uStars', 2, starTex);
      draw();
      gl.enable(gl.BLEND);
    },
    planet(x, y, r, look, {
      light, time, reveal = 1,
    }) {
      const extent = look.uRing ? 2.45 : 1.45;
      use('planet', {
        ...look, uCenter: [x, y], uSize: [r * extent, r * extent], uView: this.view, uExtent: extent, uPx: 1.3 / Math.max(1, r), uTime: time, uLight: light, uReveal: reveal,
      });
      draw();
    },
    star(x, y, r, look, { time }) {
      use('star', {
        ...look, uCenter: [x, y], uSize: [r * look.uExtent, r * look.uExtent], uView: this.view, uPx: 1.3 / Math.max(1, r), uTime: time,
      });
      draw();
    },
  };
}
