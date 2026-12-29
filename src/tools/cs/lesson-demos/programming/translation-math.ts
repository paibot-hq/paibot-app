import type { BinaryNode } from '../kit';

// What the language processor demos (./translation.tsx) work out: a tiny compiler for 名前 = 式, one small step a state, and a
// linker that lays object files one after another and looks up the names they call.

export type TokenKind = '名前' | '数' | '記号';
export interface Token { text: string; kind: TokenKind; from: number; to: number }
export type Stage = 'lex' | 'tree' | 'code' | 'optimize';
export interface Line { to: string; a: string; op?: string; b?: string }
export interface CompileState {
  stage: Stage; tokens: Token[]; now: number | null;
  // How many of the tree's nodes are built, and which one just now.
  built: string[]; node: string | null;
  lines: Line[]; lit: number | null; say: string; error?: boolean;
}
export interface Compiled { source: string; tree: BinaryNode | null; states: CompileState[]; before: number; after: number }

export const SOURCES = ['x = 2 + 3 * 4', 'x = (a + 2) * 8', 'x = a + 2 * 8', 'x = a + * 8', 'x = a + 2 # 8'] as const;

interface Node { key: string; label: string; value: string; op?: string; left?: Node; right?: Node }
class SyntaxStop extends Error {
  at: number;
  constructor(at: number, message: string) { super(message); this.at = at; }
}
const OP_NAME: Record<string, string> = { '+': '＋', '-': '－', '*': '×', '/': '÷' };
export const lineText = (line: Line) => line.op ? `${line.to} ← ${line.a} ${OP_NAME[line.op]} ${line.b}` : `${line.to} ← ${line.a}`;
const isNumber = (text: string | undefined) => text !== undefined && /^\d+$/.test(text);

function nextToken(source: string, at: number): Token | null {
  const m = /^(?:([A-Za-z][A-Za-z0-9]*)|(\d+)|([-+*/=()]))/.exec(source.slice(at));
  return m && { text: m[0], kind: m[1] ? '名前' : m[2] ? '数' : '記号', from: at, to: at + m[0].length };
}

// 名前 = 式; × and ÷ bind tighter than ＋ and －. `built` hears of each node in the order it is made.
function parse(tokens: readonly Token[], built: (node: Node) => void): Node {
  let at = 0, count = 0;
  const make = (node: Omit<Node, 'key'>) => { const made = { ...node, key: `${count++}` }; built(made); return made; };
  const stop = (want: string): never => { throw new SyntaxStop(at, at < tokens.length ? `${want}が来るはずのところに「${tokens[at].text}」があります。` : `${want}が来るはずのところで終わっています。`); };
  const factor = (): Node => {
    const token = tokens[at];
    if (token?.text === '(') {
      at++;
      const inside = sum();
      if (tokens[at]?.text !== ')') stop('「)」');
      at++;
      return inside;
    }
    if (!token || token.kind === '記号') return stop('名前か数');
    at++;
    return make({ label: token.text, value: token.text });
  };
  const chain = (below: () => Node, ops: string) => {
    let left = below();
    while (at < tokens.length && ops.includes(tokens[at].text)) {
      const op = tokens[at++].text, right = below();
      left = make({ label: OP_NAME[op], value: '', op, left, right });
    }
    return left;
  };
  const sum = (): Node => chain(() => chain(factor, '*/'), '+-');
  if (tokens[at]?.kind !== '名前') stop('名前');
  const name = make({ label: tokens[at].text, value: tokens[at++].text });
  if (tokens[at]?.text !== '=') stop('「=」');
  at++;
  const right = sum();
  if (at < tokens.length) stop('式の続き');
  return make({ label: '＝', value: '', op: '=', left: name, right });
}

const toBinary = (node: Node): BinaryNode => ({ key: node.key, label: node.label, left: node.left && toBinary(node.left), right: node.right && toBinary(node.right) });
const count = (a: string, op: string, b: string) => `${op === '+' ? +a + +b : op === '-' ? +a - +b : +a * +b}`;

