// apt, apt-get, apt-cache, apt-mark, apt-file and add-apt-repository.
import type { Machine } from '../machine.ts';
import { globRegex } from '../expand.ts';
import { toRegex } from '../regex.ts';
import { programs, type Ctx } from '../shell.ts';
import { findPackage, packages } from '../state.ts';
import { ROOT } from '../vfs.ts';
import { catalog, choices, columnsOf, compare, dependents, dropTree, effectOf, filesOf, installed, isInstalled, isRoot, leftovers, needs, rank, removePackage, setUp, specFrom, specOf, unpackPackage, unsupported, work, wrapped, writeFiles, type Archive, type Spec } from './packages-model.ts';
import { atVersion, candidate, debName, debOf, hostOf, known, listName, offers, placeOf, poolPath, readDeb, saveDeb, shelf, sources, unreachable, type Offer, type Source } from './packages-source.ts';

const PLAIN = '\nWARNING: apt does not have a stable CLI interface. Use with caution in scripts.\n\n';
// Sizes as apt writes them: 47.4 kB, 1604 kB, 26.2 MB.
export function sized(bytes: number): string {
  let n = bytes;
  for (const unit of ['', 'k', 'M', 'G', 'T']) { if (n < 100 && unit) return `${n.toFixed(1)} ${unit}B`; if (n < 10000) return `${Math.round(n)} ${unit}B`; n /= 1000; }
  return `${bytes} B`;
}
export const shown = (spec: Spec) => spec.same ? `${spec.n}:amd64` : spec.n;
const pause = (ctx: Ctx, seconds: number) => ctx.sh.wait(seconds);
const plural = (n: number, one: string, many: string) => n === 1 ? one : many;
// The number of files dpkg has in its database.
export const counted = (m: Machine) => 71402 + installed(m).reduce((n, entry) => n + entry.files.length, 0);
export const reading = (m: Machine) => `(Reading database ... ${counted(m)} files and directories currently installed.)\n`;

interface Options { yes: boolean; no: boolean; quiet: number; simulate: boolean; recommends: boolean; purge: boolean; reinstall: boolean; downgrade: boolean; held: boolean; upgradeOnly: boolean; fix: boolean; download: boolean; auto: boolean; installed: boolean; upgradable: boolean; all: boolean; names: boolean }
const FLAGS: Record<string, (o: Options) => void> = {
  '-y': o => { o.yes = true; }, '--yes': o => { o.yes = true; }, '--assume-yes': o => { o.yes = true; }, '--assume-no': o => { o.no = true; }, '-q': o => { o.quiet++; }, '--quiet': o => { o.quiet++; }, '-qq': o => { o.quiet = 2; o.yes = true; },
  '-s': o => { o.simulate = true; }, '--simulate': o => { o.simulate = true; }, '--dry-run': o => { o.simulate = true; }, '--just-print': o => { o.simulate = true; }, '--no-act': o => { o.simulate = true; },
  '--no-install-recommends': o => { o.recommends = false; }, '--install-recommends': o => { o.recommends = true; }, '--purge': o => { o.purge = true; }, '--reinstall': o => { o.reinstall = true; }, '--allow-downgrades': o => { o.downgrade = true; }, '--allow-change-held-packages': o => { o.held = true; },
  '--only-upgrade': o => { o.upgradeOnly = true; }, '-f': o => { o.fix = true; }, '--fix-broken': o => { o.fix = true; }, '-d': o => { o.download = true; }, '--download-only': o => { o.download = true; }, '--auto-remove': o => { o.auto = true; }, '--autoremove': o => { o.auto = true; },
  '--installed': o => { o.installed = true; }, '--upgradable': o => { o.upgradable = true; }, '--upgradeable': o => { o.upgradable = true; }, '-a': o => { o.all = true; }, '--all-versions': o => { o.all = true; }, '-n': o => { o.names = true; }, '--names-only': o => { o.names = true; },
  '-m': () => {}, '--fix-missing': () => {}, '--ignore-missing': () => {}, '--no-show-progress': () => {},
};
function parse(ctx: Ctx, args: string[]): { options: Options; words: string[] } | number {
  const options: Options = { yes: false, no: false, quiet: 0, simulate: false, recommends: true, purge: false, reinstall: false, downgrade: false, held: false, upgradeOnly: false, fix: false, download: false, auto: false, installed: false, upgradable: false, all: false, names: false };
  const words: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') { words.push(...args.slice(i + 1)); break; }
    if (arg === '-o' || arg === '-c' || arg === '-t') { i++; continue; }
    if (/^-(o|q=)\S/.test(arg) || /^--(option|target-release|default-release)=/.test(arg)) continue;
    if (!arg.startsWith('-') || arg === '-') { words.push(arg); continue; }
    if (FLAGS[arg]) { FLAGS[arg](options); continue; }
    if (/^-[a-z]{2,}$/i.test(arg) && [...arg.slice(1)].every(c => FLAGS[`-${c}`])) { for (const c of arg.slice(1)) FLAGS[`-${c}`](options); if (/q.*q/.test(arg)) options.yes = true; continue; }
    return unsupported(ctx, arg);
  }
  if (!ctx.outTty && options.quiet === 0) options.quiet = 1;
  return { options, words };
}
const step = (ctx: Ctx, o: Options, text: string) => { if (o.quiet < 2) ctx.out(`${text}...${o.quiet ? '' : ' Done'}\n`); };
const opening = (ctx: Ctx, o: Options) => { step(ctx, o, 'Reading package lists'); step(ctx, o, 'Building dependency tree'); step(ctx, o, 'Reading state information'); };
function locked(ctx: Ctx, path: string, tail: string): number {
  ctx.err(`E: Could not open lock file ${path} - open (13: Permission denied)\n${tail}\n`);
  return 100;
}
const frontend = (ctx: Ctx) => locked(ctx, '/var/lib/dpkg/lock-frontend', 'E: Unable to acquire the dpkg frontend lock (/var/lib/dpkg/lock-frontend), are you root?');
function readable(ctx: Ctx): boolean {
  const { error } = sources(ctx.m);
  if (error) ctx.err(`${error}\nE: The list of sources could not be read.\n`);
  return !error;
}
async function confirm(ctx: Ctx, o: Options): Promise<boolean> {
  if (o.yes) return true;
  const prompt = 'Do you want to continue? [Y/n] ';
  if (o.no) { ctx.out(`${prompt}N\nAbort.\n`); return false; }
  let answer: string | null;
  if (ctx.in.tty) answer = await ctx.sh.host.ask(prompt);
  else { ctx.out(prompt); answer = await ctx.in.readLine(); if (answer !== null) ctx.out('\n'); }
  if (answer !== null && (answer.trim() === '' || /^y/i.test(answer.trim()))) return true;
  ctx.out('Abort.\n');
  return false;
}

// update
interface Got { source: Source; error?: string; missing?: boolean; unsigned?: boolean; fresh?: boolean }
const INDEX: Record<string, number> = { n: 256_000, u: 126_000, s: 126_000, b: 126_000, docker: 48_500, k8s: 1227 };
const LIST_SIZE: Record<string, number> = { 'n/main': 1_401_000, 'n/universe': 15_000_000, 'n/restricted': 93_900, 'n/multiverse': 269_000, 'u/main': 1_742_000, 'u/universe': 1_536_000, 'u/restricted': 2_460_000, 'u/multiverse': 30_300, 's/main': 1_458_000, 's/universe': 934_000, 's/restricted': 2_349_000, 's/multiverse': 27_800, 'b/main': 48_800, 'b/universe': 33_500, 'b/restricted': 216, 'b/multiverse': 212, 'docker/stable': 38_200, 'k8s/': 9318 };
async function update(ctx: Ctx, o: Options, apt: boolean): Promise<number> {
  const { m } = ctx, w = work(m);
  if (!isRoot(ctx)) { step(ctx, o, 'Reading package lists'); return locked(ctx, '/var/lib/apt/lists/lock', 'E: Unable to lock directory /var/lib/apt/lists/'); }
  const { list, error } = sources(m);
  if (error) { ctx.err(`${error}\nE: The list of sources could not be read.\n`); return 100; }
  const say = (text: string) => { if (o.quiet < 2) ctx.out(text); };
  const got: Got[] = [];
  let n = 0, bytes = 0;
  const began = m.now(), numbers = new Map<Source, number>();
  for (const source of list) {
    numbers.set(source, ++n);
    const fault = unreachable(m, hostOf(source.uri), source.uri.startsWith('https') ? 443 : 80), at = shelf(source);
    if (fault) { got.push({ source, error: fault }); say(`Ign:${n} ${source.uri.replace(/\/$/, '')} ${source.suite} InRelease\n`); continue; }
    if (!at) { got.push({ source, missing: true }); say(`Ign:${n} ${source.uri.replace(/\/$/, '')} ${source.suite} InRelease\n`); continue; }
    const have = source.comps.every(comp => m.fs.has(listName(source, comp))), stale = at !== 'n' && m.now() - w.fetched > 6 * 3600_000;
    if (have && !stale) { say(`Hit:${n} ${source.uri.replace(/\/$/, '')} ${source.suite} InRelease\n`); got.push({ source }); continue; }
    bytes += INDEX[at];
    say(`Get:${n} ${source.uri.replace(/\/$/, '')} ${source.suite} InRelease [${sized(INDEX[at])}]\n`);
    await pause(ctx, 0.15);
    got.push({ source, fresh: true, unsigned: (at === 'docker' || at === 'k8s') && !(source.signed && m.fs.has(source.signed)) });
  }
  for (const { source, fresh, unsigned } of got) {
    if (!fresh || unsigned) continue;
    const at = shelf(source)!;
    for (const comp of source.comps) {
      const size = LIST_SIZE[`${at}/${comp}`];
      if (!size) continue;
      bytes += size;
      say(`Get:${++n} ${placeOf(source, comp)} Packages [${sized(size)}]\n`);
      await pause(ctx, 0.1);
      m.put(listName(source, comp), `# ${source.suite}/${comp} の一覧（練習用に中身は省いてあります）\n`);
    }
    m.put(listName(source, ''), `Origin: Ubuntu\nSuite: ${source.suite}\nCodename: noble\n`);
  }
  for (const { source, error: fault, missing } of got) {
    if (fault) say(`Err:${numbers.get(source)} ${source.uri.replace(/\/$/, '')} ${source.suite} InRelease\n  ${fault}\n`);
    if (missing) say(`Err:${++n} ${source.uri.replace(/\/$/, '')} ${source.suite} Release\n  404  Not Found [IP: 192.0.2.80 80]\n`);
    // The lists of a source that is no longer wanted would go here.
  }
  if (bytes) { const seconds = Math.max(1, Math.round((m.now() - began) / 1000)); say(`Fetched ${sized(bytes)} in ${seconds}s (${sized(bytes / seconds)}/s)\n`); }
  prune(m, list);
  if (got.some(one => !one.error)) w.fetched = m.now();
  packages(m).updated = m.now();
  step(ctx, o, 'Reading package lists');
  const broken = got.filter(one => one.missing || one.unsigned);
  if (broken.length) {
    for (const { source, unsigned } of broken) {
      const where = `${source.uri.replace(/\/$/, '')} ${source.suite}`;
      if (unsigned) ctx.err(`W: GPG error: ${where} InRelease: The following signatures couldn't be verified because the public key is not available: NO_PUBKEY ${shelf(source) === 'k8s' ? '234654DA9A296436' : '7EA0A9C3F273FCD8'}\nE: The repository '${where} InRelease' is not signed.\n`);
      else ctx.err(`E: The repository '${where} Release' does not have a Release file.\n`);
      notice(ctx, "N: Updating from such a repository can't be done securely, and is therefore disabled by default.\nN: See apt-secure(8) manpage for repository creation and user configuration details.\n");
    }
    return 100;
  }
  if (apt && o.quiet < 2) {
    step(ctx, o, 'Building dependency tree'); step(ctx, o, 'Reading state information');
    const waiting = upgrades(m).length;
    say(waiting ? `${waiting} ${plural(waiting, 'package', 'packages')} can be upgraded. Run 'apt list --upgradable' to see ${plural(waiting, 'it', 'them')}.\n` : 'All packages are up to date.\n');
  }
  const failed = got.filter(one => one.error);
  for (const { source, error: fault } of failed) ctx.err(`W: Failed to fetch ${source.uri}dists/${source.suite}/InRelease  ${fault}\n`);
  if (failed.length) ctx.err('W: Some index files failed to download. They have been ignored, or old ones used instead.\n');
  return 0;
}
// Lists of sources that are gone from the files are deleted.
function prune(m: Machine, list: Source[]) {
  const wanted = new Set(list.flatMap(source => [...source.comps, ''].map(comp => listName(source, comp)))), dir = m.fs.has('/var/lib/apt/lists');
  if (dir) for (const name of m.fs.list(dir)) if (/_(Packages|InRelease)$/.test(name) && !wanted.has(`/var/lib/apt/lists/${name}`)) m.fs.unlink(`/var/lib/apt/lists/${name}`, ROOT);
}

