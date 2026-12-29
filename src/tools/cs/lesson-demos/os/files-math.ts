// The runs of the files demos (./files.tsx): a path walked one name at a time (walk), and what the nightly backups can bring back.

export interface Entry { path: string; name: string; depth: number; folder: boolean }
const entry = (path: string): Entry => {
  const names = path.split('/').filter(Boolean), folder = path.endsWith('/');
  return { path: '/' + names.join('/'), name: names.length ? names.at(-1)! : '/', depth: names.length, folder };
};
// A folder ends with a slash; each stands right after its folder, as the tree is drawn.
export const TREE: readonly Entry[] = ['/', '/home/', '/home/hana/', '/home/hana/ai/', '/home/hana/ai/train.py', '/home/hana/ai/data/', '/home/hana/ai/data/train.csv', '/home/hana/photo/', '/home/hana/photo/cat.png', '/home/ken/'].map(entry);
export const PLACES = ['/home/hana/ai', '/home/hana', '/home/ken'] as const;
export const PATHS = ['data/train.csv', '../photo/cat.png', '/home/hana/ai/data/train.csv'] as const;

export interface WalkState { at: string; part: number | null; result: 'going' | 'found' | 'missing' }
export const partsOf = (path: string) => [...(path.startsWith('/') ? ['/'] : []), ...path.split('/').filter(Boolean)];
export function walkPath(from: string, path: string, tree: readonly Entry[] = TREE): WalkState[] {
  const parts = partsOf(path), states: WalkState[] = [{ at: from, part: null, result: 'going' }];
  let at = from;
  for (const [part, name] of parts.entries()) {
    const next = name === '/' ? '/' : name === '.' ? at : name === '..' ? at.slice(0, at.lastIndexOf('/')) || '/' : `${at === '/' ? '' : at}/${name}`;
    const there = tree.find(e => e.path === next);
    if (!there) { states.push({ at, part, result: 'missing' }); break; }
    at = next;
    states.push({ at, part, result: part === parts.length - 1 ? 'found' : 'going' });
  }
  return states;
}

export type Method = 'differential' | 'incremental';
// A full backup on Sunday night (night 0), then one each night; every day changes `DAILY` of files that no other day of the week changes.
export const FULL = 100, DAILY = 10;
export const NIGHTS = ['日', '月', '火', '水', '木', '金'] as const;
export const backupSize = (method: Method, night: number) => night === 0 ? FULL : method === 'differential' ? DAILY * night : DAILY;

// The disk breaks in the daytime after `last`, the last night that was backed up; `broken`: a night whose backup cannot be read.
// `used`: the backups read, in order; `state`: the night whose files come back.
export function restore(method: Method, last: number, broken: number | null = null): { used: number[]; state: number; read: number } {
  let state = last;
  if (method === 'differential') { while (state > 0 && state === broken) state--; }
  else if (broken !== null && broken >= 1 && broken <= last) state = broken - 1;
  const used = method === 'differential' ? (state > 0 ? [0, state] : [0]) : Array.from({ length: state + 1 }, (_, k) => k);
  return { used, state, read: used.reduce((sum, night) => sum + backupSize(method, night), 0) };
}
export const written = (method: Method, last: number) => Array.from({ length: last + 1 }, (_, night) => backupSize(method, night)).reduce((a, b) => a + b, 0);
