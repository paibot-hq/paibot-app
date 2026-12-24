// The packages of the practice computers: what there is to install, what is installed, and what installing and removing change
// (files, users, services). apt and dpkg (./packages-apt.ts, ./packages-dpkg.ts) and dnf and rpm (./packages-dnf.ts,
// ./packages-rpm.ts) are ways to ask for it.
import type { Machine } from '../machine.ts';
import { PROGRAMS, type Ctx } from '../shell.ts';
import { addUnit, findPackage, findUnit, listening, log, packages, removeUnit, startUnit, stopUnit, type Package } from '../state.ts';
import { pack, ROOT } from '../vfs.ts';
import { ALMA } from './packages-alma.ts';
import { EFFECTS, type Effect } from './packages-effects.ts';
import { DOCKER } from './packages-docker.ts';
import { UBUNTU } from './packages-ubuntu.ts';

// A package as its repository describes it. Ubuntu: `p` is suites/component ("n" noble, "nu" noble-updates, "nus" and noble-security),
// `k` the installed size in KiB;
// AlmaLinux: `p` is the repository and `k` bytes.
export interface Spec {
  n: string; v: string; p: string; k: number; b: number; t: string;
  // The version it had first; `up`: that one is installed at first, so that an update is waiting.
  o?: string; up?: boolean;
  // Every version its repositories have, newest first (../../kube/kubeadm.ts).
  vs?: string[];
  a?: string; s?: string; pr?: string; src?: string; h?: string; l?: string; desc?: string;
  // Depends, Pre-Depends, Recommends, Suggests.
  d?: string; pd?: string; r?: string; g?: string;
  // Programs ("s:" in /usr/sbin, "g:" in /usr/games), settings, documents (in its own doc directory), other files, manual pages.
  x?: string; c?: string; doc?: string; f?: string; man?: string;
  same?: boolean; ess?: boolean; scr?: boolean;
  // Its place among the packages dpkg sets up in one go; false: not installed at first.
  q?: number; i?: false;
}
export interface Deed { at: number; command: string; done: [action: string, name: string, version: string, arch: string, repo: string, why: string][]; user: string }
export interface Work {
  held: string[];
  // Unpacked, but not set up (their dependencies are missing).
  half: string[];
  // Settings files as shipped, to tell which were changed.
  shipped: Record<string, string>;
  history: Deed[]; keys: string[];
  // When the lists of apt-file and dnf's metadata were last fetched; when apt's were, if not at the installation.
  contents: number; metadata: Record<string, number>; fetched: number;
  // Packages made by hand (dpkg-deb --build): what they hold.
  own: Record<string, Archive>;
}
// What a .deb or .rpm file holds.
export interface Archive { control: Record<string, string>; files: { path: string; mode: number; data: string; target?: string; dir?: boolean }[]; scripts: Record<string, string> }

