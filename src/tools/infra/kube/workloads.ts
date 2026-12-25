// The controllers beside the Deployment: Job and CronJob, DaemonSet, StatefulSet, what `kubectl create` and `kubectl rollout` do with them, and the pods that
// have to leave a node with a NoExecute taint. How pods run at all is the kubelet's (./cluster.ts, ./probes.ts), where they may stand ./scheduling.ts's.
import { add, addKind, admitted, alive, all, available, CONTROLLERS, cpuOf, drop, find, hashOf, iso, isReady, KINDS, memoryOf, own, owned, remove, setConditions, share, step, suffix, tell, tolerates, type Cluster, type Condition, type Selector, type Spec, type Taint, type Thing } from './cluster.ts';
import { complete, COMPLETE, completePod, names, POD, PODS, Refused, SHAPES, TEMPLATE, TOP, META, WARNED, type Shape } from './manifest.ts';
import { AGE, age, eventsOf, field, lines, listOf, NAME, notes, refOf, REPORTS, TABLES, templateText, when, type Column } from './print.ts';
import { CREATE, make, ROLLOUTS, seconds, until, VALUED, type Call } from './kubectl.ts';
import type { Obj, Value } from './yaml.ts';

type Template = Spec['template'];
export interface JobSpec { completions?: number; parallelism?: number; backoffLimit?: number; activeDeadlineSeconds?: number; ttlSecondsAfterFinished?: number; suspend?: boolean; completionMode?: string; selector?: { matchLabels: Record<string, string> }; template: Template }
interface JobStatus { active?: number; ready?: number; succeeded?: number; failed?: number; startTime?: string; completionTime?: string; completedIndexes?: string; conditions?: Condition[] }
export interface CronSpec { schedule: string; timeZone?: string; suspend?: boolean; concurrencyPolicy?: string; startingDeadlineSeconds?: number; successfulJobsHistoryLimit?: number; failedJobsHistoryLimit?: number; jobTemplate: { metadata?: { labels?: Record<string, string>; annotations?: Record<string, string> }; spec: JobSpec } }
interface CronStatus { active?: { kind: string; name: string; namespace?: string }[]; lastScheduleTime?: string; lastSuccessfulTime?: string }
interface Update { type: string; rollingUpdate?: { maxUnavailable?: number | string; maxSurge?: number | string; partition?: number } }
interface DaemonStatus { desiredNumberScheduled: number; currentNumberScheduled: number; numberReady: number; updatedNumberScheduled: number; numberAvailable: number; numberUnavailable: number; numberMisscheduled: number }
export interface SetSpec { serviceName?: string; podManagementPolicy?: string; updateStrategy: Update; volumeClaimTemplates?: { metadata: { name: string; labels?: Record<string, string>; annotations?: Record<string, string> }; spec: Obj; apiVersion?: string; kind?: string }[]; replicas: number; selector: Selector; template: Template; revisionHistoryLimit?: number; minReadySeconds?: number }
interface SetStatus { replicas: number; readyReplicas: number; availableReplicas: number; currentReplicas: number; updatedReplicas: number; currentRevision: string; updateRevision: string }
const as = <T>(value: unknown) => value as T;

addKind('Job', 'jobs', '', 'batch'); addKind('CronJob', 'cronjobs', 'cj', 'batch');
addKind('DaemonSet', 'daemonsets', 'ds', 'apps'); addKind('StatefulSet', 'statefulsets', 'sts', 'apps'); addKind('ControllerRevision', 'controllerrevisions', '', 'apps');

// What the server knows
const SELECTOR = names('matchLabels matchExpressions'), LATER = 'podFailurePolicy successPolicy backoffLimitPerIndex maxFailedIndexes podReplacementPolicy managedBy manualSelector';
const JOB: Shape = { ...names(`completions parallelism backoffLimit activeDeadlineSeconds ttlSecondsAfterFinished suspend completionMode ${LATER}`), selector: SELECTOR, template: TEMPLATE };
SHAPES.Job = { ...TOP, spec: JOB };
SHAPES.CronJob = { ...TOP, spec: { ...names('schedule timeZone suspend concurrencyPolicy startingDeadlineSeconds successfulJobsHistoryLimit failedJobsHistoryLimit'), jobTemplate: { metadata: META, spec: JOB } } };
const STRATEGY: Shape = { type: null, rollingUpdate: names('maxUnavailable maxSurge partition') };
SHAPES.DaemonSet = { ...TOP, spec: { ...names('minReadySeconds revisionHistoryLimit'), selector: SELECTOR, template: TEMPLATE, updateStrategy: STRATEGY } };
SHAPES.StatefulSet = { ...TOP, spec: { ...names('replicas serviceName podManagementPolicy revisionHistoryLimit minReadySeconds volumeClaimTemplates persistentVolumeClaimRetentionPolicy ordinals'), selector: SELECTOR, template: TEMPLATE, updateStrategy: STRATEGY } };
SHAPES.ControllerRevision = { ...TOP, data: null, revision: null };
// A field that Kubernetes has and this cluster does not is said so, rather than passed over.
export const without = (spec: object, fields: string, path = 'spec') => { for (const name of fields.split(' ')) if (as<Obj>(spec)[name] !== undefined) throw new Refused(`${path}.${name}: このフィールドは、練習用の環境では使えません`); };
const oneOf = (value: string | undefined, list: string[], path: string, faults: string[]) => { if (value !== undefined && !list.includes(value)) faults.push(`${path}: Unsupported value: "${value}": supported values: ${[...list].sort().map(one => `"${one}"`).join(', ')}`); };
const atLeast = (spec: object, fields: string, path: string, faults: string[]) => { for (const name of fields.split(' ')) { const value = as<Obj>(spec)[name]; if (typeof value === 'number' && value < 0) faults.push(`${path}.${name}: Invalid value: ${value}: must be greater than or equal to 0`); } };

// Probes, limits and the policies of single containers, in every pod and template
const PROBE: Shape = { ...names('initialDelaySeconds periodSeconds timeoutSeconds successThreshold failureThreshold terminationGracePeriodSeconds grpc'), httpGet: names('path port scheme host httpHeaders'), exec: names('command'), tcpSocket: names('port host') };
Object.assign(POD.containers!, { livenessProbe: PROBE, readinessProbe: PROBE, startupProbe: PROBE });
const USUAL = { initialDelaySeconds: 0, timeoutSeconds: 1, periodSeconds: 10, successThreshold: 1, failureThreshold: 3 } as const;
PODS.push((spec, path, faults) => {
  if (!['Always', 'OnFailure', 'Never'].includes(spec.restartPolicy ?? '')) faults.push(`${path}.restartPolicy: Unsupported value: "${spec.restartPolicy}": supported values: "Always", "OnFailure", "Never"`);
  for (const list of ['initContainers', 'containers'] as const) spec[list]?.forEach((c, i) => {
    const at = `${path}.${list}[${i}]`, side = list === 'initContainers' && c.restartPolicy === 'Always';
    if (c.restartPolicy !== undefined && !side) throw new Refused(`${at}.restartPolicy: コンテナごとの restartPolicy は、練習用の環境では initContainers の Always（サイドカー）だけが使えます`);
    for (const which of ['livenessProbe', 'readinessProbe', 'startupProbe'] as const) {
      const p = c[which], here = `${at}.${which}`;
      if (!p) continue;
      if (list === 'initContainers' && !side) faults.push(`${here}: Forbidden: may not be set for init containers without restartPolicy=Always`);
      without(p, 'grpc terminationGracePeriodSeconds', here);
      const ways = [p.httpGet, p.exec, p.tcpSocket].filter(Boolean).length;
      if (!ways) faults.push(`${here}: Required value: must specify a handler type`);
      if (ways > 1) faults.push(`${here}.tcpSocket: Forbidden: may not specify more than 1 handler type`);
      if (p.httpGet) { p.httpGet.path ??= '/'; p.httpGet.scheme ??= 'HTTP'; if (p.httpGet.port === undefined) faults.push(`${here}.httpGet.port: Required value`); if (p.httpGet.scheme === 'HTTPS') throw new Refused(`${here}.httpGet.scheme: HTTPS のプローブは、練習用の環境では使えません`); without(p.httpGet, 'host httpHeaders', `${here}.httpGet`); }
      if (p.exec && !p.exec.command?.length) faults.push(`${here}.exec.command: Required value`);
      if (p.tcpSocket && p.tcpSocket.port === undefined) faults.push(`${here}.tcpSocket.port: Required value`);
      for (const [key, value] of Object.entries(USUAL)) as<Record<string, number>>(p)[key] ??= value;
      if (which !== 'readinessProbe' && p.successThreshold !== 1) faults.push(`${here}.successThreshold: Invalid value: ${p.successThreshold}: must be 1`);
      atLeast(p, 'initialDelaySeconds timeoutSeconds periodSeconds failureThreshold', here, faults);
    }
    for (const which of ['requests', 'limits'] as const) for (const [what, value] of Object.entries(c.resources?.[which] ?? {})) {
      if (!/^[+-]?(\d+(\.\d*)?|\.\d+)([KMGTPE]i|[numkMGTPE]|[eE][+-]?\d+)?$/.test(String(value))) throw new Refused(`Error from server (BadRequest): unable to parse quantity's suffix (${at}.resources.${which}.${what}: "${String(value)}")`);
      if (!/^(cpu|memory|ephemeral-storage|hugepages-\w+)$/.test(what) && !what.includes('/')) faults.push(`${at}.resources.${which}[${what}]: Invalid value: "${what}": must be a standard resource type or fully qualified`);
    }
    for (const which of ['limits', 'requests'] as const) { const much = c.resources?.[which]?.memory; if (typeof much === 'string' && /m$/.test(much)) WARNED.push(`${at}.resources.${which}[memory]: fractional byte value "${much}" is invalid, must be an integer`); }
    for (const what of ['cpu', 'memory'] as const) { const ask = c.resources?.requests?.[what], most = c.resources?.limits?.[what], size = what === 'cpu' ? cpuOf : memoryOf; if (ask !== undefined && most !== undefined && size(ask) > size(most)) faults.push(`${at}.resources.requests: Invalid value: "${String(ask)}": must be less than or equal to ${what} limit of ${String(most)}`); }
  });
});

