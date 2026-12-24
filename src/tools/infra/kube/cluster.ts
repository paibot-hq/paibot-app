// The practice cluster behind kubectl: the objects its API server keeps, and what the parts of a real cluster would make of them as time
// passes (deployments and replica sets, the scheduler, the kubelets, endpoints). Plain data on the computer (`m.part`), moved forward to
// the present whenever something looks at it, so that a copied World needs nothing carried over. A small model of Kubernetes 1.37 made for the
// lessons, not compared with a real cluster yet; what is left out is told in docs/plans/containers-practice.md.
import type { Machine } from '../shell/machine.ts';
import type { Obj, Value } from './yaml.ts';

export const VERSION = 'v1.37.0';
export interface Meta { name: string; namespace?: string; uid: string; creationTimestamp: string; labels?: Record<string, string>; annotations?: Record<string, string>; ownerReferences?: { apiVersion: string; kind: string; name: string; uid: string; controller: boolean }[]; generation?: number; resourceVersion?: string; deletionTimestamp?: string }
export interface Env { name: string; value?: Value; valueFrom?: { fieldRef?: { fieldPath: string }; configMapKeyRef?: Ref; secretKeyRef?: Ref } }
interface Ref { name: string; key: string; optional?: boolean }
export interface Container { name: string; image: string; command?: string[]; args?: string[]; imagePullPolicy?: string; env?: Env[]; envFrom?: { prefix?: string; configMapRef?: Ref; secretRef?: Ref }[]; ports?: { containerPort: number; name?: string; protocol?: string }[]; resources?: { requests?: Obj; limits?: Obj } }
interface Port { name?: string; port: number; targetPort?: number | string; nodePort?: number; protocol?: string }
interface Taint { key: string; value?: string; effect: string; operator?: string }
// A service's selector is the labels themselves, a deployment's has them under matchLabels.
export type Selector = Record<string, string> & { matchLabels: Record<string, string> };
// The specs of every kind in one: which fields are there follows from the kind.
export interface Spec {
  nodeName: string; containers: Container[]; restartPolicy?: string; terminationGracePeriodSeconds?: number; dnsPolicy?: string; schedulerName?: string; nodeSelector?: Record<string, string>; tolerations?: Taint[];
  replicas: number; selector: Selector; template: { metadata: Partial<Meta>; spec: Spec }; paused?: boolean; revisionHistoryLimit?: number; progressDeadlineSeconds?: number;
  strategy: { type: string; rollingUpdate?: { maxSurge: number | string; maxUnavailable: number | string } };
  type?: string; clusterIP: string; ports: Port[]; taints?: Taint[]; unschedulable?: boolean;
}
export interface Status { phase?: string; podIP?: string; replicas?: number; updatedReplicas?: number; readyReplicas?: number; availableReplicas?: number; addresses?: { address: string; type: string }[]; capacity?: Obj; allocatable?: Obj; conditions?: { type: string; status: string }[]; nodeInfo?: Record<string, string> }
export interface Thing { apiVersion: string; kind: string; metadata: Meta; spec: Spec; status: Status; data?: Record<string, string>; stringData?: Record<string, Value>; type?: string; run?: Run }
// What the kubelet knows of a pod, not shown: each container's present state and its log.
interface Run { gone?: number; containers: Box[]; pulling?: number; told: Record<string, true> }
interface Box { state: 'waiting' | 'running' | 'terminated'; reason?: string; message?: string; since: number; until?: number; exit?: number; restarts: number; ready: boolean; last?: { exit: number; reason: string; from: number; to: number }; log: { at: number; text: string }[]; old: { at: number; text: string }[] }
export interface Happening { at: number; first: number; count: number; type: 'Normal' | 'Warning'; reason: string; object: string; namespace: string; from: string; message: string }
export interface Cluster { at: number; things: Thing[]; events: Happening[]; made: number; ip: Record<string, number>; service: number; namespace: string; pulled: Record<string, true> }

export interface Kind { kind: string; plural: string; short: string[]; group: string; version: string; namespaced: boolean }
const kind = (name: string, plural: string, short: string, group: string, namespaced = true): Kind => ({ kind: name, plural, short: short ? short.split(',') : [], group, version: 'v1', namespaced });
export const KINDS: Kind[] = [
  kind('ConfigMap', 'configmaps', 'cm', ''), kind('Event', 'events', 'ev', ''), kind('Namespace', 'namespaces', 'ns', '', false), kind('Node', 'nodes', 'no', '', false),
  kind('Pod', 'pods', 'po', ''), kind('Secret', 'secrets', '', ''), kind('Service', 'services', 'svc', ''),
  kind('Deployment', 'deployments', 'deploy', 'apps'), kind('ReplicaSet', 'replicasets', 'rs', 'apps'), kind('EndpointSlice', 'endpointslices', '', 'discovery.k8s.io'),
];
// A family of kinds adds itself (./index.ts lists the files): the kind here, its fields and defaults in ./manifest.ts (SHAPES, COMPLETE), its table and
// its report in ./print.ts (TABLES, REPORTS), its commands in ./kubectl.ts (COMMANDS, CREATE, INSIDE), and what happens to it as time passes below.
export const addKind = (name: string, plural: string, short: string, group: string, { namespaced = true, version = 'v1' } = {}) => { if (!KINDS.some(k => k.plural === plural && k.group === group)) KINDS.push({ ...kind(name, plural, short, group, namespaced), version }); };
// Run at every step, before the deployments: each brings its objects nearer to what they ask for. True when something moved.
export const CONTROLLERS: ((k: Cluster) => boolean | void)[] = [];
// Why a pod may not be put on a node, in the scheduler's words ("Insufficient cpu"), or null. And how well it would stand there (less is better).
export const FILTERS: ((k: Cluster, pod: Thing, node: Thing) => string | null)[] = [];
export const SCORES: ((k: Cluster, pod: Thing, node: Thing) => number)[] = [];
// Why a pod on its node cannot start its containers yet (a volume that is not there): the event's reason and words, or null.
export const HOLDS: ((k: Cluster, pod: Thing) => { reason: string; message: string } | null)[] = [];
// Whether a pod may speak to another (network policies). `from`: null when it comes from outside the cluster.
export const BARRIERS: ((k: Cluster, from: Thing | null, to: Thing, port: number) => boolean)[] = [];
export const apiVersion = (k: Kind) => k.group ? `${k.group}/${k.version}` : k.version;
export const findKind = (word: string) => { const w = word.toLowerCase().split('.')[0]; return KINDS.find(k => k.plural === w || k.kind.toLowerCase() === w || k.short.includes(w)); };

