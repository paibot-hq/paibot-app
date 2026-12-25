// The containers book (/infra/containers): unit → learning item → practice set, as the books beside it, with a practice cluster to type kubectl at
// (../kube) in its terminals. The scope is this site's reading of the published scopes of the Linux Foundation's entry-level exam on Kubernetes
// (areas k1-k4) and, in the units named 運用編, of its hands-on one for administrators (a1-a5); docs/plans/containers-practice.md lists
// which of their topics each item covers. The order is for learning. The Linux Foundation's marks may not be part of a product's name (see the plan), so
// they are in neither the title nor the address. `check` says how the problems are checked: `cluster` run on the practice cluster,
// `knowledge` only by a blind review. Display order and stable ids only; names live under App.infraContainers in messages/*.json.
import { findPracticeItem, type PracticeBook, type PracticeItem, type PracticeUnit } from '../../../lib/practice.ts';

export type ContainersArea = 'k1' | 'k2' | 'k3' | 'k4' | 'a1' | 'a2' | 'a3' | 'a4' | 'a5';
export interface ContainersItem extends PracticeItem<ContainersArea> { check: 'cluster' | 'knowledge'; topics: readonly string[] }
export interface ContainersUnit extends PracticeUnit<ContainersArea> { items: readonly ContainersItem[] }
export const CONTAINERS_AREAS: readonly ContainersArea[] = ['k1', 'k2', 'k3', 'k4', 'a1', 'a2', 'a3', 'a4', 'a5'];

const sets = [{ id: '1' }] as const;
const item = (id: string, check: ContainersItem['check'], ...topics: string[]): ContainersItem =>
  ({ id, check, topics, sets, exams: CONTAINERS_AREAS.filter(area => topics.some(topic => topic.startsWith(`${area}.`))) });

export const CONTAINERS_CATALOG: readonly ContainersUnit[] = [
  { id: 'containers', items: [
    item('why', 'knowledge', 'k1.4'),
    item('images', 'cluster', 'k1.4'),
    item('dockerfile', 'cluster', 'k1.4'),
    item('runtime', 'knowledge', 'k1.4'),
  ] },
  { id: 'basics', items: [
    item('cluster', 'cluster', 'k1.1'),
    item('pods', 'cluster', 'k1.1'),
    item('manifests', 'cluster', 'k1.1', 'k1.2'),
    item('labels', 'cluster', 'k1.1'),
  ] },
  { id: 'workloads', items: [
    item('deployments', 'cluster', 'k1.1'),
    item('updates', 'cluster', 'k1.1', 'k3.1'),
    item('other-workloads', 'cluster', 'k1.1'),
    item('config', 'cluster', 'k1.1'),
  ] },
  { id: 'scheduling', items: [
    item('resources', 'cluster', 'k1.3'),
    item('placement', 'cluster', 'k1.3'),
    item('api', 'cluster', 'k1.2'),
  ] },
  { id: 'network', items: [
    item('services', 'cluster', 'k2.1'),
    item('entry', 'cluster', 'k2.1'),
    item('isolation', 'cluster', 'k2.1', 'k2.2'),
  ] },
  { id: 'storage', items: [
    item('volumes', 'cluster', 'k2.4'),
    item('classes', 'cluster', 'k2.4'),
  ] },
  { id: 'security', items: [
    item('access', 'cluster', 'k2.2'),
    item('safe-pods', 'knowledge', 'k2.2'),
  ] },
  { id: 'first-aid', items: [
    item('pod-states', 'cluster', 'k2.3', 'k3.2'),
    item('debugging', 'cluster', 'k3.2', 'k2.3'),
  ] },
  { id: 'delivery', items: [
    item('packaging', 'cluster', 'k3.1'),
    item('gitops', 'knowledge', 'k3.1'),
    item('release-strategies', 'knowledge', 'k3.1'),
  ] },
  { id: 'cloud-native', items: [
    item('principles', 'knowledge', 'k4.2'),
    item('observability', 'knowledge', 'k4.1'),
    item('community', 'knowledge', 'k4.2', 'k4.3'),
  ] },
  // For those who run a cluster.
  { id: 'cluster-setup', items: [
    item('prepare', 'cluster', 'a2.2', 'a2.7'),
    item('kubeadm', 'cluster', 'a2.3'),
    item('upgrade', 'cluster', 'a2.4'),
    item('etcd', 'cluster', 'a2.4'),
    item('high-availability', 'knowledge', 'a2.5'),
  ] },
  { id: 'cluster-config', items: [
    item('rbac', 'cluster', 'a2.1'),
    item('helm', 'cluster', 'a2.6'),
    item('kustomize', 'cluster', 'a2.6'),
    item('operators', 'cluster', 'a2.8'),
  ] },
  { id: 'workload-ops', items: [
    item('rollouts', 'cluster', 'a4.1'),
    item('config-ops', 'cluster', 'a4.2'),
    item('autoscaling', 'cluster', 'a4.3'),
    item('self-healing', 'cluster', 'a4.4'),
    item('placement-ops', 'cluster', 'a4.5'),
  ] },
  { id: 'network-ops', items: [
    item('pod-network', 'cluster', 'a3.1'),
    item('service-types', 'cluster', 'a3.3'),
    item('ingress', 'cluster', 'a3.5'),
    item('gateway-api', 'cluster', 'a3.4'),
    item('network-policies', 'cluster', 'a3.2'),
    item('coredns', 'cluster', 'a3.6'),
  ] },
  { id: 'storage-ops', items: [
    item('storage-classes', 'cluster', 'a5.1'),
    item('volume-modes', 'cluster', 'a5.2'),
    item('claims', 'cluster', 'a5.3'),
  ] },
  { id: 'repair', items: [
    item('nodes', 'cluster', 'a1.1'),
    item('control-plane', 'cluster', 'a1.2'),
    item('usage', 'cluster', 'a1.3'),
    item('output', 'cluster', 'a1.4'),
    item('connectivity', 'cluster', 'a1.5'),
  ] },
];

export const CONTAINERS_BOOK: PracticeBook<ContainersArea> = { base: '/infra/containers', messages: 'infraContainers', exams: CONTAINERS_AREAS, catalog: CONTAINERS_CATALOG, tests: true };
export const findContainersItem = (unit?: string, id?: string) => findPracticeItem(CONTAINERS_CATALOG, unit, id);
