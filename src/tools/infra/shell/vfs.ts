// The practice shell's file system: inodes in memory, with owners, modes, hard and symbolic links and times, as ext4 shows them.
// File contents are JS strings; a size is the length in UTF-8 bytes. A byte that is not UTF-8 is one character U+DC80–U+DCFF (see
// `bin`). A compressed file or an archive is a string too: a magic number, then what it holds as JSON (see `packed`), so that it
// can be copied and piped like any other data. Nothing here touches a real file system.

export type NodeType = 'f' | 'd' | 'l' | 'c' | 'b' | 's' | 'p';
export interface Inode {
  ino: number; type: NodeType; mode: number; uid: number; gid: number; nlink: number;
  mtime: number; atime: number; ctime: number;
  data: string;
  // A directory's entries, a symbolic link's target, a device's numbers.
  entries?: Map<string, number>; target?: string; rdev?: [number, number];
  // A program: the name of the command that runs it (./commands), and the size to show.
  bin?: string; size?: number;
  // A file whose text is made when it is read (/proc): the name of its maker (`Vfs.make`).
  gen?: string;
  // The file system it is on (./commands/disk-lib.ts numbers them; none: the root one), and the KiB it takes there when that is
  // not what its size says (a file with holes).
  dev?: number; alloc?: number;
}
// Who is asking, for permission checks.
export interface Cred { uid: number; gid: number; groups: readonly number[] }
export const ROOT: Cred = { uid: 0, gid: 0, groups: [0] };

const MESSAGES: Record<string, string> = {
  ENOENT: 'No such file or directory', EACCES: 'Permission denied', ENOTDIR: 'Not a directory', EISDIR: 'Is a directory',
  EEXIST: 'File exists', ENOTEMPTY: 'Directory not empty', EPERM: 'Operation not permitted', ELOOP: 'Too many levels of symbolic links',
  EINVAL: 'Invalid argument', EXDEV: 'Invalid cross-device link', EROFS: 'Read-only file system', EBUSY: 'Device or resource busy',
  ENOSPC: 'No space left on device',
};
export class FsError extends Error {
  code: string;
  constructor(code: string) {
    // Thousands are made and caught while a computer is set up: without the stack trace each costs far less.
    const { stackTraceLimit } = Error;
    Error.stackTraceLimit = 0;
    super(MESSAGES[code] ?? code);
    Error.stackTraceLimit = stackTraceLimit;
    this.code = code;
  }
}

const PACKED = '\u0000packed:';
const MAGIC: Record<string, string> = { gzip: '\u001f\udc8b', bzip2: 'BZh9', xz: '\udcfd7zXZ', tar: '' };
export interface Packed { format: 'gzip' | 'bzip2' | 'xz' | 'tar'; size: number; data: string; name?: string }
export const pack = (p: Packed) => `${MAGIC[p.format]}${PACKED}${JSON.stringify(p)}`;
export function unpack(data: string): Packed | null {
  const at = data.slice(0, 16).indexOf(PACKED);
  if (at < 0) return null;
  try { return JSON.parse(data.slice(at + PACKED.length)) as Packed; } catch { return null; }
}

