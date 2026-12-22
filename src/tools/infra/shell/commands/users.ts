// Commands that make, change and remove users and groups: useradd, usermod, userdel, group*, gpasswd, passwd, chage, chsh, chfn,
// chpasswd, Ubuntu's adduser and deluser. Becoming someone else is in ./users-switch.ts, asking who is who in ./users-who.ts.
import { ROOT, type Inode } from '../vfs.ts';
import { programs, type Ctx } from '../shell.ts';
import type { Machine } from '../machine.ts';
import { only, prepare, sbin } from '../world.ts';
import { absent, getopt } from './getopt.ts';
import { HELP } from './users-help.ts';
import {
  add, addDefault, auth, busyWith, caller, callerId, checkPassword, DAY, edit, GROUP, GSHADOW, hashPassword, isoDay, loginDef, members, nextId, parseDay, PASSWD,
  question, rename, row, rows, save, secret, setPassword, SHADOW, today, validName,
} from './users-db.ts';
import './users-check.ts';
import './users-files.ts';
import './users-switch.ts';
import './users-who.ts';
export { checkPassword, loginRefused, standing } from './users-db.ts';

// Reads a command's options. A number back means it is over: a wrong option (its message, as often as the real one prints it, and
// the usage), --help, or one that only the real command has.
interface Spec { spec: string; long?: Record<string, string>; no?: string; times?: number; status?: number }
interface Got { has(key: string): boolean; get(key: string): string | undefined; list: [string, string][]; rest: string[] }
function read(ctx: Ctx, args: string[], { spec, long = {}, no = '', times = 1, status = 2 }: Spec): Got | number {
  const { list, rest, error } = getopt(args, spec, long);
  if (error) { ctx.err(`${ctx.name}: ${error}\n`.repeat(times) + HELP[ctx.name]); return status; }
  for (const [key] of list) if (no.includes(key)) return absent(ctx, key);
  if (list.some(([key]) => key === 'h')) { ctx.out(HELP[ctx.name]); return 0; }
  return { list, rest, has: key => list.some(([k]) => k === key), get: key => list.findLast(([k]) => k === key)?.[1] };
}
const usage = (ctx: Ctx, message = '', status = 2) => { ctx.err((message ? `${ctx.name}: ${message}\n` : '') + HELP[ctx.name]); return status; };
const isRoot = (ctx: Ctx) => callerId(ctx) === 0;
const locked = (ctx: Ctx, file: string, status: number) => { ctx.err(`${ctx.name}: Permission denied.\n${ctx.name}: cannot lock ${file}; try again later.\n`); return status; };
const HELPED = { help: 'h' };

function groupId(m: Machine, text: string): number | undefined { return m.group(text)?.gid ?? (/^\d+$/.test(text) ? m.group(Number(text))?.gid : undefined); }
const freeHome = (m: Machine, path: string) => m.fs.has(path) === null;
// The files a new home starts with, given to its owner.
function fillHome(m: Machine, home: string, skel: string, uid: number, gid: number, mode: number) {
  m.fs.mkdirp(home);
  const node = m.fs.has(home)!;
  node.mode = mode; node.uid = uid; node.gid = gid;
  const copy = (from: Inode, to: string) => {
    for (const name of m.fs.list(from)) {
      const item = m.fs.nodes.get(from.entries!.get(name)!)!, path = `${to}/${name}`;
      if (item.type === 'd') { const dir = m.fs.mkdir(path, item.mode, ROOT); dir.uid = uid; dir.gid = gid; copy(item, path); }
      else if (item.type === 'l') { const link = m.fs.symlink(item.target ?? '', path, ROOT); link.uid = uid; link.gid = gid; }
      else if (item.type === 'f') { const file = m.put(path, item.data, { mode: item.mode, uid, gid }); file.mtime = item.mtime; }
    }
  };
  const from = m.fs.has(skel);
  if (from?.type === 'd') copy(from, home);
}
function everyNode(m: Machine, node: Inode, visit: (node: Inode) => void) { visit(node); if (node.entries) for (const ino of node.entries.values()) everyNode(m, m.fs.nodes.get(ino)!, visit); }
export function removeTree(m: Machine, path: string) {
  const node = m.fs.has(path, ROOT, '/', false);
  if (!node) return;
  if (node.type !== 'd') { m.fs.unlink(path, ROOT); return; }
  for (const name of m.fs.list(node)) removeTree(m, `${path}/${name}`);
  m.fs.rmdir(path, ROOT);
}
function makeGroup(ctx: Ctx, name: string, gid: number) {
  add(ctx.m, GROUP, [name, 'x', String(gid), '']);
  add(ctx.m, GSHADOW, [name, '!', '', '']);
}
const joinGroup = (m: Machine, group: string, user: string) => {
  edit(m, GROUP, group, f => { if (!members(f[3]).includes(user)) f[3] = [...members(f[3]), user].join(','); return f; });
  edit(m, GSHADOW, group, f => { if (!members(f[3]).includes(user)) f[3] = [...members(f[3]), user].join(','); return f; });
};
const leaveGroup = (m: Machine, group: string, user: string) => {
  for (const file of [GROUP, GSHADOW]) edit(m, file, group, f => { f[3] = members(f[3]).filter(name => name !== user).join(','); return f; });
};
// The shell is taken as given, with a warning when it cannot be run.
function shellFault(ctx: Ctx, shell: string): number | null {
  if (shell !== '' && (!shell.startsWith('/') || shell.includes(':'))) { ctx.err(`${ctx.name}: invalid shell '${shell}'\n`); return 3; }
  const node = shell === '' ? null : ctx.m.fs.has(shell);
  if (shell !== '' && (!node || node.type !== 'f' || !(node.mode & 0o111))) ctx.err(`${ctx.name}: Warning: missing or non-executable shell '${shell}'\n`);
  return null;
}
const pts = (ctx: Ctx) => ctx.sh.tty ? `/dev/${ctx.sh.tty}` : 'none';

