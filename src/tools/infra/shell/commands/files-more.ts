// install (copying with a mode and an owner in one go), unlink and namei (the modes along a path).
import { bad, isStdin, options, plain, readFile, type Options } from './text-lib.ts';
import { basename, below, canonical, curly, dirname, filePrograms, find, isRoot, lookup, message, mounted, parseMode, q, rwx, type Inode } from './files-lib.ts';
import { WORDS } from './files-help.ts';
import type { Ctx } from '../shell.ts';

async function install(ctx: Ctx, args: string[]): Promise<number> {
  const { m, m: { fs }, sh } = ctx, { cred, cwd } = sh;
  const opts = options(ctx, args, ['b', 'backup=?', 'c', 'C|compare', 'd|directory', 'D', 'g|group=', 'm|mode=', 'o|owner=', 'p|preserve-timestamps', 's|strip', 'S|suffix=', 't|target-directory=', 'T|no-target-directory', 'v|verbose', '!strip-program=', '!debug', '!preserve-context', '!Z', '!context=?'],
    { words: WORDS.install, usage: '[OPTION]... [-T] SOURCE DEST\n  or:  install [OPTION]... SOURCE... DIRECTORY\n  or:  install [OPTION]... -t DIRECTORY SOURCE...\n  or:  install [OPTION]... -d DIRECTORY...', does: 'ファイルを、許可と持ち主を決めて写します。-d なら、ディレクトリを作ります。' });
  const { rest } = opts, verbose = opts.has('v');
  if (!rest.length) throw bad(ctx, 'missing file operand');
  const change = parseMode(opts.get('m') ?? '755');
  if (!change) throw plain(ctx, `invalid mode ${curly(opts.get('m')!)}`);
  const named = (text: string | undefined, find: (text: string) => number | undefined, what: string) => {
    if (text === undefined) return undefined;
    const id = find(text) ?? (/^\d+$/.test(text) ? Number(text) : undefined);
    if (id === undefined) throw plain(ctx, `invalid ${what} ${q(text)}`);
    return id;
  };
  const uid = named(opts.get('o'), name => m.user(name)?.uid, 'user'), gid = named(opts.get('g'), name => m.group(name)?.gid, 'group');
  // Only root gives a file away; one's own names change nothing.
  const may = isRoot(ctx) || ((uid === undefined || uid === cred.uid) && (gid === undefined || gid === cred.gid || cred.groups.includes(gid)));
  const own = (node: Inode) => { if (uid !== undefined) node.uid = uid; if (gid !== undefined) node.gid = gid; };
  let status = 0;
  const failed = (text: string) => { status = ctx.fail(text); return false; };
  // A directory and those above it, which get the usual mode.
  const folder = (path: string, last: boolean): boolean => {
    const parts = path.split('/').filter(Boolean);
    let at = path.startsWith('/') ? '/' : '';
    for (const [i, part] of parts.entries()) {
      at = at === '' || at === '/' ? at + part : `${at}/${part}`;
      const end = last && i === parts.length - 1, there = lookup(ctx, at);
      let node = there;
      if (node && node.type !== 'd') return failed(`cannot create directory ${curly(at)}: ${i === parts.length - 1 ? 'File exists' : 'Not a directory'}`);
      try {
        if (!node) { node = fs.mkdir(at, 0o755, cred, cwd); if (verbose) ctx.out(`install: creating directory ${q(at)}\n`); }
      } catch (error) { return failed(end ? `cannot change permissions of ${curly(at)}: No such file or directory` : `cannot create directory ${curly(at)}: ${message(error)}`); }
      if (!end) continue;
      if (!may || (there && !isRoot(ctx) && node.uid !== cred.uid)) return failed(`cannot change owner and permissions of ${curly(at)}: Operation not permitted`);
      own(node); node.mode = change(0, false, 0);
    }
    return true;
  };
  if (opts.has('d')) { for (const path of rest) folder(path, true); return status; }

  const into = opts.get('t');
  let pairs: [string, string][];
  if (into !== undefined) {
    if (opts.has('D') && !lookup(ctx, into) && !folder(into, false)) return 1;
    const node = lookup(ctx, into);
    if (node?.type !== 'd') throw plain(ctx, node ? `target directory ${q(into)}: Not a directory` : `failed to access ${q(into)}: No such file or directory`);
    pairs = rest.map(from => [from, below(into, basename(from))]);
  } else {
    if (rest.length === 1) throw bad(ctx, `missing destination file operand after ${q(rest[0])}`);
    const last = rest[rest.length - 1], node = lookup(ctx, last);
    if (opts.has('T')) { if (rest.length > 2) throw bad(ctx, `extra operand ${q(rest[2])}`); pairs = [[rest[0], last]]; } else if (node?.type === 'd') pairs = rest.slice(0, -1).map(from => [from, below(last, basename(from))]);
    else if (rest.length > 2) throw plain(ctx, `target ${q(last)}: ${node ? 'Not a directory' : 'No such file or directory'}`);
    else pairs = [[rest[0], last]];
  }
  for (const [from, to] of pairs) await copy(from, to);
  return status;

  async function copy(from: string, to: string): Promise<boolean> {
    let node: Inode;
    try { ({ node } = find(ctx, from === '/dev/stdin' ? '/dev/null' : from)); } catch (error) { return failed(`cannot stat ${q(from)}: ${message(error)}`); }
    if (node.type === 'd') return failed(`omitting directory ${q(from)}`);
    if (opts.has('D') && into === undefined && dirname(to) !== '.' && !lookup(ctx, dirname(to)) && !folder(dirname(to), false)) return false;
    const old = lookup(ctx, to, false);
    if (old?.ino === node.ino) return failed(`${q(from)} and ${q(to)} are the same file`);
    if (old?.type === 'd') return failed(`cannot overwrite directory ${q(to)} with non-directory`);
    if (!fs.can(node, 4, cred)) return failed(`cannot open ${q(from)} for reading: Permission denied`);
    const data = node.type === 'f' ? node.bin ? '' : fs.text(node) : isStdin(from) ? await ctx.in.all() : readFile(ctx, from), mode = change!(0, false, 0);
    if (opts.has('C') && old?.type === 'f' && !old.bin && !node.bin && fs.text(old) === data && old.mode === mode && old.uid === (uid ?? cred.uid) && old.gid === (gid ?? cred.gid)) return true;
    const kept = old && (opts.has('b') || opts.has('backup') || opts.has('S')) ? `${to}${opts.get('S') ?? '~'}` : null;
    let file: Inode;
    try {
      if (kept) fs.rename(to, kept, cred, cwd); else if (old) { fs.unlink(to, cred, cwd); if (verbose) ctx.out(`removed ${q(to)}\n`); }
      file = fs.write(to, data, cred, cwd, { mode: 0o600 });
    } catch (error) { return failed(`cannot create regular file ${q(to)}: ${message(error)}`); }
    if (verbose) ctx.out(`${q(from)} -> ${q(to)}${kept ? ` (backup: ${q(kept)})` : ''}\n`);
    if (node.bin) { file.bin = node.bin; file.size = node.size; }
    if (opts.has('s') && !sh.m.fs.has('/usr/bin/strip')) { fs.unlink(to, cred, cwd); ctx.err("install: cannot run 'strip': No such file or directory\n"); return failed('strip process terminated abnormally'); }
    if (opts.has('p')) { file.mtime = node.mtime; file.atime = node.atime; }
    if (!may) return failed(`cannot change ownership of ${q(to)}: Operation not permitted`);
    own(file); file.mode = mode;
    return true;
  }
}