// The images there are to pull. `serve`: the port it answers on, and with what; `exits`: it ends at once when nothing is asked of it.
interface Image { tags: RegExp; serve?: { port: number; page: (pod: Thing, tag: string) => string }; exits?: true; log?: (tag: string) => string[] }
const NGINX = '<!DOCTYPE html>\n<html>\n<head>\n<title>Welcome to nginx!</title>\n</head>\n<body>\n<h1>Welcome to nginx!</h1>\n</body>\n</html>\n';
const IMAGES: Record<string, Image> = {
  nginx: { tags: /^(latest|alpine|stable|1\.(2[0-9])(\.\d+)?(-alpine)?)$/, serve: { port: 80, page: () => NGINX }, log: tag => ['/docker-entrypoint.sh: Configuration complete; ready for start up', `nginx/${/^1\.\d+$/.test(tag) ? `${tag}.0` : /^1/.test(tag) ? tag : '1.29.0'}`, 'start worker processes'] },
  httpd: { tags: /^(latest|alpine|2\.4(\.\d+)?)$/, serve: { port: 80, page: () => '<html><body><h1>It works!</h1></body></html>\n' }, log: () => ["AH00094: Command line: 'httpd -D FOREGROUND'"] },
  redis: { tags: /^(latest|alpine|[678](\.\d+)*)$/, log: () => ['Ready to accept connections tcp'] },
  busybox: { tags: /^(latest|1\.3\d(\.\d+)?)$/, exits: true },
  // Made up for the lessons: says which pod answered, and its version.
  'registry.example.com/hello': { tags: /^[123]\.0$/, serve: { port: 8080, page: (pod, tag) => `hello ${tag} from ${pod.metadata.name}\n` }, log: tag => [`hello ${tag} listening on :8080`] },
};
const splitImage = (image: string) => { const m = /^(.*?)(?::([^/:]+))?$/.exec(image)!; return { name: m[1].replace(/^(docker\.io\/)?(library\/)?/, ''), tag: m[2] ?? 'latest' }; };
const imageOf = (image: string): { image: Image; tag: string } | null => { const { name, tag } = splitImage(image), found = IMAGES[name]; return found?.tags.test(tag) ? { image: found, tag } : null; };
const fullImage = (image: string) => { const { name, tag } = splitImage(image); return `${/^[^/]+\.[^/]+\//.test(name) ? '' : name.includes('/') ? 'docker.io/' : 'docker.io/library/'}${name}:${tag}`; };

const NODES = [['cp01', '192.168.1.30', true], ['node01', '192.168.1.31', false], ['node02', '192.168.1.32', false]] as const;
export const TAINT = 'node-role.kubernetes.io/control-plane';
export const CPU = 2000, MEMORY = 4096;

export const iso = (at: number) => new Date(at).toISOString().replace(/\.\d+Z$/, 'Z');
const hex = (k: Cluster) => (Math.imul(++k.made + 77, 2654435761) >>> 0).toString(16).padStart(8, '0');
const LETTERS = 'bcdfghjklmnpqrstvwxz2456789';
const suffix = (k: Cluster, length: number) => { let n = parseInt(hex(k), 16), out = ''; while (out.length < length) { out += LETTERS[n % 27]; n = Math.floor(n / 27) || (n * 31 + 7919); } return out; };
// The same for the same content, in whatever order it was written.
const ordered = (value: unknown): unknown => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([, one]) => one !== null && one !== undefined).sort(([a], [b]) => a < b ? -1 : 1).map(([key, one]) => [key, ordered(one)])) : value;
const hashOf = (value: unknown) => { let h = 2166136261; for (const c of JSON.stringify(ordered(value))) h = Math.imul(h ^ c.charCodeAt(0), 16777619); let n = h >>> 0, out = ''; while (out.length < 9) { out += LETTERS[n % 27]; n = Math.floor(n / 27) || (h >>> 3) + out.length * 7907; } return out; };

