// The numbers behind circle-solid/sector's angle demo (./sector.tsx), apart so that the tests can check them: a sector of
// radius r cm and central angle a°, its share of the circle a/360, its arc 2πr × a/360 and its area πr² × a/360, each
// a reduced fraction [numerator, denominator] (the arc and the area in units of π).

export const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
export function reduce(p: number, q: number): [number, number] { const g = gcd(p, q) || 1; return [p / g, q / g]; }

export function sector(a: number, r: number) {
  return { share: reduce(a, 360), arc: reduce(2 * r * a, 360), area: reduce(r * r * a, 360) };
}

// "1/8", "4", and with π: "4π", "π", "8π/3", "π/9" (a whole number as it is; π written before the denominator, so that
// "8π/3" cannot be read as 8/(3π)).
export const fracText = ([p, q]: readonly [number, number]) => (q === 1 ? String(p) : `${p}/${q}`);
export const piText = ([p, q]: readonly [number, number]) => `${p === 1 ? '' : p}π${q === 1 ? '' : `/${q}`}`;

// The central angle when the arc's end is dragged to `deg` (0° to 360°, counterclockwise from the start), in 5° steps from
// 5° to 360°. Dragging past the start does not wrap: from near 360° a little further gives 360°, and from near 5° a little
// back gives 5°.
export function dragAngle(prev: number, deg: number) {
  let a = Math.max(5, Math.min(360, Math.round(deg / 5) * 5));
  if (prev >= 270 && a <= 90) a = 360;
  else if (prev <= 90 && a >= 270) a = 5;
  return a;
}
