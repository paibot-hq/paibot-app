// zgrep, zdiff, zcmp, zless and the like (and those of bzip2 and xz): the usual commands on what a compressed file holds.
import { expand, type Format } from './archive.ts';
import { Input, PROGRAMS, programs, type Ctx } from '../shell.ts';
import { FsError, ROOT } from '../vfs.ts';
import { only } from '../world.ts';

const FAMILIES = { z: 'gzip', bz: 'bzip2', xz: 'xz' } as const;
type Family = keyof typeof FAMILIES;
const self = (ctx: Ctx) => `/usr/bin/${ctx.name}`;
// What a file holds, whichever way it is compressed; as it is when it is not. Null after saying why it cannot be read.
function contents(ctx: Ctx, family: Family, name: string): string | null {
  const { m: { fs }, sh } = ctx, path = family === 'z' && !fs.has(name, sh.cred, sh.cwd) && !/\.(gz|z|Z|tgz)$/.test(name) ? `${name}.gz` : name;
  try { return opened(fs.read(path, sh.cred, sh.cwd)); } catch (error) {
    if (!(error instanceof FsError)) throw error;
    if (error.code === 'EISDIR' && family === 'z') return '';
    if (error.code === 'EISDIR') ctx.err(family === 'bz' ? `bzip2: Input file ${path} is a directory.\n` : `xz: ${path}: Is a directory, skipping\n`);
    else ctx.err(family === 'bz' ? `bzip2: Can't open input file ${path}: ${error.message}.\n` : `${FAMILIES[family]}: ${path}: ${error.message}\n`);
    return null;
  }
}
const opened = (data: string): string => { for (const format of ['gzip', 'bzip2', 'xz'] satisfies Format[]) { const out = expand(format, data); if (typeof out === 'object') return out.data; } return data; };
const input = async (ctx: Ctx) => opened(await ctx.in.all());
const run = (ctx: Ctx, name: string, args: string[], stdin: string, out = ctx.out) => PROGRAMS.get(name)!({ ...ctx, name, in: new Input(stdin), out }, args);

