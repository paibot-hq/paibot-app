// CustomResourceDefinitions: kinds that a cluster is taught while it runs, with the schema that their objects are checked against. And a made-up operator,
// `website-operator`, whose pod looks at objects of the kind Website and makes a Deployment and a Service out of each: without the pod nothing happens.
import { add, addKind, all, CONTROLLERS, find, IMAGES, isReady, iso, KINDS, remove, SYNC, tell, type Cluster, type Kind, type Selector, type Thing } from './cluster.ts';
import { allowed, asAccount } from './access.ts';
import { CUSTOM } from './explain.ts';
import { REMOTE } from './kubectl.ts';
import { complete, COMPLETE, names, plainThing, Refused, SHAPES, TOP, type Shape } from './manifest.ts';
import { AGE, age, eventsOf, field, jsonPath, lines, NAME, notes, REPORTS, TABLES, type Column } from './print.ts';
import { writeYaml, type Obj, type Value } from './yaml.ts';

addKind('CustomResourceDefinition', 'customresourcedefinitions', 'crd,crds', 'apiextensions.k8s.io', { namespaced: false });
SHAPES.CustomResourceDefinition = { ...TOP, spec: { ...names('conversion group scope preserveUnknownFields'), names: names('categories kind listKind plural shortNames singular'), versions: { ...names('name served storage schema subresources deprecated deprecationWarning selectableFields'), additionalPrinterColumns: names('name type jsonPath description format priority') } } };
interface Column_ { name: string; type: string; jsonPath: string; priority?: number }
interface Version { name: string; served: boolean; storage: boolean; schema?: { openAPIV3Schema?: Obj }; additionalPrinterColumns?: Column_[]; subresources?: Obj; deprecated?: boolean }
interface Definition { group: string; scope: string; names: { kind: string; listKind?: string; plural: string; singular?: string; shortNames?: string[]; categories?: string[] }; versions: Version[] }
const defined = (t: Thing) => t.spec as unknown as Definition;
const isMap = (value: unknown): value is Obj => !!value && typeof value === 'object' && !Array.isArray(value);

