// What people install to try apt out: sl, cowsay, figlet; and htop, ncdu, git, of which only a little is here.
import type { Process } from '../machine.ts';
import { cpuSeconds, CPU, cpuUse, memory, MEM_TOTAL } from '../hardware.ts';
import { signalProcess } from '../builtins.ts';
import { programs, type Ctx, type Screen } from '../shell.ts';
import { FsError, type Inode } from '../vfs.ts';
import { FONT } from './packages-figlet.ts';
import { unsupported } from './packages-model.ts';

// cowsay
const EYES: Record<string, [eyes: string, tongue?: string]> = { b: ['=='], d: ['xx', 'U '], g: ['$$'], p: ['@@'], s: ['**', 'U '], t: ['--'], w: ['OO'], y: ['..'] };
const COWS: Record<string, string> = {
  default: '        \\   ^__^\n         \\  (oo)\\_______\n            (__)\\       )\\/\\\n             TT ||----w |\n                ||     ||\n',
  tux: "   \\\n    \\\n        .--.\n       |o_o |\n       |:_/ |\n      //   \\ \\\n     (|     | )\n    /'\\_   _/`\\\n    \\___)=(___/\n\n",
};
// Words filled into lines shorter than `width`, a longer word broken.
function fill(text: string, width: number): string[] {
  const out: string[] = [];
  for (const paragraph of text.split(/\n(?:\s*\n)+/)) {
    let line = '';
    for (let word of paragraph.split(/\s+/).filter(Boolean)) {
      if (line && line.length + 1 + word.length < width) { line += ` ${word}`; continue; }
      if (line && word.length < width) { out.push(line); line = word; continue; }
      if (line) { out.push(line); line = ''; }
      while (word.length >= width) { out.push(word.slice(0, width - 1)); word = word.slice(width - 1); }
      line = word;
    }
    out.push(line);
  }
  return out;
}
async function cow(ctx: Ctx, args: string[]): Promise<number> {
  const thinks = ctx.name === 'cowthink' || /^(?:\S*\/)?cowthink\b/.test(ctx.sh.running?.args ?? '');
  let eyes = 'oo', tongue = '  ', width = 40, raw = false, file = 'default', i = 0;
  for (; i < args.length && /^-./.test(args[i]); i++) {
    const flag = args[i][1], value = () => args[i].slice(2) || (args[++i] ?? '');
    if (args[i] === '--') { i++; break; }
    if (flag === 'h') { ctx.out(`cow{say,think} version 3.03, (c) 1999 Tony Monroe\nUsage: ${thinks ? 'cowthink' : 'cowsay'} [-bdgpstwy] [-h] [-e eyes] [-f cowfile] \n          [-l] [-n] [-T tongue] [-W wrapcolumn] [message]\n`); return 0; }
    if (flag === 'l') { ctx.out('Cow files in /usr/share/cowsay/cows:\ndefault tux\n（練習用に、この2つだけです）\n'); return 0; }
    if (flag === 'n') raw = true; else if (flag === 'e') eyes = value().slice(0, 2).padEnd(2); else if (flag === 'T') tongue = value().slice(0, 2).padEnd(2); else if (flag === 'W') width = Number(value()) || 40; else if (flag === 'f') file = value();
    else for (const c of args[i].slice(1)) if (EYES[c]) { eyes = EYES[c][0]; tongue = EYES[c][1] ?? tongue; } else return unsupported(ctx, `-${c}`);
  }
  if (!COWS[file]) { ctx.err(`${thinks ? 'cowthink' : 'cowsay'}: Could not find ${file} cowfile!\n`); return 2; }
  const words = args.slice(i), text = words.length ? words.join(' ') : await ctx.in.all();
  const lines = raw ? text.replace(/\n$/, '').replace(/\t/g, '        ').split('\n') : fill(text, width), wide = Math.max(...lines.map(line => line.length));
  const edge = (at: number): [string, string] => thinks ? ['(', ')'] : lines.length === 1 ? ['<', '>'] : at === 0 ? ['/', '\\'] : at === lines.length - 1 ? ['\\', '/'] : ['|', '|'];
  const body = COWS[file].replace('TT', () => tongue).replace('oo', () => eyes);
  ctx.out(` ${'_'.repeat(wide + 2)}\n${lines.map((line, at) => `${edge(at)[0]} ${line.padEnd(wide)} ${edge(at)[1]}\n`).join('')} ${'-'.repeat(wide + 2)}\n${(thinks ? body.replace(/^( *)\\/gm, (whole: string, space: string, at: number) => at < 30 ? `${space}o` : whole) : body)}`);
  return 0;
}

