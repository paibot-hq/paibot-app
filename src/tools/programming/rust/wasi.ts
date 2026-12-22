// The little of WASI (preview 1) that the Rust interpreter (./miri.ts) asks for: arguments, a clock, random bytes, what it prints, and a
// tree of files kept in memory. Nothing of the learner's computer or of the network can be reached through it.

export type Tree = Map<string, Uint8Array | Tree>;
export interface Host { args: string[]; root: Tree; write: (stream: 1 | 2, bytes: Uint8Array) => void }
export class Exit { code: number; constructor(code: number) { this.code = code; } }

const OK = 0, BADF = 8, EXIST = 20, INVAL = 28, ISDIR = 31, NOENT = 44, NOTDIR = 54, NOSYS = 52;
const DIR = 3, FILE = 4, TTY = 2;
type File = { bytes: Uint8Array };
type Open = { node: File | Tree; at: number; path: string; parent?: Tree; name?: string; written?: boolean };

const isTree = (node: unknown): node is Tree => node instanceof Map;

export function wasi({ args, root, write }: Host) {
  let memory: WebAssembly.Memory;
  const view = () => new DataView(memory.buffer);
  const bytes = (at: number, length: number) => new Uint8Array(memory.buffer, at, length);
  const text = (at: number, length: number) => new TextDecoder().decode(bytes(at, length).slice());
  const given = args.map(arg => new TextEncoder().encode(`${arg}\0`));
  const open = new Map<number, Open>([[3, { node: root, at: 0, path: '/' }]]);
  let next = 4;
  const u32 = (at: number, value: number) => view().setUint32(at, value, true);
  const u64 = (at: number, value: number | bigint) => view().setBigUint64(at, BigInt(value), true);

  // The node at a path under an open folder, with the folder it is (or would be) in.
  function find(from: Tree, path: string): { parent: Tree; name: string; node?: Uint8Array | Tree } {
    let parent = from, name = '', node: Uint8Array | Tree | undefined = from;
    for (const part of path.split('/')) {
      if (!part || part === '.') continue;
      if (!isTree(node)) return { parent, name: part };
      parent = node; name = part; node = parent.get(part);
    }
    return { parent, name, node };
  }
  // A number for a file that stays the same as long as the file does.
  const numbers = new WeakMap<object, number>();
  let last = 0;
  const number = (node: object) => { let n = numbers.get(node); if (!n) numbers.set(node, n = ++last); return n; };
  function stat(at: number, node: Uint8Array | Tree) {
    bytes(at, 64).fill(0);
    u64(at, 1); u64(at + 8, number(node));
    view().setUint8(at + 16, isTree(node) ? DIR : FILE);
    u64(at + 24, 1); u64(at + 32, isTree(node) ? 0 : node.length);
    return OK;
  }
  const save = (file: Open) => { if (file.written && file.parent && file.name && !isTree(file.node)) file.parent.set(file.name, file.node.bytes); file.written = false; };
  const read = (fd: number, list: number, count: number, from?: number) => {
    const file = open.get(fd);
    if (!file || isTree(file.node)) return -1;
    let total = 0, at = from ?? file.at;
    for (let i = 0; i < count; i++) {
      const to = view().getUint32(list + i * 8, true), length = view().getUint32(list + i * 8 + 4, true);
      const part = file.node.bytes.subarray(at, at + length);
      bytes(to, part.length).set(part);
      at += part.length; total += part.length;
      if (part.length < length) break;
    }
    if (from === undefined) file.at = at;
    return total;
  };

  const calls: Record<string, (...given: never[]) => number> = {
    args_sizes_get(count: number, size: number) { u32(count, given.length); u32(size, given.reduce((sum, arg) => sum + arg.length, 0)); return OK; },
    args_get(list: number, at: number) { for (const [i, arg] of given.entries()) { u32(list + i * 4, at); bytes(at, arg.length).set(arg); at += arg.length; } return OK; },
    environ_sizes_get(count: number, size: number) { u32(count, 0); u32(size, 0); return OK; },
    environ_get: () => OK,
    clock_time_get(_id: number, _precision: bigint, at: number) { u64(at, BigInt(Math.round(performance.now() * 1000)) * 1000n); return OK; },
    random_get(at: number, length: number) { for (let from = 0; from < length; from += 65536) crypto.getRandomValues(bytes(at + from, Math.min(65536, length - from))); return OK; },
    sched_yield: () => OK,
    poll_oneoff: () => NOSYS,
    proc_exit(code: number) { throw new Exit(code); },
    fd_prestat_get(fd: number, at: number) { if (fd !== 3) return BADF; bytes(at, 8).fill(0); u32(at + 4, 1); return OK; },
    fd_prestat_dir_name(fd: number, at: number) { if (fd !== 3) return BADF; bytes(at, 1)[0] = 47; return OK; },
    fd_fdstat_get(fd: number, at: number) {
      const file = open.get(fd);
      if (!file && fd > 2) return BADF;
      bytes(at, 24).fill(0);
      view().setUint8(at, !file ? TTY : isTree(file.node) ? DIR : FILE);
      u64(at + 8, 0xffffffffffffffffn); u64(at + 16, 0xffffffffffffffffn);
      return OK;
    },
    fd_filestat_get(fd: number, at: number) { const file = open.get(fd); return file ? stat(at, isTree(file.node) ? file.node : file.node.bytes) : BADF; },
    fd_filestat_set_size(fd: number, size: bigint) {
      const file = open.get(fd);
      if (!file || isTree(file.node)) return BADF;
      const sized = new Uint8Array(Number(size));
      sized.set(file.node.bytes.subarray(0, Number(size)));
      file.node.bytes = sized; file.written = true;
      return OK;
    },
    fd_read(fd: number, list: number, count: number, done: number) { if (fd === 0) { u32(done, 0); return OK; } const total = read(fd, list, count); if (total < 0) return BADF; u32(done, total); return OK; },
    fd_pread(fd: number, list: number, count: number, from: bigint, done: number) { const total = read(fd, list, count, Number(from)); if (total < 0) return BADF; u32(done, total); return OK; },
    fd_write(fd: number, list: number, count: number, done: number) {
      let total = 0;
      const file = open.get(fd);
      if (fd !== 1 && fd !== 2 && (!file || isTree(file.node))) return BADF;
      for (let i = 0; i < count; i++) {
        const part = bytes(view().getUint32(list + i * 8, true), view().getUint32(list + i * 8 + 4, true)).slice();
        total += part.length;
        if (fd === 1 || fd === 2) write(fd, part);
        else {
          const target = file!.node as File;
          if (file!.at + part.length > target.bytes.length) { const grown = new Uint8Array(file!.at + part.length); grown.set(target.bytes); target.bytes = grown; } else if (!file!.written) target.bytes = target.bytes.slice();
          target.bytes.set(part, file!.at);
          file!.at += part.length; file!.written = true;
        }
      }
      u32(done, total);
      return OK;
    },
    fd_seek(fd: number, offset: bigint, whence: number, at: number) {
      const file = open.get(fd);
      if (!file || isTree(file.node)) return BADF;
      file.at = Number(offset) + (whence === 0 ? 0 : whence === 1 ? file.at : file.node.bytes.length);
      u64(at, file.at);
      return OK;
    },
    fd_sync: () => OK, fd_datasync: () => OK,
    fd_close(fd: number) { const file = open.get(fd); if (!file) return fd < 3 ? OK : BADF; save(file); open.delete(fd); return OK; },
    fd_readdir(fd: number, at: number, length: number, cookie: bigint, used: number) {
      const file = open.get(fd);
      if (!file || !isTree(file.node)) return NOTDIR;
      const end = at + length;
      let to = at;
      for (const [i, [name, node]] of [...file.node].entries()) {
        if (i < Number(cookie)) continue;
        const word = new TextEncoder().encode(name), entry = new Uint8Array(24 + word.length), about = new DataView(entry.buffer);
        about.setBigUint64(0, BigInt(i + 1), true); about.setBigUint64(8, BigInt(number(node)), true); about.setUint32(16, word.length, true); about.setUint8(20, isTree(node) ? DIR : FILE);
        entry.set(word, 24);
        const part = entry.subarray(0, end - to);
        bytes(to, part.length).set(part);
        to += part.length;
        if (to >= end) break;
      }
      u32(used, to - at);
      return OK;
    },
    path_filestat_get(fd: number, _flags: number, path: number, length: number, at: number) {
      const from = open.get(fd);
      if (!from || !isTree(from.node)) return BADF;
      const { node } = find(from.node, text(path, length));
      return node ? stat(at, node) : NOENT;
    },
    path_open(fd: number, _dirflags: number, path: number, length: number, flags: number, _rights: bigint, _inherit: bigint, _fdflags: number, at: number) {
      const from = open.get(fd);
      if (!from || !isTree(from.node)) return BADF;
      const name = text(path, length), found = find(from.node, name);
      if (found.node && flags & 1 && flags & 4) return EXIST;
      if (!found.node && !(flags & 1)) return NOENT;
      if (found.node && flags & 2 && !isTree(found.node)) return NOTDIR;
      if (!found.node || (flags & 8 && !isTree(found.node))) found.parent.set(found.name, found.node = new Uint8Array());
      open.set(next, { node: isTree(found.node) ? found.node : { bytes: found.node }, at: 0, path: name, parent: found.parent, name: found.name });
      u32(at, next++);
      return OK;
    },
    path_create_directory(fd: number, path: number, length: number) {
      const from = open.get(fd);
      if (!from || !isTree(from.node)) return BADF;
      const { parent, name, node } = find(from.node, text(path, length));
      if (node) return EXIST;
      parent.set(name, new Map());
      return OK;
    },
    path_remove_directory: (fd: number, path: number, length: number) => remove(fd, path, length, true),
    path_unlink_file: (fd: number, path: number, length: number) => remove(fd, path, length, false),
    path_rename(fd: number, path: number, length: number, to: number, toPath: number, toLength: number) {
      const a = open.get(fd), b = open.get(to);
      if (!a || !b || !isTree(a.node) || !isTree(b.node)) return BADF;
      const old = find(a.node, text(path, length)), fresh = find(b.node, text(toPath, toLength));
      if (!old.node) return NOENT;
      old.parent.delete(old.name); fresh.parent.set(fresh.name, old.node);
      return OK;
    },
    path_readlink: () => INVAL, path_symlink: () => NOSYS, path_link: () => NOSYS,
  };
  function remove(fd: number, path: number, length: number, folder: boolean) {
    const from = open.get(fd);
    if (!from || !isTree(from.node)) return BADF;
    const { parent, name, node } = find(from.node, text(path, length));
    if (!node) return NOENT;
    if (isTree(node) !== folder) return folder ? NOTDIR : ISDIR;
    parent.delete(name);
    return OK;
  }
  return { imports: { wasi_snapshot_preview1: calls as unknown as WebAssembly.ModuleImports }, attach: (made: WebAssembly.Memory) => { memory = made; } };
}
