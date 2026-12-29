// Setting the network: NetworkManager's nmcli, netplan, ifupdown's ifup and ifdown, networkctl, and iw for wireless cards.
import { Killed, programs, type Ctx } from '../shell.ts';
import { formatDate } from '../zone.ts';
import { findUnit, isIp, net, startUnit, type Link } from '../state.ts';
import type { Machine } from '../machine.ts';
import { only, sbin } from '../world.ts';
import {
  activate, activeProfile, addAddress, applyPlans, autoconnect, cannot, commas, deactivate, deleteProfile, dnsOf, flush, get, ifStates, isPrefix, linkLocal, linkOf, loadPlans, loadProfiles, managerOf, newUuid, nm, nmRuns,
  PlanFault, plans, raise, readInterfaces, root, routeOrder, saveProfile, say, setDns, setIfState, type Profile,
} from './net-lib.ts';
import { planLines, readNetplan, writeNetplan, YamlError, type Netplan } from './net-yaml.ts';
import { NETPLAN_USAGE, NMCLI_CON_USAGE, NMCLI_DEV_USAGE, NMCLI_GEN_USAGE, NMCLI_USAGE } from './net-text.ts';

// nmcli
// Every property `nmcli connection show` lists, with its value when it is not set.
const PROPERTIES = `connection.id --|connection.uuid --|connection.stable-id --|connection.type --|connection.interface-name --|connection.autoconnect yes|connection.autoconnect-priority 0|connection.autoconnect-retries -1 (default)|connection.multi-connect 0 (default)|connection.auth-retries -1|connection.timestamp 0|connection.permissions --|connection.zone --|connection.controller --|connection.master --|connection.slave-type --|connection.port-type --|connection.autoconnect-slaves -1 (default)|connection.autoconnect-ports -1 (default)|connection.secondaries --|connection.gateway-ping-timeout 0|connection.metered unknown|connection.lldp default|connection.mdns -1 (default)|connection.llmnr -1 (default)|connection.dns-over-tls -1 (default)|connection.mptcp-flags 0x0 (default)|connection.wait-device-timeout -1|connection.wait-activation-delay -1
802-3-ethernet.port --|802-3-ethernet.speed 0|802-3-ethernet.duplex --|802-3-ethernet.auto-negotiate no|802-3-ethernet.mac-address --|802-3-ethernet.cloned-mac-address --|802-3-ethernet.generate-mac-address-mask --|802-3-ethernet.mac-address-blacklist --|802-3-ethernet.mtu auto|802-3-ethernet.s390-subchannels --|802-3-ethernet.s390-nettype --|802-3-ethernet.s390-options --|802-3-ethernet.wake-on-lan default|802-3-ethernet.wake-on-lan-password --|802-3-ethernet.accept-all-mac-addresses -1 (default)
ipv4.method auto|ipv4.dns --|ipv4.dns-search --|ipv4.dns-options --|ipv4.dns-priority 0|ipv4.addresses --|ipv4.gateway --|ipv4.routes --|ipv4.route-metric -1|ipv4.route-table 0 (unspec)|ipv4.routing-rules --|ipv4.replace-local-rule -1 (default)|ipv4.ignore-auto-routes no|ipv4.ignore-auto-dns no|ipv4.dhcp-client-id --|ipv4.dhcp-iaid --|ipv4.dhcp-dscp --|ipv4.dhcp-timeout 0 (default)|ipv4.dhcp-send-hostname yes|ipv4.dhcp-hostname --|ipv4.dhcp-fqdn --|ipv4.dhcp-hostname-flags 0x0 (none)|ipv4.never-default no|ipv4.may-fail yes|ipv4.required-timeout -1 (default)|ipv4.dad-timeout -1 (default)|ipv4.dhcp-vendor-class-identifier --|ipv4.link-local 0 (default)|ipv4.dhcp-reject-servers --|ipv4.auto-route-ext-gw -1 (default)
ipv6.method auto|ipv6.dns --|ipv6.dns-search --|ipv6.dns-options --|ipv6.dns-priority 0|ipv6.addresses --|ipv6.gateway --|ipv6.routes --|ipv6.route-metric -1|ipv6.route-table 0 (unspec)|ipv6.routing-rules --|ipv6.replace-local-rule -1 (default)|ipv6.ignore-auto-routes no|ipv6.ignore-auto-dns no|ipv6.never-default no|ipv6.may-fail yes|ipv6.required-timeout -1 (default)|ipv6.ip6-privacy -1 (unknown)|ipv6.addr-gen-mode default|ipv6.ra-timeout 0 (default)|ipv6.mtu auto|ipv6.dhcp-pd-hint --|ipv6.dhcp-duid --|ipv6.dhcp-iaid --|ipv6.dhcp-timeout 0 (default)|ipv6.dhcp-send-hostname yes|ipv6.dhcp-hostname --|ipv6.dhcp-hostname-flags 0x0 (none)|ipv6.auto-route-ext-gw -1 (default)|ipv6.token --
proxy.method none|proxy.browser-only no|proxy.pac-url --|proxy.pac-script --`.split(/[|\n]/).map(entry => { const at = entry.indexOf(' '); return [entry.slice(0, at), entry.slice(at + 1)] as const; });
const TYPE_NAME: Record<Profile['type'], string> = { ethernet: '802-3-ethernet', loopback: 'loopback', wifi: '802-11-wireless', bridge: 'bridge' };
const METHODS = ['auto', 'link-local', 'manual', 'shared', 'disabled'];
interface Shape { terse: boolean; fields: string[] | null; bare: boolean }
type Row = Record<string, string>;
const escape = (text: string) => text.replace(/[\\:]/g, '\\$&');
function sheet(ctx: Ctx, shape: Shape, rows: Row[], usual: string[], every: string[], what: string): number {
  let names = usual;
  if (shape.fields) {
    names = shape.fields.flatMap(field => field.toLowerCase() === 'all' ? every : field.toLowerCase() === 'common' ? usual : [field.toUpperCase()]);
    const wrong = names.find(name => !every.includes(name));
    if (wrong) throw say(`Error: '${what}': invalid field '${shape.fields.find(field => field.toUpperCase() === wrong)}'; allowed fields: ${every.join(',')}\n`, 2);
  } else if (shape.terse) { ctx.out(rows.map(row => `${names.map(name => escape(row[name])).join(':')}\n`).join('')); return 0; }
  if (shape.terse) { ctx.out(rows.map(row => `${names.map(name => escape(row[name] === '--' ? '' : row[name])).join(':')}\n`).join('')); return 0; }
  if (!rows.length) { ctx.out(what === 'connection show' ? '\n' : ''); return 0; }
  const width = names.map(name => Math.max(name.length, ...rows.map(row => row[name].length)));
  for (const row of [Object.fromEntries(names.map(name => [name, name])), ...rows]) ctx.out(`${names.map((name, i) => row[name].padEnd(width[i])).join('  ')} \n`);
  return 0;
}
// "KEY:      value" lines, or with -g and -t only what was asked for.
function facts(ctx: Ctx, shape: Shape, groups: [string, string][][], known: string[]): number {
  const wanted = shape.fields?.flatMap(field => field.split(',')).filter(field => !/^(all|common)$/i.test(field));
  for (const field of wanted ?? []) if (!known.some(name => name.toLowerCase() === field.toLowerCase() || name.toLowerCase().startsWith(`${field.toLowerCase()}.`))) throw say(`Error: invalid field '${field}'; allowed fields: ${[...new Set(known.map(name => name.split('.')[0]))].join(',')}.\n`, 2);
  const plain = (key: string) => key.replace(/\[\d+\]$/, '');
  const picked = groups.map(group => wanted ? wanted.flatMap(field => group.filter(([key]) => plain(key).toLowerCase() === field.toLowerCase() || key.toLowerCase().startsWith(`${field.toLowerCase()}.`))) : group);
  if (shape.bare) { ctx.out(picked.map(group => { const out: string[] = []; for (let i = 0; i < group.length;) { const name = plain(group[i][0]), values: string[] = []; while (i < group.length && plain(group[i][0]) === name) values.push(group[i++][1]); out.push(escape(values.join(' | ')).replace(/^--$/, '')); } return `${out.join('\n')}\n`; }).join('')); return 0; }
  ctx.out(picked.map(group => group.map(([key, value]) => shape.terse ? `${key}:${value === '--' ? '' : value}\n` : `${`${key}:`.padEnd(40)}${value}\n`).join('')).join('\n'));
  return 0;
}
const stateOf = (ctx: Ctx, link: Link): string => {
  const { m } = ctx;
  if (link.type === 'loopback') return nm(m).networking && nmTakes(m) ? 'connected (externally)' : 'unmanaged';
  if (managerOf(m, link.name) !== 'NetworkManager') return link.type === 'bridge' && nmTakes(m) && link.addresses.length ? 'connected (externally)' : 'unmanaged';
  return !link.up ? 'unavailable' : activeProfile(m, link.name) ? 'connected' : 'disconnected';
};
// Whether NetworkManager looks after anything here (with netplan's networkd it leaves even lo alone).
const nmTakes = (m: Machine) => net(m).links.some(link => link.type !== 'loopback' && managerOf(m, link.name) === 'NetworkManager');
const LO_UUID = '759b9437-3a60-4e0f-867e-14a5c4714503';
const connectionOf = (ctx: Ctx, link: Link) => link.type === 'loopback' ? stateOf(ctx, link).startsWith('connected') ? 'lo' : '--' : activeProfile(ctx.m, link.name)?.name ?? '--';
const rankOf = (ctx: Ctx, link: Link) => { const state = stateOf(ctx, link); return state === 'connected' ? 0 : state.startsWith('connected') ? 1 : state === 'disconnected' ? 2 : 3; };
const devices = (ctx: Ctx) => [...net(ctx.m).links].sort((a, b) => rankOf(ctx, a) - rankOf(ctx, b) || (a.type === 'loopback' ? 1 : 0) - (b.type === 'loopback' ? 1 : 0));
const REFUSED = 'Insufficient privileges';
// `ip` as NetworkManager shows it for a device.
function ipFacts(ctx: Ctx, link: Link): [string, string][] {
  const { m } = ctx, { servers, search } = dnsOf(m, link.name), out: [string, string][] = [];
  const routes = net(m).routes.filter(r => r.dev === link.name).sort((a, b) => a.to === 'default' ? 1 : b.to === 'default' ? -1 : routeOrder(a, b));
  link.addresses.forEach((a, i) => out.push([`IP4.ADDRESS[${i + 1}]`, `${a.ip}/${a.prefix}`]));
  out.push(['IP4.GATEWAY', routes.find(r => r.to === 'default')?.via ?? '--']);
  routes.forEach((r, i) => out.push([`IP4.ROUTE[${i + 1}]`, `dst = ${r.to === 'default' ? '0.0.0.0/0' : r.to}, nh = ${r.via ?? '0.0.0.0'}, mt = ${r.metric ?? 0}`]));
  servers.forEach((ip, i) => out.push([`IP4.DNS[${i + 1}]`, ip]));
  search.forEach((name, i) => out.push([`IP4.SEARCHES[${i + 1}]`, name]));
  if (link.up && link.type !== 'bridge') out.push(['IP6.ADDRESS[1]', link.type === 'loopback' ? '::1/128' : `${linkLocal(link.mac)}/64`]);
  out.push(['IP6.GATEWAY', '--']);
  if (link.up && link.type !== 'loopback' && link.type !== 'bridge') out.push(['IP6.ROUTE[1]', 'dst = fe80::/64, nh = ::, mt = 1024']);
  return out;
}
const IP_FIELDS = ['IP4.ADDRESS', 'IP4.GATEWAY', 'IP4.ROUTE', 'IP4.DNS', 'IP4.DOMAIN', 'IP4.SEARCHES', 'IP6.ADDRESS', 'IP6.GATEWAY', 'IP6.ROUTE', 'IP6.DNS'];
const abbreviated = (word: string, names: string[]) => names.find(name => name === word) ?? names.find(name => name.startsWith(word));
const misunderstood = (word: string) => say(`Error: argument '${word}' not understood. Try passing --help instead.\n`, 2);
// Wireless networks in reach of a wireless card, when a lab has given the computer one.
const AIR = [{ bssid: '52:54:00:AA:BB:01', ssid: 'example-wifi', channel: 6, frequency: 2437, rate: '130 Mbit/s', signal: 82, security: 'WPA2', password: 'practice-pass' }, { bssid: '52:54:00:AA:BB:02', ssid: 'example-guest', channel: 36, frequency: 5180, rate: '270 Mbit/s', signal: 54, security: '--', password: '' }];
const bars = (signal: number) => signal > 80 ? '▂▄▆█' : signal > 55 ? '▂▄▆_' : signal > 30 ? '▂▄__' : '▂___';

