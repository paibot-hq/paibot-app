// What several families of commands share about a practice computer: its services and log, the network it is on, its packages.
// Each part is plain data kept on the Machine (`m.part`), read and changed through the functions here, so that starting a
// service, closing a port or installing a package shows everywhere else it should (ss, curl, ps, systemctl, ...).
import type { Machine } from './machine.ts';

// Services
export interface Port { proto: 'tcp' | 'udp'; port: number; addr?: string }
export interface Unit {
  // With its suffix: ssh.service, logrotate.timer, multi-user.target.
  name: string; description: string; path: string;
  // Another name it answers to (sshd.service).
  alias?: string;
  type: 'simple' | 'notify' | 'forking' | 'oneshot' | 'timer' | 'target' | 'socket' | 'mount' | 'dbus' | 'slice' | 'scope' | 'path';
  active: 'active' | 'inactive' | 'failed' | 'activating'; sub: string;
  enabled: 'enabled' | 'disabled' | 'static' | 'masked' | 'indirect' | 'alias' | 'transient'; preset: 'enabled' | 'disabled';
  exec: string; comm: string; user?: string;
  ports?: Port[];
  docs?: string[];
  since?: number; pid?: number; exitStatus?: number; exitSignal?: number;
  // What a web server answers with, by path ('/': the page).
  serves?: Record<string, string>;
  // The directory its pages are in (/var/www/html), read as they are asked for: see `webPage`. `index`: the names tried for '/'.
  root?: string; index?: string[]; server?: string;
  // Its sites, when its settings tell more than one: chosen by the port and the name asked for, else the first of that port.
  sites?: { port: number; names: string[]; root: string }[];
  wantedBy?: string;
}
export interface Services { units: Unit[]; defaultTarget: string }
// Set by ./commands/systemd.ts, which writes a new unit's file and its links, and starts and stops units as systemd does.
export const manager: { start?: (m: Machine, name: string) => void; stop?: (m: Machine, name: string) => void; added?: (m: Machine, unit: Unit) => void; removed?: (m: Machine, unit: Unit) => void } = {};
// What a daemon checks of its settings when it starts or reloads, by its unit's name: the lines it gives up with, or null when all is
// well. It may also set the unit's ports and pages from those settings.
export const UNIT_CHECKS: Record<string, (m: Machine, unit: Unit, action: 'start' | 'reload') => string[] | null> = {};
// What a daemon's main process starts of its own (a web server's workers), by its unit's name.
export const UNIT_STARTED: Record<string, (m: Machine, unit: Unit) => void> = {};
// What a daemon does when its main process gets a HUP.
export const UNIT_HUP: Record<string, (m: Machine, unit: Unit) => void> = {};
// What each family does when a computer starts up again: what was only set in memory goes back to what its files say.
export const ON_BOOT: ((m: Machine) => void)[] = [];
export const services = (m: Machine): Services => m.part('services', () => ({ units: [], defaultTarget: m.distro === 'ubuntu' ? 'graphical.target' : 'multi-user.target' }));
export const findUnit = (m: Machine, name: string): Unit | undefined => {
  const full = /\.(service|timer|target|socket|mount|path|slice|scope)$/.test(name) ? name : `${name}.service`;
  return services(m).units.find(unit => unit.name === full || unit.alias === full);
};
export function addUnit(m: Machine, unit: Partial<Unit> & { name: string; description: string }): Unit {
  const base = unit.name.replace(/\.\w+$/, '');
  const full: Unit = {
    path: `/usr/lib/systemd/system/${unit.name}`, type: unit.name.endsWith('.timer') ? 'timer' : unit.name.endsWith('.target') ? 'target' : 'simple',
    active: 'inactive', sub: 'dead', enabled: 'disabled', preset: 'enabled', exec: `/usr/sbin/${base}`, comm: base, wantedBy: 'multi-user.target', ...unit,
  };
  const { units } = services(m);
  const at = units.findIndex(other => other.name === full.name);
  if (at < 0) units.push(full); else units[at] = full;
  manager.added?.(m, full);
  return full;
}
export function removeUnit(m: Machine, name: string) {
  const unit = findUnit(m, name), s = services(m);
  if (!unit) return;
  stopUnit(m, unit.name);
  manager.removed?.(m, unit);
  s.units = s.units.filter(other => other !== unit);
}
// Starts and stops a unit: its process, its state, a line in the log.
export function startUnit(m: Machine, name: string): Unit | undefined {
  const unit = findUnit(m, name);
  if (!unit || unit.active === 'active') return unit;
  if (manager.start) { manager.start(m, unit.name); return unit; }
  unit.active = 'active'; unit.since = m.now(); unit.exitStatus = unit.exitSignal = undefined;
  if (unit.type === 'timer') unit.sub = 'waiting';
  else if (unit.type === 'target') unit.sub = 'active';
  else if (unit.type === 'oneshot') { unit.active = 'inactive'; unit.sub = 'dead'; }
  else {
    unit.sub = 'running';
    unit.pid = m.spawn({ args: unit.exec, comm: unit.comm.slice(0, 15), uid: unit.user ? m.user(unit.user)?.uid ?? 0 : 0, stat: 'Ss', unit: unit.name }).pid;
  }
  log(m, 'systemd', `Started ${unit.name} - ${unit.description}.`, { pid: 1, unit: unit.name });
  return unit;
}
export function stopUnit(m: Machine, name: string): Unit | undefined {
  const unit = findUnit(m, name);
  if (!unit || unit.active === 'inactive') return unit;
  if (manager.stop) { manager.stop(m, unit.name); return unit; }
  log(m, 'systemd', `Stopping ${unit.name} - ${unit.description}...`, { pid: 1, unit: unit.name });
  if (unit.pid !== undefined) for (const [pid, process] of m.procs) if (process.unit === unit.name) m.procs.delete(pid);
  unit.active = 'inactive'; unit.sub = 'dead'; unit.pid = undefined; unit.since = m.now();
  log(m, 'systemd', `Stopped ${unit.name} - ${unit.description}.`, { pid: 1, unit: unit.name });
  return unit;
}
// What a web server here answers for a path: the page and its status, from `serves` or the files under `root`.
export function webPage(m: Machine, unit: Unit, path: string, { port = 80, host = '' } = {}): { status: number; body: string } {
  const plain = decodeURIComponent(path.replace(/[?#].*/, '')) || '/', known = unit.serves?.[plain];
  if (known !== undefined) return { status: 200, body: known };
  const error = (status: number, text: string) => ({ status, body: `<html>\n<head><title>${status} ${text}</title></head>\n<body>\n<center><h1>${status} ${text}</h1></center>\n<hr><center>${unit.server ?? unit.comm}</center>\n</body>\n</html>\n` });
  const here = unit.sites?.filter(site => site.port === port) ?? [], root = (here.find(site => site.names.includes(host)) ?? here[0])?.root ?? unit.root;
  if (!root || plain.split('/').includes('..')) return error(404, 'Not Found');
  const user = m.user(unit.user ?? (unit.comm === 'httpd' ? 'apache' : unit.comm === 'nginx' && m.distro === 'rhel' ? 'nginx' : 'www-data')), cred = user ? m.cred(user) : { uid: 65534, gid: 65534, groups: [65534] };
  const at = `${root}${plain}`, node = m.fs.has(at);
  const file = node?.type === 'd' ? (unit.index ?? ['index.html']).map(name => `${at.replace(/\/$/, '')}/${name}`).find(name => m.fs.has(name)) : at;
  if (!node) return error(404, 'Not Found');
  if (!file) return error(403, 'Forbidden');
  try { return { status: 200, body: m.fs.read(file, cred) }; } catch { return error(403, 'Forbidden'); }
}
// The ports open on this computer, with the service behind each.
export const listening = (m: Machine): (Port & { unit: Unit })[] => [...services(m).units.filter(unit => unit.active === 'active').flatMap(unit => (unit.ports ?? []).map(port => ({ ...port, unit }))), ...listeners(m).filter(one => !one.via || m.procs.has(one.pid)).map(({ proto, port, addr, pid, comm }) => ({ proto, port, addr, unit: { ...NOBODY, comm, pid } }))];
// Programs started by hand that wait on a port (nc -l), and what has been sent to them.
// `via`: ssh -L, which hands the connection on from another computer (./commands/ssh.ts).
export interface Listener extends Port { pid: number; comm: string; inbox: string; done: boolean; from?: string; via?: { machine: string; host: string; port: number } }
export const listeners = (m: Machine): Listener[] => m.part('listeners', () => ({ list: [] as Listener[] })).list;
const NOBODY: Unit = { name: '', description: '', path: '', type: 'simple', active: 'active', sub: 'running', enabled: 'static', preset: 'enabled', exec: '', comm: '' };

// The log: the journal, and the text files rsyslog writes from it.
export interface LogEntry { at: number; host: string; ident: string; pid?: number; message: string; priority: number; facility: string; unit?: string; boot: number;
  // Which run of its unit wrote it.
  run?: number;
  // The program does not write its PID itself: only the journal knows it. And who ran it, its program, how it came to the journal.
  bare?: boolean; uid?: number; comm?: string; via?: string }
export interface Journal { entries: LogEntry[]; bootIds: string[] }
export const journal = (m: Machine): Journal => m.part('journal', () => ({ entries: [], bootIds: ['4c1f0f6e2f0b4a5d9d3a7b1c8e2f6a10'] }));
export function log(m: Machine, ident: string, message: string, { pid, priority = 6, facility = 'daemon', unit, at = m.now(), ...rest }: { pid?: number; priority?: number; facility?: string; unit?: string; at?: number } & Pick<LogEntry, 'bare' | 'uid' | 'comm' | 'via'> = {}) {
  const { entries, bootIds } = journal(m);
  const entry: LogEntry = { at, host: m.hostname, ident, pid, message, priority, facility, unit, boot: bootIds.length - 1, ...rest };
  entries.push(entry);
  for (const listener of LOG_LISTENERS) listener(m, entry);
}
// rsyslog's part (./commands/logs-rsyslog.ts) writes /var/log/syslog and the like from each entry.
export const LOG_LISTENERS: ((m: Machine, entry: LogEntry) => void)[] = [];

// The network. Everything a lesson reaches is here: the two computers, the router, and a few made-up outside hosts.
export interface Link { name: string; mac: string; type: 'loopback' | 'ethernet' | 'wifi' | 'bridge' | 'dummy'; up: boolean; addresses: Address[]; mtu: number;
  // Its own IPv6 address (fe80::) was taken away with the others (ip addr flush).
  bare?: boolean;
  // Something is plugged into this bridge (a running container).
  carrier?: boolean }
// `metric` and `noprefixroute` as `ip addr` shows them; `brd` is false for one added by hand; `since` is when its lease began.
export interface Address { ip: string; prefix: number; dynamic?: boolean; metric?: number; noprefixroute?: boolean; brd?: boolean; since?: number }
export interface Route { to: string; via?: string; dev: string; proto?: string; metric?: number; src?: string; onlink?: boolean }
export interface Net { links: Link[]; routes: Route[]; dns: string[]; search: string[] }
// The last number of each computer's address; those of a practice cluster's nodes too (../kube/nodes.ts).
const LAST: Record<string, number> = { pc01: 10, server01: 20, cp01: 30, node01: 31, node02: 32 };
export const net = (m: Machine): Net => m.part('net', () => {
  const last = LAST[m.hostname] ?? 20, dev = m.distro === 'ubuntu' ? 'enp0s3' : 'enp1s0';
  return {
    links: [
      { name: 'lo', mac: '00:00:00:00:00:00', type: 'loopback', up: true, addresses: [{ ip: '127.0.0.1', prefix: 8 }], mtu: 65536 },
      { name: dev, mac: `52:54:00:12:34:${last}`, type: 'ethernet', up: true, addresses: [{ ip: `192.168.1.${last}`, prefix: 24, dynamic: m.hostname === 'pc01' }], mtu: 1500 },
    ],
    routes: [{ to: 'default', via: '192.168.1.1', dev, proto: m.hostname === 'pc01' ? 'dhcp' : 'static', metric: 100 }, { to: '192.168.1.0/24', dev, proto: 'kernel', metric: 100, src: `192.168.1.${last}` }],
    dns: ['192.168.1.1'], search: [],
  };
});
// Hosts beyond the two computers. Names are of the reserved example domains and addresses of the documentation ranges, so that
// nothing here is a real site. `pages`: what a web server there answers, by path.
export interface Outside { ip: string; names: string[]; ports: number[]; pages?: Record<string, string>; mail?: string; hops?: number }
export const OUTSIDE: Outside[] = [
  { ip: '192.168.1.1', names: ['router.example.lan', 'ntp.example.lan'], ports: [53, 80], hops: 1 },
  { ip: '192.0.2.10', names: ['www.example.com', 'example.com'], ports: [80, 443], hops: 5, mail: 'mail.example.com',
    pages: { '/': '<!DOCTYPE html>\n<html>\n<head><title>Example</title></head>\n<body><h1>Example</h1><p>練習用のページです。</p></body>\n</html>\n' } },
  { ip: '192.0.2.25', names: ['mail.example.com'], ports: [25, 587], hops: 5 },
  { ip: '198.51.100.7', names: ['files.example.net'], ports: [80, 443], hops: 7, pages: {} },
];

// The firewall: whether a connection from outside to this port gets in. (./commands/firewall.ts keeps the rules.)
export interface Firewall {
  kind: 'ufw' | 'firewalld'; on: boolean;
  // ufw: rules in order, and what happens to what no rule names. firewalld: each zone's services and ports, now and as saved.
  rules: FirewallRule[]; incoming: 'allow' | 'deny' | 'reject'; outgoing: 'allow' | 'deny' | 'reject'; logging: string;
  zone: string; now: Record<string, Zone>; saved: Record<string, Zone>;
}
// `ports` is as written (80, 80,443, 6000:6010) and `from` an address or a network; either left out means any. `v6`: the same rule for IPv6.
export interface FirewallRule { action: 'allow' | 'deny' | 'reject' | 'limit'; port?: number; ports?: string; proto?: 'tcp' | 'udp'; from?: string; fromPort?: string; to?: string; app?: string; dev?: string; out?: boolean; v6?: boolean; log?: string; comment?: string; label: string }
// `target`: what happens to the rest ('default' refuses it).
export interface Zone { services: string[]; ports: string[]; target?: 'default' | 'ACCEPT' | 'DROP' | '%%REJECT%%'; rich?: string[]; sources?: string[]; interfaces?: string[]; masquerade?: boolean }
export const firewall = (m: Machine): Firewall => m.part('firewall', () => {
  const zones = (): Record<string, Zone> => ({ public: { services: ['cockpit', 'dhcpv6-client', 'ssh'], ports: [] as string[] } });
  return { kind: m.distro === 'ubuntu' ? 'ufw' : 'firewalld', on: m.distro === 'rhel', rules: [], incoming: 'deny', outgoing: 'allow', logging: 'low', zone: 'public', now: zones(), saved: zones() };
});
export const SERVICE_PORTS: Record<string, string[]> = { ssh: ['22/tcp'], http: ['80/tcp'], https: ['443/tcp'], dns: ['53/tcp', '53/udp'], smtp: ['25/tcp'], ntp: ['123/udp'], cockpit: ['9090/tcp'], 'dhcpv6-client': ['546/udp'], mysql: ['3306/tcp'], postgresql: ['5432/tcp'], nfs: ['2049/tcp'], ftp: ['21/tcp'], samba: ['139/tcp', '445/tcp'] };
const within = (port: number, ports: string) => ports.split(',').some(part => { const [low, high = low] = part.split(/[:-]/); return port >= Number(low) && port <= Number(high); });
// What the firewall does with a connection from `from` (an address): lets it in, refuses it, or drops it without a word.
export function verdict(m: Machine, port: number, proto: 'tcp' | 'udp' = 'tcp', from = ''): 'allow' | 'reject' | 'drop' {
  const fw = firewall(m);
  if (!fw.on || (findUnit(m, fw.kind)?.active ?? 'active') !== 'active') return 'allow';
  if (fw.kind === 'ufw') {
    const rule = fw.rules.find(rule => !rule.v6 && !rule.out && (rule.ports ? within(port, rule.ports) : !rule.port || rule.port === port) && (!rule.proto || rule.proto === proto) && (!rule.from || (from !== '' && inNetwork(from, rule.from))));
    const action = rule?.action ?? fw.incoming;
    return action === 'allow' || action === 'limit' ? 'allow' : action === 'reject' ? 'reject' : 'drop';
  }
  const zone = Object.values(fw.now).find(entry => from !== '' && entry.sources?.some(source => inNetwork(from, source))) ?? fw.now[fw.zone];
  const named = (name: string) => SERVICE_PORTS[name]?.includes(`${port}/${proto}`);
  for (const rich of zone.rich ?? []) {
    const source = /source address="?([\d./]+)/.exec(rich)?.[1], service = /service name="?([\w-]+)/.exec(rich)?.[1], opened = /port port="?([\d-]+)"? protocol="?(\w+)/.exec(rich);
    if ((source && (from === '' || !inNetwork(from, source))) || (service && !named(service)) || (opened && (!within(port, opened[1]) || opened[2] !== proto))) continue;
    if (/ accept\b/.test(rich)) return 'allow'; if (/ drop\b/.test(rich)) return 'drop'; if (/ reject\b/.test(rich)) return 'reject';
  }
  if (zone.target === 'ACCEPT' || zone.ports.some(entry => { const [ports, kind] = entry.split('/'); return kind === proto && within(port, ports); }) || zone.services.some(named)) return 'allow';
  return zone.target === 'DROP' ? 'drop' : 'reject';
}
export const admitted = (m: Machine, port: number, proto: 'tcp' | 'udp' = 'tcp', from = ''): boolean => verdict(m, port, proto, from) === 'allow';

// Reaching another computer.
// `port`: the port at that computer, when a tunnel led there from another one.
export type Reach = { ok: true; machine?: Machine; outside?: Outside; far?: Far; ip: string; port?: number } | { ok: false; why: 'dns' | 'route' | 'down' | 'timeout' | 'refused'; ip?: string; far?: true };
// What answers for a cluster of containers (../kube) at the addresses of its nodes and its load balancers: the certificate it shows for a name (null: it
// speaks no TLS there), and its page. `FAR` is empty until a cluster is loaded; an entry says null of an address that is none of its own.
export interface FarPage { status: number; reason: string; headers: [string, string][]; body: string; wait?: number }
export interface Far { cert: (host: string) => { subject: string; issuer: string } | null; page: (asked: { method: string; path: string; host: string; headers: [string, string][]; secure: boolean }) => FarPage | null }
export const FAR: ((m: Machine, ip: string, port: number | undefined, proto: 'tcp' | 'udp') => { ok: true; far: Far; machine?: Machine } | { ok: false; why: 'refused' | 'timeout'; far: true } | null)[] = [];
const number = (ip: string) => ip.split('.').reduce((n, part) => n * 256 + Number(part), 0);
export const inNetwork = (ip: string, cidr: string) => { const [base, bits] = cidr.split('/'); const size = 2 ** (32 - Number(bits ?? 32)); return Math.floor(number(ip) / size) === Math.floor(number(base) / size); };
export const isIp = (text: string) => /^\d{1,3}(\.\d{1,3}){3}$/.test(text) && text.split('.').every(part => Number(part) < 256);
// The address a name stands for: /etc/hosts first, then the name server (when one is set and can be reached).
export function lookup(m: Machine, name: string, { hosts = true } = {}): string | null {
  if (isIp(name)) return name;
  name = name.toLowerCase().replace(/\.$/, '');
  const found = lookupFull(m, name, hosts);
  if (found || name.includes('.')) return found;
  for (const domain of [...m.text('/etc/resolv.conf').matchAll(/^(?:search|domain)[ \t]+(.*)/gm)].flatMap(match => match[1].split(/\s+/))) { const full = domain && domain !== '.' ? lookupFull(m, `${name}.${domain}`, hosts) : null; if (full) return full; }
  return null;
}
// The name server that answers for this computer, if one can be reached: the router's, asked directly or by systemd-resolved.
export function nameServer(m: Machine): string | null {
  const resolved = findUnit(m, 'systemd-resolved');
  const works = (ip: string) => ip === '192.168.1.1' && route(m, ip) !== null;
  for (const ip of [...m.text('/etc/resolv.conf').matchAll(/^nameserver\s+(\S+)/gm)].map(match => match[1])) if (ip === '127.0.0.53' ? (!resolved || resolved.active === 'active') && net(m).dns.some(works) : works(ip)) return ip;
  return null;
}
function lookupFull(m: Machine, name: string, hosts: boolean): string | null {
  if (hosts) for (const line of m.text('/etc/hosts').split('\n')) { const [ip, ...names] = line.replace(/#.*/, '').trim().split(/\s+/); if (names.includes(name) && ip.includes('.')) return ip; }
  if (name === 'localhost') return '127.0.0.1';
  if (!nameServer(m)) return null;
  const machine = m.world.find(name.replace(/\.example\.lan$/, ''));
  if (machine && name.endsWith('.example.lan')) return address(machine);
  return OUTSIDE.find(host => host.names.includes(name))?.ip ?? null;
}
export const address = (m: Machine) => net(m).links.find(link => link.type !== 'loopback' && link.type !== 'dummy' && link.up && link.addresses.length)?.addresses[0].ip ?? '127.0.0.1';
export function route(m: Machine, ip: string): Route | null {
  const { routes, links } = net(m);
  if (inNetwork(ip, '127.0.0.0/8')) return { to: 'local', dev: 'lo' };
  const usable = routes.filter(entry => links.find(link => link.name === entry.dev)?.up);
  const near = usable.filter(entry => entry.to !== 'default' && inNetwork(ip, entry.to)).sort((a, b) => Number(b.to.split('/')[1] ?? 32) - Number(a.to.split('/')[1] ?? 32) || (a.metric ?? 0) - (b.metric ?? 0))[0];
  if (near) return near;
  const gateway = usable.filter(entry => entry.to === 'default').sort((a, b) => (a.metric ?? 0) - (b.metric ?? 0))[0];
  // A container goes out through the computer it runs on (./commands/container.ts).
  const docker = gateway?.via === '172.17.0.1' ? m.world.machines.find(other => other !== m && other.parts.has('docker') && (m.parts.get('container') as { host?: string } | undefined)?.host === other.hostname) : undefined;
  if (gateway && docker) { const way = route(docker, ip); return way && way.proto !== 'dead' ? gateway : { ...gateway, proto: 'dead' }; }
  return gateway && (!gateway.via || gateway.via === '192.168.1.1') ? gateway : gateway ? { ...gateway, proto: 'dead' } : null;
}
// Called when a computer is reached: a container's shared directories are brought up to date (./commands/container.ts).
export const ON_REACH: ((m: Machine) => void)[] = [];
export function reach(m: Machine, name: string, port?: number, proto: 'tcp' | 'udp' = 'tcp'): Reach {
  const ip = lookup(m, name);
  if (!ip) return { ok: false, why: 'dns' };
  const here = inNetwork(ip, '127.0.0.0/8') || net(m).links.some(link => link.addresses.some(a => a.ip === ip));
  if (here && net(m).links.some(link => link.type === 'loopback' && !link.up)) return { ok: false, why: 'timeout', ip };
  if (!here) { const way = route(m, ip); if (!way) return { ok: false, why: 'route', ip }; if (way.proto === 'dead') return { ok: false, why: m.world.machines.some(other => net(other).links.some(link => link.addresses.some(a => a.ip === way.via))) ? 'timeout' : 'route', ip }; }
  for (const ask of FAR) { const got = ask(m, ip, port, proto); if (got) return { ...got, ip }; }
  const machine = here ? m : m.world.machines.find(other => net(other).links.some(link => link.up && link.addresses.some(a => a.ip === ip)));
  if (machine) for (const fn of ON_REACH) fn(machine);
  if (machine) {
    if (port === undefined) return { ok: true, machine, ip };
    const word = here ? 'allow' : verdict(machine, port, proto, route(m, ip)?.src ?? address(m));
    if (word !== 'allow') return { ok: false, why: word === 'drop' ? 'timeout' : machine.distro === 'rhel' ? 'route' : 'refused', ip };
    const open = listening(machine).some(entry => entry.port === port && entry.proto === proto && (!entry.addr || /^(0\.0\.0\.0|\*|::)$/.test(entry.addr) || (entry.addr === '[::]' && here) || entry.addr.replace(/%.*/, '') === ip || (entry.addr === 'localhost' && ip === '127.0.0.1')));
    const via = open ? listeners(machine).find(one => one.via && one.port === port && one.proto === proto && machine.procs.has(one.pid))?.via : undefined, far = via && m.world.find(via.machine);
    if (via && far) { const end = reach(far, via.host, via.port); return end.ok ? { ...end, ip, port: end.port ?? via.port } : { ok: false, why: 'refused', ip }; }
    return open ? { ok: true, machine, ip } : { ok: false, why: 'refused', ip };
  }
  const outside = OUTSIDE.find(host => host.ip === ip);
  if (!outside) return { ok: false, why: route(m, ip)?.via ? 'timeout' : 'route', ip };
  return port === undefined || outside.ports.includes(port) ? { ok: true, outside, ip } : { ok: false, why: 'timeout', ip };
}

// Packages
export interface Package { name: string; version: string; arch: string; summary: string; section: string; size: number; installed: boolean; auto?: boolean; config?: boolean; depends: string[]; files: string[]; repo: string; maintainer?: string; installedAt?: number; upgrade?: string }
export interface Packages { list: Package[]; updated: number }
export const packages = (m: Machine): Packages => m.part('packages', () => ({ list: [], updated: 0 }));
export const findPackage = (m: Machine, name: string) => packages(m).list.find(entry => entry.name === name);
// What installing or removing a package does beyond its files (its service, its user): filled by ./commands/packages.ts.

// Who has logged in (last), who has failed to (lastb), and when the computer was started, oldest first. A login still open has no
// `end`; `who` lists the shells that lead a session (a process of a terminal with s in its state) and finds `from` here by pid.
export interface Login { kind: 'user' | 'boot' | 'failed'; user: string; tty: string; from: string; at: number; end?: number; pid?: number; how?: 'down' | 'crash' }
export const logins = (m: Machine): Login[] => m.part('logins', () => ({ list: [] as Login[] })).list;
