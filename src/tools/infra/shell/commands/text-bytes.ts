// Files as bytes: hexdump, od, xxd, checksums, base64, iconv.
import type { Ctx } from '../shell.ts';
import { FsError } from '../vfs.ts';
import { charset, charsetNames, transliterate } from './text-iconv.ts';
import { bsdSum, crc, md5, sha1, sha224, sha256, sha384, sha512 } from './text-digest.ts';
import { bad, bin, count, isStdin, load, options, plain, readFile, shownName, textPrograms, unbin, unsupported, write } from './text-lib.ts';

const hex = (n: number, digits: number) => n.toString(16).padStart(digits, '0');
const visible = (data: string) => data.replace(/[^ -~]/g, '.');
const NAMED: Record<number, string> = { 0: '\\0', 7: '\\a', 8: '\\b', 9: '\\t', 10: '\\n', 11: '\\v', 12: '\\f', 13: '\\r' };
const asChar = (n: number) => (NAMED[n] ?? (n < 32 || n > 126 ? n.toString(8).padStart(3, '0') : String.fromCharCode(n)));
// Little-endian, as this machine keeps numbers.
const word = (data: string, at: number, size: number) => { let n = 0n; for (let i = size - 1; i >= 0; i--) n = n * 256n + BigInt(data.charCodeAt(at + i) || 0); return n; };

async function hexdump(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['C|canonical', 'b|one-byte-octal', 'c|one-byte-char', 'd|two-bytes-decimal', 'o|two-bytes-octal', 'x|two-bytes-hex', 'n|length=', 's|skip=', 'v|no-squeezing', '!e|format=', '!f|format-file=', '!L|color=?'], { usage: '[options] <file>...', does: 'ファイルの中身を、16進数などで出します。', version: 'util-linux 2.39.3|2.37.4' });
  const size = (key: string, what: string) => { const v = o.get(key); if (v === undefined) return undefined; const n = /^0x[0-9a-f]+$/i.test(v) ? Number(v) : count(v); if (n === null) throw plain(ctx, `failed to parse ${what}: '${v}': Invalid argument`); return n; };
  const limit = size('n', 'length') ?? Infinity, skip = size('s', 'offset') ?? 0;
  let data = '', status = 0, opened = 0;
  for (const name of o.rest.length ? o.rest : ['-']) { const text = await load(ctx, name); if (text === null) status = 1; else { data += bin(text); opened++; } }
  if (!opened) { ctx.fail('all input file arguments failed'); return 1; }
  data = data.slice(skip, skip + limit);
  const canonical = o.has('C') || ctx.name === 'hd', style = o.list.findLast(([key]) => 'bcdox'.includes(key))?.[0] ?? '';
  const show = (row: string) => {
    if (canonical) { const cells = [...row].map(c => hex(c.charCodeAt(0), 2)); return `  ${`${cells.slice(0, 8).join(' ').padEnd(23)}  ${cells.slice(8).join(' ')}`.padEnd(48)}  |${visible(row)}|`; }
    if (style === 'b' || style === 'c') return [...row].map(c => style === 'b' ? ` ${c.charCodeAt(0).toString(8).padStart(3, '0')}` : ` ${asChar(c.charCodeAt(0)).padStart(3)}`).join('').padEnd(64);
    const words = Array.from({ length: Math.ceil(row.length / 2) }, (_, i) => Number(word(row, i * 2, 2)));
    const cell = (n: number) => style === 'd' ? `   ${String(n).padStart(5, '0')}` : style === 'o' ? `  ${n.toString(8).padStart(6, '0')}` : style === 'x' ? `    ${hex(n, 4)}` : ` ${hex(n, 4)}`;
    return words.map(cell).join('').padEnd(style ? 64 : 40);
  };
  let out = '', last = '', starred = false;
  const digits = canonical ? 8 : 7;
  for (let at = 0; at < data.length; at += 16) {
    const row = data.slice(at, at + 16);
    if (row === last && row.length === 16 && !o.has('v')) { if (!starred) out += '*\n'; starred = true; continue; }
    last = row; starred = false;
    out += `${hex(skip + at, digits)}${show(row)}\n`;
  }
  if (data) out += `${hex(skip + data.length, digits)}\n`;
  ctx.out(out);
  return status;
}

