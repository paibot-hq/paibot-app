// The keyring, messages and pass phrase box of ./gpg.ts. Nothing here is cryptography: an "encrypted" file holds its text in an
// encoded form that only looks like OpenPGP, and a key is a random number. Do not take any of it for protection.
import type { Machine } from '../machine.ts';
import type { Ctx, Screen } from '../shell.ts';
import { ROOT } from '../vfs.ts';
import { formatDate } from '../zone.ts';
import { b64, randomBytes, scramble, unb64 } from './ssh-lib.ts';
import { sha256 } from './text-digest.ts';
import { bin, unbin } from './text-lib.ts';

export interface Key {
  // ed25519, rsa3072, ...; `fpr` is its fingerprint, and `sub` the second key, the one for encryption.
  algo: string; fpr: string; grip: string; sub?: { algo: string; fpr: string; grip: string; expires?: number };
  uid: string; at: number; expires?: number;
  // `local`: made with --lsign-key, and never exported.
  sigs: { by: string; at: number; local?: boolean }[];
  revoked?: Revocation;
}
export interface Revocation { fpr: string; at: number; reason: number; text: string }
export const idOf = (fpr: string) => fpr.slice(-16);
export const spaced = (fpr: string) => fpr.match(/.{4}/g)!.map((part, i) => part + (i === 4 ? '  ' : i === 9 ? '' : ' ')).join('');
export const day = (ctx: Ctx, at: number) => formatDate(ctx.m, ctx.sh, at, '%Y-%m-%d');

// Text as what looks like binary data, and back. `tag` is the first byte a real file of its kind would have.
const TAGS = { public: '\u0098', secret: '\u0094', message: '\u0084', symmetric: '\u008c', signature: '\u0088', signed: '\u0090', revocation: '\u0089', ring: '\u0000\u0000\u0000 \u0001\u0001\u0000\u0002KBXf', trust: '\u0001gpg\u0003\u0003\u0001\u0005\u0001' } as const;
export type Tag = keyof typeof TAGS;
const MARK = 'practice';
const encode = (tag: Tag, value: unknown) => { const body = scramble(MARK + bin(JSON.stringify(value)), 'encoded, not encrypted'); return TAGS[tag] + body; };
function decode(data: string): { tag: Tag; value: unknown } | null {
  for (const tag of Object.keys(TAGS) as Tag[]) {
    if (!data.startsWith(TAGS[tag])) continue;
    const text = scramble(data.slice(TAGS[tag].length), 'encoded, not encrypted');
    if (text.startsWith(MARK)) try { return { tag, value: JSON.parse(unbin(text.slice(MARK.length))) as unknown }; } catch { return null; }
  }
  return null;
}
function crc24(data: string): string {
  let n = 0xb704ce;
  for (let i = 0; i < data.length; i++) { n ^= data.charCodeAt(i) << 16; for (let k = 0; k < 8; k++) { n <<= 1; if (n & 0x1000000) n ^= 0x1864cfb; } }
  return b64(String.fromCharCode((n >> 16) & 255, (n >> 8) & 255, n & 255));
}
const LABELS: Partial<Record<Tag, string>> = { public: 'PUBLIC KEY BLOCK', secret: 'PRIVATE KEY BLOCK', message: 'MESSAGE', symmetric: 'MESSAGE', signed: 'MESSAGE', signature: 'SIGNATURE', revocation: 'PUBLIC KEY BLOCK' };
export function wrap(tag: Tag, value: unknown, armor: boolean): string {
  const data = encode(tag, value);
  return armor ? `-----BEGIN PGP ${LABELS[tag]}-----\n${tag === 'revocation' ? 'Comment: This is a revocation certificate\n' : ''}\n${b64(data).replace(/.{64}(?=.)/g, '$&\n')}\n=${crc24(data)}\n-----END PGP ${LABELS[tag]}-----\n` : unbin(data);
}
// What an armoured block holds; the made-up ones of the package repositories hold none, and give their own words.
export function bytesIn(block: string): string { const hit = /^(?:\w+: .*\n)*\n([A-Za-z0-9+/=\s]+?)\n=[A-Za-z0-9+/]{4}\s*$/.exec(block), raw = hit && unb64(hit[1]); return unbin(raw || `\u0099\u0002\r\u0004${bin(block.trim())}`); }
export interface Signature { fpr: string; algo: string; uid: string; at: number; digest: string; issuer?: string }
export interface Message { to: { id: string; algo: string }[]; lock?: { salt: string; check: string }; data: string; name: string; sig?: Signature }
export type Packet = { tag: 'public' | 'secret'; value: Key[] } | { tag: 'message' | 'symmetric' | 'signed'; value: Message } | { tag: 'revocation'; value: Revocation } | { tag: 'signature'; value: Signature; text?: string };
export const digestOf = (text: string) => sha256(bin(text));
// What a clear-signed text's lines count as: the space at their ends does not.
export const plainLines = (text: string) => text.replace(/\n$/, '').split('\n').map(line => line.replace(/[ \t\r]+$/, '')).join('\n');
// Reads a file of OpenPGP data, armoured or not. 'broken': it was one, but its text has been changed.
export function open(data: string): Packet | 'broken' | null {
  const clear = /^-----BEGIN PGP SIGNED MESSAGE-----\n(?:\w+: .*\n)*\n([\s\S]*?)\n(-----BEGIN PGP SIGNATURE-----[\s\S]*)/m.exec(data);
  if (clear) { const sig = open(clear[2]); return sig && sig !== 'broken' && sig.tag === 'signature' ? { ...sig, text: `${clear[1].replace(/^- /gm, '')}\n` } : sig === 'broken' ? sig : null; }
  const armored = /(?<!:)-----BEGIN PGP [A-Z ]+-----\n(?:\w+: .*\n)*\n([A-Za-z0-9+/=\s]*?)\n=([A-Za-z0-9+/]{4})\s*\n-----END PGP/.exec(data);
  const raw = armored ? unb64(armored[1]) : bin(data);
  if (raw === null) return 'broken';
  if (armored && crc24(raw) !== armored[2]) return 'broken';
  return decode(raw) as Packet | null;
}

