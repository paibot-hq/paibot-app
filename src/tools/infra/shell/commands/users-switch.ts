// Becoming someone else: su, sudo (and its rules, ./users-sudoers.ts), visudo, login, newgrp. The command, or a shell of its own, runs in
// a child Shell with the other user's numbers and the environment the real programs leave.
import type { User } from '../machine.ts';
import { programs, quoted, type Ctx, type Shell } from '../shell.ts';
import { log, logins, lookup, type Login } from '../state.ts';
import { ROOT, type Cred } from '../vfs.ts';
import { prepare, sbin, startup } from '../world.ts';
import { absent, getopt } from './getopt.ts';
import { HELP } from './users-help.ts';
import { auth, caller, checkHash, checkPassword, groupCred, GSHADOW, loginDef, loginRefused, question, row, secret, standing } from './users-db.ts';
import { Policy, readSudoers, showFault, type Sudoers } from './users-sudoers.ts';

// A child of the shell that is someone else, in this environment.
function become(ctx: Ctx, cred: Cred, env: Map<string, string>, cwd: string, umask: number): Shell {
  const child = ctx.sh.child(), pid = ctx.sh.running?.pid;
  for (const [name, v] of [...child.vars]) if (v.exported) child.vars.delete(name);
  for (const [name, value] of env) child.vars.set(name, { value, exported: true });
  child.vars.set('PWD', { value: cwd, exported: true });
  if (!env.has('SHLVL')) child.vars.set('SHLVL', { value: '0' });
  child.cred = cred; child.cwd = cwd; child.umask = umask; child.io = new Map(ctx.io);
  child.running = null; child.dirs = []; child.hashed = new Map(); child.history = [];
  if (pid !== undefined) { child.pid = pid; if (cred.uid !== ctx.sh.running!.uid) ctx.sh.running!.uid = 0; }
  return child;
}
// The user's shell with a prompt, until exit. `arg0`: what it is called (-bash for a login shell).
async function openPrompt(ctx: Ctx, from: Shell, arg0: string, login: boolean): Promise<number> {
  const { m } = ctx, sh = from.child(), plain = /(^-?|\/)(da)?sh$/.test(arg0) && m.distro === 'ubuntu';
  sh.interactive = true; sh.login = login; sh.base = sh; sh.name = arg0; sh.job = null; sh.frontJob = null; sh.history = [];
  const p = m.spawn({ pid: sh.pid, args: arg0, comm: arg0.replace(/^-|.*\//g, ''), ppid: from.pid, uid: sh.cred.uid, tty: sh.tty, stat: 'S+', rss: 5300, vsz: 8700 });
  sh.adopt(p);
  try {
    return await sh.isolated(async () => {
      if (plain) sh.options.add('dash');
      if (plain) sh.set('PS1', sh.cred.uid === 0 ? '# ' : '$ '); else { sh.shopt.add('expand_aliases'); await startup(sh); }
      return sh.interact(ctx.sh);
    });
  } finally { sh.life.end(); m.procs.delete(p.pid); }
}
// Runs a program as `child`; what the shell cannot run is told in `ctx`'s command's words.
async function launch(ctx: Ctx, child: Shell, words: string[]): Promise<number> {
  const found = child.find(words[0]);
  if (typeof found === 'string') { ctx.err(`${ctx.name}: failed to execute ${words[0]}: ${found.endsWith('denied') ? 'Permission denied' : 'No such file or directory'}\n`); return found.endsWith('denied') ? 126 : 127; }
  return child.isolated(() => child.exec(found.node, words[0], words));
}
const isShell = (path: string) => /\/(ba|da)?sh$/.test(path);
async function shellOf(ctx: Ctx, child: Shell, shell: string, { login, command, args = [], arg0 }: { login: boolean; command?: string; args?: string[]; arg0?: string }): Promise<number> {
  const name = shell.split('/').pop()!;
  if (command !== undefined) {
    if (login && isShell(shell) && name === 'bash') { const reader = child.child(); reader.login = true; reader.interactive = false; await loginFiles(reader); child.vars = new Map([...reader.vars].filter(([key, v]) => v.exported && key !== 'SHLVL')); child.vars.set('SHLVL', { value: '0' }); }
    return launch(ctx, child, [shell, '-c', command, ...args.length ? args : [login ? `-${name}` : name]]);
  }
  if (!isShell(shell) || !child.m.fs.has(shell) || args.length || !ctx.in.tty) return launch(ctx, child, [shell, ...args]);
  return openPrompt(ctx, child, arg0 ?? (login ? `-${name}` : name), login);
}
// What a login shell reads, for one that runs only a command: no prompt, so ~/.bashrc stops at its first lines.
async function loginFiles(sh: Shell) { sh.vars.delete('PS1'); await startup(sh); }

const etcPath = (ctx: Ctx, root: boolean) => /^PATH="?([^"\n]+)/m.exec(ctx.m.text('/etc/environment'))?.[1] ?? (root ? '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin' : '/usr/local/bin:/usr/bin:/usr/local/sbin:/usr/sbin');
const homeOf = (ctx: Ctx, user: User) => ctx.m.fs.has(user.home)?.type === 'd';
const maskFor = (ctx: Ctx, user: User) => ctx.m.distro === 'ubuntu' && user.uid !== 0 && ctx.m.groupName(user.gid) === user.name ? 0o002 : 0o022;
const mailOf = (ctx: Ctx, user: User) => `${loginDef(ctx.m, 'MAIL_DIR') ?? '/var/mail'}/${user.name}`;
function loginEnv(ctx: Ctx, user: User): Map<string, string> {
  return new Map(Object.entries({ SHELL: user.shell || '/bin/sh', PWD: user.home, LOGNAME: user.name, HOME: user.home, LANG: ctx.sh.env('LANG') ?? 'C.UTF-8', TERM: ctx.sh.env('TERM') ?? 'xterm-256color', USER: user.name, SHLVL: '0', PATH: etcPath(ctx, user.uid === 0), MAIL: mailOf(ctx, user) }));
}

async function su(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx;
  let login = false;
  // A bare "-" means a login shell, wherever it stands before the name.
  const at = args.indexOf('-');
  if (at >= 0 && !args.slice(0, at).some((arg, k) => !arg.startsWith('-') && !/^-[csgGw]$/.test(args[k - 1] ?? ''))) { login = true; args = args.filter((_, k) => k !== at); }
  const { list, rest, error } = getopt(args, 'c:fg:G:hlmpPs:T:V', { command: 'c', 'session-command=': 'C', fast: 'f', group: 'g', 'supp-group': 'G', login: 'l', 'preserve-environment': 'p', pty: 'P', shell: 's', 'whitelist-environment=': 'w', help: 'h', version: 'V' });
  if (error) { ctx.err(`su: ${error}\nTry 'su --help' for more information.\n`); return 1; }
  const has = (key: string) => list.some(([k]) => k === key), get = (key: string) => list.findLast(([k]) => k === key)?.[1];
  if (has('h')) { ctx.out(HELP.su); return 0; }
  for (const key of ['g', 'G', 'C', 'w', 'T']) if (has(key)) return absent(ctx, key);
  if (has('l')) login = true;
  const me = caller(ctx), user = m.user(rest[0] ?? 'root');
  if (!user) { ctx.err(`su: user ${rest[0]} does not exist or the user entry does not contain all the required fields\n`); return 1; }
  const refuse = async (message = 'Authentication failure', wait = 0) => { if (wait) await sh.wait(wait); ctx.err(`su: ${message}\n`); return 1; };
  if (me.uid !== 0) {
    const given = await secret(ctx, 'Password: ');
    if (given === null || !checkPassword(m, user.name, given)) {
      auth(ctx, `pam_unix(su${login ? '-l' : ''}:auth): authentication failure; logname=${me.name} uid=${me.uid} euid=0 tty=/dev/${sh.tty} ruser=${me.name} rhost=  user=${user.name}`, { priority: 5 });
      auth(ctx, `FAILED SU (to ${user.name}) ${me.name} on ${sh.tty}`, { priority: 5 });
      return refuse(undefined, 2);
    }
  }
  const state = standing(m, user.name);
  if (state.state === 'expired') { ctx.err('Your account has expired; please contact your system administrator.\n'); return refuse(); }
  if (state.state === 'change') {
    ctx.err(`You are required to change your password immediately (${state.why}).\nChanging password for ${user.name}.\n`);
    const old = await secret(ctx, 'Current password: ');
    if (old === null || !checkPassword(m, user.name, old)) return refuse('Authentication token manipulation error', 1);
    const { newPassword } = await import('./users.ts');
    if (await newPassword(ctx, user.name, old) !== 'set') return refuse('Authentication token manipulation error');
  } else if (state.warn !== undefined) ctx.err(state.warn === 0 ? 'Warning: your password will expire today.\n' : `Warning: your password will expire in ${state.warn} day${state.warn === 1 ? '' : 's'}.\n`);
  auth(ctx, `(to ${user.name}) ${me.name} on ${sh.tty}`, { priority: 5 });
  auth(ctx, `pam_unix(su${login ? '-l' : ''}:session): session opened for user ${user.name}(uid=${user.uid}) by ${me.name}(uid=${me.uid})`);
  const keep = has('m') || has('p'), env = login ? loginEnv(ctx, user) : new Map(sh.environment());
  // The locale set for the whole system (update-locale, localectl).
  const lang = login && /^LANG=["']?([^"'\n]+)/m.exec(m.text(m.distro === 'ubuntu' ? '/etc/default/locale' : '/etc/locale.conf'))?.[1];
  if (lang) env.set('LANG', lang);
  if (!login && !keep) {
    env.set('HOME', user.home); env.set('SHELL', user.shell || '/bin/sh');
    if (user.uid !== 0) { env.set('USER', user.name); env.set('LOGNAME', user.name); }
    if (m.distro === 'ubuntu') env.set('PATH', etcPath(ctx, user.uid === 0));
  }
  let shell = get('s') ?? (keep ? sh.env('SHELL') : user.shell) ?? '/bin/sh';
  // Only root may give another shell to someone whose own is not one of /etc/shells.
  if (me.uid !== 0 && shell !== user.shell && !m.text('/etc/shells').split('\n').includes(user.shell || '/bin/sh')) { ctx.err(`su: using restricted shell ${user.shell}\n`); shell = user.shell; }
  if (!keep) env.set('SHELL', shell || '/bin/sh');
  if (!login) env.set('SHLVL', sh.get('SHLVL') ?? '1');
  let cwd = login ? user.home : sh.cwd;
  if (login && !homeOf(ctx, user)) { ctx.err(`su: warning: cannot change directory to ${user.home}: No such file or directory\n`); cwd = sh.cwd; }
  const child = become(ctx, m.cred(user), env, cwd, maskFor(ctx, user));
  try { return await shellOf(ctx, child, shell || '/bin/sh', { login, command: get('c'), args: rest.slice(1) }); } finally { auth(ctx, `pam_unix(su${login ? '-l' : ''}:session): session closed for user ${user.name}`); }
}

// login: asks who it is, and opens a login shell where it was called.
async function login(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, { list, rest, error } = getopt(args, 'fh:p', {});
  if (caller(ctx).uid !== 0 && sh.cred.uid !== 0) { ctx.err('login: Cannot possibly work without effective root\n'); return 1; }
  if (error) { ctx.err(m.distro === 'ubuntu' ? `login: ${error}\nUsage: login [-p] [name]\n       login [-p] [-h host] [-f name]\n` : `login: ${error}\nTry 'login --help' for more information.\n`); return 1; }
  const known = list.some(([key]) => key === 'f') && rest.length > 0;
  let name: string | undefined = rest[0];
  for (let tries = 0; !known; name = undefined) {
    while (!name) { const typed = await question(ctx, `${m.distro === 'ubuntu' ? '' : '\n'}${m.hostname.split('.')[0]} login: `); if (typed === null) return 1; name = typed.trim(); }
    // /run/nologin is looked at before the password on Ubuntu, after it on AlmaLinux.
    const closed = loginRefused(m, name);
    if (closed !== null && m.distro === 'ubuntu') ctx.out(`${closed}\n`);
    else {
      const given = await secret(ctx, 'Password: ');
      if (given === null) return 1;
      if (m.user(name) && checkPassword(m, name, given)) { if (closed === null) break; ctx.out(`${closed}\n`); return 1; }
    }
    auth(ctx, `pam_unix(login:auth): authentication failure; logname=${name} uid=0 euid=0 tty=/dev/${sh.tty} ruser= rhost=${m.user(name) ? `  user=${name}` : ''}`, { priority: 5 });
    auth(ctx, `FAILED LOGIN (${++tries}) on '/dev/${sh.tty}' FOR '${m.user(name) ? name : 'UNKNOWN'}', Authentication failure`, { priority: 5 });
    logins(m).push({ kind: 'failed', user: name, tty: sh.tty, from: '', at: m.now(), end: m.now() });
    await sh.wait(3);
    ctx.out('\nLogin incorrect\n');
    if (tries >= 5) { ctx.out('Maximum number of tries exceeded (5)\n'); return 1; }
  }
  const user = m.user(name!);
  if (!user) { ctx.err('\nLogin incorrect\n'); return 1; }
  const { greeting } = await import('./ssh-client.ts'), hushed = m.fs.has(`${user.home}/.hushlogin`), home = homeOf(ctx, user);
  if (!hushed) ctx.out(await greeting(m));
  if (!home) ctx.out('No directory, logging in with HOME=/\n');
  const entry: Login = { kind: 'user', user: user.name, tty: sh.tty, from: '', at: m.now(), pid: sh.running?.pid };
  logins(m).push(entry);
  auth(ctx, `pam_unix(login:session): session opened for user ${user.name}(uid=${user.uid}) by ${user.name}(uid=0)`);
  const env = loginEnv(ctx, user);
  if (!home) env.set('HOME', '/');
  try { await shellOf(ctx, become(ctx, m.cred(user), env, home ? user.home : '/', maskFor(ctx, user)), user.shell || '/bin/sh', { login: true }); return 0; }
  finally { entry.end = m.now(); auth(ctx, `pam_unix(login:session): session closed for user ${user.name}`); }
}

// su for root's scripts: no password, and with -u a command in place of a shell.
async function runuser(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, { list, rest, error } = getopt(args, 'c:fg:G:hlmpPs:u:T:w:V', { user: 'u', command: 'c', 'session-command=': 'C', login: 'l', shell: 's', group: 'g', 'supp-group': 'G', 'preserve-environment': 'p', pty: 'P', help: 'h', version: 'V' }, { first: true });
  if (error) { ctx.err(`runuser: ${error}\nTry 'runuser --help' for more information.\n`); return 1; }
  const has = (key: string) => list.some(([k]) => k === key), name = list.findLast(([k]) => k === 'u')?.[1];
  if (has('h')) { ctx.out(HELP.runuser); return 0; }
  if (sh.cred.uid !== 0) { ctx.err('runuser: may not be used by non-root users\n'); return 1; }
  const asked = name ?? args.find((arg, k) => !arg.startsWith('-') && !/^-[csgGwT]$/.test(args[k - 1] ?? '')) ?? 'root', user = m.user(asked);
  if (name !== undefined && !rest.length) { ctx.err('runuser: no command was specified\n'); return 1; }
  if (!user) { ctx.err(`runuser: user ${asked} does not exist or the user entry does not contain all the required fields\n`); return 1; }
  if (name === undefined) return su(ctx, args);
  for (const key of ['g', 'G', 'P', 'w', 'T']) if (has(key)) return absent(ctx, key);
  const env = new Map(sh.environment()), found = sh.find(rest[0]);
  if (!has('m') && !has('p')) { env.set('HOME', user.home); env.set('SHELL', user.shell || '/bin/sh'); if (user.uid !== 0) { env.set('USER', user.name); env.set('LOGNAME', user.name); } }
  env.set('SHLVL', sh.get('SHLVL') ?? '1');
  if (typeof found === 'string') { ctx.err(`runuser: failed to execute ${rest[0]}: ${found.endsWith('denied') ? 'Permission denied' : 'No such file or directory'}\n`); return 1; }
  auth(ctx, `pam_unix(runuser:session): session opened for user ${user.name}(uid=${user.uid}) by (uid=0)`, { ident: 'runuser' });
  try { return await launch(ctx, become(ctx, m.cred(user), env, sh.cwd, sh.umask), rest); } finally { auth(ctx, `pam_unix(runuser:session): session closed for user ${user.name}`, { ident: 'runuser' }); }
}

async function newgrp(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, login = args[0] === '-' || args[0] === '-l';
  if (login) args = args.slice(1);
  if (args.length > 1 || args[0]?.startsWith('-')) { ctx.err('Usage: newgrp [-] [group]\n'); return 1; }
  const me = caller(ctx), group = args[0] === undefined ? m.group(me.gid) : m.group(args[0]) ?? (/^\d+$/.test(args[0]) ? m.group(Number(args[0])) : undefined);
  if (!group) return ctx.fail(`group '${args[0]}' does not exist`, 1);
  if (me.uid !== 0 && group.gid !== me.gid && !group.members.includes(me.name)) {
    const given = await secret(ctx, 'Password: '), hash = row(m, GSHADOW, group.name)?.[1] ?? '!';
    if (given === null || !checkHash(hash, given)) { ctx.err('Invalid password.\n'); return 1; }
  }
  const cred: Cred = { uid: me.uid, gid: group.gid, groups: [group.gid, ...new Set([...sh.cred.groups, sh.cred.gid])] };
  const child = become(ctx, cred, new Map(sh.environment()), login ? me.home : sh.cwd, sh.umask);
  return shellOf(ctx, child, sh.env('SHELL') ?? '/bin/bash', { login });
}

// sudo. Who has given their password lately, and has been lectured (AlmaLinux).
interface Tickets { at: Record<string, number>; lectured: string[] }
const LECTURE = `
We trust you have received the usual lecture from the local System
Administrator. It usually boils down to these three things:

    #1) Respect the privacy of others.
    #2) Think before you type.
    #3) With great power comes great responsibility.

`;
const SUDO_LONG = { askpass: 'A', 'auth-type=': 'a', background: 'b', bell: 'B', 'close-from=': 'C', chdir: 'D', edit: 'e', 'preserve-env=?': 'E', group: 'g', help: 'h', 'host=': 'x', login: 'i', 'remove-timestamp': 'K', 'reset-timestamp': 'k', list: 'l', 'non-interactive': 'n', 'no-update': 'N', 'preserve-groups': 'P', prompt: 'p', chroot: 'R', role: 'r', stdin: 'S', shell: 's', type: 't', 'command-timeout': 'T', 'other-user': 'U', user: 'u', version: 'V', validate: 'v', 'set-home': 'H' };
// The settings that hold for a user, as sudo -l prints them: wrapped, after four spaces.
function defaultsText(s: Sudoers): string {
  const lines: string[] = [];
  let line = '';
  for (const [k, entry] of s.defaults.entries()) {
    const text = entry.text + (k < s.defaults.length - 1 ? ',' : '');
    if (line && 4 + line.length + 1 + text.length > 79) { lines.push(line); line = text; } else line += line ? ` ${text}` : text;
  }
  if (line) lines.push(line);
  return lines.map(entry => `    ${entry}\n`).join('');
}
async function sudo(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, me = caller(ctx), rhel = m.distro === 'rhel';
  const edits = ctx.name === 'sudoedit';
  const { list, rest, error } = getopt(args, 'Aa:bBC:D:eEg:hHiKklnNPp:R:r:Sst:T:U:u:Vv', SUDO_LONG, { first: true });
  if (error) { ctx.err(`sudo: ${error}\n${HELP.sudo}`); return 1; }
  const has = (key: string) => list.some(([k]) => k === key), get = (key: string) => list.findLast(([k]) => k === key)?.[1];
  if (has('h')) { ctx.out(`sudo - execute a command as another user\n\n${HELP.sudo}`); return 0; }
  if (has('V')) { ctx.out(rhel ? 'Sudo version 1.9.5p2\nSudoers policy plugin version 1.9.5p2\nSudoers file grammar version 48\nSudoers I/O plugin version 1.9.5p2\n' : 'Sudo version 1.9.15p5\nSudoers policy plugin version 1.9.15p5\nSudoers file grammar version 50\nSudoers I/O plugin version 1.9.15p5\nSudoers audit plugin version 1.9.15p5\n'); return 0; }
  for (const key of ['A', 'a', 'B', 'C', 'P', 'R', 'r', 't', 'T', 'x', 'D']) if (has(key)) return absent(ctx, key);
  const usage = () => { ctx.err(HELP.sudo); return 1; };
  const tickets = m.part<Tickets>('sudo', () => ({ at: {}, lectured: [] })), key = `${me.uid}:${sh.tty}`;
  if (has('K') || has('k')) { delete tickets.at[key]; if (!rest.length && !['l', 'v', 'i', 's'].some(has)) return 0; }
  const edit = has('e') || edits;
  if (['l', 'v', 'e'].filter(has).length > 1 || (has('i') && has('s')) || ((has('v') || (has('U') && !has('l'))) && (rest.length || has('U')))) return usage();
  const vars: [string, string][] = [];
  while (!has('l') && !edit && /^[A-Za-z_]\w*=/.test(rest[0] ?? '')) { const word = rest.shift()!, at = word.indexOf('='); vars.push([word.slice(0, at), word.slice(at + 1)]); }
  if (!rest.length && !['l', 'v', 'i', 's'].some(has)) return usage();

  // (AlmaLinux finds its own name through systemd, and so does Ubuntu while it asks systemd-resolved.)
  if (!rhel && !m.fs.text(m.fs.has('/etc/resolv.conf') ?? m.fs.has('/etc/passwd')!).includes('nameserver 127.0.0.53') && !lookup(m, m.hostname)) ctx.err(`sudo: unable to resolve host ${m.hostname}: Name or service not known\n`);
  // The rules, whatever is wrong in them told first.
  const rules = readSudoers(m), policy = new Policy(m, rules);
  for (const line of rules.refused) ctx.err(`sudo: ${line}\n`);
  for (const fault of rules.faults) { ctx.err(showFault(fault)); auth(ctx, `${me.name.padStart(8)} : ${fault.path}:${fault.line}:${fault.column}: ${fault.message}`, { priority: 1 }); }
  if (!rules.files.length) { ctx.err('sudo: no valid sudoers sources found, quitting\nsudo: error initializing audit plugin sudoers_audit\n'); return 1; }
  const findUser = (text: string) => text.startsWith('#') ? m.user(Number(text.slice(1))) : m.user(text), unknown = (text: string) => { ctx.err(`sudo: unknown user ${text}\n${rhel || !has('l') ? 'sudo: error initializing audit plugin sudoers_audit\n' : ''}`); return 1; };
  const asGroup = get('g') ?? null, target = findUser(get('u') ?? (asGroup !== null ? me.name : 'root'));
  if (!target) return unknown(get('u')!);
  if (asGroup !== null && !m.group(asGroup)) { ctx.err(`sudo: unknown group ${asGroup}\nsudo: error initializing audit plugin sudoers_audit\n`); return 1; }
  const secure = policy.setting('secure_path')?.value ?? undefined, path = secure ?? sh.get('PATH') ?? '';
  const mineRules = policy.rules(me);

  const audit = (what: string, command: string) => log(m, 'sudo', `${me.name.padStart(8)} : ${what}TTY=${sh.tty} ; PWD=${sh.cwd} ; USER=${target.name}${asGroup ? ` ; GROUP=${asGroup}` : ''} ; COMMAND=${command}`, { facility: 'authpriv', priority: what ? 1 : 5, pid: sh.running?.pid });
  // Asks for one's own password, unless it was given in the last minutes. False when it is refused. It is remembered only once
  // something was allowed with it.
  const remember = () => { if (me.uid !== 0 && !has('k')) tickets.at[key] = m.now(); };
  const authenticate = async (command: string): Promise<boolean> => {
    if (me.uid === 0 || (me.uid === target.uid && asGroup === null && !has('l') && !has('v'))) return true;
    const minutes = Number(policy.setting('timestamp_timeout')?.value ?? (rhel ? 5 : 15)), at = tickets.at[key];
    if (at !== undefined && !has('k') && (minutes < 0 || m.now() - at < minutes * 60_000)) return true;
    if (has('n')) { ctx.err('sudo: a password is required\n'); audit('a password is required ; ', command); return false; }
    if (rhel && !tickets.lectured.includes(me.name)) { ctx.err(LECTURE); tickets.lectured.push(me.name); }
    const prompt = (get('p') ?? '[sudo] password for %p: ').replace(/%([puUhH%])/g, (_, c: string) => ({ p: me.name, u: me.name, U: target.name, h: m.hostname, H: m.hostname, '%': '%' })[c] ?? '');
    const tries = Number(policy.setting('passwd_tries')?.value ?? 3), typed = has('S') ? { ...ctx, in: Object.assign(Object.create(Object.getPrototypeOf(ctx.in) as object) as typeof ctx.in, ctx.in, { tty: false }) } : null;
    let wrong = 0;
    for (; wrong < tries; wrong++) {
      const given = typed ? (ctx.err(prompt), await ctx.in.readLine()) : await sh.host.ask(prompt, { secret: true });
      if (given === null) { ctx.err(`${typed ? '' : '\n'}sudo: no password was provided\n${wrong ? `sudo: ${wrong} incorrect password attempt${wrong > 1 ? 's' : ''}\n` : 'sudo: a password is required\n'}`); audit(wrong ? `${wrong} incorrect password attempt${wrong > 1 ? 's' : ''} ; ` : 'a password is required ; ', command); return false; }
      if (checkPassword(m, me.name, given)) return true;
      if (!wrong) auth(ctx, `pam_unix(sudo:auth): authentication failure; logname= uid=${me.uid} euid=0 tty=/dev/${sh.tty} ruser=${me.name} rhost=  user=${me.name}`, { priority: 5 });
      await sh.wait(2);
      if (wrong < tries - 1) ctx.err('Sorry, try again.\n');
    }
    ctx.err(`sudo: ${tries} incorrect password attempts\n`);
    audit(`${tries} incorrect password attempts ; `, command);
    return false;
  };
  const stranger = async (command: string) => { if (!await authenticate(command)) return 1; ctx.err(`${me.name} is not in the sudoers file.${rhel ? '  This incident will be reported.' : ''}\n`); audit('user NOT in sudoers ; ', command); return 1; };

  if (has('v')) {
    if (!mineRules.length && me.uid !== 0) return stranger('validate');
    if (!mineRules.every(rule => rule.commands.every(c => c.nopasswd)) && !await authenticate('validate')) return 1;
    remember();
    return 0;
  }
  if (has('l')) {
    const other = get('U'), of = other === undefined ? me : findUser(other);
    if (!of) return unknown(other!);
    const free = mineRules.some(rule => rule.commands.some(c => c.nopasswd));
    if (!free) { if (!await authenticate('list')) return 1; if (mineRules.length) remember(); }
    if (of.uid !== me.uid && me.uid !== 0 && !policy.allows(me, '/usr/bin/true', [], m.user('root')!, null)?.all) { ctx.err(`Sorry, user ${me.name} is not allowed to execute 'list' as ${of.name} on ${m.hostname}.\n`); return 1; }
    if (rest.length) {
      const probe = sh.fork(); probe.set('PATH', path);
      const found = probe.find(rest[0]);
      if (typeof found === 'string') { ctx.err(`sudo: ${rest[0]}: command not found\n`); return 1; }
      if (of.uid !== 0 && !policy.allows(of, found.path, rest.slice(1), target, asGroup)) return 1;
      ctx.out(`${[found.path, ...rest.slice(1)].join(' ')}\n`);
      return 0;
    }
    if (!policy.rules(of).length) { (other === undefined ? ctx.err : ctx.out)(other === undefined ? `Sorry, user ${me.name} may not run sudo on ${m.hostname}.\n` : `User ${of.name} is not allowed to run sudo on ${m.hostname}.\n`); return other === undefined ? 1 : 0; }
    ctx.out(`${rules.defaults.length ? `Matching Defaults entries for ${of.name} on ${m.hostname}:\n${defaultsText(rules)}\n` : ''}User ${of.name} may run the following commands on ${m.hostname}:\n${policy.listing(of)}`);
    return 0;
  }

  // What is to run: the words given, or a shell.
  const shell = has('i') ? target.shell || '/bin/sh' : has('s') ? sh.env('SHELL') ?? me.shell : '';
  const escaped = rest.map(word => word.replace(/[^A-Za-z0-9_$-]/g, '\\$&')).join(' ');
  const words = edit ? ['sudoedit', ...rest] : shell ? [shell, ...rest.length ? ['-c', escaped] : []] : rest;
  const probe = sh.fork();
  probe.set('PATH', path); probe.cred = m.cred(target);
  const found = edit ? null : probe.find(words[0]);
  const full = found && typeof found !== 'string' ? words[0].includes('/') ? words[0] : found.path : words[0];
  const command = [full, ...words.slice(1).map(word => /[\s'\\]/.test(word) ? `'${word.replace(/'/g, "\\'")}'` : word)].join(' ');
  const allowed = me.uid === 0 && !mineRules.length ? { nopasswd: true, setenv: true, all: true } : policy.allows(me, full, words.slice(1), target, asGroup);
  if (!allowed && !mineRules.length) return stranger(command);
  if (!allowed?.nopasswd && !await authenticate(command)) return 1;
  if (typeof found === 'string') {
    if (found.endsWith('required file not found')) { ctx.err(`sudo: unable to execute ${words[0]}: No such file or directory\n`); return 1; }
    ctx.err(`sudo: ${words[0]}: command not found\n`);
    if (words[0] === 'cd' && !rhel) ctx.err('sudo: "cd" is a shell built-in command, it cannot be run directly.\nsudo: the -s option may be used to run a privileged shell.\nsudo: the -D option may be used to run a command in a specific directory.\n');
    audit('command not found ; ', command);
    return 1;
  }
  if (!allowed) {
    const as = asGroup === null ? target.name : `${target.name}:${asGroup}`;
    ctx.err(`Sorry, user ${me.name} is not allowed to execute '${[full, ...words.slice(1)].join(' ')}' as ${as} on ${m.hostname}.\n`);
    audit('command not allowed ; ', command);
    return 1;
  }
  if (vars.length && !allowed.setenv) { ctx.err(`sudo: sorry, you are not allowed to set the following environment variables: ${vars.map(([name]) => name).join(', ')}\n`); return 1; }
  if (!allowed.nopasswd) remember();
  audit('', command);
  auth(ctx, `pam_unix(sudo${has('i') ? '-i' : ''}:session): session opened for user ${target.name}(uid=${target.uid}) by ${me.name}(uid=${me.uid})`);

  const cred = m.cred(target), id: Cred = asGroup === null ? cred : { uid: cred.uid, gid: m.group(asGroup)!.gid, groups: [m.group(asGroup)!.gid, ...groupCred(cred)] };
  let env: Map<string, string>;
  if (has('i')) { env = loginEnv(ctx, target); if (rhel && target.uid === 0 && secure) env.set('PATH', secure); }
  else {
    env = new Map();
    const kept = has('E') && !get('E') ? sh.environment().map(([name]) => name) : [...(get('E') ?? '').split(','), 'LANG', 'LANGUAGE', 'LC_ALL', 'LS_COLORS', 'TERM', 'DISPLAY', 'COLORTERM', ...(rules.defaults.filter(entry => entry.name === 'env_keep').flatMap(entry => entry.value?.split(/\s+/) ?? []))];
    for (const name of kept) { const value = sh.env(name); if (value !== undefined && name !== 'SHLVL') env.set(name, value); }
    if (policy.setting('env_reset')?.not) for (const [name, value] of sh.environment()) env.set(name, value);
    env.set('PATH', path); env.set('MAIL', mailOf(ctx, target));
    for (const name of ['LOGNAME', 'USER']) env.set(name, target.name);
    if (!has('E') || has('H') || !env.has('HOME')) env.set('HOME', target.home);
    env.set('SHELL', has('s') ? shell : target.shell || '/bin/sh');
  }
  env.set('SUDO_COMMAND', [full, ...words.slice(1)].join(' ')); env.set('SUDO_USER', me.name); env.set('SUDO_UID', String(me.uid)); env.set('SUDO_GID', String(me.gid));
  for (const [name, value] of vars) env.set(name, value);
  env.delete('SHLVL');
  const child = become(ctx, id, env, has('i') && homeOf(ctx, target) ? target.home : sh.cwd, rhel ? sh.umask | 0o022 : maskFor(ctx, target));
  try {
    if (edit) return await sudoedit(ctx, child, rest);
    if (shell) return await shellOf(ctx, child, shell, { login: has('i'), command: rest.length ? escaped : undefined, arg0: has('i') ? undefined : shell });
    if (has('b')) { const line = words.map(quoted).join(' '); return await child.isolated(() => child.runText(`${line} &`)); }
    return await child.isolated(() => child.exec((found as Exclude<typeof found, string | null>).node, full, words));
  } finally { auth(ctx, `pam_unix(sudo${has('i') ? '-i' : ''}:session): session closed for user ${target.name}`); }
}
// sudo -e: edits a copy, which is put back.
async function sudoedit(ctx: Ctx, child: Shell, files: string[]): Promise<number> {
  const { edit } = await import('./vi.ts');
  for (const file of files) {
    const path = child.path(file), node = ctx.m.fs.has(path);
    if (node?.type === 'd') { ctx.err(`sudoedit: ${file}: not a regular file\n`); return 1; }
    const copy = `/var/tmp/${path.split('/').pop()}.XX${ctx.sh.running?.pid ?? 1}`, before = node ? ctx.m.fs.text(node) : '';
    ctx.m.put(copy, before, { mode: 0o600, uid: ctx.sh.cred.uid });
    await edit(ctx, copy);
    const after = ctx.m.text(copy);
    if (after === before) ctx.err(`sudoedit: ${file} unchanged\n`); else ctx.m.fs.write(path, after, ROOT);
    if (ctx.m.fs.has(copy)) ctx.m.fs.unlink(copy, ROOT);
  }
  return 0;
}

const VISUDO = 'usage: visudo [-chqsV] [[-f] sudoers ]\n';
async function visudo(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx;
  const { list, rest, error } = getopt(args, 'cf:hqsVx:IOP', { check: 'c', file: 'f', help: 'h', quiet: 'q', strict: 's', version: 'V', 'no-includes': 'I', owner: 'O', perms: 'P' });
  if (error) { ctx.err(`visudo: ${error}\n${VISUDO}`); return 1; }
  const has = (key: string) => list.some(([k]) => k === key);
  if (has('h')) { ctx.out(`visudo - safely edit the sudoers file\n\n${VISUDO}\nOptions:\n  -c, --check              check-only mode\n  -f, --file=sudoers       specify sudoers file location\n  -h, --help               display help message and exit\n  -q, --quiet              less verbose (quiet) syntax error messages\n  -s, --strict             strict syntax checking\n  -V, --version            display version information and exit\n`); return 0; }
  if (has('V')) { ctx.out(`visudo version ${m.distro === 'ubuntu' ? '1.9.15p5' : '1.9.5p2'}\nvisudo grammar version ${m.distro === 'ubuntu' ? 50 : 48}\n`); return 0; }
  for (const key of ['x', 'I', 'O', 'P']) if (has(key)) return absent(ctx, key);
  const given = list.findLast(([k]) => k === 'f')?.[1] ?? rest[0], path = given === undefined ? '/etc/sudoers' : sh.path(given), node = m.fs.has(path, sh.cred);
  const main = path === '/etc/sudoers';
  if (has('c')) {
    if (!node || !m.fs.can(node, 4, sh.cred)) { ctx.err(`visudo: unable to open ${given ?? path}: ${node || sh.cred.uid !== 0 && m.fs.has(path) ? 'Permission denied' : 'No such file or directory'}\n`); return 1; }
    const s = readSudoers(m, path, main ? { any: true } : { text: m.fs.text(node), any: true });
    if (s.faults.length) { for (const fault of s.faults) if (has('q')) break; else ctx.err(showFault(fault.path === path ? { ...fault, path: given ?? path } : fault)); return 1; }
    if (!has('q')) for (const line of s.warnings) ctx.err(`${line.replace(`${path}:`, `${given ?? path}:`)}\n`);
    let bad = 0;
    for (const file of s.files) {
      const at = m.fs.has(file)!, wrong = !(main || !given) ? [] : [at.uid !== 0 || at.gid !== 0 ? 'wrong owner (uid, gid) should be (0, 0)' : '', (at.mode & 0o777) !== 0o440 ? 'bad permissions, should be mode 0440' : ''].filter(Boolean);
      if (wrong.length) { ctx.err(wrong.map(text => `${file === path ? given ?? path : file}: ${text}\n`).join('')); bad = 1; } else if (!has('q')) ctx.out(`${file === path ? given ?? path : file}: parsed OK\n`);
    }
    return bad;
  }
  if (sh.cred.uid !== 0) { ctx.err(`visudo: ${given ?? path}: Permission denied\n`); return 1; }
  const { edit } = await import('./vi.ts');
  const temporary = `${path}.tmp`, before = node ? m.fs.text(node) : '';
  m.put(temporary, before, { mode: 0o700 });
  const drop = () => { if (m.fs.has(temporary)) m.fs.unlink(temporary, ROOT); };
  for (;;) {
    await edit(ctx, temporary);
    const after = m.text(temporary);
    if (after === before && node) { ctx.err(`visudo: ${temporary} unchanged\n`); drop(); return 0; }
    // The file as it would be, with the others it brings in.
    const s = readSudoers(m, path, { text: after });
    let keep = !s.faults.length;
    if (keep) for (const line of s.warnings.filter(text => !text.startsWith('Warning'))) ctx.err(`${line}\n`);
    for (const fault of s.faults) ctx.err(showFault(fault.path === path ? { ...fault, path: temporary } : fault));
    while (!keep) {
      const answer = (await sh.host.ask('What now? '))?.trim() ?? 'x';
      if (answer === 'e') break;
      if (answer === 'x') { drop(); return 0; }
      if (answer === 'Q') { keep = true; break; }
      ctx.out('Options are:\n  (e)dit sudoers file again\n  e(x)it without saving changes to sudoers file\n  (Q)uit and save changes to sudoers file (DANGER!)\n\n');
    }
    if (keep) { m.put(path, after, { mode: node?.mode ?? 0o440, uid: node?.uid ?? 0, gid: node?.gid ?? 0 }); drop(); return 0; }
  }
}

programs({
  su, runuser, login, newgrp, sudo, sudoedit: sudo, visudo,
  nologin(ctx) { ctx.out('This account is currently not available.\n'); return 1; },
});
sbin('runuser', 'visudo', 'nologin');
prepare(m => {
  for (const name of ['su', 'sudo', 'newgrp']) { const node = m.fs.has(`/usr/bin/${name}`); if (node) node.mode = 0o4755; }
  if (m.fs.has('/usr/bin/sudoedit')) { m.fs.unlink('/usr/bin/sudoedit', ROOT); const node = m.put('/usr/bin/sudoedit', '', { mode: 0o4755 }); node.bin = 'sudoedit'; node.size = 277936; }
});
