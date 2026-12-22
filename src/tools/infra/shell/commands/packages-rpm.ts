// rpm, and what it shares with dnf: .rpm files, the repositories of /etc/yum.repos.d, the way both write names, sizes and tables.
import type { Machine } from '../machine.ts';
import { globRegex } from '../expand.ts';
import { programs, type Ctx } from '../shell.ts';
import { findPackage, reach, type Package } from '../state.ts';
import { ROOT, type Cred } from '../vfs.ts';
import { formatIn } from '../zone.ts';
import { ALTERNATIVES, catalog, changes as changed, choices, compare, documentsOf, filesOf, installed, isInstalled, isRoot, needs, programsOf, removePackage, setUp, settingsOf, specOf, unpackPackage, unsupported, work, type Spec } from './packages-model.ts';
import { isMirror, unreachable } from './packages-source.ts';

export const archOf = (spec: Spec) => spec.a ?? 'x86_64';
export const noEpoch = (version: string) => version.replace(/^\d+:/, '');
// bash-5.1.8-9.el9.x86_64, and with the epoch as dnf writes it.
export const nvra = (spec: Spec, version = spec.v) => `${spec.n}-${noEpoch(version)}.${archOf(spec)}`;
export const nevra = (spec: Spec, version = spec.v) => `${spec.n}-${version}.${archOf(spec)}`;
export const atVersion = (spec: Spec, version: string): Spec => version === spec.v ? spec : { ...spec, v: version };
export const current = (m: Machine, name: string): Spec | undefined => { const spec = specOf(m, name), entry = findPackage(m, name); return spec && entry ? atVersion(spec, entry.version) : undefined; };

const MAGIC = '\udced\udcab\udcee\udcdb', INNER = '\u0000rpm:';
export const rpmData = (spec: Spec) => `${MAGIC}${INNER}${JSON.stringify({ name: spec.n, version: spec.v })}`;
export function readRpm(m: Machine, text: string): Spec | null {
  if (!text.startsWith(MAGIC + INNER)) return null;
  const head = /^\{"name":"([^"]*)","version":"([^"]*)"\}/.exec(text.slice(MAGIC.length + INNER.length)), spec = head && catalog(m).get(head[1]);
  return spec ? atVersion(spec, head[2]) : null;
}
// Whether anything but the package itself is in the file: its header still reads, but the digest of the rest is wrong.
const spoiled = (ctx: Ctx, word: string) => { const node = ctx.m.fs.has(word, ROOT, ctx.sh.cwd); return node?.type === 'f' && node.data.startsWith(MAGIC + INNER) && !node.data.endsWith('"}'); };
export function saveRpm(m: Machine, dir: string, spec: Spec, cred: Cred = ROOT) { m.fs.write(`${dir}/${nvra(spec)}.rpm`, rpmData(spec), cred).size = spec.b; }

export interface Repo { id: string; name: string; enabled: boolean; gpgcheck: boolean; key?: string; url: string; list: boolean; file: string }
export function repositories(m: Machine): Repo[] {
  const dir = m.fs.has('/etc/yum.repos.d'), out: Repo[] = [];
  if (dir?.type !== 'd') return out;
  const fill = (text: string) => text.replace(/\$releasever/g, '9').replace(/\$basearch|\$arch/g, 'x86_64').replace(/\$infra/g, 'stock').replace(/\$contentdir/g, 'almalinux');
  for (const name of m.fs.list(dir)) {
    if (!name.endsWith('.repo')) continue;
    let repo: Repo | null = null;
    for (const line of m.text(`/etc/yum.repos.d/${name}`).split('\n')) {
      const head = /^\[(.+)\]\s*$/.exec(line), pair = /^(\w+)\s*=\s*(.*)$/.exec(line);
      if (head) { repo = { id: head[1], name: head[1], enabled: true, gpgcheck: false, url: '', list: false, file: `/etc/yum.repos.d/${name}` }; out.push(repo); continue; }
      if (!pair || !repo) continue;
      const [, key, value] = pair, yes = /^(1|yes|true|on)$/i.test(value.trim());
      if (key === 'name') repo.name = fill(value); else if (key === 'enabled') repo.enabled = yes; else if (key === 'gpgcheck') repo.gpgcheck = yes; else if (key === 'gpgkey') repo.key = fill(value.trim()); else if (key === 'baseurl') { repo.url = fill(value.trim()); repo.list = false; } else if ((key === 'mirrorlist' || key === 'metalink') && !repo.url) { repo.url = fill(value.trim()); repo.list = true; }
    }
  }
  return out.sort((a, b) => compare(a.id, b.id));
}
// The part of the catalogue a repository's address stands for.
export function shelfOf(repo: Repo): string | null {
  const host = /^\w+:\/\/([^/:]+)/.exec(repo.url)?.[1] ?? '';
  if (/almalinux\.org$/.test(host)) return /(baseos|appstream|extras|crb)(?!-)\b/i.exec(repo.url)?.[1].toLowerCase() ?? '';
  if (/fedoraproject\.org$/.test(host)) return /repo=epel-9/.test(repo.url) ? 'epel' : '';
  if (host === 'files.example.net') return /docker/.test(repo.url) ? 'docker-ce-stable' : null;
  return null;
}
export const hostIn = (url: string) => /^\w+:\/\/([^/:]+)/.exec(url)?.[1] ?? '';
export const portIn = (url: string) => Number(/^\w+:\/\/[^/:]+:(\d+)/.exec(url)?.[1] ?? (url.startsWith('https') ? 443 : 80));
export const offline = (m: Machine, url: string) => isMirror(hostIn(url)) ? unreachable(m, hostIn(url), portIn(url)) : (got => got.ok ? null : got.why === 'dns' ? 'Could not resolve host' : 'Connection failed')(reach(m, hostIn(url), portIn(url)));

