// What the types demos (./types.tsx) work out: what three languages do with "3" + 2 and the like, and what is seen of a program by a
// check before the run (every line, by types) and by a run (only the lines it comes to, by values).

export type Value = string | number | boolean;
export type Op = '+' | '-' | '*';
export type LanguageName = 'JavaScript' | 'Python' | 'Java';
// value: it gives one; run: it stops while running; check: it is turned down before it runs.
export type Outcome = { kind: 'value'; value: Value; how: string } | { kind: 'run' } | { kind: 'check' };

export const LEFTS: readonly Value[] = ['3', 3, true];
export const RIGHTS: readonly Value[] = [2, '2'];

const text = (value: Value) => String(value);
const count = (a: number, op: Op, b: number) => op === '+' ? a + b : op === '-' ? a - b : a * b;

export function combine(language: LanguageName, a: Value, op: Op, b: Value): Outcome {
  const strings = Number(typeof a === 'string') + Number(typeof b === 'string'), truth = typeof a === 'boolean' || typeof b === 'boolean';
  const plain = strings === 0 && !truth;
  if (language === 'JavaScript') {
    if (op === '+' && strings > 0) return { kind: 'value', value: text(a) + text(b), how: strings === 2 ? '文字列をつないだ' : '文字列に変えてつないだ' };
    return { kind: 'value', value: count(Number(a), op, Number(b)), how: plain ? '数の計算' : '数に変えて計算' };
  }
  if (language === 'Python') {
    if (strings === 0) return { kind: 'value', value: count(Number(a), op, Number(b)), how: plain ? '数の計算' : 'True を1として計算' };
    if (op === '+' && strings === 2) return { kind: 'value', value: text(a) + text(b), how: '文字列をつないだ' };
    if (op === '*' && strings === 1) return { kind: 'value', value: typeof a === 'string' ? a.repeat(Number(b)) : text(b).repeat(Number(a)), how: `文字列を${Number(typeof a === 'string' ? b : a)}回くり返した` };
    return { kind: 'run' };
  }
  if (op === '+' && strings > 0) return { kind: 'value', value: text(a) + text(b), how: strings === 2 ? '文字列をつないだ' : '文字列に変えてつないだ' };
  return plain ? { kind: 'value', value: count(Number(a), op, Number(b)), how: '数の計算' } : { kind: 'check' };
}

// The program of the other demo: only an order with a coupon comes to line 4.
export const PRICE = 1200;
export type Checker = 'run' | 'before';
export function programOf(checker: Checker, broken: boolean) {
  const cut = broken ? '"300円"' : '300';
  return [
    checker === 'before' ? '○pay(整数型: price, 論理型: coupon)' : '○pay(price, coupon)',
    '  sum ← price ＋ 500',
    '  if (coupon ＝ true)',
    `    sum ← sum － ${cut}`,
    '  endif',
    '  sum を出力する',
  ].join('\n');
}

export interface CheckState { line: number; table: { name: string; is: string }[]; seen: number[]; result: 'going' | 'done' | 'error'; say: string }

export function checkBefore(broken: boolean): CheckState[] {
  const states: CheckState[] = [];
  const table = [{ name: 'price', is: '整数型' }, { name: 'coupon', is: '論理型' }];
  const add = (line: number, result: CheckState['result'], say: string) =>
    states.push({ line, table: table.map(row => ({ ...row })), seen: [...(states.at(-1)?.seen ?? []), line], result, say });
  add(1, 'going', 'まだ動かしません。受け取るものの型だけを書き留めます。');
  table.push({ name: 'sum', is: '整数型' });
  add(2, 'going', '整数型 ＋ 整数型 は整数型。だから sum は整数型だと分かります。');
  add(3, 'going', '論理型どうしを比べています。問題ありません。true のときも false のときも、続きを調べます。');
  if (broken) {
    add(4, 'going', '整数型 － 文字列型 はできません。1度も動かさずに、誤りが見つかりました。');
    add(6, 'error', '最後の行まで調べました。誤りは4行目の1つです。直すまで、動かすことはできません。');
    return states;
  }
  add(4, 'going', '整数型 － 整数型 は整数型。問題ありません。');
  add(6, 'done', '最後の行まで、型の食い違いはありませんでした。これから動かせます。');
  return states;
}

export function checkByRunning(broken: boolean, coupon: boolean): CheckState[] {
  const states: CheckState[] = [];
  const table = [{ name: 'price', is: `${PRICE}` }, { name: 'coupon', is: `${coupon}` }];
  const add = (line: number, result: CheckState['result'], say: string) =>
    states.push({ line, table: table.map(row => ({ ...row })), seen: [...(states.at(-1)?.seen ?? []), line], result, say });
  add(1, 'going', `価格 ${PRICE} の注文が1件来て、プログラムが動き出しました。`);
  let sum = PRICE + 500;
  table.push({ name: 'sum', is: `${sum}` });
  add(2, 'going', `${PRICE} ＋ 500 を計算して、sum は ${sum} です。`);
  add(3, 'going', coupon ? 'クーポンがあるので、4行目へ進みます。' : 'クーポンがないので、4行目は飛ばします。');
  if (coupon) {
    if (broken) {
      add(4, 'error', `${sum} － "300円" は計算できません。お客さんの目の前で止まりました。`);
      return states;
    }
    sum -= 300;
    table[2].is = `${sum}`;
    add(4, 'going', `300 を引いて、sum は ${sum} です。`);
  }
  add(6, 'done', broken ? `${sum} と表示して、何事もなく終わりました。4行目の誤りには、誰も気づいていません。` : `${sum} と表示して終わりました。`);
  return states;
}
