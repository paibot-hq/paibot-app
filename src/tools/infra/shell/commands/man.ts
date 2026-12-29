// man, whatis and apropos, over the pages in ../man-pages.ts.
import { MAN_PAGES, type ManPage } from '../man-pages.ts';
import { BUILTINS, programs, Usage, type Ctx } from '../shell.ts';
import { charWidth, textWidth } from './text-lib.ts';
import { Less } from './text-pager.ts';

export const MAN_WIDTH = 78;
// Text cut into lines of a width: words of Latin letters stay whole, Japanese breaks anywhere but before closing marks and after opening ones.
export function wrap(text: string, width: number): string[] {
  const parts = text.match(/ +|[!-~]+|[^ -~]/gu) ?? [];
  const units: string[] = [];
  for (const part of parts) {
    const last = units.at(-1);
    if (last !== undefined && last.trim() && (/^[、。，．）」』】・ー…？！]/u.test(part) || /[（「『【]$/u.test(last))) units[units.length - 1] = last + part; else units.push(part);
  }
  const lines = [''];
  for (let unit of units) {
    const line = lines[lines.length - 1];
    if (textWidth(line + unit) <= width) { if (line || unit.trim()) lines[lines.length - 1] = line + unit; continue; }
    if (!unit.trim()) { lines.push(''); continue; }
    if (line) lines.push('');
    while (textWidth(unit) > width) { let cut = '', n = 0; for (const c of unit) { n += charWidth(c); if (n > width) break; cut += c; } lines[lines.length - 1] = cut; unit = unit.slice(cut.length); lines.push(''); }
    lines[lines.length - 1] = unit;
  }
  return lines.map(line => line.trimEnd()).filter((line, i) => line || i === 0);
}
const MANUALS: Record<number, string> = { 1: '一般のコマンドの手引き', 5: 'ファイルの形式の手引き', 7: 'いろいろな決まりの手引き', 8: 'システム管理のコマンドの手引き' };
// A page as man lays it out. `bold` marks headings and options for the pager.
export function layout(page: ManPage, bold = false): string {
  const strong = (text: string) => bold ? `\x1b[1m${text}\x1b[22m` : text;
  const inner = (text: string, indent: number) => wrap(text, MAN_WIDTH - indent).map(line => ' '.repeat(indent) + line);
  const title = `${page.name.toUpperCase()}(${page.section})`, manual = MANUALS[page.section];
  const gap = MAN_WIDTH - 2 * textWidth(title) - textWidth(manual), left = Math.max(1, Math.floor(gap / 2));
  const out = [`${title}${' '.repeat(left)}${manual}${' '.repeat(Math.max(1, gap - left))}${title}`, ''];
  const section = (name: string, lines: string[]) => out.push(strong(name), ...lines, '');
  // A short option has its text beside it.
  const beside = (what: string, [first, ...rest]: string[]) => [`       ${strong(what)}${first.slice(7 + textWidth(what))}`, ...rest];
  const list = (rows: [string, string][]) => rows.flatMap(([what, text], i) => [...(i ? [''] : []), ...(textWidth(what) < 7 ? beside(what, inner(text, 14)) : [...inner(what, 7).map(line => `       ${strong(line.slice(7))}`), ...inner(text, 14)])]);
  section('名前', inner(`${[page.name, ...Object.keys(page.also ?? {})].join(', ')} - ${page.title}`, 7));
  section('書式', page.synopsis.flatMap(line => inner(line, 7)));
  section('説明', inner(page.description, 7));
  section(page.part ?? 'よく使うオプション', list(page.options));
  section('例', list(page.examples));
  section('関連項目', inner(page.see.join(', '), 7));
  const foot = '練習用の手引き';
  out.push(`${foot}${' '.repeat(MAN_WIDTH - textWidth(foot) - textWidth(title))}${title}`);
  return `${out.join('\n')}\n`;
}

