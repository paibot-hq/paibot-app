// The journal: journalctl, and what writes to it (logger, systemd-cat), and the kernel's own buffer (dmesg). ./logs-rsyslog.ts
// writes the text files under /var/log, ./logs-rotate.ts turns them over.
import type { Machine } from '../machine.ts';
import type { Ctx, Output } from '../shell.ts';
import { globRegex } from '../expand.ts';
import { findUnit, journal, log, LOG_LISTENERS, ON_BOOT, reach, UNIT_STARTED, type LogEntry } from '../state.ts';
import { ROOT, type Inode } from '../vfs.ts';
import { prepare } from '../world.ts';
import { formatDate } from '../zone.ts';
import { bold, ellipsize, grey, moment, page, parseSpan, red, stamp, table, yellow } from './systemd-lib.ts';
import { persistent, SUFFIX } from './systemd.ts';
import { accept, FACILITIES, FACILITY_NAMES, PRIORITIES, PRIORITY_NAMES } from './logs-rsyslog.ts';
import { linesOf, load, options, textPrograms, textWidth, type Options } from './text-lib.ts';

const MODES = ['short', 'short-full', 'short-iso', 'short-iso-precise', 'short-precise', 'short-monotonic', 'short-delta', 'short-unix', 'verbose', 'export', 'json', 'json-pretty', 'json-sse', 'json-seq', 'cat', 'with-unit'];
const isRoot = (ctx: Ctx) => ctx.sh.cred.uid === 0;
const inGroup = (ctx: Ctx, name: string) => { const group = ctx.m.group(name); return Boolean(group && ctx.sh.cred.groups.includes(group.gid)); };
const readers = (m: Machine) => m.distro === 'ubuntu' ? ['adm', 'systemd-journal'] : ['adm', 'systemd-journal', 'wheel'];
export const seesLog = (ctx: Ctx) => isRoot(ctx) || readers(ctx.m).some(name => inGroup(ctx, name));
const said = (ctx: Ctx, text: string) => { ctx.err((ctx.io.get(2) as Output | undefined)?.tty ? `${red(text)}\n` : `${text}\n`); return 1; };

// The time of an entry to the microsecond: the clock counts milliseconds, the rest is made up from it.
const micro = (ms: number) => Math.round(ms) * 1000 + (ms > 0 ? Math.round(ms) * 48271 % 1000 : 0);
const seconds = (us: number) => `${Math.floor(us / 1e6)}.${String(us % 1e6).padStart(6, '0')}`;
const bootStart = (m: Machine, entry: LogEntry) => entry.boot === journal(m).bootIds.length - 1 ? m.bootedAt : journal(m).entries.find(other => other.boot === entry.boot)?.at ?? entry.at;
const sinceBoot = (m: Machine, entry: LogEntry) => micro(Math.max(0, entry.at - bootStart(m, entry)));

// What systemd-cat caught without a name for it: only the program is known.
const nameless = (entry: LogEntry) => entry.via === 'stdout' && !entry.unit && entry.ident === entry.comm;
// What the journal keeps with an entry, beside its message.
export function fieldsOf(m: Machine, entry: LogEntry): [string, string][] {
  const manager = entry.ident === 'systemd' && entry.pid === 1, kernel = entry.ident === 'kernel', uid = entry.uid ?? (entry.unit && !manager ? m.user(findUnit(m, entry.unit)?.user ?? 'root')?.uid ?? 0 : 0);
  const own: [string, string][] = kernel ? [['_TRANSPORT', 'kernel']] : [['_TRANSPORT', entry.via ?? (manager ? 'journal' : 'syslog')], ['_PID', String(entry.pid ?? '')], ['_UID', String(uid)], ['_GID', String(uid)], ['_COMM', entry.comm ?? (entry.ident === 'systemd' ? 'systemd' : entry.ident.slice(0, 15))]];
  const unit: [string, string][] = manager ? [['_SYSTEMD_UNIT', 'init.scope'], ['_SYSTEMD_CGROUP', '/init.scope'], ...(entry.unit ? [['UNIT', entry.unit] as [string, string]] : [])] : entry.unit ? [['_SYSTEMD_UNIT', entry.unit], ['_SYSTEMD_CGROUP', `/system.slice/${entry.unit}`]] : [];
  return [['PRIORITY', String(entry.priority)], ['SYSLOG_FACILITY', String(FACILITIES[entry.facility] ?? 3)], ['SYSLOG_IDENTIFIER', nameless(entry) ? '' : entry.ident], ...own, ...unit, ['_BOOT_ID', journal(m).bootIds[entry.boot] ?? ''], ['_MACHINE_ID', machineId(m)], ['_HOSTNAME', entry.host], ['_RUNTIME_SCOPE', 'system'], ['MESSAGE', entry.message]]
    .filter((field): field is [string, string] => field[1] !== '');
}
const machineId = (m: Machine) => m.text('/etc/machine-id').trim();
const meta = (m: Machine, entry: LogEntry): [string, string][] => {
  const at = micro(entry.at), since = sinceBoot(m, entry), i = journal(m).entries.indexOf(entry) + 1, id = 'fb1562d2bb0c403eaa3099b6899af7dd';
  return [['__CURSOR', `s=${id};i=${i.toString(16)};b=${journal(m).bootIds[entry.boot]};m=${since.toString(16)};t=${at.toString(16)};x=${(at * 7919 % 0xffffffff).toString(16).padStart(8, '0')}${(i * 104729 % 0xffffffff).toString(16).padStart(8, '0')}`], ['__REALTIME_TIMESTAMP', String(at)], ['__MONOTONIC_TIMESTAMP', String(since)]];
};

