// How a request gets to a pod: the addresses behind a service, what stands at each address of the cluster, and the page that comes back.
// Only functions here, called when everything is loaded: ./cluster.ts hands on `endpoints`, `resolve` and `fetchPage` from here.
import { OUTSIDE, type Outside } from '../shell/state.ts';
import { addressesOf, COMPANY, lookup, ROUTER } from './dns.ts';
import { inPod } from './script.ts';
import { all, apiDown, BARRIERS, imageOf, isReady, matches, taggedOf, type Cluster, type Container, type Spec, type Thing } from './cluster.ts';

// What the network family keeps of a cluster, not shown. `wired`: the nodes on which the CNI plugin has been put to work. `loaded`: the Corefile each CoreDNS pod runs with, by its uid. `modes`: how kube-proxy works on each node, as it read it when it started. `turn`: counted up at every
// choice among several, for what is chance in a real cluster. `forwards`: the port-forwards that run, with the process of each.
export interface NetworkState { cni: 'calico' | 'flannel' | 'none'; wired: Record<string, true>; loaded: Record<string, { text: string; warned?: string }>; corefile?: { text?: string; at: number }; turn: number; counts: Record<string, number>; modes?: Record<string, string>; sticky: Record<string, { ip: string; at: number }>; forwards: Forward[]; addresses: number }
export interface Forward { machine: string; pid: number; port: number; addr: string; namespace: string; pod: string; to: number; asked: number }
export const network = (k: Cluster): NetworkState => (k as Cluster & { network?: NetworkState }).network ??= { cni: 'none', wired: {}, loaded: {}, turn: 0, counts: {}, sticky: {}, forwards: [], addresses: 0 };

export type ServicePort = Spec['ports'][number];
export type ServiceSpec = Spec & { externalName?: string; sessionAffinity?: string; sessionAffinityConfig?: { clientIP?: { timeoutSeconds?: number } }; externalTrafficPolicy?: string; healthCheckNodePort?: number; internalTrafficPolicy?: string; publishNotReadyAddresses?: boolean };
export interface Endpoint { addresses: string[]; conditions?: { ready?: boolean; serving?: boolean; terminating?: boolean }; hostname?: string; nodeName?: string; targetRef?: { kind: string; name: string; namespace: string; uid: string } }
export interface Slice extends Thing { addressType: string; endpoints?: Endpoint[]; ports?: { name?: string; port?: number; protocol?: string }[] }
export interface Behind { ip: string; port: number; node?: string; hostname?: string }

