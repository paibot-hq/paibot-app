// The plan and the money of the projects demos (./projects.tsx). The plan is an arrow diagram: a task is an arrow from one node to
// another, a dummy an arrow of 0 days with no name.

export interface Arrow { id: string; from: number; to: number; days: number; dummy?: boolean }

// Opening a cafe, as in the lesson.
export const CAFE: readonly Arrow[] = [
  { id: 'A', from: 1, to: 2, days: 3 },
  { id: 'B', from: 2, to: 4, days: 6 },
  { id: 'C', from: 2, to: 3, days: 4 },
  { id: '', from: 3, to: 4, days: 0, dummy: true },
  { id: 'D', from: 1, to: 5, days: 5 },
  { id: 'E', from: 4, to: 5, days: 2 },
  { id: 'F', from: 5, to: 6, days: 3 },
];
export const changed = (arrows: readonly Arrow[], id: string, by: number): Arrow[] => arrows.map(a => a.id === id ? { ...a, days: a.days + by } : a);

export interface Plan { total: number; early: Record<number, number>; late: Record<number, number>; slack: Record<string, number>; paths: string[] }
// The earliest and latest time of each node, the slack of each task, and every longest way through (its tasks joined by →). The
// nodes are numbered so that an arrow always goes to a larger number.
export function plan(arrows: readonly Arrow[]): Plan {
  const nodes = [...new Set(arrows.flatMap(a => [a.from, a.to]))].sort((a, b) => a - b);
  const early: Record<number, number> = {}, late: Record<number, number> = {};
  for (const n of nodes) early[n] = Math.max(0, ...arrows.filter(a => a.to === n).map(a => early[a.from] + a.days));
  const last = nodes[nodes.length - 1], total = early[last];
  for (const n of [...nodes].reverse()) late[n] = Math.min(total, ...arrows.filter(a => a.from === n).map(a => late[a.to] - a.days));
  const slack: Record<string, number> = {};
  for (const a of arrows) if (!a.dummy) slack[a.id] = late[a.to] - early[a.from] - a.days;
  const paths: string[] = [];
  const walk = (node: number, tasks: string[]) => {
    if (node === last) { paths.push(tasks.join('→')); return; }
    for (const a of arrows) if (a.from === node && late[a.to] - early[node] - a.days === 0) walk(a.to, a.dummy ? tasks : [...tasks, a.id]);
  };
  walk(nodes[0], []);
  return { total, early, late, slack, paths };
}
export const isCritical = (p: Plan, a: Arrow) => p.late[a.to] - p.early[a.from] - a.days === 0;

// Twenty screens of an app, two a day for 20,000 yen each: day 5 of 10. Money is in units of 10,000 yen.
export const SCREENS = 20, PRICE = 2, BUDGET = SCREENS * PRICE, PLANNED = 10;
export function earned(done: number, paid: number) {
  const pv = PLANNED * PRICE, ev = done * PRICE;
  return { pv, ev, ac: paid, sv: ev - pv, cv: ev - paid, spi: ev / pv, cpi: ev / paid, eac: BUDGET * paid / ev };
}
