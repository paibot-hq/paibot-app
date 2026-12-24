// What the API server makes of a manifest: the fields it knows, the ones that must be there, the defaults it fills in. The words of the
// errors follow the real ones. Only the kinds and fields that the lessons use; a field that Kubernetes has and this does not is told so.
import { add, all, apiVersion, find, KINDS, nextNodePort, nextServiceIp, step, type Cluster, type Kind, type Meta, type Spec, type Thing } from './cluster.ts';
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
// Admission: run on every object of every kind before it goes in; throws Refused.
export const ADMISSION: ((k: Cluster, thing: Thing, had?: Thing) => void)[] = [];
export const SHAPES: Record<string, Shape> = {
  Pod: { ...TOP, spec: POD },
  Deployment: { ...TOP, spec: { ...names('replicas minReadySeconds revisionHistoryLimit progressDeadlineSeconds paused'), selector: names('matchLabels matchExpressions'), strategy: { type: null, rollingUpdate: names('maxSurge maxUnavailable') }, template: TEMPLATE } },
  ReplicaSet: { ...TOP, spec: { ...names('replicas minReadySeconds'), selector: names('matchLabels matchExpressions'), template: TEMPLATE } },
  Service: { ...TOP, spec: { ...names('type selector clusterIP clusterIPs externalName sessionAffinity externalTrafficPolicy internalTrafficPolicy ipFamilies ipFamilyPolicy'), ports: names('name port targetPort nodePort protocol appProtocol') } },
  ConfigMap: { ...TOP, data: null, binaryData: null, immutable: null },
  Secret: { ...TOP, data: null, stringData: null, type: null, immutable: null },
  Namespace: { ...TOP, spec: null },
};
const isMap = (value: unknown): value is Obj => !!value && typeof value === 'object' && !Array.isArray(value);
function unknownFields(value: Value, shape: Shape, path: string, out: string[]) {
  if (Array.isArray(value)) { value.forEach((one, i) => unknownFields(one, shape, `${path}[${i}]`, out)); return; }
  if (isMap(value)) for (const [key, inner] of Object.entries(value)) { const at = path ? `${path}.${key}` : key; if (!(key in shape)) out.push(at); else if (shape[key]) unknownFields(inner, shape[key]!, at, out); }
}
// Where a list or a map stands in place of the other.
function wrongType(value: Obj): string | null {
  const spec = isMap(value.spec) ? value.spec : {}, pod = value.kind === 'Pod' ? spec : isMap(spec.template) && isMap(spec.template.spec) ? spec.template.spec : {};
  if ('replicas' in spec && typeof spec.replicas !== 'number') return 'json: cannot unmarshal string into Go struct field DeploymentSpec.spec.replicas of type int32';
  if ('containers' in pod && !Array.isArray(pod.containers)) return 'json: cannot unmarshal object into Go struct field PodSpec.spec.template.spec.containers of type []v1.Container';
  if ('ports' in spec && !Array.isArray(spec.ports)) return 'json: cannot unmarshal object into Go struct field ServiceSpec.spec.ports of type []v1.ServicePort';
  return null;
}

export interface Read { kind: Kind; thing: Thing }
// One document of a manifest as an object, or what the server says against it. `from`: the file, for the words of the error.
export function readThing(value: Value, from: string, namespace: string): Read {
  const about = `error when creating "${from}"`;
  if (!isMap(value)) throw new Refused(`error: error validating "${from}": error validating data: invalid object to validate; if you choose to ignore these errors, turn validation off with --validate=false`);
  const missing = ['apiVersion', 'kind'].filter(field => !value[field]);
  if (missing.length) throw new Refused(`error: error validating "${from}": error validating data: ${missing.length > 1 ? '[apiVersion not set, kind not set]' : `${missing[0]} not set`}; if you choose to ignore these errors, turn validation off with --validate=false`);
  const kind = KINDS.find(k => k.kind === value.kind);
  if (!kind || apiVersion(kind) !== value.apiVersion) {
    if (!kind && /^[A-Z]/.test(String(value.kind)) && KNOWN.has(String(value.kind))) throw new Refused(`${value.kind} は、この練習用の環境ではまだ使えません`);
    throw new Refused(`error: resource mapping not found for name: "${isMap(value.metadata) ? value.metadata.name ?? '' : ''}" namespace: "${isMap(value.metadata) ? value.metadata.namespace ?? '' : ''}" from "${from}": no matches for kind "${value.kind}" in version "${value.apiVersion}"\nensure CRDs are installed first`);
  }
  const wrong = wrongType(value);
  const handled = `Error from server (BadRequest): ${about}: ${kind.kind} in version "${kind.version}" cannot be handled as a ${kind.kind}: `;
  if (wrong) throw new Refused(handled + wrong);
  const odd: string[] = [];
  unknownFields(value, SHAPES[kind.kind], '', odd);
  if (odd.length) throw new Refused(`${handled}strict decoding error: ${odd.map(field => `unknown field "${field}"`).join(', ')}`);
  const thing = structuredClone(value) as unknown as Thing;
  if (!isMap(value.metadata) || !value.metadata.name) throw new Refused(`error: ${about}: resource name may not be empty`);
  thing.metadata.name = String(thing.metadata.name);
  if (kind.namespaced) thing.metadata.namespace ??= namespace; else delete thing.metadata.namespace;
  return { kind, thing };
}
const KNOWN = new Set('StatefulSet DaemonSet Job CronJob Ingress NetworkPolicy PersistentVolume PersistentVolumeClaim StorageClass Role RoleBinding ClusterRole ClusterRoleBinding ServiceAccount HorizontalPodAutoscaler Gateway HTTPRoute GatewayClass ResourceQuota LimitRange PriorityClass PodDisruptionBudget CustomResourceDefinition'.split(' '));