function completeJob(spec: JobSpec, path: string, faults: string[]) {
  without(spec, LATER, path);
  atLeast(spec, 'completions parallelism backoffLimit activeDeadlineSeconds ttlSecondsAfterFinished', path, faults);
  const said = spec.template?.spec?.restartPolicy;
  completePod(spec.template?.spec, `${path}.template.spec`, faults);
  if (said === undefined || said === 'Always') { if (spec.template?.spec) faults.push(`${path}.template.spec.restartPolicy: Required value: valid values: "OnFailure", "Never"`); }
  spec.parallelism ??= 1; if (spec.completions === undefined && spec.parallelism === 1) spec.completions = 1;
  spec.backoffLimit ??= 6; spec.completionMode ??= 'NonIndexed'; spec.suspend ??= false;
  oneOf(spec.completionMode, ['Indexed', 'NonIndexed'], `${path}.completionMode`, faults);
  if (spec.completionMode === 'Indexed' && spec.completions === undefined) faults.push(`${path}.completions: Required value: when completion mode is Indexed`);
}
const OWNED = ['batch.kubernetes.io/controller-uid', 'batch.kubernetes.io/job-name', 'controller-uid', 'job-name'];
COMPLETE.Job = (_, thing, faults, had) => {
  const spec = as<JobSpec>(thing.spec), before = had && as<JobSpec>(had.spec);
  if (spec.selector && !before) throw new Refused('spec.selector: Job の selector は自動で付きます（自分で書くこと（manualSelector）は、練習用の環境では使えません）');
  if (thing.metadata.name.length > 63) faults.push(`metadata.name: Invalid value: "${thing.metadata.name}": must be no more than 63 characters`);
  completeJob(spec, 'spec', faults);
  if (!before || !spec.template) return;
  spec.selector = before.selector;
  spec.template.metadata = { ...spec.template.metadata, labels: { ...spec.template.metadata?.labels, ...Object.fromEntries(OWNED.map(key => [key, before.template.metadata.labels?.[key] ?? ''])) } };
  if (hashOf(spec.template) !== hashOf(before.template)) faults.push(`spec.template: Invalid value: ${JSON.stringify(spec.template).slice(0, 60)}…: field is immutable`);
  if (spec.completions !== before.completions) faults.push(`spec.completions: Invalid value: ${spec.completions}: field is immutable`);
};

// Times of a CronJob
const MACROS: Record<string, string> = { '@yearly': '0 0 1 1 *', '@annually': '0 0 1 1 *', '@monthly': '0 0 1 * *', '@weekly': '0 0 * * 0', '@daily': '0 0 * * *', '@midnight': '0 0 * * *', '@hourly': '0 * * * *' };
const FIELDS: [string, number, number, string?][] = [['minute', 0, 59], ['hour', 0, 23], ['day-of-month', 1, 31], ['month', 1, 12, 'jan feb mar apr may jun jul aug sep oct nov dec'], ['day-of-week', 0, 6, 'sun mon tue wed thu fri sat']];
export function readSchedule(text: string): Set<number>[] | string {
  const words = (MACROS[text.trim()] ?? text).trim().split(/\s+/);
  if (text.startsWith('@') && !MACROS[text.trim()]) return `unrecognized descriptor: ${text}`;
  if (words.length !== 5) return `expected exactly 5 fields, found ${text.trim() ? words.length : 0}: [${text.trim() ? words.join(' ') : ''}]`;
  const out: Set<number>[] = [];
  for (const [i, word] of words.entries()) {
    const [, low, high, called] = FIELDS[i], set = new Set<number>(), number = (one: string) => { const at = called?.split(' ').indexOf(one.toLowerCase()) ?? -1; return at >= 0 ? at + low : /^\d+$/.test(one) ? Number(one) : NaN; };
    for (const part of word.split(',')) {
      const [range, by] = part.split('/'), all_ = range === '*' || range === '?', [a, b] = all_ ? [low, high] : range.split('-').map(number), end = b ?? (by === undefined ? a : high), pace = by === undefined ? 1 : Number(by);
      if (Number.isNaN(a) || Number.isNaN(end)) return `failed to parse int from ${range}: strconv.Atoi: parsing "${range}": invalid syntax`;
      if (!Number.isInteger(pace) || pace < 1) return `step of range should be a positive number: ${part}`;
      if (a < low) return `beginning of range (${a}) below minimum (${low}): ${part}`;
      if (end > high) return `end of range (${end}) above maximum (${high}): ${part}`;
      if (a > end) return `beginning of range (${a}) beyond end of range (${end}): ${part}`;
      for (let n = a; n <= end; n += pace) set.add(n);
    }
    out.push(set);
  }
  // A day fits by its date or by its weekday when both are given.
  if (!/^[*?]/.test(words[2]) && !/^[*?]/.test(words[4])) out.push(new Set([1]));
  return out;
}
const zones = new Map<string, Intl.DateTimeFormat | null>();
const zoneOf = (name: string) => { if (!zones.has(name)) { try { zones.set(name, new Intl.DateTimeFormat('en-US', { timeZone: name, hourCycle: 'h23', minute: 'numeric', hour: 'numeric', day: 'numeric', month: 'numeric', weekday: 'short' })); } catch { zones.set(name, null); } } return zones.get(name)!; };
// Whether a minute is one of a schedule's. The controller works in UTC when nothing is said.
export function dueAt(spec: CronSpec, at: number): boolean {
  const times = readSchedule(spec.schedule), d = new Date(at);
  if (typeof times === 'string') return false;
  let now = [d.getUTCMinutes(), d.getUTCHours(), d.getUTCDate(), d.getUTCMonth() + 1, d.getUTCDay()];
  if (spec.timeZone) { const parts = Object.fromEntries(zoneOf(spec.timeZone)!.formatToParts(d).map(p => [p.type, p.value])); now = [Number(parts.minute), Number(parts.hour) % 24, Number(parts.day), Number(parts.month), 'sun mon tue wed thu fri sat'.split(' ').indexOf(parts.weekday.toLowerCase())]; }
  const day = times.length > 5 ? times[2].has(now[2]) || times[4].has(now[4]) : times[2].has(now[2]) && times[4].has(now[4]);
  return times[0].has(now[0]) && times[1].has(now[1]) && times[3].has(now[3]) && day;
}
COMPLETE.CronJob = (_, thing, faults) => {
  const spec = as<CronSpec>(thing.spec);
  if (thing.metadata.name.length > 52) faults.push(`metadata.name: Invalid value: "${thing.metadata.name}": must be no more than 52 characters`);
  if (!spec.schedule) faults.push('spec.schedule: Required value');
  else if (/TZ=/.test(spec.schedule)) faults.push(`spec.schedule: Invalid value: "${spec.schedule}": cannot use TZ or CRON_TZ in schedule, use timeZone field instead`);
  else { const wrong = readSchedule(spec.schedule = String(spec.schedule)); if (typeof wrong === 'string') faults.push(`spec.schedule: Invalid value: "${spec.schedule}": ${wrong}`); }
  if (spec.timeZone !== undefined && (!zoneOf(spec.timeZone) || !/^(UTC|\w+\/[\w/+-]+)$/.test(spec.timeZone))) faults.push(`spec.timeZone: Invalid value: "${spec.timeZone}": unknown time zone ${spec.timeZone}`);
  spec.concurrencyPolicy ??= 'Allow'; spec.suspend ??= false; spec.successfulJobsHistoryLimit ??= 3; spec.failedJobsHistoryLimit ??= 1;
  oneOf(spec.concurrencyPolicy, ['Allow', 'Forbid', 'Replace'], 'spec.concurrencyPolicy', faults);
  atLeast(spec, 'startingDeadlineSeconds successfulJobsHistoryLimit failedJobsHistoryLimit', 'spec', faults);
  if (!spec.jobTemplate?.spec) faults.push('spec.jobTemplate.spec.template.spec.containers: Required value'); else completeJob(spec.jobTemplate.spec, 'spec.jobTemplate.spec', faults);
};

