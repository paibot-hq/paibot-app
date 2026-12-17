// graphs/line-graph's stretch demo: the same temperatures on three vertical scales (0–30 by 5; 10–30 by 2 and 10–26 by
// 1 above a zigzag break). The differences between neighbours do not depend on the scale.

export const HOURS = [6, 8, 10, 12, 14, 16];
export const TEMPS = [12, 15, 20, 24, 25, 21];
export const AXIS = 200; // px
export const BREAK = 24; // px between 0 and 10 on a broken axis

export interface Scale { top: number; broken: boolean; labels: number[] }
export const SCALES: Scale[] = [
  { top: 30, broken: false, labels: [0, 5, 10, 15, 20, 25, 30] },
  { top: 30, broken: true, labels: [0, 10, 14, 18, 22, 26, 30] },
  { top: 26, broken: true, labels: [0, 10, 12, 14, 16, 18, 20, 22, 24, 26] },
];
// The minor marks of each scale (5, 2 and 1 degrees).
export const STEPS = [5, 2, 1];

// Height in px above the bottom of the axis for a value.
export function height(scale: Scale, v: number) {
  if (!scale.broken) return (v / scale.top) * AXIS;
  if (v <= 0) return 0;
  if (v < 10) return (v / 10) * BREAK; // only 0 is drawn there
  return BREAK + ((v - 10) / (scale.top - 10)) * (AXIS - BREAK);
}

export const diffs = () => TEMPS.slice(1).map((t, i) => t - TEMPS[i]);
export const biggest = () => { const d = diffs().map(Math.abs); return d.indexOf(Math.max(...d)); };