// A property's full name, as `nmcli connection modify` finds it from what was typed.
function property(text: string): string {
  const [group, name, more] = text.split('.');
  if (name === undefined || more !== undefined) {
    const alias = ({ 'con-name': 'connection.id', ifname: 'connection.interface-name', autoconnect: 'connection.autoconnect', ip4: 'ipv4.addresses', gw4: 'ipv4.gateway', mtu: '802-3-ethernet.mtu' } as Record<string, string>)[text];
    if (alias) return alias;
    throw say(`Error: invalid <setting>.<property> '${text}'.\n`, 2);
  }
  const groups = ['connection', '802-3-ethernet', 'ipv4', 'ipv6', 'proxy'], full = group === 'ethernet' || group === 'ether' ? '802-3-ethernet' : abbreviated(group, groups);
  if (!full) throw say(`Error: invalid or not allowed setting '${group}': '${group}' not among [connection, 802-3-ethernet (ethernet), 802-1x, dcb, sriov, ethtool, match, ipv4, ipv6, hostname, link, tc, proxy].\n`, 2);
  const names = PROPERTIES.map(([key]) => key).filter(key => key.startsWith(`${full}.`)).map(key => key.slice(full.length + 1));
  const found = names.find(entry => entry === name) ?? (names.filter(entry => entry.startsWith(name)).length === 1 || /^(address|route|dns)$/.test(name) ? names.find(entry => entry.startsWith(name)) : undefined);
  if (!found) throw say(`Error: invalid property '${name}': '${name}' not among [${names.filter(entry => entry !== 'link-local' || full === 'ipv4').join(', ')}].\n`, 2);
  return `${full}.${found}`;
}
const LISTS = /\.(addresses|dns|dns-search|routes)$/;
function assign(profile: Profile, word: string, value: string) {
  const sign = /^[+-]/.exec(word)?.[0] ?? '', key = property(word.slice(sign.length));
  const wrong = (why: string) => say(`Error: failed to modify ${key}: ${why}.\n`, 2);
  if (key === 'connection.id') { profile.name = value; return; }
  if (key === 'connection.interface-name') { if (value.length > 15) throw wrong(`'${value}' is not a valid interface name`); profile.dev = value === '*' ? '' : value; return; }
  if (key === 'connection.uuid' || key === 'connection.type') throw wrong('the property can\'t be changed');
  if (/\.method$/.test(key) && key !== 'proxy.method' && value !== '' && !(key === 'ipv6.method' ? [...METHODS, 'ignore', 'dhcp'] : METHODS).includes(value)) throw wrong(`'${value}' not among [${(key === 'ipv6.method' ? ['ignore', 'auto', 'dhcp', 'link-local', 'manual', 'shared', 'disabled'] : METHODS).join(', ')}]`);
  if (/\.(autoconnect|never-default|ignore-auto-dns|ignore-auto-routes|may-fail|dhcp-send-hostname)$/.test(key)) {
    if (/^(yes|true|on|1|y|t)$/i.test(value)) value = 'yes'; else if (/^(no|false|off|0|n|f)$/i.test(value)) value = 'no'; else if (value !== '') throw wrong(`'${value}' is not valid; use [true, yes, on] or [false, no, off]`);
  }
  if (/\.(autoconnect-priority|route-metric|mtu)$/.test(key) && value !== '' && !/^-?\d+$/.test(value)) throw wrong(`'${value}' is not a valid number`);
  if (LISTS.test(key)) {
    let items = key.endsWith('routes') ? value.split(',').map(item => item.trim()).filter(Boolean) : commas(value);
    if (key === 'ipv4.addresses') { for (const item of items) if (!isPrefix(item)) throw wrong(isIp(item.split('/')[0]) ? `invalid prefix '${item.split('/')[1]}'; <1-32> allowed` : `invalid IP address: Invalid IPv4 address '${item.split('/')[0]}'`); items = items.map(item => item.includes('/') ? item : `${item}/32`); }
    if (key === 'ipv4.dns') for (const item of items) if (!isIp(item)) throw wrong(`invalid IP address: Invalid IPv4 address '${item}'`);
    if (key === 'ipv4.routes') for (const item of items) if (!isPrefix(item.split(/\s+/)[0])) throw wrong(`invalid route: Invalid IPv4 address '${item.split(/[\s/]+/)[0]}'`);
    const join = key.endsWith('dns') || key.endsWith('dns-search') ? ',' : ', ', old = (profile.set[key] ?? '').split(/,\s*/).filter(Boolean);
    if (sign === '-') items = /^\d+$/.test(value) ? old.filter((_, i) => i !== Number(value)) : old.filter(item => !items.includes(item));
    else if (sign === '+') items = [...old, ...items.filter(item => !old.includes(item))];
    value = items.join(join);
  }
  if (key === 'ipv4.gateway' && value !== '' && !isIp(value)) throw wrong(`invalid IP address: Invalid IPv4 address '${value}'`);
  if (value === '') delete profile.set[key]; else profile.set[key] = value;
}
function check(profile: Profile): string | null {
  const method = get(profile, 'ipv4.method', 'auto');
  if (method === 'manual' && !get(profile, 'ipv4.addresses')) return "ipv4.method: method 'manual' requires at least an address or a route";
  if (get(profile, 'ipv4.gateway') && !get(profile, 'ipv4.addresses')) return 'ipv4.gateway: gateway cannot be set if there are no addresses configured';
  if (method === 'disabled' && get(profile, 'ipv4.addresses')) return "ipv4.addresses: this property is not allowed for 'method=disabled'";
  return null;
}
const pick = (ctx: Ctx, args: string[]): Profile[] => nm(ctx.m).profiles.filter(profile => args[0] === 'id' ? profile.name === args[1] : args[0] === 'uuid' ? profile.uuid === args[1] : args[0] === 'path' ? false : profile.name === args[0] || profile.uuid === args[0]);

