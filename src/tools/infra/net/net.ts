// The practice network: devices, the cables between them, and what follows from their configurations. Every change is worked out to its
// end at once (links, VLANs, spanning tree, addresses, routes, OSPF); a packet then really walks from device to device.
import { shortName, vlanList } from './grammar.ts';
import { drop, globals, has, isHostKind, isNetwork, macOf, makeDevice, put, section, sections, value, values, type Counters, type Device, type Lease, type Link, type Section, type Topology } from './device.ts';
import { inNet, inNet6, ip6Text, ipText, isHost, lengthOf, linkLocalOf, macText, network6, networkOf, eui64, parseIp, parseIp6 } from './ip.ts';
import { interfaceName } from './grammar.ts';
import { permitted } from './acl.ts';

// A switch port as it forwards: a physical one, or a bundle of them.
export interface Port {
  dev: Device; name: string; members: string[]; up: boolean; routed: boolean;
  mode: 'access' | 'trunk'; vlan: number; native: number; allowed: number[] | null; speed: number;
}
export type StpRole = 'Root' | 'Desg' | 'Altn' | 'Back';
export interface StpPort { port: Port; role: StpRole; state: 'FWD' | 'BLK' | 'BKN'; cost: number; id: number; edge: boolean; note: string }
export interface StpView { vlan: number; priority: number; mac: string; root: { priority: number; mac: string; cost: number; port: Port | null }; ports: StpPort[] }
export interface L3 {
  dev: Device; name: string; up: boolean; admin: boolean; mac: string;
  ip: number | null; length: number; more: { ip: number; length: number }[]; v6: { ip: bigint; length: number }[]; ll: bigint | null;
  // How its frames leave: into a VLAN of its own switch, or out of a port with or without a tag.
  svi?: number; port?: string; tag?: number;
}
export interface Route { code: string; net: number; length: number; ad: number; metric: number; via: number | null; iface: string; local?: true }
export interface Route6 { code: string; net: bigint; length: number; ad: number; metric: number; via: bigint | null; iface: string }
export interface OspfLink { l3: L3; area: number; cost: number; priority: number; hello: number; dead: number; point: boolean; passive: boolean; dr: number; bdr: number; state: string; neighbors: OspfNeighbor[] }
export interface OspfNeighbor { rid: number; dev: Device; l3: L3; priority: number; state: string; role: string }
export interface OspfView { pid: string; rid: number; links: OspfLink[]; reference: number }
export interface Group { l3: L3; kind: 'standby' | 'vrrp'; id: number; vip: number; priority: number; preempt: boolean; active: L3 | null; standby: L3 | null }
export interface Packet { src: number; dst: number; proto: 'icmp' | 'tcp' | 'udp'; sport: number; dport: number; type?: string; established?: boolean; ttl: number }
export interface Packet6 { src: bigint; dst: bigint; ttl: number }
export interface Result { ok: boolean; why?: 'timeout' | 'unreachable' | 'prohibited' | 'ttl' | 'source'; at?: Device; from?: number; hops: number[]; arped: boolean; last?: Device; packet: Packet }

interface View {
  link: Map<string, { peer: [string, string]; link: Link; up: boolean; speed: number; duplex: string; peerDuplex: string }>;
  ports: Map<string, Port[]>; bundled: Map<string, string>; stp: Map<string, StpView[]>; blocked: Set<string>;
  l3: Map<string, L3[]>; routes: Map<string, Route[]>; routes6: Map<string, Route6[]>; ospf: Map<string, OspfView[]>; ospf6: Map<string, OspfView[]>; groups: Group[];
}
interface Data { devices: Device[]; links: Link[]; clock: number }
const key = (dev: Device | string, port: string) => `${typeof dev === 'string' ? dev : dev.name} ${port}`;
const START = Date.UTC(2027, 0, 18, 0, 0, 0);
const NOTHING = 0xffffffff;

export class Net {
  data: Data;
  private seen: View | null = null;
  // The last state told of in the log, by device and thing.
  private told: Map<string, string> | null = null;
  constructor(data: Data) { this.data = data; }
  static make(topology: Topology): Net {
    const devices = Object.entries(topology.devices).map(([name, spec], i) => makeDevice(name, i + 1, spec));
    const free: Record<string, number> = {};
    const end = (text: string): [string, string] => {
      const [name, ...rest] = text.trim().split(/\s+/);
      const dev = devices.find(d => d.name === name);
      if (!dev) throw new Error(`no device ${name}`);
      const port = isNetwork(dev) ? interfaceName(rest.join(' ')) : dev.ports[free[name] = (free[name] ?? -1) + 1];
      if (!port || !dev.ports.includes(port)) throw new Error(`no port ${text}`);
      return [name, port];
    };
    const links = topology.links.map((text): Link => {
      const [ends, ...marks] = text.split(',').map(part => part.trim()), [a, b] = ends.split(' - ');
      const fault = marks.find(mark => mark === 'cut' || mark === 'crc') as Link['fault'];
      return { a: end(a), b: end(b), ...(fault && { fault }), ...(marks.includes('fiber') && { fiber: true as const }) };
    });
    return new Net({ devices, links, clock: 0 });
  }
  clone(): Net { const copy = new Net(structuredClone(this.data)); copy.told = this.told && new Map(this.told); return copy; }
  device(name: string) { return this.data.devices.find(d => d.name.toLowerCase() === name.toLowerCase()); }
  get now() { return new Date(START + this.data.clock * 1000); }
  get view(): View { return this.seen ??= this.work(); }
  // After a configuration change.
  changed() { this.seen = null; }

  // ---- cables
  private work(): View {
    const view: View = { link: new Map(), ports: new Map(), bundled: new Map(), stp: new Map(), blocked: new Set(), l3: new Map(), routes: new Map(), routes6: new Map(), ospf: new Map(), ospf6: new Map(), groups: [] };
    this.seen = view;
    const { devices } = this.data;
    this.cables(view);
    for (const dev of devices) view.ports.set(dev.name, this.portsOf(dev, view));
    if (this.guards(view)) return this.work();
    this.trees(view);
    for (const dev of devices) view.l3.set(dev.name, this.interfaces(dev, view));
    this.redundancy(view);
    for (const dev of devices) { view.routes.set(dev.name, this.fixed(dev, [])); view.routes6.set(dev.name, this.fixed6(dev, [])); }
    this.ospf(view, false); this.ospf(view, true);
    return view;
  }
  private cables(view: View) {
    const dev = (name: string) => this.device(name)!;
    const wish = (d: Device, port: string) => { const s = section(d, `interface ${port}`); return { shut: has(s, 'shutdown') || Boolean(d.down[port]), speed: Number(value(s, 'speed')) || 0, duplex: value(s, 'duplex') ?? 'auto', max: d.spec.max ?? 1000 }; };
    for (const link of this.data.links) {
      const a = wish(dev(link.a[0]), link.a[1]), b = wish(dev(link.b[0]), link.b[1]);
      const fixed = (x: typeof a) => x.speed > 0 && x.duplex !== 'auto';
      let speed = Math.min(a.speed || a.max, b.speed || b.max), duplexA = 'full', duplexB = 'full', up = !a.shut && !b.shut && link.fault !== 'cut';
      if ((a.speed && b.speed && a.speed !== b.speed) || (a.speed && a.speed > b.max) || (b.speed && b.speed > a.max)) up = false;
      if (a.speed) speed = a.speed; if (b.speed) speed = b.speed;
      if (a.duplex !== 'auto') duplexA = a.duplex; if (b.duplex !== 'auto') duplexB = b.duplex;
      // The side left to negotiate hears nothing from one that is set by hand, and falls back to half duplex.
      if (fixed(a) && !fixed(b) && b.duplex === 'auto') duplexB = speed >= 1000 ? 'full' : 'half';
      if (fixed(b) && !fixed(a) && a.duplex === 'auto') duplexA = speed >= 1000 ? 'full' : 'half';
      if (!fixed(a) && !fixed(b)) { if (a.duplex !== 'auto' && b.duplex === 'auto') duplexB = a.duplex; if (b.duplex !== 'auto' && a.duplex === 'auto') duplexA = b.duplex; }
      view.link.set(key(...link.a), { peer: link.b, link, up, speed, duplex: duplexA, peerDuplex: duplexB });
      view.link.set(key(...link.b), { peer: link.a, link, up, speed, duplex: duplexB, peerDuplex: duplexA });
    }
  }
  lineUp(dev: Device, port: string) { return this.view.link.get(key(dev, port))?.up ?? false; }
  counters(dev: Device, port: string): Counters { return dev.counters[port] ??= { in: 0, out: 0, crc: 0, collisions: 0, late: 0, runts: 0 }; }

