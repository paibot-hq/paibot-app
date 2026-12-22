// Random networks for compare.mjs, each as a plain description, and the same network on the practice network: how it is built there and
// what comes out, in the form real.py gives for the real software. Also used by src/tools/infra/net.test.mjs (no Docker needed).
import { openNet } from '../../../../src/tools/infra/net/open.ts';
import { ip6Text, ipText, maskOf, networkOf, parseIp, parseIp6, wildOf } from '../../../../src/tools/infra/net/ip.ts';

export function randomOf(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const tools = random => {
  const upTo = n => Math.floor(random() * n), pick = list => list[upTo(list.length)];
  return { upTo, pick, chance: p => random() < p, shuffle: list => { const out = [...list]; for (let i = out.length - 1; i > 0; i--) { const j = upTo(i + 1); [out[i], out[j]] = [out[j], out[i]]; } return out; } };
};
const colons = mac => mac.match(/../g).join(':');
const net = text => { const [ip, length] = text.split('/'); return `${ipText(networkOf(parseIp(ip), Number(length)))}/${length}`; };
const DEAD = 4;

// ---- routing
// Routers (3-6) joined into one connected network by cables and switched segments, with two or three networks of computers. Every device gets
// the MAC address the practice network gives it.
//
// `six`: the practice network also runs IPv6 and OSPFv3 in the same shape (the same costs, priorities, router IDs, static routes). The
// machine this was written on cannot run IPv6, so its answers are held against the real IPv4 ones, address by address (sixOf): the
// protocols find the same neighbours, designated routers and shortest paths. One known difference: OSPFv3 announces a loopback address
// with cost 0, where OSPFv2 adds the interface's cost (1 on IOS).
export function routingCase(seed) {
  const { upTo, pick, chance, shuffle } = tools(randomOf(seed)), id = `r${seed}`;
  const count = 3 + upTo(4), six = chance(.4), routers = [], segments = [], hosts = [], cables = [];
  const rids = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]).map(n => `${n}.${n}.${n}.${n}`), loops = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  for (let n = 1; n <= count; n++) routers.push({ name: `R${n}`, rid: rids[n - 1], ifaces: [], statics: [], originate: false, networks: chance(.5) });
  const cost = () => pick([1, 1, 2, 5, 10, 10, 20, 30, 64, 100]);
  const join = (members, kind) => {
    const n = segments.length + 1, lan = kind === 'lan', length = lan ? 24 : pick(members.length === 2 ? [24, 29, 30] : [24, 28, 29]), base = lan ? `192.168.${n}` : `10.0.${n}`;
    const shared = lan || members.length > 2 || chance(.25), segment = { id: `s${n}`, shared, length, base };
    const numbers = shuffle(length === 30 ? [1, 2] : length === 29 ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 7, 9, 10, 12]);
    const point = members.length === 2 && !lan && chance(.3);
    segments.push(segment);
    const ends = members.map((r, k) => {
      const port = r.ifaces.length;
      const i = { dev: `g${port}`, segment: segment.id, ip: `${base}.${numbers[k]}/${length}`, ip6: `2001:db8:${n}::${numbers[k]}/64`, ospf: true, cost: cost(), priority: pick([1, 1, 1, 0, 5, 100, 255]) };
      // Both ends of a cable, or now and then only one.
      if (point && (k === 0 || chance(.85))) i.point = true;
      if (lan ? chance(.6) : chance(.04)) i.passive = true;
      if (lan ? chance(.2) : chance(.04)) i.ospf = false;
      if (!lan && chance(.03)) i.dead = DEAD + 2;
      r.ifaces.push(i);
      return [r.name, i.dev];
    });
    if (shared) for (const end of ends) cables.push({ ends: [end, [segment.id]] }); else cables.push({ ends });
    return segment;
  };
  // A tree first, so that all are joined, then more ways round.
  const order = shuffle(routers);
  for (let n = 1; n < order.length;) { const more = Math.min(order.length - n, chance(.35) ? 2 + upTo(2) : 1); join([order[upTo(n)], ...order.slice(n, n + more)], 'link'); n += more; }
  for (let n = 1 + upTo(3); n > 0; n--) join(shuffle(routers).slice(0, chance(.3) ? 3 : 2), 'link');
  for (let n = 2 + upTo(2); n > 0; n--) {
    const segment = join(shuffle(routers).slice(0, chance(.25) ? 2 : 1), 'lan'), name = `H${hosts.length + 1}`;
    const gateway = pick(routers.flatMap(r => r.ifaces.filter(i => i.segment === segment.id)));
    hosts.push({ name, segment: segment.id, ip: `${segment.base}.100/24`, ip6: `2001:db8:${segments.length}::100/64`, gateway: gateway.ip.split('/')[0], gateway6: gateway.ip6.split('/')[0] });
    cables.push({ ends: [[name, 'eth0'], [segment.id]] });
  }
  for (const [k, r] of routers.entries()) if (chance(.6)) { const host = chance(.5); r.ifaces.push({ dev: 'lo', ip: `172.16.${loops[k]}.1/${host ? 32 : 24}`, ip6: `2001:db8:ff:${loops[k]}::1/${host ? 128 : 64}`, ospf: chance(.85), cost: 1 }); }
  for (const cable of cables) if (chance(.05)) cable.cut = true;
  const near = r => r.ifaces.filter(i => i.dev !== 'lo').flatMap(i => routers.flatMap(o => o === r ? [] : o.ifaces.filter(j => j.segment === i.segment).map(j => ({ own: i, other: o, far: j }))));
  for (const r of routers) {
    if (chance(.12)) r.originate = true;
    // Its own choice of a router ID: the highest loopback address, else the highest address of an interface that is up.
    const cut = cables.some(cable => cable.cut && cable.ends.some(end => end[0] === r.name));
    if (chance(.3) && (!cut || r.ifaces.some(i => i.dev === 'lo'))) { const own = r.ifaces.filter(i => i.dev === 'lo'); r.rid = null; r.expected = ipText(Math.max(...(own.length ? own : r.ifaces).map(i => parseIp(i.ip.split('/')[0])))); }
    for (let n = chance(.5) ? 1 + upTo(2) : 0; n > 0; n--) {
      const via = pick(near(r)), lan = pick(segments.filter(s => s.base.startsWith('192')));
      if (!via) break;
      const target = pick([`${lan.base}.0/24`, `${lan.base}.0/24`, `${lan.base}.96/27`, '0.0.0.0/0', '198.51.100.0/24', ...routers.flatMap(o => o.ifaces.filter(i => i.dev === 'lo').map(i => net(i.ip)))]);
      if (r.ifaces.some(i => net(i.ip) === target) || (r.originate && target === '0.0.0.0/0')) continue;
      // Through a neighbour, now and then through an address farther away.
      const loop = pick(routers.filter(o => o !== r).flatMap(o => o.ifaces.filter(i => i.dev === 'lo')).concat(null)), far = loop && chance(.2) && net(loop.ip) !== target;
      const ad = pick([1, 1, 1, 5, 120, 200]);
      const s = far ? { net: target, via: loop.ip.split('/')[0], ad } : { net: target, via: via.far.ip.split('/')[0], ad, ...(chance(.2) && { iface: via.own.dev }) };
      if (r.statics.some(o => o.net === s.net && o.via === s.via)) continue;
      r.statics.push(s);
    }
  }
  const c = { id, kind: 'routing', six, routers, segments: segments.map(({ id: name, shared }) => ({ id: name, shared })), hosts, cables };
  const targets = [...hosts, ...routers.flatMap(r => r.ifaces.filter(i => i.dev === 'lo'))].map(i => i.ip);
  c.pings = hosts.flatMap(h => targets.filter(t => t !== h.ip).map(t => [h.name, t.split('/')[0]]));
  // Now and then one router is plugged in when all the others have settled: whoever is designated router by then stays it.
  // (Not beside a router that takes its ID from its addresses: IOS leaves out interfaces that are down at that moment, FRR does not.)
  const named = r => r.rid || r.ifaces.some(i => i.dev === 'lo');
  const late = pick(routers.filter(r => named(r) && !cables.some(cable => cable.ends.some(end => end[0] === r.name) && cable.ends.some(end => end.length > 1 && routers.some(o => o.name === end[0] && !named(o))))).concat(null));
  if (late && chance(.35)) c.late = late.name;
  // MAC addresses as the practice network gives them.
  const { net: built } = openRouting(c);
  for (const cable of cables) cable.ends = cable.ends.map(end => end.length < 2 ? end : [...end, colons(built.l3(built.device(end[0]), longName(end[1]))[0].mac)]);
  return c;
}

