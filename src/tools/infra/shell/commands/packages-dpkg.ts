// dpkg, dpkg-query, dpkg-deb and dpkg-reconfigure.
import type { Machine } from '../machine.ts';
import { globRegex } from '../expand.ts';
import { Input, PROGRAMS, programs, type Ctx } from '../shell.ts';
import { findPackage, packages, type Package } from '../state.ts';
import { byteLength, FsError, joinPath, ROOT, type Inode } from '../vfs.ts';
import { formatIn, ZONE_NAMES, zoneFile } from '../zone.ts';
import { catalog, changes as changed, compare, dependents, filesOf as allFiles, installed, isInstalled, isRoot, needs, settingsOf, specFrom, specOf, unsupported, work, type Archive, type Spec } from './packages-model.ts';
import { configure, dpkgInstall, dpkgRemove, fields, shown, type Change } from './packages-apt.ts';
import { debData, readDeb, specOfDeb, type Deb } from './packages-source.ts';

const HELP = "\nType dpkg --help for help about installing and deinstalling packages [*];\nUse 'apt' or 'aptitude' for user-friendly package management;\nType dpkg -Dhelp for a list of dpkg debug flag values;\nType dpkg --force-help for a list of forcing options;\nType dpkg-deb --help for help about manipulating *.deb files;\n\nOptions marked [*] produce a lot of output - pipe it through 'less' or 'more' !\n";
const wrong = (ctx: Ctx, text: string) => { ctx.err(`dpkg: error: ${text}\n${HELP}`); return 2; };
const query = (ctx: Ctx, text: string) => { ctx.err(`dpkg-query: error: ${text}\n\nUse --help for help about querying packages.\n`); return 2; };
const root = (ctx: Ctx) => { ctx.err('dpkg: error: requested operation requires superuser privilege\n'); return 2; };
const plain = (name: string) => name.replace(/:(amd64|all)$/, '');

