// ssh between the practice computers, and with it the family: ./ssh-keys.ts (ssh-keygen, ssh-agent, ssh-add, ssh-copy-id, ssh-keyscan),
// ./ssh-copy.ts (scp, sftp) and ./ssh-server.ts (sshd). All of it imitates the commands and contains no real cryptography: nothing is
// encrypted, no network is used, and the keys are random bytes in OpenSSH's layout (see ./ssh-lib.ts).
import type { Machine, Process } from '../machine.ts';
import { Input, Killed, programs, type Ctx, type Job } from '../shell.ts';
import { listeners, listening } from '../state.ts';
import { getopt } from './getopt.ts';
import './ssh-copy.ts';
import { connect, DEFAULT_KEYS, destination, runThere, settings, type Link, type Settings } from './ssh-client.ts';
import { absent, inWords } from './ssh-keys.ts';
import { begin, finish, setting, versionOf } from './ssh-server.ts';

const nl = '\r\n';
const USAGE = `usage: ssh [-46AaCfGgKkMNnqsTtVvXxYy] [-B bind_interface] [-b bind_address]
           [-c cipher_spec] [-D [bind_address:]port] [-E log_file]
           [-e escape_char] [-F configfile] [-I pkcs11] [-i identity_file]
           [-J destination] [-L address] [-l login_name] [-m mac_spec]
           [-O ctl_cmd] [-o option] [-P tag] [-p port] [-R address]
           [-S ctl_path] [-W host:port] [-w local_tun[:remote_tun]]
           destination [command [argument ...]]
       ssh [-Q query_option]
`;
const OPTIONS = '1246ab:c:e:fgi:kl:m:no:p:qstvxAB:CD:E:F:GI:J:KL:MNO:P:Q:R:S:TVw:W:XYy';

// -L [address:]port:host:hostport
interface Forward { addr?: string; port: number; host: string; to: number }
function forward(text: string, shared: boolean, any = false): Forward | null {
  const m = /^(?:(\[[^\]]*\]|[^:]*):)?(\d+):(\[[^\]]+\]|[^:]+):(\d+)$/.exec(text);
  if (!m || Number(m[2]) > 65535 || Number(m[4]) > 65535 || !(any || Number(m[2]))) return null;
  return { addr: m[1] === undefined ? shared ? undefined : '127.0.0.1' : ['', '*', '0.0.0.0'].includes(m[1]) ? undefined : m[1] === 'localhost' ? '127.0.0.1' : m[1], port: Number(m[2]), host: m[3], to: Number(m[4]) };
}
// Opens the ports on this computer; false when one could not be had.
function openPorts(ctx: Ctx, link: Link, list: Forward[], pid: number): boolean {
  let all = true;
  for (const { addr, port, host, to } of list) {
    const taken = listening(ctx.m).some(entry => entry.proto === 'tcp' && entry.port === port && (!entry.addr || !addr || entry.addr === addr)), low = port < 1024 && ctx.sh.cred.uid !== 0;
    if (taken || low) {
      ctx.err(`bind [${addr ?? '0.0.0.0'}]:${port}: ${low ? 'Permission denied' : 'Address already in use'}${nl}channel_setup_fwd_listener_tcpip: cannot listen to port: ${port}${nl}Could not request local forwarding.${nl}`);
      all = false;
      continue;
    }
    // Where the other end may not forward, the port opens but leads nowhere.
    const allowed = /^(yes|all|local)$/i.test(setting(link.m, 'allowtcpforwarding', link.visit.user, link.visit.from));
    listeners(ctx.m).push({ proto: 'tcp', port, ...(addr && { addr }), pid, comm: 'ssh', inbox: '', done: false, via: { machine: link.m.hostname, host, port: allowed ? to : 0 } });
  }
  return all;
}
// -R: the port is opened at the other end, by its sshd, and what comes there is brought here.
function openThere(ctx: Ctx, link: Link, list: Forward[]): boolean {
  const { m, visit } = link, allowed = /^(yes|all|remote)$/i.test(setting(m, 'allowtcpforwarding', visit.user, visit.from)), wide = setting(m, 'gatewayports', visit.user, visit.from);
  let all = true;
  for (const { addr, port: asked, host, to } of list) {
    const port = asked || 32768 + Math.floor(m.world.random() * 28000), at = wide === 'yes' || (wide === 'clientspecified' && !addr) ? undefined : wide === 'clientspecified' ? addr : '127.0.0.1';
    const taken = listening(m).some(entry => entry.proto === 'tcp' && entry.port === port && (!entry.addr || !at || entry.addr === at));
    if (!allowed || taken || (port < 1024 && m.user(visit.user)?.uid !== 0)) { ctx.err(`${link.settings.failForward ? 'Error' : 'Warning'}: remote port forwarding failed for listen port ${asked}${nl}`); all = false; continue; }
    if (!asked) ctx.err(`Allocated port ${port} for remote forward to ${host}:${to}${nl}`);
    listeners(m).push({ proto: 'tcp', port, ...(at && { addr: at }), pid: visit.pid, comm: 'sshd', inbox: '', done: false, via: { machine: ctx.m.hostname, host, port: to } });
  }
  return all;
}
function closePorts(ctx: Ctx, pid: number, link: Link) { shut(ctx.m, pid); shut(link.m, link.visit.pid); }
function shut(m: Machine, pid: number) {  const list = listeners(m); for (let i = list.length - 1; i >= 0; i--) if (list[i].via && list[i].pid === pid) list.splice(i, 1); }