// What a selector of any of them must be: there, and choosing the pods of the template.
export interface LabelSelector { matchLabels?: Record<string, string>; matchExpressions?: { key: string; operator: string; values?: string[] }[] }
export const chooses = (selector: LabelSelector | undefined, labels: Record<string, string> = {}) => !!selector && Object.entries(selector.matchLabels ?? {}).every(([key, value]) => labels[key] === String(value))
  && (selector.matchExpressions ?? []).every(({ key, operator, values = [] }) => operator === 'Exists' ? key in labels : operator === 'DoesNotExist' ? !(key in labels) : operator === 'In' ? key in labels && values.map(String).includes(labels[key]) : operator === 'NotIn' ? !(key in labels) || !values.map(String).includes(labels[key]) : false);
function checkSelector(thing: Thing, faults: string[], had?: Thing) {
  const selector = thing.spec.selector as LabelSelector | undefined, labels = thing.spec.template?.metadata?.labels;
  if (!selector || !Object.keys({ ...selector.matchLabels, ...selector.matchExpressions }).length) faults.push('spec.selector: Required value');
  else if (!chooses(selector, labels)) faults.push(`spec.template.metadata.labels: Invalid value: ${JSON.stringify(labels ?? {})}: \`selector\` does not match template \`labels\``);
  else if (had && thing.kind === 'DaemonSet' && hashOf(had.spec.selector) !== hashOf(selector)) faults.push(`spec.selector: Invalid value: ${JSON.stringify(selector)}: field is immutable`);
}
const always = (thing: Thing, faults: string[]) => { const policy = thing.spec.template?.spec?.restartPolicy; if (policy && policy !== 'Always') faults.push(`spec.template.spec.restartPolicy: Unsupported value: "${policy}": supported values: "Always"`); };
COMPLETE.DaemonSet = (_, thing, faults, had) => {
  const spec = as<{ updateStrategy?: Update }>(thing.spec);
  checkSelector(thing, faults, had); completePod(thing.spec.template?.spec, 'spec.template.spec', faults); always(thing, faults);
  spec.updateStrategy ??= { type: 'RollingUpdate' }; spec.updateStrategy.type ??= 'RollingUpdate';
  oneOf(spec.updateStrategy.type, ['OnDelete', 'RollingUpdate'], 'spec.updateStrategy.type', faults);
  if (spec.updateStrategy.type === 'RollingUpdate') spec.updateStrategy.rollingUpdate = { maxSurge: 0, maxUnavailable: 1, ...spec.updateStrategy.rollingUpdate };
  if (spec.updateStrategy.rollingUpdate?.maxSurge) throw new Refused('spec.updateStrategy.rollingUpdate.maxSurge: DaemonSet の maxSurge は、練習用の環境では使えません');
  thing.spec.revisionHistoryLimit ??= 10;
};
COMPLETE.StatefulSet = (_, thing, faults, had) => {
  const spec = as<SetSpec>(thing.spec);
  without(spec, 'ordinals');
  checkSelector(thing, faults); always(thing, faults);
  // The claims of the set are volumes of its pods, though the template does not say so.
  const inner = as<{ volumes?: { name: string }[] } | undefined>(spec.template?.spec), volumes = inner?.volumes, claims = (spec.volumeClaimTemplates ?? []).map(claim => ({ name: claim.metadata?.name, persistentVolumeClaim: { claimName: claim.metadata?.name } }));
  if (inner && claims.length) inner.volumes = [...claims, ...volumes ?? []];
  completePod(spec.template?.spec, 'spec.template.spec', faults);
  if (inner && claims.length) { if (volumes) inner.volumes = volumes; else delete inner.volumes; }
  spec.replicas ??= 1; spec.podManagementPolicy ??= 'OrderedReady'; spec.revisionHistoryLimit ??= 10;
  spec.updateStrategy ??= { type: 'RollingUpdate' }; spec.updateStrategy.type ??= 'RollingUpdate';
  oneOf(spec.updateStrategy.type, ['OnDelete', 'RollingUpdate'], 'spec.updateStrategy.type', faults); oneOf(spec.podManagementPolicy, ['OrderedReady', 'Parallel'], 'spec.podManagementPolicy', faults);
  if (spec.updateStrategy.type === 'RollingUpdate') { spec.updateStrategy.rollingUpdate = { partition: 0, ...spec.updateStrategy.rollingUpdate }; if (spec.updateStrategy.rollingUpdate.maxUnavailable !== undefined) throw new Refused('spec.updateStrategy.rollingUpdate.maxUnavailable: StatefulSet の maxUnavailable は、練習用の環境では使えません'); }
  const kept = as<Obj>(spec).persistentVolumeClaimRetentionPolicy as Obj | undefined;
  for (const key of ['whenDeleted', 'whenScaled']) if (kept?.[key] !== undefined && kept[key] !== 'Retain') throw new Refused(`spec.persistentVolumeClaimRetentionPolicy.${key}: ${kept[key]} は、練習用の環境では使えません（Retain だけです）`);
  as<Obj>(spec).persistentVolumeClaimRetentionPolicy ??= { whenDeleted: 'Retain', whenScaled: 'Retain' };
  for (const claim of spec.volumeClaimTemplates ?? []) { claim.apiVersion ??= 'v1'; claim.kind ??= 'PersistentVolumeClaim'; claim.spec.volumeMode ??= 'Filesystem'; }
  spec.volumeClaimTemplates?.forEach((claim, i) => { if (!claim.metadata?.name) faults.push(`spec.volumeClaimTemplates[${i}].metadata.name: Required value`); });
  const fixed = (t: Thing) => { const { replicas: _r, template: _t, updateStrategy: _u, revisionHistoryLimit: _h, minReadySeconds: _m, ...rest } = as<SetSpec>(t.spec); return hashOf({ ...rest, persistentVolumeClaimRetentionPolicy: null }); };
  if (had && !faults.length && fixed(had) !== fixed(thing)) faults.push("spec: Forbidden: updates to statefulset spec for fields other than 'replicas', 'ordinals', 'template', 'updateStrategy', 'revisionHistoryLimit', 'persistentVolumeClaimRetentionPolicy' and 'minReadySeconds' are forbidden");
};