// figlet: each letter moved left until it touches, and the two characters that meet made one where its rules allow.
const PAIRS = ['[]', '{}', '()'], CLASSES = ['|', '/\\', '[]', '{}', '()', '<>'];
function meet(a: string, b: string): string | null {
  if (a === ' ') return b; if (b === ' ') return a;
  if (a === '$' || b === '$') return null;
  if (a === b) return a;
  if (a === '_' && '|/\\[]{}()<>'.includes(b)) return b;
  if (b === '_' && '|/\\[]{}()<>'.includes(a)) return a;
  const x = CLASSES.findIndex(one => one.includes(a)), y = CLASSES.findIndex(one => one.includes(b));
  if (x >= 0 && y >= 0 && x !== y) return x > y ? a : b;
  return PAIRS.includes(a + b) || PAIRS.includes(b + a) ? '|' : null;
}
function add(rows: string[], glyph: string[]): string[] {
  let most = Infinity;
  const width = glyph[0].length;
  rows.forEach((row, k) => {
    const left = row.trimEnd().length, right = glyph[k].length - glyph[k].trimStart().length;
    let room = row.length - left + right;
    const a = row[left - 1], b = glyph[k][right];
    if (a === undefined) { room = Math.min(room, row.length + right); } else if (b !== undefined && meet(a, b) !== null) room++;
    most = Math.min(most, room);
  });
  most = Math.max(0, Math.min(most, width));
  // What would stand left of the first column is blank, and goes.
  return rows.map((row, k) => { const from = Math.max(0, row.length - most); let out = row.slice(0, from); for (let i = 0; i < most; i++) { const at = row.length - most + i; if (at >= 0) out += meet(row[at], glyph[k][i]) ?? row[at]; } return out + glyph[k].slice(most); });
}
const draw = (text: string) => [...text].map(c => FONT[c.charCodeAt(0) - 32]?.split('@')).filter(glyph => glyph !== undefined).reduce(add, Array<string>(6).fill(''));
async function figlet(ctx: Ctx, args: string[]): Promise<number> {
  let width = 80, side = '', i = 0;
  for (; i < args.length && /^-./.test(args[i]); i++) {
    const c = args[i][1];
    if (args[i] === '--') { i++; break; }
    if (c === 'w') width = Number(args[i].slice(2) || args[++i]); else if (c === 'c' || c === 'r' || c === 'l') side = c; else if (c === 't') width = ctx.sh.host.columns;
    else if (c === 'f') { const font = args[i].slice(2) || (args[++i] ?? ''); if (font !== 'standard') { if (['slant', 'small', 'big', 'banner', 'block', 'bubble', 'digital', 'lean', 'mini', 'script', 'shadow', 'smscript', 'smshadow', 'smslant', 'term'].includes(font)) { ctx.err('練習用の環境にあるフォントは standard だけです\n'); return 2; } ctx.err(`figlet: ${font}: Unable to open font file\n`); return 1; } }
    else if ('DELNRSWXdmkopnsvxCI'.includes(c)) return unsupported(ctx, args[i]);
    else { ctx.err(`figlet: invalid option -- '${c}'\nUsage: figlet [ -cklnoprstvxDELNRSWX ] [ -d fontdirectory ]\n              [ -f fontfile ] [ -m smushmode ] [ -w outputwidth ]\n              [ -C controlfile ] [ -I infocode ] [ message ]\n`); return 1; }
  }
  const text = i < args.length ? args.slice(i).join(' ') : (await ctx.in.all()).replace(/\n$/, '');
  for (const paragraph of text.split('\n')) {
    const lines: string[] = [];
    let line = '';
    for (const word of paragraph.split(' ')) { const next = line ? `${line} ${word}` : word; if (line && draw(next)[0].length >= width) { lines.push(line); line = word; } else line = next; }
    for (const one of [...lines, line]) {
      const rows = draw(one).map(row => row.replace(/\$/g, ' ')), space = Math.max(0, width - 1 - rows[0].length);
      ctx.out(rows.map(row => `${' '.repeat(side === 'c' ? Math.floor((space + 1) / 2) : side === 'r' ? space : 0)}${row}\n`).join(''));
    }
  }
  return 0;
}