// The keyring: files in ~/.gnupg, so that moving or removing them counts.
interface Trust { owner: Record<string, number>; stale: boolean }
export interface Ring { ctx: Ctx; dir: string; keys: Key[]; trust: Trust | null; quiet: boolean }
const uidOf = (ctx: Ctx) => ctx.sh.cred.uid;
export function openRing(ctx: Ctx, dir: string, quiet = false): Ring | null {
  const { m, sh } = ctx, { cred } = sh;
  if (!m.fs.has(dir, cred, sh.cwd)) {
    try { m.fs.mkdir(dir, 0o700, cred, sh.cwd); } catch (error) { ctx.err(`gpg: Fatal: can't create directory '${dir}': ${(error as Error).message}\n`); return null; }
    if (!quiet) ctx.err(`gpg: directory '${dir}' created\n`);
  }
  const node = m.fs.has(dir)!;
  if (node.uid !== uidOf(ctx)) ctx.err(`gpg: WARNING: unsafe ownership on homedir '${dir}'\n`); else if (node.mode & 0o077) ctx.err(`gpg: WARNING: unsafe permissions on homedir '${dir}'\n`);
  const path = `${dir}/pubring.kbx`;
  try {
    if (!m.fs.has(path, cred)) { m.fs.write(path, unbin(encode('ring', [])), cred, '/', { mode: 0o600 }); if (!quiet) ctx.err(`gpg: keybox '${path}' created\n`); }
    const trust = m.fs.has(`${dir}/trustdb.gpg`, cred) ? decode(bin(m.fs.read(`${dir}/trustdb.gpg`, cred)))?.value as Trust | undefined ?? null : null;
    return { ctx, dir, keys: (decode(bin(m.fs.read(path, cred)))?.value as Key[] | undefined) ?? [], trust, quiet };
  } catch (error) { ctx.err(`gpg: keyblock resource '${path}': ${(error as Error).message}\n`); return null; }
}
export function saveKeys(ring: Ring) {
  const { ctx, dir } = ring, { m, sh } = ctx, path = `${dir}/pubring.kbx`;
  m.fs.write(`${path}~`, m.fs.read(path, sh.cred), sh.cred, '/', { mode: 0o600 });
  m.fs.write(path, unbin(encode('ring', ring.keys)), sh.cred, '/', { mode: 0o600 });
}
// Who is trusted, made when it is first asked for.
export function trustOf(ring: Ring): Trust {
  if (!ring.trust) { ring.trust = { owner: {}, stale: false }; saveTrust(ring); if (!ring.quiet) ring.ctx.err(`gpg: ${ring.dir}/trustdb.gpg: trustdb created\n`); }
  return ring.trust;
}
export const saveTrust = (ring: Ring) => { if (ring.trust) ring.ctx.m.fs.write(`${ring.dir}/trustdb.gpg`, unbin(encode('trust', ring.trust)), ring.ctx.sh.cred, '/', { mode: 0o600 }); };
export const LEVELS = ['', 'undefined', 'never', 'marginal', 'full', 'ultimate'];
export type Validity = 'ultimate' | 'full' | 'unknown' | 'expired' | 'revoked';
export function validity(ring: Ring, key: Key): Validity {
  if (key.revoked) return 'revoked';
  if (key.expires !== undefined && key.expires <= ring.ctx.m.now()) return 'expired';
  const owner = trustOf(ring).owner, sure = ring.keys.filter(other => owner[other.fpr] === 5);
  if (sure.includes(key)) return 'ultimate';
  // A key is good when one that is trusted without question has signed it, or one so signed whose owner is trusted fully.
  const signed = (one: Key, by: Key[]) => one.sigs.some(sig => by.some(other => other.fpr === sig.by));
  const second = ring.keys.filter(other => owner[other.fpr] === 4 && signed(other, sure));
  return signed(key, [...sure, ...second]) ? 'full' : 'unknown';
}
export const VALID: Record<Validity, string> = { ultimate: '[ultimate]', full: '[  full  ]', unknown: '[ unknown]', expired: '[ expired]', revoked: '[ revoked]' };
// After a change of keys or trust the next command that needs them looks through all again, and says so.
export function checkTrust(ring: Ring, plain = false) {
  const trust = trustOf(ring), { ctx } = ring;
  if (!trust.stale) return;
  trust.stale = false; saveTrust(ring);
  if (ring.quiet) return;
  const sure = ring.keys.filter(key => trust.owner[key.fpr] === 5), next = ring.keys.filter(key => !sure.includes(key) && key.sigs.some(sig => sure.some(other => other.fpr === sig.by)));
  if (!sure.length) { ctx.err('gpg: no ultimately trusted keys found\n'); return; }
  const count = (list: Key[], ...levels: (number | undefined)[]) => list.filter(key => levels.includes(trust.owner[key.fpr])).length;
  const line = (depth: number, list: Key[], signed: number) => ctx.err(`gpg: depth: ${depth}  valid: ${String(list.length).padStart(3)}  signed: ${String(signed).padStart(3)}  trust: ${count(list, undefined, 0)}-, ${count(list, 1)}q, ${count(list, 2)}n, ${count(list, 3)}m, ${count(list, 4)}f, ${count(list, 5)}u\n`);
  ctx.err(`${plain ? '' : 'gpg: checking the trustdb\n'}gpg: marginals needed: 3  completes needed: 1  trust model: pgp\n`);
  line(0, sure, next.length);
  if (next.length) line(1, next, 0);
  const ends = [...sure, ...next].flatMap(key => key.expires ?? []);
  if (ends.length) ctx.err(`gpg: next trustdb check due at ${day(ctx, Math.min(...ends))}\n`);
}
// The key someone means by a fingerprint, an ID, an address or part of a name.
export function find(ring: Ring, what: string): Key[] {
  const hex = what.replace(/^0x|\s/gi, '').toUpperCase();
  if (/^[0-9A-F]{8,40}$/.test(hex)) { const hits = ring.keys.filter(key => key.fpr.endsWith(hex) || key.sub?.fpr.endsWith(hex)); if (hits.length || hex.length > 16) return hits; }
  const text = what.toLowerCase();
  if (/^<.*>$/.test(text)) return ring.keys.filter(key => key.uid.toLowerCase().endsWith(text));
  if (text.startsWith('=')) return ring.keys.filter(key => key.uid === what.slice(1));
  return ring.keys.filter(key => key.uid.toLowerCase().includes(text));
}

