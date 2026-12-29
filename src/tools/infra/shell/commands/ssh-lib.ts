// Imitated SSH keys for ./ssh.ts, ./ssh-server.ts and ./gpg.ts. Nothing here is real cryptography: a "key" is random bytes laid out
// as OpenSSH lays out its files, and a passphrase only scrambles the private half. Such a key opens nothing outside this practice shell.
// Only the digests (./text-digest.ts) are the real ones, so fingerprints and known_hosts entries come out as ssh-keygen would show them.
// Bytes are strings of characters 0–255.
import type { Machine } from '../machine.ts';
import type { Ctx } from '../shell.ts';
import type { Inode } from '../vfs.ts';
import { md5, sha1, sha256 } from './text-digest.ts';

export const b64 = (bytes: string) => btoa(bytes);
export function unb64(text: string): string | null { try { return atob(text.replace(/\s+/g, '')); } catch { return null; } }
export const fromHex = (text: string) => text.replace(/../g, pair => String.fromCharCode(parseInt(pair, 16)));
export type Random = () => number;
export const randomBytes = (random: Random, n: number) => Array.from({ length: n }, () => String.fromCharCode(Math.floor(random() * 256))).join('');
// A source of its own for what is made with the computer, so that it does not disturb the world's.
export function seeded(text: string): Random { let n = 0, pool = ''; return () => { if (n % 8 === 0) pool = sha256(`${text}/${n}`); const at = (n++ % 8) * 8; return parseInt(pool.slice(at, at + 8), 16) / 2 ** 32; }; }
// Text mixed with a pass phrase, and back again by doing it twice.
export function scramble(bytes: string, secret: string): string {
  let out = '', pad = '';
  for (let i = 0; i < bytes.length; i++) { if (i % 32 === 0) pad = fromHex(sha256(`${secret}\n${i}`)); out += String.fromCharCode(bytes.charCodeAt(i) ^ pad.charCodeAt(i % 32)); }
  return out;
}

