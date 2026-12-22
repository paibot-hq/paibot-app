// The ssh client's side that ssh, scp, sftp and ssh-copy-id share: its settings (command line, ~/.ssh/config, /etc/ssh/ssh_config),
// the first contact with a host, proving who one is, and running something at the other end. It imitates OpenSSH between the practice
// computers and contains no real cryptography (see ./ssh-lib.ts).
import type { Machine } from '../machine.ts';
import { ExitShell, Input, Shell, type Ctx, type Output } from '../shell.ts';
import { listening, logins, type Login, type Reach } from '../state.ts';
import { ROOT, type Inode } from '../vfs.ts';
import { openShell, startup } from '../world.ts';
import { formatIn, zoneName } from '../zone.ts';
import { contact, nameTrouble, say, sourceFor } from './net-lib.ts';
import { agentOf, bitsOf, fingerprint, hashName, isNamed, kindName, knownHosts, NAMES, openWarning, readPrivate, readPublic, tooOpen, wildcard, type PrivateKey, type PublicKey } from './ssh-lib.ts';
import { acceptedKey, accepts, arrive, banner, begin, finish, greet, leave, methods, onlyOwn, serverKeys, setting, tooMany, tryPassword, unitName, versionOf, type Visit } from './ssh-server.ts';

// Settings
// As given on the command line. `options` are -o's "Name=value".
export interface Wish { host: string; user?: string; port?: string; identities?: string[]; options?: string[]; forwards?: string[]; remotes?: string[]; config?: string; quiet?: boolean; verbose?: boolean; batch?: boolean }
export interface Settings {
  given: string; host: string; user: string; port: number; identities: { path: string; missing?: boolean }[]; forwards: string[]; remotes: string[];
  strict: 'ask' | 'yes' | 'no' | 'accept-new'; files: string[]; hash: boolean; alias?: string; timeout?: number; quiet: boolean; verbose: boolean; batch: boolean;
  password: boolean; pubkey: boolean; tries: number; only: boolean; update: boolean; addKeys: boolean; failForward: boolean; command?: string; tty?: string; art: boolean; all: Map<string, string[]>;
}
const YESNO = ['batchmode', 'checkhostip', 'compression', 'exitonforwardfailure', 'forwardagent', 'forwardx11', 'forwardx11trusted', 'gatewayports', 'gssapiauthentication', 'gssapidelegatecredentials', 'gssapikeyexchange', 'gssapitrustdns', 'hashknownhosts', 'hostbasedauthentication', 'identitiesonly', 'kbdinteractiveauthentication', 'nohostauthenticationforlocalhost', 'passwordauthentication', 'permitlocalcommand', 'pubkeyauthentication', 'tcpkeepalive', 'visualhostkey'];
const REST = ['host', 'match', 'include', 'hostname', 'user', 'port', 'identityfile', 'localforward', 'remoteforward', 'dynamicforward', 'stricthostkeychecking', 'userknownhostsfile', 'globalknownhostsfile', 'hostkeyalias', 'connecttimeout', 'connectionattempts', 'loglevel', 'numberofpasswordprompts', 'addkeystoagent', 'updatehostkeys', 'preferredauthentications', 'proxyjump', 'proxycommand', 'controlmaster', 'controlpath', 'controlpersist', 'serveraliveinterval', 'serveralivecountmax', 'sendenv', 'setenv', 'ciphers', 'macs', 'kexalgorithms', 'hostkeyalgorithms', 'pubkeyacceptedalgorithms', 'casignaturealgorithms', 'addressfamily', 'bindaddress', 'escapechar', 'identityagent', 'ipqos', 'localcommand', 'remotecommand', 'requesttty', 'rekeylimit', 'streamlocalbindunlink', 'syslogfacility', 'tunnel', 'tunneldevice', 'xauthlocation', 'canonicalizehostname', 'fingerprinthash', 'sessiontype', 'forkafterauthentication', 'stdinnull', 'ignoreunknown', 'tag', 'requiredrsasize'];
const KNOWN = new Set([...YESNO, ...REST]);
// Real settings the practice computers cannot act on.
const ABSENT = ['proxyjump', 'proxycommand', 'controlmaster', 'dynamicforward', 'preferredauthentications', 'forwardagent'];
const MANY = ['identityfile', 'localforward', 'remoteforward', 'sendenv', 'setenv'];
const nl = '\r\n';
export const homeOf = (ctx: Ctx) => ctx.m.user(ctx.sh.cred.uid)?.home ?? '/';