const USERADD: Spec = {
  spec: 'b:c:d:De:f:Fg:G:hk:K:lmMNop:P:rR:s:u:UZ:', no: 'RPZEF', times: 3,
  long: { ...HELPED, 'base-dir': 'b', comment: 'c', 'home-dir': 'd', defaults: 'D', expiredate: 'e', inactive: 'f', gid: 'g', groups: 'G', skel: 'k', key: 'K', 'no-log-init': 'l', 'create-home': 'm', 'no-create-home': 'M', 'no-user-group': 'N', 'non-unique': 'o', password: 'p', system: 'r', root: 'R', prefix: 'P', shell: 's', uid: 'u', 'user-group': 'U', badname: 'B', 'selinux-user': 'Z', extrausers: 'E' },
};
const DEFAULTS: [string, string, string][] = [['GROUP', '100', 'g'], ['HOME', '/home', 'b'], ['INACTIVE', '-1', 'f'], ['EXPIRE', '', 'e'], ['SHELL', '/bin/sh', 's'], ['SKEL', '/etc/skel', ''], ['CREATE_MAIL_SPOOL', 'no', '']];
function useradd(ctx: Ctx, args: string[]): number {
  const { m } = ctx;
  const got = read(ctx, args, USERADD);
  if (typeof got === 'number') return got;
  const { has, get, rest } = got, fail = (message: string, status: number) => ctx.fail(message, status);
  let expire = parseDay(addDefault(m, 'EXPIRE', '')) ?? null, inactive = Number(addDefault(m, 'INACTIVE', '-1')), gid: number | undefined;
  const extra: string[] = [], defs: Record<string, string> = {};
  for (const [key, value] of got.list) {
    if (key === 'u' && !/^\d+$/.test(value)) return fail(`invalid user ID '${value}'`, 3);
    if (key === 'c' && /[:\n]/.test(value)) return fail(`invalid comment '${value}'`, 3);
    if ((key === 'd' || key === 'b') && (!value.startsWith('/') || value.includes(':'))) return fail(`invalid ${key === 'd' ? 'home' : 'base'} directory '${value}'`, 3);
    if (key === 'e') { const day = parseDay(value); if (day === undefined) return fail(`invalid date '${value}'`, 3); expire = day; }
    if (key === 'f') { if (!/^-?\d+$/.test(value)) return fail(`invalid numeric argument '${value}'`, 3); inactive = Number(value); }
    if (key === 'g') { gid = groupId(m, value); if (gid === undefined) return fail(`group '${value}' does not exist`, 6); }
    if (key === 'G') for (const name of members(value)) { const group = groupId(m, name); if (group === undefined) return fail(`group '${name}' does not exist`, 6); extra.push(m.groupName(group)); }
    if (key === 'K') { const at = value.indexOf('='); if (at < 0) return fail('-K requires KEY=VALUE', 3); defs[value.slice(0, at)] = value.slice(at + 1); }
    if (key === 's') { const fault = shellFault(ctx, value); if (fault !== null) return fault; }
  }
  if (has('D')) {
    if (rest.length) return usage(ctx);
    const given = DEFAULTS.filter(([, , key]) => key && has(key));
    if (!given.length) { for (const [name, fallback] of DEFAULTS) ctx.out(`${name}=${addDefault(m, name, fallback)}\n`); if (m.distro === 'ubuntu') ctx.out('LOG_INIT=yes\n'); return 0; }
    if (!isRoot(ctx)) return fail('cannot create new defaults file', 1);
    let text = m.text('/etc/default/useradd');
    for (const [name, , key] of given) { const line = `${name}=${get(key)}`, re = new RegExp(`^${name}=.*$`, 'm'); text = re.test(text) ? text.replace(re, () => line) : `${text}${line}\n`; }
    m.put('/etc/default/useradd', text);
    return 0;
  }
  if (has('o') && !has('u')) return usage(ctx, '-o flag is only allowed with the -u flag');
  if (has('m') && has('M')) return usage(ctx, 'options -m and -M conflict');
  if (rest.length !== 1) return usage(ctx);
  const [name] = rest;
  if (!has('B') && !validName(m, name)) return fail(`invalid user name '${name}': use --badname to ignore`, 3);
  if (m.user(name)) return fail(`user '${name}' already exists`, 9);
  const system = has('r'), own = !has('g') && !has('N') && (has('U') || (loginDef(m, 'USERGROUPS_ENAB') ?? 'yes') === 'yes');
  if (own && m.group(name)) return fail(`group ${name} exists - if you want to add this user to that group, use -g.`, 9);
  if (!isRoot(ctx)) return locked(ctx, extra.length ? GROUP : PASSWD, extra.length ? 10 : 1);
  const uid = has('u') ? Number(get('u')) : nextId(m, 'UID', system, defs);
  if (has('u') && !has('o') && m.user(uid)) return fail(`UID ${uid} is not unique`, 4);
  if (own) { gid = m.group(uid) ? nextId(m, 'GID', system, defs) : uid; makeGroup(ctx, name, gid); auth(ctx, `new group: name=${name}, GID=${gid}`); }
  gid ??= Number(addDefault(m, 'GROUP', '100'));
  const home = get('d') ?? `${(get('b') ?? addDefault(m, 'HOME', '/home')).replace(/\/$/, '')}/${name}`, shell = get('s') ?? addDefault(m, 'SHELL', '/bin/sh');
  add(m, PASSWD, [name, 'x', String(uid), String(gid), get('c') ?? '', home, shell]);
  const age = (key: string, fallback: string) => defs[key] ?? loginDef(m, key) ?? fallback;
  add(m, SHADOW, [name, get('p') ?? '!', String(today(m)), ...system ? ['', '', ''] : [age('PASS_MIN_DAYS', '0'), age('PASS_MAX_DAYS', '99999'), age('PASS_WARN_AGE', '7')], inactive >= 0 ? String(inactive) : '', expire === null ? '' : String(expire), '']);
  auth(ctx, `new user: name=${name}, UID=${uid}, GID=${gid}, home=${home}, shell=${shell}, from=${pts(ctx)}`);
  for (const group of new Set(extra)) { joinGroup(m, group, name); auth(ctx, `add '${name}' to group '${group}'`); auth(ctx, `add '${name}' to shadow group '${group}'`); }
  if (!system) for (const file of ['/etc/subuid', '/etc/subgid']) { const next = Math.max(100000, ...rows(m, file).map(f => Number(f[1]) + Number(f[2]))); add(m, file, [name, String(next), '65536']); }
  if (has('m') || (!has('M') && !system && (loginDef(m, 'CREATE_HOME') ?? 'no') === 'yes')) {
    if (!freeHome(m, home)) ctx.err(`useradd: warning: the home directory ${home} already exists.\nuseradd: Not copying any file from skel directory into it.\n`);
    else fillHome(m, home, get('k') ?? addDefault(m, 'SKEL', '/etc/skel'), uid, gid, parseInt(defs.HOME_MODE ?? loginDef(m, 'HOME_MODE') ?? '', 8) || 0o777 & ~parseInt(loginDef(m, 'UMASK') ?? '022', 8));
    if (addDefault(m, 'CREATE_MAIL_SPOOL', 'no') === 'yes' && !system) m.put(`/var/spool/mail/${name}`, '', { mode: 0o660, uid, gid: m.group('mail')?.gid ?? 12 });
  }
  return 0;
}

function userdel(ctx: Ctx, args: string[]): number {
  const { m } = ctx;
  const got = read(ctx, args, { spec: 'fhrR:P:Z', no: 'RPZE', times: 3, long: { ...HELPED, force: 'f', remove: 'r', root: 'R', prefix: 'P', 'selinux-user': 'Z', extrausers: 'E' } });
  if (typeof got === 'number') return got;
  if (got.rest.length !== 1) return usage(ctx);
  const [name] = got.rest, user = m.user(name), force = got.has('f');
  if (!user) return ctx.fail(`user '${name}' does not exist`, 6);
  if (!isRoot(ctx)) return locked(ctx, PASSWD, 1);
  const pid = busyWith(m, user.uid);
  if (pid !== undefined) { ctx.err(`userdel: user ${name} is currently used by process ${pid}\n`); if (!force) return 8; }
  let status = 0;
  auth(ctx, `delete user '${name}'`);
  for (const file of [PASSWD, SHADOW, '/etc/subuid', '/etc/subgid']) edit(m, file, name, () => null);
  for (const group of m.groups()) if (group.members.includes(name)) { leaveGroup(m, group.name, name); auth(ctx, `delete '${name}' from group '${group.name}'`); auth(ctx, `delete '${name}' from shadow group '${group.name}'`); }
  const own = m.group(name);
  if (own && (loginDef(m, 'USERGROUPS_ENAB') ?? 'yes') === 'yes') {
    if (own.gid !== user.gid) ctx.err(`userdel: group ${name} not removed because it is not the primary group of user ${name}.\n`);
    else if (own.members.length) ctx.err(`userdel: group ${name} not removed because it has other members.\n`);
    else if (m.users().some(other => other.gid === own.gid)) ctx.err(`userdel: group ${name} is the primary group of another user and is not removed.\n`);
    else { edit(m, GROUP, name, () => null); edit(m, GSHADOW, name, () => null); auth(ctx, `removed group '${name}' owned by '${name}'`); auth(ctx, `removed shadow group '${name}' owned by '${name}'`); }
  }
  if (got.has('r')) {
    const spool = `${loginDef(m, 'MAIL_DIR') ?? '/var/mail'}/${name}`;
    if (m.fs.has(spool)) removeTree(m, spool); else ctx.err(`userdel: ${name} mail spool (${spool}) not found\n`);
    const home = m.fs.has(user.home);
    if (!home) ctx.err(`userdel: ${name} home directory (${user.home}) not found\n`);
    else if (home.uid !== user.uid && !force) { ctx.err(`userdel: ${user.home} not owned by ${name}, not removing\n`); status = 12; }
    else removeTree(m, user.home);
  }
  return status;
}

