// The files inside the pods: what a container finds in its image and writes over it, and the volumes laid into it (emptyDir, configMap, secret, projected,
// downwardAPI, hostPath, claims). Plain data only: a tree is a record from a path ("etc/nginx/nginx.conf"; "" is its top) to a file. What runs in the
// containers and works on them is in ./pod-shell.ts, how claims get their volumes in ./storage.ts.
import type { Machine } from '../shell/machine.ts';
import { bin, ROOT, unbin, type Inode } from '../shell/vfs.ts';
import { WORLDS, find, iso, pushedOf, taggedOf, memoryOf, type Box, type Cluster, type Container, type Spec, type Thing } from './cluster.ts';
import { resolvConf } from './dns.ts';
import { amountOf } from './quantity.ts';
import type { Obj, Value } from './yaml.ts';

// `t`: a file, a directory or a link (its target in `d`). `n`: the size of a file whose content is not kept (dd). `u`, `g`: the owner when not root.
export interface File { t: 'f' | 'd' | 'l'; d?: string; n?: number; m: number; at: number; u?: number; g?: number }
export type Tree = Record<string, File>;
export interface VolumeMount { name: string; mountPath: string; subPath?: string; subPathExpr?: string; readOnly?: boolean }
interface Item { key: string; path: string; mode?: number }
interface Source { name?: string; secretName?: string; items?: (Item & { fieldRef?: { fieldPath: string }; resourceFieldRef?: { resource: string; containerName?: string } })[]; defaultMode?: number; optional?: boolean }
export interface Volume {
  name: string; emptyDir?: { medium?: string; sizeLimit?: Value }; configMap?: Source; secret?: Source; downwardAPI?: Source; hostPath?: { path: string; type?: string }; persistentVolumeClaim?: { claimName: string; readOnly?: boolean };
  projected?: { sources: { configMap?: Source; secret?: Source; downwardAPI?: Source; serviceAccountToken?: { path: string; expirationSeconds?: number } }[]; defaultMode?: number }; nfs?: { server: string; path: string; readOnly?: boolean }; csi?: { driver: string }; ephemeral?: { volumeClaimTemplate: { metadata?: Obj; spec: Obj } };
}
interface Security { runAsUser?: number; runAsGroup?: number; fsGroup?: number; readOnlyRootFilesystem?: boolean }
export const volumesOf = (spec: Spec) => (spec as unknown as { volumes?: Volume[] }).volumes ?? [];
export const mountsOf = (c: Container) => (c as unknown as { volumeMounts?: VolumeMount[] }).volumeMounts ?? [];
export const securityOf = (from: Container | Spec) => (from as unknown as { securityContext?: Security }).securityContext ?? {};

// Text as base64 and back, whatever letters are in it.
export const enc64 = (text: string) => btoa(bin(text));
export const dec64 = (data: string) => { try { return unbin(atob(data.replace(/\s/g, ''))); } catch { return ''; } };
// A quantity ("10Gi", "500M") as a number; what is none is NaN.
export const bytesOf = amountOf;
export const sizeOf = (file: File) => file.t === 'd' ? 4096 : file.n ?? bin(file.d ?? '').length;
export const weight = (tree: Tree) => Object.values(tree).reduce((n, file) => n + (file.t === 'f' ? sizeOf(file) : 0), 0);

export class Trouble extends Error {}
const NONE = 'No such file or directory', DENIED = 'Permission denied';
export const topOf = (path: string) => path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '';
export const lastOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);
const join = (a: string, b: string) => a && b ? `${a}/${b}` : a || b;
export const clean = (path: string, cwd = '/') => { const out: string[] = []; for (const part of (path.startsWith('/') ? path : `${cwd}/${path}`).split('/')) if (part === '..') out.pop(); else if (part && part !== '.') out.push(part); return `/${out.join('/')}`; };
export const directory = (at: number, m = 0o755): File => ({ t: 'd', m, at });
// Puts a file into a tree with the directories on the way to it.
export function plant(tree: Tree, path: string, file: File) {
  for (let top = topOf(path); top && !tree[top]; top = topOf(top)) tree[top] = directory(file.at);
  tree[path] = file;
}
const under = (tree: Tree, top: string) => Object.keys(tree).filter(key => key !== top && (top === '' || key.startsWith(`${top}/`)));

