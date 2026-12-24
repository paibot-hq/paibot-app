// NetworkPolicy: which pods may speak to which, when the CNI plugin acts on it (./network.ts: calico does, flannel does not).
import { addKind, all, BARRIERS, find, type Cluster, type Spec, type Thing } from './cluster.ts';
import { COMPLETE, names, SHAPES, TOP, type Shape } from './manifest.ts';
import { AGE, eventsOf, field, lines, NAME, notes, REPORTS, TABLES } from './print.ts';
import { guarded } from './network.ts';

interface Labels { matchLabels?: Record<string, string>; matchExpressions?: { key: string; operator: string; values?: string[] }[] }
interface Peer { podSelector?: Labels; namespaceSelector?: Labels; ipBlock?: { cidr: string; except?: string[] } }
interface PolicyPort { protocol?: string; port?: number | string; endPort?: number }
interface PolicySpec { podSelector?: Labels; policyTypes?: string[]; ingress?: { from?: Peer[]; ports?: PolicyPort[] }[]; egress?: { to?: Peer[]; ports?: PolicyPort[] }[] }
const specOf = (t: Thing) => t.spec as unknown as PolicySpec;

addKind('NetworkPolicy', 'networkpolicies', 'netpol', 'networking.k8s.io');
const SELECTOR: Shape = { matchLabels: null, matchExpressions: names('key operator values') }, PEER: Shape = { podSelector: SELECTOR, namespaceSelector: SELECTOR, ipBlock: names('cidr except') }, PORTS = names('protocol port endPort');
SHAPES.NetworkPolicy = { ...TOP, spec: { podSelector: SELECTOR, policyTypes: null, ingress: { from: PEER, ports: PORTS }, egress: { to: PEER, ports: PORTS } } };
const isCidr = (text: string) => { const [ip, bits, more] = String(text).split('/'); return more === undefined && /^\d+(\.\d+){3}$/.test(ip) && ip.split('.').every(n => Number(n) < 256) && /^\d+$/.test(bits ?? '') && Number(bits) <= 32; };
COMPLETE.NetworkPolicy = (_, thing, faults) => {
  const spec = specOf(thing);
  spec.podSelector ??= {};
  for (const [side, peers] of [['ingress', 'from'], ['egress', 'to']] as const) (spec[side] ?? []).forEach((rule, i) => {
    (rule?.ports ?? []).forEach((port, n) => {
      const path = `spec.${side}[${i}].ports[${n}]`;
      port.protocol ??= 'TCP';
      if (!['SCTP', 'TCP', 'UDP'].includes(port.protocol)) faults.push(`${path}.protocol: Unsupported value: "${port.protocol}": supported values: "SCTP", "TCP", "UDP"`);
      if (port.endPort !== undefined && port.port === undefined) faults.push(`${path}.endPort: Invalid value: ${port.endPort}: may not be specified when \`port\` is not specified`);
      else if (port.endPort !== undefined && typeof port.port === 'string') faults.push(`${path}.endPort: Invalid value: ${port.endPort}: may not be specified when \`port\` is non-numeric`);
      else if (port.endPort !== undefined && port.endPort < Number(port.port)) faults.push(`${path}.endPort: Invalid value: ${port.endPort}: must be greater than or equal to \`port\``);
    });
    ((rule as Record<string, Peer[] | undefined> | null)?.[peers] ?? []).forEach((peer, n) => {
      const path = `spec.${side}[${i}].${peers}[${n}]`;
      if (!peer || !Object.keys(peer).length) { faults.push(`${path}: Required value: must specify a peer`); return; }
      if (peer.ipBlock && (peer.podSelector || peer.namespaceSelector)) faults.push(`${path}: Forbidden: may not specify both ipBlock and another peer`);
      if (peer.ipBlock && !isCidr(peer.ipBlock.cidr)) faults.push(`${path}.ipBlock.cidr: ${peer.ipBlock.cidr ? `Invalid value: "${peer.ipBlock.cidr}": must be a valid CIDR value, (e.g. 10.9.8.0/24 or 2001:db8::/64)` : 'Required value'}`);
      else for (const [e, except] of (peer.ipBlock?.except ?? []).entries()) if (!isCidr(except) || !within(except.split('/')[0], peer.ipBlock!.cidr) || Number(except.split('/')[1]) <= Number(peer.ipBlock!.cidr.split('/')[1])) faults.push(`${path}.ipBlock.except[${e}]: Invalid value: "${except}": must be a strict subset of \`cidr\``);
    });
  });
  spec.policyTypes?.forEach((type, i) => { if (!['Egress', 'Ingress'].includes(type)) faults.push(`spec.policyTypes[${i}]: Unsupported value: "${type}": supported values: "Egress", "Ingress"`); });
  // Ingress always, egress only when something is said of it.
  spec.policyTypes ??= spec.egress?.length ? ['Ingress', 'Egress'] : ['Ingress'];
};
const number = (ip: string) => ip.split('.').reduce((n, part) => n * 256 + Number(part), 0);
const within = (ip: string, cidr: string) => { const [base, bits] = cidr.split('/'), size = 2 ** (32 - Number(bits)); return Math.floor(number(ip) / size) === Math.floor(number(base) / size); };
export const chosen = (labels: Record<string, string> = {}, s: Labels | undefined) => Object.entries(s?.matchLabels ?? {}).every(([key, value]) => labels[key] === String(value))
  && (s?.matchExpressions ?? []).every(({ key, operator, values = [] }) => operator === 'Exists' ? key in labels : operator === 'DoesNotExist' ? !(key in labels) : operator === 'In' ? values.includes(labels[key]) : !values.includes(labels[key]));

