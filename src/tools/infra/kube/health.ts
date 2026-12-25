// How the nodes stand: what each kubelet reports of its computer, and what the control plane makes of a node that is not well or no longer
// heard of (conditions, taints, events). It reads `k.health` (./cluster.ts), which ./nodes.ts writes from the computers of a lab that has them;
// a lab without them may be given a sick node by hand. What becomes of the pods of a tainted node is ./workloads.ts's.
import { all, CONTROLLERS, iso, KUBELETS, memoryOf, tell, type Cluster, type Condition, type Health, type Pressure, type Taint, type Thing } from './cluster.ts';
import { usageOf } from './usage.ts';

// The control plane waits 50 seconds for a sign of life (--node-monitor-grace-period), and the last came up to 10 before.
const GRACE = 45_000;
// How long a kubelet still speaks of a pressure that is over.
export const SETTLE = 300_000;
const PRESSURES: Record<Pressure, { fine: [string, string]; short: [string, string]; taint: string }> = {
  MemoryPressure: { fine: ['KubeletHasSufficientMemory', 'kubelet has sufficient memory available'], short: ['KubeletHasInsufficientMemory', 'kubelet has insufficient memory available'], taint: 'node.kubernetes.io/memory-pressure' },
  DiskPressure: { fine: ['KubeletHasNoDiskPressure', 'kubelet has no disk pressure'], short: ['KubeletHasDiskPressure', 'kubelet has disk pressure'], taint: 'node.kubernetes.io/disk-pressure' },
  PIDPressure: { fine: ['KubeletHasSufficientPID', 'kubelet has sufficient PID available'], short: ['KubeletHasInsufficientPID', 'kubelet has insufficient PID available'], taint: 'node.kubernetes.io/pid-pressure' },
};
const SAID: Record<Pressure, [string, string]> = { MemoryPressure: ['NodeHasSufficientMemory', 'NodeHasInsufficientMemory'], DiskPressure: ['NodeHasNoDiskPressure', 'NodeHasDiskPressure'], PIDPressure: ['NodeHasSufficientPID', 'NodeHasInsufficientPID'] };
export const readyOf = (node: Thing): Condition | undefined => node.status.conditions?.find(c => c.type === 'Ready');
function conditionsOf(h: Health): Condition[] {
  const why = Object.values(h.why ?? {}).filter(Boolean);
  return [...(Object.keys(PRESSURES) as Pressure[]).map(type => { const short = h.pressure?.includes(type), [reason, message] = PRESSURES[type][short ? 'short' : 'fine']; return { type, status: short ? 'True' : 'False', reason, message }; }),
    why.length ? { type: 'Ready', status: 'False', reason: 'KubeletNotReady', message: why.length > 1 ? `[${why.join(', ')}]` : why[0] } : { type: 'Ready', status: 'True', reason: 'KubeletReady', message: 'kubelet is posting ready status' }];
}
// Writes what is new of them; true when something was.
function set(k: Cluster, node: Thing, to: Condition[]): boolean {
  const had = node.status.conditions ?? [];
  let moved = false;
  const next = to.map(c => {
    const old = had.find(o => o.type === c.type);
    if (old?.status === c.status && old.reason === c.reason && old.message === c.message) return old;
    moved = true;
    return { ...c, lastHeartbeatTime: c.status === 'Unknown' ? old?.lastHeartbeatTime ?? iso(k.at) : iso(k.at), lastTransitionTime: old?.status === c.status ? old.lastTransitionTime : iso(k.at) };
  });
  if (moved) node.status.conditions = [...had.filter(o => !to.some(c => c.type === o.type)), ...next];
  return moved;
}
const say = (k: Cluster, node: Thing, reason: string, from: string) => tell(k, node, reason, `Node ${node.metadata.name} status is now: ${reason}`, from);

// What a kubelet that lives posts.
KUBELETS.push(k => {
  let moved = false;
  if (k.down['kube-apiserver'] !== undefined || k.down.etcd !== undefined) return false;
  for (const node of all(k, 'Node')) {
    const h = k.health[node.metadata.name] ?? {};
    if (h.silent !== undefined) continue;
    for (const [type, at] of Object.entries(h.eased ?? {}) as [Pressure, number][]) if (k.at >= at + (h.settle ?? SETTLE)) { h.pressure = h.pressure?.filter(one => one !== type); delete h.eased![type]; }
    const before = node.status.conditions ?? [], want = conditionsOf(h);
    if (set(k, node, want)) {
      moved = true;
      for (const c of want) {
        const old = before.find(o => o.type === c.type);
        if (!old?.status || old.status === c.status) continue;
        if (c.type !== 'Ready') say(k, node, SAID[c.type as Pressure][c.status === 'True' ? 1 : 0], 'kubelet');
        else if (c.status === 'True') say(k, node, 'NodeReady', 'kubelet');
        else if (old.status !== 'Unknown') say(k, node, 'NodeNotReady', 'kubelet');
      }
    }
    if (h.pressure?.some(type => h.eased?.[type] === undefined) && k.at >= (h.evicted ?? 0) + 10_000 && putOut(k, node, h)) moved = true;
    // Every five minutes it writes its status though nothing is new.
    for (const c of node.status.conditions!) if (k.at - Date.parse(c.lastHeartbeatTime ?? node.metadata.creationTimestamp) >= 300_000) c.lastHeartbeatTime = iso(k.at - (k.at - Date.parse(node.metadata.creationTimestamp)) % 300_000);
    for (const pod of all(k, 'Pod')) if (pod.run?.lost && pod.spec.nodeName === node.metadata.name && !h.why) { delete pod.run.lost; moved = true; }
  }
  return moved;
});

