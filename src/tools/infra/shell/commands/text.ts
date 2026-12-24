// Commands that show, count, cut and join lines: cat, head, tail, wc, nl, cut, tr, uniq, paste, join, fold, fmt, column and others.
// The larger ones have files of their own (./text-*.ts).
import './text-awk.ts';
import './text-bc.ts';
import './text-bytes.ts';
import './text-col.ts';
import './text-diff.ts';
import './text-grep.ts';
import './text-pager.ts';
import './text-sed.ts';
import './text-sort.ts';
import { Killed, LARGE, type Ctx, type Output } from '../shell.ts';
import { classBody } from '../expand.ts';
import { FsError } from '../vfs.ts';
import { posixRegex } from '../regex.ts';
import { collation } from './text-collate.ts';
import { bad, bin, byteLength, cannotOpen, charWidth, count, isRaw, isStdin, linesOf, load, loadAll, options, plain, shownName, textPrograms, textWidth, unbin, unsupported, write } from './text-lib.ts';

// Control and high characters as cat -v shows them.
const caret = (data: string, tabs: boolean) => data.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u00ff\t]/g, c => {
  if (c === '\t') return tabs ? '^I' : c;
  const n = c.charCodeAt(0), low = n & 127;
  return `${n > 127 ? 'M-' : ''}${low < 32 ? `^${String.fromCharCode(low + 64)}` : low === 127 ? '^?' : String.fromCharCode(low)}`;
});

async function cat(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['b|number-nonblank', 'n|number', 's|squeeze-blank', 'v|show-nonprinting', 'E|show-ends', 'T|show-tabs', 'A|show-all', 'e', 't', 'u'], { usage: '[OPTION]... [FILE]...', does: 'ファイルの中身をつなげて、標準出力に出します。' });
  const all = o.has('A'), ends = all || o.has('E') || o.has('e'), tabs = all || o.has('T') || o.has('t'), visible = all || ['v', 'e', 't'].some(key => o.has(key));
  const raw = !['n', 'b', 's'].some(key => o.has(key)) && !ends && !tabs && !visible;
  let number = 0, blank = false, start = true, status = 0;
  const show = (text: string) => {
    if (raw) { ctx.out(text); return; }
    let out = '';
    for (const line of (visible ? bin(text) : text).match(/[^\n]*\n|[^\n]+$/g) ?? []) {
      const ended = line.endsWith('\n'), body = ended ? line.slice(0, -1) : line;
      if (start) {
        const empty = body === '' && ended;
        if (empty && blank && o.has('s')) continue;
        blank = empty;
        if (o.has('b') ? !empty : o.has('n')) out += `${String(++number).padStart(6)}\t`;
      }
      out += (visible ? caret(body, tabs) : tabs ? body.replace(/\t/g, '^I') : ends ? body.replace(/\r$/, '^M') : body) + (ended ? ends ? '$\n' : '\n' : '');
      start = ended;
    }
    ctx.out(out);
  };
  for (const name of o.rest.length ? o.rest : ['-']) {
    // From the keyboard, each line comes back as soon as it is typed.
    if (isStdin(name) && ctx.in.tty) { for (;;) { const line = await ctx.in.readLine(); if (line === null) break; show(`${line}\n`); } continue; }
    const node = isStdin(name) ? null : ctx.m.fs.has(name, ctx.sh.cred, ctx.sh.cwd), to = (ctx.io.get(1) as Output | undefined)?.ino;
    if (node && node.ino === to && ctx.m.fs.sizeOf(node) > 0) { status = ctx.fail(`${shownName(name)}: input file is output file`); continue; }
    const text = await load(ctx, name);
    if (text === null) status = 1; else show(text);
  }
  return status;
}

async function tac(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['s|separator=', '!b|before', '!r|regex'], { usage: '[OPTION]... [FILE]...', does: 'ファイルを、最後の行から順に出します。' });
  const sep = o.get('s') ?? '\n';
  let status = 0;
  for (const name of o.rest.length ? o.rest : ['-']) {
    const text = await load(ctx, name, (n, why) => why === 'Is a directory' ? `${n}: read error: Invalid argument` : `failed to open '${n}' for reading: ${why}`);
    if (text === null) { status = 1; continue; }
    const parts = text.split(sep), last = parts.pop()!;
    ctx.out([...(last ? [last] : []), ...parts.reverse().map(part => part + sep)].join(''));
  }
  return status;
}

const headers = (ctx: Ctx, names: string[], quiet: boolean, verbose: boolean) => {
  let first = true;
  return (name: string) => { if (verbose || (names.length > 1 && !quiet)) { ctx.out(`${first ? '' : '\n'}==> ${isStdin(name) ? 'standard input' : name} <==\n`); first = false; } };
};
async function head(ctx: Ctx, args: string[]) {
  // -5q, the old way, and -5x, which is no way.
  const old = /^-(\d+)([a-zA-Z])/.exec(args[0] ?? '');
  if (old && !'qvcbkm'.includes(old[2])) throw bad(ctx, `invalid trailing option -- ${old[2]}`);
  const o = options(ctx, args, ['n|lines=', 'c|bytes=', 'q|quiet|silent', 'v|verbose', 'z|zero-terminated'], { usage: '[OPTION]... [FILE]...', does: 'ファイルの先頭の10行を出します。', digits: true });
  const kind = o.list.findLast(([key]) => 'nc'.includes(key) || key === 'digits');
  const given = kind?.[1] ?? '10', minus = given.startsWith('-'), n = count(given.replace(/^-/, ''));
  if (n === null) throw plain(ctx, `invalid number of ${kind![0] === 'c' ? 'bytes' : 'lines'}: ‘${given.replace(/^-/, '')}’`);
  const end = o.has('z') ? '\u0000' : '\n', names = o.rest.length ? o.rest : ['-'], title = headers(ctx, names, o.has('q'), o.has('v'));
  let status = 0;
  for (const name of names) {
    // A directory opens, so it gets its header before the error.
    if (!isStdin(name) && ctx.m.fs.has(name, ctx.sh.cred, ctx.sh.cwd)?.type === 'd') title(name);
    // Of a pipe or a script's input, only what is asked for is taken, so that the next command reads on.
    if (isStdin(name) && kind?.[0] !== 'c' && !minus && end === '\n') {
      title(name);
      for (let k = 0; k < n; k++) { const at = ctx.in.pos, line = await ctx.in.readLine(); if (line === null) break; ctx.out(line + (ctx.in.tty || ctx.in.pos <= ctx.in.text.length && ctx.in.text[ctx.in.pos - 1] === '\n' && ctx.in.pos > at ? '\n' : '')); }
      continue;
    }
    const text = await load(ctx, name, cannotOpen, kind?.[0] === 'c' && !minus ? n : undefined);
    if (text === null) { status = 1; continue; }
    title(name);
    if (kind?.[0] === 'c') { const data = bin(text); ctx.out(unbin(minus ? data.slice(0, Math.max(0, data.length - n)) : data.slice(0, n))); continue; }
    const lines = text.split(end), tail = lines.pop()!;
    const all = [...lines.map(line => line + end), ...(tail ? [tail] : [])];
    ctx.out((minus ? all.slice(0, Math.max(0, all.length - n)) : all.slice(0, n)).join(''));
  }
  return status;
}

