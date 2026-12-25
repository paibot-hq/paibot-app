// The computers behind the nodes, for the labs that have them: cp01, node01 and node02 beside pc01, each with its containerd, kubelet and files. What a learner
// does to a computer reaches the cluster here (a stopped kubelet, a changed manifest, a full disk), and what the cluster does shows on the computer (processes,
// logs). Everything that lasts is plain data: on the Machine ('kube-node') or in the cluster. Looked at before time passes and before a program runs.
import { BEFORE_RUN, BEFORE_TIME, World, type Machine } from '../shell/machine.ts';
import { addUnit, address, findUnit, listeners, log, lookup, net, reach, UNIT_CHECKS, UNIT_STARTED, type Unit } from '../shell/state.ts';
import { memory, swap } from '../shell/hardware.ts';
import { ROOT } from '../shell/vfs.ts';
import { hashOf } from '../shell/commands/container-image.ts';
import { disks } from '../shell/commands/disk-lib.ts';
import { spaceOf, swapTable } from '../shell/commands/disk-mount.ts';
import { makeKey, publicLine, seeded, writePrivate } from '../shell/commands/ssh-lib.ts';
import { newHostKeys, serverKeys } from '../shell/commands/ssh-server.ts';
import { systemd, reloadQuietly } from '../shell/commands/systemd.ts';
import { EFFECTS } from '../shell/commands/packages-effects.ts';
import { certAt, DAY, kubeconfig, makePki, pemOf, keyPem, PKI, readCert, readConfig, sign } from './certs.ts';
import { addNode, advance, all, apiDown, find, iso, step, taggedOf, tell, WORLDS, type Box, type Cluster, type Container, type Health, type Thing } from './cluster.ts';
import { offer, stock, versionOn } from './apt.ts';
import { SETTLE } from './health.ts';
import { GATES, LINES } from './kubectl.ts';
import { judge, klog, MANIFESTS, manifestOf, partOf, PARTS, PAUSE_IMAGE, podOfStatic, PRACTICE, readStatic, settingsOf, staticOf, told, type Plane, type Static } from './static.ts';
import { readYaml, YamlError, type Obj, type Value } from './yaml.ts';

export const NODES: Record<string, string> = { cp01: '192.168.1.30', node01: '192.168.1.31', node02: '192.168.1.32' };
const WAS = '192.168.1.10';
export const CP = NODES.cp01, API = `https://${CP}:6443`, SOCKET = '/run/containerd/containerd.sock';
// What the kubelet that runs has read of its settings; the processes of the containers, by the container's id; how much of each log is written.
// `settle`: how long it still speaks of a pressure that is over, in milliseconds.
// `odd`: fields of its settings that it did not know, passed over. `dns`: the name servers it gives to pods. `shut`: it was told no authority for its clients, and lets none in.
interface Live { version: string; statics: string; server: string; host: string; port: string; eviction: Record<string, string>; settle: number; odd?: string; dns: string[]; shut?: true }
// `mute`: containerd was started with its CRI plugin switched off.
// `cni`: whose settings lie in /etc/cni/net.d.
// `removed`: the containers that `crictl rm` took away.
interface NodePart { removed?: Record<string, true>; live?: Live; cni?: string; mute?: true; pids: Record<string, number>; shims: Record<string, number>; logs: Record<string, number>; told: number; checked: number; pressure: NonNullable<Health['pressure']>; trouble?: string }
export const nodePart = (m: Machine): NodePart => m.part('kube-node', () => ({ pids: {}, shims: {}, logs: {}, told: 0, checked: 0, pressure: [] }));
export const isMap = (value: unknown): value is Obj => !!value && typeof value === 'object' && !Array.isArray(value);
const at = (value: Value | undefined, ...path: string[]): Value | undefined => path.reduce<Value | undefined>((v, key) => isMap(v) ? v[key] : undefined, value);

// The computers
const UNIT = '[Unit]\nDescription=kubelet: The Kubernetes Node Agent\nDocumentation=https://kubernetes.io/docs/\nWants=network-online.target\nAfter=network-online.target\n\n[Service]\nExecStart=/usr/bin/kubelet\nRestart=always\nStartLimitInterval=0\nRestartSec=10\n\n[Install]\nWantedBy=multi-user.target\n';
const DROPIN = '# Note: This dropin only works with kubeadm and kubelet v1.11+\n[Service]\nEnvironment="KUBELET_KUBECONFIG_ARGS=--bootstrap-kubeconfig=/etc/kubernetes/bootstrap-kubelet.conf --kubeconfig=/etc/kubernetes/kubelet.conf"\nEnvironment="KUBELET_CONFIG_ARGS=--config=/var/lib/kubelet/config.yaml"\n# This is a file that "kubeadm init" and "kubeadm join" generates at runtime, populating the KUBELET_KUBEADM_ARGS variable dynamically\nEnvironmentFile=-/var/lib/kubelet/kubeadm-flags.env\n# This is a file that the user can use for overrides of the kubelet args as a last resort. Preferably, the user should use\n# the .NodeRegistration.KubeletExtraArgs object in the configuration files instead. KUBELET_EXTRA_ARGS should be sourced from this file.\nEnvironmentFile=-/etc/default/kubelet\nExecStart=\nExecStart=/usr/bin/kubelet $KUBELET_KUBECONFIG_ARGS $KUBELET_CONFIG_ARGS $KUBELET_KUBEADM_ARGS $KUBELET_EXTRA_ARGS\n';
export const DROPIN_AT = '/usr/lib/systemd/system/kubelet.service.d/10-kubeadm.conf';
export const KUBELET_CONFIG = `apiVersion: kubelet.config.k8s.io/v1beta1\nauthentication:\n  anonymous:\n    enabled: false\n  webhook:\n    cacheTTL: 0s\n    enabled: true\n  x509:\n    clientCAFile: /etc/kubernetes/pki/ca.crt\nauthorization:\n  mode: Webhook\n  webhook:\n    cacheAuthorizedTTL: 0s\n    cacheUnauthorizedTTL: 0s\ncgroupDriver: systemd\nclusterDNS:\n- 10.96.0.10\nclusterDomain: cluster.local\ncontainerRuntimeEndpoint: ""\ncpuManagerReconcilePeriod: 0s\ncrashLoopBackOff: {}\nevictionPressureTransitionPeriod: 0s\nfileCheckFrequency: 0s\nhealthzBindAddress: 127.0.0.1\nhealthzPort: 10248\nhttpCheckFrequency: 0s\nimageMaximumGCAge: 0s\nimageMinimumGCAge: 0s\nkind: KubeletConfiguration\nlogging:\n  flushFrequency: 0\n  options:\n    json:\n      infoBufferSize: "0"\n    text:\n      infoBufferSize: "0"\n  verbosity: 0\nmemorySwap: {}\nnodeStatusReportFrequency: 0s\nnodeStatusUpdateFrequency: 0s\nrotateCertificates: true\nruntimeRequestTimeout: 0s\nshutdownGracePeriod: 0s\nshutdownGracePeriodCriticalPods: 0s\nstaticPodPath: ${MANIFESTS}\nstreamingConnectionIdleTimeout: 0s\nsyncFrequency: 0s\nvolumeStatsAggPeriod: 0s\n`;
export const FLAGS_ENV = 'KUBELET_KUBEADM_ARGS="--container-runtime-endpoint=unix:///var/run/containerd/containerd.sock"\n';
// containerd's own settings, cut down to what matters here. As the package leaves them the cgroups are not systemd's.
export const containerdConfig = (systemdCgroup: boolean) => `# （練習用に短くしてあります）\nversion = 3\nroot = '/var/lib/containerd'\nstate = '/run/containerd'\ndisabled_plugins = []\nrequired_plugins = []\noom_score = 0\n\n[grpc]\n  address = '/run/containerd/containerd.sock'\n  uid = 0\n  gid = 0\n\n[plugins]\n  [plugins.'io.containerd.cri.v1.images']\n    snapshotter = 'overlayfs'\n\n    [plugins.'io.containerd.cri.v1.images'.pinned_images]\n      sandbox = 'registry.k8s.io/pause:3.10.1'\n\n  [plugins.'io.containerd.cri.v1.runtime']\n    enable_selinux = false\n\n    [plugins.'io.containerd.cri.v1.runtime'.containerd]\n      default_runtime_name = 'runc'\n\n      [plugins.'io.containerd.cri.v1.runtime'.containerd.runtimes.runc]\n        runtime_type = 'io.containerd.runc.v2'\n\n        [plugins.'io.containerd.cri.v1.runtime'.containerd.runtimes.runc.options]\n          BinaryName = ''\n          SystemdCgroup = ${systemdCgroup}\n\n    [plugins.'io.containerd.cri.v1.runtime'.cni]\n      bin_dirs = ['/opt/cni/bin']\n      conf_dir = '/etc/cni/net.d'\n`;
const CONTAINERD_UNIT = '[Unit]\nDescription=containerd container runtime\nDocumentation=https://containerd.io\nAfter=network.target dbus.service\n\n[Service]\nExecStartPre=-/sbin/modprobe overlay\nExecStart=/usr/bin/containerd\nType=notify\nDelegate=yes\nKillMode=process\nRestart=always\nRestartSec=5\n\n[Install]\nWantedBy=multi-user.target\n';

