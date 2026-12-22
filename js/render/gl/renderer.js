import {
  QUAD_VS, PLANET_FS, STAR_FS, NEBULA_FS, SKY_FS,
} from './shaders.js';

const MASK_SIZE = 192;

// Compiling is slow on Windows, where every shader is translated for Direct3D
// first. So programs are only started here, all at once, and asked for later:
// touching one before it is done would freeze the page until it is.
function begin(gl, vs, fs) {
  const prog = gl.createProgram();
  const shaders = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    gl.attachShader(prog, sh);
    return sh;
  });
  gl.bindAttribLocation(prog, 0, 'aPos');
  gl.linkProgram(prog);
  return { prog, shaders, uniforms: null };
}
function finish(gl, p) {
  if (!gl.getProgramParameter(p.prog, gl.LINK_STATUS) && !gl.isContextLost()) {
    throw new Error(p.shaders.map((sh) => gl.getShaderInfoLog(sh)).join('\n') || gl.getProgramInfoLog(p.prog) || 'shader did not link');
  }
  p.uniforms = {};
  const n = gl.getProgramParameter(p.prog, gl.ACTIVE_UNIFORMS) || 0;
  for (let i = 0; i < n; i++) {
    const { name } = gl.getActiveUniform(p.prog, i);
    p.uniforms[name] = gl.getUniformLocation(p.prog, name);
  }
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
export function createRenderer(canvas) {
  const gl = canvas.getContext('webgl', {
    alpha: false, antialias: false, premultipliedAlpha: true, powerPreference: 'high-performance',
  });
  if (!gl) return null;

  const parallel = gl.getExtension('KHR_parallel_shader_compile');
  let programs;
  let ready = false;
  let failed = false;
  let quad;
  let starTex;
  let maskTex;
  let nebTex;
  let nebFbo;
  let nebSize = [0, 0];
  let shotTex;
  let shotFbo;
  let shotSize = 0;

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
    ready = false;
    programs = {
      planet: begin(gl, QUAD_VS, PLANET_FS),
      star: begin(gl, QUAD_VS, STAR_FS),
      nebula: begin(gl, QUAD_VS, NEBULA_FS),
      sky: begin(gl, QUAD_VS, SKY_FS),
    };
    starTex = texture(true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, starTile());
    maskTex = texture(false);
    nebTex = texture(false);
    nebFbo = gl.createFramebuffer();
    nebSize = [0, 0];
    shotSize = 0;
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
    get failed() { return failed; },
    /** 0..1, how many of the shaders are done. */
    progress() {
      if (ready) return 1;
      const list = Object.values(programs);
      return list.filter((p) => p.uniforms || (parallel && gl.getProgramParameter(p.prog, parallel.COMPLETION_STATUS_KHR))).length / list.length;
    },
    /** True once everything can be drawn. Never waits, except on browsers that cannot say how far they are. */
    poll() {
      if (gl.isContextLost()) return false;
      if (ready || failed) return ready;
      if (parallel && this.progress() < 1) return false;
      try {
        Object.values(programs).forEach((p) => finish(gl, p));
        ready = !gl.isContextLost();
      } catch (err) {
        console.warn('Xeno-Voyage: drawing without WebGL.', err);
        failed = true;
      }
      return ready;
    },
    begin(w, h) {
      gl.viewport(0, 0, canvas.width, canvas.height);
      this.view = [w, h];
    },
    /**
     * Draws something small off screen and returns it as a canvas. Thumbnails and
     * portraits use the scene's own shaders this way, instead of compiling them
     * again in a context of their own.
     */
    shoot(size, paint) {
      if (!ready || gl.isContextLost()) return null;
      if (shotSize !== size) {
        if (!shotSize) { shotTex = texture(false); shotFbo = gl.createFramebuffer(); }
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, shotTex);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, size, size, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
        shotSize = size;
      }
      const view = this.view;
      gl.bindFramebuffer(gl.FRAMEBUFFER, shotFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, shotTex, 0);
      gl.viewport(0, 0, size, size);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      this.view = [size, size];
      const px = new Uint8Array(size * size * 4);
      try {
        paint(this);
        gl.readPixels(0, 0, size, size, gl.RGBA, gl.UNSIGNED_BYTE, px);
      } finally {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, canvas.width, canvas.height);
        this.view = view;
      }
      // Rows come out bottom first, with colour already multiplied by alpha.
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const g = c.getContext('2d');
      const img = g.createImageData(size, size);
      for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
          const from = ((size - 1 - y) * size + x) * 4;
          const to = (y * size + x) * 4;
          const a = px[from + 3];
          if (!a) continue;
          for (let k = 0; k < 3; k++) img.data[to + k] = Math.min(255, (px[from + k] * 255) / a);
          img.data[to + 3] = a;
        }
      }
      g.putImageData(img, 0, 0);
      return c;
    },
    sky({
      cam, half, pan, time, seed, mask, tint, focus, dim = 1, home = 0, coarse = 4,
    }) {
      const [w, h] = this.view;
      const nw = Math.max(2, Math.round(w / coarse));
      const nh = Math.max(2, Math.round(h / coarse));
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
      light, time, reveal = 1, life = 0, lifeColor = [0, 0, 0], moon = [0, 0, 0], moonR = 0,
    }) {
      const extent = look.uRing ? 2.45 : 1.45;
      use('planet', {
        ...look, uCenter: [x, y], uSize: [r * extent, r * extent], uView: this.view, uExtent: extent, uPx: 1.3 / Math.max(1, r), uTime: time, uLight: light, uReveal: reveal, uLife: life, uLifeCol: lifeColor, uMoon: moon, uMoonR: moonR,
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
