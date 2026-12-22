// diff and cmp. The way through two files is GNU diff's (Myers, from both ends, then runs of changes slid as far down as they go),
// so that the same files give the same hunks.
import type { Ctx } from '../shell.ts';
import { FsError, joinPath } from '../vfs.ts';
import { formatDate } from '../zone.ts';
import { bin, charWidth, isStdin, options, readFile, textPrograms } from './text-lib.ts';

// Which lines of a and b are changed.
function compareLines(a: number[], b: number[]): [boolean[], boolean[]] {
  const gone = a.map(() => false), come = b.map(() => false);
  // A line that the other file does not have at all is changed for certain, and left out of the search.
  const inA = new Set(a), inB = new Set(b), ia: number[] = [], ib: number[] = [];
  a.forEach((v, i) => { if (inB.has(v)) ia.push(i); else gone[i] = true; });
  b.forEach((v, i) => { if (inA.has(v)) ib.push(i); else come[i] = true; });
  const x = ia.map(i => a[i]), y = ib.map(i => b[i]);
  const forward = new Map<number, number>(), backward = new Map<number, number>();
  const middle = (x0: number, x1: number, y0: number, y1: number): [number, number] => {
    const low = x0 - y1, high = x1 - y0, f0 = x0 - y0, b0 = x1 - y1, odd = ((f0 - b0) & 1) !== 0;
    let fmin = f0, fmax = f0, bmin = b0, bmax = b0;
    forward.set(f0, x0); backward.set(b0, x1);
    for (;;) {
      if (fmin > low) forward.set(--fmin - 1, -1); else fmin++;
      if (fmax < high) forward.set(++fmax + 1, -1); else fmax--;
      for (let d = fmax; d >= fmin; d -= 2) {
        const lo = forward.get(d - 1)!, hi = forward.get(d + 1)!;
        let p = lo < hi ? hi : lo + 1, q = p - d;
        while (p < x1 && q < y1 && x[p] === y[q]) { p++; q++; }
        forward.set(d, p);
        if (odd && bmin <= d && d <= bmax && backward.get(d)! <= p) return [p, q];
      }
      if (bmin > low) backward.set(--bmin - 1, Infinity); else bmin++;
      if (bmax < high) backward.set(++bmax + 1, Infinity); else bmax--;
      for (let d = bmax; d >= bmin; d -= 2) {
        const lo = backward.get(d - 1)!, hi = backward.get(d + 1)!;
        let p = lo < hi ? lo : hi - 1, q = p - d;
        while (x0 < p && y0 < q && x[p - 1] === y[q - 1]) { p--; q--; }
        backward.set(d, p);
        if (!odd && fmin <= d && d <= fmax && p <= forward.get(d)!) return [p, q];
      }
    }
  };
  const search = (x0: number, x1: number, y0: number, y1: number) => {
    while (x0 < x1 && y0 < y1 && x[x0] === y[y0]) { x0++; y0++; }
    while (x0 < x1 && y0 < y1 && x[x1 - 1] === y[y1 - 1]) { x1--; y1--; }
    if (x0 === x1) { for (let q = y0; q < y1; q++) come[ib[q]] = true; return; }
    if (y0 === y1) { for (let p = x0; p < x1; p++) gone[ia[p]] = true; return; }
    const [p, q] = middle(x0, x1, y0, y1);
    search(x0, p, y0, q); search(p, x1, q, y1);
  };
  search(0, x.length, 0, y.length);
  slide(a, gone, come); slide(b, come, gone);
  return [gone, come];
}
// Moves each run of changes to join its neighbours, then down as far as it goes, or beside a run in the other file.
function slide(lines: number[], changed: boolean[], other: boolean[]) {
  const n = lines.length;
  let i = 0, j = 0;
  for (;;) {
    while (i < n && !changed[i]) { while (other[j++]) { /* past a run */ } i++; }
    if (i === n) return;
    let start = i, length: number, matching: number;
    while (changed[++i]) { /* to its end */ }
    while (other[j]) j++;
    do {
      length = i - start;
      while (start && lines[start - 1] === lines[i - 1]) {
        changed[--start] = true; changed[--i] = false;
        while (changed[start - 1]) start--;
        while (other[--j]) { /* back past a run */ }
      }
      matching = other[j - 1] ? i : n;
      while (i !== n && lines[start] === lines[i]) {
        changed[start++] = false; changed[i++] = true;
        while (changed[i]) i++;
        while (other[++j]) matching = i;
      }
    } while (length !== i - start);
    while (matching < i) { changed[--start] = true; changed[--i] = false; while (other[--j]) { /* back past a run */ } }
  }
}

