// The numbers behind similarity/similarity's scale demo (./similarity.tsx), apart so that the tests can check them: the
// triangle A(0, 0), B(4, 0), C(1, 3) (base 4, height 3, area 6) enlarged by k about A.

export const BASE = { B: [4, 0] as [number, number], C: [1, 3] as [number, number], base: 4, height: 3, area: 6 };

export function scaled(k: number) {
  return { B: [4 * k, 0] as [number, number], C: [k, 3 * k] as [number, number], base: 4 * k, height: 3 * k, area: 6 * k * k, areaRatio: k * k };
}

// A number to at most two decimal places, without trailing zeros (13.5, 2.25, 6).
export const short = (x: number) => String(Math.round(x * 100) / 100);
