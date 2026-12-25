// kubeadm on the nodes of the practice cluster: it makes a cluster of bare computers (init, join), takes one apart (reset), renews its certificates and carries it
// from one version to the next. What it writes are the files ./nodes.ts and ./static.ts go by; the cluster itself is made anew by ./cluster.ts.
import { programs, type Ctx } from '../shell/shell.ts';
import type { Machine, World } from '../shell/machine.ts';
import { findUnit, listeners, lookup, reach, startUnit, stopUnit } from '../shell/state.ts';
import { swap } from '../shell/hardware.ts';
import { FsError, ROOT } from '../shell/vfs.ts';
import { hashOf } from '../shell/commands/container-image.ts';
import { dropTree, settle } from '../shell/commands/packages-model.ts';
import { RELEASES, versionOn } from './apt.ts';
import { AUTHORITIES, certAt, CERTS, CONFIGS, DAY, embed, kubeconfig, makeCert, makeConfig, makePki, PKI, readConfig, type Cert } from './certs.ts';
import { add, all, cluster, CONTROLLERS, FAILURES, find, HOLDS, iso, makeCluster, step, type Cluster, type Part, type Thing } from './cluster.ts';
import { setContainerd } from './crictl.ts';
import { GATES } from './kubectl.ts';
import { Refused } from './manifest.ts';
import { plug } from './network.ts';
import { containerdConfig, enrol, KUBELET_CONFIG, NODES, nodePart, noRuntime, observe, register, SOCKET, writeManifests } from './nodes.ts';
import { dnsOf, etcdOf, klog, MANIFESTS, manifestOf, PARTS, PAUSE_IMAGE, podOfStatic, PRACTICE, versionIn, type Plane } from './static.ts';
import { SWITCHES } from './switches.ts';
import { readYaml, writeYaml, YamlError, type Obj, type Value } from './yaml.ts';

class Fatal extends Error { status: number; constructor(message: string, status = 1) { super(message); this.status = status; } }
const cannot = (what: string) => new Fatal(`kubeadm: ${what}は練習用の環境では使えません`, 2);
const isMap = (value: unknown): value is Obj => !!value && typeof value === 'object' && !Array.isArray(value);
type Flags = Record<string, string>;
const COMMON = 'config ignore-preflight-errors cri-socket kubeconfig cert-dir', PLAIN = 'dry-run';
function parse(name: string, args: string[], valued: string, alone: string): { flags: Flags; words: string[] } {
  const flags: Flags = {}, words: string[] = [], takes = `${valued} ${COMMON} v`.split(' '), stands = `${alone} help`.split(' ');
  for (let i = 0; i < args.length; i++) {
    const hit = /^--?([\w-]+)(?:=([\s\S]*))?$/.exec(args[i]), key = ({ h: 'help', f: 'force', y: 'yes', o: 'output', 'experimental-output': 'output' } as Flags)[hit?.[1] ?? ''] ?? hit?.[1];
    if (!hit) words.push(args[i]);
    else if (takes.includes(key!)) { const value = hit[2] ?? args[++i]; if (value === undefined) throw new Fatal(`flag needs an argument: ${args[i - 1]}`); flags[key!] = flags[key!] && /sans|ignore|hash/.test(key!) ? `${flags[key!]},${value}` : value; }
    else if (stands.includes(key!)) flags[key!] = hit[2] ?? 'true';
    else throw cannot(`${name} の ${args[i].replace(/=.*/, '')} `);
  }
  if (flags['cert-dir'] && flags['cert-dir'] !== PKI) throw cannot('既定と違う --cert-dir ');
  return { flags, words };
}
const root = (ctx: Ctx) => { if (ctx.sh.cred.uid !== 0) throw new Fatal('error execution phase preflight: [preflight] Some fatal errors occurred:\n\t[ERROR IsPrivilegedUser]: user is not running as root\n[preflight] If you know what you are doing, you can make a check non-fatal with `--ignore-preflight-errors=...`'); };
const random = (m: Machine, length: number, letters = '0123456789abcdef') => Array.from({ length }, () => letters[Math.floor(m.world.random() * letters.length)]).join('');
const newToken = (m: Machine) => { const all_ = '0123456789abcdefghijklmnopqrstuvwxyz'; return `${random(m, 6, all_)}.${random(m, 16, all_)}`; };
const keeperOf = (world: World) => world.machines.find(m => m.parts.has('kube'))!;
const minor = (version: string) => Number(/^v?1\.(\d+)/.exec(version)?.[1] ?? 0);
const newer = (a: string, b: string) => { const [x, y] = [a, b].map(one => one.replace(/^v/, '').split('.').map(Number)); return x[1] - y[1] || x[2] - y[2]; };
const NOTE = '[preflight] If you know what you are doing, you can make a check non-fatal with `--ignore-preflight-errors=...`';
const seconds = (m: Machine, from: number) => `${(from + m.world.random() * 0.9).toFixed(6)}s`;

// ---- What the cluster keeps of its own settings ----
interface Settings { version: string; pods?: string; endpoint?: string; sans: string[] }
const clusterDoc = ({ version, pods, endpoint, sans }: Settings): Obj => ({ apiServer: sans.length ? { certSANs: sans } : {}, apiVersion: 'kubeadm.k8s.io/v1beta4', caCertificateValidityPeriod: '87600h0m0s', certificateValidityPeriod: '8760h0m0s', certificatesDir: PKI, clusterName: 'kubernetes', ...(endpoint && { controlPlaneEndpoint: endpoint }), controllerManager: {}, dns: {}, encryptionAlgorithm: 'RSA-2048', etcd: { local: { dataDir: '/var/lib/etcd' } }, imageRepository: 'registry.k8s.io', kind: 'ClusterConfiguration', kubernetesVersion: version, networking: { dnsDomain: 'cluster.local', ...(pods && { podSubnet: pods }), serviceSubnet: '10.96.0.0/12' }, proxy: {}, scheduler: {} });
function put(k: Cluster, kind: string, name: string, namespace: string, data: Obj, more: Obj = {}, at_ = k.at) {
  const had = find(k, kind, name, namespace);
  if (had) { (had as unknown as Obj).data = data; return had; }
  return add(k, { apiVersion: 'v1', kind, metadata: { name, namespace }, data, ...more } as unknown as Parameters<typeof add>[1], at_);
}
const serverOf = (endpoint?: string) => `https://${endpoint ? /:\d+$/.test(endpoint) ? endpoint : `${endpoint}:6443` : `${NODES.cp01}:6443`}`;
export function uploadConfig(k: Cluster, cp: Machine, settings: Settings, at_ = k.at) {
  put(k, 'ConfigMap', 'kubeadm-config', 'kube-system', { ClusterConfiguration: writeYaml(clusterDoc(settings)) }, {}, at_);
  put(k, 'ConfigMap', 'kubelet-config', 'kube-system', { kubelet: cp.text('/var/lib/kubelet/config.yaml') || KUBELET_CONFIG }, {}, at_);
  put(k, 'ConfigMap', 'cluster-info', 'kube-public', { kubeconfig: `apiVersion: v1\nclusters:\n- cluster:\n    certificate-authority-data: ${embed(cp.text(`${PKI}/ca.crt`))}\n    server: ${serverOf(settings.endpoint)}\n  name: ""\ncontexts: null\ncurrent-context: ""\nkind: Config\nusers: null\n` }, {}, at_);
}
function settingsIn(k: Cluster): Settings | null {
  const text = (find(k, 'ConfigMap', 'kubeadm-config', 'kube-system') as unknown as { data?: Record<string, string> } | undefined)?.data?.ClusterConfiguration;
  return text ? settingsOf(readYaml(text)[0] as Obj) : null;
}
const settingsOf = (doc: Obj): Settings => { const net = isMap(doc.networking) ? doc.networking : {}, api = isMap(doc.apiServer) ? doc.apiServer : {}; return { version: String(doc.kubernetesVersion ?? ''), ...(net.podSubnet && { pods: String(net.podSubnet) }), ...(doc.controlPlaneEndpoint && { endpoint: String(doc.controlPlaneEndpoint) }), sans: Array.isArray(api.certSANs) ? api.certSANs.map(String) : [] }; };
const READING = (what: string) => `[${what}] Reading configuration from the "kubeadm-config" ConfigMap in namespace "kube-system"...\n[${what}] Use 'kubeadm init phase upload-config kubeadm --config your-config-file' to re-upload it.\n`;
// The cluster as admin.conf opens it.
function live(ctx: Ctx, path = '/etc/kubernetes/admin.conf'): Cluster {
  const { m } = ctx, k = cluster(m);
  try { m.fs.read(path, ctx.sh.cred, ctx.sh.cwd); } catch (error) { if (error instanceof FsError) throw new Fatal(`failed to load admin kubeconfig: open ${path}: ${error.message.toLowerCase()}`); throw error; }
  const config = readConfig(m, path), shut = k ? GATES.map(ask => ask(m, k)).find(Boolean) : 'x', dial = `Get "${config?.server ?? 'https://localhost:8080'}/api/v1/namespaces/kube-system/configmaps/kubeadm-config?timeout=10s"`;
  if (!k || shut) throw new Fatal(`error execution phase preflight: ${dial}: ${shut?.startsWith('Unable to connect to the server: ') ? shut.slice(32) : `dial tcp ${NODES.cp01}:6443: connect: connection refused`}`);
  if (config?.cert && config.cert.until < m.now()) throw new Fatal(`${dial}: Unauthorized`);
  return k;
}

// ---- Settings files ----
function readConfigFile(ctx: Ctx, path: string): Record<string, Obj> {
  let docs: Value[];
  try { docs = readYaml(ctx.m.fs.read(path, ctx.sh.cred, ctx.sh.cwd)); } catch (error) { if (error instanceof FsError) throw new Fatal(`unable to read config from "${path}" : open ${path}: ${error.message.toLowerCase()}`); if (error instanceof YamlError) throw new Fatal(`error converting YAML to JSON: ${error.message}`); throw error; }
  const out: Record<string, Obj> = {};
  for (const doc of docs) {
    if (!isMap(doc)) continue;
    const { apiVersion = '', kind = '' } = doc as { apiVersion?: string; kind?: string };
    if (!kind) throw new Fatal('invalid configuration for GroupVersionKind /, Kind=: kind and apiVersion is mandatory information that must be specified');
    if (/^kubeadm\.k8s\.io\/v1beta[12]$/.test(apiVersion)) throw new Fatal(`your configuration file uses an old API spec: "${apiVersion}" (kind: "${kind}"). Please use kubeadm v1.22 instead and run 'kubeadm config migrate --old-config old.yaml --new-config new.yaml', which will write the new, similar spec using a newer API version.`);
    if (!/^(kubeadm\.k8s\.io\/v1beta[34]|kubelet\.config\.k8s\.io\/v1beta1|kubeproxy\.config\.k8s\.io\/v1alpha1)$/.test(apiVersion) || !/^(Init|Cluster|Join|Kubelet|KubeProxy|Reset|Upgrade)Configuration$/.test(kind)) throw new Fatal(`no kind "${kind}" is registered for version "${apiVersion}" in scheme "k8s.io/kubernetes/cmd/kubeadm/app/apis/kubeadm/scheme/scheme.go:35"`);
    if (/v1beta3$/.test(apiVersion)) ctx.err(`W your configuration file uses a deprecated API spec: "${apiVersion}" (kind: "${kind}"). Please use 'kubeadm config migrate --old-config old.yaml --new-config new.yaml', which will write the new, similar spec using a newer API version.\n`);
    const known: Record<string, string> = { InitConfiguration: 'bootstrapTokens certificateKey dryRun localAPIEndpoint nodeRegistration patches skipPhases timeouts', ClusterConfiguration: 'apiServer caCertificateValidityPeriod certificateValidityPeriod certificatesDir clusterName controlPlaneEndpoint controllerManager dns encryptionAlgorithm etcd featureGates imageRepository kubernetesVersion networking proxy scheduler', JoinConfiguration: 'caCertPath controlPlane discovery dryRun nodeRegistration patches skipPhases timeouts' };
    const odd = known[kind] && Object.keys(doc).find(key => !['apiVersion', 'kind', ...known[kind].split(' ')].includes(key));
    if (odd) throw new Fatal(`error unmarshaling configuration schema.GroupVersionKind{Group:"kubeadm.k8s.io", Version:"${apiVersion.split('/')[1]}", Kind:"${kind}"}: strict decoding error: unknown field "${odd}"`);
    out[kind] = doc;
  }
  return out;
}

