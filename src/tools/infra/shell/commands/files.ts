// Files and directories: copying, moving, removing, making them, and their modes and owners. Listing and describing them is in
// ./files-ls.ts and ./files-show.ts, looking for them in ./files-find.ts.
import './files-ls.ts';
import './files-show.ts';
import './files-find.ts';
import './files-more.ts';
import './files-licenses.ts';
import { bad, options, plain, type Options } from './text-lib.ts';
import { basename, below, canEnter, canList, canonical, child, confirm, curly, dirname, filePrograms, find, FsError, isDir, isRoot, lookup, message, names, normalize, now, octal, owns, parseMode, q, rwx, TYPE_NAMES, type Inode, type ModeChange } from './files-lib.ts';
import { WORDS } from './files-help.ts';
import { Usage, type Ctx } from '../shell.ts';
import { prepare } from '../world.ts';
import { parseDate, fromLocal, localParts, ZONE_NAMES, zoneFile } from '../zone.ts';
import { ownerOn } from './disk-lib.ts';

const operand = (ctx: Ctx, rest: string[], what = 'file operand') => { if (!rest.length) throw bad(ctx, `missing ${what}`); };
const ubuntu = (ctx: Ctx) => ctx.m.distro === 'ubuntu';

// Where cp, mv and ln put things: into a directory (the last operand, or -t), or at one name.
function targets(ctx: Ctx, opts: Options, rest: string[], follow = true): { from: string; to: string }[] {
  const into = opts.get('t');
  if (into !== undefined) {
    operand(ctx, rest);
    const node = lookup(ctx, into);
    if (node?.type !== 'd') throw plain(ctx, ubuntu(ctx) ? `target directory ${q(into)}: ${node ? 'Not a directory' : 'No such file or directory'}` : node ? `target ${q(into)} is not a directory` : `failed to access ${q(into)}: No such file or directory`);
    return rest.map(from => ({ from, to: below(into, basename(from)) }));
  }
  if (opts.has('T')) {
    if (rest.length < 2) throw bad(ctx, rest.length ? `missing destination file operand after ${q(rest[0])}` : 'missing file operand');
    if (rest.length > 2) throw bad(ctx, `extra operand ${q(rest[2])}`);
    return [{ from: rest[0], to: rest[1] }];
  }
  operand(ctx, rest);
  if (rest.length === 1) throw bad(ctx, `missing destination file operand after ${q(rest[0])}`);
  const last = rest[rest.length - 1], sources = rest.slice(0, -1);
  const link = !follow && lookup(ctx, last, false)?.type === 'l';
  if (isDir(ctx, last) && !link) return sources.map(from => ({ from, to: below(last, basename(from)) }));
  if (sources.length > 1) {
    const why = lookup(ctx, last) ? 'Not a directory' : 'No such file or directory';
    throw plain(ctx, ubuntu(ctx) || why.startsWith('No') && ctx.name === 'ln' ? `target ${q(last)}: ${why}` : `target ${q(last)} is not a directory`);
  }
  return [{ from: rest[0], to: last }];
}
// -b keeps what would be written over, as name~ (or name.~1~ with --backup=numbered).
function backup(ctx: Ctx, opts: Options, to: string): string | null {
  if ((!opts.has('b') && !opts.has('backup') && !opts.has('S')) || !lookup(ctx, to, false)) return null;
  let name = `${to}${opts.get('S') ?? '~'}`;
  if (['numbered', 't'].includes(opts.get('backup') ?? '')) { let n = 1; while (lookup(ctx, `${to}.~${n}~`, false)) n++; name = `${to}.~${n}~`; }
  ctx.m.fs.rename(to, name, ctx.sh.cred, ctx.sh.cwd);
  return name;
}
// The question before writing over a file; it shows the mode of one the user may not write.
function overwrite(ctx: Ctx, to: string, old: Inode, replace: boolean): string {
  if (old.type === 'l' || ctx.m.fs.can(old, 2, ctx.sh.cred)) return `${ctx.name}: overwrite ${q(to)}? `;
  const mode = octal(old.mode & 0o7777), letters = rwx(old.mode);
  return replace ? `${ctx.name}: replace ${q(to)}, overriding mode ${mode} (${letters})? ` : `${ctx.name}: unwritable ${q(to)} (mode ${mode}, ${letters}); try anyway? `;
}
// The last of -i, -f and -n given.
const lastOf = (opts: Options, keys: string[]) => opts.list.findLast(([key]) => keys.includes(key))?.[0];
const noClobber = (ctx: Ctx) => { if (ctx.name === 'cp' && ubuntu(ctx)) ctx.fail('warning: behavior of -n is non-portable and may change in future; use --update=none instead'); };

