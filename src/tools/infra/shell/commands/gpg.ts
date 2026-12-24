// gpg (GnuPG 2.4), gpgconf and, in ./openssl.ts, a little of openssl. They imitate the commands' questions, messages and files between
// the practice computers and contain no real cryptography: an "encrypted" file holds its text in an encoded form that only looks like
// OpenPGP (see ./gpg-lib.ts). Nothing made here protects anything.
import { FsError } from '../vfs.ts';
import { programs, type Ctx } from '../shell.ts';
import { formatDate } from '../zone.ts';
import { bytesIn, agent, agents, askPhrase, check, checkTrust, day, digestOf, dropSecret, find, hasSecret, hasSubSecret, idOf, LEVELS, open, openRing, Pinentry, plainLines, saveKeys, saveSecret, saveTrust, secretText, spaced, trustOf, unlockKey, VALID, validity, wrap, type Ask, type Key, type Message, type Revocation, type Ring, type Signature } from './gpg-lib.ts';
import './openssl.ts';
import { randomBytes, scramble } from './ssh-lib.ts';
import { bin, unbin } from './text-lib.ts';

// AlmaLinux has an older one, which makes RSA keys that end after two years.
const old = (ctx: Ctx) => ctx.m.distro === 'rhel';
const HEAD = (ctx: Ctx) => `gpg (GnuPG) ${old(ctx) ? '2.3.3; Copyright (C) 2021 Free Software Foundation, Inc.' : '2.4.4; Copyright (C) 2024 g10 Code GmbH'}\nThis is free software: you are free to change and redistribute it.\nThere is NO WARRANTY, to the extent permitted by law.\n\n`;
const VERSION = (ctx: Ctx, home: string) => `gpg (GnuPG) ${old(ctx) ? '2.3.3\nlibgcrypt 1.10.0-unknown\nCopyright (C) 2021 Free Software Foundation, Inc.' : '2.4.4\nlibgcrypt 1.10.3\nCopyright (C) 2024 g10 Code GmbH'}
License GNU GPL-3.0-or-later <https://gnu.org/licenses/gpl.html>
This is free software: you are free to change and redistribute it.
There is NO WARRANTY, to the extent permitted by law.

Home: ${home}
Supported algorithms:
Pubkey: RSA, ELG, DSA, ECDH, ECDSA, EDDSA
Cipher: IDEA, 3DES, CAST5, BLOWFISH, AES, AES192, AES256, TWOFISH,
        CAMELLIA128, CAMELLIA192, CAMELLIA256
${old(ctx) ? 'AEAD: EAX, OCB\n' : ''}Hash: SHA1, RIPEMD160, SHA256, SHA384, SHA512, SHA224
Compression: Uncompressed, ZIP, ZLIB, BZIP2
`;
const HELP = `
Syntax: gpg [options] [files]
Sign, check, encrypt or decrypt
Default operation depends on the input data

Commands:
 
 -s, --sign                         make a signature
     --clear-sign                   make a clear text signature
 -b, --detach-sign                  make a detached signature
 -e, --encrypt                      encrypt data
 -c, --symmetric                    encryption only with symmetric cipher
 -d, --decrypt                      decrypt data (default)
     --verify                       verify a signature
 -k, --list-keys                    list keys
     --list-signatures              list keys and signatures
     --check-signatures             list and check key signatures
     --fingerprint                  list keys and fingerprints
 -K, --list-secret-keys             list secret keys
     --generate-key                 generate a new key pair
     --quick-generate-key           quickly generate a new key pair
     --full-generate-key            full featured key pair generation
     --delete-keys                  remove keys from the public keyring
     --delete-secret-keys           remove keys from the secret keyring
     --quick-sign-key               quickly sign a key
     --sign-key                     sign a key
     --edit-key                     sign or edit a key
     --export                       export keys
     --import                       import/merge keys

Options:
 -a, --armor                        create ascii armored output
 -o, --output FILE                  write output to FILE
 -r, --recipient USER-ID            encrypt for USER-ID
 -u, --local-user USER-ID           use USER-ID to sign or decrypt
 -q, --quiet                        be somewhat more quiet

（練習用の環境で使えるものだけを並べています）

Examples:

 -se -r Bob [file]          sign and encrypt for user Bob
 --clear-sign [file]        make a clear text signature
 --detach-sign [file]       make a detached signature
 --list-keys [names]        show keys
 --fingerprint [names]      show fingerprints

Please report bugs to <https://bugs.gnupg.org>.
`;
// Long names: commands (what they do), options that take a value, options that do not, and real ones this imitation lacks.
const COMMANDS: Record<string, string> = { dearmor: 'dearmor', dearmour: 'dearmor', sign: 's', 'clear-sign': 'clear', clearsign: 'clear', 'detach-sign': 'b', encrypt: 'e', symmetric: 'c', decrypt: 'd', verify: 'verify', 'list-keys': 'k', 'list-public-keys': 'k', 'list-signatures': 'sigs', 'list-sigs': 'sigs', 'check-signatures': 'checksigs', 'check-sigs': 'checksigs', fingerprint: 'fpr', 'list-secret-keys': 'K', 'generate-key': 'gen', 'gen-key': 'gen', 'quick-generate-key': 'quick', 'quick-gen-key': 'quick', 'full-generate-key': 'full', 'full-gen-key': 'full', 'delete-keys': 'delete', 'delete-key': 'delete', 'delete-secret-keys': 'deletesecret', 'delete-secret-key': 'deletesecret', 'delete-secret-and-public-key': 'deleteboth', 'sign-key': 'signkey', 'quick-sign-key': 'quicksign', 'edit-key': 'edit', export: 'export', 'export-secret-keys': 'exportsecret', 'lsign-key': 'lsignkey', 'quick-lsign-key': 'quicklsign', 'generate-revocation': 'revoke', 'gen-revoke': 'revoke', import: 'import', 'fast-import': 'import', 'show-keys': 'show', 'receive-keys': 'recv', 'recv-keys': 'recv', 'send-keys': 'send', 'search-keys': 'search', 'export-ownertrust': 'ownertrust', 'check-trustdb': 'trustdb', 'update-trustdb': 'trustdb', version: 'version', help: 'help' };
const VALUES: Record<string, string> = { recipient: 'r', 'local-user': 'u', output: 'o', passphrase: 'phrase', 'passphrase-file': 'phrasefile', 'passphrase-fd': 'phrasefd', 'pinentry-mode': 'mode', homedir: 'home', 'keyid-format': 'format', 'default-key': 'u', keyserver: 'server', 'trust-model': 'model', 'digest-algo': '', 'cipher-algo': '', 'personal-digest-preferences': '', 'compress-algo': '', 's2k-digest-algo': '', 's2k-cipher-algo': '' };
const FLAGS: Record<string, string> = { armor: 'a', armour: 'a', batch: 'batch', yes: 'yes', no: 'no', quiet: 'q', verbose: 'v', 'no-tty': '', expert: '', textmode: '', 'with-fingerprint': 'withfpr', 'always-trust': 'always', 'no-options': '', 'no-greeting': 'nogreeting', 'with-colons': 'colons' };
const MISSING = ['quick-add-uid', 'quick-revoke-uid', 'quick-set-expire', 'quick-revoke-sig', 'change-passphrase', 'passwd', 'refresh-keys', 'import-ownertrust', 'list-packets', 'print-md', 'edit-card', 'card-status', 'status-fd', 'export-options', 'import-options', 'export-secret-subkeys', 'locate-keys', 'default-recipient', 'default-recipient-self', 'hidden-recipient', 'encrypt-to', 'multifile', 'encrypt-files', 'decrypt-files', 'verify-files', 'store', 'options', 'dry-run', 'interactive', 'output-dir', 'list-options', 'verify-options', 'keyring', 'no-default-keyring', 'server', 'log-file'];
interface Asked { on: Set<string>; values: [string, string][]; rest: string[] }
function parse(ctx: Ctx, args: string[]): Asked | number {
  const on = new Set<string>(), values: [string, string][] = [], rest: string[] = [], letters = 'sbecdkKaqv', takes = 'ruo';
  const wrong = (text: string) => { ctx.err(`gpg: ${text}\n`); return 2; }, none = (option: string) => { ctx.err(`gpg: ${option}: このオプションは練習用の環境では使えません\n`); return 2; };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') { rest.push(...args.slice(i + 1)); break; }
    if (arg.startsWith('--')) {
      const eq = arg.indexOf('='), name = arg.slice(2, eq < 0 ? undefined : eq), all = [...Object.keys(COMMANDS), ...Object.keys(VALUES), ...Object.keys(FLAGS), ...MISSING];
      const hits = all.includes(name) ? [name] : all.filter(other => other.startsWith(name)), of = (one: string) => COMMANDS[one] ?? VALUES[one] ?? FLAGS[one] ?? one;
      if (!hits.length) return wrong(`invalid option "${arg}"`);
      if (new Set(hits.map(of)).size > 1) return wrong(`option "${arg}" is ambiguous`);
      const [hit] = hits;
      if (MISSING.includes(hit)) return none(`--${hit}`);
      if (hit in VALUES) { const value = eq >= 0 ? arg.slice(eq + 1) : args[++i]; if (value === undefined) return wrong(`missing argument for option "${arg}"`); if (VALUES[hit]) values.push([VALUES[hit], value]); continue; }
      const key = of(hit);
      if (key) on.add(hit in COMMANDS ? `!${key}` : key);
      continue;
    }
    if (arg.length < 2 || arg[0] !== '-') { rest.push(arg); continue; }
    if (arg === '-h' || arg === '-?') { on.add('!help'); continue; }
    for (let j = 1; j < arg.length; j++) {
      const c = arg[j];
      if (takes.includes(c)) { const value = arg.slice(j + 1) || args[++i]; if (value === undefined) return wrong(`missing argument for option "-${c}"`); values.push([c, value]); break; }
      if ('tnizN'.includes(c)) return none(`-${c}`);
      if (!letters.includes(c)) return wrong(`invalid option "-${c}"`);
      on.add('aqv'.includes(c) ? c : `!${c}`);
    }
  }
  return { on, values, rest };
}
const why = (error: unknown) => { if (error instanceof FsError) return error.message; throw error; };

