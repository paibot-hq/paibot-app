// The numbers behind nn/backpropagation's graph-walker demo (./backpropagation.tsx), apart so that the tests can check them
// (../../backpropagation-demo.test.mjs). The graph L = (x + y) × z, or with the branch L = (x + y) × z + x × z.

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

// The backward pass a node at a time, from the output: what each step sends down which edge, and the rule it uses.
export function backwardSteps(mode: Mode, { x, y, z }: Inputs): Step[] {
  const a = x + y;
  if (mode === 'basic') {
    const ga = 1 * z;
    return [
      { rule: '出力から始める：∂L/∂L = 1', grads: { L: 1 } },
      { rule: `乗算は相手の値を掛ける：a へ 1 × z = ${s(ga)}、z へ 1 × a = ${s(a)}`, grads: { a: ga, z: a } },
      { rule: `加算はそのまま流す：x と y へ ${s(ga)}`, grads: { x: ga, y: ga } },
    ];
  }
  const ga = 1 * z;
  return [
    { rule: '出力から始める：∂L/∂L = 1', grads: { L: 1 } },
    { rule: '加算はそのまま流す：b と c へ 1', grads: { b: 1, c: 1 } },
    { rule: `乗算は相手の値を掛ける：a へ 1 × z = ${s(ga)}、z へ 1 × a = ${s(a)}`, grads: { a: ga, z1: a } },
    { rule: `乗算は相手の値を掛ける：x へ 1 × z = ${s(z)}、z へ 1 × x = ${s(x)}`, grads: { x2: z, z2: x } },
    { rule: `加算はそのまま流す：x と y へ ${s(ga)}`, grads: { x1: ga, y: ga } },
    { rule: `分かれた道の勾配は足し合わせる：∂L/∂x = ${s(ga)} + ${term(z)} = ${s(ga + z)}、∂L/∂z = ${s(a)} + ${term(x)} = ${s(a + x)}`, grads: {} },
  ];
}

// The gradients of the inputs (the sums over every path).
export function inputGrads(mode: Mode, { x, y, z }: Inputs) {
  const a = x + y;
  return mode === 'basic' ? { dx: z, dy: z, dz: a } : { dx: z + z, dy: z, dz: a + x };
}