function connection(ctx: Ctx, shape: Shape, args: string[]): number {
  const { m } = ctx, state = nm(m);
  const verb = args.length ? abbreviated(args[0], ['show', 'up', 'down', 'add', 'modify', 'clone', 'edit', 'delete', 'monitor', 'reload', 'load', 'import', 'export', 'help']) : 'show';
  if (!verb) throw misunderstood(args[0]);
  let rest = args.slice(1);
  const devOf = (profile: Profile) => Object.keys(state.active).find(dev => state.active[dev] === profile.uuid);
  if (verb === 'help') { ctx.out(NMCLI_CON_USAGE); return 0; }
  if (verb === 'show') {
    const active = rest[0] === '--active' || rest[0] === '-a';
    if (active) rest = rest.slice(1);
    if (rest[0] === '--order') rest = rest.slice(2);
    if (!rest.length) {
      const list = [...state.profiles].sort((a, b) => Number(!devOf(a)) - Number(!devOf(b)) || b.used - a.used || (a.name < b.name ? -1 : 1)).filter(profile => !active || devOf(profile));
      const row = (profile: { name: string; uuid: string; type: string; used: number; path: string }, dev: string | undefined, own: string, rank = '0'): Row => ({ NAME: profile.name, UUID: profile.uuid, TYPE: profile.type, TIMESTAMP: String(profile.used), 'TIMESTAMP-REAL': profile.used ? formatDate(m, ctx.sh, profile.used * 1000, '%a %d %b %Y %H:%M:%S %Z') : 'never', AUTOCONNECT: own, 'AUTOCONNECT-PRIORITY': rank, READONLY: 'no', 'DBUS-PATH': `/org/freedesktop/NetworkManager/Settings/${Math.max(0, state.profiles.findIndex(entry => entry.uuid === profile.uuid)) + 1}`, ACTIVE: dev ? 'yes' : 'no', DEVICE: dev ?? '--', STATE: dev ? 'activated' : '--', 'ACTIVE-PATH': dev ? `/org/freedesktop/NetworkManager/ActiveConnection/${dev === 'lo' ? 1 : state.paths}` : '--', SLAVE: '--', FILENAME: profile.path });
      const rows = list.map(profile => row(profile, devOf(profile), get(profile, 'connection.autoconnect', 'yes'), get(profile, 'connection.autoconnect-priority', '0')));
      if (nmTakes(m)) rows.splice(list.filter(profile => devOf(profile)).length, 0, row({ name: 'lo', uuid: LO_UUID, type: 'loopback', used: Math.floor(m.bootedAt / 1000), path: '/run/NetworkManager/system-connections/lo.nmconnection' }, 'lo', 'no'));
      const every = ['NAME', 'UUID', 'TYPE', 'TIMESTAMP', 'TIMESTAMP-REAL', 'AUTOCONNECT', 'AUTOCONNECT-PRIORITY', 'READONLY', 'DBUS-PATH', 'ACTIVE', 'DEVICE', 'STATE', 'ACTIVE-PATH', 'SLAVE', 'FILENAME'];
      return sheet(ctx, shape, rows, ['NAME', 'UUID', 'TYPE', 'DEVICE'], every, 'connection show');
    }
    const found = pick(ctx, rest);
    if (!found.length) throw say(`Error: ${rest.at(-1)} - no such connection profile.\n`, 10);
    const groups = found.map(profile => {
      const own: Record<string, string> = { ...profile.set, 'connection.id': profile.name, 'connection.uuid': profile.uuid, 'connection.type': TYPE_NAME[profile.type], 'connection.interface-name': profile.dev || '--', 'connection.timestamp': String(profile.used) };
      const out: [string, string][] = PROPERTIES.map(([key, usual]) => [key, key === 'ipv4.routes' && own[key] ? own[key].split(', ').map(entry => { const [to, via, metric] = entry.split(/\s+/); return `{ ip = ${to}, nh = ${via}${metric ? `, mt = ${metric}` : ''} }`; }).join('; ') : own[key] ?? usual]);
      const dev = devOf(profile), link = dev ? linkOf(m, dev) : undefined;
      if (link) out.push(['GENERAL.NAME', profile.name], ['GENERAL.UUID', profile.uuid], ['GENERAL.DEVICES', link.name], ['GENERAL.IP-IFACE', link.name], ['GENERAL.STATE', 'activated'], ['GENERAL.DEFAULT', net(m).routes.some(r => r.to === 'default' && r.dev === dev) ? 'yes' : 'no'], ['GENERAL.DEFAULT6', 'no'], ['GENERAL.SPEC-OBJECT', '--'], ['GENERAL.VPN', 'no'], ['GENERAL.DBUS-PATH', `/org/freedesktop/NetworkManager/ActiveConnection/${state.paths}`], ['GENERAL.CON-PATH', '/org/freedesktop/NetworkManager/Settings/1'], ['GENERAL.ZONE', '--'], ['GENERAL.MASTER-PATH', '--'], ...ipFacts(ctx, link));
      return out;
    });
    return facts(ctx, shape, groups, [...PROPERTIES.map(([key]) => key), 'GENERAL.NAME', 'GENERAL.UUID', 'GENERAL.DEVICES', 'GENERAL.STATE', 'GENERAL.DEFAULT', ...IP_FIELDS, 'DHCP4.OPTION']);
  }
  if (verb === 'reload') { if (!root(ctx)) throw say('Error: failed to reload connections: access denied.\n', 1); loadProfiles(m); return 0; }
  if (verb === 'load') { if (!root(ctx)) throw say('Error: failed to load connection: access denied.\n', 1); loadProfiles(m); return 0; }
  if (verb === 'add') {
    const profile: Profile = { name: '', uuid: newUuid(m), type: 'ethernet', dev: '', set: {}, from: 'file', path: '', used: 0 };
    let kind = '';
    for (let i = 0; i < rest.length; i++) {
      const word = rest[i], value = rest[i + 1];
      if (word === '--') continue;
      if (word === 'save') { i++; continue; }
      if (value === undefined) throw say(`Error: value for '${word}' is missing.\n`, 2);
      i++;
      if (word === 'type') {
        kind = value;
        if (['ethernet', '802-3-ethernet'].includes(value)) profile.type = 'ethernet'; else if (['wifi', '802-11-wireless'].includes(value)) profile.type = 'wifi'; else if (value === 'bridge') profile.type = 'bridge';
        else if (/^(bond|vlan|team|dummy|vpn|tun|wireguard|vxlan|macvlan|pppoe|gsm|infiniband|bond-slave|bridge-slave|loopback|vrf|veth|ip-tunnel)$/.test(value)) throw cannot(ctx, `type ${value}`);
        else throw say(`Error: bad connection type: '${value}' not among [6lowpan, 802-11-olpc-mesh (olpc-mesh), 802-11-wireless (wifi), 802-3-ethernet (ethernet), adsl, bluetooth, bond, bridge, cdma, dummy, generic, gsm, hsr, infiniband, ip-tunnel, loopback, macsec, macvlan, ovs-bridge, ovs-dpdk, ovs-interface, ovs-patch, ovs-port, pppoe, team, tun, veth, vlan, vpn, vrf, vxlan, wifi-p2p, wimax, wireguard, wpan, bond-slave, bridge-slave, team-slave]\n`, 2);
      } else if (word === 'ssid') profile.set['wifi.ssid'] = value;
      else if (word === 'ip4') { assign(profile, 'ipv4.addresses', value); profile.set['ipv4.method'] ||= 'manual'; }
      else { if (!word.includes('.') && !['con-name', 'ifname', 'autoconnect', 'gw4', 'mtu'].includes(word)) throw say(`Error: invalid <setting>.<property> '${word}'.\n`, 2); assign(profile, word, value); }
    }
    if (!kind) throw say("Error: 'type' argument is required.\n", 2);
    if (profile.type === 'wifi' && !profile.set['wifi.ssid']) throw say("Error: 'ssid' argument is required.\n", 2);
    if (profile.type === 'bridge' && !profile.dev) { profile.dev = 'nm-bridge'; for (let n = 1; linkOf(m, profile.dev); n++) profile.dev = `nm-bridge${n}`; }
    if (!profile.name) { const base = `${profile.type}${profile.dev ? `-${profile.dev}` : ''}`; profile.name = base; for (let n = 1; state.profiles.some(other => other.name === profile.name); n++) profile.name = `${base}-${n}`; }
    const wrong = check(profile);
    if (wrong) throw say(`Error: Failed to add '${profile.name}' connection: ${wrong}\n`, 4);
    if (!root(ctx)) throw say(`Error: Failed to add '${profile.name}' connection: ${REFUSED}\n`, 4);
    if (state.profiles.some(other => other.name === profile.name)) ctx.err(`Warning: There is another connection with the name '${profile.name}'. Reference the connection by its uuid '${profile.uuid}'\n`);
    state.profiles.push(profile);
    saveProfile(m, profile);
    if (profile.type === 'bridge') { const name = profile.dev || profile.name; if (!linkOf(m, name)) net(m).links.push({ name, mac: '52:54:00:9a:4c:01', type: 'bridge', up: true, addresses: [], mtu: 1500 }); }
    ctx.out(`Connection '${profile.name}' (${profile.uuid}) successfully added.\n`);
    for (const link of net(m).links) if (managerOf(m, link.name) === 'NetworkManager' && !activeProfile(m, link.name) && link.up) autoconnect(m, link);
    return 0;
  }
  if (['clone', 'edit', 'monitor', 'import', 'export'].includes(verb)) throw cannot(ctx, `connection ${verb}`);
  if (verb === 'modify') {
    if (rest[0] === '--temporary') rest = rest.slice(1);
    if (!rest.length) throw say('Error: No connection specified.\n', 2);
    const named = ['id', 'uuid', 'path'].includes(rest[0]) ? 2 : 1, [profile] = pick(ctx, rest), sets = rest.slice(named);
    if (!profile) throw say(`Error: unknown connection '${rest[named - 1]}'.\n`, 10);
    if (!sets.length) throw say('Error: <setting>.<property> argument is missing.\n', 2);
    const next: Profile = { ...profile, set: { ...profile.set } };
    for (let i = 0; i < sets.length; i += 2) { if (sets[i + 1] === undefined) throw say(`Error: value for '${sets[i]}' is missing.\n`, 2); assign(next, sets[i], sets[i + 1]); }
    const wrong = check(next);
    if (wrong || !root(ctx)) throw say(`Error: Failed to modify connection '${profile.name}': ${wrong ?? REFUSED}\n`);
    Object.assign(profile, next);
    saveProfile(m, profile);
    return 0;
  }
  if (verb === 'delete') {
    if (!rest.length) throw say('Error: No connection specified.\n', 2);
    const names = rest.filter((word, i) => !(i === 0 && ['id', 'uuid', 'path'].includes(word))), missing: string[] = [];
    let status = 0;
    for (const name of names) {
      const [profile] = pick(ctx, [name]);
      if (!profile) { ctx.err(`Error: unknown connection '${name}'.\n`); missing.push(name); status = 10; continue; }
      if (!root(ctx)) { ctx.err(`Error: Connection deletion failed: ${REFUSED}\n`); status = 1; continue; }
      const dev = devOf(profile), link = dev ? linkOf(m, dev) : undefined;
      deleteProfile(m, profile);
      ctx.out(`Connection '${profile.name}' (${profile.uuid}) successfully deleted.\n`);
      if (link) autoconnect(m, link);
    }
    if (missing.length) ctx.err(`Error: cannot delete unknown connection(s): ${missing.map(name => `'${name}'`).join(', ')}.\n`);
    return status;
  }
  // up, down
  if (!rest.length) throw say(verb === 'up' ? "Error: neither a valid connection nor device given.\n" : 'Error: No connection specified.\n', 2);
  const [profile] = rest[0] === 'ifname' ? [] : pick(ctx, rest), name = ['id', 'uuid', 'path'].includes(rest[0]) ? rest[1] : rest[0];
  if (verb === 'down') {
    const dev = profile && devOf(profile);
    if (!profile || !dev) throw say(`Error: '${name}' is not an active connection.\nError: no active connection provided.\n`, 10);
    if (!root(ctx)) { ctx.err(`Connection '${profile.name}' deactivation failed: Not authorized to deactivate connections\n`); return 0; }
    const path = state.paths;
    deactivate(m, dev);
    ctx.out(`Connection '${profile.name}' successfully deactivated (D-Bus active path: /org/freedesktop/NetworkManager/ActiveConnection/${path})\n`);
    // Another profile that connects by itself takes over; the one just stopped does not come back by itself.
    const link = linkOf(m, dev)!;
    autoconnect(m, link, profile.uuid);
    if (!activeProfile(m, dev)) state.held.push(dev);
    return 0;
  }
  if (!profile) throw say(`Error: unknown connection '${name}'.\n`, 10);
  const wanted = rest.includes('ifname') ? rest[rest.indexOf('ifname') + 1] : profile.dev;
  const link = net(m).links.find(entry => entry.type === profile.type && (!wanted || wanted === '*' || entry.name === wanted) && managerOf(m, entry.name) === 'NetworkManager');
  if (!root(ctx)) throw say('Error: Connection activation failed: Not authorized to control networking.\n', 4);
  if (!link) throw say(`Error: Connection activation failed: No suitable device found for this connection (${net(m).links.filter(entry => entry.type !== 'loopback').map(entry => `device ${entry.name} not available because ${managerOf(m, entry.name) ? `profile is not compatible with device (mismatching interface name)` : 'device is strictly unmanaged'}`).join('; ')}).\n`, 4);
  activate(m, profile, link);
  ctx.out(`Connection successfully activated (D-Bus active path: /org/freedesktop/NetworkManager/ActiveConnection/${state.paths})\n`);
  return 0;
}