COMPLETE.CustomResourceDefinition = (_k, thing, faults, had) => {
  const spec = defined(thing), own = spec.names ?? {};
  for (const [key, value] of [['group', spec.group], ['names.kind', own.kind], ['names.plural', own.plural]] as const) if (!value) faults.push(`spec.${key}: Required value`);
  if (!spec.scope) faults.push('spec.scope: Required value'); else if (!['Cluster', 'Namespaced'].includes(spec.scope)) faults.push(`spec.scope: Unsupported value: "${spec.scope}": supported values: "Cluster", "Namespaced"`);
  if (spec.group && own.plural && thing.metadata.name !== `${own.plural}.${spec.group}`) faults.push(`metadata.name: Invalid value: "${thing.metadata.name}": must be spec.names.plural+"."+spec.group`);
  if (own.plural && own.plural !== own.plural.toLowerCase()) faults.push(`spec.names.plural: Invalid value: "${own.plural}": a DNS-1035 label must consist of lower case alphanumeric characters or '-', start with an alphabetic character, and end with an alphanumeric character (e.g. 'my-name',  or 'abc-123', regex used for validation is '[a-z]([-a-z0-9]*[a-z0-9])?')`);
  if (!spec.versions?.length) faults.push('spec.versions: Invalid value: []: must have exactly one version marked as storage version');
  else if (spec.versions.filter(v => v.storage).length !== 1) faults.push(`spec.versions: Invalid value: ${JSON.stringify(spec.versions.map(v => ({ name: v.name, served: !!v.served, storage: !!v.storage })))}: must have exactly one version marked as storage version`);
  (spec.versions ?? []).forEach((v, i) => {
    const schema = v.schema?.openAPIV3Schema, path = `spec.versions[${i}]`;
    if (!v.name) faults.push(`${path}.name: Required value`);
    if (!schema) { faults.push(`${path}.schema.openAPIV3Schema: Required value: schemas are required`); return; }
    if (schema.type !== 'object') faults.push(`${path}.schema.openAPIV3Schema.type: ${schema.type ? `Invalid value: "${schema.type as string}"` : 'Required value'}: must be object at the root`);
    const walk = (s: Obj, at: string) => {
      if ('x-kubernetes-validations' in s) throw new Refused(`${at}.x-kubernetes-validations: CEL の検査は、練習用の環境では使えません`);
      if (!s.type && !s['x-kubernetes-int-or-string'] && !s['x-kubernetes-preserve-unknown-fields']) faults.push(`${at}.type: Required value: must not be empty for specified object fields`);
      if (s.type === 'array' && !isMap(s.items)) faults.push(`${at}.items: Required value: must be specified`);
      for (const [name, inner] of Object.entries((s.properties ?? {}) as Record<string, Obj>)) if (isMap(inner)) walk(inner, `${at}.properties[${name}]`);
      if (isMap(s.items)) walk(s.items, `${at}.items`);
    };
    for (const [name, inner] of Object.entries((schema.properties ?? {}) as Record<string, Obj>)) if (isMap(inner)) walk(inner, `${path}.schema.openAPIV3Schema.properties[${name}]`);
  });
  if (faults.length) return;
  if (KINDS.some(one => one.kind === own.kind && !mine.includes(one)) || KINDS.some(one => one.plural === own.plural && !mine.includes(one))) throw new Refused(`${own.kind}: もとからある種類と同じ名前の種類は、練習用の環境では作れません`);
  if (had && (defined(had).group !== spec.group || defined(had).names.kind !== own.kind || defined(had).scope !== spec.scope)) faults.push('spec: Invalid value: group, scope and names.kind: field is immutable');
  own.singular ??= own.kind.toLowerCase(); own.listKind ??= `${own.kind}List`;
  if (!had) { const now = iso(_k.at); thing.status = { acceptedNames: { ...own }, conditions: [{ lastTransitionTime: now, message: 'no conflicts found', reason: 'NoConflicts', status: 'True', type: 'NamesAccepted' }, { lastTransitionTime: now, message: 'the initial names have been accepted', reason: 'InitialNamesAccepted', status: 'True', type: 'Established' }], storedVersions: spec.versions.filter(v => v.storage).map(v => v.name) } as unknown as Thing['status']; }
};
TABLES.CustomResourceDefinition = { columns: [NAME, ['CREATED AT', t => t.metadata.creationTimestamp]] };

// ---- The kinds of the cluster that is looked at now ----
// The list of kinds belongs to the program, the definitions to a cluster: before anything reads the list, it is brought in line with that cluster.
let mine: Kind[] = [], from: unknown[] = [];
const versionOf = (spec: Definition, name?: string) => spec.versions.find(v => v.name === name) ?? spec.versions.find(v => v.served && v.storage) ?? spec.versions.find(v => v.served)!;
function sync(k: Cluster) {
  // Those of the Gateway API are ./gateway.ts's, which knows their kinds better than a schema tells.
  const crds = all(k, 'CustomResourceDefinition').filter(t => defined(t).group !== 'gateway.networking.k8s.io'), now = crds.map(t => t.spec);
  if (now.length !== from.length || now.some((spec, i) => spec !== from[i])) {
    for (const one of mine) { const at = KINDS.indexOf(one); if (at >= 0) KINDS.splice(at, 1); if (!crds.some(t => defined(t).names.kind === one.kind)) for (const table of [SHAPES, COMPLETE, TABLES, REPORTS] as Record<string, unknown>[]) delete table[one.kind]; }
    from = now;
    mine = crds.flatMap(t => {
      const spec = defined(t), first = versionOf(spec), { kind, plural, shortNames = [], singular } = spec.names;
      SHAPES[kind] = { ...names('apiVersion kind'), metadata: TOP.metadata, ...(shapeOf(first.schema!.openAPIV3Schema!) ?? {}) };
      COMPLETE[kind] = (k_, thing, faults) => check(k_, spec, thing, faults);
      TABLES[kind] = tableOf(first); REPORTS[kind] = report;
      return [first, ...spec.versions.filter(v => v.served && v !== first)].map(v => ({ kind, plural, short: [...shortNames, ...(singular && singular !== kind.toLowerCase() ? [singular] : [])], group: spec.group, version: v.name, namespaced: spec.scope === 'Namespaced' }));
    });
    KINDS.push(...mine);
  }
  // Without its definition an object cannot be, nor what belongs to it.
  const groups = new Set(mine.map(one => `${one.group} ${one.kind}`));
  for (const t of k.things) { const [group, version] = t.apiVersion.split('/'); if (version && group.includes('.') && !group.endsWith('k8s.io') && !groups.has(`${group} ${t.kind}`)) remove(k, t); }
}
SYNC.push(sync);
CONTROLLERS.push(k => { sync(k); });
const shapeOf = (schema: Obj): Shape | null => {
  if (schema['x-kubernetes-preserve-unknown-fields'] || (schema.type === 'object' && !isMap(schema.properties)) || schema.additionalProperties) return null;
  if (isMap(schema.items)) return shapeOf(schema.items);
  return isMap(schema.properties) ? Object.fromEntries(Object.entries(schema.properties as Record<string, Obj>).map(([name, inner]) => [name, shapeOf(inner)])) : null;
};
CUSTOM.schema = (k, kind) => { if (!mine.includes(kind)) return null; const t = all(k, 'CustomResourceDefinition').find(one => defined(one).names.kind === kind.kind); return t ? versionOf(defined(t), kind.version).schema!.openAPIV3Schema! : null; };