  // ---- switch ports, trunks and bundles
  // What LACP or "on" makes of a physical port: its bundle, or why it stays out of it.
  bundle(dev: Device, port: string): { id: number; mode: string; flag: string } | null {
    const group = /^(\d+) mode (\w+)$/.exec(value(section(dev, `interface ${port}`), 'channel-group') ?? '');
    if (!group) return null;
    const id = Number(group[1]), mode = group[2], link = this.view.link.get(key(dev, port));
    if (has(section(dev, `interface Port-channel${id}`), 'shutdown')) return { id, mode, flag: 'D' };
    if (!link?.up) return { id, mode, flag: 'D' };
    const peer = this.device(link.peer[0])!, other = /^(\d+) mode (\w+)$/.exec(value(section(peer, `interface ${link.peer[1]}`), 'channel-group') ?? '')?.[2];
    if (mode === 'on') return { id, mode, flag: 'P' };
    const agree = (mode === 'active' && (other === 'active' || other === 'passive')) || (mode === 'passive' && other === 'active');
    if (!agree) return { id, mode, flag: 's' };
    const own = section(dev, `interface ${port}`), po = section(dev, `interface Port-channel${id}`);
    const same = ['switchport mode', 'switchport access vlan', 'switchport trunk allowed vlan', 'switchport trunk native vlan', 'no switchport'].every(name => has(own, name) === has(po, name) && value(own, name) === value(po, name));
    return { id, mode, flag: same ? 'P' : 's' };
  }
  private portsOf(dev: Device, view: View): Port[] {
    if (dev.spec.kind === 'hub') return dev.ports.map(name => ({ dev, name, members: [name], up: view.link.get(key(dev, name))?.up ?? false, routed: false, mode: 'trunk', vlan: 1, native: -1, allowed: null, speed: 100 }));
    if (!isNetwork(dev)) return [];
    const out: Port[] = [];
    const groups = new Map<number, string[]>();
    const make = (name: string, members: string[], up: boolean): Port => {
      const s = section(dev, `interface ${name}`), routed = dev.spec.kind === 'router' || has(s, 'no switchport');
      const allowed = value(s, 'switchport trunk allowed vlan');
      return { dev, name, members, up, routed, mode: this.trunking(dev, s, members, view) ? 'trunk' : 'access', vlan: Number(value(s, 'switchport access vlan') ?? 1), native: Number(value(s, 'switchport trunk native vlan') ?? 1),
        allowed: allowed === undefined ? null : allowed === 'none' ? [] : vlanList(allowed), speed: members.reduce((sum, m) => sum + (view.link.get(key(dev, m))?.speed ?? 1000), 0) || 1000 };
    };
    for (const name of dev.ports) {
      const bundle = this.bundle(dev, name);
      if (!bundle) { out.push(make(name, [name], view.link.get(key(dev, name))?.up ?? false)); continue; }
      if (bundle.flag === 'P') { groups.set(bundle.id, [...(groups.get(bundle.id) ?? []), name]); view.bundled.set(key(dev, name), `Port-channel${bundle.id}`); }
    }
    for (const s of sections(dev, 'interface Port-channel')) { const id = Number(s.head.slice(22)), members = groups.get(id) ?? []; out.push(make(`Port-channel${id}`, members, members.length > 0)); }
    return out;
  }
  private trunking(dev: Device, s: Section | undefined, members: string[], view: View): boolean {
    const mode = value(s, 'switchport mode') ?? 'dynamic auto';
    if (mode === 'trunk' || mode === 'access') return mode === 'trunk';
    const link = members[0] && view.link.get(key(dev, members[0]));
    const peer = link && this.device(link.peer[0])!;
    if (!peer || peer.spec.kind !== 'switch') return false;
    const other = section(peer, `interface ${link.peer[1]}`), theirs = has(other, 'no switchport') || has(other, 'switchport nonegotiate') ? 'access' : value(other, 'switchport mode') ?? 'dynamic auto';
    if (has(s, 'switchport nonegotiate')) return false;
    return theirs === 'trunk' || theirs === 'dynamic desirable' || (mode === 'dynamic desirable' && theirs === 'dynamic auto');
  }
  vlans(dev: Device): Map<number, string> {
    const out = new Map<number, string>([[1, 'default']]);
    for (const s of sections(dev, 'vlan ')) out.set(Number(s.head.slice(5)), value(s, 'name') ?? `VLAN${s.head.slice(5).padStart(4, '0')}`);
    return new Map([...out].sort((a, b) => a[0] - b[0]));
  }
  carries(port: Port, vlan: number): boolean {
    if (port.routed) return false;
    if (port.dev.spec.kind === 'hub') return true;
    if (!this.vlans(port.dev).has(vlan)) return false;
    return port.mode === 'access' ? port.vlan === vlan || value(section(port.dev, `interface ${port.name}`), 'switchport voice vlan') === String(vlan) : !port.allowed || port.allowed.includes(vlan);
  }
  // The tag a port puts on a VLAN's frames, and the VLAN it puts a tagged (or untagged, 0) frame into.
  private tagOf(port: Port, vlan: number) { return port.dev.spec.kind === 'hub' ? (vlan === 4095 ? 0 : vlan) : port.mode === 'access' ? (port.vlan === vlan ? 0 : vlan) : port.native === vlan ? 0 : vlan; }
  private vlanOf(port: Port, tag: number): number | null {
    if (port.dev.spec.kind === 'hub') return tag || 4095;
    const vlan = tag || (port.mode === 'access' ? port.vlan : port.native);
    return this.carries(port, vlan) ? vlan : null;
  }
  // The other end of a port's cable, as a port of its device.
  peerPort(port: Port): Port | null {
    const link = port.members[0] && this.view.link.get(key(port.dev, port.members[0]));
    if (!link || !port.up) return null;
    const dev = this.device(link.peer[0])!, name = this.view.bundled.get(key(dev, link.peer[1])) ?? link.peer[1];
    return this.view.ports.get(dev.name)?.find(p => p.name === name && p.up) ?? null;
  }

  // ---- spanning tree
  edge(port: Port): boolean {
    const s = section(port.dev, `interface ${port.name}`);
    if (has(s, 'spanning-tree portfast disable')) return false;
    return has(s, 'spanning-tree portfast trunk') || (port.mode === 'access' && (has(s, 'spanning-tree portfast') || has(globals(port.dev), 'spanning-tree portfast default')));
  }
  // Ports that shut themselves down: BPDU guard. True when one just did.
  private guards(view: View): boolean {
    let any = false;
    for (const dev of this.data.devices) {
      if (dev.spec.kind !== 'switch') continue;
      for (const port of view.ports.get(dev.name)!) {
        const s = section(dev, `interface ${port.name}`), peer = port.up && !port.routed ? this.peerPort(port) : null;
        if (peer?.dev.spec.kind !== 'switch' || peer.routed || value(section(peer.dev, `interface ${peer.name}`), 'spanning-tree bpdufilter') === 'enable') continue;
        const guard = value(s, 'spanning-tree bpduguard');
        if (guard === 'enable' || (guard !== 'disable' && this.edge(port) && has(globals(dev), 'spanning-tree portfast bpduguard default'))) {
          for (const name of port.members) dev.down[name] = 'bpduguard';
          this.note(dev, `%SPANTREE-2-BLOCK_BPDUGUARD: Received BPDU on port ${port.name} with BPDU Guard enabled. Disabling port.`);
          this.note(dev, `%PM-4-ERR_DISABLE: bpduguard error detected on ${shortName(port.name)}, putting ${shortName(port.name)} in err-disable state`);
          any = true;
        }
      }
    }
    return any;
  }
  bridgePriority(dev: Device, vlan: number): number {
    for (const line of globals(dev).lines) { const m = /^spanning-tree vlan (\S+) priority (\d+)$/.exec(line.text); if (m && vlanList(m[1])!.includes(vlan)) return Number(m[2]) + vlan; }
    return 32768 + vlan;
  }
  private trees(view: View) {
    const switches = this.data.devices.filter(d => d.spec.kind === 'switch');
    for (const dev of switches) view.stp.set(dev.name, []);
    const all = new Set(switches.flatMap(d => [...this.vlans(d).keys()]));
    const cost = (port: Port, vlan: number) => { const s = section(port.dev, `interface ${port.name}`); return Number(value(s, `spanning-tree vlan ${vlan} cost`) ?? value(s, 'spanning-tree cost') ?? (port.speed >= 10000 ? 2 : port.speed >= 2000 ? 3 : port.speed >= 1000 ? 4 : port.speed >= 100 ? 19 : 100)); };
    const id = (port: Port, vlan: number) => {
      const s = section(port.dev, `interface ${port.name}`), n = port.name.startsWith('Port') ? 2088 + Number(port.name.slice(12)) - 1 : Number(port.name.split('/').at(-1));
      return Number(value(s, `spanning-tree vlan ${vlan} port-priority`) ?? value(s, 'spanning-tree port-priority') ?? 128) * 4096 + n;
    };
    for (const vlan of [...all].sort((a, b) => a - b)) {
      const here = switches.filter(d => this.vlans(d).has(vlan));
      const bid = (d: Device) => `${String(this.bridgePriority(d, vlan)).padStart(6, '0')}${d.base}00`;
      const ports = new Map(here.map(d => [d, view.ports.get(d.name)!.filter(p => p.up && this.carries(p, vlan) && (p.mode === 'trunk' || p.vlan === vlan))]));
      const facing = (p: Port) => { const peer = this.peerPort(p); return peer && peer.dev.spec.kind === 'switch' && !peer.routed && this.vlanOf(peer, this.tagOf(p, vlan)) === vlan ? peer : null; };
      const wrong = (p: Port) => { const peer = this.peerPort(p); return Boolean(peer && peer.dev.spec.kind === 'switch' && p.mode === 'trunk' && peer.mode === 'trunk' && p.native !== peer.native && (vlan === p.native || vlan === peer.native)); };
      const barred = new Set<Port>();
      // Root guard may take a port out, which changes the tree; so again until nothing changes.
      for (let round = 0; round < 8; round++) {
        // Each switch's best way to a root: [root, cost, sender, sender's port, own port].
        type Way = { root: string; cost: number; from: string; far: number; near: number; port: Port | null };
        const best = new Map<Device, Way>(here.map(d => [d, { root: bid(d), cost: 0, from: bid(d), far: 0, near: 0, port: null }]));
        const less = (a: Way, b: Way) => a.root !== b.root ? a.root < b.root : a.cost !== b.cost ? a.cost < b.cost : a.from !== b.from ? a.from < b.from : a.far !== b.far ? a.far < b.far : a.near < b.near;
        for (let step = 0; step <= here.length * 2; step++) for (const d of here) for (const p of ports.get(d)!) {
          const peer = facing(p);
          if (!peer || wrong(p) || barred.has(p) || barred.has(peer)) continue;
          const theirs = best.get(peer.dev)!;
          if (theirs.port && this.peerPort(theirs.port) === p) continue;
          const way = { root: theirs.root, cost: theirs.cost + cost(p, vlan), from: bid(peer.dev), far: id(peer, vlan), near: id(p, vlan), port: p };
          if (less(way, best.get(d)!)) best.set(d, way);
        }
        let again = false;
        for (const d of here) {
          const mine = best.get(d)!;
          const list = ports.get(d)!.map((p): StpPort => {
            const base = { port: p, cost: cost(p, vlan), id: id(p, vlan), edge: this.edge(p), note: '' };
            if (wrong(p)) return { ...base, role: 'Desg', state: 'BKN', note: '*PVID_Inc' };
            if (barred.has(p)) return { ...base, role: 'Desg', state: 'BKN', note: '*ROOT_Inc' };
            const peer = facing(p);
            if (mine.port === p) return { ...base, role: 'Root', state: 'FWD', edge: false };
            if (!peer) return { ...base, role: 'Desg', state: 'FWD' };
            const theirs = best.get(peer.dev)!;
            if (barred.has(peer)) return { ...base, role: 'Desg', state: 'FWD', edge: false };
            // The end nearer to the root serves the cable.
            const wins = less({ ...mine, from: bid(d), far: id(p, vlan), near: 0, port: null }, { ...theirs, from: bid(peer.dev), far: id(peer, vlan), near: 0, port: null });
            return { ...base, role: wins ? 'Desg' : peer.dev === d ? 'Back' : 'Altn', state: wins ? 'FWD' : 'BLK', edge: false };
          });
          for (const entry of list) if (value(section(d, `interface ${entry.port.name}`), 'spanning-tree guard') === 'root' && (entry.role === 'Root' || entry.role === 'Altn')) { barred.add(entry.port); again = true; }
          const views = view.stp.get(d.name)!;
          const at = views.findIndex(v => v.vlan === vlan);
          const rootDev = here.find(x => bid(x) === mine.root)!;
          const result: StpView = { vlan, priority: this.bridgePriority(d, vlan), mac: `${d.base}00`, root: { priority: this.bridgePriority(rootDev, vlan), mac: `${rootDev.base}00`, cost: mine.cost, port: mine.port }, ports: list.sort((a, b) => a.id - b.id) };
          if (at >= 0) views[at] = result; else views.push(result);
        }
        if (!again) break;
      }
      for (const d of here) for (const p of view.stp.get(d.name)!.find(v => v.vlan === vlan)!.ports) if (p.state !== 'FWD') view.blocked.add(`${key(d, p.port.name)} ${vlan}`);
    }
  }
  forwards(port: Port, vlan: number) { return port.up && this.carries(port, vlan) && !this.view.blocked.has(`${key(port.dev, port.name)} ${vlan}`); }

