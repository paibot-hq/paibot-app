// What the network commands share: changing addresses and routes as the kernel does, the settings behind them (netplan with
// systemd-networkd on Ubuntu, NetworkManager's profiles), names, and the files that hold all this. What is only typed (ip addr add)
// lives in state.ts's `net` and is gone after a reboot, when `configureNetwork` builds it again from the files.
import { ROOT } from '../vfs.ts';
import type { Machine } from '../machine.ts';
import { address, addUnit, findUnit, firewall, inNetwork, isIp, listeners, log, lookup, nameServer, net, ON_BOOT, OUTSIDE, reach, route, startUnit, UNIT_CHECKS, type Address, type Link, type Reach, type Route } from '../state.ts';
import { Usage, type Ctx } from '../shell.ts';
import { prepare } from '../world.ts';
import { readNetplan, writeNetplan, YamlError, type Netplan, type Plan } from './net-yaml.ts';

export const root = (ctx: Ctx) => ctx.sh.cred.uid === 0;
export const cannot = (ctx: Ctx, option: string) => new Usage(`${ctx.name}: ${option}: このオプションは練習用の環境では使えません\n`, 2);
export const say = (text: string, status = 1) => new Usage(text, status);
const GATEWAY = '192.168.1.1';

// Addresses
export const linkOf = (m: Machine, name: string): Link | undefined => net(m).links.find(link => link.name === name);
export const isPrefix = (text: string) => { const [ip, bits, more] = text.split('/'); return more === undefined && isIp(ip) && (bits === undefined || (/^\d+$/.test(bits) && Number(bits) <= 32)); };
const toNumber = (ip: string) => ip.split('.').reduce((n, part) => n * 256 + Number(part), 0);
const toIp = (n: number) => [24, 16, 8, 0].map(shift => Math.floor(n / 2 ** shift) % 256).join('.');
export const networkOf = (ip: string, prefix: number) => { const size = 2 ** (32 - prefix); return toIp(Math.floor(toNumber(ip) / size) * size); };
export const broadcastOf = (ip: string, prefix: number) => { const size = 2 ** (32 - prefix); return toIp(Math.floor(toNumber(ip) / size) * size + size - 1); };
export const maskBits = (mask: string) => toNumber(mask).toString(2).replace(/0/g, '').length;
export const maskOf = (prefix: number) => toIp(2 ** 32 - 2 ** (32 - prefix));
// The link-local IPv6 address a network card gives itself from its MAC address.
export function linkLocal(mac: string): string {
  const b = mac.split(':').map(part => parseInt(part, 16));
  return `fe80::${[[b[0] ^ 2, b[1]], [b[2], 0xff], [0xfe, b[3]], [b[4], b[5]]].map(([high, low]) => (high * 256 + low).toString(16)).join(':')}`;
}
export const secondary = (link: Link, a: Address) => link.addresses.slice(0, link.addresses.indexOf(a)).some(other => other.prefix === a.prefix && inNetwork(a.ip, `${other.ip}/${other.prefix}`));

export function addAddress(m: Machine, link: Link, a: Address) {
  link.addresses.push(a);
  if (link.up) connected(m, link, a);
}
// The route to the network an address is in, which comes with it.
function connected(m: Machine, link: Link, a: Address) {
  if (a.prefix === 32 || link.type === 'loopback' || secondary(link, a)) return;
  net(m).routes.push({ to: `${networkOf(a.ip, a.prefix)}/${a.prefix}`, dev: link.name, proto: 'kernel', src: a.ip, ...(a.metric !== undefined && { metric: a.metric }) });
}
export function removeAddress(m: Machine, link: Link, a: Address) {
  const { routes } = net(m), first = !secondary(link, a);
  link.addresses = link.addresses.filter(other => other !== a);
  net(m).routes = link.addresses.length || link.type === 'loopback' ? routes.filter(entry => entry.src !== a.ip) : routes.filter(entry => entry.dev !== link.name);
  // The next address in the same network takes its place.
  const next = first && link.addresses.find(other => other.prefix === a.prefix && inNetwork(other.ip, `${a.ip}/${a.prefix}`));
  if (next && link.up) connected(m, link, next);
}
export const dummyLink = (m: Machine, name: string): Link => ({ name, mac: `${[0, 1, 2, 3, 4, 5].map(i => (i ? Math.floor(m.world.random() * 256) : Math.floor(m.world.random() * 64) * 4 + 2).toString(16).padStart(2, '0')).join(':')}`, type: 'dummy', up: false, addresses: [], mtu: 1500 });
export function flush(m: Machine, link: Link) { link.addresses = []; net(m).routes = net(m).routes.filter(entry => entry.dev !== link.name); }
export function setLink(m: Machine, link: Link, up: boolean) {
  if (link.up === up) return;
  link.up = up; link.bare = false;
  if (!up) {
    net(m).routes = net(m).routes.filter(entry => entry.dev !== link.name);
    log(m, 'kernel', `${link.name}: Link is Down`, { facility: 'kern' });
    if (managerOf(m, link.name) === 'networkd') flush(m, link);
    setDns(m, link.name, [], []);
    return;
  }
  log(m, 'kernel', `${link.name}: Link is Up - 1Gbps/Full - flow control: RX/TX`, { facility: 'kern' });
  for (const a of link.addresses) connected(m, link, a);
  settle(m, link);
}
// The computer's network manager sees a link come up, and sets it as its settings say.
function settle(m: Machine, link: Link) {
  if (link.type === 'loopback') return;
  const by = managerOf(m, link.name);
  if (by === 'networkd') applyPlan(m, link, planFor(plans(m), link)!);
  else if (by === 'NetworkManager') { const profile = activeProfile(m, link.name); if (profile) activate(m, profile, link); else autoconnect(m, link); }
}
export const routeOrder = (a: Route, b: Route) => {
  const key = (r: Route) => r.to === 'default' ? [0, 0] : [toNumber(r.to.split('/')[0]), Number(r.to.split('/')[1] ?? 32)];
  const [x, y] = [key(a), key(b)];
  return x[0] - y[0] || (x[0] === 0 ? 0 : y[1] - x[1]) || (a.metric ?? 0) - (b.metric ?? 0);
};