// In a container with a limit (docker run -m), what never ends fills its memory until the kernel stops it.
async function hoard(ctx: Ctx, box: { memory?: number; oom?: boolean }): Promise<number> {
  const p = ctx.sh.running;
  if (!box.memory || !p?.signal) { ctx.err('tail: 終わりのない /dev/zero を読むのは、練習用の環境では、メモリの上限（docker run の -m）を付けたコンテナの中だけで使えます\n'); return 2; }
  p.rss = Math.round(box.memory / 1024 * 0.98); p.cpu = 60;
  await ctx.sh.wait(box.memory / 400e6);
  box.oom = true;
  p.signal(9, true);
  await ctx.sh.wait(0);
  return 137;
}
async function tail(ctx: Ctx, args: string[]) {
  if (/^\+\d+$/.test(args[0] ?? '')) args = ['-n', args[0], ...args.slice(1)];
  const old = /^-(\d+)([a-zA-Z])/.exec(args[0] ?? '');
  if (old && !'fclb'.includes(old[2])) throw plain(ctx, `option used in invalid context -- ${old[1][0]}`);
  const o = options(ctx, args, ['n|lines=', 'c|bytes=', 'q|quiet|silent', 'v|verbose', 'f', 'F', 'follow=?', 'retry', 's|sleep-interval=', 'pid=', 'z|zero-terminated', '!max-unchanged-stats='], { usage: '[OPTION]... [FILE]...', does: 'ファイルの末尾の10行を出します。-f は、書き足された分を出し続けます（Ctrl+C で終わる）。', digits: true });
  const kind = o.list.findLast(([key]) => 'nc'.includes(key) || key === 'digits');
  const given = kind?.[1] ?? '10', plus = given.startsWith('+'), n = count(given.replace(/^[-+]/, ''));
  if (n === null) throw plain(ctx, `invalid number of ${kind![0] === 'c' ? 'bytes' : 'lines'}: ‘${given.replace(/^-/, '')}’`);
  const end = o.has('z') ? '\u0000' : '\n', names = o.rest.length ? o.rest : ['-'], title = headers(ctx, names, o.has('q'), o.has('v'));
  const part = (text: string): string => {
    if (kind?.[0] === 'c') { const data = bin(text); return unbin(plus ? data.slice(Math.max(0, n - 1)) : n ? data.slice(-n) : ''); }
    const lines = text.split(end), rest = lines.pop()!;
    const all = [...lines.map(line => line + end), ...(rest ? [rest] : [])];
    return (plus ? all.slice(Math.max(0, n - 1)) : n ? all.slice(-n) : []).join('');
  };
  const box = ctx.m.parts.get('container');
  if (box && kind?.[0] !== 'c' && names.some(name => ctx.m.fs.has(name, ctx.sh.cred, ctx.sh.cwd)?.rdev?.join() === '1,5')) return hoard(ctx, box);
  const byName = o.has('F') || o.get('follow') === 'name', follow = byName || o.has('f') || o.has('follow'), retry = o.has('F') || o.has('retry');
  interface Followed { name: string; ino: number | null; seen: number }
  const followed: Followed[] = [];
  let status = 0;
  for (const name of names) {
    if (!isStdin(name) && ctx.m.fs.has(name, ctx.sh.cred, ctx.sh.cwd)?.type === 'd') title(name);
    const text = await load(ctx, name, cannotOpen);
    if (text === null) { status = 1; if (retry) followed.push({ name, ino: null, seen: 0 }); continue; }
    title(name);
    ctx.out(part(text));
    if (!isStdin(name)) followed.push({ name, ino: ctx.m.fs.has(name, ctx.sh.cred, ctx.sh.cwd)!.ino, seen: text.length });
  }
  if (!follow || (!followed.length && !names.some(isStdin))) { if (follow) ctx.fail('no files remaining'); return status; }
  if (!followed.length) return status;
  if (ctx.sh.piped) ctx.err('（練習用の環境では、tail -f をパイプにつなぐと、Ctrl+C を押したときに、まとめて次のコマンドへ渡ります）\n');
  await followOn(ctx, followed, { byName, retry, pid: Number(o.get('pid') ?? 0), several: names.length > 1 && !o.has('q') });
  return 0;
}
async function followOn(ctx: Ctx, files: { name: string; ino: number | null; seen: number }[], { byName, retry, pid, several }: { byName: boolean; retry: boolean; pid: number; several: boolean }) {
  const { fs, world } = ctx.m;
  let last = files.at(-1);
  // By name, the file now there; by descriptor, the same inode, even when it has been renamed.
  const find = (file: (typeof files)[number]) => byName || file.ino === null ? fs.has(file.name, ctx.sh.cred, ctx.sh.cwd) : fs.nodes.get(file.ino) ?? null;
  for (let quiet = 0, alone = 0; ;) {
    if (pid && !ctx.m.procs.has(pid)) return;
    // Where the clock only jumps (checking a lab), nothing more will come once nobody else is due to do anything.
    alone = world.timers.length ? 0 : alone + 1;
    if (ctx.sh.host.instant && !ctx.sh.job?.behind && (alone > 10 || quiet > 20000)) { if (ctx.sh.piped) return; throw new Killed(2); }
    try { await ctx.sh.wait(0.2); await ctx.sh.breathe(); } catch (error) { if (error instanceof Killed && error.signal === 2 && ctx.sh.piped) return; throw error; }
    quiet++;
    for (const file of files) {
      const node = find(file);
      if (!node || node.type === 'd') {
        if (byName && file.ino !== null) { ctx.fail(`'${file.name}' has become inaccessible: No such file or directory`); file.ino = null; if (!retry) { ctx.fail('no files remaining'); return; } }
        continue;
      }
      const text = fs.text(node);
      if (file.ino !== node.ino) {
        ctx.fail(`'${file.name}' has ${file.ino === null ? 'appeared' : 'been replaced'};  following new file`);
        file.ino = node.ino; file.seen = 0;
      } else if (text.length < file.seen) { ctx.fail(`${file.name}: file truncated`); file.seen = 0; }
      if (text.length === file.seen) continue;
      if (several && last !== file) ctx.out(`\n==> ${file.name} <==\n`);
      last = file; quiet = 0;
      ctx.out(text.slice(file.seen));
      file.seen = text.length;
    }
  }
}

async function wc(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['l|lines', 'w|words', 'm|chars', 'c|bytes', 'L|max-line-length', 'total=', 'files0-from='], { usage: '[OPTION]... [FILE]...', does: 'ファイルごとに、行・単語・バイトの数を出します。' });
  const wanted = 'lwmcL'.split('').filter(key => o.has(key)), keys = wanted.length ? wanted : ['l', 'w', 'c'];
  const { fs } = ctx.m, names = o.rest.length ? o.rest : ['-'];
  // As wide as the size of all the files together; 7 where a size is not known, as with a pipe.
  let size = 0, width = 1;
  if (names.length > 1 || keys.length > 1) {
    for (const name of names) {
      const node = isStdin(name) ? null : fs.has(name, ctx.sh.cred, ctx.sh.cwd);
      if (isStdin(name) ? ctx.in.file : node?.type === 'f') size += node ? fs.sizeOf(node) : byteLength(ctx.in.text); else if (node || isStdin(name)) width = 7;
    }
    width = Math.max(width, String(size).length);
  }
  const line = (n: number[], name: string) => ctx.out(`${n.map(v => String(v).padStart(width)).join(' ')}${name ? ` ${name}` : ''}\n`);
  const total = keys.map(() => 0);
  let status = 0;
  for (const name of names) {
    const text = await load(ctx, name);
    if (text === null) { status = 1; if (fs.has(name, ctx.sh.cred, ctx.sh.cwd)?.type === 'd') line(keys.map(() => 0), name); continue; }
    const n = keys.map(key => {
      switch (key) {
        case 'l': return text.split('\n').length - 1;
        case 'w': return text.match(/[^\s\u0085\u00a0]+/g)?.length ?? 0;
        case 'm': return [...text].filter(c => !isRaw(c)).length;
        case 'c': return byteLength(text);
      }
      return Math.max(0, ...text.split(/[\n\r\f]/).map(one => { let at = 0; for (const c of one) at = c === '\t' ? (Math.floor(at / 8) + 1) * 8 : at + charWidth(c); return at; }));
    });
    n.forEach((v, i) => { total[i] = keys[i] === 'L' ? Math.max(total[i], v) : total[i] + v; });
    if (o.get('total') !== 'only') line(n, o.rest.length ? name : '');
  }
  if (o.get('total') === 'only') ctx.out(`${total.join(' ')}\n`);
  else if ((names.length > 1 && o.get('total') !== 'never') || o.get('total') === 'always') line(total, 'total');
  return status;
}