const number = (pod: Thing, port: ServicePort): number | undefined => typeof port.targetPort === 'string' ? pod.spec.containers.flatMap(c => c.ports ?? []).find(p => p.name === port.targetPort && (p.protocol ?? 'TCP') === (port.protocol ?? 'TCP'))?.containerPort : port.targetPort ?? port.port;
const SERVICE_NAME = 'kubernetes.io/service-name';
// The slices of a service: made from its selector, or those written by hand that name it.
export function slicesOf(k: Cluster, s: Thing): Slice[] {
  const { metadata: meta } = s, spec = s.spec as ServiceSpec;
  const slice = (n: number, ports: Slice['ports'], list: Endpoint[]): Slice => ({ apiVersion: 'discovery.k8s.io/v1', kind: 'EndpointSlice', addressType: 'IPv4', endpoints: list, ports,
    metadata: { creationTimestamp: meta.creationTimestamp, labels: { ...meta.labels, 'endpointslice.kubernetes.io/managed-by': 'endpointslice-controller.k8s.io', [SERVICE_NAME]: meta.name, ...(spec.clusterIP === 'None' && { 'service.kubernetes.io/headless': '' }) }, name: `${meta.name}-${letters(`${meta.namespace}/${meta.name}`, n)}`, namespace: meta.namespace, ownerReferences: [{ apiVersion: 'v1', kind: 'Service', name: meta.name, uid: meta.uid, controller: true }], uid: meta.uid.replace(/^.{8}/, head => ((parseInt(head, 16) ^ (0x5bd1e995 + n)) >>> 0).toString(16).padStart(8, '0')) } } as unknown as Slice);
  if (meta.name === 'kubernetes' && meta.namespace === 'default') { const one = slice(0, [{ name: 'https', port: 6443, protocol: 'TCP' }], [{ addresses: ['192.168.1.30'], conditions: { ready: true } }]); one.metadata = { creationTimestamp: meta.creationTimestamp, labels: { [SERVICE_NAME]: 'kubernetes' }, name: 'kubernetes', namespace: 'default', uid: one.metadata.uid }; return [one]; }
  if (spec.type === 'ExternalName') return [];
  if (!spec.selector || !Object.keys(spec.selector).length) return (all(k, 'EndpointSlice', meta.namespace) as Slice[]).filter(one => one.metadata.labels?.[SERVICE_NAME] === meta.name);
  // Pods whose ports of one name differ in number stand in slices of their own.
  const groups = new Map<string, { ports: Slice['ports']; list: Endpoint[] }>();
  for (const p of all(k, 'Pod', meta.namespace)) {
    if (!matches(p.metadata.labels, spec.selector) || !p.status?.podIP || !p.spec.nodeName || ['Succeeded', 'Failed'].includes(p.status.phase ?? '')) continue;
    const ports = (spec.ports ?? []).flatMap(port => { const at = number(p, port); return at ? [{ name: port.name ?? '', port: at, protocol: port.protocol ?? 'TCP' }] : []; }), key = JSON.stringify(ports), group = groups.get(key) ?? { ports, list: [] };
    const going = !!p.metadata.deletionTimestamp, up = isReady(p) || (spec.publishNotReadyAddresses === true && !going), named = p.spec as Spec & { hostname?: string; subdomain?: string };
    group.list.push({ addresses: [p.status.podIP], conditions: { ready: up, serving: up || (going && p.status.phase === 'Running'), terminating: going }, ...(named.subdomain === meta.name && { hostname: named.hostname ?? p.metadata.name }), nodeName: p.spec.nodeName, targetRef: { kind: 'Pod', name: p.metadata.name, namespace: meta.namespace!, uid: p.metadata.uid } });
    groups.set(key, group);
  }
  return groups.size ? [...groups.values()].map(({ ports, list }, n) => slice(n, ports, list)) : [slice(0, [], [])];
}
const LETTERS = 'bcdfghjklmnpqrstvwxz2456789';
// Five letters that go with a text, always the same: what a lesson shows of a slice stays true.
const letters = (text: string, n: number) => { let h = 2166136261 + n; for (const c of text) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0; return [0, 1, 2, 3, 4].map(i => LETTERS[Math.floor(h / 27 ** i) % 27]).join(''); };
export const allSlices = (k: Cluster, namespace?: string): Slice[] => {
  const services = all(k, 'Service', namespace), made = services.flatMap(s => slicesOf(k, s)).filter(one => !k.things.includes(one));
  return [...made, ...all(k, 'EndpointSlice', namespace) as Slice[]];
};
// What is ready behind one port of a service.
export const behind = (k: Cluster, s: Thing, port: ServicePort): Behind[] => slicesOf(k, s).flatMap(slice => (slice.ports ?? []).filter(p => (p.name ?? '') === (port.name ?? '') && p.port).flatMap(p => (slice.endpoints ?? []).filter(e => e.conditions?.ready !== false).flatMap(e => e.addresses.map(ip => ({ ip, port: p.port!, node: e.nodeName, hostname: e.hostname })))));
// The addresses behind a service: its ready pods.
export const endpoints = (k: Cluster, service: Thing) => (service.spec.ports ?? []).flatMap(port => behind(k, service, port).map(b => `${b.ip}:${b.port}`));

