// How much the pods use and what follows from it: metrics-server and `kubectl top`, the HorizontalPodAutoscaler, and the bounds of a namespace (LimitRange,
// ResourceQuota). Also `kubectl set resources` and `set env`. The numbers themselves are made up in ./usage.ts.
import { addKind, all, asks, BOOT, CONTROLLERS, cpuOf, find, IMAGES, iso, isReady, KUBELETS, memoryOf, REFUSALS, remove, setConditions, TAINT, tell, UNREADY, type Cluster, type Condition, type Container, type Kind, type Spec, type Thing } from './cluster.ts';
import { ADMISSION, COMPLETE, names, put, readThing, Refused, SHAPES, TOP, type Shape } from './manifest.ts';
import { ALONE, change, COMMANDS, CREATE, kindFor, make, named, pairs, VALUED } from './kubectl.ts';
import { quietly } from './access.ts';
import { deployment, seed, settle, wait } from './network.ts';
import { AGE, eventsOf, field, kindOf, lines, NAME, notes, plain as plainTable, refOf, REPORTS, table, TABLES, when, type Column } from './print.ts';
import { asSelector, readSelector } from './selector.ts';
import { klog } from './static.ts';
import { SWITCHES } from './switches.ts';
import { measured, nodeUsage, usageOf } from './usage.ts';
import { templateOf, without } from './workloads.ts';
import type { Obj, Value } from './yaml.ts';

const as = <T>(value: unknown) => value as T;
export const cpuText = (m: number) => m % 1000 ? `${Math.round(m)}m` : String(m / 1000);
export const memoryText = (mi: number) => mi === 0 ? '0' : mi % 1024 === 0 ? `${mi / 1024}Gi` : Number.isInteger(mi) ? `${mi}Mi` : `${Math.round(mi * 1024)}Ki`;

// metrics-server
const METRICS = 'metrics-server';
IMAGES['registry.k8s.io/metrics-server/metrics-server'] = { tags: /^v0\.\d+\.\d+$/, log: () => ['"Generated self-signed cert" cert="/tmp/apiserver.crt" key="/tmp/apiserver.key"', '"Serving securely" address="[::]:10250"'] };
IMAGES['registry.example.com/hog'] = { tags: /^1\.0$/, log: () => ['hog 1.0: using what MEMORY and CPU say'] };
// On the control plane's node, so that the others stand empty for the lessons.
const METER = () => deployment(METRICS, 'kube-system', { 'k8s-app': METRICS }, 1, { containers: [{ args: ['--cert-dir=/tmp', '--secure-port=10250', '--kubelet-preferred-address-types=InternalIP,ExternalIP,Hostname', '--kubelet-use-node-status-port', '--metric-resolution=15s', '--kubelet-insecure-tls'], image: 'registry.k8s.io/metrics-server/metrics-server:v0.9.0', name: METRICS, ports: [{ containerPort: 10250, name: 'https' }], resources: { requests: { cpu: '100m', memory: '200Mi' } } }], nodeSelector: { [TAINT]: '' }, priorityClassName: 'system-cluster-critical', tolerations: [{ effect: 'NoSchedule', key: TAINT, operator: 'Exists' }] });
// What it measures may be read by whoever may read the rest (view, edit, admin).
const READER = 'system:aggregated-metrics-reader', meterRole = (k: Cluster, at: number) => { if (!find(k, 'ClusterRole', READER)) quietly(k, { apiVersion: 'rbac.authorization.k8s.io/v1', kind: 'ClusterRole', metadata: { labels: { 'k8s-app': METRICS, ...Object.fromEntries(['admin', 'edit', 'view'].map(to => [`rbac.authorization.k8s.io/aggregate-to-${to}`, 'true'])) }, name: READER }, rules: [{ apiGroups: ['metrics.k8s.io'], resources: ['pods', 'nodes'], verbs: ['get', 'list', 'watch'] }] }, at); };
BOOT.push((k, born) => { meterRole(k, born); settle(k, born, () => seed(k, METER(), born)); });
// The certificates that the kubelets of kubeadm make for themselves nobody has signed: only when told not to look at them does it get any figures, and is it ready.
const METER_IMAGE = /^registry\.k8s\.io\/metrics-server\//, distrusts = (c: Container) => METER_IMAGE.test(c.image) && ![...(c.command ?? []), ...(c.args ?? [])].some(word => /^--kubelet-insecure-tls(=true)?$/.test(word));
UNREADY.push((_k, _pod, c) => distrusts(c));
KUBELETS.push(k => {
  for (const pod of all(k, 'Pod')) for (const [i, c] of pod.spec.containers.entries()) {
    const box = pod.run?.containers[i];
    if (box?.state !== 'running' || !distrusts(c) || k.at - Math.max(box.since, box.log.findLast(line => line.text.includes('Failed to scrape'))?.at ?? 0) < 15_000) continue;
    for (const node of all(k, 'Node')) { const ip = node.status.addresses?.[0].address; box.log.push({ at: k.at, text: klog(k.at, `scraper.go:149] "Failed to scrape node" err="Get \\"https://${ip}:10250/metrics/resource\\": tls: failed to verify certificate: x509: cannot validate certificate for ${ip} because it doesn't contain any IP SANs" node="${node.metadata.name}"`, 'E') }); }
    box.log.push({ at: k.at, text: klog(k.at, 'server.go:192] "Failed probe" probe="metric-storage-ready" err="no metrics to serve"') });
    tell(k, pod, 'Unhealthy', 'Readiness probe failed: HTTP probe failed with statuscode: 500', 'kubelet', 'Warning');
  }
});
SWITCHES[METRICS] = { help: 'on（始めから）| off（metrics-server が無い。`kubectl top` と HPA が値を取れない）', run: (k, [to]) => {
  if (!['on', 'off'].includes(to)) throw new Refused('metrics-server: on か off を書いてください');
  const had = find(k, 'Deployment', METRICS, 'kube-system');
  if (to === 'off') { k.things = k.things.filter(t => t.kind !== 'ClusterRole' || t.metadata.name !== READER); if (had) remove(k, had); k.things = k.things.filter(t => !(t.kind === 'Pod' && t.metadata.labels?.['k8s-app'] === METRICS)); } else { meterRole(k, k.at); seed(k, METER(), k.at); wait(k, () => measured(k)); }
} };
// The figures of a pod come with the first round after it has started.
const metered = (k: Cluster, pod: Thing) => pod.status?.phase === 'Running' && !pod.metadata.deletionTimestamp && !!pod.run?.containers.some(b => b.state === 'running') && k.at - Date.parse(pod.metadata.creationTimestamp) >= 15_000;
const boxed = (pod: Thing) => [...pod.spec.containers, ...(pod.spec.initContainers ?? []).filter(c => c.restartPolicy === 'Always')];

