// Dates as the commands show and read them: in the zone of TZ, or of the computer's /etc/localtime. The clock itself is
// milliseconds since 1970 (`m.now()`).
import type { Machine } from './machine.ts';

// Whose TZ counts: a shell, or null for the system's own programs (daemons, the log).
type Env = { env(name: string): string | undefined } | null;
export interface LocalParts { year: number; month: number; day: number; hour: number; minute: number; second: number; ms: number; weekday: number; yearDay: number; offset: number; zone: string }

const FORMATS = new Map<string, Intl.DateTimeFormat | null>();
function formatter(name: string): Intl.DateTimeFormat | null {
  let found = FORMATS.get(name);
  if (found === undefined) {
    try { found = new Intl.DateTimeFormat('en-US', { timeZone: name, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' }); } catch { found = null; }
    FORMATS.set(name, found);
  }
  return found;
}
// Letters where the browser's English names only have "GMT+9".
const LETTERS: Record<string, string> = { 'Asia/Tokyo': 'JST', Japan: 'JST', 'Asia/Seoul': 'KST', 'Asia/Shanghai': 'CST', 'Asia/Taipei': 'CST', 'Asia/Hong_Kong': 'HKT', 'Asia/Kolkata': 'IST', 'Asia/Manila': 'PST', 'Asia/Jakarta': 'WIB', UTC: 'UTC', 'Etc/UTC': 'UTC', GMT: 'GMT', Universal: 'UTC', Zulu: 'UTC' };

// The zone's name: from TZ ("Asia/Tokyo", ":UTC", "JST-9"), else where /etc/localtime points.
export function zoneName(m: Machine, sh: Env): string {
  const tz = sh?.env('TZ')?.replace(/^:/, '');
  if (tz !== undefined) return tz.replace(/^.*\/zoneinfo\//, '') || 'UTC';
  const inside = /^TZif2\n(\S+)/.exec(m.fs.has('/etc/localtime')?.data ?? '');
  if (inside) return inside[1];
  const link = m.fs.has('/etc/localtime', undefined, '/', false);
  return link?.target?.replace(/^.*\/zoneinfo\//, '') ?? 'UTC';
}
// A zone's file under /usr/share/zoneinfo, which may be copied to /etc/localtime as well as linked.
export const zoneFile = (name: string) => `TZif2\n${name}\n`;
export const ZONE_NAMES: readonly string[] = ['Africa/Cairo', 'Africa/Johannesburg', 'Africa/Lagos', 'Africa/Nairobi', 'America/Anchorage', 'America/Argentina/Buenos_Aires', 'America/Bogota', 'America/Chicago', 'America/Denver', 'America/Halifax', 'America/Los_Angeles', 'America/Mexico_City', 'America/New_York', 'America/Sao_Paulo', 'America/Toronto', 'America/Vancouver',
  'Asia/Bangkok', 'Asia/Dhaka', 'Asia/Dubai', 'Asia/Ho_Chi_Minh', 'Asia/Hong_Kong', 'Asia/Jakarta', 'Asia/Karachi', 'Asia/Kolkata', 'Asia/Manila', 'Asia/Seoul', 'Asia/Shanghai', 'Asia/Singapore', 'Asia/Taipei', 'Asia/Tokyo', 'Australia/Brisbane', 'Australia/Perth', 'Australia/Sydney',
  'Etc/GMT', 'Etc/UTC', 'Europe/Amsterdam', 'Europe/Berlin', 'Europe/Istanbul', 'Europe/London', 'Europe/Madrid', 'Europe/Moscow', 'Europe/Paris', 'Europe/Rome', 'Europe/Stockholm', 'Europe/Zurich', 'Pacific/Auckland', 'Pacific/Guam', 'Pacific/Honolulu', 'GMT', 'Japan', 'UTC'];
export const validZone = (name: string) => /^[A-Za-z]/.test(name) && formatter(name) !== null;

// "JST-9", "UTC0", "<+09>-9": the offset is what to add to local time to get UTC, so its sign is turned.
function posix(name: string): { letters: string; offset: number } | null {
  const m = /^(?:([A-Za-z]{3,})|<([^>]+)>)([-+]?)(\d{1,2})(?::(\d\d))?/.exec(name);
  return m ? { letters: m[1] ?? m[2], offset: (m[3] === '-' ? 1 : -1) * (Number(m[4]) * 60 + Number(m[5] ?? 0)) } : null;
}
// Minutes east of UTC at a moment.
export function offsetAt(zone: string, ms: number): number {
  const fixed = posix(zone);
  if (fixed) return fixed.offset;
  const format = formatter(zone);
  if (!format) return 0;
  const p: Record<string, number> = {};
  for (const { type, value } of format.formatToParts(ms)) p[type] = Number(value);
  return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000) / 60_000);
}
function letters(zone: string, ms: number, offset: number): string {
  const fixed = posix(zone);
  if (fixed) return fixed.letters;
  if (LETTERS[zone]) return LETTERS[zone];
  // An unknown name is read as letters with no offset, as the C library does.
  if (!formatter(zone)) return /^[A-Za-z]{3,}/.exec(zone)?.[0] ?? 'UTC';
  for (const locale of ['en-US', 'en-GB', 'en-AU']) {
    const name = new Intl.DateTimeFormat(locale, { timeZone: zone, timeZoneName: 'short' }).formatToParts(ms).find(part => part.type === 'timeZoneName')?.value ?? '';
    if (/^[A-Z]{3,5}$/.test(name) && name !== 'GMT') return name;
    if (name === 'GMT' && offset === 0) return name;
  }
  if (zone === 'Europe/London') return 'BST';
  return numeric(offset).replace(/00$/, '');
}
const two = (n: number) => String(n).padStart(2, '0');
const numeric = (offset: number, colon = '') => `${offset < 0 ? '-' : '+'}${two(Math.floor(Math.abs(offset) / 60))}${colon}${two(Math.abs(offset) % 60)}`;

export function partsIn(zone: string, ms: number): LocalParts {
  const offset = offsetAt(zone, ms);
  const t = new Date(ms + offset * 60_000);
  const year = t.getUTCFullYear();
  return {
    year, month: t.getUTCMonth() + 1, day: t.getUTCDate(), hour: t.getUTCHours(), minute: t.getUTCMinutes(), second: t.getUTCSeconds(), ms: t.getUTCMilliseconds(),
    weekday: t.getUTCDay(), yearDay: Math.floor((t.getTime() - Date.UTC(year, 0, 1)) / 86400_000) + 1, offset, zone: letters(zone, ms, offset),
  };
}
export const localParts = (m: Machine, sh: Env, ms: number): LocalParts => partsIn(zoneName(m, sh), ms);
// The moment a local date and time stands for. Months from 1; values past their range carry over, as mktime does.
export function fromLocal(m: Machine, sh: Env, year: number, month: number, day: number, hour = 0, minute = 0, second = 0): number {
  const zone = zoneName(m, sh), wall = Date.UTC(year, month - 1, day, hour, minute, second);
  const first = wall - offsetAt(zone, wall) * 60_000;
  return wall - offsetAt(zone, first) * 60_000;
}

// The clock counts milliseconds; the digits below them are made up from the time, so that they look like a real file's.
export function nanoseconds(ms: number): number {
  const part = ((ms % 1000) + 1000) % 1000;
  if (part === 0) return 0;
  const seed = Math.floor(ms) % 1_000_003;
  return Math.floor(part) * 1_000_000 + (seed * 48271) % 1_000_000;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
// ISO 8601's year and week.
function isoWeek(p: LocalParts): { year: number; week: number } {
  const thursday = new Date(Date.UTC(p.year, p.month - 1, p.day - ((p.weekday + 6) % 7) + 3));
  const year = thursday.getUTCFullYear();
  return { year, week: 1 + Math.floor((thursday.getTime() - Date.UTC(year, 0, 1)) / (7 * 86400_000)) };
}

// strftime with GNU date's additions: %N, %s, %:z, and the flags - _ 0 ^ # with a width.
export function formatDate(m: Machine, sh: Env, ms: number, format: string): string { return formatIn(zoneName(m, sh), ms, format); }
export function formatIn(zone: string, ms: number, format: string): string {
  const p = partsIn(zone, ms);
  const sub = (f: string) => formatIn(zone, ms, f);
  return format.replace(/%([-_0^#+]*)(\d*)(:{0,3}z|[A-Za-z%+])/g, (whole, flags: string, width: string, c: string) => {
    const num = (n: number, digits: number, pad = '0') => {
      const fill = flags.includes('-') ? '' : flags.includes('_') ? ' ' : flags.includes('0') ? '0' : pad;
      return fill ? String(n).padStart(Math.max(digits, Number(width)), fill) : String(n);
    };
    const text = (s: string) => { const v = flags.includes('^') ? s.toUpperCase() : flags.includes('#') ? (c === 'Z' || c === 'p' ? s.toLowerCase() : s.toUpperCase()) : s; return v.padStart(Number(width), flags.includes('0') ? '0' : ' '); };
    const hour12 = p.hour % 12 || 12;
    switch (c) {
      case 'a': return text(DAYS[p.weekday].slice(0, 3)); case 'A': return text(DAYS[p.weekday]);
      case 'b': case 'h': return text(MONTHS[p.month - 1].slice(0, 3)); case 'B': return text(MONTHS[p.month - 1]);
      case 'c': return text(sub('%a %b %e %H:%M:%S %Y')); case 'C': return num(Math.floor(p.year / 100), 2);
      case 'd': return num(p.day, 2); case 'D': case 'x': return text(sub('%m/%d/%y')); case 'e': return num(p.day, 2, ' ');
      case 'F': return text(sub('%Y-%m-%d')); case 'g': return num(isoWeek(p).year % 100, 2); case 'G': return num(isoWeek(p).year, 4);
      case 'H': return num(p.hour, 2); case 'I': return num(hour12, 2); case 'j': return num(p.yearDay, 3); case 'k': return num(p.hour, 2, ' '); case 'l': return num(hour12, 2, ' ');
      case 'm': return num(p.month, 2); case 'M': return num(p.minute, 2); case 'n': return '\n'; case 't': return '\t';
      case 'N': { const n = String(nanoseconds(ms)).padStart(9, '0'); return flags.includes('-') ? n.replace(/0+$/, '') : n.slice(0, Number(width) || 9); }
      case 'p': return text(p.hour < 12 ? 'AM' : 'PM'); case 'P': return text(p.hour < 12 ? 'am' : 'pm');
      case 'q': return String(Math.ceil(p.month / 3)); case 'r': return text(sub('%I:%M:%S %p')); case 'R': return text(sub('%H:%M'));
      case 's': return String(Math.floor(ms / 1000)); case 'S': return num(p.second, 2); case 'T': case 'X': return text(sub('%H:%M:%S'));
      case 'u': return num(p.weekday || 7, 1); case 'w': return num(p.weekday, 1);
      case 'U': return num(Math.floor((p.yearDay + 6 - p.weekday) / 7), 2); case 'W': return num(Math.floor((p.yearDay + 6 - (p.weekday + 6) % 7) / 7), 2); case 'V': return num(isoWeek(p).week, 2);
      case 'y': return num(p.year % 100, 2); case 'Y': return num(p.year, 1);
      case 'z': return numeric(p.offset); case ':z': return numeric(p.offset, ':'); case '::z': return `${numeric(p.offset, ':')}:00`; case ':::z': return numeric(p.offset).replace(/00$/, '');
      case 'Z': return text(p.zone); case '%': return '%'; case '+': return text(sub('%a %b %e %H:%M:%S %Z %Y'));
    }
    return whole;
  });
}

const UNITS: Record<string, [('year' | 'month' | 'day' | 'hour' | 'minute' | 'second'), number]> = {
  year: ['year', 1], month: ['month', 1], fortnight: ['day', 14], week: ['day', 7], day: ['day', 1], hour: ['hour', 1], minute: ['minute', 1], min: ['minute', 1], second: ['second', 1], sec: ['second', 1],
};
const ZONES: Record<string, number> = { z: 0, utc: 0, gmt: 0, ut: 0, jst: 540, est: -300, edt: -240, cst: -360, cdt: -300, mst: -420, mdt: -360, pst: -480, pdt: -420, bst: 60, cet: 60, cest: 120 };
// A date written the way `date -d`, `touch -d` and `find -newermt` take it: "2027-01-18 09:00", "Jan 18", "yesterday 13:00",
// "next monday", "3 days ago", "@0". Null when it can't be read.
export function parseDate(m: Machine, sh: Env, text: string, now = m.now()): number | null {
  const p = localParts(m, sh, now);
  const add = { year: 0, month: 0, day: 0, hour: 0, minute: 0, second: 0 };
  let date: [number, number, number] | null = null, time: [number, number, number] | null = null, zone: number | null = null, weekday: [number, number] | null = null, dated = false;
  let s = text.trim().toLowerCase().replace(/\([^)]*\)/g, ' ');
  if (!s) return fromLocal(m, sh, p.year, p.month, p.day);
  const at = /^@(-?\d+(?:\.\d+)?)$/.exec(s);
  if (at) return Math.floor(Number(at[1]) * 1000);
  const month = (name: string) => MONTHS.findIndex(full => full.toLowerCase() === name || full.slice(0, 3).toLowerCase() === name) + 1 || (name === 'sept' ? 9 : 0);
  const take = (re: RegExp) => { const found = re.exec(s); if (found) s = s.slice(found[0].length); return found; };
  const century = (y: string) => y.length > 2 ? Number(y) : Number(y) + (Number(y) < 69 ? 2000 : 1900);
  while ((s = s.replace(/^[\s,]+/, ''))) {
    let f: RegExpExecArray | null;
    if ((f = take(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:t(?=\d)|(?!\d))/))) { date = [Number(f[1]), Number(f[2]), Number(f[3])]; dated = true; }
    else if ((f = take(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?!\d)/))) date = [f[3] ? century(f[3]) : p.year, Number(f[1]), Number(f[2])];
    else if ((f = take(/^(\d{1,2}):(\d{2})(?::(\d{2})(?:[.,]\d+)?)?\s*(am|pm)?(?=z\b|[^a-z\d]|$)/))) {
      const h = Number(f[1]);
      if (f[4] ? h < 1 || h > 12 : h > 24) return null;
      time = [f[4] ? h % 12 + (f[4] === 'pm' ? 12 : 0) : h, Number(f[2]), Number(f[3] ?? 0)];
    } else if ((f = take(/^(\d{1,2})\s*(am|pm)\b/))) { if (Number(f[1]) < 1 || Number(f[1]) > 12) return null; time = [Number(f[1]) % 12 + (f[2] === 'pm' ? 12 : 0), 0, 0]; }
    else if (time && (f = take(/^([-+])(\d{2}):?(\d{2})?(?!\d|\s*[a-z])/))) zone = (f[1] === '-' ? -1 : 1) * (Number(f[2]) * 60 + Number(f[3] ?? 0));
    else if ((f = take(/^(\d{1,2})[\s-]*([a-z]{3,9})\.?(?:[\s-]+(\d{4}))?(?=[\s,]|$)/)) && month(f[2])) { date = [f[3] ? Number(f[3]) : p.year, month(f[2]), Number(f[1])]; dated = Boolean(f[3]); }
    else if (f) {
      // "3 days": what looked like a day and a month is an amount.
      s = `${f[0]}${s}`;
      if (!relative()) return null;
    } else if ((f = take(/^([a-z]{3,9})\.?\s+(\d{1,2})(?:(?:st|nd|rd|th))?(?!\d|:|\s*(?:am|pm)\b)(?:\s*,?\s*(\d{4})(?!\d|:))?/)) && month(f[1])) { date = [f[3] ? Number(f[3]) : p.year, month(f[1]), Number(f[2])]; dated = Boolean(f[3]); }
    else if (f) { s = `${f[0]}${s}`; if (!word()) return null; }
    else if ((f = take(/^(\d{4})(\d{2})(\d{2})(?!\d)/))) { date = [Number(f[1]), Number(f[2]), Number(f[3])]; dated = true; }
    else if (date && !dated && (f = take(/^(\d{4})(?!\d)/))) date[0] = Number(f[1]);
    else if ((f = take(/^(\d{2})(\d{2})(?!\d)/))) time = [Number(f[1]), Number(f[2]), 0];
    else if (!relative() && !word()) return null;
  }
  function relative(): boolean {
    const f = take(/^([-+]?)\s*(\d+)?\s*(year|month|fortnight|week|day|hour|minute|min|second|sec)s?\b(\s+ago\b)?/);
    if (!f) return false;
    const [unit, times] = UNITS[f[3]];
    add[unit] += (f[1] === '-' ? -1 : 1) * (f[4] ? -1 : 1) * Number(f[2] ?? 1) * times;
    return true;
  }
  function word(): boolean {
    const f = take(/^[a-z]+\b/);
    if (!f) return false;
    const w = f[0];
    if (w === 'now' || w === 'today') return true;
    if (w === 'yesterday' || w === 'tomorrow') { add.day += w === 'tomorrow' ? 1 : -1; return true; }
    if (w === 'noon' || w === 'midnight') return false;
    if (w === 'next' || w === 'last' || w === 'this') {
      const by = w === 'next' ? 1 : w === 'last' ? -1 : 0;
      const unit = take(/^\s+(year|month|fortnight|week|day|hour|minute|min|second|sec)\b/);
      if (unit) { const [name, times] = UNITS[unit[1]]; add[name] += by * times; return true; }
      const day = take(/^\s+([a-z]+)\b/), which = day ? dayOf(day[1]) : -1;
      if (which < 0) return false;
      weekday = [which, by];
      return true;
    }
    const day = dayOf(w);
    if (day >= 0) { weekday = [day, 0]; return true; }
    if (ZONES[w] !== undefined) { zone = ZONES[w]; return true; }
    return false;
  }
  function dayOf(w: string) { return DAYS.findIndex(full => full.toLowerCase() === w || full.slice(0, 3).toLowerCase() === w || (w.length > 3 && full.toLowerCase().startsWith(w))); }
  if (date && (date[1] < 1 || date[1] > 12 || date[2] < 1 || date[2] > new Date(Date.UTC(date[0], date[1], 0)).getUTCDate())) return null;
  const clock = time as [number, number, number] | null;
  if (clock && (clock[1] > 59 || clock[2] > 60)) return null;
  let [y, mo, d] = date ?? [p.year, p.month, p.day];
  const named = weekday as [number, number] | null;
  const [h, mi, se] = clock ?? (date || named ? [0, 0, 0] : [p.hour, p.minute, p.second]);
  if (named && !date) { const ahead = (named[0] - p.weekday + 7) % 7; d += ahead + 7 * (named[1] > 0 && ahead ? 0 : named[1]); }
  y += add.year; mo += add.month; d += add.day;
  const base = zone === null ? fromLocal(m, sh, y, mo, d, h, mi, se) : Date.UTC(y, mo - 1, d, h, mi, se) - (zone as number) * 60_000;
  const keep = clock || date || named ? 0 : p.ms;
  return base + keep + (add.hour * 3600 + add.minute * 60 + add.second) * 1000;
}
