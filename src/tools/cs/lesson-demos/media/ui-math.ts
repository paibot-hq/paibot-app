// What the ui demos (./ui.tsx) work out: two screens for the same errand, one that hides what it does and one that says it, and the
// contrast of a text against what is behind it (WCAG's contrast ratio).

// ---- booking: move a dentist's appointment to 12 September, 3 p.m.
export const TIMES = ['午前10時', '午前11時', '午後1時', '午後3時'] as const;
export const DAYS = [11, 12, 13] as const;
export const GOAL = { day: 12, time: 3 } as const;
export const FIRST = { day: 5, time: 0 } as const;
export interface Booking { day: number; time: number }
export const isGoal = (booking: Booking) => booking.day === GOAL.day && booking.time === GOAL.time;
export const words = ({ day, time }: Booking) => `9月${day}日 ${TIMES[time]}`;

// The awkward screen. `code` is the day it shows as 09dd, `slot` the unexplained number 1-4 (or none yet), `line` what the screen says.
// `booked` is what the office now has; the screen does not show it.
export interface Awkward { code: number; slot: number | null; line: string; booked: Booking; presses: number; slips: number; note: 'start' | 'going' | 'wrong' | 'lost' | 'refused' | 'done' }
export const AWKWARD: Awkward = { code: 1, slot: null, line: '入力待ち', booked: FIRST, presses: 0, slips: 0, note: 'start' };
export type AwkwardKey = '+1' | '+10' | 'C' | 'run' | 'end' | 1 | 2 | 3 | 4;
export function pressAwkward(state: Awkward, key: AwkwardKey): Awkward {
  const s = { ...state, presses: state.presses + 1, note: 'going' as const };
  if (key === '+1' || key === '+10') return { ...s, code: (state.code - 1 + (key === '+1' ? 1 : 10)) % 30 + 1, line: '入力中' };
  if (key === 'C') return { ...s, code: 1, line: '入力中' };
  if (key === 'end') return { ...s, code: 1, slot: null, line: '入力待ち', slips: state.slips + 1, note: 'lost' };
  if (key === 'run') {
    if (state.slot === null) return { ...s, line: 'エラー E-21', slips: state.slips + 1, note: 'refused' };
    const booked = { day: state.code, time: state.slot - 1 }, done = isGoal(booked);
    return { ...s, booked, line: '処理済', slips: state.slips + (done ? 0 : 1), note: done ? 'done' : 'wrong' };
  }
  return { ...s, slot: key, line: '入力中' };
}

// The plain screen: days and times by name, one button that says what it will do and works only once both are chosen, and a way back.
export interface Plain { day: number | null; time: number | null; booked: Booking; presses: number; slips: number; note: 'start' | 'going' | 'wrong' | 'back' | 'done' }
export const PLAIN: Plain = { day: null, time: null, booked: FIRST, presses: 0, slips: 0, note: 'start' };
export type PlainKey = { day: number } | { time: number } | 'change' | 'undo';
export function pressPlain(state: Plain, key: PlainKey): Plain {
  const s = { ...state, presses: state.presses + 1, note: 'going' as const };
  if (key === 'change') {
    if (state.day === null || state.time === null) return state;
    const booked = { day: state.day, time: state.time }, done = isGoal(booked);
    return { ...s, booked, slips: state.slips + (done ? 0 : 1), note: done ? 'done' : 'wrong' };
  }
  if (key === 'undo') return { ...s, day: null, time: null, booked: FIRST, note: 'back' };
  return { ...s, ...key };
}

// ---- contrast: colours as red, green and blue from 0 to 255.
export type Rgb = readonly [number, number, number];
const linear = (value: number) => { const c = value / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const written = (light: number) => Math.round(255 * (light <= 0.0031308 ? 12.92 * light : 1.055 * light ** (1 / 2.4) - 0.055));
export const luminance = ([r, g, b]: Rgb) => 0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b);
// `glare` is the light of the surroundings thrown back by the screen, as a part of the screen's own white.
export function contrast(a: Rgb, b: Rgb, glare = 0) {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + glare + 0.05) / (low + glare + 0.05);
}
// Towards black by a percentage, or towards white by a negative one.
export const shade = (color: Rgb, percent: number): Rgb => color.map(v => Math.round(percent >= 0 ? v * (1 - percent / 100) : v + (255 - v) * -percent / 100)) as unknown as Rgb;
// How a colour looks with the glare on it, or with its hue taken away.
export const inGlare = (color: Rgb, glare: number): Rgb => color.map(v => written((linear(v) + glare) / (1 + glare))) as unknown as Rgb;
export const inGrey = (color: Rgb): Rgb => { const v = written(luminance(color)); return [v, v, v]; };
export const css = (color: Rgb) => `rgb(${color.join(' ')})`;

export const PAIRS = [
  { name: '薄い灰色と白', text: [170, 170, 170], back: [255, 255, 255] },
  { name: '赤と緑', text: [208, 48, 48], back: [40, 122, 82] },
  { name: '黄色と白', text: [240, 184, 0], back: [255, 255, 255] },
  { name: '紺と白', text: [31, 58, 110], back: [255, 255, 255] },
] as const satisfies readonly { name: string; text: Rgb; back: Rgb }[];
export const GLARE = 0.25;
export const LEVELS = [{ name: '大きな文字', least: 3 }, { name: '本文', least: 4.5 }, { name: '厳しい基準', least: 7 }] as const;
