// A small tmux: sessions of one window each, whose shell goes on while nobody looks at it. Ctrl+b d leaves one (Shell.detach),
// `tmux attach` comes back. Windows and panes are only in the real one.
import type { Machine, User } from '../machine.ts';
import { ExitShell, programs, Shell, type Ctx, type Host, type Screen } from '../shell.ts';
import { logins } from '../state.ts';
import { ROOT } from '../vfs.ts';
import { startup } from '../world.ts';
import { formatDate } from '../zone.ts';
import { absent, getopt } from './getopt.ts';
import { caller } from './users-db.ts';

interface Session { name: string; uid: number; at: number; attached: boolean; pid: number; title: string }
interface Tmux { sessions: Session[]; servers: Record<string, number> }
const tmux = (m: Machine): Tmux => m.part('tmux', () => ({ sessions: [], servers: {} }));
// The living side of each session, which cannot be copied with the machine.
interface Live { host: Pane; shell: Shell; ended: Promise<void> }
const LIVE = new WeakMap<Session, Live>();

// The terminal a session's shell talks to: the real one while attached, only a memory of what was printed while not.
class Pane implements Host {
  real: Host | null = null;
  text = ''; typed: string[] = [];
  columns = 80;
  private wake: (() => void)[] = [];
  constructor(host: Host) { this.columns = host.columns; }
  // Nobody waits for it while it is out of sight, so its time is the clock's.
  get instant() { return this.real?.instant ?? false; }
  write(text: string) { this.text = (this.text + text).slice(-20000); this.real?.write(text); }
  change(host: Host | null) { this.real = host; if (host) this.columns = host.columns; const wake = this.wake; this.wake = []; wake.forEach(fn => fn()); }
  private changed() { return new Promise<'changed'>(resolve => { this.wake.push(() => resolve('changed')); }); }
  type(line: string) { this.typed.push(line); const wake = this.wake; this.wake = []; wake.forEach(fn => fn()); }
  async ask(prompt: string, options?: Parameters<Host['ask']>[1]): Promise<string | null> {
    for (;;) {
      const sent = this.typed.shift();
      if (sent !== undefined) { this.write(`${prompt}${options?.secret ? '' : sent}\n`); return sent; }
      const answer = this.real ? await Promise.race([this.real.ask(prompt, options).then(line => ({ line })), this.changed()]) : await this.changed();
      if (answer === 'changed') continue;
      this.text = (`${this.text}${prompt}${options?.secret ? '' : answer.line ?? ''}\n`).slice(-20000);
      return answer.line;
    }
  }
  async screen(app: Screen): Promise<void> { while (!this.real) await this.changed(); return this.real.screen(app); }
  clear() { this.text = ''; this.real?.clear(); }
  press(within: number) { return this.real?.press?.(within) ?? null; }
  before(line: string, shell: Shell) { return this.real?.before?.(line, shell); }
  after(line: string, shell: Shell) { return this.real?.after?.(line, shell); }
}

