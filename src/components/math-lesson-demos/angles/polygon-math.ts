// The numbers behind angles/polygon's turn demo (./polygon.tsx), apart so that the tests can check them. A polygon is
// inscribed in a circle and given by its central angles: gaps[i] is the arc (degrees) from vertex i to vertex i + 1,
// counterclockwise, so the gaps add up to 360 and the polygon never has a dent.

export const regularGaps = (n: number) => Array.from({ length: n }, () => 360 / n);

// Random gaps, each an even number of degrees and at least 20 (so every interior angle is a whole number of degrees):
// 20 each, and the (360 − 20n) / 2 two-degree pieces left handed out at random.
export function randomGaps(n: number, random: () => number = Math.random) {
  const gaps = Array.from({ length: n }, () => 20);
  for (let k = 0; k < (360 - 20 * n) / 2; k++) gaps[Math.min(n - 1, Math.floor(random() * n))] += 2;
  return gaps;
}

// Where vertex i is on the circle (degrees, counterclockwise from the right), vertex 0 at the top.
export const vertexAngles = (gaps: readonly number[], start = 90) => gaps.map((_, i) => start + gaps.slice(0, i).reduce((s, g) => s + g, 0));

// The interior angle at vertex i: half the arc it stands on, 360 − (the two gaps beside it).
export const interiorAngle = (gaps: readonly number[], i: number) => 180 - (gaps[(i - 1 + gaps.length) % gaps.length] + gaps[i]) / 2;
export const exteriorAngle = (gaps: readonly number[], i: number) => 180 - interiorAngle(gaps, i);
// The direction of side i (from vertex i to vertex i + 1): the exterior angle at vertex i turns side i − 1 into side i.
export const sideHeading = (gaps: readonly number[], i: number, start = 90) => vertexAngles(gaps, start)[i] + gaps[i] / 2 + 90;

export const interiorSum = (n: number) => 180 * (n - 2);

// A whole number of degrees as it is, otherwise to one decimal place (128.6).
export const degText = (x: number) => (Math.abs(x - Math.round(x)) < 1e-9 ? String(Math.round(x)) : x.toFixed(1));
