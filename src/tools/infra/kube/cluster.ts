// The practice cluster behind kubectl: the objects its API server keeps, and what the parts of a real cluster would make of them as time
// passes (deployments and replica sets, the scheduler, the kubelets, endpoints). Plain data on the computer (`m.part`), moved forward to
// the present whenever something looks at it, so that a copied World needs nothing carried over. A small model of Kubernetes 1.37 made for the
// lessons, not compared with a real cluster yet; what is left out is told in docs/plans/containers-practice.md.
import { pushedIn, tagged, type Pushed } from './build.ts';
import type { Machine } from '../shell/machine.ts';
import type { Static } from './static.ts';
import { deaf, probe } from './probes.ts';
import { dec64, fieldText, resourceText, subPathMissing, type Tree } from './files.ts';
import { begin, go, runIn, type Proc } from './pod-shell.ts';
import { amountOf } from './quantity.ts';
import { memoryUse } from './usage.ts';
import type { Obj, Value } from './yaml.ts';

export const VERSION = 'v1.37.0';
export interface Meta { name: string; namespace?: string; uid: string; creationTimestamp: string; labels?: Record<string, string>; annotations?: Record<string, string>; ownerReferences?: { apiVersion: string; kind: string; name: string; uid: string; controller: boolean }[]; generation?: number; resourceVersion?: string; deletionTimestamp?: string; finalizers?: string[] }
export interface Env { name: string; value?: Value; valueFrom?: { fieldRef?: { fieldPath: string }; resourceFieldRef?: { resource: string; containerName?: string }; configMapKeyRef?: Ref; secretKeyRef?: Ref } }
interface Ref { name: string; key: string; optional?: boolean }
export interface Container { name: string; image: string; command?: string[]; args?: string[]; imagePullPolicy?: string; env?: Env[]; envFrom?: { prefix?: string; configMapRef?: Ref; secretRef?: Ref }[]; ports?: { containerPort: number; name?: string; protocol?: string }[]; resources?: { requests?: Obj; limits?: Obj }; restartPolicy?: string; livenessProbe?: Probe; readinessProbe?: Probe; startupProbe?: Probe }
export interface Probe { httpGet?: { path?: string; port: number | string; scheme?: string }; exec?: { command: string[] }; tcpSocket?: { port: number | string }; initialDelaySeconds?: number; periodSeconds?: number; timeoutSeconds?: number; successThreshold?: number; failureThreshold?: number }
interface Port { name?: string; port: number; targetPort?: number | string; nodePort?: number; protocol?: string }
export interface Taint { key: string; value?: string; effect: string; operator?: string; timeAdded?: string }
// A service's selector is the labels themselves, a deployment's has them under matchLabels.
export type Selector = Record<string, string> & { matchLabels: Record<string, string> };
// The specs of every kind in one: which fields are there follows from the kind.
export interface Spec {
  nodeName: string; containers: Container[]; initContainers?: Container[]; restartPolicy?: string; terminationGracePeriodSeconds?: number; dnsPolicy?: string; schedulerName?: string; nodeSelector?: Record<string, string>; tolerations?: Taint[];
  replicas: number; selector: Selector; template: { metadata: Partial<Meta>; spec: Spec }; paused?: boolean; revisionHistoryLimit?: number; progressDeadlineSeconds?: number; minReadySeconds?: number; priority?: number;
  strategy: { type: string; rollingUpdate?: { maxSurge: number | string; maxUnavailable: number | string } };
  type?: string; clusterIP: string; ports: Port[]; taints?: Taint[]; unschedulable?: boolean;
}
export interface Status { phase?: string; qosClass?: string; nominatedNodeName?: string; reason?: string; message?: string; podIP?: string; replicas?: number; updatedReplicas?: number; readyReplicas?: number; availableReplicas?: number; addresses?: { address: string; type: string }[]; capacity?: Obj; allocatable?: Obj; conditions?: Condition[]; nodeInfo?: Record<string, string> }
export interface Condition { type: string; status: string; reason?: string; message?: string; lastTransitionTime?: string; lastHeartbeatTime?: string }
export interface Thing { apiVersion: string; kind: string; metadata: Meta; spec: Spec; status: Status; data?: Record<string, string>; stringData?: Record<string, Value>; type?: string; run?: Run;
  // What a controller keeps of its object to itself (when it last got on, the sizes it thought of), not shown.
  aside?: Record<string, Value> }
// What the kubelet knows of a pod, not shown: each container's present state and its log.
// `ready`: since when all of it is ready. `init`: the boxes of its init containers, sidecars among them; `up`: these are through, the others may start.
// `why`, `asked`: what kept it from a node, and when that was told.
// `dns`: the name servers that the kubelet gave it, where these are not the usual one.
interface Run { dns?: string[]; lost?: true; gone?: number; ready?: number; init?: Box[]; up?: true; containers: Box[]; pulling?: number; why?: string; asked?: number; told: Record<string, true>;
  // The files of its own volumes (./files.ts), by the volume's name; `stale`: since when what they are made of has been changed; `fixed`: that is immutable.
  volumes?: Record<string, { tree: Tree; stale?: number; fixed?: true }> }
// `typed`: what a debug container was begun with (./access.ts). `started`: past its startup probe. `dying`: it was told to end, and will with this status. `env`: the variables it started with. `procs`: how
// far its command is (./pod-shell.ts runs it as time passes), `shell`, `part` and `partErr`: what it runs in, and a line begun in the log (`err` there: it came by standard error); `code`: how it ended. `layer`: the files
// of its image and what it has written over them, `kept`: what is laid in by subPath and no longer changes (./files.ts). `busy`: when it last asked something of an address, for who works for that (./autoscale.ts).
export interface Box { layer?: Tree; kept?: Record<string, Tree>; procs?: Proc[]; typed?: string[]; shell?: string; part?: string; partErr?: string; code?: number; started?: boolean; dying?: { exit: number; reason?: string }; env?: [string, string][]; busy?: Record<string, number>; probes?: Partial<Record<'startup' | 'liveness' | 'readiness', { next: number; good: number; bad: number }>>; state: 'waiting' | 'running' | 'terminated'; reason?: string; message?: string; since: number; until?: number; exit?: number; restarts: number; spared?: number; ready: boolean; last?: { exit: number; reason: string; from: number; to: number }; log: { at: number; text: string; err?: true }[]; old: { at: number; text: string; err?: true }[] }
export interface Happening { at: number; first: number; count: number; type: 'Normal' | 'Warning'; reason: string; object: string; namespace: string; from: string; message: string }
export interface Cluster { at: number; things: Thing[]; events: Happening[]; made: number; ip: Record<string, number>; service: number; pulled: Record<string, true>;
  // How the computers behind the nodes stand (./health.ts), by the node's name; nothing: all is well. And the parts of the control plane that do not run, with why.
  health: Record<string, Health>; down: Partial<Record<Part, string>>;
  // The files that outlive a pod: the disks of the nodes and what stands behind the volumes (./files.ts).
  disks?: Record<string, Tree>;
  // The pods that a node's kubelet makes of the files in its manifests directory (./static.ts), and which of etcd's stores the objects are from (./etcd.ts).
  // `version`: what the API server that ran last is (VERSION when left out).
  // `dns`: the name servers a node's kubelet gives to its pods, where its settings have others than the usual one.
  dns?: Record<string, string[]>; statics?: Record<string, Static[]>; version?: string; store?: string; stores?: Record<string, { things: string; at: number; revision: number }> }
