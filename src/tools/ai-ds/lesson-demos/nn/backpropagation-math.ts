// The numbers behind nn/backpropagation's graph-walker demo (./backpropagation.tsx), apart so that the tests can check them
// (../../backpropagation-demo.test.mjs). The graph L = (x + y) × z, or with the branch L = (x + y) × z + x × z.

import type { Lang } from '../lang';

export type Mode = 'basic' | 'branch';
export interface Inputs { x: number; y: number; z: number }
export const V_MIN = -5, V_MAX = 5;
export const clampV = (v: number) => Number.isFinite(v) ? Math.max(V_MIN, Math.min(V_MAX, v)) : 0;

// The edges, by the value that flows on them: basic x, y → (+) → a; a, z → (×) → L. With the branch, x and z also go into a
// second (×) giving c; b = a × z and c meet in a (+) giving L. x1/x2 and z1/z2 are the two uses of x and of z.
export type Edge = 'x' | 'y' | 'a' | 'z' | 'L' | 'x1' | 'x2' | 'z1' | 'z2' | 'b' | 'c';

export function forward(mode: Mode, { x, y, z }: Inputs) {
  const a = x + y;
  if (mode === 'basic') {
    const L = a * z;
    return { L, values: { x, y, a, z, L } as Partial<Record<Edge, number>> };
  }
  const b = a * z, c = x * z, L = b + c;
  return { L, values: { x1: x, x2: x, y, a, z1: z, z2: z, b, c, L } as Partial<Record<Edge, number>> };
}

export interface Step { rule: string; grads: Partial<Record<Edge, number>> }

// A number as shown: at most 4 decimals, "−" for minus, never "−0".
export const num = (v: number) => { const r = Number(v.toFixed(4)); return (r === 0 ? 0 : r).toString().replace('-', '−'); };
const s = num;
const term = (v: number) => v < 0 && num(v) !== '0' ? `(${num(v)})` : num(v);

// The rules' words: start at the output; a multiply sends the other value along (to p, 1 × q = gp; to q, 1 × p = gq); an add
// passes it on (to p and q, g); the gradients of a split path add up.
const RULES: Record<Lang, { start: string; mul: (p: string, q: string, gp: string, gq: string) => string; add: (p: string, q: string, g: string) => string; sum: (dx: string, dz: string) => string }> = {
  ja: {
    start: '出力から始める：∂L/∂L = 1',
    mul: (p, q, gp, gq) => `乗算は相手の値を掛ける：${p} へ 1 × ${q} = ${gp}、${q} へ 1 × ${p} = ${gq}`,
    add: (p, q, g) => `加算はそのまま流す：${p} と ${q} へ ${g}`,
    sum: (dx, dz) => `分かれた道の勾配は足し合わせる：${dx}、${dz}`,
  },
  en: {
    start: 'Start at the output: ∂L/∂L = 1',
    mul: (p, q, gp, gq) => `Multiplication multiplies by the other value: ${p} gets 1 × ${q} = ${gp}, ${q} gets 1 × ${p} = ${gq}`,
    add: (p, q, g) => `Addition passes it through: ${p} and ${q} get ${g}`,
    sum: (dx, dz) => `The gradients of paths that split add up: ${dx}, ${dz}`,
  },
  zh: {
    start: '从输出开始：∂L/∂L = 1',
    mul: (p, q, gp, gq) => `乘法乘上对方的值：传给 ${p} 的是 1 × ${q} = ${gp}，传给 ${q} 的是 1 × ${p} = ${gq}`,
    add: (p, q, g) => `加法原样传递：传给 ${p} 和 ${q} 的是 ${g}`,
    sum: (dx, dz) => `分开的路径上的梯度要相加：${dx}，${dz}`,
  },
};