// sl: a train crosses the screen, and Ctrl+C does not stop it.
const TRAIN = [
  '      ====        ________                ___________ ',
  '  _D _|  |_______/        \\__I_I_____===__|_________| ',
  '   |(_)---  |   H\\________/ |   |        =|___ ___|   ',
  '   /     |  |   H  |  |     |   |         ||_| |_||   ',
  '  |      |  |   H  |__--------------------| [___] |   ',
  '  | ________|___H__/__|_____/[][]~\\_______|       |   ',
  '  |/ |   |-----------I_____I [][] []  D   |=======|__ ',
];
const WHEELS = [
  ['__/ =| o |=-~~\\  /~~\\  /~~\\  /~~\\ ____Y___________|__ ', ' |/-=|___|=    ||    ||    ||    |_____/~\\___/        ', '  \\_/      \\O=====O=====O=====O_/      \\_/            '],
  ['__/ =| o |=-O=====O=====O=====O \\ ____Y___________|__ ', ' |/-=|___|=    ||    ||    ||    |_____/~\\___/        ', '  \\_/      \\__/  \\__/  \\__/  \\__/      \\_/            '],
];
const SMOKE = ['                      (@@) (  ) (@)  ( )  @@    ()    @     O     @', '                 (   )', '             (@@@@)', '          (    )', '        (@@@)'];
class Train implements Screen {
  done = false; live = true; began: number; ctx: Ctx; step = 0;
  constructor(ctx: Ctx) { this.ctx = ctx; this.began = ctx.m.now(); }
  key() { /* it goes on */ }
  view(rows: number, cols: number): { lines: string[] } {
    const passed = Math.floor((this.ctx.m.now() - this.began) / 1000) * 14, left = cols - 14 - Math.max(passed, this.step), body = [...SMOKE, ...TRAIN, ...WHEELS[(left / 14 & 1) || 0]];
    if (left < -60) { this.done = true; return { lines: [] }; }
    const top = Math.max(0, Math.floor((rows - body.length) / 2));
    return { lines: [...Array<string>(top).fill(''), ...body.map(line => (left >= 0 ? ' '.repeat(left) + line : line.slice(-left)).slice(0, cols))] };
  }
}

