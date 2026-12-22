// scp and sftp: files between the practice computers, copied from one file system in memory to the other. They imitate OpenSSH's
// commands and contain no real cryptography (see ./ssh-lib.ts).
import type { Machine } from '../machine.ts';
import { Input, programs, Shell, Usage, type Ctx } from '../shell.ts';
import { basename, FsError, joinPath, normalize, type Cred, type Inode } from '../vfs.ts';
import { formatIn, zoneName } from '../zone.ts';
import { modeString, parseMode } from './files-lib.ts';
import { getopt } from './getopt.ts';
import { connect, destination, settings, type Link, type Wish } from './ssh-client.ts';
import { absent, inWords } from './ssh-keys.ts';
import { begin, finish } from './ssh-server.ts';

const nl = '\r\n';
// One end of a copy: a computer, who one is there, and where relative names start.
interface Side { m: Machine; cred: Cred; cwd: string; umask: number; home: string }
const local = (ctx: Ctx): Side => ({ m: ctx.m, cred: ctx.sh.cred, cwd: ctx.sh.cwd, umask: ctx.sh.umask, home: ctx.sh.get('HOME') ?? '/' });
function far(link: Link): Side { const user = link.m.user(link.visit.user)!, there = link.m.fs.has(user.home)?.type === 'd' ? user.home : '/'; return { m: link.m, cred: link.m.cred(user), cwd: there, umask: 0o022, home: there }; }
const at = (side: Side, path: string): Inode | null => side.m.fs.has(path || '.', side.cred, side.cwd);
const isDir = (side: Side, path: string) => at(side, path)?.type === 'd';
const add = (dir: string, name: string) => !dir || dir === '.' ? name : dir.endsWith('/') ? dir + name : `${dir}/${name}`;
const matches = (side: Side, ctx: Ctx, pattern: string): string[] => {
  const user = side.m.user(side.cred.uid);
  if (!/[*?[]/.test(pattern) || !user) return at(side, pattern) || side.m.fs.has(pattern, side.cred, side.cwd, false) ? [pattern] : [];
  const before = side.m.nextPid, sh = new Shell(side.m, ctx.sh.host, user);
  side.m.nextPid = before; sh.cwd = side.cwd;
  return sh.glob(pattern);
};
// The server tells only three kinds of trouble apart.
const inBrief = (error: unknown) => { if (!(error instanceof FsError)) throw error; return ['ENOENT', 'ENOTDIR', 'ELOOP'].includes(error.code) ? 'No such file or directory' : ['EACCES', 'EPERM'].includes(error.code) ? 'Permission denied' : 'Failure'; };
const inFull = (error: unknown) => { if (!(error instanceof FsError)) throw error; return error.message; };

const amount = (bytes: number) => { let i = 0; while (bytes >= 10000 && i < 5) { bytes = Math.floor((bytes + 512) / 1024); i++; } return `${String(bytes).padStart(4)}${' KMGT'[i]}${i ? 'B' : ' '}`; };
function speed(perSecond: number): string {
  let n = Math.floor(perSecond * 100), i = 0;
  while (n >= 100_000 && i < 4) { n = Math.floor((n + 512) / 1024); i++; }
  if (!i) { i = 1; n = Math.floor((n + 512) / 1024); }
  return `${String(Math.floor(n / 100)).padStart(3)}.${Math.floor((n + 5) / 10) % 10}${' KMGT'[i]}B`;
}
function meter(ctx: Ctx, name: string, size: number) {
  const width = Math.max(1, (ctx.sh.host.columns || 80) - 36), shown = `${name.slice(0, width).padEnd(width)} `;
  const rate = size / (0.00022 + ctx.m.world.random() * 0.0001 + size / 90e6);
  ctx.out(`\r${shown}   0% ${amount(0)} ${speed(0)}/s   --:-- ETA\r${shown} 100% ${amount(size)} ${speed(rate)}/s   00:00    \n`);
}

// Copies one file. `say` gets what went wrong.
interface Copy { ctx: Ctx; from: Side; to: Side; up: boolean; keep: boolean; meter: boolean; say: (text: string) => void; tell?: (text: string) => void }
function copyFile(c: Copy, path: string, target: string): boolean {
  const { ctx, from, to, up } = c;
  let node: Inode, data: string;
  try { node = from.m.fs.resolve(path, from.cred, from.cwd).node; if (up && node.type !== 'd' && !from.m.fs.can(node, 4, from.cred)) throw new FsError('EACCES'); } catch (error) { c.say(up ? `open local "${path}": ${inFull(error)}` : `${path}: ${inBrief(error)}`); return false; }
  if (node.type !== 'f') { c.say(up ? `local "${path}${c.tell && node.type === 'd' && !path.endsWith('/') ? '/' : ''}" is not a regular file` : `download ${path}${node.type === 'd' && !path.endsWith('/') ? '/' : ''}: not a regular file`); return false; }
  try { data = from.m.fs.read(path, from.cred, from.cwd); } catch (error) { c.say(`remote open "${path}": ${inBrief(error)}`); return false; }
  const { bin, size, mode, mtime, atime } = node, bytes = from.m.fs.sizeOf(node);
  try {
    const made = to.m.fs.write(target, data, to.cred, to.cwd, { mode: mode & 0o777 & ~to.umask });
    if (bin) made.bin = bin;
    if (size !== undefined) made.size = size;
    if (c.keep && (to.cred.uid === 0 || made.uid === to.cred.uid)) Object.assign(made, { mode: mode & 0o777, mtime, atime });
  } catch (error) { c.say(up ? `dest open "${target}": ${inBrief(error)}` : `open local "${target}": ${inFull(error)}`); return false; }
  if (c.meter) meter(ctx, basename(path), bytes);
  return true;
}
function copyTree(c: Copy, path: string, target: string, depth = 0): boolean {
  const { from, to, up } = c, node = at(from, path);
  if (!node) { c.say(up ? `stat local "${path}": No such file or directory` : `${path}: No such file or directory`); return false; }
  if (node.type !== 'd') return copyFile(c, path, target);
  if (depth > 60) { c.say('Maximum directory depth exceeded: 64 levels'); return false; }
  c.tell?.(up ? `Entering ${path}` : `Retrieving ${path.replace(/(?<=.)\/$/, '')}`);
  let fresh = false;
  if (!isDir(to, target)) {
    try { to.m.fs.mkdir(target.replace(/(?<=.)\/+$/, ''), (node.mode & 0o777 & ~to.umask) | 0o300, to.cred, to.cwd); fresh = true; } catch (error) { c.say(up ? `remote mkdir "${target}": ${inBrief(error)}` : `mkdir ${target}: ${inFull(error)}`); return false; }
  }
  if (!from.m.fs.can(node, 5, from.cred)) { c.say(up ? `local opendir "${path}": Permission denied` : `remote readdir "${path}": Permission denied`); return false; }
  let fine = true;
  for (const name of [...node.entries!.keys()]) {
    const inner = add(path, name), child = at(from, inner);
    if (child?.type === 'd') fine = copyTree(c, inner, add(target, name), depth + 1) && fine;
    else if (child?.type === 'f') fine = copyFile(c, inner, add(target, name)) && fine;
    else c.say(up ? `"${inner}" is not a regular file` : `download "${inner}": not a regular file`);
  }
  const made = at(to, target);
  if (made && (fresh || c.keep) && made.uid === to.cred.uid) { made.mode = node.mode & 0o777 & (c.keep ? 0o777 : ~to.umask); if (c.keep) made.mtime = node.mtime; }
  return fine;
}

// host:path, user@host:path or scp://host/path; null for a file of this computer.
function remote(text: string): { wish: Wish; path: string; host: string } | null {
  const url = /^scp:\/\/([^/]+)(?:\/(.*))?$/.exec(text);
  if (url) return { wish: destination(`ssh://${url[1]}`), path: url[2] ?? '', host: url[1] };
  const m = /^((?:[^/:@]*@)?(?:\[[^\]]+\]|[^/:]+)):([\s\S]*)$/.exec(text);
  if (!m) return null;
  const to = destination(m[1]);
  return { wish: { ...to, host: to.host.replace(/^\[(.*)\]$/, '$1') }, path: m[2], host: m[1] };
}
const inHome = (side: Side, path: string) => path === '~' ? '.' : path.startsWith('~/') ? path.slice(2) || '.' : path || (side ? '.' : '');