// A pod out of a template, for its owner; null when the server does not let it in.
export function born(k: Cluster, owner: Thing, template: Template, name: string, from: string, labels: Record<string, string> = {}, change?: (spec: Spec) => void): Thing | null {
  const spec = structuredClone(template.spec), annotations = template.metadata?.annotations;
  change?.(spec);
  const pod = add(k, { apiVersion: 'v1', kind: 'Pod', metadata: { name, namespace: owner.metadata.namespace, labels: { ...template.metadata?.labels, ...labels }, ...(annotations && { annotations: { ...annotations } }), ownerReferences: own(owner) }, spec });
  return admitted(k, owner, pod, from) ? pod : null;
}

// The template of whatever makes pods; of a pod, itself.
export const templateOf = (t: Thing): Template | undefined => t.kind === 'Pod' ? as<Template>(t) : t.kind === 'CronJob' ? as<CronSpec>(t.spec).jobTemplate.spec.template : t.spec?.template;

// Job
const isDone = (job: Thing) => (as<JobStatus>(job.status).conditions ?? []).find(c => (c.type === 'Complete' || c.type === 'Failed') && c.status === 'True')?.type;
const restartsOf = (pod: Thing) => [...pod.run?.containers ?? [], ...pod.run?.init ?? []].reduce((n, box) => n + box.restarts, 0);
const ranges = (list: number[]) => { const out: string[] = [], sorted = [...list].sort((a, b) => a - b); for (let i = 0; i < sorted.length;) { let j = i; while (sorted[j + 1] === sorted[j] + 1) j++; out.push(j === i ? `${sorted[i]}` : j === i + 1 ? `${sorted[i]},${sorted[j]}` : `${sorted[i]}-${sorted[j]}`); i = j + 1; } return out.join(','); };
const INDEX = 'batch.kubernetes.io/job-completion-index';
function job(k: Cluster, t: Thing) {
  const spec = as<JobSpec>(t.spec), status = as<JobStatus>(t.status), from = 'job-controller', done = isDone(t), indexed = spec.completionMode === 'Indexed';
  if (done) {
    const at = Date.parse(status.completionTime ?? status.conditions!.find(c => c.type === done)!.lastTransitionTime!);
    if (spec.ttlSecondsAfterFinished !== undefined && k.at >= at + spec.ttlSecondsAfterFinished * 1000) remove(k, t);
    return;
  }
  if (!spec.selector) {
    const uid = t.metadata.uid, labels = Object.fromEntries(OWNED.map(key => [key, key.endsWith('uid') ? uid : t.metadata.name]));
    spec.selector = { matchLabels: { [OWNED[0]]: uid } };
    spec.template.metadata = { ...spec.template.metadata, labels: { ...spec.template.metadata?.labels, ...labels } };
    if (!Object.keys(t.metadata.labels ?? {}).length) t.metadata.labels = { ...spec.template.metadata.labels };
  }
  const pods = owned(k, t, 'Pod'), gone = pods.filter(p => p.metadata.deletionTimestamp), active = pods.filter(alive), won = pods.filter(p => p.status.phase === 'Succeeded'), lost = pods.filter(p => p.status.phase === 'Failed' && !p.metadata.deletionTimestamp);
  const indexOf = (p: Thing) => Number(p.metadata.annotations?.[INDEX]), good = indexed ? new Set(won.map(indexOf)).size : won.length;
  const clear = () => { for (const p of active) { tell(k, t, 'SuccessfulDelete', `Deleted pod: ${p.metadata.name}`, from); drop(k, p); } };
  Object.assign(status, { active: active.length, ready: active.filter(isReady).length, succeeded: good, failed: lost.length, ...(indexed && won.length && { completedIndexes: ranges([...new Set(won.map(indexOf))]) }) });
  for (const key of ['active', 'succeeded', 'failed'] as const) if (!status[key]) delete status[key];
  const finish = (type: 'Complete' | 'Failed', reason: string, message: string) => {
    if (type === 'Failed') clear();
    setConditions(k, t, [{ type: type === 'Failed' ? 'FailureTarget' : 'SuccessCriteriaMet', status: 'True', reason, message }, { type, status: 'True', reason, message }]);
    if (type === 'Complete') status.completionTime = iso(k.at);
    delete status.active; status.ready = 0;
    tell(k, t, type === 'Failed' ? reason : 'Completed', type === 'Failed' ? message : 'Job completed', from, type === 'Failed' ? 'Warning' : 'Normal');
  };
  if (spec.suspend) {
    if (active.length) clear();
    if (!status.conditions?.some(c => c.type === 'Suspended' && c.status === 'True')) { setConditions(k, t, [{ type: 'Suspended', status: 'True', reason: 'JobSuspended', message: 'Job suspended' }]); tell(k, t, 'Suspended', 'Job suspended', from); }
    delete status.startTime;
    return;
  }
  if (status.conditions?.some(c => c.type === 'Suspended' && c.status === 'True')) { setConditions(k, t, [{ type: 'Suspended', status: 'False', reason: 'JobResumed', message: 'Job resumed' }]); tell(k, t, 'Resumed', 'Job resumed', from); }
  status.startTime ??= iso(k.at);
  const limit = spec.backoffLimit ?? 6, again = spec.template.spec.restartPolicy === 'OnFailure' ? active.reduce((n, p) => n + restartsOf(p), 0) : 0;
  if (lost.length > limit || (again && again >= Math.max(1, limit))) { finish('Failed', 'BackoffLimitExceeded', 'Job has reached the specified backoff limit'); return; }
  if (spec.activeDeadlineSeconds !== undefined && k.at >= Date.parse(status.startTime) + spec.activeDeadlineSeconds * 1000) { finish('Failed', 'DeadlineExceeded', 'Job was active longer than specified deadline'); return; }
  const want = spec.completions;
  if (want === undefined ? good > 0 && !active.length : good >= want) { if (gone.length) return; for (const p of active) drop(k, p); finish('Complete', 'CompletionsReached', 'Reached expected number of succeeded pods'); return; }
  let missing = Math.min(spec.parallelism ?? 1, want === undefined ? (good ? active.length : spec.parallelism ?? 1) : want - good) - active.length;
  if (missing < 0) { for (const p of active.slice(missing)) { tell(k, t, 'SuccessfulDelete', `Deleted pod: ${p.metadata.name}`, from); drop(k, p); } return; }
  // After a failure it waits, longer every time.
  const ends = lost.map(p => Math.max(...p.run?.containers.map(box => box.last?.to ?? 0) ?? [0])), late = Math.max(0, ...ends), wins = Math.max(0, ...won.map(p => Math.max(...p.run?.containers.map(box => box.last?.to ?? 0) ?? [0]))), row = ends.filter(at => at > wins).length;
  if (row && k.at < late + Math.min(360, 10 * 2 ** (row - 1)) * 1000) return;
  const taken = new Set([...active, ...won, ...gone].map(indexOf));
  for (let i = 0; missing > 0; missing--, i++) {
    if (indexed) while (taken.has(i)) i++;
    const name = `${t.metadata.name}-${indexed ? `${i}-` : ''}${suffix(k, 5)}`, pod = born(k, t, spec.template, name, from, indexed ? { [INDEX]: String(i) } : {}, spec_ => { if (indexed) for (const c of spec_.containers) c.env = [...c.env ?? [], { name: 'JOB_COMPLETION_INDEX', value: String(i) }]; });
    if (!pod) return;
    if (indexed) { pod.metadata.annotations = { ...pod.metadata.annotations, [INDEX]: String(i) }; as<{ hostname?: string }>(pod.spec).hostname = `${t.metadata.name}-${i}`; }
    tell(k, t, 'SuccessfulCreate', `Created pod: ${name}`, from);
  }
}
// The Job of a CronJob, made now or by hand.
const jobOf = (cron: Thing, name: string, annotations: Record<string, string>): Obj => {
  const { jobTemplate } = structuredClone(as<CronSpec>(cron.spec)), { metadata = {}, spec } = jobTemplate;
  return as<Obj>({ apiVersion: 'batch/v1', kind: 'Job', metadata: { annotations: { ...metadata.annotations, ...annotations }, ...(metadata.labels && { labels: metadata.labels }), name, namespace: cron.metadata.namespace, ownerReferences: own(cron) }, spec });
};
function cron(k: Cluster, t: Thing) {
  const spec = as<CronSpec>(t.spec), status = as<CronStatus>(t.status), aside = t.aside ??= {}, from = 'cronjob-controller', minute = Math.floor(k.at / 60_000);
  const jobs = () => owned(k, t, 'Job'), running = () => jobs().filter(j => !isDone(j));
  for (const j of jobs()) { const how = isDone(j), key = `saw ${j.metadata.name}`; if (how && !aside[key]) { aside[key] = true; tell(k, t, 'SawCompletedJob', `Saw completed job: ${j.metadata.name}, condition: ${how}`, from); if (how === 'Complete') status.lastSuccessfulTime = as<JobStatus>(j.status).completionTime; } }
  for (const [how, keep] of [['Complete', spec.successfulJobsHistoryLimit ?? 3], ['Failed', spec.failedJobsHistoryLimit ?? 1]] as const) {
    const old = jobs().filter(j => isDone(j) === how).sort((a, b) => a.metadata.creationTimestamp.localeCompare(b.metadata.creationTimestamp));
    for (const j of old.slice(0, Math.max(0, old.length - keep))) { tell(k, t, 'SuccessfulDelete', `Deleted job ${j.metadata.name}`, from); delete aside[`saw ${j.metadata.name}`]; remove(k, j); }
  }
  const last = Number(aside.minute ?? minute);
  aside.minute = minute;
  // Only the latest of the times that have gone by since it last looked.
  let due = 0;
  if (!spec.suspend) for (let m = minute; m > last && m > minute - 100; m--) if (dueAt(spec, m * 60_000)) { due = m; break; }
  if (due && !(spec.startingDeadlineSeconds !== undefined && k.at - due * 60_000 > spec.startingDeadlineSeconds * 1000)) {
    const busy = running();
    if (busy.length && spec.concurrencyPolicy === 'Forbid') tell(k, t, 'JobAlreadyActive', 'Not starting job because prior execution is running and concurrency policy is Forbid', from);
    else {
      if (spec.concurrencyPolicy === 'Replace') for (const j of busy) { tell(k, t, 'SuccessfulDelete', `Deleted job ${j.metadata.name}`, from); remove(k, j); }
      const name = `${t.metadata.name}-${due}`, thing = as<Thing>(jobOf(t, name, { 'batch.kubernetes.io/cronjob-scheduled-timestamp': iso(due * 60_000) }));
      if (!find(k, 'Job', name, t.metadata.namespace)) { add(k, thing); thing.status ??= {}; tell(k, t, 'SuccessfulCreate', `Created job ${name}`, from); }
      status.lastScheduleTime = iso(due * 60_000);
    }
  }
  const active = running().map(j => ({ kind: 'Job', name: j.metadata.name, namespace: j.metadata.namespace }));
  if (active.length) status.active = active; else delete status.active;
}

