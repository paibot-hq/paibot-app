// Dates as the commands show and read them: in the zone of TZ, or of the computer's /etc/localtime. The clock itself is
// milliseconds since 1970 (`m.now()`).
import type { Machine } from './machine.ts';
import { packages } from './state.ts';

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
// Ubuntu's list (the tzdata package), by area.
const AREAS: Record<string, string> = {
  Africa: 'Abidjan Accra Addis_Ababa Algiers Asmara Bamako Bangui Banjul Bissau Blantyre Brazzaville Bujumbura Cairo Casablanca Ceuta Conakry Dakar Dar_es_Salaam Djibouti Douala El_Aaiun Freetown Gaborone Harare Johannesburg Juba Kampala Khartoum Kigali Kinshasa Lagos Libreville Lome Luanda Lubumbashi Lusaka Malabo Maputo Maseru Mbabane Mogadishu Monrovia Nairobi Ndjamena Niamey Nouakchott Ouagadougou Porto-Novo Sao_Tome Timbuktu Tripoli Tunis Windhoek',
  America: 'Adak Anchorage Anguilla Antigua Araguaina Argentina/Buenos_Aires Argentina/Catamarca Argentina/Cordoba Argentina/Jujuy Argentina/La_Rioja Argentina/Mendoza Argentina/Rio_Gallegos Argentina/Salta Argentina/San_Juan Argentina/San_Luis Argentina/Tucuman Argentina/Ushuaia Aruba Asuncion Atikokan Atka Bahia Bahia_Banderas Barbados Belem Belize Blanc-Sablon Boa_Vista Bogota Boise Cambridge_Bay Campo_Grande Cancun Caracas Cayenne Cayman Chicago Chihuahua Ciudad_Juarez Coral_Harbour Costa_Rica Coyhaique Creston Cuiaba Curacao Danmarkshavn Dawson Dawson_Creek Denver Detroit Dominica Edmonton Eirunepe El_Salvador Ensenada Fort_Nelson Fortaleza Glace_Bay Goose_Bay Grand_Turk Grenada Guadeloupe Guatemala Guayaquil Guyana Halifax Havana Hermosillo Indiana/Indianapolis Indiana/Knox Indiana/Marengo Indiana/Petersburg Indiana/Tell_City Indiana/Vevay Indiana/Vincennes Indiana/Winamac Inuvik Iqaluit Jamaica Juneau Kentucky/Louisville Kentucky/Monticello Kralendijk La_Paz Lima Los_Angeles Lower_Princes Maceio Managua Manaus Marigot Martinique Matamoros Mazatlan Menominee Merida Metlakatla Mexico_City Miquelon Moncton Monterrey Montevideo Montreal Montserrat Nassau New_York Nipigon Nome Noronha North_Dakota/Beulah North_Dakota/Center North_Dakota/New_Salem Nuuk Ojinaga Panama Pangnirtung Paramaribo Phoenix Port-au-Prince Port_of_Spain Porto_Acre Porto_Velho Puerto_Rico Punta_Arenas Rainy_River Rankin_Inlet Recife Regina Resolute Rio_Branco Santa_Isabel Santarem Santiago Santo_Domingo Sao_Paulo Scoresbysund Shiprock Sitka St_Barthelemy St_Johns St_Kitts St_Lucia St_Thomas St_Vincent Swift_Current Tegucigalpa Thule Thunder_Bay Tijuana Toronto Tortola Vancouver Virgin Whitehorse Winnipeg Yakutat Yellowknife',
  Antarctica: 'Casey Davis DumontDUrville Macquarie Mawson McMurdo Palmer Rothera Syowa Troll Vostok',
  Arctic: 'Longyearbyen',
  Asia: 'Aden Almaty Amman Anadyr Aqtau Aqtobe Ashgabat Atyrau Baghdad Bahrain Baku Bangkok Barnaul Beirut Bishkek Brunei Chita Choibalsan Chongqing Colombo Damascus Dhaka Dili Dubai Dushanbe Famagusta Gaza Harbin Hebron Ho_Chi_Minh Hong_Kong Hovd Irkutsk Istanbul Jakarta Jayapura Jerusalem Kabul Kamchatka Karachi Kashgar Kathmandu Khandyga Kolkata Krasnoyarsk Kuala_Lumpur Kuching Kuwait Macau Magadan Makassar Manila Muscat Nicosia Novokuznetsk Novosibirsk Omsk Oral Phnom_Penh Pontianak Pyongyang Qatar Qostanay Qyzylorda Riyadh Sakhalin Samarkand Seoul Shanghai Singapore Srednekolymsk Taipei Tashkent Tbilisi Tehran Tel_Aviv Thimphu Tokyo Tomsk Ulaanbaatar Urumqi Ust-Nera Vientiane Vladivostok Yakutsk Yangon Yekaterinburg Yerevan',
  Atlantic: 'Azores Bermuda Canary Cape_Verde Faroe Jan_Mayen Madeira Reykjavik South_Georgia St_Helena Stanley',
  Australia: 'Adelaide Brisbane Broken_Hill Canberra Currie Darwin Eucla Hobart Lindeman Lord_Howe Melbourne Perth Sydney Yancowinna',
  '': 'CET CST6CDT EET EST EST5EDT Factory GMT HST MET MST MST7MDT PST8PDT UTC WET',
  Etc: 'GMT GMT+0 GMT+1 GMT+10 GMT+11 GMT+12 GMT+2 GMT+3 GMT+4 GMT+5 GMT+6 GMT+7 GMT+8 GMT+9 GMT-0 GMT-1 GMT-10 GMT-11 GMT-12 GMT-13 GMT-14 GMT-2 GMT-3 GMT-4 GMT-5 GMT-6 GMT-7 GMT-8 GMT-9 GMT0 Greenwich UCT UTC Universal Zulu',
  Europe: 'Amsterdam Andorra Astrakhan Athens Belfast Belgrade Berlin Bratislava Brussels Bucharest Budapest Busingen Chisinau Copenhagen Dublin Gibraltar Guernsey Helsinki Isle_of_Man Istanbul Jersey Kaliningrad Kirov Kyiv Lisbon Ljubljana London Luxembourg Madrid Malta Mariehamn Minsk Monaco Moscow Nicosia Oslo Paris Podgorica Prague Riga Rome Samara San_Marino Sarajevo Saratov Simferopol Skopje Sofia Stockholm Tallinn Tirane Tiraspol Ulyanovsk Vaduz Vatican Vienna Vilnius Volgograd Warsaw Zagreb Zurich',
  Indian: 'Antananarivo Chagos Christmas Cocos Comoro Kerguelen Mahe Maldives Mauritius Mayotte Reunion',
  Pacific: 'Apia Auckland Bougainville Chatham Chuuk Easter Efate Fakaofo Fiji Funafuti Galapagos Gambier Guadalcanal Guam Honolulu Johnston Kanton Kiritimati Kosrae Kwajalein Majuro Marquesas Midway Nauru Niue Norfolk Noumea Pago_Pago Palau Pitcairn Pohnpei Port_Moresby Rarotonga Saipan Samoa Tahiti Tarawa Tongatapu Wake Wallis Yap',
};
export const ZONE_NAMES: readonly string[] = Object.entries(AREAS).flatMap(([area, names]) => names.split(' ').map(name => area ? `${area}/${name}` : name)).sort((a, b) => a < b ? -1 : 1);
export const validZone = (name: string) => ZONE_NAMES.includes(name) || (/^[A-Za-z]/.test(name) && formatter(name) !== null);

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