// ---- Checks against the schema, in the server's words ----
const typeName = (value: Value) => value === null ? 'null' : Array.isArray(value) ? 'array' : typeof value === 'number' ? Number.isInteger(value) ? 'integer' : 'number' : typeof value;
function check(k: Cluster, spec: Definition, thing: Thing, faults: string[]) {
  const version = versionOf(spec, thing.apiVersion.split('/')[1]), schema = version.schema!.openAPIV3Schema!, props = (schema.properties ?? {}) as Record<string, Obj>, doc = thing as unknown as Obj;
  thing.apiVersion = `${spec.group}/${versionOf(spec).name}`;
  // The common part gives every object a spec: here it is only there when it was written, or the schema has a default in it.
  if (isMap(doc.spec) && !Object.keys(doc.spec).length && (!props.spec || (schema.required as string[] | undefined)?.includes('spec'))) delete doc.spec;
  if (version.subresources?.status !== undefined) delete doc.status;
  for (const name of (schema.required ?? []) as string[]) if (doc[name] === undefined) faults.push(`${name}: Required value`);
  for (const [name, inner] of Object.entries(props)) if (!['apiVersion', 'kind', 'metadata', 'status'].includes(name) && doc[name] !== undefined) doc[name] = fits(inner, doc[name], name, faults);
}
function fits(s: Obj, value: Value, path: string, faults: string[]): Value {
  const said = JSON.stringify(value), bad = (words: string) => { faults.push(`${path}: Invalid value: ${said}: ${path} in body ${words}`); return value; };
  if (s['x-kubernetes-int-or-string'] ? !['integer', 'string'].includes(typeName(value)) : s.type && typeName(value) !== s.type && !(s.type === 'number' && typeName(value) === 'integer') && !(value === null && s.nullable)) { faults.push(`${path}: Invalid value: "${typeName(value)}": ${path} in body must be of type ${s['x-kubernetes-int-or-string'] ? 'integer,string' : String(s.type)}: "${typeName(value)}"`); return value; }
  if (Array.isArray(s.enum) && !s.enum.includes(value)) { faults.push(`${path}: Unsupported value: ${said}: supported values: ${s.enum.map(one => JSON.stringify(one)).join(', ')}`); return value; }
  if (typeof value === 'number') { if (s.minimum !== undefined && value < Number(s.minimum)) return bad(`should be greater than or equal to ${String(s.minimum)}`); if (s.maximum !== undefined && value > Number(s.maximum)) return bad(`should be less than or equal to ${String(s.maximum)}`); }
  if (typeof value === 'string') {
    if (s.pattern !== undefined && !new RegExp(String(s.pattern)).test(value)) return bad(`should match '${String(s.pattern)}'`);
    if (s.minLength !== undefined && value.length < Number(s.minLength)) return bad(`should be at least ${String(s.minLength)} chars long`);
    if (s.maxLength !== undefined && value.length > Number(s.maxLength)) { faults.push(`${path}: Too long: may not be more than ${String(s.maxLength)} bytes`); return value; }
  }
  if (Array.isArray(value)) { if (s.minItems !== undefined && value.length < Number(s.minItems)) return bad(`should have at least ${String(s.minItems)} items`); return isMap(s.items) ? value.map((one, i) => fits(s.items as Obj, one, `${path}[${i}]`, faults)) : value; }
  if (!isMap(value)) return value;
  const props = (s.properties ?? {}) as Record<string, Obj>, out: Obj = {};
  for (const [name, one] of Object.entries(value)) out[name] = props[name] ? fits(props[name], one, `${path}.${name}`, faults) : isMap(s.additionalProperties) ? fits(s.additionalProperties, one, `${path}.${name}`, faults) : one;
  for (const [name, inner] of Object.entries(props)) if (out[name] === undefined && inner.default !== undefined) out[name] = structuredClone(inner.default);
  for (const name of (s.required ?? []) as string[]) if (out[name] === undefined) faults.push(`${path}.${name}: Required value`);
  return out;
}

