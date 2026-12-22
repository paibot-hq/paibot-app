// What the evaluation demos compute (./evaluation.tsx). Times in minutes.

// register: ten customers at one counter, served in the order they come.
export type Pattern = 'even' | 'come' | 'both';
export const GAP = 5, SERVICE = 4;
const EVEN = Array.from({ length: 10 }, (_, k) => k * GAP), UNEVEN = [0, 2, 4, 14, 16, 17, 27, 36, 38, 45];
// Shares of the mean service time; they average 1.
const SHARES = [0.5, 2, 0.75, 1.5, 0.25, 1.75, 0.75, 1.25, 1, 0.25];
export interface Visit { come: number; start: number; end: number }
export function visits(pattern: Pattern, service: number): Visit[] {
  let free = 0;
  return (pattern === 'even' ? EVEN : UNEVEN).map((come, k) => {
    const start = Math.max(free, come), end = start + (pattern === 'both' ? SHARES[k] : 1) * service;
    free = end;
    return { come, start, end };
  });
}
export const meanWait = (run: readonly Visit[]) => run.reduce((sum, v) => sum + v.start - v.come, 0) / run.length;
export const meanService = (run: readonly Visit[]) => run.reduce((sum, v) => sum + v.end - v.start, 0) / run.length;

// curve: a counter where customers come at random and services vary (M/M/1); null: the line only grows.
export const utilization = (perHour: number, seconds: number) => perHour * seconds / 3600;
export const waitTimes = (rho: number) => rho < 1 - 1e-9 ? rho / (1 - rho) : null;
export function counter(perHour: number, seconds: number) {
  const rho = utilization(perHour, seconds), times = waitTimes(rho);
  return { rho, times, wait: times === null ? null : times * seconds / 60, stay: times === null ? null : (times + 1) * seconds / 60, waiting: times === null ? null : rho * times };
}
