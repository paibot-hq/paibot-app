// The maps behind linear-map/kernel-image's squash demo (./kernel-image.tsx), tested in tests/unit/math-demos-g3.test.mjs.

type V = readonly [number, number];
export type M2 = readonly [readonly [number, number], readonly [number, number]];
// A subspace of the plane: {0}, the line through 0 along `dir`, or the whole plane.
export type Sub = { kind: 'zero' } | { kind: 'line'; dir: V } | { kind: 'plane' };

export interface LinMap { key: 'squash' | 'shadow' | 'rotate' | 'zero'; A: M2; ker: Sub; im: Sub }
export const MAPS: readonly LinMap[] = [
  { key: 'squash', A: [[1, -1], [2, -2]], ker: { kind: 'line', dir: [1, 1] }, im: { kind: 'line', dir: [1, 2] } },
  { key: 'shadow', A: [[1, 0], [0, 0]], ker: { kind: 'line', dir: [0, 1] }, im: { kind: 'line', dir: [1, 0] } },
  { key: 'rotate', A: [[0, -1], [1, 0]], ker: { kind: 'zero' }, im: { kind: 'plane' } },
  { key: 'zero', A: [[0, 0], [0, 0]], ker: { kind: 'plane' }, im: { kind: 'zero' } },
];

export const apply = (A: M2, x: V): [number, number] => [A[0][0] * x[0] + A[0][1] * x[1], A[1][0] * x[0] + A[1][1] * x[1]];
export const dim = (s: Sub) => (s.kind === 'zero' ? 0 : s.kind === 'line' ? 1 : 2);