function show(ctx: Ctx, s: Settings) {
  const one = (key: string, fallback: string) => s.all.get(key)?.[0] ?? fallback;
  const lines: [string, string][] = [['host', s.given], ['user', s.user], ['hostname', s.host], ['port', String(s.port)], ['batchmode', s.batch ? 'yes' : 'no'], ['compression', one('compression', 'no')], ['exitonforwardfailure', s.failForward ? 'yes' : 'no'], ['hashknownhosts', s.hash ? 'yes' : 'no'], ['identitiesonly', s.only ? 'yes' : 'no'], ['kbdinteractiveauthentication', one('kbdinteractiveauthentication', 'yes')], ['passwordauthentication', s.password ? 'yes' : 'no'], ['pubkeyauthentication', s.pubkey ? 'true' : 'false'], ['stricthostkeychecking', { yes: 'true', no: 'false', ask: 'ask', 'accept-new': 'accept-new' }[s.strict]], ['numberofpasswordprompts', String(s.tries)], ['serveralivecountmax', one('serveralivecountmax', '3')], ['serveraliveinterval', one('serveraliveinterval', '0')], ['loglevel', s.verbose ? 'VERBOSE' : s.quiet ? 'QUIET' : 'INFO'],
    ...(s.identities.length ? s.identities.map(({ path }) => path) : DEFAULT_KEYS.map(name => `~/.ssh/${name}`)).map((path): [string, string] => ['identityfile', path]), ...s.forwards.map((text): [string, string] => ['localforward', text.replace(':', ' ')]), ...s.remotes.map((text): [string, string] => ['remoteforward', text.replace(':', ' ')]), ['userknownhostsfile', `${s.files.join(' ')}${s.files.length === 1 ? ` ${s.files[0]}2` : ''}`], ['connecttimeout', s.timeout ? String(s.timeout) : 'none'], ['requesttty', s.tty ?? 'auto']];
  for (const [key, value] of lines) ctx.out(`${key} ${value}\n`);
}