// Everything one call of gpg goes by.
interface Job extends Asked { ctx: Ctx; ring: Ring; ask: Ask; get(key: string): string | undefined; armor: boolean; quiet: boolean; always: boolean; batch: boolean }
const say = (job: { ctx: Ctx; quiet?: boolean }, text: string) => job.ctx.err(`gpg: ${text}\n`);
async function question(job: Job, prompt: string): Promise<string | null> {
  if (job.batch) return null;
  return job.ctx.sh.host.ask(prompt);
}
const agreed = async (job: Job, prompt: string) => job.on.has('yes') || /^y(es)?$/i.test((await question(job, prompt) ?? '').trim());

async function gpg(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, given = parse(ctx, args);
  if (typeof given === 'number') return given;
  const { on, values, rest } = given, get = (key: string) => values.findLast(([k]) => k === key)?.[1];
  const home = (sh.env('HOME') ?? m.user(sh.cred.uid)?.home ?? '/').replace(/\/$/, ''), dir = sh.path((get('home') ?? sh.env('GNUPGHOME') ?? `${home}/.gnupg`).replace(/^~/, home));
  if (on.has('!version') || on.has('!help')) { ctx.out(VERSION(ctx, dir) + (on.has('!help') ? HELP : '')); return 0; }
  const commands = [...on].filter(key => key.startsWith('!')).map(key => key.slice(1)), set = new Set(commands);
  // -s with -e or -c, and --fingerprint with a list, go together.
  const pair = commands.length === 2 && ((set.has('s') && (set.has('e') || set.has('c'))) || (set.has('fpr') && (set.has('k') || set.has('K'))) || (set.has('e') && set.has('c')) || (set.has('s') && set.has('b')));
  if (commands.length > 1 && !pair) { ctx.err('gpg: conflicting commands\n'); return 2; }
  let phrase = get('phrase');
  if (get('phrasefile') !== undefined) { try { phrase = m.fs.read(get('phrasefile')!, sh.cred, sh.cwd).split('\n')[0]; } catch (error) { ctx.err(`gpg: can't open '${get('phrasefile')}': ${why(error)}\n`); return 2; } }
  if (get('phrasefd') !== undefined) phrase = (await ctx.in.readLine()) ?? '';
  const mode = get('mode');
  if (mode !== undefined && !['loopback', 'ask', 'default', 'cancel', 'error'].includes(mode)) { ctx.err(`gpg: invalid pinentry mode '${mode}'\n`); return 2; }
  const talks = ['gen', 'full', 'edit', 'delete', 'deletesecret', 'deleteboth'].some(key => set.has(key));
  if (talks && !on.has('batch')) ctx.out(HEAD(ctx));
  if (set.has('dearmor')) return dearmor({ ...given, ctx, get, quiet: on.has('q'), batch: on.has('batch') }, rest[0]);
  const ring = openRing(ctx, dir, on.has('q'));
  if (!ring) return 2;
  // A pass phrase on the command line counts only with --batch or loopback.
  const batch = on.has('batch'), job: Job = { ...given, ctx, ring, get, batch, armor: on.has('a'), quiet: on.has('q'), always: on.has('always') || get('model') === 'always', ask: { batch, loopback: mode === 'loopback', ...(phrase !== undefined && (batch || mode === 'loopback') && { phrase }) } };
  const usage = (text: string) => { ctx.err(`usage: gpg [options] ${text}\n`); return 2; };
  const has = (key: string) => set.has(key);
  if (!commands.length) return guess(job);
  if (has('e') || has('c')) return encrypt(job, rest[0], { sign: has('s'), symmetric: has('c') });
  if (has('clear')) return clearSign(job, rest[0]);
  if (has('b')) return detach(job, rest[0]);
  if (has('s')) return signWhole(job, rest[0]);
  if (has('d')) return rest.length > 1 ? usage('--decrypt [filename]') : decrypt(job, rest[0]);
  if (has('verify')) return verify(job, rest);
  if ((has('k') || has('K') || has('fpr')) && on.has('colons')) return colons(job, rest, has('K'));
  if (has('k') || has('K') || has('fpr')) return list(job, rest, { secret: has('K'), prints: has('fpr') || on.has('withfpr') });
  if (has('sigs') || has('checksigs')) return list(job, rest, { sigs: has('checksigs') ? 'check' : 'list' });
  if (has('gen') || has('full')) return batch ? (ctx.err('gpg: 設定をファイルから読む --batch --gen-key は練習用の環境では使えません。--quick-gen-key を使ってください\n'), 2) : generate(job, has('full'));
  if (has('quick')) return rest.length && rest.length < 5 ? quick(job, rest) : usage('--quick-generate-key USER-ID [ALGO [USAGE [EXPIRE]]]');
  if (has('delete') || has('deletesecret') || has('deleteboth')) return remove(job, rest, has('deletesecret') ? 'secret' : has('deleteboth') ? 'both' : 'public');
  if (has('export') || has('exportsecret')) return exportKeys(job, rest, has('exportsecret'));
  if (has('import')) return importKeys(job, rest);
  if (has('show')) return showFile(job, rest[0]);
  if (has('signkey')) return rest.length ? edit(job, rest[0], ['sign', 'save']) : usage('--sign-key user-id');
  if (has('lsignkey')) return rest.length ? edit(job, rest[0], ['lsign', 'save']) : usage('--lsign-key user-id');
  if (has('quicksign') || has('quicklsign')) return quickSign(job, rest, has('quicklsign'));
  if (has('revoke')) return rest.length === 1 ? revoke(job, rest[0]) : usage('--generate-revocation user-id');
  if (has('edit')) return rest.length ? edit(job, rest[0], rest.slice(1)) : usage('--edit-key user-id [commands]');
  if (has('trustdb')) { trustOf(ring).stale = true; checkTrust(ring); return 0; }
  if (has('ownertrust')) {
    ctx.out(`# List of assigned trustvalues, created ${formatDate(m, sh, m.now(), '%a %b %e %H:%M:%S %Y %Z')}\n# (Use "gpg --import-ownertrust" to restore them)\n`);
    for (const [fpr, level] of Object.entries(trustOf(ring).owner)) ctx.out(`${fpr}:${level + 1}:\n`);
    return 0;
  }
  // No key server can be reached from here.
  for (const id of has('search') ? [] : rest) if (!/^(0x)?([0-9a-f]{8}|[0-9a-f]{16}|[0-9a-f]{40})$/i.test(id.replace(/\s/g, ''))) { say(job, `"${id}" not a key ID: skipping`); if (rest.length === 1) return 0; }
  say(job, `keyserver ${has('search') ? 'search' : has('send') ? 'send' : 'receive'} failed: No keyserver available`);
  return 2;
}

// Files
type Plain = Omit<Job, 'ring' | 'ask' | 'armor' | 'always'>;
// An armoured file as the bytes that it stands for.
async function dearmor(job: Plain, name: string | undefined): Promise<number> {
  const text = await read(job, name), block = text === null ? null : /-----BEGIN PGP [A-Z ]+-----\n([\s\S]*?)-----END PGP/.exec(text)?.[1];
  if (text === null) return 2;
  if (!block) { say(job, 'no valid OpenPGP data found.'); say(job, 'dearmoring failed: Unknown system error'); return 2; }
  const into = await target(job, null);
  if (into === null) { say(job, 'dearmoring failed: File exists'); return 2; }
  return put(job, into, bytesIn(block)) === null ? 0 : 2;
}
async function read(job: Pick<Job, 'ctx' | 'quiet'>, name: string | undefined): Promise<string | null> {
  const { ctx } = job;
  if (name === undefined || name === '-') return ctx.in.all();
  try { return ctx.m.fs.read(name, ctx.sh.cred, ctx.sh.cwd); } catch (error) { say(job, `can't open '${name}': ${why(error)}`); return null; }
}
// Where the result goes: -o, the usual name, or the output when it came from the input. null: given up.
async function target(job: Plain, usual: string | null): Promise<string | '-' | null> {
  const { ctx } = job;
  let name = job.get('o') ?? usual ?? '-';
  while (name !== '-') {
    if (!ctx.m.fs.has(name, ctx.sh.cred, ctx.sh.cwd) || job.on.has('yes')) return name;
    if (job.batch || job.on.has('no')) return null;
    if (/^y(es)?$/i.test((await ctx.sh.host.ask(`File '${name}' exists. Overwrite? (y/N) `) ?? '').trim())) return name;
    const other = await ctx.sh.host.ask('Enter new filename: ');
    if (!other?.trim()) return null;
    name = other.trim();
  }
  return name;
}
function put(job: Pick<Job, 'ctx' | 'quiet'>, name: string, data: string): string | null {
  const { ctx } = job;
  if (name === '-') { ctx.out(data); return null; }
  try { ctx.m.fs.write(name, data, ctx.sh.cred, ctx.sh.cwd, { mode: 0o666 & ~ctx.sh.umask }); return null; } catch (error) { say(job, `can't create '${name}': ${why(error)}`); return why(error); }
}
const FAILED = 'File exists';