// The defaults, and the checks that need the whole object. `had`: the object it takes the place of.
export function complete(k: Cluster, kind: Kind, thing: Thing, had?: Thing) {
  const faults: string[] = [], { metadata: meta } = thing, spec = (thing.spec ??= {} as Spec);
  if (!/^[a-z0-9]([-a-z0-9.]*[a-z0-9])?$/.test(meta.name)) faults.push(`metadata.name: Invalid value: "${meta.name}": a lowercase RFC 1123 subdomain must consist of lower case alphanumeric characters, '-' or '.', and must start and end with an alphanumeric character (e.g. 'example.com', regex used for validation is '[a-z0-9]([-a-z0-9]*[a-z0-9])?(\\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*')`);
  if (kind.namespaced && !find(k, 'Namespace', meta.namespace!)) throw new Refused(`Error from server (NotFound): namespaces "${meta.namespace}" not found`);
  const pod = (p: Spec | undefined, path: string) => {
    if (!p?.containers?.length) { faults.push(`${path}.containers: Required value`); return; }
    p.containers.forEach((c, i) => {
      if (!c.name) faults.push(`${path}.containers[${i}].name: Required value`);
      if (!c.image) faults.push(`${path}.containers[${i}].image: Required value`);
      c.imagePullPolicy ??= /:(?!latest$)[^/]+$/.test(c.image ?? '') ? 'IfNotPresent' : 'Always';
      c.resources ??= {};
      for (const port of c.ports ?? []) port.protocol ??= 'TCP';
    });
    p.restartPolicy ??= 'Always'; p.terminationGracePeriodSeconds ??= 30; p.dnsPolicy ??= 'ClusterFirst'; p.schedulerName ??= 'default-scheduler';
  };
  if (kind.kind === 'Pod') pod(spec, 'spec');
  if (kind.kind === 'Deployment' || kind.kind === 'ReplicaSet') {
    const labels = spec.template?.metadata?.labels, selector = spec.selector as { matchLabels?: Record<string, string> } | undefined;
    if (!selector?.matchLabels) faults.push('spec.selector: Required value');
    else if (!Object.entries(selector.matchLabels).every(([key, value]) => labels?.[key] === value)) faults.push(`spec.template.metadata.labels: Invalid value: ${JSON.stringify(labels ?? {})}: \`selector\` does not match template \`labels\``);
    else if (had && JSON.stringify(had.spec.selector) !== JSON.stringify(selector)) faults.push(`spec.selector: Invalid value: ${JSON.stringify(selector)}: field is immutable`);
    pod(spec.template?.spec, 'spec.template.spec');
    spec.replicas ??= 1;
    if (kind.kind === 'Deployment') {
      spec.strategy ??= { type: 'RollingUpdate' }; spec.strategy.type ??= 'RollingUpdate';
      if (spec.strategy.type === 'RollingUpdate') spec.strategy.rollingUpdate = { maxSurge: '25%', maxUnavailable: '25%', ...spec.strategy.rollingUpdate };
      spec.revisionHistoryLimit ??= 10; spec.progressDeadlineSeconds ??= 600;
    }
  }
  if (kind.kind === 'Service') {
    spec.type ??= 'ClusterIP';
    if (!spec.ports?.length) faults.push('spec.ports: Required value');
    (spec.ports ?? []).forEach((port, i) => {
      if (!port.port) faults.push(`spec.ports[${i}].port: Required value`);
      if (!port.name && spec.ports.length > 1) faults.push(`spec.ports[${i}].name: Required value`);
      port.protocol ??= 'TCP'; port.targetPort ??= port.port;
      if (spec.type !== 'ClusterIP') port.nodePort ??= had?.spec.ports.find(one => one.port === port.port)?.nodePort ?? nextNodePort(k); else delete port.nodePort;
      if (port.nodePort && (port.nodePort < 30000 || port.nodePort > 32767)) faults.push(`spec.ports[${i}].nodePort: Invalid value: ${port.nodePort}: provided port is not in the valid range. The range of valid ports is 30000-32767`);
      else if (port.nodePort && all(k, 'Service').some(s => s !== had && s.spec.ports.some(other => other.nodePort === port.nodePort))) faults.push(`spec.ports[${i}].nodePort: Invalid value: ${port.nodePort}: provided port is already allocated`);
    });
    spec.clusterIP = had?.spec.clusterIP ?? spec.clusterIP ?? nextServiceIp(k);
  }
  if (kind.kind === 'Pod' && had && !faults.length) {
    const kept = (t: Thing) => JSON.stringify({ ...t.spec, nodeName: undefined, containers: t.spec.containers.map(c => ({ ...c, image: '' })) });
    if (kept(thing) !== kept(had)) faults.push('spec: Forbidden: pod updates may not change fields other than `spec.containers[*].image`,`spec.initContainers[*].image`,`spec.activeDeadlineSeconds`,`spec.tolerations` (only additions to existing tolerations),`spec.terminationGracePeriodSeconds` (allow it to be set to 1 if it was previously negative)');
  }
  COMPLETE[kind.kind]?.(k, thing, faults, had);
  if (thing.stringData) { thing.data = { ...thing.data, ...Object.fromEntries(Object.entries(thing.stringData).map(([key, value]) => [key, btoa(String(value))])) }; delete thing.stringData; }
  if (kind.kind === 'Secret') thing.type ??= 'Opaque';
  if (['ConfigMap', 'Secret', 'Namespace'].includes(kind.kind)) delete (thing as Partial<Thing>).spec;
  if (faults.length) throw new Refused(`The ${kind.kind} "${meta.name}" is invalid: ${faults.length > 1 ? `\n${faults.map(f => `* ${f}`).join('\n')}` : faults[0]}`);
  for (const admit of ADMISSION) admit(k, thing, had);
}
const LAST = 'kubectl.kubernetes.io/last-applied-configuration';
// Puts an object into the cluster in the way of apply, create or replace, and says what became of it.
export function put(k: Cluster, { kind, thing }: Read, how: 'apply' | 'create' | 'replace', dry = false): 'created' | 'configured' | 'unchanged' | 'replaced' {
  const had = find(k, kind.kind, thing.metadata.name, thing.metadata.namespace), said = structuredClone(thing);
  if (had && how === 'create') throw new Refused(`Error from server (AlreadyExists): ${kind.plural}${kind.group ? `.${kind.group}` : ''} "${thing.metadata.name}" already exists`);
  if (had?.metadata.deletionTimestamp) throw new Refused(`Error from server (AlreadyExists): object is being deleted: ${kind.plural} "${thing.metadata.name}" already exists`);
  // apply keeps what the manifest leaves out and did not say before either: the number set by hand (kubectl scale).
  if (had && how === 'apply') {
    const before = JSON.parse(had.metadata.annotations?.[LAST] ?? 'null') as Thing | null;
    if (thing.spec && had.spec.replicas !== undefined && thing.spec.replicas === undefined && before?.spec?.replicas === undefined) thing.spec.replicas = had.spec.replicas;
  }
  complete(k, kind, thing, had);
  if (how === 'apply') thing.metadata.annotations = { ...thing.metadata.annotations, [LAST]: JSON.stringify(said) };
  if (dry) return had ? 'configured' : 'created';
  if (!had) { add(k, thing); thing.status ??= {}; step(k); return 'created'; }
  const meta: Meta = { ...had.metadata, labels: thing.metadata.labels ?? had.metadata.labels, annotations: { ...had.metadata.annotations, ...thing.metadata.annotations } };
  const same = JSON.stringify([had.spec && writeYaml(shown(had.spec)), had.data, had.metadata.labels]) === JSON.stringify([thing.spec && writeYaml(shown(kind.kind === 'Pod' ? { ...thing.spec, nodeName: had.spec.nodeName } : thing.spec)), thing.data, meta.labels]);
  if (thing.spec) had.spec = kind.kind === 'Pod' ? { ...thing.spec, nodeName: had.spec.nodeName } : thing.spec;
  if (thing.data || had.data) had.data = thing.data;
  had.metadata = meta;
  step(k);
  return how === 'replace' ? 'replaced' : same ? 'unchanged' : 'configured';
}
const shown = (spec: Spec) => JSON.parse(JSON.stringify(spec)) as Obj;
// An object as -o yaml and -o json show it: without what only this model keeps.
export function plainThing(thing: Thing): Obj {
  const { run, ...rest } = thing;
  const out = JSON.parse(JSON.stringify(rest)) as Obj;
  if (run && thing.status) out.status = { ...(out.status as Obj), containerStatuses: thing.spec.containers.map((c, i) => { const box = run.containers[i]; return { image: c.image, name: c.name, ready: box?.ready ?? false, restartCount: box?.restarts ?? 0, state: { [box?.state ?? 'waiting']: box?.reason ? { reason: box.reason, ...(box.exit !== undefined && box.state === 'terminated' && { exitCode: box.exit }) } : {} } }; }) };
  return out;
}