interface Change { a0: number; a1: number; b0: number; b1: number }
interface Side { name: string; label: string; text: string; time: number; missing: boolean }
interface Settings { style: 'normal' | 'unified' | 'context' | 'side' | 'ed' | 'brief'; around: number; same: (line: string) => string; blanks: boolean; width: number; left: boolean; suppress: boolean; color: boolean; report: boolean; text: boolean; functions: boolean }
const COLORS = { header: '1', hunk: '36', gone: '31', come: '32' };
const END = '\\ No newline at end of file\n';
const cutLines = (text: string) => text.match(/[^\n]*\n|[^\n]+$/g) ?? [];

class Differ {
  ctx: Ctx; s: Settings;
  constructor(ctx: Ctx, s: Settings) { this.ctx = ctx; this.s = s; }
  paint(kind: keyof typeof COLORS, text: string) { return this.s.color ? text.replace(/[^\n]+/g, line => `\x1b[${COLORS[kind]}m${line}\x1b[0m`) : text; }
  // Prints how two texts differ. Returns whether they do (2: a file that cannot be told in ed's words).
  run(a: Side, b: Side): 0 | 1 | 2 {
    const { s, ctx } = this;
    if (a.text === b.text) { if (s.style === 'side' && !s.suppress) this.side(cutLines(a.text), cutLines(b.text), []); return 0; }
    if (!s.text && (a.text.includes('\u0000') || b.text.includes('\u0000'))) { ctx.out(`${s.style === 'brief' ? 'Files' : 'Binary files'} ${a.name} and ${b.name} differ\n`); return 1; }
    const x = cutLines(a.text), y = cutLines(b.text), codes = new Map<string, number>();
    const code = (line: string) => { const key = s.same(line); let n = codes.get(key); if (n === undefined) { n = codes.size; codes.set(key, n); } return n; };
    const [gone, come] = compareLines(x.map(code), y.map(code));
    let changes: Change[] = [];
    for (let i = 0, j = 0; i < x.length || j < y.length;) {
      if (!gone[i] && !come[j]) { i++; j++; continue; }
      const a0 = i, b0 = j;
      while (gone[i]) i++;
      while (come[j]) j++;
      changes.push({ a0, a1: i, b0, b1: j });
    }
    if (s.blanks) changes = changes.filter(c => [...x.slice(c.a0, c.a1), ...y.slice(c.b0, c.b1)].some(line => line.trim() !== ''));
    if (!changes.length) { if (s.style === 'side') this.side(x, y, []); return 0; }
    if (s.style === 'brief') { ctx.out(`Files ${a.name} and ${b.name} differ\n`); return 1; }
    if (s.style === 'normal') for (const c of changes) this.normal(x, y, c);
    else if (s.style === 'side') this.side(x, y, changes);
    else if (s.style === 'ed') { for (const c of [...changes].reverse()) this.ed(y, c); for (const side of [a, b]) if (side.text && !side.text.endsWith('\n')) { ctx.err(`diff: ${side.name}: No newline at end of file\n\n`); return 2; } } else {
      const time = (side: Side) => side.label || `${side.name}\t${formatDate(ctx.m, ctx.sh, side.missing ? 0 : side.time, '%Y-%m-%d %H:%M:%S.%N %z')}`;
      const [one, two] = s.style === 'unified' ? ['---', '+++'] : ['***', '---'];
      ctx.out(this.paint('header', `${one} ${time(a)}\n${two} ${time(b)}\n`));
      for (let k = 0; k < changes.length;) {
        let end = k + 1;
        while (end < changes.length && changes[end].a0 - changes[end - 1].a1 <= s.around * 2) end++;
        this.hunk(x, y, changes.slice(k, end));
        k = end;
      }
    }
    return 1;
  }
  lines(mark: string, lines: string[], color?: keyof typeof COLORS) {
    for (const line of lines) {
      const ended = line.endsWith('\n'), body = ended ? line.slice(0, -1) : line;
      this.ctx.out(`${color ? this.paint(color, mark + body) : mark + body}\n${ended ? '' : END}`);
    }
  }
  normal(x: string[], y: string[], c: Change) {
    const range = (from: number, to: number) => to - from > 1 ? `${from + 1},${to}` : String(to);
    const letter = c.a0 === c.a1 ? 'a' : c.b0 === c.b1 ? 'd' : 'c';
    this.ctx.out(this.paint('hunk', `${range(c.a0, c.a1)}${letter}${range(c.b0, c.b1)}\n`));
    this.lines('< ', x.slice(c.a0, c.a1), 'gone');
    if (letter === 'c') this.ctx.out('---\n');
    this.lines('> ', y.slice(c.b0, c.b1), 'come');
  }
  ed(y: string[], c: Change) {
    const range = c.a1 - c.a0 > 1 ? `${c.a0 + 1},${c.a1}` : String(c.a1);
    if (c.b0 === c.b1) { this.ctx.out(`${range}d\n`); return; }
    this.ctx.out(`${range}${c.a0 === c.a1 ? 'a' : 'c'}\n${y.slice(c.b0, c.b1).map(line => line.replace(/\n?$/, '\n')).join('')}.\n`);
  }
  hunk(x: string[], y: string[], changes: Change[]) {
    const { around, style } = this.s, first = changes[0], last = changes[changes.length - 1];
    const a0 = Math.max(0, first.a0 - around), b0 = Math.max(0, first.b0 - around), a1 = Math.min(x.length, last.a1 + around), b1 = Math.min(y.length, last.b1 + around);
    const where = this.s.functions ? x.slice(0, a0).findLast(line => /^[A-Za-z$_]/.test(line))?.trimEnd().slice(0, 40) : undefined;
    if (style === 'unified') {
      const range = (from: number, to: number) => to - from === 1 ? String(to) : to === from ? `${from},0` : `${from + 1},${to - from}`;
      this.ctx.out(`${this.paint('hunk', `@@ -${range(a0, a1)} +${range(b0, b1)} @@`)}${where ? ` ${where}` : ''}\n`);
      let i = a0;
      for (const c of changes) { this.lines(' ', x.slice(i, c.a0)); this.lines('-', x.slice(c.a0, c.a1), 'gone'); this.lines('+', y.slice(c.b0, c.b1), 'come'); i = c.a1; }
      this.lines(' ', x.slice(i, a1));
      return;
    }
    const range = (from: number, to: number) => to - from > 1 ? `${from + 1},${to}` : String(to);
    this.ctx.out(`***************${where ? ` ${where}` : ''}\n${this.paint('hunk', `*** ${range(a0, a1)} ****`)}\n`);
    const part = (lines: string[], from: number, to: number, mine: (c: Change) => [number, number], mark: string, color: 'gone' | 'come') => {
      if (!changes.some(c => { const [p, q] = mine(c); return q > p; })) return;
      let i = from;
      for (const c of changes) { const [p, q] = mine(c); this.lines('  ', lines.slice(i, p)); this.lines(c.a0 !== c.a1 && c.b0 !== c.b1 ? '! ' : mark, lines.slice(p, q), color); i = q; }
      this.lines('  ', lines.slice(i, to));
    };
    part(x, a0, a1, c => [c.a0, c.a1], '- ', 'gone');
    this.ctx.out(`${this.paint('hunk', `--- ${range(b0, b1)} ----`)}\n`);
    part(y, b0, b1, c => [c.b0, c.b1], '+ ', 'come');
  }
  // Two columns, lined up with tabs.
  side(x: string[], y: string[], changes: Change[]) {
    const { width, left, suppress } = this.s, column = Math.floor((width + 8 + 3) / 16) * 8, half = Math.max(0, Math.min(column - 3, width - column)), second = half ? column : width;
    const to = (from: number, goal: number) => { let out = ''; for (let tab = from + 8 - from % 8; tab <= goal; tab += 8) { out += '\t'; from = tab; } return out + ' '.repeat(Math.max(0, goal - from)); };
    // As much of a line as the column holds.
    const fit = (line: string): [string, number] => { let out = '', at = 0; for (const c of line.replace(/\n$/, '')) { const w = c === '\t' ? 8 - at % 8 : charWidth(c); if (at + w > half) break; out += c === '\t' ? ' '.repeat(w) : c; at += w; } return [out, at]; };
    const row = (a: string | null, mark: string, b: string | null) => {
      let [out, at] = a === null ? ['', 0] : fit(a);
      if (mark !== ' ') { const goal = Math.floor((half + second - 1) / 2); out += to(at, goal) + mark; at = goal + 1; }
      if (b !== null && b !== '\n') out += to(at, second) + fit(b)[0];
      this.ctx.out(out + ((a ?? '').endsWith('\n') || (b ?? '').endsWith('\n') ? '\n' : ''));
    };
    let i = 0, j = 0;
    const common = (end: number) => { for (; i < end; i++, j++) if (!suppress) { if (left) row(x[i], '(', null); else row(x[i], ' ', y[j]); } };
    for (const c of changes) {
      common(c.a0);
      while (i < c.a1 && j < c.b1) row(x[i++], '|', y[j++]);
      while (i < c.a1) row(x[i++], '<', null);
      while (j < c.b1) row(null, '>', y[j++]);
    }
    common(x.length);
  }
}