// The templates that a DaemonSet or a StatefulSet has had, kept as ControllerRevisions. The present one's hash.
const HASH = 'controller-revision-hash';
const templateIn = (revision: Thing) => as<{ spec: { template: Template } }>(as<{ data: unknown }>(revision).data).spec.template;
const revisionsOf = (k: Cluster, t: Thing) => owned(k, t, 'ControllerRevision').sort((a, b) => numberOf(a) - numberOf(b));
const numberOf = (t: Thing) => as<{ revision: number }>(t).revision;
function revise(k: Cluster, t: Thing): string {
  const hash = hashOf(t.spec.template), list = revisionsOf(k, t), had = list.find(one => one.metadata.labels?.[HASH] === hash), top = Math.max(0, ...list.map(numberOf));
  if (had) { if (numberOf(had) < top) as<{ revision: number }>(had).revision = top + 1; }
  else { const cause = t.metadata.annotations?.['kubernetes.io/change-cause'], made = add(k, { apiVersion: 'apps/v1', kind: 'ControllerRevision', metadata: { name: `${t.metadata.name}-${hash}`, namespace: t.metadata.namespace, labels: { ...t.spec.template.metadata?.labels, [HASH]: hash }, ...(cause && { annotations: { 'kubernetes.io/change-cause': cause } }), ownerReferences: own(t) } }); Object.assign(made, { data: { spec: { template: structuredClone(t.spec.template) } }, revision: top + 1 }); delete as<Partial<Thing>>(made).spec; }
  const used = new Set([hash, ...owned(k, t, 'Pod').map(p => p.metadata.labels?.[HASH])]), spare = revisionsOf(k, t).filter(one => !used.has(one.metadata.labels![HASH]));
  for (const one of spare.slice(0, Math.max(0, spare.length - (t.spec.revisionHistoryLimit ?? 10)))) k.things = k.things.filter(x => x !== one);
  return hash;
}

// DaemonSet
const LIVES_ON: Taint[] = [...['not-ready', 'unreachable'].map(key => ({ key: `node.kubernetes.io/${key}`, effect: 'NoExecute', operator: 'Exists' })), ...['disk-pressure', 'memory-pressure', 'pid-pressure', 'unschedulable'].map(key => ({ key: `node.kubernetes.io/${key}`, effect: 'NoSchedule', operator: 'Exists' }))];
const onNode = (node: string) => (spec: Spec) => {
  const place = as<{ affinity?: { nodeAffinity?: Obj } }>(spec);
  place.affinity = { ...place.affinity, nodeAffinity: { ...place.affinity?.nodeAffinity, requiredDuringSchedulingIgnoredDuringExecution: { nodeSelectorTerms: [{ matchFields: [{ key: 'metadata.name', operator: 'In', values: [node] }] }] } } };
  const had = spec.tolerations ?? [];
  spec.tolerations = [...had, ...LIVES_ON.filter(t => !had.some(o => o.key === t.key && o.effect === t.effect))];
};
// Whether a node is one of those a daemon belongs on (./scheduling.ts knows affinity); and whether one that is there may stay.
export const WANTS: { node: (spec: Spec, node: Thing) => boolean } = { node: (spec, node) => Object.entries(spec.nodeSelector ?? {}).every(([key, value]) => node.metadata.labels?.[key] === String(value)) };
function daemon(k: Cluster, t: Thing) {
  const { template } = t.spec, { updateStrategy } = as<{ updateStrategy: Update }>(t.spec), hash = revise(k, t), from = 'daemonset-controller', wait = t.spec.minReadySeconds ?? 0, tolerations = [...template.spec.tolerations ?? [], ...LIVES_ON];
  const pods = owned(k, t, 'Pod'), standing = (p: Thing) => p.spec.nodeName || as<{ aside?: { node?: string } }>(p).aside?.node;
  const fits = (node: Thing, effects: string[]) => WANTS.node(template.spec, node) && !(node.spec.taints ?? []).some(x => effects.includes(x.effect) && !tolerates(tolerations, x)), nodes = all(k, 'Node'), wanted = nodes.filter(node => fits(node, ['NoSchedule', 'NoExecute']));
  const end = (p: Thing) => { tell(k, t, 'SuccessfulDelete', `Deleted pod: ${p.metadata.name}`, from); drop(k, p); };
  for (const p of pods) {
    if (p.metadata.deletionTimestamp) continue;
    const node = nodes.find(n => n.metadata.name === standing(p));
    if (p.status.phase === 'Failed' || p.status.phase === 'Succeeded') { tell(k, t, 'FailedDaemonPod', `Found failed daemon pod ${p.metadata.namespace}/${p.metadata.name} on node ${standing(p)}, will try to kill it`, from, 'Warning'); end(p); } else if (!node || !fits(node, ['NoExecute'])) end(p);
  }
  for (const node of wanted) if (!pods.some(p => standing(p) === node.metadata.name && k.things.includes(p))) {
    const pod = born(k, t, template, `${t.metadata.name}-${suffix(k, 5)}`, from, { [HASH]: hash, 'pod-template-generation': String(Math.max(1, ...revisionsOf(k, t).map(numberOf))) }, onNode(node.metadata.name));
    if (!pod) break;
    pod.aside = { node: node.metadata.name };
    tell(k, t, 'SuccessfulCreate', `Created pod: ${pod.metadata.name}`, from);
  }
  const live = owned(k, t, 'Pod').filter(p => alive(p) && wanted.some(n => n.metadata.name === standing(p))), up = live.filter(p => available(k, p, wait)), old = live.filter(p => p.metadata.labels?.[HASH] !== hash);
  if (updateStrategy.type === 'RollingUpdate' && old.length) {
    let room = Math.max(1, share(updateStrategy.rollingUpdate?.maxUnavailable ?? 1, wanted.length, true)) - (wanted.length - up.length);
    for (const p of old) if (!up.includes(p)) end(p); else if (room-- > 0) end(p);
  }
  Object.assign(t.status, { currentNumberScheduled: live.length, desiredNumberScheduled: wanted.length, numberAvailable: up.length, numberMisscheduled: owned(k, t, 'Pod').filter(alive).length - live.length, numberReady: live.filter(isReady).length, numberUnavailable: wanted.length - up.length, updatedNumberScheduled: live.length - old.length } satisfies DaemonStatus);
}

