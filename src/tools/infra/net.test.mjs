import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { Session } from './net/cli.ts';
import { DRILL_KINDS, judge, makeQuestion } from './net/drill.ts';
import { openNet } from './net/open.ts';
import { certain, differences, randomOf, sixOf } from '../../../scripts/infra/net/compare/cases.mjs';

// The practice network against what real software made of the same networks (net/real.json: FRR's routes, OSPF neighbours, designated
// routers and pings; the Linux bridge's spanning trees), and its other parts one by one. scripts/infra/net/compare/compare.mjs makes new
// comparisons; scripts/infra/net/verify.mjs types everything that the network book shows.
const { cases } = JSON.parse(readFileSync(new URL('./net/real.json', import.meta.url), 'utf8'));
for (const { case: c, real } of cases) test(`the same as real ${c.kind === 'tree' ? 'bridges' : 'routers'}: ${c.id}`, () => {
  const { out, count } = differences(c, real);
  assert.deepEqual(out, []);
  assert.ok(Object.values(count).reduce((sum, n) => sum + n, 0) >= 3);
});
test('the comparison itself notices a difference', () => {
  const { case: c, real } = structuredClone(cases.find(entry => entry.case.kind === 'routing' && entry.case.six)), name = c.routers[0].name;
  real.routers[name].routes[0][3] += 1; real.pings.forEach(ping => { if (certain(c, real, ping[0], ping[1])) ping[2] = !ping[2]; });
  assert.ok(differences(c, real).out.length > 2);
  assert.ok(sixOf(c, real)[name].routes.every(([prefix]) => prefix.includes(':')));
});

// Opens a network and types on it: type('R1', 'show ip route', ...) gives what the lines printed, typed in privileged mode.
function open(devices, links) {
  const { net, wrong } = openNet({ devices: Object.fromEntries(Object.entries(devices).map(([name, spec]) => [name, { at: [0, 0], ...spec }])), links }), sessions = {};
  assert.deepEqual(wrong, []);
  const type = (name, ...lines) => lines.map(line => { const s = sessions[name] ??= new Session(net, net.device(name)); if (s.top.kind === 'ios' && !s.pending) s.top.level = 15; return s.input(line); }).join('');
  const configure = (name, ...lines) => { const out = type(name, 'configure terminal', ...lines, 'end'); assert.doesNotMatch(out, /% (Invalid|Incomplete|Ambiguous)/, out); return out; };
  const reaches = (from, to) => type(from, `ping -c 2 ${to}`).includes(' 0% packet loss');
  return { net, type, configure, reaches };
}
const router = config => ({ kind: 'router', config }), sw = (config = '') => ({ kind: 'switch', config }), pc = (ip, gateway, more) => ({ kind: 'pc', os: 'linux', ip, gateway, ...more });

test('LACP bundles two cables and goes on with one', () => {
  const trunk = mode => `vlan 10\ninterface range g1/0/1 - 2\nswitchport mode trunk\nchannel-group 1 mode ${mode}\ninterface port-channel 1\nswitchport mode trunk\ninterface g1/0/3\nswitchport mode access\nswitchport access vlan 10`;
  const make = (a, b) => open({ SW1: sw(trunk(a)), SW2: sw(trunk(b)), PC1: pc('10.0.10.1/24'), PC2: pc('10.0.10.2/24') }, ['SW1 g1/0/1 - SW2 g1/0/1', 'SW1 g1/0/2 - SW2 g1/0/2', 'PC1 - SW1 g1/0/3', 'PC2 - SW2 g1/0/3']);
  const { type, configure, reaches } = make('active', 'passive');
  assert.match(type('SW1', 'show etherchannel summary'), /1\s+Po1\(SU\)\s+LACP\s+Gi1\/0\/1\(P\)\s+Gi1\/0\/2\(P\)/);
  assert.doesNotMatch(type('SW2', 'show spanning-tree vlan 10'), /BLK/);
  assert.ok(reaches('PC1', '10.0.10.2'));
  configure('SW1', 'interface g1/0/1', 'shutdown');
  assert.match(type('SW2', 'show etherchannel summary'), /Po1\(SU\)\s+LACP\s+Gi1\/0\/1\(D\)\s+Gi1\/0\/2\(P\)/);
  assert.ok(reaches('PC1', '10.0.10.2'));
  // Two passive ends never begin.
  assert.match(make('passive', 'passive').type('SW1', 'show etherchannel summary'), /Po1\(SD\)/);
});

