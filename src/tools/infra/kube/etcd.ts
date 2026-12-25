// etcd of the practice cluster: its stores of the cluster's objects, and etcdctl and etcdutl to save one and to bring it back. A store is a copy of the objects kept
// in the cluster's own data; the files on the disk (the data directory's member/snap/db, a snapshot) hold only its name, so that copying, moving or losing them has
// the effect it should. Which store the API server reads is settled when etcd starts, by what lies in its data directory (./nodes.ts, ./static.ts).
import { programs, type Ctx } from '../shell/shell.ts';
import { lookup, reach } from '../shell/state.ts';
import { FsError, ROOT } from '../shell/vfs.ts';
import { cluster, KINDS, type Cluster, type Thing } from './cluster.ts';
import { INSIDE } from './kubectl.ts';
import { cidOf } from './nodes.ts';
import { certAt, PKI, readCert, readKey } from './certs.ts';
import { flagsOf, onHost, STORES } from './static.ts';

// The programs put on cp01; in etcd's own container they are of the version of its image. `api`: "3.7".
export const ETCD_VERSION = '3.7.0';
const api = (v: string) => v.replace(/\.\d+$/, '');
// What runs in the cluster, by the tag of its image.
const served = (k: Cluster) => /:(\d+\.\d+\.\d+)/.exec(k.things.find(t => t.kind === 'Pod' && t.metadata.name === 'etcd-cp01' && t.metadata.namespace === 'kube-system')?.spec.containers[0].image ?? '')?.[1] ?? ETCD_VERSION;
const isMirror = (t: Thing) => t.metadata.annotations?.['kubernetes.io/config.mirror'] !== undefined;
const revisionOf = (k: Cluster) => 1_036_000 + Math.floor((k.at - Date.UTC(2027, 0, 18)) / 1500) + k.made * 3;
const pack = (k: Cluster) => ({ things: JSON.stringify(k.things), at: k.at, revision: revisionOf(k) });
// The objects are now those of another store. What runs of them goes on; what the store does not know is ended, and what it knows and does not run is started.
STORES.push((k, id) => {
  const stores = (k.stores ??= {}), live = k.things, to = stores[id];
  if (k.store) stores[k.store] = pack(k);
  k.store = id;
  const basic = (t: Thing) => t.kind === 'Node' || (t.kind === 'Namespace' && ['default', 'kube-node-lease', 'kube-public', 'kube-system'].includes(t.metadata.name)) || (t.kind === 'Service' && t.metadata.name === 'kubernetes');
  const things = to ? JSON.parse(to.things) as Thing[] : live.filter(basic);
  k.things = [...things.filter(t => !isMirror(t)).map(t => {
    const now = live.find(one => one.kind === t.kind && one.metadata.uid === t.metadata.uid);
    if (t.kind === 'Node') return now ? { ...t, status: now.status } : t;
    if (t.kind !== 'Pod' || now) return now && t.kind === 'Pod' ? { ...t, run: now.run, status: now.status } : t;
    const { run: _, ...rest } = t;
    return { ...rest, status: { phase: 'Pending' } } as Thing;
  }), ...live.filter(isMirror)];
  if (to) k.events = k.events.filter(e => e.first <= to.at); else k.events = [];
});