// Signing
function signer(job: Job): Key | 'revoked' | null {
  const { ring } = job, wanted = job.values.filter(([key]) => key === 'u').map(([, value]) => value);
  if (!wanted.length) { const own = ring.keys.find(key => hasSecret(ring, key) && !['expired', 'revoked'].includes(validity(ring, key))); if (!own) say(job, 'no default secret key: No secret key'); return own ?? null; }
  const own = find(ring, wanted.at(-1)!).find(key => hasSecret(ring, key));
  if (own?.revoked) { say(job, `skipped "${wanted.at(-1)}": Unusable secret key`); return 'revoked'; }
  if (!own) say(job, `skipped "${wanted.at(-1)}": No secret key`);
  return own ?? null;
}
const hasOwn = (job: Job) => job.ring.keys.some(key => hasSecret(job.ring, key));
async function sign(job: Job, text: string): Promise<Signature | string> {
  const key = signer(job);
  if (!key) return 'No secret key';
  if (key === 'revoked') return 'Unusable secret key';
  const free = await unlockKey(job.ring, key, job.ask);
  if (free !== true) { say(job, `signing failed: ${free}`); return free; }
  // A key chosen by its name or address puts that address into the signature.
  const by = job.get('u'), mail = /<?([^\s<>]+@[^\s<>]+)>?$/.exec(key.uid)?.[1], named = by !== undefined && mail && !/^(0x)?[0-9a-f]{8,40}$/i.test(by.replace(/\s/g, ''));
  return { fpr: key.fpr, algo: key.algo, uid: key.uid, at: job.ctx.m.now(), digest: digestOf(text), ...(named && { issuer: mail }) };
}
async function withSignature(job: Job, name: string | undefined, verb: string, make: (text: string, sig: Signature) => string, suffix: string, canon: (text: string) => string = text => text): Promise<number> {
  const label = name ?? '[stdin]', key = job.ctx.m.fs.has(name ?? '', job.ctx.sh.cred, job.ctx.sh.cwd);
  if (name !== undefined && !key && hasOwn(job)) { say(job, `can't open '${name}': No such file or directory`); say(job, `${verb === 'clear-sign' ? `${label}: ${verb}` : 'signing'} failed: No such file or directory`); return 2; }
  const text = name !== undefined && !key ? '' : await read(job, name);
  const failed = (reason: string) => { say(job, `${verb === 'clear-sign' ? `${label}: ${verb}` : 'signing'} failed: ${reason}`); return 2; };
  if (text === null) return failed('Permission denied');
  const sig = await sign(job, canon(text));
  if (typeof sig === 'string') return failed(sig);
  const into = await target(job, name === undefined ? null : `${name}${suffix}`);
  if (into === null) return failed(FAILED);
  const bad = put(job, into, make(text, sig));
  return bad ? failed(bad) : 0;
}
const signWhole = (job: Job, name?: string) => withSignature(job, name, 'sign', (text, sig) => wrap('signed', { to: [], data: b(text), name: name ?? '', sig } satisfies Message, job.armor), job.armor ? '.asc' : '.gpg');
const detach = (job: Job, name?: string) => withSignature(job, name, 'sign', (_, sig) => wrap('signature', sig, job.armor), job.armor ? '.asc' : '.sig');
const clearSign = (job: Job, name?: string) => withSignature(job, name, 'clear-sign', (text, sig) => `-----BEGIN PGP SIGNED MESSAGE-----\nHash: SHA512\n\n${text.replace(/\n$/, '').replace(/^-/gm, '- -')}\n${wrap('signature', sig, true)}`, '.asc', plainLines);
const b = (text: string) => btoa(bin(text)), unb = (data: string) => unbin(atob(data));

function judge(job: Job, sig: Signature, text: string): number {
  const { ctx, ring } = job, key = ring.keys.find(one => one.fpr === sig.fpr);
  say(job, `Signature made ${formatDate(ctx.m, ctx.sh, sig.at, '%a %b %e %H:%M:%S %Y %Z')}`);
  say(job, `               using ${sig.algo.startsWith('rsa') ? 'RSA' : 'EDDSA'} key ${sig.fpr}`);
  if (sig.issuer) say(job, `               issuer "${sig.issuer}"`);
  if (!key) { say(job, "Can't check signature: No public key"); return 2; }
  checkTrust(ring);
  const value = validity(ring, key), mark = `[${key.revoked ? trustOf(ring).owner[key.fpr] === 5 ? 'ultimate' : 'unknown' : value}]`;
  if (digestOf(text) !== sig.digest) { say(job, `BAD signature from "${key.uid}" ${mark}`); return 1; }
  say(job, `Good signature from "${key.uid}" ${mark}`);
  if (job.always) say(job, 'WARNING: Using untrusted key!');
  else if (key.revoked) { say(job, 'WARNING: This key has been revoked by its owner!'); say(job, '         This could mean that the signature is forged.'); for (const line of reasons(key.revoked)) say(job, line.trim()); }
  else if (value === 'expired') { say(job, 'Note: This key has expired!'); ctx.err(`Primary key fingerprint: ${spaced(key.fpr)}\n`); }
  else if (value === 'unknown') { say(job, 'WARNING: This key is not certified with a trusted signature!'); say(job, '         There is no indication that the signature belongs to the owner.'); ctx.err(`Primary key fingerprint: ${spaced(key.fpr)}\n`); }
  return 0;
}
async function verify(job: Job, [name, over]: string[]): Promise<number> {
  const { ctx } = job, data = await read(job, name);
  if (data === null) { say(job, `verify signatures failed: No such file or directory`); return 2; }
  const packet = open(data);
  if (packet === 'broken') { say(job, 'CRC error; the armored data has been changed'); say(job, 'verify signatures failed: Bad signature'); return 2; }
  if (packet?.tag === 'signed') return judge(job, packet.value.sig!, unb(packet.value.data));
  if (packet?.tag !== 'signature') {
    say(job, packet ? 'verify signatures failed: Unexpected error' : 'no valid OpenPGP data found.');
    if (!packet) { say(job, 'the signature could not be verified.'); ctx.err('Please remember that the signature file (.sig or .asc)\nshould be the first file given on the command line.\n'); }
    return 2;
  }
  if (packet.text !== undefined) {
    const status = judge(job, packet.value, plainLines(packet.text)), beside = name?.replace(/\.(asc|sig)$/, '');
    if (status !== 1 && beside && beside !== name && ctx.m.fs.has(beside, ctx.sh.cred, ctx.sh.cwd)) say(job, `WARNING: not a detached signature; file '${beside}' was NOT verified!`);
    return status;
  }
  let file = over;
  if (file === undefined) {
    const own = name?.replace(/\.(asc|sig|sign)$/, '');
    if (own === undefined || own === name || !ctx.m.fs.has(own, ctx.sh.cred, ctx.sh.cwd)) { say(job, 'no signed data'); say(job, "can't hash datafile: No data"); return 2; }
    file = own;
    say(job, `assuming signed data in '${file}'`);
  }
  let text: string;
  try { text = ctx.m.fs.read(file, ctx.sh.cred, ctx.sh.cwd); } catch (error) { say(job, `can't open signed data '${file}'`); say(job, `can't hash datafile: ${why(error)}`); return 2; }
  return judge(job, packet.value, text);
}