  // ---- addresses
  private interfaces(dev: Device, view: View): L3[] {
    if (dev.spec.kind === 'hub') return [];
    if (isHostKind(dev)) {
      const lease = dev.got.eth0, mac = macOf(dev, 'eth0');
      const [ip, length] = dev.spec.ip && dev.spec.ip !== 'dhcp' ? dev.spec.ip.split('/') : lease ? [ipText(lease.ip), String(lease.length)] : [undefined, '0'];
      const ip6 = dev.spec.ip6?.split('/');
      const up = view.link.get(key(dev, 'eth0'))?.up ?? false;
      const v6 = ip6 ? [{ ip: parseIp6(ip6[0])!, length: Number(ip6[1]) }] : [];
      return [{ dev, name: 'eth0', up, admin: true, mac, ip: ip ? parseIp(ip) : null, length: Number(length), more: [], v6, ll: linkLocalOf(mac), port: 'eth0' }];
    }
    const out: L3[] = [];
    for (const s of dev.run) {
      if (!s.head.startsWith('interface ')) continue;
      const name = s.head.slice(10), kind = /^[A-Za-z-]+/.exec(name)![0], parent = name.replace(/\..*$/, ''), sub = name.includes('.');
      const port = view.ports.get(dev.name)!.find(p => p.name === parent), admin = !has(s, 'shutdown') && !(sub && has(section(dev, `interface ${parent}`), 'shutdown'));
      let up = false, svi: number | undefined, tag = 0;
      if (kind === 'Loopback') up = admin;
      else if (kind === 'Vlan') { svi = Number(name.slice(4)); up = admin && this.vlans(dev).has(svi) && view.ports.get(dev.name)!.some(p => this.forwards(p, svi!)); }
      else {
        if (!port?.routed) continue;
        const vlan = /^dot1Q (\d+)( native)?$/.exec(value(s, 'encapsulation') ?? '');
        if (sub && !vlan) continue;
        tag = vlan && !vlan[2] ? Number(vlan[1]) : 0;
        up = admin && port.up;
      }
      const mac = kind === 'Vlan' || !sub ? macOf(dev, name) : macOf(dev, parent);
      const address = (text: string | undefined) => { const [a, b] = (text ?? '').split(' '), ip = parseIp(a ?? ''), mask = parseIp(b ?? ''); return ip === null || mask === null ? null : { ip, length: lengthOf(mask)! }; };
      const lease = value(s, 'ip address') === 'dhcp' ? dev.got[name] : undefined;
      const main = lease ? { ip: lease.ip, length: lease.length } : address(value(s, 'ip address'));
      const own = linkLocalOf(mac), six = values(s, 'ipv6 address'), local = six.find(text => text.endsWith(' link-local'));
      const v6 = six.filter(text => text !== local && text !== 'autoconfig').map(text => { const [prefix, form] = text.split(' '), [ip, length] = prefix.split('/'); const base = parseIp6(ip)!; return { ip: form === 'eui-64' ? network6(base, 64) | eui64(mac) : base, length: Number(length) }; });
      out.push({ dev, name, up, admin, mac, ip: main?.ip ?? null, length: main?.length ?? 0, more: values(s, 'ip address').filter(text => text.endsWith(' secondary')).flatMap(text => address(text) ?? []),
        v6, ll: six.length || has(s, 'ipv6 enable') ? (local ? parseIp6(local.split(' ')[0]) : own) : null, ...(svi !== undefined ? { svi } : kind === 'Loopback' ? {} : { port: parent, tag }) });
    }
    return out;
  }
  l3(dev: Device, name?: string) { const list = this.view.l3.get(dev.name) ?? []; return name ? list.filter(i => i.name === name) : list; }
  owns(dev: Device, ip: number): L3 | undefined { return this.l3(dev).find(i => i.up && (i.ip === ip || i.more.some(m => m.ip === ip))) ?? this.view.groups.find(g => g.active?.dev === dev && g.vip === ip)?.active ?? undefined; }

  // ---- one broadcast domain
  // Everything that hears a broadcast from this interface, each with the switches on the way: [switch, VLAN, port in, port out].
  segment(from: L3): Map<L3, { sw: Device; vlan: number; in: Port | null; out: Port | null }[]> {
    interface Step { sw: Device; vlan: number; in: Port | null; before: Step | null; out: Port | null }
    const found = new Map<L3, { sw: Device; vlan: number; in: Port | null; out: Port | null }[]>();
    const seen = new Set<string>(), queue: Step[] = [];
    const path = (step: Step | null, out: Port | null) => { const list = []; for (let at = step, exit = out; at; exit = at.before?.out ?? null, at = at.before) list.unshift({ sw: at.sw, vlan: at.vlan, in: at.in, out: exit }); return list; };
    const arrive = (dev: Device, name: string, tag: number, before: Step | null, left: Port | null) => {
      const logical = this.view.bundled.get(key(dev, name)) ?? name;
      const port = this.view.ports.get(dev.name)?.find(p => p.name === logical);
      if (port && !port.routed) {
        const vlan = this.vlanOf(port, tag);
        if (vlan === null || !port.up || (dev.spec.kind === 'switch' && !this.forwards(port, vlan)) || seen.has(`${dev.name} ${vlan}`)) return;
        seen.add(`${dev.name} ${vlan}`);
        queue.push({ sw: dev, vlan, in: port, before: before && { ...before, out: left }, out: null });
        return;
      }
      for (const l3 of this.l3(dev)) if (l3 !== from && l3.up && l3.port === logical && (dev.spec.kind === 'phone' ? this.voice(dev, this.view.link.get(key(dev, 'eth0'))!.peer) : l3.tag ?? 0) === tag && !found.has(l3)) found.set(l3, path(before, left));
    };
    const leave = (port: Port, tag: number, before: Step | null) => { const link = port.members[0] && this.view.link.get(key(port.dev, port.members[0])); if (link && link.up) arrive(this.device(link.peer[0])!, link.peer[1], tag, before, port); };
    if (!from.up) return found;
    if (from.svi !== undefined) { seen.add(`${from.dev.name} ${from.svi}`); queue.push({ sw: from.dev, vlan: from.svi, in: null, before: null, out: null }); }
    else if (from.port === 'eth0') { const link = this.view.link.get(key(from.dev, 'eth0')); if (link?.up) arrive(this.device(link.peer[0])!, link.peer[1], this.voice(from.dev, link.peer), null, null); }
    else if (from.port) { const port = this.view.ports.get(from.dev.name)!.find(p => p.name === from.port)!; leave(port, from.tag ?? 0, null); }
    for (let step = queue.shift(); step; step = queue.shift()) {
      for (const l3 of this.l3(step.sw)) if (l3 !== from && l3.svi === step.vlan && l3.up && !found.has(l3)) found.set(l3, path(step, null));
      for (const port of this.view.ports.get(step.sw.name)!) if (port !== step.in && (step.sw.spec.kind === 'hub' ? port.up : this.forwards(port, step.vlan))) leave(port, this.tagOf(port, step.vlan), step);
    }
    return found;
  }
  // An IP phone tags its frames with the voice VLAN the switch tells it.
  private voice(dev: Device, peer: [string, string]) { return dev.spec.kind === 'phone' ? Number(value(section(this.device(peer[0])!, `interface ${peer[1]}`), 'switchport voice vlan') ?? 0) : 0; }

