// logrotate: turns the logs over by /etc/logrotate.conf, on both systems once a day by logrotate.timer.
import type { Machine } from '../machine.ts';
import type { Ctx } from '../shell.ts';
import { globRegex } from '../expand.ts';
import { basename, dirname, FsError, type Inode } from '../vfs.ts';
import { prepare, sbin } from '../world.ts';
import { formatDate, fromLocal, localParts } from '../zone.ts';
import { getopt } from './getopt.ts';
import { textPrograms } from './text-lib.ts';

type Every = 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'size';
interface Rule {
  // The names as they were written, and split.
  title: string; names: string[]; every: Every; weekday: number; size: number; count: number;
  compress: boolean; delay: boolean; program: string; ending: string; missing: boolean; empty: boolean;
  create: { mode?: number; uid?: number; gid?: number } | null; truncate: boolean; copy: boolean;
  dated: boolean; format: string; yesterday: boolean; olddir?: string; su?: { uid: number; gid: number }; shared: boolean; start: number;
  least?: number; most?: number; age?: number; keepExt?: string;
  scripts: Partial<Record<'prerotate' | 'postrotate' | 'firstaction' | 'lastaction' | 'preremove', string>>;
}
const BASIC: Rule = { title: '', names: [], every: 'size', weekday: 0, size: 1024 * 1024, count: 0, compress: false, delay: false, program: '/bin/gzip', ending: '.gz', missing: false, empty: true, create: null, truncate: false, copy: false, dated: false, format: '-%Y%m%d', yesterday: false, shared: false, start: 1, scripts: {} };
const EVERY: Record<Every, string> = { hourly: 'hourly ', daily: 'after 1 days ', weekly: 'weekly ', monthly: 'monthly ', yearly: 'yearly ', size: '' };
const TABOO = ['*,v', '*.bak', '*.cfsaved', '*.disabled', '*.dpkg-bak', '*.dpkg-del', '*.dpkg-dist', '*.dpkg-new', '*.dpkg-old', '*.dpkg-tmp', '*.rhn-cfg-tmp-*', '*.rpmnew', '*.rpmorig', '*.rpmsave', '*.swp', '*.ucf-dist', '*.ucf-new', '*.ucf-old', '*~'];
const SCRIPTS = ['prerotate', 'postrotate', 'firstaction', 'lastaction', 'preremove'] as const;
const IGNORED = /^(nomail|mail|maillast|mailfirst|shred|noshred|shredcycles|compressoptions|uncompresscmd|createolddir|nocreateolddir|renamecopy|norenamecopy|allowhardlink|noallowhardlink|tabooext|taboopat|copy|nocopy|syslog)$/;

