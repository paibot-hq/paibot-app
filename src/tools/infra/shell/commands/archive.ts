// tar, gzip, bzip2 and xz. An archive or a compressed file is one string that says what it holds (`pack` in ../vfs.ts), so nothing is
// really compressed; its size is worked out from the bytes the real program would have read, so that text shrinks a lot, very
// small files grow, and compressed data does not shrink again.
import { classBody } from '../expand.ts';
import { programs, type Ctx } from '../shell.ts';
import { lzmaSize } from './archive-lzma.ts';
import { toBytes } from './text-lib.ts';
import { basename, dataSize, dirname, FsError, joinPath, normalize, pack, type Inode, type Packed } from '../vfs.ts';

export type Format = 'gzip' | 'bzip2' | 'xz';
// What a compressed file keeps besides its contents: a program's file has no contents here, only a name and a size.
interface Squeezed extends Packed { raw: number; bin?: string; mtime?: number }
interface Entry { path: string; type: Inode['type']; mode: number; uid: number; gid: number; user: string; group: string; mtime: number; data?: string; target?: string; link?: string; rdev?: [number, number]; bin?: string; size?: number }

// Splits what may be several compressed files one after another (cat a.gz b.gz). Null when it is no such thing.
const HEAD = /(?:\u001f\udc8b|BZh9|\udcfd7zXZ|)\u0000packed:/g;
const MAGIC: Record<string, Packed['format']> = { '\u001f\udc8b': 'gzip', BZh9: 'bzip2', '\udcfd7zXZ': 'xz', '': 'tar' };
type Read = { format: Packed['format']; parts: Squeezed[]; broken: boolean };
function readPacked(data: string): Read | null {
  const heads = [...data.matchAll(HEAD)];
  if (!heads.length || heads[0].index !== 0) return null;
  const parts: Squeezed[] = [];
  let broken = false;
  heads.forEach((head, i) => {
    try { parts.push(JSON.parse(data.slice(head.index + head[0].length, heads[i + 1]?.index)) as Squeezed); } catch { broken = true; }
  });
  return { format: MAGIC[heads[0][0].replace('\u0000packed:', '')], parts, broken };
}

// Sizes
const LIMIT = 1 << 19;
const encoder = new TextEncoder();
// Bytes that do not compress, always the same for the same size.
function noise(size: number, mask = 255): Uint8Array {
  const out = new Uint8Array(size);
  let x = 2463534242 ^ size;
  for (let i = 0; i < size; i++) { x ^= x << 13; x ^= x >>> 17; x ^= x << 5; out[i] = (x >>> 8) & mask; }
  return out;
}
// The bytes a file would really hold, up to a limit.
function bytesOf(data: string, bin?: string, size = 0): Uint8Array {
  if (bin) return noise(Math.min(size, LIMIT), 15);
  const packed = readPacked(data);
  if (!packed) return toBytes(data.slice(0, LIMIT));
  if (packed.format !== 'tar') return noise(Math.min(LIMIT, dataSize(data)));
  const chunks: Uint8Array[] = [];
  let total = 0;
  const add = (chunk: Uint8Array) => { chunks.push(chunk); total += chunk.length; };
  for (const e of packed.parts.flatMap(entriesOf)) {
    if (total > LIMIT) break;
    const octal = (n: number, width: number) => `${n.toString(8).padStart(width, '0')}\0`;
    const head = new Uint8Array(512);
    const put = (at: number, text: string) => { const b = encoder.encode(text).subarray(0, 100); head.set(b.subarray(0, 512 - at), at); };
    put(0, e.path); put(100, octal(e.mode, 7)); put(108, octal(e.uid, 7)); put(116, octal(e.gid, 7)); put(124, octal(entrySize(e), 11)); put(136, octal(Math.floor(e.mtime / 1000), 11));
    put(148, octal((e.path.length * 97 + e.mtime / 1000 + entrySize(e)) % 9000 | 0, 6)); put(156, '0'); put(157, e.target ?? e.link ?? ''); put(257, 'ustar  '); put(265, e.user); put(297, e.group);
    add(head);
    const body = bytesOf(e.data ?? '', e.bin, e.size);
    add(body); add(new Uint8Array((512 - body.length % 512) % 512));
  }
  add(new Uint8Array(Math.max(0, Math.min(LIMIT, dataSize(data)) - total)));
  const out = new Uint8Array(total);
  let at = 0;
  for (const chunk of chunks) { out.set(chunk, at); at += chunk.length; }
  return out;
}
// Extra bits of deflate's length and distance codes.
const lengthCode = (n: number): [number, number] => { if (n === 258) return [28, 0]; const v = n - 3; if (v < 8) return [v, 0]; const e = 29 - Math.clz32(v); return [4 * (e + 1) + ((v >> e) & 3), e]; };
const distanceCode = (d: number): [number, number] => { const v = d - 1; if (v < 4) return [v, 0]; const e = 30 - Math.clz32(v); return [2 * (e + 1) + ((v >> e) & 1), e]; };
const entropy = (counts: Uint32Array) => { let total = 0, bits = 0; for (const n of counts) total += n; for (const n of counts) if (n) bits -= n * Math.log2(n / total); return Math.max(bits, total); };
// The bytes deflate would make of these: matches within 32 KiB, then the cheapest of a stored, a fixed and a Huffman-coded block.
function deflated(bytes: Uint8Array, level = 6): number {
  const n = bytes.length;
  const chain = level < 4 ? 4 : level < 9 ? 96 : 400;
  const last = new Int32Array(1 << 15).fill(-1), before = new Int32Array(n);
  const hash = (i: number) => ((bytes[i] << 10) ^ (bytes[i + 1] << 5) ^ bytes[i + 2]) & 0x7fff;
  const enter = (i: number) => { if (i + 2 < n) { const h = hash(i); before[i] = last[h]; last[h] = i; } };
  const longest = (i: number): [number, number] => {
    let best = 0, far = 0;
    if (i + 2 >= n) return [0, 0];
    const end = Math.min(258, n - i);
    for (let j = last[hash(i)], tries = chain; j >= 0 && i - j <= 32506 && tries-- > 0; j = before[j]) {
      if (best && bytes[j + best] !== bytes[i + best]) continue;
      let k = 0;
      while (k < end && bytes[j + k] === bytes[i + k]) k++;
      if (k > best) { best = k; far = i - j; if (k === end) break; }
    }
    return best < 3 || (best === 3 && far > 4096) ? [0, 0] : [best, far];
  };
  let bits = 0;
  let codes = new Uint32Array(286), distances = new Uint32Array(30), extra = 0, symbols = 0, began = 0;
  const close = (at: number) => {
    codes[256] = 1;
    let fixed = extra + 3, used = 0;
    codes.forEach((count, code) => { if (count) { used++; fixed += count * (code < 144 ? 8 : code < 256 ? 9 : code < 280 ? 7 : 8); } });
    distances.forEach(count => { if (count) { used++; fixed += count * 5; } });
    const coded = extra + 3 + 14 + 40 + used * 4 + (entropy(codes) + entropy(distances)) * 1.012;
    bits += Math.min(fixed, coded, (at - began) * 8 + 40);
    codes = new Uint32Array(286); distances = new Uint32Array(30); extra = 0; symbols = 0; began = at;
  };
  let found = longest(0);
  for (let i = 0; i < n;) {
    const [length, distance] = found;
    enter(i);
    const next = longest(i + 1);
    if (!length || (level > 3 && next[0] > length)) { codes[bytes[i]]++; i++; found = next; } else {
      const [lc, le] = lengthCode(length), [dc, de] = distanceCode(distance);
      codes[257 + lc]++; distances[dc]++; extra += le + de;
      for (let k = 1; k < length; k++) enter(i + k);
      i += length; found = longest(i);
    }
    if (++symbols === 16383) close(i);
  }
  close(n);
  return Math.ceil(bits / 8);
}
// Compresses, in name: the packed string, with a size like the real one's.
export function squeeze(format: Format, data: string, { name = '', level = 6, bin, raw = dataSize(data), mtime }: { name?: string; level?: number; bin?: string; raw?: number; mtime?: number } = {}): string {
  const bytes = bytesOf(data, bin, raw);
  let body = format === 'xz' ? 0 : deflated(bytes, format === 'gzip' ? level : 9);
  if (raw > bytes.length) body = Math.ceil(body * raw / bytes.length);
  // A longer reach and better coding help bzip2 the more there is to read, unless it is noise.
  const large = Math.max(0, Math.log2(Math.max(raw, 1) / 20000)), dense = body > raw * 0.97;
  const size = format === 'gzip' ? 18 + (name ? encoder.encode(name).length + 1 : 0) + body
    : format === 'bzip2' ? (raw ? 37 + Math.ceil(dense ? raw * 1.004 : body * Math.max(0.55, 0.95 - 0.08 * large)) : 14)
      : lzmaSize(bytes, raw);
  const packed: Squeezed = { format, size, data, raw, ...(name && { name }), ...(bin && { bin }), ...(mtime !== undefined && { mtime }) };
  return pack(packed);
}
// What a compressed string holds, or why it cannot be read. Several in a row give their contents in a row.
type Opened = { data: string; parts: Squeezed[] } | 'format' | 'end';
export function expand(format: Format, data: string): Opened {
  const read = readPacked(data);
  if (read?.format !== format) return data === '' ? 'end' : 'format';
  return read.broken ? 'end' : { data: read.parts.map(part => part.data).join(''), parts: read.parts };
}