async function nl(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['b|body-numbering=', 'h|header-numbering=', 'f|footer-numbering=', 'n|number-format=', 'w|number-width=', 's|number-separator=', 'v|starting-line-number=', 'i|line-increment=', 'l|join-blank-lines=', 'p|no-renumber', '!d|section-delimiter='], { usage: '[OPTION]... [FILE]...', does: '行に番号を付けて出します（空の行には、ふつうは付けません）。' });
  const integer = (key: string, fallback: number, what: string) => { const v = o.get(key); if (v !== undefined && !/^-?\d+$/.test(v)) throw plain(ctx, `invalid ${what}: ‘${v}’`); return v === undefined ? fallback : Number(v); };
  const width = integer('w', 6, 'line number field width'), start = integer('v', 1, 'starting line number'), step = integer('i', 1, 'line number increment'), joined = integer('l', 1, 'line number of blank lines');
  if (width < 1) throw plain(ctx, `invalid line number field width: ‘${width}’: Numerical result out of range`);
  const sep = o.get('s') ?? '\t', format = o.get('n') ?? 'rn';
  if (!['ln', 'rn', 'rz'].includes(format)) throw bad(ctx, `invalid line numbering format: ‘${format}’`);
  const style = (key: string, fallback: string, what: string) => {
    const v = o.get(key) ?? fallback;
    if (!/^[atnp]/.test(v)) throw bad(ctx, `invalid ${what} numbering style: ‘${v}’`);
    const re = v[0] === 'p' ? posixRegex(v.slice(1)) : null;
    return (line: string, blanks: number) => v[0] === 'a' ? line !== '' || blanks % joined === 0 : v[0] === 't' ? line !== '' : re?.test(line) ?? false;
  };
  const styles = [style('h', 'n', 'header'), style('b', 't', 'body'), style('f', 'n', 'footer')];
  const { text, status } = await loadAll(ctx, o.rest);
  let n = start, section = 1, blanks = 0, out = '';
  for (const line of linesOf(text)) {
    const at = ['\\:\\:\\:', '\\:\\:', '\\:'].indexOf(line);
    if (at >= 0) { section = at; if (at === 0 && !o.has('p')) n = start; out += '\n'; continue; }
    blanks = line === '' ? blanks + 1 : 0;
    if (styles[section](line, blanks)) {
      const shown = format === 'ln' ? String(n).padEnd(width) : format === 'rz' ? `${n < 0 ? '-' : ''}${String(Math.abs(n)).padStart(n < 0 ? width - 1 : width, '0')}` : String(n).padStart(width);
      out += `${shown}${sep}${line}\n`; n += step; blanks = 0;
    } else out += `${' '.repeat(width + sep.length)}${line}\n`;
  }
  ctx.out(out);
  return status;
}

async function tee(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['a|append', 'i|ignore-interrupts', 'p', 'output-error=?'], { usage: '[OPTION]... [FILE]...', does: '標準入力を、標準出力とファイルの両方に書きます。' });
  let status = 0;
  const files = o.rest.filter(name => {
    try { write(ctx, name, '', o.has('a')); return true; } catch (error) { if (!(error instanceof FsError)) throw error; ctx.fail(`${shownName(name)}: ${error.message}`); status = 1; return false; }
  });
  const copy = (text: string) => { ctx.out(text); for (const name of files) write(ctx, name, text, true); };
  if (!ctx.in.tty) { copy(await ctx.in.all()); return status; }
  for (;;) { const line = await ctx.in.readLine(); if (line === null) return status; copy(`${line}\n`); }
}

// cut, tr
// The list of -b, -c and -f: "1,3-5,7-".
function ranges(ctx: Ctx, list: string, fields: boolean): (n: number) => boolean {
  const one = (text: string) => { if (/^\d+$/.test(text)) { if (Number(text) === 0) throw bad(ctx, fields ? 'fields are numbered from 1' : 'byte/character positions are numbered from 1'); return Number(text); } return null; };
  const spans = list.split(/[, ]/).map(part => {
    if (part === '') throw bad(ctx, fields ? 'fields are numbered from 1' : 'byte/character positions are numbered from 1');
    if (part === '-') throw bad(ctx, 'invalid range with no endpoint: -');
    if (part.split('-').length > 2) throw bad(ctx, fields ? 'invalid field range' : 'invalid byte or character range');
    const [a, b] = part.split('-');
    const strange = [a, b].find(end => end && !/^\d+$/.test(end));
    if (strange) { const rest = /^\d*(.*)$/s.exec(strange)![1]; throw bad(ctx, fields ? `invalid field value ‘${rest}’` : `invalid byte/character position ‘${rest}’`); }
    const from = a === '' ? 1 : one(a)!, to = b === undefined ? from : b === '' ? Infinity : one(b)!;
    if (to < from) throw bad(ctx, 'invalid decreasing range');
    return [from, to];
  });
  return n => spans.some(([from, to]) => n >= from && n <= to);
}
async function cut(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['b|bytes=', 'c|characters=', 'f|fields=', 'd|delimiter=', 's|only-delimited', 'complement', 'output-delimiter=', 'n', 'z|zero-terminated'], { usage: 'OPTION... [FILE]...', does: '各行から、決めた場所だけを取り出します。' });
  const lists = o.list.filter(([key]) => 'bcf'.includes(key));
  if (lists.length > 1) throw bad(ctx, 'only one list may be specified');
  const d = o.get('d');
  if (d !== undefined && bin(d).length > 1) throw bad(ctx, 'the delimiter must be a single character');
  if (!lists.length) throw bad(ctx, 'you must specify a list of bytes, characters, or fields');
  const fields = lists[0][0] === 'f', inside = ranges(ctx, lists[0][1], fields);
  if (!fields && d !== undefined) throw bad(ctx, 'an input delimiter may be specified only when operating on fields');
  if (!fields && o.has('s')) throw bad(ctx, 'suppressing non-delimited lines makes sense\n\tonly when operating on fields');
  const keep = (n: number) => inside(n) !== o.has('complement'), end = o.has('z') ? '\u0000' : '\n', join = o.get('output-delimiter');
  const { text, status } = await loadAll(ctx, o.rest);
  let out = '';
  for (const line of linesOf(text, end)) {
    if (fields) {
      const parts = line.split(d === '' ? '\u0000' : d ?? '\t');
      if (parts.length === 1) { if (!o.has('s')) out += line + end; continue; }
      out += parts.filter((_, i) => keep(i + 1)).join(join ?? d ?? '\t') + end;
    } else {
      let taken = '', before = false;
      // AlmaLinux's cut knows letters; Ubuntu's -c counts bytes, as -b does.
      const letters = ctx.m.distro === 'rhel' && lists[0][0] === 'c';
      [...letters ? line : bin(line)].forEach((c, i) => { const now = keep(i + 1); if (now) { if (join !== undefined && taken && !before) taken += letters ? join : bin(join); taken += c; } before = now; });
      out += (letters ? taken : unbin(taken)) + end;
    }
  }
  ctx.out(out);
  return status;
}

