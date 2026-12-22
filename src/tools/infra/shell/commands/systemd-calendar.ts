// OnCalendar= of systemd timers: "daily", "Mon..Fri 09:00", "*:0/15", "*-*-01 03:00".
import type { Machine } from '../machine.ts';
import { fromLocal, localParts } from '../zone.ts';

interface Part { from: number; to?: number; every?: number }
// null: any value.
type Parts = Part[] | null;
export interface Calendar { weekdays: number[] | null; year: Parts; month: Parts; day: Parts; hour: Parts; minute: Parts; second: Parts; fromEnd?: boolean; zone?: string }

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WORDS: Record<string, string> = {
  minutely: '*-*-* *:*:00', hourly: '*-*-* *:00:00', daily: '*-*-* 00:00:00', monthly: '*-*-01 00:00:00', weekly: 'Mon *-*-* 00:00:00', yearly: '*-01-01 00:00:00', annually: '*-01-01 00:00:00',
  quarterly: '*-01,04,07,10-01 00:00:00', semiannually: '*-01,07-01 00:00:00', 'semi-annually': '*-01,07-01 00:00:00',
};
function parts(text: string, low: number, high: number): Parts | undefined {
  if (text === '*') return null;
  const out: Part[] = [];
  for (const one of text.split(',')) {
    const m = /^(\*|\d+)(?:\.\.(\d+))?(?:\/(\d+))?$/.exec(one);
    if (!m) return undefined;
    const from = m[1] === '*' ? low : Number(m[1]), to = m[2] === undefined ? undefined : Number(m[2]), every = m[3] === undefined ? undefined : Number(m[3]);
    if (from < low || from > high || (to !== undefined && (to > high || to < from)) || every === 0) return undefined;
    if (m[1] === '*' && every === undefined) return null;
    out.push({ from, ...(to !== undefined && { to }), ...(every !== undefined && { every }) });
  }
  return out.sort((a, b) => a.from - b.from);
}
export function parseCalendar(source: string): Calendar | null {
  let text = source.trim();
  if (WORDS[text.toLowerCase()]) text = WORDS[text.toLowerCase()];
  if (!text) return null;
  const spec: Calendar = { weekdays: null, year: null, month: null, day: null, hour: [{ from: 0 }], minute: [{ from: 0 }], second: [{ from: 0 }] };
  const words = text.split(/\s+/);
  if (words.at(-1) === 'UTC') { spec.zone = 'UTC'; words.pop(); }
  if (/^[A-Za-z]/.test(words[0] ?? '')) {
    const days = new Set<number>();
    for (const one of words.shift()!.replace(/,$/, '').split(',')) {
      const [a, b] = one.split('..').map(name => DAYS.findIndex(day => name.length >= 3 && ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'][DAYS.indexOf(day)].startsWith(name.toLowerCase())));
      if (a < 0 || (one.includes('..') && !(b >= a))) return null;
      for (let d = a; d <= (b ?? a); d++) days.add(d);
    }
    if (days.size < 7) spec.weekdays = [...days].sort((x, y) => x - y);
  }
  const date = words[0]?.includes('-') || words[0]?.includes('~') ? words.shift()! : null;
  if (date) {
    const m = /^(?:([^-~]+)-)?([^-~]+)([-~])([^-~]+)$/.exec(date);
    if (!m) return null;
    const year = parts(m[1] ?? '*', 1970, 2200), month = parts(m[2], 1, 12), day = parts(m[4], 1, 31);
    if (year === undefined || month === undefined || day === undefined) return null;
    Object.assign(spec, { year, month, day }); if (m[3] === '~') spec.fromEnd = true;
  }
  if (words.length > 1) return null;
  if (words.length) {
    const m = /^([^:]+):([^:]+)(?::([^:]+))?$/.exec(words[0]);
    if (!m) return null;
    const hour = parts(m[1], 0, 23), minute = parts(m[2], 0, 59), second = parts(m[3] ?? '0', 0, 59);
    if (hour === undefined || minute === undefined || second === undefined) return null;
    Object.assign(spec, { hour, minute, second });
  }
  return spec;
}
const show = (value: Parts, digits: number) => value === null ? '*' : value.map(part => `${String(part.from).padStart(digits, '0')}${part.to !== undefined ? `..${String(part.to).padStart(digits, '0')}` : ''}${part.every !== undefined ? `/${part.every}` : ''}`).join(',');
export function normalForm(c: Calendar): string {
  let days = '';
  if (c.weekdays) {
    const runs: number[][] = [];
    for (const d of c.weekdays) { const run = runs.at(-1); if (run && run.at(-1) === d - 1) run.push(d); else runs.push([d]); }
    days = `${runs.map(run => run.length > 2 ? `${DAYS[run[0]]}..${DAYS[run.at(-1)!]}` : run.map(d => DAYS[d]).join(',')).join(',')} `;
  }
  return `${days}${show(c.year, 4)}-${show(c.month, 2)}${c.fromEnd ? '~' : '-'}${show(c.day, 2)} ${show(c.hour, 2)}:${show(c.minute, 2)}:${show(c.second, 2)}${c.zone ? ` ${c.zone}` : ''}`;
}
const fits = (value: Parts, n: number, high: number) => value === null || value.some(part => n >= part.from && (part.every !== undefined ? n <= (part.to ?? high) && (n - part.from) % part.every === 0 : n <= (part.to ?? part.from)));
// The first moment after `after` that fits, in the computer's own zone.
export function nextElapse(m: Machine, c: Calendar, after: number): number | null {
  const env = c.zone ? { env: (name: string) => name === 'TZ' ? 'UTC' : undefined } : null;
  const start = localParts(m, env, after + 1000 - (((after % 1000) + 1000) % 1000));
  for (let add = 0; add < 366 * 12; add++) {
    const noon = new Date(Date.UTC(start.year, start.month - 1, start.day + add));
    const [y, mo, d] = [noon.getUTCFullYear(), noon.getUTCMonth() + 1, noon.getUTCDate()];
    const last = new Date(Date.UTC(y, mo, 0)).getUTCDate();
    if (!fits(c.year, y, 2200) || !fits(c.month, mo, 12) || !fits(c.day, c.fromEnd ? last - d + 1 : d, 31) || (c.weekdays && !c.weekdays.includes((noon.getUTCDay() + 6) % 7))) continue;
    const from = add ? 0 : start.hour * 3600 + start.minute * 60 + start.second;
    for (let h = Math.floor(from / 3600); h < 24; h++) {
      if (!fits(c.hour, h, 23)) continue;
      for (let mi = h * 3600 > from ? 0 : Math.floor((from % 3600) / 60); mi < 60; mi++) {
        if (!fits(c.minute, mi, 59)) continue;
        for (let s = 0; s < 60; s++) if (h * 3600 + mi * 60 + s >= from && fits(c.second, s, 59)) return fromLocal(m, env, y, mo, d, h, mi, s);
      }
    }
  }
  return null;
}