// Files
const errno = (error: unknown) => { if (error instanceof FsError) return error.message; throw error; };
interface Source { node: Inode; data: string }
function source(ctx: Ctx, path: string): Source {
  const { node } = ctx.m.fs.resolve(path, ctx.sh.cred, ctx.sh.cwd);
  if (!ctx.m.fs.can(node, 4, ctx.sh.cred)) throw new FsError('EACCES');
  return { node, data: ctx.m.fs.text(node) };
}
const squeezeFile = (ctx: Ctx, format: Format, { node, data }: Source, name: string, level: number) =>
  squeeze(format, node.bin ? '' : data, { name, level, bin: node.bin, raw: ctx.m.fs.sizeOf(node), mtime: node.mtime });
// Writes the new file with the old one's mode, owner and time.
function replace(ctx: Ctx, from: Inode, to: string, data: string, part?: Squeezed) {
  const { fs } = ctx.m, { cred, cwd } = ctx.sh;
  if (fs.has(to, cred, cwd, false)) fs.unlink(to, cred, cwd);
  const node = fs.write(to, data, cred, cwd, { mode: from.mode & 0o777 });
  if (part?.bin) { node.bin = part.bin; node.size = part.raw; }
  node.mtime = from.mtime; node.atime = from.atime;
  if (cred.uid === 0) { node.uid = from.uid; node.gid = from.gid; }
}
const unsupported = (ctx: Ctx, option: string) => { ctx.err(`${ctx.name}: ${option}: このオプションは練習用の環境では使えません\n`); return 2; };

// The options of gzip, bzip2 and xz: letters in one word, a few with a value, and long names.
interface Squeeze { mode: 'z' | 'd' | 't' | 'l'; stdout: boolean; keep: boolean; force: boolean; quiet: boolean; verbose: boolean; recursive: boolean; level: number; suffix: string; files: string[] }
function readOptions(args: string[], start: Partial<Squeeze>, long: Record<string, string>, value: string): Squeeze & { bad?: string; other?: string } {
  const o: Squeeze & { bad?: string; other?: string } = { mode: 'z', stdout: false, keep: false, force: false, quiet: false, verbose: false, recursive: false, level: 6, suffix: '', files: [], ...start };
  const set = (c: string, given = '') => {
    if (c === 'z' && Object.values(long).includes('z')) o.mode = 'z'; else if (c === 'd') o.mode = 'd'; else if (c === 't') o.mode = 't'; else if (c === 'l') o.mode = 'l';
    else if (c === 'c') o.stdout = true; else if (c === 'k') o.keep = true; else if (c === 'f') o.force = true;
    else if (c === 'q') { o.quiet = true; o.verbose = false; } else if (c === 'v') o.verbose = true; else if (c === 'r') o.recursive = true;
    else if (/\d/.test(c)) o.level = Number(c); else if (c === 'S') o.suffix = given; else return false;
    return true;
  };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') { o.files.push(...args.slice(i + 1)); break; }
    if (arg === '-' || !arg.startsWith('-')) { o.files.push(arg); continue; }
    if (arg.startsWith('--')) {
      const [name, given] = arg.slice(2).split(/=(.*)/s);
      const names = Object.keys(long).filter(key => key.startsWith(name));
      const c = long[name] ?? (new Set(names.map(key => long[key])).size === 1 ? long[names[0]] : undefined);
      if (c === undefined) { o.bad ??= arg; continue; }
      if (!set(c, value.includes(c) ? given ?? args[++i] : '')) o.other ??= c === '?' ? arg : c;
      continue;
    }
    for (let k = 1; k < arg.length; k++) {
      const c = arg[k];
      if (value.includes(c)) { set(c, arg.slice(k + 1) || args[++i]); if (c !== 'S') o.other ??= `-${c}`; break; }
      if (!set(c)) { if (Object.values(long).includes(c)) o.other ??= c; else o.bad ??= `-${c}`; }
    }
  }
  return o;
}
const COMMON = { stdout: 'c', 'to-stdout': 'c', decompress: 'd', uncompress: 'd', force: 'f', help: 'h', keep: 'k', quiet: 'q', test: 't', verbose: 'v' };

// gzip
const GZIP_LONG = { ...COMMON, ascii: '?', list: 'l', license: 'L', 'no-name': 'n', name: 'N', silent: 'q', recursive: 'r', suffix: 'S', version: 'V', fast: '1', best: '9', rsyncable: '?', synchronous: '?' };
const GZIP_HELP = `Usage: gzip [OPTION]... [FILE]...
Compress or uncompress FILEs (by default, compress FILES in-place).

  -c, --stdout      write on standard output, keep original files unchanged
  -d, --decompress  decompress
  -f, --force       force overwrite of output file and compress links
  -h, --help        give this help
  -k, --keep        keep (don't delete) input files
  -l, --list        list compressed file contents
  -q, --quiet       suppress all warnings
  -r, --recursive   operate recursively on directories
  -S, --suffix=SUF  use suffix SUF on compressed files
  -t, --test        test compressed file integrity
  -v, --verbose     verbose mode
  -V, --version     display version number
  -1, --fast        compress faster
  -9, --best        compress better

With no FILE, or when FILE is -, read standard input.

Report bugs to <bug-gzip@gnu.org>.
`;
const CRC = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const crc32 = (bytes: Uint8Array) => { let c = 0xffffffff; for (const b of bytes) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (~c >>> 0).toString(16).padStart(8, '0'); };
const percent = (part: number, whole: number) => `${(whole ? 100 * part / whole : 0).toFixed(1).padStart(5)}%`;
// What the header and the trailer take.
const frame = (part: Squeezed) => 18 + (part.name ? encoder.encode(part.name).length + 1 : 0);

