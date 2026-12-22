// dnf (and yum, the same program): AlmaLinux's packages from their repositories.
import type { Machine } from '../machine.ts';
import { globRegex } from '../expand.ts';
import { programs, type Ctx } from '../shell.ts';
import { findPackage, log, type Package } from '../state.ts';
import { ROOT } from '../vfs.ts';
import { formatIn } from '../zone.ts';
import { DOCKER_REPO } from './packages-docker.ts';
import { catalog, choices, compare, dependents, filesOf, installed, isInstalled, isRoot, leftovers, needs, programsOf, rank, specOf, unsupported, work, type Deed, type Spec } from './packages-model.ts';
import { archOf, atVersion, current, fetchRpm, hostIn, keyFor, keysOf, libraries, nevra, noEpoch, nvra, offline, ownersOf, repositories, runTransaction, saveRpm, shelfOf, short, type Repo } from './packages-rpm.ts';

const COLUMNS = 80;
class Stop extends Error { status: number; constructor(message: string, status = 1) { super(message); this.status = status; } }
interface Options { yes: boolean; no: boolean; quiet: boolean; enable: string[]; disable: string[]; only: string[]; refresh: boolean; weak: boolean; nogpg: boolean; installed: boolean; available: boolean; all: boolean; updates: boolean; list: boolean; requires: boolean; cache: boolean; download: boolean; set: '' | 'enabled' | 'disabled' | 'add'; save: boolean; keep: boolean }

// Columns that share the width as dnf shares it: the lengths that help most lines first, then evenly.
export function shareColumns(data: string[][], start: number[], { remainder = 0, total = COLUMNS, indent = '' } = {}): number[] {
  const cols = data.length, columns = [...start];
  const counts = data.map(cells => { const map = new Map<number, number>(); for (const cell of cells) map.set(cell.length, (map.get(cell.length) ?? 0) + 1); return [...map].sort((a, b) => a[0] - b[0]); });
  let left = total - (columns.reduce((a, b) => a + b, 0) + (cols - 1) + indent.length) + (columns.at(-1) ? 0 : 1);
  while (left > 0) {
    let helps = 0, best = 0;
    for (let d = 0; d < cols; d++) {
      let gain = 0;
      for (const [length, n] of counts[d]) { if (left < length - columns[d]) break; gain += n; }
      if (!gain || (helps && d === cols - 1 && gain / 2 < helps) || gain < helps) continue;
      helps = gain; best = d;
    }
    if (helps) {
      const diff = counts[best].shift()![0] - columns[best];
      if (!columns[best] && best === cols - 1) left--;
      columns[best] += diff; left -= diff;
      continue;
    }
    const over = counts.filter(list => list.length).length;
    if (over) { const norm = Math.floor(left / over); counts.forEach((list, d) => { if (list.length) { columns[d] += norm; left -= norm; } }); }
    const norm = Math.floor(left / (cols - 1));
    for (let d = 0; d < cols - 1; d++) columns[d] += norm;
    columns[remainder] += left - (cols - 1) * norm;
    left = 0;
  }
  return columns;
}
// Colours, on a terminal only.
const PAINT = { add: '\x1b[1m\x1b[32m', drop: '\x1b[31m', bold: '\x1b[1m', here: '\x1b[36m', extra: '\x1b[1m\x1b[31m', old: '\x1b[33m', there: '\x1b[1m\x1b[36m', newer: '\x1b[1m\x1b[34m', match: '\x1b[1m\x1b[35m' };
const paint = (ctx: Ctx, text: string, how: keyof typeof PAINT) => ctx.outTty ? `${PAINT[how]}${text}\x1b[0m` : text;
const none = (ctx: Ctx, word: string) => ctx.err(`No match for argument: ${paint(ctx, word, 'bold')}\n`);
// A line of cells; one too long for its column pushes the rest to the next line.
function cellsLine(cells: [text: string, width: number][], start = ''): string {
  let out = start, used = start.length;
  cells.forEach(([text, width], i) => {
    const w = Math.abs(width), pad = width < 0 ? text.padEnd(w) : text.padStart(w);
    if (i === cells.length - 1) { out += pad; return; }
    out += text.length <= w ? `${pad} ` : `${text}\n${' '.repeat(used + w + 1)}`;
    used += w + 1;
  });
  return `${out}\n`;
}

const pad5 = (text: string) => text.padStart(5);
const progress = (text: string, bytes: number, rate: number, seconds = 0) => { const tail = ` ${pad5(short(rate))}B/s | ${pad5(short(bytes))}B ${`00:0${Math.min(9, seconds)}`.padStart(9)}    `; return `${text.slice(0, COLUMNS - tail.length - 1).padEnd(COLUMNS - tail.length - 1)}${tail}\n`; };
const SIZES: Record<string, number> = { baseos: 2_600_000, appstream: 9_300_000, extras: 13_000, crb: 2_700_000, epel: 23_000_000, 'docker-ce-stable': 66_000 };

function chosen(m: Machine, o: Options): Repo[] {
  const all = repositories(m), fits = (repo: Repo, list: string[]) => list.some(id => globRegex(id).test(repo.id));
  if (o.only.length) return all.filter(repo => fits(repo, o.only));
  return all.filter(repo => (repo.enabled || fits(repo, o.enable)) && !fits(repo, o.disable));
}
// Fetches what the repositories offer, or says how old the copy is.
async function metadata(ctx: Ctx, o: Options, { tell = true } = {}): Promise<Repo[]> {
  const { m } = ctx, w = work(m), repos = chosen(m, o), now = m.now(), old = repos.filter(repo => o.refresh || w.metadata[repo.id] === undefined || now - w.metadata[repo.id] > 48 * 3600_000);
  for (const repo of old) {
    if (o.cache) throw new Stop(`Error: Cache-only enabled but no cache for '${repo.id}'`);
    const why = repo.url ? offline(m, repo.url) : 'none', shelf = shelfOf(repo);
    if (why || shelf === null) {
      const host = hostIn(repo.url), curl = !repo.url ? '' : !why ? `Status code: 404 for ${repo.url.replace(/\/?$/, '/')}repodata/repomd.xml (IP: 192.0.2.80)` : /resolv/i.test(why) ? `Curl error (6): Couldn't resolve host name for ${repo.url} [Could not resolve host: ${host}]` : `Curl error (7): Couldn't connect to server for ${repo.url} [Failed to connect to ${host} port ${repo.url.startsWith('https') ? 443 : 80}: No route to host]`;
      if (!repo.url) throw new Stop(`Error: Cannot find a valid baseurl for repo: ${repo.id}`);
      if (!o.quiet) ctx.out(progress(repo.name, 0, 0).replace('   0  B/s', ' 0.0  B/s'));
      throw new Stop(`Errors during downloading metadata for repository '${repo.id}':\n  - ${curl}\nError: Failed to download metadata for repo '${repo.id}': ${repo.list ? `Cannot prepare internal mirrorlist: ${curl}` : why ? `Cannot download repomd.xml: Cannot download repodata/repomd.xml: All mirrors were tried` : 'Cannot download repomd.xml: Cannot download repodata/repomd.xml: All mirrors were tried'}`);
    }
    const bytes = SIZES[shelf] ?? 9000;
    await ctx.sh.wait(Math.min(2, 0.2 + bytes / 20_000_000));
    w.metadata[repo.id] = m.now();
    if (!o.quiet) ctx.out(progress(repo.name, bytes, bytes * 2.3, Math.round(bytes / 8_000_000)));
  }
  if (!old.length && tell && !o.quiet && repos.length) {
    const at = Math.max(...repos.map(repo => w.metadata[repo.id])), s = Math.floor((now - at) / 1000), days = Math.floor(s / 86400);
    ctx.out(`Last metadata expiration check: ${days ? `${days} day${days > 1 ? 's' : ''}, ` : ''}${Math.floor(s / 3600) % 24}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}:${String(s % 60).padStart(2, '0')} ago on ${formatIn('Asia/Tokyo', at, '%a %b %e %H:%M:%S %Y')}.\n`);
  }
  return repos;
}
interface Offered { spec: Spec; repo: string }
function offered(m: Machine, repos: Repo[]): Map<string, Offered> {
  const shelves = new Map(repos.map(repo => [shelfOf(repo), repo.id])), out = new Map<string, Offered>();
  for (const spec of catalog(m).values()) { const repo = shelves.get(spec.p); if (repo !== undefined) out.set(spec.n, { spec, repo }); }
  return out;
}
const updatesFor = (m: Machine, offers: Map<string, Offered>): Spec[] => installed(m).flatMap(entry => { const got = offers.get(entry.name); return got && got.spec.o === entry.version && got.spec.v !== entry.version ? [got.spec] : []; }).sort((a, b) => compare(a.n, b.n));

