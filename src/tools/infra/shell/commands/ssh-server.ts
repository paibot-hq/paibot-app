// The other end of ./ssh.ts: sshd's settings (read when it starts or reloads, not when the file is saved), its host keys, whom it lets
// in, and what a login leaves in the log. It imitates sshd and contains no real cryptography (see ./ssh-lib.ts).
import type { Machine, User } from '../machine.ts';
import { programs, type Ctx } from '../shell.ts';
import { findUnit, log, logins, UNIT_CHECKS, type Unit } from '../state.ts';
import type { Inode } from '../vfs.ts';
import { prepare, sbin } from '../world.ts';
import { getopt } from './getopt.ts';
import { fingerprint, kindName, makeKey, publicLine, readPublic, seeded, wildcard, writePrivate, type Kind, type PublicKey, type Random } from './ssh-lib.ts';

const CONFIG = '/etc/ssh/sshd_config';
interface Entry { key: string; value: string; match?: string }
// What the running sshd goes by.
interface Live { entries: Entry[]; keys: PublicKey[] }
export const unitName = (m: Machine) => m.distro === 'ubuntu' ? 'ssh.service' : 'sshd.service';

// Settings: the ones that take yes or no, those with words of their own, and the rest.
const YESNO = ['passwordauthentication', 'pubkeyauthentication', 'kbdinteractiveauthentication', 'challengeresponseauthentication', 'permitemptypasswords', 'usepam', 'x11uselocalhost', 'printmotd', 'printlastlog', 'strictmodes', 'tcpkeepalive', 'usedns', 'permittty', 'x11forwarding', 'allowagentforwarding', 'gssapiauthentication', 'gssapicleanupcredentials', 'kerberosauthentication', 'hostbasedauthentication', 'ignorerhosts', 'exposeauthinfo', 'disableforwarding'];
const WORDS: Record<string, string[]> = { permitrootlogin: ['without-password', 'prohibit-password', 'forced-commands-only', 'yes', 'no'], allowtcpforwarding: ['yes', 'all', 'no', 'remote', 'local'], gatewayports: ['clientspecified', 'yes', 'no'], addressfamily: ['inet', 'inet6', 'any'], compression: ['yes', 'delayed', 'no'], loglevel: ['quiet', 'fatal', 'error', 'info', 'verbose', 'debug', 'debug1', 'debug2', 'debug3'] };
const NUMBERS = ['maxauthtries', 'maxsessions', 'clientalivecountmax', 'x11displayoffset'];
const LISTS = ['allowusers', 'denyusers', 'allowgroups', 'denygroups', 'authorizedkeysfile', 'acceptenv', 'subsystem', 'setenv', 'permitopen', 'permitlisten', 'forcecommand', 'authenticationmethods', 'match', 'include', 'authorizedkeyscommand', 'rekeylimit', 'ipqos'];
const OTHERS = ['port', 'listenaddress', 'hostkey', 'syslogfacility', 'logingracetime', 'clientaliveinterval', 'banner', 'pidfile', 'maxstartups', 'permittunnel', 'chrootdirectory', 'versionaddendum', 'ciphers', 'macs', 'kexalgorithms', 'hostkeyalgorithms', 'pubkeyacceptedalgorithms', 'authorizedprincipalsfile', 'authorizedkeyscommanduser', 'permituserenvironment', 'trustedusercakeys', 'hostcertificate', 'xauthlocation', 'requiredrsasize', 'persourcemaxstartups', 'gssapikeyexchange'];
const KNOWN = new Set([...YESNO, ...Object.keys(WORDS), ...NUMBERS, ...LISTS, ...OTHERS]);
const DEFAULTS: Record<string, string> = { port: '22', permitrootlogin: 'without-password', pubkeyauthentication: 'yes', passwordauthentication: 'yes', kbdinteractiveauthentication: 'no', strictmodes: 'yes', maxauthtries: '6', maxsessions: '10', permitemptypasswords: 'no', x11forwarding: 'no', allowtcpforwarding: 'yes', gatewayports: 'no', permittty: 'yes', printmotd: 'yes', printlastlog: 'yes', authorizedkeysfile: '.ssh/authorized_keys .ssh/authorized_keys2', banner: 'none', usepam: 'yes', logingracetime: '120', clientaliveinterval: '0', clientalivecountmax: '3', loglevel: 'INFO', syslogfacility: 'AUTH', maxstartups: '10:30:100' };

