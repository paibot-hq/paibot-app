// Static pods: what a kubelet runs because a file in its manifests directory says so, the parts of the control plane first of all. The files are real ones on
// the node's computer (./nodes.ts reads them and tells here what is new); what becomes of the pods, and of the cluster when one of these parts is gone, is plain
// data of the cluster and moves with its time. Also the manifests kubeadm writes.
import type { Machine } from '../shell/machine.ts';
import { add, all, apiDown, BOOT, FAILURES, find, HOLDS, IMAGES, iso, KUBELETS, still, type Cluster, type Container, type Part, type Spec, type Thing } from './cluster.ts';
import { certAt, PKI, readConfig } from './certs.ts';
import { readYaml, YamlError, type Obj, type Value } from './yaml.ts';

export const PARTS: Part[] = ['etcd', 'kube-apiserver', 'kube-controller-manager', 'kube-scheduler'];
export const MANIFESTS = '/etc/kubernetes/manifests';
// Why a container ends: after how long, with what status, what it says before.
// `last`: the words with which it ends then.
export interface Fate { after: number; exit: number; says: string[]; missing?: string; last?: string[] }
export interface Made { name: string; namespace: string; labels: Record<string, string>; annotations: Record<string, string>; spec: Spec }
// A file of the directory and its pod. `store`: which of etcd's stores lies in its directory; `ran`: the start of the etcd that has read it. `led`: the start of the scheduler or the controllers that hold the lease and work. `due`: when the kubelet acts on what is new of it; `next`: what that is (null: the file is gone, or says nothing it can read).
// `read`: the settings that the scheduler or the controllers took up as they started, which they go on with whatever becomes of the file. `barred`: why the API server
// does not let them in with those ("{now}" stands for the time), `later`: the same for one that starts from now on; `said`: which of these their log has.
export interface Static { path: string; text: string; name: string; namespace: string; part?: Part; fate?: Fate; hold?: string; port?: number; store?: string; ran?: number; led?: number; read?: { since: number; config: ReturnType<typeof readConfig> }; barred?: string; later?: string; said?: string; error?: string; due?: number; next?: Made | null; verdict?: Verdict }

