// ls: names in columns, or a line each with -l.
import { collation } from './text-collate.ts';
import { options } from './text-lib.ts';
import { below, blockSize, canEnter, canList, child, curly, filePrograms, find, FsError, human, message, modeString, names, now, palette, q, shellQuote, textWidth, type Inode } from './files-lib.ts';
import { WORDS } from './files-help.ts';
import { Usage, type Ctx } from '../shell.ts';
import { globRegex } from '../expand.ts';
import { formatLocal } from '../zone.ts';
import type { NodeType } from '../vfs.ts';

const SPECS = ['a|all', 'A|almost-all', 'b|escape', 'B|ignore-backups', 'c', 'C', 'color=?', 'd|directory', 'f', 'F', 'classify=?', 'file-type', 'full-time', 'format=', 'g', 'group-directories-first', 'G|no-group',
  'h|human-readable', 'si', 'H|dereference-command-line', 'hide=', 'i|inode', 'I|ignore=', 'k|kibibytes', 'l', 'L|dereference', 'm', 'n|numeric-uid-gid', 'N|literal', 'o', 'p', 'q|hide-control-chars', 'Q|quote-name',
  'r|reverse', 'R|recursive', 's|size', 'S', 'sort=', 'time=', 'time-style=', 't', 'u', 'U', 'v', 'w|width=', 'x', 'X', '1', 'block-size=',
  '!Z|context', '!D|dired', '!T|tabsize=', '!show-control-chars', '!quoting-style=', '!indicator-style=', '!hyperlink=?', '!author', '!zero', '!dereference-command-line-symlink-to-dir'];

interface Entry { name: string; node: Inode | null; type: NodeType; target?: { type: NodeType; mode: number; name: string } | null }
const choice = (option: string, value: string, groups: string[][]) => new Usage(`ls: invalid argument ${curly(value)} for ${curly(option)}\nValid arguments are:\n${groups.map(group => `  - ${group.map(curly).join(', ')}\n`).join('')}Try 'ls --help' for more information.\n`, 1);
// a2 before a10.
export function versionOrder(a: string, b: string): number {
  const x = a.match(/\d+|\D+/g) ?? [], y = b.match(/\d+|\D+/g) ?? [];
  for (let i = 0; i < Math.min(x.length, y.length); i++) {
    if (/^\d/.test(x[i]) && /^\d/.test(y[i])) { const d = Number(x[i]) - Number(y[i]); if (d) return d; } else if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  }
  return x.length - y.length;
}