export function makeCluster(m: Machine) {
  const born = m.now() - 12 * 86_400_000;
  const k: Cluster = { at: m.now(), things: [], events: [], made: 0, ip: { cp01: 3, node01: 1, node02: 1 }, service: 11, namespace: 'default', pulled: {} };
  m.parts.set('kube', k);
  for (const name of ['default', 'kube-node-lease', 'kube-public', 'kube-system']) add(k, { apiVersion: 'v1', kind: 'Namespace', metadata: { name } }, born);
  for (const [name, ip, control] of NODES) {
    add(k, { apiVersion: 'v1', kind: 'Node', metadata: { name, labels: { 'kubernetes.io/arch': 'amd64', 'kubernetes.io/hostname': name, 'kubernetes.io/os': 'linux', ...(control && { [TAINT]: '' }) } }, spec: control ? { taints: [{ effect: 'NoSchedule', key: TAINT }] } : {},
      status: { addresses: [{ address: ip, type: 'InternalIP' }, { address: name, type: 'Hostname' }], capacity: { cpu: '2', memory: '4Gi', pods: '110' }, allocatable: { cpu: '2', memory: '4Gi', pods: '110' }, conditions: [{ type: 'Ready', status: 'True' }], nodeInfo: { kubeletVersion: VERSION, containerRuntimeVersion: 'containerd://2.1.4', osImage: 'Ubuntu 24.04.5 LTS', kernelVersion: '6.8.0-90-generic' } } }, born);
  }
  add(k, { apiVersion: 'v1', kind: 'Service', metadata: { name: 'kubernetes', namespace: 'default', labels: { component: 'apiserver', provider: 'kubernetes' } }, spec: { type: 'ClusterIP', clusterIP: '10.96.0.1', ports: [{ name: 'https', port: 443, protocol: 'TCP', targetPort: 6443 }] } }, born);
  add(k, { apiVersion: 'v1', kind: 'Service', metadata: { name: 'kube-dns', namespace: 'kube-system', labels: { 'k8s-app': 'kube-dns' } }, spec: { type: 'ClusterIP', clusterIP: '10.96.0.10', selector: { 'k8s-app': 'kube-dns' } as unknown as Selector, ports: [{ name: 'dns', port: 53, protocol: 'UDP', targetPort: 53 }] } }, born);
  for (const [name, node, labels] of [['coredns-5d78c9869d-7xk2m', 'node01', { 'k8s-app': 'kube-dns' }], ['coredns-5d78c9869d-q4zt9', 'node02', { 'k8s-app': 'kube-dns' }], ['etcd-cp01', 'cp01', { component: 'etcd' }], ['kube-apiserver-cp01', 'cp01', { component: 'kube-apiserver' }], ['kube-controller-manager-cp01', 'cp01', { component: 'kube-controller-manager' }], ['kube-proxy-4bd6n', 'cp01', { 'k8s-app': 'kube-proxy' }], ['kube-proxy-h9w5s', 'node01', { 'k8s-app': 'kube-proxy' }], ['kube-proxy-vl8jc', 'node02', { 'k8s-app': 'kube-proxy' }], ['kube-scheduler-cp01', 'cp01', { component: 'kube-scheduler' }]] as [string, string, Record<string, string>][]) {
    const host = !name.startsWith('coredns');
    const pod = add(k, { apiVersion: 'v1', kind: 'Pod', metadata: { name, namespace: 'kube-system', labels }, spec: { nodeName: node, containers: [{ name: name.replace(/-(cp01|\w{5}|\w+-\w{5})$/, ''), image: `registry.k8s.io/${name.replace(/-(cp01|\w{5}|\w+-\w{5})$/, '')}:${name.startsWith('coredns') ? 'v1.12.4' : name.startsWith('etcd') ? '3.6.5-0' : VERSION}` }], restartPolicy: 'Always' } }, born);
    pod.run = { containers: [{ state: 'running', since: born, restarts: 0, ready: true, log: [], old: [] }], told: {} };
    pod.status = { phase: 'Running', podIP: host ? NODES.find(n => n[0] === node)![1] : ipOn(k, node) };
  }
}
export const cluster = (m: Machine): Cluster | undefined => { const k = m.parts.get('kube') as Cluster | undefined; if (k) advance(k, m.now()); return k; };

type Draft = Pick<Thing, 'apiVersion' | 'kind'> & { metadata: Partial<Meta> & { name: string }; spec?: Partial<Spec>; status?: Status };
export function add(k: Cluster, draft: Draft, at = k.at): Thing {
  const thing = draft as Thing;
  thing.metadata.uid = `${hex(k)}-4c1f-4f0e-9d3a-${hex(k)}0b1c`; thing.metadata.creationTimestamp = iso(at);
  k.things.push(thing);
  return thing;
}
export const find = (k: Cluster, name: string, id: string, namespace?: string) => k.things.find(t => t.kind === name && t.metadata.name === id && (namespace === undefined || t.metadata.namespace === undefined || t.metadata.namespace === namespace));
export const all = (k: Cluster, name: string, namespace?: string) => k.things.filter(t => t.kind === name && (namespace === undefined || t.metadata.namespace === undefined || t.metadata.namespace === namespace));
const owned = (k: Cluster, owner: Thing, name: string) => k.things.filter(t => t.kind === name && t.metadata.ownerReferences?.[0]?.uid === owner.metadata.uid);
export const matches = (labels: Record<string, string> | undefined, selector: Record<string, string> | undefined) => !!selector && Object.entries(selector).every(([key, value]) => labels?.[key] === String(value));