async function cp(ctx: Ctx, args: string[]): Promise<number> {
  const { m: { fs }, sh } = ctx, { cred, cwd } = sh;
  const opts = options(ctx, args, ['a|archive', 'b', 'backup=?', 'd', 'f|force', 'i|interactive', 'H', 'l|link', 'L|dereference', 'n|no-clobber', 'P|no-dereference', 'p', 'preserve=?', 'no-preserve=', 'parents', 'R|r|recursive', 's|symbolic-link', 'S|suffix=', 't|target-directory=', 'T|no-target-directory', 'u', 'update=?', 'v|verbose', '!x|one-file-system', 'remove-destination', '!strip-trailing-slashes',
    '!attributes-only', '!reflink=?', '!sparse=', '!Z', '!context=?', '!debug', '!copy-contents'], { words: WORDS[ctx.name], usage: '[OPTION]... SOURCE... DIRECTORY', does: 'Copy SOURCE to DEST, or multiple SOURCE(s) to DIRECTORY.' });
  const all = opts.has('a'), recursive = opts.has('R') || all;
  const keep = new Set((opts.has('preserve') ? opts.get('preserve') || 'mode,ownership,timestamps' : '').split(','));
  if (opts.has('p')) for (const what of ['mode', 'ownership', 'timestamps']) keep.add(what);
  if (all || opts.has('d')) keep.add('links');
  if (all) keep.add('all');
  for (const what of (opts.get('no-preserve') ?? '').split(',')) if (what === 'all') keep.clear(); else keep.delete(what);
  const keeps = (what: string) => keep.has(what) || (keep.has('all') && !(opts.get('no-preserve') ?? '').split(',').includes(what));
  const deref = lastOf(opts, ['L', 'P', 'd', 'a', 'H']);
  const follows = (top: boolean) => deref === 'L' || (deref === 'H' && top) || (!deref && !recursive);
  const mode = lastOf(opts, ['i', 'n']) ?? '', update = opts.has('u') || opts.get('update') === 'older' || (opts.has('update') && !opts.get('update'));
  const skip = mode === 'n' || opts.get('update') === 'none';
  if (mode === 'n') noClobber(ctx);
  let status = 0;
  const failed = (text: string) => { status = 1; ctx.fail(text); return false; };
  // What was copied, so that a directory is not copied into itself and hard links stay links.
  const made = new Set<number>(), looped = new Set<string>(), links = new Map<number, string>();

  const attributes = (from: Inode, to: Inode, existed: boolean) => {
    if (keeps('ownership')) { if (cred.uid === 0) to.uid = from.uid; if (cred.uid === 0 || from.gid === cred.gid || cred.groups.includes(from.gid)) to.gid = from.gid; }
    if (keeps('mode')) to.mode = keeps('ownership') && (to.uid !== from.uid || to.gid !== from.gid) ? from.mode & 0o1777 : from.mode; else if (!existed) to.mode = (from.mode & 0o777 & ~sh.umask) | (to.type === 'd' ? to.mode & 0o2000 : 0);
    if (keeps('timestamps')) { to.mtime = from.mtime; to.atime = from.atime; }
  };
  async function copy(from: string, to: string, top: [string, string] | null): Promise<boolean> {
    let node: Inode;
    try { ({ node } = find(ctx, from, follows(top === null) || (top === null && from.endsWith('/')))); } catch (error) { return failed(`cannot stat ${q(from)}: ${message(error)}`); }
    if (node.type === 'd' && !recursive) return failed(`-r not specified; omitting directory ${q(from)}`);
    const roots = top ?? [from, to];
    if (node.type === 'd' && made.has(node.ino)) { looped.add(roots[0]); return failed(`cannot copy a directory, ${q(roots[0])}, into itself, ${q(roots[1])}`); }
    let old = lookup(ctx, to, false);
    // Something below a name that is no directory.
    if (!old) try { find(ctx, to, false); } catch (error) { if (error instanceof FsError && error.code === 'ENOTDIR' && !to.endsWith('/')) return failed(ubuntu(ctx) ? `cannot stat ${q(to)}: Not a directory` : `failed to access ${q(to)}: Not a directory`); }
    const dangling = old?.type === 'l' && !lookup(ctx, to);
    if (old?.type === 'l' && node.type !== 'l' && !dangling && !opts.has('remove-destination')) old = lookup(ctx, to);
    if (old) {
      if (old.ino === node.ino && !(opts.has('b') && node.type !== 'd')) {
        if (node.type === 'd') return failed(`${q(from)} and ${q(to)} are the same file`);
        if (opts.has('l')) return true;
        return failed(`${q(from)} and ${q(to)} are the same file`);
      }
      if (node.type === 'd' && old.type !== 'd') return failed(`cannot overwrite non-directory ${q(to)} with directory ${q(from)}`);
      if (node.type !== 'd' && old.type === 'd') return failed(`cannot overwrite directory ${q(to)} with non-directory`);
      if (node.type !== 'd') {
        if (update && old.mtime >= node.mtime) return true;
        if (skip) return true;
        if (mode === 'i' && !await confirm(ctx, overwrite(ctx, to, old, opts.has('f') || opts.has('remove-destination')))) { if (ubuntu(ctx)) status = 1; return false; }
      }
    }
    if (node.type === 'd') {
      if (!canList(ctx, node)) return failed(`cannot access ${q(from)}: Permission denied`);
      let dir = old;
      if (!dir) {
        try { dir = fs.mkdir(to, 0o777 & ~sh.umask, cred, cwd); } catch (error) { return failed(`cannot create directory ${q(to)}: ${message(error)}`); }
        if (opts.has('v')) ctx.out(`${q(from)} -> ${q(to)}\n`);
      }
      made.add(dir.ino);
      let ok = true;
      for (const name of names(node)) { if (!await copy(below(from, name), below(to, name), roots)) ok = false; if (looped.has(roots[0])) break; }
      attributes(node, dir, old !== null);
      return ok;
    }
    const kept = opts.has('b') || opts.has('backup') || opts.has('S') ? backup(ctx, opts, to) : null;
    if (kept) old = null;
    if (opts.has('v')) ctx.out(`${q(from)} -> ${q(to)}${kept ? ` (backup: ${q(kept)})` : ''}\n`);
    if (opts.has('s') || opts.has('l') || (keeps('links') && node.nlink > 1 && links.has(node.ino))) {
      try {
        if (old) { if (!opts.has('f') && !links.has(node.ino)) throw new FsError('EEXIST'); fs.unlink(to, cred, cwd); }
        if (opts.has('s')) {
          if (!from.startsWith('/') && dirname(to) !== '.') return failed(`${q(to)}: can make relative symbolic links only in current directory`);
          fs.symlink(from, to, cred, cwd);
        } else fs.hardlink(opts.has('l') ? node : lookup(ctx, links.get(node.ino)!, false) ?? node, to, cred, cwd);
        return true;
      } catch (error) { return failed(`cannot create ${opts.has('s') ? 'symbolic' : 'hard'} link ${q(to)}${opts.has('s') ? '' : ` to ${q(from)}`}: ${message(error)}`); }
    }
    if (node.type === 'l') {
      try { if (old) fs.unlink(to, cred, cwd); const link = fs.symlink(node.target!, to, cred, cwd); if (keeps('timestamps')) link.mtime = node.mtime; if (keeps('ownership') && cred.uid === 0) { link.uid = node.uid; link.gid = node.gid; } return true; } catch (error) { return failed(`cannot create symbolic link ${q(to)}: ${message(error)}`); }
    }
    if ((node.type !== 'f' && recursive) && cred.uid === 0) {
      try { const { dir, name } = fs.parent(to, cred, cwd); const copy_ = fs.create(node.type, node.mode, cred); copy_.rdev = node.rdev; fs.link(dir, name, copy_); return true; } catch (error) { return failed(`cannot create special file ${q(to)}: ${message(error)}`); }
    }
    if (!fs.can(node, 4, cred)) return failed(`cannot open ${q(from)} for reading: Permission denied`);
    if (dangling) return failed(`not writing through dangling symlink ${q(to)}`);
    if (to === '') return failed("cannot create regular file '': No such file or directory");
    if (!old && to.endsWith('/')) return failed(`cannot create regular file ${q(to)}: Not a directory`);
    const data = node.type === 'f' ? node.bin ? '' : fs.text(node) : '';
    let file: Inode;
    const write = () => fs.write(to, data, cred, cwd, { mode: node.mode & 0o777 & ~sh.umask, careless: true });
    try {
      if (old && opts.has('remove-destination')) { fs.unlink(to, cred, cwd); old = null; }
      try { file = write(); } catch (error) { if (!old || !opts.has('f')) throw error; fs.unlink(to, cred, cwd); old = null; file = write(); }
    } catch (error) { return failed(`cannot create regular file ${q(to)}: ${message(error)}`); }
    if (file.type === 'f') {
      if (node.bin) { file.bin = node.bin; file.size = node.size; }
      attributes(node, file, old !== null);
    }
    if (keeps('links')) links.set(node.ino, normalize(to, cwd));
    return true;
  }
  if (opts.has('parents')) {
    const into = opts.get('t') ?? opts.rest.at(-1) ?? '', sources = opts.has('t') ? opts.rest : opts.rest.slice(0, -1);
    if (!isDir(ctx, into)) throw bad(ctx, 'with --parents, the destination must be a directory');
    for (const from of sources) {
      let at = '';
      if (!lookup(ctx, from, false)) { failed(`cannot stat ${q(from)}: No such file or directory`); continue; }
      for (const part of dirname(from) === '.' ? [] : dirname(from).split('/').filter(Boolean)) {
        at = at ? `${at}/${part}` : from.startsWith('/') ? `/${part}` : part;
        const to = below(into, at.replace(/^\/+/, ''));
        if (!lookup(ctx, to)) { fs.mkdir(to, 0o777 & ~sh.umask, cred, cwd); if (opts.has('v')) ctx.out(`${at} -> ${to}\n`); }
      }
      await copy(from, below(into, from.replace(/^\/+/, '')), null);
    }
    return status;
  }
  for (const { from, to } of targets(ctx, opts, opts.rest)) {
    // "cp -r dir/. x" and "cp -r dir/.. x" copy what is inside.
    const inside = /(^|\/)\.\.?\/?$/.test(from) && to.endsWith(`/${basename(from)}`);
    await copy(from, inside ? dirname(to) : to, null);
  }
  return status;
}