interface Plan { install: Spec[]; deps: Set<string>; weak: Set<string>; upgrade: Spec[]; again: Spec[]; remove: string[]; removeDeps: Set<string>; unused: Set<string>; repo: Record<string, string>; local: Set<string>; from?: Map<string, Offered> }
const emptyPlan = (): Plan => ({ install: [], deps: new Set(), weak: new Set(), upgrade: [], again: [], remove: [], removeDeps: new Set(), unused: new Set(), repo: {}, local: new Set() });
function resolve(m: Machine, plan: Plan, offers: Map<string, Offered>, o: Options) {
  const here = (name: string) => (isInstalled(m, name) && !plan.remove.includes(name)) || plan.install.some(spec => spec.n === name);
  const todo = plan.install.map(spec => ({ spec, weak: false })), missing: string[] = [];
  const add = (name: string, weak: boolean): boolean => {
    const got = offers.get(name);
    if (!got) return false;
    plan.install.push(got.spec); plan.repo[name] = got.repo; (weak ? plan.weak : plan.deps).add(name);
    todo.push({ spec: got.spec, weak });
    return true;
  };
  while (todo.length) {
    const { spec, weak } = todo.shift()!;
    for (const group of needs(spec)) if (!group.some(here) && !group.some(name => add(name, weak)) && group.some(name => catalog(m).has(name))) missing.push(` Problem: conflicting requests\n  - nothing provides ${group[0]} needed by ${nvra(spec)} from ${plan.repo[spec.n] ?? '@commandline'}`);
    if (o.weak) for (const group of choices(spec.r)) if (!group.some(here)) group.some(name => add(name, true));
  }
  if (missing.length) throw new Stop(`Error: \n${missing[0]}\n(try to add '--skip-broken' to skip uninstallable packages or '--nobest' to use not only best candidate packages)`);
}
const fromRepo = (entry?: Package) => entry?.repo.startsWith('@') ? entry.repo : `@${entry?.repo || 'System'}`;

