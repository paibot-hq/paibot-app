// 課題4「手書き数字を読む」's sums. The small network that reads digits is a real one, trained beforehand and kept in
// ./digits-net.json (weights in hundredths): 64 pixels → 24 neurons with ReLU → 10 scores, 1,810 weights in all.
// Trained on 1,437 of the 1,797 images of the "Optical Recognition of Handwritten Digits" data (E. Alpaydin, C. Kaynak, UCI
// Machine Learning Repository, CC BY 4.0), turned and shifted a little each time, and 700 digits drawn as strokes by a
// program, so that it also reads what is drawn on the page; `history` and `wrong` are about the other 360 images.

export interface Net { w1: number[][]; b1: number[]; w2: number[][]; b2: number[] }
export interface NetFile extends Net { samples: number[][]; wrong: { pixels: number[]; answer: number; said: number }[]; history: number[][] }
export const TEST_IMAGES = 360;

export const relu = (z: number) => Math.max(0, z);
export const dot = (a: readonly number[], b: readonly number[]) => a.reduce((sum, v, i) => sum + v * b[i], 0);
export const multiply = (matrix: readonly (readonly number[])[], x: readonly number[]) => matrix.map(row => dot(row, x));

// `pixels`: 64 numbers from 0 (white) to 16 (black).
export function readDigit(net: Net, pixels: readonly number[]) {
  const x = pixels.map(v => v / 16);
  const hidden = multiply(net.w1, x).map((z, i) => relu((z + net.b1[i]) / 100));
  const scores = multiply(net.w2, hidden).map((z, i) => (z + net.b2[i]) / 100);
  return { hidden, scores, digit: scores.indexOf(Math.max(...scores)) };
}

export type Point = readonly [number, number];
// Strokes (in any unit) as the 8 × 8 pixels of the data: put in the middle of a 32 × 32 square, as large as fits, drawn with a
// pen 5.2 wide, then the black cells of each 4 × 4 block counted (0 to 16), as the data was made.
export function rasterize(strokes: readonly (readonly Point[])[]): number[] {
  const points = strokes.flat(), pen = 2.6, pixels = Array<number>(64).fill(0);
  if (points.length === 0) return pixels;
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const left = Math.min(...xs), right = Math.max(...xs), top = Math.min(...ys), bottom = Math.max(...ys);
  const scale = (32 - 2 * pen) / Math.max(right - left, bottom - top, 1e-6);
  const place = ([x, y]: Point): Point => [16 + (x - (left + right) / 2) * scale, 16 + (y - (top + bottom) / 2) * scale];
  const segments = strokes.filter(s => s.length > 0).flatMap(stroke => {
    const at = stroke.map(place);
    return at.length === 1 ? [[at[0], at[0]] as const] : at.slice(1).map((p, i) => [at[i], p] as const);
  });
  for (let row = 0; row < 32; row++) for (let col = 0; col < 32; col++) {
    const x = col + 0.5, y = row + 0.5;
    const black = segments.some(([[x1, y1], [x2, y2]]) => {
      const dx = x2 - x1, dy = y2 - y1, l = dx * dx + dy * dy;
      const t = l === 0 ? 0 : Math.min(1, Math.max(0, ((x - x1) * dx + (y - y1) * dy) / l));
      return (x - x1 - t * dx) ** 2 + (y - y1 - t * dy) ** 2 <= pen * pen;
    });
    if (black) pixels[Math.floor(row / 4) * 8 + Math.floor(col / 4)]++;
  }
  return pixels;
}

// Lesson 2: one neuron looking at a 3 × 3 picture, +1 where it wants ink and −1 where it does not.
export const DETECTORS = {
  '縦棒': [-1, 1, -1, -1, 1, -1, -1, 1, -1],
  '横棒': [-1, -1, -1, 1, 1, 1, -1, -1, -1],
  'ななめ': [1, -1, -1, -1, 1, -1, -1, -1, 1],
} as const;
export const DETECTOR_B = -2;

// Lessons 4 and 5: the smallest two-layer network, x → h = w1·x → y = w2·h, with the squared error (y − t)².
export interface Tiny { w1: number; w2: number }
export const TINY: Tiny = { w1: 2, w2: 3 };
export const TINY_X = 1, TINY_T = 5, TINY_RATE = 0.01;
export function runTiny({ w1, w2 }: Tiny) {
  const h = w1 * TINY_X, y = w2 * h;
  return { h, y, loss: (y - TINY_T) ** 2 };
}
export function slopesTiny(net: Tiny) {
  const { h, y } = runTiny(net);
  const dy = 2 * (y - TINY_T), dh = dy * net.w2;
  return { dy, dw2: dy * h, dh, dw1: dh * TINY_X };
}
export function stepTiny(net: Tiny, rate = TINY_RATE): Tiny {
  const g = slopesTiny(net);
  return { w1: net.w1 - rate * g.dw1, w2: net.w2 - rate * g.dw2 };
}
