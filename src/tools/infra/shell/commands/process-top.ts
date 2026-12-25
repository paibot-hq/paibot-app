// top: printed (-b), or on the whole screen, where its numbers follow the clock and its keys work.
import type { Machine, Process } from '../machine.ts';
import { cpuSeconds, CPU, cpuUse, load, memory, MEM_TOTAL } from '../hardware.ts';
import { signalNumber, signalProcess } from '../builtins.ts';
import { programs, type Ctx, type Screen, type Shell } from '../shell.ts';
import { absent, getopt } from './getopt.ts';
import { HELP } from './process-help.ts';
import { uptimeLine } from './users-who.ts';

type Key = '%CPU' | '%MEM' | 'PID' | 'TIME+' | 'USER' | 'RES' | 'VIRT' | 'SHR' | 'COMMAND' | 'NI' | 'PR' | 'S';
const ORDER: Key[] = ['PID', 'USER', 'PR', 'NI', 'VIRT', 'RES', 'SHR', 'S', '%CPU', '%MEM', 'TIME+', 'COMMAND'];
interface View { sort: Key; reverse: boolean; full: boolean; idle: boolean; uid: number | null; pids: number[] | null; each: boolean; threads: boolean; unit: number; taskUnit: number; delay: number; most: number }

const shared = (p: Process) => p.rss ? Math.min(p.rss, Math.round(p.rss * (p.rss > 20000 ? 0.45 : 0.72))) : 0;
const VALUES: Record<Key, (m: Machine, p: Process) => number | string> = {
  '%CPU': (_, p) => p.cpu, '%MEM': (_, p) => p.rss, PID: (_, p) => p.pid, 'TIME+': (m, p) => cpuSeconds(m, p), USER: (m, p) => m.userName(p.uid), RES: (_, p) => p.rss, VIRT: (_, p) => p.vsz, SHR: (_, p) => shared(p), COMMAND: (_, p) => p.comm, NI: (_, p) => p.nice, PR: (_, p) => p.nice, S: (_, p) => p.stat,
};
// Sizes too wide for their column go to a larger unit: 1.2g.
const sized = (kb: number, width: number, unit: number) => {
  let value = kb, at = 0;
  while (at < unit) { value /= 1024; at++; }
  let text = at ? `${value.toFixed(1)}${'kmgtp'[at]}` : String(kb);
  while (text.length > width && at < 4) { value /= 1024; at++; text = `${value.toFixed(1)}${'kmgtp'[at]}`; }
  return text.padStart(width);
};
function report(m: Machine, sh: Shell, view: View): { summary: string[]; head: string; rows: { p: Process; text: string }[] } {
  const processes = [...m.procs.values()].filter(p => (view.uid === null || p.uid === view.uid) && (!view.pids || view.pids.includes(p.pid)));
  const count = (test: RegExp) => String(processes.filter(p => test.test(p.stat)).length).padStart(3), use = cpuUse(m), mem = memory(m);
  const cpu = (label: string, us: number, sy: number) => { const f = (n: number) => n.toFixed(1).padStart(5); return `${label}${f(us)} us,${f(sy)} sy,${f(0)} ni,${f(Math.max(0, 100 - us - sy))} id,${f(0)} wa,${f(0)} hi,${f(0)} si,${f(0)} st `; };
  const lines = [`top -${uptimeLine(m, sh)}`, `${view.threads ? 'Threads' : 'Tasks'}:${String(processes.length).padStart(4)} total, ${count(/^R/)} running, ${count(/^[^RTZ]/)} sleeping, ${count(/^T/)} stopped, ${count(/^Z/)} zombie`];
  if (view.each) {
    // The busy programs fill the CPUs from the first on.
    let busy = Math.min(200, (use.us + use.sy) * CPU.count);
    for (let k = 0; k < CPU.count; k++) { const here = Math.min(100, busy); busy -= here; lines.push(cpu(`%Cpu${String(k).padEnd(3)}:`, here * 0.94, here * 0.06)); }
  } else lines.push(cpu('%Cpu(s):', use.us, use.sy));
  const size = 1024 ** view.unit, name = ['KiB', 'MiB', 'GiB', 'TiB'][view.unit], n = (kb: number) => (view.unit ? (kb / size).toFixed(view.unit > 1 ? 3 : 1) : String(kb)).padStart(view.unit > 1 ? 9 : 8);
  lines.push(`${name} Mem : ${n(mem.total)} total, ${n(mem.free)} free, ${n(mem.used)} used, ${n(mem.buffers + mem.cached + mem.sreclaimable)} buff/cache     `, `${name} Swap: ${n(mem.swapTotal)} total, ${n(mem.swapFree)} free, ${n(mem.swapTotal - mem.swapFree)} used. ${n(mem.available)} avail Mem `);
  const value = VALUES[view.sort], down = !['USER', 'COMMAND'].includes(view.sort) !== view.reverse;
  const sorted = processes.filter(p => view.idle || p.cpu > 0 || p.stat[0] === 'R').sort((a, b) => { const x = value(m, a), y = value(m, b); return (x < y ? -1 : x > y ? 1 : 0) * (down ? -1 : 1) || a.pid - b.pid; });
  const rows = sorted.map(p => {
    const user = m.userName(p.uid), seconds = cpuSeconds(m, p);
    const real = p.comm.startsWith('migration/');
    const command = view.full ? p.args : p.comm;
    return { p, text: `${String(p.pid).padStart(7)} ${(user.length > 8 ? `${user.slice(0, 7)}+` : user).padEnd(8)} ${(real ? 'rt' : String(20 + p.nice)).padStart(3)} ${String(p.nice).padStart(3)} ${sized(p.vsz, 7, view.taskUnit)} ${sized(p.rss, 6, view.taskUnit)} ${sized(shared(p), 6, view.taskUnit)} ${p.stat[0]} ${p.cpu.toFixed(1).padStart(5)} ${(p.rss * 100 / MEM_TOTAL).toFixed(1).padStart(5)} ${`${Math.floor(seconds / 60)}:${(seconds % 60).toFixed(2).padStart(5, '0')}`.padStart(9)} ${command}` };
  });
  return { summary: lines, head: '    PID USER      PR  NI    VIRT    RES    SHR S  %CPU  %MEM     TIME+ COMMAND', rows };
}
const cut = (text: string, columns: number) => [...text].length > columns ? `${[...text].slice(0, columns - 1).join('')}+` : text;