const fields = (text: string) => [...text.matchAll(/"([^"]*)"|(\S+)/g)].map(match => match[1] ?? match[2]);
// Reads sshd_config and what it includes. `wrong` holds the lines sshd gives up with.
export function readConfig(m: Machine, path = CONFIG): { entries: Entry[]; wrong: string[] } {
  const entries: Entry[] = [], wrong: string[] = [];
  let bad = 0, match: string | undefined;
  const read = (file: string): boolean => {
    for (const [i, raw] of m.text(file).split('\n').entries()) {
      const line = raw.trim();
      if (!line || line.startsWith('#')) continue;
      const [, word, rest] = /^(\S+?)(?:\s*=\s*|\s+|$)(.*)$/.exec(line)!, key = word.toLowerCase(), values = fields(rest.replace(/\s#.*$/, '')), at = `${file} line ${i + 1}`;
      const stop = (message: string) => { wrong.push(`${at}: ${message}`); return false; };
      if (!KNOWN.has(key)) { wrong.push(`${file}: line ${i + 1}: Bad configuration option: ${word}`); bad++; continue; }
      if (!values.length) { wrong.push(`${at}: no argument after keyword "${word}"`); bad++; continue; }
      if (key === 'include') {
        for (const pattern of values) {
          const full = pattern.startsWith('/') ? pattern : `/etc/ssh/${pattern}`, dir = full.slice(0, full.lastIndexOf('/')), node = m.fs.has(dir), test = wildcard(full.slice(dir.length + 1)), outer = match;
          if (node?.type === 'd') for (const name of m.fs.list(node)) if (test.test(name) && !read(`${dir}/${name}`)) return false;
          match = outer;
        }
        continue;
      }
      if (key === 'match') { match = values.join(' '); if (!/^(all|((user|group|host|address|localaddress|localport)\s+\S+\s*)+)$/i.test(match)) return stop(`Bad Match condition`); continue; }
      if (YESNO.includes(key) && !['yes', 'no', 'true', 'false'].includes(values[0].toLowerCase())) return stop(`unsupported option "${values[0]}".`);
      if (WORDS[key] && !WORDS[key].includes(values[0].toLowerCase())) return stop(key === 'loglevel' ? `unsupported log level '${values[0]}'` : `unsupported option "${values[0]}".`);
      if (key === 'port' && !(/^\d+$/.test(values[0]) && Number(values[0]) > 0 && Number(values[0]) < 65536)) return stop('Badly formatted port number.');
      if (NUMBERS.includes(key) && !/^\d+$/.test(values[0])) return stop(`${word} integer value invalid.`);
      if (values.length > 1 && !LISTS.includes(key)) { wrong.push(`${at}: keyword ${word} extra arguments at end of line`); bad++; continue; }
      entries.push({ key, value: values.join(' '), ...(match !== undefined && { match }) });
    }
    return true;
  };
  if (read(path) && bad) wrong.push(`${path}: terminating, ${bad} bad configuration options`);
  return { entries, wrong };
}
// Every value of a setting for a user: those of the Match blocks that fit come first, and in each the first one counts.
function valuesOf(entries: Entry[], key: string, m?: Machine, user?: string, from?: string): string[] {
  const fits = (match: string) => {
    if (/^all$/i.test(match)) return true;
    const words = match.split(/\s+/), given = user ? m?.user(user) : undefined;
    for (let i = 0; i < words.length; i += 2) {
      const list = words[i + 1].split(','), any = (value: string) => !list.some(p => p.startsWith('!') && wildcard(p.slice(1)).test(value)) && list.some(p => wildcard(p).test(value));
      const kind = words[i].toLowerCase();
      if (kind === 'user' ? !user || !any(user) : kind === 'group' ? !given || !m!.groups().some(group => (group.gid === given.gid || group.members.includes(given.name)) && any(group.name)) : !from || !any(from)) return false;
    }
    return true;
  };
  return [...entries.filter(entry => entry.key === key && entry.match !== undefined && fits(entry.match)), ...entries.filter(entry => entry.key === key && entry.match === undefined)].map(entry => entry.value);
}
const hostKeys = (m: Machine): PublicKey[] => ['rsa', 'ecdsa', 'ed25519'].flatMap(kind => m.fs.has(`/etc/ssh/ssh_host_${kind}_key`) ? readPublic(m.text(`/etc/ssh/ssh_host_${kind}_key.pub`)) ?? [] : []);
// sshd reads its files: at its start and at a reload.
function take(m: Machine, unit?: Unit): string[] | null {
  if (!m.fs.has('/etc/ssh')) install(m);
  const { entries, wrong } = readConfig(m);
  if (wrong.length) return wrong;
  if (m.distro === 'rhel') makeHostKeys(m, m.world.random.bind(m.world));
  const keys = hostKeys(m);
  if (!keys.length) return ['sshd: no hostkeys available -- exiting.'];
  Object.assign(live(m), { entries, keys });
  if (unit) {
    const ports = valuesOf(entries, 'port'), addresses = valuesOf(entries, 'listenaddress');
    unit.ports = (ports.length ? ports : ['22']).flatMap(port => addresses.length
      ? addresses.map(addr => { const own = /^([\d.]+|\[[^\]]+\]):(\d+)$/.exec(addr); return { proto: 'tcp' as const, port: Number(own?.[2] ?? port), ...((own?.[1] ?? addr) !== '0.0.0.0' ? { addr: own?.[1] ?? addr } : { addr: '0.0.0.0' }) }; })
      : [{ proto: 'tcp' as const, port: Number(port) }]);
  }
  return null;
}
const live = (m: Machine): Live => m.part('sshd', () => ({ entries: readConfig(m).entries, keys: hostKeys(m) }));
for (const name of ['ssh.service', 'sshd.service']) UNIT_CHECKS[name] = (m, unit) => take(m, unit);
export const serverKeys = (m: Machine) => live(m).keys;
export const setting = (m: Machine, key: string, user?: string, from?: string): string => valuesOf(live(m).entries, key, m, user, from)[0] ?? DEFAULTS[key] ?? '';
const yes = (m: Machine, key: string, user?: string, from?: string) => /^(yes|true)$/i.test(setting(m, key, user, from));

function makeHostKeys(m: Machine, random: Random): Kind[] {
  const made: Kind[] = [];
  for (const kind of ['rsa', 'ecdsa', 'ed25519'] as const) {
    const path = `/etc/ssh/ssh_host_${kind}_key`;
    if (m.fs.has(path)) continue;
    const key = makeKey(random, kind, kind === 'rsa' ? 3072 : 256, m.distro === 'ubuntu' ? `root@${m.hostname}` : ''), rhel = m.distro === 'rhel';
    m.put(path, writePrivate(random, key, ''), { mode: rhel ? 0o640 : 0o600, gid: rhel ? m.group('ssh_keys')?.gid ?? 0 : 0 });
    m.put(`${path}.pub`, publicLine(key.pub));
    made.push(kind);
  }
  return made;
}
export const newHostKeys = makeHostKeys;

// A connection that has reached sshd, from the first word to the end of the session.
export interface Visit { m: Machine; user: string; from: string; port: number; pid: number; fails: number; typed: number; shell?: number }
export function arrive(m: Machine, user: string, from: string, port: number): Visit {
  return { m, user, from, port, pid: m.nextPid++, fails: 0, typed: 0 };
}
export const note = (visit: Visit, message: string, { priority = 6, ident = 'sshd' } = {}) => log(visit.m, ident, message, { pid: ident === 'sshd' ? visit.pid : findUnit(visit.m, 'systemd-logind')?.pid ?? 700, priority, facility: ident === 'sshd' ? 'authpriv' : 'auth', unit: ident === 'sshd' ? unitName(visit.m) : 'systemd-logind.service' });
const peer = (visit: Visit) => `${visit.from} port ${visit.port}`;
export const methods = (visit: Visit): string[] => [...yes(visit.m, 'pubkeyauthentication', visit.user, visit.from) ? ['publickey'] : [], ...yes(visit.m, 'passwordauthentication', visit.user, visit.from) ? ['password'] : []];
export const tooMany = (visit: Visit) => visit.fails >= Number(setting(visit.m, 'maxauthtries'));

// Why this user may not come in at all, however they prove who they are.
function barred(visit: Visit): string | null {
  const { m, user, from } = visit, given = m.user(user), all = (key: string) => valuesOf(live(m).entries, key, m, user, from).flatMap(value => value.split(/\s+/));
  if (!given) return 'unknown';
  const fits = (pattern: string) => { const [name, host] = pattern.split('@'); return wildcard(name).test(user) && (host === undefined || wildcard(host).test(from)); };
  const groups = m.groups().filter(group => group.gid === given.gid || group.members.includes(user)).map(group => group.name);
  const shell = given.shell || '/bin/sh', node = m.fs.has(shell);
  if (!node) return `User ${user} not allowed because shell ${shell} does not exist`;
  if (!(node.mode & 0o111)) return `User ${user} not allowed because shell ${shell} is not executable`;
  if (all('denyusers').some(fits)) return `User ${user} from ${from} not allowed because listed in DenyUsers`;
  if (all('allowusers').length && !all('allowusers').some(fits)) return `User ${user} from ${from} not allowed because not listed in AllowUsers`;
  if (all('denygroups').some(pattern => groups.some(name => wildcard(pattern).test(name)))) return `User ${user} from ${from} not allowed because a group is listed in DenyGroups`;
  if (all('allowgroups').length && !all('allowgroups').some(pattern => groups.some(name => wildcard(pattern).test(name)))) return `User ${user} from ${from} not allowed because none of user's groups are listed in AllowGroups`;
  return null;
}
export function greet(visit: Visit) {
  const why = barred(visit);
  if (why === 'unknown') note(visit, `Invalid user ${visit.user} from ${peer(visit)}`); else if (why) note(visit, why);
}
const rootRule = (visit: Visit) => visit.m.user(visit.user)?.uid === 0 ? setting(visit.m, 'permitrootlogin', visit.user, visit.from).toLowerCase() : 'yes';

export async function tryPassword(visit: Visit, password: string): Promise<boolean> {
  const { m, user } = visit, { checkPassword } = await import('./users-db.ts'), why = barred(visit);
  const right = checkPassword(m, user, password) && (password !== '' || yes(m, 'permitemptypasswords'));
  if (right && !why && rootRule(visit) === 'yes') { note(visit, `Accepted password for ${user} from ${peer(visit)} ssh2`); return true; }
  visit.fails++;
  if (++visit.typed === 1 || !m.user(user)) note(visit, m.user(user) ? `pam_unix(sshd:auth): authentication failure; logname= uid=0 euid=0 tty=ssh ruser= rhost=${visit.from}  user=${user}` : 'pam_unix(sshd:auth): check pass; user unknown', { priority: 5 });
  note(visit, `Failed password for ${why ? 'invalid user ' : ''}${user} from ${peer(visit)} ssh2`);
  logins(m).push({ kind: 'failed', user, tty: 'ssh:notty', from: visit.from, at: m.now(), end: m.now() });
  return false;
}
// Whether a key stands in the user's authorized_keys, and that file is one only they can change.
export function accepts(visit: Visit, key: { type: string; blob: string }): boolean {
  const { m, user } = visit, given = m.user(user);
  const refuse = (why?: string) => { visit.fails++; if (why) note(visit, why); return false; };
  if (!given || barred(visit) || rootRule(visit) === 'no') return refuse();
  for (const file of setting(m, 'authorizedkeysfile', user, visit.from).split(/\s+/)) {
    const name = file.replace(/%u/g, user).replace(/%h/g, given.home).replace(/%%/g, '%'), path = name.startsWith('/') ? name : `${given.home}/${name}`, node = m.fs.has(path);
    if (node?.type !== 'f') continue;
    if (yes(m, 'strictmodes')) { const why = loose(m, given, path, node); if (why) return refuse(`Authentication refused: ${why}`); }
    if (m.fs.has(path, m.cred(given)) === null || !m.fs.can(node, 4, m.cred(given))) { note(visit, `Could not open user '${user}' authorized keys '${path}': Permission denied`); continue; }
    if (m.fs.text(node).split('\n').some(line => readPublic(line)?.blob === key.blob)) return true;
  }
  return refuse();
}
export const acceptedKey = (visit: Visit, key: PublicKey) => note(visit, `Accepted publickey for ${visit.user} from ${peer(visit)} ssh2: ${kindName(key)} ${fingerprint(key.blob)}`);
// Whether nobody else can write a file. Ubuntu's OpenSSH lets a group write that has only the user in it.
export function onlyOwn(m: Machine, node: Inode, user: User): boolean {
  if ((node.uid !== 0 && node.uid !== user.uid) || (node.mode & 0o002)) return false;
  if (!(node.mode & 0o020)) return true;
  const group = m.group(node.gid);
  return m.distro === 'ubuntu' && node.gid === user.gid && !group?.members.some(name => name !== user.name) && !m.users().some(other => other.gid === node.gid && other.name !== user.name);
}
function loose(m: Machine, user: User, path: string, node: Inode): string | null {
  const wrong = (one: Inode) => !onlyOwn(m, one, user);
  if (wrong(node)) return `bad ownership or modes for file ${path}`;
  for (let dir = path.slice(0, path.lastIndexOf('/')); dir; dir = dir.slice(0, dir.lastIndexOf('/'))) {
    const at = m.fs.has(dir);
    if (at && wrong(at)) return `bad ownership or modes for directory ${dir}`;
    if (dir === user.home) break;
  }
  return null;
}
const known = (visit: Visit) => visit.m.user(visit.user) !== undefined && !barred(visit);
export const leave = (visit: Visit) => note(visit, `Connection closed by ${known(visit) ? 'authenticating' : 'invalid'} user ${visit.user} ${peer(visit)} [preauth]`);

// A session: its processes, its lines in the log, its place in `last`.
export function begin(visit: Visit, tty: string | null) {
  const { m, user } = visit, given = m.user(user)!, sessions = m.part('ssh-sessions', () => ({ next: 5 }));
  const id = sessions.next++;
  note(visit, `pam_unix(sshd:session): session opened for user ${user}(uid=${given.uid}) by ${user}(uid=0)`);
  note(visit, `New session ${id} of user ${user}.`, { ident: 'systemd-logind' });
  const unit = findUnit(m, unitName(m));
  m.spawn({ pid: visit.pid, args: `sshd: ${user} [priv]`, comm: 'sshd', ppid: unit?.pid ?? 1, stat: 'Ss', rss: 10400, vsz: 14700 });
  const child = given.uid === 0 ? visit.pid : m.spawn({ args: `sshd: ${user}@${tty ?? 'notty'}`, comm: 'sshd', ppid: visit.pid, pgid: visit.pid, sid: visit.pid, uid: given.uid, stat: 'S', rss: 7100, vsz: 15000 }).pid;
  if (given.uid === 0) m.procs.get(visit.pid)!.args = `sshd: root@${tty ?? 'notty'}`;
  return { id, child };
}
export function finish(visit: Visit, session: { id: number; child: number }) {
  const { m, user } = visit;
  if (!m.procs.has(visit.pid)) return;
  m.procs.delete(session.child); m.procs.delete(visit.pid);
  const child = { ...visit, pid: session.child };
  note(child, `Received disconnect from ${peer(visit)}:11: disconnected by user`);
  note(child, `Disconnected from user ${user} ${peer(visit)}`);
  note(visit, `pam_unix(sshd:session): session closed for user ${user}`);
  note(visit, `Session ${session.id} logged out. Waiting for processes to exit.`, { ident: 'systemd-logind' });
  note(visit, `Removed session ${session.id}.`, { ident: 'systemd-logind' });
}

const USAGE = 'usage: sshd [-46DdeGiqTtV] [-C connection_spec] [-c host_cert_file]\n            [-E log_file] [-f config_file] [-g login_grace_time]\n            [-h host_key_file] [-o option] [-p port] [-u len]\n';
export const versionOf = (m: Machine) => m.distro === 'ubuntu' ? 'OpenSSH_9.6p1 Ubuntu-3ubuntu13.20, OpenSSL 3.0.13 30 Jan 2024' : 'OpenSSH_8.7p1, OpenSSL 3.2.2 4 Jun 2024';
export const banner = (m: Machine) => versionOf(m).replace(/,.*/, '');
programs({
  sshd(ctx: Ctx, args) {
    const { m, sh } = ctx, { list, error } = getopt(args, '46DdeGiqTtVC:c:E:f:g:h:k:o:p:u:'), has = (key: string) => list.some(([k]) => k === key);
    if (error) { ctx.err(`${error.replace(/^invalid option/, 'unknown option').replace(/'(.)'$/, '$1')}\r\n${versionOf(m)}\n${USAGE}`); return 1; }
    if (has('V')) { ctx.err(`${versionOf(m)}\n`); return 0; }
    const path = m.fs.has(list.findLast(([key]) => key === 'f')?.[1] ?? CONFIG, sh.cred, sh.cwd) ? list.findLast(([key]) => key === 'f')?.[1] ?? CONFIG : null, name = list.findLast(([key]) => key === 'f')?.[1] ?? CONFIG;
    const other = list.find(([key]) => !'tTfqGd'.includes(key));
    if (other) { ctx.err(`sshd: -${other[0]}: このオプションは練習用の環境では使えません\n`); return 2; }
    if (!has('t') && !has('T') && !has('G')) {
      if (!/^\/.*sshd$/.test(sh.running?.args.split(' ')[0] ?? '')) { ctx.err('sshd re-exec requires execution with an absolute path\r\n'); return 255; }
      ctx.err(`sshd: 練習用の環境では sshd を直接は動かせません。systemctl start ${unitName(m).replace('.service', '')} を使ってください\n`);
      return 2;
    }
    if (path === null) { ctx.err(`${name}: No such file or directory\n`); return 1; }
    const node = m.fs.has(name, sh.cred, sh.cwd)!;
    if (!m.fs.can(node, 4, sh.cred)) { ctx.err(`${name}: Permission denied\n`); return 1; }
    const full = sh.path(name), { entries, wrong } = readConfig(m, full);
    if (wrong.length) { for (const line of wrong) ctx.err(`${line.replaceAll(full, name)}\r\n`); return 255; }
    if (sh.cred.uid !== 0 || !hostKeys(m).length) { ctx.err('sshd: no hostkeys available -- exiting.\r\n'); return 1; }
    if (has('T') || has('G')) for (const key of ['port', 'addressfamily', 'listenaddress', 'usepam', 'logingracetime', 'x11displayoffset', 'maxauthtries', 'maxsessions', 'clientaliveinterval', 'clientalivecountmax', 'permitrootlogin', 'pubkeyauthentication', 'passwordauthentication', 'kbdinteractiveauthentication', 'printmotd', 'printlastlog', 'x11forwarding', 'permittty', 'strictmodes', 'permitemptypasswords', 'allowtcpforwarding', 'gatewayports', 'syslogfacility', 'loglevel', 'banner', 'authorizedkeysfile', 'allowusers', 'denyusers', 'allowgroups', 'denygroups', 'subsystem', 'maxstartups']) {
      const found = valuesOf(entries, key), ports = valuesOf(entries, 'port');
      if (key === 'listenaddress') { for (const port of ports.length ? ports : ['22']) for (const addr of found.length ? found : ['[::]', '0.0.0.0']) ctx.out(`listenaddress ${addr}:${port}\n`); continue; }
      const shown = LISTS.includes(key) && key !== 'authorizedkeysfile' && key !== 'subsystem' ? found.flatMap(value => value.split(' ')) : found.length ? key === 'port' ? found : [found[0]] : key === 'addressfamily' ? ['any'] : key === 'x11displayoffset' ? ['10'] : DEFAULTS[key] ? [DEFAULTS[key]] : [];
      for (const value of shown) ctx.out(`${key} ${value.replace(/^prohibit-password$/, 'without-password')}\n`);
    }
    return 0;
  },
});
sbin('sshd');

const SSHD_CONFIG = `
# This is the sshd server system-wide configuration file.  See
# sshd_config(5) for more information.
# （練習用に短くしてあります。# で始まる行は、何も書かないときの値です。
#   書きかえたら sshd -t で確かめ、systemctl restart {unit} で反映します）

{include}

#Port 22
#AddressFamily any
#ListenAddress 0.0.0.0
#ListenAddress ::

#HostKey /etc/ssh/ssh_host_rsa_key
#HostKey /etc/ssh/ssh_host_ecdsa_key
#HostKey /etc/ssh/ssh_host_ed25519_key

# Logging
#SyslogFacility AUTH
#LogLevel INFO

# Authentication:

#LoginGraceTime 2m
#PermitRootLogin prohibit-password
#StrictModes yes
#MaxAuthTries 6
#MaxSessions 10

#PubkeyAuthentication yes

# Expect .ssh/authorized_keys2 to be disregarded by default in future.
{keys}

# To disable tunneled clear text passwords, change to no here!
#PasswordAuthentication yes
#PermitEmptyPasswords no

# Change to yes to enable challenge-response passwords (beware issues with
# some PAM modules and threads)
{kbd}

{more}
#PrintLastLog yes
#TCPKeepAlive yes
#ClientAliveInterval 0
#ClientAliveCountMax 3
#UseDNS no
#MaxStartups 10:30:100

# no default banner path
#Banner none

{tail}

# Example of overriding settings on a per-user basis
#Match User anoncvs
#	X11Forwarding no
#	AllowTcpForwarding no
#	PermitTTY no
#	ForceCommand cvs server
`;
const HEAD = '\n# This is the ssh client system-wide configuration file.  See\n# ssh_config(5) for more information.\n# （練習用に短くしてあります。自分用の設定は ~/.ssh/config に書きます。\n#   コマンドラインの指定、~/.ssh/config、このファイルの順に見て、先に見つかった値が使われます）\n\nInclude /etc/ssh/ssh_config.d/*.conf\n\n';
// Its files. Whoever starts sshd first (./systemd.ts, as the computer comes up) finds them there.
function install(m: Machine) {
  if (m.fs.has(CONFIG)) return;
  const ubuntu = m.distro === 'ubuntu', fill: Record<string, string> = ubuntu ? {
    unit: 'ssh', include: 'Include /etc/ssh/sshd_config.d/*.conf', keys: '#AuthorizedKeysFile\t.ssh/authorized_keys .ssh/authorized_keys2', kbd: 'KbdInteractiveAuthentication no', more: 'UsePAM yes\n\nX11Forwarding yes\nPrintMotd no', tail: '# Allow client to pass locale environment variables\nAcceptEnv LANG LC_*\n\n# override default of no subsystems\nSubsystem\tsftp\t/usr/lib/openssh/sftp-server',
  } : {
    unit: 'sshd', include: '# To modify the system-wide sshd configuration, create a  *.conf  file under\n#  /etc/ssh/sshd_config.d/  which will be automatically included below\nInclude /etc/ssh/sshd_config.d/*.conf', keys: 'AuthorizedKeysFile\t.ssh/authorized_keys', kbd: '#KbdInteractiveAuthentication yes', more: '#UsePAM no\n\n#X11Forwarding no\n#PrintMotd yes', tail: '# override default of no subsystems\nSubsystem\tsftp\t/usr/libexec/openssh/sftp-server',
  };
  m.put(CONFIG, SSHD_CONFIG.replace(/\{(\w+)\}/g, (_, key: string) => fill[key]), { mode: ubuntu ? 0o644 : 0o600 });
  m.fs.mkdirp('/etc/ssh/sshd_config.d'); m.fs.mkdirp('/etc/ssh/ssh_config.d');
  if (!ubuntu) {
    m.fs.has('/etc/ssh/sshd_config.d')!.mode = 0o700;
    m.put('/etc/ssh/sshd_config.d/50-redhat.conf', '# （練習用に短くしてあります）\nSyslogFacility AUTHPRIV\n\nKbdInteractiveAuthentication no\n\nUsePAM yes\n\nX11Forwarding yes\n\n# It is recommended to use pam_motd in /etc/pam.d/sshd instead of PrintMotd,\n# as it is more configurable and versatile than the built-in version.\nPrintMotd no\n', { mode: 0o600 });
    m.put('/etc/ssh/ssh_config.d/50-redhat.conf', '# （練習用に短くしてあります）\nMatch final all\n\tForwardX11Trusted yes\n');
  }
  m.put('/etc/ssh/ssh_config', `${HEAD}${ubuntu ? 'Host *\n#   PasswordAuthentication yes\n#   BatchMode no\n#   ConnectTimeout 0\n#   StrictHostKeyChecking ask\n#   IdentityFile ~/.ssh/id_rsa\n#   IdentityFile ~/.ssh/id_ecdsa\n#   IdentityFile ~/.ssh/id_ed25519\n#   Port 22\n    SendEnv LANG LC_*\n    HashKnownHosts yes\n    GSSAPIAuthentication yes\n' : '# Host *\n#   PasswordAuthentication yes\n#   BatchMode no\n#   ConnectTimeout 0\n#   StrictHostKeyChecking ask\n#   IdentityFile ~/.ssh/id_rsa\n#   IdentityFile ~/.ssh/id_ecdsa\n#   IdentityFile ~/.ssh/id_ed25519\n#   Port 22\n'}`);
  makeHostKeys(m, seeded(`host keys of ${m.hostname}`));
}
prepare(m => {
  install(m);
  // Each computer knows the other by name.
  for (const [ip, name] of [['192.168.1.10', 'pc01'], ['192.168.1.20', 'server01']]) if (name !== m.hostname && !new RegExp(`^[^#\\n]*\\s${name}(\\s|$)`, 'm').test(m.text('/etc/hosts'))) m.append('/etc/hosts', `${ip}\t${name}\n`);
  live(m);
});