async function diff(ctx: Ctx, args: string[]) {
  const given = [...args];
  const o = options(ctx, args, ['q|brief', 's|report-identical-files', 'c', 'C|context=', 'u', 'U|unified=', 'e|ed', 'y|side-by-side', 'W|width=', 'left-column', 'suppress-common-lines', 'normal', 'r|recursive', 'N|new-file', 'i|ignore-case', 'w|ignore-all-space', 'b|ignore-space-change', 'Z|ignore-trailing-space', 'B|ignore-blank-lines', 'E|ignore-tab-expansion', 'strip-trailing-cr', 'a|text', 'L|label=', 'color=?', 'p|show-c-function', 'x|exclude=', 'd|minimal', 't|expand-tabs', 'no-dereference', 'P|unidirectional-new-file', '!n|rcs', '!l|paginate', '!D|ifdef=', '!T|initial-tab', '!I|ignore-matching-lines=', '!F|show-function-line=', '!X|exclude-from=', '!S|starting-file=', '!H|speed-large-files', '!tabsize='],
    { usage: '[OPTION]... FILES', does: '2つのファイルのちがいを、行ごとに出します。', version: 'GNU diffutils) 3.10|3.7', status: 2, digits: true, tail: "diff: Try 'diff --help' for more information.\n" });
  const wrong = (message: string) => { ctx.err(`diff: ${message}\ndiff: Try 'diff --help' for more information.\n`); return 2; };
  if (o.rest.length < 2) return wrong(`missing operand after '${o.rest[0] ?? 'diff'}'`);
  if (o.rest.length > 2) return wrong(`extra operand '${o.rest[2]}'`);
  const styles = new Set<string>();
  let around = 3;
  for (const [key, v] of o.list) {
    if (key === 'c' || key === 'C') styles.add('context');
    if (key === 'u' || key === 'U') styles.add('unified');
    if (key === 'C' || key === 'U') { if (!/^\d+$/.test(v)) return wrong(`invalid context length '${v}'`); around = Number(v); }
    if (key === 'digits') around = Number(v);
    if (key === 'e') styles.add('ed');
    if (key === 'y') styles.add('side');
    if (key === 'normal') styles.add('normal');
  }
  if (styles.size > 1) return wrong('conflicting output style options');
  const same = (line: string) => {
    let t = line;
    if (o.has('strip-trailing-cr')) t = t.replace(/\r\n$/, '\n');
    if (o.has('E')) { let at = 0; t = t.replace(/[\s\S]/gu, c => { const w = c === '\t' ? 8 - at % 8 : 1; at += w; return c === '\t' ? ' '.repeat(w) : c; }); }
    if (o.has('w')) t = t.replace(/\s+/g, ''); else if (o.has('b')) t = t.replace(/\s+$/, '').replace(/[ \t]+/g, ' '); else if (o.has('Z')) t = t.replace(/\s+$/, '');
    return o.has('i') ? t.toLowerCase() : t;
  };
  const when = o.get('color'), color = when === 'always' || (when !== undefined && ['', 'auto'].includes(when) && ctx.outTty);
  const labels = o.list.filter(([key]) => key === 'L').map(([, v]) => v);
  const style = o.has('q') ? 'brief' : ([...styles][0] ?? (o.has('p') ? 'context' : 'normal')) as Settings['style'];
  const differ = new Differ(ctx, { style, around, same, blanks: o.has('B'), width: Number(o.get('W') ?? 130), left: o.has('left-column'), suppress: o.has('suppress-common-lines'), color, report: o.has('s'), text: o.has('a'), functions: o.has('p') });
  const { fs } = ctx.m, { cred, cwd } = ctx.sh;
  // What was typed, as it stands before each pair in a comparison of directories.
  const switches = given.filter((arg, i) => (arg.startsWith('-') && arg !== '-' && arg !== '--') || /^-[a-zA-Z]*[CULWx]$/.test(given[i - 1] ?? '')).join(' ');
  const kinds = { f: 'regular file', d: 'directory', l: 'symbolic link', c: 'character special file', b: 'block special file', s: 'socket', p: 'fifo' };
  const stat = (name: string) => isStdin(name) ? null : fs.resolve(name, cred, cwd).node;
  let worst = 0;
  const trouble = (name: string, error: unknown) => { if (!(error instanceof FsError)) throw error; ctx.err(`diff: ${name}: ${error.message}\n`); worst = 2; };
  const files = async (a: string, b: string, head: boolean) => {
    const sides: Side[] = [];
    for (const [k, name] of [a, b].entries()) {
      try {
        const node = stat(name);
        sides.push({ name, label: labels[k] ?? '', text: node ? readFile(ctx, name) : await ctx.in.all(), time: node?.mtime ?? ctx.m.now(), missing: false });
      } catch (error) {
        if (o.has('N') && error instanceof FsError && error.code === 'ENOENT') sides.push({ name, label: labels[k] ?? '', text: '', time: 0, missing: true }); else trouble(name, error);
      }
    }
    if (sides.length < 2) return;
    if (head && style !== 'brief') {
      // The heading comes only with a difference, so the output waits.
      let text = '';
      const inner = new Differ({ ...ctx, out: part => { text += part; } }, differ.s);
      const result = inner.run(sides[0], sides[1]);
      if (text) ctx.out(text.startsWith('Binary files') ? text : `diff${switches ? ` ${switches}` : ''} ${a} ${b}\n${text}`);
      worst = Math.max(worst, result);
      if (!result && o.has('s')) ctx.out(`Files ${a} and ${b} are identical\n`);
      return;
    }
    const result = differ.run(sides[0], sides[1]);
    worst = Math.max(worst, result);
    if (!result && o.has('s')) ctx.out(`Files ${a} and ${b} are identical\n`);
  };
  const directories = async (a: string, b: string) => {
    const list = (name: string): string[] => { try { const node = fs.resolve(name, cred, cwd).node; if (!fs.can(node, 4, cred)) throw new FsError('EACCES'); return fs.list(node).filter(child => !o.list.some(([key, v]) => key === 'x' && (v === child || (v.startsWith('*') && child.endsWith(v.slice(1)))))); } catch (error) { if (!(o.has('N') && error instanceof FsError && error.code === 'ENOENT')) trouble(name, error); return []; } };
    const one = list(a), two = list(b);
    for (const child of [...new Set([...one, ...two])].sort()) {
      const p = joinPath(a, child), q = joinPath(b, child), inOne = one.includes(child), inTwo = two.includes(child);
      if ((!inOne || !inTwo) && !o.has('N')) { ctx.out(`Only in ${inOne ? a : b}: ${child}\n`); worst = Math.max(worst, 1); continue; }
      let x: ReturnType<typeof stat> = null, y: ReturnType<typeof stat> = null;
      try { if (inOne) x = stat(p); if (inTwo) y = stat(q); } catch (error) { trouble(p, error); continue; }
      const kindOne = (x ?? y)!.type, kindTwo = (y ?? x)!.type;
      if (kindOne === 'd' && kindTwo === 'd') { if (o.has('r')) await directories(p, q); else ctx.out(`Common subdirectories: ${p} and ${q}\n`); } else if (kindOne !== kindTwo) { ctx.out(`File ${p} is a ${kinds[kindOne]} while file ${q} is a ${kinds[kindTwo]}\n`); worst = Math.max(worst, 1); } else await files(p, q, true);
    }
  };
  let [a, b] = o.rest;
  const nodes: (ReturnType<typeof stat> | undefined)[] = [];
  for (const name of [a, b]) { try { nodes.push(stat(name)); } catch (error) { nodes.push(undefined); if (!o.has('N')) trouble(name, error); } }
  if (worst) return worst;
  if (nodes[0]?.type === 'd' && nodes[1]?.type === 'd') { await directories(a, b); return worst; }
  // A file against a directory: the file of the same name in it.
  if (nodes[0]?.type === 'd') a = joinPath(a, b.split('/').pop()!); else if (nodes[1]?.type === 'd') b = joinPath(b, a.split('/').pop()!);
  await files(a, b, false);
  return worst;
}