function device(ctx: Ctx, shape: Shape, args: string[]): number {
  const { m } = ctx, state = nm(m);
  const verb = args.length ? abbreviated(args[0], ['status', 'show', 'set', 'connect', 'up', 'reapply', 'modify', 'disconnect', 'down', 'delete', 'monitor', 'wifi', 'lldp', 'checkpoint', 'help']) : 'status';
  if (!verb) throw misunderstood(args[0]);
  const rest = args.slice(1);
  if (verb === 'help') { ctx.out(NMCLI_DEV_USAGE); return 0; }
  if (verb === 'status') {
    const online = net(m).routes.some(r => r.to === 'default');
    const rows = devices(ctx).map((link, i): Row => { const profile = activeProfile(m, link.name), on = stateOf(ctx, link).startsWith('connected'); return { DEVICE: link.name, TYPE: link.type, STATE: stateOf(ctx, link), 'IP4-CONNECTIVITY': !on ? 'none' : online ? 'full' : 'limited', 'IP6-CONNECTIVITY': on ? 'limited' : 'none', 'DBUS-PATH': `/org/freedesktop/NetworkManager/Devices/${i + 1}`, CONNECTION: connectionOf(ctx, link), 'CON-UUID': profile?.uuid ?? '--', 'CON-PATH': profile ? `/org/freedesktop/NetworkManager/ActiveConnection/${state.paths}` : '--' }; });
    return sheet(ctx, shape, rows, ['DEVICE', 'TYPE', 'STATE', 'CONNECTION'], Object.keys(rows[0]), 'device status');
  }
  const need = (name: string | undefined): Link => { if (!name) throw say('Error: No interface specified.\n', 2); const link = linkOf(m, name); if (!link) throw say(`Error: Device '${name}' not found.\n`, 10); return link; };
  if (verb === 'show') {
    const links = rest.length ? [need(rest[0])] : devices(ctx);
    const groups = links.map((link): [string, string][] => {
      const code = stateOf(ctx, link), number = code.startsWith('connected') ? 100 : code === 'disconnected' ? 30 : code === 'unavailable' ? 20 : 10;
      const own: [string, string][] = [['GENERAL.DEVICE', link.name], ['GENERAL.TYPE', link.type], ['GENERAL.HWADDR', link.mac.toUpperCase()], ['GENERAL.MTU', String(link.mtu)], ['GENERAL.STATE', `${number} (${code})`], ['GENERAL.CONNECTION', connectionOf(ctx, link)], ['GENERAL.CON-PATH', connectionOf(ctx, link) === '--' ? '--' : `/org/freedesktop/NetworkManager/ActiveConnection/${link.type === 'loopback' ? 1 : state.paths}`]];
      if (link.type === 'ethernet') own.push(['WIRED-PROPERTIES.CARRIER', link.up ? 'on' : 'off']);
      return [...own, ...ipFacts(ctx, link)];
    });
    return facts(ctx, shape, groups, ['GENERAL.DEVICE', 'GENERAL.TYPE', 'GENERAL.HWADDR', 'GENERAL.MTU', 'GENERAL.STATE', 'GENERAL.CONNECTION', 'GENERAL.CON-PATH', 'WIRED-PROPERTIES.CARRIER', ...IP_FIELDS]);
  }
  if (verb === 'wifi') return wifi(ctx, shape, rest);
  if (verb === 'set') {
    const at = rest[0] === 'ifname' ? 1 : 0, link = need(rest[at]);
    for (let i = at + 1; i < rest.length; i += 2) {
      if (!['managed', 'autoconnect'].includes(rest[i])) throw say(`Error: property '${rest[i]}' is not known.\n`, 2);
      const yes = /^(yes|true|on)$/i.test(rest[i + 1] ?? '');
      if (!yes && !/^(no|false|off)$/i.test(rest[i + 1] ?? '')) throw say(`Error: '${rest[i]}': '${rest[i + 1] ?? ''}' is not valid; use [true, yes, on] or [false, no, off].\n`, 2);
      if (!root(ctx)) throw say(`Error: Device '${link.name}' could not be changed: not authorized\n`, 1);
      if (rest[i] !== 'managed') continue;
      state.managed[link.name] = yes;
      if (yes && managerOf(m, link.name) === 'NetworkManager') { link.up = true; if (!activeProfile(m, link.name)) autoconnect(m, link); } else if (!yes) delete state.active[link.name];
    }
    return 0;
  }
  if (verb === 'connect' || verb === 'up' || verb === 'reapply') {
    const link = need(rest[0]);
    if (!root(ctx)) throw say(verb === 'reapply' ? `Error: Reapplying connection to device '${link.name}' failed: Not authorized to reapply\n` : `Error: Failed to add/activate new connection: Not authorized to control networking.\n`, verb === 'reapply' ? 1 : 4);
    if (managerOf(m, link.name) !== 'NetworkManager') throw say(`Error: Failed to add/activate new connection: Connection '${link.name}' is not available on device ${link.name} because device is strictly unmanaged\n`, 4);
    const now = activeProfile(m, link.name);
    if (verb === 'reapply') { if (!now) throw say(`Error: Reapplying connection to device '${link.name}' failed: Device is not activated\n`); activate(m, now, link); ctx.out(`Connection successfully reapplied to device '${link.name}'.\n`); return 0; }
    link.up = true; state.held = state.held.filter(name => name !== link.name);
    if (now) activate(m, now, link); else autoconnect(m, link);
    const profile = activeProfile(m, link.name);
    if (!profile) throw say(`Error: Failed to add/activate new connection: Connection '${link.name}' is not available on device ${link.name}\n`, 4);
    ctx.out(`Device '${link.name}' successfully activated with '${profile.uuid}'.\n`);
    return 0;
  }
  if (verb === 'disconnect' || verb === 'down') {
    if (!rest.length) throw say('Error: No interface specified.\n', 2);
    let status = 0;
    for (const name of rest) {
      const link = linkOf(m, name);
      if (!link) { ctx.err(`Error: Device '${name}' not found.\n`); status = 10; continue; }
      if (!root(ctx)) { ctx.err(`Error: Device '${name}' (/org/freedesktop/NetworkManager/Devices/${net(m).links.indexOf(link) + 1}) disconnecting failed: org.freedesktop.NetworkManager.network-control request failed: not authorized\n`); status = 6; continue; }
      if (!activeProfile(m, name)) { ctx.err(`Error: Device '${name}' (/org/freedesktop/NetworkManager/Devices/${net(m).links.indexOf(link) + 1}) disconnecting failed: This device is not active\n`); status = 6; continue; }
      deactivate(m, name, true);
      ctx.out(`Device '${name}' successfully disconnected.\n`);
    }
    if (status) ctx.err('Error: not all devices disconnected.\n');
    return status;
  }
  throw cannot(ctx, `device ${verb}`);
}