export type Part = 'etcd' | 'kube-apiserver' | 'kube-controller-manager' | 'kube-scheduler';
// `silent`: since when its kubelet has posted nothing (stopped, or it cannot reach the API server). `why`: what the kubelet itself holds against being Ready, by
// who says so (`net`, `runtime`). `pressure`: what it is short of. What follows from them (conditions, taints, events) is worked out in ./health.ts.
// `evicted`: when a pod was last put out for that. `wiped`: `kubeadm reset` took everything off its computer.
// `eased`: since when there is enough again of what it still says to be short of, and `settle` for how long it goes on saying so (evictionPressureTransitionPeriod).
// `cut`: it is silent because it cannot reach the API server, and minds what it has all the same.
export interface Health { cut?: true; wiped?: true; evicted?: number; eased?: Partial<Record<Pressure, number>>; settle?: number; silent?: number; why?: Record<string, string>; pressure?: Pressure[] }
export type Pressure = 'DiskPressure' | 'MemoryPressure' | 'PIDPressure';
// Whether the kubelet of a node does nothing for its pods now: what runs there goes on, nothing is started or taken away.
export const idle = (k: Cluster, node: string) => { const h = k.health[node]; return h !== undefined && (h.silent !== undefined || h.why?.runtime !== undefined); };
// Whether it does not even mind the containers that it has: one that only cannot reach the API server does.
export const still = (k: Cluster, node: string) => { const h = k.health[node]; return h !== undefined && ((h.silent !== undefined && !h.cut) || h.why?.runtime !== undefined); };
export const apiDown = (k: Cluster) => k.down['kube-apiserver'] !== undefined || k.down.etcd !== undefined;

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
// The same for what the kubelets do, which goes on when the control plane does not.
export const KUBELETS: ((k: Cluster) => boolean | void)[] = [];
// Why a pod may not be put on a node, in the scheduler's words ("Insufficient cpu"), or null. And how well it would stand there (less is better).
export const FILTERS: ((k: Cluster, pod: Thing, node: Thing) => string | null)[] = [];
export const SCORES: ((k: Cluster, pod: Thing, node: Thing) => number)[] = [];
// Why a pod on its node cannot start its containers yet (a volume that is not there): the event's reason and words, or null.
// `from`: who tells it (the kubelet when left out). `quiet`: it only takes a while, and is no event.
export const HOLDS: ((k: Cluster, pod: Thing) => { reason: string; message: string; from?: string; quiet?: true } | null)[] = [];
// Why a pod can be put on no node at all, whichever it is ('persistentvolumeclaim "data" not found'), or null. And what has to be done for it before it is put on
// the one chosen (a volume made there): true when it is.
export const STOPS: ((k: Cluster, pod: Thing) => string | null)[] = [];
export const PREBIND: ((k: Cluster, pod: Thing, node: Thing) => boolean)[] = [];
// Objects that a new cluster has from the start; `born`: when it was made.
export const BOOT: ((k: Cluster, born: number) => void)[] = [];
// Kept in step with the cluster whenever something looks at it: what this module knows of the kinds it has added itself (./custom.ts).
export const SYNC: ((k: Cluster) => void)[] = [];
// Why the API server refuses a pod that a controller wants to make ('pods "web-x" is forbidden: …'), or null. `fill` in what admission adds.
export const REFUSALS: ((k: Cluster, pod: Thing) => string | null)[] = [];
// Why the kubelet cannot make a container out of its settings (CreateContainerConfigError), or null. And how one ends at once that its limits keep from working.
export const MISFITS: ((k: Cluster, pod: Thing, c: Container) => string | null)[] = [];
// (`lasts` in milliseconds, at once when left out; undefined: it runs for good.)
export const FAILURES: ((k: Cluster, pod: Thing, c: Container) => { lasts?: number; exit: number; says: string[]; missing?: string } | null)[] = [];
// Whether a program that only stands there would say that it is not ready, without a probe in its spec that says so.
export const UNREADY: ((k: Cluster, pod: Thing, c: Container) => boolean)[] = [];
const unready = (k: Cluster, pod: Thing, c: Container) => UNREADY.some(ask => ask(k, pod, c));
// Whether a pod may speak to another (network policies). `from`: null when it comes from outside the cluster.
// `to`: null for an address outside of it. `how`: the address it comes from as the other side sees it, the one it asked for, and TCP or UDP.
export const BARRIERS: ((k: Cluster, from: Thing | null, to: Thing | null, port: number, how: { source: string; target: string; protocol: string }) => boolean)[] = [];
export const apiVersion = (k: Kind) => k.group ? `${k.group}/${k.version}` : k.version;
export const findKind = (word: string) => { const w = word.toLowerCase().split('.')[0]; return KINDS.find(k => k.plural === w || k.kind.toLowerCase() === w || k.short.includes(w)); };

// The images there are to pull. `serve`: the port it answers on, and with what; `exits`: it ends at once when nothing is asked of it.
// `user`: who it runs as when nothing is said (root when left out).
// `root`: where it takes its pages from, when they are put there. `answer`: the status it gives for a path (200 for all when left out).
export interface Image { user?: number | string; tags: RegExp; root?: string; serve?: { port: number; page: (pod: Thing, tag: string) => string; answer?: (path: string, how: { env: (name: string) => string | undefined; up: number; tag: string }) => number }; exits?: true; log?: (tag: string) => string[] }
const NGINX = '<!DOCTYPE html>\n<html>\n<head>\n<title>Welcome to nginx!</title>\n</head>\n<body>\n<h1>Welcome to nginx!</h1>\n</body>\n</html>\n';
export const IMAGES: Record<string, Image> = {
  nginx: { tags: /^(latest|alpine|stable|1\.(2[0-9])(\.\d+)?(-alpine)?)$/, serve: { port: 80, page: () => NGINX }, log: tag => ['/docker-entrypoint.sh: Configuration complete; ready for start up', `nginx/${/^1\.\d+$/.test(tag) ? `${tag}.0` : /^1/.test(tag) ? tag : '1.29.0'}`, 'start worker processes'] },
  httpd: { tags: /^(latest|alpine|2\.4(\.\d+)?)$/, serve: { port: 80, page: () => '<html><body><h1>It works!</h1></body></html>\n' }, log: () => ["AH00094: Command line: 'httpd -D FOREGROUND'"] },
  redis: { tags: /^(latest|alpine|[678](\.\d+)*)$/, serve: { port: 6379, page: () => '' }, log: () => ['Ready to accept connections tcp'] },
  busybox: { tags: /^(latest|1\.3\d(\.\d+)?)$/, exits: true },
  // Made up for the lessons: says which pod answered, and its version.
  // It answers `/`, `/healthz` (is it well) and `/readyz` (may it have visitors); all else is 404. Made to misbehave by its version (2.1 is never ready, 3.1 falls
  // ill after 20 seconds) or by variables: START_DELAY (seconds before it listens), HEALTHY_FOR (seconds it stays well), READY=false.
  'registry.example.com/hello': { user: 1000, tags: /^([123]\.0|2\.1|3\.1)$/, serve: { port: 8080, page: (pod, tag) => `hello ${tag} from ${pod.metadata.name}\n`, answer: (path, { env, up, tag }) => path === '/' ? 200 : path === '/healthz' ? up > Number(env('HEALTHY_FOR') ?? (tag === '3.1' ? 20 : Infinity)) ? 500 : 200 : path === '/readyz' ? tag === '2.1' || env('READY') === 'false' ? 503 : 200 : 404 }, log: tag => [`hello ${tag} listening on :8080`] },
};
const splitImage = (image: string) => { const m = /^(.*?)(?::([^/:]+))?$/.exec(image)!; return { name: m[1].replace(/^(docker\.io\/)?(library\/)?/, ''), tag: m[2] ?? 'latest' }; };
// The world that is being looked at: images that were pushed to its registry count too (./build.ts).
let here: Machine['world'] | undefined;
export const pushedOf = (image: string): Pushed | undefined => pushedIn(here, taggedOf(image));
// The image by its tag, where a pod names it by its digest.
export const taggedOf = (image: string) => image.includes('@') ? tagged(here, image) : image;
export const imageOf = (image: string): { image: Image; tag: string } | null => {
  const { name, tag } = splitImage(taggedOf(image)), found = IMAGES[name];
  if (found?.tags.test(tag)) return { image: found, tag };
  const pushed = pushedOf(image);
  if (!pushed) return null;
  const { app, base, user } = pushed, under = IMAGES[splitImage(base).name], usual = !!under?.serve && usualWords(base) === [...pushed.words.entry, ...pushed.words.cmd].join(' ');
  return { image: { tags: /./, ...(user && { user: /^\d+$/.test(user) ? Number(user) : user }), ...(usual ? { serve: under.serve, log: under.log } : app?.port ? { serve: { port: app.port, page: () => app.says } } : {}) }, tag };
};
const usualWords = (base: string) => ({ nginx: '/docker-entrypoint.sh nginx -g daemon off;', httpd: 'httpd-foreground' })[splitImage(base).name];
export const fullImage = (image: string) => { const [, digest] = image.split('@'), { name, tag } = splitImage(digest ? image.replace(/(:[^/:@]+)?@.*$/, '') : image); return `${/^[^/]+\.[^/]+\//.test(name) ? '' : name.includes('/') ? 'docker.io/' : 'docker.io/library/'}${name}${digest ? `@${digest}` : `:${tag}`}`; };