// StatefulSet
const ordinal = (t: Thing, p: Thing) => Number(new RegExp(`^${t.metadata.name.replace(/\./g, '\\.')}-(\\d+)$`).exec(p.metadata.name)?.[1] ?? -1);
export const claimName = (claim: string, set: string, i: number) => `${claim}-${set}-${i}`;
function stateful(k: Cluster, t: Thing) {
  const spec = as<SetSpec>(t.spec), status = as<SetStatus>(t.status), hash = revise(k, t), name = `${t.metadata.name}-${hash}`, from = 'statefulset-controller', wait = spec.minReadySeconds ?? 0, ordered = spec.podManagementPolicy !== 'Parallel', partition = spec.updateStrategy.type === 'OnDelete' ? 0 : spec.updateStrategy.rollingUpdate?.partition ?? 0;
  status.currentRevision ??= name; status.updateRevision = name;
  const current = status.currentRevision.slice(t.metadata.name.length + 1), at = (i: number) => owned(k, t, 'Pod').find(p => ordinal(t, p) === i), hashIn = (p: Thing) => p.metadata.labels?.[HASH], well = (p: Thing | undefined) => !!p && available(k, p, wait);
  const settle = () => {
    const live = owned(k, t, 'Pod').filter(alive);
    Object.assign(status, { availableReplicas: live.filter(well).length, currentReplicas: live.filter(p => hashIn(p) === current).length, readyReplicas: live.filter(isReady).length, replicas: live.length, updatedReplicas: live.filter(p => hashIn(p) === hash).length });
    if (!partition && live.length >= spec.replicas && live.every(p => hashIn(p) === hash && isReady(p)) && status.currentRevision !== name) status.currentRevision = name;
  };
  const end = (p: Thing) => { tell(k, t, 'SuccessfulDelete', `delete Pod ${p.metadata.name} in StatefulSet ${t.metadata.name} successful`, from); drop(k, p); };
  const put = (i: number): boolean => {
    const id = `${t.metadata.name}-${i}`, use = i < partition ? current : hash, template = use === hash ? spec.template : templateIn(revisionsOf(k, t).find(one => one.metadata.labels?.[HASH] === use) ?? revisionsOf(k, t).at(-1)!), claims = KINDS.find(one => one.kind === 'PersistentVolumeClaim');
    for (const claim of claims ? spec.volumeClaimTemplates ?? [] : []) {
      const called = claimName(claim.metadata.name, t.metadata.name, i);
      if (find(k, 'PersistentVolumeClaim', called, t.metadata.namespace)) continue;
      const thing = as<Thing>({ apiVersion: 'v1', kind: 'PersistentVolumeClaim', metadata: { name: called, namespace: t.metadata.namespace, labels: { ...claim.metadata.labels, ...(spec.selector as LabelSelector).matchLabels }, ...(claim.metadata.annotations && { annotations: { ...claim.metadata.annotations } }) }, spec: structuredClone(claim.spec) });
      try { complete(k, claims!, thing); } catch (error) { if (!(error instanceof Refused)) throw error; if (!k.events.some(e => e.reason === 'FailedCreate' && e.object === `statefulset/${t.metadata.name}` && k.at - e.at < 10_000)) tell(k, t, 'FailedCreate', `create Claim ${called} for Pod ${id} in StatefulSet ${t.metadata.name} failed error: ${error.message.replace(/^Error from server \(\w+\): /, '')}`, from, 'Warning'); return false; }
      add(k, thing); thing.status ??= {};
      tell(k, t, 'SuccessfulCreate', `create Claim ${called} Pod ${id} in StatefulSet ${t.metadata.name} success`, from);
    }
    const pod = born(k, t, template, id, from, { 'apps.kubernetes.io/pod-index': String(i), [HASH]: `${t.metadata.name}-${use}`.slice(t.metadata.name.length + 1), 'statefulset.kubernetes.io/pod-name': id }, one => {
      const named = as<{ hostname?: string; subdomain?: string; volumes?: { name: string; persistentVolumeClaim?: { claimName: string } }[] }>(one);
      named.hostname = id; if (spec.serviceName) named.subdomain = spec.serviceName;
      if (spec.volumeClaimTemplates?.length) named.volumes = [...spec.volumeClaimTemplates.map(claim => ({ name: claim.metadata.name, persistentVolumeClaim: { claimName: claimName(claim.metadata.name, t.metadata.name, i) } })), ...(named.volumes ?? []).filter(v => !spec.volumeClaimTemplates!.some(claim => claim.metadata.name === v.name))];
    });
    if (pod) tell(k, t, 'SuccessfulCreate', `create Pod ${id} in StatefulSet ${t.metadata.name} successful`, from);
    return !!pod;
  };
  // Up from 0, each after the one before it is ready.
  for (let i = 0; i < spec.replicas; i++) {
    const p = at(i);
    if (p && (p.status?.phase === 'Failed' || p.status?.phase === 'Succeeded') && !p.metadata.deletionTimestamp) { end(p); settle(); return; }
    if (!p && !put(i)) { settle(); return; }
    if (ordered && !well(at(i))) { settle(); return; }
  }
  // Down from the last, each after the one above it is gone.
  const over = owned(k, t, 'Pod').filter(p => ordinal(t, p) >= spec.replicas).sort((a, b) => ordinal(t, b) - ordinal(t, a));
  if (over.length) { for (const p of ordered ? over.slice(0, 1) : over) if (!p.metadata.deletionTimestamp) end(p); settle(); return; }
  if (spec.updateStrategy.type === 'RollingUpdate') for (let i = spec.replicas - 1; i >= partition; i--) {
    const p = at(i);
    if (!p) break;
    if (hashIn(p) !== hash && !p.metadata.deletionTimestamp) { end(p); break; }
    if (!well(p)) break;
  }
  settle();
}

// Pods on a node with a NoExecute taint: those that do not tolerate it go at once, those that do for a time go after it.
function evict(k: Cluster) {
  for (const node of all(k, 'Node')) for (const taint of node.spec.taints ?? []) {
    if (taint.effect !== 'NoExecute') continue;
    taint.timeAdded ??= iso(k.at);
    for (const pod of all(k, 'Pod')) {
      if (pod.spec.nodeName !== node.metadata.name || !alive(pod) || pod.metadata.ownerReferences?.[0]?.kind === 'Node' || pod.metadata.annotations?.['kubernetes.io/config.mirror']) continue;
      const kind = (pod.spec.tolerations ?? []).filter(o => tolerates([o], taint)) as (Taint & { tolerationSeconds?: number })[], spans = kind.map(o => o.tolerationSeconds).filter(s => s !== undefined);
      if (kind.length && (!spans.length || k.at < Date.parse(taint.timeAdded) + Math.min(...spans) * 1000)) continue;
      tell(k, pod, 'TaintManagerEviction', `Marking for deletion Pod ${pod.metadata.namespace}/${pod.metadata.name}`, 'taint-eviction-controller');
      drop(k, pod);
    }
  }
}
CONTROLLERS.push(k => {
  evict(k);
  for (const t of all(k, 'CronJob')) { t.status ??= {}; cron(k, t); }
  for (const t of all(k, 'Job')) { t.status ??= {}; job(k, t); }
  for (const t of all(k, 'DaemonSet')) { t.status ??= {}; daemon(k, t); }
  for (const t of all(k, 'StatefulSet')) { t.status ??= {}; stateful(k, t); }
});