// The table of what will happen, and its count.
function table(ctx: Ctx, plan: Plan): string {
  const { m } = ctx;
  const line = (spec: Spec, repo: string, size: number) => [spec.n, archOf(spec), spec.v, repo, short(size)];
  const adding = (list: Spec[]) => [...list].sort((a, b) => compare(a.n.toLowerCase(), b.n.toLowerCase()) || compare(a.n, b.n)).map(spec => line(spec, plan.local.has(spec.n) ? '@commandline' : plan.repo[spec.n] ?? spec.p, spec.b));
  const going = (names: string[]) => [...names].sort(compare).map(name => { const spec = current(m, name)!; return line(spec, fromRepo(findPackage(m, name)), spec.k); });
  const plain = plan.install.filter(spec => !plan.deps.has(spec.n) && !plan.weak.has(spec.n)), direct = plan.remove.filter(name => !plan.removeDeps.has(name) && !plan.unused.has(name));
  const parts: [string, string[][]][] = [['Installing', adding(plain)], ['Upgrading', adding(plan.upgrade)], ['Reinstalling', adding(plan.again)], ['Installing dependencies', adding(plan.install.filter(spec => plan.deps.has(spec.n)))], ['Installing weak dependencies', adding(plan.install.filter(spec => plan.weak.has(spec.n)))], ['Removing', going(direct)], ['Removing dependent packages', going([...plan.removeDeps])], ['Removing unused dependencies', going([...plan.unused])]];
  const rows = parts.flatMap(([, list]) => list), arch = Math.max(...rows.map(row => row[1].length));
  const [n, a, v, r, s] = shareColumns([rows.map(row => row[0]), [], rows.map(row => row[2]), rows.map(row => row[3]), []], [1, arch, 1, 1, 5], { remainder: 2, indent: '  ' });
  const rule = `${'='.repeat(Math.max(COLUMNS, n + a + v + r + s + 5))}\n`, title = (width: number, long: string, brief: string) => width >= long.length ? long : brief;
  let out = rule + cellsLine([['Package', -n], [title(a, 'Architecture', 'Arch'), -a], ['Version', -v], [title(r, 'Repository', 'Repo'), -r], ['Size', s]], ' ') + rule;
  for (const [head, list] of parts) if (list.length) out += `${head}:\n${list.map(row => { const line = cellsLine([[row[0], -n], [row[1], -a], [row[2], -v], [row[3], -r], [row[4], s]], ' '), end = Math.max(n, row[0].length) + 1; return ` ${paint(ctx, line.slice(1, end), head.startsWith('Remov') ? 'drop' : 'add')}${line.slice(end)}`; }).join('')}`;
  const counts = ([['Install', plan.install.length], ['Upgrade', plan.upgrade.length], ['Remove', plan.remove.length]] as const).filter(([, count]) => count), w = Math.max(0, ...counts.map(([word]) => word.length)), digits = Math.max(0, ...counts.map(([, count]) => String(count).length));
  return `${out}\nTransaction Summary\n${rule}${counts.map(([word, count]) => `${word.padEnd(w)}  ${String(count).padStart(digits)} ${count === 1 ? 'Package' : 'Packages'}\n`).join('')}\n`;
}
// "Installed:" and what is under it, in as many columns as fit.
function listed(title: string, items: string[]): string {
  if (!items.length) return '';
  let widths = [COLUMNS - 2];
  for (let n = 8; n >= 2; n--) {
    if (items.length < n) continue;
    let left = COLUMNS - (n - 1 + 2), fits = true;
    const cols = Array<number>(n).fill(0);
    items.forEach((item, i) => { const at = i % n; if (fits && item.length > cols[at]) { const diff = item.length - cols[at]; if (left <= diff) fits = false; else { left -= diff; cols[at] = item.length; } } });
    if (fits) { widths = cols.map(width => width + Math.floor(left / n)); break; }
  }
  let out = `${title}:\n`;
  for (let i = 0; i < items.length; i += widths.length) out += `  ${cellsLine(items.slice(i, i + widths.length).map((item, k) => [item, -widths[k]] as [string, number]))}`;
  return out;
}
async function confirm(ctx: Ctx, o: Options): Promise<boolean> {
  if (o.yes) return true;
  const prompt = 'Is this ok [y/N]: ';
  if (o.no) { throw new Stop('Operation aborted.'); }
  let answer: string | null;
  if (ctx.in.tty) answer = await ctx.sh.host.ask(prompt); else { ctx.out(prompt); answer = await ctx.in.readLine(); }
  if (answer !== null && /^y(es)?$/i.test(answer.trim())) return true;
  throw new Stop('Operation aborted.');
}
// The order rpm puts them in (as a real run showed it), and takes them away in; then dependencies before those that need them.
const ORDER = 'apr apr-util-bdb apr-util-openssl apr-util httpd-tools mailcap httpd-filesystem httpd-core mod_http2 mod_lua nginx-filesystem nginx-core almalinux-logos-httpd httpd nginx mariadb-connector-c-config mariadb-common mariadb-errmsg mariadb-connector-c mariadb mysql-selinux mariadb-server postgresql-private-libs postgresql postgresql-server container-selinux containerd.io docker-compose-plugin docker-ce-cli docker-buildx-plugin docker-ce git-core git-core-doc perl-Error perl-Git git'.split(' ');
const AWAY = 'httpd nginx nginx-core nginx-filesystem mod_http2 mod_lua httpd-core httpd-tools apr-util apr apr-util-bdb apr-util-openssl httpd-filesystem almalinux-logos-httpd mailcap mariadb-server mariadb mariadb-connector-c mariadb-errmsg mariadb-common mariadb-connector-c-config mysql-selinux postgresql-server postgresql postgresql-private-libs docker-ce containerd.io container-selinux docker-ce-cli docker-buildx-plugin docker-compose-plugin git perl-Git git-core-doc git-core perl-Error'.split(' ');
const seat = (list: string[], name: string) => (list.indexOf(name) + 1) || 1000;
function ordered(specs: Spec[], m: Machine): Spec[] {
  const left = [...specs].sort((a, b) => seat(ORDER, a.n) - seat(ORDER, b.n) || rank(m, a.n) - rank(m, b.n)), out: Spec[] = [];
  while (left.length) { const at = left.findIndex(spec => !needs(spec).flat().some(name => left.some(other => other !== spec && other.n === name && seat(ORDER, name) === 1000))); out.push(...left.splice(Math.max(0, at), 1)); }
  return out;
}
async function carryOut(ctx: Ctx, o: Options, plan: Plan): Promise<number> {
  const { m } = ctx, say = (text: string) => { if (!o.quiet) ctx.out(text); };
  say('Dependencies resolved.\n');
  if (!plan.install.length && !plan.upgrade.length && !plan.remove.length && !plan.again.length) { say('Nothing to do.\nComplete!\n'); return 0; }
  const text = table(ctx, plan);
  if (!o.quiet || !o.yes) ctx.out(text);
  const adding = [...plan.install, ...plan.upgrade, ...plan.again], fetch = adding.filter(spec => !plan.local.has(spec.n)), bytes = adding.reduce((n, spec) => n + spec.b, 0);
  if (adding.length) say(`${fetch.length === adding.length ? '' : `Total size: ${short(bytes)}\n`}${fetch.length ? `Total download size: ${short(fetch.reduce((n, spec) => n + spec.b, 0))}\n` : ''}${plan.install.length || plan.again.length ? `Installed size: ${short([...plan.install, ...plan.again].reduce((n, spec) => n + spec.k, 0))}\n` : ''}`);
  else say(`Freed space: ${short(plan.remove.reduce((n, name) => n + (current(m, name)?.k ?? 0), 0))}\n`);
  await confirm(ctx, o);
  if (adding.length) say('Downloading Packages:\n');
  if (fetch.length) {
    let n = 0;
    for (const spec of [...fetch].sort((a, b) => a.b - b.b)) {
      const repo = repositories(m).find(one => one.id === plan.repo[spec.n]), why = repo && offline(m, repo.url);
      if (why) throw new Stop(`Error: Error downloading packages:\n  Curl error (6): Couldn't resolve host name for ${repo.url} [Could not resolve host: ${hostIn(repo.url)}]`);
      await ctx.sh.wait(Math.min(1.5, 0.1 + spec.b / 30_000_000));
      say(progress(`${fetch.length > 1 ? `(${++n}/${fetch.length}): ` : ''}${nvra(spec)}.rpm`, spec.b, spec.b * 2 + 600_000));
    }
    say(`${'-'.repeat(COLUMNS)}\n${((tail: string) => `Total${' '.repeat(COLUMNS - 5 - tail.length)}${tail}`)(` ${pad5(short(bytes / 1.2))}B/s | ${pad5(short(bytes))}B ${'00:00'.padStart(9)}     `)}\n`);
    if (o.download) { say('Complete!\nThe downloaded packages were saved in cache until the next successful transaction.\nYou can remove cached packages by executing \'dnf clean packages\'.\n'); return 0; }
    for (const id of new Set(fetch.map(spec => plan.repo[spec.n]))) {
      const repo = repositories(m).find(one => one.id === id);
      if (!repo?.gpgcheck || o.nogpg) continue;
      const key = keyFor(repo.key ?? '');
      if (!key) throw new Stop(`Error: GPG check FAILED`);
      if (keysOf(m).includes(key)) continue;
      const about = /EPEL/i.test(repo.key ?? '') ? ['3228467C', 'Fedora (epel9) <epel@example.org>', 'FF8A D134 4597 106E CE81 3B91 8A38 72BF 3228 467C'] : /docker/i.test(repo.key ?? '') ? ['621E9F35', 'Docker Release (CE rpm) <docker@example.com>', '060A 61C5 1B55 8A7F 742B 77AA C52F EB6B 621E 9F35'] : ['B86B3716', 'AlmaLinux OS 9 <packager@example.com>', 'BF18 AC28 7617 8908 D6E7 1267 D36C B86C B86B 3716'];
      const bytesKey = 1600;
      say(progress(repo.name, bytesKey, 1_600_000));
      ctx.out(`Importing GPG key 0x${about[0]}:\n Userid     : "${about[1]}"\n Fingerprint: ${about[2]}\n From       : ${(repo.key ?? '').replace('file://', '')}\n`);
      await confirm(ctx, o);
      work(m).keys.push(key);
      ctx.out('Key imported successfully\n');
    }
  }
  say('Running transaction check\nTransaction check succeeded.\nRunning transaction test\nTransaction test succeeded.\nRunning transaction\n');
  const total = adding.length + plan.remove.length + plan.upgrade.length + plan.again.length, digits = String(total).length;
  const columns = ctx.outTty ? COLUMNS - 1 : COLUMNS;
  const row = (word: string, what: string, at: number, of = total) => { const end = `${at}/${of}`.padStart(2 * digits + 1); return say(`  ${word.padEnd(17)}: ${what.slice(0, columns - 23 - end.length).padEnd(columns - 22 - end.length)} ${end} \n`); };
  row('Preparing', '', 1, 1);
  const old = new Map([...plan.upgrade, ...plan.again].map(spec => [spec.n, nevra(current(m, spec.n)!)]));
  const adds = ordered(adding, m), rank_ = (name: string) => [...plan.remove].filter(other => other !== name && needs(specOf(m, other)!).flat().includes(name)).length;
  const gone = plan.remove.map(name => current(m, name)!), drops = [...plan.remove].sort((a, b) => seat(AWAY, a) - seat(AWAY, b) || rank_(a) - rank_(b) || compare(a, b)), going: string[] = [];
  while (drops.length) { const at = drops.findIndex(name => seat(AWAY, name) < 1000 || !drops.some(other => other !== name && needs(specOf(m, other)!).flat().includes(name))); going.push(...drops.splice(Math.max(0, at), 1)); }
  const again = new Set(plan.again.map(spec => spec.n));
  await runTransaction(m, adds, going, {
    auto: new Set([...plan.deps, ...plan.weak]), repo: { ...plan.repo, ...Object.fromEntries([...plan.local].map(name => [name, '@commandline'])) }, warn: text => ctx.out(`${text}\n`),
    step: async (kind, spec, at, before) => { row(kind === 'script' ? 'Running scriptlet' : kind === 'drop' ? 'Erasing' : before ? again.has(spec.n) ? 'Reinstalling' : 'Upgrading' : 'Installing', nevra(spec), at); await ctx.sh.wait(0.08); },
  });
  let at = adds.length + going.length;
  for (const spec of adds.filter(one => old.has(one.n))) row('Cleanup', old.get(spec.n)!, ++at);
  const from = (spec: Spec) => plan.local.has(spec.n) ? '~' : plan.repo[spec.n] ?? spec.p;
  const checks = [...[...adds].sort((a, b) => compare(from(a), from(b)) || compare(a.n, b.n)).flatMap(spec => old.has(spec.n) ? [nevra(spec), old.get(spec.n)!] : [nevra(spec)]), ...gone.map(spec => nevra(spec)).sort(compare)];
  checks.forEach((name, i) => row('Verifying', name, i + 1));
  const names = (list: Spec[]) => list.map(spec => nevra(spec)).sort(compare);
  ctx.out(`\n${[listed('Upgraded', names(plan.upgrade)), listed('Installed', names(plan.install)), listed('Reinstalled', names(plan.again)), listed('Removed', names(gone))].filter(Boolean).join('')}\n`);
  say('Complete!\n');
  remember(ctx, plan, gone);
  return 0;
}
function remember(ctx: Ctx, plan: Plan, gone: Spec[]) {
  const { m } = ctx, done: Deed['done'] = [];
  for (const spec of plan.install) done.push(['Install', spec.n, spec.v, archOf(spec), plan.repo[spec.n] ?? '@commandline', plan.deps.has(spec.n) || plan.weak.has(spec.n) ? 'Dependency' : 'User']);
  for (const spec of plan.upgrade) { done.push(['Upgrade', spec.n, spec.v, archOf(spec), plan.repo[spec.n] ?? spec.p, 'User']); }
  for (const spec of plan.again) done.push(['Reinstall', spec.n, spec.v, archOf(spec), plan.repo[spec.n] ?? spec.p, 'User']);
  for (const spec of gone) done.push(['Removed', spec.n, spec.v, archOf(spec), '@@System', plan.unused.has(spec.n) ? 'Clean' : 'User']);
  const user = m.user(ctx.sh.env('SUDO_USER') ?? 'root');
  work(m).history.push({ at: m.now(), command: (ctx.sh.running?.args ?? '').replace(/^\S+\s*/, ''), done, user: user ? `${user.gecos.replace(/,.*/, '') || user.name} <${user.name}>` : 'root <root>' });
  const stamp = formatIn('Asia/Tokyo', m.now(), '%Y-%m-%dT%H:%M:%S+0900');
  m.append('/var/log/dnf.rpm.log', done.map(([action, name, version, arch]) => `${stamp} SUBDEBUG ${action === 'Install' ? 'Installed' : action === 'Upgrade' ? 'Upgrade' : action === 'Removed' ? 'Erase' : 'Reinstall'}: ${name}-${version}.${arch}\n`).join(''));
  for (const [action, name, version, arch] of done) log(m, 'dnf', `${action === 'Install' ? 'Installed' : action === 'Removed' ? 'Removed' : 'Upgraded'}: ${name}-${version}.${arch}`, { pid: ctx.sh.running?.pid });
}
const root = (ctx: Ctx) => { if (!isRoot(ctx)) throw new Stop('Error: This command has to be run with superuser privileges (under the root user on most systems).'); };

