// What the show commands print. The layouts are those of IOS XE 17, checked against published parsers of its output
// (scripts/infra/net/formats.py).
import { shortName, vlanText, vlanList } from './grammar.ts';
import { globals, has, isNetwork, macOf, section, sections, value, values, type Device, type Section } from './device.ts';

import { classful, inNet, ip6Text, ipText, lengthOf, macText, networkOf, parseIp } from './ip.ts';
import { LEVELS, passwordOf, sectionLines, written } from './config.ts';
import type { Group, L3, Net, OspfLink, Port, Route, Route6, StpView } from './net.ts';

const pad = (text: string | number, size: number) => String(text).padEnd(size);
const left = (text: string | number, size: number) => String(text).padStart(size);
type Part = string | null | undefined | false;
const lines = (...parts: (Part | Part[])[]) => parts.flat().filter((part): part is string => typeof part === 'string').join('\n');
const span = (seconds: number) => { const two = (n: number) => String(Math.floor(n)).padStart(2, '0'); return seconds >= 86400 ? `${Math.floor(seconds / 86400)}d${two((seconds % 86400) / 3600)}h` : `${two(seconds / 3600)}:${two((seconds % 3600) / 60)}:${two(seconds % 60)}`; };
const age = (net: Net) => span(Math.max(0, net.data.clock));
export const uptime = (net: Net) => { const minutes = Math.floor(net.data.clock / 60) + 12; return minutes < 60 ? `${minutes} minutes` : `${Math.floor(minutes / 60)} hour${minutes >= 120 ? 's' : ''}, ${minutes % 60} minutes`; };
const ifaces = (dev: Device) => sectionsInOrder(dev).map(s => s.head.slice(10));
const KINDS = ['Vlan', 'GigabitEthernet', 'Port-channel', 'Loopback'];
function sectionsInOrder(dev: Device): Section[] {
  const rank = (s: Section) => { const name = s.head.slice(10); return KINDS.findIndex(kind => name.startsWith(kind)) * 1e9 + name.replace(/^\D+/, '').split(/[/.]/).reduce((sum, n, i) => sum + Number(n) * [1e6, 1e4, 1e2, .001][i], 0); };
  return sections(dev, 'interface ').sort((a, b) => rank(a) - rank(b));
}
const bandwidthOf = (net: Net, dev: Device, name: string) => Number(value(section(dev, `interface ${name}`), 'bandwidth') ?? (name.startsWith('Loopback') ? 8000000 : name.startsWith('Port') ? (net.view.ports.get(dev.name)!.find(p => p.name === name)?.speed ?? 1000) * 1000 : (net.view.link.get(`${dev.name} ${name.replace(/\..*/, '')}`)?.speed ?? 1000) * 1000));

export function running(net: Net, dev: Device, only?: string): string {
  if (only) { const s = section(dev, `interface ${only}`); if (!s) return "% Invalid input detected at '^' marker."; const body = ['!', s.head, ...sectionLines(s).map(text => ` ${text}`), 'end', '']; return lines('Building configuration...', '', `Current configuration : ${body.join('\n').length} bytes`, body); }
  const body = lines('!', 'version 17.12', written(dev.run), 'end', '');
  return lines('Building configuration...', '', `Current configuration : ${body.length} bytes`, body);
}
export const startup = (dev: Device) => dev.saved ? lines(`Using ${written(dev.saved).join('\n').length} out of 33554432 bytes`, '!', 'version 17.12', written(dev.saved), 'end', '') : 'startup-config is not present';

export function version(net: Net, dev: Device): string {
  const router = dev.spec.kind === 'router';
  return lines('Cisco IOS XE Software, Version 17.12.04', `Cisco IOS Software [Dublin], ${router ? 'ISR Software (X86_64_LINUX_IOSD-UNIVERSALK9-M)' : 'Catalyst L3 Switch Software (CAT9K_LITE_IOSXE)'}, Version 17.12.4, RELEASE SOFTWARE (fc3)`, '（この練習用の環境は、上のソフトウェアの表示をまねたものです。本物ではありません。）', '',
    `${value(globals(dev), 'hostname')} uptime is ${uptime(net)}`, 'System returned to ROM by power-on', `System image file is "flash:packages.conf"`, '', `${dev.ports.length} Gigabit Ethernet interfaces`, '', 'Configuration register is 0x2102', '');
}