// htop: the machine above, the processes below.
class Htop implements Screen {
  done = false; live = true; ctx: Ctx; at = 0; from = 0; sort: 'cpu' | 'rss' | 'pid' | 'time' = 'cpu'; tree = false; find = ''; typing: '' | 'F3' | 'F4' = ''; filter = ''; asking = false; note = '';
  constructor(ctx: Ctx) { this.ctx = ctx; }
  list(): { p: Process; lead: string }[] {
    const { m } = this.ctx, all = [...m.procs.values()].filter(p => p.ppid !== 2 && p.pid !== 2 && (!this.filter || p.args.toLowerCase().includes(this.filter.toLowerCase())));
    const value = (p: Process) => this.sort === 'pid' ? -p.pid : this.sort === 'rss' ? p.rss : this.sort === 'time' ? cpuSeconds(m, p) : p.cpu;
    if (!this.tree) return all.sort((a, b) => value(b) - value(a) || a.pid - b.pid).map(p => ({ p, lead: '' }));
    const out: { p: Process; lead: string }[] = [], under = (pid: number, lead: string) => { const kids = all.filter(p => p.ppid === pid).sort((a, b) => a.pid - b.pid); kids.forEach((p, k) => { const last = k === kids.length - 1; out.push({ p, lead: pid === 0 ? '' : `${lead}${last ? '└─ ' : '├─ '}` }); under(p.pid, pid === 0 ? '' : `${lead}${last ? '   ' : '│  '}`); }); };
    under(0, '');
    return out;
  }
  key(key: string) {
    const list = this.list();
    this.note = '';
    if (this.typing) {
      const now = this.typing === 'F3' ? this.find : this.filter, set = (text: string) => { if (this.typing === 'F3') { this.find = text; const hit = list.findIndex(({ p }) => p.args.toLowerCase().includes(text.toLowerCase())); if (text && hit >= 0) this.at = hit; } else { this.filter = text; this.at = 0; } };
      if (key === 'Enter') this.typing = ''; else if (key === 'Esc') { set(''); this.typing = ''; } else if (key === 'Backspace') set(now.slice(0, -1)); else if ([...key].length === 1) set(now + key);
      return;
    }
    if (this.asking) {
      this.asking = false;
      const p = list[this.at]?.p, { uid } = this.ctx.sh.cred;
      if (key === 'Enter' && p && p.pid > 1) { if (uid === 0 || p.uid === uid) signalProcess(this.ctx.sh, p.pid, 15); else this.note = `PID ${p.pid} に送る権限がありません`; }
      return;
    }
    switch (key) {
      case 'q': case 'F10': case 'C-c': this.done = true; return;
      case 'Up': this.at--; break; case 'Down': this.at++; break; case 'PageUp': this.at -= 15; break; case 'PageDown': this.at += 15; break; case 'Home': this.at = 0; break; case 'End': this.at = Infinity; break;
      case 'P': this.sort = 'cpu'; break; case 'M': this.sort = 'rss'; break; case 'T': this.sort = 'time'; break; case 'N': this.sort = 'pid'; break;
      case 'F5': case 't': this.tree = !this.tree; break;
      case 'F3': case '/': this.typing = 'F3'; this.find = ''; break; case 'F4': case '\\': this.typing = 'F4'; break;
      case 'F9': case 'k': this.asking = true; break;
      case 'F6': case '>': this.sort = ({ cpu: 'rss', rss: 'time', time: 'pid', pid: 'cpu' } as const)[this.sort]; break;
      case 'F7': case 'F8': case ']': case '[': { const p = list[this.at]?.p, { uid } = this.ctx.sh.cred; if (p && (key === 'F7' || key === ']' ? uid === 0 : uid === 0 || p.uid === uid)) p.nice = Math.max(-20, Math.min(19, p.nice + (key === 'F7' || key === ']' ? -1 : 1))); break; }
    }
    this.at = Math.max(0, Math.min(list.length - 1, this.at));
  }
  view(rows: number, cols: number): { lines: string[] } {
    const { m } = this.ctx, mem = memory(m), use = cpuUse(m), list = this.list(), half = Math.floor(cols / 2) - 1, room = Math.max(1, rows - CPU.count - 5);
    const meter = (label: string, parts: [number, string][], text: string) => { const w = half - label.length - 2; let bar = '', used = 0; for (const [share, colour] of parts) { const n = Math.min(w - used, Math.round(w * share)); used += Math.max(0, n); bar += `${colour}${'|'.repeat(Math.max(0, n))}`; } const plain = Math.max(0, w - used - text.length); return used + text.length > w ? `\x1b[36m${label}\x1b[0m\x1b[1m[\x1b[0m\x1b[32m${'|'.repeat(w - text.length)}\x1b[0m${text}\x1b[1m]\x1b[0m` : `\x1b[36m${label}\x1b[0m\x1b[1m[\x1b[0m${bar}\x1b[0m${' '.repeat(plain)}${text}\x1b[1m]\x1b[0m`; };
    let busy = (use.us + use.sy) * CPU.count;
    const size = (kb: number) => kb >= 1048576 ? `${(kb / 1048576).toFixed(2)}G` : kb >= 1024 ? `${Math.round(kb / 1024)}M` : `${kb}K`;
    const left = [...Array.from({ length: CPU.count }, (_, k) => { const here = Math.min(100, busy); busy -= here; return meter(`${String(k).padStart(3)}`, [[here / 100, '\x1b[32m']], `${here.toFixed(1)}%`); }), meter('Mem', [[mem.used / mem.total, '\x1b[32m'], [mem.buffers / mem.total, '\x1b[34m'], [mem.cached / mem.total, '\x1b[33m']], `${size(mem.used)}/${size(mem.total)}`), meter('Swp', [[mem.swapTotal ? (mem.swapTotal - mem.swapFree) / mem.swapTotal : 0, '\x1b[31m']], `${size(mem.swapTotal - mem.swapFree)}/${size(mem.swapTotal)}`)];
    const up = Math.floor((m.now() - m.bootedAt) / 1000), clock = `${up >= 86400 ? `${Math.floor(up / 86400)} days, ` : ''}${[Math.floor(up / 3600) % 24, Math.floor(up / 60) % 60, up % 60].map(n => String(n).padStart(2, '0')).join(':')}`, running = list.filter(({ p }) => p.stat[0] === 'R').length;
    const right = [`Tasks: ${list.length}, ${running} running`, `Load average: ${(running * 0.6).toFixed(2)} ${(running * 0.35).toFixed(2)} ${(running * 0.2).toFixed(2)}`, `Uptime: ${clock}`];
    this.at = Math.max(0, Math.min(list.length - 1, this.at)); this.from = Math.max(0, Math.min(this.from, this.at)); if (this.at >= this.from + room) this.from = this.at - room + 1;
    const time = (p: Process) => { const s = cpuSeconds(m, p); return `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, '0')}`; };
    const line = ({ p, lead }: { p: Process; lead: string }) => `${String(p.pid).padStart(7)} ${m.userName(p.uid).slice(0, 10).padEnd(10)} ${String(20 + p.nice).padStart(3)} ${String(p.nice).padStart(3)} ${size(p.vsz).padStart(5)} ${size(p.rss).padStart(5)} ${size(Math.round(p.rss * 0.7)).padStart(5)} ${p.stat[0]} ${p.cpu.toFixed(1).padStart(5)} ${(p.rss * 100 / MEM_TOTAL).toFixed(1).padStart(4)} ${time(p).padStart(8)} ${lead}${p.args}`;
    const keys = [['F1', 'Help'], ['F2', 'Setup'], ['F3', 'Search'], ['F4', 'Filter'], ['F5', this.tree ? 'List' : 'Tree'], ['F6', 'SortBy'], ['F7', 'Nice -'], ['F8', 'Nice +'], ['F9', 'Kill'], ['F10', 'Quit']].map(([key, name]) => `${key}\x1b[30;46m${name.padEnd(6)}\x1b[0m`).join('');
    const foot = this.typing ? `${this.typing === 'F3' ? 'Search' : 'Filter'}: ${this.typing === 'F3' ? this.find : this.filter}` : this.asking ? `Send 15 SIGTERM to PID ${list[this.at]?.p.pid}?  Enter: Send   Esc: Cancel` : this.note || keys;
    return { lines: [...left.map((text, k) => `${text}  ${right[k - left.length + 3] ?? ''}`), '', `\x1b[30;42m${'    PID USER       PRI  NI  VIRT   RES   SHR S  CPU% MEM%   TIME+  Command'.padEnd(cols)}\x1b[0m`, ...list.slice(this.from, this.from + room).map((row, k) => { const text = line(row).slice(0, cols); return this.from + k === this.at ? `\x1b[30;46m${text.padEnd(cols)}\x1b[0m` : text; }), ...Array<string>(Math.max(0, room - list.length)).fill(''), foot] };
  }
}