class Fatal extends Error {}
class Absent extends Error {}
const line = (at: number, level: string, caller: string, msg: string, more: Record<string, unknown> = {}, logger?: string) => `${JSON.stringify({ level, ts: `${new Date(at + 9 * 3_600_000).toISOString().replace('Z', '')}${String(at * 7 % 1000).padStart(3, '0')}+0900`, ...(logger && { logger }), caller, msg, ...more })}\n`;
const table = (rows: string[][]) => { const wide = rows[0].map((_, i) => Math.max(...rows.map(row => row[i].length))), rule = `+${wide.map(n => '-'.repeat(n + 2)).join('+')}+\n`, centre = (text: string, n: number) => { const left = Math.floor((n - text.length) / 2); return `${' '.repeat(left)}${text}${' '.repeat(n - text.length - left)}`; }; return `${rule}${rows.map((row, r) => `|${row.map((cell, i) => ` ${r === 0 ? centre(cell, wide[i]) : /^[\d.]+$/.test(cell) ? cell.padStart(wide[i]) : cell.padEnd(wide[i])} `).join('|')}|\n${r === 0 ? rule : ''}`).join('')}${rule}`; };
const SHORT: Record<string, string> = { w: 'write-out' };
const VALUED = new Set('endpoints cacert cert key write-out data-dir name initial-cluster initial-cluster-token initial-advertise-peer-urls dial-timeout command-timeout wal-dir bump-revision limit'.split(' '));
const ALONE = new Set('prefix keys-only cluster print-value-only skip-hash-check mark-compacted insecure-skip-tls-verify debug hex'.split(' '));
function parse(args: string[], name: string) {
  const flags: Record<string, string> = {}, words: string[] = [];
  for (let i = 0; i < args.length; i++) {
    const hit = /^--?([\w-]+)(?:=([\s\S]*))?$/.exec(args[i]);
    if (!hit) { words.push(args[i]); continue; }
    const key = SHORT[hit[1]] ?? hit[1];
    if (VALUED.has(key)) { const value = hit[2] ?? args[++i]; if (value === undefined) throw new Fatal(`flag needs an argument: ${args[i - 1]}`); flags[key] = value; } else if (ALONE.has(key)) flags[key] = 'true';
    else if (key === 'help' || key === 'h') flags.help = 'true'; else throw new Absent(`${name}: ${args[i]}: このオプションは練習用の環境では使えません`);
  }
  return { flags, words };
}
const sizeOf = (k: Cluster) => 5_300_224 + k.things.length * 4096;
const human = (bytes: number) => bytes >= 1e6 ? `${Number((bytes / 1e6).toPrecision(2))} MB` : `${Math.round(bytes / 1000)} kB`;
const hash = (text: string) => { let h = 2166136261; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0).toString(16); };
const read = (ctx: Ctx, path: string) => ctx.m.fs.read(path, ctx.sh.cred, ctx.sh.cwd);

