// grep, and egrep and fgrep, which are grep -E and grep -F.
import type { Ctx, Output } from '../shell.ts';
import { globRegex } from '../expand.ts';
import { FsError, joinPath } from '../vfs.ts';
import { posixRegex, RegexError, type PosixRegExp } from '../regex.ts';
import { byteLength, inC, isRaw, isStdin, linesOf, options, plain, readFile, textPrograms } from './text-lib.ts';

const SPECS = ['E|extended-regexp', 'F|fixed-strings', 'G|basic-regexp', 'P|perl-regexp', 'e|regexp=', 'f|file=', 'i|y|ignore-case', 'no-ignore-case', 'w|word-regexp', 'x|line-regexp', 's|no-messages', 'v|invert-match', 'm|max-count=', 'b|byte-offset', 'n|line-number', 'line-buffered', 'H|with-filename', 'h|no-filename', 'label=', 'o|only-matching',
  'q|quiet|silent', 'binary-files=', 'a|text', 'I', 'd|directories=', 'r|recursive', 'R|dereference-recursive', 'include=', 'exclude=', 'exclude-dir=', 'L|files-without-match', 'l|files-with-matches', 'c|count', 'Z|null', 'B|before-context=', 'A|after-context=', 'C|context=', 'group-separator=', 'no-group-separator', 'color|colour=?', '!z|null-data', '!D|devices=', '!exclude-from=', '!T|initial-tab', '!U|binary'];
const USAGE = "Usage: grep [OPTION]... PATTERNS [FILE]...\nTry 'grep --help' for more information.\n";
const COLORS = { match: '01;31', name: '35', number: '32', separator: '36' };