// Encrypting
async function encrypt(job: Job, name: string | undefined, { sign: signed, symmetric }: { sign: boolean; symmetric: boolean }): Promise<number> {
  const { ctx, ring } = job, label = name ?? '[stdin]', { m, sh } = ctx, random = m.world.random.bind(m.world);
  const failed = (reason: string) => { say(job, symmetric ? `symmetric encryption of '${label}' failed: ${reason}` : `${label}: ${signed ? 'sign+encrypt' : 'encryption'} failed: ${reason}`); return 2; };
  const wanted = job.values.filter(([key]) => key === 'r').map(([, value]) => value), to: Key[] = [];
  let lock: { salt: string; check: string } | undefined, phrase = '';
  if (!symmetric) {
    const usable = async (key: Key): Promise<boolean> => {
      checkTrust(ring);
      if (job.always || ['ultimate', 'full'].includes(validity(ring, key))) return true;
      const sub = key.sub!;
      ctx.err(`gpg: ${idOf(sub.fpr)}: There is no assurance this key belongs to the named user\n`);
      if (job.batch) return false;
      ctx.err(`\nsub  ${sub.algo}/${idOf(sub.fpr)} ${day(ctx, key.at)} ${key.uid}\n Primary key fingerprint: ${spaced(key.fpr)}\n      Subkey fingerprint: ${spaced(sub.fpr)}\n\nIt is NOT certain that the key belongs to the person named\nin the user ID.  If you *really* know what you are doing,\nyou may answer the next question with yes.\n\n`);
      const yes = await agreed(job, 'Use this key anyway? (y/N) ');
      ctx.err('');
      return yes;
    };
    for (const what of wanted) {
      const hits = find(ring, what), key = hits.find(one => one.sub && !['expired', 'revoked'].includes(validity(ring, one)));
      if (!key) { const reason = hits.some(one => !one.revoked) ? 'Unusable public key' : 'No public key'; say(job, `${what}: skipped: ${reason}`); return failed(reason); }
      if (!await usable(key)) return failed('Unusable public key');
      if (!to.includes(key)) to.push(key);
    }
    if (!wanted.length) {
      if (job.batch) { say(job, 'no valid addressees'); return failed('No user ID'); }
      ctx.out('You did not specify a user ID. (you may use "-r")\n');
      for (;;) {
        ctx.out(`\nCurrent recipients:\n${to.map(key => `${key.sub!.algo}/${idOf(key.sub!.fpr)} ${day(ctx, key.at)} "${key.uid}"\n`).join('')}`);
        const typed = await sh.host.ask('\nEnter the user ID.  End with an empty line: ');
        if (!typed?.trim()) break;
        const key = find(ring, typed.trim()).find(one => one.sub);
        if (!key) { ctx.out('No such user ID.\n'); continue; }
        if (await usable(key) && !to.includes(key)) to.push(key);
      }
      if (!to.length) { say(job, 'no valid addressees'); return failed('No user ID'); }
    }
  }
  if (name !== undefined && !m.fs.has(name, sh.cred, sh.cwd)) { say(job, `can't open '${name}': No such file or directory`); return failed('No such file or directory'); }
  if (symmetric) {
    agent(ring);
    if (job.ask.phrase === undefined && job.batch && !job.ask.loopback) { say(job, 'problem with the agent: Inappropriate ioctl for device'); say(job, 'error creating passphrase: Operation cancelled'); return failed('Operation cancelled'); }
    const typed = await newPhrase(job, ['Enter passphrase', '']);
    if (typed === null) { say(job, 'error creating passphrase: Operation cancelled'); return failed('Operation cancelled'); }
    phrase = typed;
    const salt = [...randomBytes(random, 8)].map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('');
    lock = { salt, check: check(salt, phrase) };
  }
  const text = await read(job, name);
  if (text === null) return failed('Permission denied');
  let sig: Signature | undefined;
  if (signed) { const made = await sign(job, text); if (typeof made === 'string') return failed(made); sig = made; }
  const into = await target(job, name === undefined ? null : `${name}${job.armor ? '.asc' : '.gpg'}`);
  if (into === null) return failed(FAILED);
  const message: Message = { to: to.map(key => ({ id: idOf(key.sub!.fpr), algo: key.sub!.algo })), ...(lock && { lock }), data: btoa(scramble(bin(text), lock ? lock.salt + phrase : to[0].sub!.fpr)), name: name ?? '', ...(sig && { sig }) };
  const bad = put(job, into, wrap(symmetric ? 'symmetric' : 'message', message, job.armor));
  return bad ? failed(bad) : 0;
}
async function decrypt(job: Job, name: string | undefined, usual: ((message: Message) => string | null) = () => null): Promise<number> {
  const { ctx, ring } = job, failed = (text: string) => { say(job, text); return 2; }, data = await read(job, name);
  if (data === null) return failed('decrypt_message failed: No such file or directory');
  const packet = open(data);
  if (packet === 'broken') { say(job, 'CRC error; the armored data has been changed'); return failed('decryption failed: Bad data'); }
  if (packet?.tag === 'signature' && packet.text !== undefined) { ctx.out(packet.text); return judge(job, packet.value, plainLines(packet.text)); }
  if (!packet || (packet.tag !== 'message' && packet.tag !== 'symmetric' && packet.tag !== 'signed')) { if (!packet) say(job, 'no valid OpenPGP data found.'); return failed(`decrypt_message failed: ${packet ? 'Unexpected error' : 'Unknown system error'}`); }
  const { value } = packet;
  let text: string;
  if (packet.tag === 'signed') text = unb(value.data);
  else if (packet.tag === 'symmetric') {
    agent(ring);
    say(job, 'AES256.CFB encrypted data');
    const typed = await askPhrase(ctx, job.ask, ['Please enter the passphrase for decryption.', '']);
    if (typed === null) { say(job, 'encrypted with 1 passphrase'); return failed('decryption failed: No secret key'); }
    say(job, 'encrypted with 1 passphrase');
    if (check(value.lock!.salt, typed) !== value.lock!.check) return failed('decryption failed: Bad session key');
    text = unbin(scramble(atob(value.data), value.lock!.salt + typed));
  } else {
    const owners = value.to.map(({ id, algo }) => ({ id, algo, key: ring.keys.find(key => key.sub && idOf(key.sub.fpr) === id) })), own = owners.find(({ key }) => key && hasSubSecret(ring, key));
    agent(ring);
    const free = own ? await unlockKey(ring, own.key!, job.ask, true) : 'No secret key';
    for (const { id, algo, key } of [...owners].reverse()) say(job, key ? `encrypted with ${algo} key, ID ${id}, created ${day(ctx, key.at)}\n      "${key.uid}"` : `encrypted with ${algo === 'cv25519' ? 'ECDH' : 'RSA'} key, ID ${id}`);
    if (free !== true) { say(job, `public key decryption failed: ${free}`); return failed(`decryption failed: ${own ? free : 'No secret key'}`); }
    text = unbin(scramble(atob(value.data), ring.keys.find(key => key.sub && idOf(key.sub.fpr) === value.to[0].id)?.sub?.fpr ?? ''));
  }
  const into = await target(job, usual(value));
  if (into === null) return failed('decryption failed: File exists');
  if (put(job, into, text)) return 2;
  return value.sig ? judge(job, value.sig, text) : 0;
}
// gpg with only a file's name: does what fits the file.
async function guess(job: Job): Promise<number> {
  const { ctx, rest: [name] } = job;
  say(job, 'WARNING: no command supplied.  Trying to guess what you mean ...');
  if (name === undefined && ctx.in.tty) say(job, 'Go ahead and type your message ...');
  let data: string;
  try { data = name === undefined ? await ctx.in.all() : ctx.m.fs.read(name, ctx.sh.cred, ctx.sh.cwd); } catch (error) { say(job, `can't open '${name}': ${why(error)}`); return 2; }
  const packet = open(data);
  if (!packet || packet === 'broken') { say(job, 'no valid OpenPGP data found.'); say(job, 'processing message failed: Unknown system error'); return 2; }
  if (packet.tag === 'public' || packet.tag === 'secret') { for (const key of packet.value) ctx.out(block(job, key, packet.tag === 'secret' ? 'sec' : 'pub', '')); return 0; }
  if (packet.tag === 'signature' && packet.text === undefined) return verify(job, [name]);
  const bare = name?.replace(/\.(gpg|asc|pgp)$/, '');
  const plain: Job = { ...job, ctx };
  if (name === undefined) { say(job, 'processing message failed: Unknown system error'); return 2; }
  if (packet.tag === 'signature') { const into = await target(job, bare === name ? null : bare ?? null); if (into !== null) put(job, into, packet.text!); return judge(job, packet.value, plainLines(packet.text!)); }
  return decrypt(plain, name, message => bare !== name ? bare! : message.name || null);
}