const KEYS = `Help for Interactive Commands - procps-ng 4.0.4（練習用に、使えるキーだけを載せています）

  画面を見る
    1        CPUを1つずつ表示する
    c        コマンド名だけ ／ 引数まで、を切りかえる
    i        動いていないプロセスをかくす
    E, e     メモリーの単位を変える（上の要約、下の一覧）
    ↑ ↓      一覧を動かす
    Space    すぐに更新する
    d        更新する間隔を変える

  並べかえる
    P        CPUの使用率（%CPU）
    M        メモリーの使用率（%MEM）
    T        使ったCPU時間（TIME+）
    N        PID
    < >      並べる列を左右に動かす
    R        逆順にする

  操作する
    k        プロセスにシグナルを送る（kill）
    r        優先度を変える（renice）
    u        1人のプロセスだけにする
    q        終わる

Press any key to continue`;

class Top implements Screen {
  done = false; live = true;
  ctx: Ctx; view_: View;
  // What is asked on the line above the list, and what has been typed.
  asking: { prompt: string; typed: string; then: (text: string) => void } | null = null;
  message = ''; help = false; from = 0; at = -Infinity; shown: ReturnType<typeof report> | null = null; left: number;
  constructor(ctx: Ctx, view: View) { this.ctx = ctx; this.view_ = view; this.left = view.most; }
  refresh() { this.at = this.ctx.m.now(); this.shown = report(this.ctx.m, this.ctx.sh, this.view_); }
  ask(prompt: string, then: (text: string) => void) { this.asking = { prompt, typed: '', then }; }
  key(key: string) {
    const v = this.view_;
    if (key === 'C-c') { this.done = true; return; }
    if (this.help) { this.help = false; return; }
    if (this.asking) {
      const { asking } = this;
      if (key === 'Esc') this.asking = null;
      else if (key === 'Enter') { this.asking = null; asking.then(asking.typed.trim()); this.refresh(); }
      else if (key === 'Backspace') asking.typed = asking.typed.slice(0, -1);
      else if ([...key].length === 1) asking.typed += key;
      return;
    }
    this.message = '';
    const sorts: Record<string, Key> = { P: '%CPU', M: '%MEM', T: 'TIME+', N: 'PID' };
    if (key === 'q') { this.done = true; return; }
    if (sorts[key]) v.sort = sorts[key];
    else if (key === '<' || key === '>') v.sort = ORDER[Math.max(0, Math.min(ORDER.length - 1, ORDER.indexOf(v.sort) + (key === '<' ? -1 : 1)))];
    else if (key === 'R') v.reverse = !v.reverse;
    else if (key === '1') v.each = !v.each;
    else if (key === 'c') v.full = !v.full;
    else if (key === 'i') v.idle = !v.idle;
    else if (key === 'E') v.unit = (v.unit + 1) % 4;
    else if (key === 'e') v.taskUnit = (v.taskUnit + 1) % 4;
    else if (key === 'h' || key === '?') { this.help = true; return; }
    else if (key === 'Down') this.from++;
    else if (key === 'Up') this.from = Math.max(0, this.from - 1);
    else if (key === 'PageDown') this.from += 15;
    else if (key === 'PageUp') this.from = Math.max(0, this.from - 15);
    else if (key === 'Home') this.from = 0;
    else if (key === 'End') this.from = Infinity;
    else if (key === 'd' || key === 's') this.ask(`Change delay from ${v.delay.toFixed(1)} to `, text => { const n = Number(text); if (text && !(n >= 0)) this.message = ' Unacceptable floating point '; else if (text) v.delay = Math.max(0.1, n); });
    else if (key === 'u' || key === 'U') this.ask('Which user (blank for all) ', text => { const user = this.ctx.m.user(text) ?? (/^\d+$/.test(text) ? this.ctx.m.user(Number(text)) : undefined); if (!text) v.uid = null; else if (user) v.uid = user.uid; else this.message = ' Invalid user '; });
    else if (key === 'k') this.pid('PID to signal/kill', p => this.ask(`Send pid ${p.pid} signal [15/sigterm] `, text => {
      const signal = text ? signalNumber(text) : 15;
      if (signal < 0) { this.message = ' Invalid signal '; return; }
      if (!this.mine(p)) { this.message = ` Failed signal pid '${p.pid}' with '${signal}': Operation not permitted `; return; }
      if (signal && p.ppid !== 2 && p.pid > 2) signalProcess(this.ctx.sh, p.pid, signal);
    }));
    else if (key === 'r') this.pid('PID to renice', p => this.ask(`Renice PID ${p.pid} to value `, text => {
      if (!text) return;
      if (!/^-?\d+$/.test(text)) { this.message = ' Unacceptable integer '; return; }
      const nice = Math.max(-20, Math.min(19, Number(text)));
      if (!this.mine(p) || (nice < p.nice && this.ctx.sh.cred.uid !== 0)) { this.message = ` Failed renice of PID ${p.pid} to ${nice}: Permission denied `; return; }
      p.nice = nice;
    }));
    else if (key !== ' ' && key !== 'Enter') { this.message = ` Unknown command - try 'h' for help `; return; }
    this.refresh();
  }
  mine(p: Process) { const { uid } = this.ctx.sh.cred; return uid === 0 || p.uid === uid; }
  pid(prompt: string, then: (p: Process) => void) {
    const first = this.shown?.rows[Number.isFinite(this.from) ? this.from : 0]?.p.pid ?? 1;
    this.ask(`${prompt} [default pid = ${first}] `, text => {
      const p = this.ctx.m.procs.get(text ? Number(text) : first);
      if (text && !/^\d+$/.test(text)) this.message = ' Unacceptable integer '; else if (p) then(p); else this.message = ` Failed signal pid '${text}' with '15': No such process `;
    });
  }
  view(rows: number, cols: number): { lines: string[]; cursor?: [number, number] } {
    if (this.help) return { lines: KEYS.split('\n').slice(0, rows) };
    const v = this.view_;
    if (this.ctx.m.now() - this.at >= v.delay * 1000 || !this.shown) {
      if (this.left-- <= 0) this.done = true;
      if (!this.asking) this.refresh();
    }
    const { summary, head, rows: list } = this.shown!, room = Math.max(1, rows - summary.length - 2);
    this.from = Math.max(0, Math.min(this.from, list.length - 1));
    const line = this.asking ? this.asking.prompt + this.asking.typed : this.message;
    const bold = (text: string) => text.replace(/(?<=:.*)(\d+(?:\.\d+)?)(?= )/g, '\x1b[1m$1\x1b[0m');
    return {
      lines: [summary[0].slice(0, cols), ...summary.slice(1).map(text => bold(text.slice(0, cols))), this.message ? `\x1b[7m${line}\x1b[0m` : `\x1b[1m${line}\x1b[0m`, `\x1b[7m${head.slice(0, cols).padEnd(cols)}\x1b[0m`,
        ...list.slice(this.from, this.from + room).map(({ p, text }) => { const row = cut(text, cols - 1); return p.stat[0] === 'R' ? `\x1b[1m${row}\x1b[0m` : row; })],
      ...(this.asking && { cursor: [summary.length, line.length] as [number, number] }),
    };
  }
}