for (const one of ['cpu', 'memory', 'min', 'max', 'cpu-percent', 'hard', 'scopes', 'keys', 'prefix']) VALUED.add(one);
for (const one of ['containers', 'sum']) ALONE.add(one);
COMMANDS.top = async c => {
  const { k, ctx } = c, [what, name] = c.words, by = c.flag('sort-by');
  if (!what) throw new Refused('error: top は、`kubectl top pod` か `kubectl top node` と書きます');
  if (!/^(no|nodes?|po|pods?)$/.test(what)) throw new Refused(`error: unknown command "${what}" for "kubectl top"`);
  if (by && by !== 'cpu' && by !== 'memory') throw new Refused('error: --sort-by accepts only cpu or memory');
  const nodes = /^n/.test(what), rows: { cells: string[]; cpu: number; memory: number }[] = [], show = (title: string[], extra: string[] = []) => { if (by) rows.sort((a, b) => b[by as 'cpu'] - a[by as 'cpu']); ctx.out(table([...(c.on('no-headers') ? [] : [title]), ...rows.map(r => r.cells), ...(extra.length ? [extra] : [])])); };
  c.may(name ? 'get' : 'list', { ...kindFor(nodes ? 'node' : 'pod'), group: 'metrics.k8s.io' }, { name, ns: nodes || c.on('all-namespaces') ? undefined : c.ns });
  if (!measured(k)) throw new Refused('error: Metrics API not available');
  const found = (await named(c, [what, ...(name ? [name] : [])])).flatMap(g => g.things);
  if (nodes) {
    for (const node of found) {
      const lost = node.status.conditions?.find(one => one.type === 'Ready')?.status === 'Unknown', { cpu, memory } = nodeUsage(k, node);
      rows.push(lost ? { cells: [node.metadata.name, '<unknown>', '<unknown>', '<unknown>', '<unknown>'], cpu: -1, memory: -1 } : { cells: [node.metadata.name, `${cpu}m`, `${Math.floor(cpu / 20)}%`, `${memory}Mi`, `${Math.floor(memory / 40.96)}%`], cpu, memory });
    }
    show(['NAME', 'CPU(cores)', 'CPU(%)', 'MEMORY(bytes)', 'MEMORY(%)']);
    return;
  }
  if (!found.length) { ctx.err(c.on('all-namespaces') ? 'No resources found\n' : `No resources found in ${c.ns} namespace.\n`); return; }
  const ready = found.filter(p => metered(k, p));
  if (!ready.length) throw new Refused(name ? `Error from server (NotFound): podmetrics.metrics.k8s.io "${c.ns}/${name}" not found` : 'error: metrics not available yet');
  const space = (p: Thing) => c.on('all-namespaces') ? [p.metadata.namespace!] : [], wide = c.on('containers');
  for (const p of ready) {
    const each = boxed(p).map(one => ({ one, ...usageOf(k, p, one) }));
    if (wide) for (const { one, cpu, memory } of each) rows.push({ cells: [...space(p), p.metadata.name, one.name, `${cpu}m`, `${memory}Mi`], cpu, memory });
    else { const cpu = each.reduce((n, u) => n + u.cpu, 0), memory = each.reduce((n, u) => n + u.memory, 0); rows.push({ cells: [...space(p), p.metadata.name, `${cpu}m`, `${memory}Mi`], cpu, memory }); }
  }
  const head = [...(c.on('all-namespaces') ? ['NAMESPACE'] : []), ...(wide ? ['POD', 'NAME'] : ['NAME'])];
  show([...head, 'CPU(cores)', 'MEMORY(bytes)'], c.on('sum') ? [...head.map(() => ''), `${rows.reduce((n, r) => n + r.cpu, 0)}m`, `${rows.reduce((n, r) => n + r.memory, 0)}Mi`] : []);
};