async function gzip(ctx: Ctx, args: string[], start: Partial<Squeeze>): Promise<number> {
  const { fs } = ctx.m, { cred, cwd } = ctx.sh;
  const o = readOptions(args, start, GZIP_LONG, 'Sb');
  const suffix = o.suffix || '.gz';
  if (o.bad) { ctx.err(`gzip: ${o.bad.startsWith('--') ? `unrecognized option '${o.bad}'` : `invalid option -- '${o.bad.slice(1)}'`}\nTry \`gzip --help' for more information.\n`); return 1; }
  if (o.other === 'h') { ctx.out(GZIP_HELP); return 0; }
  if (o.other === 'V') { ctx.out('gzip 1.12\nCopyright (C) 2018 Free Software Foundation, Inc.\nThis is free software.  You may redistribute copies of it under the terms of\nthe GNU General Public License <https://www.gnu.org/licenses/gpl.html>.\nThere is NO WARRANTY, to the extent permitted by law.\n'); return 0; }
  if (o.other && !'nN'.includes(o.other)) return unsupported(ctx, o.other.startsWith('-') ? o.other : `-${o.other}`);
  let status = 0;
  const warn = (text: string) => { if (!o.quiet) ctx.err(text); if (!status) status = 2; };
  const fail = (text: string) => { ctx.err(text); status = 1; };
  const open = (data: string, shown: string): { data: string; parts: Squeezed[] } | null => {
    const opened = expand('gzip', data);
    if (typeof opened === 'object') return opened;
    if (opened === 'format' && o.force && o.stdout) return { data, parts: [] };
    fail(opened === 'end' ? `\ngzip: ${shown}: unexpected end of file\n` : `\ngzip: ${shown}: not in gzip format\n`);
    return null;
  };
  const totals = { files: 0, size: 0, raw: 0, saved: 0 };
  const list = (size: number, raw: number, saved: number, name: string, more = '') => ctx.out(`${more}${String(size).padStart(19)} ${String(raw).padStart(19)} ${percent(saved, raw)} ${name}\n`);
  const listed = (data: string, shown: string, node?: Inode) => {
    const opened = open(data, shown);
    if (!opened) return;
    if (!totals.files++ && !o.quiet) ctx.out(`${o.verbose ? 'method  crc     date  time  ' : ''}         compressed        uncompressed  ratio uncompressed_name\n`);
    const part = opened.parts.at(-1)!, size = opened.parts.reduce((n, p) => n + p.size, 0), saved = part.raw - (size - frame(part));
    const when = new Date((node?.mtime ?? ctx.m.now()) + 9 * 3600_000).toUTCString();
    list(size, part.raw, saved, node ? shown.replace(/\.gz$|\.z$/, '').replace(/\.t[ag]z$/, '.tar') : 'stdout', o.verbose ? `defla ${crc32(bytesOf(part.data, part.bin, part.raw))} ${when.slice(8, 11)} ${String(Number(when.slice(5, 7))).padStart(2)} ${when.slice(17, 22)} ` : '');
    totals.size += size; totals.raw += part.raw; totals.saved += saved;
  };
  const stdin = async () => {
    if (!o.force && (o.mode === 'z' ? ctx.outTty : ctx.in.tty) && o.mode !== 'l') { fail(`gzip: compressed data not ${o.mode === 'z' ? 'written to' : 'read from'} a terminal. Use -f to force ${o.mode === 'z' ? '' : 'de'}compression.\nFor help, type: gzip -h\n`); return; }
    const data = await ctx.in.all();
    if (o.mode === 'l') { listed(data, 'stdin'); return; }
    if (o.mode === 'z') {
      const out = squeeze('gzip', data, { level: o.level });
      if (o.verbose) ctx.err(`${percent(dataSize(data) - (dataSize(out) - 18), dataSize(data))}\n`);
      ctx.out(out); return;
    }
    const opened = open(data, 'stdin');
    if (opened && o.mode === 'd') ctx.out(opened.data);
    if (opened && o.mode === 't' && o.verbose) ctx.err(' OK\n');
  };
  const file = async (path: string, inside = false): Promise<void> => {
    if (path === '-') return stdin();
    // A name without its suffix is looked for with it.
    if (o.mode !== 'z' && !fs.has(path, cred, cwd, false)) {
      const named = /(\.gz|\.z|\.tgz|\.taz|-gz|-z|_z|\.Z)$/.test(path) || path.endsWith(suffix) ? path : [suffix, '.gz', '.z', '-z', '.Z'].map(s => path + s).find(name => fs.has(name, cred, cwd)) ?? path + suffix;
      try { fs.resolve(named, cred, cwd); path = named; } catch (error) { fail(`gzip: ${named}: ${errno(error)}\n`); return; }
    }
    let src: Source;
    try {
      const link = fs.resolve(path, cred, cwd, false).node;
      if (link.type === 'l' && !o.stdout && !o.force && o.mode !== 'l' && o.mode !== 't') throw new FsError('ELOOP');
      const { node } = fs.resolve(path, cred, cwd);
      if (node.type === 'd') {
        if (!o.recursive) { warn(`gzip: ${path} is a directory -- ignored\n`); return; }
        for (const name of fs.list(node)) await file(joinPath(path, name), true);
        return;
      }
      if (node.type !== 'f') { warn(`gzip: ${path} is not a directory or a regular file - ignored\n`); return; }
      src = source(ctx, path);
    } catch (error) { fail(`gzip: ${path}: ${errno(error)}\n`); return; }
    const { node, data } = src;
    if (o.mode === 'l') { listed(data, path, node); return; }
    if (o.mode === 't') { if (o.verbose) ctx.err(`${path}:\t`); if (open(data, path) && o.verbose) ctx.err(' OK\n'); return; }
    let to = '';
    if (!o.stdout) {
      for (const [bit, what] of [[0o4000, 'set-user-ID'], [0o2000, 'set-group-ID'], [0o1000, 'sticky bit']] as const) if ((node.mode & bit) && !o.force) { warn(`gzip: ${path} ${bit === 0o1000 ? 'has the sticky bit set' : `is ${what} on execution`} - ignored\n`); return; }
      if (node.nlink > 1 && !o.force) { const n = node.nlink - 1; warn(`gzip: ${path} has ${n} other link${n > 1 ? 's' : ''} -- file ignored\n`); return; }
      if (o.mode === 'z') {
        const had = /(\.gz|\.z|\.tgz|\.taz|-gz|-z|_z)$/.exec(path)?.[0] ?? (path.endsWith(suffix) ? suffix : '');
        if (had) { if (!inside || o.verbose) ctx.err(`gzip: ${path} already has ${had} suffix -- unchanged\n`); return; }
        to = path + suffix;
      } else {
        const known = path.endsWith(suffix) ? suffix : /(\.gz|\.z|\.tgz|\.taz|-gz|-z|_z|\.Z)$/.exec(path)?.[0];
        if (!known || basename(path) === known) { if (!inside || o.verbose) warn(`gzip: ${path}: unknown suffix -- ignored\n`); return; }
        to = path.slice(0, -known.length) + (/^\.t[ag]z$/.test(known) ? '.tar' : '');
      }
    }
    const opened = o.mode === 'd' ? open(data, path) : null;
    if (o.mode === 'd' && !opened) return;
    if (to && fs.has(to, cred, cwd, false) && !o.force) {
      const question = `gzip: ${to} already exists;`;
      if (!ctx.in.tty) { ctx.err(`${question}\tnot overwritten\n`); if (!status) status = 2; return; }
      const answer = await ctx.sh.host.ask(`${question} do you wish to overwrite (y or n)? `);
      if (!/^\s*y/i.test(answer ?? '')) { ctx.err('\tnot overwritten\n'); if (!status) status = 2; return; }
    }
    const out = opened ? opened.data : squeezeFile(ctx, 'gzip', src, basename(path), o.level);
    const part = opened?.parts.at(-1);
    if (to) {
      try { fs.parent(to, cred, cwd); replace(ctx, node, to, out, part); if (!o.keep) fs.unlink(path, cred, cwd); } catch (error) { fail(`gzip: ${to}: ${errno(error)}\n`); return; }
    } else {
      if (o.mode === 'z' && ctx.outTty && !o.force) { fail('gzip: compressed data not written to a terminal. Use -f to force compression.\nFor help, type: gzip -h\n'); return; }
      ctx.out(out);
    }
    if (o.verbose) {
      const it = part ?? readPacked(out)!.parts[0];
      ctx.err(`${path}:\t${percent(it.raw - (it.size - frame(it)), it.raw)} -- ${to && o.keep ? 'created' : 'replaced with'} ${to || 'stdout'}\n`);
    }
  };
  if (!o.files.length) await stdin();
  for (const path of o.files) await file(path);
  if (o.mode === 'l' && o.files.length > 1) list(totals.size, totals.raw, totals.saved, '(totals)', o.verbose ? ' '.repeat(28) : '');
  return status;
}

