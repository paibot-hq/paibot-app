// Puts the practice cluster behind a computer of the practice world: kubectl, its settings, the cluster itself. Loaded only for the labs that
// ask for it (`cluster` in ../lab-types.ts), so that the Linux lessons carry nothing of it.
import type { Machine } from '../shell/machine.ts';
import { programs } from '../shell/shell.ts';
import { makeCluster } from './cluster.ts';
import { kubectl } from './kubectl.ts';

programs({ kubectl });
const CONFIG = 'apiVersion: v1\nkind: Config\nclusters:\n- name: practice\n  cluster:\n    server: https://192.168.1.30:6443\ncontexts:\n- name: practice\n  context:\n    cluster: practice\n    user: student\ncurrent-context: practice\nusers:\n- name: student\n  user: {}\n';
export function raise(m: Machine) {
  if (m.parts.has('kube')) return;
  const node = m.put('/usr/local/bin/kubectl', '', { mode: 0o755 });
  node.bin = 'kubectl'; node.size = 60_559_544;
  for (const [home, id] of [['/home/student', 1000], ['/root', 0]] as const) { m.put(`${home}/.kube/config`, CONFIG, { mode: 0o600, uid: id, gid: id }); const dir = m.fs.has(`${home}/.kube`)!; dir.uid = dir.gid = id; }
  makeCluster(m);
}