// A word of a command as a package: a name, name.arch, name-version, a file it provides, a glob.
function find(m: Machine, word: string, offers: Map<string, Offered>): Offered[] {
  const plain = offers.get(word) ?? offers.get(word.replace(/\.(x86_64|noarch)$/, ''));
  if (plain) return [plain];
  if (word.startsWith('/')) return [...offers.values()].filter(({ spec }) => programsOf(spec).includes(word) || filesOf(m, spec).includes(word)).slice(0, 1);
  if (/[*?[]/.test(word)) { const re = globRegex(word); return [...offers.values()].filter(({ spec }) => re.test(spec.n)); }
  return [...offers.values()].filter(({ spec }) => [nvra(spec), nevra(spec), nvra(spec).replace(/\.\w+$/, ''), `${spec.n}-${noEpoch(spec.v).split('-')[0]}`].includes(word));
}
const GROUPS: Record<string, { title: string; environment?: boolean; hidden?: boolean; packages: string[]; about: string }> = {
  'server-product-environment': { title: 'Server', environment: true, packages: [], about: 'An integrated, easy-to-manage server.' }, 'minimal-environment': { title: 'Minimal Install', environment: true, packages: [], about: 'Basic functionality.' }, 'workstation-product-environment': { title: 'Workstation', environment: true, packages: [], about: 'Workstation is a user-friendly desktop system for laptops and PCs.' },
  'web-server': { title: 'Basic Web Server', packages: ['httpd', 'mod_lua'], about: 'These tools allow you to run a Web server on the system.' }, 'mariadb': { title: 'MariaDB Database', hidden: true, packages: ['mariadb-server'], about: 'The MariaDB SQL database.' },
  'container-management': { title: 'Container Management', packages: [], about: 'Tools for managing Linux containers' }, development: { title: 'Development Tools', packages: ['git', 'make', 'patch'], about: 'A basic development environment.' }, 'network-tools': { title: 'Network Tools', hidden: true, packages: ['nmap', 'whois'], about: 'Tools for the network.' },
  'headless-management': { title: 'Headless Management', packages: [], about: 'Tools for managing the system without an attached graphical console.' }, 'system-tools': { title: 'System Tools', packages: ['tree', 'zsh'], about: 'This group is a collection of various tools for the system, such as the client for connecting to SMB shares and tools to monitor network traffic.' }, 'security-tools': { title: 'Security Tools', packages: [], about: 'Security tools for integrity and trust verification.' },
};

async function install(ctx: Ctx, o: Options, words: string[], verb: string): Promise<number> {
  const { m } = ctx, plan = emptyPlan();
  root(ctx);
  if (!words.length) throw new Stop(usage(verb, 'PACKAGE [PACKAGE ...]'), 2);
  const repos = await metadata(ctx, o), offers = offered(m, repos), missing: string[] = [];
  for (const word of words) {
    if (/\.rpm$/.test(word) && (word.includes('/') || /^https?:/.test(word) || m.fs.has(word, ROOT, ctx.sh.cwd))) {
      const got = fetchRpm(ctx, word);
      if (typeof got === 'string') throw new Stop(/^https?:/.test(word) ? `Error: Error downloading packages:\n  Status code: 404 for ${word} (IP: 192.0.2.80)` : `Can not load RPM file: ${word}.\nCould not open: ${word}`);
      if (isInstalled(m, got.n)) { if (!o.quiet) ctx.out(`Package ${nvra(current(m, got.n)!)} is already installed.\n`); continue; }
      plan.install.push(got); plan.local.add(got.n);
      continue;
    }
    if (word.startsWith('@')) { groupPackages(word.slice(1)).forEach(name => { if (!isInstalled(m, name) && offers.has(name)) { plan.install.push(offers.get(name)!.spec); plan.repo[name] = offers.get(name)!.repo; } }); continue; }
    const found = find(m, word, offers), here = findPackage(m, word.replace(/\.(x86_64|noarch)$/, ''));
    if (!found.length && !here?.installed) { missing.push(word); if (!o.quiet) none(ctx, word); continue; }
    for (const { spec, repo } of found) {
      const entry = findPackage(m, spec.n);
      if (!entry?.installed) { if (!plan.install.includes(spec)) plan.install.push(spec); plan.repo[spec.n] = repo; continue; }
      if (spec.o === entry.version && spec.v !== entry.version) { plan.upgrade.push(spec); plan.repo[spec.n] = repo; continue; }
      if (!o.quiet) ctx.out(`Package ${nevra(current(m, spec.n)!)} is already installed.\n`);
      entry.auto = false;
    }
  }
  if (missing.length) throw new Stop(`Error: Unable to find a match: ${missing.join(' ')}`);
  resolve(m, plan, offers, o);
  return carryOut(ctx, o, plan);
}
async function remove(ctx: Ctx, o: Options, words: string[]): Promise<number> {
  const { m } = ctx, plan = emptyPlan();
  root(ctx);
  for (const word of words) {
    const re = globRegex(word), hits = installed(m).filter(entry => re.test(entry.name) || word === `${entry.name}.${entry.arch}` || word === nvra(current(m, entry.name)!) || (word.startsWith('/') && entry.files.includes(word)));
    if (!hits.length && !o.quiet) none(ctx, word);
    for (const entry of hits) if (!plan.remove.includes(entry.name)) plan.remove.push(entry.name);
  }
  if (!plan.remove.length) { if (!o.quiet) ctx.out('No packages marked for removal.\n'); return carryOut(ctx, o, plan); }
  for (const name of dependents(m, new Set(plan.remove))) { plan.removeDeps.add(name); plan.remove.push(name); }
  const guarded = plan.remove.filter(name => ['dnf', 'yum', 'sudo', 'systemd', 'setup'].includes(name) && !(name === 'sudo'));
  if (guarded.length) throw new Stop(`Error: \n Problem: The operation would result in removing the following protected packages: ${guarded.sort(compare).join(', ')}\n(try to add '--skip-broken' to skip uninstallable packages or '--nobest' to use not only best candidate packages)`);
  if (o.keep === false) for (const name of leftovers(m, new Set(plan.remove))) { plan.unused.add(name); plan.remove.push(name); }
  return carryOut(ctx, o, plan);
}
async function upgrade(ctx: Ctx, o: Options, words: string[]): Promise<number> {
  const { m } = ctx, plan = emptyPlan();
  root(ctx);
  const offers = offered(m, await metadata(ctx, o)), all = updatesFor(m, offers);
  const res = words.map(word => ({ word, re: globRegex(word) }));
  for (const { word, re } of res) if (![...offers.keys()].some(name => re.test(name)) && !isInstalled(m, word)) { if (!o.quiet) none(ctx, word); throw new Stop('Error: No packages marked for upgrade.'); }
  plan.upgrade = all.filter(spec => !res.length || res.some(({ re }) => re.test(spec.n)));
  // Packages of one source go together.
  for (const spec of [...plan.upgrade]) for (const other of all) if (!plan.upgrade.includes(other) && (needs(spec).flat().includes(other.n) || needs(other).flat().includes(spec.n)) && other.v === spec.v) plan.upgrade.push(other);
  for (const spec of plan.upgrade) plan.repo[spec.n] = offers.get(spec.n)!.repo;
  return carryOut(ctx, o, plan);
}
async function reinstall(ctx: Ctx, o: Options, words: string[]): Promise<number> {
  const { m } = ctx, plan = emptyPlan();
  root(ctx);
  if (!words.length) throw new Stop(usage('reinstall', 'PACKAGE [PACKAGE ...]'), 2);
  const offers = offered(m, await metadata(ctx, o));
  for (const word of words) {
    const got = offers.get(word);
    if (!isInstalled(m, word)) { if (got) ctx.err(`Package ${paint(ctx, word, 'bold')} available, but not installed.\n`); none(ctx, word); continue; }
    if (!got) { ctx.err(`Installed package ${nvra(current(m, word)!)} (from ${findPackage(m, word)!.repo}) not available.\n`); continue; }
    plan.again.push(atVersion(got.spec, findPackage(m, word)!.version)); plan.repo[word] = got.repo;
  }
  if (!plan.again.length) throw new Stop('Error: No packages marked for reinstall.');
  return carryOut(ctx, o, plan);
}

// Looking up
const paintOf = (ctx: Ctx, row: Row): keyof typeof PAINT => !row.entry ? isInstalled(ctx.m, row.spec.n) ? 'newer' : 'there' : row.latest === undefined ? 'extra' : row.latest === row.spec.v ? 'here' : 'old';
function print(ctx: Ctx, title: string, rows: Row[], how?: keyof typeof PAINT) {
  if (!rows.length) return;
  ctx.out(`${title}\n`);
  widths ??= shareColumns([ALL.map(row => `${row.spec.n}.${archOf(row.spec)}`), ALL.map(row => row.spec.v), ALL.map(row => row.repo)], [1, 1, 1], { remainder: 1, total: ctx.outTty ? ctx.sh.host.columns : COLUMNS });
  for (const row of rows) { const name = `${row.spec.n}.${archOf(row.spec)}`, line = cellsLine([[name, -widths[0]], [row.spec.v, -widths[1]], [row.repo, -widths[2]]]), end = Math.max(widths[0], name.length); ctx.out(paint(ctx, line.slice(0, end), how ?? paintOf(ctx, row)) + line.slice(end)); }
}
interface Row { spec: Spec; repo: string; entry?: Package; latest?: string }
let widths: number[] | null = null, ALL: Row[] = [];
async function list(ctx: Ctx, o: Options, words: string[], info: boolean): Promise<number> {
  const { m } = ctx;
  let [kind, ...rest] = words;
  if (!['installed', 'available', 'updates', 'upgrades', 'all', 'extras', 'obsoletes', 'recent', 'autoremove'].includes(kind ?? '')) { rest = words; kind = o.installed ? 'installed' : o.available ? 'available' : o.updates ? 'updates' : 'all'; }
  const offers = kind === 'installed' ? new Map<string, Offered>() : offered(m, await metadata(ctx, o)), res = rest.map(word => globRegex(word)), fits = (name: string, arch: string) => !res.length || res.some(re => re.test(name) || re.test(`${name}.${arch}`));
  const all = offers.size ? offers : offered(m, repositories(m).filter(repo => repo.enabled));
  const sorted = <T extends { spec: Spec }>(rows: T[]) => rows.sort((a, b) => compare(a.spec.n.toLowerCase(), b.spec.n.toLowerCase()));
  const here = kind === 'available' || kind.startsWith('up') ? [] : sorted((kind === 'autoremove' ? leftovers(m).map(name => findPackage(m, name)!) : installed(m)).filter(entry => fits(entry.name, entry.arch)).map(entry => ({ spec: current(m, entry.name)!, repo: fromRepo(entry), entry, latest: all.get(entry.name)?.spec.v })));
  const updates = updatesFor(m, offers).filter(spec => fits(spec.n, archOf(spec))).map(spec => ({ spec, repo: offers.get(spec.n)!.repo }));
  const there = kind === 'all' || kind === 'available' ? sorted([...offers.values()].filter(({ spec }) => fits(spec.n, archOf(spec)) && !isInstalled(m, spec.n))) : [];
  const waiting = kind === 'all' || kind === 'available' ? updates : [];
  if (!here.length && !there.length && !(kind.startsWith('up') ? updates : waiting).length) { if (kind.startsWith('up') && !rest.length) return 0; throw new Stop('Error: No matching Packages to list'); }
  widths = null; ALL = [...here, ...there, ...(kind.startsWith('up') ? updates : waiting)];
  if (info) {
    const show = (title: string, rows: Row[]) => { if (rows.length) ctx.out(`${title}\n${rows.map(row => `${details(ctx, row)}\n`).join('')}`); };
    show('Installed Packages', here); show('Available Packages', [...waiting, ...there]); if (kind.startsWith('up')) show('Available Upgrades', updates);
    return 0;
  }
  print(ctx, 'Installed Packages', here); print(ctx, 'Available Packages', sorted([...waiting, ...there])); if (kind.startsWith('up')) print(ctx, 'Available Upgrades', updates);
  return 0;
}
function details(ctx: Ctx, row: Row): string {
  const { spec, repo, entry } = row;
  const [version, release] = [noEpoch(spec.v).slice(0, noEpoch(spec.v).lastIndexOf('-')), spec.v.slice(spec.v.lastIndexOf('-') + 1)], epoch = /^(\d+):/.exec(spec.v)?.[1];
  const columns = ctx.sh.host.columns, words = (spec.desc ?? `${spec.t}.`).split('\n\n').flatMap(paragraph => fold(paragraph.replace(/\n/g, ' '), columns - 15).concat('')).slice(0, -1);
  const line = (key: string, value: string) => `${key.padEnd(13)}: ${value}\n`;
  return `${line('Name', paint(ctx, spec.n, paintOf(ctx, row)))}${epoch ? line('Epoch', epoch) : ''}${line('Version', version)}${line('Release', release)}${line('Architecture', archOf(spec))}${line('Size', short(entry ? spec.k : spec.b))}${line('Source', `${spec.src ?? spec.n}-${noEpoch(spec.v)}.src.rpm`)}${line('Repository', entry ? '@System' : repo)}${entry ? line('From repo', repo.replace(/^@/, '')) : ''}${line('Summary', spec.t)}${spec.h ? line('URL', spec.h) : ''}${line('License', spec.l ?? '')}${words.map((text, i) => i ? `${' '.repeat(13)}: ${text}\n` : line('Description', text)).join('')}`;
}
function fold(text: string, width: number): string[] {
  const out = [''];
  for (const word of text.split(' ')) { if (!out.at(-1)) out[out.length - 1] = word; else if (out.at(-1)!.length + 1 + word.length <= width) out[out.length - 1] += ` ${word}`; else out.push(word); }
  return out;
}
async function search(ctx: Ctx, o: Options, words: string[]): Promise<number> {
  const { m } = ctx;
  const every = words[0] === 'all' && words.length > 1, keys = every ? words.slice(1) : words;
  if (!keys.length) throw new Stop(usage('search', '[--all] KEYWORD [KEYWORD ...]', 'KEYWORD'), 2);
  const offers = offered(m, await metadata(ctx, o)), all = new Map<string, Spec>([...installed(m).map(entry => current(m, entry.name)!), ...[...offers.values()].map(one => one.spec)].map(spec => [spec.n, spec]));
  const has = (text: string | undefined, key: string) => Boolean(text) && (/[*?[]/.test(key) ? globRegex(key.toLowerCase()).test(text!.toLowerCase()) : text!.toLowerCase().includes(key.toLowerCase()));
  const found = new Map<string, Spec[]>();
  for (const spec of [...all.values()].sort((a, b) => compare(a.n, b.n))) {
    if (!keys.every(key => has(spec.n, key) || has(spec.t, key) || (every && (has(spec.desc, key) || has(spec.h, key))))) continue;
    const name = keys.some(key => has(spec.n, key)), about = keys.some(key => has(spec.t, key)), exact = !about && keys.every(key => spec.n.toLowerCase() === key.toLowerCase());
    const title = `${exact ? 'Name Exactly' : name && about ? 'Name & Summary' : name ? 'Name' : about ? 'Summary' : 'Description'} Matched: ${keys.join(', ')}`;
    found.set(title, [...found.get(title) ?? [], spec]);
  }
  if (!found.size) { ctx.out('No matches found.\n'); return 0; }
  const light = (text: string) => !ctx.outTty ? text : text.replace(new RegExp(keys.map(key => key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'gi'), hit => paint(ctx, hit, 'match'));
  const order = ['Name Exactly', 'Name & Summary', 'Name Matched', 'Summary', 'Description'];
  for (const title of [...found.keys()].sort((a, b) => order.findIndex(word => a.startsWith(word)) - order.findIndex(word => b.startsWith(word)))) {
    const text = ` ${title} `, left = Math.floor((ctx.sh.host.columns - text.length) / 2);
    ctx.out(`${'='.repeat(left)}${text}${'='.repeat(ctx.sh.host.columns - text.length - left)}\n${found.get(title)!.map(spec => `${light(spec.n)}.${archOf(spec)} : ${light(spec.t)}\n`).join('')}`);
  }
  return 0;
}
async function provides(ctx: Ctx, o: Options, words: string[]): Promise<number> {
  const { m } = ctx;
  if (!words.length) throw new Stop(usage('provides', 'PROVIDE [PROVIDE ...]'), 2);
  const offers = offered(m, await metadata(ctx, o));
  let hits = 0;
  for (const word of words) {
    const re = globRegex(word), row = (spec: Spec, repo: string, how: string) => { hits++; ctx.out(`${nevra(spec)} : ${spec.t}\nRepo        : ${repo}\nMatched from:\n${how}\n\n`); };
    const both = /^\/s?bin\//.test(word) ? [word, `/usr${word}`] : [word], matches = (path: string) => both.includes(path) || re.test(path);
    const own = word.startsWith('/') ? ownersOf(m, both.at(-1)!) : [];
    const rows = [...offers.values()].map(({ spec, repo }) => ({ spec, repo, files: filesOf(m, spec) }));
    rows.push(...installed(m).map(entry => ({ spec: current(m, entry.name)!, repo: '@System', files: entry.files })));
    for (const { spec, repo, files } of rows.sort((a, b) => compare(a.spec.n, b.spec.n) || compare(a.repo, b.repo))) {
      if (libraries(spec).includes(word)) { row(spec, repo, `Provide    : ${word}`); continue; }
      if (re.test(spec.n)) { row(spec, repo, `Provide    : ${spec.n} = ${spec.v}`); continue; }
      const path = own.length && !/[*?[]/.test(word) ? own.includes(spec.n) ? both.at(-1)! : undefined : files.find(matches);
      if (path) row(spec, repo, `Filename    : ${path}`);
    }
  }
  if (!hits) throw new Stop('Error: No matches found. If searching for a file, try specifying the full path or using a wildcard prefix ("*/") at the beginning.');
  return 0;
}
async function repoquery(ctx: Ctx, o: Options, words: string[]): Promise<number> {
  const { m } = ctx, offers = o.installed ? new Map(installed(m).map(entry => [entry.name, { spec: current(m, entry.name)!, repo: '@System' }])) : offered(m, await metadata(ctx, o)), out = new Set<string>();
  for (const { spec } of words.length ? words.flatMap(word => find(m, word, offers)) : offers.values()) {
    if (o.list) filesOf(m, spec).forEach(path => out.add(path)); else if (o.requires) needs(spec).forEach(group => out.add(group[0])); else out.add(`${spec.n}-${/^\d+:/.test(spec.v) ? spec.v : `0:${spec.v}`}.${archOf(spec)}`);
  }
  ctx.out([...out].sort(compare).map(line => `${line}\n`).join(''));
  return 0;
}
async function deplist(ctx: Ctx, o: Options, words: string[]): Promise<number> {
  const { m } = ctx, offers = offered(m, await metadata(ctx, o));
  ctx.out(words.flatMap(word => find(m, word, offers)).sort((a, b) => compare(a.spec.n, b.spec.n)).map(({ spec }) => `package: ${nevra(spec)}\n${needs(spec).map(group => { const by = offers.get(group[0])?.spec ?? current(m, group[0]); return `  dependency: ${group[0]}\n${by ? `   provider: ${nevra(by)}\n` : ''}`; }).join('')}`).join('\n'));
  return 0;
}
function repolist(ctx: Ctx, o: Options, words: string[]): number {
  const all = o.all || words.includes('all') || words.includes('--all'), off = words.includes('disabled') || o.set === 'disabled', rows = repositories(ctx.m).filter(repo => all || repo.enabled !== off);
  if (!rows.length) { if (!off) ctx.out('No repositories available\n'); return 0; }
  const status = (repo: Repo) => repo.enabled ? 'enabled' : 'disabled', last = Math.max(...rows.map(repo => status(repo).length)), columns = ctx.sh.host.columns;
  let id = Math.max('repo id'.length, ...rows.map(repo => repo.id.length)), name = Math.max('repo name'.length, ...rows.map(repo => repo.name.length));
  let left = columns - (all ? id + last + 2 : id + 1);
  if (left < name) name = left; else { left -= name; id += Math.floor(left / 2); name += left - Math.floor(left / 2); }
  const cut = (text: string, width: number) => text.slice(0, width).padEnd(width);
  ctx.out(`${cut('repo id', id)} ${all ? `${cut('repo name', name)} status` : 'repo name'}\n`);
  for (const repo of rows) ctx.out(`${cut(repo.id, id)} ${all ? `${cut(repo.name, name)} ${status(repo)}` : repo.name}\n`);
  return 0;
}
async function groups(ctx: Ctx, o: Options, words: string[]): Promise<number> {
  const { m } = ctx, [verb = 'summary', ...rest] = words;
  if (verb === 'list' || verb === 'summary') {
    await metadata(ctx, o);
    const has = (id: string) => GROUPS[id].packages.length > 0 && GROUPS[id].packages.every(name => isInstalled(m, name)), names = Object.keys(GROUPS), hidden = rest.includes('hidden') || rest.includes('--hidden');
    const section = (title: string, ids: string[]) => { if (ids.length) ctx.out(`${title}:\n${ids.map(id => `   ${GROUPS[id].title}\n`).join('')}`); };
    section('Available Environment Groups', names.filter(id => GROUPS[id].environment)); section('Installed Groups', names.filter(id => !GROUPS[id].environment && has(id))); section('Available Groups', names.filter(id => !GROUPS[id].environment && !has(id) && (hidden || !GROUPS[id].hidden)));
    return 0;
  }
  const picked = rest.map(word => ({ word, id: Object.keys(GROUPS).find(id => id === word.toLowerCase() || GROUPS[id].title.toLowerCase() === word.toLowerCase()) }));
  if (verb === 'info') {
    await metadata(ctx, o);
    for (const { word, id } of picked) { if (!id) { ctx.err(`Warning: Group ${word} does not exist.\n`); continue; } ctx.out(`Group: ${GROUPS[id].title}\n Description: ${GROUPS[id].about}\n Mandatory Packages:\n${GROUPS[id].packages.map(name => `   ${name}\n`).join('')}`); }
    return 0;
  }
  if (verb !== 'install' && verb !== 'remove') return unsupported(ctx, `group ${verb}`);
  if (verb === 'remove') return remove(ctx, o, picked.flatMap(({ id }) => id ? GROUPS[id].packages : []));
  root(ctx);
  const offers = offered(m, await metadata(ctx, o)), plan = emptyPlan();
  for (const { word, id } of picked) if (!id) { ctx.err(`Module or Group '${word}' is not available.\n`); throw new Stop('Error: Nothing to do.'); } else for (const name of GROUPS[id].packages) { const got = offers.get(name); if (got && !isInstalled(m, name)) { plan.install.push(got.spec); plan.repo[name] = got.repo; } }
  resolve(m, plan, offers, o);
  return carryOut(ctx, o, plan);
}
const groupPackages = (word: string) => Object.entries(GROUPS).find(([id, group]) => id === word.toLowerCase() || group.title.toLowerCase() === word.toLowerCase())?.[1].packages ?? [];
async function history(ctx: Ctx, o: Options, words: string[]): Promise<number> {
  const { m } = ctx, { history: deeds } = work(m), [verb = 'list', ...rest] = words;
  const pick = (word: string | undefined) => { const id = !word || word === 'last' ? deeds.length : /^last-(\d+)$/.test(word) ? deeds.length - Number(word.slice(5)) : Number(word); if (!deeds[id - 1]) throw new Stop(`Error: Transaction ID "${word ?? 'last'}" not found.`); return { id, deed: deeds[id - 1] }; };
  const say = (action: string) => ({ Install: 'I', Upgrade: 'U', Removed: 'E', Reinstall: 'R' } as Record<string, string>)[action];
  if (verb === 'list') {
    if (!deeds.length) { ctx.out('No transactions\n'); return 0; }
    const width = ctx.sh.host.columns > 79 ? ctx.sh.host.columns - 55 : 24;
    ctx.out(`ID     | ${'Command line'.padEnd(width)} | ${'Date and time'.padEnd(16)} | ${'Action(s)'.padEnd(14)} | Altered\n${'-'.repeat(6 + 3 + width + 3 + 16 + 3 + 14 + 3 + 7)}\n`);
    [...deeds].map((deed, i) => ({ deed, id: i + 1 })).filter(({ deed, id }) => !rest.length || rest.some(word => word === String(id) || (word === 'last' && id === deeds.length) || deed.done.some(([, name]) => name === word))).reverse().forEach(({ deed, id }) => { const kinds = [...new Set(deed.done.map(([action]) => action))]; ctx.out(`${String(id).padStart(6)} | ${deed.command.slice(0, width).padEnd(width)} | ${formatIn('Asia/Tokyo', deed.at, '%Y-%m-%d %H:%M')} | ${(kinds.length > 1 ? kinds.map(say).sort().join(', ') : kinds[0] ?? '').padEnd(14)} | ${String(deed.done.length).padStart(4)}   \n`); });
    return 0;
  }
  if (verb === 'info') {
    if (/^\d+$/.test(rest[0] ?? '') && !deeds[Number(rest[0]) - 1]) return 0;
    const { id, deed } = pick(rest[0]), line = (key: string, value: string) => `${key.padEnd(15)}: ${value}\n`, at = formatIn('Asia/Tokyo', deed.at, '%a %b %e %H:%M:%S %Y'), hash = (n: number) => Array.from({ length: 64 }, (_, i) => '0123456789abcdef'[(id * 7919 + n * 104729 + i * i * 31 + i * 17) % 16]).join('');
    ctx.out(`${line('Transaction ID', String(id))}${line('Begin time', at)}${line('Begin rpmdb', hash(1))}${line('End time', `${at} (0 seconds)`)}${line('End rpmdb', hash(2))}${line('User', deed.user)}${line('Return-Code', 'Success')}${line('Releasever', '9')}${line('Command Line', deed.command)}${line('Persistence', 'Persist')}${line('Comment', '')}Packages Altered:\n`);
    const w = Math.max(...deed.done.map(([action]) => action.length));
    for (const [action, name, version, arch, repo] of [...deed.done].sort((a, b) => compare(a[0], b[0]) || compare(a[1], b[1]))) ctx.out(`    ${action.padEnd(w)} ${name}-${version}.${arch} ${repo.startsWith('@') ? repo : `@${repo}`}\n`);
    return 0;
  }
  if (verb === 'undo' || verb === 'rollback') {
    root(ctx);
    const offers = offered(m, await metadata(ctx, o)), { id, deed } = pick(rest[0]), plan = emptyPlan();
    for (const one of verb === 'undo' ? [deed] : deeds.slice(id)) for (const [action, name] of one.done) { if (action === 'Install' && isInstalled(m, name)) plan.remove.push(name); if (action === 'Removed' && !isInstalled(m, name)) { const got = offers.get(name); if (!got) throw new Stop(`Error: The following problems occurred while running a transaction:\n  Cannot find rpm nevra "${name}".`); plan.install.push(got.spec); plan.repo[name] = got.repo; } }
    return carryOut(ctx, o, plan);
  }
  if (['redo', 'userinstalled', 'store', 'replay'].includes(verb)) { if (verb === 'userinstalled') { ctx.out(`Packages installed by user\n${installed(m).filter(entry => !entry.auto).map(entry => `${nvra(current(m, entry.name)!)}\n`).join('')}`); return 0; } return unsupported(ctx, `history ${verb}`); }
  const about = deeds.map((deed, i) => ({ deed, i })).filter(({ deed }) => deed.done.some(([, name]) => name === verb));
  if (!about.length) ctx.out(`No transaction which manipulates package '${verb}' was found.\n`);
  return 0;
}
function config(ctx: Ctx, o: Options, words: string[]): number {
  const { m } = ctx;
  if (o.set === 'add') {
    root(ctx);
    for (const url of words) {
      ctx.out(`Adding repo from: ${url}\n`);
      const file = /\.repo$/.test(url), name = url.replace(/^\w+:\/\//, '').replace(/\/$/, '').replace(/[^\w.-]/g, '_');
      if (!file) { m.put(`/etc/yum.repos.d/${name}.repo`, `[${name}]\nname=created by dnf config-manager from ${url}\nbaseurl=${url}\nenabled=1\n`); continue; }
      const why = offline(m, url);
      if (why || !(hostIn(url) === 'files.example.net' && /docker-ce\.repo$/.test(url))) { ctx.err(why ? `Curl error (6): Couldn't resolve host name for ${url} [Could not resolve host: ${hostIn(url)}]\nError: Configuration of repo failed\n` : `Status code: 404 for ${url} (IP: 198.51.100.7)\nError: Configuration of repo failed\n`); return 1; }
      m.put('/etc/yum.repos.d/docker-ce.repo', DOCKER_REPO);
    }
    return 0;
  }
  if (!o.set && !words.length) { for (const repo of repositories(m).filter(one => one.enabled)) ctx.out(`${`= repo: ${repo.id} =`.padStart(40 + Math.floor(repo.id.length / 2)).padEnd(79, '=')}\n[${repo.id}]\nname = ${repo.name}\n${repo.list ? 'mirrorlist' : 'baseurl'} = ${repo.url}\nenabled = 1\ngpgcheck = ${repo.gpgcheck ? 1 : 0}\n`); return 0; }
  root(ctx);
  const all = repositories(m), wanted = words.flatMap(word => word.split(','));
  if (!wanted.length) throw new Stop('Error: one of the following arguments is required: --add-repo --set-enabled --set-disabled');
  for (const id of wanted) if (!all.some(repo => globRegex(id).test(repo.id))) throw new Stop(`Error: No matching repo to modify: ${wanted.join(', ')}.`);
  for (const repo of all) if (wanted.some(id => globRegex(id).test(repo.id))) {
    let inside = false;
    m.put(repo.file, m.text(repo.file).split('\n').map(line => { const head = /^\[(.+)\]/.exec(line); if (head) inside = head[1] === repo.id; return inside && /^enabled\s*=/.test(line) ? `enabled=${o.set === 'enabled' ? 1 : 0}` : line; }).join('\n'));
  }
  return 0;
}

const FLAGS = '-c CONFIG_FILE|-q|-v|--version|--installroot PATH|--nodocs|--noplugins|--enableplugin PLUGIN|--disableplugin PLUGIN|--releasever RELEASEVER|--releasever-major RELEASEVER_MAJOR|--releasever-minor RELEASEVER_MINOR|--setopt SETOPTS|--skip-broken|-h|--allowerasing|-b @ --nobest|-C|-R MINUTES|-d DEBUG_LEVEL|--debugsolver|--showduplicates|-e ERRORLEVEL|--obsoletes|--rpmverbosity DEBUG_LEVEL_NAME|-y|--assumeno|--enablerepo REPO|--disablerepo REPO @ --repo REPO|--enable @ --disable|-x PACKAGE|--disableexcludes {all, main, REPOID}|--repofrompath REPO,PATH|--noautoremove|--nogpgcheck|--color COLOR|--refresh|-4|-6|--destdir DESTDIR|--downloadonly|--transient|--comment COMMENT|--bugfix|--enhancement|--newpackage|--security|--advisory ADVISORY|--bz BUGZILLA|--cve CVES|--sec-severity {Critical,Important,Moderate,Low}|--forcearch ARCH';
function usage(verb: string, args: string, wants = args.split(' ')[0]): string {
  const extra: string[] = args.match(/\[--[^\]]*\]/g) ?? [], start = `usage: ${called} ${verb} `, wrap = (parts: string[]) => { const lines = ['']; for (const part of parts) { const now = lines.at(-1)!; if (now && start.length + now.length + 1 + part.length > COLUMNS - 2) lines.push(part); else lines[lines.length - 1] = now ? `${now} ${part}` : part; } return lines; };
  return `${start}${[...wrap(FLAGS.split('|').map(flag => `[${flag.replace('@', '|')}]`).concat(extra)), ...wrap(args.match(/\[[^\]]*\]|\S+/g)?.filter(part => !extra.includes(part)) ?? [])].join(`\n${' '.repeat(start.length)}`)}\n${called} ${verb}: error: ${wants.startsWith('argument') ? wants : `the following arguments are required: ${wants}`}`;
}
// dnf or yum, as it was called.
let called = 'dnf';
const KINDS = '{metadata,packages,dbcache,expire-cache,all} [{metadata,packages,dbcache,expire-cache,all} ...]';
const COMMANDS = `usage: dnf [options] COMMAND

List of Main Commands:

alias                     List or create command aliases
autoremove                remove all unneeded packages that were originally installed as dependencies
check                     check for problems in the packagedb
check-update              check for available package upgrades
clean                     remove cached data
downgrade                 Downgrade a package
group                     display, or use, the groups information
help                      display a helpful usage message
history                   display, or use, the transaction history
info                      display details about a package or group of packages
install                   install a package or packages on your system
list                      list a package or groups of packages
makecache                 generate the metadata cache
provides                  find what package provides the given value
reinstall                 reinstall a package
remove                    remove a package or packages from your system
repolist                  display the configured software repositories
repoquery                 search for packages matching keyword
search                    search package details for the given string
upgrade                   upgrade a package or packages on your system

List of Plugin Commands:

config-manager            manage dnf configuration options and repositories
download                  Download package to current directory
（練習用に短くしてあります）
`;
const VALUE = new Set(['--enablerepo', '--disablerepo', '--repo', '--repoid', '--setopt', '--releasever', '--installroot', '--exclude', '-x', '-c', '--config', '--add-repo', '--set-enabled', '--set-disabled', '--destdir', '--downloaddir', '--comment', '-d', '-e', '--color', '--advisory', '--whatrequires', '--whatprovides']);
async function dnf(ctx: Ctx, args: string[]): Promise<number> {
  const o: Options = { yes: false, no: false, quiet: false, enable: [], disable: [], only: [], refresh: false, weak: true, nogpg: false, installed: false, available: false, all: false, updates: false, list: false, requires: false, cache: false, download: false, set: '', save: false, keep: false }, words: string[] = [];
  let into = '';
  for (let i = 0; i < args.length; i++) {
    let arg = args[i], value: string | undefined;
    if (!arg.startsWith('-') || arg === '-') { words.push(arg); continue; }
    const eq = /^(--[\w-]+)=(.*)$/.exec(arg);
    if (eq) { arg = eq[1]; value = eq[2]; } else if (VALUE.has(arg) && !(arg.startsWith('--set-'))) value = args[++i];
    switch (arg) {
      case '-y': case '--assumeyes': o.yes = true; break;
      case '--assumeno': o.no = true; break;
      case '-q': case '--quiet': o.quiet = true; break;
      case '--enablerepo': o.enable.push(...(value ?? '').split(',')); break;
      case '--disablerepo': o.disable.push(...(value ?? '').split(',')); break;
      case '--repo': case '--repoid': o.only.push(...(value ?? '').split(',')); break;
      case '--refresh': o.refresh = true; break;
      case '-C': case '--cacheonly': o.cache = true; break;
      case '--nogpgcheck': o.nogpg = true; break;
      case '--installed': o.installed = true; break; case '--available': o.available = true; break; case '--upgrades': case '--updates': o.updates = true; break;
      case '--all': o.all = true; break; case '--enabled': break; case '--disabled': o.set = 'disabled'; break;
      case '-l': case '--list': o.list = true; break; case '--requires': o.requires = true; break;
      case '--downloadonly': o.download = true; break; case '--destdir': case '--downloaddir': into = value ?? ''; break;
      case '--setopt': if (/^install_weak_deps=(0|false|no)$/i.test(value ?? '')) o.weak = false; if (/^clean_requirements_on_remove=(0|false|no)$/i.test(value ?? '')) o.keep = true; break;
      case '--noautoremove': o.keep = true; break;
      case '--set-enabled': case '--enable': o.set = 'enabled'; if (value) words.push(value); break;
      case '--set-disabled': case '--disable': o.set = 'disabled'; if (value) words.push(value); break;
      case '--add-repo': o.set = 'add'; if (value) words.push(value); break;
      case '--save': o.save = true; break;
      case '--version': ctx.out('4.14.0\n  Installed: dnf-0:4.14.0-25.el9.alma.1.noarch at Tue Dec  1 01:00:00 2026\n  Built    : AlmaLinux Packaging Team <packager@example.com> at Tue Apr  8 03:21:40 2025\n\n  Installed: rpm-0:4.16.1.3-37.el9.x86_64 at Tue Dec  1 01:00:00 2026\n  Built    : AlmaLinux Packaging Team <packager@example.com> at Tue Apr  8 03:21:40 2025\n'); return 0;
      case '-h': case '--help': ctx.out(COMMANDS); return 0;
      case '-v': case '--verbose': case '-b': case '--best': case '--nobest': case '--skip-broken': case '--allowerasing': case '--color': case '--releasever': case '-4': case '-6': case '--showduplicates': case '--hidden': if (arg === '--hidden') words.push(arg); break;
      default:
        if (/^-[yqCvb46]{2,}$/.test(arg)) { args.splice(i + 1, 0, ...[...arg.slice(1)].map(c => `-${c}`)); break; }
        return unsupported(ctx, arg);
    }
  }
  const [verb, ...rest] = words, { m } = ctx;
  called = /^(?:\S*\/)?yum\b/.test(ctx.sh.running?.args ?? '') ? 'yum' : 'dnf';
  try {
    const known = (id: string) => repositories(m).some(repo => globRegex(id).test(repo.id)), lost = [...o.only, ...o.enable].find(id => !known(id));
    if (lost !== undefined && verb) throw new Stop(`Error: Unknown repo: '${lost}'`);
    for (const id of o.disable) if (!known(id)) ctx.err(`No repository match: ${id}\n`);
    switch (verb) {
      case undefined: ctx.out(COMMANDS); return 0;
      case 'help': ctx.out(COMMANDS); return 0;
      case 'install': case 'in': case 'localinstall': return await install(ctx, o, rest, 'install');
      case 'remove': case 'erase': case 'rm': return await remove(ctx, o, rest);
      case 'upgrade': case 'update': case 'up': case 'distro-sync': return await upgrade(ctx, o, rest);
      case 'reinstall': return await reinstall(ctx, o, rest);
      case 'autoremove': { root(ctx); await metadata(ctx, o); const plan = emptyPlan(); for (const name of leftovers(m)) { plan.remove.push(name); plan.unused.add(name); } return await carryOut(ctx, o, plan); }
      case 'check-update': case 'check-upgrade': {
        const offers = offered(m, await metadata(ctx, o)), all = updatesFor(m, offers).filter(spec => !rest.length || rest.some(word => globRegex(word).test(spec.n)));
        if (!all.length) return 0;
        ALL = all.map(spec => ({ spec, repo: offers.get(spec.n)!.repo })); widths = null;
        print(ctx, '', ALL, 'add');
        return 100;
      }
      case 'list': case 'ls': return await list(ctx, o, rest, false);
      case 'info': return await list(ctx, o, rest, true);
      case 'search': case 'se': return await search(ctx, o, o.all ? ['all', ...rest] : rest);
      case 'provides': case 'whatprovides': return await provides(ctx, o, rest);
      case 'repoquery': case 'rq': return await repoquery(ctx, o, rest);
      case 'deplist': return await deplist(ctx, o, rest);
      case 'repolist': case 'repoinfo': return repolist(ctx, o, rest);
      case 'group': case 'groups': return await groups(ctx, o, rest);
      case 'grouplist': return await groups(ctx, o, ['list', ...rest]); case 'groupinstall': return await groups(ctx, o, ['install', ...rest]);
      case 'history': return await history(ctx, o, rest);
      case 'config-manager': return config(ctx, o, rest);
      case 'makecache': { o.refresh = Object.keys(work(m).metadata).length === 0 || o.refresh; await metadata(ctx, o); ctx.out('Metadata cache created.\n'); return 0; }
      case 'clean': {
        if (!rest.length) throw new Stop(usage('clean', KINDS, 'type'), 2);
        const wrong = rest.find(word => !['metadata', 'packages', 'dbcache', 'expire-cache', 'all'].includes(word));
        if (wrong) throw new Stop(usage('clean', KINDS, `argument type: invalid choice: '${wrong}' (choose from 'metadata', 'packages', 'dbcache', 'expire-cache', 'all')`), 2);
        const w = work(m), had = Object.keys(w.metadata).length;
        if (rest.includes('expire-cache')) ctx.out('Cache was expired\n');
        if (!rest.includes('packages') && !rest.includes('dbcache')) w.metadata = {};
        ctx.out(`${rest.includes('all') || rest.includes('metadata') ? had * 5 : 0} files removed\n`);
        return 0;
      }
      case 'download': {
        const offers = offered(m, await metadata(ctx, o)), to = into || ctx.sh.cwd;
        for (const word of rest) if (!find(m, word, offers).length) { ctx.err(`No package ${word} available.\nExiting due to strict setting.\n`); throw new Stop(`Error: No package ${word} available.`); }
        const all = rest.flatMap(word => find(m, word, offers));
        for (const [i, { spec }] of all.entries()) { await ctx.sh.wait(0.2); ctx.out(progress(`${all.length > 1 ? `(${i + 1}/${all.length}): ` : ''}${nvra(spec)}.rpm`, spec.b, spec.b * 2 + 600_000)); saveRpm(m, ctx.sh.path(to), spec, ctx.sh.cred); }
        return 0;
      }
      case 'mark': {
        root(ctx);
        for (const name of rest.slice(1)) { const entry = findPackage(m, name); if (!entry?.installed) { ctx.err(`Error:\nPackage ${name} is not installed.\n`); return 1; } entry.auto = rest[0] === 'remove'; ctx.out(`${nevra(current(m, name)!)} ${rest[0] === 'remove' ? 'unmarked as user installed' : 'marked as user installed'}.\n`); }
        return 0;
      }
      case 'check': {
        const lacking = installed(m).flatMap(entry => needs(specOf(m, entry.name)!).filter(group => group.some(name => catalog(m).has(name)) && !group.some(name => isInstalled(m, name))).map(group => `${nvra(current(m, entry.name)!)} has missing requires of ${group[0]}`));
        if (!lacking.length) return 0;
        ctx.out(lacking.map(line => `${line}\n`).join(''));
        throw new Stop(`Error: Check discovered ${lacking.length} problem(s)`);
      }
      case 'module': case 'alias': case 'shell': case 'swap': case 'updateinfo': case 'downgrade': case 'copr': case 'builddep': case 'needs-restarting': case 'system-upgrade': case 'reposync': case 'versionlock': case 'debuginfo-install': case 'changelog': return unsupported(ctx, verb);
    }
  } catch (error) {
    if (!(error instanceof Stop)) throw error;
    ctx.err(`${error.message}\n`);
    return error.status;
  }
  ctx.err(`No such command: ${verb}. Please use /usr/bin/${called} --help\nIt could be a ${called.toUpperCase()} plugin command, try: "${called} install 'dnf-command(${verb})'"\n`);
  return 1;
}
programs({ dnf });