// bzip2
const BZIP2_LONG = { ...COMMON, compress: 'z', small: 's', version: 'V', license: 'L', fast: '1', best: '9' };
const BZIP2_VERSION = 'bzip2, a block-sorting file compressor.  Version 1.0.8, 13-Jul-2019.\n';
const bzip2Help = (name: string) => `${BZIP2_VERSION}
   usage: ${name} [flags and input files in any order]

   -h --help           print this message
   -d --decompress     force decompression
   -z --compress       force compression
   -k --keep           keep (don't delete) input files
   -f --force          overwrite existing output files
   -t --test           test compressed file integrity
   -c --stdout         output to standard out
   -q --quiet          suppress noncritical error messages
   -v --verbose        be verbose (a 2nd -v gives more)
   -L --license        display software version & license
   -V --version        display software version & license
   -s --small          use less memory (at most 2500k)
   -1 .. -9            set block size to 100k .. 900k
   --fast              alias for -1
   --best              alias for -9

   If invoked as \`bzip2', default action is to compress.
              as \`bunzip2',  default action is to decompress.
              as \`bzcat', default action is to decompress to stdout.

   If no file names are given, bzip2 compresses or decompresses
   from standard input to standard output.  You can combine
   short flags, so \`-v -4' means the same as -v4 or -4v, &c.

`;
async function bzip2(ctx: Ctx, args: string[], start: Partial<Squeeze>): Promise<number> {
  const { fs } = ctx.m, { cred, cwd } = ctx.sh, me = ctx.name;
  const o = readOptions(args, { level: 9, ...start }, BZIP2_LONG, '');
  if (o.bad) { ctx.err(`${me}: Bad flag \`${args.find(arg => arg.startsWith(o.bad!) || (arg.startsWith('-') && arg.includes(o.bad![1]))) ?? o.bad}'\n${bzip2Help(me)}`); return 1; }
  if (o.other === 'h') { ctx.err(bzip2Help(me)); return 0; }
  if (o.other === 'V' || o.other === 'L') { ctx.err(BZIP2_VERSION); return 0; }
  let status = 0;
  const fail = (text: string, code = 1) => { ctx.err(`${me}: ${text}\n`); status = Math.max(status, code); };
  const stats = (raw: number, size: number) => raw ? `${(raw / size).toFixed(3).padStart(6)}:1, ${(size * 8 / raw).toFixed(3).padStart(6)} bits/byte, ${(100 * (1 - size / raw)).toFixed(2).padStart(5)}% saved, ${raw} in, ${size} out.\n` : ' no data compressed.\n';
  // Two spaces, the name, and spaces up to the longest name's end.
  const longest = Math.max(7, ...o.files.map(name => name.length));
  const label = (name: string) => `  ${name}: ${' '.repeat(Math.max(0, longest - name.length))}`;
  const stdin = async () => {
    if (o.mode === 'z' ? ctx.outTty : ctx.in.tty) { fail(`I won't ${o.mode === 'z' ? 'write compressed data to' : 'read compressed data from'} a terminal.`); ctx.err(`${me}: For help, type: \`${me} --help'.\n`); return; }
    const data = await ctx.in.all();
    if (o.verbose) ctx.err(label('(stdin)'));
    if (o.mode === 'z') { const out = squeeze('bzip2', data); if (o.verbose) ctx.err(stats(dataSize(data), dataSize(out))); ctx.out(out); return; }
    const opened = expand('bzip2', data);
    if (typeof opened !== 'object') { fail(opened === 'end' ? 'Compressed file ends unexpectedly;\n\tperhaps it is corrupted?  *Possible* reason follows.' : '(stdin) is not a bzip2 file.', 2); return; }
    if (o.mode === 'd') ctx.out(opened.data);
    if (o.verbose) ctx.err(o.mode === 't' ? 'ok\n' : 'done\n');
  };
  if (!o.files.length) await stdin();
  for (const path of o.files) {
    if (path === '-') { await stdin(); continue; }
    let src: Source, to = '';
    const inPlace = !o.stdout && o.mode !== 't';
    try {
      const link = fs.resolve(path, cred, cwd, false).node;
      const at = fs.resolve(path, cred, cwd).node;
      if (o.mode === 'z' && /\.(bz2|bz|tbz2|tbz)$/.test(path) && !o.stdout) { fail(`Input file ${path} already has ${/\.\w+$/.exec(path)![0]} suffix.`); continue; }
      if (at.type === 'd') { fail(`Input file ${path} is a directory.`); continue; }
      if (inPlace && !o.force && (link.type === 'l' || at.type !== 'f')) { fail(`Input file ${path} is not a normal file.`); continue; }
      if (inPlace) {
        const known = /\.(bz2|bz|tbz2|tbz)$/.exec(path)?.[0];
        if (o.mode === 'z') to = `${path}.bz2`;
        else if (known) to = path.slice(0, -known.length) + (known.startsWith('.t') ? '.tar' : '');
        else { to = `${path}.out`; if (!o.quiet) ctx.err(`${me}: Can't guess original name for ${path} -- using ${to}\n`); }
        if (fs.has(to, cred, cwd) && !o.force) { fail(`Output file ${to} already exists.`); continue; }
        if (at.nlink > 1 && !o.force) { fail(`Input file ${path} has ${at.nlink - 1} other link${at.nlink > 2 ? 's' : ''}.`); continue; }
      }
      src = source(ctx, path);
    } catch (error) { fail(`Can't open input file ${path}: ${errno(error)}.`); continue; }
    if (o.mode === 'z' && o.stdout && ctx.outTty) { fail("I won't write compressed data to a terminal."); ctx.err(`${me}: For help, type: \`${me} --help'.\n`); continue; }
    if (o.verbose) ctx.err(label(path));
    const opened = o.mode === 'z' ? null : expand('bzip2', src.data);
    if (opened === 'format' || opened === 'end') {
      if (opened === 'format' && o.force && o.stdout) { ctx.out(src.data); continue; }
      if (o.verbose) ctx.err(opened === 'end' ? 'file ends unexpectedly\n' : o.mode === 't' ? 'bad magic number (file not created by bzip2)\n' : 'not a bzip2 file.\n');
      if (o.mode === 't' && opened === 'format') { if (!o.verbose) ctx.err(`${me}: ${path}: bad magic number (file not created by bzip2)\n`); status = 2; if (path === o.files.at(-1)) ctx.err('\nYou can use the `bzip2recover\' program to attempt to recover\ndata from undamaged sections of corrupted files.\n\n'); } else if (o.verbose) status = 2;
      else fail(opened === 'end' ? `Compressed file ends unexpectedly;\n\tperhaps it is corrupted?  *Possible* reason follows.\n${me}: Success\n\tInput file = ${path}, output file = ${to || '(stdout)'}` : `${path} is not a bzip2 file.`, 2);
      continue;
    }
    const out = opened ? opened.data : squeezeFile(ctx, 'bzip2', src, '', 9);
    if (to) {
      try { replace(ctx, src.node, to, out, opened?.parts.at(-1)); if (!o.keep) fs.unlink(path, cred, cwd); } catch (error) { fail(`Can't create output file ${to}: ${errno(error)}.`); continue; }
    } else if (o.mode !== 't') ctx.out(out);
    if (o.verbose) ctx.err(o.mode === 'z' ? stats(fs.sizeOf(src.node), dataSize(out)) : o.mode === 't' ? 'ok\n' : 'done\n');
  }
  return status;
}

// xz
const XZ_LONG = { ...COMMON, compress: 'z', list: 'l', suffix: 'S', extreme: 'e', threads: 'T', 'no-warn': 'Q', 'long-help': 'H', version: 'V', format: 'F', check: 'C', memlimit: 'M' };
const XZ_HELP = (name: string) => `Usage: ${name} [OPTION]... [FILE]...
Compress or decompress FILEs in the .xz format.

  -z, --compress      force compression
  -d, --decompress    force decompression
  -t, --test          test compressed file integrity
  -l, --list          list information about .xz files
  -k, --keep          keep (don't delete) input files
  -f, --force         force overwrite of output file and (de)compress links
  -c, --stdout        write to standard output and don't delete input files
  -0 ... -9           compression preset; default is 6; take compressor *and*
                      decompressor memory usage into account before using 7-9!
  -e, --extreme       try to improve compression ratio by using more CPU time;
                      does not affect decompressor memory requirements
  -T, --threads=NUM   use at most NUM threads; the default is 1; set to 0
                      to use as many threads as there are processor cores
  -q, --quiet         suppress warnings; specify twice to suppress errors too
  -v, --verbose       be verbose; specify twice for even more verbose
  -h, --help          display this short help and exit
  -H, --long-help     display the long help (lists also the advanced options)
  -V, --version       display the version number and exit

With no FILE, or when FILE is -, read standard input.

Report bugs to <xz@tukaani.org> (in English or Finnish).
XZ Utils home page: <https://xz.tukaani.org/>
`;
const units = (n: number) => { if (n < 10000) return `${n} B`; let i = -1; do { n /= 1024; i++; } while (n > 9999.9); return `${n.toFixed(1).replace(/\B(?=(\d{3})+(?!\d))/g, ',')} ${['KiB', 'MiB', 'GiB'][i]}`; };
const ratio = (size: number, raw: number) => raw && size / raw < 9.9995 ? (size / raw).toFixed(3) : raw ? '> 9.999' : '---';