interface Say { note(text: string): void; error(text: string): void; warn(text: string): void }
class Bad extends Error {}
function readConfig(ctx: Ctx, paths: string[], say: Say): { rules: Rule[]; ok: boolean } {
  const { m, sh } = ctx, rules: Rule[] = [], common: Rule = structuredClone(BASIC);
  let ok = true;
  const wrong = (text: string) => { ok = false; say.error(text); };
  const bytes = (text: string, at: string) => { const found = /^=?\s*(\d+)\s*(\S*)$/.exec(text); if (!found) throw new Bad(`${at} bad size '${text}'`); const scale = ({ '': 1, k: 1024, M: 1024 ** 2, G: 1024 ** 3 } as Record<string, number>)[found[2]]; if (!scale) throw new Bad(`${at} unknown unit '${found[2]}'`); return Number(found[1]) * scale; };
  const id = (kind: 'user' | 'group', name: string, at: string) => { const found = /^\d+$/.test(name) ? Number(name) : kind === 'user' ? m.user(name)?.uid : m.group(name)?.gid; if (found === undefined) throw new Bad(`${at} unknown ${kind} '${name}'`); return found; };
  // One setting; false when there is none of that name.
  const set = (rule: Rule, key: string, rest: string, at: string): boolean => {
    const one = rest.replace(/^=\s*/, '');
    switch (key) {
      case 'hourly': case 'daily': case 'monthly': case 'yearly': rule.every = key; return true;
      case 'weekly': rule.every = key; if (/^\d$/.test(one)) rule.weekday = Number(one) % 7; return true;
      case 'size': rule.every = 'size'; rule.size = bytes(one, at); return true;
      case 'minsize': rule.least = bytes(one, at); return true; case 'maxsize': rule.most = bytes(one, at); return true;
      case 'maxage': rule.age = Number(one); return true;
      case 'rotate': if (!/^-?\d+$/.test(one)) throw new Bad(`${at} bad rotation count '${one}'`); rule.count = Number(one); return true;
      case 'start': rule.start = Number(one); return true;
      case 'compress': case 'nocompress': rule.compress = key === 'compress'; return true;
      case 'delaycompress': case 'nodelaycompress': rule.delay = key === 'delaycompress'; return true;
      case 'compresscmd': rule.program = one; return true; case 'compressext': rule.ending = one; return true;
      case 'missingok': case 'nomissingok': rule.missing = key === 'missingok'; return true;
      case 'ifempty': case 'notifempty': rule.empty = key === 'ifempty'; return true;
      case 'nocreate': rule.create = null; return true;
      case 'create': { const [mode, user, group] = /^\d/.test(one) || !one ? one.split(/\s+/) : ['', ...one.split(/\s+/)]; rule.create = { ...(mode && { mode: Number.parseInt(mode, 8) }), ...(user && { uid: id('user', user, at) }), ...(group && { gid: id('group', group, at) }) }; return true; }
      case 'copytruncate': case 'nocopytruncate': rule.truncate = key === 'copytruncate'; return true;
      case 'copy': case 'nocopy': rule.copy = key === 'copy'; return true;
      case 'dateext': case 'nodateext': rule.dated = key === 'dateext'; return true;
      case 'dateformat': rule.format = one; return true; case 'dateyesterday': rule.yesterday = true; return true;
      case 'extension': rule.keepExt = one; return true;
      case 'olddir': rule.olddir = one; say.note(`olddir is now ${one}`); return true; case 'noolddir': rule.olddir = undefined; return true;
      case 'sharedscripts': case 'nosharedscripts': rule.shared = key === 'sharedscripts'; return true;
      case 'su': { const [user, group] = one.split(/\s+/); rule.su = { uid: id('user', user, at), gid: id('group', group ?? user, at) }; return true; }
    }
    return IGNORED.test(key);
  };
  const include = (path: string) => {
    say.note(`including ${path}`);
    const node = m.fs.has(path, sh.cred);
    if (!node) { wrong(`cannot stat ${path}: No such file or directory`); return; }
    if (node.type !== 'd') { file(path, path); return; }
    for (const name of m.fs.list(node)) {
      const child = m.fs.has(`${path}/${name}`, sh.cred), taboo = TABOO.find(pattern => globRegex(pattern).test(name));
      if (name.startsWith('.')) continue;
      if (taboo) { say.note(`Ignoring ${name}, because of ${taboo} pattern match`); continue; }
      if (child?.type !== 'f') { say.note(`Ignoring ${name} because it's not a regular file.`); continue; }
      if (!m.fs.sizeOf(child)) { say.note(`Ignoring ${name} because it's empty.`); continue; }
      file(`${path}/${name}`, name);
    }
  };
  const file = (path: string, shown: string) => {
    const node = m.fs.has(path, sh.cred, sh.cwd);
    if (!node) { wrong(`cannot stat ${shown}: No such file or directory`); return; }
    if (sh.cred.uid === 0) {
      if (node.mode & 0o3533 & ~0o400) say.warn(`Potentially dangerous mode on ${shown}: 0${(node.mode & 0o7777).toString(8)}`);
      if (node.mode & 0o022) { say.error(`Ignoring ${shown} because it is writable by group or others.`); return; }
      if (node.uid !== 0) { say.error(`Ignoring ${shown} because the file owner is wrong (should be root or user with uid 0).`); return; }
    }
    if (!m.fs.can(node, 4, sh.cred)) { wrong(`failed to open config file ${shown}: Permission denied`); return; }
    say.note(`reading config file ${shown}`);
    const lines = m.fs.text(node).split('\n');
    let rule: Rule | null = null, title = '', skip = false;
    const drop = (text?: string) => { if (text) { wrong(text); say.error(`found error in ${rule!.title}, skipping`); } say.note('removing last 1 log configs'); skip = true; };
    for (let i = 0; i < lines.length; i++) {
      const at = `${shown}:${i + 1}`, line = lines[i].replace(/^\s*#.*$/, '').trim();
      if (!line) { if (title) title += '\n'; continue; }
      if (rule && line === '}') {
        if (!skip && rule.olddir) { const old = rule.olddir.startsWith('/') ? rule.olddir : `${dirname(rule.names[0])}/${rule.olddir}`; if (!m.fs.has(old)) { wrong(`${at} error verifying olddir path ${old}: No such file or directory`); drop(); } }
        if (!skip) rules.push(rule);
        rule = null; skip = false;
        continue;
      }
      if (!rule && line === '}') { wrong(`${at} unexpected }`); continue; }
      const names = /^((?:["']?\/|\*|~|\.)[^{]*?)(\{)?(\s*\S.*)?$/.exec(line);
      if (!rule && (title || names || line === '{')) {
        // The files' names, over as many lines as it takes, up to the {.
        const open = lines[i].indexOf('{');
        title += open < 0 ? `${lines[i].replace(/^\s+/, '')}\n` : lines[i].slice(0, open).replace(/^\s+/, title ? '' : '');
        if (open < 0) continue;
        rule = { ...structuredClone(common), title, names: (title.match(/"[^"]*"|'[^']*'|\S+/g) ?? []).map(name => name.replace(/^["']|["']$/g, '')) }; title = ''; skip = false;
        const after = lines[i].slice(open + 1).trim();
        if (after) lines.splice(i + 1, 0, after);
        continue;
      }
      const [, key, rest] = /^([\w-]+)\s*(.*)$/.exec(line) ?? [, line, ''];
      if (key === 'include') { include(rest); continue; }
      const script = SCRIPTS.find(name => name === key);
      if (script) {
        const end = lines.findIndex((text, k) => k > i && text.trim() === 'endscript');
        if (end < 0) { wrong(`${shown}:prerotate, postrotate or preremove without endscript`); if (rule) drop(); return; }
        if (rule) rule.scripts[script] = `\n${lines.slice(i + 1, end).join('\n')}\n`;
        i = end;
        continue;
      }
      if (skip) continue;
      // Several settings may share a line (daily missingok).
      const words = line.split(/\s+/);
      try {
        if (/^(hourly|daily|monthly|yearly|compress|nocompress|missingok|notifempty|ifempty|dateext|sharedscripts|copytruncate|delaycompress|nocreate)$/.test(key!)) { for (const word of words) if (!set(rule ?? common, word, '', at)) say.error(`${at} unknown option '${word}' -- ignoring line`); } else if (!set(rule ?? common, key!, rest!.replace(/\s+#.*$/, ''), at)) say.error(`${at} unknown option '${key}' -- ignoring line`);
      } catch (error) { if (!(error instanceof Bad)) throw error; if (rule) drop(error.message); else wrong(error.message); }
    }
    if (rule && !skip) rules.push(rule);
  };
  for (const path of paths) { const full = sh.path(path); if (m.fs.has(full, sh.cred)?.type === 'd') include(full); else file(full, path); }
  return { rules, ok };
}

const STATE = { ubuntu: '/var/lib/logrotate/status', rhel: '/var/lib/logrotate/logrotate.status' };
const HELP = (m: Machine) => `logrotate ${m.distro === 'ubuntu' ? '3.21.0' : '3.18.0'} - Copyright (C) 1995-2001 Red Hat, Inc.\nThis may be freely redistributed under the terms of the GNU General Public License\n`;
const USAGE = 'Usage: logrotate [-dfv?] [-d|--debug] [-f|--force] [-m|--mail=command]\n        [-s|--state=statefile] [--skip-state-lock] [--wait-for-state-lock]\n        [-v|--verbose] [-l|--log=logfile] [--version] [-?|--help] [--usage]\n        [OPTION...] <configfile>\n';
async function logrotate(ctx: Ctx, args: string[]): Promise<number> {
  const { m, sh } = ctx, { fs } = m, { cred } = sh;
  const o = getopt(args, 'dfvs:m:l:?', { debug: 'd', force: 'f', verbose: 'v', state: 's', mail: 'm', log: 'l', help: '?', usage: 'U', version: 'V', 'skip-state-lock': 'K', 'wait-for-state-lock': 'K' });
  const has = (key: string) => o.list.some(([k]) => k === key), get = (key: string) => o.list.findLast(([k]) => k === key)?.[1];
  if (o.error) { const letter = /-- '(.)'/.exec(o.error)?.[1], name = /option '(--[^']+)'/.exec(o.error)?.[1]; ctx.err(`logrotate: bad argument ${letter ? `-${letter}` : name ?? ''}: ${/requires/.test(o.error) ? 'missing argument' : 'unknown error'}\n`); return 2; }
  if (has('V')) { ctx.err(`logrotate ${m.distro === 'ubuntu' ? '3.21.0' : '3.18.0'}\n\n    Default mail command:       /${m.distro === 'ubuntu' ? 'usr/bin/mail' : 'bin/mail'}\n    Default compress command:   /bin/gzip\n    Default uncompress command: /bin/gunzip\n    Default compress extension: .gz\n    Default state file path:    ${STATE[m.distro]}\n    ACL support:                yes\n    SELinux support:            yes\n`); return 0; }
  if (has('?')) { ctx.out(`Usage: logrotate [OPTION...] <configfile>\n  -d, --debug               Don't do anything, just test and print debug messages\n  -f, --force               Force file rotation\n  -m, --mail=command        Command to send mail (instead of \`/usr/bin/mail')\n  -s, --state=statefile     Path of state file\n  -v, --verbose             Display messages during rotation\n  -l, --log=logfile         Log file or 'syslog' to log to syslog\n      --version             Display version information\n\nHelp options:\n  -?, --help                Show this help message\n      --usage               Display brief usage message\n`); return 0; }
  if (!o.rest.length || has('U')) { ctx.err(`${HELP(m)}\n${USAGE}`); return 1; }
  const dry = has('d'), force = has('f'), loud = dry || has('v');
  const say: Say = { note: text => { if (loud) ctx.err(`${text}\n`); }, error: text => ctx.err(`error: ${text}\n`), warn: text => ctx.err(`warning: ${text}\n`) };
  if (dry) say.warn('logrotate in debug mode does nothing except printing debug messages!  Consider using verbose mode (-v) instead if this is not what you want.\n');
  const { rules, ok } = readConfig(ctx, o.rest, say);
  let failed = !ok;
  const error = (text: string) => { failed = true; say.error(text); };

  // When each log was last turned over
  const where = sh.path(get('s') ?? STATE[m.distro]), states = new Map<string, number>(), now = m.now();
  const parts = localParts(m, sh, now), clock = (at: number) => formatDate(m, sh, at, '%Y-%m-%d %H:%M');
  let node = fs.has(where, cred);
  if (!dry) {
    if (!node) { say.note(`Creating stub state file: ${where}`); try { fs.write(where, 'logrotate state -- version 2\n', cred, '/', { mode: 0o640 }); } catch (fault) { if (!(fault instanceof FsError)) throw fault; say.error(`error creating stub state file ${where}: ${fault.message}`); return 3; } node = fs.has(where, cred); }
    else if (!fs.can(node, 4, cred)) { say.error(`error opening state file ${where}: Permission denied`); return 3; }
    if (node && node.mode & 0o004) say.warn(`state file ${where} is world-readable and thus can be locked from other unprivileged users. Skipping lock acquisition...`); else if (loud) ctx.err(`acquired lock on state file ${where}`);
  }
  say.note(`Reading state from file: ${where}`);
  if (!node) say.note(`state file ${where} does not exist`); else if (!fs.can(node, 4, cred)) say.error(`error opening state file ${where}; assuming empty state: Permission denied`);
  say.note('Allocating hash table for state file, size 64 entries');
  if (node && fs.can(node, 4, cred)) for (const [, name, y, mo, d, h = '0', mi = '0', s = '0'] of fs.text(node).matchAll(/^"((?:[^"\\]|\\.)*)" (\d+)-(\d+)-(\d+)(?:-(\d+):(\d+):(\d+))?$/gm)) { states.set(name, fromLocal(m, sh, Number(y), Number(mo), Number(d), Number(h), Number(mi), Number(s))); say.note('Creating new state'); }
  say.note(`\nHandling ${rules.length} logs`);
  const stateOf = (name: string) => { if (!states.has(name)) { say.note('Creating new state'); states.set(name, fromLocal(m, sh, parts.year, parts.month, parts.day, parts.hour)); } return states.get(name)!; };
  const files = (name: string): string[] => { const dir = dirname(name), base = basename(name), top = /[*?[]/.test(base) && !/[*?[]/.test(dir) ? fs.has(dir, cred, sh.cwd) : null; const found = top?.type === 'd' ? fs.list(top).filter(one => globRegex(base).test(one) && !one.startsWith('.')).map(one => `${dir}/${one}`) : []; return found.length ? found : [name]; };

  const run = async (rule: Rule, kind: typeof SCRIPTS[number], given: string[], shared: boolean): Promise<boolean> => {
    const script = rule.scripts[kind];
    if (script === undefined) return true;
    say.note(`running ${kind === 'firstaction' ? 'first action' : kind === 'lastaction' ? 'last action' : kind} script`);
    if (dry) { say.note(`running script ${given.length > 1 || !shared ? `with args ${given.length > 1 ? given.join(' ') : `${given[0]} `}` : `with arg ${given[0]}`}: "${script}"`); return true; }
    if (rule.su && cred.uid === 0) say.note(`switching euid from 0 to 0 and egid from ${rule.su.gid} to 0 (pid ${(sh.running?.pid ?? sh.pid) + 1})`);
    const status = await sh.invoke(['sh', '-c', script, 'logrotate_script', ...given], { functions: false, builtin: false });
    if (status) error(`error running ${shared ? 'shared' : 'non-shared'} ${kind} script for ${given[0]} ${shared ? '' : `of '${rule.title}'`}`.trimEnd());
    return status === 0;
  };
  const compress = async (rule: Rule, path: string): Promise<boolean> => {
    say.note(`compressing log with: ${rule.program}`);
    if (rule.su && cred.uid === 0) say.note(`switching uid to ${rule.su.uid} and gid to ${rule.su.gid} permanently (pid ${(sh.running?.pid ?? sh.pid) + 1})`);
    if (dry) return true;
    const old = fs.has(path, cred), to = `${path}${rule.ending}`, quoted = (text: string) => `'${text.replace(/'/g, "'\\''")}'`;
    if (!old) return false;
    if (fs.has(to, cred)) { error(`error creating output file ${to}: File exists`); return false; }
    const status = await sh.invoke(['sh', '-c', `${rule.program} < ${quoted(path)} > ${quoted(to)}`], { functions: false, builtin: false });
    if (status) { error(`failed to compress log ${path}`); if (fs.has(to)) fs.unlink(to, cred); return false; }
    copyLook(old, fs.has(to)!);
    fs.unlink(path, cred);
    return true;
  };
  const copyLook = (from: Inode, to: Inode) => { to.mode = from.mode; to.uid = from.uid; to.gid = from.gid; to.mtime = from.mtime; };

  const due = (rule: Rule, path: string): boolean => {
    say.note(`considering log ${path}`);
    const top = fs.has(dirname(path), cred, sh.cwd), log = fs.has(path, cred, sh.cwd);
    if (cred.uid === 0 && !rule.su && top && (top.mode & 0o002 || (top.mode & 0o020 && top.gid !== 0))) { error(`skipping "${path}" because parent directory has insecure permissions (It's world writable or writable by group which is not "root") Set "su" directive in config file to tell logrotate which user/group should be used for rotation.`); stateOf(path); return false; }
    if (!log) { if (rule.missing) say.note(`  log ${path} does not exist -- skipping`); else error(`stat of ${path} failed: No such file or directory`); stateOf(path); return false; }
    if (log.type === 'd') { error(`${path} is not a regular file -- skipping`); return false; }
    const last = stateOf(path), then = localParts(m, sh, last), bytes = fs.sizeOf(log);
    say.note(`  Now: ${clock(now)}\n  Last rotated at ${clock(last)}`);
    const day = (p: typeof then) => Math.floor(Date.UTC(p.year, p.month - 1, p.day) / 86400_000), days = day(parts) - day(then);
    const not = (why: string) => { say.note(`  log does not need rotating (${why})`); return false; };
    const early = (unit: string) => `log has been rotated at ${clock(last)}, which is less than ${unit} ago`;
    let yes = true, why = '';
    if (force) yes = true;
    else if (rule.every === 'size') { yes = bytes >= rule.size; why = "log size is below the 'size' threshold"; }
    else if (last - now > 86400_000) say.note(`log ${path} last rotated in the future -- rotation forced`);
    else if (days === 0 && parts.hour === then.hour) { yes = false; why = 'log has already been rotated'; }
    else if (rule.every === 'hourly') { yes = days !== 0 || parts.hour !== then.hour; why = early('an hour'); }
    else if (rule.every === 'daily') { yes = days >= 1; why = early('a day'); }
    else if (rule.every === 'weekly') { yes = days >= 7 || (days >= 1 && parts.weekday === rule.weekday); why = early('a week'); }
    else if (rule.every === 'monthly') { yes = parts.month !== then.month || parts.year !== then.year; why = early('a month'); }
    else { yes = parts.year !== then.year; why = early('a year'); }
    if (!force && yes && rule.least !== undefined && bytes < rule.least) return not("'minsize' directive is used and the log size is smaller than the minsize value");
    if (!yes && rule.most !== undefined && bytes > rule.most) yes = true;
    if (!yes) return not(why);
    if (!rule.empty && !bytes) return not('log is empty');
    say.note('  log needs rotating');
    return true;
  };

  interface Turn { path: string; to: string; gone: string[]; stop: boolean }
  // Moves the older ones along, and works out the name this one gets.
  const before = async (rule: Rule, path: string): Promise<Turn> => {
    say.note(`rotating log ${path}, log->rotateCount is ${rule.count}`);
    const old = rule.olddir ? rule.olddir.startsWith('/') ? rule.olddir : `${dirname(path)}/${rule.olddir}` : dirname(path), name = basename(path);
    const ext = rule.keepExt && name.endsWith(rule.keepExt) ? rule.keepExt : '', base = `${old}/${ext ? name.slice(0, -ext.length) : name}`, ending = rule.compress ? rule.ending : '';
    const format = rule.every === 'hourly' && rule.format === BASIC.format ? '-%Y%m%d%H' : rule.format, when = rule.yesterday ? now - 86400_000 : now;
    if (format !== BASIC.format && rule.format !== BASIC.format) say.note(`Converted '${format}' -> '${format}'`);
    const suffix = formatDate(m, sh, when, format), glob = format.replace(/%Y/g, '[0-9]'.repeat(4)).replace(/%s/g, '[0-9]'.repeat(10)).replace(/%[mdHMSV]/g, '[0-9]'.repeat(2));
    say.note(`dateext suffix '${suffix}'\nglob pattern '${glob}'`);
    const turn: Turn = { path, to: '', gone: [], stop: false };
    if (rule.dated) {
      const top = fs.has(old, cred), fits = globRegex(`${basename(base)}${glob}${ext}`), all = (tail: string) => top?.type === 'd' ? fs.list(top).filter(one => one.endsWith(tail) && fits.test(tail ? one.slice(0, -tail.length) : one)).map(one => `${old}/${one}`) : [];
      if (rule.compress && rule.delay) { const wait = all(''); if (!wait.length) say.note('glob finding logs to compress failed'); for (const one of wait) await compress(rule, one); }
      const found = all(ending);
      if (!found.length) say.note('glob finding old rotated logs failed');
      turn.to = `${base}${suffix}${ext}`;
      if (rule.count >= 0) turn.gone = found.slice(0, Math.max(0, found.length + 1 - rule.count));
      if (rule.age) turn.gone.push(...found.filter(one => !turn.gone.includes(one) && now - fs.has(one)!.mtime > rule.age! * 86400_000));
      const there = [turn.to, `${turn.to}${rule.ending}`].find(one => fs.has(one, cred));
      if (there) { error(`destination ${turn.to} already exists, skipping rotation`); turn.stop = true; }
      return turn;
    }
    if (rule.compress && rule.delay) { const last = `${base}.${rule.start}${ext}`; if (fs.has(last, cred)) await compress(rule, last); else say.note(`previous log ${last} does not exist`); }
    const count = rule.count || 1;
    for (let i = count + rule.start - 1; i >= rule.start; i--) {
      const from = `${base}.${i}${ext}${ending}`, to = `${base}.${i + 1}${ext}${ending}`;
      say.note(`renaming ${from} to ${to} (rotatecount ${count}, logstart ${rule.start}, i ${i}), `);
      if (dry) continue;
      if (fs.has(from, cred)) fs.rename(from, to, cred); else say.note(`old log ${from} does not exist`);
    }
    turn.to = `${base}.${rule.start}${ext}`;
    if (rule.count) { const last = `${base}.${rule.count + rule.start}${ext}${ending}`; if (fs.has(last, cred)) turn.gone = [last]; else say.note(`log ${last} doesn't exist -- won't try to dispose of it`); }
    return turn;
  };
  const turnOver = (rule: Rule, { path, to }: Turn) => {
    const log = fs.has(path, cred)!;
    if (rule.truncate || rule.copy) {
      say.note(`copying ${path} to ${to}`);
      if (!dry) copyLook(log, fs.write(to, fs.text(log), cred, '/', { mode: log.mode }));
      if (!rule.truncate) { say.note('Not truncating ' + path); return; }
      say.note(`truncating ${path}`);
      if (!dry) fs.write(path, '', cred);
      return;
    }
    say.note(`renaming ${path} to ${to}`);
    if (!dry) fs.rename(path, to, cred);
    if (!rule.count) say.note(`disposeName will be ${to}`);
    if (!rule.create) return;
    const mode = rule.create.mode ?? log.mode & 0o777, uid = rule.create.uid ?? log.uid, gid = rule.create.gid ?? log.gid;
    say.note(`creating new ${path} mode = 0${mode.toString(8)} uid = ${uid} gid = ${gid}`);
    if (!dry) { const fresh = fs.write(path, '', cred, '/', { mode }); Object.assign(fresh, { mode, uid, gid }); }
  };
  const after = async (rule: Rule, turn: Turn) => {
    if (rule.compress && !rule.delay && rule.count) await compress(rule, turn.to);
    for (const one of rule.count ? turn.gone : [turn.to, ...turn.gone]) { say.note(`removing old log ${one}`); if (!dry && fs.has(one, cred)) fs.unlink(one, cred); }
  };

  for (const rule of rules) {
    const every = force ? 'forced from command line ' : rule.every === 'size' ? `${rule.size} bytes ` : EVERY[rule.every];
    say.note(`\nrotating pattern: ${rule.title} ${every}(${rule.count > 0 ? `${rule.count} rotations` : rule.count < 0 ? 'infinite' : 'no old logs will be kept'})`);
    say.note(`${rule.olddir ? `olddir is ${rule.olddir}, ` : ''}empty log files are ${rule.empty ? '' : 'not '}rotated, ${rule.least !== undefined ? `only log files >= ${rule.least} bytes are rotated, ` : ''}${rule.most !== undefined ? `log files >= ${rule.most} are rotated earlier, ` : ''}old logs are removed`);
    const pid = sh.running?.pid ?? sh.pid;
    if (rule.su) {
      const change = `switching euid from ${cred.uid} to ${rule.su.uid} and egid from ${cred.gid} to ${rule.su.gid} (pid ${pid})`;
      say.note(change);
      if (cred.uid !== 0) { error(`error ${change}: Operation not permitted`); continue; }
    }
    try {
      const list = rule.names.flatMap(files), wanted: string[] = [];
      for (const path of list) if (due(rule, path)) wanted.push(path);
      if (wanted.length && !await run(rule, 'firstaction', [rule.title], true)) { error('error running first action script for ' + rule.title); continue; }
      const batches = rule.shared ? [wanted] : wanted.map(path => [path]);
      for (const batch of batches) {
        if (!batch.length) continue;
        const turns: Turn[] = [];
        for (const path of batch) turns.push(await before(rule, path));
        const going = turns.filter(turn => !turn.stop);
        if (!going.length || !await run(rule, 'prerotate', [rule.shared ? rule.title : batch[0]], rule.shared)) continue;
        for (const turn of going) { turnOver(rule, turn); states.set(turn.path, now); }
        if (!await run(rule, 'postrotate', rule.shared ? [rule.title] : [batch[0], ...(dry ? [turns[0].to] : [])], rule.shared)) continue;
        for (const turn of going) await after(rule, turn);
      }
      if (!wanted.length && rule.shared) for (const kind of ['prerotate', 'postrotate'] as const) if (rule.scripts[kind]) say.note(`not running ${kind} script, since no logs were rotated`);
      if (wanted.length) await run(rule, 'lastaction', [rule.title], true);
    } catch (fault) { if (!(fault instanceof FsError)) throw fault; error(`error: ${fault.message}`); }
    if (rule.su) say.note(`switching euid from ${rule.su.uid} to ${cred.uid} and egid from ${rule.su.gid} to ${cred.gid} (pid ${pid})`);
  }
  if (!dry) {
    const text = [...states].map(([name, at]) => { const p = localParts(m, sh, at); return `"${name}" ${p.year}-${p.month}-${p.day}-${p.hour}:${p.minute}:${p.second}\n`; }).join('');
    try { fs.write(where, `logrotate state -- version 2\n${text}`, cred, '/', { mode: 0o640 }).mode = 0o640; } catch (fault) { if (!(fault instanceof FsError)) throw fault; error(`error opening state file ${where}: ${fault.message}`); }
  }
  return failed ? 1 : 0;
}
textPrograms({ logrotate });
sbin('logrotate');

const rotates = (files: string[], lines: string[], tab = '\t') => `${files.join('\n')}${files.length > 1 ? '\n' : ' '}{\n${lines.map(line => `${tab}${line}\n`).join('')}}\n`;
prepare(m => {
  const monthly = ['monthly', 'rotate 12', 'compress', 'delaycompress', 'missingok', 'notifempty', 'create 644 root root'], old: [string, string][] = [];
  m.fs.mkdirp('/var/lib/logrotate');
  if (m.distro === 'ubuntu') {
    m.put('/etc/logrotate.conf', '# see "man logrotate" for details\n\n# global options do not affect preceding include directives\n\n# rotate log files weekly\nweekly\n\n# use the adm group by default, since this is the owning group\n# of /var/log/.\nsu root adm\n\n# keep 4 weeks worth of backlogs\nrotate 4\n\n# create new (empty) log files after rotating old ones\ncreate\n\n# use date as a suffix of the rotated file\n#dateext\n\n# uncomment this if you want your log files compressed\n#compress\n\n# packages drop log rotation information into this directory\ninclude /etc/logrotate.d\n\n# system-specific logs may also be configured here.\n');
    const post = ['sharedscripts', 'postrotate', '\t/usr/lib/rsyslog/rsyslog-rotate', 'endscript'], weekly = ['rotate 4', 'weekly', 'missingok', 'notifempty', 'compress', 'delaycompress'];
    const files: Record<string, string> = {
      rsyslog: rotates(['syslog', 'mail.log', 'kern.log', 'auth.log', 'user.log', 'cron.log'].map(name => `/var/log/${name}`), [...weekly, ...post]),
      alternatives: rotates(['/var/log/alternatives.log'], monthly), dpkg: rotates(['/var/log/dpkg.log'], monthly),
      apt: ['term', 'history'].map(name => rotates([`/var/log/apt/${name}.log`], ['rotate 12', 'monthly', 'compress', 'missingok', 'notifempty'], '  ')).join('\n'),
      btmp: `# no packages own btmp -- we'll rotate it here\n${rotates(['/var/log/btmp'], ['missingok', 'monthly', 'create 0660 root utmp', 'rotate 1'], '    ')}`, wtmp: `# no packages own wtmp -- we'll rotate it here\n${rotates(['/var/log/wtmp'], ['missingok', 'monthly', 'create 0664 root utmp', 'minsize 1M', 'rotate 1'], '    ')}`,
      ufw: `/var/log/ufw.log\n${rotates([''], [...weekly, 'sharedscripts', 'postrotate', '\t[ -x /usr/lib/rsyslog/rsyslog-rotate ] && /usr/lib/rsyslog/rsyslog-rotate || true', 'endscript']).trimStart()}`,
    };
    for (const [name, text] of Object.entries(files)) m.put(`/etc/logrotate.d/${name}`, text);
    for (const name of ['syslog', 'kern.log', 'auth.log']) old.push([`/var/log/${name}`, '2027-1-14-7:27:6']);
    for (const name of ['alternatives.log', 'dpkg.log', 'apt/term.log', 'apt/history.log', 'btmp', 'wtmp']) old.push([`/var/log/${name}`, '2027-1-1-0:0:0']);
  } else {
    m.put('/etc/logrotate.conf', '# see "man logrotate" for details\n\n# global options do not affect preceding include directives\n\n# rotate log files weekly\nweekly\n\n# keep 4 weeks worth of backlogs\nrotate 4\n\n# create new (empty) log files after rotating old ones\ncreate\n\n# use date as a suffix of the rotated file\ndateext\n\n# uncomment this if you want your log files compressed\n#compress\n\n# packages drop log rotation information into this directory\ninclude /etc/logrotate.d\n\n# system-specific logs may be also be configured here.\n');
    const files: Record<string, string> = {
      rsyslog: rotates(['cron', 'maillog', 'messages', 'secure', 'spooler'].map(name => `/var/log/${name}`), ['missingok', 'sharedscripts', 'postrotate', '    /usr/bin/systemctl -s HUP kill rsyslog.service >/dev/null 2>&1 || true', 'endscript'], '    '),
      dnf: rotates(['/var/log/hawkey.log'], ['missingok', 'notifempty', 'rotate 4', 'weekly', 'create'], '    '), chrony: rotates(['/var/log/chrony/*.log'], ['missingok', 'nocreate', 'sharedscripts', 'postrotate', '    /usr/bin/chronyc cyclelogs > /dev/null 2>&1 || true', 'endscript'], '    '),
      btmp: `# no packages own btmp -- we'll rotate it here\n${rotates(['/var/log/btmp'], ['missingok', 'monthly', 'create 0660 root utmp', 'rotate 1'], '    ')}`, wtmp: `# no packages own wtmp -- we'll rotate it here\n${rotates(['/var/log/wtmp'], ['missingok', 'monthly', 'create 0664 root utmp', 'minsize 1M', 'rotate 1'], '    ')}`,
    };
    for (const [name, text] of Object.entries(files)) m.put(`/etc/logrotate.d/${name}`, text);
    for (const name of ['cron', 'maillog', 'messages', 'secure', 'spooler']) old.push([`/var/log/${name}`, '2027-1-17-0:0:0']);
    for (const name of ['btmp', 'wtmp']) old.push([`/var/log/${name}`, '2027-1-1-0:0:0']);
  }
  m.put(STATE[m.distro], `logrotate state -- version 2\n${old.map(([name, at]) => `"${name}" ${at}\n`).join('')}`, { mode: 0o640 });
});
