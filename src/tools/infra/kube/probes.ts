// What the kubelet asks of a container that has probes, and what it makes of the answers.
import { tell, type Box, type Cluster, type Container, type Probe, type Thing } from './cluster.ts';
import { hears } from './pod-shell.ts';
import { ask, inPod } from './script.ts';

type Which = 'startup' | 'liveness' | 'readiness';
const portOf = (pod: Thing, c: Container, port: number | string) => typeof port === 'number' || /^\d+$/.test(port) ? Number(port) : [c, ...pod.spec.containers].flatMap(one => one.ports ?? []).find(p => p.name === port)?.containerPort ?? 0;
// A shell or a sleep that is the first process of its container does not hear that it is asked to end, and is killed when the time is up. A server does.
export const deaf = (box: Box | undefined) => !!box?.procs?.length && !hears(box);
// Where CoreDNS tells how it is; it answers there as long as it runs.
const OWN: Record<string, number> = { '/ready': 8181, '/health': 8080 };
// Why the answer is no, or null.
function failed(k: Cluster, pod: Thing, c: Container, box: Box, probe: Probe, at: number): string | null {
  const ip = pod.status.podIP, limit = (probe.timeoutSeconds ?? 1) * 1000;
  if (probe.exec) {
    const got = ask({ k, pod, c, box, at }, probe.exec.command, limit);
    return !got ? `command timed out: "${probe.exec.command.join(' ')}" timed out after ${limit / 1000}s` : got.status ? got.said : null;
  }
  if (probe.httpGet) {
    const port = portOf(pod, c, probe.httpGet.port), path = probe.httpGet.path ?? '/', got = OWN[path] === port && c.image.includes('coredns') ? { page: 'OK' } : inPod({ k, pod, at }, port, path);
    if ('error' in got) return `Get "http://${ip}:${port}${path}": dial tcp ${ip}:${port}: connect: connection refused`;
    return (got.status ?? 200) >= 400 ? `HTTP probe failed with statuscode: ${got.status}` : null;
  }
  const port = portOf(pod, c, probe.tcpSocket?.port ?? 0);
  return 'error' in inPod({ k, pod, at }, port) ? `dial tcp ${ip}:${port}: connect: connection refused` : null;
}
// Asks what is due up to now. True when something came of it.
export function probe(k: Cluster, pod: Thing, c: Container, box: Box): boolean {
  let moved = false;
  for (const which of ['startup', 'liveness', 'readiness'] as Which[]) {
    const how = c[`${which}Probe`];
    if (!how || box.dying || (which === 'startup' ? box.started : !box.started)) continue;
    const done = (box.probes ??= {})[which] ??= { next: Math.max(box.since + Math.max(1, how.initialDelaySeconds ?? 0) * 1000, which === 'startup' || !c.startupProbe ? 0 : k.at), good: 0, bad: 0 };
    while (done.next <= k.at && !box.dying) {
      const at = done.next, why = failed(k, pod, c, box, how, at);
      done.next += (how.periodSeconds ?? 10) * 1000;
      if (why === null) { done.good++; done.bad = 0; } else { done.bad++; done.good = 0; tell(k, pod, 'Unhealthy', `${which[0].toUpperCase()}${which.slice(1)} probe failed: ${why}`, 'kubelet', 'Warning'); }
      if (why === null && done.good >= (how.successThreshold ?? 1)) {
        if (which === 'readiness' && !box.ready) { box.ready = true; moved = true; }
        if (which === 'startup') { box.started = true; box.ready = !c.readinessProbe; moved = true; break; }
      }
      if (why !== null && done.bad >= (how.failureThreshold ?? 3)) {
        if (which === 'readiness') { if (box.ready) { box.ready = false; moved = true; } continue; }
        // Asked to end, and killed when it does not in time.
        const slow = deaf(box);
        box.dying = { exit: slow ? 137 : 0 }; box.until = at + (slow ? (pod.spec.terminationGracePeriodSeconds ?? 30) * 1000 : 500);
        tell(k, pod, 'Killing', `Container ${c.name} failed ${which} probe, will be restarted`, 'kubelet');
        moved = true;
      }
    }
  }
  return moved;
}
