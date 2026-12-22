// The little of openssl the lessons use: version, rand, dgst and passwd. The digests are the real ones; `passwd` gives strings that
// look like crypt's but hold the practice computers' own small hash (./users-db.ts), and nothing here is cryptography to rely on.
import { FsError } from '../vfs.ts';
import { programs, type Ctx } from '../shell.ts';
import { randomBytes } from './ssh-lib.ts';
import { md5, sha1, sha224, sha256, sha384, sha512 } from './text-digest.ts';
import { bin, unbin } from './text-lib.ts';
import { digest } from './users-db.ts';

const DIGESTS: Record<string, { label: string; run: (data: string) => string }> = { md5: { label: 'MD5', run: md5 }, sha1: { label: 'SHA1', run: sha1 }, sha224: { label: 'SHA2-224', run: sha224 }, sha256: { label: 'SHA2-256', run: sha256 }, sha384: { label: 'SHA2-384', run: sha384 }, sha512: { label: 'SHA2-512', run: sha512 } };
const version = (ctx: Ctx) => ctx.m.distro === 'ubuntu' ? 'OpenSSL 3.0.13 30 Jan 2024' : 'OpenSSL 3.2.2 4 Jun 2024';
const absent = (ctx: Ctx, what: string) => { ctx.err(`openssl: ${what}: この使い方は練習用の環境では使えません\n`); return 2; };
const REAL = new Set(['asn1parse', 'ca', 'ciphers', 'cms', 'crl', 'dhparam', 'dsa', 'ec', 'ecparam', 'enc', 'errstr', 'genpkey', 'genrsa', 'kdf', 'list', 'mac', 'nseq', 'ocsp', 'pkcs12', 'pkcs7', 'pkcs8', 'pkey', 'pkeyparam', 'pkeyutl', 'prime', 'rehash', 'req', 'rsa', 'rsautl', 's_client', 's_server', 's_time', 'sess_id', 'smime', 'speed', 'spkac', 'srp', 'storeutl', 'ts', 'verify', 'x509', 'aes-256-cbc', 'base64']);

