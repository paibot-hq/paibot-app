// The packages of a node: kubelet, kubeadm, kubectl and what comes with them, from the repositories of Kubernetes (one for each minor version), beside the
// containerd that Ubuntu has itself. Known to apt (../shell/commands/packages-apt.ts) only where the cluster is loaded.
import type { Machine } from '../shell/machine.ts';
import { findPackage, OUTSIDE } from '../shell/state.ts';
import { catalog, unpackPackage, work, type Spec } from '../shell/commands/packages-model.ts';
import { atVersion, listName, MINORS, sources } from '../shell/commands/packages-source.ts';

const HOST = 'pkgs.k8s.io', KEYRING = '/etc/apt/keyrings/kubernetes-apt-keyring.gpg', doc = 'copyright';
// The newest first. `kubeadm upgrade` goes by them too.
export const RELEASES = ['1.37.0', '1.36.2', '1.36.1', '1.36.0'];
const vs = RELEASES.map(version => `${version}-1.1`), v = vs[0], h = 'https://kubernetes.io';
const SPECS: Spec[] = [
  { n: 'cri-tools', v: '1.37.0-1.1', vs: ['1.37.0-1.1', '1.36.0-1.1'], p: 'k8s/', s: 'admin', k: 45_300, b: 17_100_000, h, t: 'Command-line utility for interacting with a container runtime', x: 'crictl', doc },
  { n: 'kubernetes-cni', v: '1.9.0-1.1', vs: ['1.9.0-1.1'], p: 'k8s/', s: 'admin', k: 96_500, b: 39_600_000, h, t: 'Binaries required to provision kubernetes container networking', doc },
  { n: 'kubelet', v, vs, p: 'k8s/', s: 'admin', k: 59_400, b: 13_200_000, h, d: 'iptables (>= 1.4.21), kubernetes-cni (>= 1.2.0), iproute2, mount, util-linux', t: 'Node agent for Kubernetes clusters', x: 'kubelet', doc },
  { n: 'kubectl', v, vs, p: 'k8s/', s: 'admin', k: 60_500, b: 11_900_000, h, t: 'Command-line utility for interacting with a Kubernetes cluster', x: 'kubectl', doc },
  { n: 'kubeadm', v, vs, p: 'k8s/', s: 'admin', k: 74_300, b: 12_600_000, h, d: 'cri-tools (>= 1.30.0)', t: 'Command-line utility for administering a Kubernetes cluster', x: 'kubeadm', doc },
];
const KEY = '-----BEGIN PGP PUBLIC KEY BLOCK-----\n\n(practice version of the key of the Kubernetes packages)\n-----END PGP PUBLIC KEY BLOCK-----\n';
for (const minor of ['1.37', '1.36']) MINORS.add(minor);
if (!OUTSIDE.some(host => host.names.includes(HOST))) OUTSIDE.push({ ip: '192.0.2.81', names: [HOST], ports: [80, 443], hops: 9, pages: Object.fromEntries([...MINORS].map(minor => [`/core:/stable:/v${minor}/deb/Release.key`, KEY])) });
export function offer(m: Machine) { for (const spec of SPECS) if (!catalog(m).has(spec.n)) catalog(m).set(spec.n, spec); }

// What a program of a node's is: the version of its package ('v1.37.0' where none is).
export const versionOn = (m: Machine, name: string) => { const entry = findPackage(m, name); return entry?.installed ? `v${entry.version.split('-')[0]}` : `v${RELEASES[0]}`; };
// Has the packages of a node installed as they would be by now, held where they are, and the repository written down that they came from.
export function stock(m: Machine, version: string) {
  offer(m);
  const all = catalog(m);
  for (const name of ['runc', 'containerd']) unpackPackage(m, all.get(name)!, { auto: name === 'runc' });
  for (const spec of SPECS) unpackPackage(m, spec.vs!.length > 2 ? atVersion(spec, `${version.slice(1)}-1.1`) : spec, { auto: !spec.vs || spec.vs.length < 3 });
  for (const name of ['kubelet', 'kubeadm', 'kubectl']) if (!work(m).held.includes(name)) work(m).held.push(name);
  m.put(KEYRING, KEY);
  m.put('/etc/apt/sources.list.d/kubernetes.list', `deb [signed-by=${KEYRING}] https://${HOST}/core:/stable:/${/^v\d+\.\d+/.exec(version)![0]}/deb/ /\n`);
  for (const source of sources(m).list) if (source.uri.includes(HOST)) m.put(listName(source, ''), '# 一覧（練習用に中身は省いてあります）\n');
}