// ---- interfaces
export function ipBrief(net: Net, dev: Device, only?: string): string {
  return lines('Interface              IP-Address      OK? Method Status                Protocol', ifaces(dev).filter(name => !only || name === only).map(name => {
    const s = section(dev, `interface ${name}`), status = net.status(dev, name), ip = value(s, 'ip address');
    const own = net.l3(dev, name)[0], shown = ip === 'dhcp' ? own?.ip != null ? ipText(own.ip) : 'unassigned' : ip?.split(' ')[0] ?? 'unassigned';
    return `${pad(name, 22)} ${pad(shown, 15)} YES ${pad(ip === 'dhcp' ? 'DHCP' : ip ? 'manual' : 'unset', 6)} ${pad(status.line, 21)} ${pad(status.protocol, 8)}`.trimEnd();
  }));
}
export function interfaces(net: Net, dev: Device, only?: string): string {
  return lines(ifaces(dev).filter(name => !only || name === only).flatMap(name => {
    const s = section(dev, `interface ${name}`), { line, protocol } = net.status(dev, name), port = name.replace(/\..*$/, ''), link = net.view.link.get(`${dev.name} ${port}`), c = net.counters(dev, port), i = net.l3(dev, name)[0];
    const switchport = dev.spec.kind === 'switch' && !/Vlan|Loop/.test(name) && !has(s, 'no switchport');
    const down = dev.down[name], detail = !name.startsWith('Vlan') && dev.spec.kind === 'switch' && !name.startsWith('Loop') ? down ? ` (err-disabled)` : protocol === 'up' ? ' (connected)' : line === 'administratively down' ? ' (disabled)' : ' (notconnect)' : '';
    const mac = macText(macOf(dev, name)), bandwidth = bandwidthOf(net, dev, name), wired = name.startsWith('Gigabit') && !name.includes('.');
    return [
      `${name} is ${line === 'administratively down' ? line : `${line === 'up' ? 'up' : 'down'}`}, line protocol is ${protocol}${detail} `,
      `  Hardware is ${name.startsWith('Loop') ? 'Loopback' : name.startsWith('Vlan') ? `Ethernet SVI, address is ${mac} (bia ${mac})` : name.startsWith('Port') ? `EtherChannel, address is ${mac} (bia ${mac})` : `${dev.spec.kind === 'router' ? 'ISR4331-3x1GE' : 'Gigabit Ethernet'}, address is ${mac} (bia ${mac})`}`,
      value(s, 'description') && `  Description: ${value(s, 'description')}`,
      i?.ip != null && !switchport && `  Internet address is ${ipText(i.ip)}/${i.length}`,
      `  MTU ${name.startsWith('Loop') ? 1514 : 1500} bytes, BW ${bandwidth} Kbit/sec, DLY ${name.startsWith('Loop') ? 5000 : 10} usec, `,
      '     reliability 255/255, txload 1/255, rxload 1/255',
      name.includes('.') ? `  Encapsulation 802.1Q Virtual LAN, Vlan ID  ${/\d+/.exec(value(s, 'encapsulation')?.slice(6) ?? '1')}.` : `  Encapsulation ${name.startsWith('Loop') ? 'LOOPBACK' : 'ARPA'}, loopback not set`,
      wired && '  Keepalive not supported ',
      wired && `  ${link?.up ? `${link.duplex === 'full' ? 'Full' : 'Half'}${dev.spec.kind === 'router' ? ' Duplex' : '-duplex'}, ${link.speed}${dev.spec.kind === 'router' ? 'Mbps' : 'Mb/s'}` : 'Auto-duplex, Auto-speed'}, ${dev.spec.kind === 'router' ? `link type is auto, media type is ${link?.link.fiber ? 'SX' : 'RJ45'}` : `media type is ${link?.link.fiber ? '1000BaseSX SFP' : '10/100/1000BaseTX'}`}`,
      wired && '  output flow-control is off, input flow-control is off',
      '  ARP type: ARPA, ARP Timeout 04:00:00',
      '  Last input 00:00:02, output 00:00:01, output hang never', '  Last clearing of "show interface" counters never',
      '  Input queue: 0/375/0/0 (size/max/drops/flushes); Total output drops: 0', '  Queueing strategy: fifo', '  Output queue: 0/40 (size/max)',
      '  5 minute input rate 0 bits/sec, 0 packets/sec', '  5 minute output rate 0 bits/sec, 0 packets/sec',
      `     ${c.in} packets input, ${c.in * 114} bytes, 0 no buffer`, '     Received 0 broadcasts (0 IP multicasts)', `     ${c.runts} runts, 0 giants, 0 throttles `,
      `     ${c.crc + c.runts} input errors, ${c.crc} CRC, 0 frame, 0 overrun, 0 ignored`, '     0 watchdog, 0 multicast, 0 pause input',
      `     ${c.out} packets output, ${c.out * 114} bytes, 0 underruns`, `     0 output errors, ${c.collisions} collisions, 1 interface resets`, '     0 unknown protocol drops', `     0 babbles, ${c.late} late collision, 0 deferred`, '     0 lost carrier, 0 no carrier, 0 pause output', '     0 output buffer failures, 0 output buffers swapped out',
    ];
  }));
}
export function description(net: Net, dev: Device): string {
  return lines('Interface                      Status         Protocol Description', ifaces(dev).map(name => { const st = net.status(dev, name); return `${pad(shortName(name), 30)} ${pad(st.line === 'administratively down' ? 'admin down' : st.line, 14)} ${pad(st.protocol, 8)} ${value(section(dev, `interface ${name}`), 'description') ?? ''}`.trimEnd(); }));
}
const portStatus = (net: Net, dev: Device, name: string) => dev.down[name] ? 'err-disabled' : has(section(dev, `interface ${name}`), 'shutdown') ? 'disabled' : net.bundle(dev, name)?.flag === 's' ? 'suspended' : (name.startsWith('Port') ? net.view.ports.get(dev.name)!.find(p => p.name === name)?.up : net.lineUp(dev, name)) ? 'connected' : 'notconnect';
const switchPorts = (dev: Device) => ifaces(dev).filter(name => /^(Gig|Port)/.test(name) && !name.includes('.'));
const logical = (net: Net, dev: Device, name: string): Port | undefined => { const list = net.view.ports.get(dev.name)!; return list.find(p => p.name === (net.view.bundled.get(`${dev.name} ${name}`) ?? name)); };
export function status(net: Net, dev: Device, only?: string): string {
  return lines('', 'Port         Name               Status       Vlan       Duplex  Speed Type', switchPorts(dev).filter(name => !only || only === name).map(name => {
    const s = section(dev, `interface ${name}`), port = logical(net, dev, name), link = net.view.link.get(`${dev.name} ${name}`), up = portStatus(net, dev, name) === 'connected', po = name.startsWith('Port');
    const vlan = has(s, 'no switchport') ? 'routed' : port?.mode === 'trunk' && (up || value(s, 'switchport mode') === 'trunk') ? up ? 'trunk' : '1' : value(s, 'switchport access vlan') ?? '1';
    return `${pad(shortName(name), 12)} ${pad((value(s, 'description') ?? '').slice(0, 18), 18)} ${pad(portStatus(net, dev, name), 12)} ${pad(vlan, 10)} ${left(up ? po ? 'a-full' : `${value(s, 'duplex') ? '' : 'a-'}${link!.duplex}` : value(s, 'duplex') ?? 'auto', 6)} ${left(up ? po ? 'a-1000' : `${value(s, 'speed') ? '' : 'a-'}${link!.speed}` : value(s, 'speed') ?? 'auto', 6)} ${po ? 'N/A' : link?.link.fiber ? '1000BaseSX SFP' : '10/100/1000BaseTX'}`;
  }));
}
export function errDisabled(net: Net, dev: Device): string { return lines('', 'Port         Name               Status       Reason               Err-disabled Vlans', switchPorts(dev).filter(name => dev.down[name]).map(name => `${pad(shortName(name), 12)} ${pad((value(section(dev, `interface ${name}`), 'description') ?? '').slice(0, 18), 18)} ${pad('err-disabled', 12)} ${dev.down[name]}`)); }
export function trunks(net: Net, dev: Device): string {
  const list = net.view.ports.get(dev.name)!.filter(p => p.up && p.mode === 'trunk' && !p.routed), all = [...net.vlans(dev).keys()];
  if (!list.length) return '';
  const mode = (p: Port) => ({ trunk: 'on', 'dynamic desirable': 'desirable' })[value(section(dev, `interface ${p.name}`), 'switchport mode') ?? ''] ?? 'auto';
  const active = (p: Port) => all.filter(id => net.carries(p, id)), row = (p: Port, text: string) => `${pad(shortName(p.name), 15)} ${text}`;
  return lines('', 'Port           Mode             Encapsulation  Status        Native vlan', list.map(p => `${pad(shortName(p.name), 14)} ${pad(mode(p), 16)} ${pad('802.1q', 14)} ${pad('trunking', 13)} ${p.native}`), '',
    'Port           Vlans allowed on trunk', list.map(p => row(p, p.allowed ? p.allowed.length ? vlanText(p.allowed) : 'none' : '1-4094').replace(/^(\S+\s*) /, (_, name) => name)), '',
    'Port           Vlans allowed and active in management domain', list.map(p => row(p, active(p).length ? vlanText(active(p)) : 'none').replace(/^(\S+\s*) /, (_, name) => name)), '',
    'Port           Vlans in spanning tree forwarding state and not pruned', list.map(p => { const ids = active(p).filter(id => net.forwards(p, id)); return row(p, ids.length ? vlanText(ids) : 'none').replace(/^(\S+\s*) /, (_, name) => name); }));
}
export function switchport(net: Net, dev: Device, only?: string): string {
  return lines(switchPorts(dev).filter(name => !only || name === only).flatMap(name => {
    const s = section(dev, `interface ${name}`), port = logical(net, dev, name), mode = value(s, 'switchport mode') ?? 'dynamic auto', up = portStatus(net, dev, name) === 'connected', names = net.vlans(dev);
    if (has(s, 'no switchport')) return [`Name: ${shortName(name)}`, 'Switchport: Disabled', ''];
    const access = Number(value(s, 'switchport access vlan') ?? 1), native = Number(value(s, 'switchport trunk native vlan') ?? 1), voice = value(s, 'switchport voice vlan');
    return [`Name: ${shortName(name)}`, 'Switchport: Enabled', `Administrative Mode: ${mode === 'access' ? 'static access' : mode}`, `Operational Mode: ${up ? port?.mode === 'trunk' ? 'trunk' : 'static access' : 'down'}`, `Administrative Trunking Encapsulation: dot1q`, up && `Operational Trunking Encapsulation: ${port?.mode === 'trunk' ? 'dot1q' : 'native'}`,
      `Negotiation of Trunking: ${mode === 'access' || has(s, 'switchport nonegotiate') ? 'Off' : 'On'}`, `Access Mode VLAN: ${access} (${names.get(access) ?? 'Inactive'})`, `Trunking Native Mode VLAN: ${native} (${names.get(native) ?? 'Inactive'})`, 'Administrative Native VLAN tagging: disabled', `Voice VLAN: ${voice ? `${voice} (${names.get(Number(voice)) ?? 'Inactive'})` : 'none'}`,
      'Administrative private-vlan host-association: none ', 'Administrative private-vlan mapping: none ', 'Operational private-vlan: none', `Trunking VLANs Enabled: ${port?.allowed ? vlanText(port.allowed) || 'NONE' : 'ALL'}`, 'Pruning VLANs Enabled: 2-1001', 'Capture Mode Disabled', 'Capture VLANs Allowed: ALL', '', 'Protected: false', 'Unknown unicast blocked: disabled', 'Unknown multicast blocked: disabled', 'Appliance trust: none', ''];
  }));
}
export function counterErrors(net: Net, dev: Device): string {
  const list = switchPorts(dev).filter(name => name.startsWith('Gig')).map(name => [shortName(name), net.counters(dev, name)] as const);
  return lines('', 'Port        Align-Err     FCS-Err    Xmit-Err     Rcv-Err  UnderSize  OutDiscards', list.map(([name, c]) => `${pad(name, 12)}${left(0, 9)}${left(c.crc, 12)}${left(0, 12)}${left(c.crc + c.runts, 12)}${left(0, 11)}${left(0, 13)}`), '',
    'Port      Single-Col  Multi-Col   Late-Col  Excess-Col  Carri-Sen      Runts', list.map(([name, c]) => `${pad(name, 10)}${left(c.collisions, 10)}${left(0, 11)}${left(c.late, 11)}${left(0, 12)}${left(0, 11)}${left(c.runts, 11)}`));
}
export function ipInterface(net: Net, dev: Device, only?: string): string {
  return lines(ifaces(dev).filter(name => (!only && (dev.spec.kind === 'router' || name.startsWith('Vlan'))) || name === only).flatMap(name => {
    const s = section(dev, `interface ${name}`), st = net.status(dev, name), i = net.l3(dev, name)[0], acl = (way: string) => value(s, `ip access-group ${way}`);
    return [`${name} is ${st.line}, line protocol is ${st.protocol}`, ...(i?.ip == null ? ['  Internet protocol processing disabled'] : [`  Internet address is ${ipText(i.ip)}/${i.length}`, '  Broadcast address is 255.255.255.255', '  Address determined by setup command', `  MTU is ${value(s, 'ip mtu') ?? 1500} bytes`, `  Helper address is ${values(s, 'ip helper-address')[0] ?? 'not set'}`, '  Directed broadcast forwarding is disabled', `  Outgoing Common access list is not set `, `  Outgoing access list is ${acl('out') ?? 'not set'}`, '  Inbound Common access list is not set ', `  Inbound  access list is ${acl('in') ?? 'not set'}`, `  Proxy ARP is ${has(s, 'no ip proxy-arp') ? 'disabled' : 'enabled'}`])];
  }));
}