// Tables
const boxes = (of: (t: Thing) => Spec): Column[] => [['CONTAINERS', t => of(t).containers.map(c => c.name).join(',')], ['IMAGES', t => of(t).containers.map(c => c.image).join(',')]], selector: Column = ['SELECTOR', t => selectorText(t.spec.selector as LabelSelector | undefined)];
export const selectorText = (s: LabelSelector | undefined) => s ? [...Object.entries(s.matchLabels ?? {}).sort(([a], [b]) => a < b ? -1 : 1).map(([key, value]) => `${key}=${value}`), ...(s.matchExpressions ?? []).map(({ key, operator, values = [] }) => operator === 'Exists' ? key : operator === 'DoesNotExist' ? `!${key}` : `${key} ${operator.toLowerCase()} (${values.join(',')})`)].join(',') || '<none>' : '<none>';
const lasted = (t: Thing, k: Cluster) => { const { startTime, completionTime } = as<JobStatus>(t.status); return !startTime ? '' : age((completionTime ? Date.parse(completionTime) : k.at) - Date.parse(startTime)); };
const jobState = (t: Thing) => isDone(t) ?? (t.metadata.deletionTimestamp ? 'Terminating' : as<JobSpec>(t.spec).suspend ? 'Suspended' : 'Running');
const inside = (t: Thing) => as<CronSpec>(t.spec).jobTemplate.spec.template.spec, plain = (t: Thing) => t.spec.template.spec;
TABLES.Job = { columns: [NAME, ['STATUS', jobState], ['COMPLETIONS', t => { const { completions, parallelism = 1 } = as<JobSpec>(t.spec), { succeeded = 0 } = as<JobStatus>(t.status); return completions !== undefined ? `${succeeded}/${completions}` : parallelism > 1 ? `${succeeded}/1 of ${parallelism}` : `${succeeded}/1`; }], ['DURATION', lasted], AGE], wide: [...boxes(plain), selector] };
TABLES.CronJob = { columns: [NAME, ['SCHEDULE', t => as<CronSpec>(t.spec).schedule], ['TIMEZONE', t => as<CronSpec>(t.spec).timeZone ?? '<none>'], ['SUSPEND', t => as<CronSpec>(t.spec).suspend ? 'True' : 'False'], ['ACTIVE', t => String(as<CronStatus>(t.status).active?.length ?? 0)], ['LAST SCHEDULE', (t, k) => { const at = as<CronStatus>(t.status).lastScheduleTime; return at ? age(k.at - Date.parse(at)) : '<none>'; }], AGE], wide: [...boxes(inside), ['SELECTOR', () => '<none>']] };
const count = (key: keyof DaemonStatus) => (t: Thing) => String(as<DaemonStatus>(t.status)[key] ?? 0);
TABLES.DaemonSet = { columns: [NAME, ['DESIRED', count('desiredNumberScheduled')], ['CURRENT', count('currentNumberScheduled')], ['READY', count('numberReady')], ['UP-TO-DATE', count('updatedNumberScheduled')], ['AVAILABLE', count('numberAvailable')], ['NODE SELECTOR', t => listOf(t.spec.template.spec.nodeSelector)], AGE], wide: [...boxes(plain), selector] };
TABLES.StatefulSet = { columns: [NAME, ['READY', t => `${as<SetStatus>(t.status).readyReplicas ?? 0}/${t.spec.replicas}`], AGE], wide: boxes(plain) };
TABLES.ControllerRevision = { columns: [NAME, ['CONTROLLER', t => { const o = t.metadata.ownerReferences?.[0]; return o ? `${o.kind.toLowerCase()}.apps/${o.name}` : '<none>'; }], ['REVISION', t => String(numberOf(t))], AGE] };

// Reports
const time = (at: string | undefined) => when(Date.parse(at ?? '')), ownText = (t: Thing, w: number) => t.metadata.ownerReferences?.[0] ? field('Controlled By', `${t.metadata.ownerReferences[0].kind}/${t.metadata.ownerReferences[0].name}`, w) : '';
const head = (t: Thing, w: number) => field('Name', t.metadata.name, w) + field('Namespace', t.metadata.namespace!, w);
const jobLines = (spec: JobSpec, w: number) => field('Parallelism', String(spec.parallelism ?? 1), w) + field('Completions', String(spec.completions ?? '<unset>'), w) + (spec.completionMode ? field('Completion Mode', spec.completionMode, w) : '') + field('Suspend', String(!!spec.suspend), w) + field('Backoff Limit', String(spec.backoffLimit ?? 6), w) + (spec.ttlSecondsAfterFinished !== undefined ? field('TTL Seconds After Finished', String(spec.ttlSecondsAfterFinished), w) : '');
REPORTS.Job = (k, t) => {
  const w = 18, spec = as<JobSpec>(t.spec), s = as<JobStatus>(t.status);
  return head(t, w) + field('Selector', selectorText(spec.selector), w) + field('Labels', lines(t.metadata.labels, w), w) + field('Annotations', notes(t, w), w) + ownText(t, w) + jobLines(spec, w) + (s.startTime ? field('Start Time', time(s.startTime), w) : '') + (s.completionTime ? field('Completed At', time(s.completionTime), w) + field('Duration', lasted(t, k), w) : '') + (spec.activeDeadlineSeconds !== undefined ? field('Active Deadline Seconds', `${spec.activeDeadlineSeconds}s`, w) : '')
    + field('Pods Statuses', `${s.active ?? 0} Active (${s.ready ?? 0} Ready) / ${s.succeeded ?? 0} Succeeded / ${s.failed ?? 0} Failed`, w) + (spec.completionMode === 'Indexed' ? field('Completed Indexes', s.completedIndexes ?? '<none>', w) : '') + templateText(spec.template) + eventsOf(k, t);
};
REPORTS.CronJob = (k, t) => {
  const w = 31, spec = as<CronSpec>(t.spec), s = as<CronStatus>(t.status), { jobTemplate } = spec;
  return head(t, w) + field('Labels', lines(t.metadata.labels, w), w) + field('Annotations', notes(t, w), w) + field('Schedule', spec.schedule, w) + (spec.timeZone ? field('Time Zone', spec.timeZone, w) : '') + field('Concurrency Policy', spec.concurrencyPolicy!, w) + field('Suspend', spec.suspend ? 'True' : 'False', w) + field('Successful Job History Limit', String(spec.successfulJobsHistoryLimit), w) + field('Failed Job History Limit', String(spec.failedJobsHistoryLimit), w) + field('Starting Deadline Seconds', spec.startingDeadlineSeconds === undefined ? '<unset>' : `${spec.startingDeadlineSeconds}s`, w)
    + field('Selector', '<unset>', w) + field('Parallelism', String(jobTemplate.spec.parallelism ?? '<unset>'), w) + field('Completions', String(jobTemplate.spec.completions ?? '<unset>'), w) + templateText(jobTemplate.spec.template) + field('Last Schedule Time', s.lastScheduleTime ? time(s.lastScheduleTime) : '<unset>', 21) + field('Active Jobs', s.active?.map(j => j.name).join(', ') || '<none>', 21) + eventsOf(k, t);
};
const podCounts = (k: Cluster, t: Thing) => { const pods = owned(k, t, 'Pod'), n = (phase: string) => pods.filter(p => (p.status?.phase ?? 'Pending') === phase).length; return `${n('Running')} Running / ${n('Pending')} Waiting / ${n('Succeeded')} Succeeded / ${n('Failed')} Failed`; };
REPORTS.DaemonSet = (k, t) => {
  const w = 16, s = as<DaemonStatus>(t.status);
  return head(t, w) + field('Selector', selectorText(t.spec.selector as LabelSelector), w) + field('Node-Selector', lines(t.spec.template.spec.nodeSelector, w), w) + field('Labels', lines(t.metadata.labels, w), w) + field('Annotations', notes(t, w), w) + `Desired Number of Nodes Scheduled: ${s.desiredNumberScheduled ?? 0}\nCurrent Number of Nodes Scheduled: ${s.currentNumberScheduled ?? 0}\nNumber of Nodes Scheduled with Up-to-date Pods: ${s.updatedNumberScheduled ?? 0}\nNumber of Nodes Scheduled with Available Pods: ${s.numberAvailable ?? 0}\nNumber of Nodes Misscheduled: ${s.numberMisscheduled ?? 0}\n`
    + field('Pods Status', podCounts(k, t), 14) + templateText(t.spec.template) + eventsOf(k, t);
};
REPORTS.StatefulSet = (k, t) => {
  const w = 20, spec = as<SetSpec>(t.spec), s = as<SetStatus>(t.status);
  return head(t, w) + field('CreationTimestamp', time(t.metadata.creationTimestamp), w) + field('Selector', selectorText(spec.selector as LabelSelector), w) + field('Labels', lines(t.metadata.labels, w), w) + field('Annotations', notes(t, w), w) + field('Replicas', `${spec.replicas} desired | ${s.replicas ?? 0} total`, w) + field('Update Strategy', spec.updateStrategy.type, w) + (spec.updateStrategy.rollingUpdate ? `  Partition:        ${spec.updateStrategy.rollingUpdate.partition ?? 0}\n` : '') + field('Pods Status', podCounts(k, t), w) + templateText(spec.template)
    + (spec.volumeClaimTemplates?.length ? `Volume Claims:\n${spec.volumeClaimTemplates.map(c => { const claim = as<{ storageClassName?: string; accessModes?: string[]; resources?: { requests?: { storage?: Value } } }>(c.spec); return `  Name:          ${c.metadata.name}\n  StorageClass:  ${claim.storageClassName ?? ''}\n  Labels:        ${listOf(c.metadata.labels)}\n  Annotations:   ${listOf(c.metadata.annotations)}\n  Capacity:      ${claim.resources?.requests?.storage ?? ''}\n  Access Modes:  [${claim.accessModes?.join(' ') ?? ''}]\n`; }).join('')}` : 'Volume Claims:  <none>\n') + eventsOf(k, t);
};

