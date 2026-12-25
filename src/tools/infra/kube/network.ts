// The network of the cluster: services of every type and their slices, the CNI plugin, CoreDNS and kube-proxy as the objects they are, a load balancer
// that a lab may put in, and `kubectl port-forward`. How a request goes its way is in ./traffic.ts, names in ./dns.ts, ingresses and gateways in
// ./gateway.ts, network policies in ./policy.ts, the programs in a pod that ask for pages and names in ./clients.ts.
import { Killed } from '../shell/shell.ts';
import type { Machine } from '../shell/machine.ts';
import { FAR, inNetwork, listeners, listening, net, verdict, type Listener } from '../shell/state.ts';
import { add, all, BOOT, cluster, CONTROLLERS, FAILURES, find, HOLDS, imageOf, IMAGES, isReady, KINDS, KUBELETS, nextNodePort, nextServiceIp, remove, step, tell, VERSION, type Cluster, type Container, type Spec, type Thing } from './cluster.ts';
import { ALONE, COMMANDS, CREATE, LINES, make, podOf, VALUED } from './kubectl.ts';
import { ADMISSION, complete, COMPLETE, names, POD, PODS, Refused, SHAPES, TOP } from './manifest.ts';
import { AGE, eventsOf, field, lines, NAME, notes, REPORTS, TABLES } from './print.ts';
import { COMPANY, COREFILE, corefileOf, readCorefile } from './dns.ts';
import { dnsOf } from './static.ts';
import { SWITCHES } from './switches.ts';
import { balancerIps, behind, certOf, connect, localhost, network, opens, replyOf, slicesOf, type Forward, type NetworkState, type ServicePort, type ServiceSpec, type Slice } from './traffic.ts';
import { writeYaml, type Obj, type Value } from './yaml.ts';

const specOf = (s: Thing) => s.spec as ServiceSpec;

