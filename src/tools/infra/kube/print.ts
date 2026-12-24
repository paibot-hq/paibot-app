// What kubectl prints: the tables of `get`, the reports of `describe`, and the fields picked out with -o jsonpath.
import { all, apiVersion, asks, CPU, endpoints, find, isReady, KINDS, matches, MEMORY, revision, type Cluster, type Kind, type Thing } from './cluster.ts';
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
const list = (map: Record<string, unknown> | undefined, none = '<none>') => map && Object.keys(map).length ? Object.keys(map).sort().map(key => `${key}=${map[key]}`).join(',') : none;
const podStatus = (pod: Thing) => {
  if (pod.metadata.deletionTimestamp) return 'Terminating';
  const odd = pod.run?.containers.find(c => c.state !== 'running' && c.reason);
  return odd?.reason ?? pod.status?.phase ?? 'Pending';
};
export const slices = (k: Cluster, namespace?: string): Thing[] => all(k, 'Service', namespace).map(s => ({ apiVersion: 'discovery.k8s.io/v1', kind: 'EndpointSlice', metadata: { ...s.metadata, name: `${s.metadata.name}-${s.metadata.uid.slice(0, 5)}`, labels: { 'kubernetes.io/service-name': s.metadata.name } }, spec: s.spec, status: {} }));
const serviceOf = (k: Cluster, slice: Thing) => find(k, 'Service', slice.metadata.labels!['kubernetes.io/service-name'], slice.metadata.namespace)!;
const ports = (s: Thing) => s.spec.ports.map(p => `${p.port}${p.nodePort ? `:${p.nodePort}` : ''}/${p.protocol ?? 'TCP'}`).join(',') || '<none>';