// Keys on the screen
const ends = (ctx: Ctx, at?: number) => at === undefined ? '' : at <= ctx.m.now() ? ` [expired: ${day(ctx, at)}]` : ` [expires: ${day(ctx, at)}]`;
// One key as --list-keys shows it. `mark` is its validity, '' for a key that is only being shown, null for none at all.
function block(job: Job, key: Key, kind: 'pub' | 'sec', mark: string | null, { prints = false, sigs }: { prints?: boolean; sigs?: 'list' | 'check' } = {}): string {
  const { ctx, ring } = job, format = job.get('format')?.toLowerCase(), hexed = (algo: string, fpr: string) => `${algo}${format?.includes('long') ? `/${format.startsWith('0x') ? '0x' : ''}${idOf(fpr)}` : format?.includes('short') ? `/${format.startsWith('0x') ? '0x' : ''}${fpr.slice(-8)}` : ''}`;
  const wide = ' '.repeat(!format || format === 'none' ? 11 : (format.includes('long') ? 17 : 9) + (format.startsWith('0x') ? 2 : 0)), made = day(ctx, key.at);
  let out = `${kind}   ${hexed(key.algo, key.fpr)} ${made} [SC]${key.revoked ? ` [revoked: ${day(ctx, key.revoked.at)}]` : ends(ctx, key.expires)}\n      ${prints ? spaced(key.fpr) : key.fpr}\nuid${mark === null ? '                      ' : mark === '' ? wide : `${wide}${mark}`} ${key.uid}\n`.replace(`uid${wide} `, `uid${wide}`);
  const by = (sig: Key['sigs'][number], self: boolean, sub: boolean) => { const other = ring.keys.find(one => one.fpr === sig.by); return `sig${sigs === 'check' ? '!' : ' '}${self && !sub ? '3' : ' '} ${sig.local ? 'L' : ' '}      ${idOf(sig.by)} ${day(ctx, sig.at)}  ${self ? '[self-signature]' : other ? other.uid : '[User ID not found]'}\n`; };
  if (sigs && key.revoked) out = out.replace(/uid(?=\s)/, () => `rev${sigs === 'check' ? '!' : ' '}         ${idOf(key.fpr)} ${day(ctx, key.revoked!.at)}  [self-signature]\n${reasons(key.revoked!).map(line => `${line}\n`).join('')}uid`);
  if (sigs) { out += by({ by: key.fpr, at: key.at }, true, false); for (const sig of key.sigs) if (sigs === 'list' || ring.keys.some(one => one.fpr === sig.by)) out += by(sig, false, false); }
  if (key.sub && !key.revoked) { out += `${kind === 'sec' ? 'ssb' : 'sub'}   ${hexed(key.sub.algo, key.sub.fpr)} ${made} [E]${ends(ctx, key.sub.expires)}\n`; if (sigs) out += by({ by: key.fpr, at: key.at }, true, true); }
  return out;
}
// The same for programs: --with-colons.
function colons(job: Job, names: string[], secret: boolean): number {
  const { ctx, ring } = job, all = ring.keys.filter(key => !secret || hasSecret(ring, key)), stamp = (at?: number) => at === undefined ? '' : String(Math.floor(at / 1000));
  trustOf(ring); checkTrust(ring);
  const next = ring.keys.flatMap(key => key.expires ?? []);
  if (!secret) ctx.out(`tru::1:${stamp(ctx.m.now())}:${next.length ? stamp(Math.min(...next)) : '0'}:3:1:5\n`);
  const kind = (algo: string) => algo.startsWith('rsa') ? { bits: algo.slice(3), no: 1, curve: '', end: ':23:' } : { bits: '255', no: algo === 'cv25519' ? 18 : 22, curve: algo, end: ':::' };
  let status = 0;
  const show = (key: Key) => {
    const value = validity(ring, key), letter = { ultimate: 'u', full: 'f', unknown: '-', expired: 'e', revoked: 'r' }[value], owner = key.revoked ? '-' : '-qnmfu'[trustOf(ring).owner[key.fpr] ?? 0], main = kind(key.algo), usable = !['expired', 'revoked'].includes(value), plus = secret ? '+' : '';
    ctx.out(`${secret ? 'sec' : 'pub'}:${letter}:${main.bits}:${main.no}:${idOf(key.fpr)}:${stamp(key.at)}:${stamp(key.expires)}::${owner}:::sc${usable ? `${key.sub ? 'E' : ''}SC` : ''}:::${plus}::${main.curve}${main.end}0:\nfpr:::::::::${key.fpr}:\n${secret ? `grp:::::::::${key.grip}:\n` : ''}`);
    ctx.out(`uid:${letter}::::${stamp(key.at)}::${digestOf(key.uid).slice(0, 40).toUpperCase()}::${key.uid.replace(/:/g, '\\x3a')}::::::::::0:\n`);
    if (key.sub) { const sub = kind(key.sub.algo); ctx.out(`${secret ? 'ssb' : 'sub'}:${letter}:${sub.bits}:${sub.no}:${idOf(key.sub.fpr)}:${stamp(key.at)}:${stamp(key.sub.expires)}:::::e:::${plus}::${sub.curve}${sub.end.slice(0, -1)}\nfpr:::::::::${key.sub.fpr}:\n${secret ? `grp:::::::::${key.sub.grip}:\n` : ''}`); }
  };
  if (!names.length) { all.forEach(show); return 0; }
  let some = false;
  for (const name of names) { const found = find(ring, name).filter(key => all.includes(key)); if (found.length) some = true; else status = 2; found.forEach(show); }
  if (!some) say(job, `error reading key: ${secret ? 'No secret key' : 'No public key'}`);
  return status;
}
function list(job: Job, names: string[], { secret = false, prints = false, sigs }: { secret?: boolean; prints?: boolean; sigs?: 'list' | 'check' }): number {
  const { ctx, ring } = job, all = ring.keys.filter(key => !secret || hasSecret(ring, key)), show = (key: Key) => `${block(job, key, secret ? 'sec' : 'pub', VALID[validity(ring, key)], { prints, sigs })}\n`;
  if (!secret || all.length) { trustOf(ring); checkTrust(ring); }
  let status = 0, checked = 0, absent = 0, some = false;
  const count = (key: Key) => { checked += (key.sub ? 2 : 1) + key.sigs.filter(sig => ring.keys.some(one => one.fpr === sig.by)).length; absent += key.sigs.filter(sig => !ring.keys.some(one => one.fpr === sig.by)).length; };
  if (names.length) for (const name of names) {
    const found = find(ring, name).filter(key => all.includes(key));
    if (!found.length) status = 2; else some = true;
    for (const key of found) { ctx.out(show(key)); count(key); }
  } else if (all.length) { const path = `${ring.dir}/pubring.kbx`; ctx.out(`${path}\n${'-'.repeat(path.length)}\n${all.map(show).join('')}`); all.forEach(count); }
  if (names.length && !some) say(job, `error reading key: ${secret ? 'No secret key' : 'No public key'}`);
  if (sigs === 'check' && checked) { say(job, `${checked} good signature${checked > 1 ? 's' : ''}`); if (absent) say(job, `${absent} signature${absent > 1 ? 's' : ''} not checked due to ${absent > 1 ? 'missing keys' : 'a missing key'}`); }
  return status;
}
async function showFile(job: Job, name?: string): Promise<number> {
  const data = await read(job, name), packet = data === null ? null : open(data);
  if (!packet || packet === 'broken' || (packet.tag !== 'public' && packet.tag !== 'secret')) { if (data !== null) say(job, 'no valid OpenPGP data found.'); return 2; }
  for (const key of packet.value) job.ctx.out(`${block(job, key, packet.tag === 'secret' ? 'sec' : 'pub', null)}\n`);
  return 0;
}