// Installed packages with a newer version on offer.
export function upgrades(m: Machine): Spec[] {
  const from = known(m), out: Spec[] = [];
  // The lists on the disk at first are as old as the installation, and tell of no updates yet.
  if (!work(m).fetched) return out;
  for (const entry of installed(m)) { const spec = catalog(m).get(entry.name), newer = spec?.vs && candidate(m, spec, from); if (spec && newer && spec.vs!.indexOf(newer) < spec.vs!.indexOf(entry.version)) { entry.upgrade = newer; out.push(atVersion(spec, newer)); } else if (spec?.o === entry.version && candidate(m, spec, from) === spec.v) { entry.upgrade = spec.v; out.push(spec); } else entry.upgrade = undefined; }
  return out;
}

interface Change { spec: Spec; auto: boolean; kind: 'new' | 'upgrade' | 'downgrade' | 'reinstall'; from?: string; file?: { path: string; own?: Archive } }
interface Plan { changes: Change[]; remove: string[]; purge: Set<string>; kept: string[]; asked: number }
const newest = (m: Machine, spec: Spec, from: ReturnType<typeof known>) => { const version = work(m).fetched || !findPackage(m, spec.n)?.installed ? candidate(m, spec, from) : undefined; return version ? atVersion(spec, version) : undefined; };
// Adds what a package needs and is not there yet.
function gather(m: Machine, plan: Plan, from: ReturnType<typeof known>, recommends: boolean): string[] {
  const missing: string[] = [], todo = plan.changes.map(change => ({ change, chain: change.spec.n }));
  const has = (name: string) => (isInstalled(m, name) && !plan.remove.includes(name)) || plan.changes.some(change => change.spec.n === name);
  while (todo.length) {
    const { change: { spec, kind } } = todo.shift()!;
    const groups = [...needs(spec).map(group => ({ group, hard: true })), ...(recommends && kind === 'new' ? choices(spec.r).map(group => ({ group, hard: false })) : [])];
    for (const { group, hard } of groups) {
      if (group.some(has)) {
        // Packages of one source move together: (= version).
        const same = group.map(name => catalog(m).get(name)).find(one => one && isInstalled(m, one.n) && !plan.changes.some(change => change.spec.n === one.n) && one.v === spec.v && findPackage(m, one.n)!.version !== spec.v);
        if (same && hard) { const add: Change = { spec: atVersion(same, spec.v), auto: true, kind: 'upgrade', from: findPackage(m, same.n)!.version }; plan.changes.push(add); todo.push({ change: add, chain: same.n }); }
        continue;
      }
      const found = group.map(name => catalog(m).get(name)).filter(one => one !== undefined).map(one => { const version = candidate(m, one, from); return version ? atVersion(one, version) : undefined; }).find(one => one !== undefined);
      if (!found) { if (hard && group.some(name => catalog(m).has(name))) missing.push(`${spec.n} : Depends: ${group[0]} but it is not installable`); continue; }
      const add: Change = { spec: found, auto: true, kind: 'new' };
      plan.changes.push(add); todo.push({ change: add, chain: found.n });
    }
  }
  return missing;
}