const ESCAPES: Record<string, string> = { a: '\u0007', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', '\\': '\\' };
const CLASSES: Record<string, string> = Object.fromEntries(['alnum', 'alpha', 'blank', 'cntrl', 'digit', 'graph', 'lower', 'print', 'punct', 'space', 'upper', 'xdigit'].map(name => {
  const re = new RegExp(`[${classBody(`[:${name}:]`)}]`);
  return [name, Array.from({ length: 128 }, (_, n) => String.fromCharCode(n)).filter(c => re.test(c)).join('')];
}));
interface TrSet { chars: string; classes: { at: number; name: string }[]; fill: number }
function trSet(ctx: Ctx, source: string, length = 0): TrSet {
  const text = bin(source);
  let chars = '', i = 0, fill = -1;
  const classes: TrSet['classes'] = [];
  const one = (): string => {
    if (text[i] !== '\\') return text[i++];
    const octal = /^\\([0-7]{1,3})/.exec(text.slice(i));
    if (octal) { i += octal[0].length; return String.fromCharCode(parseInt(octal[1], 8) & 255); }
    const c = text[i + 1];
    if (c === undefined) { ctx.fail('warning: an unescaped backslash at end of string is not portable'); i++; return '\\'; }
    i += 2;
    return ESCAPES[c] ?? c;
  };
  while (i < text.length) {
    const named = /^\[:([a-z]*):\]/.exec(text.slice(i));
    if (named) { if (!(named[1] in CLASSES)) throw plain(ctx, `invalid character class ‘${named[1]}’`); classes.push({ at: chars.length, name: named[1] }); chars += CLASSES[named[1]]; i += named[0].length; continue; }
    const repeat = /^\[(\\?.)\*(\d*)\]/s.exec(text.slice(i));
    if (repeat) { const c = repeat[1].length > 1 ? ESCAPES[repeat[1][1]] ?? repeat[1][1] : repeat[1]; if (Number(repeat[2])) chars += c.repeat(parseInt(repeat[2], repeat[2].startsWith('0') ? 8 : 10)); else { fill = chars.length; chars += c; } i += repeat[0].length; continue; }
    const from = one();
    if (text[i] !== '-' || i + 1 >= text.length) { chars += from; continue; }
    i++;
    const to = one();
    if (to < from) throw plain(ctx, `range-endpoints of '${from}-${to}' are in reverse collating sequence order`);
    for (let c = from.charCodeAt(0); c <= to.charCodeAt(0); c++) chars += String.fromCharCode(c);
  }
  // [x*] is as long as it takes to reach the first set's length.
  if (fill >= 0) { const more = length - chars.length; chars = chars.slice(0, fill) + (more >= 0 ? chars[fill].repeat(more + 1) : '') + chars.slice(fill + 1); }
  return { chars, classes, fill };
}
async function tr(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['c|C|complement', 'd|delete', 's|squeeze-repeats', 't|truncate-set1'], { usage: '[OPTION]... STRING1 [STRING2]', does: '標準入力の文字を、置きかえるか、つめるか、消します。', first: true });
  const del = o.has('d'), squeeze = o.has('s'), [a, b, ...more] = o.rest;
  if (a === undefined) throw bad(ctx, 'missing operand');
  if (b === undefined && del === squeeze) throw bad(ctx, `missing operand after ‘${a}’\nTwo strings must be given when ${del ? 'both deleting and squeezing repeats' : 'translating'}.`);
  if (b !== undefined && del && !squeeze) throw bad(ctx, `extra operand ‘${b}’\nOnly one string may be given when deleting without squeezing repeats.`);
  if (more.length) throw bad(ctx, `extra operand ‘${more[0]}’`);
  let one = trSet(ctx, a);
  if (o.has('c')) { const inside = new Set(one.chars); one = { chars: Array.from({ length: 256 }, (_, n) => String.fromCharCode(n)).filter(c => !inside.has(c)).join(''), classes: [], fill: -1 }; }
  const two = b === undefined ? null : trSet(ctx, b, one.chars.length);
  const translate = !del && two !== null;
  const table = new Map<string, string>();
  if (translate) {
    if (!two.chars && !o.has('t')) throw plain(ctx, 'when not truncating set1, string2 must be non-empty');
    for (const { name, at } of two.classes) {
      if (name !== 'upper' && name !== 'lower') throw plain(ctx, "when translating, the only character classes that may appear in\nstring2 are 'upper' and 'lower'");
      if (!one.classes.some(other => other.at === at && (other.name === 'upper' || other.name === 'lower'))) throw plain(ctx, 'misaligned [:upper:] and/or [:lower:] construct');
    }
    for (let i = 0; i < one.chars.length; i++) { const to = two.chars[i] ?? (o.has('t') ? undefined : two.chars.at(-1)); if (to !== undefined) table.set(one.chars[i], to); }
  }
  const first = new Set(one.chars), last = new Set((two ?? one).chars);
  const run = (text: string) => {
    let out = '', previous = '';
    for (const c of bin(text)) {
      if (del && first.has(c)) continue;
      const now = translate ? table.get(c) ?? c : c;
      if (squeeze && now === previous && last.has(now)) continue;
      out += now; previous = now;
    }
    return unbin(out);
  };
  if (!ctx.in.tty) { ctx.out(run(await ctx.in.all())); return 0; }
  for (;;) { const line = await ctx.in.readLine(); if (line === null) return 0; ctx.out(run(`${line}\n`)); }
}

async function uniq(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['c|count', 'd|repeated', 'D', 'u|unique', 'i|ignore-case', 'f|skip-fields=', 's|skip-chars=', 'w|check-chars=', 'z|zero-terminated', '!group=?', '!all-repeated=?'], { usage: '[OPTION]... [INPUT [OUTPUT]]', does: '続いている同じ行を、1つにまとめます（離れた同じ行は、先に sort で並べる）。' });
  if (o.rest.length > 2) throw bad(ctx, `extra operand ‘${o.rest[2]}’`);
  const size = (key: string, what: string) => { const v = o.get(key); if (v !== undefined && !/^\d+$/.test(v)) throw plain(ctx, `${v}: invalid number of ${what}`); return v === undefined ? undefined : Number(v); };
  const f = size('f', 'fields to skip') ?? 0, s = size('s', 'bytes to skip') ?? 0, w = size('w', 'bytes to compare');
  if (o.has('c') && o.has('D')) throw bad(ctx, 'printing all duplicated lines and repeat counts is meaningless');
  const key = (line: string) => {
    let k = line;
    for (let i = 0; i < f; i++) k = k.replace(/^[ \t]*[^ \t]*/, '');
    if (s || w !== undefined) k = bin(k).slice(s, w === undefined ? undefined : s + w);
    return o.has('i') ? k.toUpperCase() : k;
  };
  const end = o.has('z') ? '\u0000' : '\n', name = o.rest[0] ?? '-';
  const text = await load(ctx, name, (n, why) => why === 'Is a directory' ? `error reading '${n}': ${why}` : `${n}: ${why}`);
  if (text === null) return 1;
  let out = '', group: string[] = [];
  const flush = () => {
    if (!group.length) return;
    const n = group.length;
    if (o.has('D')) { if (n > 1) out += group.map(line => line + end).join(''); } else if (!((o.has('d') && n < 2) || (o.has('u') && n > 1))) out += `${o.has('c') ? `${String(n).padStart(7)} ` : ''}${group[0]}${end}`;
  };
  for (const line of linesOf(text, end)) { if (group.length && key(line) === key(group[0])) group.push(line); else { flush(); group = [line]; } }
  flush();
  if (o.rest[1] && o.rest[1] !== '-') write(ctx, o.rest[1], out); else ctx.out(out);
  return 0;
}

// Joining
const unescape = (text: string) => text.replace(/\\(.)/gs, (_, c: string) => c === '0' ? '' : ESCAPES[c] ?? c);
async function paste(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['d|delimiters=', 's|serial', 'z|zero-terminated'], { usage: '[OPTION]... [FILE]...', does: '複数のファイルの同じ行どうしを、横につなげます。' });
  // "\0" stands for no delimiter, so the list is kept apart.
  const delimiters = (o.get('d') ?? '\t').match(/\\.|[^\\]/gsu)?.map(unescape) ?? [''], end = o.has('z') ? '\u0000' : '\n', names = o.rest.length ? o.rest : ['-'];
  let status = 0;
  // Several - take turns at the lines of standard input.
  const stdin = names.some(isStdin) ? linesOf(await ctx.in.all(), end) : [];
  const files: string[][] = [];
  for (const name of names) {
    if (isStdin(name)) { files.push(stdin); continue; }
    const text = await load(ctx, name);
    if (text === null) { status = 1; if (!o.has('s')) return 1; continue; }
    files.push(linesOf(text, end));
  }
  const glue = (parts: string[]) => parts.map((part, i) => i ? delimiters[(i - 1) % delimiters.length] + part : part).join('') + end;
  if (o.has('s')) { files.forEach(lines => ctx.out(glue(lines.splice(0)))); return status; }
  let out = '';
  while (files.some(lines => lines.length)) out += glue(files.map(lines => lines.shift() ?? ''));
  ctx.out(out);
  return status;
}

