// shapes/cuboids's demo (net-fold): a cube's net of six 60px squares, a strip of four with one square above and one below
// (the 1-4-1 nets), folded up about every crease at once. Net coordinates: x right, y up (the strip is 60 ≤ y ≤ 120), z up
// out of the paper; the strip's second square is the base and stays put.

export type V3 = [number, number, number];
export const SIDE = 60;
export const NETS = {
  cross: { top: 1, bottom: 1 }, // the cross: both on the strip's 2nd square
  left: { top: 0, bottom: 0 }, // both on the 1st
  zigzag: { top: 0, bottom: 3 }, // the 1st above, the 4th below
} as const;
export type NetKey = keyof typeof NETS;

// The six faces: number (1 to 6: the top square, the strip left to right, the bottom square), the square (col, row; row 0
// is the top row), the face it hangs from, and its crease: a point on it and the direction from the crease into the face.
export interface Face { no: number; col: number; row: number; parent: number | null; hinge: V3; out: V3 }
export function faces(net: NetKey): Face[] {
  const { top, bottom } = NETS[net];
  const strip = (col: number): Face => col === 1
    ? { no: 3, col, row: 1, parent: null, hinge: [0, 0, 0], out: [0, 0, 0] }
    : col === 0 ? { no: 2, col, row: 1, parent: 3, hinge: [SIDE, 0, 0], out: [-1, 0, 0] }
    : { no: col + 2, col, row: 1, parent: col + 1, hinge: [SIDE * col, 0, 0], out: [1, 0, 0] };
  return [
    { no: 1, col: top, row: 0, parent: top + 2, hinge: [0, 2 * SIDE, 0], out: [0, 1, 0] },
    strip(0), strip(1), strip(2), strip(3),
    { no: 6, col: bottom, row: 2, parent: bottom + 2, hinge: [0, SIDE, 0], out: [0, -1, 0] },
  ];
}

// A face's corners in the flat net.
export const flatCorners = (face: Face): V3[] => {
  const x = face.col * SIDE, y = (2 - face.row) * SIDE;
  return [[x, y, 0], [x + SIDE, y, 0], [x + SIDE, y + SIDE, 0], [x, y + SIDE, 0]];
};

const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
// p turned by `angle` radians about the line through h in direction a (a unit vector), right-handed.
function rotate(p: V3, h: V3, a: V3, angle: number): V3 {
  const v: V3 = [p[0] - h[0], p[1] - h[1], p[2] - h[2]], c = Math.cos(angle), s = Math.sin(angle), k = a, kv = cross(k, v), kd = dot(k, v);
  return [0, 1, 2].map(i => h[i] + v[i] * c + kv[i] * s + k[i] * kd * (1 - c)) as V3;
}
// Folding a face up by `angle` about its crease: the axis is out × z, so the face rises toward +z.
const fold = (face: Face, p: V3, angle: number) => rotate(p, face.hinge, cross(face.out, [0, 0, 1]), angle);

// Every face's corners with each crease folded by `deg` degrees (0 flat, 90 a closed cube).
export function folded(net: NetKey, deg: number): V3[][] {
  const list = faces(net), byNo = new Map(list.map(f => [f.no, f]));
  const angle = (deg * Math.PI) / 180;
  return list.map(face => flatCorners(face).map(p => {
    let q = p;
    for (let f: Face | undefined = face; f && f.parent !== null; f = byNo.get(f.parent)) q = fold(f, q, angle);
    return q;
  }));
}

export const centroid = (pts: V3[]): V3 => [0, 1, 2].map(i => pts.reduce((s, p) => s + p[i], 0) / pts.length) as V3;

// The pairs of opposite faces once folded (by face number, smaller first).
export function oppositePairs(net: NetKey): [number, number][] {
  const cube = folded(net, 90).map(centroid), list = faces(net);
  const centre = centroid(cube), pairs: [number, number][] = [];
  for (let i = 0; i < 6; i++) for (let j = i + 1; j < 6; j++) {
    if ([0, 1, 2].every(k => Math.abs(cube[i][k] + cube[j][k] - 2 * centre[k]) < 1e-6)) pairs.push([list[i].no, list[j].no]);
  }
  return pairs.sort((p, q) => p[0] - q[0]);
}
export const oppositeOf = (net: NetKey, no: number) => {
  const pair = oppositePairs(net).find(p => p.includes(no));
  return pair ? (pair[0] === no ? pair[1] : pair[0]) : null;
};

// The view: turned YAW about z, then seen from above at ELEVATION (60° above the horizon: 30° off straight down).
// Screen x right, screen y up, and depth toward the viewer.
export const YAW = 20, ELEVATION = 60;
export function project([x, y, z]: V3): { x: number; y: number; depth: number } {
  const ya = (YAW * Math.PI) / 180, e = (ELEVATION * Math.PI) / 180;
  const cx = x - 90, cy = y - 90; // about the base's centre
  const xr = cx * Math.cos(ya) - cy * Math.sin(ya), yr = cx * Math.sin(ya) + cy * Math.cos(ya);
  return { x: xr, y: yr * Math.sin(e) + z * Math.cos(e), depth: -yr * Math.cos(e) + z * Math.sin(e) };
}

// The box that holds the drawing at every stage of folding (for a steady view).
export function bounds(net: NetKey) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let deg = 0; deg <= 90; deg += 2.25) {
    for (const face of folded(net, deg)) for (const p of face) {
      const q = project(p);
      x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y);
    }
  }
  return { x0, x1, y0, y1 };
}