// ncdu: what each directory holds, the largest first.
interface Entry { name: string; size: number; items: number; dir: boolean; path: string }
class Ncdu implements Screen {
  done = false; ctx: Ctx; top: string; path: string; at = 0; from = 0; list: Entry[] = []; asking = false; note = '';
  constructor(ctx: Ctx, path: string) { this.ctx = ctx; this.top = this.path = path; this.read(); }
  sum(node: Inode, path: string): [size: number, items: number] {
    const { m, sh } = this.ctx;
    let size = node.type === 'd' ? 4096 : Math.ceil(m.fs.sizeOf(node) / 4096) * 4096, items = 0;
    if (node.type !== 'd' || ['/proc', '/sys'].includes(path) || !m.fs.has(`${path}/.`, sh.cred)) return [size, 0];
    for (const name of node.entries!.keys()) { if (name === '.' || name === '..') continue; const full = `${path === '/' ? '' : path}/${name}`, child = m.fs.has(full, undefined, '/', false); if (!child) continue; const [more, count] = this.sum(child, full); size += more; items += count + 1; }
    return [size, items];
  }
  read() {
    const { m } = this.ctx, node = m.fs.has(this.path);
    this.list = node?.type === 'd' ? [...node.entries!.keys()].filter(name => name !== '.' && name !== '..').flatMap(name => { const path = `${this.path === '/' ? '' : this.path}/${name}`, child = m.fs.has(path, undefined, '/', false); if (!child) return []; const [size, items] = this.sum(child, path); return [{ name, size, items, dir: child.type === 'd', path }]; }).sort((a, b) => b.size - a.size || (a.name < b.name ? -1 : 1)) : [];
  }
  rows() { return this.path === this.top ? this.list : [{ name: '..', size: 0, items: 0, dir: true, path: this.path.slice(0, this.path.lastIndexOf('/')) || '/' }, ...this.list]; }
  go(path: string) { const from = this.path; this.path = path; this.read(); this.at = Math.max(0, this.rows().findIndex(entry => entry.path === from)); this.from = 0; }
  key(key: string) {
    const rows = this.rows(), here = rows[this.at];
    this.note = '';
    if (this.asking) {
      this.asking = false;
      if (key === 'y' || key === 'Enter') { try { this.erase(here.path); } catch (error) { if (!(error instanceof FsError)) throw error; this.note = error.message; } this.read(); this.at = Math.min(this.at, Math.max(0, this.rows().length - 1)); }
      return;
    }
    if (key === 'q' || key === 'C-c') { this.done = true; return; }
    if (key === 'Up' || key === 'k') this.at--; else if (key === 'Down' || key === 'j') this.at++; else if (key === 'PageDown') this.at += 15; else if (key === 'PageUp') this.at -= 15;
    else if ((key === 'Enter' || key === 'Right' || key === 'l') && here?.dir) { this.go(here.path); return; }
    else if ((key === 'Left' || key === 'h' || key === '<') && this.path !== this.top) { this.go(this.path.slice(0, this.path.lastIndexOf('/')) || '/'); return; }
    else if (key === 'd' && here && here.name !== '..') this.asking = true;
    this.at = Math.max(0, Math.min(rows.length - 1, this.at));
  }
  erase(path: string) {
    const { m, sh } = this.ctx, node = m.fs.has(path, sh.cred, '/', false);
    if (node?.type === 'd') { for (const name of [...node.entries!.keys()]) if (name !== '.' && name !== '..') this.erase(`${path}/${name}`); m.fs.rmdir(path, sh.cred); } else m.fs.unlink(path, sh.cred);
  }
  view(rows: number, cols: number): { lines: string[] } {
    const list = this.rows(), size = (n: number) => { let k = 0; while (n >= 1000 && k < 4) { n /= 1024; k++; } return `${n.toFixed(1).padStart(6)} ${['  B', 'KiB', 'MiB', 'GiB', 'TiB'][k]}`; }, most = Math.max(1, ...this.list.map(entry => entry.size)), room = rows - 3, all = this.list.reduce((n, entry) => n + entry.size, 4096), items = this.list.reduce((n, entry) => n + entry.items + 1, 0);
    if (this.at < this.from) this.from = this.at; if (this.at >= this.from + room) this.from = this.at - room + 1;
    const line = (entry: Entry) => entry.name === '..' ? `${' '.repeat(25)}/..` : `  ${size(entry.size)} [${'#'.repeat(Math.round(entry.size / most * 10)).padEnd(10)}] ${entry.dir ? '/' : ' '}${entry.name}`;
    const bar = (text: string) => `\x1b[7m${text.slice(0, cols).padEnd(cols)}\x1b[0m`;
    return { lines: [bar('ncdu 1.19 ~ Use the arrow keys to navigate, press ? for help'), `--- ${this.path} ${'-'.repeat(Math.max(0, cols - this.path.length - 5))}`, ...list.slice(this.from, this.from + room).map((entry, k) => { const text = line(entry).slice(0, cols); return this.from + k === this.at ? bar(text) : text; }), ...Array<string>(Math.max(0, room - list.length)).fill(''), bar(this.asking ? ` "${list[this.at].name}" を消しますか？  y: 消す  n: やめる` : this.note || ` Total disk usage: ${size(all)}   Apparent size: ${size(all)}   Items: ${items}`)] };
  }
}

