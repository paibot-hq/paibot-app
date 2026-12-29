// What the digitization demos (./digitization.tsx) work out: a wave picked up at intervals and rounded to a scale, with the slower
// wave the dots pretend to be when they are too few; and a small picture cut down to the same amount of data in three ways.

// ---- wave: sin(2π·f·t) for one second, from -1 to 1.
// Rounded, so that a dot on the middle line is exactly there: sin(2π·3) comes out a hair below 0, one step of the scale lower.
export const waveAt = (frequency: number, t: number) => Math.round(Math.sin(2 * Math.PI * frequency * t) * 1e12) / 1e12 + 0;

// The scale has 2^bits equal steps; a height is written as the middle of the step it falls in, so it is off by half a step at most.
export const stepSize = (bits: number) => 2 / 2 ** bits;
export function quantize(height: number, bits: number) {
  const step = stepSize(bits), level = Math.min(2 ** bits - 1, Math.max(0, Math.floor((height + 1) / step)));
  return { level, height: -1 + (level + 0.5) * step };
}
export const samples = (frequency: number, rate: number, bits: number) => Array.from({ length: rate + 1 }, (_, n) => {
  const t = n / rate, height = waveAt(frequency, t);
  const { level, height: rounded } = quantize(height, bits);
  return { t, height, level, rounded };
});

// The slowest wave through the same dots: the frequency itself, less the nearest whole number of rates (negative: running backwards).
export const folded = (frequency: number, rate: number) => frequency - Math.round(frequency / rate) * rate;
// Every dot falls where the wave crosses its middle: there is a whole number of half waves between two dots.
export const unseen = (frequency: number, rate: number) => 2 * frequency % rate === 0;
export const enough = (frequency: number, rate: number) => rate > 2 * frequency;

// ---- picture: colours 0-255, three numbers a pixel, row by row.
export const WIDTH = 128, HEIGHT = 96;
export interface Picture { width: number; height: number; data: Float64Array }

const mix = (a: readonly number[], b: readonly number[], t: number) => a.map((x, i) => x + (b[i] - x) * Math.min(1, Math.max(0, t)));
const soft = (d: number) => Math.min(1, Math.max(0, d + 0.5));
// An evening by a lake: a smooth sky, a sun, two ridges, a hut with a lit window, ripples. (The colours are the photograph's, not the page's.)
export function scene(): Picture {
  const data = new Float64Array(WIDTH * HEIGHT * 3), shore = 66;
  for (let y = 0; y < HEIGHT; y++) for (let x = 0; x < WIDTH; x++) {
    let c = y < 34 ? mix([44, 62, 122], [214, 128, 122], y / 34) : mix([214, 128, 122], [252, 204, 132], (y - 34) / 30);
    const sun = Math.hypot(x - 88, y - 38);
    c = mix(c, [255, 226, 160], 0.55 * Math.exp(-sun / 16));
    c = mix(c, [255, 246, 214], soft(8 - sun));
    c = mix(c, [128, 92, 128], soft(y - (50 + 7 * Math.sin(x / 13 + 1) + 3 * Math.sin(x / 5))));
    c = mix(c, [62, 54, 88], soft(y - (59 + 5 * Math.sin(x / 9 + 4) + 2 * Math.sin(x / 3.1))));
    if (y >= shore) {
      const deep = (y - shore) / (HEIGHT - shore), glint = Math.exp(-(((x - 88) / (6 + 16 * deep)) ** 2)) * (0.55 + 0.45 * Math.sin(y * 1.9 + Math.sin(x / 4)));
      c = mix(mix([206, 132, 122], [46, 54, 104], deep * 1.15), [255, 232, 176], Math.max(0, glint));
      c = c.map(v => v + 7 * Math.sin(y * 2.3 + x / 7));
    }
    // The hut: a wall, a roof, a window, a chimney.
    if (x >= 20 && x < 42 && y >= 58 && y < 72) c = [74, 48, 46];
    if (y >= 48 && y < 58 && Math.abs(x - 30.5) <= (y - 47) * 1.35) c = [140, 60, 52];
    if (x >= 25 && x < 31 && y >= 62 && y < 68) c = x === 28 || y === 65 ? [74, 48, 46] : [255, 220, 120];
    if (x >= 35 && x < 38 && y >= 47 && y < 54) c = [96, 62, 58];
    for (let k = 0; k < 3; k++) data[(y * WIDTH + x) * 3 + k] = Math.round(Math.min(255, Math.max(0, c[k])));
  }
  return { width: WIDTH, height: HEIGHT, data };
}

// How much of the data is left: all of it, a half, a quarter, an eighth.
export type Share = 1 | 2 | 4 | 8;