// New keys
const ENTROPY = 'We need to generate a lot of random bytes. It is a good idea to perform\nsome other action (type on the keyboard, move the mouse, utilize the\ndisks) during the prime generation; this gives the random number\ngenerator a better chance to gain enough entropy.\n';
const usual = (ctx: Ctx) => old(ctx) ? { algo: 'rsa3072', sub: 'rsa3072', expires: ctx.m.now() + 730 * 86400_000 } : { algo: 'ed25519', sub: 'cv25519', expires: ctx.m.now() + 1095 * 86400_000 };
// "2y", "3w", "2028-01-01", 0: when a key made now ends. null: not a time.
function until(now: number, text: string): number | undefined | null {
  if (/^(0|never|none|-)?$/.test(text)) return undefined;
  const span = /^(\d+)([dwmy]?)$/.exec(text), date = /^(\d{4})-(\d\d)-(\d\d)$/.exec(text);
  if (date) { const at = Date.UTC(Number(date[1]), Number(date[2]) - 1, Number(date[3]), 3); return at > now ? at : null; }
  return span ? now + Number(span[1]) * ({ '': 1, d: 1, w: 7, m: 30, y: 365 }[span[2]] ?? 1) * 86400_000 : null;
}
// A new pass phrase, typed twice in pinentry's box.
async function newPhrase(job: Job, text: string[]): Promise<string | null> {
  const { ctx, ask } = job;
  if (ask.phrase !== undefined || ask.loopback) return askPhrase(ctx, ask, text);
  let trouble = '';
  for (;;) {
    const first = await askPhrase(ctx, ask, text, trouble);
    if (first === null) return null;
    const weak = !first ? ['You have not entered a passphrase - this is in general a bad idea!', 'Please confirm that you do not want to have any protection on your key.', '']
      : first.length < 8 || !/[^A-Za-z]/.test(first) ? ['Warning: You have entered an insecure passphrase.', '', ...(first.length < 8 ? ['A passphrase should be at least 8 characters long.'] : []), ...(/[^A-Za-z]/.test(first) ? [] : ['A passphrase should contain at least 1 digit or', 'special character.']), ''] : null;
    if (weak) {
      const box = new Pinentry(weak, '', { buttons: [first ? '<Take this one anyway>' : '<Yes, protection is not needed>', '<Enter new passphrase>'], field: false });
      await ctx.sh.host.screen(box);
      if (box.answer === null) { trouble = ''; continue; }
    }
    if (!first) return first;
    const second = await askPhrase(ctx, ask, ['Please re-enter this passphrase', '']);
    if (second === null) return null;
    if (first === second) return first;
    trouble = 'does not match - try again';
  }
}
function make(job: Job, { algo, sub, uid, expires, subExpires, phrase }: { algo: string; sub?: string; uid: string; expires?: number; subExpires?: number; phrase: string }): Key {
  const { ctx, ring } = job, random = ctx.m.world.random.bind(ctx.m.world), hex = () => [...randomBytes(random, 20)].map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('').toUpperCase();
  const key: Key = { algo, fpr: hex(), grip: hex(), ...(sub && { sub: { algo: sub, fpr: hex(), grip: hex(), ...(subExpires !== undefined && { expires: subExpires }) } }), uid, at: Math.floor(ctx.m.now() / 1000) * 1000, ...(expires !== undefined && { expires }), sigs: [] };
  const keeper = agent(ring);
  saveSecret(ring, key, phrase);
  for (const grip of [key.grip, key.sub?.grip]) if (grip && phrase) keeper.kept[grip] = ctx.m.now() + 600_000;
  ring.keys.push(key); saveKeys(ring);
  const trust = trustOf(ring); trust.owner[key.fpr] = 5; trust.stale = true; saveTrust(ring);
  if (old(ctx) && !ring.quiet) say(job, `key ${idOf(key.fpr)} marked as ultimately trusted`);
  const dir = `${ring.dir}/openpgp-revocs.d`, path = `${dir}/${key.fpr}.rev`;
  if (!ctx.m.fs.has(dir, ctx.sh.cred)) { ctx.m.fs.mkdir(dir, 0o700, ctx.sh.cred); if (!ring.quiet) say(job, `directory '${dir}' created`); }
  ctx.m.fs.write(path, `This is a revocation certificate for the OpenPGP key:\n\npub   ${algo} ${day(ctx, key.at)} [SC]${ends(ctx, key.expires)}\n      ${key.fpr}\nuid          ${uid}\n\nA revocation certificate is a kind of "kill switch" to publicly\ndeclare that a key shall not anymore be used.  It is not possible\nto retract such a revocation certificate once it has been published.\n\nUse it to revoke this key in case of a compromise or loss of\nthe secret key.  However, if the secret key is still accessible,\nit is better to generate a new revocation certificate and give\na reason for the revocation.  For details see the description of\nof the gpg command "--generate-revocation" in the GnuPG manual.\n\nTo avoid an accidental use of this file, a colon has been inserted\nbefore the 5 dashes below.  Remove this colon with a text editor\nbefore importing and publishing this revocation certificate.\n\n:${wrap('revocation', { fpr: key.fpr, at: key.at, reason: 0, text: '' } satisfies Revocation, true)}`, ctx.sh.cred, '/', { mode: 0o600 });
  if (!ring.quiet) say(job, `revocation certificate stored as '${path}'`);
  return key;
}
const MAIL = /^[^\s@<>"]+@[^\s@<>"]+$/;
async function generate(job: Job, full: boolean): Promise<number> {
  const { ctx } = job, { host } = ctx.sh, now = ctx.m.now(), stop = () => { say(job, 'signal Interrupt caught ... exiting'); return 2; };
  const first = usual(ctx), rsaOnly = old(ctx);
  let { algo } = first, sub: string | undefined = first.sub, expires: number | undefined = first.expires;
  if (!full) ctx.out('Note: Use "gpg --full-generate-key" for a full featured key generation dialog.\n\n');
  else {
    ctx.out(`Please select what kind of key you want:\n   (1) RSA and RSA${rsaOnly ? ' (default)' : ''}\n   (2) DSA and Elgamal\n   (3) DSA (sign only)\n   (4) RSA (sign only)\n${rsaOnly ? '' : '   (9) ECC (sign and encrypt) *default*\n  (10) ECC (sign only)\n'}  (14) Existing key from card\n`);
    let kind: string;
    for (;;) {
      const typed = await host.ask('Your selection? ');
      if (typed === null) return stop();
      kind = typed.trim() || (rsaOnly ? '1' : '9');
      if ((rsaOnly ? ['1', '4'] : ['1', '4', '9', '10']).includes(kind)) break;
      ctx.out(['2', '3', '14'].includes(kind) ? '（この種類の鍵は練習用の環境では作れません）\n' : 'Invalid selection.\n');
    }
    if (kind === '1' || kind === '4') {
      ctx.out('RSA keys may be between 1024 and 4096 bits long.\n');
      let bits = 0;
      while (!bits) {
        const typed = await host.ask('What keysize do you want? (3072) ');
        if (typed === null) return stop();
        const n = Number(typed.trim() || 3072);
        if (n >= 1024 && n <= 4096) bits = Math.ceil(n / 32) * 32; else ctx.out('RSA keysizes must be in the range 1024-4096\n');
      }
      ctx.out(`Requested keysize is ${bits} bits\n`);
      algo = `rsa${bits}`; sub = kind === '1' ? algo : undefined;
    } else {
      ctx.out('Please select which elliptic curve you want:\n   (1) Curve 25519 *default*\n   (4) NIST P-384\n   (6) Brainpool P-256\n');
      for (;;) { const typed = await host.ask('Your selection? '); if (typed === null) return stop(); if (['', '1'].includes(typed.trim())) break; ctx.out(['4', '6'].includes(typed.trim()) ? '（この曲線は練習用の環境では使えません）\n' : 'Invalid selection.\n'); }
      if (kind === '10') sub = undefined;
    }
    ctx.out('Please specify how long the key should be valid.\n         0 = key does not expire\n      <n>  = key expires in n days\n      <n>w = key expires in n weeks\n      <n>m = key expires in n months\n      <n>y = key expires in n years\n');
    for (;;) {
      const typed = await host.ask('Key is valid for? (0) ');
      if (typed === null) return stop();
      const at = until(now, typed.trim());
      if (at === null) { ctx.out('invalid value\n'); continue; }
      expires = at;
      ctx.out(at === undefined ? 'Key does not expire at all\n' : `Key expires at ${formatDate(ctx.m, ctx.sh, at, '%a %b %e %H:%M:%S %Y %Z')}\n`);
      const sure = await host.ask('Is this correct? (y/N) ');
      if (sure === null) return stop();
      if (/^y/i.test(sure.trim())) break;
    }
    ctx.out('\n');
  }
  ctx.out('GnuPG needs to construct a user ID to identify your key.\n\n');
  const said = { name: null as string | null, mail: null as string | null, note: full ? null as string | null : '' };
  let uid = '';
  for (;;) {
    while (said.name === null) {
      const typed = (await host.ask('Real name: '))?.trim();
      if (typed === undefined) return stop();
      if (/[<>]/.test(typed)) ctx.out('Invalid character in name\nThe characters \'<\' and \'>\' may not appear in name\n'); else said.name = typed;
    }
    while (said.mail === null) {
      const typed = (await host.ask('Email address: '))?.trim();
      if (typed === undefined) return stop();
      if (typed && !MAIL.test(typed)) ctx.out('Not a valid email address\n'); else said.mail = typed;
    }
    while (said.note === null) {
      const typed = (await host.ask('Comment: '))?.trim();
      if (typed === undefined) return stop();
      if (/[()]/.test(typed)) ctx.out('Invalid character in comment\n'); else said.note = typed;
    }
    uid = [said.name, said.note && `(${said.note})`, said.mail && (said.name || said.note ? `<${said.mail}>` : said.mail)].filter(Boolean).join(' ');
    if (!uid) { said.name = said.mail = null; continue; }
    const at = /@/.test(said.name + said.note);
    ctx.out(`You selected this USER-ID:\n    "${uid}"\n\n${at ? "Please don't put the email address into the real name or the comment\n" : ''}`);
    let answer = '';
    while (!answer) {
      const typed = (await host.ask(`Change (N)ame, ${full ? '(C)omment, ' : ''}(E)mail${full ? '' : ','} or ${at ? '' : '(O)kay/'}(Q)uit? `))?.trim().toLowerCase();
      if (typed === undefined) return stop();
      if (typed === 'o' && at) ctx.out('Please correct the error first\n'); else if (typed.length === 1 && (full ? 'nceoq' : 'neoq').includes(typed)) answer = typed;
    }
    if (answer === 'q') { say(job, 'Key generation canceled.'); return 2; }
    if (answer === 'o') break;
    if (answer === 'n') said.name = null; else if (answer === 'e') said.mail = null; else said.note = null;
  }
  ctx.out(ENTROPY);
  agent(job.ring);
  const phrase = await newPhrase(job, ['Please enter the passphrase to', 'protect your new key', '']);
  if (phrase === null) { say(job, 'agent_genkey failed: Operation cancelled'); ctx.out('Key generation failed: Operation cancelled\n'); return 2; }
  if (sub) ctx.out(ENTROPY);
  const key = make(job, { algo, sub, uid, expires, subExpires: expires, phrase });
  ctx.out(`public and secret key created and signed.\n\n${block(job, key, 'pub', null)}\n`);
  if (!sub) ctx.out('Note that this key cannot be used for encryption.  You may want to use\nthe command "--edit-key" to generate a subkey for this purpose.\n');
  return 0;
}
async function quick(job: Job, [uid, algo = 'default', use = 'default', ends_ = '-']: string[]): Promise<number> {
  const { ctx, ring } = job, failed = (reason: string) => { say(job, `Key generation failed: ${reason}`); return 2; }, now = ctx.m.now();
  if (find(ring, uid).some(key => key.uid === uid) && !job.on.has('yes')) {
    if (job.batch) { say(job, `A key for "${uid}" already exists`); return 2; }
    say(job, `A key for "${uid}" already exists`);
    if (!await agreed(job, 'Create anyway? (y/N) ')) return 0;
  }
  const kind = algo.toLowerCase(), rsa = /^rsa(\d{4})?$/.exec(kind);
  if (!rsa && !['default', '-', 'future-default', 'ed25519', 'default/default'].includes(kind)) return failed(/^(nistp|brainpool|dsa|elg|cv)/.test(kind) ? 'Not implemented' : 'Invalid value');
  if (rsa?.[1] && (Number(rsa[1]) < 1024 || Number(rsa[1]) > 4096)) return failed('Invalid value');
  const expires = ends_ === '-' ? usual(ctx).expires : until(now, ends_);
  if (expires === null) return failed('Invalid value');
  if (!job.batch) ctx.out(`About to create a key for:\n    "${uid}"\n\n`);
  if (!job.batch && !job.on.has('yes') && !/^(y(es)?)?$/i.test((await ctx.sh.host.ask('Continue? (Y/n) ') ?? 'n').trim())) return 0;
  if (!job.batch) ctx.out(ENTROPY);
  agent(ring);
  if (job.batch && job.ask.phrase === undefined) { say(job, 'agent_genkey failed: Inappropriate ioctl for device'); say(job, 'key generation failed: Inappropriate ioctl for device'); return 2; }
  const phrase = await newPhrase(job, ['Please enter the passphrase to', 'protect your new key', '']);
  if (phrase === null) { say(job, 'agent_genkey failed: Operation cancelled'); ctx.out('Key generation failed: Operation cancelled\n'); return 2; }
  // Named by itself, an algorithm makes one key; the default makes two.
  const paired = ['default', '-', 'future-default', 'default/default'].includes(kind);
  if (!job.batch && paired) ctx.out(ENTROPY);
  void use;
  const key = make(job, { algo: rsa ? `rsa${rsa[1] ?? 3072}` : paired ? usual(ctx).algo : 'ed25519', sub: paired ? usual(ctx).sub : undefined, uid, expires, phrase });
  if (!job.batch) ctx.out(`public and secret key created and signed.\n\n${block(job, key, 'pub', null)}\n`);
  return 0;
}