const NAMES = ['nul', 'soh', 'stx', 'etx', 'eot', 'enq', 'ack', 'bel', 'bs', 'ht', 'nl', 'vt', 'ff', 'cr', 'so', 'si', 'dle', 'dc1', 'dc2', 'dc3', 'dc4', 'nak', 'syn', 'etb', 'can', 'em', 'sub', 'esc', 'fs', 'gs', 'rs', 'us', 'sp'];
interface Format { kind: string; size: number; width: number; tail: boolean }
const shortest = (n: number, single: boolean) => { if (n === 0) return Object.is(n, -0) ? '-0' : '0'; for (let p = 1; p < 18; p++) { const text = n.toPrecision(p); if ((single ? Math.fround(Number(text)) : Number(text)) === n) { const e = Number(n.toExponential(p - 1).split('e')[1]); return e < -4 || e >= p ? n.toExponential(p - 1).replace(/e([-+])(\d)$/, 'e$10$2') : String(Number(text)); } } return String(n); };
async function od(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['A|address-radix=', 't|format=', 'j|skip-bytes=', 'N|read-bytes=', 'v|output-duplicates', 'w|width=?', 'a', 'b', 'c', 'd', 'f', 'i', 'l', 'o', 's', 'x', '!S|strings=?', '!endian=', '!traditional'], { usage: '[OPTION]... [FILE]...', does: 'ファイルの中身を、8進数（-t で変えられる）で出します。' });
  const radix = o.get('A') ?? 'o';
  if (!/^[doxn]/.test(radix)) throw plain(ctx, `invalid output address radix '${radix[0] ?? ''}'; it must be one character from [doxn]`);
  const WIDTHS: Record<string, Record<number, number>> = { o: { 1: 3, 2: 6, 4: 11, 8: 22 }, x: { 1: 2, 2: 4, 4: 8, 8: 16 }, d: { 1: 4, 2: 6, 4: 11, 8: 20 }, u: { 1: 3, 2: 5, 4: 10, 8: 20 }, f: { 4: 15, 8: 24 } };
  const formats: Format[] = [];
  const SHORT: Record<string, string> = { a: 'a', b: 'o1', c: 'c', d: 'u2', f: 'f4', i: 'd4', l: 'd8', o: 'o2', s: 'd2', x: 'x2' };
  for (const [key, v] of o.list) {
    const spec = key === 't' ? v : SHORT[key];
    if (spec === undefined) continue;
    for (let i = 0; i < spec.length;) {
      const m = /^([acdfoux])([CSIL]|\d+|[FDL])?(z?)/.exec(spec.slice(i));
      if (!m || ('ac'.includes(m[1]) && m[2])) throw plain(ctx, `invalid character '${spec[i]}' in type string ‘${spec}’`);
      const size = 'ac'.includes(m[1]) ? 1 : m[2] === undefined ? (m[1] === 'f' ? 8 : 4) : ({ C: 1, S: 2, I: 4, L: 8, F: 4, D: 8 } as Record<string, number>)[m[2]] ?? Number(m[2]), width = 'ac'.includes(m[1]) ? 3 : WIDTHS[m[1]][size];
      if (!width) throw plain(ctx, `invalid type string ‘${spec}’;\nthis system doesn't provide a ${size}-byte ${m[1] === 'f' ? 'floating point' : 'integral'} type`);
      formats.push({ kind: m[1], size, width, tail: m[3] === 'z' });
      i += m[0].length;
    }
  }
  if (!formats.length) formats.push({ kind: 'o', size: 2, width: 6, tail: false });
  const amount = (key: string) => { const v = o.get(key); if (v === undefined) return undefined; const n = /^0x[0-9a-f]+$/i.test(v) ? Number(v) : /^0[0-7]+$/.test(v) ? parseInt(v, 8) : count(v); if (n === null) throw plain(ctx, `invalid -${key} argument ‘${v}’`); return n; };
  const skip = amount('j') ?? 0, limit = amount('N') ?? Infinity, per = o.has('w') ? Number(o.get('w') || 32) : 16;
  let data = '', status = 0, opened = 0;
  for (const name of o.rest.length ? o.rest : ['-']) { const text = await load(ctx, name); if (text === null) status = 1; else { data += bin(text); opened++; } }
  if (!opened) return 1;
  if (skip > data.length) { ctx.fail('cannot skip past end of combined input'); return 1; }
  data = data.slice(skip, skip + limit);
  const address = (n: number) => radix[0] === 'n' ? '' : radix[0] === 'x' ? hex(n, 6) : radix[0] === 'd' ? String(n).padStart(7, '0') : n.toString(8).padStart(7, '0');
  // Every kind of number takes the same width, so that several lines stand under one another.
  const block = Math.max(...formats.map(f => (f.width + 1) * (per / f.size)));
  const value = (f: Format, row: string, at: number): string => {
    if (f.kind === 'c') return asChar(row.charCodeAt(at));
    if (f.kind === 'a') { const n = row.charCodeAt(at) & 127; return n === 127 ? 'del' : NAMES[n] ?? String.fromCharCode(n); }
    const raw = word(row.slice(at, at + f.size).padEnd(f.size, '\u0000'), 0, f.size);
    if (f.kind === 'f') { const view = new DataView(new ArrayBuffer(8)); if (f.size === 4) { view.setUint32(0, Number(raw)); return shortest(view.getFloat32(0), true); } view.setBigUint64(0, raw); return shortest(view.getFloat64(0), false); }
    return f.kind === 'd' ? BigInt.asIntN(f.size * 8, raw).toString() : f.kind === 'u' ? raw.toString() : raw.toString(f.kind === 'x' ? 16 : 8).padStart(f.width, '0');
  };
  let out = '', last = '', starred = false;
  for (let at = 0; at < data.length; at += per) {
    const row = data.slice(at, at + per);
    if (row === last && row.length === per && !o.has('v')) { if (!starred) out += '*\n'; starred = true; continue; }
    last = row; starred = false;
    formats.forEach((f, k) => {
      const fields = per / f.size, pad = block - f.width * fields;
      let line = '', left = pad;
      for (let i = fields; i > 0; i--) { const next = Math.floor(pad * (i - 1) / fields), n = fields - i, cell = n * f.size < row.length ? value(f, row, n * f.size) : null; if (cell !== null || f.tail) line += (cell ?? '').padStart(f.width + left - next); left = next; }
      out += `${k ? ' '.repeat(address(0).length) : address(skip + at)}${line}${f.tail ? `  >${visible(row)}<` : ''}\n`;
    });
  }
  if (radix[0] !== 'n') out += `${address(skip + data.length)}\n`;
  ctx.out(out);
  return status;
}