// The locales a computer has (locale -a), by the names it lists them under: what locale-gen made (./commands/time-locale.ts), and on
// AlmaLinux those of the glibc-langpack packages.
const LANGPACKS: Record<string, string[]> = { ja: ['ja_JP.eucjp', 'ja_JP.utf8'], en: ['en_AU.utf8', 'en_CA.utf8', 'en_GB.utf8', 'en_US.utf8'], de: ['de_DE.utf8'], fr: ['fr_FR.utf8'] };
export const made = (m: Machine): string[] => m.part('locales', () => ({ list: m.distro === 'ubuntu' ? ['C.utf8', 'ja_JP.utf8'] : ['C.utf8'] })).list;
export const locales = (m: Machine): string[] => m.distro === 'ubuntu' ? made(m) : [...made(m), ...packages(m).list.flatMap(({ name, installed }) => installed && name.startsWith('glibc-langpack-') ? LANGPACKS[name.slice(15)] ?? [] : [])];
export const localeName = (name: string) => name.replace(/\.(.+)$/, (_, set: string) => `.${set.toLowerCase().replace(/[^a-z0-9]/g, '')}`);
// Whose words dates are written in: LC_ALL, LC_TIME, then LANG, when the computer has that locale. Only Japanese and American
// dates are known here; every other message of every command stays English (a real computer in Japanese says many of them in Japanese).
export type Words = 'C' | 'ja' | 'en';
export function dateWords(m: Machine, sh: Env): Words {
  const name = sh?.env('LC_ALL') || sh?.env('LC_TIME') || sh?.env('LANG') || 'C';
  return /^(C|POSIX)\b/.test(name) || !locales(m).includes(localeName(name)) ? 'C' : name.startsWith('ja_JP') ? 'ja' : name.startsWith('en_US') ? 'en' : 'C';
}
const WORDS: Record<Words, { c: string; x: string; X: string; r: string }> = {
  C: { c: '%a %b %e %H:%M:%S %Y', x: '%m/%d/%y', X: '%H:%M:%S', r: '%I:%M:%S %p' },
  ja: { c: '%Y年%m月%d日 %H時%M分%S秒', x: '%Y年%m月%d日', X: '%H時%M分%S秒', r: '%p%I時%M分%S秒' },
  en: { c: '%a %d %b %Y %r %Z', x: '%m/%d/%Y', X: '%I:%M:%S %p', r: '%I:%M:%S %p' },
};

