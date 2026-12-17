// time/elapsed's demo (timeline): a time number line from a start time to an end time, split at the o'clock times.
// Times are minutes after midnight, from 6:00 a.m. (360) to 6:00 p.m. (1080).

export type Lang = 'ja' | 'en' | 'zh';
export const MIN = 360, MAX = 1080, GAP = 5;
export const START = { start: 470, end: 505 }; // 7:50 a.m. to 8:25 a.m.
export const PRESETS = [
  { key: 'start', start: 470, end: 505 },
  { key: 'same', start: 605, end: 640 }, // 10:05 a.m. to 10:40 a.m.
  { key: 'noon', start: 685, end: 790 }, // 11:25 a.m. to 1:10 p.m.
] as const;
export const NOON = 720;

// The times the four buttons of a row would give, or null where that button is off.
export function moves(which: 'start' | 'end', t: { start: number; end: number }) {
  const ok = (x: number) => (which === 'start' ? x >= MIN && x <= t.end - GAP : x <= MAX && x >= t.start + GAP);
  const v = t[which];
  return [-60, -5, 5, 60].map(d => (ok(v + d) ? v + d : null));
}
// The line's ends: the start's o'clock time and the first o'clock time at or after the end.
export const axis = (start: number, end: number) => ({ from: Math.floor(start / 60) * 60, to: Math.ceil(end / 60) * 60 });
// The parts between the o'clock times (no part of 0 minutes).
export function segments(start: number, end: number) {
  const out: { from: number; to: number }[] = [];
  for (let a = start; a < end;) {
    const b = Math.min(end, Math.floor(a / 60) * 60 + 60);
    out.push({ from: a, to: b });
    a = b;
  }
  return out;
}
// The sum: the minutes before the first o'clock time, the whole hours together, the minutes after the last one.
export function terms(start: number, end: number) {
  const parts = segments(start, end).map(s => s.to - s.from);
  const out: { kind: 'min' | 'hour'; n: number }[] = [];
  for (const p of parts) {
    if (p === 60 && out.length && out[out.length - 1].kind === 'hour') out[out.length - 1].n += 1;
    else out.push(p === 60 ? { kind: 'hour', n: 1 } : { kind: 'min', n: p });
  }
  return out;
}
export const total = (start: number, end: number) => end - start;

const T = {
  ja: { min: (n: number) => `${n}分`, hour: (n: number) => `${n}時間`, hm: (h: number, m: number) => (m ? `${h}時間${m}分` : `${h}時間`), plus: ' ＋ ', eq: ' ＝ ' },
  en: { min: (n: number) => `${n} min`, hour: (n: number) => `${n} ${n === 1 ? 'hour' : 'hours'}`, hm: (h: number, m: number) => `${h} ${h === 1 ? 'hour' : 'hours'}${m ? ` ${m} min` : ''}`, plus: ' + ', eq: ' = ' },
  zh: { min: (n: number) => `${n}分`, hour: (n: number) => `${n}小时`, hm: (h: number, m: number) => (m ? `${h}小时${m}分` : `${h}小时`), plus: ' + ', eq: ' = ' },
};
export const lengthText = (lang: Lang, minutes: number) => (minutes % 60 === 0 ? T[lang].hour(minutes / 60) : minutes > 60 ? T[lang].hm(Math.floor(minutes / 60), minutes % 60) : T[lang].min(minutes));
// "10分 ＋ 25分 ＝ 35分", "10分 ＋ 55分 ＝ 65分 ＝ 1時間5分", "25分 ＋ 2時間 ＝ 2時間25分", or "35分" alone.
export function equation(lang: Lang, start: number, end: number) {
  const t = T[lang], ts = terms(start, end), sum = total(start, end);
  const left = ts.map(x => (x.kind === 'min' ? t.min(x.n) : t.hour(x.n))).join(t.plus);
  const hm = t.hm(Math.floor(sum / 60), sum % 60);
  if (ts.length === 1) return ts[0].kind === 'hour' || sum < 60 ? left : `${left}${t.eq}${hm}`;
  if (ts.some(x => x.kind === 'hour')) return `${left}${t.eq}${hm}`;
  return sum >= 60 ? `${left}${t.eq}${t.min(sum)}${t.eq}${hm}` : `${left}${t.eq}${t.min(sum)}`;
}
// A time of day with a.m./p.m.: 午前7時50分, 7:50 a.m., 上午7时50分; 12:00 is noon.
export function clockText(lang: Lang, minutes: number) {
  const h24 = Math.floor(minutes / 60), m = minutes % 60, pm = h24 >= 12, h12 = h24 % 12;
  if (minutes === NOON) return lang === 'ja' ? '正午' : lang === 'en' ? 'noon' : '中午12时';
  if (lang === 'en') return `${h12 || 12}:${String(m).padStart(2, '0')} ${pm ? 'p.m.' : 'a.m.'}`;
  if (lang === 'zh') return `${h24 === 12 ? '中午' : pm ? '下午' : '上午'}${h12 || 12}时${m ? `${m}分` : ''}`;
  return `${pm ? '午後' : '午前'}${h12}時${m ? `${m}分` : ''}`;
}
// The o'clock label on the line: 8時, 8:00, 8时 (12-hour), and the extra noon line.
export const hourText = (lang: Lang, minutes: number) => {
  const h = Math.floor(minutes / 60) % 12 || 12;
  return lang === 'en' ? `${h}:00` : lang === 'zh' ? `${h}时` : `${h}時`;
};
export const noonText = (lang: Lang) => (lang === 'ja' ? '正午（午後0時）' : lang === 'en' ? 'noon (12:00 p.m.)' : '中午12时');
// Which o'clock ticks get a label: all up to 6 hours, every other one beyond.
export const labelEvery = (hours: number) => (hours > 6 ? 2 : 1);
export const minorTicks = (hours: number) => hours <= 3;