const NODES = [['cp01', '192.168.1.30', true], ['node01', '192.168.1.31', false], ['node02', '192.168.1.32', false]] as const;
export const TAINT = 'node-role.kubernetes.io/control-plane';
export const CPU = 2000, MEMORY = 4096;

export const iso = (at: number) => new Date(at).toISOString().replace(/\.\d+Z$/, 'Z');
const hex = (k: Cluster) => (Math.imul(++k.made + 77, 2654435761) >>> 0).toString(16).padStart(8, '0');
const LETTERS = 'bcdfghjklmnpqrstvwxz2456789';
export const suffix = (k: Cluster, length: number) => { let n = parseInt(hex(k), 16), out = ''; while (out.length < length) { out += LETTERS[n % 27]; n = Math.floor(n / 27) || (n * 31 + 7919); } return out; };
// The same for the same content, in whatever order it was written.
const ordered = (value: unknown): unknown => Array.isArray(value) ? value.map(ordered) : value && typeof value === 'object' ? Object.fromEntries(Object.entries(value).filter(([, one]) => one !== null && one !== undefined).sort(([a], [b]) => a < b ? -1 : 1).map(([key, one]) => [key, ordered(one)])) : value;
export const hashOf = (value: unknown) => { let h = 2166136261; for (const c of JSON.stringify(ordered(value))) h = Math.imul(h ^ c.charCodeAt(0), 16777619); let n = h >>> 0, out = ''; while (out.length < 9) { out += LETTERS[n % 27]; n = Math.floor(n / 27) || (h >>> 3) + out.length * 7907; } return out; };

// The conditions of a node that is well, as ./health.ts writes them.
const well = (at: number): Condition[] => ([['MemoryPressure', 'False', 'KubeletHasSufficientMemory', 'kubelet has sufficient memory available'], ['DiskPressure', 'False', 'KubeletHasNoDiskPressure', 'kubelet has no disk pressure'], ['PIDPressure', 'False', 'KubeletHasSufficientPID', 'kubelet has sufficient PID available'], ['Ready', 'True', 'KubeletReady', 'kubelet is posting ready status']])
  .map(([type, status, reason, message]) => ({ type, status, reason, message, lastHeartbeatTime: iso(at), lastTransitionTime: iso(at) }));
// A node as its kubelet makes it known.
const nodeThing = (name: string, control: boolean, born: number, version = VERSION) => ({ apiVersion: 'v1', kind: 'Node', metadata: { name, labels: { 'kubernetes.io/arch': 'amd64', 'kubernetes.io/hostname': name, 'kubernetes.io/os': 'linux', ...(control && { [TAINT]: '' }) } }, spec: control ? { taints: [{ effect: 'NoSchedule', key: TAINT }] } : {},
  status: { addresses: [{ address: NODES.find(n => n[0] === name)![1], type: 'InternalIP' }, { address: name, type: 'Hostname' }], capacity: { cpu: '2', memory: '4Gi', pods: '110' }, allocatable: { cpu: '2', memory: '4Gi', pods: '110' }, conditions: well(born), nodeInfo: { kubeletVersion: version, containerRuntimeVersion: 'containerd://2.2.1', osImage: 'Ubuntu 24.04.5 LTS', kernelVersion: '6.8.0-90-generic' } } });
export function addNode(k: Cluster, name: string, control = false, version?: string): Thing { k.ip[name] ??= 1; return add(k, nodeThing(name, control, k.at, version)); }
// `born`: when it was made (12 days ago when left out); `only`: the one node it has yet (`kubeadm init`); `version`: another than VERSION.
export function makeCluster(m: Machine, { born = m.now() - 12 * 86_400_000, only, version }: { born?: number; only?: string; version?: string } = {}) {
  const k: Cluster = { at: m.now(), things: [], events: [], made: 0, ip: { cp01: 3, node01: 1, node02: 1 }, service: 11, pulled: {}, health: {}, down: {}, ...(version && { version }) };
  m.parts.set('kube', k);
  for (const name of ['default', 'kube-node-lease', 'kube-public', 'kube-system']) add(k, { apiVersion: 'v1', kind: 'Namespace', metadata: { name } }, born);
  for (const [name, , control] of NODES) if (!only || name === only) add(k, nodeThing(name, control, born, version), born);
  add(k, { apiVersion: 'v1', kind: 'Service', metadata: { name: 'kubernetes', namespace: 'default', labels: { component: 'apiserver', provider: 'kubernetes' } }, spec: { type: 'ClusterIP', clusterIP: '10.96.0.1', ports: [{ name: 'https', port: 443, protocol: 'TCP', targetPort: 6443 }] } }, born);
  add(k, { apiVersion: 'v1', kind: 'Service', metadata: { name: 'kube-dns', namespace: 'kube-system', labels: { 'k8s-app': 'kube-dns' } }, spec: { type: 'ClusterIP', clusterIP: '10.96.0.10', selector: { 'k8s-app': 'kube-dns' } as unknown as Selector, ports: [{ name: 'dns', port: 53, protocol: 'UDP', targetPort: 53 }] } }, born);
  for (const [name, node, labels] of [['coredns-5d78c9869d-7xk2m', 'node01', { 'k8s-app': 'kube-dns' }], ['coredns-5d78c9869d-q4zt9', 'node02', { 'k8s-app': 'kube-dns' }], ['etcd-cp01', 'cp01', { component: 'etcd' }], ['kube-apiserver-cp01', 'cp01', { component: 'kube-apiserver' }], ['kube-controller-manager-cp01', 'cp01', { component: 'kube-controller-manager' }], ['kube-proxy-4bd6n', 'cp01', { 'k8s-app': 'kube-proxy' }], ['kube-proxy-h9w5s', 'node01', { 'k8s-app': 'kube-proxy' }], ['kube-proxy-vl8jc', 'node02', { 'k8s-app': 'kube-proxy' }], ['kube-scheduler-cp01', 'cp01', { component: 'kube-scheduler' }]] as [string, string, Record<string, string>][]) {
    if (only && node !== only) continue;
    const host = !name.startsWith('coredns');
    const pod = add(k, { apiVersion: 'v1', kind: 'Pod', metadata: { name, namespace: 'kube-system', labels }, spec: { nodeName: node, containers: [{ name: name.replace(/-(cp01|\w{5}|\w{10}-\w{5})$/, ''), image: `registry.k8s.io/${name.replace(/-(cp01|\w{5}|\w{10}-\w{5})$/, '')}:${name.startsWith('coredns') ? 'v1.12.4' : name.startsWith('etcd') ? '3.7.0-0' : version ?? VERSION}` }], restartPolicy: 'Always' } }, born);
    pod.run = { containers: [{ state: 'running', since: born, restarts: 0, ready: true, log: [], old: [] }], told: {} };
    pod.status = { phase: 'Running', podIP: host ? NODES.find(n => n[0] === node)![1] : ipOn(k, node) };
  }
  for (const boot of BOOT) boot(k, born);
  return k;
}
// One cluster, whichever computer asks: kept on the one it was raised for, and seen from its nodes too (./nodes.ts).
export const keeper = (m: Machine): Machine | undefined => m.parts.has('kube') ? m : m.parts.has('kube-node') ? m.world.machines.find(other => other.parts.has('kube')) : undefined;
// The world a cluster is in, for what looks at the computers of its nodes (the host's files in ./files.ts). Found anew each time, and not part of the cluster.
export const WORLDS = new WeakMap<Cluster, Machine['world']>();
export const cluster = (m: Machine): Cluster | undefined => { const at = keeper(m), k = at?.parts.get('kube') as Cluster | undefined; if (k) { here = at!.world; WORLDS.set(k, here); for (const sync of SYNC) sync(k); advance(k, at!.now()); } return k; };