async function xz(ctx: Ctx, args: string[], start: Partial<Squeeze>): Promise<number> {
  const { fs } = ctx.m, { cred, cwd } = ctx.sh, me = ctx.name;
  // -T and -e only change the speed.
  const threads = args.filter((arg, i) => !/^-T\d+$|^--threads=\d+$/.test(arg) && !(/^\d+$/.test(arg) && args[i - 1] === '-T') && arg !== '-T');
  const o = readOptions(threads, start, XZ_LONG, 'SFCM');
  if (o.bad) { ctx.err(`${me}: ${o.bad.startsWith('--') ? `unrecognized option '${o.bad}'` : `invalid option -- '${o.bad.slice(1)}'`}\n${me}: Try \`${me} --help' for more information.\n`); return 1; }
  if (o.other === 'h' || o.other === 'H') { ctx.out(XZ_HELP(me)); return 0; }
  if (o.other === 'V') { ctx.out('xz (XZ Utils) 5.4.5\nliblzma 5.4.5\n'); return 0; }
  if (o.other && o.other !== 'e' && o.other !== 'Q') return unsupported(ctx, o.other.startsWith('-') ? o.other : `-${o.other}`);
  let status = 0;
  const fail = (text: string) => { ctx.err(`${me}: ${text}\n`); status = 1; };
  const warn = (text: string) => { if (!o.quiet) ctx.err(`${me}: ${text}\n`); if (!status) status = 2; };
  const suffix = o.suffix || '.xz';
  const terminal = () => { fail(`Compressed data cannot be ${o.mode === 'z' ? 'written to' : 'read from'} a terminal`); if (o.mode === 'z') ctx.err(`${me}: Try \`${me} --help' for more information.\n`); };
  const rows: { size: number; raw: number }[] = [];
  const row = (n: number, size: number, raw: number, check: string, name: string) => ctx.out(`${String(n).padStart(5)} ${String(n).padStart(7)} ${units(size).padStart(11)} ${units(raw).padStart(12)}  ${ratio(size, raw)}  ${check.padEnd(7)} ${name}\n`);
  let count = 0;
  const work = (data: string, shown: string, compress: () => string): { out: string; part?: Squeezed } | null => {
    if (o.mode === 'z') return { out: compress() };
    const opened = expand('xz', data);
    if (typeof opened !== 'object') { if (opened === 'format' && o.force && o.stdout) return { out: data }; fail(`${shown}: ${opened === 'end' ? 'Unexpected end of input' : 'File format not recognized'}`); return null; }
    return { out: opened.data, part: opened.parts.at(-1) };
  };
  const progress = (raw: number, size: number, shown: string) => {
    if (!o.verbose) return;
    ctx.err(`${shown} (${++count}/${o.files.length || 1})\n\r  100 %${`${units(size)} / ${units(raw)}`.padStart(28)} ${raw && size / raw < 10 ? '=' : '>'} ${ratio(size, raw).replace('> ', '')}`.padEnd(shown.length + 80) + '\n');
  };
  const stdin = async () => {
    if (o.mode === 'z' ? ctx.outTty : ctx.in.tty) { terminal(); return; }
    const data = await ctx.in.all();
    const done = work(data, '(stdin)', () => squeeze('xz', data));
    if (done && o.mode !== 't') ctx.out(done.out);
  };
  if (!o.files.length) { if (o.mode === 'l') { fail('--list does not support reading from standard input'); return 1; } await stdin(); }
  for (const path of o.files) {
    if (path === '-') { await stdin(); continue; }
    let src: Source;
    const inPlace = !o.stdout && o.mode !== 't' && o.mode !== 'l';
    try {
      if (fs.resolve(path, cred, cwd, false).node.type === 'l' && inPlace && !o.force) { warn(`${path}: Is a symbolic link, skipping`); continue; }
      const { node } = fs.resolve(path, cred, cwd);
      if (node.type === 'd') { warn(`${path}: Is a directory, skipping`); continue; }
      if (inPlace && !o.force && !o.keep) {
        if (node.mode & 0o6000) { warn(`${path}: File has setuid or setgid bit set, skipping`); continue; }
        if (node.nlink > 1) { warn(`${path}: Input file has more than one hard link, skipping`); continue; }
      }
      src = source(ctx, path);
    } catch (error) { fail(`${path}: ${errno(error)}`); continue; }
    if (o.mode === 'l') {
      const opened = expand('xz', src.data);
      if (typeof opened !== 'object') { fail(`${path}: ${opened === 'end' && src.data === '' ? 'File is empty' : 'File format not recognized'}`); continue; }
      if (!rows.length) ctx.out('Strms  Blocks   Compressed Uncompressed  Ratio  Check   Filename\n');
      const size = opened.parts.reduce((n, p) => n + p.size, 0), raw = opened.parts.reduce((n, p) => n + p.raw, 0);
      rows.push({ size, raw }); row(opened.parts.length, size, raw, 'CRC64', path);
      continue;
    }
    if (o.mode === 'z' && o.stdout && ctx.outTty) { terminal(); continue; }
    let to = '';
    const known = /\.(xz|txz|lzma|tlz)$/.exec(path)?.[0] ?? (path.endsWith(suffix) ? suffix : '');
    if (o.mode === 'z' && inPlace) { if (known) { warn(`${path}: File already has \`${known}' suffix, skipping`); continue; } to = path + suffix; }
    const done = work(src.data, path, () => squeezeFile(ctx, 'xz', src, '', 9));
    if (!done) continue;
    if (o.mode === 'd' && inPlace) { if (!known) { warn(`${path}: Filename has an unknown suffix, skipping`); continue; } to = path.slice(0, -known.length) + (/^\.t/.test(known) ? '.tar' : ''); }
    if (to) {
      if (fs.has(to, cred, cwd, false) && !o.force) { fail(`${to}: File exists`); continue; }
      try { replace(ctx, src.node, to, done.out, done.part); if (!o.keep) fs.unlink(path, cred, cwd); } catch (error) { fail(`${to}: ${errno(error)}`); continue; }
    } else if (o.mode !== 't') ctx.out(done.out);
    const squeezed = o.mode === 'z' ? dataSize(done.out) : fs.sizeOf(src.node);
    progress(o.mode === 'z' ? fs.sizeOf(src.node) : done.part?.raw ?? dataSize(done.out), squeezed, path);
  }
  if (rows.length > 1) {
    const size = rows.reduce((n, r) => n + r.size, 0), raw = rows.reduce((n, r) => n + r.raw, 0);
    ctx.out(`${'-'.repeat(79)}\n`); row(rows.length, size, raw, 'CRC64', `${rows.length} files`);
  }
  return status;
}

// tar
const entriesOf = (part: Packed): Entry[] => JSON.parse(part.data) as Entry[];
const entrySize = (e: Entry) => e.type !== 'f' || e.link ? 0 : e.size ?? dataSize(e.data ?? '');
const BLOCK = 512, RECORD = 10240;
// A name of over 100 bytes takes two blocks more.
const tarSize = (entries: Entry[]) => Math.ceil((entries.reduce((n, e) => n + BLOCK * (encoder.encode(e.path).length > 100 ? 3 : 1) + Math.ceil(entrySize(e) / BLOCK) * BLOCK, 0) + 2 * BLOCK) / RECORD) * RECORD;
const packTar = (entries: Entry[]) => pack({ format: 'tar', size: tarSize(entries), data: JSON.stringify(entries) });

const MODES: Record<string, string> = { c: 'c', x: 'x', t: 't', r: 'r', u: 'u', A: 'A', d: 'd' };
const TAR_LONG: Record<string, string> = {
  create: 'c', extract: 'x', get: 'x', list: 't', append: 'r', update: 'u', catenate: 'A', concatenate: 'A', diff: 'd', compare: 'd', delete: 'delete', file: 'f', verbose: 'v', gzip: 'z', gunzip: 'z', ungzip: 'z', bzip2: 'j', xz: 'J', 'auto-compress': 'a',
  directory: 'C', 'absolute-names': 'P', 'preserve-permissions': 'p', 'same-permissions': 'p', 'keep-old-files': 'k', dereference: 'h', 'to-stdout': 'O', 'files-from': 'T', 'exclude-from': 'X', exclude: 'exclude', 'strip-components': 'strip',
  wildcards: 'wildcards', 'no-wildcards': 'no-wildcards', 'numeric-owner': 'numeric', owner: 'owner', group: 'group', 'same-owner': 'same', 'no-same-owner': 'o', 'no-same-permissions': 'nop', touch: 'm', 'remove-files': 'remove', sort: 'sort', totals: 'totals', 'one-top-level': 'top',
  overwrite: 'overwrite', 'skip-old-files': 'skip', 'keep-newer-files': 'newer', 'no-recursion': 'flat', version: 'version', help: 'help', usage: 'usage',
};
const TAR_VALUES = new Set(['f', 'C', 'T', 'X', 'exclude', 'strip', 'owner', 'group', 'sort']);
// Options of the real one that are not here.
const TAR_OTHERS = 'BFGHIKLMNRSUVWZbgilnsw';
const TAR_OTHER_LONG = ['listed-incremental', 'incremental', 'interactive', 'confirmation', 'verify', 'multi-volume', 'newer', 'after-date', 'newer-mtime', 'transform', 'xform', 'use-compress-program', 'zstd', 'lzma', 'lzip', 'lzop', 'compress', 'one-file-system', 'exclude-vcs', 'exclude-caches', 'exclude-tag', 'sparse', 'mode', 'mtime', 'acls', 'xattrs', 'selinux', 'format', 'label', 'checkpoint', 'backup', 'suffix', 'ignore-failed-read', 'test-label', 'null', 'record-size', 'blocking-factor', 'full-time', 'show-transformed-names', 'ignore-case', 'anchored', 'no-anchored', 'unlink-first', 'recursive-unlink', 'overwrite-dir', 'no-overwrite-dir', 'keep-directory-symlink', 'preserve-order', 'to-command', 'warning', 'occurrence', 'starting-file', 'hard-dereference', 'atime-preserve', 'seek', 'add-file'];
const SEE = "Try 'tar --help' or 'tar --usage' for more information.\n";
const TAR_HELP = `Usage: tar [OPTION...] [FILE]...
GNU 'tar' saves many files together into a single tape or disk archive, and can
restore individual files from the archive.

Examples:
  tar -cf archive.tar foo bar  # Create archive.tar from files foo and bar.
  tar -tvf archive.tar         # List all files in archive.tar verbosely.
  tar -xf archive.tar          # Extract all files from archive.tar.
`;
class TarStop extends Error { status: number; constructor(message: string, status = 2) { super(message); this.status = status; } }
const fatal = (message: string) => new TarStop(`tar: ${message}\ntar: Error is not recoverable: exiting now\n`);
const misuse = (message: string, status = 2) => new TarStop(`tar: ${message}\n${SEE}`, status);

// Names on the command line, each with the directory it is read in.
// `after`: how many of the patterns to leave out stood before it, which are those that count for it when an archive is made.
interface Named { name: string; dir: string; after?: number }
interface TarOptions { modes: string[]; file?: string; format?: Format; names: Named[]; dir: string; verbose: number; exclude: (string | { file: string })[]; strip: number; on: Set<string>; owner?: string; group?: string;
  // Those that stand after the last name, as they are told of.
  late: string[] }

