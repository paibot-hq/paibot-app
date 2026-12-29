// cal: a calendar. Ubuntu's is ncal's (cal and ncal, two programs in one, which know no --help), AlmaLinux's is util-linux's.
import { Usage, type Ctx } from '../shell.ts';
import { only } from '../world.ts';
import { dateWords, localParts, parseDate } from '../zone.ts';
import { getopt } from './getopt.ts';
import { bad, options, plain, textPrograms, textWidth, unsupported } from './text-lib.ts';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const monthOf = (word: string): number => { const at = MONTHS.findIndex(name => word.length >= 3 && name.toLowerCase().startsWith(word.toLowerCase())); return at < 0 ? -1 : at + 1; };
const mod = (a: number, b: number) => ((a % b) + b) % b;
// Days since 1 January 1 (a Saturday, in the calendar of the time); Britain skipped 3–13 September 1752.
const julian = (y: number, m: number, d: number) => y < 1752 || (y === 1752 && (m < 9 || (m === 9 && d < 14)));
const leap = (y: number) => y % 4 === 0 && (y <= 1752 || y % 100 !== 0 || y % 400 === 0);
const lengthOf = (y: number, m: number) => m === 2 ? leap(y) ? 29 : 28 : [4, 6, 9, 11].includes(m) ? 30 : 31;
function weekday(y: number, m: number, d: number): number {
  const a = Math.floor((14 - m) / 12), yy = y + 4800 - a, mm = m + 12 * a - 3, base = d + Math.floor((153 * mm + 2) / 5) + 365 * yy + Math.floor(yy / 4);
  return mod(julian(y, m, d) ? base - 32083 + 1 : base - Math.floor(yy / 100) + Math.floor(yy / 400) - 32045 + 1, 7);
}
const yearDay = (y: number, m: number, d: number) => { let n = d; for (let i = 1; i < m; i++) n += lengthOf(y, i) - (y === 1752 && i === 9 ? 11 : 0); return n - (y === 1752 && m === 9 && d > 2 ? 11 : 0); };
// A month's weeks: the days of each, 0 for none.
function weeksOf(y: number, m: number, monday: boolean): number[][] {
  const weeks: number[][] = [[0, 0, 0, 0, 0, 0, 0]];
  for (let d = 1; d <= lengthOf(y, m); d++) {
    if (y === 1752 && m === 9 && d > 2 && d < 14) continue;
    const at = mod(weekday(y, m, d) - (monday ? 1 : 0), 7);
    if (at === 0 && weeks.at(-1)!.some(Boolean)) weeks.push([0, 0, 0, 0, 0, 0, 0]);
    weeks.at(-1)![at] = d;
  }
  return weeks;
}
interface Day { y: number; m: number; d: number }
const wordsOf = (ctx: Ctx) => { const ja = dateWords(ctx.m, ctx.sh) === 'ja'; return { month: (m: number) => ja ? `${m}月` : MONTHS[m - 1], days: ja ? ['日', '月', '火', '水', '木', '金', '土'] : ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] }; };
const turn = (days: string[], monday: boolean) => monday ? [...days.slice(1), days[0]] : days;
const inverse = (text: string) => `\x1b[7m${text.trim()}\x1b[27m`;
const cell = (n: number, text: string, width: number, today: boolean) => { const shown = n ? text : ''; return ' '.repeat(Math.max(0, width - shown.length)) + (today && n ? inverse(shown) : shown); };