type Draft = Pick<Thing, 'apiVersion' | 'kind'> & { metadata: Partial<Meta> & { name: string }; spec?: Partial<Spec>; status?: Status };
export function add(k: Cluster, draft: Draft, at = k.at): Thing {
  const thing = draft as Thing;
  thing.metadata.uid = `${hex(k)}-4c1f-4f0e-9d3a-${hex(k)}0b1c`; thing.metadata.creationTimestamp = iso(at);
  k.things.push(thing);
  return thing;
}
export const find = (k: Cluster, name: string, id: string, namespace?: string) => k.things.find(t => t.kind === name && t.metadata.name === id && (namespace === undefined || t.metadata.namespace === undefined || t.metadata.namespace === namespace));
export const all = (k: Cluster, name: string, namespace?: string) => k.things.filter(t => t.kind === name && (namespace === undefined || t.metadata.namespace === undefined || t.metadata.namespace === namespace));
export const owned = (k: Cluster, owner: Thing, name: string) => k.things.filter(t => t.kind === name && t.metadata.ownerReferences?.[0]?.uid === owner.metadata.uid);
export const matches = (labels: Record<string, string> | undefined, selector: Record<string, string> | undefined) => !!selector && Object.entries(selector).every(([key, value]) => labels?.[key] === String(value));

export function tell(k: Cluster, about: Thing, reason: string, message: string, from: string, type: Happening['type'] = 'Normal') {
  const object = `${about.kind.toLowerCase()}/${about.metadata.name}`, namespace = about.metadata.namespace ?? 'default';
  const had = k.events.find(e => e.object === object && e.namespace === namespace && e.reason === reason && e.message === message);
  if (had) { had.count++; had.at = k.at; } else k.events.push({ at: k.at, first: k.at, count: 1, type, reason, object, namespace, from, message });
}
// How long the preStop hook of a container holds its end back: a sleep in it.
const beforeEnd = (c: Container) => { const hook = (c as unknown as { lifecycle?: { preStop?: { exec?: { command: string[] }; sleep?: { seconds: number } } } }).lifecycle?.preStop; return 1000 * (hook?.sleep?.seconds ?? Number(/sleep (\d+)/.exec(hook?.exec?.command.join(' ') ?? '')?.[1] ?? 0)); };
export function drop(k: Cluster, thing: Thing) {
  // What stands here for a static pod is only its mirror: the kubelet puts up a new one at once, and its containers go on.
  if (thing.metadata.annotations?.['kubernetes.io/config.mirror']) { k.things = k.things.map(t => t === thing ? { ...thing, metadata: { ...thing.metadata, uid: `${hex(k)}-4c1f-4f0e-9d3a-${hex(k)}0b1c`, creationTimestamp: iso(k.at) } } : t); return; }
  if (thing.kind === 'Pod' && thing.status?.phase !== 'Succeeded' && thing.status?.phase !== 'Failed' && thing.run && thing.spec.nodeName) {
    if (thing.metadata.deletionTimestamp) return;
    // A server ends when asked to; a shell that only sleeps does not hear, and is killed when the time is up.
    const grace = (thing.spec.terminationGracePeriodSeconds ?? 30) * 1000, first = Math.max(0, ...thing.spec.containers.map(beforeEnd));
    thing.run.gone = k.at + (thing.run.containers.some(box => box.state === 'running' && deaf(box)) ? grace : Math.min(grace, first + 1000));
    thing.metadata.deletionTimestamp = iso(k.at + grace);
    for (const [i, c] of thing.spec.containers.entries()) if (thing.run.containers[i]?.state !== 'terminated') if (!idle(k, thing.spec.nodeName)) tell(k, thing, 'Killing', `Stopping container ${c.name}`, 'kubelet');
    return;
  }
  // It stays, being deleted, until whoever put a finalizer on it takes that off.
  if (thing.metadata.finalizers?.length) { thing.metadata.deletionTimestamp ??= iso(k.at); return; }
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
  here = WORLDS.get(k) ?? here;
  const before = JSON.stringify([k.things.length, k.events.length]);
  let moved = false;
  for (const run of KUBELETS) moved = run(k) || moved;
  const api = !apiDown(k), managed = api && k.down['kube-controller-manager'] === undefined, scheduled = api && k.down['kube-scheduler'] === undefined;
  if (managed) {
    for (const run of CONTROLLERS) moved = run(k) || moved;
    for (const d of all(k, 'Deployment')) deployment(k, d);
    for (const rs of all(k, 'ReplicaSet')) replicaSet(k, rs);
  }
  // Those of the highest priority are found a place first.
  if (scheduled) for (const pod of all(k, 'Pod').filter(p => !p.spec.nodeName).sort((a, b) => (b.spec.priority ?? 0) - (a.spec.priority ?? 0))) if (!pod.metadata.deletionTimestamp && (pod.spec.schedulerName ?? 'default-scheduler') === 'default-scheduler') schedule(k, pod);
  for (const pod of all(k, 'Pod')) { pod.status ??= { phase: 'Pending' }; pod.status.qosClass ??= qosOf(pod); if (pod.spec.nodeName) moved = kubelet(k, pod) || moved; }
  // Events are kept for an hour.
  if (k.events.length > 300) k.events = k.events.filter(e => e.at > k.at - 3_600_000);
  return moved || before !== JSON.stringify([k.things.length, k.events.length]);
}