// HorizontalPodAutoscaler
interface Target { type: string; averageUtilization?: number; averageValue?: Value }
interface Metric { type: string; resource?: { name: string; target: Target } }
interface Rules { stabilizationWindowSeconds?: number; selectPolicy?: string; policies?: { type: string; value: number; periodSeconds: number }[] }
interface HpaSpec { scaleTargetRef: { apiVersion?: string; kind: string; name: string }; minReplicas?: number; maxReplicas: number; metrics?: Metric[]; behavior?: { scaleUp?: Rules; scaleDown?: Rules } }
interface HpaStatus { currentReplicas?: number; desiredReplicas?: number; lastScaleTime?: string; currentMetrics?: { type: string; resource: { name: string; current: { averageUtilization?: number; averageValue: string } } }[]; conditions?: Condition[] }
addKind('HorizontalPodAutoscaler', 'horizontalpodautoscalers', 'hpa', 'autoscaling', { version: 'v2' });
const RULES: Shape = { ...names('stabilizationWindowSeconds selectPolicy tolerance'), policies: names('type value periodSeconds') };
SHAPES.HorizontalPodAutoscaler = { ...TOP, spec: { ...names('minReplicas maxReplicas'), scaleTargetRef: names('apiVersion kind name'), metrics: { ...names('type pods object external containerResource'), resource: { name: null, target: names('type averageUtilization averageValue value') } }, behavior: { scaleUp: RULES, scaleDown: RULES } } };
const UP: Rules = { policies: [{ type: 'Pods', value: 4, periodSeconds: 15 }, { type: 'Percent', value: 100, periodSeconds: 15 }], selectPolicy: 'Max', stabilizationWindowSeconds: 0 }, DOWN: Rules = { policies: [{ type: 'Percent', value: 100, periodSeconds: 15 }], selectPolicy: 'Max', stabilizationWindowSeconds: 300 };
COMPLETE.HorizontalPodAutoscaler = (_, thing, faults) => {
  const spec = as<HpaSpec>(thing.spec);
  spec.minReplicas ??= 1;
  if (!spec.scaleTargetRef?.kind) faults.push('spec.scaleTargetRef.kind: Required value'); if (!spec.scaleTargetRef?.name) faults.push('spec.scaleTargetRef.name: Required value');
  if (spec.minReplicas < 1) faults.push(`spec.minReplicas: Invalid value: ${spec.minReplicas}: must be greater than or equal to 1`);
  if (!(spec.maxReplicas >= 1)) faults.push(`spec.maxReplicas: ${spec.maxReplicas === undefined ? 'Required value' : `Invalid value: ${spec.maxReplicas}: must be greater than 0`}`);
  else if (spec.maxReplicas < spec.minReplicas) faults.push(`spec.maxReplicas: Invalid value: ${spec.maxReplicas}: must be greater than or equal to \`minReplicas\``);
  spec.metrics ??= [{ type: 'Resource', resource: { name: 'cpu', target: { type: 'Utilization', averageUtilization: 80 } } }];
  spec.metrics.forEach((m, i) => {
    if (['Pods', 'Object', 'External', 'ContainerResource'].includes(m.type)) throw new Refused(`spec.metrics[${i}].type: ${m.type} の指標は、練習用の環境では使えません（Resource の cpu と memory が使えます）`);
    if (m.type !== 'Resource' || !m.resource) { faults.push(`spec.metrics[${i}]${m.type === 'Resource' ? '.resource: Required value: must populate information for the given metric source' : `.type: Unsupported value: "${m.type ?? ''}": supported values: "ContainerResource", "External", "Object", "Pods", "Resource"`}`); return; }
    const { target } = m.resource, at = `spec.metrics[${i}].resource.target`;
    if (!target?.type) faults.push(`${at}.type: Required value: must specify a metric target type`);
    else if (!['Utilization', 'AverageValue'].includes(target.type)) faults.push(`${at}.type: Invalid value: "${target.type}": must be either Utilization, Value, or AverageValue`);
    else if (target.type === 'Utilization' ? target.averageUtilization === undefined : target.averageValue === undefined) faults.push(`${at}.${target.type === 'Utilization' ? 'averageUtilization' : 'averageValue'}: Required value: must specify either a target utilization or a target average value`);
  });
  for (const [key, usual] of [['scaleUp', UP], ['scaleDown', DOWN]] as const) if (spec.behavior) { const own = spec.behavior[key]; if (own) without(own, 'tolerance', `spec.behavior.${key}`); spec.behavior[key] = { ...structuredClone(usual), ...own }; }
};
const targetOf = (k: Cluster, t: Thing) => { const { scaleTargetRef: ref } = as<HpaSpec>(t.spec); return ['Deployment', 'StatefulSet', 'ReplicaSet'].includes(ref.kind) ? find(k, ref.kind, ref.name, t.metadata.namespace) : undefined; };
const podsBehind = (k: Cluster, t: Thing) => all(k, 'Pod', t.metadata.namespace).filter(p => Object.entries(t.spec.selector.matchLabels ?? {}).every(([key, value]) => p.metadata.labels?.[key] === value) && !['Succeeded', 'Failed'].includes(p.status?.phase ?? '') && !p.metadata.deletionTimestamp);
const goal = (m: Metric) => { const { name, target } = m.resource!; return target.type === 'Utilization' ? target.averageUtilization! : name === 'cpu' ? cpuOf(target.averageValue) : memoryOf(target.averageValue); };
interface Found { metric: Metric; want?: number; now?: number; average?: number; error?: string }
// One metric over the pods: how many there should be for it to come to its goal.
function weigh(k: Cluster, metric: Metric, pods: Thing[], current: number): Found {
  const { name, target } = metric.resource!, what = name as 'cpu' | 'memory', share = target.type === 'Utilization', said = `failed to get ${name} ${share ? 'utilization' : 'usage'}: `;
  if (!measured(k)) return { metric, error: `${said}unable to get metrics for resource ${name}: unable to fetch metrics from resource metrics API: the server could not find the requested resource (get pods.metrics.k8s.io)` };
  const ready = pods.filter(p => isReady(p) && metered(k, p)), idle = pods.length - ready.length;
  if (!ready.length) return { metric, error: `${said}did not receive metrics for targeted pods (pods might be unready)` };
  if (share) for (const p of pods) for (const one of p.spec.containers) if ((one.resources?.requests?.[what] ?? one.resources?.limits?.[what]) === undefined) return { metric, error: `${said}missing request for ${name} in container ${one.name} of Pod ${p.metadata.name}` };
  const used = ready.reduce((n, p) => n + p.spec.containers.reduce((m, one) => m + usageOf(k, p, one)[what], 0), 0), base = share ? ready.reduce((n, p) => n + asks(p)[what], 0) : ready.length, now = share ? Math.floor(100 * used / base) : used / base, ratio = (share ? 100 * used / base : now) / goal(metric), average = used / ready.length;
  if (Math.abs(ratio - 1) <= 0.1) return { metric, want: current, now, average };
  if (!idle || ratio < 1) return { metric, want: Math.ceil(ratio * ready.length), now, average };
  // Those that are not ready yet are taken to use nothing, so that it does not run away upwards.
  const calmer = ratio * ready.length / pods.length;
  return { metric, want: calmer <= 1.1 ? current : Math.ceil(calmer * pods.length), now, average };
}
type Mark = { at: number; n: number };
function autoscale(k: Cluster, t: Thing) {
  const spec = as<HpaSpec>(t.spec), status = as<HpaStatus>(t.status), aside = t.aside ??= {}, from = 'horizontal-pod-autoscaler', target = targetOf(k, t), min = spec.minReplicas ?? 1;
  if (k.at < Number(aside.next ?? 0)) return;
  aside.next = k.at + 15_000;
  const warn = (reason: string, message: string) => tell(k, t, reason, message, from, 'Warning');
  if (!target) {
    const { kind, name } = spec.scaleTargetRef, known = /^(Deployment|StatefulSet|ReplicaSet)$/.test(kind), message = known ? `${kind.toLowerCase()}s.apps "${name}" not found` : `no matches for kind "${kind}" in group ""`;
    warn('FailedGetScale', message);
    setConditions(k, t, [{ type: 'AbleToScale', status: 'False', reason: 'FailedGetScale', message: `the HPA controller was unable to get the target's current scale: ${message}` }]);
    return;
  }
  const current = target.spec.replicas;
  status.currentReplicas = current;
  if (!current) { setConditions(k, t, [{ type: 'AbleToScale', status: 'True', reason: 'SucceededGetScale', message: "the HPA controller was able to get the target's current scale" }, { type: 'ScalingActive', status: 'False', reason: 'ScalingDisabled', message: 'scaling is disabled since the replica count of the target is zero' }]); status.desiredReplicas = 0; return; }
  const pods = podsBehind(k, target), found = spec.metrics!.map(m => weigh(k, m, pods, current)), good = found.filter(f => f.want !== undefined), wrong = found.filter(f => f.error);
  status.currentMetrics = good.map(({ metric, now, average }) => ({ type: 'Resource', resource: { name: metric.resource!.name, current: { ...(metric.resource!.target.type === 'Utilization' && { averageUtilization: now }), averageValue: metric.resource!.name === 'cpu' ? cpuText(Math.round(average!)) : String(Math.round(average! * 1048576)) } } }));
  for (const f of wrong) warn('FailedGetResourceMetric', f.error!);
  let desired = current, reason = '', able: Condition = { type: 'AbleToScale', status: 'True', reason: 'ReadyForNewScale', message: 'recommended size matches current size' }, limited: Condition = { type: 'ScalingLimited', status: 'False', reason: 'DesiredWithinRange', message: 'the desired count is within the acceptable range' };
  const top = good.reduce<Found | undefined>((a, b) => !a || b.want! > a.want! ? b : a, undefined);
  let active: Condition;
  if (!top || (wrong.length && top.want! < current)) {
    const first = `invalid metrics (${wrong.length} invalid out of ${found.length}), first error is: failed to get ${wrong[0].metric.resource!.name} resource metric value: ${wrong[0].error}`;
    warn('FailedComputeMetricsReplicas', first);
    active = { type: 'ScalingActive', status: 'False', reason: 'FailedGetResourceMetric', message: `the HPA was unable to compute the replica count: ${wrong[0].error}` };
    if (current >= min && current <= spec.maxReplicas) { setConditions(k, t, [{ ...able, reason: 'SucceededGetScale', message: "the HPA controller was able to get the target's current scale" }, active]); status.desiredReplicas = current; return; }
  } else {
    const share = top.metric.resource!.target.type === 'Utilization', called = `${top.metric.resource!.name} resource${share ? ' utilization (percentage of request)' : ''}`;
    active = { type: 'ScalingActive', status: 'True', reason: 'ValidMetricFound', message: `the HPA was able to successfully calculate a replica count from ${called}` };
    // What was thought of before counts for a while: the highest of it on the way down, the lowest on the way up.
    const marks = [...as<Mark[]>(aside.marks ?? []), { at: k.at, n: top.want! }], up = { ...UP, ...spec.behavior?.scaleUp }, down = { ...DOWN, ...spec.behavior?.scaleDown }, within = (s: number) => marks.filter(m => m.at > k.at - s * 1000 || m.at === k.at).map(m => m.n);
    aside.marks = as<Value>(marks.filter(m => m.at > k.at - 3_600_000).slice(-250));
    desired = top.want!;
    if (desired > current) desired = Math.max(current, Math.min(...within(up.stabilizationWindowSeconds ?? 0)));
    else if (desired < current) { const kept = Math.min(current, Math.max(...within(down.stabilizationWindowSeconds ?? 300))); if (kept !== desired) able = { type: 'AbleToScale', status: 'True', reason: 'ScaleDownStabilized', message: 'recent recommendations were higher than current one, applying the highest recent recommendation' }; desired = kept; }
    reason = desired > current ? `${called} above target` : 'All metrics below target';
    if (desired !== current) desired = pace(as<Mark[]>(aside.moves ?? []), k.at, current, desired, desired > current ? up : down);
  }
  if (desired > spec.maxReplicas) { desired = spec.maxReplicas; limited = { type: 'ScalingLimited', status: 'True', reason: 'TooManyReplicas', message: 'the desired replica count is more than the maximum replica count' }; if (current > spec.maxReplicas) reason = 'Current number of replicas above Spec.MaxReplicas'; }
  if (desired < min) { desired = min; limited = { type: 'ScalingLimited', status: 'True', reason: 'TooFewReplicas', message: 'the desired replica count is less than the minimum replica count' }; if (current < min) reason = 'Current number of replicas below Spec.MinReplicas'; }
  if (desired !== current) {
    target.spec.replicas = desired; status.lastScaleTime = iso(k.at);
    aside.moves = as<Value>([...as<Mark[]>(aside.moves ?? []).filter(m => m.at > k.at - 1_800_000), { at: k.at, n: desired - current }]);
    able = { type: 'AbleToScale', status: 'True', reason: 'SucceededRescale', message: `the HPA controller was able to update the target scale to ${desired}` };
    tell(k, t, 'SuccessfulRescale', `New size: ${desired}; reason: ${reason}`, from);
  }
  status.desiredReplicas = desired;
  setConditions(k, t, [able, active, limited]);
}
// How far it may go now by the policies of that direction.
function pace(moves: Mark[], at: number, current: number, desired: number, rules: Rules): number {
  if (rules.selectPolicy === 'Disabled') return current;
  const up = desired > current, ends = (rules.policies ?? []).map(p => { const done = moves.filter(m => m.at > at - p.periodSeconds * 1000 && (m.n > 0) === up).reduce((n, m) => n + m.n, 0), start = current - done; return p.type === 'Pods' ? start + (up ? p.value : -p.value) : up ? Math.ceil(start * (1 + p.value / 100)) : Math.floor(start * (1 - p.value / 100)); });
  if (!ends.length) return desired;
  const far = (rules.selectPolicy ?? 'Max') === 'Max';
  return up ? Math.max(current, Math.min(desired, far ? Math.max(...ends) : Math.min(...ends))) : Math.min(current, Math.max(desired, far ? Math.min(...ends) : Math.max(...ends)));
}
CONTROLLERS.push(k => { for (const t of all(k, 'HorizontalPodAutoscaler')) { t.status ??= {}; autoscale(k, t); } });
const facing = (t: Thing) => (as<HpaSpec>(t.spec).metrics ?? []).map(m => { const { name, target } = m.resource!, now = as<HpaStatus>(t.status).currentMetrics?.find(one => one.resource.name === name)?.resource.current; return { name, share: target.type === 'Utilization', now, goal: target.type === 'Utilization' ? `${target.averageUtilization}%` : String(target.averageValue) }; });
TABLES.HorizontalPodAutoscaler = { columns: [NAME, ['REFERENCE', t => { const { scaleTargetRef: ref } = as<HpaSpec>(t.spec); return `${ref.kind}/${ref.name}`; }], ['TARGETS', t => { const all_ = facing(t).map(f => `${f.name}: ${!f.now ? '<unknown>' : f.share ? `${f.now.averageUtilization}%` : f.now.averageValue}/${f.goal}`); return all_.length > 2 ? `${all_.slice(0, 2).join(', ')} + ${all_.length - 2} more...` : all_.join(', ') || '<none>'; }], ['MINPODS', t => String(as<HpaSpec>(t.spec).minReplicas)], ['MAXPODS', t => String(as<HpaSpec>(t.spec).maxReplicas)], ['REPLICAS', t => String(as<HpaStatus>(t.status).currentReplicas ?? 0)], AGE] };
REPORTS.HorizontalPodAutoscaler = (k, t) => {
  const spec = as<HpaSpec>(t.spec), s = as<HpaStatus>(t.status), w = 55, rows = facing(t), rules = (title: string, r: Rules | undefined) => r ? `  ${title}:\n    Stabilization Window: ${r.stabilizationWindowSeconds ?? 0} seconds\n    Select Policy: ${r.selectPolicy ?? 'Max'}\n    Policies:\n${(r.policies ?? []).map(p => `      - Type: ${p.type}  Value: ${p.value}  Period: ${p.periodSeconds} seconds\n`).join('')}` : '';
  return field('Name', t.metadata.name, w) + field('Namespace', t.metadata.namespace!, w) + field('Labels', lines(t.metadata.labels, w), w) + field('Annotations', notes(t, w), w) + field('CreationTimestamp', when(Date.parse(t.metadata.creationTimestamp)), w) + field('Reference', `${spec.scaleTargetRef.kind}/${spec.scaleTargetRef.name}`, w) + field('Metrics', '( current / target )', w)
    + rows.map(f => field(`  resource ${f.name} on pods${f.share ? '  (as a percentage of request)' : ''}`, `${f.now ? f.share ? `${f.now.averageUtilization}% (${f.now.averageValue})` : f.now.averageValue : '<unknown>'} / ${f.goal}`, w)).join('') + field('Min replicas', String(spec.minReplicas), w) + field('Max replicas', String(spec.maxReplicas), w) + (spec.behavior ? `Behavior:\n${rules('Scale Up', spec.behavior.scaleUp)}${rules('Scale Down', spec.behavior.scaleDown)}` : '') + field(`${spec.scaleTargetRef.kind} pods`, `${s.currentReplicas ?? 0} current / ${s.desiredReplicas ?? 0} desired`, w)
    + (s.conditions?.length ? `Conditions:\n${plainTable([['Type', 'Status', 'Reason', 'Message'], ['----', '------', '------', '-------'], ...s.conditions.map(one => [one.type, one.status, one.reason ?? '', one.message ?? ''])])}` : '') + eventsOf(k, t);
};
COMMANDS.autoscale = async c => {
  const min = c.flag('min'), max = Number(c.flag('max') ?? 0), old = c.flag('cpu-percent'), metrics: Obj[] = [];
  if (!c.words.length && !c.flags.filename) throw new Refused("error: must specify the resource to autoscale (deployment/web, など)");
  if (max < 1) throw new Refused(`error: --max=MAXPODS is required and must be at least 1, max: ${c.flag('max') ?? -1}`);
  if (min !== undefined && Number(min) > max) throw new Refused(`error: --max=MAXPODS must be larger or equal to --min=MINPODS, max: ${max}, min: ${min}`);
  if (old && c.flag('cpu')) throw new Refused('error: --cpu-percent and --cpu are mutually exclusive');
  if (old) c.ctx.err("Flag --cpu-percent has been deprecated, Use --cpu with percentage or resource quantity format (e.g., '70%' for utilization or '500m' for milliCPU).\n");
  const add = (name: 'cpu' | 'memory', text: string) => { const share = /^(\d+)%$/.exec(text); if (!share && !/^\d+(\.\d+)?(m|[KMG]i?)?$/.test(text)) throw new Refused(`error: invalid resource ${name} value: ${text}`); metrics.push({ resource: { name, target: share ? { averageUtilization: Number(share[1]), type: 'Utilization' } : { averageValue: /^\d+$/.test(text) ? `${text}${name === 'cpu' ? 'm' : 'Mi'}` : text, type: 'AverageValue' } }, type: 'Resource' }); };
  if (old) add('cpu', `${old}%`); if (c.flag('cpu')) add('cpu', c.flag('cpu')!); if (c.flag('memory')) add('memory', c.flag('memory')!);
  for (const { kind, things } of await named(c, c.words)) for (const t of things) {
    if (!['Deployment', 'StatefulSet', 'ReplicaSet'].includes(kind.kind)) throw new Refused(`error: cannot autoscale a ${refOf(t).split('/')[0]}: not a scalable resource`);
    make(c, { apiVersion: 'autoscaling/v2', kind: 'HorizontalPodAutoscaler', metadata: { name: c.flag('name') ?? t.metadata.name }, spec: { maxReplicas: max, ...(metrics.length && { metrics }), ...(min !== undefined && { minReplicas: Number(min) }), scaleTargetRef: { apiVersion: t.apiVersion, kind: t.kind, name: t.metadata.name } } }, 'autoscaled');
  }
};

