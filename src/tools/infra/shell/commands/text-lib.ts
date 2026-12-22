// What the text commands share: GNU-style options, reading files with each command's own error words, and text as bytes.
// A file that is not UTF-8 (iconv makes them) is kept with each byte as one character U+0080–U+00FF; see `isRaw`.
import { Input, programs, Usage, type CommandFn, type Ctx } from '../shell.ts';
import { byteLength, FsError, isRaw } from '../vfs.ts';
export { byteLength, isRaw };

// Options
// Each is written 'n|number' (a flag), 'n|lines=' (takes a value) or 'color=?' (may take one, after =); its key is the first
// name. '!z|zero-terminated' is one the real command has and this one does not.
export interface Options { has(key: string): boolean; get(key: string): string | undefined; list: [string, string][]; rest: string[] }
export interface About {
  // Shown by --help and --version ("GNU grep) 3.11|3.6": Ubuntu's, then AlmaLinux's).
  usage: string; does: string;
  version?: string; status?: number; tail?: string;
  // -5 as a number (key 'digits'); options stop at the first operand.
  digits?: boolean; first?: boolean;
  // What each option does, by its key, for --help.
  words?: Record<string, string>;
}
export const unsupported = (ctx: Ctx, option: string) => new Usage(`${ctx.name}: ${option}: このオプションは練習用の環境では使えません\n`, 2);
export function options(ctx: Ctx, args: string[], specs: readonly string[], about: About): Options {
  const short = new Map<string, { key: string; value: '' | '=' | '=?'; no: boolean }>(), long = new Map<string, { key: string; value: '' | '=' | '=?'; no: boolean }>();
  for (const spec of specs) {
    const m = /^(!?)(.*?)(=\??)?$/.exec(spec)!;
    const names = m[2].split('|');
    const entry = { key: names[0], value: (m[3] ?? '') as '' | '=' | '=?', no: m[1] === '!' };
    for (const name of names) (name.length === 1 ? short : long).set(name, entry);
  }
  const tail = about.tail ?? `Try '${ctx.name} --help' for more information.\n`, status = about.status ?? 1;
  const bad = (message: string) => new Usage(`${ctx.name}: ${message}\n${tail}`, status);
  const list: [string, string][] = [], rest: string[] = [];
  const [ubuntu, rhel = ''] = (about.version ?? 'GNU coreutils) 9.4|8.32').split('|'), edition = ctx.m.distro === 'ubuntu' || !rhel ? ubuntu : ubuntu.replace(/[\d.]+$/, rhel);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') { rest.push(...args.slice(i + 1)); break; }
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('='), name = arg.slice(2, eq < 0 ? undefined : eq);
      if (name === 'help') { throw new Shown(help(ctx, specs, about)); }
      if (name === 'version') { throw new Shown(`${ctx.name} (${edition}\n`); }
      const hits = long.has(name) ? [name] : [...long.keys()].filter(other => other.startsWith(name));
      if (!hits.length) throw bad(`unrecognized option '--${name}'`);
      if (new Set(hits.map(hit => long.get(hit)!.key)).size > 1) throw bad(`option '--${name}' is ambiguous; possibilities:${hits.map(hit => ` '--${hit}'`).join('')}`);
      const entry = long.get(hits[0])!;
      if (entry.no) throw unsupported(ctx, `--${hits[0]}`);
      if (entry.value === '' && eq >= 0) throw bad(`option '--${hits[0]}' doesn't allow an argument`);
      if (entry.value === '=' && eq < 0 && i + 1 >= args.length) throw bad(`option '--${hits[0]}' requires an argument`);
      list.push([entry.key, eq >= 0 ? arg.slice(eq + 1) : entry.value === '=' ? args[++i] : '']);
      continue;
    }
    if (arg.length > 1 && arg.startsWith('-')) {
      if (about.digits && /^-\d+$/.test(arg)) { list.push(['digits', arg.slice(1)]); continue; }
      for (let j = 1; j < arg.length; j++) {
        const c = arg[j];
        if (about.digits && /\d/.test(c)) { const n = /^\d+/.exec(arg.slice(j))![0]; list.push(['digits', n]); j += n.length - 1; continue; }
        const entry = short.get(c);
        if (!entry) throw bad(`invalid option -- '${c}'`);
        if (entry.no) throw unsupported(ctx, `-${c}`);
        if (entry.value === '') { list.push([entry.key, '']); continue; }
        if (entry.value === '=?') { list.push([entry.key, arg.slice(j + 1)]); break; }
        if (j + 1 < arg.length) list.push([entry.key, arg.slice(j + 1)]);
        else if (i + 1 < args.length) list.push([entry.key, args[++i]]);
        else throw bad(`option requires an argument -- '${c}'`);
        break;
      }
      continue;
    }
    rest.push(arg);
    if (about.first) { rest.push(...args.slice(i + 1)); break; }
  }
  return { list, rest, has: key => list.some(([k]) => k === key), get: key => list.findLast(([k]) => k === key)?.[1] };
}
// Ends a command after printing something it was asked for (--help, --version).
export class Shown extends Error {}
function help(ctx: Ctx, specs: readonly string[], about: About): string {
  const shown = specs.filter(spec => !spec.startsWith('!')).map(spec => {
    const m = /^(.*?)(=\??)?$/.exec(spec)!, names = m[1].split('|');
    const left = `  ${names.map(name => name.length === 1 ? `-${name}` : `--${name}`).join(', ')}${m[2] === '=' ? ' 値' : m[2] ? '[=値]' : ''}`, does = about.words?.[names[0]];
    return does ? left.length < 27 ? `${left.padEnd(left.includes('値') ? 27 : 28)}${does}` : `${left}\n${' '.repeat(28)}${does}` : left;
  });
  return `Usage: ${ctx.name} ${about.usage}\n${about.does}\n\nこの練習用の環境で使えるオプション（くわしい説明は man で読めます）:\n${shown.join('\n')}\n`;
}
export const bad = (ctx: Ctx, message: string, status = 1) => new Usage(`${ctx.name}: ${message}\nTry '${ctx.name} --help' for more information.\n`, status);
export const plain = (ctx: Ctx, message: string, status = 1) => new Usage(`${ctx.name}: ${message}\n`, status);

