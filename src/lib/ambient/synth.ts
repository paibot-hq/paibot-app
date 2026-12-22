// Background sounds made by calculation: no recordings. Each is a stereo loop that joins up with itself, either noise given
// its colour in the frequency domain (an inverse Fourier transform is periodic, so the ends meet) or small events laid
// around a circle. Used by the noise mixer and by the scenery.

export const SOUNDS = ["white", "pink", "brown", "rain", "drips", "waves", "lake", "stream", "wind", "fire", "insects", "aircon", "cabin", "bowl"] as const;
export type Sound = (typeof SOUNDS)[number];
export type Loop = { left: Float32Array; right: Float32Array };

export const LOOP_LENGTH = 2 ** 19; // samples: about 12 seconds at 44.1 kHz
// The strength (root mean square) each loop is brought to: high or sparse sounds are heard as louder than they measure.
export const LEVELS: Record<Sound, number> = {
  white: 0.036, pink: 0.058, brown: 0.085, rain: 0.05, drips: 0.028, waves: 0.065, lake: 0.05, stream: 0.046, wind: 0.07, fire: 0.055, insects: 0.030, aircon: 0.066, cabin: 0.08, bowl: 0.055,
};
export const PEAK = 9; // no moment is more than this many times as strong as the loop's level (19 dB)

type Random = () => number;
// Mulberry32: a small generator, so that the same seed gives the same sound.
export function random(seed: number): Random {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const normal = (r: Random) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

// An in-place Fourier transform, radix 2; the length is a power of two.
export function fft(re: Float32Array, im: Float32Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
  }
  const cos = new Float32Array(n / 2), sin = new Float32Array(n / 2);
  for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos((2 * Math.PI * i) / n); sin[i] = Math.sin((2 * Math.PI * i) / n); }
  for (let size = 2; size <= n; size *= 2) {
    const half = size / 2, step = n / size;
    for (let i = 0; i < n; i += size) for (let j = i, k = 0; j < i + half; j++, k += step) {
      const x = re[j + half] * cos[k] - im[j + half] * sin[k], y = re[j + half] * sin[k] + im[j + half] * cos[k];
      re[j + half] = re[j] - x; im[j + half] = im[j] - y;
      re[j] += x; im[j] += y;
    }
  }
}

const above = (f: number, cut: number, order = 2) => { const x = (f / cut) ** order; return x / Math.sqrt(1 + x * x); };
const below = (f: number, cut: number, order = 2) => 1 / Math.sqrt(1 + (f / cut) ** (2 * order));
const bump = (f: number, centre: number, octaves: number, db: number) => 10 ** ((db / 20) * Math.exp(-((Math.log2(f / centre) / octaves) ** 2)));

// Noise with the given strength at each frequency. The two ears get independent noise, which sounds wide.
function noise(n: number, rate: number, r: Random, gain: (f: number) => number): Loop {
  const re = new Float32Array(n), im = new Float32Array(n);
  for (let k = 1; k < n; k++) {
    const g = gain((Math.min(k, n - k) * rate) / n);
    if (g > 1e-7) { const a = 2 * Math.PI * r(), m = g * Math.sqrt(-2 * Math.log(1 - r())); re[k] = m * Math.cos(a); im[k] = m * Math.sin(a); }
  }
  fft(re, im);
  return { left: re, right: im };
}

const rms = (a: Float32Array) => { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * a[i]; return Math.sqrt(s / a.length); };
function level(loop: Loop, to = 1): Loop {
  const m = Math.sqrt((rms(loop.left) ** 2 + rms(loop.right) ** 2) / 2) || 1;
  for (const side of [loop.left, loop.right]) for (let i = 0; i < side.length; i++) side[i] *= to / m;
  return loop;
}
function mix(parts: [loop: Loop, gain: number][]): Loop {
  const n = parts[0][0].left.length, out = { left: new Float32Array(n), right: new Float32Array(n) };
  for (const [loop, g] of parts) for (let i = 0; i < n; i++) { out.left[i] += loop.left[i] * g; out.right[i] += loop.right[i] * g; }
  return out;
}
const empty = (n: number): Loop => ({ left: new Float32Array(n), right: new Float32Array(n) });
// Adds a sound of its own to the loop, going round the end; pan 0 is left, 1 right.
function put(out: Loop, at: number, length: number, pan: number, gain: number, sample: (i: number) => number) {
  const n = out.left.length, l = gain * Math.cos((pan * Math.PI) / 2), r = gain * Math.sin((pan * Math.PI) / 2);
  let j = Math.floor(((at % n) + n) % n);
  for (let i = 0; i < length; i++) { const s = sample(i); out.left[j] += s * l; out.right[j] += s * r; if (++j === n) j = 0; }
}
// A slow wave that fits the loop, between 0 and 1.
function swell(n: number, r: Random, cycles: number[]): (i: number) => number {
  const parts = cycles.map(c => ({ w: (2 * Math.PI * c) / n, p: 2 * Math.PI * r() }));
  return i => 0.5 + parts.reduce((s, { w, p }) => s + Math.sin(w * i + p), 0) / (2 * parts.length);
}
function shape(loop: Loop, gain: (i: number) => number, shift = 0): Loop {
  const n = loop.left.length;
  for (let i = 0; i < n; i++) { loop.left[i] *= gain(i); loop.right[i] *= gain((i + shift) % n); }
  return loop;
}

