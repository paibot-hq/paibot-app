// Storage: volumes (PV), the claims for them (PVC) and the classes that make them (StorageClass), as the controllers, a made-up CSI driver and the kubelets work on
// them. The files themselves are in ./files.ts. Objects: spec.claimRef ties a volume to its claim, a VolumeAttachment a volume to a node.
import { add, addKind, all, CONTROLLERS, find, FILTERS, HOLDS, iso, KUBELETS, matches, memoryOf, PREBIND, SCORES, STOPS, tell, idle, type Cluster, type Meta, type Spec, type Thing } from './cluster.ts';
import { bytesOf, CLAIMS, clean, diskOf, enc64, hostAt, hostPath, mountsOf, refresh, securityOf, volume, volumesOf, weight, type Laid } from './files.ts';
import { COMPLETE, names, POD, PODS, Refused, SHAPES, TOP, type Shape } from './manifest.ts';
import { stable } from './merge.ts';
import { AGE, eventsOf, field, lines, NAME, notes, REPORTS, STORED, TABLES, when } from './print.ts';
import type { Obj, Value } from './yaml.ts';

addKind('PersistentVolume', 'persistentvolumes', 'pv', '', { namespaced: false });
addKind('PersistentVolumeClaim', 'persistentvolumeclaims', 'pvc', '');
addKind('StorageClass', 'storageclasses', 'sc', 'storage.k8s.io', { namespaced: false });
addKind('CSIDriver', 'csidrivers', '', 'storage.k8s.io', { namespaced: false });
addKind('VolumeAttachment', 'volumeattachments', '', 'storage.k8s.io', { namespaced: false });

type Labels = Record<string, string>;
interface Wanted { matchLabels?: Labels; matchExpressions?: { key: string; operator: string; values?: string[] }[] }
export interface VolumeSpec {
  capacity?: { storage?: Value }; accessModes?: string[]; persistentVolumeReclaimPolicy?: string; storageClassName?: string; volumeMode?: string; mountOptions?: string[]; claimRef?: { apiVersion?: string; kind?: string; name: string; namespace: string; uid?: string };
  nodeAffinity?: { required?: { nodeSelectorTerms: { matchExpressions?: { key: string; operator: string; values?: string[] }[] }[] } };
  csi?: { driver: string; volumeHandle: string; fsType?: string; readOnly?: boolean; volumeAttributes?: Labels }; hostPath?: { path: string; type?: string }; local?: { path: string; fsType?: string }; nfs?: { server: string; path: string; readOnly?: boolean };
}
export interface ClaimSpec { accessModes?: string[]; resources?: { requests?: { storage?: Value }; limits?: Obj }; storageClassName?: string; volumeName?: string; volumeMode?: string; selector?: Wanted; dataSource?: Obj; dataSourceRef?: Obj }
interface ClassFields { provisioner: string; parameters?: Labels; reclaimPolicy?: string; volumeBindingMode?: string; allowVolumeExpansion?: boolean; mountOptions?: string[] }
interface Attached { attacher: string; nodeName: string; source: { persistentVolumeName: string } }
interface Known { phase?: string; capacity?: Obj; accessModes?: string[]; attached?: boolean; message?: string; conditions?: Thing['status']['conditions'] }
const pvOf = (t: Thing) => t.spec as unknown as VolumeSpec, claimOf = (t: Thing) => t.spec as unknown as ClaimSpec, classOf = (t: Thing) => t as unknown as Thing & ClassFields, tiedOf = (t: Thing) => t.spec as unknown as Attached, statusOf = (t: Thing) => (t.status ??= {}) as Known;
// When things under way will be done, by the object's uid and what it is.
const dueOf = (k: Cluster) => (k as Cluster & { storage?: { due: Record<string, number> } }).storage ??= { due: {} };
// Whether something that takes a while is done; begins it when it has not begun.
function takes(k: Cluster, what: string, ms: number): boolean { const { due } = dueOf(k), at = due[what] ??= k.at + ms; if (k.at < at) return false; delete due[what]; return true; }
// True the first time, and then every so often: for what a controller says again and again.
function often(k: Cluster, what: string, ms = 15_000): boolean { const { due } = dueOf(k); if (due[what] !== undefined && k.at < due[what]) return false; due[what] = k.at + ms; return true; }

const MODES = ['ReadOnlyMany', 'ReadWriteMany', 'ReadWriteOnce', 'ReadWriteOncePod'];
const SHORT: Labels = { ReadWriteOnce: 'RWO', ReadOnlyMany: 'ROX', ReadWriteMany: 'RWX', ReadWriteOncePod: 'RWOP' };
const modesText = (modes: string[] = []) => Object.keys(SHORT).filter(mode => modes.includes(mode)).map(mode => SHORT[mode]).join(',');
// The drivers of the practice cluster: they work where an object CSIDriver of their name is there (/opt/practice/storage.yaml). A disk hangs on one node at a time;
// shared files are open to all.
export const DRIVERS: Record<string, { modes: string[]; attach: boolean }> = { 'csi.example.com': { modes: ['ReadWriteOnce', 'ReadWriteOncePod'], attach: true }, 'files.csi.example.com': { modes: MODES, attach: false } };
const installed = (k: Cluster, name: string) => name in DRIVERS && !!find(k, 'CSIDriver', name);
const DEFAULT = 'storageclass.kubernetes.io/is-default-class', CHOSEN = 'volume.kubernetes.io/selected-node', KEEP_CLAIM = 'kubernetes.io/pvc-protection', KEEP_VOLUME = 'kubernetes.io/pv-protection', CONTROLLER = 'persistentvolume-controller', WAITS = 'WaitForFirstConsumer', NO_MAKER = 'kubernetes.io/no-provisioner';
const isDefault = (sc: Thing) => sc.metadata.annotations?.[DEFAULT] === 'true';
// Of several default classes the newest counts.
const defaultClass = (k: Cluster) => all(k, 'StorageClass').filter(isDefault).sort((a, b) => b.metadata.creationTimestamp.localeCompare(a.metadata.creationTimestamp) || (a.metadata.name < b.metadata.name ? -1 : 1))[0];
const classNamed = (k: Cluster, name: string | undefined) => name ? find(k, 'StorageClass', name) : undefined;
const latest = (k: Cluster, claim: Thing) => classNamed(k, claimOf(claim).storageClassName);
const QUANTITY = /^[+-]?(\d+|\d+\.\d*|\.\d+)(([KMGTPE]i)|[munkMGTPE]|[eE][+-]?\d+)?$/;
// Manifests
const wanted = names('matchLabels matchExpressions');
SHAPES.PersistentVolume = { ...TOP, spec: { ...names('accessModes persistentVolumeReclaimPolicy storageClassName volumeMode mountOptions claimRef nodeAffinity volumeAttributesClassName'), capacity: null, csi: names('driver volumeHandle fsType readOnly volumeAttributes nodeStageSecretRef nodePublishSecretRef controllerExpandSecretRef'), hostPath: names('path type'), local: names('path fsType'), nfs: names('server path readOnly') } };
const CLAIM: Shape = { ...names('accessModes storageClassName volumeName volumeMode dataSource dataSourceRef volumeAttributesClassName'), resources: names('requests limits'), selector: wanted };
SHAPES.PersistentVolumeClaim = { ...TOP, spec: CLAIM };
SHAPES.StorageClass = { ...TOP, ...names('provisioner parameters reclaimPolicy volumeBindingMode allowVolumeExpansion mountOptions allowedTopologies') };
SHAPES.CSIDriver = { ...TOP, spec: names('attachRequired podInfoOnMount fsGroupPolicy volumeLifecycleModes storageCapacity tokenRequests requiresRepublish seLinuxMount') };
SHAPES.VolumeAttachment = { ...TOP, spec: names('attacher nodeName source') };
const ITEMS = { items: { ...names('key path mode'), fieldRef: names('fieldPath apiVersion'), resourceFieldRef: names('resource containerName divisor') } }, CONFIG: Shape = { ...names('name defaultMode optional'), ...ITEMS };
POD.volumes = { name: null, emptyDir: names('medium sizeLimit'), configMap: CONFIG, secret: { ...names('secretName defaultMode optional'), ...ITEMS }, downwardAPI: { defaultMode: null, ...ITEMS }, hostPath: names('path type'), persistentVolumeClaim: names('claimName readOnly'), nfs: names('server path readOnly'), csi: names('driver readOnly fsType volumeAttributes nodePublishSecretRef'), image: names('reference pullPolicy'),
  projected: { defaultMode: null, sources: { configMap: CONFIG, secret: CONFIG, downwardAPI: ITEMS, serviceAccountToken: names('path expirationSeconds audience') } }, ephemeral: { volumeClaimTemplate: { metadata: null, spec: CLAIM } } };
