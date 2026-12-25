// Who may do what in the practice cluster: the kubeconfig that kubectl reads (a real file), the users it stands for (certificates, tokens of service
// accounts, --as), roles and bindings, certificate signing requests, and what Pod Security Admission and the security settings of a container keep out.
import { PROGRAMS, programs, type Ctx } from '../shell/shell.ts';
import { FsError } from '../shell/vfs.ts';
import { randomBytes } from '../shell/commands/ssh-lib.ts';
import type { Machine } from '../shell/machine.ts';
import { lookup } from '../shell/state.ts';
import { embed, keyPem, PKI, pemOf, readCert, readKey, sign, type Cert } from './certs.ts';
import { add, addKind, all, apiVersion, BOOT, CONTROLLERS, FAILURES, find, findKind, IMAGES, imageOf, iso, KINDS, matches, MISFITS, pushedOf, REFUSALS, taggedOf, type Cluster, type Container, type Kind, type Spec, type Thing } from './cluster.ts';
import { numberOf } from './build.ts';
import { ALONE, COMMANDS, CREATE, GATES, inside, LABELED, make, named, notFound, place, podOf, SESSION, until, VALUED, type Call } from './kubectl.ts';
import { ADMISSION, COMPLETE, names, POD, readThing, Refused, SHAPES, TOP, WARNED } from './manifest.ts';
import { mountsOf, USERS } from './files.ts';
import { AGE, age, eventsOf, field, jsonPath, lines, NAME, notes, refOf, REPORTS, table, TABLES, type Column } from './print.ts';
import { readYaml, writeYaml, YamlError, type Obj, type Value } from './yaml.ts';

export const RBAC = 'rbac.authorization.k8s.io';
export interface Rule { apiGroups?: string[]; resources?: string[]; resourceNames?: string[]; nonResourceURLs?: string[]; verbs: string[] }
interface Subject { kind: string; name: string; namespace?: string; apiGroup?: string }
type Role = Thing & { rules?: Rule[]; aggregationRule?: { clusterRoleSelectors?: { matchLabels?: Record<string, string> }[] } };
type Binding = Thing & { subjects?: Subject[]; roleRef: { apiGroup?: string; kind: string; name: string } };
export interface Who { name: string; groups: string[]; id?: string }
export interface Ask { verb: string; group?: string; resource?: string; sub?: string; name?: string; ns?: string; url?: string }

addKind('Role', 'roles', '', RBAC); addKind('RoleBinding', 'rolebindings', '', RBAC);
addKind('ClusterRole', 'clusterroles', '', RBAC, { namespaced: false }); addKind('ClusterRoleBinding', 'clusterrolebindings', '', RBAC, { namespaced: false });
addKind('ServiceAccount', 'serviceaccounts', 'sa', ''); addKind('CertificateSigningRequest', 'certificatesigningrequests', 'csr', 'certificates.k8s.io', { namespaced: false });
const RULES = names('apiGroups resources resourceNames nonResourceURLs verbs'), REF = names('apiGroup kind name'), SUBJECT = names('apiGroup kind name namespace');
SHAPES.Role = { ...names('apiVersion kind'), metadata: TOP.metadata, rules: RULES };
SHAPES.ClusterRole = { ...SHAPES.Role, aggregationRule: { clusterRoleSelectors: names('matchLabels matchExpressions') } };
SHAPES.RoleBinding = SHAPES.ClusterRoleBinding = { ...names('apiVersion kind'), metadata: TOP.metadata, roleRef: REF, subjects: SUBJECT };
SHAPES.ServiceAccount = { ...names('apiVersion kind automountServiceAccountToken'), metadata: TOP.metadata, imagePullSecrets: names('name'), secrets: names('name namespace') };
SHAPES.CertificateSigningRequest = { ...TOP, spec: names('request signerName usages expirationSeconds username groups uid extra') };
for (const name of 'as as-group as-uid token user cluster server client-certificate client-key certificate-authority kubeconfig verb resource resource-name non-resource-url clusterrole role group serviceaccount aggregation-rule duration audience subresource target copy-to set-image profile bound-object-kind bound-object-name'.split(' ')) VALUED.add(name);
for (const name of 'list embed-certs insecure-skip-tls-verify minify flatten share-processes same-node replace attach config\0raw'.split(' ')) ALONE.add(name.replace('\0', ' '));

// ---- What a new cluster has ----
const READ = ['get', 'list', 'watch'], WRITE = ['create', 'delete', 'deletecollection', 'patch', 'update'], ALL = [...WRITE, ...READ];
const rule = (group: string, resources: string, verbs: string[] | string): Rule => ({ apiGroups: [group], resources: resources.split(' '), verbs: typeof verbs === 'string' ? verbs.split(' ') : verbs });
const APPS = 'daemonsets deployments deployments/scale replicasets replicasets/scale statefulsets statefulsets/scale', CORE = 'configmaps endpoints persistentvolumeclaims pods replicationcontrollers replicationcontrollers/scale serviceaccounts services';
const VIEW = [rule('', `${CORE} persistentvolumeclaims/status pods/status services/status`, READ), rule('', 'bindings events limitranges namespaces namespaces/status pods/log resourcequotas resourcequotas/status', READ), rule('discovery.k8s.io', 'endpointslices', READ), rule('apps', `controllerrevisions ${APPS} daemonsets/status deployments/status replicasets/status statefulsets/status`, READ), rule('autoscaling', 'horizontalpodautoscalers horizontalpodautoscalers/status', READ), rule('batch', 'cronjobs cronjobs/status jobs jobs/status', READ), rule('policy', 'poddisruptionbudgets poddisruptionbudgets/status', READ), rule('networking.k8s.io', 'ingresses ingresses/status networkpolicies', READ)];
const EDIT = [rule('', 'pods/attach pods/exec pods/portforward pods/proxy secrets services/proxy', READ), rule('', 'serviceaccounts', 'impersonate'), rule('', 'pods pods/attach pods/exec pods/portforward pods/proxy', WRITE), rule('', 'pods/eviction serviceaccounts/token', 'create'), rule('', 'configmaps events persistentvolumeclaims replicationcontrollers replicationcontrollers/scale secrets serviceaccounts services services/proxy', WRITE), rule('apps', `${APPS} deployments/rollback`, WRITE), rule('autoscaling', 'horizontalpodautoscalers', WRITE), rule('batch', 'cronjobs jobs', WRITE), rule('policy', 'poddisruptionbudgets', WRITE), rule('networking.k8s.io', 'ingresses networkpolicies', WRITE), rule('coordination.k8s.io', 'leases', ALL)];
const ADMIN = [rule('authorization.k8s.io', 'localsubjectaccessreviews', 'create'), rule(RBAC, 'rolebindings roles', ALL)];
const urls = (list: string): Rule => ({ nonResourceURLs: list.split(' '), verbs: ['get'] });
const AGGREGATE = (to: string) => ({ [`${RBAC}/aggregate-to-${to}`]: 'true' });
const ROLES: [string, Rule[], { labels?: Record<string, string>; from?: string }?][] = [
  ['admin', [], { from: 'admin' }], ['cluster-admin', [{ apiGroups: ['*'], resources: ['*'], verbs: ['*'] }, { nonResourceURLs: ['*'], verbs: ['*'] }]], ['edit', [], { from: 'edit', labels: AGGREGATE('admin') }], ['view', [], { from: 'view', labels: AGGREGATE('edit') }],
  ['system:aggregate-to-admin', ADMIN, { labels: AGGREGATE('admin') }], ['system:aggregate-to-edit', EDIT, { labels: AGGREGATE('edit') }], ['system:aggregate-to-view', VIEW, { labels: AGGREGATE('view') }],
  ['system:basic-user', [rule('authorization.k8s.io', 'selfsubjectaccessreviews selfsubjectrulesreviews', 'create'), rule('authentication.k8s.io', 'selfsubjectreviews', 'create')]],
  ['system:discovery', [urls('/api /api/* /apis /apis/* /healthz /livez /openapi /openapi/* /readyz /version /version/')]], ['system:public-info-viewer', [urls('/healthz /livez /readyz /version /version/')]],
  ['system:coredns', [rule('', 'endpoints services pods namespaces', 'list watch'), rule('discovery.k8s.io', 'endpointslices', 'list watch')]],
  ['system:kube-controller-manager', [rule('', 'events', 'create patch update'), rule('', 'secrets serviceaccounts', 'create'), rule('', 'secrets', 'delete'), rule('', 'configmaps namespaces secrets serviceaccounts', 'get'), rule('', 'secrets serviceaccounts', 'update'), rule('', 'serviceaccounts/token', 'create'), rule('*', '*', 'list watch')]],
  ['system:kube-scheduler', [rule('', 'events', 'create patch update'), rule('', 'nodes', READ), rule('', 'pods', 'delete get list watch'), rule('', 'bindings pods/binding', 'create'), rule('', 'pods/status', 'patch update'), rule('', 'replicationcontrollers services namespaces persistentvolumeclaims persistentvolumes', READ), rule('apps', 'replicasets statefulsets', READ), rule('policy', 'poddisruptionbudgets', READ), rule('storage.k8s.io', 'csinodes storageclasses csidrivers csistoragecapacities', READ)]],
  ['system:node', [rule('', 'services nodes pods', READ), rule('', 'nodes pods', 'create'), rule('', 'nodes nodes/status pods/status', 'patch update'), rule('', 'pods', 'delete'), rule('', 'events', 'create patch update'), rule('', 'configmaps secrets', READ), rule('coordination.k8s.io', 'leases', 'create delete get patch update')]],
  ['system:node-proxier', [rule('', 'nodes services', 'list watch'), rule('', 'events', 'create patch update'), rule('discovery.k8s.io', 'endpointslices', 'list watch')]],
  ['kubeadm:get-nodes', [rule('', 'nodes', 'get')]],
];
const user = (name: string): Subject => ({ apiGroup: RBAC, kind: 'User', name }), group = (name: string): Subject => ({ apiGroup: RBAC, kind: 'Group', name });
const BINDINGS: [string, string, Subject[]][] = [
  ['cluster-admin', 'cluster-admin', [group('system:masters')]], ['kubeadm:cluster-admins', 'cluster-admin', [group('kubeadm:cluster-admins')]], ['kubeadm:get-nodes', 'kubeadm:get-nodes', [group('system:bootstrappers:kubeadm:default-node-token')]], ['kubeadm:node-proxier', 'system:node-proxier', [{ kind: 'ServiceAccount', name: 'kube-proxy', namespace: 'kube-system' }]],
  ['system:basic-user', 'system:basic-user', [group('system:authenticated')]], ['system:discovery', 'system:discovery', [group('system:authenticated')]], ['system:public-info-viewer', 'system:public-info-viewer', [group('system:authenticated'), group('system:unauthenticated')]],
  ['system:coredns', 'system:coredns', [{ kind: 'ServiceAccount', name: 'coredns', namespace: 'kube-system' }]], ['system:kube-controller-manager', 'system:kube-controller-manager', [user('system:kube-controller-manager')]], ['system:kube-scheduler', 'system:kube-scheduler', [user('system:kube-scheduler')]],
];
// These are made without the cluster's counter, so that the names of what is made later stay what they were; the number follows from the name.
const idOf = (text: string) => { let h = 5381; for (const c of text) h = Math.imul(h, 33) ^ c.charCodeAt(0); return (h >>> 0).toString(16).padStart(8, '0'); };
export function quietly(k: Cluster, draft: Obj, at = k.at): Thing {
  const { made } = k, thing = add(k, draft as unknown as Thing, at);
  k.made = made; thing.metadata.uid = `${idOf(`${thing.kind}/${thing.metadata.namespace}/${thing.metadata.name}/${at}`)}-7a55-4b0e-8c1d-5e0f3c2a9b71`; thing.status ??= {};
  return thing;
}
BOOT.push((k, born) => {
  const first = { 'kubernetes.io/bootstrapping': 'rbac-defaults' }, notes_ = { [`${RBAC}/autoupdate`]: 'true' };
  for (const [name, rules, { labels, from } = {}] of ROLES) quietly(k, { apiVersion: `${RBAC}/v1`, kind: 'ClusterRole', metadata: { annotations: notes_, labels: { ...first, ...labels }, name }, ...(from && { aggregationRule: { clusterRoleSelectors: [{ matchLabels: AGGREGATE(from) }] } }), rules: structuredClone(rules) as unknown as Value } as unknown as Obj, born);
  for (const [name, role, subjects] of BINDINGS) quietly(k, { apiVersion: `${RBAC}/v1`, kind: 'ClusterRoleBinding', metadata: { annotations: notes_, labels: first, name }, roleRef: { apiGroup: RBAC, kind: 'ClusterRole', name: role }, subjects: structuredClone(subjects) as unknown as Value }, born);
  for (const name of ['coredns', 'kube-proxy']) quietly(k, { apiVersion: 'v1', kind: 'ServiceAccount', metadata: { name, namespace: 'kube-system' } }, born);
  gather(k); accounts(k, born);
});
// The roles that are put together from others by label (view, edit, admin).
function gather(k: Cluster) {
  const roles = all(k, 'ClusterRole') as Role[];
  // Again while something changes: edit is made of view's rules, admin of edit's.
  for (let turn = 0, moved = true; moved && turn < 4; turn++) { moved = false; for (const role of roles) {
    const { clusterRoleSelectors: chosen } = role.aggregationRule ?? {};
    if (!chosen) continue;
    const rules = roles.filter(other => other !== role && chosen.some(one => matches(other.metadata.labels, one.matchLabels))).flatMap(other => other.rules ?? []);
    if (rules.length !== role.rules?.length || rules.some((one, i) => one !== role.rules![i] && JSON.stringify(one) !== JSON.stringify(role.rules![i]))) { role.rules = structuredClone(rules); moved = true; }
  } }
}
// Every namespace has a service account named default.
function accounts(k: Cluster, at = k.at) {
  const have = new Set(k.things.filter(t => t.kind === 'ServiceAccount' && t.metadata.name === 'default').map(t => t.metadata.namespace));
  for (const ns of all(k, 'Namespace')) if (!have.has(ns.metadata.name) && !ns.metadata.deletionTimestamp) quietly(k, { apiVersion: 'v1', kind: 'ServiceAccount', metadata: { name: 'default', namespace: ns.metadata.name } }, at);
}
CONTROLLERS.push(k => {
  accounts(k); gather(k);
  for (const t of all(k, 'CertificateSigningRequest')) issue(k, t);
  // The old kind of token, in a Secret that names its service account.
  for (const t of all(k, 'Secret')) if (t.type === TOKEN_SECRET && !t.data?.token) {
    const sa = find(k, 'ServiceAccount', t.metadata.annotations?.['kubernetes.io/service-account.name'] ?? '', t.metadata.namespace);
    if (sa) t.data = { ...t.data, namespace: btoa(t.metadata.namespace!), token: btoa(tokenOf(k, sa)) };
  }
});
const TOKEN_SECRET = 'kubernetes.io/service-account-token';

