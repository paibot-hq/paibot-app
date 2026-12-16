// integers/euclid's squares demo: the Euclidean algorithm on an a × b rectangle (a ≥ b), cutting squares off its long side.

export interface Division { a: number; b: number; q: number; r: number }

export function divisions(a: number, b: number): Division[] {
  const out: Division[] = [];
  while (b > 0) {
    const q = Math.floor(a / b), r = a % b;
    out.push({ a, b, q, r });
    [a, b] = [b, r];
  }
  return out;
}

export interface Square { x: number; y: number; side: number; step: number }
// The squares cut at each division, in units, the a-wide, b-tall rectangle's top-left corner at (0, 0).
export function squares(a: number, b: number): Square[] {
  const out: Square[] = [];
  let x = 0, y = 0, w = a, h = b;
  divisions(a, b).forEach((d, step) => {
    const s = Math.min(w, h);
    for (let k = 0; k < d.q; k++) {
      if (w >= h) out.push({ x: x + k * s, y, side: s, step });
      else out.push({ x, y: y + k * s, side: s, step });
    }
    if (w >= h) { x += d.q * s; w -= d.q * s; } else { y += d.q * s; h -= d.q * s; }
  });
  return out;
}
