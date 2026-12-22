// Whether a connection in a VPC gets through, and where it stops: the caller's security group, its subnet's network ACL, the route table
// and the gateway it names, then the other side's ACL and security group, and the answer on its way back through the ACLs (which keep no
// memory; security groups do). IPv4 and TCP only, one VPC.
import { inCidr } from './policy.ts';

// `from`/`to`: a CIDR or the name of a security group. Ports: 443, "1024-65535" or "all".
export interface Rule { port: number | string; cidr: string }
export interface AclRule extends Rule { n: number; allow: boolean }
export interface Subnet {
  label?: string; cidr: string; az?: string;
  // Besides the route inside the VPC, which is always there: `via` is igw, nat:<subnet's id>, vgw (an office behind a VPN), pcx (a peered VPC), tgw (whatever a transit gateway joins), endpoint (a gateway endpoint; `to` is then the service's name in `outside`).
  routes?: { to: string; via: string }[];
  // Left out: the default one, which lets everything through. Rules are read from the smallest number; the rest is refused.
  acl?: { in: AclRule[]; out: AclRule[] };
}
export interface Host { label?: string; subnet: string; ip: string; publicIp?: string | null; groups: string[]; listens?: number[] }
export interface VpcState {
  cidr: string;
  // An internet gateway attached to the VPC.
  igw?: boolean;
  subnets: Record<string, Subnet>;
  hosts: Record<string, Host>;
  // Outgoing rules left out: everything may leave, as in a new group.
  groups: Record<string, { in: Rule[]; out?: Rule[] }>;
  // Addresses outside: { "自宅のパソコン": "203.0.113.10" }.
  outside?: Record<string, string>;
  tests: { from: string; to: string; port: number; text: string }[];
}
export interface Trace { ok: boolean; why: string }
export type VpcWant = Record<string, 'ok' | 'no'>;

const portIn = (rule: Rule, port: number) => { if (rule.port === 'all') return true; const [low, high = low] = String(rule.port).split('-').map(Number); return port >= low && port <= high; };
// The port a computer calls from: any of the high ones. The model uses one in the middle.
const HIGH = 40000;
// Ways that carry private addresses, each with what it is called.
const PRIVATE: Record<string, string> = { vgw: 'VPN', pcx: 'VPCピアリング', tgw: 'Transit Gateway' };