const colorOf = (priority: number) => priority <= 3 ? red : priority === 4 ? yellow : priority === 5 ? bold : priority === 7 ? grey : (text: string) => text;
const SHORT: Record<string, string> = { short: '%b %d %H:%M:%S', 'with-unit': '%a %Y-%m-%d %H:%M:%S %Z', 'short-full': '%a %Y-%m-%d %H:%M:%S %Z', 'short-precise': '%b %d %H:%M:%S.', 'short-iso-precise': '%Y-%m-%dT%H:%M:%S.' };
// An entry as one of journalctl's -o shows it, without the last line's end. `room`: cut to that many columns.
export function entryLine(ctx: Ctx, entry: LogEntry, mode = 'short', color = false, room = 0, { host = true, before, utc = false }: { host?: boolean; before?: LogEntry; utc?: boolean } = {}): string {
  const { m } = ctx, sh = utc ? { env: (name: string) => name === 'TZ' ? 'UTC' : undefined } as Ctx['sh'] : ctx.sh, date = (format: string) => formatDate(m, sh, entry.at, format);
  if (mode === 'cat') return color ? colorOf(entry.priority)(entry.message) : entry.message;
  if (mode === 'json' || mode === 'json-sse' || mode === 'json-seq') return `${mode === 'json-sse' ? 'data: ' : mode === 'json-seq' ? '\u001e' : ''}${JSON.stringify(Object.fromEntries([...meta(m, entry), ...fieldsOf(m, entry)]))}${mode === 'json-sse' ? '\n' : ''}`;
  if (mode === 'json-pretty') return `{\n${[...meta(m, entry), ...fieldsOf(m, entry)].map(([name, text]) => `\t${JSON.stringify(name)} : ${JSON.stringify(text)}`).join(',\n')}\n}`;
  if (mode === 'export') return `${[...meta(m, entry), ...fieldsOf(m, entry)].map(([name, text]) => `${name}=${text}\n`).join('')}`;
  const us = String(micro(entry.at) % 1e6).padStart(6, '0');
  if (mode === 'verbose') return `${date('%a %Y-%m-%d %H:%M:%S')}.${us} ${date('%Z')} [${meta(m, entry)[0][1]}]\n${fieldsOf(m, entry).map(([name, text]) => `    ${name}=${text}`).join('\n')}`;
  const mono = seconds(sinceBoot(m, entry)).padStart(12);
  const time = mode === 'short-monotonic' ? `[${mono}]` : mode === 'short-delta' ? `[${mono}${before ? ` <${seconds(Math.max(0, micro(entry.at) - micro(before.at))).padStart(12)} >` : ' '.repeat(16)}]` : mode === 'short-unix' ? seconds(micro(entry.at))
    : mode === 'short-iso' ? date(m.distro === 'ubuntu' ? '%Y-%m-%dT%H:%M:%S%:z' : '%Y-%m-%dT%H:%M:%S%z') : `${date(SHORT[mode] ?? SHORT.short)}${mode.endsWith('precise') ? us : ''}${mode === 'short-iso-precise' ? date(m.distro === 'ubuntu' ? '%:z' : '%z') : ''}`;
  const who = mode === 'with-unit' ? (entry.ident === 'systemd' && entry.pid === 1 ? 'init.scope' : entry.unit ?? entry.ident) : entry.ident;
  const head = `${time} ${host ? `${entry.host} ` : ''}${who}${entry.pid === undefined || entry.ident === 'kernel' ? '' : `[${entry.pid}]`}: `;
  const lines = entry.message.replace(/\t/g, '        ').split('\n'), paint = color ? colorOf(entry.priority) : (text: string) => text, pad = ' '.repeat(textWidth(head));
  return lines.map((line, i) => `${i ? pad : head}${paint(room ? ellipsize(line, Math.max(1, room - pad.length), 90) : line)}`).join('\n');
}

// -x: what is known about a kind of message.
function explained(m: Machine, entry: LogEntry): string {
  const { message } = entry, unit = entry.unit ?? '', job = 100 + (entry.at % 9973);
  const tell = (subject: string, ...text: string[]) => ['', `Subject: ${subject}`, 'Defined-By: systemd', `Support: ${m.distro === 'ubuntu' ? 'http://www.ubuntu.com/support' : 'https://wiki.almalinux.org/Help-and-Support'}`, '', ...text].slice(1).map(line => `\n░░ ${line}`).join('');
  if (entry.ident === 'systemd-journald' && message === 'Journal started') return tell('The journal has been started', 'The system journal process has started up, opened the journal', 'files for writing and is now ready to process requests.');
  if (entry.ident === 'systemd-journald' && message === 'Journal stopped') return tell('The journal has been stopped', 'The system journal process has shut down and closed all currently', 'active journal files.');
  if (entry.ident !== 'systemd' || entry.pid !== 1) return '';
  if (message.startsWith('Startup finished')) return tell('System start-up is now complete', 'All system services necessary queued for starting at boot have been', 'started. Note that this does not mean that the machine is now idle as services', 'might still be busy with completing start-up.');
  if (!unit) return '';
  const id = (end = '') => ['', `The job identifier is ${job}${end}.`];
  if (/^(Started|Finished|Reached target|Listening on|Mounted) /.test(message)) return tell(`A start job for unit ${unit} has finished successfully`, `A start job for unit ${unit} has finished successfully.`, ...id());
  if (/^(Starting|Mounting) /.test(message)) return tell(`A start job for unit ${unit} has begun execution`, `A start job for unit ${unit} has begun execution.`, ...id());
  if (/^Failed to start /.test(message)) return tell(`A start job for unit ${unit} has failed`, `A start job for unit ${unit} has finished with a failure.`, ...id(' and the job result is failed'));
  if (/^(Stopping|Unmounting) /.test(message)) return tell(`A stop job for unit ${unit} has begun execution`, `A stop job for unit ${unit} has begun execution.`, ...id());
  if (/^(Stopped|Closed|Unmounted) /.test(message)) return tell(`A stop job for unit ${unit} has finished`, `A stop job for unit ${unit} has finished.`, ...id(' and the job result is done'));
  if (/^Reloading /.test(message)) return tell(`A reload job for unit ${unit} has begun execution`, `A reload job for unit ${unit} has begun execution.`, ...id());
  if (/^Reloaded /.test(message)) return tell(`A reload job for unit ${unit} has finished`, `A reload job for unit ${unit} has finished.`, ...id(' and the job result is done'));
  if (message.endsWith(': Deactivated successfully.')) return tell('Unit succeeded', `The unit ${unit} has successfully entered the 'dead' state.`);
  const result = /: Failed with result '(.*)'\.$/.exec(message), restart = /: Scheduled restart job/.test(message), exit = /: (Main|Control) process exited, code=(\w+), status=(\d+)/.exec(message);
  if (result) return tell('Unit failed', `The unit ${unit} has entered the 'failed' state with result '${result[1]}'.`);
  if (restart) return tell('Automatic restarting of a unit has been scheduled', `Automatic restarting of the unit ${unit} has been scheduled, as the result for`, 'the configured Restart= setting for the unit.');
  if (exit) return tell('Unit process exited', `An ExecStart${exit[1] === 'Control' ? 'Pre' : ''}= process belonging to unit ${unit} has exited.`, '', `The process' exit code is '${exit[2]}' and its exit status is ${exit[3]}.`);
  return '';
}