// Bytes. A file's text is its UTF-8 read as characters; a byte that is no part of UTF-8 (Shift_JIS, a picture, /dev/urandom) stands
// as U+DC80–U+DCFF, which no text has, so that nothing is lost and é is never taken for the byte E9. `bin` gives a text as bytes, one
// character U+0000–U+00FF each, and `unbin` makes text of them again.
export const isRaw = (text: string) => /[\udc80-\udcff]/u.test(text);
export const byteChar = (n: number) => String.fromCharCode(n < 0x80 ? n : 0xdc00 + n);
const encoder = new TextEncoder();
export function bin(text: string): string {
  if (!/[^\u0000-\u007f]/.test(text)) return text;
  if (isRaw(text)) return text.replace(/[\udc80-\udcff]|[^\u0000-\u007f\udc80-\udcff]+/gu, part => part >= '\udc80' && part <= '\udcff' && part.length === 1 ? String.fromCharCode(part.charCodeAt(0) - 0xdc00) : bin(part));
  const bytes = encoder.encode(text);
  let out = '';
  for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return out;
}
const UTF8 = /[\u00c2-\u00df][\u0080-\u00bf]|\u00e0[\u00a0-\u00bf][\u0080-\u00bf]|[\u00e1-\u00ec\u00ee\u00ef][\u0080-\u00bf]{2}|\u00ed[\u0080-\u009f][\u0080-\u00bf]|\u00f0[\u0090-\u00bf][\u0080-\u00bf]{2}|[\u00f1-\u00f3][\u0080-\u00bf]{3}|\u00f4[\u0080-\u008f][\u0080-\u00bf]{2}|[\u0080-\u00ff]/g;
export function unbin(data: string): string {
  if (!/[\u0080-\u00ff]/.test(data)) return data;
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(Uint8Array.from(data, c => c.charCodeAt(0))); } catch { /* some of it is not UTF-8 */ }
  return data.replace(UTF8, part => {
    if (part.length === 1) return byteChar(part.charCodeAt(0));
    let n = part.charCodeAt(0) & (0x7f >> part.length);
    for (let i = 1; i < part.length; i++) n = n * 64 + (part.charCodeAt(i) & 63);
    return String.fromCodePoint(n);
  });
}
// Pieces put together may make a whole letter of bytes that were none (printf '\xe3' >> f; printf '\x81\x82' >> f).
export const rejoin = (text: string) => /[\udcc2-\udcf4][\udc80-\udcbf]/.test(text) && isRaw(text) ? unbin(bin(text)) : text;
// As a terminal shows it: � for what is not UTF-8.
export const shown = (text: string) => isRaw(text) ? new TextDecoder().decode(Uint8Array.from(bin(text), c => c.charCodeAt(0))) : text;
// The size a compressed file or an archive says it has; several in a row (cat a.gz b.gz) add up.
function packedSize(text: string): number | null {
  if (!text.slice(0, 16).includes(PACKED)) return null;
  const sizes = [...text.matchAll(/\u0000packed:\{"format":"\w+","size":(\d+)/g)].map(m => Number(m[1]));
  return sizes.length ? sizes.reduce((sum, n) => sum + n) : unpack(text)?.size ?? null;
}
export function byteLength(text: string): number {
  const packed = packedSize(text);
  if (packed !== null) return packed;
  let n = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    if (c < 0x80) n++;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c < 0xdc00) { n += 4; i++; }
    else if (c >= 0xdc80 && c <= 0xdcff) n++;
    else n += 3;
  }
  return n;
}
export const dataSize = byteLength;

export const basename = (path: string) => path.replace(/\/+$/, '').split('/').pop() || '/';
export const dirname = (path: string) => {
  const p = path.replace(/\/+$/, '');
  const at = p.lastIndexOf('/');
  return at < 0 ? '.' : p.slice(0, at).replace(/\/+$/, '') || '/';
};
export const joinPath = (dir: string, name: string) => dir === '/' ? `/${name}` : `${dir.replace(/\/+$/, '')}/${name}`;
// "a/../b" against a directory, without looking at links (as `cd` and `pwd` keep the logical path).
export function normalize(path: string, cwd = '/'): string {
  const out: string[] = [];
  for (const part of (path.startsWith('/') ? path : `${cwd}/${path}`).split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') out.pop(); else out.push(part);
  }
  return `/${out.join('/')}`;
}

export interface Found { node: Inode; path: string }