// Keys in and out
async function exportKeys(job: Job, names: string[], secret: boolean): Promise<number> {
  const { ctx, ring } = job, keys = (names.length ? names.flatMap(name => find(ring, name)) : ring.keys).filter((key, i, all) => all.indexOf(key) === i && (!secret || hasSecret(ring, key)));
  if (!keys.length) { say(job, 'WARNING: nothing exported'); return 0; }
  if (secret) for (const key of keys) { const free = await unlockKey(ring, key, job.ask); if (free !== true) { say(job, `key ${idOf(key.fpr)}: error receiving key from agent: ${free} - skipped`); say(job, 'WARNING: nothing exported'); return 2; } }
  const into = await target(job, null);
  if (into === null) { say(job, 'key export failed: File exists'); return 2; }
  const value = secret ? keys.map(key => ({ ...key, secrets: [key.grip, ...(key.sub ? [key.sub.grip] : [])].map(grip => [grip, secretText(ring, grip)]) })) : keys.map(key => ({ ...key, sigs: key.sigs.filter(sig => !sig.local) }));
  if (into === '-' && ctx.outTty && !job.armor) say(job, 'WARNING: 端末に文字でないデータを出します。-a を付けると文字になります');
  return put(job, into, wrap(secret ? 'secret' : 'public', value, job.armor)) ? 2 : 0;
}
async function importKeys(job: Job, names: string[]): Promise<number> {
  const { ctx, ring } = job, { m, sh } = ctx, n = { processed: 0, imported: 0, unchanged: 0, signatures: 0, read: 0, secret: 0, same: 0, revoked: 0 };
  let status = 0;
  const tell = (text: string) => { if (!job.quiet) say(job, text); };
  for (const name of names.length ? names : [undefined]) {
    const data = await read(job, name);
    if (data === null) { status = 2; continue; }
    const packet = open(data);
    if (packet === 'broken') { say(job, 'CRC error; the armored data has been changed'); say(job, `import from '${name ?? '[stdin]'}' failed: Invalid keyring`); status = 2; continue; }
    if (packet?.tag === 'revocation') {
      const key = ring.keys.find(one => one.fpr === packet.value.fpr);
      n.processed++;
      if (!key) { say(job, `key ${idOf(packet.value.fpr)}: no public key - can't apply revocation certificate`); status = 2; continue; }
      if (key.revoked) continue;
      key.revoked = packet.value; n.revoked++;
      tell(`key ${idOf(key.fpr)}: "${key.uid}" revocation certificate imported`);
      saveKeys(ring); trustOf(ring).stale = true; saveTrust(ring);
      continue;
    }
    if (!packet || (packet.tag !== 'public' && packet.tag !== 'secret')) { say(job, 'no valid OpenPGP data found.'); status = 2; continue; }
    trustOf(ring);
    for (const { secrets, ...key } of packet.value as (Key & { secrets?: [string, string][] })[]) {
      n.processed++;
      const old = ring.keys.find(one => one.fpr === key.fpr), fresh = old ? key.sigs.filter(sig => !old.sigs.some(one => one.by === sig.by)) : [];
      if (!old) { ring.keys.push(key); n.imported++; tell(`key ${idOf(key.fpr)}: public key "${key.uid}" imported`); }
      else if (fresh.length) { old.sigs.push(...fresh); n.signatures += fresh.length; tell(`key ${idOf(key.fpr)}: "${key.uid}" ${fresh.length} new signature${fresh.length > 1 ? 's' : ''}`); }
      else { n.unchanged++; tell(`key ${idOf(key.fpr)}: "${key.uid}" not changed`); }
      if (!old || fresh.length) { trustOf(ring).stale = Object.values(trustOf(ring).owner).includes(5); saveTrust(ring); }
      if (secrets) {
        agent(ring);
        const own = `${ring.dir}/private-keys-v1.d`;
        if (!m.fs.has(own, sh.cred)) m.fs.mkdir(own, 0o700, sh.cred);
        const had = hasSecret(ring, key);
        for (const [grip, text] of secrets) m.fs.write(`${ring.dir}/private-keys-v1.d/${grip}.key`, text, sh.cred, '/', { mode: 0o600 });
        n.read++; if (had) n.same++; else n.secret++;
        tell(`key ${idOf(key.fpr)}: secret key imported`);
      }
    }
    saveKeys(ring);
  }
  tell(`Total number processed: ${n.processed}`);
  for (const [label, count] of [['              imported', n.imported], ['             unchanged', n.unchanged], ['   new key revocations', n.revoked], ['        new signatures', n.signatures], ['      secret keys read', n.read], ['  secret keys imported', n.secret], [' secret keys unchanged', n.same]] as const) if (count) tell(`${label}: ${count}`);
  if (n.revoked) checkTrust(ring, true);
  return status;
}
async function remove(job: Job, names: string[], what: 'public' | 'secret' | 'both'): Promise<number> {
  const { ctx, ring } = job;
  if (!names.length) { say(job, 'Note: No key'); return 0; }
  let status = 0;
  for (const name of names) {
    const key = find(ring, name).find(one => what !== 'secret' || hasSecret(ring, one));
    if (!key) { say(job, `key "${name}" not found: Not found`); say(job, `${name}: delete key failed: Not found`); status = 2; continue; }
    if (what === 'public' && hasSecret(ring, key)) { say(job, `there is a secret key for public key "${name}"!`); say(job, 'use option "--delete-secret-keys" to delete it first.'); status = 2; continue; }
    const secret = what !== 'public' && hasSecret(ring, key);
    if (job.batch && !job.on.has('yes')) { say(job, "can't do this in batch mode without \"--yes\""); say(job, `${name}: delete key failed: General error`); status = 2; continue; }
    if (!job.batch) ctx.out(`\n${secret ? 'sec' : 'pub'}  ${key.algo}/${idOf(key.fpr)} ${day(ctx, key.at)} ${key.uid}\n\n`);
    if (!job.batch && !await agreed(job, 'Delete this key from the keyring? (y/N) ')) continue;
    if (secret && !job.batch && !await agreed(job, 'This is a secret key! - really delete? (y/N) ')) continue;
    if (secret && !job.batch && !job.ask.loopback) {
      const box = new Pinentry(['Do you really want to permanently delete the OpenPGP secret key:', `"${key.uid}"`, `ID ${idOf(key.fpr)}`, `created ${day(ctx, key.at)}.`, '?', ''], '', { buttons: ['<Delete key>', '<No>'], field: false });
      await ctx.sh.host.screen(box);
      if (box.answer === null) { say(job, 'deleting secret key failed: Operation cancelled'); say(job, `${name}: delete key failed: Operation cancelled`); status = 2; continue; }
    }
    if (secret) dropSecret(ring, key);
    if (what === 'secret') continue;
    ring.keys = ring.keys.filter(one => one !== key); saveKeys(ring);
    const trust = trustOf(ring); delete trust.owner[key.fpr]; trust.stale = Object.values(trust.owner).includes(5); saveTrust(ring);
  }
  return status;
}