// ---- What get and describe show ----
const tableOf = ({ additionalPrinterColumns: own }: Version): { columns: Column[]; wide?: Column[] } => {
  const cell = (c: Column_): Column => [c.name.toUpperCase(), (t, k) => { const text = jsonPath(`{${c.jsonPath.startsWith('.') ? '' : '.'}${c.jsonPath}}`, plainThing(t)); return text === '' ? '<none>' : c.type === 'date' ? age(k.at - Date.parse(text)) : text; }];
  return own?.length ? { columns: [NAME, ...own.filter(c => !c.priority).map(cell)], wide: own.filter(c => c.priority).map(cell) } : { columns: [NAME, AGE] };
};
const title = (key: string) => key === 'uid' ? 'UID' : key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, c => c.toUpperCase()).replace(/\bIP\b|\bIp\b/g, 'IP');
const tree = (value: Obj, pad: string): string => {
  const keys = Object.keys(value).sort(), wide = Math.max(0, ...keys.filter(key => !isMap(value[key]) && !Array.isArray(value[key])).map(key => title(key).length)) + 3;
  return keys.map(key => { const one = value[key], name = `${pad}${title(key)}:`; return isMap(one) ? `${name}\n${tree(one, `${pad}  `)}` : Array.isArray(one) ? `${name}\n${one.map(item => isMap(item) ? tree(item, `${pad}  `) : `${pad}  ${String(item)}\n`).join('')}` : `${name.padEnd(pad.length + wide)}${String(one ?? '')}\n`; }).join('');
};
function report(k: Cluster, t: Thing): string {
  const { apiVersion: version, kind, metadata, ...rest } = plainThing(t), { name: _, namespace: _n, labels: _l, annotations: _a, ...meta } = metadata as Obj, w = 14;
  return field('Name', t.metadata.name, w) + field('Namespace', t.metadata.namespace ?? '', w) + field('Labels', lines(t.metadata.labels, w), w) + field('Annotations', notes(t, w), w) + field('API Version', String(version), w) + field('Kind', String(kind), w) + tree({ metadata: meta }, '') + tree(rest, '') + eventsOf(k, t);
}
REPORTS.CustomResourceDefinition = report;