async function join(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['1=', '2=', 'j=', 't=', 'a=', 'v=', 'o=', 'e=', 'i|ignore-case', 'header', 'check-order', 'nocheck-order', '!z|zero-terminated'], { usage: '[OPTION]... FILE1 FILE2', does: '2つのファイルを、同じ値の列でつなげます（どちらも、その列で並べておく）。' });
  if (o.rest.length < 2) throw bad(ctx, o.rest.length ? `missing operand after ‘${o.rest[0]}’` : 'missing operand');
  if (o.rest.length > 2) throw bad(ctx, `extra operand '${o.rest[2]}'`);
  const field = (key: string) => { const v = o.get(key) ?? o.get('j') ?? '1'; if (!/^[1-9]\d*$/.test(v)) throw plain(ctx, `invalid field number: ‘${v}’`); return Number(v) - 1; };
  const on = [field('1'), field('2')], t = o.get('t'), empty = o.get('e') ?? '';
  if (t !== undefined && [...t].length > 1 && t !== '\\0') throw plain(ctx, `multi-character tab ‘${t}’`);
  const show = [false, false];
  for (const [key, v] of o.list) if (key === 'a' || key === 'v') { if (v !== '1' && v !== '2') throw plain(ctx, `invalid field number: ‘${v}’`); show[Number(v) - 1] = true; }
  const layout = o.get('o') === undefined || o.get('o') === 'auto' ? null : o.list.filter(([key]) => key === 'o').flatMap(([, v]) => v.split(/[ ,]/)).map(spec => {
    if (spec === '0') return null;
    const m = /^([12])\.([1-9]\d*)$/.exec(spec);
    if (!m) throw plain(ctx, /^[12]/.test(spec) ? `invalid field specifier: ‘${spec}’` : `invalid file number in field spec: ‘${spec}’`);
    return [Number(m[1]) - 1, Number(m[2]) - 1];
  });
  const files: { fields: string[]; line: string }[][] = [];
  for (const name of o.rest) {
    const text = await load(ctx, name);
    if (text === null) return 1;
    files.push(linesOf(text).map(line => ({ line, fields: t === undefined ? line.split(/[ \t]+/).filter((part, i) => i > 0 || part !== '') : line.split(t) })));
  }
  const fold = (text: string) => o.has('i') ? text.toUpperCase() : text, key = (side: number, at: number) => fold(files[side][at].fields[on[side]] ?? '');
  const glue = t ?? ' ', order = collation(ctx.m, ctx.sh);
  const print = (a: string[] | null, b: string[] | null) => {
    const common = (a ? a[on[0]] : b![on[1]]) ?? '';
    const row = layout ? layout.map(spec => spec ? (spec[0] ? b : a)?.[spec[1]] || empty : common || empty)
      : [common, ...(a ?? []).filter((_, i) => i !== on[0]), ...(b ?? []).filter((_, i) => i !== on[1])];
    ctx.out(`${row.join(glue)}\n`);
  };
  let i = 0, j = 0, unordered = false, unpaired = false;
  const told = [false, false];
  // Complains once a line comes before the one above it, but only when some line had no partner.
  const check = (side: number, at: number) => {
    if (told[side] || at < 1 || at >= files[side].length || o.has('nocheck-order') || !(unpaired || o.has('check-order')) || (o.has('header') && at === 1) || order(key(side, at - 1), key(side, at)) <= 0) return;
    told[side] = unordered = true;
    ctx.fail(`${o.rest[side]}:${at + 1}: is not sorted: ${files[side][at].line}`);
  };
  if (o.has('header') && files[0].length && files[1].length) { print(files[0][0].fields, files[1][0].fields); i = j = 1; }
  while (i < files[0].length && j < files[1].length) {
    const x = key(0, i), y = key(1, j);
    if (x === y) {
      let m = i, n = j;
      while (m < files[0].length && key(0, m) === x) m++;
      while (n < files[1].length && key(1, n) === y) n++;
      if (!o.has('v')) for (let p = i; p < m; p++) for (let q = j; q < n; q++) print(files[0][p].fields, files[1][q].fields);
      i = m; j = n;
      check(0, i); check(1, j);
      continue;
    }
    if (order(x, y) < 0) { if (show[0]) print(files[0][i].fields, null); check(0, ++i); } else { if (show[1]) print(null, files[1][j].fields); check(1, ++j); }
    unpaired = true;
  }
  if (i < files[0].length || j < files[1].length) unpaired = true;
  for (; i < files[0].length; i++) { if (show[0]) print(files[0][i].fields, null); check(0, i + 1); }
  for (; j < files[1].length; j++) { if (show[1]) print(null, files[1][j].fields); check(1, j + 1); }
  if (unordered && !o.has('check-order')) ctx.fail('input is not in sorted order');
  return unordered ? 1 : 0;
}

async function comm(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['1', '2', '3', 'check-order', 'nocheck-order', 'output-delimiter=', 'total', '!z|zero-terminated'], { usage: '[OPTION]... FILE1 FILE2', does: '並べた2つのファイルを比べ、片方だけの行と、両方にある行を、列に分けて出します。' });
  if (o.rest.length < 2) throw bad(ctx, o.rest.length ? `missing operand after ‘${o.rest[0]}’` : 'missing operand');
  if (o.rest.length > 2) throw bad(ctx, `extra operand ‘${o.rest[2]}’`);
  const files: string[][] = [];
  for (const name of o.rest) { const text = await load(ctx, name); if (text === null) return 1; files.push(linesOf(text)); }
  const order = collation(ctx.m, ctx.sh), [a, b] = files, tab = o.get('output-delimiter') ?? '\t', counts = [0, 0, 0], told = [false, false];
  const print = (column: number, line: string) => { counts[column - 1]++; if (!o.has(String(column))) ctx.out(`${tab.repeat([1, 2].filter(other => other < column && !o.has(String(other))).length)}${line}\n`); };
  let i = 0, j = 0, unpaired = false, last = '';
  const check = (side: number, at: number) => {
    const lines = files[side];
    if (told[side] || at < 1 || at >= lines.length || o.has('nocheck-order') || !(unpaired || o.has('check-order')) || order(lines[at - 1], lines[at]) <= 0) return;
    told[side] = true; ctx.fail(`file ${side + 1} is not in sorted order`);
  };
  while (i < a.length || j < b.length) {
    last = j >= b.length || (i < a.length && order(a[i], b[j]) < 0) ? '1' : i >= a.length || order(b[j], a[i]) < 0 ? '2' : '3';
    if (last === '3') { print(3, a[i]); i++; j++; check(0, i); check(1, j); continue; }
    unpaired = true;
    if (last === '1') { print(1, a[i++]); check(0, i); } else { print(2, b[j++]); check(1, j); }
  }
  if (o.has('total')) ctx.out(`${counts.join(tab)}${tab}total\n`);
  if (!told[0] && !told[1]) return 0;
  ctx.fail('input is not in sorted order');
  return 1;
}

