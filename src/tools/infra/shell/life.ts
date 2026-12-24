// The life of a process the practice shell runs, as signals see it: a program (its shell waits for it, ./shell.ts) or a shell of
// its own (a script, a job, the learner's). A signal ends it, stops it, carries it on, or is left to the shell's traps. Whatever
// waits (Shell.pause) looks here each time it is woken, up through the lives above its own.
import { SIGNALS, type Machine, type Process } from './machine.ts';
import type { Job, Shell } from './shell.ts';

const STOPS = [19, 20, 21, 22], CALM = [17, 18, 23, 28];
export class Life {
  p: Process | null; parent: Life | null; job: Job | null; m: Machine | null;
  // The shell this process is, whose traps count; null for a program.
  owner: Shell | null = null;
  ignores: Set<number>;
  // The signal that is ending it; those a trap is still to answer.
  killed = 0;
  pending: number[] = [];
  stopped = false;
  // A program told something by another (nc), by a number no real signal has.
  knock = 0;
  // Who to call when something here changes, and how many of its waits go on (none: it is busy).
  wakes = new Set<() => void>();
  waits = 0;
  // When the program would have ended, for one that outlives its shell.
  until = Infinity;

  constructor(p: Process | null, parent: Life | null, job: Job | null, sh?: Shell) {
    this.p = p; this.parent = parent; this.job = job; this.m = sh?.m ?? null;
    this.ignores = new Set(parent?.ignores);
    if (sh) this.inherit(sh);
    if (p) p.signal = (signal, force) => { if (p.pid !== 1 || force || this.heeds(signal)) this.receive(signal); };
    if (job) (job.lives ??= new Set()).add(this);
  }
  // What the shell that starts it ignores, it ignores too.
  inherit(sh: Shell) {
    for (const [name, body] of sh.traps) if (body === '' && SIGNALS.indexOf(name) > 0) this.ignores.add(SIGNALS.indexOf(name));
    if (sh.noHup) this.ignores.add(1);
  }
  end() { this.job?.lives?.delete(this); if (this.p) this.p.signal = undefined; }
  // The first process of a container gets only the signals that it has a use for: the kernel drops the others, KILL too.
  private heeds(signal: number) { return signal > 64 || Boolean(this.owner?.traps.get(SIGNALS[signal])) || Boolean(this.owner?.interactive && signal < 3); }
  wake() { for (const fn of [...this.wakes]) fn(); }

  receive(signal: number) {
    const { p, owner } = this;
    if (signal > 64) { this.knock = signal; this.wake(); return; }
    if (signal === 18) { if (this.stopped) this.go(); return; }
    if (signal !== 9 && signal !== 19 && (this.ignores.has(signal) || owner?.traps.get(SIGNALS[signal]) === '')) return;
    if (STOPS.includes(signal)) { if (!this.stopped && !owner?.interactive) this.halt(); return; }
    // One that stands stopped gets it when it goes on; only KILL works at once.
    if (this.stopped && signal !== 9 && p) { (p.held ??= []).push(signal); return; }
    this.take(signal);
  }
  private take(signal: number) {
    const { owner } = this;
    if (signal !== 9 && owner?.traps.has(SIGNALS[signal])) this.pending.push(signal);
    else if (CALM.includes(signal)) return;
    // bash never minds QUIT, and one with a prompt not even TERM.
    else if (owner && (signal === 3 || (owner.interactive && [2, 15].includes(signal)))) { if (signal === 2) owner.interrupted = true; }
    else {
      this.killed = signal;
      // It is gone at once, though what runs it here takes some turns to end.
      if (this.p && this.job?.behind && (signal === 9 || !owner?.traps.has('EXIT'))) this.m?.procs.delete(this.p.pid);
    }
    this.wake();
  }
  // The first process of its job, by whose state the job's is told.
  private leads() { return this.job !== null && this.parent?.job !== this.job; }
  private halt() {
    const { p, job } = this;
    this.stopped = true;
    if (p) p.stat = 'T';
    if (job && this.leads()) { job.state = 'Stopped'; job.told = false; job.table?.setCurrent(job); job.stop?.(); }
    this.wake();
  }
  private go() {
    const { p, job } = this;
    this.stopped = false;
    if (p) p.stat = `${p.cpu > 0 ? 'R' : 'S'}${job?.behind ? '' : '+'}`;
    if (job && this.leads()) job.state = 'Running';
    this.wake();
    if (p?.held) { const held = p.held; p.held = undefined; for (const signal of held) this.receive(signal); }
  }
}
// A life and those above it.
export function* upFrom(life: Life | null): Generator<Life> { for (let at = life; at; at = at.parent) yield at; }

// How bash names what a signal did.
const NAMES: Record<number, string> = { 1: 'Hangup', 2: 'Interrupt', 3: 'Quit', 4: 'Illegal instruction', 5: 'Trace/breakpoint trap', 6: 'Aborted', 7: 'Bus error', 8: 'Floating point exception', 9: 'Killed', 10: 'User defined signal 1', 11: 'Segmentation fault', 12: 'User defined signal 2', 13: 'Broken pipe', 14: 'Alarm clock', 15: 'Terminated', 16: 'Stack fault', 24: 'CPU time limit exceeded', 25: 'File size limit exceeded', 26: 'Virtual timer expired', 27: 'Profiling timer expired', 29: 'I/O possible', 30: 'Power failure', 31: 'Bad system call' };
export const signalText = (signal: number) => NAMES[signal] ?? `Unknown signal ${signal}`;