// The member behind the endpoints, or how the connection ends.
async function dial(ctx: Ctx, flags: Record<string, string>, method: string, v: string): Promise<{ k: Cluster; endpoint: string }> {
  const { m, sh } = ctx, env = (name: string) => sh.env(`ETCDCTL_${name}`), endpoint = (flags.endpoints ?? env('ENDPOINTS') ?? '127.0.0.1:2379').split(',')[0], files = { ca: flags.cacert ?? env('CACERT'), cert: flags.cert ?? env('CERT'), key: flags.key ?? env('KEY') };
  if (Boolean(files.cert) !== Boolean(files.key)) throw new Fatal(files.cert ? 'KeyFile and CertFile must both be present[key: , cert: ' + `${files.cert}]` : `KeyFile and CertFile must both be present[key: ${files.key}, cert: ]`);
  const given = Object.fromEntries(Object.entries(files).filter(([, path]) => path).map(([what, path]) => { try { return [what, read(ctx, path!)]; } catch (error) { if (error instanceof FsError) throw new Fatal(`open ${path}: ${error.message.toLowerCase()}`); throw error; } })) as Partial<Record<'ca' | 'cert' | 'key', string>>;
  const mine = readCert(given.cert ?? '');
  if (given.cert !== undefined && (!mine || readKey(given.key ?? '') !== mine.key)) throw new Fatal(mine ? 'tls: private key does not match public key' : 'tls: failed to find any PEM data in certificate input');
  const [, scheme, host, port = '2379'] = /^(?:(https?):\/\/)?([^:/]+)(?::(\d+))?/.exec(endpoint) ?? [], secure = scheme === 'https' || (scheme === undefined && files.ca !== undefined);
  const fail = async (why: string): Promise<never> => {
    await sh.wait(5);
    ctx.err(line(m.now(), 'warn', `v3@v${v}/retry_interceptor.go:65`, 'retrying of unary invoker failed', { target: `etcd-endpoints://0xc0003f45a0/${host}:${port}`, method, attempt: 0, error: `rpc error: code = DeadlineExceeded desc = latest balancer error: last connection error: connection error: desc = "${why}"` }, 'etcd-client'));
    throw new Fatal('context deadline exceeded');
  };
  const got = reach(m, host, Number(port)), ip = lookup(m, host) ?? host, k = cluster(m);
  if (!got.ok || !k || got.machine?.hostname !== 'cp01' || !['2379'].includes(port)) return fail(`transport: Error while dialing: dial tcp ${ip}:${port}: ${got.ok || got.why === 'refused' ? 'connect: connection refused' : 'i/o timeout'}`);
  if (!secure) return fail('error reading server preface: EOF');
  const server = certAt(got.machine, `${PKI}/etcd/server.crt`), trusted = certAt(got.machine, `${PKI}/etcd/ca.crt`);
  if (flags['insecure-skip-tls-verify'] !== 'true') {
    if (readCert(given.ca ?? '')?.key !== server?.by) return fail('transport: authentication handshake failed: tls: failed to verify certificate: x509: certificate signed by unknown authority');
    if (server && server.until < m.now()) return fail('transport: authentication handshake failed: tls: failed to verify certificate: x509: certificate has expired or is not yet valid');
  }
  if (!mine) return fail('error reading server preface: remote error: tls: certificate required');
  if (mine.by !== trusted?.key || mine.until < m.now()) return fail('error reading server preface: remote error: tls: bad certificate');
  if (k.down.etcd !== undefined) return fail(`transport: Error while dialing: dial tcp ${ip}:${port}: connect: connection refused`);
  return { k, endpoint };
}
const keysOf = (k: Cluster): [string, Thing][] => k.things.flatMap(t => { const kind = KINDS.find(one => one.kind === t.kind); if (!kind) return []; const plural = ({ services: 'services/specs', nodes: 'minions', ingresses: 'ingress' } as Record<string, string>)[kind.plural] ?? kind.plural, own = kind.group && !kind.group.endsWith('k8s.io') && kind.group.includes('.') ? `${kind.group}/` : ''; return [[`/registry/${own}${plural}/${t.metadata.namespace ? `${t.metadata.namespace}/` : ''}${t.metadata.name}`, t] as [string, Thing]]; }).sort(([a], [b]) => a < b ? -1 : 1);
// What lies in etcd for an object: protobuf in the real one; here its fields, readable between the signs that stand for the rest. With an encryption configuration
// a secret written since is not to be read.
function valueOf(ctx: Ctx, k: Cluster, t: Thing): string {
  const api = k.things.find(one => one.kind === 'Pod' && one.metadata.name === 'kube-apiserver-cp01'), config = api && flagsOf(api.spec)['encryption-provider-config'], since = api?.run?.containers[0]?.since ?? 0;
  if (t.kind === 'Secret' && config && Math.max(Date.parse(t.metadata.creationTimestamp), (t as Thing & { touched?: number }).touched ?? 0) >= since) {
    const text = ctx.m.world.machine('cp01')?.text(config) ?? '', provider = /-\s+(aescbc|aesgcm|secretbox|kms|identity)\s*:/.exec(text)?.[1] ?? 'aescbc', name = /-\s+name:\s*(\S+)/.exec(text)?.[1] ?? 'key1';
    if (provider !== 'identity') return `k8s:enc:${provider}:v1:${name}:${[...hash(t.metadata.uid + JSON.stringify(t.data)).repeat(6)].map((c, i) => i % 3 ? String.fromCharCode(33 + (c.charCodeAt(0) * (i + 7)) % 90) : '.').join('')}`;
  }
  const data = Object.entries(t.data ?? {}).map(([key, value]) => `\n${key}..${t.kind === 'Secret' ? atob(value) : value}`).join('');
  return `k8s\n\n${t.apiVersion}..${t.kind}\n${t.metadata.name}..${t.metadata.namespace ?? ''}.."*$${t.metadata.uid}${data}${t.type ? `\n${t.type}` : ''}${t.spec && !t.data ? `\n${JSON.stringify(t.spec)}` : ''}`;
}
function status(ctx: Ctx, path: string | undefined, how: string) {
  if (!path) throw new Fatal('snapshot status requires exactly one argument');
  const { id, size } = snapshotAt(ctx, path), found = cluster(ctx.m)?.stores?.[id], revision = found?.revision ?? 1, keys = found ? (JSON.parse(found.things) as unknown[]).length + 312 : 0, sum = hash(id + (found?.things ?? ''));
  if (how === 'table') ctx.out(table([['HASH', 'REVISION', 'TOTAL KEYS', 'TOTAL SIZE'], [sum, String(revision), String(keys), human(size)]]));
  else if (how === 'json') ctx.out(`${JSON.stringify({ hash: parseInt(sum, 16), revision, totalKey: keys, totalSize: size, version: `${api(ETCD_VERSION)}.0` })}\n`);
  else ctx.out(`${sum}, ${revision}, ${keys}, ${human(size)}\n`);
}
function snapshotAt(ctx: Ctx, path: string): { id: string; size: number; whole: boolean } {
  let text: string;
  try { text = read(ctx, path); } catch (error) { if (error instanceof FsError) throw new Fatal(error.code === 'ENOENT' ? `stat ${path}: no such file or directory` : `open ${path}: ${error.message.toLowerCase()}`); throw error; }
  const m = /^etcd-(snapshot|db) (\S+)/.exec(text);
  if (!m) throw new Fatal('snapshot file integrity check failed. Expected at least 32 bytes, invalid database');
  return { id: m[2], size: ctx.m.fs.has(path, ROOT, ctx.sh.cwd)?.size ?? 6_000_000, whole: m[1] === 'snapshot' };
}
function restore(ctx: Ctx, path: string | undefined, flags: Record<string, string>) {
  if (!path) throw new Fatal('snapshot restore requires exactly one argument');
  const { m, sh } = ctx, { id, whole } = snapshotAt(ctx, path), given = flags['data-dir'] ?? `${flags.name ?? 'default'}.etcd`, dir = sh.path(given), there = m.fs.has(dir), k = cluster(m);
  if (!whole && flags['skip-hash-check'] !== 'true') throw new Fatal('snapshot missing hash but --skip-hash-check=false');
  if (there && (there.type !== 'd' || m.fs.list(there).some(name => name !== '.' && name !== '..'))) throw new Fatal(`data-dir "${given}" not empty or could not be read`);
  if (!k?.stores) throw new Fatal('練習用のクラスタが用意されていません');
  const say = (msg: string, more: Record<string, unknown> = {}, caller = 'snapshot/v3_snapshot.go:265') => ctx.err(line(m.now(), 'info', caller, msg, more));
  say('restoring snapshot', { path, 'wal-dir': `${given}/member/wal`, 'data-dir': given, 'snap-dir': `${given}/member/snap`, 'initial-memory-map-size': 0 });
  let at = '';
  try { for (const part of `${dir}/member/snap`.split('/').filter(Boolean)) { at += `/${part}`; if (!m.fs.has(at, sh.cred)) m.fs.mkdir(at, 0o700, sh.cred); } } catch (error) { if (error instanceof FsError) throw new Fatal(`mkdir ${given}: ${error.message.toLowerCase()}`); throw error; }
  const made = `restored${++k.made}`;
  k.stores[made] = { ...k.stores[id] ?? { things: '[]', at: k.at, revision: 1 } };
  m.fs.write(`${dir}/member/snap/db`, `etcd-db ${made}\n`, sh.cred, '/', { mode: 0o600 });
  m.fs.mkdir(`${dir}/member/wal`, 0o700, sh.cred); m.fs.write(`${dir}/member/wal/0000000000000000-0000000000000000.wal`, '', sh.cred, '/', { mode: 0o600 });
  say('Trimming membership information from the backend...', {}, 'membership/store.go:138');
  say('added member', { 'cluster-id': 'cdf818194e3a8c32', 'local-member-id': '0', 'added-peer-id': '8e9e05c52164694d', 'added-peer-peer-urls': [flags['initial-advertise-peer-urls'] ?? 'http://localhost:2380'], 'added-peer-is-learner': false }, 'membership/cluster.go:424');
  say('restored snapshot', { path, 'wal-dir': `${given}/member/wal`, 'data-dir': given, 'snap-dir': `${given}/member/snap`, 'initial-memory-map-size': 0 }, 'snapshot/v3_snapshot.go:293');
}
const unknown = (word: string, name: string) => new Fatal(`unknown command "${word}" for "${name}"\nRun '${name} --help' for usage.`);
async function etcdctl(ctx: Ctx, args: string[], v = ETCD_VERSION): Promise<number> {
  const { flags, words } = parse(args, 'etcdctl'), [group, verb, ...rest] = words, { m, sh } = ctx, how = flags['write-out'] ?? 'simple';
  if (group === 'version') { ctx.out(`etcdctl version: ${v}\nAPI version: ${api(v)}\n`); return 0; }
  if (!group || flags.help) { ctx.out('練習用の etcdctl で使えるもの: snapshot save、endpoint health、endpoint status、member list、get、version\n'); return 0; }
  if (group === 'snapshot') {
    if (verb === 'status' || verb === 'restore') throw unknown(verb, 'etcdctl snapshot');
    if (verb !== 'save') throw unknown(verb ?? '', 'etcdctl snapshot');
    if (rest.length !== 1) throw new Fatal('snapshot save expects one argument');
    const path = rest[0], said = (msg: string, caller: string, more: Record<string, unknown> = {}, logger?: string) => ctx.err(line(m.now(), 'info', caller, msg, more, logger));
    try { m.fs.write(`${sh.path(path)}.part`, '', sh.cred); } catch (error) { if (error instanceof FsError) throw new Fatal(`could not open ${path}.part (open ${path}.part: ${error.message.toLowerCase()})`); throw error; }
    said('created temporary db file', 'snapshot/v3_snapshot.go:65', { path: `${path}.part` });
    let k: Cluster, endpoint: string;
    try { ({ k, endpoint } = await dial(ctx, flags, '/etcdserverpb.Maintenance/Snapshot', v)); } catch (error) { m.fs.unlink(`${sh.path(path)}.part`, sh.cred); throw error; }
    said('opened snapshot stream; downloading', `v3@v${v}/maintenance.go:236`, {}, 'client');
    said('fetching snapshot', 'snapshot/v3_snapshot.go:73', { endpoint });
    await sh.wait(0.1);
    said('completed snapshot read; closing', `v3@v${v}/maintenance.go:302`, {}, 'client');
    const id = `snapshot${++k.made}`, size = sizeOf(k);
    (k.stores ??= {})[id] = pack(k);
    m.fs.unlink(`${sh.path(path)}.part`, sh.cred);
    const node = m.fs.write(path, `etcd-snapshot ${id}\n`, sh.cred, sh.cwd, { mode: 0o600 });
    node.size = size;
    said('fetched snapshot', 'snapshot/v3_snapshot.go:89', { endpoint, size: human(size), took: '102.4ms', 'etcd-version': `${api(served(k))}.0` });
    said('saved', 'snapshot/v3_snapshot.go:98', { path });
    ctx.out(`Snapshot saved at ${path}\nServer version ${api(served(k))}.0\n`);
    return 0;
  }
  if (group === 'endpoint' && verb === 'health') {
    const shown = (flags.endpoints ?? sh.env('ETCDCTL_ENDPOINTS') ?? '127.0.0.1:2379').split(',')[0];
    let error = '';
    try { await dial(ctx, flags, '/etcdserverpb.KV/Range', v); } catch (caught) { if (!(caught instanceof Fatal) || caught.message !== 'context deadline exceeded') throw caught; error = caught.message; }
    if (how === 'table') ctx.out(table([['ENDPOINT', 'HEALTH', 'TOOK', 'ERROR'], [shown, String(!error), error ? '5.001823461s' : '8.214163ms', error]])); else if (how === 'json') ctx.out(`${JSON.stringify([{ endpoint: shown, health: !error, took: error ? '5.001823461s' : '8.214163ms', ...(error && { error }) }])}\n`);
    else (error ? ctx.err : ctx.out)(error ? `${shown} is unhealthy: failed to commit proposal: ${error}\n` : `${shown} is healthy: successfully committed proposal: took = 8.214163ms\n`);
    if (error) throw new Fatal('unhealthy cluster');
    return 0;
  }
  if (group === 'endpoint' && verb === 'status') {
    const { k, endpoint } = await dial(ctx, flags, '/etcdserverpb.Maintenance/Status', v), index = String(revisionOf(k) + 98_211), row = [endpoint, '8e9e05c52164694d', served(k), human(sizeOf(k)), 'true', 'false', '2', index, index, ''];
    ctx.out(how === 'table' ? table([['ENDPOINT', 'ID', 'VERSION', 'DB SIZE', 'IS LEADER', 'IS LEARNER', 'RAFT TERM', 'RAFT INDEX', 'RAFT APPLIED INDEX', 'ERRORS'], row]) : how === 'json' ? `${JSON.stringify([{ Endpoint: endpoint, Status: { header: { member_id: 10276657743932975000, revision: revisionOf(k), raft_term: 2 }, version: served(k), dbSize: sizeOf(k), leader: 10276657743932975000, raftIndex: Number(index), raftTerm: 2 } }])}\n` : `${row.join(', ')}\n`);
    return 0;
  }
  if (group === 'member' && verb === 'list') {
    const { k } = await dial(ctx, flags, '/etcdserverpb.Cluster/MemberList', v), homes = Object.entries(k.statics ?? {}).filter(([, list]) => list.some(s => s.part === 'etcd')).map(([name]) => ({ name, ip: k.things.find(t => t.kind === 'Node' && t.metadata.name === name)?.status.addresses?.[0].address ?? '' }));
    const rows = homes.map(({ name, ip }) => [name === 'cp01' ? '8e9e05c52164694d' : hash(name).padStart(8, '4').repeat(2), 'started', name, `https://${ip}:2380`, `https://${ip}:2379`, 'false']);
    ctx.out(how === 'table' ? table([['ID', 'STATUS', 'NAME', 'PEER ADDRS', 'CLIENT ADDRS', 'IS LEARNER'], ...rows]) : rows.map(row => `${row.join(', ')}\n`).join(''));
    return 0;
  }
  if (group === 'get') {
    if (verb === undefined) throw new Fatal('get command needs one argument as key and an optional argument as range_end');
    const { k } = await dial(ctx, flags, '/etcdserverpb.KV/Range', v);
    let list = keysOf(k).filter(([key]) => flags.prefix ? key.startsWith(verb) : key === verb);
    if (flags.limit) list = list.slice(0, Number(flags.limit));
    ctx.out(list.map(([key, t]) => flags['keys-only'] ? `${key}\n\n` : `${flags['print-value-only'] ? '' : `${key}\n`}${valueOf(ctx, k, t)}\n`).join(''));
    return 0;
  }
  if (/^(put|del|txn|watch|lease|alarm|auth|user|role|defrag|compaction|move-leader|elect|lock|check|make-mirror|downgrade|completion)$/.test(group) || group === 'member' || group === 'endpoint') throw new Absent(`etcdctl ${group}${verb && group !== 'put' ? ` ${verb}` : ''}: このコマンドは練習用の環境では使えません`);
  throw unknown(group, 'etcdctl');
}
function etcdutl(ctx: Ctx, args: string[], v = ETCD_VERSION): number {
  const { flags, words: [group, verb, path] } = parse(args, 'etcdutl');
  if (group === 'version') { ctx.out(`etcdutl version: ${v}\nAPI version: ${api(v)}\n`); return 0; }
  if (!group || flags.help) { ctx.out('練習用の etcdutl で使えるもの: snapshot status、snapshot restore、version\n'); return 0; }
  if (group !== 'snapshot') { if (/^(backup|defrag|migrate|hashkv|check|completion)$/.test(group)) throw new Absent(`etcdutl ${group}: このコマンドは練習用の環境では使えません`); throw unknown(group, 'etcdutl'); }
  if (verb === 'status') status(ctx, path, flags['write-out'] ?? 'simple'); else if (verb === 'restore') restore(ctx, path, flags); else throw unknown(verb ?? '', 'etcdutl snapshot');
  return 0;
}
const guard = (run: (ctx: Ctx, args: string[], v?: string) => Promise<number> | number) => async (ctx: Ctx, args: string[], v?: string) => {
  try { return await run(ctx, args, v); } catch (error) {
    if (error instanceof Absent) { ctx.err(`${error.message}\n`); return 2; }
    if (error instanceof Fatal) { ctx.err(`Error: ${error.message}\n`); return 1; }
    throw error;
  }
};
const run = { etcdctl: guard(etcdctl), etcdutl: guard(etcdutl) };
programs({ etcdctl: (ctx, args) => run.etcdctl(ctx, args), etcdutl: (ctx, args) => run.etcdutl(ctx, args) });
// The same in etcd's own container (`kubectl exec etcd-cp01 -- etcdctl …`), as root: it sees of its node the network and what its volumes hold, and else only the files of its image.
for (const name of ['etcdctl', 'etcdutl'] as const) INSIDE[name] = async ({ ctx, k }, pod, args) => {
  const node = ctx.m.world.machine(pod.spec.nodeName), box = pod.run?.containers[0], version = /etcd:(\d+\.\d+\.\d+)/.exec(pod.spec.containers[0].image)?.[1];
  if (!version || !box) return null;
  if (!node || !k.statics) { ctx.err(`${name}: この練習用の環境では使えません（証明書のあるノードがありません）\n`); return 2; }
  const root = `/run/containerd/io.containerd.runtime.v2.task/k8s.io/${cidOf(pod, pod.spec.containers[0], box.restarts)}/rootfs`, { fs } = node, there = (path: string) => { const full = path.startsWith('/') ? path : `/${path}`; return onHost(pod.spec, full) ?? root + full; };
  if (!fs.has(root)) fs.mkdirp(`${root}/tmp`);
  const seen = Object.assign(Object.create(fs) as typeof fs, {
    read: (path: string, cred: typeof ROOT) => fs.read(there(path), cred), has: (path: string, cred?: typeof ROOT) => fs.has(there(path), cred), unlink: (path: string, cred: typeof ROOT) => fs.unlink(there(path), cred), mkdir: (path: string, mode: number, cred: typeof ROOT) => fs.mkdir(there(path), mode, cred),
    write: (path: string, data: string, cred: typeof ROOT, _: string, how?: { mode?: number }) => fs.write(there(path), data, cred, '/', how),
  });
  const m = Object.create(node, { fs: { value: seen } }) as typeof node, sh = Object.create(ctx.sh, { cred: { value: ROOT }, cwd: { value: '/' }, env: { value: () => undefined }, path: { value: (path: string) => path.startsWith('/') ? path : `/${path}` } }) as typeof ctx.sh;
  return run[name]({ ...ctx, m, sh }, args, version);
};