export class Vfs {
  nodes = new Map<number, Inode>();
  root: number;
  next = 2;
  // The clock, in milliseconds, for new times.
  now: () => number;
  // Mounted file systems: a mount point's inode → the root inode mounted over it (./machine.ts keeps the table).
  mounts = new Map<number, number>();
  // Mount roots that refuse writes.
  readOnly = new Set<number>();
  // Mount roots from which no program runs.
  noExec = new Set<number>();
  // The pipes of <(...) and >(...), as /dev/fd/63 and down, while a command line uses them (./shell.ts).
  fds = new Map<number, Inode>();
  // fs.protected_regular: in a sticky directory others may write to (/tmp), whoever makes a file must not find another's there.
  guard = 2;
  // Makes the text of a file with `gen`, and fills a directory with one (/proc) just before it is looked at.
  make: (gen: string) => string = () => '';
  fill?: (dir: Inode) => void;
  // The file system something new is made on may refuse it (no inode left), and sets the owner and mode itself where it keeps none
  // (FAT): ./commands/disk-lib.ts.
  admit?: (dir: Inode, type: NodeType) => void;
  settled?: (node: Inode, dev: number) => void;

  constructor(now: () => number) {
    this.now = now;
    this.root = this.create('d', 0o755, ROOT).ino;
    const root = this.nodes.get(this.root)!;
    root.nlink = 2;
  }

  clone(now: () => number): Vfs {
    const copy = Object.create(Vfs.prototype) as Vfs;
    copy.nodes = new Map();
    for (const [ino, node] of this.nodes) copy.nodes.set(ino, { ...node, ...(node.entries && { entries: new Map(node.entries) }) });
    copy.make = this.make; copy.root = this.root; copy.next = this.next; copy.now = now; copy.guard = this.guard;
    copy.mounts = new Map(this.mounts); copy.readOnly = new Set(this.readOnly); copy.noExec = new Set(this.noExec); copy.fds = new Map();
    return copy;
  }

  create(type: NodeType, mode: number, cred: Cred): Inode {
    const t = this.now();
    const node: Inode = { ino: this.next++, type, mode, uid: cred.uid, gid: cred.gid, nlink: 1, mtime: t, atime: t, ctime: t, data: '' };
    if (type === 'd') { node.entries = new Map(); node.nlink = 2; }
    this.nodes.set(node.ino, node);
    return node;
  }

  sizeOf(node: Inode): number {
    if (node.type === 'd') return node.size ?? 4096;
    if (node.type === 'l') return byteLength(node.target ?? '');
    if (node.type !== 'f') return 0;
    return node.size ?? dataSize(node.data);
  }
  // Disk blocks of 1 KiB, a file taking whole 4 KiB blocks.
  blocks(node: Inode): number {
    if (node.alloc !== undefined) return node.alloc;
    if (node.type === 'd') return Math.ceil(this.sizeOf(node) / 4096) * 4;
    return node.type === 'f' ? Math.ceil(this.sizeOf(node) / 4096) * 4 : 0;
  }

  can(node: Inode, want: number, cred: Cred): boolean {
    if (cred.uid === 0) return want !== 1 || node.type === 'd' || (node.mode & 0o111) !== 0;
    const shift = node.uid === cred.uid ? 6 : node.gid === cred.gid || cred.groups.includes(node.gid) ? 3 : 0;
    return ((node.mode >> shift) & want) === want;
  }