const grep = (mode: 'E' | 'F' | '') => async (real: Ctx, args: string[]) => {
  const ctx: Ctx = { ...real, name: 'grep', fail: (message, status = 2) => { real.err(`grep: ${message}\n`); return status; } };
  const o = options(ctx, args, SPECS, { usage: '[OPTION]... PATTERNS [FILE]...', does: 'パターンに合う行を、ファイルから探して出します。', version: 'GNU grep) 3.11|3.6', status: 2, tail: USAGE, digits: true });
  const kinds = new Set([mode, ...o.list.map(([key]) => key)].filter(key => key && 'EFGP'.includes(key)));
  if (kinds.size > 1) throw plain(ctx, 'conflicting matchers specified', 2);
  const kind = o.list.findLast(([key]) => 'EFGP'.includes(key))?.[0] ?? mode;
  const size = (key: string) => { const v = o.get(key); if (v !== undefined && !/^\d+$/.test(v)) throw plain(ctx, `${v}: invalid context length argument`, 2); return v === undefined ? undefined : Number(v); };
  const around = size('C') ?? size('digits') ?? 0, before = size('B') ?? around, after = size('A') ?? around;
  if (o.has('m') && !/^-?\d+$/.test(o.get('m')!)) throw plain(ctx, 'invalid max count', 2);
  const max = o.has('m') && Number(o.get('m')) >= 0 ? Number(o.get('m')) : Infinity;

  // The patterns: -e and -f, or the first word.
  const files = [...o.rest], patterns: string[] = [];
  for (const [key, v] of o.list) {
    if (key === 'e') patterns.push(v);
    if (key === 'f') {
      try { patterns.push(...linesOf(isStdin(v) ? await ctx.in.all() : readFile(ctx, v))); } catch (error) { if (!(error instanceof FsError)) throw error; return ctx.fail(`${v}: ${error.message}`); }
    }
  }
  if (!o.has('e') && !o.has('f')) { const first = files.shift(); if (first === undefined) { ctx.err(USAGE); return 2; } patterns.push(first); }
  let re: PosixRegExp | null = null;
  const caseless = (o.list.findLast(([key]) => key === 'i' || key === 'no-ignore-case')?.[0]) === 'i';
  try {
    if (patterns.length) re = posixRegex(patterns.join('\n'), { extended: kind === 'E', fixed: kind === 'F', perl: kind === 'P', ignoreCase: caseless, global: true, asciiRanges: inC(ctx), whole: o.has('x') ? 'line' : o.has('w') ? 'word' : '' });
  } catch (error) { if (error instanceof RegexError) return ctx.fail(error.message); throw error; }
  for (const warning of re?.warnings ?? []) ctx.fail(`warning: ${warning}`);

  const recursive = o.has('r') || o.has('R') || o.get('d') === 'recurse', quiet = o.has('q'), list = o.list.findLast(([key]) => key === 'l' || key === 'L')?.[0];
  const when = o.get('color');
  if (when !== undefined && !['', 'auto', 'always', 'never', 'yes', 'force', 'no', 'none', 'tty', 'if-tty'].includes(when)) { ctx.err(USAGE); return 2; }
  const colored = when !== undefined && (['always', 'yes', 'force'].includes(when) || (['', 'auto', 'tty', 'if-tty'].includes(when) && ctx.outTty));
  const paint = (text: string, kind: keyof typeof COLORS) => colored && text ? `\x1b[${COLORS[kind]}m${text}\x1b[m` : text;
  const names = files.length ? files : [recursive ? '.' : '-'];
  const named = o.list.findLast(([key]) => key === 'H' || key === 'h')?.[0], withName = named ? named === 'H' : names.length > 1 || recursive;
  const invert = o.has('v'), only = o.has('o'), counting = o.has('c'), text = o.has('a') || o.get('binary-files') === 'text', skipBinary = o.has('I') || o.get('binary-files') === 'without-match';
  const context = ['A', 'B', 'C', 'digits'].some(key => o.has(key));
  const separator = o.has('no-group-separator') ? null : o.get('group-separator') ?? '--';
  const to = (ctx.io.get(1) as Output | undefined)?.ino;
  let found = false, failed = false, printed = false;
  const complain = (message: string) => { failed = true; if (!o.has('s')) ctx.fail(message); };

  // Looks through one file. `feed` takes a line and says whether to go on; `end` prints what is told once a file.
  const search = (name: string, binary: boolean) => {
    const label = name === '-' ? o.get('label') ?? '(standard input)' : name;
    let number = 0, hits = 0, offset = 0, left = 0, last = 0, stopped = false, told = false;
    const held: { line: string; number: number; offset: number }[] = [];
    const head = (mark: string, line: number, at: number) => (withName ? paint(label, 'name') + (o.has('Z') ? '\u0000' : paint(mark, 'separator')) : '') + (o.has('n') ? paint(String(line), 'number') + paint(mark, 'separator') : '') + (o.has('b') ? paint(String(at), 'number') + paint(mark, 'separator') : '');
    const show = (line: string, n: number, at: number, mark: string) => {
      // A gap since the last line shown.
      if (context && separator !== null && printed && (last === 0 || n > last + 1)) ctx.out(`${paint(separator, 'separator')}\n`);
      last = n; printed = true;
      ctx.out(`${head(mark, n, at)}${colored && (mark === ':') !== invert ? line.replace(re!, m => paint(m, 'match')) : line}\n`);
    };
    const feed = (line: string): boolean => {
      number++;
      const at = offset;
      offset += byteLength(line) + 1;
      const hit = re !== null && re.test(line);
      if (re) re.lastIndex = 0;
      if (stopped || hit === invert) {
        if (left > 0) { left--; if (!only) show(line, number, at, '-'); return !stopped || left > 0; }
        if (stopped) return false;
        if (before) { held.push({ line, number, offset: at }); if (held.length > before) held.shift(); }
        return true;
      }
      hits++; found = true;
      if (quiet || list) return false;
      if (!counting) {
        if (binary || (!text && isRaw(line))) { told = true; return false; }
        if (only) { if (!invert) for (const m of line.matchAll(re!)) if (m[0]) ctx.out(`${head(':', number, at + byteLength(line.slice(0, m.index)))}${paint(m[0], 'match')}\n`); printed = true; } else {
          for (const h of held.splice(0)) show(h.line, h.number, h.offset, '-');
          show(line, number, at, ':');
        }
        left = after;
      }
      if (hits >= max) { stopped = true; return !counting && left > 0; }
      return true;
    };
    const end = () => {
      if (quiet) return;
      if (list) { if ((hits > 0) === (list === 'l')) ctx.out(paint(label, 'name') + (o.has('Z') ? '\u0000' : '\n')); } else if (counting) ctx.out(`${withName ? paint(label, 'name') + paint(':', 'separator') : ''}${hits}\n`);
      if (told) ctx.out(`grep: ${label}: binary file matches\n`);
    };
    return { feed, end };
  };
  const matches = (key: string, name: string) => o.list.filter(([k]) => k === key).some(([, glob]) => globRegex(glob.replace(/\/+$/, '')).test(name));
  const wanted = (name: string) => {
    const base = name.split('/').pop()!;
    return !matches('exclude', base) && (!o.has('include') || matches('include', base));
  };
  const file = (name: string) => {
    let data: string;
    try {
      const { node } = ctx.m.fs.resolve(name, ctx.sh.cred, ctx.sh.cwd);
      if (node.type === 'd') { if (o.get('d') !== 'skip') complain(`${name}: Is a directory`); return; }
      if (node.ino === to && !quiet && !list && max > 1) { complain(`${name}: input file is also the output`); return; }
      data = readFile(ctx, name);
    } catch (error) { if (!(error instanceof FsError)) throw error; complain(`${name}: ${error.message}`); return; }
    const binary = !text && data.includes('\u0000');
    if (binary && skipBinary) return;
    const s = search(name, binary);
    if (max > 0) for (const line of linesOf(data)) if (!s.feed(line)) break;
    s.end();
  };
  const walk = (name: string, top: boolean) => {
    const node = ctx.m.fs.has(name, ctx.sh.cred, ctx.sh.cwd, top || o.has('R'));
    if (node?.type === 'l' || (!top && node && node.type !== 'd' && node.type !== 'f')) return;
    if (node?.type !== 'd') { if (wanted(name)) file(name); return; }
    if (matches('exclude-dir', name.split('/').pop()!)) return;
    if (!ctx.m.fs.can(node, 4, ctx.sh.cred)) { complain(`${name}: Permission denied`); return; }
    for (const child of ctx.m.fs.list(node)) { walk(name === '.' && !files.length ? child : joinPath(name, child), false); if (quiet && found) return; }
  };
  for (const name of names) {
    if (isStdin(name)) {
      const s = search('-', false);
      if (ctx.in.tty) { for (;;) { const line = await ctx.in.readLine(); if (line === null || !s.feed(line)) break; } s.end(); continue; }
      const data = await ctx.in.all(), binary = !text && data.includes('\u0000');
      const piped = binary ? search('-', true) : s;
      if (max > 0) for (const line of linesOf(data)) if (!piped.feed(line)) break;
      piped.end();
    } else if (recursive) walk(name, true); else if (wanted(name)) file(name);
    if (quiet && found) return 0;
  }
  // -L succeeds as -l does: when some line was selected.
  return failed ? 2 : found ? 0 : 1;
};

textPrograms({ grep: grep(''), egrep: grep('E'), fgrep: grep('F') });
