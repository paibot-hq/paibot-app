// Draws the scene with WebGL 2 on a canvas. The land is worked out once, a piece per frame; after that a frame draws the
// waves and the picture, and a small part of the clouds, so that a phone can keep it going.

import {
  AMBIENT, CLOUDS, GROUND, HEIGHTS, HN, LIT, MULTI, NOISE, RIDGE, SHADOW, SKY, TRANSMITTANCE, VERTEX, VIEW, WAVES, WAVE_COUNT,
} from "./shaders";
import { exposureFor, minuteOfDay, monthOf, moonLight, NIGHT, skyAt, JST, type Sky } from "./sky";
import { airFor, seasonAt, windowsLit, type Weather } from "./weather";

export type SceneState = { time: number; weather: Weather; cloud: number; wind: number; yaw: number; moving: boolean };
export type Quality = { land: [number, number]; clouds: [number, number]; steps: number; parts: number; ratio: number };
export type Scene = {
  set(next: Partial<SceneState>): void;
  readonly progress: number;
  maxYaw(): number;
  picture(done: (blob: Blob | null) => void): void;
  // Works everything out and draws one still picture at t seconds, for checks.
  settle(t: number): void;
  dispose(): void;
};

export const FINE: Quality = { land: [3072, 448], clouds: [1280, 560], steps: 56, parts: 28, ratio: 1.5 };
export const LIGHT: Quality = { land: [2048, 320], clouds: [832, 384], steps: 40, parts: 28, ratio: 1.25 };

type Target = { fb: WebGLFramebuffer; tex: WebGLTexture[]; w: number; h: number };
type Program = { p: WebGLProgram; parts: WebGLShader[]; checked: boolean; at: Map<string, WebGLUniformLocation | null> };
type Value = number | readonly number[] | Float32Array | { tex: WebGLTexture; d3?: boolean } | { int: number };

const NOISE_SIZE = 64;

