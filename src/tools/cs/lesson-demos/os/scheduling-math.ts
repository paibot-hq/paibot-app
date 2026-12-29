// The schedules of the scheduling demos (./scheduling.tsx): one CPU, times in whole units, simulated a unit at a time.
// `level`: a larger number is more urgent. Ties go to the one that has been in the queue longer.

export interface Job { name: string; arrive: number; need: number; level: number }
export type Method = 'fcfs' | 'sjf' | 'rr' | 'priority';
export interface Slice { name: string; from: number; to: number }
export interface Tick { time: number; running: string | null; queue: readonly string[] }
export interface Plan { slices: Slice[]; switches: Slice[]; ticks: Tick[]; finish: Record<string, number>; start: Record<string, number>; end: number }

// Round robin: whoever arrives when a slice ends queues up before the one whose slice ended. `priority` takes the CPU away at once
// from a less urgent job; `sjf` and `fcfs` never take it away. `cost`: what passing the CPU to another job takes.
export function plan(jobs: readonly Job[], method: Method, quantum: number, cost = 0): Plan {
  const rest = Object.fromEntries(jobs.map(job => [job.name, job.need])), by = Object.fromEntries(jobs.map(job => [job.name, job]));
  const out: Plan = { slices: [], switches: [], ticks: [], finish: {}, start: {}, end: 0 };
  const queue: string[] = [], entering = [...jobs].sort((a, b) => a.arrive - b.arrive);
  let time = 0, running: string | null = null, used = 0, before: string | null = null;
  const enter = () => { while (entering.length && entering[0].arrive <= time) queue.push(entering.shift()!.name); };
  const first = (better: (a: Job, b: Job) => boolean) => queue.reduce((best, name, at) => better(by[name], by[queue[best]]) ? at : best, 0);
  while (Object.keys(out.finish).length < jobs.length) {
    enter();
    if (running !== null && method === 'rr' && used === quantum) { queue.push(running); running = null; }
    if (running !== null && method === 'priority' && queue.some(name => by[name].level > by[running!].level)) { queue.unshift(running); running = null; }
    if (running === null && queue.length) {
      const at = method === 'sjf' ? first((a, b) => a.need < b.need) : method === 'priority' ? first((a, b) => a.level > b.level) : 0;
      const next = queue.splice(at, 1)[0];
      if (cost > 0 && before !== null && before !== next) {
        out.switches.push({ name: next, from: time, to: time + cost });
        time += cost;
        enter();
      }
      running = next;
      used = 0;
      out.start[next] ??= time;
    }
    out.ticks.push({ time, running, queue: [...queue] });
    if (running !== null) {
      const last = out.slices[out.slices.length - 1];
      if (last && last.name === running && last.to === time) last.to++; else out.slices.push({ name: running, from: time, to: time + 1 });
      rest[running]--;
      used++;
      before = running;
      if (rest[running] === 0) { out.finish[running] = time + 1; running = null; }
    }
    time++;
  }
  out.end = time;
  return out;
}
export const turnaround = (jobs: readonly Job[], p: Plan) => jobs.map(job => p.finish[job.name] - job.arrive);
export const response = (jobs: readonly Job[], p: Plan) => jobs.map(job => p.start[job.name] - job.arrive);
export const average = (xs: readonly number[]) => xs.reduce((sum, x) => sum + x, 0) / xs.length;

// line: the same three jobs, all there at 0 or one after another.
export const LEVELS = ['', '低', '中', '高'];
export const LINE: Record<'together' | 'apart', readonly Job[]> = {
  together: [{ name: 'A', arrive: 0, need: 5, level: 1 }, { name: 'B', arrive: 0, need: 4, level: 2 }, { name: 'C', arrive: 0, need: 1, level: 3 }],
  apart: [{ name: 'A', arrive: 0, need: 5, level: 1 }, { name: 'B', arrive: 1, need: 4, level: 2 }, { name: 'C', arrive: 2, need: 1, level: 3 }],
};
export const LINE_QUANTUM = 2;
// quantum: three jobs at 0, the slice and what a switch takes can be chosen.
export const SLICED: readonly Job[] = [{ name: 'A', arrive: 0, need: 12, level: 1 }, { name: 'B', arrive: 0, need: 4, level: 1 }, { name: 'C', arrive: 0, need: 8, level: 1 }];
export const QUANTA = [1, 2, 4, 8, 12];