const WITH_VALUE = /^-[ABCDdefm]$|^--(after-context|before-context|context|regexp|file|max-count|label|binary-files|include|exclude)$/;
const grepOf = (family: Family, kind: '' | '-E' | '-F') => async (ctx: Ctx, args: string[]): Promise<number> => {
  const options: string[] = kind ? [kind] : [], files: string[] = [];
  let pattern: string | null = null, given = false, names: boolean | null = null, listing = false;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--help') { ctx.out(`Usage: ${self(ctx)} [OPTION]... [-e] PATTERN [FILE]...\nLook for instances of PATTERN in the input FILEs, using their\nuncompressed contents if they are compressed.\n\nOPTIONs are the same as for 'grep'.\n`); return 0; }
    if (arg === '--version' || arg === '-V') { ctx.out(family === 'z' ? `${ctx.name} (gzip) 1.12\n` : family === 'xz' ? 'xzgrep (XZ Utils) 5.4.5\n' : 'grep (GNU grep) 3.11\n'); return 0; }
    if (arg === '--') { files.push(...args.slice(i + 1)); break; }
    if (arg === '-' || !arg.startsWith('-')) { files.push(arg); continue; }
    const bad = /^--(recursive|dereference-recursive|directories|null-data|devices)|^-[a-zA-Z]*?[rRzZ]/.exec(arg);
    if (bad && !WITH_VALUE.test(arg)) { ctx.err(`${self(ctx)}: ${arg}: option not supported\n`); return 2; }
    if (/^-[a-zA-Z]*[ef]/.test(arg) && !arg.startsWith('--')) given = true;
    if (/^--(regexp|file)/.test(arg)) given = true;
    if (/^-[a-zA-Z]*h/.test(arg) || arg === '--no-filename') names = false;
    if (/^-[a-zA-Z]*H/.test(arg) || arg === '--with-filename') names = true;
    if (/^-[a-zA-Z]*[lL]/.test(arg) && !arg.startsWith('--') || /^--files-with/.test(arg)) listing = true;
    options.push(arg);
    if ((WITH_VALUE.test(arg) || /^-[a-zA-Z]+[ABCDdefm]$/.test(arg)) && i + 1 < args.length) options.push(args[++i]);
  }
  if (!given) {
    if (!files.length) { ctx.err(`${self(ctx)}: ${family === 'z' ? '188: 1: ' : ''}missing pattern; try \`${self(ctx)} --help' for help\n`); return 2; }
    pattern = files.shift()!;
  }
  const words = [...options, ...(pattern === null ? [] : ['-e', pattern])];
  if (!files.length) return await run(ctx, 'grep', words, await input(ctx)) ?? 0;
  let status = 1;
  for (const file of files) {
    const text = file === '-' ? await input(ctx) : contents(ctx, family, file);
    if (text === null) { status = family === 'bz' ? 1 : 2; continue; }
    const one = await run(ctx, 'grep', [...words, ...(names ?? files.length > 1 ? ['-H'] : []), ...(listing || (names ?? files.length > 1) ? [`--label=${file === '-' ? '(standard input)' : file}`] : [])], text) ?? 0;
    if (one > 1 || (one === 0 && status === 1)) status = one;
  }
  return status;
};
// Both sides opened, then diff or cmp, which sees them as files of the shell's.
const compareOf = (family: Family, program: 'diff' | 'cmp') => async (ctx: Ctx, args: string[]): Promise<number> => {
  const { fs } = ctx.m, options = args.filter(arg => arg.startsWith('-') && arg !== '-'), files = args.filter(arg => !arg.startsWith('-') || arg === '-');
  if (files.length < 1 || files.length > 2) { ctx.err(files.length === 0 ? `${self(ctx)}: missing operand\n` : `${self(ctx)}: invalid number of operands; try \`${self(ctx)} --help' for help\n`); return 2; }
  if (files.length === 1) files.push(files[0].replace(/\.(gz|[zZ]|bz2|xz|lzma)$/, '').replace(/\.t([bx]?)[gz]\w*$/, '.tar'));
  const texts: string[] = [];
  for (const file of files) {
    if (file !== '-' && !/\.(gz|[zZ]|tgz|bz2|tbz2?|xz|txz)$/.test(file) && !fs.has(file, ctx.sh.cred, ctx.sh.cwd)) { ctx.err(`${program}: ${file}: No such file or directory\n`); return 2; }
    const text = file === '-' ? await input(ctx) : contents(ctx, family, file);
    if (text === null) return 2;
    texts.push(text);
  }
  const held = `/tmp/.${ctx.name}`;
  ctx.m.put(held, texts[0], { mode: 0o644 });
  try { return await run(ctx, program, [...options, held, '-'], texts[1], text => ctx.out(text.replaceAll(held, '/dev/fd/5'))) ?? 0; } finally { fs.unlink(held, ROOT); }
};
const pagerOf = (family: Family, program: 'less' | 'more') => async (ctx: Ctx, args: string[]): Promise<number> => {
  const files = args.filter(arg => !arg.startsWith('-')), texts = files.map(file => contents(ctx, family, file));
  if (texts.includes(null)) return 1;
  return await run(ctx, program, args.filter(arg => arg.startsWith('-')), files.length ? texts.join('') : await input(ctx)) ?? 0;
};
for (const family of ['z', 'bz', 'xz'] satisfies Family[]) {
  programs({
    [`${family}grep`]: grepOf(family, ''), [`${family}egrep`]: grepOf(family, '-E'), [`${family}fgrep`]: grepOf(family, '-F'),
    [`${family}diff`]: compareOf(family, 'diff'), [`${family}cmp`]: compareOf(family, 'cmp'), [`${family}less`]: pagerOf(family, 'less'), [`${family}more`]: pagerOf(family, 'more'),
  });
}
only('ubuntu', 'bzegrep', 'bzfgrep');
