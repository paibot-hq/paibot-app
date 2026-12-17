// measurement/circumference's demo (unroll): a circle of diameter d rolled once along a line. The diameters offered are
// 3 to 8 cm in 0.5 cm steps without 6 (the practice problem's circle).

export const DIAMETERS: readonly number[] = Array.from({ length: 11 }, (_, i) => 3 + i * 0.5).filter(d => d !== 6);
export const START_DIAMETER = 4;

// The circumference as the lesson computes it (× 3.14), to two decimal places, as text ("12.56").
export const circumferenceText = (d: number) => (Math.round(d * 314) / 100).toFixed(2);
// The true circumference (what one roll lays down).
export const circumference = (d: number) => Math.PI * d;
// What is left after 3 diameters, as a share of a diameter (about 0.14 for every circle).
export const leftover = (d: number) => (circumference(d) - 3 * d) / d;

// The diameter one step up or down the list (the same one at an end).
export function nextDiameter(d: number, dir: 1 | -1) {
  const i = DIAMETERS.indexOf(d);
  return DIAMETERS[Math.min(DIAMETERS.length - 1, Math.max(0, i + dir))];
}

// "4" or "4.5" (no trailing ".0").
export const numText = (x: number) => (Number.isInteger(x) ? String(x) : x.toFixed(1));

// The roll at progress u (0 to 1) for a circle whose left end starts at x0 (px) with `px` pixels a cm: the centre's x, how
// far it has turned (radians, clockwise), and where the marked point is (it starts touching the line).
export function rollAt(d: number, u: number, x0: number, px: number) {
  const r = (d / 2) * px, travelled = circumference(d) * px * u, angle = travelled / r;
  const cx = x0 + r + travelled;
  // The mark starts at the bottom; turning clockwise by `angle` (screen y down) moves it to angle 90° + angle.
  return { cx, r, angle, markX: cx + r * Math.cos(Math.PI / 2 + angle), markDy: r * Math.sin(Math.PI / 2 + angle) };
}