// ---- What has to be so before anything is done ----
interface Check { name: string; says: string; warns?: true }
const file = (path: string, there = false): string => `File${there ? 'Existing' : 'Available'}-${path.replace(/[/.]/g, c => c === '/' ? '-' : c)}`;
function checksOf(ctx: Ctx, how: 'init' | 'join' | 'control', version: string): Check[] {
  const { m } = ctx, out: Check[] = [], bad = (name: string, says: string) => { out.push({ name, says }); }, warn = (name: string, says: string) => { out.push({ name, says, warns: true }); };
  const taken = (port: number) => { const own = (one: { pid?: number }) => one.pid !== undefined && m.procs.has(one.pid); return listeners(m).some(one => one.port === port && own(one)) || (port === 10250 && findUnit(m, 'kubelet')?.active === 'active'); };
  if (!m.fs.has('/usr/bin/kubelet')) bad('KubeletVersion', "couldn't get kubelet version: cannot execute 'kubelet --version': executable file not found in $PATH");
  else { const has = versionOn(m, 'kubelet'); if (minor(has) > minor(version)) bad('KubeletVersion', `the kubelet version is higher than the control plane version. This is not a supported version skew and may lead to a malfunctional cluster. Kubelet version: "${has.slice(1)}" Control plane version: "${version.slice(1)}"`); }
  if (findUnit(m, 'kubelet')?.enabled === 'disabled') warn('Service-Kubelet', "kubelet service is not enabled, please run 'systemctl enable kubelet.service'");
  if (how !== 'join') for (const port of [6443, 10259, 10257]) if (taken(port)) bad(`Port-${port}`, `Port ${port} is in use`);
  if (how !== 'join') for (const part of ['kube-apiserver', 'kube-controller-manager', 'kube-scheduler', 'etcd']) if (m.fs.has(`${MANIFESTS}/${part}.yaml`)) bad(file(`${MANIFESTS.slice(0)}/${part}.yaml`), `${MANIFESTS}/${part}.yaml already exists`);
  if (how !== 'init') { const dir = m.fs.has(MANIFESTS); if (how === 'join' && dir?.type === 'd' && m.fs.list(dir).length) bad(`DirAvailable-${MANIFESTS.replaceAll('/', '-')}`, `${MANIFESTS} is not empty`); if (m.fs.has('/etc/kubernetes/kubelet.conf')) bad(file('/etc/kubernetes/kubelet.conf'), '/etc/kubernetes/kubelet.conf already exists'); }
  if (m.text('/proc/sys/net/ipv4/ip_forward').trim() !== '1') bad('FileContent--proc-sys-net-ipv4-ip_forward', '/proc/sys/net/ipv4/ip_forward contents are not set to 1');
  if (swap(m).areas.length) warn('Swap', 'swap is supported for cgroup v2 only. The kubelet must be properly configured to use swap. Please refer to https://kubernetes.io/docs/concepts/architecture/nodes/#swap-memory, or disable swap on the node');
  if (taken(10250)) bad('Port-10250', 'Port 10250 is in use');
  if (how === 'join' && m.fs.has(`${PKI}/ca.crt`)) bad(file(`${PKI}/ca.crt`), `${PKI}/ca.crt already exists`);
  if (how !== 'join') { if (taken(2379)) bad('Port-2379', 'Port 2379 is in use'); if (taken(2380)) bad('Port-2380', 'Port 2380 is in use'); const data = m.fs.has('/var/lib/etcd'); if (data?.type === 'd' && m.fs.list(data).length) bad('DirAvailable--var-lib-etcd', '/var/lib/etcd is not empty'); }
  return out;
}
function preflight(ctx: Ctx, flags: Flags, how: 'init' | 'join' | 'control', version: string) {
  const { m } = ctx, spared = (flags['ignore-preflight-errors'] ?? '').toLowerCase().split(',').filter(Boolean), socket = (flags['cri-socket'] ?? 'unix:///var/run/containerd/containerd.sock').replace(/^unix:\/\//, '');
  ctx.out('[preflight] Running pre-flight checks\n');
  const mute = noRuntime(m, socket);
  if (mute) throw new Fatal(`error execution phase preflight: [preflight] Some fatal errors occurred:\n\tfailed to create new CRI runtime service: validate service connection: validate CRI v1 runtime API for endpoint "unix://${socket}": ${mute}${NOTE}`);
  const found = checksOf(ctx, how, version), free = (one: Check) => one.warns || spared.includes('all') || spared.includes(one.name.toLowerCase()), bad = found.filter(one => !free(one));
  for (const one of found) if (free(one)) ctx.err(`\t[WARNING ${one.name}]: ${one.says}\n`);
  if (bad.length) throw new Fatal(`error execution phase preflight: [preflight] Some fatal errors occurred:\n${bad.map(one => `\t[ERROR ${one.name}]: ${one.says}\n`).join('')}${NOTE}`);
}

// ---- Certificates, kubeconfigs, manifests ----
const listOf = (cert: Cert | null, kind: 'DNS' | 'IP') => (cert?.sans ?? []).filter(one => one.startsWith(kind)).map(one => one.replace(/^[^:]*:/, '').replace('0:0:0:0:0:0:0:1', '::1')).join(' ');
const ORDER = ['ca', 'apiserver', 'apiserver-kubelet-client', 'front-proxy-ca', 'front-proxy-client', 'etcd-ca', 'etcd-server', 'etcd-peer', 'etcd-healthcheck-client', 'apiserver-etcd-client'];
const pathOf = (name: string) => (AUTHORITIES[name] ?? CERTS[name]).file;
function tellCerts(ctx: Ctx, had: Set<string>, names = ORDER) {
  for (const name of names) {
    const path = pathOf(name), cert = certAt(ctx.m, `${PKI}/${path}.crt`);
    ctx.out(had.has(name) ? `[certs] Using existing ${path} certificate authority\n` : `[certs] Generating "${path}" certificate and key\n`);
    if (/^(apiserver|etcd-server|etcd-peer)$/.test(name)) ctx.out(`[certs] ${path} serving cert is signed for DNS names [${listOf(cert, 'DNS')}] and IPs [${listOf(cert, 'IP')}]\n`);
  }
}
const extraOf = ({ endpoint, sans }: Settings) => [...new Set([...(endpoint ? [endpoint.replace(/:\d+$/, '')] : []), ...sans])].filter(one => one !== NODES.cp01).map(one => /^\d+(\.\d+){3}$/.test(one) ? `IP Address:${one}` : `DNS:${one}`);
const planeOf = (m: Machine, { version, pods }: Settings): Plane => ({ node: m.hostname, ip: NODES[m.hostname], version, pods: pods ?? '', etcd: etcdOf(versionOn(m, 'kubeadm')) });
// Without --pod-network-cidr the controllers hand out no addresses to the nodes.
const manifest = (part: Part, plane: Plane) => { const text = manifestOf(part, plane); return plane.pods ? text : text.replace(/^ +- --(allocate-node-cidrs|cluster-cidr)=.*\n/gm, ''); };
const kubeletConf = (ctx: Ctx, server: string) => { enrol(ctx.m, server, ctx.m.now()); };
async function startKubelet(ctx: Ctx, phase: string) {
  const { m } = ctx;
  ctx.out('[kubelet-check] Waiting for a healthy kubelet at http://127.0.0.1:10248/healthz. This can take up to 4m0s\n');
  stopUnit(m, 'kubelet'); await settle(); startUnit(m, 'kubelet'); await settle();
  await ctx.sh.wait(1);
  if (findUnit(m, 'kubelet')?.active === 'active') { ctx.out(`[kubelet-check] The kubelet is healthy after ${seconds(m, 1)}\n`); return; }
  // The real one tries for four minutes; here it is known at once.
  await ctx.sh.wait(4);
  ctx.out(`[kubelet-check] The kubelet is not healthy after 4m0.000${random(m, 3, '123456789')}s\n\nUnfortunately, an error has occurred, likely caused by:\n\t- The kubelet is not running\n\t- The kubelet is unhealthy due to a misconfiguration of the node in some way (required cgroups disabled)\n\nIf you are on a systemd-powered system, you can try to troubleshoot the error with the following commands:\n\t- 'systemctl status kubelet'\n\t- 'journalctl -xeu kubelet'\n\n`);
  throw new Fatal(`error execution phase ${phase}: failed while waiting for the kubelet to start: The HTTP call equal to 'curl -sSL http://127.0.0.1:10248/healthz' returned error: Get "http://127.0.0.1:10248/healthz": dial tcp 127.0.0.1:10248: connect: connection refused\n`);
}

// ---- Tokens ----
interface Token { data?: Record<string, string>; metadata: { name: string } }
const TOKEN = /^([a-z0-9]{6})\.([a-z0-9]{16})$/;
function writeToken(k: Cluster, token: string, ttl: number, description?: string) {
  const [, id, secret] = TOKEN.exec(token)!;
  put(k, 'Secret', `bootstrap-token-${id}`, 'kube-system', Object.fromEntries(Object.entries({ 'auth-extra-groups': 'system:bootstrappers:kubeadm:default-node-token', ...(description && { description }), ...(ttl && { expiration: iso(k.at + ttl) }), 'token-id': id, 'token-secret': secret, 'usage-bootstrap-authentication': 'true', 'usage-bootstrap-signing': 'true' }).map(([key, value]) => [key, btoa(value)])), { type: 'bootstrap.kubernetes.io/token' });
}
const tokensOf = (k: Cluster) => (all(k, 'Secret', 'kube-system') as unknown as Token[]).filter(one => one.metadata.name.startsWith('bootstrap-token-')).map(({ data = {} }) => { const of = (key: string) => atob(data[key] ?? ''); return { token: `${of('token-id')}.${of('token-secret')}`, until: of('expiration') ? Date.parse(of('expiration')) : Infinity, description: of('description') }; }).filter(one => one.until > k.at);
const pin = (ca: Cert) => `sha256:${hashOf(`public ${ca.key}`, 64)}`;
const joinLine = (k: Cluster, cp: Machine, token: string, broken = false) => `kubeadm join ${serverOf(settingsIn(k)?.endpoint).slice(8)} --token ${token} ${broken ? '\\\n\t' : ''}--discovery-token-ca-cert-hash ${pin(certAt(cp, `${PKI}/ca.crt`)!)} `;
const ttlOf = (text = '24h0m0s') => { if (/^0s?$/.test(text)) return 0; const n = '(\\d+\\.?\\d*|\\.\\d+)', hit = new RegExp(`^(?:${n}h)?(?:${n}m)?(?:${n}s)?$`).exec(text); if (!hit || !text) throw new Fatal(`invalid argument "${text}" for "--ttl" flag: time: invalid duration "${text}"`); return (Number(hit[1] ?? 0) * 3600 + Number(hit[2] ?? 0) * 60 + Number(hit[3] ?? 0)) * 1000; };
const sealed = (key: string) => btoa(`encrypted ${hashOf(`certificate key ${key}`, 40)}`);
const uploadCerts = (k: Cluster, key: string) => { put(k, 'Secret', 'kubeadm-certs', 'kube-system', Object.fromEntries(['ca.crt', 'ca.key', 'etcd-ca.crt', 'etcd-ca.key', 'front-proxy-ca.crt', 'front-proxy-ca.key', 'sa.key', 'sa.pub'].map(name => [name, sealed(key)])), { type: 'Opaque' }).metadata.creationTimestamp = iso(k.at); };
// What the token cleaner of the controllers takes away: tokens whose time is up, and the certificates two hours after they were uploaded.
const spent = (k: Cluster, t: Thing) => t.kind === 'Secret' && t.metadata.namespace === 'kube-system' && (t.metadata.name === 'kubeadm-certs' ? k.at - Date.parse(t.metadata.creationTimestamp) > 7_200_000 : t.type === 'bootstrap.kubernetes.io/token' && !!t.data?.expiration && Date.parse(atob(t.data.expiration)) <= k.at);
CONTROLLERS.push(k => { if (!k.statics || !k.things.some(t => spent(k, t))) return false; k.things = k.things.filter(t => !spent(k, t)); return true; });
const checkKey = (key: string) => { if (!/^[0-9a-f]{64}$/.test(key)) throw new Fatal('error execution phase upload-certs: error uploading certs: certificate key must be 32 bytes, hex encoded'); return key; };

// ---- init ----
const INIT = 'pod-network-cidr control-plane-endpoint apiserver-advertise-address apiserver-cert-extra-sans kubernetes-version service-cidr token token-ttl certificate-key node-name image-repository service-dns-domain';
function initSettings(ctx: Ctx, flags: Flags): Settings & { files: Record<string, Obj> } {
  const { m } = ctx, files = flags.config ? readConfigFile(ctx, flags.config) : {}, mix = Object.keys(flags).filter(flag => !['config', 'ignore-preflight-errors', 'upload-certs', 'certificate-key', 'v', 'cri-socket'].includes(flag));
  if (flags.config && mix.length) throw new Fatal(`can not mix '--config' with arguments [${mix.join(' ')}]`);
  const own = files.ClusterConfiguration ? settingsOf(files.ClusterConfiguration) : { version: '', sans: [] } as Settings, mine = versionOn(m, 'kubeadm');
  const asked = flags['kubernetes-version'] ?? own.version, version = !asked || /^stable/.test(asked) ? mine : `v${asked.replace(/^v/, '')}`, net = isMap(files.ClusterConfiguration?.networking) ? files.ClusterConfiguration.networking : {};
  if (!RELEASES.includes(version.slice(1))) throw cannot(`Kubernetes ${version} `);
  if (minor(version) > minor(mine)) throw new Fatal(`error execution phase preflight: [preflight] Some fatal errors occurred:\n\t[ERROR KubernetesVersion]: Kubernetes version is greater than kubeadm version. Please consider to upgrade kubeadm. Kubernetes version: ${version.slice(1)}. Kubeadm version: ${mine.slice(1).replace(/\.\d+$/, '.x')}\n${NOTE}`);
  for (const [flag, value, usual] of [['--service-cidr', flags['service-cidr'] ?? net.serviceSubnet, '10.96.0.0/12'], ['--service-dns-domain', flags['service-dns-domain'] ?? net.dnsDomain, 'cluster.local'], ['--image-repository', flags['image-repository'] ?? files.ClusterConfiguration?.imageRepository, 'registry.k8s.io'], ['--node-name', flags['node-name'], m.hostname]] as const) if (value && value !== usual) throw cannot(`既定と違う ${flag} `);
  passedOver(files, m.hostname);
  const pods = flags['pod-network-cidr'] ?? own.pods, endpoint = flags['control-plane-endpoint'] ?? own.endpoint, at = isMap(files.InitConfiguration?.localAPIEndpoint) ? files.InitConfiguration.localAPIEndpoint.advertiseAddress : undefined, advertise = String(flags['apiserver-advertise-address'] ?? at ?? NODES[m.hostname]);
  if (pods && !/^\d+(\.\d+){3}\/\d+$/.test(pods)) throw new Fatal(`podSubnet: Invalid value: "${pods}": couldn't parse subnet`);
  if (advertise !== NODES[m.hostname]) throw advertise === '1.2.3.4' ? new Fatal(`error execution phase preflight: couldn't validate the advertise address ${advertise} (kubeadm config print init-defaults の見本のままです。このノードのアドレスに直してください)`) : cannot(`このノードのものではない --apiserver-advertise-address（${advertise}） `);
  return { version, ...(pods && { pods }), ...(endpoint && { endpoint }), sans: flags['apiserver-cert-extra-sans']?.split(',') ?? own.sans, files };
}
// Settings of a file that this imitation does not act on are told, never passed over.
function passedOver(files: Record<string, Obj>, host: string) {
  const deep = (doc: Obj | undefined, ...path: string[]): Value | undefined => path.reduce<Value | undefined>((v, key) => isMap(v) ? v[key] : undefined, doc), full = (value: Value | undefined) => value !== undefined && value !== null && !(isMap(value) && !Object.keys(value).length);
  const c = files.ClusterConfiguration, odd = [...['controllerManager', 'scheduler', 'dns', 'proxy', 'featureGates'].filter(key => full(c?.[key])), ...Object.keys(isMap(c?.apiServer) ? c.apiServer : {}).filter(key => key !== 'certSANs').map(key => `apiServer.${key}`), ...(deep(c, 'etcd', 'external') ? ['etcd.external'] : [])];
  for (const doc of [files.InitConfiguration, files.JoinConfiguration]) {
    if (deep(doc, 'nodeRegistration', 'name') !== undefined && deep(doc, 'nodeRegistration', 'name') !== host) odd.push(`nodeRegistration.name（このノードの名前は ${host}）`);
    for (const key of ['taints', 'kubeletExtraArgs']) if (full(deep(doc, 'nodeRegistration', key))) odd.push(`nodeRegistration.${key}`);
    for (const key of ['patches', 'skipPhases', 'dryRun']) if (full(doc?.[key])) odd.push(key);
  }
  if (odd.length) throw cannot(`設定ファイルの ${odd.join('、')} `);
}
const RBAC = '[bootstrap-token] Configured RBAC rules to allow Node Bootstrap tokens to get nodes\n[bootstrap-token] Configured RBAC rules to allow Node Bootstrap tokens to post CSRs in order for nodes to get long term certificate credentials\n[bootstrap-token] Configured RBAC rules to allow the csrapprover controller automatically approve CSRs from a Node Bootstrap Token\n[bootstrap-token] Configured RBAC rules to allow certificate rotation for all node client certificates in the cluster\n[bootstrap-token] Creating the "cluster-info" ConfigMap in the "kube-public" namespace\n[kubelet-finalize] Updating "/etc/kubernetes/kubelet.conf" to point to a rotatable kubelet client certificate and key\n';
async function init(ctx: Ctx, args: string[]) {
  if (args[0] === 'phase') return phase(ctx, args.slice(1));
  const { flags } = parse('init', args, INIT, `upload-certs skip-token-print ${PLAIN}`), { m } = ctx;
  if (flags['dry-run']) throw cannot('init の --dry-run ');
  const { files, ...settings } = initSettings(ctx, flags), { version, endpoint } = settings, now = () => m.now();
  root(ctx);
  if (m.hostname !== 'cp01') throw new Fatal('kubeadm: 練習用の環境では、kubeadm init は cp01 でだけ使えます', 2);
  if (!flags['kubernetes-version'] && !files.ClusterConfiguration?.kubernetesVersion) askNewest(ctx);
  ctx.out(`[init] Using Kubernetes version: ${version}\n`);
  preflight(ctx, flags, 'init', version);
  ctx.out("[preflight] Pulling images required for setting up a Kubernetes cluster\n[preflight] This might take a minute or two, depending on the speed of your internet connection\n[preflight] You can also perform this action beforehand using 'kubeadm config images pull'\n");
  await ctx.sh.wait(2);
  const had = new Set(Object.keys(AUTHORITIES).filter(name => certAt(m, `${PKI}/${pathOf(name)}.crt`))), server = serverOf(endpoint), plane = planeOf(m, settings);
  makePki(m, m.hostname, plane.ip, server, now(), extraOf(settings));
  ctx.out(`[certs] Using certificateDir folder "${PKI}"\n`); tellCerts(ctx, had); ctx.out('[certs] Generating "sa" key and public key\n');
  ctx.out(`[kubeconfig] Using kubeconfig folder "/etc/kubernetes"\n${['admin.conf', 'super-admin.conf', 'kubelet.conf', 'controller-manager.conf', 'scheduler.conf'].map(name => `[kubeconfig] Writing "${name}" kubeconfig file\n`).join('')}`);
  for (const part of PARTS) m.put(`${MANIFESTS}/${part}.yaml`, manifest(part, plane), { mode: 0o600 });
  ctx.out(`[etcd] Creating static Pod manifest for local etcd in "${MANIFESTS}"\n[control-plane] Using manifest folder "${MANIFESTS}"\n${PARTS.slice(1).map(part => `[control-plane] Creating static Pod manifest for "${part}"\n`).join('')}`);
  kubeletConf(ctx, server);
  const kubelet = files.KubeletConfiguration;
  if (kubelet) m.put('/var/lib/kubelet/config.yaml', writeYaml({ ...readYaml(KUBELET_CONFIG)[0] as Obj, ...kubelet }));
  ctx.out(`[kubelet-start] Writing kubelet environment file with flags to file "/var/lib/kubelet/kubeadm-flags.env"\n[kubelet-start] Writing kubelet configuration to file "/var/lib/kubelet/config.yaml"\n[kubelet-start] Starting the kubelet\n[wait-control-plane] Waiting for the kubelet to boot up the control plane as static Pods from directory "${MANIFESTS}"\n`);
  await startKubelet(ctx, 'wait-control-plane');
  ctx.out(`[control-plane-check] Waiting for healthy control plane components. This can take up to 4m0s\n[control-plane-check] Checking kube-apiserver at https://${plane.ip}:6443/livez\n[control-plane-check] Checking kube-controller-manager at https://127.0.0.1:10257/healthz\n[control-plane-check] Checking kube-scheduler at https://127.0.0.1:10259/livez\n`);
  await ctx.sh.wait(3);
  ctx.out(`[control-plane-check] kube-controller-manager is healthy after ${seconds(m, 1)}\n[control-plane-check] kube-scheduler is healthy after ${seconds(m, 2)}\n`);
  await ctx.sh.wait(1);
  ctx.out(`[control-plane-check] kube-apiserver is healthy after ${seconds(m, 4)}\n`);
  const host = endpoint?.replace(/:\d+$/, ''), way = host && lookup(m, host);
  if (host && way !== NODES.cp01) throw new Fatal(`error execution phase upload-config/kubeadm: error uploading the kubeadm ClusterConfiguration: Get "${server}/api/v1/namespaces/kube-system/configmaps/kubeadm-config?timeout=10s": dial tcp${way ? ` ${way}:6443: connect: connection refused` : `: lookup ${host} on 127.0.0.53:53: no such host`}`);
  const k = raiseFrom(m, settings, plane), token = flags.token ?? tokenIn(files) ?? newToken(m), key = flags['certificate-key'] ?? (files.InitConfiguration?.certificateKey as string | undefined);
  if (!TOKEN.test(token)) throw new Fatal(`the bootstrap token "${token}" is invalid: the bootstrap token must match the regular expression "\\\\A([a-z0-9]{6})\\\\.([a-z0-9]{16})\\\\z"`);
  writeToken(k, token, ttlOf(flags['token-ttl']), "The default bootstrap token generated by 'kubeadm init'.");
  ctx.out('[upload-config] Storing the configuration used in ConfigMap "kubeadm-config" in the "kube-system" Namespace\n[kubelet] Creating a ConfigMap "kubelet-config" in namespace kube-system with the configuration for the kubelets in the cluster\n');
  const certKey = flags['upload-certs'] ? checkKey(key ?? random(m, 64)) : undefined;
  if (certKey) { uploadCerts(k, certKey); ctx.out(`[upload-certs] Storing the certificates in Secret "kubeadm-certs" in the "kube-system" Namespace\n[upload-certs] Using certificate key:\n${certKey}\n`); } else ctx.out('[upload-certs] Skipping phase. Please see --upload-certs\n');
  ctx.out(`[mark-control-plane] Marking the node ${m.hostname} as control-plane by adding the labels: [node-role.kubernetes.io/control-plane node.kubernetes.io/exclude-from-external-load-balancers]\n[mark-control-plane] Marking the node ${m.hostname} as control-plane by adding the taints [node-role.kubernetes.io/control-plane:NoSchedule]\n[bootstrap-token] Using token: ${flags['skip-token-print'] ? '<value withheld>' : token}\n[bootstrap-token] Configuring bootstrap tokens, cluster-info ConfigMap, RBAC Roles\n${RBAC}[addons] Applied essential addon: CoreDNS\n[addons] Applied essential addon: kube-proxy\n`);
  ctx.out('\nYour Kubernetes control-plane has initialized successfully!\n\nTo start using your cluster, you need to run the following as a regular user:\n\n  mkdir -p $HOME/.kube\n  sudo cp -i /etc/kubernetes/admin.conf $HOME/.kube/config\n  sudo chown $(id -u):$(id -g) $HOME/.kube/config\n\nAlternatively, if you are the root user, you can run:\n\n  export KUBECONFIG=/etc/kubernetes/admin.conf\n\nYou should now deploy a pod network to the cluster.\nRun "kubectl apply -f [podnetwork].yaml" with one of the options listed at:\n  https://kubernetes.io/docs/concepts/cluster-administration/addons/\n\n');
  if (flags['skip-token-print']) return;
  const line = joinLine(k, m, token, true);
  if (endpoint) ctx.out(certKey ? `You can now join any number of control-plane nodes running the following command on each as root:\n\n  ${line}\\\n\t--control-plane --certificate-key ${certKey}\n\nPlease note that the certificate-key gives access to cluster sensitive data, keep it secret!\nAs a safeguard, uploaded-certs will be deleted in two hours; If necessary, you can use\n"kubeadm init phase upload-certs --upload-certs" to reload certs afterward.\n\n` : `You can now join any number of control-plane nodes by copying certificate authorities\nand service account keys on each node and then running the following as root:\n\n  ${line}\\\n\t--control-plane \n\n`);
  ctx.out(`Then you can join any number of worker nodes by running the following on each as root:\n\n${line}\n`);
}
const tokenIn = (files: Record<string, Obj>) => { const list = files.InitConfiguration?.bootstrapTokens; return Array.isArray(list) && isMap(list[0]) && list[0].token ? String(list[0].token) : undefined; };
// The new cluster, as it stands when kubeadm has its answer: one node, not ready for want of a network, CoreDNS waiting for that.
function raiseFrom(m: Machine, settings: Settings, plane: Plane): Cluster {
  const { world } = m, k = makeCluster(keeperOf(world), { born: m.now() - 14_000, only: m.hostname, version: plane.version });
  k.statics = { [m.hostname]: [] }; k.store = 'live'; k.stores = {};
  m.put('/var/lib/etcd/member/snap/db', 'etcd-db live\n', { mode: 0o600 }); Object.assign(m.fs.has('/var/lib/etcd')!, { mode: 0o700 });
  SWITCHES['metrics-server']?.run(k, ['off'], undefined as unknown as Ctx);
  plug(k, 'none');
  const from = find(k, 'Node', m.hostname)!.metadata.creationTimestamp;
  for (const t of k.things) if (t.metadata.creationTimestamp < from) t.metadata.creationTimestamp = from;
  uploadConfig(k, m, settings);
  observe(world, k, true);
  const etcd = k.statics[m.hostname].find(s => s.part === 'etcd');
  if (etcd) etcd.ran = podOfStatic(k, etcd, m.hostname)?.run?.containers[0].since;
  for (let n = 0; n < 6 && !find(k, 'Node', m.hostname)!.spec.taints?.some(t => /not-ready/.test(t.key)); n++) step(k);
  k.things = k.things.filter(t => t.kind !== 'Pod' || t.metadata.labels?.['k8s-app'] !== 'kube-dns');
  k.events = [];
  step(k); step(k);
  return k;
}

// ---- init phase ----
async function phase(ctx: Ctx, args: string[]) {
  const [what, ...rest] = args, { m } = ctx, { flags, words: [which = ''] } = parse(`init phase ${what}`, rest, INIT, 'upload-certs skip-certificate-key-print'), now = m.now();
  root(ctx);
  if (what === 'upload-certs') {
    if (!flags['upload-certs']) { ctx.out('[upload-certs] Skipping phase. Please see --upload-certs\n'); return; }
    const k = live(ctx), key = checkKey(flags['certificate-key'] ?? random(m, 64));
    uploadCerts(k, key); ctx.out(`[upload-certs] Storing the certificates in Secret "kubeadm-certs" in the "kube-system" Namespace\n[upload-certs] Using certificate key:\n${key}\n`);
    return;
  }
  const k = cluster(m), { files: _, ...asked } = initSettings(ctx, flags), settings = (k && settingsIn(k)) ?? asked, server = serverOf(settings.endpoint), ip = NODES[m.hostname], names = (list: string[]) => { if (which !== 'all' && !list.includes(which)) throw new Fatal(which ? `unknown command "${which}" for "kubeadm init phase ${what}"` : `練習用の kubeadm init phase ${what} で使えるもの: all、${list.join('、')}`, which ? 1 : 2); return which === 'all' ? list : [which]; };
  if (what === 'certs') {
    const had = new Set(Object.keys(AUTHORITIES).filter(name => certAt(m, `${PKI}/${pathOf(name)}.crt`)));
    for (const name of names([...ORDER, 'sa'])) {
      if (name === 'sa') continue;
      if (name in CERTS && certAt(m, `${PKI}/${pathOf(name)}.crt`)) { ctx.out(`[certs] Using existing ${pathOf(name)} certificate and key on disk\n`); continue; }
      if (name in CERTS) { if (!certAt(m, `${PKI}/${AUTHORITIES[CERTS[name].by].file}.crt`)) throw new Fatal(`error execution phase certs/${name}: couldn't load CA certificate ${AUTHORITIES[CERTS[name].by].file}: couldn't load the certificate file ${PKI}/${AUTHORITIES[CERTS[name].by].file}.crt: open ${PKI}/${AUTHORITIES[CERTS[name].by].file}.crt: no such file or directory`); makeCert(m, name, m.hostname, ip, now, extraOf(settings)); } else if (!had.has(name)) throw cannot(`init phase certs ${name}（認証局だけを作り直すこと） `);
      tellCerts(ctx, had, [name]);
    }
  } else if (what === 'kubeconfig') {
    for (const name of names(['admin', 'super-admin', 'kubelet', 'controller-manager', 'scheduler'])) {
      if (!certAt(m, `${PKI}/ca.crt`)) throw new Fatal(`error execution phase kubeconfig/${name}: couldn't load the certificate file ${PKI}/ca.crt: open ${PKI}/ca.crt: no such file or directory`);
      const path = `/etc/kubernetes/${name}.conf`;
      if (m.fs.has(path)) { ctx.out(`[kubeconfig] Using existing kubeconfig file: "${path}"\n`); continue; }
      ctx.out(`[kubeconfig] Writing "${name}.conf" kubeconfig file\n`);
      if (name === 'kubelet') m.put(path, kubeconfig({ server, ca: m.text(`${PKI}/ca.crt`), user: `system:node:${m.hostname}`, files: '/var/lib/kubelet/pki/kubelet-client-current.pem' }), { mode: 0o600 }); else makeConfig(m, `${name}.conf`, server, ip, now);
    }
  } else if (what === 'control-plane') {
    ctx.out(`[control-plane] Using manifest folder "${MANIFESTS}"\n`);
    for (const name of names(['apiserver', 'controller-manager', 'scheduler'])) { m.put(`${MANIFESTS}/kube-${name}.yaml`, manifest(`kube-${name}` as Part, planeOf(m, settings)), { mode: 0o600 }); ctx.out(`[control-plane] Creating static Pod manifest for "kube-${name}"\n`); }
  } else if (what === 'etcd') {
    if (which !== 'local') throw new Fatal('練習用の kubeadm init phase etcd で使えるもの: local', 2);
    m.put(`${MANIFESTS}/etcd.yaml`, manifest('etcd', planeOf(m, settings)), { mode: 0o600 }); ctx.out(`[etcd] Creating static Pod manifest for local etcd in "${MANIFESTS}"\n`);
  } else if (what === 'preflight') preflight(ctx, flags, 'init', settings.version);
  else throw cannot(`init phase ${what ?? ''}（使えるもの: preflight、certs、kubeconfig、etcd、control-plane、upload-certs） `);
}

// ---- join ----
async function join(ctx: Ctx, args: string[]) {
  const { flags, words } = parse('join', args, 'token discovery-token discovery-token-ca-cert-hash certificate-key node-name apiserver-advertise-address tls-bootstrap-token', `control-plane discovery-token-unsafe-skip-ca-verification ${PLAIN}`), { m } = ctx;
  if (words[0] === 'phase') throw cannot('join phase ');
  if (flags['dry-run']) throw cannot('join の --dry-run ');
  if (flags['node-name'] && flags['node-name'] !== m.hostname) throw cannot('既定と違う --node-name ');
  const files = flags.config ? readConfigFile(ctx, flags.config) : {};
  passedOver(files, m.hostname);
  const own = files.JoinConfiguration, from = isMap(own?.discovery) && isMap(own.discovery.bootstrapToken) ? own.discovery.bootstrapToken : {}, hashes = Array.isArray(from.caCertHashes) ? from.caCertHashes.map(String) : [];
  const at = words[0] ?? (from.apiServerEndpoint ? String(from.apiServerEndpoint) : ''), token = flags.token ?? flags['discovery-token'] ?? (from.token ? String(from.token) : ''), pins = flags['discovery-token-ca-cert-hash']?.split(',') ?? hashes, control = !!flags['control-plane'] || !!own?.controlPlane, certKey = flags['certificate-key'] ?? (isMap(own?.controlPlane) ? own.controlPlane.certificateKey as string | undefined : undefined);
  if (!token) throw new Fatal('discovery: Invalid value: "": bootstrapToken or file must be set');
  if (!at) throw new Fatal('discovery.bootstrapToken: Invalid value: "": APIServerEndpoint is not set');
  if (!TOKEN.test(token)) throw new Fatal(`discovery.bootstrapToken.token: Invalid value: "${token}": the bootstrap token is invalid`);
  if (!pins.length && !flags['discovery-token-unsafe-skip-ca-verification'] && !from.unsafeSkipCAVerification) throw new Fatal('discovery.bootstrapToken: Invalid value: "": using token-based discovery without caCertHashes can be unsafe. Set unsafeSkipCAVerification as true in your kubeadm config file or pass --discovery-token-unsafe-skip-ca-verification flag to continue');
  root(ctx);
  const [host, port = '6443'] = at.split(':'), mine = versionOn(m, 'kubeadm');
  preflight(ctx, flags, control ? 'control' : 'join', mine);
  await ctx.sh.wait(1);
  const got = reach(m, host, Number(port)), k = cluster(m)!, ip = lookup(m, host), cp = got.ok ? got.machine : undefined, who = "couldn't validate the identity of the API Server: ", ask = `error execution phase preflight: ${who}failed to request the cluster-info ConfigMap: Get "https://${at.includes(':') ? at : `${at}:6443`}/api/v1/namespaces/kube-public/configmaps/cluster-info?timeout=10s": dial tcp`;
  if (!ip) throw new Fatal(`${ask}: lookup ${host} on 127.0.0.53:53: no such host`);
  if (!got.ok || !cp || !k.statics || k.down['kube-apiserver'] || !certAt(cp, `${PKI}/ca.crt`)) throw new Fatal(`${ask} ${ip}:${port}: ${got.ok || got.why === 'refused' ? 'connect: connection refused' : 'i/o timeout'}`);
  const ca = certAt(cp, `${PKI}/ca.crt`)!, settings = settingsIn(k) ?? { version: k.version ?? PRACTICE.version, sans: [] }, known = tokensOf(k).find(one => one.token.startsWith(token.slice(0, 6)));
  if (!known) throw new Fatal(`error execution phase preflight: ${who}could not find a JWS signature in the cluster-info ConfigMap for token ID "${token.slice(0, 6)}"`);
  if (known.token !== token) throw new Fatal(`error execution phase preflight: ${who}failed to verify JWS signature of received cluster info object, can't trust this API Server`);
  if (pins.length && !pins.includes(pin(ca))) throw new Fatal(`error execution phase preflight: ${who}cluster CA found in cluster-info ConfigMap is invalid: none of the public keys "${pin(ca)}" are pinned`);
  ctx.out(READING('preflight'));
  if (minor(mine) > minor(settings.version) + 1 || minor(mine) < minor(settings.version)) ctx.err(`\t[WARNING] kubeadm ${mine} とクラスタ ${settings.version} の版が離れています\n`);
  const server = serverOf(settings.endpoint);
  if (control) {
    const why = !settings.endpoint ? "unable to add a new control plane instance to a cluster that doesn't have a stable controlPlaneEndpoint address" : !certKey && !certAt(m, `${PKI}/ca.crt`) ? `[failure loading certificate for CA: couldn't load the certificate file ${PKI}/ca.crt: open ${PKI}/ca.crt: no such file or directory, failure loading key for service account: couldn't load the private key file ${PKI}/sa.key: open ${PKI}/sa.key: no such file or directory, failure loading certificate for front-proxy CA: couldn't load the certificate file ${PKI}/front-proxy-ca.crt: open ${PKI}/front-proxy-ca.crt: no such file or directory, failure loading certificate for etcd CA: couldn't load the certificate file ${PKI}/etcd/ca.crt: open ${PKI}/etcd/ca.crt: no such file or directory]` : '';
    if (why) throw new Fatal(`error execution phase preflight: \nOne or more conditions for hosting a new control plane instance is not satisfied.\n\n${why}\n\nPlease ensure that:\n* The cluster has a stable controlPlaneEndpoint address.\n* The certificates that must be shared among control plane instances are provided.\n\n`);
    if (certKey) {
      const secret = find(k, 'Secret', 'kubeadm-certs', 'kube-system');
      if (!secret || spent(k, secret)) throw new Fatal('error execution phase control-plane-prepare/download-certs: error downloading certs: error downloading the secret: Secret "kubeadm-certs" was not found in the "kube-system" Namespace. This Secret might have expired. Please, run `kubeadm init phase upload-certs --upload-certs` on a control plane to generate a new one');
      if (secret.data?.['ca.key'] !== sealed(certKey)) throw new Fatal('error execution phase control-plane-prepare/download-certs: error downloading certs: error decrypting certificate: cipher: message authentication failed');
      for (const path of ['ca', 'etcd/ca', 'front-proxy-ca']) for (const end of ['crt', 'key']) m.put(`${PKI}/${path}.${end}`, cp.text(`${PKI}/${path}.${end}`), { mode: end === 'key' ? 0o600 : 0o644 });
      for (const name of ['sa.key', 'sa.pub']) m.put(`${PKI}/${name}`, cp.text(`${PKI}/${name}`), { mode: 0o600 });
      ctx.out('[preflight] Running pre-flight checks before initializing the new control plane instance\n[preflight] Pulling images required for setting up a Kubernetes cluster\n[download-certs] Downloading the certificates in Secret "kubeadm-certs" in the "kube-system" Namespace\n');
    }
    const keep = { key: m.text(`${PKI}/sa.key`), pub: m.text(`${PKI}/sa.pub`) }, had = new Set(Object.keys(AUTHORITIES)), plane = planeOf(m, settings);
    makePki(m, m.hostname, NODES[m.hostname], server, m.now(), extraOf(settings)); m.put(`${PKI}/sa.key`, keep.key, { mode: 0o600 }); m.put(`${PKI}/sa.pub`, keep.pub);
    if (m.fs.has('/etc/kubernetes/super-admin.conf')) m.fs.unlink('/etc/kubernetes/super-admin.conf', ROOT);
    ctx.out(`[certs] Using certificateDir folder "${PKI}"\n`); tellCerts(ctx, had, ORDER.filter(name => name in CERTS)); ctx.out(`[certs] Valid certificates and keys now exist in "${PKI}"\n[certs] Using the existing "sa" key\n[kubeconfig] Generating kubeconfig files\n[kubeconfig] Using kubeconfig folder "/etc/kubernetes"\n${['admin.conf', 'controller-manager.conf', 'scheduler.conf'].map(name => `[kubeconfig] Writing "${name}" kubeconfig file\n`).join('')}[control-plane] Using manifest folder "${MANIFESTS}"\n${PARTS.slice(1).map(part => `[control-plane] Creating static Pod manifest for "${part}"\n`).join('')}[check-etcd] Checking that the etcd cluster is healthy\n`);
    writeManifests(m, plane);
    m.put(`${MANIFESTS}/etcd.yaml`, m.text(`${MANIFESTS}/etcd.yaml`).replace(/(--initial-cluster=)(\S+)/, (_, flag: string) => `${flag}${[...new Set([...controls(k), m.hostname])].map(name => `${name}=https://${NODES[name]}:2380`).join(',')}`).replace(/( +)- (--initial-cluster=\S+)\n/, '$1- $2\n$1- --initial-cluster-state=existing\n'), { mode: 0o600 });
    k.pulled[`${m.hostname} registry.k8s.io/etcd:${plane.etcd}`] = true;
  } else m.put(`${PKI}/ca.crt`, cp.text(`${PKI}/ca.crt`));
  kubeletConf(ctx, server);
  ctx.out('[kubelet-start] Writing kubelet configuration to file "/var/lib/kubelet/config.yaml"\n[kubelet-start] Writing kubelet environment file with flags to file "/var/lib/kubelet/kubeadm-flags.env"\n[kubelet-start] Starting the kubelet\n');
  delete k.health[m.hostname]?.wiped;
  await startKubelet(ctx, 'kubelet-start');
  ctx.out('[kubelet-start] Waiting for the kubelet to perform the TLS Bootstrap\n');
  await ctx.sh.wait(1);
  if (!find(k, 'Node', m.hostname)) register(m, k, control);
  const node = find(k, 'Node', m.hostname)!;
  if (control) { node.metadata.labels = { ...node.metadata.labels, 'node-role.kubernetes.io/control-plane': '' }; if (!node.spec.taints?.some(t => t.key === 'node-role.kubernetes.io/control-plane')) node.spec.taints = [...(node.spec.taints ?? []), { effect: 'NoSchedule', key: 'node-role.kubernetes.io/control-plane' }]; }
  step(k); observe(m.world, k);
  if (!control) { ctx.out("\nThis node has joined the cluster:\n* Certificate signing request was sent to apiserver and a response was received.\n* The Kubelet was informed of the new secure connection details.\n\nRun 'kubectl get nodes' on the control-plane to see this node join the cluster.\n\n"); return; }
  ctx.out(`[etcd] Announced new etcd member joining to the existing etcd cluster\n[etcd] Creating static Pod manifest for "etcd"\n[etcd] Waiting for the new etcd member to join the cluster. This can take up to 40s\n[mark-control-plane] Marking the node ${m.hostname} as control-plane by adding the labels: [node-role.kubernetes.io/control-plane node.kubernetes.io/exclude-from-external-load-balancers]\n[mark-control-plane] Marking the node ${m.hostname} as control-plane by adding the taints [node-role.kubernetes.io/control-plane:NoSchedule]\n\nThis node has joined the cluster and a new control plane instance was created:\n\n* Certificate signing request was sent to apiserver and approval was received.\n* The Kubelet was informed of the new secure connection details.\n* Control plane label and taint were applied to the new node.\n* The Kubernetes control plane instances scaled up.\n* A new etcd member was added to the local/stacked etcd cluster.\n\nTo start administering your cluster from this node, you need to run the following as a regular user:\n\n\tmkdir -p $HOME/.kube\n\tsudo cp -i /etc/kubernetes/admin.conf $HOME/.kube/config\n\tsudo chown $(id -u):$(id -g) $HOME/.kube/config\n\nRun 'kubectl get nodes' to see this node join the cluster.\n\n`);
}
const controls = (k: Cluster) => all(k, 'Node').filter(node => node.metadata.labels?.['node-role.kubernetes.io/control-plane'] !== undefined).map(node => node.metadata.name);

// ---- reset ----
export const NOTHING = (at: number): Cluster => ({ at, things: [], events: [], made: 0, ip: {}, service: 11, pulled: {}, health: {}, down: { etcd: 'refused', 'kube-apiserver': 'refused', 'kube-controller-manager': 'refused', 'kube-scheduler': 'refused' }, statics: {}, stores: {} });
const askYes = async (ctx: Ctx, prompt: string) => { let answer: string | null; if (ctx.in.tty) answer = await ctx.sh.host.ask(prompt); else { ctx.out(prompt); answer = await ctx.in.readLine(); ctx.out('\n'); } return /^y(es)?$/i.test(answer?.trim() ?? ''); };
async function reset(ctx: Ctx, args: string[]) {
  const { flags } = parse('reset', args, '', `force cleanup-tmp-dir ${PLAIN}`), { m } = ctx, k = cluster(m), name = m.hostname;
  root(ctx);
  if (flags['dry-run']) throw cannot('reset の --dry-run ');
  const control = !!m.fs.has('/etc/kubernetes/admin.conf');
  if (control && k && !k.down['kube-apiserver']) ctx.out(READING('reset')); else if (control) ctx.err('[reset] Unable to fetch the kubeadm-config ConfigMap from cluster: failed to get config map: connection refused\n');
  if (!flags.force) { ctx.err("[reset] WARNING: Changes made to this host by 'kubeadm init' or 'kubeadm join' will be reverted.\n"); if (!await askYes(ctx, '[reset] Are you sure you want to proceed? [y/N]: ')) throw new Fatal('error execution phase preflight: aborted reset operation'); }
  ctx.out('[preflight] Running pre-flight checks\n');
  await ctx.sh.wait(1);
  if (control) ctx.out('[reset] Deleted contents of the etcd data directory: /var/lib/etcd\n'); else ctx.out('[reset] No etcd config found. Assuming external etcd\n[reset] Please, manually reset etcd to prevent further issues\n');
  ctx.out('[reset] Stopping the kubelet service\n[reset] Unmounting mounted directories in "/var/lib/kubelet"\n');
  stopUnit(m, 'kubelet'); await settle();
  for (const path of ['/var/lib/etcd', MANIFESTS, '/var/lib/kubelet', PKI]) dropTree(m, path);
  m.fs.mkdirp(MANIFESTS); m.fs.mkdirp('/var/lib/kubelet');
  for (const conf of ['admin', 'super-admin', 'kubelet', 'bootstrap-kubelet', 'controller-manager', 'scheduler']) if (m.fs.has(`/etc/kubernetes/${conf}.conf`)) m.fs.unlink(`/etc/kubernetes/${conf}.conf`, ROOT);
  ctx.out(`[reset] Deleting contents of directories: [${MANIFESTS} /var/lib/kubelet ${PKI}]\n[reset] Deleting files: [/etc/kubernetes/admin.conf /etc/kubernetes/super-admin.conf /etc/kubernetes/kubelet.conf /etc/kubernetes/bootstrap-kubelet.conf /etc/kubernetes/controller-manager.conf /etc/kubernetes/scheduler.conf]\n`);
  delete nodePart(m).live;
  if (k) {
    // With the one control plane its cluster is gone; another node only falls silent.
    if (name === 'cp01') { const { at } = k; for (const key of Object.keys(k)) delete (k as unknown as Record<string, unknown>)[key]; Object.assign(k, NOTHING(at)); }
    else { if (k.statics) k.statics[name] = []; k.things = k.things.filter(t => !(t.kind === 'Pod' && t.spec.nodeName === name && t.metadata.annotations?.['kubernetes.io/config.mirror'] !== undefined)); k.health[name] = { ...k.health[name], silent: k.at, wiped: true }; }
    k.health[name] = { ...k.health[name], silent: k.at, wiped: true };
    observe(m.world, k);
  }
  ctx.out('\nThe reset process does not perform cleanup of CNI plugin configuration,\nnetwork filtering rules and kubeconfig files.\n\nFor information on how to perform this cleanup manually, please see:\n    https://k8s.io/docs/reference/setup-tools/kubeadm/kubeadm-reset/\n\n');
}

// ---- token ----
const spanOf = (ms: number) => { const s = Math.floor(ms / 1000), h = Math.floor(s / 3600); return h >= 48 ? `${Math.floor(h / 24)}d` : h >= 3 ? `${h}h` : h ? `${Math.floor(s / 60)}m` : s >= 120 ? `${Math.floor(s / 60)}m` : `${s}s`; };
async function token(ctx: Ctx, [what, ...args]: string[]) {
  const { flags, words } = parse(`token ${what}`, args, 'ttl description certificate-key usages groups output', 'print-join-command'), { m } = ctx;
  if (what === 'generate') { ctx.out(`${newToken(m)}\n`); return; }
  if (!['create', 'list', 'delete'].includes(what)) throw new Fatal(what ? `unknown command "${what}" for "kubeadm token"` : '練習用の kubeadm token で使えるもの: create、list、delete、generate', what ? 1 : 2);
  for (const flag of ['usages', 'groups', 'output']) if (flags[flag]) throw cannot(`token ${what} の --${flag} `);
  const k = live(ctx, flags.kubeconfig);
  if (what === 'list') {
    const rows = tokensOf(k).map(one => [one.token, one.until === Infinity ? '<forever>' : spanOf(one.until - k.at), one.until === Infinity ? '<never>' : iso(one.until), 'authentication,signing', one.description || '<none>', 'system:bootstrappers:kubeadm:default-node-token']);
    if (rows.length) ctx.out([['TOKEN', 'TTL', 'EXPIRES', 'USAGES', 'DESCRIPTION', 'EXTRA GROUPS'], ...rows].map(row => row.map((cell, i) => cell.padEnd([26, 12, 23, 25, 56, 0][i])).join('').trimEnd()).join('\n') + '\n');
    return;
  }
  if (what === 'delete') { if (!words.length) throw new Fatal('missing argument; \'token delete\' is missing token of form ["[a-z0-9]{6}"] or ["[a-z0-9]{6}.[a-z0-9]{16}"]'); for (const word of words) { const id = word.slice(0, 6), had = find(k, 'Secret', `bootstrap-token-${id}`, 'kube-system'); if (!had) throw new Fatal(`failed to delete bootstrap token "${id}": secrets "bootstrap-token-${id}" not found`); k.things = k.things.filter(t => t !== had); ctx.out(`bootstrap token "${id}" deleted\n`); } return; }
  const made = words[0] ?? newToken(m);
  if (!TOKEN.test(made)) throw new Fatal(`the bootstrap token "${made}" is not of the form "\\\\A([a-z0-9]{6})\\\\.([a-z0-9]{16})\\\\z"`);
  writeToken(k, made, ttlOf(flags.ttl), flags.description);
  const cp = m.world.machine('cp01')!, key = flags['certificate-key'];
  ctx.out(flags['print-join-command'] ? `${joinLine(k, cp, made)}${key ? `--control-plane --certificate-key ${key}` : ''}\n` : `${made}\n`);
}

// ---- certs ----
const TITLES: Record<string, string> = {
  'admin.conf': 'certificate embedded in the kubeconfig file for the admin to use and for kubeadm itself', apiserver: 'certificate for serving the Kubernetes API', 'apiserver-etcd-client': 'certificate the apiserver uses to access etcd', 'apiserver-kubelet-client': 'certificate for the API server to connect to kubelet',
  'controller-manager.conf': 'certificate embedded in the kubeconfig file for the controller manager to use', 'etcd-healthcheck-client': 'certificate for liveness probes to healthcheck etcd', 'etcd-peer': 'certificate for etcd nodes to communicate with each other', 'etcd-server': 'certificate for serving etcd',
  'front-proxy-client': 'certificate for the front proxy client', 'scheduler.conf': 'certificate embedded in the kubeconfig file for the scheduler manager to use', 'super-admin.conf': 'certificate embedded in the kubeconfig file for the super-admin',
};
const certOf = (m: Machine, name: string) => name in CONFIGS ? readConfig(m, `/etc/kubernetes/${name}`)?.cert ?? null : certAt(m, `${PKI}/${pathOf(name)}.crt`);
const dateOf = (at: number) => { const d = new Date(at).toUTCString(); return `${d.slice(8, 11)} ${d.slice(5, 7)}, ${d.slice(12, 16)} ${d.slice(17, 22)} UTC`; };
const left = (ms: number) => ms < 0 ? '<invalid>' : ms >= 2 * 365 * DAY ? `${Math.floor(ms / (365 * DAY))}y` : ms >= 2 * DAY ? `${Math.floor(ms / DAY)}d` : ms >= 3 * 3_600_000 ? `${Math.floor(ms / 3_600_000)}h` : `${Math.floor(ms / 60_000)}m`;
const renewOne = (m: Machine, name: string, settings: Settings) => { if (name in CONFIGS) makeConfig(m, name, serverOf(settings.endpoint), NODES[m.hostname], m.now()); else makeCert(m, name, m.hostname, NODES[m.hostname], m.now(), extraOf(settings)); };
async function certs(ctx: Ctx, [what, ...args]: string[]) {
  const { flags, words: [which] } = parse(`certs ${what}`, args, 'csr-dir', 'use-api'), { m } = ctx, names = Object.keys(TITLES).filter(name => name !== 'super-admin.conf' || m.fs.has('/etc/kubernetes/super-admin.conf'));
  if (what === 'certificate-key') { ctx.out(`${random(m, 64)}\n`); return; }
  if (what !== 'check-expiration' && what !== 'renew') throw new Fatal(what && !/^generate-csr$/.test(what) ? `unknown command "${what}" for "kubeadm certs"` : '練習用の kubeadm certs で使えるもの: check-expiration、renew、certificate-key', what && what !== 'generate-csr' ? 1 : 2);
  if (flags['use-api'] || flags['csr-dir']) throw cannot('certs renew の --use-api や --csr-dir ');
  if (what === 'renew' && !which) { ctx.out(`練習用の kubeadm certs renew で使えるもの: all、${names.join('、')}\n`); return; }
  if (what === 'renew' && which !== 'all' && !(which in TITLES)) throw new Fatal(`unknown command "${which}" for "kubeadm certs renew"`);
  if (ctx.sh.cred.uid !== 0) throw new Fatal(`failed to load existing certificate apiserver-etcd-client: open ${PKI}/apiserver-etcd-client.key: permission denied`);
  const tag = what === 'renew' ? 'renew' : 'check-expiration', k = cluster(m);
  let settings: Settings = { version: PRACTICE.version, sans: [] };
  try { const open = live(ctx); settings = settingsIn(open) ?? settings; ctx.out(`${READING(tag)}\n`); } catch (error) { if (!(error instanceof Fatal)) throw error; if (k) settings = settingsIn(k) ?? settings; ctx.out(`[${tag}] Error reading configuration from the Cluster. Falling back to default configuration\n\n`); }
  if (what === 'renew') {
    for (const name of which === 'all' ? names : [which]) {
      if (!certOf(m, name)) throw new Fatal(`failed to renew certificate ${name}: failed to load existing certificate ${name}: open ${name in CONFIGS ? `/etc/kubernetes/${name}` : `${PKI}/${pathOf(name)}.crt`}: no such file or directory`);
      renewOne(m, name, settings); ctx.out(`${TITLES[name]} renewed\n`);
    }
    if (which === 'all') ctx.out('\nDone renewing certificates. You must restart the kube-apiserver, kube-controller-manager, kube-scheduler and etcd, so that they can use the new certificates.\n');
    return;
  }
  const now = m.now(), by = (name: string) => name in CONFIGS ? 'ca' : CERTS[name].by;
  ctx.out('CERTIFICATE                EXPIRES                  RESIDUAL TIME   CERTIFICATE AUTHORITY   EXTERNALLY MANAGED\n');
  for (const name of names) { const cert = certOf(m, name); ctx.out(cert ? `${name.padEnd(27)}${dateOf(cert.until).padEnd(25)}${left(cert.until - now).padEnd(16)}${by(name).padEnd(24)}no      \n` : `!MISSING! ${name}\n`); }
  ctx.out('\nCERTIFICATE AUTHORITY   EXPIRES                  RESIDUAL TIME   EXTERNALLY MANAGED\n');
  for (const name of Object.keys(AUTHORITIES)) { const cert = certOf(m, name); ctx.out(cert ? `${name.padEnd(24)}${dateOf(cert.until).padEnd(25)}${left(cert.until - now).padEnd(16)}no      \n` : `!MISSING! ${name}\n`); }
}
// For a lab: certificates that were made more than a year ago. Without names, all but those of etcd (with those too, the API server itself does not run).
SWITCHES['certs-expired'] = { help: '[名前…|all]（ノードのマシンがあるときだけ。kubeadm の証明書を期限切れにする。名前は kubeadm certs check-expiration のもの。名前が無ければ etcd の分のほかすべて）', run: (k, words, ctx) => {
  const m = ctx.m.world.machine('cp01');
  if (!m) throw new Refused('certs-expired: "cluster": "nodes" の環境でだけ使えます');
  const names = words[0] === 'all' ? Object.keys(TITLES) : words.length ? words : Object.keys(TITLES).filter(name => !name.includes('etcd')), { world } = m, { clock } = world, settings = settingsIn(cluster(m)!) ?? { version: PRACTICE.version, sans: [] };
  world.clock = clock - 366 * DAY;
  try { for (const name of names) { if (!(name in TITLES)) throw new Refused(`certs-expired: ${name} という証明書はありません`); renewOne(m, name, settings); } } finally { world.clock = clock; }
  // The parts that run have had theirs for as long.
  for (const s of k.statics?.cp01 ?? []) delete s.read;
  if (names.includes('admin.conf')) for (const home of ['/root', '/home/student']) { const had = m.fs.has(`${home}/.kube/config`); if (had) had.data = m.text('/etc/kubernetes/admin.conf'); }
} };

// Where no version is given kubeadm asks for the newest one, and keeps to its own series when that is ahead of it.
function askNewest(ctx: Ctx) { const { m } = ctx, mine = versionOn(m, 'kubeadm'); if (minor(RELEASES[0]) > minor(mine)) ctx.err(`${klog(m.now(), `version.go:260] remote version is much newer: v${RELEASES[0]}; falling back to: stable-1.${minor(mine)}`, 'I', ctx.sh.pid)}\n`); }

// ---- config ----
const IMAGES_OF = (version: string, kubeadm: string) => [...['kube-apiserver', 'kube-controller-manager', 'kube-scheduler', 'kube-proxy'].map(name => `${name}:${version}`), `coredns/coredns:${dnsOf(kubeadm)}`, `pause:${PAUSE_IMAGE}`, `etcd:${etcdOf(kubeadm)}`].map(name => `registry.k8s.io/${name}`);
const NODE_PART = (name: string, taints: string) => `nodeRegistration:\n  criSocket: unix:///var/run/containerd/containerd.sock\n  imagePullPolicy: IfNotPresent\n  imagePullSerial: true\n  name: ${name}\n  taints: ${taints}\ntimeouts:\n  controlPlaneComponentHealthCheck: 4m0s\n  discovery: 5m0s\n  etcdAPICall: 2m0s\n  kubeletHealthCheck: 4m0s\n  kubernetesAPICall: 1m0s\n  tlsBootstrap: 5m0s\n  upgradeManifests: 5m0s\n`;
async function config(ctx: Ctx, [what, ...args]: string[]) {
  const { flags, words: [which] } = parse(`config ${what}`, args, 'kubernetes-version image-repository component-configs feature-gates output', ''), { m } = ctx, version = flags['kubernetes-version'] ? `v${flags['kubernetes-version'].replace(/^v/, '')}` : versionOn(m, 'kubeadm');
  for (const flag of ['image-repository', 'feature-gates', 'output']) if (flags[flag]) throw cannot(`config ${what} の --${flag} `);
  if (what === 'images' && !flags['kubernetes-version'] && !flags.config) askNewest(ctx);
  if (what === 'images' && which === 'list') { ctx.out(`${IMAGES_OF(version, versionOn(m, 'kubeadm')).join('\n')}\n`); return; }
  if (what === 'images' && which === 'pull') {
    const mute = noRuntime(m), k = cluster(m);
    if (mute) throw new Fatal(`failed to create new CRI runtime service: validate service connection: validate CRI v1 runtime API for endpoint "unix:///var/run/containerd/containerd.sock": ${mute}`);
    if (ctx.sh.cred.uid !== 0) throw new Fatal(`failed to create new CRI runtime service: validate service connection: dial unix ${SOCKET}: connect: permission denied`);
    for (const image of IMAGES_OF(version, versionOn(m, 'kubeadm'))) { await ctx.sh.wait(0.6); if (k) k.pulled[`${m.hostname} ${image}`] = true; ctx.out(`[config/images] Pulled ${image}\n`); }
    return;
  }
  if (what === 'print' && which === 'init-defaults') {
    ctx.out(`apiVersion: kubeadm.k8s.io/v1beta4\nbootstrapTokens:\n- groups:\n  - system:bootstrappers:kubeadm:default-node-token\n  token: abcdef.0123456789abcdef\n  ttl: 24h0m0s\n  usages:\n  - signing\n  - authentication\nkind: InitConfiguration\nlocalAPIEndpoint:\n  advertiseAddress: 1.2.3.4\n  bindPort: 6443\n${NODE_PART('node', 'null')}---\n${writeYaml(clusterDoc({ version: version.replace(/\.\d+$/, '.0'), sans: [] }))}`);
    if (flags['component-configs']?.includes('KubeletConfiguration')) ctx.out(`---\n${KUBELET_CONFIG}`);
    return;
  }
  if (what === 'print' && which === 'join-defaults') { ctx.out(`apiVersion: kubeadm.k8s.io/v1beta4\ncaCertPath: /etc/kubernetes/pki/ca.crt\ndiscovery:\n  bootstrapToken:\n    apiServerEndpoint: kube-apiserver:6443\n    token: abcdef.0123456789abcdef\n    unsafeSkipCAVerification: true\n  tlsBootstrapToken: abcdef.0123456789abcdef\nkind: JoinConfiguration\n${NODE_PART(m.hostname, 'null')}`); return; }
  if (what === 'validate') { if (!flags.config) throw new Fatal('the --config flag is mandatory'); readConfigFile(ctx, flags.config); ctx.out('ok\n'); return; }
  throw cannot(`config ${[what, which].filter(Boolean).join(' ')}（使えるもの: images list、images pull、print init-defaults、print join-defaults、validate） `);
}

// ---- upgrade ----
const at = (k: Cluster, part: Part) => { const pod = find(k, 'Pod', `${part}-cp01`, 'kube-system'); return pod ? versionIn(pod.spec) : ''; };
const tagOfEtcd = (k: Cluster, node: string) => find(k, 'Pod', `etcd-${node}`, 'kube-system')?.spec.containers[0].image.replace(/^.*:/, '') ?? '';
const RULE = `${'_'.repeat(69)}\n`;
async function upgrade(ctx: Ctx, [what, ...args]: string[]) {
  const { flags, words: [to] } = parse(`upgrade ${what}`, args, 'etcd-upgrade certificate-renewal output', `yes force allow-experimental-upgrades print-config ${PLAIN}`), { m } = ctx, mine = versionOn(m, 'kubeadm');
  if (!['plan', 'apply', 'node'].includes(what)) throw new Fatal(what ? `unknown command "${what}" for "kubeadm upgrade"` : '練習用の kubeadm upgrade で使えるもの: plan、apply、node', what ? 1 : 2);
  for (const flag of ['dry-run', 'print-config', 'etcd-upgrade', 'output']) if (flags[flag]) throw cannot(`upgrade ${what} の --${flag} `);
  root(ctx);
  if (what === 'node') return upgradeNode(ctx, flags);
  const head = what === 'plan' ? '[preflight] Running pre-flight checks.\n' : '';
  if (head) ctx.out(head);
  const k = live(ctx), settings = settingsIn(k)!, now = settings.version, best = RELEASES.filter(one => minor(one) === minor(mine) && newer(one, mine) <= 0)[0] ?? mine.slice(1), latest = `v${RELEASES.find(one => minor(one) === minor(now))}`, target = `v${best}`;
  if (what === 'plan') {
    ctx.out(`${READING('upgrade/config')}[upgrade] Running cluster health checks\n[upgrade] Fetching available versions to upgrade to\n[upgrade/versions] Cluster version: ${now.slice(1)}\n[upgrade/versions] kubeadm version: ${mine}\n`);
    await ctx.sh.wait(1);
    askNewest(ctx);
    ctx.out(`[upgrade/versions] Target version: ${target}\n[upgrade/versions] Latest version in the ${now.replace(/\.\d+$/, '')} series: ${latest}\n\n`);
    if (newer(target, now) <= 0) { ctx.out("Awesome, you're up-to-date! Enjoy!\n\n"); return; }
    const list = (rows: string[][]) => { const wide = rows[0].map((_, i) => Math.max(...rows.map(row => row[i].length))); return `${rows.map(row => row.map((cell, i) => i === row.length - 1 ? cell : cell.padEnd(wide[i])).join('   ')).join('\n')}\n`; };
    const proxy = find(k, 'DaemonSet', 'kube-proxy', 'kube-system')?.spec.template.spec.containers[0].image.replace(/^.*:v/, '') ?? now.slice(1);
    ctx.out(`Components that must be upgraded manually after you have upgraded the control plane with 'kubeadm upgrade apply':\n${list([['COMPONENT', 'NODE', 'CURRENT', 'TARGET'], ...all(k, 'Node').map(node => ['kubelet', node.metadata.name, node.status.nodeInfo!.kubeletVersion, target])])}\nUpgrade to the latest ${minor(target) === minor(now) ? `version in the ${now.replace(/\.\d+$/, '')} series` : 'stable version'}:\n\n${list([['COMPONENT', 'NODE', 'CURRENT', 'TARGET'], ...PARTS.slice(1).map(part => [part, 'cp01', at(k, part), target]), ['kube-proxy', '', proxy, target], ['CoreDNS', '', tagOfDns(k) ?? dnsOf(now), dnsOf(mine)], ['etcd', 'cp01', tagOfEtcd(k, 'cp01'), etcdOf(mine)]])}\nYou can now apply the upgrade by executing the following command:\n\n\tkubeadm upgrade apply ${target}\n\n${RULE}\n\nThe table below shows the current state of component configs as understood by this version of kubeadm.\nConfigs that have a "yes" mark in the "MANUAL UPGRADE REQUIRED" column require manual config upgrade or\nresetting to kubeadm defaults before a successful upgrade can be performed. The version to manually\nupgrade to is denoted in the "PREFERRED VERSION" column.\n\nAPI GROUP                 CURRENT VERSION   PREFERRED VERSION   MANUAL UPGRADE REQUIRED\nkubeproxy.config.k8s.io   v1alpha1          v1alpha1            no\nkubelet.config.k8s.io     v1beta1           v1beta1             no\n${RULE}\n`);
    return;
  }
  ctx.out(`${READING('upgrade')}[upgrade/preflight] Running preflight checks\n[upgrade] Running cluster health checks\n`);
  if (!to) throw new Fatal("missing one or more required arguments. Required arguments: [version]");
  const want = `v${to.replace(/^v/, '')}`;
  if (!/^v\d+\.\d+\.\d+$/.test(want)) throw new Fatal(`couldn't parse Kubernetes version "${to}"`);
  const sick = all(k, 'Node').filter(node => controls(k).includes(node.metadata.name) && node.status.conditions?.find(c => c.type === 'Ready')?.status !== 'True').map(node => node.metadata.name);
  if (sick.length) throw new Fatal(`error execution phase preflight: [upgrade/health] FATAL: [preflight] Some fatal errors occurred:\n\t[ERROR ControlPlaneNodesReady]: there are NotReady control-planes in the cluster: [${sick.join(' ')}]\n${NOTE}`);
  ctx.out(`[upgrade/preflight] You have chosen to upgrade the cluster version to "${want}"\n[upgrade/versions] Cluster version: ${now}\n[upgrade/versions] kubeadm version: ${mine}\n`);
  const faults = [minor(want) > minor(now) + 1 && `Specified version to upgrade to "${want}" is too high; kubeadm can upgrade only 1 minor version at a time`, minor(want) > minor(mine) && `Specified version to upgrade to "${want}" is at least one minor release higher than the kubeadm minor release (${minor(want)} > ${minor(mine)}). Such an upgrade is not supported`, minor(want) === minor(mine) && newer(want, mine) > 0 && `Specified version to upgrade to "${want}" is higher than the kubeadm version "${mine}". Upgrade kubeadm first using the tool you used to install kubeadm`, minor(want) < minor(now) && `Specified version to downgrade to "${want}" is too low; kubeadm can downgrade only 1 minor version at a time`].filter(Boolean);
  if (faults.length && !(flags.force && faults.every(one => /higher than the kubeadm version/.test(String(one))))) throw new Fatal(`error execution phase preflight: [upgrade/version] FATAL: the --version argument is invalid due to these fatal errors:\n\n${faults.map(one => `\t- ${one}\n`).join('')}\nPlease fix the misalignments highlighted above and try upgrading again`);
  if (!RELEASES.includes(want.slice(1))) throw cannot(`Kubernetes ${want} `);
  if (!flags.yes && !flags.force && !await askYes(ctx, '[upgrade] Are you sure you want to proceed? [y/N]: ')) throw new Fatal('error execution phase preflight: won\'t proceed; the user didn\'t answer (Y|y) in order to continue');
  ctx.out("[upgrade/preflight] Pulling images required for setting up a Kubernetes cluster\n[upgrade/preflight] This might take a minute or two, depending on the speed of your internet connection\n[upgrade/preflight] You can also perform this action beforehand using 'kubeadm config images pull'\n");
  await ctx.sh.wait(2);
  await controlPlane(ctx, k, { ...settings, version: want }, flags);
  uploadConfig(k, m, { ...settings, version: want });
  const proxy = find(k, 'DaemonSet', 'kube-proxy', 'kube-system'), dns = find(k, 'Deployment', 'coredns', 'kube-system');
  if (proxy) proxy.spec.template.spec.containers[0].image = `registry.k8s.io/kube-proxy:${want}`;
  if (dns) dns.spec.template.spec.containers[0].image = `registry.k8s.io/coredns/coredns:${dnsOf(mine)}`;
  ctx.out(`[upload-config] Storing the configuration used in ConfigMap "kubeadm-config" in the "kube-system" Namespace\n[kubelet] Creating a ConfigMap "kubelet-config" in namespace kube-system with the configuration for the kubelets in the cluster\n`);
  kubeletFile(ctx);
  ctx.out(`${RBAC.replace(/\[bootstrap-token\] Creating.*\n.*\n/, '')}[addons] Applied essential addon: CoreDNS\n[addons] Applied essential addon: kube-proxy\n\n[upgrade/successful] SUCCESS! Your cluster was upgraded to "${want}". Enjoy!\n\n[upgrade/kubelet] Now that your control plane is upgraded, please proceed with upgrading your kubelets if you haven't already done so.\n`);
}
function kubeletFile(ctx: Ctx) {
  const { m } = ctx, dir = `/etc/kubernetes/tmp/kubeadm-kubelet-config-${iso(m.now()).replace(/[T:]/g, '-').replace('Z', '')}`;
  m.put(`${dir}/config.yaml`, m.text('/var/lib/kubelet/config.yaml'));
  ctx.out(`[upgrade] Backing up kubelet config file to ${dir}/config.yaml\n[kubelet-start] Writing kubelet configuration to file "/var/lib/kubelet/config.yaml"\n[upgrade/kubelet-config] The kubelet configuration for this node was successfully upgraded!\n`);
}
const tagOfDns = (k: Cluster) => find(k, 'Deployment', 'coredns', 'kube-system')?.spec.template.spec.containers[0].image.replace(/^.*:/, '');
// The manifests one after the other, each time until the kubelet has the new one running.
async function controlPlane(ctx: Ctx, k: Cluster, settings: Settings, flags: Flags) {
  const { m } = ctx, plane = planeOf(m, settings), stamp = iso(m.now()).replace(/[T:]/g, '-').replace('Z', ''), kept = `/etc/kubernetes/tmp/kubeadm-backup-manifests-${stamp}`, renew = flags['certificate-renewal'] !== 'false', RENEWED: Partial<Record<Part, string[]>> = { etcd: ['etcd-server', 'etcd-peer', 'etcd-healthcheck-client'], 'kube-apiserver': ['apiserver', 'apiserver-kubelet-client', 'front-proxy-client', 'apiserver-etcd-client'], 'kube-controller-manager': ['controller-manager.conf'], 'kube-scheduler': ['scheduler.conf'] };
  ctx.out(`[upgrade/control-plane] Upgrading your static Pod-hosted control plane to version "${settings.version}" (timeout: 5m0s)...\n[upgrade/staticpods] Writing new Static Pod manifests to "/etc/kubernetes/tmp/kubeadm-upgraded-manifests${random(m, 9, '123456789')}"\n`);
  for (const part of PARTS) {
    ctx.out(`[upgrade/staticpods] Preparing for "${part}" upgrade\n`);
    if (part === 'etcd' && tagOfEtcd(k, m.hostname) === plane.etcd) { ctx.out('[upgrade/staticpods] Current and new manifests of etcd are equal, skipping upgrade\n'); continue; }
    if (renew) for (const name of RENEWED[part] ?? []) { renewOne(m, name, settings); ctx.out(`[upgrade/staticpods] Renewing ${name} certificate\n`); }
    m.put(`${kept}/${part}.yaml`, m.text(`${MANIFESTS}/${part}.yaml`), { mode: 0o600 });
    // Of etcd's only the image is another; its members and its directory stay as they are.
    m.put(`${MANIFESTS}/${part}.yaml`, part === 'etcd' ? m.text(`${kept}/etcd.yaml`).replace(/(image: registry\.k8s\.io\/etcd:)\S+/, `$1${plane.etcd}`) : manifest(part, plane), { mode: 0o600 });
    ctx.out(`[upgrade/staticpods] Moving new manifest to "${MANIFESTS}/${part}.yaml" and backing up old manifest to "${kept}/${part}.yaml"\n[upgrade/staticpods] Waiting for the kubelet to restart the component\n[upgrade/staticpods] This can take up to 5m0s\n`);
    const done = () => { observe(m.world, k); const s = k.statics?.[m.hostname]?.find(one => one.part === part); return s && s.due === undefined && podOfStatic(k, s, m.hostname)?.run?.containers[0].state === 'running' && (m.hostname !== 'cp01' || k.down[part] === undefined); };
    let turns = 0;
    do { await ctx.sh.wait(1); cluster(m); } while (!done() && ++turns < 300);
    if (turns >= 300) { m.put(`${MANIFESTS}/${part}.yaml`, m.text(`${kept}/${part}.yaml`), { mode: 0o600 }); throw new Fatal(`error execution phase control-plane: failed to perform static pod upgrade: couldn't upgrade control plane. kubeadm has tried to recover everything into the earlier state. Errors faced: static Pod hash for component ${part} on Node ${m.hostname} did not change after 5m0s: timed out waiting for the condition`); }
    ctx.out(`[apiclient] Found ${controls(k).length} Pods for label selector component=${part}\n[upgrade/staticpods] Component "${part}" upgraded successfully!\n${part === 'etcd' ? '[upgrade/etcd] Waiting for etcd to become available\n' : ''}`);
  }
  if (renew && m.fs.has('/etc/kubernetes/admin.conf')) for (const name of ['admin.conf', 'super-admin.conf']) if (m.fs.has(`/etc/kubernetes/${name}`)) renewOne(m, name, settings);
}
async function upgradeNode(ctx: Ctx, flags: Flags) {
  const { m } = ctx, control = !!m.fs.has('/etc/kubernetes/admin.conf'), k = live(ctx, control ? undefined : '/etc/kubernetes/kubelet.conf'), settings = settingsIn(k)!;
  ctx.out(`${READING('upgrade')}[upgrade/preflight] Running pre-flight checks\n${control ? '' : '[upgrade/preflight] Skipping prepull. Not a control plane node.\n[upgrade/control-plane] Skipping phase. Not a control plane node.\n[upgrade/kubeconfig] Skipping phase. Not a control plane node.\n'}`);
  await ctx.sh.wait(1);
  if (control) await controlPlane(ctx, k, settings, flags);
  kubeletFile(ctx);
  ctx.out(control ? '[upgrade] The configuration for this node was successfully updated!\n[upgrade] Now you should go ahead and upgrade the kubelet package using your package manager.\n' : '[upgrade/addon] Skipping the addon/coredns phase. Not a control plane node.\n[upgrade/addon] Skipping the addon/kube-proxy phase. Not a control plane node.\n');
}

// Flannel's daemon needs the addresses that the controllers hand to a node: without --pod-network-cidr it ends, and no pod gets a network, though the nodes are Ready.
const unnumbered = (k: Cluster) => { const settings = k.statics && settingsIn(k); return !!settings && !settings.pods; };
FAILURES.push((k, pod, c) => /flannel-io\/flannel:/.test(c.image) && unnumbered(k) ? { lasts: 1000, exit: 1, says: [`E main.go:366] Error registering network: failed to acquire lease: node "${pod.spec.nodeName}" pod cidr not assigned`] } : null);
HOLDS.push((k, pod) => (k as { network?: { cni: string } }).network?.cni === 'flannel' && !(pod.spec as unknown as { hostNetwork?: boolean }).hostNetwork && unnumbered(k) ? { reason: 'FailedCreatePodSandBox', message: `Failed to create pod sandbox: rpc error: code = Unknown desc = failed to setup network for sandbox "${hashOf(`sandbox ${pod.metadata.uid}`)}": plugin type="flannel" failed (add): failed to load flannel 'subnet.env' file: open /run/flannel/subnet.env: no such file or directory. Check the flannel pod log for this node.` } : null);

setContainerd((ctx, args) => {
  if (args[0] === 'config' && args[1] === 'default') { ctx.out(containerdConfig(false)); return 0; }
  if (args[0] === '--version' || args[0] === '-v') { ctx.out('containerd github.com/containerd/containerd/v2 2.2.1 \n'); return 0; }
  ctx.err('containerd: 練習用の環境で使えるのは containerd config default と containerd --version だけです\n'); return 2;
});
const COMMANDS: Record<string, (ctx: Ctx, args: string[]) => Promise<void>> = { init, join, reset, token, certs, config, upgrade };
programs({
  async kubeadm(ctx, args) {
    const [name, ...rest] = args;
    try {
      if (name === 'version') { const { flags } = parse('version', rest, 'output', ''), v = versionOn(ctx.m, 'kubeadm'); ctx.out(flags.output === 'short' ? `${v}\n` : `kubeadm version: &version.Info{Major:"1", Minor:"${minor(v)}", EmulationMajor:"", EmulationMinor:"", MinCompatibilityMajor:"", MinCompatibilityMinor:"", GitVersion:"${v}", GitTreeState:"clean", GoVersion:"go1.26.0", Compiler:"gc", Platform:"linux/amd64"}\n`); return 0; }
      if (!name || /^(--help|-h|help)$/.test(name) || rest.some(word => word === '--help' || word === '-h')) { ctx.out(`練習用の kubeadm で使えるもの: ${Object.keys(COMMANDS).join('、')}、version\n`); return 0; }
      const run = COMMANDS[name];
      if (!run) throw new Fatal(`kubeadm ${name}: このサブコマンドは練習用の環境では使えません（使えるもの: ${Object.keys(COMMANDS).join('、')}、version）`, 2);
      await run(ctx, rest);
      return 0;
    } catch (error) {
      if (error instanceof Fatal) { ctx.err(error.status === 2 ? `${error.message}\n` : `${error.message}\nTo see the stack trace of this error execute with --v=5 or higher\n`); return error.status; }
      throw error;
    }
  },
});
