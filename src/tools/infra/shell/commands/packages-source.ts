// Where Ubuntu's packages come from: /etc/apt/sources.list and sources.list.d, the servers they name, the lists apt keeps of them, and
// .deb files.
import type { Machine } from '../machine.ts';
import { findPackage, lookup, nameServer, reach, route } from '../state.ts';
import { byteLength, ROOT, type Inode } from '../vfs.ts';
import { catalog, specOf, type Archive, type Spec } from './packages-model.ts';

export interface Source { uri: string; suite: string; comps: string[]; signed?: string; file: string }
const LISTS = '/var/lib/apt/lists';

// Reads every source file; the first fault stops apt.
export function sources(m: Machine): { list: Source[]; error?: string } {
  const list: Source[] = [];
  const names = (dir: string) => { const node = m.fs.has(dir); return node?.type === 'd' ? m.fs.list(node).map(name => `${dir}/${name}`) : []; };
  for (const file of ['/etc/apt/sources.list', ...names('/etc/apt/sources.list.d')]) {
    if (m.fs.has(file)?.type !== 'f') continue;
    if (file.endsWith('.list')) {
      for (const [n, raw] of m.text(file).split('\n').entries()) {
        const line = raw.replace(/#.*/, '').trim();
        if (!line) continue;
        const type = line.split(/\s+/)[0];
        if (type !== 'deb' && type !== 'deb-src') return { list, error: `E: Type '${type}' is not known on line ${n + 1} in source list ${file}` };
        const options = /^\S+\s+\[([^\]]*)\]/.exec(line)?.[1] ?? '';
        const [uri, suite, ...comps] = line.replace(/^\S+\s+(\[[^\]]*\]\s*)?/, '').split(/\s+/).filter(Boolean);
        const wrong = (what: string) => ({ list, error: `E: Malformed entry ${n + 1} in list file ${file} (${what})` });
        if (!uri || !/^(https?|file|cdrom):/.test(uri)) return wrong('URI parse');
        if (!suite) return wrong('Suite');
        if (!comps.length && !suite.endsWith('/')) return wrong('Component');
        // A repository without suites ("… /").
        const flat = suite === '/';
        if (type === 'deb') list.push({ uri: uri.replace(/\/?$/, '/'), suite: flat ? '' : suite, comps: flat ? [''] : comps, signed: /signed-by=(\S+)/.exec(options)?.[1], file });
      }
    } else if (file.endsWith('.sources')) {
      const stanzas = m.text(file).split('\n').filter(line => !line.startsWith('#')).join('\n').split(/\n\s*\n/).filter(text => text.trim());
      for (const [n, text] of stanzas.entries()) {
        const fields: Record<string, string> = {};
        let key = '';
        for (const line of text.split('\n')) { const hit = /^([\w-]+):\s*(.*)$/.exec(line); if (hit) fields[key = hit[1].toLowerCase()] = hit[2]; else if (key) fields[key] += ` ${line.trim()}`; }
        if (/^(no|false|0)$/i.test(fields.enabled ?? '')) continue;
        const wrong = (what: string) => ({ list, error: `E: Malformed entry ${n + 1} in sources file ${file} (${what})` });
        if (!fields.types) return wrong('Types');
        if (!fields.uris) return wrong('URI');
        if (!fields.suites) return wrong('Suite');
        const comps = (fields.components ?? '').split(/\s+/).filter(Boolean);
        if (!comps.length && !fields.suites.trim().endsWith('/')) return wrong('Component');
        if (!fields.types.split(/\s+/).includes('deb')) continue;
        for (const uri of fields.uris.split(/\s+/).filter(Boolean)) for (const suite of fields.suites.split(/\s+/).filter(Boolean)) list.push({ uri: uri.replace(/\/?$/, '/'), suite, comps, signed: fields['signed-by']?.split(/\s+/)[0], file });
      }
    }
  }
  return { list };
}
export const hostOf = (uri: string) => /^\w+:\/\/([^/:]+)/.exec(uri)?.[1] ?? '';
export const listName = (source: Source, comp: string) => `${LISTS}/${source.uri.replace(/^\w+:\/\//, '').replace(/\/$/, '').replace(/\//g, '_')}_dists_${source.suite}_${comp ? `${comp}_binary-amd64_Packages` : 'InRelease'}`;