export function settings(ctx: Ctx, wish: Wish): Settings {
  const { m, sh } = ctx, home = homeOf(ctx), all = new Map<string, string[]>();
  let user = wish.user;
  const put = (key: string, value: string) => { const had = all.get(key); if (!had) all.set(key, [value]); else if (MANY.includes(key)) had.push(value); };
  // One line of a file, or of -o: takes its value, or says what is wrong with it.
  const take = (key: string, value: string, active: boolean, colon: string, plain: string, raw: string): string | null => {
    if (!KNOWN.has(key)) return `${colon}: Bad configuration option: ${raw.toLowerCase()}`;
    if (!value) return `${plain}: no argument after keyword "${raw.toLowerCase()}"`;
    if (key === 'port' && !(/^\d+$/.test(value) && Number(value) > 0 && Number(value) < 65536)) return `${plain}: Bad port '${value}'.`;
    if (key === 'stricthostkeychecking' && !['yes', 'true', 'no', 'false', 'off', 'ask', 'accept-new'].includes(value.toLowerCase())) return `${plain}: unsupported option "${value}".`;
    if (YESNO.includes(key) && key !== 'forwardagent' && !['yes', 'no', 'true', 'false'].includes(value.toLowerCase())) return `${plain}: unsupported option "${value}".`;
    if (!active) return null;
    if (ABSENT.includes(key) && !/^(no|none|false)$/i.test(value)) throw say(`${ctx.name}: ${raw}: この設定は練習用の環境では使えません\n`, 2);
    put(key, value);
    return null;
  };
  for (const option of wish.options ?? []) {
    const [, raw, value] = /^\s*([^\s=]*)(?:\s*=\s*|\s+)?([\s\S]*)$/.exec(option)!, why = take(raw.toLowerCase(), value.trim(), true, 'command-line: line 0', 'command-line line 0', raw);
    if (why) throw say(`${why}${nl}`, 255);
  }
  const read = (path: string, shown: string, outer = true, depth = 0) => {
    let active = outer, bad = 0;
    const lines: string[] = [];
    for (const [i, text] of m.text(path).split('\n').entries()) {
      const line = text.trim();
      if (!line || line.startsWith('#')) continue;
      const [, raw, rest] = /^(\S+?)(?:\s*=\s*|\s+|$)(.*)$/.exec(line)!, key = raw.toLowerCase(), value = rest.trim().replace(/^"(.*)"$/, '$1');
      if (key === 'host' && value) { const list = value.split(/\s+/); active = outer && list.some(p => !p.startsWith('!') && wildcard(p).test(wish.host)) && !list.some(p => p.startsWith('!') && wildcard(p.slice(1)).test(wish.host)); continue; }
      if (key === 'match' && value) {
        const words = value.split(/\s+/).filter(word => !/^(final|canonical)$/i.test(word));
        active = outer && words.every((word, at) => at % 2 || /^all$/i.test(word) || (/^(host|originalhost)$/i.test(word) ? words[at + 1]?.split(',').some(p => wildcard(p).test(wish.host)) : /^user$/i.test(word) ? words[at + 1]?.split(',').some(p => wildcard(p).test(user ?? '')) : false));
        continue;
      }
      if (key === 'include' && value) {
        if (depth < 5) for (const pattern of value.split(/\s+/)) {
          const full = pattern.startsWith('~') ? home + pattern.slice(1) : pattern.startsWith('/') ? pattern : `${path.startsWith('/etc') ? '/etc/ssh' : `${home}/.ssh`}/${pattern}`, dir = full.slice(0, full.lastIndexOf('/')), node = m.fs.has(dir), test = wildcard(full.slice(dir.length + 1));
          if (node?.type === 'd') for (const name of m.fs.list(node)) if (test.test(name)) read(`${dir}/${name}`, `${dir}/${name}`, active, depth + 1);
        }
        continue;
      }
      const why = take(key, value, active, `${shown}: line ${i + 1}`, `${shown} line ${i + 1}`, raw);
      if (why) { bad++; lines.push(why); }
    }
    if (bad) throw say(`${lines.join(nl)}${nl}${shown}: terminating, ${bad} bad configuration options${nl}`, 255);
  };
  if (wish.config !== undefined && wish.config !== 'none') {
    if (!m.fs.has(wish.config, sh.cred, sh.cwd)) throw say(`Can't open user config file ${wish.config}: No such file or directory${nl}`, 255);
    read(sh.path(wish.config), wish.config);
  } else if (wish.config === undefined) {
    const path = `${home}/.ssh/config`, node = m.fs.has(path, sh.cred);
    if (node) {
      if (!onlyOwn(m, node, m.user(sh.cred.uid)!)) throw say(`Bad owner or permissions on ${path}${nl}`, 255);
      if (!m.fs.can(node, 4, sh.cred)) throw say(`Can't open user config file ${path}: Permission denied${nl}`, 255);
      read(path, path);
    }
    read('/etc/ssh/ssh_config', '/etc/ssh/ssh_config');
  }
  const get = (key: string) => all.get(key)?.[0], on = (key: string, fallback: boolean) => { const value = get(key); return value === undefined ? fallback : /^(yes|true)/i.test(value); };
  const host = (get('hostname') ?? wish.host).replace(/%h/g, wish.host), me = m.user(sh.cred.uid)?.name ?? '';
  user ??= get('user') ?? me;
  const port = Number(wish.port ?? get('port') ?? 22);
  const expand = (path: string) => path.replace(/^~(?=\/|$)/, home).replace(/%d/g, home).replace(/%h/g, host).replace(/%r/g, user!).replace(/%u/g, me).replace(/%p/g, String(port)).replace(/%%/g, '%');
  const identities: Settings['identities'] = [];
  for (const path of wish.identities ?? []) {
    if (!m.fs.has(expand(path), sh.cred, sh.cwd)) ctx.err(`Warning: Identity file ${path} not accessible: No such file or directory.\n`); else identities.push({ path: expand(path) });
  }
  for (const path of all.get('identityfile') ?? []) identities.push({ path: expand(path), missing: !m.fs.has(expand(path), sh.cred, sh.cwd) });
  const strict = (get('stricthostkeychecking') ?? 'ask').toLowerCase(), log = get('loglevel')?.toLowerCase() ?? '';
  return {
    given: wish.host, host, user, port, identities, forwards: [...wish.forwards ?? [], ...(all.get('localforward') ?? []).map(value => value.trim().replace(/\s+/, ':'))], remotes: [...wish.remotes ?? [], ...(all.get('remoteforward') ?? []).map(value => value.trim().replace(/\s+/, ':'))],
    strict: /^(no|false|off)$/.test(strict) ? 'no' : strict === 'true' ? 'yes' : strict as Settings['strict'],
    files: (get('userknownhostsfile') ?? `${home}/.ssh/known_hosts`).split(/\s+/).map(expand), hash: on('hashknownhosts', false), alias: get('hostkeyalias'),
    timeout: Number(get('connecttimeout')) || undefined, quiet: wish.quiet || /^(quiet|fatal|error)$/.test(log), verbose: wish.verbose || /^(verbose|debug\d?)$/.test(log), batch: wish.batch || on('batchmode', false),
    password: on('passwordauthentication', true), pubkey: on('pubkeyauthentication', true), tries: Number(get('numberofpasswordprompts') ?? 3), only: on('identitiesonly', false),
    update: get('updatehostkeys') === undefined ? get('userknownhostsfile') === undefined : on('updatehostkeys', true), addKeys: on('addkeystoagent', false), failForward: on('exitonforwardfailure', false), command: get('remotecommand'), tty: get('requesttty')?.toLowerCase(), art: on('visualhostkey', false), all,
  };
}
// user@host, host, or ssh://user@host:port.
export function destination(text: string): { host: string; user?: string; port?: string } {
  const url = /^(?:ssh|sftp|scp):\/\/(?:([^@]*)@)?([^/:]+)(?::(\d+))?\/?/.exec(text);
  if (url) return { host: url[2], ...(url[1] && { user: url[1] }), ...(url[3] && { port: url[3] }) };
  const at = text.lastIndexOf('@');
  return at > 0 ? { user: text.slice(0, at), host: text.slice(at + 1) } : { host: text };
}