// The pieces OpenSSH's formats are made of: 32-bit numbers, and strings with their length in front.
export const u32 = (n: number) => String.fromCharCode(n >>> 24, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
export const chunk = (bytes: string) => u32(bytes.length) + bytes;
const integer = (bytes: string) => chunk(bytes.charCodeAt(0) & 0x80 ? `\0${bytes}` : bytes);
class Reader {
  data: string; at = 0;
  constructor(data: string) { this.data = data; }
  number() { if (this.at + 4 > this.data.length) throw new RangeError(); const [a, b, c, d] = [0, 1, 2, 3].map(i => this.data.charCodeAt(this.at + i)); this.at += 4; return ((a << 24) | (b << 16) | (c << 8) | d) >>> 0; }
  chunk() { const n = this.number(); if (this.at + n > this.data.length) throw new RangeError(); this.at += n; return this.data.slice(this.at - n, this.at); }
}

export type Kind = 'rsa' | 'dsa' | 'ecdsa' | 'ed25519';
// `blob` in base64, as it stands in a .pub file.
export interface PublicKey { type: string; blob: string; comment: string }
export interface PrivateKey { pub: PublicKey; fields: string }
export const NAMES: Record<string, string> = { 'ssh-rsa': 'RSA', 'ssh-dss': 'DSA', 'ssh-ed25519': 'ED25519', 'ecdsa-sha2-nistp256': 'ECDSA', 'ecdsa-sha2-nistp384': 'ECDSA', 'ecdsa-sha2-nistp521': 'ECDSA' };
export const kindName = (key: { type: string }) => NAMES[key.type] ?? 'UNKNOWN';
export function bitsOf(key: { type: string; blob: string }): number {
  if (key.type.startsWith('ecdsa-')) return Number(key.type.slice(-3));
  if (key.type === 'ssh-ed25519') return 256;
  const reader = new Reader(unb64(key.blob) ?? '');
  reader.chunk(); if (key.type === 'ssh-rsa') reader.chunk();
  return reader.chunk().replace(/^\0/, '').length * 8;
}
export function makeKey(random: Random, kind: Kind, bits: number, comment: string): PrivateKey {
  const bytes = (n: number, top = 0) => { const raw = randomBytes(random, n); return top ? String.fromCharCode(raw.charCodeAt(0) | top) + raw.slice(1, -1) + String.fromCharCode(raw.charCodeAt(n - 1) | 1) : raw; };
  const done = (type: string, blob: string, fields: string): PrivateKey => ({ pub: { type, blob: b64(blob), comment }, fields: chunk(type) + fields });
  if (kind === 'ed25519') { const pub = bytes(32); return done('ssh-ed25519', chunk('ssh-ed25519') + chunk(pub), chunk(pub) + chunk(bytes(32) + pub)); }
  if (kind === 'ecdsa') { const curve = `nistp${bits}`, type = `ecdsa-sha2-${curve}`, size = Math.ceil(bits / 8), point = `\u0004${bytes(size * 2)}`; return done(type, chunk(type) + chunk(curve) + chunk(point), chunk(curve) + chunk(point) + integer(bits === 521 ? `\u0001${bytes(size - 1)}` : bytes(size))); }
  if (kind === 'dsa') { const parts = [bytes(128, 0x80), bytes(20, 0x80), bytes(128), bytes(128)].map(integer).join(''); return done('ssh-dss', chunk('ssh-dss') + parts, parts + integer(bytes(20))); }
  const size = Math.floor(bits / 8), n = integer(bytes(size, 0x80)), e = chunk('\u0001\u0000\u0001');
  return done('ssh-rsa', chunk('ssh-rsa') + e + n, n + e + integer(bytes(size)) + [0, 0x80, 0x80].map(top => integer(bytes(size / 2, top))).join(''));
}
export const publicLine = (key: PublicKey) => `${key.type} ${key.blob} ${key.comment}\n`;
// A key as a line of a .pub, authorized_keys or known_hosts file holds it, whatever options stand before it.
export function readPublic(line: string): PublicKey | null {
  const m = /(?:^|\s)(ssh-rsa|ssh-dss|ssh-ed25519|ecdsa-sha2-nistp\d+)\s+([A-Za-z0-9+/]+=*)(?:[ \t]+(.*))?$/.exec(line.trim());
  if (!m || line.trimStart().startsWith('#')) return null;
  const bytes = unb64(m[2]);
  try { if (!bytes || new Reader(bytes).chunk() !== m[1]) return null; } catch { return null; }
  return { type: m[1], blob: m[2], comment: m[3] ?? '' };
}

const BEGIN = '-----BEGIN OPENSSH PRIVATE KEY-----', END = '-----END OPENSSH PRIVATE KEY-----', MAGIC = 'openssh-key-v1\0';
export function writePrivate(random: Random, key: PrivateKey, phrase: string): string {
  const check = randomBytes(random, 4), block = phrase ? 16 : 8, salt = phrase ? randomBytes(random, 16) : '';
  let inner = check + check + key.fields + chunk(key.pub.comment);
  for (let i = 1; inner.length % block; i++) inner += String.fromCharCode(i);
  const whole = MAGIC + chunk(phrase ? 'aes256-ctr' : 'none') + chunk(phrase ? 'bcrypt' : 'none') + chunk(phrase ? chunk(salt) + u32(24) : '') + u32(1) + chunk(unb64(key.pub.blob)!) + chunk(phrase ? scramble(inner, salt + phrase) : inner);
  return `${BEGIN}\n${b64(whole).replace(/.{70}(?=.)/g, '$&\n')}\n${END}\n`;
}
export type Read = { ok: true; key: PrivateKey; locked: boolean } | { ok: false; why: 'format' } | { ok: false; why: 'phrase'; type: string; blob: string };
// Reads a private key's file. With no phrase (or a wrong one) a locked key gives only its public half.
export function readPrivate(text: string, phrase = ''): Read {
  const at = text.indexOf(BEGIN), end = text.indexOf(END), data = at < 0 || end < at ? null : unb64(text.slice(at + BEGIN.length, end));
  if (!data?.startsWith(MAGIC)) return { ok: false, why: 'format' };
  try {
    const reader = new Reader(data);
    reader.at = MAGIC.length;
    const locked = reader.chunk() !== 'none';
    reader.chunk();
    const options = reader.chunk();
    reader.number();
    const pub = reader.chunk(), type = new Reader(pub).chunk(), blob = b64(pub), raw = reader.chunk();
    if (!(type in NAMES)) return { ok: false, why: 'format' };
    const inner = new Reader(locked ? scramble(raw, new Reader(options).chunk() + phrase) : raw);
    if (inner.number() !== inner.number()) return { ok: false, why: 'phrase', type, blob };
    const start = inner.at;
    for (let n = type === 'ssh-rsa' ? 7 : type === 'ssh-dss' ? 6 : type === 'ssh-ed25519' ? 3 : 4; n; n--) inner.chunk();
    const fields = inner.data.slice(start, inner.at);
    return { ok: true, key: { pub: { type, blob, comment: inner.chunk() }, fields }, locked };
  } catch (error) { if (error instanceof RangeError) return { ok: false, why: 'format' }; throw error; }
}

export const fingerprint = (blob: string, hash: 'sha256' | 'md5' = 'sha256') => hash === 'md5' ? `MD5:${md5(unb64(blob) ?? '').replace(/..(?=.)/g, '$&:')}` : `SHA256:${b64(fromHex(sha256(unb64(blob) ?? ''))).replace(/=+$/, '')}`;
export const describe = (key: PublicKey, hash: 'sha256' | 'md5' = 'sha256') => `${bitsOf(key)} ${fingerprint(key.blob, hash)} ${key.comment || 'no comment'} (${kindName(key)})\n`;
// The picture of a fingerprint: a walk over the board, one step for every two bits, each square drawn by how often it was stood on.
export function randomart(key: PublicKey, hash: 'sha256' | 'md5' = 'sha256'): string {
  const wide = 17, high = 9, marks = ' .o+=*BOX@%&#/^', board = Array.from({ length: high }, () => Array<number>(wide).fill(0));
  let x = 8, y = 4;
  for (const c of fromHex((hash === 'md5' ? md5 : sha256)(unb64(key.blob) ?? ''))) for (let n = c.charCodeAt(0), i = 0; i < 4; i++, n >>= 2) {
    x = Math.min(wide - 1, Math.max(0, x + (n & 1 ? 1 : -1))); y = Math.min(high - 1, Math.max(0, y + (n & 2 ? 1 : -1)));
    board[y][x]++;
  }
  const border = (title: string) => { const before = Math.floor((wide - title.length) / 2); return `+${'-'.repeat(before)}${title}${'-'.repeat(wide - before - title.length)}+`; };
  const rows = board.map((row, j) => `|${row.map((n, i) => i === x && j === y ? 'E' : i === 8 && j === 4 ? 'S' : marks[Math.min(n, marks.length - 1)]).join('')}|`);
  return `${[border(`[${kindName(key)} ${bitsOf(key)}]`), ...rows, border(`[${hash.toUpperCase()}]`)].join('\n')}\n`;
}

// known_hosts: "names type key", the names written out or, one to a line, hidden behind a salted digest (|1|salt|digest).
function hmac(key: string, text: string): string {
  const pad = (n: number) => key.padEnd(64, '\0').replace(/[\s\S]/g, c => String.fromCharCode(c.charCodeAt(0) ^ n));
  return fromHex(sha1(pad(0x5c) + fromHex(sha1(pad(0x36) + text))));
}
export const hashName = (random: Random, name: string) => { const salt = randomBytes(random, 20); return `|1|${b64(salt)}|${b64(hmac(salt, name))}`; };
export interface Known { line: number; names: string; key: PublicKey; text: string }
export function knownHosts(text: string): Known[] {
  return text.split('\n').flatMap((line, i) => { const names = /^\s*([^#@\s]\S*)\s+\S+\s+\S/.exec(line)?.[1], key = names ? readPublic(line) : null; return names && key ? [{ line: i + 1, names, key, text: line }] : []; });
}
export const wildcard = (pattern: string) => new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.')}$`, 'i');
export function isNamed(names: string, host: string): boolean {
  const hashed = /^\|1\|([^|]+)\|(.+)$/.exec(names);
  if (hashed) return b64(hmac(unb64(hashed[1]) ?? '', host)) === hashed[2];
  const list = names.split(',');
  return !list.some(name => name.startsWith('!') && wildcard(name.slice(1)).test(host)) && list.some(name => !name.startsWith('!') && wildcard(name).test(host));
}

// ssh refuses a private key others could read.
export const tooOpen = (node: Inode, uid: number) => node.uid === uid && (node.mode & 0o077) !== 0;
export const openWarning = (path: string, mode: number) => `${'@'.repeat(59)}\r\n@         WARNING: UNPROTECTED PRIVATE KEY FILE!          @\r\n${'@'.repeat(59)}\r\nPermissions ${(mode & 0o7777).toString(8).padStart(4, '0')} for '${path}' are too open.\r\nIt is required that your private key files are NOT accessible by others.\r\nThis private key will be ignored.\r\n`;

// ssh-agent: a process that holds keys, found through SSH_AUTH_SOCK.
export interface Agent { pid: number; sock: string; uid: number; keys: (PublicKey & { path?: string; until?: number })[] }
export const agents = (m: Machine): { list: Agent[] } => m.part('ssh-agents', () => ({ list: [] as Agent[] }));
export function agentOf(ctx: Ctx): Agent | 'none' | 'gone' | 'refused' {
  const sock = ctx.sh.env('SSH_AUTH_SOCK');
  if (!sock) return 'none';
  const agent = agents(ctx.m).list.find(one => one.sock === sock);
  if (!ctx.m.fs.has(sock)) return 'gone';
  if (!agent || !ctx.m.procs.has(agent.pid)) return 'refused';
  agent.keys = agent.keys.filter(key => key.until === undefined || key.until > ctx.m.now());
  return ctx.sh.cred.uid === 0 || ctx.sh.cred.uid === agent.uid ? agent : 'refused';
}