const USAGE = `Usage: cal [general options] [-jy] [[month] year]
       cal [general options] [-j] [-m month] [year]
       ncal -C [general options] [-jy] [[month] year]
       ncal -C [general options] [-j] [-m month] [year]
       ncal [general options] [-bhJjpwySM] [-H yyyy-mm-dd] [-s country_code] [-W number of days] [[month] year]
       ncal [general options] [-Jeo] [year]
General options: [-31] [-A months] [-B months] [-d yyyy-mm]
`;
function bsd(ctx: Ctx, args: string[]): number {
  const { m, sh } = ctx, usage = (first = '') => new Usage(`${first}${USAGE}`, 64), plainCal = ctx.name === 'cal';
  const { list, rest, error } = getopt(args, '31A:B:Cbd:eH:hjJMm:NopSs:W:wy');
  if (error || (plainCal && list.some(([key]) => key === 'N'))) throw usage(`${ctx.name}: ${error ?? "invalid option -- 'N'"}\n`);
  const has = (key: string) => list.some(([k]) => k === key), get = (key: string) => list.findLast(([k]) => k === key)?.[1];
  const across = (plainCal || has('C') || has('b')) && !has('N');
  if (plainCal && ['H', 'M', 'S', 'W', 'e', 'h', 'o', 'p', 's', 'w', 'b', 'J'].some(has)) throw usage();
  for (const key of ['J', 'o', 'p', 's', 'W']) if (has(key)) throw unsupported(ctx, `-${key}`);
  const fail = (message: string) => { throw new Usage(`${ctx.name}: ${message}\n`, 64); };
  const now = localParts(m, sh, m.now()), today: Day = { y: now.year, m: now.month, d: now.day };
  if (rest.length > 2) throw usage();
  let year = now.year, month = now.month, whole = has('y');
  if (has('d')) { const [y, mo] = get('d')!.split('-'); year = Number(y) || 0; month = Number(mo) || 1; }
  const named = get('m') ?? (rest.length === 2 ? rest[0] : undefined);
  if (rest.length) { const text = rest.at(-1)!; if (!/^\d+$/.test(text)) fail(`not a valid year ${text}`); year = Number(text); if (rest.length === 1 && named === undefined) whole = true; }
  if (year < 1 || year > 9999) fail(`year \`${year}' not in range 1..9999`);
  if (named !== undefined) { month = /^\d+$/.test(named) ? Number(named) : monthOf(named); if (month < 1 || month > 12) fail(`${named} is neither a month number (1..12) nor a name`); }
  if (has('e')) {
    // Easter, by the Gregorian rule.
    const a = year % 19, b = Math.floor(year / 100), c = year % 100, h = (19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30, l = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - h - (c % 4)) % 7, k = Math.floor((a + 11 * h + 22 * l) / 451), n = h + l - 7 * k + 114;
    ctx.out(`${String(Math.floor(n / 31)).padStart(2, '0')}/${String(n % 31 + 1).padStart(2, '0')}/${String(year % 100).padStart(2, '0')}\n`);
    return 0;
  }
  const count = (key: string) => { const n = Number.parseInt(get(key) ?? (['3', '1'].includes(list.findLast(([k]) => k === '3' || k === '1')?.[0] ?? '') && list.findLast(([k]) => k === '3' || k === '1')![0] === '3' ? '1' : '0'), 10); return Number.isFinite(n) ? n : 0; };
  let first = year * 12 + month - 1 - count('B'), last = year * 12 + month - 1 + count('A');
  if (whole) { first = year * 12; last = first + 11; }
  // The day shown inverted: today, or the one of -H.
  const mark = has('H') ? (([y, mo, d]) => ({ y, m: mo, d }))(get('H')!.split('-').map(Number)) : plainCal || has('h') || !ctx.outTty ? null : today;
  const lit = (y: number, mo: number, d: number) => mark !== null && ctx.outTty && mark.y === y && mark.m === mo && mark.d === d;
  const j = has('j'), monday = has('M'), words = wordsOf(ctx), perRow = across ? j ? 2 : 3 : j ? 3 : 4;
  const byYear = first % 12 % perRow === 0 && last - first + 1 >= perRow, size = j ? 3 : 2;
  let shownYear = 0, out = '';
  for (let at = first; at <= last; at += perRow) {
    const months = Array.from({ length: Math.min(perRow, last - at + 1) }, (_, i) => ({ y: Math.floor((at + i) / 12), m: (at + i) % 12 + 1 }));
    if (at > first) out += '\n';
    if (byYear && months[0].y !== shownYear) { shownYear = months[0].y; out += `${String(shownYear).padStart(across ? j ? 29 : 32 : 38)}\n`; }
    const title = (one: { y: number; m: number }) => `${words.month(one.m)}${byYear ? '' : ` ${one.y}`}`, number = (one: { y: number; m: number }, d: number) => String(j && d ? yearDay(one.y, one.m, d) : d);
    if (across) {
      const wide = 7 * size + 6;
      out += `${months.map(one => { const text = title(one); return `${' '.repeat(Math.max(0, Math.floor((wide - text.length) / 2)))}${text}`.padEnd(wide + 2); }).join('')}\n`;
      out += `${months.map(() => `${turn(words.days, monday).map(day => `${j ? ' ' : ''}${day}`).join(' ')}  `).join('')}\n`;
      const grids = months.map(one => weeksOf(one.y, one.m, monday));
      for (let w = 0; w < 6; w++) out += `${grids.map((grid, i) => `${Array.from({ length: 7 }, (_, k) => { const d = grid[w]?.[k] ?? 0; return cell(d, number(months[i], d), size, lit(months[i].y, months[i].m, d)); }).join(' ')}  `).join('')}\n`;
    } else {
      const wide = 6 * (size + 1), grids = months.map(one => weeksOf(one.y, one.m, monday));
      out += `    ${months.map(one => title(one).padEnd(wide)).join('')}\n`;
      turn(words.days, monday).forEach((day, k) => { out += `${day.padEnd(2)}${grids.map((grid, i) => Array.from({ length: 6 }, (_, w) => { const d = grid[w]?.[k] ?? 0; return cell(d, number(months[i], d), size + 1, lit(months[i].y, months[i].m, d)); }).join('')).join('')}\n`; });
      if (has('w')) out += `  ${grids.map((grid, i) => Array.from({ length: 6 }, (_, w) => (grid[w] ? String(weekNumber(months[i].y, months[i].m, grid[w].find(Boolean)!, monday)) : '').padStart(size + 1)).join('')).join('')}\n`;
    }
  }
  ctx.out(out);
  return 0;
}
// The week of the year: ISO 8601's when weeks start on Monday, else the one of the week's Sunday (%U).
function weekNumber(y: number, m: number, d: number, monday: boolean): number {
  const at = Date.UTC(y, m - 1, d), day = new Date(at).getUTCDay(), key = new Date(at - (monday ? (day + 6) % 7 - 3 : day) * 86400_000);
  const of = Math.floor((key.getTime() - Date.UTC(key.getUTCFullYear(), 0, 1)) / 86400_000) + 1;
  return monday ? Math.floor((of - 1) / 7) + 1 : Math.floor((of + 6) / 7);
}