// The name servers of each link, and the resolv.conf made from them.
interface Settings { plan: Netplan; dns: Record<string, { servers: string[]; search: string[] }>; seen: number;
  // What a card's name servers were before resolvectl changed them.
  before?: Record<string, { servers: string[]; search: string[] }> }
const settings = (m: Machine): Settings => m.part('settings', () => ({ plan: { ethernets: {}, others: [], notes: [] }, dns: {}, seen: 0 }));
export const dnsOf = (m: Machine, dev: string) => settings(m).dns[dev] ?? { servers: [], search: [] };
export function setDns(m: Machine, dev: string, servers: string[], search: string[], typed = false) {
  const all = settings(m).dns, before = settings(m).before ??= {};
  if (!typed) delete before[dev]; else before[dev] ??= dnsOf(m, dev);
  if (servers.length || search.length) all[dev] = { servers, search }; else delete all[dev];
  net(m).dns = Object.values(all).flatMap(entry => entry.servers); net(m).search = Object.values(all).flatMap(entry => entry.search).filter(name => !name.startsWith('~'));
  resolvConf(m);
}
export function revertDns(m: Machine, dev: string) { const was = settings(m).before?.[dev]; if (was) setDns(m, dev, was.servers, was.search); }
const stub = (mode: 'stub' | 'full') => `# This is /run/systemd/resolve/${mode === 'stub' ? 'stub-' : ''}resolv.conf managed by man:systemd-resolved(8).
# Do not edit.
#
# This file might be symlinked as /etc/resolv.conf. If you're looking at
# /etc/resolv.conf and seeing this text, you have followed the symlink.
#
${mode === 'stub' ? `# This is a dynamic resolv.conf file for connecting local clients to the
# internal DNS stub resolver of systemd-resolved. This file lists all
# configured search domains.
#
# Run "resolvectl status" to see details about the uplink DNS servers
# currently in use.
#
` : `# This is a dynamic resolv.conf file for connecting local clients directly to
# all known uplink DNS servers. This file lists all configured search domains.
#
`}# Third party programs should typically not access this file directly, but only
# through the symlink at /etc/resolv.conf. To manage man:resolv.conf(5) in a
# different way, replace this symlink by a static file or a different symlink.
#
# See man:systemd-resolved.service(8) for details about the supported modes of
# operation for /etc/resolv.conf.

`;
function resolvConf(m: Machine) {
  const { dns, search } = net(m);
  if (m.distro === 'ubuntu') {
    const names = `search ${search.join(' ') || '.'}\n`;
    m.put('/run/systemd/resolve/stub-resolv.conf', `${stub('stub')}nameserver 127.0.0.53\noptions edns0 trust-ad\n${names}`);
    m.put('/run/systemd/resolve/resolv.conf', `${stub('full')}${dns.length ? dns.map(ip => `nameserver ${ip}\n`).join('') : '# No DNS servers known.\n'}${names}`);
  } else m.put('/etc/resolv.conf', `# Generated by NetworkManager\n${search.length ? `search ${search.join(' ')}\n` : ''}${dns.map(ip => `nameserver ${ip}\n`).join('')}`);
}

