// Kustomize as kubectl has it built in (kubectl kustomize, -k), and what goes with it: patches laid over an object (kubectl patch), kubectl diff and annotate.
import type { Ctx } from '../shell/shell.ts';
import { bin, FsError, normalize } from '../shell/vfs.ts';
import { sha256 } from '../shell/commands/text-digest.ts';
import { find, KINDS, step, type Thing } from './cluster.ts';
import { ALONE, COMMANDS, KUSTOMIZE, manifests, named, place, REMOTE, VALUED, VERBS } from './kubectl.ts';
import { plainThing, put, readThing, Refused, WARNED } from './manifest.ts';
import { refOf } from './print.ts';
import { readYaml, writeYaml, YamlError, type Obj, type Value } from './yaml.ts';

for (const name of ['kustomize', 'patch', 'patch-file', 'load-restrictor']) VALUED.add(name);
ALONE.add('list');
VERBS.patch = ['patch']; VERBS.annotate = ['patch'];

const isMap = (value: unknown): value is Obj => !!value && typeof value === 'object' && !Array.isArray(value);
const same = (a: Value | undefined, b: Value | undefined) => JSON.stringify(a) === JSON.stringify(b);
const copy = <T>(value: T): T => structuredClone(value);

// ---- Patches ----
// Lists of the built-in kinds that are merged entry by entry, and the field that tells the entries apart.
const KEYS: Record<string, string[]> = { containers: ['name'], initContainers: ['name'], ephemeralContainers: ['name'], env: ['name'], volumes: ['name'], volumeMounts: ['mountPath'], imagePullSecrets: ['name'], ports: ['containerPort', 'port'], topologySpreadConstraints: ['topologyKey'], hostAliases: ['ip'], ownerReferences: ['uid'], conditions: ['type'], secrets: ['name'], sources: [] };
export function strategic(to: Value | undefined, patch: Value, { first = false, lists = true } = {}): Value | undefined {
  if (!isMap(patch)) return copy(patch);
  if (patch.$patch === 'delete') return undefined;
  if (patch.$patch === 'replace') { const { $patch: _, ...rest } = patch; return copy(rest); }
  const out: Obj = isMap(to) ? copy(to) : {};
  for (const [key, value] of Object.entries(patch)) {
    if (/^\$(retainKeys|setElementOrder|patch)/.test(key)) continue;
    const drop = /^\$deleteFromPrimitiveList\/(.+)$/.exec(key);
    if (drop) { if (Array.isArray(out[drop[1]])) out[drop[1]] = (out[drop[1]] as Value[]).filter(one => !(value as Value[]).includes(one)); continue; }
    if (value === null) { delete out[key]; continue; }
    const by = lists && Array.isArray(value) && value.every(isMap) ? KEYS[key]?.find(name => (value as Obj[]).some(one => name in one)) : undefined;
    if (by && Array.isArray(out[key])) {
      if ((value as Obj[]).some(one => one.$patch === 'replace')) { out[key] = copy((value as Obj[]).filter(one => one.$patch !== 'replace')); continue; }
      let list = out[key] as Obj[];
      const added: Obj[] = [];
      for (const one of value as Obj[]) {
        const at = list.findIndex(had => same(had[by], one[by]) && (by !== 'containerPort' || (had.protocol ?? 'TCP') === (one.protocol ?? 'TCP')));
        if (one.$patch === 'delete') list = list.filter((_, i) => i !== at);
        else if (at < 0) added.push(strategic({}, one, { first, lists }) as Obj); else list = list.map((had, i) => i === at ? strategic(had, one, { first, lists }) as Obj : had);
      }
      out[key] = first ? [...added, ...list] : [...list, ...added];
    } else if (isMap(value)) { const inner = strategic(out[key], value, { first, lists }); if (inner === undefined) delete out[key]; else out[key] = inner; } else out[key] = copy(value);
  }
  return out;
}
interface Op { op: string; path: string; value?: Value; from?: string }
// JSON Patch (RFC 6902). Throws Error with the words of the library that kubectl and kustomize use.
export function json6902(doc: Value, ops: Op[]): Value {
  const root = { doc: copy(doc) };
  const split = (path: string) => path === '' ? [] : path.slice(1).split('/').map(part => part.replace(/~1/g, '/').replace(/~0/g, '~'));
  const holder = (path: string, op: string): [Obj | Value[], string] => {
    const parts = split(path), last = parts.pop() ?? '';
    let at: Value | undefined = root.doc;
    for (const part of parts) at = Array.isArray(at) ? at[Number(part)] : isMap(at) ? at[part] : undefined;
    if (at === null || typeof at !== 'object') throw new Error(`${op} operation does not apply: doc is missing path: "${path}": missing value`);
    return [at as Obj | Value[], last];
  };
  const get = (path: string, op: string): Value => { if (!path) return root.doc; const [at, last] = holder(path, op), got = Array.isArray(at) ? at[Number(last)] : at[last]; if (got === undefined) throw new Error(op === 'remove' ? `remove operation does not apply: doc is missing path: "${path}": missing value` : `${op} operation does not apply: doc is missing key: ${path}: missing value`); return got; };
  const add = (path: string, value: Value) => { if (!path) { root.doc = value; return; } const [at, last] = holder(path, 'add'); if (Array.isArray(at)) { const i = last === '-' ? at.length : Number(last); if (Number.isNaN(i) || i > at.length) throw new Error(`add operation does not apply: doc is missing path: "${path}": Unable to access invalid index: ${last}: invalid index referenced`); at.splice(i, 0, value); } else at[last] = value; };
  const drop = (path: string) => { get(path, 'remove'); const [at, last] = holder(path, 'remove'); if (Array.isArray(at)) at.splice(Number(last), 1); else delete at[last]; };
  for (const { op, path, value, from } of ops) {
    if (op === 'add') add(path, copy(value ?? null)); else if (op === 'remove') drop(path);
    else if (op === 'replace') { get(path, 'replace'); const [at, last] = holder(path, 'replace'); (at as Obj)[last] = copy(value ?? null); }
    else if (op === 'move') { const got = copy(get(from ?? '', 'move')); drop(from ?? ''); add(path, got); } else if (op === 'copy') add(path, copy(get(from ?? '', 'copy')));
    else if (op === 'test') { if (!same(get(path, 'test'), value ?? null)) throw new Error(`testing value ${path} failed: test failed`); } else throw new Error(`Unexpected kind: ${op}`);
  }
  return root.doc;
}

