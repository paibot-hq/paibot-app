// systemd's work: reading unit files, starting and stopping what they name, watching timers, and starting the computer up again.
// ./services.ts has the commands. A unit's file on disk is what counts; ../state.ts keeps how each unit stands. The daemons that
// came with the system only show a process and answer on their ports; what a learner writes in ExecStart= really runs, in a shell
// with no terminal. Everything that waits for a time is kept as plain data and set again before the clock moves (`CLOCKS`).
import { BEFORE_TIME, SIGNALS, type Machine, type Process, type User, type Work, type World } from '../machine.ts';
import { parse } from '../parse.ts';
import { ExitShell, Killed, Shell, type Host, type Output } from '../shell.ts';
import { addUnit, journal, log, LOG_LISTENERS, manager, ON_BOOT, services, startUnit, UNIT_CHECKS, UNIT_STARTED, type Unit } from '../state.ts';
import { ROOT, type Inode } from '../vfs.ts';
import { KERNEL } from '../world.ts';
import { nextElapse, parseCalendar } from './systemd-calendar.ts';
import { parseSpan } from './systemd-lib.ts';
import { KERNEL_LOG, SEEDS, type Seed } from './units.ts';

export const ETC = '/etc/systemd/system', LIB = '/usr/lib/systemd/system', RUN = '/run/systemd/system';
// Units that systemd-run makes (./systemd-run.ts).
export const TRANSIENT = '/run/systemd/transient';
const DIRS = [TRANSIENT, ETC, RUN, LIB];
export interface Entry { section: string; key: string; value: string; line: number; path: string }
export interface Config { name: string; path: string; dropins: string[]; stamp: string; entries: Entry[]; warnings: string[]; pinned: boolean }
export interface Exit { pid: number; command: string; status: number; signal?: number;
  // It never began: something it needs is not there (EnvironmentFile=).
  missing?: boolean }
// How a service's last run went.
export interface Run { serial: number;
  // Counts the runs a log line can belong to: a restart's lines begin before the start itself.
  invocation: number; again?: boolean;
  main?: Exit; pre: (Exit & { key: string })[]; startedAt?: number; endedAt?: number; result: string; restarts: number; starts: number[]; restartAt?: number; stopping?: boolean }
interface Clock { last?: number; since: number }
export interface Shutdown { at: number; mode: 'reboot' | 'poweroff' | 'halt'; message: string; uid: number; dry?: boolean; closed?: boolean }
interface Systemd { configs: Record<string, Config>; runs: Record<string, Run>; timers: Record<string, Clock>; // A daemon's program, by its unit: its name, or its whole path where another place counts as another program.
  programs: Record<string, string>; shutdown?: Shutdown; runlevel: [string, string]; bootTook: Record<string, number>; booting: boolean }
export const systemd = (m: Machine): Systemd => m.part('systemd', () => ({ configs: {}, runs: {}, timers: {}, programs: {}, runlevel: ['N', m.distro === 'ubuntu' ? '5' : '3'], bootTook: {}, booting: false }));
export const runOf = (m: Machine, name: string): Run => (systemd(m).runs[name] ??= { serial: 0, invocation: 0, pre: [], result: 'success', restarts: 0, starts: [] });

export const SUFFIX = /\.(service|timer|target|socket|mount|automount|path|slice|scope|swap|device)$/;
export const fullName = (name: string, suffix = 'service') => SUFFIX.test(name) ? name : `${name}.${suffix}`;
export const kindOf = (name: string) => SUFFIX.exec(name)?.[1] ?? 'service';
const base = (path: string) => path.slice(path.lastIndexOf('/') + 1);

// Files
// Where a unit's file is: its path, or 'masked'. A link to a file of another name is an alias of it.
export function locate(m: Machine, name: string, depth = 0): { path: string; name: string } | 'masked' | null {
  if (depth > 5) return null;
  for (const dir of DIRS) {
    const node = m.fs.has(`${dir}/${name}`, ROOT, '/', false);
    if (!node) continue;
    if (node.type === 'l') {
      if (node.target === '/dev/null') return 'masked';
      const real = base(node.target ?? '');
      if (real !== name && !(real.includes('@.') && name.startsWith(real.split('@')[0]))) return locate(m, real, depth + 1);
      if (!m.fs.has(`${dir}/${name}`)) return null;
      return { path: node.target!.startsWith('/') ? node.target! : `${dir}/${name}`, name };
    }
    if (node.type !== 'f') continue;
    return m.fs.text(node) === '' ? 'masked' : { path: `${dir}/${name}`, name };
  }
  const template = name.replace(/@[^.]+\./, '@.');
  if (template !== name) { const found = locate(m, template, depth + 1); return found && found !== 'masked' ? { path: found.path, name } : found; }
  return null;
}
const dropinsOf = (m: Machine, name: string): string[] => {
  const files = new Map<string, string>();
  for (const dir of [...DIRS].reverse()) { const node = m.fs.has(`${dir}/${name}.d`); if (node?.type === 'd') for (const file of m.fs.list(node)) if (file.endsWith('.conf')) files.set(file, `${dir}/${name}.d/${file}`); }
  return [...files].sort(([a], [b]) => a < b ? -1 : 1).map(([, path]) => path);
};
const stampOf = (m: Machine, paths: string[]) => paths.map(path => { const node = m.fs.has(path); let sum = 7; for (const c of node?.data ?? '') sum = (sum * 31 + c.charCodeAt(0)) % 1e9; return `${path}:${node?.ino}:${node?.mtime}:${sum}`; }).join(' ');