const GIT = 'これは練習用の git で、できるのは git --version だけです。\n';
programs({
  cowsay: cow, cowthink: cow, figlet,
  async sl(ctx) {
    if (!ctx.outTty) return ctx.sh.wait(5).then(() => 0);
    const train = new Train(ctx);
    await ctx.sh.host.screen(train);
    return 0;
  },
  async htop(ctx, args) {
    if (args.includes('--version') || args.includes('-V')) { ctx.out('htop 3.3.0\n'); return 0; }
    if (args.length) { if (/^-?-?(h|help)$/.test(args[0])) { ctx.out('htop 3.3.0\n(C) 2004-2019 Hisham Muhammad. (C) 2020-2023 htop dev team.\nReleased under the GNU GPLv2+.\n（オプションの一覧は練習用に省いてあります）\n'); return 0; } return unsupported(ctx, args[0]); }
    if (!ctx.outTty) { ctx.err('Error opening terminal: unknown.\n'); return 1; }
    await ctx.sh.host.screen(new Htop(ctx));
    return 0;
  },
  async ncdu(ctx, args) {
    const { m, sh } = ctx, words = args.filter(arg => !arg.startsWith('-')), flag = args.find(arg => arg.startsWith('-') && arg !== '-x' && arg !== '-r');
    if (flag && /^(-v|-V|--version)$/.test(flag)) { ctx.out('ncdu 1.19\n'); return 0; }
    if (flag) return unsupported(ctx, flag);
    const path = sh.path(words[0] ?? '.'), node = m.fs.has(path, sh.cred);
    if (node?.type !== 'd') { ctx.err(`Error opening directory: ${node ? 'Not a directory' : 'No such file or directory'}\n`); return 1; }
    if (!ctx.outTty) { ctx.err('Error opening terminal: unknown.\n'); return 1; }
    await sh.host.screen(new Ncdu(ctx, path));
    return 0;
  },
  git(ctx, args) {
    const version = ctx.m.distro === 'ubuntu' ? '2.43.0' : '2.47.1';
    if (['--version', '-v', 'version'].includes(args[0])) { ctx.out(`git version ${version}\n`); return 0; }
    if (args[0] === 'status' || args[0] === 'log' || args[0] === 'diff') { ctx.err('fatal: not a git repository (or any of the parent directories): .git\n'); return 128; }
    ctx.err(GIT);
    return args.length ? 2 : 1;
  },
});