// Something typed at the terminal itself, whatever the input and output are; null without one to ask at.
export async function askTty(ctx: Ctx, prompt: string, secret = false): Promise<string | null> {
  if (ctx.sh.job?.behind || ctx.sh.tty === '?') return null;
  ctx.sh.host.write('\r');
  const answer = await ctx.sh.host.ask(prompt, { secret });
  if (answer === null) ctx.sh.host.write('\n');
  return answer;
}

// First contact
export interface Link { m: Machine; visit: Visit; settings: Settings; ip: string; tty?: string }
// Connects and proves who one is. A number: it failed (and why has been told).
export async function connect(ctx: Ctx, s: Settings): Promise<Link | number> {
  const { m, sh } = ctx, debug = (text: string) => { if (s.verbose) ctx.err(`debug1: ${text}${nl}`); }, tell = (text: string) => { if (!s.quiet) ctx.err(text + nl); };
  if (s.verbose) ctx.err(versionOf(m) + nl);
  debug('Reading configuration data /etc/ssh/ssh_config');
  // The real one waits over two minutes for an answer that never comes; here a quarter of a minute shows the same.
  const found: Reach & { trouble?: string } = await contact(ctx, s.host, s.port, { most: s.timeout ?? 15 });
  if (!found.ok && found.why === 'dns') { ctx.err(`ssh: Could not resolve hostname ${s.host}: ${s.host === '' ? 'Name or service not known' : nameTrouble(m, s.host)}${nl}`); return 255; }
  const ip = found.ip!;
  debug(`Connecting to ${s.host} [${ip}] port ${s.port}.`);
  if (!found.ok) { ctx.err(`ssh: connect to host ${s.host} port ${s.port}: ${found.trouble === 'net' ? 'Network is unreachable' : found.why === 'refused' ? 'Connection refused' : found.why === 'timeout' ? 'Connection timed out' : 'No route to host'}${nl}`); return 255; }
  debug('Connection established.');
  const server = found.machine, open = found.port ?? s.port;
  if (!server || !listening(server).some(entry => entry.port === open && entry.unit.name === unitName(server))) { ctx.err(`kex_exchange_identification: Connection closed by remote host${nl}Connection closed by ${ip} port ${s.port}${nl}`); return 255; }
  debug(`Local version string SSH-2.0-${banner(m)}`); debug(`Remote protocol version 2.0, remote software version ${banner(server)}`); debug(`Authenticating to ${s.host}:${s.port} as '${s.user}'`);
  const trust = await checkHost(ctx, s, server, ip, debug, tell);
  if (trust === null) { ctx.err(`Host key verification failed.${nl}`); return 255; }
  const from = found.port !== undefined ? '127.0.0.1' : sourceFor(m, ip);
  const visit = arrive(server, s.user, from, 48522);
  greet(visit);
  const words = setting(server, 'banner', s.user, from);
  if (words !== 'none' && words && !s.quiet) ctx.err(server.text(words));
  if (!await prove(ctx, s, visit, ip, trust, debug)) return 255;
  debug(`Authenticated to ${s.host} ([${ip}]:${s.port}).`);
  const refused = await welcome(ctx, visit);
  if (refused !== null) { ctx.err(`${refused}Connection closed by ${ip} port ${s.port}${nl}`); return 255; }
  if (trust === 'known' && s.update) moreKeys(ctx, s, server);
  sh.running && (sh.running.stat = sh.job ? 'S' : 'S+');
  return { m: server, visit, settings: s, ip };
}
async function welcome(ctx: Ctx, visit: Visit): Promise<string | null> {
  const { loginRefused, standing } = await import('./users-db.ts'), closed = loginRefused(visit.m, visit.user);
  if (closed !== null) return closed;
  return standing(visit.m, visit.user).state === 'expired' ? 'Your account has expired; please contact your system administrator.\n' : null;
}