// Installs, removes and upgrades: shows the plan, asks, and does it.
async function carryOut(ctx: Ctx, o: Options, plan: Plan, { ask = true, asked = new Set<string>(), before = '' }: { ask?: boolean; asked?: Set<string>; before?: string } = {}): Promise<number> {
  const { m } = ctx, columns = columnsOf(ctx), w = work(m);
  const say = (text: string) => { if (o.quiet < 2) ctx.out(text); };
  const names = (list: string[]) => wrapped([...list].sort(compare), columns);
  const of = (kind: Change['kind']) => plan.changes.filter(change => change.kind === kind);
  const fresh = of('new'), up = of('upgrade'), down = of('downgrade'), again = of('reinstall');
  const gone = new Set(plan.remove);
  // What the packages to come need, and what that needs in turn, is no leftover.
  const wanted = new Set<string>(), reach = (spec: Spec | undefined) => { if (spec) for (const name of [...needs(spec), ...choices(spec.r)].flat()) if (!wanted.has(name)) { wanted.add(name); if (isInstalled(m, name)) reach(specOf(m, name)); } };
  plan.changes.forEach(change => reach(change.spec));
  let left = leftovers(m, gone, { weak: true }).filter(name => !wanted.has(name));
  if (o.auto && left.length) { plan.remove.push(...left); if (o.purge || plan.purge.size) left.forEach(name => plan.purge.add(name)); left = []; }
  if (left.length && !before) {
    const one = left.length === 1, how = ctx.sh.env('SUDO_USER') ? 'sudo apt autoremove' : 'apt autoremove';
    say(`The following ${one ? 'package was' : 'packages were'} automatically installed and ${one ? 'is' : 'are'} no longer required:${names(left)}\nUse '${how}' to remove ${one ? 'it' : 'them'}.\n`);
  }
  const extra = fresh.concat(up).filter(change => !asked.has(change.spec.n) && asked.size > 0).map(change => change.spec.n);
  if (extra.length) say(`The following additional packages will be installed:${names(extra)}\n`);
  const has = (name: string) => isInstalled(m, name) || plan.changes.some(change => change.spec.n === name);
  const offered = (field: 'g' | 'r') => {
    const seen = new Set<string>(), out: string[] = [];
    for (const change of [...plan.changes].filter(one => one.kind === 'new' || (one.kind !== 'reinstall' && field === 'g' && asked.size > 0)).sort((a, b) => compare(a.spec.n, b.spec.n))) for (const group of choices(change.spec[field])) if (!group.some(has)) { const text = group.join(' | '); if (!seen.has(text)) { seen.add(text); out.push(text); } }
    return out.flatMap(text => text.split(/ (?=\|)/).map((part, i) => i ? part : part));
  };
  if (asked.size) {
    const suggested = offered('g'), recommended = o.recommends ? [] : offered('r');
    if (suggested.length) say(`Suggested packages:${wrapped(suggested, columns)}\n`);
    if (recommended.length) say(`Recommended packages:${wrapped(recommended, columns)}\n`);
  }
  if (plan.remove.length) say(`The following packages will be REMOVED:${names(plan.remove.map(name => plan.purge.has(name) ? `${name}*` : name))}\n`);
  if (fresh.length) say(`The following NEW packages will be installed:${names(fresh.map(change => change.spec.n))}\n`);
  if (plan.kept.length) say(`The following packages have been kept back:${names(plan.kept)}\n`);
  if (up.length) say(`The following packages will be upgraded:${names(up.map(change => change.spec.n))}\n`);
  if (down.length) say(`The following packages will be DOWNGRADED:${names(down.map(change => change.spec.n))}\n`);
  const held = o.held ? up.concat(down).map(change => change.spec.n).filter(name => w.held.includes(name)) : [];
  if (held.length) say(`The following held packages will be changed:${names(held)}\n`);
  const waiting = upgrades(m).filter(spec => !plan.changes.some(change => change.spec.n === spec.n) && !gone.has(spec.n)).length;
  say(`${up.length} upgraded, ${fresh.length} newly installed, ${again.length ? `${again.length} reinstalled, ` : ''}${down.length ? `${down.length} downgraded, ` : ''}${plan.remove.length} to remove and ${waiting} not upgraded.\n`);
  if (w.half.length) say(`${w.half.length} not fully installed or removed.\n`);
  if (!plan.changes.length && !plan.remove.length && !w.half.length) return 0;
  // The order dpkg gets them in.
  plan.changes.sort((a, b) => a.kind === 'upgrade' && b.kind === 'upgrade' ? order(a.spec.n, b.spec.n) : rank(m, a.spec.n) - rank(m, b.spec.n));
  const removing = peeled(m, plan.remove);
  if (o.simulate) {
    const where = (spec: Spec) => { const suites = [...new Set(offers(m, catalog(m).get(spec.n) ?? spec).filter(offer => offer.version === spec.v).map(offer => offer.source.suite))]; return `${spec.v} ${suites.map(suite => `Ubuntu:24.04/${suite}`).join(', ')} [${spec.a ?? 'amd64'}]`; };
    for (const name of removing) ctx.out(`${plan.purge.has(name) ? 'Purg' : 'Remv'} ${name} [${findPackage(m, name)!.version}]\n`);
    for (const { spec, from } of plan.changes) ctx.out(`Inst ${spec.n} ${from ? `[${from}] ` : ''}(${where(spec)})\n`);
    for (const { spec } of configured(plan.changes)) ctx.out(`Conf ${spec.n} (${where(spec)})\n`);
    return 0;
  }
  if (plan.changes.some(change => change.kind === 'downgrade') && !o.downgrade) { if (o.yes) { ctx.err('E: Packages were downgraded and -y was used without --allow-downgrades.\n'); return 100; } }
  const cache = '/var/cache/apt/archives', local = (change: Change) => change.file !== undefined;
  const weight = (change: Change) => change.file?.own ? m.fs.sizeOf(m.fs.has(change.file.path)!) : change.spec.b, bytes = plan.changes.reduce((n, change) => n + weight(change), 0), fetch = plan.changes.filter(change => !change.file?.own && !m.fs.has(`${cache}/${debName(change.spec)}`));
  const space = plan.changes.reduce((n, change) => n + (change.kind === 'reinstall' ? 0 : change.kind === 'new' ? change.spec.k * 1024 : (change.kind === 'upgrade' ? 1024 : -1024) * 2), 0) - plan.remove.reduce((n, name) => n + (isInstalled(m, name) ? findPackage(m, name)!.size : 0), 0);
  if (plan.changes.length) {
    const need = fetch.reduce((n, change) => n + change.spec.b, 0);
    say(need === bytes ? `Need to get ${sized(bytes)} of archives.\n` : `Need to get ${sized(need)}/${sized(bytes)} of archives.\n`);
  }
  if (plan.changes.length || plan.remove.length) say(space < 0 ? `After this operation, ${sized(-space)} disk space will be freed.\n` : `After this operation, ${sized(space)} of additional disk space will be used.\n`);
  if (ask && !await confirm(ctx, o)) return 1;

  // Fetching
  const began = m.now(), from = known(m);
  let n = 0;
  const failed: { spec: Spec; offer: Offer; why: string }[] = [];
  for (const change of plan.changes) {
    const { spec } = change;
    if (local(change) && change.file!.own) { say(`Get:${++n} ${change.file!.path} ${spec.n} ${spec.a ?? 'amd64'} ${spec.v} [${sized(weight(change))}]\n`); continue; }
    if (!fetch.includes(change)) continue;
    const offer = offers(m, catalog(m).get(spec.n) ?? spec, from).find(one => one.version === spec.v);
    if (!offer) continue;
    const { source, comp } = offer, line = `${placeOf(source, comp)} ${spec.n} ${spec.a ?? 'amd64'} ${spec.v}`;
    const why = unreachable(m, hostOf(source.uri), source.uri.startsWith('https') ? 443 : 80);
    n++;
    if (why) { say(`Ign:${n} ${line}\n`); failed.push({ spec, offer, why }); continue; }
    say(`Get:${n} ${line} [${sized(spec.b)}]\n`);
    await pause(ctx, Math.min(1.5, 0.1 + spec.b / 40_000_000));
  }
  if (failed.length) {
    failed.forEach(({ spec, offer: { source, comp }, why }, i) => say(`Err:${i + 1} ${placeOf(source, comp)} ${spec.n} ${spec.a ?? 'amd64'} ${spec.v}\n  ${why}\n`));
    for (const { spec, offer, why } of failed) ctx.err(`E: Failed to fetch ${offer.source.uri}${poolPath(spec)}  ${why}\n`);
    ctx.err('E: Unable to fetch some archives, maybe run apt-get update or try with --fix-missing?\n');
    return 100;
  }
  if (fetch.length) { const seconds = Math.max(1, Math.round((m.now() - began) / 1000)), total = fetch.reduce((sum, change) => sum + change.spec.b, 0); say(`Fetched ${sized(total)} in ${seconds}s (${sized(total / seconds)}/s)\n`); }
  if (o.download) { for (const change of fetch) saveDeb(m, cache, change.spec); say('Download complete and in download only mode\n'); return 0; }
  if (plan.changes.some(change => change.kind === 'new' && ASKS.has(change.spec.n))) say('Preconfiguring packages ...\n');
  const command = ctx.sh.running?.args ?? ctx.name;
  if (removing.length) await dpkgRemove(ctx, removing, plan.purge, { quiet: plan.changes.length > 0 });
  if (plan.changes.length || w.half.length) await dpkgInstall(ctx, plan.changes, asked, { also: removing });
  history(ctx, command, plan);
  return 0;
}
// Packages whose set-up may ask something (debconf).
const ASKS = new Set(['nginx-common', 'apache2', 'ssl-cert', 'postgresql-common', 'sysstat', 'mariadb-server', 'mysql-common', 'docker.io', 'apparmor', 'tzdata', 'openssh-server']);
// Upgrades go essential ones first, libraries after the programs that use them.
const order = (a: string, b: string) => Number(a.startsWith('lib')) - Number(b.startsWith('lib')) || Number(a === 'curl') - Number(b === 'curl') || compare(a, b);
const configured = (changes: Change[]) => [...changes].map((change, at) => ({ change, at: change.kind === 'new' ? change.spec.q ?? 900 + at : ['wget', 'libcurl4t64', 'less', 'nano', 'curl'].indexOf(change.spec.n) })).sort((a, b) => a.at - b.at).map(one => one.change);
// Those that need others go before them.
function peeled(m: Machine, names: string[]): string[] {
  const left = [...names].sort(compare), out: string[] = [];
  while (left.length) {
    const at = left.findIndex(name => !left.some(other => other !== name && needs(specOf(m, other) ?? { n: other, v: '', p: '', k: 0, b: 0, t: '' }).flat().includes(name)));
    out.push(...left.splice(Math.max(0, at), 1));
  }
  return out;
}
// The work left for others once a package's files have changed.
function triggers(m: Machine, names: string[], { purge = false, removing = false } = {}): string {
  const specs = names.map(name => specOf(m, name)).filter(spec => spec !== undefined), out: string[] = [];
  const files = specs.flatMap(spec => filesOf(m, spec));
  const add = (name: string) => { const entry = findPackage(m, name); if (entry?.installed) out.push(`Processing triggers for ${name} (${entry.version}) ...\n`); };
  const ufw = names.includes('apache2') || (files.some(path => path.startsWith('/etc/ufw/applications.d/')) && !removing), pages = !purge && files.some(path => path.startsWith('/usr/share/man/'));
  if (ufw && specs.some(spec => spec.n === 'apache2') && !removing) add('ufw');
  if (pages) add('man-db');
  if (ufw && !(specs.some(spec => spec.n === 'apache2') && !removing)) add('ufw');
  if (!purge && (files.some(path => /\/lib[^/]*\.so/.test(path)) || specs.some(spec => spec.a !== 'all' && spec.s === 'libs'))) add('libc-bin');
  return out.join('');
}
// What apt adds for a person to read; not where the output goes to a file or a pipe.
const notice = (ctx: Ctx, text: string) => { if (ctx.outTty) ctx.err(text); };
const dpkgLog = (m: Machine, text: string) => { const d = new Date(m.now() + 9 * 3600_000).toISOString(); m.append('/var/log/dpkg.log', `${d.slice(0, 10)} ${d.slice(11, 19)} ${text}\n`); };