export function tell(k: Cluster, about: Thing, reason: string, message: string, from: string, type: Happening['type'] = 'Normal') {
  const object = `${about.kind.toLowerCase()}/${about.metadata.name}`, namespace = about.metadata.namespace ?? 'default';
  const had = k.events.find(e => e.object === object && e.namespace === namespace && e.reason === reason && e.message === message);
  if (had) { had.count++; had.at = k.at; } else k.events.push({ at: k.at, first: k.at, count: 1, type, reason, object, namespace, from, message });
}
export function drop(k: Cluster, thing: Thing) {
  if (thing.kind === 'Pod' && thing.status?.phase !== 'Succeeded' && thing.status?.phase !== 'Failed' && thing.run && thing.spec.nodeName) {
    if (thing.metadata.deletionTimestamp) return;
    // A server ends when asked to; a shell that only sleeps does not hear, and is killed when the time is up.
    const deaf = thing.spec.containers.some(c => /sleep|sh -c/.test([...(c.command ?? []), ...(c.args ?? [])].join(' ')));
    thing.run.gone = k.at + (deaf ? (thing.spec.terminationGracePeriodSeconds ?? 30) * 1000 : 1000);
    thing.metadata.deletionTimestamp = iso(thing.run.gone);
    tell(k, thing, 'Killing', `Stopping container ${thing.spec.containers[0].name}`, 'kubelet');
    return;
  }
  k.things = k.things.filter(t => t !== thing);
}
// Takes away a thing and what it owns.
export function remove(k: Cluster, thing: Thing) {
  if (thing.kind === 'Namespace') for (const t of k.things.filter(t => t.metadata.namespace === thing.metadata.name)) remove(k, t);
  for (const t of k.things.filter(t => t.metadata.ownerReferences?.[0]?.uid === thing.metadata.uid)) remove(k, t);
  drop(k, thing);
}

// Time: in steps of half a second while things move, in longer ones when nothing has for a while.
export function advance(k: Cluster, now: number) {
  for (let quiet = 0; k.at < now;) {
    k.at = Math.min(now, k.at + (quiet > 20 ? Math.max(500, Math.min(10_000, (now - k.at) / 200)) : 500));
    quiet = step(k) ? 0 : quiet + 1;
  }
}
export function step(k: Cluster): boolean {
  const before = JSON.stringify([k.things.length, k.events.length]);
  let moved = false;
  for (const run of CONTROLLERS) moved = run(k) || moved;
  for (const d of all(k, 'Deployment')) deployment(k, d);
  for (const rs of all(k, 'ReplicaSet')) replicaSet(k, rs);
  for (const pod of all(k, 'Pod')) { if (!pod.spec.nodeName) schedule(k, pod); if (pod.spec.nodeName) moved = kubelet(k, pod) || moved; }
  return moved || before !== JSON.stringify([k.things.length, k.events.length]);
}

const own = (owner: Thing) => [{ apiVersion: owner.apiVersion, kind: owner.kind, name: owner.metadata.name, uid: owner.metadata.uid, controller: true }];
export const revision = (t: Thing) => Number(t.metadata.annotations?.['deployment.kubernetes.io/revision'] ?? 0);
export const isReady = (pod: Thing) => pod.status?.phase === 'Running' && !pod.metadata.deletionTimestamp && !!pod.run?.containers.every(c => c.ready);
const share = (value: Value, of: number, up: boolean) => typeof value === 'string' && value.endsWith('%') ? (up ? Math.ceil : Math.floor)(of * parseInt(value) / 100) : Number(value);