for (const which of ['containers', 'initContainers']) if (POD[which]) (POD[which] as Shape).volumeMounts = names('name mountPath subPath subPathExpr readOnly mountPropagation recursiveReadOnly');

const invalid = (path: string, value: Value | undefined, why: string) => `${path}: Invalid value: ${JSON.stringify(value ?? '')}: ${why}`;
const amount = (value: Value | undefined, path: string, faults: string[]) => {
  if (value === undefined || value === null) { faults.push(`${path}[storage]: Required value`); return; }
  if (!QUANTITY.test(String(value))) throw new Refused(`Error from server (BadRequest): quantities must match the regular expression '^([+-]?[0-9.]+)([eEinumkKMGTP]*[-+]?[0-9]*)$'`);
  if (bytesOf(value) <= 0) faults.push(invalid(`${path}[storage]`, String(value), 'must be greater than zero'));
};
function modes(list: string[] | undefined, faults: string[], claim: boolean) {
  if (!list?.length) { faults.push(`spec.accessModes: Required value${claim ? ': at least 1 access mode is required' : ''}`); return; }
  for (const mode of list) if (!MODES.includes(mode)) faults.push(`spec.accessModes: Unsupported value: ${JSON.stringify(mode)}: supported values: ${MODES.map(one => `"${one}"`).join(', ')}`);
  if (list.includes('ReadWriteOncePod') && list.length > 1) faults.push('spec.accessModes: Forbidden: may not use ReadWriteOncePod with other access modes');
}
// What a manifest that is applied again leaves out stays: only an edit of the whole object (with its uid) takes it away.
const keep = <T extends object>(now: T, had: T, ...fields: (keyof T)[]) => { for (const one of fields) if (now[one] === undefined && had[one] !== undefined) now[one] = had[one]; };
const less = (spec: object, ...fields: string[]) => stable(Object.fromEntries(Object.entries(spec).filter(([key, value]) => !fields.includes(key) && value !== undefined)));
COMPLETE.PersistentVolumeClaim = (k, thing, faults, had) => {
  const spec = claimOf(thing);
  if (had && !thing.metadata.uid) keep(spec, claimOf(had), 'volumeName', 'storageClassName', 'volumeMode');
  modes(spec.accessModes, faults, true);
  amount(spec.resources?.requests?.storage, 'spec.resources', faults);
  spec.volumeMode ??= 'Filesystem';
  if (!/^(Filesystem|Block)$/.test(spec.volumeMode)) faults.push(`spec.volumeMode: Unsupported value: ${JSON.stringify(spec.volumeMode)}: supported values: "Block", "Filesystem"`);
  if (spec.dataSource ?? spec.dataSourceRef) throw new Refused('dataSource: スナップショットや複製からの作成は、練習用の環境では使えません');
  if (!had) { delete (thing as Partial<Thing>).status; thing.metadata.finalizers = [KEEP_CLAIM]; if (spec.storageClassName === undefined) { const sc = defaultClass(k); if (sc) spec.storageClassName = sc.metadata.name; } return; }
  if (faults.length) return;
  const old = claimOf(had), now = bytesOf(spec.resources?.requests?.storage), was = bytesOf(old.resources?.requests?.storage), bound = statusOf(had).phase === 'Bound';
  if (less(spec, 'resources') !== less(old, 'resources') || (now !== was && !bound)) { faults.push('spec: Forbidden: spec is immutable after creation except resources.requests and volumeAttributesClassName for bound claims'); return; }
  if (now < was && now < bytesOf(statusOf(had).capacity?.storage)) faults.push('spec.resources.requests.storage: Forbidden: field can not be less than status.capacity');
  const sc = latest(k, had);
  if (now > was && !(sc && classOf(sc).allowVolumeExpansion)) throw new Refused(`Error from server (Forbidden): persistentvolumeclaims "${thing.metadata.name}" is forbidden: only dynamically provisioned pvc can be resized and the storageclass that provisions the pvc must support resize`);
};
const SOURCES = ['csi', 'hostPath', 'local', 'nfs'] as const;
COMPLETE.PersistentVolume = (_, thing, faults, had) => {
  const spec = pvOf(thing), sources = SOURCES.filter(one => spec[one]);
  if (had && !thing.metadata.uid) keep(spec, pvOf(had), 'claimRef', 'persistentVolumeReclaimPolicy', 'volumeMode', 'storageClassName');
  if (!spec.capacity) faults.push('spec.capacity: Required value'); else amount(spec.capacity.storage, 'spec.capacity', faults);
  modes(spec.accessModes, faults, false);
  if (!sources.length) faults.push('spec: Required value: must specify a volume type');
  for (const one of sources.slice(1)) faults.push(`spec.${one}: Forbidden: may not specify more than 1 volume type`);
  spec.persistentVolumeReclaimPolicy ??= 'Retain'; spec.volumeMode ??= 'Filesystem';
  if (!/^(Delete|Recycle|Retain)$/.test(spec.persistentVolumeReclaimPolicy)) faults.push(`spec.persistentVolumeReclaimPolicy: Unsupported value: ${JSON.stringify(spec.persistentVolumeReclaimPolicy)}: supported values: "Delete", "Recycle", "Retain"`);
  if (spec.hostPath && !spec.hostPath.path) faults.push('spec.hostPath.path: Required value');
  if (spec.hostPath) spec.hostPath.type ??= '';
  if (spec.local && !spec.nodeAffinity?.required) faults.push('spec.nodeAffinity: Required value: Local volume requires node affinity');
  if (spec.nfs && !spec.nfs.server) faults.push('spec.nfs.server: Required value');
  if (spec.csi && !spec.csi.volumeHandle) faults.push('spec.csi.volumeHandle: Required value');
  if (spec.claimRef && !spec.claimRef.namespace) faults.push('spec.claimRef.namespace: Required value');
  if (!had) { delete (thing as Partial<Thing>).status; thing.metadata.finalizers = [KEEP_VOLUME]; return; }
  if (!faults.length && SOURCES.some(one => stable(spec[one]) !== stable(pvOf(had)[one]))) faults.push('spec.persistentvolumesource: Forbidden: spec.persistentvolumesource is immutable after creation');
};
COMPLETE.StorageClass = (_, thing, faults, had) => {
  const sc = classOf(thing);
  delete (thing as Partial<Thing>).spec;
  if (!sc.provisioner) faults.push('provisioner: Required value');
  sc.reclaimPolicy ??= 'Delete'; sc.volumeBindingMode ??= 'Immediate';
  if (!/^(Delete|Retain)$/.test(sc.reclaimPolicy)) faults.push(`reclaimPolicy: Unsupported value: ${JSON.stringify(sc.reclaimPolicy)}: supported values: "Delete", "Retain"`);
  if (!/^(Immediate|WaitForFirstConsumer)$/.test(sc.volumeBindingMode)) faults.push(`volumeBindingMode: Unsupported value: ${JSON.stringify(sc.volumeBindingMode)}: supported values: "Immediate", "WaitForFirstConsumer"`);
  if (!had || faults.length) return;
  const old = classOf(had);
  if (stable(old.parameters ?? {}) !== stable(sc.parameters ?? {})) faults.push('parameters: Forbidden: updates to parameters are forbidden.');
  if (old.provisioner !== sc.provisioner) faults.push('provisioner: Forbidden: updates to provisioner are forbidden.');
  if (old.reclaimPolicy !== sc.reclaimPolicy) faults.push('reclaimPolicy: Forbidden: updates to reclaimPolicy are forbidden.');
  if (old.volumeBindingMode !== sc.volumeBindingMode) faults.push(invalid('volumeBindingMode', sc.volumeBindingMode, 'field is immutable'));
};
COMPLETE.CSIDriver = (_, thing) => { const spec = thing.spec as unknown as Obj; spec.attachRequired ??= true; spec.podInfoOnMount ??= false; spec.fsGroupPolicy ??= 'ReadWriteOnceWithFSType'; spec.volumeLifecycleModes ??= ['Persistent']; spec.storageCapacity ??= false; spec.requiresRepublish ??= false; };
// What is fixed in a ConfigMap or a Secret stays (`immutable`).
for (const kind of ['ConfigMap', 'Secret']) {
  const before = COMPLETE[kind];
  COMPLETE[kind] = (k, thing, faults, had) => {
    before?.(k, thing, faults, had);
    const now = thing as unknown as { immutable?: boolean; binaryData?: Obj }, old = had as unknown as typeof now | undefined;
    if (kind === 'ConfigMap') for (const value of Object.values(thing.data ?? {}) as Value[]) if (typeof value !== 'string') throw new Refused(`Error from server (BadRequest): ConfigMap in version "v1" cannot be handled as a ConfigMap: json: cannot unmarshal ${typeof value === 'number' ? 'number' : typeof value === 'boolean' ? 'bool' : value === null ? 'null' : 'object'} into Go struct field ConfigMap.data of type string`);
    if (kind === 'Secret') for (const value of Object.values(thing.data ?? {})) if (!/^[A-Za-z0-9+/\s]*={0,2}\s*$/.test(String(value)) || String(value).replace(/\s/g, '').length % 4) throw new Refused(`Error from server (BadRequest): Secret in version "v1" cannot be handled as a Secret: illegal base64 data at input byte ${Math.max(0, [...String(value)].findIndex(c => !/[A-Za-z0-9+/]/.test(c)))}`);
    for (const key of Object.keys(thing.data ?? {})) if (!/^[-._a-zA-Z0-9]+$/.test(key)) faults.push(`data[${key}]: Invalid value: ${JSON.stringify(key)}: a valid config key must consist of alphanumeric characters, '-', '_' or '.' (e.g. 'key.name',  or 'KEY_NAME',  or 'key-name', regex used for validation is '[-._a-zA-Z0-9]+')`);
    if (kind === 'Secret' && had && (thing.type ?? 'Opaque') !== had.type) faults.push(invalid('type', thing.type, 'field is immutable'));
    if (!old?.immutable) return;
    const sorted = (map: Obj | undefined) => JSON.stringify(Object.entries(map ?? {}).sort(([a], [b]) => a < b ? -1 : 1)), data = { ...thing.data, ...Object.fromEntries(Object.entries(thing.stringData ?? {}).map(([key, value]) => [key, enc64(String(value))])) };
    if (now.immutable !== true) faults.push('immutable: Forbidden: field is immutable when `immutable` is set');
    if (sorted(data) !== sorted(had!.data) || sorted(now.binaryData) !== sorted(old.binaryData)) faults.push('data: Forbidden: field is immutable when `immutable` is set');
  };
}
// The volumes of a pod and where they are laid in.
const KINDS_OF = ['emptyDir', 'configMap', 'secret', 'downwardAPI', 'hostPath', 'persistentVolumeClaim', 'projected', 'nfs', 'csi', 'ephemeral', 'image'] as const;
PODS.push((p, path, faults) => {
  const volumes = volumesOf(p), seen = new Set<string>();
  volumes.forEach((v, i) => {
    const at = `${path}.volumes[${i}]`, kinds = KINDS_OF.filter(one => one in v);
    if (!v.name) faults.push(`${at}.name: Required value`); else if (!/^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/.test(v.name)) faults.push(invalid(`${at}.name`, v.name, "a lowercase RFC 1123 label must consist of lower case alphanumeric characters or '-', and must start and end with an alphanumeric character (e.g. 'my-name',  or '123-abc', regex used for validation is '[a-z0-9]([-a-z0-9]*[a-z0-9])?')"));
    if (seen.has(v.name)) faults.push(`${at}.name: Duplicate value: "${v.name}"`);
    seen.add(v.name);
    for (const one of kinds.slice(1)) faults.push(`${at}.${one}: Forbidden: may not specify more than 1 volume type`);
    if (kinds.includes('csi') || kinds.includes('image')) throw new Refused(`volumes の ${kinds[0]}: 練習用の環境では使えません`);
    if (!kinds.length || v.emptyDir === null) v.emptyDir = {};
    if (v.hostPath) { if (!v.hostPath.path) faults.push(`${at}.hostPath.path: Required value`); v.hostPath.type ??= ''; if (!['', 'DirectoryOrCreate', 'Directory', 'FileOrCreate', 'File', 'Socket', 'CharDevice', 'BlockDevice'].includes(v.hostPath.type)) faults.push(`${at}.hostPath.type: Unsupported value: "${v.hostPath.type}": supported values: "BlockDevice", "CharDevice", "Directory", "DirectoryOrCreate", "File", "FileOrCreate", "Socket"`); }
    if (v.persistentVolumeClaim && !v.persistentVolumeClaim.claimName) faults.push(`${at}.persistentVolumeClaim.claimName: Required value`);
    if (v.secret && !v.secret.secretName) faults.push(`${at}.secret.secretName: Required value`);
    if (v.configMap && !v.configMap.name) faults.push(`${at}.configMap.name: Required value`);
    for (const [kind, from] of [['configMap', v.configMap], ['secret', v.secret], ['projected', v.projected], ['downwardAPI', v.downwardAPI]] as const) {
      if (!from) continue;
      from.defaultMode ??= 0o644;
      if (from.defaultMode > 0o777 || from.defaultMode < 0) faults.push(invalid(`${at}.${kind}.defaultMode`, from.defaultMode, 'must be a number between 0 and 0777 (octal), both inclusive'));
      if ('items' in from) from.items?.forEach((item, j) => { if (kind !== 'downwardAPI' && !item.key) faults.push(`${at}.${kind}.items[${j}].key: Required value`); if (!item.path) faults.push(`${at}.${kind}.items[${j}].path: Required value`); else if (item.path.startsWith('/')) faults.push(invalid(`${at}.${kind}.items[${j}].path`, item.path, 'must be a relative path')); else if (item.path.split('/').includes('..')) faults.push(invalid(`${at}.${kind}.items[${j}].path`, item.path, "must not contain '..'")); if ((item.mode ?? 0) > 0o777) faults.push(invalid(`${at}.${kind}.items[${j}].mode`, item.mode, 'must be a number between 0 and 0777 (octal), both inclusive')); });
    }
  });
  for (const which of ['initContainers', 'containers'] as const) (p[which] ?? []).forEach((c, i) => {
    const places = new Set<string>();
    mountsOf(c).forEach((mount, j) => {
      const at = `${path}.${which}[${i}].volumeMounts[${j}]`;
      if (!mount.name) faults.push(`${at}.name: Required value`); else if (!seen.has(mount.name)) faults.push(`${at}.name: Not found: "${mount.name}"`);
      if (!mount.mountPath) faults.push(`${at}.mountPath: Required value`); else if (places.has(mount.mountPath)) faults.push(invalid(`${at}.mountPath`, mount.mountPath, 'must be unique'));
      if (mount.subPath?.startsWith('/')) faults.push(invalid(`${at}.subPath`, mount.subPath, 'must be a relative path')); else if (mount.subPath?.split('/').includes('..')) faults.push(invalid(`${at}.subPath`, mount.subPath, "must not contain '..'"));
      places.add(mount.mountPath);
    });
  });
});

