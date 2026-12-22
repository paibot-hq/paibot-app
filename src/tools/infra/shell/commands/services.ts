// systemctl and what goes with it: systemd-analyze, shutdown and its kin, runlevel, loginctl. ./systemd.ts does the work.
import { SIGNALS, type Machine } from '../machine.ts';
import { ExitShell, Usage, type Ctx, type Output } from '../shell.ts';
import { globRegex } from '../expand.ts';
import { journal, log, services, UNIT_HUP, type Unit } from '../state.ts';
import { FsError, ROOT } from '../vfs.ts';
import { prepare, sbin } from '../world.ts';
import { entryLine, seesLog } from './logs.ts';
import { nextElapse, normalForm, parseCalendar } from './systemd-calendar.ts';
import { ago, bold, ellipsize, green, grey, moment, NEEDS_AUTH, page, parseSpan, plainText, red, roughly, span, stamp, table, yellow, type Column } from './systemd-lib.ts';
import {
  arm, boot, changedOnDisk, configOf, defaultTarget, descendants, disable, disksLog, enable, enabledState, ETC, exitText, fullName, installUnits, kindOf, LIB, locate, nextTrigger, onExit, order, ORDER, parseUnitFile, presetOf, reload, reloadQuietly,
  reloadUnit, restart as restartMachine, runOf, start, stop, systemd, targetOf, unitFiles, unitOf, value, values, wants, words, type Config, type Outcome, type Shutdown,
} from './systemd.ts';
import { options, textPrograms, type Options } from './text-lib.ts';
import { editText } from './vi.ts';

export const VERSION = (m: Machine) => m.distro === 'ubuntu' ? 'systemd 255 (255.4-1ubuntu8.12)\n+PAM +AUDIT +SELINUX +APPARMOR +IMA +SMACK +SECCOMP +GCRYPT -GNUTLS +OPENSSL +ACL +BLKID +CURL +ELFUTILS +FIDO2 +IDN2 -IDN +IPTC +KMOD +LIBCRYPTSETUP +LIBFDISK +PCRE2 -PWQUALITY +P11KIT +QRENCODE +TPM2 +BZIP2 +LZ4 +XZ +ZLIB +ZSTD -BPF_FRAMEWORK -XKBCOMMON +UTMP +SYSVINIT default-hierarchy=unified\n'
  : 'systemd 252 (252-51.el9_6.1.alma.1)\n+PAM +AUDIT +SELINUX -APPARMOR +IMA +SMACK +SECCOMP +GCRYPT +GNUTLS +OPENSSL +ACL +BLKID +CURL +ELFUTILS -FIDO2 +IDN2 -IDN -IPTC +KMOD +LIBCRYPTSETUP +LIBFDISK +PCRE2 -PWQUALITY +P11KIT -QRENCODE +TPM2 +BZIP2 +LZ4 +XZ +ZLIB +ZSTD -BPF_FRAMEWORK +XKBCOMMON +UTMP +SYSVINIT default-hierarchy=unified\n';
const errTty = (ctx: Ctx) => Boolean((ctx.io.get(2) as Output | undefined)?.tty);
export const complain = (ctx: Ctx, text: string) => ctx.err(`${errTty(ctx) ? red(text) : text}\n`);
const warn = (ctx: Ctx, text: string) => ctx.err(`${errTty(ctx) ? yellow(text) : text}\n`);
const isRoot = (ctx: Ctx) => ctx.sh.cred.uid === 0;
const paint = (ctx: Ctx) => ctx.outTty ? { green, red, yellow, grey, bold } : { green: (t: string) => t, red: (t: string) => t, yellow: (t: string) => t, grey: (t: string) => t, bold: (t: string) => t };
// Runs something that may take the clock's time, letting Ctrl+C in.
export async function during<T>(ctx: Ctx, work: Promise<T>): Promise<T> {
  let done = false;
  void work.then(() => { done = true; }, () => { done = true; });
  const { world } = ctx.m, own = ctx.sh.work;
  for (;;) {
    if (own) own.waits++;
    await world.settle();
    if (own) own.waits--;
    if (done) return work;
    await ctx.sh.wait(0.1);
  }
}

// status
const DOT: Record<string, string> = { active: '●', reloading: '↻', inactive: '○', failed: '×', activating: '●', deactivating: '●' };
const dot = (ctx: Ctx, state: string, sign = DOT[state] ?? '●') => { const p = paint(ctx); return state === 'active' ? p.green(sign) : state === 'failed' ? p.red(sign) : state === 'inactive' ? sign : p.yellow(sign); };
const stateColor = (ctx: Ctx, state: string) => { const p = paint(ctx); return ['enabled', 'alias'].includes(state) ? p.green(state) : ['disabled', 'masked', 'bad'].includes(state) ? (state === 'disabled' ? p.yellow : p.red)(state) : state; };
const memoryText = (kib: number) => kib >= 1024 ? `${(kib / 1024).toFixed(1)}M` : `${kib.toFixed(1)}K`;
const argsShown = (args: string) => /^[\w-]+: |^\(sd-pam\)/.test(args) ? args.startsWith('(') ? '"(sd-pam)"' : `"${args}"` : args;
export const cgroupOf = (unit: Unit): string => /^session-/.test(unit.name) ? `/user.slice/user-1000.slice/${unit.name}` : unit.name.startsWith('getty@') ? `/system.slice/system-getty.slice/${unit.name}` : unit.name.startsWith('user@') ? `/user.slice/user-1000.slice/${unit.name}` : unit.name === 'init.scope' ? '/init.scope' : `/system.slice/${unit.name}`;
const processesOf = (m: Machine, unit: Unit) => { const own = [...m.procs.values()].filter(p => p.unit === unit.name); return [...new Map([...own, ...own.flatMap(p => descendants(m, p.pid))].map(p => [p.pid, p])).values()].sort((a, b) => a.pid - b.pid); };
const triggeredBy = (m: Machine, name: string) => services(m).units.filter(unit => unit.type === 'timer' && systemd(m).configs[unit.name] && targetOf(systemd(m).configs[unit.name]) === name && unit.active === 'active' || unit.type === 'socket' && unit.active === 'active' && (unit.name.replace('.socket', '.service') === name || (unit.name === 'syslog.socket' && name === 'rsyslog.service')));
const commandOf = (command: string, key = 'ExecStart') => `${key}=${command}`;

function status(ctx: Ctx, name: string, o: Options, room: number): { text: string; code: number; cut: boolean } {
  const { m, sh } = ctx, p = paint(ctx);
  const config = configOf(m, name), unit = unitOf(m, config && config !== 'masked' ? config.name : name);
  if (!config || (!unit && config !== 'masked')) return { text: '', code: 4, cut: false };
  const out: string[] = [], state = unit?.active ?? 'inactive', run = unit && runOf(m, unit.name), id = unit?.name ?? name;
  const masked = locate(m, id) === 'masked' || config === 'masked';
  const c = config === 'masked' ? null : config, kind = kindOf(id), line = (label: string, text: string) => out.push(`${label.padStart(11)}: ${text}`);
  out.push(`${dot(ctx, state)} ${id}${unit && !masked && unit.description !== id ? ` - ${unit.description}` : ''}`);
  const bad = c?.warnings.length || c ? problem(c) : '';
  const enabled = masked ? 'masked' : enabledState(m, id) ?? 'disabled';
  line('Loaded', masked ? `${p.red('masked')} (Reason: Unit ${id} is masked.)` : bad ? `${p.yellow('bad-setting')} (Reason: Unit ${id} has a bad unit file setting.)`
    : `loaded (${unit!.path}${c!.entries.some(entry => entry.section === 'Install') || /^(service|timer|target|socket|path|mount)$/.test(kind) && enabled !== 'static' && enabled !== 'transient' ? `; ${stateColor(ctx, enabled)}; preset: ${stateColor(ctx, unit!.preset)}` : `; ${enabled}`})`);
  if (c?.dropins.length) for (const [i, dir] of [...new Set(c.dropins.map(path => path.slice(0, path.lastIndexOf('/'))))].entries()) {
    if (i === 0) out.push(`    Drop-In: ${dir}`); else out.push(`             ${dir}`);
    out.push(`             └─${c.dropins.filter(path => path.startsWith(`${dir}/`)).map(path => path.slice(dir.length + 1)).join(', ')}`);
  }
  if (enabled === 'transient') line('Transient', 'yes');
  const kept = Boolean(c?.pinned) || triggeredBy(m, id).length > 0;
  const since = unit?.since !== undefined && (state !== 'inactive' || kept) ? ` since ${stamp(m, sh, unit.since)}; ${ago(m.now() - unit.since)}` : '';
  const word = state === 'inactive' ? `inactive (${unit?.sub ?? 'dead'})` : `${state} (${unit!.sub})`, result = run && ['failed', 'activating'].includes(state) && run.result !== 'success' ? ` (Result: ${run.result})` : '';
  line('Active', `${state === 'failed' ? p.red(`failed`) : state === 'active' ? p.green(word) : state === 'activating' ? p.yellow(word) : word}${result}${since}`);
  if (kind === 'service' && run?.startedAt !== undefined && run.endedAt !== undefined && since && ['failed', 'inactive'].includes(state) && unit!.type !== 'oneshot' && !run.pre.some(exit => exit.status)) line('Duration', span(run.endedAt - run.startedAt).replace(/^0$/, '1ms'));
  if (!masked) {
    const by = triggeredBy(m, id);
    by.forEach((other, i) => i ? out.push(`             ${dot(ctx, other.active)} ${other.name}`) : line('TriggeredBy', `${dot(ctx, other.active)} ${other.name}`));
    if (kind === 'timer') {
      const at = nextTrigger(m, id), target = targetOf(c!), other = unitOf(m, target);
      line('Trigger', at === null ? 'n/a' : `${stamp(m, sh, at)}; ${roughly(at - m.now())} left`);
      line('Triggers', `${dot(ctx, other?.active === 'active' ? 'active' : 'inactive', '●')} ${target}`);
    }
    (unit!.docs ?? []).forEach((doc, i) => i ? out.push(`             ${doc}`) : line('Docs', doc));
  }
  const shown = run && (state !== 'inactive' || kept);
  if (kind === 'service' && shown) {
    for (const exit of run.pre) line('Process', `${exit.pid} ${commandOf(exit.command, exit.key)} (${tint(exit)})`);
    if (unit!.pid === undefined && run.main) { line('Process', `${run.main.pid} ${commandOf(run.main.command)} (${tint(run.main)})`); line('Main PID', `${run.main.pid} (${tint(run.main)})`); }
    const own = processesOf(m, unit!);
    if (unit!.pid !== undefined && own.length) {
      const comm = m.procs.get(unit!.pid)?.comm ?? unit!.comm, memory = own.reduce((sum, process) => sum + process.rss, 0) * 0.42;
      line('Main PID', `${unit!.pid} (${comm})`);
      if (!masked) {
        line('Tasks', `${own.length} (limit: ${m.distro === 'ubuntu' ? 4543 : 22830})`);
        line('Memory', `${memoryText(memory)}${m.distro === 'ubuntu' ? ` (peak: ${memoryText(memory * 1.12)})` : ''}`);
        line('CPU', `${12 + (own[0].rss % 90)}ms`);
      }
      line('CGroup', cgroupOf(unit!));
      own.forEach((process, i) => out.push(`             ${i === own.length - 1 ? '└─' : '├─'}${p.grey(`${process.pid} ${argsShown(process.args)}`)}`));
    } else if (m.distro === 'ubuntu' ? state !== 'inactive' || run.main : run.main) line('CPU', `${3 + (id.length % 9)}ms`);
  }
  function tint(exit: { status: number; signal?: number; pid: number; command: string }) { const text = exitText(exit); return exit.status || exit.signal && exit.signal !== 15 ? text.replace(/(status|signal)=.*$/, part => p.red(part)) : text; }
  const count = Number(o.get('lines') ?? 10), current = journal(m).bootIds.length - 1;
  let entries = journal(m).entries.filter(entry => entry.unit === id && entry.boot === current);
  if (run && (state !== 'inactive' || kept)) { const own = entries.filter(entry => entry.run === run.invocation); if (own.length) entries = own; }
  let cut = false;
  if (entries.length && count > 0 && seesLog(ctx)) {
    out.push('');
    for (const entry of entries.slice(-count)) { const text = entryLine(ctx, entry, 'short', ctx.outTty, room); if (/…/.test(text) && !/…/.test(entry.message)) cut = true; out.push(text); }
  }
  return { text: out.map(row => `${row}\n`).join(''), code: state === 'active' ? 0 : 3, cut };
}
const problem = (config: Config | null) => {
  if (!config) return '';
  if (config.entries.some(entry => entry.key === 'Bad')) return 'bad';
  if (kindOf(config.name) === 'service') return !values(config, 'Service', 'ExecStart').length && !value(config, 'Service', 'ExecStop') ? 'bad' : '';
  return kindOf(config.name) === 'timer' && !config.entries.some(entry => entry.section === 'Timer' && /^On/.test(entry.key) && entry.value) ? 'bad' : '';
};
function wholeStatus(ctx: Ctx): string {
  const { m, sh } = ctx, p = paint(ctx), units = services(m).units, failed = units.filter(unit => unit.active === 'failed').length;
  const rows = [`${failed ? p.red('●') : p.green('●')} ${m.hostname}`, `    State: ${failed ? p.red('degraded') : p.green('running')}`, `    Units: ${units.length + 90} loaded (incl. loaded aliases)`, '     Jobs: 0 queued', `   Failed: ${failed} units`, `    Since: ${stamp(m, sh, m.bootedAt)}; ${ago(m.now() - m.bootedAt)}`, `  systemd: ${/\((.*)\)/.exec(VERSION(m))![1]}`, '   CGroup: /'];
  const pad = '           ', init = m.procs.get(1);
  const running = units.filter(unit => unit.active === 'active' && unit.name !== 'init.scope' && processesOf(m, unit).length).sort((a, b) => order(a.name, b.name));
  rows.push(`${pad}├─init.scope`, `${pad}│ └─${p.grey(`1 ${init?.args ?? '/sbin/init'}`)}`);
  const user = [...m.procs.values()].filter(process => process.tty.startsWith('pts/') && process.pid !== sh.running?.pid);
  rows.push(`${pad}├─system.slice`);
  running.forEach((unit, i) => { const last = i === running.length - 1, own = processesOf(m, unit); rows.push(`${pad}│ ${last ? '└─' : '├─'}${unit.name}`); own.forEach((process, j) => rows.push(`${pad}│ ${last ? '  ' : '│ '}${j === own.length - 1 ? '└─' : '├─'}${p.grey(`${process.pid} ${argsShown(process.args)}`)}`)); });
  rows.push(`${pad}└─user.slice`, `${pad}  └─user-1000.slice`, `${pad}    └─session-1.scope`);
  user.forEach((process, i) => rows.push(`${pad}      ${i === user.length - 1 ? '└─' : '├─'}${p.grey(`${process.pid} ${process.args}`)}`));
  return rows.map(row => `${row}\n`).join('');
}