// Services
SHAPES.Service = { ...TOP, spec: { ...names('type selector clusterIP clusterIPs externalName externalIPs sessionAffinity externalTrafficPolicy internalTrafficPolicy ipFamilies ipFamilyPolicy publishNotReadyAddresses loadBalancerIP loadBalancerClass loadBalancerSourceRanges allocateLoadBalancerNodePorts healthCheckNodePort trafficDistribution'), sessionAffinityConfig: { clientIP: names('timeoutSeconds') }, ports: names('name port targetPort nodePort protocol appProtocol') } };
const TYPES = ['ClusterIP', 'ExternalName', 'LoadBalancer', 'NodePort'];
const one = (value: unknown, list: string[], path: string, faults: string[]) => { if (value !== undefined && !list.includes(String(value))) faults.push(`${path}: Unsupported value: ${JSON.stringify(value)}: supported values: ${list.map(v => `"${v}"`).join(', ')}`); };
COMPLETE.Service = (k, thing, faults, had) => {
  const spec = specOf(thing), was = had && specOf(had);
  for (const name of ['externalIPs', 'loadBalancerIP', 'loadBalancerSourceRanges', 'allocateLoadBalancerNodePorts', 'trafficDistribution']) if (name in spec) throw new Refused(`spec.${name}: このフィールドは、練習用の環境では使えません`);
  spec.type ??= 'ClusterIP';
  one(spec.type, TYPES, 'spec.type', faults);
  const none = spec.clusterIP === 'None', outer = spec.type === 'NodePort' || spec.type === 'LoadBalancer';
  if (spec.type === 'ExternalName') {
    if (!spec.externalName) faults.push('spec.externalName: Required value');
    spec.sessionAffinity ??= 'None';
    for (const port of spec.ports ?? []) { port.protocol ??= 'TCP'; port.targetPort ??= port.port; }
    delete (spec as Partial<Spec>).clusterIP;
    thing.status = { loadBalancer: {} } as Thing['status'];
    return;
  }
  if (!spec.ports?.length && !none) faults.push('spec.ports: Required value');
  (spec.ports ?? []).forEach((port, i) => {
    const path = `spec.ports[${i}]`, before = was?.ports?.find(p => p.port === port.port && (p.protocol ?? 'TCP') === (port.protocol ?? 'TCP'))?.nodePort;
    if (!port.port) faults.push(`${path}.port: Required value`);
    else if (port.port < 1 || port.port > 65535) faults.push(`${path}.port: Invalid value: ${port.port}: must be between 1 and 65535, inclusive`);
    if (!port.name && spec.ports.length > 1) faults.push(`${path}.name: Required value`);
    if (port.name && !/^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/.test(port.name)) faults.push(`${path}.name: Invalid value: "${port.name}": a lowercase RFC 1123 label must consist of lower case alphanumeric characters or '-', and must start and end with an alphanumeric character (e.g. 'my-name',  or '123-abc', regex used for validation is '[a-z0-9]([-a-z0-9]*[a-z0-9])?')`);
    if (port.name && spec.ports.findIndex(p => p.name === port.name) < i) faults.push(`${path}.name: Duplicate value: "${port.name}"`);
    one(port.protocol, ['SCTP', 'TCP', 'UDP'], `${path}.protocol`, faults);
    port.protocol ??= 'TCP'; port.targetPort = none ? port.port : port.targetPort ?? port.port;
    if (spec.ports.findIndex(p => p.port === port.port && (p.protocol ?? 'TCP') === port.protocol) < i) faults.push(`${path}: Duplicate value: {"port":${port.port},"protocol":"${port.protocol}"}`);
    if (outer) port.nodePort ??= before ?? nextNodePort(k);
    else if (port.nodePort && port.nodePort !== before) faults.push(`${path}.nodePort: Forbidden: may not be used when \`type\` is 'ClusterIP'`);
    else delete port.nodePort;
    if (port.nodePort && (port.nodePort < 30000 || port.nodePort > 32767)) faults.push(`${path}.nodePort: Invalid value: ${port.nodePort}: provided port is not in the valid range. The range of valid ports is 30000-32767`);
    else if (port.nodePort && all(k, 'Service').some(s => s !== had && s.spec.ports?.some(other => other.nodePort === port.nodePort && (other.protocol ?? 'TCP') === port.protocol))) faults.push(`${path}.nodePort: Invalid value: ${port.nodePort}: provided port is already allocated`);
  });
  const ip = was?.clusterIP;
  if (ip && spec.clusterIP !== undefined && spec.clusterIP !== ip) faults.push(`spec.clusterIPs[0]: Invalid value: ["${spec.clusterIP}"]: may not change once set`);
  else if (!ip && spec.clusterIP && !none && (!inNetwork(spec.clusterIP, '10.96.0.0/12') || all(k, 'Service').some(s => s.spec.clusterIP === spec.clusterIP))) faults.push(`spec.clusterIPs: Invalid value: ["${spec.clusterIP}"]: failed to allocate IP ${spec.clusterIP}: ${inNetwork(spec.clusterIP, '10.96.0.0/12') ? 'provided IP is already allocated' : 'the provided IP is not in the valid range. The range of valid IPs is 10.96.0.0/12'}`);
  if (none && outer) faults.push(`spec.clusterIPs[0]: Invalid value: "None": may not be set to 'None' for ${spec.type} services`);
  spec.clusterIP = ip ?? spec.clusterIP ?? nextServiceIp(k);
  (spec as ServiceSpec & { clusterIPs: string[] }).clusterIPs = [spec.clusterIP];
  one(spec.sessionAffinity, ['ClientIP', 'None'], 'spec.sessionAffinity', faults); one(spec.externalTrafficPolicy, ['Cluster', 'Local'], 'spec.externalTrafficPolicy', faults); one(spec.internalTrafficPolicy, ['Cluster', 'Local'], 'spec.internalTrafficPolicy', faults);
  if (spec.externalTrafficPolicy && !outer) { if (was?.externalTrafficPolicy === spec.externalTrafficPolicy) delete spec.externalTrafficPolicy; else faults.push(`spec.externalTrafficPolicy: Invalid value: "${spec.externalTrafficPolicy}": may only be set for externally-accessible services`); }
  spec.sessionAffinity ??= 'None'; spec.internalTrafficPolicy ??= 'Cluster';
  if (spec.sessionAffinity === 'ClientIP') spec.sessionAffinityConfig = { clientIP: { timeoutSeconds: 10800, ...spec.sessionAffinityConfig?.clientIP } };
  if (outer) spec.externalTrafficPolicy ??= 'Cluster';
  // Where a load balancer asks which nodes have a pod of their own.
  if (spec.type === 'LoadBalancer' && spec.externalTrafficPolicy === 'Local') spec.healthCheckNodePort ??= was?.healthCheckNodePort ?? checkPort(k, `${thing.metadata.namespace}/${thing.metadata.name}`);
  else if (spec.healthCheckNodePort && spec.healthCheckNodePort !== was?.healthCheckNodePort) faults.push(`spec.healthCheckNodePort: Invalid value: ${spec.healthCheckNodePort}: may only be set when \`type\` is 'LoadBalancer' and \`externalTrafficPolicy\` is 'Local'`);
  else delete spec.healthCheckNodePort;
  Object.assign(spec, { ipFamilies: ['IPv4'], ipFamilyPolicy: 'SingleStack' });
  if (!had) thing.status = { loadBalancer: {} } as Thing['status'];
};
const checkPort = (k: Cluster, name: string) => { const taken = all(k, 'Service').flatMap(s => [specOf(s).healthCheckNodePort, ...(s.spec.ports ?? []).map(p => p.nodePort)]); let port = 30000 + [...name].reduce((sum, c) => (sum * 31 + c.charCodeAt(0)) % 2768, 7); while (taken.includes(port)) port = 30000 + (port - 29999) % 2768; return port; };
const external = (s: Thing) => { const { type, externalName } = specOf(s), ips = balancerIps(s); return type === 'ExternalName' ? externalName! : type === 'LoadBalancer' ? ips.join(',') || '<pending>' : '<none>'; };
const portsOf = (s: Thing) => (s.spec.ports ?? []).map(p => `${p.port}${p.nodePort ? `:${p.nodePort}` : ''}/${p.protocol ?? 'TCP'}`).join(',') || '<none>';
const pairs = (map: Record<string, string> | undefined) => map && Object.keys(map).length ? Object.keys(map).sort().map(key => `${key}=${map[key]}`).join(',') : '<none>';
TABLES.Service = { columns: [NAME, ['TYPE', s => s.spec.type!], ['CLUSTER-IP', s => s.spec.clusterIP || '<none>'], ['EXTERNAL-IP', external], ['PORT(S)', portsOf], AGE], wide: [['SELECTOR', s => pairs(s.spec.selector)]] };
// Three of a list, and how many more there are.
export const few = (list: string[]) => list.length > 3 ? `${list.slice(0, 3).join(',')} + ${list.length - 3} more...` : list.join(',');
// Pods without the port that is asked for stand there by their address alone.
export const reach = (k: Cluster, s: Thing, port: ServicePort) => few([...behind(k, s, port).map(b => `${b.ip}:${b.port}`), ...slicesOf(k, s).filter(slice => !slice.ports?.length).flatMap(slice => (slice.endpoints ?? []).filter(e => e.conditions?.ready !== false).map(e => e.addresses[0]))]);
REPORTS.Service = (k, s) => {
  const w = 26, { metadata: meta } = s, spec = specOf(s), named = spec.type === 'ExternalName', line = (name: string, value: string) => field(name, value, w);
  return line('Name', meta.name) + line('Namespace', meta.namespace!) + line('Labels', lines(meta.labels, w)) + line('Annotations', notes(s, w)) + line('Selector', pairs(spec.selector)) + line('Type', spec.type!)
    + (named ? '' : line('IP Family Policy', 'SingleStack') + line('IP Families', 'IPv4')) + line('IP', spec.clusterIP ?? '') + (named ? line('External Name', spec.externalName!) : line('IPs', spec.clusterIP)) + (balancerIps(s).length ? line('LoadBalancer Ingress', balancerIps(s).map(ip => `${ip} (VIP)`).join(', ')) : '')
    + (spec.ports ?? []).map(p => { const name = p.name || '<unset>'; return line('Port', `${name}  ${p.port}/${p.protocol}`) + line('TargetPort', `${p.targetPort}/${p.protocol}`) + (p.nodePort ? line('NodePort', `${name}  ${p.nodePort}/${p.protocol}`) : '') + (named ? '' : line('Endpoints', reach(k, s, p))); }).join('')
    + line('Session Affinity', spec.sessionAffinity ?? 'None') + (spec.externalTrafficPolicy ? line('External Traffic Policy', spec.externalTrafficPolicy) : '') + (spec.internalTrafficPolicy ? line('Internal Traffic Policy', spec.internalTrafficPolicy) : '') + (spec.healthCheckNodePort ? line('HealthCheck NodePort', String(spec.healthCheckNodePort)) : '') + eventsOf(k, s, w);
};
for (const name of ['external-name', 'node-port', 'protocol', 'cluster-ip', 'session-affinity', 'address', 'pod-running-timeout']) VALUED.add(name);
CREATE.service = CREATE.svc = (c, words) => {
  const [kind, name] = words, types: Record<string, string> = { clusterip: 'ClusterIP', nodeport: 'NodePort', loadbalancer: 'LoadBalancer', externalname: 'ExternalName' }, type = types[kind];
  if (!type) throw new Refused(`error: unknown command "${kind} ${name ?? ''}"\nSee 'kubectl create service -h' for help and examples`.replace(/ "\n/, '"\n'));
  if (!name) throw new Refused('error: exactly one NAME is required, got 0');
  const none = c.flag('clusterip') === 'None', ports = (c.flags.tcp ?? []).flatMap(text => text.split(',')).map(text => {
    const [port, target = port] = text.split(':');
    if (!/^\d+$/.test(port)) throw new Refused(`error: failed to create service: strconv.ParseInt: parsing "${port}": invalid syntax`);
    return { name: text.replace(':', '-'), ...(c.flag('node-port') && type === 'NodePort' && { nodePort: Number(c.flag('node-port')) }), port: Number(port), protocol: 'TCP', targetPort: /^\d+$/.test(target) ? Number(target) : target };
  });
  if (!ports.length && !none && type !== 'ExternalName') throw new Refused('error: at least one tcp port specifier must be provided');
  if (type === 'ExternalName' && !c.flag('external-name')) throw new Refused('error: required flag(s) "external-name" not set');
  make(c, { apiVersion: 'v1', kind: 'Service', metadata: { labels: { app: name }, name }, spec: { ...(c.flag('clusterip') && { clusterIP: c.flag('clusterip')! }), ...(type === 'ExternalName' && { externalName: c.flag('external-name')! }), ...(ports.length && { ports: ports as Value }), selector: { app: name }, type }, status: { loadBalancer: {} } });
};

for (const name of ['cert', 'key']) VALUED.add(name);
// `kubectl create secret tls`
CREATE.tls = (c, [name]) => {
  const read = (option: string) => {
    const path = c.flag(option);
    if (!path) throw new Refused(`error: required flag(s) "${option}" not set`);
    const { m, sh } = c.ctx, node = m.fs.has(path, sh.cred, sh.cwd);
    if (!node) throw new Refused(`error: open ${path}: no such file or directory`);
    return m.fs.read(path, sh.cred, sh.cwd);
  };
  if (!name) throw new Refused('error: exactly one NAME is required, got 0');
  const [cert, key] = ['cert', 'key'].map(read);
  if (!/-----BEGIN CERTIFICATE-----/.test(cert)) throw new Refused(`error: tls: failed to find any PEM data in certificate input`.replace(/any PEM data in certificate input$/, /-----BEGIN/.test(cert) ? 'certificate PEM data in certificate input, but did find a private key; PEM inputs may have been switched' : 'any PEM data in certificate input'));
  if (!/-----BEGIN [A-Z ]*PRIVATE KEY-----/.test(key)) throw new Refused(`error: tls: failed to find ${/-----BEGIN/.test(key) ? 'PEM block with type ending in "PRIVATE KEY" in key input after skipping PEM blocks of the following types: [CERTIFICATE]' : 'any PEM data in key input'}`);
  const owner = (text: string) => { try { return /CN=([^;\s]+)/.exec(atob(text.replace(/-----[^-]+-----|\s/g, '')))?.[1]; } catch { return undefined; } };
  if (owner(cert) && owner(key) && owner(cert) !== owner(key)) throw new Refused('error: tls: private key does not match public key');
  make(c, { apiVersion: 'v1', data: { 'tls.crt': btoa(cert), 'tls.key': btoa(key) }, kind: 'Secret', metadata: { name }, type: 'kubernetes.io/tls' });
};

// EndpointSlices written by hand, for a service without a selector
SHAPES.EndpointSlice = { ...TOP, addressType: null, ports: names('name port protocol appProtocol'), endpoints: { ...names('addresses hostname nodeName zone deprecatedTopology hints'), conditions: names('ready serving terminating'), targetRef: names('apiVersion fieldPath kind name namespace resourceVersion uid') } };
COMPLETE.EndpointSlice = (_, thing, faults) => {
  const slice = thing as Slice;
  if (!slice.addressType) faults.push('addressType: Required value: supported values: "FQDN", "IPv4", "IPv6"'); else one(slice.addressType, ['FQDN', 'IPv4', 'IPv6'], 'addressType', faults);
  for (const port of slice.ports ?? []) { port.protocol ??= 'TCP'; port.name ??= ''; }
  slice.endpoints?.forEach((e, i) => {
    if (!e.addresses?.length) faults.push(`endpoints[${i}].addresses: Required value: must contain at least 1 address`);
    e.addresses?.forEach((ip, n) => { if (slice.addressType === 'IPv4' && !/^\d+(\.\d+){3}$/.test(ip)) faults.push(`endpoints[${i}].addresses[${n}]: Invalid value: "${ip}": must be a valid IPv4 address`); });
    e.conditions = { ready: true, ...e.conditions };
  });
  delete (thing as Partial<Thing>).spec;
};
const addresses = (slice: Slice) => (slice.endpoints ?? []).flatMap(e => e.addresses);
TABLES.EndpointSlice = { columns: [NAME, ['ADDRESSTYPE', t => (t as Slice).addressType], ['PORTS', t => few(((t as Slice).ports ?? []).map(p => String(p.port ?? '*'))) || '<unset>'], ['ENDPOINTS', t => few(addresses(t as Slice)) || '<unset>'], AGE] };
REPORTS.EndpointSlice = (k, t) => {
  const slice = t as Slice, w = 14, { metadata: meta } = t, ports = slice.ports ?? [], wide = Math.max(4, ...ports.map(p => (p.name || '<unset>').length)) + 2;
  return field('Name', meta.name, w) + field('Namespace', meta.namespace!, w) + field('Labels', lines(meta.labels, w), w) + field('Annotations', notes(t, w), w) + field('AddressType', slice.addressType, w)
    + (ports.length ? `Ports:\n  ${'Name'.padEnd(wide)}Port  Protocol\n  ${'----'.padEnd(wide)}----  --------\n${ports.map(p => `  ${(p.name || '<unset>').padEnd(wide)}${String(p.port ?? '<unset>').padEnd(6)}${p.protocol}\n`).join('')}` : field('Ports', '<unset>', w))
    + (slice.endpoints?.length ? `Endpoints:\n${slice.endpoints.map(e => `  - Addresses:  ${e.addresses.join(',')}\n    Conditions:\n      Ready:    ${e.conditions?.ready ?? true}\n    Hostname:   ${e.hostname ?? '<unset>'}\n${e.targetRef ? `    TargetRef:  ${e.targetRef.kind}/${e.targetRef.name}\n` : ''}    NodeName:   ${e.nodeName ?? '<unset>'}\n    Zone:       <unset>\n`).join('')}` : field('Endpoints', '<none>', w)) + eventsOf(k, t, w);
};

// A load balancer beside the cluster, there when a lab puts it in: gives each service of type LoadBalancer an address of the local network.
const POOL = [200, 250] as const, BALANCER = 'load-balancer';
export const up = (k: Cluster, namespace: string, labels: Record<string, string>) => all(k, 'Pod', namespace).some(p => isReady(p) && Object.entries(labels).every(([key, value]) => p.metadata.labels?.[key] === value));
CONTROLLERS.push(k => {
  let moved = false;
  const on = up(k, BALANCER, { app: BALANCER });
  for (const s of all(k, 'Service')) {
    const ips = balancerIps(s), wants = s.spec.type === 'LoadBalancer' && !(s.spec as ServiceSpec & { loadBalancerClass?: string }).loadBalancerClass;
    if (ips.length && !wants) { s.status = { loadBalancer: {} } as Thing['status']; moved = true; }
    if (!on || !wants || ips.length) continue;
    const taken = all(k, 'Service').flatMap(balancerIps);
    let last = POOL[0]; while (last < POOL[1] && taken.includes(`192.168.1.${last}`)) last++;
    if (taken.includes(`192.168.1.${last}`)) { tell(k, s, 'AllocationFailed', 'no available IPs', BALANCER, 'Warning'); continue; }
    s.status = { loadBalancer: { ingress: [{ ip: `192.168.1.${last}`, ipMode: 'VIP' }] } } as unknown as Thing['status'];
    tell(k, s, 'IPAllocated', `Assigned IP ["192.168.1.${last}"]`, BALANCER);
    moved = true;
  }
  return moved;
});

// The parts that kubeadm and the CNI plugin put into a cluster
for (const name of ['node', 'kube-controllers']) IMAGES[`quay.io/calico/${name}`] = { tags: /^v3\.\d+\.\d+$/, log: () => [name === 'node' ? 'Calico node started successfully' : 'Starting status report routine'] };
IMAGES['ghcr.io/flannel-io/flannel'] = { tags: /^v0\.\d+\.\d+$/, log: () => ['Found network config - Backend type: vxlan', 'Running backend.'] };
IMAGES['registry.example.com/load-balancer'] = { tags: /^1\.0$/, log: () => ['load balancer started'] };
// For looking at names: what the official guide to debugging DNS uses.
IMAGES['registry.k8s.io/e2e-test-images/jessie-dnsutils'] = { tags: /^1\.\d$/ };
IMAGES['registry.k8s.io/e2e-test-images/agnhost'] = { tags: /^2\.\d+$/ };

const CALICO = 'v3.33.1', ANYWHERE = [{ effect: 'NoSchedule', operator: 'Exists' }, { effect: 'NoExecute', operator: 'Exists' }];
export const seed = (k: Cluster, obj: Obj, at: number) => { const thing = structuredClone(obj) as unknown as Thing; if (find(k, thing.kind, thing.metadata.name, thing.metadata.namespace)) return; complete(k, KINDS.find(one => one.kind === thing.kind)!, thing); thing.status ??= {}; add(k, thing, at); };
const daemon = (name: string, namespace: string, labels: Record<string, string>, image: string, more: Obj = {}, critical = 'system-node-critical'): Obj => ({ apiVersion: 'apps/v1', kind: 'DaemonSet', metadata: { labels, name, namespace }, spec: { selector: { matchLabels: labels }, template: { metadata: { labels }, spec: { containers: [{ image, name, ...more }], hostNetwork: true, priorityClassName: critical, tolerations: ANYWHERE } }, updateStrategy: { rollingUpdate: { maxUnavailable: 1 }, type: 'RollingUpdate' } } });
export const deployment = (name: string, namespace: string, labels: Record<string, string>, replicas: number, spec: Obj, own: Obj = {}): Obj => ({ apiVersion: 'apps/v1', kind: 'Deployment', metadata: { labels, name, namespace }, spec: { replicas, selector: { matchLabels: labels }, ...own, template: { metadata: { labels }, spec } } });
export const CNI: Record<'calico' | 'flannel', Obj[]> = {
  // Its manifest asks for cpu: 250m; left out, since the lessons count with what a node of 2 CPUs holds.
  calico: [daemon('calico-node', 'kube-system', { 'k8s-app': 'calico-node' }, `quay.io/calico/node:${CALICO}`),
    deployment('calico-kube-controllers', 'kube-system', { 'k8s-app': 'calico-kube-controllers' }, 1, { containers: [{ image: `quay.io/calico/kube-controllers:${CALICO}`, name: 'calico-kube-controllers' }], priorityClassName: 'system-cluster-critical', tolerations: [{ key: 'CriticalAddonsOnly', operator: 'Exists' }, { effect: 'NoSchedule', key: 'node-role.kubernetes.io/control-plane' }] }, { strategy: { type: 'Recreate' } })],
  flannel: [{ apiVersion: 'v1', kind: 'Namespace', metadata: { labels: { 'pod-security.kubernetes.io/enforce': 'privileged' }, name: 'kube-flannel' } }, daemon('kube-flannel-ds', 'kube-flannel', { app: 'flannel' }, 'ghcr.io/flannel-io/flannel:v0.27.4', { resources: { requests: { cpu: '100m', memory: '50Mi' } } })],
};
const PROXY_CONF = 'apiVersion: kubeproxy.config.k8s.io/v1alpha1\nbindAddress: 0.0.0.0\nclientConnection:\n  kubeconfig: /var/lib/kube-proxy/kubeconfig.conf\nclusterCIDR: 10.244.0.0/16\nkind: KubeProxyConfiguration\nmetricsBindAddress: ""\nmode: ""\n';
// What the settings say now, and how the kube-proxy of a node works, which read them when it started.
export const proxyMode = (k: Cluster, node?: string) => (node && network(k).modes?.[node]) || /^mode: *"?(\w*)"?/m.exec(find(k, 'ConfigMap', 'kube-proxy', 'kube-system')?.data?.['config.conf'] ?? '')?.[1] || 'iptables';
const has = (kind: string) => KINDS.some(one => one.kind === kind);
// Lets the cluster stand as after a while of running, though it was made just now. Numbers of its own, so that what a lesson makes is named as before.
export function settle(k: Cluster, at: number, put: () => void) {
  const { made, at: now } = k, events = k.events;
  k.made = 1_000_000 + made; k.at = at; k.events = [];
  put();
  for (let n = 0; n < 60; n++) { k.at += 500; step(k); }
  k.made = made; k.at = Math.max(now, at); k.events = events;
}
ADMISSION.push((_, thing) => { if (thing.kind === 'Namespace') thing.metadata.labels = { ...thing.metadata.labels, 'kubernetes.io/metadata.name': thing.metadata.name }; });
BOOT.push((k, born) => {
  for (const space of all(k, 'Namespace')) space.metadata.labels = { ...space.metadata.labels, 'kubernetes.io/metadata.name': space.metadata.name };
  const byHand = has('DaemonSet') ? /^(coredns|kube-proxy)-/ : /^coredns-/;
  k.things = k.things.filter(t => !(t.kind === 'Pod' && t.metadata.namespace === 'kube-system' && byHand.test(t.metadata.name)));
  Object.assign(k.ip, { cp01: 1, node01: 1, node02: 1 });
  for (const s of all(k, 'Service')) Object.assign(s.spec, { clusterIPs: [s.spec.clusterIP], internalTrafficPolicy: 'Cluster', ipFamilies: ['IPv4'], ipFamilyPolicy: 'SingleStack', sessionAffinity: 'None' });
  const dns = find(k, 'Service', 'kube-dns', 'kube-system');
  if (dns) { dns.metadata.labels = { 'k8s-app': 'kube-dns', 'kubernetes.io/cluster-service': 'true', 'kubernetes.io/name': 'CoreDNS' }; dns.spec.ports = [{ name: 'dns', port: 53, protocol: 'UDP', targetPort: 53 }, { name: 'dns-tcp', port: 53, protocol: 'TCP', targetPort: 53 }, { name: 'metrics', port: 9153, protocol: 'TCP', targetPort: 9153 }]; }
  settle(k, born - 40_000, () => {
    // What the CNI plugin runs besides stands on the control plane, out of the way of the lessons' pods.
    const workers = all(k, 'Node').filter(node => node.metadata.name !== 'cp01');
    for (const node of workers) node.spec.unschedulable = true;
    plug(k, 'calico', born);
    for (let n = 0; n < 6; n++) { k.at += 500; step(k); }
    for (const node of workers) delete node.spec.unschedulable;
    seed(k, { apiVersion: 'v1', data: { Corefile: COREFILE }, kind: 'ConfigMap', metadata: { name: 'coredns', namespace: 'kube-system' } }, born);
    seed(k, { apiVersion: 'v1', data: { 'config.conf': PROXY_CONF, 'kubeconfig.conf': 'apiVersion: v1\nkind: Config\nclusters:\n- cluster:\n    certificate-authority: /var/run/secrets/kubernetes.io/serviceaccount/ca.crt\n    server: https://192.168.1.30:6443\n  name: default\ncontexts:\n- context:\n    cluster: default\n    namespace: default\n    user: default\n  name: default\ncurrent-context: default\nusers:\n- name: default\n  user:\n    tokenFile: /var/run/secrets/kubernetes.io/serviceaccount/token\n' }, kind: 'ConfigMap', metadata: { labels: { app: 'kube-proxy' }, name: 'kube-proxy', namespace: 'kube-system' } }, born);
    if (has('DaemonSet')) seed(k, daemon('kube-proxy', 'kube-system', { 'k8s-app': 'kube-proxy' }, `registry.k8s.io/kube-proxy:${k.version ?? 'v1.37.0'}`, { command: ['/usr/local/bin/kube-proxy', '--config=/var/lib/kube-proxy/config.conf', '--hostname-override=$(NODE_NAME)'], env: [{ name: 'NODE_NAME', valueFrom: { fieldRef: { fieldPath: 'spec.nodeName' } } }] }), born);
    seed(k, deployment('coredns', 'kube-system', { 'k8s-app': 'kube-dns' }, 2, {
      containers: [{ args: ['-conf', '/etc/coredns/Corefile'], image: `registry.k8s.io/coredns/coredns:${dnsOf(k.version ?? VERSION)}`, name: 'coredns', ports: [{ containerPort: 53, name: 'dns', protocol: 'UDP' }, { containerPort: 53, name: 'dns-tcp', protocol: 'TCP' }, { containerPort: 9153, name: 'metrics', protocol: 'TCP' }], volumeMounts: [{ mountPath: '/etc/coredns', name: 'config-volume', readOnly: true }], readinessProbe: { failureThreshold: 3, httpGet: { path: '/ready', port: 8181, scheme: 'HTTP' }, periodSeconds: 10, successThreshold: 1, timeoutSeconds: 1 }, resources: { limits: { memory: '170Mi' }, requests: { cpu: '100m', memory: '70Mi' } } }],
      dnsPolicy: 'Default', nodeSelector: { 'kubernetes.io/os': 'linux' }, priorityClassName: 'system-cluster-critical', tolerations: [{ key: 'CriticalAddonsOnly', operator: 'Exists' }, { effect: 'NoSchedule', key: 'node-role.kubernetes.io/control-plane' }], volumes: [{ configMap: { items: [{ key: 'Corefile', path: 'Corefile' }], name: 'coredns' }, name: 'config-volume' }],
    }, { strategy: { rollingUpdate: { maxSurge: '25%', maxUnavailable: 1 }, type: 'RollingUpdate' } }), born);
  });
});
// Puts a CNI plugin in as the objects it comes with, or takes it out.
export function plug(k: Cluster, to: NetworkState['cni'], at = k.at) {
  const mine = (t: Thing) => (['DaemonSet', 'Deployment', 'ReplicaSet', 'Pod'].includes(t.kind) && /^(calico-|kube-flannel)/.test(t.metadata.name)) || (t.kind === 'Namespace' && t.metadata.name === 'kube-flannel');
  const old = k.things.filter(mine);
  k.things = k.things.filter(t => !old.includes(t));
  network(k).cni = to;
  network(k).wired = to === 'none' ? {} : Object.fromEntries(all(k, 'Node').map(node => [node.metadata.name, true as const]));
  if (to === 'none') return;
  for (const obj of CNI[to]) {
    if (obj.kind !== 'DaemonSet' || has('DaemonSet')) { seed(k, obj, at); continue; }
    const meta = obj.metadata as Obj;
    for (const node of all(k, 'Node')) { const pod = structuredClone((obj.spec as unknown as Spec).template) as unknown as Thing; Object.assign(pod, { apiVersion: 'v1', kind: 'Pod', metadata: { ...pod.metadata, name: `${meta.name as string}-${node.metadata.name}`, namespace: meta.namespace as string } }); pod.spec.nodeName = node.metadata.name; seed(k, pod as unknown as Obj, at); }
  }
}
// Whether the CNI plugin in the cluster acts on network policies.
export const guarded = (k: Cluster) => network(k).cni === 'calico';
const PLUGIN = 'container runtime network not ready: NetworkReady=false reason:NetworkPluginNotReady message:Network plugin returns error: cni plugin not initialized';
KUBELETS.push(k => {
  const state = network(k);
  // One applied by hand: at work on a node as soon as its pod is.
  const pods = all(k, 'Pod').filter(p => isReady(p) || p.run?.containers.every(c => c.state === 'running')), kinds = { calico: 'calico-node', flannel: 'flannel' } as const;
  let moved = false;
  for (const kind of ['calico', 'flannel'] as const) for (const p of pods) if ((state.cni === 'none' || state.cni === kind) && !state.wired[p.spec.nodeName] && (p.metadata.labels?.['k8s-app'] === kinds[kind] || p.metadata.labels?.app === kinds[kind])) { state.cni = kind; state.wired[p.spec.nodeName] = true; moved = true; }
  for (const node of all(k, 'Node')) {
    // Each node's part of the pods' addresses, as ./cluster.ts gives them out.
    const range = `10.244.${Math.max(0, ['cp01', 'node01', 'node02'].indexOf(node.metadata.name))}.0/24`;
    if (!('podCIDR' in node.spec)) Object.assign(node.spec, { podCIDR: range, podCIDRs: [range] });
    const { name } = node.metadata, bare = !state.wired[name], had = k.health[name]?.why?.net;
    if (bare === (had === PLUGIN) || (had && had !== PLUGIN)) continue;
    const health = k.health[name] ??= {}, why = { ...health.why };
    if (bare) why.net = PLUGIN; else delete why.net;
    if (Object.keys(why).length) health.why = why; else delete health.why;
    moved = true;
  }
  return moved;
});
HOLDS.push((k, pod) => !network(k).wired[pod.spec.nodeName] && !(pod.spec as Spec & { hostNetwork?: boolean }).hostNetwork ? { reason: 'NetworkNotReady', message: `network is not ready: ${PLUGIN}` } : null);

// CoreDNS reads its settings when it starts, and looks at the file again now and then: what is in the ConfigMap gets there within a minute or so. A file
// it cannot read ends one that starts; one that runs keeps to what it had.
const SLOW = 60_000, dnsPod = (p: Thing) => p.metadata.namespace === 'kube-system' && p.metadata.labels?.['k8s-app'] === 'kube-dns', isDns = (c: Container) => c.image.includes('coredns');
FAILURES.push((k, pod, c) => { if (!dnsPod(pod) || !isDns(c)) return null; const read = readCorefile(corefileOf(k) ?? ''); return 'error' in read ? { exit: 1, says: [read.error] } : null; });
KUBELETS.push(k => {
  const state = network(k), text = corefileOf(k), pods = all(k, 'Pod', 'kube-system').filter(dnsPod);
  let moved = false;
  if (state.corefile?.text !== text) { state.corefile = { text, at: k.at }; moved = true; }
  for (const uid of Object.keys(state.loaded)) if (!pods.some(p => p.metadata.uid === uid)) delete state.loaded[uid];
  for (const pod of pods) {
    const { uid } = pod.metadata, box = pod.run?.containers[0], had = state.loaded[uid];
    if (box?.state !== 'running') { delete state.loaded[uid]; continue; }
    if (!had) { state.loaded[uid] = { text: text ?? '' }; continue; }
    if (text === undefined || had.text === text || had.warned === text) continue;
    if (k.at < state.corefile!.at + SLOW) { moved = true; continue; }
    const read = readCorefile(text), old = readCorefile(had.text);
    if (!('blocks' in old) || !old.blocks.some(b => b.plugins.some(p => p.name === 'reload'))) continue;
    if ('error' in read) { had.warned = text; box.log.push({ at: k.at, text: `[ERROR] Restart failed: ${read.error}` }, { at: k.at, text: `[ERROR] plugin/reload: Corefile changed but reload failed: ${read.error}` }); }
    else { state.loaded[uid] = { text }; box.log.push({ at: k.at, text: '[INFO] Reloading' }, { at: k.at, text: '[INFO] plugin/reload: Running configuration SHA512 = 8bd8a5d25a1b6aeb6b6b3a5d8c0f7bd24ab5c9f5a3c7d9c2f1f0e6f4a7ce1b28' }, { at: k.at, text: '[INFO] Reloading complete' }); }
    moved = true;
  }
  return moved;
});

// What the cluster's own programs say when they start.
KUBELETS.push(k => {
  for (const pod of all(k, 'Pod')) for (const [i, c] of pod.spec.containers.entries()) {
    const box = pod.run?.containers[i], tag = c.image.replace(/^.*:/, '');
    if (box?.state !== 'running' || box.log.length || !/^(registry\.k8s\.io\/(coredns|kube-proxy)|quay\.io\/calico|ghcr\.io\/flannel-io|registry\.example\.com\/(load-balancer|ingress-controller|gateway|echo))/.test(c.image)) continue;
    const mode = /^mode: *("?)(\w+)\1/m.exec(find(k, 'ConfigMap', 'kube-proxy', 'kube-system')?.data?.['config.conf'] ?? '')?.[2];
    if (c.name === 'kube-proxy') (network(k).modes ??= {})[pod.spec.nodeName] = proxyMode(k);
    const lines = c.name === 'coredns' ? ['.:53', '[INFO] plugin/reload: Running configuration SHA512 = 1b226df79860026c6a52e67daa10d7f0d57ec5b023288ec00c5e05f93523c894564e15b91770d3a07ae1cfbe861d15b37d4a0027e69c546ab112970993a3b03b', `CoreDNS-${tag.slice(1)}`, 'linux/amd64, go1.26.3, dd1df4f']
      : c.name === 'kube-proxy' ? ['"Successfully retrieved node IP(s)"', ...(mode ? [] : ['"Using iptables proxy mode by default; the default will change to nftables in a future release"']), `"Using ${mode ?? 'iptables'} Proxier"`, `"Version info" version="${tag}"`, '"Starting service config controller"', '"Starting endpoint slice config controller"', '"Caches are synced" controller="service config"'] : imageOf(c.image)?.image.log?.(tag) ?? [];
    box.log.push(...lines.map(text => ({ at: box.since, text })));
  }
});

// The names a pod asks for
Object.assign(POD, { dnsConfig: { ...names('nameservers searches'), options: names('name value') }, subdomain: null, setHostnameAsFQDN: null });
PODS.push((p, path, faults) => {
  const { dnsPolicy, dnsConfig } = p as Spec & { dnsConfig?: { nameservers?: string[] } };
  one(dnsPolicy, ['ClusterFirstWithHostNet', 'ClusterFirst', 'Default', 'None'], `${path}.dnsPolicy`, faults);
  if (dnsPolicy === 'None' && !dnsConfig) faults.push(`${path}.dnsConfig: Required value: must provide \`dnsConfig\` when \`dnsPolicy\` is None`);
  else if (dnsPolicy === 'None' && !dnsConfig!.nameservers?.length) faults.push(`${path}.dnsConfig.nameservers: Required value: must provide at least one DNS nameserver when \`dnsPolicy\` is None`);
});

// A lab's switches
export const install = (k: Cluster, objects: Obj[]) => { for (const obj of objects) seed(k, obj, k.at); };
export const program = (name: string, namespace: string, image: string, ports: Value, labels: Record<string, string> = { app: name }): Obj[] => [{ apiVersion: 'v1', kind: 'Namespace', metadata: { name: namespace } }, deployment(name, namespace, labels, 1, { containers: [{ image, name, ports }] })];
export const wait = (k: Cluster, holds: () => boolean) => { for (let n = 0; n < 60 && !holds(); n++) { k.at += 500; step(k); } };
SWITCHES['load-balancer'] = { help: '架空の負荷分散（LoadBalancer の Service に 192.168.1.200〜250 を配る）を入れる', run: k => install(k, program(BALANCER, BALANCER, 'registry.example.com/load-balancer:1.0', [])) };
SWITCHES.cni = { help: 'calico（NetworkPolicy が効く。始めから）| flannel（効かない）| none（プラグイン無し。ノードは NotReady、CoreDNS は Pending）', run: (k, [to]) => {
  if (!['calico', 'flannel', 'none'].includes(to)) throw new Refused('cni: calico、flannel、none のどれかを書いてください');
  plug(k, to as NetworkState['cni']);
  if (to === 'none') { step(k); step(k); for (const p of all(k, 'Pod', 'kube-system').filter(dnsPod)) remove(k, p); k.things = k.things.filter(t => !(t.kind === 'Pod' && dnsPod(t) && t.metadata.deletionTimestamp)); k.events = k.events.filter(e => !/coredns/.test(e.object)); }
} };

SWITCHES.manifest = { help: '`manifest calico|flannel`: その CNI プラグインのマニフェストを標準出力に書く（`cni none` のあと、学ぶ人に kubectl apply -f で入れさせる）', run: (_, [which], ctx) => { if (which !== 'calico' && which !== 'flannel') throw new Refused('manifest: calico か flannel を書いてください'); ctx.out(CNI[which].map(writeYaml).join('---\n')); } };

// kubectl port-forward: a program on the computer that listens there and hands on to the pod.
const KNOCK = 100;
ALONE.add('disable-compression');
COMMANDS['port-forward'] = async c => {
  const { ctx, k } = c, { m, sh } = ctx, [what, ...asked] = c.words;
  if (!what || !asked.length) throw new Refused('error: TYPE/NAME and list of ports are required for port-forward\nSee \'kubectl port-forward -h\' for help and examples');
  const service = /^(svc|services?)\//.test(what) ? find(k, 'Service', what.split('/')[1], c.ns) : undefined, pod = podOf(c, what);
  if (pod.status?.phase !== 'Running') throw new Refused(`error: unable to forward port because pod is not running. Current status=${pod.status?.phase ?? 'Pending'}`);
  const list = asked.map(text => {
    const parts = /^(?:(\w[\w-]*)?:)?(\w[\w-]*)$/.exec(text);
    if (!parts) throw new Refused(`error: error parsing local port "${text}": strconv.ParseUint: parsing "${text}": invalid syntax`);
    const named = pod.spec.containers.flatMap(b => b.ports ?? []).find(p => p.name === parts[2])?.containerPort, wanted = /^\d+$/.test(parts[2]) ? Number(parts[2]) : service?.spec.ports.find(p => p.name === parts[2])?.port ?? named;
    if (!wanted) throw new Refused(`error: ${service ? 'Service' : 'Pod'} '${service?.metadata.name ?? pod.metadata.name}' does not have a named port '${parts[2]}'`);
    const at = service?.spec.ports.find(p => p.port === wanted);
    if (service && !at) throw new Refused(`error: Service ${service.metadata.name} does not have a service port ${wanted}`);
    const to = !at ? wanted : service!.spec.clusterIP === 'None' ? at.port : typeof at.targetPort === 'string' ? pod.spec.containers.flatMap(b => b.ports ?? []).find(p => p.name === at.targetPort)?.containerPort ?? 0 : at.targetPort ?? at.port;
    return { port: parts[1] ? Number(parts[1]) : text.startsWith(':') ? 30000 + (++k.made * 7919) % 20000 : wanted, to };
  });
  const lost = LINES.map(ask => ask(k, pod.spec.nodeName)).find(Boolean);
  if (lost) throw new Refused(`error: error upgrading connection: ${lost === 'Unauthorized' ? 'unable to upgrade connection: Unauthorized' : `error dialing backend: ${lost}`}`);
  const addrs = (c.flag('address') ?? 'localhost').split(',').map(addr => addr === 'localhost' ? '127.0.0.1' : addr), pid = sh.running?.pid ?? 0, state = network(k), mine: Forward[] = [], heard: Listener[] = [];
  const busy = (port: number) => listeners(m).some(l => l.port === port && l.proto === 'tcp' && m.procs.has(l.pid));
  for (const { port, to } of list) for (const addr of addrs) {
    const why = port < 1024 && sh.cred.uid !== 0 ? 'permission denied' : busy(port) && !heard.some(l => l.port === port) ? 'address already in use' : '';
    if (why) { ctx.err(`Unable to listen on port ${port}: Listeners failed to create with the following errors: [unable to create listener: Error listen tcp4 ${addr}:${port}: bind: ${why}${addr === '127.0.0.1' ? ` unable to create listener: Error listen tcp6 [::1]:${port}: bind: ${why}` : ''}]\n`); continue; }
    const forward: Forward = { machine: m.hostname, pid, port, addr, namespace: c.ns, pod: pod.metadata.uid, to, asked: 0 }, entry: Listener = { proto: 'tcp', port, addr, pid, comm: 'kubectl', inbox: '', done: false };
    mine.push(forward); heard.push(entry); state.forwards.push(forward); listeners(m).push(entry);
    ctx.out(`Forwarding from ${addr}:${port} -> ${to}\n${addr === '127.0.0.1' ? `Forwarding from [::1]:${port} -> ${to}\n` : ''}`);
  }
  if (!mine.length) throw new Refused(`error: unable to listen on any of the requested ports: [${list.map(({ port, to }) => `{${port} ${to}}`).join(' ')}]`);
  try {
    for (;;) {
      // Nobody can connect to one that a test runs in the foreground: it is ended as by Ctrl+C.
      if (sh.host.instant && !(sh.job ?? sh.root().frontJob)?.behind) throw new Killed(2);
      try { await sh.wait(Infinity); } catch (error) { if (!(error instanceof Killed) || error.signal !== KNOCK) throw error; }
      const now = cluster(m)!;
      for (const forward of network(now).forwards.filter(f => f.pid === pid && f.machine === m.hostname)) for (; forward.asked > 0; forward.asked--) ctx.out(`Handling connection for ${forward.port}\n`);
      const to = all(now, 'Pod').find(p => p.metadata.uid === pod.metadata.uid), broken = network(now).forwards.find(f => f.pid === pid && f.asked < 0);
      if (broken || !to || to.status.phase !== 'Running') { if (broken) ctx.err(`E${new Date(now.at + 9 * 3_600_000).toISOString().replace(/^\d+-(\d+)-(\d+)T([\d:]+)\.(\d+)Z$/, '$1$2 $3.$4000')} ${String(pid).padStart(7)} portforward.go:424] "Unhandled Error" err="an error occurred forwarding ${broken.port} -> ${broken.to}: error forwarding port ${broken.to} to pod ${pod.metadata.uid.replace(/-/g, '')}, uid : failed to execute portforward in network namespace \\"/var/run/netns/cni\\": failed to connect to localhost:${broken.to} inside namespace \\"${pod.metadata.uid.replace(/-/g, '')}\\", IPv4: dial tcp4 127.0.0.1:${broken.to}: connect: connection refused IPv6 dial tcp6: address localhost: no suitable address found "\n`); throw new Refused('error: lost connection to pod'); }
    }
  } finally {
    const now = network(cluster(m) ?? k), kept = listeners(m);
    now.forwards = now.forwards.filter(f => !(f.pid === pid && f.machine === m.hostname));
    for (const entry of heard) { const at = kept.findIndex(l => l.pid === pid && l.port === entry.port && l.addr === entry.addr); if (at >= 0) kept.splice(at, 1); }
  }
};

// What a computer outside the cluster finds at its addresses: the nodes (when they are no computers of this world, or on a node port), the load
// balancers, and on the computer itself the ends of its port-forwards. A node finds the services and the pods too.
const holder = (m: Machine) => m.parts.has('kube') ? m : m.world.machines.find(other => other.parts.has('kube'));
FAR.push((m, ip, port, proto) => {
  const at = holder(m), k = at && cluster(at);
  if (!k) return null;
  const state = network(k), inner = localhost(ip), own = net(m).links.some(link => link.addresses.some(a => a.ip === ip)), self = all(k, 'Node').find(n => n.metadata.name === m.hostname);
  const forward = inner || own ? state.forwards.find(f => f.machine === m.hostname && f.port === port && m.procs.has(f.pid) && (f.addr === '0.0.0.0' || f.addr === ip)) : undefined;
  if (forward) {
    const pod = all(k, 'Pod').find(p => p.metadata.uid === forward.pod), end = pod && { ip, port: forward.to, source: '127.0.0.1', pod };
    return { ok: true, far: { cert: host => end ? certOf(k, end, host) : null, page: ask => {
      const got = pod && pod.status.phase === 'Running' && opens(k, pod, forward.to, true);
      forward.asked = got ? Math.max(0, forward.asked) + 1 : -1;
      m.procs.get(forward.pid)?.signal?.(KNOCK);
      if (!got) return null;
      const reply = replyOf(k, end!, { ...ask, source: '127.0.0.1' });
      return 'page' in reply ? { ...reply, body: reply.page } : null;
    } } };
  }
  // kube-proxy tells how it works to whoever asks on its node.
  if (self && inner && port === 10249 && up(k, 'kube-system', { 'k8s-app': 'kube-proxy' })) return { ok: true, far: { cert: () => null, page: ({ path }) => { const body = path === '/proxyMode' ? proxyMode(k, self.metadata.name) : '404 page not found\n', status = path === '/proxyMode' ? 200 : 404; return { status, reason: status === 200 ? 'OK' : 'Not Found', headers: [['Content-Type', 'text/plain; charset=utf-8'], ['Content-Length', String(body.length)]], body }; } } };
  const nodes = all(k, 'Node').map(n => n.status.addresses![0].address), balanced = all(k, 'Service').some(s => balancerIps(s).includes(ip));
  const target = self && inner ? self.status.addresses![0].address : ip, isNode = nodes.includes(target), real = m.world.machines.some(other => net(other).links.some(link => link.addresses.some(a => a.ip === target)));
  if (!isNode && !balanced && !COMPANY.hosts.some(host => host.ip === ip) && !(self && /^10\.(9[6-9]|1[01]\d|244)\./.test(ip))) return null;
  if (port === undefined) return real ? null : { ok: true, far: { cert: () => null, page: () => null } };
  const source = self ? self.status.addresses![0].address : net(m).links.find(link => link.type === 'ethernet')?.addresses[0]?.ip, how = { protocol: proto.toUpperCase(), source };
  // Looks first, without a turn for the pod that would have answered.
  const before = structuredClone({ counts: state.counts, sticky: state.sticky, turn: state.turn }), link = connect(k, target, port, null, how);
  Object.assign(state, before);
  // The API server of a control plane that is a computer: there as long as that computer listens and lets the connection in.
  const box = link.api || (isNode && port === 6443) ? m.world.machines.find(other => net(other).links.some(l => l.addresses.some(a => a.ip === target))) : undefined;
  if (box && (link.error || !listening(box).some(one => one.port === port) || (box !== m && verdict(box, port!, 'tcp', source) !== 'allow'))) return null;
  if (link.error) return real && isNode && link.error === 'refused' ? null : { ok: false, why: link.error, far: true };
  if (link.pod && !opens(k, link.pod, link.port)) return { ok: false, why: 'refused', far: true };
  return { ok: true, ...(box && { machine: box }), far: { cert: host => certOf(k, link, host), page: ask => { const got = replyOf(k, connect(k, target, port, null, how), { ...ask, source: link.source }); return 'page' in got ? { ...got, body: got.page } : null; } } };
});
