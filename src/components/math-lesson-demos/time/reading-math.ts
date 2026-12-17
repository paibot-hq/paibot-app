// time/reading's demo (clock-hands): an analog clock read from its two hands. The time is t minutes after 12:00, 0 to 719
// (1 to 12 o'clock only, no a.m./p.m.).

export const DAY = 720;
export const START = 10 * 60 + 20; // 10:20
export const PRESETS = [
  { key: 'start', t: 10 * 60 + 20 },
  { key: 'half', t: 6 * 60 + 30 },
  { key: 'b', t: 1 * 60 + 45 },
  { key: 'c', t: 10 },
] as const;

const wrap = (t: number) => ((t % DAY) + DAY) % DAY;
export const hourOf = (t: number) => Math.floor(wrap(t) / 60) || 12;
export const minuteOf = (t: number) => wrap(t) % 60;
// Angles in degrees, clockwise from 12.
export const hourAngle = (t: number) => (((hourOf(t) % 12) + minuteOf(t) / 60) * 30);
export const minuteAngle = (t: number) => minuteOf(t) * 6;
// The time after the buttons: ±1 or ±5 minutes (12:59 + 1 → 1:00; 1:00 − 1 → 12:59).
export const step = (t: number, d: number) => wrap(t + d);
// The long hand dragged to the mark nearest angle deg (clockwise from 12): it moves the shorter way round from where it
// was, so passing 12 clockwise adds an hour and counter-clockwise takes one away.
export function dragTo(t: number, deg: number) {
  const m = Math.round((((deg % 360) + 360) % 360) / 6) % 60;
  let d = m - minuteOf(t);
  if (d > 30) d -= 60;
  if (d <= -30) d += 60;
  return wrap(t + d);
}
export const nextNumber = (n: number) => (n % 12) + 1;
// The three reading lines.
export function reading(t: number) {
  const h = hourOf(t), m = minuteOf(t);
  const hour = m === 0 ? { kind: 'on' as const, n: h, hour: h } : { kind: 'between' as const, a: h, b: nextNumber(h), hour: h };
  const at = Math.floor(m / 5), past = m % 5;
  const minute = m === 0 ? { kind: 'twelve' as const, minute: 0 }
    : past === 0 ? { kind: 'on' as const, n: at, minute: m }
    : { kind: 'between' as const, a: at || 12, b: at + 1, base: at * 5, past, minute: m };
  return { hour, minute, h, m, digital: `${h}:${String(m).padStart(2, '0')}` };
}