async function mv(ctx: Ctx, args: string[]): Promise<number> {
  const { m: { fs }, sh: { cred, cwd } } = ctx;
  const opts = options(ctx, args, ['b', 'backup=?', 'f|force', 'i|interactive', 'n|no-clobber', 'S|suffix=', 't|target-directory=', 'T|no-target-directory', 'u', 'update=?', 'v|verbose', '!strip-trailing-slashes', '!Z|context', '!debug', '!no-copy'], { words: WORDS[ctx.name], usage: '[OPTION]... SOURCE... DIRECTORY', does: 'Rename SOURCE to DEST, or move SOURCE(s) to DIRECTORY.' });
  const mode = lastOf(opts, ['f', 'i', 'n']);
  let status = 0;
  for (const { from, to } of targets(ctx, opts, opts.rest)) {
    const failed = (text: string) => { status = 1; ctx.fail(text); };
    let node: Inode;
    try { node = find(ctx, from, false).node; if (from.endsWith('/') && node.type !== 'd') throw new FsError('ENOTDIR'); } catch (error) { failed(`cannot stat ${q(from)}: ${message(error)}`); continue; }
    let old = lookup(ctx, to, false);
    if (old) {
      if (old.ino === node.ino) {
        if (normalize(from, cwd) === normalize(to, cwd) || node.type === 'd') { if (node.type === 'd' && normalize(from, cwd) !== normalize(to, cwd)) continue; failed(node.type === 'd' && to !== from && to.startsWith(`${from}/`) ? `cannot move ${q(from)} to a subdirectory of itself, ${q(to)}` : `${q(from)} and ${q(to)} are the same file`); continue; }
        fs.unlink(from, cred, cwd);
        continue;
      }
      if (node.type === 'd' && old.type !== 'd') { failed(`cannot overwrite non-directory ${q(to)} with directory ${q(from)}`); continue; }
      if (node.type !== 'd' && old.type === 'd') { failed(`cannot overwrite directory ${q(to)} with non-directory`); continue; }
      if (mode === 'n' || opts.get('update') === 'none') { if (mode === 'n' && ubuntu(ctx)) failed(`not replacing ${q(to)}`); continue; }
      if ((opts.has('u') || (opts.has('update') && ['', 'older'].includes(opts.get('update')!))) && old.type !== 'd' && old.mtime >= node.mtime) continue;
      const locked = old.type !== 'l' && !fs.can(old, 2, cred);
      if (mode === 'i' || (mode !== 'f' && locked && ctx.in.tty)) {
        if (!await confirm(ctx, overwrite(ctx, to, old, true))) { if (ubuntu(ctx)) status = 1; continue; }
      }
    }
    try {
      const kept = backup(ctx, opts, to);
      if (kept) old = null;
      if (node.type !== 'd' && to.endsWith('/')) throw new FsError('ENOTDIR');
      if (node.type === 'd' && node.uid !== cred.uid && cred.uid !== 0 && dirname(normalize(from, cwd)) !== dirname(normalize(to, cwd)) && !fs.can(node, 2, cred)) throw new FsError('EACCES');
      fs.rename(from, to, cred, cwd);
      if (opts.has('v')) ctx.out(`renamed ${q(from)} -> ${q(to)}${kept ? ` (backup: ${q(kept)})` : ''}\n`);
    } catch (error) {
      if (!(error instanceof FsError)) throw error;
      if (error.code === 'EINVAL') failed(`cannot move ${q(from)} to a subdirectory of itself, ${q(to)}`);
      else if (error.code === 'ENOTEMPTY') failed(ubuntu(ctx) ? `cannot overwrite ${q(to)}: ${error.message}` : `cannot move ${q(from)} to ${q(to)}: ${error.message}`);
      else failed(`cannot move ${q(from)} to ${q(to)}: ${error.message}`);
    }
  }
  return status;
}