// LimitRange: what a container gets when it says nothing, and how little or much it may ask for
type Sizes = Record<string, Value>;
interface Limit { type: string; max?: Sizes; min?: Sizes; default?: Sizes; defaultRequest?: Sizes; maxLimitRequestRatio?: Sizes }
addKind('LimitRange', 'limitranges', 'limits', '');
SHAPES.LimitRange = { ...TOP, spec: { limits: names('type max min default defaultRequest maxLimitRequestRatio') } };
const size = (what: string, value: Value | undefined) => what === 'cpu' ? cpuOf(value) : memoryOf(value);
COMPLETE.LimitRange = (_, thing, faults) => {
  const { limits } = as<{ limits?: Limit[] }>(thing.spec);
  if (!limits?.length) { faults.push('spec.limits: Required value'); return; }
  limits.forEach((l, i) => {
    if (!['Container', 'Pod', 'PersistentVolumeClaim'].includes(l.type)) faults.push(`spec.limits[${i}].type: Unsupported value: "${l.type ?? ''}": supported values: "Container", "PersistentVolumeClaim", "Pod"`);
    if (l.type === 'Pod' && (l.default || l.defaultRequest)) faults.push(`spec.limits[${i}].default${l.default ? '' : 'Request'}: Forbidden: may not be specified when \`type\` is 'Pod'`);
    if (l.type === 'Container') { const lim = { ...l.max, ...l.default }, req = { ...l.min, ...lim, ...l.defaultRequest }; if (Object.keys(lim).length) l.default = lim; if (Object.keys(req).length) l.defaultRequest = req; }
    for (const what of Object.keys({ ...l.min, ...l.max, ...l.default })) {
      const [lo, hi, d, r] = [l.min?.[what], l.max?.[what], l.default?.[what], l.defaultRequest?.[what]], over = (a: Value | undefined, b: Value | undefined) => a !== undefined && b !== undefined && size(what, a) > size(what, b);
      if (over(lo, hi)) faults.push(`spec.limits[${i}].min[${what}]: Invalid value: "${lo}": min value ${lo} is greater than max value ${hi}`);
      if (over(r, d)) faults.push(`spec.limits[${i}].defaultRequest[${what}]: Invalid value: "${r}": default request value ${r} is greater than default limit value ${d}`);
      if (over(d, hi)) faults.push(`spec.limits[${i}].default[${what}]: Invalid value: "${d}": default value ${d} is greater than max value ${hi}`);
      if (over(lo, d)) faults.push(`spec.limits[${i}].default[${what}]: Invalid value: "${d}": min value ${lo} is greater than default value ${d}`);
    }
  });
};
TABLES.LimitRange = { columns: [NAME, ['CREATED AT', t => t.metadata.creationTimestamp]] };
REPORTS.LimitRange = (_, t) => { const rows = as<{ limits: Limit[] }>(t.spec).limits.flatMap(l => [...new Set([l.max, l.min, l.default, l.defaultRequest, l.maxLimitRequestRatio].flatMap(m => Object.keys(m ?? {})))].sort().map(what => [l.type, what, ...[l.min, l.max, l.defaultRequest, l.default, l.maxLimitRequestRatio].map(m => String(m?.[what] ?? '-'))])); return field('Name', t.metadata.name, 12) + field('Namespace', t.metadata.namespace!, 12) + plainTable([['Type', 'Resource', 'Min', 'Max', 'Default Request', 'Default Limit', 'Max Limit/Request Ratio'], ['----', '--------', '---', '---', '---------------', '-------------', '-----------------------'], ...rows], ''); };
function bound(k: Cluster, pod: Thing): string | null {
  const ranges = all(k, 'LimitRange', pod.metadata.namespace).flatMap(t => as<{ limits: Limit[] }>(t.spec).limits), wrong: string[] = [], set: string[] = [], { spec } = pod;
  if (!ranges.length) return null;
  for (const l of ranges) if (l.type === 'Container') for (const one of [...spec.initContainers ?? [], ...spec.containers]) {
    const r = one.resources ??= {}, filled = { request: [] as string[], limit: [] as string[] };
    for (const [what, value] of Object.entries(l.default ?? {})) if (r.limits?.[what] === undefined) { (r.limits ??= {})[what] = value; filled.limit.push(what); }
    for (const [what, value] of Object.entries(l.defaultRequest ?? {})) if (r.requests?.[what] === undefined) { (r.requests ??= {})[what] = r.limits?.[what] !== undefined && !filled.limit.includes(what) ? r.limits[what] : value; filled.request.push(what); }
    for (const which of ['request', 'limit'] as const) if (filled[which].length) set.push(`${filled[which].sort().join(', ')} ${which} for container ${one.name}`);
  }
  if (set.length) pod.metadata.annotations = { ...pod.metadata.annotations, 'kubernetes.io/limit-ranger': `LimitRanger plugin set: ${set.join('; ')}` };
  const check = (l: Limit, ask: (which: 'requests' | 'limits', what: string) => number | undefined) => {
    const say = (what: string, n: number) => what === 'cpu' ? cpuText(n) : memoryText(n);
    for (const [what, value] of Object.entries(l.min ?? {})) { const r = ask('requests', what), m = ask('limits', what); if (r === undefined) wrong.push(`minimum ${what} usage per ${l.type} is ${value}.  No request is specified`); else if (r < size(what, value)) wrong.push(`minimum ${what} usage per ${l.type} is ${value}, but request is ${say(what, r)}`); else if (m !== undefined && m < size(what, value)) wrong.push(`minimum ${what} usage per ${l.type} is ${value}, but limit is ${say(what, m)}`); }
    for (const [what, value] of Object.entries(l.max ?? {})) { const r = ask('requests', what), m = ask('limits', what); if (m === undefined) wrong.push(`maximum ${what} usage per ${l.type} is ${value}.  No limit is specified`); else if (m > size(what, value)) wrong.push(`maximum ${what} usage per ${l.type} is ${value}, but limit is ${say(what, m)}`); else if (r !== undefined && r > size(what, value)) wrong.push(`maximum ${what} usage per ${l.type} is ${value}, but request is ${say(what, r)}`); }
    for (const [what, value] of Object.entries(l.maxLimitRequestRatio ?? {})) { const r = ask('requests', what), m = ask('limits', what); if (r && m && m / r > Number(value)) wrong.push(`${what} max limit to request ratio per ${l.type} is ${value}, but provided ratio is ${(m / r).toFixed(6)}`); }
  };
  for (const l of ranges) {
    if (l.type === 'Container') for (const one of spec.containers) check(l, (which, what) => { const value = one.resources?.[which]?.[what]; return value === undefined ? undefined : size(what, value); });
    if (l.type === 'Pod') check(l, (which, what) => { const list = spec.containers.map(one => one.resources?.[which]?.[what]); return list.some(v => v !== undefined) ? list.reduce((n: number, v) => n + size(what, v), 0) : undefined; });
  }
  if (wrong.length) return `pods "${pod.metadata.name}" is forbidden: ${wrong.length > 1 ? `[${wrong.join(', ')}]` : wrong[0]}`;
  // What was filled in is looked at once more, with what the pod said itself: a request above the usual limit.
  const faults = (['initContainers', 'containers'] as const).flatMap(list => (spec[list] ?? []).flatMap((one, i) => (['cpu', 'memory'] as const).flatMap(what => { const ask = one.resources?.requests?.[what], most = one.resources?.limits?.[what]; return ask !== undefined && most !== undefined && size(what, ask) > size(what, most) ? [`spec.${list}[${i}].resources.requests: Invalid value: "${String(ask)}": must be less than or equal to ${what} limit of ${String(most)}`] : []; })));
  return faults.length ? `Pod "${pod.metadata.name}" is invalid: ${faults.length > 1 ? `[${faults.join(', ')}]` : faults[0]}` : null;
}

