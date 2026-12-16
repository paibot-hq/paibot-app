// division/basic's share-group demo: n ÷ b with n a multiple of b, as sharing among b plates (one each per round) or as
// taking b at a time onto a new plate.

export type Scene = 'share' | 'group';

// Where dot i (0 ≤ i < n) goes once dealt: dots are taken from the end of the pile, b per round. In "share" the j-th dot
// of round r goes onto plate j as its r-th dot; in "group" onto plate r as its j-th dot.
export function placeOf(i: number, n: number, b: number, scene: Scene) {
  const k = n - 1 - i, round = Math.floor(k / b), j = k % b;
  return scene === 'share' ? { round, plate: j, slot: round } : { round, plate: round, slot: j };
}

// Changing b keeps the quotient: n becomes b × (n / b), at most 9b.
export const refit = (n: number, b: number, b2: number) => b2 * Math.min(9, Math.max(1, Math.round(n / b)));