// Where the journal is kept: files that were closed (`old`, oldest first) beside the one being written.
interface Store { dir: string; old: { name: string; from: number; until: number; size: number }[]; serial: number }
const MIB = 1024 * 1024;
export const store = (m: Machine): Store => m.part('journal-files', () => ({ dir: '', old: [], serial: 0 }));
const size = (bytes: number) => bytes >= 1024 * MIB ? `${(bytes / 1024 / MIB).toFixed(1)}G` : bytes >= MIB ? `${(bytes / MIB).toFixed(1)}M` : bytes >= 1024 ? `${(bytes / 1024).toFixed(1)}K` : `${bytes}B`;
const setting = (m: Machine, name: string) => {
  const files = ['/etc/systemd/journald.conf'], dir = m.fs.has('/etc/systemd/journald.conf.d');
  if (dir?.type === 'd') files.push(...m.fs.list(dir).filter(one => one.endsWith('.conf')).map(one => `/etc/systemd/journald.conf.d/${one}`));
  return files.flatMap(path => [...m.text(path).matchAll(new RegExp(`^\\s*${name}=(.*)$`, 'gm'))]).at(-1)?.[1].trim();
};
const UNITS: Record<string, number> = { '': 1, B: 1, K: 1024, M: MIB, G: 1024 * MIB, T: 1024 * 1024 * MIB };
const bytesOf = (text: string) => { const found = /^(\d+(?:\.\d+)?)\s*([BKMGT]?)$/.exec(text.trim()); return found ? Number(found[1]) * UNITS[found[2]] : null; };
const nodeFile = (m: Machine, path: string, bytes: number): Inode => { const node = m.put(path, '', { mode: 0o640, gid: m.group('systemd-journal')?.gid ?? 0 }); node.size = bytes; return node; };
const live = (m: Machine) => m.distro === 'ubuntu' && persistent(m) ? ['system.journal', 'user-1000.journal'] : ['system.journal'];
// Opens the files where Storage= says, as journald does when it starts.
function openStore(m: Machine) {
  const s = store(m), dir = `${persistent(m) ? '/var' : '/run'}/log/journal/${machineId(m)}`, gid = m.group('systemd-journal')?.gid ?? 0;
  if (s.dir && s.dir !== dir) { const old = m.fs.has(s.dir); if (old?.type === 'd') { for (const name of m.fs.list(old)) m.fs.unlink(`${s.dir}/${name}`, ROOT); m.fs.rmdir(s.dir, ROOT); } for (const one of s.old) one.name = one.name.replace(s.dir, dir); }
  s.dir = dir;
  for (const path of [dir.slice(0, dir.lastIndexOf('/')), dir]) { const node = m.fs.mkdirp(path); node.gid = gid; node.mode = 0o2755; }
  for (const name of live(m)) if (!m.fs.has(`${dir}/${name}`)) nodeFile(m, `${dir}/${name}`, 8 * MIB);
  for (const one of s.old) if (!m.fs.has(one.name)) nodeFile(m, one.name, one.size);
}
const used = (m: Machine) => { const s = store(m), node = m.fs.has(s.dir); return node?.type === 'd' ? m.fs.list(node).reduce((sum, name) => sum + m.fs.sizeOf(m.fs.has(`${s.dir}/${name}`)!), 0) : 0; };
function rotate(m: Machine) {
  const s = store(m), { entries } = journal(m), from = (s.old.at(-1)?.until ?? -1) + 1, own = entries.filter(entry => entry.at >= from);
  if (!own.length || !s.dir) return;
  s.serial++;
  const name = `${s.dir}/system@fb1562d2bb0c403eaa3099b6899af7dd-${(entries.length - own.length + 1).toString(16).padStart(16, '0')}-${micro(own[0].at).toString(16).padStart(16, '0')}.journal`;
  const one = { name, from: own[0].at, until: m.now(), size: Math.max(1, Math.ceil(own.length / 60)) * 4096 * 256 + 3 * MIB };
  s.old.push(one); nodeFile(m, name, one.size);
  for (const file of live(m)) nodeFile(m, `${s.dir}/${file}`, 8 * MIB);
}
// Deletes closed files that `gone` picks, with what they hold; the lines say so.
function vacuum(m: Machine, gone: (one: Store['old'][number], bytes: number, files: number) => boolean): string[] {
  const s = store(m), lines: string[] = [];
  let freed = 0;
  while (s.old.length && gone(s.old[0], used(m), s.old.length + live(m).length)) {
    const one = s.old.shift()!;
    if (m.fs.has(one.name)) m.fs.unlink(one.name, ROOT);
    freed += one.size; lines.push(`Deleted archived journal ${one.name} (${size(one.size)}).`);
    const j = journal(m);
    j.entries = j.entries.filter(entry => entry.at > one.until);
  }
  const top = s.dir.slice(0, s.dir.lastIndexOf('/'));
  lines.push(`Vacuuming done, freed ${size(freed)} of archived journals from ${s.dir}.`);
  for (const dir of [top, ...(top.startsWith('/var') ? ['/run/log/journal'] : [])]) lines.push(`Vacuuming done, freed 0B of archived journals from ${dir}.`);
  return lines;
}
UNIT_STARTED['systemd-journald.service'] = (m, unit) => {
  if (!machineId(m)) return;
  openStore(m);
  const s = store(m), stays = persistent(m), cap = bytesOf(setting(m, stays ? 'SystemMaxUse' : 'RuntimeMaxUse') ?? ''), most = cap ?? (stays ? 4 * UNITS.G : 194.8 * MIB), dir = s.dir;
  const say = (text: string) => log(m, 'systemd-journald', text, { pid: unit.pid, unit: unit.name, facility: 'syslog', at: m.now() });
  if (cap !== null) vacuum(m, (_, bytes) => bytes > cap);
  say(`Runtime Journal (/run/log/journal/${machineId(m)}) is 8.0M, max 194.8M, 186.8M free.`);
  if (stays) { say(`System Journal (${dir}) is ${size(used(m))}, max ${size(most)}, ${size(Math.max(0, most - used(m)))} free.`); say('Received client request to flush runtime journal.'); }
};
ON_BOOT.push(m => { const s = store(m); if (!persistent(m)) s.old = []; });