// (dpkg shows as much of the end of a long path as fits in 30 letters.)
export async function dpkgInstall(ctx: Ctx, changes: Change[], asked: Set<string>, { apt = true, also = [] as string[], tell }: { apt?: boolean; also?: string[]; tell?: (lacking: string[]) => void } = {}): Promise<string[]> {
  const { m } = ctx, w = work(m), many = changes.length > 5, width = String(changes.length - 1).length;
  let told = false;
  const count = () => { if (!told) { ctx.out(reading(m)); told = true; } };
  for (const [i, change] of changes.entries()) {
    const { spec, kind, from, file } = change, name = shown(spec);
    if (kind === 'downgrade') ctx.err(`dpkg: warning: downgrading ${name} from ${from} to ${spec.v}\n`);
    if (kind === 'new') { ctx.out(`Selecting previously unselected package ${name}.\n`); }
    count();
    ctx.out(`Preparing to unpack ${apt && !file?.own ? `.../${many ? `${String(i).padStart(width, '0')}-` : debName(spec).length < 22 ? 'archives/' : ''}${debName(spec)}` : file?.path ?? debName(spec)} ...\n`);
    ctx.out(`Unpacking ${name} (${spec.v}) ${from ? `over (${from}) ` : ''}...\n`);
    dpkgLog(m, `${kind === 'new' ? `install ${spec.n}:${spec.a ?? 'amd64'} <none>` : `upgrade ${spec.n}:${spec.a ?? 'amd64'} ${from}`} ${spec.v}`);
    if (file?.own) w.own[spec.n] = file.own;
    const entry = unpackPackage(m, spec, { auto: change.auto && !asked.has(spec.n), repo: spec.p });
    entry.version = spec.v;
    if (!w.half.includes(spec.n)) w.half.push(spec.n);
    await pause(ctx, 0.12);
  }
  const lacking = await configure(ctx, changes);
  tell?.(lacking);
  ctx.out(triggers(m, [...changes.map(change => change.spec.n), ...also]));
  return lacking;
}
// Sets up what is unpacked. Returns the packages that lack something.
export async function configure(ctx: Ctx, changes: Change[] = []): Promise<string[]> {
  const { m } = ctx, w = work(m), lacking: string[] = [];
  const todo = [...configured(changes), ...w.half.filter(name => !changes.some(change => change.spec.n === name)).map(name => ({ spec: specOf(m, name)!, kind: 'new' as const, auto: false }))].filter(change => change.spec);
  for (const { spec, kind } of todo) {
    const wants = needs(spec).filter(group => group.some(name => catalog(m).has(name) || w.own[spec.n]) && !group.some(name => isInstalled(m, name)));
    if (wants.length) { lacking.push(spec.n); continue; }
    ctx.out(`Setting up ${shown(spec)} (${findPackage(m, spec.n)?.version ?? spec.v}) ...\n`);
    w.half = w.half.filter(name => name !== spec.n);
    for (const line of await setUp(m, spec.n, { fresh: kind === 'new' })) ctx.out(`${line}\n`);
    dpkgLog(m, `status installed ${spec.n}:${spec.a ?? 'amd64'} ${spec.v}`);
    const script = w.own[spec.n]?.scripts.postinst;
    if (script) await ctx.sh.runFile(script, `/var/lib/dpkg/info/${spec.n}.postinst`, ['configure', '']);
    await pause(ctx, 0.1);
  }
  return lacking;
}
export async function dpkgRemove(ctx: Ctx, names: string[], purge: ReadonlySet<string>, { quiet = false } = {}): Promise<void> {
  const { m } = ctx, w = work(m), wiped = names.filter(name => purge.has(name)), there = names.filter(name => isInstalled(m, name));
  if (there.length) {
    ctx.out(reading(m));
    for (const name of there) {
      const entry = findPackage(m, name)!, spec = specOf(m, name)!;
      ctx.out(`Removing ${shown(spec)} (${entry.version}) ...\n`);
      dpkgLog(m, `remove ${name}:${entry.arch} ${entry.version} <none>`);
      const script = w.own[name]?.scripts.prerm;
      if (script) await ctx.sh.runFile(script, `/var/lib/dpkg/info/${name}.prerm`, ['remove']);
      const own = w.own[name] ? entry.files.filter(path => path.startsWith('/usr/local/')) : [];
      await removePackage(m, name);
      // The directories a package of one's own brought to /usr/local go too, when nothing else is in them.
      for (const path of own) for (let dir = path.slice(0, path.lastIndexOf('/')); dir.startsWith('/usr/local'); dir = dir.slice(0, dir.lastIndexOf('/'))) {
        const node = m.fs.has(dir);
        if (node?.type !== 'd') continue;
        if (node.entries!.size) { ctx.err(`dpkg: warning: while removing ${name}, directory '${dir}' not empty so not removed\n`); break; }
        m.fs.rmdir(dir, ROOT);
      }
      await pause(ctx, 0.12);
    }
    if (!quiet) ctx.out(triggers(m, there, { removing: true }));
  }
  const left = wiped.filter(name => findPackage(m, name)?.config || (there.includes(name) && effectOf(m, name)?.purge));
  if (left.length) {
    ctx.out(reading(m));
    for (const name of left) { const entry = findPackage(m, name), spec = specOf(m, name)!; ctx.out(`Purging configuration files for ${shown(spec)} (${entry?.version ?? spec.v}) ...\n`); await removePackage(m, name, true); for (const path of effectOf(m, name)?.purge ?? []) dropTree(m, path); }
    ctx.out(triggers(m, left, { purge: true }));
  }
  for (const name of wiped) if (findPackage(m, name)) await removePackage(m, name, true);
}
function history(ctx: Ctx, command: string, plan: Plan) {
  const { m } = ctx, d = new Date(m.now() + 9 * 3600_000).toISOString(), when = `${d.slice(0, 10)}  ${d.slice(11, 19)}`;
  const list = (kind: string, items: string[]) => items.length ? `${kind}: ${items.join(', ')}\n` : '';
  const one = ({ spec, auto, from }: Change) => `${spec.n}:${spec.a === 'all' ? 'amd64' : spec.a ?? 'amd64'} (${from ? `${from}, ` : ''}${spec.v}${auto && !from ? ', automatic' : ''})`;
  const user = ctx.sh.env('SUDO_USER');
  m.append('/var/log/apt/history.log', `\nStart-Date: ${when}\nCommandline: ${command}\n${user ? `Requested-By: ${user} (${m.user(user)?.uid ?? 1000})\n` : ''}${list('Install', plan.changes.filter(change => change.kind === 'new').map(one))}${list('Upgrade', plan.changes.filter(change => change.kind === 'upgrade').map(one))}${list('Remove', plan.remove.filter(name => !plan.purge.has(name)))}${list('Purge', plan.remove.filter(name => plan.purge.has(name)))}End-Date: ${when}\n`);
}