test('a router on a stick joins VLANs, and only those its trunk carries', () => {
  const { type, configure, reaches } = open({
    R1: router('interface g0/0/0\nno shutdown\ninterface g0/0/0.10\nencapsulation dot1Q 10\nip address 10.0.10.1 255.255.255.0\ninterface g0/0/0.20\nencapsulation dot1Q 20\nip address 10.0.20.1 255.255.255.0'),
    SW1: sw('vlan 10\nvlan 20\ninterface g1/0/1\nswitchport mode trunk\ninterface g1/0/2\nswitchport mode access\nswitchport access vlan 10\ninterface g1/0/3\nswitchport mode access\nswitchport access vlan 20'),
    PC1: pc('10.0.10.5/24', '10.0.10.1'), PC2: pc('10.0.20.5/24', '10.0.20.1'),
  }, ['R1 g0/0/0 - SW1 g1/0/1', 'PC1 - SW1 g1/0/2', 'PC2 - SW1 g1/0/3']);
  assert.ok(reaches('PC1', '10.0.20.5'));
  assert.match(type('PC1', 'traceroute -n 10.0.20.5'), / 1 {1,2}10\.0\.10\.1 [^]* 2 {1,2}10\.0\.20\.5 /);
  configure('SW1', 'interface g1/0/1', 'switchport trunk allowed vlan 10');
  assert.ok(reaches('PC1', '10.0.10.1'));
  assert.ok(!reaches('PC1', '10.0.20.5'));
});

// Two computers inside, R1 with one outside address, a server outside that has no way back to the inside.
const office = nat => open({
  PC1: pc('192.168.1.11/24', '192.168.1.1', { tcp: [80] }), PC2: pc('192.168.1.12/24', '192.168.1.1'), SW1: sw(), WEB: { kind: 'server', os: 'linux', ip: '203.0.113.10/24', tcp: [80, 443] },
  R1: router(`interface g0/0/0\nip address 192.168.1.1 255.255.255.0\nip nat inside\nno shutdown\ninterface g0/0/1\nip address 203.0.113.1 255.255.255.0\nip nat outside\nno shutdown\naccess-list 1 permit 192.168.1.0 0.0.0.255\n${nat}`),
}, ['PC1 - SW1 g1/0/1', 'PC2 - SW1 g1/0/2', 'SW1 g1/0/8 - R1 g0/0/0', 'R1 g0/0/1 - WEB']);
test('NAT: PAT shares one address, a pool runs out, a static entry lets the outside in', () => {
  const none = office('');
  assert.ok(!none.reaches('PC1', '203.0.113.10'));
  const pat = office('ip nat inside source list 1 interface g0/0/1 overload');
  assert.ok(pat.reaches('PC1', '203.0.113.10') && pat.reaches('PC2', '203.0.113.10'));
  const rows = pat.type('R1', 'show ip nat translations').split('\n').filter(line => line.startsWith('icmp')).map(line => line.trim().split(/\s+/));
  assert.deepEqual(new Set(rows.map(row => row[2].split(':')[0])), new Set(['192.168.1.11', '192.168.1.12']));
  assert.ok(rows.every(row => row[1].startsWith('203.0.113.1:')));
  assert.equal(new Set(rows.map(row => row[1])).size, rows.length, 'no two share a port');
  const pool = office('ip nat pool ONE 203.0.113.50 203.0.113.50 netmask 255.255.255.0\nip nat inside source list 1 pool ONE');
  assert.ok(pool.reaches('PC1', '203.0.113.10'));
  assert.ok(!pool.reaches('PC2', '203.0.113.10'), 'the only address is taken');
  const fixed = office('ip nat inside source static 192.168.1.11 203.0.113.80');
  assert.ok(fixed.reaches('WEB', '203.0.113.80'));
  assert.ok(!fixed.reaches('WEB', '203.0.113.81'));
});

