// 課題1「家賃を予測する」's data and the few sums its lessons and demos show. Eight made-up rooms, chosen so that the
// least-squares line is exactly y = 0.2x + 2 (rent in 万円, area in m²), whose mean squared error is 0.1575.

export interface Room { area: number; rent: number }

export const ROOMS: readonly Room[] = [
  { area: 18, rent: 5.4 }, { area: 22, rent: 6.0 }, { area: 25, rent: 7.4 }, { area: 30, rent: 8.3 },
  { area: 34, rent: 8.4 }, { area: 40, rent: 10.6 }, { area: 45, rent: 11.2 }, { area: 52, rent: 11.9 },
];

export const BEST = { a: 0.2, b: 2 } as const;
// The horizontal line at the mean rent, whose errors add up to exactly 0 (lesson 4).
export const MEAN_RENT = ROOMS.reduce((sum, room) => sum + room.rent, 0) / ROOMS.length;

export const predict = (a: number, b: number, area: number) => a * area + b;
// actual − predicted, per room
export const errors = (a: number, b: number) => ROOMS.map(room => room.rent - predict(a, b, room.area));
export const total = (values: readonly number[]) => values.reduce((sum, v) => sum + v, 0);
export const mean = (values: readonly number[]) => total(values) / values.length;
export const mse = (a: number, b: number) => mean(errors(a, b).map(e => e * e));

// The least-squares line of the rooms (checked against BEST by the tests).
export function leastSquares(rooms: readonly Room[] = ROOMS) {
  const mx = mean(rooms.map(r => r.area)), my = mean(rooms.map(r => r.rent));
  const a = total(rooms.map(r => (r.area - mx) * (r.rent - my))) / total(rooms.map(r => (r.area - mx) ** 2));
  return { a, b: my - a * mx };
}