const SCP = `usage: scp [-346ABCOpqRrsTv] [-c cipher] [-D sftp_server_path] [-F ssh_config]
           [-i identity_file] [-J destination] [-l limit] [-o ssh_option]
           [-P port] [-S program] [-X sftp_option] source ... target
`;
async function scp(ctx: Ctx, args: string[]): Promise<number> {
  const { list, rest, error } = getopt(args, '12346ABCTdfOpqRrstvD:F:J:M:P:S:c:i:l:o:X:'), has = (key: string) => list.some(([k]) => k === key), get = (key: string) => list.findLast(([k]) => k === key)?.[1];
  if (error) { ctx.err(`scp: ${inWords(error)}${SCP}`); return 1; }
  const other = list.find(([key]) => '12ARMdftDJSclX'.includes(key));
  if (other) return absent(ctx, other[0]);
  if (rest.length < 2) { ctx.err(SCP); return 1; }
  const sources = rest.slice(0, -1), last = rest.at(-1)!, to = remote(last), here = local(ctx), say = (text: string) => ctx.err(`scp: ${text}${nl}`);
  if (get('P') !== undefined && !(Number(get('P')) > 0 && Number(get('P')) < 65536)) { ctx.err(`scp: bad port "${get('P')}": invalid argument${nl}`); return 1; }
  const links = new Map<string, { link: Link; session: { id: number; child: number } }>();
  const open = async ({ wish, host }: { wish: Wish; host: string }): Promise<Side | number> => {
    const had = links.get(host);
    if (had) return far(had.link);
    let link: Link | number;
    try { link = await connect(ctx, settings(ctx, { ...wish, port: wish.port ?? get('P'), identities: list.filter(([key]) => key === 'i').map(([, value]) => value), options: list.filter(([key]) => key === 'o').map(([, value]) => value), config: get('F'), quiet: has('q'), verbose: has('v'), batch: has('B') })); } catch (caught) { if (!(caught instanceof Usage)) throw caught; ctx.err(caught.message); link = 255; }
    if (typeof link === 'number') { say('Connection closed'); return 255; }
    links.set(host, { link, session: begin(link.visit, null) });
    return far(link);
  };
  const plan = { ctx, keep: has('p'), meter: ctx.outTty && !has('q'), say };
  let status = 0;
  // Whether to copy a directory is said with -r.
  const one = (from: Side, path: string, side: Side, target: string, up: boolean) => has('r') && isDir(from, path) ? copyTree({ ...plan, from, to: side, up }, path, target) : copyFile({ ...plan, from, to: side, up }, path, target);
  try {
    if (!to && !sources.some(source => remote(source))) return await ctx.sh.invoke(['cp', ...(has('r') ? ['-r'] : []), ...(has('p') ? ['-p'] : []), '--', ...rest], { functions: false, builtin: false });
    if (!to && sources.length > 1 && !isDir(here, last)) { ctx.err(`${last}: ${at(here, last) ? 'Not a directory' : 'No such file or directory'}\n`); return 1; }
    for (const source of sources) {
      const given = remote(source);
      if (to) {
        const from = given ? await open(given) : here;
        if (typeof from === 'number') return from;
        const side = await open(to);
        if (typeof side === 'number') return side;
        const target = inHome(side, to.path), path = given ? inHome(from, given.path) : source;
        if (!at(from, path)) { if (!given) { say(`stat local "${source}": No such file or directory`); return 255; } say(`${path}: No such file or directory`); status = 1; continue; }
        if (sources.length > 1 && !isDir(side, target)) try { side.m.fs.mkdir(target.replace(/(?<=.)\/+$/, ''), 0o755, side.cred, side.cwd); } catch (caught) { say(`remote mkdir "${target}": ${inBrief(caught)}`); return 1; }
        const name = basename(normalize(path, from.cwd));
        if (!one(from, path, side, isDir(side, target) ? add(target, name) : target, true)) { say(`failed to upload ${has('r') && isDir(from, path) ? 'directory' : 'file'} ${path} to ${target}`); status = 1; }
        continue;
      }
      if (!given) { const done = await ctx.sh.invoke(['cp', ...(has('r') ? ['-r'] : []), ...(has('p') ? ['-p'] : []), '--', source, last], { functions: false, builtin: false }); if (done) status = 1; continue; }
      const from = await open(given);
      if (typeof from === 'number') return from;
      const pattern = inHome(from, given.path), found = matches(from, ctx, pattern);
      if (!found.length) { say(`${pattern}: No such file or directory`); status = 1; continue; }
      if (found.length > 1 && !isDir(here, last)) { say(`multiple files match pattern, but destination "${last}" is not a directory`); status = 1; continue; }
      for (const path of found) if (!one(from, path, here, isDir(here, last) ? add(last === '.' ? '' : last, basename(normalize(path, from.cwd))) : last, false)) status = 1;
    }
  } finally { for (const { link, session } of links.values()) finish(link.visit, session); }
  return status;
}

