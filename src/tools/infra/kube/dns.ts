// Names in the cluster: CoreDNS as its Corefile sets it (the ConfigMap `coredns` in kube-system), the records Kubernetes makes for services and
// pods, and the resolv.conf that a pod gets. Only functions here, called when everything is loaded: ./cluster.ts and this file know each other.
import { OUTSIDE, type Outside } from '../shell/state.ts';
import { all, find, isReady, type Cluster, type Spec, type Thing } from './cluster.ts';
import { behind, connect, network, slicesOf, type Behind } from './traffic.ts';

export const DOMAIN = 'cluster.local', DNS_IP = '10.96.0.10', ROUTER = '192.168.1.1';
export const COREFILE = `.:53 {
    errors
    health {
       lameduck 5s
    }
    ready
    kubernetes cluster.local in-addr.arpa ip6.arpa {
       pods insecure
       fallthrough in-addr.arpa ip6.arpa
       ttl 30
    }
    prometheus :9153
    forward . /etc/resolv.conf {
       max_concurrent 1000
    }
    cache 30 {
       disable success cluster.local
       disable denial cluster.local
    }
    loop
    reload
    loadbalance
}
`;

// The Corefile
interface Plugin { name: string; args: string[]; body: string[][] }
export interface Block { zones: string[]; plugins: Plugin[] }
// The plugins compiled into CoreDNS, in the order in which they get a question, whatever order the file has them in.
const PLUGINS = 'root metadata geoip cancel tls quic timeouts multisocket reload nsid bufsize bind debug trace ready health pprof prometheus errors log dnstap local dns64 any chaos loadbalance tsig cache rewrite header dnssec autopath minimal template transfer hosts route53 azure clouddns k8s_external kubernetes file auto secondary etcd loop forward grpc erratic whoami on sign view acl nomad'.split(' ');
export function readCorefile(text: string): { blocks: Block[] } | { error: string } {
  const lines = text.split('\n').map((line, i) => ({ at: i + 1, words: (line.replace(/(^|\s)#.*$/, '').match(/"[^"]*"|[^\s"]+/g) ?? []).map(w => w.replace(/^"|"$/g, '')) })).filter(line => line.words.length);
  const fail = (at: number, why: string) => ({ error: `/etc/coredns/Corefile:${at} - Error during parsing: ${why}` }), last = text.replace(/\n+$/, '').split('\n').length;
  const blocks: Block[] = [];
  for (let i = 0; i < lines.length;) {
    const { at, words } = lines[i++];
    if (words.at(-1) !== '{') return blocks.length || words[0] === '}' ? fail(at, `Unexpected '${words[0]}', expecting '{'`) : fail(at, `Unknown directive '${words[0]}'`);
    const block: Block = { zones: words.slice(0, -1).map(zone => zone.replace(/,$/, '').replace(/^dns:\/\//, '').replace(/:\d+$/, '').replace(/\.$/, '') || '.'), plugins: [] };
    for (;; i++) {
      if (i >= lines.length) return fail(last, 'Unexpected EOF');
      const { at: here, words: [name, ...args] } = lines[i];
      if (name === '}') { i++; break; }
      if (!PLUGINS.includes(name)) return fail(here, `Unknown directive '${name}'`);
      const plugin: Plugin = { name, args, body: [] };
      if (args.at(-1) === '{') {
        args.pop();
        for (i++; ; i++) { if (i >= lines.length) return fail(last, 'Unexpected EOF'); if (lines[i].words[0] === '}') break; plugin.body.push(lines[i].words); }
      }
      if (name === 'forward' && args.length < 2) return { error: `plugin/forward: /etc/coredns/Corefile:${here} - Error during parsing: Wrong argument count or unexpected line ending after '${args.at(-1) ?? 'forward'}'` };
      if (name === 'forward') { const bad = args.slice(1).find(to => !/^(\/|(tls:\/\/|dns:\/\/)?\d+(\.\d+){3}(:\d+)?$)/.test(to)); if (bad) return { error: `plugin/forward: not an IP address or file: "${bad}"` }; }
      block.plugins.push(plugin);
    }
    const twice = blocks.flatMap(one => one.zones).find(zone => block.zones.includes(zone));
    if (twice) return { error: `cannot serve dns://${twice === '.' ? '.' : `${twice}.`}:53 - it is already defined` };
    blocks.push(block);
  }
  for (const block of blocks) block.plugins.sort((a, b) => PLUGINS.indexOf(a.name) - PLUGINS.indexOf(b.name));
  return { blocks };
}
export const corefileOf = (k: Cluster) => find(k, 'ConfigMap', 'coredns', 'kube-system')?.data?.Corefile;

// Records
export interface Record { name: string; type: string; data: string; ttl: number }
export interface Answer { status: 'NOERROR' | 'NXDOMAIN' | 'SERVFAIL' | 'REFUSED' | 'TIMEOUT'; records: Record[]; server: string }
type Told = Pick<Answer, 'status' | 'records'>;
const inside = (name: string, zone: string) => zone === '.' || name === zone || name.endsWith(`.${zone}`);
const NOTHING: Told = { status: 'NXDOMAIN', records: [] };
const LAN: { [name: string]: string } = { 'pc01.example.lan': '192.168.1.10', 'server01.example.lan': '192.168.1.20', 'cp01.example.lan': '192.168.1.30', 'node01.example.lan': '192.168.1.31', 'node02.example.lan': '192.168.1.32' };
// A company's own name server, for the lessons that send some names to another one (`forward`), and the hosts it knows.
export const COMPANY: { ip: string; hosts: Outside[] } = { ip: '192.168.1.53', hosts: [
  { ip: '192.168.1.60', names: ['wiki.corp.example.net'], ports: [80], pages: { '/': '<h1>wiki</h1>\n' } },
  // An old database that is no part of the cluster, for services without a selector.
  { ip: '192.168.1.70', names: ['db.corp.example.net'], ports: [5432] },
] };
export function upstream(ip: string, name: string, type = 'A'): Told {
  if (ip !== ROUTER && ip !== COMPANY.ip) return { status: 'SERVFAIL', records: [] };
  const got = ip === COMPANY.ip ? COMPANY.hosts.find(host => host.names.includes(name))?.ip : OUTSIDE.find(host => host.names.includes(name))?.ip ?? LAN[name];
  return !got ? NOTHING : { status: 'NOERROR', records: type === 'A' ? [{ name, type: 'A', data: got, ttl: 30 }] : [] };
}
const dashed = (ip: string) => ip.replace(/\./g, '-');
// The name that a pod's address has under its service: the one it was given, or the address itself.
const hostOf = (one: Behind) => one.hostname ?? dashed(one.ip);
function kubernetes(k: Cluster, plugin: Plugin, name: string, type: string, onward: (name: string) => Told): Told {
  const ttl = Number(plugin.body.find(line => line[0] === 'ttl')?.[1] ?? 5), a = (list: string[]): Told => ({ status: 'NOERROR', records: type === 'A' ? list.map(data => ({ name, type: 'A', data, ttl })) : [] });
  if (type === 'PTR') {
    const ip = name.replace(/\.in-addr\.arpa$/, '').split('.').reverse().join('.'), one = all(k, 'Service').find(s => s.spec.clusterIP === ip);
    const full = one ? `${one.metadata.name}.${one.metadata.namespace}` : all(k, 'Service').flatMap(s => ready(k, s).filter(b => b.ip === ip).map(b => `${hostOf(b)}.${s.metadata.name}.${s.metadata.namespace}`))[0];
    return full ? { status: 'NOERROR', records: [{ name, type: 'PTR', data: `${full}.svc.${DOMAIN}.`, ttl }] } : NOTHING;
  }
  const words = name.slice(0, -DOMAIN.length - 1).split('.'), kind = words.pop(), ns = words.pop() ?? '';
  if (kind === 'pod') {
    const mode = plugin.body.find(line => line[0] === 'pods')?.[1] ?? 'disabled', ip = words[0]?.replace(/-/g, '.') ?? '';
    return words.length !== 1 || mode === 'disabled' || !/^\d+(\.\d+){3}$/.test(ip) || !find(k, 'Namespace', ns) || (mode === 'verified' && !all(k, 'Pod', ns).some(p => p.status?.podIP === ip)) ? NOTHING : a([ip]);
  }
  const id = words.pop(), service = kind === 'svc' && id ? find(k, 'Service', id, ns) : undefined;
  if (!service) return NOTHING;
  const { spec } = service, base = `${id}.${ns}.svc.${DOMAIN}`;
  if (spec.type === 'ExternalName') {
    if (words.length) return NOTHING;
    const target = (spec as Spec & { externalName: string }).externalName.replace(/\.$/, '');
    return { status: 'NOERROR', records: [{ name, type: 'CNAME', data: `${target}.`, ttl }, ...onward(target).records] };
  }
  const live = ready(k, service), none = spec.clusterIP === 'None';
  if (words.length === 2 && words.every(w => w.startsWith('_'))) {
    const port = (spec.ports ?? []).find(p => p.name === words[0].slice(1) && (p.protocol ?? 'TCP').toLowerCase() === words[1].slice(1));
    if (!port) return NOTHING;
    const list = none ? behind(k, service, port).map(b => `0 ${Math.floor(100 / Math.max(1, live.length))} ${b.port} ${hostOf(b)}.${base}.`) : [`0 100 ${port.port} ${base}.`];
    return { status: 'NOERROR', records: type === 'SRV' ? list.map(data => ({ name, type: 'SRV', data, ttl })) : [] };
  }
  if (words.length === 1) { const one = live.filter(b => hostOf(b) === words[0] || dashed(b.ip) === words[0]); return one.length ? a(one.map(b => b.ip)) : NOTHING; }
  if (words.length) return NOTHING;
  return none ? live.length ? a(live.map(b => b.ip)) : NOTHING : a([spec.clusterIP]);
}
// The addresses behind a service whose pods are ready, each once, whatever its ports.
function ready(k: Cluster, service: Thing): Behind[] {
  const seen = new Set<string>();
  return slicesOf(k, service).flatMap(slice => (slice.endpoints ?? []).filter(e => e.conditions?.ready !== false).flatMap(e => e.addresses.map(ip => ({ ip, port: 0, node: e.nodeName, hostname: e.hostname })))).filter(b => !seen.has(b.ip) && seen.add(b.ip));
}
// What rewrite makes of a name: the first rule that fits.
function rewritten(plugins: Plugin[], name: string): string {
  for (const { args, body } of plugins) for (const rule of body.length ? body : [args]) {
    const words = /^(stop|continue)$/.test(rule[0]) ? rule.slice(1) : rule;
    if (words[0] !== 'name') continue;
    const how = /^(exact|prefix|suffix|substring|regex)$/.test(words[1]) ? words[1] : 'exact', [from = '', to = ''] = words.slice(how === words[1] ? 2 : 1).map(w => how === 'regex' ? w : w.replace(/\.$/, ''));
    if (how === 'exact' && name === from) return to;
    if (how === 'prefix' && name.startsWith(from)) return to + name.slice(from.length);
    if (how === 'suffix' && name.endsWith(from)) return name.slice(0, name.length - from.length) + to;
    if (how === 'substring' && name.includes(from)) return name.replaceAll(from, to);
    if (how === 'regex') { const m = new RegExp(from).exec(`${name}.`) ?? new RegExp(from).exec(name); if (m) return to.replace(/\{(\d)\}/g, (_, n: string) => m[Number(n)] ?? '').replace(/\.$/, ''); }
  }
  return name;
}
// What a server with this Corefile says to a question.
export function answer(k: Cluster, blocks: Block[], asked: string, type: string, depth = 0): Told {
  const block = blocks.filter(one => one.zones.some(zone => inside(asked, zone))).sort((a, b) => longest(b, asked) - longest(a, asked))[0];
  if (!block) return { status: 'REFUSED', records: [] };
  const name = rewritten(block.plugins.filter(p => p.name === 'rewrite'), asked), onward = (other: string) => depth > 4 ? NOTHING : answer(k, blocks, other, type, depth + 1);
  const named = (told: Told): Told => name === asked ? told : { ...told, records: told.records.map(r => r.name === name ? { ...r, name: asked } : r) };
  for (const plugin of block.plugins) {
    const { args, body } = plugin, falls = body.find(line => line[0] === 'fallthrough'), through = falls !== undefined && (falls.length === 1 || falls.slice(1).some(zone => inside(name, zone)));
    if (plugin.name === 'hosts') {
      const lines = body.filter(line => /^\d+(\.\d+){3}$/.test(line[0])), got = lines.filter(line => line.slice(1).includes(name)).map(line => line[0]), zones = args.filter(arg => !arg.startsWith('/'));
      if (zones.length && !zones.some(zone => inside(name, zone))) continue;
      if (got.length) return named({ status: 'NOERROR', records: type === 'A' ? got.map(data => ({ name, type: 'A', data, ttl: 3600 })) : [] });
      if (!through) return { status: 'SERVFAIL', records: [] };
    }
    if (plugin.name === 'kubernetes') {
      const zones = args.length ? args : block.zones;
      if (!zones.some(zone => inside(name, zone)) || !(inside(name, DOMAIN) || type === 'PTR')) continue;
      const got = kubernetes(k, plugin, name, type, onward);
      if (got.status !== 'NXDOMAIN' || !through) return named(got);
    }
    if (plugin.name === 'forward' && inside(name, args[0].replace(/(.)\.$/, '$1')) && !body.some(line => line[0] === 'except' && line.slice(1).some(zone => inside(name, zone.replace(/\.$/, ''))))) {
      const to = args.slice(1).map(one => one.startsWith('/') ? ROUTER : one.replace(/^\w+:\/\//, '').replace(/:\d+$/, ''));
      return named(type === 'PTR' ? NOTHING : upstream(to.find(ip => ip === ROUTER || ip === COMPANY.ip) ?? to[0], name, type));
    }
  }
  return { status: 'SERVFAIL', records: [] };
}
const longest = (block: Block, name: string) => Math.max(...block.zones.filter(zone => inside(name, zone)).map(zone => zone === '.' ? 0 : zone.length));

// Asking
export interface Resolv { search: string[]; servers: string[]; options: string[] }
interface PodDns { dnsPolicy?: string; dnsConfig?: { nameservers?: string[]; searches?: string[]; options?: { name: string; value?: string }[] }; hostNetwork?: boolean }
export function resolvOf(pod: Thing | null, namespace = pod?.metadata.namespace ?? 'default'): Resolv {
  const { dnsPolicy = 'ClusterFirst', dnsConfig: own, hostNetwork } = (pod?.spec ?? {}) as unknown as PodDns;
  const given = pod?.run?.dns ?? [DNS_IP];
  const inCluster = given.length > 0 && (dnsPolicy === 'ClusterFirstWithHostNet' || (dnsPolicy === 'ClusterFirst' && !hostNetwork));
  const base: Resolv = dnsPolicy === 'None' ? { search: [], servers: [], options: [] } : inCluster ? { search: [`${namespace}.svc.${DOMAIN}`, `svc.${DOMAIN}`, DOMAIN], servers: given, options: ['ndots:5'] } : { search: [], servers: [ROUTER], options: [] };
  const added = (own?.options ?? []).map(o => o.value === undefined ? o.name : `${o.name}:${o.value}`), nameOf = (option: string) => option.split(':')[0];
  return { search: [...new Set([...base.search, ...own?.searches ?? []])], servers: [...new Set([...base.servers, ...own?.nameservers ?? []])].slice(0, 3), options: [...base.options.filter(o => !added.some(n => nameOf(n) === nameOf(o))), ...added] };
}
export const resolvConf = (pod: Thing | null, namespace?: string) => { const { search, servers, options } = resolvOf(pod, namespace); return `${search.length ? `search ${search.join(' ')}\n` : ''}${servers.map(ip => `nameserver ${ip}\n`).join('')}${options.length ? `options ${options.join(' ')}\n` : ''}`; };
// One question to one name server, from a pod (null: from the cluster's own programs).
export function query(k: Cluster, from: Thing | null, server: string, name: string, type = 'A'): Answer {
  const full = name.replace(/\.$/, '').toLowerCase(), told = (got: Told): Answer => ({ ...got, server });
  if (server === ROUTER || server === COMPANY.ip) return connect(k, server, 53, from, { protocol: 'UDP' }).error ? told({ status: 'TIMEOUT', records: [] }) : told(type === 'PTR' ? NOTHING : upstream(server, full, type));
  const to = connect(k, server, 53, from, { protocol: 'UDP' });
  if (to.error || !to.pod || to.pod.metadata.labels?.['k8s-app'] !== 'kube-dns' || !isReady(to.pod)) return told({ status: 'TIMEOUT', records: [] });
  const read = readCorefile(network(k).loaded[to.pod.metadata.uid]?.text ?? corefileOf(k) ?? COREFILE);
  if ('error' in read) return told({ status: 'TIMEOUT', records: [] });
  const got = answer(k, read.blocks, full, type), block = read.blocks.filter(one => one.zones.some(zone => inside(full, zone))).sort((a, b) => longest(b, full) - longest(a, full))[0];
  if (block?.plugins.some(p => p.name === 'log')) to.pod.run!.containers[0].log.push({ at: k.at, text: `[INFO] ${to.source}:${32768 + (k.at / 500 * 37) % 28000 | 0} - ${(k.at / 500 * 7919) % 65536 | 0} "${type} IN ${full}. udp ${full.length + 18} false 512" ${got.status} qr,aa,rd ${full.length * 2 + 34} 0.000${100 + full.length}s` });
  return told(got);
}
// A name as a program asks for it: through the search list, by the number of its dots.
export function lookup(k: Cluster, from: Thing | null, name: string, namespace?: string, type = 'A'): Answer & { full: string } {
  const { search, servers, options } = resolvOf(from, namespace), dots = Number(options.find(o => o.startsWith('ndots:'))?.slice(6) ?? 1), listed = search.map(zone => `${name}.${zone}`);
  const tries = name.endsWith('.') ? [name] : name.split('.').length - 1 >= dots ? [name, ...listed] : [...listed, name];
  let last: Answer & { full: string } = { status: 'TIMEOUT', records: [], server: servers[0] ?? '', full: name };
  for (const full of tries) for (const server of servers) {
    const got = query(k, from, server, full, type);
    if (got.status === 'TIMEOUT') { if (server === servers.at(-1)) return { ...got, full }; continue; }
    if (got.status === 'NOERROR' && got.records.some(r => r.type === type)) return { ...got, full: full.replace(/\.$/, '') };
    last = { ...got, full }; break;
  }
  return last;
}
export const addressesOf = (got: Answer) => got.records.filter(r => r.type === 'A').map(r => r.data);
// The full name and address a name stands for inside the cluster, asked from a namespace.
export function resolve(k: Cluster, name: string, namespace: string): { full: string; ip: string } | null {
  const got = lookup(k, null, name, namespace), [ip] = addressesOf(got);
  return ip ? { full: got.full, ip } : null;
}
