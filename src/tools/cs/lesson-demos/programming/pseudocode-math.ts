// The runs of the pseudocode demos (./pseudocode.tsx): boxes and the assignments pressed (swap), and three small programs with each
// line that is run, the variables after it, and what a reader can be asked before it (trace). Lines and indices are 1-based.

export type Box = 'a' | 'b' | 'tmp';
export type Boxes = Record<Box, number | null>;
export interface Move { to: Box; from: Box }
export const FIRST: Boxes = { a: 7, b: 3, tmp: null };
export const MOVES: readonly Move[] = [
  { to: 'a', from: 'b' }, { to: 'b', from: 'a' }, { to: 'tmp', from: 'a' }, { to: 'tmp', from: 'b' }, { to: 'a', from: 'tmp' }, { to: 'b', from: 'tmp' },
];
export const moveText = (move: Move) => `${move.to} ← ${move.from}`;
export const assign = (boxes: Boxes, move: Move): Boxes => ({ ...boxes, [move.to]: boxes[move.from] });
export const boxesAfter = (moves: readonly Move[]) => moves.reduce(assign, FIRST);
export const swapped = (boxes: Boxes) => boxes.a === FIRST.b && boxes.b === FIRST.a;
// The first of the two numbers that is in no box any more.
export const lostValue = (boxes: Boxes) => [FIRST.a, FIRST.b].find(value => !Object.values(boxes).includes(value)) ?? null;

export type ProgramName = 'halve' | 'max' | 'nested';
export interface Ask { text: string; options: readonly string[]; answer: string; hint: string }
// `line` was run and left `vars`; `changed` is the variable it gave a value; `out` is what has been printed. `ask` is about this step,
// before it is shown.
export interface TraceStep { line: number; vars: Record<string, number | null>; changed: string | null; say: string; out: number | null; ask: Ask | null }
export interface Trace { code: string; names: readonly string[]; data: readonly number[] | null; steps: TraceStep[] }

const lines = (now: number, options: readonly number[], hint: string): Ask =>
  ({ text: 'この条件を確かめたら、次に実行するのは何行目？', options: options.map(line => `${line}行目`), answer: `${now}行目`, hint });
function values(line: number, name: string, answer: number, wrong: readonly number[], hint: string): Ask {
  const options = [...new Set([answer, ...wrong])].slice(0, 3).sort((x, y) => x - y);
  return { text: `${line}行目を実行すると、${name} はいくつになる？`, options: options.map(String), answer: `${answer}`, hint };
}

export function halveTrace(start: number): Trace {
  const code = `整数型: n ← ${start}, count ← 0\nwhile (n ＞ 1)\n  n ← n ÷ 2 の商\n  count ← count ＋ 1\nendwhile\ncount を出力する`;
  let n = start, count = 0;
  const steps: TraceStep[] = [{ line: 1, vars: { n, count }, changed: null, say: `n に ${n}、count に 0 を入れました。`, out: null, ask: null }];
  for (;;) {
    const goes = n > 1;
    steps.push({ line: 2, vars: { n, count }, changed: null, out: null,
      say: goes ? `n は ${n} で、1 より大きい。中へ進みます。` : `n は ${n} で、1 より大きくない。くり返しを抜けて、6行目へ進みます。`,
      ask: lines(goes ? 3 : 6, [3, 4, 6], `いまの n は ${n} です。「n ＞ 1」は成り立ちますか。`) });
    if (!goes) break;
    const before = n;
    n = Math.floor(n / 2);
    steps.push({ line: 3, vars: { n, count }, changed: 'n', out: null, say: `${before} ÷ 2 の商は ${n}。n に入れ直しました。`,
      ask: values(3, 'n', n, [before, n + 1, before - 1], `いまの n は ${before} です。右側の「n ÷ 2 の商」を先に計算します。`) });
    count++;
    steps.push({ line: 4, vars: { n, count }, changed: 'count', out: null, say: `count を ${count} にしました。2行目へ戻ります。`,
      ask: values(4, 'count', count, [count - 1, n, count + 1], `いまの count は ${count - 1} です。それに 1 を足します。`) });
  }
  steps.push({ line: 6, vars: { n, count }, changed: null, say: count === 0 ? '0 を出力しました。くり返しの中は、1度も実行されていません。' : `${count} を出力しました。${count}回半分にしたことになります。`, out: count, ask: null });
  return { code, names: ['n', 'count'], data: null, steps };
}

