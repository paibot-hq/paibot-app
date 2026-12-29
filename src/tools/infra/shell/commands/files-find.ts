// Looking for files and commands: find, xargs, which, whereis, locate and updatedb.
import { bad, options, plain, unsupported } from './text-lib.ts';
import { basename, below, canEnter, canList, child, confirm, curly, dirname, filePrograms, find as resolve, FsError, isRoot, joinPath, lookup, message, modeString, mounted, names, now, parseMode, runProgram, shellQuote, type Inode } from './files-lib.ts';
import { WORDS } from './files-help.ts';
import { BUILTINS, Input, programs, PROGRAMS, Usage, type Ctx } from '../shell.ts';
import { globRegex, hasGlob, unescapeGlob } from '../expand.ts';
import { escapes } from '../parse.ts';
import { posixRegex, RegexError } from '../regex.ts';
import { ROOT } from '../vfs.ts';
import type { Machine } from '../machine.ts';
import { prepareLast } from '../world.ts';
import { formatDate, nanoseconds, parseDate } from '../zone.ts';

// The commands bash also has in itself, as the files of /usr/bin that find -exec and xargs run.
for (const name of ['echo', 'printf', 'test', '[', 'pwd', 'kill']) if (!PROGRAMS.has(name) && BUILTINS.has(name)) programs({ [name]: BUILTINS.get(name)! });

// find
interface Spot { path: string; name: string; node: Inode; raw: Inode; depth: number; top: string; full: string }
type Test = (spot: Spot) => boolean | Promise<boolean>;
const GLOBAL = new Set(['-maxdepth', '-mindepth', '-depth', '-d', '-xdev', '-mount', '-noleaf', '-ignore_readdir_race', '-noignore_readdir_race', '-warn', '-nowarn', '-help', '--help', '-version', '--version']);
const ONE = new Set(['-name', '-iname', '-path', '-wholename', '-ipath', '-iwholename', '-lname', '-ilname', '-regex', '-iregex', '-regextype', '-type', '-xtype', '-size', '-mtime', '-atime', '-ctime', '-mmin', '-amin', '-cmin', '-newer', '-anewer', '-cnewer', '-perm', '-user', '-group', '-uid', '-gid', '-links', '-inum', '-samefile', '-fstype', '-printf', '-maxdepth', '-mindepth']);
const KNOWN = new Set(['-fprint', '-fprint0', '-fprintf', '-fls', '-context', '-used', '-files0-from', '-D']);