// Whether a rule's peers take in the other side: a pod by its labels and its namespace's, anything by its address.
function takes(k: Cluster, policy: Thing, peers: Peer[] | undefined, pod: Thing | null, ip: string) {
  if (!peers?.length) return true;
  return peers.some(({ podSelector, namespaceSelector, ipBlock }) => {
    if (ipBlock) return within(ip, ipBlock.cidr) && !(ipBlock.except ?? []).some(part => within(ip, part));
    if (!pod) return false;
    const space = pod.metadata.namespace!;
    return (namespaceSelector ? chosen({ 'kubernetes.io/metadata.name': space, ...find(k, 'Namespace', space)?.metadata.labels }, namespaceSelector) : space === policy.metadata.namespace) && (!podSelector || chosen(pod.metadata.labels, podSelector));
  });
}
// A port by its name is the one the receiving pod calls so.
const fits = (ports: PolicyPort[] | undefined, port: number, protocol: string, to: Thing | null) => !ports?.length || ports.some(p => (p.protocol ?? 'TCP') === protocol && (p.port === undefined || (typeof p.port === 'string' ? to?.spec.containers.some(c => c.ports?.some(one => one.name === p.port && one.containerPort === port && (one.protocol ?? 'TCP') === protocol)) : p.endPort ? port >= p.port && port <= p.endPort : p.port === port)));
const onHost = (pod: Thing | null) => (pod?.spec as Spec & { hostNetwork?: boolean } | undefined)?.hostNetwork === true;
BARRIERS.push((k, from, to, port, { source, target, protocol }) => {
  if (!guarded(k) || (from && from === to)) return true;
  const over = (pod: Thing, type: string) => onHost(pod) ? [] : all(k, 'NetworkPolicy', pod.metadata.namespace).filter(p => specOf(p).policyTypes!.includes(type) && chosen(pod.metadata.labels, specOf(p).podSelector));
  // A pod on the node's own network is seen as its node, not as a pod.
  const far = onHost(from) ? null : from, near = onHost(to) ? null : to;
  const out = from ? over(from, 'Egress') : [], into = to ? over(to, 'Ingress') : [];
  return (!out.length || out.some(p => (specOf(p).egress ?? []).some(rule => takes(k, p, rule?.to, near, to?.status.podIP ?? target) && fits(rule?.ports, port, protocol, to))))
    && (!into.length || into.some(p => (specOf(p).ingress ?? []).some(rule => takes(k, p, rule?.from, far, far ? far.status.podIP! : source) && fits(rule?.ports, port, protocol, to))));
});

// What kubectl shows
const words = (s: Labels | undefined) => [...Object.entries(s?.matchLabels ?? {}).sort(([a], [b]) => a < b ? -1 : 1).map(([key, value]) => `${key}=${value}`), ...(s?.matchExpressions ?? []).map(({ key, operator, values = [] }) => operator === 'Exists' ? key : operator === 'DoesNotExist' ? `!${key}` : `${key} ${operator === 'In' ? 'in' : 'notin'} (${[...values].sort().join(',')})`)].join(',') || '<none>';
TABLES.NetworkPolicy = { columns: [NAME, ['POD-SELECTOR', t => words(specOf(t).podSelector)], AGE] };
function rules(list: { ports?: PolicyPort[]; peers?: Peer[] }[], side: 'From' | 'To'): string {
  const [way, end] = side === 'From' ? ['ingress', 'source'] : ['egress', 'destination'], pad = '    ';
  if (!list.length) return `${pad}<none> (Selected pods are isolated for ${way} connectivity)\n`;
  return list.map(({ ports, peers }) => (ports?.length ? ports.map(p => `${pad}To Port: ${p.port ?? '<any>'}${p.endPort ? `-${p.endPort}` : ''}/${p.protocol}\n`).join('') : `${pad}To Port: <any> (traffic allowed to all ports)\n`)
    + (peers?.length ? peers.map(({ podSelector, namespaceSelector, ipBlock }) => `${pad}${side}:\n${ipBlock ? `${pad}  IPBlock:\n${pad}    CIDR: ${ipBlock.cidr}\n${pad}    Except: ${(ipBlock.except ?? []).join(', ')}\n` : `${namespaceSelector ? `${pad}  NamespaceSelector: ${words(namespaceSelector)}\n` : ''}${podSelector ? `${pad}  PodSelector: ${words(podSelector)}\n` : ''}`}`).join('') : `${pad}${side}: <any> (traffic not restricted by ${end})\n`)).join(`${pad}----------\n`);
}
REPORTS.NetworkPolicy = (k, t) => {
  const spec = specOf(t), { metadata: meta } = t, w = 14, types = spec.policyTypes!, some = words(spec.podSelector);
  const at = new Date(Date.parse(meta.creationTimestamp) + 9 * 3_600_000).toISOString().replace('T', ' ').slice(0, 19);
  return field('Name', meta.name, w) + field('Namespace', meta.namespace!, w) + field('Created on', `${at} +0900 JST`, w) + field('Labels', lines(meta.labels, w), w) + field('Annotations', notes(t, w), w)
    + `Spec:\n  PodSelector:     ${some === '<none>' ? '<none> (Allowing the specific traffic to all pods in this namespace)' : some}\n`
    + (types.includes('Ingress') ? `  Allowing ingress traffic:\n${rules((spec.ingress ?? []).map(r => ({ ports: r?.ports, peers: r?.from })), 'From')}` : '  Not affecting ingress traffic\n')
    + (types.includes('Egress') ? `  Allowing egress traffic:\n${rules((spec.egress ?? []).map(r => ({ ports: r?.ports, peers: r?.to })), 'To')}` : '  Not affecting egress traffic\n')
    + `  Policy Types: ${types.join(', ')}\n` + (k.events.some(e => e.object === `networkpolicy/${meta.name}`) ? eventsOf(k, t) : '');
};