// ---- Whether someone may do something ----
const has = (list: string[] | undefined, one: string) => !!list && (list.includes('*') || list.includes(one));
export function covers(r: Rule, ask: Ask): boolean {
  if (!has(r.verbs, ask.verb)) return false;
  if (ask.url !== undefined) return !!r.nonResourceURLs?.some(url => url === '*' || url === ask.url || (url.endsWith('*') && ask.url!.startsWith(url.slice(0, -1))));
  const { resource = '', sub } = ask, full = sub ? `${resource}/${sub}` : resource;
  return has(r.apiGroups, ask.group ?? '') && !!r.resources?.some(one => one === '*' || one === full || (!!sub && one === `*/${sub}`)) && (!r.resourceNames?.length || (ask.name !== undefined && r.resourceNames.includes(ask.name)));
}
const isFor = (s: Subject, who: Who, ns?: string) => s.kind === 'User' ? s.name === who.name : s.kind === 'Group' ? who.groups.includes(s.name) : who.name === `system:serviceaccount:${s.namespace ?? ns}:${s.name}`;
// The rules that hold for someone, in a namespace or for the whole cluster; and the bindings that point at a role which is not there.
export function rulesFor(k: Cluster, who: Who, ns?: string): { rules: Rule[]; broken: string[] } {
  const rules: Rule[] = [], broken: string[] = [];
  if (who.groups.includes('system:masters')) rules.push(...ROLES[1][1]);
  for (const b of [...all(k, 'ClusterRoleBinding'), ...(ns ? all(k, 'RoleBinding', ns) : [])] as Binding[]) {
    if (!b.subjects?.some(s => isFor(s, who, b.metadata.namespace))) continue;
    const role = find(k, b.roleRef.kind, b.roleRef.name, b.metadata.namespace) as Role | undefined;
    if (role) rules.push(...(role.rules ?? [])); else broken.push(`${b.roleRef.kind.toLowerCase()}.${RBAC} "${b.roleRef.name}" not found`);
  }
  return { rules, broken };
}
export const allowed = (k: Cluster, who: Who, ask: Ask): { ok: boolean; why: string } => { const { rules, broken } = rulesFor(k, who, ask.ns), ok = rules.some(r => covers(r, ask)); return { ok, why: ok || !broken.length ? '' : `RBAC: ${broken.length > 1 ? `[${broken.join(', ')}]` : broken[0]}` }; };
export const asAccount = (ns: string, name: string): Who => ({ name: `system:serviceaccount:${ns}:${name}`, groups: ['system:serviceaccounts', `system:serviceaccounts:${ns}`, 'system:authenticated'] });
export function refuse(who: Who, { verb, group: g = '', resource = '', sub, name, ns }: Ask, why = '') {
  return new Refused(`Error from server (Forbidden): ${resource}${g ? `.${g}` : ''}${name ? ` "${name}"` : ''} is forbidden: User "${who.name}" cannot ${verb} resource "${resource}${sub ? `/${sub}` : ''}" in API group "${g}" ${ns ? `in the namespace "${ns}"` : 'at the cluster scope'}${why ? `: ${why}` : ''}`);
}

// ---- Tokens ----
const url64 = (text: string) => btoa(text).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unurl64 = (text: string) => { try { return atob(text.replace(/-/g, '+').replace(/_/g, '/')); } catch { return ''; } };
export function tokenOf(k: Cluster, sa: Thing, seconds?: number) {
  const now = Math.floor(k.at / 1000), { name, namespace, uid } = sa.metadata;
  return [{ alg: 'RS256', kid: 'pR4ct1ce-c1u5ter-k3y' }, { aud: ['https://kubernetes.default.svc.cluster.local'], ...(seconds && { exp: now + seconds }), iat: now, iss: 'https://kubernetes.default.svc.cluster.local', 'kubernetes.io': { namespace, serviceaccount: { name, uid } }, nbf: now, sub: `system:serviceaccount:${namespace}:${name}` }].map(part => url64(JSON.stringify(part))).join('.') + `.${url64(idOf(uid + now).repeat(20))}`;
}
function byToken(k: Cluster, token: string): Who | null {
  try {
    const body = JSON.parse(unurl64(token.trim().split('.')[1] ?? '')) as { exp?: number; sub: string; 'kubernetes.io': { namespace: string; serviceaccount: { name: string; uid: string } } }, { namespace, serviceaccount: { name, uid } } = body['kubernetes.io'];
    return find(k, 'ServiceAccount', name, namespace)?.metadata.uid === uid && (!body.exp || body.exp * 1000 > k.at) ? asAccount(namespace, name) : null;
  } catch { return null; }
}
const TIMES: Record<string, number> = { s: 1, m: 60, h: 3600 };
const lasting = (text: string) => { const parts = [...text.matchAll(/(\d+)(h|m|s)/g)]; if (!parts.length || parts.map(p => p[0]).join('') !== text) throw new Refused(`error: invalid argument "${text}" for "--duration" flag: time: invalid duration "${text}"`); return parts.reduce((n, [, count, unit]) => n + Number(count) * TIMES[unit], 0); };

// ---- The kubeconfig ----
type Entry = Obj & { name: string };
interface Config { path: string; doc: Obj; missing?: true }
type List = 'clusters' | 'contexts' | 'users';
const homeOf = (ctx: Ctx) => ctx.sh.get('HOME') ?? '/';
const absolute = (ctx: Ctx, path: string) => path.startsWith('/') ? path : `${ctx.sh.cwd}/${path}`;
function configs(ctx: Ctx, given?: string): Config[] {
  const env = ctx.sh.get('KUBECONFIG'), paths = given ? [given] : env ? env.split(':').filter(Boolean) : [`${homeOf(ctx)}/.kube/config`];
  return paths.map(one => {
    const path = absolute(ctx, one);
    if (!ctx.m.fs.has(path)) { if (given) throw new Refused(`error: stat ${one}: no such file or directory`); return { path, doc: {}, missing: true as const }; }
    let text: string;
    try { text = ctx.m.fs.read(path, ctx.sh.cred); } catch (error) { throw error instanceof FsError ? new Refused(`error: error loading config file "${one}": open ${one}: ${error.message.toLowerCase()}`) : error; }
    try { const [doc] = readYaml(text); if (doc && typeof doc === 'object' && !Array.isArray(doc)) return { path, doc }; if (doc === undefined) return { path, doc: {} }; throw new YamlError('json: cannot unmarshal string into Go value of type struct { APIVersion string "json:\\"apiVersion,omitempty\\""; Kind string "json:\\"kind,omitempty\\"" }'); } catch (error) { throw error instanceof YamlError ? new Refused(`error: error loading config file "${one}": ${error.message}`) : error; }
  });
}
const entries = (doc: Obj, list: List): Entry[] => (Array.isArray(doc[list]) ? doc[list] as Entry[] : []);
const inner = { clusters: 'cluster', contexts: 'context', users: 'user' } as const;
const lookIn = (files: Config[], list: List, name: string): { file: Config; value: Obj } | null => { for (const file of files) { const found = entries(file.doc, list).find(e => String(e.name) === name); if (found) return { file, value: (found[inner[list]] ?? {}) as Obj }; } return null; };
const currentOf = (files: Config[]) => String(files.map(f => f.doc['current-context']).find(Boolean) ?? '');
const save = (ctx: Ctx, file: Config) => {
  const doc: Obj = { apiVersion: 'v1', clusters: [], contexts: [], 'current-context': '', kind: 'Config', users: [], ...file.doc };
  if (file.missing) ctx.m.fs.mkdirp(file.path.slice(0, file.path.lastIndexOf('/')) || '/', 0o750, ctx.sh.cred);
  ctx.m.fs.write(file.path, writeYaml(doc), ctx.sh.cred, '/', { mode: 0o600 });
};
// A name of an authority, a key or a certificate in the config: its text, from the file or from the data in it.
function piece(ctx: Ctx, found: { file: Config; value: Obj }, key: string): string | null {
  const data = found.value[`${key}-data`], path = found.value[key];
  if (data) { try { return atob(String(data)); } catch { throw new Refused(`error: error loading config file "${found.file.path}": illegal base64 data at input byte 0`); } }
  if (!path) return null;
  const at = String(path).startsWith('/') ? String(path) : `${found.file.path.replace(/\/[^/]*$/, '')}/${path}`;
  try { return ctx.m.fs.read(at, ctx.sh.cred); } catch (error) { if (error instanceof FsError) throw new Refused(`error: unable to read ${key} ${at} for ${found.file.path} due to open ${at}: ${error.message.toLowerCase()}`); throw error; }
}
// The authority of the cluster: the one on the control plane's disk, once that computer is there.
// The cluster keeps it too, for its signers.
type Signed = Cluster & { ca?: Cert };
const authority = (m: Machine): Cert => {
  for (const other of m.world.machines) { const cert = readCert(other.text(`${PKI}/ca.crt`)); if (cert) return cert; }
  const at = m.world.now() - m.world.now() % 86_400_000 - 12 * 86_400_000;
  return sign('CN = kubernetes', at, { years: 10, seed: 'the practice authority' });
};
export const SERVERS: (ctx: Ctx, host: string) => boolean = (ctx, host) => ['192.168.1.30', 'cp01', 'kubernetes'].includes(host) || lookup(ctx.m, host) === '192.168.1.30' || (/^(127\.0\.0\.1|localhost)$/.test(host) && ctx.m.hostname === 'cp01');
export interface Settings { context?: string; kubeconfig?: string; cluster?: string; user?: string; server?: string; token?: string; namespace?: string; cert?: string; key?: string; insecure?: boolean }
const settingsOf = (flags: Record<string, string[]>): Settings => { const f = (name: string) => flags[name]?.at(-1); return { context: f('context'), kubeconfig: f('kubeconfig'), cluster: f('cluster'), user: f('user'), server: f('server'), token: f('token'), namespace: f('namespace'), cert: f('client-certificate'), key: f('client-key'), insecure: f('insecure-skip-tls-verify') === 'true' }; };
// Where the settings lead: the namespace, and (called later) the user, once the server has answered.
export function connect(ctx: Ctx, k: Cluster, set: Settings): { ns: string; login: () => Who } {
  const files = configs(ctx, set.kubeconfig), name = set.context ?? currentOf(files), context = name ? lookIn(files, 'contexts', name) : null;
  if (name && !context) { if (set.context) throw new Refused(`error: context "${name}" does not exist`); throw new Refused(`Error in configuration: context was not found for specified context: ${name}`); }
  const ns = set.namespace ?? String(context?.value.namespace || 'default');
  return { ns, login() {
    const clusterName = set.cluster ?? String(context?.value.cluster ?? ''), cluster = lookIn(files, 'clusters', clusterName), userName = set.user ?? String(context?.value.user ?? ''), account = lookIn(files, 'users', userName);
    if (clusterName && !cluster) throw new Refused(`error: cluster "${clusterName}" does not exist`);
    if (userName && !account && !set.token) throw new Refused(`error: auth info "${userName}" does not exist`);
    const server = set.server ?? String(cluster?.value.server ?? 'http://localhost:8080'), m = /^(https?):\/\/([^/:]+)(?::(\d+))?\/?$/.exec(server), host = m?.[2] ?? server, port = Number(m?.[3] ?? (m?.[1] === 'https' ? 443 : 80));
    if (!SERVERS(ctx, host)) {
      if (/^(127\.0\.0\.1|localhost)$/.test(host)) throw new Refused(`The connection to the server ${host}:${port} was refused - did you specify the right host or port?`);
      if (/^\d+(\.\d+){3}$/.test(host)) throw new Refused(ctx.m.world.machines.some(other => other.parts.has('kube-node') && other.hostname === host) || /^192\.168\.1\.3[0-2]$/.test(host) ? `The connection to the server ${host}:${port} was refused - did you specify the right host or port?` : `Unable to connect to the server: dial tcp ${host}:${port}: i/o timeout`);
      throw new Refused(`Unable to connect to the server: dial tcp: lookup ${host} on 127.0.0.53:53: no such host`);
    }
    if (port !== 6443) throw new Refused(`The connection to the server ${host}:${port} was refused - did you specify the right host or port?`);
    const shut = GATES.map(ask => ask(ctx.m, k)).find(Boolean);
    if (shut) throw new Refused(shut.replace('192.168.1.30:', `${host}:`));
    if (m?.[1] === 'http') throw new Refused('Error from server (BadRequest): the server rejected our request for an unknown reason');
    const ca = (k as Signed).ca = authority(ctx.m), trusted = cluster && piece(ctx, cluster, 'certificate-authority');
    if (!set.insecure && !cluster?.value['insecure-skip-tls-verify'] && readCert(trusted ?? '')?.key !== ca.key) throw new Refused('Unable to connect to the server: tls: failed to verify certificate: x509: certificate signed by unknown authority');
    const who = loginAs(ctx, k, set, account, ca);
    if (!who) throw new Refused('error: You must be logged in to the server (Unauthorized)');
    return who;
  } };
}
const groupsOf = (subject: string, key: string) => subject.split(/,\s*/).map(part => part.split(/\s*=\s*/)).filter(([name]) => name === key).map(([, value]) => value);
function loginAs(ctx: Ctx, k: Cluster, set: Settings, account: { file: Config; value: Obj } | null, ca: Cert): Who | null {
  const token = set.token ?? (account?.value.token as string | undefined) ?? (account?.value.tokenFile ? ctx.m.text(String(account.value.tokenFile)) : undefined);
  const read = (path: string) => ctx.m.fs.read(path, ctx.sh.cred, ctx.sh.cwd), pem = set.cert ? read(set.cert) : account && piece(ctx, account, 'client-certificate'), key = set.key ? read(set.key) : account && piece(ctx, account, 'client-key');
  if (token && !pem) return byToken(k, token);
  if (!pem) return null;
  const cert = readCert(pem);
  if (!cert) throw new Refused('error: tls: failed to find any PEM data in certificate input');
  if (!key) throw new Refused(`error: invalid configuration: client-key-data or client-key must be specified for ${set.user ?? 'the user'} to use the clientCert authentication method.`);
  if (readKey(key) !== cert.key) throw new Refused('error: tls: private key does not match public key');
  if (cert.by !== ca.key || cert.until < ctx.m.world.now() || cert.usage === 'server') return null;
  return { name: groupsOf(cert.subject, 'CN')[0] ?? '', groups: [...groupsOf(cert.subject, 'O'), 'system:authenticated'], id: cert.serial };
}
// The file that the practice computers start with.
export function firstConfig(m: Machine): string {
  const ca = authority(m), mine = sign('O = kubeadm:cluster-admins, CN = student', ca.from, { by: ca, usage: 'client', seed: 'the student' });
  return writeYaml({ apiVersion: 'v1', clusters: [{ cluster: { 'certificate-authority-data': embed(pemOf(ca)), server: 'https://192.168.1.30:6443' }, name: 'practice' }], contexts: [{ context: { cluster: 'practice', user: 'student' }, name: 'practice' }], 'current-context': 'practice', kind: 'Config', users: [{ name: 'student', user: { 'client-certificate-data': embed(pemOf(mine)), 'client-key-data': embed(keyPem(mine.key)) } }] });
}

