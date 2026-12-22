// The network book (/infra/network): unit → learning item → practice set, as the Linux book beside it, with labs on a practice network
// of routers, switches and computers (../net/) in place of its shell. The scope is this site's reading of the published exam topics of
// CCNA 200-301 v2.0 (tested from February 2027; docs/plans/network-practice.md lists which topic each item covers); the order is for
// learning. The name is not part of the book's title or address: it is a trademark (see the plan). `check` says how the problems are
// checked: `lab` tried on the practice network, `calc` worked out by a program, `knowledge` only by a blind review. Display order and
// stable ids only; names live under App.infraNetwork in messages/*.json.
import { findPracticeItem, type PracticeBook, type PracticeItem, type PracticeUnit } from '../../../lib/practice.ts';

export type NetworkArea = 'a1' | 'a2' | 'a3' | 'a4' | 'a5';
export interface NetworkItem extends PracticeItem<NetworkArea> { check: 'lab' | 'calc' | 'knowledge'; topics: readonly string[] }
export interface NetworkUnit extends PracticeUnit<NetworkArea> { items: readonly NetworkItem[] }
export const NETWORK_AREAS: readonly NetworkArea[] = ['a1', 'a2', 'a3', 'a4', 'a5'];

const sets = [{ id: '1' }] as const;
// The area is the topic's first number.
const item = (id: string, check: NetworkItem['check'], ...topics: string[]): NetworkItem =>
  ({ id, check, topics, sets, exams: NETWORK_AREAS.filter(area => topics.some(topic => topic[0] === area[1])) });

export const NETWORK_CATALOG: readonly NetworkUnit[] = [
  { id: 'basics', items: [
    item('devices', 'lab', '1.1', '2.4'),
    item('cli', 'lab', '2.4', '4.2'),
    item('cables', 'lab', '1.1', '2.4'),
  ] },
  { id: 'addressing', items: [
    item('ipv4', 'calc', '1.3'),
    item('subnets', 'calc', '1.3'),
    item('design', 'calc', '1.3'),
    item('ipv6', 'lab', '1.4'),
  ] },
  { id: 'switching', items: [
    item('vlans', 'lab', '2.2'),
    item('trunks', 'lab', '2.1'),
    item('inter-vlan', 'lab', '2.1'),
    item('etherchannel', 'lab', '2.1'),
    item('spanning-tree', 'lab', '2.5'),
    item('stp-guards', 'lab', '2.5'),
    item('edge-ports', 'lab', '2.2'),
    item('neighbors', 'lab', '2.3'),
  ] },
  { id: 'wireless', items: [
    item('radio', 'knowledge', '1.5'),
    item('security', 'knowledge', '1.5', '1.6'),
  ] },
  { id: 'routing', items: [
    item('table', 'lab', '3.1'),
    item('static', 'lab', '3.2'),
    item('static-ipv6', 'lab', '3.2', '1.4'),
    item('ospf', 'lab', '3.3'),
    item('ospf-tuning', 'lab', '3.3'),
    item('ospfv3', 'lab', '3.3'),
    item('redundancy', 'lab', '3.4'),
  ] },
  { id: 'services', items: [
    item('dhcp', 'lab', '1.7'),
    item('dns', 'lab', '4.4'),
    item('nat', 'lab', '4.3'),
  ] },
  { id: 'security', items: [
    item('device-access', 'lab', '4.1'),
    item('standard-acl', 'lab', '4.6'),
    item('extended-acl', 'lab', '4.6'),
    item('port-security', 'lab', '4.7'),
    item('snooping', 'lab', '4.7'),
    item('vpn', 'knowledge', '4.5'),
  ] },
  { id: 'operations', items: [
    item('troubleshooting', 'lab', '2.4'),
    item('clients', 'lab', '1.6'),
    item('files', 'lab', '4.2'),
    item('monitoring', 'lab', '5.4', '5.6', '2.4'),
    item('automation', 'knowledge', '5.3', '5.5'),
    item('ai', 'knowledge', '5.1', '5.2'),
    item('virtualization', 'knowledge', '1.2'),
  ] },
];

export const NETWORK_BOOK: PracticeBook<NetworkArea> = { base: '/infra/network', messages: 'infraNetwork', exams: NETWORK_AREAS, catalog: NETWORK_CATALOG, tests: true };
export const findNetworkItem = (unit?: string, id?: string) => findPracticeItem(NETWORK_CATALOG, unit, id);
