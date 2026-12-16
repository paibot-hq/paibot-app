// inequality/linear's flip demo: two points a, b and their images c·a, c·b; the sign between them.

export const A_RANGE = 5, C_RANGE = 2;
export const sign = (u: number, v: number) => (u < v ? '<' : u > v ? '>' : '=');
// Numbers in halves, with a true minus sign.
export const num = (v: number) => (Object.is(v, -0) || v === 0 ? '0' : String(v).replace('-', '−'));
export const snap = (v: number, lo = -A_RANGE, hi = A_RANGE) => Math.min(hi, Math.max(lo, Math.round(v * 2) / 2));