async function ssh(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, usage = (before = '') => { ctx.err(before + USAGE); return 255; };
  // Options may stand on both sides of the host.
  const first = getopt(args, OPTIONS, {}, { first: true });
  if (first.error) return usage(inWords(first.error));
  const second = getopt(first.rest.slice(1), OPTIONS, {}, { first: true });
  if (second.error) return usage(inWords(second.error));
  const list = [...first.list, ...second.list], words = second.rest, has = (key: string) => list.some(([k]) => k === key), get = (key: string) => list.find(([k]) => k === key)?.[1], every = (key: string) => list.filter(([k]) => k === key).map(([, value]) => value);
  if (has('V')) { ctx.err(`${versionOf(m)}\n`); return 0; }
  const other = list.find(([key]) => 'AbBDeEIJmMOQsSwWc'.includes(key) || (key === 'R' && /^\d+$/.test(get('R')!)));
  if (has('P') && m.distro === 'rhel') return usage('unknown option -- P\n');
  if (other) return absent(ctx, other[0]);
  if (!first.rest.length) return usage();
  if (has('p') && !(/^\d+$/.test(get('p')!) && Number(get('p')) > 0 && Number(get('p')) < 65536)) { ctx.err(`Bad port '${get('p')}'\n`); return 255; }
  const wrong = every('L').find(text => !forward(text, has('g')));
  if (wrong !== undefined) { ctx.err(`Bad local forwarding specification '${wrong}'\n`); return 255; }
  const lost = every('R').find(text => !forward(text, true, true));
  if (lost !== undefined) { ctx.err(`Bad remote forwarding specification '${lost}'\n`); return 255; }
  const to = destination(first.rest[0]);
  const s = settings(ctx, { host: to.host, user: to.user ?? get('l'), port: get('p') ?? to.port, identities: every('i'), options: every('o'), forwards: every('L'), remotes: every('R'), config: get('F'), quiet: has('q'), verbose: has('v') });
  if (has('G')) { show(ctx, s); return 0; }
  const none = has('N'), away = has('f'), command = none ? null : words.length ? words.join(' ') : s.command ?? null;
  if (away && !none && command === null) { ctx.err(`Cannot fork into background without a command to execute.${nl}`); return 255; }
  const force = every('t').length + (s.tty === 'force' ? 2 : s.tty === 'yes' ? 1 : 0), keyboard = ctx.in.tty && !sh.job?.behind && !has('n') && !away;
  let tty = !none && !has('T') && s.tty !== 'no' && (command === null || force > 0);
  if (tty && !keyboard && force < 2) { tty = false; if (!has('n') && !away) ctx.err(`Pseudo-terminal will not be allocated because stdin is not a terminal.${nl}`); }
  const forwards = s.forwards.map(text => forward(text, has('g'))).filter((one): one is Forward => one !== null), remotes = s.remotes.map(text => forward(text, true, true)).filter((one): one is Forward => one !== null);

  const link = await connect(ctx, s);
  if (typeof link === 'number') return link;
  if (away) {
    const p = m.spawn({ args: sh.running?.args ?? `ssh ${args.join(' ')}`, comm: 'ssh', uid: sh.cred.uid, stat: 'Ss', rss: 6200, vsz: 13000 });
    if (!(openPorts(ctx, link, forwards, p.pid) && openThere(ctx, link, remotes)) && s.failForward) { closePorts(ctx, p.pid, link); m.procs.delete(p.pid); return 255; }
    behind(ctx, link, p, command);
    return 0;
  }
  const pid = sh.running?.pid ?? sh.pid;
  if (!(openPorts(ctx, link, forwards, pid) && openThere(ctx, link, remotes)) && s.failForward) { closePorts(ctx, pid, link); return 255; }
  try {
    if (none) {
      const session = begin(link.visit, null);
      // Until Ctrl+C. Where time jumps (tests) that is at once.
      try { if (sh.host.instant && !sh.job?.behind) throw new Killed(2); await sh.wait(Infinity); } catch (error) { if (!(error instanceof Killed) || error.signal !== 2) throw error; sh.host.write(`${sh.caret}\n`); } finally { finish(link.visit, session); }
      return 255;
    }
    // ssh takes the whole of its input, whether or not the command at the other end reads it.
    const stdin = has('n') ? new Input() : keyboard ? ctx.in : new Input(await ctx.in.all());
    return await runThere(ctx, link, { command, tty, stdin });
  } finally { closePorts(ctx, pid, link); }
}
// -f: goes on by itself once the login is done, until its command ends or it is killed.
function behind(ctx: Ctx, link: Link, p: Process, command: string | null) {
  const { m } = ctx, end = () => { closePorts(ctx, p.pid, link); m.procs.delete(p.pid); };
  if (command === null) {
    const session = begin(link.visit, null);
    p.signal = signal => { if ([17, 18, 23, 28].includes(signal)) return; end(); finish(link.visit, session); };
    return;
  }
  const job: Job = { id: 0, src: p.args, process: p, state: 'Running', status: 0, done: Promise.resolve(0), behind: true };
  void runThere(ctx, link, { command, tty: false, stdin: new Input(), behind: job }).then(end, end);
}
programs({
  ssh,
  // Which terminal this is: told by its input.
  tty(ctx, args) {
    const wrong = (text: string) => { ctx.err(`tty: ${text}\nTry 'tty --help' for more information.\n`); return 2; };
    const odd = args.find(arg => arg.startsWith('-') && !['-s', '--silent', '--quiet', '--'].includes(arg)), more = args.find(arg => !arg.startsWith('-'));
    if (odd) return wrong(odd.startsWith('--') ? `unrecognized option '${odd}'` : `invalid option -- '${odd.replace(/^-s*/, '')[0]}'`);
    if (more !== undefined) return wrong(`extra operand ‘${more}’`);
    const on = ctx.in.tty && ctx.sh.tty !== '?';
    if (!args.some(arg => /^(-s|--silent|--quiet)$/.test(arg))) ctx.out(on ? `/dev/${ctx.sh.tty}\n` : 'not a tty\n');
    return on ? 0 : 1;
  },
});