// journalctl
// -b and -n take a word after them only when it can be theirs.
function joined(args: string[]): string[] {
  const out: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i], next = args[i + 1] ?? '';
    if (arg === '--') { out.push(...args.slice(i)); break; }
    if (/^(-[a-zA-Z]*b|--boot)$/.test(arg) && !/^-[utpoSUgcDMFi]/.test(arg) && /^(all|[+-]?\d{1,9}|[\da-f]{32}([+-]\d+)?)$/.test(next)) { out.push(`${arg}${arg.startsWith('--') ? '=' : ''}${next}`); i++; continue; }
    if (/^(-[a-zA-Z]*n|--lines)$/.test(arg) && !/^-[utpoSUgcDMFib]/.test(arg) && /^(all|\+?\d+)$/.test(next)) { out.push(`${arg}${arg.startsWith('--') ? '=' : ''}${next}`); i++; continue; }
    out.push(arg);
  }
  return out;
}
const weight = (text: string) => PRIORITIES[text.toLowerCase()] ?? (/^[0-7]$/.test(text) ? Number(text) : undefined);
const all = (o: Options, key: string) => o.list.filter(([name]) => name === key).map(([, text]) => text);
async function journalctl(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, j = journal(m);
  if (args.includes('--version')) { ctx.out(m.distro === 'ubuntu' ? 'systemd 255 (255.4-1ubuntu8.12)\n' : 'systemd 252 (252-51.el9_6.1.alma.1)\n'); return 0; }
  const o = options(ctx, joined(args), ['u|unit=', 't|identifier=', 'p|priority=', 'S|since=', 'U|until=', 'b|boot=?', 'k|dmesg', 'n|lines=?', 'f|follow', 'r|reverse', 'o|output=', 'x|catalog', 'e|pager-end', 'g|grep=', 'case-sensitive=?', 'facility=', 'l|full', 'no-full', 'a|all', 'q|quiet', 'no-pager', 'no-hostname', 'utc', 'no-tail', 'N|fields', 'F|field=', 'disk-usage', 'vacuum-size=', 'vacuum-time=', 'vacuum-files=', 'rotate', 'flush', 'sync', 'list-boots', 'verify', 'system', 'output-fields=', 'truncate-newline', '!user', '!user-unit', '!m|merge', '!M|machine', '!D|directory', '!i|file', '!root', '!c|cursor', '!cursor-file', '!after-cursor', '!show-cursor', '!header', '!list-catalog', '!dump-catalog', '!update-catalog', '!setup-keys', '!list-namespaces', '!namespace', '!T|exclude-identifier'],
    { usage: '[OPTIONS...] [MATCHES...]', does: 'Query the journal.', tail: '', words: { u: 'そのユニットのログだけを出す', t: '書いたプログラムの名前で選ぶ', p: 'その重さ以上のものだけを出す（err, warning など）', S: 'その日時からあとのものを出す', U: 'その日時までのものを出す', b: '今回（-1 は前回）の起動からのものを出す', k: 'カーネルのメッセージだけを出す', n: '終わりの行だけを出す（数を付けなければ 10）', f: '新しいログを出し続ける', r: '新しいものから順に出す', o: '出し方を選ぶ（short, short-iso, json, cat など）', x: '説明のあるメッセージに説明を付ける', e: '終わりのほうから見せる', g: '本文が正規表現に合うものだけを出す', 'disk-usage': 'ログが使っているディスクの大きさを出す', 'list-boots': '記録に残っている起動の一覧を出す', 'vacuum-size': 'この大きさに収まるまで古いログを消す', 'vacuum-time': 'これより古いログを消す' } });
  const mode = o.get('o') ?? 'short', tell = (text: string) => ctx.err(`${text}\n`);
  if (mode === 'help') { ctx.out(`${MODES.join('\n')}\n`); return 0; }
  if (!MODES.includes(mode)) return said(ctx, `Unknown output format '${mode}'.`);
  const wanted = o.get('n'), first = wanted?.startsWith('+') ?? false, count = wanted === undefined ? undefined : wanted === '' ? 10 : wanted === 'all' ? Infinity : /^\+?\d+$/.test(wanted) ? Number(wanted) : NaN;
  if (Number.isNaN(count)) return said(ctx, `Failed to parse ${m.distro === 'ubuntu' ? `--lines='${wanted}'` : `lines '${wanted}'`}.`);
  const kinds = all(o, 'facility').flatMap(text => text.split(','));
  if (kinds.includes('help')) { ctx.out(`Available facilities:\n${FACILITY_NAMES.filter(name => !/^\d/.test(name)).join('\n')}\n`); return 0; }
  for (const kind of kinds) if (FACILITIES[kind] === undefined) return said(ctx, `Bad --facility= argument "${kind}".`);
  const range = o.get('p')?.split('..'), low = range && weight(range[0]), high = range?.[1] === undefined ? low : weight(range[1]);
  if (range && (low === undefined || high === undefined)) return said(ctx, `Unknown log level ${o.get('p')}`);
  const spans: [string, number | null][] = [['S', null], ['U', null]];
  for (const span of spans) { const text = o.get(span[0]); if (text === undefined) continue; span[1] = moment(m, sh, text); if (span[1] === null) return said(ctx, `Failed to parse timestamp: ${text}`); }
  const [[, since], [, until]] = spans;
  if (since !== null && until !== null && since > until) return said(ctx, '--since= must be before --until=.');
  if (o.has('f') && o.has('r')) return said(ctx, 'Please specify either --reverse or --follow, not both.');
  let grep: RegExp | null = null;
  if (o.has('g')) { const text = o.get('g')!; try { grep = new RegExp(text, 'i'.repeat(Number(text === text.toLowerCase() && !/^(yes|true|1)$/.test(o.get('case-sensitive') ?? '')))); } catch { return said(ctx, `Bad pattern "${text}": invalid regular expression`); } }

  const needsRoot = () => { ctx.err('Failed to connect to /run/systemd/journal/io.systemd.journal: Permission denied\n'); return 1; };
  if (o.has('rotate') || o.has('flush') || o.has('sync')) { if (!isRoot(ctx)) return needsRoot(); if (o.has('rotate')) rotate(m); if (!['vacuum-size', 'vacuum-time', 'vacuum-files'].some(key => o.has(key))) return 0; }
  if (o.has('vacuum-size') || o.has('vacuum-time') || o.has('vacuum-files')) {
    const most = o.has('vacuum-size') ? bytesOf(o.get('vacuum-size')!) : Infinity, age = o.has('vacuum-time') ? parseSpan(o.get('vacuum-time')!) : Infinity, files = o.has('vacuum-files') ? Number(o.get('vacuum-files')) : Infinity;
    if (most === null) return said(ctx, `Failed to parse vacuum size: ${o.get('vacuum-size')}`);
    if (age === null) return said(ctx, `Failed to parse vacuum time: ${o.get('vacuum-time')}`);
    if (Number.isNaN(files)) return said(ctx, `Failed to parse vacuum files: ${o.get('vacuum-files')}`);
    vacuum(m, (one, bytes, left) => isRoot(ctx) && (bytes > most || one.from < m.now() - age || left > files)).forEach(tell);
    return 0;
  }
  // Who may read it
  if (!seesLog(ctx)) {
    if (!o.has('q')) { const names = readers(m).map(name => `'${name}'`); tell(`Hint: You are currently not seeing messages from other users and the system.\n      Users in groups ${names.join(', ')} can see all messages.\n      Pass -q to turn off this notice.`); }
    return said(ctx, 'No journal files were opened due to insufficient permissions.');
  }
  if (o.has('disk-usage')) { ctx.out(`Archived and active journals take up ${size(used(m))} in the file system.\n`); return 0; }
  if (o.has('verify')) { const node = m.fs.has(store(m).dir); for (const name of node ? m.fs.list(node) : []) tell(`PASS: ${store(m).dir}/${name}`); return 0; }
  const boots = [...new Set(j.entries.map(entry => entry.boot))].sort((a, b) => a - b), current = j.bootIds.length - 1;
  if (o.has('list-boots')) {
    const rows = boots.map(boot => { const own = j.entries.filter(entry => entry.boot === boot); return { index: boot - current, id: j.bootIds[boot], from: own[0].at, to: own.at(-1)!.at }; }), shown = count === undefined ? rows : first ? rows.slice(0, count) : rows.slice(-count);
    if (mode.startsWith('json')) ctx.out(`${JSON.stringify(shown.map(row => ({ index: row.index, boot_id: row.id, first_entry: micro(row.from), last_entry: micro(row.to) })))}\n`);
    else ctx.out(table([{ name: 'IDX', right: true }, { name: 'BOOT ID' }, { name: 'FIRST ENTRY' }, { name: 'LAST ENTRY' }], shown.map(row => [String(row.index), row.id, stamp(m, sh, row.from), stamp(m, sh, row.to)]), 0, { color: ctx.outTty }));
    return 0;
  }
  // Which start of the computer
  let boot: number | null = o.has('k') ? current : null;
  if (o.has('b') && o.get('b') !== 'all') {
    const text = o.get('b')!, found = /^([\da-f]{32})?([+-]?\d+)?$/.exec(text);
    if (!found) return said(ctx, `Failed to parse boot descriptor '${text}'`);
    const offset = Number(found[2] ?? 0), base = found[1] ? j.bootIds.indexOf(found[1]) : offset > 0 ? boots[0] - 1 : current;
    boot = base + offset;
    if (!persistent(m) && text !== '' && offset !== 0) { tell('Specifying boot ID or boot offset has no effect, no persistent journal was found.'); return 0; }
    if ((found[1] && base < 0) || !boots.includes(boot)) return said(ctx, m.distro === 'ubuntu' ? found[1] ? `No journal boot entry found for the specified boot (${text}).` : `No journal boot entry found from the specified boot offset (${offset > 0 ? '+' : ''}${offset}).` : `Data from the specified boot (${found[1] ? text : `${offset > 0 ? '+' : ''}${offset}`}) is not available: No such boot ID in journal`);
  }
  // FIELD=value: one field's values are choices, several fields all count, and + begins another set.
  const sets: Map<string, string[]>[] = [new Map()];
  for (const word of o.rest) {
    if (word === '+') { sets.push(new Map()); continue; }
    if (word.startsWith('/')) { const node = m.fs.has(word, sh.cred); if (!node) return said(ctx, "Couldn't canonicalize path: No such file or directory"); if (node.type === 'f') { const name = word.split('/').pop()!; sets.at(-1)!.set('_COMM', [...sets.at(-1)!.get('_COMM') ?? [], name.slice(0, 15)]); } continue; }
    const at = word.indexOf('=');
    if (at < 1 || !/^[A-Z_][A-Z\d_]*$/.test(word.slice(0, at))) return said(ctx, `Failed to add match '${word}': Invalid argument`);
    sets.at(-1)!.set(word.slice(0, at), [...sets.at(-1)!.get(word.slice(0, at)) ?? [], word.slice(at + 1)]);
  }
  const units = all(o, 'u').map(name => new RegExp(`^${globRegex(SUFFIX.test(name) || /[*?[]/.test(name) ? name : `${name}.service`).source.replace(/^\^|\$$/g, '')}$`)), names = all(o, 'u').map(name => findUnit(m, name)?.name), idents = all(o, 't');
  const fits = (entry: LogEntry): boolean => (boot === null || entry.boot === boot) && (!o.has('k') || entry.ident === 'kernel') && (!units.length || (entry.unit !== undefined && (units.some(re => re.test(entry.unit!)) || names.includes(entry.unit)))) && (!idents.length || (idents.includes(entry.ident) && !nameless(entry)))
    && (low === undefined || (range!.length === 1 ? entry.priority <= low : entry.priority >= Math.min(low, high!) && entry.priority <= Math.max(low, high!))) && (!kinds.length || kinds.some(kind => FACILITIES[kind] === (FACILITIES[entry.facility] ?? 3)))
    && (since === null || entry.at >= since) && (until === null || entry.at <= until) && (!grep || grep.test(entry.message))
    && (!o.rest.length || sets.some(set => { const fields = new Map(fieldsOf(m, entry)); return [...set].every(([name, choices]) => choices.includes(fields.get(name) ?? '\u0000')); }));
  if (o.has('N')) { ctx.out([...new Set(j.entries.flatMap(entry => fieldsOf(m, entry).map(([name]) => name)))].sort().map(name => `${name}\n`).join('')); return 0; }
  if (o.has('F')) { const key = o.get('F')!; ctx.out([...new Set(j.entries.flatMap(entry => fieldsOf(m, entry).filter(([name]) => name === key).map(([, text]) => text)))].map(text => `${text}\n`).join('')); return 0; }

  let found = j.entries.filter(fits), most = count ?? (o.has('f') && !o.has('no-tail') ? 10 : o.has('e') && !o.has('S') && !o.has('U') ? 1000 : Infinity);
  if (o.has('no-tail')) most = Infinity;
  if (most !== Infinity) found = most === 0 ? [] : first ? found.slice(0, most) : found.slice(-most);
  // Looking for a text with -n shows the newest first.
  if (o.has('r') || (grep && most !== Infinity && !first && !o.has('f'))) found.reverse();
  let last: LogEntry | undefined;
  const plain = ['cat', 'json', 'json-pretty', 'json-sse', 'json-seq', 'export'].includes(mode), color = ctx.outTty && !/^(json|export|verbose)/.test(mode);
  const show = (entry: LogEntry): string => {
    const cut = last && last.boot !== entry.boot && !plain ? `-- Boot ${j.bootIds[entry.boot]} --\n` : '';
    const text = `${cut}${entryLine(ctx, entry, mode, color, o.has('no-full') ? sh.host.columns : 0, { host: !o.has('no-hostname'), before: last, utc: o.has('utc') })}${o.has('x') && !plain ? explained(m, entry) : ''}\n`;
    last = entry;
    return text;
  };
  const text = found.map(show).join('');
  if (o.has('f')) {
    ctx.out(text);
    let seen = j.entries.at(-1);
    for (;;) {
      await sh.wait(0.5);
      const now = journal(m).entries, at = seen ? now.lastIndexOf(seen) : -1;
      for (const entry of now.slice(at + 1)) if (fits(entry)) ctx.out(show(entry));
      seen = now.at(-1);
      if (sh.host.instant) return 0;
    }
  }
  if (!found.length) { if (!o.has('q') && !plain) ctx.out('-- No entries --\n'); return grep ? 1 : 0; }
  await page(ctx, text, { pager: !o.has('no-pager'), end: o.has('e') });
  return 0;
}