// ResourceQuota: how much a namespace may have in all
addKind('ResourceQuota', 'resourcequotas', 'quota', '');
SHAPES.ResourceQuota = { ...TOP, spec: { hard: null, scopes: null, scopeSelector: null } };
const COUNTED: Record<string, string> = { pods: 'Pod', services: 'Service', configmaps: 'ConfigMap', secrets: 'Secret', persistentvolumeclaims: 'PersistentVolumeClaim' };
const hardOf = (t: Thing) => as<{ hard: Sizes }>(t.spec).hard;
COMPLETE.ResourceQuota = (_, thing, faults) => {
  without(thing.spec, 'scopes scopeSelector');
  const hard = hardOf(thing) ?? {};
  as<{ hard: Sizes }>(thing.spec).hard = hard;
  for (const key of Object.keys(hard)) if (!(key in COUNTED) && !/^((requests|limits)\.)?(cpu|memory)$|^requests\.storage$|^services\.(nodeports|loadbalancers)$|^count\/[a-z]+(\.[a-z0-9.]+)?$/.test(key)) faults.push(`spec.hard[${key}]: Invalid value: "${key}": must be a standard resource for quota`);
};
// What an object takes of each thing a quota may count.
function charge(t: Thing, hard: Sizes): Record<string, number> {
  const out: Record<string, number> = {}, kind = kindOf(t) as Kind | undefined, over = t.kind === 'Pod' && ['Succeeded', 'Failed'].includes(t.status?.phase ?? '');
  for (const key of Object.keys(hard)) {
    let n = 0;
    if (COUNTED[key] === t.kind || key === `count/${kind?.plural}${kind?.group ? `.${kind.group}` : ''}`) n = over && key === 'pods' ? 0 : 1;
    else if (t.kind === 'Service' && key === 'services.nodeports') n = t.spec.ports?.filter(p => p.nodePort).length ?? 0;
    else if (t.kind === 'Service' && key === 'services.loadbalancers') n = t.spec.type === 'LoadBalancer' ? 1 : 0;
    else if (t.kind === 'PersistentVolumeClaim' && key === 'requests.storage') n = memoryOf(as<{ resources?: { requests?: Sizes } }>(t.spec).resources?.requests?.storage);
    else if (t.kind === 'Pod' && !over && /(cpu|memory)$/.test(key)) { const what = /cpu$/.test(key) ? 'cpu' : 'memory'; n = key.startsWith('limits.') ? t.spec.containers.reduce((m, one) => m + size(what, one.resources?.limits?.[what]), 0) : asks(t)[what]; }
    out[key] = n;
  }
  return out;
}
const value = (key: string, n: number) => /cpu$/.test(key) ? cpuText(n) : /memory$|storage$/.test(key) ? memoryText(n) : String(n), sizeIn = (key: string, v: Value) => /cpu$/.test(key) ? cpuOf(v) : /memory$|storage$/.test(key) ? memoryOf(v) : Number(v);
const usedOf = (k: Cluster, quota: Thing, but?: Thing) => { const hard = hardOf(quota), sum = Object.fromEntries(Object.keys(hard).map(key => [key, 0])); for (const t of k.things) if (t !== but && t.metadata.namespace === quota.metadata.namespace) for (const [key, n] of Object.entries(charge(t, hard))) sum[key] += n; return sum; };
function exceeded(k: Cluster, t: Thing): string | null {
  const kind = kindOf(t), what = `${kind.plural}${kind.group ? `.${kind.group}` : ''} "${t.metadata.name}" is forbidden: `;
  for (const quota of all(k, 'ResourceQuota', t.metadata.namespace)) {
    const hard = hardOf(quota), keys = Object.keys(hard).sort(), need = charge(t, hard);
    if (t.kind === 'Pod') {
      const lack = keys.flatMap(key => { const m = /^(?:(requests|limits)\.)?(cpu|memory)$/.exec(key); if (!m) return []; const which = (m[1] ?? 'requests') as 'requests' | 'limits', bare = t.spec.containers.filter(one => (one.resources?.[which]?.[m[2]] ?? (which === 'requests' ? one.resources?.limits?.[m[2]] : undefined)) === undefined).map(one => one.name); return bare.length ? [`${key} for: ${bare.join(',')}`] : []; });
      if (lack.length) return `${what}failed quota: ${quota.metadata.name}: must specify ${lack.join('; ')}`;
    }
    const used = usedOf(k, quota, t), over = keys.filter(key => need[key] && used[key] + need[key] > sizeIn(key, hard[key]));
    if (over.length) return `${what}exceeded quota: ${quota.metadata.name}, requested: ${over.map(key => `${key}=${value(key, need[key])}`).join(',')}, used: ${over.map(key => `${key}=${value(key, used[key])}`).join(',')}, limited: ${over.map(key => `${key}=${String(hard[key])}`).join(',')}`;
  }
  return null;
}
REFUSALS.push(bound, exceeded);
ADMISSION.push((k, thing, had) => { if (had || !thing.metadata.namespace) return; const why = (thing.kind === 'Pod' ? bound(k, thing) : null) ?? exceeded(k, thing); if (why) throw new Refused(why.startsWith('Pod "') ? `The ${why}` : `Error from server (Forbidden): ${why}`); });
CONTROLLERS.push(k => { for (const quota of all(k, 'ResourceQuota')) quota.status = { hard: { ...hardOf(quota) }, used: Object.fromEntries(Object.entries(usedOf(k, quota)).map(([key, n]) => [key, value(key, n)])) } as unknown as Thing['status']; });
const usedText = (t: Thing, key: string) => String(as<{ used?: Sizes }>(t.status).used?.[key] ?? 0), some = (limits: boolean): Column => [limits ? 'LIMIT' : 'REQUEST', t => Object.keys(hardOf(t)).filter(key => key.startsWith('limits.') === limits).sort().map(key => `${key}: ${usedText(t, key)}/${String(hardOf(t)[key])}`).join(', ')];
TABLES.ResourceQuota = { columns: [NAME, some(false), some(true), AGE] };
REPORTS.ResourceQuota = (_, t) => { const keys = Object.keys(hardOf(t)).sort(), wide = Math.max(8, ...keys.map(key => key.length)) + 2; return field('Name', t.metadata.name, Math.max(wide, 13)) + field('Namespace', t.metadata.namespace!, Math.max(wide, 13)) + plainTable([['Resource', 'Used', 'Hard'], ['--------', '----', '----'], ...keys.map(key => [key, usedText(t, key), String(hardOf(t)[key])])], ''); };
CREATE.quota = CREATE.resourcequota = (c, [name]) => { if (c.flag('scopes')) throw new Refused('--scopes: 練習用の環境では使えません'); make(c, { apiVersion: 'v1', kind: 'ResourceQuota', metadata: { name }, spec: { hard: Object.fromEntries(Object.entries(pairs(c.flags.hard)).map(([key, one]) => [key, one])) } }); };