// Secret keys: a file each in private-keys-v1.d, with the pass phrase's digest in place of a locked key.
const fileOf = (ring: Ring, grip: string) => `${ring.dir}/private-keys-v1.d/${grip}.key`;
export const hasSecret = (ring: Ring, key: Key) => ring.ctx.m.fs.has(fileOf(ring, key.grip), ring.ctx.sh.cred) !== null;
export const hasSubSecret = (ring: Ring, key: Key) => key.sub !== undefined && ring.ctx.m.fs.has(fileOf(ring, key.sub.grip), ring.ctx.sh.cred) !== null;
export const check = (salt: string, phrase: string) => sha256(salt + bin(phrase)).toUpperCase();
export function saveSecret(ring: Ring, key: Key, phrase: string) {
  const { m, sh } = ring.ctx, random = m.world.random.bind(m.world), hex = (n: number) => [...randomBytes(random, n)].map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('').toUpperCase();
  const dir = `${ring.dir}/private-keys-v1.d`;
  if (!m.fs.has(dir, sh.cred)) m.fs.mkdir(dir, 0o700, sh.cred);
  for (const { algo, grip } of [key, ...(key.sub ? [key.sub] : [])]) {
    const salt = hex(8), inner = algo.startsWith('rsa') ? `rsa (n #00${hex(16)}#)(e #010001#)` : `ecc (curve ${algo === 'cv25519' ? 'Curve25519' : 'Ed25519'})(q #40${hex(32)}#)`;
    const body = phrase ? `(protected-private-key (${inner}(protected openpgp-s2k3-ocb-aes ((sha1 #${salt}# "24743936")#${hex(12)}#)#${check(salt, phrase)}#)))` : `(private-key (${inner}(d #${hex(32)}#)))`;
    m.fs.write(`${dir}/${grip}.key`, `Created: ${formatDate(m, { env: () => 'UTC' }, m.now(), '%Y%m%dT%H%M%S')}\nKey: ${body.replace(/.{1,64}/g, '$&\n ').trimEnd()}\n`, sh.cred, '/', { mode: 0o600 });
  }
}
export function dropSecret(ring: Ring, key: Key) { const { m, sh } = ring.ctx; for (const grip of [key.grip, key.sub?.grip]) if (grip && m.fs.has(fileOf(ring, grip), sh.cred)) m.fs.unlink(fileOf(ring, grip), sh.cred); }
export const secretText = (ring: Ring, grip: string) => ring.ctx.m.text(fileOf(ring, grip));
const locked = (ring: Ring, grip: string) => { const m = /#([0-9A-F]{16})# "24743936"\)#[0-9A-F]+#\)#([0-9A-F]{64})#/.exec(secretText(ring, grip).replace(/\n /g, '')); return m ? { salt: m[1], check: m[2] } : null; };

// gpg-agent keeps a pass phrase for ten minutes after it was last used.
interface Agent { uid: number; pid: number; kept: Record<string, number> }
export const agents = (m: Machine) => m.part('gpg-agents', () => ({ list: [] as Agent[] }));
export function agent(ring: Ring): Agent {
  const { m, sh } = ring.ctx, state = agents(m), uid = uidOf(ring.ctx), old = state.list.find(one => one.uid === uid && m.procs.has(one.pid));
  if (old) return old;
  const own = `/run/user/${uid}`, dir = m.fs.has(own, sh.cred) ? `${own}/gnupg` : ring.dir;
  if (dir !== ring.dir && !m.fs.has(dir)) m.fs.mkdir(dir, 0o700, sh.cred);
  for (const name of ['', '.browser', '.extra', '.ssh']) if (!m.fs.has(`${dir}/S.gpg-agent${name}`)) { m.fs.write(`${dir}/S.gpg-agent${name}`, '', sh.cred, '/', { mode: 0o700 }); m.fs.has(`${dir}/S.gpg-agent${name}`, ROOT)!.type = 's'; }
  if (!m.fs.has(`${ring.dir}/private-keys-v1.d`, sh.cred)) m.fs.mkdir(`${ring.dir}/private-keys-v1.d`, 0o700, sh.cred);
  const made: Agent = { uid, pid: m.spawn({ args: `gpg-agent --homedir ${ring.dir} --use-standard-socket --daemon`, comm: 'gpg-agent', uid, stat: 'Ss', rss: 3500, vsz: 82000 }).pid, kept: {} };
  state.list = [...state.list.filter(one => one.uid !== uid), made];
  return made;
}
export interface Ask { batch: boolean; phrase?: string; loopback: boolean }
// Asks for a pass phrase in pinentry's box, or on the line with --pinentry-mode loopback. null: cancelled.
export async function askPhrase(ctx: Ctx, ask: Ask, text: string[], trouble = ''): Promise<string | null> {
  if (ask.phrase !== undefined) return ask.phrase;
  if (ask.batch && ask.loopback) return null;
  if (ask.loopback) { const typed = await ctx.sh.host.ask('Enter passphrase: ', { secret: true }); return typed; }
  const box = new Pinentry(text, trouble);
  await ctx.sh.host.screen(box);
  return box.answer;
}
// The key's pass phrase, unless it has none or the agent still has it. false: it could not be had.
export async function unlockKey(ring: Ring, key: Key, ask: Ask, sub = false): Promise<true | 'Bad passphrase' | 'Operation cancelled'> {
  const { ctx } = ring, part = sub && key.sub ? key.sub : key, lock = locked(ring, part.grip), keeper = agent(ring);
  if (!lock) return true;
  if ((keeper.kept[part.grip] ?? 0) > ctx.m.now()) { keeper.kept[part.grip] = ctx.m.now() + 600_000; return true; }
  const what = ['Please enter the passphrase to unlock the OpenPGP secret key:', `"${key.uid}"`, `${/^rsa/.test(part.algo) ? `${part.algo.slice(3)}-bit RSA` : part.algo === 'cv25519' ? '256-bit ECDH' : '256-bit EDDSA'} key, ID ${idOf(part.fpr)},`, `created ${day(ctx, key.at)}${sub ? ` (main key ID ${idOf(key.fpr)})` : ''}.`, ''];
  for (let i = 1; i <= 3; i++) {
    const typed = await askPhrase(ctx, ask, what, i > 1 ? `Bad Passphrase (try ${i} of 3)` : '');
    if (typed === null) return 'Operation cancelled';
    if (check(lock.salt, typed) === lock.check) { keeper.kept[part.grip] = ctx.m.now() + 600_000; return true; }
    if (ask.phrase !== undefined || ask.loopback) break;
  }
  return 'Bad passphrase';
}

// pinentry-curses: a box in the middle of the terminal.
export class Pinentry implements Screen {
  done = false; answer: string | null = null;
  text: string[]; trouble: string; typed = ''; at: 0 | 1 | 2 = 0;
  // A question without a field: the two buttons' words; the first gives ''.
  buttons: [string, string]; field: boolean;
  constructor(text: string[], trouble = '', { buttons = ['<OK>', '<Cancel>'] as [string, string], field = true } = {}) { this.text = text; this.trouble = trouble; this.buttons = buttons; this.field = field; if (!field) this.at = 1; }
  key(key: string) {
    const next = () => { this.at = this.at === 2 ? (this.field ? 0 : 1) : (this.at + 1) as 1 | 2; };
    if (key === 'Esc' || key === 'C-c' || (key === 'Enter' && this.at === 2)) { this.done = true; this.answer = null; }
    else if (key === 'Enter') { this.done = true; this.answer = this.typed; }
    else if (key === 'Tab' || key === 'Down' || (key === 'Right' && this.at === 1)) next();
    else if (key === 'Up' || key === 'Left') this.at = this.at === 0 ? 2 : this.at === 2 ? 1 : this.field ? 0 : 2;
    else if (this.at === 0) { if (key === 'Backspace') this.typed = [...this.typed].slice(0, -1).join(''); else if (key === 'C-u') this.typed = ''; else if (key === 'Space') this.typed += ' '; else if ([...key].length === 1) this.typed += key; }
  }
  view(rows: number, cols: number): { lines: string[]; cursor?: [number, number] } {
    const width = Math.max(53, ...this.text.map(line => line.length + 1), this.trouble.length + 1), blank = '─'.repeat(width + 1), inside = (text: string) => `│ ${text.padEnd(width)}│`;
    const line = 'Passphrase: ', stars = '*'.repeat(Math.min(this.typed.length, width - line.length - 1)), body = [...this.text.map(inside), ...(this.trouble ? [inside(this.trouble), inside('')] : [])];
    const mark = (n: 1 | 2) => this.at === n ? `\u001b[7m${this.buttons[n - 1]}\u001b[0m` : this.buttons[n - 1];
    const left = this.field ? 7 : 1, gap = width - left - this.buttons[0].length - this.buttons[1].length - (this.field ? 5 : 1);
    const fieldAt = body.length + 1;
    if (this.field) body.push(inside(`${line}${stars.padEnd(width - line.length - 1, '_')} `), inside(''));
    body.push(`│ ${' '.repeat(left)}${mark(1)}${' '.repeat(gap)}${mark(2)}${' '.repeat(width - left - gap - this.buttons[0].length - this.buttons[1].length)}│`);
    const box = [`┌${blank}┐`, ...body, `└${blank}┘`], top = Math.max(0, Math.floor((rows - box.length) / 2)), side = Math.max(0, Math.floor((cols - width - 3) / 2));
    const lines = Array.from({ length: rows }, (_, i) => box[i - top] === undefined ? '' : ' '.repeat(side) + box[i - top]);
    return { lines, ...(this.field && this.at === 0 && { cursor: [top + fieldAt, side + 2 + line.length + stars.length] as [number, number] }) };
  }
}