test('an access list stops at the first line that fits, and refuses what fits none', () => {
  const lists = {
    'permit host first': ['permit tcp host 10.0.1.5 any eq 80', 'deny tcp 10.0.1.0 0.0.0.255 any eq 80', 'permit ip any any'],
    'deny network first': ['deny tcp 10.0.1.0 0.0.0.255 any eq 80', 'permit tcp host 10.0.1.5 any eq 80', 'permit ip any any'],
    'nothing for ping': ['permit tcp any any eq 80'],
  };
  const want = { 'permit host first': [true, false, true], 'deny network first': [false, false, true], 'nothing for ping': [true, true, false] };
  for (const [name, lines] of Object.entries(lists)) {
    const { net, reaches, type } = open({
      PC1: pc('10.0.1.5/24', '10.0.1.1'), PC2: pc('10.0.1.6/24', '10.0.1.1'), SW1: sw(), WEB: { kind: 'server', os: 'linux', ip: '10.0.2.10/24', gateway: '10.0.2.1', tcp: [80] },
      R1: router(`ip access-list extended WEB\n${lines.join('\n')}\ninterface g0/0/0\nip address 10.0.1.1 255.255.255.0\nip access-group WEB in\nno shutdown\ninterface g0/0/1\nip address 10.0.2.1 255.255.255.0\nno shutdown`),
    }, ['PC1 - SW1 g1/0/1', 'PC2 - SW1 g1/0/2', 'SW1 g1/0/8 - R1 g0/0/0', 'R1 g0/0/1 - WEB']);
    const web = from => net.connect(net.device(from), 0x0a00020a, 80) === 'open';
    assert.deepEqual([web('PC1'), web('PC2'), reaches('PC1', '10.0.2.10')], want[name], name);
    assert.match(type('R1', 'show access-lists'), /10 .* \(\d+ match(es)?\)/);
  }
});

test('DHCP through a relay gives an address of the asker\'s network', () => {
  const relay = helper => open({
    PC1: pc('dhcp'), PC2: pc('dhcp'), SW1: sw(),
    R1: router(`interface g0/0/0\nip address 10.0.1.1 255.255.255.0\n${helper}\nno shutdown\ninterface g0/0/1\nip address 10.0.12.1 255.255.255.252\nno shutdown\nip route 0.0.0.0 0.0.0.0 10.0.12.2`),
    R2: router('ip dhcp excluded-address 10.0.1.1 10.0.1.20\nip dhcp pool OTHER\nnetwork 10.0.9.0 255.255.255.0\ndefault-router 10.0.9.1\nip dhcp pool LAN\nnetwork 10.0.1.0 255.255.255.0\ndefault-router 10.0.1.1\ndns-server 10.0.12.2\ninterface g0/0/0\nip address 10.0.12.2 255.255.255.252\nno shutdown\nip route 10.0.1.0 255.255.255.0 10.0.12.1'),
  }, ['PC1 - SW1 g1/0/1', 'PC2 - SW1 g1/0/2', 'SW1 g1/0/8 - R1 g0/0/0', 'R1 g0/0/1 - R2 g0/0/0']);
  const { type, reaches } = relay('ip helper-address 10.0.12.2');
  assert.deepEqual(['PC1', 'PC2'].map(name => /inet (10\.\S+)/.exec(type(name, 'ip addr show eth0'))?.[1]).sort(), ['10.0.1.21/24', '10.0.1.22/24']);
  assert.ok(reaches('PC1', '10.0.12.2'));
  assert.match(type('R2', 'show ip dhcp binding'), /10\.0\.1\.21 [^]*10\.0\.1\.22 /);
  assert.doesNotMatch(relay('description no relay').type('PC1', 'ip addr show eth0'), /inet 10\./);
});