  // A frame from one interface to another along the switches between them: they learn both addresses. False when a switch drops it.
  private carry(from: L3, to: L3, what: 'data' | 'arp' = 'data'): boolean {
    const path = this.segment(from).get(to);
    if (!path) return false;
    for (const hop of path) {
      if (hop.in && hop.sw.spec.kind === 'switch') {
        if (!this.secure(hop.sw, hop.in, hop.vlan, from.mac)) return false;
        if (what === 'arp' && !this.inspected(hop.sw, hop.in, hop.vlan, from)) return false;
        this.learn(hop.sw, hop.vlan, from.mac, hop.in.name);
      }
    }
    const count = (dev: Device, name: string | undefined, way: 'in' | 'out') => { if (name && isNetwork(dev)) { const link = this.view.link.get(key(dev, name)), c = this.counters(dev, name); c[way]++; if (way === 'in' && link?.link.fault === 'crc') c.crc++; if (link && link.duplex !== link.peerDuplex) { if (link.duplex === 'half') { c.collisions++; c.late++; } else { c.crc++; c.runts++; } } } };
    count(from.dev, from.port, 'out');
    for (const hop of path) { count(hop.sw, hop.in?.members[0], 'in'); count(hop.sw, hop.out?.members[0], 'out'); }
    count(to.dev, to.port, 'in');
    return true;
  }
  private learn(sw: Device, vlan: number, mac: string, port: string) {
    if (sw.portSecurity[port] && has(section(sw, `interface ${port}`), 'switchport port-security')) return;
    const old = sw.macs.find(entry => entry.mac === mac && entry.vlan === vlan);
    if (old) old.port = port; else sw.macs.push({ vlan, mac, port });
  }
  // Port security: whether the address may use the port.
  private secure(sw: Device, port: Port, vlan: number, mac: string): boolean {
    const s = section(sw, `interface ${port.name}`);
    if (!has(s, 'switchport port-security')) return true;
    const state = sw.portSecurity[port.name] ??= { macs: [], violations: 0 };
    const fixed = this.fixedMacs(s), most = Number(value(s, 'switchport port-security maximum') ?? 1);
    if (fixed.includes(mac) || state.macs.some(entry => entry.mac === mac)) { state.last = mac; return true; }
    if (fixed.length + state.macs.length < most) {
      state.last = mac;
      if (has(s, 'switchport port-security mac-address sticky')) put(s!, { key: `switchport port-security mac-address sticky ${macText(mac)}`, text: `switchport port-security mac-address sticky ${macText(mac)}`, rank: 34.5 });
      else state.macs.push({ mac, vlan });
      return true;
    }
    const how = value(s, 'switchport port-security violation') ?? 'shutdown';
    if (how === 'protect') return false;
    state.violations++; state.last = mac;
    this.note(sw, `%PORT_SECURITY-2-PSECURE_VIOLATION: Security violation occurred, caused by MAC address ${macText(mac)} on port ${port.name}.`);
    if (how === 'shutdown') {
      sw.down[port.name] = 'psecure-violation'; state.macs = [];
      this.note(sw, `%PM-4-ERR_DISABLE: psecure-violation error detected on ${shortName(port.name)}, putting ${shortName(port.name)} in err-disable state`);
      this.changed();
    }
    return false;
  }
  fixedMacs(s: Section | undefined) { return values(s, 'switchport port-security mac-address').filter(text => text !== 'sticky').map(text => text.replace('sticky ', '').replace(/\./g, '')); }
  // Dynamic ARP inspection: the sender's addresses must be a known pair.
  private inspected(sw: Device, port: Port, vlan: number, from: L3): boolean {
    if (!this.watched(sw, 'ip arp inspection vlan', vlan) || has(section(sw, `interface ${port.name}`), 'ip arp inspection trust')) return true;
    if (sw.snoop.some(entry => entry.mac === from.mac && entry.ip === from.ip && entry.vlan === vlan)) return true;
    sw.arpDrops[vlan] = (sw.arpDrops[vlan] ?? 0) + 1;
    this.note(sw, `%SW_DAI-4-DHCP_SNOOPING_DENY: 1 Invalid ARPs (Req) on ${shortName(port.name)}, vlan ${vlan}.([${macText(from.mac)}/${ipText(from.ip ?? 0)}/0000.0000.0000/0.0.0.0/${this.time(false)}])`);
    return false;
  }
  watched(sw: Device, start: string, vlan: number) { return values(globals(sw), start).some(text => vlanList(text)?.includes(vlan)); }

  // Who answers ARP for an address on this interface's segment, both ways across the switches.
  resolve(from: L3, ip: number): { to: L3; mac: string; fresh: boolean } | null {
    const known = from.dev.arp.some(entry => entry.ip === ip && entry.iface === from.name);
    let to: L3 | undefined, mac = '';
    const near = this.segment(from);
    for (const l3 of near.keys()) if (l3.ip === ip || l3.more.some(m => m.ip === ip)) { to = l3; mac = l3.mac; break; }
    if (!to) { const group = this.view.groups.find(g => g.vip === ip && g.active && near.has(g.active)); if (group) { to = group.active!; mac = this.virtualMac(group); } }
    // A router answers for the addresses it translates to, when they belong to this segment.
    if (!to) for (const l3 of near.keys()) if (isNetwork(l3.dev) && l3.ip !== null && inNet(ip, l3.ip, l3.length) && this.natOwns(l3.dev, ip)) { to = l3; mac = l3.mac; break; }
    // Proxy ARP: a router on the segment that knows a way elsewhere answers in the owner's place.
    if (!to) for (const l3 of near.keys()) if (isNetwork(l3.dev) && this.routing(l3.dev) && l3.ip !== null && !has(section(l3.dev, `interface ${l3.name}`), 'no ip proxy-arp')) { const route = this.lookup(l3.dev, ip); if (route && route.iface !== l3.name) { to = l3; mac = l3.mac; break; } }
    if (!to || !this.carry(from, to, 'arp') || !this.carry(to, from, 'arp')) return null;
    this.remember(from.dev, ip, mac, from.name);
    if (from.ip !== null) this.remember(to.dev, from.ip, from.mac, to.name);
    return { to, mac, fresh: !known };
  }
  virtualMac(group: Group) { return group.kind === 'vrrp' ? `00005e0001${group.id.toString(16).padStart(2, '0')}` : value(section(group.l3.dev, `interface ${group.l3.name}`), 'standby version') === '2' ? `00000c9ff${group.id.toString(16).padStart(3, '0')}` : `00000c07ac${group.id.toString(16).padStart(2, '0')}`; }
  private remember(dev: Device, ip: number, mac: string, iface: string) { const old = dev.arp.find(entry => entry.ip === ip && entry.iface === iface); if (old) old.mac = mac; else dev.arp.push({ ip, mac, iface, at: this.data.clock }); }

  // ---- routes
  routing(dev: Device) { return dev.spec.kind === 'router' ? !has(globals(dev), 'no ip routing') : has(globals(dev), 'ip routing'); }
  // Connected, local and static routes, with what other protocols found (`more`).
  private fixed(dev: Device, more: Route[]): Route[] {
    const out: Route[] = [];
    let added = false;
    const add = (route: Route) => {
      const same = out.filter(r => r.net === route.net && r.length === route.length && !r.local === !route.local);
      if (same.some(r => r.ad < route.ad || (r.ad === route.ad && (r.metric < route.metric || (r.via === route.via && r.iface === route.iface))))) return;
      for (const r of same) if (r.ad > route.ad || (r.ad === route.ad && r.metric > route.metric)) out.splice(out.indexOf(r), 1);
      out.push(route); added = true;
    };
    for (const i of this.l3(dev)) if (i.up && i.ip !== null) for (const a of [{ ip: i.ip, length: i.length }, ...i.more]) {
      add({ code: 'C', net: networkOf(a.ip, a.length), length: a.length, ad: 0, metric: 0, via: null, iface: i.name });
      if (a.length < 32 && isNetwork(dev)) out.push({ code: 'L', net: a.ip, length: 32, ad: 0, metric: 0, via: null, iface: i.name, local: true });
    }
    if (isHostKind(dev)) {
      const gateway = dev.spec.gateway ? parseIp(dev.spec.gateway) : dev.got.eth0?.gateway;
      if (gateway && this.l3(dev)[0]?.up) add({ code: 'S', net: 0, length: 0, ad: 1, metric: 0, via: gateway, iface: 'eth0' });
      return out;
    }
    for (const route of more) add(route);
    const statics = values(globals(dev), 'ip route').map(text => {
      const [net, mask, ...rest] = text.split(' ');
      const iface = /^[A-Z]/.test(rest[0]) ? rest.shift()! : null, via = parseIp(rest[0] ?? '');
      if (via !== null) rest.shift();
      return { net: parseIp(net)!, length: lengthOf(parseIp(mask)!)!, iface, via, ad: /^\d+$/.test(rest[0] ?? '') ? Number(rest[0]) : 1 };
    });
    // A DHCP server's gateway becomes a default route of distance 254.
    for (const [name, lease] of Object.entries(dev.got)) if (lease.gateway && this.l3(dev, name)[0]?.up) statics.push({ net: 0, length: 0, iface: null, via: lease.gateway, ad: 254 });
    // A next hop may itself be reached through another static route, so until nothing is added.
    for (let round = 0; round < 6; round++) {
      added = false;
      for (const s of statics) {
        if (s.iface) { if (this.l3(dev, s.iface)[0]?.up) add({ code: 'S', net: s.net, length: s.length, ad: s.ad, metric: 0, via: s.via, iface: s.iface }); continue; }
        const way = longest(out.filter(r => r.length > 0 && !(r.net === s.net && r.length === s.length && r.code === 'S')), r => inNet(s.via!, r.net, r.length));
        if (way && !way.local) add({ code: 'S', net: s.net, length: s.length, ad: s.ad, metric: 0, via: s.via, iface: '' });
      }
      if (!added) break;
    }
    return out;
  }
  private fixed6(dev: Device, more: Route6[]): Route6[] {
    const out: Route6[] = [];
    const add = (route: Route6) => {
      const same = out.filter(r => r.net === route.net && r.length === route.length && r.code !== 'L');
      if (same.some(r => r.ad < route.ad || (r.ad === route.ad && (r.metric < route.metric || (r.via === route.via && r.iface === route.iface))))) return;
      for (const r of same) if (r.ad > route.ad || (r.ad === route.ad && r.metric > route.metric)) out.splice(out.indexOf(r), 1);
      out.push(route);
    };
    for (const i of this.l3(dev)) if (i.up) for (const a of i.v6) {
      add({ code: 'C', net: network6(a.ip, a.length), length: a.length, ad: 0, metric: 0, via: null, iface: i.name });
      if (isNetwork(dev) && a.length < 128) out.push({ code: 'L', net: a.ip, length: 128, ad: 0, metric: 0, via: null, iface: i.name });
    }
    if (isHostKind(dev)) { const gateway = dev.spec.gateway6 && parseIp6(dev.spec.gateway6); if (gateway && this.l3(dev)[0]?.up) add({ code: 'S', net: 0n, length: 0, ad: 1, metric: 0, via: gateway, iface: 'eth0' }); return out; }
    for (const route of more) add(route);
    for (let round = 0; round < 4; round++) for (const text of values(globals(dev), 'ipv6 route')) {
      const [prefix, ...rest] = text.split(' '), [ip, length] = prefix.split('/');
      const iface = /^[A-Z][a-z]/.test(rest[0]) ? rest.shift()! : null, via = parseIp6(rest[0] ?? '');
      if (via !== null && !/^\d+$/.test(rest[0])) rest.shift();
      const next = via !== null && rest.length < 2 && !/^\d+$/.test(text.split(' ').at(-1)!.length > 3 ? 'x' : text.split(' ').at(-1)!) ? via : via;
      const ad = /^\d+$/.test(rest[0] ?? '') ? Number(rest[0]) : 1;
      const route = { code: 'S', net: parseIp6(ip)!, length: Number(length), ad, metric: 0, via: text.includes(':', prefix.length) ? next : null, iface: iface ?? '' };
      if (iface) { if (this.l3(dev, iface)[0]?.up) add(route); } else if (longest(out.filter(r => r.length > 0 && !(r.net === route.net && r.length === route.length)), r => inNet6(via!, r.net, r.length))) add(route);
    }
    return out;
  }
  // The most specific route; a next hop without an interface is looked up again.
  lookup(dev: Device, ip: number): { route: Route; iface: string; via: number | null } | null {
    const routes = this.view.routes.get(dev.name)!;
    let target = ip, first: Route | null = null, via: number | null = null;
    for (let round = 0; round < 8; round++) {
      const route = longest(routes, r => inNet(target, r.net, r.length) && !(round > 0 && r.length === 0));
      if (!route) return null;
      first ??= route;
      if (route.via !== null) via = route.via;
      if (route.iface) return { route: first, iface: route.iface, via };
      target = route.via!;
    }
    return null;
  }
  lookup6(dev: Device, ip: bigint): { route: Route6; iface: string; via: bigint | null } | null {
    const routes = this.view.routes6.get(dev.name)!;
    let target = ip, first: Route6 | null = null, via: bigint | null = null;
    for (let round = 0; round < 8; round++) {
      const route = longest(routes, r => inNet6(target, r.net, r.length) && !(round > 0 && r.length === 0));
      if (!route) return null;
      first ??= route;
      if (route.via !== null) via = route.via;
      if (route.iface) return { route: first, iface: route.iface, via };
      target = route.via!;
    }
    return null;
  }