export const own = (owner: Thing) => [{ apiVersion: owner.apiVersion, kind: owner.kind, name: owner.metadata.name, uid: owner.metadata.uid, controller: true }];
export const revision = (t: Thing) => Number(t.metadata.annotations?.['deployment.kubernetes.io/revision'] ?? 0);
export const isReady = (pod: Thing) => pod.status?.phase === 'Running' && !pod.metadata.deletionTimestamp && !pod.run?.lost && !!pod.run?.containers.every(c => c.ready);
// Ready, and for as long as the owner asks (minReadySeconds).
export const available = (k: Cluster, pod: Thing, after = 0) => isReady(pod) && (!after || k.at - (pod.run?.ready ?? k.at) >= after * 1000);
export const share = (value: Value, of: number, up: boolean) => typeof value === 'string' && value.endsWith('%') ? (up ? Math.ceil : Math.floor)(of * parseInt(value) / 100) : Number(value);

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
  // A reason written down afterwards (kubectl annotate) goes to the present revision.
  const cause = d.metadata.annotations?.['kubernetes.io/change-cause'];
  if (now && cause && now.metadata.annotations?.['kubernetes.io/change-cause'] !== cause) now.metadata.annotations = { ...now.metadata.annotations, 'kubernetes.io/change-cause': cause };
  const { rollingUpdate } = d.spec.strategy, wait = d.spec.minReadySeconds ?? 0, surge = rollingUpdate ? share(rollingUpdate.maxSurge, want, true) : 0, less = rollingUpdate ? share(rollingUpdate.maxUnavailable, want, false) : want, missing = surge || less ? less : 1;
  // Paused with a new template: the number still follows, on the pods that are there.
  if (!now && sets.length) { const last = sets.reduce((a, b) => revision(b) > revision(a) ? b : a); if (last.spec.replicas !== want && sets.every(rs => rs === last || !rs.spec.replicas)) { tell(k, d, 'ScalingReplicaSet', `Scaled ${want > last.spec.replicas ? 'up' : 'down'} replica set ${last.metadata.name} from ${last.spec.replicas} to ${want}`, 'deployment-controller'); last.spec.replicas = want; } }
  const old = sets.filter(rs => rs !== now), sum = (list: Thing[]) => list.reduce((n, rs) => n + rs.spec.replicas, 0), readyIn = (rs: Thing) => owned(k, rs, 'Pod').filter(p => available(k, p, wait)).length;
  const set = (rs: Thing, to: number) => { if (rs.spec.replicas === to) return; tell(k, d, 'ScalingReplicaSet', `Scaled ${to > rs.spec.replicas ? 'up' : 'down'} replica set ${rs.metadata.name} from ${rs.spec.replicas} to ${to}`, 'deployment-controller'); rs.spec.replicas = to; };
  if (now) {
    // Recreate: the new ones only when the last of the old is gone, the ones that are going included.
    if (!rollingUpdate) { for (const rs of old) set(rs, 0); if (!old.some(rs => owned(k, rs, 'Pod').length)) set(now, want); }
    else if (!sum(old)) set(now, want);
    else {
      if (now.spec.replicas > want) set(now, want); else set(now, Math.min(want, now.spec.replicas + Math.max(0, want + surge - sum(sets))));
      // Those of the old that are not ready go first; then as many as the new ones make up for.
      let spare = sum(sets) - (want - missing) - (now.spec.replicas - readyIn(now));
      for (const rs of old) { const idle = Math.min(spare, rs.spec.replicas - readyIn(rs)); if (idle > 0) { set(rs, rs.spec.replicas - idle); spare -= idle; } }
      spare = Math.min(spare, sets.reduce((n, rs) => n + readyIn(rs), 0) - (want - missing));
      for (const rs of old) { const by = Math.min(Math.max(0, spare), rs.spec.replicas); if (by) { set(rs, rs.spec.replicas - by); spare -= by; } }
    }
  }
  const live = sets.flatMap(rs => owned(k, rs, 'Pod')).filter(alive), ready = live.filter(isReady).length, there = live.filter(p => available(k, p, wait)).length, updated = now ? owned(k, now, 'Pod').filter(alive).length : 0, done = !!now && updated === want && live.length === updated && there >= want;
  d.status = { ...d.status, replicas: live.length, updatedReplicas: updated, readyReplicas: ready, availableReplicas: there };
  // How it gets on: nothing new for progressDeadlineSeconds, and the rollout counts as failed (it goes on trying all the same).
  const aside = d.aside ??= {}, at = `${now?.metadata.name} ${updated} ${ready} ${there} ${live.length}`;
  if (aside.at !== at || d.spec.paused) { aside.at = at; aside.since = k.at; }
  if (done) aside.done = now!.metadata.name; else if (aside.done !== now?.metadata.name) delete aside.done;
  const late = !!now && !aside.done && k.at - Number(aside.since) >= (d.spec.progressDeadlineSeconds ?? 600) * 1000, enough = there >= want - missing, refused = k.events.find(e => e.reason === 'FailedCreate' && now && e.object === `replicaset/${now.metadata.name}` && e.namespace === d.metadata.namespace && updated < now.spec.replicas);
  setConditions(k, d, [
    enough ? { type: 'Available', status: 'True', reason: 'MinimumReplicasAvailable', message: 'Deployment has minimum availability.' } : { type: 'Available', status: 'False', reason: 'MinimumReplicasUnavailable', message: 'Deployment does not have minimum availability.' },
    ...(refused ? [{ type: 'ReplicaFailure', status: 'True', reason: 'FailedCreate', message: refused.message.replace(/^Error creating: /, '') }] : []),
    d.spec.paused ? { type: 'Progressing', status: 'Unknown', reason: 'DeploymentPaused', message: 'Deployment is paused' } : aside.done ? { type: 'Progressing', status: 'True', reason: 'NewReplicaSetAvailable', message: `ReplicaSet "${now!.metadata.name}" has successfully progressed.` } : late ? { type: 'Progressing', status: 'False', reason: 'ProgressDeadlineExceeded', message: `ReplicaSet "${now!.metadata.name}" has timed out progressing.` } : { type: 'Progressing', status: 'True', reason: 'ReplicaSetUpdated', message: `ReplicaSet "${now?.metadata.name}" is progressing.` },
  ]);
  if (done) { const spent = old.filter(rs => !rs.spec.replicas && !owned(k, rs, 'Pod').length).sort((a, b) => revision(b) - revision(a)); for (const rs of spent.slice(d.spec.revisionHistoryLimit ?? 10)) remove(k, rs); }
}
export const alive = (pod: Thing) => !pod.metadata.deletionTimestamp && pod.status?.phase !== 'Succeeded' && pod.status?.phase !== 'Failed';
// Writes the conditions of an object; the time stays with those that are as they were.
export function setConditions(k: Cluster, t: Thing, list: Condition[]) { const had = t.status.conditions ?? []; t.status.conditions = list.map(c => { const old = had.find(o => o.type === c.type); return { ...c, lastTransitionTime: old?.status === c.status ? old.lastTransitionTime : iso(k.at) }; }); }
// Whether the API server lets a pod in that a controller has just added; one that it does not is taken out again, with an event on its owner.
export function admitted(k: Cluster, owner: Thing, pod: Thing, from: string): boolean {
  const why = REFUSALS.map(ask => ask(k, pod)).find(Boolean);
  if (!why) return true;
  k.things = k.things.filter(t => t !== pod);
  const object = `${owner.kind.toLowerCase()}/${owner.metadata.name}`, had = k.events.filter(e => e.reason === 'FailedCreate' && e.object === object && e.namespace === owner.metadata.namespace), last = had.at(-1);
  if (!last || k.at >= last.at + 1000 * Math.min(300, 2 ** had.length)) tell(k, owner, 'FailedCreate', `Error creating: ${why}`, from, 'Warning');
  return false;
}
function replicaSet(k: Cluster, rs: Thing) {
  const mine = owned(k, rs, 'Pod').filter(alive);
  // A pod with the right labels and no owner is taken in; one whose labels no longer fit is let go.
  for (const p of mine) if (!matches(p.metadata.labels, rs.spec.selector.matchLabels)) { delete p.metadata.ownerReferences; mine.splice(mine.indexOf(p), 1); }
  for (const p of all(k, 'Pod', rs.metadata.namespace)) if (!p.metadata.ownerReferences && alive(p) && matches(p.metadata.labels, rs.spec.selector.matchLabels)) { p.metadata.ownerReferences = own(rs); mine.push(p); }
  for (let n = mine.length; n < rs.spec.replicas; n++) {
    const base = rs.metadata.name, pod = add(k, { apiVersion: 'v1', kind: 'Pod', metadata: { name: `${base}-${suffix(k, 5)}`, namespace: rs.metadata.namespace, labels: { ...rs.spec.template.metadata?.labels }, ...(rs.spec.template.metadata?.annotations && { annotations: { ...rs.spec.template.metadata.annotations } }), ownerReferences: own(rs) }, spec: structuredClone(rs.spec.template.spec) });
    if (!admitted(k, rs, pod, 'replicaset-controller')) break;
    tell(k, rs, 'SuccessfulCreate', `Created pod: ${pod.metadata.name}`, 'replicaset-controller');
  }
  if (mine.length > rs.spec.replicas) {
    const order = [...mine].sort((a, b) => Number(isReady(a)) - Number(isReady(b)) || b.metadata.creationTimestamp.localeCompare(a.metadata.creationTimestamp));
    for (const pod of order.slice(0, mine.length - rs.spec.replicas)) { tell(k, rs, 'SuccessfulDelete', `Deleted pod: ${pod.metadata.name}`, 'replicaset-controller'); drop(k, pod); }
  }
  const left = owned(k, rs, 'Pod').filter(alive);
  rs.status = { replicas: left.length, readyReplicas: left.filter(isReady).length };
}