  // The inode a path names. Links in the middle are followed, the last one too unless `follow` is false. Every directory on the
  // way needs x. Returns the path with links resolved.
  resolve(path: string, cred: Cred, cwd: string, follow = true, depth = 0): Found {
    if (path === '') throw new FsError('ENOENT');
    if (depth > 20) throw new FsError('ELOOP');
    if (this.fds.size && path.startsWith('/dev/fd/')) { const pipe = this.fds.get(Number(path.slice(8))); if (pipe) return { node: pipe, path }; }
    const absolute = path.startsWith('/') ? path : `${cwd}/${path}`;
    const parts = absolute.split('/').filter(part => part !== '' && part !== '.');
    const wantDir = /\/\.?$/.test(absolute) && parts.length > 0;
    let node = this.over(this.nodes.get(this.root)!);
    const stack: { name: string; node: Inode }[] = [];
    for (let i = 0; i < parts.length; i++) {
      const part = parts[i];
      if (node.type !== 'd') throw new FsError('ENOTDIR');
      if (node.gen) this.fill?.(node);
      if (!this.can(node, 1, cred)) throw new FsError('EACCES');
      if (part === '..') { stack.pop(); node = stack.length ? stack[stack.length - 1].node : this.over(this.nodes.get(this.root)!); continue; }
      const ino = node.entries!.get(part);
      if (ino === undefined) throw new FsError('ENOENT');
      const child = this.over(this.nodes.get(ino)!);
      const last = i === parts.length - 1;
      if (child.type === 'l' && (!last || follow || wantDir)) {
        const here = `/${stack.map(entry => entry.name).join('/')}`;
        const rest = parts.slice(i + 1).join('/');
        return this.resolve(rest ? `${child.target}/${rest}` : child.target!, cred, here, follow, depth + 1);
      }
      stack.push({ name: part, node: child });
      node = child;
    }
    if (wantDir && node.type !== 'd') throw new FsError('ENOTDIR');
    if (node.gen && node.type === 'd') this.fill?.(node);
    return { node, path: `/${stack.map(entry => entry.name).join('/')}` };
  }
  over(node: Inode): Inode {
    const mounted = this.mounts.get(node.ino);
    return mounted === undefined ? node : this.over(this.nodes.get(mounted)!);
  }

  // The directory a new or removed name lives in, and the name.
  parent(path: string, cred: Cred, cwd: string): { dir: Inode; name: string; path: string } {
    const clean = path.replace(/\/+$/, '');
    if (clean === '') throw new FsError('EEXIST');
    const at = clean.lastIndexOf('/');
    const found = this.resolve(at < 0 ? cwd : clean.slice(0, at) || '/', cred, cwd);
    if (found.node.type !== 'd') throw new FsError('ENOTDIR');
    const name = clean.slice(at + 1);
    return { dir: found.node, name, path: joinPath(found.path, name) };
  }
  has(path: string, cred: Cred = ROOT, cwd = '/', follow = true): Inode | null {
    try { return this.resolve(path, cred, cwd, follow).node; } catch { return null; }
  }
  private writable(dir: Inode, path: string, cred: Cred) {
    if (!this.can(dir, 3, cred)) throw new FsError('EACCES');
    this.checkRo(path);
  }
  // The root of the mounted file system a path lies on.
  rootOf(path: string): number {
    const parts = path.split('/').filter(Boolean);
    let node = this.over(this.nodes.get(this.root)!), top = node.ino;
    for (const part of parts) {
      const ino = node.entries?.get(part);
      if (ino === undefined) break;
      const raw = this.nodes.get(ino)!;
      node = this.over(raw);
      if (node !== raw) top = node.ino;
    }
    return top;
  }
  // It decides whether the path can be written.
  checkRo(path: string) { if (this.readOnly.size && this.readOnly.has(this.rootOf(path))) throw new FsError('EROFS'); }
  // In a sticky directory only the owner of the file or of the directory removes or renames it.
  private sticky(dir: Inode, node: Inode, cred: Cred) {
    if ((dir.mode & 0o1000) && cred.uid !== 0 && cred.uid !== node.uid && cred.uid !== dir.uid) throw new FsError('EPERM');
  }
  touchDir(dir: Inode) { dir.mtime = dir.ctime = this.now(); }

  link(dir: Inode, name: string, node: Inode) { dir.entries!.set(name, node.ino); this.settle(node, dir.dev); this.touchDir(dir); }
  // What is put into a directory goes to its file system, with all it holds.
  private settle(node: Inode, dev: number | undefined) {
    if (node.dev === dev) return;
    if (dev === undefined) delete node.dev; else { node.dev = dev; this.settled?.(node, dev); }
    for (const ino of node.entries?.values() ?? []) this.settle(this.nodes.get(ino)!, dev);
  }