function ls(ctx: Ctx, args: string[]): number {
  const { m, sh } = ctx, { fs } = m;
  const opts = options(ctx, args, SPECS, { words: WORDS[ctx.name], usage: '[OPTION]... [FILE]...', does: 'List information about the FILEs (the current directory by default).', status: 2 });
  let format: 'long' | 'columns' | 'across' | 'commas' | 'one' = ctx.outTty ? 'columns' : 'one';
  let sort = '', time: 'mtime' | 'atime' | 'ctime' = 'mtime', timeSet = false, showAll = 0, color = false, classify = '', style = sh.env('TIME_STYLE') ?? 'locale';
  let quoting: 'shell' | 'literal' | 'c' | 'escape' = ctx.outTty ? 'shell' : 'literal';
  let width = ctx.outTty ? ctx.sh.host.columns : 80, unit = 0, base = 0, suffix = '', owner = true, group = true;
  const ignored: RegExp[] = [], hidden: RegExp[] = [];
  const auto = (option: string, value: string) => {
    if (['', 'always', 'yes', 'force'].includes(value)) return true;
    if (['never', 'no', 'none'].includes(value)) return false;
    if (['auto', 'tty', 'if-tty'].includes(value)) return ctx.outTty;
    throw choice(option, value, [['always', 'yes', 'force'], ['never', 'no', 'none'], ['auto', 'tty', 'if-tty']]);
  };
  for (const [key, value] of opts.list) {
    switch (key) {
      case 'a': showAll = 2; break; case 'A': showAll = 1; break;
      case 'f': showAll = 2; sort = 'none'; if (format === 'long') format = 'columns'; color = false; break;
      case 'b': quoting = 'escape'; break; case 'N': quoting = 'literal'; break; case 'Q': quoting = 'c'; break;
      case 'B': ignored.push(/~$/); break; case 'I': ignored.push(globRegex(value)); break; case 'hide': hidden.push(globRegex(value)); break;
      case 'C': format = 'columns'; break; case 'x': format = 'across'; break; case 'm': format = 'commas'; break; case '1': if (format !== 'long') format = 'one'; break;
      case 'l': format = 'long'; break; case 'g': format = 'long'; owner = false; break; case 'o': format = 'long'; group = false; break; case 'n': format = 'long'; break;
      case 'G': group = false; break; case 'full-time': format = 'long'; style = 'full-iso'; break;
      case 'format': { const f = ({ long: 'long', verbose: 'long', commas: 'commas', horizontal: 'across', across: 'across', vertical: 'columns', 'single-column': 'one' } as const)[value]; if (!f) throw choice('--format', value, [['verbose', 'long'], ['commas'], ['horizontal', 'across'], ['vertical'], ['single-column']]); format = f; break; }
      case 'color': color = auto('--color', value); break;
      case 'F': classify = '*/=@|'; break; case 'classify': if (auto('--classify', value)) classify = '*/=@|'; break; case 'p': classify = '/'; break; case 'file-type': classify = '/=@|'; break;
      case 'h': base = 1024; break; case 'si': base = 1000; break; case 'k': unit = 1024; base = 0; break;
      case 'block-size': { if (value === 'human-readable' || value === 'si') { base = value === 'si' ? 1000 : 1024; break; } const size = blockSize(value); if (!size) { ctx.fail(`invalid --block-size argument '${value}'`); return 2; } unit = size.size; suffix = size.suffix; base = 0; break; }
      case 'S': sort = 'size'; break; case 't': sort = 'time'; break; case 'U': sort = 'none'; break; case 'v': sort = 'version'; break; case 'X': sort = 'extension'; break;
      case 'sort': if (!['none', 'time', 'size', 'extension', 'version', 'width'].includes(value)) throw choice('--sort', value, [['none'], ['time'], ['size'], ['extension'], ['version'], ...(m.distro === 'ubuntu' ? [['width']] : [])]); sort = value; break;
      case 'u': time = 'atime'; timeSet = true; break; case 'c': time = 'ctime'; timeSet = true; break;
      case 'time': { const t = ({ atime: 'atime', access: 'atime', use: 'atime', ctime: 'ctime', status: 'ctime', mtime: 'mtime', modification: 'mtime' } as const)[value]; if (!t) throw choice('--time', value, [['atime', 'access', 'use'], ['ctime', 'status'], ...(m.distro === 'ubuntu' ? [['mtime', 'modification']] : []), ['birth', 'creation']]); time = t; timeSet = true; break; }
      case 'time-style': style = value; break;
      case 'w': if (!/^\d+$/.test(value)) { ctx.fail(`invalid line width: ${curly(value)}`); return 2; } width = Number(value) || 1e9; break;
    }
  }
  const long = format === 'long', numeric = opts.has('n');
  style = style.replace(/^posix-/, '');
  if (long && !style.startsWith('+') && !['full-iso', 'long-iso', 'iso', 'locale'].includes(style))
    throw new Usage(`ls: invalid argument ${curly(style)} for ${curly('time style')}\nValid arguments are:\n  - [posix-]full-iso\n  - [posix-]long-iso\n  - [posix-]iso\n  - [posix-]locale\n  - +FORMAT (e.g., +%H:%M) for a 'date'-style format\nTry 'ls --help' for more information.\n`, 2);
  sort ||= timeSet && !long ? 'time' : 'name';
  const reverse = opts.has('r') ? -1 : 1, blocksShown = opts.has('s'), inodes = opts.has('i'), deref = opts.has('L');
  const needNode = long || color || classify !== '' || blocksShown || inodes || sort === 'time' || sort === 'size' || opts.has('group-directories-first') || opts.has('R');
  const paint = palette(ctx);
  let status = 0, first = true;

  const quote = (name: string) => {
    if (quoting === 'shell') return shellQuote(name);
    if (quoting === 'c') return `"${name.replace(/["\\]/g, '\\$&').replace(/\n/g, '\\n').replace(/\t/g, '\\t').replace(/[\udc80-\udcff]/gu, c => `\\${(c.charCodeAt(0) & 255).toString(8)}`)}"`;
    if (quoting === 'escape') return name.replace(/[\\ ]/g, '\\$&').replace(/\n/g, '\\n').replace(/\t/g, '\\t');
    return ctx.outTty ? name.replace(/[\u0000-\u001f\u007f]/g, '?') : name;
  };
  // The first colour of a run is preceded by a reset.
  let started = false;
  const tint = (code: string, text: string) => { if (!color || !code) return text; const lead = started ? '' : '\u001b[0m'; started = true; return `${lead}\u001b[${code}m${text}\u001b[0m`; };
  const mark = (type: NodeType, mode: number) => { const c = type === 'd' ? '/' : type === 'l' ? '@' : type === 's' ? '=' : type === 'p' ? '|' : type === 'f' && mode & 0o111 ? '*' : ''; return c && classify.includes(c) ? c : ''; };
  const entryOf = (name: string, node: Inode, path: string): Entry => {
    let target: Entry['target'];
    if (node.type === 'l') { const to = fs.has(path, sh.cred, sh.cwd); target = to && { type: to.type, mode: to.mode, name: node.target! }; }
    return { name, node, type: node.type, target };
  };
  const named = (e: Entry) => tint(paint(e.name, { type: e.type, mode: e.node?.mode ?? 0 }, e.type === 'l' && !e.target), quote(e.name));
  // Unquoted names stand one column in when another in the list is quoted.
  const lead = (list: Entry[]) => { const quoted = quoting === 'shell' && (long || ((format === 'columns' || format === 'across') && width < 1e9)) && list.some(e => quote(e.name) !== e.name); return (e: Entry) => quoted && quote(e.name) === e.name ? ' ' : ''; };

  const sorted = (list: Entry[]): Entry[] => {
    if (sort === 'none') return list;
    const order = collation(ctx.m, ctx.sh), byName = (a: Entry, b: Entry) => order(a.name, b.name);
    const ext = (name: string) => { const at = name.lastIndexOf('.'); return at < 0 ? '' : name.slice(at); };
    const by = (a: Entry, b: Entry): number => {
      if (sort === 'time') return (b.node?.[time] ?? 0) - (a.node?.[time] ?? 0) || byName(a, b);
      if (sort === 'size') return (b.node ? fs.sizeOf(b.node) : 0) - (a.node ? fs.sizeOf(a.node) : 0) || byName(a, b);
      if (sort === 'version') return versionOrder(a.name, b.name) || byName(a, b);
      if (sort === 'width') return textWidth(quote(a.name)) - textWidth(quote(b.name)) || byName(a, b);
      if (sort === 'extension') { const x = ext(a.name), y = ext(b.name); return x < y ? -1 : x > y ? 1 : byName(a, b); }
      return byName(a, b);
    };
    const out = list.sort((a, b) => reverse * by(a, b));
    if (!opts.has('group-directories-first')) return out;
    const dir = (e: Entry) => e.type === 'd' || e.target?.type === 'd';
    return [...out.filter(dir), ...out.filter(e => !dir(e))];
  };

  const sizeText = (bytes: number) => base ? human(bytes, base) : unit > 1 && !opts.has('k') ? `${Math.ceil(bytes / unit)}${suffix}` : String(bytes);
  const blockText = (kib: number) => base ? human(kib * 1024, base) : `${Math.ceil(kib * 1024 / (unit || 1024))}${suffix}`;
  const stamp = (node: Inode) => {
    const at = node[time], f = (format_: string) => formatLocal(m, sh, at, format_);
    const age = now(ctx) - at, recent = age >= 0 && age < 31556952_000 / 2;
    if (style === 'full-iso') return f('%Y-%m-%d %H:%M:%S.%N %z');
    if (style === 'long-iso') return f('%Y-%m-%d %H:%M');
    if (style === 'iso') return f(recent ? '%m-%d %H:%M' : '%Y-%m-%d ');
    if (style.startsWith('+')) { const [old, fresh = old] = style.slice(1).split('\n'); return f(recent ? fresh : old); }
    return f(recent ? '%b %e %H:%M' : '%b %e  %Y');
  };

  // `also`: directories named beside the files, whose sizes count for the widths.
  const show = (list: Entry[], also: Entry[] = []) => {
    if (!list.length) return;
    const before = lead([...list, ...also]);
    const wide = (cells: string[]) => cells.reduce((n, cell) => Math.max(n, textWidth(cell)), 0);
    const ino = list.map(e => inodes ? e.node ? String(e.node.ino) : '?' : ''), blocks = list.map(e => blocksShown ? e.node ? blockText(fs.blocks(e.node)) : '?' : '');
    const inoWidth = wide(ino), blockWidth = wide(blocks);
    const front = (i: number, pad: boolean) => (inodes ? `${pad ? ino[i].padStart(inoWidth) : ino[i]} ` : '') + (blocksShown ? `${pad ? blocks[i].padStart(blockWidth) : blocks[i]} ` : '');
    if (long) {
      const user = (id: number) => numeric ? String(id) : m.userName(id), team = (id: number) => numeric ? String(id) : m.groupName(id);
      const cells = [...list, ...also].map(e => e.node ? {
        links: String(e.node.nlink), owner: user(e.node.uid), group: team(e.node.gid), major: e.node.rdev ? String(e.node.rdev[0]) : '', minor: e.node.rdev ? String(e.node.rdev[1]) : '', size: e.node.rdev ? '' : sizeText(fs.sizeOf(e.node)), time: stamp(e.node),
      } : { links: '?', owner: '?', group: '?', major: '', minor: '', size: '?', time: '?' });
      const w = { links: wide(cells.map(c => c.links)), owner: wide(cells.map(c => c.owner)), group: wide(cells.map(c => c.group)), major: wide(cells.map(c => c.major)), minor: wide(cells.map(c => c.minor)), time: Math.max(wide(cells.map(c => c.time)), list.every(e => e.node) ? 0 : 12) };
      const size = Math.max(wide(cells.map(c => c.size)), w.major ? w.major + 2 + w.minor : 0);
      // A number, for want of a name too, stands to the right.
      const id = (text: string, n: number) => /^\d+$/.test(text) ? text.padStart(n) : text + ' '.repeat(n - textWidth(text));
      // SELinux's label shows as a dot after the mode on AlmaLinux.
      const label = m.distro === 'rhel' ? '.' : '';
      list.forEach((e, i) => {
        const c = cells[i];
        let line = `${front(i, true)}${e.node ? modeString(e.node) + label : `${e.type === 'f' ? '-' : e.type}?????????`} ${c.links.padStart(w.links)} `;
        if (owner) line += `${id(c.owner, w.owner)} `;
        if (group) line += `${id(c.group, w.group)} `;
        line += `${(c.major ? `${c.major.padStart(size - 2 - w.minor)}, ${c.minor.padStart(w.minor)}` : c.size.padStart(size))} ${c.time === '?' ? '?'.padStart(w.time) : `${c.time}${' '.repeat(Math.max(0, w.time - textWidth(c.time)))}`} ${before(e)}${named(e)}`;
        if (e.type === 'l' && e.node) line += ` -> ${tint(e.target ? paint(basenameOf(e.node.target!), e.target) : paint('', { type: 'l', mode: 0 }, true), quote(e.node.target!))}${e.target ? mark(e.target.type, e.target.mode) : ''}`;
        else line += mark(e.type, e.node?.mode ?? 0);
        ctx.out(`${line}\n`);
      });
      return;
    }
    const cells = list.map((e, i) => { const tail = mark(e.type, e.node?.mode ?? 0); return { w: front(i, format !== 'commas').length + before(e).length + textWidth(quote(e.name)) + tail.length, text: () => front(i, format !== 'commas') + before(e) + named(e) + tail }; });
    if (format === 'one') { for (const cell of cells) ctx.out(`${cell.text()}\n`); return; }
    if (format === 'commas') {
      let out = '', at = 0;
      cells.forEach((cell, i) => {
        if (i > 0) { if (at + 2 + cell.w < width) { out += ', '; at += 2; } else { out += ',\n'; at = 0; } }
        out += cell.text(); at += cell.w;
      });
      ctx.out(`${out}\n`);
      return;
    }
    const n = cells.length;
    let cols = Math.min(n, Math.max(1, Math.floor(width / 3))), widths: number[] = [];
    for (; cols >= 1; cols--) {
      const rows = Math.ceil(n / cols);
      widths = Array.from({ length: cols }, () => 3);
      cells.forEach((cell, i) => { const col = format === 'columns' ? Math.floor(i / rows) : i % cols; widths[col] = Math.max(widths[col], cell.w + (col === cols - 1 ? 0 : 2)); });
      if (widths.reduce((a, b) => a + b, 0) < width || cols === 1) break;
    }
    const rows = Math.ceil(n / cols), tabs = !color;
    // Columns are parted with tabs where one fits, as ls does without colours.
    const gap = (from: number, to: number) => { let out = ''; while (from < to) { if (tabs && Math.floor(to / 8) > Math.floor((from + 1) / 8)) { out += '\t'; from += 8 - from % 8; } else { out += ' '; from++; } } return out; };
    for (let row = 0; row < rows; row++) {
      let line = '', at = 0;
      for (let col = 0; col < cols; col++) {
        const i = format === 'columns' ? col * rows + row : row * cols + col;
        if (i >= n) break;
        line += cells[i].text();
        const next = format === 'columns' ? i + rows < n : col < cols - 1 && i + 1 < n;
        if (!next) break;
        line += gap(at + cells[i].w, at + widths[col]); at += widths[col];
      }
      ctx.out(`${line}\n`);
    }
  };

  const showDir = (shown: string, dir: Inode, path: string, header: boolean, top: boolean) => {
    if (!canList(ctx, dir)) { ctx.fail(`cannot open directory ${q(shown)}: Permission denied`); status = Math.max(status, top ? 2 : 1); return; }
    const list: Entry[] = [], enter = canEnter(ctx, dir), below_: [string, Inode, string][] = [];
    const told = (name: string) => q(shown === '.' ? name : below(shown, name));
    const add = (name: string, node: Inode) => {
      const at = below(path, name);
      if (needNode && !enter) { ctx.fail(`cannot access ${told(name)}: Permission denied`); status = Math.max(status, 1); list.push({ name, node: null, type: node.type }); return; }
      if (deref && node.type === 'l') {
        const to = fs.has(at, sh.cred, sh.cwd);
        if (to) node = to; else if (needNode) { ctx.fail(`cannot access ${told(name)}: No such file or directory`); status = Math.max(status, 1); list.push({ name, node: null, type: 'l' }); return; }
      }
      list.push(entryOf(name, node, at));
      if (node.type === 'd' && name !== '.' && name !== '..') below_.push([below(shown, name), node, at]);
    };
    if (showAll === 2) { add('.', dir); const up = fs.has(below(path, '..'), sh.cred, sh.cwd); if (up) add('..', up); }
    for (const name of names(dir)) {
      if (!showAll && name.startsWith('.')) continue;
      if (ignored.some(re => re.test(name)) || (!showAll && hidden.some(re => re.test(name)))) continue;
      add(name, child(ctx, dir, name));
    }
    const order = sorted(list);
    if (!first) ctx.out('\n');
    first = false;
    if (header) ctx.out(`${quoting === 'literal' ? shown : quote(shown)}:\n`);
    if (long || blocksShown) ctx.out(`total ${blockText(order.reduce((sum, e) => sum + (e.node ? fs.blocks(e.node) : 0), 0))}\n`);
    show(order);
    if (opts.has('R')) for (const e of order) { const sub = below_.find(([at]) => at === below(shown, e.name)); if (sub) showDir(...sub, true, false); }
  };

  const files: Entry[] = [], dirs: { name: string; node: Inode; path: string; entry: Entry }[] = [];
  const operands = opts.rest.length ? opts.rest : ['.'];
  for (const name of operands) {
    try {
      let { node } = find(ctx, name, deref);
      if (node.type === 'l' && !opts.has('d')) {
        const to = fs.has(name, sh.cred, sh.cwd);
        if (to && (opts.has('H') || (to.type === 'd' && !long && !classify))) node = to;
      }
      const entry = entryOf(name, node, name);
      if (node.type === 'd' && !opts.has('d')) dirs.push({ name, node, path: name, entry }); else files.push(entry);
    } catch (error) { if (!(error instanceof FsError)) throw error; ctx.fail(`cannot access ${q(name)}: ${message(error)}`); status = 2; }
  }
  show(sorted(files), dirs.map(dir => dir.entry));
  if (files.length && dirs.length) ctx.out('\n');
  const order = sorted(dirs.map(dir => dir.entry));
  const header = opts.has('R') || operands.length > 1;
  for (const entry of order) { const dir = dirs.find(one => one.entry === entry)!; showDir(dir.name, dir.node, dir.path, header, true); }
  return status;
}
const basenameOf = (path: string) => path.split('/').pop() || path;
filePrograms({ ls });
