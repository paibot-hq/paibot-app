// ssh-keygen, ssh-agent, ssh-add, ssh-copy-id and ssh-keyscan. They imitate OpenSSH's commands: the keys are random bytes in its
// layout and contain no real cryptography (see ./ssh-lib.ts), so none made here is of use outside the practice shell.
import { Input, programs, Usage, type Ctx } from '../shell.ts';
import { reach } from '../state.ts';
import { FsError } from '../vfs.ts';
import { getopt } from './getopt.ts';
import { nameTrouble } from './net-lib.ts';
import { agentOf, agents, bitsOf, describe, fingerprint, hashName, isNamed, kindName, knownHosts, makeKey, openWarning, publicLine, randomart, readPrivate, readPublic, tooOpen, writePrivate, type Kind, type PrivateKey, type PublicKey } from './ssh-lib.ts';
import { connect, DEFAULT_KEYS, destination, halfOf, homeOf, runThere, settings, unlock, type Wish } from './ssh-client.ts';
import { banner, newHostKeys, serverKeys } from './ssh-server.ts';

const nl = '\r\n';
// getopt's complaints, in the words of OpenSSH's own.
export const inWords = (error: string) => { const m = /^(invalid option|option requires an argument) -- '(.)'$/.exec(error); return `${m ? `${m[1] === 'invalid option' ? 'unknown option' : m[1]} -- ${m[2]}` : 'unknown option -- -'}${nl}`; };
export const absent = (ctx: Ctx, option: string) => { ctx.err(`${ctx.name}: -${option}: このオプションは練習用の環境では使えません\n`); return 2; };
const random = (ctx: Ctx) => ctx.m.world.random.bind(ctx.m.world);

const KEYGEN = `usage: ssh-keygen [-q] [-a rounds] [-b bits] [-C comment] [-f output_keyfile]
                  [-m format] [-N new_passphrase] [-O option]
                  [-t dsa | ecdsa | ecdsa-sk | ed25519 | ed25519-sk | rsa]
                  [-w provider] [-Z cipher]
       ssh-keygen -p [-a rounds] [-f keyfile] [-m format] [-N new_passphrase]
                   [-P old_passphrase] [-Z cipher]
       ssh-keygen -i [-f input_keyfile] [-m key_format]
       ssh-keygen -e [-f input_keyfile] [-m key_format]
       ssh-keygen -y [-f input_keyfile]
       ssh-keygen -c [-a rounds] [-C comment] [-f keyfile] [-P passphrase]
       ssh-keygen -l [-v] [-E fingerprint_hash] [-f input_keyfile]
       ssh-keygen -B [-f input_keyfile]
       ssh-keygen -D pkcs11
       ssh-keygen -F hostname [-lv] [-f known_hosts_file]
       ssh-keygen -H [-f known_hosts_file]
       ssh-keygen -K [-a rounds] [-w provider]
       ssh-keygen -R hostname [-f known_hosts_file]
       ssh-keygen -r hostname [-g] [-f input_keyfile]
       ssh-keygen -M generate [-O option] output_file
       ssh-keygen -M screen [-f input_file] [-O option] output_file
       ssh-keygen -I certificate_identity -s ca_key [-hU] [-D pkcs11_provider]
                  [-n principals] [-O option] [-V validity_interval]
                  [-z serial_number] file ...
       ssh-keygen -L [-f input_keyfile]
       ssh-keygen -A [-a rounds] [-f prefix_path]
       ssh-keygen -k -f krl_file [-u] [-s ca_public] [-z version_number]
                  file ...
       ssh-keygen -Q [-l] -f krl_file [file ...]
       ssh-keygen -Y find-principals -s signature_file -f allowed_signers_file
       ssh-keygen -Y match-principals -I signer_identity -f allowed_signers_file
       ssh-keygen -Y check-novalidate -n namespace -s signature_file
       ssh-keygen -Y sign -f key_file -n namespace file [-O option] ...
       ssh-keygen -Y verify -f allowed_signers_file -I signer_identity
                  -n namespace -s signature_file [-r krl_file] [-O option]
`;
const why = (error: unknown) => { if (error instanceof FsError) return error.message; throw error; };
// A question on the terminal; a line of the input when that is not one.
async function question(ctx: Ctx, prompt: string): Promise<string | null> {
  if (ctx.in.tty) return ctx.sh.host.ask(prompt);
  ctx.out(prompt);
  return ctx.in.readLine();
}
const hidden = (ctx: Ctx, prompt: string) => ctx.sh.host.ask(prompt, { secret: true });