// less, with the line man puts at the bottom.
class Pager extends Less {
  view(height: number, cols: number): { lines: string[]; cursor?: [number, number] } {
    const shown = super.view(height, cols), last = shown.lines[shown.lines.length - 1].replace(/\x1b\[\d+m/g, '');
    if (last !== ':' && last !== '(END)') return shown;
    const prompt = ` Manual page ${this.sources[0].name} line ${this.line() + 1}${last === ':' ? '' : `/${this.lines.length} (END)`} (press h for help or q to quit)`;
    return { lines: [...shown.lines.slice(0, -1), `\x1b[7m${prompt}\x1b[27m`], cursor: [shown.lines.length - 1, prompt.length] };
  }
}

const pagesOf = (ctx: Ctx) => MAN_PAGES.filter(page => !page.only || page.only === ctx.m.distro);
interface Entry { name: string; section: number; title: string }
const entries = (ctx: Ctx): Entry[] => pagesOf(ctx).flatMap(({ name, section, title, also }) => [{ name, section, title }, ...Object.entries(also ?? {}).map(([other, text]) => ({ name: other, section, title: text }))])
  .sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : a.section - b.section);
const line = ({ name, section, title }: Entry) => `${`${name} (${section})`.padEnd(20)} - ${title}\n`;
const wild = (text: string) => new RegExp(`^${text.replace(/[\\^$.+()[\]{}|]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`, 'i');

