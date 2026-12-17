// shapes/parallel-drawing's demo (slide): line a through (80, 180) rising 10° to the right, triangle ruler 1 (legs 87 and
// 50px) sliding along ruler 2 (the rail, perpendicular to line a). Page coordinates (px, y down); 40px = 1 cm.

export type Pt = readonly [number, number];
export const W = 320, H = 240;
export const ORIGIN: Pt = [80, 180];
export const TILT = 10; // line a's slope, degrees
export const PX_PER_CM = 40;
export const STEP = 10; // px a slide
export const MAX_SLIDE = 80;
export const MAX_SLIDE_TURNING = 40;
export const TURN_PER_STEP = 3; // degrees, when ruler 1 is turned by mistake
export const MIN_GAP = 20; // px; closer lines get no width label
export const MAX_LINES = 4;
// Where the widths are measured (page x on line a). Not at 1/4 of the width as first planned: x = 80 is the rail itself,
// under both rulers, so both stations are to the right of the rulers.
export const STATIONS = [200, 290];

const rad = (d: number) => (d * Math.PI) / 180;
// Direction of line a (to the right, rising), and of the rail (perpendicular to a, upward).
export const ALONG: Pt = [Math.cos(rad(TILT)), -Math.sin(rad(TILT))];
export const UP: Pt = [-Math.sin(rad(TILT)), -Math.cos(rad(TILT))];
const add = (p: Pt, q: Pt, k = 1): Pt => [p[0] + q[0] * k, p[1] + q[1] * k];
const turnVec = (v: Pt, deg: number): Pt => { const c = Math.cos(rad(deg)), s = Math.sin(rad(deg)); return [v[0] * c - v[1] * s, v[0] * s + v[1] * c]; };

// Ruler 1 after sliding `slide` px up the rail, turned counter-clockwise by `turn` degrees about the end of its short leg,
// which stays on the rail (so the corner swings away from ruler 2 and the two rulers never overlap): the corner, the end
// of the long leg (87px, along line a when not turned) and the end of the short leg (50px, along the rail).
export function ruler1(slide: number, turn = 0): { corner: Pt; long: Pt; short: Pt; dir: Pt } {
  const short = add(ORIGIN, UP, slide + 50), dir = turnVec(ALONG, -turn), up = turnVec(UP, -turn);
  const corner = add(short, up, -50);
  return { corner, long: add(corner, dir, 87), short, dir };
}
// How far a point lies to the right of the rail (the line through ORIGIN along UP), in px; negative is ruler 2's side.
export const rightOfRail = (p: Pt) => (p[0] - ORIGIN[0]) * -UP[1] + (p[1] - ORIGIN[1]) * UP[0];
// Ruler 2 (fixed): right angle 10px below line a on the rail, long leg 121px up the rail, short leg 70px to the left.
export const RULER2 = (() => { const corner = add(ORIGIN, UP, -10); return { corner, long: add(corner, UP, 121), short: add(corner, ALONG, -70) }; })();

// The turn ruler 1 has after sliding `slide` px when it is turned by mistake.
export const turnAt = (slide: number, turning: boolean) => (turning ? (slide / STEP) * TURN_PER_STEP : 0);

// A drawn line: a point on it and its direction.
export interface Line { p: Pt; dir: Pt }
export const LINE_A: Line = { p: ORIGIN, dir: ALONG };

// How far up the rail direction (perpendicular to a) from the point of line a at page-x `x` the line lies.
export function offsetAt(line: Line, x: number) {
  const q = add(ORIGIN, ALONG, (x - ORIGIN[0]) / ALONG[0]); // the point of line a above x
  // Solve q + t·UP = line.p + u·line.dir for t.
  const det = UP[0] * -line.dir[1] - UP[1] * -line.dir[0];
  const rx = line.p[0] - q[0], ry = line.p[1] - q[1];
  return (rx * -line.dir[1] - ry * -line.dir[0]) / det;
}

// The widths between neighbouring lines (line a first, then the drawn ones from nearest to farthest), measured at the two
// stations: in px, with whether both stations agree (parallel) and whether the gap is wide enough to label.
export function gaps(lines: readonly Line[]) {
  const all = [LINE_A, ...lines].map(line => ({ line, at: STATIONS.map(x => offsetAt(line, x)) }))
    .sort((p, q) => (p.at[0] + p.at[1]) - (q.at[0] + q.at[1]));
  return all.slice(1).map((next, i) => {
    const prev = all[i], w = STATIONS.map((_, k) => next.at[k] - prev.at[k]);
    return { from: prev.line, to: next.line, fromAt: prev.at, widths: w, parallel: Math.abs(w[0] - w[1]) < 0.5, labelled: Math.min(w[0], w[1]) >= MIN_GAP };
  });
}
export const cmText = (px: number) => (Math.round((px / PX_PER_CM) * 10) / 10).toFixed(1);

// The part of a line inside the figure (for drawing): its two ends on the frame.
export function clipLine(line: Line, w = W, h = H): [Pt, Pt] | null {
  let lo = -Infinity, hi = Infinity;
  const [px, py] = line.p, [dx, dy] = line.dir;
  for (const [p, d, min, max] of [[px, dx, 0, w], [py, dy, 0, h]] as const) {
    if (Math.abs(d) < 1e-12) { if (p < min || p > max) return null; continue; }
    const t1 = (min - p) / d, t2 = (max - p) / d;
    lo = Math.max(lo, Math.min(t1, t2)); hi = Math.min(hi, Math.max(t1, t2));
  }
  return lo <= hi ? [add(line.p, line.dir, lo), add(line.p, line.dir, hi)] : null;
}

// The new list of drawn lines (at most 4: the oldest goes).
export const withLine = (lines: readonly Line[], line: Line) => [...lines, line].slice(-MAX_LINES);