// The backward pass a node at a time, from the output: what each step sends down which edge, and the rule it uses.
export function backwardSteps(mode: Mode, { x, y, z }: Inputs, lang: Lang = 'ja'): Step[] {
  const R = RULES[lang];
  const a = x + y;
  if (mode === 'basic') {
    const ga = 1 * z;
    return [
      { rule: R.start, grads: { L: 1 } },
      { rule: R.mul('a', 'z', s(ga), s(a)), grads: { a: ga, z: a } },
      { rule: R.add('x', 'y', s(ga)), grads: { x: ga, y: ga } },
    ];
  }
  const ga = 1 * z;
  return [
    { rule: R.start, grads: { L: 1 } },
    { rule: R.add('b', 'c', '1'), grads: { b: 1, c: 1 } },
    { rule: R.mul('a', 'z', s(ga), s(a)), grads: { a: ga, z1: a } },
    { rule: R.mul('x', 'z', s(z), s(x)), grads: { x2: z, z2: x } },
    { rule: R.add('x', 'y', s(ga)), grads: { x1: ga, y: ga } },
    { rule: R.sum(`∂L/∂x = ${s(ga)} + ${term(z)} = ${s(ga + z)}`, `∂L/∂z = ${s(a)} + ${term(x)} = ${s(a + x)}`), grads: {} },
  ];
}

// The gradients of the inputs (the sums over every path).
export function inputGrads(mode: Mode, { x, y, z }: Inputs) {
  const a = x + y;
  return mode === 'basic' ? { dx: z, dy: z, dz: a } : { dx: z + z, dy: z, dz: a + x };
}

// The graph as drawn (./backpropagation.tsx): its nodes and edges, and where the edge labels go.
export interface P { x: number; y: number }
export interface GraphNode { id: string; label: string; at: P; kind: 'in' | 'op' | 'out' }
export interface GraphEdge { id: Edge; from: string; to: string; name: string }

// The layout as fractions of the width (x) and pixels (y).
export function graphLayout(mode: Mode, w: number) {
  if (mode === 'basic') {
    const c = [0.08, 0.4, 0.7, 0.93].map(v => v * w);
    const nodes: GraphNode[] = [
      { id: 'x', label: 'x', at: { x: c[0], y: 40 }, kind: 'in' },
      { id: 'y', label: 'y', at: { x: c[0], y: 140 }, kind: 'in' },
      { id: 'add', label: '+', at: { x: c[1], y: 90 }, kind: 'op' },
      { id: 'z', label: 'z', at: { x: c[1], y: 185 }, kind: 'in' },
      { id: 'mul', label: '×', at: { x: c[2], y: 130 }, kind: 'op' },
      { id: 'L', label: 'L', at: { x: c[3], y: 130 }, kind: 'out' },
    ];
    const edges: GraphEdge[] = [
      { id: 'x', from: 'x', to: 'add', name: 'x' }, { id: 'y', from: 'y', to: 'add', name: 'y' },
      { id: 'a', from: 'add', to: 'mul', name: 'a' }, { id: 'z', from: 'z', to: 'mul', name: 'z' },
      { id: 'L', from: 'mul', to: 'L', name: 'L' },
    ];
    return { nodes, edges, h: 225 };
  }
  // z kept well clear of the edge x → (+), and (+) low, so that the labels of x → (+), (+) → (×) and z → (×) have room.
  const c = [0.07, 0.28, 0.4, 0.57, 0.8, 0.95].map(v => v * w);
  const nodes: GraphNode[] = [
    { id: 'x', label: 'x', at: { x: c[0], y: 40 }, kind: 'in' },
    { id: 'y', label: 'y', at: { x: c[0], y: 215 }, kind: 'in' },
    { id: 'z', label: 'z', at: { x: c[2], y: 105 }, kind: 'in' },
    { id: 'add1', label: '+', at: { x: c[1], y: 195 }, kind: 'op' },
    { id: 'mul2', label: '×', at: { x: c[3], y: 40 }, kind: 'op' },
    { id: 'mul1', label: '×', at: { x: c[3], y: 200 }, kind: 'op' },
    { id: 'add2', label: '+', at: { x: c[4], y: 115 }, kind: 'op' },
    { id: 'L', label: 'L', at: { x: c[5], y: 115 }, kind: 'out' },
  ];
  const edges: GraphEdge[] = [
    { id: 'x2', from: 'x', to: 'mul2', name: 'x' }, { id: 'x1', from: 'x', to: 'add1', name: 'x' },
    { id: 'y', from: 'y', to: 'add1', name: 'y' }, { id: 'z2', from: 'z', to: 'mul2', name: 'z' },
    { id: 'z1', from: 'z', to: 'mul1', name: 'z' }, { id: 'a', from: 'add1', to: 'mul1', name: 'a' },
    { id: 'c', from: 'mul2', to: 'add2', name: 'c' }, { id: 'b', from: 'mul1', to: 'add2', name: 'b' },
    { id: 'L', from: 'add2', to: 'L', name: 'L' },
  ];
  return { nodes, edges, h: 250 };
}