export const work = (m: Machine): Work => m.part('packagework', () => ({ held: [], half: [], shipped: {}, history: [], keys: [], contents: 0, metadata: {}, fetched: 0, own: {} }));
const CATALOG = { ubuntu: new Map([...UBUNTU, ...DOCKER].map(spec => [spec.n, spec])), rhel: new Map(ALMA.map(spec => [spec.n, spec])) };
export const catalog = (m: Machine): Map<string, Spec> => CATALOG[m.distro];
export const specOf = (m: Machine, name: string): Spec | undefined => catalog(m).get(name) ?? ownSpec(m, name);
const ownSpec = (m: Machine, name: string): Spec | undefined => { const own = work(m).own[name]; return own && specFrom(own); };
export const specFrom = ({ control: c, files }: Archive): Spec => ({
  n: c.Package, v: c.Version, p: '', k: Number(c['Installed-Size'] ?? Math.ceil(files.reduce((n, f) => n + f.data.length, 0) / 1024)), b: 0, t: (c.Description ?? '').split('\n')[0], a: c.Architecture, s: c.Section, pr: c.Priority, d: c.Depends, pd: c['Pre-Depends'], h: c.Homepage,
});
// Where each package stands in its list: apt unpacks in this order.
const RANK = new Map([...UBUNTU, ...DOCKER, ...ALMA].map((spec, at) => [spec, at]));
export const rank = (m: Machine, name: string) => RANK.get(catalog(m).get(name)!) ?? 1e6;
export const effectOf = (m: Machine, name: string): Effect | undefined => EFFECTS[m.distro][name];
// Names that stand for whatever provides them.
const PROVIDED: Record<string, string> = { 'ssh-client': 'openssh-client', 'debconf-2.0': 'debconf', awk: 'mawk', 'cron-daemon': 'cron', 'system-log-daemon': 'rsyslog', editor: 'nano', pager: 'less', 'default-logind': 'systemd', logind: 'systemd', 'system-logos-httpd': 'almalinux-logos-httpd' };
export const isInstalled = (m: Machine, name: string): boolean => Boolean(findPackage(m, name)?.installed) || (name in PROVIDED && Boolean(findPackage(m, PROVIDED[name])?.installed));
export const installed = (m: Machine) => packages(m).list.filter(entry => entry.installed).sort((a, b) => compare(a.name, b.name));
export const compare = (a: string, b: string) => a < b ? -1 : a > b ? 1 : 0;

