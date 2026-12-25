// A practice computer: its file system, clock, users (read from /etc/passwd and /etc/group, so that editing those files counts),
// processes, and what each family of commands keeps (`part`). A World holds the computers a lesson uses, which reach each other
// by name. Plain data and closures only for running processes, so a World can be copied to try a command out beforehand.
import { ROOT, Vfs, type Cred, type Inode, type NodeType } from './vfs.ts';

export interface User { name: string; uid: number; gid: number; gecos: string; home: string; shell: string }
export interface Group { name: string; gid: number; members: string[] }
// What a process has open: its directory and files (lsof, fuser).
export interface Held { cwd: string; files: { fd: number; path: string; write: boolean }[] }
export type Wake = 'done' | 'int' | 'stop' | 'kill';
export interface Process {
  pid: number; ppid: number; pgid: number; sid: number; uid: number; tty: string; stat: string; start: number; cpu: number;
  comm: string; args: string; vsz: number; rss: number; nice: number;
  // Set while the practice shell runs it: how a signal reaches it. Processes of the system have none and just end.
  // `force`: as the kernel does it, which nothing can turn away.
  signal?: (signal: number, force?: boolean) => void;
  // Signals that came while it stood stopped.
  held?: number[];
  // The service it belongs to.
  unit?: string;
  look?: () => Held;
}
export const SIGNALS: readonly string[] = ['EXIT', 'HUP', 'INT', 'QUIT', 'ILL', 'TRAP', 'ABRT', 'BUS', 'FPE', 'KILL', 'USR1', 'SEGV', 'USR2', 'PIPE', 'ALRM', 'TERM', 'STKFLT', 'CHLD', 'CONT', 'STOP', 'TSTP', 'TTIN', 'TTOU', 'URG', 'XCPU', 'XFSZ', 'VTALRM', 'PROF', 'WINCH', 'IO', 'PWR', 'SYS'];

// How the first process of a container takes a signal (./commands/container.ts); true: that is all of it.
export const FIRST: { kill?: (m: Machine, process: Process, signal: number) => boolean } = {};

export class Machine {
  // What a lesson calls it (pc01), whatever its hostname has become.
  id: string;
  hostname: string;
  distro: 'ubuntu' | 'rhel';
  fs: Vfs;
  world: World;
  procs = new Map<number, Process>();
  nextPid = 1200;
  bootedAt: number;
  // How far its clock was set from the true time (date -s), in milliseconds.
  skew = 0;
  parts = new Map<string, object>();
  // Called when a service's main process ends (./commands/systemd.ts).
  onExit?: (process: Process, signal: number) => void;
  // Called when one gets a HUP.
  onHup?: (process: Process) => void;

  // Makes what /proc holds when it is read (./commands/hardware.ts).
  proc?: { text(m: Machine, gen: string): string; fill(m: Machine, dir: Inode): void };

  // What a mounted file system has to say of what is made on it (./commands/disk-lib.ts).
  keeper?: { admit(m: Machine, dir: Inode, type: NodeType): void; settled(m: Machine, node: Inode, dev: number): void };

  constructor(world: World, hostname: string, distro: 'ubuntu' | 'rhel') {
    this.world = world; this.id = hostname; this.hostname = hostname; this.distro = distro;
    this.fs = new Vfs(() => this.now());
    this.wire();
    this.bootedAt = world.now() - 93 * 60_000;
  }
  private wire() { this.fs.make = gen => this.proc?.text(this, gen) ?? ''; this.fs.fill = dir => this.proc?.fill(this, dir); this.fs.admit = (dir, type) => this.keeper?.admit(this, dir, type); this.fs.settled = (node, dev) => this.keeper?.settled(this, node, dev); }
  clone(world: World): Machine {
    const copy = Object.create(Machine.prototype) as Machine;
    Object.assign(copy, this);
    copy.world = world;
    copy.fs = this.fs.clone(() => copy.now());
    copy.wire();
    copy.procs = new Map([...this.procs].map(([pid, process]) => [pid, { ...process, held: process.held && [...process.held], signal: undefined, look: undefined }]));
    copy.parts = new Map([...this.parts].map(([key, value]) => [key, structuredClone(value)]));
    return copy;
  }
  // What a family of commands keeps on this computer, made when first asked for. Plain data only.
  part<T extends object>(key: string, make: (m: Machine) => T): T {
    let value = this.parts.get(key) as T | undefined;
    if (!value) { value = make(this); this.parts.set(key, value); }
    return value;
  }

