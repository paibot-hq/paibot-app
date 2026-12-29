// The Linux book (/infra/linux): unit → learning item → practice set, on the pages the practice books share (lib/practice.ts,
// components/practice/), plus labs: terminals on a practice computer inside the lessons and before the practice sets (./labs,
// ../lab.ts). The scope is this site's reading of the published scope of LinuC Level 1 Version 11.0 (exams 101 and 102, offered
// from January 2027; docs/plans/linux-practice.md lists which of its topics each item covers); the order is for learning, not the
// exam's. `check` says how the problems are checked: `shell` run on the practice shell and on a real Linux, `knowledge` only by a
// blind review. Display order and stable ids only; names live under App.infraLinux in messages/*.json.
import { findPracticeItem, unpublishedPath, type PracticeBook, type PracticeItem, type PracticeUnit } from '../../../lib/practice.ts';

export type LinuxExam = 'x101' | 'x102';
export interface LinuxItem extends PracticeItem<LinuxExam> { check: 'shell' | 'knowledge'; topics: readonly string[] }
export interface LinuxUnit extends PracticeUnit<LinuxExam> { items: readonly LinuxItem[] }
export const LINUX_EXAMS: readonly LinuxExam[] = ['x101', 'x102'];

const sets = [{ id: '1' }] as const;
// The exam follows from the topic's number: 1.01-1.07 are exam 101's, 1.08-1.13 exam 102's.
const item = (id: string, check: LinuxItem['check'], ...topics: string[]): LinuxItem =>
  ({ id, check, topics, sets, exams: LINUX_EXAMS.filter(exam => topics.some(topic => (Number(topic.split('.')[1]) <= 7) === (exam === 'x101'))) });

export const LINUX_CATALOG: readonly LinuxUnit[] = [
  { id: 'shell', items: [
    item('first-steps', 'shell', '1.03.2', '1.04.1'),
    item('command-line', 'shell', '1.04.1'),
    item('redirects', 'shell', '1.04.3'),
    item('filters', 'shell', '1.04.2'),
    item('regex', 'shell', '1.04.4'),
    item('editor', 'shell', '1.04.5'),
  ] },
  { id: 'files', items: [
    item('operations', 'shell', '1.03.2'),
    item('permissions', 'shell', '1.03.1'),
    item('special-permissions', 'shell', '1.03.1'),
    item('links', 'shell', '1.03.3'),
    item('locations', 'shell', '1.03.4', '1.03.2'),
    item('archives', 'shell', '1.03.2'),
  ] },
  { id: 'processes', items: [
    item('processes', 'shell', '1.02.2'),
    item('jobs', 'shell', '1.02.2'),
    item('systemd', 'shell', '1.02.1'),
  ] },
  { id: 'scripting', items: [
    item('environment', 'shell', '1.08.1'),
    item('basics', 'shell', '1.08.2'),
    item('control', 'shell', '1.08.2'),
  ] },
  { id: 'accounts', items: [
    item('users', 'shell', '1.10.1'),
    item('privileges', 'shell', '1.12.1'),
  ] },
  { id: 'packages', items: [
    item('debian', 'shell', '1.05.1'),
    item('rpm', 'shell', '1.05.2'),
  ] },
  { id: 'disks', items: [
    item('hardware', 'shell', '1.06.1'),
    item('partitions', 'shell', '1.06.2'),
    item('filesystems', 'shell', '1.06.3'),
  ] },
  { id: 'network', items: [
    item('protocols', 'shell', '1.09.1'),
    item('configuration', 'shell', '1.09.2'),
    item('troubleshooting', 'shell', '1.09.3'),
    item('transfer', 'shell', '1.09.4'),
  ] },
  { id: 'operations', items: [
    item('scheduling', 'shell', '1.10.2'),
    item('logging', 'shell', '1.11.2'),
    item('time', 'shell', '1.11.1'),
    item('localization', 'shell', '1.10.3'),
  ] },
  { id: 'security', items: [
    item('services', 'shell', '1.12.2'),
    item('ssh-keys', 'shell', '1.12.3'),
    item('gpg', 'shell', '1.12.3'),
  ] },
  { id: 'setup', items: [
    item('access', 'shell', '1.01.1'),
    item('install', 'shell', '1.01.2'),
    item('desktop', 'knowledge', '1.01.3'),
  ] },
  { id: 'cloud', items: [
    item('containers', 'shell', '1.13.1'),
    item('cloud', 'knowledge', '1.13.2'),
  ] },
  { id: 'culture', items: [
    item('licenses', 'knowledge', '1.07.1'),
  ] },
];

export const LINUX_BOOK: PracticeBook<LinuxExam> = { base: '/infra/linux', messages: 'infraLinux', exams: LINUX_EXAMS, catalog: LINUX_CATALOG, tests: true };
export const findLinuxItem = (unit?: string, id?: string) => findPracticeItem(LINUX_CATALOG, unit, id);
// Everything under /infra stays out of search results until it is published.
export const isUnpublishedInfraPath = unpublishedPath('infra');