test('HSRP: the other router takes over, and gives way again only to one that may preempt', () => {
  const lan = (own, up, more) => router(`track 1 interface g0/0/1 line-protocol\ninterface g0/0/0\nip address 10.0.1.${own} 255.255.255.0\nstandby 1 ip 10.0.1.1\n${more}\nno shutdown\ninterface g0/0/1\nip address 10.0.${up}.1 255.255.255.0\nno shutdown\nip route 10.0.9.0 255.255.255.0 10.0.${up}.2`);
  const make = more => open({
    PC1: pc('10.0.1.50/24', '10.0.1.1'), SW1: sw(), R1: lan(2, 13, `standby 1 priority 110\nstandby 1 track 1 decrement 20\n${more}`), R2: lan(3, 23, 'standby 1 preempt'),
    R3: router('interface g0/0/0\nip address 10.0.13.2 255.255.255.0\nno shutdown\ninterface g0/0/1\nip address 10.0.23.2 255.255.255.0\nno shutdown\ninterface g0/0/2\nip address 10.0.9.1 255.255.255.0\nno shutdown\nip route 10.0.1.0 255.255.255.0 10.0.13.1\nip route 10.0.1.0 255.255.255.0 10.0.23.1'),
    PC9: pc('10.0.9.50/24', '10.0.9.1'),
  }, ['PC1 - SW1 g1/0/1', 'R1 g0/0/0 - SW1 g1/0/2', 'R2 g0/0/0 - SW1 g1/0/3', 'R1 g0/0/1 - R3 g0/0/0', 'R2 g0/0/1 - R3 g0/0/1', 'PC9 - R3 g0/0/2']);
  const active = net => ['R1', 'R2'].filter(name => /State is Active/.test(net.type(name, 'show standby')));
  const again = make('standby 1 preempt'), stays = make('no standby 1 preempt');
  // (While the network was being set up R1's other cable was not up yet, so R2 went first.)
  stays.configure('R1', 'interface g0/0/0', 'standby 1 preempt', 'no standby 1 preempt');
  for (const net of [again, stays]) {
    assert.deepEqual(active(net), ['R1']);
    assert.ok(net.reaches('PC1', '10.0.9.50'));
    net.configure('R1', 'interface g0/0/1', 'shutdown');
    assert.deepEqual(active(net), ['R2'], '110 - 20 is less than 100');
    assert.ok(net.reaches('PC1', '10.0.9.50'));
    net.configure('R1', 'interface g0/0/1', 'no shutdown');
  }
  assert.deepEqual(active(again), ['R1']);
  assert.deepEqual(active(stays), ['R2']);
});

test('port security counts addresses and shuts, restricts or keeps quiet', () => {
  const make = how => open({ PC1: pc('10.0.1.1/24'), PC2: pc('10.0.1.2/24'), HUB: { kind: 'hub' }, PC9: pc('10.0.1.9/24'), SW1: sw(`interface g1/0/1\nswitchport mode access\nswitchport port-security\nswitchport port-security mac-address sticky\n${how}`) },
    ['PC1 - HUB', 'PC2 - HUB', 'HUB - SW1 g1/0/1', 'PC9 - SW1 g1/0/2']);
  const violations = net => Number(/Security Violation Count\s*: (\d+)/.exec(net.type('SW1', 'show port-security interface g1/0/1'))[1]);
  for (const [how, still, counted] of [['switchport port-security violation shutdown', false, true], ['switchport port-security violation restrict', true, true], ['switchport port-security violation protect', true, false]]) {
    const net = make(how);
    assert.ok(net.reaches('PC1', '10.0.1.9'));
    assert.match(net.type('SW1', 'show running-config interface g1/0/1'), /mac-address sticky 5254\.0000\.0110/);
    assert.ok(!net.reaches('PC2', '10.0.1.9'), how);
    assert.equal(net.reaches('PC1', '10.0.1.9'), still, how);
    assert.equal(violations(net) > 0, counted, how);
    assert.equal(/Secure-shutdown/.test(net.type('SW1', 'show port-security interface g1/0/1')), !still, how);
  }
  const roomy = make('switchport port-security maximum 2');
  assert.ok(roomy.reaches('PC1', '10.0.1.9') && roomy.reaches('PC2', '10.0.1.9'));
});

test('a configuration is saved, lost by a restart when it was not, and brought back by configure replace', () => {
  const { type, configure } = open({ R1: router('hostname Tokyo\ninterface g0/0/0\nip address 10.0.0.1 255.255.255.0\nno shutdown') }, []);
  // (An interface without an address may or may not say "no ip address".)
  const running = () => type('R1', 'show running-config').split('\n').slice(1).filter(line => !line.startsWith('!') && !/^(Current|Building| no ip address)/.test(line)).join('\n');
  type('R1', 'copy running-config startup-config', '');
  type('R1', 'copy running-config flash:good.cfg', '');
  const good = running();
  assert.match(good, /hostname Tokyo/);
  const spoil = () => configure('R1', 'hostname Osaka', 'interface g0/0/0', 'ip address 10.9.9.9 255.255.255.0', 'shutdown', 'exit', 'interface loopback 5', 'ip address 10.5.5.5 255.255.255.255', 'exit', 'ip route 0.0.0.0 0.0.0.0 10.9.9.1', 'router ospf 7', 'network 10.0.0.0 0.255.255.255 area 0');
  spoil();
  assert.notEqual(running(), good);
  assert.match(type('R1', 'show startup-config'), /hostname Tokyo/);
  type('R1', 'configure replace flash:good.cfg force');
  assert.equal(running(), good);
  spoil();
  type('R1', 'reload', 'no', '', '');
  assert.equal(running(), good);
});

