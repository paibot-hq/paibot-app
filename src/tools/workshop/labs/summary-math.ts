// 課題7「データを要約する」's data and sums. Eight made-up cafes scored out of 10 in five columns, chosen so that every column has
// mean 6 and variance 5, 味 and 接客 have covariance 4 (so eigenvalues 9 and 1, along the two diagonals), and
// two principal components (the first three columns together, the last two together) keep 91% of the five.

export const COLUMNS = ['味', '接客', '雰囲気', '駅の近さ', '営業時間の長さ'] as const;
export const SHOPS: readonly { name: string; scores: readonly number[] }[] = [
  { name: 'A', scores: [3, 3, 5, 4, 4] }, { name: 'B', scores: [7, 8, 9, 9, 9] }, { name: 'C', scores: [8, 8, 6, 6, 6] }, { name: 'D', scores: [6, 5, 6, 10, 10] },
  { name: 'E', scores: [8, 5, 7, 5, 5] }, { name: 'F', scores: [4, 4, 2, 5, 6] }, { name: 'G', scores: [9, 10, 9, 3, 3] }, { name: 'H', scores: [3, 5, 4, 6, 5] },
];
export const column = (at: number) => SHOPS.map(shop => shop.scores[at]);

export const mean = (values: readonly number[]) => values.reduce((s, v) => s + v, 0) / values.length;
export const covariance = (a: readonly number[], b: readonly number[]) => {
  const ma = mean(a), mb = mean(b);
  return mean(a.map((v, i) => (v - ma) * (b[i] - mb)));
};
export const variance = (values: readonly number[]) => covariance(values, values);
export const covarianceMatrix = (columns: readonly (readonly number[])[]) => columns.map(a => columns.map(b => covariance(a, b)));

// Lesson 2: three columns that tell the shops apart more or less well.
export const SPREADS: readonly { name: string; values: readonly number[] }[] = [
  { name: '味', values: column(0) },
  { name: '水のおいしさ', values: [6, 6, 6, 7, 5, 6, 6, 6] },
  { name: '混みぐあい', values: [2, 10, 9, 3, 10, 2, 9, 3] },
];

// Lesson 4: the shops' 味 and 接客 (from the mean) seen along a direction, and the matrix applied to it.
export const PAIR = SHOPS.map(shop => [shop.scores[0] - 6, shop.scores[1] - 6] as const);
export const along = (degrees: number) => {
  const r = degrees * Math.PI / 180;
  return [Math.cos(r), Math.sin(r)] as const;
};
export const shadows = (degrees: number) => { const [x, y] = along(degrees); return PAIR.map(p => p[0] * x + p[1] * y); };
export const PAIR_MATRIX = [[5, 4], [4, 5]] as const;
export const apply = (v: readonly [number, number]) => PAIR_MATRIX.map(row => row[0] * v[0] + row[1] * v[1]) as [number, number];

// Eigenvalues (largest first) and eigenvectors of a symmetric matrix, by Jacobi rotations; each vector's largest entry is positive.
export function eigen(matrix: readonly (readonly number[])[]) {
  const n = matrix.length, a = matrix.map(row => [...row]);
  const v: number[][] = a.map((_, i) => a.map((__, j) => (i === j ? 1 : 0)));
  for (let sweep = 0; sweep < 60; sweep++) for (let p = 0; p < n; p++) for (let q = p + 1; q < n; q++) {
    if (Math.abs(a[p][q]) < 1e-13) continue;
    const angle = 0.5 * Math.atan2(2 * a[p][q], a[q][q] - a[p][p]), c = Math.cos(angle), s = Math.sin(angle);
    for (let k = 0; k < n; k++) [a[k][p], a[k][q]] = [c * a[k][p] - s * a[k][q], s * a[k][p] + c * a[k][q]];
    for (let k = 0; k < n; k++) [a[p][k], a[q][k]] = [c * a[p][k] - s * a[q][k], s * a[p][k] + c * a[q][k]];
    for (let k = 0; k < n; k++) [v[k][p], v[k][q]] = [c * v[k][p] - s * v[k][q], s * v[k][p] + c * v[k][q]];
  }
  return a.map((row, i) => {
    const vector = v.map(line => line[i]);
    const sign = Math.sign(vector.reduce((most, x) => (Math.abs(x) > Math.abs(most) ? x : most), 0));
    return { value: row[i], vector: vector.map(x => x * sign) };
  }).sort((x, y) => y.value - x.value);
}

// Lesson 5: the five columns' principal components, and the shops on the first two.
export const COMPONENTS = eigen(covarianceMatrix(COLUMNS.map((_, i) => column(i))));
export const TOTAL = COMPONENTS.reduce((s, c) => s + c.value, 0);
export const PLACES = SHOPS.map(shop => COMPONENTS.slice(0, 2).map(({ vector }) => shop.scores.reduce((s, v, i) => s + (v - mean(column(i))) * vector[i], 0)) as [number, number]);