export function maxTrace(data: readonly number[]): Trace {
  const code = `整数型の配列: data ← {${data.map(x => `${x}`.replace('-', '－')).join(', ')}}\n整数型: i, max ← data[1]\nfor (i を 2 から dataの要素数 まで 1 ずつ増やす)\n  if (data[i] ＞ max)\n    max ← data[i]\n  endif\nendfor\nmax を出力する`;
  let max = data[0];
  const steps: TraceStep[] = [
    { line: 1, vars: { i: null, max: null }, changed: null, say: `${data.length}個の値が入った配列 data を用意しました。`, out: null, ask: null },
    { line: 2, vars: { i: null, max }, changed: 'max', say: `data[1] の ${max} を、仮のいちばんにしました。`, out: null, ask: values(2, 'max', max, [1, data[1], 0], 'data[1] は、1番目の箱の中身です。') },
  ];
  for (let i = 2; i <= data.length; i++) {
    steps.push({ line: 3, vars: { i, max }, changed: 'i', say: `i を ${i} にしました。中へ進みます。`, out: null, ask: null });
    const value = data[i - 1], bigger = value > max;
    steps.push({ line: 4, vars: { i, max }, changed: null, out: null,
      say: bigger ? `data[${i}] は ${value} で、max の ${max} より大きい。5行目へ進みます。` : `data[${i}] は ${value} で、max の ${max} より大きくない。5行目は飛ばします。`,
      ask: lines(bigger ? 5 : 3, [3, 5, 8], `data[${i}] は ${value}、max は ${max} です。${bigger ? '条件は成り立ちます。' : '条件が成り立たなければ、endif の先へ進み、くり返しの先頭に戻ります。'}`) });
    if (bigger) {
      const before = max;
      max = value;
      steps.push({ line: 5, vars: { i, max }, changed: 'max', say: `max を ${max} に入れ直しました。`, out: null, ask: values(5, 'max', max, [before, i, data[0]], `入れるのは番号の i ではなく、${i}番目の箱の中身 data[${i}] です。`) });
    }
  }
  steps.push({ line: 3, vars: { i: data.length, max }, changed: null, say: `${data.length}番目まで調べ終わったので、くり返しを抜けます。`, out: null, ask: null });
  steps.push({ line: 8, vars: { i: data.length, max }, changed: null, say: `${max} を出力しました。`, out: max, ask: null });
  return { code, names: ['i', 'max'], data, steps };
}

export function nestedTrace(n: number): Trace {
  const code = `整数型: i, j, count ← 0\nfor (i を 1 から ${n} まで 1 ずつ増やす)\n  for (j を 1 から i まで 1 ずつ増やす)\n    count ← count ＋ 1\n  endfor\nendfor\ncount を出力する`;
  let count = 0, j: number | null = null;
  const steps: TraceStep[] = [{ line: 1, vars: { i: null, j, count }, changed: null, say: 'count に 0 を入れました。', out: null, ask: null }];
  for (let i = 1; i <= n; i++) {
    steps.push({ line: 2, vars: { i, j, count }, changed: 'i', say: `外側の i が ${i} になりました。内側は、これから 1 回目です。`, out: null, ask: null });
    for (j = 1; j <= i; j++) {
      steps.push({ line: 3, vars: { i, j, count }, changed: 'j', say: `内側の j が ${j} になりました。j は i の ${i} まで進みます。`, out: null,
        ask: values(3, 'j', j, [j - 1, i + 1, j + 1], j === 1 ? '内側の for は、外側が進むたびに 1 から始め直します。' : `いまの j は ${j - 1} です。1 ずつ増えます。`) });
      count++;
      steps.push({ line: 4, vars: { i, j, count }, changed: 'count', say: `count を ${count} にしました。`, out: null, ask: null });
    }
    j = i;
    steps.push({ line: 3, vars: { i, j, count }, changed: null, say: `j は ${i} まで終わったので、内側のくり返しを抜けます。`, out: null,
      ask: { text: `j は ${j}、i は ${i}。内側のくり返しは、もう1回まわる？`, options: ['まわる', 'まわらない'], answer: 'まわらない', hint: `内側は「1 から i まで」です。i は ${i} なので、j の ${j} で終わりです。` } });
  }
  steps.push({ line: 2, vars: { i: n, j, count }, changed: null, say: `i は ${n} まで終わったので、外側のくり返しも抜けます。`, out: null, ask: null });
  steps.push({ line: 7, vars: { i: n, j, count }, changed: null, say: `${count} を出力しました。${Array.from({ length: n }, (_, k) => k + 1).join(' + ')} 回、数えたことになります。`, out: count, ask: null });
  return { code, names: ['i', 'j', 'count'], data: null, steps };
}

export const DATA: readonly (readonly number[])[] = [[4, 9, 2, 12], [8, 3, 5, 1], [-6, -2, -9, -4]];