// ---- The operator ----
const GROUP = 'web.example.com', NAME_ = 'website-operator', SPACE = 'website-system', IMAGE = `registry.example.com/${NAME_}`, SA = { kind: 'ServiceAccount', name: NAME_, namespace: SPACE };
IMAGES[IMAGE] = { user: 65532, tags: /^1\.[01]$/, log: tag => [`INFO\tsetup\tstarting manager\t{"version": "${tag}"}`, 'INFO\tStarting EventSource\t{"controller": "website", "source": "kind source: *v1.Website"}', 'INFO\tStarting workers\t{"controller": "website", "worker count": 1}'] };
export const WEBSITE_CRD: Obj = { apiVersion: 'apiextensions.k8s.io/v1', kind: 'CustomResourceDefinition', metadata: { name: `websites.${GROUP}` }, spec: { group: GROUP, names: { kind: 'Website', listKind: 'WebsiteList', plural: 'websites', shortNames: ['site'], singular: 'website' }, scope: 'Namespaced', versions: [{ name: 'v1', served: true, storage: true,
  additionalPrinterColumns: [{ jsonPath: '.spec.version', name: 'Version', type: 'string' }, { jsonPath: '.spec.replicas', name: 'Desired', type: 'integer' }, { jsonPath: '.status.readyReplicas', name: 'Ready', type: 'integer' }, { jsonPath: '.metadata.creationTimestamp', name: 'Age', type: 'date' }],
  schema: { openAPIV3Schema: { description: 'Website is a small site that the website operator runs.', properties: { apiVersion: { type: 'string' }, kind: { type: 'string' }, metadata: { type: 'object' },
    spec: { description: 'What the site is to be.', properties: { port: { default: 80, description: 'The port of the service. Defaults to 80.', maximum: 65535, minimum: 1, type: 'integer' }, replicas: { default: 1, description: 'Number of desired pods. Defaults to 1.', maximum: 5, minimum: 0, type: 'integer' }, version: { description: 'The version of the site.', enum: ['1.0', '2.0', '3.0'], type: 'string' } }, required: ['version'], type: 'object' },
    status: { description: 'What the operator has seen last.', properties: { conditions: { items: { type: 'object', 'x-kubernetes-preserve-unknown-fields': true }, type: 'array' }, readyReplicas: { description: 'Pods that are ready.', type: 'integer' } }, type: 'object' } }, required: ['spec'], type: 'object' } }, subresources: { status: {} } }] } };
const LABELS = { app: NAME_ };
export const OPERATOR = ({ namespace = SPACE, image = `${IMAGE}:1.0`, replicas = 1 } = {}): Obj[] => [
  { apiVersion: 'v1', kind: 'ServiceAccount', metadata: { labels: LABELS, name: NAME_, namespace } },
  { apiVersion: 'rbac.authorization.k8s.io/v1', kind: 'ClusterRole', metadata: { labels: LABELS, name: NAME_ }, rules: [{ apiGroups: [GROUP], resources: ['websites'], verbs: ['get', 'list', 'watch'] }, { apiGroups: [GROUP], resources: ['websites/status'], verbs: ['update', 'patch'] }, { apiGroups: ['apps'], resources: ['deployments'], verbs: ['get', 'list', 'watch', 'create', 'update', 'patch', 'delete'] }, { apiGroups: [''], resources: ['services'], verbs: ['get', 'list', 'watch', 'create', 'update', 'patch', 'delete'] }, { apiGroups: [''], resources: ['events'], verbs: ['create', 'patch'] }] },
  { apiVersion: 'rbac.authorization.k8s.io/v1', kind: 'ClusterRoleBinding', metadata: { labels: LABELS, name: NAME_ }, roleRef: { apiGroup: 'rbac.authorization.k8s.io', kind: 'ClusterRole', name: NAME_ }, subjects: [{ ...SA, namespace }] },
  { apiVersion: 'apps/v1', kind: 'Deployment', metadata: { labels: LABELS, name: NAME_, namespace }, spec: { replicas, selector: { matchLabels: LABELS }, template: { metadata: { labels: LABELS }, spec: { containers: [{ image, name: 'manager', resources: { limits: { memory: '128Mi' }, requests: { cpu: '10m', memory: '64Mi' } } }], serviceAccountName: NAME_ } } } },
];
export const OPERATOR_YAML = [WEBSITE_CRD, { apiVersion: 'v1', kind: 'Namespace', metadata: { labels: LABELS, name: SPACE } }, ...OPERATOR()].map(doc => writeYaml(doc as Obj)).join('---\n');
REMOTE['https://charts.example.com/website-operator/install.yaml'] = () => OPERATOR_YAML;

