// The numbers behind coordinate-geometry/line's distance demo (./line.tsx), apart so that the tests can check them: the
// line ax + by + c = 0, the point P(x0, y0), the distance |ax0 + by0 + c| / √(a² + b²) and the foot H of the perpendicular.

export const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));

export function foot(a: number, b: number, c: number, x0: number, y0: number): [number, number] {
  const k = (a * x0 + b * y0 + c) / (a * a + b * b);
  return [x0 - k * a, y0 - k * b];
}

// n = s²·t with t square-free.
export function squareFree(n: number) {
  let s = 1, t = n;
  for (let p = 2; p * p <= t; p++) while (t % (p * p) === 0) { t /= p * p; s *= p; }
  return { s, t };
}

// The distance |num| / √den2 written exactly: a fraction when √den2 is whole ("13/5"), otherwise the surd form num/√den2
// and its rationalized, simplified form (3/√10 → "3√10/10"), with its decimal value.
export function distanceText(num: number, den2: number) {
  num = Math.abs(num);
  const value = num / Math.sqrt(den2);
  const { s, t } = squareFree(den2);
  const frac = (p: number, q: number, surd = '') => { const g = gcd(p, q) || 1; p /= g; q /= g; return q === 1 ? `${p === 1 && surd ? '' : p}${surd}` : `${p === 1 && surd ? '' : p}${surd}/${q}`; };
  if (t === 1) return { exact: frac(num, s), surd: null as string | null, value, whole: true };
  // num / (s√t) = num√t / (s·t)
  return { exact: frac(num, s * t, `√${t}`), surd: `${num}/√${den2}`, value, whole: false };
}

// The part of the line ax + by + c = 0 inside the box [lo, hi]², or null when it misses the box.
export function clipLine(a: number, b: number, c: number, lo: number, hi: number): [[number, number], [number, number]] | null {
  const found: [number, number][] = [];
  const add = (x: number, y: number) => {
    if (x < lo - 1e-9 || x > hi + 1e-9 || y < lo - 1e-9 || y > hi + 1e-9) return;
    if (!found.some(([u, v]) => Math.abs(u - x) < 1e-9 && Math.abs(v - y) < 1e-9)) found.push([x, y]);
  };
  if (b !== 0) for (const x of [lo, hi]) add(x, -(a * x + c) / b);
  if (a !== 0) for (const y of [lo, hi]) add(-(b * y + c) / a, y);
  if (found.length < 2) return null;
  return [found[0], found[found.length - 1]];
}