async function keygen(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, { list, rest, error } = getopt(args, 'ABHKLQUXceghiklopquvyC:D:E:F:I:M:N:O:P:R:V:Y:Z:a:b:f:g:m:n:r:s:t:w:z:');
  const fail = (message: string, status = 255) => { ctx.err(message + nl); return status; };
  if (error) { ctx.err(inWords(error) + KEYGEN); return 1; }
  const has = (key: string) => list.some(([k]) => k === key), get = (key: string) => list.findLast(([k]) => k === key)?.[1];
  const other = list.find(([key]) => 'BDIKLMOQUVXYghikmnrswzZ'.includes(key));
  if (other) return absent(ctx, other[0]);
  if (rest.length) { ctx.err(`Too many arguments.${nl}${KEYGEN}`); return 1; }
  if (has('b') && !/^\d+$/.test(get('b')!)) return fail(`Bits has bad value ${get('b')} (invalid)`, 1);
  const home = homeOf(ctx), me = m.user(sh.cred.uid)?.name ?? 'root', usual = m.distro === 'ubuntu' ? 'ed25519' : 'rsa', hash = /^md5$/i.test(get('E') ?? '') ? 'md5' : 'sha256';
  if (has('E') && !/^(md5|sha256)$/i.test(get('E')!)) return fail(`Invalid hash algorithm "${get('E')}"`);
  if (has('A')) {
    if (sh.cred.uid !== 0 && ['rsa', 'ecdsa', 'ed25519'].some(kind => !m.fs.has(`/etc/ssh/ssh_host_${kind}_key`))) { ctx.out('ssh-keygen: generating new host keys: RSA '); return fail('Could not save your private key in /etc/ssh/ssh_host_rsa_key: Permission denied'); }
    const made = newHostKeys(m, random(ctx));
    if (made.length) ctx.out(`ssh-keygen: generating new host keys: ${made.map(kind => `${kind.toUpperCase()} `).join('')}\n`);
    return 0;
  }
  if (has('R') || has('F') || has('H')) return hosts(ctx, get('f') ?? `${home}/.ssh/known_hosts`, { remove: get('R'), find: get('F'), print: has('l'), art: has('v') });
  const which = async () => get('f') ?? (await question(ctx, `Enter file in which the key is (${home}/.ssh/id_${usual}): `) || `${home}/.ssh/id_${usual}`);
  if (has('l') || has('y') || has('p') || has('c') || has('e')) {
    const path = await which(), node = m.fs.has(path, sh.cred, sh.cwd);
    let text = '';
    try { text = m.fs.read(path, sh.cred, sh.cwd); } catch (caught) { return fail(has('l') ? why(caught) === 'Is a directory' ? `${path} is not a public key file.` : `ssh-keygen: ${path}: ${why(caught)}` : `${path}: ${why(caught)}`); }
    if (has('l')) {
      const show = (key: PublicKey) => ctx.out(describe(key, hash) + (has('v') ? randomart(key, hash) : '')), half = text.startsWith('-----BEGIN') ? halfOf(m, node!, path, sh.cwd) : null;
      if (half) { show({ ...half, comment: half.comment || (m.fs.has(`${path}.pub`, sh.cred, sh.cwd) ? `${path}.pub` : '') }); return 0; }
      const keys = text.split('\n').flatMap(line => { const key = readPublic(line); return key ? [{ ...key, comment: /^\s*([^\s#]+)\s+(?:ssh-|ecdsa-)/.exec(line)?.[1] ?? key.comment }] : []; });
      if (!keys.length) return fail(`${path} is not a public key file.`);
      keys.forEach(show);
      return 0;
    }
    if (has('e')) {
      const half = halfOf(m, node!, path, sh.cwd);
      if (!half) return fail(`Load key "${path}": error in libcrypto`);
      ctx.out(`---- BEGIN SSH2 PUBLIC KEY ----\nComment: "${bitsOf(half)}-bit ${kindName(half)}, converted by ${me}@${m.hostname} from OpenSSH"\n${half.blob.replace(/.{70}(?=.)/g, '$&\n')}\n---- END SSH2 PUBLIC KEY ----\n`);
      return 0;
    }
    const refuse = (reason: string) => fail(has('p') ? `Failed to load key ${path}: ${reason}` : `Load key "${path}": ${reason}`);
    if (tooOpen(node!, sh.cred.uid)) { ctx.err(openWarning(path, node!.mode)); return refuse('bad permissions'); }
    let read = readPrivate(text, get('P') ?? '');
    if (!read.ok && read.why === 'format') return refuse('error in libcrypto');
    if (!read.ok && !has('P')) read = readPrivate(text, await hidden(ctx, has('p') ? 'Enter old passphrase: ' : 'Enter passphrase: ') ?? '');
    if (!read.ok) return refuse('incorrect passphrase supplied to decrypt private key');
    const { key } = read;
    if (has('y')) { ctx.out(publicLine(key.pub).replace(/ \n$/, '\n')); return 0; }
    if (has('p')) {
      if (key.pub.comment) ctx.out(`Key has comment '${key.pub.comment}'\n`);
      let phrase = get('N');
      if (phrase === undefined) {
        phrase = await hidden(ctx, 'Enter new passphrase (empty for no passphrase): ') ?? '';
        if (phrase !== (await hidden(ctx, 'Enter same passphrase again: ') ?? '')) { ctx.out('Pass phrases do not match.  Try again.\n'); return 1; }
      }
      try { m.fs.write(path, writePrivate(random(ctx), key, phrase), sh.cred, sh.cwd); } catch (caught) { return fail(`Saving key "${path}" failed: ${why(caught)}`, 1); }
      ctx.out('Your identification has been saved with the new passphrase.\n');
      return 0;
    }
    ctx.out(key.pub.comment ? `Old comment: ${key.pub.comment}\n` : 'No existing comment\n');
    const comment = get('C') ?? (await question(ctx, 'New comment: ') ?? '');
    if (comment === key.pub.comment) { ctx.out('No change to comment\n'); return 0; }
    key.pub.comment = comment;
    try { m.fs.write(path, writePrivate(random(ctx), key, get('P') ?? ''), sh.cred, sh.cwd); m.fs.write(`${path}.pub`, publicLine(key.pub), sh.cred, sh.cwd); } catch (caught) { return fail(`Saving key "${path}" failed: ${why(caught)}`, 1); }
    ctx.out(comment ? `Comment '${comment}' applied\n` : 'Comment removed\n');
    return 0;
  }

  // A new key.
  const type = (get('t') ?? usual).toLowerCase(), quiet = has('q');
  if (type.endsWith('-sk')) { ctx.err(`ssh-keygen: -t ${type}: この種類の鍵は練習用の環境では使えません\n`); return 2; }
  if (!['rsa', 'dsa', 'ecdsa', 'ed25519'].includes(type)) return fail(`unknown key type ${get('t')}`);
  const kind = type as Kind, bits = Number(get('b') ?? { rsa: 3072, dsa: 1024, ecdsa: 256, ed25519: 256 }[kind]);
  if (kind === 'rsa' && bits < 1024) return fail('Invalid RSA key length: minimum is 1024 bits');
  if (kind === 'rsa' && bits > 16384) return fail('Invalid RSA key length: maximum is 16384 bits');
  if (kind === 'dsa' && bits !== 1024) return fail('Invalid DSA key length: must be 1024 bits');
  if (kind === 'ecdsa' && ![256, 384, 521].includes(bits)) return fail('Invalid ECDSA key length: valid lengths are 256, 384 or 521 bits');
  if (!quiet) ctx.out(`Generating public/private ${kind} key pair.\n`);
  const usualPath = `${home}/.ssh/id_${kind}`;
  let path = get('f');
  if (path === undefined) {
    path = (await question(ctx, `Enter file in which to save the key (${usualPath}): `) ?? '') || usualPath;
    if (path.startsWith(`${home}/.ssh/`) && !m.fs.has(`${home}/.ssh`)) try { m.fs.mkdir(`${home}/.ssh`, 0o700, sh.cred); if (!quiet) ctx.out(`Created directory '${home}/.ssh'.${nl}`); } catch (caught) { ctx.err(`Could not create directory '${home}/.ssh': ${why(caught)}${nl}`); }
  }
  if (m.fs.has(path, sh.cred, sh.cwd)) {
    ctx.out(`${path} already exists.\n`);
    if (!/^y/i.test(await question(ctx, 'Overwrite (y/n)? ') ?? '')) return 1;
  }
  let phrase = get('N');
  while (phrase === undefined) {
    const first = await hidden(ctx, 'Enter passphrase (empty for no passphrase): '), second = await hidden(ctx, 'Enter same passphrase again: ');
    if (first === second || first === null || second === null) phrase = first ?? ''; else ctx.out('Passphrases do not match.  Try again.\n');
  }
  const key = makeKey(random(ctx), kind, bits, get('C') ?? `${me}@${m.hostname}`);
  for (const [name, data, mode] of [[path, writePrivate(random(ctx), key, phrase), 0o600], [`${path}.pub`, publicLine(key.pub), 0o644 & ~sh.umask]] as const) {
    try { if (m.fs.has(name, sh.cred, sh.cwd, false)?.type === 'f') m.fs.unlink(name, sh.cred, sh.cwd); m.fs.write(name, data, sh.cred, sh.cwd, { mode }); } catch (caught) { return fail(name === path ? `Saving key "${name}" failed: ${why(caught)}` : `Unable to save public key to ${name}: ${why(caught)}`, 1); }
  }
  if (!quiet) ctx.out(`Your identification has been saved in ${path}\nYour public key has been saved in ${path}.pub\nThe key fingerprint is:\n${fingerprint(key.pub.blob)} ${key.pub.comment}\nThe key's randomart image is:\n${randomart(key.pub)}`);
  return 0;
}
// -R, -F and -H: what known_hosts says of a host.
function hosts(ctx: Ctx, path: string, { remove, find, print, art }: { remove?: string; find?: string; print: boolean; art: boolean }): number {
  const { m, sh } = ctx, node = m.fs.has(path, sh.cred, sh.cwd);
  if (!node) { ctx.err(`Cannot stat ${path}: No such file or directory${nl}`); return 255; }
  let text: string;
  try { text = m.fs.read(path, sh.cred, sh.cwd); } catch (caught) { ctx.err(`fopen ${path}: ${why(caught)}${nl}`); return 255; }
  const entries = knownHosts(text), save = (lines: string[]) => {
    try {
      if (m.fs.has(`${path}.old`, sh.cred, sh.cwd, false)) m.fs.unlink(`${path}.old`, sh.cred, sh.cwd);
      m.fs.rename(path, `${path}.old`, sh.cred, sh.cwd);
      m.fs.write(path, lines.map(line => `${line}\n`).join(''), sh.cred, sh.cwd, { mode: 0o600 });
    } catch (caught) { ctx.err(`rename ${path} to ${path}.old: ${why(caught)}${nl}`); return 255; }
    ctx.out(`${path} updated.\nOriginal contents retained as ${path}.old\n`);
    return 0;
  };
  const lines = text.replace(/\n$/, '').split('\n').filter((line, i, all) => line !== '' || all.length > 1);
  if (find !== undefined) {
    const found = entries.filter(entry => isNamed(entry.names, find));
    for (const entry of found) ctx.out(`# Host ${find} found: line ${entry.line} \n${print ? `${find} ${kindName(entry.key)} ${fingerprint(entry.key.blob)}\n${art ? randomart(entry.key) : ''}` : `${entry.text}\n`}`);
    return found.length ? 0 : 1;
  }
  if (remove !== undefined) {
    const found = new Set(entries.filter(entry => isNamed(entry.names, remove)).map(entry => entry.line));
    for (const line of found) ctx.out(`# Host ${remove} found: line ${line}\n`);
    if (!found.size) { ctx.err(`Host ${remove} not found in ${path}${nl}`); return 0; }
    return save(lines.filter((_, i) => !found.has(i + 1)));
  }
  const open = entries.filter(entry => !entry.names.startsWith('|') && !/[*?!]/.test(entry.names));
  const status = save(lines.flatMap((line, i) => { const entry = open.find(one => one.line === i + 1); return entry ? entry.names.split(',').map(name => `${hashName(random(ctx), name)} ${entry.key.type} ${entry.key.blob}`) : [line]; }));
  if (!status && open.length) ctx.err(`WARNING: ${path}.old contains unhashed entries${nl}Delete this file to ensure privacy of hostnames${nl}`);
  return status;
}

// ssh-agent and ssh-add
async function agent(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, { list, rest, error } = getopt(args, 'cDdksE:a:O:P:t:', {}, { first: true }), has = (key: string) => list.some(([k]) => k === key);
  if (error) { ctx.err(`${inWords(error)}usage: ssh-agent [-c | -s] [-Dd] [-a bind_address] [-E fingerprint_hash]\n                 [-O option] [-P allowed_providers] [-t life]\n       ssh-agent [-a bind_address] [-E fingerprint_hash] [-O option]\n                 [-P allowed_providers] [-t life] command [arg ...]\n       ssh-agent [-c | -s] -k\n`); return 1; }
  const other = list.find(([key]) => 'DdEOP'.includes(key));
  if (other) return absent(ctx, other[0]);
  const csh = has('c'), assign = (name: string, value: string) => csh ? `setenv ${name} ${value};\n` : `${name}=${value}; export ${name};\n`;
  const stop = (pid: number) => {
    const { list: all } = agents(m), at = all.findIndex(one => one.pid === pid);
    m.procs.delete(pid);
    if (at < 0) return;
    const [{ sock }] = all.splice(at, 1), dir = sock.slice(0, sock.lastIndexOf('/'));
    if (m.fs.has(sock)) m.fs.unlink(sock, sh.cred);
    if (/^\/tmp\/ssh-/.test(dir) && m.fs.has(dir)?.entries?.size === 0) m.fs.rmdir(dir, sh.cred);
  };
  if (has('k')) {
    const text = sh.env('SSH_AGENT_PID');
    if (!text) { ctx.err('SSH_AGENT_PID not set, cannot kill agent\n'); return 1; }
    const pid = Number(text), p = m.procs.get(pid);
    if (!Number.isInteger(pid)) { ctx.err(`SSH_AGENT_PID="${text}", which is not a good PID\n`); return 1; }
    if (!p || (p.uid !== sh.cred.uid && sh.cred.uid !== 0)) { ctx.err(`kill: ${p ? 'Operation not permitted' : 'No such process'}\n`); return 1; }
    stop(pid);
    ctx.out(`${csh ? 'unsetenv SSH_AUTH_SOCK;\nunsetenv SSH_AGENT_PID;' : 'unset SSH_AUTH_SOCK;\nunset SSH_AGENT_PID;'}\necho Agent pid ${pid} killed;\n`);
    return 0;
  }
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789', { pid } = m.spawn({ args: 'ssh-agent', comm: 'ssh-agent', uid: sh.cred.uid, stat: 'Ss', rss: 3300, vsz: 7900 });
  let sock = list.findLast(([key]) => key === 'a')?.[1];
  if (sock === undefined) {
    const dir = `/tmp/ssh-${Array.from({ length: 12 }, () => letters[Math.floor(m.world.random() * letters.length)]).join('')}`;
    m.fs.mkdir(dir, 0o700, sh.cred);
    sock = `${dir}/agent.${pid - 1}`;
  }
  sock = sh.path(sock);
  try { const { dir, name } = m.fs.parent(sock, sh.cred, '/'); if (dir.entries!.has(name)) throw new FsError('EEXIST'); m.fs.write(sock, '', sh.cred, '/', { mode: 0o600 }); m.fs.has(sock)!.type = 's'; } catch (caught) { m.procs.delete(pid); ctx.err(`${why(caught) === 'File exists' ? 'unix_listener: cannot bind to path ' + sock + ': Address already in use' : `bind: ${why(caught)}`}${nl}`); return 1; }
  agents(m).list.push({ pid, sock, uid: sh.cred.uid, keys: [] });
  if (rest.length) {
    const child = sh.child();
    child.set('SSH_AUTH_SOCK', sock, true); child.set('SSH_AGENT_PID', String(pid), true);
    child.interactive = sh.interactive; child.io = new Map(ctx.io);
    try { return await child.isolated(() => child.invoke(rest, { functions: false, builtin: false })); } finally { stop(pid); }
  }
  ctx.out(`${assign('SSH_AUTH_SOCK', sock)}${assign('SSH_AGENT_PID', String(pid))}echo Agent pid ${pid};\n`);
  return 0;
}
async function add(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, { list, rest, error } = getopt(args, 'vkKlLNCcdDTxXE:e:h:H:M:m:qs:S:t:'), has = (key: string) => list.some(([k]) => k === key);
  if (error) { ctx.err(`${inWords(error)}usage: ssh-add [-cDdKkLlqvXx] [-E fingerprint_hash] [-H hostkey_file]\n               [-h destination_constraint] [-S provider] [-t life]\n               [file ...]\n       ssh-add -s pkcs11\n       ssh-add -e pkcs11\n       ssh-add -T pubkey ...\n`); return 1; }
  const other = list.find(([key]) => 'KNCTxXehHMmsS'.includes(key));
  if (other) return absent(ctx, other[0]);
  const found = agentOf(ctx);
  if (typeof found === 'string') { ctx.err(found === 'none' ? 'Could not open a connection to your authentication agent.\n' : `Error connecting to agent: ${found === 'gone' ? 'No such file or directory' : 'Connection refused'}\n`); return 2; }
  const life = list.findLast(([key]) => key === 't')?.[1], span = life === undefined ? null : /^(\d+[smhdw]?)+$/i.test(life) ? [...life.matchAll(/(\d+)([smhdw]?)/gi)].reduce((n, [, count, unit]) => n + Number(count) * ({ m: 60, h: 3600, d: 86400, w: 604800 }[unit.toLowerCase()] ?? 1), 0) : 0;
  if (span === 0) { ctx.err('Invalid lifetime\n'); return 1; }
  if (has('l') || has('L')) {
    if (!found.keys.length) { ctx.out('The agent has no identities.\n'); return 1; }
    for (const key of found.keys) ctx.out(has('L') ? publicLine(key) : describe(key, /^md5$/i.test(list.findLast(([key_]) => key_ === 'E')?.[1] ?? '') ? 'md5' : 'sha256'));
    return 0;
  }
  if (has('D')) { found.keys = []; if (!has('q')) ctx.err('All identities removed.\n'); return 0; }
  const usual = DEFAULT_KEYS.filter(name => name !== 'id_xmss').map(name => `${homeOf(ctx)}/.ssh/${name}`), names = rest.length ? rest : usual.filter(path => m.fs.has(path, sh.cred));
  let status = names.length ? 0 : 1;
  for (const path of names) {
    const node = m.fs.has(path, sh.cred, sh.cwd);
    if (!node) { ctx.err(has('d') ? `Bad key file ${path}: No such file or directory\n` : `${path}: No such file or directory\n`); status = 1; continue; }
    if (has('d')) {
      const pub = halfOf(m, node, path, sh.cwd), at = found.keys.findIndex(key => key.blob === pub?.blob);
      if (!pub) { ctx.err(`Bad key file ${path}: invalid format\n`); status = 1; } else if (at < 0) { ctx.err(`Could not remove identity "${path}": agent refused operation\n`); status = 1; } else { found.keys.splice(at, 1); if (!has('q')) ctx.err(`Identity removed: ${path} ${kindName(pub)} (${pub.comment || path})\n`); }
      continue;
    }
    if (!m.fs.can(node, 4, sh.cred)) { ctx.err(`Could not open file ${path}: Permission denied\n`.replace('Could not open file ', '')); status = 1; continue; }
    if (!tooOpen(node, sh.cred.uid)) { const read = readPrivate(m.fs.text(node)); if (!read.ok && read.why === 'format') { ctx.err(`Error loading key "${path}": error in libcrypto\n`); status = 1; continue; } }
    const key: PrivateKey | null = await unlock(ctx, path, again => again ? `Bad passphrase, try again for ${path}: ` : `Enter passphrase for ${path}: `, { load: false, ask: (_, prompt) => hidden(ctx, prompt) });
    if (!key) { status = 1; continue; }
    found.keys = [...found.keys.filter(one => one.blob !== key.pub.blob), { ...key.pub, comment: key.pub.comment || path, path, ...(span && { until: m.now() + span * 1000 }) }];
    if (!has('q')) ctx.err(`Identity added: ${path} (${key.pub.comment || path})\n${span ? `Lifetime set to ${span} seconds\n` : ''}${has('c') ? 'The user must confirm each use of the key\n' : ''}`);
  }
  return status;
}

async function copyId(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, me = '/usr/bin/ssh-copy-id', info = (text: string) => ctx.err(`${me}: INFO: ${text}\n`);
  const usage = () => { ctx.err(`Usage: ${me} [-h|-?|-f|-n|-s|-x] [-i [identity_file]] [-p port] [-F alternative ssh_config file] [-t target_path] [[-o <ssh -o options>] ...] [user@]hostname\n\t-f: force mode -- copy keys without trying to check if they are already installed\n\t-n: dry run    -- no keys are actually copied\n\t-s: use sftp   -- use sftp instead of executing remote-commands. Can be useful if the remote only allows sftp\n\t-x: debug      -- enables -x in this shell, for debugging\n\t-h|-?: print this help\n`); return 1; };
  const { list, rest, error } = getopt(args, 'i:o:p:F:t:fnsxh?', {}, { first: true });
  if (error) { ctx.err(`${error.replace(/^invalid option -- '(.)'$/, 'Illegal option -$1').replace(/^option requires an argument -- '(.)'$/, 'No arg for -$1 option').replace(/^unrecognized option.*/, 'Illegal option --')}\n`); return usage(); }
  const has = (key: string) => list.some(([k]) => k === key), get = (key: string) => list.findLast(([k]) => k === key)?.[1];
  if (has('h') || has('?')) return usage();
  if (has('s') || has('x')) return absent(ctx, has('s') ? 's' : 'x');
  const chosen: { file?: string } = {};
  const use = (path: string): boolean => {
    const file = chosen.file = path.endsWith('.pub') ? path : `${path}.pub`;
    for (const name of has('f') ? [file] : [file, file.replace(/\.pub$/, '')]) {
      const node = m.fs.has(name, sh.cred, sh.cwd);
      if (node && m.fs.can(node, 4, sh.cred)) continue;
      ctx.out(`\n${me}: ERROR: failed to open ID file '${name}': ${node ? 'Permission denied' : 'No such file'}\n${name === file ? '' : `(to install the contents of '${file}' anyway, look at the -f option)\n`}`);
      return false;
    }
    info(`Source of key(s) to be installed: "${file}"`);
    return true;
  };
  const dir = m.fs.has(`${homeOf(ctx)}/.ssh`, sh.cred), newest = dir?.type === 'd' && m.fs.can(dir, 4, sh.cred) ? m.fs.list(dir).filter(name => /^id.*\.pub$/.test(name) && !name.endsWith('-cert.pub')).map(name => `${homeOf(ctx)}/.ssh/${name}`).sort((a, b) => m.fs.has(b)!.mtime - m.fs.has(a)!.mtime)[0] : undefined;
  if (has('i')) { if (!use(get('i')!)) return 1; }
  if (!rest.length) return usage();
  if (rest.length !== 1) { ctx.err(`${me}: ERROR: Too many arguments.  Expecting a target hostname, got: \n\n`); return usage(); }
  const held = has('i') ? null : agentOf(ctx);
  let keys: string[] = held && typeof held !== 'string' ? held.keys.map(key => publicLine(key).trim()) : [];
  if (!keys.length) {
    if (!has('i')) { if (!newest) { ctx.err(`${me}: ERROR: No identities found\n`); return 1; } if (!use(newest)) return 1; }
    keys = m.fs.read(chosen.file!, sh.cred, sh.cwd).split('\n').filter(line => line.trim() !== '');
    if (!keys.length) { ctx.err(`${me}: ERROR: No identities found\n`); return 1; }
  }
  const to = destination(rest[0]), wish: Wish = { ...to, port: get('p') ?? to.port, options: list.filter(([key]) => key === 'o').map(([, value]) => value), config: get('F') };
  // The first connection only asks the other end which version it has; a new host is asked about here.
  const silent: Ctx = { ...ctx, err: () => {}, out: () => {} };
  try { await connect(silent, { ...settings(silent, wish), password: false, pubkey: false }); } catch (caught) { if (!(caught instanceof Usage)) throw caught; }
  if (!has('f')) {
    info('attempting to log in with the new key(s), to filter out any that are already installed');
    const left: string[] = [];
    for (const line of keys) {
      // What this first try prints is only looked at, not shown.
      let said = '';
      const quiet: Ctx = { ...ctx, err: text => { said += text; }, out: () => {} };
      let link;
      try { const s = settings(quiet, wish); link = await connect(quiet, { ...s, password: false, only: true, quiet: false, verbose: false, identities: chosen.file ? [{ path: chosen.file.replace(/\.pub$/, '') }] : s.identities }); } catch (caught) { said += (caught as Error).message; link = 255; }
      if (typeof link !== 'number') { await runThere(quiet, link, { command: 'exit', tty: false, stdin: new Input() }); continue; }
      if (!said.includes('Permission denied')) { ctx.err(`\n${me}: ${said.replace(/\n$/, '').split('\n').map(text => `ERROR: ${text}`).join('\n')}\n\n`); return 1; }
      left.push(line);
    }
    if (!left.length) { ctx.err(`\n${me}: WARNING: All keys were skipped because they already exist on the remote system.\n\t\t(if you think this is a mistake, you may want to use -f option)\n\n`); return 0; }
    keys = left;
    info(`${keys.length} key(s) remain to be installed -- if you are prompted now it is to install the new keys`);
  }
  if (has('n')) { ctx.out(`=-=-=-=-=-=-=-=\nWould have added the following key(s):\n\n${keys.join('\n')}\n=-=-=-=-=-=-=-=\n`); return 0; }
  const link = await connect(ctx, settings(ctx, wish));
  if (typeof link === 'number') return 1;
  const target = get('t') ?? '.ssh/authorized_keys';
  const install = `cd; umask 077; mkdir -p "$(dirname '${target}')" && { [ -z "$(tail -c1 '${target}' 2>/dev/null)" ] || echo >> '${target}'; } && cat >> '${target}'`;
  const status = await runThere(ctx, link, { command: install, tty: false, stdin: new Input(`${keys.join('\n')}\n`) });
  if (status) return 1;
  const quote = (text: string) => `'${text.replace(/'/g, "'\\''")}'`, options = list.filter(([key]) => key === 'o' || key === 'F').map(([key, value]) => `-${key} ${quote(value)} `).join('');
  ctx.out(`\nNumber of key(s) added: ${keys.length}\n\nNow try logging into the machine, with:   "ssh${has('p') ? ` -p ${get('p')}` : ''} ${options}${quote(rest[0])}"\nand check to make sure that only the key(s) you wanted were added.\n\n`);
  return 0;
}

function keyscan(ctx: Ctx, args: string[]): number {
  const { m } = ctx, { list, rest, error } = getopt(args, 'cDHv46O:p:T:t:f:'), get = (key: string) => list.findLast(([k]) => k === key)?.[1];
  if (error || (!rest.length && get('f') === undefined)) { ctx.err(`${error ? inWords(error) : ''}usage: ssh-keyscan [-46cDHv] [-f file] [-O option] [-p port] [-T timeout]\n                   [-t type] [host | addrlist namelist]\n`); return 1; }
  const other = list.find(([key]) => 'cDOf'.includes(key));
  if (other) return absent(ctx, other[0]);
  const port = Number(get('p') ?? 22), types = (get('t') ?? 'rsa,ecdsa,ed25519').split(',');
  let status = 1;
  for (const name of rest) {
    const found = reach(m, name, port);
    if (!found.ok && found.why === 'dns') { for (let i = 0; i < (get('t') ? types.length : 5); i++) ctx.err(`getaddrinfo ${name}: ${nameTrouble(m, name)}${nl}`); continue; }
    if (!found.ok || !found.machine) continue;
    for (let i = 0; i < (get('t') ? types.length : 5); i++) ctx.err(`# ${name}:${port} SSH-2.0-${banner(found.machine)}\n`);
    for (const type of types) {
      const key = serverKeys(found.machine).find(one => kindName(one).toLowerCase() === type.toLowerCase());
      if (!key) continue;
      const shown = port === 22 ? name : `[${name}]:${port}`;
      ctx.out(`${list.some(([k]) => k === 'H') ? hashName(random(ctx), shown) : shown} ${key.type} ${key.blob}\n`);
      status = 0;
    }
  }
  return status;
}
programs({ 'ssh-keygen': keygen, 'ssh-agent': agent, 'ssh-add': add, 'ssh-copy-id': copyId, 'ssh-keyscan': keyscan });
