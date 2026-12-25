// What the API server makes of a manifest: the fields it knows, the ones that must be there, the defaults it fills in. The words of the
// errors follow the real ones. Only the kinds and fields that the lessons use; a field that Kubernetes has and this does not is told so.
import { add, apiVersion, find, hashOf, KINDS, step, swap, type Cluster, type Kind, type Meta, type Spec, type Thing, iso, type Box, type Container } from './cluster.ts';
import { enc64 } from './files.ts';
import { applied, isMap, stable } from './merge.ts';
import { writeYaml, type Obj, type Value } from './yaml.ts';

export class Refused extends Error {}

// Field → the fields under it; null: anything. A list has the shape of its entries.
export type Shape = { [field: string]: Shape | null };
export const names = (text: string): Shape => Object.fromEntries(text.split(' ').map(name => [name, null]));
export const META = names('name namespace labels annotations creationTimestamp uid resourceVersion generation ownerReferences deletionTimestamp generateName finalizers managedFields');
const CONTAINER: Shape = { ...names('name image command args workingDir imagePullPolicy env envFrom tty stdin livenessProbe readinessProbe startupProbe lifecycle securityContext volumeMounts terminationMessagePath terminationMessagePolicy restartPolicy'), ports: names('containerPort name protocol hostPort hostIP'), resources: names('requests limits claims') };
export const POD: Shape = { ...names('nodeName nodeSelector tolerations restartPolicy terminationGracePeriodSeconds volumes affinity serviceAccountName serviceAccount automountServiceAccountToken securityContext hostNetwork dnsPolicy schedulerName priorityClassName imagePullSecrets topologySpreadConstraints hostname enableServiceLinks activeDeadlineSeconds'), containers: CONTAINER, initContainers: CONTAINER };
export const TEMPLATE: Shape = { metadata: META, spec: POD };
export const TOP = { ...names('apiVersion kind status'), metadata: META };
// Defaults and checks of a kind, run after the common ones: it changes `thing` and adds what is wrong to `faults` ("spec.x: Required value").
export const COMPLETE: Record<string, (k: Cluster, thing: Thing, faults: string[], had?: Thing) => void> = {};
// Checks and defaults of a pod's spec, in a pod and in every template: adds what is wrong to `faults`, with `path` before the field's name.
export const PODS: ((p: Spec, path: string, faults: string[]) => void)[] = [];
// Admission: run on every object of every kind before it goes in; throws Refused.
export const ADMISSION: ((k: Cluster, thing: Thing, had?: Thing) => void)[] = [];
// What the server warns of while it takes an object in; whoever put it there prints and empties this at once (`place` in ./kubectl.ts).
export const WARNED: string[] = [];
export const SHAPES: Record<string, Shape> = {
  Pod: { ...TOP, spec: POD },
  Deployment: { ...TOP, spec: { ...names('replicas minReadySeconds revisionHistoryLimit progressDeadlineSeconds paused'), selector: names('matchLabels matchExpressions'), strategy: { type: null, rollingUpdate: names('maxSurge maxUnavailable') }, template: TEMPLATE } },
  ReplicaSet: { ...TOP, spec: { ...names('replicas minReadySeconds'), selector: names('matchLabels matchExpressions'), template: TEMPLATE } },
  Service: { ...TOP, spec: { ...names('type selector clusterIP clusterIPs externalName sessionAffinity externalTrafficPolicy internalTrafficPolicy ipFamilies ipFamilyPolicy'), ports: names('name port targetPort nodePort protocol appProtocol') } },
  ConfigMap: { ...TOP, data: null, binaryData: null, immutable: null },
  Secret: { ...TOP, data: null, stringData: null, type: null, immutable: null },
  Namespace: { ...TOP, spec: null },
  Node: { ...TOP, spec: { ...names('podCIDR podCIDRs providerID unschedulable'), taints: names('key value effect timeAdded') } },
};
// What ./explain.ts knows of the types of the fields: what stands where another type belongs, in the words of the server's reader, or null; and the
// quantities of an object put into their usual form ("0.5" is kept as "500m").
export const TYPES: { wrong: (kind: Kind, value: Obj) => string | null; tidy: (kind: Kind, thing: Thing) => void } = { wrong: () => null, tidy: () => {} };
function unknownFields(value: Value, shape: Shape, path: string, out: string[]) {
  if (Array.isArray(value)) { value.forEach((one, i) => unknownFields(one, shape, `${path}[${i}]`, out)); return; }
  if (isMap(value)) for (const [key, inner] of Object.entries(value)) { const at = path ? `${path}.${key}` : key; if (!(key in shape)) out.push(at); else if (shape[key]) unknownFields(inner, shape[key]!, at, out); }
}
export interface Read { kind: Kind; thing: Thing; from?: string }
// One document of a manifest as an object, or what the server says against it. `from`: the file, for the words of the error.
export function readThing(value: Value, from: string, namespace: string): Read {
  const about = `error when creating "${from}"`;
  if (!isMap(value)) throw new Refused(`error: error validating "${from}": error validating data: invalid object to validate; if you choose to ignore these errors, turn validation off with --validate=false`);
  const missing = ['apiVersion', 'kind'].filter(field => !value[field]);
  if (missing.length) throw new Refused(`error: error validating "${from}": error validating data: ${missing.length > 1 ? '[apiVersion not set, kind not set]' : `${missing[0]} not set`}; if you choose to ignore these errors, turn validation off with --validate=false`);
  const kind = [(k: Kind) => k.kind === value.kind && apiVersion(k) === value.apiVersion, (k: Kind) => k.kind === value.kind].map(fits => KINDS.find(k => fits(k) && SHAPES[k.kind])).find(Boolean);
  if (!kind || apiVersion(kind) !== value.apiVersion) {
    if (!kind && /^[A-Z]/.test(String(value.kind)) && KNOWN.has(String(value.kind))) throw new Refused(`${value.kind} は、この練習用の環境ではまだ使えません`);
    throw new Refused(`error: resource mapping not found for name: "${isMap(value.metadata) ? value.metadata.name ?? '' : ''}" namespace: "${isMap(value.metadata) ? value.metadata.namespace ?? '' : ''}" from "${from}": no matches for kind "${value.kind}" in version "${value.apiVersion}"\nensure CRDs are installed first`);
  }
  const wrong = TYPES.wrong(kind, value);
  const handled = `Error from server (BadRequest): ${about}: ${kind.kind} in version "${kind.version}" cannot be handled as a ${kind.kind}: `;
  if (wrong) throw new Refused(handled + wrong);
  const odd: string[] = [];
  unknownFields(value, SHAPES[kind.kind], '', odd);
  if (odd.length) throw new Refused(`${handled}strict decoding error: ${odd.map(field => `unknown field "${field}"`).join(', ')}`);
  const thing = structuredClone(value) as unknown as Thing;
  if (!isMap(value.metadata) || !value.metadata.name) throw new Refused(`error: ${about}: resource name may not be empty`);
  thing.metadata.name = String(thing.metadata.name);
  if (kind.namespaced) thing.metadata.namespace ??= namespace; else delete thing.metadata.namespace;
  return { kind, thing, from };
}
const KNOWN = new Set('Event StatefulSet DaemonSet Job CronJob PersistentVolume PersistentVolumeClaim StorageClass HorizontalPodAutoscaler ResourceQuota LimitRange PriorityClass PodDisruptionBudget'.split(' '));