  // ---- OSPF, for IPv4 and (six) for IPv6
  private ospf(view: View, six: boolean) {
    const views = six ? view.ospf6 : view.ospf, head = six ? 'ipv6 router ospf ' : 'router ospf ', pre = six ? 'ipv6' : 'ip';
    const routers = this.data.devices.filter(isNetwork);
    for (const dev of routers) {
      const list: OspfView[] = [];
      for (const s of sections(dev, head)) {
        const pid = s.head.slice(head.length), slot = `${six ? 'v6-' : ''}${pid}`;
        if (!this.routing(dev) || (six && !has(globals(dev), 'ipv6 unicast-routing'))) continue;
        const set = value(s, 'router-id'), ups = this.l3(dev).filter(i => i.up && i.ip !== null);
        const loops = ups.filter(i => i.name.startsWith('Loopback'));
        // Chosen once: a set one, else the highest loopback, else the highest address. It stays until the process starts again.
        const rid = dev.rid[slot] ??= set ? parseIp(set)! : Math.max(0, ...(loops.length ? loops : ups).map(i => i.ip!));
        if (!rid) { delete dev.rid[slot]; continue; }
        const reference = Number(value(s, 'auto-cost reference-bandwidth') ?? 100);
        const links: OspfLink[] = [];
        for (const l3 of this.l3(dev)) {
          const c = section(dev, `interface ${l3.name}`), direct = new RegExp(`^${pid} area (\\S+)$`).exec(value(c, `${pre} ospf`) ?? '');
          let area = direct ? Number(direct[1]) : null;
          if (area === null && !six && l3.ip !== null) for (const text of values(s, 'network')) { const [net, wild, , a] = text.split(' '); if (((l3.ip ^ parseIp(net)!) & ~parseIp(wild)!) === 0) { area = Number(a); break; } }
          if (area === null || !l3.up || (six ? l3.ll === null : l3.ip === null)) continue;
          const port = view.ports.get(dev.name)!.find(p => p.name === l3.port), bandwidth = Number(value(c, 'bandwidth') ?? (l3.name.startsWith('Loop') ? 8000000 : (port?.speed ?? 1000) * 1000)) / 1000;
          const loop = l3.name.startsWith('Loopback');
          const hello = Number(value(c, `${pre} ospf hello-interval`) ?? 10);
          links.push({ l3, area, cost: Number(value(c, `${pre} ospf cost`) ?? (loop ? 1 : Math.max(1, Math.floor(reference / bandwidth)))), priority: Number(value(c, `${pre} ospf priority`) ?? 1), hello, dead: Number(value(c, `${pre} ospf dead-interval`) ?? hello * 4),
            point: value(c, `${pre} ospf network`) === 'point-to-point', passive: loop || has(s, `passive-interface ${l3.name}`) || (has(s, 'passive-interface default') && !has(s, `no passive-interface ${l3.name}`)), dr: 0, bdr: 0, state: loop ? 'LOOP' : 'DR', neighbors: [] });
        }
        list.push({ pid, rid, links, reference });
      }
      views.set(dev.name, list);
    }
    const everyone = routers.flatMap(dev => views.get(dev.name)!.flatMap(v => v.links.map(link => ({ dev, v, link }))));
    const mates = (a: typeof everyone[number]) => {
      if (a.link.passive) return [];
      const near = this.segment(a.link.l3);
      return everyone.filter(b => b !== a && !b.link.passive && near.has(b.link.l3) && b.link.area === a.link.area && b.link.hello === a.link.hello && b.link.dead === a.link.dead && a.v.rid !== b.v.rid
        && (six || (a.link.l3.length === b.link.l3.length && inNet(a.link.l3.ip!, b.link.l3.ip!, a.link.l3.length))));
    };
    const mateOf = new Map(everyone.map(a => [a, mates(a)]));
    // The designated router of each segment: whoever holds the place keeps it, otherwise the highest priority, then router ID. A neighbour
    // whose own type is point-to-point counts in the election without knowing it (RFC 2328 9.4: it never says that it holds a place, so
    // the best one is backup and designated router at once); then nobody describes the segment, and nothing is reached across it.
    const lost = new Set<OspfLink>();
    for (const a of everyone) {
      const { link, dev, v } = a, slot = `${six ? 'v6-' : ''}${link.l3.name}`;
      if (link.point) { link.state = 'P2P'; delete dev.dr[slot]; continue; }
      if (link.state === 'LOOP') continue;
      const all = [a, ...mateOf.get(a)!], able = all.filter(b => b.link.priority > 0);
      const rank = (x: typeof a, y: typeof a) => y.link.priority - x.link.priority || y.v.rid - x.v.rid;
      const held = (which: 'dr' | 'bdr') => { const known = new Set(all.flatMap(b => b.dev.dr[`${six ? 'v6-' : ''}${b.link.l3.name}`]?.[which] ?? [])); return able.filter(b => !b.link.point && known.has(b.v.rid) && b.dev.dr[`${six ? 'v6-' : ''}${b.link.l3.name}`]?.[which] === b.v.rid).sort(rank)[0]; };
      let dr: typeof a | undefined = held('dr'), bdr: typeof a | undefined = held('bdr');
      if (bdr === dr) bdr = undefined;
      if (!dr) { dr = bdr ?? [...able].sort(rank)[0]; if (dr === bdr) bdr = undefined; }
      if (dr?.link.point) { bdr ??= dr; lost.add(link); }
      if (!bdr) bdr = able.filter(b => b !== dr).sort(rank)[0];
      link.dr = dr?.v.rid ?? 0; link.bdr = bdr?.v.rid ?? 0;
      link.state = link.dr === v.rid ? 'DR' : link.bdr === v.rid ? 'BDR' : 'DROTH';
    }
    for (const dev of routers) for (const slot of Object.keys(dev.dr)) if (slot.startsWith('v6-') === six) delete dev.dr[slot];
    for (const { dev, link } of everyone) if (link.dr) dev.dr[`${six ? 'v6-' : ''}${link.l3.name}`] = { dr: link.dr, bdr: link.bdr };
    for (const a of everyone) a.link.neighbors = mateOf.get(a)!.map(b => {
      const role = a.link.point ? '-' : b.v.rid === a.link.dr ? 'DR' : b.v.rid === a.link.bdr ? 'BDR' : 'DROTHER';
      const mtu = (x: typeof a) => value(section(x.dev, `interface ${x.link.l3.name}`), 'ip mtu') ?? '1500';
      // A point-to-point end wants to be adjacent, but a broadcast one only with its designated routers: then it waits for an answer.
      const deaf = a.link.point && !b.link.point && b.link.state === 'DROTH' && b.link.dr !== a.v.rid && b.link.bdr !== a.v.rid;
      const state = mtu(a) !== mtu(b) || deaf ? 'EXSTART' : a.link.point || a.link.state === 'DR' || a.link.state === 'BDR' || role === 'DR' || role === 'BDR' ? 'FULL' : '2WAY';
      return { rid: b.v.rid, dev: b.dev, l3: b.link.l3, priority: a.link.point ? 0 : b.link.priority, state, role };
    });
    // Shortest paths. A way counts when the other router tells of one back: over the same segment, or for point-to-point links over any
    // link of that type between the two (RFC 2328 16.1).
    for (const dev of routers) for (const v of views.get(dev.name)!) {
      const distance = new Map<OspfView, { cost: number; hops: { iface: L3; next: L3 | null }[] }>([[v, { cost: 0, hops: [] }]]);
      const waiting = new Set<OspfView>([v]);
      const byRid = (rid: number, d: Device) => views.get(d.name)!.find(x => x.rid === rid)!;
      while (waiting.size) {
        const at = [...waiting].sort((x, y) => distance.get(x)!.cost - distance.get(y)!.cost)[0];
        waiting.delete(at);
        for (const link of at.links) for (const n of link.neighbors) {
          const next = byRid(n.rid, n.dev), back = next.links.find(l => l.l3 === n.l3)!;
          if (!(link.point ? next.links.some(l => l.point && l.neighbors.some(m => m.rid === at.rid && m.state === 'FULL')) : !back.point) || n.state === 'EXSTART' || (!link.point && (!link.dr || lost.has(link)))) continue;
          const cost = distance.get(at)!.cost + link.cost, hops = at === v ? [{ iface: link.l3, next: n.l3 }] : distance.get(at)!.hops;
          const old = distance.get(next);
          if (!old || cost < old.cost) { distance.set(next, { cost, hops: [...hops] }); waiting.add(next); }
          else if (cost === old.cost) for (const hop of hops) if (!old.hops.some(h => h.iface === hop.iface && h.next === hop.next)) old.hops.push(hop);
        }
      }
      const found: { net: bigint; length: number; metric: number; hops: { iface: L3; next: L3 | null }[]; code: string }[] = [];
      const offer = (net: bigint, length: number, metric: number, hops: { iface: L3; next: L3 | null }[], code: string) => {
        const old = found.find(r => r.net === net && r.length === length);
        if (!old) found.push({ net, length, metric, hops: [...hops], code });
        else if (metric < old.metric) Object.assign(old, { metric, hops: [...hops], code });
        else if (metric === old.metric) for (const hop of hops) if (!old.hops.some(h => h.iface === hop.iface && h.next === hop.next)) old.hops.push(hop);
      };
      const gates: { cost: number; hops: { iface: L3; next: L3 | null }[] }[] = [];
      for (const [other, way] of distance) {
        if (other === v) continue;
        for (const link of other.links) {
          if (lost.has(link)) continue;
          const loop = link.state === 'LOOP';
          if (six) for (const a of link.l3.v6) offer(loop ? a.ip : network6(a.ip, a.length), loop ? 128 : a.length, way.cost + link.cost - (loop ? link.cost : 0), way.hops, 'O');
          else offer(BigInt(loop ? link.l3.ip! : networkOf(link.l3.ip!, link.l3.length)), loop ? 32 : link.l3.length, way.cost + link.cost, way.hops, 'O');
        }
        const owner = this.data.devices.find(d => views.get(d.name)?.includes(other))!, s = section(owner, `${head}${other.pid}`), origin = value(s, 'default-information originate') ?? (has(s, 'default-information originate') ? '' : undefined);
        if (origin !== undefined && (origin.startsWith('always') || (six ? view.routes6.get(owner.name)!.some(r => r.length === 0) : view.routes.get(owner.name)!.some(r => r.length === 0 && r.code === 'S')))) gates.push(way);
      }
      // Default routes of the same metric: the nearest router that offers one (RFC 2328 16.4). Who always offers one itself takes nobody's
      // (IOS, debug ip ospf spf external: "We originate default always. Don't install default from others").
      if (!value(section(dev, `${head}${v.pid}`), 'default-information originate')?.startsWith('always')) for (const way of gates) if (way.cost === Math.min(...gates.map(g => g.cost))) offer(0n, 0, 1, way.hops, 'O*E2');
      if (six) view.routes6.set(dev.name, this.fixed6(dev, found.flatMap(r => r.hops.map(hop => ({ code: r.code === 'O*E2' ? 'OE2' : r.code, net: r.net, length: r.length, ad: 110, metric: r.metric, via: hop.next!.ll, iface: hop.iface.name })))));
      else view.routes.set(dev.name, this.fixed(dev, found.flatMap(r => r.hops.map(hop => ({ code: r.code, net: Number(r.net), length: r.length, ad: Number(value(section(dev, `${head}${v.pid}`), 'distance') ?? 110), metric: r.metric, via: hop.next!.ip, iface: hop.iface.name })))));
    }
  }