// Registers text commands: what is not UTF-8 shows on the terminal as � signs, and --help ends a command.
export function textPrograms(table: Record<string, CommandFn>) {
  programs(Object.fromEntries(Object.entries(table).map(([name, fn]): [string, CommandFn] => [name, async (ctx, args) => {
    const shown: Ctx = ctx.outTty ? { ...ctx, out: text => ctx.out(isRaw(text) ? new TextDecoder().decode(toBytes(text)) : text) } : ctx;
    try { return await fn(shown, [...args]); } catch (error) { if (error instanceof Shown) { ctx.out(error.message); return 0; } throw error; }
  }])));
}

// Reading
// A file name in an error, in quotes when it holds what the shell would not leave alone.
export const shownName = (name: string) => name !== '' && !/[\s!"$&'()*;<=>?[\\\]^`{|}]|^[~#]/.test(name) ? name : name.includes("'") && !/["$`\\!]/.test(name) ? `"${name}"` : `'${name.replace(/'/g, "'\\''")}'`;
export const isStdin = (name: string) => name === '-' || name === '/dev/stdin';
export function readFile(ctx: Ctx, name: string): string {
  const { node } = ctx.m.fs.resolve(name, ctx.sh.cred, ctx.sh.cwd);
  if (node.type !== 'c') {
    const text = ctx.m.fs.read(name, ctx.sh.cred, ctx.sh.cwd);
    // A program's file is only a mark here; its name and length make it differ from the others.
    return node.bin ? `${text}${node.bin}\u0000`.padEnd(ctx.m.fs.sizeOf(node), '\u0000') : text;
  }
  const device = ctx.sh.device(node, name);
  return device instanceof Input && !device.tty ? device.text : '';
}
// A file's text (or standard input's, for -), or null after saying why it cannot be read.
export async function load(ctx: Ctx, name: string, say: (name: string, why: string) => string = (n, why) => `${shownName(n)}: ${why}`): Promise<string | null> {
  if (isStdin(name)) return ctx.in.all();
  try { return readFile(ctx, name); } catch (error) {
    if (!(error instanceof FsError)) throw error;
    ctx.fail(say(name, error.message));
    return null;
  }
}
// The usual words of head, tail and others: one for a file that does not open, one for a directory, which opens but does not read.
export const cannotOpen = (name: string, why: string) => why === 'Is a directory' ? `error reading '${name}': ${why}` : `cannot open '${name}' for reading: ${why}`;
// The files named, one text; `status` says whether one failed.
export async function loadAll(ctx: Ctx, names: string[], say?: (name: string, why: string) => string): Promise<{ text: string; status: number }> {
  let text = '', status = 0;
  for (const name of names.length ? names : ['-']) { const one = await load(ctx, name, say); if (one === null) status = 1; else text += one; }
  return { text, status };
}
export const write = (ctx: Ctx, name: string, data: string, append = false) => { ctx.m.fs.write(name, data, ctx.sh.cred, ctx.sh.cwd, { append, mode: 0o666 & ~ctx.sh.umask }); };

// Lines without their ends; a last line that has none still counts.
export function linesOf(text: string, end = '\n'): string[] {
  if (text === '') return [];
  const lines = text.split(end);
  if (lines[lines.length - 1] === '') lines.pop();
  return lines;
}

// Bytes: a string whose characters are bytes (0–255), and back. Bytes that are not UTF-8 stay as they are.
const encoder = new TextEncoder();
export function toBytes(text: string): Uint8Array {
  if (!isRaw(text)) return encoder.encode(text);
  return Uint8Array.from(text, c => c.charCodeAt(0));
}
export function bin(text: string): string {
  if (!/[^\u0000-\u007f]/.test(text) || isRaw(text)) return text;
  const bytes = encoder.encode(text);
  let out = '';
  for (let i = 0; i < bytes.length; i += 8192) out += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return out;
}
export function unbin(data: string): string {
  if (!/[^\u0000-\u007f]/.test(data)) return data;
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(Uint8Array.from(data, c => c.charCodeAt(0))); } catch { return data; }
}

// Columns a character takes on a terminal.
export const charWidth = (c: string) => /[\u0000-\u001f\u007f-\u009f\p{Mn}\u200b]/u.test(c) ? 0 : /[\u1100-\u115f\u2e80-\u303e\u3041-\u33ff\u3400-\u4dbf\u4e00-\u9fff\ua000-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6\u{1f300}-\u{1faff}\u{20000}-\u{3fffd}]/u.test(c) ? 2 : 1;
export const textWidth = (text: string) => { let n = 0; for (const c of text) n += charWidth(c); return n; };

// 10, 1K, 2MB: a count with a unit.
const UNITS: Record<string, number> = { '': 1, b: 512, kB: 1000, K: 1024, KiB: 1024, k: 1024, MB: 1000 ** 2, M: 1024 ** 2, MiB: 1024 ** 2, m: 1024 ** 2, GB: 1000 ** 3, G: 1024 ** 3, GiB: 1024 ** 3 };
export function count(text: string): number | null {
  const m = /^(\d+)([a-zA-Z]*)$/.exec(text);
  return m && m[2] in UNITS ? Number(m[1]) * UNITS[m[2]] : null;
}

// Whether the locale is a C one, where ranges in patterns know ASCII letters only.
export const inC = (ctx: Ctx) => /^(C|POSIX)?(\.|$)/.test(ctx.sh.env('LC_ALL') || ctx.sh.env('LC_COLLATE') || ctx.sh.env('LANG') || '');