export function trace(state: VpcState, test: { from: string; to: string; port: number }): Trace {
  const { hosts, subnets, groups, outside = {} } = state;
  const from = hosts[test.from], to = hosts[test.to], nameOf = (key: string) => hosts[key]?.label ?? key, subnetName = (id: string) => subnets[id].label ?? id;
  if (!from && !outside[test.from]) throw new Error(`no ${test.from}`);
  if (!to && !outside[test.to]) throw new Error(`no ${test.to}`);
  const no = (why: string): Trace => ({ ok: false, why });
  // The address the other side sees: inside, private ones; to the outside, the public one or the NAT gateway's.
  const peer = (host: typeof from, key: string) => host ? host.ip : outside[key];
  const group = (host: NonNullable<typeof from>, way: 'in' | 'out', ip: string, other: typeof from) => host.groups.some(name => {
    const g = groups[name]; if (!g) throw new Error(`no group ${name}`);
    const rules = way === 'in' ? g.in : g.out ?? [{ port: 'all', cidr: '0.0.0.0/0' }];
    return rules.some(rule => portIn(rule, test.port) && (rule.cidr.includes('/') ? inCidr(ip, rule.cidr) : Boolean(other?.groups.includes(rule.cidr))));
  });
  const acl = (id: string, way: 'in' | 'out', ip: string, port: number) => {
    const rules = subnets[id].acl?.[way]; if (!rules) return true;
    return [...rules].sort((a, b) => a.n - b.n).find(rule => portIn(rule, port) && inCidr(ip, rule.cidr))?.allow ?? false;
  };
  // A route to a service by name (a gateway endpoint's) is narrower than any range of addresses.
  const route = (id: string, ip: string) => inCidr(ip, state.cidr) ? 'local' : subnets[id].routes?.find(r => outside[r.to] === ip)?.via ?? [...subnets[id].routes ?? []].filter(r => r.to.includes('/') && inCidr(ip, r.to)).sort((a, b) => Number(b.to.split('/')[1]) - Number(a.to.split('/')[1]))[0]?.via;
  const crossing = !(from && to && from.subnet === to.subnet);

  let seen = peer(from, test.from); const dest = peer(to, test.to);
  if (from) {
    if (!group(from, 'out', dest, to)) return no(`${nameOf(test.from)}のセキュリティグループに、出ていく通信を許すルールがありません。`);
    if (crossing && !acl(from.subnet, 'out', dest, test.port)) return no(`${subnetName(from.subnet)}のネットワークACLが、出ていく通信を止めました。`);
    if (!to) {
      const via = route(from.subnet, dest);
      if (!via) return no(`${subnetName(from.subnet)}のルートテーブルに、外へ出る道がありません。`);
      if (via === 'igw') {
        if (!state.igw) return no('ルートの先のインターネットゲートウェイが、VPC に付いていません。');
        if (!from.publicIp) return no(`${nameOf(test.from)}にパブリックIPアドレスがないので、インターネットゲートウェイを通れません。`);
        seen = from.publicIp;
      } else if (via.startsWith('nat:')) {
        const place = via.slice(4);
        if (!subnets[place]) return no('ルートの先のNATゲートウェイがありません。');
        if (route(place, dest) !== 'igw' || !state.igw) return no(`NATゲートウェイを置いた${subnetName(place)}から、インターネットへ出られません。`);
        if (!acl(place, 'in', from.ip, test.port) || !acl(place, 'out', dest, test.port) || !acl(place, 'in', dest, HIGH) || !acl(place, 'out', from.ip, HIGH)) return no(`${subnetName(place)}のネットワークACLが、NATゲートウェイの通信を止めました。`);
      }
      if (crossing && !acl(from.subnet, 'in', dest, HIGH)) return no(`返事が、${subnetName(from.subnet)}のネットワークACLで止まりました。`);
      return { ok: true, why: via === 'igw' ? 'インターネットゲートウェイを通って届きました。' : via.startsWith('nat:') ? 'NATゲートウェイを通って届きました。' : PRIVATE[via] ? `${PRIVATE[via]}を通って届きました。` : via === 'endpoint' ? 'VPCエンドポイントを通って、インターネットに出ずに届きました。' : '届きました。' };
    }
  } else if (to) {
    // From outside: through the internet gateway to a public address, or through the VPN from an office's private one.
    const back = route(to.subnet, outside[test.from]);
    if (back && PRIVATE[back]) { /* reached by its private address */ } else {
      if (!state.igw) return no('VPC にインターネットゲートウェイが付いていません。');
      if (!to.publicIp) return no(`${nameOf(test.to)}にパブリックIPアドレスがないので、外からは届きません。`);
      if (back !== 'igw') return no(`${subnetName(to.subnet)}のルートテーブルに、インターネットゲートウェイへの道がないので、返事を返せません。`);
    }
  }
  if (to) {
    if (crossing && !acl(to.subnet, 'in', seen, test.port)) return no(`${subnetName(to.subnet)}のネットワークACLが、入ってくる通信を止めました。`);
    if (!group(to, 'in', seen, from)) return no(`${nameOf(test.to)}のセキュリティグループに、この相手からのポート${test.port}を許すルールがありません。`);
    if (to.listens && !to.listens.includes(test.port)) return no(`${nameOf(test.to)}では、ポート${test.port}で待っているプログラムがありません。`);
    if (crossing && !acl(to.subnet, 'out', seen, HIGH)) return no(`返事が、${subnetName(to.subnet)}のネットワークACLで止まりました。`);
    if (from && crossing && !acl(from.subnet, 'in', dest, HIGH)) return no(`返事が、${subnetName(from.subnet)}のネットワークACLで止まりました。`);
  }
  return { ok: true, why: '届きました。' };
}
export const vpcHolds = (state: VpcState, want: VpcWant) => Object.entries(want).every(([n, wanted]) => trace(state, state.tests[Number(n)]).ok === (wanted === 'ok'));
