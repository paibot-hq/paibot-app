// Tab on the command line: command names at the start of a command, otherwise file names.
import { BUILTINS, type Shell } from './shell.ts';

const special = /[ \\'"$&;|<>()*?[\]#~!`{}]/g;
// The line with what Tab adds, and the candidates when there are several.
export function complete(sh: Shell, line: string): { line: string; choices: string[] } {
  const start = /(?:[^\s\\;|&<>()]|\\.)*$/.exec(line)!.index;
  const word = line.slice(start).replace(/\\(.)/g, '$1');
  const before = line.slice(0, start);
  const first = /(^|[;|&(]|\b(?:sudo|then|do|else|time|nohup|exec|man|which|type))\s*$/.test(before) && !/[<>]\s*$/.test(before);
  let names: string[];
  if (first && !word.includes('/')) {
    const found = new Set<string>([...BUILTINS.keys(), ...sh.aliases.keys(), ...sh.functions.keys()].filter(name => name.startsWith(word) && /^[a-z]/i.test(name)));
    for (const dir of (sh.get('PATH') ?? '').split(':')) { const node = sh.m.fs.has(dir, sh.cred); if (node?.type === 'd') for (const name of sh.m.fs.list(node)) if (name.startsWith(word)) found.add(name); }
    names = [...found].sort().map(name => `${name} `);
  } else {
    const at = word.lastIndexOf('/');
    const dir = word.slice(0, at + 1), base = word.slice(at + 1);
    const node = sh.m.fs.has((dir.startsWith('~/') ? (sh.get('HOME') ?? '') + dir.slice(1) : dir) || '.', sh.cred, sh.cwd);
    if (node?.type !== 'd' || !sh.m.fs.can(node, 4, sh.cred)) return { line, choices: [] };
    const onlyDirs = /(^|[;|&]\s*)(cd|rmdir|pushd)\s+$/.test(before);
    names = sh.m.fs.list(node).filter(name => name.startsWith(base) && (base.startsWith('.') || !name.startsWith('.')))
      .map(name => ({ name, dir: sh.m.fs.has(name, sh.cred, sh.m.fs.resolve((dir.startsWith('~/') ? (sh.get('HOME') ?? '') + dir.slice(1) : dir) || '.', sh.cred, sh.cwd).path)?.type === 'd' }))
      .filter(entry => entry.dir || !onlyDirs).map(entry => `${dir}${entry.name}${entry.dir ? '/' : ' '}`);
  }
  if (!names.length) return { line, choices: [] };
  let common = names[0];
  for (const name of names) while (!name.startsWith(common)) common = common.slice(0, -1);
  const quoted = common.replace(/( ?)$/, (_, space: string) => names.length === 1 ? space : '').trimEnd().replace(/^~\//, '\u0000').replace(special, '\\$&').replace('\u0000', '~/') + (names.length === 1 && common.endsWith(' ') ? ' ' : '');
  return { line: common.length > word.length || names.length === 1 ? before + quoted : line, choices: names.length > 1 ? names.map(name => name.trim().replace(/^.*\/(?=.)/, '')) : [] };
}
