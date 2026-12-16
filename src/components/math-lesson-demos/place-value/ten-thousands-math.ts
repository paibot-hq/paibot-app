// place-value/ten-thousands's shift-table demos: a whole number as its decimal digits (a string, so that 10^15 is exact),
// multiplied by 10 or 100 or divided by 10 by moving its digits, and read aloud.

export type Lang = 'ja' | 'en' | 'zh';

// The number times 10^k (k = 1, 2) or divided by 10 (k = −1), or null when it would not fit `cols` places or would not
// be a whole number.
export function shift(digits: string, k: number, cols: number): string | null {
  if (k > 0) return digits === '0' ? '0' : digits.length + k > cols ? null : digits + '0'.repeat(k);
  if (!digits.endsWith('0')) return null;
  return digits.length === 1 ? '0' : digits.slice(0, -1);
}

const KANJI = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
const SMALL = ['', '十', '百', '千'];

// One group of 4 digits in kanji. ja never says 1 before 十, 百, 千 (千, not 一千); zh says it (一百, 一千), except 十 at
// the very start of the number (十五, 十万), and says 零 for zeros between digits.
function group4(n: number, zh: boolean, first: boolean): string {
  let out = '', zero = false;
  for (let p = 3; p >= 0; p--) {
    const d = Math.floor(n / 10 ** p) % 10;
    if (d === 0) { if (out) zero = true; continue; }
    if (zh && zero) out += '零';
    zero = false;
    const one = d === 1 && p > 0 && (!zh || (p === 1 && first && !out));
    out += (one ? '' : KANJI[d]) + SMALL[p];
  }
  return out;
}

// The number in kanji: 三千五百, 三万五千, 四億七千万 (ja); zh adds 零 for zeros inside, and says 亿 and 万亿.
export function kanji(digits: string, lang: 'ja' | 'zh'): string {
  if (/^0+$/.test(digits)) return '零';
  const zh = lang === 'zh';
  const units = zh ? ['', '万', '亿', '万亿'] : ['', '万', '億', '兆'];
  const groups: number[] = [];
  for (let end = digits.length; end > 0; end -= 4) groups.unshift(Number(digits.slice(Math.max(0, end - 4), end)));
  let out = '', gap = false;
  groups.forEach((g, i) => {
    const unit = units[groups.length - 1 - i];
    if (g === 0) { if (out) gap = true; return; }
    if (zh && out && (gap || g < 1000)) out += '零';
    gap = false;
    out += group4(g, zh, !out) + unit;
  });
  return out;
}

const EN_ONES = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen',
  'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const EN_TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
function en3(n: number) {
  const h = Math.floor(n / 100), r = n % 100;
  const rest = r < 20 ? EN_ONES[r] : EN_TENS[Math.floor(r / 10)] + (r % 10 ? `-${EN_ONES[r % 10]}` : '');
  return [h ? `${EN_ONES[h]} hundred` : '', rest].filter(Boolean).join(' ');
}
const EN_UNITS = ['', 'thousand', 'million', 'billion', 'trillion', 'quadrillion'];
function groups3(digits: string) {
  const out: number[] = [];
  for (let end = digits.length; end > 0; end -= 3) out.unshift(Number(digits.slice(Math.max(0, end - 3), end)));
  return out;
}

// The number in English words: "three thousand five hundred".
export function words(digits: string): string {
  if (/^0+$/.test(digits)) return 'zero';
  const g = groups3(digits);
  return g.map((n, i) => n ? `${en3(n)}${EN_UNITS[g.length - 1 - i] ? ' ' + EN_UNITS[g.length - 1 - i] : ''}` : '').filter(Boolean).join(' ');
}

// The number with its units, as the lesson writes big numbers: 2000億, 4億7000万 (ja), 2000亿 (zh), 200 billion (en).
export function withUnits(digits: string, lang: Lang): string {
  if (/^0+$/.test(digits)) return '0';
  if (lang === 'en') {
    const g = groups3(digits);
    return g.map((n, i) => n ? `${n}${EN_UNITS[g.length - 1 - i] ? ' ' + EN_UNITS[g.length - 1 - i] : ''}` : '').filter(Boolean).join(' ');
  }
  const units = lang === 'zh' ? ['', '万', '亿', '万亿'] : ['', '万', '億', '兆'];
  const g: number[] = [];
  for (let end = digits.length; end > 0; end -= 4) g.unshift(Number(digits.slice(Math.max(0, end - 4), end)));
  return g.map((n, i) => n ? `${n}${units[g.length - 1 - i]}` : '').join('');
}

// The numerals as the lesson writes them: 3,500 in en, 3500 in ja and zh.
export const numerals = (digits: string, lang: Lang) => lang === 'en' ? digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : digits;

// The unit group (0 = ones, 1 = 万 or thousands, …) of the leading digit, groups of `size` places.
export const leadGroup = (digits: string, size: number) => Math.floor((digits.replace(/^0+/, '').length - 1) / size);