const SFTP = `usage: sftp [-46AaCfNpqrv] [-B buffer_size] [-b batchfile] [-c cipher]
          [-D sftp_server_command] [-F ssh_config] [-i identity_file]
          [-J destination] [-l limit] [-o ssh_option] [-P port]
          [-R num_requests] [-S program] [-s subsystem | sftp_server]
          [-X sftp_option] destination
`;
const HELP = `Available commands:
bye                                Quit sftp
cd path                            Change remote directory to 'path'
chgrp [-h] grp path                Change group of file 'path' to 'grp'
chmod [-h] mode path               Change permissions of file 'path' to 'mode'
chown [-h] own path                Change owner of file 'path' to 'own'
copy oldpath newpath               Copy remote file
cp oldpath newpath                 Copy remote file
df [-hi] [path]                    Display statistics for current directory or
                                   filesystem containing 'path'
exit                               Quit sftp
get [-afpR] remote [local]         Download file
help                               Display this help text
lcd path                           Change local directory to 'path'
lls [ls-options [path]]            Display local directory listing
lmkdir path                        Create local directory
ln [-s] oldpath newpath            Link remote file (-s for symlink)
lpwd                               Print local working directory
ls [-1afhlnrSt] [path]             Display remote directory listing
lumask umask                       Set local umask to 'umask'
mkdir path                         Create remote directory
progress                           Toggle display of progress meter
put [-afpR] local [remote]         Upload file
pwd                                Display remote working directory
quit                               Quit sftp
reget [-fpR] remote [local]        Resume download file
rename oldpath newpath             Rename remote file
reput [-fpR] local [remote]        Resume upload file
rm path                            Delete remote file
rmdir path                         Remove remote directory
symlink oldpath newpath            Symlink remote file
version                            Show SFTP version
!command                           Execute 'command' in local shell
!                                  Escape to local shell
?                                  Synonym for help
`;
const words = (line: string) => [...line.matchAll(/(?:"((?:\\.|[^"])*)"|'([^']*)'|((?:\\.|[^\s"'\\])+))+/g)].map(match => match[0].replace(/"((?:\\.|[^"])*)"|'([^']*)'|\\(.)/g, (_, a?: string, b?: string, c?: string) => a?.replace(/\\(.)/g, '$1') ?? b ?? c ?? ''));