// A place where a tree stands in the container. `top`: which part of the tree (subPath). `from`, `type`, `more`: what `mount` and `df` say of it. `room`: how many
// bytes go in.
export interface Mount { at: string; tree: Tree; top: string; ro: boolean; from: string; type: string; more?: string; room?: number }
interface Spot { mount: Mount; key: string; path: string; file?: File }
// The files as one container sees them, made anew for each command (./pod-shell.ts).
export class Files {
  mounts: Mount[]; uid: number; groups: number[]; now: number;
  constructor(mounts: Mount[], uid: number, groups: number[], now: number) { this.mounts = mounts; this.uid = uid; this.groups = groups; this.now = now; }
  // Where a path leads, through links and mounts. The last name may be missing; `follow`: whether a link at the end is gone through.
  find(path: string, follow = true, depth = 0): Spot {
    const parts = clean(path).split('/').filter(Boolean);
    let mount = this.mounts[0], key = '', at = '';
    for (let i = 0; i < parts.length; i++) {
      const here = mount.tree[key];
      if (here && here.t !== 'd') throw new Trouble('Not a directory');
      if (!here) throw new Trouble(NONE);
      at += `/${parts[i]}`;
      const laid = this.mounts.findLast(one => one.at === at);
      if (laid) { mount = laid; key = laid.top; } else key = join(key, parts[i]);
      const file = mount.tree[key], last = i === parts.length - 1;
      if (file?.t === 'l' && (!last || follow)) {
        if (depth > 10) throw new Trouble('Symbolic link loop');
        return this.find([clean(file.d!, clean(`${at}/..`)), ...parts.slice(i + 1)].join('/'), follow, depth + 1);
      }
    }
    return { mount, key, path: at || '/', file: mount.tree[key] };
  }
  get(path: string, follow = true): File { const { file } = this.find(path, follow); if (!file) throw new Trouble(NONE); return file; }
  has(path: string): File | null { try { return this.find(path).file ?? null; } catch { return null; } }
  may(file: File, want: number) { return this.uid === 0 || (((file.u ?? 0) === this.uid ? file.m >> 6 : this.groups.includes(file.g ?? 0) ? file.m >> 3 : file.m) & want) === want; }
  read(path: string): string {
    const file = this.get(path);
    if (file.t === 'd') throw new Trouble('Is a directory');
    if (!this.may(file, 4)) throw new Trouble(DENIED);
    return file.d ?? (file.n ? '\0'.repeat(Math.min(file.n, 4096)) : '');
  }
  list(path: string): string[] {
    const { mount, key, path: at, file } = this.find(path);
    if (!file) throw new Trouble(NONE);
    if (!this.may(file, 4)) throw new Trouble(DENIED);
    const names = under(mount.tree, key).map(one => one.slice(key ? key.length + 1 : 0)).filter(name => !name.includes('/'));
    for (const one of this.mounts) if (one.at !== '/' && clean(`${one.at}/..`) === at) names.push(lastOf(one.at));
    return [...new Set(names)].sort();
  }
  // The directory a new or removed name stands in, and whether it may be changed.
  private place(path: string): Spot {
    const spot = this.find(path, false), above = this.find(clean(`${spot.path}/..`)).file;
    if (!above) throw new Trouble(NONE);
    if (above.t !== 'd') throw new Trouble('Not a directory');
    if (spot.mount.ro) throw new Trouble('Read-only file system');
    if (!this.may(above, 3)) throw new Trouble(DENIED);
    return spot;
  }
  private owner() { return { ...(this.uid && { u: this.uid }), ...(this.groups[0] && { g: this.groups[0] }) }; }
  private room(mount: Mount, more: number) { if (mount.room !== undefined && weight(mount.tree) + more > mount.room) throw new Trouble('No space left on device'); }
  write(path: string, text: string, { append = false, size, mode = 0o644 }: { append?: boolean; size?: number; mode?: number } = {}) {
    const spot = this.find(path), { mount, key, file } = spot;
    if (file?.t === 'd') throw new Trouble('Is a directory');
    if (file ? mount.ro : false) throw new Trouble('Read-only file system');
    if (file && !this.may(file, 2)) throw new Trouble(DENIED);
    if (!file) this.place(spot.path);
    this.room(mount, (size ?? bin(text).length) - (append || !file ? 0 : sizeOf(file)));
    const { n: _, ...kept } = file ?? { t: 'f' as const, m: mode, at: 0, ...this.owner(), ...this.inherit(mount, key) };
    mount.tree[key] = { ...kept, d: append ? (file?.d ?? '') + text : text, at: this.now, ...(size !== undefined && { d: undefined, n: size }) };
  }
  // In a volume with a group of its own (fsGroup) what is made belongs to the group.
  private inherit(mount: Mount, key: string) { const above = mount.tree[topOf(key)]; return above && above.m & 0o2000 ? { g: above.g } : {}; }
  mkdir(path: string, mode = 0o755) {
    const { mount, key, file } = this.place(path);
    if (file) throw new Trouble('File exists');
    this.room(mount, 0);
    mount.tree[key] = { ...directory(this.now, mode), ...this.owner(), ...this.inherit(mount, key) };
  }
  mkdirp(path: string) { let at = ''; for (const part of clean(path).split('/').filter(Boolean)) { at += `/${part}`; if (!this.has(at)) this.mkdir(at); } }
  link(target: string, path: string) { const { mount, key, file } = this.place(path); if (file) throw new Trouble('File exists'); mount.tree[key] = { t: 'l', d: target, m: 0o777, at: this.now, ...this.owner() }; }
  remove(path: string) {
    const { mount, key, path: at } = this.place(path);
    if (!mount.tree[key]) throw new Trouble(NONE);
    if (this.mounts.some(one => one.at === at || one.at.startsWith(`${at}/`))) throw new Trouble('Resource busy');
    for (const one of under(mount.tree, key)) delete mount.tree[one];
    delete mount.tree[key];
  }
  // A file or a directory with all it holds, to another place.
  copy(from: string, to: string) {
    const file = this.get(from);
    if (file.t !== 'd') { if (!this.may(file, 4)) throw new Trouble(DENIED); this.write(to, file.d ?? '', { size: file.n, mode: file.m & 0o777 }); return; }
    const names = this.list(from);
    if (!this.has(to)) this.mkdir(to, file.m & 0o777);
    for (const name of names) this.copy(`${from}/${name}`, `${to}/${name}`);
  }
  change(path: string, how: (file: File) => void) { const spot = this.find(path); if (!spot.file) throw new Trouble(NONE); if (spot.mount.ro) throw new Trouble('Read-only file system'); if (this.uid && this.uid !== (spot.file.u ?? 0)) throw new Trouble('Operation not permitted'); const file = { ...spot.file }; how(file); spot.mount.tree[spot.key] = file; }
}