// ---- The session of a kubectl call ----
const OFFLINE = (what: string, words: string[], flags: Record<string, string[]>) => /^(config|kustomize|completion|options|plugin)$/.test(what) || (what === 'version' && !!flags.client) || (/^(create|run)$/.test(what) && flags['dry-run']?.at(-1) === 'client' && !flags.filename);
export function openSession(ctx: Ctx, k: Cluster, set: Settings, as?: string, groups: string[] = []) {
  const { ns, login } = connect(ctx, k, set), real = login();
  let who = real;
  if (!as && groups.length) throw new Refused('error: requesting uid, groups or user-extra for  without impersonating a user');
  if (as) {
    const sa = /^system:serviceaccount:([^:]+):([^:]+)$/.exec(as), asks: Ask[] = [sa ? { verb: 'impersonate', resource: 'serviceaccounts', name: sa[2], ns: sa[1] } : { verb: 'impersonate', resource: 'users', name: as }, ...groups.map(name => ({ verb: 'impersonate', resource: 'groups', name }))];
    for (const ask of asks) { const { ok, why } = allowed(k, real, ask); if (!ok) throw refuse(real, ask, why); }
    who = sa && !groups.length ? asAccount(sa[1], sa[2]) : { name: as, groups: [...new Set([...groups, ...(as === 'system:anonymous' ? ['system:unauthenticated'] : ['system:authenticated'])])] };
  }
  const may: Call['may'] = (verb, kind, { name, ns: at, sub } = {}) => {
    const ask: Ask = { verb, group: kind.group, resource: kind.plural, sub, name, ns: kind.namespaced ? at : undefined }, { ok, why } = allowed(k, who, ask);
    if (!ok) throw refuse(who, ask, why);
  };
  return { ns, who, may, stamp: (thing: Thing) => stamp(k, who, thing) };
}
SESSION.open = (ctx, k, what, words, flags) => {
  // `create rolebinding --user` names whom it is for.
  const { user: named_, ...rest } = flags, set = settingsOf(what === 'create' ? rest : { ...rest, ...(named_ && { user: named_ }) });
  if (what === 'config') return { ns: 'default', may: () => {} };
  if (OFFLINE(what, words, flags)) { let ns = set.namespace ?? 'default'; try { ({ ns } = connect(ctx, k, set)); } catch (error) { if (!(error instanceof Refused)) throw error; } return { ns, may: () => {} }; }
  return openSession(ctx, k, set, flags.as?.at(-1), (flags['as-group'] ?? []).flatMap(one => one.split(',')));
};
const whoOf = (c: Call): Who => c.who ?? { name: '', groups: [] };
const goText = (r: Rule) => `{${[['APIGroups', r.apiGroups], ['Resources', r.resources], ['ResourceNames', r.resourceNames], ['NonResourceURLs', r.nonResourceURLs], ['Verbs', r.verbs]].filter(([, list]) => (list as string[] | undefined)?.length).map(([name, list]) => `${name as string}:[${(list as string[]).map(one => `"${one}"`).join(', ')}]`).join(', ')}}`;
// What the server looks at that depends on who asks: nobody hands on more than they have, and a request for a certificate carries its asker.
function stamp(k: Cluster, who: Who, thing: Thing) {
  if (thing.kind === 'CertificateSigningRequest') { Object.assign(thing.spec, { username: who.name, groups: who.groups }); return; }
  if (!apiVersion(KINDS.find(one => one.kind === thing.kind)!).startsWith(RBAC)) return;
  const { namespace: ns } = thing.metadata, kind = findKind(thing.kind)!, isRole = 'rules' in thing || !('roleRef' in thing), ref = (thing as Binding).roleRef;
  if (!isRole && !ref?.name) return;
  const role = isRole ? thing as Role : find(k, ref.kind, ref.name, ns) as Role | undefined, had = find(k, thing.kind, thing.metadata.name, ns);
  if (had && JSON.stringify([(had as Role).rules, (had as Binding).subjects]) === JSON.stringify([(thing as Role).rules, (thing as Binding).subjects])) return;
  if (allowed(k, who, isRole ? { verb: 'escalate', group: RBAC, resource: kind.plural, name: thing.metadata.name, ns } : { verb: 'bind', group: RBAC, resource: ref.kind === 'Role' ? 'roles' : 'clusterroles', name: ref.name, ns }).ok) return;
  const mine = rulesFor(k, who, ns).rules, lacks = (role?.rules ?? []).filter(r => r.verbs).flatMap(r => r.nonResourceURLs ? r.nonResourceURLs.flatMap(url => r.verbs.map(verb => ({ nonResourceURLs: [url], verbs: [verb] } as Rule))) : (r.apiGroups ?? []).flatMap(g => (r.resources ?? []).map(resource => ({ apiGroups: [g], resources: [resource], ...(r.resourceNames && { resourceNames: r.resourceNames }), verbs: r.verbs.filter(verb => !(r.resourceNames ?? [undefined]).every(name => mine.some(own => (own.resources ?? []).some(one => one === '*' || one === resource) && has(own.apiGroups, g) && has(own.verbs, verb) && (!own.resourceNames?.length || (name !== undefined && own.resourceNames.includes(name)))))) })))).filter(r => r.verbs.length);
  if (lacks.length) throw new Refused(`Error from server (Forbidden): ${kind.plural}.${RBAC} "${thing.metadata.name}" is forbidden: user "${who.name}" (groups=[${who.groups.map(g => `"${g}"`).join(' ')}]) is attempting to grant RBAC permissions not currently held:\n${lacks.map(goText).join('\n')}`);
}

// ---- Checks of the objects ----
COMPLETE.Role = COMPLETE.ClusterRole = (_k, thing, faults) => {
  const role = thing as Role;
  delete (thing as Partial<Thing>).spec;
  if (!role.rules && !role.aggregationRule) (role as Role).rules = [];
  (role.rules ?? []).forEach((r, i) => {
    if (!r.verbs?.length) faults.push(`rules[${i}].verbs: Required value: verbs must contain at least one value`);
    if (r.nonResourceURLs?.length) { if (thing.kind === 'Role') faults.push(`rules[${i}].nonResourceURLs: Invalid value: ${JSON.stringify(r.nonResourceURLs)}: namespaced rules cannot apply to non-resource URLs`); return; }
    if (!r.apiGroups?.length) faults.push(`rules[${i}].apiGroups: Required value: resource rules must supply at least one api group`);
    if (!r.resources?.length) faults.push(`rules[${i}].resources: Required value: resource rules must supply at least one resource`);
  });
};
COMPLETE.RoleBinding = COMPLETE.ClusterRoleBinding = (_k, thing, faults, had) => {
  const b = thing as Binding, before = (had as Binding | undefined)?.roleRef;
  delete (thing as Partial<Thing>).spec;
  if (!b.roleRef?.name || !b.roleRef.kind) { if (!b.roleRef?.kind) faults.push('roleRef.kind: Unsupported value: "": supported values: "ClusterRole"'); if (!b.roleRef?.name) faults.push('roleRef.name: Required value'); return; }
  b.roleRef.apiGroup ??= RBAC;
  const kinds = thing.kind === 'RoleBinding' ? ['Role', 'ClusterRole'] : ['ClusterRole'];
  if (b.roleRef.apiGroup !== RBAC) faults.push(`roleRef.apiGroup: Unsupported value: "${b.roleRef.apiGroup}": supported values: "${RBAC}"`);
  if (!kinds.includes(b.roleRef.kind)) faults.push(`roleRef.kind: Unsupported value: "${b.roleRef.kind}": supported values: ${kinds.map(one => `"${one}"`).join(', ')}`);
  (b.subjects ?? []).forEach((s, i) => {
    if (!s.name) faults.push(`subjects[${i}].name: Required value`);
    if (s.kind === 'ServiceAccount') { if (!s.namespace) faults.push(`subjects[${i}].namespace: Required value`); } else if (s.kind === 'User' || s.kind === 'Group') s.apiGroup ??= RBAC; else faults.push(`subjects[${i}].kind: Unsupported value: "${s.kind ?? ''}": supported values: "ServiceAccount", "User", "Group"`);
  });
  if (before && (before.kind !== b.roleRef.kind || before.name !== b.roleRef.name)) faults.push(`roleRef: Invalid value: ${JSON.stringify({ apiGroup: b.roleRef.apiGroup, kind: b.roleRef.kind, name: b.roleRef.name })}: cannot change roleRef`);
};
COMPLETE.ServiceAccount = (_k, thing) => { delete (thing as Partial<Thing>).spec; };