function search(ctx: Ctx, words: string[], how: 'name' | 'wild' | 'text' | 'exact', section?: number, all = false): number {
  const pool = entries(ctx).filter(entry => section === undefined || entry.section === section);
  const test = (word: string) => {
    if (how === 'name') return (entry: Entry) => entry.name.toLowerCase() === word.toLowerCase();
    if (how === 'wild') { const re = wild(word); return (entry: Entry) => re.test(entry.name); }
    if (how === 'exact') { const re = new RegExp(`(?<![A-Za-z0-9])${word.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&')}(?![A-Za-z0-9])`, 'i'); return (entry: Entry) => re.test(entry.name) || re.test(entry.title); }
    let re: RegExp;
    try { re = new RegExp(word, 'i'); } catch { re = new RegExp(word.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&'), 'i'); }
    return (entry: Entry) => re.test(entry.name) || re.test(entry.title);
  };
  const tests = words.map(test), none = words.filter((_, i) => !pool.some(tests[i]));
  const found = pool.filter(entry => all ? tests.every(fn => fn(entry)) : tests.some(fn => fn(entry)));
  // whatis goes word by word; apropos gives one list in order.
  if (how === 'name') for (const fn of tests) ctx.out(pool.filter(fn).map(line).join('')); else ctx.out(found.map(line).join(''));
  for (const word of none) ctx.err(`${word}: nothing appropriate.\n`);
  if (none.length && how === 'text' && ctx.outTty) ctx.err('（練習用の手引きの説明は日本語です。「コピー」のような日本語の語でも探せます）\n');
  return found.length ? 0 : 16;
}

const LETTERS = 'CdDcRLmMSseiIauPr7EptTHXZK';
const unsupported = (name: string, option: string) => new Usage(`${name}: ${option}: このオプションは練習用の環境では使えません\n`, 2);
const LONG: Record<string, string> = { apropos: 'k', whatis: 'f', all: 'a', where: 'w', path: 'w', location: 'w', sections: 's', section: 's', and: 'a', exact: 'e', wildcard: 'w', help: 'h', usage: 'h', version: 'V' };
function letters(ctx: Ctx, args: string[], known: string) {
  const on = new Set<string>(), words: string[] = [];
  let sections = '';
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') { words.push(...args.slice(i + 1)); break; }
    if (!arg.startsWith('-') || arg === '-') { words.push(arg); continue; }
    const [name, given] = arg.startsWith('--') ? arg.slice(2).split('=') : ['', undefined];
    if (name && !LONG[name]) throw unsupported(ctx.name, `--${name}`);
    const keys = name ? [LONG[name]] : [...arg.slice(1)];
    for (let k = 0; k < keys.length; k++) {
      const c = keys[k] === 'S' ? 's' : keys[k];
      if (c === 's') { sections = given ?? (name ? undefined : keys.slice(k + 1).join('') || undefined) ?? args[++i] ?? ''; break; }
      if (!known.includes(c)) { if (LETTERS.includes(c)) throw unsupported(ctx.name, `-${c}`); throw new Usage(`${ctx.name}: invalid option -- '${c}'\nTry '${ctx.name} --help' or '${ctx.name} --usage' for more information.\n`, 1); }
      on.add(c);
    }
  }
  return { on, words, section: sections ? Number.parseInt(sections, 10) : undefined };
}

async function man(ctx: Ctx, args: string[]): Promise<number> {
  const { on, words, section: first } = letters(ctx, args, 'kfawhV');
  if (on.has('V')) { ctx.out('man 2.12.0\n'); return 0; }
  if (on.has('h')) { ctx.out('Usage: man [OPTION...] [SECTION] PAGE...\n\n  -f, --whatis               equivalent to whatis\n  -k, --apropos              equivalent to apropos\n  -w, --where                print physical location of man page(s)\n  -s, --sections=LIST        use colon separated section list\n  -a, --all                  find all matching manual pages\n'); return 0; }
  if (on.has('k') || on.has('f')) { if (!words.length) { ctx.err(`${on.has('k') ? 'apropos' : 'whatis'} what?\n`); return 1; } return search(ctx, words, on.has('k') ? 'text' : 'name', first); }
  if (!words.length) { ctx.err("What manual page do you want?\nFor example, try 'man man'.\n"); return 1; }
  let section = first, status = 0, looked = false;
  for (const word of words) {
    if (/^\d[a-z]*$/.test(word) && word !== words.at(-1)) { section = Number.parseInt(word, 10); continue; }
    if (/^\d[a-z]*$/.test(word) && words.length === 1) { ctx.err(`No manual entry for ${word}\n(Alternatively, what manual page do you want from section ${word}?)\nFor example, try 'man man'.\n`); return 1; }
    looked = true;
    // ls.1 and ls(1) name a section too.
    const given = /^(.+?)(?:\.(\d)|\((\d)\))$/.exec(word), key = word.toLowerCase();
    const pages = (name: string, from?: number) => pagesOf(ctx).filter(page => (page.name.toLowerCase() === name || name in (page.also ?? {})) && (from === undefined || page.section === from)).sort((a, b) => a.section - b.section);
    let found = pages(key, section);
    if (!found.length && given) found = pages(given[1].toLowerCase(), Number(given[2] ?? given[3]));
    if (!found.length) {
      ctx.err(`No manual entry for ${word}${section === undefined ? '' : ` in section ${section}`}\n`);
      if (section === undefined && ctx.outTty) {
        if (BUILTINS.has(word)) ctx.err(`（${word} は bash の組み込みコマンドです。help ${word} で説明を見られます）\n`);
        else if (typeof ctx.sh.find(word) !== 'string') ctx.err(`（${word} の手引きは、練習用の環境にはまだありません）\n`);
      }
      status = 16;
      continue;
    }
    for (const page of on.has('a') ? found : found.slice(0, 1)) {
      if (on.has('w')) { ctx.out(`/usr/share/man/man${page.section}/${page.name}.${page.section}.gz\n`); continue; }
      if (!ctx.outTty) { ctx.out(layout(page)); continue; }
      const pager = new Pager([{ name: `${page.name}(${page.section})`, text: layout(page, true) }], { raw: true });
      pager.fresh = false;
      await ctx.sh.host.screen(pager);
    }
  }
  return looked ? status : 1;
}

programs({
  man,
  whatis(ctx, args) { const { on, words, section } = letters(ctx, args, 'wV'); if (!words.length) { ctx.err('whatis what?\n'); return 1; } return search(ctx, words, on.has('w') ? 'wild' : 'name', section); },
  apropos(ctx, args) { const { on, words, section } = letters(ctx, args, 'aew'); if (!words.length) { ctx.err('apropos what?\n'); return 1; } return search(ctx, words, on.has('w') ? 'wild' : on.has('e') ? 'exact' : 'text', section, on.has('a')); },
});