const USERMOD: Spec = {
  spec: 'abc:d:e:f:g:G:hl:Lmop:P:rR:s:u:Uv:V:w:W:Z:', no: 'RPZvVwW', times: 3,
  long: { ...HELPED, append: 'a', badname: 'b', comment: 'c', home: 'd', expiredate: 'e', inactive: 'f', gid: 'g', groups: 'G', login: 'l', lock: 'L', 'move-home': 'm', 'non-unique': 'o', password: 'p', prefix: 'P', remove: 'r', root: 'R', shell: 's', uid: 'u', unlock: 'U', 'add-subuids': 'v', 'del-subuids': 'V', 'add-subgids': 'w', 'del-subgids': 'W', 'selinux-user': 'Z' },
};
function usermod(ctx: Ctx, args: string[]): number {
  const { m } = ctx;
  if (!args.length) return usage(ctx);
  const got = read(ctx, args, USERMOD);
  if (typeof got === 'number') return got;
  const { has, get, rest } = got;
  let gid: number | undefined, expire: number | null | undefined;
  const wanted: string[] = [];
  for (const [key, value] of got.list) {
    if (key === 'c' && /[:\n]/.test(value)) return ctx.fail(`invalid field '${value}'`, 3);
    if (key === 'd' && !value.startsWith('/')) return ctx.fail('homedir must be an absolute path', 3);
    if (key === 'e') { expire = parseDay(value); if (expire === undefined) return ctx.fail(`invalid date '${value}'`, 3); }
    if (key === 'f' && !/^-?\d+$/.test(value)) return ctx.fail(`invalid numeric argument '${value}'`, 3);
    if (key === 'g') { gid = groupId(m, value); if (gid === undefined) return ctx.fail(`group '${value}' does not exist`, 6); }
    if (key === 'G') for (const name of members(value)) { const group = groupId(m, name); if (group === undefined) return ctx.fail(`group '${name}' does not exist`, 6); wanted.push(m.groupName(group)); }
    if (key === 'l' && !validName(m, value) && !has('b')) return ctx.fail(`invalid user name '${value}': use --badname to ignore`, 3);
    if (key === 's') { const fault = shellFault(ctx, value); if (fault !== null) return fault; }
    if (key === 'u' && !/^\d+$/.test(value)) return ctx.fail(`invalid user ID '${value}'`, 3);
  }
  if (rest.length !== 1) return usage(ctx);
  let [name] = rest;
  const user = m.user(name);
  if (!user) return ctx.fail(`user '${name}' does not exist`, 6);
  if (!got.list.length) return usage(ctx, 'no options');
  if (has('a') && !has('G')) return usage(ctx, '-a flag is only allowed with the -G flag');
  if (has('r') && !has('G')) return usage(ctx, '-r flag is only allowed with the -G flag');
  if ([has('L'), has('U'), has('p')].filter(Boolean).length > 1) return usage(ctx, 'the -L, -p, and -U flags are exclusive');
  if (has('o') && !has('u')) return usage(ctx, '-o flag is only allowed with the -u flag');
  if (has('m') && !has('d')) return usage(ctx, '-m flag is only allowed with the -d flag');
  const login = get('l') !== name ? get('l') : undefined, uid = has('u') && Number(get('u')) !== user.uid ? Number(get('u')) : undefined, home = get('d') !== user.home ? get('d') : undefined;
  const shell = get('s') !== user.shell ? get('s') : undefined, comment = get('c') !== user.gecos ? get('c') : undefined;
  if (gid === user.gid) gid = undefined;
  if (login === undefined && uid === undefined && home === undefined && shell === undefined && comment === undefined && gid === undefined && !['e', 'f', 'G', 'L', 'U', 'p'].some(has)) { ctx.err('usermod: no changes\n'); return 0; }
  if (login !== undefined && m.user(login)) return ctx.fail(`user '${login}' already exists`, 9);
  if (uid !== undefined && !has('o') && m.user(uid)) return ctx.fail(`UID '${uid}' already exists`, 4);
  if (login !== undefined || uid !== undefined || (home !== undefined && has('m'))) { const pid = busyWith(m, user.uid); if (pid !== undefined) return ctx.fail(`user ${name} is currently used by process ${pid}`, 8); }
  if (!isRoot(ctx)) return locked(ctx, PASSWD, 1);
  if (home !== undefined && has('m') && m.fs.has(home)) return ctx.fail(`directory ${home} exists`, 12);

  if (has('G')) for (const group of m.groups()) {
    const now = group.members.includes(name), then = has('r') ? now && !wanted.includes(group.name) : wanted.includes(group.name) || (has('a') && now);
    if (now === then) continue;
    if (then) joinGroup(m, group.name, name); else leaveGroup(m, group.name, name);
    for (const kind of ['', 'shadow ']) auth(ctx, `${then ? 'add' : 'delete'} '${name}' ${then ? 'to' : 'from'} ${kind}group '${group.name}'`);
  }
  if (has('L')) { edit(m, SHADOW, name, f => { if (!f[1].startsWith('!')) f[1] = `!${f[1]}`; return f; }); auth(ctx, `lock user '${name}' password`); }
  if (has('U')) {
    const hash = row(m, SHADOW, name)?.[1] ?? '';
    if (hash === '!' || hash === '!!') ctx.err("usermod: unlocking the user's password would result in a passwordless account.\nYou should set a password with usermod -p to unlock this user's password.\n");
    else { edit(m, SHADOW, name, f => { f[1] = f[1].replace(/^!/, ''); return f; }); auth(ctx, `unlock user '${name}' password`); }
  }
  if (has('p')) setPassword(m, name, get('p')!);
  if (has('e')) edit(m, SHADOW, name, f => { f[7] = expire === null || expire === undefined ? '' : String(expire); return f; });
  if (has('f')) edit(m, SHADOW, name, f => { f[6] = Number(get('f')) < 0 ? '' : get('f')!; return f; });
  if (shell !== undefined) auth(ctx, `change user '${name}' shell from '${user.shell}' to '${shell}'`);
  if (home !== undefined) auth(ctx, `change user '${name}' home from '${user.home}' to '${home}'`);
  if (gid !== undefined) auth(ctx, `change user '${name}' GID from '${user.gid}' to '${gid}'`);
  if (uid !== undefined) auth(ctx, `change user '${name}' UID from '${user.uid}' to '${uid}'`);
  edit(m, PASSWD, name, f => { if (uid !== undefined) f[2] = String(uid); if (gid !== undefined) f[3] = String(gid); if (comment !== undefined) f[4] = comment; if (home !== undefined) f[5] = home; if (shell !== undefined) f[6] = shell; return f; });
  if (home !== undefined && has('m') && m.fs.has(user.home)) { m.fs.mkdirp(home.slice(0, home.lastIndexOf('/')) || '/'); m.fs.rename(user.home, home, ROOT); }
  const dir = m.fs.has(home !== undefined && has('m') ? home : user.home);
  // The files at home follow a new number; those elsewhere keep the old one.
  if (dir?.uid === user.uid && (uid !== undefined || gid !== undefined)) everyNode(m, dir, node => { if (uid !== undefined && node.uid === user.uid) node.uid = uid; if (gid !== undefined && node.gid === user.gid) node.gid = gid; });
  if (login !== undefined) {
    auth(ctx, `change user name '${name}' to '${login}'`);
    for (const group of m.groups()) if (group.members.includes(name)) auth(ctx, `change '${name}' to '${login}' in group '${group.name}'`);
    for (const file of [GROUP, GSHADOW]) save(m, file, rows(m, file).map(f => { f[3] = members(f[3]).map(member => member === name ? login : member).join(','); return f; }));
    for (const file of [PASSWD, SHADOW, '/etc/subuid', '/etc/subgid']) rename(m, file, name, login);
    const spool = `${loginDef(m, 'MAIL_DIR') ?? '/var/mail'}/`;
    if (m.fs.has(spool + name)) m.fs.rename(spool + name, spool + login, ROOT);
    name = login;
  }
  return 0;
}