// ---- Certificate signing requests ----
interface CsrSpec { request?: string; signerName?: string; usages?: string[]; expirationSeconds?: number; username?: string; groups?: string[] }
interface CsrStatus { certificate?: string; conditions?: { type: string; status: string; reason: string; message: string; lastUpdateTime: string; lastTransitionTime: string }[] }
interface Csr { subject: string; key: string; sans?: string[] }
const REQUEST = 'CERTIFICATE REQUEST', CLIENT = 'kubernetes.io/kube-apiserver-client';
export const csrPem = (csr: Csr) => `-----BEGIN ${REQUEST}-----\n${btoa(`0\x82\x02${idOf(csr.key).repeat(40)}\0\0csr:${JSON.stringify(csr)}`).replace(/.{64}(?=.)/g, '$&\n')}\n-----END ${REQUEST}-----\n`;
export function readCsr(pem: string): Csr | null {
  const body = new RegExp(`-----BEGIN ${REQUEST}-----\\s+([\\s\\S]*?)\\s+-----END ${REQUEST}-----`).exec(pem)?.[1];
  if (!body) return null;
  try {
    const bytes = atob(body.replace(/\s+/g, '')), at = bytes.indexOf('\0\0csr:');
    if (at >= 0) return JSON.parse(bytes.slice(at + 6)) as Csr;
    // A real one, copied from somewhere: its names, by their object identifiers (2.5.4.3 and 2.5.4.10).
    const parts = [...bytes.matchAll(/\x55\x04([\x03\x0a])[\x0c\x13]([\s\S])/g)].map(m => { const from = m.index + m[0].length; return `${m[1] === '\x03' ? 'CN' : 'O'} = ${bytes.slice(from, from + m[2].charCodeAt(0))}`; });
    return parts.length ? { subject: parts.join(', '), key: `x-${idOf(body)}` } : null;
  } catch { return null; }
}
COMPLETE.CertificateSigningRequest = (_k, thing, faults, had) => {
  const spec = thing.spec as unknown as CsrSpec;
  if (had) Object.assign(spec, { username: (had.spec as unknown as CsrSpec).username, groups: (had.spec as unknown as CsrSpec).groups });
  let pem = '';
  try { pem = atob(String(spec.request ?? '').replace(/\s/g, '')); } catch { throw new Refused(`Error from server (BadRequest): CertificateSigningRequest in version "v1" cannot be handled as a CertificateSigningRequest: illegal base64 data at input byte 0`); }
  const csr = readCsr(pem);
  if (!csr) faults.push(`spec.request: Invalid value: ${JSON.stringify(String(spec.request ?? '').slice(0, 40))}: PEM block type must be ${REQUEST}`);
  if (!spec.usages?.length) faults.push('spec.usages: Required value'); if (!spec.signerName) faults.push('spec.signerName: Required value');
  else if (!spec.signerName.includes('/')) faults.push(`spec.signerName: Invalid value: "${spec.signerName}": must be a fully qualified domain and path of the form 'example.com/signer-name'`);
  if (spec.expirationSeconds !== undefined && spec.expirationSeconds < 600) faults.push(`spec.expirationSeconds: Invalid value: ${spec.expirationSeconds}: may not specify a duration less than 600 seconds`);
  if (csr && spec.signerName === CLIENT && groupsOf(csr.subject, 'O').includes('system:masters')) throw new Refused(`Error from server (Forbidden): certificatesigningrequests.certificates.k8s.io "${thing.metadata.name}" is forbidden: use of ${CLIENT} signer with system:masters group is not allowed`);
};
const csrOf = (t: Thing) => ({ spec: t.spec as unknown as CsrSpec, status: t.status as unknown as CsrStatus });
// The signer in the controller manager, for what has been approved.
function issue(k: Cluster, t: Thing) {
  const { spec, status } = csrOf(t);
  if (status.certificate || !status.conditions?.some(c => c.type === 'Approved') || status.conditions.some(c => c.type === 'Failed') || !/^kubernetes\.io\/(kube-apiserver-client|kubelet-serving|kube-apiserver-client-kubelet)$/.test(spec.signerName!)) return;
  const csr = readCsr(atob(spec.request!))!, odd = (spec.usages ?? []).filter(one => !['client auth', 'digital signature', 'key encipherment'].includes(one));
  if (spec.signerName === CLIENT && (odd.length || !spec.usages!.includes('client auth'))) { status.conditions.push({ type: 'Failed', status: 'True', reason: 'SignerValidationFailure', message: `invalid usages for client certificate: ${JSON.stringify(spec.usages)}`, lastUpdateTime: iso(k.at), lastTransitionTime: iso(k.at) }); return; }
  const by = (k as Signed).ca;
  if (!by) return;
  const cert = sign(csr.subject, k.at, { by, usage: spec.signerName === 'kubernetes.io/kubelet-serving' ? 'server' : 'client', seed: t.metadata.uid, ...(csr.sans && { sans: csr.sans }) });
  status.certificate = btoa(pemOf({ ...cert, key: csr.key, until: k.at + (spec.expirationSeconds ?? 31_536_000) * 1000 }));
}
const conditionOf = (t: Thing) => { const { status } = csrOf(t), list = (status.conditions ?? []).map(c => c.type); if (status.certificate) list.push('Issued'); return list.length ? list.join(',') : 'Pending'; };
const span = (seconds?: number) => seconds === undefined ? '<none>' : age(seconds * 1000);
TABLES.CertificateSigningRequest = { columns: [NAME, AGE, ['SIGNERNAME', t => csrOf(t).spec.signerName!], ['REQUESTOR', t => csrOf(t).spec.username ?? ''], ['REQUESTEDDURATION', t => span(csrOf(t).spec.expirationSeconds)], ['CONDITION', conditionOf]] };
const stampOf = (t: Thing) => { const d = new Date(Date.parse(t.metadata.creationTimestamp) + 9 * 3_600_000).toUTCString(); return `${d.slice(0, 4)} ${d.slice(5, 25)} +0900`; };
REPORTS.CertificateSigningRequest = (k, t) => {
  const { spec } = csrOf(t), subject = readCsr(atob(spec.request!))?.subject ?? '';
  return field('Name', t.metadata.name, 20) + field('Labels', lines(t.metadata.labels, 20), 20) + field('Annotations', notes(t, 20), 20) + field('CreationTimestamp', stampOf(t), 20) + field('Requesting User', spec.username ?? '', 20) + field('Signer', spec.signerName!, 20) + (spec.expirationSeconds ? `Requested Duration:  ${span(spec.expirationSeconds)}\n` : '') + field('Status', conditionOf(t), 20)
    + `Subject:\n${field('Common Name', groupsOf(subject, 'CN')[0] ?? '', 17, '         ')}${field('Serial Number', '', 17, '         ')}${groupsOf(subject, 'O').length ? field('Organization', groupsOf(subject, 'O').join('\n                          '), 17, '         ') : ''}` + eventsOf(k, t);
};
COMMANDS.certificate = async c => {
  const [what, ...rest] = c.words, kind = findKind('csr')!;
  if (what !== 'approve' && what !== 'deny') throw new Refused(`error: unknown command "${what ?? ''}"\nSee 'kubectl certificate -h' for help and examples`);
  if (!rest.length && !c.flags.filename) throw new Refused('error: one or more CSRs must be specified as <name> or -f <filename>');
  const list = c.flags.filename ? (await named(c, [])).flatMap(g => g.things) : rest.map(name => { c.may('get', kind, { name }); const t = find(c.k, kind.kind, name); if (!t) throw notFound(kind, name); return t; });
  for (const t of list) {
    c.may('update', kind, { name: t.metadata.name, sub: 'approval' });
    const { status } = csrOf(t), type = what === 'approve' ? 'Approved' : 'Denied', other = status.conditions?.find(one => one.type === (what === 'approve' ? 'Denied' : 'Approved'));
    if (other) throw new Refused(`error: certificate signing request "${t.metadata.name}" is already ${other.type}`);
    if (!status.conditions?.some(one => one.type === type)) {
      (status.conditions ??= []).push({ type, status: 'True', reason: what === 'approve' ? 'KubectlApprove' : 'KubectlDeny', message: `This CSR was ${what === 'approve' ? 'approved' : 'denied'} by kubectl certificate ${what}.`, lastUpdateTime: iso(c.k.at), lastTransitionTime: iso(c.k.at) });
      if (!c.k.down['kube-controller-manager']) issue(c.k, t);
    }
    c.ctx.out(`${refOf(t)} ${what === 'approve' ? 'approved' : 'denied'}\n`);
  }
};

// ---- Tables and reports ----
const usersOf = (t: Thing, kind: string) => (t as Binding).subjects?.filter(s => s.kind === kind).map(s => kind === 'ServiceAccount' ? `${s.namespace}/${s.name}` : s.name).join(', ') ?? '';
const CREATED: Column = ['CREATED AT', t => t.metadata.creationTimestamp], WIDE: Column[] = [['USERS', t => usersOf(t, 'User')], ['GROUPS', t => usersOf(t, 'Group')], ['SERVICEACCOUNTS', t => usersOf(t, 'ServiceAccount')]];
TABLES.Role = TABLES.ClusterRole = { columns: [NAME, CREATED] };
TABLES.RoleBinding = TABLES.ClusterRoleBinding = { columns: [NAME, ['ROLE', t => `${(t as Binding).roleRef.kind}/${(t as Binding).roleRef.name}`], AGE], wide: WIDE };
TABLES.ServiceAccount = { columns: [NAME, ['SECRETS', t => String((t as Thing & { secrets?: unknown[] }).secrets?.length ?? 0)], AGE] };
const under = (rows: string[][], pad = '  ') => { const wide = rows[0].map((_, i) => Math.max(...rows.map(row => row[i].length))); return [rows[0], rows[0].map(cell => '-'.repeat(cell.length)), ...rows.slice(1)].map(row => `${pad}${row.map((cell, i) => i === row.length - 1 ? cell : cell.padEnd(wide[i] + 2)).join('')}\n`).join(''); };
const set = (list: string[] | undefined) => `[${(list ?? []).join(' ')}]`;
// One line for each resource, with the verbs of rules that differ in nothing else put together.
function spread(rules: Rule[]): [string, string, string, string][] {
  const rows = new Map<string, { row: [string, string, string]; verbs: string[] }>();
  for (const r of rules) for (const g of r.nonResourceURLs ? [''] : r.apiGroups ?? ['']) for (const one of r.nonResourceURLs ?? r.resources ?? []) {
    const [resource, ...sub] = one.split('/'), row: [string, string, string] = r.nonResourceURLs ? ['', `[${one}]`, '[]'] : [`${resource}${g ? `.${g}` : ''}${sub.length ? `/${sub.join('/')}` : ''}`, '[]', set(r.resourceNames)], key = row.join('\t');
    const had = rows.get(key) ?? { row, verbs: [] };
    had.verbs.push(...r.verbs.filter(verb => !had.verbs.includes(verb))); rows.set(key, had);
  }
  return [...rows.values()].map(({ row, verbs }) => [...row, set(verbs)]);
}
const top = (t: Thing) => field('Name', t.metadata.name, 14) + field('Labels', lines(t.metadata.labels, 14), 14) + field('Annotations', notes(t, 14), 14);
REPORTS.Role = REPORTS.ClusterRole = (_k, t) => `${top(t)}PolicyRule:\n${under([['Resources', 'Non-Resource URLs', 'Resource Names', 'Verbs'], ...spread((t as Role).rules ?? [])])}`;
REPORTS.RoleBinding = REPORTS.ClusterRoleBinding = (_k, t) => { const b = t as Binding; return `${top(t)}Role:\n  Kind:  ${b.roleRef.kind}\n  Name:  ${b.roleRef.name}\nSubjects:\n${under([['Kind', 'Name', 'Namespace'], ...(b.subjects ?? []).map(s => [s.kind, s.name, s.namespace ?? ''])])}`; };
REPORTS.ServiceAccount = (k, t) => field('Name', t.metadata.name, 21) + field('Namespace', t.metadata.namespace!, 21) + field('Labels', lines(t.metadata.labels, 21), 21) + field('Annotations', notes(t, 21), 21) + field('Image pull secrets', (t as Thing & { imagePullSecrets?: { name: string }[] }).imagePullSecrets?.map(one => one.name).join(', ') ?? '<none>', 21) + field('Mountable secrets', '<none>', 21)
  + field('Tokens', all(k, 'Secret', t.metadata.namespace).filter(s => s.type === TOKEN_SECRET && s.metadata.annotations?.['kubernetes.io/service-account.name'] === t.metadata.name).map(s => s.metadata.name).join(', ') || '<none>', 21) + field('Events', '<none>', 21);