// Fewer pixels: each is the average of the part of the picture it covers.
export function fewerPixels(picture: Picture, share: Share): Picture {
  const width = Math.round(picture.width / Math.sqrt(share)), height = Math.round(picture.height / Math.sqrt(share)), data = new Float64Array(width * height * 3);
  const parts = (at: number, count: number, size: number) => {
    const from = at * size / count, to = (at + 1) * size / count, out: [number, number][] = [];
    for (let i = Math.floor(from); i < to - 1e-9; i++) out.push([i, Math.min(to, i + 1) - Math.max(from, i)]);
    return out;
  };
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let total = 0; const sum = [0, 0, 0];
    for (const [j, h] of parts(y, height, picture.height)) for (const [i, w] of parts(x, width, picture.width)) {
      total += w * h;
      for (let k = 0; k < 3; k++) sum[k] += w * h * picture.data[(j * picture.width + i) * 3 + k];
    }
    for (let k = 0; k < 3; k++) data[(y * width + x) * 3 + k] = Math.round(sum[k] / total);
  }
  return { width, height, data };
}

// Fewer colours: 8, 4, 2 or 1 bit for each of red, green and blue, spread from 0 to 255.
export function fewerColours(picture: Picture, share: Share): Picture {
  const top = 2 ** (8 / share) - 1;
  return { ...picture, data: picture.data.map(v => Math.round(Math.round(v / 255 * top) * 255 / top)) };
}

// Less detail, the way JPEG works: each 8x8 block written as the amounts of 64 waves (the discrete cosine transform), and only the
// largest amounts of the whole picture kept. The data is counted in full: a kept amount takes two bytes (which of the 64 waves, 6 bits,
// and how much in steps of 2, 10 bits), and each block one byte for how many it kept.
const N = 8;
const WAVES = Array.from({ length: N }, (_, k) => Array.from({ length: N }, (_, n) => Math.sqrt((k ? 2 : 1) / N) * Math.cos((2 * n + 1) * k * Math.PI / (2 * N))));
// Block by block, wave by wave: `turn` is WAVES (into amounts) or its transpose (back into colours), rows first and then columns.
function eachBlock(picture: Picture, turn: readonly (readonly number[])[]): Float64Array {
  const { width, height, data } = picture, out = new Float64Array(data.length), half = new Float64Array(N * N);
  for (let by = 0; by < height; by += N) for (let bx = 0; bx < width; bx += N) for (let c = 0; c < 3; c++) {
    const at = (x: number, y: number) => ((by + y) * width + bx + x) * 3 + c;
    for (let y = 0; y < N; y++) for (let u = 0; u < N; u++) { let sum = 0; for (let x = 0; x < N; x++) sum += turn[u][x] * data[at(x, y)]; half[y * N + u] = sum; }
    for (let v = 0; v < N; v++) for (let u = 0; u < N; u++) { let sum = 0; for (let y = 0; y < N; y++) sum += turn[v][y] * half[y * N + u]; out[at(u, v)] = sum; }
  }
  return out;
}
const BACK = WAVES.map((_, n) => WAVES.map(wave => wave[n]));
export function lessDetail(picture: Picture, share: Share): Picture {
  if (share === 1) return picture;
  const amounts = eachBlock(picture, WAVES).map(amount => 2 * Math.round(amount / 2));
  const left = Math.floor((amounts.length / share - amounts.length / (N * N)) / 2), line = amounts.map(Math.abs).sort()[amounts.length - left - 1];
  const kept = amounts.map(amount => Math.abs(amount) > line ? amount : 0);
  const data = eachBlock({ ...picture, data: kept }, BACK).map(v => Math.min(255, Math.max(0, Math.round(v))));
  return { ...picture, data };
}

export const METHODS = { pixels: fewerPixels, colours: fewerColours, detail: lessDetail } as const;
export type Method = keyof typeof METHODS;

// How far the colours are from the first picture's, on average (0-255), a smaller picture drawn at the same size.
export function meanError(a: Picture, b: Picture) {
  let sum = 0;
  for (let y = 0; y < a.height; y++) for (let x = 0; x < a.width; x++) {
    const i = Math.min(b.width - 1, Math.floor((x + 0.5) * b.width / a.width)), j = Math.min(b.height - 1, Math.floor((y + 0.5) * b.height / a.height));
    for (let k = 0; k < 3; k++) sum += Math.abs(a.data[(y * a.width + x) * 3 + k] - b.data[(j * b.width + i) * 3 + k]);
  }
  return sum / a.data.length;
}
export const fullBytes = (width: number, height: number, bitsPerPixel: number) => width * height * bitsPerPixel / 8;