export type Column = [string, (t: Thing, k: Cluster) => string];
export const NAME: Column = ['NAME', t => t.metadata.name], AGE: Column = ['AGE', (t, k) => ageOf(k, t)];
const images = (t: Thing): Column[] => [['CONTAINERS', () => t.spec.template.spec.containers.map(c => c.name).join(',')]];
export const TABLES: Record<string, { columns: Column[]; wide?: Column[] }> = {
  Pod: { columns: [NAME, ['READY', t => `${t.run?.containers.filter(c => c.ready).length ?? 0}/${t.spec.containers.length}`], ['STATUS', podStatus], ['RESTARTS', (t, k) => { const n = t.run?.containers.reduce((sum, c) => sum + c.restarts, 0) ?? 0, last = Math.max(0, ...t.run?.containers.map(c => c.last?.to ?? 0) ?? []); return n && last ? `${n} (${age(k.at - last)} ago)` : String(n); }], AGE],
    wide: [['IP', t => t.status?.podIP ?? '<none>'], ['NODE', t => t.spec.nodeName ?? '<none>'], ['NOMINATED NODE', () => '<none>'], ['READINESS GATES', () => '<none>']] },
  Deployment: { columns: [NAME, ['READY', t => `${t.status.readyReplicas ?? 0}/${t.spec.replicas}`], ['UP-TO-DATE', t => String(t.status.updatedReplicas ?? 0)], ['AVAILABLE', t => String(t.status.availableReplicas ?? 0)], AGE],
    wide: [['CONTAINERS', t => images(t)[0][1](t, null as never)], ['IMAGES', t => t.spec.template.spec.containers.map(c => c.image).join(',')], ['SELECTOR', t => list(t.spec.selector.matchLabels)]] },
  ReplicaSet: { columns: [NAME, ['DESIRED', t => String(t.spec.replicas)], ['CURRENT', t => String(t.status.replicas ?? 0)], ['READY', t => String(t.status.readyReplicas ?? 0)], AGE],
    wide: [['CONTAINERS', t => images(t)[0][1](t, null as never)], ['IMAGES', t => t.spec.template.spec.containers.map(c => c.image).join(',')], ['SELECTOR', t => list(t.spec.selector.matchLabels)]] },
  Service: { columns: [NAME, ['TYPE', t => t.spec.type!], ['CLUSTER-IP', t => t.spec.clusterIP], ['EXTERNAL-IP', t => t.spec.type === 'LoadBalancer' ? '<pending>' : '<none>'], ['PORT(S)', ports], AGE], wide: [['SELECTOR', t => list(t.spec.selector)]] },
  Namespace: { columns: [NAME, ['STATUS', () => 'Active'], AGE] },
  Node: { columns: [NAME, ['STATUS', t => `Ready${t.spec.unschedulable ? ',SchedulingDisabled' : ''}`], ['ROLES', t => 'node-role.kubernetes.io/control-plane' in (t.metadata.labels ?? {}) ? 'control-plane' : '<none>'], AGE, ['VERSION', t => t.status.nodeInfo!.kubeletVersion]],
    wide: [['INTERNAL-IP', t => t.status.addresses![0].address], ['EXTERNAL-IP', () => '<none>'], ['OS-IMAGE', t => t.status.nodeInfo!.osImage], ['KERNEL-VERSION', t => t.status.nodeInfo!.kernelVersion], ['CONTAINER-RUNTIME', t => t.status.nodeInfo!.containerRuntimeVersion]] },
  ConfigMap: { columns: [NAME, ['DATA', t => String(Object.keys(t.data ?? {}).length)], AGE] },
  Secret: { columns: [NAME, ['TYPE', t => t.type!], ['DATA', t => String(Object.keys(t.data ?? {}).length)], AGE] },
  EndpointSlice: { columns: [NAME, ['ADDRESSTYPE', () => 'IPv4'], ['PORTS', (t, k) => [...new Set(endpoints(k, serviceOf(k, t)).map(e => e.split(':')[1]))].join(',') || '<unset>'], ['ENDPOINTS', (t, k) => { const ips = [...new Set(endpoints(k, serviceOf(k, t)).map(e => e.split(':')[0]))]; return ips.length > 3 ? `${ips.slice(0, 3).join(',')} + ${ips.length - 3} more...` : ips.join(',') || '<unset>'; }], AGE] },
};
export function getTable(k: Cluster, kind: Kind, things: Thing[], { wide = false, everywhere = false, labels = false, prefix = false, header = true } = {}): string {
  const { columns, wide: more = [] } = TABLES[kind.kind];
  const shown: Column[] = [...(everywhere && kind.namespaced ? [['NAMESPACE', t => t.metadata.namespace!] as Column] : []), ...columns, ...(wide ? more : []), ...(labels ? [['LABELS', t => list(t.metadata.labels)] as Column] : [])];
  const rows = things.map(t => shown.map(([title, cell]) => title === 'NAME' && prefix ? `${kind.kind.toLowerCase()}${kind.group ? `.${kind.group}` : ''}/${t.metadata.name}` : cell(t, k)));
  return table(header ? [shown.map(([title]) => title), ...rows] : rows);
}
export function eventTable(k: Cluster, namespace: string | undefined, about?: string) {
  const events = k.events.filter(e => (!namespace || e.namespace === namespace) && (!about || e.object === about)).sort((a, b) => a.at - b.at);
  return events.length ? table([['LAST SEEN', 'TYPE', 'REASON', 'OBJECT', 'MESSAGE'], ...events.map(e => [age(k.at - e.at), e.type, e.reason, e.object, e.message])]) : '';
}