// ---- kubectl create role … ----
// Resources of the real server that this one may not have, by group: they can be named in a rule all the same.
const OTHERS: Record<string, string> = { '': 'bindings componentstatuses configmaps endpoints events limitranges namespaces nodes persistentvolumeclaims persistentvolumes pods podtemplates replicationcontrollers resourcequotas secrets serviceaccounts services', apps: 'controllerrevisions daemonsets deployments replicasets statefulsets', batch: 'cronjobs jobs', autoscaling: 'horizontalpodautoscalers', 'networking.k8s.io': 'ingressclasses ingresses networkpolicies', policy: 'poddisruptionbudgets', 'storage.k8s.io': 'csidrivers csinodes storageclasses volumeattachments', 'scheduling.k8s.io': 'priorityclasses', 'coordination.k8s.io': 'leases', 'metrics.k8s.io': 'nodes pods', 'apiextensions.k8s.io': 'customresourcedefinitions', 'certificates.k8s.io': 'certificatesigningrequests' };
const CLUSTER_WIDE = new Set('namespaces nodes persistentvolumes componentstatuses ingressclasses storageclasses csidrivers csinodes volumeattachments priorityclasses customresourcedefinitions certificatesigningrequests clusterroles clusterrolebindings'.split(' '));
function resourceOf(word: string): { group: string; resource: string; namespaced: boolean } | null {
  const [name, ...rest] = word.toLowerCase().split('.'), g = rest.join('.').replace(/^v\d\w*\./, ''), kind = KINDS.find(one => (one.plural === name || one.kind.toLowerCase() === name || one.short.includes(name)) && (!rest.length || one.group === g));
  if (kind) return { group: kind.group, resource: kind.plural, namespaced: kind.namespaced };
  for (const [group_, list] of Object.entries(OTHERS)) if ((!rest.length || group_ === g) && list.split(' ').some(one => one === name || one.replace(/(ss|s)es$/, '$1').replace(/ies$/, 'y').replace(/([^s])s$/, '$1') === name)) { const resource = list.split(' ').find(one => one.startsWith(name.slice(0, -1)))!; return { group: group_, resource, namespaced: !CLUSTER_WIDE.has(resource) }; }
  return null;
}
const listed = (c: Call, name: string) => (c.flags[name] ?? []).flatMap(one => one.split(',')).map(one => one.trim()).filter(Boolean);
const KNOWN = 'get list watch create update patch delete deletecollection use bind escalate impersonate approve sign proxy *'.split(' ');
function rulesFrom(c: Call, wide: boolean): Obj[] {
  const verbs = [...new Set(listed(c, 'verb'))], resources = listed(c, 'resource'), places = listed(c, 'non-resource-url'), named_ = listed(c, 'resource-name');
  if (!verbs.length) throw new Refused('error: at least one verb must be specified');
  if (!resources.length && !(wide && places.length)) throw new Refused(wide ? 'error: one of resource or nonResourceURL must be specified' : 'error: at least one resource must be specified');
  for (const verb of verbs) if (!KNOWN.includes(verb)) c.ctx.err(`Warning: '${verb}' is not a standard resource verb\n`);
  const groups = new Map<string, string[]>();
  for (const word of resources) {
    const [name, ...sub] = word.split('/'), found = name === '*' ? { group: '*', resource: '*' } : resourceOf(name);
    if (!found) throw new Refused(`error: the server doesn't have a resource type "${name}"`);
    const full = [found.resource, ...sub].join('/'), had = groups.get(found.group) ?? [];
    if (!had.includes(full)) had.push(full);
    groups.set(found.group, had);
  }
  return [...[...groups].map(([g, list]) => ({ apiGroups: [g], ...(named_.length && { resourceNames: named_ }), resources: list, verbs })), ...(places.length ? [{ nonResourceURLs: places, verbs }] : [])];
}
const one = (words: string[]) => { if (words.length !== 1) throw new Refused(`error: exactly one NAME is required, got ${words.length}`); return words[0]; };
CREATE.role = (c, words) => { make(c, { apiVersion: `${RBAC}/v1`, kind: 'Role', metadata: { name: one(words) }, rules: rulesFrom(c, false) }); };
CREATE.clusterrole = (c, words) => {
  const from = c.flags['aggregation-rule']?.flatMap(text => text.split(',')).map(text => text.split('='));
  make(c, { apiVersion: `${RBAC}/v1`, kind: 'ClusterRole', metadata: { name: one(words) }, ...(from ? { aggregationRule: { clusterRoleSelectors: [{ matchLabels: Object.fromEntries(from) as Obj }] }, rules: [] } : { rules: rulesFrom(c, true) }) });
};
const subjects = (c: Call): Obj[] => [...listed(c, 'user').map(name => user(name)), ...listed(c, 'group').map(name => group(name)), ...listed(c, 'serviceaccount').map(text => { const [ns, name, ...more] = text.split(':'); if (!ns || !name || more.length) throw new Refused('error: serviceaccount must be <namespace>:<name>'); return { kind: 'ServiceAccount', name, namespace: ns }; })] as unknown as Obj[];
CREATE.rolebinding = (c, words) => {
  const role = c.flag('role'), wide = c.flag('clusterrole');
  if (!role === !wide) throw new Refused('error: exactly one of clusterrole or role must be specified');
  make(c, { apiVersion: `${RBAC}/v1`, kind: 'RoleBinding', metadata: { name: one(words) }, roleRef: { apiGroup: RBAC, kind: role ? 'Role' : 'ClusterRole', name: (role ?? wide)! }, subjects: subjects(c) });
};
CREATE.clusterrolebinding = (c, words) => {
  const role = c.flag('clusterrole');
  if (!role) throw new Refused('error: required flag(s) "clusterrole" not set');
  make(c, { apiVersion: `${RBAC}/v1`, kind: 'ClusterRoleBinding', metadata: { name: one(words) }, roleRef: { apiGroup: RBAC, kind: 'ClusterRole', name: role }, subjects: subjects(c) });
};
CREATE.serviceaccount = CREATE.sa = (c, words) => { make(c, { apiVersion: 'v1', kind: 'ServiceAccount', metadata: { name: one(words) } }); };
CREATE.token = (c, words) => {
  const name = one(words), kind = findKind('sa')!, sa = find(c.k, 'ServiceAccount', name, c.ns), seconds = c.flag('duration') ? lasting(c.flag('duration')!) : 3600;
  c.may('create', kind, { name, ns: c.ns, sub: 'token' });
  if (!sa) throw new Refused(`error: failed to create token: serviceaccounts "${name}" not found`);
  if (seconds < 600) throw new Refused(`error: failed to create token: TokenRequest.authentication.k8s.io "" is invalid: spec.expirationSeconds: Invalid value: ${seconds}: may not specify a duration less than 10 minutes`);
  c.ctx.out(`${tokenOf(c.k, sa, seconds)}\n`);
};

// ---- kubectl auth ----
COMMANDS.auth = async c => {
  const { ctx, k } = c, [what, verb, target] = c.words, who = whoOf(c);
  if (what === 'whoami') {
    const sa = /^system:serviceaccount:([^:]+):([^:]+)$/.exec(who.name), uid = sa ? find(k, 'ServiceAccount', sa[2], sa[1])?.metadata.uid : undefined, how = c.flag('output');
    const extra: Record<string, string[]> = who.id ? { 'authentication.kubernetes.io/credential-id': [`X509SHA256=${idOf(who.id).repeat(8)}`] } : {}, review: Obj = { apiVersion: 'authentication.k8s.io/v1', kind: 'SelfSubjectReview', metadata: { creationTimestamp: null }, status: { userInfo: { ...(who.id && { extra }), groups: who.groups, ...(uid && { uid }), username: who.name } } };
    if (how) ctx.out(how === 'yaml' ? writeYaml(review) : how === 'json' ? `${JSON.stringify(review, null, 4)}\n` : how.startsWith('jsonpath=') ? jsonPath(how.slice(9), review) : (() => { throw new Refused(`-o ${how}: この出力の形は練習用の環境では使えません`); })());
    else ctx.out(table([['ATTRIBUTE', 'VALUE'], ['Username', who.name], ...(uid ? [['UID', uid]] : []), ['Groups', set(who.groups)], ...Object.entries(extra).map(([key, value]) => [`Extra: ${key}`, set(value)])]));
    return;
  }
  if (what !== 'can-i') throw new Refused(`auth ${what ?? ''}: 練習用の環境では can-i と whoami が使えます`);
  if (c.on('list')) {
    const rows = spread(rulesFor(k, who, c.on('all-namespaces') ? undefined : c.ns).rules).sort((a, b) => Number(!a[0]) - Number(!b[0]));
    ctx.out(table([...(c.on('no-headers') ? [] : [['Resources', 'Non-Resource URLs', 'Resource Names', 'Verbs']]), ...rows]));
    return;
  }
  if (!verb || !target || c.words.length > 3) throw new Refused("error: you must specify two arguments: verb resource or verb resource/resourceName.\nSee 'kubectl auth can-i -h' for help and examples.");
  let ask: Ask;
  if (target.startsWith('/')) ask = { verb, url: target };
  else {
    const [word, name] = target.split('/'), found = word === '*' ? { group: '*', resource: '*', namespaced: true } : resourceOf(word);
    if (!found) ctx.err(`Warning: the server doesn't have a resource type '${word}'\n\n`);
    else if (!found.namespaced && !c.on('all-namespaces')) ctx.err(`Warning: resource '${found.resource}' is not namespace scoped${found.group ? ` in group '${found.group}'` : ''}\n\n`);
    if (!KNOWN.includes(verb)) ctx.err(`Warning: verb '${verb}' is not a known verb\n\n`);
    ask = { verb, group: found?.group ?? '', resource: found?.resource ?? word, sub: c.flag('subresource'), name, ns: c.on('all-namespaces') || found?.namespaced === false ? undefined : c.ns };
  }
  const { ok, why } = allowed(k, who, ask);
  if (!c.on('quiet')) ctx.out(ok ? 'yes\n' : `no${why ? ` - ${why}` : ''}\n`);
  return ok ? 0 : 1;
};