// strftime with GNU date's additions: %N, %s, %:z, and the flags - _ 0 ^ # with a width.
export function formatDate(m: Machine, sh: Env, ms: number, format: string): string { return formatIn(zoneName(m, sh), ms, format); }
// The same in the words of the user's locale (date, ls, cal).
export function formatLocal(m: Machine, sh: Env, ms: number, format: string): string { return formatIn(zoneName(m, sh), ms, format, dateWords(m, sh)); }
export function formatIn(zone: string, ms: number, format: string, words: Words = 'C'): string {
  const p = partsIn(zone, ms), ja = words === 'ja';
  const sub = (f: string) => formatIn(zone, ms, f, words);
  return format.replace(/%([-_0^#+]*)(\d*)(:{0,3}z|[A-Za-z%+])/g, (whole, flags: string, width: string, c: string) => {
    const num = (n: number, digits: number, pad = '0') => {
      const fill = flags.includes('-') ? '' : flags.includes('_') ? ' ' : flags.includes('0') ? '0' : pad;
      return fill ? String(n).padStart(Math.max(digits, Number(width)), fill) : String(n);
    };
    const text = (s: string) => { const v = flags.includes('^') ? s.toUpperCase() : flags.includes('#') ? (c === 'Z' || c === 'p' ? s.toLowerCase() : s.toUpperCase()) : s; return v.padStart(Number(width), flags.includes('0') ? '0' : ' '); };
    const hour12 = p.hour % 12 || 12;
    switch (c) {
      case 'a': return text(ja ? '日月火水木金土'[p.weekday] : DAYS[p.weekday].slice(0, 3)); case 'A': return text(ja ? `${'日月火水木金土'[p.weekday]}曜日` : DAYS[p.weekday]);
      case 'b': case 'h': return text(ja ? `${String(p.month).padStart(2)}月` : MONTHS[p.month - 1].slice(0, 3)); case 'B': return text(ja ? `${p.month}月` : MONTHS[p.month - 1]);
      case 'c': return text(sub(WORDS[words].c)); case 'C': return num(Math.floor(p.year / 100), 2);
      case 'd': return num(p.day, 2); case 'D': return text(sub('%m/%d/%y')); case 'x': return text(sub(WORDS[words].x)); case 'e': return num(p.day, 2, ' ');
      case 'F': return text(sub('%Y-%m-%d')); case 'g': return num(isoWeek(p).year % 100, 2); case 'G': return num(isoWeek(p).year, 4);
      case 'H': return num(p.hour, 2); case 'I': return num(hour12, 2); case 'j': return num(p.yearDay, 3); case 'k': return num(p.hour, 2, ' '); case 'l': return num(hour12, 2, ' ');
      case 'm': return num(p.month, 2); case 'M': return num(p.minute, 2); case 'n': return '\n'; case 't': return '\t';
      case 'N': { const n = String(nanoseconds(ms)).padStart(9, '0'); return flags.includes('-') ? n.replace(/0+$/, '') : n.slice(0, Number(width) || 9); }
      case 'p': return text(ja ? p.hour < 12 ? '午前' : '午後' : p.hour < 12 ? 'AM' : 'PM'); case 'P': return text(ja ? p.hour < 12 ? '午前' : '午後' : p.hour < 12 ? 'am' : 'pm');
      case 'q': return String(Math.ceil(p.month / 3)); case 'r': return text(sub(WORDS[words].r)); case 'R': return text(sub('%H:%M'));
      case 's': return String(Math.floor(ms / 1000)); case 'S': return num(p.second, 2); case 'T': return text(sub('%H:%M:%S')); case 'X': return text(sub(WORDS[words].X));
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
    // Right after a time, +2 is a time zone: "12:00 +2 hours" is an hour after 12:00 of the zone two hours east of UTC, as in GNU date.
    else if (time && zone === null && (f = take(/^([-+])\s*(\d{1,2})(?::?(\d{2}))?(?!\d)/))) zone = (f[1] === '-' ? -1 : 1) * (Number(f[2]) * 60 + Number(f[3] ?? 0));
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