function wifi(ctx: Ctx, shape: Shape, args: string[]): number {
  const { m } = ctx, card = net(m).links.find(link => link.type === 'wifi'), verb = args.length ? abbreviated(args[0], ['list', 'connect', 'hotspot', 'rescan', 'show-password']) : 'list';
  if (!verb) throw misunderstood(args[0]);
  if (verb === 'rescan') { if (!card) throw say('Error: No Wi-Fi device found.\n', 10); return 0; }
  if (verb === 'list') {
    if (!card || !nm(m).wifi) return 0;
    const now = activeProfile(m, card.name)?.set['wifi.ssid'];
    const rows = AIR.map((air): Row => ({ 'IN-USE': air.ssid === now ? '*' : ' ', BSSID: air.bssid, SSID: air.ssid, MODE: 'Infra', CHAN: String(air.channel), RATE: air.rate, SIGNAL: String(air.signal), BARS: bars(air.signal), SECURITY: air.security, FREQ: `${air.frequency} MHz`, DEVICE: card.name, ACTIVE: air.ssid === now ? 'yes' : 'no' }));
    return sheet(ctx, shape, rows, ['IN-USE', 'BSSID', 'SSID', 'MODE', 'CHAN', 'RATE', 'SIGNAL', 'BARS', 'SECURITY'], Object.keys(rows[0]), 'device wifi');
  }
  if (verb !== 'connect') throw cannot(ctx, `device wifi ${verb}`);
  const ssid = args[1], password = args.includes('password') ? args[args.indexOf('password') + 1] : undefined;
  if (!ssid) throw say('Error: SSID or BSSID are missing.\n', 2);
  if (!card) throw say('Error: No Wi-Fi device found.\n', 10);
  const air = AIR.find(entry => entry.ssid === ssid || entry.bssid === ssid.toUpperCase());
  if (!air) throw say(`Error: No network with SSID '${ssid}' found.\n`, 10);
  if (!root(ctx)) throw say('Error: Failed to add/activate new connection: Not authorized to control networking.\n', 4);
  const old = nm(m).profiles.find(profile => profile.set['wifi.ssid'] === air.ssid);
  if (air.password && !old && password === undefined) throw say('Error: Connection activation failed: (7) Secrets were required, but not provided.\n', 4);
  if (air.password && password !== undefined && password !== air.password) throw say('Error: Connection activation failed: (7) Secrets were required, but not provided.\n', 4);
  const profile: Profile = old ?? { name: air.ssid, uuid: newUuid(m), type: 'wifi', dev: card.name, set: { 'wifi.ssid': air.ssid }, from: 'file', path: '', used: 0 };
  if (!old) nm(m).profiles.push(profile);
  activate(m, profile, card);
  ctx.out(`Device '${card.name}' successfully activated with '${profile.uuid}'.\n`);
  return 0;
}

async function nmcli(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx, state = nm(m), shape: Shape = { terse: false, fields: null, bare: false };
  while (args[0]?.startsWith('-')) {
    const word = args.shift()!, option = word.replace(/^--?/, '');
    if (option === 't' || option === 'terse') shape.terse = true;
    else if (option === 'f' || option === 'fields') shape.fields = (args.shift() ?? '').split(',');
    else if (option === 'g' || option === 'get-values') { shape.fields = (args.shift() ?? '').split(','); shape.terse = shape.bare = true; }
    else if (option === 'v' || option === 'version') { ctx.out(`nmcli tool, version ${m.distro === 'ubuntu' ? '1.46.0' : '1.52.0-3.el9_6'}\n`); return 0; }
    else if (option === 'h' || option === 'help') { ctx.out(NMCLI_USAGE); return 0; }
    else if (option === 'c' || option === 'colors' || option === 'w' || option === 'wait' || option === 'e' || option === 'escape') args.shift();
    else if (option === 's' || option === 'show-secrets' || option === 'a' || option === 'ask' || option === 'o' || option === 'overview') continue;
    else if (['p', 'pretty', 'm', 'mode', 'offline'].includes(option)) throw cannot(ctx, word);
    else throw say(`Error: Option '${word}' is unknown, try 'nmcli -help'.\n`, 2);
  }
  const object = args.length ? abbreviated(args[0], ['general', 'networking', 'radio', 'connection', 'device', 'agent', 'monitor', 'help']) : '', rest = args.slice(1);
  if (object === undefined) throw misunderstood(args[0]);
  if (object === 'help') { ctx.out(NMCLI_USAGE); return 0; }
  if (!nmRuns(m)) throw say('Error: NetworkManager is not running.\n', 8);
  const online = net(m).routes.some(r => r.to === 'default'), managed = net(m).links.some(link => link.type !== 'loopback' && activeProfile(m, link.name));
  const connectivity = !state.networking ? 'none' : online ? 'full' : managed ? 'limited' : 'none';
  const card = net(m).links.some(link => link.type === 'wifi'), radio = { 'WIFI-HW': card ? 'enabled' : 'missing', WIFI: state.wifi ? 'enabled' : 'disabled', 'WWAN-HW': 'missing', WWAN: 'enabled' };
  // Its first change of state takes a moment.
  const pause = () => ctx.sh.wait(0.4);
  if (object === 'connection') { if (/^(u|do)/.test(rest[0] ?? '')) await pause(); return connection(ctx, shape, rest); }
  if (object === 'device') { if (/^(c|up|disc|do)/.test(rest[0] ?? '')) await pause(); return device(ctx, shape, rest); }
  if (object === 'networking') {
    const verb = rest.length ? abbreviated(rest[0], ['on', 'off', 'connectivity', 'help']) : '';
    if (verb === undefined) throw misunderstood(rest[0]);
    if (verb === '') { ctx.out(`${state.networking ? 'enabled' : 'disabled'}\n`); return 0; }
    if (verb === 'connectivity') { ctx.out(`${connectivity}\n`); return 0; }
    if (!root(ctx)) throw say(`Error: failed to set networking: Not authorized to ${verb === 'on' ? 'enable' : 'disable'} networking\n`);
    if (verb === 'off') { for (const link of net(m).links) if (managerOf(m, link.name) === 'NetworkManager') { deactivate(m, link.name); link.up = false; } state.networking = false; }
    else { state.networking = true; for (const link of net(m).links) if (managerOf(m, link.name) === 'NetworkManager') { link.up = true; state.held = []; autoconnect(m, link); } }
    return 0;
  }
  if (object === 'radio') {
    const verb = rest.length ? abbreviated(rest[0], ['all', 'wifi', 'wwan', 'help']) : 'all';
    if (!verb) throw misunderstood(rest[0]);
    if (rest[1]) { if (!root(ctx)) throw say('Error: failed to set Wi-Fi radio: Insufficient privileges\n'); if (verb !== 'wwan') state.wifi = rest[1] === 'on'; return 0; }
    if (verb !== 'all') { ctx.out(`${verb === 'wifi' ? radio.WIFI : radio.WWAN}\n`); return 0; }
    return sheet(ctx, shape, [radio], ['WIFI-HW', 'WIFI', 'WWAN-HW', 'WWAN'], ['WIFI-HW', 'WIFI', 'WWAN-HW', 'WWAN'], 'radio');
  }
  if (object === 'general') {
    const verb = rest.length ? abbreviated(rest[0], ['status', 'hostname', 'permissions', 'logging', 'reload', 'help']) : 'status';
    if (!verb) throw misunderstood(rest[0]);
    if (verb === 'help') { ctx.out(NMCLI_GEN_USAGE); return 0; }
    if (verb === 'hostname') {
      if (!rest[1]) { ctx.out(`${m.hostname}\n`); return 0; }
      if (!root(ctx)) throw say('Error: failed to set hostname: Not authorized to save the hostname\n');
      m.hostname = rest[1]; m.put('/etc/hostname', `${rest[1]}\n`);
      return 0;
    }
    if (verb !== 'status') throw cannot(ctx, `general ${verb}`);
    const row = { STATE: !state.networking ? 'asleep' : managed ? online ? 'connected' : 'connected (local only)' : 'disconnected', CONNECTIVITY: connectivity, ...radio };
    return sheet(ctx, shape, [row], ['STATE', 'CONNECTIVITY', 'WIFI-HW', 'WIFI', 'WWAN-HW', 'WWAN'], ['RUNNING', 'VERSION', 'STATE', 'STARTUP', 'CONNECTIVITY', 'NETWORKING', 'WIFI-HW', 'WIFI', 'WWAN-HW', 'WWAN'], 'general status');
  }
  if (object) throw cannot(ctx, object);
  // Alone: an overview.
  const parts = devices(ctx).map(link => {
    const status = stateOf(ctx, link), name = connectionOf(ctx, link), routes = net(m).routes.filter(r => r.dev === link.name).sort((a, b) => a.to === 'default' ? 1 : b.to === 'default' ? -1 : routeOrder(a, b));
    const lines = [`${link.name}: ${status}${name === '--' ? '' : ` to ${name}`}`, link.type === 'ethernet' ? '\t"Red Hat Virtio"' : `\t"${link.name}"`, `\t${link.type}${link.type === 'loopback' ? ' (unknown)' : link.type === 'ethernet' ? ' (virtio_net)' : ''}, ${link.mac.toUpperCase()}, ${link.type === 'ethernet' ? 'hw' : 'sw'}, mtu ${link.mtu}`];
    if (status.startsWith('connected')) {
      if (routes.some(r => r.to === 'default')) lines.push('\tip4 default');
      lines.push(...link.addresses.map(a => `\tinet4 ${a.ip}/${a.prefix}`), ...routes.map(r => `\troute4 ${r.to}${r.via ? ` via ${r.via}` : ''} metric ${r.metric ?? 0}`));
      if (link.type === 'loopback') lines.push('\tinet6 ::1/128'); else lines.push(`\tinet6 ${linkLocal(link.mac)}/64`, '\troute6 fe80::/64 metric 1024');
    }
    return `${lines.join('\n')}\n`;
  });
  const served = net(m).links.filter(link => activeProfile(m, link.name) && dnsOf(m, link.name).servers.length);
  ctx.out(`${parts.join('\n')}\n${served.length ? `DNS configuration:\n${served.map(link => `\tservers: ${dnsOf(m, link.name).servers.join(' ')}\n${dnsOf(m, link.name).search.length ? `\tdomains: ${dnsOf(m, link.name).search.join(' ')}\n` : ''}\tinterface: ${link.name}\n`).join('\n')}\n` : ''}Use "nmcli device show" to get complete information about known devices and\n"nmcli connection show" to get an overview on active connection profiles.\n\nConsult nmcli(1) and nmcli-examples(7) manual pages for complete usage details.\n`);
  return 0;
}

