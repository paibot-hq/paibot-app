// What kubectl prints: the tables of `get`, the reports of `describe`, and the fields picked out with -o jsonpath.
import { all, apiVersion, CPU, find, isReady, iso, KINDS, matches, MEMORY, revision, sumOf, TAINT, type Cluster, type Kind, type Thing, qosOf, type Box, type Container, type Probe, type Spec, type Taint } from './cluster.ts';
import { Refused } from './manifest.ts';
import { isMap } from './merge.ts';
import { canonical } from './quantity.ts';
import { allSlices } from './traffic.ts';
import type { Obj, Value } from './yaml.ts';

// A time as in the AGE column.
export function age(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000)), m = Math.floor(s / 60), h = Math.floor(m / 60), d = Math.floor(h / 24);
  if (s < 120) return `${s}s`;
  if (m < 10) return s % 60 ? `${m}m${s % 60}s` : `${m}m`;
  if (h < 3) return `${m}m`;
  if (h < 8) return m % 60 ? `${h}h${m % 60}m` : `${h}h`;
  if (h < 48) return `${h}h`;
  return d < 8 && h % 24 ? `${d}d${h % 24}h` : `${d}d`;
}
export const table = (rows: string[][]) => { const wide = rows[0].map((_, i) => Math.max(...rows.map(row => row[i].length))); return rows.map(row => row.map((cell, i) => i === row.length - 1 ? cell : cell.padEnd(wide[i] + 3)).join('')).join('\n') + '\n'; };
const ageOf = (k: Cluster, t: Thing) => age(k.at - Date.parse(t.metadata.creationTimestamp));
export const listOf = (map: Record<string, unknown> | undefined, none = '<none>') => map && Object.keys(map).length ? Object.keys(map).sort().map(key => `${key}=${map[key]}`).join(',') : none;
// The word in the STATUS column: what is odd about its containers goes before the phase.
const sidecar = (c: Container) => c.restartPolicy === 'Always';
export const podStatus = (pod: Thing) => {
  const { run, status, spec } = pod, inits = spec.initContainers ?? [], boxes = run?.containers ?? [];
  if (pod.metadata.deletionTimestamp && status?.phase !== 'Succeeded' && status?.phase !== 'Failed') return 'Terminating';
  if (!run?.up) for (const [i, c] of inits.entries()) {
    const box = run?.init?.[i];
    if (!box || !status?.podIP && box.state === 'waiting' && !box.last && box.reason === 'PodInitializing') return spec.nodeName && box ? `Init:${i}/${inits.length}` : status?.phase ?? 'Pending';
    if ((box.state === 'terminated' && !box.exit && !sidecar(c)) || (sidecar(c) && box.started)) continue;
    return box.state === 'terminated' ? `Init:${box.reason}` : box.state === 'waiting' && box.reason !== 'PodInitializing' && box.reason !== 'ContainerCreating' ? `Init:${box.reason}` : `Init:${i}/${inits.length}`;
  }
  const odd = boxes.find(c => c.state !== 'running' && c.reason);
  if (odd?.reason === 'Completed' && boxes.some(c => c.state === 'running')) return boxes.every(c => c.ready || c.reason === 'Completed') && !boxes.some(c => c.reason === 'Completed') ? 'Running' : 'NotReady';
  return odd?.reason ?? status?.reason ?? status?.phase ?? 'Pending';
};
// The containers that count as the pod's own: all but the init containers that come to an end.
const lasting = (t: Thing) => [...(t.run?.init ?? []).filter((_, i) => sidecar(t.spec.initContainers![i])), ...t.run?.containers ?? []];
export const slices: (k: Cluster, namespace?: string) => Thing[] = (k, namespace) => allSlices(k, namespace);

