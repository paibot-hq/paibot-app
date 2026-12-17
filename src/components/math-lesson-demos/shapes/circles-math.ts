// shapes/circles's demo (chord): two points P and Q on a circle of radius 5 cm, at angles (degrees, counter-clockwise from
// the right) in steps of 15°.

export const RADIUS = 5;
export const STEP = 15;
export const START = { p: 150, q: 15 };

const mod360 = (x: number) => ((x % 360) + 360) % 360;
// The angle at the centre between P and Q (0 to 180).
export const gap = (p: number, q: number) => { const d = mod360(q - p); return d > 180 ? 360 - d : d; };
// The length of PQ.
export const chord = (p: number, q: number) => 2 * RADIUS * Math.sin((gap(p, q) * Math.PI) / 360);
// "9.2": one decimal place.
export const lengthText = (x: number) => (Math.round(x * 10) / 10).toFixed(1);
export const isDiameter = (p: number, q: number) => gap(p, q) === 180;
export const samePoint = (p: number, q: number) => gap(p, q) === 0;
// The angle nearest a point (dx right, dy up from the centre), in steps of 15°, from 0 to 345.
export const angleAt = (dx: number, dy: number) => mod360(Math.round((Math.atan2(dy, dx) * 180) / Math.PI / STEP) * STEP);
export const opposite = (p: number) => mod360(p + 180);
export const turnBy = (a: number, steps: number) => mod360(a + steps * STEP);