// ---- Building a directory ----
// `was`: the names it had before, by which patches and references still find it.
interface Item { doc: Obj; was: string[]; hash?: boolean }
interface Target { group?: string; version?: string; kind?: string; name?: string; namespace?: string; labelSelector?: string; annotationSelector?: string }
interface Generator { name: string; namespace?: string; behavior?: string; files?: string[]; literals?: string[]; envs?: string[]; env?: string; type?: string; options?: Options }
interface Options { labels?: Obj; annotations?: Obj; disableNameSuffixHash?: boolean; immutable?: boolean }
interface Kustomization {
  resources?: string[]; bases?: string[]; namespace?: string; namePrefix?: string; nameSuffix?: string; commonLabels?: Obj; commonAnnotations?: Obj; labels?: { pairs: Obj; includeSelectors?: boolean; includeTemplates?: boolean }[];
  images?: { name: string; newName?: string; newTag?: Value; digest?: string }[]; replicas?: { name: string; count: number }[]; patches?: { path?: string; patch?: string; target?: Target; options?: { allowNameChange?: boolean } }[]; patchesStrategicMerge?: string[]; patchesJson6902?: { path?: string; patch?: string; target: Target }[];
  configMapGenerator?: Generator[]; secretGenerator?: Generator[]; generatorOptions?: Options;
}
const FIELDS = 'apiVersion kind metadata resources bases namespace namePrefix nameSuffix commonLabels commonAnnotations labels images replicas patches patchesStrategicMerge patchesJson6902 configMapGenerator secretGenerator generatorOptions'.split(' '), LATER = 'components crds replacements vars generators transformers validators helmCharts helmGlobals openapi configurations buildMetadata sortOptions inventory'.split(' ');
const ORDER = 'Namespace ResourceQuota StorageClass CustomResourceDefinition ServiceAccount PodSecurityPolicy Role ClusterRole RoleBinding ClusterRoleBinding ConfigMap Secret Endpoints Service LimitRange PriorityClass PersistentVolume PersistentVolumeClaim Deployment StatefulSet CronJob PodDisruptionBudget'.split(' ');
const metaOf = (doc: Obj) => (doc.metadata ??= {}) as Obj, nameOf = (doc: Obj) => String(metaOf(doc).name ?? '');
const idOf = (doc: Obj) => { const [group, version] = String(doc.apiVersion).includes('/') ? String(doc.apiVersion).split('/') : ['[noGrp]', String(doc.apiVersion)]; return `${doc.kind}.${version}.${group}/${nameOf(doc)}.${metaOf(doc).namespace ?? '[noNs]'}`; };
const isWide = (doc: Obj) => KINDS.find(one => one.kind === doc.kind)?.namespaced === false || /^(CustomResourceDefinition|ClusterRole|ClusterRoleBinding|PersistentVolume|StorageClass|IngressClass|GatewayClass|PriorityClass|Namespace)$/.test(String(doc.kind));
const at = (value: Value | undefined, ...path: string[]): Value | undefined => path.reduce<Value | undefined>((here, key) => isMap(here) ? here[key] : undefined, value);
const each = (value: Value | undefined): Obj[] => Array.isArray(value) ? value.filter(isMap) : [];
// The pod template of an object, or the pod itself.
const podOf = (doc: Obj): Obj | undefined => { const spec = doc.kind === 'Pod' ? doc.spec : doc.kind === 'CronJob' ? at(doc, 'spec', 'jobTemplate', 'spec', 'template', 'spec') : at(doc, 'spec', 'template', 'spec'); return isMap(spec) && Array.isArray(spec.containers) ? spec : undefined; };
const boxesOf = (pod: Obj | undefined) => pod ? [...each(pod.initContainers), ...each(pod.containers)] : [];
// Every place where an object names another: the kind it names, the map that holds the name, and under which key.
function references(doc: Obj): [string, Obj, string][] {
  const out: [string, Obj, string][] = [], see = (kind: string, map: Value | undefined, key = 'name') => { if (isMap(map) && typeof map[key] === 'string') out.push([kind, map, key]); }, pod = podOf(doc);
  if (pod) {
    see('ServiceAccount', pod, 'serviceAccountName');
    for (const one of each(pod.imagePullSecrets)) see('Secret', one);
    for (const v of each(pod.volumes)) { see('ConfigMap', v.configMap); see('Secret', v.secret, 'secretName'); see('PersistentVolumeClaim', v.persistentVolumeClaim, 'claimName'); for (const source of each(at(v, 'projected', 'sources'))) { see('ConfigMap', source.configMap); see('Secret', source.secret); } }
    for (const c of boxesOf(pod)) { for (const e of each(c.env)) { see('ConfigMap', at(e, 'valueFrom', 'configMapKeyRef')); see('Secret', at(e, 'valueFrom', 'secretKeyRef')); } for (const e of each(c.envFrom)) { see('ConfigMap', e.configMapRef); see('Secret', e.secretRef); } }
  }
  if (doc.kind === 'Ingress') { see('Service', at(doc, 'spec', 'defaultBackend', 'service')); for (const r of each(at(doc, 'spec', 'rules'))) for (const p of each(at(r, 'http', 'paths'))) see('Service', at(p, 'backend', 'service')); for (const t of each(at(doc, 'spec', 'tls'))) see('Secret', t, 'secretName'); see('IngressClass', doc.spec, 'ingressClassName'); }
  if (doc.kind === 'HorizontalPodAutoscaler') see(String(at(doc, 'spec', 'scaleTargetRef', 'kind')), at(doc, 'spec', 'scaleTargetRef'));
  if (/RoleBinding$/.test(String(doc.kind))) { see(String(at(doc, 'roleRef', 'kind')), doc.roleRef); for (const s of each(doc.subjects)) if (s.kind === 'ServiceAccount') see('ServiceAccount', s); }
  if (doc.kind === 'StatefulSet') see('Service', doc.spec, 'serviceName');
  if (doc.kind === 'PersistentVolumeClaim') see('StorageClass', doc.spec, 'storageClassName');
  return out;
}
const follow = (items: Item[]) => { for (const { doc } of items) for (const [kind, map, key] of references(doc)) { const to = items.find(one => one.doc.kind === kind && (nameOf(one.doc) === map[key] || one.was.includes(String(map[key])))); if (to) map[key] = nameOf(to.doc); } };
const rename = (item: Item, to: string) => { const now = nameOf(item.doc); if (now === to) return; item.was.push(now); metaOf(item.doc).name = to; };
// The ending that follows from the content, worked out as kustomize does.
const LETTER: Record<string, string> = { 0: 'g', 1: 'h', 3: 'k', a: 'm', e: 't' };
export function contentHash(doc: Obj): string {
  const data = (key: string) => isMap(doc[key]) ? Object.fromEntries(Object.keys(doc[key] as Obj).sort().map(name => [name, (doc[key] as Obj)[name]])) : '';
  const parts = doc.kind === 'Secret' ? { data: data('data'), kind: 'Secret', name: nameOf(doc), ...(isMap(doc.stringData) && { stringData: data('stringData') }), type: doc.type ?? '' } : { ...(isMap(doc.binaryData) && { binaryData: data('binaryData') }), data: data('data'), kind: 'ConfigMap', name: nameOf(doc) };
  return sha256(bin(JSON.stringify(parts).replace(/[<>&\u2028\u2029]/g, c => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`))).slice(0, 10).replace(/[013ae]/g, c => LETTER[c]);
}
function chosen(item: Item, target: Target): boolean {
  const { doc, was } = item, [group, version] = String(doc.apiVersion).includes('/') ? String(doc.apiVersion).split('/') : ['', String(doc.apiVersion)], full = (pattern: string | undefined, ...texts: string[]) => pattern === undefined || pattern === '' || texts.some(text => new RegExp(`^(?:${pattern})$`).test(text));
  const labels = (text: string | undefined, map: Value | undefined) => !text || text.split(',').every(part => { const [key, value] = part.split(/==?/); return isMap(map) && (value === undefined ? key in map : String(map[key]) === value); });
  return full(target.group, group) && full(target.version, version) && full(target.kind, String(doc.kind)) && full(target.name, nameOf(doc), ...was) && full(target.namespace, String(metaOf(doc).namespace ?? '')) && labels(target.labelSelector, metaOf(doc).labels) && labels(target.annotationSelector, metaOf(doc).annotations);
}
function build(ctx: Ctx, dir: string, trail: string[]): Item[] {
  const { m, sh } = ctx, full = normalize(dir.startsWith('/') ? dir : `${sh.cwd}/${dir}`), node = m.fs.has(full, sh.cred);
  if (!node) throw new Refused(`error: must build at directory: not a valid directory: evalsymlink failure on '${dir}' : lstat ${full}: no such file or directory`);
  if (node.type !== 'd') throw new Refused(`error: must build at directory: '${dir}': file is not directory`);
  if (trail.includes(full)) throw new Refused(`error: accumulating resources: accumulation err='accumulating resources from '${dir}': cycle detected: candidate root '${full}' contains visited root '${trail.at(-1)}'`);
  const found = ['kustomization.yaml', 'kustomization.yml', 'Kustomization'].filter(name => m.fs.has(`${full}/${name}`, sh.cred));
  if (!found.length) throw new Refused(`error: unable to find one of 'kustomization.yaml', 'kustomization.yml' or 'Kustomization' in directory '${full}'`);
  if (found.length > 1) throw new Refused(`error: Found multiple kustomization files: ${found.map(name => `${full}/${name}`).join(' ')}`);
  const pathOf = (name: string) => normalize(name.startsWith('/') ? name : `${full}/${name}`), read = (name: string) => m.fs.read(pathOf(name), sh.cred);
  const yamlOf = (text: string, from: string) => { try { return readYaml(text); } catch (error) { throw error instanceof YamlError ? new Refused(`error: ${from}: ${error.message.replace('yaml: ', 'yaml: ')}`) : error; } };
  const [doc] = yamlOf(read(found[0]), `invalid Kustomization`), items: Item[] = [];
  if (!isMap(doc)) throw new Refused('error: kustomization.yaml is empty');
  for (const key of Object.keys(doc)) if (LATER.includes(key)) throw new Refused(`kustomization.yaml の ${key}: 練習用の環境では使えません`); else if (!FIELDS.includes(key)) throw new Refused(`error: invalid Kustomization: json: unknown field "${key}"`);
  const kust = doc as unknown as Kustomization;
  for (const [old, now] of [['commonLabels', 'labels'], ['bases', 'resources'], ['patchesStrategicMerge', 'patches'], ['patchesJson6902', 'patches']]) if (old in doc) ctx.err(`# Warning: '${old}' is deprecated. Please use '${now}' instead. Run 'kustomize edit fix' to update your Kustomization automatically.\n`);
  const take = (item: Item) => { if (items.some(one => idOf(one.doc) === idOf(item.doc))) throw new Refused(`error: accumulating resources: may not add resource with an already registered id: ${idOf(item.doc)}`); items.push(item); };
  for (const path of [...(kust.resources ?? []), ...(kust.bases ?? [])]) {
    if (REMOTE[path]) { for (const one of readYaml(REMOTE[path]())) take({ doc: one as Obj, was: [] }); continue; }
    if (/^(https?:|git@|github\.com\/)/.test(path)) throw new Refused(`${path}: 練習用の環境からは、外のサイトのファイルを取ってこられません`);
    const there = m.fs.has(pathOf(path), sh.cred);
    if (!there) throw new Refused(`error: accumulating resources: accumulation err='accumulating resources from '${path}': open ${pathOf(path)}: no such file or directory': must build at directory: not a valid directory: evalsymlink failure on '${pathOf(path)}' : lstat ${pathOf(path)}: no such file or directory`);
    if (there.type === 'd') { for (const item of build(ctx, pathOf(path), [...trail, full])) take(item); continue; }
    for (const one of yamlOf(read(path), `accumulating resources: accumulation err='accumulating resources from '${path}': MalformedYAMLError`)) {
      if (!isMap(one) || !one.kind) throw new Refused(`error: accumulating resources: accumulation err='accumulating resources from '${path}': missing Resource metadata'`);
      if (one.kind === 'List') for (const inner of each(one.items)) take({ doc: inner, was: [] }); else take({ doc: one, was: [] });
    }
  }
  // Generators.
  for (const [kind, list] of [['ConfigMap', kust.configMapGenerator], ['Secret', kust.secretGenerator]] as const) for (const g of list ?? []) {
    const data: Obj = {}, set = (key: string, text: string) => { if (key in data) throw new Refused(`error: loading KV pairs: configMap ${g.name} already contains key ${key}`); data[key] = kind === 'Secret' ? btoa(bin(text)) : text; };
    const pull = (path: string) => { try { return read(path); } catch (error) { throw error instanceof FsError ? new Refused(`error: loading KV pairs: file sources: [${(g.files ?? g.envs ?? []).join(' ')}]: evalsymlink failure on '${pathOf(path)}' : lstat ${pathOf(path)}: no such file or directory`) : error; } };
    for (const path of [...(g.envs ?? []), ...(g.env ? [g.env] : [])]) for (const line of pull(path).split('\n')) { const m_ = /^\s*([^#=\s][^=]*)=(.*)$/.exec(line); if (m_) set(m_[1].trim(), m_[2]); }
    for (const one of g.files ?? []) { const i = one.indexOf('='); set(i > 0 ? one.slice(0, i) : one.replace(/^.*\//, ''), pull(one.slice(i + 1))); }
    for (const one of g.literals ?? []) { const i = String(one).indexOf('='); if (i < 1) throw new Refused(`error: loading KV pairs: literal sources: [${g.literals!.join(' ')}]: invalid literal source ${one}, expected key=value`); set(String(one).slice(0, i), String(one).slice(i + 1).replace(/^(["'])(.*)\1$/, '$2')); }
    const options: Options = { ...kust.generatorOptions, ...g.options, labels: { ...kust.generatorOptions?.labels, ...g.options?.labels }, annotations: { ...kust.generatorOptions?.annotations, ...g.options?.annotations } }, had = items.find(one => one.doc.kind === kind && (nameOf(one.doc) === g.name || one.was.includes(g.name)));
    if (g.behavior === 'merge' || g.behavior === 'replace') { if (!had) throw new Refused(`error: merging from generator: id resid.ResId{Gvk:resid.Gvk{Group:"", Version:"v1", Kind:"${kind}"}, Name:"${g.name}"} does not exist; cannot merge or replace`); had.doc.data = g.behavior === 'merge' ? { ...(had.doc.data as Obj), ...data } : data; continue; }
    if (had) throw new Refused(`error: id resid.ResId{Gvk:resid.Gvk{Group:"", Version:"v1", Kind:"${kind}"}, Name:"${g.name}"} exists; behavior must be merge or replace`);
    items.push({ was: [], hash: !options.disableNameSuffixHash, doc: { apiVersion: 'v1', ...(Object.keys(data).length && { data }), ...(options.immutable && { immutable: true }), kind, metadata: { ...(Object.keys(options.annotations!).length && { annotations: options.annotations! }), ...(Object.keys(options.labels!).length && { labels: options.labels! }), name: g.name, ...(g.namespace && { namespace: g.namespace }) }, ...(kind === 'Secret' && { type: g.type ?? 'Opaque' }) } });
  }
  // Patches.
  const patches = [...(kust.patchesStrategicMerge ?? []).map(one => /\n/.test(one) ? { patch: one } : { path: one }), ...(kust.patches ?? []), ...(kust.patchesJson6902 ?? [])] as NonNullable<Kustomization['patches']>;
  for (const { path, patch, target, options } of patches) {
    if (path && patch) throw new Refused('error: patch and path can\'t be set at the same time');
    let text: string;
    try { text = patch ?? read(path ?? ''); } catch (error) { throw error instanceof FsError ? new Refused(`error: failed to get the patch file from path(${path}): evalsymlink failure on '${pathOf(path ?? '')}' : lstat ${pathOf(path ?? '')}: no such file or directory`) : error; }
    for (const one of yamlOf(text, `trouble configuring builtin PatchTransformer with config: unable to parse SM or JSON patch from [${path ?? 'patch'}]`)) {
      if (Array.isArray(one)) {
        if (!target) throw new Refused(`error: trouble configuring builtin PatchTransformer with config: \`\npath: ${path ?? ''}\n\`: must specify a target for JSON patch`);
        for (const item of items.filter(i => chosen(i, target))) { try { item.doc = json6902(item.doc, one as unknown as Op[]) as Obj; } catch (error) { throw new Refused(`error: ${(error as Error).message}`); } }
        continue;
      }
      if (!isMap(one)) continue;
      const hit = target ? items.filter(i => chosen(i, target)) : items.filter(i => i.doc.kind === one.kind && (nameOf(i.doc) === nameOf(one) || i.was.includes(nameOf(one))) && (!metaOf(one).namespace || metaOf(one).namespace === metaOf(i.doc).namespace));
      if (!target && !hit.length) throw new Refused(`error: no resource matches strategic merge patch "${idOf(one)}": no matches for Id ${idOf(one)}; failed to find unique target for patch ${idOf(one)}`);
      for (const item of hit) {
        const now = strategic(item.doc, one, { first: true, lists: KINDS.some(k => k.kind === item.doc.kind && (!k.group.includes('.') || k.group.endsWith('k8s.io'))) || ['StatefulSet', 'DaemonSet', 'Job'].includes(String(item.doc.kind)) });
        if (now === undefined) { items.splice(items.indexOf(item), 1); continue; }
        const name = nameOf(item.doc), { kind } = item.doc;
        item.doc = now as Obj; item.doc.kind = kind;
        if (options?.allowNameChange) { const to = nameOf(item.doc); metaOf(item.doc).name = name; rename(item, to); } else metaOf(item.doc).name = name;
      }
    }
  }
  // What goes over all of them, in kustomize's order.
  if (kust.namespace) {
    const mine = items.filter(i => i.doc.kind === 'ServiceAccount').flatMap(i => [nameOf(i.doc), ...i.was]);
    for (const item of items) {
      if (item.doc.kind === 'Namespace') rename(item, kust.namespace); else if (!isWide(item.doc)) metaOf(item.doc).namespace = kust.namespace;
      if (/RoleBinding$/.test(String(item.doc.kind))) for (const s of each(item.doc.subjects)) if (s.kind === 'ServiceAccount' && (s.name === 'default' || mine.includes(String(s.name)))) s.namespace = kust.namespace;
    }
  }
  if (kust.namePrefix || kust.nameSuffix) for (const item of items) if (!/^(Namespace|CustomResourceDefinition|APIService)$/.test(String(item.doc.kind))) rename(item, `${kust.namePrefix ?? ''}${nameOf(item.doc)}${kust.nameSuffix ?? ''}`);
  const lay = (map: Obj, key: string, pairs: Obj) => { map[key] = { ...(isMap(map[key]) ? map[key] as Obj : {}), ...pairs }; };
  for (const { pairs, includeSelectors, includeTemplates } of [...(kust.labels ?? []), ...(kust.commonLabels ? [{ pairs: kust.commonLabels, includeSelectors: true, includeTemplates: true }] : [])]) for (const { doc: one } of items) {
    lay(metaOf(one), 'labels', pairs);
    const { spec } = one, template = one.kind === 'CronJob' ? at(spec, 'jobTemplate', 'spec', 'template') : at(spec, 'template');
    if ((includeSelectors || includeTemplates) && isMap(template)) lay(metaOf(template), 'labels', pairs);
    if (!includeSelectors || !isMap(spec)) continue;
    if (one.kind === 'Service') { if (spec.type !== 'ExternalName') lay(spec, 'selector', pairs); } else if (/^(Deployment|ReplicaSet|StatefulSet|DaemonSet)$/.test(String(one.kind))) { spec.selector = isMap(spec.selector) ? spec.selector : {}; lay(spec.selector as Obj, 'matchLabels', pairs); } else if (one.kind === 'NetworkPolicy' && isMap(at(spec, 'podSelector', 'matchLabels'))) lay(spec.podSelector as Obj, 'matchLabels', pairs); else if (one.kind === 'PodDisruptionBudget' && isMap(at(spec, 'selector', 'matchLabels'))) lay(spec.selector as Obj, 'matchLabels', pairs);
  }
  if (kust.commonAnnotations) for (const { doc: one } of items) { lay(metaOf(one), 'annotations', kust.commonAnnotations); const template = one.kind === 'CronJob' ? at(one, 'spec', 'jobTemplate', 'spec', 'template') : at(one, 'spec', 'template'); if (isMap(template)) lay(metaOf(template), 'annotations', kust.commonAnnotations); }
  for (const { name, count } of kust.replicas ?? []) {
    const hit = items.filter(i => /^(Deployment|ReplicaSet|StatefulSet|ReplicationController)$/.test(String(i.doc.kind)) && (nameOf(i.doc) === name || i.was.includes(name)));
    if (!hit.length) throw new Refused(`error: resource with name ${name} does not match a config with the following GVK [Deployment.[noVer].[noGrp] ReplicationController.[noVer].[noGrp] ReplicaSet.[noVer].[noGrp] StatefulSet.[noVer].[noGrp]]`);
    for (const { doc: one } of hit) (one.spec as Obj).replicas = count;
  }
  for (const { name, newName, newTag, digest } of kust.images ?? []) for (const { doc: one } of items) for (const c of boxesOf(podOf(one))) {
    const m_ = /^(.*?)(?::([^/:@]+))?(?:@(.+))?$/.exec(String(c.image ?? ''))!;
    if (m_[1] !== name) continue;
    c.image = `${newName ?? m_[1]}${digest ? `@${digest}` : newTag !== undefined && newTag !== null ? `:${newTag}` : `${m_[2] ? `:${m_[2]}` : ''}${m_[3] ? `@${m_[3]}` : ''}`}`;
  }
  follow(items);
  return items;
}
export function kustomize(ctx: Ctx, dir: string): Obj[] {
  const items = build(ctx, dir, []);
  for (const item of items) if (item.hash) rename(item, `${nameOf(item.doc)}-${contentHash(item.doc)}`);
  follow(items);
  const rank = (doc: Obj) => { const i = ORDER.indexOf(String(doc.kind)); return i < 0 ? ORDER.length : i; };
  return items.map(i => i.doc).map((doc, i) => ({ doc, i })).sort((a, b) => rank(a.doc) - rank(b.doc) || (rank(a.doc) === ORDER.length ? String(a.doc.kind).localeCompare(String(b.doc.kind)) : 0) || nameOf(a.doc).localeCompare(nameOf(b.doc)) || a.i - b.i).map(({ doc }) => doc);
}
KUSTOMIZE.build = kustomize;
COMMANDS.kustomize = async c => {
  if (c.words.length > 1) throw new Refused('error: specify one path to kustomization.yaml');
  c.ctx.out(kustomize(c.ctx, c.words[0] ?? '.').map(doc => writeYaml(doc)).join('---\n'));
};

// ---- kubectl patch, annotate, diff ----
COMMANDS.patch = async c => {
  const text = c.flag('patch') ?? (c.flag('patch-file') ? c.ctx.m.fs.read(c.flag('patch-file')!, c.ctx.sh.cred, c.ctx.sh.cwd) : undefined), how = c.flag('type') ?? 'strategic', dry = c.flag('dry-run') ?? 'none', sub = c.flag('subresource');
  if (text === undefined) throw new Refused('error: must specify --patch or --patch-file containing the contents of the patch');
  if (!['strategic', 'merge', 'json'].includes(how)) throw new Refused(`error: --type must be one of [json merge strategic], not "${how}"`);
  if (sub && sub !== 'status') throw new Refused(`--subresource=${sub}: 練習用の環境では使えません`);
  let patch: Value;
  try { [patch] = readYaml(text); } catch (error) { throw error instanceof YamlError ? new Refused(`error: unable to parse "${text}": ${error.message}`) : error; }
  for (const { kind, things } of await named(c, c.words)) for (const t of things) {
    const now = plainThing(t);
    let next: Value;
    if (how === 'json') {
      if (!Array.isArray(patch)) throw new Refused(`error: unable to parse "${text}": json: cannot unmarshal object into Go value of type jsonpatch.Patch`);
      try { next = json6902(now, patch as unknown as Op[]); } catch (error) { throw new Refused(/^(remove|replace|add|copy|move) operation/.test((error as Error).message) ? 'The request is invalid: the server rejected our request due to an error in our request' : `error: ${(error as Error).message}`); }
    } else {
      if (!isMap(patch)) throw new Refused(`Error from server (BadRequest): json: cannot unmarshal ${Array.isArray(patch) ? 'array' : 'string'} into Go value of type map[string]interface {}`);
      const custom = /\./.test(kind.group) && !kind.group.endsWith('k8s.io');
      if (how === 'strategic' && custom) throw new Refused('Error from server (UnsupportedMediaType): the body of the request was in an unknown format - accepted media types include: application/json-patch+json, application/merge-patch+json, application/apply-patch+yaml, application/apply-patch+cbor');
      next = strategic(now, patch, { lists: how === 'strategic' })!;
    }
    if (sub) { t.status = (next as Obj).status as unknown as Thing['status']; step(c.k); c.ctx.out(`${refOf(t)} patched\n`); continue; }
    const same_ = same(next, now), read = { ...readThing(next, 'STDIN', c.ns), kind }; delete read.from; WARNED.length = 0;
    c.stamp?.(read.thing);
    if (!same_) put(c.k, read, 'replace', dry !== 'none');
    for (const word of WARNED.splice(0)) c.ctx.err(`Warning: ${word}\n`);
    const how_ = c.flag('output');
    if (how_ === 'yaml' || how_ === 'json') c.ctx.out(how_ === 'yaml' ? writeYaml(dry === 'none' ? plainThing(t) : next) : `${JSON.stringify(dry === 'none' ? plainThing(t) : next, null, 4)}\n`); else c.ctx.out(`${refOf(t)} patched${same_ ? ' (no change)' : ''}${dry === 'none' ? '' : dry === 'server' ? ' (server dry run)' : ' (dry run)'}\n`);
  }
};
COMMANDS.annotate = async c => {
  const from = c.words.findIndex((word, i) => i > 0 && (/^[^/]*(\/[^/=]+)?=/.test(word) || /[^/]-$/.test(word))), changes = from < 0 ? [] : c.words.slice(from);
  if (c.on('list')) { for (const { things } of await named(c, c.words)) for (const t of things) c.ctx.out(Object.entries(t.metadata.annotations ?? {}).map(([key, value]) => `${key}=${value}\n`).join('')); return; }
  if (!changes.length) throw new Refused('error: at least one annotation update is required');
  for (const { things } of await named(c, c.words.slice(0, from), { every: true })) for (const t of things) {
    const notes = { ...t.metadata.annotations }, dry = c.flag('dry-run') ?? 'none';
    for (const change of changes) {
      const i = change.indexOf('=');
      if (i < 0) { delete notes[change.slice(0, -1)]; continue; }
      const key = change.slice(0, i), value = change.slice(i + 1);
      if (key in notes && notes[key] !== value && !c.on('overwrite')) throw new Refused(`error: --overwrite is false but found the following declared annotation(s): '${key}' already has a value (${notes[key]})`);
      notes[key] = value;
    }
    if (dry === 'none') { t.metadata.annotations = notes; step(c.k); }
    c.ctx.out(`${refOf(t)} annotated${dry === 'none' ? '' : dry === 'server' ? ' (server dry run)' : ' (dry run)'}\n`);
  }
};
// What applying would change, as `diff -u` shows it: status 1 when there is something.
COMMANDS.diff = async c => {
  if (!c.flags.filename && !c.flags.kustomize) throw new Refused('error: must specify one of -f and -k');
  const { ctx, k } = c, after = structuredClone(k), n = ctx.m.world.random().toString().slice(2, 12), [live, merged] = [`/tmp/LIVE-${n}`, `/tmp/MERGED-${n}`], { fs } = ctx.m;
  const tidy = (t: Thing | undefined) => { if (!t) return ''; const doc = plainThing(t), notes = metaOf(doc).annotations as Obj | undefined; delete doc.status; if (notes) { delete notes['kubectl.kubernetes.io/last-applied-configuration']; if (!Object.keys(notes).length) delete metaOf(doc).annotations; } return writeYaml(doc); };
  let status = 0;
  for (const dir of [live, merged]) fs.mkdir(dir, 0o700, ctx.sh.cred);
  try {
    for (const read of await manifests(c)) {
      const { name, namespace } = read.thing.metadata, had = find(k, read.kind.kind, name, namespace), file = `${read.kind.group ? `${read.kind.group}.` : ''}${read.kind.version}.${read.kind.kind}.${namespace ?? ''}.${name}`, before = tidy(had);
      place({ ...c, k: after }, read, 'apply');
      const now = tidy(find(after, read.kind.kind, name, namespace));
      if (before === now) continue;
      status = 1;
      if (had) fs.write(`${live}/${file}`, before, ctx.sh.cred);
      fs.write(`${merged}/${file}`, now, ctx.sh.cred);
    }
    if (status) await ctx.sh.invoke(['diff', '-u', '-N', live, merged]);
  } finally { for (const dir of [live, merged]) { const node = fs.has(dir); if (node) { for (const name of fs.list(node)) fs.unlink(`${dir}/${name}`, ctx.sh.cred); fs.rmdir(dir, ctx.sh.cred); } } }
  return status;
};