// The same for a pod's spec, wherever it stands: in a pod, or in the template of what makes pods.
export function completePod(p: Spec | undefined, path: string, faults: string[]) {
  if (!p?.containers?.length) { faults.push(`${path}.containers: Required value`); return; }
  const seen = new Set<string>();
  for (const list of ['initContainers', 'containers'] as const) p[list]?.forEach((c, i) => {
    if (!c.name) faults.push(`${path}.${list}[${i}].name: Required value`);
    else if (seen.has(c.name)) faults.push(`${path}.${list}[${i}].name: Duplicate value: "${c.name}"`);
    seen.add(c.name);
    if (!c.image) faults.push(`${path}.${list}[${i}].image: Required value`);
    c.imagePullPolicy ??= /@|:(?!latest$)[^/]+$/.test(c.image ?? '') ? 'IfNotPresent' : 'Always';
    c.resources ??= {};
    for (const port of c.ports ?? []) port.protocol ??= 'TCP';
  });
  p.restartPolicy ??= 'Always'; p.terminationGracePeriodSeconds ??= 30; p.dnsPolicy ??= 'ClusterFirst'; p.schedulerName ??= 'default-scheduler';
  for (const check of PODS) check(p, path, faults);
}
// What may stand in a label. What is wrong with a value, or with a key, or null.
export const labelValue = (value: string) => value.length > 63 ? 'must be no more than 63 characters' : /^(([A-Za-z0-9][-A-Za-z0-9_.]*)?[A-Za-z0-9])?$/.test(value) ? null : "a valid label must be an empty string or consist of alphanumeric characters, '-', '_' or '.', and must start and end with an alphanumeric character (e.g. 'MyValue',  or 'my_value',  or '12345', regex used for validation is '(([A-Za-z0-9][-A-Za-z0-9_.]*)?[A-Za-z0-9])?')";
export function labelKey(key: string): string | null {
  const parts = key.split('/'), name = parts.at(-1)!;
  if (parts.length > 2) return "a valid label key must consist of alphanumeric characters, '-', '_' or '.', and must start and end with an alphanumeric character (e.g. 'MyName',  or 'my.name',  or '123-abc', regex used for validation is '([A-Za-z0-9][-A-Za-z0-9_.]*)?[A-Za-z0-9]') with an optional DNS subdomain prefix and '/' (e.g. 'example.com/MyName')";
  if (parts.length > 1 && !parts[0]) return 'prefix part must be non-empty';
  if (parts.length > 1 && !/^[a-z0-9]([-a-z0-9]*[a-z0-9])?(\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$/.test(parts[0])) return "prefix part a lowercase RFC 1123 subdomain must consist of lower case alphanumeric characters, '-' or '.', and must start and end with an alphanumeric character (e.g. 'example.com', regex used for validation is '[a-z0-9]([-a-z0-9]*[a-z0-9])?(\\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*')";
  if (!name) return 'name part must be non-empty';
  if (name.length > 63) return 'name part must be no more than 63 characters';
  return /^([A-Za-z0-9][-A-Za-z0-9_.]*)?[A-Za-z0-9]$/.test(name) ? null : "name part must consist of alphanumeric characters, '-', '_' or '.', and must start and end with an alphanumeric character (e.g. 'MyName',  or 'my.name',  or '123-abc', regex used for validation is '([A-Za-z0-9][-A-Za-z0-9_.]*)?[A-Za-z0-9]')";
}
export function checkLabels(labels: Record<string, unknown> | undefined, path: string, faults: string[]) {
  for (const [key, value] of Object.entries(labels ?? {}).sort(([a], [b]) => a < b ? -1 : 1)) for (const [what, why] of [[key, labelKey(key)], [String(value ?? ''), labelValue(String(value ?? ''))]] as const) if (why) faults.push(`${path}: Invalid value: "${what}": ${why}`);
}
// The defaults, and the checks that need the whole object. `had`: the object it takes the place of.
export function complete(k: Cluster, kind: Kind, thing: Thing, had?: Thing) {
  const faults: string[] = [], { metadata: meta } = thing, spec = (thing.spec ??= {} as Spec);
  // Roles and their bindings may be called almost anything (system:metrics-server).
  if (kind.group === 'rbac.authorization.k8s.io') { if (/[/%]|^\.\.?$/.test(meta.name)) faults.push(`metadata.name: Invalid value: "${meta.name}": may not contain '${/[/%]/.exec(meta.name)?.[0] ?? '..'}'`); }
  else if (!/^[a-z0-9]([-a-z0-9.]*[a-z0-9])?$/.test(meta.name)) faults.push(`metadata.name: Invalid value: "${meta.name}": a lowercase RFC 1123 subdomain must consist of lower case alphanumeric characters, '-' or '.', and must start and end with an alphanumeric character (e.g. 'example.com', regex used for validation is '[a-z0-9]([-a-z0-9]*[a-z0-9])?(\\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*')`);
  TYPES.tidy(kind, thing);
  checkLabels(meta.labels, 'metadata.labels', faults); checkLabels(spec.template?.metadata?.labels, 'spec.template.labels', faults);
  if (kind.kind === 'Service') checkLabels(spec.selector, 'spec.selector', faults);
  if (kind.namespaced && !find(k, 'Namespace', meta.namespace!)) throw new Refused(`Error from server (NotFound): namespaces "${meta.namespace}" not found`);
  const pod = (p: Spec | undefined, path: string) => completePod(p, path, faults);
  if (kind.kind === 'Pod') { pod(spec, 'spec'); const of = spec as Spec & { serviceAccountName?: string; serviceAccount?: string }; of.serviceAccountName ??= of.serviceAccount ?? 'default'; of.serviceAccount = of.serviceAccountName; }
  if (kind.kind === 'Deployment' || kind.kind === 'ReplicaSet') {
    const labels = spec.template?.metadata?.labels, selector = spec.selector as { matchLabels?: Record<string, string> } | undefined;
    if (!selector?.matchLabels) faults.push('spec.selector: Required value');
    else if (!Object.entries(selector.matchLabels).every(([key, value]) => labels?.[key] === value)) faults.push(`spec.template.metadata.labels: Invalid value: ${JSON.stringify(labels ?? {})}: \`selector\` does not match template \`labels\``);
    else if (had && stable(had.spec.selector) !== stable(selector)) faults.push(`spec.selector: Invalid value: ${JSON.stringify(selector)}: field is immutable`);
    pod(spec.template?.spec, 'spec.template.spec');
    spec.replicas ??= 1;
    if (kind.kind === 'Deployment') {
      spec.strategy ??= { type: 'RollingUpdate' }; spec.strategy.type ??= 'RollingUpdate';
      checkStrategy(spec.strategy, faults);
      spec.revisionHistoryLimit ??= 10; spec.progressDeadlineSeconds ??= 600;
    }
  }
  if (kind.kind === 'Pod' && had && !faults.length) {
    const kept = (t: Thing) => stable({ ...t.spec, nodeName: undefined, tolerations: undefined, terminationGracePeriodSeconds: undefined, activeDeadlineSeconds: undefined, initContainers: t.spec.initContainers?.map(c => ({ ...c, image: '' })), containers: t.spec.containers.map(c => ({ ...c, image: '' })) });
    // Those of the cluster itself were not all written out in full when they were made.
    const before = structuredClone({ ...had, run: undefined }), own = before.spec as Spec & { serviceAccountName?: string; serviceAccount?: string };
    completePod(own, 'spec', []); own.serviceAccountName ??= own.serviceAccount ?? 'default'; own.serviceAccount = own.serviceAccountName;
    if (kept(thing) !== kept(before)) faults.push('spec: Forbidden: pod updates may not change fields other than `spec.containers[*].image`,`spec.initContainers[*].image`,`spec.activeDeadlineSeconds`,`spec.tolerations` (only additions to existing tolerations),`spec.terminationGracePeriodSeconds` (allow it to be set to 1 if it was previously negative)');
  }
  COMPLETE[kind.kind]?.(k, thing, faults, had);
  if (kind.kind === 'Node') {
    if (!had) throw new Refused('Node をマニフェストから作ることは、練習用の環境ではできません（kubeadm join で足します）');
    for (const [i, t] of (spec.taints ?? []).entries()) {
      const at = `spec.taints[${i}]`, why = t.key ? labelKey(t.key) : 'name part must be non-empty', off = labelValue(String(t.value ?? ''));
      if (why) faults.push(`${at}.key: Invalid value: "${t.key ?? ''}": ${why}`);
      if (off) faults.push(`${at}.value: Invalid value: "${t.value}": ${off}`);
      if (!t.effect) faults.push(`${at}.effect: Required value`); else if (!['NoSchedule', 'PreferNoSchedule', 'NoExecute'].includes(t.effect)) faults.push(`${at}.effect: Unsupported value: "${t.effect}": supported values: "NoExecute", "NoSchedule", "PreferNoSchedule"`);
      if (spec.taints!.findIndex(o => o.key === t.key && o.effect === t.effect) < i) faults.push(`${at}: Duplicate value: {"key":"${t.key}","effect":"${t.effect}"}`);
    }
    if (!spec.taints?.length) delete spec.taints;
    if (!spec.unschedulable) delete spec.unschedulable;
  }
  if (thing.stringData) { thing.data = { ...thing.data, ...Object.fromEntries(Object.entries(thing.stringData).map(([key, value]) => [key, enc64(String(value))])) }; delete thing.stringData; }
  if (kind.kind === 'Secret') thing.type ??= 'Opaque';
  if (['ConfigMap', 'Secret', 'Namespace'].includes(kind.kind)) delete (thing as Partial<Thing>).spec;
  if (faults.length) throw new Refused(`The ${kind.kind} "${meta.name}" is invalid: ${faults.length > 1 ? `\n${faults.map(f => `* ${f}`).join('\n')}` : faults[0]}`);
  for (const admit of ADMISSION) admit(k, thing, had);
}
// How a Deployment changes its pods over: the defaults, and what does not go together.
function checkStrategy(strategy: Spec['strategy'], faults: string[]) {
  const at = 'spec.strategy.rollingUpdate', say = (which: string, value: unknown, why: string) => faults.push(`${at}.${which}: Invalid value: ${JSON.stringify(value)}: ${why}`);
  if (strategy.type !== 'RollingUpdate') {
    if (strategy.type !== 'Recreate') faults.push(`spec.strategy.type: Unsupported value: ${JSON.stringify(strategy.type)}: supported values: "Recreate", "RollingUpdate"`);
    else if (strategy.rollingUpdate) faults.push(`${at}: Forbidden: may not be specified when strategy \`type\` is 'Recreate'`); else delete strategy.rollingUpdate;
    return;
  }
  const { maxSurge, maxUnavailable } = strategy.rollingUpdate = { ...strategy.rollingUpdate, maxSurge: strategy.rollingUpdate?.maxSurge ?? '25%', maxUnavailable: strategy.rollingUpdate?.maxUnavailable ?? '25%' };
  for (const [which, value] of [['maxUnavailable', maxUnavailable], ['maxSurge', maxSurge]] as const) if (typeof value === 'string' && !/^\d+%$/.test(value)) say(which, value, `a valid percent string must be a numeric string followed by an ending '%' (e.g. '1%',  or '93%', regex used for validation is '[0-9]+%')`); else if (Number(value) < 0) say(which, value, 'must be greater than or equal to 0');
  if (parseInt(String(maxUnavailable)) === 0 && parseInt(String(maxSurge)) === 0) say('maxUnavailable', maxUnavailable, 'may not be 0 when `maxSurge` is 0');
  if (/%$/.test(String(maxUnavailable)) && parseInt(String(maxUnavailable)) > 100) say('maxUnavailable', maxUnavailable, 'must not be greater than 100%');
}
// Counted up whenever what is asked for changes (metadata.generation), whoever changed it; for the kinds of which the server counts it.
export function count(t: Thing) {
  if (/^(ConfigMap|Secret|Namespace|Node|Service|ServiceAccount|PersistentVolume|PersistentVolumeClaim|Event|EndpointSlice|LimitRange|ResourceQuota|HorizontalPodAutoscaler|StorageClass|CSIDriver|VolumeAttachment|Lease|ControllerRevision|CertificateSigningRequest)$|Role(Binding)?$/.test(t.kind)) return;
  // To put a pod on a node is no change of that kind.
  const now = hashOf(t.kind === 'Pod' ? { ...t.spec, nodeName: null } : t.spec ?? beside(t)), aside = t.aside ??= {}, { metadata: meta } = t;
  if (meta.generation === undefined) meta.generation = 1; else if (aside.asked !== undefined && aside.asked !== now) meta.generation++;
  aside.asked = now;
}
export const LAST = 'kubectl.kubernetes.io/last-applied-configuration';
const plainly = (thing: Thing): Obj => { const { run: _, aside: _a, status: _s, ...rest } = thing; return JSON.parse(JSON.stringify(rest)) as Obj; };
// What `apply` keeps of a file on the object, as kubectl writes it: in the order of the alphabet, with a line's end.
export const lastOf = (thing: Thing) => { const { [LAST]: _, ...annotations } = thing.metadata.annotations ?? {}; return `${stable({ ...plainly(thing), metadata: { ...thing.metadata, annotations } })}\n`; };
// Notes that the controllers write; they would put them back when they are taken away.
const THEIRS = /^(deployment|pv|volume(\.beta)?)\.kubernetes\.io\//;
// Puts an object into the cluster in the way of apply, create or replace (`upgrade`: helm's, which leaves the labels and notes of others), and says what became of it. `dry`: only what would become of it, in `thing`.
export function put(k: Cluster, { kind, thing }: Read, how: 'apply' | 'create' | 'replace' | 'upgrade', dry = false): 'created' | 'configured' | 'unchanged' | 'replaced' {
  const had = find(k, kind.kind, thing.metadata.name, thing.metadata.namespace), said = structuredClone(thing);
  if (said.metadata.annotations?.[LAST]) delete said.metadata.annotations[LAST];
  if (had && how === 'create') throw new Refused(`Error from server (AlreadyExists): ${kind.plural}${kind.group ? `.${kind.group}` : ''} "${thing.metadata.name}" already exists`);
  if (had?.metadata.deletionTimestamp && how !== 'replace' && how !== 'upgrade') throw new Refused(`Error from server (AlreadyExists): object is being deleted: ${kind.plural} "${thing.metadata.name}" already exists`);
  let same = false;
  if (how === 'apply') {
    const words = lastOf(said);
    if (had) {
      // What the server alone writes says nothing in a file.
      const now = plainly(said), live = plainly(had), old = JSON.parse(had.metadata.annotations?.[LAST] ?? 'null') as Obj | null;
      for (const doc of [now, old]) if (doc) { delete doc.status; const { creationTimestamp: _c, uid: _u, resourceVersion: _r, generation: _g, managedFields: _m, ...meta } = (doc.metadata ?? {}) as Obj; if (isMap(meta.annotations) && !Object.keys(meta.annotations).length) delete meta.annotations; doc.metadata = meta; }
      if (!old) WARNED.push(`resource ${kind.plural}${kind.group ? `.${kind.group}` : ''}/${thing.metadata.name} is missing the ${LAST} annotation which is required by kubectl apply. kubectl apply should only be used on resources created declaratively by either kubectl create --save-config or kubectl apply. The missing annotation will be patched automatically.`);
      const next = applied(live, old, now, !/\./.test(kind.group) || kind.group.endsWith('k8s.io'));
      same = stable(next) === stable(live) && stable(old) === stable(now);
      for (const key of Object.keys(thing)) delete (thing as unknown as Obj)[key];
      Object.assign(thing, next);
    }
    thing.metadata.annotations = { ...thing.metadata.annotations };
    delete thing.metadata.annotations[LAST];
    complete(k, kind, thing, had);
    thing.metadata.annotations = { ...thing.metadata.annotations, [LAST]: words };
  } else complete(k, kind, thing, had);
  if (dry) { if (had) thing.aside = { asked: had.aside?.asked ?? null }; count(thing); return !had ? 'created' : same ? 'unchanged' : 'configured'; }
  if (!had) { add(k, thing); count(thing); thing.status ??= {}; step(k); return 'created'; }
  const meta: Meta = how === 'apply' ? thing.metadata : { ...had.metadata, labels: thing.metadata.labels ?? (how === 'replace' ? undefined : had.metadata.labels), annotations: { ...(how === 'replace' ? Object.fromEntries(Object.entries(had.metadata.annotations ?? {}).filter(([key]) => THEIRS.test(key))) : had.metadata.annotations), ...thing.metadata.annotations }, ...(had.metadata.finalizers && { finalizers: thing.metadata.finalizers }) };
  const before = beside(had), after = beside(thing), was = had.spec;
  if (thing.spec) had.spec = kind.kind === 'Pod' ? { ...thing.spec, nodeName: had.spec.nodeName } : thing.spec;
  if (thing.data || had.data) had.data = thing.data;
  for (const key of Object.keys(before)) if (!(key in after)) delete (had as unknown as Obj)[key];
  Object.assign(had, after);
  had.metadata = meta;
  if (kind.kind === 'Pod') swap(k, had, was);
  count(had);
  // The last finalizer taken off something that is being deleted.
  if (meta.deletionTimestamp && 'finalizers' in meta && !meta.finalizers?.length) k.things = k.things.filter(t => t !== had);
  step(k);
  return how === 'replace' ? 'replaced' : same ? 'unchanged' : 'configured';
}
// The fields of an object beside its spec and its data (rules, roleRef, provisioner).
const beside = (thing: Thing): Obj => { const { apiVersion: _, kind: _k, metadata: _m, spec: _s, status: _t, data: _d, run: _r, aside: _a, ...rest } = thing; return JSON.parse(JSON.stringify(rest)) as Obj; };
// An object as -o yaml and -o json show it: without what only this model keeps.
export function plainThing(thing: Thing): Obj {
  const { run, aside: _, ...rest } = thing;
  const out = JSON.parse(JSON.stringify(rest)) as Obj;
  if (isMap(out.status) && !Object.keys(out.status).length) delete out.status;
  if (run?.containers.length && thing.status) {
    const time = (at: number) => iso(at), over = (last: NonNullable<Box['last']>) => ({ terminated: { exitCode: last.exit, finishedAt: time(last.to), reason: last.reason, startedAt: time(last.from) } });
    const told = (list: Container[], boxes: Box[]) => list.map((c, i) => { const box = boxes[i]; return { image: c.image, ...(box?.last && box.state !== 'terminated' && { lastState: over(box.last) }), name: c.name, ready: box?.ready ?? false, restartCount: box?.restarts ?? 0, started: box?.started ?? false,
      state: box?.state === 'running' ? { running: { startedAt: time(box.since) } } : box?.state === 'terminated' && box.last ? over(box.last) : { waiting: { ...(box?.message && { message: box.message }), reason: box?.reason ?? 'ContainerCreating' } } }; });
    out.status = { ...out.status as object, containerStatuses: told(thing.spec.containers, run.containers), ...(run.init && { initContainerStatuses: told(thing.spec.initContainers ?? [], run.init) }) } as unknown as Obj;
  }
  return out;
}