// The drill's answers worked out once more in another way: from the question's words, with whole numbers only (no bit operations).
test('the subnet drill is right in every kind', () => {
  const random = randomOf(20261222), number = text => text.split('.').reduce((sum, part) => sum * 256n + BigInt(part), 0n), dotted = n => [16777216n, 65536n, 256n, 1n].map(unit => (n / unit) % 256n).join('.');
  const size = length => 2n ** (32n - BigInt(length)), first = (ip, length) => ip - ip % size(length), mask = length => dotted(4294967296n - size(length));
  const CIDR = /(\d+\.\d+\.\d+\.\d+)\/(\d+)/, seen = {};
  const answers = {
    mask: text => mask(/^\/(\d+) /.exec(text)[1]),
    length: text => { const value = number(/^\S+/.exec(text)[0]); for (let n = 0; n <= 32; n++) if (4294967296n - size(n) === value) return `/${n}`; },
    network: text => { const [, ip, n] = CIDR.exec(text); return dotted(first(number(ip), n)); },
    broadcast: text => { const [, ip, n] = CIDR.exec(text); return dotted(first(number(ip), n) + size(n) - 1n); },
    range: text => { const [, ip, n] = CIDR.exec(text); return dotted(first(number(ip), n) + size(n) - 2n); },
    hosts: text => String(size(/^\/(\d+) /.exec(text)[1]) - 2n),
    fit: text => { const need = BigInt(/(\d+) 台/.exec(text)[1]); let n = 32; while (size(n) - 2n < need) n--; return `/${n}`; },
    same: text => { const [, a, b, n] = /^(\S+) と (\S+) は、\/(\d+)/.exec(text); assert.notEqual(a, b); return number(a) / size(n) === number(b) / size(n) ? '同じ' : '違う'; },
    wildcard: text => { const [, ip, n] = CIDR.exec(text); assert.equal(first(number(ip), n), number(ip)); return dotted(size(n) - 1n); },
    split: text => { const [, ip, from, to, nth] = /(\d+\.\d+\.\d+\.\d+)\/(\d+) を \/(\d+) に分ける。前から (\d+) 番目/.exec(text); assert.equal(first(number(ip), from), number(ip)); assert.ok(BigInt(nth) * size(to) <= size(from)); return dotted(number(ip) + size(to) * (BigInt(nth) - 1n)); },
    // RFC 5952, by trying every run of zeros.
    ipv6: text => {
      const groups = /^\S+/.exec(text)[0].split(':').map(group => group.replace(/^0{1,3}/, '')); assert.equal(groups.length, 8);
      let best = groups.join(':'), longest = 1;
      for (let from = 0; from < 8; from++) for (let to = from + 1; to < 8; to++) if (to - from + 1 > longest && groups.slice(from, to + 1).every(group => group === '0')) { longest = to - from + 1; best = `${groups.slice(0, from).join(':')}::${groups.slice(to + 1).join(':')}`; }
      return best;
    },
  };
  assert.deepEqual(Object.keys(answers).sort(), [...DRILL_KINDS].sort());
  for (const kind of DRILL_KINDS) for (let n = 0; n < 500; n++) {
    const q = makeQuestion(kind, random), want = answers[kind](q.text);
    assert.equal(q.answer, want, q.text);
    assert.ok(judge(q, want) && !judge(q, kind === 'same' ? (want === '同じ' ? '違う' : '同じ') : `${want}1`), q.text);
    (seen[kind] ??= new Set()).add(want);
  }
  assert.deepEqual(seen.same, new Set(['同じ', '違う']));
  for (const kind of DRILL_KINDS) assert.ok(seen[kind].size > (kind === 'same' ? 1 : 5), kind);
});
