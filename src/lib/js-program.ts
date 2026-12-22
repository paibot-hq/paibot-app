// Runs a program of the JavaScript and TypeScript lessons (src/tools/programming): the learner's code in names of its own, with the
// clock, the page (mini-dom.ts) and the practice server it is given. Shared by the worker that runs it for the learner
// (js-run.worker.ts, a real clock) and by the judge (js-judge.ts, a clock that jumps to the next timer). Runs in Node too (the tests).
import { format } from "./js-inspect.ts";
import type { PageDocument } from "./mini-dom.ts";

const AsyncFunction = Object.getPrototypeOf(async () => {}).constructor as new (...args: string[]) => (...args: unknown[]) => Promise<unknown>;
const realTimeout = globalThis.setTimeout.bind(globalThis), realClear = globalThis.clearTimeout.bind(globalThis);

type Fn = (...args: unknown[]) => unknown;
export interface Clock {
  setTimeout: (fn: Fn, ms?: number, ...rest: unknown[]) => number;
  clearTimeout: (id?: number) => void;
  setInterval: (fn: Fn, ms?: number, ...rest: unknown[]) => number;
  clearInterval: (id?: number) => void;
  // Resolves when no timer is waiting and what they started has settled.
  idle: () => Promise<void>;
}

// Lets everything that is already due (promises, one after another) happen.
const settled = () => new Promise<void>(resolve => {
  const channel = new MessageChannel();
  channel.port1.onmessage = () => { channel.port1.close(); resolve(); };
  channel.port2.postMessage(0);
});

export function clock(report: (error: unknown) => void, { jumps = false }: { jumps?: boolean } = {}): Clock {
  type Entry = { id: number; at: number; every: number | null; run: () => void; timer?: ReturnType<typeof setTimeout> };
  const waiting = new Map<number, Entry>();
  let last = 0, now = 0, wake: (() => void) | null = null;
  const fire = (entry: Entry) => {
    if (!waiting.has(entry.id)) return;
    if (entry.every === null) waiting.delete(entry.id); else { entry.at = now + entry.every; if (!jumps) arm(entry); }
    try { entry.run(); } catch (error) { report(error); }
    wake?.();
  };
  const arm = (entry: Entry) => { entry.timer = realTimeout(() => fire(entry), entry.every ?? entry.at); };
  const add = (fn: Fn, ms: unknown, rest: unknown[], again: boolean) => {
    if (typeof fn !== "function") throw new TypeError("The first argument must be a function (write its name without parentheses).");
    const wait = Math.max(again ? 1 : 0, Number(ms) || 0);
    const entry: Entry = { id: ++last, at: jumps ? now + wait : wait, every: again ? wait : null, run: () => { const given = fn(...rest); if (given instanceof Promise) given.catch(report); } };
    waiting.set(entry.id, entry);
    if (!jumps) arm(entry);
    return entry.id;
  };
  const clear = (id?: number) => { const entry = waiting.get(id!); if (entry) { realClear(entry.timer); waiting.delete(entry.id); wake?.(); } };
  return {
    setTimeout: (fn, ms, ...rest) => add(fn, ms, rest, false),
    setInterval: (fn, ms, ...rest) => add(fn, ms, rest, true),
    clearTimeout: clear,
    clearInterval: clear,
    async idle() {
      for (let fired = 0; ;) {
        await settled();
        if (waiting.size === 0) { await settled(); if (waiting.size === 0) return; continue; }
        if (!jumps) { await new Promise<void>(resolve => { wake = resolve; }); wake = null; continue; }
        if (++fired > 5000) throw new Error("The timers never end.");
        const next = [...waiting.values()].reduce((a, b) => (b.at < a.at || (b.at === a.at && b.id < a.id) ? b : a));
        now = next.at;
        fire(next);
      }
    },
  };
}

export interface Given {
  write: (kind: "stdout" | "stderr", text: string) => void;
  clock: Clock;
  page?: PageDocument;
  fetch?: (url: string, options?: { method?: string; headers?: Record<string, string>; body?: unknown }) => Promise<unknown>;
}

export function consoleFor(write: Given["write"]) {
  const log = (...args: unknown[]) => write("stdout", `${format(args)}\n`);
  const warn = (...args: unknown[]) => write("stderr", `${format(args)}\n`);
  const counts = new Map<string, number>();
  return {
    log, info: log, debug: log, dir: log, table: log, trace: warn, warn, error: warn,
    count: (label = "default") => { counts.set(label, (counts.get(label) ?? 0) + 1); log(`${label}: ${counts.get(label)}`); },
    time() {}, timeEnd() {}, group: log, groupEnd() {}, assert: (ok: unknown, ...args: unknown[]) => { if (!ok) warn("Assertion failed", ...args); },
  };
}

// The code runs inside a function of its own, so its names never clash with the ones given here, and strictly, as on a page
// (an undeclared name is an error). Everything added goes on its first line and after its last, so line numbers stay its own.
const OPEN = '"use strict"; return (async () => {', PROBE = "$tests";
const NAMES = ["console", "setTimeout", "clearTimeout", "setInterval", "clearInterval", "document", "fetch", "alert", PROBE];
export type Test = () => Promise<unknown>;

// Runs the code to its end, its timers included. Throws what it throws. Gives back a way to work out each of `tests` (expressions)
// among its names, later. An error in a timer or a listener goes to the clock's and the page's own `report`.
export async function runProgram(code: string, given: Given, tests: string[] = []): Promise<Test[]> {
  let probes: Test[] = [];
  const tail = tests.length ? `\n;${PROBE}([${tests.map(test => `async () => (${test}\n)`).join(", ")}]);` : "";
  const run = new AsyncFunction(...NAMES, `${OPEN}${code}\n${tail}\n})();`);
  const { write, page, fetch } = given;
  const say = consoleFor(write);
  // The clock goes on while the code waits for it. Code that waits for something that never comes ends there, as on a page.
  let ended = false;
  const running = run(say, given.clock.setTimeout, given.clock.clearTimeout, given.clock.setInterval, given.clock.clearInterval,
    page, fetch, (text: unknown) => say.log(text), (list: Test[]) => { probes = list; }).then(() => { ended = true; });
  const broken = new Promise<never>((_, reject) => { running.catch(reject); });
  await Promise.race([given.clock.idle(), broken]);
  if (!ended) await Promise.race([given.clock.idle(), broken]);
  return probes;
}

// Where the code's own line 1 is in a stack trace: the engine puts a header above the body of a function made from text, found once by
// throwing on the first line of one.
const HEADER = (() => {
  try { new Function(...NAMES, "throw new Error()")(); } catch (error) { return Math.max(0, (stackLine(error) ?? 1) - 1); }
  return 0;
})();
function stackLine(error: unknown) {
  const stack = error instanceof Error ? error.stack ?? "" : "";
  const match = /(?:<anonymous>|anonymous|AsyncFunction|Function):(\d+):\d+/.exec(stack);
  return match ? Number(match[1]) : undefined;
}
// The line of the code an error came from, when the engine says.
export function errorLine(error: unknown, code: string) {
  if (error instanceof SyntaxError && !stackLine(error)) return undefined;
  const line = stackLine(error);
  return line !== undefined && line > HEADER && line - HEADER <= code.split("\n").length ? line - HEADER : undefined;
}
export const errorText = (error: unknown) => (error instanceof Error ? `${error.name}: ${error.message}` : `Uncaught ${format([error])}`);