// Names
const hostsLine = (m: Machine, test: (ip: string, names: string[]) => boolean) => m.text('/etc/hosts').split('\n').map(line => line.replace(/#.*/, '').trim().split(/\s+/)).find(([ip, ...names]) => names.length > 0 && test(ip, names));
// The name in full, as programs show it (/etc/hosts: the first name of the line).
export function canonical(m: Machine, name: string): string {
  if (isIp(name)) return name;
  const line = hostsLine(m, (ip, names) => ip.includes('.') && names.includes(name));
  if (line) return line[1];
  if (name.includes('.')) return name;
  return net(m).search.map(domain => `${name}.${domain}`).find(full => lookup(m, full)) ?? name;
}
// The name of an address.
export const dnsName = (m: Machine, ip: string): string | null => { const machine = m.world.machines.find(other => address(other) === ip); return machine ? `${machine.hostname.split('.')[0]}.example.lan` : OUTSIDE.find(host => host.ip === ip)?.names[0] ?? null; };
export const reverse = (m: Machine, ip: string): string | null => hostsLine(m, own => own === ip)?.[1] ?? (nameServer(m) ? dnsName(m, ip) : null);
// Why a name has no address: no server to ask (or a name of one word, which systemd-resolved does not ask about), or it does not exist.
export const nameTrouble = (m: Machine, name: string) => !nameServer(m) || (!name.includes('.') && nameServer(m) === '127.0.0.53' && !net(m).search.length) ? 'Temporary failure in name resolution' : 'Name or service not known';

// The name of a port in /etc/services.
export function serviceName(m: Machine, port: number, proto: string): string | null {
  for (const line of m.text('/etc/services').split('\n')) { const found = /^([\w.+-]+)\s+(\d+)\/(\w+)/.exec(line); if (found && Number(found[2]) === port && found[3] === proto) return found[1]; }
  return null;
}
export function servicePort(m: Machine, name: string, proto = 'tcp'): number | null {
  if (/^\d+$/.test(name)) return Number(name) <= 65535 ? Number(name) : null;
  for (const line of m.text('/etc/services').split('\n')) { const found = /^([\w.+-]+)\s+(\d+)\/(\w+)([^#]*)/.exec(line); if (found && found[3] === proto && (found[1] === name || found[4].trim().split(/\s+/).includes(name))) return Number(found[2]); }
  return null;
}

// The way to an address, one router after another, the host itself last.
const ROUTERS = [GATEWAY, '203.0.113.1', '203.0.113.5', '203.0.113.9', '203.0.113.13', '203.0.113.17'];
export const hopsTo = (ip: string): string[] => { const hops = OUTSIDE.find(host => host.ip === ip)?.hops ?? 1; return [...ROUTERS.slice(0, hops - 1), ip]; };
export const isHere = (m: Machine, ip: string) => inNetwork(ip, '127.0.0.0/8') || net(m).links.some(link => link.addresses.some(a => a.ip === ip));
// About how long a packet takes there and back, in milliseconds.
export const delay = (m: Machine, ip: string) => (isHere(m, ip) ? 0.03 : ip.startsWith('192.168.1.') ? 0.35 : 1.8 * (OUTSIDE.find(host => host.ip === ip)?.hops ?? 6)) * (0.85 + m.world.random() * 0.4);
export const sourceFor = (m: Machine, ip: string): string => { if (isHere(m, ip)) return ip; const way = route(m, ip); if (way?.src) return way.src; const link = way && linkOf(m, way.dev); return (link?.addresses.find(a => inNetwork(way!.via ?? ip, `${a.ip}/${a.prefix}`)) ?? link?.addresses[0])?.ip ?? address(m); };

// Neighbours: which card answers for an address on the same network.
export interface Neighbour { ip: string; dev: string; mac?: string; at: number; fixed?: boolean }
export const neighbours = (m: Machine): { list: Neighbour[] } => m.part('neighbours', () => ({ list: m.hostname === 'pc01' || m.hostname === 'server01' ? [{ ip: GATEWAY, dev: net(m).links[1].name, mac: '52:54:00:12:34:01', at: m.bootedAt }] : [] }));
const macOf = (m: Machine, ip: string) => ip === GATEWAY ? '52:54:00:12:34:01' : m.world.machines.flatMap(other => net(other).links).find(link => link.up && link.type !== 'loopback' && link.addresses.some(a => a.ip === ip))?.mac;
// Tries the link to an address: 'net' when no route leads there, 'host' when nobody answers on the way.
export function arp(m: Machine, ip: string): 'ok' | 'net' | 'host' {
  if (isHere(m, ip)) return 'ok';
  const way = route(m, ip);
  if (!way) return 'net';
  const next = way.via ?? ip, mac = macOf(m, next), table = neighbours(m);
  const known = table.list.find(entry => entry.ip === next && entry.dev === way.dev);
  if (known?.fixed) return known.mac === mac ? 'ok' : 'host';
  table.list = [{ ip: next, dev: way.dev, mac, at: m.now() }, ...table.list.filter(entry => entry !== known)];
  return mac ? 'ok' : 'host';
}
export type Contact = Reach & { trouble?: 'net' | 'host' };
// Opens a connection (or only looks whether the host is there), waiting as long as the real one would take to fail.
export async function contact(ctx: Ctx, name: string, port?: number, { proto = 'tcp', most = Infinity, quick = false }: { proto?: 'tcp' | 'udp'; most?: number; quick?: boolean } = {}): Promise<Contact> {
  const found: Contact = reach(ctx.m, name, port, proto);
  if (found.ip && !found.far) { const link = arp(ctx.m, found.ip); if (link !== 'ok') { found.trouble = link; found.ok = false; } else if (!found.ok && found.why === 'route') found.trouble = 'host'; }
  if (found.ok || quick) return found;
  const seconds = found.why === 'timeout' ? 134.6 : found.trouble === 'host' && arp(ctx.m, found.ip!) === 'host' ? 3.06 : 0;
  if (!found.ok && found.why === 'timeout' && found.ip) blocked(ctx.m, found.ip, port ?? 0, proto);
  if (seconds > most) { await ctx.sh.wait(most); return { ok: false, why: 'timeout', ip: found.ip }; }
  if (seconds) await ctx.sh.wait(seconds);
  return found;
}

// The line ufw leaves in the log of the computer that dropped a packet.
function blocked(from: Machine, ip: string, port: number, proto: 'tcp' | 'udp') {
  const m = from.world.machines.find(other => net(other).links.some(link => link.addresses.some(a => a.ip === ip))), fw = m && firewall(m);
  if (!m || !fw?.on || fw.kind !== 'ufw' || fw.logging === 'off' || !port) return;
  const link = net(m).links.find(entry => entry.addresses.some(a => a.ip === ip))!, near = sourceFor(from, ip);
  log(m, 'kernel', `[UFW BLOCK] IN=${link.name} OUT= MAC=${link.mac}:${macOf(from, near) ?? '52:54:00:12:34:01'}:08:00 SRC=${near} DST=${ip} LEN=60 TOS=0x00 PREC=0x00 TTL=64 ID=${Math.floor(m.world.random() * 65536)} DF PROTO=${proto.toUpperCase()} SPT=${32768 + Math.floor(m.world.random() * 28000)} DPT=${port} ${proto === 'tcp' ? 'WINDOW=64240 RES=0x00 SYN URGP=0' : 'LEN=40'}`, { facility: 'kern', priority: 4 });
}

// systemd-networkd and netplan
export class PlanFault extends Error {}
export const plans = (m: Machine): Netplan => settings(m).plan;
export function loadPlans(m: Machine, uid = 0): Netplan {
  const plan: Netplan = { ethernets: {}, others: [], notes: [] };
  const found = new Map<string, string>();
  for (const dir of ['/lib/netplan', '/etc/netplan', '/run/netplan']) { const node = m.fs.has(dir); if (node?.type === 'd') for (const name of m.fs.list(node)) if (name.endsWith('.yaml')) found.set(name, `${dir}/${name}`); }
  for (const name of [...found.keys()].sort()) {
    const path = found.get(name)!, node = m.fs.has(path);
    if (node?.type !== 'f') continue;
    if (uid !== 0 && !m.fs.can(node, 4, { uid, gid: uid, groups: [uid] })) throw new PlanFault(`Cannot open ${path}: Permission denied`);
    if (node.mode & 0o077) plan.notes.push(`Permissions for ${path} are too open. Netplan configuration should NOT be accessible by others.`);
    try { readNetplan(plan, path, m.fs.text(node)); } catch (error) { if (error instanceof YamlError) throw new PlanFault(error.message); throw error; }
  }
  return plan;
}
export const planFor = (plan: Netplan, link: Link): Plan | undefined => Object.values(plan.ethernets).find(def => def.mac ? def.mac.toLowerCase() === link.mac : (def.name ?? def.id) === link.name);
const rendererOf = (plan: Netplan, def?: Plan) => def?.renderer ?? plan.renderer ?? 'networkd';
export interface Nm { profiles: Profile[]; active: Record<string, string>; managed: Record<string, boolean>; held: string[]; networking: boolean; wifi: boolean; seen: number; paths: number }
export const nm = (m: Machine): Nm => m.part('nm', () => ({ profiles: [], active: {}, managed: {}, held: [], networking: true, wifi: true, seen: 0, paths: 2 }));
export const nmRuns = (m: Machine) => (findUnit(m, 'NetworkManager')?.active ?? 'active') === 'active';
export function managerOf(m: Machine, dev: string): 'networkd' | 'NetworkManager' | null {
  const plan = plans(m), link = linkOf(m, dev), def = link && planFor(plan, link);
  if (!link || link.type === 'loopback') return null;
  if (def && rendererOf(plan, def) === 'networkd') return 'networkd';
  if (nm(m).managed[dev] === false || !nm(m).networking || !nmRuns(m)) return null;
  return m.distro === 'rhel' || nm(m).managed[dev] || rendererOf(plan, def) === 'NetworkManager' ? 'NetworkManager' : null;
}
// What the router's DHCP server gives this card, when it can be reached.
export function lease(m: Machine, link: Link): Address | null {
  if (!link.up || link.type === 'bridge' || link.type === 'dummy') return null;
  const last = parseInt(link.mac.slice(-2), 10);
  return { ip: `192.168.1.${last === 10 || last === 20 ? last : 100 + parseInt(link.mac.slice(-2), 16) % 50}`, prefix: 24, dynamic: true, since: m.now() };
}
function applyPlan(m: Machine, link: Link, def: Plan) {
  flush(m, link);
  link.up = true; link.bare = false;
  if (def.mtu) link.mtu = def.mtu;
  const dev = link.name;
  const dns = [...def.dns], got = def.dhcp4 ? lease(m, link) : null;
  for (const text of def.addresses) { const [ip, bits] = text.split('/'); if (isIp(ip)) addAddress(m, link, { ip, prefix: Number(bits), brd: true }); }
  if (got) {
    const { over = {} } = def, metric = Number(over['route-metric'] ?? 100);
    addAddress(m, link, { ...got, metric, brd: true });
    if (over['use-routes'] !== 'false') net(m).routes.push({ to: 'default', via: GATEWAY, dev, proto: 'dhcp', src: got.ip, metric }, { to: GATEWAY, dev, proto: 'dhcp', src: got.ip, metric });
    if (over['use-dns'] !== 'false') dns.push(...[GATEWAY].filter(ip => !dns.includes(ip)));
    log(m, 'systemd-networkd', `${dev}: DHCPv4 address ${got.ip}/24, gateway ${GATEWAY} acquired from ${GATEWAY}`, { unit: 'systemd-networkd.service', pid: findUnit(m, 'systemd-networkd')?.pid });
  }
  for (const entry of [...def.routes, ...(def.gateway4 ? [{ to: 'default', via: def.gateway4 }] : [])]) {
    // A gateway out of reach is left out, as networkd only logs that it can't be set.
    if (!isIp(entry.to.split('/')[0]) && entry.to !== 'default') continue;
    if (entry.via && !entry.onlink && !link.addresses.some(a => inNetwork(entry.via!, `${a.ip}/${a.prefix}`))) { log(m, 'systemd-networkd', `${dev}: Could not set route: Nexthop has invalid gateway. Network is unreachable`, { priority: 4, unit: 'systemd-networkd.service' }); continue; }
    if (!entry.via && entry.to === 'default') continue;
    net(m).routes.push({ to: entry.to === 'default' || entry.to.includes('/') ? entry.to : `${entry.to}/32`, via: entry.via, dev, proto: 'static', ...(entry.metric !== undefined && { metric: entry.metric }), ...(entry.onlink && { onlink: true }) });
  }
  setDns(m, dev, dns, def.search);
}
// `netplan apply`: hands the settings to the program each of them names.
export function applyPlans(m: Machine, plan: Netplan) {
  settings(m).plan = plan;
  if (m.distro === 'ubuntu') loadProfiles(m);
  for (const link of net(m).links) {
    if (link.type === 'loopback') continue;
    const by = managerOf(m, link.name), def = planFor(plan, link);
    if (by === 'networkd') { delete nm(m).active[link.name]; applyPlan(m, link, def!); }
    else if (by === 'NetworkManager') { nm(m).held = nm(m).held.filter(dev => dev !== link.name); delete nm(m).active[link.name]; link.up = true; autoconnect(m, link); }
  }
}

// NetworkManager's profiles ("connections"): from its own files, from netplan's on Ubuntu, or made for a card that has none.
export interface Profile { name: string; uuid: string; type: 'ethernet' | 'loopback' | 'wifi' | 'bridge'; dev: string; set: Record<string, string>; from: 'auto' | 'netplan' | 'file'; path: string; used: number }
const KEYFILES = '/etc/NetworkManager/system-connections';
export const newUuid = (m: Machine) => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => (c === 'x' ? Math.floor(m.world.random() * 16) : 8 + Math.floor(m.world.random() * 4)).toString(16));
const nameUuid = (text: string) => { let h = 7, out = ''; for (let i = 0; out.length < 32; i++) { h = (h * 31 + text.charCodeAt(i % text.length) + i) % 4294967291; out += h.toString(16).padStart(8, '0').slice(-4); } return `${out.slice(0, 8)}-${out.slice(8, 12)}-3${out.slice(13, 16)}-b${out.slice(17, 20)}-${out.slice(20, 32)}`; };
const AUTO_UUID: Record<string, string> = { '52:54:00:12:34:10': '9665bb27-bb57-3302-9942-d14f61351905' };
const NETPLAN_UUID: Record<string, string> = { enp0s3: '1eef7e45-3b9d-3043-bee3-fc5925c90273' };
export const commas = (text: string) => text.split(/[\s,;]+/).filter(Boolean);

function fromPlan(def: Plan): Profile {
  const pass = def.nm?.pass ?? {}, set: Record<string, string> = {};
  const gateway = def.gateway4 ?? def.routes.find(entry => entry.to === 'default')?.via ?? /,([\d.]+)$/.exec(pass['ipv4.address1'] ?? '')?.[1];
  const addresses = def.addresses.filter(address => isPrefix(address));
  set['ipv4.method'] = def.dhcp4 ? 'auto' : pass['ipv4.method'] ?? (addresses.length ? 'manual' : 'auto');
  if (addresses.length) set['ipv4.addresses'] = addresses.join(', ');
  if (gateway) set['ipv4.gateway'] = gateway;
  if (def.dns.length) set['ipv4.dns'] = def.dns.join(',');
  if (def.search.length) set['ipv4.dns-search'] = def.search.join(',');
  const more = def.routes.filter(entry => entry.to !== 'default' && entry.via);
  if (more.length) set['ipv4.routes'] = more.map(entry => `${entry.to} ${entry.via}`).join(', ');
  if (def.mtu) set['802-3-ethernet.mtu'] = String(def.mtu);
  for (const [key, value] of Object.entries(pass)) if (/^(connection\.autoconnect(-priority)?|ipv6\.method)$/.test(key)) set[key] = value === 'false' ? 'no' : value === 'true' ? 'yes' : value;
  return { name: def.nm?.name ?? `netplan-${def.id}`, uuid: def.nm?.uuid ?? NETPLAN_UUID[def.id] ?? nameUuid(def.id), type: 'ethernet', dev: def.mac || def.name === '*' ? '' : def.name ?? def.id, set, from: 'netplan', path: `/run/NetworkManager/system-connections/netplan-${def.id}${def.nm?.name ? `-${def.nm.name}` : ''}.nmconnection`, used: 0 };
}
function fromKeyfile(path: string, text: string): Profile | null {
  const values: Record<string, string> = {};
  let section = '';
  for (const line of text.split('\n')) {
    const head = /^\s*\[(.+)\]\s*$/.exec(line), pair = /^\s*([^#;=\s][^=]*?)\s*=\s*(.*?)\s*$/.exec(line);
    if (head) section = head[1]; else if (pair) values[`${section}.${pair[1]}`] = pair[2];
  }
  const name = values['connection.id'], kind = values['connection.type'];
  if (!name || !kind) return null;
  const set: Record<string, string> = {}, addresses: string[] = [], routes: string[] = [];
  for (const [key, value] of Object.entries(values)) {
    if (/^ipv4\.address(es)?\d*$/.test(key)) { const [first, gateway] = value.split(','); addresses.push(first); if (gateway) set['ipv4.gateway'] = gateway; }
    else if (/^ipv4\.route\d+$/.test(key)) routes.push(value.replace(',', ' '));
    else if (key === 'ipv4.dns' || key === 'ipv4.dns-search') set[key] = commas(value).join(',');
    else if (/^(ipv4|ipv6)\./.test(key)) set[key] = value;
    else if (/^connection\.(autoconnect|autoconnect-priority|zone)$/.test(key)) set[key] = value === 'false' ? 'no' : value === 'true' ? 'yes' : value;
    else if (/^(ethernet|802-3-ethernet)\.mtu$/.test(key)) set['802-3-ethernet.mtu'] = value;
  }
  if (addresses.length) set['ipv4.addresses'] = addresses.join(', ');
  if (routes.length) set['ipv4.routes'] = routes.join(', ');
  return { name, uuid: values['connection.uuid'] ?? nameUuid(path), type: kind.includes('wireless') || kind === 'wifi' ? 'wifi' : kind === 'bridge' ? 'bridge' : 'ethernet', dev: values['connection.interface-name'] ?? '', set, from: 'file', path, used: Number(values['connection.timestamp'] ?? 0) };
}
// Reads the profiles again from the files, keeping those that only live in memory.
export function loadProfiles(m: Machine) {
  const state = nm(m), list: Profile[] = [];
  const dir = m.fs.has(KEYFILES);
  if (dir?.type === 'd') for (const name of m.fs.list(dir)) {
    const node = m.fs.has(`${KEYFILES}/${name}`);
    // Files others could read are refused, since they may hold passwords.
    if (node?.type !== 'f' || name.startsWith('.') || (node.mode & 0o077) || node.uid !== 0) continue;
    const profile = fromKeyfile(`${KEYFILES}/${name}`, m.fs.text(node));
    if (profile) list.push(profile);
  }
  if (m.distro === 'ubuntu') { const plan = plans(m); for (const def of Object.values(plan.ethernets)) if (rendererOf(plan, def) === 'NetworkManager') list.push(fromPlan(def)); }
  for (const old of state.profiles) { const same = list.find(profile => profile.uuid === old.uuid); if (same) same.used = Math.max(same.used, old.used); else if (old.from === 'auto') list.push(old); }
  state.profiles = list;
  for (const [dev, uuid] of Object.entries(state.active)) if (!list.some(profile => profile.uuid === uuid)) delete state.active[dev];
}
export const get = (profile: Profile, key: string, fallback = '') => profile.set[key] || fallback;
export function saveProfile(m: Machine, profile: Profile) {
  const { set } = profile, addresses = get(profile, 'ipv4.addresses').split(/,\s*/).filter(Boolean), gateway = get(profile, 'ipv4.gateway');
  const routes = get(profile, 'ipv4.routes').split(/,\s*/).filter(Boolean);
  if (m.distro === 'rhel') {
    const { fs } = m;
    fs.mkdirp(KEYFILES);
    const path = profile.path.startsWith(KEYFILES) ? profile.path : `${KEYFILES}/${profile.name.replace(/\//g, '_')}.nmconnection`;
    const ip = [...addresses.map((entry, i) => `address${i + 1}=${entry}${i === 0 && gateway ? `,${gateway}` : ''}`), ...(set['ipv4.dns'] ? [`dns=${commas(set['ipv4.dns']).join(';')};`] : []), ...(set['ipv4.dns-search'] ? [`dns-search=${commas(set['ipv4.dns-search']).join(';')};`] : []),
      ...['ignore-auto-dns', 'may-fail', 'never-default', 'route-metric'].filter(key => set[`ipv4.${key}`]).map(key => `${key}=${set[`ipv4.${key}`].replace(/^yes$/, 'true').replace(/^no$/, 'false')}`), `method=${get(profile, 'ipv4.method', 'auto')}`, ...routes.map((entry, i) => `route${i + 1}=${entry.replace(/\s+/, ',')}`)];
    m.put(path, `[connection]\nid=${profile.name}\nuuid=${profile.uuid}\ntype=${profile.type}\n${set['connection.autoconnect'] === 'no' ? 'autoconnect=false\n' : ''}${set['connection.autoconnect-priority'] ? `autoconnect-priority=${set['connection.autoconnect-priority']}\n` : ''}${profile.dev ? `interface-name=${profile.dev}\n` : ''}${set['connection.zone'] ? `zone=${set['connection.zone']}\n` : ''}\n[ethernet]\n${set['802-3-ethernet.mtu'] ? `mtu=${set['802-3-ethernet.mtu']}\n` : ''}\n[ipv4]\n${ip.join('\n')}\n\n[ipv6]\naddr-gen-mode=${set['ipv6.addr-gen-mode'] || 'default'}\nmethod=${get(profile, 'ipv6.method', 'auto')}\n\n[proxy]\n`, { mode: 0o600 });
    profile.path = path; profile.from = 'file';
    return;
  }
  // On Ubuntu NetworkManager keeps them with netplan's.
  const id = `NM-${profile.uuid}`, method = get(profile, 'ipv4.method', 'auto');
  const pass: Record<string, string> = { ...(set['connection.autoconnect'] === 'no' && { 'connection.autoconnect': 'false' }), ...(set['connection.autoconnect-priority'] && { 'connection.autoconnect-priority': set['connection.autoconnect-priority'] }), 'ethernet._': '', ...(gateway && { 'ipv4.address1': `${addresses[0]},${gateway}` }), ...(method !== 'auto' && gateway && { 'ipv4.method': method }), 'ipv6.addr-gen-mode': 'default', 'ipv6.ip6-privacy': '-1', 'proxy._': '' };
  const def: Plan = { id, renderer: 'NetworkManager', name: profile.dev || '*', addresses, dns: commas(set['ipv4.dns'] ?? ''), search: commas(set['ipv4.dns-search'] ?? ''), routes: routes.map(entry => { const [to, via] = entry.split(/\s+/); return { to, via }; }), ...(method === 'auto' && { dhcp4: true }), ...(get(profile, 'ipv6.method', 'auto') === 'auto' && { dhcp6: true }), ...(set['802-3-ethernet.mtu'] && { mtu: Number(set['802-3-ethernet.mtu']) }), extra: [['wakeonlan', 'true']], nm: { uuid: profile.uuid, name: profile.name, pass } };
  // One that came from a file written by hand is changed there.
  const old = Object.values(plans(m).ethernets).find(entry => fromPlan(entry).uuid === profile.uuid);
  m.put(`/etc/netplan/90-NM-${profile.uuid}.yaml`, writeNetplan({ version: 2, ethernets: { [old && !old.nm ? old.id : id]: old && !old.nm ? { ...def, id: old.id, renderer: undefined, name: undefined, nm: undefined, extra: [] } : def }, others: [], notes: [] }), { mode: 0o600 });
  profile.from = 'netplan'; profile.path = `/run/NetworkManager/system-connections/netplan-${id}-${profile.name}.nmconnection`;
  plans(m).ethernets[old && !old.nm ? old.id : id] = def;
}
export function deleteProfile(m: Machine, profile: Profile) {
  const state = nm(m);
  if (m.distro === 'ubuntu') {
    const plan = plans(m);
    for (const [id, def] of Object.entries(plan.ethernets)) if (fromPlan(def).uuid === profile.uuid) delete plan.ethernets[id];
    if (m.fs.has(`/etc/netplan/90-NM-${profile.uuid}.yaml`)) m.fs.unlink(`/etc/netplan/90-NM-${profile.uuid}.yaml`, ROOT);
  } else if (m.fs.has(profile.path)) m.fs.unlink(profile.path, ROOT);
  state.profiles = state.profiles.filter(other => other !== profile);
  const dev = Object.keys(state.active).find(name => state.active[name] === profile.uuid);
  if (dev) deactivate(m, dev);
}
export const activeProfile = (m: Machine, dev: string): Profile | undefined => nm(m).profiles.find(profile => profile.uuid === nm(m).active[dev]);
export function activate(m: Machine, profile: Profile, link: Link) {
  const state = nm(m), dev = link.name, method = get(profile, 'ipv4.method', 'auto');
  flush(m, link);
  link.up = true; link.bare = false;
  state.active[dev] = profile.uuid; state.held = state.held.filter(name => name !== dev); state.paths++;
  profile.used = Math.floor(m.now() / 1000);
  link.mtu = Number(get(profile, '802-3-ethernet.mtu')) || 1500;
  const metric = Number(get(profile, 'ipv4.route-metric')) > 0 ? Number(profile.set['ipv4.route-metric']) : link.type === 'wifi' ? 600 : 100;
  const got = method === 'auto' ? lease(m, link) : null, never = get(profile, 'ipv4.never-default') === 'yes';
  if (got) {
    addAddress(m, link, { ...got, noprefixroute: true, brd: true });
    net(m).routes.at(-1)!.metric = metric;
    if (!never) net(m).routes.push({ to: 'default', via: GATEWAY, dev, proto: 'dhcp', src: got.ip, metric });
    log(m, 'NetworkManager', `<info>  [${(m.now() / 1000).toFixed(4)}] dhcp4 (${dev}): state changed new lease, address=${got.ip}`, { unit: 'NetworkManager.service', pid: findUnit(m, 'NetworkManager')?.pid });
  }
  if (method === 'auto' || method === 'manual') {
    for (const text of get(profile, 'ipv4.addresses').split(/,\s*/).filter(Boolean)) {
      const [ip, bits = '32'] = text.split('/'), before = net(m).routes.length;
      addAddress(m, link, { ip, prefix: Number(bits), noprefixroute: true, brd: true });
      if (net(m).routes.length > before) net(m).routes.at(-1)!.metric = metric;
    }
    const via = get(profile, 'ipv4.gateway');
    if (via && !never && !got) net(m).routes.push({ to: 'default', via, dev, proto: 'static', metric });
    for (const entry of get(profile, 'ipv4.routes').split(/,\s*/).filter(Boolean)) { const [to, gateway, own] = entry.split(/\s+/); net(m).routes.push({ to: to.includes('/') ? to : `${to}/32`, via: gateway, dev, proto: 'static', metric: Number(own) || metric }); }
  }
  const dns = commas(get(profile, 'ipv4.dns'));
  if (got && get(profile, 'ipv4.ignore-auto-dns') !== 'yes') dns.push(...[GATEWAY].filter(ip => !dns.includes(ip)));
  setDns(m, dev, dns, commas(get(profile, 'ipv4.dns-search')));
  log(m, 'NetworkManager', `<info>  [${(m.now() / 1000).toFixed(4)}] device (${dev}): Activation: successful, device activated.`, { unit: 'NetworkManager.service', pid: findUnit(m, 'NetworkManager')?.pid });
}
export function deactivate(m: Machine, dev: string, hold = false) {
  const state = nm(m), link = linkOf(m, dev);
  delete state.active[dev];
  if (hold && !state.held.includes(dev)) state.held.push(dev);
  if (link) flush(m, link);
  setDns(m, dev, [], []);
}
// The best profile for a card that has nothing to do; a card without any gets one made for it.
export function autoconnect(m: Machine, link: Link, except = '') {
  const state = nm(m);
  if (!nmRuns(m) || state.active[link.name] || state.held.includes(link.name)) return;
  const fits = state.profiles.filter(profile => profile.type === link.type && (!profile.dev || profile.dev === link.name || profile.dev === '*'));
  if (!fits.length && link.type === 'ethernet') {
    const auto: Profile = { name: `Wired connection ${1 + state.profiles.filter(profile => profile.name.startsWith('Wired connection ')).length}`, uuid: AUTO_UUID[link.mac] ?? nameUuid(link.mac), type: 'ethernet', dev: link.name, set: { 'connection.autoconnect-priority': '-999' }, from: 'auto', path: `/run/NetworkManager/system-connections/Wired connection 1.nmconnection`, used: 0 };
    state.profiles.push(auto); fits.push(auto);
  }
  const rank = (profile: Profile) => Number(get(profile, 'connection.autoconnect-priority', '0'));
  const best = fits.filter(profile => profile.uuid !== except && get(profile, 'connection.autoconnect', 'yes') !== 'no').sort((a, b) => rank(b) - rank(a) || b.used - a.used)[0];
  if (best) activate(m, best, link);
}

// /etc/network/interfaces, for ifup and ifdown.
export interface Iface { name: string; family: string; method: string; options: [string, string][] }
export interface Interfaces { auto: string[]; ifaces: Iface[]; fault?: string }
export function readInterfaces(m: Machine, path = '/etc/network/interfaces', into: Interfaces = { auto: [], ifaces: [] }): Interfaces {
  let current: Iface | null = null;
  const lines = m.text(path).split('\n');
  for (let i = 0; i < lines.length && !into.fault; i++) {
    const start = i;
    let line = lines[i];
    while (line.endsWith('\\') && i + 1 < lines.length) line = line.slice(0, -1) + lines[++i];
    line = line.trim();
    if (!line || line.startsWith('#')) continue;
    const [word, ...rest] = line.split(/\s+/);
    const fault = (message: string) => { into.fault = `${path}:${start + 1}: ${message}`; };
    if (word === 'auto' || word.startsWith('allow-')) { current = null; into.auto.push(...rest); }
    else if (word === 'source') { current = null; for (const pattern of rest) { const [dir, glob] = [pattern.slice(0, pattern.lastIndexOf('/')), pattern.slice(pattern.lastIndexOf('/') + 1)], node = m.fs.has(dir); if (glob === '*' && node?.type === 'd') for (const name of m.fs.list(node)) readInterfaces(m, `${dir}/${name}`, into); else if (glob !== '*') readInterfaces(m, pattern, into); } }
    else if (word === 'source-directory') { current = null; const node = m.fs.has(rest[0] ?? ''); if (node?.type === 'd') for (const name of m.fs.list(node)) readInterfaces(m, `${rest[0]}/${name}`, into); }
    else if (word === 'mapping') current = null;
    else if (word === 'iface') {
      const [name, family, method] = rest;
      if (!name) return fault('too few parameters for iface line'), into;
      if (!family || !['inet', 'inet6'].includes(family)) return fault('unknown or no address type and no inherits keyword specified'), into;
      if (!['static', 'dhcp', 'loopback', 'manual', 'auto', 'ppp'].includes(method ?? '')) return fault('unknown or no method and no inherits keyword specified'), into;
      into.ifaces.push(current = { name, family, method, options: [] });
    } else if (!current) fault('misplaced option');
    else if (!rest.length) fault('option with empty value');
    else current.options.push([word, line.slice(word.length).trim()]);
  }
  return into;
}
const IFSTATE = '/run/network/ifstate';
export const ifStates = (m: Machine): string[] => m.text(IFSTATE).split('\n').filter(Boolean).map(line => line.split('=')[0]);
export const setIfState = (m: Machine, names: string[]) => { m.put(IFSTATE, names.map(name => `${name}=${name}\n`).join('')); };
// Sets a card as one stanza says. Returns what is missing, if anything.
export function raise(m: Machine, iface: Iface): string | null {
  const link = linkOf(m, iface.name), option = (name: string) => iface.options.find(([key]) => key === name)?.[1];
  if (iface.method === 'loopback' || iface.family !== 'inet') return null;
  if (iface.method === 'static' && !option('address')) return 'address';
  if (!link || iface.method === 'manual') return null;
  link.up = true;
  if (iface.method === 'dhcp') {
    const got = lease(m, link);
    if (got && !link.addresses.some(a => a.ip === got.ip)) addAddress(m, link, { ...got, brd: true });
    if (!net(m).routes.some(entry => entry.to === 'default' && entry.metric === undefined)) net(m).routes.push({ to: 'default', via: GATEWAY, dev: link.name });
    setDns(m, link.name, [GATEWAY], []);
    return null;
  }
  const [ip, bits] = option('address')!.split('/'), mask = option('netmask');
  const prefix = bits ? Number(bits) : mask ? mask.includes('.') ? maskBits(mask) : Number(mask) : 24;
  if (!link.addresses.some(a => a.ip === ip)) addAddress(m, link, { ip, prefix, brd: true });
  const via = option('gateway');
  if (via) net(m).routes.push({ to: 'default', via, dev: link.name, onlink: true });
  const dns = commas(option('dns-nameservers') ?? '');
  if (dns.length) setDns(m, link.name, dns, commas(option('dns-search') ?? ''));
  return null;
}

// Everything as it stands after a start: from the files alone.
export function configureNetwork(m: Machine) {
  const state = net(m), first = !m.parts.has('settings');
  state.links = state.links.filter(link => link.type !== 'bridge' && link.type !== 'dummy');
  for (const link of state.links) { link.mtu = link.type === 'loopback' ? 65536 : 1500; link.up = link.type === 'loopback'; link.addresses = link.type === 'loopback' ? [{ ip: '127.0.0.1', prefix: 8 }] : []; }
  state.routes = []; state.dns = []; state.search = [];
  settings(m).dns = {}; settings(m).plan = { ethernets: {}, others: [], notes: [] };
  if (!first) neighbours(m).list = [];
  listeners(m).length = 0;
  Object.assign(nm(m), { active: {}, managed: {}, held: [], networking: true, profiles: [] });
  setIfState(m, ['lo']);
  resolvConf(m);
  if (m.distro === 'ubuntu') { try { settings(m).plan = loadPlans(m); } catch (error) { if (!(error instanceof PlanFault)) throw error; log(m, 'netplan', error.message.split('\n')[0], { priority: 3 }); } }
  for (const link of state.links) if (link.type !== 'loopback' && managerOf(m, link.name) === 'networkd') applyPlan(m, link, planFor(plans(m), link)!);
  loadProfiles(m);
  for (const link of state.links) if (link.type !== 'loopback' && managerOf(m, link.name) === 'NetworkManager') { link.up = true; autoconnect(m, link); }
  if (m.distro === 'ubuntu') {
    const { auto, ifaces, fault } = readInterfaces(m);
    if (!fault) for (const iface of ifaces) if (auto.includes(iface.name) && iface.name !== 'lo' && linkOf(m, iface.name) && !linkOf(m, iface.name)!.addresses.length && raise(m, iface) === null) setIfState(m, [...ifStates(m), iface.name]);
  }
}
ON_BOOT.push(configureNetwork);
// A daemon that starts reads its settings again. What NetworkManager has set stays when it only restarts.
UNIT_CHECKS['NetworkManager.service'] = (m, _unit, action) => {
  loadProfiles(m);
  if (action === 'start') for (const link of net(m).links) if (link.type !== 'loopback' && !planned(m, link) && (m.distro === 'rhel' || nm(m).managed[link.name] || rendererOf(plans(m), planFor(plans(m), link)) === 'NetworkManager') && !activeProfile(m, link.name)) { link.up = true; autoconnect(m, link); }
  return null;
};
const planned = (m: Machine, link: Link) => { const def = planFor(plans(m), link); return def !== undefined && rendererOf(plans(m), def) === 'networkd'; };
UNIT_CHECKS['systemd-networkd.service'] = (m, _unit, action) => { if (action === 'start') for (const link of net(m).links) if (link.type !== 'loopback' && planned(m, link)) applyPlan(m, link, planFor(plans(m), link)!); return null; };

prepare(m => {
  if (m.distro === 'ubuntu') {
    // An Ubuntu server, with NetworkManager installed too: it leaves the card to systemd-networkd until netplan's renderer says otherwise.
    m.put('/etc/netplan/50-cloud-init.yaml', 'network:\n  version: 2\n  ethernets:\n    enp0s3:\n      dhcp4: true\n', { mode: 0o600 });
    m.put('/etc/network/interfaces', '# interfaces(5) file used by ifup(8) and ifdown(8)\n# Include files from /etc/network/interfaces.d:\nsource /etc/network/interfaces.d/*\n');
    m.fs.mkdirp('/etc/network/interfaces.d'); m.fs.mkdirp(KEYFILES);
    if (!m.fs.has('/etc/resolv.conf', ROOT, '/', false)) m.fs.symlink('../run/systemd/resolve/stub-resolv.conf', '/etc/resolv.conf', ROOT);
    if (!findUnit(m, 'NetworkManager')) { addUnit(m, { name: 'NetworkManager.service', description: 'Network Manager', type: 'notify', exec: '/usr/sbin/NetworkManager --no-daemon', comm: 'NetworkManager', enabled: 'enabled' }); startUnit(m, 'NetworkManager'); }
  } else {
    m.put(`${KEYFILES}/enp1s0.nmconnection`, '[connection]\nid=enp1s0\nuuid=5c1f6a0e-3c1b-3f0b-9b53-1d0e1f8c7a21\ntype=ethernet\nautoconnect-priority=-999\ninterface-name=enp1s0\ntimestamp=1796086800\n\n[ethernet]\n\n[ipv4]\naddress1=192.168.1.20/24,192.168.1.1\ndns=192.168.1.1;\nmethod=manual\n\n[ipv6]\naddr-gen-mode=eui64\nmethod=auto\n\n[proxy]\n', { mode: 0o600 });
  }
  configureNetwork(m);
  for (const link of net(m).links) for (const a of link.addresses) if (a.dynamic) a.since = m.bootedAt + 2600;
});