// ---- kubectl config ----
const hide = (value: Obj): Obj => Object.fromEntries(Object.entries(value).map(([key, one_]) => [key, /-data$/.test(key) ? 'DATA+OMITTED' : key === 'token' || key === 'password' ? 'REDACTED' : one_]));
COMMANDS.config = async c => {
  const { ctx } = c, [what, name, value] = c.words, files = configs(ctx, c.flag('kubeconfig')), current = c.flag('context') ?? currentOf(files), last = files.at(-1)!;
  const every = (list: List) => { const seen = new Set<string>(); return files.flatMap(f => entries(f.doc, list)).filter(e => !seen.has(String(e.name)) && seen.add(String(e.name))).sort((a, b) => String(a.name) < String(b.name) ? -1 : 1); };
  // Changes an entry (or makes it), and says whether it was there.
  const change = (list: List, id: string, fields: Obj) => {
    const had = lookIn(files, list, id), file = had?.file ?? last;
    if (had) { const entry = entries(file.doc, list).find(e => String(e.name) === id)!; entry[inner[list]] = Object.fromEntries(Object.entries({ ...had.value, ...fields }).filter(([, v]) => v !== null && v !== '')) as Obj; } else file.doc[list] = [...entries(file.doc, list), { [inner[list]]: Object.fromEntries(Object.entries(fields).filter(([, v]) => v !== null)) as Obj, name: id }];
    save(ctx, file);
    return !!had;
  };
  const drop = (list: List, id: string, word: string) => { const had = lookIn(files, list, id); if (!had) throw new Refused(`error: cannot delete ${word} ${id}, not in ${last.path}`); had.file.doc[list] = entries(had.file.doc, list).filter(e => String(e.name) !== id); save(ctx, had.file); ctx.out(`deleted ${word} ${id} from ${had.file.path}\n`); };
  const need = (usage: string) => { if (!name) throw new Refused(`error: Unexpected args: []\nSee 'kubectl config ${usage} -h' for help and examples`); return name; };
  const setCurrent = (to: string) => { const file = files.find(f => f.doc['current-context']) ?? last; file.doc['current-context'] = to; save(ctx, file); };
  // A file named by an option: its path, or its text when it is to be kept in the config.
  const filed = (key: string): Obj => { const path = c.flag(key); if (!path) return {}; const text = c.on('embed-certs') ? (() => { try { return ctx.m.fs.read(path, ctx.sh.cred, ctx.sh.cwd); } catch (error) { throw error instanceof FsError ? new Refused(`error: could not stat ${key} file ${path}: stat ${path}: ${error.message.toLowerCase()}`) : error; } })() : ''; return c.on('embed-certs') ? { [`${key}-data`]: btoa(text), [key]: null } : { [key]: absolute(ctx, path), [`${key}-data`]: null }; };
  switch (what) {
    case 'current-context': if (!currentOf(files)) throw new Refused('error: current-context is not set'); ctx.out(`${currentOf(files)}\n`); return;
    case 'get-contexts': {
      const list = every('contexts').filter(e => !name || c.words.slice(1).includes(String(e.name)));
      if (name && !list.length) throw new Refused(`error: context ${name} not found`);
      if (c.flag('output') === 'name') { ctx.out(list.map(e => `${e.name}\n`).join('')); return; }
      const rows = list.map(e => { const v = (e.context ?? {}) as Obj; return [e.name === current ? '*' : '', String(e.name), String(v.cluster ?? ''), String(v.user ?? ''), String(v.namespace ?? '')]; });
      ctx.out(table([...(c.on('no-headers') ? [] : [['CURRENT', 'NAME', 'CLUSTER', 'AUTHINFO', 'NAMESPACE']]), ...rows]).replace(/ +$/gm, ''));
      return;
    }
    case 'get-clusters': case 'get-users': ctx.out(`NAME\n${every(what === 'get-users' ? 'users' : 'clusters').map(e => `${e.name}\n`).join('')}`); return;
    case 'use-context': case 'use': { const to = need('use-context'); if (!lookIn(files, 'contexts', to)) throw new Refused(`error: no context exists with the name: "${to}"`); setCurrent(to); ctx.out(`Switched to context "${to}".\n`); return; }
    case 'set-context': {
      if (c.on('current') && name) throw new Refused('error: you cannot specify both a context name and --current');
      const to = c.on('current') ? current : need('set-context');
      if (!to) throw new Refused('error: no current context is set');
      const had = change('contexts', to, { ...(c.flag('cluster') !== undefined && { cluster: c.flag('cluster')! }), ...(c.flag('user') !== undefined && { user: c.flag('user')! }), ...(c.flag('namespace') !== undefined && { namespace: c.flag('namespace')! }) });
      ctx.out(`Context "${to}" ${had ? 'modified' : 'created'}.\n`);
      return;
    }
    case 'set-credentials': {
      const id = need('set-credentials');
      change('users', id, { ...filed('client-certificate'), ...filed('client-key'), ...(c.flag('token') !== undefined && { token: c.flag('token')! }) });
      ctx.out(`User "${id}" set.\n`);
      return;
    }
    case 'set-cluster': { const id = need('set-cluster'); change('clusters', id, { ...filed('certificate-authority'), ...(c.flag('server') && { server: c.flag('server')! }), ...(c.flag('insecure-skip-tls-verify') && { 'insecure-skip-tls-verify': c.on('insecure-skip-tls-verify') }) }); ctx.out(`Cluster "${id}" set.\n`); return; }
    case 'delete-context': { const id = need('delete-context'), was = currentOf(files) === id; drop('contexts', id, 'context'); if (was) ctx.err('warning: this removed your active context, use "kubectl config use-context" to select a different one\n'); return; }
    case 'delete-cluster': drop('clusters', need('delete-cluster'), 'cluster'); return;
    case 'delete-user': drop('users', need('delete-user'), 'user'); return;
    case 'rename-context': {
      const had = lookIn(files, 'contexts', need('rename-context'));
      if (!value) throw new Refused("error: Unexpected args\nSee 'kubectl config rename-context -h' for help and examples");
      if (!had) throw new Refused(`error: cannot rename the context "${name}", it's not in ${last.path}`);
      if (lookIn(files, 'contexts', value)) throw new Refused(`error: cannot rename the context "${name}", the context "${value}" already exists in ${last.path}`);
      entries(had.file.doc, 'contexts').find(e => String(e.name) === name)!.name = value;
      if (currentOf(files) === name) had.file.doc['current-context'] = value;
      save(ctx, had.file); ctx.out(`Context "${name}" renamed to "${value}".\n`);
      return;
    }
    case 'set': case 'unset': {
      const m = /^(clusters|contexts|users)\.(.+?)(?:\.([\w-]+))?$/.exec(need(what));
      if (what === 'set' && value === undefined) throw new Refused("error: Unexpected args\nSee 'kubectl config set -h' for help and examples");
      if (name === 'current-context') setCurrent(what === 'set' ? value : '');
      else if (!m || (what === 'set' && !m[3])) throw new Refused(`config ${what} ${name}: 練習用の環境では current-context と、clusters・contexts・users の下の名前とフィールドだけに使えます`);
      else if (what === 'set') change(m[1] as List, m[2], { [m[3]]: value });
      else { const list = m[1] as List, whole = lookIn(files, list, name.slice(list.length + 1)); if (whole) { whole.file.doc[list] = entries(whole.file.doc, list).filter(e => String(e.name) !== name.slice(list.length + 1)); save(ctx, whole.file); } else if (m[3] && lookIn(files, list, m[2])) change(list, m[2], { [m[3]]: null }); }
      ctx.out(`Property "${name}" ${what}.\n`);
      return;
    }
    case 'view': {
      let [clusters, contexts, users] = (['clusters', 'contexts', 'users'] as const).map(every);
      if (c.on('minify')) {
        if (!current) throw new Refused('error: current-context must exist in order to minify');
        contexts = contexts.filter(e => e.name === current); const v = (contexts[0]?.context ?? {}) as Obj; clusters = clusters.filter(e => e.name === v.cluster); users = users.filter(e => e.name === v.user);
      }
      if (c.on('flatten')) for (const [list, keys] of [[clusters, ['certificate-authority']], [users, ['client-certificate', 'client-key']]] as [Entry[], string[]][]) for (const e of list) for (const key of keys) { const v = e[list === users ? 'user' : 'cluster'] as Obj, file = lookIn(files, list === users ? 'users' : 'clusters', String(e.name))!; if (v?.[key]) { v[`${key}-data`] = btoa(piece(ctx, file, key)!); delete v[key]; } }
      const veil = (list: Entry[], key: string) => c.on('raw') || c.on('flatten') && c.on('raw') ? list : list.map(e => ({ ...e, [key]: hide((e[key] ?? {}) as Obj) }) as Entry);
      const shown: Obj = { apiVersion: 'v1', clusters: veil(clusters, 'cluster'), contexts, 'current-context': current, kind: 'Config', users: veil(users, 'user') }, how = c.flag('output') ?? 'yaml';
      if (how !== 'yaml' && how !== 'json' && !how.startsWith('jsonpath=')) throw new Refused(`-o ${how}: この出力の形は練習用の環境では使えません`);
      ctx.out(how === 'yaml' ? writeYaml(shown) : how === 'json' ? `${JSON.stringify(shown, null, 4)}\n` : jsonPath(how.slice(9), shown));
      return;
    }
  }
  throw new Refused(`config ${what ?? ''}: 練習用の環境では view、get-contexts、current-context、use-context、set-context、delete-context、rename-context、set-credentials、get-users、delete-user、set-cluster、get-clusters、delete-cluster、set、unset が使えます`);
};