// kubectl create job, kubectl create cronjob
VALUED.add('schedule').add('from');
CREATE.job = (c, [name]) => {
  const image = c.flag('image'), from = c.flag('from');
  if (!image === !from) throw new Refused(image ? 'error: specify either --image or --from, but not both' : 'error: either --image or --from must be specified');
  if (from && c.rest?.length) throw new Refused('error: cannot specify --from and command');
  if (!from) { make(c, { apiVersion: 'batch/v1', kind: 'Job', metadata: { name }, spec: { template: { metadata: {}, spec: { containers: [{ ...(c.rest && { command: c.rest }), image: image!, name, resources: {} }], restartPolicy: 'Never' } } }, status: {} }); return; }
  const [type, id] = from.split('/');
  if (!id || !/^(cj|cronjobs?(\.batch)?)$/.test(type)) throw new Refused(id ? `error: from must be an existing cronjob` : 'error: arguments in resource/name form must have a single resource and name');
  const cronJob = find(c.k, 'CronJob', id, c.ns);
  if (!cronJob) throw new Refused(`Error from server (NotFound): cronjobs.batch "${id}" not found`);
  const thing = jobOf(cronJob, name, { 'cronjob.kubernetes.io/instantiate': 'manual' });
  delete (thing.metadata as Obj).namespace;
  make(c, thing);
};
CREATE.cronjob = CREATE.cj = (c, [name]) => {
  const image = c.flag('image'), schedule = c.flag('schedule'), short = [!image && 'image', !schedule && 'schedule'].filter(Boolean);
  if (short.length) throw new Refused(`error: required flag(s) ${short.map(one => `"${String(one)}"`).join(', ')} not set`);
  make(c, { apiVersion: 'batch/v1', kind: 'CronJob', metadata: { name }, spec: { jobTemplate: { metadata: { name }, spec: { template: { metadata: {}, spec: { containers: [{ ...(c.rest && { command: c.rest }), image: image!, name, resources: {} }], restartPolicy: c.flag('restart') ?? 'OnFailure' } } } }, schedule: schedule! }, status: {} });
};

// kubectl rollout
async function follow(c: Call, t: Thing, line: () => string | null, end: () => string) {
  let said = '';
  if (as<{ updateStrategy: Update }>(t.spec).updateStrategy.type !== 'RollingUpdate') throw new Refused('error: rollout status is only available for RollingUpdate strategy type');
  const done = await until(c, seconds(c.flag('timeout'), 3600), () => { const now = line(); if (now && now !== said) c.ctx.out(`${said = now}\n`); return !now; });
  if (!done) throw new Refused('error: timed out waiting for the condition');
  c.ctx.out(`${end()}\n`);
}
const history = (c: Call, t: Thing) => {
  const list = revisionsOf(c.k, t), one = c.flag('revision');
  if (!one) { c.ctx.out(`${refOf(t)} \nREVISION  CHANGE-CAUSE\n${list.map(r => `${String(numberOf(r)).padEnd(10)}${r.metadata.annotations?.['kubernetes.io/change-cause'] ?? '<none>'}\n`).join('')}\n`); return; }
  const found = list.find(r => numberOf(r) === Number(one));
  if (!found) throw new Refused(`error: unable to find the specified revision`);
  c.ctx.out(`${refOf(t)} with revision #${one}\n${templateText(templateIn(found))}\n`);
};
const undo = (c: Call, t: Thing) => {
  const list = revisionsOf(c.k, t), to = Number(c.flag('to-revision') ?? 0), found = to ? list.find(r => numberOf(r) === to) : list.at(-2);
  if (!found) throw new Refused(to ? `error: unable to find specified revision ${to} in history` : 'error: no last revision to roll back to');
  if (found === list.at(-1)) { c.ctx.out(`${refOf(t)} skipped rollback (current template already matches revision ${to})\n`); return; }
  const dry = c.flag('dry-run') ?? 'none';
  if (dry !== 'none') { c.ctx.out(`${refOf(t)} ${dry === 'server' ? 'rolled back (server dry run)' : `${templateText(templateIn(found))} (dry run)`}\n`); return; }
  t.spec.template = structuredClone(templateIn(found)); step(c.k);
  c.ctx.out(`${refOf(t)} rolled back\n`);
};
const restart = (c: Call, t: Thing) => { t.spec.template.metadata = { ...t.spec.template.metadata, annotations: { ...t.spec.template.metadata?.annotations, 'kubectl.kubernetes.io/restartedAt': iso(c.k.at) } }; step(c.k); c.ctx.out(`${refOf(t)} restarted\n`); };
const rollout = (status: (c: Call, t: Thing) => Promise<void>) => async (c: Call, what: string, t: Thing) => { if (what === 'status') await status(c, t); else if (what === 'history') history(c, t); else if (what === 'undo') undo(c, t); else if (what === 'restart') restart(c, t); else throw new Refused(`error: ${refOf(t).split('/')[0]} "${t.metadata.name}" ${what === 'pause' ? 'pausing' : 'resuming'} is not supported`); };
ROLLOUTS.DaemonSet = rollout((c, t) => follow(c, t, () => {
  const s = as<DaemonStatus>(t.status), { name } = t.metadata;
  return s.updatedNumberScheduled < s.desiredNumberScheduled ? `Waiting for daemon set "${name}" rollout to finish: ${s.updatedNumberScheduled} out of ${s.desiredNumberScheduled} new pods have been updated...` : s.numberAvailable < s.desiredNumberScheduled ? `Waiting for daemon set "${name}" rollout to finish: ${s.numberAvailable} of ${s.desiredNumberScheduled} updated pods are available...` : null;
}, () => `daemon set "${t.metadata.name}" successfully rolled out`));
ROLLOUTS.StatefulSet = rollout((c, t) => follow(c, t, () => {
  const s = as<SetStatus>(t.status), spec = as<SetSpec>(t.spec), partition = spec.updateStrategy.rollingUpdate?.partition ?? 0;
  if (s.readyReplicas < spec.replicas) return `Waiting for ${spec.replicas - s.readyReplicas} pods to be ready...`;
  if (partition) return s.updatedReplicas < spec.replicas - partition ? `Waiting for partitioned roll out to finish: ${s.updatedReplicas} out of ${spec.replicas - partition} new pods have been updated...` : null;
  return s.updateRevision !== s.currentRevision ? `waiting for statefulset rolling update to complete ${s.updatedReplicas} pods at revision ${s.updateRevision}...` : null;
}, () => { const s = as<SetStatus>(t.status); return as<SetSpec>(t.spec).updateStrategy.rollingUpdate?.partition ? `partitioned roll out complete: ${s.updatedReplicas} new pods have been updated...` : `statefulset rolling update complete ${s.currentReplicas} pods at revision ${s.currentRevision}...`; }));