// The addresses of the cluster
export const nodeIp = (k: Cluster, name: string) => all(k, 'Node').find(n => n.metadata.name === name)?.status.addresses?.find(a => a.type === 'InternalIP')?.address;
export const balancerIps = (s: Thing) => ((s.status as { loadBalancer?: { ingress?: { ip: string }[] } } | undefined)?.loadBalancer?.ingress ?? []).map(one => one.ip);
const PC = '192.168.1.10', onHost = (pod: Thing) => (pod.spec as Spec & { hostNetwork?: boolean }).hostNetwork === true;
// The end of a connection: a pod and its port there, something outside, or the API server; or why there is none. `source`: who it comes from, as the other
// side sees it. `port`: the one that listens.
export interface Link { error?: 'refused' | 'timeout'; ip: string; port: number; source: string; pod?: Thing; outside?: Outside; api?: true }
export function connect(k: Cluster, ip: string, port: number, from: Thing | null, { protocol = 'TCP', source = from?.status.podIP ?? PC, picked = false }: { protocol?: string; source?: string; picked?: boolean } = {}): Link {
  const end = (more: Partial<Link>): Link => ({ ip, port, source, ...more }), open = (to: Thing | null, at: number) => BARRIERS.every(ask => ask(k, from, to, at, { source, target: ip, protocol }));
  if (from && /^127\./.test(ip)) return end({ pod: from });
  const fits = (p: ServicePort) => (p.protocol ?? 'TCP') === protocol;
  const services = picked ? [] : all(k, 'Service'), node = all(k, 'Node').find(n => n.status.addresses?.some(a => a.address === ip)), within = services.find(s => s.spec.clusterIP === ip);
  const held = node ? services.find(s => s.spec.ports?.some(p => p.nodePort === port && fits(p))) : services.find(s => balancerIps(s).includes(ip) && s.spec.ports.some(p => p.port === port)) ?? services.find(s => balancerIps(s).includes(ip)), service = within ?? held;
  if (service) {
    const spec = service.spec as ServiceSpec, at = spec.ports.find(p => fits(p) && (node ? p.nodePort : p.port) === port);
    if (!at) return end({ error: 'timeout' });
    let list = behind(k, service, at);
    if (!list.length) return end({ error: 'refused' });
    const outer = !within, near = from?.spec.nodeName;
    if (outer && spec.externalTrafficPolicy === 'Local') { if (node) list = list.filter(b => b.node === node.metadata.name); }
    if (!outer && spec.internalTrafficPolicy === 'Local') list = list.filter(b => b.node === near);
    if (!list.length) return end({ error: 'timeout' });
    const to = choose(k, service, list, source);
    if (outer && spec.externalTrafficPolicy !== 'Local') source = across(k, node?.metadata.name ?? list[0].node ?? '', to) ?? source;
    const next = connect(k, to.ip, to.port, from, { protocol, source, picked: true });
    return { ...next, ip };
  }
  if (node) {
    const pod = all(k, 'Pod').find(p => p.spec.nodeName === node.metadata.name && p.status?.phase === 'Running' && (onHost(p) ? p.spec.containers.some(c => listens(c).includes(port)) : p.spec.containers.some(c => hostPort(c, port))));
    if (!open(null, port)) return end({ error: 'timeout' });
    if (pod) return end({ pod, port: onHost(pod) ? port : pod.spec.containers.map(c => hostPort(c, port)).find(Boolean)! });
    return port === 6443 && node.metadata.name === 'cp01' && !apiDown(k) ? end({ api: true }) : end({ error: 'refused' });
  }
  const pod = all(k, 'Pod').find(p => p.status?.podIP === ip && !onHost(p));
  if (pod) return pod.status.phase !== 'Running' || !open(pod, port) ? end({ error: 'timeout' }) : end({ pod });
  if (/^10\./.test(ip) || !open(null, port)) return end({ error: 'timeout' });
  if (ip === ROUTER || ip === COMPANY.ip) return port === 53 ? end({}) : end({ error: 'refused' });
  if (/^192\.168\.1\.(10|20)$/.test(ip)) return end({ error: 'refused' });
  const outside = [...OUTSIDE, ...COMPANY.hosts].find(host => host.ip === ip);
  return outside?.ports.includes(port) ? end({ outside }) : end({ error: 'timeout' });
}
// Who a pod sees behind a connection from outside that a node hands on: that node, by the address of the way it takes to the pod. On the same node that is flannel's bridge
// (calico has none, and the node's own address is taken); to another node, the end of the tunnel.
function across(k: Cluster, node: string, to: Behind): string | undefined {
  const own = nodeIp(k, node), { cni } = network(k), net = `10.244.${Number(own?.split('.')[3] ?? 30) - 30}`;
  return !own || !to.ip.startsWith('10.244.') ? own : to.node !== node ? `${net}.0` : cni === 'flannel' ? `${net}.1` : own;
}
const hostPort = (c: Container, port: number) => c.ports?.find(p => (p as { hostPort?: number }).hostPort === port)?.containerPort;
// Which of the pods behind a service gets this connection: one after another, or with sessionAffinity the one that this client had.
function choose(k: Cluster, service: Thing, list: Behind[], source: string): Behind {
  const state = network(k), spec = service.spec as ServiceSpec, key = `${service.metadata.uid} ${source}`, had = state.sticky[key];
  if (spec.sessionAffinity === 'ClientIP') {
    const kept = had && k.at - had.at < (spec.sessionAffinityConfig?.clientIP?.timeoutSeconds ?? 10800) * 1000 ? list.find(b => b.ip === had.ip) : undefined, one = kept ?? list[state.turn++ % list.length];
    state.sticky[key] = { ip: one.ip, at: k.at };
    return one;
  }
  const n = state.counts[service.metadata.uid] = (state.counts[service.metadata.uid] ?? -1) + 1;
  return list[n % list.length];
}