// Lists
const LEGEND = (m: Machine) => m.distro === 'ubuntu'
  ? ['Legend: LOAD   → Reflects whether the unit definition was properly loaded.', '        ACTIVE → The high-level unit activation state, i.e. generalization of SUB.', '        SUB    → The low-level unit activation state, values depend on unit type.', '']
  : ['LOAD   = Reflects whether the unit definition was properly loaded.', 'ACTIVE = The high-level unit activation state, i.e. generalization of SUB.', 'SUB    = The low-level unit activation state, values depend on unit type.'];
const TYPES = ['service', 'mount', 'swap', 'socket', 'target', 'device', 'automount', 'timer', 'path', 'slice', 'scope'];
const LOADS = ['stub', 'loaded', 'not-found', 'bad-setting', 'error', 'merged', 'masked'];
const matcher = (patterns: string[], suffix = true) => { const res = patterns.map(pattern => new RegExp(`^${globRegex(suffix && !/[*?[]/.test(pattern) ? fullName(pattern) : pattern).source.replace(/^\^|\$$/g, '')}$`)); return (name: string) => !res.length || res.some(re => re.test(name)); };
const byKind = (a: { name: string }, b: { name: string }) => ORDER.indexOf(kindOf(a.name)) - ORDER.indexOf(kindOf(b.name)) || order(a.name, b.name);
function listUnits(ctx: Ctx, patterns: string[], o: Options, room: number): string {
  const { m } = ctx, p = paint(ctx), types = o.list.filter(([key]) => key === 'type').flatMap(([, v]) => v.split(',')), states = [...o.list.filter(([key]) => key === 'state').flatMap(([, v]) => v.split(',')), ...(o.has('failed') ? ['failed'] : [])];
  const all = o.has('all'), fits = matcher(patterns);
  const load = (unit: Unit) => locate(m, unit.name) === 'masked' ? 'masked' : problem(systemd(m).configs[unit.name] ?? null) ? 'bad-setting' : 'loaded';
  const found = services(m).units.filter(unit => fits(unit.name) && !unit.name.includes('@.') && (!types.length || types.includes(kindOf(unit.name)) || types.includes(load(unit)))
    && (states.length ? states.some(state => [unit.active, unit.sub, load(unit)].includes(state)) : all || unit.active !== 'inactive')).sort(byKind);
  const plain = o.has('plain');
  const rows = found.map(unit => {
    const failed = unit.active === 'failed', color = failed ? p.red : unit.active === 'activating' ? p.yellow : (t: string) => t, state = load(unit);
    const cells = [failed ? p.red('●') : state !== 'loaded' ? '●' : ' ', color(unit.name), state === 'loaded' ? state : p.red(state), color(unit.active), color(unit.sub), state === 'masked' ? unit.name : unit.description];
    return plain ? cells.slice(1) : cells;
  });
  const columns: Column[] = [' ', 'UNIT', 'LOAD', 'ACTIVE', 'SUB', 'DESCRIPTION'].slice(plain ? 1 : 0).map(name => ({ name }));
  const legend = o.get('legend') !== 'false' && o.get('legend') !== 'no' && !o.has('no-legend');
  let text = table(columns, rows, room, { header: legend, color: ctx.outTty });
  if (!legend) return text;
  if (rows.length) text += `\n${LEGEND(m).map(row => `${row && ctx.outTty ? p.grey(row) : row}\n`).join('')}`; else text += '\n';
  const only = states.length > 0;
  text += `${p.bold(`${found.length} loaded units listed.`)}${only || all ? '' : ` ${p.grey('Pass --all to see loaded but inactive units, too.')}`}\n`;
  return only ? text : `${text}${p.grey("To show all installed unit files use 'systemctl list-unit-files'.")}\n`;
}
function listFiles(ctx: Ctx, patterns: string[], o: Options, room: number): { text: string; count: number } {
  const { m } = ctx, p = paint(ctx), types = o.list.filter(([key]) => key === 'type').flatMap(([, v]) => v.split(',')), states = o.list.filter(([key]) => key === 'state').flatMap(([, v]) => v.split(','));
  const fits = matcher(patterns);
  const rows = unitFiles(m).filter(name => fits(name) && (!types.length || types.includes(kindOf(name)))).map(name => ({ name, state: enabledState(m, name) ?? 'bad' })).filter(({ state }) => !states.length || states.includes(state)).map(({ name, state }) => {
    const preset = ['static', 'alias', 'transient', 'generated'].includes(state) ? '-' : presetOf(m, name), color = (text: string) => text === '-' ? p.grey(text) : ['enabled', 'alias'].includes(text) ? p.green(text) : ['disabled', 'masked', 'bad'].includes(text) ? p.red(text) : text;
    return [name, color(state), color(preset)];
  });
  const legend = o.get('legend') !== 'false' && !o.has('no-legend');
  return { text: `${table([{ name: 'UNIT FILE' }, { name: 'STATE' }, { name: 'PRESET' }], rows, room, { header: legend, color: ctx.outTty })}${legend ? `\n${rows.length} unit files listed.\n` : ''}`, count: rows.length };
}
function listTimers(ctx: Ctx, patterns: string[], o: Options, room: number): string {
  const { m, sh } = ctx, fits = matcher(patterns), all = o.has('all');
  const timers = services(m).units.filter(unit => unit.type === 'timer' && fits(unit.name) && (all || unit.active === 'active') && systemd(m).configs[unit.name]).map(unit => ({ unit, next: nextTrigger(m, unit.name), last: systemd(m).timers[unit.name]?.last })).sort((a, b) => (a.next ?? Infinity) - (b.next ?? Infinity) || order(a.unit.name, b.unit.name));
  const legend = !o.has('no-legend') && !/^(no|false)$/.test(o.get('legend') ?? '');
  const rows = timers.map(({ unit, next, last }) => [next === null ? '-' : stamp(m, sh, next), next === null ? '-' : roughly(next - m.now()), last ? stamp(m, sh, last) : '-', last ? m.now() - last < 1000 ? '-' : ago(m.now() - last) : '-', unit.name, targetOf(systemd(m).configs[unit.name])]);
  return `${table([{ name: 'NEXT' }, { name: 'LEFT', right: true }, { name: 'LAST' }, { name: 'PASSED', right: true }, { name: 'UNIT' }, { name: 'ACTIVATES' }], rows, room, { header: legend, color: ctx.outTty })}${legend ? `\n${rows.length} timers listed.\n${all ? '' : 'Pass --all to see loaded but inactive timers, too.\n'}` : ''}`;
}
function listSockets(ctx: Ctx, o: Options, room: number): string {
  const { m } = ctx, all = o.has('all');
  const rows = services(m).units.filter(unit => unit.type === 'socket' && (all || unit.active === 'active')).flatMap(unit => (systemd(m).configs[unit.name]?.entries ?? []).filter(entry => /^Listen/.test(entry.key)).map(entry => [entry.key === 'ListenNetlink' ? 'route 1361' : /^\d+$/.test(entry.value) ? `[::]:${entry.value}` : entry.value, unit.name, value(systemd(m).configs[unit.name], 'Socket', 'Service') ?? (/^systemd-journald|^syslog/.test(unit.name) ? unit.name.startsWith('syslog') ? 'rsyslog.service' : 'systemd-journald.service' : unit.name.replace('.socket', '.service'))])).sort((a, b) => order(a[0], b[0]));
  return `${table([{ name: 'LISTEN' }, { name: 'UNIT' }, { name: 'ACTIVATES' }], rows, room, { color: ctx.outTty })}\n${rows.length} sockets listed.\n${all ? '' : 'Pass --all to see loaded but inactive sockets, too.\n'}`;
}
function dependencies(ctx: Ctx, name: string, o: Options): string {
  const { m } = ctx, reverse = o.has('reverse'), rows: string[] = [name];
  const needs = (one: string): string[] => {
    if (reverse) return services(m).units.filter(unit => wants(m, unit.name).includes(one)).map(unit => unit.name);
    const own = wants(m, one).map(other => { const at = locate(m, other); return at && at !== 'masked' && !other.includes('@') ? at.name : other; });
    const config = systemd(m).configs[one];
    if (kindOf(one) === 'service' && config) { own.unshift('system.slice'); if (!/^(no|false)$/.test(value(config, 'Unit', 'DefaultDependencies') ?? '')) own.push('sysinit.target'); }
    return [...new Set(own)];
  };
  const walk = (one: string, bars: string, seen: string[]) => {
    const list = needs(one).filter(other => !seen.includes(other)).sort((a, b) => Number(kindOf(a) === 'target') - Number(kindOf(b) === 'target') || order(a, b));
    list.forEach((other, i) => {
      const last = i === list.length - 1, unit = unitOf(m, other);
      rows.push(`${dot(ctx, unit?.active ?? 'inactive')} ${bars}${last ? '└─' : '├─'}${other}`);
      if (kindOf(other) === 'target' || o.has('all') || reverse) walk(other, `${bars}${last ? '  ' : '│ '}`, [...seen, other]);
    });
  };
  walk(name === 'default.target' ? defaultTarget(m) : name, '', [name]);
  return rows.map(row => `${row}\n`).join('');
}
export function properties(ctx: Ctx, name: string): [string, string][] {
  const { m, sh } = ctx, config = configOf(m, name), c = config === 'masked' ? null : config, unit = unitOf(m, c?.name ?? name), id = c?.name ?? name, run = unit && runOf(m, unit.name);
  const time = (ms: number | undefined) => ms === undefined ? '' : stamp(m, sh, ms), kind = kindOf(id), own = unit ? processesOf(m, unit) : [];
  const service: [string, string][] = kind !== 'service' ? [] : [
    ['Type', value(c, 'Service', 'Type') ?? 'simple'], ['Restart', value(c, 'Service', 'Restart') ?? 'no'], ['RestartUSec', span(parseSpan(value(c, 'Service', 'RestartSec') ?? '100ms') ?? 100)], ['TimeoutStartUSec', '1min 30s'], ['TimeoutStopUSec', '1min 30s'],
    ['RemainAfterExit', value(c, 'Service', 'RemainAfterExit') ?? 'no'], ['MainPID', String(unit?.pid ?? 0)], ['ControlPID', '0'], ['Result', run?.result ?? 'success'], ['NRestarts', String(run?.restarts ?? 0)],
    ['ExecMainStartTimestamp', time(run?.startedAt)], ['ExecMainExitTimestamp', unit?.pid ? '' : time(run?.endedAt)], ['ExecMainPID', String(unit?.pid ?? run?.main?.pid ?? 0)], ['ExecMainCode', run?.main ? run.main.signal ? '2' : '1' : '0'], ['ExecMainStatus', String(run?.main?.signal ?? run?.main?.status ?? 0)],
    ...['ExecStartPre', 'ExecStart', 'ExecReload', 'ExecStop'].flatMap(key => values(c, 'Service', key).map((text): [string, string] => { const line = text.replace(/^[-@:+!|]*/, ''); return [key, `{ path=${line.split(' ')[0]} ; argv[]=${line} ; ignore_errors=${/^[@:+!|]*-/.test(text) ? 'yes' : 'no'} ; start_time=[n/a] ; stop_time=[n/a] ; pid=0 ; code=(null) ; status=0/0 }`]; })),
    ['ControlGroup', unit?.active === 'active' ? cgroupOf(unit) : ''], ['MemoryCurrent', own.length ? String(Math.round(own.reduce((sum, p) => sum + p.rss, 0) * 430)) : '[not set]'], ['TasksCurrent', own.length ? String(own.length) : '[not set]'],
    ['Environment', values(c, 'Service', 'Environment').join(' ')], ...values(c, 'Service', 'EnvironmentFile').map((file): [string, string] => ['EnvironmentFiles', `${file.replace(/^-/, '')} (ignore_errors=${file.startsWith('-') ? 'yes' : 'no'})`]),
    ['WorkingDirectory', value(c, 'Service', 'WorkingDirectory') ?? ''], ['StandardOutput', value(c, 'Service', 'StandardOutput') ?? 'journal'], ['StandardError', value(c, 'Service', 'StandardError') ?? 'inherit'], ['User', value(c, 'Service', 'User') ?? ''], ['Group', value(c, 'Service', 'Group') ?? ''], ['KillMode', value(c, 'Service', 'KillMode') ?? 'control-group'], ['KillSignal', '15'],
  ];
  const timer: [string, string][] = kind !== 'timer' ? [] : [['Unit', c ? targetOf(c) : ''], ...values(c, 'Timer', 'OnCalendar').map((text): [string, string] => ['TimersCalendar', `{ OnCalendar=${normalForm(parseCalendar(text)!)} ; next_elapse=${time(nextTrigger(m, id) ?? undefined)} }`]), ['NextElapseUSecRealtime', time(nextTrigger(m, id) ?? undefined)], ['LastTriggerUSec', time(systemd(m).timers[id]?.last)], ['Result', 'success'], ['Persistent', value(c, 'Timer', 'Persistent') === 'true' ? 'yes' : 'no']];
  const active = unit?.active ?? 'inactive', base = kind === 'service' && !/^(no|false)$/.test(value(c, 'Unit', 'DefaultDependencies') ?? '');
  return [...service, ...timer,
    ['Id', id], ['Names', [id, ...(unit?.alias && locate(m, unit.alias) ? [unit.alias] : [])].join(' ')], ['Requires', [...(base ? ['system.slice', 'sysinit.target'] : []), ...words(c, 'Unit', 'Requires')].join(' ')], ['Wants', words(c, 'Unit', 'Wants').join(' ')], ['WantedBy', services(m).units.filter(other => other.type === 'target' && wants(m, other.name).includes(id)).map(other => other.name).join(' ')],
    ['Conflicts', [...(base ? ['shutdown.target'] : []), ...words(c, 'Unit', 'Conflicts')].join(' ')], ['Before', [...(base ? ['shutdown.target'] : []), ...words(c, 'Unit', 'Before')].join(' ')], ['After', [...(base ? ['system.slice', 'systemd-journald.socket', 'sysinit.target', 'basic.target'] : []), ...words(c, 'Unit', 'After')].join(' ')],
    ['Triggers', kind === 'timer' && c ? targetOf(c) : ''], ['TriggeredBy', triggeredBy(m, id).map(other => other.name).join(' ')], ['Documentation', (unit?.docs ?? []).join(' ')], ['Description', unit?.description ?? id],
    ['LoadState', config === 'masked' || locate(m, id) === 'masked' ? 'masked' : !c ? 'not-found' : problem(c) ? 'bad-setting' : 'loaded'], ['ActiveState', active], ['FreezerState', 'running'], ['SubState', unit?.sub ?? 'dead'], ['FragmentPath', c?.path ?? ''], ['DropInPaths', c?.dropins.join(' ') ?? ''], ['UnitFileState', enabledState(m, id) ?? ''], ['UnitFilePreset', c ? presetOf(m, id) : ''],
    ['StateChangeTimestamp', time(unit?.since)], ['ActiveEnterTimestamp', active === 'active' ? time(unit?.since) : ''], ['InactiveEnterTimestamp', active === 'active' ? '' : time(unit?.since)], ['CanStart', 'yes'], ['CanStop', 'yes'], ['CanReload', values(c, 'Service', 'ExecReload').length ? 'yes' : 'no'], ['CanIsolate', value(c, 'Unit', 'AllowIsolate') === 'yes' ? 'yes' : 'no'], ['NeedDaemonReload', changedOnDisk(m, id) ? 'yes' : 'no'],
    ['ConditionResult', 'yes'], ['StartLimitIntervalUSec', span(parseSpan(value(c, 'Unit', 'StartLimitIntervalSec') ?? '10') ?? 10_000)], ['StartLimitBurst', value(c, 'Unit', 'StartLimitBurst') ?? '5'],
  ];
}

