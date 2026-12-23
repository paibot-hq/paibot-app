// The cloud book (/infra/cloud): unit → learning item → practice set, as the Linux and network books beside it, with small models to
// try in place of their consoles (./lab/). The scope is this site's reading of AWS's published exam guides for its entry-level
// certification (areas c1-c4) and, in the design units, its associate one for architects (s1-s4); docs/plans/cloud-practice.md lists which
// task statement each item covers. The order is for learning. AWS's marks may
// not be part of a product's name (see the plan), so they are in neither the title nor the address. `check` says how the problems are
// checked: `calc` worked out by a program, `model` tried on the book's models, `knowledge` only by a blind review. Display order and
// stable ids only; names live under App.infraCloud in messages/*.json.
import { findPracticeItem, type PracticeBook, type PracticeItem, type PracticeUnit } from '../../../lib/practice.ts';

export type CloudArea = 'c1' | 'c2' | 'c3' | 'c4' | 's1' | 's2' | 's3' | 's4';
export interface CloudItem extends PracticeItem<CloudArea> { check: 'calc' | 'model' | 'knowledge'; topics: readonly string[] }
export interface CloudUnit extends PracticeUnit<CloudArea> { items: readonly CloudItem[] }
export const CLOUD_AREAS: readonly CloudArea[] = ['c1', 'c2', 'c3', 'c4', 's1', 's2', 's3', 's4'];

const sets = [{ id: '1' }] as const;
// The area is the task statement's first number: '2.1' is in c2, 's2.1' in s2.
const item = (id: string, check: CloudItem['check'], ...topics: string[]): CloudItem =>
  ({ id, check, topics, sets, exams: CLOUD_AREAS.filter(area => topics.some(topic => (topic[0] === 's' ? topic.slice(0, 2) : `c${topic[0]}`) === area)) });