function deployment(k: Cluster, d: Thing) {
  const sets = owned(k, d, 'ReplicaSet'), hash = hashOf(d.spec.template), want: number = d.spec.replicas;
  let now = sets.find(rs => rs.metadata.labels?.['pod-template-hash'] === hash);
  const top = Math.max(0, ...sets.map(revision));
  if (!d.spec.paused && (!now || (revision(now) < top))) {
    if (!now) {
      const labels = { ...d.spec.template.metadata?.labels, 'pod-template-hash': hash };
      now = add(k, { apiVersion: 'apps/v1', kind: 'ReplicaSet', metadata: { name: `${d.metadata.name}-${hash}`, namespace: d.metadata.namespace, labels, ownerReferences: own(d), annotations: {} },
        spec: { replicas: 0, selector: { matchLabels: { ...d.spec.selector.matchLabels, 'pod-template-hash': hash } } as unknown as Selector, template: { ...structuredClone(d.spec.template), metadata: { ...structuredClone(d.spec.template.metadata), labels } } }, status: {} });
      sets.push(now);
    }
    now.metadata.annotations = { ...(d.metadata.annotations?.['kubernetes.io/change-cause'] && { 'kubernetes.io/change-cause': d.metadata.annotations['kubernetes.io/change-cause'] }), 'deployment.kubernetes.io/revision': String(top + 1) };
    d.metadata.annotations = { ...d.metadata.annotations, 'deployment.kubernetes.io/revision': String(top + 1) };
  }
  const { rollingUpdate } = d.spec.strategy, surge = rollingUpdate ? share(rollingUpdate.maxSurge, want, true) : 0, missing = rollingUpdate ? share(rollingUpdate.maxUnavailable, want, false) : want;
  const old = sets.filter(rs => rs !== now), sum = (list: Thing[]) => list.reduce((n, rs) => n + rs.spec.replicas, 0), readyIn = (rs: Thing) => owned(k, rs, 'Pod').filter(isReady).length;
  const set = (rs: Thing, to: number) => { if (rs.spec.replicas === to) return; tell(k, d, 'ScalingReplicaSet', `Scaled ${to > rs.spec.replicas ? 'up' : 'down'} replica set ${rs.metadata.name} from ${rs.spec.replicas} to ${to}`, 'deployment-controller'); rs.spec.replicas = to; };
  if (now) {
    if (!sum(old)) set(now, want);
    else if (!rollingUpdate) { for (const rs of old) set(rs, 0); if (!old.some(rs => owned(k, rs, 'Pod').length)) set(now, want); }
    else {
      if (now.spec.replicas > want) set(now, want); else set(now, Math.min(want, now.spec.replicas + Math.max(0, want + surge - sum(sets))));
      // Those of the old that are not ready go first; then as many as the new ones make up for.
      let spare = sum(sets) - (want - missing) - (now.spec.replicas - readyIn(now));
      for (const rs of old) { const idle = Math.min(spare, rs.spec.replicas - readyIn(rs)); if (idle > 0) { set(rs, rs.spec.replicas - idle); spare -= idle; } }
      spare = Math.min(spare, sets.reduce((n, rs) => n + readyIn(rs), 0) - (want - missing));
      for (const rs of old) { const by = Math.min(Math.max(0, spare), rs.spec.replicas); if (by) { set(rs, rs.spec.replicas - by); spare -= by; } }
    }
  }
  const live = sets.flatMap(rs => owned(k, rs, 'Pod')).filter(p => !p.metadata.deletionTimestamp), ready = live.filter(isReady).length;
  d.status = { replicas: live.length, updatedReplicas: now ? owned(k, now, 'Pod').filter(p => !p.metadata.deletionTimestamp).length : 0, readyReplicas: ready, availableReplicas: ready };
}
function replicaSet(k: Cluster, rs: Thing) {
  const mine = owned(k, rs, 'Pod').filter(p => !p.metadata.deletionTimestamp);
  // A pod with the right labels and no owner is taken in; one whose labels no longer fit is let go.
  for (const p of mine) if (!matches(p.metadata.labels, rs.spec.selector.matchLabels)) { delete p.metadata.ownerReferences; mine.splice(mine.indexOf(p), 1); }
  for (const p of all(k, 'Pod', rs.metadata.namespace)) if (!p.metadata.ownerReferences && !p.metadata.deletionTimestamp && matches(p.metadata.labels, rs.spec.selector.matchLabels)) { p.metadata.ownerReferences = own(rs); mine.push(p); }
  for (let n = mine.length; n < rs.spec.replicas; n++) {
    const base = rs.metadata.name, pod = add(k, { apiVersion: 'v1', kind: 'Pod', metadata: { name: `${base}-${suffix(k, 5)}`, namespace: rs.metadata.namespace, labels: { ...rs.spec.template.metadata?.labels }, ownerReferences: own(rs) }, spec: structuredClone(rs.spec.template.spec) });
    tell(k, rs, 'SuccessfulCreate', `Created pod: ${pod.metadata.name}`, 'replicaset-controller');
  }
  if (mine.length > rs.spec.replicas) {
    const order = [...mine].sort((a, b) => Number(isReady(a)) - Number(isReady(b)) || b.metadata.creationTimestamp.localeCompare(a.metadata.creationTimestamp));
    for (const pod of order.slice(0, mine.length - rs.spec.replicas)) { tell(k, rs, 'SuccessfulDelete', `Deleted pod: ${pod.metadata.name}`, 'replicaset-controller'); drop(k, pod); }
  }
  const left = owned(k, rs, 'Pod').filter(p => !p.metadata.deletionTimestamp);
  rs.status = { replicas: left.length, readyReplicas: left.filter(isReady).length };
}