// ---- switching
export function vlans(net: Net, dev: Device, full: boolean): string {
  const all = net.vlans(dev), ports = net.view.ports.get(dev.name)!;
  const members = (id: number) => switchPorts(dev).filter(name => { const s = section(dev, `interface ${name}`); if (has(s, 'no switchport') || net.view.bundled.has(`${dev.name} ${name}`)) return false; const port = ports.find(p => p.name === name); return !(port?.mode === 'trunk' && (port.up || value(s, 'switchport mode') === 'trunk')) && (Number(value(s, 'switchport access vlan') ?? 1) === id || value(s, 'switchport voice vlan') === String(id)); }).map(shortName);
  const rows = [...all, ...([[1002, 'fddi-default'], [1003, 'token-ring-default'], [1004, 'fddinet-default'], [1005, 'trnet-default']] as [number, string][])].flatMap(([id, name]) => {
    const list = id > 1001 && id < 1006 ? [] : members(id), first = `${pad(id, 4)} ${pad(name, 32)} ${pad(id > 1001 && id < 1006 ? 'act/unsup' : 'active', 9)}`;
    const wide = list.some(name => name.length > 6) ? 3 : 4, groups = Array.from({ length: Math.ceil(list.length / wide) }, (_, i) => list.slice(i * wide, i * wide + wide).join(', '));
    return [`${first} ${groups[0] ?? ''}`.trimEnd(), ...groups.slice(1).map(text => `${' '.repeat(48)}${text}`)];
  });
  return lines('', 'VLAN Name                             Status    Ports', '---- -------------------------------- --------- -------------------------------', rows, full && ['', 'VLAN Type  SAID       MTU   Parent RingNo BridgeNo Stp  BrdgMode Trans1 Trans2', '---- ----- ---------- ----- ------ ------ -------- ---- -------- ------ ------', ...[...all.keys()].map(id => `${pad(id, 4)} enet  ${100000 + id}     1500  -      -      -        -    -        0      0   `), '']);
}
export function macTable(net: Net, dev: Device, want: { vlan?: number; port?: string; mac?: string }): string {
  const list = [...dev.macs.map(entry => ({ ...entry, type: 'DYNAMIC' })), ...Object.entries(dev.portSecurity).flatMap(([port, state]) => state.macs.map(entry => ({ ...entry, port, type: 'STATIC' }))), ...switchPorts(dev).flatMap(port => { const s = section(dev, `interface ${port}`); return has(s, 'switchport port-security') ? net.fixedMacs(s).map(mac => ({ mac, vlan: Number(value(s, 'switchport access vlan') ?? 1), port, type: 'STATIC' })) : []; })]
    .filter(entry => net.vlans(dev).has(entry.vlan) && portStatus(net, dev, entry.port) === 'connected' && (!want.vlan || entry.vlan === want.vlan) && (!want.port || entry.port === want.port) && (!want.mac || entry.mac === want.mac)).sort((a, b) => a.vlan - b.vlan || (a.mac < b.mac ? -1 : 1));
  return lines('          Mac Address Table', '-------------------------------------------', '', 'Vlan    Mac Address       Type        Ports', '----    -----------       --------    -----', list.map(entry => `${left(entry.vlan, 4)}    ${macText(entry.mac)}    ${pad(entry.type, 8)}    ${shortName(entry.port)}`), `Total Mac Addresses for this criterion: ${list.length}`);
}
export function etherchannel(net: Net, dev: Device): string {
  const groups = new Map<number, string[]>();
  for (const name of dev.ports) { const b = net.bundle(dev, name); if (b) groups.set(b.id, [...(groups.get(b.id) ?? []), `${shortName(name)}(${b.flag})`]); }
  for (const s of sections(dev, 'interface Port-channel')) if (!groups.has(Number(s.head.slice(22)))) groups.set(Number(s.head.slice(22)), []);
  const lacp = (id: number) => dev.ports.some(name => net.bundle(dev, name)?.id === id && net.bundle(dev, name)!.mode !== 'on');
  return lines('Flags:  D - down        P - bundled in port-channel', '        I - stand-alone s - suspended', '        H - Hot-standby (LACP only)', '        R - Layer3      S - Layer2', '        U - in use      f - failed to allocate aggregator', '', '        M - not in use, minimum links not met', '        u - unsuitable for bundling', '        w - waiting to be aggregated', '        d - default port', '', '        A - formed by Auto LAG', '', '',
    `Number of channel-groups in use: ${groups.size}`, `Number of aggregators:           ${groups.size}`, '', 'Group  Port-channel  Protocol    Ports', '------+-------------+-----------+-----------------------------------------------',
    [...groups].sort((a, b) => a[0] - b[0]).map(([id, ports]) => { const po = net.view.ports.get(dev.name)!.find(p => p.name === `Port-channel${id}`), s = section(dev, `interface Port-channel${id}`); return `${pad(id, 6)} ${pad(`Po${id}(${dev.spec.kind === 'router' || has(s, 'no switchport') ? 'R' : 'S'}${po?.up ? 'U' : 'D'})`, 13)} ${pad(ports.length ? lacp(id) ? 'LACP' : '-' : '-', 11)} ${ports.map(text => pad(text, 15)).join(' ')}`.trimEnd(); }));
}
function stpPort(net: Net, t: StpView, want?: string) {
  const half = (p: Port) => net.view.link.get(`${p.dev.name} ${p.members[0]}`)?.duplex === 'half';
  return t.ports.filter(p => !want || p.port.name === want).map(p => `${pad(shortName(p.port.name), 19)} ${pad(p.role, 4)} ${pad(p.state === 'BKN' ? 'BKN*' : p.state, 4)}${pad(p.cost, 10)}${left(Math.floor(p.id / 4096), 3)}.${pad(p.id % 4096, 4)} ${half(p.port) ? 'Shr' : 'P2p'} ${p.edge ? 'Edge ' : ''}${p.note}`.trimEnd() + ' ');
}
export function spanning(net: Net, dev: Device, want: { vlan?: string; port?: string; root?: boolean }): string {
  const ids = want.vlan ? vlanList(want.vlan)! : null, list = net.view.stp.get(dev.name)!.filter(t => (!ids || ids.includes(t.vlan)) && t.ports.length);
  if (!list.length) return ids ? `Spanning tree instance(s) for vlan ${want.vlan} does not exist.` : 'No spanning tree instances exist.';
  const vlanName = (id: number) => `VLAN${String(id).padStart(4, '0')}`, id = (t: StpView) => t.ports.find(p => p.port === t.root.port)!;
  if (want.root) return lines('', '                                        Root    Hello Max Fwd', 'Vlan                   Root ID          Cost    Time  Age Dly  Root Port', '---------------- -------------------- --------- ----- --- ---  ------------', list.map(t => `${pad(vlanName(t.vlan), 16)} ${left(t.root.priority, 5)} ${macText(t.root.mac)} ${left(t.root.cost, 9)} ${left(2, 5)} ${left(20, 3)} ${left(15, 3)}  ${t.root.port ? shortName(t.root.port.name) : ''}`.trimEnd()));
  if (want.port) { const rows = list.flatMap(t => stpPort(net, t, want.port).map(text => `${pad(vlanName(t.vlan), 19)}${text.slice(19)}`)); return rows.length ? lines('', 'Vlan                Role Sts Cost      Prio.Nbr Type', '------------------- ---- --- --------- -------- --------------------------------', rows) : `no spanning tree info available for ${want.port}`; }
  return lines(list.flatMap(t => ['', vlanName(t.vlan), `  Spanning tree enabled protocol ${value(globals(dev), 'spanning-tree mode') === 'pvst' ? 'ieee' : 'rstp'}`, `  Root ID    Priority    ${t.root.priority}`, `             Address     ${macText(t.root.mac)}`,
    ...(t.root.port ? [`             Cost        ${t.root.cost}`, `             Port        ${id(t).id % 4096} (${t.root.port.name})`] : ['             This bridge is the root']), '             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec', '',
    `  Bridge ID  Priority    ${t.priority}  (priority ${t.priority - t.vlan} sys-id-ext ${t.vlan})`, `             Address     ${macText(t.mac)}`, '             Hello Time   2 sec  Max Age 20 sec  Forward Delay 15 sec', '             Aging Time  300 sec', '', 'Interface           Role Sts Cost      Prio.Nbr Type', '------------------- ---- --- --------- -------- --------------------------------', ...stpPort(net, t), '']));
}
export function spanningSummary(net: Net, dev: Device): string {
  const g = globals(dev), list = net.view.stp.get(dev.name)!.filter(t => t.ports.length), roots = list.filter(t => !t.root.port).map(t => `VLAN${String(t.vlan).padStart(4, '0')}`), on = (key: string) => has(g, key) ? 'enabled' : 'disabled';
  const row = (name: string, ports: StpView['ports']) => { const n = (s: string) => ports.filter(p => p.state === s).length; return `${pad(name, 22)} ${left(n('BLK') + n('BKN'), 8)} ${left(0, 9)} ${left(0, 8)} ${left(n('FWD'), 10)} ${left(ports.length, 10)}`; };
  return lines(`Switch is in ${value(g, 'spanning-tree mode')} mode`, `Root bridge for: ${roots.join(', ') || 'none'}`, `Extended system ID                      is enabled`, `Portfast Default                        is ${has(g, 'spanning-tree portfast default') ? 'edge' : 'disabled'}`, `Portfast Edge BPDU Guard Default        is ${on('spanning-tree portfast bpduguard default')}`, 'Portfast Edge BPDU Filter Default       is disabled', `Loopguard Default                       is ${on('spanning-tree loopguard default')}`, 'EtherChannel misconfig guard            is enabled', 'UplinkFast                              is disabled', 'BackboneFast                            is disabled', 'Configured Pathcost method used is short', '',
    'Name                   Blocking Listening Learning Forwarding STP Active', '---------------------- -------- --------- -------- ---------- ----------', list.map(t => row(`VLAN${String(t.vlan).padStart(4, '0')}`, t.ports)), '---------------------- -------- --------- -------- ---------- ----------', row(`${list.length} vlan${list.length === 1 ? '' : 's'}`, list.flatMap(t => t.ports)));
}