export type Column = [string, (t: Thing, k: Cluster) => string];
export const NAME: Column = ['NAME', t => t.metadata.name], AGE: Column = ['AGE', (t, k) => ageOf(k, t)];
const images = (t: Thing): Column[] => [['CONTAINERS', () => t.spec.template.spec.containers.map(c => c.name).join(',')]];
export const TABLES: Record<string, { columns: Column[]; wide?: Column[] }> = {
  Pod: { columns: [NAME, ['READY', t => `${lasting(t).filter(c => c.ready).length}/${t.spec.containers.length + (t.spec.initContainers ?? []).filter(sidecar).length}`], ['STATUS', podStatus], ['RESTARTS', (t, k) => { const all = t.run?.up || !t.run?.init ? lasting(t) : t.run.init, n = all.reduce((sum, c) => sum + c.restarts, 0), last = Math.max(0, ...all.map(c => c.last?.to ?? 0)); return n && last ? `${n} (${age(k.at - last)} ago)` : String(n); }], AGE],
    wide: [['IP', t => t.status?.podIP ?? '<none>'], ['NODE', t => t.spec.nodeName ?? '<none>'], ['NOMINATED NODE', t => t.status?.nominatedNodeName ?? '<none>'], ['READINESS GATES', () => '<none>']] },
  Deployment: { columns: [NAME, ['READY', t => `${t.status.readyReplicas ?? 0}/${t.spec.replicas}`], ['UP-TO-DATE', t => String(t.status.updatedReplicas ?? 0)], ['AVAILABLE', t => String(t.status.availableReplicas ?? 0)], AGE],
    wide: [['CONTAINERS', t => images(t)[0][1](t, null as never)], ['IMAGES', t => t.spec.template.spec.containers.map(c => c.image).join(',')], ['SELECTOR', t => listOf(t.spec.selector.matchLabels)]] },
  ReplicaSet: { columns: [NAME, ['DESIRED', t => String(t.spec.replicas)], ['CURRENT', t => String(t.status.replicas ?? 0)], ['READY', t => String(t.status.readyReplicas ?? 0)], AGE],
    wide: [['CONTAINERS', t => images(t)[0][1](t, null as never)], ['IMAGES', t => t.spec.template.spec.containers.map(c => c.image).join(',')], ['SELECTOR', t => listOf(t.spec.selector.matchLabels)]] },
  Namespace: { columns: [NAME, ['STATUS', () => 'Active'], AGE] },
  Node: { columns: [NAME, ['STATUS', t => `${t.status.conditions?.find(c => c.type === 'Ready')?.status === 'True' ? 'Ready' : 'NotReady'}${t.spec.unschedulable ? ',SchedulingDisabled' : ''}`], ['ROLES', t => 'node-role.kubernetes.io/control-plane' in (t.metadata.labels ?? {}) ? 'control-plane' : '<none>'], AGE, ['VERSION', t => t.status.nodeInfo!.kubeletVersion]],
    wide: [['INTERNAL-IP', t => t.status.addresses![0].address], ['EXTERNAL-IP', () => '<none>'], ['OS-IMAGE', t => t.status.nodeInfo!.osImage], ['KERNEL-VERSION', t => t.status.nodeInfo!.kernelVersion], ['CONTAINER-RUNTIME', t => t.status.nodeInfo!.containerRuntimeVersion]] },
  ConfigMap: { columns: [NAME, ['DATA', t => String(Object.keys(t.data ?? {}).length)], AGE] },
  Secret: { columns: [NAME, ['TYPE', t => t.type!], ['DATA', t => String(Object.keys(t.data ?? {}).length)], AGE] },
};
export function getTable(k: Cluster, kind: Kind, things: Thing[], { wide = false, everywhere = false, labels = false, columns: extra = [] as string[], prefix = false, header = true } = {}): string {
  const { columns, wide: more = [] } = TABLES[kind.kind];
  const shown: Column[] = [...(everywhere && kind.namespaced ? [['NAMESPACE', t => t.metadata.namespace!] as Column] : []), ...columns, ...(wide ? more : []), ...extra.map(label => [label.replace(/^.*\//, '').toUpperCase(), t => t.metadata.labels?.[label] ?? ''] as Column), ...(labels ? [['LABELS', t => listOf(t.metadata.labels)] as Column] : [])];
  const rows = things.map(t => shown.map(([title, cell]) => title === 'NAME' && prefix ? `${kind.kind.toLowerCase()}${kind.group ? `.${kind.group}` : ''}/${t.metadata.name}` : cell(t, k)));
  return table(header ? [shown.map(([title]) => title), ...rows] : rows);
}
// An event as an object of its own, for -o yaml and for sorting.
// The scheduler writes the new kind of event, which has an eventTime and leaves the older times empty.
export const eventThing = (e: Cluster['events'][number], i: number): Thing => { const [kind, name] = e.object.split('/'), late = e.from === 'default-scheduler'; return { apiVersion: 'v1', kind: 'Event', metadata: { name: `${name}.${(e.first + i * 7919).toString(16)}`, namespace: e.namespace, uid: '', creationTimestamp: iso(e.first) }, ...(late ? { action: e.reason === 'Preempted' ? 'Preempting' : e.reason === 'Scheduled' ? 'Binding' : 'Scheduling', eventTime: iso(e.first).replace('Z', '.000000Z'), ...(e.count > 1 && { series: { count: e.count, lastObservedTime: iso(e.at).replace('Z', '.000000Z') } }) } : { count: e.count, eventTime: null }), firstTimestamp: late ? null : iso(e.first), involvedObject: { kind: KINDS.find(one => one.kind.toLowerCase() === kind)?.kind ?? kind, name, namespace: e.namespace }, lastTimestamp: late ? null : iso(e.at), message: e.message, reason: e.reason, reportingComponent: e.from, source: late ? {} : { component: e.from }, type: e.type } as unknown as Thing; };
export function eventTable(k: Cluster, namespace: string | undefined, about?: string, picks: (e: Cluster['events'][number]) => boolean = () => true, { order, header = true }: { order?: string; header?: boolean } = {}) {
  const events = k.events.filter(e => (!namespace || e.namespace === namespace) && (!about || e.object === about) && picks(e)).sort((a, b) => a.at - b.at), key = (e: Cluster['events'][number]) => jsonPath(`{.${order!.replace(/^\{?\.?|\}$/g, '')}}`, JSON.parse(JSON.stringify(eventThing(e, 0))) as Obj);
  if (order) { const by = new Map(events.map(e => [e, key(e)])); events.sort((a, b) => by.get(a)! < by.get(b)! ? -1 : by.get(a)! > by.get(b)! ? 1 : 0); }
  // With the namespace, when they come from everywhere.
  const rows = events.map(e => [...(namespace ? [] : [e.namespace]), age(k.at - e.at), e.type, e.reason, e.object, e.message]);
  return events.length ? table(header ? [[...(namespace ? [] : ['NAMESPACE']), 'LAST SEEN', 'TYPE', 'REASON', 'OBJECT', 'MESSAGE'], ...rows] : rows) : '';
}

// describe
// What a node's disk holds for its pods, in MiB.
const DISK = 38 * 1024;
export const when = (at: number) => { const d = new Date(at + 9 * 3_600_000).toUTCString(); return `${d.slice(0, 4)} ${d.slice(5, 25)} +0900`; };
export const field = (name: string, value: string, wide = 18, pad = '') => `${pad}${`${name}:`.padEnd(wide)}${value}\n`;
// Columns under their titles, as describe sets them: two spaces between.
export const plain = (rows: string[][], pad = '  ') => { const wide = rows[0].map((_, i) => Math.max(...rows.map(row => row[i].length))); return rows.map(row => `${pad}${row.map((cell, i) => i === row.length - 1 ? cell : cell.padEnd(wide[i] + 2)).join('')}\n`).join(''); };
export const lines = (map: Record<string, unknown> | undefined, wide: number) => map && Object.keys(map).length ? Object.keys(map).sort().map(key => `${key}=${map[key]}`).join(`\n${' '.repeat(wide)}`) : '<none>';
const HIDDEN = 'kubectl.kubernetes.io/last-applied-configuration';
export const notes = (t: Thing, wide: number) => { const kept = Object.entries(t.metadata.annotations ?? {}).filter(([key]) => key !== HIDDEN).sort(([a], [b]) => a < b ? -1 : 1); return kept.length ? kept.map(([key, value]) => `${key}: ${value}`).join(`\n${' '.repeat(wide)}`) : '<none>'; };
export function eventsOf(k: Cluster, t: Thing, at = 18) {
  const events = k.events.filter(e => e.object === `${t.kind.toLowerCase()}/${t.metadata.name}` && e.namespace === (t.metadata.namespace ?? 'default'));
  if (!events.length) return field('Events', '<none>', at);
  const rows = [['Type', 'Reason', 'Age', 'From', 'Message'], ['----', '------', '----', '----', '-------'], ...events.map(e => [e.type, e.reason, e.count > 1 ? `${age(k.at - e.at)} (x${e.count} over ${age(k.at - e.first)})` : age(k.at - e.at), e.from, e.message])];
  const wide = rows[0].map((_, i) => Math.max(...rows.map(row => row[i].length)));
  return `Events:\n${rows.map(row => `  ${row.map((cell, i) => i === 4 ? cell : cell.padEnd(wide[i] + 2)).join('')}`).join('\n')}\n`;
}
const envLines = (c: Thing['spec']['containers'][number], pad: string) => {
  let out = '';
  if (c.envFrom?.length) out += `${pad}Environment Variables from:\n${c.envFrom.map(f => `${pad}  ${(f.configMapRef ?? f.secretRef)?.name}  ${f.configMapRef ? 'ConfigMap' : 'Secret'}  Optional: ${!!(f.configMapRef ?? f.secretRef)?.optional}\n`).join('')}`;
  if (!c.env?.length) return `${out}${pad}Environment:  <none>\n`;
  const wide = Math.max(...c.env.map(e => e.name.length)) + 2;
  return `${out}${pad}Environment:\n${c.env.map(({ name, value, valueFrom: from }) => `${pad}  ${`${name}:`.padEnd(wide)} ${from ? from.fieldRef ? ` (v1:${from.fieldRef.fieldPath})` : from.resourceFieldRef ? ` (${from.resourceFieldRef.resource})` : `<set to the key '${(from.configMapKeyRef ?? from.secretKeyRef)?.key}' ${from.configMapKeyRef ? 'of config map' : 'in secret'} '${(from.configMapKeyRef ?? from.secretKeyRef)?.name}'>  Optional: ${!!(from.configMapKeyRef ?? from.secretKeyRef)?.optional}` : value ?? ''}\n`).join('')}`;
};
const sizes = (c: Thing['spec']['containers'][number], pad: string) => (['limits', 'requests'] as const).map(which => { const map = c.resources?.[which]; return map && Object.keys(map).length ? `${pad}${which === 'limits' ? 'Limits' : 'Requests'}:\n${Object.keys(map).sort().map(key => `${pad}  ${`${key}:`.padEnd(9)}${map[key]}\n`).join('')}` : ''; }).join('');
// Of volumes the storage family tells: what is laid into a container, and what the volumes of a pod are.
export const STORED: { mounts: (c: Container, pad: string, pod?: Thing) => string; volumes: (spec: Spec, pad: string, pod?: Thing) => string } = { mounts: () => '', volumes: () => '' };
const probeText = (p: Probe) => `${p.httpGet ? `http-get ${(p.httpGet.scheme ?? 'HTTP').toLowerCase()}://:${p.httpGet.port}${p.httpGet.path ?? '/'}` : p.exec ? `exec [${p.exec.command.join(' ')}]` : `tcp-socket :${p.tcpSocket?.port}`} delay=${p.initialDelaySeconds ?? 0}s timeout=${p.timeoutSeconds ?? 1}s period=${p.periodSeconds ?? 10}s #success=${p.successThreshold ?? 1} #failure=${p.failureThreshold ?? 3}`;
// One container of a pod (with how it is) or of a template.
// Containers that were put beside the others to look into them (kubectl debug).
const besides = (t: Thing) => { const list = (t.spec as { ephemeralContainers?: Container[] }).ephemeralContainers, boxes = (t.run as { debug?: Box[] } | undefined)?.debug ?? []; return list?.length ? `Ephemeral Containers:\n${list.map((c, i) => containerText(c, '  ', boxes[i], t)).join('')}` : ''; };
function containerText(c: Container, pad: string, box?: Box, pod?: Thing): string {
  const at = '    ', say = (name: string, value: string) => `${at}${`${name}:`.padEnd(pad.length > 2 ? 15 : 16)}${value}\n`, over = (last: NonNullable<Box['last']>) => `Terminated\n${at}  Reason:       ${last.reason}\n${at}  Exit Code:    ${last.exit}\n${at}  Started:      ${when(last.from)}\n${at}  Finished:     ${when(last.to)}`;
  return `${pad}${c.name}:\n${say('Image', c.image)}${say('Port', c.ports?.map(p => `${p.containerPort}/${p.protocol ?? 'TCP'}${p.name ? ` (${p.name})` : ''}`).join(', ') || '<none>')}`
    + (['command', 'args'] as const).map(what => c[what] ? `${at}${what === 'command' ? 'Command' : 'Args'}:\n${c[what]!.map(w => `${at}  ${String(w).replace(/\n/g, `\n${at}  `)}\n`).join('')}` : '').join('')
    + (box ? say('State', box.state === 'running' ? `Running\n${at}  Started:      ${when(box.since)}` : box.state === 'terminated' && box.last ? over(box.last) : `Waiting\n${at}  Reason:       ${box.reason}`) + (box.last && box.state !== 'terminated' ? say('Last State', over(box.last)) : '') + say('Ready', box.ready ? 'True' : 'False') + say('Restart Count', String(box.restarts)) : '')
    + sizes(c, at) + (c.livenessProbe ? say('Liveness', probeText(c.livenessProbe)) : '') + (c.readinessProbe ? say('Readiness', probeText(c.readinessProbe)) : '') + (c.startupProbe ? say('Startup', probeText(c.startupProbe)) : '') + (envLines(c, at) + STORED.mounts(c, at, pod)).replace(/^ +(Environment|Mounts): +<none>$/gm, (_, name: string) => say(name, '<none>').trimEnd());
}
export const templateText = ({ metadata, spec }: Spec['template']) => { const kept = Object.entries(metadata?.annotations ?? {}); return `Pod Template:\n  Labels:  ${lines(metadata?.labels, 11)}\n${kept.length ? `  Annotations:  ${kept.map(([key, value]) => `${key}: ${value}`).join(`\n${' '.repeat(16)}`)}\n` : ''}${spec.initContainers ? `  Init Containers:\n${spec.initContainers.map(c => containerText(c, '   ')).join('')}` : ''}  Containers:\n${spec.containers.map(c => containerText(c, '   ')).join('')}${STORED.volumes(spec, '  ').replace(/^ +Volumes: +<none>$/m, '  Volumes:         <none>') || '  Volumes:         <none>\n'}${(spec as { priorityClassName?: string }).priorityClassName ? `  Priority Class Name:  ${(spec as { priorityClassName?: string }).priorityClassName}\n` : ''}  Node-Selectors:  ${lines(spec.nodeSelector, 19)}\n`; };
// The report of a kind that a family adds.
export const REPORTS: Record<string, (k: Cluster, t: Thing) => string> = {};
export function describe(k: Cluster, t: Thing): string {
  if (REPORTS[t.kind]) return REPORTS[t.kind](k, t);
  const { metadata: meta, spec } = t;
  if (t.kind === 'Pod') {
    const node = spec.nodeName ? find(k, 'Node', spec.nodeName) : undefined, { init = [], containers = [] } = t.run ?? {}, more = spec as Spec & { priorityClassName?: string; serviceAccountName?: string; topologySpreadConstraints?: { maxSkew: number; topologyKey: string; whenUnsatisfiable: string; labelSelector?: { matchLabels?: Record<string, string> } }[] };
    const words = (list: Taint[] | undefined) => list?.length ? list.map(o => `${o.key ?? ''}${o.value ? `=${o.value}` : ''}${o.effect ? `:${o.effect}` : ''}${o.operator === 'Exists' ? `${o.key || o.effect ? ' ' : ''}op=Exists` : ''}${(o as { tolerationSeconds?: number }).tolerationSeconds !== undefined ? ` for ${(o as { tolerationSeconds?: number }).tolerationSeconds}s` : ''}`).sort().join(`\n${' '.repeat(18)}`) : '<none>';
    const conditions = t.status.conditions ?? [], wide = Math.max(...conditions.map(c => c.type.length), 12) + 2;
    return field('Name', meta.name) + field('Namespace', meta.namespace!) + field('Priority', String(spec.priority ?? 0)) + (more.priorityClassName ? field('Priority Class Name', more.priorityClassName, 21) : '') + field('Service Account', more.serviceAccountName ?? 'default') + field('Node', node ? `${spec.nodeName}/${node.status.addresses![0].address}` : spec.nodeName ? `${spec.nodeName}/` : '<none>') + (node ? field('Start Time', when(Date.parse(meta.creationTimestamp))) : '')
      + field('Labels', lines(meta.labels, 18)) + field('Annotations', notes(t, 18)) + field('Status', meta.deletionTimestamp ? `Terminating (lasts ${age(k.at - Date.parse(meta.deletionTimestamp) + 30_000)})` : t.status.phase ?? 'Pending') + (t.status.reason ? field('Reason', t.status.reason) + field('Message', t.status.message ?? '') : '') + field('IP', t.status.podIP ?? '')
      + (meta.ownerReferences ? field('Controlled By', `${meta.ownerReferences[0].kind}/${meta.ownerReferences[0].name}`) : '') + (t.status.nominatedNodeName ? `NominatedNodeName:  ${t.status.nominatedNodeName}\n` : '') + (spec.initContainers ? `Init Containers:\n${spec.initContainers.map((c, i) => containerText(c, '  ', init[i], t)).join('')}` : '') + `Containers:\n${spec.containers.map((c, i) => containerText(c, '  ', containers[i], t)).join('')}` + besides(t)
      + `Conditions:\n  ${'Type'.padEnd(wide)}Status\n${conditions.map(c => `  ${c.type.padEnd(wide)}${c.status} \n`.replace(/ \n$/, '\n')).join('')}` + STORED.volumes(spec, '', t)
      + field('QoS Class', qosOf(t)) + field('Node-Selectors', lines(spec.nodeSelector, 18)) + field('Tolerations', words(spec.tolerations)) + (more.topologySpreadConstraints ? field('Topology Spread Constraints', more.topologySpreadConstraints.map(s => `${s.topologyKey}:${s.whenUnsatisfiable} when max skew ${s.maxSkew} is exceeded for selector ${listOf(s.labelSelector?.matchLabels)}`).join(`\n${' '.repeat(29)}`), 29) : '') + eventsOf(k, t);
  }
  if (t.kind === 'Deployment' || t.kind === 'ReplicaSet') {
    const sets = all(k, 'ReplicaSet', meta.namespace).filter(rs => rs.metadata.ownerReferences?.[0].uid === meta.uid), now = sets.find(rs => revision(rs) === revision(t)), old = sets.filter(rs => rs !== now);
    const say = (rs: Thing) => `${rs.metadata.name} (${rs.status.replicas ?? 0}/${rs.spec.replicas} replicas created)`, w = 24;
    const pods = templateText(spec.template);
    if (t.kind === 'ReplicaSet') return field('Name', meta.name, 16) + field('Namespace', meta.namespace!, 16) + field('Selector', listOf(spec.selector.matchLabels), 16) + field('Labels', lines(meta.labels, 16), 16) + (meta.ownerReferences ? field('Controlled By', `${meta.ownerReferences[0].kind}/${meta.ownerReferences[0].name}`, 16) : '') + field('Replicas', `${t.status.replicas ?? 0} current / ${spec.replicas} desired`, 16) + pods + eventsOf(k, t);
    const { rollingUpdate } = spec.strategy, up = t.status;
    return field('Name', meta.name, w) + field('Namespace', meta.namespace!, w) + field('CreationTimestamp', when(Date.parse(meta.creationTimestamp)), w) + field('Labels', lines(meta.labels, w), w) + field('Annotations', notes(t, w), w) + field('Selector', listOf(spec.selector.matchLabels), w)
      + field('Replicas', `${spec.replicas} desired | ${up.updatedReplicas ?? 0} updated | ${up.replicas ?? 0} total | ${up.availableReplicas ?? 0} available | ${(up.replicas ?? 0) - (up.availableReplicas ?? 0)} unavailable`, w) + field('StrategyType', spec.strategy.type, w) + field('MinReadySeconds', String(spec.minReadySeconds ?? 0), w)
      + (rollingUpdate ? field('RollingUpdateStrategy', `${rollingUpdate.maxUnavailable} max unavailable, ${rollingUpdate.maxSurge} max surge`, w) : '') + pods + (up.conditions?.length ? `Conditions:\n  Type           Status  Reason\n  ----           ------  ------\n${up.conditions.map(c => `  ${c.type.padEnd(15)}${c.status.padEnd(8)}${c.reason ?? ''}\n`).join('')}` : '') + field('OldReplicaSets', old.map(say).join(', ') || '<none>', 17) + field('NewReplicaSet', now ? say(now) : '<none>', 17) + eventsOf(k, t);
  }
  if (t.kind === 'Node') {
    const here = all(k, 'Pod').filter(p => p.spec.nodeName === meta.name && !['Succeeded', 'Failed'].includes(p.status.phase ?? '')).sort((a, b) => a.metadata.namespace!.localeCompare(b.metadata.namespace!) || (a.metadata.name < b.metadata.name ? -1 : 1)), w = 20;
    // Of `cpu` in millicores, of the others in MiB: the amount and its share of the node.
    const part = (n: number, what: string) => { const of = { cpu: CPU, memory: MEMORY, 'ephemeral-storage': DISK }[what] ?? 0; return `${canonical(what === 'cpu' ? `${n}m` : `${Math.round(n * 1024)}Ki`)} (${of ? Math.floor(n / of * 100) : 0}%)`; };
    const share = (list: Thing[], what: string, side: 'requests' | 'limits') => part(list.reduce((n, p) => n + sumOf(p, what, side), 0), what);
    const info = t.status.nodeInfo!, rows = (map: Obj | undefined) => Object.entries(map ?? {}).map(([key, value]) => `  ${`${key}:`.padEnd(10)}${value}\n`).join('');
    return field('Name', meta.name, w) + field('Roles', TAINT in (meta.labels ?? {}) ? 'control-plane' : '<none>', w) + field('Labels', lines(meta.labels, w), w) + field('Annotations', notes(t, w), w) + field('CreationTimestamp', when(Date.parse(meta.creationTimestamp)), w) + field('Taints', spec.taints?.map(x => `${x.key}${x.value ? `=${x.value}` : ''}:${x.effect}`).join(`\n${' '.repeat(w)}`) || '<none>', w) + field('Unschedulable', String(Boolean(spec.unschedulable)), w)
      + `Conditions:\n${table([['  Type', 'Status', 'LastHeartbeatTime', 'LastTransitionTime', 'Reason', 'Message'], ['  ----', '------', '-----------------', '------------------', '------', '-------'], ...(t.status.conditions ?? []).map(c => [`  ${c.type}`, c.status, when(Date.parse(c.lastHeartbeatTime ?? meta.creationTimestamp)), when(Date.parse(c.lastTransitionTime ?? meta.creationTimestamp)), c.reason ?? '', c.message ?? ''])])}`
      + `Addresses:\n${t.status.addresses!.map(a => `  ${a.type}:  ${a.address}\n`).join('')}Capacity:\n${rows(t.status.capacity)}Allocatable:\n${rows(t.status.allocatable)}System Info:\n${[['Kernel Version', info.kernelVersion], ['OS Image', info.osImage], ['Operating System', 'linux'], ['Architecture', 'amd64'], ['Container Runtime Version', info.containerRuntimeVersion], ['Kubelet Version', info.kubeletVersion]].map(([key, value]) => `  ${`${key}:`.padEnd(28)}${value}\n`).join('')}`
      + ('podCIDR' in spec ? `PodCIDR:                      ${String(spec.podCIDR)}\nPodCIDRs:                     ${String(spec.podCIDR)}\n` : '') + `Non-terminated Pods:          (${here.length} in total)\n${plain([['Namespace'.padEnd(26), 'Name', '', 'CPU Requests', 'CPU Limits', 'Memory Requests', 'Memory Limits', 'Age'], ['---------', '----', '', '------------', '----------', '---------------', '-------------', '---'], ...here.map(p => [p.metadata.namespace!, p.metadata.name, '', ...['cpu', 'memory'].flatMap(what => (['requests', 'limits'] as const).map(side => share([p], what, side))), age(k.at - Date.parse(p.metadata.creationTimestamp))])])}Allocated resources:\n  (Total limits may be over 100 percent, i.e., overcommitted.)\n${plain([['Resource', 'Requests', 'Limits'], ['--------', '--------', '------'], ...['cpu', 'memory', 'ephemeral-storage', 'hugepages-1Gi', 'hugepages-2Mi'].map(what => [what, share(here, what, 'requests'), share(here, what, 'limits')])])}` + eventsOf(k, t);
  }
  const head = field('Name', meta.name, 14) + (meta.namespace ? field('Namespace', meta.namespace, 14) : '') + field('Labels', lines(meta.labels, 14), 14) + field('Annotations', notes(t, 14), 14);
  if (t.kind === 'ConfigMap') return `${head}\nData\n====\n${Object.entries(t.data ?? {}).map(([key, value]) => `${key}:\n----\n${value}\n\n`).join('')}\nBinaryData\n====\n\n${eventsOf(k, t)}`;
  if (t.kind === 'Secret') return `${head}\nType:  ${t.type}\n\nData\n====\n${Object.entries(t.data ?? {}).map(([key, value]) => `${key}:  ${contentSize(value)} bytes\n`).join('')}`;
  return head + (t.kind === 'Namespace' ? field('Status', 'Active', 14) : '');
}
const contentSize = (value: string) => { try { return atob(value).length; } catch { return 0; } };
export const kindOf = (t: Thing) => KINDS.find(one => one.kind === t.kind)!;
export const refOf = (t: Thing) => { const kind = kindOf(t); return `${kind.kind.toLowerCase()}${kind.group ? `.${kind.group}` : ''}/${t.metadata.name}`; };
export const apiOf = apiVersion;

const inOrder = (value: Value): Value => Array.isArray(value) ? value.map(inOrder) : isMap(value) ? Object.fromEntries(Object.keys(value).sort().map(key => [key, inOrder(value[key])])) : value;
// {.items[*].metadata.name}, {.spec.containers[0].image}, {range .items[*]}...{end}, {"\n"}, [?(@.a=="b")].
export function jsonPath(template: string, root: Value): string {
  const tokens = template.match(/\{[^}]*\}|[^{]+/g) ?? [];
  const text = (value: Value) => value === null || value === undefined ? '' : typeof value === 'object' ? JSON.stringify(inOrder(value)) : String(value);
  const run = (from: number, at: Value): [string, number] => {
    let out = '', i = from;
    for (; i < tokens.length; i++) {
      const t = tokens[i];
      if (t[0] !== '{') { out += t; continue; }
      const body = t.slice(1, -1).trim();
      if (body === 'end') return [out, i];
      if (body.startsWith('range ')) { let last = i; for (const one of pick(body.slice(6).trim(), at)) { const [piece, stop] = run(i + 1, one); out += piece; last = stop; } if (last === i) for (let depth = 1; depth && ++last < tokens.length;) depth += /^\{\s*range/.test(tokens[last]) ? 1 : /^\{\s*end/.test(tokens[last]) ? -1 : 0; i = last; continue; }
      if (/^["']/.test(body)) { out += JSON.parse(`"${body.slice(1, -1)}"`) as string; continue; }
      out += pick(body, at).map(text).join(' ');
    }
    return [out, i];
  };
  return run(0, root)[0];
}
// The values that a path leads to: .a.b, ['a'], ["a","b"], [0], [-1], [0:2], [*], .*, ..a (wherever it stands), [?(@.a=="b")]. What it cannot read is told, never passed over.
export function pick(path: string, root: Value): Value[] {
  let values: Value[] = [root], rest = path.trim().replace(/^[$@]/, '');
  const field = (one: Value, name: string): Value[] => { const got = isMap(one) ? one[name] : undefined; return got === undefined ? [] : [got]; };
  const every = (one: Value): Value[] => one !== null && typeof one === 'object' ? isMap(one) ? Object.keys(one).sort().map(key => one[key]) : one : [], deep = (one: Value): Value[] => { const under = every(one); return under.length ? [one, ...under.flatMap(deep)] : []; };
  while (rest && rest !== '.') {
    let m: RegExpExecArray | null;
    const eat = (how: RegExp) => (m = how.exec(rest)) && (rest = rest.slice(m[0].length), true);
    if (eat(/^\.\.(?=[\w[*\\])/)) { values = values.flatMap(deep); if (/^[\w\\*]/.test(rest)) rest = `.${rest}`; }
    else if (eat(/^\.(?=\[)/)) continue;
    else if (eat(/^\.\*|^\[\*\]/)) values = values.flatMap(every);
    else if (eat(/^\.((?:[\w/-]|\\.)+)/)) { const name = m![1].replace(/\\/g, ''); values = values.flatMap(one => field(one, name)); }
    else if (eat(/^\[((?:'[^']*'|"[^"]*")(?:\s*,\s*(?:'[^']*'|"[^"]*"))*)\]/)) { const names = m![1].match(/'[^']*'|"[^"]*"/g)!.map(one => one.slice(1, -1)); values = values.flatMap(one => names.flatMap(name => field(one, name.replace(/\\/g, '')))); }
    else if (eat(/^\[(-?\d+(?:\s*,\s*-?\d+)*)\]/)) { const at = m![1].split(',').map(Number); values = values.flatMap(one => Array.isArray(one) ? at.flatMap(i => one.at(i) ?? []) : []); }
    else if (eat(/^\[(-?\d*):(-?\d*)(?::(\d+))?\]/)) { const [, from, to, by] = m!; values = values.flatMap(one => Array.isArray(one) ? one.slice(from ? Number(from) : 0, to ? Number(to) : undefined).filter((_, i) => i % Number(by || 1) === 0) : []); }
    else if (eat(/^\[\?\(\s*@((?:[^\s"'()=!<>]|\\.)*)\s*(?:(==|!=|<=|>=|<|>)\s*("[^"]*"|'[^']*'|[^\s"')]+)\s*)?\)\]/)) {
      const [, at, how, said] = m!, want = said?.replace(/^(["'])(.*)\1$/, '$2');
      const fits = (got: Value) => { const [a, b] = typeof got === 'number' && !/^["']/.test(said!) ? [got, Number(want)] : [String(got), want!]; return how === '==' ? a === b : how === '!=' ? a !== b : how === '<' ? a < b : how === '>' ? a > b : how === '<=' ? a <= b : a >= b; };
      values = values.flatMap(one => Array.isArray(one) ? one.filter(entry => { const got = pick(at, entry); return how ? got.length > 0 && fits(got[0]) : got.length > 0; }) : []);
    } else throw new Refused(`jsonpath の「${rest}」は、書き方がまちがっているか、練習用の環境では使えない書き方です`);
  }
  return values;
}
// A value in the words of Go, as custom-columns shows it: [a b], map[key:value].
export const goText = (value: Value): string => value === null ? '<nil>' : Array.isArray(value) ? `[${value.map(goText).join(' ')}]` : isMap(value) ? `map[${Object.keys(value).sort().map(key => `${key}:${goText(value[key])}`).join(' ')}]` : String(value);
export { matches };