  // A file's text, or '' when there is none; and a file written as the system would (making its directories).
  text(path: string): string { const node = this.fs.has(path); return node && node.type === 'f' ? this.fs.text(node) : ''; }
  put(path: string, data: string, { mode = 0o644, uid = 0, gid = 0 } = {}): Inode {
    this.fs.mkdirp(path.slice(0, path.lastIndexOf('/')) || '/');
    const node = this.fs.write(path, data, ROOT, '/', { mode, careless: true });
    node.mode = mode; node.uid = uid; node.gid = gid;
    return node;
  }
  append(path: string, data: string, mode = 0o644) { const had = this.fs.has(path); const node = this.fs.write(path, data, ROOT, '/', { append: true, mode, careless: true }); if (!had) node.mode = mode; }

  users(): User[] {
    return this.text('/etc/passwd').split('\n').map(line => line.split(':')).filter(f => f.length >= 7)
      .map(([name, , uid, gid, gecos, home, shell]) => ({ name, uid: Number(uid), gid: Number(gid), gecos, home, shell }));
  }
  groups(): Group[] {
    return this.text('/etc/group').split('\n').map(line => line.split(':')).filter(f => f.length >= 4)
      .map(([name, , gid, members]) => ({ name, gid: Number(gid), members: members ? members.split(',') : [] }));
  }
  user(key: string | number) { return this.users().find(user => typeof key === 'number' ? user.uid === key : user.name === key); }
  group(key: string | number) { return this.groups().find(group => typeof key === 'number' ? group.gid === key : group.name === key); }
  userName(uid: number) { return this.user(uid)?.name ?? String(uid); }
  groupName(gid: number) { return this.group(gid)?.name ?? String(gid); }
  cred(user: User): Cred {
    const extra = this.groups().filter(group => group.gid !== user.gid && group.members.includes(user.name)).map(group => group.gid);
    return { uid: user.uid, gid: user.gid, groups: [user.gid, ...extra] };
  }

  now() { return this.world.now() + this.skew; }
  // World.at by this computer's clock.
  at(when: number, fire: () => void) { return this.world.at(when - this.skew, fire); }
  // Sets the clock: what is counted from the start (uptime, a process's age) stays as long as it was.
  setClock(skew: number) {
    const by = skew - this.skew;
    this.skew = skew; this.bootedAt += by;
    for (const process of this.procs.values()) process.start += by;
  }
  spawn(p: Partial<Process> & { args: string }): Process {
    const pid = p.pid ?? this.nextPid++;
    const comm = p.comm ?? (p.args.split(' ')[0].split('/').pop() ?? '').slice(0, 15);
    const process: Process = { ppid: 1, pgid: pid, sid: pid, uid: 0, tty: '?', stat: 'S', start: this.now(), cpu: 0, vsz: 8400, rss: 3600, nice: 0, ...p, comm, pid };
    this.procs.set(pid, process);
    return process;
  }
  // Sends a signal. Returns false when there is no such process.
  kill(pid: number, signal: number): boolean {
    const process = this.procs.get(pid);
    if (!process) return false;
    if (signal === 0 || FIRST.kill?.(this, process, signal)) return true;
    if (process.signal) { process.signal(signal); return true; }
    if (signal === 19 || signal === 20) { process.stat = 'T'; return true; }
    if (signal === 18) {
      if (process.stat[0] !== 'T') return true;
      process.stat = process.cpu > 0 ? 'R' : 'S';
      const { held = [] } = process;
      process.held = undefined;
      for (const one of held) this.kill(pid, one);
      return true;
    }
    if (process.stat[0] === 'T' && signal !== 9) { (process.held ??= []).push(signal); return true; }
    // Daemons reload on HUP; CHLD, URG and WINCH are ignored.
    if ([1, 17, 23, 28].includes(signal) && (process.unit || signal !== 1)) { if (signal === 1) this.onHup?.(process); return true; }
    if (pid === 1) return true;
    this.procs.delete(pid);
    this.onExit?.(process, signal);
    return true;
  }
}