// local0.info: a facility and a weight.
function parsePri(text: string): { facility: string; priority: number } | string {
  const at = text.lastIndexOf('.'), kind = at < 0 ? 'user' : text.slice(0, at), name = text.slice(at + 1);
  if (FACILITIES[kind.toLowerCase()] === undefined) return `unknown facility name: ${kind}`;
  if (PRIORITIES[name.toLowerCase()] === undefined) return `unknown priority name: ${name}`;
  return { facility: kind.toLowerCase() === 'security' ? 'auth' : kind.toLowerCase(), priority: PRIORITIES[name.toLowerCase()] };
}
// journald tells everyone at a terminal of an emergency.
function wall(ctx: Ctx, ident: string, pid: number, message: string) { const { m, sh } = ctx; sh.host.write(`\nBroadcast message from systemd-journald@${m.hostname} (${stamp(m, sh, m.now())}):\n\n${ident}[${pid}]: ${message}\n\n`); }
async function logger(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, o = options(ctx, args, ['i', 'id=?', 'f|file=', 'e|skip-empty', 'no-act', 'p|priority=', 's|stderr', 'S|size=', 't|tag=', 'n|server=', 'P|port=', 'T|tcp', 'd|udp', 'socket-errors=?', 'V', '!octet-count', '!prio-prefix', '!rfc3164', '!rfc5424', '!u|socket', '!sd-id', '!sd-param', '!msgid', '!journald'],
    { usage: '[options] [<message>]', does: 'Enter messages into the system log.', version: 'util-linux) 2.39.3|2.37.4', words: { i: 'logger の PID も記録する', f: 'ファイルの中身を1行ずつ記録する', p: '種類.重さ（local0.info など）を決める', s: '標準エラー出力にも出す', t: '名前（タグ）を決める', n: 'このコンピューターの rsyslog に直接送る', P: '送り先のポート', T: 'TCP で送る', d: 'UDP で送る' } });
  if (o.has('V')) { ctx.out(`logger from util-linux ${m.distro === 'ubuntu' ? '2.39.3' : '2.37.4'}\n`); return 0; }
  const pri = parsePri(o.get('p') ?? 'user.notice');
  if (typeof pri === 'string') return ctx.fail(pri);
  const pid = sh.running?.pid ?? sh.pid, numbered = o.has('i') || o.has('id'), shown = o.get('id') || String(pid), ident = o.get('t') ?? m.userName(sh.cred.uid);
  let lines: string[];
  if (o.rest.length) lines = [o.rest.join(' ')];
  else if (o.has('f')) { const text = await load(ctx, o.get('f')!, (name, why) => `file ${name}: ${why}`); if (text === null) return 1; lines = linesOf(text); } else lines = linesOf(await ctx.in.all());
  for (const line of lines) {
    if (o.has('e') && !line) continue;
    if (o.has('s')) ctx.err(`<${FACILITIES[pri.facility] * 8 + pri.priority}>${formatDate(m, sh, m.now(), '%b %e %H:%M:%S')} ${ident}${numbered ? `[${shown}]` : ''}: ${line}\n`);
    if (o.has('no-act')) continue;
    if (o.has('n')) {
      const host = o.get('n')!, port = Number(o.get('P') ?? 514), proto = o.has('T') ? 'tcp' : 'udp', got = reach(m, host, port, proto);
      if (!got.ok && got.why === 'dns') return ctx.fail(`failed to resolve name ${host} port ${port}: Name or service not known`);
      if (!got.ok && proto === 'tcp') return ctx.fail(`failed to connect to ${host} port ${port}`);
      if (got.ok && got.machine) accept(m, got.machine, { ident, pid: numbered ? Number(shown) : undefined, text: line, ...pri }, { port, proto });
      continue;
    }
    if (!line && o.rest.length) continue;
    log(m, ident, line, { pid: numbered ? Number(shown) : pid, bare: !numbered, uid: sh.cred.uid, comm: 'logger', ...pri });
    if (pri.priority === 0) wall(ctx, ident, pid, line);
  }
  return 0;
}
async function systemdCat(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, o = options(ctx, args, ['t|identifier=', 'p|priority=', 'stderr-priority=', 'level-prefix='], { usage: '[OPTIONS...] COMMAND ...', does: 'Execute process with stdout/stderr connected to the journal.', tail: '', first: true, words: { t: '名前を決める', p: '重さを決める（既定は info）' } });
  const priority = weight(o.get('p') ?? 'info'), worse = o.has('stderr-priority') ? weight(o.get('stderr-priority')!) : priority, prefix = !/^(no|false|0)$/.test(o.get('level-prefix') ?? '');
  if (priority === undefined || worse === undefined) return said(ctx, `Failed to parse ${priority === undefined ? 'priority' : 'stderr priority'} value.`);
  const pid = sh.running?.pid ?? sh.pid, [name] = o.rest, ident = o.get('t') ?? name?.split('/').pop() ?? 'cat';
  const write = (line: string, level: number) => { const own = prefix ? /^<([0-7])>/.exec(line) : null, text = own ? line.slice(3) : line; if (text) log(m, ident, text, { pid, priority: own ? Number(own[1]) : level, uid: sh.cred.uid, comm: name?.split('/').pop() ?? 'cat', via: 'stdout' }); };
  if (!name) { for (const line of linesOf(await ctx.in.all())) write(line, priority); return 0; }
  if (typeof sh.find(name) === 'string') return said(ctx, 'Failed to execute process: No such file or directory');
  const child = sh.child(), rest = ['', ''];
  const writer = (at: 0 | 1): Output => ({ tty: false, write: text => { const lines = (rest[at] + text).split('\n'); rest[at] = lines.pop()!; for (const line of lines) write(line, at ? worse : priority); } });
  child.io = new Map(ctx.io); child.io.set(1, writer(0)); child.io.set(2, writer(1));
  const status = await child.isolated(() => child.invoke(o.rest, { functions: false, builtin: false }));
  rest.forEach((text, i) => write(text, i ? worse : priority));
  return status;
}

