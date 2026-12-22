// The account files (/etc/passwd, shadow, group, gshadow) as rows of fields, and passwords. Every change goes to the files, and
// everything is read from them, so that editing one by hand counts too.
import type { Machine, User } from '../machine.ts';
import type { Ctx } from '../shell.ts';
import { log } from '../state.ts';
import { ROOT, type Cred } from '../vfs.ts';

export const PASSWD = '/etc/passwd', SHADOW = '/etc/shadow', GROUP = '/etc/group', GSHADOW = '/etc/gshadow';
export type Row = string[];
export const rows = (m: Machine, file: string): Row[] => m.text(file).split('\n').filter(line => line !== '').map(line => line.split(':'));
export const row = (m: Machine, file: string, name: string) => rows(m, file).find(fields => fields[0] === name);
// Writes a file back, leaving the last version beside it (/etc/passwd-), as the real commands do.
export function save(m: Machine, file: string, list: Row[]) {
  const old = m.fs.has(file), text = list.map(fields => `${fields.join(':')}\n`).join('');
  if (old?.data === text) return;
  if (old) m.put(`${file}-`, old.data, { mode: old.mode, gid: old.gid });
  m.fs.write(file, text, ROOT);
}
// Changes one row (returning null takes it out).
export function edit(m: Machine, file: string, name: string, change: (fields: Row) => Row | null) {
  save(m, file, rows(m, file).flatMap(fields => { if (fields[0] !== name) return [fields]; const next = change([...fields]); return next ? [next] : []; }));
}
// A new name goes to the end of the file.
export function rename(m: Machine, file: string, name: string, to: string) { const list = rows(m, file), old = list.find(f => f[0] === name); if (old && name !== to) save(m, file, [...list.filter(f => f !== old), [to, ...old.slice(1)]]); }
export const add = (m: Machine, file: string, fields: Row) => save(m, file, [...rows(m, file), fields]);
export const members = (text: string | undefined) => text ? text.split(',') : [];

// Settings: /etc/login.defs ("NAME value"), /etc/default/useradd ("NAME=value").
export const loginDef = (m: Machine, name: string): string | undefined => new RegExp(`^${name}[ \\t]+(\\S+)`, 'm').exec(m.text('/etc/login.defs'))?.[1];
export const addDefault = (m: Machine, name: string, fallback: string): string => new RegExp(`^${name}=(.*)$`, 'm').exec(m.text('/etc/default/useradd'))?.[1] ?? fallback;

export const DAY = 86400_000;
export const today = (m: Machine) => Math.floor(m.now() / DAY);
export const isoDay = (day: number) => new Date(day * DAY).toISOString().slice(0, 10);
// A date as useradd -e and chage -E take it: days since 1970, "" or -1 for none, YYYY-MM-DD. undefined: not a date.
export function parseDay(text: string): number | null | undefined {
  if (text === '' || text === '-1') return null;
  if (/^\d+$/.test(text)) return Number(text);
  const m = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(text);
  if (!m) return undefined;
  const at = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])), back = new Date(at);
  return back.getUTCMonth() + 1 === Number(m[2]) && back.getUTCDate() === Number(m[3]) ? at / DAY : undefined;
}