const MIRROR = 'kubernetes.io/config.mirror';
const isMap = (value: unknown): value is Obj => !!value && typeof value === 'object' && !Array.isArray(value);
// A manifest as the kubelet reads it: fields it does not know are passed over. The node's name is added to the pod's.
export function readStatic(text: string, node: string): Made | { error: string } {
  let doc: Value;
  try { [doc] = readYaml(text); } catch (error) { if (error instanceof YamlError) return { error: error.message }; throw error; }
  if (!isMap(doc)) return { error: 'Object \'Kind\' is missing in \'null\'' };
  if (doc.kind !== 'Pod') return { error: doc.kind ? `no kind "${String(doc.kind)}" is registered for version "${String(doc.apiVersion ?? '')}"` : "Object 'Kind' is missing" };
  const meta = isMap(doc.metadata) ? doc.metadata : {}, spec = isMap(doc.spec) ? doc.spec : {};
  if (!meta.name) return { error: 'invalid pod: metadata.name: Required value: name or generateName is required' };
  if (!Array.isArray(spec.containers) || !spec.containers.length) return { error: 'invalid pod: spec.containers: Required value' };
  for (const [i, c] of spec.containers.entries()) for (const field of ['name', 'image']) if (!isMap(c) || !c[field]) return { error: `invalid pod: spec.containers[${i}].${field}: Required value` };
  const out = structuredClone(spec) as unknown as Spec;
  for (const c of out.containers) {
    c.imagePullPolicy ??= /:(?!latest$)[^/]+$/.test(c.image) ? 'IfNotPresent' : 'Always'; c.resources ??= {};
    if (c.command) c.command = c.command.map(String); if (c.args) c.args = c.args.map(String);
    for (const port of c.ports ?? []) port.protocol ??= 'TCP';
    // Those of the control plane ask the parts themselves, which only stand for them here.
    if (partOf(out)) { delete c.livenessProbe; delete c.readinessProbe; delete c.startupProbe; }
  }
  out.restartPolicy = 'Always'; out.terminationGracePeriodSeconds ??= 30; out.dnsPolicy ??= 'ClusterFirst'; out.schedulerName ??= 'default-scheduler'; out.nodeName = node;
  out.tolerations = [...(out.tolerations ?? []), { effect: 'NoExecute', key: '', operator: 'Exists' }].map(t => { if (t.key === '') delete (t as Partial<typeof t>).key; return t; });
  const map = (value: Value | undefined) => isMap(value) ? Object.fromEntries(Object.entries(value).map(([key, one]) => [key, String(one)])) : {};
  return { name: `${String(meta.name)}-${node}`, namespace: String(meta.namespace ?? 'default'), labels: map(meta.labels), annotations: map(meta.annotations), spec: out };
}
const programOf = (c: Container) => (c.command ?? c.args ?? [])[0]?.replace(/^.*\//, '') ?? '';
// Which part of the control plane a pod is: by its image.
export const partOf = (spec: Spec): Part | undefined => { const name = spec.containers[0]?.image.replace(/^.*\//, '').replace(/:.*$/, ''); return PARTS.find(part => part === name); };
export const versionIn = (spec: Spec) => /:(v?[\d.]+)/.exec(spec.containers[0].image)?.[1] ?? '';

const stamp = (text: string) => { let h = 5381; for (const c of text) h = Math.imul(h, 33) ^ c.charCodeAt(0); return (h >>> 0).toString(16).padStart(8, '0').repeat(4); };
function dress(k: Cluster, pod: Thing, made: Made) {
  const node = find(k, 'Node', made.spec.nodeName), hash = stamp(JSON.stringify(made.spec));
  Object.assign(pod.metadata, { labels: made.labels, annotations: { ...made.annotations, 'kubernetes.io/config.hash': hash, [MIRROR]: hash, 'kubernetes.io/config.source': 'file' }, ...(node && { ownerReferences: [{ apiVersion: 'v1', kind: 'Node', name: node.metadata.name, uid: node.metadata.uid, controller: true }] }) });
  pod.spec = structuredClone(made.spec);
}
export const podOfStatic = (k: Cluster, s: Static, node: string) => k.things.find(t => t.kind === 'Pod' && t.metadata.name === s.name && t.metadata.namespace === s.namespace && t.spec.nodeName === node && t.metadata.annotations?.[MIRROR] !== undefined);
export const staticOf = (k: Cluster, pod: Thing): Static | undefined => pod.metadata.annotations?.[MIRROR] === undefined ? undefined : k.statics?.[pod.spec.nodeName]?.find(s => s.name === pod.metadata.name && s.namespace === pod.metadata.namespace);

// Images of the cluster's own pods.
const VERSIONS = /^v1\.3[5-7]\.\d+$/;
Object.assign(IMAGES, Object.fromEntries([['kube-apiserver', VERSIONS], ['kube-controller-manager', VERSIONS], ['kube-scheduler', VERSIONS], ['kube-proxy', VERSIONS], ['etcd', /^3\.[5-7]\.\d+-\d+$/], ['coredns/coredns', /^v1\.1\d\.\d+$/], ['coredns', /^v1\.1\d\.\d+$/], ['pause', /^3\.\d+(\.\d+)?$/]].map(([name, tags]) => [`registry.k8s.io/${name as string}`, { tags: tags as RegExp }])));

const GREET: Record<string, string[]> = {
  etcd: ['{"level":"info","caller":"etcdmain/etcd.go:73","msg":"Running: ","args":["etcd"]}', '{"level":"info","caller":"embed/etcd.go:138","msg":"configuring client listeners","listen-client-urls":["https://127.0.0.1:2379"]}', '{"level":"info","caller":"etcdmain/main.go:44","msg":"notifying init daemon"}', '{"level":"info","caller":"embed/serve.go:250","msg":"serving client traffic securely","traffic":"grpc+http","address":"127.0.0.1:2379"}'],
  'kube-apiserver': ['options.go:263] external host was not specified, using 192.168.1.30', 'server.go:150] Version: {v}', 'secure_serving.go:211] Serving securely on [::]:{port}', 'shared_informer.go:356] "Caches are synced" controller="node_authorizer"'],
  'kube-controller-manager': ['serving.go:386] Generated self-signed cert in-memory', 'controllermanager.go:188] "Starting" version="{v}"', 'leaderelection.go:271] successfully acquired lease kube-system/kube-controller-manager'],
  'kube-scheduler': ['serving.go:386] Generated self-signed cert in-memory', 'server.go:175] "Starting Kubernetes Scheduler" version="{v}"', 'leaderelection.go:271] successfully acquired lease kube-system/kube-scheduler'],
};
const greeting = (at: number, line: string, version: string, port: number) => { const text = line.replace('{v}', version).replace('{port}', String(port)); return /^\S+\.go:\d+\] /.test(text) ? klog(at, text) : text; };
// The head klog puts before a line: I0118 09:00:00.000000    1 file.go:12]
export const klog = (at: number, text: string, level = 'I', pid = 1) => { const d = new Date(at + 9 * 3_600_000).toISOString(); return `${level}${d.slice(5, 7)}${d.slice(8, 10)} ${d.slice(11, 19)}.${String((at * 7919) % 1_000_000).padStart(6, '0')} ${String(pid).padStart(7)} ${text}`; };

const boxOf = (pod: Thing | undefined) => pod?.run?.containers[0];
const running = (pod: Thing | undefined) => boxOf(pod)?.state === 'running';
const entryOf = (k: Cluster, part: Part) => { for (const [node, list] of Object.entries(k.statics ?? {})) for (const s of list) { const pod = s.part === part ? podOfStatic(k, s, node) : undefined; if (s.part === part) return { s, pod }; } return undefined; };
// What makes a part of the control plane end now: something of its own, or, for the API server, that there is no etcd.
const lease = (part: Part, server = 'https://192.168.1.30:6443') => `Get "${server}/apis/coordination.k8s.io/v1/namespaces/kube-system/leases/${part}?timeout=5s": `;
const leaseless = (k: Cluster, part: Part, why: string) => [`E leaderelection.go:436] error retrieving resource lock kube-system/${part}: ${why.replace('{now}', iso(k.at))}`];
const isClient = (part: Part | undefined) => part === 'kube-scheduler' || part === 'kube-controller-manager';
// What keeps the scheduler or the controllers from the API server, or undefined.
const cutOff = (k: Cluster, s: Static | undefined, part = s?.part) => !isClient(part) ? undefined : apiDown(k) ? `${lease(part!)}dial tcp 192.168.1.30:6443: connect: connection refused` : s?.barred;
// `begun`: the start of its container, when that runs.
function fateOf(k: Cluster, s: Static, begun?: number): Fate | undefined {
  if (s.fate) return s.fate;
  // The one at work gives up when it could not renew its lease for some time; begun anew, it waits until there is an API server again.
  const cut = cutOff(k, s);
  if (isClient(s.part)) return !cut || begun === undefined || s.led !== begun ? undefined : { after: 20_000, exit: 1, says: leaseless(k, s.part!, cut), last: s.part === 'kube-scheduler' ? ['E server.go:314] "Leaderelection lost"'] : ['E controllermanager.go:341] "leaderelection lost"'] };
  if (s.part !== 'kube-apiserver') return undefined;
  const etcd = entryOf(k, 'etcd'), mine = entryOf(k, 'kube-apiserver')?.pod, url = mine && /^(https?):\/\/([^,]+)/.exec(flagsOf(mine.spec)['etcd-servers'] ?? ''), refused = `Error while dialing: dial tcp ${url?.[2] ?? ''}: connect: connection refused`;
  if (!etcd?.pod || !running(etcd.pod) || etcd.s.fate) return noEtcd(url?.[2] ?? '', refused);
  const listens = (flagsOf(etcd.pod.spec)['listen-client-urls'] ?? '').split(',');
  return !url || listens.includes(url[0]) ? undefined : noEtcd(url[2], listens.some(one => one.endsWith(`//${url[2]}`)) ? 'authentication handshake failed: EOF' : refused);
}
const noEtcd = (at: string, why: string): Fate => ({ after: 20_000, exit: 1, says: [`W logging.go:55] [core] [Channel #1 SubChannel #2]grpc: addrConn.createTransport failed to connect to {Addr: "${at}", ServerName: "${at}", }. Err: connection error: desc = "transport: ${why}"`, 'F instance.go:233] Error creating leases: error creating storage factory: context deadline exceeded'] });
// A line may begin with its level: "E file.go:1] text".
const said = (k: Cluster, lines: string[]) => lines.map(line => { const m = /^([IWEF]) (\S+\.go:\d+\] .*)$/s.exec(line); return m ? klog(k.at, m[2], m[1]) : /^\S+\.go:\d+\] /.test(line) ? klog(k.at, line) : line; });