// Shape of lines
function tabStops(ctx: Ctx, list: string | undefined): (at: number) => number {
  const stops = (list ?? '8').split(/[, ]+/).map(part => {
    if (!/^\d+$/.test(part)) throw plain(ctx, `tab size contains invalid character(s): ‘${part}’`);
    if (Number(part) === 0) throw plain(ctx, 'tab size cannot be 0');
    return Number(part);
  });
  if (stops.length === 1) return at => (Math.floor(at / stops[0]) + 1) * stops[0];
  if (stops.some((stop, i) => i > 0 && stop <= stops[i - 1])) throw plain(ctx, 'tab sizes must be ascending');
  // After the last one, a tab is one space.
  return at => stops.find(stop => stop > at) ?? at + 1;
}
async function expand(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['t|tabs=', 'i|initial'], { usage: '[OPTION]... [FILE]...', does: 'タブを空白に直します。', digits: true });
  const next = tabStops(ctx, o.get('t') ?? o.get('digits')), { text, status } = await loadAll(ctx, o.rest);
  let out = '', at = 0, leading = true;
  for (const c of bin(text)) {
    if (c === '\t' && (leading || !o.has('i'))) { const to = next(at); out += ' '.repeat(to - at); at = to; continue; }
    if (c === '\n') { at = 0; leading = true; out += c; continue; }
    if (c !== ' ' && c !== '\t') leading = false;
    out += c; at = c === '\b' ? Math.max(0, at - 1) : c === '\t' ? next(at) : at + 1;
  }
  ctx.out(unbin(out));
  return status;
}
async function unexpand(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['a|all', 'first-only', 't|tabs='], { usage: '[OPTION]... [FILE]...', does: '行の先頭の空白を、タブに直します。' });
  const next = tabStops(ctx, o.get('t')), all = (o.has('a') || o.has('t')) && !o.has('first-only'), { text, status } = await loadAll(ctx, o.rest);
  const line = (source: string) => {
    let out = '', at = 0, held = '', leading = true, lone = false;
    for (const c of source) {
      if ((c === ' ' || c === '\t') && (leading || all)) {
        // A single space up to a stop becomes a tab only when more follow it.
        if (lone) { out += '\t'; held = ''; lone = false; }
        held += c;
        const stop = next(at);
        at = c === '\t' ? stop : at + 1;
        if (at === stop) { if (held.length > 1 || c === '\t') { out += '\t'; held = ''; } else lone = true; }
        continue;
      }
      out += held + c; held = ''; leading = lone = false; at++;
    }
    return out + held;
  };
  ctx.out(unbin(bin(text).split('\n').map(line).join('\n')));
  return status;
}

async function fold(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['w|width=', 's|spaces', 'b|bytes'], { usage: '[OPTION]... [FILE]...', does: '長い行を、決めた幅（ふつうは80）で折り返します。', digits: true });
  const given = o.get('w') ?? o.get('digits') ?? '80';
  if (!/^\d+$/.test(given)) throw plain(ctx, `invalid number of columns: ‘${given}’`);
  if (Number(given) === 0) throw plain(ctx, `invalid number of columns: ‘${given}’: Numerical result out of range`);
  // AlmaLinux's fold goes by columns, Ubuntu's by bytes.
  const wide = ctx.m.distro === 'rhel' && !o.has('b'), width = Number(given), { text, status } = await loadAll(ctx, o.rest);
  const step = (at: number, c: string) => o.has('b') ? at + 1 : c === '\b' ? Math.max(0, at - 1) : c === '\r' ? 0 : c === '\t' ? (Math.floor(at / 8) + 1) * 8 : at + (wide ? charWidth(c) : 1);
  const measure = (part: string) => { let at = 0; for (const c of part) at = step(at, c); return at; };
  const out = (wide ? text : bin(text)).split('\n').map(source => {
    const line = [...source];
    let done = '', held = '', at = 0;
    for (let i = 0; i < line.length; i++) {
      const c = line[i], now = step(at, c);
      if (now <= width || held === '') { held += c; at = now; continue; }
      const blank = o.has('s') ? Math.max(held.lastIndexOf(' '), held.lastIndexOf('\t')) : -1;
      if (blank >= 0) { done += `${held.slice(0, blank + 1)}\n`; held = held.slice(blank + 1); at = measure(held); } else { done += `${held}\n`; held = ''; at = 0; }
      i--;
    }
    return done + held;
  });
  ctx.out(wide ? out.join('\n') : unbin(out.join('\n')));
  return status;
}

