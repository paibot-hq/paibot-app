// The runs of the functions demos (./functions.tsx): a call by value or by reference, a line at a time (passing), and two tasks that
// are inside the same function at once (reenter).

export type PassMode = 'value' | 'reference';
export type PassProgram = 'double' | 'swap' | 'same';
export interface PassState {
  line: number;
  outer: Record<string, number>; // the caller's variables
  // The function's own names while it runs: a copy with its value, or another name for the caller's `of`.
  // `copyOf` is the caller's variable a copy was made from.
  inner: { name: string; value: number; of: string | null; copyOf: string | null }[] | null;
  changed: string | null; // the box whose value this line changed: a caller's name, or in:<name>
  copied: boolean; // the arguments were handed over by this line
  say: string;
}

export const PASS_CODE: Record<PassProgram, string> = {
  double: '整数型: score ← 50\ndoubleIt(score)\nscore を出力する\n\n○doubleIt(整数型: x)\n  x ← x × 2',
  swap: '整数型: a ← 7, b ← 3\nswap(a, b)\na, b をこの順に出力する\n\n○swap(整数型: x, 整数型: y)\n  整数型: tmp ← x\n  x ← y\n  y ← tmp',
  same: '整数型: a ← 10\nmix(a, a)\na を出力する\n\n○mix(整数型: x, 整数型: y)\n  x ← x ＋ 1\n  y ← y × 2',
};
const PASS: Record<PassProgram, { outer: Record<string, number>; args: readonly (readonly [string, string])[]; lines: readonly { line: number; to: string; from: (v: (name: string) => number) => number; text: string }[] }> = {
  double: { outer: { score: 50 }, args: [['x', 'score']], lines: [{ line: 6, to: 'x', from: v => v('x') * 2, text: 'x × 2' }] },
  swap: { outer: { a: 7, b: 3 }, args: [['x', 'a'], ['y', 'b']], lines: [
    { line: 6, to: 'tmp', from: v => v('x'), text: 'x' }, { line: 7, to: 'x', from: v => v('y'), text: 'y' }, { line: 8, to: 'y', from: v => v('tmp'), text: 'tmp' }] },
  same: { outer: { a: 10 }, args: [['x', 'a'], ['y', 'a']], lines: [
    { line: 6, to: 'x', from: v => v('x') + 1, text: 'x ＋ 1' }, { line: 7, to: 'y', from: v => v('y') * 2, text: 'y × 2' }] },
};

export function passRun(program: PassProgram, mode: PassMode): PassState[] {
  const { outer: first, args, lines } = PASS[program];
  const outer = { ...first };
  const own: Record<string, number> = {};
  const alias: Record<string, string> = mode === 'reference' ? Object.fromEntries(args) : {}, source: Record<string, string> = mode === 'value' ? Object.fromEntries(args) : {};
  const get = (name: string) => name in alias ? outer[alias[name]] : own[name];
  const names = args.map(([name]) => name);
  const inner = () => names.map(name => ({ name, value: get(name), of: alias[name] ?? null, copyOf: source[name] ?? null }));
  const list = (vars: Record<string, number>) => Object.entries(vars).map(([name, value]) => `${name} は ${value}`).join('、');
  const states: PassState[] = [{ line: 1, outer: { ...outer }, inner: null, changed: null, copied: false, say: `${list(outer)} です。` }];
  if (mode === 'value') for (const [name, of] of args) own[name] = outer[of];
  states.push({ line: 2, outer: { ...outer }, inner: inner(), changed: null, copied: true,
    say: mode === 'value' ? `${args.map(([name, of]) => `${of} の値 ${outer[of]} を ${name}`).join('、')} に写して、関数に入ります。` : `${args.map(([name, of]) => `${name} は ${of}`).join('、')} の別名になりました。箱は増えていません。` });
  for (const { line, to, from, text } of lines) {
    const value = from(get);
    if (to in alias) outer[alias[to]] = value; else { own[to] = value; if (!names.includes(to)) names.push(to); }
    states.push({ line, outer: { ...outer }, inner: inner(), changed: to in alias ? alias[to] : `in:${to}`, copied: false,
      say: to in alias ? `${text} は ${value}。${to} に入れると、呼び出した側の ${alias[to]} が変わります。` : `${text} は ${value}。関数の中の ${to} に入れました。` });
  }
  const changed = Object.keys(outer).some(name => outer[name] !== first[name]);
  states.push({ line: 3, outer: { ...outer }, inner: null, changed: null, copied: false,
    say: `関数の中の箱は片付きました。出力は ${Object.values(outer).join(', ')} で、呼び出した側の値は${changed ? '変わりました' : '変わっていません'}。` });
  return states;
}

export type Task = 'A' | 'B';
export type Where = 'global' | 'local';
export const CALLS: Record<Task, { price: number; count: number }> = { A: { price: 300, count: 2 }, B: { price: 1000, count: 1 } };
export const FEE = 500;
export const right = (task: Task) => CALLS[task].price * CALLS[task].count + FEE;
export const PAY_CODE: Record<Where, string> = {
  global: '大域: 整数型: work\n○整数型: pay(整数型: price, 整数型: count)\n  work ← price × count\n  work ← work ＋ 500\n  return work',
  local: '○整数型: pay(整数型: price, 整数型: count)\n  整数型: work\n  work ← price × count\n  work ← work ＋ 500\n  return work',
};
export const PAY_LINES = [3, 4, 5] as const;
export interface PayState { done: Record<Task, number>; work: Record<Task, number | null>; returned: Record<Task, number | null> }
export function payAfter(order: readonly Task[], where: Where): PayState {
  const s: PayState = { done: { A: 0, B: 0 }, work: { A: null, B: null }, returned: { A: null, B: null } };
  const put = (task: Task, value: number) => { if (where === 'global') s.work = { A: value, B: value }; else s.work = { ...s.work, [task]: value }; };
  for (const task of order) {
    if (s.done[task] === 0) put(task, CALLS[task].price * CALLS[task].count);
    else if (s.done[task] === 1) put(task, (s.work[task] ?? 0) + FEE);
    else if (s.done[task] === 2) s.returned[task] = s.work[task];
    s.done[task]++;
  }
  return s;
}
export function allOrders(): Task[][] {
  const out: Task[][] = [];
  const walk = (order: Task[], a: number, b: number) => {
    if (a + b === 0) { out.push(order); return; }
    if (a) walk([...order, 'A'], a - 1, b);
    if (b) walk([...order, 'B'], a, b - 1);
  };
  walk([], 3, 3);
  return out;
}
export const bothRight = (s: PayState) => s.returned.A === right('A') && s.returned.B === right('B');