// Where each edge's two labels go: the value on the upper side of the edge, the gradient on the lower, centred, far enough
// out that the text (about 7.5px a character, 12px tall) clears the line however steep it is (half its width × |the
// normal's x| + half its height × |the normal's y|), and pushed further out, 2px at a time, while it would touch a node, an
// edge or a label already placed. Every label is placed, shown or not, so that none moves as the backward pass goes on.
export type Box = { x0: number; x1: number; y0: number; y1: number };
const textW = (t: string) => t.length * 7.5;
function nearSeg(p: P, q: P, b: Box) {
  for (let i = 0; i <= 50; i++) {
    const x = p.x + (q.x - p.x) * i / 50, y = p.y + (q.y - p.y) * i / 50;
    if (x > b.x0 && x < b.x1 && y > b.y0 && y < b.y1) return true;
  }
  return false;
}
function nearCircle(c: P, r: number, b: Box) {
  const x = Math.max(b.x0, Math.min(b.x1, c.x)), y = Math.max(b.y0, Math.min(b.y1, c.y));
  return Math.hypot(x - c.x, y - c.y) < r;
}
export function placeLabels(nodes: GraphNode[], edges: GraphEdge[], texts: { value: Partial<Record<Edge, string>>; grad: Partial<Record<Edge, string>> }, r: number) {
  const at = (id: string) => nodes.find(n => n.id === id)!.at;
  const placed: Box[] = [];
  const out = { value: {} as Partial<Record<Edge, P>>, grad: {} as Partial<Record<Edge, P>> };
  const free = (b: Box) => !nodes.some(n => nearCircle(n.at, r + 2, b)) && !edges.some(e => nearSeg(at(e.from), at(e.to), b))
    && !placed.some(o => b.x0 < o.x1 && o.x0 < b.x1 && b.y0 < o.y1 && o.y0 < b.y1);
  for (const kind of ['value', 'grad'] as const) for (const e of edges) {
    const text = texts[kind][e.id];
    if (text === undefined) continue;
    const p = at(e.from), q = at(e.to);
    const len = Math.hypot(q.x - p.x, q.y - p.y), ux = (q.x - p.x) / len, uy = (q.y - p.y) / len;
    const nx = uy, ny = -ux, side = (ny <= 0 ? 1 : -1) * (kind === 'value' ? 1 : -1);
    const mx = (p.x + q.x) / 2, my = (p.y + q.y) / 2, hw = textW(text) / 2;
    const d0 = hw * Math.abs(nx) + 6 * Math.abs(ny) + 5;
    const boxAt = (d: number): Box => { const cx = mx + nx * side * d, cy = my + ny * side * d; return { x0: cx - hw, x1: cx + hw, y0: cy - 6, y1: cy + 6 }; };
    let d = d0;
    for (let k = 0; k < 16; k++) if (free(boxAt(d0 + 2 * k))) { d = d0 + 2 * k; break; }
    placed.push(boxAt(d));
    out[kind][e.id] = { x: mx + nx * side * d, y: my + ny * side * d };
  }
  return out;
}