const nameIn = (host: string, port: number) => port === 22 ? host.toLowerCase() : `[${host.toLowerCase()}]:${port}`;
function writeKnown(ctx: Ctx, path: string, text: string, append: boolean) {
  const { m, sh } = ctx, dir = path.slice(0, path.lastIndexOf('/'));
  if (append && dir === `${homeOf(ctx)}/.ssh` && !m.fs.has(dir)) m.fs.mkdir(dir, 0o700, sh.cred);
  m.fs.write(path, text, sh.cred, sh.cwd, { append, mode: 0o666 & ~sh.umask });
}
// Whether this is the host it was last time: 'known', or 'changed' when it is not and the settings let one go on all the same.
async function checkHost(ctx: Ctx, s: Settings, server: Machine, ip: string, debug: (text: string) => void, tell: (text: string) => void): Promise<'known' | 'changed' | null> {
  const { m, sh } = ctx, name = s.alias ?? nameIn(s.host, s.port), home = homeOf(ctx), keys = serverKeys(server);
  const lists = [...s.files, '/etc/ssh/ssh_known_hosts'].map(path => ({ path, list: m.fs.has(path, sh.cred) ? knownHosts(m.text(path)) : [] }));
  const known = lists.flatMap(({ path, list }) => list.filter(entry => isNamed(entry.names, name)).map(entry => ({ ...entry, path })));
  // The kind of key already known for this host is asked for first.
  const order = ['ssh-ed25519', 'ecdsa-sha2-nistp256', 'ssh-rsa'], kinds = [...order.filter(type => known.some(entry => entry.key.type === type)), ...order];
  const key = kinds.map(type => keys.find(one => one.type === type)).find(Boolean) ?? keys[0], kind = kindName(key), print = fingerprint(key.blob);
  debug(`Server host key: ${key.type} ${print}`);
  const same = known.find(entry => entry.key.blob === key.blob);
  if (same) { debug(`Host '${name}' is known and matches the ${kind} host key.`); debug(`Found key in ${same.path}:${same.line}`); return 'known'; }
  const old = known.find(entry => entry.key.type === key.type);
  if (old) {
    const bar = '@'.repeat(59);
    ctx.err([bar, '@    WARNING: REMOTE HOST IDENTIFICATION HAS CHANGED!     @', bar, 'IT IS POSSIBLE THAT SOMEONE IS DOING SOMETHING NASTY!', 'Someone could be eavesdropping on you right now (man-in-the-middle attack)!', 'It is also possible that a host key has just been changed.'].join(nl) + nl);
    ctx.err(`The fingerprint for the ${kind} key sent by the remote host is\n${print}.${nl}Please contact your system administrator.${nl}Add correct host key in ${s.files[0]} to get rid of this message.${nl}Offending ${kindName(old.key)} key in ${old.path}:${old.line}${nl}`);
    ctx.err(`  remove with:${nl}  ssh-keygen -f ${m.distro === 'ubuntu' ? `'${old.path}' -R '${name}'` : `"${old.path}" -R "${name}"`}${nl}`);
    if (s.strict !== 'no') { ctx.err(`Host key for ${name} has changed and you have requested strict checking.${nl}`); return null; }
    ctx.err(`Password authentication is disabled to avoid man-in-the-middle attacks.${nl}Keyboard-interactive authentication is disabled to avoid man-in-the-middle attacks.${nl}UpdateHostkeys is disabled because the host key is not trusted.${nl}`);
    return 'changed';
  }
  if (s.strict === 'yes') { ctx.err(`No ${kind} host key is known for ${name} and you have requested strict checking.${nl}`); return null; }
  if (s.strict === 'ask') {
    if (s.batch || sh.job?.behind) return null;
    const elsewhere = lists.flatMap(({ path, list }) => list.filter(entry => entry.key.blob === key.blob).map(entry => `    ${path.replace(new RegExp(`^${home}(?=/)`), '~')}:${entry.line}: ${entry.names.startsWith('|') ? '[hashed name]' : entry.names}\n`));
    sh.host.write(`\rThe authenticity of host '${name} (${s.port === 22 ? ip : `[${ip}]:${s.port}`})' can't be established.\n${kind} key fingerprint is ${print}.\n`);
    if (s.art) { const { randomart } = await import('./ssh-lib.ts'); sh.host.write(randomart(key)); }
    sh.host.write(elsewhere.length ? `This host key is known by the following other names/addresses:\n${elsewhere.join('')}` : `This key is not known by any other names${m.distro === 'ubuntu' ? '.' : ''}\n`);
    let answer = await sh.host.ask('Are you sure you want to continue connecting (yes/no/[fingerprint])? ');
    while (answer !== null && !/^(yes|no)$/i.test(answer.trim()) && answer.trim() !== print) answer = await askTty(ctx, "Please type 'yes', 'no' or the fingerprint: ");
    if (answer === null || /^no$/i.test(answer.trim())) return null;
  }
  try { writeKnown(ctx, s.files[0], `${s.hash ? hashName(m.world.random.bind(m.world), name) : name} ${key.type} ${key.blob}\n`, true); tell(`Warning: Permanently added '${name}' (${kind}) to the list of known hosts.`); } catch (error) { ctx.err(`Failed to add the host to the list of known hosts (${s.files[0]}).${nl}`); void error; }
  return 'known';
}
// After a login the server tells its other host keys, which are remembered too, unless the key was seen under another name.
function moreKeys(ctx: Ctx, s: Settings, server: Machine) {
  const { m, sh } = ctx, [path] = s.files, node = m.fs.has(path, sh.cred), name = s.alias ?? nameIn(s.host, s.port), keys = serverKeys(server);
  if (!node) return;
  const list = knownHosts(m.fs.text(node)), mine = list.filter(entry => isNamed(entry.names, name)), missing = keys.filter(key => !mine.some(entry => entry.key.blob === key.blob));
  if (!missing.length || !mine.length || list.some(entry => !mine.includes(entry) && keys.some(key => key.blob === entry.key.blob)) || mine.some(entry => entry.names.includes(','))) return;
  const text = m.fs.text(node), order = ['ssh-ed25519', 'ssh-rsa', 'ecdsa-sha2-nistp256'];
  const more = missing.sort((a, b) => order.indexOf(a.type) - order.indexOf(b.type)).map(key => `${s.hash ? hashName(m.world.random.bind(m.world), name) : name} ${key.type} ${key.blob}\n`).join('');
  try { if (m.fs.has(`${path}.old`, sh.cred)) m.fs.unlink(`${path}.old`, sh.cred); m.fs.rename(path, `${path}.old`, sh.cred); m.fs.write(path, (text.endsWith('\n') || !text ? text : `${text}\n`) + more, sh.cred, '/', { mode: 0o600 }); } catch { /* a file one may not change is left alone */ }
}