// Millicores and MiB.
export const cpuOf = (v: Value | undefined) => v === undefined || v === null ? 0 : typeof v === 'string' && v.endsWith('m') ? parseFloat(v) : amountOf(v) * 1000 || 0;
export const memoryOf = (v: Value | undefined) => v === undefined || v === null ? 0 : amountOf(v) / 1048576 || 0;
// What a pod asks for: its containers and sidecars together, or the most that an init container asks for with the sidecars before it, if that is more.
export const asks = (pod: Thing) => ({ cpu: sumOf(pod, 'cpu', 'requests'), memory: sumOf(pod, 'memory', 'requests') });
export function sumOf(pod: Thing, what: string, side: 'requests' | 'limits'): number {
  const one = (c: Container) => (what === 'cpu' ? cpuOf : memoryOf)(c.resources?.[side]?.[what] ?? c.resources?.limits?.[what]);
  let sides = 0, most = 0;
  for (const c of pod.spec.initContainers ?? []) if (c.restartPolicy === 'Always') most = Math.max(most, sides += one(c)); else most = Math.max(most, sides + one(c));
  return Math.max(most, sides + pod.spec.containers.reduce((n: number, c) => n + one(c), 0));
}
// What a node has too little of for a pod, beside those on it (`without`: those that would go).
export const livesOn = (k: Cluster, node: string) => k.things.filter(t => t.kind === 'Pod' && t.spec.nodeName === node && !['Succeeded', 'Failed'].includes(t.status?.phase ?? ''));
export function lacks(k: Cluster, pod: Thing, node: string, without: Thing[] = []): ('cpu' | 'memory')[] {
  const need = asks(pod), here = livesOn(k, node).filter(t => t !== pod && !without.includes(t)).map(asks);
  return (['cpu', 'memory'] as const).filter(what => need[what] && here.reduce((n, a) => n + a[what], 0) + need[what] > (what === 'cpu' ? CPU : MEMORY));
}
export const tolerates = (tolerations: Taint[] | undefined, t: Taint) => (tolerations ?? []).some(o => (!o.key || o.key === t.key) && (!o.effect || o.effect === t.effect) && (o.operator === 'Exists' || String(o.value ?? '') === String(t.value ?? '')));
const CORDONED: Taint = { key: 'node.kubernetes.io/unschedulable', effect: 'NoSchedule' };
// Why a pod may not be put on a node, in the scheduler's words; none: it may.
export function obstacles(k: Cluster, pod: Thing, node: Thing, without: Thing[] = []): string[] {
  if (node.spec.unschedulable && !tolerates(pod.spec.tolerations, CORDONED)) return ['node(s) were unschedulable'];
  if ((node.spec.taints ?? []).some(t => t.effect !== 'PreferNoSchedule' && t.key !== CORDONED.key && !tolerates(pod.spec.tolerations, t))) return ['node(s) had untolerated taint(s)'];
  if (pod.spec.nodeSelector && !matches(node.metadata.labels, pod.spec.nodeSelector)) return ["node(s) didn't match Pod's node affinity/selector"];
  const against = FILTERS.map(ask => ask(k, pod, node)).find(Boolean);
  if (against) return [against];
  // The room that is kept for a pod of at least its priority, for which others had to go.
  const kept = all(k, 'Pod').filter(p => p !== pod && !p.spec.nodeName && p.status?.nominatedNodeName === node.metadata.name && (p.spec.priority ?? 0) >= (pod.spec.priority ?? 0)).map(asks), need = asks(pod), here = livesOn(k, node.metadata.name).filter(t => !without.includes(t)).map(asks);
  return (['cpu', 'memory'] as const).filter(what => need[what] && [...here, ...kept].reduce((n, a) => n + a[what], 0) + need[what] > (what === 'cpu' ? CPU : MEMORY)).map(what => `Insufficient ${what}`);
}
// Makes room for a pod by sending away as few as it takes of lower priority, on the node where that costs least. The node's name.
function preempt(k: Cluster, pod: Thing, nodes: Thing[]): string | null {
  const mine = pod.spec.priority ?? 0, plans = nodes.flatMap(node => {
    if (!obstacles(k, pod, node).every(why => why.startsWith('Insufficient'))) return [];
    const lower = livesOn(k, node.metadata.name).filter(p => (p.spec.priority ?? 0) < mine).sort((a, b) => (b.spec.priority ?? 0) - (a.spec.priority ?? 0));
    if (!lower.length || obstacles(k, pod, node, lower).length) return [];
    // Those that can stay after all do, the highest first.
    let go = lower;
    for (const one of lower) { const fewer = go.filter(p => p !== one); if (!obstacles(k, pod, node, fewer).length) go = fewer; }
    return [{ node, go, top: Math.max(...go.map(p => p.spec.priority ?? 0)) }];
  });
  const [best] = plans.sort((a, b) => a.top - b.top || a.go.length - b.go.length);
  if (!best) return null;
  for (const victim of best.go) { if (victim.metadata.deletionTimestamp) continue; tell(k, victim, 'Preempted', `Preempted by pod ${pod.metadata.uid} on node ${best.node.metadata.name}`, 'default-scheduler'); drop(k, victim); }
  return best.node.metadata.name;
}
function schedule(k: Cluster, pod: Thing) {
  const nodes = all(k, 'Node'), why = new Map<string, number>(), fit: { node: Thing; load: number }[] = [], stop = STOPS.map(ask => ask(k, pod)).find(Boolean), run = pod.run ??= { containers: [], told: {} };
  if (!stop) for (const node of nodes) {
    const against = obstacles(k, pod, node);
    if (against.length) { for (const reason of against) why.set(reason, (why.get(reason) ?? 0) + 1); continue; }
    const here = livesOn(k, node.metadata.name).map(asks);
    fit.push({ node, load: here.reduce((n, a) => n + a.cpu, 0) / CPU + here.reduce((n, a) => n + a.memory, 0) / MEMORY + here.length / 1000 + SCORES.reduce((n, score) => n + score(k, pod, node), 0) });
  }
  if (!fit.length) {
    const never = (pod.spec as Spec & { preemptionPolicy?: string }).preemptionPolicy === 'Never', short = nodes.filter(node => why.size && obstacles(k, pod, node).some(reason => reason.startsWith('Insufficient'))).length, help = nodes.length - short;
    const nominated = stop || never || !short ? null : preempt(k, pod, nodes), list = stop ?? [...why].map(([reason, n]) => `${n} ${reason}`).sort().join(', ');
    const message = `0/${nodes.length} nodes are available: ${list}.${nominated ? '' : ` preemption: ${never ? 'not eligible due to preemptionPolicy=Never.' : `0/${nodes.length} nodes are available: ${[help && `${help} Preemption is not helpful for scheduling`, short && `${short} No preemption victims found for incoming pod`].filter(Boolean).join(', ')}.`}`}`;
    pod.status = { phase: 'Pending', conditions: [{ type: 'PodScheduled', status: 'False', reason: 'Unschedulable', message }], ...(nominated && { nominatedNodeName: nominated }) };
    // Told again when the reasons are others, or after five minutes.
    if ((run.why?.replace(/\. preemption.*/, '') !== message.replace(/\. preemption.*/, '') && !(run.why && nominated)) || k.at - (run.asked ?? 0) >= 300_000) { run.asked = k.at; tell(k, pod, 'FailedScheduling', message, 'default-scheduler', 'Warning'); }
    run.why = message;
    return;
  }
  const { node } = fit.sort((a, b) => a.load - b.load || a.node.metadata.name.localeCompare(b.node.metadata.name))[0];
  if (!PREBIND.map(ready => ready(k, pod, node)).every(Boolean)) { pod.status = { phase: 'Pending' }; return; }
  delete run.why;
  pod.spec.nodeName = node.metadata.name;
  pod.status = { phase: 'Pending' };
  run.told.placed = true;
  tell(k, pod, 'Scheduled', `Successfully assigned ${pod.metadata.namespace}/${pod.metadata.name} to ${node.metadata.name}`, 'default-scheduler');
}