// Changes
const denied = (ctx: Ctx, verb: string, name: string) => { complain(ctx, `Failed to ${verb} ${name}: ${NEEDS_AUTH}`); ctx.err(`See system logs and 'systemctl status ${name}' for details.\n`); return 1; };
const reloadWarning = (name: string) => `Warning: The unit file, source configuration file or drop-ins of ${name} changed on disk. Run 'systemctl daemon-reload' to reload${name ? ' units' : ''}.`;
function explain(ctx: Ctx, name: string, outcome: Outcome, verb = 'start'): number {
  if (outcome.ok) return 0;
  const { m } = ctx, kind = kindOf(name);
  const details = `See "systemctl status ${name}" and "journalctl -xeu ${name}" for details.\n`;
  switch (outcome.why) {
    case 'missing': complain(ctx, `Failed to ${verb} ${name}: Unit ${name} not found.`); return 5;
    case 'masked': complain(ctx, `Failed to ${verb} ${name}: Unit ${name} is masked.`); return 1;
    case 'bad': complain(ctx, `Failed to ${verb} ${name}: Unit ${name} has a bad unit file setting.`); ctx.err(`See system logs and 'systemctl status ${name}' for details.\n`); return 1;
    case 'dependency': complain(ctx, `A dependency job for ${name} failed. See 'journalctl -xe' for details.`); return 1;
    case 'timer': complain(ctx, `Job failed. See "journalctl -xe" for details.`); return 1;
    case 'limit': if (runOf(m, name).result === 'start-limit-hit') { complain(ctx, `Job for ${name} failed.`); ctx.err(details); return 1; }
    // falls through
    case 'failed': complain(ctx, `Job for ${name} failed because the control process exited with error code.`); ctx.err(details); return 1;
    case 'resources': complain(ctx, `Job for ${name} failed because of unavailable resources or another system error.`); ctx.err(details); return 1;
    case 'signal': complain(ctx, `Job for ${name} failed because a fatal signal was delivered to the control process.`); ctx.err(details); return 1;
    default: complain(ctx, `Failed to ${verb} ${name}: Operation refused, unit ${name} may be requested by dependency only${kind ? ' (it is configured to refuse manual start/stop)' : ''}.`); return 4;
  }
}
// Names given to a command, patterns standing for the units that are loaded.
const expandNames = (ctx: Ctx, names: string[], suffix = 'service') => names.flatMap(name => /[*?[]/.test(name) ? services(ctx.m).units.filter(unit => matcher([name])(unit.name) && (unit.active !== 'inactive')).map(unit => unit.name) : [name.startsWith('/') && locate(ctx.m, name.split('/').pop()!) ? name.split('/').pop()! : fullName(name, suffix)]);
const realName = (m: Machine, name: string) => { const found = locate(m, name); return found && found !== 'masked' ? found.name : name; };
async function change(ctx: Ctx, verb: string, names: string[], o: Options): Promise<number> {
  const { m } = ctx, plain = verb.replace(/^try-/, '').replace(/^reload-or-/, '');
  let code = 0;
  // What would start another one again (a socket, a timer) stops first.
  const list = expandNames(ctx, names);
  if (verb === 'stop') list.sort((a, b) => Number(kindOf(a) === 'service') - Number(kindOf(b) === 'service'));
  for (const asked of list) {
    if (!isRoot(ctx)) { code = denied(ctx, verb === 'reload-or-restart' ? 'reload-or-restart' : plain === 'condrestart' ? 'restart' : plain, asked); continue; }
    const found = configOf(m, asked), name = realName(m, asked), unit = unitOf(m, name);
    if (verb === 'stop') {
      if (!unit && !found) { complain(ctx, `Failed to stop ${asked}: Unit ${asked} not loaded.`); code = 5; continue; }
      const { job } = { job: stop(m, name) };
      await during(ctx, job);
      triggersLeft(ctx, name, 'Stopping');
      continue;
    }
    if (!found) { complain(ctx, `Failed to ${plain} ${asked}: Unit ${asked} not found.`); code = 5; continue; }
    if (changedOnDisk(m, name)) warn(ctx, reloadWarning(name));
    if (verb.startsWith('try-') && unit?.active !== 'active') continue;
    if (found === 'masked' || locate(m, name) === 'masked') { code = explain(ctx, asked, { ok: false, why: 'masked' }, plain); continue; }
    const reloads = values(found, 'Service', 'ExecReload').length > 0;
    if (verb === 'reload' || (verb.includes('reload-or') && reloads && unit?.active === 'active')) {
      if (!reloads) { complain(ctx, `Failed to reload ${name}: Job type reload is not applicable for unit ${name}.`); if (m.distro === 'rhel') ctx.err(`See system logs and 'systemctl status ${name}' for details.\n`); code = 3; continue; }
      if (unit?.active !== 'active') { complain(ctx, `${name} is not active, cannot reload.`); code = 1; continue; }
      code = explain(ctx, name, await during(ctx, reloadUnit(m, unit, found)), 'reload') || code;
      continue;
    }
    if (plain === 'restart' && unit && unit.active !== 'inactive') await during(ctx, stop(m, name));
    if (value(found, 'Unit', 'RefuseManualStart') === 'yes') { complain(ctx, `Failed to ${plain} ${name}: Operation refused, unit ${name} may be requested by dependency only (it is configured to refuse manual start/stop).`); ctx.err(`See system logs and 'systemctl status ${name}' for details.\n`); code = 4; continue; }
    const target = SPECIAL[name];
    if (target) { await turnOff(ctx, target); continue; }
    const outcome = await during(ctx, start(m, name));
    code = explain(ctx, name, outcome, plain) || code;
  }
  void o;
  return code;
}
const SPECIAL: Record<string, Shutdown['mode']> = { 'reboot.target': 'reboot', 'poweroff.target': 'poweroff', 'halt.target': 'halt' };
function triggersLeft(ctx: Ctx, name: string, doing: string) {
  const by = triggeredBy(ctx.m, name).map(unit => unit.name);
  // syslog.socket names rsyslog by its alias, which goes when it is disabled.
  if (!by.length || (doing === 'Disabling' && name === 'rsyslog.service')) return;
  if (ctx.m.distro === 'ubuntu') { warn(ctx, `${doing} '${name}', but its triggering units are still active:`); warn(ctx, by.join(', ')); } else ctx.err(`Warning: ${doing} ${name}, but it can still be activated by:\n${by.map(other => `  ${other}\n`).join('')}`);
}
const NO_INSTALL = `The unit files have no installation config (WantedBy=, RequiredBy=, UpheldBy=,
Also=, or Alias= settings in the [Install] section, and DefaultInstance= for
template units). This means they are not meant to be enabled or disabled using systemctl.
 
Possible reasons for having these kinds of units are:
• A unit may be statically enabled by being symlinked from another unit's
  .wants/, .requires/, or .upholds/ directory.
• A unit's purpose may be to act as a helper for some other unit which has
  a requirement dependency on it.
• A unit may be started when needed via activation (socket, path, timer,
  D-Bus, udev, scripted systemctl call, ...).
• In case of template units, the unit is meant to be enabled with some
  instance name specified.
`;
async function install(ctx: Ctx, verb: string, names: string[], o: Options): Promise<number> {
  const { m } = ctx, quiet = o.has('quiet'), list = expandNames(ctx, names), say = (text: string) => { if (!quiet) ctx.err(`${text}\n`); };
  // Some still have a script of the older init, which Ubuntu keeps in step.
  if (verb === 'enable' || verb === 'disable') for (const name of list) { const old = name.replace(/\.service$/, ''); if (name.endsWith('.service') && m.fs.has(`/etc/init.d/${old}`) && locate(m, name)) { say(`Synchronizing state of ${name} with SysV service script with /usr/lib/systemd/systemd-sysv-install.`); say(`Executing: /usr/lib/systemd/systemd-sysv-install ${verb} ${old}`); if (isRoot(ctx)) continue; complain(ctx, `Reload daemon failed: ${NEEDS_AUTH}`); if (verb === 'disable') { ctx.err('update-rc.d: error: Permission denied\n'); return 1; } complain(ctx, `Reload daemon failed: ${NEEDS_AUTH}`); } }
  if (!isRoot(ctx)) { complain(ctx, `Failed to ${verb === 'reenable' ? 'reenable' : verb} unit: ${NEEDS_AUTH}`); return 1; }
  if (verb !== 'mask' && verb !== 'unmask') for (const name of list) {
    const at = locate(m, name), node = m.fs.has(`${ETC}/${name}`, ROOT, '/', false);
    if (at === 'masked') { complain(ctx, `Failed to ${verb} unit: Unit file ${ETC}/${name} is masked.`); return 1; }
    if (!at) { complain(ctx, `Failed to ${verb} unit: Unit file ${name} does not exist.`); return 1; }
    if (verb === 'enable' && node?.type === 'l' && at.name !== name) { complain(ctx, `Failed to enable unit: Refusing to operate on alias name or linked unit file: ${name}`); return 1; }
  }
  let bare = 0;
  for (const name of verb === 'enable' || verb === 'reenable' ? list : []) {
    const config = name.includes('@.') ? configOf(m, name) : null, target = config && config !== 'masked' && !value(config, 'Install', 'DefaultInstance') ? words(config, 'Install', 'WantedBy')[0] : undefined;
    if (target) { complain(ctx, `Failed to ${verb} unit: Destination unit ${target} is a non-template unit.`); return 1; }
  }
  for (const name of list) {
    const at = `${ETC}/${name}`, node = m.fs.has(at, ROOT, '/', false);
    if (verb === 'mask') {
      if (node?.type === 'f') { complain(ctx, `Failed to mask unit: File ${at} already exists.`); return 1; }
      if (!locate(m, name)) say(`Unit ${name} does not exist, proceeding anyway.`);
      if (node?.target === '/dev/null') continue;
      if (node) m.fs.unlink(at, ROOT);
      m.fs.symlink('/dev/null', at, ROOT); say(`Created symlink ${at} → /dev/null.`);
      const unit = unitOf(m, name); if (unit) unit.enabled = 'masked';
    } else if (verb === 'unmask') {
      if (node?.target !== '/dev/null') { if (!locate(m, name)) say(`Unit ${name} does not exist, proceeding anyway.`); continue; }
      m.fs.unlink(at, ROOT); say(`Removed "${at}".`);
      const unit = unitOf(m, name); if (unit) unit.enabled = (enabledState(m, name) ?? 'disabled') as Unit['enabled'];
    } else {
      if (verb !== 'enable') disable(m, name).forEach(say);
      if (verb !== 'disable') { const done = enable(m, name); done.lines.forEach(say); if (done.bare) bare++; }
    }
  }
  if (bare === list.length && verb === 'enable' && !quiet) ctx.err(NO_INSTALL);
  reloadQuietly(m);
  if (verb === 'disable' && !o.has('now')) for (const name of list) if (unitOf(m, realName(m, name))?.active === 'active') triggersLeft(ctx, name, 'Disabling');
  if (o.has('now')) {
    if (verb === 'disable') for (const name of list) triggersLeft(ctx, name, 'Disabling');
    if (['disable', 'mask'].includes(verb)) { for (const name of list) { await during(ctx, stop(m, name)); triggersLeft(ctx, name, 'Stopping'); } return 0; }
    return change(ctx, 'start', list, o);
  }
  return 0;
}
async function isolate(ctx: Ctx, asked: string): Promise<number> {
  const { m } = ctx, name = realName(m, fullName(asked, 'target'));
  if (!isRoot(ctx)) return denied(ctx, 'start', name);
  if (SPECIAL[name]) { await turnOff(ctx, SPECIAL[name]); return 0; }
  const config = configOf(m, name);
  if (!config || config === 'masked' || value(config, 'Unit', 'AllowIsolate') !== 'yes') { complain(ctx, `Failed to start ${name}: Operation refused, unit may not be isolated.`); ctx.err(`See system logs and 'systemctl status ${name}' for details.\n`); return 4; }
  const keep = new Set<string>(), follow = (one: string) => { if (keep.has(one)) return; keep.add(one); wants(m, one).forEach(other => follow(realName(m, other))); };
  follow(name);
  if (name === 'rescue.target' || name === 'emergency.target') for (const unit of services(m).units) if (unit.active === 'active' && kindOf(unit.name) === 'service' && unit.sub === 'running' && !keep.has(unit.name) && !/^(systemd-(journald|udevd)|user@)/.test(unit.name)) await during(ctx, stop(m, unit.name));
  for (const unit of services(m).units) if (unit.active === 'active' && unit.type === 'target' && /^(graphical|multi-user|rescue|emergency|getty|timers)\.target$/.test(unit.name) && !keep.has(unit.name)) await during(ctx, stop(m, unit.name));
  await during(ctx, start(m, name));
  const level = ({ 'graphical.target': '5', 'multi-user.target': '3', 'rescue.target': '1', 'emergency.target': '1' } as Record<string, string>)[name];
  const { runlevel } = systemd(m);
  if (level && runlevel[1] !== level) systemd(m).runlevel = [runlevel[1], level];
  return 0;
}
function catUnit(ctx: Ctx, names: string[]): { text: string; code: number } {
  const { m } = ctx, parts: string[] = [];
  for (const asked of names) {
    const name = fullName(asked), found = locate(m, name);
    if (found === 'masked') { parts.push(`# Unit ${name} is masked.\n`); continue; }
    const config = found && configOf(m, name);
    if (!found || !config || config === 'masked') { if (parts.length) ctx.out(parts.join('\n')); complain(ctx, `No files found for ${name}.`); return { text: '', code: 1 }; }
    const outdated = changedOnDisk(m, config.name) ? `# Warning: ${config.name} changed on disk, the version systemd has loaded is outdated.\n# This output shows the current version of the unit's original fragment and drop-in files.\n# If fragments or drop-ins were added or removed, they are not properly reflected in this output.\n# Run 'systemctl daemon-reload' to reload units.\n` : '';
    parts.push(`${outdated}${[config.path, ...config.dropins].filter(path => m.fs.has(path)).map(path => { const text = m.text(path); return `# ${path}\n${text}${text.endsWith('\n') || !text ? '' : '\n'}`; }).join('\n')}`);
  }
  return { text: parts.join('\n'), code: 0 };
}
async function editUnits(ctx: Ctx, names: string[], o: Options): Promise<number> {
  const { m, sh } = ctx;
  for (const asked of names) {
    const name = fullName(asked), found = locate(m, name);
    if (found === 'masked') { complain(ctx, `Cannot edit ${name}: unit is masked.`); return 1; }
    if (!found && !(o.has('force') && o.has('full'))) { complain(ctx, `No files found for ${name}.`); ctx.err(`Run 'systemctl edit --force --full ${name}' to create a new unit.\n`); return 1; }
    const full = o.has('full'), path = full ? `${ETC}/${name}` : `${ETC}/${name}.d/${o.get('drop-in') ?? 'override'}.conf`.replace(/\.conf\.conf$/, '.conf');
    if (!isRoot(ctx)) { complain(ctx, `Failed to create parent directories for '${path}': Permission denied`); return 1; }
    const old = found ? m.text(found.path) : '', now = m.text(path);
    const shown = full ? now || old : `### Editing ${path}\n### Anything between here and the comment below will become the contents of the drop-in file\n\n${now ? `${now.replace(/\n$/, '')}\n` : ''}\n\n### Edits below this comment will be discarded\n\n\n${[found!.path, ...(configOf(m, name) as Config).dropins.filter(other => other !== path)].map(other => `### ${other}\n${m.text(other).replace(/\n$/, '').split('\n').map(line => `# ${line}`).join('\n')}\n`).join('\n')}`;
    // vi or nano, whichever EDITOR names, on a copy.
    m.fs.mkdirp(path.slice(0, path.lastIndexOf('/')));
    const edited = await editText(ctx, shown, `.#${path.split('/').pop()}${Math.floor(m.world.random() * 1e8).toString(16)}`, path.slice(0, path.lastIndexOf('/')));
    if (edited === null) { warn(ctx, `${path}: after editing, new contents are empty, not writing file.`); continue; }
    let text = edited;
    if (!full) {
      const from = text.indexOf('drop-in file\n'), to = text.indexOf('### Edits below this comment');
      text = text.slice(from < 0 ? 0 : from + 13, to < 0 ? undefined : to).trim();
      text = text ? `${text}\n` : '';
    }
    if (!text.trim()) { warn(ctx, `${path}: after editing, new contents are empty, not writing file.`); continue; }
    if (full && text === shown && !now && !o.has('force')) { warn(ctx, `${path}: after editing, new contents are the same as the original, not writing file.`); continue; }
    m.put(path, text);
    ctx.err(`Successfully installed edited file '${path}'.\n`);
    void sh;
  }
  reload(m);
  return 0;
}
function setDefault(ctx: Ctx, asked: string, quiet: boolean): number {
  const { m } = ctx, name = fullName(asked, 'target');
  if (!isRoot(ctx)) { complain(ctx, `Failed to set default target: ${NEEDS_AUTH}`); return 1; }
  const found = locate(m, name);
  if (!found) { complain(ctx, `Failed to set default target: Unit file ${name} does not exist.`); return 1; }
  if (found === 'masked') { complain(ctx, `Failed to set default target: Unit file ${ETC}/${name} is masked.`); return 1; }
  const link = `${ETC}/default.target`, target = `${found.path.slice(0, found.path.lastIndexOf('/'))}/${found.name}`;
  const old = m.fs.has(link, ROOT, '/', false);
  if (old) { m.fs.unlink(link, ROOT); if (!quiet) ctx.err(`Removed "${link}".\n`); }
  m.fs.symlink(target, link, ROOT);
  if (!quiet) ctx.err(`Created symlink ${link} → ${target}.\n`);
  services(m).defaultTarget = found.name;
  return 0;
}

const NEEDS_NAME = new Set(['start', 'stop', 'restart', 'reload', 'try-restart', 'reload-or-restart', 'try-reload-or-restart', 'condrestart', 'enable', 'disable', 'reenable', 'mask', 'unmask', 'is-active', 'is-failed', 'is-enabled', 'cat', 'edit', 'isolate', 'set-default', 'kill', 'preset', 'revert', 'clean']);
const NO_NAME = new Set(['daemon-reload', 'daemon-reexec', 'get-default', 'reboot', 'poweroff', 'halt', 'rescue', 'emergency', 'default', 'is-system-running', 'list-jobs']);
const VERBS = [...NEEDS_NAME, ...NO_NAME, 'list-units', 'list-unit-files', 'list-timers', 'list-sockets', 'list-dependencies', 'status', 'show', 'reset-failed', 'help', 'show-environment', 'set-environment', 'suspend', 'link'];
function near(word: string, from: string[]): string | null {
  const distance = (a: string, b: string) => { const row = Array.from({ length: b.length + 1 }, (_, i) => i); for (let i = 1; i <= a.length; i++) { let last = row[0]; row[0] = i; for (let j = 1; j <= b.length; j++) { const keep = row[j]; row[j] = Math.min(row[j] + 1, row[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1)); last = keep; } } return row[b.length]; };
  const best = from.map(verb => ({ verb, d: verb.startsWith(word) ? 0 : distance(word, verb) })).sort((a, b) => a.d - b.d)[0];
  return best.d <= 5 ? best.verb : null;
}
// (AlmaLinux's systemd 252 says it without quotes, and guesses nothing.)
export const unknownVerb = (ctx: Ctx, verb: string, from: string[]) => { const rhel = ctx.m.distro === 'rhel', guess = rhel ? null : near(verb, from); complain(ctx, `Unknown command verb ${rhel ? verb : `'${verb}'`}${guess ? `, did you mean '${guess}'?` : '.'}`); return 1; };

async function systemctl(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx;
  if (args.includes('--version')) { ctx.out(VERSION(m)); return 0; }
  const o = options(ctx, args, ['no-pager', 'type|t=', 'state=', 'all|a', 'failed', 'full|l', 'lines|n=', 'output|o=', 'property|p=', 'P=', 'value', 'now', 'quiet|q', 'force|f', 'no-legend', 'legend=', 'reverse', 'system', 'no-block', 'signal|s=', 'kill-whom=', 'plain', 'runtime', 'after', 'before', 'message=', 'no-wall', 'drop-in=', 'no-reload', 'recursive|r', 'no-ask-password', 'show-types', 'dry-run', 'wait', '!user', '!host|H', '!machine|M', '!root', '!check-inhibitors', '!job-mode', '!stdin'],
    { usage: '[OPTIONS...] COMMAND ...', does: 'Query or send control commands to the system manager.', tail: '' });
  for (const [key, text] of o.list) if (key === 'type') {
    if (text === 'help') { ctx.out(`Available unit types:\n${TYPES.join('\n')}\n`); return 0; }
    for (const one of text.split(',')) if (!TYPES.includes(one) && !LOADS.includes(one)) { complain(ctx, `Unknown unit type or load state '${one}'.`); ctx.err('Use -t help to see a list of allowed values.\n'); return 1; }
  }
  const [verb = 'list-units', ...names] = o.rest;
  if (!VERBS.includes(verb)) return unknownVerb(ctx, verb, VERBS);
  if (NEEDS_NAME.has(verb) && !names.length) { complain(ctx, 'Too few arguments.'); return 1; }
  if (NO_NAME.has(verb) && names.length) { complain(ctx, 'Too many arguments.'); return 1; }
  const pager = !o.has('no-pager') && !['', 'cat'].includes(sh.env('SYSTEMD_PAGER') ?? sh.env('PAGER') ?? 'less'), full = o.has('full') || !ctx.outTty, columns = sh.host.columns;
  // Through the pager everything keeps its width; without it, tables and log lines are cut to the terminal's.
  const print = async (make: (room: number) => string) => { const whole = make(0); if (!ctx.outTty) ctx.out(whole); else if (pager) await page(ctx, whole); else ctx.out(full ? whole : make(columns)); };
  switch (verb) {
    case 'list-units': await print(room => listUnits(ctx, names, o, room)); return 0;
    case 'list-unit-files': { const { count } = listFiles(ctx, names, o, 0); await print(room => listFiles(ctx, names, o, room).text); return count || !names.length ? 0 : 1; }
    case 'list-timers': await print(room => listTimers(ctx, names, o, room)); return 0;
    case 'list-sockets': await print(room => listSockets(ctx, o, room)); return 0;
    case 'list-jobs': ctx.out('No jobs running.\n'); return 0;
    case 'list-dependencies': { const name = names[0] ? realName(m, fullName(names[0])) : 'default.target'; await print(() => dependencies(ctx, name, o)); return 0; }
    case 'status': {
      if (!names.length) { await print(() => wholeStatus(ctx)); return 0; }
      let code = 0;
      const show = async (room: number) => {
        let text = '', cut = false, first = true;
        for (const name of expandNames(ctx, names.map(one => /^\d+$/.test(one) ? m.procs.get(Number(one))?.unit ?? one : one))) {
          const one = status(ctx, name, o, room);
          if (one.code) code = one.code;
          if (one.code === 4) { if (text) { ctx.out(text); text = ''; } complain(ctx, `Unit ${name} could not be found.`); continue; }
          text += `${first ? '' : '\n'}${one.text}`; first = false; cut ||= one.cut;
          if (changedOnDisk(m, realName(m, name))) late.push(reloadWarning(realName(m, name)));
        }
        return { text, cut };
      };
      const late: string[] = [];
      const { text, cut } = await show(pager || full ? 0 : columns);
      await page(ctx, text, { pager });
      late.forEach(line => warn(ctx, line));
      if (cut) ctx.err('Hint: Some lines were ellipsized, use -l to show in full.\n');
      return code;
    }
    case 'show': {
      const want = o.list.filter(([key]) => key === 'property' || key === 'P').flatMap(([, text]) => text.split(',')), bare = o.has('value') || o.has('P');
      const text = (names.length ? names : ['']).map(name => name ? properties(ctx, fullName(name)) : manager(m, sh.cred.uid)).map(list => list.filter(([key, text]) => want.length ? want.includes(key) : text !== '' || o.has('all')).map(([key, text]) => `${bare ? text : `${key}=${text}`}\n`).join('')).join('\n');
      await page(ctx, text, { pager });
      return 0;
    }
    case 'cat': { const { text, code } = catUnit(ctx, names); await page(ctx, text, { pager }); return code; }
    case 'edit': return editUnits(ctx, names, o);
    case 'start': case 'stop': case 'restart': case 'reload': case 'try-restart': case 'reload-or-restart': case 'try-reload-or-restart': case 'condrestart': return change(ctx, verb === 'condrestart' ? 'try-restart' : verb, names, o);
    case 'enable': case 'disable': case 'reenable': case 'mask': case 'unmask': return install(ctx, verb, names, o);
    case 'preset': return install(ctx, unitOf(m, fullName(names[0]))?.preset === 'disabled' ? 'disable' : 'enable', names, o);
    case 'revert': {
      if (!isRoot(ctx)) { complain(ctx, `Failed to revert unit: ${NEEDS_AUTH}`); return 1; }
      for (const name of names.map(one => fullName(one))) {
        const dir = m.fs.has(`${ETC}/${name}.d`);
        if (dir) { for (const file of m.fs.list(dir)) { m.fs.unlink(`${ETC}/${name}.d/${file}`, ROOT); ctx.err(`Removed "${ETC}/${name}.d/${file}".\n`); } m.fs.rmdir(`${ETC}/${name}.d`, ROOT); ctx.err(`Removed "${ETC}/${name}.d".\n`); }
        if (m.fs.has(`${ETC}/${name}`) && m.fs.has(`${LIB}/${name}`)) { m.fs.unlink(`${ETC}/${name}`, ROOT); ctx.err(`Removed "${ETC}/${name}".\n`); }
      }
      reload(m);
      return 0;
    }
    case 'is-active': case 'is-failed': {
      const states = expandNames(ctx, names).map(name => { const c = configOf(m, name); return { known: Boolean(c), state: unitOf(m, realName(m, name))?.active ?? 'inactive' }; });
      if (!o.has('quiet')) ctx.out(states.map(({ state }) => `${state}\n`).join(''));
      const good = verb === 'is-active' ? 'active' : 'failed';
      return states.some(({ state }) => state === good) ? 0 : states.every(({ known }) => !known) && m.distro === 'ubuntu' ? 4 : verb === 'is-active' ? 3 : 1;
    }
    case 'is-enabled': {
      let good = false, none = true;
      for (const name of names.map(one => fullName(one))) {
        const state = enabledState(m, name);
        if (!state) { if (m.distro === 'rhel') { complain(ctx, `Failed to get unit file state for ${name}: No such file or directory`); return 1; } if (!o.has('quiet')) ctx.out('not-found\n'); continue; }
        none = false;
        if (['enabled', 'static', 'alias', 'indirect'].includes(state)) good = true;
        if (!o.has('quiet')) ctx.out(`${state}\n`);
      }
      return good ? 0 : none ? 4 : 1;
    }
    case 'is-system-running': { const failed = services(m).units.some(unit => unit.active === 'failed'); ctx.out(`${failed ? 'degraded' : 'running'}\n`); return failed ? 1 : 0; }
    case 'daemon-reload': case 'daemon-reexec': if (!isRoot(ctx)) { complain(ctx, `${verb === 'daemon-reload' ? 'Reload' : 'Reexecute'} daemon failed: ${NEEDS_AUTH}`); return 1; } reload(m); return 0;
    case 'reset-failed': {
      if (!isRoot(ctx)) { complain(ctx, names.length ? `Failed to reset failed state of unit ${fullName(names[0])}: ${NEEDS_AUTH}` : `Failed to execute operation: ${NEEDS_AUTH}`); return 1; }
      let code = 0;
      for (const name of names) if (!unitOf(m, realName(m, fullName(name)))) { complain(ctx, `Failed to reset failed state of unit ${fullName(name)}: Unit ${fullName(name)} not loaded.`); code = 1; }
      for (const unit of services(m).units) if (!names.length || names.some(name => realName(m, fullName(name)) === unit.name)) { const run = runOf(m, unit.name); run.starts = []; run.restarts = 0; if (unit.active === 'failed') { unit.active = 'inactive'; unit.sub = 'dead'; run.result = 'success'; } }
      return code;
    }
    case 'kill': {
      const given = o.get('signal') ?? 'TERM', signal = /^\d+$/.test(given) ? Number(given) : SIGNALS.indexOf(given.replace(/^SIG/, ''));
      if (signal < 0) { complain(ctx, `Failed to parse signal string "${given}".`); return 1; }
      let code = 0;
      for (const name of expandNames(ctx, names)) {
        const unit = unitOf(m, realName(m, name));
        if (!isRoot(ctx)) { complain(ctx, `Failed to kill unit ${name}: ${NEEDS_AUTH}`); code = 1; continue; }
        if (!unit) { complain(ctx, `Failed to kill unit ${name}: Unit ${name} not loaded.`); code = 1; continue; }
        const own = processesOf(m, unit), main = own.find(process => process.pid === unit.pid);
        // What a HUP does has begun before this is written.
        if (main && signal === 1) m.kill(main.pid, signal);
        for (const process of own) log(m, 'systemd', `${unit.name}: ${process.pid === unit.pid ? `Sent signal SIG${SIGNALS[signal]} to main process ${process.pid}` : `Sending signal SIG${SIGNALS[signal]} to process ${process.pid}`} (${process.comm}) on client request.`, { pid: 1, unit: unit.name });
        if (main && signal !== 1) m.kill(main.pid, signal);
      }
      await during(ctx, Promise.resolve());
      return code;
    }
    case 'get-default': ctx.out(`${defaultTarget(m)}\n`); return 0;
    case 'set-default': return setDefault(ctx, names[0], o.has('quiet'));
    case 'isolate': return isolate(ctx, names[0]);
    case 'rescue': case 'emergency': case 'default': return isolate(ctx, verb === 'default' ? defaultTarget(m) : `${verb}.target`);
    case 'reboot': case 'poweroff': case 'halt':
      if (!isRoot(ctx)) { complain(ctx, `Call to ${verb === 'poweroff' ? 'PowerOff' : verb === 'halt' ? 'Halt' : 'Reboot'} failed: ${NEEDS_AUTH}`); return 1; }
      await turnOff(ctx, verb); return 0;
    case 'help': complain(ctx, "'help' command expects one or more unit names."); ctx.err('(Alternatively, help for systemctl itself may be shown with --help)\n'); return 1;
    case 'show-environment': ctx.out('LANG=C.UTF-8\nPATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin\n'); return 0;
  }
  ctx.err(`systemctl ${verb}: この使い方は練習用の環境では使えません\n`);
  return 2;
}
const manager = (m: Machine, uid: number): [string, string][] => [['Version', /\((.*)\)/.exec(VERSION(m))![1]], ['Architecture', 'x86-64'], ['NNames', String(services(m).units.length + 90)], ['NFailedUnits', String(services(m).units.filter(unit => unit.active === 'failed').length)], ['Environment', 'LANG=C.UTF-8 PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin'], ['SystemState', 'running'], ['UnitPath', `${ETC}.control /run/systemd/system.control /run/systemd/transient /run/systemd/generator.early ${ETC} /etc/systemd/system.attached /run/systemd/system /run/systemd/system.attached /run/systemd/generator /usr/local/lib/systemd/system ${LIB} /run/systemd/generator.late`], ...(uid ? [] : [['DefaultTimeoutStopUSec', '1min 30s'] as [string, string]])];

// Turning off and on
// The practice computer cannot stay off: whatever was asked, it starts again, and the learner goes on as if just logged in.
export async function turnOff(ctx: Ctx, mode: Shutdown['mode'], message = ''): Promise<never> {
  const { m, sh } = ctx;
  const words_ = { reboot: 'reboot', poweroff: 'power off', halt: 'halt' }[mode];
  ctx.err(`\nBroadcast message from ${m.userName(sh.cred.uid)}@${m.hostname} on ${sh.tty} (${stamp(m, sh, m.now())}):\n\n${message ? `${message}\n` : ''}The system will ${words_} now!\n\n`);
  // The shells between this command and the terminal live on.
  const keep = new Set<number>();
  for (const p of m.procs.values()) if (p.tty === sh.tty && /bash$|^su$|^sudo$|^login$|^sshd/.test(p.comm)) keep.add(p.pid);
  restartMachine(m, mode, keep);
  await during(ctx, Promise.resolve());
  const root = sh.root();
  if (root.origin || m.hostname !== m.world.machines[0]?.hostname) throw new ExitShell(255);
  if (mode !== 'reboot') ctx.err(`（練習用の環境では、コンピューターを止めたままにはできません。電源を入れなおしたところから続けます。）\n`);
  else ctx.err('（再起動しました。）\n');
  const home = root.get('HOME') ?? '/';
  if (m.fs.has(home)?.type === 'd') { root.cwd = home; root.set('PWD', home, true); }
  root.process && (root.process.start = m.now());
  // What was started from this shell ended with the computer, and any sudo or su shell with it.
  root.jobs = [];
  throw new ExitShell(0);
}
const MODES: Record<string, Shutdown['mode']> = { reboot: 'reboot', poweroff: 'poweroff', halt: 'halt' };
async function power(ctx: Ctx, args: string[]): Promise<number> {
  const o = options(ctx, args, ['halt', 'poweroff|p', 'reboot', 'force|f', 'wtmp-only|w', 'no-wtmp|d', 'no-wall'], { usage: '[OPTIONS...]', does: 'Halt, power off or reboot the system.', tail: '' });
  const mode = MODES[o.has('halt') ? 'halt' : o.has('poweroff') ? 'poweroff' : o.has('reboot') ? 'reboot' : ctx.name];
  if (!isRoot(ctx)) { complain(ctx, `Call to ${mode === 'poweroff' ? 'PowerOff' : mode === 'halt' ? 'Halt' : 'Reboot'} failed: ${NEEDS_AUTH}`); return 1; }
  if (o.has('wtmp-only')) return 0;
  return turnOff(ctx, mode);
}
async function shutdown(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, s = systemd(m), file = '/run/systemd/shutdown/scheduled';
  const o = options(ctx, args, ['halt|H', 'poweroff|P|h', 'reboot|r', 'k', 'c', 'no-wall', 'show'], { usage: '[OPTIONS...] [TIME] [WALL...]', does: 'Shut down the system.', tail: '' });
  if (o.has('show')) { if (s.shutdown) ctx.out(told(ctx, s.shutdown)); else complain(ctx, 'No scheduled shutdown.'); return s.shutdown ? 0 : 1; }
  if (o.has('c')) {
    if (!isRoot(ctx)) { complain(ctx, `Failed to cancel scheduled shutdown: ${NEEDS_AUTH}`); return 1; }
    if (s.shutdown) { s.shutdown = undefined; for (const path of [file, '/run/nologin']) if (m.fs.has(path)) m.fs.unlink(path, ROOT); arm(m); }
    return 0;
  }
  const mode = o.has('halt') ? 'halt' : o.has('reboot') ? 'reboot' : 'poweroff', [when = '+1', ...message] = o.rest;
  const at = scheduled(ctx, when);
  if (at === null) { complain(ctx, `Failed to parse time specification: ${when}`); return 1; }
  if (!isRoot(ctx)) { complain(ctx, when === 'now' || when === '+0' ? `Call to ${mode === 'reboot' ? 'Reboot' : mode === 'halt' ? 'Halt' : 'PowerOff'} failed: ${NEEDS_AUTH}` : `Failed to schedule shutdown: ${NEEDS_AUTH}`); return 1; }
  if (at <= m.now()) return o.has('k') ? 0 : turnOff(ctx, mode, message.join(' '));
  s.shutdown = { at, mode, message: message.join(' '), uid: sh.cred.uid, dry: o.has('k') };
  m.put(file, `USEC=${at}000\nWARN_WALL=1\nMODE=${mode}\nUID=${sh.cred.uid}\nTTY=${sh.tty}\n${message.length ? `WALL_MESSAGE=${message.join('\\ ')}\n` : ''}`);
  arm(m);
  ctx.err(told(ctx, s.shutdown));
  return 0;
}
const told = (ctx: Ctx, { at, mode }: Shutdown) => `${mode === 'reboot' ? 'Reboot' : 'Shutdown'} scheduled for ${stamp(ctx.m, ctx.sh, at)}, use 'shutdown -c' to cancel.\n`;
function scheduled(ctx: Ctx, when: string): number | null {
  const { m } = ctx, plus = /^\+?(\d+)$/.exec(when), clock = /^(\d{1,2}):(\d{2})$/.exec(when);
  if (when === 'now') return m.now();
  if (plus) return m.now() + Number(plus[1]) * 60_000;
  if (!clock || Number(clock[1]) > 23 || Number(clock[2]) > 59) return null;
  const at = moment(m, null, `${when}:00`)!;
  return at > m.now() ? at : at + 86400_000;
}
async function init(ctx: Ctx, args: string[]): Promise<number> {
  const level = args.find(arg => !arg.startsWith('-'));
  if (!level) { complain(ctx, `${ctx.name}: required argument missing.`); return 1; }
  const name = ({ 0: 'poweroff', 1: 'rescue', s: 'rescue', S: 'rescue', 2: 'multi-user', 3: 'multi-user', 4: 'multi-user', 5: 'graphical', 6: 'reboot' } as Record<string, string>)[level];
  if (/^[qQ]$/.test(level)) return systemctl({ ...ctx, name: 'systemctl' }, ['daemon-reload']);
  if (!name) { complain(ctx, `Unknown command '${level}'.`); return 1; }
  if (!isRoot(ctx)) { complain(ctx, MODES[name] ? `Call to ${name === 'poweroff' ? 'PowerOff' : 'Reboot'} failed: ${NEEDS_AUTH}` : `Failed to start ${name}.target: ${NEEDS_AUTH}`); return 1; }
  if (MODES[name]) return turnOff(ctx, MODES[name]);
  return isolate(ctx, `${name}.target`);
}

// systemd-analyze
async function analyze(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, s = systemd(m);
  if (args.includes('--version')) { ctx.out(VERSION(m)); return 0; }
  const o = options(ctx, args, ['no-pager', 'iterations=', 'base-time=', 'man=', 'system', 'recursive-errors=', 'quiet|q', '!user', '!root', '!host|H'], { usage: '[OPTIONS...] COMMAND ...', does: 'Profile systemd, show unit dependencies, check unit files.', tail: '' });
  const [verb = 'time', ...rest] = o.rest, kernel = 3312, user = 6094, target = defaultTarget(m);
  switch (verb) {
    case 'time': ctx.out(`Startup finished in ${span(kernel)} (kernel) + ${span(user)} (userspace) = ${span(kernel + user)} \n${target} reached after ${span(user - 41)} in userspace.\n`); return 0;
    case 'blame': await page(ctx, Object.entries(s.bootTook).sort((a, b) => b[1] - a[1]).map(([name, ms]) => `${span(ms).padStart(6)} ${name}\n`).join(''), { pager: !o.has('no-pager') }); return 0;
    case 'critical-chain': {
      const took = (name: string) => s.bootTook[name] ? ` +${span(s.bootTook[name])}` : '', p = paint(ctx);
      const chain = m.distro === 'ubuntu' ? [['multi-user.target', 6053], ['ssh.service', 5020], ['network.target', 4100], ['systemd-networkd.service', 2600], ['network-pre.target', 2550], ['ufw.service', 2500], ['local-fs.target', 2000], ['systemd-remount-fs.service', 1400], ['systemd-journald.socket', 900], ['system.slice', 402], ['-.slice', 400]] as const : [['tuned.service', 5400], ['network.target', 4100], ['NetworkManager.service', 4000], ['network-pre.target', 3990], ['firewalld.service', 3900], ['dbus-broker.service', 3000], ['basic.target', 2990], ['sysinit.target', 2980], ['systemd-tmpfiles-setup.service', 2300], ['local-fs.target', 2000], ['-.mount', 400]] as const;
      const rows = [`${target} @${span(user - 41)}`, ...chain.map(([name, at], i) => `${'  '.repeat(i)}└─${took(name) ? p.red(`${name} @${span(at)}${took(name)}`) : `${name} @${span(at)}`}`)];
      await page(ctx, `The time when unit became active or started is printed after the "@" character.\nThe time the unit took to start is printed after the "+" character.\n\n${rows.join('\n')}\n`, { pager: !o.has('no-pager') });
      return 0;
    }
    case 'calendar': {
      if (!rest.length) { complain(ctx, m.distro === 'ubuntu' ? 'Too few arguments.' : 'Too few arguments.'); return 1; }
      let code = 0;
      rest.forEach((text, k) => {
        const spec = parseCalendar(text);
        if (!spec) { complain(ctx, `Failed to parse calendar specification '${text}': Invalid argument`); code = 1; return; }
        if (k) ctx.out('\n');
        const rows: [string, string][] = [['Original form', text], ['Normalized form', normalForm(spec)]];
        let after = o.get('base-time') ? moment(m, sh, o.get('base-time')!) ?? m.now() : m.now();
        for (let i = 1; i <= Number(o.get('iterations') ?? 1); i++) {
          const at = nextElapse(m, spec, after);
          if (at === null) { if (i === 1) rows.push(['Next elapse', 'never']); break; }
          rows.push([i === 1 ? 'Next elapse' : `Iteration #${i}`, stamp(m, sh, at)], ['(in UTC)', stamp(m, { env: name => name === 'TZ' ? 'UTC' : undefined } as Ctx['sh'], at)], ['From now', `${roughly(at - m.now())} left`]);
          after = at;
        }
        if (text === normalForm(spec)) rows.shift();
        ctx.out(rows.map(([label, value_]) => `${label.padStart(15)}: ${value_}\n`).join(''));
      });
      return code;
    }
    case 'timespan': for (const text of rest) { const ms = parseSpan(text); if (ms === null) { complain(ctx, `Failed to parse time span '${text}': Invalid argument`); return 1; } ctx.out(`${text === rest[0] ? '' : '\n'}Original: ${text}\n      μs: ${ms * 1000}\n   Human: ${span(ms)}\n`); } return 0;
    case 'verify': {
      if (!rest.length) { complain(ctx, 'Too few arguments.'); return 1; }
      let code = 0;
      for (const asked of rest) {
        const name = fullName(asked.split('/').pop()!), path = asked.includes('/') ? sh.path(asked) : (found => found && found !== 'masked' ? found.path : null)(locate(m, name));
        if (!path || !m.fs.has(path)) { complain(ctx, asked.includes('/') ? `Failed to prepare filename ${asked}: No such file or directory` : `Unit ${name} not found.`); code = 1; continue; }
        const { entries, warnings } = parseUnitFile(m.text(path), path);
        warnings.forEach(line => ctx.err(`${line}\n`));
        const config: Config = { name, path, dropins: [], stamp: '', entries, warnings, pinned: false };
        if (problem(config)) { ctx.err(`${name}: ${kindOf(name) === 'timer' ? 'Timer unit lacks value setting. Refusing.' : 'Service has no ExecStart=, ExecStop=, or SuccessAction=. Refusing.'}\nUnit ${name} has a bad unit file setting.\n`); code = 1; continue; }
        for (const key of ['ExecStartPre', 'ExecStart', 'ExecStop']) for (const line of values(config, 'Service', key)) {
          const program = line.replace(/^[-@:+!|]*/, '').split(/\s+/)[0], node = program.includes('/') ? m.fs.has(program) : ['/usr/local/sbin', '/usr/local/bin', '/usr/sbin', '/usr/bin'].map(dir => m.fs.has(`${dir}/${program}`)).find(Boolean);
          if (path.startsWith(LIB)) continue;
          if (!node || !(node.mode & 0o111)) { ctx.err(`${name}: Command ${program} is not executable: ${node ? 'Permission denied' : 'No such file or directory'}\n`); code = 1; }
        }
      }
      return code;
    }
    case 'cat-config': for (const one of rest) ctx.out(`# /etc/${one}\n${m.text(`/etc/${one}`)}`); return 0;
    case 'unit-paths': ctx.out([ETC, '/run/systemd/system', '/usr/local/lib/systemd/system', LIB].map(path => `${path}\n`).join('')); return 0;
  }
  if (['dot', 'plot', 'dump', 'security', 'unit-files', 'syscall-filter', 'log-level', 'exit-status', 'timestamp', 'condition'].includes(verb)) { ctx.err(`systemd-analyze ${verb}: この使い方は練習用の環境では使えません\n`); return 2; }
  return unknownVerb(ctx, verb, ['time', 'blame', 'critical-chain', 'plot', 'dot', 'dump', 'verify', 'calendar', 'timespan', 'security']);
}

// loginctl: who is logged in, from the terminals in use.
interface Session { id: number; uid: number; name: string; tty: string; leader: number; since: number }
function sessions(m: Machine): Session[] {
  const found = new Map<string, Session>();
  for (const p of [...m.procs.values()].sort((a, b) => a.pid - b.pid)) if (/^(pts\/|tty)/.test(p.tty) && p.comm !== 'agetty' && !found.has(p.tty)) found.set(p.tty, { id: found.size + 1, uid: p.uid, name: m.userName(p.uid), tty: p.tty, leader: p.pid, since: p.start });
  return [...found.values()];
}
async function loginctl(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, o = options(ctx, args, ['no-pager', 'no-legend', 'property|p=', 'value', 'all|a', 'full|l', 'lines|n=', 'signal|s=', '!host|H'], { usage: '[OPTIONS...] COMMAND ...', does: 'Send control commands to or query the login manager.', tail: '' });
  const [verb = 'list-sessions', ...names] = o.rest, list = sessions(m), newer = m.distro === 'ubuntu';
  if (verb === 'list-sessions') {
    if (!list.length) { ctx.out('No sessions.\n'); return 0; }
    ctx.out(`${table([{ name: 'SESSION', right: true }, { name: 'UID', right: true }, { name: 'USER' }, { name: 'SEAT' }, { name: 'TTY' }, ...(newer ? [{ name: 'STATE' }, { name: 'IDLE' }, { name: 'SINCE' }] : [])], list.map(s => [String(s.id), String(s.uid), s.name, s.tty.startsWith('tty') ? 'seat0' : newer ? '-' : '', s.tty, ...(newer ? ['active', 'no', '-'] : [])]), 0, { color: ctx.outTty })}\n${list.length} sessions listed.\n`);
    return 0;
  }
  if (verb === 'list-users') { const users = [...new Map(list.map(s => [s.uid, s.name]))]; ctx.out(`${table([{ name: 'UID', right: true }, { name: 'USER' }, ...(newer ? [{ name: 'LINGER' }, { name: 'STATE' }] : [])], users.map(([uid, name]) => [String(uid), name, ...(newer ? ['no', 'active'] : [])]), 0, { color: ctx.outTty })}\n${users.length} users listed.\n`); return 0; }
  if (verb === 'list-seats') { ctx.out(`${table([{ name: 'SEAT' }], [['seat0']], 0, { color: ctx.outTty })}\n1 seats listed.\n`); return 0; }
  if (['session-status', 'user-status', 'show-session', 'show-user', 'terminate-session', 'terminate-user', 'kill-session', 'kill-user', 'enable-linger', 'disable-linger', 'lock-session', 'unlock-session'].includes(verb)) {
    const byUser = verb.endsWith('user') || verb === 'user-status', key = names[0] ?? (byUser ? m.userName(sh.cred.uid) : '1'), user = byUser ? m.user(/^\d+$/.test(key) ? Number(key) : key) : undefined;
    const s = byUser ? list.find(one => one.uid === user?.uid) : list.find(one => String(one.id) === key);
    if (!s) { complain(ctx, byUser ? user ? `Failed to get user: User ID ${user.uid} is not logged in or lingering` : `Failed to look up user ${key}: No such process` : `Failed to get session: No session '${key}' known`); return 1; }
    if (verb === 'show-user' || verb === 'show-session') { const props: [string, string][] = byUser ? [['UID', String(s.uid)], ['GID', String(user!.gid)], ['Name', s.name], ['RuntimePath', `/run/user/${s.uid}`], ['Service', `user@${s.uid}.service`], ['Slice', `user-${s.uid}.slice`], ['State', 'active'], ['Sessions', String(s.id)], ['Linger', 'no']] : [['Id', String(s.id)], ['User', String(s.uid)], ['Name', s.name], ['Timestamp', stamp(m, sh, s.since)], ['TTY', s.tty], ['Remote', 'no'], ['Service', 'login'], ['Leader', String(s.leader)], ['Type', 'tty'], ['Class', 'user'], ['Active', 'yes'], ['State', 'active']]; const want = o.get('property'); ctx.out(props.filter(([name]) => !want || want.split(',').includes(name)).map(([name, text]) => `${o.has('value') ? text : `${name}=${text}`}\n`).join('')); return 0; }
    if (verb.endsWith('-status')) { const own = [...m.procs.values()].filter(p => p.tty === s.tty); ctx.out(byUser ? `${s.name} (${s.uid})\n           Since: ${stamp(m, sh, s.since)}; ${ago(m.now() - s.since)}\n           State: active\n        Sessions: *${s.id}\n          Linger: no\n            Unit: user-${s.uid}.slice\n` : `${s.id} - ${s.name} (${s.uid})\n           Since: ${stamp(m, sh, s.since)}; ${ago(m.now() - s.since)}\n          Leader: ${s.leader} (${m.procs.get(s.leader)?.comm})\n             TTY: ${s.tty}\n         Service: login; type tty; class user\n           State: active\n            Unit: session-${s.id}.scope\n${own.map((p, i) => `                  ${i === own.length - 1 ? '└─' : '├─'}${p.pid} ${p.args}\n`).join('')}`); return 0; }
  }
  if (verb.includes('-')) { ctx.err(`loginctl ${verb}: この使い方は練習用の環境では使えません\n`); return 2; }
  return unknownVerb(ctx, verb, ['list-sessions', 'list-users', 'session-status', 'user-status', 'help']);
}

textPrograms({
  systemctl, reboot: power, poweroff: power, halt: power, shutdown, init, telinit: init, 'systemd-analyze': analyze, loginctl,
  runlevel(ctx) { ctx.out(`${systemd(ctx.m).runlevel.join(' ')}\n`); },
  service(ctx, args) {
    if (args[0] === '--status-all') { for (const unit of services(ctx.m).units.filter(one => ctx.m.fs.has(`/etc/init.d/${one.name.replace('.service', '')}`))) ctx.out(` [ ${unit.active === 'active' ? '+' : '-'} ]  ${unit.name.replace('.service', '')}\n`); return 0; }
    const [name, action, ...rest] = args;
    if (!name) { ctx.err('Usage: service < option > | --status-all | [ service_name [ command | --full-restart ] ]\n'); return 1; }
    if (!action) { ctx.err(`Usage: /etc/init.d/${name} {start|stop|status|reload|force-reload|restart}\n`); return 3; }
    if (ctx.m.distro === 'rhel') ctx.err(`Redirecting to /bin/systemctl ${action} ${name}.service\n`);
    return systemctl({ ...ctx, name: 'systemctl' }, [action, `${name}.service`, ...rest]);
  },
});
sbin('reboot', 'poweroff', 'halt', 'shutdown', 'init', 'telinit', 'runlevel', 'service');

// When each of the system's timers last ran, on a computer that was off for the night.
const LAST: Record<string, number> = { 'anacron.timer': 68, 'apt-daily.timer': -9.4 * 60, 'apt-daily-upgrade.timer': 0.1, 'dpkg-db-backup.timer': 0.1, 'e2scrub_all.timer': -28 * 60, 'fstrim.timer': 0.2, 'logrotate.timer': 0.1, 'man-db.timer': 0.1, 'motd-news.timer': 1, 'systemd-tmpfiles-clean.timer': 15, 'dnf-makecache.timer': 52 };
prepare(m => {
  // Bound to the computer they are called on, so that a copy of it looks at its own units.
  m.onExit = function (this: Machine, process, signal) { onExit(this, process, signal); };
  m.onHup = function (this: Machine, process) { const unit = process.unit ? unitOf(this, process.unit) : undefined; if (unit && unit.pid === process.pid) UNIT_HUP[unit.name]?.(this, unit); };
  if (!m.procs.has(1)) m.spawn({ pid: 1, ppid: 0, args: m.distro === 'ubuntu' ? '/sbin/init' : '/usr/lib/systemd/systemd --switched-root --system --deserialize 31', comm: 'systemd', stat: 'Ss', rss: 12800, vsz: 168000, start: m.bootedAt, unit: 'init.scope' });
  m.procs.get(1)!.unit = 'init.scope';
  installUnits(m);
  earlier(m);
  const installed = m.world.clock;
  boot(m, disksLog(m));
  const s = systemd(m), now = m.bootedAt + 93 * 60_000;
  // What has happened since: timers and the hourly cron job.
  for (const [name, minutes] of Object.entries(LAST).sort((a, b) => a[1] - b[1])) if (s.timers[name]) {
    const at = m.bootedAt + minutes * 60_000 + (minutes >= 1 ? 7_000 : 0);
    s.timers[name].last = at;
    const unit = unitOf(m, targetOf(s.configs[name]));
    if (unit) { runOf(m, unit.name).startedAt = at; runOf(m, unit.name).endedAt = at + 900; }
    if (minutes > 0 && unit) { m.world.clock = at; for (const text of [`Starting ${m.distro === 'ubuntu' ? `${unit.name} - ` : ''}${unit.description}...`, `${unit.name}: Deactivated successfully.`, `Finished ${m.distro === 'ubuntu' ? `${unit.name} - ` : ''}${unit.description}.`]) log(m, 'systemd', text, { pid: 1, unit: unit.name }); }
  }
  const j = journal(m);
  j.entries.sort((a, b) => a.boot - b.boot || a.at - b.at);
  m.world.clock = installed;
  void now;
});
// Two starts before this one, so that journalctl --list-boots and -b -1 have something to show (AlmaLinux keeps the log in memory only).
function earlier(m: Machine) {
  if (m.distro === 'rhel') return;
  const j = journal(m), { world } = m, saved = world.clock, today = m.bootedAt;
  j.bootIds = ['9e1b7c3a5d2f4e60b8a1c4d7e2f3a690', '1f6a0d9c84b34e7f92c5b0a7d8e1f423', '4c1f0f6e2f0b4a5d9d3a7b1c8e2f6a10'];
  for (const [boot_, daysAgo] of [[0, 4], [1, 2]] as const) {
    const began = today - daysAgo * 86400_000 + boot_ * 1_260_000;
    const line = (minutes: number, ident: string, message: string, extra: { pid?: number; unit?: string; facility?: string; priority?: number } = {}) => { j.entries.push({ at: began + Math.round(minutes * 60_000), host: m.hostname, ident, message, priority: extra.priority ?? 6, facility: extra.facility ?? 'daemon', boot: boot_, ...(extra.pid && { pid: extra.pid }), ...(extra.unit && { unit: extra.unit }) }); };
    line(0, 'kernel', 'Linux version 6.8.0-90-generic (buildd@lcy02-amd64-001) (x86_64-linux-gnu-gcc-13 (Ubuntu 13.3.0-6ubuntu2~24.04) 13.3.0, GNU ld (GNU Binutils for Ubuntu) 2.42) #91-Ubuntu SMP PREEMPT_DYNAMIC', { facility: 'kern', priority: 5 });
    line(0.07, 'systemd', 'Started cron.service - Regular background program processing daemon.', { pid: 1, unit: 'cron.service' });
    line(0.08, 'sshd', 'Server listening on 0.0.0.0 port 22.', { pid: 809, unit: 'ssh.service', facility: 'auth' });
    line(0.1, 'systemd', 'Reached target graphical.target - Graphical Interface.', { pid: 1, unit: 'graphical.target' });
    line(192 + boot_ * 71, 'kernel', 'Out of memory: Killed process 4821 (python3) total-vm:3912044kB, anon-rss:2814016kB, file-rss:0kB, shmem-rss:0kB, UID:1000 pgtables:6120kB oom_score_adj:0', { facility: 'kern', priority: 3 });
    line(540 + boot_ * 12, 'systemd-logind', 'The system will power off now!', { pid: 742, unit: 'systemd-logind.service', facility: 'auth', priority: 5 });
    line(540.1 + boot_ * 12, 'systemd', 'Reached target poweroff.target - System Power Off.', { pid: 1, unit: 'poweroff.target' });
    line(540.12 + boot_ * 12, 'systemd-journald', 'Journal stopped', { pid: 312, unit: 'systemd-journald.service', facility: 'syslog' });
  }
  world.clock = saved;
}
void [ellipsize, plainText, FsError, Usage, start];