// ---- neighbours on the cable
interface Near { dev: Device; local: string; remote: string; duplex: string; native: number; far: number }
export function neighbors(net: Net, dev: Device, what: 'cdp' | 'lldp'): Near[] {
  const speaks = (d: Device, port: string, way?: 'transmit' | 'receive') => what === 'cdp' ? isNetwork(d) && !has(globals(d), 'no cdp run') && !has(section(d, `interface ${port}`), 'no cdp enable') : isNetwork(d) ? has(globals(d), 'lldp run') && !has(section(d, `interface ${port}`), `no lldp ${way}`) : d.spec.kind === 'phone' || d.spec.kind === 'ap';
  const talkers = (d: Device) => what === 'cdp' && (d.spec.kind === 'phone' || d.spec.kind === 'ap');
  return dev.ports.flatMap(port => {
    const link = net.view.link.get(`${dev.name} ${port}`);
    if (!link?.up || !speaks(dev, port, 'receive')) return [];
    const peer = net.device(link.peer[0])!;
    if (!speaks(peer, link.peer[1], 'transmit') && !talkers(peer)) return [];
    return [{ dev: peer, local: port, remote: isNetwork(peer) ? link.peer[1] : peer.spec.kind === 'phone' ? 'Port 1' : 'GigabitEthernet0', duplex: link.peerDuplex, native: Number(value(section(dev, `interface ${port}`), 'switchport trunk native vlan') ?? value(section(dev, `interface ${port}`), 'switchport access vlan') ?? 1), far: Number(value(section(peer, `interface ${link.peer[1]}`), 'switchport trunk native vlan') ?? 1) }];
  });
}
const id = (dev: Device) => { const g = isNetwork(dev) ? globals(dev) : undefined, domain = value(g, 'ip domain name'); return isNetwork(dev) ? `${value(g, 'hostname')}${domain ? `.${domain}` : ''}` : dev.name; };
const caps = (d: Device, lldp = false) => d.spec.kind === 'router' ? lldp ? 'R' : 'R S I' : d.spec.kind === 'switch' ? lldp ? 'B' : 'S I' : d.spec.kind === 'phone' ? lldp ? 'B,T' : 'H P' : lldp ? 'B' : 'T B I';
const platform = (d: Device) => d.spec.kind === 'router' ? 'ISR4331/K' : d.spec.kind === 'switch' ? 'C9200CX-8' : d.spec.kind === 'phone' ? 'IP Phone' : 'AP';
const address = (net: Net, d: Device, port: string) => { const list = net.l3(d).filter(i => i.ip !== null); return list.find(i => i.port === port)?.ip ?? list.find(i => i.svi !== undefined && i.up)?.ip ?? (isNetwork(d) ? null : list[0]?.ip ?? null); };
const spaced = (name: string) => shortName(name).replace(/^(\D+)/, (_, kind) => `${kind === 'Gi' ? 'Gig' : kind === 'Po' && name === 'Port 1' ? 'Port' : kind} `).replace('Port  ', 'Port ');
export function cdp(net: Net, dev: Device, detail: boolean): string {
  if (has(globals(dev), 'no cdp run')) return '% CDP is not enabled';
  const list = neighbors(net, dev, 'cdp');
  if (detail) return lines(list.flatMap(n => { const ip = address(net, n.dev, n.remote), text = ip === null ? [] : [`  IP address: ${ipText(ip)}`]; return ['-------------------------', `Device ID: ${id(n.dev)}`, 'Entry address(es): ', ...text, `Platform: ${n.dev.spec.kind === 'router' ? 'cisco ISR4331/K9' : n.dev.spec.kind === 'switch' ? 'cisco C9200CX-8P-2X2G' : platform(n.dev)},  Capabilities: ${n.dev.spec.kind === 'router' ? 'Router Switch IGMP ' : n.dev.spec.kind === 'switch' ? 'Switch IGMP ' : n.dev.spec.kind === 'phone' ? 'Host Phone ' : 'Trans-Bridge '}`, `Interface: ${n.local},  Port ID (outgoing port): ${n.remote}`, 'Holdtime : 152 sec', '', 'Version :', 'Cisco IOS XE Software, Version 17.12.04', '', 'advertisement version: 2', ...(n.dev.spec.kind === 'switch' ? [`Native VLAN: ${n.far}`] : []), `Duplex: ${n.duplex}`, ...(text.length ? ['Management address(es): ', ...text] : []), '']; }), `Total cdp entries displayed : ${list.length}`);
  return lines('Capability Codes: R - Router, T - Trans Bridge, B - Source Route Bridge', '                  S - Switch, H - Host, I - IGMP, r - Repeater, P - Phone, ', '                  D - Remote, C - CVTA, M - Two-port Mac Relay ', '', 'Device ID        Local Intrfce     Holdtme    Capability  Platform  Port ID', list.flatMap(n => { const name = id(n.dev), rest = `${pad(spaced(n.local), 17)} ${pad(152, 14)} ${pad(caps(n.dev), 9)} ${pad(platform(n.dev), 9)} ${spaced(n.remote)}`; return name.length > 16 ? [name, `${' '.repeat(17)}${rest}`] : [`${pad(name, 16)} ${rest}`]; }), '', `Total cdp entries displayed : ${list.length}`);
}
export function lldp(net: Net, dev: Device, detail: boolean): string {
  if (!has(globals(dev), 'lldp run')) return '% LLDP is not enabled';
  const list = neighbors(net, dev, 'lldp');
  if (detail) return lines(list.flatMap(n => { const ip = address(net, n.dev, n.remote); return ['------------------------------------------------', `Local Intf: ${shortName(n.local)}`, `Chassis id: ${macText(isNetwork(n.dev) ? `${n.dev.base}00` : macOf(n.dev, 'eth0'))}`, `Port id: ${isNetwork(n.dev) ? shortName(n.remote) : n.remote}`, `Port Description: ${n.remote}`, `System Name: ${id(n.dev)}`, '', 'System Description: ', isNetwork(n.dev) ? 'Cisco IOS XE Software, Version 17.12.04' : platform(n.dev), '', 'Time remaining: 101 seconds', `System Capabilities: ${n.dev.spec.kind === 'router' ? 'B,R' : caps(n.dev, true)}`, `Enabled Capabilities: ${caps(n.dev, true)}`, 'Management Addresses:', ip === null ? '    - not advertised' : `    IP: ${ipText(ip)}`, 'Auto Negotiation - supported, enabled', 'Physical media capabilities:', '    1000baseT(FD)', 'Media Attachment Unit type: 30', `Vlan ID: ${n.dev.spec.kind === 'switch' ? n.far : '- not advertised'}`, '']; }), '', `Total entries displayed: ${list.length}`);
  return lines('', 'Capability codes:', '    (R) Router, (B) Bridge, (T) Telephone, (C) DOCSIS Cable Device', '    (W) WLAN Access Point, (P) Repeater, (S) Station, (O) Other', '', 'Device ID           Local Intf     Hold-time  Capability      Port ID', list.map(n => `${pad(id(n.dev).slice(0, 20), 20)}${pad(shortName(n.local), 15)}${pad(120, 11)}${pad(caps(n.dev, true), 16)}${isNetwork(n.dev) ? shortName(n.remote) : n.remote}`), '', `Total entries displayed: ${list.length}`);
}