  mkdir(path: string, mode: number, cred: Cred, cwd = '/'): Inode {
    const { dir, name, path: full } = this.parent(path, cred, cwd);
    if (dir.entries!.has(name) || name === '.' || name === '..') throw new FsError('EEXIST');
    this.writable(dir, full, cred);
    if (dir.dev !== undefined) this.admit?.(dir, 'd');
    const node = this.create('d', mode, cred);
    if (dir.mode & 0o2000) { node.gid = dir.gid; node.mode |= 0o2000; }
    dir.nlink++;
    this.link(dir, name, node);
    return node;
  }
  mkdirp(path: string, mode = 0o755, cred: Cred = ROOT): Inode {
    let at = '';
    for (const part of path.split('/').filter(Boolean)) { at += `/${part}`; if (!this.has(at)) this.mkdir(at, mode, cred); }
    return this.has(path)!;
  }

  read(path: string, cred: Cred, cwd = '/'): string {
    const { node } = this.resolve(path, cred, cwd);
    if (!this.can(node, 4, cred)) throw new FsError('EACCES');
    if (node.type === 'd') throw new FsError('EISDIR');
    return this.text(node);
  }
  // A big file is only its size, and reads as zeros.
  text(node: Inode): string { return node.gen ? this.make(node.gen) : node.bin ? `\u007fELF\u0002\u0001\u0001${'\u0000'.repeat(9)}` : node.data === '' && node.type === 'f' && node.size && node.size <= 1 << 26 ? '\0'.repeat(node.size) : rejoin(node.data); }
  // Opens a file for writing: creates it (with `mode`), empties it, or adds to its end. `careless`: as what does not ask for a new
  // file does (cp), which `guard` lets through.
  write(path: string, data: string, cred: Cred, cwd = '/', { append = false, mode = 0o644, careless = false } = {}): Inode {
    let node: Inode;
    let where: string;
    try {
      const found = this.resolve(path, cred, cwd);
      node = found.node; where = found.path;
      if (node.type === 'd') throw new FsError('EISDIR');
      if (!this.can(node, 2, cred) || node.gen) throw new FsError('EACCES');
      if (node.type === 'f') {
        this.checkRo(where);
        if (!careless) this.checkGuard(where, node, cred);
      }
    } catch (error) {
      if (!(error instanceof FsError) || error.code !== 'ENOENT') throw error;
      if (path.endsWith('/')) throw new FsError('EISDIR');
      // A dangling link is written through to its target.
      const dangling = this.has(path, cred, cwd, false);
      if (dangling?.type === 'l') return this.write(normalize(dangling.target!, dirname(normalize(path, cwd))), data, cred, '/', { append, mode });
      const { dir, name, path: full } = this.parent(path, cred, cwd);
      this.writable(dir, full, cred);
      if (dir.dev !== undefined) this.admit?.(dir, 'f');
      node = this.create('f', mode, cred);
      if (dir.mode & 0o2000) node.gid = dir.gid;
      this.link(dir, name, node);
    }
    if (node.type === 'c' || node.type === 'b') return node;
    // A file of which only the size is kept (dd, a package's file) grows by what is added.
    const grown = append && !node.bin && node.size !== undefined && node.size > dataSize(node.data) ? node.size + dataSize(data) : undefined;
    if (append) { this.append(node, data); return node; }
    node.data = data;
    delete node.bin; if (grown === undefined) delete node.size; else node.size = grown;
    delete node.gen; delete node.alloc;
    node.mtime = node.ctime = this.now();
    return node;
  }

  append(node: Inode, data: string) {
    node.mtime = node.ctime = this.now();
    if (!data) return;
    // A big file is mostly its size, and grows by that.
    if (node.size && !node.bin && !node.gen && node.size > (node.data ? byteLength(node.data) : 1 << 26)) { node.size += byteLength(data); return; }
    node.data = this.text(node) + data;
    delete node.bin; delete node.size; delete node.gen; delete node.alloc;
  }
  checkGuard(path: string, node: Inode, cred: Cred) {
    if (!this.guard || node.uid === cred.uid) return;
    const dir = this.resolve(dirname(path), ROOT, '/').node;
    if ((dir.mode & 0o1000) && dir.uid !== node.uid && ((dir.mode & 0o002) || (this.guard > 1 && (dir.mode & 0o020)))) throw new FsError('EACCES');
  }