  // ---- HSRP and VRRP
  private redundancy(view: View) {
    const all: Group[] = [];
    for (const dev of this.data.devices.filter(isNetwork)) for (const l3 of this.l3(dev)) {
      const s = section(dev, `interface ${l3.name}`);
      for (const kind of ['standby', 'vrrp'] as const) for (const line of s?.lines ?? []) {
        const m = new RegExp(`^${kind} (\\d+) ip (\\S+)`).exec(line.text);
        if (!m) continue;
        const id = Number(m[1]);
        let priority = Number(value(s, `${kind} ${id} priority`) ?? 100);
        for (const text of values(s, `${kind} ${id} track`)) {
          const [object, , down] = text.split(' '), watch = /^interface (\S+) line-protocol$/.exec(sections(dev, `track ${object} `)[0]?.head.replace(/^track \d+ /, '') ?? '')?.[1];
          if (watch && !(this.l3(dev, watch)[0]?.up ?? this.lineUp(dev, watch))) priority -= Number(down ?? 10);
        }
        all.push({ l3, kind, id, vip: parseIp(m[2])!, priority, preempt: kind === 'vrrp' ? !has(s, `no vrrp ${id} preempt`) : has(s, `standby ${id} preempt`), active: null, standby: null });
      }
    }
    for (const group of all) {
      if (!group.l3.up || group.l3.ip === null) continue;
      const near = this.segment(group.l3), mates = [group, ...all.filter(g => g !== group && g.kind === group.kind && g.id === group.id && near.has(g.l3) && g.l3.ip !== null)];
      const own = (g: Group) => g.kind === 'vrrp' && g.l3.ip === g.vip ? 255 : g.priority;
      const order = [...mates].sort((a, b) => own(b) - own(a) || b.l3.ip! - a.l3.ip!), slot = (g: Group) => `${g.kind} ${g.l3.name} ${g.id}`;
      // Who is active stays so until someone better who may preempt comes.
      const held = mates.filter(g => g.l3.dev.active[slot(g)] === 'active').sort((a, b) => own(b) - own(a) || b.l3.ip! - a.l3.ip!)[0];
      const active = held && !(order[0] !== held && own(order[0]) > own(held) && order[0].preempt) ? held : order[0];
      group.active = active.l3; group.standby = order.find(g => g !== active)?.l3 ?? null;
    }
    for (const g of all) g.l3.dev.active[`${g.kind} ${g.l3.name} ${g.id}`] = g.active === g.l3 ? 'active' : 'other';
    view.groups = all;
  }

  // ---- a packet's way
  // The address a device sends from towards a destination.
  source(dev: Device, dst: number): number | null { const way = this.lookup(dev, dst); return way ? this.l3(dev, way.iface)[0]?.ip ?? null : null; }
  send(packet: Packet, dev: Device): Result {
    const hops: number[] = [];
    const p = { ...packet };
    let at = dev, arrived: L3 | null = null, arped = false;
    const end = (ok: boolean, why?: Result['why'], from?: number): Result => ({ ok, why, at, from, hops, arped, packet: p });
    for (let step = 0; step < 64; step++) {
      const inside = arrived && section(at, `interface ${arrived.name}`);
      if (arrived && isNetwork(at)) {
        if (!this.filter(at, value(inside!, 'ip access-group in'), p)) return end(false, 'prohibited', arrived.ip ?? undefined);
        if (value(inside!, 'ip nat') === 'outside') this.natIn(at, p);
      }
      if (this.owns(at, p.dst)) { if (!arrived) return end(true); hops.push(p.dst); return end(true); }
      if (arrived && (isHostKind(at) || !this.routing(at))) return end(false, 'timeout');
      if (arrived && --p.ttl <= 0) { hops.push(arrived.ip!); return end(false, 'ttl', arrived.ip ?? undefined); }
      const way = this.routing(at) || isHostKind(at) ? this.lookup(at, p.dst) : this.hostWay(at, p.dst);
      if (!way) return end(false, arrived ? 'unreachable' : 'source', arrived?.ip ?? undefined);
      const out = this.l3(at, way.iface)[0];
      if (!out?.up) return end(false, arrived ? 'unreachable' : 'timeout', arrived?.ip ?? undefined);
      const outside = section(at, `interface ${out.name}`);
      if (arrived && isNetwork(at)) {
        if (value(inside!, 'ip nat') === 'inside' && value(outside, 'ip nat') === 'outside' && !this.natOut(at, p, out)) return end(false, 'unreachable', arrived.ip ?? undefined);
        if (!this.filter(at, value(outside, 'ip access-group out'), p)) return end(false, 'prohibited', arrived.ip ?? undefined);
        hops.push(arrived.ip!);
      }
      const next = this.resolve(out, way.via ?? p.dst);
      if (!next) return end(false, 'timeout');
      if (next.fresh) arped = true;
      if (!this.carry(out, next.to)) return end(false, 'timeout');
      at = next.to.dev; arrived = next.to;
    }
    return end(false, 'timeout');
  }
  // A switch that does not route has its own addresses and ip default-gateway.
  private hostWay(dev: Device, dst: number) {
    const near = this.l3(dev).find(i => i.up && i.ip !== null && inNet(dst, i.ip, i.length));
    if (near) return { iface: near.name, via: null as number | null };
    const gateway = parseIp(value(globals(dev), 'ip default-gateway') ?? ''), way = gateway !== null && this.l3(dev).find(i => i.up && i.ip !== null && inNet(gateway, i.ip, i.length));
    return way ? { iface: way.name, via: gateway } : null;
  }
  filter(dev: Device, name: string | undefined, p: Packet): boolean {
    if (!name) return true;
    const s = section(dev, `ip access-list standard ${name}`) ?? section(dev, `ip access-list extended ${name}`);
    if (!s || !s.lines.some(line => /^\d+ (permit|deny)/.test(line.text))) return true;
    const { ok, line } = permitted(s, p);
    if (line) dev.hits[`${name} ${line}`] = (dev.hits[`${name} ${line}`] ?? 0) + 1;
    return ok;
  }
  // There and back. `why` of a way back that fails is a timeout: whoever asked only hears nothing.
  exchange(dev: Device, packet: Packet): Result & { back?: Result } {
    const there = this.send(packet, dev);
    if (!there.ok) {
      // An ICMP error must find its way back too.
      if (there.from !== undefined && there.at !== dev) { const word = this.send({ src: there.from, dst: this.origin(there, packet), proto: 'icmp', sport: 0, dport: 0, type: 'unreachable', ttl: 255 }, there.at!); if (!word.ok) return { ...there, why: 'timeout', from: undefined }; }
      return there;
    }
    if (there.at === dev) return there;
    const p = there.packet;
    const back = this.send({ src: p.dst, dst: p.src, proto: p.proto, sport: p.dport, dport: p.sport, type: p.proto === 'icmp' ? 'echo-reply' : undefined, established: true, ttl: 255 }, there.at!);
    return { ...there, ok: back.ok && back.at === dev, why: back.ok ? undefined : 'timeout', arped: there.arped || back.arped, back, last: there.at };
  }
  private origin(there: Result, packet: Packet) { return there.packet.src === packet.src ? packet.src : there.packet.src; }
  ping(dev: Device, dst: number, src?: number, ttl = 255) {
    const from = src ?? (this.owns(dev, dst) ? dst : this.source(dev, dst) ?? this.l3(dev).find(i => i.up && i.ip !== null)?.ip ?? 0);
    return this.exchange(dev, { src: from, dst, proto: 'icmp', sport: 1 + (dev.index * 7), dport: 0, type: 'echo', ttl });
  }
  // A TCP connection: whether it is answered, refused, or nothing comes back.
  connect(dev: Device, dst: number, port: number): 'open' | 'refused' | 'timeout' | 'prohibited' {
    const src = this.source(dev, dst) ?? this.l3(dev).find(i => i.up && i.ip !== null)?.ip ?? 0;
    const result = this.exchange(dev, { src, dst, proto: 'tcp', sport: 49152 + dev.index * 100 + (this.data.clock % 90), dport: port, ttl: 255 });
    if (!result.ok) return result.why === 'prohibited' ? 'prohibited' : 'timeout';
    return this.listens(result.at ?? dev, result.packet.dport, result.packet.src) ? 'open' : 'refused';
  }
  listens(dev: Device, port: number, from: number): boolean {
    if (isHostKind(dev)) return Boolean(dev.spec.tcp?.includes(port));
    if (port !== 22 && port !== 23) return false;
    const vty = sections(dev, 'line vty')[0], input = value(vty, 'transport input') ?? 'ssh';
    if (port === 22 && !dev.rsa) return false;
    if (!(input === 'all' || input.split(' ').includes(port === 22 ? 'ssh' : 'telnet'))) return false;
    return this.filter(dev, value(vty, 'access-class in'), { src: from, dst: 0, proto: 'tcp', sport: 0, dport: port, ttl: 1 });
  }