async function cmp(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['b|print-bytes', 'i|ignore-initial=', 'l|verbose', 'n|bytes=', 's|quiet|silent'], { usage: '[OPTION]... FILE1 [FILE2 [SKIP1 [SKIP2]]]', does: '2つのファイルを、バイトごとに比べます。', version: 'GNU diffutils) 3.10|3.7', status: 2, tail: "cmp: Try 'cmp --help' for more information.\n" });
  const wrong = (message: string) => { ctx.err(`cmp: ${message}\ncmp: Try 'cmp --help' for more information.\n`); return 2; };
  if (!o.rest.length) return wrong("missing operand after 'cmp'");
  if (o.rest.length > 4) return wrong(`extra operand '${o.rest[4]}'`);
  const names = [o.rest[0], o.rest[1] ?? '-'], data: string[] = [], skips = o.rest.length > 2 ? [o.rest[2], o.rest[3] ?? '0'] : (o.get('i') ?? '0').split(':');
  for (const [k, name] of names.entries()) {
    try { data.push(bin(isStdin(name) ? await ctx.in.all() : readFile(ctx, name)).slice(Number(skips[k] ?? skips[0]))); } catch (error) { if (!(error instanceof FsError)) throw error; if (!o.has('s') || error.code !== 'ENOENT') ctx.err(`cmp: ${name}: ${error.message}\n`); return 2; }
  }
  const limit = o.has('n') ? Number(o.get('n')) : Infinity, [a, b] = data.map(text => text.slice(0, limit)), n = Math.min(a.length, b.length);
  const octal = (c: string) => c.charCodeAt(0).toString(8).padStart(3), seen = (c: string) => { const v = c.charCodeAt(0), low = v & 127; return `${v > 127 ? 'M-' : ''}${low < 32 ? `^${String.fromCharCode(low + 64)}` : low === 127 ? '^?' : String.fromCharCode(low)}`; };
  const pad = String(Math.max(n, 1)).length;
  let first = -1;
  for (let i = 0; i < n; i++) {
    if (a[i] === b[i]) continue;
    if (first < 0) first = i;
    if (!o.has('l')) break;
    if (!o.has('s')) ctx.out(o.has('b') ? `${String(i + 1).padStart(pad)} ${octal(a[i])} ${seen(a[i]).padEnd(4)} ${octal(b[i])} ${seen(b[i])}\n` : `${String(i + 1).padStart(pad)} ${octal(a[i])} ${octal(b[i])}\n`);
  }
  if (first >= 0 && !o.has('l')) {
    if (!o.has('s')) ctx.out(`${names[0]} ${names[1]} differ: byte ${first + 1}, line ${a.slice(0, first).split('\n').length}${o.has('b') ? ` is ${octal(a[first])} ${seen(a[first])} ${octal(b[first])} ${seen(b[first])}` : ''}\n`);
    return 1;
  }
  if (a.length === b.length) return first >= 0 ? 1 : 0;
  if (o.has('s')) return 1;
  const shorter = a.length < b.length ? 0 : 1, lines = data[shorter].slice(0, n).split('\n').length - 1;
  ctx.err(`cmp: EOF on ${names[shorter]}${n === 0 ? ' which is empty' : ` after byte ${n}${o.has('l') ? '' : a.slice(0, n).endsWith('\n') ? `, line ${lines}` : `, in line ${lines + 1}`}`}\n`);
  return 1;
}
textPrograms({ diff, cmp });
