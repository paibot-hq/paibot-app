// expansion/cubic's cube demo: a cube of edge a + b cut into 8 boxes, (a + b)³ = a³ + 3a²b + 3ab² + b³.

export type Kind = 'a3' | 'a2b' | 'ab2' | 'b3';
export const KINDS: Kind[] = ['a3', 'a2b', 'ab2', 'b3'];
export interface Piece { kind: Kind; at: [number, number, number]; size: [number, number, number]; side: [0 | 1, 0 | 1, 0 | 1] }

// The 8 boxes (side[k] = 1 on the b part of axis k). Across (axes 0, 1) the a part is the near one, after the b part;
// upward (axis 2) the a part is below.
export function pieces(a: number, b: number): Piece[] {
  const out: Piece[] = [];
  for (let i = 0; i < 8; i++) {
    const side = [i & 1, (i >> 1) & 1, (i >> 2) & 1] as [0 | 1, 0 | 1, 0 | 1];
    const bs = side[0] + side[1] + side[2];
    out.push({
      kind: KINDS[bs],
      at: [side[0] ? 0 : b, side[1] ? 0 : b, side[2] ? a : 0],
      size: side.map(s => (s ? b : a)) as [number, number, number],
      side,
    });
  }
  return out;
}

export const volume = (kind: Kind, a: number, b: number) => ({ a3: a ** 3, a2b: a * a * b, ab2: a * b * b, b3: b ** 3 })[kind];
export const COUNT: Record<Kind, number> = { a3: 1, a2b: 3, ab2: 3, b3: 1 };
// a, b in halves: volumes in eighths, shown to at most 3 decimals (27, 3.375).
export const num = (x: number) => String(Math.round(x * 1000) / 1000);
