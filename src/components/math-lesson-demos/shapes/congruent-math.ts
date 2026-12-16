// shapes/congruent's demo (overlay): triangle ABC (sides AB 86, BC 120, CA 103 px, in the ratio 5 : 6 : 7) and a congruent
// copy DEF that can be slid, turned in steps of 30° and flipped. Page coordinates (px, y down).

export type Pt = readonly [number, number];
export const AB = 86, BC = 120, CA = 103;
export const LEFT: Pt = [90, 130]; // ABC's centroid
export const RIGHT: Pt = [230, 130]; // where DEF's centroid starts
export const START = { at: RIGHT, turn: 120, flip: true };
export const NEAR_PX = 10;
export const BOUNDS = { x: [84, 236], y: [84, 176] } as const; // where DEF's centroid may go

// A, B, C relative to the centroid: BC along the bottom, A above.
const ax = (AB * AB - CA * CA + BC * BC) / (2 * BC), ay = Math.sqrt(AB * AB - ax * ax);
const raw: Pt[] = [[ax, -ay], [0, 0], [BC, 0]];
const g: Pt = [(raw[0][0] + raw[1][0] + raw[2][0]) / 3, (raw[0][1] + raw[1][1] + raw[2][1]) / 3];
export const SHAPE: readonly Pt[] = raw.map(([x, y]) => [x - g[0], y - g[1]] as const);

// Which vertex of DEF lands on A, B, C when they fit: A↔F, B↔D, C↔E (not in alphabetical order).
export const NAMES = ['F', 'D', 'E'] as const; // NAMES[i] is the copy of ABC's vertex i
export const MATCH: Record<'A' | 'B' | 'C', 'D' | 'E' | 'F'> = { A: 'F', B: 'D', C: 'E' };

const mod360 = (x: number) => ((x % 360) + 360) % 360;
// The copy's vertices: each of ABC's (relative to the centroid) mirrored left-right when flipped, then turned `turn`
// degrees clockwise on the page, then moved to `at`.
export function placeCopy(at: Pt, turn: number, flip: boolean): Pt[] {
  const t = (turn * Math.PI) / 180, c = Math.cos(t), s = Math.sin(t);
  return SHAPE.map(([x0, y]) => {
    const x = flip ? -x0 : x0;
    return [at[0] + x * c - y * s, at[1] + x * s + y * c] as const;
  });
}
// Turning the copy (clockwise positive); flipping it about a vertical line through its centroid on the page, which also
// mirrors the turn.
export const turned = (turn: number, by: number) => mod360(turn + by);
export const flipped = (state: { turn: number; flip: boolean }) => ({ turn: mod360(-state.turn), flip: !state.flip });

export const clampAt = ([x, y]: Pt): Pt => [Math.min(BOUNDS.x[1], Math.max(BOUNDS.x[0], x)), Math.min(BOUNDS.y[1], Math.max(BOUNDS.y[0], y))];
const near = (at: Pt) => Math.hypot(at[0] - LEFT[0], at[1] - LEFT[1]) <= NEAR_PX;
const upright = (turn: number) => { const d = mod360(turn); return Math.min(d, 360 - d) <= 5; };
// 'fit' when the copy is near ABC with the same turn (within 5°) and not flipped (it snaps on); when near but flipped,
// 'flip' if flipping alone would make it fit, else 'flipTurn' (flip, then turn); 'turn' when near, not flipped, but
// turned; else null.
export function status(at: Pt, turn: number, flip: boolean): 'fit' | 'flip' | 'flipTurn' | 'turn' | null {
  if (!near(at)) return null;
  if (flip) return upright(flipped({ turn, flip }).turn) ? 'flip' : 'flipTurn';
  return upright(turn) ? 'fit' : 'turn';
}

// Corresponding sides once they fit: AB↔FD, BC↔DE, CA↔EF.
export const SIDES = [['AB', 'FD'], ['BC', 'DE'], ['CA', 'EF']] as const;