class Quit extends Error {}
async function find(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, { fs } = m;
  let i = 0, status = 0, links: 'P' | 'L' | 'H' = 'P';
  const stop = (text: string): Usage => new Usage(`find: ${text}\n`, 1);
  while (/^-[PLH]$|^-O\d$/.test(args[i] ?? '')) { if (/^-[PLH]$/.test(args[i])) links = args[i][1] as 'P' | 'L' | 'H'; i++; }
  const starts: string[] = [];
  while (i < args.length && !/^-./.test(args[i]) && !['(', ')', '!', ','].includes(args[i])) starts.push(args[i++]);
  if (!starts.length) starts.push('.');

  let maxDepth = Infinity, minDepth = 0, after = false, xdev = false, acted = false, regextype = 'emacs', daystart = false;
  let pruned = false, firstTest = '';
  const batches: { words: string[]; paths: string[]; dir: boolean; flush: () => Promise<void> }[] = [];
  const cannotRun = (word: string, result: null | 'denied') => { ctx.fail(`${curly(word)}: ${result === null ? 'No such file or directory' : 'Permission denied'}`); };

  // A number with + (more) or - (less).
  const compare = (option: string, text: string, value: (spot: Spot) => number): Test => {
    const n = /^([-+]?)(\d+)$/.exec(text);
    if (!n) throw stop(`invalid argument \`${text}' to \`${option}'`);
    const want = Number(n[2]);
    return spot => { const v = value(spot); return n[1] === '+' ? v > want : n[1] === '-' ? v < want : v === want; };
  };
  const age = (option: string, text: string, key: 'mtime' | 'atime' | 'ctime', unit: number): Test => {
    const n = /^([-+]?)(\d+(?:\.\d+)?)$/.exec(text);
    if (!n) throw stop(`invalid argument \`${text}' to \`${option}'`);
    const want = Number(n[2]);
    const base = daystart ? parseDate(m, sh, 'tomorrow 00:00')! : now(ctx);
    return ({ node }) => {
      const old = base - node[key];
      if (unit === 60_000) return n[1] === '+' ? old > want * unit : n[1] === '-' ? old < want * unit : old < want * unit && old >= (want - 1) * unit;
      const days = Math.floor(old / unit);
      return n[1] === '+' ? days > want : n[1] === '-' ? days < want : days === want;
    };
  };
  const reference = (path: string): Inode => { try { return resolve(ctx, path).node; } catch (error) { throw stop(`${curly(path)}: ${message(error)}`); } };
  const print = (text: string) => { ctx.out(text); return true; };
  const longLine = ({ path, node }: Spot) => `${String(node.ino).padStart(9)} ${String(fs.blocks(node)).padStart(6)} ${modeString(node)} ${String(node.nlink).padStart(3)} ${m.userName(node.uid).padEnd(8)} ${m.groupName(node.gid).padEnd(8)} ${node.rdev ? `${node.rdev[0]}, ${String(node.rdev[1]).padStart(3)}`.padStart(8) : String(fs.sizeOf(node)).padStart(8)} ${formatDate(m, sh, node.mtime, now(ctx) - node.mtime < 15778476_000 && node.mtime <= now(ctx) ? '%b %e %H:%M' : '%b %e  %Y')} ${path.replace(/[\\ ]/g, '\\$&')}${node.type === 'l' ? ` -> ${node.target}` : ''}\n`;

  const execution = (option: string): Test => {
    const words: string[] = [];
    let plus = false, closed = false;
    while (i < args.length) {
      const word = args[i++];
      if (word === ';') { closed = true; break; }
      if (word === '+' && words[words.length - 1] === '{}' && !option.startsWith('-ok')) { plus = closed = true; break; }
      words.push(word);
    }
    if (!closed || !words.length) throw stop(`missing argument to \`${option}'`);
    const dir = option.endsWith('dir');
    acted = true;
    const at = (spot: Spot) => dir ? { file: spot.depth === 0 && spot.path === '/' ? '/' : `./${spot.name}`, cwd: dirname(spot.full) } : { file: spot.path, cwd: undefined };
    if (plus) {
      const batch = { words: words.slice(0, -1), paths: [] as string[], dir, flush: async () => {
        if (!batch.paths.length) return;
        const list = batch.paths.splice(0);
        const result = await runProgram(ctx, [...batch.words, ...list], { cwd: batch.cwd });
        if (result === null || result === 'denied') cannotRun(words[0], result);
        if (result !== 0) status = 1;
      }, cwd: undefined as string | undefined };
      batches.push(batch);
      return async spot => { const { file, cwd } = at(spot); if (batch.cwd !== cwd) { await batch.flush(); batch.cwd = cwd; } batch.paths.push(file); return true; };
    }
    return async spot => {
      const { file, cwd } = at(spot);
      const line = words.map(word => word.replaceAll('{}', file));
      if (option.startsWith('-ok') && !await confirm(ctx, `< ${words[0]} ... ${spot.path} > ? `)) return false;
      const result = await runProgram(ctx, line, { cwd });
      if (result === null || result === 'denied') { cannotRun(line[0], result); return false; }
      return result === 0;
    };
  };

  const primary = (option: string): Test => {
    let value = '';
    if (ONE.has(option) || option.startsWith('-newer')) {
      if (i >= args.length) throw stop(`missing argument to \`${option}'`);
      value = args[i++];
    }
    if (GLOBAL.has(option)) {
      if (firstTest && /^-(m(ax|in)depth|depth|d|xdev|mount)$/.test(option)) ctx.fail(`warning: you have specified the global option ${option} after the argument ${firstTest}, but global options are not positional, i.e., ${option} affects tests specified before it as well as those specified after it.  Please specify global options before other arguments.`);
    } else firstTest ||= option;
    switch (option) {
      case '-maxdepth': case '-mindepth': {
        if (!/^\d+$/.test(value)) throw stop(`Expected a positive decimal integer argument to ${option}, but got ${curly(value)}`);
        if (option === '-maxdepth') maxDepth = Number(value); else minDepth = Number(value);
        return () => true;
      }
      case '-depth': case '-d': after = true; return () => true;
      case '-xdev': case '-mount': xdev = true; return () => true;
      case '-noleaf': case '-ignore_readdir_race': case '-noignore_readdir_race': case '-warn': case '-nowarn': return () => true;
      case '-daystart': daystart = true; return () => true;
      case '-follow': links = 'L'; return () => true;
      case '-regextype': regextype = value; return () => true;
      case '-name': case '-iname': { const re = new RegExp(globRegex(value).source, option === '-iname' ? 'iu' : 'u'); return spot => re.test(spot.name); }
      case '-path': case '-wholename': case '-ipath': case '-iwholename': { const re = new RegExp(globRegex(value).source, option.startsWith('-i') ? 'iu' : 'u'); return spot => re.test(spot.path); }
      case '-lname': case '-ilname': { const re = new RegExp(globRegex(value).source, option === '-ilname' ? 'iu' : 'u'); return spot => spot.node.type === 'l' && re.test(spot.node.target!); }
      case '-regex': case '-iregex': {
        const extended = regextype !== 'emacs' && regextype !== 'findutils-default' && !regextype.endsWith('basic') && regextype !== 'grep' && regextype !== 'sed';
        // Emacs' own kind has + and ? as operators, and \( \| \).
        const source = extended || regextype.endsWith('basic') || ['grep', 'sed'].includes(regextype) ? value : value.replace(/\\[\s\S]|\[[^\]]*\]|[+?{}]/g, part => part === '+' || part === '?' ? `\\${part}` : part);
        try { const re = posixRegex(source, { extended, ignoreCase: option === '-iregex', whole: 'line' }); return spot => { re.lastIndex = 0; return re.test(spot.path); }; } catch (error) { if (error instanceof RegexError) throw stop(`failed to compile regular expression '${value}': ${error.message}`); throw error; }
      }
      case '-type': case '-xtype': {
        const kinds = value.split(',');
        for (const kind of kinds) if (!/^[bcdpflsD]$/.test(kind)) throw stop(kind.length > 1 ? `Must separate multiple arguments to ${option} using: ','` : `Unknown argument to ${option}: ${kind}`);
        if (option === '-type') return spot => kinds.includes(spot.node.type);
        return spot => { if (spot.raw.type !== 'l') return kinds.includes(spot.node.type); if (links === 'L') return kinds.includes('l'); const to = lookup(ctx, spot.path); return kinds.includes(to ? to.type : 'l'); };
      }
      case '-size': {
        const n = /^([-+]?)(\d+)([bcwkMG]?)$/.exec(value);
        if (!n) { const last = value.slice(-1); throw stop(/\d$/.test(value) || 'bcwkMG'.includes(last) ? `Invalid argument \`${value}' to -size` : `invalid -size type \`${last}'`); }
        const unit = ({ c: 1, w: 2, k: 1024, M: 1024 ** 2, G: 1024 ** 3 } as Record<string, number>)[n[3]] ?? 512;
        return compare('-size', n[1] + n[2], spot => Math.ceil(fs.sizeOf(spot.node) / unit));
      }
      case '-empty': return ({ node }) => node.type === 'd' ? canList(ctx, node) && node.entries!.size === 0 : node.type === 'f' && fs.sizeOf(node) === 0;
      case '-mtime': case '-atime': case '-ctime': return age(option, value, option.slice(1) as 'mtime', 86400_000);
      case '-mmin': case '-amin': case '-cmin': return age(option, value, ({ m: 'mtime', a: 'atime', c: 'ctime' } as const)[option[1] as 'm'], 60_000);
      case '-newer': case '-anewer': case '-cnewer': { const { mtime } = reference(value), key = option === '-newer' ? 'mtime' : option === '-anewer' ? 'atime' : 'ctime'; return spot => spot.node[key] > mtime; }
      case '-perm': {
        const how = /^[-/]/.test(value) ? value[0] : '', change = parseMode(how ? value.slice(1) : value);
        if (!change) throw stop(`invalid mode ${curly(value)}`);
        const want = change(0, false, 0);
        return ({ node }) => how === '-' ? (node.mode & want) === want : how === '/' ? want === 0 || (node.mode & want) !== 0 : node.mode === want;
      }
      case '-user': { const uid = m.user(value)?.uid ?? (/^\d+$/.test(value) ? Number(value) : undefined); if (uid === undefined) throw stop(`${curly(value)} is not the name of a known user`); return spot => spot.node.uid === uid; }
      case '-group': { const gid = m.group(value)?.gid ?? (/^\d+$/.test(value) ? Number(value) : undefined); if (gid === undefined) throw stop(`${curly(value)} is not the name of an existing group`); return spot => spot.node.gid === gid; }
      case '-uid': return compare(option, value, spot => spot.node.uid); case '-gid': return compare(option, value, spot => spot.node.gid);
      case '-links': return compare(option, value, spot => spot.node.nlink); case '-inum': return compare(option, value, spot => spot.node.ino);
      case '-samefile': { const { ino } = reference(value); return spot => spot.node.ino === ino; }
      case '-nouser': { const known = new Set(m.users().map(user => user.uid)); return spot => !known.has(spot.node.uid); }
      case '-nogroup': { const known = new Set(m.groups().map(group => group.gid)); return spot => !known.has(spot.node.gid); }
      case '-fstype': return spot => mounted(ctx, spot.full).type === value;
      case '-readable': return spot => fs.can(spot.node, 4, sh.cred); case '-writable': return spot => fs.can(spot.node, 2, sh.cred); case '-executable': return spot => fs.can(spot.node, 1, sh.cred);
      case '-true': return () => true; case '-false': return () => false;
      case '-prune': return () => { if (!after) pruned = true; return true; };
      case '-quit': return () => { throw new Quit(); };
      case '-print': acted = true; return spot => print(`${spot.path}\n`);
      case '-print0': acted = true; return spot => print(`${spot.path}\u0000`);
      case '-ls': acted = true; return spot => print(longLine(spot));
      case '-printf': acted = true; return spot => print(formatted(value, spot));
      case '-delete':
        acted = after = true;
        return spot => {
          if (spot.path === '.') return true;
          try { if (spot.node.type === 'd') fs.rmdir(spot.path, sh.cred, sh.cwd); else fs.unlink(spot.path, sh.cred, sh.cwd); return true; } catch (error) { ctx.fail(`cannot delete ${curly(spot.path)}: ${message(error)}`); status = 1; return false; }
        };
      case '-exec': case '-ok': case '-execdir': case '-okdir': return execution(option);
    }
    const newer = /^-newer([amcB])([amcBt])$/.exec(option);
    if (newer) {
      const key = ({ a: 'atime', m: 'mtime', c: 'ctime', B: 'ctime' } as const)[newer[1] as 'a'];
      let than: number;
      if (newer[2] === 't') { const at = parseDate(m, sh, value); if (at === null) throw stop(`I cannot figure out how to interpret ${curly(value)} as a date or time`); than = at; } else than = reference(value)[({ a: 'atime', m: 'mtime', c: 'ctime', B: 'ctime' } as const)[newer[2] as 'a']];
      return spot => spot.node[key] > than;
    }
    if (KNOWN.has(option)) throw unsupported(ctx, option);
    throw stop(`unknown predicate \`${option}'`);
  };
  const formatted = (format: string, spot: Spot): string => format.replace(/\\([0-7]{1,3}|.)|%([-0+ #]*)(\d*)(?:\.(\d+))?([ACT][\s\S]|[a-zA-Z%])/g, (whole, escaped: string | undefined, flags: string, width: string, precision: string | undefined, c: string) => {
    if (escaped !== undefined) return escapes(`\\${escaped}`, true);
    const { node, path } = spot;
    const time = (ms: number, f: string) => f === '@' ? `${Math.floor(ms / 1000)}.${String(nanoseconds(ms)).padStart(9, '0')}0` : f === '+' ? formatDate(m, sh, ms, '%Y-%m-%d+%H:%M:%S.%N0') : f === 'S' ? formatDate(m, sh, ms, '%S.%N0') : f === 'T' ? formatDate(m, sh, ms, '%H:%M:%S.%N0') : formatDate(m, sh, ms, `%${f}`);
    let v: string;
    if (c.length === 2) v = time(node[c[0] === 'A' ? 'atime' : c[0] === 'C' ? 'ctime' : 'mtime'], c[1]);
    else switch (c) {
      case '%': return '%'; case 'p': v = path; break; case 'f': v = spot.name; break;
      case 'h': v = path.includes('/') ? path.replace(/\/[^/]*$/, '') : '.'; break;
      case 'P': v = path.slice(spot.top.length).replace(/^\/+/, ''); break; case 'H': v = spot.top; break; case 'd': v = String(spot.depth); break;
      case 's': v = String(fs.sizeOf(node)); break; case 'k': v = String(fs.blocks(node)); break; case 'b': v = String(fs.blocks(node) * 2); break;
      case 'm': v = node.mode.toString(8); break; case 'M': v = modeString(node); break; case 'n': v = String(node.nlink); break; case 'i': v = String(node.ino); break;
      case 'u': v = m.userName(node.uid); break; case 'g': v = m.groupName(node.gid); break; case 'U': v = String(node.uid); break; case 'G': v = String(node.gid); break;
      case 'y': v = node.type; break; case 'Y': v = node.type === 'l' ? lookup(ctx, path)?.type ?? 'N' : node.type; break; case 'l': v = node.type === 'l' ? node.target! : ''; break; case 'F': v = mounted(ctx, spot.full).type; break;
      case 't': v = formatDate(m, sh, node.mtime, '%a %b %e %H:%M:%S.%N0 %Y'); break; case 'a': v = formatDate(m, sh, node.atime, '%a %b %e %H:%M:%S.%N0 %Y'); break; case 'c': v = formatDate(m, sh, node.ctime, '%a %b %e %H:%M:%S.%N0 %Y'); break;
      default: return whole;
    }
    if (precision !== undefined) v = v.slice(0, Number(precision));
    return flags.includes('-') ? v.padEnd(Number(width)) : v.padStart(Number(width), flags.includes('0') ? '0' : ' ');
  });

  // The expression: -o joins what stands side by side; ! and ( ) come first.
  const binary = (word: string) => ['-a', '-and', '-o', '-or', ','].includes(word);
  const factor = (previous: string): Test => {
    if (i >= args.length) throw stop(`expected an expression after '${previous}'`);
    const word = args[i++];
    if (word === '!' || word === '-not') { firstTest ||= word; const inner = factor(word); return async spot => !await inner(spot); }
    if (word === '(') {
      firstTest ||= word;
      if (args[i] === ')') throw stop('invalid expression; empty parentheses are not allowed.');
      if (i >= args.length) throw stop("invalid expression; I was expecting to find a ')' somewhere but did not see one.");
      const inner = list('(');
      if (args[i] !== ')') throw stop("invalid expression; I was expecting to find a ')' somewhere but did not see one.");
      i++;
      return inner;
    }
    if (word === ')') throw stop(`invalid expression; expected to find a ')' but didn't see one. Perhaps you need an extra predicate after '${previous}'`);
    if (binary(word)) throw stop(`invalid expression; you have used a binary operator '${word}' with nothing before it.`);
    if (!word.startsWith('-') || word === '-') {
      // A name after the tests: most often a * the shell has opened out.
      const before = args[i - 3];
      ctx.err(`find: paths must precede expression: \`${word}'\n`);
      throw new Usage(['-name', '-iname', '-path', '-ipath', '-wholename', '-iwholename', '-lname', '-ilname'].includes(before) && lookup(ctx, word, false) ? `find: possible unquoted pattern after predicate \`${before}'?\n` : '', 1);
    }
    return primary(word);
  };
  const and = (previous: string): Test => {
    let left = factor(previous);
    while (i < args.length && ![')', '-o', '-or', ','].includes(args[i])) {
      let word = args[i - 1];
      if (args[i] === '-a' || args[i] === '-and') word = args[i++];
      const a = left, b = factor(word);
      left = async spot => await a(spot) && await b(spot);
    }
    return left;
  };
  const or = (previous: string): Test => { let left = and(previous); while (args[i] === '-o' || args[i] === '-or') { const a = left, b = and(args[i++]); left = async spot => await a(spot) || await b(spot); } return left; };
  const list = (previous: string): Test => { let left = or(previous); while (args[i] === ',') { i++; const a = left, b = or(','); left = async spot => { await a(spot); return b(spot); }; } return left; };

  let test: Test = () => true;
  if (i < args.length) {
    if (args.includes('-help') || args.includes('--help')) { ctx.out('Usage: find [-H] [-L] [-P] [-Olevel] [-D debugopts] [path...] [expression]\n\n調べ始めるディレクトリーと、条件・動作を並べます。くわしい説明は man find で読めます。\n  条件: -name -iname -type -size -mtime -mmin -newer -perm -user -group -empty -path -regex\n  動作: -print -print0 -ls -delete -exec コマンド {} \\; -exec コマンド {} +\n  つなぎ方: ( ) ! -a -o\n'); return 0; }
    if (args.includes('-version') || args.includes('--version')) { ctx.out(`find (GNU findutils) ${m.distro === 'ubuntu' ? '4.9.0' : '4.8.0'}\n`); return 0; }
    test = list('');
    if (args[i] === ')') throw stop("you have too many ')'");
  }
  if (!acted) { const inner = test; test = async spot => await inner(spot) && print(`${spot.path}\n`); }

  const visit = async (path: string, name: string, raw: Inode, depth: number, top: string, full: string, trail: number[]) => {
    await sh.breathe();
    let node = raw;
    if (raw.type === 'l' && (links === 'L' || (links === 'H' && depth === 0))) node = lookup(ctx, path) ?? raw;
    const spot: Spot = { path, name, node, raw, depth, top, full };
    pruned = false;
    if (!after && depth >= minDepth) await test(spot);
    if (node.type === 'd' && !pruned && depth < maxDepth) {
      if (trail.includes(node.ino)) { ctx.fail(`File system loop detected; ${curly(path)} is part of the same file system loop as ${curly(top)}.`); status = 1; } else if (!canList(ctx, node)) { ctx.fail(`${curly(path)}: Permission denied`); status = 1; } else {
        for (const entry of names(node)) {
          if (!node.entries!.has(entry)) continue;
          if (!canEnter(ctx, node)) { ctx.fail(`${curly(below(path, entry))}: Permission denied`); status = 1; continue; }
          if (xdev && fs.mounts.has(node.entries!.get(entry)!)) continue;
          await visit(below(path, entry), entry, child(ctx, node, entry), depth + 1, top, joinPath(full, entry), [...trail, node.ino]);
        }
      }
    }
    if (after && depth >= minDepth) await test(spot);
  };
  for (const start of starts) {
    try { const { node, path } = resolve(ctx, start, false); await visit(start, basename(start), node, 0, start, path, []); } catch (error) { if (error instanceof Quit) break; if (!(error instanceof FsError)) throw error; ctx.fail(`${curly(start)}: ${error.message}`); status = 1; }
  }
  for (const batch of batches) await batch.flush();
  return status;
}

