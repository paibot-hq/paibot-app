// Options as getopt_long(3) reads them, with its messages, for the commands about users and processes.
import type { Ctx } from '../shell.ts';

export interface Given { list: [string, string][]; rest: string[]; error?: string }
// `spec` as in getopt(3): "ab:c" (b takes a value). `long`: a long name and the letter it stands for; a name ending in = takes a
// value (only needed when its letter is not in `spec`), in =? may take one.
export function getopt(args: readonly string[], spec: string, long: Record<string, string> = {}, { first = false } = {}): Given {
  const list: [string, string][] = [], rest: string[] = [];
  const takes = (letter: string) => { const at = spec.indexOf(letter); return at >= 0 && spec[at + 1] === ':'; };
  const names = Object.keys(long).map(name => ({ name: name.replace(/=\??$/, ''), key: long[name], value: name.endsWith('=?') ? '?' : name.endsWith('=') || takes(long[name]) ? '=' : '' }));
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') { rest.push(...args.slice(i + 1)); break; }
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('='), name = arg.slice(2, eq < 0 ? undefined : eq);
      const exact = names.filter(entry => entry.name === name), hits = exact.length ? exact : names.filter(entry => entry.name.startsWith(name));
      if (!hits.length) return { list, rest, error: `unrecognized option '--${name}'` };
      if (new Set(hits.map(hit => hit.key)).size > 1) return { list, rest, error: `option '--${name}' is ambiguous; possibilities:${hits.map(hit => ` '--${hit.name}'`).join('')}` };
      const [hit] = hits;
      if (!hit.value && eq >= 0) return { list, rest, error: `option '--${hit.name}' doesn't allow an argument` };
      if (hit.value === '=' && eq < 0 && i + 1 >= args.length) return { list, rest, error: `option '--${hit.name}' requires an argument` };
      list.push([hit.key, eq >= 0 ? arg.slice(eq + 1) : hit.value === '=' ? args[++i] : '']);
      continue;
    }
    if (arg.length < 2 || arg[0] !== '-') { rest.push(arg); if (first) { rest.push(...args.slice(i + 1)); break; } continue; }
    for (let j = 1; j < arg.length; j++) {
      const letter = arg[j];
      if (letter === ':' || !spec.includes(letter)) return { list, rest, error: `invalid option -- '${letter}'` };
      if (!takes(letter)) { list.push([letter, '']); continue; }
      if (j + 1 < arg.length) list.push([letter, arg.slice(j + 1)]);
      else if (i + 1 < args.length) list.push([letter, args[++i]]);
      else return { list, rest, error: `option requires an argument -- '${letter}'` };
      break;
    }
  }
  return { list, rest };
}
// For what the real command has and this one does not.
export function absent(ctx: Ctx, option: string): number {
  ctx.err(`${ctx.name}: ${option.length === 1 ? '-' : ''}${option}: このオプションは練習用の環境では使えません\n`);
  return 2;
}
