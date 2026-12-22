// What the grammar demos (./grammars.tsx) work out: a string made by replacing <名前> with a rule's right side again and again, and a
// string that walks along a syntax diagram.

export type Variable = '名前' | '英字' | '数字';
export type Symbol = { variable: Variable } | { letter: string };
export interface Rule { from: Variable; to: readonly Symbol[] }
const v = (variable: Variable): Symbol => ({ variable });
const c = (letter: string): Symbol => ({ letter });
export const RULES: readonly Rule[] = [
  { from: '名前', to: [v('英字')] }, { from: '名前', to: [v('名前'), v('英字')] }, { from: '名前', to: [v('名前'), v('数字')] },
  { from: '英字', to: [c('a')] }, { from: '英字', to: [c('b')] },
  { from: '数字', to: [c('1')] }, { from: '数字', to: [c('2')] },
];
export const START: readonly Symbol[] = [v('名前')];
export const GOALS = ['ab1', 'b', 'a2b', '1a'] as const;

export const showSymbol = (symbol: Symbol) => 'variable' in symbol ? `<${symbol.variable}>` : symbol.letter;
export const showForm = (form: readonly Symbol[]) => form.map(showSymbol).join('');
export const leftmost = (form: readonly Symbol[]) => form.findIndex(symbol => 'variable' in symbol);
export function replaceLeftmost(form: readonly Symbol[], rule: Rule): Symbol[] {
  const at = leftmost(form);
  return [...form.slice(0, at), ...rule.to, ...form.slice(at + 1)];
}
// Whether some more replacements can turn the form into the goal: what each variable can become, as a pattern.
const PATTERN: Record<Variable, string> = { 名前: '[ab][ab12]*', 英字: '[ab]', 数字: '[12]' };
export const canReach = (form: readonly Symbol[], goal: string) => new RegExp(`^${form.map(symbol => 'variable' in symbol ? PATTERN[symbol.variable] : symbol.letter).join('')}$`).test(goal);

// The diagram: 符号(なくてもよい) 数字のくり返し, then maybe . 数字のくり返し. A state is the box just left (start: none yet).
export type Place = 'start' | 'sign' | 'whole' | 'point' | 'fraction';
export type Box = 'plus' | 'minus' | 'whole' | 'point' | 'fraction';
export const KEYS = ['+', '-', '.', '0', '7'] as const;
export const SAMPLES = ['-3.14', '.5', '5.', '1.2.3', '+-7'] as const;
const isDigit = (key: string) => /^[0-9]$/.test(key);
export function walk(place: Place, key: string): { place: Place; box: Box } | null {
  if (isDigit(key)) return place === 'point' || place === 'fraction' ? { place: 'fraction', box: 'fraction' } : { place: 'whole', box: 'whole' };
  if ((key === '+' || key === '-') && place === 'start') return { place: 'sign', box: key === '+' ? 'plus' : 'minus' };
  if (key === '.' && place === 'whole') return { place: 'point', box: 'point' };
  return null;
}
export const NEXT: Record<Place, readonly Box[]> = {
  start: ['plus', 'minus', 'whole'], sign: ['whole'], whole: ['whole', 'point'], point: ['fraction'], fraction: ['fraction'],
};
export interface Ride { place: Place; box: Box | null; read: number; stuck: string | null; atExit: boolean }
export function ride(text: string): Ride {
  let place: Place = 'start', box: Box | null = null, read = 0;
  for (const key of text) {
    const next = walk(place, key);
    if (!next) return { place, box, read, stuck: key, atExit: false };
    ({ place, box } = next);
    read++;
  }
  return { place, box, read, stuck: null, atExit: place === 'whole' || place === 'fraction' };
}
export const AS_REGEX = '[+-]?[0-9]+([.][0-9]+)?';