// xargs
async function xargs(ctx: Ctx, args: string[]): Promise<number> {
  const opts = options(ctx, args, ['0|null', 'a|arg-file=', 'd|delimiter=', 'E=', 'e|eof=?', 'I=', 'i|replace=?', 'L=', 'l|max-lines=?', 'n|max-args=', 'P|max-procs=', 'p|interactive', 'r|no-run-if-empty', 's|max-chars=', 't|verbose', 'x|exit', 'o|open-tty', '!show-limits', '!process-slot-var='], { words: WORDS[ctx.name], usage: '[OPTION]... COMMAND [INITIAL-ARGS]...', does: 'Run COMMAND with arguments INITIAL-ARGS and more arguments read from input.', version: `GNU findutils) ${ctx.m.distro === 'ubuntu' ? '4.9.0' : '4.8.0'}`, first: true });
  const count = (key: string, least: number) => {
    if (!opts.has(key)) return undefined;
    const text = opts.get(key)!;
    if (!/^[-+]?\d+$/.test(text)) throw bad(ctx, `invalid number "${text}" for -${key} option`);
    if (Number(text) < least) throw bad(ctx, `value ${text} for -${key} option should be >= ${least}`);
    return Number(text);
  };
  let perRun = count('n', 1);
  const lines = opts.has('l') ? Number(opts.get('l') || 1) : count('L', 1), chars = count('s', 1) ?? 131072;
  count('P', 0);
  const replace = opts.has('I') ? opts.get('I')! : opts.has('i') ? opts.get('i') || '{}' : undefined;
  const lastly = opts.list.findLast(([key]) => ['I', 'i', 'n', 'L', 'l'].includes(key))?.[0];
  if (replace !== undefined && perRun !== undefined && (lastly === 'I' || lastly === 'i')) { ctx.fail('warning: options --max-args and --replace/-I/-i are mutually exclusive, ignoring previous --max-args value'); perRun = undefined; }
  const command = opts.rest.length ? opts.rest : ['echo'];
  let text: string;
  if (opts.has('a')) { const from = opts.get('a')!; try { text = from === '-' ? await ctx.in.all() : ctx.m.fs.read(from, ctx.sh.cred, ctx.sh.cwd); } catch (error) { throw plain(ctx, `Cannot open input file ${curly(from)}: ${message(error)}`); } } else text = await ctx.in.all();

  // The words read, each with the number of its line.
  const words: { text: string; line: number }[] = [];
  let status = 0, broken = '';
  const separator = opts.has('0') ? '\u0000' : opts.has('d') ? escapes(opts.get('d')!, true) : '';
  if (separator) { const parts = text.split(separator); if (parts[parts.length - 1] === '') parts.pop(); parts.forEach((part, line) => words.push({ text: part, line })); } else {
    const end = opts.get('E');
    let word: string | null = null, line = 0, quote = '', continued = false;
    const push = () => { if (word !== null && word !== end) words.push({ text: word, line }); const stop_ = word !== null && word === end; word = null; return stop_; };
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (quote) { if (c === quote) quote = ''; else if (c === '\n') { broken = quote; break; } else word = (word ?? '') + c; continue; }
      if (c === '"' || c === "'") { quote = c; word ??= ''; continue; }
      if (c === '\\') { word = (word ?? '') + (text[++i] ?? ''); continue; }
      if (c === '\n') { if (push()) break; if (!continued) line++; continued = false; continue; }
      if (/[ \t]/.test(c)) { if (replace !== undefined) { if (word !== null) word += c; continue; } if (push()) break; continued = text[i + 1] === '\n'; continue; }
      word = (word ?? '') + c;
    }
    if (quote) broken = quote; else push();
  }
  const batches: string[][] = [];
  if (replace !== undefined) for (const word of words) batches.push(command.map((part, i) => i === 0 && command.length > 1 ? part : part.replaceAll(replace, word.text)));
  else {
    let batch: string[] = [], first = 0;
    const base = command.join(' ').length + 1;
    let size = base;
    for (const word of words) {
      if (batch.length && ((perRun !== undefined && batch.length >= perRun) || (lines !== undefined && word.line - first >= lines) || size + word.text.length + 1 > chars)) { batches.push(batch); batch = []; size = base; }
      if (!batch.length) first = word.line;
      batch.push(word.text); size += word.text.length + 1;
    }
    if (batch.length || (!batches.length && !opts.has('r') && !broken)) batches.push(batch);
    for (let i = 0; i < batches.length; i++) batches[i] = [...command, ...batches[i]];
  }
  const keyboard = ctx.sh.keyboard();
  const unmatched = () => { if (broken) ctx.fail(`unmatched ${broken === '"' ? 'double' : 'single'} quote; by default quotes are special to xargs unless you use the -0 option`); };
  if (!batches.length) unmatched();
  for (const line of batches) {
    if (line === batches[batches.length - 1]) unmatched();
    if (opts.has('p')) { const answer = await ctx.sh.host.ask(`${line.map(word => shellQuote(word)).join(' ')}?...`); if (!/^\s*[yY]/.test(answer ?? '')) continue; } else if (opts.has('t')) ctx.err(`${line.map(word => shellQuote(word)).join(' ')}\n`);
    const result = await runProgram(ctx, line, { stdin: opts.has('o') ? keyboard : new Input() });
    if (result === null) { ctx.fail(`${line[0]}: No such file or directory`); return 127; }
    if (result === 'denied') { ctx.fail(`${line[0]}: Permission denied`); return 126; }
    if (result === 255) { ctx.fail(`${line[0]}: exited with status 255; aborting`); return 124; }
    if (result > 128) { ctx.fail(`${line[0]}: terminated by signal ${result - 128}`); return 125; }
    if (result !== 0) status = 123;
  }
  return broken ? 1 : status;
}