// util-linux's cal.
function linux(ctx: Ctx, args: string[]): number {
  const { m, sh } = ctx;
  if (args.some(arg => arg === '-V' || arg === '--version')) { ctx.out('cal from util-linux 2.37.4\n'); return 0; }
  const o = options(ctx, args, ['one|1', 'three|3', 'months|n=', '!span|S', 'sunday|s', 'monday|m', 'julian|j', '!reform', '!iso', 'year|y', 'twelve|Y', 'week|w=?', '!vertical|v', 'color=?'], {
    usage: '[options] [[[day] month] year]', does: 'カレンダーを表示する。何も書かないと今月。今日は白黒を逆にして示す。',
    words: { one: '1か月だけ表示する（何も書かないときと同じ）', three: '前の月・その月・次の月を表示する', months: 'その月から、この数の月を表示する', sunday: '日曜日から始める', monday: '月曜日から始める', julian: '1月1日からの日数で表示する', year: '1年を表示する', twelve: '今月から12か月を表示する', week: '週の番号も表示する', color: '今日に印を付けるか（auto always never）' },
  });
  const now = localParts(m, sh, m.now());
  let { year, month } = now, day = now.day, whole = o.has('year');
  const { rest } = o;
  const integer = (text: string, what: string, hint: string, high: number) => { if (!/^\d+$/.test(text) || Number(text) < 1 || Number(text) > high) throw plain(ctx, `illegal ${what} value: use ${hint}`); return Number(text); };
  if (rest.length > 3) throw bad(ctx, 'bad usage');
  if (rest.length === 1 && !/^\d+$/.test(rest[0])) {
    const named = monthOf(rest[0]), plus = /^([-+])(\d+)\s*(\w+)$/.exec(rest[0]), at = named > 0 ? null : parseDate(m, sh, plus ? `${plus[1]}${plus[2]} ${plus[3]}` : rest[0]);
    if (named > 0) { month = named; day = 0; } else if (at === null) throw plain(ctx, `failed to parse timestamp or unknown month name: ${rest[0]}`);
    else ({ year, month, day } = localParts(m, sh, at));
  } else if (rest.length) {
    year = integer(rest.at(-1)!, 'year', 'positive integer', 2147483646);
    if (rest.length === 1) { whole = true; if (year !== now.year) day = 0; else month = now.month; }
    if (rest.length > 1) { const text = rest.at(-2)!, named = monthOf(text); month = named > 0 ? named : integer(text, 'month', '1-12', 12); if (year !== now.year || month !== now.month) day = 0; }
    if (rest.length === 3) day = integer(rest[0], 'day', `1-${lengthOf(year, month)}`, lengthOf(year, month));
  }
  const j = o.has('julian'), monday = o.has('monday') && !o.has('sunday'), weeks = o.has('week'), words = wordsOf(ctx), size = j ? 3 : 2, wide = 7 * size + 6 + (weeks ? 3 : 0);
  const color = o.get('color') === 'always' || (o.get('color') !== 'never' && ctx.outTty), mark = year * 12 + month - 1;
  const total = whole || o.has('twelve') ? 12 : o.has('months') ? integer(o.get('months')!, 'month', 'positive integer', 9999) : o.has('three') ? 3 : 1;
  const first = whole ? year * 12 : o.has('three') && !o.has('twelve') ? mark - 1 : mark, gap = ' '.repeat(whole || o.has('twelve') ? 3 : 2);
  // As many side by side as the terminal has room for.
  const perRow = ctx.outTty ? Math.min(3, Math.max(1, Math.floor((sh.host.columns + gap.length) / (wide + gap.length)))) : 3;
  const middle = (text: string, width: number) => { const space = Math.max(0, width - textWidth(text)), left = Math.ceil(space / 2); return `${' '.repeat(left)}${text}${' '.repeat(space - left)}`; };
  let out = whole ? `${middle(String(year), perRow * wide + (perRow - 1) * 3)}\n\n` : '';
  const names = turn(j && words.days[0] === 'Su' ? ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] : words.days, monday).map(name => ' '.repeat(size - textWidth(name)) + name).join(' ');
  for (let at = first; at < first + total; at += perRow) {
    const months = Array.from({ length: Math.min(perRow, first + total - at) }, (_, i) => ({ y: Math.floor((at + i) / 12), m: (at + i) % 12 + 1 })), grids = months.map(one => weeksOf(one.y, one.m, monday));
    out += `${months.map(one => middle(`${words.month(one.m)}${whole ? '' : ` ${one.y}`}`, wide)).join(gap)}\n${months.map(() => `${weeks ? '   ' : ''}${names}`).join(gap)}\n`;
    const week = (y: number, mo: number, d: number) => monday ? weekNumber(y, mo, d, true) : Math.floor((yearDay(y, mo, d) - 1 + weekday(y, 1, 1)) / 7) + 1;
    for (let w = 0; w < 6; w++) out += `${grids.map((grid, i) => { const { y, m: mo } = months[i], days = grid[w] ?? [0, 0, 0, 0, 0, 0, 0], some = days.find(Boolean); return `${weeks ? `${some ? String(week(y, mo, some)).padStart(2) : '  '} ` : ''}${days.map(d => cell(d, String(j ? yearDay(y, mo, d) : d), size, color && day > 0 && y * 12 + mo - 1 === mark && d === day)).join(' ')}`; }).join(gap)}\n`;
  }
  ctx.out(out);
  return 0;
}

textPrograms({ cal: (ctx, args) => ctx.m.distro === 'ubuntu' ? bsd(ctx, args) : linux(ctx, args), ncal: bsd });
only('ubuntu', 'ncal');