// `rouses`: something the practice shell runs waits for it.
export interface Timer { at: number; fire: () => void; rouses?: boolean }
// Called before time passes: what a computer does by itself (cron, timers, at) sets its next alarm from its plain data here, so
// that a copied World needs nothing carried over (./commands/systemd.ts).
export const BEFORE_TIME: ((m: Machine) => void)[] = [];
// Called before a program runs on a computer: what others have done to it since is brought up to date (../kube/nodes.ts).
export const BEFORE_RUN: ((m: Machine) => void)[] = [];
// Work going on in the background without a terminal (a service, a cron job): `waits` counts what of it stands waiting.
export interface Work { waits: number }
export class World {
  machines: Machine[] = [];
  // The clock: a fixed start, then what has passed (in the page, real time; in tests, only the seconds slept).
  clock: number;
  timers: Timer[] = [];
  working = new Set<Work>();
  // Jobs running behind some shell: one of whose processes none waits (0) is busy.
  going = new Set<{ state: string; lives?: Set<{ waits: number }> }>();
  // Numbers that look random but repeat: the same steps always give the same output.
  seed = 20270118;
  constructor(clock = Date.UTC(2027, 0, 18, 0, 0, 0)) { this.clock = clock; }
  now() { return this.clock; }
  random(): number { this.seed = (this.seed * 1103515245 + 12345) % 2147483648; return this.seed / 2147483648; }
  clone(): World {
    const copy = new World(this.clock);
    copy.seed = this.seed;
    copy.machines = this.machines.map(machine => machine.clone(copy));
    return copy;
  }
  at(when: number, fire: () => void): Timer { const timer = { at: when, fire }; this.timers.push(timer); return timer; }
  cancel(timer: Timer) { this.timers = this.timers.filter(other => other !== timer); }
  // Lets time pass, firing what falls due on the way, in order.
  async advance(ms: number) {
    const end = this.clock + ms;
    for (const machine of this.machines) for (const fn of BEFORE_TIME) fn(machine);
    for (;;) {
      const next = this.timers.filter(timer => timer.at <= end).sort((a, b) => a.at - b.at)[0];
      if (!next) break;
      this.cancel(next);
      this.clock = Math.max(this.clock, next.at);
      next.fire();
      // What the timer woke may set the next one.
      for (let i = 0; i < 20; i++) await Promise.resolve();
      await this.settle();
    }
    this.clock = Math.max(this.clock, end);
  }
  // Lets the background work run until all of it waits or is done, so that it happens at the time it was started.
  async settle() {
    let quiet = 0;
    for (let i = 1; i < 200_000; i++) {
      // What follows from its end (starting a service again) may take a few more turns.
      if ([...this.working].some(work => work.waits === 0)) quiet = 0; else if (++quiet > 20) return;
      if (i % 2000 === 0) await new Promise(resolve => { setTimeout(resolve); }); else await Promise.resolve();
    }
  }
  // By its first name, and by the name it has now.
  machine(id: string): Machine | undefined { return this.machines.find(machine => machine.id === id); }
  find(name: string): Machine | undefined { return this.machines.find(machine => machine.hostname === name); }
}