// which and whereis
function which(ctx: Ctx, args: string[]): number {
  const { m, sh } = ctx;
  let all = false, status = 0;
  while (args[0]?.startsWith('-') && args[0] !== '-') {
    const arg = args.shift()!;
    if (arg === '--') break;
    if (arg === '-a' || (m.distro === 'rhel' && arg === '--all')) all = true;
    else if (m.distro === 'ubuntu') { ctx.err(`Illegal option ${arg.startsWith('--') ? '--' : arg.slice(0, 2)}\nUsage: /usr/bin/which [-as] args\n`); return 2; } else throw unsupported(ctx, arg);
  }
  if (!args.length) return m.distro === 'ubuntu' ? 1 : (ctx.err('Usage: /usr/bin/which [options] [--] COMMAND [...]\nWrite the full path of COMMAND(s) to standard output.\n'), 255);
  const path = sh.get('PATH') ?? '';
  for (const name of args) {
    const candidates = name.includes('/') ? [name] : path.split(':').map(dir => joinPath(dir || '.', name));
    const found = candidates.filter(at => { const node = lookup(ctx, at); return node?.type === 'f' && m.fs.can(node, 1, sh.cred); });
    if (found.length) { for (const at of all ? found : found.slice(0, 1)) ctx.out(`${at}\n`); } else {
      status = 1;
      if (m.distro === 'rhel') ctx.err(name.includes('/') ? `/usr/bin/which: no ${basename(name)} in (${dirname(name)})\n` : `/usr/bin/which: no ${name} in (${path})\n`);
    }
  }
  return status;
}
const BIN_DIRS = ['/usr/bin', '/usr/sbin', '/usr/lib', '/usr/lib64', '/etc', '/usr/games', '/usr/local/bin', '/usr/local/sbin', '/usr/local/etc', '/usr/local/lib', '/usr/include', '/usr/local', '/usr/share', '/opt'];
function whereis(ctx: Ctx, args: string[]): number {
  const { m: { fs } } = ctx;
  const want = new Set<string>(), found: string[] = [];
  for (const arg of args) {
    if (!/^-./.test(arg)) { found.push(arg); continue; }
    if (arg === '--help') { ctx.out('\nUsage:\n whereis [options] [-BMS <dir>... -f] <name>\n\nLocate the binary, source, and manual-page files for a command.\n\nこの練習用の環境で使えるオプション:\n -b  プログラムだけを探す\n -m  マニュアルだけを探す\n -s  ソースだけを探す\n -l  探す場所を表示する\n'); return 0; }
    if (/^-[bms]+$/.test(arg)) { for (const c of arg.slice(1)) want.add(c); continue; }
    if (arg === '-l') { for (const dir of BIN_DIRS) if (fs.has(dir)) ctx.out(`bin: ${dir}\n`); if (fs.has('/usr/share/man')) for (const dir of fs.list(fs.has('/usr/share/man')!)) ctx.out(`man: /usr/share/man/${dir}\n`); return 0; }
    if (/^-[BMSfug]/.test(arg)) throw unsupported(ctx, arg);
    throw bad(ctx, 'bad usage');
  }
  if (!found.length) throw bad(ctx, 'not enough arguments');
  for (const name of found) {
    const out: string[] = [], base = basename(name);
    const matches = (dir: string, fits: (entry: string) => boolean) => { const node = fs.has(dir); if (node?.type === 'd') for (const entry of fs.list(node)) if (fits(entry)) out.push(joinPath(dir, entry)); };
    if (!want.size || want.has('b')) for (const dir of BIN_DIRS) matches(dir, entry => entry === base);
    if (!want.size || want.has('m')) {
      const pages = out.length, root = fs.has('/usr/share/man');
      if (root?.type === 'd') for (const section of fs.list(root)) if (section.startsWith('man')) matches(`/usr/share/man/${section}`, entry => entry.startsWith(`${base}.`));
      // The pages themselves are not kept here; each program has one.
      if (out.length === pages) { if (fs.has(`/usr/bin/${base}`)?.bin) out.push(`/usr/share/man/man1/${base}.1.gz`); else if (fs.has(`/usr/sbin/${base}`)?.bin) out.push(`/usr/share/man/man8/${base}.8.gz`); }
    }
    ctx.out(`${base}:${out.map(at => ` ${at}`).join('')}\n`);
  }
  return 0;
}