// The kernel's buffer: its messages since the start, whatever becomes of the journal.
interface Buffer { list: { at: number; message: string; priority: number }[]; boot: number; cleared: number }
const buffer = (m: Machine): Buffer => m.part('kmsg', () => ({ list: [], boot: 0, cleared: 0 }));
LOG_LISTENERS.push((m, entry) => {
  if (entry.ident !== 'kernel') return;
  const b = buffer(m);
  if (b.boot !== entry.boot) Object.assign(b, { list: [], boot: entry.boot, cleared: 0 });
  b.list.push({ at: entry.at, message: entry.message, priority: entry.priority });
});
const LEVELS: Record<string, number> = { emerg: 0, alert: 1, crit: 2, err: 3, warn: 4, notice: 5, info: 6, debug: 7 };
async function dmesg(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, b = buffer(m);
  const o = options(ctx, args, ['T|ctime', 'H|human', 'l|level=', 'f|facility=', 'x|decode', 't|notime', 'd|show-delta', 'e|reltime', 'k|kernel', 'u|userspace', 'r|raw', 'w|follow', 'W|follow-new', 'C|clear', 'c|read-clear', 'L|color=?', 'P|nopager', 'time-format=', 'since=', 'until=', 'S|syslog', 'V', '!D|console-off', '!E|console-on', '!F|file', '!J|json', '!n|console-level', '!p|force-prefix', '!s|buffer-size', '!noescape'],
    { usage: '[options]', does: 'Display or control the kernel ring buffer.', version: 'util-linux) 2.39.3|2.37.4', words: { T: '時刻を日付と時計で出す', H: '読みやすい形で、less を通して出す', l: '重さで選ぶ（err,warn など）', x: '種類と重さも出す', t: '時刻を出さない', w: '新しいものを出し続ける', C: '記録を消す', d: '前のメッセージとの間の時間も出す', since: 'この日時からあとを出す', until: 'この日時までを出す' } });
  if (o.has('V')) { ctx.out(`dmesg from util-linux ${m.distro === 'ubuntu' ? '2.39.3' : '2.37.4'}\n`); return 0; }
  if (o.rest.length) { ctx.err("dmesg: bad usage\nTry 'dmesg --help' for more information.\n"); return 1; }
  const levels: number[] = [];
  for (const name of o.get('l')?.split(',') ?? []) {
    const plus = /^\+|\+$/.exec(name), level = LEVELS[name.replace(/\+/, '')];
    if (level === undefined) return ctx.fail(`unknown level '${name}'`);
    if (plus) for (let i = plus.index === 0 ? 0 : level; i <= (plus.index === 0 ? level : 7); i++) levels.push(i); else levels.push(level);
  }
  const kinds = o.get('f')?.split(',') ?? [];
  for (const kind of kinds) if (FACILITIES[kind] === undefined || kind === 'security') return ctx.fail(`unknown facility '${kind}'`);
  const how = o.get('time-format') ?? (o.has('t') ? 'notime' : o.has('T') ? 'ctime' : o.has('H') || o.has('e') ? 'reltime' : o.has('d') ? 'delta' : '');
  if (!['', 'notime', 'ctime', 'reltime', 'delta', 'iso', 'raw'].includes(how)) return ctx.fail(`unknown time format: ${how}`);
  const spans = ['since', 'until'].map(key => o.has(key) ? moment(m, sh, o.get(key)!) : undefined);
  for (const [i, span] of spans.entries()) if (span === null) return ctx.fail(`invalid time value "${o.get(i ? 'until' : 'since')}"`);
  if (!isRoot(ctx)) return ctx.fail(o.has('C') ? 'clear kernel buffer failed: Operation not permitted' : 'read kernel buffer failed: Operation not permitted');
  if (o.has('C')) { b.cleared = b.list.length; return 0; }
  const when = o.get('L'), color = when === 'always' || (when !== 'never' && ctx.outTty), sgr = (code: string, text: string) => color && text ? `\x1b[${code}m${text}\x1b[0m` : text;
  let before: number | undefined;
  const line = ({ at, message, priority }: Buffer['list'][number]): string => {
    const us = micro(Math.max(0, at - m.bootedAt)), mono = seconds(us).padStart(12), delta = before === undefined ? 0 : Math.max(0, us - before), newMinute = before === undefined || Math.floor(us / 6e7) !== Math.floor(before / 6e7), real = m.bootedAt + Math.floor(us / 1000);
    const time = how === 'notime' ? '' : how === 'ctime' ? `[${formatDate(m, sh, real, '%a %b %e %H:%M:%S %Y')}] ` : how === 'reltime' ? newMinute ? `[${formatDate(m, sh, real, '%b%e %H:%M')}] ` : `[${`+${seconds(delta)}`.padStart(11)}] ` : how === 'delta' ? `[${mono} <${seconds(delta).padStart(12)}>] ` : how === 'iso' ? `${formatDate(m, sh, real, '%Y-%m-%dT%H:%M:%S')},${String(us % 1e6).padStart(6, '0')}${formatDate(m, sh, real, '%:z')} ` : `[${mono}] `;
    before = us;
    if (o.has('r')) return `<${priority}>[${mono}] ${message}\n`;
    const part = /^([^\s:]+(?: [\da-f:.]+)?: )(.*)$/s.exec(message), level = priority <= 1 ? '1;31' : priority === 2 ? '1;31' : priority === 3 ? '31' : priority === 4 ? '1' : '';
    const paint = (text: string) => level ? sgr(level, text) : text;
    return `${o.has('x') ? `${'kern'.padEnd(6)}:${PRIORITY_NAMES[priority].replace('warning', 'warn').padEnd(6)}: ` : ''}${how === 'notime' ? '' : sgr('32', time)}${part && color ? `${sgr('33', part[1])}${paint(part[2])}` : paint(message)}\n`;
  };
  const fits = (one: Buffer['list'][number]) => (!levels.length || levels.includes(one.priority)) && (!kinds.length || kinds.includes('kern')) && (!o.has('u') || o.has('k')) && (typeof spans[0] !== 'number' || one.at >= spans[0]) && (typeof spans[1] !== 'number' || one.at <= spans[1]);
  const text = o.has('W') ? '' : b.list.slice(b.cleared).filter(fits).map(line).join('');
  if (o.has('w') || o.has('W')) {
    ctx.out(text);
    let shown = b.list.length;
    for (;;) { await sh.wait(0.5); const { list } = buffer(m); if (list.length < shown) shown = 0; for (; shown < list.length; shown++) if (fits(list[shown])) ctx.out(line(list[shown])); if (sh.host.instant) return 0; }
  }
  await page(ctx, text, { pager: o.has('H') && !o.has('P') });
  if (o.has('c')) b.cleared = b.list.length;
  return 0;
}