// Pages
export interface Asked { method: string; path: string; host: string; headers: [string, string][]; source: string; secure?: boolean }
export interface Page { status: number; body: string; type?: string; headers?: [string, string][]; server?: string;
  // How long it took, in seconds (a gateway that waited for nothing).
  wait?: number }
export interface Cert { subject: string; names: string[]; issuer: string }
export type Reply = { page: string; status: number; reason: string; headers: [string, string][]; ip: string; port: number; cert?: Cert; trusted?: boolean; wait?: number } | { error: 'name' | 'refused' | 'timeout' | 'tls'; ip?: string };
export const REASONS: Record<number, string> = { 200: 'OK', 204: 'No Content', 301: 'Moved Permanently', 302: 'Found', 303: 'See Other', 307: 'Temporary Redirect', 308: 'Permanent Redirect', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 405: 'Not Allowed', 500: 'Internal Server Error', 502: 'Bad Gateway', 503: 'Service Temporarily Unavailable', 504: 'Gateway Time-out' };
export const errorPage = (status: number, server: string): Page => ({ status, server, type: 'text/html', body: `<html>\n<head><title>${status} ${REASONS[status]}</title></head>\n<body>\n<center><h1>${status} ${REASONS[status]}</h1></center>\n<hr><center>${server}</center>\n</body>\n</html>\n` });
// Programs in a container that answer by more than a fixed page (an ingress controller, a gateway), by the name of their image: the ports they listen on,
// the certificate they show on one of them (null: no TLS there), and the page.
export interface Program { ports: (k: Cluster, pod: Thing) => number[]; cert?: (k: Cluster, pod: Thing, port: number, host: string) => Cert | null; page: (k: Cluster, pod: Thing, port: number, asked: Asked) => Page }
export const PROGRAMS: Record<string, Program> = {};
// What the API server answers to a request made by hand.
export const API: { page: (k: Cluster, from: Thing | null, asked: Asked) => Page } = {
  page: (k, _, { path }) => /^\/(healthz|livez|readyz)$/.test(path) ? { status: 200, body: 'ok' } : path === '/version' ? { status: 200, type: 'application/json', body: '{\n  "major": "1",\n  "minor": "37",\n  "gitVersion": "v1.37.0"\n}' }
    : { status: 403, type: 'application/json', body: `{\n  "kind": "Status",\n  "apiVersion": "v1",\n  "metadata": {},\n  "status": "Failure",\n  "message": "forbidden: User \\"system:anonymous\\" cannot get path \\"${path}\\"",\n  "reason": "Forbidden",\n  "details": {},\n  "code": 403\n}\n` },
};
const nameOf = (c: Container) => taggedOf(c.image).replace(/:[^/:]*$/, '');
const listens = (c: Container): number[] => { const { serve } = imageOf(c.image)?.image ?? {}; return serve && !c.command ? [serve.port] : []; };
// The page a pod gives on a port, or null when nothing listens there.
export function pageAt(k: Cluster, pod: Thing, port: number, asked: Asked, inner = false): Page | null {
  for (const [i, c] of pod.spec.containers.entries()) {
    const program = PROGRAMS[nameOf(c)];
    if (program && pod.run?.containers[i].state === 'running' && program.ports(k, pod).includes(port)) return program.page(k, pod, port, asked);
  }
  const got = inPod({ k, pod, at: k.at }, port, asked.path, inner);
  if ('error' in got) return null;
  const page: Page = { status: got.status ?? 200, body: got.page }, i = pod.spec.containers.findIndex(c => /^(docker\.io\/)?(library\/)?(nginx|httpd)$/.test(nameOf(c)) && listens(c).includes(port));
  if (i >= 0) pod.run!.containers[i].log.push({ at: k.at, text: `${asked.source} - - [${new Date(k.at).toUTCString().replace(/^\w+, (\d+) (\w+) (\d+) ([\d:]+).*$/, '$1/$2/$3:$4 +0000')}] "${asked.method} ${asked.path} HTTP/1.1" ${page.status} ${page.body.length} "-" "${asked.headers.find(([key]) => /^user-agent$/i.test(key))?.[1] ?? '-'}" "-"` });
  return page;
}
export const localhost = (host: string) => host === 'localhost' || /^127\./.test(host);
// What answers at an address of the cluster: a page, or why there is none.
export function fetchPage(k: Cluster, host: string, port: number, namespace: string, from: Thing | null = null, how: string | Partial<Asked> & {
  // Another address to go to than the one the name stands for (curl --resolve).
  via?: string } = {}): Reply {
  const { source, via, ...ask } = typeof how === 'string' ? { path: how } as Partial<Asked> & { via?: string } : how;
  let ip = via ?? host;
  if (localhost(host) && from) ip = '127.0.0.1';
  else if (!/^\d+(\.\d+){3}$/.test(ip)) { const [found] = addressesOf(lookup(k, from, host, namespace)); if (!found) return { error: 'name' }; ip = found; }
  const link = connect(k, ip, port, from, { source });
  if (link.error) return { error: link.error, ip };
  const asked: Asked = { method: 'GET', path: '/', headers: [], ...ask, host: ask.host ?? `${host}${port === (ask.secure ? 443 : 80) ? '' : `:${port}`}`, source: link.source };
  return replyOf(k, link, asked, from);
}
// Whether something listens on a port of a pod. `inner`: asked at 127.0.0.1, where what listens only there is found too.
export const opens = (k: Cluster, pod: Thing, port: number, inner = false) => pod.spec.containers.some((c, i) => pod.run?.containers[i]?.state === 'running' && PROGRAMS[nameOf(c)]?.ports(k, pod).includes(port)) || !('error' in inPod({ k, pod, at: k.at }, port, '/', inner));
// The certificate shown at the end of a connection for a name, or null where no TLS is spoken.
export function certOf(k: Cluster, link: Link, host: string): Cert | null {
  if (link.api) return { subject: 'kube-apiserver', issuer: 'kubernetes', names: ['kubernetes', 'kubernetes.default', 'kubernetes.default.svc', 'kubernetes.default.svc.cluster.local', 'cp01'] };
  if (link.outside) return { subject: link.outside.names[0], issuer: 'Practice Root CA', names: link.outside.names };
  const { pod, port } = link, program = pod?.spec.containers.map(c => PROGRAMS[nameOf(c)]).find(one => one?.ports(k, pod).includes(port));
  return pod && program?.cert?.(k, pod, port, host.replace(/:\d+$/, '')) || null;
}
export function replyOf(k: Cluster, link: Link, asked: Asked, from: Thing | null = null): Reply {
  const { ip } = link, cert = asked.secure ? certOf(k, link, asked.host) ?? undefined : undefined;
  let page: Page | null = null;
  if (link.api) { if (!asked.secure) page = { status: 400, body: 'Client sent an HTTP request to an HTTPS server.\n' }; else page = API.page(k, from, asked); }
  else if (link.outside) { const path = asked.path.replace(/[?#].*$/, ''), body = link.outside.pages?.[path]; page = body === undefined ? errorPage(404, 'nginx') : { status: 200, body, type: 'text/html' }; }
  else if (link.pod) {
    const { pod, port } = link, inner = /^127\./.test(ip);
    if (!opens(k, pod, port, inner)) return { error: 'refused', ip };
    if (asked.secure && !cert) return { error: 'tls', ip };
    page = !asked.secure && certOf(k, link, asked.host) ? { status: 400, body: 'Client sent an HTTP request to an HTTPS server.\n' } : pageAt(k, pod, port, asked, inner);
  }
  if (!page) return { error: 'refused', ip };
  const headers: [string, string][] = [...(page.server ? [['Server', page.server] as [string, string]] : []), ['Date', new Date(k.at).toUTCString()], ['Content-Type', page.type ?? (page.body.startsWith('<') ? 'text/html' : 'text/plain; charset=utf-8')], ['Content-Length', String(new TextEncoder().encode(page.body).length)], ...page.headers ?? []];
  return { page: page.body, status: page.status, reason: REASONS[page.status] ?? (page.status === 400 ? 'Bad Request' : 'OK'), headers, ip, port: link.port, cert, trusted: link.outside !== undefined, wait: page.wait };
}