async function dgst(ctx: Ctx, args: string[], own?: string): Promise<number> {
  let name = own, reverse = false;
  const files: string[] = [];
  for (const arg of args) {
    const word = arg.replace(/^--?/, '');
    if (!arg.startsWith('-') || arg === '-' || files.length) files.push(arg);
    else if (word in DIGESTS) name = word;
    else if (word === 'r') reverse = true;
    else if (word === 'hex') continue;
    else if (['c', 'binary', 'sign', 'verify', 'hmac', 'out', 'signature', 'list', 'sha3-256', 'sha3-512', 'blake2b512'].includes(word)) return absent(ctx, `dgst ${arg}`);
    else { ctx.err(`dgst: Unknown option or message digest: ${word}\ndgst: Use -help for summary.\n`); return 1; }
  }
  const { label, run } = DIGESTS[name ?? 'sha256'], title = name ? label : 'SHA256';
  let status = 0;
  for (const file of files.length ? files : [null]) {
    let data: string;
    try { data = file === null ? await ctx.in.all() : ctx.m.fs.read(file, ctx.sh.cred, ctx.sh.cwd); } catch (error) {
      if (!(error instanceof FsError)) throw error;
      const code = { ENOENT: '80000002', EACCES: '8000000D' }[error.code] ?? '80000015';
      ctx.err(`${file}: ${error.message}\n4067FA9F297F0000:error:${code}:system library:file_ctrl:${error.message}:../crypto/bio/bss_file.c:297:calling fopen(${file}, r)\n4067FA9F297F0000:error:10080002:BIO routines:file_ctrl:system lib:../crypto/bio/bss_file.c:300:\n`);
      status = 1;
      continue;
    }
    const sum = run(bin(data));
    ctx.out(reverse ? `${sum} *${file ?? 'stdin'}\n` : `${title}(${file ?? 'stdin'})= ${sum}\n`);
  }
  return status;
}
async function passwd(ctx: Ctx, args: string[]): Promise<number> {
  let kind = '1', salt: string | undefined, stdin = false;
  const words: string[] = [], letters = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (/^-(6|5|1|apr1)$/.test(arg)) kind = arg.slice(1); else if (arg === '-salt') salt = args[++i] ?? ''; else if (arg === '-stdin') stdin = true; else if (arg === '-noverify' || arg === '-quiet') continue;
    else if (arg.startsWith('-')) { if (/^-(in|table|reverse|aixmd5)$/.test(arg)) return absent(ctx, `passwd ${arg}`); ctx.err(`passwd: Unknown option: ${arg.slice(1)}\npasswd: Use -help for summary.\n`); return 1; } else words.push(arg);
  }
  if (stdin) for (let line = await ctx.in.readLine(); line !== null; line = await ctx.in.readLine()) words.push(line);
  else if (!words.length) {
    const first = await ctx.sh.host.ask('Password: ', { secret: true }), second = first === null ? null : await ctx.sh.host.ask('Verifying - Password: ', { secret: true });
    if (first === null || second === null) return 1;
    if (first !== second) { ctx.err('Verify failure\n'); return 1; }
    words.push(first);
  }
  const most = kind === '6' || kind === '5' ? 16 : 8;
  for (const word of words) {
    const own = (salt ?? Array.from({ length: most }, () => letters[Math.floor(ctx.m.world.random() * 64)]).join('')).slice(0, most);
    ctx.out(`$${kind}$${own}$${digest(own + word, kind === '6' ? 86 : kind === '5' ? 43 : 22)}\n`);
  }
  return 0;
}
function rand(ctx: Ctx, args: string[]): number {
  let form = '', count: string | undefined;
  for (const arg of args) if (/^-(base64|hex)$/.test(arg)) form = arg.slice(1); else if (/^-(out|writerand|rand)$/.test(arg)) return absent(ctx, `rand ${arg}`); else if (arg.startsWith('-')) { ctx.err(`rand: Unknown option: ${arg.slice(1)}\nrand: Use -help for summary.\n`); return 1; } else count ??= arg;
  if (count === undefined) return 0;
  if (count === '0') { ctx.err('rand: Use -help for summary.\n'); return 1; }
  if (!/^\d+$/.test(count)) { ctx.err(`rand: Can't parse "${count}" as a number\nrand: Use -help for summary.\n`); return 1; }
  const data = randomBytes(ctx.m.world.random.bind(ctx.m.world), Math.min(Number(count), 1_000_000));
  ctx.out(form === 'base64' ? `${btoa(data).replace(/.{64}(?=.)/g, '$&\n')}\n` : form === 'hex' ? `${[...data].map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join('')}\n` : unbin(data));
  return 0;
}
programs({
  openssl(ctx, args) {
    const [what, ...rest] = args;
    if (what === 'version') {
      if (rest.length && rest[0] !== '-a' && rest[0] !== '-v') return absent(ctx, `version ${rest[0]}`);
      ctx.out(`${version(ctx)} (Library: ${version(ctx)})\n`);
      if (rest[0] === '-a') ctx.out(`platform: ${ctx.m.distro === 'ubuntu' ? 'debian-amd64' : 'linux-x86_64'}\nOPENSSLDIR: "${ctx.m.distro === 'ubuntu' ? '/usr/lib/ssl' : '/etc/pki/tls'}"\n`);
      return 0;
    }
    if (what === 'rand') return rand(ctx, rest);
    if (what === 'dgst') return dgst(ctx, rest);
    if (what in DIGESTS) return dgst(ctx, rest, what);
    if (what === 'passwd') return passwd(ctx, rest);
    if (what === undefined || what === 'help') { ctx.err('help:\n\n練習用の環境で使えるもの:\ndgst              passwd            rand              version\nmd5               sha1              sha256            sha512\n'); return 0; }
    if (REAL.has(what)) return absent(ctx, what);
    ctx.err(`Invalid command '${what}'; type "help" for a list.\n`);
    return 1;
  },
});