textPrograms({ journalctl, logger, 'systemd-cat': systemdCat, dmesg });

const JOURNALD = `#  This file is part of systemd. （練習用に短くしてあります）
#
# Entries in this file show the compile time defaults. Local configuration
# should be created by either modifying this file, or by creating "drop-ins" in
# the journald.conf.d/ subdirectory. The latter is generally recommended.
#
# See journald.conf(5) for details.

[Journal]
#Storage=auto
#Compress=yes
#Seal=yes
#SplitMode=uid
#SyncIntervalSec=5m
#RateLimitIntervalSec=30s
#RateLimitBurst=10000
#SystemMaxUse=
#SystemKeepFree=
#SystemMaxFileSize=
#SystemMaxFiles=100
#RuntimeMaxUse=
#MaxRetentionSec=
#MaxFileSec=1month
#ForwardToSyslog=no
#ForwardToKMsg=no
#ForwardToConsole=no
#ForwardToWall=yes
#MaxLevelStore=debug
#MaxLevelSyslog=debug
#MaxLevelWall=emerg
`;
prepare(m => {
  if (!m.fs.has('/etc/machine-id')) m.put('/etc/machine-id', m.distro === 'ubuntu' ? '232f074873124de0aea3d62ce7100740\n' : '10fc9f2bf2d7424fa3c3f3b7eca2c2c8\n', { mode: 0o444 });
  if (m.distro === 'ubuntu') { m.fs.mkdirp('/var/lib/dbus'); if (!m.fs.has('/var/lib/dbus/machine-id')) m.fs.symlink('/etc/machine-id', '/var/lib/dbus/machine-id', ROOT); m.fs.mkdirp('/var/log/journal'); }
  m.put('/etc/systemd/journald.conf', JOURNALD);
  // The first of the earlier starts is in a file that was closed since.
  if (m.distro === 'ubuntu') { const from = m.bootedAt - 4 * 86400_000; store(m).old.push({ name: `/var/log/journal/${machineId(m)}/system@fb1562d2bb0c403eaa3099b6899af7dd-0000000000000001-${micro(from).toString(16).padStart(16, '0')}.journal`, from, until: from + 86400_000, size: 8 * MIB }); }
});