  symlink(target: string, path: string, cred: Cred, cwd = '/'): Inode {
    const { dir, name, path: full } = this.parent(path, cred, cwd);
    if (dir.entries!.has(name)) throw new FsError('EEXIST');
    this.writable(dir, full, cred);
    if (dir.dev !== undefined) this.admit?.(dir, 'l');
    const node = this.create('l', 0o777, cred);
    node.target = target;
    this.link(dir, name, node);
    return node;
  }
  hardlink(node: Inode, path: string, cred: Cred, cwd = '/') {
    if (node.type === 'd') throw new FsError('EPERM');
    const { dir, name, path: full } = this.parent(path, cred, cwd);
    if (dir.entries!.has(name)) throw new FsError('EEXIST');
    this.writable(dir, full, cred);
    node.nlink++; node.ctime = this.now();
    this.link(dir, name, node);
  }

  unlink(path: string, cred: Cred, cwd = '/') {
    const { dir, name, path: full } = this.parent(path, cred, cwd);
    const ino = dir.entries!.get(name);
    if (ino === undefined) throw new FsError('ENOENT');
    const node = this.nodes.get(ino)!;
    if (node.type === 'd') throw new FsError('EISDIR');
    this.writable(dir, full, cred);
    this.sticky(dir, node, cred);
    dir.entries!.delete(name);
    this.touchDir(dir);
    node.nlink--; node.ctime = this.now();
    if (node.nlink <= 0) this.nodes.delete(ino);
  }
  rmdir(path: string, cred: Cred, cwd = '/') {
    const { dir, name, path: full } = this.parent(path, cred, cwd);
    if (name === '.') throw new FsError('EINVAL');
    const ino = dir.entries!.get(name);
    if (ino === undefined) throw new FsError('ENOENT');
    const node = this.nodes.get(ino)!;
    this.writable(dir, full, cred);
    this.sticky(dir, node, cred);
    if (node.type !== 'd') throw new FsError('ENOTDIR');
    if (this.mounts.has(ino)) throw new FsError('EBUSY');
    if (node.entries!.size) throw new FsError('ENOTEMPTY');
    dir.entries!.delete(name);
    dir.nlink--;
    this.touchDir(dir);
    this.nodes.delete(ino);
  }
  rename(from: string, to: string, cred: Cred, cwd = '/') {
    const a = this.parent(from, cred, cwd);
    const ino = a.dir.entries!.get(a.name);
    if (ino === undefined) throw new FsError('ENOENT');
    const node = this.nodes.get(ino)!;
    const b = this.parent(to, cred, cwd);
    if (node.type === 'd' && `${b.path}/`.startsWith(`${a.path}/`) && b.path !== a.path) throw new FsError('EINVAL');
    this.writable(a.dir, a.path, cred);
    this.writable(b.dir, b.path, cred);
    this.sticky(a.dir, node, cred);
    const existing = b.dir.entries!.get(b.name);
    if (existing === ino) return;
    if (existing !== undefined) {
      const old = this.nodes.get(existing)!;
      this.sticky(b.dir, old, cred);
      if (old.type === 'd') {
        if (node.type !== 'd') throw new FsError('EISDIR');
        this.rmdir(to, cred, cwd);
      } else {
        if (node.type === 'd') throw new FsError('ENOTDIR');
        this.unlink(to, cred, cwd);
      }
    }
    a.dir.entries!.delete(a.name);
    this.touchDir(a.dir);
    this.link(b.dir, b.name, node);
    if (node.type === 'd' && a.dir !== b.dir) { a.dir.nlink--; b.dir.nlink++; }
    node.ctime = this.now();
  }

  // A directory's names in the C locale's order.
  list(node: Inode): string[] {
    return [...node.entries!.keys()].sort((x, y) => x < y ? -1 : x > y ? 1 : 0);
  }
}
