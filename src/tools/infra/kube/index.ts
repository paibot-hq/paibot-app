// Puts the practice cluster behind a computer of the practice world: kubectl, its settings, the cluster itself. Loaded only for the labs that
// ask for it (`cluster` in ../lab-types.ts), so that the Linux lessons carry nothing of it.
import type { Machine } from '../shell/machine.ts';
import { programs } from '../shell/shell.ts';
import { ROOT } from '../shell/vfs.ts';
import { makeCluster, type Cluster } from './cluster.ts';
import { kubectl } from './kubectl.ts';
import './health.ts';
import './workloads.ts';
import './scheduling.ts';
import { firstConfig } from './access.ts';
import './explain.ts';
import './kustomize.ts';
import { OPERATOR_YAML } from './custom.ts';
import './served.ts';
import { helm } from './helm.ts';
import './config.ts';
import { STORAGE_YAML } from './storage.ts';
import './network.ts';
import './autoscale.ts';
import './gateway.ts';
import './policy.ts';
import './static.ts';
import './crictl.ts';
import './etcd.ts';
import { addNodes, certify, raiseBare, raiseNodes } from './nodes.ts';
import { NOTHING, uploadConfig } from './kubeadm.ts';
import { PRACTICE } from './static.ts';

programs({ kubectl, helm });
export function raise(m: Machine, version?: string) {
  if (m.parts.has('kube')) return;
  const node = m.put('/usr/local/bin/kubectl', '', { mode: 0o755 });
  node.bin = 'kubectl'; node.size = 60_559_544;
  const second = m.put('/usr/local/bin/helm', '', { mode: 0o755 });
  second.bin = 'helm'; second.size = 62_914_744;
  const config = firstConfig(m);
  for (const [home, id] of [['/home/student', 1000], ['/root', 0]] as const) { m.put(`${home}/.kube/config`, config, { mode: 0o600, uid: id, gid: id }); const dir = m.fs.has(`${home}/.kube`)!; dir.uid = dir.gid = id; }
  const setup = m.put('/usr/local/sbin/practice-cluster', '', { mode: 0o700 });
  setup.bin = 'practice-cluster';
  m.put('/opt/practice/storage.yaml', STORAGE_YAML);
  m.put('/opt/practice/website-operator.yaml', OPERATOR_YAML);
  makeCluster(m, { version });
}
// The same with the computers of the nodes beside it; 'old': at the version before; 'bare': with nothing on them, and no cluster until `kubeadm init` makes one.
export function raiseWithNodes(m: Machine, kind: 'nodes' | 'bare' | 'old' = 'nodes') {
  const { world } = m, version = kind === 'old' ? 'v1.36.2' : undefined;
  addNodes(world, kind === 'bare' ? undefined : version ?? PRACTICE.version);
  if (kind === 'bare') {
    raise(m); m.parts.set('kube', NOTHING(m.now()));
    for (const home of ['/home/student', '/root']) m.fs.unlink(`${home}/.kube/config`, ROOT);
    raiseBare(world);
    return;
  }
  certify(world); raise(m, version);
  const k = m.parts.get('kube') as Cluster;
  raiseNodes(world, k);
  uploadConfig(k, world.machine('cp01')!, { version: version ?? PRACTICE.version, pods: PRACTICE.pods, sans: [] }, Date.parse(k.things.find(t => t.kind === 'Node')!.metadata.creationTimestamp));
}
