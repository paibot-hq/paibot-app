// What systemctl, journalctl, timedatectl and their kin share: colours, tables that fit the terminal, the pager, and times and
// spans of time in systemd's words.
import type { Machine } from '../machine.ts';
import { Input, PROGRAMS, type Ctx } from '../shell.ts';
import { formatDate, parseDate } from '../zone.ts';
import { textWidth } from './text-lib.ts';

export const NEEDS_AUTH = 'Interactive authentication required.';
const sgr = (code: string) => (text: string) => text ? `\x1b[${code}m${text}\x1b[0m` : '';
export const green = sgr('0;1;32'), red = sgr('0;1;31'), yellow = sgr('0;1;38;5;185'), grey = sgr('0;38;5;245'), bold = sgr('0;1;39'), underline = sgr('0;4');
export const plainText = (text: string) => text.replace(/\x1b\[[0-9;]*m/g, '');
const width = (text: string) => textWidth(plainText(text));
// Cuts text (which may hold colours) to a number of columns, with … in its place.
export function ellipsize(text: string, columns: number, at = 100): string {
  if (width(text) <= columns) return text;
  if (columns <= 1) return '…';
  const plain = [...plainText(text)];
  const colour = /^\x1b\[[0-9;]*m/.exec(text)?.[0];
  const wrap = (t: string) => colour ? `${colour}${t}\x1b[0m` : t;
  const x = Math.min(Math.floor(((columns - 1) * at + 50) / 100), columns - 1);
  const take = (chars: string[], room: number) => { let n = 0, i = 0; for (; i < chars.length; i++) { const w = textWidth(chars[i]); if (n + w > room) break; n += w; } return chars.slice(0, i); };
  const head = take(plain, x), tail = take([...plain].reverse(), columns - 1 - textWidth(head.join(''))).reverse();
  return wrap(`${head.join('')}…${tail.join('')}`);
}

// A table as systemd's tools print it. `room`: columns to fit, or 0 to give every column what it needs.
export interface Column { name: string; right?: boolean }
export function table(columns: Column[], rows: string[][], room: number, { header = true, color = false } = {}): string {
  const want = columns.map((column, i) => Math.max(header ? width(column.name) : 0, ...rows.map(row => width(row[i]))));
  const gaps = columns.length - 1, least = columns.length + gaps, total = want.reduce((a, b) => a + b, 0) + gaps;
  const widths = [...want];
  if (room && room >= total) {
    let extra = room - total;
    for (let i = 0; i < widths.length; i++) { const more = Math.floor(extra / (widths.length - i)); widths[i] += more; extra -= more; }
  } else if (room) {
    // Not enough: a column that needs less than its share leaves the rest to the others.
    let extra = Math.max(room, least) - least, weight = columns.length * 100, last = false;
    const set = widths.map(() => false);
    for (;;) {
      let again = false;
      for (let i = 0; i < widths.length; i++) {
        if (set[i]) continue;
        let w = 1 + Math.floor(extra * 100 / weight);
        if (w >= want[i]) { w = want[i]; again = true; } else if (!last) continue;
        widths[i] = w; set[i] = true; extra -= w - 1; weight -= 100;
        if (again && !last) break;
      }
      if (last) break;
      if (!again) last = true;
      if (weight <= 0) break;
    }
  }
  const pad = (text: string, i: number, right?: boolean) => { const cut = ellipsize(text, widths[i]), space = ' '.repeat(Math.max(0, widths[i] - width(cut))); return right ? `${space}${cut}` : `${cut}${space}`; };
  const lines: string[] = [];
  if (header) { const line = columns.map((column, i) => pad(column.name, i, column.right)).join(' '); lines.push(color ? underline(line) : line); }
  for (const row of rows) lines.push(row.map((cell, i) => i === row.length - 1 && !columns[i].right ? ellipsize(cell, widths[i]) : pad(cell, i, columns[i].right)).join(' '));
  return lines.map(line => `${line}\n`).join('');
}

// Shows text as systemd's tools do: through less on a terminal when it does not fit (Q quits), else as it is.
export async function page(ctx: Ctx, text: string, { pager = true, end = false } = {}): Promise<void> {
  const lines = text.split('\n').length - 1;
  const fits = lines <= 22 && text.split('\n').every(line => width(line) <= ctx.sh.host.columns);
  if (!pager || !ctx.outTty || fits || !PROGRAMS.has('less')) { ctx.out(text); return; }
  const less = PROGRAMS.get('less')!;
  await less({ ...ctx, name: 'less', in: new Input(text) }, [end ? '-RS+G' : '-RS'].flatMap(flag => flag.endsWith('+G') ? ['-RS', '+G'] : [flag]));
}

// Mon 2027-01-18 09:00:00 JST
export const stamp = (m: Machine, sh: Ctx['sh'] | null, ms: number) => formatDate(m, sh, ms, '%a %Y-%m-%d %H:%M:%S %Z');
const plural = (n: number, unit: string) => `${n} ${unit}${n === 1 ? '' : 's'}`;
// How long ago, or how long until: "2min 3s", "4h 33min", "4 days".
export function roughly(ms: number): string {
  const s = Math.floor(ms / 1000), n = (unit: number) => Math.floor(s / unit);
  const MIN = 60, H = 3600, D = 86400, W = 7 * D, MO = 2629800, Y = 31557600;
  if (s >= Y) return `${plural(n(Y), 'year')} ${plural(Math.floor((s % Y) / MO), 'month')}`;
  if (s >= MO) return `${plural(n(MO), 'month')} ${plural(Math.floor((s % MO) / D), 'day')}`;
  if (s >= W) return `${plural(n(W), 'week')} ${plural(Math.floor((s % W) / D), 'day')}`;
  if (s >= 2 * D) return `${n(D)} days`;
  if (s >= 25 * H) return `1 day ${Math.floor((s - D) / H)}h`;
  if (s >= 6 * H) return `${n(H)}h`;
  if (s >= H) return `${n(H)}h ${Math.floor((s % H) / MIN)}min`;
  if (s >= 5 * MIN) return `${n(MIN)}min`;
  if (s >= MIN) return `${n(MIN)}min ${s % MIN}s`;
  if (s > 0) return `${s}s`;
  return ms >= 1 ? `${Math.floor(ms)}ms` : '0';
}
export const ago = (ms: number) => ms < 1 ? 'now' : `${roughly(ms)} ago`;

const SPAN: Record<string, number> = { us: 0.001, usec: 0.001, ms: 1, msec: 1, s: 1000, sec: 1000, second: 1000, seconds: 1000, '': 1000, m: 60_000, min: 60_000, minute: 60_000, minutes: 60_000, h: 3600_000, hr: 3600_000, hour: 3600_000, hours: 3600_000, d: 86400_000, day: 86400_000, days: 86400_000, w: 604800_000, week: 604800_000, weeks: 604800_000, M: 2629800_000, month: 2629800_000, months: 2629800_000, y: 31557600_000, year: 31557600_000, years: 31557600_000 };
// "1h 30min", "5min", "10": a span in milliseconds, or null.
export function parseSpan(text: string): number | null {
  const s = text.trim();
  if (s === 'infinity') return Infinity;
  if (!s || !/^(\d+(\.\d+)?\s*[A-Za-z]*\s*)+$/.test(s)) return null;
  let total = 0;
  for (const [, n, , unit] of s.matchAll(/(\d+(\.\d+)?)\s*([A-Za-z]*)/g)) { if (SPAN[unit] === undefined) return null; total += Number(n) * SPAN[unit]; }
  return total;
}
// Every unit that counts: 1h 30min, 5.760s, 853ms.
export function span(ms: number, exact = false): string {
  if (ms === Infinity) return 'infinity';
  const out: string[] = [];
  let left = ms;
  for (const [unit, size] of [['y', SPAN.y], ['month', SPAN.M], ['w', SPAN.w], ['d', SPAN.d], ['h', SPAN.h], ['min', SPAN.m]] as const) if (left >= size) { out.push(`${Math.floor(left / size)}${unit}`); left %= size; }
  if (left >= 1000) out.push(left % 1000 && !exact ? `${(left / 1000).toFixed(3)}s` : `${Math.floor(left / 1000)}s`);
  else if (left > 0) out.push(`${Math.floor(left)}ms`);
  return out.join(' ') || '0';
}
// A moment as --since and set-time take it: "2027-01-18 09:00", "09:00", "yesterday", "1 hour ago", "-1h", "@0".
export function moment(m: Machine, sh: Ctx['sh'] | null, text: string): number | null {
  const s = text.trim(), rel = /^([+-])(.+)$/.exec(s), past = /^(.+?)\s+ago$/.exec(s);
  if (rel || past) { const by = parseSpan(rel ? rel[2] : past![1]); return by === null ? null : m.now() + (rel?.[1] === '+' ? by : -by); }
  if (s === 'yesterday' || s === 'tomorrow') return parseDate(m, sh, `${s} 00:00`);
  if (s === 'today') return parseDate(m, sh, '00:00');
  if (s === 'now') return m.now();
  if (/^@\d+$/.test(s)) return Number(s.slice(1)) * 1000;
  if (!/^(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+)?(?:\d{2,4}-\d{1,2}-\d{1,2})?(?:[ T]?\d{1,2}:\d{1,2}(?::\d{1,2}(?:\.\d+)?)?)?(?:\s+[A-Z]{3,4})?$/i.test(s)) return null;
  const at = parseDate(m, sh, s.replace(/^[a-z]+,?\s+/i, ''));
  return at !== null && !/:\d+:/.test(s) ? Math.floor(at / 60_000) * 60_000 : at;
}
