// less and more. `pageText` is for other commands that show their output through less (man, journalctl, systemctl).
import type { Ctx, Screen } from '../shell.ts';
import { FsError } from '../vfs.ts';
import { posixRegex } from '../regex.ts';
import { byteLength, charWidth, isRaw, isStdin, options, readFile, textPrograms, textWidth, toBytes, unsupported } from './text-lib.ts';

// A line as less shows it: control characters as ^X, struck-over letters bold or underlined, tabs as spaces.
function dress(line: string, raw: boolean): string {
  let text = line.replace(/_\x08(.)/gu, '\x1b[4m$1\x1b[24m').replace(/(.)\x08\1/gu, '\x1b[1m$1\x1b[22m').replace(/\x1b\[(?:24m\x1b\[4|22m\x1b\[1)m/g, '');
  const struck = text !== line;
  if (!raw && !struck) text = text.replace(/\x1b/g, '\x1b[7mESC\x1b[27m');
  let out = '', at = 0;
  for (const part of text.match(/\x1b\[[0-9;]*[A-Za-z]|[\s\S]/gu) ?? []) {
    if (part.length > 2 && part[0] === '\x1b') { out += part; continue; }
    if (part === '\t') { const n = 8 - at % 8; out += ' '.repeat(n); at += n; continue; }
    if (part < ' ' || part === '\x7f') { if (part === '\r') continue; out += `\x1b[7m^${part === '\x7f' ? '?' : String.fromCharCode(part.charCodeAt(0) + 64)}\x1b[27m`; at += 2; continue; }
    out += part; at += charWidth(part);
  }
  return out;
}
// Cuts a dressed line into rows of a width, colours carried over.
function rows(line: string, width: number): string[] {
  const out: string[] = [];
  let now = '', at = 0;
  for (const part of line.match(/\x1b\[[0-9;]*[A-Za-z]|[\s\S]/gu) ?? []) {
    if (part[0] === '\x1b' && part.length > 1) { now += part; continue; }
    const w = charWidth(part);
    if (at + w > width) { out.push(now); now = ''; at = 0; }
    now += part; at += w;
  }
  return [...out, now];
}
const bare = (text: string) => text.replace(/\x1b\[[0-9;]*[A-Za-z]/g, '');

interface Source { name: string; text: string; again?: () => string }
interface Look { numbers?: boolean; chop?: boolean; ignoreCase?: boolean; raw?: boolean; from?: string; quitAtEnd?: boolean; prompt?: '' | 'long' | 'percent' }
const HELP = ['less の使い方（よく使うものだけ。q でもどる）', '', '  スペース  f        1画面ぶん進む', '  b                  1画面ぶんもどる', '  Enter  j  ↓        1行進む', '  k  ↑               1行もどる', '  d  u               半画面ぶん進む、もどる', '  g  G               先頭へ、末尾へ（50g なら50行目へ）', '  /文字              下へ探す', '  ?文字              上へ探す', '  n  N               次を探す、逆向きに探す', '  &文字              合う行だけを出す（&Enter で全部にもどる）', '  -N  -S             行番号を出す・消す、長い行を折り返さない・折り返す', '  F                  書き足されるのを待つ（Ctrl+C でやめる）', '  =                  今いる場所', '  :n  :p             次のファイル、前のファイル', '  q                  終わる'];

export class Less implements Screen {
  done = false;
  sources: Source[]; file = 0; look: Look;
  // The lines shown (all, or those & keeps), with their numbers; and the rows they take at the present width.
  lines: { text: string; n: number }[] = []; made: { line: number; text: string }[] = []; madeFor = '';
  // The row at the top. `full`: the rest of the screen is marked with ~, as after a jump; `low`: a short text stands at the bottom.
  top = 0; shift = 0; full = false; low = false;
  // What is being typed after / ? & : - or a number; a message in place of the prompt; what is looked for.
  typing: { kind: string; text: string } | null = null; count = ''; message = ''; pattern: RegExp | null = null; backward = false; filter: RegExp | null = null;
  fresh = true; following = false; helping: { lines: string[]; top: number } | null = null; size = 23; width = 80; marks = new Map<string, number>(); hide = false;
  constructor(sources: Source[], look: Look = {}) { this.sources = sources; this.look = look; this.open(0); }
  open(k: number) {
    this.full = this.file !== k || this.full;
    this.file = k; this.top = 0; this.shift = 0; this.fresh = true; this.helping = null;
    this.read();
    const { from } = this.look;
    if (!from) return;
    if (from === 'G' || from === 'F') { this.top = Infinity; this.following = from === 'F'; } else if (/^\d+g?$/.test(from)) this.start = Number.parseInt(from, 10) - 1;
    else if (from.startsWith('/')) this.find(from.slice(1), false, 0);
  }
  // A line to begin at, until the width is known.
  start = 0;
  read() {
    const { text } = this.sources[this.file], lines = text.split('\n');
    if (lines[lines.length - 1] === '') lines.pop();
    this.lines = lines.map((line, n) => ({ text: line, n })).filter(({ text: line }) => !this.filter || this.filter.test(bare(dress(line, true))));
    this.madeFor = '';
  }
  regex(text: string): RegExp | null { try { return posixRegex(text, { extended: true, global: true, ignoreCase: Boolean(this.look.ignoreCase) && !/[A-Z]/.test(text) }); } catch { this.message = `Invalid pattern  (press RETURN)`; return null; } }
  find(text: string, backward: boolean, from: number) {
    if (text) { const re = this.regex(text); if (!re) return; this.pattern = re; this.backward = backward; this.hide = false; }
    if (!this.pattern) { this.message = 'No previous regular expression  (press RETURN)'; return; }
    for (let i = from; i >= 0 && i < this.lines.length; i += backward ? -1 : 1) if (this.pattern.test(bare(dress(this.lines[i].text, true)))) { this.start = i; this.toLine(i); this.full = true; return; }
    this.message = 'Pattern not found  (press RETURN)';
  }
  rows() {
    const key = [this.width, this.look.numbers, this.look.chop, this.look.raw, this.shift, this.pattern, this.hide].join('|');
    if (this.madeFor !== key) { this.madeFor = key; this.made = this.lines.flatMap(({ text, n }, line) => this.shown(text, n).map(row => ({ line, text: row }))); }
    return this.made;
  }
  // Keeps the same line at the top while the rows are made anew.
  keep(change: () => void) { const n = this.lines[this.line()]?.n ?? 0; change(); this.toLine(Math.max(0, this.lines.findIndex(line => line.n >= n))); }
  line() { return this.rows()[Math.min(this.top, this.rows().length - 1)]?.line ?? 0; }
  toLine(line: number) { this.top = Math.max(0, this.rows().findIndex(row => row.line === line)); this.low = false; }
  shown(line: string, n: number): string[] {
    let text = dress(line, Boolean(this.look.raw));
    if (this.pattern && !this.hide && !/\x1b/.test(text)) { this.pattern.lastIndex = 0; text = text.replace(this.pattern, m => m ? `\x1b[7m${m}\x1b[27m` : m); }
    const number = this.look.numbers ? `${String(n + 1).padStart(7)} ` : '';
    if (!this.look.chop) return rows(number + text, this.width);
    // One row to a line: a > marks what does not fit, a < what has gone out on the left.
    const cells = rows(text, 1).slice(this.shift ? this.shift + 1 : 0), room = this.width - number.length - (this.shift ? 1 : 0), cut = rows(cells.join(''), room);
    return [number + (this.shift && cells.length ? '\x1b[7m<\x1b[27m' : '') + (cut.length > 1 ? `${rows(cells.join(''), room - 1)[0]}\x1b[7m>\x1b[27m` : cut[0])];
  }
  // The first row of the last screen.
  last(): number { return Math.max(0, this.rows().length - this.size); }
  move(by: number) {
    if (this.helping) { this.helping.top = Math.max(0, Math.min(Math.max(0, this.helping.lines.length - this.size), this.helping.top + by)); return; }
    this.top = Math.max(0, by > 0 ? Math.min(Math.max(this.last(), this.top), this.top + by) : this.top + by);
  }
  atEnd() { return this.top >= this.last(); }
  key(key: string) {
    const typing = this.typing;
    if (typing) {
      if (key === 'Esc' || key === 'C-c' || (key === 'Backspace' && !typing.text)) { this.typing = null; return; }
      if (key === 'Backspace') { typing.text = [...typing.text].slice(0, -1).join(''); return; }
      if (typing.kind === '-' || typing.kind === ':' || typing.kind === 'm' || typing.kind === "'") { this.typing = null; this.short(typing.kind, key); return; }
      if (key === 'Enter') {
        this.typing = null;
        if (typing.kind === '&') this.keep(() => { this.filter = typing.text ? this.regex(typing.text) : null; this.full = true; this.read(); });
        // A new pattern is looked for from the top of the screen down, or from its bottom up; an empty one again, from the last place.
        else if (typing.kind === '?') this.find(typing.text, true, typing.text ? (this.rows()[Math.min(this.rows().length, this.top + this.size) - 1]?.line ?? 0) : this.line() - 1); else this.find(typing.text, false, this.line() + (typing.text ? 0 : 1));
        this.fresh = false;
        return;
      }
      if ([...key].length === 1) typing.text += key; else if (key === 'Space') typing.text += ' ';
      return;
    }
    if (this.message) { this.message = ''; if (key === 'Enter' || key === ' ') return; }
    if (this.following) { if (key === 'C-c') { this.following = false; this.fresh = false; } return; }
    if (/^\d$/.test(key)) { this.count += key; return; }
    const n = this.count ? Number(this.count) : null, page = this.size, half = Math.floor((page + 1) / 2);
    this.count = '';
    this.fresh = false;
    switch (key) {
      case 'q': case 'Q': if (this.helping) this.helping = null; else this.done = true; return;
      case 'Z': if (this.zed) this.done = true; this.zed = true; return;
      case ' ': case 'Space': case 'f': case 'C-f': case 'C-v': case 'PageDown': case 'z': if (this.look.quitAtEnd && this.atEnd()) { this.done = true; return; } this.move(n ?? page); return;
      case 'Enter': case 'j': case 'e': case 'C-e': case 'C-n': case 'Down': this.move(n ?? 1); return;
      case 'b': case 'C-b': case 'PageUp': case 'w': this.move(-(n ?? page)); return;
      case 'k': case 'y': case 'C-y': case 'C-p': case 'C-k': case 'Up': this.move(-(n ?? 1)); return;
      case 'd': case 'C-d': this.move(n ?? half); return;
      case 'u': case 'C-u': this.move(-(n ?? half)); return;
      case 'g': case '<': case 'Home': this.toLine(Math.max(0, Math.min((n ?? 1) - 1, this.lines.length - 1))); return;
      case 'G': case '>': case 'End': if (n === null) { this.top = this.last(); this.low = true; } else this.toLine(Math.max(0, Math.min(n - 1, this.lines.length - 1))); return;
      case 'p': case '%': { const { text } = this.sources[this.file], at = Math.floor(byteLength(text) * (n ?? 0) / 100); let sum = 0; this.toLine(Math.max(0, Math.min(this.lines.length - 1, text.split('\n').findIndex(line => { sum += byteLength(line) + 1; return sum > at; })))); return; }
      case 'Right': this.keep(() => { this.look.chop = true; this.shift += Math.floor(this.width / 2); }); return;
      case 'Left': this.shift = Math.max(0, this.shift - Math.floor(this.width / 2)); return;
      case '/': case '?': case '&': case '-': case ':': case 'm': case "'": this.typing = { kind: key, text: '' }; return;
      case 'n': case 'N': { const back = this.backward !== (key === 'N'); this.hide = false; this.find('', back, this.line() + (back ? -1 : 1)); return; }
      case 'h': case 'H': this.helping = { lines: HELP, top: 0 }; return;
      case 'F': this.following = true; this.top = Infinity; return;
      case 'r': case 'R': case 'C-l': this.refresh(); return;
      case '=': case 'C-g': this.message = `${this.place()}  (press RETURN)`; return;
      case 'v': this.message = '練習用の環境では、v（vi で開く）は使えません  (press RETURN)'; return;
      case '!': this.message = '練習用の環境では、! は使えません  (press RETURN)';
    }
  }
  zed = false;
  short(kind: string, key: string) {
    if (kind === '-') this.keep(() => {
      if (key === 'N' || key === 'n') { this.look.numbers = key === 'N' ? !this.look.numbers : false; this.message = this.look.numbers ? 'Constantly display line numbers  (press RETURN)' : 'Don\'t use line numbers  (press RETURN)'; } else if (key === 'S') { this.look.chop = !this.look.chop; this.shift = 0; this.message = this.look.chop ? 'Chop long lines  (press RETURN)' : 'Fold long lines  (press RETURN)'; } else if (key === 'i' || key === 'I') { this.look.ignoreCase = !this.look.ignoreCase; this.message = this.look.ignoreCase ? 'Ignore case in searches  (press RETURN)' : 'Case is significant in searches  (press RETURN)'; } else if (key === 'R' || key === 'r') this.look.raw = !this.look.raw;
      else this.message = `There is no -${key} option  (press RETURN)`;
    });
    if (kind === '-') return;
    if (kind === 'm') { this.marks.set(key, this.top); return; }
    if (kind === "'") { const at = this.marks.get(key); if (at === undefined) this.message = 'Mark not set  (press RETURN)'; else this.top = at; return; }
    const step = key === 'n' ? 1 : key === 'p' ? -1 : 0;
    if (key === 'q') this.done = true; else if (key === 'x') this.open(0); else if (!step) return; else if (this.sources[this.file + step]) this.open(this.file + step); else this.message = step > 0 ? 'No next file  (press RETURN)' : 'No previous file  (press RETURN)';
  }
  refresh() { const source = this.sources[this.file]; if (source.again) { source.text = source.again(); this.read(); } }
  place(): string {
    const total = this.lines.length, bottom = this.bottom, source = this.sources[this.file], size = byteLength(source.text), at = byteLength(source.text.split('\n').slice(0, bottom).join('\n')) + (bottom ? 1 : 0);
    return `${source.name ? `${source.name} ` : ''}${this.sources.length > 1 ? `(file ${this.file + 1} of ${this.sources.length}) ` : ''}lines ${Math.min(total, this.line() + 1)}-${bottom}/${total} byte ${Math.min(size, at)}/${size} ${bottom >= total ? '(END)' : `${Math.round(at * 100 / Math.max(1, size))}%`}`;
  }
  bottom = 0;
  view(height: number, cols: number): { lines: string[]; cursor?: [number, number] } {
    if (cols !== this.width || this.size !== Math.max(1, height - 1)) { const line = this.madeFor && Number.isFinite(this.top) ? this.line() : this.start; this.size = Math.max(1, height - 1); this.width = cols; if (Number.isFinite(this.top)) this.toLine(line); }
    if (this.start) { this.toLine(Math.min(this.start, Math.max(0, this.lines.length - 1))); this.start = 0; }
    if (this.helping) { const page = this.helping.lines.slice(this.helping.top, this.helping.top + this.size); return this.finish([...page, ...Array.from({ length: this.size - page.length }, () => '')], '\x1b[7mHELP -- q でもどる\x1b[27m'); }
    if (this.following) { this.refresh(); this.top = Infinity; }
    if (this.top === Infinity) this.top = this.last();
    const all = this.rows(), page = all.slice(this.top, this.top + this.size), out = page.map(row => row.text), ended = this.top + page.length >= all.length;
    this.bottom = (page[page.length - 1]?.line ?? -1) + 1;
    if (this.low) while (out.length < this.size) out.unshift('~'); else if (this.full) while (out.length < this.size) out.push('~');
    const { typing } = this, { name } = this.sources[this.file], many = this.sources.length > 1;
    if (typing) return this.finish(out, typing.kind === '&' ? `&/${typing.text}` : typing.kind === 'm' ? 'set mark: ' : typing.kind === "'" ? 'goto mark: ' : typing.kind === ':' ? ' :' : typing.kind + typing.text);
    if (this.count) return this.finish(out, `:${this.count}`);
    if (this.message) return this.finish(out, `\x1b[7m${this.message}\x1b[27m`);
    if (this.following) return this.finish(out, '\x1b[7mWaiting for data... (interrupt to abort)\x1b[27m');
    const file = many ? ` (file ${this.file + 1} of ${this.sources.length})` : '', next = this.sources[this.file + 1], end = ended ? `(END)${next ? ` - Next: ${next.name}` : ''}` : '';
    const place = this.place(), percent = /\d+%$/.exec(place)?.[0] ?? '';
    let prompt = this.fresh && name ? `${name}${file}${end && ` ${end}`}` : end;
    if (this.look.prompt) prompt = this.look.prompt === 'long' ? place.replace(/ byte \d+\/\d+/, '') : prompt || percent;
    return this.finish(out, (this.filter ? '& ' : '') + (prompt ? `\x1b[7m${prompt}\x1b[27m` : this.filter ? '' : ':'));
  }
  finish(lines: string[], prompt: string) { return { lines: [...lines, prompt], cursor: [lines.length, textWidth(bare(prompt))] as [number, number] }; }
}

const decoded = (text: string) => isRaw(text) ? new TextDecoder().decode(toBytes(text)) : text;
// Shows text through less, as man does (`prompt: 'long'` says which lines are on the screen); just prints it when standard output is not the terminal.
export async function pageText(ctx: Ctx, text: string, { name = '', numbers = false, quitIfOne = false, prompt = '' as Look['prompt'], chop = false } = {}): Promise<void> {
  if (!ctx.outTty) { ctx.out(text); return; }
  if (quitIfOne && text.split('\n').length <= 24 && text.split('\n').every(line => textWidth(bare(line)) <= ctx.sh.host.columns)) { ctx.out(text); return; }
  await ctx.sh.host.screen(new Less([{ name, text }], { raw: true, numbers, prompt, chop }));
}

async function less(ctx: Ctx, args: string[]) {
  const look: Look = {}, names: string[] = [];
  let quitIfOne = false, status = 0;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') { names.push(...args.slice(i + 1)); break; }
    if (arg === '--version' || arg === '-V') { ctx.out('less 590 (GNU regular expressions)\n'); return 0; }
    if (arg === '--help' || arg === '-?') { ctx.out(`${HELP.join('\n')}\n`); return 0; }
    if (arg.startsWith('+')) { look.from = arg.slice(1) || 'G'; continue; }
    if (arg === '-' || !arg.startsWith('-')) { names.push(arg); continue; }
    const long = ({ '--LINE-NUMBERS': 'N', '--chop-long-lines': 'S', '--ignore-case': 'i', '--IGNORE-CASE': 'I', '--RAW-CONTROL-CHARS': 'R', '--quit-if-one-screen': 'F', '--no-init': 'X', '--quit-at-eof': 'e', '--squeeze-blank-lines': 's', '--long-prompt': 'M' } as Record<string, string>)[arg];
    if (arg.startsWith('--') && !long) throw unsupported(ctx, arg);
    const letters = long ?? arg.slice(1);
    for (let j = 0; j < letters.length; j++) {
      const c = letters[j];
      if (/\d/.test(c)) { look.from = /^\d+/.exec(letters.slice(j))![0]; j += look.from.length - 1; continue; }
      if (c === 'p') { look.from = `/${letters.slice(j + 1) || args[++i] || ''}`; break; }
      if ('xzyjPbkoOtTD#"'.includes(c)) { if (j === letters.length - 1) i++; break; }
      if (c === 'N') look.numbers = true; else if (c === 'S') look.chop = true; else if (c === 'i' || c === 'I') look.ignoreCase = true; else if (c === 'R' || c === 'r') look.raw = true; else if (c === 'F') quitIfOne = true; else if (c === 'e' || c === 'E') look.quitAtEnd = true; else if (c === 'M') look.prompt = 'long'; else if (c === 'm') look.prompt = 'percent';
      else if (!'XMmnsqQgGwWaAcCdfJKLuU~'.includes(c)) { ctx.err(`There is no -${c} option ("less --help" for help)\n`); if (ctx.outTty) return 1; }
    }
  }
  if (!names.length && ctx.in.tty) { ctx.err('Missing filename ("less --help" for help)\n'); return 1; }
  const sources: Source[] = [];
  for (const name of names.length ? names : ['-']) {
    if (isStdin(name)) { sources.push({ name: '', text: decoded(await ctx.in.all()) }); continue; }
    try {
      if (ctx.m.fs.resolve(name, ctx.sh.cred, ctx.sh.cwd).node.type === 'd') { ctx.err(`${name} is a directory\n`); if (ctx.outTty) status = 1; continue; }
      const again = () => { try { return decoded(readFile(ctx, name)); } catch { return ''; } }, text = decoded(readFile(ctx, name));
      if (ctx.outTty && text.includes('\u0000')) { const answer = await ctx.sh.host.ask(`"${name}" may be a binary file.  See it anyway? `); if (!/^y/i.test(answer ?? '')) continue; }
      sources.push({ name, text, again });
    } catch (error) { if (!(error instanceof FsError)) throw error; ctx.err(`${name}: ${error.message}\n`); status = 1; }
  }
  if (!sources.length) return status;
  if (!ctx.outTty) { ctx.out(sources.map(source => source.text).join('')); return status; }
  if (quitIfOne && sources.length === 1) { const app = new Less(sources, look); app.view(24, ctx.sh.host.columns); if (app.last() === 0) { ctx.out(sources[0].text); return status; } }
  await ctx.sh.host.screen(new Less(sources, look));
  return 0;
}

// more: writes on down the terminal, and stops at each screen; it ends by itself at the end of the last file.
class More implements Screen {
  done = false; files: { name: string; text: string }[]; file = -1; size = 23; width: number;
  // All that has gone down the screen; the rows of the file to come, with the bytes up to each; where in them.
  seen: string[] = []; rows: { text: string; line: number; bytes: number }[] = []; at = 0; total = 0; waiting = false;
  typing: string | null = null; note = ''; count = ''; last = '';
  constructor(files: { name: string; text: string }[], width: number, size: number, from: number) { this.files = files; this.width = width; this.size = size; this.next(); if (from) this.at = Math.max(0, this.rows.findIndex(row => row.line === from)); this.page(size); }
  next() {
    const { name, text } = this.files[++this.file];
    this.total = byteLength(text); this.at = 0; this.waiting = false;
    let bytes = 0;
    this.rows = text === '' ? [] : text.replace(/\n$/, '').split('\n').flatMap((line, k) => {
      const parts = rows(dress(line, true), this.width);
      return parts.map((part, i) => { bytes += byteLength(bare(part)) + (i === parts.length - 1 ? 1 : 0); return { text: part, line: k, bytes }; });
    });
    if (this.files.length > 1) this.rows.unshift(...['::::::::::::::', name, '::::::::::::::'].map(text_ => ({ text: text_, line: -1, bytes: 0 })));
  }
  page(n: number) {
    if (this.waiting) this.next();
    const end = Math.min(this.rows.length, this.at + n);
    this.seen.push(...this.rows.slice(this.at, end).map(row => row.text));
    this.at = end;
    if (end < this.rows.length) return;
    if (this.file < this.files.length - 1) this.waiting = true; else this.done = true;
  }
  key(key: string) {
    if (this.typing !== null) {
      if (key === 'Enter') {
        const text = this.typing || this.last; this.typing = null; this.last = text;
        let re: RegExp; try { re = posixRegex(text); } catch { this.note = 'Invalid pattern'; return; }
        const hit = this.rows.findIndex((row, i) => i >= this.at && re.test(bare(row.text)));
        if (hit < 0) { this.note = 'Pattern not found'; return; }
        this.seen.push('...skipping'); this.at = Math.max(this.at, hit - 2); this.page(this.size - 1);
      } else if (key === 'Backspace') this.typing = this.typing.slice(0, -1); else if (key === 'Esc' || key === 'C-c') this.typing = null; else if ([...key].length === 1) this.typing += key;
      return;
    }
    this.note = '';
    if (/^\d$/.test(key)) { this.count += key; return; }
    const n = Number(this.count) || null;
    this.count = '';
    switch (key) {
      case 'q': case 'Q': case 'C-c': this.done = true; return;
      case ' ': case 'Space': case 'z': case 'PageDown': this.page(n ?? this.size); return;
      case 'Enter': case 'j': case 'Down': this.page(n ?? 1); return;
      case 'd': case 'C-d': this.page(n ?? 11); return;
      case 's': this.at = Math.min(this.rows.length, this.at + (n ?? 1)); this.page(this.size); return;
      case 'f': case 'C-f': this.at = Math.min(this.rows.length, this.at + this.size * (n ?? 1)); this.page(this.size); return;
      case 'b': case 'C-b': this.waiting = false; this.at = Math.max(0, this.at - this.size * ((n ?? 1) + 1)); this.page(this.size); return;
      case '/': this.typing = ''; return;
      case 'n': this.typing = ''; this.key('Enter'); return;
      case '=': this.note = String((this.rows[this.at - 1]?.line ?? 0) + 1); return;
      case 'h': case '?': this.note = 'スペース 次の画面  Enter 次の行  b 前の画面  /文字 探す  q 終わる';
    }
  }
  view(height: number) {
    const out = this.seen.slice(1 - height), { name } = this.files[this.file];
    const more_ = this.waiting ? `(Next file: ${this.files[this.file + 1].name})` : name ? `(${Math.floor((this.rows[this.at - 1]?.bytes ?? 0) * 100 / Math.max(1, this.total))}%)` : '';
    const prompt = this.typing !== null ? `/${this.typing}` : `\x1b[7m${this.note || `--More--${more_}`}\x1b[27m`;
    return { lines: [...out, prompt], cursor: [out.length, textWidth(bare(prompt))] as [number, number] };
  }
}
async function more(ctx: Ctx, args: string[]) {
  let from = 0, search = '';
  const kept = args.filter(arg => { const m = /^\+(\d+)$/.exec(arg); if (m) from = Number(m[1]) - 1; else if (arg.startsWith('+/')) search = arg.slice(2); return !arg.startsWith('+'); });
  const o = options(ctx, kept, ['d|silent', 'f|logical', 'l|no-pause', 'p|print-over', 'c|clean-print', 's|squeeze', 'u|plain', 'n|lines=', 'e|exit-on-eof'], { usage: '[options] <file>...', does: '1画面ずつ止めながら出します。', version: 'util-linux 2.39.3|2.37.4', digits: true });
  if (!o.rest.length && ctx.in.tty) { ctx.err("more: bad usage\nTry 'more --help' for more information.\n"); return 1; }
  const names = o.rest.length ? o.rest : ['-'], files: { name: string; text: string }[] = [];
  let status = 0;
  for (const name of names) {
    try {
      if (!isStdin(name) && ctx.m.fs.resolve(name, ctx.sh.cred, ctx.sh.cwd).node.type === 'd') { ctx.out(`\n*** ${name}: directory ***\n\n`); continue; }
      const text = isStdin(name) ? await ctx.in.all() : readFile(ctx, name);
      if (ctx.outTty && text.includes('\u0000')) { ctx.out(`\n******** ${name}: Not a text file ********\n\n`); continue; }
      files.push({ name: isStdin(name) ? '' : name, text: o.has('s') ? text.replace(/\n{3,}/g, '\n\n') : text });
    } catch (error) { if (!(error instanceof FsError)) throw error; ctx.err(`more: cannot open ${name}: ${error.message}\n`); status = 1; }
  }
  if (!files.length) return status;
  if (search) { const re = posixRegex(search), hit = files[0].text.split('\n').findIndex(line => re.test(line)); if (hit < 0) ctx.out('\nPattern not found\n'); else from = Math.max(0, hit - 2); }
  const titled = (name: string) => names.length > 1 ? `::::::::::::::\n${name}\n::::::::::::::\n` : '';
  if (!ctx.outTty) { ctx.out(files.map(({ name, text }, k) => titled(name) + (k ? text : text.split('\n').slice(from).join('\n'))).join('')); return status; }
  const app = new More(files.map(({ name, text }) => ({ name, text: decoded(text) })), ctx.sh.host.columns, Number(o.get('n') ?? o.get('digits') ?? 23), from);
  if (!app.done) await ctx.sh.host.screen(app);
  // What was read stays on the terminal, as more leaves it.
  ctx.out(app.seen.map(line => `${line}\n`).join(''));
  return status;
}
textPrograms({ less, more });