const XXD = `Usage:
       xxd [options] [infile [outfile]]
    or
       xxd -r [-s [-]offset] [-c cols] [-ps] [infile [outfile]]
Options:
    -a          toggle autoskip: A single '*' replaces nul-lines. Default off.
    -b          binary digit dump (incompatible with -ps,-i). Default hex.
    -C          capitalize variable names in C include file style (-i).
    -c cols     format <cols> octets per line. Default 16 (-i: 12, -ps: 30).
    -E          show characters in EBCDIC. Default ASCII.
    -e          little-endian dump (incompatible with -ps,-i,-r).
    -g bytes    number of octets per group in normal output. Default 2 (-e: 4).
    -h          print this summary.
    -i          output in C include file style.
    -l len      stop after <len> octets.
    -n name     set the variable name used in C include output (-i).
    -o off      add <off> to the displayed file position.
    -ps         output in postscript plain hexdump style.
    -r          reverse operation: convert (or patch) hexdump into binary.
    -r -s off   revert with <off> added to file positions found in hexdump.
    -d          show offset in decimal instead of hex.
    -s [+][-]seek  start at <seek> bytes abs. (or +: rel.) infile offset.
    -u          use upper case hex letters.
    -R when     colorize the output; <when> can be 'always', 'auto' or 'never'. Default: 'auto'.
    -v          show version: "xxd 2023-10-25 by Juergen Weigert et al.".
`;
async function xxd(ctx: Ctx, args: string[]) {
  const flags = new Set<string>(), values = new Map<string, string>(), names: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i].replace(/^--(?=\w)/, '-');
    if (!arg.startsWith('-') || arg === '-') { names.push(arg); continue; }
    if (/^-(ps|p|plain|postscript)$/.test(arg)) { flags.add('p'); continue; }
    if (/^-(a|b|C|d|e|h|i|r|u|v|help|version|bits|include|revert)$/.test(arg)) { flags.add(({ help: 'h', version: 'v', bits: 'b', include: 'i', revert: 'r' } as Record<string, string>)[arg.slice(1)] ?? arg[1]); continue; }
    const m = /^-(cols|len|seek|[cglnosR])(.*)$/.exec(arg);
    if (m && (m[2] || i + 1 < args.length)) { values.set(({ cols: 'c', len: 'l', seek: 's' } as Record<string, string>)[m[1]] ?? m[1], m[2] || args[++i]); continue; }
    if (arg === '-E') throw unsupported(ctx, '-E');
    ctx.err(XXD); return 1;
  }
  if (flags.has('h')) { ctx.err(XXD); return 1; }
  if (flags.has('v')) { ctx.err('xxd 2023-10-25 by Juergen Weigert et al.\n'); return 0; }
  const integer = (key: string, fallback: number) => { const v = values.get(key); return v === undefined ? fallback : v.startsWith('0x') || v.startsWith('-0x') ? Number(v.replace('-', '')) * (v.startsWith('-') ? -1 : 1) : parseInt(v, 10) || 0; };
  let data: string;
  try { data = !names[0] || isStdin(names[0]) ? await ctx.in.all() : readFile(ctx, names[0]); } catch (error) { if (!(error instanceof FsError)) throw error; ctx.err(error.code === 'EISDIR' ? `xxd: ${error.message}\n` : `xxd: ${names[0]}: ${error.message}\n`); return 2; }
  const give = (text: string) => { if (names[1]) write(ctx, names[1], text); else ctx.out(text); return 0; };
  if (flags.has('r')) {
    let out = '';
    if (flags.has('p')) { const digits = data.replace(/[^0-9a-fA-F]/g, ''); for (let i = 0; i + 1 < digits.length; i += 2) out += String.fromCharCode(parseInt(digits.slice(i, i + 2), 16)); return give(unbin(out)); }
    const columns = integer('c', flags.has('b') ? 6 : 16);
    for (const line of data.split('\n')) {
      const m = /^\s*([0-9a-fA-F]+):\s?(.*)$/.exec(line);
      if (!m) continue;
      const at = parseInt(m[1], 16), body = m[2].split(/ {2}/)[0].replace(/\s/g, ''), bytes = (flags.has('b') ? body.match(/[01]{8}/g)?.map(b => parseInt(b, 2)) : body.match(/[0-9a-fA-F]{2}/g)?.map(b => parseInt(b, 16)))?.slice(0, columns) ?? [];
      if (at > out.length) out = out.padEnd(at, '\u0000');
      const text = String.fromCharCode(...bytes);
      out = out.slice(0, at) + text + out.slice(at + text.length);
    }
    return give(unbin(out));
  }
  data = bin(data);
  const seek = integer('s', 0), from = seek < 0 ? Math.max(0, data.length + seek) : seek;
  data = data.slice(from, values.has('l') ? from + integer('l', 0) : undefined);
  const byte = (n: number) => flags.has('u') ? hex(n, 2).toUpperCase() : hex(n, 2);
  if (flags.has('i')) {
    const columns = integer('c', 12), name = values.get('n') ?? (names[0] && !isStdin(names[0]) ? names[0].replace(/[^A-Za-z0-9]/g, '_').replace(/^(\d)/, '__$1') : ''), shown = flags.has('C') ? name.toUpperCase() : name;
    const rows: string[] = [];
    for (let i = 0; i < data.length; i += columns) rows.push(`  ${[...data.slice(i, i + columns)].map(c => `0x${byte(c.charCodeAt(0))}`).join(', ')}`);
    return give(`${shown ? `unsigned char ${shown}[] = {\n` : ''}${rows.join(',\n')}${rows.length ? '\n' : ''}${shown ? `};\nunsigned int ${shown}_${flags.has('C') ? 'LEN' : 'len'} = ${data.length};\n` : ''}`);
  }
  if (flags.has('p')) { const columns = integer('c', 30) || Infinity, rows: string[] = []; for (let i = 0; i < data.length; i += columns) rows.push([...data.slice(i, i + columns)].map(c => byte(c.charCodeAt(0))).join('')); return give(rows.map(row => `${row}\n`).join('')); }
  const binary = flags.has('b'), little = flags.has('e'), columns = integer('c', binary ? 6 : 16), group = integer('g', binary ? 1 : little ? 4 : 2) || columns, digits = binary ? 8 : 2;
  const wide = columns * digits + Math.ceil(columns / group) + (little ? 1 : 0), offset = integer('o', 0);
  let out = '', zeros = 0;
  for (let i = 0; i < data.length; i += columns) {
    const row = data.slice(i, i + columns);
    // -a: a run of rows of zeros shows its first, then a *.
    if (flags.has('a')) { zeros = /^\0+$/.test(row) && i + columns < data.length ? zeros + 1 : 0; if (zeros > 1) { if (zeros === 2) out += '*\n'; continue; } }
    let cells = '';
    for (let g = 0; g < columns; g += group) {
      const part = Array.from({ length: group }, (_, k) => { const c = row[g + k]; return c === undefined ? ' '.repeat(digits) : binary ? c.charCodeAt(0).toString(2).padStart(8, '0') : byte(c.charCodeAt(0)); });
      if (g < row.length || little) cells += `${(little ? part.reverse() : part).join('')} `;
    }
    const at = from + i + offset;
    out += `${flags.has('d') ? String(at).padStart(8, '0') : hex(at, 8)}: ${cells.padEnd(wide)} ${visible(row)}\n`;
  }
  return give(out);
}