// describe
const when = (at: number) => { const d = new Date(at + 9 * 3_600_000).toUTCString(); return `${d.slice(0, 4)} ${d.slice(5, 25)} +0900`; };
export const field = (name: string, value: string, wide = 18, pad = '') => `${pad}${`${name}:`.padEnd(wide)}${value}\n`;
export const lines = (map: Record<string, unknown> | undefined, wide: number) => map && Object.keys(map).length ? Object.keys(map).sort().map(key => `${key}=${map[key]}`).join(`\n${' '.repeat(wide)}`) : '<none>';
const HIDDEN = 'kubectl.kubernetes.io/last-applied-configuration';
export const notes = (t: Thing, wide: number) => { const kept = Object.entries(t.metadata.annotations ?? {}).filter(([key]) => key !== HIDDEN); return kept.length ? kept.map(([key, value]) => `${key}: ${value}`).join(`\n${' '.repeat(wide)}`) : '<none>'; };
export function eventsOf(k: Cluster, t: Thing) {
  const events = k.events.filter(e => e.object === `${t.kind.toLowerCase()}/${t.metadata.name}` && e.namespace === (t.metadata.namespace ?? 'default'));
  if (!events.length) return field('Events', '<none>', 18);
  const rows = [['Type', 'Reason', 'Age', 'From', 'Message'], ['----', '------', '----', '----', '-------'], ...events.map(e => [e.type, e.reason, e.count > 1 ? `${age(k.at - e.at)} (x${e.count} over ${age(k.at - e.first)})` : age(k.at - e.at), e.from, e.message])];
  const wide = rows[0].map((_, i) => Math.max(...rows.map(row => row[i].length)));
  return `Events:\n${rows.map(row => `  ${row.map((cell, i) => i === 4 ? cell : cell.padEnd(wide[i] + 2)).join('')}`).join('\n')}\n`;
}
const envLines = (c: Thing['spec']['containers'][number], pad: string) => {
  let out = '';
  if (c.envFrom?.length) out += `${pad}Environment Variables from:\n${c.envFrom.map(f => `${pad}  ${(f.configMapRef ?? f.secretRef)?.name}  ${f.configMapRef ? 'ConfigMap' : 'Secret'}  Optional: false\n`).join('')}`;
  if (!c.env?.length) return `${out}${pad}Environment:  <none>\n`;
  const wide = Math.max(...c.env.map(e => e.name.length)) + 2;
  return `${out}${pad}Environment:\n${c.env.map(({ name, value, valueFrom: from }) => `${pad}  ${`${name}:`.padEnd(wide)} ${from ? from.fieldRef ? ` (v1:${from.fieldRef.fieldPath})` : `<set to the key '${(from.configMapKeyRef ?? from.secretKeyRef)?.key}' ${from.configMapKeyRef ? 'of config map' : 'in secret'} '${(from.configMapKeyRef ?? from.secretKeyRef)?.name}'>  Optional: false` : value ?? ''}\n`).join('')}`;
};
const sizes = (c: Thing['spec']['containers'][number], pad: string) => (['limits', 'requests'] as const).map(which => { const map = c.resources?.[which]; return map && Object.keys(map).length ? `${pad}${which === 'limits' ? 'Limits' : 'Requests'}:\n${Object.keys(map).sort().map(key => `${pad}  ${`${key}:`.padEnd(9)}${map[key]}\n`).join('')}` : ''; }).join('');
// The report of a kind that a family adds.
export const REPORTS: Record<string, (k: Cluster, t: Thing) => string> = {};
export function describe(k: Cluster, t: Thing): string {
  if (REPORTS[t.kind]) return REPORTS[t.kind](k, t);
  const { metadata: meta, spec } = t;
  if (t.kind === 'Pod') {
    const state = (name: string, box: { state: string; reason?: string; message?: string; exit?: number; since: number; last?: { from: number; to: number } }) => box.state === 'running' ? `    ${`${name}:`.padEnd(16)}Running\n      Started:      ${when(box.since)}\n`
      : `    ${`${name}:`.padEnd(16)}${box.state === 'waiting' ? 'Waiting' : 'Terminated'}\n      Reason:       ${box.reason}\n${box.state === 'terminated' ? `      Exit Code:    ${box.exit}\n      Started:      ${when(box.last!.from)}\n      Finished:     ${when(box.last!.to)}\n` : ''}`;
    const boxes = spec.containers.map((c, i) => {
      const box = t.run?.containers[i];
      return `  ${c.name}:\n    Image:          ${c.image}\n    ${'Port:'.padEnd(16)}${c.ports?.map(p => `${p.containerPort}/${p.protocol ?? 'TCP'}${p.name ? ` (${p.name})` : ''}`).join(', ') ?? '<none>'}\n`
        + (c.command ? `    Command:\n${c.command.map(w => `      ${w}\n`).join('')}` : '') + (c.args ? `    Args:\n${c.args.map(w => `      ${w}\n`).join('')}` : '')
        + (box ? state('State', box) + (box.last && box.state !== 'terminated' ? state('Last State', { state: 'terminated', reason: box.last.reason, exit: box.last.exit, since: 0, last: box.last }) : '') + `    Ready:          ${box.ready ? 'True' : 'False'}\n    Restart Count:  ${box.restarts}\n` : '')
        + sizes(c, '    ') + envLines(c, '    ');
    }).join('');
    const node = spec.nodeName ? find(k, 'Node', spec.nodeName) : undefined, need = asks(t);
    return field('Name', meta.name) + field('Namespace', meta.namespace!) + field('Node', node ? `${spec.nodeName}/${node.status.addresses![0].address}` : '<none>') + (node ? field('Start Time', when(Date.parse(meta.creationTimestamp))) : '')
      + field('Labels', lines(meta.labels, 18)) + field('Annotations', notes(t, 18)) + field('Status', meta.deletionTimestamp ? `Terminating (lasts ${age(k.at - Date.parse(meta.deletionTimestamp) + 30_000)})` : t.status.phase ?? 'Pending') + field('IP', t.status.podIP ?? '')
      + (meta.ownerReferences ? field('Controlled By', `${meta.ownerReferences[0].kind}/${meta.ownerReferences[0].name}`) : '') + `Containers:\n${boxes}` + (spec.nodeName ? `Conditions:\n  Type              Status\n  Initialized       True\n  Ready             ${isReady(t) ? 'True' : 'False'}\n  ContainersReady   ${isReady(t) ? 'True' : 'False'}\n  PodScheduled      True\n` : 'Conditions:\n  Type           Status\n  PodScheduled   False\n')
      + field('QoS Class', need.cpu || need.memory ? 'Burstable' : 'BestEffort') + field('Node-Selectors', lines(spec.nodeSelector, 18)) + eventsOf(k, t);
  }
  if (t.kind === 'Deployment' || t.kind === 'ReplicaSet') {
    const sets = all(k, 'ReplicaSet', meta.namespace).filter(rs => rs.metadata.ownerReferences?.[0].uid === meta.uid), now = sets.find(rs => revision(rs) === revision(t)), old = sets.filter(rs => rs !== now);
    const say = (rs: Thing) => `${rs.metadata.name} (${rs.status.replicas ?? 0}/${rs.spec.replicas} replicas created)`, w = 24;
    const pods = `Pod Template:\n  Labels:  ${lines(spec.template.metadata.labels, 11)}\n  Containers:\n${spec.template.spec.containers.map(c => `   ${c.name}:\n    Image:         ${c.image}\n    Port:          ${c.ports?.map(p => `${p.containerPort}/${p.protocol ?? 'TCP'}`).join(', ') ?? '<none>'}\n${sizes(c, '    ')}${envLines(c, '    ')}`).join('')}`;
    if (t.kind === 'ReplicaSet') return field('Name', meta.name, 16) + field('Namespace', meta.namespace!, 16) + field('Selector', list(spec.selector.matchLabels), 16) + field('Labels', lines(meta.labels, 16), 16) + (meta.ownerReferences ? field('Controlled By', `${meta.ownerReferences[0].kind}/${meta.ownerReferences[0].name}`, 16) : '') + field('Replicas', `${t.status.replicas ?? 0} current / ${spec.replicas} desired`, 16) + pods + eventsOf(k, t);
    const { rollingUpdate } = spec.strategy, up = t.status;
    return field('Name', meta.name, w) + field('Namespace', meta.namespace!, w) + field('CreationTimestamp', when(Date.parse(meta.creationTimestamp)), w) + field('Labels', lines(meta.labels, w), w) + field('Annotations', notes(t, w), w) + field('Selector', list(spec.selector.matchLabels), w)
      + field('Replicas', `${spec.replicas} desired | ${up.updatedReplicas ?? 0} updated | ${up.replicas ?? 0} total | ${up.availableReplicas ?? 0} available | ${(up.replicas ?? 0) - (up.availableReplicas ?? 0)} unavailable`, w) + field('StrategyType', spec.strategy.type, w) + field('MinReadySeconds', '0', w)
      + (rollingUpdate ? field('RollingUpdateStrategy', `${rollingUpdate.maxUnavailable} max unavailable, ${rollingUpdate.maxSurge} max surge`, w) : '') + pods + field('OldReplicaSets', old.map(say).join(', ') || '<none>', 17) + field('NewReplicaSet', now ? say(now) : '<none>', 17) + eventsOf(k, t);
  }
  if (t.kind === 'Service') {
    const w = 26;
    return field('Name', meta.name, w) + field('Namespace', meta.namespace!, w) + field('Labels', lines(meta.labels, w), w) + field('Annotations', notes(t, w), w) + field('Selector', list(spec.selector), w) + field('Type', spec.type!, w) + field('IP Family Policy', 'SingleStack', w) + field('IP Families', 'IPv4', w) + field('IP', spec.clusterIP, w)
      + spec.ports.map(p => field('Port', `${p.name ?? '<unset>'}  ${p.port}/${p.protocol ?? 'TCP'}`, w) + field('TargetPort', `${p.targetPort}/${p.protocol ?? 'TCP'}`, w) + (p.nodePort ? field('NodePort', `${p.name ?? '<unset>'}  ${p.nodePort}/TCP`, w) : '') + field('Endpoints', endpoints(k, { ...t, spec: { ...spec, ports: [p] } }).join(','), w)).join('') + field('Session Affinity', 'None', w) + eventsOf(k, t);
  }
  if (t.kind === 'Node') {
    const here = all(k, 'Pod').filter(p => p.spec.nodeName === meta.name && !['Succeeded', 'Failed'].includes(p.status.phase ?? '')), w = 20, sum = here.map(asks).reduce((a, b) => ({ cpu: a.cpu + b.cpu, memory: a.memory + b.memory }), { cpu: 0, memory: 0 });
    return field('Name', meta.name, w) + field('Labels', lines(meta.labels, w), w) + field('Taints', spec.taints?.map(x => `${x.key}${x.value ? `=${x.value}` : ''}:${x.effect}`).join(`\n${' '.repeat(w)}`) || '<none>', w) + field('Unschedulable', String(Boolean(spec.unschedulable)), w) + `Capacity:\n  cpu:     2\n  memory:  4Gi\n  pods:    110\n`
      + `Non-terminated Pods:          (${here.length} in total)\n${table([['  Namespace', 'Name', 'CPU Requests', 'Memory Requests'], ...here.map(p => { const need = asks(p); return [`  ${p.metadata.namespace}`, p.metadata.name, `${need.cpu ? `${need.cpu}m` : '0'} (${Math.floor(need.cpu / CPU * 100)}%)`, `${need.memory ? `${need.memory}Mi` : '0'} (${Math.floor(need.memory / MEMORY * 100)}%)`]; })])}Allocated resources:\n  cpu      ${sum.cpu}m (${Math.floor(sum.cpu / CPU * 100)}%)\n  memory   ${sum.memory}Mi (${Math.floor(sum.memory / MEMORY * 100)}%)\n` + eventsOf(k, t);
  }
  const head = field('Name', meta.name, 14) + (meta.namespace ? field('Namespace', meta.namespace, 14) : '') + field('Labels', lines(meta.labels, 14), 14) + field('Annotations', notes(t, 14), 14);
  if (t.kind === 'ConfigMap') return `${head}\nData\n====\n${Object.entries(t.data ?? {}).map(([key, value]) => `${key}:\n----\n${value}\n\n`).join('')}\nBinaryData\n====\n\n${eventsOf(k, t)}`;
  if (t.kind === 'Secret') return `${head}\nType:  ${t.type}\n\nData\n====\n${Object.entries(t.data ?? {}).map(([key, value]) => `${key}:  ${atob(value).length} bytes\n`).join('')}`;
  return head + (t.kind === 'Namespace' ? field('Status', 'Active', 14) : '');
}
export const kindOf = (t: Thing) => KINDS.find(one => one.kind === t.kind)!;
export const refOf = (t: Thing) => { const kind = kindOf(t); return `${kind.kind.toLowerCase()}${kind.group ? `.${kind.group}` : ''}/${t.metadata.name}`; };
export const apiOf = apiVersion;