const VIRTUAL: Record<string, string[]> = { httpd: ['nginx', 'apache2'], 'mail-transport-agent': [], docker: [] };
// Packages unpacked without what they need keep apt from doing anything else. `more`: something else was asked for.
function unmet(ctx: Ctx, more = false): boolean {
  const { m } = ctx, w = work(m), lines: string[] = [];
  for (const name of w.half) {
    const spec = specOf(m, name);
    if (spec) for (const group of needs(spec)) if (!group.some(one => isInstalled(m, one)) && group.some(one => catalog(m).has(one) || w.own[spec.n])) lines.push(` ${spec.n} : Depends: ${group[0]}${/\(([^)]*)\)/.exec(spec.d?.split(/,\s*/).find(text => text.startsWith(group[0])) ?? '')?.[0].replace(/^/, ' ') ?? ''} but it is not ${more ? 'going to be ' : ''}installed\n`);
  }
  if (!lines.length) return false;
  ctx.out(`You might want to run 'apt --fix-broken install' to correct these.\nThe following packages have unmet dependencies:\n${lines.join('')}`);
  ctx.err("E: Unmet dependencies. Try 'apt --fix-broken install' with no packages (or specify a solution).\n");
  return true;
}
// install, remove, purge: words are names, name=version, name/suite, name- , globs, or .deb files.
async function change(ctx: Ctx, o: Options, words: string[], action: 'install' | 'remove' | 'purge'): Promise<number> {
  const { m } = ctx, w = work(m), from = known(m), plan: Plan = { changes: [], remove: [], purge: new Set(), kept: [], asked: 0 };
  if (!isRoot(ctx) && !o.simulate) return frontend(ctx);
  if (isRoot(ctx) || !o.simulate) { /* locks */ } else ctx.out("NOTE: This is only a simulation!\n      apt-get needs root privileges for real execution.\n      Keep also in mind that locking is deactivated,\n      so don't depend on the relevance to the real current situation!\n");
  if (!readable(ctx)) return 100;
  const files = new Map<string, { path: string; deb: NonNullable<ReturnType<typeof readDeb>> }>();
  for (const word of words) if (/\//.test(word) && /\.deb$/.test(word)) {
    let text: string;
    try { text = m.fs.read(word, ctx.sh.cred, ctx.sh.cwd); } catch { opening(ctx, o); ctx.err(`E: Unsupported file ${word} given on commandline\n`); return 100; }
    const deb = readDeb(text);
    if (!deb) { opening(ctx, o); ctx.err(`E: Unsupported file ${word} given on commandline\n`); return 100; }
    files.set(word, { path: ctx.sh.path(word), deb });
  }
  opening(ctx, o);
  if (o.fix) step(ctx, o, 'Correcting dependencies');
  const asked = new Set<string>(), errors: string[] = [], notes: string[] = [], picked: { name: string; version?: string; suite?: string; off?: boolean; file?: { path: string; own?: Archive; spec: Spec } }[] = [];
  for (const word of words) {
    const file = files.get(word);
    if (file) {
      const { deb, path } = file, name = deb.control.Package, listed = catalog(m).get(name);
      notes.push(`Note, selecting '${name}' instead of '${word}'\n`);
      picked.push({ name, file: { path, spec: deb.catalog && listed ? atVersion(listed, deb.control.Version) : specFrom(deb), own: deb.catalog ? undefined : deb } });
      continue;
    }
    const hit = /^([^=/]+)(?:=(.+)|\/(.+))?$/.exec(word), name = hit?.[1] ?? word;
    if (specOf(m, name)) { picked.push({ name, version: hit?.[2], suite: hit?.[3] }); continue; }
    if (/[-+]$/.test(name) && specOf(m, name.slice(0, -1))) { picked.push({ name: name.slice(0, -1), off: name.endsWith('-') }); continue; }
    if (/[*?[]/.test(name)) {
      const re = globRegex(name), found = [...catalog(m).keys()].filter(one => re.test(one)).sort(compare);
      if (found.length) { for (const one of found) { ctx.out(`Note, selecting '${one}' for glob '${name}'\n`); picked.push({ name: one }); } continue; }
    }
    errors.push(name);
  }
  if (action !== 'install') {
    if (errors.length) { for (const name of errors) ctx.err(`E: Unable to locate package ${name}\n`); return 100; }
    for (const { name } of picked) {
      const entry = findPackage(m, name);
      if (!entry?.installed && !(action === 'purge' && entry?.config)) {
        if (!candidate(m, specOf(m, name)!, from)) { ctx.err(`E: Unable to locate package ${name}\n`); return 100; }
        ctx.out(`Package '${name}' is not installed, so not removed\n`); continue;
      }
      if (!plan.remove.includes(name)) plan.remove.push(name);
      if (action === 'purge' || o.purge) plan.purge.add(name);
    }
    const further = dependents(m, new Set(plan.remove));
    plan.remove.push(...further);
    if (action === 'purge' || o.purge) for (const name of further) plan.purge.add(name);
    const vital = plan.remove.filter(name => specOf(m, name)?.ess || ['apt', 'libc6', 'systemd-sysv'].includes(name));
    if (vital.length) {
      ctx.out(`The following packages will be REMOVED:${wrapped([...plan.remove].sort(compare), columnsOf(ctx))}\nWARNING: The following essential packages will be removed.\nThis should NOT be done unless you know exactly what you are doing!${wrapped(vital.sort(compare), columnsOf(ctx))}\n0 upgraded, 0 newly installed, ${plan.remove.length} to remove and 0 not upgraded.\n`);
      ctx.err('E: Essential packages were removed and -y was used without --allow-remove-essential.\n');
      return 100;
    }
    return carryOut(ctx, o, plan);
  }
  if (!o.fix && !errors.length && unmet(ctx, picked.some(one => !w.half.includes(one.name)))) return 100;
  for (const text of notes) ctx.out(text);
  for (const { name, version: asked_, suite, off, file } of picked) {
    if (off) { if (isInstalled(m, name)) plan.remove.push(name); continue; }
    const spec = catalog(m).get(name), entry = findPackage(m, name), here = entry?.installed;
    let want = file?.spec;
    if (!want && spec) {
      const all = offers(m, spec, from), version = asked_?.includes('*') ? all.find(one => wild(asked_).test(one.version))?.version ?? asked_ : asked_;
      if (version !== undefined) { if (!all.some(one => one.version === version) && !(here && entry.version === version)) { if (!here) ctx.out(`Package ${name} is not available, but is referred to by another package.\nThis may mean that the package is missing, has been obsoleted, or\nis only available from another source\n\n`); ctx.err(`E: Version '${version}' for '${name}' was not found\n`); return 100; } want = atVersion(spec, version); } else if (suite) { const one = all.find(offer => offer.source.suite === suite || suite === 'noble'); if (!one) { ctx.out(`Package ${name} is not available, but is referred to by another package.\nThis may mean that the package is missing, has been obsoleted, or\nis only available from another source\n\n`); ctx.err(`E: Release '${suite}' for '${name}' was not found\n`); return 100; } want = atVersion(spec, one.version); } else want = newest(m, spec, from) ?? (here ? atVersion(spec, entry.version) : undefined);
    }
    if (!want && here) want = specOf(m, name);
    if (!want) { errors.push(name); continue; }
    if (o.upgradeOnly && !here) { ctx.out(`Skipping ${name}, it is not installed and only upgrades are requested.\n`); continue; }
    asked.add(name);
    if (here) {
      if (entry.auto) { entry.auto = false; if (entry.version === want.v) { ctx.out(`${name} is already the newest version (${entry.version}).\n${name} set to manually installed.\n`); continue; } }
      if (entry.version === want.v) { if (o.reinstall) plan.changes.push({ spec: want, auto: false, kind: 'reinstall', from: entry.version, file }); else ctx.out(`${name} is already the newest version (${entry.version}).\n`); continue; }
      plan.changes.push({ spec: want, auto: false, kind: want.v === spec?.o || (spec?.vs && spec.vs.indexOf(want.v) > spec.vs.indexOf(entry.version)) ? 'downgrade' : 'upgrade', from: entry.version, file });
    } else plan.changes.push({ spec: want, auto: false, kind: 'new', file });
  }
  if (errors.length) {
    for (const name of errors) {
      const offered = VIRTUAL[name]?.filter(one => candidate(m, catalog(m).get(one)!, from)) ?? [];
      if (offered.length) { ctx.out(`Package ${name} is a virtual package provided by:\n${offered.map(one => `  ${one} ${candidate(m, catalog(m).get(one)!, from)}\n`).join('')}You should explicitly select one to install.\n\n`); ctx.err(`E: Package '${name}' has no installation candidate\n`); } else ctx.err(`E: Unable to locate package ${name}\n`);
    }
    return 100;
  }
  const wanted = plan.changes.length;
  // What is unpacked but lacks something is mended too.
  const mend: Plan = { changes: w.half.map(name => specOf(m, name)).filter(spec => spec !== undefined).map(spec => ({ spec, auto: false, kind: 'new' as const })), remove: [], purge: new Set(), kept: [], asked: 0 };
  if (mend.changes.length) {
    const before = mend.changes.length;
    gather(m, mend, from, false);
    plan.changes.push(...mend.changes.slice(before));
    asked.add('');
  }
  const missing = gather(m, plan, from, o.recommends);
  if (missing.length) { ctx.err(`Some packages could not be installed. This may mean that you have\nrequested an impossible situation or if you are using the unstable\ndistribution that some required packages have not yet been created\nor been moved out of Incoming.\nThe following information may help to resolve the situation:\n\nThe following packages have unmet dependencies:\n${missing.map(text => ` ${text}\n`).join('')}E: Unable to correct problems, you have held broken packages.\n`); return 100; }
  if (!o.held) for (const name of asked) if (name && plan.changes.length && w.held.includes(name) && plan.changes.some(one => one.spec.n === name && one.kind === 'upgrade')) { ctx.err('E: Held packages were changed and -y was used without --allow-change-held-packages.\n'); return 100; }
  return carryOut(ctx, o, plan, { asked, ask: plan.changes.length !== wanted || plan.remove.length > 0 });
}
async function upgrade(ctx: Ctx, o: Options): Promise<number> {
  const { m } = ctx, w = work(m);
  if (!isRoot(ctx) && !o.simulate) return frontend(ctx);
  if (!readable(ctx)) return 100;
  opening(ctx, o);
  if (unmet(ctx)) return 100;
  step(ctx, o, 'Calculating upgrade');
  const plan: Plan = { changes: [], remove: [], purge: new Set(), kept: [], asked: 0 }, from = known(m);
  for (const spec of upgrades(m)) if (w.held.includes(spec.n)) plan.kept.push(spec.n); else plan.changes.push({ spec, auto: findPackage(m, spec.n)!.auto ?? false, kind: 'upgrade', from: findPackage(m, spec.n)!.version });
  // A held package holds back those that must move with it.
  const stuck = plan.changes.filter(one => plan.kept.some(name => { const spec = specOf(m, name)!; return spec.d?.includes(`${one.spec.n} (= ${spec.v})`) || one.spec.d?.includes(`${name} (= ${spec.v})`); }));
  plan.kept.push(...stuck.map(one => one.spec.n)); plan.changes = plan.changes.filter(one => !stuck.includes(one));
  gather(m, plan, from, o.recommends);
  return carryOut(ctx, o, plan);
}
async function autoremove(ctx: Ctx, o: Options, words: string[]): Promise<number> {
  const { m } = ctx;
  if (words.length) return change(ctx, { ...o, auto: true }, words, o.purge ? 'purge' : 'remove');
  if (!isRoot(ctx) && !o.simulate) return frontend(ctx);
  if (!readable(ctx)) return 100;
  opening(ctx, o);
  if (unmet(ctx)) return 100;
  const remove = leftovers(m);
  return carryOut(ctx, o, { changes: [], remove, purge: new Set(o.purge ? remove : []), kept: [], asked: 0 }, { before: 'auto' });
}

// Showing
const pockets = (m: Machine, spec: Spec, from: ReturnType<typeof known>, version = spec.v) => [...new Set(offers(m, spec, from).filter(offer => offer.version === version).map(offer => offer.source.suite))];
function listed(m: Machine, spec: Spec, from: ReturnType<typeof known>, asInstalled = false): string {
  const entry = findPackage(m, spec.n), here = entry?.installed, best = candidate(m, spec, from), waiting = upgrades(m).includes(spec);
  const version = here && (!waiting || asInstalled) ? entry.version : best ?? entry?.version ?? spec.v, suites = pockets(m, spec, from, version);
  const mark = waiting && here && asInstalled ? ` [installed,upgradable to: ${spec.v}]` : waiting ? ` [upgradable from: ${entry!.version}]` : here ? ` [installed${suites.length ? entry.auto ? ',automatic' : '' : ',local'}]` : entry?.config ? ' [residual-config]' : '';
  return `${spec.n}/${[...suites, ...(here && (!waiting || asInstalled) ? ['now'] : [])].join(',')} ${version} ${spec.a ?? 'amd64'}${mark}`;
}
const everything = (m: Machine, from: ReturnType<typeof known>): Spec[] => [...new Map([...[...catalog(m).values()].filter(spec => isInstalled(m, spec.n) || findPackage(m, spec.n)?.config || candidate(m, spec, from)), ...Object.keys(work(m).own).filter(name => isInstalled(m, name)).map(name => specOf(m, name)!)].map(spec => [spec.n, spec])).values()].sort((a, b) => compare(a.n, b.n));
function list(ctx: Ctx, o: Options, words: string[]): number {
  const { m } = ctx, from = known(m);
  step(ctx, o, 'Listing');
  const patterns = words.map(word => globRegex(word)), waiting = upgrades(m);
  let more = 0, told = 0;
  for (const spec of everything(m, from)) {
    if (words.length && !patterns.some(re => re.test(spec.n))) continue;
    if (o.installed && !isInstalled(m, spec.n)) continue;
    if (o.upgradable && !waiting.includes(spec)) continue;
    told++;
    ctx.out(`${listed(m, spec, from, o.installed)}\n`);
    const versions = new Set(offers(m, spec, from).map(offer => offer.version));
    if (o.all) { for (const version of versions) if (!listed(m, spec, from).includes(` ${version} `)) ctx.out(`${spec.n}/${pockets(m, spec, from, version).join(',')} ${version} ${spec.a ?? 'amd64'}\n`); ctx.out('\n'); } else more += versions.size - 1;
  }
  if (more > 0 && told === 1 && words.length && !o.quiet) notice(ctx, `N: There ${plural(more, 'is 1 additional version', `are ${more} additional versions`)}. Please use the '-a' switch to see ${plural(more, 'it', 'them')}\n`);
  return 0;
}
function search(ctx: Ctx, o: Options, words: string[], cache = false): number {
  const { m } = ctx, from = known(m);
  if (!words.length) { ctx.err('E: You must give at least one search pattern\n'); return 100; }
  if (!cache) { step(ctx, o, 'Sorting'); step(ctx, o, 'Full Text Search'); }
  let res: RegExp[];
  try { res = words.map(word => toRegex(word, { extended: true, ignoreCase: true })); } catch { ctx.err(`E: Regex compilation error - ${words[0]}\n`); return 100; }
  for (const spec of everything(m, from)) if (res.every(re => re.test(spec.n) || (!o.names && re.test(spec.t)))) ctx.out(cache ? `${spec.n} - ${spec.t}\n` : `${listed(m, spec, from)}\n  ${spec.t}\n\n`);
  return 0;
}
const MAINTAINER = 'Ubuntu Developers <ubuntu-devel-discuss@lists.ubuntu.com>';
export function fields(spec: Spec): [string, string | undefined][] {
  return [['Package', spec.n], ['Version', spec.v], ['Priority', spec.pr ?? 'optional'], ['Section', spec.s], ['Source', spec.src], ['Origin', 'Ubuntu'], ['Maintainer', MAINTAINER], ['Bugs', 'https://bugs.launchpad.net/ubuntu/+filebug'], ['Installed-Size', sized(spec.k * 1024)], ['Pre-Depends', spec.pd], ['Depends', spec.d], ['Recommends', spec.r], ['Suggests', spec.g], ['Homepage', spec.h]];
}
function show(ctx: Ctx, words: string[], cache = false): number {
  const { m } = ctx, from = known(m);
  if (!words.length) { ctx.err('E: No packages found\n'); return 100; }
  let shownAny = 0, more = 0;
  for (const word of words) {
    const base = specOf(m, word), entry = base && findPackage(m, word), version = base && (candidate(m, base, from) ?? (entry?.installed ? entry.version : undefined));
    if (!base || !version) { notice(ctx, `N: Unable to locate package ${word}\n`.repeat(cache ? 1 : 2)); continue; }
    const spec = atVersion(base, version), all = offers(m, base, from), source = all.find(offer => offer.version === version);
    shownAny++;
    for (const [key, value] of fields(spec)) if (value && (source || !['Origin', 'Bugs'].includes(key))) { ctx.out(`${key}: ${value}\n`); if (key === 'Version' && !source) ctx.out('Status: install ok installed\n'); }
    if (source) ctx.out(`Download-Size: ${sized(spec.b)}\n`);
    if (entry?.installed && entry.version === version) ctx.out(`APT-Manual-Installed: ${entry.auto ? 'no' : 'yes'}\n`);
    ctx.out(`APT-Sources: ${source ? `${source.source.uri.replace(/\/$/, '')} ${source.source.suite}/${source.comp} amd64 Packages` : '/var/lib/dpkg/status'}\nDescription: ${spec.t}\n\n`);
    more += new Set(all.map(offer => offer.version)).size - 1;
  }
  if (!shownAny) { ctx.err('E: No packages found\n'); return 100; }
  if (more > 0 && !cache && ctx.outTty) notice(ctx, `N: There ${plural(more, 'is 1 additional record', `are ${more} additional records`)}. Please use the '-a' switch to see ${plural(more, 'it', 'them')}\n`);
  return 0;
}
function policy(ctx: Ctx, words: string[]): number {
  const { m } = ctx, from = known(m);
  if (!words.length) {
    ctx.out('Package files:\n 100 /var/lib/dpkg/status\n     release a=now\n');
    for (const { source, comps } of [...from].reverse()) for (const comp of comps) ctx.out(` ${shelf(source) === 'b' ? 100 : 500} ${placeOf(source, comp)} Packages\n     release v=24.04,o=Ubuntu,a=${source.suite},n=noble,l=Ubuntu,c=${comp},b=amd64\n     origin ${hostOf(source.uri)}\n`);
    ctx.out('Pinned packages:\n');
    return 0;
  }
  for (const word of words) {
    const spec = specOf(m, word), entry = findPackage(m, word), all = spec ? offers(m, spec, from) : [];
    if (!spec || (!all.length && !entry?.installed)) { notice(ctx, `N: Unable to locate package ${word}\n`); continue; }
    const here = entry?.installed ? entry.version : undefined, versions = [...new Set([...(here ? [here] : []), ...all.map(offer => offer.version)])].sort((a, b) => Number(a === spec.o) - Number(b === spec.o));
    ctx.out(`${spec.n}:\n  Installed: ${here ?? '(none)'}\n  Candidate: ${all[0]?.version ?? here}\n  Version table:\n`);
    for (const version of versions) {
      const where = all.filter(offer => offer.version === version);
      ctx.out(` ${version === here ? '***' : '   '} ${version} ${where.length ? 500 : 100}\n`);
      for (const { source, comp } of where) ctx.out(`        500 ${placeOf(source, comp)} Packages\n`);
      if (version === here) ctx.out('        100 /var/lib/dpkg/status\n');
    }
  }
  return 0;
}
function depends(ctx: Ctx, words: string[], reverse = false): number {
  const { m } = ctx, from = known(m);
  for (const word of words) {
    const spec = specOf(m, word);
    if (!spec || (!candidate(m, spec, from) && !isInstalled(m, word))) { ctx.err('E: No packages found\n'); return 100; }
    if (reverse) {
      ctx.out(`${word}\nReverse Depends:\n`);
      for (const other of everything(m, from)) for (const group of [...needs(other), ...choices(other.r), ...choices(other.g)]) if (group.includes(word)) ctx.out(`  ${other.n}\n`);
      continue;
    }
    ctx.out(`${word}\n`);
    for (const [kind, text] of [['PreDepends', spec.pd], ['Depends', spec.d], ['Recommends', spec.r], ['Suggests', spec.g]] as const) for (const group of choices(text)) group.forEach((name, i) => ctx.out(`${i < group.length - 1 ? ' |' : '  '}${kind}: ${name}\n`));
  }
  if (!words.length) { ctx.err('E: No packages found\n'); return 100; }
  return 0;
}

async function download(ctx: Ctx, o: Options, words: string[]): Promise<number> {
  const { m } = ctx, from = known(m), got: Spec[] = [];
  for (const word of words) {
    const spec = catalog(m).get(word), version = spec && candidate(m, spec, from);
    if (!spec || !version) { ctx.err(`E: Unable to locate package ${word}\n`); return 100; }
    got.push(atVersion(spec, version));
  }
  let n = 0;
  for (const spec of got.sort((a, b) => rank(m, a.n) - rank(m, b.n))) {
    const { source, comp } = offers(m, spec, from).find(one => one.version === spec.v)!, why = unreachable(m, hostOf(source.uri));
    const line = `${placeOf(source, comp)} ${spec.n} ${spec.a ?? 'amd64'} ${spec.v}`;
    if (why) { if (!o.quiet) ctx.out(`Err:${++n} ${line}\n  ${why}\n`); ctx.err(`E: Failed to fetch ${source.uri}${poolPath(spec)}  ${why}\n`); return 100; }
    if (o.quiet < 2) ctx.out(`Get:${++n} ${line} [${sized(spec.b)}]\n`);
    await pause(ctx, 0.2);
    try { saveDeb(m, ctx.sh.cwd, spec, ctx.sh.cred); } catch { ctx.err(`E: Could not open file ${ctx.sh.cwd}/${debName(spec)} - open (13: Permission denied)\n`); return 100; }
  }
  const total = got.reduce((sum, spec) => sum + spec.b, 0);
  if (o.quiet < 2) ctx.out(`Fetched ${sized(total)} in 1s (${sized(total)}/s)\n`);
  const apt = m.user('_apt');
  if (isRoot(ctx) && apt && got.length && !m.fs.has(`${ctx.sh.cwd}/${debName(got[0])}`, m.cred(apt))) ctx.err(`W: Download is performed unsandboxed as root as file '${ctx.sh.cwd}/${debName(got[0])}' couldn't be accessed by user '_apt'. - pkgAcquire::Run (13: Permission denied)\n`);
  return 0;
}

const APT_USAGE = `apt 2.8.4 (amd64)
Usage: apt [options] command

apt is a commandline package manager and provides commands for
searching and managing as well as querying information about packages.
It provides the same functionality as the specialized APT tools,
like apt-get and apt-cache, but enables options more suitable for
interactive use by default.

Most used commands:
  list - list packages based on package names
  search - search in package descriptions
  show - show package details
  install - install packages
  reinstall - reinstall packages
  remove - remove packages
  autoremove - automatically remove all unused packages
  update - update list of available packages
  upgrade - upgrade the system by installing/upgrading packages
  full-upgrade - upgrade the system by removing/installing/upgrading packages
  edit-sources - edit the source information file
  satisfy - satisfy dependency strings

See apt(8) for more information about the available commands.
Configuration options and syntax is detailed in apt.conf(5).
Information about how to configure sources can be found in sources.list(5).
Package and version choices can be expressed via apt_preferences(5).
Security details are available in apt-secure(8).
                                        This APT has Super Cow Powers.
`;
const GET_USAGE = `apt 2.8.4 (amd64)
Usage: apt-get [options] command
       apt-get [options] install|remove pkg1 [pkg2 ...]
       apt-get [options] source pkg1 [pkg2 ...]

apt-get is a command line interface for retrieval of packages
and information about them from authenticated sources and
for installation, upgrade and removal of packages together
with their dependencies.

Most used commands:
  update - Retrieve new lists of packages
  upgrade - Perform an upgrade
  install - Install new packages (pkg is libc6 not libc6.deb)
  reinstall - Reinstall packages (pkg is libc6 not libc6.deb)
  remove - Remove packages
  purge - Remove packages and config files
  autoremove - Remove automatically all unused packages
  dist-upgrade - Distribution upgrade, see apt-get(8)
  dselect-upgrade - Follow dselect selections
  build-dep - Configure build-dependencies for source packages
  satisfy - Satisfy dependency strings
  clean - Erase downloaded archive files
  autoclean - Erase old downloaded archive files
  check - Verify that there are no broken dependencies
  source - Download source archives
  download - Download the binary package into the current directory
  changelog - Download and display the changelog for the given package

See apt-get(8) for more information about the available commands.
Configuration options and syntax is detailed in apt.conf(5).
Information about how to configure sources can be found in sources.list(5).
Package and version choices can be expressed via apt_preferences(5).
Security details are available in apt-secure(8).
                                        This APT has Super Cow Powers.
`;
const MARK_USAGE = `apt 2.8.4 (amd64)
Usage: apt-mark [options] {auto|manual} pkg1 [pkg2 ...]

apt-mark is a simple command line interface for marking packages
as manually or automatically installed. It can also be used to
manipulate the dpkg(1) selection states of packages, and to list
all packages with or without a certain marking.

Most used commands:
  auto - Mark the given packages as automatically installed
  manual - Mark the given packages as manually installed
  minimize-manual - Mark all dependencies of meta packages as automatically installed.
  hold - Mark a package as held back
  unhold - Unset a package set as held back
  showauto - Print the list of automatically installed packages
  showmanual - Print the list of manually installed packages
  showhold - Print the list of packages on hold

See apt-mark(8) for more information about the available commands.
Configuration options and syntax is detailed in apt.conf(5).
Information about how to configure sources can be found in sources.list(5).
Package and version choices can be expressed via apt_preferences(5).
Security details are available in apt-secure(8).
`;
const CACHE_USAGE = `apt 2.8.4 (amd64)
Usage: apt-cache [options] command
       apt-cache [options] show pkg1 [pkg2 ...]

apt-cache queries and displays available information about installed
and installable packages. It works exclusively on the data acquired
into the local cache via the 'update' command of e.g. apt-get. The
displayed information may therefore be outdated if the last update was
too long ago, but in exchange apt-cache works independently of the
availability of the configured sources (e.g. offline).

Most used commands:
  showsrc - Show source records
  search - Search the package list for a regex pattern
  depends - Show raw dependency information for a package
  rdepends - Show reverse dependency information for a package
  show - Show a readable record for the package
  pkgnames - List the names of all packages in the system
  policy - Show policy settings

See apt-cache(8) for more information about the available commands.
Configuration options and syntax is detailed in apt.conf(5).
Information about how to configure sources can be found in sources.list(5).
Package and version choices can be expressed via apt_preferences(5).
Security details are available in apt-secure(8).
`;
const COW = `                 (__) \n                 (oo) \n           /------\\/ \n          / |    ||   \n         *  /\\---/\\ \n            ~~   ~~   \n..."Have you mooed today?"...\n`;

async function apt(ctx: Ctx, args: string[]): Promise<number> {
  const isApt = ctx.name === 'apt';
  if (args.includes('--version') || args.includes('-v')) { ctx.out('apt 2.8.4 (amd64)\n'); return 0; }
  if (args.includes('-h') || args.includes('--help')) { ctx.out(isApt ? APT_USAGE : GET_USAGE); return 0; }
  const parsed = parse(ctx, args);
  if (typeof parsed === 'number') return parsed;
  const { options: o, words: [verb, ...words] } = parsed;
  if (verb === undefined) { ctx.out(isApt ? APT_USAGE : GET_USAGE); return 1; }
  if (isApt && !ctx.outTty) ctx.err(PLAIN);
  switch (verb) {
    case 'update': if (words.length) { ctx.err('E: The update command takes no arguments\n'); return 100; } return update(ctx, o, isApt);
    case 'install': return change(ctx, o, words, 'install');
    case 'reinstall': o.reinstall = true; return change(ctx, o, words, 'install');
    case 'remove': return change(ctx, o, words, 'remove');
    case 'purge': return change(ctx, o, words, 'purge');
    case 'upgrade': return upgrade(ctx, o);
    case 'full-upgrade': case 'dist-upgrade': return upgrade(ctx, o);
    case 'autoremove': case 'auto-remove': return autoremove(ctx, o, words);
    case 'autopurge': o.purge = true; return autoremove(ctx, o, words);
    case 'clean': case 'autoclean': case 'auto-clean': {
      if (!isRoot(ctx)) return locked(ctx, '/var/cache/apt/archives/lock', 'E: Unable to lock directory /var/cache/apt/archives/');
      if (verb !== 'clean') { step(ctx, o, 'Reading package lists'); step(ctx, o, 'Building dependency tree'); step(ctx, o, 'Reading state information'); return 0; }
      const dir = ctx.m.fs.has('/var/cache/apt/archives');
      if (dir) for (const name of ctx.m.fs.list(dir)) if (name.endsWith('.deb')) ctx.m.fs.unlink(`/var/cache/apt/archives/${name}`, ROOT);
      return 0;
    }
    case 'check': if (isApt) break; if (!isRoot(ctx)) return frontend(ctx); opening(ctx, o); return unmet(ctx) ? 100 : 0;
    case 'moo': ctx.out(COW); return 0;
  }
  if (!isApt) switch (verb) {
    case 'download': return download(ctx, o, words);
    case 'check': opening(ctx, o); return 0;
    case 'source': case 'build-dep': case 'changelog': case 'satisfy': case 'dselect-upgrade': ctx.err(`apt-get ${verb}: このサブコマンドは練習用の環境では使えません\n`); return 2;
  } else switch (verb) {
    case 'list': return list(ctx, o, words);
    case 'search': return search(ctx, o, words);
    case 'show': return show(ctx, words);
    case 'policy': return policy(ctx, words);
    case 'depends': return depends(ctx, words);
    case 'rdepends': return depends(ctx, words, true);
    case 'download': return download(ctx, o, words);
    case 'edit-sources': return ctx.sh.invoke(['vi', '/etc/apt/sources.list'], { functions: false, builtin: false });
    case 'satisfy': case 'source': case 'changelog': case 'build-dep': ctx.err(`apt ${verb}: このサブコマンドは練習用の環境では使えません\n`); return 2;
  }
  ctx.err(`E: Invalid operation ${verb}\n`);
  return 100;
}

function aptCache(ctx: Ctx, args: string[]): number {
  const parsed = parse(ctx, args);
  if (typeof parsed === 'number') return parsed;
  const { options: o, words: [verb, ...words] } = parsed;
  switch (verb) {
    case undefined: ctx.out(CACHE_USAGE); return 1;
    case 'search': return search(ctx, o, words, true);
    case 'show': return show(ctx, words, true);
    case 'policy': return policy(ctx, words);
    case 'depends': return depends(ctx, words);
    case 'rdepends': return depends(ctx, words, true);
    case 'pkgnames': for (const spec of everything(ctx.m, known(ctx.m))) if (!words[0] || spec.n.startsWith(words[0])) ctx.out(`${spec.n}\n`); return 0;
    case 'showpkg': return showpkg(ctx, words);
    case 'madison': return madison(ctx, words);
    case 'stats': case 'showsrc': case 'dump': ctx.err(`apt-cache ${verb}: このサブコマンドは練習用の環境では使えません\n`); return 2;
  }
  ctx.err(`E: Invalid operation ${verb}\n`);
  return 100;
}

// Every version on offer, a line each.
function madison(ctx: Ctx, words: string[]): number {
  const { m } = ctx, from = known(m), rows = words.flatMap(name => { const spec = catalog(m).get(name); if (!spec || !offers(m, spec, from).length) { ctx.err(`N: Unable to locate package ${name}\n`); return []; } return offers(m, spec, from).map(({ version, source, comp }) => [name, version, `${placeOf(source, comp)} Packages`]); });
  const [a, b] = [0, 1].map(i => Math.max(...rows.map(row => row[i].length)));
  for (const row of rows) ctx.out(` ${row[0].padStart(a)} | ${row[1].padStart(b)} | ${row[2]}\n`);
  return 0;
}
// kubeadm='1.37.0-*'
const wild = (version: string) => new RegExp(`^${version.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`);
// Each version with the lists it is in, and who needs it.
function showpkg(ctx: Ctx, words: string[]): number {
  const { m } = ctx, from = known(m), all = everything(m, from);
  for (const word of words) {
    const spec = specOf(m, word), entry = findPackage(m, word), here = entry?.installed ? entry.version : undefined, given = spec ? offers(m, spec, from) : [];
    if (!spec || (!given.length && !here)) { notice(ctx, `N: Unable to locate package ${word}\n`); continue; }
    const versions = [...new Set([...given.map(offer => offer.version), ...here ? [here] : []])].sort((a, b) => Number(a === spec.o) - Number(b === spec.o));
    const lists = (version: string) => given.filter(offer => offer.version === version).map(offer => `${listName(offer.source, offer.comp)}.lz4`), md5 = [...spec.n].reduce((text, c, i) => text + ((c.charCodeAt(0) * 7919 + i * 104729) % 65536).toString(16).padStart(4, '0'), '').repeat(32).slice(0, 32);
    ctx.out(`Package: ${spec.n}\nVersions: \n${versions.map(version => `${version}${lists(version).map(path => ` (${path})`).join('')}${version === here ? ' (/var/lib/dpkg/status)' : ''}\n${versions.flatMap(lists).map(path => ` Description Language: \n                 File: ${path}\n                  MD5: ${md5}\n`).join('')}\n`).join('')}\n`);
    const users = all.flatMap(one => needs(one).some(group => group.includes(spec.n)) ? [`  ${one.n},${spec.n}${/\([<>=]* ?([^)]*)\)/.exec(`${one.pd ?? ''}, ${one.d ?? ''}`.split(/,\s*/).find(text => text.startsWith(`${spec.n} `)) ?? '')?.[1].replace(/^/, ' ') ?? ''}\n`] : []);
    const needed = [spec.pd, spec.d].flatMap(text => text?.split(/,\s*/) ?? []).map(text => { const found = /^(\S+?)(?::any)?(?: \((>=|<=|<<|>>|=) ([^)]*)\))?(?: \|.*)?$/.exec(text); return found ? `${found[1]} (${found[2] ? { '>=': 2, '<=': 1, '<<': 5, '>>': 4, '=': 3 }[found[2]] : 0} ${found[3] ?? '(null)'}) ` : ''; }).join('');
    ctx.out(`Reverse Depends: \n${users.join('')}Dependencies: \n${versions.map(version => `${version} - ${needed}\n`).join('')}Provides: \n${versions.map(version => `${version} - \n`).join('')}Reverse Provides: \n`);
  }
  return 0;
}