async function sftp(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, { list, rest, error } = getopt(args, '1246AafhNpqrvCc:D:i:l:o:s:S:b:B:F:J:P:R:X:', {}, { first: true }), has = (key: string) => list.some(([k]) => k === key), get = (key: string) => list.findLast(([k]) => k === key)?.[1];
  if (error || has('h') || rest.length < 1 || rest.length > 2) { ctx.err((error ? inWords(error) : '') + SFTP); return 1; }
  const other = list.find(([key]) => '12AcDlsSBJRX'.includes(key));
  if (other) return absent(ctx, other[0]);
  const given = remote(rest[0].replace(/^sftp:/, 'scp:')) ?? { wish: destination(rest[0]), path: '', host: rest[0] };
  let batch: Input | null = null;
  if (get('b') !== undefined) { try { batch = get('b') === '-' ? ctx.in : new Input(m.fs.read(get('b')!, sh.cred, sh.cwd)); } catch (caught) { ctx.err(`${inFull(caught)} (${get('b')}).${nl}`); return 1; } } else if (!ctx.in.tty) batch = ctx.in;
  let link: Link | number;
  try { link = await connect(ctx, settings(ctx, { ...given.wish, port: given.wish.port ?? get('P'), identities: list.filter(([key]) => key === 'i').map(([, value]) => value), options: list.filter(([key]) => key === 'o').map(([, value]) => value), config: get('F'), quiet: has('q'), verbose: has('v'), batch: get('b') !== undefined })); } catch (caught) { if (!(caught instanceof Usage)) throw caught; ctx.err(caught.message); link = 255; }
  if (typeof link === 'number') { ctx.err(`\rConnection closed.  \nConnection closed${nl}`); return 255; }
  const session = begin(link.visit, null), there = far(link), here = local(ctx);
  const box = { showing: ctx.outTty && !has('q') };
  try {
    if (get('b') === undefined && !has('q')) ctx.err(`Connected to ${given.wish.host}.\n`);
    if (given.path) {
      const path = normalize(inHome(there, given.path), there.cwd);
      if (isDir(there, path)) { if (get('b') === undefined) ctx.out(`Changing to: ${path}\n`); there.cwd = path; } else return await command(ctx, there, here, box, ['get', ...(has('r') ? ['-r'] : []), path, ...rest.slice(1)]) ? 0 : 1;
    }
    for (;;) {
      const line = batch ? await batch.readLine() : await sh.host.ask('sftp> ');
      if (line === null) { if (!batch) ctx.out('\n'); return 0; }
      if (batch) ctx.out(`sftp> ${line}\n`);
      const text = line.trim().replace(/^-/, '');
      if (!text || text.startsWith('#')) continue;
      if (/^(bye|exit|quit)\b/i.test(text)) return 0;
      let fine: boolean;
      if (text.startsWith('!')) {
        if (text === '!') { ctx.err('sftp: ! だけの使い方は練習用の環境では使えません\n'); continue; }
        const child = sh.fork();
        child.cwd = here.cwd;
        fine = await child.isolated(() => child.runText(text.slice(1))) === 0;
      } else fine = await command(ctx, there, here, box, words(text));
      // A batch file stops at the first thing that goes wrong, unless its line starts with -.
      if (!fine && get('b') !== undefined && !line.trim().startsWith('-')) return 1;
    }
  } finally { finish(link.visit, session); }
}
async function command(ctx: Ctx, there: Side, here: Side, box: { showing: boolean }, line: string[]): Promise<boolean> {
  const [name, ...rest] = line, verb = name.toLowerCase(), say = (text: string) => { ctx.err(text + nl); return false; }, { fs } = there.m;
  const flags: string[] = [], paths: string[] = [];
  for (const word of rest) if (/^-./.test(word) && !paths.length && verb !== 'lls') flags.push(...word.slice(1)); else paths.push(word);
  const full = (path: string) => normalize(path, there.cwd), all = verb === 'dir' ? 'ls' : verb === 'mget' ? 'get' : verb === 'mput' ? 'put' : verb;
  const allowed: Record<string, string> = { get: 'afpPrR', put: 'afpPrR', reget: 'afpPrR', reput: 'afpPrR', ls: '1afhlnrSt', ln: 's', chmod: 'h', chown: 'h', chgrp: 'h', df: 'hi' };
  const bad = flags.find(flag => !(allowed[all] ?? '').includes(flag));
  if (bad) return say(`${verb}: Invalid flag -${bad}`);
  const attempt = (label: string, run: () => void) => { try { run(); return true; } catch (caught) { return say(`${label}: ${inBrief(caught)}`); } };
  const missing = () => say(`You must specify a path after a ${verb} command.`);
  switch (all) {
    case 'help': case '?': ctx.out(HELP); return true;
    case 'version': ctx.out('SFTP protocol version 3\n'); return true;
    case 'pwd': ctx.out(`Remote working directory: ${there.cwd}\n`); return true;
    case 'lpwd': ctx.out(`Local working directory: ${here.cwd}\n`); return true;
    case 'progress': box.showing = !box.showing; ctx.out(`Progress meter ${box.showing ? 'enabled' : 'disabled'}\n`); return true;
    case 'cd': {
      const path = full(paths[0] === undefined ? there.home : inHome(there, paths[0]) === '.' && paths[0] !== '.' ? there.home : paths[0]);
      const node = at(there, path);
      if (!node) { try { fs.resolve(path, there.cred, '/'); } catch (caught) { return say(`stat remote: ${inBrief(caught)}`); } return false; }
      if (node.type !== 'd') return say(`Can't change directory: "${path}" is not a directory`);
      there.cwd = path;
      return true;
    }
    case 'lcd': {
      const path = normalize(paths[0] ?? here.home, here.cwd), node = here.m.fs.has(path, here.cred);
      if (node?.type !== 'd' || !here.m.fs.can(node, 1, here.cred)) return say(`Couldn't change local directory to "${paths[0]}": ${!node ? 'No such file or directory' : node.type !== 'd' ? 'Not a directory' : 'Permission denied'}`);
      here.cwd = path;
      return true;
    }
    case 'lmkdir': if (!paths.length) return missing(); try { here.m.fs.mkdir(paths[0], 0o777 & ~here.umask, here.cred, here.cwd); return true; } catch (caught) { return say(`Couldn't create local directory "${paths[0]}": ${inFull(caught)}`); }
    case 'lumask': if (!/^[0-7]+$/.test(paths[0] ?? '')) return say('You must supply a numeric argument to the lumask command.'); here.umask = parseInt(paths[0], 8); ctx.out(`Local umask: ${paths[0].padStart(3, '0')}\n`); return true;
    case 'lls': { const child = ctx.sh.fork(); child.cwd = here.cwd; return await child.isolated(() => child.invoke(['ls', ...rest])) === 0; }
    case 'ls': return listing(ctx, there, flags, paths[0], say);
    case 'mkdir': return paths.length ? attempt(`remote mkdir "${full(paths[0])}"`, () => { fs.mkdir(full(paths[0]), 0o777 & ~there.umask, there.cred); }) : missing();
    case 'rmdir': return paths.length ? attempt(`remote rmdir "${full(paths[0])}"`, () => fs.rmdir(full(paths[0]), there.cred)) : missing();
    case 'rm': case 'delete': {
      if (!paths.length) return missing();
      const found = matches(there, ctx, full(paths[0]));
      let fine = true;
      for (const path of found.length ? found : [full(paths[0])]) { ctx.out(`Removing ${path}\n`); fine = attempt(`remote delete ${path}`, () => fs.unlink(path, there.cred)) && fine; }
      return fine;
    }
    case 'rename': case 'ln': case 'symlink': case 'cp': case 'copy': {
      if (paths.length < 2) return say(`You must specify two paths after a ${verb} command.`);
      const [a, b] = [full(paths[0]), full(paths[1])];
      if (all === 'rename') return attempt(`remote rename "${a}" to "${b}"`, () => fs.rename(a, b, there.cred));
      if (all === 'symlink' || flags.includes('s')) return attempt(`remote symlink file "${paths[0]}" to "${b}"`, () => { fs.symlink(paths[0], b, there.cred); });
      if (all === 'ln') return attempt(`remote link "${a}" to "${b}"`, () => fs.hardlink(fs.resolve(a, there.cred, '/').node, b, there.cred));
      return attempt(`Couldn't copy file "${a}" to "${b}"`, () => { fs.write(b, fs.read(a, there.cred), there.cred, '/', { mode: fs.has(a)!.mode & 0o777 }); });
    }
    case 'chmod': case 'chown': case 'chgrp': {
      if (paths.length < 2 || (all === 'chmod' ? !/^[0-7]+$/.test(paths[0]) : !/^\d+$/.test(paths[0]))) return say(paths.length ? `You must supply a numeric argument to the ${verb} command.` : `You must supply a numeric argument to the ${verb} command.`);
      const found = matches(there, ctx, full(paths[1]));
      let fine = found.length > 0;
      if (!fine) return say(`File "${full(paths[1])}" not found.`);
      for (const path of found) {
        ctx.out(`Changing ${all === 'chmod' ? 'mode' : all === 'chown' ? 'owner' : 'group'} on ${path}\n`);
        fine = attempt(`remote setstat "${path}"`, () => {
          const { node } = fs.resolve(path, there.cred, '/'), n = Number(paths[0]);
          if (there.cred.uid !== 0 && (node.uid !== there.cred.uid || (all === 'chown' && n !== node.uid) || (all === 'chgrp' && !there.cred.groups.includes(n)))) throw new FsError('EPERM');
          if (all === 'chmod') node.mode = parseMode(paths[0])!(node.mode, node.type === 'd', 0); else if (all === 'chown') node.uid = n; else node.gid = n;
          node.ctime = there.m.now();
        }) && fine;
      }
      return fine;
    }
    case 'get': case 'reget': case 'put': case 'reput': {
      if (!paths.length) return say(`You must specify at least one path after a ${verb} command.`);
      const up = all.endsWith('put'), tree = flags.some(flag => /r/i.test(flag)), [from, to] = up ? [here, there] : [there, here];
      const found = matches(from, ctx, up ? paths[0] : full(paths[0]));
      if (!found.length) return say(up ? `stat ${paths[0]}: No such file or directory` : `File "${full(paths[0])}" not found.`);
      const target = paths[1] === undefined ? null : up ? full(paths[1]) : paths[1];
      if (found.length > 1 && target !== null && !isDir(to, target)) return say(`Multiple paths match, but destination "${target}" is not a directory`);
      let fine = true;
      for (const path of found) {
        const dir = isDir(from, path), shown = dir && !path.endsWith('/') ? `${path}/` : path, own = basename(path);
        const into = target === null ? up ? joinPath(there.cwd, own) : own : isDir(to, target) ? add(target, own) : target;
        ctx.out(`${up ? 'Uploading' : 'Fetching'} ${shown} to ${into}\n`);
        const plan: Copy = { ctx, from, to, up, keep: flags.some(flag => /p/i.test(flag)), meter: box.showing, say, tell: text => ctx.out(`${text}\n`) };
        fine = (dir && tree ? copyTree(plan, up ? shown : path, into) : copyFile(plan, path, into)) && fine;
      }
      return fine;
    }
    case 'df': ctx.err('sftp: df は練習用の環境では使えません\n'); return false;
  }
  return say('Invalid command.');
}
function listing(ctx: Ctx, side: Side, flags: string[], given: string | undefined, say: (text: string) => boolean): boolean {
  const { fs } = side.m, on = (flag: string) => flags.includes(flag), pattern = given === undefined ? side.cwd : normalize(given, side.cwd), found = matches(side, ctx, pattern);
  if (!found.length) return say(`Can't ls: "${pattern}" not found`);
  const globbed = found.length > 1 || /[*?[]/.test(pattern) || !isDir(side, found[0]);
  let rows: { name: string; node: Inode }[], wide: number;
  // Names given relative to here are shown so.
  const strip = (path: string) => given?.startsWith('/') ? path : path.startsWith(`${side.cwd}/`) ? path.slice(side.cwd.length + 1) : side.cwd === '/' ? path.slice(1) : path;
  if (globbed) { rows = found.map(path => ({ name: strip(path), node: fs.has(path, side.cred, '/')! })); wide = Math.max(...found.map(path => path.length)); }
  else {
    const dir = at(side, found[0])!;
    if (!fs.can(dir, 4, side.cred)) return say(`remote readdir("${pattern === '/' ? '/' : `${pattern}/`}"): Permission denied`);
    const before = given === undefined || pattern === side.cwd ? '' : `${strip(pattern).replace(/\/$/, '')}/`;
    rows = [...(on('a') ? ['.', '..'] : []), ...fs.list(dir).filter(name => on('a') || !name.startsWith('.'))].map(name => ({ name: before + name, node: fs.has(name === '..' ? normalize('..', pattern) : joinPath(pattern, name), side.cred, '/', false)! })).filter(row => row.node);
    wide = Math.max(0, ...rows.map(row => row.name.length));
  }
  if (on('t')) rows.sort((a, b) => b.node.mtime - a.node.mtime); else if (on('S')) rows.sort((a, b) => fs.sizeOf(b.node) - fs.sizeOf(a.node));
  if (on('r')) rows.reverse();
  if (on('l') || on('n')) {
    const zone = zoneName(ctx.m, ctx.sh), now = ctx.m.now();
    for (const { name, node } of rows) {
      const old = node.mtime > now || now - node.mtime > 365.25 * 43200_000, size = fs.sizeOf(node);
      ctx.out(`${modeString(node)} ${'?'.padStart(4)} ${(on('n') ? String(node.uid) : side.m.userName(node.uid)).padEnd(8)} ${(on('n') ? String(node.gid) : side.m.groupName(node.gid)).padEnd(8)} ${(on('h') ? amount(size).trim() : String(size)).padStart(8)} ${formatIn(zone, node.mtime, old ? '%b %e  %Y' : '%b %e %H:%M')} ${name}\n`);
    }
    return true;
  }
  if (on('1')) { for (const { name } of rows) ctx.out(`${name}\n`); return true; }
  const columns = Math.max(1, Math.floor(80 / (wide + 2))), space = Math.floor(80 / columns);
  rows.forEach(({ name }, i) => ctx.out(name.padEnd(space) + ((i + 1) % columns === 0 ? '\n' : '')));
  if (rows.length % columns) ctx.out('\n');
  return true;
}
programs({ scp, sftp });
