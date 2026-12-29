// vi (vim) and nano, on the whole screen. `Vim` is the editor by itself, without the shell: keys go in, lines and a cursor come out,
// and files are reached through `Files`, so that it can be tested alone. It follows vim 9.1 as Ubuntu sets it up (defaults.vim).
import { toRegex } from '../regex.ts';
import { programs, type Ctx, type Screen } from '../shell.ts';
import { bin, byteLength, FsError, isRaw, unbin } from '../vfs.ts';

export type Loaded = { kind: 'file'; text: string; readonly: boolean } | { kind: 'new' | 'dir' | 'denied'; lost?: boolean };
// `lost`: the directory it would go in is not there. What an editor reads and writes. `save` returns an error's text, or '' when it went well.
export interface Files { load(name: string): Loaded; save(name: string, text: string, options: { append: boolean; force: boolean }): string; now(): number;
  // Where a file was left (~/.viminfo), counted from 0.
  recall?(name: string): At | null; remember?(name: string, at: At): void }

interface At { row: number; col: number }
// Where a motion ends. `line`: whole lines; `on`: the last character is part of it.
interface Goal extends At { line?: boolean; on?: boolean; want?: number; from?: At; jump?: boolean }
interface Register { text: string[]; line: boolean }
interface Change { before: string[]; after: string[]; at: At; seq: number; time: number }
interface Insert { keys: string[]; count: number; open: boolean; replace: boolean; old: string; from: At }
// A change as `.` does it again; one made in visual mode with the size of what was selected.
interface Kept { register: string; count: number; keys: string[]; visual?: { rows: number; cells: number; whole: boolean } }
type Step = { more: true } | { bad: true } | { run: () => void };
const MORE: Step = { more: true }, BAD: Step = { bad: true };

// One key, whatever the terminal calls it: control characters as C-x, and the names used here.
const NAMES: Record<string, string> = { '\r': 'Enter', '\n': 'Enter', '\t': 'Tab', '\u001b': 'Esc', '\u007f': 'Backspace', '\b': 'Backspace', BS: 'Backspace', Escape: 'Esc', Space: ' ', Return: 'Enter', 'C-m': 'Enter', 'C-i': 'Tab', 'C-[': 'Esc', 'C-h': 'Backspace', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Del: 'Delete' };
export const keyName = (key: string) => NAMES[key] ?? (key.length === 1 && key < ' ' ? `C-${String.fromCharCode(key.charCodeAt(0) + 96).replace('|', '\\')}` : key);
const typed = (key: string) => [...key].length === 1 && key >= ' ';

// Widths on the screen: full-width characters take two cells, a tab goes to the next stop.
const wide = (code: number) => (code >= 0x1100 && code <= 0x115f) || (code >= 0x2e80 && code <= 0xa4cf) || (code >= 0xac00 && code <= 0xd7a3) || (code >= 0xf900 && code <= 0xfaff) || (code >= 0xfe30 && code <= 0xfe6f) || (code >= 0xff01 && code <= 0xff60) || (code >= 0xffe0 && code <= 0xffe6) || (code >= 0x1f300 && code <= 0x1faff) || (code >= 0x20000 && code <= 0x3fffd);
const cells = (char: string, at: number, tab: number) => char === '\t' ? tab - at % tab : char < ' ' ? 2 : wide(char.codePointAt(0)!) ? 2 : 1;
export function widthOf(text: string, tab = 8): number { let n = 0; for (const c of text) n += cells(c, n, tab); return n; }
// A character's length in the string: 2 for those outside the basic plane.
const size = (line: string, col: number) => (line.codePointAt(col) ?? 0) > 0xffff ? 2 : 1;
const back = (line: string, col: number) => col > 1 && size(line, col - 2) === 2 ? col - 2 : col - 1;
const indentOf = (line: string) => /^[ \t]*/.exec(line)![0];
const firstText = (line: string) => { const n = indentOf(line).length; return n === line.length ? Math.max(0, n - 1) : n; };
// The kinds of characters a word is made of: blank, punctuation, letters, and each Japanese script by itself.
function kind(char: string | undefined, big = false): number {
  if (char === undefined || char === ' ' || char === '\t' || char === '\u3000') return 0;
  if (big) return 1;
  const code = char.codePointAt(0)!;
  if (code < 0x80) return /\w/.test(char) ? 2 : 1;
  if (code < 0x100) return code >= 0xc0 || code === 0xb5 ? 2 : 1;
  if ((code >= 0x3000 && code <= 0x3020) || (code >= 0x2010 && code <= 0x206f) || (code >= 0xff01 && code <= 0xff0f)) return 1;
  if (code >= 0x3040 && code <= 0x309f) return 3;
  if ((code >= 0x30a0 && code <= 0x30ff) || (code >= 0xff66 && code <= 0xff9f)) return 4;
  return code >= 0x4e00 && code <= 0x9fff ? 5 : 2;
}
const PAIRS: Record<string, string> = { '(': ')', '[': ']', '{': '}' };
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

const OPTIONS: Record<string, string> = { nu: 'number', rnu: 'relativenumber', ic: 'ignorecase', scs: 'smartcase', hls: 'hlsearch', is: 'incsearch', ai: 'autoindent', et: 'expandtab', ro: 'readonly', ws: 'wrapscan', ts: 'tabstop', sw: 'shiftwidth', sts: 'softtabstop', so: 'scrolloff', smd: 'showmode', sc: 'showcmd', ru: 'ruler', sm: 'showmatch', cul: 'cursorline', si: 'smartindent', ff: 'fileformat', enc: 'encoding', fenc: 'fileencoding', bg: 'background', ls: 'laststatus', tw: 'textwidth', bk: 'backup', swf: 'swapfile', cp: 'compatible' };

export class Vim implements Screen {
  lines: string[] = [''];
  row = 0; col = 0;
  mode: 'normal' | 'insert' | 'visual' | 'command' | 'confirm' = 'normal';
  // Visual mode by lines.
  wholeLines = false;
  message = '';
  done = false; status = 0;
  // Whether anything was written to a file.
  saved = false;
  name = '';
  changed = false;
  options: Record<string, boolean | number | string> = { number: false, relativenumber: false, ignorecase: false, smartcase: false, hlsearch: false, incsearch: true, autoindent: false, expandtab: false, readonly: false, wrapscan: true, wrap: true, list: false, tabstop: 8, shiftwidth: 8, softtabstop: 0, scrolloff: 5, showmode: true, showcmd: true, ruler: true, showmatch: false, cursorline: false, smartindent: false, fileformat: 'unix', encoding: 'utf-8', fileencoding: 'utf-8', background: 'dark', laststatus: 1, textwidth: 0, backup: false, swapfile: true, compatible: false, paste: false, mouse: 'nvi', backspace: 'indent,eol,start', history: 200, viminfo: "'100,<50,s10,h", wildmenu: true, errorbells: false, visualbell: false };
  registers = new Map<string, Register>();
  private files: Files;
  private args: string[];
  private argAt = 0;
  private want = 0;
  private keys: string[] = [];
  private line = '';
  private lineCol = 0;
  private prompt = ':';
  private past: Record<string, string[]> = { ':': [], '/': [] };
  private pastAt = -1;
  private undos: Change[] = [];
  private redos: Change[] = [];
  private seq = 0;
  private open: { lines: string[]; at: At } | null = null;
  private ins: Insert | null = null;
  private last: Kept | null = null;
  private recording: Kept | null = null;
  private replaying = 0;
  private macro: { name: string; keys: string[] } | null = null;
  private played = '';
  private anchor: At = { row: 0, col: 0 };
  private find: { key: string; char: string } | null = null;
  private pattern = '';
  private forward = true;
  private replacement = '';
  // :noh, until the next search.
  private quiet = false;
  private marks = new Map<string, At>();
  private alternate = '';
  private asking: { row: number; last: number; col: number; global: boolean; ignore: boolean; done: number; lines: Set<number>; pattern: string; to: string } | null = null;
  private splash = false;
  private warned = false;
  private missing = false;
  private top = 0;
  private rows = 24; private cols = 80;