// --edit-key and --sign-key
const MENU = `quit        quit this menu
save        save and quit
help        show this help
fpr         show key fingerprint
list        list key and user IDs
check       check signatures
sign        sign selected user IDs
trust       change the ownertrust
（練習用の環境で使えるものだけを並べています）
`;
const REVOKED = (ring: Ring, key: Key) => key.revoked ? `The following key was revoked on ${day(ring.ctx, key.revoked.at)} by ? key ${idOf(key.fpr)} ${key.uid}\n` : '';
const lapse = (ring: Ring, key: Key, at?: number) => key.revoked ? `revoked: ${day(ring.ctx, key.revoked.at)}` : `expires: ${at === undefined ? 'never     ' : day(ring.ctx, at)}`;
const status = (ring: Ring, key: Key) => `\n${REVOKED(ring, key)}${hasSecret(ring, key) ? 'sec' : 'pub'}  ${key.algo}/${idOf(key.fpr)}\n     created: ${day(ring.ctx, key.at)}  ${lapse(ring, key, key.expires)}  usage: SC  \n     trust: ${(LEVELS[key.revoked ? 0 : trustOf(ring).owner[key.fpr] ?? 0] || 'unknown').padEnd(13)} validity: ${validity(ring, key)}\n`;
const REASONS = ['No reason specified', 'Key has been compromised', 'Key is superseded', 'Key is no longer used'];
const reasons = ({ reason, text }: Revocation) => [`      reason for revocation: ${REASONS[reason]}`, ...text ? text.split('\n').map(line => `         revocation comment: ${line}`) : []];
const overview = (ring: Ring, key: Key) => `${status(ring, key)}${key.sub ? `${REVOKED(ring, key)}${hasSecret(ring, key) ? 'ssb' : 'sub'}  ${key.sub.algo}/${idOf(key.sub.fpr)}\n     created: ${day(ring.ctx, key.at)}  ${lapse(ring, key, key.sub.expires)}  usage: E   \n` : ''}${VALID[validity(ring, key)]} (1). ${key.uid}\n`;
// Signed by this key already, so that there is nothing to do. A local signature may still be made one for all.
const signedBy = (own: Key, key: Key, local: boolean) => { const sig = key.sigs.find(one => one.by === own.fpr); return key === own ? '' : sig && (local || !sig.local) ? sig.local ? 'locally ' : '' : null; };
const already = (own: Key, key: Key, how: string) => `"${key.uid}" was already ${how}signed by key ${idOf(own.fpr)}\nNothing to sign with key ${idOf(own.fpr)}\n`;
function addSignature(job: Job, own: Key, key: Key, local: boolean) { key.sigs = key.sigs.filter(sig => sig.by !== own.fpr); key.sigs.push({ by: own.fpr, at: job.ctx.m.now(), ...(local && { local }) }); }
const PROMOTE = (key: Key) => `Your current signature on "${key.uid}"\nis a local signature.\n`;
async function certify(job: Job, key: Key, local = false): Promise<'signed' | 'same' | 'no'> {
  const { ctx, ring } = job, own = signer(job);
  if (!own || own === 'revoked') return 'same';
  const how = signedBy(own, key, local);
  if (how !== null) { ctx.out(already(own, key, how)); return 'same'; }
  if (key.sigs.some(sig => sig.by === own.fpr)) { ctx.out(PROMOTE(key)); if (!await agreed(job, 'Do you want to promote it to a full exportable signature? (y/N) ')) return 'same'; }
  ctx.out(`${status(ring, key)} Primary key fingerprint: ${spaced(key.fpr)}\n\n     ${key.uid}\n\n${key.expires === undefined ? '' : `This key is due to expire on ${day(ctx, key.expires)}.\n`}Are you sure that you want to sign this key with your\nkey "${own.uid}" (${idOf(own.fpr)})\n\n${local ? 'The signature will be marked as non-exportable.\n\n' : ''}`);
  if (!await agreed(job, 'Really sign? (y/N) ')) return 'no';
  const free = await unlockKey(ring, own, job.ask);
  if (free !== true) { say(job, `signing failed: ${free}`); say(job, `signing failed: ${free}`); return 'no'; }
  addSignature(job, own, key, local);
  return 'signed';
}
function store(ring: Ring) { saveKeys(ring); trustOf(ring).stale = Object.values(trustOf(ring).owner).includes(5); saveTrust(ring); }
async function edit(job: Job, name: string, first: string[]): Promise<number> {
  const { ctx, ring } = job, only = /^l?sign$/.test(first[0]) && first[1] === 'save', key = find(ring, name)[0];
  if (!key) { say(job, `key "${name}" not found: No public key`); return 2; }
  if (!only && hasSecret(ring, key)) ctx.out('Secret key is available.\n');
  // What it knew before the change is what it shows until it starts again.
  ctx.out('\n');
  checkTrust(ring);
  ctx.out(overview(ring, key).replace(/^\n/, ''));
  ctx.out('\n');
  let changed = false, queue = [...first];
  for (;;) {
    const typed = queue.length ? queue.shift()! : await ctx.sh.host.ask('gpg> ');
    const word = typed === null ? 'quit' : typed.trim().toLowerCase();
    if (!word) continue;
    if (word === 'help' || word === '?') { ctx.out(`${MENU}\n`); continue; }
    if (word === 'list' || word === 'l') { ctx.out(`${overview(ring, key)}\n`); continue; }
    if (word === 'fpr') { ctx.out(`pub   ${key.algo}/${idOf(key.fpr)} ${day(ctx, key.at)} ${key.uid}\n Primary key fingerprint: ${spaced(key.fpr)}\n\n`); continue; }
    if (word === 'check') { ctx.out(`uid  ${key.uid}\nsig!3        ${idOf(key.fpr)} ${day(ctx, key.at)}  [self-signature]\n${key.sigs.map(sig => `sig!         ${idOf(sig.by)} ${day(ctx, sig.at)}  ${ring.keys.find(one => one.fpr === sig.by)?.uid ?? '[User ID not found]'}\n`).join('')}\n`); continue; }
    if (word === 'sign' || word === 'lsign') { const done = await certify(job, key, word === 'lsign'); changed ||= done === 'signed'; ctx.out('\n'); if (only && done !== 'signed') queue = ['save']; continue; }
    if (word === 'trust') {
      ctx.out(`${overview(ring, key).replace(/^\n/, '')}\nPlease decide how far you trust this user to correctly verify other users' keys\n(by looking at passports, checking fingerprints from different sources, etc.)\n\n  1 = I don't know or won't say\n  2 = I do NOT trust\n  3 = I trust marginally\n  4 = I trust fully\n  5 = I trust ultimately\n  m = back to the main menu\n\n`);
      const value = overview(ring, key);
      for (;;) {
        const level = (await ctx.sh.host.ask('Your decision? '))?.trim().toLowerCase() ?? 'm';
        if (level === 'm' || level === 'q') break;
        if (!/^[1-5]$/.test(level)) continue;
        if (level === '5' && !await agreed(job, 'Do you really want to set this key to ultimate trust? (y/N) ')) continue;
        const trust = trustOf(ring); trust.owner[key.fpr] = Number(level); trust.stale = true; saveTrust(ring);
        ctx.out(`${value.replace(/trust: \S+\s+validity/, `trust: ${LEVELS[Number(level)].padEnd(13)} validity`)}Please note that the shown key validity is not necessarily correct\nunless you restart the program.\n`);
        break;
      }
      ctx.out('\n');
      continue;
    }
    if (word === 'quit' || word === 'q') {
      if (changed && typed !== null) { if (await agreed(job, 'Save changes? (y/N) ')) store(ring); else if (!await agreed(job, 'Quit without saving? (y/N) ')) continue; }
      return 0;
    }
    if (word === 'save') { if (changed) store(ring); else ctx.out('Key not changed so no update needed.\n'); return 0; }
    ctx.out('\nInvalid command  (try "help")\n\n');
  }
}
// --generate-revocation: the note that a key is not to be used any more. It counts once it is imported.
async function revoke(job: Job, name: string): Promise<number> {
  const { ctx, ring } = job, key = find(ring, name).find(one => hasSecret(ring, one));
  if (job.batch) { say(job, "can't do this in batch mode"); return 2; }
  if (!key) { say(job, `secret key "${name}" not found`); return 2; }
  ctx.out(`\nsec  ${key.algo}/${idOf(key.fpr)} ${day(ctx, key.at)} ${key.uid}\n\n`);
  if (!await agreed(job, 'Create a revocation certificate for this key? (y/N) ')) return 0;
  let reason = 0, text = '';
  do {
    ctx.out(`Please select the reason for the revocation:\n${REASONS.map((line, i) => `  ${i} = ${line}\n`).join('')}  Q = Cancel\n(Probably you want to select 1 here)\n`);
    for (;;) {
      const typed = (await question(job, 'Your decision? '))?.trim().toLowerCase() ?? 'q';
      if (typed === 'q') return 0;
      if (/^[0-3]$/.test(typed)) { reason = Number(typed); break; }
      if (typed) ctx.out('Invalid selection.\n');
    }
    ctx.out('Enter an optional description; end it with an empty line:\n');
    const lines: string[] = [];
    for (;;) { const typed = await question(job, '> '); if (!typed?.trim()) break; lines.push(typed); }
    text = lines.join('\n');
    ctx.out(`Reason for revocation: ${REASONS[reason]}\n${text || '(No description given)'}\n`);
  } while (!await agreed(job, 'Is this okay? (y/N) '));
  const free = await unlockKey(ring, key, job.ask);
  if (free !== true) { say(job, `make_keysig_packet failed: ${free}`); return 2; }
  ctx.err('ASCII armored output forced.\n');
  const into = await target(job, null);
  if (into === null || put(job, into, wrap('revocation', { fpr: key.fpr, at: ctx.m.now(), reason, text } satisfies Revocation, true))) return 2;
  ctx.err('Revocation certificate created.\n\nPlease move it to a medium which you can hide away; if Mallory gets\naccess to this certificate he can use it to make your key unusable.\nIt is smart to print this certificate and store it away, just in case\nyour media become unreadable.  But have some caution:  The print system of\nyour machine might store the data and make it available to others!\n');
  return 0;
}
async function quickSign(job: Job, [fpr, ...names]: string[], local: boolean): Promise<number> {
  const { ctx, ring } = job, hex = (fpr ?? '').replace(/\s/g, '').toUpperCase();
  if (!fpr) { ctx.err(`usage: gpg [options] --quick-${local ? 'l' : ''}sign-key fingerprint [userids]\n`); return 2; }
  if (!/^[0-9A-F]{40}$/.test(hex)) { say(job, `"${fpr}" is not a fingerprint`); return 2; }
  const key = ring.keys.find(one => one.fpr === hex);
  if (!key) { say(job, `key "${fpr}" not found: No public key`); return 2; }
  void names;
  const own = signer(job);
  if (!own || own === 'revoked') return 2;
  const how = signedBy(own, key, local);
  if (how !== null) { ctx.out(already(own, key, how)); say(job, 'Key not changed so no update needed.'); return 0; }
  checkTrust(ring);
  if (key.sigs.some(sig => sig.by === own.fpr)) ctx.out(PROMOTE(key));
  ctx.out(`${status(ring, key)} Primary key fingerprint: ${spaced(key.fpr)}\n\n     ${key.uid}\n\n${key.expires === undefined ? '' : `This key is due to expire on ${day(ctx, key.expires)}.\n`}${local ? '\nThe signature will be marked as non-exportable.\n' : ''}\n`);
  const free = await unlockKey(ring, own, job.ask);
  if (free !== true) { say(job, `signing failed: ${free}`); return 2; }
  addSignature(job, own, key, local);
  store(ring);
  return 0;
}

programs({
  gpg,
  gpgconf(ctx, args) {
    const { m, sh } = ctx, [what, name] = args, home = `${sh.env('HOME') ?? '/'}/.gnupg`;
    const list = agents(m);
    if (what === '--kill' || what === '-K') {
      if (!name) { ctx.err('gpgconf: Need one component argument\n'); return 2; }
      if (name !== 'gpg-agent' && name !== 'all') { ctx.err('gpgconf: Component not found\n'); return 1; }
      const own = list.list.find(one => one.uid === sh.cred.uid);
      if (own) { m.procs.delete(own.pid); list.list = list.list.filter(one => one !== own); for (const dir of [home, `/run/user/${sh.cred.uid}/gnupg`]) for (const end of ['', '.browser', '.extra', '.ssh']) if (m.fs.has(`${dir}/S.gpg-agent${end}`)) m.fs.unlink(`${dir}/S.gpg-agent${end}`, sh.cred); }
      return 0;
    }
    if (what === '--reload' || what === '-R') { for (const one of list.list) if (one.uid === sh.cred.uid) one.kept = {}; return 0; }
    if (what === '--list-dirs') { ctx.out(`sysconfdir:/etc/gnupg\nbindir:/usr/bin\nlibexecdir:/usr/lib/gnupg\nlibdir:/usr/lib/x86_64-linux-gnu/gnupg\ndatadir:/usr/share/gnupg\nlocaledir:/usr/share/locale\nhomedir:${home}\n`); return 0; }
    ctx.err(`gpgconf: ${what ?? ''}: この使い方は練習用の環境では使えません\n`);
    return 2;
  },
});