// {.items[*].metadata.name}, {.spec.containers[0].image}, {range .items[*]}...{end}, {"\n"}, [?(@.a=="b")].
export function jsonPath(template: string, root: Value): string {
  const tokens = template.match(/\{[^}]*\}|[^{]+/g) ?? [];
  const text = (value: Value) => value === null || value === undefined ? '' : typeof value === 'object' ? JSON.stringify(value) : String(value);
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
function pick(path: string, root: Value): Value[] {
  let values: Value[] = [root];
  for (const m of path.replace(/^[$@]/, '').matchAll(/\.?\[\?\(@\.([\w.]+)\s*==\s*["']?([^"')]*)["']?\)\]|\[(\*|-?\d+)\]|\['([^']+)'\]|\.((?:[\w-]|\\\.|\/)+)|\.\*/g)) {
    values = values.flatMap(value => {
      if (value === null || typeof value !== 'object') return [];
      if (m[1]) return (Array.isArray(value) ? value : []).filter(one => pick(`.${m[1]}`, one).some(got => String(got) === m[2]));
      if (m[3] === '*' || m[0] === '.*') return Object.values(value);
      if (m[3]) return Array.isArray(value) ? [value.at(Number(m[3]))].filter(one => one !== undefined) : [];
      const got = (value as Obj)[(m[4] ?? m[5]).replace(/\\/g, '')];
      return got === undefined ? [] : [got];
    });
  }
  return values;
}
export { matches };
