// The numbers behind circle-solid/sector's angle demo (./sector.tsx), apart so that the tests can check them: a sector of
// radius r cm and central angle a°, its share of the circle a/360, its arc 2πr × a/360 and its area πr² × a/360, each
// a reduced fraction [numerator, denominator] (the arc and the area in units of π).

export const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
export function reduce(p: number, q: number): [number, number] { const g = gcd(p, q) || 1; return [p / g, q / g]; }

export function sector(a: number, r: number) {
  return { share: reduce(a, 360), arc: reduce(2 * r * a, 360), area: reduce(r * r * a, 360) };
}

// "1/8", "4", and with π: "4π", "π", "8/3π" (a whole number as it is).
export const fracText = ([p, q]: readonly [number, number]) => (q === 1 ? String(p) : `${p}/${q}`);
export const piText = ([p, q]: readonly [number, number]) => (q === 1 ? (p === 1 ? 'π' : `${p}π`) : `${p}/${q}π`);
