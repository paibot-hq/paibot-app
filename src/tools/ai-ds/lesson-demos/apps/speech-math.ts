// The numbers behind apps/speech's demos (./speech.tsx), apart so that the tests can check them (../../speech-demo.test.mjs).

import type { Lang } from '../lang';

// stft-frames: one second of sound (L = fs samples) cut into frames of N samples, S apart, with no padding.
export const FS_CHOICES = [8000, 16000, 44100] as const;

// ms → samples, the fraction dropped (44100 Hz, 25 ms → 1102).
export const toSamples = (ms: number, fs: number) => Math.floor((Math.round(ms) * fs) / 1000);

export interface Stft {
  n: number; s: number; // window and hop, in samples
  frames: number; // floor((L − N)/S) + 1, or 0 when the window is longer than the sound
  df: number; // fs/N, Hz
  span: number; // N/fs, seconds a frame covers
  gap: boolean; // S > N: the frames leave gaps
}

export function stft(fs: number, windowMs: number, hopMs: number, length = fs): Stft {
  const n = Math.max(1, toSamples(windowMs, fs)), s = Math.max(1, toSamples(hopMs, fs));
  const frames = length >= n ? Math.floor((length - n) / s) + 1 : 0;
  return { n, s, frames, df: fs / n, span: n / fs, gap: s > n };
}

// The rising tone of the schematic spectrogram, in Hz at time t (0..1 s): 300 Hz up to 3500 Hz, below every fs/2 offered.
export const CHIRP_FROM = 300, CHIRP_TO = 3500;
export const chirpHz = (t: number) => CHIRP_FROM + (CHIRP_TO - CHIRP_FROM) * Math.min(1, Math.max(0, t));
export const CLICK_AT = 0.5; // s

// The tiles of the schematic spectrogram: columns N/fs s wide from t = 0, rows fs/N Hz high from 0 to fs/2. In each
// column the rising tone fills the row holding its frequency at the column's middle, and the click fills the whole
// column holding 0.5 s.
export interface Tiles { cols: number; rows: number; tone: number[]; clickCol: number }

export function spectrogramTiles(fs: number, n: number): Tiles {
  const w = n / fs, h = fs / n;
  const cols = Math.ceil(1 / w - 1e-9), rows = Math.ceil(fs / 2 / h - 1e-9);
  const tone: number[] = [];
  for (let k = 0; k < cols; k++) {
    const mid = Math.min(1, (k + 0.5) * w);
    tone.push(Math.min(rows - 1, Math.floor(chirpHz(mid) / h)));
  }
  return { cols, rows, tone, clickCol: Math.min(cols - 1, Math.floor(CLICK_AT / w)) };
}

// ctc-collapse: the frames' symbols, "ε" for the blank.
export const BLANK = 'ε';

// Runs of the same symbol made one.
export const mergeRepeats = (xs: readonly string[]) => xs.filter((x, i) => i === 0 || x !== xs[i - 1]);
export const removeBlanks = (xs: readonly string[]) => xs.filter(x => x !== BLANK);
// CTC's order (merge, then drop the blanks) and the wrong one (drop, then merge).
export const ctcCollapse = (xs: readonly string[]) => removeBlanks(mergeRepeats(xs));
export const ctcWrongOrder = (xs: readonly string[]) => mergeRepeats(removeBlanks(xs));

// The symbol after x when a frame is tapped: ε → the letters in order → ε.
export function nextSymbol(x: string, letters: readonly string[]) {
  const cycle = [BLANK, ...letters], i = cycle.indexOf(x);
  return cycle[(i + 1) % cycle.length];
}

// A label sequence as shown: "(b, a, a)", or the empty sequence in words.
const EMPTY: Record<Lang, string> = { ja: '空の列', en: 'the empty sequence', zh: '空序列' };
export const labelTuple = (xs: readonly string[], lang: Lang = 'ja') => (xs.length ? `(${xs.join(', ')})` : EMPTY[lang]);
