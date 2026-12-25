// How much of a node the containers of the practice cluster take up: made-up numbers that follow from the image, from what a pod is asked to do, and from
// settings that a lab may give. Read by the kubelet (a container over its memory limit is killed), `kubectl top` and the autoscaler.
import { all, CPU, cpuOf, endpoints, imageOf, matches, MEMORY, memoryOf, resolve, type Box, type Cluster, type Container, type Thing } from './cluster.ts';

export interface Usage { cpu: number; memory: number }
// Millicores and MiB of a program at rest.
const REST: [RegExp, number, number][] = [[/etcd/, 28, 62], [/kube-apiserver/, 64, 284], [/kube-controller-manager/, 18, 52], [/kube-scheduler/, 5, 24], [/kube-proxy/, 2, 18], [/coredns/, 3, 16], [/metrics-server/, 4, 21], [/flannel|calico|cilium/, 8, 42], [/nginx/, 1, 6], [/httpd/, 1, 9], [/redis/, 3, 8], [/hello/, 1, 7], [/busybox/, 0, 1], [/hog/, 1, 4]];
// What one pod asking in a loop makes the pods behind a Service work, in all; for a page of ./cluster.ts's hello image.
export const LOAD = 390;
// On a pod, what it is to use, whatever its image: for a lab about reading `kubectl top`.
export const CPU_NOTE = 'practice.example.com/cpu', MEMORY_NOTE = 'practice.example.com/memory';
const boxOf = (pod: Thing, c: Container): Box | undefined => { const i = pod.spec.containers.indexOf(c); return i >= 0 ? pod.run?.containers[i] : pod.run?.init?.[(pod.spec.initContainers ?? []).indexOf(c)]; };
export function memoryUse(pod: Thing, c: Container, env: [string, string][] = boxOf(pod, c)?.env ?? []): number {
  const note = pod.metadata.annotations?.[MEMORY_NOTE], said = env.find(([key]) => key === 'MEMORY')?.[1], rest = REST.find(([test]) => test.test(c.image))?.[2] ?? 5;
  return note && c === pod.spec.containers[0] ? memoryOf(note) : /\/hog/.test(c.image) && said ? memoryOf(said) : rest;
}
// Who is asking what now, from the addresses that running containers have asked of late: the work each pod gets from it.
function askedOf(k: Cluster, pod: Thing): number {
  let work = 0;
  for (const from of all(k, 'Pod')) for (const box of from.run?.containers ?? []) if (box.busy && box.state === 'running') for (const [address, at] of Object.entries(box.busy)) {
    if (k.at - at > 5000 || from === pod) continue;
    const [host] = address.split(':'), ip = /^[\d.]+$/.test(host) ? host : resolve(k, host, from.metadata.namespace!)?.ip;
    if (ip === pod.status.podIP) { work += LOAD; continue; }
    const service = all(k, 'Service', pod.metadata.namespace).find(s => s.spec.clusterIP === ip && matches(pod.metadata.labels, s.spec.selector)), behind = service && endpoints(k, service);
    if (behind?.some(one => one.startsWith(`${pod.status.podIP}:`))) work += LOAD / new Set(behind.map(one => one.split(':')[0])).size;
  }
  return work;
}
export function usageOf(k: Cluster, pod: Thing, c: Container): Usage {
  const box = boxOf(pod, c);
  if (box?.state !== 'running') return { cpu: 0, memory: 0 };
  const note = pod.metadata.annotations?.[CPU_NOTE], said = box.env?.find(([key]) => key === 'CPU')?.[1], first = c === pod.spec.containers[0], rest = REST.find(([test]) => test.test(c.image))?.[1] ?? 1;
  const cpu = note && first ? cpuOf(note) : /\/hog/.test(c.image) && said ? cpuOf(said) : rest + (first && imageOf(c.image)?.image.serve ? askedOf(k, pod) : 0) + (box.busy && Object.values(box.busy).some(at => k.at - at < 5000) ? 6 : 0), most = cpuOf(c.resources?.limits?.cpu);
  // More than its limit it does not get; more than the node has neither.
  return { cpu: Math.round(Math.min(cpu, most || CPU, CPU)), memory: Math.round(memoryUse(pod, c)) };
}
export const podUsage = (k: Cluster, pod: Thing): Usage => [...pod.spec.containers, ...(pod.spec.initContainers ?? []).filter(c => c.restartPolicy === 'Always')].map(c => usageOf(k, pod, c)).reduce((a, b) => ({ cpu: a.cpu + b.cpu, memory: a.memory + b.memory }), { cpu: 0, memory: 0 });
// A node: its pods and what the system on it takes.
export function nodeUsage(k: Cluster, node: Thing): Usage {
  const sum = all(k, 'Pod').filter(p => p.spec.nodeName === node.metadata.name).map(p => podUsage(k, p)).reduce((a, b) => ({ cpu: a.cpu + b.cpu, memory: a.memory + b.memory }), { cpu: 0, memory: 0 });
  return { cpu: Math.min(CPU, sum.cpu + 45), memory: Math.min(MEMORY, sum.memory + 420) };
}
// The resource metrics are there while a metrics-server runs.
// Whatever the deployment is called (a release of the chart has a name of its own).
export const measured = (k: Cluster) => all(k, 'Deployment').some(d => d.spec.template.spec.containers.some(c => /\/metrics-server:/.test(c.image)) && (d.status.availableReplicas ?? 0) > 0);