// Checksums
const digest = (title: string, fn: (data: string) => string) => async (ctx: Ctx, args: string[]) => {
  const o = options(ctx, args, ['b|binary', 't|text', 'c|check', 'tag', 'z|zero', 'ignore-missing', 'quiet', 'status', 'strict', 'w|warn'], { usage: '[OPTION]... [FILE]...', does: `${title} の値を出すか、-c で、前に出した値と合うか確かめます。` });
  const length = fn('').length, names = o.rest.length ? o.rest : ['-'];
  let status = 0;
  if (!o.has('c')) {
    for (const key of ['ignore-missing', 'quiet', 'status', 'strict', 'warn'] as const) if (o.has(key === 'warn' ? 'w' : key)) throw bad(ctx, `the --${key} option is meaningful only when verifying checksums`);
    for (const name of names) {
      const text = await load(ctx, name);
      if (text === null) { status = 1; continue; }
      const sum = fn(bin(text));
      ctx.out(`${o.has('tag') ? `${title} (${name}) = ${sum}` : `${sum} ${o.has('b') ? '*' : ' '}${name}`}${o.has('z') ? '\u0000' : '\n'}`);
    }
    return status;
  }
  for (const list of names) {
    const text = await load(ctx, list);
    if (text === null) { status = 1; continue; }
    const shown = isStdin(list) ? "'standard input'" : shownName(list);
    let good = 0, matched = 0, wrong = 0, failed = 0, unread = 0;
    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      if (line === '' && i === lines.length - 1) break;
      if (line.startsWith('#')) continue;
      const m = new RegExp(`^\\s*([0-9a-fA-F]{${length}})  ?\\*?(.+)$`).exec(line) ?? new RegExp(`^${title} \\((.+)\\) = ([0-9a-fA-F]{${length}})$`).exec(line)?.map((part, k, all) => k === 1 ? all[2] : k === 2 ? all[1] : part);
      if (!m) { wrong++; if (o.has('w')) ctx.fail(`${shown}: ${i + 1}: improperly formatted ${title} checksum line`); continue; }
      good++;
      const [, sum, name] = m;
      let data: string;
      try { data = isStdin(name) ? await ctx.in.all() : readFile(ctx, name); } catch (error) {
        if (!(error instanceof FsError)) throw error;
        if (o.has('ignore-missing') && error.code === 'ENOENT') continue;
        ctx.fail(`${shownName(name)}: ${error.message}`);
        if (!o.has('status')) ctx.out(`${name}: FAILED open or read\n`);
        unread++; continue;
      }
      if (fn(bin(data)) === sum.toLowerCase()) { matched++; if (!o.has('quiet') && !o.has('status')) ctx.out(`${name}: OK\n`); } else { failed++; if (!o.has('status')) ctx.out(`${name}: FAILED\n`); }
    }
    const warn = (n: number, one: string, many: string) => { if (n && !o.has('status')) ctx.fail(`WARNING: ${n} ${n === 1 ? one : many}`); };
    if (!good) { ctx.fail(`${shown}: no properly formatted checksum lines found`); status = 1; continue; }
    warn(wrong, 'line is improperly formatted', 'lines are improperly formatted');
    warn(unread, 'listed file could not be read', 'listed files could not be read');
    warn(failed, 'computed checksum did NOT match', 'computed checksums did NOT match');
    if (o.has('ignore-missing') && !matched && !failed) ctx.fail(`${shown}: no file was verified`);
    if (unread || failed || (!matched && o.has('ignore-missing')) || (o.has('strict') && wrong)) status = 1;
  }
  return status;
};
const ALGORITHMS: Record<string, [string, (data: string) => string]> = { md5: ['MD5', md5], sha1: ['SHA1', sha1], sha224: ['SHA224', sha224], sha256: ['SHA256', sha256], sha384: ['SHA384', sha384], sha512: ['SHA512', sha512] };
async function cksum(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['a|algorithm=', 'untagged', 'tag', '!c|check', '!l|length=', '!raw', '!base64', '!z|zero', '!debug'], { usage: '[OPTION]... [FILE]...', does: 'CRC の値と、バイト数を出します。' });
  const chosen = o.get('a'), algorithm = chosen === undefined ? null : ALGORITHMS[chosen];
  if (chosen !== undefined && !algorithm && !['crc', 'bsd'].includes(chosen)) throw unsupported(ctx, `-a ${chosen}`);
  let status = 0;
  for (const name of o.rest.length ? o.rest : ['-']) {
    const text = await load(ctx, name);
    if (text === null) { status = 1; continue; }
    const data = bin(text), label = o.rest.length ? ` ${name}` : '';
    if (algorithm) ctx.out(o.has('untagged') ? `${algorithm[1](data)}  ${name}\n` : `${algorithm[0]} (${name}) = ${algorithm[1](data)}\n`);
    else if (chosen === 'bsd') ctx.out(`${String(bsdSum(data)).padStart(5, '0')} ${String(Math.ceil(data.length / 1024)).padStart(5)}${label}\n`); else ctx.out(`${crc(data)} ${data.length}${label}\n`);
  }
  return status;
}
async function sum(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['r', '!s|sysv'], { usage: '[OPTION]... [FILE]...', does: '16ビットの検査の値と、1024バイトのかたまりの数を出します。' });
  let status = 0;
  for (const name of o.rest.length ? o.rest : ['-']) { const text = await load(ctx, name); if (text === null) { status = 1; continue; } const data = bin(text); ctx.out(`${String(bsdSum(data)).padStart(5, '0')} ${String(Math.ceil(data.length / 1024)).padStart(5)}${o.rest.length ? ` ${name}` : ''}\n`); }
  return status;
}