// netplan
function plan(ctx: Ctx, notes = 0) {
  const found = loadPlans(ctx.m, ctx.sh.cred.uid);
  for (let n = 0; n < notes; n++) for (const note of found.notes) ctx.err(`\n** (${n ? 'process' : 'generate'}:${ctx.sh.running?.pid ?? 1}): WARNING **: ${formatDate(ctx.m, ctx.sh, ctx.m.now(), '%H:%M:%S')}.${String(Math.floor(ctx.m.world.random() * 1000)).padStart(3, '0')}: ${note}\n`);
  return found;
}
async function netplan(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx;
  if (args[0] === '--debug') args.shift();
  const verb = args[0], rest = args.slice(1);
  if (!verb) { ctx.out(`You need to specify a command\n${NETPLAN_USAGE}`); return 64; }
  if (verb === 'help' || verb === '--help' || verb === '-h') { ctx.out(NETPLAN_USAGE); return 0; }
  if (!['apply', 'generate', 'get', 'info', 'ip', 'set', 'rebind', 'status', 'try'].includes(verb)) throw say(`usage: /usr/sbin/netplan  [-h] [--debug]  ...\n/usr/sbin/netplan : error: argument : invalid choice: '${verb}' (choose from 'help', 'apply', 'generate', 'get', 'info', 'ip', 'set', 'rebind', 'status', 'try')\n`, 2);
  if (rest.includes('--help') || rest.includes('-h')) { ctx.out(NETPLAN_USAGE); return 0; }
  const guard = <T>(make: () => T, status: number, before = ''): T => { try { return make(); } catch (error) { if (error instanceof PlanFault || error instanceof YamlError) throw say(`${before}${error.message}\n`, status); throw error; } };
  if (verb === 'generate') { guard(() => plan(ctx, 1), root(ctx) ? 1 : 78); return 0; }
  if (verb === 'get') {
    const text = writeNetplan(guard(() => plan(ctx, 1), 1, 'Command failed: '));
    if (!rest[0] || rest[0] === 'all') { ctx.out(text); return 0; }
    // A part of it, by its dotted name.
    let lines = text.replace(/\n$/, '').split('\n').slice(1).map(line => line.slice(2));
    for (const key of rest[0].replace(/^network\.?/, '').split('.').filter(Boolean)) {
      const at = lines.findIndex(line => line === `${key}:` || line.startsWith(`${key}: `));
      if (at < 0) { ctx.out('null\n'); return 0; }
      if (lines[at] !== `${key}:`) { ctx.out(`${lines[at].slice(key.length + 2)}\n`); return 0; }
      const inner: string[] = [];
      for (const line of lines.slice(at + 1)) { if (/^\S/.test(line) && !line.startsWith('-')) break; inner.push(line); }
      lines = inner.every(line => line.startsWith('-') || line.startsWith('  ')) && inner[0]?.startsWith('-') ? inner : inner.map(line => line.slice(2));
    }
    ctx.out(`${lines.join('\n')}\n`);
    return 0;
  }
  if (verb === 'status') return planStatus(ctx, rest);
  if (verb === 'info') { ctx.out('netplan.io:\n  website: "https://netplan.io/"\n  features:\n  - dhcp-use-domains\n  - auth-phase2\n  - ipv6-mtu\n  - modems\n  - sriov\n  - openvswitch\n  - activation-mode\n  - eswitch-mode\n  - infiniband\n  - regdom\n  - vxlan\n  - generated-supplicant\n  - default-routes\n  - vrfs\n  - tunnels\n'); return 0; }
  if (verb === 'ip' || verb === 'rebind') throw cannot(ctx, verb);
  if (verb === 'set') {
    let hint = '';
    const pairs: string[] = [];
    for (let i = 0; i < rest.length; i++) if (rest[i] === '--origin-hint') hint = rest[++i] ?? ''; else if (rest[i].startsWith('--origin-hint=')) hint = rest[i].slice(14); else if (rest[i].startsWith('-')) throw cannot(ctx, rest[i]); else pairs.push(rest[i]);
    const [pair = ''] = pairs, at = pair.indexOf('=');
    if (at < 0) throw say('Invalid value specified\n');
    if (!root(ctx)) throw say(`Command failed: Cannot open /etc/netplan/${hint || '70-netplan-set'}.yaml: Permission denied\n`);
    try { setPlan(ctx, hint, pair.slice(0, at).replace(/^network\./, '').split('.'), pair.slice(at + 1)); }
    catch (error) { if (error instanceof PlanFault || error instanceof YamlError) throw say(`Command failed: ${bare(error.message).split('\n')[0]}\n`); throw error; }
    return 0;
  }
  // apply, try
  if (!root(ctx)) { guard(() => plan(ctx, 0), 78); throw say(verb === 'try' ? 'You need to be root to run netplan try\n' : 'Failed to reload daemon: Interactive authentication required.\nSee system logs and \'systemctl status\' for details.\n', 1); }
  let next: Netplan;
  // try shows the fault without saying where it is.
  try { next = plan(ctx, 3); } catch (error) { if (!(error instanceof PlanFault || error instanceof YamlError)) throw error; throw say(`${verb === 'try' ? bare(error.message) : error.message}\n`, 78); }
  if (verb === 'apply') { await ctx.sh.wait(0.5); if (Object.values(next.ethernets).some(def => (def.renderer ?? next.renderer) !== 'NetworkManager') && findUnit(m, 'systemd-networkd')) startUnit(m, 'systemd-networkd'); applyPlans(m, next); return 0; }
  const at = rest.findIndex(word => word.startsWith('--timeout')), seconds = at < 0 ? 120 : Number(rest[at].includes('=') ? rest[at].split('=')[1] : rest[at + 1]) || 120;
  const before = structuredClone({ plan: plans(m), links: net(m).links, routes: net(m).routes, active: nm(m).active, profiles: nm(m).profiles, dns: net(m).links.map(link => [link.name, dnsOf(m, link.name)] as const) });
  applyPlans(m, next);
  ctx.out('Do you want to keep these settings?\n\n\nPress ENTER before the timeout to accept the new configuration\n\n\n');
  const back = () => { plans(m).ethernets = before.plan.ethernets; plans(m).renderer = before.plan.renderer; net(m).links = before.links; net(m).routes = before.routes; nm(m).active = before.active; nm(m).profiles = before.profiles; for (const [name, dns] of before.dns) setDns(m, name, dns.servers, dns.search); };
  // The practice shell can't both count down and listen, so it asks first and lets the time run out on Ctrl+D.
  ctx.out(`Changes will revert in ${seconds} seconds`);
  let kept = false;
  try { kept = await ctx.in.readLine() !== null; if (!kept) await ctx.sh.wait(seconds); } catch (error) { if (!(error instanceof Killed)) throw error; }
  if (kept) { ctx.out('Configuration accepted.\n'); return 0; }
  back();
  ctx.out('\nReverting.\n');
  return 0;
}
const bare = (message: string) => message.replace(/^\/\S+?:\d+:\d+: /, '');
// netplan set: changes the file that already has the card, and leaves out files with nothing left in them.
function setPlan(ctx: Ctx, hint: string, keys: string[], value: string) {
  const { m } = ctx, dir = m.fs.has('/etc/netplan'), id = keys[0] === 'ethernets' ? keys[1] : undefined;
  const files = Object.fromEntries((dir?.type === 'd' ? m.fs.list(dir) : []).filter(name => name.endsWith('.yaml')).map(name => [`/etc/netplan/${name}`, readNetplan(empty(), `/etc/netplan/${name}`, m.text(`/etc/netplan/${name}`))]));
  if (Object.values(files).some(plan => plan.others.length)) throw cannot(ctx, 'set');
  const having = Object.keys(files).filter(path => id !== undefined && files[path].ethernets[id]);
  const target = !hint && having.length ? having.at(-1)! : `/etc/netplan/${hint || '70-netplan-set'}.yaml`;
  // The real one says nothing and changes nothing here: the renderer needs --origin-hint once a file has a card.
  if (!hint && keys.join() === 'renderer' && Object.values(files).some(plan => Object.keys(plan.ethernets).length)) return;
  const gathered = files[target] ?? empty();
  if (!hint && id !== undefined && having.length > 1) {
    const whole = empty();
    for (const path of having) readNetplan(whole, path, writeNetplan({ ...empty(), ethernets: { [id]: files[path].ethernets[id] } }));
    for (const path of having) delete files[path].ethernets[id];
    gathered.ethernets[id] = whole.ethernets[id];
  }
  let lines = writeNetplan(gathered).split('\n').slice(0, -1);
  if (value === 'null') {
    let from = 0, to = lines.length;
    for (let i = 0; i < keys.length && from >= 0; i++) {
      const pad = '  '.repeat(i + 1), at = lines.findIndex((line, n) => n >= from && n < to && (line === `${pad}${keys[i]}:` || line.startsWith(`${pad}${keys[i]}: `)));
      const end = lines.findIndex((line, n) => n > at && !line.startsWith(`${pad}  `) && !line.startsWith(`${pad}-`));
      [from, to] = at < 0 ? [-1, -1] : [at, end < 0 ? lines.length : end];
    }
    if (from >= 0) lines = [...lines.slice(0, from), ...lines.slice(to)];
    while (/^ +[^ ]+:$/.test(lines.at(-1) ?? '')) lines.pop();
  }
  files[target] = lines.length > 1 ? readNetplan(empty(), target, `${lines.join('\n')}\n`) : empty();
  // Written as nested keys and read on top of what the file has.
  if (value !== 'null') readNetplan(files[target], target, `network:\n  version: 2\n${keys.map((key, i) => `${'  '.repeat(i + 1)}${key}:${i === keys.length - 1 ? ` ${value}` : ''}\n`).join('')}`);
  for (const [path, plan] of Object.entries(files)) {
    for (const [name, def] of Object.entries(plan.ethernets)) if (!planLines(def).length) delete plan.ethernets[name];
    if (path !== target && !having.includes(path)) continue;
    if (plan.renderer || Object.keys(plan.ethernets).length) m.put(path, writeNetplan(plan), { mode: 0o600 }); else if (m.fs.has(path)) m.fs.unlink(path, { uid: 0, gid: 0, groups: [0] });
  }
}
const empty = (): Netplan => ({ ethernets: {}, others: [], notes: [] });
function planStatus(ctx: Ctx, args: string[]): number {
  const { m } = ctx, only = args.find(word => !word.startsWith('-')), all = args.includes('--all') || args.includes('-a');
  for (const word of args) if (word.startsWith('-') && !['--all', '-a', '--verbose', '-v'].includes(word)) throw cannot(ctx, word);
  if (!root(ctx) && findUnit(m, 'systemd-networkd')?.active !== 'active') throw say('ERROR:root:Error: systemd-networkd is not running\n');
  if (only && !linkOf(m, only)) throw say(`Could not find interface ${only}\n`);
  const { links, routes, search } = net(m), on = routes.some(r => r.to === 'default');
  const shown = links.filter(link => (only ? link.name === only : all || link.up));
  const pad = (key: string, value: string) => `${key.padStart(17)}: ${value}\n`;
  let out = `${pad('Online state', on ? 'online' : 'offline')}${pad('DNS Addresses', '127.0.0.53 (stub)')}${pad('DNS Search', search.join('\n                   ') || '.')}`;
  for (const link of shown) {
    const by = managerOf(m, link.name), dns = dnsOf(m, link.name), lines = (key: string, values: string[]) => values.length ? pad(key, values.join('\n                   ')) : '';
    out += `\n●  ${links.indexOf(link) + 1}: ${link.name} ethernet ${link.type === 'loopback' ? 'UNKNOWN/UP' : link.up ? 'UP' : 'DOWN'} (${by === 'networkd' ? `networkd: ${link.name}` : by ? `NetworkManager: ${plans(m).ethernets[link.name] ? link.name : `NM-${nm(m).active[link.name] ?? ''}`}` : 'unmanaged'})\n${pad('MAC Address', `${link.mac}${link.type === 'loopback' ? '' : ' (Red Hat, Inc.)'}`)}`;
    out += lines('Addresses', [...link.addresses.map(a => `${a.ip}/${a.prefix}${a.dynamic ? ' (dynamic, dhcp)' : ''}`), ...(link.up ? [link.type === 'loopback' ? '::1/128' : `${linkLocal(link.mac)}/64 (link)`] : [])]);
    if (link.type === 'loopback') continue;
    out += lines('DNS Addresses', dns.servers) + lines('DNS Search', dns.search);
    out += lines('Routes', [...routes.filter(r => r.dev === link.name).sort(routeOrder).map(r => `${r.to.replace(/\/32$/, '')}${r.via ? ` via ${r.via}` : ''}${r.src ? ` from ${r.src}` : ''}${r.metric !== undefined ? ` metric ${r.metric}` : ''} (${[r.proto === 'kernel' ? 'link' : r.proto ?? 'boot', ...(r.via || r.proto === 'kernel' ? [] : ['link'])].join(', ')})`), ...(link.up ? ['fe80::/64 metric 256'] : [])]);
  }
  const hidden = links.length - shown.length;
  ctx.out(`${out}${hidden ? `\n${hidden} inactive interfaces hidden. Use "--all" to show all.\n` : ''}`);
  return 0;
}