const GROUPS = { ...HELPED, gid: 'g', 'non-unique': 'o', password: 'p', root: 'R', prefix: 'P', users: 'U' };
function groupadd(ctx: Ctx, args: string[]): number {
  const { m } = ctx;
  const got = read(ctx, args, { spec: 'fg:hK:op:rR:P:U:', no: 'RPKE', times: 3, long: { ...GROUPS, force: 'f', key: 'K', system: 'r', extrausers: 'E' } });
  if (typeof got === 'number') return got;
  const { has, get, rest } = got, given = get('g');
  if (given !== undefined && !/^\d+$/.test(given)) return ctx.fail(`invalid group ID '${given}'`, 3);
  if (has('o') && !has('g')) return usage(ctx);
  if (rest.length !== 1) return usage(ctx);
  const [name] = rest;
  if (!validName(m, name)) return ctx.fail(`'${name}' is not a valid group name`, 3);
  if (m.group(name)) return has('f') ? 0 : ctx.fail(`group '${name}' already exists`, 9);
  let gid = given === undefined ? undefined : Number(given);
  if (gid !== undefined && !has('o') && m.group(gid)) { if (!has('f')) return ctx.fail(`GID '${gid}' already exists`, 4); gid = undefined; }
  for (const user of members(get('U'))) if (!m.user(user)) return ctx.fail(`Invalid member username ${user}`, 6);
  if (!isRoot(ctx)) return locked(ctx, GROUP, 10);
  gid ??= nextId(m, 'GID', has('r'));
  makeGroup(ctx, name, gid);
  for (const user of members(get('U'))) joinGroup(m, name, user);
  auth(ctx, `group added to /etc/group: name=${name}, GID=${gid}`); auth(ctx, `group added to /etc/gshadow: name=${name}`); auth(ctx, `new group: name=${name}, GID=${gid}`);
  return 0;
}
function groupdel(ctx: Ctx, args: string[]): number {
  const { m } = ctx;
  const got = read(ctx, args, { spec: 'fhR:P:', no: 'RPE', times: 3, long: { ...HELPED, force: 'f', root: 'R', prefix: 'P', extrausers: 'E' } });
  if (typeof got === 'number') return got;
  if (got.rest.length !== 1) return usage(ctx);
  const [name] = got.rest, group = m.group(name);
  if (!group) return ctx.fail(`group '${name}' does not exist`, 6);
  const user = m.users().find(entry => entry.gid === group.gid);
  if (user && !got.has('f')) return ctx.fail(`cannot remove the primary group of user '${user.name}'`, 8);
  if (!isRoot(ctx)) return locked(ctx, GROUP, 10);
  edit(m, GROUP, name, () => null); edit(m, GSHADOW, name, () => null);
  auth(ctx, `group '${name}' removed from /etc/group`); auth(ctx, `group '${name}' removed from /etc/gshadow`); auth(ctx, `group '${name}' removed`);
  return 0;
}
function groupmod(ctx: Ctx, args: string[]): number {
  const { m } = ctx;
  const got = read(ctx, args, { spec: 'ag:hn:op:R:P:U:', no: 'RPp', times: 3, long: { ...GROUPS, append: 'a', 'new-name': 'n' } });
  if (typeof got === 'number') return got;
  const { has, get, rest } = got, given = get('g'), renamed = get('n');
  if (given !== undefined && !/^\d+$/.test(given)) return ctx.fail(`invalid group ID '${given}'`, 3);
  if (rest.length !== 1 || (has('o') && !has('g'))) return usage(ctx);
  const [name] = rest, group = m.group(name);
  if (!group) return ctx.fail(`group '${name}' does not exist`, 6);
  if (given !== undefined && Number(given) !== group.gid && !has('o') && m.group(Number(given))) return ctx.fail(`GID '${given}' already exists`, 4);
  if (renamed !== undefined && renamed !== name) {
    if (!validName(m, renamed)) return ctx.fail(`invalid group name '${renamed}'`, 3);
    if (m.group(renamed)) return ctx.fail(`group '${renamed}' already exists`, 9);
  }
  if (!isRoot(ctx)) return locked(ctx, GROUP, 10);
  if (has('U')) { const list = has('a') ? [...new Set([...group.members, ...members(get('U'))])] : members(get('U')); for (const file of [GROUP, GSHADOW]) edit(m, file, name, f => { f[3] = list.join(','); return f; }); }
  if (given !== undefined) { edit(m, GROUP, name, f => { f[2] = given; return f; }); save(m, PASSWD, rows(m, PASSWD).map(f => { if (Number(f[3]) === group.gid) f[3] = given; return f; })); }
  if (renamed !== undefined) for (const file of [GROUP, GSHADOW]) rename(m, file, name, renamed);
  auth(ctx, `group changed in /etc/group (group ${name}/${group.gid}${renamed ? `, new name: ${renamed}` : ''}${given ? `, new gid: ${given}` : ''})`);
  return 0;
}
async function gpasswd(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx;
  const got = read(ctx, args, { spec: 'a:A:d:hM:Q:rR', no: 'QRE', times: 2, long: { ...HELPED, add: 'a', administrators: 'A', delete: 'd', members: 'M', root: 'Q', 'remove-password': 'r', restrict: 'R', extrausers: 'E' } });
  if (typeof got === 'number') return got;
  const { has, get, rest } = got;
  for (const key of ['a', 'd', 'A', 'M']) {
    const names = key === 'a' || key === 'd' ? [get(key)] : members(get(key));
    if (has(key)) for (const name of names) if (name !== undefined && !m.user(name) && !(key === 'd' && m.groups().some(group => group.members.includes(name)))) return ctx.fail(`user '${name}' does not exist`, 3);
  }
  if (rest.length !== 1 || ['a', 'd', 'r'].filter(has).length > 1) return usage(ctx);
  const [name] = rest, group = m.group(name), by = caller(ctx).name;
  if (!group) return ctx.fail(`group '${name}' does not exist in /etc/group`, 3);
  const admins = members(row(m, GSHADOW, name)?.[2]);
  if (!isRoot(ctx) && ((has('A') || has('M')) || !admins.includes(by))) { ctx.err('gpasswd: Permission denied.\n'); return 1; }
  if (!row(m, GSHADOW, name)) add(m, GSHADOW, [name, '!', '', group.members.join(',')]);
  const user = get('a') ?? get('d');
  if (user !== undefined) {
    ctx.out(`${has('a') ? 'Adding' : 'Removing'} user ${user} ${has('a') ? 'to' : 'from'} group ${name}\n`);
    if (has('d') && !group.members.includes(user)) return ctx.fail(`user '${user}' is not a member of '${name}'`, 3);
    if (has('a')) joinGroup(m, name, user); else leaveGroup(m, name, user);
    auth(ctx, `user ${user} ${has('a') ? 'added' : 'removed'} by ${by} ${has('a') ? 'to' : 'from'} group ${name}`);
    return 0;
  }
  if (has('A')) edit(m, GSHADOW, name, f => { f[2] = get('A')!; return f; });
  if (has('M')) for (const file of [GROUP, GSHADOW]) edit(m, file, name, f => { f[3] = get('M')!; return f; });
  if (has('r')) edit(m, GSHADOW, name, f => { f[1] = ''; return f; });
  if (got.list.length) return 0;
  ctx.out(`Changing the password for group ${name}\n`);
  for (let k = 0; k < 3; k++) {
    const first = await secret(ctx, 'New Password: ');
    if (first === null) return 1;
    if (first === await secret(ctx, 'Re-enter new password: ')) { edit(m, GSHADOW, name, f => { f[1] = hashPassword(m, first, 'sha512'); return f; }); return 0; }
    ctx.err("They don't match; try again\n");
  }
  return ctx.fail('Try again later', 1);
}