export function createScene(canvas: HTMLCanvasElement, start: SceneState, quality: Quality, onReady: () => void, onFail: () => void): Scene | null {
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, depth: false, stencil: false, powerPreference: "low-power" });
  const full = Boolean(gl?.getExtension("EXT_color_buffer_float"));
  if (!gl || !(full || gl.getExtension("EXT_color_buffer_half_float"))) return null;
  gl.getExtension("OES_texture_float_linear");
  const aniso = gl.getExtension("EXT_texture_filter_anisotropic");
  const parallel = gl.getExtension("KHR_parallel_shader_compile");
  const textures: WebGLTexture[] = [], buffers: WebGLFramebuffer[] = [], programs = new Map<string, Program>();
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  function shader(type: number, source: string) {
    const s = gl!.createShader(type)!;
    gl!.shaderSource(s, source);
    gl!.compileShader(s);
    return s;
  }
  // Compiling is only started here; the browser can do several at once while the page goes on.
  function compile(source: string): Program {
    let found = programs.get(source);
    if (found) return found;
    const p = gl!.createProgram()!;
    const parts = [shader(gl!.VERTEX_SHADER, VERTEX), shader(gl!.FRAGMENT_SHADER, source)];
    for (const s of parts) gl!.attachShader(p, s);
    gl!.linkProgram(p);
    found = { p, parts, checked: false, at: new Map() };
    programs.set(source, found);
    return found;
  }
  function program(source: string): Program {
    const found = compile(source);
    if (!found.checked) {
      if (!gl!.getProgramParameter(found.p, gl!.LINK_STATUS)) throw new Error(`${gl!.getShaderInfoLog(found.parts[1]) ?? ""}${gl!.getProgramInfoLog(found.p) ?? ""}` || "link");
      for (const s of found.parts) gl!.deleteShader(s);
      found.checked = true;
    }
    return found;
  }
  const compiled = () => !parallel || [...programs.values()].every(({ p }) => gl!.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR));

  function texture(w: number, h: number, options: { repeat?: boolean; mips?: boolean; nearest?: boolean; exact?: boolean } = {}) {
    const t = gl!.createTexture()!;
    textures.push(t);
    gl!.bindTexture(gl!.TEXTURE_2D, t);
    const levels = options.mips ? Math.floor(Math.log2(Math.max(w, h))) + 1 : 1;
    gl!.texStorage2D(gl!.TEXTURE_2D, levels, options.exact && full ? gl!.RGBA32F : gl!.RGBA16F, w, h);
    const wrap = options.repeat ? gl!.REPEAT : gl!.CLAMP_TO_EDGE;
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, wrap);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, wrap);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, options.nearest ? gl!.NEAREST : gl!.LINEAR);
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, options.nearest ? gl!.NEAREST : options.mips ? gl!.LINEAR_MIPMAP_LINEAR : gl!.LINEAR);
    return t;
  }
  function target(w: number, h: number, count = 1, options: Parameters<typeof texture>[2] = {}): Target {
    const tex = Array.from({ length: count }, () => texture(w, h, options));
    const fb = gl!.createFramebuffer()!;
    buffers.push(fb);
    gl!.bindFramebuffer(gl!.FRAMEBUFFER, fb);
    tex.forEach((t, i) => gl!.framebufferTexture2D(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0 + i, gl!.TEXTURE_2D, t, 0));
    gl!.drawBuffers(tex.map((_, i) => gl!.COLOR_ATTACHMENT0 + i));
    if (gl!.checkFramebufferStatus(gl!.FRAMEBUFFER) !== gl!.FRAMEBUFFER_COMPLETE) throw new Error("framebuffer");
    return { fb, tex, w, h };
  }

  // Runs a shader over a target, or over one piece of it.
  function run(source: string, to: Target | null, values: Record<string, Value>, piece?: [x: number, y: number, w: number, h: number]) {
    const g = gl!, { p, at } = program(source);
    g.useProgram(p);
    g.bindFramebuffer(g.FRAMEBUFFER, to ? to.fb : null);
    g.viewport(0, 0, to ? to.w : canvas.width, to ? to.h : canvas.height);
    let unit = 0;
    for (const [name, value] of Object.entries(values)) {
      let loc = at.get(name);
      if (loc === undefined) { loc = g.getUniformLocation(p, name); at.set(name, loc); }
      if (!loc) continue;
      if (typeof value === "number") g.uniform1f(loc, value);
      else if ("tex" in value) {
        g.activeTexture(g.TEXTURE0 + unit);
        g.bindTexture(value.d3 ? g.TEXTURE_3D : g.TEXTURE_2D, value.tex);
        g.uniform1i(loc, unit++);
      } else if ("int" in value) g.uniform1i(loc, value.int);
      else if (name === "stars") g.uniformMatrix3fv(loc, false, value);
      else if (name === "w") g.uniform4fv(loc, value);
      else if (name === "amp") g.uniform1fv(loc, value);
      else if (value.length === 2) g.uniform2fv(loc, value);
      else if (value.length === 3) g.uniform3fv(loc, value);
      else g.uniform4fv(loc, value);
    }
    if (piece) { g.enable(g.SCISSOR_TEST); g.scissor(...piece); }
    g.drawArrays(g.TRIANGLES, 0, 3);
    if (piece) g.disable(g.SCISSOR_TEST);
  }
  const tex = (t: Target, i = 0) => ({ tex: t.tex[i] });

  for (const source of [NOISE, TRANSMITTANCE, MULTI, SKY, AMBIENT, HEIGHTS, RIDGE, GROUND, SHADOW, LIT, CLOUDS, WAVES, VIEW]) compile(source);
  const [LW, LH] = quality.land, [CW, CH] = quality.clouds;
  let state = { ...start }, scale = 1, lost = false, disposed = false, handle = 0;
  let trans: Target, multi: Target, sky: Target, ambient: Target, heights: Target, ridge: Target, ground: Target, shadow: Target, lit: Target, waves: Target;
  let clouds: Target[] = [], noise: WebGLTexture;
  try {
    trans = target(256, 64); multi = target(32, 32); sky = target(256, 256); ambient = target(5, 1, 1, { nearest: true });
    heights = target(LW, HN, 1, { nearest: true, exact: true }); ridge = target(LW, 1, 1, { nearest: true }); ground = target(LW, LH, 2, { nearest: true });
    shadow = target(LW / 2, LH / 2); lit = target(LW, LH, 1, { mips: true });
    clouds = [target(CW, CH), target(CW, CH), target(CW, CH)];
    waves = target(256, 256, 1, { repeat: true, mips: true });
    if (aniso) { gl.bindTexture(gl.TEXTURE_2D, waves.tex[0]); gl.texParameteri(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(8, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT))); }
    noise = gl.createTexture()!;
    textures.push(noise);
    gl.bindTexture(gl.TEXTURE_3D, noise);
    gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA8, NOISE_SIZE, NOISE_SIZE, NOISE_SIZE);
    for (const axis of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, axis, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  } catch (error) {
    console.error(error);
    release();
    return null;
  }

  // The waves: lengths from the whole square down to 1/40 of it, spread about the wind, taller when longer.
  function makeNoise() {
    const fb = gl!.createFramebuffer()!;
    buffers.push(fb);
    for (let i = 0; i < NOISE_SIZE; i++) {
      gl!.bindFramebuffer(gl!.FRAMEBUFFER, fb);
      gl!.framebufferTextureLayer(gl!.FRAMEBUFFER, gl!.COLOR_ATTACHMENT0, noise, 0, i);
      run(NOISE, { fb, tex: [], w: NOISE_SIZE, h: NOISE_SIZE }, { slice: i });
    }
  }
  const wave = Array.from({ length: WAVE_COUNT }, (_, i) => {
    const r = (n: number) => { const v = Math.sin((i + 1) * n) * 43758.5453; return v - Math.floor(v); };
    const k = 2 * 20 ** ((i + r(12.9)) / WAVE_COUNT), a = (r(78.2) + r(39.4) + r(11.1) - 1.5) * 1.5;
    const x = Math.round(k * Math.cos(a)), y = Math.round(k * Math.sin(a)), n = Math.hypot(x, y) || 1;
    return { x: x || (y ? 0 : 1), y, phase: r(91.7) * 6.283, speed: Math.sqrt(9.81 * 2 * Math.PI * n / 9), amp: 0.030 / n ** 1.12 };
  });
  const waveData = new Float32Array(WAVE_COUNT * 4), waveAmp = new Float32Array(wave.map(w => w.amp));

  // --- The parts of the picture, each worked out again only when what it rests on has changed.
  let skyNow: Sky, light: Record<string, Value> = {}, hazeNow = -1, clock = 0, drift = [0, 0];
  let air = airFor(state.weather, state.cloud);
  const built = { step: 0 };
  const STRIPS = 32;
  const buildSteps = STRIPS * 2 + 1;

  function relight() {
    skyNow = skyAt(state.time);
    air = airFor(state.weather, state.cloud);
    const exposure = exposureFor(skyNow, air.light);
    const month = monthOf(state.time) + (new Date(state.time + JST).getUTCDate() - 1) / 30.5;
    const season = seasonAt(month), minute = minuteOfDay(state.time);
    const moon = moonLight(skyNow) * exposure;
    const dark = Math.max(0, Math.min(1, (1.5 - skyNow.sun.alt) / 7));
    light = {
      sunD: skyNow.sun.dir, moonD: skyNow.moon.dir,
      sunE: skyNow.sun.alt > -19 ? [exposure, exposure * 0.98, exposure * 0.95] : [0, 0, 0],
      moonE: [moon * 0.80, moon * 0.91, moon],
      nightSky: [0.42, 0.55, 0.85].map(c => c * NIGHT * 0.28 * exposure),
      haze: air.haze, tT: tex(trans), tM: tex(multi), tA: tex(ambient), tN: { tex: noise, d3: true },
      cl: air.cloud, cx: [air.high, air.cap, air.sheet], fog: air.fog,
      season: [season.snowLine, season.autumn, season.bare, state.weather === "snow" ? 1 : 0],
      town: [dark * Math.min(2.4, 0.9 + dark * 1.5), Math.max(windowsLit(minute), 0), air.rain, 0],
      expo: exposure, starE: Math.max(0, Math.min(1, (-7 - skyNow.sun.alt) / 8)) * (1 - 0.6 * Math.min(1, moon * 4)) * 1.6,
    };
    if (air.haze !== hazeNow) { hazeNow = air.haze; run(TRANSMITTANCE, trans, light); run(MULTI, multi, light); }
    run(SKY, sky, { ...light, size: [sky.w, sky.h] });
    run(AMBIENT, ambient, light);
  }

  const moving = () => ({ drift, time: clock });
  function castShadows() { run(SHADOW, shadow, { ...light, tG: tex(ground), tH: tex(heights), size: [shadow.w, shadow.h] }); }
  function lightLand(piece?: [number, number, number, number]) {
    run(LIT, lit, { ...light, ...moving(), tG: tex(ground), tB: tex(ground, 1), tS: tex(shadow), tK: tex(sky), size: [LW, LH] }, piece);
  }
  function mips(t: Target) { gl!.activeTexture(gl!.TEXTURE0); gl!.bindTexture(gl!.TEXTURE_2D, t.tex[0]); gl!.generateMipmap(gl!.TEXTURE_2D); }
  function drawClouds(to: Target, piece?: [number, number, number, number]) {
    run(CLOUDS, to, { ...light, ...moving(), tG: tex(ground), tK: tex(sky), size: [CW, CH], steps: { int: quality.steps } }, piece);
  }

  function buildLand(count: number) {
    for (; count > 0 && built.step < buildSteps; count--, built.step++) {
      const i = built.step;
      if (i < STRIPS) { const h = HN / STRIPS; run(HEIGHTS, heights, { width: LW }, [0, i * h, LW, h]); }
      else if (i === STRIPS) run(RIDGE, ridge, { tH: tex(heights) });
      else { const w = LW / STRIPS; run(GROUND, ground, { tH: tex(heights), tR: tex(ridge), size: [LW, LH] }, [(i - STRIPS - 1) * w, 0, w, LH]); }
    }
    return built.step >= buildSteps;
  }

  // Clouds are drawn into a spare panorama a piece per frame; when it is whole, the picture fades over to it.
  let from = 0, to = 1, spare = 2, part = 0, fade = 1, stale = true, ready = false, strip = 0;
  const pieceOf = (i: number): [number, number, number, number] => { const n = quality.parts, y0 = Math.floor(CH * i / n), y1 = Math.floor(CH * (i + 1) / n); return [0, y0, CW, y1 - y0]; };

  function lens() {
    const aspect = canvas.width / Math.max(1, canvas.height);
    // A normal lens; on a tall screen it opens up so that the mountain still fits across.
    const across = Math.min(0.5, Math.max(0.27, 0.262 * aspect)), up = across / aspect;
    const horizon = aspect < 0.8 ? 0.40 : 0.36;
    return { across, up, horizon, max: 46 * Math.PI / 180 - Math.atan(across) };
  }
  function draw() {
    const view = lens(), yaw = Math.max(-view.max, Math.min(view.max, state.yaw));
    for (let i = 0; i < WAVE_COUNT; i++) { const w = wave[i]; waveData.set([w.x, w.y, w.phase - (w.speed * clock) % (Math.PI * 2), 0], i * 4); }
    run(WAVES, waves, { w: waveData, amp: waveAmp });
    mips(waves);
    run(VIEW, null, {
      ...light, ...moving(), tG: tex(ground), tL: tex(lit), tK: tex(sky), tC0: tex(clouds[from]), tC1: tex(clouds[to]), tW: tex(waves),
      cmix: fade * fade * (3 - 2 * fade), size: [canvas.width, canvas.height], cam: [yaw, view.across, view.up, view.horizon], stars: skyNow.stars,
      moon: [Math.cos(skyNow.moon.limb), Math.sin(skyNow.moon.limb), skyNow.moon.phase, skyNow.moon.radius * 1.15],
      wx: [air.rain, air.snow, state.wind, 0.07 + 1.7 * state.wind], still: state.moving ? 0 : 1,
    });
  }
  function fit() {
    const r = Math.min(window.devicePixelRatio || 1, quality.ratio);
    const w = Math.max(2, Math.round(canvas.clientWidth * r)), h = Math.max(2, Math.round(canvas.clientHeight * r));
    const most = Math.min(1, Math.sqrt(2.3e6 / (w * h)));
    const W = Math.round(w * most * scale), H = Math.round(h * most * scale);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; dirty = true; }
  }
  function advance(dt: number) {
    clock += dt;
    const speed = (0.004 + 0.016 * state.wind) * (state.weather === "rain" ? 1.3 : 1);
    drift = [drift[0] - speed * dt, drift[1] - speed * 0.35 * dt];
  }

  let last = 0, still = false, dirty = true, begun = false, slow = 0, seen = 0;
  // Everything but the land and the picture itself, once the shaders are ready.
  function begin() { makeNoise(); relight(); begun = true; }
  function first() { castShadows(); lightLand(); mips(lit); drawClouds(clouds[from]); drawClouds(clouds[to]); ready = true; stale = false; onReady(); }
  function frame(now: number) {
    handle = requestAnimationFrame(frame);
    if (lost) return;
    try {
      if (!begun) { if (compiled()) begin(); return; }
      if (!buildLand(2)) return;
      if (now - last < 30) return; // about thirty pictures a second is enough for slow scenery
      const real = now - last, dt = Math.min(real / 1000, 0.1);
      last = now;
      pace(real);
      fit();
      if (!ready) first();
      else if (stale) { relight(); castShadows(); lightLand(); mips(lit); stale = false; still = false; }
      if (state.moving) advance(dt);
      if (state.moving || fade < 1 || !still) {
        // While the time is being changed the clouds catch up quickly; then a piece per frame is enough.
        for (let k = quick > 0 || !state.moving ? 4 : 1; k > 0 && fade >= 1; k--) {
          drawClouds(clouds[spare], pieceOf(part));
          if (++part >= quality.parts) { part = 0; [from, to, spare] = [to, spare, from]; fade = 0; if (quick > 0) quick--; else if (!state.moving) { still = true; dirty = true; } }
        }
        if (fade < 1) fade = Math.min(1, fade + (quick > 0 || !state.moving ? 0.34 : 0.045));
        const w = Math.floor(LW / 8);
        if (state.moving) { lightLand([strip * w, 0, w, LH]); strip = (strip + 1) % 8; if (strip === 0) mips(lit); }
      }
      // Held still, the picture is drawn again only when something about it changes.
      if (state.moving || dirty || !still || fade < 1) { dirty = false; draw(); }
    } catch (error) {
      cancelAnimationFrame(handle);
      console.error(error);
      onFail();
    }
  }
  // Where pictures come too slowly, draw fewer dots.
  function pace(real: number) {
    if (real > 400) return;
    slow += real;
    if (++seen < 40) return;
    if (slow / seen > 48 && scale > 0.45) scale *= 0.8;
    slow = seen = 0;
  }
  let quick = 2;

  const onLost = (event: Event) => { event.preventDefault(); lost = true; onFail(); };
  canvas.addEventListener("webglcontextlost", onLost);
  // Nothing is drawn while the page is hidden or the picture is out of sight.
  let inView = true;
  const awake = () => { cancelAnimationFrame(handle); if (!disposed && inView && !document.hidden && !lost) { last = performance.now(); handle = requestAnimationFrame(frame); } };
  document.addEventListener("visibilitychange", awake);
  const watcher = new IntersectionObserver(entries => { inView = entries[entries.length - 1].isIntersecting; awake(); });
  watcher.observe(canvas);
  awake();

  function release() {
    for (const t of textures) gl!.deleteTexture(t);
    for (const b of buffers) gl!.deleteFramebuffer(b);
    for (const { p } of programs.values()) gl!.deleteProgram(p);
    gl!.deleteVertexArray(vao);
    gl!.getExtension("WEBGL_lose_context")?.loseContext(); // a browser allows only a few at once
  }
  return {
    set(next) {
      const relit = (["time", "weather", "cloud"] as const).some(key => next[key] !== undefined && next[key] !== state[key]);
      state = { ...state, ...next };
      dirty = true;
      if (relit) { stale = true; quick = 2; }
    },
    get progress() { return built.step / buildSteps; },
    maxYaw: () => lens().max,
    picture(done) { if (ready) draw(); canvas.toBlob(done, "image/png"); },
    settle(t) {
      if (!begun) begin();
      buildLand(1e6); fit(); clock = 0; drift = [0, 0]; advance(t); relight(); castShadows(); lightLand(); mips(lit); drawClouds(clouds[from]); drawClouds(clouds[to]); stale = false; still = true; if (!ready) { ready = true; onReady(); } draw();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(handle);
      document.removeEventListener("visibilitychange", awake);
      canvas.removeEventListener("webglcontextlost", onLost);
      watcher.disconnect();
      release();
    },
  };
}