  // ---- IPv6
  segment6(from: L3, ip: bigint): L3 | null { for (const l3 of this.segment(from).keys()) if (l3.ll === ip || l3.v6.some(a => a.ip === ip)) return l3; return null; }
  walk6(dev: Device, dst: bigint, ttl: number, outOf?: string): { ok: boolean; at: Device; hops: bigint[]; why?: string } {
    let at = dev, arrived: L3 | null = null, left = ttl;
    const hops: bigint[] = [];
    for (let step = 0; step < 64; step++) {
      if (this.l3(at).some(i => i.up && (i.ll === dst || i.v6.some(a => a.ip === dst)))) { hops.push(dst); return { ok: true, at, hops }; }
      if (arrived && (isHostKind(at) || !has(globals(at), 'ipv6 unicast-routing'))) return { ok: false, at, hops, why: 'timeout' };
      if (arrived && --left <= 0) { hops.push(arrived.v6[0]?.ip ?? arrived.ll!); return { ok: false, at, hops, why: 'ttl' }; }
      const direct: L3 | undefined = step === 0 && outOf ? this.l3(at, outOf)[0] : undefined;
      const way = direct ? { iface: direct.name, via: null } : this.lookup6(at, dst);
      if (!way) return { ok: false, at, hops, why: arrived ? 'unreachable' : 'source' };
      const out = this.l3(at, way.iface)[0], next = out?.up ? this.segment6(out, way.via ?? dst) : null;
      if (!next || !this.carry(out, next)) return { ok: false, at, hops, why: 'timeout' };
      if (arrived) hops.push(arrived.v6[0]?.ip ?? arrived.ll!);
      this.meet(at, way.via ?? dst, next.mac, out.name); if (out.ll) this.meet(next.dev, out.ll, out.mac, next.name);
      at = next.dev; arrived = next;
    }
    return { ok: false, at, hops, why: 'timeout' };
  }
  private meet(dev: Device, ip: bigint, mac: string, iface: string) { const text = ip6Text(ip); if (!dev.nd.some(entry => entry.ip === text && entry.iface === iface)) dev.nd.push({ ip: text, mac, iface }); }
  source6(dev: Device, dst: bigint, outOf?: string): bigint | null { const name = outOf ?? this.lookup6(dev, dst)?.iface, l3 = name ? this.l3(dev, name)[0] : this.l3(dev).find(i => i.up && i.v6.length); return l3 ? (dst >> 118n === 0x3fan ? l3.ll : l3.v6[0]?.ip ?? l3.ll) : null; }
  ping6(dev: Device, dst: bigint, outOf?: string, ttl = 64) {
    const there = this.walk6(dev, dst, ttl, outOf);
    if (!there.ok) return there;
    const src = this.source6(dev, dst, outOf);
    if (src === null) return { ...there, ok: false, why: 'source' };
    if (there.at === dev || dst >> 118n === 0x3fan) return there;
    const back = this.walk6(there.at, src, 64);
    return { ...there, ok: back.ok && back.at === dev, ...(!back.ok && { why: 'timeout' }) };
  }

  // ---- NAT
  private natRules(dev: Device) { return globals(dev).lines.filter(line => line.text.startsWith('ip nat inside source ')).map(line => line.text.slice(21).replace(' interface ', line.text.includes(' static ') ? ' ' : ' interface ')); }
  private natOwns(dev: Device, ip: number) {
    return this.natRules(dev).some(rule => {
      const fixed = /^static (?:(?:tcp|udp) \S+ \d+|\d\S+) (\d\S+)/.exec(rule), pool = /^list \S+ pool (\S+)/.exec(rule);
      if (fixed) return parseIp(fixed[1]) === ip;
      const [first, last] = pool ? (value(globals(dev), `ip nat pool ${pool[1]}`) ?? '').split(' ').map(text => parseIp(text) ?? -1) : [-1, -1];
      return first >= 0 && ip >= first && ip <= last;
    });
  }
  private natOut(dev: Device, p: Packet, out: L3): boolean {
    const text = (ip: number, port: number) => p.proto === 'icmp' || port ? `${ipText(ip)}:${port}` : ipText(ip);
    for (const rule of this.natRules(dev)) {
      const port = /^static (tcp|udp) (\S+) (\d+) (\S+) (\d+)/.exec(rule);
      if (port) { if (p.proto === port[1] && parseIp(port[2]) === p.src && Number(port[3]) === p.sport) { p.src = parseIp(port[4]) ?? out.ip!; p.sport = Number(port[5]); return true; } continue; }
      const fixed = /^static (\d\S+) (\d\S+)/.exec(rule);
      if (fixed && parseIp(fixed[1]) === p.src) { this.natPut(dev, { proto: p.proto, insideGlobal: text(parseIp(fixed[2])!, p.sport), insideLocal: text(p.src, p.sport), outsideLocal: text(p.dst, p.proto === 'icmp' ? p.sport : p.dport), outsideGlobal: text(p.dst, p.proto === 'icmp' ? p.sport : p.dport), kind: 'dynamic', rule }); p.src = parseIp(fixed[2])!; dev.natHits++; return true; }
    }
    for (const rule of this.natRules(dev)) {
      const m = /^list (\S+) (?:interface (\S+)|pool (\S+))( overload)?$/.exec(rule);
      if (!m) continue;
      const s = section(dev, `ip access-list standard ${m[1]}`) ?? section(dev, `ip access-list extended ${m[1]}`);
      if (!s || !permitted(s, p).ok) continue;
      const pool = m[3] && /^(\S+) (\S+)/.exec(value(globals(dev), `ip nat pool ${m[3]}`) ?? '');
      if (m[3] && !pool) return true;
      const first = pool ? parseIp(pool[1])! : this.l3(dev, m[2])[0]?.ip, last = pool ? parseIp(pool[2])! : first;
      if (first == null) return true;
      dev.natHits++;
      if (m[4]) {
        const old = dev.nat.find(e => e.kind === 'overload' && e.insideLocal === text(p.src, p.sport) && e.proto === p.proto && e.outsideGlobal === text(p.dst, p.proto === 'icmp' ? p.sport : p.dport));
        let sport = p.sport;
        if (!old) while (dev.nat.some(e => e.proto === p.proto && e.insideGlobal === text(first, sport))) sport++;
        else sport = Number(old.insideGlobal.split(':')[1]);
        const far = text(p.dst, p.proto === 'icmp' ? sport : p.dport);
        if (!old) this.natPut(dev, { proto: p.proto, insideGlobal: text(first, sport), insideLocal: text(p.src, p.sport), outsideLocal: far, outsideGlobal: far, kind: 'overload', rule });
        p.src = first; p.sport = sport;
        return true;
      }
      const old = dev.nat.find(e => e.kind === 'dynamic' && e.proto === '---' && e.insideLocal === ipText(p.src));
      let global = old ? parseIp(old.insideGlobal)! : first;
      if (!old) { while (global <= last! && dev.nat.some(e => e.proto === '---' && e.insideGlobal === ipText(global))) global++; if (global > last!) return false; this.natPut(dev, { proto: '---', insideGlobal: ipText(global), insideLocal: ipText(p.src), outsideLocal: '---', outsideGlobal: '---', kind: 'dynamic', rule }); }
      this.natPut(dev, { proto: p.proto, insideGlobal: text(global, p.sport), insideLocal: text(p.src, p.sport), outsideLocal: text(p.dst, p.proto === 'icmp' ? p.sport : p.dport), outsideGlobal: text(p.dst, p.proto === 'icmp' ? p.sport : p.dport), kind: 'dynamic', rule });
      p.src = global;
      return true;
    }
    return true;
  }
  private natPut(dev: Device, entry: Device['nat'][number]) { if (!dev.nat.some(e => e.proto === entry.proto && e.insideGlobal === entry.insideGlobal && e.outsideGlobal === entry.outsideGlobal)) dev.nat.push(entry); }
  private natIn(dev: Device, p: Packet) {
    for (const rule of this.natRules(dev)) {
      const port = /^static (tcp|udp) (\S+) (\d+) (\S+) (\S+)/.exec(rule);
      if (port) { const global = /^\d/.test(port[4]) ? parseIp(port[4]) : this.l3(dev, port[4])[0]?.ip; if (p.proto === port[1] && global === p.dst && Number(port[5]) === p.dport) { p.dst = parseIp(port[2])!; p.dport = Number(port[3]); return; } continue; }
      const fixed = /^static (\d\S+) (\d\S+)/.exec(rule);
      if (fixed && parseIp(fixed[2]) === p.dst) { p.dst = parseIp(fixed[1])!; return; }
    }
    const port = p.dport;
    const entry = dev.nat.find(e => e.proto === p.proto && e.insideGlobal === `${ipText(p.dst)}:${port}`) ?? dev.nat.find(e => e.proto === '---' && e.insideGlobal === ipText(p.dst));
    if (!entry) return;
    const [ip, local] = entry.insideLocal.split(':');
    p.dst = parseIp(ip)!;
    if (local) p.dport = Number(local);
  }