// Passwords. What is wrong with a new one, for someone changing their own: Ubuntu's two plain checks, AlmaLinux's pwquality.
function weakness(m: Machine, user: string, old: string, next: string): string | null {
  if (m.distro === 'rhel') {
    if (next === old) return 'The password is the same as the old one';
    if (next.length < 8) return 'The password is shorter than 8 characters';
    if (next.toLowerCase().includes(user.toLowerCase())) return 'The password contains the user name in some form';
    if (/^(password|qwerty|letmein|welcome|iloveyou|sunshine|dragon|monkey|abc123)\d*$/i.test(next)) return 'The password fails the dictionary check - it is based on a dictionary word';
    if (/^(.)\1*$|^(0?123456789?0?|abcdefgh.*)$/.test(next)) return 'The password fails the dictionary check - it is too simplistic/systematic';
    return null;
  }
  if (next === old) return 'The password has not been changed.';
  if (next.length < 6) return 'You must choose a longer password.';
  return null;
}
// Asks for a new password twice and sets it. `old`: the one just given, when the rules for one's own password hold.
export async function newPassword(ctx: Ctx, name: string, old: string | null): Promise<'set' | 'failed' | 'tries'> {
  const { m } = ctx, rhel = m.distro === 'rhel';
  for (let tries = 0; tries < 3; tries++) {
    const first = await secret(ctx, 'New password: ');
    if (first === null) return 'failed';
    const weak = rhel && first !== '' ? weakness(m, name, old ?? '', first) : null;
    if (rhel && first === '') { ctx.err('BAD PASSWORD: No password supplied\n'); continue; }
    if (weak) { ctx.err(`BAD PASSWORD: ${weak}\n`); if (old !== null) continue; }
    const again = await secret(ctx, 'Retype new password: ');
    if (again === null) return 'failed';
    if (first !== again) { ctx.err('Sorry, passwords do not match.\n'); if (rhel) continue; return 'failed'; }
    if (first === '') { ctx.err('No password has been supplied.\n'); continue; }
    const wrong = !rhel && old !== null ? weakness(m, name, old, first) : null;
    if (wrong) { ctx.err(`${wrong}\n`); continue; }
    setPassword(m, name, hashPassword(m, first));
    auth(ctx, `pam_unix(${ctx.name}:chauthtok): password changed for ${name}`, { priority: 5 });
    return 'set';
  }
  return 'tries';
}
const status = (m: Machine, name: string) => {
  const f = row(m, SHADOW, name) ?? [name, '*', '', '', '', '', '', '', ''], n = (text: string) => text === '' ? '-1' : text;
  const kind = f[1] === '' ? 'NP' : /^[!*]/.test(f[1]) ? 'L' : 'P';
  const rest = `${isoDay(Number(f[2]))} ${n(f[3])} ${n(f[4])} ${n(f[5])} ${n(f[6])}`;
  if (m.distro === 'ubuntu') return `${name} ${kind} ${rest}\n`;
  return `${name} ${{ NP: 'NP', L: 'LK', P: 'PS' }[kind]} ${rest} (${{ NP: 'Empty password.', L: f[1].length > 2 || f[1] === '!!' || f[1] === '*' ? 'Password locked.' : 'Alternate authentication scheme in use.', P: 'Password set, SHA512 crypt.' }[kind]})\n`;
};
const PASSWD_LONG = { ...HELPED, all: 'a', delete: 'd', expire: 'e', 'keep-tokens': 'k', inactive: 'i', lock: 'l', mindays: 'n', minimum: 'n', quiet: 'q', repository: 'r', root: 'R', status: 'S', unlock: 'u', warndays: 'w', warning: 'w', maxdays: 'x', maximum: 'x', stdin: '1' };
async function passwd(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx, rhel = m.distro === 'rhel';
  const got = read(ctx, args, { spec: rhel ? '?dehfi:kln:Suw:x:' : 'adehi:kln:qr:R:Suw:x:', no: rhel ? 'kqrR' : '1rRk', times: 2, status: 6, long: PASSWD_LONG });
  if (typeof got === 'number') return got;
  const { has, get, rest } = got, me = caller(ctx), root = me.uid === 0;
  if (rest.length > 1) return usage(ctx);
  for (const key of ['n', 'x', 'w', 'i']) if (has(key) && !/^-?\d+$/.test(get(key)!)) return usage(ctx, `invalid numeric argument '${get(key)}'`, 6);
  const name = rest[0] ?? me.name, change = ['d', 'e', 'i', 'l', 'n', 'u', 'w', 'x'].filter(has);
  if (!rhel && has('a')) { if (!has('S') || rest.length) return usage(ctx); if (!root) { ctx.err('passwd: Permission denied.\n'); return 1; } for (const user of m.users()) ctx.out(status(m, user.name)); return 0; }
  if (!rhel && change.some(key => 'elud'.includes(key)) && !rest.length) return usage(ctx);
  if (rhel && !root && (rest.length || change.length)) { ctx.err(change.length || has('S') ? 'passwd: Only root can do that.\n' : 'passwd: Only root can specify a user name.\n'); return 1; }
  if (!m.user(name)) { ctx.err(rhel ? `passwd: Unknown user name '${name}'.\n` : `passwd: user '${name}' does not exist\n`); return 1; }
  if (!root && change.length) { ctx.err('passwd: Permission denied.\n'); return 1; }
  if (!root && name !== me.name) { ctx.err(`passwd: You may not view or modify password information for ${name}.\n`); return 1; }
  if (has('S')) { ctx.out(status(m, name)); return 0; }
  const hash = row(m, SHADOW, name)?.[1] ?? '';
  if (change.length) {
    const say = (what: string) => { if (rhel) ctx.out(`${what} for user ${name}.\n`); };
    if (has('l')) { say('Locking password'); edit(m, SHADOW, name, f => { f[1] = f[1].startsWith('!') ? f[1] : `${rhel ? '!!' : '!'}${f[1]}`; return f; }); }
    if (has('u')) {
      say('Unlocking password');
      if (/^!+$/.test(hash)) { ctx.err(rhel ? 'passwd: Warning: unlocked password would be empty.\npasswd: Unsafe operation (use -f to force)\n' : 'passwd: unlocking the password would result in a passwordless account.\nYou should set a password with usermod -p to unlock the password of this account.\n'); return 3; }
      edit(m, SHADOW, name, f => { f[1] = f[1].replace(/^!+/, ''); return f; });
    }
    if (has('d')) { say('Removing password'); edit(m, SHADOW, name, f => { f[1] = ''; return f; }); }
    if (has('e')) { say('Expiring password'); edit(m, SHADOW, name, f => { f[2] = '0'; return f; }); }
    const age = { n: 3, x: 4, w: 5, i: 6 } as Record<string, number>;
    if (rhel && change.some(key => key in age)) say('Adjusting aging data');
    for (const key of change) if (key in age) edit(m, SHADOW, name, f => { f[age[key]] = Number(get(key)) < 0 ? '' : get(key)!; return f; });
    auth(ctx, `password for '${name}' changed by '${me.name}'`);
    if (!has('q')) (rhel ? ctx.out : ctx.err)(rhel ? 'passwd: Success\n' : 'passwd: password changed.\n');
    return 0;
  }
  if (rhel) {
    ctx.out(`Changing password for user ${name}.\n`);
    if (has('1')) { if (!root) { ctx.err('Only root can do that.\n'); return 1; } const line = await ctx.in.readLine(); if (!line) return 1; setPassword(m, name, hashPassword(m, line)); ctx.out('passwd: all authentication tokens updated successfully.\n'); return 0; }
  } else if (!root) ctx.err(`Changing password for ${name}.\n`);
  const failed = (message = 'Authentication token manipulation error') => { ctx.err(`passwd: ${message}\n${rhel ? '' : 'passwd: password unchanged\n'}`); return rhel ? 1 : 10; };
  let old: string | null = null;
  if (!root && hash !== '') {
    old = await secret(ctx, 'Current password: ');
    if (old === null || !checkPassword(m, name, old)) { await ctx.sh.wait(1); auth(ctx, `pam_unix(passwd:chauthtok): authentication failure; logname=${me.name} uid=${me.uid} euid=0 tty=${ctx.sh.tty} ruser= rhost=  user=${name}`, { priority: 5 }); return failed(); }
  } else if (!root) old = '';
  const result = await newPassword(ctx, name, old);
  if (result !== 'set') return failed(rhel && result === 'tries' ? 'Have exhausted maximum number of retries for service' : undefined);
  (rhel ? ctx.out : ctx.err)(rhel ? 'passwd: all authentication tokens updated successfully.\n' : 'passwd: password updated successfully\n');
  return 0;
}
async function chpasswd(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx;
  const got = read(ctx, args, { spec: 'c:ehmR:P:s:', no: 'cmRPs', long: { ...HELPED, 'crypt-method': 'c', encrypted: 'e', md5: 'm', root: 'R', prefix: 'P', 'sha-rounds': 's' }, status: 1 });
  if (typeof got === 'number') return got;
  if (!isRoot(ctx) && got.has('e')) { ctx.err('chpasswd: Permission denied.\n'); return 1; }
  const lines = (await ctx.in.all()).split('\n');
  if (lines.at(-1) === '') lines.pop();
  let bad = 0;
  lines.forEach((line, k) => {
    const at = line.indexOf(':'), name = line.slice(0, at), password = line.slice(at + 1);
    if (at < 0) { ctx.err(`chpasswd: line ${k + 1}: missing new password\n`); bad = 1; return; }
    if (!m.user(name) || !isRoot(ctx)) {
      if (m.user(name)) ctx.err(`Changing password for ${name}.\n`);
      ctx.err(`chpasswd: (user ${name}) pam_chauthtok() failed, error:\nAuthentication token manipulation error\nchpasswd: (line ${k + 1}, user ${name}) password not changed\n`); bad = 1; return;
    }
    setPassword(m, name, got.has('e') ? password : hashPassword(m, password));
    auth(ctx, `pam_unix(chpasswd:chauthtok): password changed for ${name}`, { priority: 5 });
  });
  return bad;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
async function chage(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx;
  const got = read(ctx, args, { spec: 'd:E:hiI:lm:M:R:W:', no: 'R', times: 2, long: { ...HELPED, lastday: 'd', expiredate: 'E', iso8601: 'i', inactive: 'I', list: 'l', mindays: 'm', maxdays: 'M', root: 'R', warndays: 'W' } });
  if (typeof got === 'number') return got;
  const { has, get, rest } = got, AT = { d: 2, m: 3, M: 4, W: 5, I: 6, E: 7 } as Record<string, number>;
  const next: [number, string][] = [];
  for (const [key, value] of got.list) {
    if (!(key in AT)) continue;
    if (key === 'd' || key === 'E') { const day = parseDay(value); if (day === undefined) return usage(ctx, `invalid date '${value}'`); next.push([AT[key], day === null ? '' : String(day)]); }
    else if (!/^-?\d+$/.test(value)) return usage(ctx, `invalid numeric argument '${value}'`);
    else next.push([AT[key], Number(value) < 0 ? '' : value]);
  }
  if (rest.length !== 1) return usage(ctx);
  if (has('l') && next.length) return usage(ctx, 'do not include "l" with other flags');
  const [name] = rest, me = caller(ctx);
  if (!m.user(name)) return ctx.fail(`user '${name}' does not exist in /etc/passwd`, 1);
  if (me.uid !== 0 && (!has('l') || name !== me.name)) { ctx.err('chage: Permission denied.\n'); return 1; }
  const fields = row(m, SHADOW, name) ?? [name, '*', '', '', '', '', '', '', ''];
  if (has('l')) {
    const [last, min, max, warn, inactive, expire] = fields.slice(2).map(text => text === '' ? -1 : Number(text));
    const show = (day: number) => { const d = new Date(day * DAY); return day < 0 ? 'never' : has('i') ? isoDay(day) : `${MONTHS[d.getUTCMonth()]} ${String(d.getUTCDate()).padStart(2, '0')}, ${d.getUTCFullYear()}`; };
    const must = last === 0 ? 'password must be changed' : null, ends = last < 0 || max < 0 || max >= 10000 ? -1 : last + max;
    ctx.out(`Last password change\t\t\t\t\t: ${must ?? show(last)}\nPassword expires\t\t\t\t\t: ${must ?? show(ends)}\nPassword inactive\t\t\t\t\t: ${must ?? show(ends < 0 || inactive < 0 ? -1 : ends + inactive)}\nAccount expires\t\t\t\t\t\t: ${show(expire)}\nMinimum number of days between password change\t\t: ${min}\nMaximum number of days between password change\t\t: ${max}\nNumber of days of warning before password expires\t: ${warn}\n`);
    return 0;
  }
  if (!next.length) {
    ctx.out(`Changing the aging information for ${name}\nEnter the new value, or press ENTER for the default\n\n`);
    const ask: [string, number][] = [['Minimum Password Age', 3], ['Maximum Password Age', 4], ['Last Password Change (YYYY-MM-DD)', 2], ['Password Expiration Warning', 5], ['Password Inactive', 6], ['Account Expiration Date (YYYY-MM-DD)', 7]];
    for (const [label, at] of ask) {
      const date = at === 2 || at === 7, now = fields[at] === '' ? '-1' : date ? isoDay(Number(fields[at])) : fields[at];
      const answer = await question(ctx, `\t${label} [${now}]: `);
      if (answer === null) return ctx.fail('error changing fields', 1);
      if (answer.trim() === '') continue;
      const value = date ? parseDay(answer.trim()) : /^-?\d+$/.test(answer.trim()) ? Number(answer) < 0 ? null : Number(answer) : undefined;
      if (value === undefined) return ctx.fail('error changing fields', 1);
      next.push([at, value === null ? '' : String(value)]);
    }
  }
  edit(m, SHADOW, name, f => { for (const [at, value] of next) f[at] = value; return f; });
  for (const [at, value] of next) auth(ctx, `changed password expiry for ${name}${at === 2 ? ` to ${value}` : ''}`);
  return 0;
}

// chsh and chfn: one's own needs the password, except for root.
async function mine(ctx: Ctx, name: string): Promise<boolean> {
  if (isRoot(ctx)) return true;
  const given = await secret(ctx, 'Password: ');
  if (given !== null && checkPassword(ctx.m, name, given)) return true;
  await ctx.sh.wait(1);
  ctx.err(`${ctx.name}: PAM: Authentication failure\n`);
  return false;
}
async function chsh(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx;
  const got = read(ctx, args, { spec: 'hlR:s:', no: 'R', times: 2, long: { ...HELPED, root: 'R', shell: 's', 'list-shells': 'l' }, status: 1 });
  if (typeof got === 'number') return got;
  const shells = m.text('/etc/shells').split('\n').filter(line => line.startsWith('/'));
  if (got.has('l')) { if (m.distro === 'ubuntu') return usage(ctx, "invalid option -- 'l'", 1); ctx.out(shells.map(line => `${line}\n`).join('')); return 0; }
  if (got.rest.length > 1) return usage(ctx, '', 1);
  const me = caller(ctx), name = got.rest[0] ?? me.name, user = m.user(name);
  if (!user) return ctx.fail(`user '${name}' does not exist`, 1);
  if (me.uid !== 0 && me.name !== name) { ctx.err(`You may not change the shell for '${name}'.\n`); return 1; }
  if (m.distro === 'rhel') ctx.out(`Changing shell for ${name}.\n`);
  if (!await mine(ctx, name)) return 1;
  let shell = got.get('s');
  if (shell === undefined) { ctx.out(`Changing the login shell for ${name}\nEnter the new value, or press ENTER for the default\n`); shell = await question(ctx, `\tLogin Shell [${user.shell}]: `) || user.shell; }
  if (!isRoot(ctx) && (!shells.includes(shell) || !m.fs.has(shell))) { ctx.err(`chsh: ${shell} is an invalid shell\n`); return 1; }
  if (!m.fs.has(shell)) ctx.err(`chsh: Warning: ${shell} does not exist\n`);
  else if (!(m.fs.has(shell)!.mode & 0o111)) ctx.err(`chsh: Warning: ${shell} is not executable\n`);
  edit(m, PASSWD, name, f => { f[6] = shell; return f; });
  if (m.distro === 'rhel') ctx.out('Shell changed.\n');
  auth(ctx, `changed user '${name}' shell to '${shell}'`);
  return 0;
}
async function chfn(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx;
  const got = read(ctx, args, { spec: 'f:h:o:r:R:uw:', no: 'R', times: 2, long: { 'full-name': 'f', 'home-phone': 'h', other: 'o', room: 'r', root: 'R', help: 'u', 'work-phone': 'w' }, status: 1 });
  if (typeof got === 'number') return got;
  const me = caller(ctx), name = got.rest[0] ?? me.name, user = m.user(name);
  if (got.has('u') || got.rest.length > 1) { (got.has('u') ? ctx.out : ctx.err)(HELP.chfn); return got.has('u') ? 0 : 1; }
  if (!user) return ctx.fail(`user '${name}' does not exist`, 1);
  if (me.uid !== 0 && (me.name !== name || got.has('f') || got.has('o'))) { ctx.err('chfn: Permission denied.\n'); return 1; }
  if (!await mine(ctx, name)) return 1;
  const parts = user.gecos.split(',');
  while (parts.length < 4) parts.push('');
  if (got.list.length) for (const [key, value] of got.list) parts['frwho'.indexOf(key)] = value; else await askGecos(ctx, name, parts);
  edit(m, PASSWD, name, f => { f[4] = parts.join(','); return f; });
  return 0;
}
async function askGecos(ctx: Ctx, name: string, parts: string[]) {
  ctx.out(`Changing the user information for ${name}\nEnter the new value, or press ENTER for the default\n`);
  for (const [k, label] of ['Full Name', 'Room Number', 'Work Phone', 'Home Phone', ...isRoot(ctx) ? ['Other'] : []].entries()) parts[k] = await question(ctx, `\t${label} [${parts[k] ?? ''}]: `) || (parts[k] ?? '');
}

// Ubuntu's friendlier scripts.
const NAME = /^[a-z][-a-z0-9_]*\$?$/;
async function adduser(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx;
  if (m.distro === 'rhel') return useradd(ctx, args);
  const group = ctx.name === 'addgroup';
  const { list, rest, error } = getopt(args, 'qhd', { help: 'h', quiet: 'q', verbose: 'v', debug: 'd', system: 'S', group: 'g', 'uid=': 'u', 'gid=': 'G', 'home=': 'H', 'shell=': 's', 'comment=': 'c', 'gecos=': 'c', 'ingroup=': 'i', 'no-create-home': 'M', 'disabled-password': 'D', 'disabled-login': 'L', 'allow-bad-names': 'b', 'allow-badname': 'b', 'force-badname': 'b', 'add-extra-groups': 'x' });
  if (error) { ctx.err(`Unknown option: ${/'-*(.*)'/.exec(error)?.[1] ?? ''}\n${HELP.adduser}`); return 51; }
  const has = (key: string) => list.some(([k]) => k === key), get = (key: string) => list.findLast(([k]) => k === key)?.[1];
  if (has('h')) { ctx.out(HELP.adduser); return 0; }
  const info = (text: string) => { if (!has('q')) ctx.out(`info: ${text}\n`); }, fatal = (text: string, code: number) => { ctx.err(`fatal: ${text}\n`); return code; };
  if (!isRoot(ctx)) return fatal('Only root may add a user or group to the system.', 54);
  if (!rest.length || rest.length > 2) return fatal('Only one or two names allowed.', 51);
  const [name, into] = rest;
  if (into !== undefined) {
    if (!m.user(name)) return fatal(`The user \`${name}' does not exist.`, 12);
    if (!m.group(into)) return fatal(`The group \`${into}' does not exist.`, 12);
    if (m.group(into)!.members.includes(name)) { info(`The user \`${name}' is already a member of \`${into}'.`); return 0; }
    info(`Adding user \`${name}' to group \`${into}' ...`);
    joinGroup(m, into, name); auth(ctx, `user ${name} added by root to group ${into}`, { ident: 'gpasswd' });
    return 0;
  }
  if (/^[-+~]|[:,/\s]/.test(name)) { ctx.err('err: To avoid problems, the username must not start with a\n            dash, plus sign, or tilde, and it must not contain any of the\n            following: colon, comma, slash, or any whitespace characters\n            including spaces, tabs, and newlines.\n'); return 31; }
  if (!NAME.test(name) && !has('b')) { ctx.err("err: Please enter a username matching the regular expression\n            configured via the NAME_REGEX configuration variable.  Use the\n            `--allow-bad-names' option to relax this check or reconfigure\n            NAME_REGEX in configuration.\n"); return 31; }
  // Its numbers come from below, unlike useradd's.
  const free = (kind: 'UID' | 'GID', low: number, high: number) => { const used = new Set(rows(m, kind === 'UID' ? PASSWD : GROUP).map(f => Number(f[2]))); for (let id = low; id <= high; id++) if (!used.has(id)) return id; return -1; };
  const system = has('S'), [low, high] = system ? [100, 999] : [1000, 59999];
  if (group || (has('g') && !system)) {
    if (m.group(name)) return fatal(`The group \`${name}' already exists.`, 11);
    info(`Selecting GID from range ${low} to ${high} ...`);
    const gid = Number(get('G') ?? free('GID', low, high));
    info(`Adding group \`${name}' (GID ${gid}) ...`); makeGroup(ctx, name, gid);
    return 0;
  }
  if (m.user(name)) return fatal(`The user \`${name}' already exists.`, 11);
  if (get('i') !== undefined && !m.group(get('i')!)) return fatal(`The group \`${get('i')}' does not exist.`, 12);
  const wantsUid = get('u');
  if (wantsUid !== undefined && m.user(Number(wantsUid))) return fatal(`The UID ${wantsUid} is already in use.`, 11);
  const home = get('H') ?? (system ? '/nonexistent' : `/home/${name}`), shell = get('s') ?? (system ? '/usr/sbin/nologin' : '/bin/bash');
  const create = (uid: number, gid: number) => {
    add(m, PASSWD, [name, 'x', String(uid), String(gid), get('c') === undefined || system ? get('c') ?? '' : [...get('c')!.split(','), '', '', ''].slice(0, 4).join(','), home, shell]);
    add(m, SHADOW, [name, '!', String(today(m)), ...system ? ['', '', ''] : ['0', '99999', '7'], '', '', '']);
    auth(ctx, `new user: name=${name}, UID=${uid}, GID=${gid}, home=${home}, shell=${shell}, from=${pts(ctx)}`, { ident: 'useradd' });
  };
  if (system) {
    info(`Selecting UID from range ${low} to ${high} ...\n`);
    const uid = Number(wantsUid ?? free('UID', low, high));
    let gid = m.group(get('i') ?? 'nogroup')?.gid ?? 65534;
    if (has('g')) { info(`Selecting GID from range ${low} to ${high} ...`); gid = m.group(uid) ? free('GID', low, high) : uid; }
    info(`Adding system user \`${name}' (UID ${uid}) ...`);
    if (has('g')) { info(`Adding new group \`${name}' (GID ${gid}) ...`); makeGroup(ctx, name, gid); }
    info(`Adding new user \`${name}' (UID ${uid}) with group \`${has('g') ? name : get('i') ?? 'nogroup'}' ...`);
    create(uid, gid);
    if (has('M') || home === '/nonexistent') info(`Not creating \`${home}'.`);
    else if (freeHome(m, home)) { info(`Creating home directory \`${home}' ...`); fillHome(m, home, '/nonexistent', uid, gid, 0o755); }
    return 0;
  }
  info(`Adding user \`${name}' ...`);
  if (get('i') === undefined && m.group(name)) return fatal(`The group \`${name}' already exists.`, 13);
  info(`Selecting UID/GID from range ${low} to ${high} ...`);
  let uid = Number(wantsUid ?? free('UID', low, high));
  if (wantsUid === undefined && get('i') === undefined) while (m.user(uid) || m.group(uid)) uid++;
  const gid = get('i') === undefined ? uid : m.group(get('i')!)!.gid, main = get('i') ?? name;
  if (get('i') === undefined) { info(`Adding new group \`${name}' (${gid}) ...`); makeGroup(ctx, name, gid); }
  info(`Adding new user \`${name}' (${uid}) with group \`${main} (${gid})' ...`);
  create(uid, gid);
  if (has('M')) info(`Not creating \`${home}'.`);
  else if (!freeHome(m, home)) ctx.err(`warn: The home directory \`${home}' already exists.  Not touching this directory.\n`);
  else { info(`Creating home directory \`${home}' ...`); info("Copying files from `/etc/skel' ..."); fillHome(m, home, '/etc/skel', uid, gid, 0o750); }
  if (!has('D') && !has('L')) for (;;) {
    const result = await newPassword({ ...ctx, name: 'passwd' }, name, null);
    if (result === 'set') { ctx.err('passwd: password updated successfully\n'); break; }
    ctx.err('passwd: Authentication token manipulation error\npasswd: password unchanged\n');
    if (!/^y/i.test(await question(ctx, 'Try again? [y/N] ') ?? '')) break;
  }
  if (get('c') === undefined) for (;;) {
    const parts = ['', '', '', ''];
    await askGecos(ctx, name, parts);
    edit(m, PASSWD, name, f => { f[4] = parts.join(','); return f; });
    const answer = await question(ctx, 'Is the information correct? [Y/n] ');
    if (answer === null || !/^n/i.test(answer)) break;
  }
  info(`Adding new user \`${name}' to supplemental / extra groups \`users' ...`); info(`Adding user \`${name}' to group \`users' ...`);
  joinGroup(m, 'users', name);
  return 0;
}
function deluser(ctx: Ctx, args: string[]): number {
  const { m } = ctx, group = ctx.name === 'delgroup';
  const { list, rest, error } = getopt(args, 'qhd', { help: 'h', quiet: 'q', verbose: 'v', debug: 'd', system: 'S', group: 'g', 'remove-home': 'r', 'remove-all-files': 'R', backup: 'b', 'only-if-empty': 'e', force: 'f' });
  const has = (key: string) => list.some(([k]) => k === key);
  const info = (text: string) => { if (!has('q')) ctx.out(`info: ${text}\n`); }, fatal = (text: string, code: number, kind = 'fatal') => { ctx.err(`${kind}: ${text}\n`); return code; };
  if (error) return fatal(`Unknown option: ${/'-*(.*)'/.exec(error)?.[1] ?? ''}`, 51);
  if (has('R') || has('b')) return absent(ctx, has('R') ? '--remove-all-files' : '--backup');
  if (!isRoot(ctx)) return fatal('Only root may remove a user or group from the system.', 54);
  if (!rest.length || rest.length > 2) return fatal('Only one or two names allowed.', 51);
  const [name, from] = rest;
  if (from !== undefined) {
    if (!m.user(name)) return fatal(`The user \`${name}' does not exist.`, 12);
    if (!m.group(from)) return fatal(`The group \`${from}' does not exist.`, 12);
    if (!m.group(from)!.members.includes(name)) return fatal(`The user \`${name}' is not a member of group \`${from}'.`, 42);
    info(`Removing user \`${name}' from group \`${from}' ...`); leaveGroup(m, from, name); auth(ctx, `user ${name} removed by root from group ${from}`, { ident: 'gpasswd' });
    return 0;
  }
  if (group || has('g')) {
    const entry = m.group(name);
    if (!entry) return fatal(`The group \`${name}' does not exist.`, 12, 'warn');
    const owner = m.users().find(user => user.gid === entry.gid);
    if (owner) return fatal(`\`${owner.name}' still has \`${name}' as their primary group!`, 43);
    info(`Removing group \`${name}' ...`); edit(m, GROUP, name, () => null); edit(m, GSHADOW, name, () => null);
    return 0;
  }
  const user = m.user(name);
  if (!user) return fatal(`The user \`${name}' does not exist.`, 12);
  if (has('r')) { info('Looking for files to backup/remove ...'); info('Removing files ...'); removeTree(m, user.home); }
  info('Removing crontab ...');
  m.fs.has(`/var/spool/cron/crontabs/${name}`) && m.fs.unlink(`/var/spool/cron/crontabs/${name}`, ROOT);
  info(`Removing user \`${name}' ...`);
  const code = userdel({ ...ctx, name: 'userdel' }, [name]);
  return code ? fatal(`\`/sbin/userdel ${name}' returned error code ${code}. Exiting.`, code) : 0;
}

programs({ useradd, userdel, usermod, groupadd, groupdel, groupmod, gpasswd, passwd, chpasswd, chage, chsh, chfn, adduser, addgroup: adduser, deluser, delgroup: deluser });
sbin('useradd', 'userdel', 'usermod', 'groupadd', 'groupdel', 'groupmod', 'chpasswd', 'adduser', 'addgroup', 'deluser', 'delgroup');
only('ubuntu', 'addgroup', 'deluser', 'delgroup');
// These run as root whoever starts them.
prepare(m => { for (const name of ['passwd', 'gpasswd', 'chsh', 'chfn', 'chage']) { const node = m.fs.has(`/usr/bin/${name}`); if (node) node.mode = name === 'chage' ? 0o2755 : 0o4755; } if (m.distro === 'ubuntu') { const chageNode = m.fs.has('/usr/bin/chage'); if (chageNode) chageNode.gid = 42; } });