CONTROLLERS.push(k => {
  const pod = all(k, 'Pod').find(p => isReady(p) && p.spec.containers.some(c => c.image.startsWith(`${IMAGE}:`))), sites = all(k, 'Website');
  if (!pod || !mine.some(one => one.kind === 'Website')) return false;
  const box = pod.run!.containers[0], account = (pod.spec as unknown as { serviceAccountName?: string }).serviceAccountName ?? 'default', who = asAccount(pod.metadata.namespace!, account);
  // Says the same thing again only after a while.
  const log = (text: string, every = 30_000) => { if (box.log.some(line => line.text === text && k.at - line.at < every)) return; box.log.push({ at: k.at, text }); };
  const barred = (verb: string, group: string, resource: string, ns?: string, sub?: string) => {
    if (allowed(k, who, { verb, group, resource, sub, ns }).ok) return false;
    log(`ERROR\tcontroller-runtime\tfailed to ${verb} ${resource}: ${resource}${group ? `.${group}` : ''} is forbidden: User "${who.name}" cannot ${verb} resource "${resource}${sub ? `/${sub}` : ''}" in API group "${group}" ${ns ? `in the namespace "${ns}"` : 'at the cluster scope'}`);
    return true;
  };
  if (barred('list', GROUP, 'websites')) return false;
  let moved = false;
  for (const site of sites) {
    const { name, namespace: ns } = site.metadata, { replicas, version, port } = site.spec as unknown as { replicas: number; version: string; port: number }, labels = { 'app.kubernetes.io/managed-by': NAME_, 'app.kubernetes.io/name': name }, owner = { apiVersion: site.apiVersion, blockOwnerDeletion: true, controller: true, kind: site.kind, name, uid: site.metadata.uid };
    const had = find(k, 'Deployment', name, ns), service = find(k, 'Service', name, ns), image = `registry.example.com/hello:${version}`, ours = (t: Thing) => t.metadata.ownerReferences?.[0]?.uid === site.metadata.uid;
    const make = (doc: Obj) => { const thing = doc as unknown as Thing, kind = KINDS.find(one => one.kind === thing.kind)!; try { complete(k, kind, thing); } catch (error) { if (!(error instanceof Refused)) throw error; log(`ERROR\tReconciler error\t{"controller": "website", "Website": {"name":"${name}","namespace":"${ns}"}, "error": ${JSON.stringify(error.message)}}`); return; } add(k, thing); thing.status ??= {}; tell(k, site, 'Created', `Created ${thing.kind} ${name}`, NAME_); log(`INFO\tcreated ${thing.kind}\t{"Website": {"name":"${name}","namespace":"${ns}"}}`); moved = true; };
    const conflict = [had, service].find(t => t && !ours(t));
    if (conflict) { tell(k, site, 'Conflict', `${conflict.kind} "${name}" already exists and is not controlled by this Website`, NAME_, 'Warning'); continue; }
    if (!had) { if (!barred('create', 'apps', 'deployments', ns)) make({ apiVersion: 'apps/v1', kind: 'Deployment', metadata: { labels, name, namespace: ns!, ownerReferences: [owner] }, spec: { replicas, selector: { matchLabels: labels }, template: { metadata: { labels }, spec: { containers: [{ image, name: 'site', ports: [{ containerPort: 8080, name: 'http' }] }] } } } }); } else {
      const box_ = had.spec.template.spec.containers[0];
      // Whatever else was changed by hand is put back.
      if ((had.spec.replicas !== replicas || box_.image !== image) && !barred('update', 'apps', 'deployments', ns)) { had.spec.replicas = replicas; box_.image = image; tell(k, site, 'Updated', `Updated Deployment ${name}`, NAME_); log(`INFO\tupdated Deployment\t{"Website": {"name":"${name}","namespace":"${ns}"}}`, 1); moved = true; }
    }
    if (!service) { if (!barred('create', '', 'services', ns)) make({ apiVersion: 'v1', kind: 'Service', metadata: { labels, name, namespace: ns!, ownerReferences: [owner] }, spec: { ports: [{ name: 'http', port, protocol: 'TCP', targetPort: 'http' }], selector: labels as unknown as Selector as unknown as Obj } }); } else if (service.spec.ports[0].port !== port) { service.spec.ports[0].port = port; moved = true; }
    if (barred('update', GROUP, 'websites', ns, 'status')) continue;
    const ready = had?.status.readyReplicas ?? 0, up = ready >= replicas, was = site.status as unknown as { readyReplicas?: number; conditions?: { status: string; type: string; lastTransitionTime: string }[] };
    if (was.readyReplicas !== ready || was.conditions?.[0]?.status !== (up ? 'True' : 'False')) { site.status = { conditions: [{ lastTransitionTime: iso(k.at), message: up ? 'the site is up' : `${ready} of ${replicas} pods are ready`, reason: up ? 'Running' : 'Progressing', status: up ? 'True' : 'False', type: 'Ready' }], readyReplicas: ready } as unknown as Thing['status']; moved = true; }
  }
  return moved;
});