async function base64(ctx: Ctx, args: string[]) {
  const o = options(ctx, args, ['d|decode', 'i|ignore-garbage', 'w|wrap='], { usage: '[OPTION]... [FILE]', does: 'バイトの並びを、64種の文字で書き表します。-d で元に戻します。' });
  if (o.rest.length > 1) throw bad(ctx, `extra operand ‘${o.rest[1]}’`);
  const wrap = o.get('w') ?? '76';
  if (!/^\d+$/.test(wrap)) throw plain(ctx, `invalid wrap size: ‘${wrap}’`);
  const text = await load(ctx, o.rest[0] ?? '-', (name, why) => why === 'Is a directory' ? `read error: ${why}` : `${shownName(name)}: ${why}`);
  if (text === null) return 1;
  if (!o.has('d')) { const coded = btoa(bin(text)); ctx.out(wrap === '0' ? coded : (coded.match(new RegExp(`.{1,${wrap}}`, 'g')) ?? []).map(line => `${line}\n`).join('')); return 0; }
  let coded = o.has('i') ? text.replace(/[^A-Za-z0-9+/=]/g, '') : text.replace(/\n/g, '');
  const fine = /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?/.exec(coded)![0], broken = fine !== coded;
  // What comes before the fault is still written, as far as whole bytes go.
  if (broken) coded = fine + (/^[A-Za-z0-9+/]{2,3}/.exec(coded.slice(fine.length))?.[0] ?? '');
  ctx.out(unbin(atob(coded)));
  return broken ? ctx.fail('invalid input') : 0;
}

