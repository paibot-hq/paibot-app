// A device of the practice network as plain data (so that a whole network can be copied): what it is made of, its configuration as the
// lines `show running-config` prints, and what it has learnt while running.

export type Kind = 'router' | 'switch' | 'pc' | 'server' | 'hub' | 'ap' | 'phone';
export type Os = 'windows' | 'linux' | 'mac';
// A configuration line: `key` says which earlier line it takes the place of, `rank` where it is printed.
export interface Line { key: string; text: string; rank: number }
export interface Section { head: string; lines: Line[] }

export interface DnsRecord { name: string; type: 'A' | 'AAAA' | 'CNAME' | 'MX' | 'NS' | 'PTR'; value: string }
// How a lab describes a device.
export interface DeviceSpec {
  kind: Kind;
  // Where it stands in the drawing, in steps of one from the top left.
  at: [number, number];
  // Shown instead of the name, and that it has no console of its own to open (another company's router, say).
  label?: string; locked?: true;
  ports?: number;
  // Routers and switches: configuration lines typed before the lab begins.
  config?: string;
  // Hosts: "192.168.1.10/24", or "dhcp".
  os?: Os; ip?: string; gateway?: string; dns?: string; ip6?: string; gateway6?: string;
  // What a host offers: ports that answer, names it knows, addresses it hands out (rogue: it answers before anyone else).
  tcp?: number[]; records?: DnsRecord[]; pool?: { network: string; gateway: string; dns?: string; from: string; rogue?: true };
  // User names and passwords a RADIUS or TACACS+ server knows, and the key it shares with its clients.
  users?: Record<string, string>; key?: string; files?: Record<string, string>;
  // Watts taken from the switch port.
  poe?: number; max?: 10 | 100 | 1000;
}
export interface Topology {
  devices: Record<string, DeviceSpec>;
  // "R1 g0/0/0 - SW1 g1/0/1", a host by its name alone; after a comma what is wrong with the cable: "cut", "crc", or "fiber".
  links: string[];
}
export interface Link { a: [string, string]; b: [string, string]; fault?: 'cut' | 'crc'; fiber?: true }

export interface NatEntry { proto: string; insideGlobal: string; insideLocal: string; outsideLocal: string; outsideGlobal: string; kind: 'static' | 'dynamic' | 'overload'; rule: string }
export interface Lease { ip: number; length: number; gateway: number; dns: number; server: number; mac: string; domain?: string }
export interface Counters { in: number; out: number; crc: number; collisions: number; late: number; runts: number }
export interface Device {
  name: string; index: number; spec: DeviceSpec;
  // Physical interfaces, and each one's MAC address.
  ports: string[]; base: string;
  run: Section[]; saved: Section[] | null;
  // The words behind the stored passwords' hashes.
  secrets: Record<string, string>;
  rsa: number;
  down: Record<string, string>;
  macs: { vlan: number; mac: string; port: string }[];
  arp: { ip: number; mac: string; iface: string; at: number }[];
  nd: { ip: string; mac: string; iface: string }[];
  nat: NatEntry[]; natHits: number;
  leases: Lease[]; got: Record<string, Lease>;
  snoop: { mac: string; ip: number; vlan: number; port: string }[]; arpDrops: Record<number, number>;
  portSecurity: Record<string, { macs: { mac: string; vlan: number }[]; violations: number; last?: string }>;
  rid: Record<string, number>; dr: Record<string, { dr: number; bdr: number }>; active: Record<string, string>;
  hits: Record<string, number>; counters: Record<string, Counters>;
  log: string[]; files: Record<string, string>; changed: number;
}

export const isNetwork = (device: Device) => device.spec.kind === 'router' || device.spec.kind === 'switch';
export const isHostKind = (device: Device) => !isNetwork(device) && device.spec.kind !== 'hub';
export const section = (device: Device, head: string): Section | undefined => device.run.find(s => s.head === head);
export const globals = (device: Device): Section => device.run[0];
export const has = (s: Section | undefined, key: string) => Boolean(s?.lines.some(line => line.key === key));
// What follows the key on its line: value(s, 'ip address') is "10.0.0.1 255.255.255.0".
export const value = (s: Section | undefined, key: string): string | undefined => s?.lines.find(line => line.key === key)?.text.slice(key.length + 1);
// The texts of every line that starts with these words, without them.
export const values = (s: Section | undefined, start: string): string[] => s?.lines.filter(line => line.text.startsWith(`${start} `)).map(line => line.text.slice(start.length + 1)) ?? [];
export const sections = (device: Device, start: string): Section[] => device.run.filter(s => s.head.startsWith(start));
export function put(s: Section, line: Line) {
  const at = s.lines.findIndex(entry => entry.key === line.key);
  if (at >= 0) s.lines[at] = line; else s.lines.push(line);
}
export const drop = (s: Section, test: (line: Line) => boolean) => { const before = s.lines.length; s.lines = s.lines.filter(line => !test(line)); return s.lines.length !== before; };

const hex = (n: number, size: number) => n.toString(16).padStart(size, '0');
// The MAC address of an interface: a router's and a host's own for each port, a switch's by port, its VLAN interfaces the base.
export function macOf(device: Device, iface: string): string {
  const at = device.ports.indexOf(iface.replace(/\..*$/, ''));
  if (isHostKind(device)) return `52540000${hex(device.index, 2)}10`;
  if (at < 0) return device.base + (iface.startsWith('Port-channel') ? hex(128 + Number(iface.slice(12)), 2) : device.spec.kind === 'switch' ? hex(0xc0 + (Number(iface.replace(/\D/g, '')) % 63), 2) : '00');
  return device.base + hex(device.spec.kind === 'switch' ? at + 1 : at * 16, 2);
}
export function makeDevice(name: string, index: number, spec: DeviceSpec): Device {
  const count = spec.ports ?? (spec.kind === 'switch' ? 8 : 3);
  const ports = spec.kind === 'router' ? Array.from({ length: count }, (_, i) => `GigabitEthernet0/0/${i}`)
    : spec.kind === 'switch' ? Array.from({ length: count }, (_, i) => `GigabitEthernet1/0/${i + 1}`)
      : spec.kind === 'hub' ? Array.from({ length: count + 5 }, (_, i) => `port${i + 1}`) : ['eth0'];
  return {
    name, index, spec, ports, base: `aabbcc00${hex(index, 2)}`, run: [], saved: null, secrets: {}, rsa: 0, down: {}, macs: [], arp: [], nd: [], nat: [], natHits: 0, leases: [], got: {},
    snoop: [], arpDrops: {}, portSecurity: {}, rid: {}, dr: {}, active: {}, hits: {}, counters: {}, log: [], files: { ...spec.files }, changed: 0,
  };
}