// Numbers as dnf writes them: 61 k, 1.4 M, 894  (with its unit's place empty).
export function short(bytes: number, step = 1024): string {
  let n = bytes, depth = 0;
  while (n > 999 && depth < 5) { n /= step; depth++; }
  return `${depth === 0 ? String(Math.round(n)) : n < 9.95 ? n.toFixed(1) : n.toFixed(0)} ${' kMGT'[depth]}`;
}
export const when = (ms: number, format = '%a %b %e %H:%M:%S %Y') => formatIn('Asia/Tokyo', ms, format);

// Installing without asking: the transaction rpm and dnf both run. `say` tells of each step.
export async function runTransaction(m: Machine, add: Spec[], remove: string[], { auto = new Set<string>(), repo = {} as Record<string, string>, step, warn }: { warn?: (text: string) => void; auto?: ReadonlySet<string>; repo?: Record<string, string>; step?: (kind: 'add' | 'drop' | 'script', spec: Spec, index: number, before?: string) => void | Promise<void> }) {
  let at = 0;
  for (const spec of add) {
    const old = findPackage(m, spec.n), before = old?.installed ? old.version : undefined;
    at++;
    if (spec.scr && !before && effectUsers(spec)) await step?.('script', spec, at, before);
    unpackPackage(m, spec, { auto: old?.installed ? old.auto : auto.has(spec.n), repo: repo[spec.n] ?? spec.p });
    await setUp(m, spec.n, { fresh: !before });
    await step?.('add', spec, at, before);
    if (spec.scr && !effectUsers(spec)) await step?.('script', spec, at, before);
  }
  for (const name of remove) {
    const spec = current(m, name)!;
    at++;
    if (spec.scr) await step?.('script', spec, at);
    const saved = await removePackage(m, name);
    await step?.('drop', spec, at);
    for (const path of saved) warn?.(`warning: ${path} saved as ${path}.rpmsave\n`);
  }
}
const effectUsers = (spec: Spec) => /filesystem|selinux$/.test(spec.n);