// By how much a pod uses more than its requests, in MiB. What it has written to the disk of its node is not measured here: a little.
function overBy(k: Cluster, pod: Thing, what: 'memory' | 'ephemeral-storage'): number {
  return pod.spec.containers.reduce((n, c) => n + (what === 'memory' ? usageOf(k, pod, c).memory : 1) - memoryOf(c.resources?.requests?.[what]), 0);
}
// Short of memory or disk, a kubelet puts out one pod after the other until it has enough: those first that use more than they asked for, then those of low
// priority, then those that are furthest over. The cluster's own stay.
function putOut(k: Cluster, node: Thing, h: Health): boolean {
  const { name } = node.metadata, now = h.pressure!.filter(type => h.eased?.[type] === undefined), memory = now.includes('MemoryPressure'), what = memory ? 'memory' : 'ephemeral-storage';
  if (!memory && !now.includes('DiskPressure')) return false;
  if (h.evicted === undefined) tell(k, node, 'EvictionThresholdMet', `Attempting to reclaim ${what}`, 'kubelet', 'Warning');
  h.evicted = k.at;
  const pod = all(k, 'Pod').filter(p => p.spec.nodeName === name && p.run && p.status.phase === 'Running' && !p.metadata.deletionTimestamp && p.metadata.namespace !== 'kube-system' && p.metadata.ownerReferences?.[0]?.kind !== 'DaemonSet').map(p => ({ p, over: overBy(k, p, what) })).sort((a, b) => Number(b.over > 0) - Number(a.over > 0) || (a.p.spec.priority ?? 0) - (b.p.spec.priority ?? 0) || b.over - a.over)[0]?.p;
  if (!pod) return true;
  const { name: box } = pod.spec.containers[0], greedy = pod.spec.containers.map(c => ({ c, used: usageOf(k, pod, c).memory })).filter(({ c, used }) => used > memoryOf(c.resources?.requests?.memory));
  const message = memory ? `The node was low on resource: memory. Threshold quantity: 100Mi, available: 81240Ki. ${greedy.map(({ c, used }) => `Container ${c.name} was using ${used * 1024}Ki, request is ${String(c.resources?.requests?.memory ?? 0)}, has larger consumption of memory. `).join('')}` : 'The node was low on resource: ephemeral-storage. Threshold quantity: 6155036262, available: 3481932Ki. ';
  tell(k, pod, 'Evicted', message, 'kubelet', 'Warning');
  tell(k, pod, 'Killing', `Stopping container ${box}`, 'kubelet');
  pod.run!.told.over = true; pod.run!.containers = []; pod.run!.init = undefined;
  pod.status = { phase: 'Failed', reason: 'Evicted', message };
  return true;
}

// The controller that watches the nodes: unheard of for too long, a node's state is unknown; one that is not ready is kept clear.
const NOT_READY = 'node.kubernetes.io/not-ready', LOST = 'node.kubernetes.io/unreachable';
CONTROLLERS.push(k => {
  let moved = false;
  // What was bound to a node that is taken out of the cluster goes.
  if (k.statics) { const names = new Set(all(k, 'Node').map(node => node.metadata.name)), left = k.things.filter(t => t.kind !== 'Pod' || !t.spec.nodeName || names.has(t.spec.nodeName) || t.metadata.annotations?.['kubernetes.io/config.mirror'] !== undefined); if (left.length < k.things.length) { k.things = left; moved = true; } }
  for (const node of all(k, 'Node')) {
    const { name } = node.metadata, { silent } = k.health[name] ?? {};
    if (silent !== undefined && k.at >= silent + GRACE && readyOf(node)?.status !== 'Unknown') {
      set(k, node, [...Object.keys(PRESSURES), 'Ready'].map(type => ({ type, status: 'Unknown', reason: 'NodeStatusUnknown', message: 'Kubelet stopped posting node status.' })));
    }
    const ready = readyOf(node)?.status ?? 'Unknown', taints = node.spec.taints ?? [], mine = new Set([NOT_READY, LOST, ...Object.values(PRESSURES).map(one => one.taint)]);
    const short = (node.status.conditions ?? []).filter(c => c.type in PRESSURES && c.status === 'True').map(c => PRESSURES[c.type as Pressure].taint), off = ready === 'True' ? null : ready === 'False' ? NOT_READY : LOST;
    const want: Taint[] = [...(off ? [{ effect: 'NoExecute', key: off }, { effect: 'NoSchedule', key: off }] : []), ...short.map(key => ({ effect: 'NoSchedule', key }))];
    const words = (list: Taint[]) => list.map(t => `${t.key}:${t.effect}`).sort().join();
    if (words(taints.filter(t => mine.has(t.key))) === words(want)) continue;
    const was = taints.some(t => t.key === NOT_READY || t.key === LOST);
    node.spec.taints = [...want.map(t => taints.find(o => o.key === t.key && o.effect === t.effect) ?? { ...t, timeAdded: iso(k.at) }), ...taints.filter(t => !mine.has(t.key))];
    if (!node.spec.taints.length) delete node.spec.taints;
    moved = true;
    if (off && !was) {
      say(k, node, 'NodeNotReady', 'node-controller');
      for (const pod of all(k, 'Pod')) if (pod.spec.nodeName === name && pod.run && pod.status.phase === 'Running') { pod.run.lost = true; tell(k, pod, 'NodeNotReady', 'Node is not ready', 'node-controller', 'Warning'); }
    }
  }
  return moved;
});
