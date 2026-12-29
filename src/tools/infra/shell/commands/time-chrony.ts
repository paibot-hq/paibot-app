// chronyc: how chronyd keeps the clock right (AlmaLinux).
import { programs, type Ctx } from '../shell.ts';
import { UNIT_CHECKS } from '../state.ts';
import { formatIn } from '../zone.ts';
import { answering, clocks, ntpOn, root } from './time-lib.ts';

const KNOWN = new Set(['server', 'pool', 'peer', 'sourcedir', 'confdir', 'include', 'driftfile', 'makestep', 'rtcsync', 'allow', 'deny', 'cmdallow', 'cmddeny', 'keyfile', 'ntsdumpdir', 'leapsectz', 'logdir', 'log', 'local', 'maxupdateskew', 'minsources', 'hwtimestamp', 'authselectmode', 'bindaddress', 'bindcmdaddress', 'cmdport', 'port', 'user', 'maxdistance', 'rtcfile', 'rtconutc', 'logbanner', 'logchange', 'smoothtime', 'corrtimeratio', 'maxslewrate', 'maxchange', 'dumpdir', 'pidfile', 'initstepslew', 'manual', 'sched_priority', 'lock_all', 'refclock', 'stratumweight', 'combinelimit', 'reselectdist', 'ntsservercert', 'ntsserverkey', 'clientloglimit', 'noclientlog', 'ratelimit']);
UNIT_CHECKS['chronyd.service'] = m => {
  const lines = m.text('/etc/chrony.conf').split('\n');
  for (const [i, line] of lines.entries()) {
    const [word, ...rest] = line.replace(/^\s*[!;#%].*/, '').trim().split(/\s+/);
    if (word && !KNOWN.has(word.toLowerCase())) return [`Fatal error : Invalid directive at line ${i + 1} in file /etc/chrony.conf`];
    if (['server', 'pool', 'peer'].includes(word) && !rest.length) return [`Fatal error : Could not parse ${word} directive at line ${i + 1} in file /etc/chrony.conf`];
  }
  return null;
};

const LEGEND = `
  .-- Source mode  '^' = server, '=' = peer, '#' = local clock.
 / .- Source state '*' = current best, '+' = combined, '-' = not combined,
| /             'x' = may be in error, '~' = too variable, '?' = unusable.
||                                                 .- xxxx [ yyyy ] +/- zzzz
||      Reachability register (octal) -.           |  xxxx = adjusted offset,
||      Log2(Polling interval) --.      |          |  yyyy = measured offset,
||                                \\     |          |  zzzz = estimated error.
||                                 |    |           \\
`;
const STATS = `                             .- Number of sample points in measurement set.
                            /    .- Number of residual runs with same sign.
                           |    /    .- Length of measurement set (time).
                           |   |    /      .- Est. clock freq error (ppm).
                           |   |   |      /           .- Est. error in freq.
                           |   |   |     |           /         .- Est. offset.
                           |   |   |     |          |          |   On the -.
                           |   |   |     |          |          |   samples. \\
                           |   |   |     |          |          |             |
`;
const COMMANDS = 'tracking sources sourcestats activity makestep online offline burst clients ntpdata help exit quit'.split(' ');
const hex = (ip: string) => ip.split('.').map(part => Number(part).toString(16).padStart(2, '0')).join('').toUpperCase();
// One command of chronyc's own language. Its status, or null to leave.
function run(ctx: Ctx, words: string[], numbers: boolean): number | null {
  const { m } = ctx, [asked = '', ...rest] = words, verbose = rest.includes('-v'), hits = COMMANDS.filter(name => name === asked), [verb] = hits.length ? hits : COMMANDS.filter(name => asked && name.startsWith(asked));
  if (!asked) return 0;
  if (!verb) { ctx.out('Unrecognized command\n'); return 1; }
  if (verb === 'exit' || verb === 'quit') return null;
  if (verb === 'help') { ctx.out('System clock:\ntracking                    時計のずれと、合わせている相手を表示する\nmakestep                    ずれを一度に直す（root）\n\nTime sources:\nsources [-v]                時刻をたずねているサーバーを表示する（-v は見方つき）\nsourcestats [-v]            そのサーバーとのずれの統計を表示する\nactivity                    つながっているサーバーの数を表示する\n'); return 0; }
  if (!ntpOn(m)) { ctx.out('506 Cannot talk to daemon\n'); return 1; }
  const found = answering(m), all = (clocks(m).servers ?? []).length, [best] = found;
  if (verb === 'makestep') {
    if (!root(ctx)) { ctx.out('501 Not authorised\n'); return 1; }
    ctx.out('200 OK\n'); if (best) m.setClock(0);
    return 0;
  }
  if (verb === 'activity') { ctx.out(`200 OK\n${found.length} sources online\n0 sources offline\n0 sources doing burst (return to online)\n0 sources doing burst (return to offline)\n${all - found.length} sources with unknown address\n`); return 0; }
  if (verb === 'sources') {
    ctx.out(`${verbose ? LEGEND : ''}MS Name/IP address         Stratum Poll Reach LastRx Last sample               \n${'='.repeat(79)}\n`);
    found.forEach((one, i) => ctx.out(`^${i ? '+' : '*'} ${(numbers ? one.ip : one.name).slice(0, 27).padEnd(27)}   2  10   377   ${String(312 + i * 41).padStart(3)}   +${123 + i * 57}us[ +${141 + i * 57}us] +/-   ${12 + i * 3}ms\n`));
    return 0;
  }
  if (verb === 'sourcestats') {
    ctx.out(`${verbose ? STATS : ''}Name/IP Address            NP  NR  Span  Frequency  Freq Skew  Offset  Std Dev\n${'='.repeat(78)}\n`);
    found.forEach((one, i) => ctx.out(`${(numbers ? one.ip : one.name).slice(0, 25).padEnd(25)}  ${String(12 - i).padStart(2)}   7   86m     -0.002      0.041    +${9 + i}us    61us\n`));
    return 0;
  }
  if (verb === 'tracking') {
    const off = m.skew / 1000, at = best ? m.world.now() - 312_000 : 0;
    for (const [label, text] of [
      ['Reference ID', best ? `${hex(best.ip)} (${best.name})` : '00000000 ()'], ['Stratum', best ? '3' : '0'], ['Ref time (UTC)', formatIn('UTC', at, '%a %b %d %H:%M:%S %Y')],
      ['System time', `${(best ? Math.abs(off) || 0.000012846 : 0).toFixed(9)} seconds ${off < 0 || !best || !off ? off < 0 || !off && best ? 'slow' : 'fast' : 'fast'} of NTP time`], ['Last offset', `${best ? '+0.000018204' : '+0.000000000'} seconds`], ['RMS offset', `${best ? '0.000142371' : '0.000000000'} seconds`],
      ['Frequency', best ? '12.345 ppm slow' : '0.000 ppm slow'], ['Residual freq', best ? '+0.002 ppm' : '+0.000 ppm'], ['Skew', best ? '0.041 ppm' : '0.000 ppm'], ['Root delay', `${best ? '0.001204837' : '1.000000000'} seconds`], ['Root dispersion', `${best ? '0.011382914' : '1.000000000'} seconds`],
      ['Update interval', best ? '1035.6 seconds' : '0.0 seconds'], ['Leap status', best ? 'Normal' : 'Not synchronised'],
    ]) ctx.out(`${label.padEnd(16)}: ${text}\n`);
    return 0;
  }
  ctx.err(`chronyc: ${verb}: このコマンドは練習用の環境では使えません\n`);
  return 2;
}
programs({
  async chronyc(ctx, args) {
    let numbers = false;
    while (args[0]?.startsWith('-')) {
      const arg = args.shift()!;
      if (arg === '-n') numbers = true;
      else if (arg === '-v' || arg === '--version') { ctx.out('chronyc (chrony) version 4.6.1 (+READLINE +SECHASH +IPV6 +DEBUG)\n'); return 0; }
      else if (arg === '--help') { ctx.out('Usage: chronyc [オプション]... [コマンド]...\n時刻合わせのサービス（chronyd）の様子を見る。コマンドは chronyc help で見られる。\n\n  -n		名前の代わりに IP アドレスで表示する\n  -v, --version	バージョンを表示する\n'); return 0; }
      else if (['-4', '-6', '-N', '-c', '-e', '-m', '-h', '-p'].includes(arg)) { ctx.err(`chronyc: ${arg}: このオプションは練習用の環境では使えません\n`); return 2; }
      else { ctx.err(`chronyc: ${arg.startsWith('--') ? `unrecognized option '${arg}'` : `invalid option -- '${arg[1]}'`}\n`); return 1; }
    }
    if (args.length) return run(ctx, args, numbers) ?? 0;
    // Its own prompt.
    ctx.out('chrony version 4.6.1\nCopyright (C) 1997-2003, 2007, 2009-2024 Richard P. Curnow and others\nchrony comes with ABSOLUTELY NO WARRANTY.  This is free software, and\nyou are welcome to redistribute it under certain conditions.  See the\nGNU General Public License version 2 for details.\n\n');
    for (;;) {
      const line = await ctx.sh.host.ask('chronyc> ');
      if (line === null) { ctx.out('\n'); return 0; }
      if (run(ctx, line.trim().split(/\s+/), numbers) === null) return 0;
    }
  },
});