// Lets the sessions' own shells do what they have to.
const others = async () => { for (let k = 0; k < 4; k++) await new Promise(resolve => setTimeout(resolve, 0)); };
const socket = (uid: number) => `/tmp/tmux-${uid}/default`;
const mine = (m: Machine, uid: number) => tmux(m).sessions.filter(s => s.uid === uid).sort((a, b) => a.name < b.name ? -1 : 1);
function serve(m: Machine, user: User): number {
  const t = tmux(m), running = t.servers[user.uid];
  if (running && m.procs.has(running)) return running;
  if (!m.fs.has(`/tmp/tmux-${user.uid}`)) { const dir = m.fs.mkdir(`/tmp/tmux-${user.uid}`, 0o700, ROOT); dir.uid = user.uid; dir.gid = user.gid; }
  if (!m.fs.has(socket(user.uid))) { const node = m.put(socket(user.uid), '', { mode: 0o770, uid: user.uid, gid: user.gid }); node.type = 's'; }
  return t.servers[user.uid] = m.spawn({ args: 'tmux new-session', comm: 'tmux: server', uid: user.uid, stat: 'Ss', rss: 3900, vsz: 9800 }).pid;
}
function end(m: Machine, session: Session) {
  const t = tmux(m);
  t.sessions = t.sessions.filter(other => other !== session);
  for (const p of [...m.procs.values()]) if (p.ppid === session.pid) m.kill(p.pid, 1);
  m.procs.delete(session.pid);
  const login = logins(m).find(entry => entry.pid === session.pid && entry.end === undefined);
  if (login) login.end = m.now();
  if (!mine(m, session.uid).length) { m.procs.delete(t.servers[session.uid]); delete t.servers[session.uid]; if (m.fs.has(socket(session.uid))) m.fs.unlink(socket(session.uid), ROOT); }
}
// Starts a session's shell; it waits at its prompt until someone looks.
async function open(ctx: Ctx, name: string, command: string, cwd: string): Promise<Session> {
  const { m, sh } = ctx, user = caller(ctx), server = serve(m, user), host = new Pane(sh.host);
  const shell = new Shell(m, host, user, { home: false }), used = new Set([...m.procs.values()].map(p => p.tty));
  let n = 1;
  while (used.has(`pts/${n}`)) n++;
  shell.cred = { ...sh.cred, uid: user.uid }; shell.tty = `pts/${n}`; shell.ppid = server; shell.cwd = cwd; shell.login = true; shell.interactive = true; shell.name = '-bash';
  for (const [key, value] of sh.environment()) if (key !== 'SHLVL') shell.set(key, value, true);
  shell.set('PWD', cwd, true); shell.set('TERM', 'tmux-256color', true); shell.set('TMUX', `${socket(user.uid)},${server},${tmux(m).sessions.length}`, true); shell.set('TMUX_PANE', '%0', true);
  shell.process = m.spawn({ pid: shell.pid, ppid: server, args: command || '-bash', comm: command ? command.split(/\s/)[0].split('/').pop()! : 'bash', uid: user.uid, tty: shell.tty, stat: 'Ss+', rss: 5300, vsz: 8700 });
  shell.adopt(shell.process);
  const session: Session = { name, uid: user.uid, at: m.now(), attached: false, pid: shell.pid, title: command ? command.split(/\s/)[0] : 'bash' };
  tmux(m).sessions.push(session);
  logins(m).push({ kind: 'user', user: user.name, tty: shell.tty, from: `tmux(${server}).%0`, at: m.now(), pid: shell.pid });
  const ended = shell.isolated(async () => {
    if (command) { shell.interactive = false; return shell.runText(command); }
    await startup(shell);
    return shell.interact();
  }).then(() => {}, error => { if (!(error instanceof ExitShell) && !/killed/.test(String(error))) throw error; }).then(() => { if (tmux(m).sessions.includes(session)) end(m, session); });
  LIVE.set(session, { host, shell, ended });
  await others();
  return session;
}
async function attach(ctx: Ctx, session: Session): Promise<number> {
  const { m, sh } = ctx, live = LIVE.get(session);
  if (!live) return 0;
  const { host, shell, ended } = live, { hostname } = m;
  session.attached = true;
  const left = `[${session.name}] 0:${session.title}*`, right = `"${hostname.slice(0, 21)}" ${formatDate(m, sh, m.now(), '%H:%M %d-%b-%y')}`, before = host.text;
  sh.host.write(`\x1b[30;42m${left}${' '.repeat(Math.max(1, sh.host.columns - left.length - right.length))}${right}\x1b[0m\n`);
  if (before) sh.host.write(before.split('\n').slice(-20).join('\n'));
  const detached = new Promise<'detached'>(resolve => { shell.detach = () => resolve('detached'); });
  const outer = sh.root();
  outer.relay = signal => shell.key(signal);
  host.change(sh.host);
  const how = await Promise.race([ended.then(() => 'exited' as const), detached]);
  outer.relay = null; shell.detach = undefined; session.attached = false;
  host.change(null);
  sh.host.write(how === 'detached' ? `[detached (from session ${session.name})]\n` : '[exited]\n');
  return 0;
}