  // ---- DHCP
  // An interface asks for an address. The answer, or why there is none.
  lease(dev: Device, iface: string): Lease | null {
    delete dev.got[iface]; this.changed();
    const me = this.l3(dev, iface)[0];
    if (!me?.up) return null;
    interface Offer { lease: Lease; server: Device; via: L3; order: number }
    const offers: Offer[] = [];
    for (const [l3, path] of this.segment(me)) {
      if (l3.ip === null || path.some(hop => hop.in && hop.sw.spec.kind === 'switch' && !this.secure(hop.sw, hop.in, hop.vlan, me.mac))) continue;
      // The switches on the way back drop a server's answer that comes in on an untrusted port.
      const stopped = path.some(hop => hop.out && hop.sw.spec.kind === 'switch' && has(globals(hop.sw), 'ip dhcp snooping') && this.watched(hop.sw, 'ip dhcp snooping vlan', hop.vlan) && !has(section(hop.sw, `interface ${hop.out.name}`), 'ip dhcp snooping trust'));
      const offer = this.offer(l3.dev, l3.ip, me.mac);
      if (offer) { if (!stopped) offers.push({ lease: { ...offer, server: l3.ip }, server: l3.dev, via: l3, order: l3.dev.spec.pool?.rogue ? 0 : 1 }); continue; }
      for (const helper of isNetwork(l3.dev) ? values(section(l3.dev, `interface ${l3.name}`), 'ip helper-address') : []) {
        const server = parseIp(helper)!, result = this.exchange(l3.dev, { src: l3.ip, dst: server, proto: 'udp', sport: 67, dport: 67, ttl: 255 });
        const far = result.ok && result.at && this.offer(result.at, l3.ip, me.mac);
        if (far && !stopped) offers.push({ lease: { ...far, server }, server: result.at!, via: l3, order: 2 });
      }
    }
    const best = offers.sort((a, b) => a.order - b.order)[0];
    if (!best) return null;
    if (!best.server.leases.some(entry => entry.mac === me.mac && entry.ip === best.lease.ip)) best.server.leases.push(best.lease);
    dev.got[iface] = best.lease;
    this.changed();
    for (const hop of this.segment(this.l3(dev, iface)[0]).get([...this.segment(this.l3(dev, iface)[0]).keys()].find(l => l.dev === best.via.dev && l.name === best.via.name)!) ?? []) {
      if (hop.sw.spec.kind !== 'switch' || !hop.in) continue;
      this.learn(hop.sw, hop.vlan, me.mac, hop.in.name);
      if (has(globals(hop.sw), 'ip dhcp snooping') && this.watched(hop.sw, 'ip dhcp snooping vlan', hop.vlan) && !has(section(hop.sw, `interface ${hop.in.name}`), 'ip dhcp snooping trust')) {
        hop.sw.snoop = hop.sw.snoop.filter(entry => entry.mac !== me.mac);
        hop.sw.snoop.push({ mac: me.mac, ip: best.lease.ip, vlan: hop.vlan, port: hop.in.name });
      }
    }
    return best.lease;
  }
  // What a device's DHCP server gives to a client on the subnet of `near` (its own interface there, or the relay's).
  private offer(dev: Device, near: number, mac: string): Lease | null {
    const taken = (ip: number) => dev.leases.some(entry => entry.ip === ip && entry.mac !== mac) || Boolean(this.owns(dev, ip)) || this.data.devices.some(d => isHostKind(d) && d.spec.ip?.split('/')[0] === ipText(ip) && macOf(d, 'eth0') !== mac);
    const old = (net: number, length: number) => dev.leases.find(entry => entry.mac === mac && inNet(entry.ip, net, length));
    if (dev.spec.pool) {
      const [net, size] = dev.spec.pool.network.split('/'), length = Number(size), base = parseIp(net)!;
      if (!inNet(near, base, length)) return null;
      let ip = old(base, length)?.ip ?? parseIp(dev.spec.pool.from)!;
      while (taken(ip)) ip++;
      return { ip, length, gateway: parseIp(dev.spec.pool.gateway)!, dns: parseIp(dev.spec.pool.dns ?? '') ?? 0, server: 0, mac };
    }
    if (!isNetwork(dev) || has(globals(dev), 'no service dhcp')) return null;
    for (const s of sections(dev, 'ip dhcp pool ')) {
      const [net, mask] = (value(s, 'network') ?? '').split(' '), base = parseIp(net ?? ''), length = lengthOf(parseIp(mask ?? '') ?? NOTHING);
      if (base === null || length === null || !inNet(near, base, length)) continue;
      const kept = values(globals(dev), 'ip dhcp excluded-address').map(text => text.split(' ').map(part => parseIp(part)!));
      const free = (ip: number) => !taken(ip) && !kept.some(([from, to]) => ip >= from && ip <= (to ?? from)) && isHost(ip, length) && ip !== near;
      let ip = old(base, length)?.ip;
      if (ip === undefined || !free(ip)) for (ip = base + 1; inNet(ip, base, length) && !free(ip);) ip++;
      if (!inNet(ip, base, length)) return null;
      return { ip, length, gateway: parseIp((value(s, 'default-router') ?? '').split(' ')[0]) ?? 0, dns: parseIp((value(s, 'dns-server') ?? '').split(' ')[0]) ?? 0, server: 0, mac, domain: value(s, 'domain-name') };
    }
    return null;
  }

  // ---- the log
  time(short = true) { const d = this.now, two = (n: number) => String(n).padStart(2, '0'); const clock = `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}`; return short ? `*${d.toUTCString().slice(8, 11)} ${String(d.getUTCDate()).padStart(2)} ${clock}.${String((this.data.clock * 137) % 1000).padStart(3, '0')}` : `${clock} UTC ${d.toUTCString().slice(0, 3)} ${d.toUTCString().slice(8, 11)} ${d.getUTCDate()} ${d.getUTCFullYear()}`; }
  note(dev: Device, message: string) { if (isNetwork(dev)) dev.log.push(`${this.time()}: ${message}`); }
  // Writes what changed since the last look into the devices' logs: interfaces, OSPF neighbours, HSRP.
  tell() {
    const { view } = this;
    const now = new Map<string, string>();
    for (const dev of this.data.devices.filter(isNetwork)) {
      for (const s of dev.run) if (s.head.startsWith('interface ') && !s.head.includes('.')) {
        const name = s.head.slice(10), status = this.status(dev, name);
        now.set(`${dev.name}|link|${name}`, `${status.line}`); now.set(`${dev.name}|proto|${name}`, status.protocol);
      }
      for (const v of view.ospf.get(dev.name) ?? []) for (const link of v.links) for (const n of link.neighbors) now.set(`${dev.name}|ospf|${v.pid}, Nbr ${ipText(n.rid)} on ${link.l3.name}`, n.state);
      for (const g of view.groups) if (g.l3.dev === dev) now.set(`${dev.name}|hsrp|${g.kind === 'vrrp' ? `Vrrp|${g.l3.name} Grp ${g.id}` : `Hsrp|${g.l3.name} Grp ${g.id}`}`, g.active === g.l3 ? 'Active' : g.standby === g.l3 ? 'Standby' : g.l3.up ? 'Listen' : 'Init');
    }
    const { told } = this;
    this.told = now;
    if (!told) return;
    for (const what of ['link', 'proto', 'ospf', 'hsrp']) for (const id of new Set([...told.keys(), ...now.keys()])) {
      const [name, kind, ...rest] = id.split('|'), dev = this.device(name)!, thing = rest.join('|'), before = told.get(id), after = now.get(id);
      if (kind !== what || before === after) continue;
      if (kind === 'link' && after && before) this.note(dev, after === 'administratively down' ? `%LINK-5-CHANGED: Interface ${thing}, changed state to administratively down` : `%LINK-3-UPDOWN: Interface ${thing}, changed state to ${after}`);
      if (kind === 'proto' && after && before) this.note(dev, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${thing}, changed state to ${after}`);
      if (kind === 'ospf') { if (after === 'FULL') this.note(dev, `%OSPF-5-ADJCHG: Process ${thing} from LOADING to FULL, Loading Done`); else if (before === 'FULL') this.note(dev, `%OSPF-5-ADJCHG: Process ${thing} from FULL to DOWN, Neighbor Down: Dead timer expired`); }
      if (kind === 'hsrp' && after && before) { const [protocol, group] = rest; this.note(dev, protocol === 'Hsrp' ? `%HSRP-5-STATECHANGE: ${group} state ${before} -> ${after}` : `%VRRP-6-STATECHANGE: ${group} state ${before === 'Active' ? 'Master' : 'Backup'} -> ${after === 'Active' ? 'Master' : 'Backup'}`); }
    }
  }
  status(dev: Device, name: string): { line: string; protocol: string } {
    const s = section(dev, `interface ${name}`), parent = name.replace(/\..*$/, '');
    if (has(s, 'shutdown') || has(section(dev, `interface ${parent}`), 'shutdown')) return { line: 'administratively down', protocol: 'down' };
    if (name.startsWith('Loopback')) return { line: 'up', protocol: 'up' };
    if (name.startsWith('Vlan')) { const up = this.l3(dev, name)[0]?.up; return this.vlans(dev).has(Number(name.slice(4))) ? { line: 'up', protocol: up ? 'up' : 'down' } : { line: 'down', protocol: 'down' }; }
    if (name.startsWith('Port-channel')) { const up = this.view.ports.get(dev.name)!.find(p => p.name === name)?.up; return up ? { line: 'up', protocol: 'up' } : { line: 'down', protocol: 'down' }; }
    const bundle = this.bundle(dev, name);
    if (bundle?.flag === 's') return { line: 'up', protocol: 'down' };
    return this.lineUp(dev, parent) ? { line: 'up', protocol: 'up' } : { line: 'down', protocol: 'down' };
  }
}
function longest<R extends { length: number; ad: number }>(routes: R[], fits: (route: R) => boolean): R | null {
  let best: R | null = null;
  for (const route of routes) if (fits(route) && (!best || route.length > best.length)) best = route;
  return best;
}
export { drop };