export const CLOUD_CATALOG: readonly CloudUnit[] = [
  { id: 'concepts', items: [
    item('cloud', 'knowledge', '1.1'),
    item('economics', 'calc', '1.4'),
    item('well-architected', 'knowledge', '1.2'),
    item('migration', 'knowledge', '1.3', '3.4'),
  ] },
  { id: 'foundation', items: [
    item('regions', 'calc', '3.2', '1.1'),
    item('access', 'knowledge', '3.1'),
  ] },
  { id: 'compute', items: [
    item('ec2', 'knowledge', '3.3'),
    item('scaling', 'calc', '3.3', '1.1'),
    item('containers', 'knowledge', '3.3'),
    item('serverless', 'calc', '3.3'),
  ] },
  { id: 'storage', items: [
    item('s3', 'calc', '3.6'),
    item('storage-classes', 'calc', '3.6', '4.1'),
    item('disks', 'knowledge', '3.6'),
    item('backup', 'knowledge', '3.6'),
  ] },
  { id: 'network', items: [
    item('vpc', 'model', '3.5'),
    item('firewalls', 'model', '3.5'),
    item('delivery', 'knowledge', '3.5', '3.2'),
    item('connections', 'knowledge', '3.5'),
  ] },
  { id: 'database', items: [
    item('relational', 'knowledge', '3.4'),
    item('nosql', 'knowledge', '3.4'),
  ] },
  { id: 'security', items: [
    item('responsibility', 'knowledge', '2.1'),
    item('iam', 'model', '2.3'),
    item('root', 'knowledge', '2.3'),
    item('sign-in', 'knowledge', '2.3'),
    item('encryption', 'knowledge', '2.2'),
    item('protection', 'knowledge', '2.4', '2.2'),
    item('detection', 'knowledge', '2.2', '2.4'),
    item('compliance', 'knowledge', '2.2', '2.4'),
  ] },
  { id: 'operations', items: [
    item('monitoring', 'knowledge', '2.2', '3.8'),
    item('organizations', 'model', '2.2', '4.2'),
    item('automation', 'knowledge', '3.1', '3.8'),
  ] },
  { id: 'services', items: [
    item('messaging', 'knowledge', '3.8'),
    item('analytics', 'knowledge', '3.7'),
    item('ai', 'knowledge', '3.7'),
    item('applications', 'knowledge', '3.8'),
  ] },
  { id: 'billing', items: [
    item('purchasing', 'calc', '4.1'),
    item('charges', 'calc', '4.1'),
    item('cost-tools', 'calc', '4.2'),
    item('support', 'knowledge', '4.3', '3.8'),
    item('resources', 'knowledge', '4.3', '2.4'),
  ] },
  // The design units.
  { id: 'secure-access', items: [
    item('cross-account', 'model', 's1.1'),
    item('resource-policies', 'model', 's1.1', 's1.3'),
    item('guardrails', 'model', 's1.1'),
    item('federation', 'knowledge', 's1.1', 's1.2'),
  ] },
  { id: 'secure-workloads', items: [
    item('segmentation', 'model', 's1.2'),
    item('endpoints', 'model', 's1.2', 's4.4'),
    item('edge-protection', 'knowledge', 's1.2'),
    item('app-secrets', 'knowledge', 's1.2', 's2.1'),
  ] },
  { id: 'secure-data', items: [
    item('key-policies', 'model', 's1.3'),
    item('tls', 'knowledge', 's1.3'),
    item('retention', 'knowledge', 's1.3', 's2.2'),
    item('audit', 'knowledge', 's1.2', 's1.3', 's2.2'),
  ] },
  { id: 'decoupling', items: [
    item('queues', 'calc', 's2.1', 's3.2'),
    item('events', 'knowledge', 's2.1', 's3.2'),
    item('api', 'calc', 's2.1', 's3.2'),
    item('stateless', 'knowledge', 's2.1'),
    item('containers-or-functions', 'knowledge', 's2.1', 's3.2', 's4.2'),
  ] },
  { id: 'resilience', items: [
    item('multi-az', 'calc', 's2.2'),
    item('load-balancers', 'knowledge', 's2.1', 's2.2', 's3.4', 's4.2'),
    item('dns-failover', 'calc', 's2.2', 's3.4'),
    item('database-availability', 'knowledge', 's2.2', 's2.1', 's3.3'),
    item('disaster-recovery', 'calc', 's2.2'),
    item('operability', 'knowledge', 's2.2'),
  ] },
  { id: 'performance', items: [
    item('storage-performance', 'calc', 's3.1', 's4.1'),
    item('compute-performance', 'calc', 's3.2'),
    item('database-choice', 'knowledge', 's3.3', 's4.3'),
    item('dynamodb', 'calc', 's3.3', 's4.3'),
    item('caching', 'calc', 's2.1', 's3.3', 's3.4'),
    item('global-delivery', 'knowledge', 's3.4', 's2.1', 's4.4'),
  ] },
  { id: 'network-design', items: [
    item('address-plan', 'calc', 's3.4'),
    item('vpc-connectivity', 'model', 's3.4', 's1.2', 's4.4'),
    item('hybrid', 'knowledge', 's1.2', 's3.4', 's4.4'),
  ] },
  { id: 'data-pipelines', items: [
    item('streaming', 'calc', 's3.5'),
    item('data-lake', 'calc', 's3.5', 's1.3'),
    item('transfer', 'calc', 's3.5', 's3.1', 's4.1'),
  ] },
  { id: 'cost-design', items: [
    item('storage-costs', 'calc', 's4.1'),
    item('compute-costs', 'calc', 's4.2'),
    item('database-costs', 'calc', 's4.3'),
    item('network-costs', 'calc', 's4.4'),
    item('cost-governance', 'knowledge', 's4.1', 's4.2', 's4.3', 's4.4'),
  ] },
];

export const CLOUD_BOOK: PracticeBook<CloudArea> = { base: '/infra/cloud', messages: 'infraCloud', exams: CLOUD_AREAS, catalog: CLOUD_CATALOG, tests: true };
export const findCloudItem = (unit?: string, id?: string) => findPracticeItem(CLOUD_CATALOG, unit, id);