// The answers debconf keeps to what packages asked at their set-up. Not on the computer: a package that asked nothing.
function debconfShow(ctx: Ctx, args: string[]): number {
  const { m } = ctx, zone = m.text('/etc/timezone').trim(), [area, city] = [zone.split('/')[0], zone.slice(zone.indexOf('/') + 1)], names = args.filter(arg => !arg.startsWith('-')), odd = args.find(arg => /^-/.test(arg) && !['--listowners', '--listdbs'].includes(arg) && !arg.startsWith('--db='));
  const ASKED: Record<string, [string, string][]> = {
    debconf: [['debconf/frontend', 'Dialog'], ['debconf/priority', 'high']], libc6: [['glibc/upgrade', 'true'], ['libraries/restart-without-asking', 'false']], locales: [['locales/default_environment_locale', /^LANG=(\S+)/m.exec(m.text('/etc/default/locale'))?.[1] ?? 'None'], ['locales/locales_to_be_generated', '']],
    'man-db': [['man-db/auto-update', 'true'], ['man-db/install-setuid', 'false']], 'openssh-server': [['openssh-server/password-authentication', 'false'], ['openssh-server/permit-root-login', 'true']], ufw: [['ufw/allow_custom_ports', ''], ['ufw/allow_known_ports', ''], ['ufw/enable', 'false'], ['ufw/existing_configuration', '']],
    tzdata: [['tzdata/Areas', area], ...['Africa', 'America', 'Antarctica', 'Arctic', 'Asia', 'Atlantic', 'Australia', 'Etc', 'Europe', 'Indian', 'Legacy', 'Pacific'].map((name): [string, string] => [`tzdata/Zones/${name}`, name === area ? city : ''])],
  };
  if (odd) return unsupported(ctx, odd);
  const owners = Object.keys(ASKED).filter(name => isInstalled(m, name));
  if (args.includes('--listdbs')) { ctx.out('configdb\nconfigdb/config\nconfigdb/passwords\n'); return 0; }
  if (!names.length && !args.includes('--listowners')) { ctx.err('Usage:\n    debconf-show packagename [...] [--db=dbname]\n    debconf-show --listowners [--db=dbname]\n    debconf-show --listdbs\n'); return 1; }
  if (!isRoot(ctx)) ctx.err('debconf: DbDriver "passwords" warning: could not open /var/cache/debconf/passwords.dat: Permission denied\n');
  if (!names.length) ctx.out(owners.map(name => `${name}\n`).join(''));
  for (const name of names) if (owners.includes(name)) ctx.out(ASKED[name].map(([question, answer]) => `${name === 'tzdata' && answer ? '*' : ' '} ${question}:${answer ? ` ${answer}` : ''}\n`).join(''));
  return 0;
}