// dpkg -l
function table(ctx: Ctx, words: string[]): Promise<number> | number {
  const { m } = ctx, w = work(m), rows: string[][] = [];
  const seen = new Set<string>(), all = packages(m).list.filter(entry => entry.installed || entry.config).map(entry => entry.name).sort(compare);
  let status = 0, missing = '';
  const row = (name: string) => {
    if (seen.has(name)) return;
    seen.add(name);
    const entry = findPackage(m, name), spec = specOf(m, name);
    if (entry && spec && (entry.installed || entry.config)) rows.push([`${w.held.includes(name) ? 'h' : entry.installed ? 'i' : 'r'}${w.half.includes(name) ? 'U' : entry.installed ? 'i' : 'c'} `, shown(spec), entry.version, entry.arch, entry.summary]);
    else rows.push(['un ', name, '<none>', '<none>', '(no description available)']);
  };
  if (!words.length) all.forEach(row);
  for (const word of words) {
    const glob = /[*?[]/.test(word), re = globRegex(plain(word));
    // Packages that something installed speaks of are known, though not installed.
    const spoken = glob ? [] : installed(m).some(entry => { const spec = specOf(m, entry.name); return spec && (spec.src === word || [spec.d, spec.pd, spec.r, spec.g].some(text => text?.split(/[,|]\s*/).some(one => one.trim().split(/[ (:]/)[0] === word))); }) ? [word] : [];
    const hits = [...new Set([...all.filter(name => re.test(name)), ...spoken])];
    if (!hits.length) { missing += `dpkg-query: no packages found matching ${word}\n`; status = 1; }
    hits.forEach(row);
  }
  if (!rows.length) { ctx.err(missing); return status; }
  rows.sort((a, b) => compare(a[1], b[1]));
  const width = [3, 14, 12, 12, 33].map((least, i) => i ? Math.max(least, ...rows.map(one => one[i].length)) : least);
  const lines = ['Desired=Unknown/Install/Remove/Purge/Hold', '| Status=Not/Inst/Conf-files/Unpacked/halF-conf/Half-inst/trig-aWait/Trig-pend', '|/ Err?=(none)/Reinst-required (Status,Err: uppercase=bad)',
    `||/ ${['Name', 'Version', 'Architecture'].map((title, i) => title.padEnd(width[i + 1])).join(' ')} Description`, `+++-${width.slice(1).map(n => '='.repeat(n)).join('-')}`,
    ...rows.map(([mark, ...cells]) => `${mark} ${cells.map((cell, i) => i === 3 ? cell : cell.padEnd(width[i + 1])).join(' ')}`)];
  const text = lines.map(line => `${line}\n`).join('');
  // On a terminal it goes through the pager, which cuts long lines.
  const pager = ctx.sh.env('DPKG_PAGER') ?? ctx.sh.env('PAGER');
  if (!ctx.outTty || pager === 'cat') { ctx.out(text); ctx.err(missing); return status; }
  if (lines.length > 23 && PROGRAMS.has('less')) return Promise.resolve(PROGRAMS.get('less')!({ ...ctx, name: 'less', in: new Input(text) }, ['-S'])).then(() => { ctx.err(missing); return status; });
  const columns = ctx.sh.host.columns;
  ctx.out(lines.map(line => line.length > columns ? `${line.slice(0, columns - 1)}>\n` : `${line}\n`).join(''));
  ctx.err(missing);
  return status;
}

// The directories on the way to each file, as the archive lists them.
export function withDirectories(paths: string[]): string[] {
  const out = new Set<string>();
  for (const path of paths) { const parts = path.split('/').slice(1); for (let i = 1; i <= parts.length; i++) out.add(`/${parts.slice(0, i).join('/')}`); }
  return [...out].sort((a, b) => { const x = a.split('/'), y = b.split('/'); for (let i = 0; ; i++) { if (x[i] === y[i]) { if (x[i] === undefined) return 0; continue; } return x[i] === undefined ? -1 : y[i] === undefined ? 1 : compare(x[i], y[i]); } });
}
function listFiles(ctx: Ctx, words: string[]): number {
  if (!words.length) return query(ctx, '--listfiles needs at least one package name argument');
  let status = 0;
  words.forEach((word, i) => {
    const entry = findPackage(ctx.m, plain(word));
    if (i) ctx.out('\n');
    if (!entry || !(entry.installed || entry.config)) { ctx.err(`dpkg-query: package '${word}' is not installed\nUse dpkg --contents (= dpkg-deb --contents) to list archive files contents.\n`); status = 1; return; }
    const spec = specOf(ctx.m, entry.name), paths = entry.installed ? entry.files : spec ? settingsOf(ctx.m, spec) : [];
    ctx.out(['/.', ...withDirectories(paths)].map(path => `${path}\n`).join(''));
  });
  return status;
}
function owner(ctx: Ctx, words: string[]): number {
  if (!words.length) return query(ctx, '--search needs at least one file name pattern argument');
  const { m } = ctx, here = installed(m).map(entry => ({ entry, spec: specOf(m, entry.name), paths: withDirectories(entry.files) }));
  let status = 0;
  for (const word of words) {
    const pattern = /[*?[]/.test(word) || word.startsWith('/') ? word : `*${word}*`, re = globRegex(pattern.length > 1 ? pattern.replace(/\/$/, '') : pattern), found = new Map<string, string[]>();
    const hits: [string, string][] = [];
    for (const { spec, entry, paths } of here) for (const path of paths) if (re.test(path)) { const name = spec ? shown(spec) : entry.name; hits.push([name, path]); found.set(path, [...found.get(path) ?? [], name]); }
    if (!hits.length) { ctx.err(`dpkg-query: no path found matching pattern ${word}\n`); status = 1; continue; }
    const told = new Set<string>();
    for (const [, path] of hits) if (!told.has(path)) { told.add(path); ctx.out(`${found.get(path)!.join(', ')}: ${path}\n`); }
  }
  return status;
}
const STATUS = (m: Machine, entry: Package) => `${entry.installed ? work(m).held.includes(entry.name) ? 'hold' : 'install' : 'deinstall'} ok ${work(m).half.includes(entry.name) ? 'unpacked' : entry.installed ? 'installed' : 'config-files'}`;
function record(m: Machine, spec: Spec, entry: Package): string {
  const own = work(m).own[spec.n], value = Object.fromEntries(fields({ ...spec, v: entry.version }));
  if (own) { const { Package: name, Version: version, Architecture: arch, Maintainer: by, Description: text, ...rest } = own.control; return `Package: ${name}\nStatus: ${STATUS(m, entry)}\n${rest.Priority ? `Priority: ${rest.Priority}\n` : ''}${rest.Section ? `Section: ${rest.Section}\n` : ''}${by ? `Maintainer: ${by}\n` : ''}Architecture: ${arch}\nVersion: ${version}\n${rest.Depends ? `Depends: ${rest.Depends}\n` : ''}Description: ${text}\n`; }
  const settings = settingsOf(m, spec), section = spec.s?.replace(/^\w+\//, (all: string) => all.startsWith('universe') ? '' : all);
  const line = (key: string, text?: string) => text ? `${key}: ${text}\n` : '';
  return `Package: ${spec.n}\n${spec.ess ? 'Essential: yes\n' : ''}Status: ${STATUS(m, entry)}\n${line('Priority', spec.pr ?? 'optional')}${line('Section', section)}${line('Installed-Size', String(spec.k))}${line('Maintainer', value.Maintainer)}${line('Architecture', spec.a ?? 'amd64')}${spec.same ? 'Multi-Arch: same\n' : ''}${line('Source', spec.src)}${line('Version', entry.version)}${line('Depends', spec.d)}${line('Pre-Depends', spec.pd)}${line('Recommends', spec.r)}${line('Suggests', spec.g)}${settings.length ? `Conffiles:\n${settings.map(path => ` ${path} ${(work(m).shipped[path]?.split(' ')[1] ?? '0').padStart(8, '0').repeat(4)}\n`).join('')}` : ''}Description: ${spec.t}\n${line('Homepage', spec.h)}`;
}
function status(ctx: Ctx, words: string[]): number {
  const { m } = ctx;
  let code = 0;
  const names = words.length ? words : installed(m).map(entry => entry.name);
  names.forEach((word, i) => {
    const entry = findPackage(m, plain(word)), spec = entry && specOf(m, entry.name);
    if (i) ctx.out('\n');
    if (!entry || !spec || !(entry.installed || entry.config)) { ctx.err(`dpkg-query: package '${word}' is not installed and no information is available\nUse dpkg --info (= dpkg-deb --info) to examine archive files.\n`); code = 1; return; }
    ctx.out(record(m, spec, entry));
  });
  return code;
}
function show(ctx: Ctx, words: string[], format: string): number {
  const { m } = ctx, all = packages(m).list.filter(entry => entry.installed || entry.config).sort((a, b) => compare(a.name, b.name));
  let code = 0;
  const line = (entry: Package) => {
    const spec = specOf(m, entry.name), named: Record<string, string> = Object.fromEntries((spec ? fields(spec) : []).map(([key, value]) => [key.toLowerCase(), value ?? '']));
    const value: Record<string, string> = { ...named, version: entry.version, architecture: entry.arch, 'installed-size': String(spec?.k ?? 0), status: STATUS(m, entry), 'db:status-status': STATUS(m, entry).split(' ')[2], 'db:status-abbrev': `${entry.installed ? 'i' : 'r'}${entry.installed ? 'i' : 'c'} `, 'binary:package': spec ? shown(spec) : entry.name, 'binary:summary': entry.summary, description: entry.summary, essential: spec?.ess ? 'yes' : 'no' };
    return format.replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\$\{([\w:-]+)(?:;(-?\d+))?\}/g, (_, key: string, width?: string) => { const text = value[key.toLowerCase()] ?? ''; return !width ? text : Number(width) < 0 ? text.padEnd(-Number(width)) : text.padStart(Number(width)); });
  };
  if (!words.length) { for (const entry of all) ctx.out(line(entry)); return 0; }
  const hits: Package[] = [];
  for (const word of words) { const re = globRegex(plain(word)), found = all.filter(entry => re.test(entry.name)); if (!found.length) { ctx.err(`dpkg-query: no packages found matching ${word}\n`); code = 1; } hits.push(...found); }
  for (const entry of [...new Set(hits)].sort((a, b) => compare(a.name, b.name))) ctx.out(line(entry));
  return code;
}
function selections(ctx: Ctx, words: string[]): number {
  const { m } = ctx, res = words.map(word => globRegex(word));
  let some = false;
  for (const entry of packages(m).list.filter(one => one.installed || one.config).sort((a, b) => compare(a.name, b.name))) {
    if (res.length && !res.some(re => re.test(entry.name))) continue;
    const spec = specOf(m, entry.name), name = spec ? shown(spec) : entry.name;
    some = true;
    ctx.out(`${name}${'\t'.repeat(Math.max(1, 6 - Math.floor(name.length / 8)))}${work(m).held.includes(entry.name) ? 'hold' : entry.installed ? 'install' : 'deinstall'}\n`);
  }
  if (!some) for (const word of words) ctx.err(`dpkg: no packages found matching ${word}\n`);
  return 0;
}
function verify(ctx: Ctx, words: string[]): number {
  const { m } = ctx;
  let code = 0;
  for (const word of words) if (!isInstalled(m, plain(word))) { ctx.err(`dpkg: package '${word}' is not installed\n`); return 1; }
  for (const entry of words.length ? words.map(word => findPackage(m, plain(word))!) : installed(m)) {
    const spec = specOf(m, entry.name), settings = new Set(spec ? settingsOf(m, spec) : []);
    for (const path of entry.files) {
      const mark = changed(m, path);
      if (mark === 'missing') { ctx.out(`missing   ${settings.has(path) ? 'c' : ' '} ${path}\n`); code = 1; } else if (mark.includes('5')) { ctx.out(`??5?????? ${settings.has(path) ? 'c' : ' '} ${path}\n`); code = 1; }
    }
  }
  return code;
}

// dpkg -i
async function install(ctx: Ctx, words: string[], unpackOnly = false): Promise<number> {
  const { m } = ctx, option = unpackOnly ? '--unpack' : '--install';
  if (!isRoot(ctx)) return root(ctx);
  if (!words.length) return wrong(ctx, `${option} needs at least one package archive file argument`);
  const plan: Change[] = [], failed: string[] = [];
  for (const word of words) {
    let text: string;
    try { text = m.fs.read(word, ctx.sh.cred, ctx.sh.cwd); } catch (error) { if (error instanceof FsError && error.code === 'ENOENT') { ctx.err(`dpkg: error: cannot access archive '${word}': No such file or directory\n`); return 2; } ctx.err(`dpkg: error processing archive ${word} (${option}):\n cannot access archive: ${(error as Error).message}\n`); failed.push(word); continue; }
    const deb = readDeb(text);
    if (!deb) { ctx.err(`dpkg-deb: error: '${word}' is not a Debian format archive\ndpkg: error processing archive ${word} (${option}):\n dpkg-deb --control subprocess returned error exit status 2\n`); failed.push(word); continue; }
    const spec = specOfDeb(m, deb) ?? specFrom(deb), entry = findPackage(m, spec.n), here = entry?.installed;
    plan.push({ spec, auto: entry?.auto ?? false, kind: here ? spec.v === catalog(m).get(spec.n)?.o && entry.version !== spec.v ? 'downgrade' : 'upgrade' : 'new', from: here ? entry.version : undefined, file: { path: word, own: deb.catalog ? undefined : deb } });
  }
  if (plan.length) {
    await dpkgInstall(ctx, plan, new Set(plan.map(one => one.spec.n)), { apt: false, tell: list => { for (const name of list) { ctx.err(problems(m, name)); ctx.err(`dpkg: error processing package ${name} (${option}):\n dependency problems - leaving unconfigured\n`); failed.push(name); } } });
  }
  if (failed.length) { ctx.err(`Errors were encountered while processing:\n${failed.map(name => ` ${name}\n`).join('')}`); return 1; }
  return 0;
}
function problems(m: Machine, name: string): string {
  const spec = specOf(m, name)!, own = work(m).own[name];
  const text = (group: string[]) => `${spec.pd ?? ''}, ${spec.d ?? ''}`.split(/,\s*/).find(one => one.split(/[ (|]/)[0] === group[0]) ?? group.join(' | ');
  return `dpkg: dependency problems prevent configuration of ${shown(spec)}:\n${needs(spec).filter(group => !group.some(one => isInstalled(m, one)) && (own || group.some(one => catalog(m).has(one)))).map(group => ` ${shown(spec)} depends on ${text(group)}; however:\n${group.map(one => `  Package ${one} is not installed.\n`).join('')}`).join('')}\n`;
}
async function remove(ctx: Ctx, words: string[], purge: boolean, force: boolean): Promise<number> {
  const { m } = ctx, option = purge ? '--purge' : '--remove';
  if (!words.length) return wrong(ctx, `${option} (without --pending) needs at least one package name argument`);
  if (!isRoot(ctx)) return root(ctx);
  const names: string[] = [], failed: string[] = [];
  for (const word of words) {
    const name = plain(word), entry = findPackage(m, name);
    if (entry?.installed || (purge && entry?.config)) names.push(name);
    else if (entry?.config) ctx.err(`dpkg: warning: ignoring request to remove ${name}, only the config\n files of which are on the system; use --purge to remove them too\n`);
    else ctx.err(`dpkg: warning: ignoring request to remove ${name} which isn't installed\n`);
  }
  for (const name of [...names]) {
    const spec = specOf(m, name);
    if (!spec) continue;
    if (spec.ess && !force) { ctx.err(`dpkg: error processing package ${shown(spec)} (${option}):\n this is an essential package; it should not be removed\n`); failed.push(shown(spec)); names.splice(names.indexOf(name), 1); continue; }
    const users = force || !isInstalled(m, name) ? [] : dependents(m, new Set(names)).filter(other => needs(specOf(m, other)!).some(group => group.includes(name)));
    if (!users.length) continue;
    ctx.err(`dpkg: dependency problems prevent removal of ${shown(spec)}:\n${users.sort((a, b) => compare(b, a)).map(other => { const one = specOf(m, other)!; return ` ${shown(one)} depends on ${`${one.pd ?? ''}, ${one.d ?? ''}`.split(/,\s*/).find(text => text.split(/\s*\|\s*/).some(part => part.split(/[ (:]/)[0] === name))}.\n`; }).join('')}\ndpkg: error processing package ${shown(spec)} (${option}):\n dependency problems - not removing\n`);
    failed.push(shown(spec)); names.splice(names.indexOf(name), 1);
  }
  if (names.length) await dpkgRemove(ctx, names, new Set(purge ? names : []));
  if (failed.length) { ctx.err(`Errors were encountered while processing:\n${failed.map(name => ` ${name}\n`).join('')}`); return 1; }
  return 0;
}
async function setUpAll(ctx: Ctx, words: string[], all: boolean): Promise<number> {
  const { m } = ctx, w = work(m);
  if (!all && !words.length) return wrong(ctx, '--configure needs at least one package name argument');
  if (!isRoot(ctx)) return root(ctx);
  const failed: string[] = [];
  for (const word of words) {
    const name = plain(word);
    if (!isInstalled(m, name)) { ctx.err(`dpkg: error processing package ${word} (--configure):\n no package named '${word}' is installed, cannot configure\n`); failed.push(word); } else if (!w.half.includes(name)) { ctx.err(`dpkg: error processing package ${word} (--configure):\n package ${word} is already installed and configured\n`); failed.push(word); }
  }
  if (all || failed.length < words.length) for (const name of await configure(ctx)) { ctx.err(`${problems(m, name)}dpkg: error processing package ${name} (--configure):\n dependency problems - leaving unconfigured\n`); failed.push(name); }
  if (failed.length) { ctx.err(`Errors were encountered while processing:\n${failed.map(name => ` ${name}\n`).join('')}`); return 1; }
  return 0;
}
function audit(ctx: Ctx): number {
  const { half } = work(ctx.m);
  if (half.length) ctx.out(`The following packages have been unpacked but not yet configured.\nThey must be configured using dpkg --configure or the configure\nmenu option in dselect for them to work:\n${half.map(name => ` ${name.padEnd(20)} ${specOf(ctx.m, name)?.t ?? ''}\n`).join('')}\n`);
  return 0;
}
// Which of two versions is the newer, as dpkg compares them: -1, 0, 1.
export function compareVersions(a: string, b: string): number {
  const cut = (text: string) => { const [, epoch = '0', rest = ''] = /^(?:(\d+):)?(.*)$/.exec(text)!; const at = rest.lastIndexOf('-'); return [epoch, at < 0 ? rest : rest.slice(0, at), at < 0 ? '' : rest.slice(at + 1)]; };
  const weight = (c: string | undefined) => c === undefined || /\d/.test(c) ? 0 : c === '~' ? -1 : /[a-z]/i.test(c) ? c.charCodeAt(0) : c.charCodeAt(0) + 256;
  const part = (x: string, y: string): number => {
    let i = 0, j = 0;
    while (i < x.length || j < y.length) {
      while ((i < x.length && !/\d/.test(x[i])) || (j < y.length && !/\d/.test(y[j]))) { const d = weight(x[i]) - weight(y[j]); if (d) return Math.sign(d); i++; j++; }
      const p = /^\d*/.exec(x.slice(i))![0], q = /^\d*/.exec(y.slice(j))![0], d = Number(p || 0) - Number(q || 0);
      if (d) return Math.sign(d);
      i += p.length; j += q.length;
    }
    return 0;
  };
  const p = cut(a), q = cut(b);
  return Math.sign(Number(p[0]) - Number(q[0])) || part(p[1], q[1]) || part(p[2], q[2]);
}

const LONG: Record<string, string> = { '--list': '-l', '--listfiles': '-L', '--search': '-S', '--status': '-s', '--install': '-i', '--remove': '-r', '--purge': '-P', '--contents': '-c', '--info': '-I', '--show': '-W', '--verify': '-V', '--audit': '-C', '--print-avail': '-p' };
async function dpkg(ctx: Ctx, args: string[]): Promise<number> {
  const force = args.some(arg => arg.startsWith('--force')), rest = args.filter(arg => !arg.startsWith('--force') && !/^--no-pager$/.test(arg));
  let action = '';
  const words: string[] = [];
  for (const raw of rest) {
    if (!raw.startsWith('-') || raw === '-') { words.push(raw); continue; }
    const arg = LONG[raw] ?? raw;
    if (arg === '-a' || arg === '--pending') { words.push('-a'); continue; }
    if (['-l', '-L', '-S', '-s', '-i', '-r', '-P', '-c', '-I', '-W', '-V', '-C', '-p', '-x', '--configure', '--get-selections', '--set-selections', '--unpack', '--print-architecture', '--compare-versions', '--version', '--help', '-b', '--build', '--print-foreign-architectures'].includes(arg)) { if (action) return wrong(ctx, `conflicting actions ${raw} and ${action}`); action = arg; continue; }
    if (['--set-selections', '--clear-selections', '--add-architecture', '--remove-architecture', '-R', '--recursive', '--root', '--dry-run', '--no-act', '--simulate', '-E', '-G', '-O', '-B', '--field', '-f', '-X', '--ctrl-tarfile', '--fsys-tarfile', '--merge-avail', '--update-avail', '--forget-old-unavail', '--triggers-only', '--assert-support-predepends'].includes(arg)) return unsupported(ctx, raw);
    return wrong(ctx, `unknown option ${raw}`);
  }
  const all = words.includes('-a'), names = words.filter(word => word !== '-a');
  switch (action) {
    case '': return wrong(ctx, 'need an action option');
    case '-l': return table(ctx, names);
    case '-L': return listFiles(ctx, names);
    case '-S': return owner(ctx, names);
    case '-s': case '-p': return status(ctx, names);
    case '-W': return show(ctx, names, '${binary:Package}\t${Version}\n');
    case '-i': return install(ctx, names);
    case '--unpack': return install(ctx, names, true);
    case '-r': return remove(ctx, names, false, force);
    case '-P': return remove(ctx, names, true, force);
    case '--configure': return setUpAll(ctx, names, all);
    case '-c': case '-I': case '-x': case '-b': case '--build': return archive(ctx, [action, ...names]);
    case '-V': return verify(ctx, names);
    case '-C': return audit(ctx);
    case '--get-selections': return selections(ctx, names);
    case '--set-selections': {
      if (!isRoot(ctx)) return root(ctx);
      const w = work(ctx.m);
      for (const [name, state] of (await ctx.in.all()).split('\n').map(line => line.trim().split(/\s+/))) if (name) { w.held = w.held.filter(one => one !== name); if (state === 'hold') w.held.push(name); }
      return 0;
    }
    case '--print-architecture': ctx.out('amd64\n'); return 0;
    case '--print-foreign-architectures': return 0;
    case '--compare-versions': {
      const [a, op, b] = names, d = compareVersions(a ?? '', b ?? ''), yes: Record<string, boolean> = { lt: d < 0, le: d <= 0, eq: d === 0, ne: d !== 0, ge: d >= 0, gt: d > 0, '<<': d < 0, '<=': d <= 0, '=': d === 0, '>=': d >= 0, '>>': d > 0 };
      if (b === undefined) return wrong(ctx, '--compare-versions takes three arguments: <version> <relation> <version>');
      return yes[op] === undefined ? wrong(ctx, '--compare-versions bad relation') : yes[op] ? 0 : 1;
    }
    case '--version': ctx.out("Debian 'dpkg' package management program version 1.22.6 (amd64).\nThis is free software; see the GNU General Public License version 2 or\nlater for copying conditions. There is NO warranty.\n"); return 0;
  }
  ctx.out('Usage: dpkg [<option>...] <command>\n\nCommands:\n  -i|--install       <.deb file name>...\n  --unpack           <.deb file name>...\n  --configure        <package>... | -a|--pending\n  -r|--remove        <package>...\n  -P|--purge         <package>...\n  -V|--verify [<package>...]       Verify the integrity of package(s).\n  --get-selections [<pattern>...]  Get list of selections to stdout.\n  -s|--status [<package>...]       Display package status details.\n  -L|--listfiles <package>...      List files \'owned\' by package(s).\n  -l|--list [<pattern>...]         List packages concisely.\n  -S|--search <pattern>...         Find package(s) owning file(s).\n  -C|--audit [<package>...]        Check for broken package(s).\n  --print-architecture             Print dpkg architecture.\n  --compare-versions <a> <op> <b>  Compare version numbers - see below.\n（練習用に短くしてあります）\n');
  return 0;
}
function dpkgQuery(ctx: Ctx, args: string[]): Promise<number> | number {
  let action = '', format = '${binary:Package}\t${Version}\n';
  const words: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '-f') { format = args[++i] ?? ''; continue; }
    if (/^(-f=?|--showformat=)./.test(arg)) { format = arg.replace(/^(-f=?|--showformat=)/, ''); continue; }
    if (arg.startsWith('-') && !arg.startsWith('--') && arg.length > 2) return unsupported(ctx, arg);
    if (arg.startsWith('-')) action = LONG[arg] ?? arg; else words.push(arg);
  }
  switch (action) {
    case '-l': return table(ctx, words);
    case '-L': return listFiles(ctx, words);
    case '-S': return owner(ctx, words);
    case '-s': return status(ctx, words);
    case '-W': return show(ctx, words, format);
    case '': return query(ctx, 'need an action option');
  }
  return unsupported(ctx, action);
}

// dpkg-deb: makes and opens archives.
const modeText = (node: { mode: number; dir?: boolean; link?: boolean }) => `${node.dir ? 'd' : node.link ? 'l' : '-'}${[6, 3, 0].map(shift => { const n = (node.mode >> shift) & 7; return `${n & 4 ? 'r' : '-'}${n & 2 ? 'w' : '-'}${n & 1 ? 'x' : '-'}`; }).join('')}`;
function pathsIn(m: Machine, deb: Deb): Archive['files'] {
  if (!deb.catalog) return deb.files;
  const spec = specOfDeb(m, deb)!, files = [...new Set([...withDirectories((spec ? allFiles(m, spec) : []))])];
  const real = new Set(allFiles(m, spec));
  return files.map(path => ({ path, dir: !real.has(path), mode: !real.has(path) || /\/s?bin\/|\/games\//.test(path) ? 0o755 : 0o644, data: ' '.repeat(/\/s?bin\/|\/games\//.test(path) ? 1000 : 100) }));
}
function open(ctx: Ctx, name: string): { deb: Deb; node: Inode } | number {
  let node: Inode;
  try { ctx.m.fs.read(name, ctx.sh.cred, ctx.sh.cwd); node = ctx.m.fs.has(name, ctx.sh.cred, ctx.sh.cwd)!; } catch (error) { ctx.err(`dpkg-deb: error: failed to read archive '${name}': ${(error as Error).message}\n`); return 2; }
  const deb = readDeb(node.data);
  if (!deb) { ctx.err(`dpkg-deb: error: '${name}' is not a Debian format archive\n`); return 2; }
  return { deb, node };
}
function archive(ctx: Ctx, args: string[]): number {
  const { m, sh } = ctx, words = args.filter(arg => !arg.startsWith('-')), action = args.find(arg => arg.startsWith('-') && !['--root-owner-group', '-Zxz', '-Zgzip', '-Zzstd', '--nocheck'].includes(arg));
  switch (LONG[action ?? ''] ?? action) {
    case undefined: ctx.err('dpkg-deb: error: need an action option\n\nType dpkg-deb --help for help about manipulating *.deb files;\nType dpkg --help for help about installing and deinstalling packages.\n'); return 2;
    case '-c': {
      const got = open(ctx, words[0] ?? '');
      if (typeof got === 'number') return got;
      const when = formatIn('Asia/Tokyo', got.node.mtime, '%Y-%m-%d %H:%M'), list = [{ path: '', mode: 0o755, data: '', dir: true }, ...pathsIn(m, got.deb)];
      for (const file of list) ctx.out(`${modeText({ ...file, link: file.target !== undefined })} root/root ${String(file.dir || file.target !== undefined ? 0 : byteLength(file.data)).padStart(9)} ${when} .${file.path}${file.dir ? '/' : ''}${file.target !== undefined ? ` -> ${file.target}` : ''}\n`);
      return 0;
    }
    case '-I': {
      const got = open(ctx, words[0] ?? '');
      if (typeof got === 'number') return got;
      const spec = specOfDeb(m, got.deb), text = spec ? `Package: ${spec.n}\nVersion: ${spec.v}\nArchitecture: ${spec.a ?? 'amd64'}\nMaintainer: Ubuntu Developers <ubuntu-devel-discuss@lists.ubuntu.com>\nInstalled-Size: ${spec.k}\n${spec.d ? `Depends: ${spec.d}\n` : ''}Section: ${spec.s?.replace('universe/', '')}\nPriority: ${spec.pr ?? 'optional'}\n${spec.h ? `Homepage: ${spec.h}\n` : ''}Description: ${spec.t}\n` : Object.entries(got.deb.control).map(([key, value]) => `${key}: ${value}\n`).join('');
      ctx.out(` new Debian package, version 2.0.\n size ${m.fs.sizeOf(got.node)} bytes: control archive=${byteLength(text) + 60} bytes.\n${String(byteLength(text)).padStart(8)} bytes, ${String(text.split('\n').length - 1).padStart(5)} lines      control\n${Object.entries(got.deb.scripts).map(([name, body]) => `${String(byteLength(body)).padStart(8)} bytes, ${String(body.split('\n').length - 1).padStart(5)} lines   *  ${name.padEnd(16)}     #!/bin/sh\n`).join('')}${text.trimEnd().split('\n').map(line => ` ${line}\n`).join('')}`);
      return 0;
    }
    case '-f': case '--field': {
      const got = open(ctx, words[0] ?? '');
      if (typeof got === 'number') return got;
      const spec = specOfDeb(m, got.deb), all: [string, string | undefined][] = spec ? fields(spec) : Object.entries(got.deb.control);
      const pick = words.slice(1);
      for (const [key, value] of all) if (value && (!pick.length || pick.some(one => one.toLowerCase() === key.toLowerCase()))) ctx.out(pick.length === 1 ? `${value}\n` : `${key}: ${value}\n`);
      return 0;
    }
    case '-x': case '--extract': case '-R': case '--raw-extract': {
      const got = open(ctx, words[0] ?? '');
      if (typeof got === 'number') return got;
      if (!words[1]) { ctx.err('dpkg-deb: error: --extract needs a target directory.\nPerhaps you should be using dpkg --install ?\n\nType dpkg-deb --help for help about manipulating *.deb files;\nType dpkg --help for help about installing and deinstalling packages.\n'); return 2; }
      const to = sh.path(words[1]);
      m.fs.mkdirp(to, 0o755, sh.cred);
      for (const file of pathsIn(m, got.deb)) { const at = `${to}${file.path}`; if (file.dir) m.fs.mkdirp(at, 0o755, sh.cred); else { m.fs.mkdirp(at.slice(0, at.lastIndexOf('/')), 0o755, sh.cred); if (file.target !== undefined) m.fs.symlink(file.target, at, sh.cred); else m.fs.write(at, file.data, sh.cred).mode = file.mode; } }
      return 0;
    }
    case '-b': case '--build': return build(ctx, words);
    case '--version': ctx.out("Debian 'dpkg-deb' package archive backend version 1.22.6 (amd64).\n"); return 0;
  }
  return unsupported(ctx, action!);
}
function build(ctx: Ctx, words: string[]): number {
  const { m, sh } = ctx, [dir, to] = words;
  if (!dir) { ctx.err('dpkg-deb: error: --build needs a <directory> argument\n\nType dpkg-deb --help for help about manipulating *.deb files;\nType dpkg --help for help about installing and deinstalling packages.\n'); return 2; }
  const base = dir.replace(/\/+$/, ''), meta = `${base}/DEBIAN`, node = m.fs.has(meta, sh.cred, sh.cwd);
  let text: string;
  if (node && ((node.mode & 0o777) < 0o755 || (node.mode & 0o022) === 0o022)) { ctx.err(`dpkg-deb: error: control directory has bad permissions ${(node.mode & 0o777).toString(8)} (must be >=0755 and <=0775)\n`); return 2; }
  try { text = m.fs.read(`${meta}/control`, sh.cred, sh.cwd); } catch (error) { ctx.err(`dpkg-deb: error: failed to open package info file '${base}/DEBIAN/control' for reading: ${(error as Error).message}\n`); return 2; }
  const control: Record<string, string> = {};
  let key = '';
  for (const line of text.split('\n')) { const hit = /^([\w-]+):\s*(.*)$/.exec(line); if (hit) control[key = hit[1]] = hit[2]; else if (/^\s/.test(line) && key) control[key] += `\n${line}`; }
  const count = text.replace(/\n$/, '').split('\n').length + 1, near = `parsing file '${base}/DEBIAN/control' near line ${count} package '${control.Package ?? ''}':`;
  for (const name of ['Description', 'Maintainer']) if (!control[name]) ctx.err(`dpkg-deb: warning: ${near}\n missing '${name}' field\n`);
  for (const name of ['Package', 'Version', 'Architecture']) if (!control[name]) { ctx.err(`dpkg-deb: error: ${near}\n missing '${name}' field\n`); return 2; }
  if (/[^a-z0-9+.-]/.test(control.Package) || control.Package.length < 2) { ctx.err(`dpkg-deb: error: package name has characters that aren't lowercase alphanums or '-+.'\n`); return 2; }
  const files: Archive['files'] = [], scripts: Record<string, string> = {}, top = sh.path(base);
  const walk = (path: string) => { const at = m.fs.has(`${top}${path}`, sh.cred)!; for (const name of m.fs.list(at)) { const full = joinPath(path || '/', name); if (full === '/DEBIAN') continue; const child = m.fs.has(`${top}${full}`, sh.cred, '/', false)!; files.push({ path: full, mode: child.mode, data: child.type === 'f' ? m.fs.text(child) : '', ...(child.type === 'l' && { target: child.target }), ...(child.type === 'd' && { dir: true }) }); if (child.type === 'd') walk(full); } };
  walk('');
  for (const name of ['preinst', 'postinst', 'prerm', 'postrm']) {
    const script = m.fs.has(`${meta}/${name}`, sh.cred, sh.cwd);
    if (!script) continue;
    if ((script.mode & 0o111) !== 0o111) { ctx.err(`dpkg-deb: error: maintainer script '${name}' has bad permissions ${(script.mode & 0o777).toString(8)} (must be >=0555 and <=0775)\n`); return 2; }
    scripts[name] = m.fs.text(script);
  }
  const target = to && m.fs.has(to, sh.cred, sh.cwd)?.type === 'd' ? `${to}/${control.Package}_${control.Version.replace(/^\d+:/, '')}_${control.Architecture}.deb` : to ?? `${base}.deb`;
  ctx.out(`dpkg-deb: building package '${control.Package}' in '${target}'.\n`);
  const made = m.fs.write(target, debData({ control, files, scripts }), sh.cred, sh.cwd);
  made.size = 400 + Math.round(files.reduce((n, file) => n + byteLength(file.data), 0) * 0.5) + byteLength(text);
  return 0;
}

// dpkg-reconfigure: tzdata asks for the time zone, in plain text.
const AREAS = ['Africa', 'America', 'Antarctica', 'Arctic', 'Asia', 'Atlantic', 'Australia', 'Europe', 'Indian', 'Pacific', 'Etc', 'Legacy'];
function menu(items: string[], columns: number): string {
  const cells = items.map((item, i) => `${i + 1}. ${item}`), digits = String(items.length).length;
  const padded = cells.map((cell, i) => `${' '.repeat(digits - String(i + 1).length)}${cell}`);
  for (let rows = 1; ; rows++) {
    const cols: string[][] = [];
    for (let i = 0; i < padded.length; i += rows) cols.push(padded.slice(i, i + rows));
    const widths = cols.map(col => Math.max(...col.map(cell => cell.length)) + 2);
    if (2 + widths.reduce((a, b) => a + b, 0) - 2 < columns || rows >= padded.length) return Array.from({ length: rows }, (_, r) => `  ${cols.map((col, c) => (col[r] ?? '').padEnd(widths[c])).join('').trimEnd()}\n`).join('');
  }
}
async function reconfigure(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx, words: string[] = [];
  let silent = ctx.sh.env('DEBIAN_FRONTEND') === 'noninteractive';
  for (let i = 0; i < args.length; i++) { const arg = args[i]; if (arg === '-f' || arg === '-p') { if (args[++i] === 'noninteractive') silent = true; } else if (arg === '-fnoninteractive' || arg === '--frontend=noninteractive') silent = true; else if (arg.startsWith('-') && !/^(-u|--unseen-only|--force|--priority=.*|--frontend=.*|-plow|-f\w+)$/.test(arg)) return unsupported(ctx, arg); else if (!arg.startsWith('-')) words.push(arg); }
  if (!isRoot(ctx)) { ctx.err('/usr/sbin/dpkg-reconfigure must be run as root\n'); return 1; }
  if (!words.length) { ctx.err('/usr/sbin/dpkg-reconfigure: please specify a package to reconfigure\n'); return 1; }
  for (const word of words) {
    if (!isInstalled(m, word)) { ctx.err(`/usr/sbin/dpkg-reconfigure: package '${word}' is not installed and no information is available\n`); return 1; }
    if (word !== 'tzdata') { if (word === 'openssh-server') ctx.out("rescue-ssh.target is a disabled or a static unit not running, not starting it.\n"); continue; }
    let zone = m.text('/etc/timezone').trim() || 'Etc/UTC';
    if (!silent) {
      ctx.out('Configuring tzdata\n------------------\n\nPlease select the geographic area in which you live. Subsequent configuration\nquestions will narrow this down by presenting a list of cities, representing\nthe time zones in which they are located.\n\n');
      const [area0, ...city0] = zone.split('/');
      const pick = async (question: string, items: string[], now: string): Promise<string | null> => {
        const at = items.indexOf(now);
        ctx.out(menu(items, ctx.sh.host.columns));
        for (;;) {
          const prompt = `${question}${at >= 0 ? `[${at + 1}] ` : ''}`, answer = ctx.in.tty ? await ctx.sh.host.ask(prompt) : (ctx.out(prompt), await ctx.in.readLine());
          if (answer === null) return null;
          const text = answer.trim(), found = text === '' ? now : /^\d+$/.test(text) ? items[Number(text) - 1] : items.find(item => item.toLowerCase() === text.toLowerCase()) ?? items.find(item => item.toLowerCase().startsWith(text.toLowerCase()));
          if (found && items.includes(found)) return found;
        }
      };
      const area = await pick('Geographic area: ', AREAS, area0);
      if (area === null) return 1;
      ctx.out('\nPlease select the city or region corresponding to your time zone.\n\n');
      const cities = [...new Set(area === 'Etc' ? ['GMT', 'UTC'] : area === 'Legacy' ? ['GB', 'Japan', 'UTC'] : ZONE_NAMES.filter(name => name.startsWith(`${area}/`)).map(name => name.slice(area.length + 1)))].sort(compare);
      const city = await pick('Time zone: ', cities.length ? cities : ['UTC'], city0.join('/'));
      if (city === null) return 1;
      zone = area === 'Legacy' ? city === 'Japan' ? 'Asia/Tokyo' : 'Etc/UTC' : `${area}/${city}`;
      if (!m.fs.has(`/usr/share/zoneinfo/${zone}`)) m.put(`/usr/share/zoneinfo/${zone}`, zoneFile(zone));
      if (m.fs.has('/etc/localtime', ROOT, '/', false)) m.fs.unlink('/etc/localtime', ROOT);
      m.fs.symlink(`/usr/share/zoneinfo/${zone}`, '/etc/localtime', ROOT);
      m.put('/etc/timezone', `${zone}\n`);
    }
    ctx.out(`\nCurrent default time zone: '${zone}'\nLocal time is now:      ${formatIn(zone, m.now(), '%a %b %e %H:%M:%S %Z %Y')}.\nUniversal Time is now:  ${formatIn('Etc/UTC', m.now(), '%a %b %e %H:%M:%S %Z %Y')}.\n\n`);
  }
  return 0;
}

programs({ dpkg, 'dpkg-query': dpkgQuery, 'dpkg-deb': archive, 'dpkg-reconfigure': reconfigure });