export function compile(source: string): Compiled {
  const states: CompileState[] = [], tokens: Token[] = [];
  const base = { tokens, now: null, built: [] as string[], node: null, lines: [] as Line[], lit: null };
  states.push({ ...base, stage: 'lex', tokens: [], say: '空白も含めて、ただの文字の並びです。左から読んでいきます。' });
  for (let at = 0; at < source.length;) {
    if (source[at] === ' ') { at++; continue; }
    const token = nextToken(source, at);
    if (!token) {
      states.push({ ...base, stage: 'lex', tokens: [...tokens], error: true, say: `「${source[at]}」は、この言語では使えない文字です。字句解析の誤りで、ここで終わりです。` });
      return { source, tree: null, states, before: 0, after: 0 };
    }
    tokens.push(token);
    states.push({ ...base, stage: 'lex', tokens: [...tokens], now: tokens.length - 1, say: `「${token.text}」を1つの${token.kind}として切り出しました。` });
    at = token.to;
  }
  const all = [...tokens], made: Node[] = [];
  let root: Node;
  try {
    root = parse(all, node => made.push(node));
  } catch (error) {
    if (!(error instanceof SyntaxStop)) throw error;
    states.push({ ...base, stage: 'tree', tokens: all, now: error.at, error: true, say: `${error.message}どの単語も正しいのに、並び方が規則に合いません。構文解析の誤りです。` });
    return { source, tree: null, states, before: 0, after: 0 };
  }
  // The leaves come together; then a node at a time, the inner ones first.
  const leaves = made.filter(node => !node.op).map(node => node.key);
  let built = leaves;
  states.push({ ...base, stage: 'tree', tokens: all, built, say: 'まず、名前と数を葉として並べます。括弧と空白は、もう要りません。' });
  for (const node of made.filter(n => n.op)) {
    built = [...built, node.key];
    states.push({ ...base, stage: 'tree', tokens: all, built, node: node.key, say: node.op === '=' ? '右の結果を x に入れる、という印を頂上に置いて、木が完成しました。' : `「${node.label}」の下に、計算する2つをぶら下げました。下にあるものほど先に計算します。` });
  }
  const lines: Line[] = [], held = new Map<string, string>();
  let temps = 0;
  for (const node of made) {
    if (!node.op) { held.set(node.key, node.value); continue; }
    const a = held.get(node.left!.key)!, b = held.get(node.right!.key)!;
    const line: Line = node.op === '=' ? { to: a, a: b } : { to: `t${++temps}`, a, op: node.op, b };
    held.set(node.key, line.to);
    lines.push(line);
    states.push({ ...base, stage: 'code', tokens: all, built, node: node.key, lines: [...lines], lit: lines.length - 1, say: node.op === '=' ? `最後に ${line.a} を x へ写します。命令は ${lines.length} 個になりました。` : `「${node.label}」を1つの命令にして、結果を仮の置き場 ${line.to} に入れます。` });
  }
  const before = lines.length;
  let now = lines.map(line => ({ ...line }));
  const push = (lit: number | null, say: string) => states.push({ ...base, stage: 'optimize', tokens: all, built, lines: now.map(line => ({ ...line })), lit, say });
  push(null, '出来上がった命令を見直して、動かしたときの仕事を減らします。');
  for (let i = 0; i < now.length;) {
    const { to, a, op, b } = now[i];
    if (op && isNumber(a) && isNumber(b)) {
      const value = count(a, op, b!);
      now = now.filter((_, k) => k !== i).map(line => ({ ...line, a: line.a === to ? value : line.a, b: line.b === to ? value : line.b }));
      push(i, `${a} ${OP_NAME[op]} ${b} はいつ動かしても ${value} です。いま計算して、${to} を ${value} に置き換えました。`);
    } else i++;
  }
  const last = now.length - 1;
  if (last > 0 && !now[last].op && now[last].a === now[last - 1].to) {
    now = [...now.slice(0, last - 1), { ...now[last - 1], to: now[last].to }];
    push(last - 1, '仮の置き場を通さず、結果を直接 x に入れることにしました。');
  }
  const constant = now.length === 1 && !now[0].op;
  push(null, constant ? `動かしたときの計算は残っていません。x に ${now[0].a} を入れるだけです。` : `命令は ${before} 個から ${now.length} 個に減りました。a の値は動かすまで分からないので、これ以上は計算できません。`);
  return { source, tree: toBinary(root), states, before, after: now.length };
}

// The object files of the other demo: what each defines and calls, and its size in bytes.
export interface Part { file: string; size: number; defines: string; calls: readonly string[] }
export const PARTS: readonly Part[] = [
  { file: 'main.o', size: 100, defines: 'main', calls: ['total', 'show'] },
  { file: 'total.o', size: 60, defines: 'total', calls: ['tax'] },
  { file: 'tax.o', size: 40, defines: 'tax', calls: [] },
  { file: 'show.o', size: 80, defines: 'show', calls: [] },
  { file: 'oldtax.o', size: 50, defines: 'tax', calls: [] },
];
export interface Placed { part: Part; from: number; to: number; calls: { name: string; at: number | null }[]; twice: boolean }
export interface Linked { placed: Placed[]; missing: string[]; twice: string[]; size: number; result: 'empty' | 'missing' | 'twice' | 'ok' }

// Lays the chosen files from address 0 in the order they were chosen, then puts the address of each called name in its place.
export function link(chosen: readonly number[]): Linked {
  const table = new Map<string, number[]>();
  let size = 0;
  const laid = chosen.map(index => {
    const part = PARTS[index], from = size;
    size += part.size;
    table.set(part.defines, [...(table.get(part.defines) ?? []), from]);
    return { part, from, to: size - 1 };
  });
  const twice = [...table].filter(([, at]) => at.length > 1).map(([name]) => name);
  const missing = [...new Set(laid.flatMap(({ part }) => part.calls))].filter(name => !table.has(name));
  if (chosen.length > 0 && !table.has('main')) missing.unshift('main');
  const placed = laid.map(one => ({ ...one, twice: twice.includes(one.part.defines), calls: one.part.calls.map(name => { const at = table.get(name); return { name, at: at?.length === 1 ? at[0] : null }; }) }));
  return { placed, missing, twice, size, result: chosen.length === 0 ? 'empty' : twice.length ? 'twice' : missing.length ? 'missing' : 'ok' };
}

