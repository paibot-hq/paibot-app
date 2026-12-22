// Work that waits in a queue (Amazon SQS): messages arrive each minute, workers take them, and what one worker does not finish within the
// visibility timeout is handed to another as well. Minute by minute, in whole numbers. Left out: batches, delays, and failures that come
// and go: a broken message (`broken`) fails every time.
export interface QueueState {
  // Messages that arrive in each minute.
  arrivals: number[]; labels: string[];
  // Workers when fixed; following the backlog, one for every `per` waiting messages between `min` and `max`.
  auto: boolean; workers: number; min?: number; max?: number; per?: number;
  // Seconds of work for a message, and how long it stays hidden from the others.
  seconds: number; timeout: number;
  // Broken messages, all of them there from the start; tried `tries` times and then set aside, with a dead-letter queue, or for ever.
  broken?: number; deadLetter?: boolean; tries?: number;
  // A FIFO queue gives a message again with the same id only once; a program that can take the same work twice without harm (idempotent).
  safe?: boolean;
}
export interface QueueWant { waitMax?: number; leftMax?: number; twice?: boolean; stuck?: boolean; workersMax?: number; minutesMax?: number; auto?: boolean; safe?: boolean }
export interface Minute { label: string; arrived: number; workers: number; done: number; waiting: number }
export function flow(state: QueueState): { minutes: Minute[]; waitMax: number; left: number; twice: boolean; stuck: number; workerMinutes: number } {
  // Twice the work when the timeout is shorter than it takes: another worker starts on the same message.
  const twice = state.timeout < state.seconds, each = twice ? state.seconds * 2 : state.seconds;
  const broken = state.broken ?? 0, tries = state.tries ?? 3;
  let waiting = 0, tried = 0;
  const minutes = state.arrivals.map((arrived, n) => {
    waiting += arrived;
    const workers = state.auto ? Math.min(state.max ?? Infinity, Math.max(state.min ?? 1, Math.ceil(waiting / (state.per ?? 1)))) : state.workers;
    // The broken ones keep coming back, once a minute, until they are set aside.
    const wasted = broken && !(state.deadLetter && tried >= tries) ? broken : 0;
    if (wasted) tried++;
    const done = Math.min(waiting, Math.max(0, Math.floor(workers * 60 / each) - wasted));
    waiting -= done;
    return { label: state.labels[n], arrived, workers, done, waiting };
  });
  return { minutes, waitMax: Math.max(...minutes.map(m => m.waiting)), left: waiting, twice, stuck: broken && !(state.deadLetter && tried >= tries) ? broken : 0, workerMinutes: minutes.reduce((sum, m) => sum + m.workers, 0) };
}
export function queueHolds(state: QueueState, want: QueueWant) {
  const f = flow(state);
  return (want.waitMax === undefined || f.waitMax <= want.waitMax) && (want.leftMax === undefined || f.left <= want.leftMax) && (want.twice === undefined || f.twice === want.twice)
    && (want.stuck === undefined || f.stuck > 0 === want.stuck) && (want.workersMax === undefined || f.minutes.every(m => m.workers <= want.workersMax!))
    && (want.minutesMax === undefined || f.workerMinutes <= want.minutesMax) && (want.auto === undefined || state.auto === want.auto) && (want.safe === undefined || Boolean(state.safe) === want.safe);
}