async function iconv(ctx: Ctx, args: string[]) {
  const tail = 'Try `iconv --help\' or `iconv --usage\' for more information.\n';
  const o = options(ctx, args, ['f|from-code=', 't|to-code=', 'l|list', 'c', 'o|output=', 's|silent', 'verbose'], { usage: '[OPTION...] [FILE...]', does: '文字コードを変えます。', version: 'GNU libc) 2.39|2.34', status: 64, tail });
  if (o.has('l')) { ctx.out(charsetNames.map(names => `${names.map(name => `${name}//`).join(ctx.outTty ? ' ' : '\n')}\n`).join('')); if (ctx.outTty) ctx.err('（練習用の環境で使えるのは、これだけです。本物は、1000以上の名前を知っています）\n'); return 0; }
  const plainName = (name: string) => name.replace(/\/\/.*$/, ''), from = o.get('f') ?? 'UTF-8', to = o.get('t') ?? 'UTF-8';
  const reader = () => charset(plainName(from) || 'UTF-8'), writer = charset(plainName(to) || 'UTF-8');
  if (!reader() || !writer) {
    ctx.err(`iconv: ${!reader() && !writer ? `conversions from \`${from}' and to \`${to}' are not supported` : !writer ? `conversion to \`${to}' is not supported` : `conversion from \`${from}' is not supported`}\n${tail}`);
    return 1;
  }
  const mode = /\/\/(?:.*,)?TRANSLIT/i.test(to) ? 'translit' : o.has('c') || /IGNORE/i.test(to) ? 'ignore' : '';
  let out = writer.start ?? '', status = 0;
  for (const name of o.rest.length ? o.rest : ['-']) {
    let data: string;
    try { data = bin(isStdin(name) ? await ctx.in.all() : readFile(ctx, name)); } catch (error) { if (!(error instanceof FsError)) throw error; ctx.err(error.code === 'EISDIR' ? `iconv: error while reading the input: ${error.message}\n` : `iconv: cannot open input file \`${name}': ${error.message}\n`); status = 1; continue; }
    const decoder = reader()!;
    let stuck = -1, skipped = -1;
    for (let at = 0; at < data.length;) {
      const unit = decoder.decode(data, at);
      if (!unit) { if (mode === 'ignore') { skipped = at; at++; continue; } stuck = at; break; }
      if (unit.char) {
        const bytes = mode === 'translit' ? transliterate(unit.char, writer.encode) ?? '?' : writer.encode(unit.char);
        if (bytes === null) { if (mode === 'ignore') skipped = at; else { stuck = at; break; } } else out += bytes;
      }
      at += unit.length;
    }
    if (stuck >= 0) { ctx.out(unbin(out)); ctx.err(`iconv: ${plainName(from).toUpperCase().startsWith('UTF-8') && data.length - stuck < 3 && data.charCodeAt(stuck) >= 0xc2 ? 'incomplete character or shift sequence at end of buffer' : `illegal input sequence at position ${stuck}`}\n`); return 1; }
    if (skipped >= 0 && !o.has('c')) {
      status = 1; ctx.out(unbin(out)); out = ''; ctx.err(`iconv: illegal input sequence at position ${data.length}\n`); }
  }
  out += writer.end?.() ?? '';
  if (o.has('o')) write(ctx, o.get('o')!, unbin(out)); else ctx.out(unbin(out));
  return status;
}

textPrograms({
  hexdump, hd: hexdump, od, xxd, cksum, sum, base64, iconv,
  md5sum: digest('MD5', md5), sha1sum: digest('SHA1', sha1), sha224sum: digest('SHA224', sha224), sha256sum: digest('SHA256', sha256), sha384sum: digest('SHA384', sha384), sha512sum: digest('SHA512', sha512),
});
