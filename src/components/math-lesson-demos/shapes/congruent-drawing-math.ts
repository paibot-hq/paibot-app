// shapes/congruent-drawing's demo (compass): side BC fixed at 7 cm, AB and CA (1 to 8 cm, steps of 0.5) as compass openings
// about B and C. The meeting point above BC is vertex A.

import { meet, type Meet } from './compass-drawing-math.ts';

export const BC = 7;
export const START = { ab: 4, ca: 6 };
export const MIN = 1;
export const MAX = 8;

export const vertexA = (ab: number, ca: number): Meet => meet(BC, ab, ca);
// 'triangle' when the arcs meet above BC, 'onLine' when they meet only on line BC (or its extension), 'none' when not at all.
export function outcome(ab: number, ca: number): 'triangle' | 'onLine' | 'none' {
  const m = vertexA(ab, ca);
  return m.kind === 'point' ? 'triangle' : m.kind === 'line' ? 'onLine' : 'none';
}