// Who one is
export const DEFAULT_KEYS = ['id_rsa', 'id_ecdsa', 'id_ecdsa_sk', 'id_ed25519', 'id_ed25519_sk', 'id_xmss', 'id_dsa'];
// Reads a private key as ssh and ssh-add do, asking for its pass phrase. null: it cannot be used.
export async function unlock(ctx: Ctx, path: string, prompt: (again: boolean) => string, { batch = false, load = true, ask = askTty }: { batch?: boolean; load?: boolean; ask?: (ctx: Ctx, prompt: string, secret: boolean) => Promise<string | null> } = {}): Promise<PrivateKey | null> {
  const { m, sh } = ctx, node = m.fs.has(path, sh.cred, sh.cwd), failed = (why: string) => { if (load) ctx.err(`Load key "${path}": ${why}${nl}`); return null; };
  if (!node) return failed('No such file or directory');
  if (!m.fs.can(node, 4, sh.cred)) return failed('Permission denied');
  if (tooOpen(node, sh.cred.uid)) { ctx.err(openWarning(path, node.mode)); return failed('bad permissions'); }
  let read = readPrivate(m.fs.text(node));
  if (!read.ok && read.why === 'format') return failed('error in libcrypto');
  for (let i = 0; !read.ok && !batch && i < 3; i++) {
    const phrase = await ask(ctx, prompt(i > 0), true);
    if (!phrase) return null;
    read = readPrivate(m.fs.text(node), phrase);
  }
  return read.ok ? read.key : null;
}
// The public half of a key file: itself, its .pub, or what its private half says.
export function halfOf(m: Machine, node: Inode, path: string, cwd: string): PublicKey | null {
  const text = m.fs.text(node), own = readPublic(text.split('\n')[0]) ?? readPublic(m.text(`${path.startsWith('/') ? path : `${cwd}/${path}`}.pub`).split('\n')[0]);
  if (own) return own;
  const read = readPrivate(text);
  return read.ok ? read.key.pub : read.why === 'phrase' ? { type: read.type, blob: read.blob, comment: '' } : null;
}
async function prove(ctx: Ctx, s: Settings, visit: Visit, ip: string, trust: 'known' | 'changed', debug: (text: string) => void): Promise<boolean> {
  const { m, sh } = ctx, able = methods(visit), who = `${s.user}@${s.host}`;
  const cutOff = () => { if (!tooMany(visit)) return false; ctx.err(`Received disconnect from ${ip} port ${s.port}:2: Too many authentication failures${nl}Disconnected from ${ip} port ${s.port}${nl}`); return true; };
  debug(`Authentications that can continue: ${able.join(',')}`);
  if (s.pubkey && able.includes('publickey')) {
    debug('Next authentication method: publickey');
    const paths = s.identities.length ? s.identities : DEFAULT_KEYS.map(name => ({ path: `${homeOf(ctx)}/.ssh/${name}`, missing: false })), agent = agentOf(ctx);
    const files = paths.map(({ path, missing }) => { const node = m.fs.has(path, sh.cred, sh.cwd); return { path, missing, node, pub: node && m.fs.can(node, 4, sh.cred) ? halfOf(m, node, path, sh.cwd) : null }; });
    const held = typeof agent === 'string' ? [] : agent.keys, listed = held.filter(key => files.some(file => file.pub?.blob === key.blob));
    const offers: { path: string; pub: PublicKey | null; node?: Inode | null; missing?: boolean; held?: boolean }[] = [
      ...listed.map(key => ({ path: files.find(file => file.pub?.blob === key.blob)!.path, pub: key, held: true })), ...(s.only ? [] : held.filter(key => !listed.includes(key)).map(key => ({ path: key.comment, pub: key, held: true }))),
      ...files.filter(file => !file.pub || !listed.some(key => key.blob === file.pub!.blob))];
    for (const offer of offers) {
      if (!offer.held && !offer.node) { if (offer.missing) ctx.err(`no such identity: ${offer.path}: No such file or directory${nl}`); else debug(`Trying private key: ${offer.path}`); continue; }
      const prompt = () => `Enter passphrase for key '${offer.path}': `;
      let key: PrivateKey | null = null, { pub } = offer;
      if (!pub) { debug(`Trying private key: ${offer.path}`); key = await unlock(ctx, offer.path, prompt, { batch: s.batch }); if (!key) continue; pub = key.pub; }
      debug(`Offering public key: ${offer.path} ${kindName(pub)} ${fingerprint(pub.blob)}${offer.held ? ' agent' : ''}`);
      if (!accepts(visit, pub)) { if (cutOff()) return false; debug(`Authentications that can continue: ${able.join(',')}`); continue; }
      debug(`Server accepts key: ${offer.path} ${kindName(pub)} ${fingerprint(pub.blob)}${offer.held ? ' agent' : ''}`);
      if (!offer.held && !key) {
        key = await unlock(ctx, offer.path, prompt, { batch: s.batch });
        if (!key) continue;
        if (key.pub.blob !== pub.blob) { ctx.err(`identity_sign: private key ${offer.path} contents do not match public${nl}`); continue; }
        if (s.addKeys && typeof agent !== 'string') agent.keys.push({ ...key.pub, path: offer.path });
      }
      acceptedKey(visit, pub);
      return true;
    }
  }
  if (s.password && trust === 'known' && able.includes('password') && !s.batch) {
    debug('Next authentication method: password');
    for (let i = 0; i < s.tries; i++) {
      if (i) ctx.err(`Permission denied, please try again.${nl}`);
      const typed = await askTty(ctx, `${who}'s password: `, true);
      if (typed === null && (sh.job?.behind || sh.tty === '?')) break;
      if (await tryPassword(visit, typed ?? '')) return true;
      await sh.wait(1.5);
      if (cutOff()) return false;
    }
  }
  debug('No more authentication methods to try.');
  leave(visit);
  ctx.err(`${who}: Permission denied (${able.join(',')}).${nl}`);
  return false;
}
export const sizeOf = (key: PublicKey) => key.type in NAMES ? bitsOf(key) : 0;