function aptMark(ctx: Ctx, args: string[]): number {
  const { m } = ctx, w = work(m), [verb, ...words] = args;
  if (!verb) { ctx.out(MARK_USAGE); return 1; }
  if (verb === 'showhold' || verb === 'showauto' || verb === 'showmanual') {
    for (const entry of installed(m)) if ((verb === 'showhold' ? w.held.includes(entry.name) : Boolean(entry.auto) === (verb === 'showauto')) && (!words.length || words.includes(entry.name))) ctx.out(`${entry.name}\n`);
    return 0;
  }
  if (!['hold', 'unhold', 'auto', 'manual'].includes(verb)) { ctx.err(`E: Invalid operation ${verb}\n`); return 100; }
  const found = words.filter(word => specOf(m, word) || (ctx.err(`E: Unable to locate package ${word}\n`), false));
  if (!found.length) { ctx.err('E: No packages found\n'); return 100; }
  if (!isRoot(ctx)) return verb === 'hold' || verb === 'unhold' ? (ctx.err('dpkg: error: required read/write access to the dpkg database directory /var/lib/dpkg\nE: Sub-process dpkg --set-selections returned an error code (2)\nE: Executing dpkg failed. Are you root?\n'), 100) : (ctx.err('E: Could not create temporary file for /var/lib/apt/extended_states - mkstemp (13: Permission denied)\nE: Failed to write temporary StateFile /var/lib/apt/extended_states\n'), 100);
  for (const name of found) {
    const entry = findPackage(m, name);
    if (verb === 'hold' || verb === 'unhold') {
      const on = verb === 'hold', was = w.held.includes(name);
      w.held = on ? [...new Set([...w.held, name])] : w.held.filter(other => other !== name);
      ctx.out(on ? was ? `${name} was already set on hold.\n` : `${name} set on hold.\n` : was ? `Canceled hold on ${name}.\n` : `${name} was already not on hold.\n`);
    } else if (!entry?.installed) ctx.out(`${name} can not be marked as it is not installed.\n`);
    else { const auto = verb === 'auto', word = auto ? 'automatically' : 'manually'; ctx.out(Boolean(entry.auto) === auto ? `${name} was already set to ${word} installed.\n` : `${name} set to ${word} installed.\n`); entry.auto = auto; }
  }
  return 0;
}