// locate: a list of names made by updatedb, so a file made since does not show.
interface Located { paths: string[]; at: number }
const located = (m: Machine): Located => m.part('locate', () => ({ paths: [], at: 0 }));
const database = (m: Machine) => m.distro === 'ubuntu' ? '/var/lib/plocate/plocate.db' : '/var/lib/mlocate/mlocate.db';
function index(m: Machine) {
  const { fs } = m, conf = m.text('/etc/updatedb.conf');
  const setting = (name: string) => new RegExp(`^\\s*${name}\\s*=\\s*"([^"]*)"`, 'm').exec(conf)?.[1].split(/\s+/).filter(Boolean) ?? [];
  const skip = new Set(setting('PRUNEPATHS')), skipNames = new Set(setting('PRUNENAMES')), kinds = new Set(setting('PRUNEFS').map(kind => kind.toLowerCase()));
  const types = new Map(m.text('/proc/mounts').split('\n').map(line => line.split(' ')).filter(f => f.length > 2).map(f => [f[1], f[2]]));
  for (const path of ['/proc', '/sys', '/dev', '/run']) if (!types.has(path)) skip.add(path);
  const paths: string[] = [];
  const add = (dir: Inode, path: string) => {
    const inner: [Inode, string][] = [];
    for (const name of fs.list(dir)) {
      const at = joinPath(path, name), node = fs.over(fs.nodes.get(dir.entries!.get(name)!)!);
      paths.push(at);
      if (node.type === 'd' && !skip.has(at) && !skipNames.has(name) && !kinds.has(types.get(at)?.toLowerCase() ?? '')) inner.push([node, at]);
    }
    for (const [node, at] of inner) add(node, at);
  };
  add(fs.over(fs.nodes.get(fs.root)!), '/');
  Object.assign(located(m), { paths, at: m.now() });
  const file = m.put(database(m), '', { mode: 0o640, gid: m.group(m.distro === 'ubuntu' ? 'plocate' : 'slocate')?.gid ?? 0 });
  file.size = Math.round(paths.reduce((n, path) => n + path.length, 0) * 0.42);
}
function locate(ctx: Ctx, args: string[]): number {
  const { m, sh } = ctx, { fs } = m;
  const opts = options(ctx, args, ['A|all', 'b|basename', 'c|count', 'e|existing', 'i|ignore-case', 'l|n|limit=', 'N|literal', '0|null', 'P|H|nofollow', 'r|regexp', 'regex', 'w|wholename', 'q|quiet', '!d|database=', '!p|ignore-spaces', '!L', ...(m.distro === 'rhel' ? ['!S|statistics'] : [])], { words: WORDS[ctx.name], usage: '[OPTION]... PATTERN...', does: 'updatedb が作った一覧から、名前に PATTERN を含むファイルを表示します。', version: m.distro === 'ubuntu' ? 'plocate) 1.1.19' : 'mlocate) 0.26', tail: '' });
  if (!opts.rest.length) { ctx.err(m.distro === 'ubuntu' ? 'plocate: no pattern to search for specified\n' : 'locate: no pattern to search for specified\n'); return 1; }
  const db = located(m);
  if (!fs.has(database(m))) { ctx.err(m.distro === 'ubuntu' ? `${database(m)}: No such file or directory\n` : `locate: can not stat () \`${database(m)}': No such file or directory\n`); return 1; }
  const fold = opts.has('i'), regex = opts.has('r') || opts.has('regex');
  const tests = opts.rest.map((pattern): ((text: string) => boolean) => {
    if (regex) { const re = posixRegex(pattern, { extended: opts.has('regex'), ignoreCase: fold }); return text => { re.lastIndex = 0; return re.test(text); }; }
    if (hasGlob(pattern) || pattern.includes('\\')) { const re = new RegExp(globRegex(pattern).source, fold ? 'iu' : 'u'); return hasGlob(pattern) || opts.has('b') ? text => re.test(text) : text => text.includes(unescapeGlob(pattern)); }
    const plainly = fold ? pattern.toLowerCase() : pattern;
    return text => (fold ? text.toLowerCase() : text).includes(plainly);
  });
  // Only what the asker could have found by looking.
  const open = new Map<string, boolean>([['/', true]]);
  const visible = (dir: string): boolean => {
    let known = open.get(dir);
    if (known === undefined) { const node = visible(dirname(dir)) ? fs.has(dir, ROOT) : null; known = isRoot(ctx) || !node || node.type !== 'd' ? visible(dirname(dir)) : fs.can(node, 5, sh.cred); open.set(dir, known); }
    return known;
  };
  const limit = opts.has('l') ? Number(opts.get('l')) : Infinity;
  let n = 0;
  for (const path of db.paths) {
    if (n >= limit) break;
    const text = opts.has('b') && !opts.has('w') ? basename(path) : path;
    if (!(m.distro === 'ubuntu' || opts.has('A') ? tests.every(fits => fits(text)) : tests.some(fits => fits(text)))) continue;
    if (!visible(dirname(path)) || (opts.has('e') && !fs.has(path))) continue;
    n++;
    if (!opts.has('c')) ctx.out(path + (opts.has('0') ? '\u0000' : '\n'));
  }
  if (opts.has('c')) ctx.out(`${n}\n`);
  return n ? 0 : 1;
}
function updatedb(ctx: Ctx, args: string[]): number {
  const { m } = ctx;
  options(ctx, args, ['v|verbose', '!o|output=', '!U|database-root=', '!l|require-visibility=', '!e|add-prunepaths=', '!prunefs=', '!prunenames=', '!prunepaths=', '!n|add-prunenames=', '!add-prunefs=', '!add-single-prunepath=', '!f'], { words: WORDS[ctx.name], usage: '[OPTION]...', does: 'locate が使う一覧を作り直します。', version: m.distro === 'ubuntu' ? 'plocate) 1.1.19' : 'mlocate) 0.26', tail: '' });
  if (!isRoot(ctx)) { ctx.err(m.distro === 'ubuntu' ? '/var/lib/plocate/: Permission denied\n' : "updatedb: can not open a temporary file for `/var/lib/mlocate/mlocate.db'\n"); return 1; }
  index(m);
  return 0;
}
prepareLast(m => {
  const ubuntu = m.distro === 'ubuntu', group = ubuntu ? 'plocate' : 'slocate', gid = ubuntu ? 104 : 21;
  if (!m.group(group)) { m.append('/etc/group', `${group}:x:${gid}:\n`); m.append('/etc/gshadow', `${group}:!::\n`, 0o640); }
  m.put('/etc/updatedb.conf', ubuntu ? `PRUNE_BIND_MOUNTS="yes"
# PRUNENAMES=".git .bzr .hg .svn"
PRUNEPATHS="/tmp /var/spool /media /var/lib/os-prober /var/lib/ceph /home/.ecryptfs /var/lib/schroot"
PRUNEFS="NFS afs autofs binfmt_misc ceph cgroup cgroup2 cifs coda configfs curlftpfs debugfs devfs devpts devtmpfs ecryptfs ftpfs fuse.ceph fuse.cryfs fuse.encfs fuse.glusterfs fuse.gocryptfs fuse.gvfsd-fuse fuse.mfs fuse.rclone fuse.rozofs fuse.sshfs fusectl fusesmb hugetlbfs iso9660 lustre lustre_lite mfs mqueue ncpfs nfs nfs4 ocfs ocfs2 proc pstore rpc_pipefs securityfs shfs smbfs sysfs tmpfs tracefs udev udf usbfs"
` : `PRUNE_BIND_MOUNTS = "yes"
PRUNEFS = "9p afs anon_inodefs auto autofs bdev binfmt_misc cgroup cifs coda configfs cpuset debugfs devpts ecryptfs exofs fuse fuse.sshfs fusectl gfs gfs2 gpfs hugetlbfs inotifyfs iso9660 jffs2 lustre mqueue ncpfs nfs nfs4 nfsd pipefs proc ramfs rootfs rpc_pipefs securityfs selinuxfs sfs sockfs sysfs tmpfs ubifs udf usbfs ceph fuse.ceph"
PRUNENAMES = ".git .hg .svn .bzr .arch-ids {arch} CVS"
PRUNEPATHS = "/afs /media /mnt /net /sfs /tmp /udev /var/cache/ccache /var/lib/yum/yumdb /var/lib/dnf/yumdb /var/spool/cups /var/spool/squid /var/tmp /var/lib/ceph"
`);
  const dir = m.fs.mkdirp(dirname(database(m)));
  if (!ubuntu) { dir.gid = gid; dir.mode = 0o710; }
  index(m);
});
filePrograms({ find, xargs, which, whereis, locate, updatedb });