// What an image brings.
export const NGINX = '<!DOCTYPE html>\n<html>\n<head>\n<title>Welcome to nginx!</title>\n</head>\n<body>\n<h1>Welcome to nginx!</h1>\n</body>\n</html>\n';
const NGINX_CONF = '\nuser  nginx;\nworker_processes  auto;\n\nerror_log  /var/log/nginx/error.log notice;\npid        /run/nginx.pid;\n\n\nevents {\n    worker_connections  1024;\n}\n\n\nhttp {\n    include       /etc/nginx/mime.types;\n    default_type  application/octet-stream;\n\n    access_log  /var/log/nginx/access.log;\n    sendfile        on;\n    keepalive_timeout  65;\n\n    include /etc/nginx/conf.d/*.conf;\n}\n';
const DEFAULT_CONF = 'server {\n    listen       80;\n    server_name  localhost;\n\n    location / {\n        root   /usr/share/nginx/html;\n        index  index.html index.htm;\n    }\n\n    error_page   500 502 503 504  /50x.html;\n    location = /50x.html {\n        root   /usr/share/nginx/html;\n    }\n}\n';
const BUILT = Date.UTC(2026, 10, 18, 2, 14, 0);
const FAMILY: Record<string, { dirs: string; files: Record<string, string>; os: string }> = {
  busybox: { dirs: 'bin dev etc home lib proc sys usr var', os: '', files: { 'etc/passwd': 'root:x:0:0:root:/root:/bin/sh\nnobody:x:65534:65534:nobody:/home:/bin/false\n' } },
  debian: { dirs: 'bin boot dev etc home lib lib64 media mnt opt proc run sbin srv sys usr var usr/bin usr/local usr/share var/log var/lib', os: 'PRETTY_NAME="Debian GNU/Linux 13 (trixie)"\nNAME="Debian GNU/Linux"\nVERSION_ID="13"\nID=debian\n', files: { 'etc/passwd': 'root:x:0:0:root:/root:/bin/bash\nwww-data:x:33:33:www-data:/var/www:/usr/sbin/nologin\nnobody:x:65534:65534:nobody:/nonexistent:/usr/sbin/nologin\n' } },
  alpine: { dirs: 'bin dev etc home lib media mnt opt proc run sbin srv sys usr var usr/bin usr/local usr/share var/log var/lib', os: 'NAME="Alpine Linux"\nID=alpine\nVERSION_ID=3.22.2\nPRETTY_NAME="Alpine Linux v3.22"\n', files: { 'etc/passwd': 'root:x:0:0:root:/root:/bin/sh\nnobody:x:65534:65534:nobody:/:/sbin/nologin\n' } },
};
// What is under an image that was pushed: its base counts as the image, and its own files lie over that one's (./build.ts).
const baseUnder = (image: string) => pushedOf(image)?.base ?? taggedOf(image);
export const imageName = (image: string) => baseUnder(image).replace(/^(docker\.io\/)?(library\/)?/, '').replace(/[:@][^/]*$/, '').replace(/^nginxinc\/nginx-unprivileged$/, 'nginx');
export const familyOf = (image: string): 'busybox' | 'debian' | 'alpine' => { const name = imageName(image); return name === 'busybox' || name === 'scratch' || name.startsWith('registry.') ? 'busybox' : /alpine/.test(baseUnder(image)) ? 'alpine' : 'debian'; };
function imageTree(image: string): Tree {
  const pushed = pushedOf(image);
  if (pushed) {
    const tree = imageTree(pushed.base);
    for (const path of pushed.gone) for (const key of Object.keys(tree)) if (key === path.slice(1) || key.startsWith(`${path.slice(1)}/`)) delete tree[key];
    // Programs of the image are known by their names (./pod-shell.ts); of the files the packages keep for themselves nothing is asked here.
    for (const put of pushed.puts) if (!/^\/(usr\/share\/doc|var\/lib\/(dpkg|apt)|usr\/lib\/apk)\//.test(put.p)) plant(tree, put.p.slice(1).replace(/^usr\/(s?bin)\//, '$1/'), { t: put.t, m: put.m & 0o7777, at: put.at, ...(put.t !== 'd' && { d: put.d }), ...(put.s !== undefined && !put.d.startsWith('#!') && { n: put.s, d: undefined }), ...(put.u && { u: put.u }), ...(put.g && { g: put.g }) });
    return tree;
  }
  const { dirs, files, os } = FAMILY[familyOf(image)], tree: Tree = { '': directory(BUILT) }, name = imageName(image), put = (path: string, d: string, m = 0o644) => plant(tree, path, { t: 'f', d, m, at: BUILT });
  for (const dir of dirs.split(' ')) tree[dir] = directory(BUILT);
  tree.tmp = directory(BUILT, 0o1777); tree.root = directory(BUILT, 0o700);
  for (const [path, text] of Object.entries(files)) put(path, text);
  if (os) put('etc/os-release', os);
  if (name === 'nginx') {
    put('usr/share/nginx/html/index.html', NGINX); put('usr/share/nginx/html/50x.html', '<html><head><title>Error</title></head><body><h1>An error occurred.</h1></body></html>\n');
    put('etc/nginx/nginx.conf', NGINX_CONF); put('etc/nginx/conf.d/default.conf', image.includes('unprivileged') ? DEFAULT_CONF.replace('80;', '8080;') : DEFAULT_CONF); put('etc/nginx/mime.types', 'types {\n    text/html  html htm shtml;\n    text/css  css;\n    application/json  json;\n}\n'); put('docker-entrypoint.sh', '#!/bin/sh\nexec "$@"\n', 0o755);
    plant(tree, 'var/log/nginx/access.log', { t: 'l', d: '/dev/stdout', m: 0o777, at: BUILT }); plant(tree, 'var/log/nginx/error.log', { t: 'l', d: '/dev/stderr', m: 0o777, at: BUILT }); plant(tree, 'var/cache/nginx', directory(BUILT));
  }
  if (name === 'httpd') { put('usr/local/apache2/htdocs/index.html', '<html><body><h1>It works!</h1></body></html>\n'); put('usr/local/apache2/conf/httpd.conf', 'ServerRoot "/usr/local/apache2"\nListen 80\nDocumentRoot "/usr/local/apache2/htdocs"\n'); }
  if (name === 'redis') { tree.data = directory(BUILT); put('usr/local/bin/docker-entrypoint.sh', '#!/bin/sh\nexec "$@"\n', 0o755); }
  return tree;
}

// Volumes made of objects: a directory of the hour behind the link ..data, and links to what is in it, as the kubelet lays them out. `lack`: what is not there.
type Made = { tree: Tree; lack?: undefined } | { lack: string };
interface Entry { path: string; text: string; mode: number }
function entries(k: Cluster, pod: Thing, kind: 'configMap' | 'secret' | 'downwardAPI', from: Source, mode: number): Entry[] | string {
  const { metadata: meta } = pod, usual = from.defaultMode ?? mode;
  if (kind === 'downwardAPI') return (from.items ?? []).map(({ path, mode: own, fieldRef, resourceFieldRef }) => ({ path, mode: own ?? usual, text: fieldRef ? fieldText(pod, fieldRef.fieldPath) ?? '' : resourceText(pod, resourceFieldRef?.resource ?? '', resourceFieldRef?.containerName) }));
  const what = kind === 'secret' ? 'Secret' : 'ConfigMap', id = from.secretName ?? from.name ?? '', found = find(k, what, id, meta.namespace);
  if (!found) return from.optional ? [] : `${what.toLowerCase()} "${id}" not found`;
  const data = contentOf(found);
  if (!from.items) return Object.entries(data).map(([path, text]) => ({ path, text, mode: usual }));
  const missing = from.items.find(item => !(item.key in data));
  if (missing && !from.optional) return `references non-existent ${kind === 'secret' ? 'secret' : 'config'} key: ${missing.key}`;
  return from.items.filter(item => item.key in data).map(item => ({ path: item.path, text: data[item.key], mode: item.mode ?? usual }));
}
// What a ConfigMap or a Secret holds, as text.
export const contentOf = (thing: Thing): Record<string, string> => ({ ...Object.fromEntries(Object.entries(thing.data ?? {}).map(([key, value]) => [key, thing.kind === 'Secret' ? dec64(value) : value])), ...Object.fromEntries(Object.entries((thing as unknown as { binaryData?: Record<string, string> }).binaryData ?? {}).map(([key, value]) => [key, dec64(value)])) });
export function fieldText(pod: Thing, path: string): string | undefined {
  const { metadata: meta } = pod, map = (values: Record<string, string> | undefined) => Object.keys(values ?? {}).filter(key => !key.startsWith('kubectl.kubernetes.io/')).sort().map(key => `${key}=${JSON.stringify(values![key])}`).join('\n'), one = /^metadata\.(labels|annotations)\['(.+)'\]$/.exec(path);
  if (one) return meta[one[1] as 'labels' | 'annotations']?.[one[2]] ?? '';
  return ({ 'metadata.name': meta.name, 'metadata.namespace': meta.namespace, 'metadata.uid': meta.uid, 'metadata.labels': map(meta.labels), 'metadata.annotations': map(meta.annotations), 'spec.nodeName': pod.spec.nodeName, 'spec.serviceAccountName': (pod.spec as unknown as { serviceAccountName?: string }).serviceAccountName ?? 'default', 'status.podIP': pod.status?.podIP, 'status.hostIP': { cp01: '192.168.1.30', node01: '192.168.1.31', node02: '192.168.1.32' }[pod.spec.nodeName] } as Record<string, string | undefined>)[path];
}
export function resourceText(pod: Thing, resource: string, name?: string): string {
  const c = [...pod.spec.containers, ...pod.spec.initContainers ?? []].find(one => one.name === name) ?? pod.spec.containers[0], [kind, what] = resource.split('.'), value = c.resources?.[kind as 'limits' | 'requests']?.[what];
  if (what === 'cpu') { const n = value === undefined ? 2000 : typeof value === 'string' && value.endsWith('m') ? parseInt(value) : Number(value) * 1000; return String(Math.ceil(n / 1000)); }
  return String(value === undefined ? 4096 * 1048576 : Math.round(memoryOf(value) * 1048576));
}
const TOKEN = 'eyJhbGciOiJSUzI1NiIsImtpZCI6InByYWN0aWNlIn0', CA = '-----BEGIN CERTIFICATE-----\nMIIDBTCCAe2gAwIBAgIIcHJhY3RpY2UwDQYJKoZIhvcNAQELBQAwFTETMBEGA1UE\n-----END CERTIFICATE-----\n';
export const ACCOUNT: { token?: (k: Cluster, pod: Thing) => string | undefined } = {};
const tokenOf = (k: Cluster, pod: Thing) => ACCOUNT.token?.(k, pod) ?? `${TOKEN}.${enc64(pod.metadata.uid)}.c2lnbmF0dXJl`;
function lay(list: Entry[], at: number, fsGroup?: number): Tree {
  const day = `..${iso(at).slice(0, 19).replace(/[-T:]/g, '_')}.${String(at % 1000).padStart(3, '0')}000000`, group = fsGroup ? { g: fsGroup } : {}, tree: Tree = { '': { ...directory(at, fsGroup ? 0o3777 : 0o1777), ...group }, [day]: { ...directory(at), ...group }, '..data': { t: 'l', d: day, m: 0o777, at } };
  for (const { path, text, mode } of list) {
    const parts = clean(path).slice(1);
    plant(tree, `${day}/${parts}`, { t: 'f', d: text, m: fsGroup ? mode | 0o440 : mode, at, ...group });
    const top = parts.split('/')[0];
    tree[top] ??= { t: 'l', d: `..data/${top}`, m: 0o777, at };
  }
  return tree;
}
const isMade = (v: Volume) => !!(v.configMap ?? v.secret ?? v.projected ?? v.downwardAPI);
function made(k: Cluster, pod: Thing, v: Volume): Made {
  const { fsGroup } = securityOf(pod.spec);
  if (!v.projected) { const kind = v.configMap ? 'configMap' : v.secret ? 'secret' : 'downwardAPI', list = entries(k, pod, kind, v[kind]!, 0o644); return typeof list === 'string' ? { lack: list } : { tree: lay(list, k.at, fsGroup) }; }
  const list: Entry[] = [], mode = v.projected.defaultMode ?? 0o644;
  for (const source of v.projected.sources) {
    if (source.serviceAccountToken) { list.push({ path: source.serviceAccountToken.path, text: tokenOf(k, pod), mode }); continue; }
    const kind = source.configMap ? 'configMap' : source.secret ? 'secret' : 'downwardAPI', some = entries(k, pod, kind, source[kind] ?? {}, mode);
    if (typeof some === 'string') return { lack: some };
    list.push(...some);
  }
  return { tree: lay(list, k.at, fsGroup) };
}
// The content without the time it was laid out, to see a change by.
const gist = (tree: Tree) => JSON.stringify(Object.entries(tree).filter(([path]) => path.startsWith('..2')).map(([path, file]) => [path.replace(/^[^/]+/, ''), file.d, file.m]).sort());

// Trees that outlive a pod: the disks of the nodes and what stands behind the volumes, by name.
export const diskOf = (k: Cluster, name: string, m = 0o755): Tree => (k.disks ??= {})[name] ??= name.startsWith('node/') ? hostTree(name.slice(5), k.at) : { '': directory(k.at, m) };
const hostTree = (node: string, at: number): Tree => { const tree: Tree = { '': directory(BUILT) }; for (const dir of 'etc etc/kubernetes home mnt opt run srv tmp usr var var/lib var/lib/kubelet var/log var/log/pods'.split(' ')) tree[dir] = directory(BUILT, dir === 'tmp' ? 0o1777 : 0o755); tree['etc/hostname'] = { t: 'f', d: `${node}\n`, m: 0o644, at }; return tree; };
// What a volume is made of, for the pod that uses it: its tree and the part of it, or why it cannot be had. `backing` (./storage.ts) finds that of a claim.
export type Laid = { tree: Tree; top?: string; ro?: boolean; from: string; type: string; more?: string; room?: number; lack?: undefined; reason?: undefined; told?: undefined } | { lack: string; reason?: string; told?: string; quiet?: true };
export const CLAIMS: { backing: (k: Cluster, pod: Thing, claim: string) => Laid } = { backing: (_, __, claim) => ({ lack: `persistentvolumeclaim "${claim}" not found` }) };
// A directory of a node: where the lab has the node's own computer (./nodes.ts), its files themselves; otherwise a tree that the cluster keeps for it.
export function hostAt(k: Cluster, node: string, path: string): { tree: Tree; top: string } {
  const m = WORLDS.get(k)?.machine(node);
  return m?.parts.has('kube-node') ? { tree: seen(m, clean(path)), top: '' } : { tree: diskOf(k, `node/${node}`), top: clean(path).slice(1) };
}
// The files of a practice computer under a directory, in the shape of a tree.
function seen(m: Machine, top: string): Tree {
  const { fs } = m, at = (key: string) => key ? `${top === '/' ? '' : top}/${key}` : top, look = (key: string) => fs.has(at(key), ROOT, '/', key === '');
  const file = (node: Inode): File => ({ t: node.type === 'd' ? 'd' : node.type === 'l' ? 'l' : 'f', get d() { return node.type === 'l' ? node.target : node.type === 'd' ? undefined : fs.text(node); }, ...(node.type === 'f' && node.size && { n: node.size }), m: node.mode & 0o7777, at: node.mtime, ...(node.uid && { u: node.uid }), ...(node.gid && { g: node.gid }) });
  const walk = (key: string, out: string[]) => { const node = look(key); if (!node) return out; out.push(key); if (node.type === 'd') for (const name of fs.list(node)) if (name !== '.' && name !== '..') walk(join(key, name), out); return out; };
  const away = (key: string) => { const node = look(key); if (!node) return; if (node.type !== 'd') { fs.unlink(at(key), ROOT); return; } for (const name of fs.list(node)) if (name !== '.' && name !== '..') away(join(key, name)); fs.rmdir(at(key), ROOT); };
  return new Proxy({} as Tree, {
    get: (_, key) => { const node = typeof key === 'string' ? look(key) : null; return node ? file(node) : undefined; },
    has: (_, key) => typeof key === 'string' && !!look(key),
    ownKeys: () => walk('', []),
    getOwnPropertyDescriptor: (_, key) => { const node = typeof key === 'string' ? look(key) : null; return node ? { configurable: true, enumerable: true, value: file(node) } : undefined; },
    deleteProperty: (_, key) => { away(String(key)); return true; },
    set: (_, key, one: File) => {
      const path = at(String(key)), had = look(String(key));
      if (one.t === 'l') { if (had) away(String(key)); fs.symlink(one.d ?? '', path, ROOT); return true; }
      const node = one.t === 'd' ? had ?? fs.mkdirp(path) : fs.write(path, one.d ?? '', ROOT, '/', { careless: true });
      Object.assign(node, { mode: one.m, uid: one.u ?? 0, gid: one.g ?? 0, mtime: one.at });
      if (one.n !== undefined) node.size = one.n;
      return true;
    },
  });
}
export function hostPath(k: Cluster, node: string, { path, type = '' }: { path: string; type?: string }): Laid {
  const { tree, top: key } = hostAt(k, node, path), had = tree[key], wants = /^File/.test(type) ? 'f' : 'd';
  if (type && had && had.t !== wants) return { lack: `hostPath type check failed: ${path} is not a ${wants === 'f' ? 'file' : 'directory'}` };
  if (!had) {
    if (type && !type.endsWith('OrCreate')) return { lack: `hostPath type check failed: ${path} is not a ${wants === 'f' ? 'file' : 'directory'}` };
    if (wants === 'f' && !hostAt(k, node, clean(`${path}/..`)).tree[hostAt(k, node, clean(`${path}/..`)).top]) return { lack: `open ${path}: no such file or directory` };
    plant(tree, key, wants === 'f' ? { t: 'f', d: '', m: 0o644, at: k.at } : directory(k.at));
  }
  return { tree, top: key, from: '/dev/vda1', type: 'ext4' };
}
export function volume(k: Cluster, pod: Thing, v: Volume): Laid {
  const own = (pod.run!.volumes ??= {}), { fsGroup } = securityOf(pod.spec);
  if (v.persistentVolumeClaim) { const laid = CLAIMS.backing(k, pod, v.persistentVolumeClaim.claimName); return laid.lack === undefined && v.persistentVolumeClaim.readOnly ? { ...laid, ro: true } : laid; }
  if (v.ephemeral) return CLAIMS.backing(k, pod, `${pod.metadata.name}-${v.name}`);
  if (v.hostPath) return hostPath(k, pod.spec.nodeName, v.hostPath);
  if (v.nfs) return { tree: diskOf(k, `nfs/${v.nfs.server}:${v.nfs.path}`), ro: v.nfs.readOnly, from: `${v.nfs.server}:${v.nfs.path}`, type: 'nfs4' };
  if (isMade(v)) {
    const had = own[v.name];
    if (!had) { const now = made(k, pod, v); if (now.lack !== undefined) return { lack: now.lack }; own[v.name] = { tree: now.tree }; }
    const memory = !v.configMap && !v.downwardAPI;
    return { tree: own[v.name].tree, ro: true, from: memory || v.downwardAPI ? 'tmpfs' : '/dev/vda1', type: memory || v.downwardAPI ? 'tmpfs' : 'ext4', ...(memory && { more: 'size=4194304k' }) };
  }
  own[v.name] ??= { tree: { '': { ...directory(k.at, fsGroup ? 0o2777 : 0o777), ...(fsGroup && { g: fsGroup }) } } };
  const memory = v.emptyDir?.medium === 'Memory';
  return { tree: own[v.name].tree, from: memory ? 'tmpfs' : '/dev/vda1', type: memory ? 'tmpfs' : 'ext4', ...(memory && { more: `size=${v.emptyDir?.sizeLimit ? Math.round(memoryOf(v.emptyDir.sizeLimit) * 1024) : 4194304}k`, ...(v.emptyDir?.sizeLimit && { room: memoryOf(v.emptyDir.sizeLimit) * 1048576 }) }) };
}
// ConfigMaps and Secrets that have changed: the kubelet sees to its volumes about once a minute.
const LATE = 60_000;
const settled = (k: Cluster, pod: Thing, v: Volume) => { const from = v.projected ? v.projected.sources : [v], list = from.flatMap(one => [...(one.configMap ? [['ConfigMap', one.configMap.name]] : []), ...(one.secret ? [['Secret', (one.secret as { secretName?: string }).secretName ?? (one.secret as { name?: string }).name]] : [])]); return list.length > 0 && !from.some(one => one.downwardAPI) && list.every(([kind, name]) => (find(k, kind!, name ?? '', pod.metadata.namespace) as { immutable?: boolean } | undefined)?.immutable); };
export function refresh(k: Cluster, pod: Thing): boolean {
  let moved = false;
  for (const v of volumesOf(pod.spec)) {
    const had = pod.run?.volumes?.[v.name];
    if (!had || !isMade(v) || had.fixed) continue;
    const now = made(k, pod, v);
    // What is said to be immutable is not looked at again, though another be made in its place.
    if (now.lack === undefined && gist(now.tree) === gist(had.tree) && settled(k, pod, v)) had.fixed = true;
    if (now.lack !== undefined || gist(now.tree) === gist(had.tree)) { delete had.stale; continue; }
    had.stale ??= k.at;
    if (k.at >= had.stale + LATE) { pod.run!.volumes![v.name] = { tree: now.tree }; moved = true; }
  }
  return moved;
}

// What a container has laid into it. Volumes that cannot be had are left out: a container with such a one is not started.
const expand = (text: string, env: [string, string][]) => text.replace(/\$\((\w+)\)/g, (all, key: string) => env.find(([name]) => name === key)?.[1] ?? all);
export function filesOf(k: Cluster, pod: Thing, c: Container, box: Box): Files {
  const { user, group, groups } = whoIs(pod, c), root = box.layer ??= rootOf(k, pod, c), mounts: Mount[] = [{ at: '/', tree: root, top: '', ro: !!securityOf(c).readOnlyRootFilesystem, from: 'overlay', type: 'overlay', more: 'lowerdir=/var/lib/containerd/io.containerd.snapshotter.v1.overlayfs/snapshots/42/fs' }];
  for (const one of mountsOf(c)) {
    const v = volumesOf(pod.spec).find(other => other.name === one.name), at = clean(one.mountPath), laid = v && volume(k, pod, v);
    if (!laid || laid.lack !== undefined) continue;
    const sub = clean(expand(one.subPathExpr ?? one.subPath ?? '', box.env ?? [])).slice(1), kept = box.kept?.[at];
    mounts.push({ at, tree: kept ?? laid.tree, top: kept ? '' : join(laid.top ?? '', sub), ro: !!(laid.ro ?? one.readOnly) || !!one.readOnly, from: laid.from, type: laid.type, more: laid.more, room: laid.room });
  }
  return new Files(mounts, user, [group, ...groups], k.at);
}
export const USERS: { of: (image: string) => number } = { of: () => 0 };
export function whoIs(pod: Thing, c: Container) { const own = securityOf(c), all = securityOf(pod.spec), user = own.runAsUser ?? all.runAsUser ?? USERS.of(c.image); return { user, group: own.runAsGroup ?? all.runAsGroup ?? 0, groups: all.fsGroup ? [all.fsGroup] : [] }; }
function rootOf(k: Cluster, pod: Thing, c: Container): Tree {
  const tree = imageTree(c.image), { metadata: meta, status } = pod, put = (path: string, d: string) => plant(tree, path, { t: 'f', d, m: 0o644, at: k.at });
  put('etc/hostname', `${meta.name}\n`); put('etc/hosts', `# Kubernetes-managed hosts file.\n127.0.0.1\tlocalhost\n::1\tlocalhost ip6-localhost ip6-loopback\n${status?.podIP ?? ''}\t${meta.name}\n`);
  put('etc/resolv.conf', resolvConf(pod));
  const spec = pod.spec as unknown as { automountServiceAccountToken?: boolean };
  if (spec.automountServiceAccountToken !== false) for (const [name, text] of [['ca.crt', CA], ['namespace', meta.namespace!], ['token', tokenOf(k, pod)]]) put(`var/run/secrets/kubernetes.io/serviceaccount/${name}`, text);
  return tree;
}
// A new container out of its image: the places for its mounts, and copies of what is laid in by subPath from a ConfigMap or a Secret, which do not follow later
// changes. The runtime's words when that cannot be.
export function unpack(k: Cluster, pod: Thing, c: Container, box: Box): string | null {
  delete box.layer; delete box.kept;
  for (const one of [...mountsOf(c)].sort((a, b) => a.mountPath.length - b.mountPath.length)) {
    const files = filesOf(k, pod, c, box), at = clean(one.mountPath), mine = files.mounts.findLast(m => m.at === at), sub = clean(expand(one.subPathExpr ?? one.subPath ?? '', box.env ?? [])).slice(1);
    if (!mine) continue;
    const v = volumesOf(pod.spec).find(other => other.name === one.name)!;
    if (sub && isMade(v)) {
      const all = new Files([{ ...mine, at: '/', top: '' }], 0, [0], k.at), file = all.has(`/${sub}`);
      if (file?.t === 'f') { const copy: Tree = { '': { ...file } }; (box.kept ??= {})[at] = copy; mine.tree = copy; mine.top = ''; }
      else if (file) { const copy: Tree = { '': directory(k.at) }; for (const name of all.list(`/${sub}`)) copy[name] = { ...all.get(`/${sub}/${name}`) }; (box.kept ??= {})[at] = copy; }
    } else if (sub && !mine.tree[mine.top]) plant(mine.tree, mine.top, directory(k.at, 0o750));
    // The place in the image: a directory for a directory, a file for a file.
    const under_ = new Files(files.mounts.filter(m => m.at !== at && !m.at.startsWith(`${at}/`)).map(m => ({ ...m, ro: m.at === '/' ? false : m.ro })), 0, [0], k.at), there = under_.has(at), isFile = (mine.tree[mine.top] ?? directory(0)).t === 'f';
    const wrong = `error mounting "/var/lib/kubelet/pods/${pod.metadata.uid}/volumes/${one.name}" to rootfs at "${at}": `;
    if (there && (there.t === 'f') !== isFile) return `${wrong}mount src=/var/lib/kubelet/pods/${pod.metadata.uid}/volumes/${one.name}, dst=${at}: not a directory: unknown: Are you trying to mount a directory onto a file (or vice-versa)? Check if the specified host path exists and is the expected type`;
    if (!there) { try { if (isFile) { under_.mkdirp(clean(`${at}/..`)); under_.write(at, ''); } else under_.mkdirp(at); } catch (error) { if (error instanceof Trouble) return `${wrong}create mountpoint for ${at} mount: ${error.message.toLowerCase()}`; throw error; } }
  }
  box.layer ??= rootOf(k, pod, c);
  return null;
}
// A subPath of a ConfigMap or a Secret that is not in it.
export function subPathMissing(k: Cluster, pod: Thing, c: Container): string | null {
  for (const one of mountsOf(c)) {
    const v = volumesOf(pod.spec).find(other => other.name === one.name);
    if (!one.subPath || !v || !isMade(v)) continue;
    const laid = volume(k, pod, v);
    if (laid.lack === undefined && !new Files([{ at: '/', tree: laid.tree, top: '', ro: true, from: '', type: '' }], 0, [0], k.at).has(`/${one.subPath}`)) return `failed to create subPath directory for volumeMount "${one.name}" of container "${c.name}"`;
  }
  return null;
}