// ---- routes
const CODES = ['Codes: L - local, C - connected, S - static, R - RIP, M - mobile, B - BGP', '       D - EIGRP, EX - EIGRP external, O - OSPF, IA - OSPF inter area ', '       N1 - OSPF NSSA external type 1, N2 - OSPF NSSA external type 2', '       E1 - OSPF external type 1, E2 - OSPF external type 2, m - OMP', '       n - NAT, Ni - NAT inside, No - NAT outside, Nd - NAT DIA', '       i - IS-IS, su - IS-IS summary, L1 - IS-IS level-1, L2 - IS-IS level-2', '       ia - IS-IS inter area, * - candidate default, U - per-user static route', '       H - NHRP, G - NHRP registered, g - NHRP registration summary', '       o - ODR, P - periodic downloaded static route, l - LISP', '       a - application route', '       + - replicated route, % - next hop override, p - overrides from PfR', '       & - replicated local route overrides by connected', ''];
export function routes(net: Net, dev: Device, only?: string): string {
  if (!net.routing(dev)) { const gateway = value(globals(dev), 'ip default-gateway'); return lines(`Default gateway is ${gateway ?? 'not set'}`, '', 'Host               Gateway           Last Use    Total Uses  Interface', 'ICMP redirect cache is empty'); }
  const list = net.view.routes.get(dev.name)!.filter(r => !only || (only === 'static' ? r.code === 'S' : only === 'ospf' ? r.code.startsWith('O') : only === 'connected' ? r.code === 'C' || r.code === 'L' : r.code === 'L'));
  const nets = new Map<string, Route[]>(), known = [...new Map(net.view.routes.get(dev.name)!.map(r => [`${r.net}/${r.length}`, r])).values()];
  for (const r of list) { const at = `${r.net}/${r.length}`; nets.set(at, [...(nets.get(at) ?? []), r]); }
  const entry = (group: Route[], indent: string, bare: boolean): string[] => {
    const [r] = group, star = r.length === 0, code = r.code === 'O*E2' ? 'O*E2' : r.code + (star ? '*' : ''), name = `${ipText(r.net)}${bare && !star ? '' : `/${r.length}`}`;
    if (r.via === null) return [`${pad(code, 4)}${indent}${name} is directly connected, ${r.iface}`, ...group.slice(1).map(x => `${' '.repeat(4 + indent.length + name.length + 1)}is directly connected, ${x.iface}`)];
    const how = (x: Route) => `[${x.ad}/${x.metric}] via ${ipText(x.via!)}${x.code.startsWith('O') ? `, ${age(net)}` : ''}${x.iface ? `, ${x.iface}` : ''}`;
    return [`${pad(code, 4)}${indent}${name} ${how(r)}`, ...group.slice(1).map(x => `${' '.repeat(4 + indent.length + name.length + 1)}${how(x)}`)];
  };
  const gate = list.length && !only ? net.view.routes.get(dev.name)!.find(r => r.length === 0) : net.view.routes.get(dev.name)!.find(r => r.length === 0);
  const out: string[] = [];
  const all = [...nets.values()].sort((a, b) => a[0].net - b[0].net || a[0].length - b[0].length), done = new Set<Route[]>();
  for (const group of all) {
    if (done.has(group)) continue;
    const [r] = group;
    if (r.length === 0) { out.push(...entry(group, '  ', false)); continue; }
    const size = classful(r.net), major = networkOf(r.net, size), inside = all.filter(g => g[0].length > size && networkOf(g[0].net, size) === major || (g[0].net === major && g[0].length === size));
    if (r.length < size || (known.filter(k => k.length >= size && networkOf(k.net, size) === major).length === 1 && r.length === size)) { out.push(...entry(group, '  ', false)); done.add(group); continue; }
    // The heading counts every route of the classful network, also when only some kinds are listed.
    const count = known.filter(k => k.length >= size && networkOf(k.net, size) === major), masks = new Set(count.map(k => k.length));
    out.push(`      ${ipText(major)}/${masks.size > 1 ? size : [...masks][0]} is ${masks.size > 1 ? 'variably subnetted' : 'subnetted'}, ${count.length} subnets${masks.size > 1 ? `, ${masks.size} masks` : ''}`);
    for (const g of inside) { out.push(...entry(g, '     ', masks.size === 1)); done.add(g); }
  }
  return lines(CODES, `Gateway of last resort is ${gate ? `${gate.via === null ? '0.0.0.0' : ipText(gate.via)} to network 0.0.0.0` : 'not set'}`, '', out);
}
export function routeTo(net: Net, dev: Device, ip: number, mask?: number): string {
  const list = net.view.routes.get(dev.name)!, best = mask !== undefined ? list.find(r => r.net === ip && r.length === lengthOf(mask)) : list.filter(r => r.length > 0 && inNet(ip, r.net, r.length)).sort((a, b) => b.length - a.length)[0];
  if (!best) return list.some(r => r.length > classful(ip) && networkOf(r.net, classful(ip)) === networkOf(ip, classful(ip))) ? '% Subnet not in table' : '% Network not in table';
  const same = list.filter(r => r.net === best.net && r.length === best.length), pid = net.view.ospf.get(dev.name)?.[0]?.pid;
  return lines(`Routing entry for ${ipText(best.net)}/${best.length}`, `  Known via "${best.code === 'S' ? 'static' : best.code.startsWith('O') ? `ospf ${pid}` : 'connected'}", distance ${best.ad}, metric ${best.metric}${best.via === null ? ' (connected)' : best.code === 'O' ? ', type intra area' : ''}`, best.code.startsWith('O') && `  Last update from ${ipText(best.via!)} on ${best.iface}, ${age(net)} ago`, '  Routing Descriptor Blocks:', same.flatMap((r, i) => [`  ${i === 0 ? '*' : ' '} ${r.via === null ? `directly connected, via ${r.iface}` : `${ipText(r.via)}${r.code.startsWith('O') ? `, from ${ipText(r.via)}, ${age(net)} ago, via ${r.iface}` : r.iface ? `, via ${r.iface}` : ''}`}`, `      Route metric is ${r.metric}, traffic share count is 1`]));
}
export function routes6(net: Net, dev: Device, only?: string): string {
  const list = [...net.view.routes6.get(dev.name)!, { code: 'L', net: 0xffn << 120n, length: 8, ad: 0, metric: 0, via: null, iface: 'Null0' } as Route6].filter(r => !only || (only === 'static' ? r.code === 'S' : only === 'ospf' ? r.code.startsWith('O') : only === 'connected' ? r.code === 'C' : r.code === 'L')), nets = new Map<string, Route6[]>();
  for (const r of list) { const at = `${r.net}/${r.length}`; nets.set(at, [...(nets.get(at) ?? []), r]); }
  const groups = [...nets.values()].sort((a, b) => a[0].net < b[0].net ? -1 : a[0].net > b[0].net ? 1 : a[0].length - b[0].length);
  return lines(`IPv6 Routing Table - default - ${groups.length} entries`, 'Codes: C - Connected, L - Local, S - Static, U - Per-user Static route', '       B - BGP, R - RIP, H - NHRP, I1 - ISIS L1', '       I2 - ISIS L2, IA - ISIS interarea, IS - ISIS summary, D - EIGRP', '       EX - EIGRP external, ND - ND Default, NDp - ND Prefix, DCE - Destination', '       NDr - Redirect, RL - RPL, O - OSPF Intra, OI - OSPF Inter', '       OE1 - OSPF ext 1, OE2 - OSPF ext 2, ON1 - OSPF NSSA ext 1', '       ON2 - OSPF NSSA ext 2, la - LISP alt, lr - LISP site-registrations', '       ld - LISP dyn-eid, lA - LISP away, le - LISP extranet-policy', '       lp - LISP publications, a - Application, m - OMP',
    groups.flatMap(group => [`${pad(group[0].code, 3)} ${ip6Text(group[0].net)}/${group[0].length} [${group[0].ad}/${group[0].metric}]`, ...group.map(r => `     via ${r.via === null ? `${r.iface}, ${r.code === 'L' ? 'receive' : 'directly connected'}` : `${ip6Text(r.via)}${r.iface ? `, ${r.iface}` : ''}`}`)]));
}
export function ipv6Brief(net: Net, dev: Device): string {
  return lines(ifaces(dev).filter(name => dev.spec.kind === 'router' || name.startsWith('Vlan') || !logical(net, dev, name) || logical(net, dev, name)!.routed).flatMap(name => { const st = net.status(dev, name), i = net.l3(dev, name)[0]; return [`${pad(name, 22)} [${st.line}/${st.protocol}]`, ...(i?.ll ? [ip6Text(i.ll), ...i.v6.map(a => ip6Text(a.ip))].map(text => `    ${text}`) : ['    unassigned'])]; }));
}
const DAD = 'FF02::1';
export function ipv6Interface(net: Net, dev: Device, only?: string): string {
  return lines(ifaces(dev).filter(name => (!only || name === only) && net.l3(dev, name)[0]?.ll).flatMap(name => {
    const st = net.status(dev, name), i = net.l3(dev, name)[0], s = section(dev, `interface ${name}`), node = (ip: bigint) => `FF02::1:FF${((ip >> 16n) & 0xffn).toString(16).padStart(2, '0').toUpperCase()}:${(ip & 0xffffn).toString(16).toUpperCase()}`;
    return [`${name} is ${st.line}, line protocol is ${st.protocol}`, `  IPv6 is enabled, link-local address is ${ip6Text(i.ll!)} ${st.protocol === 'up' ? '' : '[TEN]'}`, '  No Virtual link-local address(es):', ...(i.v6.length ? ['  Global unicast address(es):', ...i.v6.map(a => `    ${ip6Text(a.ip)}, subnet is ${ip6Text(a.ip >> BigInt(128 - a.length) << BigInt(128 - a.length))}/${a.length}${values(s, 'ipv6 address').some(text => text.endsWith('eui-64')) ? ' [EUI]' : ''}`)] : ['  No global unicast address is configured']), '  Joined group address(es):', ...[...new Set([DAD, ...(has(globals(dev), 'ipv6 unicast-routing') ? ['FF02::2'] : []), ...i.v6.map(a => node(a.ip)), node(i.ll!)])].map(text => `    ${text}`), '  MTU is 1500 bytes', '  ICMP error messages limited to one every 100 milliseconds', '  ICMP redirects are enabled', '  ICMP unreachables are sent', '  ND DAD is enabled, number of DAD attempts: 1', '  ND reachable time is 30000 milliseconds (using 30000)'];
  }));
}
export function arp(net: Net, dev: Device): string {
  const own = net.l3(dev).filter(i => i.up && i.ip !== null && !i.name.startsWith('Loop')).map(i => ({ ip: i.ip!, mac: i.mac, iface: i.name, at: -1 }));
  return lines('Protocol  Address          Age (min)  Hardware Addr   Type   Interface', [...own, ...dev.arp.filter(entry => net.l3(dev, entry.iface)[0]?.up)].sort((a, b) => a.ip - b.ip).map(entry => `Internet  ${pad(ipText(entry.ip), 15)} ${left(entry.at < 0 ? '-' : Math.floor((net.data.clock - entry.at) / 60), 9)}   ${macText(entry.mac)}  ARPA   ${entry.iface}`));
}
export const nd = (dev: Device) => lines('IPv6 Address                              Age Link-layer Addr State Interface', dev.nd.map(entry => `${pad(entry.ip, 40)} ${left(0, 4)} ${macText(entry.mac)}  REACH ${shortName(entry.iface)}`));