// ifup, ifdown, ifquery
function ifupdown(ctx: Ctx, args: string[]): number {
  const { m, name: me } = ctx, given = args.filter(arg => !arg.startsWith('-')), every = args.includes('-a') || args.includes('--all'), force = args.includes('--force'), listing = args.includes('--list') || args.includes('-l'), states = args.includes('--state');
  for (const arg of args) if (arg.startsWith('-') && !['-a', '--all', '--force', '-v', '--verbose', '--list', '-l', '--state'].includes(arg)) throw cannot(ctx, arg);
  const { auto, ifaces, fault } = readInterfaces(m);
  if (!given.length && !every && !listing && !states) throw say(`${me}: no interface(s) specified\n${me}: Use --help for help\n`);
  if (fault) throw say(`${me}: ${fault}\n${me}: couldn't read interfaces file "/etc/network/interfaces"\n`);
  if (listing) { for (const name of auto.length ? auto : ['lo']) ctx.out(`${name}\n`); return 0; }
  if (states) { for (const name of ifStates(m).sort()) ctx.out(`${name}=${name}\n`); return 0; }
  if (me === 'ifquery') {
    for (const name of given) {
      const found = ifaces.filter(iface => iface.name === name);
      if (!found.length) throw say(`ifquery: unknown interface ${name}\n`);
      for (const iface of found) for (const [key, value] of iface.options) ctx.out(`${key}: ${key === 'address' ? value.split('/')[0] : value}\n`);
    }
    return 0;
  }
  if (!root(ctx)) throw say(`${me}: failed to lock lockfile /run/network/.ifstate.lock: Permission denied\n`);
  const down = me === 'ifdown', names = every ? down ? ifStates(m) : [...new Set(['lo', ...auto])] : given;
  let status = 0;
  for (const name of names) {
    const up = ifStates(m).includes(name), found = ifaces.filter(iface => iface.name === name);
    if (!down && up && !force) { if (!every) ctx.err(`ifup: interface ${name} already configured\n`); continue; }
    if (!found.length && !(down && up) && name !== 'lo') { ctx.err(`${me}: unknown interface ${name}\n`); status = 1; continue; }
    if (down && !up && !force) { ctx.err(`ifdown: interface ${name} not configured\n`); continue; }
    const link = linkOf(m, name);
    if (down) {
      setIfState(m, ifStates(m).filter(other => other !== name));
      if (link) { if (name === 'lo') link.up = false; else { if (found.some(iface => iface.method === 'dhcp')) ctx.err(dhclient(link, 'release')); flush(m, link); link.up = false; setDns(m, name, [], []); } }
      continue;
    }
    if (!link) { ctx.err(`Cannot find device "${name}"\nifup: failed to bring up ${name}\n`); status = 1; continue; }
    if (name === 'lo') { link.up = true; if (!link.addresses.length) addAddress(m, link, { ip: '127.0.0.1', prefix: 8 }); }
    const missing = found.map(iface => raise(m, iface)).find(Boolean);
    if (missing) { ctx.err(`ifup: missing required variable: ${missing}\nifup: missing required configuration variables for interface ${name}/inet\nifup: failed to bring up ${name}\n`); status = 1; continue; }
    if (found.some(iface => iface.method === 'dhcp')) ctx.err(dhclient(link, 'ask'));
    setIfState(m, [...ifStates(m).filter(other => other !== name), name]);
  }
  return status;
}
const dhclient = (link: Link, what: 'ask' | 'release') => {
  const ip = link.addresses.find(a => a.dynamic)?.ip ?? '';
  const head = `${what === 'release' ? 'Killed old client process\n' : ''}Internet Systems Consortium DHCP Client 4.4.3-P1\nCopyright 2004-2022 Internet Systems Consortium.\nAll rights reserved.\nFor info, please visit https://www.isc.org/software/dhcp/\n\nListening on LPF/${link.name}/${link.mac}\nSending on   LPF/${link.name}/${link.mac}\nSending on   Socket/fallback\n`;
  return what === 'release' ? `${head}DHCPRELEASE of ${ip} on ${link.name} to 192.168.1.1 port 67 (xid=0x218bd843)\n` : `${head}DHCPDISCOVER on ${link.name} to 255.255.255.255 port 67 interval 3 (xid=0xc83b7631)\nDHCPOFFER of ${ip} from 192.168.1.1\nDHCPREQUEST for ${ip} on ${link.name} to 255.255.255.255 port 67 (xid=0x31763bc8)\nDHCPACK of ${ip} from 192.168.1.1 (xid=0xc83b7631)\nbound to ${ip} -- renewal in 41839 seconds.\n`;
};