// "libc6 (>= 2.38), debconf (>= 0.5) | debconf-2.0": the choices of each dependency.
export const choices = (text = ''): string[][] => text.split(/,\s*/).filter(Boolean).map(group => group.split(/\s*\|\s*/).map(one => one.replace(/\s*[(:[].*/, '').trim()));
export const needs = (spec: Spec): string[][] => [...choices(spec.pd), ...choices(spec.d)];

// A package's files
export const place = (text: string) => text.startsWith('s:') ? `/usr/sbin/${text.slice(2)}` : text.startsWith('g:') ? `/usr/games/${text.slice(2)}` : `/usr/bin/${text}`;
const split = (text = '') => text.split(' ').filter(Boolean);
export const baseName = (path: string) => path.slice(path.lastIndexOf('/') + 1);
export const programsOf = (spec: Spec) => split(spec.x).map(place);
export const settingsOf = (m: Machine, spec: Spec) => { const more = effectOf(m, spec.n); return [...new Set([...split(spec.c), ...Object.keys(more?.files ?? {}).filter(path => path.startsWith('/etc/') && !more?.made?.includes(path))])].sort(compare); };
export const documentsOf = (spec: Spec) => split(spec.doc).map(name => name.startsWith('/') ? name : `/usr/share/doc/${spec.n}/${name}`);
export const filesOf = (m: Machine, spec: Spec): string[] => {
  const more = effectOf(m, spec.n);
  return [...new Set([...programsOf(spec), ...settingsOf(m, spec), ...documentsOf(spec), ...split(spec.f), ...split(spec.man), ...(more?.unit ?? []).map(unit => `/usr/lib/systemd/system/${unit.name}`), ...Object.keys(more?.files ?? {}).filter(path => !more?.made?.includes(path))])];
};
// Names the system gives to a program besides its package's own (update-alternatives).
export const ALTERNATIVES: Record<string, string> = { vim: 'vim vi view ex vimdiff rvim rview editor', 'netcat-openbsd': 'nc netcat', mawk: 'awk nawk', traceroute: 'traceroute', less: 'pager', bzip2: '', nano: 'editor pico', 'bind9-dnsutils': '', iptables: 'iptables ip6tables iptables-save iptables-restore', 'postgresql-client-common': '', sysstat: 'sar', figlet: 'figlet', whiptail: '', ncat: '', gawk: '', 'vim-common': '' };
// The package a path belongs to. Shared directories belong to many.
export const owners = (m: Machine, path: string): Package[] => installed(m).filter(entry => entry.files.includes(path));

const text = (spec: Spec, path: string): string => {
  const name = baseName(path);
  if (path.endsWith('.gz')) {
    const inside = /\/man\d\//.test(path) ? `.TH ${name.replace(/\..*/, '').toUpperCase()} ${/\.(\d)/.exec(name)?.[1] ?? 1}\n.SH NAME\n${name.replace(/\..*/, '')} \\- ${spec.t}\n` : `${spec.src ?? spec.n} (${spec.v}); ${spec.t}\n`;
    return pack({ format: 'gzip', size: Math.round(inside.length * 0.7) + 20, data: inside, name: name.slice(0, -3) });
  }
  if (/\.so(\.|$)/.test(name)) return `\u007fELF\u0002\u0001\u0001${'\u0000'.repeat(9)}`;
  if (name === 'copyright' || name === 'COPYING' || name.startsWith('LICENSE')) return `${spec.n}: ${spec.l ?? 'see the upstream source for the licence'}\n${spec.h ?? ''}\n`;
  return path.startsWith('/etc/') ? `# ${path}（練習用に短くしてあります）\n` : `${spec.t}\n`;
};

// Puts a package's own files on the disk. Settings that are already there stay as they are.
export function writeFiles(m: Machine, spec: Spec): string[] {
  const own = work(m).own[spec.n], effect = effectOf(m, spec.n);
  if (own) {
    for (const file of own.files) {
      if (file.dir) { m.fs.mkdirp(file.path); continue; }
      if (file.target !== undefined) { if (!m.fs.has(file.path, ROOT, '/', false)) { m.fs.mkdirp(file.path.slice(0, file.path.lastIndexOf('/')) || '/'); m.fs.symlink(file.target, file.path, ROOT); } continue; }
      m.put(file.path, file.data, { mode: file.mode });
    }
    return own.files.filter(file => !file.dir).map(file => file.path);
  }
  const programs = new Set(programsOf(spec)), settings = new Set(settingsOf(m, spec));
  for (const path of filesOf(m, spec)) {
    if (programs.has(path)) { program(m, path, baseName(path)); continue; }
    if (settings.has(path) && m.fs.has(path)) continue;
    const unit = effect?.unit?.find(one => path.endsWith(`/${one.name}`)), given = effect?.files?.[path];
    m.put(path, unit?.text ?? given ?? text(spec, path), { mode: path.startsWith('/etc/init.d/') || path.startsWith('/etc/cron.daily/') ? 0o755 : 0o644 });
    if (settings.has(path)) remember(m, path);
  }
  for (const name of split(ALTERNATIVES[spec.n])) if (PROGRAMS.has(name) && !m.fs.has(`/usr/bin/${name}`)) program(m, `/usr/bin/${name}`, name);
  return filesOf(m, spec);
}
function program(m: Machine, path: string, name: string) {
  const node = m.put(path, '', { mode: name === 'nmap' || name !== 'sudo' ? 0o755 : 0o4755 });
  node.bin = name;
  let seed = 7;
  for (const c of path) seed = (seed * 31 + c.charCodeAt(0)) % 180000;
  node.size = seed + 14472;
}
const digest = (data: string) => { let h = 5381; for (let i = 0; i < data.length; i++) h = ((h * 33) ^ data.charCodeAt(i)) >>> 0; return h.toString(16); };
export function remember(m: Machine, path: string) {
  const node = m.fs.has(path);
  if (node?.type === 'f') work(m).shipped[path] = [m.fs.sizeOf(node), digest(m.fs.text(node)), node.mode, node.uid, node.gid, node.mtime].join(' ');
}
// What differs from the file as shipped, as rpm -V marks it; '' when nothing does.
export function changes(m: Machine, path: string): string {
  const node = m.fs.has(path, ROOT, '/', false), was = work(m).shipped[path]?.split(' ');
  if (!node) return 'missing';
  if (!was) return '';
  const now = [m.fs.sizeOf(node), digest(m.fs.text(node)), node.mode, node.uid, node.gid, node.mtime].map(String);
  const marks = [now[0] !== was[0] && 'S', now[2] !== was[2] && 'M', now[1] !== was[1] && '5', false, false, now[3] !== was[3] && 'U', now[4] !== was[4] && 'G', now[5] !== was[5] && 'T', false].map(mark => mark || '.').join('');
  return /[^.]/.test(marks) ? marks : '';
}

// Users and groups a package brings, with the next free number of the system's.
export function systemUser(m: Machine, { name, gecos = '', home = '/nonexistent', shell, group, uid }: { name: string; gecos?: string; home?: string; shell?: string; group?: string; uid?: number }): { uid: number; gid: number; made: boolean } {
  const old = m.user(name);
  if (old) return { uid: old.uid, gid: old.gid, made: false };
  const gid = group ? m.group(group)?.gid ?? 65534 : systemGroup(m, name, uid).gid;
  const taken = new Set(m.users().map(user => user.uid));
  let id = uid ?? (m.distro === 'ubuntu' ? 103 : 994);
  while (taken.has(id)) id += m.distro === 'ubuntu' ? 1 : -1;
  m.append('/etc/passwd', `${name}:x:${id}:${gid}:${gecos}:${home}:${shell ?? (m.distro === 'ubuntu' ? '/usr/sbin/nologin' : '/sbin/nologin')}\n`);
  if (m.fs.has('/etc/shadow')) m.append('/etc/shadow', `${name}:!:${Math.floor(m.now() / 86400_000)}::::::\n`);
  return { uid: id, gid, made: true };
}
export function systemGroup(m: Machine, name: string, id?: number): { gid: number; made: boolean } {
  const old = m.group(name);
  if (old) return { gid: old.gid, made: false };
  const taken = new Set(m.groups().map(group => group.gid));
  let gid = id ?? (m.distro === 'ubuntu' ? 104 : 993);
  while (taken.has(gid)) gid += m.distro === 'ubuntu' ? 1 : -1;
  m.append('/etc/group', `${name}:x:${gid}:\n`);
  if (m.fs.has('/etc/gshadow')) m.append('/etc/gshadow', `${name}:!::\n`);
  return { gid, made: true };
}

// Marks a package as installed and writes its files (unpacking).
export function unpackPackage(m: Machine, spec: Spec, { auto = false, repo = spec.p }: { auto?: boolean; repo?: string } = {}): Package {
  const files = writeFiles(m, spec), old = findPackage(m, spec.n);
  const entry: Package = { ...entryOf(m, spec), installed: true, auto: old?.installed ? old.auto : auto, files, repo, installedAt: m.now() };
  const { list } = packages(m), at = list.findIndex(other => other.name === spec.n);
  if (at < 0) list.push(entry); else list[at] = entry;
  return entry;
}
export const entryOf = (m: Machine, spec: Spec): Package => ({ name: spec.n, version: spec.v, arch: spec.a ?? (m.distro === 'ubuntu' ? 'amd64' : 'x86_64'), summary: spec.t, section: spec.s ?? '', size: m.distro === 'ubuntu' ? spec.k * 1024 : spec.k, installed: false, depends: needs(spec).map(group => group[0]), files: [], repo: spec.p });
// What its set-up does beyond the files: users, directories, the service. Returns the lines dpkg shows (Ubuntu starts the service at once,
// AlmaLinux does not).
export async function setUp(m: Machine, name: string, { fresh = true } = {}): Promise<string[]> {
  const effect = effectOf(m, name), lines: string[] = [];
  if (!effect) return lines;
  if (!fresh) { for (const unit of effect.unit ?? []) if (findUnit(m, unit.name)?.active === 'active') log(m, 'systemd', `Reloading ${unit.name}...`, { pid: 1, unit: unit.name }); return lines; }
  for (const group of effect.groups ?? []) systemGroup(m, group);
  for (const user of effect.users ?? []) systemUser(m, user);
  for (const [path, owner, mode] of effect.dirs ?? []) { const dir = m.fs.mkdirp(path), user = m.user(owner); dir.mode = mode ?? 0o755; if (user) { dir.uid = user.uid; dir.gid = user.gid; } }
  for (const [path, data] of Object.entries(effect.files ?? {})) if (!m.fs.has(path)) m.put(path, data);
  for (const [path, target] of Object.entries(effect.links ?? {})) if (!m.fs.has(path, ROOT, '/', false)) { m.fs.mkdirp(path.slice(0, path.lastIndexOf('/'))); m.fs.symlink(target, path, ROOT); }
  lines.push(...effect.lines ?? []);
  for (const { wants, quiet, ...seed } of effect.unit ?? []) {
    const unit: Partial<typeof seed> & Pick<typeof seed, 'name' | 'description'> = { ...seed };
    delete unit.text;
    const enabled = m.distro === 'ubuntu' && wants !== false;
    addUnit(m, { ...unit, ports: unit.ports?.map(port => ({ ...port })), enabled: enabled ? 'enabled' : 'disabled', preset: m.distro === 'ubuntu' ? 'enabled' : 'disabled' });
    if (!enabled) continue;
    if (!unit.name.includes('@')) lines.push(`Created symlink /etc/systemd/system/${wants ?? 'multi-user.target'}.wants/${unit.name} → /usr/lib/systemd/system/${unit.name}.`);
    if (!quiet || unit.name.includes('@')) lines.push(...await launch(m, unit.name));
  }
  if (effect.starts) {
    const busy = findUnit(m, effect.starts)?.ports?.some(port => listening(m).some(other => other.port === port.port && other.proto === port.proto && other.unit.name !== effect.starts));
    lines.push(...busy ? ['Not attempting to start NGINX, port 80 is already in use.'] : await launch(m, effect.starts));
  }
  return lines;
}
async function launch(m: Machine, name: string): Promise<string[]> {
  startUnit(m, name);
  await settle();
  return findUnit(m, name)?.active === 'failed' ? [`Job for ${name} failed because the control process exited with error code.`, `See "systemctl status ${name}" and "journalctl -xeu ${name}" for details.`] : [];
}
// Services start and stop a few turns of the event loop later.
export async function settle() { for (let i = 0; i < 60; i++) await Promise.resolve(); }

// Takes a package away. Its settings stay unless `purge`. Returns those that rpm kept under another name.
export async function removePackage(m: Machine, name: string, purge = false): Promise<string[]> {
  const entry = findPackage(m, name), saved: string[] = [];
  if (!entry) return saved;
  const spec = specOf(m, name), effect = effectOf(m, name), settings = new Set(spec ? settingsOf(m, spec) : []);
  if (entry.installed) {
    if (effect?.starts) { stopUnit(m, effect.starts); await settle(); }
    for (const unit of effect?.unit ?? []) { removeUnit(m, unit.name); await settle(); }
    const extra = split(ALTERNATIVES[name]).map(one => `/usr/bin/${one}`).filter(path => !owners(m, path).length && (name !== 'nano' || path !== '/usr/bin/editor'));
    entry.installed = false;
    for (const path of [...entry.files, ...extra]) if (!settings.has(path)) drop(m, path);
    entry.config = settings.size > 0;
  }
  if (purge || m.distro === 'rhel') {
    // rpm keeps only settings that were changed, under another name.
    for (const path of settings) { const node = m.fs.has(path); if (m.distro === 'rhel' && node && changes(m, path)) { m.fs.rename(path, `${path}.rpmsave`, ROOT); saved.push(path); continue; } drop(m, path); }
    if (purge) for (const path of effect?.purge ?? []) dropTree(m, path);
    for (const path of Object.keys(effect?.links ?? {})) drop(m, path);
    entry.config = false;
  }
  entry.auto = false;
  if (!entry.installed && !entry.config) packages(m).list = packages(m).list.filter(other => other !== entry);
  if (!isInstalled(m, name)) work(m).half = work(m).half.filter(other => other !== name);
  return saved;
}
const BASE = new Set(['', '/etc', '/usr', '/usr/bin', '/usr/sbin', '/usr/games', '/usr/lib', '/usr/share', '/usr/share/doc', '/usr/share/man', '/usr/share/man/man1', '/usr/share/man/man5', '/usr/share/man/man8', '/usr/lib/systemd/system', '/usr/lib/systemd', '/var', '/var/www', '/var/lib', '/var/log', '/opt', '/srv', '/usr/local', '/usr/local/bin', '/etc/default', '/etc/init.d', '/etc/cron.d', '/etc/cron.daily', '/etc/logrotate.d', '/etc/yum.repos.d', '/usr/share/licenses']);
// Removes a file, then the directories it leaves empty.
export function drop(m: Machine, path: string) {
  try { if (m.fs.has(path, ROOT, '/', false)) m.fs.unlink(path, ROOT); } catch { return; }
  for (let dir = path.slice(0, path.lastIndexOf('/')); !BASE.has(dir); dir = dir.slice(0, dir.lastIndexOf('/'))) {
    const node = m.fs.has(dir, ROOT, '/', false);
    if (node?.type !== 'd' || node.entries!.size) break;
    m.fs.rmdir(dir, ROOT);
  }
}
export function dropTree(m: Machine, path: string) {
  const node = m.fs.has(path, ROOT, '/', false);
  if (!node) return;
  if (node.type !== 'd') { m.fs.unlink(path, ROOT); return; }
  for (const name of m.fs.list(node)) dropTree(m, `${path}/${name}`);
  m.fs.rmdir(path, ROOT);
}

// Packages that came only as a dependency and that nothing needs any more. `without`: as if these were gone already.
export function leftovers(m: Machine, without: ReadonlySet<string> = new Set(), { weak = true } = {}): string[] {
  const here = installed(m).filter(entry => !without.has(entry.name)), names = new Map(here.map(entry => [entry.name, entry]));
  const kept = new Set<string>(), todo = here.filter(entry => !entry.auto).map(entry => entry.name);
  while (todo.length) {
    const name = todo.pop()!;
    if (kept.has(name)) continue;
    kept.add(name);
    const spec = specOf(m, name);
    if (spec) for (const group of [...needs(spec), ...(weak ? choices(spec.r) : [])]) for (const one of group) if (names.has(one) && !kept.has(one)) todo.push(one);
  }
  return here.filter(entry => !kept.has(entry.name)).map(entry => entry.name);
}
// Installed packages that would lack something without `gone`.
export function dependents(m: Machine, gone: ReadonlySet<string>): string[] {
  const out = new Set<string>(gone);
  for (;;) {
    const more = installed(m).filter(entry => !out.has(entry.name) && needs(specOf(m, entry.name) ?? { n: '', v: '', p: '', k: 0, b: 0, t: '' }).some(group => group.some(one => out.has(one)) && !group.some(one => isInstalled(m, one) && !out.has(one))));
    if (!more.length) break;
    for (const entry of more) out.add(entry.name);
  }
  return [...out].filter(name => !gone.has(name));
}

// Words wrapped as apt does: two spaces in front, up to the screen's width.
export function wrapped(words: string[], columns: number): string {
  let out = '', used = 0;
  for (const word of words) {
    if (used === 0 || used + word.length >= columns - 3) { out += `\n  ${word}`; used = word.length; } else { out += ` ${word}`; used += word.length + 1; }
  }
  return out;
}
export const columnsOf = (ctx: Ctx) => ctx.outTty ? ctx.sh.host.columns : 80;
export const isRoot = (ctx: Ctx) => ctx.sh.cred.uid === 0;
export const unsupported = (ctx: Ctx, option: string) => { ctx.err(`${ctx.name}: ${option}: このオプションは練習用の環境では使えません\n`); return 2; };