// Programs that stand only on a node of a cluster; everything else that ./index.ts brings is taken off the new computer again.
const TOOLS: Record<string, string> = { kubelet: '/usr/bin/kubelet', kubeadm: '/usr/bin/kubeadm', kubectl: '/usr/bin/kubectl', crictl: '/usr/bin/crictl', containerd: '/usr/bin/containerd', runc: '/usr/sbin/runc', etcdctl: '/usr/local/bin/etcdctl', etcdutl: '/usr/local/bin/etcdutl' };
export function place(m: Machine, name: string, size = 60_559_544) { const node = m.put(TOOLS[name], '', { mode: 0o755 }); node.bin = name; node.size = size; }
const KEY_OF = 'student@pc01';
function rename(m: Machine, name: string) {
  const { fs } = m, was = m.hostname;
  m.id = m.hostname = name;
  m.put('/etc/hostname', `${name}\n`);
  m.parts.delete('net'); m.parts.delete('sshd');
  net(m).links.forEach(link => link.addresses.forEach(one => { one.dynamic = undefined; }));
  for (const kind of ['rsa', 'ecdsa', 'ed25519']) for (const end of ['', '.pub']) if (fs.has(`/etc/ssh/ssh_host_${kind}_key${end}`)) fs.unlink(`/etc/ssh/ssh_host_${kind}_key${end}`, ROOT);
  newHostKeys(m, seeded(`host keys of ${name}`)); serverKeys(m);
  const id = hashOf(`board of ${name}`, 32);
  m.put('/sys/class/dmi/id/product_uuid', `${id.slice(0, 8)}-${id.slice(8, 12)}-4${id.slice(13, 16)}-a${id.slice(17, 20)}-${id.slice(20)}\n`, { mode: 0o400 }); fs.mkdirp('/var/backups');
  m.put('/etc/machine-id', `${hashOf(`machine ${name}`, 32)}\n`);
  for (const entry of (m.parts.get('journal') as { entries: { host: string; message: string }[] } | undefined)?.entries ?? []) { entry.host = name; entry.message = entry.message.replaceAll(was, name).replaceAll(WAS, NODES[name]); }
  for (const node of fs.nodes.values()) if (node.type === 'f' && !node.gen && !node.bin && node.data.includes(WAS) ) node.data = node.data.replaceAll(WAS, NODES[name]);
  const logs = fs.has('/var/log');
  if (logs) for (const file of fs.list(logs)) { const node = fs.has(`/var/log/${file}`); if (node?.type === 'f' && node.data.includes(` ${was} `)) node.data = node.data.replaceAll(` ${was} `, ` ${name} `); }
  const plans = fs.has('/etc/netplan'), plan = plans && fs.list(plans).find(file => file.endsWith('.yaml'));
  if (plan) m.put(`/etc/netplan/${plan}`, `network:\n  version: 2\n  ethernets:\n    enp0s3:\n      dhcp4: false\n      addresses:\n        - ${NODES[name]}/24\n      routes:\n        - to: default\n          via: 192.168.1.1\n      nameservers:\n        addresses: [192.168.1.1]\n`, { mode: 0o600 });
  const hosts = m.text('/etc/hosts').replaceAll(was, name);
  m.put('/etc/hosts', hosts);
}
const bases: Record<string, World> = {};
// Adds the three computers to a world, each a copy of pc01 under its own name; made once, and copied from then on. `version`: with everything a node needs
// installed, at that version; without, as Ubuntu leaves them.
export function addNodes(world: World, version = '') {
  if (!bases[version]) {
    const base = bases[version] = new World();
    const first = world.machine('pc01')!.clone(base);
    for (const name of Object.keys(NODES)) { const m = first.clone(base); m.parts.set('kube-node', { pids: {}, shims: {}, logs: {}, told: 0, checked: 0, pressure: [] }); rename(m, name); base.machines.push(m); }
    for (const m of base.machines) {
      for (const name of ['kubectl', 'helm', 'kustomize', 'openssl', ...Object.keys(TOOLS)]) for (const dir of ['/usr/bin', '/usr/sbin', '/usr/local/bin']) { const path = `${dir}/${name}`, node = m.fs.has(path, ROOT, '/', false); if (node && !(name === 'openssl' && dir === '/usr/bin')) m.fs.unlink(path, ROOT); }
      if (version) at_(world, world.now() - 12 * DAY, () => { base.clock = world.clock; equip(m, version); });
    }
    base.clock = world.clock;
  }
  const copy = bases[version].clone();
  for (const m of copy.machines) { m.world = world; world.machines.push(m); }
  const pc = world.machine('pc01')!, key = makeKey(seeded('the key of student on pc01'), 'ed25519', 256, KEY_OF), text = writePrivate(seeded('the file of that key'), key, '');
  const own = (m: Machine, path: string, data: string, mode: number) => { m.put(path, data, { mode, uid: 1000, gid: 1000 }); const dir = m.fs.has(path.slice(0, path.lastIndexOf('/')))!; dir.uid = dir.gid = 1000; dir.mode = 0o700; };
  const nodes = copy.machines, names = [...nodes.map(m => [NODES[m.id], m.id]), ['192.168.1.10', 'pc01']];
  for (const m of [pc, ...nodes]) {
    if (!m.fs.has('/home/student/.ssh/id_ed25519')) { own(m, '/home/student/.ssh/id_ed25519', text, 0o600); own(m, '/home/student/.ssh/id_ed25519.pub', publicLine(key.pub), 0o644); }
    const known = nodes.map(node => { const host = serverKeys(node).find(one => one.type === 'ssh-ed25519')!; return `${node.id},${NODES[node.id]} ${host.type} ${host.blob}\n`; }).join('');
    m.append('/home/student/.ssh/known_hosts', known, 0o600); Object.assign(m.fs.has('/home/student/.ssh/known_hosts')!, { uid: 1000, gid: 1000 });
    if (m !== pc) own(m, '/home/student/.ssh/authorized_keys', publicLine(key.pub), 0o600);
    for (const [ip, name] of names) if (name !== m.hostname && !new RegExp(`\\s${name}(\\s|$)`, 'm').test(m.text('/etc/hosts'))) m.append('/etc/hosts', `${ip}\t${name}\n`);
  }
}
const SWAPLESS = (m: Machine) => { swap(m).areas = []; const text = m.text('/etc/fstab'); if (text) m.put('/etc/fstab', text.replace(/^(\/swap\.img|[^#\n]*\sswap\s)/gm, '#$1')); };
// The settings a node needs before anything is installed.
export function prepareNode(m: Machine) {
  SWAPLESS(m);
  m.put('/etc/modules-load.d/k8s.conf', 'overlay\nbr_netfilter\n'); m.put('/etc/sysctl.d/k8s.conf', 'net.bridge.bridge-nf-call-iptables  = 1\nnet.bridge.bridge-nf-call-ip6tables = 1\nnet.ipv4.ip_forward                 = 1\n');
  m.put('/proc/sys/net/ipv4/ip_forward', '1\n');
}
export function installRuntime(m: Machine, systemdCgroup: boolean) {
  m.put('/etc/containerd/config.toml', containerdConfig(systemdCgroup));
  m.put('/usr/lib/systemd/system/containerd.service', CONTAINERD_UNIT);
  const unit = addUnit(m, { name: 'containerd.service', description: 'containerd container runtime', type: 'notify', comm: 'containerd', exec: '/usr/bin/containerd', enabled: 'enabled', docs: ['https://containerd.io'] });
  systemd(m).programs['containerd.service'] = TOOLS.containerd;
  return unit;
}
export function installKubelet(m: Machine) {
  m.put('/usr/lib/systemd/system/kubelet.service', UNIT); m.put(DROPIN_AT, DROPIN); m.put('/etc/default/kubelet', 'KUBELET_EXTRA_ARGS=\n');
  m.fs.mkdirp(MANIFESTS); m.fs.mkdirp('/var/lib/kubelet');
  const unit = addUnit(m, { name: 'kubelet.service', description: 'kubelet: The Kubernetes Node Agent', type: 'simple', comm: 'kubelet', exec: '/usr/bin/kubelet', enabled: 'enabled', docs: ['https://kubernetes.io/docs/'], ports: PORTS_OF.map(port => ({ ...port })) });
  systemd(m).programs['kubelet.service'] = TOOLS.kubelet;
  return unit;
}
const PORTS_OF: NonNullable<Unit['ports']> = [{ proto: 'tcp', port: 10250 }, { proto: 'tcp', port: 10248, addr: '127.0.0.1' }];
// The same when apt puts it on a computer.
EFFECTS.ubuntu.kubelet = { unit: [{ name: 'kubelet.service', description: 'kubelet: The Kubernetes Node Agent', type: 'simple', comm: 'kubelet', exec: '/usr/bin/kubelet', docs: ['https://kubernetes.io/docs/'], ports: PORTS_OF, text: UNIT }], files: { [DROPIN_AT]: DROPIN, '/etc/default/kubelet': 'KUBELET_EXTRA_ARGS=\n' }, dirs: [[MANIFESTS, 'root'], ['/var/lib/kubelet', 'root']] };
// The files by which a node belongs to the cluster.
export function enrol(m: Machine, server: string, when: number) {
  const name = m.hostname, ca = m.text(`${PKI}/ca.crt`), authority = readCert(ca)!, cert = sign(`O = system:nodes, CN = system:node:${name}`, when, { by: authority, usage: 'client', seed: `kubelet ${name} ${when}` });
  m.put('/var/lib/kubelet/pki/kubelet-client-current.pem', pemOf(cert) + keyPem(cert.key), { mode: 0o600 });
  const own = sign(`CN = ${name}-ca@${Math.floor(when / 1000)}`, when, { seed: `kubelet server ${name} ${when}` });
  m.put('/var/lib/kubelet/pki/kubelet.crt', pemOf({ ...own, subject: `CN = ${name}@${Math.floor(when / 1000)}`, usage: 'server', ca: undefined })); m.put('/var/lib/kubelet/pki/kubelet.key', keyPem(own.key), { mode: 0o600 });
  m.put('/etc/kubernetes/kubelet.conf', kubeconfig({ server, ca, user: `system:node:${name}`, files: '/var/lib/kubelet/pki/kubelet-client-current.pem' }), { mode: 0o600 });
  m.put('/var/lib/kubelet/config.yaml', KUBELET_CONFIG); m.put('/var/lib/kubelet/kubeadm-flags.env', FLAGS_ENV);
}
export function writeManifests(m: Machine, plane: Plane) { for (const part of PARTS) m.put(`${MANIFESTS}/${part}.yaml`, manifestOf(part, plane), { mode: 0o600 }); }
const CRICTL = `runtime-endpoint: unix://${SOCKET}\nimage-endpoint: unix://${SOCKET}\ntimeout: 10\n`;
export const setUp = (m: Machine, name: string) => { const unit = findUnit(m, name)!; unit.active = 'active'; unit.sub = 'running'; unit.since = m.bootedAt + 21_000; unit.pid = m.spawn({ args: unit.exec, comm: unit.comm, stat: 'Ssl', unit: unit.name, start: unit.since, rss: name === 'kubelet' ? 92_400 : 61_300, vsz: 1_938_000 }).pid; };
function equip(m: Machine, version: string) { prepareNode(m); stock(m, version); installRuntime(m, true); installKubelet(m); m.put('/etc/crictl.yaml', CRICTL); reloadQuietly(m); }
// The one that containerd takes for its sandboxes; kubeadm has its own beside it on the control plane.
export const NODE_IMAGES = ['registry.k8s.io/pause:3.10.1'];
// A cluster that has run for some days on its three computers.
// The keys come first: the learner's kubeconfig on pc01 is signed with them.
export const certify = (world: World) => { const cp = world.machine('cp01')!, born = cp.now() - 12 * DAY; at_(world, born, () => makePki(cp, 'cp01', CP, API, born)); };
// Does something as it was done at an earlier time, for the dates of the files.
function at_(world: World, when: number, run: () => void) { const { clock } = world; world.clock = when; try { run(); } finally { world.clock = clock; } }
export function raiseNodes(world: World, k: Cluster) {
  const plane: Plane = { ...PRACTICE, version: k.version ?? PRACTICE.version };
  const cp = world.machine('cp01')!, born = Date.parse(all(k, 'Node')[0].metadata.creationTimestamp);
  k.statics = { cp01: [], node01: [], node02: [] }; k.store = 'live'; k.stores = {};
  at_(world, born, () => {
    cp.put('/var/lib/etcd/member/snap/db', 'etcd-db live\n', { mode: 0o600 }); Object.assign(cp.fs.has('/var/lib/etcd')!, { mode: 0o700 }); cp.put('/var/lib/etcd/member/wal/0000000000000000-0000000000000000.wal', '', { mode: 0o600 });
    writeManifests(cp, plane);
  });
  for (const name of Object.keys(NODES)) at_(world, born, () => {
    const m = world.machine(name)!;
    if (name !== 'cp01') m.put(`${PKI}/ca.crt`, cp.text(`${PKI}/ca.crt`));
    enrol(m, API, born);
  });
  for (const name of Object.keys(NODES)) {
    const m = world.machine(name)!;
    socket(m); setUp(m, 'containerd');
    checkKubelet(m, findUnit(m, 'kubelet')!); setUp(m, 'kubelet');
    findUnit(m, 'kubelet')!.exec = commandOf(m);
    m.procs.get(findUnit(m, 'kubelet')!.pid!)!.args = commandOf(m);
    greet(m, m.bootedAt + 21_500, name);
  }
  for (const tool of ['etcdctl', 'etcdutl']) place(cp, tool, 17_000_000);
  for (const [home, id] of [['/root', 0], ['/home/student', 1000]] as const) { cp.put(`${home}/.kube/config`, cp.text('/etc/kubernetes/admin.conf'), { mode: 0o600, uid: id, gid: id }); const dir = cp.fs.has(`${home}/.kube`)!; dir.uid = dir.gid = id; }
  for (const node of all(k, 'Node')) for (const image of NODE_IMAGES) k.pulled[`${node.metadata.name} ${image}`] = true;
  k.pulled[`cp01 registry.k8s.io/pause:${PAUSE_IMAGE}`] = true;
  for (const pod of all(k, 'Pod')) for (const c of pod.spec.containers) k.pulled[`${pod.spec.nodeName} ${c.image}`] = true;
  observe(world, k, true);
  const etcd = k.statics.cp01.find(s => s.part === 'etcd')!;
  etcd.ran = podOfStatic(k, etcd, 'cp01')?.run?.containers[0].since;
}
// The computers alone, as Ubuntu leaves them: apt knows the packages of Kubernetes once their repository is written down.
export function raiseBare(world: World) { for (const name of Object.keys(NODES)) { const m = world.machine(name)!; offer(m); m.put('/opt/practice/prepare-node.sh', PREPARE, { mode: 0o755 }); } }
// For a lab's setup: all that a node needs before kubeadm.
const PREPARE = `#!/bin/bash
# 実技の用意のために、kubeadm の前にすることをまとめて行う（使い方: prepare-node.sh [1.37 か 1.36]）
v=\${1:-1.37}
{
  swapoff -a; sed -i 's,^/swap,#/swap,' /etc/fstab
  printf 'overlay\\nbr_netfilter\\n' > /etc/modules-load.d/k8s.conf; modprobe overlay; modprobe br_netfilter
  echo 'net.ipv4.ip_forward = 1' > /etc/sysctl.d/k8s.conf; sysctl --system
  apt-get update; apt-get install -y containerd
  mkdir -p /etc/containerd /etc/apt/keyrings
  containerd config default | sed 's/SystemdCgroup = false/SystemdCgroup = true/' > /etc/containerd/config.toml; systemctl restart containerd
  curl -fsSL "https://pkgs.k8s.io/core:/stable:/v$v/deb/Release.key" | gpg --dearmor --yes -o /etc/apt/keyrings/kubernetes-apt-keyring.gpg
  echo "deb [signed-by=/etc/apt/keyrings/kubernetes-apt-keyring.gpg] https://pkgs.k8s.io/core:/stable:/v$v/deb/ /" > /etc/apt/sources.list.d/kubernetes.list
  apt-get update; apt-get install -y kubelet kubeadm kubectl; apt-mark hold kubelet kubeadm kubectl
} > /dev/null 2>&1
`;
function socket(m: Machine) { if (m.fs.has(SOCKET)) return; const dir = m.fs.mkdirp('/run/containerd'), node = m.fs.create('s', 0o660, ROOT); m.fs.link(dir, 'containerd.sock', node); }
UNIT_CHECKS['containerd.service'] = (m, _unit, action) => {
  if (action !== 'start' || !m.parts.has('kube-node')) return null;
  systemd(m).programs['containerd.service'] = TOOLS.containerd;
  const part = nodePart(m), text = m.text('/etc/containerd/config.toml'), off = [...(/^\s*disabled_plugins\s*=\s*\[([^\]]*)\]/m.exec(text)?.[1] ?? '').matchAll(/"([^"]*)"|'([^']*)'/g)].map(hit => hit[1] ?? hit[2]);
  // Short names are only for settings of the first form, without a version.
  const short = /^\s*version\s*=\s*[23]\b/m.test(text) ? off.find(name => !/^io\.containerd\.[^.]+\.[^.]+/.test(name)) : undefined;
  if (short !== undefined) return [`containerd: invalid disabled plugin URI "${short}" expect io.containerd.x.vx`];
  socket(m);
  if (off.some(name => /^(io\.containerd\.grpc\.v1\.)?cri$/.test(name))) part.mute = true; else delete part.mute;
  return null;
};
// Why nothing on this computer can speak with a container runtime there, or null.
export const noRuntime = (m: Machine, at = SOCKET) => at.replace(/^\/var\/run\//, '/run/') !== SOCKET || !m.fs.has(SOCKET) ? `rpc error: code = Unavailable desc = connection error: desc = "transport: Error while dialing: dial unix ${at}: connect: no such file or directory"` : findUnit(m, 'containerd')?.active !== 'active' ? `rpc error: code = Unavailable desc = connection error: desc = "transport: Error while dialing: dial unix ${at}: connect: connection refused"` : nodePart(m).mute ? 'rpc error: code = Unimplemented desc = unknown service runtime.v1.RuntimeService' : null;

// The kubelet
// '5m0s' in milliseconds.
const spanOf = (text: string) => [...text.matchAll(/(\d+\.?\d*|\.\d+)(ms|h|m|s)/g)].reduce((sum, [, n, unit]) => sum + Number(n) * ({ h: 3_600_000, m: 60_000, s: 1000, ms: 1 }[unit] ?? 0), 0);
const FLAGS = new Set('address anonymous-auth authentication-token-webhook authorization-mode bootstrap-kubeconfig cert-dir cgroup-driver cgroup-root client-ca-file cloud-provider cluster-dns cluster-domain config config-dir container-log-max-files container-log-max-size container-runtime-endpoint cpu-manager-policy enable-server eviction-hard eviction-soft eviction-soft-grace-period eviction-minimum-reclaim eviction-max-pod-grace-period fail-swap-on feature-gates healthz-bind-address healthz-port hostname-override image-credential-provider-bin-dir image-credential-provider-config image-gc-high-threshold image-gc-low-threshold kube-api-burst kube-api-qps kube-reserved kubeconfig max-pods node-ip node-labels node-status-update-frequency pod-cidr pod-manifest-path pods-per-core port protect-kernel-defaults provider-id read-only-port register-node register-with-taints resolv-conf root-dir rotate-certificates runtime-request-timeout seccomp-default serialize-image-pulls sync-frequency system-reserved tls-cert-file tls-private-key-file topology-manager-policy v vmodule volume-plugin-dir'.split(' '));
const FIELDS = new Set('apiVersion kind address allowedUnsafeSysctls authentication authorization cgroupDriver cgroupRoot cgroupsPerQOS clusterDNS clusterDomain configMapAndSecretChangeDetectionStrategy containerLogMaxFiles containerLogMaxSize containerLogMaxWorkers containerLogMonitorInterval containerRuntimeEndpoint contentType cpuCFSQuota cpuCFSQuotaPeriod cpuManagerPolicy cpuManagerPolicyOptions cpuManagerReconcilePeriod crashLoopBackOff enableContentionProfiling enableControllerAttachDetach enableDebugFlagsHandler enableDebuggingHandlers enableProfilingHandler enableServer enableSystemLogHandler enableSystemLogQuery enforceNodeAllocatable eventBurst eventRecordQPS evictionHard evictionMaxPodGracePeriod evictionMinimumReclaim evictionPressureTransitionPeriod evictionSoft evictionSoftGracePeriod failCgroupV1 failSwapOn featureGates fileCheckFrequency hairpinMode healthzBindAddress healthzPort httpCheckFrequency imageGCHighThresholdPercent imageGCLowThresholdPercent imageMaximumGCAge imageMinimumGCAge imageServiceEndpoint kernelMemcgNotification kubeAPIBurst kubeAPIQPS kubeReserved kubeReservedCgroup kubeletCgroups localStorageCapacityIsolation logging makeIPTablesUtilChains maxOpenFiles maxParallelImagePulls maxPods memoryManagerPolicy memorySwap memoryThrottlingFactor mergeDefaultEvictionSettings nodeLeaseDurationSeconds nodeStatusMaxImages nodeStatusReportFrequency nodeStatusUpdateFrequency oomScoreAdj podCIDR podLogsDir podPidsLimit podsPerCore port protectKernelDefaults providerID qosReserved readOnlyPort registerNode registerWithTaints registryBurst registryPullQPS reservedMemory reservedSystemCPUs resolvConf rotateCertificates runOnce runtimeRequestTimeout seccompDefault serializeImagePulls serverTLSBootstrap showHiddenMetricsForVersion shutdownGracePeriod shutdownGracePeriodByPodPriority shutdownGracePeriodCriticalPods staticPodPath staticPodURL staticPodURLHeader streamingConnectionIdleTimeout syncFrequency systemCgroups systemReserved systemReservedCgroup tlsCertFile tlsCipherSuites tlsMinVersion tlsPrivateKeyFile topologyManagerPolicy topologyManagerPolicyOptions topologyManagerScope tracing userNamespaces volumePluginDir volumeStatsAggPeriod'.split(' '));
for (const name of ['memoryReservationPolicy', 'imagePullCredentialsVerificationPolicy', 'preloadedImagesVerificationAllowlist', 'defaultPodSysctls']) FIELDS.add(name);
const SIGNALS = ['memory.available', 'nodefs.available', 'nodefs.inodesFree', 'imagefs.available', 'imagefs.inodesFree', 'containerfs.available', 'containerfs.inodesFree', 'allocatableMemory.available', 'pid.available'];
// The types of the fields, as far as a mistake in them is likely; the fields of those that have some of their own.
const TYPES: Record<string, string> = Object.fromEntries([
  ['int32', 'port readOnlyPort healthzPort eventBurst eventRecordQPS registryBurst registryPullQPS maxPods podsPerCore kubeAPIBurst kubeAPIQPS imageGCHighThresholdPercent imageGCLowThresholdPercent containerLogMaxFiles containerLogMaxWorkers oomScoreAdj nodeStatusMaxImages nodeLeaseDurationSeconds evictionMaxPodGracePeriod maxParallelImagePulls'], ['int64', 'podPidsLimit maxOpenFiles'],
  ['bool', 'enableServer rotateCertificates serverTLSBootstrap enableDebuggingHandlers enableContentionProfiling cgroupsPerQOS cpuCFSQuota serializeImagePulls protectKernelDefaults failSwapOn failCgroupV1 makeIPTablesUtilChains registerNode enableControllerAttachDetach seccompDefault localStorageCapacityIsolation runOnce enableSystemLogHandler enableSystemLogQuery'],
  ['string', 'staticPodPath staticPodURL address tlsCertFile tlsPrivateKeyFile tlsMinVersion healthzBindAddress clusterDomain cgroupDriver cgroupRoot containerLogMaxSize resolvConf containerRuntimeEndpoint imageServiceEndpoint podCIDR hairpinMode topologyManagerPolicy topologyManagerScope cpuManagerPolicy memoryManagerPolicy volumePluginDir providerID podLogsDir systemCgroups kubeletCgroups'],
  ['Duration', 'syncFrequency fileCheckFrequency httpCheckFrequency streamingConnectionIdleTimeout nodeStatusUpdateFrequency nodeStatusReportFrequency imageMinimumGCAge imageMaximumGCAge volumeStatsAggPeriod cpuManagerReconcilePeriod runtimeRequestTimeout evictionPressureTransitionPeriod shutdownGracePeriod shutdownGracePeriodCriticalPods cpuCFSQuotaPeriod containerLogMonitorInterval'],
  ['[]string', 'clusterDNS enforceNodeAllocatable allowedUnsafeSysctls tlsCipherSuites'], ['map[string]string', 'evictionHard evictionSoft evictionSoftGracePeriod evictionMinimumReclaim systemReserved kubeReserved'], ['map[string]bool', 'featureGates'],
].flatMap(([type, names]) => names.split(' ').map(name => [name, type])));
interface Fields { [name: string]: string | Fields }
const WITHIN: Fields = { authentication: { anonymous: { enabled: 'bool' }, webhook: { enabled: 'bool', cacheTTL: 'Duration' }, x509: { clientCAFile: 'string' } }, authorization: { mode: 'string', webhook: { cacheAuthorizedTTL: 'Duration', cacheUnauthorizedTTL: 'Duration' } }, memorySwap: { swapBehavior: 'string' }, crashLoopBackOff: { maxContainerRestartPeriod: 'Duration' } };
// The fields of a kubelet's settings that it does not know, and what cannot be read as the type it should be, in the words of Go's JSON.
function readSettings(doc: Obj): { odd: string[]; wrong?: string } {
  const odd: string[] = [];
  let wrong: string | undefined;
  const isA = (value: Value) => Array.isArray(value) ? 'array' : value === null ? 'null' : typeof value === 'boolean' ? 'bool' : typeof value;
  const fits = (value: Value | undefined, type: string, path: string): void => {
    if (value === null || value === undefined || wrong) return;
    const is = isA(value), no = (what: string, to: string) => { wrong = `json: cannot unmarshal ${what} into Go struct field KubeletConfiguration.${path} of type ${to}`; };
    if (type === 'Duration') { if (is !== 'string') wrong = `json: cannot unmarshal ${is} into Go value of type string`; else if (!/^([-+]?(\d+(\.\d*)?|\.\d+)(ns|us|µs|ms|s|m|h))+$|^0$/.test(String(value))) wrong = `time: ${/^\d+$/.test(String(value)) ? 'missing unit in' : 'invalid'} duration "${String(value)}"`; } else if (/^int/.test(type)) { if (is !== 'number') no(is, type); else if (!Number.isInteger(value)) no(`number ${String(value)}`, type); } else if (type === '[]string') { if (is !== 'array') no(is, type); else for (const one of value as Value[]) fits(one, 'string', path); } else if (type.startsWith('map')) { if (!isMap(value)) no(is, type); else for (const one of Object.values(value)) fits(one, type.slice(11), path); } else if (is !== type) no(is, type);
  };
  const walk = (at_: Obj, fields: Fields | null, path: string) => {
    for (const [name, value] of Object.entries(at_)) {
      const here = path + name, known = fields ? fields[name] : FIELDS.has(name) ? TYPES[name] ?? WITHIN[name] ?? '' : undefined;
      if (known === undefined) odd.push(here); else if (typeof known === 'string') { if (known) fits(value, known, here); } else if (isMap(value)) walk(value, known, `${here}.`); else if (value !== null) fits(value, `v1beta1.Kubelet${name[0].toUpperCase()}${name.slice(1)}`, here);
    }
  };
  walk(doc, null, '');
  return { odd, ...(wrong && { wrong }) };
}
// What the kubelet holds against the values (pkg/kubelet/apis/config/validation), those that a slip of the hand makes.
function faultsIn(doc: Obj): string[] {
  const out: string[] = [], n = (name: string) => typeof doc[name] === 'number' ? doc[name] : undefined, text = (name: string) => typeof doc[name] === 'string' && doc[name] !== '' ? doc[name] : undefined;
  const range = (name: string, flag: string, low: number, high: number, zero = false) => { const value = n(name); if (value !== undefined && (value < low || value > high) && !(zero && value === 0)) out.push(`${name} (--${flag}) ${value} must be between ${name === 'readOnlyPort' ? 0 : low} and ${high}, inclusive`); };
  for (const [name, flag] of [['eventBurst', 'event-burst'], ['eventRecordQPS', 'event-qps']]) if ((n(name) ?? 0) < 0) out.push(`${name} (--${flag}) ${n(name)} must not be a negative number`);
  range('healthzPort', 'healthz-port', 1, 65_535, true); range('imageGCHighThresholdPercent', 'image-gc-high-threshold', 0, 100); range('imageGCLowThresholdPercent', 'image-gc-low-threshold', 0, 100);
  const low = n('imageGCLowThresholdPercent') ?? 80, high = n('imageGCHighThresholdPercent') ?? 85;
  if (low >= high) out.push(`imageGCLowThresholdPercent (--image-gc-low-threshold) ${low} must be less than imageGCHighThresholdPercent (--image-gc-high-threshold) ${high}`);
  for (const [name, flag] of [['kubeAPIBurst', 'kube-api-burst'], ['kubeAPIQPS', 'kube-api-qps'], ['maxOpenFiles', 'max-open-files'], ['maxPods', 'max-pods']]) if ((n(name) ?? 0) < 0) out.push(`${name} (--${flag}) ${n(name)} must not be a negative number`);
  range('oomScoreAdj', 'oom-score-adj', -1000, 1000);
  if ((n('podsPerCore') ?? 0) < 0) out.push(`podsPerCore (--pods-per-core) ${n('podsPerCore')} must not be a negative number`);
  range('port', 'port', 1, 65_535, true); range('readOnlyPort', 'read-only-port', 1, 65_535, true);
  for (const [name, flag] of [['registryBurst', 'registry-burst'], ['registryPullQPS', 'registry-qps']]) if ((n(name) ?? 0) < 0) out.push(`${name} (--${flag}) ${n(name)} must not be a negative number`);
  if (text('topologyManagerPolicy') && !['none', 'best-effort', 'restricted', 'single-numa-node'].includes(text('topologyManagerPolicy')!)) out.push(`topologyManagerPolicy (--topology-manager-policy) "${text('topologyManagerPolicy')}" must be one of: ["none" "best-effort" "restricted" "single-numa-node"]`);
  if (text('hairpinMode') && !['none', 'hairpin-veth', 'promiscuous-bridge'].includes(text('hairpinMode')!)) out.push(`option "${text('hairpinMode')}" specified for hairpinMode (--hairpin-mode). Valid options are "none", "hairpin-veth" or "promiscuous-bridge"`);
  if ((n('containerLogMaxFiles') ?? 5) <= 1) out.push('containerLogMaxFiles must be greater than 1');
  return out;
}
// The command line that the unit and its files make.
function commandOf(m: Machine): string {
  const env: Record<string, string> = {}, unit = [m.text('/usr/lib/systemd/system/kubelet.service'), ...[DROPIN_AT, ...['/etc/systemd/system/kubelet.service.d', '/usr/lib/systemd/system/kubelet.service.d'].flatMap(dir => { const node = m.fs.has(dir); return node?.type === 'd' ? m.fs.list(node).filter(name => name.endsWith('.conf') && `${dir}/${name}` !== DROPIN_AT).map(name => `${dir}/${name}`) : []; })].map(path => m.text(path))].join('\n');
  const read = (text: string) => { const hit = /^(\w+)=(.*)$/.exec(text.trim()); if (hit) env[hit[1]] = hit[2].replace(/^(["'])(.*)\1$/, '$2'); };
  for (const [, text] of unit.matchAll(/^Environment="?(.*?)"?$/gm)) read(text);
  for (const [, path] of unit.matchAll(/^EnvironmentFile=-?(\S+)/gm)) m.text(path).split('\n').forEach(read);
  const line = [...unit.matchAll(/^ExecStart=(.*)$/gm)].map(hit => hit[1]).at(-1) || '/usr/bin/kubelet';
  return line.replace(/\$\{?(\w+)\}?/g, (_, name: string) => env[name] ?? '').replace(/\s+/g, ' ').trim();
}
const fatal = (m: Machine, message: string) => [`${klog(m.now(), `server.go:532] "Kubelet version" kubeletVersion="${versionOn(m, 'kubelet')}"`).replace(/ {7}1 /, ' {pid} ')}`, `${klog(m.now(), `run.go:72] "command failed" err="${message.replace(/"/g, '\\"')}"`, 'E').replace(/ {7}1 /, ' {pid} ')}`];
// What the kubelet reads as it starts, or the lines it gives up with.
function checkKubelet(m: Machine, unit: Unit): string[] | null {
  const command = commandOf(m), flags = Object.fromEntries(command.split(' ').slice(1).map(word => { const hit = /^--?([^=]+)=?(.*)$/.exec(word); return hit ? [hit[1], hit[2]] : [word, '']; })), odd = Object.keys(flags).find(name => !FLAGS.has(name));
  unit.exec = command;
  if (odd !== undefined) return fatal(m, `failed to parse kubelet flag: unknown flag: --${odd}`).slice(1);
  let doc: Value = {}, unknown: string | undefined;
  const path = flags.config, bad = (why: string) => fatal(m, `failed to load kubelet config file, path: ${path}, error: failed to load Kubelet config file ${path}, error ${why}`).slice(1);
  if (path) {
    if (m.fs.has(path)?.type !== 'f') return bad(`failed to read kubelet config file "${path}", error: open ${path}: no such file or directory`);
    if (!m.text(path).trim()) return bad(`kubelet config file "${path}" was empty`);
    try { [doc] = readYaml(m.text(path)); } catch (error) { if (error instanceof YamlError) return bad(`failed to decode: ${error.message}`); throw error; }
    if (!isMap(doc) || doc.kind !== 'KubeletConfiguration' || doc.apiVersion !== 'kubelet.config.k8s.io/v1beta1') return bad(`failed to decode: ${isMap(doc) && doc.kind ? `no kind "${String(doc.kind)}" is registered for version "${String(doc.apiVersion ?? '')}"` : "Object 'Kind' is missing"}`);
    // A field that it does not know is only warned of; a value of the wrong type, or one that makes no sense, it does not start with.
    const { odd: names, wrong } = readSettings(doc);
    if (wrong) return bad(`failed to decode: ${wrong}`);
    if (names.length) unknown = `strict decoding error: ${names.map(name => `unknown field "${name}"`).join(', ')}`;
    const faults = faultsIn(doc).map(why => `invalid configuration: ${why}`);
    if (faults.length) return fatal(m, `failed to validate kubelet configuration, error: ${faults.length > 1 ? `[${faults.join(', ')}]` : faults[0]}, path: ${path}`).slice(1);
  }
  const areas = swap(m).areas;
  if (areas.length && at(doc, 'failSwapOn') !== false && flags['fail-swap-on'] !== 'false') return fatal(m, `failed to run Kubelet: running with swap on is not supported, please disable swap or set --fail-swap-on flag to false. /proc/swaps contained: [${swapTable(m).trim().split('\n').join(' ')}]`);
  const ca = at(doc, 'authentication', 'x509', 'clientCAFile');
  if (ca && m.fs.has(String(ca))?.type !== 'f') return fatal(m, `failed to construct kubelet dependencies: unable to load client CA file ${String(ca)}: open ${String(ca)}: no such file or directory`);
  if (ca && !m.text(String(ca)).includes('BEGIN CERTIFICATE')) return fatal(m, `failed to construct kubelet dependencies: unable to load client CA file ${String(ca)}: data does not contain any valid RSA or ECDSA certificates`);
  const conf = flags.kubeconfig || '/etc/kubernetes/kubelet.conf', config = readConfig(m, conf), boot = flags['bootstrap-kubeconfig'];
  if (m.fs.has(conf)?.type !== 'f') return fatal(m, `failed to run Kubelet: unable to load bootstrap kubeconfig: stat ${boot || conf}: no such file or directory`);
  if (!config) return fatal(m, `failed to run Kubelet: invalid configuration: no server found for cluster "kubernetes"`);
  if (!config.cert) return fatal(m, `failed to run Kubelet: unable to read client-cert /var/lib/kubelet/pki/kubelet-client-current.pem for system:node:${m.hostname} due to open /var/lib/kubelet/pki/kubelet-client-current.pem: no such file or directory`);
  const endpoint = (flags['container-runtime-endpoint'] || String(at(doc, 'containerRuntimeEndpoint') || `unix://${SOCKET}`)).replace(/^unix:\/\//, ''), mute = noRuntime(m, endpoint);
  if (mute) return fatal(m, `failed to run Kubelet: validate service connection: validate CRI v1 runtime API for endpoint "unix://${endpoint}": ${mute}`);
  const mode = at(doc, 'authorization', 'mode');
  if (mode && !['Webhook', 'AlwaysAllow'].includes(String(mode))) return fatal(m, `failed to run Kubelet: unknown authorization mode ${String(mode)}`);
  const url = /^https?:\/\/([^:/]+):?(\d+)?/.exec(config.server), eviction = at(doc, 'evictionHard'), health = Number(at(doc, 'healthzPort') ?? 10248), names = at(doc, 'clusterDNS');
  const threshold = isMap(eviction) ? Object.entries(eviction).map(([key, value]) => !SIGNALS.includes(key) ? `unsupported eviction signal ${key}` : /^\d+(\.\d+)?(%|[numkKMGTPE]i?)?$/.test(String(value)) ? '' : "quantities must match the regular expression '^([+-]?[0-9.]+)([eEinumkKMGTP]*[-+]?[0-9]*)$'").find(Boolean) : '';
  if (threshold) return fatal(m, `failed to run Kubelet: ${threshold}`);
  unit.ports = [{ proto: 'tcp', port: Number(at(doc, 'port') ?? 10250) || 10250 }, ...(health ? [{ proto: 'tcp' as const, port: health, addr: String(at(doc, 'healthzBindAddress') || '127.0.0.1') }] : []), ...(Number(at(doc, 'readOnlyPort') ?? 0) ? [{ proto: 'tcp' as const, port: Number(at(doc, 'readOnlyPort')) }] : [])];
  nodePart(m).live = { version: versionOn(m, 'kubelet'), statics: String(at(doc, 'staticPodPath') ?? ''), server: config.server, host: url?.[1] ?? '', port: url?.[2] ?? '443', eviction: isMap(eviction) ? Object.fromEntries(Object.entries(eviction).map(([key, value]) => [key, String(value)])) : {}, settle: spanOf(String(at(doc, 'evictionPressureTransitionPeriod') ?? '')) || SETTLE, ...(unknown && { odd: unknown }), dns: Array.isArray(names) ? names.map(String).filter(ip => /^\d+(\.\d+){3}$/.test(ip)) : [], ...(!ca && at(doc, 'authentication', 'anonymous', 'enabled') !== true && { shut: true as const }) };
  return null;
}
UNIT_CHECKS['kubelet.service'] = (m, unit, action) => action === 'start' && m.parts.has('kube-node') ? checkKubelet(m, unit) : null;
UNIT_STARTED['kubelet.service'] = m => {
  const pc = m.world.machines.find(other => other.parts.has('kube')), k = pc?.parts.get('kube') as Cluster | undefined;
  greet(m, m.now(), m.hostname);
  if (!k) return;
  advance(k, pc!.now());
  const { live } = nodePart(m), sick = k.health[m.hostname], node = find(k, 'Node', m.hostname) ?? (k.statics && live && !apiDown(k) && !trouble(m, live) ? register(m, k) : undefined);
  // What it was short of before is not known to it; it looks anew.
  if (sick) { delete sick.pressure; delete sick.eased; }
  if (node && !apiDown(k)) { tell(k, node, 'Starting', 'Starting kubelet.', 'kubelet'); for (const [reason] of [['NodeHasSufficientMemory'], ['NodeHasNoDiskPressure'], ['NodeHasSufficientPID']]) tell(k, node, reason, `Node ${m.hostname} status is now: ${reason}`, 'kubelet'); tell(k, node, 'NodeAllocatableEnforced', 'Updated Node Allocatable limit across pods', 'kubelet'); }
  observe(m.world, k, false, true);
};
// A kubelet that the API server lets in makes its node known: not ready until it has said more of itself.
export function register(m: Machine, k: Cluster, control = false): Thing {
  const name = m.hostname, node = addNode(k, name, control, nodePart(m).live?.version ?? versionOn(m, 'kubelet')), ready = node.status.conditions!.find(c => c.type === 'Ready')!;
  Object.assign(ready, { status: 'False', reason: 'KubeletNotReady', message: 'container runtime status check may not have completed yet' });
  node.spec.taints = [...(node.spec.taints ?? []), { effect: 'NoSchedule', key: 'node.kubernetes.io/not-ready', timeAdded: iso(k.at) }];
  k.statics![name] ??= []; delete k.health[name];
  tell(k, node, 'RegisteredNode', `Node ${name} event: Registered Node ${name} in Controller`, 'node-controller');
  return node;
}
const write = (m: Machine, when: number, text: string, level = 'I') => { const unit = findUnit(m, 'kubelet'); log(m, 'kubelet', klog(when, text, level, unit?.pid ?? 1), { at: when, pid: unit?.pid, unit: 'kubelet.service', priority: level === 'E' ? 3 : 6 }); };
function greet(m: Machine, when: number, name: string) {
  const odd = nodePart(m).live?.odd;
  if (odd) write(m, when, `codec.go:98] "Using lenient decoding as strict decoding failed" err=${JSON.stringify(odd)}`);
  for (const text of [`server.go:532] "Kubelet version" kubeletVersion="${nodePart(m).live?.version ?? versionOn(m, 'kubelet')}"`, 'server.go:534] "Golang settings" GOGC="" GOMAXPROCS="" GOTRACEBACK=""', `dynamic_cafile_content.go:161] "Starting controller" name="client-ca-bundle::${PKI}/ca.crt"`, `kubelet.go:480] "Attempting to sync node with API server"`, `kubelet.go:386] "Adding static pod path" path="${nodePart(m).live?.statics ?? MANIFESTS}"`, 'server.go:1262] "Started kubelet"', `kubelet_node_status.go:75] "Attempting to register node" node="${name}"`]) write(m, when, text);
}

// Why the kubelet cannot speak with the API server though that runs: as its log has it, or null.
function trouble(m: Machine, live: Live): string | null {
  const { host, port, server } = live, path = `${server}/api/v1/nodes/${m.hostname}?timeout=10s`, dial = (why: string) => `Get "${path}": dial tcp ${lookup(m, host) ?? host}:${port}: ${why}`;
  if (!lookup(m, host)) return `Get "${path}": dial tcp: lookup ${host} on 127.0.0.53:53: no such host`;
  const got = reach(m, host, Number(port));
  if (!got.ok) return dial(got.why === 'refused' ? 'connect: connection refused' : got.why === 'route' ? 'connect: no route to host' : 'i/o timeout');
  if (got.machine?.id !== 'cp01') return dial('connect: connection refused');
  return distrust(m, got.machine, readConfig(m, '/etc/kubernetes/kubelet.conf'), path);
}
function distrust(m: Machine, cp: Machine, config: ReturnType<typeof readConfig>, path: string): string | null {
  const theirs = certAt(cp, `${PKI}/apiserver.crt`), trusted = certAt(cp, `${PKI}/ca.crt`), now = m.now();
  if (theirs && theirs.until < now) return `Get "${path}": tls: failed to verify certificate: x509: certificate has expired or is not yet valid: current time ${stampOf(now)} is after ${stampOf(theirs.until)}`;
  if (config?.ca && theirs && config.ca.key !== theirs.by) return `Get "${path}": tls: failed to verify certificate: x509: certificate signed by unknown authority`;
  if (config?.cert && (config.cert.until < now || (trusted && config.cert.by !== trusted.key))) return 'Unauthorized';
  return null;
}
const stampOf = (when: number) => new Date(when).toISOString().replace(/\.\d+Z/, 'Z');
// kubectl's own way to the server
GATES.push((m, k) => {
  if (!k.statics) return null;
  const home = m.parts.has('kube-node') || m.parts.has('kube') ? CP : null, got = home && reach(m, home, 6443);
  if (!got) return null;
  if (!got.ok) return got.why === 'refused' ? `The connection to the server ${CP}:6443 was refused - did you specify the right host or port?` : `Unable to connect to the server: dial tcp ${CP}:6443: ${got.why === 'route' ? 'connect: no route to host' : 'i/o timeout'}`;
  const theirs = got.machine && certAt(got.machine, `${PKI}/apiserver.crt`);
  return theirs && theirs.until < m.now() ? `Unable to connect to the server: tls: failed to verify certificate: x509: certificate has expired or is not yet valid: current time ${stampOf(m.now())} is after ${stampOf(theirs.until)}` : null;
});

// The API server's way to the kubelet of a node, for logs and exec.
LINES.push((k, node) => {
  const world = WORLDS.get(k), m = k.statics && world?.machine(node), cp = world?.machine('cp01');
  if (!m || !cp) return null;
  const ip = NODES[node], port = findUnit(m, 'kubelet')?.ports?.[0].port ?? 10250, got = reach(cp, ip, port), { live } = nodePart(m);
  if (!got.ok || findUnit(m, 'kubelet')?.active !== 'active') return `dial tcp ${ip}:${port}: ${got.ok || got.why === 'refused' ? 'connect: connection refused' : got.why === 'route' ? 'connect: no route to host' : 'i/o timeout'}`;
  return live?.shut ? 'Unauthorized' : null;
});

// Between the computers and the cluster
export const cidOf = (pod: Thing, c: Container, attempt: number) => hashOf(`container ${pod.metadata.annotations?.['kubernetes.io/config.hash'] ?? pod.metadata.uid} ${c.name} ${attempt}`);
export const sandboxOf = (pod: Thing) => hashOf(`sandbox ${pod.metadata.annotations?.['kubernetes.io/config.hash'] ?? pod.metadata.uid}`);
export const dirOf = (pod: Thing) => `${pod.metadata.namespace}_${pod.metadata.name}_${pod.metadata.annotations?.['kubernetes.io/config.hash'] ?? pod.metadata.uid}`;
export const podsOn = (k: Cluster, node: string) => k.health[node]?.wiped ? [] : all(k, 'Pod').filter(pod => pod.spec.nodeName === node && pod.run);
export const boxesOf = (pod: Thing): { c: Container; box: Box; init: boolean }[] => [...(pod.spec.initContainers ?? []).map((c, i) => ({ c, box: pod.run?.init?.[i] as Box, init: true })), ...pod.spec.containers.map((c, i) => ({ c, box: pod.run?.containers[i] as Box, init: false }))].filter(one => one.box);
const COMMANDS: Record<string, string> = { nginx: 'nginx: master process nginx -g daemon off;', httpd: 'httpd -DFOREGROUND', redis: 'redis-server *:6379', hello: '/hello', coredns: '/coredns -conf /etc/coredns/Corefile', 'kube-proxy': '/usr/local/bin/kube-proxy --config=/var/lib/kube-proxy/config.conf --hostname-override={node}', busybox: 'sh', node: 'calico-node -felix', 'kube-controllers': '/usr/bin/kube-controllers' };
const RSS: Record<string, number> = { 'kube-apiserver': 262_000, etcd: 58_000, 'kube-controller-manager': 96_000, 'kube-scheduler': 52_000, 'kube-proxy': 41_000, coredns: 36_000 };
const PORTS: Record<string, { port: number; addr?: string }[]> = { 'kube-controller-manager': [{ port: 10257, addr: '127.0.0.1' }], 'kube-scheduler': [{ port: 10259, addr: '127.0.0.1' }], etcd: [{ port: 2379, addr: '127.0.0.1' }, { port: 2379, addr: CP }, { port: 2380, addr: CP }, { port: 2381, addr: '127.0.0.1' }], 'kube-proxy': [{ port: 10249, addr: '127.0.0.1' }, { port: 10256 }] };
const nameOfImage = (c: Container) => taggedOf(c.image).replace(/^.*\//, '').replace(/:.*$/, '');

// The containers of a node as processes, with the ports of the cluster's own; one that was killed there has ended.
function processes(m: Machine, k: Cluster): boolean {
  const part = nodePart(m), name = m.hostname, alive = new Set<string>(), list = listeners(m);
  let moved = false;
  for (const pod of podsOn(k, name)) for (const { c, box } of boxesOf(pod)) {
    if (box.state !== 'running') continue;
    const id = cidOf(pod, c, box.restarts), pid = part.pids[id];
    if (pid !== undefined && !m.procs.has(pid)) { Object.assign(box, { last: { exit: 137, reason: 'Error', from: box.since, to: k.at }, state: 'terminated', reason: 'Error', since: k.at, until: undefined, exit: 137, ready: false }); moved = true; continue; }
    alive.add(id);
    if (pid !== undefined) continue;
    const image = nameOfImage(c), args = [...(c.command ?? (c.args && COMMANDS[image] ? [COMMANDS[image].split(' ')[0]] : [])), ...(c.args ?? [])].join(' ') || (COMMANDS[image] ?? image).replace('{node}', name), start = Math.max(box.since, m.bootedAt + 40_000), sandbox = sandboxOf(pod);
    const shim = m.spawn({ args: `/usr/bin/containerd-shim-runc-v2 -namespace k8s.io -id ${sandbox} -address ${SOCKET}`, comm: 'containerd-shim', stat: 'Sl', rss: 12_400, vsz: 1_238_000, start });
    const main = m.spawn({ args, ppid: shim.pid, stat: 'Ssl', rss: RSS[image] ?? 7_200, vsz: 1_290_000, start, ...(image === 'nginx' && { comm: 'nginx' }) });
    // Those that work for a web server.
    for (let n = args.startsWith('nginx: master') ? 2 : args === COMMANDS.httpd ? 3 : 0; n > 0; n--) m.spawn({ args: image === 'nginx' ? 'nginx: worker process' : args, ppid: main.pid, comm: image, uid: image === 'nginx' ? 101 : 33, stat: 'S', rss: 4_100, vsz: 1_290_000, start });
    part.pids[id] = main.pid; part.shims[id] = shim.pid; delete part.removed?.[id];
    if (/registry\.k8s\.io\//.test(c.image)) for (const { port, addr } of image === 'kube-apiserver' ? [{ port: staticOf(k, pod)?.port ?? 6443, addr: undefined }] : PORTS[image] ?? []) list.push({ proto: 'tcp', port, addr: addr ?? '*', pid: main.pid, comm: main.comm, inbox: '', done: false });
  }
  for (const [id, pid] of Object.entries(part.pids)) if (!alive.has(id)) {
    for (const [other, { ppid }] of [...m.procs]) if (ppid === pid) m.procs.delete(other);
    m.procs.delete(pid); m.procs.delete(part.shims[id]);
    for (let i = list.length - 1; i >= 0; i--) if (list[i].pid === pid) list.splice(i, 1);
    delete part.pids[id]; delete part.shims[id];
  }
  return moved;
}
// /var/log/pods and /var/log/containers
// The parts of the cluster write their logs to standard error, all but CoreDNS.
export const byErr = (c: Container, line: Box['log'][number]) => line.err === true || /^registry\.k8s\.io\/(?!coredns|e2e)/.test(c.image);
function writeLogs(m: Machine, k: Cluster) {
  const { logs } = nodePart(m), seen = new Set<string>();
  const line = (one: Box['log'][number], err: boolean) => `${new Date(one.at + 9 * 3_600_000).toISOString().replace('Z', '')}000000+09:00 ${err ? 'stderr' : 'stdout'} F ${one.text}\n`;
  for (const pod of podsOn(k, m.hostname)) for (const { c, box } of boxesOf(pod)) {
    if (box.state === 'waiting' && !box.last) continue;
    const dir = `/var/log/pods/${dirOf(pod)}/${c.name}`;
    for (const [n, list] of [[box.restarts - 1, box.old], [box.restarts, box.log]] as const) {
      if (n < 0 || (n < box.restarts && !(`${dir}/${n}.log` in logs) && !list.length)) continue;
      const path = `${dir}/${n}.log`, had = logs[path];
      seen.add(path);
      if (had === list.length) continue;
      if (had === undefined || had > list.length) m.put(path, list.map(one => line(one, byErr(c, one))).join(''), { mode: 0o640 }); else m.append(path, list.slice(had).map(one => line(one, byErr(c, one))).join(''));
      logs[path] = list.length;
      if (had === undefined) { m.fs.mkdirp('/var/log/containers'); m.fs.symlink(path, `/var/log/containers/${pod.metadata.name}_${pod.metadata.namespace}_${c.name}-${cidOf(pod, c, n)}.log`, ROOT); }
    }
  }
  for (const path of Object.keys(logs)) if (!seen.has(path)) {
    delete logs[path];
    const links = m.fs.has('/var/log/containers');
    if (links) for (const name of m.fs.list(links)) if (m.fs.has(`/var/log/containers/${name}`, ROOT, '/', false)?.target === path) m.fs.unlink(`/var/log/containers/${name}`, ROOT);
    if (m.fs.has(path)) m.fs.unlink(path, ROOT);
    for (let dir = path.slice(0, path.lastIndexOf('/')); dir !== '/var/log/pods'; dir = dir.slice(0, dir.lastIndexOf('/'))) { const node = m.fs.has(dir); if (node?.type !== 'd' || node.entries!.size) break; m.fs.rmdir(dir, ROOT); }
  }
}
// What the kubelet goes on writing while something is wrong: at most some lines for the time that has passed.
function complain(m: Machine, k: Cluster, why: string | null, mute: string | null) {
  const part = nodePart(m), now = k.at, from = Math.max(part.told, now - 50_000), pods = podsOn(k, m.hostname);
  if (now - part.told < 10_000) return;
  for (let when = from + 10_000; when <= now; when += 10_000) {
    const error = why ?? (apiDown(k) ? `Get "${part.live?.server ?? API}/api/v1/nodes/${m.hostname}?timeout=10s": dial tcp ${CP}:6443: connect: connection refused` : null);
    if (error) {
      write(m, when, `controller.go:145] "Failed to ensure lease exists, will retry" err=${JSON.stringify(error.replace(`/api/v1/nodes/${m.hostname}`, `/apis/coordination.k8s.io/v1/namespaces/kube-node-lease/leases/${m.hostname}`))} interval="7s"`, 'E');
      write(m, when, `kubelet_node_status.go:473] "Error updating node status, will retry" err=${JSON.stringify(`error getting node "${m.hostname}": ${error}`)}`, 'E');
    }
    if (mute && when >= (findUnit(m, 'containerd')?.since ?? 0)) {
      const gone = JSON.stringify(mute.replace(SOCKET, '/var/run/containerd/containerd.sock'));
      write(m, when, `log.go:32] "ListPodSandbox with filter from runtime service failed" err=${gone} filter="nil"`, 'E'); write(m, when, `kuberuntime_sandbox.go:305] "Failed to list pod sandboxes" err=${gone}`, 'E'); write(m, when, `generic.go:256] "GenericPLEG: Unable to retrieve pods" err=${gone}`, 'E');
      write(m, when, `kubelet.go:3012] "Container runtime sanity check failed" err=${gone}`, 'E'); write(m, when, 'kubelet.go:2536] "Skipping pod synchronization" err="container runtime is down"', 'E');
    }
    for (const s of k.statics?.[m.hostname] ?? []) if (s.error) write(m, when, `file.go:109] "Unable to process watch event" err=${JSON.stringify(`can't process config file "${s.path}": ${s.path}: couldn't parse as pod(${s.error}), please check config file`)}`, 'E');
    for (const pod of pods) for (const { c, box } of boxesOf(pod)) if (box.state === 'waiting' && box.message && /BackOff|ErrImagePull/.test(box.reason ?? '')) write(m, when, `pod_workers.go:1324] "Error syncing pod, skipping" err=${JSON.stringify(`failed to "StartContainer" for "${c.name}" with ${box.reason}: ${JSON.stringify(box.message)}`)} pod="${pod.metadata.namespace}/${pod.metadata.name}" podUID="${pod.metadata.uid}"`, 'E');
  }
  part.told = now;
}
const share = (text: string | undefined, total: number, otherwise: number) => { const hit = /^([\d.]+)(%|[KMG]i?)?$/.exec(text ?? ''); return hit ? hit[2] === '%' ? total * Number(hit[1]) / 100 : Number(hit[1]) * ({ K: 1, Ki: 1, M: 1000, Mi: 1024, G: 1e6, Gi: 1048576 }[hit[2] ?? 'Ki'] ?? 1) : otherwise; };
// What the node is short of, by the kubelet's limits (nodefs.available<10%, memory.available<100Mi).
function pressures(m: Machine, { eviction }: Live): NonNullable<Health['pressure']> {
  const root = disks(m).mounts.find(mount => mount.target === '/'), out: NonNullable<Health['pressure']> = [];
  if (memory(m).available < share(eviction['memory.available'], memory(m).total, 102_400)) out.push('MemoryPressure');
  if (root) { const { total, avail } = spaceOf(m, root); if (avail < share(eviction['nodefs.available'], total, total * 0.1) || avail < share(eviction['imagefs.available'], total, total * 0.15)) out.push('DiskPressure'); }
  return out;
}
// The files of the manifests directory: what is new of them waits for the kubelet to act (./static.ts).
function readManifests(m: Machine, k: Cluster, dir: string, first: boolean): boolean {
  const name = m.hostname, list = (k.statics![name] ??= []), node = dir ? m.fs.has(dir) : null, files = node?.type === 'd' ? m.fs.list(node).filter(file => !file.startsWith('.') && m.fs.has(`${dir}/${file}`)?.type === 'f').map(file => `${dir}/${file}`) : [];
  let moved = false;
  // Editing a file makes it anew: some seconds pass until the old containers are gone and the new ones start.
  const due = k.at + 4000;
  for (const path of files) {
    const text = m.text(path), had = list.find(s => s.path === path);
    if (had?.text === text) continue;
    const made = readStatic(text, name), wrong = 'error' in made ? made.error : undefined, next = 'error' in made ? null : made;
    moved = true;
    if (!next) { if (had) Object.assign(had, { text, error: wrong, next: null, due }); else list.push({ path, text, name: '', namespace: '', error: wrong }); m.world.machines.length && write(m, k.at, `file.go:109] "Unable to process watch event" err=${JSON.stringify(`can't process config file "${path}": ${path}: couldn't parse as pod(${wrong}), please check config file`)}`, 'E'); continue; }
    // A copy of a manifest that is there too would be the same pod.
    if (list.some(s => s.path !== path && s.name === next.name && s.namespace === next.namespace && files.includes(s.path))) { if (had) had.text = text; else list.push({ path, text, name: `${next.name}#`, namespace: next.namespace }); continue; }
    if (first) list.push({ path, text, name: next.name, namespace: next.namespace, part: partOf(next.spec) });
    else { const part = partOf(next.spec), verdict = part && judge(m, part, next.spec); if (had) { Object.assign(had, { text, next, due, verdict }); delete had.error; } else list.push({ path, text, name: next.name, namespace: next.namespace, part, next, due, verdict }); }
  }
  for (const s of [...list]) if (!files.includes(s.path) && s.text !== '\0gone') { moved = true; if (s.error !== undefined || s.name.endsWith('#') || !podOfStatic(k, s, name)) { k.statics![name] = k.statics![name].filter(one => one !== s); continue; } Object.assign(s, { text: '\0gone', next: null, due }); }
  return moved;
}
// Judges the control plane's settings again by what lies on the disk now.
function assess(m: Machine, k: Cluster): boolean {
  const list = k.statics![m.hostname] ?? [], state = () => JSON.stringify(list.map(s => [s.fate, s.hold, s.port, s.store, s.barred])), before = state();
  for (const s of list) {
    const pod = podOfStatic(k, s, m.hostname), spec = pod?.spec, box = pod?.run?.containers[0];
    if (s.next && s.due !== undefined) { const part = partOf(s.next.spec); if (part) s.verdict = judge(m, part, s.next.spec); }
    if (!s.part || !spec) continue;
    // What it read as it started it keeps: a certificate that was renewed since is nothing to it.
    if (box?.state !== 'running') delete s.read; else if (s.read?.since !== box.since) s.read = { since: box.since, config: settingsOf(m, s.part, spec) };
    const verdict = judge(m, s.part, spec, s.read?.config);
    delete s.fate; delete s.hold; delete s.port; delete s.barred; delete s.later;
    const later = s.read && judge(m, s.part, spec).barred;
    if (later) s.later = later; Object.assign(s, told({ ...verdict, store: undefined }));
    // Only as it starts does etcd look at what is in its directory; where there is nothing it makes a new, empty store.
    if (verdict.data !== undefined && s.ran !== podOfStatic(k, s, m.hostname)?.run?.containers[0]?.since) {
      const file = `${verdict.data}/member/snap/db`, id = verdict.store ?? `new${++k.made}`;
      if (!m.fs.has(file) && !verdict.fate) { m.put(file, `etcd-db ${id}\n`, { mode: 0o600 }); m.fs.has(verdict.data)!.mode = 0o700; }
      s.store = id;
    }
  }
  return before !== state();
}
// The settings that the CNI plugin's daemon leaves on a node once it is at work there.
function plugged(m: Machine, k: Cluster) {
  const part = nodePart(m), { cni, wired } = (k as { network?: { cni: string; wired: Record<string, true> } }).network ?? { cni: 'none', wired: {} }, want = wired[m.hostname] && cni !== 'none' ? cni : undefined, fileOf = (name: string) => `/etc/cni/net.d/10-${name}.conflist`;
  if (want === part.cni) return;
  if (part.cni && m.fs.has(fileOf(part.cni))) m.fs.unlink(fileOf(part.cni), ROOT);
  if (want) { m.put(fileOf(want), `{\n  "name": "${want === 'calico' ? 'k8s-pod-network' : 'cbr0'}",\n  "cniVersion": "0.3.1",\n  "plugins": [\n    { "type": "${want}" },\n    { "type": "portmap", "capabilities": { "portMappings": true } }\n  ]\n}\n`, { mode: 0o600 }); m.fs.mkdirp('/opt/cni/bin'); part.cni = want; } else delete part.cni;
}
// Looks at every node's computer and brings the cluster and the computers together.
export function observe(world: World, k: Cluster, first = false, sure = first) {
  let moved = false;
  for (const m of world.machines) {
    const part = m.parts.get('kube-node') as NodePart | undefined, name = m.hostname;
    if (!part || (!find(k, 'Node', name) && !k.statics?.[name]?.length && !part.live && !Object.keys(part.pids).length)) continue;
    const unit = findUnit(m, 'kubelet'), runs = unit?.active === 'active', mute = noRuntime(m), runtime = !mute, had = k.health[name] ?? {}, health: Health = { ...had };
    const up = net(m).links.some(link => link.type !== 'loopback' && link.up);
    if (runs && part.live) {
      if (readManifests(m, k, part.live.statics, first)) moved = true;
      if (runtime && assess(m, k)) moved = true;
    }
    const why = runs && part.live && !first && !apiDown(k) ? trouble(m, part.live) : null;
    const node = find(k, 'Node', name);
    if (node && runs && part.live && !why && !apiDown(k)) node.status.nodeInfo!.kubeletVersion = part.live.version;
    if (!runs || why) health.silent ??= Math.min(k.at, !runs && unit?.since ? Math.max(unit.since, k.at - 600_000) : k.at); else if (!apiDown(k) || health.silent === undefined || up) delete health.silent;
    if (runs && why) health.cut = true; else delete health.cut;
    const reasons = { ...health.why };
    if (runtime) delete reasons.runtime; else reasons.runtime = 'container runtime is down';
    if (Object.keys(reasons).length) health.why = reasons; else delete health.why;
    if (runs && part.live && (k.at - part.checked >= 1000 || sure)) { part.checked = k.at; part.pressure = pressures(m, part.live); }
    // What is over it goes on saying for some minutes, so as not to waver (./health.ts counts them); a kubelet that has just started knows nothing of it.
    const now = part.pressure, eased = { ...health.eased }, shown = [...new Set([...now, ...health.pressure ?? []])];
    for (const type of shown) if (now.includes(type)) delete eased[type]; else eased[type] ??= k.at;
    if (shown.length) { health.pressure = shown; health.settle = part.live?.settle; } else { delete health.pressure; delete health.settle; }
    if (Object.keys(eased).length) health.eased = eased; else delete health.eased;
    if (!now.length) delete health.evicted;
    if (JSON.stringify(health) !== JSON.stringify(had)) { k.health[name] = health; if (!Object.keys(health).length) delete k.health[name]; moved = true; }
    if (processes(m, k)) moved = true;
    writeLogs(m, k); plugged(m, k);
    if (runs && part.live && String(part.live.dns) !== '10.96.0.10') (k.dns ??= {})[name] = part.live.dns; else if (runs && k.dns) delete k.dns[name];
    if (runs) complain(m, k, why, mute); else part.told = k.at;
  }
  if (moved && !first) { step(k); for (const m of world.machines) if (m.parts.has('kube-node') && find(k, 'Node', m.hostname)) { processes(m, k); writeLogs(m, k); } }
}
const look = (m: Machine, sure = false) => {
  const pc = m.parts.has('kube') ? m : m.parts.has('kube-node') ? m.world.machines.find(other => other.parts.has('kube')) : undefined, k = pc?.parts.get('kube') as Cluster | undefined;
  if (!k?.statics) return;
  advance(k, pc!.now());
  observe(m.world, k, false, sure);
};
BEFORE_RUN.push(m => look(m));
BEFORE_TIME.push(m => { if (m.parts.has('kube')) look(m, true); });
export { address };