FAILURES.push((k, pod, c) => {
  const s = staticOf(k, pod), want = c.image.replace(/^.*\//, '').replace(/:.*$/, ''), program = programOf(c);
  if (!/^registry\.k8s\.io\//.test(c.image) || !PARTS.includes(want as Part)) return null;
  if (program && program !== want) return { exit: 128, says: [], missing: (c.command ?? c.args)![0] };
  const fate = s && fateOf(k, s);
  if (fate) return { lasts: fate.after, exit: fate.exit, says: said(k, fate.says) };
  const alone = cutOff(k, s, want as Part), greets = (GREET[want] ?? []).filter(line => !alone || !/acquired lease/.test(line)).map(line => greeting(k.at, line, versionIn(pod.spec), s?.port ?? 6443));
  return { lasts: undefined, exit: 0, says: alone ? [...greets, ...said(k, leaseless(k, want as Part, alone))] : greets };
});
HOLDS.push((k, pod) => { const hold = staticOf(k, pod)?.hold; return hold ? { reason: 'FailedMount', message: hold } : null; });

// How long a part takes from its start until it answers.
const WARM: Record<Part, number> = { etcd: 2000, 'kube-apiserver': 10_000, 'kube-controller-manager': 2000, 'kube-scheduler': 2000 };
// Called when etcd runs from another store than the one the objects are from (./etcd.ts).
export const STORES: ((k: Cluster, id: string) => void)[] = [];
KUBELETS.push(k => {
  if (!k.statics) return false;
  let moved = false;
  for (const [node, list] of Object.entries(k.statics)) {
    if (k.health[node]?.why?.runtime !== undefined) continue;
    for (const s of [...list]) {
      const pod = podOfStatic(k, s, node);
      // A kubelet that is stopped does nothing; one that only cannot reach the API server still minds its files.
      if (s.due !== undefined && k.at >= s.due && !still(k, node)) {
        const { next, verdict = {} } = s;
        delete s.due; delete s.next; delete s.verdict; delete s.fate; delete s.hold; delete s.port; delete s.store; delete s.barred; moved = true;
        if (pod) k.things = k.things.filter(t => t !== pod);
        if (!next) { k.statics[node] = k.statics[node].filter(one => one !== s || s.error !== undefined); continue; }
        Object.assign(s, { name: next.name, namespace: next.namespace, part: partOf(next.spec), ...told(verdict) });
        const made = add(k, { apiVersion: 'v1', kind: 'Pod', metadata: { name: next.name, namespace: next.namespace }, status: { phase: 'Pending', ...(hostNet(next.spec) && { podIP: find(k, 'Node', node)?.status.addresses![0].address }) } });
        dress(k, made, next);
        continue;
      }
      if (s.read && running(pod) && s.read.since !== boxOf(pod)!.since) { if (s.later) s.barred = s.later; else delete s.barred; }
      const box = boxOf(pod), fate = s.part && fateOf(k, s, box?.since), cut = cutOff(k, s);
      if (box?.state === 'running' && isClient(s.part) && !box.dying) {
        // The scheduler is ready only while it hears from the API server; the controllers are not asked. What keeps it away now stands in its log.
        if (s.part === 'kube-scheduler' && box.ready === !!cut) { box.ready = !cut; moved = true; }
        if (s.barred && !apiDown(k) && s.said !== `${box.since} ${s.barred}`) { s.said = `${box.since} ${s.barred}`; if (s.led !== box.since && !box.log.at(-1)?.text.includes(s.barred.split('{now}')[0])) box.log.push(...said(k, leaseless(k, s.part!, s.barred)).map(text => ({ at: k.at, text }))); }
      }
      if (box?.state === 'running' && s.part) {
        if (fate && box.until === undefined) { box.until = k.at + fate.after; box.code = fate.exit; box.log.push(...said(k, fate.says).map(text => ({ at: k.at, text }))); moved = true; }
        else if (!fate && box.until !== undefined) { box.until = undefined; moved = true; }
        else if (fate?.last && box.until! <= k.at && !box.log.at(-1)?.text.includes('lost')) box.log.push(...said(k, [`I leaderelection.go:297] failed to renew lease kube-system/${s.part}: context deadline exceeded`, ...fate.last]).map(text => ({ at: k.at, text })));
      }
    }
  }
  const before = JSON.stringify(k.down);
  for (const part of PARTS) {
    const entry = entryOf(k, part), box = boxOf(entry?.pod), up = box?.state === 'running' && !fateOf(k, entry!.s) && !entry!.s.barred && k.at - box.since >= WARM[part] && (part !== 'kube-apiserver' || (entry!.s.port ?? 6443) === 6443);
    if (up) delete k.down[part]; else k.down[part] ??= 'refused';
    if (up && part === 'kube-apiserver') k.version = versionIn(entry!.pod!.spec);
    if (part === 'etcd' && up && entry!.s.store !== undefined && entry!.s.ran !== box.since) { entry!.s.ran = box.since; if (entry!.s.store !== k.store) { for (const change of STORES) change(k, entry!.s.store); moved = true; } }
  }
  // Who works is known from here on; one that had to wait for the API server takes the lease up now.
  if (!apiDown(k)) for (const [node, list] of Object.entries(k.statics)) for (const s of list) if (isClient(s.part) && !s.barred) {
    const box = boxOf(podOfStatic(k, s, node));
    if (box?.state !== 'running' || s.led === box.since) continue;
    s.led = box.since;
    if (!box.log.some(line => line.text.includes('acquired lease'))) box.log.push({ at: k.at, text: klog(k.at, `leaderelection.go:271] successfully acquired lease kube-system/${s.part}`) });
  }
  return moved || before !== JSON.stringify(k.down);
});
const hostNet = (spec: Spec) => (spec as unknown as { hostNetwork?: boolean }).hostNetwork === true;

// What kubeadm writes
// `etcd`: the tag of its image, when it is another than that of the kubeadm of `version`.
export interface Plane { node: string; ip: string; version: string; pods: string; endpoint?: string; etcd?: string }
export const PAUSE_IMAGE = '3.10.2';
// The etcd and the CoreDNS that a kubeadm brings with it (DefaultEtcdVersion, CoreDNSVersion in cmd/kubeadm/app/constants).
export const etcdOf = (kubeadm: string) => /^v?1\.36\./.test(kubeadm) ? '3.6.8-0' : '3.7.0-0';
export const dnsOf = (kubeadm: string) => /^v?1\.36\./.test(kubeadm) ? 'v1.14.2' : 'v1.14.6';
type Mount = [name: string, path: string, type: string, readOnly?: boolean];
const probe = (kind: string, path: string, port: number, host: string, failures: number, scheme = 'HTTPS') => `    ${kind}:\n      failureThreshold: ${failures}\n      httpGet:\n        host: ${host}\n        path: ${path}\n        port: ${port}\n        scheme: ${scheme}\n${kind === 'readinessProbe' ? '      periodSeconds: 1\n' : '      initialDelaySeconds: 10\n      periodSeconds: 10\n'}      timeoutSeconds: 15\n`;
function podText(part: Part, image: string, command: string[], cpu: string, [live, ready, start]: [string, string, string], mounts: Mount[], { notes = '', memory = '' } = {}) {
  return `apiVersion: v1\nkind: Pod\nmetadata:\n${notes}  labels:\n    component: ${part}\n    tier: control-plane\n  name: ${part}\n  namespace: kube-system\nspec:\n  containers:\n  - command:\n${command.map(word => `    - ${word}\n`).join('')}    image: registry.k8s.io/${image}\n    imagePullPolicy: IfNotPresent\n${live}    name: ${part}\n${ready}    resources:\n      requests:\n        cpu: ${cpu}\n${memory && `        memory: ${memory}\n`}${start}`
    + `    volumeMounts:\n${mounts.map(([name, path, , readOnly]) => `    - mountPath: ${path}\n      name: ${name}\n${readOnly ? '      readOnly: true\n' : ''}`).join('')}  hostNetwork: true\n  priority: 2000001000\n  priorityClassName: system-node-critical\n  securityContext:\n    seccompProfile:\n      type: RuntimeDefault\n  volumes:\n${mounts.map(([name, path, type]) => `  - hostPath:\n      path: ${path}\n      type: ${type}\n    name: ${name}\n`).join('')}`;
}
const CAS: Mount[] = [['ca-certs', '/etc/ssl/certs', 'DirectoryOrCreate', true], ['etc-ca-certificates', '/etc/ca-certificates', 'DirectoryOrCreate', true], ['k8s-certs', PKI, 'DirectoryOrCreate', true], ['usr-local-share-ca-certificates', '/usr/local/share/ca-certificates', 'DirectoryOrCreate', true], ['usr-share-ca-certificates', '/usr/share/ca-certificates', 'DirectoryOrCreate', true]];
export function manifestOf(part: Part, { node, ip, version, pods, etcd = etcdOf(version) }: Plane): string {
  const image = (name: string) => `${name}:${version}`;
  if (part === 'etcd') return podText(part, `etcd:${etcd}`, ['etcd', `--advertise-client-urls=https://${ip}:2379`, '--cert-file=/etc/kubernetes/pki/etcd/server.crt', '--client-cert-auth=true', '--data-dir=/var/lib/etcd', '--feature-gates=InitialCorruptCheck=true', `--initial-advertise-peer-urls=https://${ip}:2380`, `--initial-cluster=${node}=https://${ip}:2380`, '--key-file=/etc/kubernetes/pki/etcd/server.key', `--listen-client-urls=https://127.0.0.1:2379,https://${ip}:2379`, '--listen-metrics-urls=http://127.0.0.1:2381', `--listen-peer-urls=https://${ip}:2380`, `--name=${node}`, '--peer-cert-file=/etc/kubernetes/pki/etcd/peer.crt', '--peer-client-cert-auth=true', '--peer-key-file=/etc/kubernetes/pki/etcd/peer.key', '--peer-trusted-ca-file=/etc/kubernetes/pki/etcd/ca.crt', '--snapshot-count=10000', '--trusted-ca-file=/etc/kubernetes/pki/etcd/ca.crt', '--watch-progress-notify-interval=5s'], '100m',
    [probe('livenessProbe', '/livez', 2381, '127.0.0.1', 8, 'HTTP'), probe('readinessProbe', '/readyz', 2381, '127.0.0.1', 3, 'HTTP'), probe('startupProbe', '/readyz', 2381, '127.0.0.1', 24, 'HTTP')], [['etcd-data', '/var/lib/etcd', 'DirectoryOrCreate'], ['etcd-certs', '/etc/kubernetes/pki/etcd', 'DirectoryOrCreate']], { notes: `  annotations:\n    kubeadm.kubernetes.io/etcd.advertise-client-urls: https://${ip}:2379\n`, memory: '100Mi' });
  if (part === 'kube-apiserver') return podText(part, image(part), [part, `--advertise-address=${ip}`, '--allow-privileged=true', '--authorization-mode=Node,RBAC', '--client-ca-file=/etc/kubernetes/pki/ca.crt', '--enable-admission-plugins=NodeRestriction', '--enable-bootstrap-token-auth=true', '--etcd-cafile=/etc/kubernetes/pki/etcd/ca.crt', '--etcd-certfile=/etc/kubernetes/pki/apiserver-etcd-client.crt', '--etcd-keyfile=/etc/kubernetes/pki/apiserver-etcd-client.key', '--etcd-servers=https://127.0.0.1:2379', '--kubelet-client-certificate=/etc/kubernetes/pki/apiserver-kubelet-client.crt', '--kubelet-client-key=/etc/kubernetes/pki/apiserver-kubelet-client.key', '--kubelet-preferred-address-types=InternalIP,ExternalIP,Hostname', '--proxy-client-cert-file=/etc/kubernetes/pki/front-proxy-client.crt', '--proxy-client-key-file=/etc/kubernetes/pki/front-proxy-client.key', '--requestheader-allowed-names=front-proxy-client', '--requestheader-client-ca-file=/etc/kubernetes/pki/front-proxy-ca.crt', '--requestheader-extra-headers-prefix=X-Remote-Extra-', '--requestheader-group-headers=X-Remote-Group', '--requestheader-username-headers=X-Remote-User', '--secure-port=6443', '--service-account-issuer=https://kubernetes.default.svc.cluster.local', '--service-account-key-file=/etc/kubernetes/pki/sa.pub', '--service-account-signing-key-file=/etc/kubernetes/pki/sa.key', '--service-cluster-ip-range=10.96.0.0/12', '--tls-cert-file=/etc/kubernetes/pki/apiserver.crt', '--tls-private-key-file=/etc/kubernetes/pki/apiserver.key'], '250m',
    [probe('livenessProbe', '/livez', 6443, ip, 8), probe('readinessProbe', '/readyz', 6443, ip, 3), probe('startupProbe', '/livez', 6443, ip, 24)], CAS, { notes: `  annotations:\n    kubeadm.kubernetes.io/kube-apiserver.advertise-address.endpoint: ${ip}:6443\n` });
  if (part === 'kube-controller-manager') return podText(part, image(part), [part, '--allocate-node-cidrs=true', '--authentication-kubeconfig=/etc/kubernetes/controller-manager.conf', '--authorization-kubeconfig=/etc/kubernetes/controller-manager.conf', '--bind-address=127.0.0.1', '--client-ca-file=/etc/kubernetes/pki/ca.crt', `--cluster-cidr=${pods}`, '--cluster-name=kubernetes', '--cluster-signing-cert-file=/etc/kubernetes/pki/ca.crt', '--cluster-signing-key-file=/etc/kubernetes/pki/ca.key', '--controllers=*,bootstrapsigner,tokencleaner', '--kubeconfig=/etc/kubernetes/controller-manager.conf', '--leader-elect=true', '--requestheader-client-ca-file=/etc/kubernetes/pki/front-proxy-ca.crt', '--root-ca-file=/etc/kubernetes/pki/ca.crt', '--service-account-private-key-file=/etc/kubernetes/pki/sa.key', '--service-cluster-ip-range=10.96.0.0/12', '--use-service-account-credentials=true'], '200m',
    [probe('livenessProbe', '/healthz', 10257, '127.0.0.1', 8), '', probe('startupProbe', '/healthz', 10257, '127.0.0.1', 24)], [...CAS.slice(0, 2), ['flexvolume-dir', '/usr/libexec/kubernetes/kubelet-plugins/volume/exec', 'DirectoryOrCreate'], CAS[2], ['kubeconfig', '/etc/kubernetes/controller-manager.conf', 'FileOrCreate', true], ...CAS.slice(3)]);
  return podText(part, image(part), [part, '--authentication-kubeconfig=/etc/kubernetes/scheduler.conf', '--authorization-kubeconfig=/etc/kubernetes/scheduler.conf', '--bind-address=127.0.0.1', '--kubeconfig=/etc/kubernetes/scheduler.conf', '--leader-elect=true'], '100m',
    [probe('livenessProbe', '/livez', 10259, '127.0.0.1', 8), probe('readinessProbe', '/readyz', 10259, '127.0.0.1', 3), probe('startupProbe', '/livez', 10259, '127.0.0.1', 24)], [['kubeconfig', '/etc/kubernetes/scheduler.conf', 'FileOrCreate', true]]);
}
export const PRACTICE: Plane = { node: 'cp01', ip: '192.168.1.30', version: 'v1.37.0', pods: '10.244.0.0/16' };
BOOT.push(k => { const plane = { ...PRACTICE, version: k.version ?? PRACTICE.version }; for (const pod of all(k, 'Pod', 'kube-system')) { const part = PARTS.find(one => pod.metadata.name === `${one}-cp01`), made = part && readStatic(manifestOf(part, plane), 'cp01'); if (!made || 'error' in made) continue; dress(k, pod, made); if (pod.run?.containers[0]) pod.run.containers[0].log = (GREET[part!] ?? []).map(text => ({ at: pod.run!.containers[0].since, text: greeting(pod.run!.containers[0].since, text, plane.version, 6443) })); } });

// What is wrong with a part's own settings, seen from its computer: the flags it does not know, files that are not there or not let into its container,
// certificates that do not go together or have run out.
const FLAGS: Record<Part, string> = {
  etcd: 'name data-dir wal-dir snapshot-count heartbeat-interval election-timeout listen-peer-urls listen-client-urls max-snapshots max-wals quota-backend-bytes initial-advertise-peer-urls initial-cluster initial-cluster-state initial-cluster-token advertise-client-urls cert-file key-file client-cert-auth client-crl-file trusted-ca-file auto-tls peer-cert-file peer-key-file peer-client-cert-auth peer-trusted-ca-file peer-auto-tls cipher-suites tls-min-version logger log-outputs log-level listen-metrics-urls metrics auto-compaction-retention auto-compaction-mode strict-reconfig-check force-new-cluster feature-gates watch-progress-notify-interval corrupt-check-time experimental-initial-corrupt-check experimental-watch-progress-notify-interval config-file enable-pprof max-txn-ops max-request-bytes',
  'kube-apiserver': 'advertise-address allow-privileged anonymous-auth api-audiences apiserver-count audit-log-compress audit-log-format audit-log-maxage audit-log-maxbackup audit-log-maxsize audit-log-mode audit-log-path audit-policy-file audit-webhook-config-file authentication-config authentication-token-webhook-config-file authorization-config authorization-mode authorization-webhook-config-file bind-address cert-dir client-ca-file contention-profiling cors-allowed-origins default-not-ready-toleration-seconds default-unreachable-toleration-seconds default-watch-cache-size delete-collection-workers disable-admission-plugins egress-selector-config-file enable-admission-plugins enable-aggregator-routing enable-bootstrap-token-auth enable-garbage-collector enable-priority-and-fairness encryption-provider-config encryption-provider-config-automatic-reload etcd-cafile etcd-certfile etcd-compaction-interval etcd-keyfile etcd-prefix etcd-servers etcd-servers-overrides event-ttl external-hostname feature-gates goaway-chance help http2-max-streams-per-connection kubelet-certificate-authority kubelet-client-certificate kubelet-client-key kubelet-preferred-address-types kubelet-timeout kubernetes-service-node-port lease-reuse-duration-seconds livez-grace-period log-json-info-buffer-size logging-format max-mutating-requests-inflight max-requests-inflight min-request-timeout oidc-ca-file oidc-client-id oidc-groups-claim oidc-groups-prefix oidc-issuer-url oidc-required-claim oidc-signing-algs oidc-username-claim oidc-username-prefix permit-address-sharing permit-port-sharing profiling proxy-client-cert-file proxy-client-key-file request-timeout requestheader-allowed-names requestheader-client-ca-file requestheader-extra-headers-prefix requestheader-group-headers requestheader-uid-headers requestheader-username-headers runtime-config secure-port service-account-extend-token-expiration service-account-issuer service-account-jwks-uri service-account-key-file service-account-lookup service-account-max-token-expiration service-account-signing-key-file service-cluster-ip-range service-node-port-range show-hidden-metrics-for-version shutdown-delay-duration shutdown-send-retry-after shutdown-watch-termination-grace-period storage-backend storage-media-type strict-transport-security-directives tls-cert-file tls-cipher-suites tls-min-version tls-private-key-file tls-sni-cert-key token-auth-file tracing-config-file v version vmodule watch-cache watch-cache-sizes',
  'kube-controller-manager': 'allocate-node-cidrs allow-untagged-cloud attach-detach-reconcile-sync-period authentication-kubeconfig authentication-skip-lookup authentication-tolerate-lookup-failure authorization-always-allow-paths authorization-kubeconfig bind-address cert-dir cidr-allocator-type client-ca-file cloud-config cloud-provider cluster-cidr cluster-name cluster-signing-cert-file cluster-signing-duration cluster-signing-key-file concurrent-deployment-syncs concurrent-endpoint-syncs concurrent-gc-syncs concurrent-job-syncs concurrent-namespace-syncs concurrent-replicaset-syncs concurrent-service-syncs configure-cloud-routes contention-profiling controllers controller-start-interval disable-attach-detach-reconcile-sync enable-dynamic-provisioning enable-garbage-collector enable-leader-migration endpoint-updates-batch-period feature-gates horizontal-pod-autoscaler-cpu-initialization-period horizontal-pod-autoscaler-downscale-stabilization horizontal-pod-autoscaler-initial-readiness-delay horizontal-pod-autoscaler-sync-period horizontal-pod-autoscaler-tolerance http2-max-streams-per-connection kube-api-burst kube-api-content-type kube-api-qps kubeconfig leader-elect leader-elect-lease-duration leader-elect-renew-deadline leader-elect-resource-lock leader-elect-resource-name leader-elect-resource-namespace leader-elect-retry-period log-json-info-buffer-size logging-format master max-endpoints-per-slice min-resync-period namespace-sync-period node-cidr-mask-size node-cidr-mask-size-ipv4 node-cidr-mask-size-ipv6 node-eviction-rate node-monitor-grace-period node-monitor-period node-startup-grace-period permit-address-sharing permit-port-sharing profiling pvclaimbinder-sync-period requestheader-allowed-names requestheader-client-ca-file requestheader-extra-headers-prefix requestheader-group-headers requestheader-username-headers resource-quota-sync-period root-ca-file route-reconciliation-period secondary-node-eviction-rate secure-port service-account-private-key-file service-cluster-ip-range show-hidden-metrics-for-version terminated-pod-gc-threshold tls-cert-file tls-cipher-suites tls-min-version tls-private-key-file tls-sni-cert-key unhealthy-zone-threshold use-service-account-credentials v version vmodule',
  'kube-scheduler': 'authentication-kubeconfig authentication-skip-lookup authentication-tolerate-lookup-failure authorization-always-allow-paths authorization-kubeconfig authorization-webhook-cache-authorized-ttl authorization-webhook-cache-unauthorized-ttl bind-address cert-dir client-ca-file config contention-profiling feature-gates http2-max-streams-per-connection kube-api-burst kube-api-content-type kube-api-qps kubeconfig leader-elect leader-elect-lease-duration leader-elect-renew-deadline leader-elect-resource-lock leader-elect-resource-name leader-elect-resource-namespace leader-elect-retry-period log-json-info-buffer-size logging-format master permit-address-sharing permit-port-sharing pod-max-in-unschedulable-pods-duration profiling requestheader-allowed-names requestheader-client-ca-file requestheader-extra-headers-prefix requestheader-group-headers requestheader-username-headers secure-port show-hidden-metrics-for-version tls-cert-file tls-cipher-suites tls-min-version tls-private-key-file tls-sni-cert-key v version vmodule write-config-to',
};
const FILES = /(-file|-certificate|-client-key|cafile|certfile|keyfile|kubeconfig|-config)$/;
const MODES = ['Node', 'RBAC', 'ABAC', 'Webhook', 'AlwaysAllow', 'AlwaysDeny'];
interface Volumes { volumes?: { name: string; hostPath?: { path: string; type?: string } }[] }
interface Mounted { volumeMounts?: { name: string; mountPath: string }[] }
// Where a path of the first container is on the node, or null when no volume holds it.
export function onHost(spec: Spec, path: string): string | null {
  const { volumes = [] } = spec as unknown as Volumes, { volumeMounts = [] } = spec.containers[0] as unknown as Mounted;
  for (const mount of [...volumeMounts].sort((a, b) => b.mountPath.length - a.mountPath.length)) {
    const at = mount.mountPath.replace(/\/$/, ''), from = volumes.find(one => one.name === mount.name)?.hostPath?.path.replace(/\/$/, '');
    if (from !== undefined && (path === at || path.startsWith(`${at}/`))) return from + path.slice(at.length);
  }
  return null;
}
export const flagsOf = (spec: Spec): Record<string, string> => Object.fromEntries([...(spec.containers[0].command ?? []), ...(spec.containers[0].args ?? [])].slice(1).map(word => { const m = /^--?([^=]+)(?:=([\s\S]*))?$/.exec(word); return m ? [m[1], m[2] ?? 'true'] : [word, '']; }));
// What the verdict says that is set.
export const told = ({ fate, hold, port, store, barred }: Verdict) => ({ ...(store && { store }), ...(barred && { barred }), ...(fate && { fate }), ...(hold && { hold }), ...(port && { port }) });
export interface Verdict { fate?: Fate; hold?: string; port?: number; data?: string; store?: string; barred?: string }
// The settings by which the scheduler or the controllers reach the API server, as their file has them now.
export const settingsOf = (m: Machine, part: Part | undefined, spec: Spec) => { const path = isClient(part) ? flagsOf(spec).kubeconfig : undefined, at = path && onHost(spec, path); return at ? readConfig(m, at) : null; };
// `read`: those that the one that runs started with.
export function judge(m: Machine, part: Part, spec: Spec, read?: ReturnType<typeof readConfig>): Verdict {
  const flags = flagsOf(spec), known = new Set(FLAGS[part].split(' ')), now = m.now(), { volumes = [] } = spec as unknown as Volumes;
  const end = (says: string[], after = 1000, exit = 1): Verdict => ({ fate: { after, exit, says } });
  for (const { name, hostPath } of volumes) {
    if (!hostPath?.type) continue;
    const node = m.fs.has(hostPath.path), { type } = hostPath;
    if ((type === 'File' && node?.type !== 'f') || (type === 'Directory' && node?.type !== 'd') || (type === 'FileOrCreate' && node?.type === 'd')) return { hold: `MountVolume.SetUp failed for volume "${name}" : hostPath type check failed: ${hostPath.path} is not a ${type.startsWith('File') ? 'file' : 'directory'}` };
  }
  for (const word of [...(spec.containers[0].command ?? []), ...(spec.containers[0].args ?? [])].slice(1)) if (!word.startsWith('-')) return end([part === 'etcd' ? `{"level":"warn","caller":"etcdmain/etcd.go:75","msg":"failed to verify flags","error":"'${word}' is not a valid flag"}` : `Error: "${part}" does not take any arguments, got ["${word}"]`], 300);
  for (const flag of Object.keys(flags)) if (!known.has(flag)) return end([part === 'etcd' ? `{"level":"warn","caller":"etcdmain/etcd.go:75","msg":"failed to verify flags","error":"flag provided but not defined: -${flag}"}` : `Error: unknown flag: --${flag}`], 300, part === 'etcd' ? 2 : 1);
  for (const [flag, path] of Object.entries(flags)) {
    if (!FILES.test(flag) || !path.startsWith('/')) continue;
    const at = onHost(spec, path);
    if (at !== null && m.fs.has(at)?.type === 'f') continue;
    const none = `open ${path}: no such file or directory`;
    return end([part === 'etcd' ? `{"level":"fatal","caller":"etcdmain/etcd.go:180","msg":"discovery failed","error":"${none}"}` : /kubeconfig/.test(flag) ? `E run.go:72] "command failed" err="${flag === 'kubeconfig' ? '' : 'failed to get delegated authentication kubeconfig: '}stat ${path}: no such file or directory"` : /client-ca/.test(flag) ? `E run.go:72] "command failed" err="unable to load client CA provider: ${none}"` : `E run.go:72] "command failed" err="${none}"`]);
  }
  const cert = (flag: string) => { const at = flags[flag] && onHost(spec, flags[flag]); return at ? certAt(m, at) : null; };
  if (part === 'etcd') { const data = onHost(spec, flags['data-dir'] ?? '/default.etcd') ?? undefined; return { data, store: data && /^etcd-db (\S+)/.exec(m.text(`${data}/member/snap/db`))?.[1] }; }
  if (part === 'kube-apiserver') {
    const mode = (flags['authorization-mode'] ?? '').split(',').find(one => one && !MODES.includes(one));
    if (mode) return end([`E run.go:72] "command failed" err="authorizers: Unsupported value: \\"${mode}\\": supported values: \\"ABAC\\", \\"AlwaysAllow\\", \\"AlwaysDeny\\", \\"Node\\", \\"RBAC\\", \\"Webhook\\""`]);
    const url = /^(https?):\/\/([^:/,]+):(\d+)/.exec(flags['etcd-servers'] ?? '');
    const lost = (why: string) => ({ fate: noEtcd(`${url?.[2]}:${url?.[3]}`, why) });
    if (!url) return end([`E run.go:72] "command failed" err="[${flags['etcd-servers'] ? 'parse etcd-servers: invalid URL' : '--etcd-servers must be specified'}]"`]);
    const ca = cert('etcd-cafile'), mine = cert('etcd-certfile'), theirs = certAt(m, `${PKI}/etcd/server.crt`), trusted = certAt(m, `${PKI}/etcd/ca.crt`);
    if (ca && theirs && ca.key !== theirs.by) return lost('authentication handshake failed: tls: failed to verify certificate: x509: certificate signed by unknown authority');
    if (theirs && theirs.until < now) return lost('authentication handshake failed: tls: failed to verify certificate: x509: certificate has expired or is not yet valid');
    if (mine && trusted && (mine.by !== trusted.key || mine.until < now)) return lost('authentication handshake failed: remote error: tls: bad certificate');
    const own = cert('tls-cert-file'), key = flags['tls-private-key-file'] && onHost(spec, flags['tls-private-key-file']);
    if (own && key && !m.text(key).includes('PRIVATE KEY')) return end([`E run.go:72] "command failed" err="tls: failed to find any PEM data in key input"`]);
    return { port: Number(flags['secure-port'] ?? 6443) };
  }
  // The scheduler and the controllers are clients of the API server.
  const path = flags.kubeconfig, config = read ?? settingsOf(m, part, spec);
  if (!path) return end([`E run.go:72] "command failed" err="invalid configuration: no configuration has been provided, try setting KUBERNETES_MASTER environment variable"`]);
  if (!config) return end([`E run.go:72] "command failed" err="error loading config file \\"${path}\\": invalid configuration: no configuration has been provided"`]);
  const server = certAt(m, `${PKI}/apiserver.crt`), at = /^https:\/\/([^:/]+):?(\d+)?/.exec(config.server), get = lease(part, config.server);
  // It runs all the same and asks again and again; one that worked until then loses its lease, ends, and begins anew.
  if (at?.[2] !== '6443') return { barred: `${get}dial tcp ${at?.[1]}:${at?.[2] ?? 443}: connect: connection refused` };
  if (config.ca && server && config.ca.key !== server.by) return { barred: `${get}tls: failed to verify certificate: x509: certificate signed by unknown authority` };
  if (server && server.until < now) return { barred: `${get}tls: failed to verify certificate: x509: certificate has expired or is not yet valid: current time {now} is after ${iso(server.until)}` };
  if (config.cert && config.cert.until < now) return { barred: 'Unauthorized' };
  return {};
}
