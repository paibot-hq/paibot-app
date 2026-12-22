import { ROOMS } from './rent-math.ts';

// 課題2「予測を良くする」's sums. Lessons 1-4 use one weight and one room (area counted in 10 m², so x = 1, rent 3): the
// prediction is w and the squared error (w − 3)². Lesson 5 trains w and b on the eight rooms of 課題1, whose best line is
// y = 2x + 2 when the area is counted in 10 m².

export const TARGET = 3;
export const loss = (w: number) => (w - TARGET) ** 2;
export const slope = (w: number) => 2 * (w - TARGET);
// The average slope between w and w + h.
export const slopeOver = (w: number, h: number) => (loss(w + h) - loss(w)) / h;
export const descend = (w: number, rate: number) => w - rate * slope(w);
export function path(start: number, rate: number, steps: number) {
  const points = [start];
  for (let i = 0; i < steps; i++) points.push(descend(points[i], rate));
  return points;
}

export interface Line { w: number; b: number }
export const DATA = ROOMS.map(room => ({ x: room.area / 10, y: room.rent }));
const mean = (values: number[]) => values.reduce((sum, v) => sum + v, 0) / values.length;
// predicted − actual, per room
const over = ({ w, b }: Line) => DATA.map(({ x, y }) => w * x + b - y);
export const trainLoss = (line: Line) => mean(over(line).map(d => d * d));
export const gradient = (line: Line): Line => {
  const d = over(line);
  return { w: 2 * mean(d.map((v, i) => v * DATA[i].x)), b: 2 * mean(d) };
};
export const RATE = 0.05;
export function train(line: Line, steps: number, rate = RATE): Line {
  let at = line;
  for (let i = 0; i < steps; i++) {
    const g = gradient(at);
    at = { w: at.w - rate * g.w, b: at.b - rate * g.b };
  }
  return at;
}