programs({
  nmcli, netplan,
  nmtui(ctx) { ctx.out('nmtui は、メニュー画面でネットワークを設定するプログラムです。この練習用の環境では動きません。\n同じことが nmcli でできます:\n  接続の一覧            nmcli connection show\n  接続の設定を変える    nmcli connection modify 接続名 ipv4.method manual ipv4.addresses 192.168.1.50/24 ipv4.gateway 192.168.1.1 ipv4.dns 192.168.1.1\n  変えた設定を使う      nmcli connection up 接続名\n  ホスト名を変える      nmcli general hostname 名前\n'); return 0; },
  ifup: ifupdown, ifdown: ifupdown, ifquery: ifupdown,
  networkctl(ctx, args) {
    const { m } = ctx, verb = args[0] ?? 'list', { links } = net(m);
    const setup = (link: Link) => managerOf(m, link.name) === 'networkd' ? 'configured' : 'unmanaged', operational = (link: Link) => link.type === 'loopback' ? 'carrier' : !link.up ? 'off' : link.addresses.length ? 'routable' : 'degraded';
    if (verb === 'list') {
      const rows = [['IDX', 'LINK', 'TYPE', 'OPERATIONAL', 'SETUP'], ...links.map((link, i) => [String(i + 1), link.name, link.type === 'loopback' ? 'loopback' : link.type === 'wifi' ? 'wlan' : link.type === 'bridge' ? 'bridge' : 'ether', operational(link), setup(link)])];
      const width = rows[0].map((_, i) => Math.max(...rows.map(row => row[i].length)));
      ctx.out(`${rows.map(row => `${row.map((cell, i) => i === 0 ? cell.padStart(width[i]) : i === row.length - 1 ? cell : cell.padEnd(width[i])).join(' ')}\n`).join('')}\n${links.length} links listed.\n`);
      return 0;
    }
    if (verb === 'reload' || verb === 'renew' || verb === 'reconfigure') { if (!root(ctx)) throw say('Failed to reload network settings: Interactive authentication required.\n'); if (verb !== 'reload') applyPlans(m, plans(m)); return 0; }
    if (verb !== 'status') throw say(`Unknown command verb '${verb}'.\n`);
    const link = args[1] ? linkOf(m, args[1]) : undefined;
    if (args[1] && !link) throw say(`Interface "${args[1]}" not found.\n`);
    const picked = link ? [link] : links.filter(entry => entry.type !== 'loopback'), list = (key: string, values: string[]) => values.length ? `${key.padStart(17)}: ${values.join(`\n${' '.repeat(19)}`)}\n` : '';
    const gateways = net(m).routes.filter(r => r.to === 'default' && r.via).map(r => r.via!);
    ctx.out(`${link ? `● ${links.indexOf(link) + 1}: ${link.name}\n${list('Link File', ['/usr/lib/systemd/network/99-default.link'])}${list('Network File', managerOf(m, link.name) === 'networkd' ? [`/run/systemd/network/10-netplan-${link.name}.network`] : ['n/a'])}` : ''}${list('State', [`${picked[0] ? operational(picked[0]) : 'off'}${link ? ` (${setup(link)})` : ''}`])}${link ? list('Online state', [link.up ? 'online' : 'offline']) + list('Type', [link.type === 'loopback' ? 'loopback' : 'ether']) + list('Hardware Address', [link.mac]) + list('MTU', [String(link.mtu)]) : list('Online state', [gateways.length ? 'online' : 'offline'])}${list('Address', picked.flatMap(entry => [...entry.addresses.map(a => `${a.ip}${link ? a.dynamic ? ' (DHCP4 via 192.168.1.1)' : '' : ` on ${entry.name}`}`), ...(entry.up && entry.type !== 'loopback' ? [`${linkLocal(entry.mac)}${link ? '' : ` on ${entry.name}`}`] : [])]))}${list('Gateway', gateways.map(ip => link ? ip : `${ip} on ${picked[0]?.name}`))}${list('DNS', net(m).dns)}`);
    return 0;
  },
  async iw(ctx, args) {
    const { m } = ctx, cards = net(m).links.filter(link => link.type === 'wifi');
    const fail = (why: string, code: number) => say(`command failed: ${why} (-${code})\n`, 256 - code);
    if (args[0] === '--version') { ctx.out('iw version 6.7\n'); return 0; }
    // A lab gives the computer a wireless card with this.
    if ((args[0] === 'phy' && args[2] === 'interface' && args[3] === 'add') || (args[0] === 'phy0' && args[1] === 'interface')) {
      if (!root(ctx)) throw fail('Operation not permitted', 1);
      const name = args[args.indexOf('add') + 1];
      if (linkOf(m, name)) throw fail('Too many open files in system', 23);
      net(m).links.push({ name, mac: '52:54:00:12:34:30', type: 'wifi', up: false, addresses: [], mtu: 1500 });
      return 0;
    }
    if (args[0] === 'phy' || args[0] === 'list') { if (cards.length) ctx.out('Wiphy phy0\n\twiphy index: 0\n\tmax # scan SSIDs: 20\n\tBand 1:\n\t\tFrequencies:\n\t\t\t* 2437.0 MHz [6] (20.0 dBm)\n\tBand 2:\n\t\tFrequencies:\n\t\t\t* 5180.0 MHz [36] (20.0 dBm)\n\tSupported interface modes:\n\t\t * managed\n\t\t * monitor\n'); return 0; }
    if (args[0] !== 'dev') throw cannot(ctx, args[0] ?? 'iw');
    const now = (link: Link) => AIR.find(air => air.ssid === activeProfile(m, link.name)?.set['wifi.ssid']);
    if (!args[1]) { if (cards.length) ctx.out(`phy#0\n${cards.map(link => `\tInterface ${link.name}\n\t\tifindex ${net(m).links.indexOf(link) + 1}\n\t\twdev 0x1\n\t\taddr ${link.mac}\n${now(link) ? `\t\tssid ${now(link)!.ssid}\n` : ''}\t\ttype managed\n${now(link) ? `\t\tchannel ${now(link)!.channel} (${now(link)!.frequency} MHz), width: 20 MHz, center1: ${now(link)!.frequency} MHz\n` : ''}\t\ttxpower 20.00 dBm\n`).join('')}`); return 0; }
    const link = linkOf(m, args[1]);
    if (!link) throw fail('No such device', 19);
    if (link.type !== 'wifi') throw fail('Operation not supported', 95);
    const signal = (level: number) => Math.round(level / 2 - 100);
    if (args[2] === 'link') { const air = now(link); ctx.out(air ? `Connected to ${air.bssid.toLowerCase()} (on ${link.name})\n\tSSID: ${air.ssid}\n\tfreq: ${air.frequency}.0\n\tRX: 1284021 bytes (4210 packets)\n\tTX: 201344 bytes (1503 packets)\n\tsignal: ${signal(air.signal)} dBm\n\trx bitrate: 130.0 MBit/s MCS 15\n\ttx bitrate: 130.0 MBit/s MCS 15\n` : 'Not connected.\n'); return 0; }
    if (args[2] === 'info') { ctx.out(`Interface ${link.name}\n\tifindex ${net(m).links.indexOf(link) + 1}\n\twdev 0x1\n\taddr ${link.mac}\n\ttype managed\n\twiphy 0\n\ttxpower 20.00 dBm\n`); return 0; }
    if (args[2] !== 'scan') throw cannot(ctx, args[2] ?? '');
    if (!root(ctx)) throw fail('Operation not permitted', 1);
    if (!link.up) throw fail('Network is down', 100);
    await ctx.sh.wait(2);
    ctx.out(AIR.map(air => `BSS ${air.bssid.toLowerCase()}(on ${link.name})${air === now(link) ? ' -- associated' : ''}\n\tfreq: ${air.frequency}.0\n\tcapability: ESS${air.password ? ' Privacy' : ''} ShortSlotTime (0x0${air.password ? '411' : '401'})\n\tsignal: ${signal(air.signal)}.00 dBm\n\tlast seen: ${Math.floor(20 + m.world.random() * 400)} ms ago\n\tSSID: ${air.ssid}\n\tDS Parameter set: channel ${air.channel}\n${air.password ? '\tRSN:\t * Version: 1\n\t\t * Group cipher: CCMP\n\t\t * Pairwise ciphers: CCMP\n\t\t * Authentication suites: PSK\n' : ''}`).join(''));
    return 0;
  },
});
only('ubuntu', 'netplan', 'ifup', 'ifdown', 'ifquery', 'networkctl');
sbin('netplan', 'ifup', 'ifdown', 'ifquery', 'iw');
