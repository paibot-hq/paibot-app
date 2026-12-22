// What the file commands share: names in quotes, modes, questions, sizes, walking a tree, running another command.
import { textPrograms, textWidth } from './text-lib.ts';
import { blockOf, mountOf, type Mount } from './disk-lib.ts';
import { Input, type Ctx } from '../shell.ts';
import { basename, dirname, FsError, joinPath, normalize, type Found, type Inode, type NodeType } from '../vfs.ts';
export { basename, dirname, FsError, joinPath, normalize, textPrograms as filePrograms, textWidth, type Found, type Inode };

export const message = (error: unknown) => { if (error instanceof FsError) return error.message; throw error; };
export const find = (ctx: Ctx, path: string, follow = true): Found => ctx.m.fs.resolve(path, ctx.sh.cred, ctx.sh.cwd, follow);
export const lookup = (ctx: Ctx, path: string, follow = true): Inode | null => ctx.m.fs.has(path, ctx.sh.cred, ctx.sh.cwd, follow);
export const isDir = (ctx: Ctx, path: string) => lookup(ctx, path)?.type === 'd';
export const isRoot = (ctx: Ctx) => ctx.sh.cred.uid === 0;
export const now = (ctx: Ctx) => ctx.m.now();

// Names in messages: ‘name’ for most, and 'name' as the shell would need it typed.
export const curly = (name: string) => `‘${name}’`;
const SIMPLE = /^(?!~|#)[-+%,./:@\w~#{}\u0080-\u{10ffff}\]]+$/u;
export function shellQuote(name: string, always = false): string {
  // Control characters, and bytes that are not UTF-8.
  const wild = /[\u0000-\u001f\u007f\udc80-\udcff]/u.test(name);
  if (!always && SIMPLE.test(name) && name !== '{' && name !== '}') return name;
  if (wild) {
    // 'a'$'\n''b'
    const parts = name.split(/([\u0000-\u001f\u007f\udc80-\udcff]+)/u);
    return parts.map((part, i) => i % 2 ? `$'${[...part].map(c => ({ '\n': '\\n', '\t': '\\t', '\r': '\\r', '\u0007': '\\a', '\b': '\\b', '\f': '\\f', '\v': '\\v' } as Record<string, string>)[c] ?? `\\${(c.charCodeAt(0) & 255).toString(8).padStart(3, '0')}`).join('')}'` : part === '' && i > 0 && i === parts.length - 1 ? '' : `'${part.replace(/'/g, "'\\''")}'`).join('');
  }
  if (name.includes("'") && !/[!"$&()*;<=>?[^`|\\]/.test(name)) return `"${name}"`;
  return `'${name.replace(/'/g, "'\\''")}'`;
}
export const q = (name: string) => shellQuote(name, true);

export const TYPE_BITS: Record<NodeType, number> = { f: 0o100000, d: 0o040000, l: 0o120000, c: 0o020000, b: 0o060000, s: 0o140000, p: 0o010000 };
export const TYPE_NAMES: Record<NodeType, string> = { f: 'regular file', d: 'directory', l: 'symbolic link', c: 'character special file', b: 'block special file', s: 'socket', p: 'fifo' };
// rwxr-xr-x, with s and t.
export function rwx(mode: number): string {
  let out = '';
  for (const [shift, special, letter] of [[6, 0o4000, 's'], [3, 0o2000, 's'], [0, 0o1000, 't']] as const) {
    const bits = mode >> shift;
    out += (bits & 4 ? 'r' : '-') + (bits & 2 ? 'w' : '-') + (mode & special ? bits & 1 ? letter : letter.toUpperCase() : bits & 1 ? 'x' : '-');
  }
  return out;
}
export const modeString = (node: Inode) => `${node.type === 'f' ? '-' : node.type}${rwx(node.mode)}`;
export const octal = (mode: number, width = 4) => mode.toString(8).padStart(width, '0');

// What chmod, mkdir -m and find -perm read: 755, u+x,go-w. Gives how a mode changes, or null when it is not one.
export type ModeChange = (mode: number, dir: boolean, umask: number) => number;
export function parseMode(text: string): ModeChange | null {
  if (/^[0-7]+$/.test(text)) {
    const value = parseInt(text, 8);
    if (value > 0o7777) return null;
    // On a directory, 755 leaves set-user-ID and set-group-ID as they are; 00755 takes them off.
    return (mode, dir) => dir && text.length < 5 ? value | (mode & 0o6000) : value;
  }
  const changes: { who: number; op: string; what: string }[] = [];
  for (const clause of text.split(',')) {
    const m = /^([ugoa]*)((?:[-+=](?:[rwxXst]+|[ugo]|))+)$/.exec(clause);
    if (!m) return null;
    let who = 0;
    for (const c of m[1]) who |= { u: 0o4700, g: 0o2070, o: 0o1007, a: 0o7777 }[c]!;
    for (const [, op, what] of m[2].matchAll(/([-+=])([a-zA-Z]*)/g)) changes.push({ who, op, what });
  }
  return (mode, dir, umask) => {
    for (const { who, op, what } of changes) {
      let value = 0;
      if (/^[ugo]$/.test(what)) { const bits = (mode >> ({ u: 6, g: 3, o: 0 } as Record<string, number>)[what]) & 7; value = bits * 0o111; }
      else for (const c of what) value |= c === 'r' ? 0o444 : c === 'w' ? 0o222 : c === 'x' ? 0o111 : c === 'X' ? dir || mode & 0o111 ? 0o111 : 0 : c === 's' ? 0o6000 : 0o1000;
      const omit = dir && !what.includes('s') ? 0o6000 : 0;
      value &= (who || ~umask & 0o7777) & ~omit;
      if (op === '+') mode |= value;
      else if (op === '-') mode &= ~value;
      else mode = (mode & ((who ? ~who & 0o7777 : 0) | omit)) | value;
    }
    return mode;
  };
}
// Who may change a file's mode, owner's times and so on.
export const owns = (ctx: Ctx, node: Inode) => isRoot(ctx) || node.uid === ctx.sh.cred.uid;

// Asks y or n: at the keyboard, or from standard input when it is not one.
export async function confirm(ctx: Ctx, prompt: string): Promise<boolean> {
  let answer: string | null;
  if (ctx.in.tty) answer = await ctx.sh.host.ask(prompt);
  else { ctx.err(prompt); answer = await ctx.in.readLine(); }
  return /^\s*[yY]/.test(answer ?? '');
}

// Bytes as 4.0K, 139K, 1.4M: rounded up, as ls, du and df do.
export function human(bytes: number, base = 1024): string {
  if (bytes < base) return String(bytes);
  let value = bytes, unit = -1;
  const letters = base === 1024 ? 'KMGTPE' : 'kMGTPE';
  while (value >= base && unit < letters.length - 1) { value /= base; unit++; }
  const show = value < 9.95 ? Math.ceil(value * 10 - 1e-9) / 10 : Math.ceil(value - 1e-9);
  if (show >= base) return `1.0${letters[unit + 1]}`;
  return `${show < 10 ? show.toFixed(1) : show}${letters[unit]}`;
}
// --block-size and du -B: K, M, 1K, KB, 4096. Null when it can't be read.
export function blockSize(text: string): { size: number; suffix: string } | null {
  const m = /^(\d*)([kKMGT]?)(i?B)?$/.exec(text);
  if (!m || !text) return null;
  const power = ' KMGT'.indexOf(m[2].toUpperCase() || ' ');
  const size = Number(m[1] || 1) * (m[3] === 'B' ? 1000 : 1024) ** power;
  return size > 0 ? { size, suffix: m[1] ? '' : m[2].toUpperCase() + (m[3] ?? '') } : null;
}

// A directory's names in the order they were made, which is how the commands that do not sort meet them.
export const names = (node: Inode) => [...node.entries!.keys()];
export const child = (ctx: Ctx, dir: Inode, name: string): Inode => { const { fs } = ctx.m; return fs.over(fs.nodes.get(dir.entries!.get(name)!)!); };
export const below = (path: string, name: string) => path.endsWith('/') ? path + name : `${path}/${name}`;
// Reading a directory's names takes r, and reaching what they name takes x.
export const canList = (ctx: Ctx, dir: Inode) => ctx.m.fs.can(dir, 4, ctx.sh.cred);
export const canEnter = (ctx: Ctx, dir: Inode) => ctx.m.fs.can(dir, 1, ctx.sh.cred);

// The mounted file system a path (its links followed) lies on, and the numbers of its device.
export interface Mounted { mount: Mount; point: string; type: string; major: number; minor: number }
export function mounted(ctx: Ctx, path: string): Mounted {
  const mount = mountOf(ctx.m, path), block = mount.key ? blockOf(ctx.m, mount.key) : undefined;
  return { mount, point: mount.target, type: mount.type, major: block?.major ?? 0, minor: block?.minor ?? 20 + mount.id };
}

// The path with every link followed. `mode`: all of it must be there (e), all but the last name (f), or none (m).
export function canonical(ctx: Ctx, path: string, mode: 'e' | 'f' | 'm'): string {
  const { fs } = ctx.m;
  if (path === '') throw new FsError('ENOENT');
  const queue = (path.startsWith('/') ? path : `${ctx.sh.cwd}/${path}`).split('/').filter(Boolean);
  let out = '/', links = 0;
  while (queue.length) {
    const part = queue.shift()!;
    if (part === '.') continue;
    if (part === '..') { out = dirname(out); continue; }
    const next = joinPath(out, part);
    let node: Inode;
    try { node = fs.resolve(next, ctx.sh.cred, '/', false).node; } catch (error) {
      if (mode === 'm') { out = next; continue; }
      if (mode === 'f' && error instanceof FsError && error.code === 'ENOENT' && !queue.length) { out = next; continue; }
      throw error;
    }
    if (node.type === 'l') {
      if (++links > 40) { if (mode === 'm') { out = next; continue; } throw new FsError('ELOOP'); }
      if (node.target!.startsWith('/')) out = '/';
      queue.unshift(...node.target!.split('/').filter(Boolean));
      continue;
    }
    if (node.type !== 'd' && queue.length && mode !== 'm') throw new FsError('ENOTDIR');
    out = next;
  }
  return out;
}

// Runs a command by its words, as find -exec and xargs do: a program, not an alias or a builtin. Null when there is none.
export async function runProgram(ctx: Ctx, words: string[], { stdin, cwd }: { stdin?: Input; cwd?: string } = {}): Promise<number | null | 'denied'> {
  const sh = ctx.sh.fork();
  sh.io = new Map(ctx.io);
  if (stdin) sh.io.set(0, stdin);
  if (cwd) sh.cwd = cwd;
  const found = sh.find(words[0]);
  if (typeof found === 'string') return found.endsWith('Permission denied') || found.endsWith('Is a directory') ? 'denied' : null;
  await ctx.sh.breathe();
  return sh.isolated(() => sh.invoke(words, { functions: false, builtin: false }));
}

// Colours of names, as dircolors gives them.
const DIRCOLORS = 'di=01;34:ln=01;36:pi=40;33:so=01;35:bd=40;33;01:cd=40;33;01:or=40;31;01:su=37;41:sg=30;43:tw=30;42:ow=34;42:st=37;44:ex=01;32';
const BY_SUFFIX: [string, string][] = [
  ['01;31', 'tar tgz arc arj taz lha lz4 lzh lzma tlz txz tzo t7z zip z dz gz lrz lz lzo xz zst tzst bz2 bz tbz tbz2 tz deb rpm jar war ear sar rar alz ace zoo cpio 7z rz cab wim swm dwm esd'],
  ['01;35', 'avif jpg jpeg mjpg mjpeg gif bmp pbm pgm ppm tga xbm xpm tif tiff png svg svgz mng pcx mov mpg mpeg m2v mkv webm webp ogm mp4 m4v mp4v vob qt nuv wmv asf rm rmvb flc avi fli flv gl dl xcf xwd yuv cgm emf ogv ogx'],
  ['00;36', 'aac au flac m4a mid midi mka mp3 mpc ogg ra wav oga opus spx xspf'],
  ['00;90', 'bak crdownload dpkg-dist dpkg-new dpkg-old dpkg-tmp old orig part rej rpmnew rpmorig rpmsave swp tmp ucf-dist ucf-new ucf-old'],
];
export type Palette = (name: string, node: { type: NodeType; mode: number }, broken?: boolean) => string;
export function palette(ctx: Ctx): Palette {
  const set = ctx.sh.env('LS_COLORS');
  const types = new Map<string, string>(), suffixes = new Map<string, string>();
  for (const entry of (set || DIRCOLORS).split(':')) { const [key, value] = entry.split('='); if (!value) continue; if (key.startsWith('*')) suffixes.set(key.slice(1).toLowerCase(), value); else types.set(key, value); }
  if (!set) { for (const [color, list] of BY_SUFFIX) for (const ext of list.split(' ')) suffixes.set(`.${ext}`, color); suffixes.set('~', '00;90'); suffixes.set('#', '00;90'); }
  const of = (key: string) => { const c = types.get(key); return c && !/^0*$/.test(c) ? c : ''; };
  return (name, { type, mode }, broken) => {
    if (type === 'd') return (mode & 0o1002) === 0o1002 && of('tw') || (mode & 0o002) && of('ow') || (mode & 0o1000) && of('st') || of('di');
    if (type === 'l') return broken && of('or') || of('ln');
    if (type !== 'f') return of({ c: 'cd', b: 'bd', s: 'so', p: 'pi' }[type]);
    if (mode & 0o4000 && of('su')) return of('su');
    if (mode & 0o2000 && of('sg')) return of('sg');
    if (mode & 0o111 && of('ex')) return of('ex');
    const lower = name.toLowerCase();
    if (suffixes.has(lower.slice(-1)) && !/\w/.test(lower.slice(-1))) return suffixes.get(lower.slice(-1))!;
    const dot = lower.lastIndexOf('.');
    return dot < 0 ? '' : suffixes.get(lower.slice(dot)) ?? '';
  };
}