function unlink(ctx: Ctx, args: string[]): number {
  const { rest } = options(ctx, args, [], { usage: 'FILE', does: 'ファイルの名前を1つ、消します（rm と違い、聞きません）。' });
  if (!rest.length) throw bad(ctx, 'missing operand');
  if (rest.length > 1) throw bad(ctx, `extra operand ${curly(rest[1])}`);
  try { ctx.m.fs.unlink(rest[0], ctx.sh.cred, ctx.sh.cwd); } catch (error) { return ctx.fail(`cannot unlink ${q(rest[0])}: ${message(error)}`); }
  return 0;
}

// Each name along a path, those behind symbolic links set further in.
interface Step { name: string; node: Inode | null; path: string; level: number; why?: string }
function steps(ctx: Ctx, path: string, follow: boolean): { list: Step[]; looped: boolean } {
  const { fs } = ctx.m, list: Step[] = [];
  let links = 0;
  const walk = (text: string, from: string, level: number): string | null => {
    let at = from;
    const parts = text.split('/').filter(Boolean);
    if (text.startsWith('/')) { at = '/'; parts.unshift('/'); }
    for (const [i, part] of parts.entries()) {
      const full = part === '/' ? '/' : below(at, part);
      let node: Inode;
      try { ({ node } = fs.resolve(full, ctx.sh.cred, '/', false)); } catch (error) { list.push({ name: part, node: null, path: full, level, why: message(error) }); return null; }
      list.push({ name: part, node, path: full, level });
      if (node.type === 'l' && (follow || i < parts.length - 1)) {
        if (++links > 20) return '';
        const next = walk(node.target!, at, level + 1);
        if (!next) return next;
        at = next;
      } else at = canonical(ctx, full, 'm');
    }
    return at;
  };
  return { looped: walk(path, ctx.sh.cwd, 0) === '', list };
}
function namei(ctx: Ctx, args: string[]): number {
  const opts: Options = options(ctx, args, ['x|mountpoints', 'm|modes', 'o|owners', 'l|long', 'n|nosymlinks', 'v|vertical', '!Z|context', 'h', 'V'], { words: WORDS.namei, usage: '[options] <pathname>...', does: 'パスの途中の1段ずつの、種類・許可・持ち主を出します。', version: 'util-linux) 2.39.3|2.37.4' });
  const long = opts.has('l'), modes = long || opts.has('m'), owners = long || opts.has('o'), vertical = long || opts.has('v');
  if (!opts.rest.length) throw bad(ctx, 'pathname argument is missing');
  const { m } = ctx, user = (node: Inode) => m.user(node.uid)?.name ?? String(node.uid), group = (node: Inode) => m.group(node.gid)?.name ?? String(node.gid);
  let u = 0, g = 0, status = 0;
  for (const path of opts.rest) {
    const { list, looped } = steps(ctx, path, !opts.has('n'));
    for (const { node } of list) if (node) { u = Math.max(u, user(node).length); g = Math.max(g, group(node).length); }
    ctx.out(`f: ${path}\n`);
    for (const { name, node, path: at, level, why } of list) {
      const inner = '  '.repeat(level);
      if (!node) { ctx.out(`${' '.repeat((vertical ? 3 : 4) + (modes ? 9 : 0) + (owners ? 2 + u + g : 0))}${name} - ${why}\n`); status = 1; continue; }
      const above = opts.has('x') && node.type === 'd' && (at === '/' || mounted(ctx, canonical(ctx, at, 'm')).point === canonical(ctx, at, 'm'));
      const letter = above ? 'D' : node.type === 'f' ? '-' : node.type, target = node.type === 'l' ? ` -> ${node.target}` : '';
      const who = owners ? `${user(node).padEnd(u)} ${group(node).padEnd(g)} ` : '';
      ctx.out(`${vertical ? '' : ` ${inner}`}${letter}${modes ? rwx(node.mode) : ''} ${who}${vertical ? inner : ''}${name}${target}\n`);
    }
    if (looped) { ctx.err(`namei: ${path}: exceeded limit of symlinks\n`); status = 1; }
  }
  return status;
}

filePrograms({ install, unlink, namei });