// kubectl set resources, set env
// Where a variable comes from, as `set env --list` says it.
const sourceOf = (from: NonNullable<NonNullable<Container['env']>[number]['valueFrom']>) => from.configMapKeyRef ? `configmap ${from.configMapKeyRef.name}, key ${from.configMapKeyRef.key}` : from.secretKeyRef ? `secret ${from.secretKeyRef.name}, key ${from.secretKeyRef.key}` : from.fieldRef ? `field path ${from.fieldRef.fieldPath}` : `resource field ${from.resourceFieldRef?.containerName ? `${from.resourceFieldRef.containerName}/` : ''}${from.resourceFieldRef?.resource ?? ''}`;
const setImage = COMMANDS.set;
COMMANDS.set = async c => {
  const [what, ...words] = c.words;
  if (what === 'selector') {
    const list = readSelector(words.at(-1) ?? '', 'error: '), odd = list.find(one => one.operator !== '=');
    if (words.length < 2 && !c.flags.filename) throw new Refused('error: one or more resources must be specified as <resource> <name> or <resource>/<name>');
    if (odd) throw new Refused(`error: match expression ${JSON.stringify(asSelector([odd]).matchExpressions)} not supported on this object`);
    for (const { kind, things } of await named(c, words.slice(0, -1), { every: true })) for (const t of things) { if (kind.kind !== 'Service') throw new Refused('error: setting a selector is only supported for Services'); change(c, t, next => { as<Obj>(next.spec).selector = Object.fromEntries(list.map(one => [one.key, one.values[0]])); }, 'selector updated'); }
    return;
  }
  if (what === 'serviceaccount' || what === 'sa') {
    const name = words.at(-1);
    if (!name || (words.length < 2 && !c.flags.filename)) throw new Refused('error: serviceaccount is required');
    for (const { things } of await named(c, words.slice(0, -1), { every: true })) for (const t of things) change(c, t, next => { const spec = templateOf(next)?.spec; if (!spec?.containers) throw new Refused(`error: ${refOf(t)} にはコンテナがありません`); Object.assign(spec, { serviceAccount: name, serviceAccountName: name }); }, 'serviceaccount updated');
    return;
  }
  if (what !== 'resources' && what !== 'env') { await setImage(c); return; }
  const from = words.findIndex((word, i) => /=/.test(word) || (i > 0 && /[^/]-$/.test(word))), changes = what === 'env' && from >= 0 ? words.slice(from) : [], only = c.flag('container');
  if (what === 'resources' && !c.flags.requests && !c.flags.limits) throw new Refused('error: you must specify an update to requests or limits (in the form of --requests/--limits)');
  if (what === 'env' && !changes.length && !c.on('list') && !c.flag('from')) throw new Refused('error: at least one environment variable must be provided');
  for (const { things } of await named(c, from >= 0 && what === 'env' ? words.slice(0, from) : words, { every: true })) for (const t of things) {
    const boxesIn = (one: Thing): Container[] => [...templateOf(one)?.spec?.containers ?? [], ...templateOf(one)?.spec?.initContainers ?? []].filter(box => !only || only === '*' || box.name === only), boxes = boxesIn(t);
    if (!templateOf(t)?.spec?.containers) throw new Refused(`error: ${refOf(t)} にはコンテナがありません`);
    if (!boxes.length && what === 'env') { c.ctx.err(`warning: ${t.kind}/${t.metadata.name} does not have any containers matching ${JSON.stringify(only)}\n`); continue; }
    if (!boxes.length) throw new Refused(`error: unable to find container named ${only}`);
    if (c.on('list')) { c.ctx.out(boxes.map(one => `# ${kindOf(t).plural} ${t.metadata.name}, container ${one.name}\n${(one.env ?? []).map(e => e.valueFrom ? `# ${e.name} from ${sourceOf(e.valueFrom)}\n` : `${e.name}=${e.value ?? ''}\n`).join('')}`).join('')); continue; }
    change(c, t, next => { for (const one of boxesIn(next)) {
      if (what === 'resources') for (const which of ['requests', 'limits'] as const) if (c.flags[which]) one.resources = { ...one.resources, [which]: { ...one.resources?.[which], ...pairs(c.flags[which]) } };
      for (const change of changes) { const i = change.indexOf('='), key = i < 0 ? change.slice(0, -1) : (c.flag('prefix') ?? '') + change.slice(0, i), list = (one.env ?? []).filter(e => i >= 0 || e.name !== key), had = list.find(e => e.name === key); if (i >= 0) { if (had) { had.value = change.slice(i + 1); delete had.valueFrom; } else list.push({ name: key, value: change.slice(i + 1) }); } if (list.length) one.env = list; else delete one.env; }
      if (what === 'env' && c.flag('from')) { const [type, id] = c.flag('from')!.split('/'), kind = kindFor(type), source = find(c.k, kind.kind, id, c.ns); if (!source) throw new Refused(`Error from server (NotFound): ${kind.plural} "${id}" not found`); const keys = c.flags.keys?.flatMap(text => text.split(',')); for (const key of Object.keys(source.data ?? {})) { if (keys && !keys.includes(key)) continue; const name = (c.flag('prefix') ?? '') + key.toUpperCase().replace(/[^A-Z0-9_]/g, '_'); one.env = [...(one.env ?? []).filter(e => e.name !== name), { name, valueFrom: { [kind.kind === 'Secret' ? 'secretKeyRef' : 'configMapKeyRef']: { key, name: id } } }]; } }
    } }, what === 'env' ? 'env updated' : 'resource requirements updated');
  }
};