  constructor(files: Files, args: string[] = [], { readonly = false, commands = [] as string[], rc = null as string | null } = {}) {
    this.files = files; this.args = args;
    // A ~/.vimrc of one's own takes the place of the usual settings (defaults.vim). Its :set and other simple lines count.
    this.returns = rc === null;
    if (rc !== null) { Object.assign(this.options, { scrolloff: 0, showcmd: false, incsearch: false, wildmenu: false, mouse: '' }); for (const line of rc.split('\n')) if (!/^\s*("|$)/.test(line)) this.ex(line.replace(/\s+".*$/, '')); }
    if (args.length) this.load(args[0]); else { this.splash = true; this.message = ''; }
    if (args.length > 1 && !this.message.startsWith('E')) this.message = `${args.length} files to edit`;
    if (readonly) { this.options.readonly = true; if (this.name && !this.message.includes('[readonly]')) this.message = this.message.replace(/^("[^"]*")( \[New\])?/, '$1$2 [readonly]').replace('[New] [readonly]', '[New]'); }
    for (const command of commands) this.ex(command);
  }

  // Files
  private load(name: string) {
    this.keepPlace();
    const got = this.files.load(name);
    this.name = name; this.undos = []; this.redos = []; this.open = null; this.changed = false; this.row = this.col = this.want = this.top = 0; this.warned = false;
    this.options.readonly = false; this.missing = got.kind === 'new'; this.splash = false;
    if (got.kind !== 'file') {
      this.lines = [''];
      this.message = got.kind === 'new' ? `"${name}" [New${got.lost ? ' DIRECTORY' : ''}]` : got.kind === 'dir' ? `"${name}" is a directory` : `"${name}" [Permission Denied]`;
      if (got.kind === 'dir') this.options.readonly = true;
      return;
    }
    // What is not UTF-8 is read as Latin-1, byte for byte, and written back so.
    this.latin = isRaw(got.text);
    const size = byteLength(got.text);
    if (this.latin) got.text = bin(got.text);
    const noeol = got.text !== '' && !got.text.endsWith('\n');
    this.lines = got.text === '' ? [''] : (noeol ? got.text : got.text.slice(0, -1)).split('\n');
    this.empty = got.text === '';
    this.options.readonly = got.readonly;
    this.message = `"${name}"${got.readonly ? ' [readonly]' : ''}${noeol ? ' [noeol]' : ''}${this.latin ? ' [converted]' : ''} ${got.text === '' ? 0 : this.lines.length}L, ${size}B`;
    this.back(name);
  }
  // A file opens where it was left, which the settings vim has by itself ask for and a ~/.vimrc of one's own does not.
  private back(name: string) {
    const at = this.returns ? this.files.recall?.(name) : null;
    if (!at || at.row >= this.lines.length) return;
    this.row = at.row; this.col = this.want = Math.max(0, Math.min(at.col, this.lines[at.row].length - 1));
  }
  private returns = true;
  keepPlace() { if (this.name && !this.missing && !this.splash) this.files.remember?.(this.name, { row: this.row, col: this.col }); }
  // A buffer with no line at all, which is not the same as one empty line.
  empty = true;
  private latin = false;
  text() { return this.empty && this.lines.length === 1 && this.lines[0] === '' ? '' : `${this.lines.join('\n')}\n`; }
  private write(name: string, { force = false, append = false, from = 0, to = this.lines.length - 1 } = {}): boolean {
    const target = name || this.name;
    if (!target) return this.fail('E32: No file name');
    const own = target === this.name || !this.name, whole = from === 0 && to === this.lines.length - 1;
    if (own && this.options.readonly && !force) return this.fail("E45: 'readonly' option is set (add ! to override)");
    if (own && !whole && !force) return this.fail('E140: Use ! to write partial buffer');
    const there = this.files.load(target);
    if (there.kind === 'dir') return this.fail(`"${target}" is a directory`);
    if (!own && there.kind !== 'new' && !force && !append) return this.fail('E13: File exists (add ! to override)');
    if (append && there.kind === 'new' && !force) return this.fail(`E212: Can't open file for writing`);
    const text = whole ? this.text() : `${this.lines.slice(from, to + 1).join('\n')}\n`;
    const error = this.files.save(target, this.latin && !/[^\u0000-\u00ff]/.test(text) ? unbin(text) : text, { append, force });
    if (error) return this.fail(`"${target}" ${error}`);
    if (!this.name) this.name = target;
    const count = text === '' ? 0 : text.split('\n').length - 1;
    this.message = `"${target}"${there.kind === 'new' ? ' [New]' : ''} ${count}L, ${byteLength(text)}B ${append ? 'appended' : 'written'}`;
    if (target === this.name && whole) { this.changed = false; this.missing = false; if (force) this.options.readonly = false; }
    return this.saved = true;
  }
  private fail(message: string): false { this.message = message; this.keys = []; this.failed = true; return false; }
  private failed = false;

  // Changes: what a command does between `begin` and `commit` is undone at once.
  private begin(at: At = { row: this.row, col: this.col }) {
    if (this.open) return;
    this.open = { lines: [...this.lines], at: { ...at } };
    if (this.options.readonly && !this.warned) { this.warned = true; this.message = 'W10: Warning: Changing a readonly file'; }
  }
  private commit() {
    if (!this.open || this.ins) return;
    const { lines, at } = this.open;
    this.open = null;
    if (lines.length === this.lines.length && lines.every((line, i) => line === this.lines[i])) return;
    this.undos.push({ before: lines, after: [...this.lines], at, seq: ++this.seq, time: this.files.now() });
    this.redos = [];
    this.changed = true; this.empty = this.lines.length === 1 && this.lines[0] === '' && this.empty;
  }
  private undo(redo: boolean, count = 1) { const from = this.lines; for (let k = 0; k < count; k++) if (!this.step(redo, from)) return; }
  private step(redo: boolean, from: string[]): boolean {
    const change = (redo ? this.redos : this.undos).pop();
    if (!change) { if (from === this.lines) this.message = `Already at ${redo ? 'newest' : 'oldest'} change`; return false; }
    (redo ? this.undos : this.redos).push(change);
    const old = this.lines, now = redo ? change.after : change.before;
    this.lines = [...now];
    let same = 0, tail = 0;
    while (same < old.length && same < now.length && old[same] === now[same]) same++;
    while (tail < old.length - same && tail < now.length - same && old[old.length - 1 - tail] === now[now.length - 1 - tail]) tail++;
    const { row, col } = change.at;
    if (row + 1 >= same && row <= same + now.length - same - tail) { this.row = Math.min(row, now.length - 1); this.col = col; } else { this.row = Math.min(same, now.length - 1); this.col = firstText(this.lines[this.row]); }
    this.settle(); this.setWant();
    this.changed = redo || this.undos.length > 0;
    const more = now.length - from.length;
    let count = 0;
    for (let i = same; i < now.length - tail; i++) if (now[i] !== old[i]) count++;
    const what = more ? plural(Math.abs(more), more > 0 ? 'more line' : 'line less', more > 0 ? 'more lines' : 'fewer lines') : plural(count, 'change', 'changes');
    const seconds = Math.floor((this.files.now() - change.time) / 1000);
    const when = seconds >= 100 ? new Date(change.time + 9 * 3600_000).toISOString().slice(11, 19) : plural(seconds, 'second ago', 'seconds ago');
    this.message = `${what}; ${redo ? 'after' : 'before'} #${change.seq}  ${when}`;
    return true;
  }
  private store(register: string, value: Register, deleted: boolean) {
    if (register === '_') return;
    if (/[A-Z]/.test(register)) {
      const old = this.registers.get(register.toLowerCase());
      if (old) { const line = old.line || value.line; value = { line, text: line ? [...old.text, ...value.text] : [...old.text.slice(0, -1), old.text.at(-1)! + value.text[0], ...value.text.slice(1)] }; }
      register = register.toLowerCase();
    }
    this.registers.set('"', value);
    if (register && register !== '"') { this.registers.set(register, value); return; }
    if (!deleted) { this.registers.set('0', value); return; }
    if (!value.line && value.text.length === 1) { this.registers.set('-', value); return; }
    for (let n = 9; n > 1; n--) { const older = this.registers.get(String(n - 1)); if (older) this.registers.set(String(n), older); }
    this.registers.set('1', value);
  }

  // The cursor
  private get here() { return this.lines[this.row]; }
  private settle() {
    this.row = Math.max(0, Math.min(this.row, this.lines.length - 1));
    const max = this.mode === 'insert' || this.mode === 'visual' ? this.here.length : Math.max(0, back(this.here, this.here.length));
    this.col = Math.max(0, Math.min(this.col, max));
  }
  private setWant() { this.want = widthOf(this.here.slice(0, this.col), this.options.tabstop as number); }
  // The character of a line that stands at a width.
  private colAt(row: number, want: number): number {
    const line = this.lines[row];
    let at = 0;
    for (let col = 0; col < line.length; col += size(line, col)) { at += cells(String.fromCodePoint(line.codePointAt(col)!), at, this.options.tabstop as number); if (at > want) return col; }
    return this.mode === 'insert' || this.mode === 'visual' ? line.length : Math.max(0, back(line, line.length));
  }

  // Motions
  private next(at: At): At | null { const line = this.lines[at.row], col = at.col + size(line, at.col); return col < line.length ? { row: at.row, col } : at.row + 1 < this.lines.length ? { row: at.row + 1, col: 0 } : null; }
  private before(at: At): At | null { if (at.col > 0) return { row: at.row, col: back(this.lines[at.row], at.col) }; return at.row > 0 ? { row: at.row - 1, col: Math.max(0, back(this.lines[at.row - 1], this.lines[at.row - 1].length)) } : null; }
  private kindAt(at: At, big: boolean) { return kind(this.lines[at.row][at.col], big); }
  private isEmpty(row: number) { return this.lines[row] === ''; }
  private wordForward(at: At, big: boolean): At | null {
    let here: At | null = at;
    const start = this.kindAt(at, big), row = at.row;
    if (start) while (here && here.row === row && this.kindAt(here, big) === start) here = this.next(here);
    while (here && this.kindAt(here, big) === 0) { if (this.isEmpty(here.row) && here.row !== row) return here; here = this.next(here); }
    return here;
  }
  private wordEnd(at: At, big: boolean, stay = false): At | null {
    let here: At | null = stay ? at : this.next(at);
    while (here && this.kindAt(here, big) === 0) here = this.next(here);
    if (!here) return null;
    for (;;) { const after = this.next(here); if (!after || after.row !== here.row || this.kindAt(after, big) !== this.kindAt(here, big)) return here; here = after; }
  }
  private wordBack(at: At, big: boolean): At | null {
    let here = this.before(at);
    while (here && this.kindAt(here, big) === 0) { if (this.isEmpty(here.row)) return here; const more = this.before(here); if (!more) return { row: 0, col: 0 }; here = more; }
    if (!here) return null;
    for (;;) { const more = this.before(here); if (!more || more.row !== here.row || this.kindAt(more, big) !== this.kindAt(here, big)) return here; here = more; }
  }
  private times(count: number, step: (at: At) => At | null, from: At = { row: this.row, col: this.col }): At | null { let at: At | null = from; for (let i = 0; at && i < count; i++) at = step(at); return at; }
  private search(count: number, forward: boolean, pattern = this.pattern, from: At = { row: this.row, col: this.col }): At | null {
    let re: RegExp;
    try { re = this.regex(pattern); } catch { this.fail(`E486: Pattern not found: ${pattern}`); return null; }
    let at = from, wrapped = '';
    for (; count > 0; count--) {
      let found: At | null = null;
      for (let i = 0; i <= this.lines.length && !found; i++) {
        const row = forward ? at.row + i : at.row - i;
        const real = (row + 2 * this.lines.length) % this.lines.length;
        const over = row !== real;
        if (over && !this.options.wrapscan) { this.fail(`E${forward ? '385: Search hit BOTTOM' : '384: Search hit TOP'} without match for: ${pattern}`); return null; }
        const hits = [...this.lines[real].matchAll(re)].map(hit => hit.index).filter(col => i !== 0 || (forward ? col > at.col : col < at.col)).filter(col => i !== this.lines.length || (forward ? col <= at.col : col >= at.col));
        if (hits.length) { found = { row: real, col: forward ? hits[0] : hits.at(-1)! }; if (over) wrapped = forward ? 'search hit BOTTOM, continuing at TOP' : 'search hit TOP, continuing at BOTTOM'; }
      }
      if (!found) { this.fail(`E486: Pattern not found: ${pattern}`); return null; }
      at = found;
    }
    this.message = wrapped || `${forward ? '/' : '?'}${pattern}`;
    return at;
  }
  // vim's patterns are near grep's: \+ \= \< \> \( \) \| \{n,m}, and \v for the extended kind.
  private regex(pattern: string, ignore = false): RegExp {
    const very = pattern.startsWith('\\v');
    const source = pattern.replace(/^\\v/, '').replace(/\\([cCdDaluxhs=n{]|.)/g, (whole, c: string) => ({ d: '[0-9]', D: '[^0-9]', a: '[A-Za-z]', l: '[a-z]', u: '[A-Z]', x: '[0-9A-Fa-f]', h: '[A-Za-z_]', '=': '\\?', c: '', C: '' } as Record<string, string>)[c] ?? whole)
      .replace(/\\\{([^}\\]*)\}/g, '\\{$1\\}');
    const plain = pattern.replace(/\\./g, '');
    const ignoreCase = ignore || pattern.includes('\\c') || (Boolean(this.options.ignorecase) && !pattern.includes('\\C') && !(this.options.smartcase && /[A-Z]/.test(plain)));
    return toRegex(source, { extended: very, ignoreCase, global: true });
  }
  private paired(at: At): At | null {
    let { row, col } = at;
    const line = this.lines[row];
    while (col < line.length && !'()[]{}'.includes(line[col])) col++;
    if (col >= line.length) return null;
    const open = line[col] in PAIRS, one = line[col], other = open ? PAIRS[one] : Object.keys(PAIRS).find(key => PAIRS[key] === one)!;
    let depth = 0;
    for (;;) {
      const c = this.lines[row][col];
      if (c === one) depth++; else if (c === other && --depth === 0) return { row, col };
      if (open) { if (++col >= this.lines[row].length) { do row++; while (row < this.lines.length && !this.lines[row]); col = 0; } } else if (--col < 0) { do row--; while (row >= 0 && !this.lines[row]); col = (this.lines[row]?.length ?? 1) - 1; }
      if (row < 0 || row >= this.lines.length) return null;
    }
  }
  private inLine(count: number, key: string, char: string, again = false): Goal | null {
    const line = this.here, forward = key === 'f' || key === 't';
    let col = this.col;
    if (again && (key === 't' || key === 'T') && line[forward ? col + 1 : col - 1] === char && count === 1) col += forward ? 1 : -1;
    for (; count > 0; count--) { col = forward ? line.indexOf(char, col + 1) : col > 0 ? line.lastIndexOf(char, col - 1) : -1; if (col < 0) return null; }
    return { row: this.row, col: key === 't' ? back(line, col) : key === 'T' ? col + 1 : col, on: forward };
  }
  // Text objects: iw aw iW aW i" a( ip ...
  private object(around: boolean, what: string, count: number): Goal | null {
    const { row, col } = this, line = this.here;
    if (what === 'w' || what === 'W') {
      const big = what === 'W', at = (i: number) => kind(line[i], big);
      let from = col, to = col;
      while (from > 0 && at(from - 1) === at(col)) from--;
      const run = (i: number) => { const k = at(i); while (i + 1 < line.length && at(i + 1) === k) i++; return i; };
      to = run(col);
      if (around) {
        if (at(col) === 0) { if (to + 1 >= line.length) return null; to = run(to + 1); } else if (to + 1 < line.length && at(to + 1) === 0) to = run(to + 1); else while (from > 0 && at(from - 1) === 0 && indentOf(line).length < from) from--;
      }
      for (; count > 1 && to + 1 < line.length; count--) { to = run(to + 1); if (around && to + 1 < line.length) to = run(to + 1); }
      return { row, col: to, on: true, from: { row, col: from } };
    }
    if ('"\'`'.includes(what)) {
      const marks = [...line.matchAll(new RegExp(`(?<!\\\\)${what}`, 'g'))].map(hit => hit.index);
      const k = marks.findIndex((mark, i) => i % 2 === 1 && mark >= col);
      if (k < 1) return null;
      let from = marks[k - 1], to = marks[k];
      if (!around) return { row, col: to, from: { row, col: from + 1 } };
      if (kind(line[to + 1]) === 0 && to + 1 < line.length) while (kind(line[to + 1]) === 0 && to + 1 < line.length) to++; else while (from > 0 && kind(line[from - 1]) === 0) from--;
      return { row, col: to, on: true, from: { row, col: from } };
    }
    if (what === 'p') {
      const blank = (i: number) => this.lines[i] === '', run = (i: number, step: number) => { const b = blank(i); while (i + step >= 0 && i + step < this.lines.length && blank(i + step) === b) i += step; return i; };
      const from = run(row, -1);
      let to = run(row, 1);
      if (around && to + 1 < this.lines.length) to = run(to + 1, 1);
      return { row: to, col: 0, line: true, from: { row: from, col: 0 } };
    }
    const open = ({ b: '(', B: '{', ')': '(', ']': '[', '}': '{' } as Record<string, string>)[what] ?? what, close = PAIRS[open];
    if (!close) return null;
    // Back to the bracket that is open here, or on to the next one.
    let depth = 0, at: At | null = { row, col };
    if (line[col] !== open) for (at = line[col] === close ? this.before(at) : at; at; at = this.before(at)) { const c = this.lines[at.row][at.col]; if (c === close) depth++; else if (c === open && depth-- === 0) break; }
    for (let i = row; !at && i < this.lines.length; i++) { const found = this.lines[i].indexOf(open, i === row ? col : 0); if (found >= 0) at = { row: i, col: found }; }
    const end: At | null = at && this.paired(at);
    if (!at || !end) return null;
    if (around) return { ...end, on: true, from: at };
    const from = this.next(at)!;
    if (from.row !== at.row && end.row > from.row && /^\s*$/.test(this.lines[end.row].slice(0, end.col))) return { row: end.row - 1, col: 0, line: true, from: { row: from.row, col: 0 } };
    return { ...end, from: { row: at.row, col: at.col + 1 } };
  }
  // The motion that starts at keys[i]: what it needs, or where it goes. `op`: the operator waiting for it.
  private motion(keys: string[], i: number, count: number, op: string): Step & { go?: () => Goal | null; next?: number } {
    const key = keys[i], n = count || 1, { row, col } = this;
    const ok = (go: () => Goal | null, next = i + 1) => ({ run: () => {}, go, next });
    const word = (step: (at: At) => At | null) => this.times(n, step);
    const last = this.lines.length - 1;
    const down = (by: number, want = this.want): Goal | null => { const to = row + by; if (to < 0 || to > last) return null; return { row: to, col: this.colAt(to, want), line: true, want }; };
    const lineStart = (to: number, jump = true): Goal => ({ row: to, col: firstText(this.lines[to]), line: true, jump });
    switch (key) {
      case undefined: return MORE;
      case 'h': case 'Left': return ok(() => { let to = col; for (let k = 0; k < n && to > 0; k++) to = back(this.here, to); return to === col && !op ? null : { row, col: to }; });
      case 'Backspace': return ok(() => this.times(n, at => this.before(at)));
      case 'l': case 'Right': return ok(() => { let to = col; const end = op || this.mode === 'visual' ? this.here.length : back(this.here, this.here.length); for (let k = 0; k < n && to < end; k++) to += size(this.here, to); return to === col && !(op && this.here) ? null : { row, col: to }; });
      case ' ': return ok(() => { let at: At = { row, col }; for (let k = 0; k < n; k++) { const next = this.next(at); if (!next) return op ? { row: at.row, col: this.lines[at.row].length } : k ? at : null; if (op && next.row !== at.row && k === n - 1) return { row: at.row, col: this.lines[at.row].length }; at = next; } return at; });
      case 'j': case 'Down': case 'C-n': case 'C-j': return ok(() => row === last ? null : down(Math.min(n, last - row)));
      case 'k': case 'Up': case 'C-p': return ok(() => row === 0 ? null : down(-Math.min(n, row)));
      case '+': case 'Enter': return ok(() => row === last ? null : lineStart(Math.min(last, row + n), false));
      case '-': return ok(() => row === 0 ? null : lineStart(Math.max(0, row - n), false));
      case '_': return ok(() => n > 1 && row === last ? null : lineStart(Math.min(last, row + n - 1), false));
      case '0': case 'Home': return ok(() => ({ row, col: 0 }));
      case '^': return ok(() => ({ row, col: firstText(this.here) }));
      case '$': case 'End': return ok(() => { if (n > 1 && row === last) return null; const to = Math.min(last, row + n - 1), line = this.lines[to]; return { row: to, col: Math.max(0, back(line, line.length)), on: true, want: Infinity }; });
      case '|': return ok(() => ({ row, col: this.colAt(row, n - 1), want: n - 1 }));
      case 'w': case 'W': case 'C-Right': return ok(() => {
        const big = key === 'W';
        // cw on a word changes to its end, not the space after it.
        if (op === 'c' && kind(this.here[col], big)) { let at: At | null = this.wordEnd({ row, col }, big, true); for (let k = 1; at && k < n; k++) at = this.wordEnd(at, big); return at && { ...at, on: true }; }
        if (op === 'c' && this.here[col] !== undefined && n === 1) return { row, col, on: true };
        let at: At = { row, col };
        for (let k = 0; k < n; k++) {
          const next = this.wordForward(at, big);
          if (!next) { const line = this.lines[last]; return op ? { row: last, col: line.length } : at.row === last && at.col === Math.max(0, back(line, line.length)) && !k ? null : { row: last, col: Math.max(0, back(line, line.length)) }; }
          // The last word of a line is taken without the end of the line.
          if (op && k === n - 1 && next.row > at.row && !(next.col > 0 && /\S/.test(this.lines[next.row].slice(0, next.col))) && (at.row !== row || next.row !== row)) { let end = next.row - 1; while (end > at.row && this.isEmpty(end) === false && /^\s*$/.test(this.lines[end])) end--; if (!(this.lines[at.row] === '' && at.row === row)) return { row: Math.max(end, at.row), col: this.lines[Math.max(end, at.row)].length }; }
          at = next;
        }
        return at;
      });
      case 'e': case 'E': return ok(() => { const at = word(from => this.wordEnd(from, key === 'E')); return at ? { ...at, on: true } : row === last && col >= back(this.here, this.here.length) ? null : { row: last, col: Math.max(0, back(this.lines[last], this.lines[last].length)), on: true }; });
      case 'b': case 'B': case 'C-Left': return ok(() => word(from => this.wordBack(from, key === 'B')) ?? (row || col ? { row: 0, col: 0 } : null));
      case 'G': return ok(() => lineStart(count ? Math.min(count - 1, last) : last));
      case 'C-Home': return ok(() => lineStart(0));
      case 'C-End': return ok(() => ({ row: last, col: Math.max(0, this.lines[last].length - 1), on: true }));
      case 'g': {
        const two = keys[i + 1];
        if (two === undefined) return MORE;
        if (two === 'g') return ok(() => lineStart(Math.min((count || 1) - 1, last)), i + 2);
        if (two === '_') return ok(() => { const line = this.lines[Math.min(last, row + n - 1)]; return { row: Math.min(last, row + n - 1), col: Math.max(0, line.replace(/\s+$/, '').length - 1), on: true }; }, i + 2);
        if (two === 'e' || two === 'E') return ok(() => { const big = two === 'E', at = this.times(n, from => { const start = this.kindAt(from, big); let at = this.before(from); if (start) while (at && at.row === from.row && this.kindAt(at, big) === start) at = this.before(at); while (at && this.kindAt(at, big) === 0 && !this.isEmpty(at.row)) at = this.before(at); return at ?? (from.row || from.col ? { row: 0, col: 0 } : null); }); return at && { ...at, on: true }; }, i + 2);
        if (two === 'j' || two === 'k' || two === 'Down' || two === 'Up') return ok(() => down(two === 'j' || two === 'Down' ? n : -n), i + 2);
        return BAD;
      }
      case '%': return ok(() => { if (count) return count > 100 ? null : lineStart(Math.max(0, Math.floor((count * this.lines.length + 99) / 100) - 1)); const at = this.paired({ row, col }); return at && { ...at, on: true, jump: true }; });
      case 'H': return ok(() => lineStart(Math.min(last, this.top + Math.max(n - 1, this.top ? this.offset() : 0))));
      case 'L': return ok(() => { const bottom = this.bottom(); return lineStart(Math.max(this.top, bottom - Math.max(n - 1, bottom < last ? this.offset() : 0))); });
      case 'M': return ok(() => lineStart(Math.floor((this.top + this.bottom()) / 2)));
      case '{': case '}': return ok(() => {
        let to = row, col_ = 0;
        const by = key === '}' ? 1 : -1;
        for (let k = 0; k < n; k++) { if (to < 0 || to > last) return null; while (to >= 0 && to <= last && this.isEmpty(to)) to += by; while (to >= 0 && to <= last && !this.isEmpty(to)) to += by; }
        if (to > last) { if (row === last && col >= this.here.length - 1) return null; to = last; col_ = op ? this.lines[last].length : Math.max(0, this.lines[last].length - 1); } else if (to < 0) { if (!row && !col) return null; to = 0; }
        return { row: to, col: col_, jump: true };
      });
      case 'f': case 'F': case 't': case 'T': {
        const char = keys[i + 1];
        if (char === undefined) return MORE;
        if (char === 'Esc' || !(typed(char) || char === 'Tab')) return BAD;
        return ok(() => { this.find = { key, char: char === 'Tab' ? '\t' : char }; return this.inLine(n, key, this.find.char); }, i + 2);
      }
      case ';': case ',': return ok(() => { if (!this.find) return null; const k = this.find.key; return this.inLine(n, key === ';' ? k : k === k.toLowerCase() ? k.toUpperCase() : k.toLowerCase(), this.find.char, true); });
      case 'n': case 'N': return ok(() => { if (!this.pattern) { this.fail('E35: No previous regular expression'); return null; } const at = this.search(n, this.forward === (key === 'n')); return at && { ...at, jump: true }; });
      case '*': case '#': return ok(() => {
        let from = col;
        while (from < this.here.length && kind(this.here[from]) !== 2) from++;
        while (from > 0 && kind(this.here[from - 1]) === 2) from--;
        const found = /^\w+/.exec(this.here.slice(from))?.[0];
        if (!found) { this.fail('E348: No string under cursor'); return null; }
        this.pattern = `\\<${found}\\>`; this.forward = key === '*';
        const at = this.search(n, this.forward, this.pattern, { row, col: from });
        return at && { ...at, jump: true };
      });
      case "'": case '`': {
        const mark = keys[i + 1];
        if (mark === undefined) return MORE;
        return ok(() => { const at = this.marks.get(mark === '`' ? "'" : mark); if (!at) { this.fail('E20: Mark not set'); return null; } const to = Math.min(at.row, last); return key === "'" ? lineStart(to) : { row: to, col: at.col, jump: true }; }, i + 2);
      }
      case '/': case '?': {
        const end = keys.findIndex((k, at) => at > i && (k === 'Enter' || k === 'Esc' || k === 'C-c'));
        if (end < 0) { if (!op) return MORE; this.line = keys.slice(i + 1).join(''); return MORE; }
        if (keys[end] !== 'Enter') return BAD;
        let source = '';
        for (const k of keys.slice(i + 1, end)) source = k === 'Backspace' ? source.slice(0, -1) : typed(k) ? source + k : source;
        return ok(() => { this.seek(source, key === '/'); const at = this.pattern ? this.search(n, this.forward) : null; return at && { ...at, jump: true }; }, end + 1);
      }
    }
    return BAD;
  }
  private seek(source: string, forward: boolean) {
    // /pattern/ and what follows it (an offset) is read as far as the pattern.
    const mark = forward ? '/' : '?';
    let end = 0;
    while (end < source.length && source[end] !== mark) end += source[end] === '\\' ? 2 : 1;
    source = source.slice(0, end).replaceAll(`\\${mark}`, mark);
    if (source) this.pattern = source;
    this.quiet = false;
    this.forward = forward;
    if (!this.pattern) this.fail('E35: No previous regular expression');
  }

  // Operators, over a range of characters or of whole lines.
  private cut(from: At, to: At): string[] {
    if (from.row === to.row) return [this.lines[from.row].slice(from.col, to.col)];
    return [this.lines[from.row].slice(from.col), ...this.lines.slice(from.row + 1, to.row), this.lines[to.row].slice(0, to.col)];
  }
  private remove(from: At, to: At) { this.lines.splice(from.row, to.row - from.row + 1, this.lines[from.row].slice(0, from.col) + this.lines[to.row].slice(to.col)); }
  private report(by: number) { if (Math.abs(by) > 2) this.message = plural(Math.abs(by), by > 0 ? 'more line' : 'line less', by > 0 ? 'more lines' : 'fewer lines'); }
  private operate(op: string, from: At, to: At, line: boolean, register: string, start: At, count = 1) {
    if (to.row < from.row || (to.row === from.row && to.col < from.col)) [from, to] = [to, from];
    const total = to.row - from.row + 1;
    if (op === 'y') {
      this.store(register, line ? { text: this.lines.slice(from.row, to.row + 1), line } : { text: this.cut(from, to), line }, false);
      this.row = from.row; this.col = line ? start.row === from.row || this.mode === 'visual' ? start.col : this.col : from.col;
      if (total > 2) this.message = `${total} lines yanked${register ? ` into "${register}` : ''}`;
    } else if (op === 'd' || op === 'c') {
      this.begin(line ? { row: from.row, col: 0 } : from);
      this.row = from.row;
      if (line) {
        this.store(register, { text: this.lines.slice(from.row, to.row + 1), line }, true);
        if (op === 'c') { const indent = this.options.autoindent ? indentOf(this.lines[from.row]) : ''; this.lines.splice(from.row, total, indent); this.report(1 - total); this.insert(count, { row: from.row, col: indent.length }); return; }
        this.lines.splice(from.row, total);
        if (!this.lines.length) { this.lines = ['']; this.empty = true; this.message = '--No lines in buffer--'; } else this.report(-total);
        this.row = Math.min(from.row, this.lines.length - 1); this.col = firstText(this.here);
      } else {
        const text = this.cut(from, to);
        if (text.length > 1 || text[0]) this.store(register, { text, line }, true);
        this.remove(from, to); this.col = from.col; this.report(1 - total);
        if (op === 'c') { this.insert(count, from); return; }
      }
    } else if (op === '>' || op === '<') {
      this.begin({ row: from.row, col: 0 });
      this.shift(from.row, to.row, op === '>' ? count : -count);
      this.row = from.row; this.col = firstText(this.here);
      if (total > 2) this.message = `${total} lines ${op}ed ${plural(count, 'time', 'times')}`;
    } else {
      this.begin(line ? { row: from.row, col: 0 } : from);
      const change = (text: string) => op === 'gu' ? text.toLowerCase() : op === 'gU' ? text.toUpperCase() : [...text].map(c => c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase()).join('');
      for (let row = from.row; row <= to.row; row++) { const text = this.lines[row], a = line || row > from.row ? 0 : from.col, b = line || row < to.row ? text.length : to.col; this.lines[row] = text.slice(0, a) + change(text.slice(a, b)) + text.slice(b); }
      this.row = from.row; this.col = line ? 0 : from.col;
      if (total > 2) this.message = plural(total, 'line changed', 'lines changed');
    }
    this.settle(); this.setWant();
    this.commit();
  }
  private blank(width: number) { const tab = this.options.tabstop as number; return this.options.expandtab ? ' '.repeat(width) : '\t'.repeat(Math.floor(width / tab)) + ' '.repeat(width % tab); }
  private shift(from: number, to: number, by: number) {
    const step = (this.options.shiftwidth as number) || (this.options.tabstop as number);
    for (let row = from; row <= to; row++) { const indent = indentOf(this.lines[row]); if (this.lines[row] !== '') this.lines[row] = this.blank(Math.max(0, widthOf(indent, this.options.tabstop as number) + by * step)) + this.lines[row].slice(indent.length); }
  }
  private put(register: string, after: boolean, count: number, whole = false) {
    const value = this.registers.get((register || '"').toLowerCase());
    if (!value) { this.fail(`E353: Nothing in register ${register || '"'}`); return; }
    this.begin();
    if (value.line || whole) {
      const text = Array.from({ length: count }, () => value.text).flat(), at = this.row + (after ? 1 : 0);
      this.lines.splice(at, 0, ...text);
      this.row = at; this.col = firstText(this.here); this.report(text.length);
    } else {
      const col = after && this.here ? this.col + size(this.here, this.col) : this.col, line = this.here;
      const text = value.text.length === 1 ? [value.text[0].repeat(count)] : Array.from({ length: count - 1 }).reduce<string[]>(sum => [...sum.slice(0, -1), sum.at(-1)! + value.text[0], ...value.text.slice(1)], value.text);
      const parts = [...text];
      parts[0] = line.slice(0, col) + parts[0]; parts[parts.length - 1] += line.slice(col);
      this.lines.splice(this.row, 1, ...parts);
      this.col = text.length === 1 ? Math.max(0, back(this.here, col + text[0].length)) : col; this.report(parts.length - 1);
    }
    this.empty = false; this.settle(); this.setWant(); this.commit();
  }

  // Insert mode
  private insert(count: number, at: At = { row: this.row, col: this.col }, { open = false, replace = false } = {}) {
    this.mode = 'insert'; this.row = at.row; this.col = at.col;
    this.begin();
    this.ins = { keys: [], count, open, replace, old: this.here, from: { row: this.row, col: this.col } };
    this.settle();
  }
  private type(key: string) {
    const ins = this.ins!, line = this.here;
    const set = (text: string, col: number) => { this.lines[this.row] = text; this.col = col; };
    if (key === 'Enter') {
      const indent = this.options.autoindent ? indentOf(line.slice(0, this.col)) : '';
      this.lines.splice(this.row, 1, line.slice(0, this.col), indent + (this.options.autoindent ? line.slice(this.col).replace(/^[ \t]+/, '') : line.slice(this.col)));
      this.row++; this.col = indent.length;
    } else if (key === 'Backspace') {
      if (ins.replace) { if (this.col === 0 && this.row > ins.from.row) { const before = this.lines[this.row - 1]; this.lines.splice(this.row - 1, 2, before + line); this.row--; this.col = before.length; } else if (this.col > 0) { const col = back(line, this.col); set(col >= ins.from.col && this.row === ins.from.row ? line.slice(0, col) + (ins.old[col] ?? '') + line.slice(this.col) : line, col); } } else if (this.col > 0) { const col = back(line, this.col); set(line.slice(0, col) + line.slice(this.col), col); } else if (this.row > 0) { const col = this.lines[this.row - 1].length; this.lines.splice(this.row - 1, 2, this.lines[this.row - 1] + line); this.row--; this.col = col; }
    } else if (key === 'Delete') { if (this.col < line.length) set(line.slice(0, this.col) + line.slice(this.col + size(line, this.col)), this.col); else if (this.row + 1 < this.lines.length) this.lines.splice(this.row, 2, line + this.lines[this.row + 1]); } else if (key === 'C-w' || key === 'C-u') {
      if (this.col === 0) { this.type('Backspace'); return; }
      let col = this.col;
      if (key === 'C-u') col = this.row === ins.from.row && ins.from.col < col ? ins.from.col : indentOf(line).length < col ? indentOf(line).length : 0;
      else { while (col > 0 && kind(line[col - 1]) === 0) col--; const k = kind(line[col - 1]); while (col > 0 && k && kind(line[col - 1]) === k) col--; if (this.row === ins.from.row && ins.from.col < this.col) col = Math.max(col, ins.from.col); }
      set(line.slice(0, col) + line.slice(this.col), col);
    } else if (key === 'C-t' || key === 'C-d') { const before = line.length; this.shift(this.row, this.row, key === 'C-t' ? 1 : -1); this.col = Math.max(0, this.col + this.here.length - before); } else {
      const tab = (this.options.softtabstop as number) || (this.options.tabstop as number);
      const text = key === 'Tab' ? this.options.expandtab ? ' '.repeat(tab - widthOf(line.slice(0, this.col), this.options.tabstop as number) % tab) : '\t' : typed(key) ? key : '';
      if (!text) return;
      set(line.slice(0, this.col) + text + line.slice(this.col + (ins.replace && this.col < line.length ? size(line, this.col) : 0)), this.col + text.length);
    }
    this.empty = false;
  }
  private inserting(key: string) {
    const ins = this.ins!;
    if (key === 'C-c' || key === 'Esc') {
      this.message = '';
      if (key === 'Esc') for (let n = 1; n < ins.count; n++) {
        if (ins.open) { this.lines.splice(++this.row, 0, ''); this.col = 0; }
        for (const k of ins.keys) this.type(k);
      }
      this.mode = 'normal'; this.ins = null;
      if (this.col > 0) this.col = back(this.here, this.col);
      this.settle(); this.setWant(); this.commit();
      this.marks.set('^', { row: this.row, col: this.col });
      if (this.recording) { this.recording.keys.push('Esc'); this.last = this.recording; this.recording = null; }
      return;
    }
    const to = ({ Left: () => { if (this.col > 0) this.col = back(this.here, this.col); }, Right: () => { if (this.col < this.here.length) this.col += size(this.here, this.col); }, Up: () => { if (this.row > 0) { this.row--; this.col = this.colAt(this.row, this.want); } }, Down: () => { if (this.row + 1 < this.lines.length) { this.row++; this.col = this.colAt(this.row, this.want); } }, Home: () => { this.col = 0; }, End: () => { this.col = this.here.length; }, PageUp: () => this.page(-1, 1), PageDown: () => this.page(1, 1) } as Record<string, () => void>)[key];
    if (to) {
      // Moving about ends one change and starts another, which `.` then repeats.
      this.ins = null; this.commit();
      if (key === 'Up' || key === 'Down') { this.settle(); to(); } else { to(); this.setWant(); }
      this.settle();
      this.begin();
      this.ins = { ...ins, keys: [], count: 1, open: false, old: this.here, from: { row: this.row, col: this.col } };
      if (this.recording) this.recording = { register: '', count: 0, keys: ['i'] };
      return;
    }
    if (key === 'Insert') { ins.replace = !ins.replace; return; }
    ins.keys.push(key); this.recording?.keys.push(key);
    this.type(key); this.setWant();
  }

  // Normal mode: reads the keys so far, and either wants more of them, does something, or gives up.
  private normal(key: string) {
    this.keys.push(key);
    const step = this.read(this.keys);
    if ('more' in step) return;
    this.keys = [];
    if ('bad' in step) return;
    step.run();
    if (this.mode !== 'insert') this.commit();
  }
  private move(goal: Goal | null) {
    if (!goal) { this.failed = true; return; }
    if (goal.jump) this.marks.set("'", { row: this.row, col: this.col });
    this.row = goal.row; this.col = goal.col;
    this.settle();
    if (goal.want === undefined) this.setWant(); else this.want = goal.want;
  }
  private read(keys: string[]): Step {
    let i = 0, register = '', count = 0;
    const number = () => { let n = 0; while (/^[1-9]$/.test(keys[i] ?? '') || (n && keys[i] === '0')) n = Math.min(99999, n * 10 + Number(keys[i++])); return n; };
    for (;;) {
      const n = number();
      if (n) count = n;
      if (keys[i] !== '"') break;
      if (keys[i + 1] === undefined) return MORE;
      register = keys[i + 1]; i += 2;
    }
    const body = keys.slice(i), key = keys[i];
    if (key === undefined) return MORE;
    if (key === 'Esc') return BAD;
    const n = count || 1;
    // Commands that change the text are kept for `.`.
    const change = (run: () => void): Step => ({ run: () => { const kept = { register, count, keys: body }; this.recording = kept; run(); if (this.mode !== 'insert') { this.recording = null; if (!this.failed) this.last = kept; } } });
    const act = (run: () => void): Step => ({ run });
    const two = keys[i + 1];
    const visual = this.mode === 'visual';
    if (visual) return this.reading(keys, i, count, register);
    let op = 'dcy<>'.includes(key) && key.length === 1 ? key : '';
    if (key === 'g' && two === undefined) return MORE;
    if (key === 'g' && 'uU~'.includes(two)) { op = `g${two}`; i++; }
    if (op) {
      i++;
      const second = number(), times = (count || 1) * (second || 1), given = count || second ? times : 0;
      const start = { row: this.row, col: this.col };
      const wrap = op === 'y' ? act : change;
      if (keys[i] === undefined) return MORE;
      if (keys[i] === op.at(-1) || (op.length === 2 && keys[i] === 'g' && keys[i + 1] === op[1])) return wrap(() => {
        const end = this.row + times - 1;
        if (this.empty && op === 'd') { this.failed = true; return; }
        if (times > 1 && this.row === this.lines.length - 1) { this.failed = true; return; }
        this.operate(op, { row: this.row, col: 0 }, { row: Math.min(end, this.lines.length - 1), col: 0 }, true, register, start);
      });
      if (keys[i] === 'i' || keys[i] === 'a') {
        if (keys[i + 1] === undefined) return MORE;
        const around = keys[i] === 'a', what = keys[i + 1];
        return wrap(() => { const goal = this.object(around, what, times); if (goal) this.over(op, goal, register, start); else this.failed = true; });
      }
      if (keys[i] === 'Esc') return BAD;
      const motion = this.motion(keys, i, given, op);
      if (!motion.go) return motion;
      return wrap(() => { const goal = motion.go!(); if (!goal) { this.failed = true; return; } if (goal.jump) this.marks.set("'", start); this.over(op, goal, register, start); });
    }
    const motion = this.motion(keys, i, count, '');
    if (key === '/' || key === '?') return act(() => { this.mode = 'command'; this.prompt = key; this.line = ''; this.lineCol = 0; this.pastAt = -1; this.counted = n; });
    if (motion.go) return act(() => this.move(motion.go!()));
    if ('more' in motion) return MORE;
    const again = (text: string[]) => this.read([...(register ? ['"', register] : []), ...(count ? [...String(count)] : []), ...text]);
    switch (key) {
      case ':': return act(() => { this.mode = 'command'; this.prompt = ':'; this.line = count ? count === 1 ? '.' : `.,.+${count - 1}` : ''; this.lineCol = this.line.length; this.pastAt = -1; });
      case 'i': case 'Insert': return change(() => this.insert(n));
      case 'a': return change(() => this.insert(n, { row: this.row, col: this.here ? this.col + size(this.here, this.col) : 0 }));
      case 'I': return change(() => this.insert(n, { row: this.row, col: indentOf(this.here).length }));
      case 'A': return change(() => this.insert(n, { row: this.row, col: this.here.length }));
      case 'o': case 'O': return change(() => {
        this.begin();
        const at = this.row + (key === 'o' ? 1 : 0), indent = this.options.autoindent ? indentOf(this.here) : '';
        this.lines.splice(at, 0, indent);
        this.empty = false;
        this.insert(n, { row: at, col: indent.length }, { open: true });
      });
      case 'R': return change(() => this.insert(n, undefined, { replace: true }));
      case 'x': case 'Delete': case 'X': return change(() => {
        const line = this.here;
        let to = this.col;
        for (let k = 0; k < n; k++) to = key === 'X' ? to > 0 ? back(line, to) : to : to < line.length ? to + size(line, to) : to;
        if (to === this.col) { this.failed = true; return; }
        this.operate('d', { row: this.row, col: this.col }, { row: this.row, col: to }, false, register, { row: this.row, col: this.col });
      });
      case 'D': case 'C': return change(() => { const to = Math.min(this.row + n - 1, this.lines.length - 1); if (n > 1 && this.row === this.lines.length - 1) { this.failed = true; return; } this.over(key.toLowerCase(), { row: to, col: Math.max(0, back(this.lines[to], this.lines[to].length)), on: true }, register, { row: this.row, col: this.col }); });
      case 's': return change(() => { let to = this.col; for (let k = 0; k < n && to < this.here.length; k++) to += size(this.here, to); this.operate('c', { row: this.row, col: this.col }, { row: this.row, col: to }, false, register, { row: this.row, col: this.col }); });
      case 'S': return again(['c', 'c']);
      case 'Y': return again(['y', 'y']);
      case 'p': case 'P': return change(() => this.put(register, key === 'p', n));
      case 'r': {
        if (two === undefined) return MORE;
        if (!(typed(two) || two === 'Enter' || two === 'Tab')) return BAD;
        return change(() => {
          const line = this.here;
          if ([...line.slice(this.col)].length < n) { this.failed = true; return; }
          this.begin();
          let to = this.col;
          for (let k = 0; k < n; k++) to += size(line, to);
          if (two === 'Enter') { this.lines.splice(this.row, 1, line.slice(0, this.col), line.slice(to)); this.row++; this.col = 0; } else { const text = (two === 'Tab' ? '\t' : two).repeat(n); this.lines[this.row] = line.slice(0, this.col) + text + line.slice(to); this.col = Math.max(0, this.col + text.length - text.length / n); }
          this.setWant();
        });
      }
      case '~': return change(() => { if (!this.here) { this.failed = true; return; } this.begin(); const line = this.here, to = Math.min(line.length, this.col + n); this.lines[this.row] = line.slice(0, this.col) + [...line.slice(this.col, to)].map(c => c === c.toLowerCase() ? c.toUpperCase() : c.toLowerCase()).join('') + line.slice(to); this.col = to; this.settle(); this.setWant(); });
      case 'J': return change(() => { if (this.row + 1 >= this.lines.length) { this.failed = true; return; } this.begin(); this.join(this.row, Math.min(this.lines.length - 1, this.row + Math.max(2, n) - 1)); });
      case 'u': return act(() => { this.undo(false, n); });
      case 'C-r': return act(() => { this.undo(true, n); });
      case '.': return act(() => this.repeat(count));
      case '&': return change(() => this.ex('s'));
      case 'v': case 'V': return act(() => { this.mode = 'visual'; this.wholeLines = key === 'V'; this.anchor = { row: this.row, col: this.col }; this.message = ''; });
      case 'C-v': return act(() => { this.message = '矩形の選択は練習用の環境では使えません（v か V を使ってください）'; });
      case 'Z': if (two === undefined) return MORE; return two === 'Z' ? act(() => this.ex('x')) : two === 'Q' ? act(() => this.ex('q!')) : BAD;
      case 'z': if (two === undefined) return MORE; return 'zt.b-'.includes(two) || two === 'Enter' ? act(() => { const height = this.rows - 1; this.top = Math.max(0, two === 't' || two === 'Enter' ? this.row - this.offset() : 'b-'.includes(two) ? this.row - height + 1 + this.offset() : this.row - Math.floor(height / 2)); if (two === 'Enter' || '.-'.includes(two)) { this.col = firstText(this.here); this.setWant(); } }) : BAD;
      case 'g': return two === 'i' ? change(() => { const at = this.marks.get('^'); this.insert(1, at ? { row: Math.min(at.row, this.lines.length - 1), col: at.col + 1 } : undefined); this.settle(); }) : two === 'J' ? change(() => { if (this.row + 1 >= this.lines.length) return; this.begin(); this.join(this.row, Math.min(this.lines.length - 1, this.row + Math.max(2, n) - 1), false); }) : two === 'v' ? act(() => {}) : BAD;
      case 'm': if (two === undefined) return MORE; return act(() => { this.marks.set(two, { row: this.row, col: this.col }); });
      case 'q': if (this.macro) return act(() => { const { name, keys: list } = this.macro!; this.registers.set(name, { text: [JSON.stringify(list.slice(0, -1))], line: false }); this.macro = null; this.message = ''; }); if (two === undefined) return MORE; return /^\w$/.test(two) ? act(() => { this.macro = { name: two.toLowerCase(), keys: [] }; this.message = `recording @${two}`; }) : BAD;
      case '@': if (two === undefined) return MORE; return act(() => { const name = two === '@' ? this.played : two; let list: string[]; const kept = this.registers.get(name); if (!kept || this.replaying > 20) { this.failed = true; return; } try { list = JSON.parse(kept.text[0]) as string[]; } catch { list = [...kept.text.join('\n')].map(keyName); } this.played = name; this.replay(() => { for (let k = 0; k < n && !this.failed; k++) for (const one of list) { this.press(one); if (this.failed) break; } }); });
      case 'C-f': case 'PageDown': case 'S-Down': return act(() => this.page(1, n));
      case 'C-b': case 'PageUp': case 'S-Up': return act(() => this.page(-1, n));
      case 'C-d': case 'C-u': return act(() => {
        const by = count || Math.floor((this.rows - 1) / 2), last = this.lines.length - 1;
        if (key === 'C-d' ? this.row === last : this.row === 0) { this.failed = true; return; }
        this.top = key === 'C-d' ? Math.max(this.top, Math.min(this.top + by, this.lowest())) : Math.max(0, this.top - by);
        this.row = Math.max(0, Math.min(last, this.row + (key === 'C-d' ? by : -by))); this.col = firstText(this.here); this.setWant();
      });
      case 'C-e': return act(() => { this.top = Math.min(this.lines.length - 1, this.top + n); const least = Math.min(this.lines.length - 1, this.top + this.offset()); if (this.row < least) this.move({ row: least, col: this.colAt(least, this.want), want: this.want }); });
      case 'C-y': return act(() => { this.top = Math.max(0, this.top - n); const most = Math.max(0, this.bottom() - this.offset()); if (this.row > most && this.bottom() < this.lines.length - 1) this.move({ row: most, col: this.colAt(most, this.want), want: this.want }); });
      case 'C-a': case 'C-x': return change(() => {
        const hit = [...this.here.matchAll(/-?\d+/g)].find(found => found.index + found[0].length > this.col);
        if (!hit) { this.failed = true; return; }
        this.begin();
        const to = String(Number(hit[0]) + (key === 'C-a' ? n : -n)), digits = /^-?0\d/.test(hit[0]) && !to.startsWith('-') ? to.padStart(hit[0].replace('-', '').length, '0') : to;
        this.lines[this.row] = this.here.slice(0, hit.index) + digits + this.here.slice(hit.index + hit[0].length); this.col = hit.index + digits.length - 1; this.setWant();
      });
      case 'C-g': return act(() => { const last = this.lines.length; this.message = `"${this.name || '[No Name]'}"${this.changed ? ' [Modified]' : ''}${this.options.readonly ? ' [readonly]' : ''} ${this.empty ? '--No lines in buffer--' : `${last} line${last === 1 ? '' : 's'} --${Math.floor((this.row + 1) * 100 / last)}%--`}`; });
      case 'C-l': return act(() => { this.message = ''; });
      case 'C-c': return act(() => { this.message = `Type  :qa${this.changed ? '!' : ''}  and press <Enter> ${this.changed ? 'to abandon all changes and exit Vim' : 'to exit Vim'}`; });
      case 'F1': return act(() => this.ex('help'));
    }
    return BAD;
  }
  private counted = 1;
  private join(from: number, to: number, spaces = true) {
    let text = this.lines[from], at = Math.max(0, text.length - 1);
    for (let row = from + 1; row <= to; row++) {
      const next = spaces ? this.lines[row].replace(/^[ \t]+/, '') : this.lines[row];
      const gap = spaces && next && !next.startsWith(')') && text && !/[ \t]$/.test(text) ? ' ' : '';
      at = text.length; text += gap + next;
      if (spaces && !gap && !next) at = Math.max(0, text.length - 1);
    }
    this.lines.splice(from, to - from + 1, text);
    this.row = from; this.col = at; this.settle(); this.setWant();
  }
  // An operator over a motion, by vim's rules of what its end takes in.
  private over(op: string, goal: Goal, register: string, start: At) {
    let from: At = goal.from ?? start, to: At = { row: goal.row, col: goal.col };
    if (to.row < from.row || (to.row === from.row && to.col < from.col)) [from, to] = [to, from];
    let line = Boolean(goal.line);
    if (!line) {
      if (goal.on && this.lines[to.row] === '') to = { row: to.row, col: 0 };
      else if (goal.on) to = { row: to.row, col: to.col + size(this.lines[to.row], to.col) };
      else if (!goal.on && to.col === 0 && to.row > from.row) {
        // An end at the start of a line goes back to the end of the line before it.
        to = { row: to.row - 1, col: this.lines[to.row - 1].length };
        if (from.col <= indentOf(this.lines[from.row]).length) line = true;
      }
    }
    if (op === '<' || op === '>') line = true;
    if (!goal.line && line === false && op === 'd' && to.row > from.row && from.col <= indentOf(this.lines[from.row]).length && /^[ \t]*$/.test(this.lines[from.row].slice(0, from.col)) && /^[ \t]*$/.test(this.lines[to.row].slice(to.col))) line = true;
    this.operate(op, from, to, line, register, start);
  }
  private replay(run: () => void) { this.replaying++; try { run(); } finally { this.replaying--; } }
  private repeat(count: number) {
    const last = this.last;
    if (!last) { this.failed = true; return; }
    const n = count || last.count;
    if (last.visual) {
      const { rows, cells: width, whole } = last.visual;
      this.anchor = { row: this.row, col: this.col }; this.mode = 'visual'; this.wholeLines = whole;
      this.row = Math.min(this.lines.length - 1, this.row + rows); this.col = Math.min(rows ? width : this.col + width, Math.max(0, this.here.length - 1));
    }
    this.replay(() => { for (const key of [...(last.register ? ['"', last.register] : []), ...(n ? [...String(n)] : []), ...last.keys]) this.press(key); });
    this.last = { ...last, count: n };
  }

  // Visual mode
  private reading(keys: string[], i: number, count: number, register: string): Step {
    const key = keys[i], two = keys[i + 1], n = count || 1;
    const again = { rows: Math.abs(this.row - this.anchor.row), cells: 0, whole: this.wholeLines };
    again.cells = again.rows ? (this.row > this.anchor.row ? this.col : this.anchor.col) : Math.abs(this.col - this.anchor.col);
    const end = (run: () => void): Step => ({ run: () => { this.leave(); if (!this.replaying && !['y', 'Y', 'v', 'V', 'C-c'].includes(key)) this.recording = { register, count, keys: keys.slice(i), visual: again }; run(); if (this.mode !== 'insert' && this.recording) { this.last = this.recording; this.recording = null; } } });
    const from = () => this.row < this.anchor.row || (this.row === this.anchor.row && this.col < this.anchor.col) ? { row: this.row, col: this.col } : { ...this.anchor };
    const to = () => { const a = from(), b = a.row === this.row && a.col === this.col ? this.anchor : this; const line = this.lines[b.row]; return b.col < line.length ? { row: b.row, col: b.col + size(line, b.col) } : b.row + 1 < this.lines.length && !this.wholeLines ? { row: b.row + 1, col: 0 } : { row: b.row, col: line.length }; };
    const operate = (op: string, whole = this.wholeLines, times = 1): Step => { const a = from(), b = to(); if (!whole && b.col === 0 && b.row > a.row && op === 'c') { b.row--; b.col = this.lines[b.row].length; } if (whole) b.row = Math.max(this.row, this.anchor.row); return end(() => { this.mode = 'visual'; const start = whole ? { row: a.row, col: this.row <= this.anchor.row ? this.col : 0 } : a; this.mode = 'normal'; this.operate(op, whole ? { row: a.row, col: 0 } : a, whole ? { row: b.row, col: 0 } : b, whole, register, start, times); }); };
    switch (key) {
      case 'C-c': return end(() => {});
      case 'v': case 'V': return this.wholeLines === (key === 'V') ? end(() => {}) : { run: () => { this.wholeLines = key === 'V'; } };
      case 'd': case 'x': case 'Delete': return operate('d');
      case 'c': case 's': return operate('c');
      case 'y': return operate('y');
      case 'X': case 'D': return operate('d', true);
      case 'Y': return operate('y', true);
      case 'C': case 'S': case 'R': return operate('c', true);
      case '>': case '<': return operate(key, true, n);
      case '~': return operate('g~');
      case 'u': return operate('gu');
      case 'U': return operate('gU');
      case 'J': { const a = Math.min(this.row, this.anchor.row), b = Math.max(this.row, this.anchor.row, a + 1); return end(() => { if (b >= this.lines.length) return; this.begin(); this.join(a, b); }); }
      case 'r': if (two === undefined) return MORE; { const a = from(), b = to(), whole = this.wholeLines; return !typed(two) ? end(() => {}) : end(() => { this.begin(a); if (b.col === 0 && b.row > a.row) { b.row--; b.col = this.lines[b.row].length; } for (let row = a.row; row <= Math.min(b.row, this.lines.length - 1); row++) { const line = this.lines[row], x = whole || row > a.row ? 0 : a.col, y = whole || row < b.row ? line.length : b.col; this.lines[row] = line.slice(0, x) + two.repeat([...line.slice(x, y)].length) + line.slice(y); } this.row = a.row; this.col = whole ? 0 : a.col; this.setWant(); }); }
      case 'p': case 'P': { const value = this.registers.get(register || '"'), a = from(), b = to(), whole = this.wholeLines; return end(() => { if (!value) return; this.begin(a); this.operate('d', whole ? { row: a.row, col: 0 } : a, whole ? { row: Math.max(a.row, b.row), col: 0 } : b, whole, '', a); this.registers.set('v', whole ? { ...value, line: true } : value); this.put('v', this.row < a.row || (!whole && this.col < a.col), 1); this.registers.delete('v'); }); }
      case 'o': return { run: () => { const { row, col } = this; this.row = this.anchor.row; this.col = this.anchor.col; this.anchor = { row, col }; this.setWant(); } };
      case ':': return { run: () => { this.leave(); this.mode = 'command'; this.prompt = ':'; this.line = "'<,'>"; this.lineCol = 5; this.pastAt = -1; } };
      case 'i': case 'a': if (two === undefined) return MORE; return { run: () => { const goal = this.object(key === 'a', two, n); if (!goal) return; this.anchor = goal.from!; if (goal.line) this.wholeLines = true; this.row = goal.row; this.col = goal.on || goal.line ? goal.col : goal.col - 1; } };
      case '/': case '?': return { run: () => { this.mode = 'command'; this.prompt = key; this.line = ''; this.lineCol = 0; this.pastAt = -1; this.counted = n; this.selecting = true; } };
      case 'C-f': case 'PageDown': return { run: () => this.page(1, n) };
      case 'C-b': case 'PageUp': return { run: () => this.page(-1, n) };
    }
    const motion = this.motion(keys, i, count, '');
    if (motion.go) return { run: () => { this.move(motion.go!()); this.failed = false; } };
    return motion;
  }
  private selecting = false;
  private leave() {
    const a = this.anchor, b = { row: this.row, col: this.col }, swap = b.row < a.row || (b.row === a.row && b.col < a.col);
    this.marks.set('<', swap ? b : a); this.marks.set('>', swap ? a : b);
    this.mode = 'normal'; this.settle(); this.message = '';
  }

  // The command line: : / and ?
  private commanding(key: string) {
    const list = this.past[this.prompt === ':' ? ':' : '/'];
    const recall = (at: number) => { this.pastAt = Math.max(-1, Math.min(list.length - 1, at)); this.line = this.pastAt < 0 ? '' : list[list.length - 1 - this.pastAt]; this.lineCol = this.line.length; };
    const back_ = () => { this.mode = this.selecting ? 'visual' : 'normal'; this.selecting = false; };
    if (key === 'Esc' || key === 'C-c') { back_(); this.message = ''; return; }
    if (key === 'Backspace') { if (!this.line) { back_(); this.message = ''; return; } if (this.lineCol > 0) { const at = back(this.line, this.lineCol); this.line = this.line.slice(0, at) + this.line.slice(this.lineCol); this.lineCol = at; } return; }
    if (key === 'Up' || key === 'C-p') return recall(this.pastAt + 1);
    if (key === 'Down' || key === 'C-n') return recall(this.pastAt - 1);
    if (key === 'Left') { this.lineCol = Math.max(0, back(this.line, this.lineCol)); return; }
    if (key === 'Right') { this.lineCol = Math.min(this.line.length, this.lineCol + size(this.line, this.lineCol)); return; }
    if (key === 'Home' || key === 'C-b') { this.lineCol = 0; return; }
    if (key === 'End' || key === 'C-e') { this.lineCol = this.line.length; return; }
    if (key === 'Delete') { this.line = this.line.slice(0, this.lineCol) + this.line.slice(this.lineCol + 1); return; }
    if (key === 'C-u') { this.line = this.line.slice(this.lineCol); this.lineCol = 0; return; }
    if (key === 'C-w') { const left = this.line.slice(0, this.lineCol).replace(/(\w+|[^\w\s]+)?\s*$/, ''); this.line = left + this.line.slice(this.lineCol); this.lineCol = left.length; return; }
    if (key !== 'Enter') { const text = key === 'Tab' ? '\t' : typed(key) ? key : ''; this.line = this.line.slice(0, this.lineCol) + text + this.line.slice(this.lineCol); this.lineCol += text.length; return; }
    const { line, prompt } = this;
    back_();
    if (line && list.at(-1) !== line) list.push(line);
    if (prompt === ':') { this.message = `:${line}`; this.ex(line); return; }
    this.message = '';
    this.seek(line, prompt === '/');
    if (this.pattern) { const at = this.search(this.counted, this.forward); this.move(at && { ...at, jump: true }); }
  }
  // An ex command. A leading range of lines, a name, ! and the rest.
  ex(source: string): void {
    let text = source.replace(/^[\s:]+/, '');
    if (!text || text.startsWith('"')) { this.message = text ? `:${source}` : ''; return; }
    const last = this.lines.length - 1;
    let from = -1, to = -1;
    const address = (): number | null => {
      let row: number, m: RegExpExecArray | null;
      if ((m = /^\d+/.exec(text))) row = Number(m[0]) - 1;
      else if (text[0] === '.') { row = this.row; m = /^./.exec(text); } else if (text[0] === '$') { row = last; m = /^./.exec(text); } else if ((m = /^'([a-z<>'])/.exec(text))) { const mark = this.marks.get(m[1]); if (!mark) { this.fail('E20: Mark not set'); return null; } row = mark.row; } else if ((m = /^\/((?:\\.|[^/\\])*)\/?/.exec(text))) { const at = this.search(1, true, m[1]); if (!at) return null; row = at.row; } else if (/^[+-]/.test(text)) { row = this.row; m = /^/.exec(text); } else return -1;
      text = text.slice(m![0].length);
      while ((m = /^\s*([+-])(\d*)/.exec(text))) { row += (m[1] === '+' ? 1 : -1) * Number(m[2] || 1); text = text.slice(m[0].length); }
      return row;
    };
    if (text[0] === '%') { from = 0; to = last; text = text.slice(1); } else {
      const a = address();
      if (a === null) return;
      if (/^\s*[,;]/.test(text)) { from = a < 0 ? this.row : a; text = text.replace(/^\s*[,;]/, ''); const b = address(); if (b === null) return; to = b < 0 ? this.row : b; } else if (a !== -1) from = to = a;
    }
    text = text.trimStart();
    const ranged = from !== -1;
    if (!text) { if (from < -1) { this.fail('E16: Invalid range'); return; } this.marks.set("'", { row: this.row, col: this.col }); this.row = Math.max(0, Math.min(last, to)); this.col = firstText(this.here); this.setWant(); return; }
    if (ranged && (from > last || to > last || from < 0)) { this.fail('E16: Invalid range'); return; }
    if (from > to) [from, to] = [to, from];
    const m = /^(s(?=[^\w\s"|]|$|\s*$)|&|[a-zA-Z]+|[!=<>#]+)(!?)\s*([\s\S]*)$/.exec(text);
    if (!m) { this.fail(`E492: Not an editor command: ${source}`); return; }
    const [, name, bang, raw] = m, force = bang === '!', rest = raw.trimEnd();
    const a = ranged ? from : this.row, b = ranged ? to : this.row;
    const is = (short: string, long: string) => name.length >= short.length && long.startsWith(name);
    const quit = () => { this.done = true; };
    const unsaved = () => { if (!this.changed || force) return false; this.fail('E37: No write since last change (add ! to override)'); return true; };
    const target = rest === '%' ? this.name : rest.replaceAll('%', this.name);
    // A number after d, y, > or m counts lines, from the last of the range.
    const counted = () => { const n = /(?:^|\s)(\d+)$/.exec(rest)?.[1]; return n ? [b, Math.min(last, b + Number(n) - 1)] : [a, b]; };
    if (is('w', 'write') || name === 'up' || name === 'update') {
      if (rest.startsWith('!')) { this.message = '外のコマンドへ渡すこと（:w !コマンド）は練習用の環境では使えません'; return; }
      if (name.startsWith('up') && !this.changed) return;
      const append = rest.startsWith('>>');
      this.write(append ? target.slice(2).trim() : target, { force, append, ...(ranged && { from: a, to: b }) });
    } else if (name === 'wq' || is('x', 'xit') || is('exi', 'exit') || name === 'wqa' || is('wqa', 'wqall') || is('xa', 'xall')) {
      if ((!name.startsWith('w') && !this.changed && !rest) || this.write(target, { force })) quit();
    } else if (is('q', 'quit') || is('qa', 'qall') || is('clo', 'close') || is('on', 'only')) { if (name.startsWith('o')) return; if (name.startsWith('qa') && this.changed && !force) { this.fail(`E37: No write since last change (add ! to override)`); return; } if (!unsaved()) { if (this.args.length > this.argAt + 1 && !force && !name.startsWith('qa') && !this.warnedArgs) { this.warnedArgs = true; const left = this.args.length - this.argAt - 1; this.fail(`E173: ${left} more file${left > 1 ? 's' : ''} to edit`); return; } quit(); } } else if (is('cq', 'cquit')) { this.status = 1; quit(); } else if (is('wa', 'wall')) { if (this.changed) this.write('', { force }); } else if (is('e', 'edit')) {
      if (!rest && !this.name) { this.fail('E32: No file name'); return; }
      if (unsaved()) return;
      const row = this.row, old = this.name;
      const path = target === '#' ? this.alternate : target;
      if (target === '#' && !path) { this.fail('E194: No alternate file name to substitute for \'#\''); return; }
      this.load(path || this.name);
      if (this.name === old) { this.row = Math.min(row, this.lines.length - 1); this.col = firstText(this.here); } else this.alternate = old;
    } else if (is('n', 'next') || name === 'wn' || is('prev', 'previous') || name === 'N' || is('N', 'Next') || is('rew', 'rewind')) {
      if (name === 'wn' ? !this.write('', { force }) : unsaved()) return;
      const to_ = name.startsWith('rew') ? 0 : this.argAt + (name[0] === 'n' || name === 'wn' ? 1 : -1);
      if (this.args.length < 2) { this.fail('E163: There is only one file to edit'); return; }
      if (to_ < 0) { this.fail('E164: Cannot go before first file'); return; }
      if (to_ >= this.args.length) { this.fail('E165: Cannot go beyond last file'); return; }
      this.argAt = to_; this.alternate = this.name; this.load(this.args[to_]);
      this.message = this.message.replace(/^("[^"]*")/, `$1 (${to_ + 1} of ${this.args.length})`).replace(/\((\d+ of \d+)\) (.*)$/, '($1) $2');
    } else if (is('r', 'read')) {
      if (rest.startsWith('!')) { this.message = 'コマンドの出力を読みこむこと（:r !コマンド）は練習用の環境では使えません'; return; }
      const got = this.files.load(target);
      if (got.kind !== 'file') { this.fail(got.kind === 'dir' ? `"${target}" is a directory` : got.kind === 'denied' ? `"${target}" [Permission Denied]` : `E484: Can't open file ${target}`); return; }
      const noeol = got.text !== '' && !got.text.endsWith('\n'), lines = got.text === '' ? [] : got.text.replace(/\n$/, '').split('\n');
      this.begin(); this.lines.splice((ranged ? to : this.row) + 1, 0, ...lines); this.empty = false;
      if (lines.length) { this.row = (ranged ? to : this.row) + 1; this.col = firstText(this.here); this.setWant(); }
      this.commit(); this.message = `"${target}"${noeol ? ' [noeol]' : ''} ${lines.length}L, ${byteLength(got.text)}B`;
    } else if (is('f', 'file')) { if (rest) this.name = target; const n = this.lines.length; this.message = `"${this.name || '[No Name]'}"${this.changed ? ' [Modified]' : ''}${this.options.readonly ? ' [readonly]' : ''} ${this.empty ? '--No lines in buffer--' : `${n} line${n === 1 ? '' : 's'} --${Math.floor((this.row + 1) * 100 / n)}%--`}`; } else if (is('d', 'delete') || is('y', 'yank') || /^[<>]+$/.test(name)) {
      const [x, y] = counted(), register = /^([a-zA-Z"])(\s|$)/.exec(rest)?.[1] ?? '', op = /^[<>]/.test(name) ? name[0] : name[0], old = { row: this.row, col: this.col };
      if (this.empty && op === 'd') { this.fail('E749: Empty buffer'); return; }
      if (op === 'd') { this.row = x; this.col = 0; }
      this.message = '';
      this.operate(op, { row: x, col: 0 }, { row: y, col: 0 }, true, register, old, /^[<>]/.test(name) ? name.length : 1);
      if (op === 'y') { this.row = old.row; this.col = old.col; } else if (op !== 'd') { this.row = y; this.col = firstText(this.here); }
    } else if (is('m', 'move') || is('t', 't') || is('co', 'copy')) {
      text = rest || '.';
      const at = address();
      if (at === null) return;
      if (at < -1 || at > last) { this.fail('E16: Invalid range'); return; }
      const where = (rest === '0' ? -1 : at) + 1, part = this.lines.slice(a, b + 1);
      if (name[0] === 'm') { if (where > a && where <= b) { this.fail('E134: Cannot move a range of lines into itself'); return; } this.begin(); this.lines.splice(a, part.length); const put = where > a ? where - part.length : where; this.lines.splice(put, 0, ...part); this.row = put + part.length - 1; if (part.length > 2) this.message = `${part.length} lines moved`; } else { this.begin(); this.lines.splice(where, 0, ...part); this.row = where + part.length - 1; this.report(part.length); }
      this.col = firstText(this.here); this.setWant(); this.commit();
    } else if (is('j', 'join')) { this.begin(); this.join(a, Math.min(last, ranged && b > a ? b : a + 1)); this.col = firstText(this.here); this.setWant(); this.commit(); } else if (is('pu', 'put')) { if (ranged) this.row = b; this.put(rest, !force, 1, true); } else if (name === 's' || name === '&' || is('s', 'substitute')) this.substitute(raw, a, b); else if (is('g', 'global') || is('v', 'vglobal')) this.global(raw, ranged ? a : 0, ranged ? b : last, name[0] === 'v' || force); else if (is('norm', 'normal')) { this.replay(() => { for (const key of raw) this.press(keyName(key)); if (this.mode === 'insert') this.press('Esc'); }); } else if (is('u', 'undo')) this.undo(false); else if (is('red', 'redo')) this.undo(true); else if (is('noh', 'nohlsearch')) this.quiet = true; else if (is('se', 'set')) this.set(rest); else if (is('sy', 'syntax') || is('filet', 'filetype') || is('colo', 'colorscheme') || is('ec', 'echo') || is('let', 'let') || is('mapc', 'mapclear')) { /* nothing to show here */ } else if (name === '=') this.message = String(this.lines.length); else if (is('k', 'k') || is('ma', 'mark')) this.marks.set(rest, { row: b, col: 0 }); else if (is('p', 'print') || is('P', 'Print') || is('nu', 'number') || name === '#') { this.message = `${name[0] === 'n' || name === '#' ? `${String(b + 1).padStart(3)} ` : ''}${this.lines[b]}`; this.row = b; this.col = firstText(this.here); } else if (is('reg', 'registers') || is('di', 'display')) this.message = [...this.registers].slice(0, 1).map(([key, value]) => `"${key}   ${value.text.join('^J')}`).join(''); else if (is('ve', 'version')) this.message = 'VIM - Vi IMproved 9.1 (2024 Jan 02)'; else if (is('h', 'help')) this.message = '練習用の環境に :help はありません。抜けるには :q! と打って Enter を押します'; else if (name === '!' || name.startsWith('!') || is('sh', 'shell') || is('ter', 'terminal')) this.message = 'vi の中からコマンドを動かすことは練習用の環境ではできません'; else if (is('sp', 'split') || is('vs', 'vsplit') || is('new', 'new') || is('tabe', 'tabedit') || is('tabnew', 'tabnew') || is('ls', 'ls') || is('b', 'buffer') || is('bn', 'bnext') || is('sor', 'sort') || is('map', 'map') || is('Ex', 'Explore') || is('so', 'source') || is('dif', 'diffthis')) this.message = `:${name} は練習用の環境では使えません`; else this.fail(`E492: Not an editor command: ${source.replace(/^[\s:]+/, '')}`);
  }
  private warnedArgs = false;
  private set(rest: string) {
    if (!rest) { this.message = `--- Options ---  ${Object.entries(this.options).filter(([, v]) => v === true).map(([key]) => key).join('  ')}`; return; }
    for (const word of rest.split(/\s+/)) {
      const m = /^(no|inv)?([a-z]+?)([?!&])?(?:([:=])(.*))?$/.exec(word);
      let key = m?.[2] ?? '', no = m?.[1];
      // "nowrap" is no + wrap, but "number" is a name of its own.
      const whole = `${no ?? ''}${key}`;
      if (whole in this.options || whole in OPTIONS) { key = whole; no = undefined; }
      key = OPTIONS[key] ?? key;
      if (!m || !(key in this.options)) { this.fail(`E518: Unknown option: ${word}`); return; }
      const old = this.options[key];
      if (m[3] === '?') { this.message = typeof old === 'boolean' ? `${old ? '  ' : 'no'}${key}` : `  ${key}=${old}`; continue; }
      if (typeof old === 'boolean') {
        if (m[4]) { this.fail(`E474: Invalid argument: ${word}`); return; }
        this.options[key] = no === 'inv' || m[3] === '!' ? !old : !no;
      } else {
        if (!m[4]) { if (no) { this.fail(`E474: Invalid argument: ${word}`); return; } this.message = `  ${key}=${old}`; continue; }
        if (typeof old === 'number') { if (!/^\d+$/.test(m[5]) || (key === 'tabstop' && Number(m[5]) === 0)) { this.fail(`E521: Number required after =: ${word}`); return; } this.options[key] = Number(m[5]); } else this.options[key] = m[5];
      }
    }
  }
  // :s/pattern/replacement/flags
  private substitute(raw: string, from: number, to: number) {
    const mark = raw[0];
    let pattern = this.pattern, replacement = this.replacement, flags = raw;
    if (mark && /[^\w\s"|]/.test(mark)) {
      const parts = ['', ''];
      let i = 1;
      for (let k = 0; k < 2; k++, i++) for (; i < raw.length && raw[i] !== mark; i++) { if (raw[i] === '\\' && raw[i + 1] === mark) parts[k] += raw[++i]; else if (raw[i] === '\\' && i + 1 < raw.length) parts[k] += raw[i] + raw[++i]; else parts[k] += raw[i]; }
      flags = raw.slice(i);
      pattern = parts[0] || this.pattern; replacement = parts[1];
    }
    if (!pattern) { this.fail('E35: No previous regular expression'); return; }
    const m = /^\s*([&cegiInp#lr]*)\s*(\d*)\s*$/.exec(flags);
    if (!m) { this.fail(`E488: Trailing characters: ${flags}`); return; }
    this.pattern = pattern; this.replacement = replacement;
    if (m[2]) { from = to; to = Math.min(this.lines.length - 1, from + Number(m[2]) - 1); }
    const global = m[1].includes('g'), ignore = m[1].includes('i');
    let re: RegExp;
    try { re = this.regex(pattern, ignore); } catch { this.fail(`E486: Pattern not found: ${pattern}`); return; }
    if (m[1].includes('c')) {
      this.asking = { row: from, last: to, col: 0, global, ignore, done: 0, lines: new Set(), pattern, to: replacement };
      this.begin(); this.mode = 'confirm';
      if (!this.nextMatch(re)) { this.open = null; this.mode = 'normal'; this.asking = null; this.fail(`E486: Pattern not found: ${pattern}`); }
      return;
    }
    let done = 0, lines = 0, at = this.row, first = -1;
    const out: string[] = [];
    for (let row = from; row <= to; row++) {
      let hits = 0;
      const line = this.lines[row].replace(re, (hit: string, ...rest: unknown[]) => { if (hits && !global) return hit; hits++; return expandTo(replacement, [hit, ...rest.filter((part): part is string | undefined => typeof part !== 'number' && typeof part !== 'object').slice(0, -1)]); });
      if (hits) { done += hits; lines++; if (first < 0) first = row; }
      const parts = line.split('\r');
      out.push(...parts);
      if (hits) at = from + out.length - 1;
    }
    if (m[1].includes('n')) { this.message = `${plural(done, 'match', 'matches')} on ${plural(lines, 'line', 'lines')}`; return; }
    if (!done) { if (!m[1].includes('e')) this.fail(`E486: Pattern not found: ${pattern}`); return; }
    this.begin({ row: first, col: 0 });
    this.lines.splice(from, to - from + 1, ...out);
    this.row = at; this.col = firstText(this.here); this.setWant();
    this.commit();
    if (done > 2) this.message = `${plural(done, 'substitution', 'substitutions')} on ${plural(lines, 'line', 'lines')}`;
  }
  private nextMatch(re: RegExp): boolean {
    const ask = this.asking!;
    for (; ask.row <= ask.last; ask.row++, ask.col = 0) {
      re.lastIndex = ask.col;
      const hit = ask.col <= this.lines[ask.row].length ? re.exec(this.lines[ask.row]) : null;
      if (!hit || (!ask.global && ask.col > 0)) continue;
      this.row = ask.row; this.col = hit.index; this.message = `replace with ${ask.to} (y/n/a/q/l/^E/^Y)?`;
      return true;
    }
    return false;
  }
  private confirming(key: string) {
    const ask = this.asking!, re = this.regex(ask.pattern, ask.ignore);
    if (!'ynaql'.includes(key) && key !== 'Esc' && key !== 'C-c') return;
    let going = true, every = key === 'a';
    do {
      const line = this.lines[ask.row];
      re.lastIndex = this.col;
      const hit = re.exec(line);
      if (hit && 'yal'.includes(key)) { const text = expandTo(ask.to, [...hit]).replaceAll('\r', '\n'); this.lines[ask.row] = line.slice(0, hit.index) + text + line.slice(hit.index + hit[0].length); ask.col = hit.index + text.length || 1; ask.done++; ask.lines.add(ask.row); } else ask.col = this.col + Math.max(1, hit?.[0].length ?? 1);
      if (key !== 'y' && key !== 'n' && key !== 'a') { going = false; break; }
      if (!ask.global) { ask.row++; ask.col = 0; }
      going = this.nextMatch(re);
      every &&= going;
    } while (every);
    if (going) return;
    this.mode = 'normal'; this.asking = null;
    this.lines = this.lines.flatMap(line => line.split('\n'));
    this.col = firstText(this.here); this.settle(); this.setWant();
    this.message = ask.done > 2 ? `${plural(ask.done, 'substitution', 'substitutions')} on ${plural(ask.lines.size, 'line', 'lines')}` : '';
    this.commit();
  }
  // :g/pattern/command, for d, s, m, t, normal and p.
  private global(raw: string, from: number, to: number, inverse: boolean) {
    const mark = raw[0];
    const end = mark ? raw.indexOf(mark, 1) : -1;
    const pattern = mark ? raw.slice(1, end < 0 ? undefined : end) || this.pattern : '', command = end < 0 ? 'p' : raw.slice(end + 1) || 'p';
    if (!pattern) { this.fail('E148: Regular expression missing from global'); return; }
    this.pattern = pattern;
    let re: RegExp;
    try { re = this.regex(pattern); } catch { this.fail(`E486: Pattern not found: ${pattern}`); return; }
    const rows = this.lines.map((_, i) => i).filter(i => i >= from && i <= to && (this.lines[i].search(re) >= 0) !== inverse);
    if (!rows.length) { this.fail(`E486: Pattern not found: ${pattern}`); return; }
    const before = this.lines.length;
    this.begin({ row: rows[0], col: 0 });
    const kept = this.commit;
    this.commit = () => {};
    let moved = 0;
    try { for (const row of rows) { const had = this.lines.length; this.row = Math.min(this.lines.length - 1, row + moved); this.col = 0; this.ex(command); moved += this.lines.length - had; } } finally { this.commit = kept; }
    this.settle(); this.commit(); this.failed = false;
    if (this.empty && this.lines.length === 1 && !this.lines[0]) return;
    this.message = ''; this.report(this.lines.length - before);
  }

  // One key.
  key(key: string) {
    const { message } = this;
    this.splash = false; this.press(keyName(key));
    if (this.message !== message || this.mode !== 'normal') this.age = 0; else if (!this.keys.length) this.age++;
  }
  // How many commands ago the message came: scrolling wipes an older one away.
  private age = 0;
  private shownTop = 0;
  private press(key: string) {
    if (!this.replaying) { this.failed = false; if (this.macro) this.macro.keys.push(key); }
    if (this.mode === 'insert') this.inserting(key);
    else if (this.mode === 'command') this.commanding(key);
    else if (this.mode === 'confirm') this.confirming(key);
    else {
      if (this.mode === 'visual' && key === 'Esc' && !this.keys.length) { this.leave(); return; }
      this.normal(key);
    }
    if (this.lines.length > 1 || this.lines[0]) this.empty = false;
    if (this.mode !== 'insert' && this.mode !== 'command') this.settle();
  }

  // The screen
  private offset() { return Math.min(this.options.scrolloff as number, Math.floor((this.rows - 2) / 2)); }
  private gutter() { return this.options.number || this.options.relativenumber ? Math.max(3, String(this.lines.length).length) + 1 : 0; }
  private height(row: number) { return this.options.wrap ? Math.max(1, Math.ceil((widthOf(this.lines[row], this.options.tabstop as number) + (row === this.row && this.mode === 'insert' && this.col === this.here.length ? 1 : 0)) / (this.cols - this.gutter()))) : 1; }
  // The last line wholly on the screen, and the furthest the screen goes down so that it stays full.
  private bottom() { let left = this.rows - 1, row = this.top; while (row < this.lines.length && (left -= this.height(row)) >= 0) row++; return Math.max(this.top, row - 1); }
  private lowest() { let left = this.rows - 1, row = this.lines.length; while (row > 0 && (left -= this.height(row - 1)) >= 0) row--; return Math.min(row, this.lines.length - 1); }
  private page(by: 1 | -1, count: number) {
    const step = Math.max(1, this.rows - 3), last = this.lines.length - 1;
    if (by > 0 ? this.row === last : this.top === 0) { this.failed = true; return; }
    for (; count > 0; count--) {
      const old = this.top;
      if (by > 0) { this.top = Math.max(this.top, Math.min(this.top + step, last - this.offset())); this.row = this.top === old ? last : Math.max(this.row, Math.min(last, this.top + this.offset())); } else { this.top = Math.max(0, this.top - step); this.row = Math.min(this.row, old + 1, Math.max(0, this.bottom() - this.offset())); }
    }
    this.col = firstText(this.here); this.setWant();
  }
  private scroll() {
    const height = this.rows - 1, off = this.offset(), last = this.lines.length - 1, half = Math.floor(height / 2) - 1;
    this.top = Math.min(this.top, last);
    const above = Math.max(0, this.row - off);
    if (above < this.top) { if (this.top - above >= half) this.centre(); else this.top = above; return; }
    const below = Math.min(last, this.row + off);
    let bottom = this.bottom();
    if (below <= bottom) return;
    if (below - bottom > height + 1) { this.centre(); this.top = Math.min(this.top, this.lowest()); return; }
    while (below > bottom && this.top < this.row) { this.top++; bottom = this.bottom(); }
  }
  private centre() {
    const height = this.rows - 1;
    let used = this.height(this.row), top = this.row;
    while (top > 0 && used + this.height(top - 1) <= Math.floor((height + this.height(this.row)) / 2)) used += this.height(--top);
    this.top = top;
  }
  private cellsOf(line: string): string {
    let out = '', at = 0;
    for (const c of line) { const n = cells(c, at, this.options.tabstop as number); out += c === '\t' ? this.options.list ? '^I' : ' '.repeat(n) : c < ' ' ? `^${String.fromCharCode(c.charCodeAt(0) + 64)}` : c; at += c === '\t' && this.options.list ? 2 : n; }
    return out + (this.options.list ? '$' : '');
  }
  view(rows: number, cols: number): { lines: string[]; cursor?: [number, number] } {
    this.rows = rows; this.cols = cols;
    this.scroll();
    if (this.top !== this.shownTop && this.age > 1) this.message = '';
    this.shownTop = this.top;
    const out: string[] = [], gutter = this.gutter(), room = cols - gutter, tab = this.options.tabstop as number;
    let cursor: [number, number] = [0, 0], row = this.top;
    for (; row < this.lines.length; row++) {
      const number = this.options.relativenumber && row !== this.row ? String(Math.abs(row - this.row)) : this.options.relativenumber && !this.options.number ? '0' : String(row + 1);
      const lit = this.lit(row);
      const parts = this.options.wrap ? wrapped(this.cellsOf(this.lines[row]), room) : [clipped(this.cellsOf(this.lines[row]), room)];
      if (out.length + parts.length > rows - 1 && row > this.top) break;
      if (row === this.row) {
        // In normal mode the cursor stands on the last cell of a tab.
        const col = widthOf(this.here.slice(0, this.col), tab), end = this.here[this.col] === '\t' && this.mode !== 'insert' ? cells('\t', col, tab) - 1 : 0;
        cursor = [Math.min(rows - 2, out.length + (this.options.wrap ? Math.floor((col + end) / room) : 0)), gutter + (this.options.wrap ? (col + end) % room : Math.min(room - 1, col + end))];
        if (this.options.wrap && cursor[0] >= out.length + parts.length) parts.push('');
      }
      parts.forEach((part, i) => out.push((gutter ? i || this.empty ? ' '.repeat(gutter).slice(0, i || !this.empty ? gutter : 0) || `${'1'.padStart(gutter - 1)} ` : `${number.padStart(gutter - 1)} ` : '') + painted(part, lit.map(([from, to]) => [from - i * room, to - i * room]))));
    }
    const shown = row;
    while (out.length < rows - 1) out.push(row < this.lines.length ? '@' : '~');
    out.length = rows - 1;
    if (this.splash && rows >= 20) SPLASH.forEach((line, i) => { out[Math.floor((rows - 1 - SPLASH.length) / 2) + i] = `~${line ? `${' '.repeat(Math.max(0, Math.floor((cols - line.length) / 2) - 1))}${line}` : ''}`; });
    let status: string;
    if (this.mode === 'command') {
      status = this.prompt + this.cellsOf(this.line).replace(/\$$/, m => this.options.list ? '' : m);
      cursor = [rows - 1, Math.min(cols - 1, 1 + widthOf(this.line.slice(0, this.lineCol)))];
    } else {
      const waiting = this.keys.filter(key => key !== 'Enter').join('');
      if (this.mode === 'normal' && /[/?]/.test(waiting) && this.keys.length > 1 && /[/?]/.test(this.keys.find(key => '/?'.includes(key)) ?? '') && !/[fFtTr]./.test(waiting)) {
        // d/word: the pattern is typed on the last line.
        const at = this.keys.findIndex(key => '/?'.includes(key)), text = this.keys.slice(at).join('');
        return { lines: [...out, text], cursor: [rows - 1, widthOf(text)] };
      }
      const mode = this.mode === 'insert' && this.options.showmode ? this.ins?.replace ? '-- REPLACE --' : this.message.startsWith('W10') ? this.message : '-- INSERT --' : this.mode === 'visual' ? this.wholeLines ? '-- VISUAL LINE --' : '-- VISUAL --' : '';
      const left = clipped((mode ? `${mode}${this.macro ? `recording @${this.macro.name}` : ''}` : this.macro && !this.message ? `recording @${this.macro.name}` : this.message).split('\n')[0], cols - 1);
      const width = widthOf(left), at = cols - 18;
      const above = this.top, below = this.lines.length - shown;
      const place = below <= 0 ? above ? 'Bot' : 'All' : above ? `${Math.floor(above * 100 / (above + below))}%`.padStart(3) : 'Top';
      const bytes = byteLength(this.here.slice(0, this.col)) + 1, virtual = widthOf(this.here.slice(0, this.col), tab) + (this.here[this.col] === '\t' && this.mode !== 'insert' ? cells('\t', widthOf(this.here.slice(0, this.col), tab), tab) : 1);
      const position = `${this.empty ? 0 : this.row + 1},${this.here === '' ? this.mode === 'insert' ? '1' : '0-1' : bytes === virtual ? bytes : `${bytes}-${virtual}`}`;
      const pending = this.options.showcmd && width < at - 11 ? this.mode === 'visual' && !waiting ? ` ${this.selected()}` : clipped(waiting.length > 10 ? waiting.slice(-10) : waiting, 10) : '';
      status = this.options.ruler && width < at ? `${left}${' '.repeat(Math.max(0, at - 11 - width))}${width < at - 11 ? pending + ' '.repeat(Math.max(0, 11 - widthOf(pending))) : ' '.repeat(at - width)}${position.padEnd(13)} ${place}` : left;
    }
    return { lines: [...out, status], cursor };
  }
  // What stands out in a line: the selection, or with hlsearch what was looked for. From cell to cell.
  private lit(row: number): [number, number][] {
    const line = this.lines[row], cell = (col: number) => widthOf(line.slice(0, col), this.options.tabstop as number);
    if (this.mode === 'visual' && row >= Math.min(this.row, this.anchor.row) && row <= Math.max(this.row, this.anchor.row)) {
      const here = { row: this.row, col: this.col }, swap = here.row < this.anchor.row || (here.row === this.anchor.row && here.col < this.anchor.col), [a, b] = swap ? [here, this.anchor] : [this.anchor, here];
      return [[this.wholeLines || row > a.row ? 0 : cell(a.col), Math.max(1, this.wholeLines || row < b.row ? cell(line.length) : cell(b.col + (b.col < line.length ? size(line, b.col) : 0)))]];
    }
    if (!this.options.hlsearch || !this.pattern || this.quiet) return [];
    try { return [...line.matchAll(this.regex(this.pattern))].filter(hit => hit[0]).map(hit => [cell(hit.index), cell(hit.index + hit[0].length)]); } catch { return []; }
  }
  private selected() { return this.row !== this.anchor.row || this.wholeLines ? String(Math.abs(this.row - this.anchor.row) + 1) : String([...this.here.slice(Math.min(this.col, this.anchor.col), Math.max(this.col, this.anchor.col))].length + 1); }
}
const SPLASH = ['VIM - Vi IMproved', '', 'version 9.1.697', 'by Bram Moolenaar et al.', '', 'Vim is open source and freely distributable', '', 'type  :q<Enter>               to exit         ', 'type  :help<Enter>  or  <F1>  for on-line help'];
// A line cut into rows of the screen, and one cut off at its edge.
function wrapped(text: string, room: number): string[] {
  const out = [''];
  let width = 0;
  for (const c of text) { const n = wide(c.codePointAt(0)!) ? 2 : 1; if (width + n > room) { out.push(''); width = 0; } out[out.length - 1] += c; width += n; }
  return out;
}
// Part of a row in reverse video.
function painted(text: string, ranges: [number, number][]): string {
  if (!ranges.length) return text;
  let out = '', at = 0, on = false;
  for (const c of text || ' ') { const lit = ranges.some(([from, to]) => at >= from && at < to); if (lit !== on) { out += lit ? '\x1b[7m' : '\x1b[27m'; on = lit; } out += c; at += wide(c.codePointAt(0)!) ? 2 : 1; }
  return on ? `${out}\x1b[27m` : out;
}
const clipped = (text: string, room: number) => { let out = '', width = 0; for (const c of text) { width += wide(c.codePointAt(0)!) ? 2 : 1; if (width > room) break; out += c; } return out; };
// The replacement of :s, with & and \1 filled in. A \r makes a new line.
function expandTo(to: string, groups: (string | undefined)[]): string {
  let out = '', hold = '', once = '';
  const add = (text: string) => { if (!text) return; let t = hold === 'U' ? text.toUpperCase() : hold === 'L' ? text.toLowerCase() : text; if (once) { t = (once === 'u' ? t[0].toUpperCase() : t[0].toLowerCase()) + t.slice(1); once = ''; } out += t; };
  for (let i = 0; i < to.length; i++) {
    if (to[i] === '&') { add(groups[0] ?? ''); continue; }
    if (to[i] !== '\\' || i + 1 >= to.length) { add(to[i]); continue; }
    const c = to[++i];
    if (/\d/.test(c)) add(groups[Number(c)] ?? ''); else if (c === 'r') out += '\r'; else if (c === 'n') out += '\0'; else if (c === 't') out += '\t'; else if (c === 'U' || c === 'L') hold = c; else if (c === 'E' || c === 'e') hold = ''; else if (c === 'u' || c === 'l') once = c; else add(c);
  }
  return out;
}

// nano: the text, a bar of keys, and questions on the line above it.
const HELP = [['^G Help', '^O Write Out', '^W Where Is', '^K Cut', '^T Execute', '^C Location'], ['^X Exit', '^R Read File', '^\\ Replace', '^U Paste', '^J Justify', '^/ Go To Line']];
export class Nano implements Screen {
  lines: string[] = [''];
  row = 0; col = 0; top = 0;
  name: string;
  changed = false; done = false; saved = false;
  message = '';
  private files: Files;
  private readonly: boolean;
  private numbers: boolean;
  private version: string;
  private ask: { kind: 'save' | 'write' | 'find' | 'line' | 'replace' | 'with' | 'read' | 'over' | 'other'; text: string; leave?: boolean; from?: string } | null = null;
  private clip: string[] = [];
  private cutting = false;
  private want = 0;
  private last = '';
  private rows = 24;
  private undos: { lines: string[]; row: number; col: number }[] = [];
  private redos: { lines: string[]; row: number; col: number }[] = [];
  private typing = false;
  private shown = 0;

  constructor(files: Files, name = '', { line = 1, readonly = false, numbers = false, version = '7.2' } = {}) {
    this.files = files; this.name = name; this.readonly = readonly; this.numbers = numbers; this.version = version;
    if (!name) return;
    const got = files.load(name);
    if (got.kind === 'file') {
      const text = got.text.endsWith('\n') || !got.text ? got.text : `${got.text}\n`;
      this.lines = text.split('\n');
      const n = this.lines.length - 1;
      this.message = got.readonly ? `File '${name}' is unwritable` : `Read ${plural(n, 'line', 'lines')}`;
    } else this.message = got.kind === 'new' ? 'New File' : got.kind === 'dir' ? `"${name}" is a directory` : `Error reading ${name}: Permission denied`;
    if (got.kind === 'dir' || got.kind === 'denied') this.name = '';
    this.row = Math.max(0, Math.min(line - 1, this.lines.length - 1));
  }
  private keep(typing = false) { if (!(typing && this.typing)) { this.undos.push({ lines: [...this.lines], row: this.row, col: this.col }); this.redos = []; } this.typing = typing; this.changed = true; }
  private get text() { const { lines } = this; return lines.length === 1 && !lines[0] ? '' : lines.join('\n') + (lines.at(-1) ? '\n' : ''); }
  private write(name: string): boolean {
    const error = this.files.save(name, this.text, { append: false, force: false });
    if (error) { this.message = `Error writing ${name}: ${/E212/.test(error) ? 'Permission denied' : error}`; return false; }
    const n = this.text.split('\n').length - 1;
    if (this.lines.at(-1)) this.lines.push('');
    this.name = name; this.changed = false; this.saved = true; this.message = `Wrote ${plural(n, 'line', 'lines')}`;
    return true;
  }
  // Writes to a name, asking first when another file has it.
  private store(name: string, leave = false) {
    this.ask = null;
    if (name !== this.name && this.files.load(name).kind === 'file') this.ask = { kind: 'over', text: name, leave };
    else if (this.write(name) && leave) this.done = true;
  }
  private seek(text: string) {
    this.last = text;
    const total = this.lines.length;
    for (let i = 0; i <= total; i++) {
      const row = (this.row + i) % total, line = this.lines[row].toLowerCase();
      const at = line.indexOf(text.toLowerCase(), i === 0 ? this.col + 1 : 0);
      if (at < 0 || (i === total && at > this.col)) continue;
      this.message = this.row + i >= total ? 'Search Wrapped' : '';
      if (i === total && at === this.col) this.message = 'This is the only occurrence';
      this.row = row; this.col = at;
      return true;
    }
    this.message = `"${text}" not found`;
    return false;
  }
  key(raw: string) {
    const key = keyName(raw);
    if (this.ask) { this.answer(key); return; }
    // A message stays for a while as one types on.
    if (++this.shown > 20 || !(typed(key) || ['Enter', 'Backspace', 'Tab', 'Up', 'Down', 'Left', 'Right', 'Home', 'End', 'PageUp', 'PageDown'].includes(key))) this.message = '';
    if (!this.message) this.shown = 0;
    const line = this.lines[this.row], last = this.lines.length - 1;
    const cutting = this.cutting;
    this.cutting = false;
    const set = (text: string, col: number) => { this.lines[this.row] = text; this.col = col; };
    const vertical = (by: number) => { this.row = Math.max(0, Math.min(last, this.row + by)); const to = this.lines[this.row]; let at = 0, col = 0; while (col < to.length && at + cells(to[col], at, 8) <= this.want) at += cells(to[col++], at, 8); this.col = col; };
    if (key === 'C-x') { if (this.changed && !this.readonly) this.ask = { kind: 'save', text: '' }; else this.done = true; return; }
    if (key === 'C-o' || key === 'C-s') { if (key === 'C-s' && this.name) this.write(this.name); else this.ask = { kind: 'write', text: this.name }; return; }
    if (key === 'C-w' || key === 'F6') { this.ask = { kind: 'find', text: '' }; return; }
    if (key === 'C-\\' || key === 'C-|') { this.ask = { kind: 'replace', text: '' }; return; }
    if (key === 'C-_' || key === 'C-/' || key === '\u001f') { this.ask = { kind: 'line', text: '' }; return; }
    if (key === 'C-r') { this.ask = { kind: 'read', text: '' }; return; }
    if (key === 'C-c') { const n = this.lines.length, chars = [...this.lines.join('\n')].length, before = [...this.lines.slice(0, this.row).map(l => `${l}\n`).join('') + line.slice(0, this.col)].length, width = widthOf(line) + 1, at = widthOf(line.slice(0, this.col)) + 1; const pc = (a: number, b: number) => `${b ? Math.floor(a * 100 / b) : 0}%`; const digits = (total: number) => Math.max(2, String(total).length); this.message = `line ${String(this.row + 1).padStart(digits(n))}/${n} (${pc(this.row + 1, n).padStart(3)}), col ${String(at).padStart(2)}/${String(width).padStart(2)} (${pc(at, width).padStart(4)}), char ${String(before).padStart(digits(chars))}/${chars} (${pc(before, chars).padStart(3)})`; return; }
    if (key === 'C-g' || key === 'F1') { this.message = '^O と Enter で保存、^X で終わります（^ は Ctrl のことです）'; return; }
    if (key === 'C-j' || key === 'C-t') { this.message = 'この操作は練習用の環境では使えません'; return; }
    const page = (by: number) => { const step = by * Math.max(1, this.rows - 6), top = this.top; if (by < 0 && !top) this.row = 0; vertical(this.row === 0 && by < 0 ? 0 : step); this.top = Math.max(0, Math.min(last, top + step)); };
    const moves: Record<string, () => void> = { Up: () => vertical(-1), 'C-p': () => vertical(-1), Down: () => vertical(1), 'C-n': () => vertical(1), PageUp: () => page(-1), 'C-y': () => page(-1), PageDown: () => page(1), 'C-v': () => page(1) };
    if (moves[key]) { this.typing = false; moves[key](); return; }
    if (key === 'Left' || key === 'C-b') { if (this.col > 0) this.col = back(line, this.col); else if (this.row > 0) this.col = this.lines[--this.row].length; this.typing = false; } else if (key === 'Right' || key === 'C-f') { if (this.col < line.length) this.col += size(line, this.col); else if (this.row < last) { this.row++; this.col = 0; } this.typing = false; } else if (key === 'Home' || key === 'C-a') { this.col = 0; this.typing = false; } else if (key === 'End' || key === 'C-e') { this.col = line.length; this.typing = false; } else if (key === 'M-u' || key === 'M-e') {
      const from = key === 'M-u' ? this.undos : this.redos, to = key === 'M-u' ? this.redos : this.undos, state = from.pop();
      if (!state) { this.message = key === 'M-u' ? 'Nothing to undo' : 'Nothing to redo'; return; }
      to.push({ lines: this.lines, row: this.row, col: this.col }); ({ lines: this.lines, row: this.row, col: this.col } = state); this.typing = false; this.changed = this.undos.length > 0;
    } else if (this.readonly) { this.message = 'Key is invalid in view mode'; } else if (key === 'Enter') { this.keep(); this.lines.splice(this.row, 1, line.slice(0, this.col), line.slice(this.col)); this.row++; this.col = 0; } else if (key === 'Backspace') { if (!this.row && !this.col) return; this.keep(true); if (this.col > 0) { const to = back(line, this.col); set(line.slice(0, to) + line.slice(this.col), to); } else { const before = this.lines[this.row - 1]; this.lines.splice(this.row - 1, 2, before + line); this.row--; this.col = before.length; } } else if (key === 'Delete' || key === 'C-d') { if (this.col >= line.length && this.row === last) return; this.keep(true); if (this.col < line.length) set(line.slice(0, this.col) + line.slice(this.col + size(line, this.col)), this.col); else this.lines.splice(this.row, 2, line + this.lines[this.row + 1]); } else if (key === 'C-k') {
      if (this.row === last && !line) { this.message = 'Nothing was cut'; return; }
      this.keep(); this.clip = cutting ? [...this.clip, line] : [line]; this.cutting = true;
      this.lines.splice(this.row, 1); if (!this.lines.length || this.row >= this.lines.length) this.lines.push(''); this.col = 0;
    } else if (key === 'M-6') { this.clip = [line]; if (this.row < last) this.row++; this.col = 0; } else if (key === 'C-u') { if (!this.clip.length) { this.message = 'Cutbuffer is empty'; return; } this.keep(); this.lines.splice(this.row, 1, line.slice(0, this.col) + this.clip[0], ...this.clip.slice(1), line.slice(this.col)); this.row += this.clip.length; this.col = 0; } else if (typed(key) || key === 'Tab') { this.keep(true); const text = key === 'Tab' ? '\t' : key; set(line.slice(0, this.col) + text + line.slice(this.col), this.col + text.length); if (this.row === this.lines.length - 1) this.lines.push(''); } else return;
    this.want = widthOf(this.lines[this.row].slice(0, this.col));
  }
  private answer(key: string) {
    const ask = this.ask!;
    if (key === 'C-c' || key === 'Esc') { this.ask = null; this.message = 'Cancelled'; return; }
    if (ask.kind === 'save') { const k = key.toLowerCase(); if (k === 'n') { this.ask = null; this.done = true; } else if (k === 'y') this.ask = { kind: 'write', text: this.name, leave: true }; return; }
    if (ask.kind === 'other') { const k = key.toLowerCase(); if (k === 'y') this.store(ask.text, ask.leave); else if (k === 'n') this.ask = { kind: 'write', text: ask.text, leave: ask.leave }; return; }
    if (ask.kind === 'over') { const k = key.toLowerCase(); if (k === 'y') { this.ask = null; if (this.write(ask.text) && ask.leave) this.done = true; } else if (k === 'n') this.ask = { kind: 'write', text: ask.text, leave: ask.leave }; return; }
    if (key === 'Backspace') { ask.text = ask.text.slice(0, -1); return; }
    if (key === 'C-u' || key === 'C-k') { ask.text = ''; return; }
    if (ask.kind === 'find' && key === 'C-t') { this.ask = { kind: 'line', text: '' }; return; }
    if (ask.kind === 'find' && key === 'C-r') { this.ask = { kind: 'replace', text: ask.text }; return; }
    if (key !== 'Enter') { if (typed(key)) ask.text += key; return; }
    this.ask = null; this.message = '';
    const { text } = ask;
    if (ask.kind === 'write') { if (!text) { this.message = 'Cancelled'; return; } if (this.name && text !== this.name) this.ask = { kind: 'other', text, leave: ask.leave }; else this.store(text, ask.leave); } else if (ask.kind === 'find') { if (text || this.last) this.seek(text || this.last); else this.message = 'Cancelled'; } else if (ask.kind === 'line') { const n = Number(text.split(',')[0]); if (!Number.isInteger(n) || !text) { this.message = 'Invalid line or column number'; return; } this.row = Math.max(0, Math.min(this.lines.length - 1, (n < 0 ? this.lines.length + n : n - 1))); this.col = 0; } else if (ask.kind === 'replace') { if (text) this.ask = { kind: 'with', text: '', from: text }; else this.message = 'Cancelled'; } else if (ask.kind === 'with') {
      let n = 0;
      const re = new RegExp(ask.from!.replace(/[\\^$.*+?()[\]{}|]/g, '\\$&'), 'gi');
      this.keep();
      this.lines = this.lines.map(line => line.replace(re, () => { n++; return text; }));
      this.col = Math.min(this.col, this.lines[this.row].length); this.message = n ? `Replaced ${plural(n, 'occurrence', 'occurrences')}` : `"${ask.from}" not found`;
    } else if (ask.kind === 'read') {
      const got = this.files.load(text);
      if (got.kind !== 'file') { this.message = got.kind === 'new' ? `File "${text}" not found` : got.kind === 'dir' ? `"${text}" is a directory` : `Error reading ${text}: Permission denied`; return; }
      this.keep();
      const add = got.text.split('\n'), line = this.lines[this.row], n = got.text.replace(/\n$/, '').split('\n').length;
      add[0] = line.slice(0, this.col) + add[0]; const col = add.at(-1)!.length; add[add.length - 1] += line.slice(this.col);
      this.lines.splice(this.row, 1, ...add); this.row += add.length - 1; this.col = col; this.message = `Read ${plural(n, 'line', 'lines')}`;
    }
    this.want = widthOf(this.lines[this.row].slice(0, this.col));
  }
  view(rows: number, cols: number): { lines: string[]; cursor?: [number, number] } {
    this.rows = rows;
    const height = rows - 4;
    if (this.row < this.top || this.row >= this.top + height) this.top = Math.max(0, this.row - Math.floor(height / 2));
    const gutter = this.numbers ? String(this.lines.length).length + 1 : 0, room = cols - gutter;
    const left = `  GNU nano ${this.version}`, title = this.name || 'New Buffer';
    const mid = Math.max(left.length + 1, Math.ceil((cols + 4 - widthOf(title)) / 2));
    const head = `${left}${' '.repeat(mid - left.length)}${title}${this.changed ? ' *' : ''}`;
    const shown = (line: string) => { let out = '', at = 0; for (const c of line) { const n = cells(c, at, 8); out += c === '\t' ? ' '.repeat(n) : c; at += n; } return out; };
    const at = widthOf(this.lines[this.row].slice(0, this.col));
    // A line too long for the screen slides sideways under the cursor.
    const slide = at >= room - 1 ? Math.floor(at / (room - 8)) * (room - 8) : 0;
    const body = Array.from({ length: height }, (_, i) => { const n = this.top + i, line = this.lines[n]; if (line === undefined) return ''; const text = shown(line), part = n === this.row && slide ? `<${text.slice(slide + 1)}` : text; return (gutter ? `${String(n + 1).padStart(gutter - 1)} ` : '') + (widthOf(part) > room ? `${clipped(part, room - 1)}>` : part); });
    const bar = (keys: string[][]) => keys.map(row => row.map((k, i) => i === row.length - 1 ? k : k.padEnd(13)).join('').trimEnd());
    let line = this.message ? `${' '.repeat(Math.max(0, Math.floor((cols - widthOf(this.message) - 4) / 2)))}[ ${this.message} ]` : '', keys = bar(HELP);
    let cursor: [number, number] = [1 + this.row - this.top, gutter + at - slide];
    if (this.ask) {
      const { kind, text } = this.ask;
      const label = { save: 'Save modified buffer? ', write: 'File Name to Write: ', find: `Search${this.last ? ` [${this.last}]` : ''}: `, line: 'Enter line number, column number: ', replace: `Search (to replace)${this.last ? ` [${this.last}]` : ''}: `, with: 'Replace with: ', read: 'File to insert [from ./]: ', over: `File "${text}" exists; OVERWRITE? `, other: 'Save file under DIFFERENT NAME? ' }[kind];
      const yesNo = kind === 'save' || kind === 'over' || kind === 'other';
      line = yesNo ? label : label + text;
      keys = yesNo ? [' Y Yes', ' N No           ^C Cancel'] : kind === 'write' ? ['^G Help             M-D DOS Format      M-A Append          M-B Backup File', '^C Cancel           M-M Mac Format      M-P Prepend         ^T Browse'] : kind === 'find' ? ['^G Help         M-C Case Sens   M-B Backwards   ^P Older        ^T Go To Line', '^C Cancel       M-R Reg.exp.    ^R Replace      ^N Newer'] : kind === 'read' ? ['^G Help                   M-F New Buffer            ^X Execute Command', '^C Cancel                 M-N No Conversion         ^T Browse'] : ['^G Help', '^C Cancel'];
      cursor = [rows - 3, Math.min(cols - 1, widthOf(line))];
    }
    return { lines: [head, ...body, line, ...keys.map(text => clipped(text, cols))], cursor };
  }
}

// The shell's side: files as the user may read and write them.
const filesOf = (ctx: Ctx): Files => {
  const { m, sh } = ctx, { fs } = m, { cred, cwd } = sh;
  const home = (name: string) => name.replace(/^~(?=\/|$)/, sh.get('HOME') ?? '~');
  // ~/.viminfo: only the part about where each file was left, the newest first.
  const info = `${sh.get('HOME') ?? ''}/.viminfo`, named = (name: string) => { const path = sh.path(home(name)), at = `${sh.get('HOME')}/`; return path.startsWith(at) ? `~/${path.slice(at.length)}` : path; };
  const left = (): [string, At, number][] => { try { return [...fs.read(info, cred, '/').matchAll(/^> (.*)\n\t\*\t(\d+)\t0\n\t"\t(\d+)\t(\d+)/gm)].map(m => [m[1], { row: Number(m[3]) - 1, col: Number(m[4]) }, Number(m[2])]); } catch (error) { if (error instanceof FsError) return []; throw error; } };
  return {
    recall: name => left().find(([path]) => path === named(name))?.[1] ?? null,
    remember(name, at) {
      const path = named(name), text = [[path, at, Math.floor(m.now() / 1000)] as [string, At, number], ...left().filter(([other]) => other !== path)].slice(0, 100).map(([one, { row, col }, time]) => `\n> ${one}\n\t*\t${time}\t0\n\t"\t${row + 1}\t${col}\n`).join('');
      try { fs.write(info, `# This viminfo file was generated by Vim 9.1.\n# You may edit it if you're careful!\n\n# Viminfo version\n|1,4\n\n# Value of 'encoding' when this file was written\n*encoding=utf-8\n\n\n# History of marks within files (newest to oldest):\n${text}`, cred, '/', { mode: 0o600 }); } catch (error) { if (!(error instanceof FsError)) throw error; }
    },
    now: () => m.now(),
    load(name) {
      try {
        const { node } = fs.resolve(home(name), cred, cwd);
        if (node.type === 'd') return { kind: 'dir' };
        if (!fs.can(node, 4, cred)) return { kind: 'denied' };
        return { kind: 'file', text: fs.text(node), readonly: !(node.mode & 0o222) || !fs.can(node, 2, cred) };
      } catch (error) { if (!(error instanceof FsError)) throw error; const at = home(name).lastIndexOf('/'); return { kind: error.code === 'EACCES' ? 'denied' : 'new', lost: at > 0 && !fs.has(home(name).slice(0, at), cred, cwd) }; }
    },
    save(name, text, { append, force }) {
      const path = home(name);
      try { fs.write(path, text, cred, cwd, { append, mode: 0o666 & ~sh.umask }); return ''; } catch (error) {
        if (!(error instanceof FsError)) throw error;
        const node = fs.has(path, cred, cwd);
        if (error.code === 'EISDIR') return 'is a directory';
        // :w! gets past the file's own mode when it is the user's, or puts a new file in its place.
        if (force && error.code === 'EACCES' && node?.type === 'f') {
          if (node.uid === cred.uid) { const { mode } = node; node.mode |= 0o200; try { fs.write(path, text, cred, cwd, { append }); } finally { node.mode = mode; } return ''; }
          try { const old = append ? fs.text(node) : ''; fs.unlink(path, cred, cwd); fs.write(path, old + text, cred, cwd, { mode: node.mode & 0o777 }); return ''; } catch { return "E212: Can't open file for writing"; }
        }
        return "E212: Can't open file for writing";
      }
    },
  };
};

async function vim(ctx: Ctx, args: string[]): Promise<number> {
  const commands: string[] = [], names: string[] = [];
  let readonly = ctx.name === 'view';
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') { names.push(...args.slice(i + 1)); break; }
    if (arg === '--version') { ctx.out('VIM - Vi IMproved 9.1 (2024 Jan 02)\n'); return 0; }
    if (arg === '--help' || arg === '-h') { ctx.out('VIM - Vi IMproved 9.1 (2024 Jan 02)\n\nUsage: vim [arguments] [file ..]       edit specified file(s)\n\nArguments:\n   -R\t\t\tReadonly mode (like "view")\n   +\t\t\tStart at end of file\n   +<lnum>\t\tStart at line <lnum>\n   -c <command>\t\tExecute <command> after loading the first file\n'); return 0; }
    if (arg === '+') commands.push('$'); else if (arg.startsWith('+')) commands.push(arg.slice(1)); else if (arg === '-c' || arg === '--cmd') commands.push(args[++i] ?? ''); else if (arg === '-R') readonly = true; else if (/^-[nNbvEyZ]$/.test(arg)) continue; else if (arg === '-u' || arg === '-i' || arg === '-T') i++; else if (/^-[oOp]\d*$/.test(arg) || arg === '-d' || arg === '-r' || arg === '-L' || arg === '-e' || arg === '-s' || arg === '-S' || arg === '-t' || arg === '-x') { ctx.err(`${ctx.name}: ${arg}: このオプションは練習用の環境では使えません\n`); return 2; } else if (arg.startsWith('-') && arg.length > 1) { ctx.err(`VIM - Vi IMproved 9.1 (2024 Jan 02, compiled Dec 16 2026 01:39:52)\nUnknown option argument: "${arg}"\nMore info with: "vim -h"\n`); return 1; } else names.push(arg);
  }
  if (!ctx.outTty) ctx.err('Vim: Warning: Output is not to a terminal\n');
  const files = filesOf(ctx), own = files.load('~/.vimrc');
  const app = new Vim(files, names, { readonly, commands, rc: own.kind === 'file' ? own.text : null });
  if (!app.done) await ctx.sh.host.screen(app);
  if (own.kind !== 'file' || !/viminfo=\s/.test(`${own.text} `)) app.keepPlace();
  return app.status;
}
async function nano(ctx: Ctx, args: string[]): Promise<number> {
  const names: string[] = [];
  let line = 1, readonly = false, numbers = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (/^\+\d/.test(arg)) line = Number(/\d+/.exec(arg)![0]); else if (arg === '-V' || arg === '--version') { ctx.out(` GNU nano, version ${ctx.m.distro === 'ubuntu' ? '7.2' : '5.6.1'}\n`); return 0; } else if (arg === '-v' || arg === '--view') readonly = true; else if (arg === '-l' || arg === '--linenumbers') numbers = true; else if (arg === '-T' || arg === '--tabsize') i++; else if (/^-[ABEHLNRSWaciknmqwx]$/.test(arg)) continue; else if (arg.startsWith('-') && arg !== '-') { ctx.err(`nano: ${arg}: このオプションは練習用の環境では使えません\n`); return 2; } else names.push(arg);
  }
  for (const name of names.length ? names : ['']) await ctx.sh.host.screen(new Nano(filesOf(ctx), name, { line, readonly, numbers, version: ctx.m.distro === 'ubuntu' ? '7.2' : '5.6.1' }));
  return 0;
}

// Opens the user's editor on a file, for commands that have one edited (visudo, crontab -e, systemctl edit). `cwd` and the
// user's rights are the shell's; `path` should be absolute. Tells whether the file was written.
export async function edit(ctx: Ctx, path: string): Promise<'saved' | 'quit'> {
  const editor = (ctx.sh.env('VISUAL') || ctx.sh.env('EDITOR') || 'vi').trim().split(/\s+/)[0].split('/').pop()!;
  const files = filesOf(ctx);
  const app = /^(nano|pico|rnano)$/.test(editor) ? new Nano(files, path, { version: ctx.m.distro === 'ubuntu' ? '7.2' : '5.6.1' }) : new Vim(files, [path]);
  await ctx.sh.host.screen(app);
  if (app instanceof Vim) app.keepPlace();
  return app.saved ? 'saved' : 'quit';
}
// The same for text that is not in a file yet: opens a copy in `dir`, and gives what was saved, or null when nothing was.
export async function editText(ctx: Ctx, text: string, name: string, dir = '/tmp'): Promise<string | null> {
  const { fs } = ctx.m, { cred } = ctx.sh, path = `${dir}/${name}`;
  fs.write(path, text, cred, '/', { mode: 0o600 });
  const how = await edit(ctx, path), now = fs.has(path, cred);
  const edited = how === 'saved' && now ? fs.text(now) : null;
  if (now) fs.unlink(path, cred);
  return edited;
}

programs({
  vi: vim, vim, view: vim, nano,
});