const ALIASES: Record<string, string> = { new: 'new-session', ls: 'list-sessions', a: 'attach-session', at: 'attach-session', attach: 'attach-session', detach: 'detach-client', rename: 'rename-session', has: 'has-session', lsw: 'list-windows', lsp: 'list-panes', send: 'send-keys', capturep: 'capture-pane', neww: 'new-window', splitw: 'split-window', lsk: 'list-keys', kill: '' };
const ABSENT = ['new-window', 'split-window', 'select-window', 'select-pane', 'kill-window', 'kill-pane', 'rename-window', 'resize-pane', 'swap-pane', 'list-clients', 'source-file', 'set-option', 'set', 'bind-key', 'list-keys', 'show-options', 'switch-client', 'next-window', 'previous-window', 'copy-mode', 'join-pane', 'break-pane', 'display-message', 'choose-tree'];
const USAGE = 'usage: tmux [-2CDlNuVv] [-c shell-command] [-f file] [-L socket-name]\n            [-S socket-path] [-T features] [command [flags]]\n';
async function run(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, user = caller(ctx);
  while (/^-[2u]$/.test(args[0] ?? '')) args = args.slice(1);
  if (args[0] === '-V') { ctx.out(`tmux ${m.distro === 'ubuntu' ? '3.4' : '3.2a'}\n`); return 0; }
  if (/^-[fLScT]/.test(args[0] ?? '')) return absent(ctx, args[0].slice(0, 2));
  if (args[0]?.startsWith('-')) { ctx.err(`tmux: unknown option -- ${args[0][1]}\n${USAGE}`); return 1; }
  const [given = 'new-session', ...rest] = args, known = ['new-session', 'list-sessions', 'attach-session', 'detach-client', 'kill-session', 'kill-server', 'rename-session', 'has-session', 'list-windows', 'list-panes', 'send-keys', 'capture-pane', 'start-server'];
  const hits = [...known, ...ABSENT].filter(name => name.startsWith(given)), command = ALIASES[given] || (hits.includes(given) || hits.length === 1 ? hits.find(name => name === given) ?? hits[0] : '');
  if (!command) { ctx.err(hits.length > 1 ? `ambiguous command: ${given}, could be: ${hits.join(', ')}\n` : `unknown command: ${given}\n`); return 1; }
  if (ABSENT.includes(command)) { ctx.err(`tmux: ${command}: 練習用の環境では使えません（1つのセッションに、窓は1つだけです）。\n`); return 2; }
  const list = mine(m, user.uid);
  const { list: options, rest: words, error } = getopt(rest, { 'new-session': 'AdDs:t:n:c:x:y:P', 'list-sessions': 'F:f:', 'attach-session': 'dt:r', 'detach-client': 's:t:aP', 'kill-session': 'aCt:', 'rename-session': 't:', 'has-session': 't:', 'send-keys': 'lt:R', 'capture-pane': 'pt:S:E:', 'list-windows': 'at:F:', 'list-panes': 'ast:F:' }[command] ?? '', {}, { first: command === 'new-session' });
  if (error) { ctx.err(`tmux: command ${command}: ${error.replace(/^invalid option -- '(.)'$/, 'unknown flag -$1').replace(/^option requires an argument -- '(.)'$/, '-$1 expects an argument')}\n`); return 1; }
  const has = (key: string) => options.some(([k]) => k === key), get = (key: string) => options.findLast(([k]) => k === key)?.[1];
  const none = () => { ctx.err(m.fs.has(`/tmp/tmux-${user.uid}`) ? `no server running on ${socket(user.uid)}\n` : `error connecting to ${socket(user.uid)} (No such file or directory)\n`); return 1; };
  const inside = tmux(m).sessions.find(s => LIVE.get(s)?.shell === sh.root());
  const find = (name: string | undefined): Session | undefined => name === undefined ? inside ?? [...list].sort((a, b) => b.at - a.at)[0] : list.find(s => s.name === name.replace(/:.*$/, '').replace(/^=/, '')) ?? (list.filter(s => s.name.startsWith(name)).length === 1 ? list.find(s => s.name.startsWith(name)) : undefined);
  const missing = (name: string | undefined) => { ctx.err(`can't find session: ${name ?? ''}\n`); return 1; };
  const created = (s: Session) => `${s.name}: 1 windows (created ${formatDate(m, sh, s.at, '%a %b %e %H:%M:%S %Y')})${s.attached ? ' (attached)' : ''}\n`;

  if (command === 'new-session') {
    if (inside && !has('d')) { ctx.err('sessions should be nested with care, unset $TMUX to force\n'); return 1; }
    let name = get('s')?.replace(/[.:]/g, '_');
    if (name !== undefined && list.some(s => s.name === name)) { if (has('A')) return attach(ctx, list.find(s => s.name === name)!); ctx.err(`duplicate session: ${name}\n`); return 1; }
    if (!has('d') && (!ctx.outTty || !ctx.in.tty)) { ctx.err('open terminal failed: not a terminal\n'); return 1; }
    if (name === undefined) { let n = 0; while (list.some(s => s.name === String(n))) n++; name = String(n); }
    const session = await open(ctx, name, words.join(' '), get('c') ? sh.path(get('c')!) : sh.cwd);
    return has('d') ? 0 : attach(ctx, session);
  }
  if (command === 'attach-session' && !list.length) { ctx.err('no sessions\n'); return 1; }
  if (!list.length) return none();
  if (command === 'list-sessions') { ctx.out(list.map(created).join('')); return 0; }
  if (command === 'kill-server') { for (const s of list) end(m, s); return 0; }
  if (command === 'start-server') return 0;
  const target = get('t') ?? get('s'), session = find(target);
  if (!session) return missing(target);
  if (command === 'has-session') return 0;
  if (command === 'attach-session') {
    if (inside) { ctx.err('sessions should be nested with care, unset $TMUX to force\n'); return 1; }
    if (!ctx.outTty) { ctx.err('open terminal failed: not a terminal\n'); return 1; }
    return attach(ctx, session);
  }
  if (command === 'detach-client') { const live = LIVE.get(session); if (!live?.shell.detach) { ctx.err('no current client\n'); return 1; } live.shell.detach(); return 0; }
  if (command === 'kill-session') {
    const live = LIVE.get(session);
    for (const s of has('a') ? list.filter(other => other !== session) : [session]) end(m, s);
    if (session.attached && !has('a')) live?.shell.detach?.();
    return 0;
  }
  if (command === 'rename-session') { if (!words[0]) { ctx.err('command rename-session: too few arguments (need at least 1)\n'); return 1; } if (list.some(s => s.name === words[0])) { ctx.err(`duplicate session: ${words[0]}\n`); return 1; } session.name = words[0]; return 0; }
  if (command === 'list-windows') { for (const s of has('a') ? list : [session]) ctx.out(`${has('a') ? `${s.name}:` : ''}0: ${s.title}* (1 panes) [${sh.host.columns}x24]${has('a') ? ' ' : ' [layout b25d,80x24,0,0,0] @0 (active)'}\n`); return 0; }
  if (command === 'list-panes') { ctx.out(`0: [${sh.host.columns}x24] [history 0/2000, 0 bytes] %0 (active)\n`); return 0; }
  const live = LIVE.get(session);
  if (command === 'send-keys') {
    let line = '';
    for (const word of words) { if (!has('l') && (word === 'Enter' || word === 'C-m')) { live?.host.type(line); line = ''; } else if (!has('l') && word === 'C-c') { live?.shell.key(2); line = ''; } else line += !has('l') && word === 'Space' ? ' ' : word; }
    await others();
    return 0;
  }
  if (command === 'capture-pane') { if (!has('p')) return absent(ctx, 'capture-pane（-p なし）'); const lines = (live?.host.text ?? '').replace(/\x1b\[[0-9;]*m/g, '').split('\n'), prompt = live && !live.shell.running ? live.shell.prompt().replace(/\x1b\[[0-9;]*m/g, '').trimEnd() : ''; ctx.out(`${[...lines.slice(-24).filter((line, k, a) => line !== '' || k < a.length - 1), ...prompt ? [prompt] : []].join('\n')}\n`); return 0; }
  return 0;
}
programs({ tmux: run });
