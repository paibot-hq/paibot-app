// The runs of the functional demos (./functional.tsx): a filter, a map and a reduce over a list of numbers (pipeline), and two names
// for lists that are changed in place or made anew (sharing).

export const XS: readonly number[] = [3, 8, 5, 12, 1, 6];
export interface Op<F> { name: string; label: string; f: F }
export const FILTERS: readonly Op<(x: number) => boolean>[] = [
  { name: 'even', label: '偶数だけ', f: x => x % 2 === 0 },
  { name: 'big', label: '5より大きい数', f: x => x > 5 },
];
export const MAPS: readonly Op<(x: number) => number>[] = [
  { name: 'double', label: '2倍にする', f: x => x * 2 },
  { name: 'plus1', label: '1を足す', f: x => x + 1 },
];
export const REDUCES: readonly Op<(a: number, x: number) => number>[] = [
  { name: 'add', label: '合計', f: (a, x) => a + x },
  { name: 'larger', label: '最大', f: (a, x) => Math.max(a, x) },
  { name: 'count', label: '個数', f: a => a + 1 },
];
export type First = 'filter' | 'map';
export interface Choice { filter: number; map: number; reduce: number; first: First }

export interface PipeState {
  line: number;
  rows: { name: string; values: readonly number[]; kept: readonly boolean[] | null }[]; // the lists made so far; `kept`: what the filter lets through
  taken: number; // how many of the last list the reduce has taken
  acc: number | null;
  say: string;
}

export function pipeline({ filter, map, reduce, first }: Choice): { code: string; states: PipeState[]; result: number } {
  const p = FILTERS[filter], m = MAPS[map], r = REDUCES[reduce];
  const call = (kind: First) => kind === 'filter' ? `filter(${p.name}, ` : `map(${m.name}, `;
  const second: First = first === 'filter' ? 'map' : 'filter';
  const code = `xs = [${XS.join(', ')}]\nys = ${call(first)}xs)\nzs = ${call(second)}ys)\nreduce(${r.name}, zs, 0)`;
  const apply = (kind: First, values: readonly number[]) => kind === 'filter' ? values.filter(p.f) : values.map(m.f);
  const ys = apply(first, XS), zs = apply(second, ys);
  const kept = (kind: First, values: readonly number[]) => kind === 'filter' ? values.map(p.f) : null;
  const text = (kind: First, before: number, after: readonly number[], name: string) => kind === 'filter'
    ? `${p.label}を残しました。${before} 個のうち ${after.length} 個が ${name} に入ります。` : `${before} 個の1つ1つに、${m.label}計算をしました。個数は変わりません。`;
  const row = (name: string, values: readonly number[], next: First | null) => ({ name, values, kept: next && kept(next, values) });
  const states: PipeState[] = [
    { line: 1, rows: [row('xs', XS, null)], taken: 0, acc: null, say: `${XS.length} 個の数があります。` },
    { line: 2, rows: [row('xs', XS, first), row('ys', ys, null)], taken: 0, acc: null, say: text(first, XS.length, ys, 'ys') },
    { line: 3, rows: [row('xs', XS, first), row('ys', ys, second), row('zs', zs, null)], taken: 0, acc: null, say: text(second, ys.length, zs, 'zs') },
  ];
  const rows = states[2].rows;
  let acc = 0;
  states.push({ line: 4, rows, taken: 0, acc, say: '途中結果を 0 から始めて、zs を左から1つずつ取り込みます。' });
  zs.forEach((x, k) => {
    const before = acc;
    acc = r.f(acc, x);
    states.push({ line: 4, rows, taken: k + 1, acc, say: `途中結果 ${before} に ${x} を取り込んで、${acc} になりました。${k === zs.length - 1 ? `これが${r.label}です。` : ''}` });
  });
  return { code, states, result: acc };
}

export type Name = 'a' | 'b';
export interface Lists { a: readonly number[]; b: readonly number[]; same: boolean }
export interface Act { text: string; inPlace: boolean; run: (xs: readonly number[]) => number[] }
export const ACTS: readonly Act[] = [
  { text: 'b.sort()', inPlace: true, run: xs => [...xs].sort((x, y) => x - y) },
  { text: 'b.append(4)', inPlace: true, run: xs => [...xs, 4] },
  { text: 'b = sorted(b)', inPlace: false, run: xs => [...xs].sort((x, y) => x - y) },
  { text: 'b = b + [4]', inPlace: false, run: xs => [...xs, 4] },
];
export const START: Lists = { a: [3, 1, 2], b: [3, 1, 2], same: true };
export function act(s: Lists, { inPlace, run }: Act): Lists {
  const b = run(s.b);
  if (!inPlace) return { a: s.a, b, same: false };
  return s.same ? { a: b, b, same: true } : { a: s.a, b, same: false };
}