// rm's options; after a wrong one it points out a file whose name looks like an option.
function rmOptions(ctx: Ctx, args: string[], specs: string[], about: Parameters<typeof options>[3]): Options {
  try { return options(ctx, args, specs, about); } catch (error) {
    const file = args.find(arg => /^-./.test(arg) && lookup(ctx, arg, false));
    if (!(error instanceof Usage) || !file || !/ option /.test(error.message)) throw error;
    throw new Usage(error.message.replace("\nTry '", `\nTry 'rm ./${file}' to remove the file ${q(file)}.\nTry '`), error.status);
  }
}
async function rm(ctx: Ctx, args: string[]): Promise<number> {
  const { m: { fs }, sh: { cred, cwd } } = ctx;
  const opts = rmOptions(ctx, args, ['d|dir', 'f|force', 'i', 'I', 'interactive=?', 'r|R|recursive', 'v|verbose', 'no-preserve-root', 'preserve-root=?', '!one-file-system'], { words: WORDS[ctx.name], usage: '[OPTION]... [FILE]...', does: 'Remove (unlink) the FILE(s).' });
  const last = lastOf(opts, ['f', 'i', 'I', 'interactive']), when = opts.get('interactive');
  const force = opts.has('f') && last === 'f', always = last === 'i' || (last === 'interactive' && ['', 'always', 'yes'].includes(when!)), once = last === 'I' || (last === 'interactive' && when === 'once');
  const recursive = opts.has('r');
  if (!opts.rest.length) { if (force) return 0; throw bad(ctx, 'missing operand'); }
  let status = 0;
  if (once && (recursive || opts.rest.length > 3) && !await confirm(ctx, `rm: remove ${opts.rest.length} argument${opts.rest.length === 1 ? '' : 's'}${recursive ? ' recursively' : ''}? `)) return 0;
  const failed = (path: string, why: string) => { status = 1; ctx.fail(`cannot remove ${q(path)}: ${why}`); return false; };
  // Goes ahead by itself, or asks: always with -i, and for a file the user may not write when a person is there.
  const ask = async (node: Inode, what: (locked: string) => string) => {
    const locked = !force && ctx.in.tty && node.type !== 'l' && !fs.can(node, 2, cred);
    return (!always && !locked) || confirm(ctx, `rm: ${what(locked ? 'write-protected ' : '')}? `);
  };
  // False when something under it is known to stay (an error, or a "no" to going into a directory), so that what holds it is
  // left without a further question.
  async function remove(path: string, node: Inode): Promise<boolean> {
    try {
      if (/^\/(proc|sys)\/./.test(normalize(path, cwd))) return failed(path, 'Operation not permitted');
      if (node.type !== 'd') {
        if (!await ask(node, locked => `remove ${locked}${node.type === 'f' && fs.sizeOf(node) === 0 ? 'regular empty file' : TYPE_NAMES[node.type]} ${q(path)}`)) return true;
        fs.unlink(path, cred, cwd);
        if (opts.has('v')) ctx.out(`removed ${q(path)}\n`);
        return true;
      }
      const empty = !node.entries!.size;
      if (!recursive && !(opts.has('d') && empty)) return failed(path, opts.has('d') ? 'Directory not empty' : 'Is a directory');
      if (recursive && !canList(ctx, node) && !(force && empty)) return failed(path, 'Permission denied');
      if (!empty) {
        if (!await ask(node, locked => `descend into ${locked}directory ${q(path)}`)) return false;
        let clear = true;
        for (const name of names(node)) {
          await ctx.sh.breathe();
          if (!(canEnter(ctx, node) ? await remove(below(path, name), child(ctx, node, name)) : failed(below(path, name), 'Permission denied'))) clear = false;
        }
        if (!clear) return false;
      }
      if (!await ask(node, locked => `remove ${locked}directory ${q(path)}`)) return !empty;
      fs.rmdir(path, cred, cwd);
      if (opts.has('v')) ctx.out(`removed directory ${q(path)}\n`);
      return true;
    } catch (error) { return failed(path, message(error)); }
  }
  for (const path of opts.rest) {
    if (recursive && /(^|\/)\.\.?\/*$/.test(path)) { status = 1; ctx.fail(`refusing to remove '.' or '..' directory: skipping ${q(path)}`); continue; }
    let node: Inode;
    try { node = find(ctx, path, false).node; } catch (error) {
      if (!(force && error instanceof FsError && ['ENOENT', 'ENOTDIR'].includes(error.code))) failed(path, message(error));
      continue;
    }
    if (recursive && !opts.has('no-preserve-root') && node.ino === fs.over(fs.nodes.get(fs.root)!).ino) {
      status = 1;
      ctx.err(`rm: it is dangerous to operate recursively on ${q(path)}${path === '/' ? '' : " (same as '/')"}\nrm: use --no-preserve-root to override this failsafe\n`);
      continue;
    }
    await remove(path, node);
  }
  return status;
}

const permission = (ctx: Ctx, text: string): ModeChange => { const change = parseMode(text); if (!change) throw plain(ctx, `invalid mode ${curly(text)}`); return change; };
function mkdir(ctx: Ctx, args: string[]): number {
  const { m: { fs }, sh } = ctx;
  const opts = options(ctx, args, ['m|mode=', 'p|parents', 'v|verbose', '!Z', '!context=?'], { words: WORDS[ctx.name], usage: '[OPTION]... DIRECTORY...', does: 'Create the DIRECTORY(ies), if they do not already exist.' });
  operand(ctx, opts.rest, 'operand');
  const change = opts.has('m') ? permission(ctx, opts.get('m')!) : null;
  let status = 0;
  const make = (path: string, last: boolean) => {
    const node = fs.mkdir(path, 0o777 & ~sh.umask, sh.cred, sh.cwd);
    if (last && change) node.mode = change(0o777, false, sh.umask);
    if (opts.has('v')) ctx.out(`mkdir: created directory ${q(path)}\n`);
  };
  for (const path of opts.rest) {
    if (!opts.has('p')) { try { if (!path) throw new FsError('ENOENT'); make(path, true); } catch (error) { status = ctx.fail(`cannot create directory ${curly(path)}: ${message(error)}`); } continue; }
    if (!path) { status = ctx.fail(`cannot create directory ${curly(path)}: No such file or directory`); continue; }
    const parts = path.split('/').filter(Boolean);
    let at = path.startsWith('/') ? '/' : '';
    for (let i = 0; i < parts.length; i++) {
      at = at === '' || at === '/' ? at + parts[i] : `${at}/${parts[i]}`;
      const last = i === parts.length - 1;
      try {
        const there = lookup(ctx, at);
        if (there?.type === 'd') continue;
        if (there) throw new FsError(last ? 'EEXIST' : 'ENOTDIR');
        make(at, last);
      } catch (error) { status = ctx.fail(`cannot create directory ${curly(at)}: ${message(error)}`); break; }
    }
  }
  return status;
}
function rmdir(ctx: Ctx, args: string[]): number {
  const { m: { fs }, sh } = ctx;
  const opts = options(ctx, args, ['p|parents', 'v|verbose', 'ignore-fail-on-non-empty'], { words: WORDS[ctx.name], usage: '[OPTION]... DIRECTORY...', does: 'Remove the DIRECTORY(ies), if they are empty.' });
  operand(ctx, opts.rest, 'operand');
  let status = 0;
  for (const path of opts.rest) {
    let at = path.replace(/(.)\/+$/, opts.has('p') ? '$1' : '$1/'), first = true;
    if (!opts.has('p')) at = path;
    for (;;) {
      if (opts.has('v')) ctx.out(`rmdir: removing directory, ${q(at)}\n`);
      try { if (!at) throw new FsError('ENOENT'); find(ctx, at, false); fs.rmdir(at, sh.cred, sh.cwd); } catch (error) {
        if (!(error instanceof FsError)) throw error;
        if (error.code === 'ENOTEMPTY' && opts.has('ignore-fail-on-non-empty')) break;
        status = ctx.fail(`failed to remove ${first ? '' : 'directory '}${q(at)}: ${error.message}`);
        break;
      }
      first = false;
      if (!opts.has('p') || !at.includes('/') || dirname(at) === '/') break;
      at = dirname(at);
    }
  }
  return status;
}

// [[CC]YY]MMDDhhmm[.ss]
function stampTime(ctx: Ctx, text: string): number | null {
  const m = /^(?:(\d\d)?(\d\d))?(\d\d)(\d\d)(\d\d)(\d\d)(?:\.(\d\d))?$/.exec(text);
  if (!m) return null;
  const year = m[2] === undefined ? localParts(ctx.m, ctx.sh, now(ctx)).year : m[1] ? Number(m[1] + m[2]) : Number(m[2]) + (Number(m[2]) < 69 ? 2000 : 1900);
  const [month, day, hour, minute, second] = [m[3], m[4], m[5], m[6], m[7] ?? '0'].map(Number);
  if (month < 1 || month > 12 || day < 1 || day > new Date(Date.UTC(year, month, 0)).getUTCDate() || hour > 23 || minute > 59 || second > 60) return null;
  return fromLocal(ctx.m, ctx.sh, year, month, day, hour, minute, second);
}
function touch(ctx: Ctx, args: string[]): number {
  const { m: { fs }, sh } = ctx;
  const opts = options(ctx, args, ['a', 'c|no-create', 'd|date=', 'f', 'h|no-dereference', 'm', 'r|reference=', 't=', 'time='], { words: WORDS[ctx.name], usage: '[OPTION]... FILE...', does: 'Update the access and modification times of each FILE to the current time.' });
  let access = opts.has('a'), modify = opts.has('m');
  const which = opts.get('time');
  if (which !== undefined) {
    if (['atime', 'access', 'use'].includes(which)) access = true; else if (['mtime', 'modify'].includes(which)) modify = true;
    else throw new Usage(`touch: invalid argument ${curly(which)} for ${curly('--time')}\nValid arguments are:\n  - ${['atime', 'access', 'use'].map(curly).join(', ')}\n  - ${['mtime', 'modify'].map(curly).join(', ')}\nTry 'touch --help' for more information.\n`);
  }
  if (!access && !modify) access = modify = true;
  let atime = now(ctx), mtime = atime, given = false;
  if (opts.has('r')) {
    try { const { node } = find(ctx, opts.get('r')!); ({ atime, mtime } = node); given = true; } catch (error) { throw plain(ctx, `failed to get attributes of ${q(opts.get('r')!)}: ${message(error)}`); }
  }
  if (opts.has('t')) { const at = stampTime(ctx, opts.get('t')!); if (at === null) throw plain(ctx, `invalid date format ${curly(opts.get('t')!)}`); atime = mtime = at; given = true; }
  if (opts.has('d')) {
    const text = opts.get('d')!, a = parseDate(ctx.m, sh, text, atime), b = parseDate(ctx.m, sh, text, mtime);
    if (a === null || b === null) throw plain(ctx, `invalid date format ${curly(text)}`);
    atime = a; mtime = b; given = true;
  }
  operand(ctx, opts.rest);
  let status = 0;
  for (const path of opts.rest) {
    try {
      if (!path) throw new FsError('ENOENT');
      let node = lookup(ctx, path, !opts.has('h'));
      if (!node) {
        if (path.endsWith('/')) { status = ctx.fail(`setting times of ${q(path)}: No such file or directory`); continue; }
        if (opts.has('c')) { find(ctx, dirname(path)); continue; }
        if (opts.has('h')) { status = ctx.fail(`setting times of ${q(path)}: No such file or directory`); continue; }
        node = fs.write(path, '', sh.cred, sh.cwd, { mode: 0o666 & ~sh.umask });
      } else if (!owns(ctx, node) && (given || !fs.can(node, 2, sh.cred))) {
        status = ctx.fail(node.type === 'd' || given && fs.can(node, 2, sh.cred) ? `setting times of ${q(path)}: ${given ? 'Operation not permitted' : 'Permission denied'}` : `cannot touch ${q(path)}: Permission denied`);
        continue;
      }
      fs.checkRo(normalize(path, sh.cwd));
      if (access) node.atime = atime;
      if (modify) node.mtime = mtime;
      node.ctime = now(ctx);
    } catch (error) { if (!(opts.has('c') && error instanceof FsError && error.code === 'ENOENT')) status = ctx.fail(`cannot touch ${q(path)}: ${message(error)}`); }
  }
  return status;
}

export function relative(from: string, to: string): string {
  const a = from.split('/').filter(Boolean), b = to.split('/').filter(Boolean);
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return [...a.slice(i).map(() => '..'), ...b.slice(i)].join('/') || '.';
}
async function ln(ctx: Ctx, args: string[]): Promise<number> {
  const { m: { fs }, sh: { cred, cwd } } = ctx;
  const opts = options(ctx, args, ['b', 'backup=?', 'S|suffix=', 'f|force', 'i|interactive', 'L|logical', 'n|no-dereference', 'P|physical', 'r|relative', 's|symbolic', 't|target-directory=', 'T|no-target-directory', 'v|verbose', '!d|F|directory'], { words: WORDS[ctx.name], usage: '[OPTION]... TARGET... DIRECTORY', does: 'Make a link to TARGET with the name LINK_NAME, or links in DIRECTORY.' });
  const symbolic = opts.has('s');
  operand(ctx, opts.rest);
  const jobs = opts.rest.length === 1 && !opts.has('t') && !opts.has('T') ? [{ from: opts.rest[0], to: `./${basename(opts.rest[0])}` }] : targets(ctx, opts, opts.rest, !opts.has('n'));
  let status = 0;
  for (const { from, to } of jobs) {
    let node: Inode | null = null;
    if (!symbolic) {
      try { node = find(ctx, from, opts.has('L')).node; } catch (error) { status = ctx.fail(`failed to access ${q(from)}: ${message(error)}`); continue; }
      if (node.type === 'd') { status = ctx.fail(`${shown(from)}: hard link not allowed for directory`); continue; }
    }
    const old = lookup(ctx, to, false);
    let kept: string | null = null;
    try {
      if (old && (opts.has('f') || opts.has('i') || opts.has('b') || opts.has('backup'))) {
        if (old.type === 'd') { status = ctx.fail(`${shown(to)}: cannot overwrite directory`); continue; }
        if (opts.has('i') && lastOf(opts, ['f', 'i']) === 'i' && !await confirm(ctx, `ln: replace ${q(to)}? `)) { if (ubuntu(ctx)) status = 1; continue; }
        const same = node ? node.ino === old.ino && normalize(from, cwd) === normalize(to, cwd) : normalize(from, cwd) === normalize(to, cwd) && old.type !== 'l';
        if (same) { status = ctx.fail(`${q(from)} and ${q(to)} are the same file`); continue; }
        kept = backup(ctx, opts, to);
        if (!kept) fs.unlink(to, cred, cwd);
      }
      if (symbolic) fs.symlink(opts.has('r') ? relative(canonical(ctx, dirname(to), 'm'), canonical(ctx, from, 'm')) : from, to, cred, cwd);
      else {
        if (lookup(ctx, to, false)) throw new FsError('EEXIST');
        if ((node!.dev ?? 0) !== (fs.parent(to, cred, cwd).dir.dev ?? 0)) throw new FsError('EXDEV');
        // The kernel (fs.protected_hardlinks) lets only its owner link a file others may not read and write.
        if (cred.uid !== 0 && node!.uid !== cred.uid && (node!.type !== 'f' || (node!.mode & 0o4000) || !fs.can(node!, 6, cred))) { fs.parent(to, cred, cwd); throw new FsError(fs.can(fs.parent(to, cred, cwd).dir, 3, cred) ? 'EPERM' : 'EACCES'); }
        fs.hardlink(node!, to, cred, cwd);
      }
      if (opts.has('v')) ctx.out(`${kept ? `${q(kept)} ~ ` : ''}${q(to)} ${symbolic ? '->' : '=>'} ${q(symbolic ? lookup(ctx, to, false)?.target ?? from : from)}\n`);
    } catch (error) {
      if (!(error instanceof FsError)) throw error;
      const plainly = symbolic ? from !== '' : ['EEXIST', 'ENOSPC', 'EROFS'].includes(error.code);
      status = ctx.fail(`failed to create ${symbolic ? 'symbolic' : 'hard'} link ${q(to)}${plainly ? '' : ` ${symbolic ? '->' : '=>'} ${q(from)}`}: ${error.message}`);
    }
  }
  return status;
}
const shown = (name: string) => /^[\w./+,:@%-]+$/.test(name) ? name : q(name);

// Walks a tree for chmod -R and chown -R: links are met but not followed.
async function walk(ctx: Ctx, path: string, node: Inode, visit: (path: string, node: Inode) => void, after = false) {
  await ctx.sh.breathe();
  if (!after) visit(path, node);
  if (node.type === 'd') {
    if (!canList(ctx, node)) ctx.fail(`cannot read directory ${q(path)}: Permission denied`);
    else for (const name of names(node)) {
      if (!canEnter(ctx, node)) { ctx.fail(`cannot access ${q(below(path, name))}: Permission denied`); continue; }
      const one = ctx.m.fs.nodes.get(node.entries!.get(name)!)!;
      await walk(ctx, below(path, name), one.type === 'd' ? ctx.m.fs.over(one) : one, visit, after);
    }
  }
  if (after) visit(path, node);
}

async function chmod(ctx: Ctx, args: string[]): Promise<number> {
  const { m: { fs }, sh } = ctx;
  // "chmod -x file": what looks like an option is the mode.
  let dashed: string | null = null;
  const end = args.indexOf('--');
  const kept = args.filter((arg, i) => { if ((end < 0 || i < end) && /^-[rwxXstugoa,+=0-7-]+$/.test(arg) && !arg.startsWith('--')) { dashed = dashed === null ? arg : `${dashed},${arg}`; return false; } return true; });
  const opts = options(ctx, kept, ['c|changes', 'f|silent|quiet', 'v|verbose', 'R|recursive', 'reference=', 'no-preserve-root', 'preserve-root', '!H', '!L', '!P'], { words: WORDS[ctx.name], usage: '[OPTION]... MODE[,MODE]... FILE...', does: 'Change the mode of each FILE to MODE.' });
  let rest = opts.rest, change: ModeChange | null;
  const text = dashed ?? rest[0];
  if (opts.has('reference')) {
    try { const { mode } = find(ctx, opts.get('reference')!).node; change = () => mode; } catch (error) { throw plain(ctx, `failed to get attributes of ${q(opts.get('reference')!)}: ${message(error)}`); }
  } else {
    if (text === undefined) throw bad(ctx, 'missing operand');
    if (dashed === null) rest = rest.slice(1);
    if (!rest.length) throw bad(ctx, `missing operand after ${curly(text)}`);
    change = parseMode(text);
    if (!change) throw bad(ctx, `invalid mode: ${curly(text)}`);
  }
  if (!rest.length) throw bad(ctx, 'missing operand');
  const quiet = opts.has('f'), verbose = opts.has('v'), changes = opts.has('c') || verbose;
  let status = 0;
  const failed = (message_: string) => { status = 1; if (!quiet) ctx.fail(message_); };
  const say = (mode: number) => `${octal(mode)} (${rwx(mode)})`;
  const visit = (path: string, node: Inode) => {
    if (node.type === 'l') { if (verbose) ctx.out(`neither symbolic link ${q(path)} nor referent has been changed\n`); return; }
    const old = node.mode, next = change!(old, node.type === 'd', sh.umask);
    if (!owns(ctx, node)) { failed(`changing permissions of ${q(path)}: Operation not permitted`); if (verbose) ctx.out(`failed to change mode of ${q(path)} from ${say(old)} to ${say(next)}\n`); return; }
    try { fs.checkRo(normalize(path, sh.cwd)); } catch (error) { failed(`changing permissions of ${q(path)}: ${message(error)}`); return; }
    if (ownerOn(ctx.m, node)) return;
    node.mode = isRoot(ctx) || node.gid === sh.cred.gid || sh.cred.groups.includes(node.gid) ? next : next & ~0o2000;
    if (next !== old) { node.ctime = now(ctx); if (changes) ctx.out(`mode of ${q(path)} changed from ${say(old)} to ${say(next)}\n`); } else if (verbose) ctx.out(`mode of ${q(path)} retained as ${say(next)}\n`);
    if (dashed !== null) {
      // The mask kept some bits that the letters alone would have taken away.
      const naive = change!(old, node.type === 'd', 0);
      if (next & ~naive) failed(`${shown(path)}: new permissions are ${rwx(next)}, not ${rwx(naive)}`);
    }
  };
  for (const path of rest) {
    try {
      const { node } = find(ctx, path);
      if (opts.has('R') && opts.has('preserve-root') && find(ctx, path).path === '/') { ctx.err(`chmod: it is dangerous to operate recursively on ${q(path)}\nchmod: use --no-preserve-root to override this failsafe\n`); status = 1; continue; }
      if (opts.has('R')) await walk(ctx, path, node, visit); else visit(path, node);
    } catch (error) {
      if (lookup(ctx, path, false)?.type === 'l') { failed(`cannot operate on dangling symlink ${q(path)}`); if (verbose) ctx.out(`${q(path)} could not be accessed\n`); } else { failed(`cannot access ${q(path)}: ${message(error)}`); if (verbose) ctx.out(`${q(path)} could not be accessed\n`); }
    }
  }
  return status;
}

interface Owner { uid?: number; gid?: number; user: string | null; group: string | null }
// "user", "user:group", "user:" (with their own group), ":group"; names or numbers.
function owner(ctx: Ctx, text: string): Owner {
  const { m } = ctx;
  let at = text.indexOf(':');
  if (at < 0 && text.includes('.') && !m.user(text)) { at = text.indexOf('.'); if (!m.user(text.slice(0, at))) at = -1; else if (ubuntu(ctx)) ctx.fail(`warning: '.' should be ':': ${curly(text)}`); }
  const who = at < 0 ? text : text.slice(0, at), team = at < 0 ? null : text.slice(at + 1);
  let uid: number | undefined, gid: number | undefined, group = team || null;
  if (who) {
    const user = m.user(who) ?? (/^\d+$/.test(who) ? { uid: Number(who), gid: -1 } : null);
    if (!user) throw plain(ctx, `invalid user: ${curly(text)}`);
    uid = user.uid;
    if (team === '') { if (user.gid < 0) { const known = m.user(user.uid); if (!known) throw plain(ctx, `invalid spec: ${curly(text)}`); gid = known.gid; } else gid = user.gid; group = m.groupName(gid); }
  }
  if (team) {
    gid = m.group(team)?.gid ?? (/^\d+$/.test(team) ? Number(team) : undefined);
    if (gid === undefined) throw plain(ctx, `invalid group: ${curly(text)}`);
  }
  // With only a group, messages still speak of ownership, as ":group".
  return { uid, gid, user: who || (group && !/^\d+$/.test(group) ? '' : null), group };
}
async function changeOwner(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, only = ctx.name === 'chgrp';
  const opts = options(ctx, args, ['c|changes', 'f|silent|quiet', 'v|verbose', 'R|recursive', 'h|no-dereference', 'dereference', 'from=', 'reference=', 'no-preserve-root', 'preserve-root', '!H', '!L', 'P'], { words: WORDS[ctx.name], usage: only ? '[OPTION]... GROUP FILE...' : '[OPTION]... [OWNER][:[GROUP]] FILE...', does: only ? 'Change the group of each FILE to GROUP.' : 'Change the owner and/or group of each FILE to OWNER and/or GROUP.' });
  let rest = opts.rest, to: Owner;
  if (opts.has('reference')) {
    try { const { node } = find(ctx, opts.get('reference')!); to = { uid: only ? undefined : node.uid, gid: node.gid, user: only ? null : m.userName(node.uid), group: m.groupName(node.gid) }; } catch (error) { throw plain(ctx, `failed to get attributes of ${q(opts.get('reference')!)}: ${message(error)}`); }
  } else {
    if (!rest.length) throw bad(ctx, 'missing operand');
    if (rest.length === 1) throw bad(ctx, `missing operand after ${curly(rest[0])}`);
    if (only) {
      const gid = rest[0] === '' ? undefined : m.group(rest[0])?.gid ?? (/^\d+$/.test(rest[0]) ? Number(rest[0]) : undefined);
      if (gid === undefined && rest[0] !== '') throw plain(ctx, `invalid group: ${curly(rest[0])}`);
      to = { gid, user: null, group: rest[0] || null };
    } else to = owner(ctx, rest[0]);
    rest = rest.slice(1);
  }
  if (!rest.length) throw bad(ctx, 'missing operand');
  const from = opts.has('from') ? owner(ctx, opts.get('from')!) : null;
  const quiet = opts.has('f'), verbose = opts.has('v'), changes = opts.has('c') || verbose, { cred } = sh;
  let status = 0;
  const failed = (text: string) => { status = 1; if (!quiet) ctx.fail(text); };
  const what = to.user === null && to.group !== null ? 'group' : 'ownership';
  const spec = (user: string | null, group: string | null) => user !== null ? group !== null ? `${user}:${group}` : user : group ?? '';
  const visit = (path: string, node: Inode) => {
    const { uid = node.uid, gid = node.gid } = to;
    if (from && ((from.uid !== undefined && from.uid !== node.uid) || (from.gid !== undefined && from.gid !== node.gid))) return;
    const old = spec(to.user === null ? null : m.userName(node.uid), to.group === null ? null : m.groupName(node.gid));
    const asked = to.uid !== undefined || to.gid !== undefined, next = spec(to.user, to.group);
    const allowed = !asked || cred.uid === 0 || (node.uid === cred.uid && uid === node.uid && (gid === node.gid || cred.groups.includes(gid)));
    if (!allowed) { failed(`changing ${what} of ${q(path)}: Operation not permitted`); if (verbose) ctx.out(`failed to change ${what} of ${q(path)} from ${old} to ${next}\n`); return; }
    const same = uid === node.uid && gid === node.gid;
    if (!same && ownerOn(m, node)) { failed(`changing ${what} of ${q(path)}: Operation not permitted`); return; }
    if (asked) {
      node.uid = uid; node.gid = gid; node.ctime = now(ctx);
      // A change of owner takes the set-user-ID bit away.
      if (node.type === 'f') node.mode &= ~(0o4000 | (node.mode & 0o010 ? 0o2000 : 0));
    }
    if (same) { if (verbose) ctx.out(`${what} of ${q(path)} retained${old ? ` as ${old}` : ''}\n`); } else if (changes) ctx.out(`changed ${what} of ${q(path)} from ${old} to ${next}\n`);
  };
  for (const path of rest) {
    try {
      const { node } = find(ctx, path, !opts.has('h') && !opts.has('R'));
      if (opts.has('R') && opts.has('preserve-root') && find(ctx, path).path === '/') { ctx.err(`${ctx.name}: it is dangerous to operate recursively on ${q(path)}\n${ctx.name}: use --no-preserve-root to override this failsafe\n`); status = 1; continue; }
      if (opts.has('R')) await walk(ctx, path, node, visit, true); else visit(path, node);
    } catch (error) { failed(`${lookup(ctx, path, false)?.type === 'l' ? 'cannot dereference' : 'cannot access'} ${q(path)}: ${message(error)}`); }
  }
  return status;
}

function readlink(ctx: Ctx, args: string[]): number {
  const opts = options(ctx, args, ['f|canonicalize', 'e|canonicalize-existing', 'm|canonicalize-missing', 'n|no-newline', 'q|quiet', 's|silent', 'v|verbose', 'z|zero'], { words: WORDS[ctx.name], usage: '[OPTION]... FILE...', does: 'Print value of a symbolic link or canonical file name' });
  operand(ctx, opts.rest, 'operand');
  const mode = lastOf(opts, ['f', 'e', 'm']) as 'f' | 'e' | 'm' | undefined;
  const end = opts.has('z') ? '\u0000' : opts.has('n') && opts.rest.length === 1 ? '' : '\n';
  let status = 0;
  for (const path of opts.rest) {
    try {
      if (mode) { ctx.out(canonical(ctx, path, mode) + end); continue; }
      const { node } = find(ctx, path, false);
      if (node.type !== 'l') throw new FsError('EINVAL');
      ctx.out(node.target! + end);
    } catch (error) { status = 1; const why = message(error); if (opts.has('v')) ctx.fail(`${shown(path)}: ${why}`); }
  }
  return status;
}
function realpath(ctx: Ctx, args: string[]): number {
  const opts = options(ctx, args, ['e|canonicalize-existing', 'm|canonicalize-missing', 'L|logical', 'P|physical', 'q|quiet', 'relative-to=', 'relative-base=', 's|strip|no-symlinks', 'z|zero'], { words: WORDS[ctx.name], usage: '[OPTION]... FILE...', does: 'Print the resolved absolute file name;' });
  operand(ctx, opts.rest, 'operand');
  const mode = (lastOf(opts, ['e', 'm']) ?? 'f') as 'e' | 'm' | 'f';
  const real = (path: string) => { if (!opts.has('s')) return canonical(ctx, path, mode); const full = normalize(path, ctx.sh.cwd); if (mode === 'e') find(ctx, full); return full; };
  let status = 0;
  for (const path of opts.rest) {
    try {
      const full = real(path), base = opts.get('relative-base'), to = opts.get('relative-to') ?? base;
      const within = base === undefined || full === real(base) || full.startsWith(`${real(base)}/`);
      ctx.out((to !== undefined && within ? relative(real(to), full) : full) + (opts.has('z') ? '\u0000' : '\n'));
    } catch (error) { status = 1; const why = message(error); if (!opts.has('q')) ctx.fail(`${path === '' ? "''" : shown(path)}: ${why}`); }
  }
  return status;
}

function basenames(ctx: Ctx, args: string[]): number {
  const opts = options(ctx, args, ['a|multiple', 's|suffix=', 'z|zero'], { words: WORDS[ctx.name], usage: 'NAME [SUFFIX]', does: 'Print NAME with any leading directory components removed.', first: true });
  operand(ctx, opts.rest, 'operand');
  const many = opts.has('a') || opts.has('s');
  if (!many && opts.rest.length > 2) throw bad(ctx, `extra operand ${curly(opts.rest[2])}`);
  const suffix = many ? opts.get('s') ?? '' : opts.rest[1] ?? '';
  for (const name of many ? opts.rest : [opts.rest[0]]) {
    const base = name === '' ? '' : basename(name);
    ctx.out((suffix && base !== suffix && base.endsWith(suffix) ? base.slice(0, -suffix.length) : base) + (opts.has('z') ? '\u0000' : '\n'));
  }
  return 0;
}
function dirnames(ctx: Ctx, args: string[]): number {
  const opts = options(ctx, args, ['z|zero'], { words: WORDS[ctx.name], usage: '[OPTION] NAME...', does: 'Output each NAME with its last non-slash component and trailing slashes removed;' });
  operand(ctx, opts.rest, 'operand');
  for (const name of opts.rest) ctx.out((/^\/+$/.test(name) ? '/' : dirname(name)) + (opts.has('z') ? '\u0000' : '\n'));
  return 0;
}
function mktemp(ctx: Ctx, args: string[]): number {
  const { m: { fs, world }, sh } = ctx;
  const opts = options(ctx, args, ['d|directory', 'u|dry-run', 'q|quiet', 'p=', 'tmpdir=?', 'suffix=', 't'], { words: WORDS[ctx.name], usage: '[OPTION]... [TEMPLATE]', does: 'Create a temporary file or directory, safely, and print its name.' });
  if (opts.rest.length > 1) throw bad(ctx, 'too many templates');
  let template = opts.rest[0] ?? 'tmp.XXXXXXXXXX', suffix = opts.get('suffix') ?? '';
  const last = template.lastIndexOf('X');
  if (!opts.has('suffix') && last >= 0) { suffix = template.slice(last + 1); template = template.slice(0, last + 1); }
  if (opts.has('suffix') && !template.endsWith('X')) throw plain(ctx, `with --suffix, template ${curly(template)} must end in X`);
  const marks = /X*$/.exec(template)![0].length;
  if (marks < 3) throw plain(ctx, `too few X's in template ${curly((opts.rest[0] ?? '') + (opts.has('suffix') ? suffix : ''))}`);
  const temporary = sh.env('TMPDIR') || '/tmp';
  const dir = opts.get('p') || opts.get('tmpdir') || (opts.has('t') || opts.has('p') || opts.has('tmpdir') || !opts.rest.length ? temporary : '');
  const letters = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const full = dir ? below(dir, template) : template;
  const path = full.slice(0, -marks) + Array.from({ length: marks }, () => letters[Math.floor(world.random() * letters.length)]).join('') + suffix;
  try {
    if (opts.has('u')) { /* only the name */ } else if (opts.has('d')) fs.mkdir(path, 0o700, sh.cred, sh.cwd); else fs.write(path, '', sh.cred, sh.cwd, { mode: 0o600 });
  } catch (error) { const why = message(error); if (!opts.has('q')) ctx.fail(`failed to create ${opts.has('d') ? 'directory' : 'file'} via template ${curly(full + suffix)}: ${why}`); return 1; }
  ctx.out(`${path}\n`);
  return 0;
}

// The zones a computer can be set to: tzdata's files, each holding only its own name.
prepare(m => { for (const name of ZONE_NAMES) m.put(`/usr/share/zoneinfo/${name}`, zoneFile(name)); });

filePrograms({ cp, mv, rm, mkdir, rmdir, touch, ln, chmod, chown: changeOwner, chgrp: changeOwner, readlink, realpath, basename: basenames, dirname: dirnames, mktemp });