// rpm
const bar = (label: string, share = 100) => `${label.padEnd(38)}${'#'.repeat(33)} [${String(share).padStart(3)}%]\n`;
const summary = (ctx: Ctx, spec: Spec, entry?: Package): string => {
  const [version, release] = [noEpoch(spec.v).slice(0, noEpoch(spec.v).lastIndexOf('-')), spec.v.slice(spec.v.lastIndexOf('-') + 1)], epoch = /^(\d+):/.exec(spec.v)?.[1];
  const built = Date.UTC(2025, 3, 8, 3, 21, 40), third = spec.p === 'epel' ? { key: '8a3872bf3228467c', by: 'Fedora Project', host: 'buildvm-x86-01.example.org', vendor: 'Fedora Project' } : spec.p.startsWith('docker') ? { key: 'c52feb6b621e9f35', by: 'Docker <support@docker.com>', host: '1d62db3d8d5f', vendor: 'Docker' } : { key: 'd36cb86cb86b3716', by: 'AlmaLinux Packaging Team <packager@example.com>', host: 'builder01.example.org', vendor: 'AlmaLinux' };
  return `Name        : ${spec.n}\n${epoch ? `Epoch       : ${epoch}\n` : ''}Version     : ${version}\nRelease     : ${release}\nArchitecture: ${archOf(spec)}\nInstall Date: ${entry ? when(entry.installedAt ?? ctx.m.bootedAt) : '(not installed)'}\nGroup       : Unspecified\nSize        : ${spec.k}\nLicense     : ${spec.l ?? ''}\nSignature   : RSA/SHA256, ${when(built + 3 * 3600_000)}, Key ID ${third.key}\nSource RPM  : ${spec.src ?? spec.n}-${noEpoch(spec.v)}.src.rpm\nBuild Date  : ${when(built)}\nBuild Host  : ${third.host}\nPackager    : ${third.by}\nVendor      : ${third.vendor}\n${spec.h ? `URL         : ${spec.h}\n` : ''}Summary     : ${spec.t}\nDescription :\n${spec.desc ?? `${spec.t}.`}\n`;
};
// The libraries a package brings, as others ask for them.
const LIBRARIES: Record<string, string> = {
  glibc: 'libanl.so.1 libc.so.6 libdl.so.2 libm.so.6 libpthread.so.0 libresolv.so.2 librt.so.1 libutil.so.1', 'openssl-libs': 'libcrypto.so.3 libssl.so.3', zlib: 'libz.so.1', 'ncurses-libs': 'libform.so.6 libmenu.so.6 libncurses.so.6 libncursesw.so.6 libpanel.so.6 libtinfo.so.6',
  libselinux: 'libselinux.so.1', 'systemd-libs': 'libsystemd.so.0 libudev.so.1', 'bzip2-libs': 'libbz2.so.1', 'audit-libs': 'libaudit.so.1 libauparse.so.0', 'file-libs': 'libmagic.so.1', oniguruma: 'libonig.so.5', jq: 'libjq.so.1',
};
export const libraries = (spec?: Spec) => (LIBRARIES[spec?.n ?? '']?.split(' ') ?? []).map(name => `${name}()(64bit)`);
const provides = (spec: Spec) => [...libraries(spec), ...programsOf(spec).filter(path => /^\/usr\/s?bin\/(sh|bash|gzip|gunzip|zcat|sed|grep|awk|cat|cp|mount)$/.test(path)).map(path => path.replace('/usr', '')), ...settingsNames(spec), `${spec.n} = ${spec.v}`, ...(spec.a === 'noarch' ? [] : [`${spec.n}(x86-64) = ${spec.v}`])];
const settingsNames = (spec: Spec) => spec.c ? [`config(${spec.n}) = ${spec.v}`] : [];
const requires = (spec: Spec) => [...(spec.scr ? ['/bin/sh'] : []), ...settingsNames(spec), ...needs(spec).map(group => group[0]), ...(spec.a === 'noarch' ? [] : ['libc.so.6()(64bit)', 'libc.so.6(GLIBC_2.34)(64bit)']), 'rpmlib(CompressedFileNames) <= 3.0.4-1', 'rpmlib(FileDigests) <= 4.6.0-1', 'rpmlib(PayloadFilesHavePrefix) <= 4.0-1', 'rpmlib(PayloadIsZstd) <= 5.4.18-1', ...(spec.a === 'noarch' ? [] : ['rtld(GNU_HASH)'])];
// The packages that own a path; the shared directories are filesystem's.
export function ownersOf(m: Machine, path: string): string[] {
  const direct = installed(m).filter(entry => entry.files.includes(path)).map(entry => entry.name);
  if (direct.length) return direct;
  const alt = Object.entries(ALTERNATIVES).filter(([, names]) => names.split(' ').some(name => name && `/usr/bin/${name}` === path)).map(([name]) => name).filter(name => isInstalled(m, name));
  if (alt.length) return alt;
  const node = m.fs.has(path);
  if (node?.type !== 'd') return path === '/etc/passwd' || /^\/etc\/(group|shadow|gshadow|hosts|profile|bashrc|services|shells|motd|filesystems|host\.conf|protocols|fstab|printcap|environment|exports|inputrc|networks|subuid|subgid|aliases)$/.test(path) ? ['setup'] : /^\/etc\/(os-release|redhat-release|almalinux-release|system-release|issue)$|^\/usr\/lib\/os-release$/.test(path) ? ['almalinux-release'] : /^\/etc\/skel\//.test(path) ? ['bash'] : [];
  const inside = installed(m).filter(entry => entry.files.some(file => file.startsWith(`${path}/`) && !/^\/(usr\/(s?bin|share|lib|share\/doc|share\/man(\/man\d)?|share\/licenses)|etc|var|var\/(lib|log|www))$/.test(path))).map(entry => entry.name);
  return inside.length ? inside.slice(0, 1) : /^\/(bin|sbin|lib|lib64|boot|dev|etc|home|media|mnt|opt|proc|root|run|srv|sys|tmp|usr|var)(\/(bin|sbin|lib|lib64|share|local|log|tmp|games|include|src|spool|opt|cache|share\/(doc|man)))?$/.test(path) || path === '/' ? ['filesystem'] : [];
}
function selected(ctx: Ctx, words: string[], mode: { all: boolean; file: boolean; pack: boolean }): { specs: { spec: Spec; entry?: Package }[]; status: number } | number {
  const { m, sh } = ctx, specs: { spec: Spec; entry?: Package }[] = [];
  let status = 0;
  const add = (name: string) => { const spec = current(m, name), entry = findPackage(m, name); if (spec && entry?.installed) specs.push({ spec, entry }); };
  if (mode.all) {
    const res = words.map(word => globRegex(word));
    for (const entry of installed(m)) if (!res.length || res.some(re => re.test(entry.name) || re.test(nvra(current(m, entry.name)!)))) add(entry.name);
    return { specs, status };
  }
  if (!words.length) { ctx.err('rpm: no arguments given for query\n'); return 1; }
  for (const word of words) {
    if (mode.pack) {
      const got = fetchRpm(ctx, word);
      if (typeof got === 'string') { ctx.err(got); status = 1; } else specs.push({ spec: got });
      continue;
    }
    if (mode.file) {
      const path = sh.path(word), node = m.fs.has(path, sh.cred, '/', false);
      if (!node) { ctx.err(`error: file ${path}: No such file or directory\n`); status = 1; continue; }
      let real = path;
      try { real = m.fs.resolve(path.slice(0, path.lastIndexOf('/')) || '/', sh.cred, '/').path.replace(/\/$/, '') + path.slice(path.lastIndexOf('/')); } catch { /* as typed */ }
      const own = ownersOf(m, real === '' ? '/' : real);
      if (!own.length) { ctx.out(`file ${path} is not owned by any package\n`); status = 1; }
      own.forEach(add);
      continue;
    }
    const hit = installed(m).find(entry => { const spec = current(m, entry.name)!; return word === entry.name || word === `${entry.name}.${entry.arch}` || word === nvra(spec) || word === nvra(spec).replace(/\.\w+$/, '') || word === `${entry.name}-${noEpoch(spec.v).split('-')[0]}`; });
    if (hit) { add(hit.name); continue; }
    if (word.startsWith('gpg-pubkey')) { const keys = keysOf(m); if (keys.length) { keys.forEach(key => ctx.out(`${key}\n`)); continue; } }
    ctx.out(`package ${word} is not installed\n`); status = 1;
  }
  return { specs, status };
}
const KEYS: Record<string, string> = { AlmaLinux: 'gpg-pubkey-b86b3716-61e69f29', EPEL: 'gpg-pubkey-3228467c-613798eb', docker: 'gpg-pubkey-621e9f35-58adea78' };
export const keyFor = (text: string) => /almalinux/i.test(text) ? KEYS.AlmaLinux : /epel/i.test(text) ? KEYS.EPEL : /docker/i.test(text) ? KEYS.docker : '';
export const keysOf = (m: Machine) => work(m).keys;
// An .rpm on the disk or on a server: what it holds, or why not.
function fetchRpm(ctx: Ctx, word: string): Spec | string {
  const { m, sh } = ctx;
  if (/^(https?|ftp):\/\//.test(word)) {
    const why = offline(m, word), name = word.split('/').pop()!, repo = { id: '', name: '', enabled: true, gpgcheck: false, url: word, list: false, file: '' };
    if (why) return `curl: (${/resolv/.test(why) ? `6) Could not resolve host: ${hostIn(word)}` : "7) Couldn't connect to server"}\nerror: skipping ${word} - transfer failed\n`;
    const spec = [...catalog(m).values()].find(one => name === `${nvra(one)}.rpm` || (one.n === 'epel-release' && /^epel-release-latest-9\.noarch\.rpm$/.test(name)));
    return spec && (isMirror(hostIn(word)) || shelfOf(repo) || hostIn(word) === 'files.example.net') ? spec : `curl: (22) The requested URL returned error: 404\nerror: skipping ${word} - transfer failed\n`;
  }
  let text: string;
  try { text = m.fs.read(word, sh.cred, sh.cwd); } catch (error) { return `error: open of ${word} failed: ${(error as Error).message}\n`; }
  return readRpm(m, text) ?? `error: ${word}: not an rpm package (or package manifest)\n`;
}
export { fetchRpm };

