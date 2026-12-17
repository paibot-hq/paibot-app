// The numbers behind similarity/similarity's scale demo (./similarity.tsx), apart so that the tests can check them: the
// triangle A(0, 0), B(4, 0), C(1, 3) (base 4, height 3, area 6) enlarged by k about A.

export const BASE = { B: [4, 0] as [number, number], C: [1, 3] as [number, number], base: 4, height: 3, area: 6 };

// The scale factor goes from 0.5 to KMAX, and the view holds the triangle at KMAX with room for the labels (B′ at x = 12,
// C′ at y = 9).
export const KMAX = 3;
export const VIEW = { XL: -0.5, XR: 12.8, YB: -0.5, YT: 9.5 };

export function scaled(k: number) {
  return { B: [4 * k, 0] as [number, number], C: [k, 3 * k] as [number, number], base: 4 * k, height: 3 * k, area: 6 * k * k, areaRatio: k * k };
}

// A number to at most two decimal places, without trailing zeros (13.5, 2.25, 6).
export const short = (x: number) => String(Math.round(x * 100) / 100);