// Claims and volumes
const claimNames = (pod: Thing): string[] => volumesOf(pod.spec).flatMap(v => v.persistentVolumeClaim ? [v.persistentVolumeClaim.claimName] : v.ephemeral ? [`${pod.metadata.name}-${v.name}`] : []);
const usersOf = (k: Cluster, claim: Thing) => all(k, 'Pod', claim.metadata.namespace).filter(pod => claimNames(pod).includes(claim.metadata.name));
const over = (pod: Thing) => /^(Succeeded|Failed)$/.test(pod.status?.phase ?? '');
const boundTo = (k: Cluster, claim: Thing): Thing | undefined => { const name = claimOf(claim).volumeName; return statusOf(claim).phase === 'Bound' && name ? find(k, 'PersistentVolume', name) : undefined; };
const mark = (thing: Thing, notes: Labels) => { thing.metadata.annotations = { ...thing.metadata.annotations, ...notes }; };
function fitsNode(pv: Thing, node: Thing): boolean {
  const terms = pvOf(pv).nodeAffinity?.required?.nodeSelectorTerms;
  return !terms || terms.some(term => (term.matchExpressions ?? []).every(({ key, operator, values = [] }) => { const got = node.metadata.labels?.[key]; return operator === 'In' ? got !== undefined && values.map(String).includes(got) : operator === 'NotIn' ? got === undefined || !values.map(String).includes(got) : operator === 'Exists' ? got !== undefined : operator === 'DoesNotExist' ? got === undefined : false; }));
}
const chosen = (labels: Labels | undefined, want: Wanted | undefined) => !want || ((!want.matchLabels || matches(labels, want.matchLabels)) && (want.matchExpressions ?? []).every(({ key, operator, values = [] }) => operator === 'In' ? values.map(String).includes(labels?.[key] ?? '\0') : operator === 'NotIn' ? !values.map(String).includes(labels?.[key] ?? '\0') : operator === 'Exists' ? key in (labels ?? {}) : !(key in (labels ?? {}))));
// Why a volume cannot be a claim's, or null.
function unfit(pv: Thing, claim: Thing): string | null {
  const have = pvOf(pv), want = claimOf(claim);
  if ((have.volumeMode ?? 'Filesystem') !== (want.volumeMode ?? 'Filesystem')) return 'incompatible volumeMode';
  if (!(want.accessModes ?? []).every(mode => have.accessModes?.includes(mode))) return 'incompatible accessMode';
  if (bytesOf(have.capacity?.storage) < bytesOf(want.resources?.requests?.storage)) return 'requested PV is too small';
  if ((have.storageClassName ?? '') !== (want.storageClassName ?? '')) return 'storageClassName does not match';
  return null;
}
const isFor = (pv: Thing, claim: Thing) => { const ref = pvOf(pv).claimRef; return !!ref && ref.name === claim.metadata.name && ref.namespace === claim.metadata.namespace && (!ref.uid || ref.uid === claim.metadata.uid); };
// The volume made by hand that suits a claim: one kept for it, or else the smallest that is large enough.
function match(k: Cluster, claim: Thing, node?: Thing): Thing | undefined {
  const free = all(k, 'PersistentVolume').filter(pv => !pv.metadata.deletionTimestamp && !unfit(pv, claim) && (isFor(pv, claim) || (!pvOf(pv).claimRef && statusOf(pv).phase === 'Available')) && (!node || fitsNode(pv, node)));
  return free.find(pv => isFor(pv, claim)) ?? free.filter(pv => chosen(pv.metadata.labels, claimOf(claim).selector)).sort((a, b) => bytesOf(pvOf(a).capacity?.storage) - bytesOf(pvOf(b).capacity?.storage) || (a.metadata.name < b.metadata.name ? -1 : 1))[0];
}
function bind(k: Cluster, claim: Thing, pv: Thing) {
  const spec = pvOf(pv), { metadata: meta } = claim;
  if (!isFor(pv, claim) || !spec.claimRef?.uid) { spec.claimRef = { apiVersion: 'v1', kind: 'PersistentVolumeClaim', name: meta.name, namespace: meta.namespace!, uid: meta.uid }; mark(pv, { 'pv.kubernetes.io/bound-by-controller': 'yes' }); }
  if (!claimOf(claim).volumeName) mark(claim, { 'pv.kubernetes.io/bound-by-controller': 'yes' });
  claimOf(claim).volumeName = pv.metadata.name; mark(claim, { 'pv.kubernetes.io/bind-completed': 'yes' });
  statusOf(pv).phase = 'Bound';
  Object.assign(statusOf(claim), { phase: 'Bound', accessModes: spec.accessModes, capacity: { ...spec.capacity } });
}
const say = (k: Cluster, about: Thing, reason: string, message: string, from = CONTROLLER, type: 'Normal' | 'Warning' = 'Normal') => { if (often(k, `${about.metadata.uid} ${reason} ${message}`)) tell(k, about, reason, message, from, type); };
const hexOf = (text: string, length = 17) => { let h = 2166136261, out = ''; for (let n = 0; out.length < length; n++) { for (const c of `${n}${text}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619); out += (h >>> 0).toString(16).padStart(8, '0'); } return out.slice(0, length); };

function pending(k: Cluster, claim: Thing) {
  const spec = claimOf(claim), status = statusOf(claim);
  status.phase = 'Pending';
  // A class may be made the default one after the claim.
  if (spec.storageClassName === undefined) { const sc = defaultClass(k); if (sc) spec.storageClassName = sc.metadata.name; }
  if (spec.volumeName) {
    const pv = find(k, 'PersistentVolume', spec.volumeName);
    if (!pv) return;
    if (pvOf(pv).claimRef && !isFor(pv, claim)) { say(k, claim, 'FailedBinding', `volume "${spec.volumeName}" already bound to a different claim.`, CONTROLLER, 'Warning'); return; }
    const why = unfit(pv, claim);
    if (why) say(k, claim, 'VolumeMismatch', `Cannot bind to requested volume "${spec.volumeName}": ${why}`, CONTROLLER, 'Warning'); else bind(k, claim, pv);
    return;
  }
  const sc = latest(k, claim), node = claim.metadata.annotations?.[CHOSEN], waits = !!sc && classOf(sc).volumeBindingMode === WAITS && !node, pv = match(k, claim);
  if (pv && (!waits || isFor(pv, claim)) && (!node || !sc || classOf(sc).volumeBindingMode !== WAITS)) { bind(k, claim, pv); return; }
  if (waits) {
    const pods = usersOf(k, claim).filter(pod => !over(pod) && !pod.spec.nodeName).map(pod => pod.metadata.name);
    if (pods.length) say(k, claim, 'WaitForPodScheduled', `waiting for pod${pods.length > 1 ? 's' : ''} ${pods.join(',')} to be scheduled`); else say(k, claim, WAITS, 'waiting for first consumer to be created before binding');
    return;
  }
  if (!spec.storageClassName) { say(k, claim, 'FailedBinding', 'no persistent volumes available for this claim and no storage class is set'); return; }
  if (!sc) { say(k, claim, 'ProvisioningFailed', `storageclass.storage.k8s.io "${spec.storageClassName}" not found`, CONTROLLER, 'Warning'); return; }
  provision(k, claim, classOf(sc));
}
function provision(k: Cluster, claim: Thing, sc: Thing & ClassFields) {
  const { provisioner } = sc, spec = claimOf(claim), { uid, name, namespace } = claim.metadata, by = `${provisioner}_csi-controller-0`;
  if (provisioner.startsWith('kubernetes.io/')) { say(k, claim, 'ProvisioningFailed', `no volume plugin matched name: ${provisioner}`, CONTROLLER, 'Warning'); return; }
  mark(claim, { 'volume.beta.kubernetes.io/storage-provisioner': provisioner, 'volume.kubernetes.io/storage-provisioner': provisioner });
  say(k, claim, 'ExternalProvisioning', `Waiting for a volume to be created either by the external provisioner '${provisioner}' or manually by the system administrator. If volume creation is delayed, please verify that the provisioner is running and correctly registered.`);
  if (!installed(k, provisioner)) return;
  const driver = DRIVERS[provisioner], bad = (spec.accessModes ?? []).find(mode => !driver.modes.includes(mode));
  say(k, claim, 'Provisioning', `External provisioner is provisioning volume for claim "${namespace}/${name}"`, by);
  if (spec.selector) { say(k, claim, 'ProvisioningFailed', `failed to provision volume with StorageClass "${sc.metadata.name}": claim Selector is not supported`, by, 'Warning'); return; }
  if (bad) { say(k, claim, 'ProvisioningFailed', `failed to provision volume with StorageClass "${sc.metadata.name}": rpc error: code = InvalidArgument desc = volume access mode ${bad} is not supported by this driver (supported: ${driver.modes.join(', ')})`, by, 'Warning'); return; }
  if (!takes(k, `${uid} provision`, 1500)) return;
  const id = `pvc-${uid}`;
  add(k, { apiVersion: 'v1', kind: 'PersistentVolume', metadata: { name: id, annotations: { 'pv.kubernetes.io/provisioned-by': provisioner }, finalizers: [...(sc.reclaimPolicy === 'Delete' ? ['external-provisioner.volume.kubernetes.io/finalizer'] : []), KEEP_VOLUME] } as Partial<Meta> & { name: string },
    spec: { accessModes: spec.accessModes, capacity: { storage: spec.resources!.requests!.storage! }, claimRef: { apiVersion: 'v1', kind: 'PersistentVolumeClaim', name, namespace: namespace!, uid }, csi: { driver: provisioner, ...(driver.attach && { fsType: sc.parameters?.['csi.storage.k8s.io/fstype'] ?? 'ext4' }), volumeHandle: `vol-${hexOf(uid)}`, volumeAttributes: { 'storage.kubernetes.io/csiProvisionerIdentity': `${Math.floor(k.at / 86_400_000)}-${hexOf(provisioner, 4)}-${provisioner}` } }, persistentVolumeReclaimPolicy: sc.reclaimPolicy, storageClassName: sc.metadata.name, volumeMode: spec.volumeMode ?? 'Filesystem', ...(sc.mountOptions && { mountOptions: sc.mountOptions }) } as unknown as Spec, status: {} });
  tell(k, claim, 'ProvisioningSucceeded', `Successfully provisioned volume ${id}`, by);
  bind(k, claim, find(k, 'PersistentVolume', id)!);
}
// A claim that asks for more than it has: first the volume grows, then, where it is used, what is on it.
function grow(k: Cluster, claim: Thing, pv: Thing) {
  const want = claimOf(claim).resources?.requests?.storage, status = statusOf(claim), { uid } = claim.metadata, driver = pvOf(pv).csi?.driver ?? '';
  if (!(bytesOf(want) > bytesOf(status.capacity?.storage))) return;
  const by = `external-resizer ${driver}`;
  if (bytesOf(pvOf(pv).capacity?.storage) < bytesOf(want)) {
    if (!installed(k, driver)) { say(k, claim, 'ExternalExpanding', 'waiting for an external controller to expand this PVC', 'volume_expand'); return; }
    say(k, claim, 'Resizing', `External resizer is resizing volume ${pv.metadata.name}`, by);
    status.conditions = [{ type: 'Resizing', status: 'True', lastTransitionTime: status.conditions?.[0]?.lastTransitionTime ?? iso(k.at) }];
    if (!takes(k, `${uid} grow`, 1500)) return;
    pvOf(pv).capacity = { storage: want };
    if (DRIVERS[driver].attach) { status.conditions = [{ type: 'FileSystemResizePending', status: 'True', lastTransitionTime: iso(k.at), message: 'Waiting for user to (re-)start a pod to finish file system resize of volume on node.' }]; tell(k, claim, 'FileSystemResizeRequired', 'Require file system resize of volume on node', by); }
  }
  const pod = usersOf(k, claim).find(one => one.status?.phase === 'Running');
  if (DRIVERS[driver]?.attach && !(pod && takes(k, `${uid} spread`, 2000))) return;
  status.capacity = { storage: want! }; delete status.conditions;
  if (pod && DRIVERS[driver]?.attach) tell(k, claim, 'FileSystemResizeSuccessful', `MountVolume.NodeExpandVolume succeeded for volume "${pv.metadata.name}" ${pod.spec.nodeName}`, 'kubelet'); else tell(k, claim, 'VolumeResizeSuccessful', 'Resize volume succeeded', by);
}
const gone = (k: Cluster, thing: Thing) => { k.things = k.things.filter(t => t !== thing); };
const handleOf = (pv: Thing) => `csi/${pvOf(pv).csi?.driver}/${pvOf(pv).csi?.volumeHandle}`;
const tiesOf = (k: Cluster, pv: Thing) => all(k, 'VolumeAttachment').filter(one => tiedOf(one).source.persistentVolumeName === pv.metadata.name);
// What becomes of a volume whose claim is gone.
function reclaim(k: Cluster, pv: Thing) {
  const spec = pvOf(pv), status = statusOf(pv), { uid } = pv.metadata, fail = (why: string) => { status.phase = 'Failed'; status.message = why; tell(k, pv, 'VolumeFailedDelete', why, CONTROLLER, 'Warning'); };
  if (spec.persistentVolumeReclaimPolicy === 'Retain') return;
  if (spec.persistentVolumeReclaimPolicy === 'Recycle') {
    const { hostPath: host, nfs } = spec;
    if (!host && !nfs) { status.phase = 'Failed'; status.message = 'no volume plugin matched'; tell(k, pv, 'VolumeFailedRecycle', 'No recycler plugin found for the volume!', CONTROLLER, 'Warning'); return; }
    if (!takes(k, `${uid} recycle`, 4000)) return;
    // The scrubbing pod runs on whatever node; a host path is emptied where the data is.
    for (const { tree, top } of host ? all(k, 'Node').map(node => hostAt(k, node.metadata.name, host.path)) : [{ tree: diskOf(k, `nfs/${nfs!.server}:${nfs!.path}`), top: '' }]) for (const path of Object.keys(tree)) if (path !== top && path.startsWith(top ? `${top}/` : '')) delete tree[path];
    delete spec.claimRef; status.phase = 'Available'; tell(k, pv, 'VolumeRecycled', 'Volume recycled', CONTROLLER);
    return;
  }
  if (spec.csi && installed(k, spec.csi.driver)) {
    if (tiesOf(k, pv).length) { say(k, pv, 'VolumeFailedDelete', `persistentvolume ${pv.metadata.name} is still attached to node ${tiedOf(tiesOf(k, pv)[0]).nodeName}`, `${spec.csi.driver}_csi-controller-0`, 'Warning'); return; }
    if (!takes(k, `${uid} delete`, 1500)) return;
    delete k.disks?.[handleOf(pv)]; gone(k, pv);
    return;
  }
  if (spec.csi) return;
  if (!spec.hostPath) { fail(`error getting deleter volume plugin for volume "${pv.metadata.name}": no deletable volume plugin matched`); return; }
  if (!/^\/tmp\/.+/.test(spec.hostPath.path)) { fail(`host_path deleter only supports /tmp/.+ but received provided ${spec.hostPath.path}`); return; }
  gone(k, pv);
}
CONTROLLERS.push(k => {
  const claims = all(k, 'PersistentVolumeClaim'), volumes = all(k, 'PersistentVolume'), before = JSON.stringify([...claims, ...volumes].map(t => [t.metadata.name, t.status, t.metadata.deletionTimestamp]));
  for (const pod of all(k, 'Pod')) for (const v of volumesOf(pod.spec)) if (v.ephemeral && !pod.metadata.deletionTimestamp && !find(k, 'PersistentVolumeClaim', `${pod.metadata.name}-${v.name}`, pod.metadata.namespace)) add(k, { apiVersion: 'v1', kind: 'PersistentVolumeClaim', metadata: { ...(v.ephemeral.volumeClaimTemplate.metadata as Partial<Meta>), name: `${pod.metadata.name}-${v.name}`, namespace: pod.metadata.namespace, ownerReferences: [{ apiVersion: 'v1', kind: 'Pod', name: pod.metadata.name, uid: pod.metadata.uid, controller: true }] }, spec: structuredClone(v.ephemeral.volumeClaimTemplate.spec) as unknown as Spec, status: {} });
  for (const claim of claims) {
    const status = statusOf(claim), { metadata: meta } = claim;
    // One that another controller made has not been through the API server's defaults.
    if (!status.phase) { if (!meta.deletionTimestamp) meta.finalizers ??= [KEEP_CLAIM]; claimOf(claim).volumeMode ??= 'Filesystem'; }
    if (meta.ownerReferences?.[0]?.kind === 'Pod' && !k.things.some(t => t.metadata.uid === meta.ownerReferences![0].uid)) meta.deletionTimestamp ??= iso(k.at);
    if (meta.deletionTimestamp && !usersOf(k, claim).some(pod => pod.spec.nodeName)) { meta.finalizers = meta.finalizers?.filter(one => one !== KEEP_CLAIM); if (!meta.finalizers?.length) { gone(k, claim); continue; } }
    if (status.phase === 'Bound') {
      const pv = find(k, 'PersistentVolume', claimOf(claim).volumeName ?? '');
      if (!pv || !isFor(pv, claim)) { status.phase = 'Lost'; delete status.capacity; delete status.accessModes; tell(k, claim, 'ClaimLost', `Bound claim has lost ${pv ? 'reference to' : 'its'} PersistentVolume. Data on the volume is lost!`, CONTROLLER, 'Warning'); } else grow(k, claim, pv);
    } else if (status.phase !== 'Lost' && !meta.deletionTimestamp) pending(k, claim);
  }
  for (const pv of volumes) {
    if (!k.things.includes(pv)) continue;
    const status = statusOf(pv), ref = pvOf(pv).claimRef, claim = ref && find(k, 'PersistentVolumeClaim', ref.name, ref.namespace);
    status.phase ??= 'Available';
    if (!ref) { if (status.phase !== 'Available') { status.phase = 'Available'; delete status.message; } } else if (ref.uid && (!claim || claim.metadata.uid !== ref.uid)) { if (status.phase === 'Bound' || status.phase === 'Available') status.phase = 'Released'; } else if (!ref.uid) status.phase = 'Available';
    // Deleted by hand: it goes when no claim has it any more.
    if (pv.metadata.deletionTimestamp && status.phase !== 'Bound') { if (pvOf(pv).persistentVolumeReclaimPolicy === 'Delete') delete k.disks?.[handleOf(pv)]; gone(k, pv); continue; }
    if (status.phase === 'Released') reclaim(k, pv);
  }
  attach(k);
  return before !== JSON.stringify([...all(k, 'PersistentVolumeClaim'), ...all(k, 'PersistentVolume')].map(t => [t.metadata.name, t.status, t.metadata.deletionTimestamp])) || Object.values(dueOf(k).due).some(at => at > k.at && at < k.at + 5000);
});

// Volumes on nodes
const hangs = (pv: Thing) => { const { csi } = pvOf(pv); return !!csi && (DRIVERS[csi.driver]?.attach ?? true); };
const many = (pv: Thing) => (pvOf(pv).accessModes ?? []).some(mode => mode === 'ReadWriteMany' || mode === 'ReadOnlyMany');
const disksOf = (k: Cluster, pod: Thing): Thing[] => claimNames(pod).flatMap(name => { const claim = find(k, 'PersistentVolumeClaim', name, pod.metadata.namespace), pv = claim && boundTo(k, claim); return pv && hangs(pv) ? [pv] : []; });
function attach(k: Cluster) {
  const pods = all(k, 'Pod').filter(pod => pod.spec.nodeName && !over(pod) && volumesOf(pod.spec).length), used = pods.flatMap(pod => disksOf(k, pod).map(pv => ({ pod, pv, node: pod.spec.nodeName })));
  for (const { pod, pv, node } of used) {
    if (pod.metadata.deletionTimestamp) continue;
    const ties = tiesOf(k, pv), mine = ties.find(one => tiedOf(one).nodeName === node), { driver } = pvOf(pv).csi!;
    if (mine) { if (!statusOf(mine).attached && takes(k, `${mine.metadata.uid} attach`, 1000)) statusOf(mine).attached = true; if (statusOf(mine).attached && !pod.run?.told[`tied ${pv.metadata.name}`]) { (pod.run ??= { containers: [], told: {} }).told[`tied ${pv.metadata.name}`] = true; tell(k, pod, 'SuccessfulAttachVolume', `AttachVolume.Attach succeeded for volume "${pv.metadata.name}"`, 'attachdetach-controller'); } continue; }
    if ((ties.length && !many(pv)) || !installed(k, driver)) continue;
    add(k, { apiVersion: 'storage.k8s.io/v1', kind: 'VolumeAttachment', metadata: { name: `csi-${hexOf(`${pv.metadata.name}${driver}${node}`, 64)}`, annotations: { 'csi.alpha.kubernetes.io/node-id': node } }, spec: { attacher: driver, nodeName: node, source: { persistentVolumeName: pv.metadata.name } } as unknown as Spec, status: { attached: false } as unknown as Thing['status'] });
  }
  for (const tie of all(k, 'VolumeAttachment')) if (!used.some(one => one.pv.metadata.name === tiedOf(tie).source.persistentVolumeName && one.node === tiedOf(tie).nodeName) && takes(k, `${tie.metadata.uid} detach`, 1500)) gone(k, tie);
}

// What the kubelet lays into a pod for a claim, or why it cannot.
CLAIMS.backing = (k, pod, name): Laid => {
  const claim = find(k, 'PersistentVolumeClaim', name, pod.metadata.namespace), pv = claim && boundTo(k, claim), node = pod.spec.nodeName, unmounted = `Unable to attach or mount volumes: unmounted volumes=[${volumesOf(pod.spec).filter(v => v.persistentVolumeClaim?.claimName === name).map(v => v.name).join(' ')}], unattached volumes=[], failed to process volumes=[${volumesOf(pod.spec).filter(v => v.persistentVolumeClaim?.claimName === name).map(v => v.name).join(' ')}]: error processing PVC ${pod.metadata.namespace}/${name}: `;
  if (!claim) return { lack: `persistentvolumeclaim "${name}" not found`, told: `${unmounted}failed to fetch PVC from API server: persistentvolumeclaims "${name}" not found` };
  if (!pv) return { lack: 'PVC is not bound', told: `${unmounted}PVC is not bound` };
  const spec = pvOf(pv), id = pv.metadata.name, { fsGroup } = securityOf(pod.spec);
  if (spec.volumeMode === 'Block') return { lack: 'volumeMode', told: `Unable to attach or mount volumes: volume ${id} has volumeMode Block, but is specified in volumeMounts` };
  if (spec.hostPath) { const laid = hostPath(k, node, spec.hostPath); return laid.lack === undefined ? laid : { ...laid, told: `MountVolume.SetUp failed for volume "${id}" : ${laid.lack}` }; }
  if (spec.local) { const at = hostAt(k, node, spec.local.path); return at.tree[at.top] ? { ...at, from: '/dev/vdb1', type: 'ext4' } : { lack: 'path', told: `MountVolume.NewMounter initialization failed for volume "${id}" : path "${spec.local.path}" does not exist` }; }
  if (spec.nfs) return { tree: diskOf(k, `nfs/${spec.nfs.server}:${spec.nfs.path}`, 0o777), ro: spec.nfs.readOnly, from: `${spec.nfs.server}:${spec.nfs.path}`, type: 'nfs4' };
  const { driver } = spec.csi!;
  if (!installed(k, driver)) return { lack: 'driver', told: `MountVolume.MountDevice failed for volume "${id}" : kubernetes.io/csi: attacher.MountDevice failed to create newCsiDriverClient: driver name ${driver} not found in the list of registered CSI drivers` };
  if (hangs(pv)) {
    const ties = tiesOf(k, pv), mine = ties.find(one => tiedOf(one).nodeName === node);
    if (!mine && ties.length && !many(pv)) {
      const others = usersOf(k, claim).filter(one => one !== pod && one.spec.nodeName === tiedOf(ties[0]).nodeName).map(one => one.metadata.name);
      return { lack: 'attached', reason: 'FailedAttachVolume', told: `Multi-Attach error for volume "${id}" Volume is ${others.length ? `already used by pod(s) ${others.join(', ')}` : "already exclusively attached to one node and can't be attached to another"}` };
    }
    if (!mine || !statusOf(mine).attached) return { lack: 'waits', quiet: true };
  }
  const tree = diskOf(k, handleOf(pv)), top = tree[''];
  if (fsGroup && top.g !== fsGroup) for (const file of Object.values(tree)) { file.g = fsGroup; file.m |= file.t === 'd' ? 0o2070 : 0o060; }
  return { tree, from: DRIVERS[driver].attach ? '/dev/vdb' : `files.example.com:/${spec.csi!.volumeHandle}`, type: DRIVERS[driver].attach ? spec.csi!.fsType ?? 'ext4' : 'nfs4', room: bytesOf(statusOf(claim).capacity?.storage) };
};
HOLDS.push((k, pod) => {
  for (const v of volumesOf(pod.spec)) {
    const laid = volume(k, pod, v);
    if (laid.lack === undefined) continue;
    if (laid.quiet) return { reason: '', message: '', quiet: true };
    return { reason: laid.reason ?? 'FailedMount', message: laid.told ?? `MountVolume.SetUp failed for volume "${v.name}" : ${laid.lack}`, ...(laid.reason && { from: 'attachdetach-controller' }) };
  }
  return null;
});
// Once in a while the kubelet looks after the volumes of its pods: what has changed in a ConfigMap, and emptyDirs that have grown too large.
KUBELETS.push(k => {
  let moved = false;
  for (const pod of all(k, 'Pod')) {
    if (!pod.run?.volumes || over(pod) || idle(k, pod.spec.nodeName)) continue;
    moved = refresh(k, pod) || moved;
    for (const v of volumesOf(pod.spec)) {
      const most = v.emptyDir?.sizeLimit, tree = pod.run.volumes[v.name]?.tree;
      if (!most || !tree || weight(tree) <= memoryOf(most) * 1048576 || pod.metadata.deletionTimestamp || pod.run.told.over) continue;
      const message = `Usage of EmptyDir volume "${v.name}" exceeds the limit "${most}". `;
      tell(k, pod, 'Evicted', message, 'kubelet', 'Warning'); tell(k, pod, 'Killing', `Stopping container ${pod.spec.containers[0].name}`, 'kubelet');
      for (const box of pod.run.containers) if (box.state === 'running') Object.assign(box, { last: { exit: 137, reason: 'Error', from: box.since, to: k.at }, state: 'terminated', reason: undefined, exit: 137, ready: false, since: k.at, until: undefined });
      pod.run.told.over = moved = true; pod.status = { ...pod.status, phase: 'Failed', reason: 'Evicted', message };
    }
  }
  return moved;
});

// The scheduler
const unbound = (k: Cluster, pod: Thing) => claimNames(pod).flatMap(name => { const claim = find(k, 'PersistentVolumeClaim', name, pod.metadata.namespace); return claim && !boundTo(k, claim) ? [claim] : []; });
const later = (k: Cluster, claim: Thing) => { const sc = latest(k, claim); return !!sc && classOf(sc).volumeBindingMode === WAITS && !claimOf(claim).volumeName; };
STOPS.push((k, pod) => {
  for (const name of claimNames(pod)) {
    const claim = find(k, 'PersistentVolumeClaim', name, pod.metadata.namespace);
    if (!claim) return volumesOf(pod.spec).some(v => v.persistentVolumeClaim?.claimName === name) ? `persistentvolumeclaim "${name}" not found` : `waiting for ephemeral volume controller to create the persistentvolumeclaim "${name}"`;
    if (claim.metadata.deletionTimestamp) return `persistentvolumeclaim "${name}" is being deleted`;
    if (statusOf(claim).phase === 'Lost') return `persistentvolumeclaim "${name}" bound to non-existent persistentvolume "${claimOf(claim).volumeName}"`;
    if (!boundTo(k, claim) && !later(k, claim)) return 'pod has unbound immediate PersistentVolumeClaims';
  }
  return null;
});
FILTERS.push((k, pod, node) => {
  for (const name of claimNames(pod)) {
    const claim = find(k, 'PersistentVolumeClaim', name, pod.metadata.namespace), pv = claim && boundTo(k, claim);
    if (!claim) continue;
    if (pv && !fitsNode(pv, node)) return "node(s) didn't match PersistentVolume's node affinity";
    if (claimOf(claim).accessModes?.includes('ReadWriteOncePod') && usersOf(k, claim).some(one => one !== pod && one.spec.nodeName && !over(one))) return 'node has pod using PersistentVolumeClaim with the same name and ReadWriteOncePod access mode';
    if (!pv) { const sc = latest(k, claim); if (sc && classOf(sc).provisioner === NO_MAKER && !match(k, claim, node)) return "node(s) didn't find available persistent volumes to bind"; }
  }
  return null;
});
SCORES.push((k, pod, node) => unbound(k, pod).some(claim => claim.metadata.annotations?.[CHOSEN] === node.metadata.name) ? -1000 : 0);
PREBIND.push((k, pod, node) => {
  const claims = unbound(k, pod);
  for (const claim of claims) { const pv = match(k, claim, node); if (pv) bind(k, claim, pv); else mark(claim, { [CHOSEN]: node.metadata.name }); }
  return claims.every(claim => boundTo(k, claim));
});

// What kubectl shows
const phase = (t: Thing) => t.metadata.deletionTimestamp ? 'Terminating' : statusOf(t).phase ?? 'Pending';
const claimText = (t: Thing) => { const ref = pvOf(t).claimRef; return ref ? `${ref.namespace}/${ref.name}` : ''; };
TABLES.PersistentVolume = { columns: [NAME, ['CAPACITY', t => String(pvOf(t).capacity?.storage ?? '')], ['ACCESS MODES', t => modesText(pvOf(t).accessModes)], ['RECLAIM POLICY', t => pvOf(t).persistentVolumeReclaimPolicy ?? ''], ['STATUS', phase], ['CLAIM', claimText], ['STORAGECLASS', t => pvOf(t).storageClassName ?? ''], ['VOLUMEATTRIBUTESCLASS', () => '<unset>'], ['REASON', () => ''], AGE], wide: [['VOLUMEMODE', t => pvOf(t).volumeMode ?? '<unset>']] };
TABLES.PersistentVolumeClaim = { columns: [NAME, ['STATUS', phase], ['VOLUME', t => claimOf(t).volumeName ?? ''], ['CAPACITY', t => String(statusOf(t).capacity?.storage ?? '')], ['ACCESS MODES', t => modesText(statusOf(t).accessModes)], ['STORAGECLASS', t => claimOf(t).storageClassName ?? ''], ['VOLUMEATTRIBUTESCLASS', () => '<unset>'], AGE], wide: [['VOLUMEMODE', t => claimOf(t).volumeMode ?? '<unset>']] };
TABLES.StorageClass = { columns: [['NAME', t => `${t.metadata.name}${isDefault(t) ? ' (default)' : ''}`], ['PROVISIONER', t => classOf(t).provisioner], ['RECLAIMPOLICY', t => classOf(t).reclaimPolicy ?? ''], ['VOLUMEBINDINGMODE', t => classOf(t).volumeBindingMode ?? ''], ['ALLOWVOLUMEEXPANSION', t => String(classOf(t).allowVolumeExpansion ?? false)], AGE] };
const driverOf = (t: Thing) => t.spec as unknown as { attachRequired: boolean; podInfoOnMount: boolean; storageCapacity: boolean; requiresRepublish: boolean; volumeLifecycleModes: string[] };
TABLES.CSIDriver = { columns: [NAME, ['ATTACHREQUIRED', t => String(driverOf(t).attachRequired)], ['PODINFOONMOUNT', t => String(driverOf(t).podInfoOnMount)], ['STORAGECAPACITY', t => String(driverOf(t).storageCapacity)], ['TOKENREQUESTS', () => '<unset>'], ['REQUIRESREPUBLISH', t => String(driverOf(t).requiresRepublish)], ['MODES', t => driverOf(t).volumeLifecycleModes.join(',')], AGE] };
TABLES.VolumeAttachment = { columns: [NAME, ['ATTACHER', t => tiedOf(t).attacher], ['PV', t => tiedOf(t).source.persistentVolumeName], ['NODE', t => tiedOf(t).nodeName], ['ATTACHED', t => String(statusOf(t).attached ?? false)], AGE] };

const finalizers = (t: Thing) => `[${(t.metadata.finalizers ?? []).join(' ')}]`;
const rows = (list: [string, string][], pad = '    ', least = 0) => { const wide = Math.max(least, ...list.map(([name]) => name.length + 3)); return list.map(([name, value]) => `${pad}${`${name}:`.padEnd(wide)}${value}\n`).join(''); };
REPORTS.PersistentVolume = (k, t) => {
  const { metadata: meta } = t, spec = pvOf(t), w = 17, terms = spec.nodeAffinity?.required?.nodeSelectorTerms, yes = (value: boolean | undefined) => String(value ?? false);
  const source = spec.csi ? rows([['Type', 'CSI (a Container Storage Interface (CSI) volume source)'], ['Driver', spec.csi.driver], ['FSType', spec.csi.fsType ?? ''], ['VolumeHandle', spec.csi.volumeHandle], ['ReadOnly', yes(spec.csi.readOnly)], ['VolumeAttributes', `    ${lines(spec.csi.volumeAttributes, 27)}`]])
    : spec.hostPath ? rows([['Type', 'HostPath (bare host directory volume)'], ['Path', spec.hostPath.path], ['HostPathType', spec.hostPath.type ?? '']]) : spec.local ? rows([['Type', 'LocalVolume (a persistent volume backed by local storage on a node)'], ['Path', spec.local.path]]) : rows([['Type', 'NFS (an NFS mount that lasts the lifetime of a pod)'], ['Server', spec.nfs?.server ?? ''], ['Path', spec.nfs?.path ?? ''], ['ReadOnly', yes(spec.nfs?.readOnly)]]);
  return field('Name', meta.name, w) + field('Labels', lines(meta.labels, w), w) + field('Annotations', notes(t, w), w) + field('Finalizers', finalizers(t), w) + field('StorageClass', spec.storageClassName ?? '', w) + field('Status', phase(t), w) + field('Claim', claimText(t), w) + field('Reclaim Policy', spec.persistentVolumeReclaimPolicy ?? '', w) + field('Access Modes', modesText(spec.accessModes), w) + field('VolumeMode', spec.volumeMode ?? '', w) + field('Capacity', String(spec.capacity?.storage ?? ''), w)
    + (terms ? `Node Affinity:   \n  Required Terms:  \n${terms.map((term, i) => `    Term ${i}:        ${(term.matchExpressions ?? []).map(one => `${one.key} ${one.operator.toLowerCase()} [${(one.values ?? []).join(', ')}]`).join('\n                   ')}\n`).join('')}` : field('Node Affinity', '<none>', w)) + field('Message', statusOf(t).message ?? '', w) + `Source:\n${source}` + eventsOf(k, t, w);
};
REPORTS.PersistentVolumeClaim = (k, t) => {
  const { metadata: meta } = t, spec = claimOf(t), status = statusOf(t), w = 15, users = usersOf(k, t).map(pod => pod.metadata.name).sort();
  return field('Name', meta.name, w) + field('Namespace', meta.namespace!, w) + field('StorageClass', spec.storageClassName ?? '', w) + field('Status', phase(t), w) + field('Volume', spec.volumeName ?? '', w) + field('Labels', lines(meta.labels, w), w) + field('Annotations', notes(t, w), w) + field('Finalizers', finalizers(t), w) + field('Capacity', String(status.capacity?.storage ?? ''), w) + field('Access Modes', modesText(status.accessModes), w) + field('VolumeMode', spec.volumeMode ?? '', w) + field('Used By', users.join(`\n${' '.repeat(w)}`) || '<none>', w)
    + (status.conditions?.length ? `Conditions:\n  Type                      Status  LastProbeTime                     LastTransitionTime                Reason  Message\n  ----                      ------  -----------------                 ------------------                ------  -------\n${status.conditions.map(one => `  ${one.type.padEnd(26)}${one.status.padEnd(8)}${'Mon, 01 Jan 0001 00:00:00 +0000'.padEnd(34)}${(one.lastTransitionTime ? when(Date.parse(one.lastTransitionTime)) : '').padEnd(34)}        ${one.message ?? ''}\n`).join('')}` : '') + eventsOf(k, t, w);
};
REPORTS.StorageClass = (k, t) => {
  const sc = classOf(t), w = 23;
  return field('Name', t.metadata.name, w) + field('IsDefaultClass', isDefault(t) ? 'Yes' : 'No', w) + field('Annotations', notes(t, w).replace(/^(\s*\S+): /gm, '$1='), w) + field('Provisioner', sc.provisioner, w) + field('Parameters', sc.parameters ? Object.entries(sc.parameters).map(([key, value]) => `${key}=${value}`).sort().join(',') : '<none>', w) + field('AllowVolumeExpansion', sc.allowVolumeExpansion === undefined ? '<unset>' : sc.allowVolumeExpansion ? 'True' : 'False', w)
    + field('MountOptions', sc.mountOptions ? `\n  ${sc.mountOptions.join('\n  ')}` : '<none>', w) + field('ReclaimPolicy', sc.reclaimPolicy ?? '', w) + field('VolumeBindingMode', sc.volumeBindingMode ?? '', w) + eventsOf(k, t, w);
};
// The places and the volumes of a pod in `describe`. The token of its service account is laid in by the cluster itself.
const tokenOf = (pod: Thing) => (pod.spec as unknown as { automountServiceAccountToken?: boolean }).automountServiceAccountToken === false || volumesOf(pod.spec).some(v => v.name.startsWith('kube-api-access-')) ? null : `kube-api-access-${hexOf(pod.metadata.uid, 5).replace(/[01aeiou]/g, 'x')}`;
STORED.mounts = (c, pad, pod) => mountLines(pod ?? null, c, pad);
STORED.volumes = (spec, pad, pod) => volumeLines(spec, pod ?? null, pad);
function mountLines(pod: Thing | null, c: Spec['containers'][number], pad: string): string {
  const token = pod && tokenOf(pod), list = mountsOf(c).map(one => [one.mountPath, one.name, `${one.readOnly ? 'ro' : 'rw'}${one.subPath ? `,path="${one.subPath}"` : ''}`]);
  if (token) list.push(['/var/run/secrets/kubernetes.io/serviceaccount', token, 'ro']);
  return `${pad}Mounts:${list.length ? '' : '  <none>'}\n${list.sort((a, b) => a[0] < b[0] ? -1 : 1).map(([path, name, how]) => `${pad}  ${path} from ${name} (${how})\n`).join('')}`;
}
function volumeLines(spec: Spec, pod: Thing | null, pad = ''): string {
  const token = pod && tokenOf(pod), yes = (value: boolean | undefined) => String(value ?? false), of = (list: [string, string][]) => rows(list, `${pad}    `);
  const said = volumesOf(spec).map(v => `${pad}  ${v.name}:\n${v.persistentVolumeClaim ? of([['Type', 'PersistentVolumeClaim (a reference to a PersistentVolumeClaim in the same namespace)'], ['ClaimName', v.persistentVolumeClaim.claimName], ['ReadOnly', yes(v.persistentVolumeClaim.readOnly)]])
    : v.configMap ? of([['Type', 'ConfigMap (a volume populated by a ConfigMap)'], ['Name', v.configMap.name ?? ''], ['Optional', yes(v.configMap.optional)]]) : v.secret ? of([['Type', 'Secret (a volume populated by a Secret)'], ['SecretName', v.secret.secretName ?? ''], ['Optional', yes(v.secret.optional)]])
    : v.hostPath ? of([['Type', 'HostPath (bare host directory volume)'], ['Path', v.hostPath.path], ['HostPathType', v.hostPath.type ?? '']]) : v.nfs ? of([['Type', 'NFS (an NFS mount that lasts the lifetime of a pod)'], ['Server', v.nfs.server], ['Path', v.nfs.path], ['ReadOnly', yes(v.nfs.readOnly)]])
    : v.downwardAPI ? `${pad}    Type:  DownwardAPI (a volume populated by information about the pod)\n${pad}    Items:\n${(v.downwardAPI.items ?? []).map(one => `${pad}      ${one.fieldRef?.fieldPath ?? one.resourceFieldRef?.resource} -> ${one.path}\n`).join('')}` : v.ephemeral ? of([['Type', 'EphemeralVolume (an inline specification for a volume that gets created and deleted with the pod)'], ['StorageClass', String((v.ephemeral.volumeClaimTemplate.spec as Obj).storageClassName ?? '')]])
    : v.projected ? of([['Type', 'Projected (a volume that contains injected data from multiple sources)'], ...v.projected.sources.flatMap((one): [string, string][] => one.serviceAccountToken ? [['TokenExpirationSeconds', String(one.serviceAccountToken.expirationSeconds ?? 3600)]] : one.configMap ? [['ConfigMapName', one.configMap.name ?? ''], ['Optional', yes(one.configMap.optional)]] : one.secret ? [['SecretName', one.secret.name ?? ''], ['Optional', yes(one.secret.optional)]] : [['DownwardAPI', 'true']])])
    : of([['Type', "EmptyDir (a temporary directory that shares a pod's lifetime)"], ['Medium', v.emptyDir?.medium ?? ''], ['SizeLimit', v.emptyDir?.sizeLimit === undefined ? '<unset>' : String(v.emptyDir.sizeLimit)]])}`);
  if (token) said.push(`${pad}  ${token}:\n${of([['Type', 'Projected (a volume that contains injected data from multiple sources)'], ['TokenExpirationSeconds', '3607'], ['ConfigMapName', 'kube-root-ca.crt'], ['Optional', 'false'], ['DownwardAPI', 'true']])}`);
  return said.length ? `${pad}Volumes:\n${said.join('')}` : `${pad}${'Volumes:'.padEnd(pod ? 18 : 15)}<none>\n`;
}

// What a cluster needs for volumes made on demand, as a file that a lab's setup applies: `kubectl apply -f /opt/practice/storage.yaml`.
export const STORAGE_YAML = `# 練習用の置き場所: 架空の CSI ドライバー2つと、StorageClass 2つ
apiVersion: storage.k8s.io/v1
kind: CSIDriver
metadata:
  name: csi.example.com
spec:
  attachRequired: true
---
apiVersion: storage.k8s.io/v1
kind: CSIDriver
metadata:
  name: files.csi.example.com
spec:
  attachRequired: false
---
# 1つのノードにつなぐディスク（RWO・RWOP）
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: standard
  annotations:
    storageclass.kubernetes.io/is-default-class: "true"
provisioner: csi.example.com
reclaimPolicy: Delete
volumeBindingMode: WaitForFirstConsumer
allowVolumeExpansion: true
---
# 何台ものノードから同時に使える共有フォルダ（RWX も使える）
apiVersion: storage.k8s.io/v1
kind: StorageClass
metadata:
  name: shared
provisioner: files.csi.example.com
reclaimPolicy: Delete
volumeBindingMode: Immediate
allowVolumeExpansion: true
`;
