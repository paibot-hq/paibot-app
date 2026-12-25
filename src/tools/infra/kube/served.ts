// What the API server keeps of itself and of who works in the cluster: the APIs it serves (APIService) and the leases by which its parts and its nodes show that
// they are there (Lease). Worked out from the cluster whenever they are looked at, and not to be made or changed by hand here.
import { addKind, all, idle, KINDS, type Cluster, type Thing } from './cluster.ts';
import { COMPLETE, Refused, SHAPES, TOP } from './manifest.ts';
import { LISTED } from './kubectl.ts';
import { AGE, NAME, REPORTS, TABLES } from './print.ts';
import type { Obj } from './yaml.ts';

addKind('APIService', 'apiservices', '', 'apiregistration.k8s.io', { namespaced: false });
addKind('Lease', 'leases', '', 'coordination.k8s.io');
for (const kind of ['APIService', 'Lease']) {
  SHAPES[kind] = { ...TOP, spec: null };
  COMPLETE[kind] = () => { throw new Refused(`${kind} を作ったり変えたりすることは、練習用の環境ではできません（見るだけです）`); };
}
interface Service { service?: { name: string; namespace: string; port: number } }
const serviceOf = (t: Thing) => (t.spec as unknown as Service).service, thing = (value: Obj) => value as unknown as Thing;
const born = (k: Cluster) => all(k, 'Namespace').map(t => t.metadata.creationTimestamp).sort()[0];
// Any metrics-server, whatever its deployment is called (./usage.ts).
const meters = (k: Cluster) => all(k, 'Deployment').filter(d => d.spec.template.spec.containers.some(c => /\/metrics-server:/.test(c.image)));
// Eight digits that go with a text, always the same.
const text = (of: string) => [...of].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0, 2166136261).toString(16).padStart(8, '0'), uidOf = (name: string) => `${text(name)}-7c1e-4b0a-9f3d-${text(`${name}.`)}0a2b`;
LISTED.APIService = k => {
  const row = (group: string, version: string, spec: Obj, at: string, state: Obj) => thing({ apiVersion: 'apiregistration.k8s.io/v1', kind: 'APIService', metadata: { creationTimestamp: at, labels: spec.service ? { 'k8s-app': 'metrics-server' } : { 'kube-aggregator.kubernetes.io/automanaged': 'onstart' }, name: `${version}.${group}`, uid: uidOf(`${version}.${group}`) }, spec: { ...(group && { group }), groupPriorityMinimum: spec.service ? 100 : group ? 17_000 : 18_000, ...spec, version, versionPriority: spec.service ? 100 : 15 }, status: { conditions: [{ lastTransitionTime: at, ...state, type: 'Available' }] } });
  const served = [...new Set([...KINDS.map(one => `${one.group}/${one.version}`), 'authentication.k8s.io/v1', 'authorization.k8s.io/v1'])].map(text => text.split('/'));
  return [...served.map(([group, version]) => row(group, version, {}, born(k), { message: 'Local APIServices are always available', reason: 'Local', status: 'True' })),
    ...meters(k).slice(0, 1).map(d => { const { name, namespace } = d.metadata, up = (d.status.availableReplicas ?? 0) > 0; return row('metrics.k8s.io', 'v1beta1', { insecureSkipTLSVerify: true, service: { name, namespace: namespace!, port: 443 } }, d.metadata.creationTimestamp, up ? { message: 'all checks passed', reason: 'Passed', status: 'True' } : { message: `endpoints for service/${name} in "${namespace}" have no addresses with port name "https"`, reason: 'MissingEndpoints', status: 'False' }); })];
};
TABLES.APIService = { columns: [NAME, ['SERVICE', t => { const to = serviceOf(t); return to ? `${to.namespace}/${to.name}` : 'Local'; }], ['AVAILABLE', t => { const [state] = t.status.conditions!; return state.status === 'True' ? 'True' : `${state.status} (${state.reason})`; }], AGE] };

LISTED.Lease = (k, namespace) => {
  const micro = (at: number) => `${new Date(at).toISOString().slice(0, 19)}.${String(at % 1000).padStart(3, '0')}000Z`, at = born(k);
  const lease = (name: string, space: string, holder: string, seconds: number, since: string, renewed: number) => thing({ apiVersion: 'coordination.k8s.io/v1', kind: 'Lease', metadata: { creationTimestamp: since, name, namespace: space, uid: uidOf(`${space}/${name}`) }, spec: { holderIdentity: holder, leaseDurationSeconds: seconds, renewTime: micro(renewed) } });
  const round = (every: number) => k.at - k.at % every, parts = all(k, 'Pod', 'kube-system'), leader = (part: string) => parts.find(p => p.metadata.labels?.component === part && p.status.phase === 'Running')?.spec.nodeName ?? 'cp01', id = (part: string, node: string) => `${node}_${uidOf(part + node)}`;
  return [
    ...(['kube-controller-manager', 'kube-scheduler'] as const).filter(part => k.down[part] === undefined || parts.some(p => p.metadata.labels?.component === part)).map(part => lease(part, 'kube-system', id(part, leader(part)), 15, at, k.down[part] === undefined ? round(2000) : Date.parse(at))),
    ...parts.filter(p => p.metadata.labels?.component === 'kube-apiserver').map(p => lease(`apiserver-${text(p.spec.nodeName)}${text(p.metadata.name)}`, 'kube-system', `apiserver-${text(p.spec.nodeName)}${text(p.metadata.name)}_${id('kube-apiserver', p.spec.nodeName).split('_')[1]}`, 3600, at, round(10_000))),
    ...all(k, 'Node').map(n => lease(n.metadata.name, 'kube-node-lease', n.metadata.name, 40, n.metadata.creationTimestamp, idle(k, n.metadata.name) ? k.health[n.metadata.name].silent ?? round(10_000) : round(10_000))),
  ].filter(t => !namespace || t.metadata.namespace === namespace);
};
TABLES.Lease = { columns: [NAME, ['HOLDER', t => (t.spec as unknown as { holderIdentity: string }).holderIdentity], AGE] };
for (const kind of ['APIService', 'Lease']) REPORTS[kind] = REPORTS.CustomResourceDefinition;