// Passwords. The strings look like yescrypt's (Ubuntu) and SHA-512's (AlmaLinux) but hold a small hash of our own: they are only
// there to look at and to check a practice password against.
const ALPHABET = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
export function digest(text: string, length: number): string {
  let a = 0x811c9dc5, b = 0x9e3779b9;
  const step = (c: number) => { a = Math.imul(a ^ c, 0x01000193) >>> 0; b = Math.imul((b << 5 | b >>> 27) ^ c ^ a, 0x5bd1e995) >>> 0; };
  for (let k = 0; k < 3; k++) for (let i = 0; i < text.length; i++) step(text.charCodeAt(i) + k);
  let out = '';
  for (let i = 0; i < length; i++) { step(i + 1); out += ALPHABET[(a ^ b >>> 7) & 63]; }
  return out;
}
export function hashPassword(m: Machine, password: string, method = m.distro === 'ubuntu' ? 'yescrypt' : 'sha512'): string {
  const salt = Array.from({ length: method === 'yescrypt' ? 22 : 16 }, () => ALPHABET[Math.floor(m.world.random() * 64)]).join('');
  return method === 'yescrypt' ? `$y$j9T$${salt}$${digest(salt + password, 43)}` : `$6$${salt}$${digest(salt + password, 86)}`;
}
export const checkHash = (hash: string, password: string) => { const parts = hash.split('$'); return parts.length > 3 && digest(parts[parts.length - 2] + password, parts[parts.length - 1].length) === parts[parts.length - 1]; };
// Whether this is the user's password: false for a locked account (! or * in front), true for one with no password when none is given.
export function checkPassword(m: Machine, user: string, password: string): boolean {
  const hash = row(m, SHADOW, user)?.[1];
  if (hash === undefined || /^[!*]/.test(hash)) return false;
  return hash === '' ? password === '' : checkHash(hash, password);
}
export function setPassword(m: Machine, user: string, hash: string) {
  if (!row(m, SHADOW, user)) add(m, SHADOW, [user, '', '', '0', '99999', '7', '', '', '']);
  edit(m, SHADOW, user, fields => { fields[1] = hash; fields[2] = String(today(m)); return fields; });
}
// What stands in the way of a login besides the password: an account that has expired, a password that must be changed first.
export type Standing = { state: 'ok'; warn?: number } | { state: 'expired' } | { state: 'change'; why: 'administrator enforced' | 'password expired' };
export function standing(m: Machine, user: string): Standing {
  const fields = row(m, SHADOW, user);
  if (!fields) return { state: 'ok' };
  const [last, , max, warn, inactive, expire] = fields.slice(2).map(text => text ? Number(text) : -1), now = today(m);
  if (expire >= 0 && now >= expire) return { state: 'expired' };
  if (last === 0) return { state: 'change', why: 'administrator enforced' };
  if (last > 0 && max >= 0 && max < 99999) {
    const left = last + max - now;
    if (left < 0) return inactive >= 0 && -left > inactive ? { state: 'expired' } : { state: 'change', why: 'password expired' };
    if (warn >= 0 && left <= warn) return { state: 'ok', warn: left };
  }
  return { state: 'ok' };
}
// While /etc/nologin (or /run/nologin, before a shutdown) is there only root may log in (ssh, the console); what it says is shown.
export const loginRefused = (m: Machine, user: string): string | null => { const path = ['/run/nologin', '/etc/nologin'].find(one => m.fs.has(one)); return path && m.user(user)?.uid !== 0 ? m.text(path) : null; };

// Numbers for a new account: people get one more than the highest in use, system accounts the highest that is free.
export function nextId(m: Machine, kind: 'UID' | 'GID', system: boolean, defs: Record<string, string> = {}): number {
  const used = new Set(rows(m, kind === 'UID' ? PASSWD : GROUP).map(fields => Number(fields[2])));
  const def = (name: string, fallback: number) => Number(defs[name] ?? loginDef(m, name) ?? fallback);
  if (system) { for (let id = def(`SYS_${kind}_MAX`, 999), low = def(`SYS_${kind}_MIN`, 101); id >= low; id--) if (!used.has(id)) return id; return -1; }
  const low = def(`${kind}_MIN`, 1000), high = def(`${kind}_MAX`, 60000);
  const next = Math.max(low - 1, ...[...used].filter(id => id >= low && id <= high)) + 1;
  if (next <= high) return next;
  for (let id = low; id <= high; id++) if (!used.has(id)) return id;
  return -1;
}
export const validName = (m: Machine, name: string) => m.distro === 'ubuntu' ? /^[^-+~:,/\s][^:,/\s]*$/.test(name) && !/^\d+$/.test(name) && name.length <= 32
  : /^[A-Za-z0-9_.][A-Za-z0-9_.-]*\$?$/.test(name) && !/^\d+$/.test(name) && !/^\.{1,2}$/.test(name) && name.length <= 32;

// The groups a process of theirs has: the main one first, then by number (as the kernel keeps them).
export function groupCred(cred: Cred): number[] { return [cred.gid, ...[...new Set(cred.groups)].filter(gid => gid !== cred.gid).sort((a, b) => a - b)]; }
// Who ran the command: the user its process started as, whatever set-user-ID made of it since.
export const callerId = (ctx: Ctx) => ctx.sh.running?.uid ?? ctx.sh.cred.uid;
export const caller = (ctx: Ctx): User => { const uid = callerId(ctx); return ctx.m.user(uid) ?? { name: String(uid), uid, gid: ctx.sh.cred.gid, gecos: '', home: '/', shell: '/bin/sh' }; };
export const auth = (ctx: Ctx, message: string, { ident = ctx.name, priority = 6 } = {}) => log(ctx.m, ident, message, { pid: ctx.sh.running?.pid, priority, facility: 'authpriv' });
// Reads something typed without showing it. From a pipe, the question goes to the error output and a line is read.
export async function secret(ctx: Ctx, prompt: string): Promise<string | null> {
  if (ctx.in.tty) return ctx.sh.host.ask(prompt, { secret: true });
  ctx.err(prompt);
  return ctx.in.readLine();
}
export async function question(ctx: Ctx, prompt: string): Promise<string | null> {
  if (ctx.in.tty) return ctx.sh.host.ask(prompt);
  ctx.out(prompt);
  return ctx.in.readLine();
}
// A process of this user that still runs (userdel and usermod refuse then).
export const busyWith = (m: Machine, uid: number) => [...m.procs.values()].find(process => process.uid === uid)?.pid;
