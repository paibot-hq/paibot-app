// What a file is, how large it is and what lies under it: stat, file, du, tree.
import { bad, options, plain, toBytes, type Options } from './text-lib.ts';
import { below, blockSize, canEnter, canList, child, curly, filePrograms, find, FsError, human, lookup, message, modeString, mounted, names, octal, palette, q, TYPE_BITS, TYPE_NAMES, type Inode } from './files-lib.ts';
import { disks, space } from './disk-lib.ts';
import { WORDS } from './files-help.ts';
import { versionOrder } from './files-ls.ts';
import type { Ctx } from '../shell.ts';
import { globRegex } from '../expand.ts';
import { escapes } from '../parse.ts';
import { formatDate, nanoseconds } from '../zone.ts';
import { bin, byteLength, isRaw, unpack } from '../vfs.ts';

function stat(ctx: Ctx, args: string[]): number {
  const { m, sh } = ctx, { fs } = m;
  const opts = options(ctx, args, ['L|dereference', 'c|format=', 'printf=', 't|terse', 'f|file-system', '!cached='], { words: WORDS[ctx.name], usage: '[OPTION]... FILE...', does: 'Display file or file system status.' });
  if (!opts.rest.length) throw bad(ctx, 'missing operand');
  const raw = opts.get('printf'), format = raw !== undefined ? raw : opts.get('c');
  let status = 0;
  for (const path of opts.rest) {
    let node: Inode, full: string;
    try { ({ node, path: full } = find(ctx, path, opts.has('L'))); } catch (error) { status = ctx.fail(`cannot statx ${q(path)}: ${message(error)}`); continue; }
    if (opts.has('f')) { fileSystem(ctx, path, full, format, raw !== undefined); continue; }
    const size = fs.sizeOf(node), blocks = fs.blocks(node) * 2, dev = mounted(ctx, full), hex = (n: number) => n.toString(16);
    const time = (ms: number) => formatDate(m, sh, ms, '%Y-%m-%d %H:%M:%S.%N %z');
    const type = node.type === 'f' && size === 0 ? 'regular empty file' : TYPE_NAMES[node.type];
    // A file's birth is not kept: the older of the times that can be one.
    const born = Math.min(node.ctime, node.mtime);
    const device = dev.major * 256 + dev.minor;
    if (opts.has('t') && format === undefined) {
      ctx.out(`${path} ${size} ${blocks} ${hex(TYPE_BITS[node.type] | node.mode)} ${node.uid} ${node.gid} ${hex(device)} ${node.ino} ${node.nlink} ${node.rdev ? node.rdev.map(hex).join(' ') : '0 0'} ${[node.atime, node.mtime, node.ctime, born].map(ms => Math.floor(ms / 1000)).join(' ')} 4096\n`);
      continue;
    }
    if (format !== undefined) {
      const text = format.replace(/%([-#+0 ]*)(\d*)(?:\.(\d+))?([HL]?[a-zA-Z%])/g, (_, flags: string, width: string, precision: string | undefined, c: string) => {
        const seconds = (ms: number) => precision === undefined ? String(Math.floor(ms / 1000)) : `${Math.floor(ms / 1000)}.${String(nanoseconds(ms)).padStart(9, '0').slice(0, Number(precision) || 9)}`;
        const values: Record<string, () => string | number> = {
          a: () => node.mode.toString(8), A: () => modeString(node), b: () => blocks, B: () => 512, C: () => '?', d: () => device, D: () => hex(device), f: () => hex(TYPE_BITS[node.type] | node.mode), F: () => type,
          g: () => node.gid, G: () => m.group(node.gid)?.name ?? 'UNKNOWN', h: () => node.nlink, i: () => node.ino, m: () => dev.point, n: () => path, N: () => `${q(path)}${node.type === 'l' ? ` -> ${q(node.target!)}` : ''}`, o: () => 4096, s: () => size,
          t: () => hex(node.rdev?.[0] ?? 0), T: () => hex(node.rdev?.[1] ?? 0), u: () => node.uid, U: () => m.user(node.uid)?.name ?? 'UNKNOWN', Hd: () => dev.major, Ld: () => dev.minor, Hr: () => node.rdev?.[0] ?? 0, Lr: () => node.rdev?.[1] ?? 0,
          w: () => time(born), W: () => seconds(born), x: () => time(node.atime), X: () => seconds(node.atime), y: () => time(node.mtime), Y: () => seconds(node.mtime), z: () => time(node.ctime), Z: () => seconds(node.ctime), '%': () => '%',
        };
        const make = values[c];
        if (!make) return '?';
        let v = String(make());
        if (flags.includes('#') && c === 'a') v = `0${v}`;
        return flags.includes('-') ? v.padEnd(Number(width)) : v.padStart(Number(width), flags.includes('0') ? '0' : ' ');
      });
      ctx.out(raw !== undefined ? text.replace(/\\([0-7]{1,3}|x[0-9a-fA-F]{1,2}|.)/g, all => escapes(all, true)) : `${text}\n`);
      continue;
    }
    const pad = (text: string | number, width: number) => String(text).padEnd(width);
    const where = m.distro === 'ubuntu' ? `Device: ${dev.major},${dev.minor}` : `Device: ${hex(device)}h/${device}d`;
    const id = (n: number, name: string) => `(${String(n).padStart(5)}/${name.padStart(8)})`;
    ctx.out(`  File: ${path}${node.type === 'l' ? ` -> ${node.target}` : ''}\n  Size: ${pad(size, 10)}\tBlocks: ${pad(blocks, 10)} IO Block: ${pad(4096, 6)} ${type}\n${where}\tInode: ${pad(node.ino, 11)} Links: ${node.rdev ? `${pad(node.nlink, 5)} Device type: ${node.rdev.map(hex).join(',')}` : node.nlink}\n`
      + `Access: (${octal(node.mode)}/${modeString(node)})  Uid: ${id(node.uid, m.user(node.uid)?.name ?? 'UNKNOWN')}   Gid: ${id(node.gid, m.group(node.gid)?.name ?? 'UNKNOWN')}\n${m.distro === 'rhel' ? 'Context: unconfined_u:object_r:user_home_t:s0\n' : ''}`
      + `Access: ${time(node.atime)}\nModify: ${time(node.mtime)}\nChange: ${time(node.ctime)}\n Birth: ${time(born)}\n`);
  }
  return status;
}
// stat -f
const MAGIC: Record<string, [string, string]> = { ext2: ['ext2/ext3', 'ef53'], ext3: ['ext2/ext3', 'ef53'], ext4: ['ext2/ext3', 'ef53'], xfs: ['xfs', '58465342'], tmpfs: ['tmpfs', '1021994'], devtmpfs: ['tmpfs', '1021994'], vfat: ['msdos', '4d44'], btrfs: ['btrfs', '9123683e'], proc: ['proc', '9fa0'], sysfs: ['sysfs', '62656572'], iso9660: ['isofs', '9660'] };
function fileSystem(ctx: Ctx, path: string, full: string, format: string | undefined, raw: boolean) {
  const { mount, type } = mounted(ctx, full), content = mount.key ? disks(ctx.m).contents[mount.key] : undefined;
  const { total, free, avail, inodes, iused } = space(ctx.m, mount.dev, content, mount), [kind, magic] = MAGIC[type] ?? [type, '0'];
  const blocks = (kib: number) => Math.floor(kib / 4), id = buildId(content?.uuid ?? mount.target).slice(0, 16), left = Math.max(0, inodes - iused);
  if (format !== undefined) {
    const values: Record<string, string | number> = { a: blocks(avail), b: blocks(total), c: inodes, d: left, f: blocks(free), i: id, l: 255, n: path, s: 4096, S: 4096, t: magic, T: kind, '%': '%' };
    const text = format.replace(/%([a-zA-Z%])/g, (_, c: string) => String(values[c] ?? '?'));
    ctx.out(raw ? text.replace(/\\([0-7]{1,3}|x[0-9a-fA-F]{1,2}|.)/g, all => escapes(all, true)) : `${text}\n`);
    return;
  }
  const pad = (n: number) => String(n).padEnd(10);
  ctx.out(`  File: "${path}"\n    ID: ${id.padEnd(8)} Namelen: ${String(255).padEnd(7)} Type: ${kind}\nBlock size: ${pad(4096)} Fundamental block size: 4096\nBlocks: Total: ${pad(blocks(total))} Free: ${pad(blocks(free))} Available: ${blocks(avail)}\nInodes: Total: ${pad(inodes)} Free: ${left}\n`);
}

// file
interface Kind { text: string; mime: string; charset: string }
const ELF = (id: string, kind = 'pie executable') => `ELF 64-bit LSB ${kind}, x86-64, version 1 (SYSV), dynamically linked, interpreter /lib64/ld-linux-x86-64.so.2, BuildID[sha1]=${id}, for GNU/Linux 3.2.0, stripped`;
function buildId(name: string): string {
  let out = '', seed = 7;
  for (const c of name) seed = (seed * 31 + c.charCodeAt(0)) % 2147483647;
  while (out.length < 40) { seed = (seed * 48271) % 2147483647; out += (seed % 65536).toString(16).padStart(4, '0'); }
  return out;
}
// What is not UTF-8: a picture, UTF-16, or text in an older code, which is only told by the bytes it has.
function undecoded(text: string, binary: (text: string, mime: string) => Kind): Kind | { encoding: string; charset: string; data: string } {
  const data = bin(text), at = (i: number) => data.charCodeAt(i), big = (i: number, n: number) => { let v = 0; for (let k = 0; k < n; k++) v = v * 256 + (at(i + k) || 0); return v; };
  if (data.startsWith('\u0089PNG\r\n\u001a\n')) return binary(data.slice(12, 16) !== 'IHDR' ? 'PNG image data' : `PNG image data, ${big(16, 4)} x ${big(20, 4)}, ${at(24)}-bit${{ 0: ' grayscale', 2: '/color RGB', 3: ' colormap', 4: ' gray+alpha', 6: '/color RGBA' }[at(25)] ?? ''}, ${at(28) ? 'interlaced' : 'non-interlaced'}`, 'image/png');
  if (data.startsWith('\u00ff\u00d8\u00ff')) return binary(`JPEG image data${data.slice(6, 10) === 'JFIF' ? `, JFIF standard ${at(11)}.${String(at(12)).padStart(2, '0')}` : ''}`, 'image/jpeg');
  const wide = data.startsWith('\u00ff\u00fe') ? 'le' : data.startsWith('\u00fe\u00ff') ? 'be' : '';
  if (wide && data.length % 2 === 0) return { encoding: `Unicode text, UTF-16, ${wide === 'le' ? 'little' : 'big'}-endian text`, charset: `utf-16${wide}`, data: new TextDecoder(`utf-16${wide}`).decode(toBytes(text)) };
  return /[\u0080-\u0084\u0086-\u009f]/.test(data) ? { encoding: 'Non-ISO extended-ASCII text', charset: 'unknown-8bit', data } : { encoding: 'ISO-8859 text', charset: 'iso-8859-1', data };
}
export function identify(ctx: Ctx, data: string, node: Inode | null, name: string, inside = false): Kind {
  const binary = (text: string, mime: string): Kind => ({ text, mime, charset: 'binary' });
  if (/^GIF8[79]a/.test(data)) { const head = bin(data.slice(0, 16)), at = (i: number) => head.charCodeAt(i); return binary(`GIF image data, version ${data.slice(3, 6)}, ${at(6) + 256 * at(7)} x ${at(8) + 256 * at(9)}`, 'image/gif'); }
  if (node?.bin || data.startsWith('\u007fELF')) return binary(ELF(buildId(node?.bin ?? name)), 'application/x-pie-executable');
  if (data === '') return binary('empty', 'inode/x-empty');
  const packed = unpack(data);
  if (packed) {
    if (inside && packed.format !== 'tar') { const inner = identify(ctx, packed.data, null, name); const outer = identify(ctx, data, node, name); return { ...inner, text: `${inner.text} (${outer.text})` }; }
    if (packed.format === 'tar') return binary('POSIX tar archive (GNU)', 'application/x-tar');
    if (packed.format === 'gzip') {
      const inner = unpack(packed.data), size = inner?.size ?? byteLength(packed.data);
      return binary(`gzip compressed data, ${packed.name ? `was "${packed.name}", last modified: ${formatDate(ctx.m, { env: () => 'UTC' }, node?.mtime ?? ctx.m.now(), '%a %b %e %H:%M:%S %Y')}, ` : ''}from Unix, original size modulo 2^32 ${size}`, 'application/gzip');
    }
    if (packed.format === 'bzip2') return binary('bzip2 compressed data, block size = 900k', 'application/x-bzip2');
    if (packed.format === 'xz') return binary('XZ compressed data, checksum CRC64', 'application/x-xz');
    return binary(`${packed.format} archive data`, 'application/octet-stream');
  }
  if (data.startsWith('TZif')) return binary('timezone data (fat), version 2', 'application/tzif');
  const read = isRaw(data) ? undecoded(data, binary) : { encoding: !/[^\u0000-\u007f]/.test(data) ? 'ASCII text' : data.startsWith('\ufeff') ? 'Unicode text, UTF-8 (with BOM) text' : 'Unicode text, UTF-8 text', charset: /[^\u0000-\u007f]/.test(data) ? 'utf-8' : 'us-ascii', data };
  if ('mime' in read) return read;
  const { encoding, charset } = read;
  data = read.data;
  if (/[\u0000-\u0006\u000e-\u001a\u001c-\u001f\u007f]/.test(data)) return binary('data', 'application/octet-stream');
  const lines = data.split('\n'), longest = lines.reduce((n, line) => Math.max(n, line.length), 0);
  const crlf = (data.match(/\r\n/g) ?? []).length, lf = (data.match(/\n/g) ?? []).length - crlf;
  let tail = '';
  if (longest > 300) tail += `, with very long lines (${longest})`;
  if (crlf && lf) tail += ', with CRLF, LF line terminators'; else if (crlf) tail += ', with CRLF line terminators'; else if (!lf) tail += ', with no line terminators';
  if (data.includes('\u001b')) tail += ', with escape sequences';
  const text = (what: string, mime = 'text/plain'): Kind => ({ text: what + tail, mime, charset });
  const script = /^#!\s*(\S+)(?:[ \t]+(\S+))?/.exec(data);
  if (script) {
    const program = (script[1].endsWith('/env') ? script[2] ?? '' : script[1]).split('/').pop()!;
    const known: Record<string, [string, string]> = { sh: ['POSIX shell script', 'text/x-shellscript'], dash: ['a /bin/dash script', 'text/plain'], bash: ['Bourne-Again shell script', 'text/x-shellscript'], python3: ['Python script', 'text/x-script.python'], python: ['Python script', 'text/x-script.python'], perl: ['Perl script text executable', 'text/x-perl'], awk: ['awk script', 'text/x-awk'], ruby: ['Ruby script', 'text/x-ruby'] };
    const [what, mime] = known[program] ?? [`a ${script[1]}${script[2] ? ` ${script[2]}` : ''} script`, 'text/plain'];
    return text(what.endsWith('executable') ? what : `${what}, ${encoding} executable`, mime);
  }
  if (/^\s*<\?xml version="1\.0"/.test(data)) return text(`XML 1.0 document, ${encoding}`, 'text/xml');
  if (/^\s*<(!doctype html|html|head|title|body)\b/i.test(data)) return text(`HTML document, ${encoding}`, 'text/html');
  if (/^\s*[{[]/.test(data)) { try { JSON.parse(data); return { text: 'JSON text data', mime: 'application/json', charset }; } catch { /* only looked like it */ } }
  if (data.startsWith('-----BEGIN OPENSSH PRIVATE KEY')) return { text: 'OpenSSH private key', mime: 'text/plain', charset };
  if (data.startsWith('-----BEGIN CERTIFICATE-----')) return { text: 'PEM certificate', mime: 'text/plain', charset };
  const key = /^(?:ssh-(rsa|ed25519|dss)|ecdsa-sha2-\S+) AAAA/.exec(data);
  if (key) return { text: `OpenSSH ${key[1] === 'ed25519' ? 'ED25519' : key[1]?.toUpperCase() ?? 'ECDSA'} public key`, mime: 'text/plain', charset };
  if (/^(import|from) \w+/m.test(data) && /^\s*(def|class) \w+.*:/m.test(data)) return text(`Python script, ${encoding} executable`, 'text/x-script.python');
  if (/^#include\s*[<"]/m.test(data)) return text(`C source, ${encoding}`, 'text/x-c');
  const rows = lines.filter(line => line !== '').map(line => (line.match(/,/g) ?? []).length);
  if (rows.length >= 2 && rows[0] > 0 && rows.slice(0, 10).every(n => n === rows[0]) && lines[lines.length - 1] === '') return { text: `CSV ${encoding}${tail}`, mime: 'text/csv', charset };
  return text(encoding);
}
const FILE_USAGE = `Usage: file [-bcCdEhikLlNnprsSvzZ0] [--apple] [--extension] [--mime-encoding]
            [--mime-type] [-e <testname>] [-F <separator>]  [-f <namefile>]
            [-m <magicfiles>] [-P <parameter=value>] [--exclude-quiet]
            <file> ...
       file -C [-m <magicfiles>]
       file [--help]
`;
async function file(ctx: Ctx, args: string[]): Promise<number> {
  const { m: { fs }, sh: { cred } } = ctx;
  const opts = options(ctx, args, ['b|brief', 'i|mime', 'mime-type', 'mime-encoding', 'L|dereference', 'h|no-dereference', 'f|files-from=', 'F|separator=', 'N|no-pad', 'n|no-buffer', 'k|keep-going', 'r|raw', 's|special-files', 'z|uncompress', '0|print0', 'p|preserve-date',
    '!c|checking-printout', '!C|compile', '!d', '!E', '!e|exclude=', '!l|list', '!m|magic-file=', '!P|parameter=', '!S|no-sandbox', '!Z|uncompress-noreport', '!v', '!extension', '!apple'], { words: WORDS[ctx.name], usage: '[OPTION...] [FILE...]', does: 'Determine type of FILEs.', version: 'file-5.45)', tail: FILE_USAGE });
  const list = [...opts.rest];
  if (opts.has('f')) { const from = opts.get('f')!; try { list.unshift(...(from === '-' ? await ctx.in.all() : fs.read(from, cred, ctx.sh.cwd)).split('\n').filter(Boolean)); } catch (error) { throw plain(ctx, `Cannot open ${q(from)} (${message(error)})`); } } else if (!list.length) { ctx.err(FILE_USAGE); return 1; }
  const width = opts.has('N') ? 0 : list.reduce((n, name) => Math.max(n, name === '-' ? 10 : name.length), 0), separator = opts.get('F') ?? ':';
  const kind = async (name: string): Promise<Kind | string> => {
    if (name === '-') return identify(ctx, await ctx.in.all(), null, name);
    let node: Inode;
    try { node = find(ctx, name, opts.has('L')).node; } catch (error) { return `cannot open \`${name}' (${message(error)})`; }
    const inode = (text: string, mime: string): Kind => ({ text, mime: `inode/${mime}`, charset: 'binary' });
    const special = [node.mode & 0o4000 && 'setuid', node.mode & 0o2000 && 'setgid', node.mode & 0o1000 && 'sticky'].filter(Boolean).join(', ');
    if (node.type === 'd') return inode(special ? `${special}, directory` : 'directory', 'directory');
    if (node.type === 'l') return inode(`${lookup(ctx, name) ? '' : 'broken '}symbolic link to ${node.target}`, 'symlink');
    if (node.type === 'c' || node.type === 'b') return inode(`${node.type === 'c' ? 'character' : 'block'} special (${node.rdev?.join('/')})`, node.type === 'c' ? 'chardevice' : 'blockdevice');
    if (node.type === 'p') return inode('fifo (named pipe)', 'fifo');
    if (node.type === 's') return inode('socket', 'socket');
    if (!fs.can(node, 4, cred)) return node.mode & 0o111 ? { text: 'executable, regular file, no read permission', mime: 'inode/x-empty', charset: 'binary' } : 'regular file, no read permission';
    const found = identify(ctx, fs.text(node), node, name, opts.has('z'));
    return special ? { ...found, text: `${special} ${found.text}` } : found;
  };
  for (const name of list) {
    const found = await kind(name);
    const text = typeof found === 'string' ? found : opts.has('i') ? `${found.mime}; charset=${found.charset}` : opts.has('mime-type') ? found.mime : opts.has('mime-encoding') ? found.charset : found.text;
    const shown = name === '-' ? '/dev/stdin' : name;
    ctx.out(opts.has('b') ? `${text}\n` : `${shown}${opts.has('0') ? '\u0000' : ''}${separator}${' '.repeat(Math.max(0, width - shown.length))} ${text}\n`);
  }
  return 0;
}

// du
async function du(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx, { fs } = m;
  const opts = options(ctx, args, ['a|all', 'B|block-size=', 'b|bytes', 'c|total', 'D|H|dereference-args', 'd|max-depth=', 'h|human-readable', 'apparent-size', 'inodes', 'k', 'L|dereference', 'l|count-links', 'm', 'P|no-dereference', 'S|separate-dirs', 'si', 's|summarize', 't|threshold=', 'time=?', '!time-style=', 'x|one-file-system', 'exclude=', '!X|exclude-from=', '0|null', '!files0-from='], { words: WORDS[ctx.name], usage: '[OPTION]... [FILE]...', does: 'Summarize device usage of the set of FILEs, recursively for directories.' });
  let depth = Infinity;
  if (opts.has('d')) { const text = opts.get('d')!; if (!/^\d+$/.test(text)) throw bad(ctx, `invalid maximum depth ${curly(text)}`); depth = Number(text); }
  if (opts.has('s')) {
    if (opts.has('a')) throw bad(ctx, 'cannot both summarize and show all entries');
    if (opts.has('d') && depth === 0) ctx.fail('warning: summarizing is the same as using --max-depth=0');
    else if (opts.has('d')) throw bad(ctx, `warning: summarizing conflicts with --max-depth=${depth}`);
    depth = 0;
  }
  const apparent = opts.has('b') || opts.has('apparent-size');
  const last = opts.list.findLast(([key]) => ['h', 'si', 'k', 'm', 'b', 'B'].includes(key));
  let unit = 1024, suffix = '', base = 0;
  if (last) {
    const [key, value] = last;
    if (key === 'h') base = 1024; else if (key === 'si') base = 1000; else if (key === 'm') unit = 1048576; else if (key === 'b') unit = 1;
    else if (key === 'B') { const size = blockSize(value); if (!size) throw plain(ctx, `invalid -B argument '${value}'`); ({ size: unit, suffix } = size); }
  }
  const show = (bytes: number) => opts.has('inodes') ? String(bytes) : base ? human(bytes, base) : `${Math.ceil(bytes / unit)}${suffix}`;
  const threshold = opts.has('t') ? blockSize(opts.get('t')!.replace(/^-/, ''))?.size ?? 0 : 0, under = opts.get('t')?.startsWith('-');
  const excluded = opts.list.filter(([key]) => key === 'exclude').map(([, value]) => globRegex(value));
  const seen = new Set<number>();
  let status = 0;
  const print = (bytes: number, path: string, at: number) => {
    if (threshold && (under ? bytes > threshold : bytes < threshold)) return;
    ctx.out(`${show(bytes)}\t${opts.has('time') ? `${formatDate(m, ctx.sh, at, '%Y-%m-%d %H:%M')}\t` : ''}${path}${opts.has('0') ? '\u0000' : '\n'}`);
  };
  const own = (node: Inode) => opts.has('inodes') ? 1 : apparent ? node.type === 'd' && m.distro === 'ubuntu' ? 0 : fs.sizeOf(node) : fs.blocks(node) * 1024;
  async function measure(path: string, node: Inode, level: number): Promise<{ all: number; time: number } | null> {
    await ctx.sh.breathe();
    if (opts.has('L') && node.type === 'l') node = lookup(ctx, path) ?? node;
    if (node.nlink > 1 && node.type !== 'd' && !opts.has('l')) { if (seen.has(node.ino)) return null; seen.add(node.ino); }
    if (node.type === 'd') { if (seen.has(node.ino)) return null; seen.add(node.ino); }
    let all = own(node), time = node.mtime, apart = all;
    if (node.type === 'd') {
      if (!canList(ctx, node)) { ctx.fail(`cannot read directory ${q(path)}: Permission denied`); status = 1; }
      else for (const name of names(node)) {
        if (excluded.some(re => re.test(name) || re.test(below(path, name)))) continue;
        if (!canEnter(ctx, node)) { ctx.fail(`cannot access ${q(below(path, name))}: Permission denied`); status = 1; continue; }
        const raw = fs.nodes.get(node.entries!.get(name)!)!;
        if (opts.has('x') && fs.mounts.has(raw.ino)) continue;
        const one = await measure(below(path, name), child(ctx, node, name), level + 1);
        if (!one) continue;
        all += one.all; time = Math.max(time, one.time);
        if (fs.over(raw).type !== 'd') apart += one.all;
      }
    }
    if (level <= depth && (node.type === 'd' || opts.has('a') || level === 0)) print(opts.has('S') ? apart : all, path, time);
    return { all, time };
  }
  let total = 0, latest = 0;
  for (const path of opts.rest.length ? opts.rest : ['.']) {
    try { const one = await measure(path, find(ctx, path, opts.has('D') || opts.has('L') || path.endsWith('/')).node, 0); if (one) { total += one.all; latest = Math.max(latest, one.time); } } catch (error) { if (!(error instanceof FsError)) throw error; ctx.fail(`cannot access ${q(path)}: ${message(error)}`); status = 1; }
  }
  if (opts.has('c')) print(total, 'total', latest);
  return status;
}

// tree
const TREE_USAGE = `usage: tree [-acdfghilnpqrstuvxACDFJQNSUX] [-L level [-R]] [-H  baseHREF]
	[-T title] [-o filename] [-P pattern] [-I pattern] [--gitignore]
	[--gitfile[=]file] [--matchdirs] [--metafirst] [--ignore-case]
	[--nolinks] [--hintro[=]file] [--houtro[=]file] [--inodes] [--device]
	[--sort[=]<name>] [--dirsfirst] [--filesfirst] [--filelimit #] [--si]
	[--du] [--prune] [--charset[=]X] [--timefmt[=]format] [--fromfile]
	[--fromtabfile] [--fflinks] [--info] [--infofile[=]file] [--noreport]
	[--version] [--help] [--] [directory ...]
`;
function treeOptions(args: string[]): Options & { error?: string } {
  const list: [string, string][] = [], rest: string[] = [];
  const done = (error?: string) => ({ list, rest, error, has: (key: string) => list.some(([k]) => k === key), get: (key: string) => list.findLast(([k]) => k === key)?.[1] });
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') { rest.push(...args.slice(i + 1)); break; }
    const long = /^--(timefmt|charset|sort|filelimit)(?:=(.*))?$/.exec(arg);
    if (long) { list.push([long[1], long[2] ?? args[++i] ?? '']); continue; }
    if (/^--(help|version|dirsfirst|filesfirst|noreport|prune|ignore-case|matchdirs|inodes|si|nolinks)$/.test(arg)) { list.push([arg.slice(2), '']); continue; }
    if (/^--(gitignore|gitfile|metafirst|hintro|houtro|device|du|fromfile|fromtabfile|fflinks|info|infofile)\b/.test(arg)) return done(`tree: ${arg}: このオプションは練習用の環境では使えません\n`);
    if (arg.startsWith('--')) return done(`tree: Invalid argument \`${arg}'.\n${TREE_USAGE}`);
    if (!arg.startsWith('-') || arg === '-') { rest.push(arg); continue; }
    for (const c of arg.slice(1)) {
      if ('LPIo'.includes(c)) {
        const value = args[++i];
        if (value === undefined) return done(`tree: Missing argument to -${c} option.\n`);
        if (c === 'L' && !(Number.parseInt(value, 10) > 0)) return done('tree: Invalid level, must be greater than 0.\n');
        list.push([c, value]);
      } else if ('acdfghilnpqrstuvxACDFNQU'.includes(c)) list.push([c, '']);
      else if ('HTRJSXq'.includes(c)) return done(`tree: -${c}: このオプションは練習用の環境では使えません\n`);
      else return done(`tree: Invalid argument -\`${c}'.\n${TREE_USAGE}`);
    }
  }
  return done();
}
async function tree(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, { fs } = m;
  const opts = treeOptions(args);
  if (opts.error) { ctx.err(opts.error); return opts.error.includes('使えません') ? 2 : 1; }
  if (opts.has('help')) { ctx.out(TREE_USAGE); return 0; }
  if (opts.has('version')) { ctx.out(`tree v${m.distro === 'ubuntu' ? '2.1.1 (c) 1996 - 2023' : '1.8.0 (c) 1996 - 2018'} by Steve Baker, Thomas Moore, Francesc Rocher, Florian Sesser, Kyosuke Tokoro \n`); return 0; }
  const paint = palette(ctx), color = opts.has('C') || (ctx.outTty && !opts.has('n'));
  let output = '';
  const out = (text: string) => { if (opts.has('o')) output += text; else ctx.out(text); };
  const levels = opts.has('L') ? Number.parseInt(opts.get('L')!, 10) : Infinity;
  const split = (key: 'I' | 'P') => opts.list.filter(([k]) => k === key).flatMap(([, value]) => value.split('|')).map(pattern => new RegExp(globRegex(pattern.replace(/\/$/, '')).source, opts.has('ignore-case') ? 'iu' : 'u'));
  const skip = split('I'), keep = split('P');
  const bytes = !/utf-?8/i.test(sh.env('LC_ALL') ?? sh.env('LANG') ?? '');
  const ascii = /ascii/i.test(opts.get('charset') ?? '') || (!opts.has('charset') && bytes);
  const [bar, tee, end] = ascii ? ['|   ', '|-- ', '`-- '] : ['│\u00a0\u00a0 ', '├── ', '└── '];
  const tint = (code: string, text: string) => color && code ? `\u001b[${code}m${text}\u001b[0m` : text;
  const quote = (name: string) => opts.has('Q') ? `"${name}"` : bytes && !opts.has('N') ? name.replace(/[\\ ]/g, '\\$&') : name;
  const mark = (node: { type: Inode['type']; mode: number } | null) => !opts.has('F') || !node ? '' : node.type === 'd' ? '/' : node.type === 's' ? '=' : node.type === 'p' ? '|' : node.type === 'f' && node.mode & 0o111 ? '*' : '';
  // -h: 4.0K, 23K, right-aligned in four columns.
  const size = (bytes: number) => {
    const base = opts.has('si') ? 1000 : 1024;
    if (!opts.has('h') && !opts.has('si')) return ` ${String(bytes).padStart(11)}`;
    if (bytes < base) return ` ${String(bytes).padStart(4)}`;
    let value = bytes, unit = -1;
    while (value >= base) { value /= base; unit++; }
    return ` ${(value >= 10 ? value.toFixed(0) : value.toFixed(1)).padStart(3)}${(base === 1000 ? 'kMGTPE' : 'KMGTPE')[unit]}`;
  };
  const facts = (node: Inode) => {
    let text = '';
    if (opts.has('inodes')) text += ` ${String(node.ino).padStart(7)}`;
    if (opts.has('p')) text += ` ${modeString(node)}`;
    if (opts.has('u')) text += ` ${m.userName(node.uid).padEnd(8)}`;
    if (opts.has('g')) text += ` ${m.groupName(node.gid).padEnd(8)}`;
    if (opts.has('s') || opts.has('h') || opts.has('si')) text += size(fs.sizeOf(node));
    if (opts.has('D') || opts.has('timefmt')) {
      const age = m.now() - (opts.has('c') ? node.ctime : node.mtime);
      text += ` ${formatDate(m, sh, opts.has('c') ? node.ctime : node.mtime, opts.get('timefmt') ?? (age >= 0 && age < 15778476_000 ? '%b %e %H:%M' : '%b %e  %Y'))}`;
    }
    return text ? `[${text.slice(1)}]  ` : '';
  };
  let dirs = 0, files = 0, status = 0;
  interface Item { name: string; path: string; node: Inode; to: Inode | null; items: Item[] | null }
  const line = (name: string, node: Inode, to: Inode | null) => {
    const bare = tint(paint(name, node, node.type === 'l' && !to), quote(name));
    if (node.type !== 'l') return `${facts(node)}${bare}${mark(node)}`;
    return `${facts(node)}${bare} -> ${to ? tint(paint(node.target!, to), quote(node.target!)) : color ? `\u001b[00m${quote(node.target!)}\u001b[0m` : quote(node.target!)}${mark(to)}`;
  };
  const gather = async (path: string, dir: Inode, level: number, trail: number[]): Promise<Item[] | null> => {
    await sh.breathe();
    if (!canList(ctx, dir)) return null;
    let list: Item[] = [];
    for (const name of names(dir)) {
      if (name.startsWith('.') && !opts.has('a')) continue;
      if (!canEnter(ctx, dir)) continue;
      const node = child(ctx, dir, name), at = below(path, name), to = node.type === 'l' ? lookup(ctx, at) : null;
      const isDir = node.type === 'd' || to?.type === 'd';
      if (opts.has('d') && !isDir) continue;
      if (skip.some(re => re.test(name))) continue;
      if (keep.length && node.type !== 'd' && !keep.some(re => re.test(name))) continue;
      list.push({ name, path: at, node, to, items: null });
    }
    const by = opts.has('U') ? 'none' : opts.has('t') ? 'mtime' : opts.has('c') ? 'ctime' : opts.has('v') ? 'version' : opts.get('sort') ?? 'name';
    const order = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;
    if (by !== 'none') list.sort((a, b) => (opts.has('r') ? -1 : 1) * ((by === 'mtime' ? a.node.mtime - b.node.mtime : by === 'ctime' ? a.node.ctime - b.node.ctime : by === 'size' ? fs.sizeOf(b.node) - fs.sizeOf(a.node) : by === 'version' ? versionOrder(a.name, b.name) : 0) || order(a.name, b.name)));
    if (opts.has('dirsfirst') || opts.has('filesfirst')) { const first = opts.has('dirsfirst'), group = (dir_: boolean) => list.filter(item => (item.node.type === 'd' || item.to?.type === 'd') === dir_); list = [...group(first), ...group(!first)]; }
    for (const item of list) {
      const node = item.node.type === 'd' ? item.node : opts.has('l') && item.to?.type === 'd' ? item.to : null;
      if (node && level < levels && !trail.includes(node.ino)) item.items = await gather(item.path, node, level + 1, [...trail, node.ino]);
    }
    return opts.has('prune') ? list.filter(item => !((item.node.type === 'd' || item.to?.type === 'd') && !item.items?.length)) : list;
  };
  const draw = (list: Item[], indent: string) => list.forEach((item, i) => {
    const last = i === list.length - 1;
    out(`${opts.has('i') ? '' : indent + (last ? end : tee)}${line(opts.has('f') ? item.path : item.name, item.node, item.to)}\n`);
    if (item.node.type === 'd' || item.to?.type === 'd') dirs++; else files++;
    if (item.items) draw(item.items, indent + (last ? '    ' : bar));
  });
  for (const given of opts.rest.length ? opts.rest : ['.']) {
    const path = given, node = lookup(ctx, path);
    const list = node?.type === 'd' ? await gather(path, node, 1, [node.ino]) : null;
    if (!list) { out(`${node ? line(path, node, null) : path}  [error opening dir]\n`); if (node) files++; status = 2; continue; }
    out(`${line(path, node!, null)}\n`);
    if (list.length) dirs++;
    draw(list, '');
  }
  if (!opts.has('noreport')) out(`\n${dirs} director${dirs === 1 ? 'y' : 'ies'}${opts.has('d') ? '' : `, ${files} file${files === 1 ? '' : 's'}`}\n`);
  if (opts.has('o')) fs.write(opts.get('o')!, output, sh.cred, sh.cwd, { mode: 0o666 & ~sh.umask });
  return status;
}
filePrograms({ stat, file, du, tree });