function tarOptions(args: string[], cwd: string): TarOptions {
  const o: TarOptions = { modes: [], names: [], dir: cwd, verbose: 0, exclude: [], strip: 0, on: new Set(), late: [] };
  const name = (text: string) => { o.names.push({ name: text, dir: o.dir, after: o.exclude.length }); o.late = []; };
  const apply = (key: string, value = '') => {
    if (MODES[key] || key === 'delete') { if (o.modes.length && !o.modes.includes(key)) throw misuse("You may not specify more than one '-Acdtrux', '--delete' or  '--test-label' option"); o.modes.push(key); } else if (key === 'f') o.file = value; else if (key === 'v') o.verbose++; else if (key === 'z') o.format = 'gzip'; else if (key === 'j') o.format = 'bzip2'; else if (key === 'J') o.format = 'xz';
    else if (key === 'C') { o.dir = normalize(value, o.dir); o.names.push({ name: '', dir: `${value}\0${o.dir}` }); o.late.push(`-C ‘${value}’`); } else if (key === 'exclude') { o.exclude.push(value); o.late.push(`--exclude ‘${value}’`); } else if (key === 'X') { o.exclude.push({ file: value }); o.late.push(`--exclude-from ‘${value}’`); } else if (key === 'strip') o.strip = Number(value) || 0; else if (key === 'owner') o.owner = value.split(':')[0]; else if (key === 'group') o.group = value;
    else if (key === 'T') name(`\0${value}`); else if (key === 'sort') { if (!['name', 'none', 'inode'].includes(value)) throw misuse(`invalid argument ‘${value}’ for ‘--sort’\nValid arguments are:\n  - ‘none’\n  - ‘name’\n  - ‘inode’`); } else o.on.add(key === 'top' && value ? `top=${value}` : key);
  };
  const letter = (c: string) => {
    if (MODES[c] || 'fvzjJaCPpkhOTXom'.includes(c)) return;
    if (c === '?') throw new TarStop(TAR_HELP, 0);
    if (TAR_OTHERS.includes(c)) throw new TarStop(`tar: -${c}: このオプションは練習用の環境では使えません\n`);
    throw misuse(`invalid option -- '${c}'`, 64);
  };
  let rest = [...args];
  // The old way: letters without a dash in the first word, their values in the words after it.
  if (rest[0] && !rest[0].startsWith('-')) {
    const word = rest.shift()!;
    for (const c of word) {
      letter(c);
      if (!TAR_VALUES.has(c)) { apply(c); continue; }
      if (!rest.length) throw misuse(`Old option '${c}' requires an argument.`);
      apply(c, rest.shift());
    }
  }
  while (rest.length) {
    const arg = rest.shift()!;
    if (arg === '--') { rest.forEach(name); rest = []; } else if (arg.startsWith('--')) {
      const [name, given] = arg.slice(2).split(/=(.*)/s);
      const names = [...Object.keys(TAR_LONG), ...TAR_OTHER_LONG].filter(key => key.startsWith(name));
      const key = TAR_LONG[name] ?? (new Set(names.map(n => TAR_LONG[n] ?? n)).size === 1 ? TAR_LONG[names[0]] : undefined);
      if (!key) {
        if (TAR_OTHER_LONG.includes(name) || names.length === 1) throw new TarStop(`tar: --${name}: このオプションは練習用の環境では使えません\n`);
        if (names.length) throw misuse(`option '${arg}' is ambiguous; possibilities: ${names.map(n => `'--${n}'`).join(' ')}`, 64);
        throw misuse(`unrecognized option '${arg}'`, 64);
      }
      if (key === 'help' || key === 'usage') throw new TarStop(TAR_HELP, 0);
      if (key === 'version') throw new TarStop('tar (GNU tar) 1.35\nCopyright (C) 2023 Free Software Foundation, Inc.\nLicense GPLv3+: GNU GPL version 3 or later <https://gnu.org/licenses/gpl.html>.\nThis is free software: you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\n\nWritten by John Gilmore and Jay Fenlason.\n', 0);
      if (!TAR_VALUES.has(key)) { if (given !== undefined && key !== 'top') throw misuse(`option '--${name}' doesn't allow an argument`, 64); apply(key, given); continue; }
      const value = given ?? rest.shift();
      if (value === undefined) throw misuse(`option '--${name}' requires an argument`, 64);
      apply(key, value);
    } else if (arg.startsWith('-') && arg.length > 1) {
      for (let k = 1; k < arg.length; k++) {
        const c = arg[k];
        letter(c);
        if (!TAR_VALUES.has(c)) { apply(c); continue; }
        const value = arg.slice(k + 1) || rest.shift();
        if (value === undefined) throw misuse(`option requires an argument -- '${c}'`, 64);
        apply(c, value);
        break;
      }
    } else name(arg);
  }
  return o;
}
// tar's patterns: * also stands for a slash.
function pattern(source: string): RegExp {
  let body = '';
  for (let i = 0; i < source.length; i++) {
    const c = source[i];
    if (c === '*') body += '.*'; else if (c === '?') body += '.'; else if (c === '\\' && source[i + 1]) body += source[++i].replace(/[^\w\s]/, '\\$&');
    else if (c === '[' && source.indexOf(']', i + 2) > 0) { const end = source.indexOf(']', i + 2), not = /[!^]/.test(source[i + 1]); body += `[${not ? '^' : ''}${classBody(source.slice(i + (not ? 2 : 1), end))}]`; i = end; } else body += c.replace(/[$^+.()[\]{}|\\/]/g, '\\$&');
  }
  return new RegExp(`^(?:${body})(?:/.*)?$`, 'su');
}
const TYPE: Record<string, string> = { f: '-', d: 'd', l: 'l', c: 'c', b: 'b', p: 'p', s: 's' };
export function modeText(mode: number): string {
  const three = (n: number, special: boolean, letter: string) => `${n & 4 ? 'r' : '-'}${n & 2 ? 'w' : '-'}${special ? n & 1 ? letter : letter.toUpperCase() : n & 1 ? 'x' : '-'}`;
  return three(mode >> 6, Boolean(mode & 0o4000), 's') + three(mode >> 3, Boolean(mode & 0o2000), 's') + three(mode, Boolean(mode & 0o1000), 't');
}