// At the other end
function terminal(m: Machine): string {
  const taken = new Set([...m.procs.values()].map(process => process.tty));
  for (let n = 1; ; n++) if (!taken.has(`pts/${n}`)) return `pts/${n}`;
}
function setUp(sh: Shell, ctx: Ctx, link: Link, tty: string | null, session: { id: number }) {
  const { visit, ip } = link, uid = sh.cred.uid;
  sh.tty = tty ?? '?'; sh.ppid = visit.pid;
  const own = visit.from === '127.0.0.1' ? '127.0.0.1' : ip;
  for (const [name, value] of [['SSH_CLIENT', `${visit.from} ${visit.port} ${link.settings.port}`], ['SSH_CONNECTION', `${visit.from} ${visit.port} ${own} ${link.settings.port}`], ['XDG_SESSION_ID', String(session.id)], ['XDG_RUNTIME_DIR', `/run/user/${uid}`], ['XDG_SESSION_TYPE', 'tty'], ['XDG_SESSION_CLASS', 'user'], ...(tty ? [['SSH_TTY', `/dev/${tty}`]] : [])]) sh.set(name, value, true);
  if (tty) sh.set('TERM', ctx.sh.env('TERM') ?? 'xterm-256color', true); else sh.vars.delete('TERM');
}
const MOTD = (kernel: string) => `Welcome to Ubuntu 24.04.5 LTS (GNU/Linux ${kernel} x86_64)\n\n * Documentation:  https://help.ubuntu.com\n * Management:     https://landscape.canonical.com\n * Support:        https://ubuntu.com/pro\n`;
// What a login is greeted with.
export async function greeting(m: Machine): Promise<string> {
  const { KERNEL } = await import('../world.ts');
  return `${m.distro === 'ubuntu' ? MOTD(KERNEL.ubuntu) : ''}${m.text('/etc/motd')}`;
}
export interface Run { command: string | null; tty: boolean; stdin: Input; quiet?: boolean; behind?: Ctx['sh']['job'] }
// Runs a command, or a login shell, for the user who came by `link`, and tells its exit status. The session ends with it.
export async function runThere(ctx: Ctx, link: Link, { command, tty: wantTty, stdin, behind }: Run): Promise<number> {
  const { m, visit, settings: s } = link, user = m.user(visit.user)!, tty = wantTty ? terminal(m) : null, session = begin(visit, tty), { host } = ctx.sh;
  const booted = m.bootedAt, before = tty ? logins(m).findLast(entry => entry.kind === 'user' && entry.user === user.name && /^(pts|tty)/.test(entry.tty)) : undefined;
  const { standing } = await import('./users-db.ts');
  const overdue = standing(m, user.name).state === 'change', out: Output = { write: text => host.write(text), tty: true };
  const plain = (fd: number): Output => tty ? out : { write: text => (ctx.io.get(fd) as Output | undefined)?.write(text), tty: false };
  const program = (user.shell || '/bin/sh').split('/').pop()!, login = command === null, isShell = /^(ba|da|)sh$/.test(program);
  if (tty) { const node = m.fs.create('c', 0o620, ROOT); node.rdev = [136, Number(tty.slice(4))]; node.uid = user.uid; node.gid = m.group('tty')?.gid ?? 5; const dir = m.fs.has('/dev/pts'); if (dir) m.fs.link(dir, tty.slice(4), node); }
  // The greeting, unless ~/.hushlogin says to keep quiet.
  if (login && !m.fs.has(`${user.home}/.hushlogin`)) {
    plain(1).write(await greeting(m));
    const zone = zoneName(m, { env: () => undefined }), wrong = tty && m.distro === 'rhel' ? logins(m).filter(entry => entry.kind === 'failed' && entry.user === user.name && entry.at >= (before?.at ?? 0) && (!before || logins(m).indexOf(entry) > logins(m).indexOf(before))) : [];
    if (wrong.length) out.write(`Last failed login: ${formatIn(zone, wrong.at(-1)!.at, '%a %b %e %H:%M:%S %Z %Y')}${wrong.at(-1)!.from ? ` from ${wrong.at(-1)!.from}` : ''} on ${wrong.at(-1)!.tty}\nThere ${wrong.length === 1 ? 'was 1 failed login attempt' : `were ${wrong.length} failed login attempts`} since the last successful login.\n`);
    if (tty && before && setting(m, 'printlastlog') !== 'no') out.write(`Last login: ${formatIn(zone, before.at, '%a %b %e %H:%M:%S %Y')}${before.from && before.from !== ':0' ? ` from ${before.from}` : ''}${m.distro === 'ubuntu' ? nl : '\n'}`);
  }
  const record: { login?: Login } = {};
  const enter = (pid: number) => { if (tty) logins(m).push(record.login = { kind: 'user', user: user.name, tty, from: visit.from, at: m.now(), pid }); };
  let status = 0, shell: Shell | null = null;
  try {
    if (login && tty && isShell && !overdue) {
      shell = await openShell(m, host, user.name, { login: true });
      shell.origin = ctx.sh;
      setUp(shell, ctx, link, tty, session);
      Object.assign(shell.process!, { tty, ppid: session.child });
      enter(shell.pid);
      status = await shell.interact(ctx.sh);
    } else {
      shell = new Shell(m, host, user);
      if (!behind) shell.base = ctx.sh.root(); else shell.job = behind;
      if (!behind && ctx.sh.job) shell.job = ctx.sh.job;
      setUp(shell, ctx, link, tty, session);
      shell.io = new Map<number, Input | Output>([[0, stdin], [1, plain(1)], [2, plain(2)]]);
      if (tty) enter(shell.pid);
      const here = shell;
      shell.process = m.spawn({ pid: shell.pid, args: login ? '-bash' : `bash -c ${command}`, comm: 'bash', ppid: session.child, uid: user.uid, tty: tty ?? '?', stat: 'Ss' });
      shell.adopt(shell.process, ctx.sh.life);
      const cwd = m.fs.has(user.home)?.type === 'd';
      if (!cwd) plain(2).write(`Could not chdir to home directory ${user.home}: No such file or directory\n`);
      status = await shell.isolated(async () => {
        if (overdue) {
          if (!tty) { plain(2).write('Password change required but no TTY available.\n'); return 1; }
          out.write('WARNING: Your password has expired.\nYou must change your password now and login again!\n');
          return here.invoke(['passwd']);
        }
        if (!isShell) {
          const found = here.find(user.shell);
          if (program === 'nologin') { plain(1).write('This account is currently not available.\n'); return 1; }
          return typeof found === 'string' ? 1 : here.exec(found.node, found.path, [user.shell]);
        }
        here.login = login; here.commandText = true; here.line = 1;
        await startup(here);
        return here.runText(command ?? await stdin.all());
      });
    }
  } catch (error) {
    if (!(error instanceof ExitShell)) throw error;
    status = error.status;
  } finally {
    if (shell) m.procs.delete(shell.pid);
    if (record.login && record.login.end === undefined) record.login.end = m.now();
    if (tty) { const dir = m.fs.has('/dev/pts'); if (dir?.entries!.has(tty.slice(4))) m.fs.unlink(`/dev/pts/${tty.slice(4)}`, ROOT); }
    finish(visit, session);
  }
  if (m.bootedAt !== booted) { ctx.err(`Connection to ${s.host} closed by remote host.${nl}`); status = 255; }
  if (tty && !s.quiet) ctx.err(`Connection to ${s.host} closed.${nl}`);
  return status;
}