export const cpuOf = (v: Value | undefined) => v === undefined || v === null ? 0 : typeof v === 'string' && v.endsWith('m') ? parseInt(v) : Number(v) * 1000;
const UNITS: Record<string, number> = { '': 1 / 1048576, k: 1000 / 1048576, K: 1000 / 1048576, M: 1e6 / 1048576, G: 1e9 / 1048576, Ki: 1 / 1024, Mi: 1, Gi: 1024 };
export const memoryOf = (v: Value | undefined) => { if (v === undefined || v === null) return 0; const m = /^([\d.]+)(\w*)$/.exec(String(v)); return m ? Number(m[1]) * (UNITS[m[2]] ?? 0) : 0; };
export const asks = (pod: Thing) => ({ cpu: pod.spec.containers.reduce((n: number, c) => n + cpuOf(c.resources?.requests?.cpu ?? c.resources?.limits?.cpu), 0), memory: pod.spec.containers.reduce((n: number, c) => n + memoryOf(c.resources?.requests?.memory ?? c.resources?.limits?.memory), 0) });
function schedule(k: Cluster, pod: Thing) {
  const need = asks(pod), nodes = all(k, 'Node'), why = new Map<string, number>(), fit: { node: Thing; load: number }[] = [];
  const no = (reason: string) => { why.set(reason, (why.get(reason) ?? 0) + 1); };
  for (const node of nodes) {
    if (node.spec.unschedulable) { no('node(s) were unschedulable'); continue; }
    if ((node.spec.taints ?? []).some(t => t.effect !== 'PreferNoSchedule' && !(pod.spec.tolerations ?? []).some(o => (!o.key || o.key === t.key) && (!o.effect || o.effect === t.effect) && (o.operator === 'Exists' || String(o.value ?? '') === String(t.value ?? ''))))) { no('node(s) had untolerated taint(s)'); continue; }
    if (pod.spec.nodeSelector && !matches(node.metadata.labels, pod.spec.nodeSelector)) { no("node(s) didn't match Pod's node affinity/selector"); continue; }
    const against = FILTERS.map(ask => ask(k, pod, node)).find(Boolean);
    if (against) { no(against); continue; }
    const here = k.things.filter(t => t.kind === 'Pod' && t.spec.nodeName === node.metadata.name && !['Succeeded', 'Failed'].includes(t.status.phase ?? '')).map(asks);
    const cpu = here.reduce((n, a) => n + a.cpu, 0), memory = here.reduce((n, a) => n + a.memory, 0);
    const short = [cpu + need.cpu > CPU && 'Insufficient cpu', memory + need.memory > MEMORY && 'Insufficient memory'].filter(Boolean) as string[];
    if (short.length) { short.forEach(no); continue; }
    fit.push({ node, load: cpu / CPU + memory / MEMORY + here.length / 1000 + SCORES.reduce((n, score) => n + score(k, pod, node), 0) });
  }
  pod.run ??= { containers: [], told: {} };
  if (!fit.length) {
    pod.status = { phase: 'Pending' };
    if (!pod.run.told.wait) {
      pod.run.told.wait = true;
      const list = [...why].map(([reason, n]) => `${n} ${reason}`).sort().join(', '), short = [...why].reduce((n, [reason, count]) => reason.startsWith('Insufficient') ? Math.max(n, count) : n, 0), help = nodes.length - short;
      tell(k, pod, 'FailedScheduling', `0/${nodes.length} nodes are available: ${list}. preemption: 0/${nodes.length} nodes are available: ${[help && `${help} Preemption is not helpful for scheduling`, short && `${short} No preemption victims found for incoming pod`].filter(Boolean).join(', ')}.`, 'default-scheduler', 'Warning');
    }
    return;
  }
  const { node } = fit.sort((a, b) => a.load - b.load || a.node.metadata.name.localeCompare(b.node.metadata.name))[0];
  delete pod.run.told.wait;
  pod.spec.nodeName = node.metadata.name;
  pod.status = { phase: 'Pending' };
  tell(k, pod, 'Scheduled', `Successfully assigned ${pod.metadata.namespace}/${pod.metadata.name} to ${node.metadata.name}`, 'default-scheduler');
}