// The servers apt and dnf know, which this imitation does not hold a page of: they answer while the name server and the way out do.
const MIRROR = '192.0.2.80';
export const isMirror = (host: string) => /^((\w+\.)?(archive|security|ports)\.ubuntu\.com|mirrors\.almalinux\.org|repo\.almalinux\.org|mirrors\.fedoraproject\.org|ppa\.launchpadcontent\.net|registry-1\.docker\.io)$/.test(host);
// Null when the server answers, else why not, as apt words it.
export function unreachable(m: Machine, host: string, port = 80): string | null {
  if (isMirror(host)) {
    const known = m.text('/etc/hosts').split('\n').some(line => line.replace(/#.*/, '').trim().split(/\s+/).slice(1).includes(host));
    if (known) return `Could not connect to ${host}:${port} (${lookup(m, host)}). - connect (111: Connection refused)`;
    if (!nameServer(m)) return `Temporary failure resolving '${host}'`;
    const way = route(m, MIRROR);
    if (!way) return `Cannot initiate the connection to ${host}:${port} (${MIRROR}). - connect (101: Network is unreachable)`;
    return way.proto === 'dead' ? `Could not connect to ${host}:${port} (${MIRROR}). - connect (113: No route to host)` : null;
  }
  if (!nameServer(m) && !lookup(m, host)) return `Temporary failure resolving '${host}'`;
  const got = reach(m, host, port);
  if (got.ok) return null;
  return got.why === 'dns' ? `Could not resolve '${host}'` : got.why === 'refused' ? `Could not connect to ${host}:${port} (${got.ip}). - connect (111: Connection refused)` : `Could not connect to ${host}:${port} (${got.ip}), connection timed out`;
}

// What a source offers: the part of the catalogue its suite and component hold.
export type Shelf = 'n' | 'u' | 's' | 'b' | 'docker' | 'k8s';
// The minor version a repository of Kubernetes has: https://pkgs.k8s.io/core:/stable:/v1.37/deb/
const minorOf = (source: Source) => /^https:\/\/pkgs\.k8s\.io\/core:\/stable:\/v(1\.\d+)\/deb\/$/.exec(source.uri)?.[1];
export const MINORS = new Set<string>();
// How apt names a source and what it holds: "http://… noble/main amd64", and for one without suites the address alone.
export const placeOf = (source: Source, comp: string) => source.suite ? `${source.uri.replace(/\/$/, '')} ${source.suite}/${comp} amd64` : `${source.uri.replace(/\/$/, '')} `;
export function shelf(source: Source): Shelf | null {
  const host = hostOf(source.uri);
  if (/(archive|security|ports)\.ubuntu\.com$/.test(host) && /\/ubuntu(-ports)?\/$/.test(source.uri)) return ({ noble: 'n', 'noble-updates': 'u', 'noble-security': 's', 'noble-backports': 'b' } as Record<string, Shelf>)[source.suite] ?? null;
  if (source.suite === '' && MINORS.has(minorOf(source) ?? '')) return 'k8s';
  return host === 'files.example.net' && /\/docker\/ubuntu\/$/.test(source.uri) && source.suite === 'noble' ? 'docker' : null;
}
export interface Offer { version: string; source: Source; comp: string }
// The sources whose lists are on the disk.
export function known(m: Machine): { source: Source; shelf: Shelf; comps: string[] }[] {
  return sources(m).list.flatMap(source => { const at = shelf(source); const comps = source.comps.filter(comp => m.fs.has(listName(source, comp))); return at && comps.length ? [{ source, shelf: at, comps }] : []; });
}
// The versions of a package on offer, newest first, with every source that has each.
export function offers(m: Machine, spec: Spec, from = known(m)): Offer[] {
  const [suites, comp] = spec.p.split('/');
  if (suites === 'k8s') return (spec.vs ?? []).flatMap(version => from.filter(one => one.shelf === 'k8s' && (!/^1\.3\d\./.test(version) || version.startsWith(`${minorOf(one.source)}.`))).map(({ source }) => ({ version, source, comp: '' })));
  if (!comp) return [];
  const newest: Offer[] = [], first: Offer[] = [];
  for (const { source, shelf: at, comps } of from) {
    if (!comps.includes(comp)) continue;
    if (suites === 'docker' ? at === 'docker' : at !== 'docker' && (suites === 'n' ? at === 'n' : suites.slice(1).includes(at))) newest.push({ version: spec.v, source, comp });
    else if (spec.o && at === 'n') first.push({ version: spec.o, source, comp });
  }
  return [...newest, ...first];
}
export const candidate = (m: Machine, spec: Spec, from = known(m)): string | undefined => offers(m, spec, from)[0]?.version;
// The catalogue as it stands for a version: the first one is a little different only in its number.
export const atVersion = (spec: Spec, version: string): Spec => version === spec.v ? spec : { ...spec, v: version, d: spec.d?.replaceAll(`(= ${spec.v})`, `(= ${version})`) };
export const versionOf = (m: Machine, name: string) => findPackage(m, name)?.version;

// .deb files: the marks of an ar archive, then what the package holds. One from the archive holds only its name and version.
const DEB = '!<arch>\ndebian-binary   ', INNER = '\u0000deb:';
export interface Deb extends Archive { catalog?: boolean }
export const debData = (deb: Deb) => `${DEB}${INNER}${JSON.stringify(deb)}`;
export function readDeb(text: string): Deb | null {
  if (!text.startsWith(DEB + INNER)) return null;
  try { return JSON.parse(text.slice(DEB.length + INNER.length)) as Deb; } catch { return null; }
}
export const debName = (spec: Spec) => `${spec.n}_${spec.v.replace(/:/g, '%3a')}_${spec.a ?? 'amd64'}.deb`;
export const debOf = (spec: Spec): Deb => ({ catalog: true, control: { Package: spec.n, Version: spec.v, Architecture: spec.a ?? 'amd64' }, files: [], scripts: {} });
// The package a .deb stands for: of the catalogue, or its own.
export const specOfDeb = (m: Machine, deb: Deb): Spec | undefined => { const spec = catalog(m).get(deb.control.Package); return deb.catalog && spec ? atVersion(spec, deb.control.Version) : undefined; };
export function saveDeb(m: Machine, dir: string, spec: Spec, owner = ROOT): Inode {
  const node = m.fs.write(`${dir}/${debName(spec)}`, debData(debOf(spec)), owner);
  node.size = spec.b || byteLength(node.data);
  return node;
}
export const poolPath = (spec: Spec) => { const source = spec.src ?? spec.n; return `pool/${spec.p.split('/')[1]}/${source.startsWith('lib') ? source.slice(0, 4) : source[0]}/${source}/${spec.n}_${spec.v.replace(/^\d+:/, '')}_${spec.a ?? 'amd64'}.deb`; };
export { specOf };