// GNU fmt's choice of line ends: the cheapest way through the paragraph, lines near 93% of the width, no break after a lone word.
function fillParagraph(words: { text: string; space: number; period: boolean; punct: boolean; paren: boolean; final: boolean }[], first: number, other: number, max: number, goal: number): string {
  const sq = (n: number) => n * n, n = words.length;
  const lengths = words.map(word => byteLength(word.text));
  const best = new Array<number>(n + 1).fill(0), next = new Array<number>(n + 1).fill(n), lineLength = new Array<number>(n + 1).fill(0);
  const base = (i: number) => {
    let cost = sq(70);
    if (i > 0) {
      const p = words[i - 1];
      if (p.period) cost += p.final ? -sq(50) : sq(600);
      else if (p.punct) cost -= sq(40);
      else if (i > 1 && words[i - 2].final) cost += Math.trunc(sq(200) / (lengths[i - 1] + 2));
    }
    if (words[i].paren) cost -= sq(40); else if (words[i].final) cost += Math.trunc(sq(150) / (lengths[i] + 2));
    return cost;
  };
  for (let start = n - 1; start >= 0; start--) {
    let cheapest = Infinity, length = (start ? other : first) + lengths[start], w = start;
    do {
      w++;
      let cost = best[w];
      if (w < n) { cost += sq((goal - length) * 10); if (next[w] !== n) cost += Math.trunc(sq((length - lineLength[w]) * 10) / 2); }
      if (cost < cheapest) { cheapest = cost; next[start] = w; lineLength[start] = length; }
      if (w === n) break;
      length += words[w - 1].space + lengths[w];
    } while (length < max);
    best[start] = cheapest + base(start);
  }
  let out = '';
  for (let i = 0; i < n; i = next[i]) {
    out += ' '.repeat(i ? other : first);
    for (let w = i; w < next[i]; w++) out += words[w].text + (w + 1 < next[i] ? ' '.repeat(words[w].space) : '\n');
  }
  return out;
}
async function fmt(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['w|width=', 'g|goal=', 's|split-only', 'u|uniform-spacing', 'c|crown-margin', 't|tagged-paragraph', '!p|prefix='], { usage: '[-WIDTH] [OPTION]... [FILE]...', does: '段落ごとに、行の長さをそろえ直します（ふつうは75桁まで）。', digits: true });
  const given = o.get('w') ?? o.get('digits') ?? (o.get('g') ? String(Number(o.get('g')) + 10) : '75');
  if (!/^\d+$/.test(given)) throw plain(ctx, `invalid width: ‘${given}’`);
  if (Number(given) > 2500) throw plain(ctx, `invalid width: ‘${given}’: Numerical result out of range`);
  const width = Number(given), goal = o.has('g') ? Number(o.get('g')) : Math.trunc(width * 187 / 200), { text, status } = await loadAll(ctx, o.rest, (n, why) => why === 'Is a directory' ? 'read error' : cannotOpen(n, why));
  const lines = linesOf(text).map(line => ({ line, indent: /^[ \t]*/.exec(line)![0].replace(/\t/g, '        ').length, blank: !line.trim() }));
  let out = '';
  for (let i = 0; i < lines.length;) {
    if (lines[i].blank) { out += '\n'; i++; continue; }
    const first = lines[i].indent;
    let other = first, end = i + 1;
    if (!o.has('s')) {
      const next = lines[end] && !lines[end].blank ? lines[end].indent : null;
      if (o.has('c')) other = next ?? first; else if (o.has('t')) other = next !== null && next !== first ? next : first ? 0 : 3;
      while (end < lines.length && !lines[end].blank && lines[end].indent === other) end++;
    }
    const words = lines.slice(i, end).flatMap(({ line }) => [...line.trim().matchAll(/([^ \t]+)([ \t]*)/g)].map(([, word, space], k, all) => {
      const body = word.replace(/[)'"\]]+$/, ''), period = /[.?!]$/.test(body), eol = k === all.length - 1, final = period && (eol || space.length > 1);
      return { text: word, space: eol || o.has('u') ? final ? 2 : 1 : space.replace(/\t/g, '        ').length, period, final, punct: /[!-/:-@[-`{-~]$/.test(word), paren: /^[(['`"]/.test(word) };
    }));
    out += fillParagraph(words, first, other, width, goal);
    i = end;
  }
  ctx.out(out);
  return status;
}

async function split(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['l|lines=', 'b|bytes=', 'C|line-bytes=', 'n|number=', 'd', 'numeric-suffixes=?', 'x', 'a|suffix-length=', 'additional-suffix=', 'verbose', 'e|elide-empty-files', '!filter=', '!t|separator='], { usage: '[OPTION]... [FILE [PREFIX]]', does: 'ファイルを、決めた行数（ふつうは1000行）か大きさに分けて、xaa、xab、… に書きます。', digits: true });
  const ways = o.list.filter(([key]) => ['l', 'b', 'C', 'n', 'digits'].includes(key));
  if (ways.length > 1) throw bad(ctx, 'cannot split in more than one way');
  if (o.rest.length > 2) throw bad(ctx, `extra operand ‘${o.rest[2]}’`);
  const [way, amount] = ways[0] ?? ['l', '1000'], chunks = way === 'n' ? /^(?:([lr])\/)?(\d+)$/.exec(amount) : null, n = chunks ? Number(chunks[2]) : count(amount);
  if (!n) throw plain(ctx, `invalid number of ${way === 'l' || way === 'digits' ? 'lines' : way === 'n' ? 'chunks' : 'bytes'}: ‘${amount}’`);
  const name = o.rest[0] ?? '-', text = await load(ctx, name, (file, why) => why === 'Is a directory' ? `${file}: ${why}` : `cannot open '${file}' for reading: ${why}`);
  if (text === null) return 1;
  const lines = text.match(/[^\n]*\n|[^\n]+$/g) ?? [], data = bin(text);
  let parts: string[] = [];
  if (way === 'l' || way === 'digits') for (let i = 0; i < lines.length; i += n) parts.push(lines.slice(i, i + n).join(''));
  else if (way === 'b') for (let i = 0; i < data.length; i += n) parts.push(unbin(data.slice(i, i + n)));
  else if (way === 'C') { let held = ''; for (const line of lines) { if (held && bin(held + line).length > n) { parts.push(held); held = ''; } held += line; } if (held) parts.push(held); } else if (chunks![1] === 'r') parts = Array.from({ length: n }, (_, k) => lines.filter((_line, i) => i % n === k).join(''));
  else {
    const size = Math.floor(data.length / n), ends = Array.from({ length: n }, (_, k) => k === n - 1 ? data.length : size * (k + 1));
    if (chunks![1] === 'l') { parts = ends.map(() => ''); let at = 0; for (const line of lines) { parts[Math.max(0, ends.findIndex(end => at < end))] += line; at += bin(line).length; } } else ends.forEach((end, k) => parts.push(unbin(data.slice(size * k, end))));
  }
  if (o.has('e')) parts = parts.filter(part => part !== '');
  const numeric = o.has('d') || o.has('numeric-suffixes'), base = numeric ? 10 : o.has('x') ? 16 : 26, from = Number(o.get('numeric-suffixes') || 0);
  const digits = o.get('a') ? Number(o.get('a')) : Math.max(2, way === 'n' ? String((n - 1).toString(base)).length : 2);
  for (let k = 0; k < parts.length; k++) {
    let suffix = '', v = k + from;
    for (let i = 0; i < digits; i++) { const d = v % base; suffix = (base === 26 ? String.fromCharCode(97 + d) : d.toString(16)) + suffix; v = Math.floor(v / base); }
    if (v > 0) { ctx.fail('output file suffixes exhausted'); return 1; }
    const file = `${o.rest[1] ?? 'x'}${suffix}${o.get('additional-suffix') ?? ''}`;
    if (o.has('verbose')) ctx.out(`creating file '${file}'\n`);
    try { write(ctx, file, parts[k]); } catch (error) { if (!(error instanceof FsError)) throw error; return ctx.fail(`${file}: ${error.message}`); }
  }
  return 0;
}

async function column(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['t|table', 's|separator=', 'o|output-separator=', 'c|output-width=', 'x|fillrows', 'N|table-columns=', 'R|table-right=', 'L|keep-empty-lines', '!n|table-name=', '!J|json', '!H|table-hide=', '!E|table-noextreme=', '!W|table-wrap=', '!O|table-order=', '!T|table-truncate='], { usage: '[options] [<file>...]', does: '行を、列をそろえて出します。-t は、空白（-s で変えられる）で分けて表にします。', version: 'util-linux 2.39.3|2.37.4' });
  const { text, status } = await loadAll(ctx, o.rest, (n, why) => why === 'Is a directory' ? `read failed: ${why}` : `${n}: ${why}`);
  const lines = linesOf(text).filter(line => o.has('L') || line.trim() !== '');
  const wide = Number(o.get('c') ?? 0) || ctx.sh.host.columns || 80;
  if (!o.has('t')) {
    if (!lines.length) return status;
    const longest = Math.max(...lines.map(textWidth)), cell = (Math.floor(longest / 8) + 1) * 8;
    if (longest >= wide || wide < cell * 2 && lines.length) { ctx.out(lines.map(line => `${line}\n`).join('')); return status; }
    const columns = Math.floor(wide / cell), rows = Math.ceil(lines.length / columns);
    let out = '';
    for (let r = 0; r < rows; r++) {
      const row = o.has('x') ? lines.slice(r * columns, (r + 1) * columns) : lines.filter((_, i) => i % rows === r);
      row.forEach((entry, k) => { out += entry; if (k < row.length - 1) out += '\t'.repeat(Math.ceil((cell - textWidth(entry)) / 8)); });
      out += '\n';
    }
    ctx.out(out);
    return status;
  }
  const s = o.get('s');
  const rows = lines.map(line => {
    if (s !== undefined) { const parts: string[] = ['']; for (const c of line) if (s.includes(c)) parts.push(''); else parts[parts.length - 1] += c; return parts; }
    return line.split(/[ \t]+/).filter(Boolean);
  });
  if (o.has('N')) rows.unshift(o.get('N')!.split(','));
  const names = o.get('N')?.split(',') ?? [], right = new Set((o.get('R') ?? '').split(',').filter(Boolean).map(name => /^\d+$/.test(name) ? Number(name) - 1 : names.indexOf(name)));
  const count_ = Math.max(0, ...rows.map(row => row.length)), widths = Array.from({ length: count_ }, (_, i) => Math.max(0, ...rows.map(row => textWidth(row[i] ?? '')))), gap = o.get('o') ?? '  ';
  ctx.out(rows.map(row => `${widths.map((width, i) => { const cell = row[i] ?? '', pad = ' '.repeat(width - textWidth(cell)); return right.has(i) ? pad + cell : i === count_ - 1 ? cell : cell + pad; }).join(gap)}\n`).join(''));
  return status;
}

// Making text
async function seq(ctx: Ctx, args: string[]) {
  // Negative numbers are not options.
  const at = args.findIndex(arg => /^-[\d.]/.test(arg)), numbers = at < 0 ? [] : args.slice(at);
  const o = options(ctx, at < 0 ? args : args.slice(0, at), ['f|format=', 's|separator=', 'w|equal-width'], { usage: '[OPTION]... [FIRST [INCREMENT]] LAST', does: '数を、順に並べて出します。', first: true });
  const rest = [...o.rest, ...numbers];
  if (!rest.length) throw bad(ctx, 'missing operand');
  if (rest.length > 3) throw bad(ctx, `extra operand ‘${rest[3]}’`);
  for (const text of rest) if (!/^\s*[-+]?(\d+\.?\d*|\.\d+)(e[-+]?\d+)?$/i.test(text)) throw bad(ctx, `invalid floating point argument: ‘${text}’`);
  const last = rest[rest.length - 1], first = rest.length > 1 ? rest[0] : '1', step = rest.length > 2 ? rest[1] : '1';
  if (Number(step) === 0) throw bad(ctx, `invalid Zero increment value: ‘${step}’`);
  const places = (text: string) => /e/i.test(text) ? 0 : /\.(\d*)$/.exec(text)?.[1].length ?? 0;
  const digits = Math.max(places(first), places(step)), [a, b, d] = [Number(first), Number(last), Number(step)];
  const format = o.get('f'), directive = format === undefined ? null : /^((?:[^%]|%%)*)%([-+ 0#']*)(\d*)(?:\.(\d*))?([aefgEFG])((?:[^%]|%%)*)$/.exec(format);
  if (format !== undefined && !directive) {
    const m = /^(?:[^%]|%%)*%[-+ 0#']*\d*(?:\.\d*)?(.?)/.exec(format);
    throw !m ? plain(ctx, `format ‘${format}’ has no % directive`) : !m[1] ? plain(ctx, `format ‘${format}’ ends in %`) : /[aefgEFG]/.test(m[1]) ? plain(ctx, `format ‘${format}’ has too many % directives`) : plain(ctx, `format ‘${format}’ has unknown %${m[1]} directive`);
  }
  const width = o.has('w') ? Math.max(...[first, last].map(text => { const v = Number(text); return Math.trunc(Math.abs(v)).toString().length + (v < 0 || /^-/.test(text) ? 1 : 0); })) + (digits ? digits + 1 : 0) : 0;
  const show = (v: number) => {
    if (directive) {
      const [, before, flags, w, precision, letter, after] = directive;
      const body = letter.toLowerCase() === 'g' ? String(Number(v.toPrecision(Number(precision ?? 6) || 1))) : letter.toLowerCase() === 'e' ? v.toExponential(Number(precision ?? 6)).replace(/e([-+])(\d)$/, 'e$10$2') : v.toFixed(Number(precision ?? 6));
      const signed = flags.includes('+') && v >= 0 ? `+${body}` : body;
      return before.replace(/%%/g, '%') + (flags.includes('-') ? signed.padEnd(Number(w)) : flags.includes('0') ? (/^[-+]/.test(signed) ? signed[0] + signed.slice(1).padStart(Number(w) - 1, '0') : signed.padStart(Number(w), '0')) : signed.padStart(Number(w))) + after.replace(/%%/g, '%');
    }
    const text = v.toFixed(digits);
    return text.startsWith('-') ? `-${text.slice(1).padStart(width - 1, '0')}` : text.padStart(width, '0');
  };
  const total = Math.floor((b - a) / d + 1e-9), sep = o.get('s') ?? '\n';
  if (total < 0) return 0;
  let out = '';
  for (let k = 0; k <= total; k++) {
    out += (k ? sep : '') + show(a + k * d);
    if (k % 20000 === 19999) {
      ctx.out(out); out = '';
      await ctx.sh.breathe();
      if (k > 3_000_000) { ctx.err('seq: 練習用の環境では、ここまでにします\n'); return 1; }
    }
  }
  ctx.out(`${out}\n`);
  return 0;
}

async function yes(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, [], { usage: '[STRING]...', does: '止められるまで、同じ行（ふつうは y）を出し続けます。Ctrl+C で止まります。' });
  const line = `${o.rest.length ? o.rest.join(' ') : 'y'}\n`;
  // Whatever reads it takes what it needs; nothing here can run for ever.
  if ((ctx.io.get(1) as Output | undefined)?.nul) { await ctx.sh.spin(); return 0; }
  if (!ctx.outTty) { ctx.out(line.repeat(Math.max(10000, Math.min(LARGE / line.length, Math.max(ctx.sh.wanted('n'), Math.ceil(ctx.sh.wanted('c') / line.length)))))); return ctx.sh.piped ? 141 : 0; }
  for (let shown = 0; ; shown += 100) {
    ctx.out(line.repeat(100));
    if (ctx.sh.host.instant && shown >= 10000) throw new Killed(2);
    await ctx.sh.wait(0.05);
  }
}

async function factor(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['h|exponents'], { usage: '[OPTION] [NUMBER]...', does: '数を素因数分解します。' });
  const numbers = o.rest.length ? o.rest : (await ctx.in.all()).split(/\s+/).filter(Boolean);
  let status = 0;
  for (const text of numbers) {
    if (!/^\+?\d+$/.test(text)) { ctx.fail(`‘${text}’ is not a valid positive integer`); status = 1; continue; }
    if (text.length > 15) { ctx.fail(`‘${text}’: 練習用の環境では、15桁までの数にしてください`); status = 1; continue; }
    let n = Number(text);
    const found: number[] = [];
    for (let p = 2; p * p <= n; p += p === 2 ? 1 : 2) while (n % p === 0) { found.push(p); n /= p; }
    if (n > 1) found.push(n);
    const shown = o.has('h') ? [...new Set(found)].map(p => { const k = found.filter(q => q === p).length; return k > 1 ? `${p}^${k}` : String(p); }) : found;
    ctx.out(`${[`${Number(text)}:`, ...shown].join(' ')}\n`);
  }
  return status;
}

async function rev(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, [], { usage: '[options] [<file> ...]', does: '行ごとに、文字の並びを逆にします。', version: 'util-linux 2.39.3|2.37.4' });
  const { text, status } = await loadAll(ctx, o.rest, (n, why) => `cannot open ${n}: ${why}`);
  ctx.out(text.split('\n').map(line => [...line].reverse().join('')).join('\n'));
  return status;
}

async function shuf(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['n|head-count=', 'e|echo', 'i|input-range=', 'r|repeat', 'o|output=', '!z|zero-terminated', '!random-source='], { usage: '[OPTION]... [FILE]', does: '行を、でたらめな順に並べかえます。' });
  const range = o.get('i') === undefined ? null : /^(\d+)-(\d+)$/.exec(o.get('i')!), n = o.get('n') === undefined ? Infinity : count(o.get('n')!);
  if (o.has('i') && (!range || Number(range[2]) + 1 < Number(range[1]))) throw plain(ctx, `invalid input range: ‘${o.get('i')}’`);
  if (n === null) throw plain(ctx, `invalid line count: ‘${o.get('n')}’`);
  if (!o.has('e') && o.rest.length > (range ? 0 : 1)) throw bad(ctx, `extra operand ‘${o.rest[range ? 0 : 1]}’`);
  let lines: string[];
  if (range) { if (Number(range[2]) - Number(range[1]) > 1_000_000) throw unsupported(ctx, '100万より広い範囲'); lines = Array.from({ length: Number(range[2]) - Number(range[1]) + 1 }, (_, k) => String(Number(range[1]) + k)); } else if (o.has('e')) lines = o.rest;
  else { const text = await load(ctx, o.rest[0] ?? '-', (name, why) => why === 'Is a directory' ? `read error: ${why}` : `${name}: ${why}`); if (text === null) return 1; lines = linesOf(text); }
  const pick = () => Math.floor(ctx.m.world.random() * lines.length);
  if (o.has('r')) lines = lines.length ? Array.from({ length: Math.min(n, 10000) }, () => lines[pick()]) : [];
  else { for (let i = lines.length - 1; i > 0; i--) { const j = Math.floor(ctx.m.world.random() * (i + 1)); [lines[i], lines[j]] = [lines[j], lines[i]]; } lines = lines.slice(0, n); }
  const out = lines.map(line => `${line}\n`).join('');
  if (o.has('o')) write(ctx, o.get('o')!, out); else ctx.out(out);
  return 0;
}

textPrograms({ cat, tac, head, tail, wc, nl, tee, cut, tr, uniq, paste, join, comm, expand, unexpand, fold, fmt, split, column, seq, yes, factor, rev, shuf });