// ---- OSPF
const ospfState = (link: OspfLink) => link.state;
export function ospfNeighbors(net: Net, dev: Device, six: boolean): string {
  const rows = (six ? net.view.ospf6 : net.view.ospf).get(dev.name)!.flatMap(v => v.links.flatMap(link => link.neighbors.map(n => ({ v, link, n }))));
  if (!rows.length) return '';
  const text = rows.map(({ link, n }) => { const state = `${n.state}/${n.role === '-' ? '  -' : n.role}`; return six ? `${pad(ipText(n.rid), 15)} ${left(n.priority, 3)}   ${pad(state, 15)} ${pad('00:00:3' + (n.rid % 10), 11)} ${pad(n.dev.ports.indexOf(n.l3.port ?? '') + 5, 15)} ${link.l3.name}` : `${pad(ipText(n.rid), 15)} ${left(n.priority, 3)}   ${pad(state, 15)} ${pad('00:00:3' + (n.rid % 10), 11)} ${pad(ipText(n.l3.ip!), 15)} ${link.l3.name}`; });
  return six ? lines('', `            OSPFv3 Router with ID (${ipText(rows[0].v.rid)}) (Process ID ${rows[0].v.pid})`, '', 'Neighbor ID     Pri   State           Dead Time   Interface ID    Interface', text) : lines('', 'Neighbor ID     Pri   State           Dead Time   Address         Interface', text);
}
export function ospfBrief(net: Net, dev: Device, six: boolean): string {
  const rows = (six ? net.view.ospf6 : net.view.ospf).get(dev.name)!.flatMap(v => v.links.map(link => ({ v, link })));
  const count = (link: OspfLink) => `${link.neighbors.filter(n => n.state === 'FULL').length}/${link.neighbors.length}`;
  return six ? lines('Interface    PID   Area            Intf ID    Cost  State Nbrs F/C', rows.map(({ v, link }) => `${pad(shortName(link.l3.name), 12)} ${pad(v.pid, 5)} ${pad(link.area, 15)} ${pad(dev.ports.indexOf(link.l3.port ?? '') + 5, 10)} ${pad(link.cost, 5)} ${pad(ospfState(link), 5)} ${count(link)}`))
    : lines('Interface    PID   Area            IP Address/Mask    Cost  State Nbrs F/C', rows.map(({ v, link }) => `${pad(shortName(link.l3.name), 12)} ${pad(v.pid, 5)} ${pad(link.area, 15)} ${pad(`${ipText(link.l3.ip!)}/${link.l3.length}`, 18)} ${pad(link.cost, 5)} ${pad(ospfState(link), 5)} ${count(link)}`));
}
export function ospfInterface(net: Net, dev: Device, six: boolean, only?: string): string {
  return lines((six ? net.view.ospf6 : net.view.ospf).get(dev.name)!.flatMap(v => v.links.filter(link => !only || link.l3.name === only).flatMap(link => {
    const st = net.status(dev, link.l3.name), type = link.state === 'LOOP' ? 'LOOPBACK' : link.point ? 'POINT_TO_POINT' : 'BROADCAST', full = link.neighbors.filter(n => n.state === 'FULL');
    const at = (rid: number) => rid === v.rid ? link.l3 : link.neighbors.find(n => n.rid === rid)?.l3, where = (l3?: L3) => l3 ? six ? ip6Text(l3.ll!) : ipText(l3.ip!) : '';
    return [`${link.l3.name} is ${st.line}, line protocol is ${st.protocol} `, six ? `  Link Local Address ${ip6Text(link.l3.ll!)}, Interface ID ${dev.ports.indexOf(link.l3.port ?? '') + 5}` : `  Internet Address ${ipText(link.l3.ip!)}/${link.l3.length}, Interface ID ${dev.ports.indexOf(link.l3.port ?? '') + 5}, Area ${link.area}`, ...(six ? [`  Area ${link.area}, Process ID ${v.pid}, Instance ID 0, Router ID ${ipText(v.rid)}`, `  Network Type ${type}, Cost: ${link.cost}`] : [`  Attached via ${value(section(dev, `interface ${link.l3.name}`), 'ip ospf') ? 'Interface Enable' : 'Network Statement'}`, `  Process ID ${v.pid}, Router ID ${ipText(v.rid)}, Network Type ${type}, Cost: ${link.cost}`]),
      ...(link.state === 'LOOP' ? ['  Loopback interface is treated as a stub Host'] : [`  Transmit Delay is 1 sec, State ${link.point ? 'POINT_TO_POINT' : link.state === 'DROTH' ? 'DROTHER' : link.state}${link.point ? '' : `, Priority ${link.priority}`}`, ...(link.point ? [] : [link.dr ? `  Designated Router (ID) ${ipText(link.dr)}, ${six ? 'local' : 'Interface'} address ${where(at(link.dr))}` : '  No designated router on this network', link.bdr ? `  Backup Designated ${six ? '' : 'r'}${six ? 'R' : ''}outer (ID) ${ipText(link.bdr)}, ${six ? 'local' : 'Interface'} address ${where(at(link.bdr))}` : '  No backup designated router on this network']), `  Timer intervals configured, Hello ${link.hello}, Dead ${link.dead}, Wait ${link.dead}, Retransmit 5`, link.passive ? '    No Hellos (Passive interface) ' : '    Hello due in 00:00:04', `  Neighbor Count is ${link.neighbors.length}, Adjacent neighbor count is ${full.length} `, ...full.map(n => `    Adjacent with neighbor ${ipText(n.rid)}${n.role === 'DR' ? '  (Designated Router)' : n.role === 'BDR' ? '  (Backup Designated Router)' : ''}`), '  Suppress hello for 0 neighbor(s)'])];
  })));
}
export function ospf(net: Net, dev: Device): string {
  return lines(net.view.ospf.get(dev.name)!.flatMap(v => [` Routing Process "ospf ${v.pid}" with ID ${ipText(v.rid)}`, ' Supports only single TOS(TOS0) routes', ' Number of areas in this router is 1. 1 normal 0 stub 0 nssa', ` Reference bandwidth unit is ${v.reference} mbps`, ...[...new Set(v.links.map(link => link.area))].flatMap(area => [`    Area ${area === 0 ? 'BACKBONE(0)' : area}`, `        Number of interfaces in this area is ${v.links.filter(link => link.area === area).length}${v.links.some(link => link.state === 'LOOP') ? ' (1 loopback)' : ''}`])]));
}
export function protocols(net: Net, dev: Device): string {
  return lines('*** IP Routing is NSF aware ***', '', net.view.ospf.get(dev.name)!.flatMap(v => { const s = section(dev, `router ospf ${v.pid}`), passive = v.links.filter(link => link.passive && link.state !== 'LOOP').map(link => link.l3.name), sources = [...new Set(v.links.flatMap(link => link.neighbors.map(n => n.rid)))], direct = v.links.filter(link => value(section(dev, `interface ${link.l3.name}`), 'ip ospf')); return [`Routing Protocol is "ospf ${v.pid}"`, '  Outgoing update filter list for all interfaces is not set', '  Incoming update filter list for all interfaces is not set', `  Router ID ${ipText(v.rid)}`, '  Number of areas in this router is 1. 1 normal 0 stub 0 nssa', '  Maximum path: 4', '  Routing for Networks:', ...values(s, 'network').map(text => `    ${text}`), ...(direct.length ? [`  Routing on Interfaces Configured Explicitly (Area ${direct[0].area}):`, ...direct.map(link => `    ${link.l3.name}`)] : []), ...(passive.length ? ['  Passive Interface(s):', ...passive.map(name => `    ${name}`)] : []), '  Routing Information Sources:', '    Gateway         Distance      Last Update', ...sources.map(rid => `    ${pad(ipText(rid), 15)}      110      ${age(net)}`), `  Distance: (default is 110)`, '']; }));
}

// ---- gateway redundancy
const vmac = (net: Net, g: Group) => macText(net.virtualMac(g));
export function standby(net: Net, dev: Device, brief: boolean): string {
  const list = net.view.groups.filter(g => g.kind === 'standby' && g.l3.dev === dev), state = (g: Group) => !g.active ? 'Init' : g.active === g.l3 ? 'Active' : g.standby === g.l3 ? 'Standby' : 'Listen', who = (g: Group, l3: L3 | null) => l3 === null ? 'unknown' : l3 === g.l3 ? 'local' : ipText(l3.ip!);
  if (brief) return lines('                     P indicates configured to preempt.', '                     |', 'Interface   Grp  Pri P State   Active          Standby         Virtual IP', list.map(g => `${pad(shortName(g.l3.name), 11)} ${pad(g.id, 4)} ${pad(g.priority, 3)} ${g.preempt ? 'P' : ' '} ${pad(state(g), 7)} ${pad(who(g, g.active), 15)} ${pad(who(g, g.standby), 15)} ${ipText(g.vip)}`));
  return lines(list.flatMap(g => { const s = section(dev, `interface ${g.l3.name}`), set = Number(value(s, `standby ${g.id} priority`) ?? 100), rate = (l3: L3 | null) => net.view.groups.find(x => x.l3 === l3 && x.id === g.id && x.kind === 'standby')?.priority; return [`${g.l3.name} - Group ${g.id}${value(s, 'standby version') === '2' ? ' (version 2)' : ''}`, `  State is ${state(g)}`, `  Virtual IP address is ${ipText(g.vip)}`, `  Active virtual MAC address is ${vmac(net, g)}${g.active === g.l3 ? ' (MAC In Use)' : ' (MAC Not In Use)'}`, `    Local virtual MAC address is ${vmac(net, g)} (${value(s, 'standby version') === '2' ? 'v2' : 'v1'} default)`, '  Hello time 3 sec, hold time 10 sec', '    Next hello sent in 1.024 secs', `  Preemption ${g.preempt ? 'enabled' : 'disabled'}`, `  Active router is ${who(g, g.active)}${g.active && g.active !== g.l3 ? `, priority ${rate(g.active)} (expires in 9.248 sec)` : ''}`, `  Standby router is ${who(g, g.standby)}${g.standby && g.standby !== g.l3 ? `, priority ${rate(g.standby)} (expires in 9.472 sec)` : ''}`, `  Priority ${g.priority} (${value(s, `standby ${g.id} priority`) ? `configured ${set}` : 'default 100'})`, ...values(s, `standby ${g.id} track`).map(text => { const [object, , by] = text.split(' '), watch = /^interface (\S+) /.exec(sections(dev, `track ${object} `)[0]?.head.replace(/^track \d+ /, '') ?? '')?.[1]; return `    Track object ${object} state ${watch && (net.l3(dev, watch)[0]?.up ?? net.lineUp(dev, watch)) ? 'Up' : 'Down'} decrement ${by ?? 10}`; }), `  Group name is "hsrp-${shortName(g.l3.name)}-${g.id}" (default)`]; }));
}
export function vrrp(net: Net, dev: Device, brief: boolean): string {
  const list = net.view.groups.filter(g => g.kind === 'vrrp' && g.l3.dev === dev), state = (g: Group) => !g.active ? 'Init' : g.active === g.l3 ? 'Master' : 'Backup', skew = (g: Group) => 3000 + Math.floor((256 - g.priority) / 256 * 1000);
  if (brief) return lines('Interface          Grp Pri Time  Own Pre State   Master addr     Group addr', list.map(g => `${pad(shortName(g.l3.name), 18)} ${pad(g.id, 3)} ${pad(g.priority, 3)} ${pad(skew(g), 5)} ${pad(g.l3.ip === g.vip ? 'Y' : ' ', 3)} ${pad(g.preempt ? ' Y' : ' ', 2)} ${pad(state(g), 7)} ${pad(g.active ? ipText(g.active.ip!) : '0.0.0.0', 15)} ${ipText(g.vip)}`));
  return lines(list.flatMap(g => [`${g.l3.name} - Group ${g.id}`, `  State is ${state(g)}`, `  Virtual IP address is ${ipText(g.vip)}`, `  Virtual MAC address is ${vmac(net, g)}`, '  Advertisement interval is 1.000 sec', `  Preemption ${g.preempt ? 'enabled' : 'disabled'}`, `  Priority is ${g.priority}`, `  Master Router is ${g.active ? ipText(g.active.ip!) : 'unknown'}${g.active === g.l3 ? ' (local)' : ''}, priority is ${net.view.groups.find(x => x.l3 === g.active && x.id === g.id && x.kind === 'vrrp')?.priority ?? 'unknown'}`, '  Master Advertisement interval is 1.000 sec', `  Master Down interval is ${(skew(g) / 1000).toFixed(3)} sec`]));
}