const ipOn = (k: Cluster, node: string) => `10.244.${NODES.findIndex(n => n[0] === node)}.${++k.ip[node]}`;
// The variables of a container, or what is missing for them.
export function envOf(k: Cluster, pod: Thing, c: Container): { env: [string, string][]; missing?: string } {
  const env: [string, string][] = [], { namespace } = pod.metadata;
  const plainOf = (kindName: string, data: Record<string, string>) => Object.entries(data).map(([key, value]) => [key, kindName === 'Secret' ? dec64(value) : value] as [string, string]);
  for (const from of c.envFrom ?? []) {
    const [kindName, ref] = from.configMapRef ? ['ConfigMap', from.configMapRef] : ['Secret', from.secretRef], found = find(k, kindName, ref?.name ?? '', namespace);
    if (!found) { if (ref?.optional) continue; return { env, missing: `${kindName.toLowerCase()} "${ref?.name}" not found` }; }
    env.push(...plainOf(kindName, found.data ?? {}).map(([key, value]) => [`${from.prefix ?? ''}${key}`, value] as [string, string]));
  }
  for (const { name, value, valueFrom } of c.env ?? []) {
    if (!valueFrom) { env.push([name, String(value ?? '')]); continue; }
    if (valueFrom.fieldRef) { env.push([name, fieldText(pod, valueFrom.fieldRef.fieldPath) ?? '']); continue; }
    if (valueFrom.resourceFieldRef) { env.push([name, resourceText(pod, valueFrom.resourceFieldRef.resource, valueFrom.resourceFieldRef.containerName ?? c.name)]); continue; }
    const [kindName, ref] = valueFrom.configMapKeyRef ? ['ConfigMap', valueFrom.configMapKeyRef] : ['Secret', valueFrom.secretKeyRef], found = find(k, kindName, ref?.name ?? '', namespace), got = found && plainOf(kindName, found.data ?? {}).find(([key]) => key === ref?.key);
    if (!got) { if (ref?.optional) continue; return { env, missing: found ? `couldn't find key ${ref?.key} in ${kindName} ${namespace}/${ref?.name}` : `${kindName.toLowerCase()} "${ref?.name}" not found` }; }
    env.push([name, got[1]]);
  }
  return { env };
}
const freshBox = (k: Cluster, reason: string): Box => ({ state: 'waiting', reason, since: k.at, restarts: 0, ready: false, log: [], old: [] });
function kubelet(k: Cluster, pod: Thing): boolean {
  const run = pod.run ??= { containers: [], told: {} }, node: string = pod.spec.nodeName, inits = pod.spec.initContainers ?? [];
  if (still(k, node) || !find(k, 'Node', node)) return false;
  // Of what is new to the API server it does not hear.
  if (k.health[node]?.cut && (run.gone !== undefined || (!run.containers.length && !pod.metadata.annotations?.['kubernetes.io/config.mirror']))) return false;
  if (run.gone !== undefined) { if (k.at >= run.gone) { k.things = k.things.filter(t => t !== pod); return true; } return false; }
  if (run.told.over) return false;
  if (!run.containers.length) {
    // Put on the node past the scheduler (spec.nodeName): the kubelet itself says no when there is no room.
    const short = run.told.placed ? undefined : lacks(k, pod, node)[0];
    if (short) { run.told.over = true; pod.status = { phase: 'Failed', reason: `OutOf${short}`, message: `Pod was rejected: Node didn't have enough resource: ${short}` }; tell(k, pod, `OutOf${short}`, `Node didn't have enough resource: ${short}`, 'kubelet', 'Warning'); return true; }
    run.containers = pod.spec.containers.map(() => freshBox(k, inits.length ? 'PodInitializing' : 'ContainerCreating'));
    if (inits.length) run.init = inits.map(() => freshBox(k, 'PodInitializing'));
  }
  const held = [...run.init ?? [], ...run.containers].every(c => c.state === 'waiting' && !c.last) ? HOLDS.map(ask => ask(k, pod)).find(Boolean) : null;
  if (held) { if (!held.quiet && (k.at % 30_000 < 500 || !run.told[`held ${held.message}`])) { run.told[`held ${held.message}`] = true; tell(k, pod, held.reason, held.message, held.from ?? 'kubelet', 'Warning'); } pod.status = { ...pod.status, phase: 'Pending', conditions: conditionsOf(k, pod, false) }; return false; }
  const policy = pod.spec.restartPolicy ?? 'Always';
  let moved = false, up = true, lost = false;
  // The init containers one after the other; one with restartPolicy Always is a sidecar, which has only to have started and goes on beside the others.
  for (const [i, c] of inits.entries()) {
    const box = run.init![i], side = c.restartPolicy === 'Always', done = () => box.state === 'terminated' && !box.exit;
    if (!side && done()) continue;
    moved = tick(k, pod, c, box, `init${i}`, side ? 'Always' : policy === 'Never' ? 'Never' : 'OnFailure') || moved;
    if (!side && done()) box.ready = true;
    lost ||= !side && policy === 'Never' && box.state === 'terminated' && !!box.exit;
    if (!run.up && (side ? !box.started : !done())) { up = false; break; }
  }
  if (up) { run.up = true; pod.spec.containers.forEach((c, i) => { moved = tick(k, pod, c, run.containers[i], String(i), policy) || moved; }); }
  const boxes = run.containers, sides = (run.init ?? []).filter((_, i) => inits[i].restartPolicy === 'Always'), over = lost || boxes.every(b => b.state === 'terminated' && !again(policy, b));
  // The sidecars go when the others are through.
  if (over) { run.told.over = moved = true; for (const box of sides) if (box.state === 'running') ended(k, box, 0, k.at); }
  const phase = over ? lost || boxes.some(b => b.exit) ? 'Failed' : 'Succeeded' : run.up && boxes.some(b => b.state === 'running' || b.restarts || b.last) ? 'Running' : 'Pending', well = phase === 'Running' && [...boxes, ...sides].every(b => b.ready);
  if (well !== (run.ready !== undefined)) { if (well) run.ready = k.at; else delete run.ready; moved = true; }
  pod.status = { ...pod.status, phase, podIP: pod.status?.podIP ?? ([...run.init ?? [], ...boxes].some(b => b.state !== 'waiting' || b.reason === 'CreateContainerConfigError' || b.reason === 'ErrImagePull') ? ipFor(k, pod) : undefined) };
  pod.status.conditions = conditionsOf(k, pod, well);
  return moved;
}
function conditionsOf(k: Cluster, pod: Thing, ready: boolean): Condition[] {
  const had = pod.status.conditions ?? [], over = pod.status.phase === 'Succeeded', no = over ? { reason: 'PodCompleted' } : { reason: 'ContainersNotReady', message: `containers with unready status: [${pod.spec.containers.filter((_, i) => !pod.run?.containers[i]?.ready).map(c => c.name).join(' ')}]` };
  return ([['Initialized', !!pod.run?.up || over, { reason: 'ContainersNotInitialized' }], ['Ready', ready, no], ['ContainersReady', ready, no], ['PodScheduled', true, {}]] as [string, boolean, { reason?: string }][]).map(([type, yes, why]) => { const status = yes ? 'True' : 'False', old = had.find(c => c.type === type); return { ...(!yes && why), type, status, lastTransitionTime: old?.status === status ? old.lastTransitionTime : iso(k.at) }; });
}
// One container brought up to the present. `tag`: which it is, for what is told once. True when something moved.
function tick(k: Cluster, pod: Thing, c: Container, box: Box, tag: string, policy: string): boolean {
  const run = pod.run!, from = 'kubelet', where = `${pod.spec.nodeName} ${c.image}`;
  if (box.state === 'waiting' && box.reason !== 'CrashLoopBackOff') {
    const env = envOf(k, pod, c), had = box.reason, misfit = env.missing ?? subPathMissing(k, pod, c) ?? MISFITS.map(ask => ask(k, pod, c)).find(Boolean);
    if (!imageOf(c.image)) {
      // Asked for again and again, further and further apart.
      const tries = box.exit ?? 0;
      if (k.at < box.since + (tries ? Math.min(300, 10 * 2 ** (tries - 1)) : 1) * 1000) { if (tries && k.at > box.since + 2000 && box.reason === 'ErrImagePull') { box.reason = 'ImagePullBackOff'; box.message = `Back-off pulling image "${c.image}"`; tell(k, pod, 'BackOff', `Back-off pulling image "${c.image}"`, from); return true; } return false; }
      const why = `failed to pull and unpack image "${fullImage(c.image)}": failed to resolve reference "${fullImage(c.image)}": ${fullImage(c.image)}: not found`;
      tell(k, pod, 'Pulling', `Pulling image "${c.image}"`, from);
      tell(k, pod, 'Failed', `Failed to pull image "${c.image}": rpc error: code = NotFound desc = ${why}`, from, 'Warning');
      tell(k, pod, 'Failed', 'Error: ErrImagePull', from, 'Warning');
      Object.assign(box, { reason: 'ErrImagePull', message: why, since: k.at, exit: tries + 1 });
      return true;
    }
    if (!k.pulled[where]) {
      if (box.reason !== 'ContainerCreating' && box.reason !== 'PodInitializing') Object.assign(box, { reason: 'ContainerCreating', message: undefined, since: k.at });
      const first = !run.told[`pull${tag}`];
      if (first) { run.told[`pull${tag}`] = true; run.pulling = k.at; tell(k, pod, 'Pulling', `Pulling image "${c.image}"`, from); }
      if (k.at < run.pulling! + 1500) return first;
      k.pulled[where] = true;
      tell(k, pod, 'Pulled', `Successfully pulled image "${c.image}" in 1.5s (1.5s including waiting). Image size: 72223946 bytes.`, from);
    } else if (!run.told[`pull${tag}`] && !run.told[`have${tag}`]) { run.told[`have${tag}`] = true; tell(k, pod, 'Pulled', `Container image "${c.image}" already present on machine`, from); box.since = k.at; return true; }
    if (misfit) { if (box.reason === 'CreateContainerConfigError') return false; Object.assign(box, { reason: 'CreateContainerConfigError', message: misfit, since: k.at }); tell(k, pod, 'Failed', `Error: ${misfit}`, from, 'Warning'); return true; }
    if (had === 'CreateContainerConfigError') box.reason = 'ContainerCreating';
    start(k, pod, c, box, from);
    return true;
  }
  if (box.state === 'running') {
    if (!box.dying) go(k, pod, c, box);
    if (box.until === undefined || k.at < box.until) return probe(k, pod, c, box);
    ended(k, box, box.dying?.exit ?? box.code ?? 0, box.until, box.dying?.reason);
    return true;
  }
  if (box.state === 'waiting' && k.at >= box.since + backoff(box) * 1000) { box.restarts++; start(k, pod, c, box, from); return true; }
  if (box.state !== 'terminated' || !again(policy, box) || k.at < box.since + 1000) return false;
  // Ten minutes of good work, and the waiting begins anew.
  if (box.last && box.last.to - box.last.from >= 600_000) box.spared = box.restarts;
  if (box.restarts === (box.spared ?? 0)) { box.restarts++; start(k, pod, c, box, from); return true; }
  Object.assign(box, { state: 'waiting', reason: 'CrashLoopBackOff', message: `back-off ${backoffText(backoff(box))} restarting failed container=${c.name} pod=${pod.metadata.name}_${pod.metadata.namespace}(${pod.metadata.uid})` });
  tell(k, pod, 'BackOff', `Back-off restarting failed container ${c.name} in pod ${pod.metadata.name}_${pod.metadata.namespace}(${pod.metadata.uid})`, from, 'Warning');
  return true;
}
const backoff = (box: Box) => Math.min(300, 10 * 2 ** (box.restarts - (box.spared ?? 0) - 1));
const backoffText = (s: number) => s < 60 ? `${s}s` : `${Math.floor(s / 60)}m${s % 60}s`;
const again = (policy: string, box: Box) => policy === 'Always' || (policy === 'OnFailure' && box.exit !== 0);
const ipFor = (k: Cluster, pod: Thing): string => (pod.spec as Spec & { hostNetwork?: boolean }).hostNetwork ? find(k, 'Node', pod.spec.nodeName)?.status.addresses?.[0].address ?? '' : ipOn(k, pod.spec.nodeName);
function start(k: Cluster, pod: Thing, c: Container, box: Box, from: string) {
  // Its address is there before its containers are.
  const servers = !pod.status.podIP && k.dns?.[pod.spec.nodeName];
  if (servers) { pod.run!.dns = servers; if (!servers.length && (pod.spec.dnsPolicy ?? 'ClusterFirst') === 'ClusterFirst' && !(pod.spec as Spec & { hostNetwork?: boolean }).hostNetwork) tell(k, pod, 'MissingClusterDNS', `pod: "${pod.metadata.name}_${pod.metadata.namespace}(${pod.metadata.uid})". kubelet does not have ClusterDNS IP configured and cannot create Pod using "ClusterFirst" policy. Falling back to "Default" policy.`, from, 'Warning'); }
  pod.status.podIP ??= ipFor(k, pod);
  tell(k, pod, 'Created', `Created container: ${c.name}`, from);
  if (box.last) box.old = box.log;
  delete box.probes; delete box.dying; delete box.busy;
  Object.assign(box, { state: 'running', reason: undefined, message: undefined, since: k.at, until: undefined, started: !c.startupProbe, ready: !c.startupProbe && !c.readinessProbe && !unready(k, pod, c), exit: undefined });
  // The parts of the cluster itself only stand there. What runs in the others is in ./pod-shell.ts.
  const upset = FAILURES.map(ask => ask(k, pod, c)).find(Boolean), still = c.image.startsWith('registry.k8s.io/'), fault = upset ? upset.missing === undefined ? null : `exec: "${upset.missing}": executable file not found in $PATH` : still ? null : begin(k, pod, c, box);
  if (upset) Object.assign(box, { log: upset.says.map(text => ({ at: k.at, text, err: true as const })), until: 'lasts' in upset ? upset.lasts === undefined ? undefined : k.at + upset.lasts : k.at, code: upset.exit });
  else if (still) box.log = (imageOf(c.image)?.image.log?.(imageOf(c.image)!.tag) ?? []).map(text => ({ at: k.at, text }));
  if (fault) {
    box.log = [];
    tell(k, pod, 'Failed', `Error: failed to create containerd task: failed to create shim task: OCI runtime create failed: runc create failed: unable to start container process: error during container init: ${fault}`, from, 'Warning');
    ended(k, box, 128, k.at, 'StartError');
    return;
  }
  tell(k, pod, 'Started', `Started container ${c.name}`, from);
  const hook = (c as unknown as { lifecycle?: { postStart?: { exec?: { command: string[] } } } }).lifecycle?.postStart?.exec?.command, got = hook && !upset && !still ? runIn(k, pod, c, box, hook) : null;
  if (got?.status) { tell(k, pod, 'FailedPostStartHook', `PostStartHook failed`, from, 'Warning'); tell(k, pod, 'Killing', 'FailedPostStartHook', from); box.until = k.at + 500; box.dying = { exit: 137 }; }
  // More memory than its limit: the kernel ends it.
  const most = memoryOf(c.resources?.limits?.memory);
  if (most && memoryUse(pod, c, box.env) > most) { box.until = k.at + 1000; box.dying = { exit: 137, reason: 'OOMKilled' }; }
}
// The containers of a pod whose image has been changed are ended and begun anew. `was`: the images they had.
export function swap(k: Cluster, pod: Thing, was: Spec) {
  const { run } = pod;
  if (!run || run.told.over) return;
  for (const [list, boxes, tag] of [[pod.spec.containers, run.containers, ''], [pod.spec.initContainers ?? [], run.init ?? [], 'init']] as const) for (const [i, c] of list.entries()) {
    const box = boxes[i];
    if (!box || (tag ? was.initContainers : was.containers)?.[i]?.image === c.image || (tag && run.up && c.restartPolicy !== 'Always') || (box.state === 'terminated' && !again(pod.spec.restartPolicy ?? 'Always', box))) continue;
    if (box.state === 'running') { tell(k, pod, 'Killing', `Container ${c.name} definition changed, will be restarted`, 'kubelet'); ended(k, box, 0, k.at); }
    if (box.last) box.restarts++;
    delete run.told[`pull${tag}${i}`]; delete run.told[`have${tag}${i}`];
    Object.assign(box, { state: 'waiting', reason: 'ContainerCreating', message: undefined, since: k.at, until: undefined, exit: undefined, ready: false });
  }
}
function ended(k: Cluster, box: Box, exit: number, at: number, reason = exit ? 'Error' : 'Completed') {
  Object.assign(box, { last: { exit, reason, from: box.since, to: at }, state: 'terminated', reason, since: k.at, until: undefined, exit, ready: false, started: false });
}
// Guaranteed: every container has as much for itself as its limit, of both; BestEffort: none says anything.
export function qosOf(pod: Thing): string {
  const list = [...pod.spec.containers, ...pod.spec.initContainers ?? []].map(c => c.resources ?? {}), said = (one: Obj | undefined) => one && ('cpu' in one || 'memory' in one);
  if (!list.some(r => said(r.requests) || said(r.limits))) return 'BestEffort';
  return list.every(r => r.limits?.cpu !== undefined && r.limits.memory !== undefined && cpuOf(r.requests?.cpu ?? r.limits.cpu) === cpuOf(r.limits.cpu) && memoryOf(r.requests?.memory ?? r.limits.memory) === memoryOf(r.limits.memory)) ? 'Guaranteed' : 'Burstable';
}

// What stands at the addresses of the cluster and answers there, and what its names stand for.
export { endpoints, fetchPage } from './traffic.ts';
export { resolve } from './dns.ts';
export const nextServiceIp = (k: Cluster) => { k.service += 37; return `10.${96 + Math.floor(k.service / 60000)}.${Math.floor(k.service * 7 / 250) % 250}.${(k.service * 7) % 250 + 1}`; };
export const nextNodePort = (k: Cluster) => 30000 + (Math.imul(++k.made, 7919) >>> 0) % 2768;
export type { Obj };