async function top(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx;
  const words = args.map((arg, k) => k === 0 && /^[a-zA-Z]+$/.test(arg) && args.length === 1 && /^[bcHi]+$/.test(arg) ? `-${arg}` : arg);
  const { list, rest, error } = getopt(words, 'bcd:E:e:Hhin:Oo:p:SsU:u:w1V', { 'batch-mode': 'b', 'cmdline-toggle': 'c', delay: 'd', 'scale-summary-mem': 'E', 'scale-task-mem': 'e', 'threads-show': 'H', 'idle-toggle': 'i', iterations: 'n', 'list-fields': 'O', 'sort-override': 'o', pid: 'p', 'accum-time-toggle': 'S', 'secure-mode': 's', 'filter-any-user': 'U', 'filter-only-euser': 'u', width: 'w', 'single-cpu-toggle': '1', help: 'h', version: 'V' });
  if (error) { ctx.err(`top: ${error}\n`); return 1; }
  const has = (key: string) => list.some(([k]) => k === key), get = (key: string) => list.findLast(([k]) => k === key)?.[1];
  if (has('h')) { ctx.out(HELP.top); return 0; }
  if (has('V')) { ctx.out(`top from procps-ng ${m.distro === 'ubuntu' ? '4.0.4' : '3.3.17'}\n`); return 0; }
  for (const key of ['O', 'S', 's']) if (has(key)) return absent(ctx, key);
  const wide = has('w') && /^\d+$/.test(rest[0] ?? '') ? Number(rest.shift()) : has('w') ? 512 : 0;
  if (rest.length) { ctx.err(`top: unknown option '${rest[0]}'\n`); return 1; }
  const who = get('u') ?? get('U'), user = who === undefined ? undefined : m.user(who) ?? (/^\d+$/.test(who) ? m.user(Number(who)) : undefined);
  if (who !== undefined && !user) { ctx.err('top: Invalid user\n'); return 1; }
  const pids = list.filter(([k]) => k === 'p').flatMap(([, v]) => v.split(','));
  for (const pid of pids) if (!/^\d+$/.test(pid)) { ctx.err(`top: bad pid '${pid}'\n`); return 1; }
  const field = get('o'), sort = field?.replace(/^[-+]/, '').toUpperCase() as Key | undefined;
  if (sort !== undefined && !(sort in VALUES)) { ctx.err(`top: unrecognized field name '${field}'\n`); return 1; }
  const delay = Number(get('d') ?? 3), most = Number(get('n') ?? Infinity);
  if (!(delay >= 0)) { ctx.err(`top: bad delay interval '${get('d')}'\n`); return 1; }
  if (!(most > 0)) { ctx.err(`top: bad iterations argument '${get('n')}'\n`); return 1; }
  const view: View = { sort: sort ?? '%CPU', reverse: field?.startsWith('-') ?? false, full: has('c'), idle: !has('i'), uid: user?.uid ?? null, pids: pids.length ? pids.map(Number) : null, each: has('1'), threads: has('H'), unit: 'kmgt'.indexOf(get('E') ?? 'm'), taskUnit: Math.max(0, 'kmgt'.indexOf(get('e') ?? 'k')), delay, most };
  if (view.unit < 0) { ctx.err(`top: bad memory scaling arg '${get('E')}'\n`); return 1; }
  if (!has('b')) {
    if (!ctx.outTty) { ctx.err('top: failed tty get\n'); return 1; }
    await sh.host.screen(new Top(ctx, view));
    return 0;
  }
  const columns = wide || (ctx.outTty ? sh.host.columns : 512);
  for (let k = 0; k < most; k++) {
    if (k) { ctx.out('\n'); await sh.wait(delay); }
    const { summary, head, rows } = report(m, sh, view);
    ctx.out(`${[...summary, '', head, ...rows.map(({ text }) => cut(text, columns))].join('\n')}\n`);
    if (k > 100 && sh.host.instant) break;
  }
  return 0;
}
// busybox's, in the images made on Alpine: only as a list (-b).
async function busy(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, { list, rest, error } = getopt(args, 'bmHn:d:', {}), get = (key: string) => list.findLast(([k]) => k === key)?.[1], most = Number(get('n') ?? Infinity), delay = Number(get('d') ?? 5);
  if (error || rest.length || !(most > 0) || !(delay >= 0) || list.some(([k]) => k === 'm' || k === 'H')) { ctx.err(`top ${args.join(' ')}: 練習用の環境の alpine と busybox では、top は -b、-n 回数、-d 秒数 だけが使えます\n`); return 2; }
  if (!list.some(([k]) => k === 'b')) { ctx.err('top: 練習用の環境の alpine と busybox では、画面を使う top は使えません。top -b -n1 と打ってください\n'); return 2; }
  for (let k = 0; k < most; k++) {
    if (k) await sh.wait(delay);
    const { free, shared, buffers, cached } = memory(m), { us, sy, id } = cpuUse(m), whole = (n: number) => String(Math.round(n)).padStart(3), procs = [...m.procs.values()].sort((p, q) => q.cpu - p.cpu || q.vsz - p.vsz || p.pid - q.pid);
    ctx.out(`Mem: ${MEM_TOTAL - free}K used, ${free}K free, ${shared}K shrd, ${buffers}K buff, ${cached}K cached\nCPU: ${whole(us)}% usr ${whole(sy)}% sys   0% nic ${whole(id)}% idle   0% io   0% irq   0% sirq\nLoad average: ${load(m).map(n => n.toFixed(2)).join(' ')} ${Math.max(1, procs.filter(p => p.stat[0] === 'R').length)}/${procs.length} ${Math.max(...procs.map(p => p.pid))}\n  PID  PPID USER     STAT   VSZ %VSZ CPU %CPU COMMAND\n`
      + procs.map(p => `${String(p.pid).padStart(5)} ${String(p.ppid).padStart(5)} ${m.userName(p.uid).slice(0, 8).padEnd(8)} ${p.stat[0].padEnd(4)} ${String(p.vsz).padStart(5)} ${whole(p.vsz / MEM_TOTAL * 100)}%   0 ${whole(p.cpu / CPU.count)}% ${p.args}\n`).join(''));
    if (k > 100 && sh.host.instant) break;
  }
  return 0;
}
programs({ top: (ctx, args) => ctx.m.parts.has('container') && ctx.m.fs.has('/etc/alpine-release') ? busy(ctx, args) : top(ctx, args) });
