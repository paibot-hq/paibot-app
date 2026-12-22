// Prints what the practice routers and switches show in a network that uses most of what they know, as JSON [[command, output], ...],
// for formats.py to read with the published templates of the real devices' output.
import { openNet, openConsole } from '../../../src/tools/infra/net/open.ts';

const topology = {
  devices: {
    R1: { kind: 'router', at: [0, 0] }, R2: { kind: 'router', at: [2, 0] }, ISP: { kind: 'router', at: [3, 0] },
    SW1: { kind: 'switch', at: [0, 1] }, SW2: { kind: 'switch', at: [2, 1] },
    PC1: { kind: 'pc', at: [0, 2], os: 'windows', ip: 'dhcp' }, PC2: { kind: 'pc', at: [2, 2], ip: '192.168.20.20/24', gateway: '192.168.20.1' }, AP1: { kind: 'ap', at: [1, 2], ip: '192.168.10.30/24', poe: 15.4 },
    WEB: { kind: 'server', at: [4, 0], ip: '203.0.113.10/24', gateway: '203.0.113.1', tcp: [80] },
  },
  links: ['R1 g0/0/0 - R2 g0/0/0', 'R1 g0/0/1 - SW1 g1/0/1', 'R2 g0/0/1 - SW2 g1/0/1', 'R2 g0/0/2 - ISP g0/0/0', 'ISP g0/0/1 - WEB', 'SW1 g1/0/2 - SW2 g1/0/2', 'SW1 g1/0/3 - SW2 g1/0/3', 'SW1 g1/0/4 - SW2 g1/0/4', 'PC1 - SW1 g1/0/5', 'AP1 - SW1 g1/0/6', 'PC2 - SW2 g1/0/5'],
};
const gateway = (n, peer) => `ip domain name example.lan
ipv6 unicast-routing
lldp run
interface g0/0/0
 description to R${3 - n}
 ip address 10.0.12.${n} 255.255.255.252
 ipv6 address 2001:db8:12::${n}/64
 ipv6 ospf 1 area 0
 ip ospf network point-to-point
 no shutdown
interface lo0
 ip address ${n}.${n}.${n}.${n} 255.255.255.255
interface g0/0/1
 no shutdown
interface g0/0/1.10
 encapsulation dot1q 10
 ip address 192.168.10.${n + 1} 255.255.255.0
 standby 10 ip 192.168.10.1
 standby 10 priority ${peer}
 standby 10 preempt
 ip nat inside
interface g0/0/1.20
 encapsulation dot1q 20
 ip address 192.168.20.${n + 1} 255.255.255.0
 vrrp 20 ip 192.168.20.1
 ip nat inside
router ospf 1
 network 10.0.12.0 0.0.0.3 area 0
 network 192.168.0.0 0.0.255.255 area 0
 network ${n}.${n}.${n}.${n} 0.0.0.0 area 0
 passive-interface g0/0/1.20
ip access-list extended GUARD
 permit icmp any any
 deny tcp any host 192.168.20.20 eq telnet
 permit ip any any
interface g0/0/1.10
 ip access-group GUARD in
snmp-server community public ro
logging host 192.168.20.20`;
const access = `lldp run
vlan 10
 name OFFICE
vlan 20
 name LAB
interface range g1/0/1
 switchport mode trunk
interface range g1/0/2 - 3
 switchport mode trunk
 channel-group 1 mode active
interface g1/0/4
 switchport mode trunk`;
const { net, wrong } = openNet(topology, {
  R1: `${gateway(1, 110)}
ip dhcp excluded-address 192.168.10.1 192.168.10.9
ip dhcp pool OFFICE
 network 192.168.10.0 /24
 default-router 192.168.10.1
 dns-server 192.168.20.20
ip route 0.0.0.0 0.0.0.0 10.0.12.2`,
  R2: `${gateway(2, 100)}
interface g0/0/2
 ip address 198.51.100.2 255.255.255.252
 ip nat outside
 no shutdown
interface g0/0/0
 ip nat inside
access-list 1 permit 192.168.0.0 0.0.255.255
ip nat pool OUT 198.51.100.2 198.51.100.2 netmask 255.255.255.252
ip nat inside source list 1 interface g0/0/2 overload
ip nat inside source static 192.168.20.20 203.0.113.77
ip route 0.0.0.0 0.0.0.0 198.51.100.1`,
  ISP: 'interface g0/0/0\n ip address 198.51.100.1 255.255.255.252\n no shutdown\ninterface g0/0/1\n ip address 203.0.113.1 255.255.255.0\n no shutdown',
  SW1: `${access}
interface g1/0/5
 description PC1
 switchport mode access
 switchport access vlan 10
 switchport port-security
 switchport port-security maximum 2
 spanning-tree portfast
 storm-control broadcast level 20
 storm-control action trap
interface g1/0/6
 switchport mode access
 switchport access vlan 10
ip dhcp snooping
ip dhcp snooping vlan 10
interface g1/0/1
 ip dhcp snooping trust
interface po1
 ip dhcp snooping trust
interface vlan 10
 ip address 192.168.10.5 255.255.255.0
 no shutdown
spanning-tree vlan 10 root primary`,
  SW2: `${access}
interface g1/0/5
 switchport mode access
 switchport access vlan 20`,
});
if (wrong.length) { console.error(wrong.join('\n')); process.exit(1); }
const out = [];
const type = (name, lines) => { const s = openConsole(net, name); s.top.level = 15; for (const line of lines) { const text = s.input(line); if (/^(show|ping|traceroute|dir)/.test(line)) out.push([name, line, text]); } };
const pc = openConsole(net, 'PC1'); pc.input('ipconfig /renew'); for (const to of ['203.0.113.10', '192.168.20.20', '192.168.10.5']) pc.input(`ping ${to}`);
openConsole(net, 'PC2').input('ping 192.168.10.5');
type('R1', ['ping 203.0.113.10', 'traceroute 203.0.113.10', 'show version', 'show ip interface brief', 'show interfaces', 'show interfaces description', 'show ip interface', 'show ip route', 'show ipv6 route', 'show ipv6 interface brief', 'show arp', 'show ip arp', 'show ip ospf neighbor', 'show ip ospf interface brief', 'show cdp neighbors', 'show cdp neighbors detail', 'show lldp neighbors', 'show lldp neighbors detail', 'show standby', 'show standby brief', 'show vrrp brief', 'show access-lists', 'show ip access-lists', 'show ip dhcp binding', 'show logging', 'show snmp community', 'show clock', 'show running-config interface g0/0/1.10', 'show users']);
type('R2', ['show ip nat translations', 'show ip route']);
type('SW1', ['show interfaces status', 'show interfaces switchport', 'show vlan', 'show mac address-table', 'show spanning-tree', 'show spanning-tree root', 'show etherchannel summary', 'show ip dhcp snooping binding', 'show port-security interface g1/0/5', 'show power inline', 'show cdp neighbors', 'show interfaces']);
console.log(JSON.stringify(out));