async function tar(ctx: Ctx, args: string[]): Promise<number> {
  try { return await runTar(ctx, tarOptions(args, ctx.sh.cwd)); } catch (error) {
    if (!(error instanceof TarStop)) throw error;
    if (error.status) ctx.err(error.message); else ctx.out(error.message);
    return error.status;
  }
}
async function runTar(ctx: Ctx, o: TarOptions): Promise<number> {
  const { fs } = ctx.m, { cred, cwd } = ctx.sh, root = cred.uid === 0;
  const mode = o.modes[0];
  if (!mode) throw misuse("You must specify one of the '-Acdtrux', '--delete' or '--test-label' options");
  const file = o.file ?? '-', standard = file === '-';
  let failed = false;
  const complain = (text: string) => { ctx.err(`tar: ${text}\n`); failed = true; };
  const finish = () => { if (failed) ctx.err('tar: Exiting with failure status due to previous errors\n'); return failed ? 2 : 0; };
  const say = (text: string) => { if ((mode !== 'x' && mode !== 't' && standard) || o.on.has('O')) ctx.err(text); else ctx.out(text); };

  // Names: -C and -T take effect in the order they were given.
  const names: Named[] = [];
  for (const { name, dir, after } of o.names) {
    if (name === '') {
      const [shown, full] = dir.split('\0');
      try { if (fs.resolve(full, cred, '/').node.type !== 'd') throw new FsError('ENOTDIR'); } catch (error) { throw fatal(`${shown}: Cannot open: ${errno(error)}`); }
    } else if (name.startsWith('\0')) {
      const path = name.slice(1);
      let text: string;
      try { text = path === '-' ? await ctx.in.all() : fs.read(path, cred, cwd); } catch (error) { throw fatal(`${path}: Cannot open: ${errno(error)}`); }
      names.push(...text.split('\n').filter(Boolean).map(line => ({ name: line, dir, after })));
    } else names.push({ name, dir, after });
  }
  const excluded = o.exclude.map(one => {
    if (typeof one === 'string') return [pattern(one)];
    try { return fs.read(one.file, cred, cwd).split('\n').filter(Boolean).map(pattern); } catch (error) { throw new TarStop(`tar: ${one.file}: ${errno(error)}\ntar: Error is not recoverable: exiting now\n`); }
  });
  // A pattern fits the whole name, or any part of it that starts after a slash.
  const skip = (path: string, after = excluded.length) => { const clean = path.replace(/\/$/, ''); return excluded.slice(0, after).flat().some(re => re.test(clean) || clean.split('/').some((_, i, parts) => re.test(parts.slice(i).join('/')))); };

  let width = 19;
  const show = (e: Entry, name = e.path) => {
    if (o.verbose + (mode === 't' ? 1 : 0) < 2) return `${name}\n`;
    const who = o.on.has('numeric') ? `${e.uid}/${e.gid}` : `${e.user || e.uid}/${e.group || e.gid}`;
    const size = e.rdev ? e.rdev.join(',') : String(entrySize(e));
    width = Math.max(width, who.length + 1 + size.length);
    const t = new Date(e.mtime + 9 * 3600_000).toISOString();
    return `${e.link ? 'h' : TYPE[e.type]}${modeText(e.mode)} ${who} ${size.padStart(width - who.length - 1)} ${t.slice(0, 10)} ${t.slice(11, 16)} ${name}${e.link ? ` link to ${e.link}` : e.target !== undefined ? ` -> ${e.target}` : ''}\n`;
  };
  const child = (text: string, code: number) => new TarStop(`${text}tar: Child returned status ${code}\ntar: Error is not recoverable: exiting now\n`);
  const blocked = (error: unknown) => o.format ? child(`tar (child): ${file}: Cannot open: ${errno(error)}\ntar (child): Error is not recoverable: exiting now\n`, 2) : fatal(`${file}: Cannot open: ${errno(error)}`);

  // Reading an archive: compression is found out by itself, except through a pipe.
  const load = async (update = false): Promise<Entry[] | null> => {
    let data: string;
    if (standard) {
      if (ctx.in.tty) throw fatal('Refusing to read archive contents from terminal (missing -f option?)');
      data = await ctx.in.all();
    } else try { data = fs.read(file, cred, cwd); } catch (error) { throw blocked(error); }
    let read = readPacked(data);
    const squeezed = read && read.format !== 'tar' ? read.format : null;
    if (update && (o.format || squeezed)) throw fatal('Cannot update compressed archives');
    if (standard && !o.format && squeezed) throw fatal(`Archive is compressed. Use ${{ gzip: '-z', bzip2: '-j', xz: '-J' }[squeezed]} option`);
    if (o.format && squeezed !== o.format) {
      const ended = data === '';
      if (o.format === 'gzip') throw child(`\ngzip: stdin: ${ended ? 'unexpected end of file' : 'not in gzip format'}\n`, 1);
      if (o.format === 'bzip2') throw child(ended ? 'bzip2: Compressed file ends unexpectedly;\n\tperhaps it is corrupted?  *Possible* reason follows.\nbzip2: Inappropriate ioctl for device\n\tInput file = (stdin), output file = (stdout)\n' : 'bzip2: (stdin) is not a bzip2 file.\n', 2);
      throw child(`xz: (stdin): ${ended ? 'Unexpected end of input' : 'File format not recognized'}\n`, 1);
    }
    if (read && squeezed) {
      if (read.broken) throw child(squeezed === 'gzip' ? '\ngzip: stdin: unexpected end of file\n' : squeezed === 'xz' ? 'xz: (stdin): Unexpected end of input\n' : 'bzip2: Compressed file ends unexpectedly;\n', 1);
      data = read.parts.map(part => part.data).join('');
      read = readPacked(data);
    }
    if (read?.format === 'tar' && !read.broken) return entriesOf(read.parts[0]);
    if (update && data === '') return [];
    complain('This does not look like a tar archive');
    if (dataSize(data) > BLOCK) ctx.err('tar: Skipping to next header\n');
    return null;
  };
  // The names given for reading an archive: a member, or everything under a directory.
  const wanted = names.map(({ name }) => ({ name, re: o.on.has('wildcards') ? pattern(name) : null, found: false }));
  const picks = (path: string) => {
    if (!wanted.length) return true;
    const clean = path.replace(/\/$/, '');
    let hit = false;
    for (const w of wanted) { const name = w.name.replace(/\/+$/, ''); if (w.re ? w.re.test(clean) : clean === name || clean.startsWith(`${name}/`)) w.found = hit = true; }
    return hit;
  };
  const missing = () => {
    const globs = wanted.filter(w => !w.found && !w.re && /[*?[]/.test(w.name));
    if (globs.length && !o.on.has('no-wildcards')) ctx.err('tar: Pattern matching characters used in file names\ntar: Use --wildcards to enable pattern matching, or --no-wildcards to suppress this warning\n');
    for (const w of wanted) if (!w.found) complain(`${w.name}: Not found in archive`);
  };

  const told = new Set<string>();
  const strip = (path: string, what: string) => {
    if (o.on.has('P')) return path;
    const lead = /^(?:.*\/)?\.\.(?:\/+|$)|^\/+/.exec(path)?.[0] ?? '';
    if (!lead) return path;
    const said = `${lead}${what}`;
    if (!told.has(said)) { told.add(said); ctx.err(`tar: Removing leading \`${lead}' from ${what}\n`); }
    return path.slice(lead.length) || './';
  };

  if (mode === 'c' || mode === 'r' || mode === 'u' || mode === 'A') {
    if (mode === 'c' && !names.length && !o.names.some(n => n.name.startsWith('\0'))) throw misuse('Cowardly refusing to create an empty archive');
    let entries: Entry[] = [];
    if (mode === 'c') {
      if (standard && ctx.outTty) throw fatal('Refusing to write archive contents to terminal (missing -f option?)');
      // The file is made first, so that it stands there even when a name is wrong.
      if (!standard) try { fs.write(file, '', cred, cwd, { mode: 0o666 & ~ctx.sh.umask }); } catch (error) { throw blocked(error); }
    } else if (fs.has(file, cred, cwd) || standard) {
      const old = await load(true);
      if (!old) return finish();
      entries = old;
    } else try { fs.write(file, '', cred, cwd, { mode: 0o666 & ~ctx.sh.umask }); } catch (error) { throw blocked(error); }
    const self = standard ? undefined : fs.has(file, cred, cwd)?.ino;
    if (o.on.has('a') && !o.format) o.format = /\.(tar\.gz|tgz|taz|gz)$/.test(file) ? 'gzip' : /\.(bz2|tbz2?|tz2)$/.test(file) ? 'bzip2' : /\.(xz|txz)$/.test(file) ? 'xz' : undefined;
    if (mode === 'A') {
      for (const { name } of names) {
        let read: Read | null;
        try { read = readPacked(fs.read(name, cred, cwd)); } catch (error) { throw fatal(`${name}: Cannot open: ${errno(error)}`); }
        if (read?.format === 'tar') entries.push(...entriesOf(read.parts[0])); else complain('This does not look like a tar archive');
      }
      fs.write(file, packTar(entries), cred, cwd);
      return finish();
    }
    const links = new Map<number, string>(), done: { path: string; dir: string; type: string }[] = [];
    const owner = o.owner === undefined ? undefined : ctx.m.user(/^\d+$/.test(o.owner) ? Number(o.owner) : o.owner) ?? { name: o.owner, uid: Number(o.owner) || 0 };
    const group = o.group === undefined ? undefined : ctx.m.group(/^\d+$/.test(o.group) ? Number(o.group) : o.group) ?? { name: o.group, gid: Number(o.group) || 0 };
    const add = (path: string, dir: string, top: boolean, after?: number) => {
      if (skip(path, after)) return;
      let node: Inode;
      try { node = fs.resolve(path, cred, dir, o.on.has('h')).node; } catch (error) { complain(`${path}: Cannot stat: ${errno(error)}`); return; }
      if (node.ino === self) { ctx.err(`tar: ${path}: ${top ? 'file is the archive; not dumped' : 'archive cannot contain itself; not dumped'}\n`); return; }
      if (node.type === 's') { ctx.err(`tar: ${path}: socket ignored\n`); return; }
      const shown = node.type === 'd' ? `${path.replace(/\/+$/, '')}/` : path;
      const stored = strip(shown, 'member names');
      const e: Entry = { path: stored, type: node.type, mode: node.mode, uid: owner?.uid ?? node.uid, gid: group?.gid ?? node.gid, user: owner?.name ?? ctx.m.user(node.uid)?.name ?? '', group: group?.name ?? ctx.m.group(node.gid)?.name ?? '', mtime: Math.floor(node.mtime / 1000) * 1000 };
      // `u` adds only what is newer than the copy in the archive.
      if (mode === 'u' && node.type !== 'd') { const old = entries.findLast(other => other.path === stored); if (old && old.mtime >= e.mtime) return; }
      if (node.type === 'f') {
        const first = links.get(node.ino);
        if (first !== undefined) e.link = strip(first, 'hard link targets');
        else {
          if (!fs.can(node, 4, cred)) { complain(`${path}: Cannot open: Permission denied`); return; }
          if (node.nlink > 1) links.set(node.ino, path);
          if (node.bin) { e.bin = node.bin; e.size = fs.sizeOf(node); } else { e.data = fs.text(node); if (node.size !== undefined) e.size = node.size; }
        }
      } else if (node.type === 'l') e.target = node.target; else if (node.rdev) e.rdev = node.rdev;
      if (node.type === 'd' && !fs.can(node, 5, cred)) { if (!fs.can(node, 4, cred)) { complain(`${path}: Cannot open: Permission denied`); return; } }
      if (mode === 'u' && node.type === 'd' && entries.some(other => other.path === stored && other.mtime >= e.mtime)) { /* unchanged: only what is in it is looked at */ } else {
        entries.push(e);
        if (o.verbose) say(show(e, shown));
      }
      if (node.type === 'd' && !o.on.has('flat')) for (const name of fs.list(node)) add(joinPath(path, name), dir, false, after);
      done.push({ path, dir, type: node.type });
    };
    names.forEach(({ name, dir, after }, i) => { if (i && told.size && name.startsWith('/')) strip(name, 'hard link targets'); add(name, dir, true, after); });
    if (names.length && o.late.length) {
      ctx.err(`tar: The following options were used after non-option arguments.  These options are positional and affect only arguments that follow them.  Please, rearrange them properly.\n${o.late.map(text => `tar: ${text} has no effect\n`).join('')}`);
      failed = true;
    }
    const packed = packTar(entries);
    const out = o.format ? squeeze(o.format, packed) : packed;
    if (standard) ctx.out(out); else fs.write(file, out, cred, cwd);
    if (o.on.has('totals')) { const size = tarSize(entries); ctx.err(`Total bytes written: ${size} (${size < 1048576 ? `${Math.round(size / 1024)}KiB` : `${(size / 1048576).toFixed(1)}MiB`}, ${(size / 1e6 * 12).toFixed(1)}MiB/s)\n`); }
    if (o.on.has('remove')) for (const { path, dir, type } of done) try { if (type === 'd') fs.rmdir(path, cred, dir); else fs.unlink(path, cred, dir); } catch (error) { complain(`${path}: Cannot ${type === 'd' ? 'rmdir' : 'unlink'}: ${errno(error)}`); }
    return finish();
  }

  const entries = await load(mode === 'delete');
  if (!entries) return finish();
  if (mode === 't') {
    for (const e of entries) if (picks(e.path) && !skip(e.path)) { strip(e.path, 'member names'); ctx.out(show(e)); }
    missing();
    return finish();
  }
  if (mode === 'delete') {
    const kept = entries.filter(e => !picks(e.path));
    missing();
    fs.write(file, packTar(kept), cred, cwd);
    return finish();
  }
  if (mode === 'd') {
    let differs = false;
    const report = (path: string, what: string) => { differs = true; ctx.out(`${path}: ${what}\n`); };
    for (const e of entries) {
      if (!picks(e.path) || skip(e.path)) continue;
      if (o.verbose) ctx.out(show(e));
      let node: Inode;
      try { node = fs.resolve(e.path, cred, o.dir, false).node; } catch (error) { differs = true; ctx.err(`tar: ${e.path.replace(/\/$/, '')}: Warning: Cannot ${e.type === 'l' ? 'readlink' : 'stat'}: ${errno(error)}\n`); continue; }
      if (e.link) continue;
      if (node.type !== e.type) { report(e.path, 'File type differs'); continue; }
      if (e.type === 'l') { if (node.target !== e.target) report(e.path, 'Symlink differs'); continue; }
      if ((node.mode & 0o7777) !== (e.mode & 0o7777)) report(e.path, 'Mode differs');
      if (e.type !== 'f') continue;
      if (node.uid !== e.uid) report(e.path, 'Uid differs');
      if (node.gid !== e.gid) report(e.path, 'Gid differs');
      if (Math.floor(node.mtime / 1000) !== Math.floor(e.mtime / 1000)) report(e.path, 'Mod time differs');
      if (fs.sizeOf(node) !== entrySize(e)) report(e.path, 'Size differs'); else if (!e.bin && fs.text(node) !== e.data) report(e.path, 'Contents differ');
    }
    missing();
    return failed ? finish() : differs ? 1 : 0;
  }

  // Extracting
  const keepMode = o.on.has('p') || (root && !o.on.has('nop')), keepOwner = !o.on.has('o') && (root || o.on.has('same'));
  const top = [...o.on].find(key => key.startsWith('top'));
  let into = o.dir;
  if (top) { const name = top.slice(4) || basename(file).replace(/\.(tar(\.\w+)?|tgz|tbz2?|txz)$/, ''); into = joinPath(o.dir, name); if (!fs.has(into, cred)) try { fs.mkdir(into, 0o777 & ~ctx.sh.umask, cred); } catch (error) { throw fatal(`${name}: Cannot mkdir: ${errno(error)}`); } }
  const directories: { node: Inode; e: Entry }[] = [];
  for (const e of entries) {
    if (!picks(e.path) || skip(e.path)) continue;
    let path = strip(e.path, 'member names');
    if (o.strip) { path = path.split('/').filter((part, i, all) => part || i === all.length - 1).slice(o.strip).join('/'); if (!path) continue; }
    if (o.verbose) say(show(e));
    if (o.on.has('O')) { if (e.type === 'f' && !e.link) ctx.out(e.data ?? ''); continue; }
    const at = path.replace(/\/+$/, '') || '/';
    const finishNode = (node: Inode) => {
      if (keepOwner && root) { const user = o.on.has('numeric') ? undefined : ctx.m.user(e.user), group = o.on.has('numeric') ? undefined : ctx.m.group(e.group); node.uid = user?.uid ?? e.uid; node.gid = group?.gid ?? e.gid; }
      node.mode = keepMode ? e.mode : e.mode & 0o777 & ~ctx.sh.umask;
      if (!o.on.has('m')) node.mtime = e.mtime;
    };
    // Directories the archive does not list are made on the way.
    const above = () => { let part = ''; for (const name of dirname(at).split('/')) { part += part || at.startsWith('/') ? `/${name}` : name; if (part && part !== '/' && part !== '.' && !fs.has(part, cred, into)) fs.mkdir(part, 0o777 & ~ctx.sh.umask, cred, into); } };
    const existing = fs.has(at, cred, into, false);
    if (e.type === 'd') {
      if (existing?.type === 'd') { if (o.on.has('newer') && fs.list(existing).length) complain(`${at}: Unexpected inconsistency when making directory`); if (existing.uid === cred.uid || root) directories.push({ node: existing, e }); continue; }
      try { if (existing) fs.unlink(at, cred, into); above(); directories.push({ node: fs.mkdir(at, 0o700, cred, into), e }); } catch (error) { complain(`${at}: Cannot mkdir: ${errno(error)}`); }
      continue;
    }
    const doing = e.link ? `Cannot hard link to ‘${e.link}’` : e.type === 'l' ? `Cannot create symlink to ‘${e.target}’` : e.type === 'f' ? 'Cannot open' : 'Cannot mknod';
    if (existing && o.on.has('skip')) continue;
    if (existing && o.on.has('newer') && Math.floor(existing.mtime / 1000) >= Math.floor(e.mtime / 1000)) { complain(`Current ‘${at}’ is newer or same age`); continue; }
    if (existing && o.on.has('k')) { if (!e.link || fs.has(e.link, cred, into)?.ino !== existing.ino) complain(`${at}: ${doing}: File exists`); continue; }
    try { above(); } catch (error) { complain(`${dirname(at)}: Cannot mkdir: ${errno(error)}`); }
    try {
      if (e.link) {
        const { node } = fs.resolve(e.link, cred, into, false);
        if (existing?.ino === node.ino) continue;
        if (existing) fs.unlink(at, cred, into);
        fs.hardlink(node, at, cred, into);
        continue;
      }
      if (existing?.type === 'd') throw new FsError(fs.list(existing).length || e.type !== 'f' ? 'EEXIST' : 'EISDIR');
      if (existing) fs.unlink(at, cred, into);
      if (e.type === 'l') { const node = fs.symlink(e.target!, at, cred, into); node.mtime = e.mtime; if (keepOwner && root) { node.uid = e.uid; node.gid = e.gid; } continue; }
      if (e.type !== 'f') {
        if (!root && e.type !== 'p') throw new FsError('EPERM');
        const { dir, name } = fs.parent(at, cred, into);
        const node = fs.create(e.type, e.mode, cred); node.rdev = e.rdev; fs.link(dir, name, node); finishNode(node);
        continue;
      }
      const node = fs.write(at, e.data ?? '', cred, into, { mode: 0o600 });
      if (e.bin) node.bin = e.bin;
      if (e.size !== undefined) node.size = e.size;
      finishNode(node);
      if (e.mtime > ctx.m.now() + 1000 && !o.on.has('m')) { const t = new Date(e.mtime + 9 * 3600_000).toISOString(); ctx.err(`tar: ${at}: time stamp ${t.slice(0, 10)} ${t.slice(11, 19)} is ${(e.mtime - ctx.m.now()) / 1000} s in the future\n`); }
    } catch (error) { complain(`${at}: ${doing}: ${errno(error)}`); }
  }
  // A directory's mode and time last, since filling it changes them.
  for (const { node, e } of directories.reverse()) {
    if (keepOwner && root) { node.uid = ctx.m.user(e.user)?.uid ?? e.uid; node.gid = ctx.m.group(e.group)?.gid ?? e.gid; }
    node.mode = keepMode ? e.mode : e.mode & 0o777 & ~ctx.sh.umask;
    if (!o.on.has('m')) node.mtime = e.mtime;
  }
  missing();
  return finish();
}

programs({
  tar,
  gzip: (ctx, args) => gzip(ctx, args, {}), gunzip: (ctx, args) => gzip(ctx, args, { mode: 'd' }), zcat: (ctx, args) => gzip(ctx, args, { mode: 'd', stdout: true }),
  bzip2: (ctx, args) => bzip2(ctx, args, {}), bunzip2: (ctx, args) => bzip2(ctx, args, { mode: 'd' }), bzcat: (ctx, args) => bzip2(ctx, args, { mode: 'd', stdout: true }),
  xz: (ctx, args) => xz(ctx, args, {}), unxz: (ctx, args) => xz(ctx, args, { mode: 'd' }), xzcat: (ctx, args) => xz(ctx, args, { mode: 'd', stdout: true }),
});