const ipOn = (k: Cluster, node: string) => `10.244.${NODES.findIndex(n => n[0] === node)}.${++k.ip[node]}`;
// What a container's command does: how long it runs (nothing: for good), how it ends, what it prints.
function plan(c: Container): { lasts?: number; exit: number; says: string[]; missing?: string } {
  const words: string[] = [...(c.command ?? []), ...(c.args ?? [])].map(String), { image, tag } = imageOf(c.image)!;
  if (!words.length || (!c.command && image.serve)) return { lasts: image.exits ? 0 : undefined, exit: 0, says: image.log?.(tag) ?? [] };
  const line = /^(\/bin\/)?(ba)?sh$/.test(words[0]) && words[1] === '-c' ? words[2] ?? '' : words.join(' '), first = line.trim().split(/\s+/)[0];
  const loop = /while (true|:)/.test(line), says = [...line.matchAll(/(?:^|[;&]\s*|do\s+)echo\s+(?:"([^"]*)"|'([^']*)'|([^;&]*))/g)].map(m => m[1] ?? m[2] ?? m[3].trim());
  const exit = /(^|[;&]\s*)false\b/.test(line) ? 1 : Number(/exit (\d+)/.exec(line)?.[1] ?? 0);
  if (words[0] === first && !/^(sleep|echo|false|true|exit|sh|nginx|httpd|httpd-foreground|redis-server|date|env|wget|\/bin\/\w+|\/docker-entrypoint\.sh)$/.test(first)) return { exit: 128, says, missing: first };
  if (/^(nginx|httpd|redis-server)/.test(first)) return { exit: 0, says: image.log?.(tag) ?? [] };
  const sleep = [...line.matchAll(/sleep (\d+|infinity|inf)/g)].map(m => Number(m[1]));
  return { lasts: loop || sleep.some(Number.isNaN) ? undefined : sleep.reduce((a, b) => a + b, 0) * 1000, exit, says };
}
// The variables of a container, or what is missing for them.
export function envOf(k: Cluster, pod: Thing, c: Container): { env: [string, string][]; missing?: string } {
  const env: [string, string][] = [], { namespace } = pod.metadata;
  const plainOf = (kindName: string, data: Record<string, string>) => Object.entries(data).map(([key, value]) => [key, kindName === 'Secret' ? atob(value) : value] as [string, string]);
  for (const from of c.envFrom ?? []) {
    const [kindName, ref] = from.configMapRef ? ['ConfigMap', from.configMapRef] : ['Secret', from.secretRef], found = find(k, kindName, ref?.name ?? '', namespace);
    if (!found) { if (ref?.optional) continue; return { env, missing: `${kindName.toLowerCase()} "${ref?.name}" not found` }; }
    env.push(...plainOf(kindName, found.data ?? {}).map(([key, value]) => [`${from.prefix ?? ''}${key}`, value] as [string, string]));
  }
  for (const { name, value, valueFrom } of c.env ?? []) {
    if (!valueFrom) { env.push([name, String(value ?? '')]); continue; }
    if (valueFrom.fieldRef) { env.push([name, ({ 'metadata.name': pod.metadata.name, 'metadata.namespace': namespace, 'status.podIP': pod.status?.podIP, 'spec.nodeName': pod.spec.nodeName } as Record<string, string | undefined>)[valueFrom.fieldRef.fieldPath] ?? '']); continue; }
    const [kindName, ref] = valueFrom.configMapKeyRef ? ['ConfigMap', valueFrom.configMapKeyRef] : ['Secret', valueFrom.secretKeyRef], found = find(k, kindName, ref?.name ?? '', namespace), got = found && plainOf(kindName, found.data ?? {}).find(([key]) => key === ref?.key);
    if (!got) { if (ref?.optional) continue; return { env, missing: found ? `couldn't find key ${ref?.key} in ${kindName} ${namespace}/${ref?.name}` : `${kindName.toLowerCase()} "${ref?.name}" not found` }; }
    env.push([name, got[1]]);
  }
  return { env };
}
function kubelet(k: Cluster, pod: Thing): boolean {
  const run = pod.run ??= { containers: [], told: {} }, from = 'kubelet', node: string = pod.spec.nodeName;
  if (run.gone !== undefined && k.at >= run.gone) { k.things = k.things.filter(t => t !== pod); return true; }
  if (!run.containers.length) run.containers = pod.spec.containers.map(() => ({ state: 'waiting', reason: 'ContainerCreating', since: k.at, restarts: 0, ready: false, log: [], old: [] }));
  const held = run.containers.every(c => c.state === 'waiting' && !c.last) ? HOLDS.map(ask => ask(k, pod)).find(Boolean) : null;
  if (held) { if (k.at % 30_000 < 500 || !run.told.held) { run.told.held = true; tell(k, pod, held.reason, held.message, 'kubelet', 'Warning'); } pod.status = { ...pod.status, phase: 'Pending' }; return false; }
  let moved = false;
  pod.spec.containers.forEach((c, i) => {
    const box = run.containers[i], where = `${node} ${c.image}`;
    if (box.state === 'waiting' && box.reason !== 'CrashLoopBackOff') {
      const env = envOf(k, pod, c), had = box.reason;
      if (!imageOf(c.image)) {
        // Asked for again and again, further and further apart.
        const tries = box.exit ?? 0;
        if (k.at < box.since + (tries ? Math.min(300, 10 * 2 ** (tries - 1)) : 1) * 1000) { if (tries && k.at > box.since + 2000 && box.reason === 'ErrImagePull') { box.reason = 'ImagePullBackOff'; box.message = `Back-off pulling image "${c.image}"`; tell(k, pod, 'BackOff', `Back-off pulling image "${c.image}"`, from); moved = true; } return; }
        const why = `failed to pull and unpack image "${fullImage(c.image)}": failed to resolve reference "${fullImage(c.image)}": ${fullImage(c.image)}: not found`;
        tell(k, pod, 'Pulling', `Pulling image "${c.image}"`, from);
        tell(k, pod, 'Failed', `Failed to pull image "${c.image}": rpc error: code = NotFound desc = ${why}`, from, 'Warning');
        tell(k, pod, 'Failed', 'Error: ErrImagePull', from, 'Warning');
        Object.assign(box, { reason: 'ErrImagePull', message: why, since: k.at, exit: tries + 1 });
        moved = true;
        return;
      }
      if (!k.pulled[where]) {
        if (box.reason !== 'ContainerCreating') Object.assign(box, { reason: 'ContainerCreating', message: undefined, since: k.at });
        if (!run.told[`pull${i}`]) { run.told[`pull${i}`] = true; run.pulling = k.at; tell(k, pod, 'Pulling', `Pulling image "${c.image}"`, from); moved = true; }
        if (k.at < run.pulling! + 1500) return;
        k.pulled[where] = true;
        tell(k, pod, 'Pulled', `Successfully pulled image "${c.image}" in 1.5s (1.5s including waiting). Image size: 72223946 bytes.`, from);
      } else if (!run.told[`pull${i}`] && !run.told[`have${i}`]) { run.told[`have${i}`] = true; tell(k, pod, 'Pulled', `Container image "${c.image}" already present on machine`, from); box.since = k.at; moved = true; return; }
      if (env.missing) { if (box.reason !== 'CreateContainerConfigError') { Object.assign(box, { reason: 'CreateContainerConfigError', message: env.missing, since: k.at }); tell(k, pod, 'Failed', `Error: ${env.missing}`, from, 'Warning'); moved = true; } return; }
      if (had === 'CreateContainerConfigError') box.reason = 'ContainerCreating';
      start(k, pod, c, box, from); moved = true;
    } else if (box.state === 'running' && box.until !== undefined && k.at >= box.until) {
      ended(k, pod, box, plan(c).exit, box.until); moved = true;
    } else if (box.state === 'waiting' && k.at >= box.since + backoff(box) * 1000) { box.restarts++; start(k, pod, c, box, from); moved = true; }
    else if (box.state === 'terminated' && again(pod, box) && k.at >= box.since + 1000) {
      if (box.restarts === 0) { box.restarts++; start(k, pod, c, box, from); }
      else { Object.assign(box, { state: 'waiting', reason: 'CrashLoopBackOff', message: `back-off ${backoff(box)}s restarting failed container=${c.name} pod=${pod.metadata.name}_${pod.metadata.namespace}(${pod.metadata.uid})` }); tell(k, pod, 'BackOff', `Back-off restarting failed container ${c.name} in pod ${pod.metadata.name}_${pod.metadata.namespace}(${pod.metadata.uid})`, from, 'Warning'); }
      moved = true;
    }
  });
  const boxes = run.containers, over = boxes.every(b => b.state === 'terminated' && !again(pod, b));
  if (over && pod.status.phase !== 'Succeeded' && pod.status.phase !== 'Failed') moved = true;
  pod.status = { phase: over ? boxes.some(b => b.exit) ? 'Failed' : 'Succeeded' : boxes.some(b => b.state === 'running' || b.restarts || b.last) ? 'Running' : 'Pending', podIP: pod.status?.podIP ?? (boxes.some(b => b.state !== 'waiting' || b.reason === 'CreateContainerConfigError' || b.reason === 'ErrImagePull') ? ipOn(k, node) : undefined) };
  return moved;
}
const backoff = (box: Box) => Math.min(300, 10 * 2 ** (box.restarts - 1));
const again = (pod: Thing, box: Box) => { const policy = pod.spec.restartPolicy ?? 'Always'; return policy === 'Always' || (policy === 'OnFailure' && box.exit !== 0); };
function start(k: Cluster, pod: Thing, c: Container, box: Box, from: string) {
  const { lasts, says, missing } = plan(c);
  tell(k, pod, 'Created', `Created container: ${c.name}`, from);
  if (box.last) { box.old = box.log; box.log = []; }
  if (missing) {
    tell(k, pod, 'Failed', `Error: failed to create containerd task: failed to create shim task: OCI runtime create failed: runc create failed: unable to start container process: error during container init: exec: "${missing}": executable file not found in $PATH`, from, 'Warning');
    ended(k, pod, box, 128, k.at, 'StartError');
    return;
  }
  tell(k, pod, 'Started', `Started container ${c.name}`, from);
  Object.assign(box, { state: 'running', reason: undefined, message: undefined, since: k.at, until: lasts === undefined ? undefined : k.at + lasts, ready: true, exit: undefined });
  box.log = says.map(text => ({ at: k.at, text }));
}
function ended(k: Cluster, pod: Thing, box: Box, exit: number, at: number, reason = exit ? 'Error' : 'Completed') {
  Object.assign(box, { last: { exit, reason, from: box.since, to: at }, state: 'terminated', reason, since: k.at, until: undefined, exit, ready: false });
}

// The addresses behind a service: its ready pods.
export const endpoints = (k: Cluster, service: Thing) => service.metadata.name === 'kubernetes' && service.metadata.namespace === 'default' ? ['192.168.1.30:6443']
  : all(k, 'Pod', service.metadata.namespace).filter(p => matches(p.metadata.labels, service.spec.selector) && isReady(p)).flatMap(p => service.spec.ports.map(port => `${p.status.podIP}:${portOf(p, port)}`));
const portOf = (pod: Thing, port: Port): number => typeof port.targetPort === 'string' ? pod.spec.containers.flatMap(c => c.ports ?? []).find(p => p.name === port.targetPort)?.containerPort ?? 0 : port.targetPort ?? port.port;
// The full name and address a name stands for inside the cluster, asked from a namespace.
export function resolve(k: Cluster, name: string, namespace: string): { full: string; ip: string } | null {
  const [first, second, ...rest] = name.replace(/\.$/, '').split('.');
  if (rest.length && !/^svc(\.cluster(\.local)?)?$/.test(rest.join('.'))) return null;
  const service = find(k, 'Service', first, second ?? namespace);
  return service && service.metadata.namespace === (second ?? namespace) ? { full: `${first}.${service.metadata.namespace}.svc.cluster.local`, ip: service.spec.clusterIP } : null;
}
// What answers at an address of the cluster: a page, or why there is none. `turn` picks the pod behind a service.
export function fetchPage(k: Cluster, host: string, port: number, namespace: string, from: Thing | null = null): { page: string } | { error: 'name' | 'refused' | 'timeout' } {
  let ip = host;
  if (!/^\d+(\.\d+){3}$/.test(host)) { const found = resolve(k, host, namespace); if (!found) return { error: 'name' }; ({ ip } = found); }
  let target = port;
  const node = NODES.find(n => n[1] === ip), service = node ? all(k, 'Service').find(s => s.spec.ports.some(p => p.nodePort === port)) : all(k, 'Service').find(s => s.spec.clusterIP === ip);
  if (service) {
    const at = service.spec.ports.find(p => (node ? p.nodePort : p.port) === port);
    if (!at) return { error: 'timeout' };
    const behind = endpoints(k, { ...service, spec: { ...service.spec, ports: [at] } });
    if (!behind.length) return { error: 'refused' };
    const [to, number] = behind[k.made++ % behind.length].split(':');
    ip = to; target = Number(number);
  } else if (node) return { error: 'refused' };
  const pod = all(k, 'Pod').find(p => p.status?.podIP === ip && isReady(p));
  if (!pod || !BARRIERS.every(open => open(k, from, pod, target))) return { error: 'timeout' };
  for (const c of pod.spec.containers) { const found = imageOf(c.image), { serve } = found?.image ?? {}; if (serve && serve.port === target && !c.command) return { page: serve.page(pod, found!.tag) }; }
  return { error: 'refused' };
}
export const nextServiceIp = (k: Cluster) => { k.service += 37; return `10.${96 + Math.floor(k.service / 60000)}.${Math.floor(k.service * 7 / 250) % 250}.${(k.service * 7) % 250 + 1}`; };
export const nextNodePort = (k: Cluster) => 30000 + (Math.imul(++k.made, 7919) >>> 0) % 2768;
export type { Obj };
