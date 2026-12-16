// identities/inequality-proof's rectangle demo: a bed of area 16, x by 16/x; its fence 2(x + 16/x) and the arithmetic
// and geometric means of x and 16/x (the latter always 4).

export const AREA = 16, X_MIN = 1, X_MAX = 16;
export const other = (x: number) => AREA / x;
export const fence = (x: number) => 2 * (x + AREA / x);
export const am = (x: number) => (x + AREA / x) / 2;
export const gm = (x: number) => Math.sqrt(x * (AREA / x));
// A whole number as it is, anything else to at most 2 decimals (5.33, 8.5).
export const num = (v: number) => String(Number(v.toFixed(2)));