const longName = dev => dev === 'lo' ? 'Loopback0' : dev === 'eth0' ? 'eth0' : `GigabitEthernet0/0/${dev.slice(1)}`;
const devName = name => name === 'Loopback0' ? 'lo' : name.replace(/^GigabitEthernet0\/0\//, 'g').replace(/^GigabitEthernet1\/0\//, 'p');

export function routingTopology(c) {
  const devices = {}, links = [], free = {}, six = addresses6(c);
  const slow = Math.max(4, ...c.routers.map(r => r.ifaces.length));
  for (const r of c.routers) {
    const lines = [];
    if (c.six) lines.push('ipv6 unicast-routing');
    for (const i of r.ifaces) {
      const [ip, length] = i.ip.split('/'), lo = i.dev === 'lo';
      lines.push(`interface ${longName(i.dev)}`, ` ip address ${ip} ${ipText(maskOf(Number(length)))}`);
      if (c.six) lines.push(` ipv6 address ${i.ip6}`);
      for (const pre of ['ip', ...(c.six ? ['ipv6'] : [])]) {
        if (i.ospf && (pre === 'ipv6' || !r.networks)) lines.push(` ${pre} ospf 1 area 0`);
        lines.push(` ${pre} ospf cost ${i.cost}`);
        if (!lo) lines.push(` ${pre} ospf hello-interval 1`, ` ${pre} ospf dead-interval ${i.dead ?? DEAD}`, ` ${pre} ospf priority ${i.priority}`, ...(i.point ? [` ${pre} ospf network point-to-point`] : []));
      }
      if (!lo) lines.push(' no shutdown');
    }
    const process = (rid = r.rid) => { lines.push(...(rid ? [` router-id ${rid}`] : []), ...r.ifaces.filter(i => i.passive).map(i => ` passive-interface ${longName(i.dev)}`), ...(r.originate ? [' default-information originate always'] : [])); };
    lines.push('router ospf 1'); process();
    if (r.networks) for (const i of r.ifaces.filter(i => i.ospf)) { const [ip, length] = i.ip.split('/'); lines.push(` network ${ipText(networkOf(parseIp(ip), Number(length)))} ${ipText(wildOf(Number(length)))} area 0`); }
    if (c.six) { lines.push('ipv6 router ospf 1'); process(r.rid ?? r.expected); }
    lines.push('exit');
    for (const s of r.statics) {
      const words = via => [...(s.iface ? [longName(s.iface)] : []), via, ...(s.ad === 1 ? [] : [s.ad])].join(' '), [ip, length] = s.net.split('/');
      lines.push(`ip route ${ip} ${ipText(maskOf(Number(length)))} ${words(s.via)}`);
      if (c.six) lines.push(`ipv6 route ${prefix6(s.net)} ${words(six.get(s.via))}`);
    }
    devices[r.name] = { kind: 'router', at: [0, 0], ports: slow, config: lines.join('\n') };
  }
  for (const h of c.hosts) devices[h.name] = { kind: 'pc', os: 'linux', at: [0, 0], ip: h.ip, gateway: h.gateway, ...(c.six && { ip6: h.ip6, gateway6: h.gateway6 }) };
  for (const s of c.segments) if (s.shared) devices[s.id] = { kind: 'switch', at: [0, 0] };
  for (const cable of c.cables) links.push(`${cable.ends.map(([name, dev]) => dev === undefined ? `${name} g1/0/${free[name] = (free[name] ?? 0) + 1}` : dev === 'eth0' ? name : `${name} ${longName(dev)}`).join(' - ')}${cable.cut ? ', cut' : ''}`);
  return { devices, links };
}
// Everything starts together, as after a power cut (nobody holds a place yet), but for the late router.
export function openRouting(c) {
  const opened = openNet(routingTopology(c));
  for (const dev of opened.net.data.devices) { dev.dr = {}; dev.rid = {}; }
  const late = c.late && opened.net.device(c.late);
  if (late) { for (const port of late.ports) late.down[port] = 'late'; opened.net.changed(); void opened.net.view; late.down = {}; }
  opened.net.changed();
  return opened;
}
export function simulateRouting(c) {
  const { net: n, wrong } = openRouting(c), routers = {};
  if (wrong.length) throw new Error(`${c.id}: ${wrong.join('; ')}`);
  for (const r of c.routers) {
    const dev = n.device(r.name);
    const side = (routes, ospf, ip) => {
      const table = new Map();
      for (const route of routes) {
        if (route.code === 'L') continue;
        const prefix = `${ip(route.net)}/${route.length}`, entry = table.get(prefix) ?? [prefix, route.code.replace(/^O.*/, 'O'), route.ad, route.metric, []];
        entry[4].push(route.via === null ? devName(route.iface) : ip(route.via)); table.set(prefix, entry);
      }
      const links = (ospf ?? []).flatMap(v => v.links).filter(link => link.l3.name !== 'Loopback0');
      return {
        routes: [...table.values()].map(e => [...e.slice(0, 4), e[4].sort()]).sort(byText),
        neighbors: links.flatMap(link => link.neighbors.map(near => [ipText(near.rid), devName(link.l3.name), near.state])).sort(byText),
        elected: Object.fromEntries(links.filter(link => !link.point && !link.passive).map(link => [devName(link.l3.name), [ipText(link.dr), ipText(link.bdr)]]).sort(byText)),
      };
    };
    routers[r.name] = { ...side(n.view.routes.get(r.name), n.view.ospf.get(r.name), ipText), ...(c.six && { six: side(n.view.routes6.get(r.name), n.view.ospf6.get(r.name), ip => ip6Text(ip, false)) }) };
  }
  const six = addresses6(c), pings = c.pings.map(([from, to]) => [from, to, n.ping(n.device(from), parseIp(to)).ok]);
  return { routers, pings, ...(c.six && { pings6: c.pings.map(([from, to]) => [from, to, n.ping6(n.device(from), parseIp6(six.get(to))).ok]) }) };
}
// The IPv6 prefix that stands for an IPv4 one, and the IPv6 address of each interface by its IPv4 address.
function prefix6(prefix) {
  const [ip, length] = prefix.split('/'), [a, , n, last] = ip.split('.').map(Number);
  if (length === '0') return '::/0';
  if (a === 172) return length === '32' ? `2001:db8:ff:${n}::1/128` : `2001:db8:ff:${n}::/64`;
  if (a === 198) return '2001:db8:dead::/48';
  return length === '27' ? `2001:db8:${n}::${last === 96 ? 100 : last}/120` : `2001:db8:${n}::/64`;
}
const addresses6 = c => new Map([...c.routers.flatMap(r => r.ifaces), ...c.hosts].map(i => [i.ip.split('/')[0], i.ip6.split('/')[0]]));
// What the real IPv4 answers say about IPv6: the same routes, OSPF's by the neighbour's link-local address, loopbacks one cheaper.
export function sixOf(c, real) {
  const six = addresses6(c), local = new Map(c.routers.flatMap(r => r.ifaces.filter(i => i.dev !== 'lo').map(i => [i.ip.split('/')[0], linkLocal(c.cables.flatMap(cable => cable.ends).find(end => end[0] === r.name && end[1] === i.dev)[2])])));
  return Object.fromEntries(Object.entries(real.routers).map(([name, r]) => [name, { ...r, routes: r.routes.map(([prefix, code, ad, metric, hops]) => [prefix6(prefix), code, ad, metric - (code === 'O' && prefix.startsWith('172') ? 1 : 0), code === 'C' ? hops : hops.map(hop => (code === 'O' ? local : six).get(hop)).sort()]).sort(byText) }]));
}
const byText = (a, b) => (JSON.stringify(a) < JSON.stringify(b) ? -1 : 1);

// Whether every way that equal-cost routes allow gives the same answer: with real software a hash picks one of them, so a ping tells
// something only then (nor when it takes the default route that ownDefault below is about). Follows the routes the real routers had, there and back.
export function certain(c, real, from, to) {
  const inside = (ip, prefix) => { const [base, length] = prefix.split('/'); return networkOf(parseIp(ip), Number(length)) === parseIp(base); };
  const table = r => real.routers[r.name].routes;
  const cut = (name, dev) => c.cables.some(cable => cable.cut && cable.ends.some(end => end[0] === name && end[1] === dev));
  const up = (r, i) => i.dev === 'lo' || !cut(r.name, i.dev);
  const holder = ip => c.routers.find(r => r.ifaces.some(i => up(r, i) && i.ip.split('/')[0] === ip));
  const walk = (start, target) => {
    const found = new Set(), ends = c.hosts.find(h => h.ip.split('/')[0] === target);
    const step = (r, left) => {
      if (!r || left < 0) { found.add(false); return; }
      if (r.ifaces.some(i => i.ip.split('/')[0] === target)) { found.add(true); return; }
      const best = table(r).filter(([prefix]) => inside(target, prefix)).sort((a, b) => Number(b[0].split('/')[1]) - Number(a[0].split('/')[1]))[0];
      if (!best) { found.add(false); return; }
      if (r.originate && best[0] === '0.0.0.0/0' && best[1] === 'O') { found.add(true); found.add(false); return; }
      if (best[1] === 'C') { found.add(Boolean(ends && !cut(ends.name, 'eth0')) || Boolean(holder(target))); return; }
      const resolve = (via, deep) => {
        const way = table(r).filter(([prefix]) => inside(via, prefix)).sort((a, b) => Number(b[0].split('/')[1]) - Number(a[0].split('/')[1]))[0];
        if (!way || deep > 4) { found.add(false); return; }
        if (way[1] === 'C') { step(holder(via), left - 1); return; }
        for (const hop of way[4]) resolve(hop, deep + 1);
      };
      for (const via of best[4]) resolve(via, 0);
    };
    step(start, 12);
    return found;
  };
  const host = c.hosts.find(h => h.name === from), gate = holder(host.gateway), end = c.hosts.find(h => h.ip.split('/')[0] === to);
  if (cut(from, 'eth0') || !gate) return true;
  const there = walk(gate, to), back = walk(end ? holder(end.gateway) : holder(to), host.ip.split('/')[0]);
  return (there.size === 1 && back.size === 1) || (there.size === 1 && there.has(false)) || (back.size === 1 && back.has(false));
}
const linkLocal = mac => { const hex = mac.replaceAll(':', ''), full = BigInt(`0x${hex.slice(0, 6)}fffe${hex.slice(6)}`) ^ (1n << 57n); return ip6Text((0xfe80n << 112n) | full, false); };

// ---- spanning tree
export function treeCase(seed) {
  const { upTo, pick, chance, shuffle } = tools(randomOf(seed)), id = `t${seed}`, count = 3 + upTo(4);
  const switches = Array.from({ length: count }, (_, n) => ({ name: `S${n + 1}`, mac: `aa:bb:cc:00:0${n + 1}:00`, priority: chance(.5) ? 32769 : pick([0, 4096, 8192, 24576, 28672, 61440]) + 1, ports: [] })), links = [];
  const join = (a, b) => links.push({ ends: [a, b].map(s => { const dev = `p${s.ports.length + 1}`; s.ports.push({ dev, cost: chance(.5) ? 4 : pick([1, 2, 3, 4, 8, 19, 100, 200]), priority: chance(.65) ? 128 : pick([0, 16, 64, 112, 144, 240]) }); return [s.name, dev]; }), trunk: chance(.4) });
  const order = shuffle(switches);
  for (let n = 1; n < count; n++) join(order[upTo(n)], order[n]);
  for (let n = 1 + upTo(count + 1); n > 0; n--) {
    // Another way round, a second cable beside one, or now and then a cable from a switch to itself.
    const old = pick(links).ends.map(end => switches.find(s => s.name === end[0])), [a, b] = chance(.35) ? old : shuffle(switches);
    if (chance(.06)) join(a, a); else join(a, b);
  }
  return { id, kind: 'tree', switches, links };
}
export function treeTopology(c) {
  const devices = {}, long = dev => `GigabitEthernet1/0/${dev.slice(1)}`;
  for (const s of c.switches) devices[s.name] = { kind: 'switch', at: [0, 0], ports: Math.max(...c.switches.map(o => o.ports.length)), config: [
    ...(s.priority === 32769 ? [] : [`spanning-tree vlan 1 priority ${s.priority - 1}`]),
    ...s.ports.flatMap(p => [`interface ${long(p.dev)}`, ...(c.links.some(link => link.trunk && link.ends.some(end => end[0] === s.name && end[1] === p.dev)) ? [' switchport mode trunk'] : []), ...(p.cost === 4 ? [] : [` spanning-tree cost ${p.cost}`]), ...(p.priority === 128 ? [] : [` spanning-tree port-priority ${p.priority}`])]),
  ].join('\n') };
  return { devices, links: c.links.map(link => link.ends.map(([name, dev]) => `${name} ${long(dev)}`).join(' - ')) };
}
export function simulateTree(c) {
  const { net: n, wrong } = openNet(treeTopology(c)), switches = {};
  if (wrong.length) throw new Error(`${c.id}: ${wrong.join('; ')}`);
  for (const s of c.switches) {
    const view = n.view.stp.get(s.name).find(v => v.vlan === 1);
    switches[s.name] = { root: `${view.root.priority.toString(16).padStart(4, '0')}.${view.root.mac}`, cost: view.root.cost, ports: Object.fromEntries(view.ports.map(p => [devName(p.port.name), p.role]).sort(byText)) };
  }
  return { switches };
}

// ---- the comparison
// A known difference, not an error of the practice network. A router reaches a shared segment N equally cheaply by its own interface and
// round through another router that is also on N. FRR then goes to N's routers only directly (ospf_nexthop_calculation in ospf_spf.c
// returns once it has a next hop on N itself), the practice network also takes the way round; RFC 2328 16.1.1 speaks only of ways that
// all have, or all lack, a router in between. Both ways cost the same. Checked here with the costs of the case.
function nearOnly(c, r, mine, theirs, six) {
  if (!mine || !theirs || theirs[1] !== 'O' || mine[4].length <= theirs[4].length || JSON.stringify(mine.slice(0, 4)) !== JSON.stringify(theirs.slice(0, 4)) || theirs[4].some(hop => !mine[4].includes(hop))) return false;
  const cut = (o, i) => c.cables.some(cable => cable.cut && cable.ends.some(end => end[0] === o.name && end[1] === i.dev));
  const all = c.routers.flatMap(o => o.ifaces.filter(i => i.segment && i.ospf && !i.passive && !cut(o, i)).map(i => ({ o, i })));
  const segmentOf = hop => all.find(({ o, i }) => (six ? linkLocal(c.cables.flatMap(cable => cable.ends).find(end => end[0] === o.name && end[1] === i.dev)[2]) : i.ip.split('/')[0]) === hop)?.i.segment;
  const far = new Map([[r, 0]]);
  for (let round = 0; round < c.routers.length; round++) for (const a of all) for (const b of all) if (a.o !== b.o && a.i.segment === b.i.segment && a.i.dead === b.i.dead && a.i.point === b.i.point && far.has(a.o)) far.set(b.o, Math.min(far.get(b.o) ?? Infinity, far.get(a.o) + a.i.cost));
  const missing = mine[4].filter(hop => !theirs[4].includes(hop)).map(segmentOf);
  return [...new Set(theirs[4].map(segmentOf))].some(n => { const own = all.find(({ o, i }) => o === r && i.segment === n); return own && !own.i.point && !missing.includes(n) && all.some(({ o, i }) => o !== r && i.segment === n && far.get(o) + i.cost === own.i.cost); });
}
// The other: an IOS router with `default-information originate always` takes no default route from others (net.ts), FRR does.
const ownDefault = (r, mine, theirs) => r.originate && !mine && theirs?.[1] === 'O' && /^(0\.0\.0\.0|::)\/0$/.test(theirs[0]);
// What differs, as lines to read; what could not be compared (open), and routes with the known differences above.
export function differences(c, real) {
  const out = [], open = [], known = [], same = (where, sim, got) => { if (JSON.stringify(sim) !== JSON.stringify(got)) out.push(`${where}\n    real     ${JSON.stringify(got)}\n    practice ${JSON.stringify(sim)}`); };
  if (c.kind === 'tree') { const sim = simulateTree(c); for (const s of c.switches) same(s.name, sim.switches[s.name], real.switches[s.name]); return { out, open, known, count: { switches: c.switches.length } }; }
  const sim = simulateRouting(c), count = { routes: 0, neighbors: 0, elections: 0, pings: 0 };
  const other = c.six && sixOf(c, real);
  for (const r of c.routers) for (const six of c.six ? [false, true] : [false]) {
    const mine = six ? sim.routers[r.name].six : sim.routers[r.name], theirs = six ? other[r.name] : real.routers[r.name], at = `${r.name}${six ? ' IPv6' : ''}`;
    const table = list => new Map(list.map(e => [e[0], e]));
    const a = table(mine.routes), b = table(theirs.routes);
    for (const prefix of new Set([...a.keys(), ...b.keys()])) { count.routes++; if (nearOnly(c, r, a.get(prefix), b.get(prefix), six) || ownDefault(r, a.get(prefix), b.get(prefix))) known.push(`${at} route ${prefix}`); else same(`${at} route ${prefix}`, a.get(prefix) ?? null, b.get(prefix) ?? null); }
    count.neighbors += theirs.neighbors.length; same(`${at} neighbours`, mine.neighbors, theirs.neighbors);
    for (const name of new Set([...Object.keys(mine.elected), ...Object.keys(theirs.elected)])) { count.elections++; same(`${at} DR/BDR on ${name}`, mine.elected[name] ?? null, theirs.elected[name]?.slice(0, 2) ?? null); }
  }
  for (const [n, [from, to, ok]] of real.pings.entries()) { if (!certain(c, real, from, to)) { open.push(`ping ${from} ${to}`); continue; } count.pings++; same(`ping ${from} ${to}`, sim.pings[n][2], ok); if (c.six) same(`IPv6 ping ${from} ${to}`, sim.pings6[n][2], ok); }
  return { out, open, known, count };
}