const TAGS = (spec: Spec, entry?: Package): Record<string, string> => ({ NAME: spec.n, VERSION: noEpoch(spec.v).slice(0, noEpoch(spec.v).lastIndexOf('-')), RELEASE: spec.v.slice(spec.v.lastIndexOf('-') + 1), EPOCH: /^(\d+):/.exec(spec.v)?.[1] ?? '(none)', ARCH: archOf(spec), SIZE: String(spec.k), LICENSE: spec.l ?? '', SUMMARY: spec.t, URL: spec.h ?? '(none)', VENDOR: 'AlmaLinux', DESCRIPTION: spec.desc ?? spec.t, NVRA: nvra(spec), NEVRA: nevra(spec), INSTALLTIME: String(Math.floor((entry?.installedAt ?? 0) / 1000)), 'INSTALLTIME:DATE': when(entry?.installedAt ?? 0), GROUP: 'Unspecified', SOURCERPM: `${spec.src ?? spec.n}-${noEpoch(spec.v)}.src.rpm`, PACKAGER: 'AlmaLinux Packaging Team <packager@example.com>' });
async function rpm(ctx: Ctx, args: string[]): Promise<number> {
  const words: string[] = [], on = new Set<string>();
  let format = '';
  if (!args.length) { ctx.out(`RPM version 4.16.1.3\nCopyright (C) 1998-2002 - Red Hat, Inc.\nThis program may be freely redistributed under the terms of the GNU GPL\n\nUsage: rpm [-afgplsiv?] [-a|--all] [-f|--file] [-p|--package] [-c|--configfiles] [-d|--docfiles] [-l|--list]\n        [-e|--erase=<package>+] [-F|--freshen=<packagefile>+] [-h|--hash] [-i|--install] [-U|--upgrade=<packagefile>+]\n        [--nodeps] [--force] [--test] [--import] [-v|--verbose] [--version] [-?|--help]\n（練習用に短くしてあります）\n`); return 1; }
  const LONG: Record<string, string> = { '--query': 'q', '--all': 'a', '--file': 'f', '--package': 'p', '--list': 'l', '--info': 'i', '--configfiles': 'c', '--docfiles': 'd', '--requires': 'R', '--install': 'i', '--upgrade': 'U', '--freshen': 'F', '--erase': 'e', '--verify': 'V', '--verbose': 'v', '--hash': 'h', '--checksig': 'K', '--state': 's', '--quiet': 'quiet' };
  const WORDS = new Set(['--last', '--import', '--force', '--nodeps', '--test', '--provides', '--whatprovides', '--whatrequires', '--changelog', '--scripts', '--version', '--nosignature', '--replacepkgs', '--oldpackage', '--recommends', '--initdb', '--rebuilddb', '--triggers', '--nodigest', '--noscripts', '--help', '--justdb', '--excludedocs', '--conflicts', '--obsoletes', '--suggests', '--qf', '--queryformat', '--licensefiles', '--nogpgcheck']);
  for (let i = 0; i < args.length; i++) {
    const arg = args[i], eq = /^(--(?:qf|queryformat))=(.*)$/s.exec(arg);
    if (eq) { format = eq[2]; continue; }
    if (arg === '--qf' || arg === '--queryformat') { format = args[++i] ?? ''; continue; }
    if (LONG[arg]) { on.add(LONG[arg]); continue; }
    if (WORDS.has(arg)) { on.add(arg); continue; }
    if (arg.startsWith('--')) { if (['--root', '--dbpath', '--define', '--eval', '--prefix', '--showrc', '--querytags', '--setperms', '--setugids', '--restore', '--relocate', '--dump', '--filesbypkg', '--reinstall'].includes(arg.split('=')[0])) return unsupported(ctx, arg); ctx.err(`rpm: ${arg}: unknown option\n`); return 1; }
    if (!arg.startsWith('-') || arg === '-') { words.push(arg); continue; }
    for (const c of arg.slice(1)) { if (!'qafpliUFehvcdRVKs'.includes(c)) { ctx.err(`rpm: ${arg}: unknown option\n`); return 1; } on.add(c); }
  }
  if (on.has('--version')) { ctx.out('RPM version 4.16.1.3\n'); return 0; }
  if (on.has('--import')) return importKeys(ctx, words);
  if (on.has('--rebuilddb') || on.has('--initdb')) return isRoot(ctx) ? 0 : denied(ctx);
  if (on.has('q')) return query(ctx, words, on, format);
  if (on.has('V')) return verify(ctx, words, on);
  if (on.has('K')) return checksig(ctx, words);
  if (on.has('e')) return erase(ctx, words, on);
  if (on.has('i') || on.has('U') || on.has('F')) return install(ctx, words, on);
  ctx.err('rpm: only one major mode may be specified\n');
  return 1;
}
const denied = (ctx: Ctx) => { ctx.err("error: can't create transaction lock on /var/lib/rpm/.rpm.lock (Permission denied)\n"); return 1; };
function importKeys(ctx: Ctx, words: string[]): number {
  const { m, sh } = ctx;
  let status = 0;
  for (const word of words) {
    const url = /^https?:/.test(word);
    if (url ? offline(m, word) : !m.fs.has(word, sh.cred, sh.cwd)) { ctx.err(url ? `curl: (6) Could not resolve host: ${hostIn(word)}\nerror: ${word}: import read failed(2).\n` : `error: ${word}: import read failed(2).\n`); status = 1; continue; }
    if (!isRoot(ctx)) return denied(ctx);
    const key = keyFor(word);
    if (key) { if (!keysOf(m).includes(key)) work(m).keys.push(key); } else { ctx.err(`error: ${word}: key 1 not an armored public key.\n`); status = 1; }
  }
  return status;
}
function query(ctx: Ctx, words: string[], on: Set<string>, format: string): number {
  const { m } = ctx, all = on.has('a');
  if (on.has('--whatprovides') || on.has('--whatrequires')) {
    let status = 0;
    if (!words.length) { ctx.err('rpm: no arguments given for query\n'); return 1; }
    for (const word of words) {
      const names = on.has('--whatprovides') ? word.startsWith('/') ? ownersOf(m, word.replace(/^\/(s?bin)\//, '/usr/$1/')) : isInstalled(m, word) ? [word] : installed(m).filter(entry => libraries(specOf(m, entry.name)).includes(word)).map(entry => entry.name) : installed(m).filter(entry => choices(specOf(m, entry.name)?.d).flat().includes(word)).map(entry => entry.name);
      if (!names.length) { ctx.out(on.has('--whatprovides') ? word.startsWith('/') && !m.fs.has(word) ? `error: file ${word}: No such file or directory\n` : `no package provides ${word}\n` : `no package requires ${word}\n`); status = 1; }
      for (const name of names) ctx.out(`${nvra(current(m, name)!)}\n`);
    }
    return status;
  }
  if (words.length > 1 && !all && !on.has('--last')) return words.reduce((failed, word) => failed + query(ctx, [word], on, format), 0);
  const got = selected(ctx, words, { all, file: on.has('f'), pack: on.has('p') });
  if (typeof got === 'number') return got;
  let { specs } = got;
  if (all && !words.length && !on.has('i') && !on.has('l') && !format && !on.has('--last')) { for (const key of keysOf(m)) ctx.out(`${key}\n`); }
  if (all && words.some(word => globRegex(word).test('gpg-pubkey') || word.startsWith('gpg-pubkey'))) for (const key of keysOf(m)) ctx.out(`${key}\n`);
  if (on.has('--last')) specs = [...specs].sort((a, b) => (b.entry?.installedAt ?? 0) - (a.entry?.installedAt ?? 0) || compare(b.spec.n, a.spec.n));
  for (const { spec, entry } of specs) {
    const settings = settingsOf(m, spec), files = entry ? entry.files : filesOf(m, spec), docs = documentsOf(spec).concat(files.filter(path => path.startsWith('/usr/share/man/')));
    if (on.has('--last')) { ctx.out(`${nvra(spec).padEnd(45)} ${when(entry?.installedAt ?? 0)}\n`); continue; }
    if (format) { const tags = TAGS(spec, entry); ctx.out(format.replace(/%(-?\d*)\{([\w:]+)\}/g, (_, width: string, tag: string) => { const text = tags[tag.toUpperCase()] ?? '(none)'; return !width ? text : Number(width) < 0 ? text.padEnd(-Number(width)) : text.padStart(Number(width)); }).replace(/\\n/g, '\n').replace(/\\t/g, '\t')); continue; }
    const out: string[] = [];
    if (on.has('i')) out.push(summary(ctx, spec, entry).trimEnd());
    if (on.has('l') && !on.has('c') && !on.has('d')) out.push(...files.length ? [...files].sort(compare) : ['(contains no files)']);
    if (on.has('c')) out.push(...settings.filter(path => files.includes(path)));
    if (on.has('d')) out.push(...docs.filter(path => files.includes(path)).sort(compare));
    if (on.has('s')) out.push(...[...files].sort(compare).map(path => `normal        ${path}`));
    if (on.has('R')) out.push(...requires(spec));
    if (on.has('--provides')) out.push(...provides(spec));
    if (on.has('--recommends')) out.push(...choices(spec.r).flat());
    if (on.has('--changelog')) out.push(`* Tue Apr 08 2025 AlmaLinux Packaging Team <packager@example.com> - ${noEpoch(spec.v)}`, '- Rebuild for AlmaLinux 9.6', '');
    if (on.has('--scripts') && spec.scr) out.push('postinstall scriptlet (using /bin/sh):', '', '# Initial installation', 'if [ $1 -eq 1 ] && [ -x "/usr/lib/systemd/systemd-update-helper" ]; then', '    /usr/lib/systemd/systemd-update-helper install-system-units ' + (spec.f?.split(' ').filter(path => path.endsWith('.service')).map(path => path.split('/').pop()).join(' ') ?? '') + ' || :', 'fi');
    if (out.length) ctx.out(`${out.join('\n')}\n`);
    else if (!['c', 'd', 's', '--recommends', '--scripts', '--triggers', '--conflicts', '--obsoletes', '--suggests', '--licensefiles'].some(flag => on.has(flag))) ctx.out(`${nvra(spec)}\n`);
  }
  return got.status;
}
function verify(ctx: Ctx, words: string[], on: Set<string>): number {
  const { m } = ctx, got = selected(ctx, words, { all: on.has('a'), file: on.has('f'), pack: false });
  if (typeof got === 'number') return got;
  let { status } = got;
  for (const { spec, entry } of got.specs) {
    const settings = new Set(settingsOf(m, spec)), docs = new Set(documentsOf(spec)), lacking = needs(spec).filter(group => group.some(name => catalog(m).has(name)) && !group.some(name => isInstalled(m, name)));
    if (lacking.length) { ctx.out(`Unsatisfied dependencies for ${nvra(spec)}:\n${lacking.map(group => `\t${group[0]} is needed by (installed) ${nvra(spec)}\n`).join('')}`); status = 1; }
    for (const path of [...(entry?.files ?? [])].sort(compare)) {
      const mark = changed(m, path), kind = settings.has(path) ? 'c' : docs.has(path) ? 'd' : ' ';
      if (mark) { ctx.out(mark === 'missing' ? `missing   ${kind} ${path}\n` : `${mark}  ${kind} ${path}\n`); status = 1; }
    }
  }
  return status;
}
function checksig(ctx: Ctx, words: string[]): number {
  let status = 0;
  for (const word of words) {
    const got = fetchRpm(ctx, word);
    if (typeof got === 'string') { ctx.err(got); status = 1; continue; }
    const known = keysOf(ctx.m).includes(keyFor(got.p === 'epel' ? 'epel' : got.p.startsWith('docker') ? 'docker' : 'almalinux'));
    const bad = spoiled(ctx, word);
    if (bad) { ctx.out(`${word}: DIGESTS ${known ? 'signatures' : 'SIGNATURES'} NOT OK\n`); status = 1; continue; }
    ctx.out(`${word}: digests ${known ? 'signatures OK' : 'SIGNATURES NOT OK'}\n`);
    if (!known) status = 1;
  }
  return status;
}
async function erase(ctx: Ctx, words: string[], on: Set<string>): Promise<number> {
  const { m } = ctx;
  if (!words.length) { ctx.err('rpm: no packages given for erase\n'); return 1; }
  const names: string[] = [];
  let status = 0;
  for (const word of words) {
    const hit = installed(m).find(entry => { const spec = current(m, entry.name)!; return word === entry.name || word === nvra(spec) || word === `${entry.name}.${entry.arch}` || word === nvra(spec).replace(/\.\w+$/, ''); });
    if (hit) names.push(hit.name); else { ctx.err(`error: package ${word} is not installed\n`); status = 1; }
  }
  if (status) return status;
  if (!on.has('--nodeps')) {
    const users = names.flatMap(name => installed(m).filter(entry => !names.includes(entry.name) && needs(specOf(m, entry.name)!).some(group => group.includes(name) && !group.some(other => !names.includes(other) && isInstalled(m, other)))).map(entry => `\t${name} is needed by (installed) ${nevra(current(m, entry.name)!)}\n`));
    if (users.length) { ctx.err(`error: Failed dependencies:\n${users.join('')}`); return 1; }
  }
  if (!isRoot(ctx)) return denied(ctx);
  if (on.has('--test')) return 0;
  if (on.has('h')) ctx.out(`${bar('Preparing...')}Cleaning up / removing...\n`);
  let n = 0;
  await runTransaction(m, [], names, { warn: text => ctx.err(text), step: (kind, spec) => { if (kind === 'drop' && on.has('h')) ctx.out(bar(`   ${++n}:${spec.n}-${noEpoch(spec.v)}`)); else if (kind === 'drop' && on.has('v')) { ctx.out(`${n++ ? '' : 'Preparing packages...\n'}${nvra(spec)}\n`); } } });
  return 0;
}
async function install(ctx: Ctx, words: string[], on: Set<string>): Promise<number> {
  const { m } = ctx, upgrade = on.has('U') || on.has('F'), hash = on.has('h'), force = on.has('--force') || on.has('--replacepkgs');
  if (!words.length) { ctx.err('rpm: no packages given for install\n'); return 1; }
  const specs: Spec[] = [];
  let failed = 0;
  for (const word of words) {
    if (/^https?:/.test(word) && on.has('v')) ctx.out(`Retrieving ${word}\n`);
    const got = fetchRpm(ctx, word);
    if (typeof got === 'string') { ctx.err(got); failed++; } else specs.push(got);
  }
  if (failed) return failed;
  if (!isRoot(ctx)) return denied(ctx);
  for (const spec of specs) { const key = keyFor(spec.p === 'epel' ? 'epel' : spec.p.startsWith('docker') ? 'docker' : 'almalinux'); if (!keysOf(m).includes(key) && !on.has('--nosignature')) ctx.err(`warning: ${words[specs.indexOf(spec)]}: Header V4 RSA/SHA256 Signature, key ID ${/pubkey-(\w+)/.exec(key)?.[1]}: NOKEY\n`); }
  const wanted = on.has('F') ? specs.filter(spec => isInstalled(m, spec.n) && findPackage(m, spec.n)!.version !== spec.v) : specs;
  if (!wanted.length) return 0;
  if (!on.has('--nodeps')) {
    const lacking = wanted.flatMap(spec => needs(spec).filter(group => group.some(name => catalog(m).has(name)) && !group.some(name => isInstalled(m, name) || wanted.some(other => other.n === name))).map(group => `\t${group[0]} is needed by ${nevra(spec)}\n`));
    if (lacking.length) { ctx.err(`error: Failed dependencies:\n${lacking.join('')}`); return lacking.length; }
  }
  if (hash) ctx.out(`${bar('Verifying...')}${bar('Preparing...')}`); else if (on.has('v')) ctx.out('Verifying packages...\nPreparing packages...\n');
  const broken = words.filter((word, i) => spoiled(ctx, word) && wanted.includes(specs[i]));
  if (broken.length) { const hex = () => Array.from({ length: 64 }, () => Math.floor(m.world.random() * 16).toString(16)).join(''); for (const word of broken) ctx.err(`\tpackage ${nvra(specs[words.indexOf(word)])} does not verify: Payload SHA256 digest: BAD (Expected ${hex()} != ${hex()})\n`); return broken.length; }
  const there = force ? [] : wanted.filter(spec => { const entry = findPackage(m, spec.n); return entry?.installed && (entry.version === spec.v || (!upgrade && catalog(m).get(spec.n)?.o === spec.v)); });
  if (there.length) { for (const spec of there) ctx.err(`\tpackage ${nvra(spec)} is already installed\n`); return there.length + (upgrade ? 1 : 0); }
  if (on.has('--test')) return 0;
  const order = [...wanted].sort((a, b) => Number(needs(a).flat().includes(b.n)) - Number(needs(b).flat().includes(a.n)));
  if (hash) ctx.out('Updating / installing...\n');
  let n = 0;
  await runTransaction(m, order, [], { repo: Object.fromEntries(order.map(spec => [spec.n, '@commandline'])), step: (kind, spec) => { if (kind !== 'add') return; n++; if (hash) ctx.out(bar(`   ${n}:${spec.n}-${noEpoch(spec.v)}`, Math.round(n / order.length * 100))); else if (on.has('v')) ctx.out(`${nvra(spec)}\n`); } });
  return 0;
}
programs({ rpm });