// ---- What a pod may ask for: service accounts, Pod Security Admission, security contexts ----
interface Security { privileged?: boolean; allowPrivilegeEscalation?: boolean; runAsNonRoot?: boolean; runAsUser?: number; readOnlyRootFilesystem?: boolean; capabilities?: { add?: string[]; drop?: string[] }; seccompProfile?: { type?: string }; procMount?: string }
type Boxed = Omit<Container, "ports"> & { securityContext?: Security; ports?: { containerPort: number; hostPort?: number }[] };
interface PodLike { containers?: Boxed[]; initContainers?: Boxed[]; ephemeralContainers?: Boxed[]; securityContext?: Security; hostNetwork?: boolean; hostPID?: boolean; hostIPC?: boolean; volumes?: (Obj & { name: string })[]; serviceAccountName?: string; serviceAccount?: string }
export const securityOf = (from: Container | Spec | PodLike): Security => (from as PodLike).securityContext ?? {};
type Level = 'privileged' | 'baseline' | 'restricted';
const LEVELS: Level[] = ['privileged', 'baseline', 'restricted'], DEFAULT_CAPS = 'AUDIT_WRITE CHOWN DAC_OVERRIDE FOWNER FSETID KILL MKNOD NET_BIND_SERVICE SETFCAP SETGID SETPCAP SETUID SYS_CHROOT'.split(' '), FREE_VOLUMES = 'configMap csi downwardAPI emptyDir ephemeral persistentVolumeClaim projected secret'.split(' ');
// What a pod has against a level of the Pod Security Standards, in the words of the admission controller, in the order of its checks.
export function violations(spec: PodLike, level: Level): string[] {
  if (level === 'privileged') return [];
  const boxes = [...(spec.initContainers ?? []), ...(spec.containers ?? []), ...(spec.ephemeralContainers ?? [])], strict = level === 'restricted', pod = securityOf(spec), out: string[] = [];
  const list = (bad: { name: string }[], word = 'container') => `${word}${bad.length > 1 ? 's' : ''} ${bad.map(c => `"${c.name}"`).join(', ')}`;
  const say = (bad: Boxed[], what: string, must: string, both = false) => { if (bad.length) out.push(`${what} (${both ? 'pod or ' : ''}${list(bad)} must ${must})`); };
  if (strict) say(boxes.filter(c => securityOf(c).allowPrivilegeEscalation !== false), 'allowPrivilegeEscalation != false', 'set securityContext.allowPrivilegeEscalation=false');
  const caps = boxes.filter(c => securityOf(c).capabilities?.add?.some(cap => strict ? cap !== 'NET_BIND_SERVICE' : !DEFAULT_CAPS.includes(cap))), added = [...new Set(caps.flatMap(c => securityOf(c).capabilities!.add!.filter(cap => strict ? cap !== 'NET_BIND_SERVICE' : !DEFAULT_CAPS.includes(cap))))].sort().map(cap => `"${cap}"`).join(', ');
  if (strict) {
    const keeps = boxes.filter(c => !securityOf(c).capabilities?.drop?.includes('ALL')), parts = [keeps.length && `${list(keeps)} must set securityContext.capabilities.drop=["ALL"]`, caps.length && `${list(caps)} must not include ${added} in securityContext.capabilities.add`].filter(Boolean);
    if (parts.length) out.push(`unrestricted capabilities (${parts.join('; ')})`);
  } else if (caps.length) out.push(`non-default capabilities (${list(caps)} must not include ${added} in securityContext.capabilities.add)`);
  const host = (['hostNetwork', 'hostPID', 'hostIPC'] as const).filter(key => spec[key]);
  if (host.length) out.push(`host namespaces (${host.map(key => `${key}=true`).join(', ')})`);
  const paths = (spec.volumes ?? []).filter(v => v.hostPath);
  if (paths.length && !strict) out.push(`hostPath volumes (${list(paths, 'volume')})`);
  const ports = boxes.filter(c => c.ports?.some(p => p.hostPort));
  if (ports.length) out.push(`hostPort (${list(ports)} use${ports.length > 1 ? '' : 's'} hostPort${ports.flatMap(c => c.ports!).filter(p => p.hostPort).length > 1 ? 's' : ''} ${ports.flatMap(c => c.ports!).filter(p => p.hostPort).map(p => p.hostPort).join(', ')})`);
  say(boxes.filter(c => securityOf(c).privileged), 'privileged', 'not set securityContext.privileged=true');
  const odd = strict ? (spec.volumes ?? []).filter(v => Object.keys(v).some(key => key !== 'name' && !FREE_VOLUMES.includes(key))) : [];
  if (odd.length) out.push(`restricted volume types (${list(odd, 'volume')} use${odd.length > 1 ? '' : 's'} restricted volume type${odd.length > 1 ? 's' : ''} ${[...new Set(odd.map(v => `"${Object.keys(v).find(key => key !== 'name')}"`))].join(', ')})`);
  if (strict) {
    if (pod.runAsNonRoot === false && !boxes.every(c => securityOf(c).runAsNonRoot)) out.push('runAsNonRoot != true (pod must not set securityContext.runAsNonRoot=false)');
    else say(boxes.filter(c => (securityOf(c).runAsNonRoot ?? pod.runAsNonRoot) !== true), 'runAsNonRoot != true', 'set securityContext.runAsNonRoot=true', true);
    const zero = boxes.filter(c => securityOf(c).runAsUser === 0);
    if (pod.runAsUser === 0 || zero.length) out.push(`runAsUser=0 (${[pod.runAsUser === 0 && 'pod', zero.length && list(zero)].filter(Boolean).join(' and ')} must not set runAsUser=0)`);
    say(boxes.filter(c => !['RuntimeDefault', 'Localhost'].includes((securityOf(c).seccompProfile ?? pod.seccompProfile)?.type ?? '')), 'seccompProfile', 'set securityContext.seccompProfile.type to "RuntimeDefault" or "Localhost"', true);
  } else if (pod.seccompProfile?.type === 'Unconfined' || boxes.some(c => securityOf(c).seccompProfile?.type === 'Unconfined')) out.push(`seccompProfile (${pod.seccompProfile?.type === 'Unconfined' ? 'pod' : list(boxes.filter(c => securityOf(c).seccompProfile?.type === 'Unconfined'))} must not set securityContext.seccompProfile.type to "Unconfined")`);
  return out;
}
const PSA = 'pod-security.kubernetes.io/';
// The level of a mode for a namespace. Where only `enforce` is set, its warnings follow it.
const levelOf = (labels: Record<string, string> | undefined, mode: 'enforce' | 'warn'): { level: Level; version: string } => { const own = labels?.[PSA + mode] as Level | undefined, from = own || mode === 'enforce' ? mode : 'enforce'; return { level: labels?.[PSA + from] as Level ?? 'privileged', version: labels?.[`${PSA + from}-version`] ?? 'latest' }; };
const against = (k: Cluster, ns: string | undefined, spec: PodLike, mode: 'enforce' | 'warn'): string => { const { level, version } = levelOf(find(k, 'Namespace', ns ?? '')?.metadata.labels, mode), bad = violations(spec, level); return bad.length ? `violate PodSecurity "${level}:${version}": ${bad.join(', ')}` : ''; };
// Why the API server does not take a pod, and what it fills in.
function refusePod(k: Cluster, pod: Thing): string | null {
  const spec = pod.spec as unknown as PodLike, { name, namespace: ns } = pod.metadata, forbidden = `pods "${name}" is forbidden: `;
  spec.serviceAccountName ??= spec.serviceAccount ?? 'default'; spec.serviceAccount = spec.serviceAccountName;
  if (!find(k, 'ServiceAccount', spec.serviceAccountName, ns)) return `${forbidden}error looking up service account ${ns}/${spec.serviceAccountName}: serviceaccount "${spec.serviceAccountName}" not found`;
  const why = against(k, ns, spec, 'enforce');
  return why ? forbidden + why.replace('violate ', 'violates ') : null;
}
REFUSALS.push(refusePod);
const templateOf = (thing: Thing): PodLike | undefined => thing.kind === 'CronJob' ? (thing.spec as unknown as { jobTemplate?: { spec?: Spec } }).jobTemplate?.spec?.template?.spec as unknown as PodLike : thing.spec?.template?.spec as unknown as PodLike | undefined;
ADMISSION.push((k, thing, had) => {
  if (thing.kind === 'Namespace') { checkLabels(thing); return; }
  if (thing.kind === 'Pod') {
    const spec = thing.spec as unknown as PodLike, why = had ? null : refusePod(k, thing), warn = why ? '' : against(k, thing.metadata.namespace, spec, 'warn');
    if (why) throw new Refused(`Error from server (Forbidden): ${why}`);
    if (warn && !had) WARNED.push(`would ${warn}`);
    return;
  }
  const spec = ['Deployment', 'ReplicaSet', 'StatefulSet', 'DaemonSet', 'Job', 'CronJob'].includes(thing.kind) ? templateOf(thing) : undefined, warn = spec && against(k, thing.metadata.namespace, spec, 'warn');
  if (warn) WARNED.push(`would ${warn}`);
});
function checkLabels(ns: Thing, labels = ns.metadata.labels) {
  const wrong = Object.entries(labels ?? {}).filter(([key, value]) => key.startsWith(PSA) && !(key.endsWith('-version') ? /^(latest|v1\.\d+)$/.test(value) : (LEVELS as string[]).includes(value)));
  if (wrong.length) throw new Refused(`The Namespace "${ns.metadata.name}" is invalid: ${wrong.map(([key, value]) => `metadata.labels[${key}]: Invalid value: "${value}": must be ${key.endsWith('-version') ? '"latest" or "v1.x"' : 'one of privileged, baseline, restricted'}`).join('\n')}`);
}
// A stricter level on a namespace: the pods there go on, and the server tells which of them would not get in again.
LABELED.push((k, t, labels) => {
  if (t.kind !== 'Namespace') return [];
  checkLabels(t, labels);
  const { level, version } = levelOf(labels, 'enforce'), was = levelOf(t.metadata.labels, 'enforce');
  if (LEVELS.indexOf(level) <= LEVELS.indexOf(was.level)) return [];
  const bad = new Map<string, string[]>();
  for (const pod of all(k, 'Pod', t.metadata.name)) { const why = violations(pod.spec as unknown as PodLike, level).join(', '); if (why) bad.set(why, [...(bad.get(why) ?? []), pod.metadata.name]); }
  if (!bad.size) return [];
  return [`existing pods in namespace "${t.metadata.name}" violate the new PodSecurity enforce level "${level}:${version}"`, ...[...bad].map(([why, pods]) => `${pods[0]}${pods.length > 1 ? ` (and ${pods.length - 1} other pod${pods.length > 2 ? 's' : ''})` : ''}: ${why.replace(/ \((?:pod or )?(?:containers?|volumes?) .*?\)(?=, |$)/g, '')}`)];
});
export const userOf = (image: string) => imageOf(image)?.image.user;
USERS.of = image => { const own = userOf(image), pushed = pushedOf(image); if (pushed?.user) return numberOf(pushed); return typeof own === 'number' ? own : 0; };
MISFITS.push((_k, pod, c) => {
  const own = securityOf(c), all_ = securityOf(pod.spec), asUser = own.runAsUser ?? all_.runAsUser, image = userOf(c.image), place_ = `(pod: "${pod.metadata.name}_${pod.metadata.namespace}(${pod.metadata.uid})", container: ${c.name})`;
  if ((own.runAsNonRoot ?? all_.runAsNonRoot) !== true) return null;
  if (asUser !== undefined) return asUser === 0 ? `container's runAsUser breaks non-root policy ${place_}` : null;
  return typeof image === 'string' ? `container has runAsNonRoot and image has non-numeric user (${image}), cannot verify user is non-root ${place_}` : image ? null : `container has runAsNonRoot and image will run as root ${place_}`;
});
// The web servers write to a few places of their image when they start: without the right to, they end at once.
IMAGES['nginxinc/nginx-unprivileged'] = { ...IMAGES.nginx, user: 101, serve: { ...IMAGES.nginx.serve!, port: 8080 } };
FAILURES.push((_k, pod, c) => {
  const name = /^(?:docker\.io\/)?(?:library\/)?(nginx|httpd)(:|$)/.exec(taggedOf(c.image))?.[1], own = securityOf(c);
  if (!name || c.command || c.args) return null;
  const user_ = own.runAsUser ?? securityOf(pod.spec).runAsUser ?? 0, laid = (path: string) => mountsOf(c).some(m => path === m.mountPath || path.startsWith(`${m.mountPath.replace(/\/$/, '')}/`)), day = iso(_k.at).slice(0, 19).replace('T', ' ').replace(/-/g, '/');
  const barred = (path: string) => laid(path) ? '' : own.readOnlyRootFilesystem ? '30: Read-only file system' : user_ ? '13: Permission denied' : '', fail = (words: string) => ({ exit: 1, says: [words] });
  if (name === 'nginx') {
    const temp = barred('/var/cache/nginx/client_temp'), pid = laid('/var/run/nginx.pid') ? '' : barred('/run/nginx.pid');
    if (temp) return fail(`${day} [emerg] 1#1: mkdir() "/var/cache/nginx/client_temp" failed (${temp})`);
    if (own.capabilities?.drop?.includes('ALL') && !user_ && !own.capabilities.add?.includes('CHOWN')) return fail(`${day} [emerg] 1#1: chown("/var/cache/nginx/client_temp", 101) failed (1: Operation not permitted)`);
    return pid ? fail(`${day} [emerg] 1#1: open() "/run/nginx.pid" failed (${pid})`) : null;
  }
  const pid = barred('/usr/local/apache2/logs/httpd.pid');
  return pid ? fail(`(${pid.replace(/: /, ')')}: AH00099: could not create /usr/local/apache2/logs/httpd.pid.newABCDEF`) : null;
});

// ---- kubectl debug ----
type Debugged = Thing & { spec: Spec & { ephemeralContainers?: (Container & { targetContainerName?: string })[] } };
type Run = NonNullable<Thing['run']>;
// The pod as a container of its own sees it, for `inside`.
export const viewOf = (pod: Thing, c: Container, box: Run['containers'][number]): Thing => ({ ...pod, spec: { ...pod.spec, containers: [c, ...pod.spec.containers.filter(other => other.name !== c.name)] }, run: { ...pod.run!, containers: [box, ...pod.run!.containers.filter((_, i) => pod.spec.containers[i]?.name !== c.name)] } });
COMMANDS.debug = async c => {
  const { ctx, k } = c, [word, ...more] = c.words, image = c.flag('image'), words = c.rest ?? more, tag = () => tokenLetters(k);
  if (!word) throw new Refused('error: NAME or TYPE/NAME is required for debug');
  const profile = c.flag('profile') ?? 'general';
  if (!['general', 'baseline', 'restricted', 'netadmin', 'sysadmin'].includes(profile)) throw new Refused(`error: unknown profile: ${profile}`);
  const secured: Obj = profile === 'restricted' ? { securityContext: { allowPrivilegeEscalation: false, capabilities: { drop: ['ALL'] }, runAsNonRoot: true, seccompProfile: { type: 'RuntimeDefault' } } } : profile === 'sysadmin' ? { securityContext: { privileged: true } } : profile === 'netadmin' ? { securityContext: { capabilities: { add: ['NET_ADMIN', 'NET_RAW'] } } } : profile === 'general' ? { securityContext: { capabilities: { add: ['SYS_PTRACE'] } } } : {};
  const boxed = (): Run['containers'][number] => ({ state: 'running', since: k.at, restarts: 0, ready: true, log: [], old: [] });
  const enter = async (pod: Thing, box: Container, state = boxed()) => {
    if (!c.on('stdin')) return 0;
    c.may('create', findKind('pod')!, { name: pod.metadata.name, ns: pod.metadata.namespace, sub: 'attach' });
    if (c.on('tty') && !words.length) ctx.err("If you don't see a command prompt, try pressing enter.\n");
    const from = k.at, status = await inside(c, viewOf(pod, box, state), words.length ? words : ['sh']), reason = status ? 'Error' : 'Completed';
    Object.assign(state, { state: 'terminated', reason, exit: status, ready: false, last: { exit: status, reason, from, to: k.at } });
    return status;
  };
  const running = (pod: Thing) => pod.status.phase === 'Running';
  if (/^(node|nodes|no)\//.test(word)) {
    const node = word.split('/')[1];
    c.may('get', findKind('node')!, { name: node });
    if (!find(k, 'Node', node)) throw notFound(findKind('node')!, node);
    if (!image) throw new Refused('error: --image is required when debugging a node');
    const name = `node-debugger-${node}-${tag()}`, box: Obj = { image, name: 'debugger', command: ['sleep', '3600'], volumeMounts: [{ mountPath: '/host', name: 'host-root' }], ...(profile === 'sysadmin' && secured) }, thing: Obj = { apiVersion: 'v1', kind: 'Pod', metadata: { labels: { 'app.kubernetes.io/managed-by': 'kubectl-debug' }, name, namespace: c.ns }, spec: { containers: [box], hostIPC: true, hostNetwork: true, hostPID: true, nodeName: node, restartPolicy: 'Never', tolerations: [{ operator: 'Exists' }], volumes: [{ hostPath: { path: '/' }, name: 'host-root' }] } };
    const read = readThing(thing, 'STDIN', c.ns);
    ctx.err(`Creating debugging pod ${name} with container debugger on node ${node}.\n`);
    place(c, read, 'create');
    if (!c.on('stdin')) return 0;
    if (!await until(c, 60, () => running(read.thing))) throw new Refused('error: timed out waiting for the condition');
    return enter(read.thing, read.thing.spec.containers[0]);
  }
  const pod = podOf(c, word) as Debugged, target = c.flag('target'), copy = c.flag('copy-to'), id = c.flag('container') ?? (image || !copy ? `debugger-${tag()}` : '');
  if (target && !pod.spec.containers.some(one_ => one_.name === target)) throw new Refused(`error: ephemeral container "${id}": target container "${target}" not found in pod ${pod.metadata.name}`);
  if (copy) {
    const { spec, metadata } = structuredClone({ spec: pod.spec, metadata: pod.metadata }) as Debugged, images = pairsOf(c.flags['set-image'] ?? []);
    delete (spec as Partial<Spec>).nodeName; delete spec.ephemeralContainers;
    if (c.on('same-node')) spec.nodeName = pod.spec.nodeName;
    for (const box of spec.containers) box.image = images[box.name] ?? images['*'] ?? box.image;
    let box = spec.containers.find(one_ => one_.name === id);
    if (box) { if (image) box.image = image; if (words.length) { box.command = words; delete box.args; } } else {
      if (!image) throw new Refused(id ? `error: the container "${id}" was not found in the pod; use --image to add a new one` : 'error: you must specify an existing container or a new image when specifying args.');
      if (!c.flag('container')) ctx.err(`Defaulting debug container name to ${id}.\n`);
      box = { image, name: id, command: ['sleep', '3600'], ...secured } as unknown as Container; spec.containers.push(box);
    }
    for (const one_ of spec.containers as (Container & Obj)[]) for (const key of ['livenessProbe', 'readinessProbe', 'startupProbe']) delete one_[key];
    if (c.flag('share-processes') !== 'false') (spec as unknown as Obj).shareProcessNamespace = true;
    // Its labels stay behind, so that no service and no replica set takes the copy for one of its own.
    const read = readThing({ apiVersion: 'v1', kind: 'Pod', metadata: { name: copy, namespace: metadata.namespace! }, spec: spec as unknown as Obj }, 'STDIN', c.ns);
    if (c.on('replace')) { c.may('delete', findKind('pod')!, { name: pod.metadata.name, ns: c.ns }); k.things = k.things.filter(t => t !== pod); }
    place(c, read, 'create');
    if (!c.on('stdin')) return 0;
    if (!await until(c, 60, () => running(read.thing))) throw new Refused('error: timed out waiting for the condition');
    return enter(read.thing, read.thing.spec.containers.find(one_ => one_.name === (box as Container).name)!);
  }
  if (!image) throw new Refused('error: you must specify --image when not using --copy-to.');
  if (target) ctx.err(`Targeting container "${target}". If you don't see processes from this container it may be because the container runtime doesn't support this feature.\n`);
  if (!c.flag('container')) ctx.err(`Defaulting debug container name to ${id}.\n`);
  if (pod.spec.containers.some(one_ => one_.name === id) || pod.spec.ephemeralContainers?.some(one_ => one_.name === id)) throw new Refused(`error: container name "${id}" is already in use by pod "${pod.metadata.name}"`);
  const box = { image, name: id, ...(target && { targetContainerName: target }), ...secured } as unknown as Container & { targetContainerName?: string }, why = against(k, pod.metadata.namespace, { ...(pod.spec as unknown as PodLike), ephemeralContainers: [box as Boxed] }, 'enforce');
  if (why) throw new Refused(`Error from server (Forbidden): pods "${pod.metadata.name}" is forbidden: ${why.replace('violate ', 'violates ')}`);
  // What became of it stands beside the pod's own containers, which it does not count among.
  const state = { ...boxed(), typed: words.length ? words : ['sh'] };
  (pod.spec.ephemeralContainers ??= []).push(box); ((pod.run as Run & { debug?: Run['containers'] }).debug ??= []).push(state);
  if (words.length && !c.on('stdin')) box.command = words;
  if (!imageOf(image)) { if (!c.on('stdin')) return 0; await until(c, 60, () => false); throw new Refused('error: timed out waiting for the condition'); }
  if (!c.on('stdin')) return 0;
  await ctx.sh.wait(k.pulled[`${pod.spec.nodeName} ${image}`] ? 0.5 : 2);
  k.pulled[`${pod.spec.nodeName} ${image}`] = true;
  if (!pod.spec.nodeName) throw new Refused('error: timed out waiting for the condition');
  return enter(pod, box, state);
};
const LETTERS = 'bcdfghjklmnpqrstvwxz2456789';
const tokenLetters = (k: Cluster) => { let n = parseInt(idOf(`debug ${++k.made}`), 16), out = ''; while (out.length < 5) { out += LETTERS[n % 27]; n = Math.floor(n / 27) + 1009 * out.length; } return out; };
const pairsOf = (list: string[]) => Object.fromEntries(list.flatMap(text => text.split(',')).map(text => { const at = text.indexOf('='); return [text.slice(0, at), text.slice(at + 1)]; })) as Record<string, string>;
(POD as Record<string, null>).ephemeralContainers = null; (POD as Record<string, null>).shareProcessNamespace = null; (POD as Record<string, null>).hostPID = null; (POD as Record<string, null>).hostIPC = null;