const KNOWN: Record<string, RegExp> = {
  Unit: /^(Description|Documentation|Requires|Requisite|Wants|BindsTo|PartOf|Upholds|Conflicts|Before|After|OnFailure\w*|OnSuccess\w*|PropagatesReload\w*|ReloadPropagatedFrom|PropagatesStop\w*|StopPropagatedFrom|JoinsNamespaceOf|RequiresMountsFor|WantsMountsFor|IgnoreOnIsolate|StopWhenUnneeded|RefuseManualSt\w+|AllowIsolate|DefaultDependencies|CollectMode|FailureAction\w*|SuccessAction\w*|Job\w*Timeout\w*|StartLimit\w+|RebootArgument|SourcePath|Condition\w+|Assert\w+|SurviveFinalKillSignal)$/,
  Install: /^(Alias|WantedBy|RequiredBy|UpheldBy|Also|DefaultInstance)$/,
  Timer: /^(On(Active|Boot|Startup|UnitActive|UnitInactive)Sec|OnCalendar|OnClockChange|OnTimezoneChange|AccuracySec|RandomizedDelaySec|FixedRandomDelay|Persistent|WakeSystem|RemainAfterElapse|Unit)$/,
  Service: /^(Type|ExitType|RemainAfterExit|GuessMainPID|PIDFile|BusName|Exec\w+|Restart\w*|Timeout\w+|RuntimeMaxSec|RuntimeRandomizedExtraSec|WatchdogSec|SuccessExitStatus|RootDirectoryStartOnly|NonBlocking|NotifyAccess|Sockets|FileDescriptorStore\w+|USBFunction\w+|OOM\w+|OpenFile|ReloadSignal|WorkingDirectory|Root\w+|MountAPIVFS|Bind\w+|User|Group|DynamicUser|SupplementaryGroups|SetLoginEnvironment|PAMName|CapabilityBoundingSet|AmbientCapabilities|NoNewPrivileges|SecureBits|SELinuxContext|AppArmorProfile|SmackProcessLabel|Limit\w+|UMask|Core\w+|KeyringMode|TimerSlackNSec|Personality|IgnoreSIGPIPE|Nice|CPU\w+|NUMA\w+|IO\w+|Protect\w+|(Runtime|State|Cache|Logs|Configuration)Directory\w*|Read\w+Paths|InaccessiblePaths|ExecPaths|NoExecPaths|Temporary\w+|Private\w+|NetworkNamespacePath|IPC\w+|Memory\w+|Restrict\w+|LockPersonality|RemoveIPC|MountFlags|SystemCall\w+|Environment|EnvironmentFile|PassEnvironment|UnsetEnvironment|Standard\w+|Syslog\w+|Log\w+|TTY\w+|LoadCredential\w*|SetCredential\w*|ImportCredential|Utmp\w+|Kill\w+|SendSIG\w+|FinalKillSignal|WatchdogSignal|Slice|Delegate\w*|Tasks\w+|Device\w+|IP\w+|Socket\w+|Block\w+|ManagedOOM\w+|Startup\w+|Default\w+|InhibitDelayMaxSec|Accounting)$/,
};
export function parseUnitFile(text: string, path: string): { entries: Entry[]; warnings: string[] } {
  const entries: Entry[] = [], warnings: string[] = [];
  const lines = text.split('\n');
  let section = '';
  for (let i = 0; i < lines.length; i++) {
    const line = i + 1;
    let row = lines[i].trim();
    if (!row || /^[#;]/.test(row)) continue;
    while (row.endsWith('\\') && i + 1 < lines.length) { do i++; while (/^\s*[#;]/.test(lines[i] ?? '')); row = `${row.slice(0, -1)} ${(lines[i] ?? '').trim()}`; }
    const head = /^\[([^\]]+)\]$/.exec(row);
    if (head) {
      section = head[1];
      if (!KNOWN[section] && !/^(Socket|Mount|Automount|Path|Slice|Scope|Swap|X-.*)$/.test(section)) warnings.push(`${path}:${line}: Unknown section '${section}'. Ignoring.`);
      continue;
    }
    if (row.startsWith('[')) { warnings.push(`${path}:${line}: Invalid section header '${row}'`); continue; }
    const at = row.indexOf('=');
    if (at < 0) { warnings.push(`${path}:${line}: Missing '=', ignoring line.`); continue; }
    if (!section) { warnings.push(`${path}:${line}: Assignment outside of section. Ignoring.`); continue; }
    const key = row.slice(0, at).trim(), value = row.slice(at + 1).trim();
    if (KNOWN[section] && !KNOWN[section].test(key) && !key.startsWith('X-')) { warnings.push(`${path}:${line}: Unknown key name '${key}' in section '${section}', ignoring.`); continue; }
    if (key === 'OnCalendar' && value && !parseCalendar(value)) { warnings.push(`${path}:${line}: Failed to parse calendar specification, ignoring: ${value}`); continue; }
    if (/^On\w+Sec$|^RestartSec$/.test(key) && value && parseSpan(value) === null) { warnings.push(`${path}:${line}: Failed to parse ${section === 'Timer' ? 'timer value' : `${key}= value`}, ignoring: ${value}`); continue; }
    if (key === 'Type' && !/^(simple|exec|forking|oneshot|dbus|notify|notify-reload|idle)$/.test(value)) { warnings.push(`${path}:${line}: Failed to parse service type, ignoring: ${value}`); continue; }
    if (key === 'Restart' && !/^(no|on-success|on-failure|on-abnormal|on-watchdog|on-abort|always)$/.test(value)) { warnings.push(`${path}:${line}: Failed to parse service restart specifier, ignoring: ${value}`); continue; }
    if (/^Exec(Start|Stop|Reload)/.test(key) && value) {
      const program = value.replace(/^[-@:+!|]*/, '').split(/\s+/)[0].replace(/^["']|["']$/g, '');
      if (!program.startsWith('/') && program.includes('/')) { warnings.push(`${path}:${line}: Neither a valid executable name nor an absolute path: ${program}`); entries.push({ section, key: 'Bad', value: program, line, path }); continue; }
    }
    entries.push({ section, key, value, line, path });
  }
  return { entries, warnings };
}
// All values of a key, an empty one having taken back those before it.
export function values(config: Config | null | undefined, section: string, key: string): string[] {
  let out: string[] = [];
  for (const entry of config?.entries ?? []) if (entry.section === section && entry.key === key) out = entry.value === '' ? [] : [...out, entry.value];
  return out;
}
export const value = (config: Config | null | undefined, section: string, key: string): string | undefined => values(config, section, key).at(-1);
export const words = (config: Config | null | undefined, section: string, key: string) => values(config, section, key).flatMap(text => text.split(/\s+/)).filter(Boolean);
const yes = (text: string | undefined) => /^(1|yes|true|on|y|t)$/i.test(text ?? '');
const specifiers = (m: Machine, name: string, text: string) => text.replace(/%([%nNpiIhuUHtTSCLmbv])/g, (_, c: string) => {
  const [prefix, instance = ''] = name.replace(SUFFIX, '').split('@');
  return ({ '%': '%', n: name, N: name.replace(SUFFIX, ''), p: prefix, i: instance, I: instance.replace(/-/g, '/'), h: '/root', u: 'root', U: '0', H: m.hostname, t: '/run', T: '/tmp', S: '/var/lib', C: '/var/cache', L: '/var/log', m: m.text('/etc/machine-id').trim(), b: journal(m).bootIds.at(-1)!, v: KERNEL[m.distro] } as Record<string, string>)[c];
});

function read(m: Machine, name: string): Config | 'masked' | null {
  const found = locate(m, name);
  if (!found || found === 'masked') return found;
  const dropins = [...(/@[^.]/.test(found.name) ? dropinsOf(m, found.name.replace(/@[^.]+\./, '@.')) : []), ...dropinsOf(m, found.name)];
  const entries: Entry[] = [], warnings: string[] = [];
  for (const path of [found.path, ...dropins]) { const part = parseUnitFile(m.text(path), path); entries.push(...part.entries); warnings.push(...part.warnings); }
  for (const entry of entries) if (/%/.test(entry.value)) entry.value = specifiers(m, found.name, entry.value);
  return { name: found.name, path: found.path, dropins, stamp: stampOf(m, [found.path, ...dropins]), entries, warnings, pinned: false };
}
// A unit as systemd has it in memory. One that runs or is enabled keeps what was read until daemon-reload; others are read afresh.
export function configOf(m: Machine, name: string): Config | 'masked' | null {
  const s = systemd(m), found = locate(m, name);
  if (found === 'masked') return s.configs[name] && unitOf(m, name)?.active === 'active' ? s.configs[name] : 'masked';
  const real = found?.name ?? name, kept = s.configs[real];
  if (kept && (kept.pinned || ['active', 'activating', 'failed'].includes(unitOf(m, real)?.active ?? ''))) return kept;
  const config = read(m, real);
  if (!config || config === 'masked') { delete s.configs[real]; return config; }
  if (kept?.stamp !== config.stamp) for (const line of config.warnings) log(m, 'systemd', line, { pid: 1, priority: 4 });
  s.configs[real] = config;
  adopt(m, config);
  return config;
}
export const unitOf = (m: Machine, name: string): Unit | undefined => services(m).units.find(unit => unit.name === name);
export const changedOnDisk = (m: Machine, name: string) => { const kept = systemd(m).configs[name]; if (!kept) return false; const found = locate(m, name); return found !== 'masked' && stampOf(m, [found?.path ?? kept.path, ...dropinsOf(m, name)]) !== kept.stamp; };
// Has ../state.ts's unit say what the file says.
function adopt(m: Machine, config: Config): Unit {
  const { units } = services(m), { name } = config;
  let unit = unitOf(m, name);
  if (!unit) {
    const exec = value(config, 'Service', 'ExecStart')?.replace(/^[-@:+!|]*/, '') ?? '';
    unit = { name, description: name, path: config.path, type: 'simple', active: 'inactive', sub: 'dead', enabled: 'disabled', preset: m.distro === 'ubuntu' ? 'enabled' : 'disabled', exec, comm: base(exec.split(' ')[0]) };
    units.push(unit);
  }
  const kind = kindOf(name);
  unit.path = config.path; unit.description = value(config, 'Unit', 'Description') ?? name; unit.docs = words(config, 'Unit', 'Documentation');
  const type = value(config, 'Service', 'Type') ?? 'simple';
  unit.type = kind === 'service' ? ['oneshot', 'forking', 'notify', 'dbus'].includes(type) ? type as Unit['type'] : type === 'notify-reload' ? 'notify' : 'simple' : (['timer', 'target', 'socket', 'mount', 'slice', 'scope', 'path'].includes(kind) ? kind : 'target') as Unit['type'];
  if (!systemd(m).programs[name] && kind === 'service') unit.exec = value(config, 'Service', 'ExecStart') ?? '';
  unit.wantedBy = words(config, 'Install', 'WantedBy')[0];
  unit.enabled = stateNow(m, config);
  return unit;
}
export function reload(m: Machine) {
  const s = systemd(m);
  for (const name of Object.keys(s.configs)) {
    const config = read(m, name), unit = unitOf(m, name);
    if (!config || config === 'masked') { if (unit && unit.active !== 'inactive') continue; delete s.configs[name]; if (!config) services(m).units = services(m).units.filter(other => other.name !== name); else if (unit) unit.enabled = 'masked'; continue; }
    if (config.stamp !== s.configs[name].stamp) for (const line of config.warnings) log(m, 'systemd', line, { pid: 1, priority: 4 });
    s.configs[name] = config;
    config.pinned = adopt(m, config).enabled === 'enabled';
  }
  if (m.distro === 'ubuntu') log(m, 'systemd', 'Reloading requested from client PID {}...'.replace('{}', String(m.nextPid)), { pid: 1 });
  log(m, 'systemd', 'Reloading...', { pid: 1 });
  // mount compares fstab's time with this.
  m.put('/run/systemd/systemd-units-load', '');
  arm(m);
}
// Every unit file's name, templates included.
export function unitFiles(m: Machine): string[] {
  const names = new Set<string>();
  for (const dir of DIRS) { const node = m.fs.has(dir); if (node) for (const name of m.fs.list(node)) if (SUFFIX.test(name)) names.add(name); }
  return [...names].sort((a, b) => kindOf(a) === kindOf(b) ? order(a, b) : ORDER.indexOf(kindOf(a)) - ORDER.indexOf(kindOf(b)));
}
export const order = (a: string, b: string) => { const [x, y] = [a.toLowerCase(), b.toLowerCase()]; return x < y ? -1 : x > y ? 1 : 0; };
export const ORDER = ['automount', 'device', 'mount', 'path', 'scope', 'service', 'slice', 'socket', 'swap', 'target', 'timer'];

// Links that enable a unit
const linksTo = (m: Machine, name: string, dir: string): string[] => {
  const top = m.fs.has(dir), out: string[] = [];
  if (!top) return out;
  for (const entry of m.fs.list(top)) {
    if (/\.(wants|requires)$/.test(entry)) { const node = m.fs.has(`${dir}/${entry}`); if (node?.entries?.has(name)) out.push(`${dir}/${entry}/${name}`); continue; }
    const node = m.fs.has(`${dir}/${entry}`, ROOT, '/', false);
    if (node?.type === 'l' && entry !== name && base(node.target ?? '') === name && entry !== 'default.target') out.push(`${dir}/${entry}`);
  }
  return out;
};
function stateNow(m: Machine, config: Config): Unit['enabled'] {
  if (config.path.startsWith(`${TRANSIENT}/`)) return 'transient';
  const links = linksTo(m, config.name, ETC).filter(path => /\.(wants|requires)\//.test(path) || words(config, 'Install', 'Alias').includes(base(path)));
  if (links.length) return 'enabled';
  if (config.name.includes('@.') && linksTo(m, config.name.replace('@.', `@${value(config, 'Install', 'DefaultInstance') ?? ''}.`), ETC).length) return 'enabled';
  const install = config.entries.filter(entry => entry.section === 'Install');
  return !install.some(entry => entry.value && entry.key !== 'DefaultInstance') ? 'static' : install.some(entry => entry.key !== 'Also') ? 'disabled' : 'indirect';
}
// What is-enabled says: also of names that are only links.
export function enabledState(m: Machine, name: string): string | null {
  const node = m.fs.has(`${ETC}/${name}`, ROOT, '/', false) ?? m.fs.has(`${LIB}/${name}`, ROOT, '/', false);
  if (node?.type === 'l' && node.target !== '/dev/null' && base(node.target ?? '') !== name) return m.fs.has(`${ETC}/${name}`) || m.fs.has(`${LIB}/${name}`) ? 'alias' : null;
  const config = read(m, name);
  return config === 'masked' ? 'masked' : config && stateNow(m, config);
}
export const presetOf = (m: Machine, name: string) => unitOf(m, name)?.preset ?? (m.distro === 'ubuntu' ? 'enabled' : 'disabled');
export function enable(m: Machine, name: string): { lines: string[]; bare: boolean } {
  const config = read(m, name);
  if (!config || config === 'masked') return { lines: [], bare: false };
  const lines: string[] = [];
  const instance = name.includes('@.') ? name.replace('@.', `@${value(config, 'Install', 'DefaultInstance') ?? ''}.`) : name;
  const link = (path: string) => {
    if (m.fs.has(path, ROOT, '/', false)) return;
    m.fs.mkdirp(path.slice(0, path.lastIndexOf('/')));
    m.fs.symlink(config.path, path, ROOT);
    lines.push(`Created symlink ${path} → ${config.path}.`);
  };
  for (const alias of words(config, 'Install', 'Alias')) link(`${ETC}/${alias}`);
  for (const target of words(config, 'Install', 'WantedBy')) link(`${ETC}/${target}.wants/${instance}`);
  for (const target of words(config, 'Install', 'RequiredBy')) link(`${ETC}/${target}.requires/${instance}`);
  for (const also of words(config, 'Install', 'Also')) if (enabledState(m, also) === 'disabled') lines.push(...enable(m, also).lines);
  refresh(m, name);
  return { lines, bare: !config.entries.some(entry => entry.section === 'Install' && entry.value) };
}
export function disable(m: Machine, name: string): string[] {
  const config = read(m, name), lines: string[] = [];
  const names = config && config !== 'masked' ? [name, ...words(config, 'Install', 'Also')] : [name];
  for (const one of names) {
    const instance = one.includes('@.') ? [one.replace('@.', '@tty1.')] : [];
    for (const path of [one, ...instance].flatMap(other => linksTo(m, other, ETC)).sort((a, b) => Number(!/\.(wants|requires)\//.test(a)) - Number(!/\.(wants|requires)\//.test(b)))) { m.fs.unlink(path, ROOT); lines.push(`Removed "${path}".`); }
    refresh(m, one);
  }
  return lines;
}
// Enabling and masking have systemd read its files again.
function refresh(m: Machine, name: string) {
  const unit = unitOf(m, name), state = enabledState(m, name);
  if (unit && state) unit.enabled = state as Unit['enabled'];
  reloadQuietly(m);
}
export function reloadQuietly(m: Machine) { const before = journal(m).entries.length; reload(m); journal(m).entries.splice(before); }

// Running
export const labelOf = (m: Machine, unit: Unit) => m.distro === 'ubuntu' ? unit.description === unit.name ? unit.name : `${unit.name} - ${unit.description}` : unit.description;
LOG_LISTENERS.push((m, entry) => { if (entry.unit) entry.run = systemd(m).runs[entry.unit]?.invocation; });
const say = (m: Machine, unit: Unit, message: string, priority = 6) => log(m, 'systemd', message, { pid: 1, unit: unit.name, priority });
const EXIT: Record<number, string> = { 0: 'SUCCESS', 1: 'FAILURE', 2: 'INVALIDARGUMENT', 3: 'NOTIMPLEMENTED', 4: 'NOPERMISSION', 5: 'NOTINSTALLED', 6: 'NOTCONFIGURED', 7: 'NOTRUNNING', 64: 'USAGE', 65: 'DATAERR', 66: 'NOINPUT', 67: 'NOUSER', 68: 'NOHOST', 69: 'UNAVAILABLE', 70: 'SOFTWARE', 71: 'OSERR', 72: 'OSFILE', 73: 'CANTCREAT', 74: 'IOERR', 75: 'TEMPFAIL', 76: 'PROTOCOL', 77: 'NOPERM', 78: 'CONFIG', 200: 'CHDIR', 203: 'EXEC', 209: 'STDOUT', 216: 'GROUP', 217: 'USER', 255: 'EXCEPTION' };
// As systemctl status shows it, which names only the codes that are systemd's own, and as the log has it.
export const exitText = (exit: Exit) => exit.signal ? `code=killed, signal=${SIGNALS[exit.signal]}` : `code=exited, status=${exit.status}${exit.status in EXIT && (exit.status < 2 || exit.status >= 200) ? `/${EXIT[exit.status]}` : ''}`;
const killedText = (exit: Exit) => exit.signal ? `code=killed, status=${exit.signal}/${SIGNALS[exit.signal]}` : `code=exited, status=${exit.status}/${EXIT[exit.status] ?? 'n/a'}`;

// A shell for what runs with no terminal: its output goes line by line to `line`.
export function silentShell(m: Machine, user: User, env: Record<string, string>, line: (text: string, error: boolean) => void): { sh: Shell; flush(): void } {
  const host: Host = { write() {}, ask: () => Promise.resolve(null), screen: () => Promise.resolve(), clear() {}, columns: 80 };
  const sh = new Shell(m, host, user);
  sh.vars = new Map(); sh.tty = '?';
  for (const [name, text] of Object.entries(env)) sh.set(name, text, true);
  sh.set('IFS', ' \t\n'); sh.set('PS4', '+ ');
  sh.set('PWD', sh.cwd, true);
  const rest = ['', ''];
  const writer = (at: 0 | 1): Output => ({ tty: false, write: text => { const lines = (rest[at] + text).split('\n'); rest[at] = lines.pop()!; for (const one of lines) line(one, at === 1); } });
  sh.io.set(0, sh.keyboard()); (sh.io.get(0) as { tty: boolean }).tty = false;
  sh.io.set(1, writer(0)); sh.io.set(2, writer(1));
  return { sh, flush() { rest.forEach((text, i) => { if (text) line(text, i === 1); rest[i] = ''; }); } };
}
export const descendants = (m: Machine, pid: number): Process[] => [...m.procs.values()].filter(p => p.ppid === pid).flatMap(p => [p, ...descendants(m, p.pid)]);
// Runs a program as the process `main` until it ends. The clock waits for it, but not for its sleeping (World.settle).
export async function runAs(sh: Shell, main: Process, command: string[] | string): Promise<{ status: number; signal?: number }> {
  const { m } = sh, { world } = m;
  const work: Work = { waits: 0 };
  world.working.add(work);
  sh.work = work; sh.pid = main.pid; sh.adopt(main, null);
  const script = (text: string, name: string, args: string[], bash = false) => {
    const child = sh.child();
    if (m.distro === 'ubuntu' && !bash) child.options.add('dash');
    child.pid = main.pid; child.adopt(main); child.name = name; child.script = name; child.args = args;
    return child.isolated(() => child.runText(text));
  };
  const program = async (): Promise<number> => {
    if (typeof command === 'string') return script(command, '/bin/sh', []);
    const [name, ...args] = command, found = sh.find(name);
    if (typeof found === 'string') return 127;
    const { bin } = found.node;
    if (bin && ['bash', 'sh', 'dash'].includes(bin)) {
      const c = args.findIndex(arg => /^-\w*c$/.test(arg));
      if (c >= 0) return script(args[c + 1] ?? '', args[c + 2] ?? name, args.slice(c + 3), bin === 'bash');
      const file = args.findIndex(arg => !arg.startsWith('-')), text = file >= 0 ? m.fs.has(args[file], sh.cred, sh.cwd) : null;
      if (text?.type === 'f') return script(m.fs.text(text), args[file], args.slice(file + 1), bin === 'bash');
      if (file >= 0) { sh.stderr(`${name}: ${args[file]}: No such file or directory\n`); return 127; }
    }
    if (!bin) {
      const text = m.fs.text(found.node), [, interpreter = '/bin/sh', option = ''] = /^#!\s*(\S+)[ \t]*([^\n]*)/.exec(text) ?? [];
      const runner = base(interpreter) === 'env' ? option.trim() : base(interpreter);
      if (['bash', 'sh', 'dash'].includes(runner)) return script(text, found.path, args, runner === 'bash');
    }
    sh.only = main;
    return sh.invoke(command, { functions: false, builtin: false });
  };
  try { return { status: await program() }; } catch (error) {
    if (!(error instanceof Killed)) throw error;
    return { status: 128 + error.signal, signal: error.signal };
  } finally {
    world.working.delete(work);
    sh.life.end();
    for (const p of descendants(m, main.pid)) m.procs.delete(p.pid);
    m.procs.delete(main.pid);
  }
}

// $VAR and "quoted words" of an Exec line.
function commandWords(text: string, env: Record<string, string>): string[] {
  const out: string[] = [];
  for (const [, double, single, bare] of text.matchAll(/"((?:[^"\\]|\\.)*)"|'([^']*)'|((?:[^\s"'\\]|\\.)+(?:"[^"]*"|'[^']*'|[^\s"'\\]|\\.)*)/g)) {
    let word = (double ?? single ?? bare ?? '').replace(/\\(.)/g, (whole, c: string) => ({ n: '\n', t: '\t', '\\': '\\', '"': '"', "'": "'", ' ': ' ' } as Record<string, string>)[c] ?? whole);
    if (bare !== undefined) word = word.replace(/"([^"]*)"|'([^']*)'/g, (_, a?: string, b?: string) => a ?? b ?? '');
    const whole = /^\$(\w+)$/.exec(word);
    if (whole && bare !== undefined) { out.push(...(env[whole[1]] ?? '').split(/\s+/).filter(Boolean)); continue; }
    out.push(word.replace(/\$\$|\$\{(\w+)\}/g, (all, name?: string) => all === '$$' ? '$' : env[name!] ?? ''));
  }
  return out;
}
function environmentOf(m: Machine, config: Config, user: User | undefined, main?: number): { env: Record<string, string>; missing?: string } {
  const env: Record<string, string> = { LANG: /^LANG=(\S+)/m.exec(m.text('/etc/default/locale') || m.text('/etc/locale.conf'))?.[1].replace(/"/g, '') ?? 'C.UTF-8', PATH: '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin' };
  if (user && value(config, 'Service', 'User')) Object.assign(env, { HOME: user.home, LOGNAME: user.name, USER: user.name, SHELL: user.shell });
  for (const text of values(config, 'Service', 'Environment')) for (const word of commandWords(text, {})) { const at = word.indexOf('='); if (at > 0) env[word.slice(0, at)] = word.slice(at + 1); }
  for (const file of values(config, 'Service', 'EnvironmentFile')) {
    const path = file.replace(/^-/, ''), node = m.fs.has(path);
    if (!node) { if (!file.startsWith('-')) return { env, missing: path }; continue; }
    for (const row of m.text(path).split('\n')) { const found = /^\s*([A-Za-z_]\w*)=(.*)$/.exec(row); if (found) env[found[1]] = found[2].trim().replace(/^(["'])(.*)\1$/, '$2'); }
  }
  if (main) env.MAINPID = String(main);
  return { env };
}
// One Exec line, from its checks (user, directory, program) to its end.
async function execute(m: Machine, unit: Unit, config: Config, line: string, main: boolean): Promise<Exit & { ignore: boolean }> {
  const marks = /^[-@:+!|]*/.exec(line)![0], text = line.slice(marks.length), ignore = marks.includes('-');
  const userName = value(config, 'Service', 'User'), user = userName ? m.user(/^\d+$/.test(userName) ? Number(userName) : userName) : m.user(0);
  const { env, missing } = environmentOf(m, config, user, unit.pid);
  const command = commandWords(text, env), name = base(command[0] ?? '');
  const process = m.spawn({ args: command.join(' '), comm: name.slice(0, 15), uid: user?.uid ?? 0, stat: 'Ss', unit: unit.name, rss: 3400 });
  const done = (status: number, signal?: number) => { m.procs.delete(process.pid); return { pid: process.pid, command: text, status, signal, ignore }; };
  if (main) unit.pid = process.pid;
  const fail = (status: number, ...why: string[]) => { for (const message of why) log(m, m.distro === 'ubuntu' ? `(${name.slice(0, 13)})` : 'systemd', `${unit.name}: ${message}`, { pid: process.pid, unit: unit.name, priority: 3 }); return done(status); };
  if (missing) { say(m, unit, `${unit.name}: Failed to load environment files: No such file or directory`, 4); return { ...done(1), missing: true }; }
  if (!user) return fail(217, 'Failed to determine user credentials: No such process', `Failed at step USER spawning ${command[0]}: No such process`);
  let sh: Shell, flush: () => void;
  const streams = [value(config, 'Service', 'StandardOutput') ?? 'journal', value(config, 'Service', 'StandardError') ?? 'inherit'];
  if (streams[1] === 'inherit') streams[1] = streams[0];
  const ident = value(config, 'Service', 'SyslogIdentifier') ?? name;
  const facility = value(config, 'Service', 'SyslogFacility') ?? 'daemon';
  for (const stream of new Set(streams)) if (stream.startsWith('truncate:') || stream.startsWith('file:')) m.put(stream.slice(stream.indexOf(':') + 1), '');
  // eslint-disable-next-line prefer-const
  ({ sh, flush } = silentShell(m, user, env, (row, error) => {
    const stream = streams[error ? 1 : 0];
    if (stream === 'null') return;
    if (/^(append|file|truncate):/.test(stream)) { m.append(stream.slice(stream.indexOf(':') + 1), `${row}\n`); return; }
    const level = /^<([0-7])>/.exec(row);
    if (row) log(m, ident, level ? row.slice(3) : row, { pid: process.pid, unit: unit.name, facility, priority: level ? Number(level[1]) : 6 });
  }));
  const dir = value(config, 'Service', 'WorkingDirectory') ?? '/', place = dir === '~' ? user.home : dir.replace(/^-/, '');
  if (m.fs.has(place, sh.cred)?.type !== 'd' && !dir.startsWith('-')) return fail(200, 'Changing to the requested working directory failed: No such file or directory', `Failed at step CHDIR spawning ${command[0]}: No such file or directory`);
  sh.cwd = m.fs.has(place)?.type === 'd' ? place : '/'; sh.set('PWD', sh.cwd, true);
  for (const [key, root] of [['RuntimeDirectory', '/run'], ['StateDirectory', '/var/lib'], ['CacheDirectory', '/var/cache'], ['LogsDirectory', '/var/log']]) for (const one of words(config, 'Service', key)) { const node = m.fs.mkdirp(`${root}/${one}`); node.uid = user.uid; node.gid = user.gid; }
  const found = command[0] ? sh.find(command[0]) : '';
  if (typeof found === 'string') { const why = found.endsWith('denied') ? 'Permission denied' : 'No such file or directory'; return fail(203, `Failed to ${why.startsWith('P') ? 'execute' : 'locate executable'} ${command[0]}: ${why}`, `Failed at step EXEC spawning ${command[0]}: ${why}`); }
  if (!found.node.bin && !m.fs.text(found.node).startsWith('#!')) return fail(203, `Failed to execute ${command[0]}: Exec format error`, `Failed at step EXEC spawning ${command[0]}: Exec format error`);
  if (!found.node.bin) { const interpreter = /^#!\s*(\S+)/.exec(m.fs.text(found.node))?.[1] ?? ''; if (!m.fs.has(interpreter)) return fail(203, `Failed to execute ${command[0]}: No such file or directory`, `Failed at step EXEC spawning ${command[0]}: No such file or directory`); process.args = [interpreter, found.path, ...command.slice(1)].join(' '); }
  const { status, signal } = await runAs(sh, process, command);
  flush();
  return { pid: process.pid, command: text, status, signal, ignore };
}

export type Outcome = { ok: true } | { ok: false; why: 'missing' | 'masked' | 'bad' | 'failed' | 'resources' | 'signal' | 'dependency' | 'limit' | 'timer' | 'refused' };
// Whether the daemon behind a unit is one of the system's own, which only looks as if it ran.
const isShown = (m: Machine, config: Config) => { const program = systemd(m).programs[config.name]; const path = value(config, 'Service', 'ExecStart')?.replace(/^[-@:+!|]*/, '').split(/\s+/)[0] ?? ''; return program !== undefined && (program.startsWith('/') ? path === program && Boolean(m.fs.has(path)) : base(path) === program); };
const runnable = (m: Machine, config: Config) => { const program = value(config, 'Service', 'ExecStart')?.replace(/^[-@:+!|]*/, '').split(/\s+/)[0] ?? ''; return Boolean(m.fs.has(program)); };

function conditionFails(m: Machine, config: Config): string | null {
  for (const { section, key, value: text } of config.entries) {
    if (section !== 'Unit' || !text) continue;
    const not = text.startsWith('!'), path = text.replace(/^[!|]*/, ''), node = m.fs.has(path);
    const holds = key === 'ConditionPathExists' ? Boolean(node) : key === 'ConditionPathIsDirectory' ? node?.type === 'd' : key === 'ConditionFileNotEmpty' ? node?.type === 'f' && m.fs.sizeOf(node) > 0 : key === 'ConditionDirectoryNotEmpty' ? node?.type === 'd' && node.entries!.size > 0 : key === 'ConditionFileIsExecutable' ? node?.type === 'f' && (node.mode & 0o111) !== 0 : key === 'ConditionUser' ? path === 'root' || path === '0' : key === 'ConditionHost' ? path === m.hostname : null;
    if (holds !== null && holds === not) return `${key}=${text}`;
  }
  return null;
}
// Starts a unit with what it requires. What the system's own daemons do happens before the first await.
export async function start(m: Machine, asked: string, seen: Set<string> = new Set()): Promise<Outcome> {
  const config = configOf(m, asked);
  if (config === 'masked') return { ok: false, why: 'masked' };
  if (!config) return { ok: false, why: 'missing' };
  const { name } = config, unit = adopt(m, config), run = runOf(m, name), kind = kindOf(name);
  if (unit.active === 'active') return { ok: true };
  if (seen.has(name)) return { ok: true };
  seen.add(name);
  const refuse = (message: string): Outcome => { say(m, unit, `${name}: ${message}`, 3); return { ok: false, why: 'bad' }; };
  const bad = config.entries.find(entry => entry.key === 'Bad');
  if (bad) return refuse('Unit configuration has fatal error, unit will not be started.');
  if (kind === 'service') {
    const starts = values(config, 'Service', 'ExecStart');
    if (!starts.length && !(value(config, 'Service', 'Type') === 'oneshot' && value(config, 'Service', 'ExecStop'))) return refuse('Service has no ExecStart=, ExecStop=, or SuccessAction=. Refusing.');
    if (starts.length > 1 && value(config, 'Service', 'Type') !== 'oneshot') return refuse('Service has more than one ExecStart= setting, which is only allowed for Type=oneshot services. Refusing.');
    if (value(config, 'Service', 'Type') === 'oneshot' && ['always', 'on-success'].includes(value(config, 'Service', 'Restart') ?? '')) return refuse('Service has Restart= set to either always or on-success, which isn\'t allowed for Type=oneshot services. Refusing.');
  }
  if (kind === 'timer' && !config.entries.some(entry => entry.section === 'Timer' && /^On/.test(entry.key) && entry.value)) return refuse('Timer unit lacks value setting. Refusing.');
  for (const key of ['Requires', 'BindsTo', 'Requisite', 'Wants']) for (const other of words(config, 'Unit', key)) {
    const need = unitOf(m, locatedName(m, other));
    if (need?.active === 'active' || kindOf(other) === 'slice' || (key === 'Wants' && !locate(m, other))) continue;
    if (key !== 'Wants' && !locate(m, other)) return { ok: false, why: 'missing' };
    const outcome = await start(m, other, seen);
    if (!outcome.ok && key !== 'Wants') { say(m, unit, `Dependency failed for ${labelOf(m, unit)}.`, 4); say(m, unit, `${name}: Job ${name}/start failed with result 'dependency'.`, 5); return { ok: false, why: 'dependency' }; }
  }
  // What it needs may have started it meanwhile (a socket that something waited in).
  if ((unit as Unit).active === 'active') return { ok: true };
  const skipped = conditionFails(m, config);
  if (skipped) { say(m, unit, `${labelOf(m, unit)} was skipped because of an unmet condition check (${skipped}).`); return { ok: true }; }
  for (const other of words(config, 'Unit', 'Conflicts')) if (unitOf(m, other)?.active === 'active') await stop(m, other);
  if (kind === 'timer') {
    if (!locate(m, targetOf(config))) { say(m, unit, `${name}: Refusing to start, unit ${targetOf(config)} to trigger not loaded.`, 4); say(m, unit, `Failed to start ${labelOf(m, unit)}.`, 3); return { ok: false, why: 'timer' }; }
    up(m, unit, 'waiting');
    systemd(m).timers[name] = { ...systemd(m).timers[name], since: m.now() };
    say(m, unit, `Started ${labelOf(m, unit)}.`);
    arm(m);
    return { ok: true };
  }
  if (kind !== 'service') {
    up(m, unit, kind === 'socket' ? 'listening' : kind === 'mount' ? 'mounted' : kind === 'path' ? 'waiting' : 'active');
    say(m, unit, kind === 'target' ? `Reached target ${labelOf(m, unit)}.` : kind === 'socket' ? `Listening on ${labelOf(m, unit)}.` : kind === 'mount' ? `Mounted ${labelOf(m, unit)}.` : `Started ${labelOf(m, unit)}.`);
    if (kind === 'target') for (const other of wants(m, name)) if (unitOf(m, other)?.active !== 'active') await start(m, other, seen);
    return { ok: true };
  }
  if (!run.again) run.invocation++;
  run.again = false;
  // Too many starts in a short time.
  const burst = Number(value(config, 'Unit', 'StartLimitBurst') ?? 5), within = parseSpan(value(config, 'Unit', 'StartLimitIntervalSec') ?? value(config, 'Unit', 'StartLimitInterval') ?? '10') ?? 10_000;
  run.starts = run.starts.filter(at => at > m.now() - within);
  if (within > 0 && run.starts.length >= burst) {
    say(m, unit, `${name}: Start request repeated too quickly.`, 4); say(m, unit, `${name}: Failed with result '${run.result === 'success' ? 'start-limit-hit' : run.result}'.`, 4); say(m, unit, `Failed to start ${labelOf(m, unit)}.`, 3);
    unit.active = 'failed'; unit.sub = 'failed'; unit.since = m.now(); run.restartAt = undefined; if (run.result === 'success') run.result = 'start-limit-hit';
    return { ok: false, why: 'limit' };
  }
  run.starts.push(m.now());
  Object.assign(run, { serial: run.serial + 1, main: undefined, pre: [], startedAt: m.now(), endedAt: undefined, result: 'success', restartAt: undefined, stopping: false });
  const shown = isShown(m, config);
  if (shown && !(unit.type === 'oneshot' && runnable(m, config) && value(config, 'Service', 'RemainAfterExit') !== 'yes')) return show(m, unit, config);
  return launch(m, unit, config, run);
}
const locatedName = (m: Machine, name: string) => { const found = locate(m, name); return found && found !== 'masked' ? found.name : name; };
export const targetOf = (config: Config) => value(config, 'Timer', 'Unit') ?? config.name.replace(/\.timer$/, '.service');
function up(m: Machine, unit: Unit, sub: string) { unit.active = 'active'; unit.sub = sub; unit.since = m.now(); }
// AlmaLinux's sshd_config has SyslogFacility AUTHPRIV, so that only root reads its lines.
const sshFacility = (m: Machine) => m.distro === 'rhel' ? 'authpriv' : 'auth';
// A daemon of the system: its settings are checked, then its process and its lines in the log appear.
function show(m: Machine, unit: Unit, config: Config): Outcome {
  const { name } = unit, run = runOf(m, name), slow = unit.type !== 'simple' || values(config, 'Service', 'ExecStartPre').length > 0;
  if (slow) say(m, unit, `Starting ${labelOf(m, unit)}...`);
  const wrong = UNIT_CHECKS[name]?.(m, unit, 'start');
  // One that systemd does not wait for has started, and then gives up; it may be started again (Restart=).
  if (wrong && unit.type === 'simple') {
    const pid = m.nextPid++;
    if (!slow) say(m, unit, `Started ${labelOf(m, unit)}.`);
    for (const line of wrong) log(m, unit.comm, line.replace('{pid}', String(pid).padStart(7)), { pid, unit: name, priority: 3 });
    ended(m, unit, config, run, { pid, command: unit.exec, status: 1 }, true, false);
    return { ok: true };
  }
  if (wrong) {
    const pid = m.nextPid++;
    for (const line of wrong) log(m, unit.comm, line, { pid, unit: name, priority: 3 });
    // The one before it is what looks at the settings; one with a dash may fail, and is not meant.
    const first = values(config, 'Service', 'ExecStartPre').find(command => !command.startsWith('-'));
    run.pre = first !== undefined ? [{ key: 'ExecStartPre', pid, command: first, status: name.startsWith('ssh') ? 255 : 1 }] : [];
    if (!run.pre.length) run.main = { pid, command: unit.exec, status: name.startsWith('ssh') ? 255 : 1 };
    const exit = run.pre[0] ?? run.main!;
    say(m, unit, `${name}: ${run.pre.length ? 'Control' : 'Main'} process exited, ${killedText(exit)}`, 5);
    say(m, unit, `${name}: Failed with result 'exit-code'.`, 4);
    say(m, unit, `Failed to start ${labelOf(m, unit)}.`, 3);
    unit.active = 'failed'; unit.sub = 'failed'; unit.since = m.now(); run.result = 'exit-code'; run.endedAt = m.now();
    return { ok: false, why: 'failed' };
  }
  if (unit.type === 'oneshot') {
    const stays = yes(value(config, 'Service', 'RemainAfterExit'));
    if (stays) up(m, unit, 'exited'); else { unit.active = 'inactive'; unit.sub = 'dead'; unit.since = m.now(); say(m, unit, `${name}: Deactivated successfully.`); }
    run.main = { pid: m.nextPid++, command: value(config, 'Service', 'ExecStart') ?? unit.exec, status: 0 };
    run.endedAt = m.now();
    say(m, unit, `Finished ${labelOf(m, unit)}.`);
    return { ok: true };
  }
  const seed = SEEDS(m.distro).find(one => one.name === name);
  const pid = seed?.pid && systemd(m).booting && !m.procs.has(seed.pid) ? seed.pid : undefined;
  const process = m.spawn({ pid, args: unit.exec, comm: unit.comm.slice(0, 15), uid: unit.user ? m.user(unit.user)?.uid ?? 0 : 0, stat: name.startsWith('getty@') ? 'Ss+' : 'Ss', tty: /^getty@(\w+)\./.exec(name)?.[1] ?? '?', unit: name, ...(seed?.rss && { rss: seed.rss, vsz: seed.rss * 2 + 5000 }) });
  up(m, unit, 'running'); unit.pid = process.pid; unit.exitStatus = unit.exitSignal = undefined;
  UNIT_STARTED[name]?.(m, unit);
  if (!slow) say(m, unit, `Started ${labelOf(m, unit)}.`);
  for (const line of seed?.log ?? []) {
    const text = line.replace('{port}', String(unit.ports?.find(port => port.proto === 'tcp')?.port ?? 22)).replace('{pid}', String(process.pid)).replace('{epoch}', (m.now() / 1000).toFixed(4)).replace('Running @reboot jobs', systemd(m).booting ? 'Running @reboot jobs' : 'Skipping @reboot jobs -- not system startup').replace('{now}', `${new Date(m.now()).toUTCString().slice(0, 25)} UTC`);
    log(m, name === 'NetworkManager.service' ? 'NetworkManager' : base(unit.comm) === 'systemd-timesyn' ? 'systemd-timesyncd' : unit.comm === 'dbus-broker-lau' ? 'dbus-broker-launch' : unit.comm, text, { pid: process.pid, unit: name, facility: name.startsWith('cron') ? 'cron' : name.startsWith('ssh') ? sshFacility(m) : name === 'rsyslog.service' ? 'syslog' : 'daemon' });
  }
  if (slow) say(m, unit, `Started ${labelOf(m, unit)}.`);
  return { ok: true };
}
// A service whose program really runs.
async function launch(m: Machine, unit: Unit, config: Config, run: Run): Promise<Outcome> {
  const { name } = unit, { serial } = run, pre = [...values(config, 'Service', 'ExecStartPre')], waits = pre.length > 0 || unit.type !== 'simple';
  unit.active = 'activating'; unit.sub = pre.length ? 'start-pre' : 'start'; unit.since = m.now();
  if (waits) say(m, unit, `Starting ${labelOf(m, unit)}...`);
  const giveUp = (exit: Exit, main: boolean): Outcome => { ended(m, unit, config, run, exit, main, true); return { ok: false, why: exit.missing ? 'resources' : exit.signal ? 'signal' : 'failed' }; };
  for (const line of pre) {
    const exit = await execute(m, unit, config, line, false);
    if (run.serial !== serial) return { ok: true };
    run.pre.push({ ...exit, key: 'ExecStartPre' });
    if ((exit.status || exit.signal) && !exit.ignore) return giveUp(exit, false);
  }
  const lines = values(config, 'Service', 'ExecStart');
  if (unit.type === 'oneshot' || unit.type === 'forking') {
    unit.sub = 'start';
    for (const line of lines) {
      const exit = await execute(m, unit, config, line, true);
      if (run.serial !== serial) return { ok: true };
      run.main = exit; unit.pid = undefined;
      if (line !== lines.at(-1) && !exit.status && !exit.signal) run.pre.push({ ...exit, key: 'ExecStart' });
      if ((exit.status || exit.signal) && !exit.ignore && !allowed(config, exit)) return giveUp(exit, true);
    }
    run.endedAt = m.now();
    for (const line of values(config, 'Service', 'ExecStartPost')) await execute(m, unit, config, line, false);
    if (unit.type === 'forking' || yes(value(config, 'Service', 'RemainAfterExit'))) up(m, unit, 'exited');
    else { unit.active = 'inactive'; unit.sub = 'dead'; unit.since = m.now(); say(m, unit, `${name}: Deactivated successfully.`); }
    say(m, unit, unit.type === 'oneshot' ? `Finished ${labelOf(m, unit)}.` : `Started ${labelOf(m, unit)}.`);
    arm(m);
    return { ok: true };
  }
  up(m, unit, 'running');
  say(m, unit, `Started ${labelOf(m, unit)}.`);
  void execute(m, unit, config, lines[0], true).then(exit => { if (run.serial === serial) ended(m, unit, config, run, exit, true, false); });
  for (const line of values(config, 'Service', 'ExecStartPost')) await execute(m, unit, config, line, false);
  return { ok: true };
}
const allowed = (config: Config, exit: Exit) => words(config, 'Service', 'SuccessExitStatus').some(word => exit.signal ? word.replace(/^SIG/, '') === SIGNALS[exit.signal] : word === String(exit.status) || word === EXIT[exit.status]);
// The end of a service's process: what the log says, and whether it is started again.
function ended(m: Machine, unit: Unit, config: Config, run: Run, exit: Exit, main: boolean, starting: boolean) {
  const { name } = unit;
  if (main) run.main = exit;
  run.endedAt = m.now(); unit.pid = undefined; unit.since = m.now();
  if (exit.signal) unit.exitSignal = exit.signal; else unit.exitStatus = exit.status;
  const clean = exit.signal ? [1, 2, 13, 15].includes(exit.signal) && unit.type !== 'oneshot' || allowed(config, exit) : exit.status === 0 || allowed(config, exit);
  if (exit.missing) { if (main) run.main = undefined; say(m, unit, `${name}: Failed to spawn '${main ? 'start' : 'start-pre'}' task: No such file or directory`, 4); }
  else if (!clean || exit.status) if (!(exit.signal && clean)) say(m, unit, `${name}: ${main ? 'Main' : 'Control'} process exited, ${killedText(exit)}`, clean ? 6 : 5);
  if (run.stopping) return;
  run.result = clean ? 'success' : exit.missing ? 'resources' : exit.signal ? 'signal' : 'exit-code';
  if (clean) say(m, unit, `${name}: Deactivated successfully.`); else say(m, unit, `${name}: Failed with result '${run.result}'.`, 4);
  if (starting) say(m, unit, `Failed to start ${labelOf(m, unit)}.`, 3);
  if (clean && yes(value(config, 'Service', 'RemainAfterExit'))) { up(m, unit, 'exited'); return; }
  const policy = value(config, 'Service', 'Restart') ?? 'no';
  const again = policy === 'always' || (policy === 'on-success' && clean) || (policy === 'on-failure' && !clean) || (['on-abnormal', 'on-abort'].includes(policy) && !clean && Boolean(exit.signal));
  if (again && !words(config, 'Service', 'RestartPreventExitStatus').includes(String(exit.signal ?? exit.status))) {
    unit.active = 'activating'; unit.sub = 'auto-restart';
    run.restartAt = m.now() + Math.max(1, parseSpan(value(config, 'Service', 'RestartSec') ?? '100ms') ?? 100);
    arm(m);
    return;
  }
  unit.active = clean ? 'inactive' : 'failed'; unit.sub = clean ? 'dead' : 'failed';
  const then = clean ? words(config, 'Unit', 'OnSuccess') : words(config, 'Unit', 'OnFailure');
  if (then.length) { if (!clean) say(m, unit, `${name}: Triggering OnFailure= dependencies.`, 6); for (const other of then) void start(m, other); }
  tidy(m, name);
  arm(m);
}
// Forgets a unit that systemd-run made.
export function drop(m: Machine, name: string) {
  const s = systemd(m);
  if (m.fs.has(`${TRANSIENT}/${name}`)) m.fs.unlink(`${TRANSIENT}/${name}`, ROOT);
  delete s.configs[name]; delete s.timers[name];
  services(m).units = services(m).units.filter(unit => unit.name !== name);
}
// Such units go by themselves once they have nothing more to do; one that failed stays to be looked at.
function tidy(m: Machine, name: string) {
  const mine = (unit: Unit | undefined) => unit?.path.startsWith(`${TRANSIENT}/`), unit = unitOf(m, name);
  if (kindOf(name) === 'timer') { const target = systemd(m).configs[name] && targetOf(systemd(m).configs[name]); if (mine(unit)) drop(m, name); if (target) tidy(m, target); return; }
  const timers = services(m).units.filter(one => one.type === 'timer' && one.active === 'active' && mine(one) && targetOf(systemd(m).configs[one.name]) === name);
  for (const timer of timers) if (nextTrigger(m, timer.name) === null) drop(m, timer.name);
  if (mine(unit) && unit!.active === 'inactive' && !timers.some(timer => unitOf(m, timer.name))) drop(m, name);
}
export async function stop(m: Machine, asked: string): Promise<Outcome> {
  const name = locatedName(m, asked), unit = unitOf(m, name) ?? unitOf(m, asked);
  if (!unit) return { ok: false, why: 'missing' };
  if (unit.active === 'inactive') return { ok: true };
  const config = systemd(m).configs[unit.name] ?? null, run = runOf(m, unit.name);
  if (unit.active === 'failed') { if (run.restartAt === undefined) return { ok: true }; }
  run.restartAt = undefined;
  const kind = kindOf(unit.name), waiting = unit.active === 'activating';
  if (kind === 'service') {
    if (unit.pid || (!waiting && config && (isShown(m, config) || values(config, 'Service', 'ExecStop').length))) say(m, unit, `Stopping ${labelOf(m, unit)}...`);
    run.stopping = true;
    if (config && !isShown(m, config)) for (const line of values(config, 'Service', 'ExecStop')) await execute(m, unit, config, line, false);
    const pid = unit.pid, main = pid === undefined ? undefined : m.procs.get(pid);
    if (main?.signal) {
      const signal = Math.max(1, SIGNALS.indexOf((value(config, 'Service', 'KillSignal') ?? 'TERM').replace(/^SIG/, '')));
      // To all of its processes, as systemd does.
      for (const p of descendants(m, pid!).reverse()) m.kill(p.pid, signal);
      m.kill(pid!, signal);
      for (let i = 0; i < 400 && m.procs.has(pid!); i++) await Promise.resolve();
      if (m.procs.has(pid!)) main.signal?.(9);
    }
    for (const [id, process] of m.procs) if (process.unit === unit.name) m.procs.delete(id);
    if (main && unit.comm === 'sshd') log(m, 'sshd', 'Received signal 15; terminating.', { pid, unit: unit.name, facility: sshFacility(m) });
    if (main && unit.comm === 'rsyslogd') log(m, 'rsyslogd', `[origin software="rsyslogd" swVersion="${m.distro === 'ubuntu' ? '8.2312.0' : '8.2412.0-1.el9'}" x-pid="${pid}" x-info="https://www.rsyslog.com"] exiting on signal 15.`, { pid, unit: unit.name, facility: 'syslog' });
    if (main) run.main = { pid: pid!, command: value(config, 'Service', 'ExecStart') ?? unit.exec, status: 0, ...(!main.signal && !isShownName(m, unit.name) && { signal: 15 }) };
    run.serial++; run.endedAt = m.now(); run.stopping = false; run.result = 'success';
    unit.pid = undefined;
    say(m, unit, `${unit.name}: Deactivated successfully.`);
    unit.active = 'inactive'; unit.sub = 'dead'; unit.since = m.now();
    say(m, unit, `Stopped ${labelOf(m, unit)}.`);
  } else {
    if (kind === 'timer') { unit.active = 'inactive'; say(m, unit, `${unit.name}: Deactivated successfully.`); }
    unit.active = 'inactive'; unit.sub = 'dead'; unit.since = m.now();
    say(m, unit, kind === 'target' ? `Stopped target ${labelOf(m, unit)}.` : kind === 'socket' ? `Closed ${labelOf(m, unit)}.` : `Stopped ${labelOf(m, unit)}.`);
  }
  // What cannot be without it stops too.
  for (const [other, needs] of Object.entries(systemd(m).configs)) if (unitOf(m, other)?.active === 'active' && other !== unit.name && [...words(needs, 'Unit', 'Requires'), ...words(needs, 'Unit', 'BindsTo'), ...words(needs, 'Unit', 'PartOf')].includes(unit.name) && !systemd(m).programs[other]) await stop(m, other);
  tidy(m, unit.name);
  arm(m);
  return { ok: true };
}
const isShownName = (m: Machine, name: string) => name in systemd(m).programs;
export async function reloadUnit(m: Machine, unit: Unit, config: Config): Promise<Outcome> {
  say(m, unit, `Reloading ${labelOf(m, unit)}...`);
  const wrong = isShown(m, config) ? UNIT_CHECKS[unit.name]?.(m, unit, 'reload') : null;
  if (wrong) {
    for (const line of wrong) log(m, unit.comm, line, { pid: m.nextPid++, unit: unit.name, priority: 3 });
    say(m, unit, `${unit.name}: Control process exited, code=exited, status=${unit.comm === 'sshd' ? '255/EXCEPTION' : '1/FAILURE'}`, 5);
    say(m, unit, `Reload failed for ${labelOf(m, unit)}.`, 3);
    return { ok: false, why: 'failed' };
  }
  if (!isShown(m, config)) for (const line of values(config, 'Service', 'ExecReload')) { const exit = await execute(m, unit, config, line, false); if (exit.status && !exit.ignore) { say(m, unit, `${unit.name}: Control process exited, ${killedText(exit)}`, 5); say(m, unit, `Reload failed for ${labelOf(m, unit)}.`, 3); return { ok: false, why: 'failed' }; } }
  else if (unit.comm === 'sshd') { log(m, 'sshd', 'Received SIGHUP; restarting.', { pid: unit.pid, unit: unit.name, facility: sshFacility(m) }); for (const address of ['0.0.0.0', '::']) log(m, 'sshd', `Server listening on ${address} port ${unit.ports?.[0]?.port ?? 22}.`, { pid: unit.pid, unit: unit.name, facility: sshFacility(m) }); }
  say(m, unit, `Reloaded ${labelOf(m, unit)}.`);
  return { ok: true };
}
// What a target pulls in, by the links and by its own file.
export function wants(m: Machine, name: string): string[] {
  const out = new Set<string>();
  const config = read(m, name);
  if (config && config !== 'masked') for (const key of ['Requires', 'Wants', 'BindsTo', 'Requisite']) for (const other of words(config, 'Unit', key)) out.add(other);
  for (const dir of DIRS) for (const kind of ['wants', 'requires']) { const node = m.fs.has(`${dir}/${name}.${kind}`); if (node?.type === 'd') for (const other of m.fs.list(node)) out.add(other); }
  return [...out];
}

// Time
// What this computer does by itself: `next` says when, from plain data; `fire` does what has fallen due (cron and at add theirs).
export const CLOCKS: { next(m: Machine): number | null; fire(m: Machine): void }[] = [];
const armed = new WeakMap<Machine, { at: number; timer: ReturnType<World['at']> }>();
export function arm(m: Machine) {
  if (systemd(m).booting) return;
  let at = Infinity;
  for (const clock of CLOCKS) at = Math.min(at, clock.next(m) ?? Infinity);
  const now = armed.get(m);
  if (now && now.at === at - m.skew && m.world.timers.includes(now.timer)) return;
  if (now) m.world.cancel(now.timer);
  armed.delete(m);
  if (at === Infinity) return;
  armed.set(m, { at: at - m.skew, timer: m.at(at, () => {
    armed.delete(m);
    for (const clock of CLOCKS) if ((clock.next(m) ?? Infinity) <= m.now()) clock.fire(m);
    arm(m);
  }) });
}
BEFORE_TIME.push(arm);
// A number from 0 to 1 that a name always gives, for RandomizedDelaySec=.
const fraction = (name: string) => { let h = 7; for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 9973; return h / 9973; };
export function nextTrigger(m: Machine, name: string): number | null {
  const s = systemd(m), config = s.configs[name], clock = s.timers[name];
  if (!config || !clock || unitOf(m, name)?.active !== 'active') return null;
  const from = Math.max(clock.last ?? 0, clock.since), times: number[] = [];
  const delay = (parseSpan(value(config, 'Timer', 'RandomizedDelaySec') ?? '0') ?? 0) * fraction(name);
  for (const text of values(config, 'Timer', 'OnCalendar')) { const spec = parseCalendar(text), at = spec && nextElapse(m, spec, from - delay); if (at) times.push(at + Math.floor(delay / 1000) * 1000); }
  const sec = (key: string) => values(config, 'Timer', key).map(text => parseSpan(text) ?? 0);
  const served = unitOf(m, targetOf(config)), run = s.runs[targetOf(config)];
  for (const [key, start_] of [['OnBootSec', m.bootedAt], ['OnStartupSec', m.bootedAt], ['OnActiveSec', clock.since], ['OnUnitActiveSec', run?.startedAt], ['OnUnitInactiveSec', served && served.active !== 'activating' ? run?.endedAt : undefined]] as const) {
    if (start_ !== undefined) for (const after of sec(key)) if (start_ + after > (clock.last ?? 0)) times.push(key.startsWith('OnUnit') ? start_ + after + Math.floor(delay / 1000) * 1000 : start_ + after);
  }
  const ahead = times.filter(at => at > (clock.last ?? 0));
  return ahead.length ? Math.max(Math.min(...ahead), clock.since) : null;
}
CLOCKS.push({
  next(m) {
    const s = systemd(m), times: number[] = [];
    for (const unit of services(m).units) if (unit.type === 'timer' && unit.active === 'active') { const at = nextTrigger(m, unit.name); if (at !== null) times.push(at); }
    for (const run of Object.values(s.runs)) if (run.restartAt !== undefined) times.push(run.restartAt);
    if (s.shutdown) times.push(s.shutdown.closed ? s.shutdown.at : Math.max(m.now(), s.shutdown.at - 300_000));
    return times.length ? Math.min(...times) : null;
  },
  fire(m) {
    const s = systemd(m), now = m.now();
    // In the last five minutes nobody but root logs in.
    if (s.shutdown && !s.shutdown.closed && s.shutdown.at - 300_000 <= now) { s.shutdown.closed = true; m.put('/run/nologin', 'System is going down. Unprivileged users are not permitted to log in anymore. For technical details, see pam_nologin(8).\n'); }
    if (s.shutdown && s.shutdown.at <= now) { if (m.fs.has('/run/nologin')) m.fs.unlink('/run/nologin', ROOT); const { mode, dry } = s.shutdown; s.shutdown = undefined; m.fs.has('/run/systemd/shutdown/scheduled') && m.fs.unlink('/run/systemd/shutdown/scheduled', ROOT); if (!dry) { restart(m, mode); return; } }
    for (const [name, run] of Object.entries(s.runs)) if (run.restartAt !== undefined && run.restartAt <= now) {
      const unit = unitOf(m, name);
      run.restartAt = undefined;
      if (!unit) continue;
      run.restarts++; run.invocation++; run.again = true;
      say(m, unit, `${name}: Scheduled restart job, restart counter is at ${run.restarts}.`);
      unit.active = 'inactive'; unit.sub = 'dead';
      void start(m, name);
    }
    for (const unit of services(m).units.filter(one => one.type === 'timer' && one.active === 'active')) {
      const at = nextTrigger(m, unit.name);
      if (at === null || at > now) continue;
      s.timers[unit.name].last = now;
      if (nextTrigger(m, unit.name) === null) unit.sub = 'elapsed';
      void start(m, targetOf(s.configs[unit.name]));
    }
  },
});

// A new unit from another family (a package's): its file, unless that family wrote it, and its links.
manager.added = (m, unit) => {
  const kind = kindOf(unit.name);
  if (!m.fs.has(unit.path)) {
    const exec = unit.exec.replace(/^\w+: \w+ process /, '');
    m.put(unit.path, `[Unit]\nDescription=${unit.description}\n${unit.docs?.length ? `Documentation=${unit.docs.join(' ')}\n` : ''}After=network.target\n\n${kind === 'service' ? `[Service]\nType=${unit.type}\nExecStart=${exec}\n${unit.user ? `User=${unit.user}\n` : ''}${unit.type === 'oneshot' ? '' : 'ExecReload=/bin/kill -HUP $MAINPID\nRestart=on-failure\n'}\n` : kind === 'timer' ? '[Timer]\nOnCalendar=daily\nPersistent=true\n\n' : ''}[Install]\nWantedBy=${kind === 'timer' ? 'timers.target' : unit.wantedBy ?? 'multi-user.target'}\n`);
  }
  const config = read(m, unit.name);
  if (!config || config === 'masked') return;
  const { description, enabled } = unit;
  if (kind === 'service') systemd(m).programs[unit.name] = base(value(config, 'Service', 'ExecStart')?.replace(/^[-@:+!|]*/, '').split(/\s+/)[0] ?? unit.exec.split(' ')[0]);
  systemd(m).configs[unit.name] = config;
  if (enabled === 'enabled') enable(m, unit.name);
  if (enabled === 'masked') { m.fs.has(`${ETC}/${unit.name}`) ?? m.fs.symlink('/dev/null', `${ETC}/${unit.name}`, ROOT); unit.enabled = 'masked'; return; }
  adopt(m, config);
  if (!value(config, 'Unit', 'Description')) unit.description = description;
  config.pinned = unit.enabled === 'enabled';
};
manager.removed = (m, unit) => {
  disable(m, unit.name);
  const node = m.fs.has(unit.path, ROOT, '/', false);
  if (node && unit.path.startsWith(LIB)) m.fs.unlink(unit.path, ROOT);
  delete systemd(m).configs[unit.name]; delete systemd(m).programs[unit.name]; delete systemd(m).runs[unit.name];
};
manager.start = (m, name) => { void start(m, name); };
manager.stop = (m, name) => { void stop(m, name); };
// A daemon whose process was ended with kill.
export function onExit(this: Machine | void, m: Machine, process: Process, signal: number) {
  const unit = process.unit ? unitOf(m, process.unit) : undefined;
  if (!unit || unit.pid !== process.pid || unit.active !== 'active') return;
  const config = systemd(m).configs[unit.name];
  if (config) ended(m, unit, config, runOf(m, unit.name), { pid: process.pid, command: value(config, 'Service', 'ExecStart') ?? unit.exec, status: 0, signal }, true, false);
}

// Starting up
const TARGET_OF: Record<string, string> = { 'systemd-journald.service': 'sysinit', 'systemd-udevd.service': 'sysinit', 'systemd-modules-load.service': 'sysinit', 'systemd-sysctl.service': 'sysinit', 'systemd-tmpfiles-setup.service': 'sysinit', 'dev-hugepages.mount': 'sysinit', 'dev-mqueue.mount': 'sysinit', 'systemd-remount-fs.service': 'local-fs', '-.mount': 'local-fs', 'systemd-user-sessions.service': 'multi-user', 'systemd-logind.service': 'multi-user', 'dbus.service': 'multi-user', 'getty.target': 'multi-user', 'dbus.socket': 'sockets', 'systemd-journald.socket': 'sockets', 'systemd-udevd-control.socket': 'sockets', 'syslog.socket': 'sockets', 'systemd-tmpfiles-clean.timer': 'timers' };
export function installUnits(m: Machine) {
  const seeds = SEEDS(m.distro);
  for (const seed of seeds) {
    m.put(`${LIB}/${seed.name}`, seed.text);
    const target = TARGET_OF[seed.name];
    if (target) { m.fs.mkdirp(`${LIB}/${target}.target.wants`); m.fs.symlink(`../${seed.name}`, `${LIB}/${target}.target.wants/${seed.name}`, ROOT); }
  }
  for (const [level, target] of ['poweroff', 'rescue', 'multi-user', 'multi-user', 'multi-user', 'graphical', 'reboot'].entries()) m.fs.symlink(`${target}.target`, `${LIB}/runlevel${level}.target`, ROOT);
  m.fs.symlink('graphical.target', `${LIB}/default.target`, ROOT); m.fs.symlink('reboot.target', `${LIB}/ctrl-alt-del.target`, ROOT);
  m.fs.mkdirp(ETC); m.fs.mkdirp('/etc/systemd/user'); m.fs.mkdirp(RUN);
  if (m.distro === 'rhel') m.fs.symlink(`${LIB}/multi-user.target`, `${ETC}/default.target`, ROOT);
  if (m.distro === 'ubuntu') for (const name of ['anacron', 'atd', 'cron', 'dbus', 'ssh', 'ufw']) m.put(`/etc/init.d/${name}`, `#!/bin/sh\n# ${name} の起動スクリプト（練習用に短くしてあります）。systemd がある今は ${name}.service が使われます。\nexec systemctl "$1" ${name}\n`, { mode: 0o755 });
  for (const seed of seeds) {
    const service = kindOf(seed.name) === 'service', exec = /^ExecStart=[-@:+!|]*(.*)$/m.exec(seed.text)?.[1] ?? '';
    addUnit(m, { name: seed.name, description: /^Description=(.*)$/m.exec(seed.text)?.[1] ?? seed.name, exec: seed.args ?? exec, comm: seed.comm ?? base(exec.split(' ')[0]), user: seed.user, ports: seed.ports?.map(port => ({ ...port })), enabled: seed.enabled ?? 'static', preset: seed.preset ?? 'enabled', ...(!service && { exec: '', comm: '' }) });
  }
  const s = services(m);
  if (m.distro === 'ubuntu') unitOf(m, 'ssh.service')!.alias = 'sshd.service'; else unitOf(m, 'dbus-broker.service')!.alias = 'dbus.service';
  s.defaultTarget = defaultTarget(m);
  // The login prompt on the first console, and the manager of the learner's own units.
  const console_ = configOf(m, 'getty@tty1.service');
  if (console_ && console_ !== 'masked') { systemd(m).programs['getty@tty1.service'] = 'agetty'; Object.assign(unitOf(m, 'getty@tty1.service')!, { exec: '/sbin/agetty -o -p -- \\u --noclear - linux', comm: 'agetty' }); }
}
export const defaultTarget = (m: Machine): string => base((m.fs.has(`${ETC}/default.target`, ROOT, '/', false) ?? m.fs.has(`${LIB}/default.target`, ROOT, '/', false))?.target ?? 'graphical.target');
const bootSeed = (seed: Seed) => seed.at ?? (/\.(slice|scope|mount)$/.test(seed.name) ? 0.4 : seed.name.endsWith('.socket') ? 0.9 : seed.name.endsWith('.timer') ? 3.1 : ({ 'local-fs.target': 2.0, 'swap.target': 2.0, 'sysinit.target': 3.0, 'network-pre.target': 2.55, 'network.target': 4.1, 'network-online.target': 4.9, 'nss-lookup.target': 2.8, 'remote-fs.target': 3.2, 'time-set.target': 2.8, 'getty.target': 5.3, 'multi-user.target': 5.9, 'graphical.target': 5.95 } as Record<string, number>)[seed.name] ?? 3.05);
// From power-on: the kernel's lines, then the units that start by themselves, each at its time. The clock is set back meanwhile,
// so that the log and the processes say when it happened.
export function boot(m: Machine, disks: string[] = []) {
  const s = systemd(m), { world } = m, now = world.clock;
  const began = m.bootedAt;
  s.booting = true;
  const at = (seconds: number) => { world.clock = began + Math.round(seconds * 1000); };
  for (const [seconds, message, priority = 6] of KERNEL_LOG(m.distro, KERNEL[m.distro], disks)) { at(seconds); log(m, 'kernel', message, { facility: 'kern', priority }); }
  const target = defaultTarget(m), single = target === 'rescue.target' || target === 'emergency.target';
  const seeds = SEEDS(m.distro);
  const wanted = new Set<string>();
  const follow = (name: string) => { if (wanted.has(name)) return; wanted.add(name); for (const other of wants(m, name)) follow(locatedName(m, other)); };
  follow(locatedName(m, target)); follow('sysinit.target');
  const enabled = (name: string) => wanted.has(name) && locate(m, name) !== 'masked';
  const ordered = [...seeds].sort((a, b) => bootSeed(a) - bootSeed(b));
  for (const seed of ordered) {
    const unit = unitOf(m, seed.name);
    if (!unit) continue;
    const always = seed.up && !seed.enabled && !/^(multi-user|graphical)\.target$/.test(seed.name);
    if (!(always || enabled(seed.name)) || locate(m, seed.name) === 'masked' || (single && (seed.at ?? 0) > 3)) continue;
    at(bootSeed(seed));
    const kind = kindOf(seed.name);
    if (seed.enabled && !seed.up && kind === 'service') continue;
    const config = systemd(m).configs[seed.name];
    if (!config) continue;
    if (kind === 'service') { const run = runOf(m, seed.name); run.startedAt = m.now(); run.invocation++; show(m, unit, config); s.bootTook[seed.name] = Math.round((40 + fraction(seed.name) * 900) * (seed.at ? 1 : 0.3)); } else {
      up(m, unit, seed.sub ?? (kind === 'timer' ? 'waiting' : 'active'));
      if (kind === 'timer') s.timers[seed.name] = { ...s.timers[seed.name], since: m.now() };
      if (kind === 'target') say(m, unit, `Reached target ${labelOf(m, unit)}.`); else if (kind === 'timer') say(m, unit, `Started ${labelOf(m, unit)}.`); else if (kind === 'socket') say(m, unit, `Listening on ${labelOf(m, unit)}.`); else if (kind === 'mount' && seed.name !== '-.mount') say(m, unit, `Mounted ${labelOf(m, unit)}.`);
    }
  }
  const tty = unitOf(m, 'getty@tty1.service');
  if (tty && !single) { at(5.3); const config = systemd(m).configs[tty.name]; if (config) { runOf(m, tty.name).startedAt = m.now(); show(m, tty, config); } }
  // What else is enabled: packages' services, and the learner's own.
  const own = [...wanted].filter(name => !seeds.some(seed => seed.name === name) && !name.startsWith('getty@') && unitOf(m, name)?.active !== 'active' && locate(m, name));
  at(6.1);
  log(m, 'systemd', `Startup finished in 3.312s (kernel) + 6.094s (userspace) = 9.406s.`, { pid: 1 });
  const later: string[] = [];
  for (const name of own) { const config = configOf(m, name); if (config && config !== 'masked' && isShown(m, config)) { at(5.7); void start(m, name); s.bootTook[name] = Math.round(30 + fraction(name) * 300); } else later.push(name); }
  world.clock = Math.max(now, began + 6100);
  s.runlevel = ['N', target === 'graphical.target' ? '5' : target === 'multi-user.target' ? '3' : '1'];
  s.booting = false;
  for (const hook of ON_BOOT) hook(m);
  for (const name of later) void start(m, name);
  // Timers that fell due while the computer was off run at once (Persistent=).
  arm(m);
}
// Turns the computer off and on again: what was only in memory is gone, and the units that are enabled start.
export function restart(m: Machine, mode: Shutdown['mode'], keep: ReadonlySet<number> = new Set()) {
  const s = systemd(m), { world, fs } = m;
  s.booting = true;
  log(m, 'systemd-logind', mode === 'reboot' ? 'The system will reboot now!' : mode === 'halt' ? 'The system will halt now!' : 'The system will power off now!', { pid: unitOf(m, 'systemd-logind.service')?.pid, unit: 'systemd-logind.service', facility: 'auth', priority: 5 });
  for (const unit of [...services(m).units].reverse()) {
    const run = runOf(m, unit.name);
    if (unit.active === 'active' && unit.type !== 'slice' && unit.type !== 'mount' && unit.type !== 'scope') { if (kindOf(unit.name) === 'service' && unit.sub === 'running') say(m, unit, `Stopping ${labelOf(m, unit)}...`); say(m, unit, unit.type === 'target' ? `Stopped target ${labelOf(m, unit)}.` : `Stopped ${labelOf(m, unit)}.`); }
    Object.assign(unit, { active: 'inactive', sub: 'dead', pid: undefined, since: undefined, exitStatus: undefined, exitSignal: undefined });
    run.serial++; Object.assign(run, { restartAt: undefined, restarts: 0, starts: [], startedAt: undefined, endedAt: undefined, main: undefined, pre: [], result: 'success' });
  }
  log(m, 'systemd', `Reached target ${mode === 'reboot' ? 'reboot.target - System Reboot' : mode === 'halt' ? 'halt.target - System Halt' : 'poweroff.target - System Power Off'}.`, { pid: 1 });
  log(m, 'systemd-journald', 'Journal stopped', { pid: 312 });
  for (const [pid, process] of m.procs) if (pid !== 1 && !keep.has(pid)) { const { signal } = process; m.procs.delete(pid); signal?.(9); }
  s.shutdown = undefined; s.configs = {}; s.bootTook = {};
  const empty = (path: string, node = fs.has(path)) => { if (node?.type === 'd') for (const name of fs.list(node)) remove(m, node, name); };
  if (m.distro === 'ubuntu') empty('/tmp');
  empty('/dev/shm');
  const run = fs.has('/run');
  if (run) for (const name of fs.list(run)) if (!['lock', 'systemd', 'user', 'sshd'].includes(name) && !fs.mounts.has(run.entries!.get(name)!)) remove(m, run, name);
  empty('/run/user/0'); empty(RUN);
  const hostname = m.text('/etc/hostname').trim();
  if (hostname) m.hostname = hostname;
  const j = journal(m);
  if (!persistent(m)) j.entries = [];
  world.clock += 14_000; m.skew = 0;
  m.bootedAt = world.clock - 6100;
  j.bootIds.push(Array.from({ length: 32 }, () => Math.floor(world.random() * 16).toString(16)).join(''));
  const init = m.procs.get(1);
  if (init) init.start = m.bootedAt;
  for (const name of unitFiles(m)) { const config = read(m, name); if (config && config !== 'masked' && !name.includes('@.')) { s.configs[config.name] = config; adopt(m, config); config.pinned = unitOf(m, config.name)?.enabled === 'enabled'; } }
  configOf(m, 'getty@tty1.service');
  boot(m, disksLog(m));
}
// What other families started and wrote while the computer was set up (a network service, a mount) belongs to its last start.
export function settle(m: Machine) {
  const j = journal(m), then = m.bootedAt + 4_300, before = m.bootedAt - 5 * 86400_000;
  j.entries = j.entries.filter(entry => entry.at >= before || entry.ident !== 'systemd-networkd' || entry.pid !== undefined);
  for (const entry of j.entries) if (entry.at < before) { entry.at = then; entry.boot = j.bootIds.length - 1; }
  j.entries.sort((a, b) => a.boot - b.boot || a.at - b.at);
  for (const unit of services(m).units) if (unit.active === 'active' && (unit.since ?? 0) < before) {
    unit.since = then; if (systemd(m).runs[unit.name]) systemd(m).runs[unit.name].startedAt = then;
    for (const process of m.procs.values()) if (process.unit === unit.name) process.start = then;
  }
}
export const DISKS_LOG: ((m: Machine) => string[])[] = [];
export const disksLog = (m: Machine) => DISKS_LOG[0]?.(m) ?? ['sd 2:0:0:0: [sda] 52428800 512-byte logical blocks: (26.8 GB/25.0 GiB)', ' sda: sda1 sda2'];
function remove(m: Machine, dir: Inode, name: string) {
  const ino = dir.entries!.get(name), node = ino === undefined ? undefined : m.fs.nodes.get(ino);
  if (!node || m.fs.mounts.has(node.ino)) return;
  if (node.type === 'd') { for (const child of m.fs.list(node)) remove(m, node, child); dir.nlink--; }
  dir.entries!.delete(name); m.fs.touchDir(dir);
  if (--node.nlink <= 0 || node.type === 'd') m.fs.nodes.delete(node.ino);
}
// Whether the journal outlives a restart: /etc/systemd/journald.conf's Storage=, by default when /var/log/journal is there.
export function persistent(m: Machine): boolean {
  const storage = /^\s*Storage=(\w+)/m.exec(m.text('/etc/systemd/journald.conf'))?.[1] ?? 'auto';
  return storage === 'persistent' || (storage === 'auto' && m.fs.has('/var/log/journal')?.type === 'd');
}
export { startUnit, type Shell };