// ---- services and security
export function accessLists(dev: Device, only?: string): string {
  return lines(sections(dev, 'ip access-list ').filter(s => !only || s.head.endsWith(` ${only}`)).sort((a, b) => a.head < b.head ? 1 : -1).sort((a, b) => a.head.split(' ')[2] < b.head.split(' ')[2] ? 1 : a.head.split(' ')[2] > b.head.split(' ')[2] ? -1 : 0).flatMap(s => {
    const [, , kind, name] = s.head.split(' ');
    return [`${kind === 'standard' ? 'Standard' : 'Extended'} IP access list ${name}`, ...[...s.lines].sort((a, b) => a.rank - b.rank).filter(line => !line.text.startsWith('remark')).map(line => { const hits = dev.hits[`${name} ${line.text.split(' ')[0]}`]; return `    ${kind === 'standard' ? line.text.replace(/^(\d+ (?:permit|deny)) (\S+) (\d\S+)/, '$1 $2, wildcard bits $3') : line.text}${hits ? ` (${hits} match${hits === 1 ? '' : 'es'})` : ''}`; })];
  }));
}
export function nat(net: Net, dev: Device): string {
  const fixed = globals(dev).lines.map(line => /^ip nat inside source static (?:(tcp|udp) )?(\S+) (?:(\d+) )?(\S+)(?: (\d+))?$/.exec(line.text.replace(' interface ', ' '))).filter(m => m !== null).map(m => ({ proto: m[1] ?? '---', insideGlobal: `${/^\d/.test(m[4]) ? m[4] : ipText(net.l3(dev, m[4])[0]?.ip ?? 0)}${m[5] ? `:${m[5]}` : ''}`, insideLocal: `${m[2]}${m[3] ? `:${m[3]}` : ''}`, outsideLocal: '---', outsideGlobal: '---' }));
  const list = [...dev.nat, ...fixed];
  return list.length ? lines('Pro  Inside global         Inside local          Outside local         Outside global', list.map(e => `${pad(e.proto, 4)} ${pad(e.insideGlobal, 21)} ${pad(e.insideLocal, 21)} ${pad(e.outsideLocal, 21)} ${e.outsideGlobal}`), `Total number of translations: ${list.length}`) : 'Total number of translations: 0';
}
export function natStatistics(net: Net, dev: Device): string {
  const g = globals(dev), fixed = g.lines.filter(line => line.text.startsWith('ip nat inside source static')).length, side = (way: string) => ifaces(dev).filter(name => value(section(dev, `interface ${name}`), 'ip nat') === way).join(', ');
  return lines(`Total active translations: ${dev.nat.length + fixed} (${fixed} static, ${dev.nat.length} dynamic; ${dev.nat.filter(e => e.kind === 'overload').length} extended)`, 'Outside interfaces:', `  ${side('outside')}`, 'Inside interfaces: ', `  ${side('inside')}`, `Hits: ${dev.natHits}  Misses: 0`, 'Expired translations: 0', 'Dynamic mappings:', '-- Inside Source', g.lines.map(line => /^ip nat inside source list (\S+) (interface|pool) (\S+)/.exec(line.text)).filter(m => m !== null).map((m, i) => `[Id: ${i + 1}] access-list ${m[1]} ${m[2]} ${m[3]} refcount ${dev.nat.filter(e => e.rule.includes(`list ${m[1]} `)).length}`));
}
export function dhcpBinding(dev: Device): string {
  return lines('Bindings from all pools not associated with VRF:', 'IP address      Client-ID/ \t\tLease expiration        Type       State      Interface', '\t\tHardware address/', '\t\tUser name', [...dev.leases].sort((a, b) => a.ip - b.ip).map(entry => `${pad(ipText(entry.ip), 15)} 01${entry.mac.slice(0, 2)}.${entry.mac.slice(2, 6)}.${entry.mac.slice(6, 10)}.${entry.mac.slice(10)}\tJan 19 2027 12:05 AM    Automatic  Active     Unknown`.replace(/\t/g, '       ')));
}
export function dhcpPool(net: Net, dev: Device): string {
  return lines(sections(dev, 'ip dhcp pool ').flatMap(s => { const [a, b] = (value(s, 'network') ?? '0.0.0.0 255.255.255.255').split(' '), base = parseIp(a)!, length = lengthOf(parseIp(b)!)!, size = 2 ** (32 - length) - 2, used = dev.leases.filter(e => inNet(e.ip, base, length)).length; return ['', `Pool ${s.head.slice(13)} :`, ' Utilization mark (high/low)    : 100 / 0', ' Subnet size (first/next)       : 0 / 0 ', ` Total addresses                : ${size}`, ` Leased addresses               : ${used}`, ' Excluded addresses             : 0', ' Pending event                  : none', ' 1 subnet is currently in the pool :', ' Current index        IP address range                    Leased/Excluded/Total', ` ${pad(ipText(base + 1 + used), 20)} ${pad(ipText(base + 1), 15)}  - ${pad(ipText(base + size), 15)} ${left(used, 5)} / 0     / ${size}`]; }));
}
export function snooping(net: Net, dev: Device): string {
  const g = globals(dev), on = has(g, 'ip dhcp snooping'), ids = value(g, 'ip dhcp snooping vlan') ?? 'none';
  return lines(`Switch DHCP snooping is ${on ? 'enabled' : 'disabled'}`, 'Switch DHCP gleaning is disabled', 'DHCP snooping is configured on following VLANs:', ids, 'DHCP snooping is operational on following VLANs:', on ? ids : 'none', 'Proxy bridge is configured on following VLANs:', 'none', 'Proxy bridge is operational on following VLANs:', 'none', 'DHCP snooping is configured on the following L3 Interfaces:', '', `Insertion of option 82 is ${has(g, 'no ip dhcp snooping information option') ? 'disabled' : 'enabled'}`, '   circuit-id default format: vlan-mod-port', `   remote-id: ${macText(`${dev.base}00`)} (MAC)`, 'Option 82 on untrusted port is not allowed', 'Verification of hwaddr field is enabled', 'Verification of giaddr field is enabled', 'DHCP snooping trust/rate is configured on the following Interfaces:', '', 'Interface                  Trusted    Allow option    Rate limit (pps)', '-----------------------    -------    ------------    ----------------', switchPorts(dev).filter(name => { const s = section(dev, `interface ${name}`); return has(s, 'ip dhcp snooping trust') || has(s, 'ip dhcp snooping limit rate'); }).flatMap(name => { const s = section(dev, `interface ${name}`), trust = has(s, 'ip dhcp snooping trust'); return [`${pad(name, 26)} ${pad(trust ? 'yes' : 'no', 10)} ${pad(trust ? 'yes' : 'no', 15)} ${value(s, 'ip dhcp snooping limit rate') ?? 'unlimited'}`, '  Custom circuit-ids:']; }));
}
export const snoopBinding = (dev: Device) => lines('MacAddress          IpAddress        Lease(sec)  Type           VLAN  Interface', '------------------  ---------------  ----------  -------------  ----  --------------------', dev.snoop.map(e => `${pad(e.mac.toUpperCase().match(/../g)!.join(':'), 18)}  ${pad(ipText(e.ip), 15)}  ${pad(86400, 10)}  ${pad('dhcp-snooping', 13)}  ${pad(e.vlan, 4)}  ${e.port}`), `Total number of bindings: ${dev.snoop.length}`);
export function inspection(dev: Device): string {
  const ids = vlanList(value(globals(dev), 'ip arp inspection vlan') ?? '') ?? [];
  return lines('', 'Source Mac Validation      : Disabled', 'Destination Mac Validation : Disabled', 'IP Address Validation      : Disabled', '', ' Vlan     Configuration    Operation   ACL Match          Static ACL', ' ----     -------------    ---------   ---------          ----------', ids.map(id => `${left(id, 5)}     Enabled          Active`), '', ' Vlan      Forwarded        Dropped     DHCP Drops      ACL Drops', ' ----      ---------        -------     ----------      ---------', ids.map(id => `${left(id, 5)}  ${left(0, 13)}  ${left(dev.arpDrops[id] ?? 0, 13)}  ${left(dev.arpDrops[id] ?? 0, 13)}  ${left(0, 13)}`));
}
export const inspectionPorts = (dev: Device) => lines('', ' Interface        Trust State     Rate (pps)    Burst Interval', ' ---------------  -----------     ----------    --------------', switchPorts(dev).map(name => { const trust = has(section(dev, `interface ${name}`), 'ip arp inspection trust'); return ` ${pad(shortName(name), 15)}  ${pad(trust ? 'Trusted' : 'Untrusted', 11)}  ${left(trust ? 'None' : 15, 13)}  ${left(trust ? 'N/A' : 1, 16)}`; }));
const secured = (net: Net, dev: Device, name: string) => { const s = section(dev, `interface ${name}`), state = dev.portSecurity[name], fixed = net.fixedMacs(s), sticky = values(s, 'switchport port-security mac-address sticky').length; return { s, max: Number(value(s, 'switchport port-security maximum') ?? 1), dynamic: state?.macs ?? [], fixed: fixed.length - sticky, sticky, total: fixed.length + (state?.macs.length ?? 0), violations: state?.violations ?? 0, last: state?.last, how: value(s, 'switchport port-security violation') ?? 'shutdown' }; };
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);
export function portSecurity(net: Net, dev: Device, only?: string): string {
  if (only) { const p = secured(net, dev, only), on = has(p.s, 'switchport port-security'), vlan = value(p.s, 'switchport access vlan') ?? '1'; return lines(`Port Security              : ${on ? 'Enabled' : 'Disabled'}`, `Port Status                : ${dev.down[only] === 'psecure-violation' ? 'Secure-shutdown' : on && net.lineUp(dev, only) ? 'Secure-up' : 'Secure-down'}`, `Violation Mode             : ${capital(p.how)}`, `Aging Time                 : ${value(p.s, 'switchport port-security aging time') ?? 0} mins`, 'Aging Type                 : Absolute', 'SecureStatic Address Aging : Disabled', `Maximum MAC Addresses      : ${p.max}`, `Total MAC Addresses        : ${p.total}`, `Configured MAC Addresses   : ${p.fixed}`, `Sticky MAC Addresses       : ${p.sticky}`, `Last Source Address:Vlan   : ${p.last ? `${macText(p.last)}:${vlan}` : '0000.0000.0000:0'}`, `Security Violation Count   : ${p.violations}`); }
  const list = switchPorts(dev).filter(name => has(section(dev, `interface ${name}`), 'switchport port-security'));
  return lines('Secure Port  MaxSecureAddr  CurrentAddr  SecurityViolation  Security Action', '                (Count)       (Count)          (Count)', '---------------------------------------------------------------------------', list.map(name => { const p = secured(net, dev, name); return `${left(shortName(name), 11)}  ${left(p.max, 13)}  ${left(p.total, 11)}  ${left(p.violations, 17)}  ${left(capital(p.how), 15)}`; }), '---------------------------------------------------------------------------', 'Total Addresses in System (excluding one mac per port)     : 0', 'Max Addresses limit in System (excluding one mac per port) : 4096');
}
export function portSecurityAddress(net: Net, dev: Device): string {
  const rows = switchPorts(dev).flatMap(name => { const p = secured(net, dev, name), vlan = Number(value(p.s, 'switchport access vlan') ?? 1), sticky = new Set(values(p.s, 'switchport port-security mac-address sticky').map(text => text.replace(/\./g, ''))); return [...net.fixedMacs(p.s).map(mac => [vlan, mac, sticky.has(mac) ? 'SecureSticky' : 'SecureConfigured', name] as const), ...p.dynamic.map(e => [e.vlan, e.mac, 'SecureDynamic', name] as const)]; });
  return lines('               Secure Mac Address Table', '-----------------------------------------------------------------------------', 'Vlan    Mac Address       Type                          Ports   Remaining Age', '                                                                   (mins)    ', '----    -----------       ----                          -----   -------------', rows.map(([vlan, mac, type, name]) => `${left(vlan, 4)}    ${macText(mac)}    ${pad(type, 29)} ${pad(shortName(name), 7)}      -`), '-----------------------------------------------------------------------------', 'Total Addresses in System (excluding one mac per port)     : 0', 'Max Addresses limit in System (excluding one mac per port) : 4096');
}
export const storm = (net: Net, dev: Device) => lines('Key: U - Unicast, B - Broadcast, M - Multicast', 'Interface  Filter State   Upper        Lower        Current      Action     Type', '---------  -------------  -----------  -----------  ----------   ---------  ----', switchPorts(dev).flatMap(name => { const s = section(dev, `interface ${name}`), action = value(s, 'storm-control action'); return (['broadcast', 'multicast', 'unicast'] as const).flatMap(kind => { const level = value(s, `storm-control ${kind} level`); if (!level) return []; const [a, b] = level.replace('level ', '').split(' '); return [`${pad(shortName(name), 9)}  ${pad(net.lineUp(dev, name) ? 'Forwarding' : 'Link Down', 13)}  ${left(`${a}%`, 11)}  ${left(`${b ?? a}%`, 11)}  ${left('0.00%', 10)}   ${pad(action === 'shutdown' ? 'Shutdown' : action === 'trap' ? 'Trap' : 'None', 9)}  ${kind[0].toUpperCase()}`]; }); }));
export function raguard(dev: Device, name: string): string { const s = section(dev, `ipv6 nd raguard policy ${name}`); return s ? lines(`RA guard policy ${name} configuration:`, value(s, 'device-role') ? `  device-role ${value(s, 'device-role')}` : '  device-role host', `Policy ${name} is applied on the following targets:`, 'Target               Type  Policy               Feature        Target range', switchPorts(dev).filter(port => value(section(dev, `interface ${port}`), 'ipv6 nd raguard') === `attach-policy ${name}`).map(port => `${pad(shortName(port), 20)} PORT  ${pad(name, 20)} RA guard       vlan all`)) : `% policy ${name} not found`; }
export function power(net: Net, dev: Device): string {
  const rows = dev.ports.map(name => { const link = net.view.link.get(`${dev.name} ${name}`), peer = link && link.link.fault !== 'cut' ? net.device(link.peer[0]) : null, never = value(section(dev, `interface ${name}`), 'power inline') === 'never', shut = has(section(dev, `interface ${name}`), 'shutdown'), watt = never || shut ? 0 : peer?.spec.poe ?? 0; return { name, never, watt, peer }; }), used = rows.reduce((sum, r) => sum + r.watt, 0);
  return lines('Module   Available     Used     Remaining', '          (Watts)     (Watts)    (Watts) ', '------   ---------   --------   ---------', `1           240.0      ${left(used.toFixed(1), 5)}       ${left((240 - used).toFixed(1), 5)}`, 'Interface Admin  Oper       Power   Device              Class Max', '                            (Watts)                            ', '--------- ------ ---------- ------- ------------------- ----- ----', rows.map(r => `${pad(shortName(r.name), 9)} ${pad(r.never ? 'never' : 'auto', 6)} ${pad(r.watt ? 'on' : 'off', 10)} ${pad(r.watt.toFixed(1), 7)} ${pad(r.watt ? platform(r.peer!) : 'n/a', 19)} ${pad(r.watt ? r.watt > 15.4 ? 4 : r.watt > 7 ? 3 : 2 : 'n/a', 5)} 30.0`));
}
export function sshState(dev: Device): string { const g = globals(dev), on = dev.rsa > 0; return lines(on ? `SSH Enabled - version ${value(g, 'ip ssh version') === '2' ? '2.0' : '1.99'}` : 'SSH Disabled - version 1.99', on ? '' : '%Please create RSA keys to enable SSH (and of atleast 768 bits for SSH v2).', 'Authentication methods:publickey,keyboard-interactive,password', `Authentication timeout: ${value(g, 'ip ssh time-out') ?? 120} secs; Authentication retries: ${value(g, 'ip ssh authentication-retries') ?? 3}`, on && `Minimum expected Diffie Hellman key size : 2048 bits\nIOS Keys in SECSH format(ssh-rsa, base64 encoded): ${value(g, 'hostname')}.${value(g, 'ip domain name')}`); }
export function logging(dev: Device): string {
  const g = globals(dev), off = has(g, 'no logging console'), level = value(g, 'logging console') ?? 'debugging';
  return lines('Syslog logging: enabled (0 messages dropped, 0 messages rate-limited, 0 flushes, 0 overruns, xml disabled, filtering disabled)', '', 'No Active Message Discriminator.', '', '', 'No Inactive Message Discriminator.', '', '', off ? '    Console logging: disabled' : `    Console logging: level ${level}, ${dev.log.length} messages logged, xml disabled,`, off ? null : '                     filtering disabled', '    Monitor logging: level debugging, 0 messages logged, xml disabled,', '                     filtering disabled', `    Buffer logging:  level debugging, ${dev.log.length} messages logged, xml disabled,`, '                    filtering disabled', '    Exception Logging: size (4096 bytes)', '    Count and timestamp logging messages: disabled', '    Persistent logging: disabled', '', '    No active filter modules.', '', `    Trap logging: level ${value(g, 'logging trap') ?? 'informational'}, ${dev.log.length} message lines logged`, values(g, 'logging host').map(ip => `        Logging to ${ip}  (udp port 514, audit disabled,\n              link up),\n              ${dev.log.length} message lines logged, \n              0 message lines rate-limited, \n              0 message lines dropped-by-MD, \n              xml disabled, sequence number disabled\n              filtering disabled`), '        Logging Source-Interface:       VRF Name:', '', `Log Buffer (${value(g, 'logging buffered') ?? 4096} bytes):`, '', dev.log);
}
export const severity = (line: string) => Number(/%[A-Z0-9_]+-(\d)-/.exec(line)?.[1] ?? 6);
export const levelOf = (name: string | undefined) => name === undefined ? 7 : /^\d$/.test(name) ? Number(name) : LEVELS.indexOf(name);
export const track = (net: Net, dev: Device) => lines(sections(dev, 'track ').flatMap(s => { const [, n, , name] = s.head.split(' '); return [`Track ${n}`, `  Interface ${name} line-protocol`, `  Line protocol is ${net.status(dev, name).protocol === 'up' ? 'Up' : 'Down'}`]; }));
export const snmp = (dev: Device) => lines(globals(dev).lines.filter(line => line.text.startsWith('snmp-server community')).flatMap(line => { const [, , name, , acl] = line.text.split(' '); return [`Community name: ${name}`, `Community Index: ${name}`, `Community SecurityName: ${name}`, `storage-type: nonvolatile\t active${acl ? `\taccess-list: ${acl}` : ''}`, '']; }));
export { passwordOf };
