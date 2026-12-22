// The cloud book (/infra/cloud): unit → learning item → practice set, as the Linux and network books beside it, with small models to
// try in place of their consoles (./lab/). The scope is this site's reading of AWS's published exam guide for its entry-level
// certification (docs/plans/cloud-practice.md lists which task statement each item covers); the order is for learning. AWS's marks may
// not be part of a product's name (see the plan), so they are in neither the title nor the address. `check` says how the problems are
// checked: `calc` worked out by a program, `model` tried on the book's models, `knowledge` only by a blind review. Display order and
// stable ids only; names live under App.infraCloud in messages/*.json.
import { findPracticeItem, type PracticeBook, type PracticeItem, type PracticeUnit } from '../../../lib/practice.ts';

export type CloudArea = 'c1' | 'c2' | 'c3' | 'c4';
export interface CloudItem extends PracticeItem<CloudArea> { check: 'calc' | 'model' | 'knowledge'; topics: readonly string[] }
export interface CloudUnit extends PracticeUnit<CloudArea> { items: readonly CloudItem[] }
export const CLOUD_AREAS: readonly CloudArea[] = ['c1', 'c2', 'c3', 'c4'];

const sets = [{ id: '1' }] as const;
// The area is the task statement's first number.
const item = (id: string, check: CloudItem['check'], ...topics: string[]): CloudItem =>
  ({ id, check, topics, sets, exams: CLOUD_AREAS.filter(area => topics.some(topic => topic[0] === area[1])) });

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
];

export const CLOUD_BOOK: PracticeBook<CloudArea> = { base: '/infra/cloud', messages: 'infraCloud', exams: CLOUD_AREAS, catalog: CLOUD_CATALOG, tests: true };
export const findCloudItem = (unit?: string, id?: string) => findPracticeItem(CLOUD_CATALOG, unit, id);