// apt-file looks in the lists of files, which it fetches by itself.
function aptFile(ctx: Ctx, args: string[]): number {
  const { m } = ctx, w = work(m), [verb, ...rest] = args, words = rest.filter(word => !word.startsWith('-'));
  if (!verb) { ctx.out('apt-file [options] action [pattern]\napt-file [options] -f action <file>\napt-file [options] -D action <debfile>\n\nPattern options:\n================\n\n    --fixed-string     -F               Do not expand pattern\n    --from-deb         -D               Use file list of .deb package(s) as\n                                        patterns; implies -F\n    --from-file        -f               Read patterns from file(s), one per line\n                                        (use \'-\' for stdin)\n    --ignore-case      -i               Ignore case distinctions\n    --regexp           -x               pattern is a regular expression\n    --substring-match                   pattern is a substring (no glob/regex)\n\n\nAction:\n    list|show          <pattern>        List files in packages\n    search|find        <pattern>        Search files in packages\n    update                              Fetch Contents files from apt-sources.\n'); return 1; }
  if (verb === 'update') {
    if (!isRoot(ctx)) { ctx.out('Reading package lists...\n'); return locked(ctx, '/var/lib/apt/lists/lock', 'E: Unable to lock directory /var/lib/apt/lists/'); }
    const { list: all } = sources(m);
    let n = 0;
    for (const source of all) { const why = unreachable(m, hostOf(source.uri)); ctx.out(why ? `Err:${++n} ${source.uri.replace(/\/$/, '')} ${source.suite} InRelease\n  ${why}\n` : `Hit:${++n} ${source.uri.replace(/\/$/, '')} ${source.suite} InRelease\n`); if (why) continue; w.contents = m.now(); }
    for (const source of all) if (!unreachable(m, hostOf(source.uri))) for (const comp of source.comps) ctx.out(`Get:${++n} ${placeOf(source, comp)} Contents (deb) [${comp === 'universe' && source.suite === 'noble' ? '40.0 MB' : '6231 kB'}]\n`);
    ctx.out('Reading package lists... Done\n');
    return 0;
  }
  if (!['search', 'find', 'list', 'show'].includes(verb)) { ctx.err(`E: Unknown action ${verb}\n`); return 255; }
  if (!words.length) { ctx.err('E: You must specify a pattern.\n'); return 255; }
  if (!w.contents) { ctx.err('Finding relevant cache files to search ...E: The cache is empty. You need to run "apt-file update" first.\n'); return 3; }
  const exact = rest.some(word => word === '-F' || word === '--fixed-string'), re = rest.some(word => word === '-x' || word === '--regexp') ? toRegex(words[0], { extended: true }) : null;
  const hits: string[] = [];
  for (const spec of catalog(m).values()) for (const path of filesOf(m, spec)) {
    const against = verb === 'search' || verb === 'find' ? path : spec.n;
    if (re ? re.test(against) : exact ? against === words[0] : against.includes(words[0])) hits.push(`${spec.n}: ${path}`);
  }
  for (const line of hits.sort(compare)) ctx.out(`${line}\n`);
  return hits.length ? 0 : 1;
}

async function addRepository(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx, yes = args.some(arg => arg === '-y' || arg === '--yes'), remove = args.some(arg => arg === '-r' || arg === '--remove'), words = args.filter(arg => !arg.startsWith('-'));
  const odd = args.find(arg => arg.startsWith('-') && !['-y', '--yes', '-r', '--remove', '-n', '--no-update', '-u', '--update'].includes(arg));
  if (odd) return unsupported(ctx, odd);
  if (!words.length) { ctx.err('Error: no actions requested.\n'); return 1; }
  if (!isRoot(ctx)) { ctx.err('Error: must run as root\n'); return 1; }
  const line = words.join(' '), main = '/etc/apt/sources.list.d/ubuntu.sources';
  if (['main', 'universe', 'restricted', 'multiverse'].includes(line)) {
    const text = m.text(main), has = new RegExp(`^Components:.*\\b${line}\\b`, 'm').test(text);
    ctx.out(`${remove ? 'Removing' : 'Adding'} component(s) '${line}' ${remove ? 'from' : 'to'} all repositories.\n`);
    if (!yes) { const answer = await ctx.sh.host.ask(`Press [ENTER] to continue or Ctrl-c to cancel.`); if (answer === null) return 1; }
    if (has === remove) m.put(main, text.replace(/^Components:.*$/gm, all => remove ? all.replace(new RegExp(`\\s*\\b${line}\\b`), '') : `${all} ${line}`));
    if (args.includes('-n') || args.includes('--no-update')) return 0;
    return ctx.sh.invoke(['apt-get', 'update'], { functions: false, builtin: false });
  }
  const ppa = /^ppa:([\w.-]+)\/([\w.+-]+)$/.exec(line);
  if (!ppa && !/^deb\s/.test(line)) { ctx.err(`Unable to handle repository shortcut '${line}'.\n`); return 1; }
  const file = ppa ? `/etc/apt/sources.list.d/${ppa[1]}-ubuntu-${ppa[2]}-noble.sources` : `/etc/apt/sources.list.d/archive_uri-${hostOf(line.split(/\s+/).find(word => /^https?:/.test(word)) ?? '').replace(/\W/g, '_')}-noble.list`;
  if (remove) { if (m.fs.has(file)) m.fs.unlink(file, ROOT); return 0; }
  ctx.out(ppa ? `Repository: 'Types: deb\nURIs: https://ppa.launchpadcontent.net/${ppa[1]}/${ppa[2]}/ubuntu/\nSuites: noble\nComponents: main\n'\nDescription:\n（練習用の PPA）\nMore info: https://launchpad.net/~${ppa[1]}/+archive/ubuntu/${ppa[2]}\nAdding repository.\n` : `Repository: '${line}'\nDescription:\nArchive for codename: noble components: ${line.split(/\s+/).slice(3).join(',')}\nMore info: ${line.split(/\s+/).find(word => /^https?:/.test(word))}\nAdding repository.\n`);
  if (!yes && await ctx.sh.host.ask('Press [ENTER] to continue or Ctrl-c to cancel.') === null) return 1;
  m.put(file, ppa ? `Types: deb\nURIs: https://ppa.launchpadcontent.net/${ppa[1]}/${ppa[2]}/ubuntu/\nSuites: noble\nComponents: main\n` : `${line}\n`);
  return ctx.sh.invoke(['apt-get', 'update'], { functions: false, builtin: false });
}

programs({ 'debconf-show': debconfShow, apt, 'apt-get': apt, 'apt-cache': aptCache, 'apt-mark': aptMark, 'apt-file': aptFile, 'add-apt-repository': addRepository });
export { debOf, writeFiles, type Change };