// ---- openssl, for the keys and certificates of the cluster's users ----
// The Linux book's openssl (../shell/commands/openssl.ts) knows only digests; on a computer with the cluster it makes keys, requests and certificates too.
const before = PROGRAMS.get('openssl');
const OWN = /^(genrsa|genpkey|req|x509|verify)$/;
programs({ async openssl(ctx, args) {
  if (!OWN.test(args[0]) || !(ctx.m.parts.has('kube') || ctx.m.parts.has('kube-node'))) return before!(ctx, args);
  const [what, ...rest] = args, opts: Record<string, string> = {}, words: string[] = [], { cred, cwd } = ctx.sh;
  const ALONE_ = 'new nodes noenc noout text subject issuer dates enddate startdate serial req CAcreateserial x509 verify aes256 pubkey fingerprint'.split(' '), TAKES = 'out key in keyout newkey subj days CA CAkey CAfile extfile extensions addext algorithm pkeyopt CAserial set_serial checkend ext nameopt'.split(' ');
  for (let i = 0; i < rest.length; i++) { const w = rest[i].replace(/^--?/, ''); if (!rest[i].startsWith('-')) words.push(rest[i]); else if (/^(sha256|sha512|sha384|batch)$/.test(w)) continue; else if (ALONE_.includes(w)) opts[w] = 'yes'; else if (TAKES.includes(w)) opts[w] = rest[++i] ?? ''; else { ctx.err(`openssl: ${what} ${rest[i]}: この使い方は練習用の環境では使えません\n`); return 2; } }
  const read = (path: string) => { try { return ctx.m.fs.read(path, cred, cwd); } catch (error) { if (error instanceof FsError) throw new Refused(`Can't open "${path}" for reading, ${error.message}\nUnable to load ${what === 'verify' ? 'certificate' : 'file'}`); throw error; } };
  const write = (text: string, path = opts.out, mode = 0o644) => { if (path) ctx.m.fs.write(path, text, cred, cwd, { mode }); else ctx.out(text); };
  const newKey = () => `k-${[...randomBytes(ctx.m.world.random.bind(ctx.m.world), 16)].map(ch => ch.charCodeAt(0).toString(16).padStart(2, '0')).join('')}`, names_ = (subj: string) => subj.split(/(?<!\\)\//).filter(Boolean).map(part => part.replace(/=/, ' = ')).join(', ');
  const keyIn = (path: string) => { const got = readKey(read(path)); if (!got) throw new Refused(`Could not find private key from ${path}`); return got; };
  const date = (at: number) => { const d = new Date(at).toUTCString(); return `${d.slice(8, 11)} ${String(Number(d.slice(5, 7))).padStart(2)} ${d.slice(17, 25)} ${d.slice(12, 16)} GMT`; }, sansOf = (text = '') => /subjectAltName\s*=\s*(.*)/.exec(text)?.[1].split(/,\s*/).map(part => part.replace(/^IP:/, 'IP Address:'));
  try {
    if (what === 'genrsa' || what === 'genpkey') { if (what === 'genpkey' && !opts.algorithm) throw new Refused('genpkey: Use -help for summary.'); write(keyPem(newKey()).replace(/RSA PRIVATE/g, 'PRIVATE'), opts.out, 0o600); return 0; }
    if (what === 'req' && !opts.in) {
      let key: string;
      if (opts.newkey) { key = newKey(); write(keyPem(key).replace(/RSA PRIVATE/g, 'PRIVATE'), opts.keyout ?? 'privkey.pem', 0o600); } else if (opts.key) key = keyIn(opts.key); else throw new Refused('練習用の環境では -key か -newkey で鍵を書いてください');
      let { subj } = opts;
      if (!subj) { ctx.err("You are about to be asked to enter information that will be incorporated\ninto your certificate request.\n-----\n"); const org = await ctx.sh.host.ask('Organization Name (eg, company) [Internet Widgits Pty Ltd]:'), cn = await ctx.sh.host.ask('Common Name (e.g. server FQDN or YOUR name) []:'); subj = `${org ? `/O=${org}` : ''}/CN=${cn ?? ''}`; }
      if (!subj.startsWith('/')) throw new Refused(`req: subject name is expected to be in the format /type0=value0/type1=value1/type2=... where characters may be escaped by \\. This name is not in that format: '${subj}'`);
      const sans = sansOf(opts.addext);
      if (opts.x509) write(pemOf({ ...sign(names_(subj), ctx.m.now(), { years: Number(opts.days ?? 30) / 365, seed: key }), key, by: key })); else write(csrPem({ subject: names_(subj), key, ...(sans && { sans }) }));
      return 0;
    }
    if (what === 'req' || (what === 'x509' && opts.req)) {
      const csr = readCsr(opts.in ? read(opts.in) : await ctx.in.all());
      if (!csr) throw new Refused(`Could not find certificate request from ${opts.in ?? '<stdin>'}\nUnable to load X509 request`);
      if (what === 'req') { if (opts.subject) ctx.out(`subject=${csr.subject}\n`); if (opts.text) ctx.out(`Certificate Request:\n    Data:\n        Version: 1 (0x0)\n        Subject: ${csr.subject}\n        Subject Public Key Info:\n            Public Key Algorithm: rsaEncryption\n                Public-Key: (2048 bit)\n${csr.sans ? `        Attributes:\n            Requested Extensions:\n                X509v3 Subject Alternative Name: \n                    ${csr.sans.join(', ')}\n` : ''}`); if (!opts.noout) write(csrPem(csr)); return 0; }
      const ca = opts.CA ? readCert(read(opts.CA)) : null, caKey = opts.CAkey ? keyIn(opts.CAkey) : null;
      if (!ca || !caKey) throw new Refused('練習用の環境では -CA と -CAkey で認証局を書いてください');
      if (ca.key !== caKey) throw new Refused('CA certificate and CA private key do not match');
      const sans = opts.extfile ? sansOf(read(opts.extfile)) : csr.sans;
      write(pemOf({ ...sign(csr.subject, ctx.m.now(), { by: ca, years: Number(opts.days ?? 30) / 365, seed: `${csr.key} ${ctx.m.now()}`, ...(sans && { sans }) }), key: csr.key }));
      ctx.err(`Certificate request self-signature ok\nsubject=${csr.subject}\n`);
      return 0;
    }
    if (what === 'verify') { const ca = readCert(read(opts.CAfile ?? words[0])); let status = 0; for (const path of words) { const cert = readCert(read(path)); if (cert && ca && cert.by === ca.key && cert.until > ctx.m.now()) ctx.out(`${path}: OK\n`); else { ctx.err(`${cert?.subject ?? ''}\nerror ${cert && cert.until <= ctx.m.now() ? '10 at 0 depth lookup: certificate has expired' : '20 at 0 depth lookup: unable to get local issuer certificate'}\nerror ${path}: verification failed\n`); status = 2; } } return status; }
    const cert = readCert(opts.in ? read(opts.in) : await ctx.in.all());
    if (!cert) throw new Refused(`Could not find certificate from ${opts.in ?? '<stdin>'}`);
    if (opts.serial) ctx.out(`serial=${cert.serial.toUpperCase()}\n`); if (opts.subject) ctx.out(`subject=${cert.subject}\n`); if (opts.issuer) ctx.out(`issuer=${cert.issuer}\n`);
    if (opts.dates || opts.startdate) ctx.out(`notBefore=${date(cert.from)}\n`); if (opts.dates || opts.enddate) ctx.out(`notAfter=${date(cert.until)}\n`);
    if (opts.checkend) { const over = cert.until < ctx.m.now() + Number(opts.checkend) * 1000; ctx.out(`Certificate will ${over ? '' : 'not '}expire\n`); if (over) return 1; }
    if (opts.text) ctx.out(`Certificate:\n    Data:\n        Version: 3 (0x2)\n        Serial Number:\n            ${cert.serial.match(/../g)!.join(':')}\n        Signature Algorithm: sha256WithRSAEncryption\n        Issuer: ${cert.issuer}\n        Validity\n            Not Before: ${date(cert.from)}\n            Not After : ${date(cert.until)}\n        Subject: ${cert.subject}\n        Subject Public Key Info:\n            Public Key Algorithm: rsaEncryption\n                Public-Key: (2048 bit)\n        X509v3 extensions:\n            X509v3 Key Usage: critical\n                ${cert.ca ? 'Digital Signature, Key Encipherment, Certificate Sign' : 'Digital Signature, Key Encipherment'}\n${cert.usage ? `            X509v3 Extended Key Usage: \n                ${cert.usage === 'server' ? 'TLS Web Server Authentication' : cert.usage === 'client' ? 'TLS Web Client Authentication' : 'TLS Web Server Authentication, TLS Web Client Authentication'}\n` : ''}            X509v3 Basic Constraints: critical\n                CA:${cert.ca ? 'TRUE' : 'FALSE'}\n${cert.sans ? `            X509v3 Subject Alternative Name: \n                ${cert.sans.join(', ')}\n` : ''}`);
    if (!opts.noout) write(pemOf(cert));
    return 0;
  } catch (error) { if (error instanceof Refused) { ctx.err(`${error.message}\n`); return 1; } throw error; }
} });