// Air caught under water rings like a small bell (Minnaert): the smaller the bubble, the higher the note, and it slides up.
function bubbles(n: number, rate: number, r: Random, perSecond: number, low: number, high: number, spread: number): Loop {
  const out = empty(n), count = Math.round((perSecond * n) / rate);
  for (let e = 0; e < count; e++) {
    const f = low * (high / low) ** r(), tau = Math.min(0.03, (0.9 / f ** 0.6) * (0.6 + 0.8 * r())), rise = 9 * r();
    const gain = Math.min(3.5, Math.exp(spread * normal(r))) * (f / 1000) ** -0.25, w = (2 * Math.PI * f) / rate, length = Math.floor(tau * 6 * rate);
    put(out, r() * n, length, 0.15 + 0.7 * r(), gain, i => { const t = i / rate; return Math.sin(w * i * (1 + rise * t)) * Math.exp(-t / tau) * Math.min(1, t / 0.0005); });
  }
  return out;
}

type Maker = (n: number, rate: number, r: Random) => Loop;
const MAKERS: Record<Sound, Maker> = {
  // The three colours: equal strength everywhere, 3 dB less per octave, 6 dB less per octave.
  white: (n, rate, r) => noise(n, rate, r, f => below(f, 15000, 4)),
  pink: (n, rate, r) => noise(n, rate, r, f => above(f, 25) / Math.sqrt(f)),
  brown: (n, rate, r) => noise(n, rate, r, f => above(f, 28) / f),

  // Thousands of far drops run together into a hiss; near ones are heard one by one.
  rain: (n, rate, r) => {
    const far = level(noise(n, rate, r, f => (above(f, 180) * below(f, 8500) * bump(f, 2600, 1.3, 7)) / Math.sqrt(f)));
    shape(far, (g => (i: number) => 0.88 + 0.24 * g(i))(swell(n, r, [1, 2, 3])), rate * 3);
    const near = empty(n), count = Math.round((230 * n) / rate);
    for (let e = 0; e < count; e++) {
      const f = 1500 * 3.6 ** r(), tau = 0.0012 + 0.004 * r() ** 2, gain = Math.min(4, Math.exp(0.8 * normal(r))), w = (2 * Math.PI * f) / rate;
      put(near, r() * n, Math.floor(tau * 6 * rate), r(), gain, i => Math.sin(w * i) * Math.exp(-i / (tau * rate)));
    }
    return mix([[far, 1], [level(near), 0.34]]);
  },
  // Drops from the eaves into a puddle.
  drips: (n, rate, r) => {
    const out = empty(n), places = Array.from({ length: 3 }, () => ({ f: 520 * 2.8 ** r(), pan: 0.1 + 0.8 * r(), gap: 1.6 + 2.2 * r(), loud: 0.35 + 0.65 * r() }));
    for (const place of places) {
      const times = Math.max(2, Math.round(n / rate / place.gap));
      for (let k = 0; k < times; k++) {
        const at = ((k + 0.32 * (r() - 0.5)) * n) / times, f = place.f * (0.9 + 0.25 * r()), loud = place.loud * (0.5 + 0.7 * r());
        const w = (2 * Math.PI * f) / rate, tau = 0.028 + 0.03 * r();
        put(out, at, Math.floor(rate * 0.004), place.pan, loud * 0.35, i => (r() * 2 - 1) * Math.exp(-i / (rate * 0.0007)));
        put(out, at + rate * (0.012 + 0.01 * r()), Math.floor(rate * tau * 6), place.pan, loud, i => { const t = i / rate; return Math.sin(w * i * (1 + 1.6 * t)) * Math.exp(-t / tau) * Math.min(1, t / 0.002); });
      }
    }
    return out;
  },
  // Three waves of different size: the low rush first, the break, then the long hiss as the water runs back over the sand.
  waves: (n, rate, r) => {
    const deep = level(noise(n, rate, r, f => (above(f, 45) * below(f, 260)) / Math.sqrt(f)));
    const body = level(noise(n, rate, r, f => (above(f, 220) * below(f, 1500)) / Math.sqrt(f)));
    const foam = level(noise(n, rate, r, f => (above(f, 1400) * below(f, 8000)) / Math.sqrt(f)));
    const seconds = n / rate, waves = [0, 1, 2].map(i => ({ at: ((i + 0.3 * (r() - 0.5)) * seconds) / 3, size: [1, 0.62, 0.82][i] }));
    const pulse = (t: number, at: number, up: number, down: number) => { let d = (t - at) % seconds; if (d < -seconds / 2) d += seconds; if (d > seconds / 2) d -= seconds; return d < 0 ? Math.exp(-((d / up) ** 2)) : Math.exp(-d / down); };
    const out = empty(n);
    for (let i = 0; i < n; i++) {
      const t = i / rate; let a = 0.16, b = 0.10, c = 0.07;
      for (const w of waves) { a += w.size * pulse(t, w.at, 0.9, 1.1); b += w.size * pulse(t, w.at + 0.45, 0.6, 1.0); c += w.size * pulse(t, w.at + 1.0, 0.7, 1.55); }
      out.left[i] = deep.left[i] * a * 0.8 + body.left[i] * b * 0.75 + foam.left[i] * c * 0.55;
      out.right[i] = deep.right[i] * a * 0.8 + body.right[i] * b * 0.75 + foam.right[i] * c * 0.55;
    }
    return out;
  },
  // Small waves lapping at the shore of a lake.
  lake: (n, rate, r) => {
    const drops = level(bubbles(n, rate, r, 75, 170, 950, 0.8)), wash = level(noise(n, rate, r, f => (above(f, 160) * below(f, 1300)) / Math.sqrt(f)));
    const slow = swell(n, r, [5, 7, 8]), other = swell(n, r, [2, 3]);
    const lap = (i: number) => 0.18 + 1.5 * slow(i) ** 3 * (0.5 + 0.8 * other(i));
    return mix([[shape(drops, lap, rate), 0.8], [shape(wash, lap, rate), 0.7]]);
  },
  stream: (n, rate, r) => {
    const bed = level(noise(n, rate, r, f => (above(f, 400) * below(f, 6500)) / Math.sqrt(f)));
    return mix([[level(bubbles(n, rate, r, 620, 330, 4300, 0.6)), 0.85], [bed, 0.5]]);
  },
  // Noise through a filter whose note follows the gusts.
  wind: (n, rate, r) => {
    const source = level(noise(n, rate, r, f => above(f, 40) / Math.sqrt(f))), gust = swell(n, r, [1, 2, 3, 5]), out = empty(n);
    ([["left", 0], ["right", 0.06]] as const).forEach(([side, late]) => {
      let low = 0, band = 0;
      const from = source[side], to = out[side], shift = Math.floor(late * n);
      // Two rounds: the first only settles the filter, so that the ends meet.
      for (let i = n - 20000; i < 2 * n; i++) {
        const j = i % n, g = gust((j + shift) % n), f = 2 * Math.sin((Math.PI * (170 + 520 * g * g)) / rate);
        low += f * band; band += f * (from[j] - low - 0.55 * band);
        if (i >= n) to[j] = (low * 0.75 + band * 0.5) * (0.22 + 1.25 * g ** 2);
      }
    });
    return out;
  },
  fire: (n, rate, r) => {
    const glow = level(noise(n, rate, r, f => (above(f, 40) * below(f, 420)) / Math.sqrt(f))), flutter = swell(n, r, [9, 14, 23, 31]);
    shape(glow, i => 0.6 + 0.8 * flutter(i), 5000);
    const crackle = empty(n);
    for (let burst = Math.round((3.2 * n) / rate); burst > 0; burst--) {
      const at = r() * n, pan = 0.25 + 0.5 * r(), many = 1 + Math.floor(9 * r() ** 2);
      for (let k = 0; k < many; k++) {
        const f = 700 * 8 ** r(), tau = 0.0006 + 0.0045 * r() ** 3, gain = Math.min(3.2, Math.exp(0.75 * normal(r))), w = (2 * Math.PI * f) / rate;
        put(crackle, at + rate * 0.22 * r() * r(), Math.floor(tau * 7 * rate), pan, gain, i => (Math.sin(w * i) * 0.7 + (r() * 2 - 1) * 0.6) * Math.exp(-i / (tau * rate)));
      }
    }
    return mix([[glow, 0.75], [level(crackle), 0.62]]);
  },
  // Autumn insects: bell crickets ("riiin, riiin") and field crickets ("koro koro").
  insects: (n, rate, r) => {
    const out = empty(n), seconds = n / rate;
    const bells = [{ f: 4180, pan: 0.2, loud: 1 }, { f: 4420, pan: 0.78, loud: 0.6 }, { f: 4050, pan: 0.55, loud: 0.3 }];
    for (const { f, pan, loud } of bells) {
      const period = seconds / Math.round(seconds / (1.35 + 0.35 * r())), start = r() * period;
      for (let k = 0; k * period < seconds - 0.01; k++) {
        const length = 0.95 + 0.2 * r(), beat = 29 + 2 * r(), w = (2 * Math.PI * f) / rate;
        put(out, (start + k * period) * rate, Math.floor(length * rate), pan, loud, i => { const t = i / rate, env = Math.sin(Math.PI * Math.min(1, t / length)) ** 1.3 * (0.35 + 0.65 * Math.min(1, t / 0.35)); return Math.sin(w * i) * env * (0.42 + 0.58 * Math.sin(Math.PI * beat * t) ** 2); });
      }
    }
    for (const { f, pan, loud } of [{ f: 3620, pan: 0.38, loud: 0.42 }, { f: 3780, pan: 0.9, loud: 0.26 }]) {
      const period = seconds / Math.round(seconds / (0.62 + 0.15 * r())), w = (2 * Math.PI * f) / rate;
      for (let k = 0; k * period < seconds - 0.01; k++) for (let c = 0; c < 4; c++) put(out, (k * period + c * 0.062) * rate, Math.floor(0.05 * rate), pan, loud * (0.6 + 0.13 * c), i => Math.sin(w * i) * Math.sin(Math.PI * Math.min(1, i / (0.05 * rate))) ** 2);
    }
    const night = level(noise(n, rate, r, f => bump(f, 4700, 0.28, 34) * above(f, 2500, 4) * below(f, 8000, 4)));
    return mix([[level(out), 1], [night, 0.22]]);
  },
  // The hum of a motor on 50 Hz mains, softened, under a steady rush of air.
  aircon: (n, rate, r) => {
    const line = (f: number) => { let g = 0; for (let k = 1; k <= 7; k++) g += (0.72 ** k) * Math.exp(-0.5 * ((f - 100 * k) / 1.2) ** 2); return g; };
    const hum = level(noise(n, rate, r, line)), air = level(noise(n, rate, r, f => (above(f, 70) * below(f, 950, 1.5) * bump(f, 320, 0.9, 4)) / Math.sqrt(f)));
    return mix([[hum, 0.30], [air, 1]]);
  },
  // Inside an airliner at night: engines and the air along the hull.
  cabin: (n, rate, r) => {
    const roar = level(noise(n, rate, r, f => (above(f, 40) * below(f, 1100, 1) * bump(f, 95, 0.35, 5) * bump(f, 230, 0.5, 2)) / f ** 0.75));
    const hiss = level(noise(n, rate, r, f => (above(f, 900) * below(f, 5200)) / Math.sqrt(f)));
    return mix([[roar, 1], [hiss, 0.13]]);
  },
  // A singing bowl, struck softly: each partial is a close pair, so it slowly beats.
  bowl: (n, rate, r) => {
    const out = empty(n);
    for (const [when, loud] of [[0.02, 1], [0.55, 0.72]]) for (const [ratio, gain, tau, beat] of [[1, 1, 5.2, 0.55], [2.74, 0.52, 3.6, 0.9], [5.21, 0.20, 2.0, 1.4], [8.35, 0.07, 1.0, 2.2]]) {
      const f = 176 * ratio, a = (2 * Math.PI * (f - beat / 2)) / rate, b = (2 * Math.PI * (f + beat / 2)) / rate, p = 6.28 * r();
      put(out, when * n, Math.min(n, Math.floor(tau * 5 * rate)), 0.4 + 0.2 * r(), gain * loud, i => { const t = i / rate; return (Math.sin(a * i) + 0.6 * Math.sin(b * i + p)) * Math.exp(-t / tau) * Math.min(1, t / 0.035) * Math.min(1, (tau * 5 - t) / 0.5); });
    }
    return out;
  },
};

// Loops of separate events are played twice at slightly different speeds, so that the repeat is not noticed.
export const DOUBLED: ReadonlySet<Sound> = new Set<Sound>(["drips", "waves", "lake", "wind", "fire"]);

export function makeLoop(sound: Sound, rate: number, length = LOOP_LENGTH, seed = 1): Loop {
  const loop = level(MAKERS[sound](length, rate, random(seed * 7919 + SOUNDS.indexOf(sound) * 104729 + 13)), LEVELS[sound]);
  // A loop never jumps out: strong peaks are rounded off.
  const top = LEVELS[sound] * PEAK;
  for (const side of [loop.left, loop.right]) for (let i = 0; i < length; i++) { const x = Math.abs(side[i]) / top; if (x > 0.5) side[i] = Math.sign(side[i]) * top * (0.5 + 0.5 * Math.tanh((x - 0.5) / 0.5)); }
  return loop;
}
