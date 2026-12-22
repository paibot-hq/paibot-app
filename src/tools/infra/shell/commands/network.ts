// The network commands: looking at and changing addresses and routes (ip), what is open (ss), and whether a host can be reached
// (ping, traceroute, tracepath). Names are in ./net-dns.ts, settings (nmcli, netplan, ifup) in ./net-config.ts, curl, wget, nc
// and nmap in ./net-web.ts.
import { Killed, programs, type Ctx } from '../shell.ts';
import { IP_ADDR_USAGE, IP_LINK_USAGE, IP_ROUTE_USAGE, IP_USAGE, PING_USAGE, PROTOCOLS, SERVICES, SS_USAGE, TRACEPATH_USAGE, TRACEROUTE_USAGE } from './net-text.ts';
import { inNetwork, isIp, listening, lookup, net, reach, route, verdict, type Link, type Route } from '../state.ts';
import { prepare } from '../world.ts';
import { addAddress, arp, broadcastOf, cannot, canonical, delay, dummyLink, flush, hopsTo, isHere, isPrefix, linkLocal, linkOf, managerOf, nameTrouble, neighbours, networkOf, removeAddress, reverse, root, routeOrder, say, secondary, serviceName, servicePort, setLink, sourceFor } from './net-lib.ts';
import './net-dns.ts';
import './net-config.ts';
import './net-web.ts';

// ip
const match = (word: string, ...names: string[]) => names.find(name => word !== '' && name.startsWith(word));
const DENIED = 'RTNETLINK answers: Operation not permitted\n';
interface View { brief: boolean; four: boolean; six: boolean; stats: number; color: boolean; one: boolean }
export const indexOf = (ctx: Ctx, link: Link) => net(ctx.m).links.indexOf(link) + 1;
const need = (ctx: Ctx, name: string): Link => { const link = linkOf(ctx.m, name); if (!link) throw say(`Cannot find device "${name}"\n`); return link; };
const operator = (ctx: Ctx) => { if (!root(ctx)) throw say(DENIED, 2); };

function flags(link: Link) {
  const kind = link.type === 'loopback' ? 'LOOPBACK' : link.type === 'dummy' ? 'BROADCAST,NOARP' : 'BROADCAST,MULTICAST';
  return `<${link.type !== 'loopback' && link.up && link.type === 'bridge' && !link.carrier ? 'NO-CARRIER,' : ''}${kind}${link.up ? link.type === 'bridge' && !link.carrier ? ',UP' : ',UP,LOWER_UP' : ''}>`;
}
const state = (link: Link) => link.type === 'loopback' || link.type === 'dummy' ? link.up ? 'UNKNOWN' : 'DOWN' : link.up && (link.type !== 'bridge' || link.carrier) ? 'UP' : 'DOWN';
const paint = (view: View, code: number, text: string) => view.color ? `\x1b[${code}m${text}\x1b[0m` : text;
const left = (ctx: Ctx, since: number) => { const life = 86400 - Math.floor((ctx.m.now() - since) / 1000) % 43200; return `valid_lft ${life}sec preferred_lft ${life}sec`; };

function showLinks(ctx: Ctx, view: View, args: string[], addresses: boolean): number {
  let only: Link | undefined, up = false, kind = '', scope = '', to = '';
  for (let i = 0; i < args.length; i++) {
    if (args[i] === 'dev') continue;
    if (args[i] === 'up') { up = true; continue; }
    if (args[i] === 'type' || args[i] === 'scope' || args[i] === 'to') { const value = args[++i] ?? ''; if (args[i - 1] === 'type') kind = value; else if (args[i - 1] === 'scope') scope = value; else to = value; continue; }
    if (['permanent', 'dynamic', 'primary', 'secondary'].includes(args[i])) { scope ||= args[i]; continue; }
    only = linkOf(ctx.m, args[i]);
    if (!only) throw say(`Device "${args[i]}" does not exist.\n`);
  }
  for (const link of net(ctx.m).links) {
    if ((only && link !== only) || (up && !link.up) || (kind && kind !== link.type)) continue;
    const list = link.addresses.filter(a => (scope === '' || scope === (link.type === 'loopback' ? 'host' : 'global') || (scope === 'dynamic' && a.dynamic) || (scope === 'permanent' && !a.dynamic) || (scope === 'primary' && !secondary(link, a)) || (scope === 'secondary' && secondary(link, a))) && (!to || inNetwork(a.ip, to)));
    const local = link.up && link.type === 'loopback' ? ['::1/128'] : link.up && link.type !== 'bridge' && !link.bare ? [`${linkLocal(link.mac)}/64`] : [];
    if (addresses && ((view.six && !local.length) || ((scope || to) && !list.length))) continue;
    if (view.brief) {
      const shown = addresses ? [...(view.six ? [] : list.map(a => `${a.ip}/${a.prefix} ${a.metric !== undefined ? `metric ${a.metric} ` : ''}`)), ...(view.four ? [] : local.map(a => `${a} `))].join('') : `${link.mac} ${flags(link)} `;
      const tone = state(link) === 'DOWN' ? 31 : 32;
      ctx.out(`${paint(view, 36, link.name.padEnd(16))} ${link.type === 'loopback' ? state(link).padEnd(14) : paint(view, tone, state(link).padEnd(14))} ${shown}\n`);
      continue;
    }
    const lines: string[] = [];
    const qdisc = link.type === 'loopback' || link.type === 'bridge' || link.type === 'dummy' ? 'noqueue' : link.type === 'wifi' ? 'noqueue' : ctx.m.distro === 'ubuntu' ? 'fq_codel' : 'fq_codel';
    const head = `${indexOf(ctx, link)}: ${paint(view, 36, `${link.name}: `)}${flags(link)} mtu ${link.mtu} qdisc ${link.up || (link.type !== 'bridge' && link.type !== 'dummy') ? qdisc : 'noop'} state ${link.type === 'loopback' ? state(link) : paint(view, state(link) === 'DOWN' ? 31 : 32, `${state(link)} `).replace(/ (\x1b\[0m)?$/, '$1')} ${addresses ? '' : 'mode DEFAULT '}group default qlen 1000`;
    if (!addresses || !view.one) lines.push(head);
    if (!addresses || (!view.four && !view.six && !view.one)) lines.push(`    link/${link.type === 'loopback' ? 'loopback' : 'ether'} ${paint(view, 33, link.mac)} brd ${paint(view, 33, link.type === 'loopback' ? '00:00:00:00:00:00' : 'ff:ff:ff:ff:ff:ff')}`);
    if (addresses) {
      const label = view.one ? `${indexOf(ctx, link)}: ${link.name}    ` : '    ', join = view.one ? '\\' : '\n';
      if (!view.six) for (const a of list) lines.push(`${label}inet ${paint(view, 35, a.ip)}/${a.prefix} ${a.metric !== undefined ? `metric ${a.metric} ` : ''}${a.brd ? `brd ${paint(view, 35, broadcastOf(a.ip, a.prefix))} ` : ''}scope ${link.type === 'loopback' ? 'host' : 'global'} ${secondary(link, a) ? 'secondary ' : ''}${a.dynamic ? 'dynamic ' : ''}${a.noprefixroute ? 'noprefixroute ' : ''}${link.name}${join}       ${a.dynamic ? left(ctx, a.since ?? ctx.m.bootedAt) : 'valid_lft forever preferred_lft forever'}`);
      if (!view.four && !scope) for (const a of local) lines.push(`${label}inet6 ${paint(view, 34, a.split('/')[0])}/${a.split('/')[1]} scope ${link.type === 'loopback' ? 'host noprefixroute ' : managerOf(ctx.m, link.name) === 'NetworkManager' ? 'link noprefixroute ' : 'link '}${join}       valid_lft forever preferred_lft forever`);
    }
    if (view.stats) {
      const [bytes, packets] = link.type === 'loopback' ? [18240, 192] : [4821934 + Math.floor((ctx.m.now() - ctx.m.bootedAt) / 40), 6120 + Math.floor((ctx.m.now() - ctx.m.bootedAt) / 40_000)];
      const row = (values: number[]) => `    ${String(values[0]).padStart(10)} ${String(values[1]).padStart(7)} ${String(values[2]).padStart(6)} ${String(values[3]).padStart(7)} ${String(values[4]).padStart(7)} ${String(values[5]).padStart(7)} `;
      lines.push('    RX:  bytes packets errors dropped  missed   mcast           ', row([bytes, packets, 0, 0, 0, 0]), '    TX:  bytes packets errors dropped carrier collsns           ', row([Math.floor(bytes / (link.type === 'loopback' ? 1 : 6)), Math.floor(packets / (link.type === 'loopback' ? 1 : 1.6)), 0, 0, 0, 0]));
    }
    ctx.out(lines.map(line => `${view.one && !addresses ? line.replace(/^ {4}/, '\\    ') : line}${view.one && !addresses && line === head ? '' : '\n'}`).join(''));
  }
  return 0;
}

function changeAddress(ctx: Ctx, verb: string, args: string[]): number {
  let dev = '', cidr = '', brd = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === 'dev') dev = args[++i] ?? '';
    else if (args[i] === 'brd' || args[i] === 'broadcast') { brd = true; i++; }
    else if (['label', 'scope', 'metric', 'valid_lft', 'preferred_lft'].includes(args[i])) i++;
    else if (args[i] === 'local') continue;
    else if (cidr) throw say(`Error: either "local" is duplicate, or "${args[i]}" is a garbage.\n`, 255);
    else { cidr = args[i]; if (cidr.includes(':')) throw cannot(ctx, cidr); if (!isPrefix(cidr)) throw say(`Error: any valid prefix is expected rather than "${cidr}".\n`); }
  }
  if (!dev) throw say('Not enough information: "dev" argument is required.\n');
  if (verb === 'flush') {
    const link = linkOf(ctx.m, dev);
    if (!link) throw say(`Device "${dev}" does not exist.\n`);
    operator(ctx); flush(ctx.m, link); link.bare = true; return 0;
  }
  const link = need(ctx, dev), [ip, bits] = cidr.split('/'), prefix = Number(bits ?? 32);
  if (!cidr) return 0;
  if (verb === 'del') {
    const found = link.addresses.find(a => a.ip === ip && (bits === undefined || a.prefix === prefix));
    if (bits === undefined) ctx.err(`Warning: Executing wildcard deletion to stay compatible with old scripts.\n         Explicitly specify the prefix length (${ip}/32) to avoid this warning.\n         This special behaviour is likely to disappear in further releases,\n         fix your scripts!\n`);
    operator(ctx);
    if (!found) throw say('Error: ipv4: Address not found.\n', 2);
    removeAddress(ctx.m, link, found);
    return 0;
  }
  operator(ctx);
  if (link.addresses.some(a => a.ip === ip && a.prefix === prefix)) { if (verb === 'replace' || verb === 'change') return 0; throw say('Error: ipv4: Address already assigned.\n', 2); }
  addAddress(ctx.m, link, { ip, prefix, ...(brd && { brd: true }) });
  return 0;
}

function changeLink(ctx: Ctx, verb: string, args: string[]): number {
  if (verb === 'add') {
    const name = args[0] === 'name' ? args[1] : args[0], kind = args[args.indexOf('type') + 1];
    if (!args.includes('type') || !name) throw say('Not enough information: "type" argument is required\n', 255);
    operator(ctx);
    if (linkOf(ctx.m, name)) throw say('RTNETLINK answers: File exists\n', 2);
    if (kind === 'dummy') { net(ctx.m).links.push(dummyLink(ctx.m, name)); return 0; }
    if (kind !== 'bridge') throw cannot(ctx, `type ${kind}`);
    net(ctx.m).links.push({ name, mac: `52:54:00:${[1, 2, 3].map(() => Math.floor(ctx.m.world.random() * 256).toString(16).padStart(2, '0')).join(':')}`, type: 'bridge', up: false, addresses: [], mtu: 1500 });
    return 0;
  }
  const words = args.filter(word => word !== 'dev');
  if (verb === 'del') {
    const link = need(ctx, words[0] ?? '');
    operator(ctx);
    if (link.type !== 'bridge' && link.type !== 'dummy') throw say('RTNETLINK answers: Operation not supported\n', 2);
    flush(ctx.m, link); net(ctx.m).links = net(ctx.m).links.filter(other => other !== link);
    return 0;
  }
  let link: Link | undefined, up: boolean | null = null, mtu = 0, renamed = '', mac = '', name = '';
  for (let i = 0; i < args.length; i++) {
    const word = args[i];
    if (word === 'up') up = true; else if (word === 'down') up = false;
    else if (word === 'mtu') { mtu = Number(args[++i]); if (!Number.isInteger(mtu) || mtu <= 0) throw say(`Error: argument "${args[i]}" is wrong: Invalid "mtu" value\n\n`, 255); }
    else if (word === 'name') renamed = args[++i] ?? '';
    else if (word === 'address') mac = args[++i] ?? '';
    else if (['promisc', 'arp', 'multicast', 'txqueuelen', 'qlen', 'alias', 'master'].includes(word)) i++;
    else if (word === 'nomaster') continue;
    else if (word === 'dev') name = args[++i] ?? '';
    else if (name) throw say(`Error: either "dev" is duplicate, or "${word}" is a garbage.\n`, 255);
    else name = word;
  }
  if (!name) throw say('Not enough information: "dev" argument is required.\n', 255);
  link = need(ctx, name);
  operator(ctx);
  if (renamed) { if (link.up) throw say('RTNETLINK answers: Device or resource busy\n', 2); link.name = renamed; }
  if (mac) { if (link.up && link.type === 'ethernet') { /* A card may change it while up. */ } link.mac = mac.toLowerCase(); }
  if (mtu) { if (link.type !== 'loopback' && mtu > 9000) throw say('Error: mtu greater than device maximum.\n', 2); if (mtu < 68) throw say('Error: mtu less than device minimum.\n', 2); link.mtu = mtu; }
  if (up !== null) setLink(ctx.m, link, up);
  return 0;
}

const routeLine = (r: Route, dev = true) => `${r.to.replace(/\/32$/, '')} ${r.via ? `via ${r.via} ` : ''}${dev ? `dev ${r.dev} ` : ''}${r.proto && r.proto !== 'boot' ? `proto ${r.proto} ` : ''}${!r.via ? 'scope link ' : ''}${r.src ? `src ${r.src} ` : ''}${r.metric !== undefined ? `metric ${r.metric} ` : ''}${r.onlink ? 'onlink ' : ''}\n`;
function ipRoute(ctx: Ctx, view: View, args: string[]): number {
  const { m } = ctx, state = net(m);
  const verb = args.length ? match(args[0], 'list', 'show', 'ls', 'get', 'add', 'delete', 'change', 'replace', 'append', 'prepend', 'flush', 'help', 'save') : 'show';
  if (!verb) throw say(`Command "${args[0]}" is unknown, try "ip route help".\n`, 255);
  const rest = args.slice(1);
  if (verb === 'help') { ctx.err(IP_ROUTE_USAGE); return 255; }
  if (verb === 'get') {
    if (!rest.length) throw say('need at least a destination address\n');
    const target = rest[0] === 'to' ? rest[1] : rest[0];
    if (!isIp(target.split('/')[0])) throw say(`Error: any valid prefix is expected rather than "${target}".\n`);
    const ip = target.split('/')[0], way = route(m, ip), uid = ctx.sh.cred.uid === 0 ? '' : `uid ${ctx.sh.cred.uid} `;
    if (isHere(m, ip)) { ctx.out(`local ${ip} dev lo src ${ip} ${uid}\n    cache <local> \n`); return 0; }
    if (!way) throw say('RTNETLINK answers: Network is unreachable\n', 2);
    ctx.out(`${ip} ${way.via ? `via ${way.via} ` : ''}dev ${way.dev} src ${sourceFor(m, ip)} ${uid}\n    cache \n`);
    return 0;
  }
  if (verb === 'list' || verb === 'show' || verb === 'ls' || verb === 'save') {
    if (view.six) { for (const link of state.links) if (link.up && link.type !== 'loopback' && link.type !== 'bridge') ctx.out(`fe80::/64 dev ${link.name} proto kernel metric ${managerOf(m, link.name) === 'NetworkManager' ? 1024 : 256} pref medium\n`); return 0; }
    const field = (name: string) => rest.includes(name) ? rest[rest.indexOf(name) + 1] : undefined;
    const dev = field('dev'), proto = field('proto'), table = field('table'), exact = rest.find((word, i) => (word === 'default' || isPrefix(word)) && !['via', 'src', 'to', 'match', 'root'].includes(rest[i - 1] ?? ''));
    const covers = field('match');
    if (dev && !linkOf(m, dev)) throw say(`Cannot find device "${dev}"\n`);
    if (table === 'local') { ctx.out(state.links.filter(link => link.up).flatMap(link => link.addresses.flatMap(a => [...(link.type === 'loopback' ? [`local ${networkOf(a.ip, a.prefix)}/${a.prefix} dev lo proto kernel scope host src ${a.ip} \n`] : []), `local ${a.ip} dev ${link.name} proto kernel scope host src ${a.ip} \n`, `broadcast ${broadcastOf(a.ip, a.prefix)} dev ${link.name} proto kernel scope link src ${a.ip} \n`])).join('')); return 0; }
    const list = state.routes.filter(r => (!dev || r.dev === dev) && (!proto || r.proto === proto) && (!exact || r.to === (exact === '0.0.0.0/0' ? 'default' : exact)) && (!covers || r.to === 'default' || inNetwork(covers.split('/')[0], r.to)));
    ctx.out([...list].sort(routeOrder).map(r => { const line = routeLine(r, !dev); return view.color ? line.replace(/\d+\.\d+\.\d+\.\d+/g, '\x1b[35m$&\x1b[0m').replace(/(dev )(\S+)/, '$1\x1b[36m$2\x1b[0m') : line; }).join(''));
    return 0;
  }
  if (verb === 'flush') { operator(ctx); if (!rest.length) throw say('"ip route flush" requires arguments.\n'); const dev = rest[rest.indexOf('dev') + 1]; state.routes = state.routes.filter(r => rest.includes('dev') ? r.dev !== dev : rest[0] === 'cache' || (rest[0] !== 'all' && rest[0] !== 'table' && r.to !== rest[0])); return 0; }
  if (!rest.length) { ctx.err(IP_ROUTE_USAGE); return 255; }
  const next: Route = { to: '', dev: '' };
  for (let i = 0; i < rest.length; i++) {
    const word = rest[i];
    if (word === 'via') { next.via = rest[++i]; if (!isIp(next.via ?? '')) throw say(`Error: inet address is expected rather than "${next.via ?? ''}".\n`); }
    else if (word === 'dev') { next.dev = rest[++i] ?? ''; need(ctx, next.dev); }
    else if (word === 'metric' || word === 'preference') next.metric = Number(rest[++i]);
    else if (word === 'src') next.src = rest[++i];
    else if (word === 'proto') next.proto = rest[++i];
    else if (word === 'onlink') next.onlink = true;
    else if (word === 'scope' || word === 'table' || word === 'mtu') i++;
    else if (word === 'to') continue;
    else if (next.to) throw say(`Error: either "to" is duplicate, or "${word}" is a garbage.\n`, 255);
    else {
      if (word !== 'default' && !isPrefix(word)) throw say(`Error: any valid prefix is expected rather than "${word}".\n`);
      next.to = word === '0.0.0.0/0' || word === '0/0' ? 'default' : word.endsWith('/32') || word === 'default' || word.includes('/') ? word : `${word}/32`;
    }
  }
  operator(ctx);
  const [base, bits] = next.to.split('/');
  if (verb === 'delete') {
    const found = [...state.routes].sort(routeOrder).find(r => r.to === next.to && (!next.via || r.via === next.via) && (!next.dev || r.dev === next.dev) && (next.metric === undefined || r.metric === next.metric));
    if (!found) throw say('RTNETLINK answers: No such process\n', 2);
    state.routes = state.routes.filter(r => r !== found);
    return 0;
  }
  if (next.to !== 'default' && networkOf(base, Number(bits)) !== base) throw say('Error: Invalid prefix for given prefix length.\n', 2);
  if (next.via) {
    const near = state.links.find(link => link.up && (!next.dev || link.name === next.dev) && link.addresses.some(a => inNetwork(next.via!, `${a.ip}/${a.prefix}`)));
    if (!near && !next.onlink) throw say(state.links.some(link => link.name === next.dev && !link.up) ? 'Error: Device for nexthop is not up.\n' : 'Error: Nexthop has invalid gateway.\n', 2);
    next.dev ||= near?.name ?? '';
  }
  if (!next.dev) throw say('RTNETLINK answers: No such device\n', 2);
  if (!linkOf(m, next.dev)!.up) throw say('Error: Device for nexthop is not up.\n', 2);
  const same = state.routes.find(r => r.to === next.to && (r.metric ?? 0) === (next.metric ?? 0));
  if (same && verb === 'add') throw say('RTNETLINK answers: File exists\n', 2);
  if (!same && verb === 'change') throw say('RTNETLINK answers: No such file or directory\n', 2);
  state.routes = [...state.routes.filter(r => r !== same || verb === 'append'), next];
  return 0;
}

function neigh(ctx: Ctx, args: string[]): number {
  const { m } = ctx, table = neighbours(m);
  const verb = args.length ? match(args[0], 'show', 'list', 'lst', 'add', 'delete', 'replace', 'change', 'flush', 'get', 'help') : 'show';
  if (!verb) throw say(`Command "${args[0]}" is unknown, try "ip neighbour help".\n`, 255);
  const rest = args.slice(1), field = (name: string) => rest.includes(name) ? rest[rest.indexOf(name) + 1] : undefined;
  const dev = field('dev'), ip = rest.find(word => isIp(word));
  if (dev && !linkOf(m, dev)) throw say(`Cannot find device "${dev}"\n`);
  if (verb === 'show' || verb === 'list' || verb === 'lst' || verb === 'get') {
    for (const entry of table.list) {
      if ((dev && entry.dev !== dev) || (ip && entry.ip !== ip) || !linkOf(m, entry.dev)?.up) continue;
      const age = m.now() - entry.at;
      ctx.out(`${entry.ip} ${dev ? '' : `dev ${entry.dev} `}${entry.mac ? `lladdr ${entry.mac} ` : ''}${entry.fixed ? 'PERMANENT' : !entry.mac ? 'FAILED' : age < 30_000 ? 'REACHABLE' : 'STALE'} \n`);
    }
    return 0;
  }
  operator(ctx);
  if (verb === 'flush') { if (!rest.length) throw say('Flush requires arguments.\n', 255); table.list = table.list.filter(entry => entry.fixed || (dev !== undefined && entry.dev !== dev) || (ip !== undefined && entry.ip !== ip)); return 0; }
  if (!ip || !dev) throw say('Device and destination are required arguments.\n', 255);
  const old = table.list.find(entry => entry.ip === ip && entry.dev === dev);
  if (verb === 'delete') { if (!old) throw say('RTNETLINK answers: No such file or directory\n', 2); table.list = table.list.filter(entry => entry !== old); return 0; }
  if (old && verb === 'add') throw say('RTNETLINK answers: File exists\n', 2);
  table.list = [{ ip, dev, mac: field('lladdr'), at: m.now(), fixed: true }, ...table.list.filter(entry => entry !== old)];
  return 0;
}

const OBJECTS = ['address', 'addrlabel', 'link', 'neighbor', 'neighbour', 'route', 'rule', 'maddress', 'netns', 'tunnel', 'help', 'monitor'];
programs({
  ip(ctx, args) {
    const view: View = { brief: false, four: false, six: false, stats: 0, color: false, one: false };
    while (args[0]?.startsWith('-')) {
      const word = args.shift()!, option = word.replace(/^--?/, '');
      if (option === '4') view.four = true; else if (option === '6') view.six = true;
      else if (option === 'V' || option === 'Version') { ctx.out(ctx.m.distro === 'ubuntu' ? 'ip utility, iproute2-6.1.0, libbpf 1.3.0\n' : 'ip utility, iproute2-6.11.0, libbpf 1.5.0\n'); return 0; }
      else if (option === 'h' || option === 'help') { ctx.err(IP_USAGE); return 255; }
      else if (/^c(o(l(o(r)?)?)?)?(=.*)?$/.test(option)) view.color = !option.endsWith('=never') && (ctx.outTty || !option.endsWith('=auto'));
      else if (option === 'f' || option === 'family') { const family = args.shift(); if (family === 'inet') view.four = true; else if (family === 'inet6') view.six = true; }
      else if (match(option, 'statistics')) view.stats++;
      else if (/^br(i(e(f)?)?)?$/.test(option)) view.brief = true;
      else if (match(option, 'oneline')) view.one = true;
      else if (match(option, 'details', 'json', 'pretty', 'resolve', 'netns', 'batch', 'human-readable', 'timestamp')) throw cannot(ctx, word);
      else throw say(`Option "${word}" is unknown, try "ip -help".\n`, 255);
    }
    if (!args.length) { ctx.err(IP_USAGE); return 255; }
    const object = match(args[0], ...OBJECTS), rest = args.slice(1);
    if (!object) throw say(`Object "${args[0]}" is unknown, try "ip help".\n`);
    if (object === 'help') { ctx.err(IP_USAGE); return 255; }
    if (object === 'route') return ipRoute(ctx, view, rest);
    if (object === 'neighbor' || object === 'neighbour') return neigh(ctx, rest);
    if (object === 'rule') { ctx.out('0:\tfrom all lookup local\n32766:\tfrom all lookup main\n32767:\tfrom all lookup default\n'); return 0; }
    if (object !== 'address' && object !== 'link') throw cannot(ctx, object);
    const addresses = object === 'address';
    const verb = rest.length ? match(rest[0], ...(addresses ? ['add', 'change', 'replace', 'delete', 'show', 'list', 'lst', 'flush', 'help'] : ['add', 'delete', 'set', 'show', 'list', 'lst', 'help'])) : 'show';
    if (!verb) throw say(`Command "${rest[0]}" is unknown, try "ip ${object} help".\n`, 255);
    if (verb === 'help') { ctx.err(addresses ? IP_ADDR_USAGE : IP_LINK_USAGE); return 255; }
    if (verb === 'show' || verb === 'list' || verb === 'lst') return showLinks(ctx, view, rest.slice(1), addresses);
    return addresses ? changeAddress(ctx, verb === 'delete' ? 'del' : verb, rest.slice(1)) : changeLink(ctx, verb === 'delete' ? 'del' : verb, rest.slice(1));
  },

  // hostname, with the addresses (-I) and the full name (-f).
  hostname(ctx, args) {
    const { m } = ctx, option = args[0] ?? '';
    const all = net(m).links.filter(link => link.up && link.type !== 'loopback').flatMap(link => link.addresses.map(a => a.ip));
    if (option === '-I' || option === '--all-ip-addresses') { ctx.out(`${all.join(' ')} \n`); return 0; }
    if (option === '') { ctx.out(`${m.hostname}\n`); return 0; }
    if (option === '-s' || option === '--short') { ctx.out(`${m.hostname.split('.')[0]}\n`); return 0; }
    if (option === '-f' || option === '--fqdn' || option === '--long') { ctx.out(`${canonical(m, m.hostname)}\n`); return 0; }
    if (option === '-d' || option === '--domain') { const full = canonical(m, m.hostname); if (full.includes('.')) ctx.out(`${full.slice(full.indexOf('.') + 1)}\n`); return 0; }
    if (option === '-i' || option === '--ip-address') { const ip = lookup(m, m.hostname); if (!ip) return ctx.fail('Name or service not known'); ctx.out(`${ip}\n`); return 0; }
    if (option.startsWith('-')) throw cannot(ctx, option);
    if (!root(ctx)) return ctx.fail('you must be root to change the host name');
    if (!/^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$/.test(option)) return ctx.fail('the specified hostname is invalid');
    m.hostname = option;
    return 0;
  },
});

// ping
const three = (n: number) => n.toFixed(3);
async function ping(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx, option: Record<string, string> = {};
  let target = '';
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (!arg.startsWith('-') || arg === '-') { target = arg; continue; }
    for (let j = 1; j < arg.length; j++) {
      const c = arg[j];
      if ('ciWwstIQMpSlmTeF'.includes(c)) {
        const value = arg.slice(j + 1) || args[++i];
        if (value === undefined) throw say(`ping: option requires an argument -- '${c}'\n${PING_USAGE}`, 2);
        if ('cws'.includes(c) && !/^\d+$/.test(value)) throw say(`ping: invalid argument: '${value}'\n`);
        if ('iW'.includes(c) && !/^\d*\.?\d+$/.test(value)) throw say(`ping: ${c === 'i' ? 'bad timing interval' : 'bad linger time'}: ${value}\n`);
        if (c === 'c' && Number(value) < 1) throw say(`ping: invalid argument: '${value}': out of range: 1 <= value <= 9223372036854775807\n`);
        if ('IQMpSlmTeF'.includes(c) && c !== 'I') throw cannot(ctx, `-${c}`);
        option[c] = value; break;
      }
      if ('46nqvOADaU'.includes(c)) { option[c] = 'yes'; continue; }
      if (c === 'V') { ctx.out('ping from iputils 20240117\n'); return 0; }
      if (c === 'h') { ctx.err(PING_USAGE); return 2; }
      if ('bBdfHLrRC'.includes(c)) throw cannot(ctx, `-${c}`);
      throw say(`ping: invalid option -- '${c}'\n${PING_USAGE}`, 2);
    }
  }
  if (!target) throw say('ping: usage error: Destination address required\n');
  if (option['6'] || target === '::1' || /^[0-9a-f:]*:[0-9a-f:]*$/i.test(target)) {
    if (target !== '::1' && target !== 'localhost' && target !== 'ip6-localhost') throw isIp(target) || !lookup(m, target) ? say(`ping: ${target}: ${isIp(target) ? 'Address family for hostname not supported' : nameTrouble(m, target)}\n`, 2) : say(`ping: ${target}: No address associated with hostname\n`, 2);
  }
  const six = Boolean(option['6']) || target === '::1';
  const ip = six ? '127.0.0.1' : lookup(m, target);
  if (!ip) throw say(`ping: ${target}: ${nameTrouble(m, target)}\n`, 2);
  const size = Number(option.s ?? 56), interval = Number(option.i ?? 1), most = option.c ? Number(option.c) : Infinity;
  const name = isIp(target) || six ? target : canonical(m, target), from = six ? target === '::1' ? '::1' : `${target} (::1)` : isIp(target) ? ip : option.n ? ip : `${reverse(m, ip) ?? ip} (${ip})`;
  if (!isHere(m, ip) && !route(m, ip)) throw say('ping: connect: Network is unreachable\n', 2);
  ctx.out(`PING ${six ? `${name} (::1)` : `${name} (${ip})`} ${size}${six ? ' data bytes' : `(${size + 28}) bytes of data.`}\n`);
  if (interval < 0.002 && !root(ctx)) throw say('ping: cannot flood, minimal interval for user must be >= 2 ms, use -i 0.002 (or higher)\n', 2);
  const began = m.now(), times: number[] = [];
  // Packets nobody has answered yet: the kernel gives up on a neighbour about 3 seconds after the first of them.
  let waiting: number[] = [], giveUp = 0, sent = 0, errors = 0, deepest = 0, last = began;
  const flushErrors = () => {
    const near = sourceFor(m, ip);
    for (const seq of waiting) { errors++; if (!option.q) ctx.out(`From ${near} icmp_seq=${seq} Destination Host Unreachable\n`); }
    deepest = Math.max(deepest, waiting.length); waiting = [];
  };
  const pause = async (ms: number) => {
    const until = m.now() + ms;
    while (waiting.length && giveUp <= until) { await ctx.sh.wait(Math.max(0, giveUp - m.now()) / 1000); flushErrors(); }
    await ctx.sh.wait(Math.max(0, until - m.now()) / 1000);
  };
  const limit = option.w ? began + Number(option.w) * 1000 : Infinity;
  try {
    // With nobody at the keyboard (tests), one without a count is ended after three, as with Ctrl+C.
    for (;;) {
      sent++; last = m.now();
      const found = reach(m, ip), link = arp(m, ip);
      const mtu = option.M === 'do' ? 1500 : Infinity;
      if (link === 'host') { if (!waiting.length) giveUp = m.now() + 3060; waiting.push(sent); }
      else if (link === 'net') ctx.out('ping: sendmsg: Network is unreachable\n');
      else if (found.ok && size + 28 <= mtu) {
        if (waiting.length) waiting = [];
        const time = delay(m, ip) + size / 50_000; times.push(time);
        if (!isHere(m, ip)) await ctx.sh.wait(time / 1000);
        const ttl = (found.machine || !found.outside ? 64 : 64 - (found.outside.hops ?? 1) + 1);
        const stampText = option.D ? `[${(m.now() / 1000).toFixed(6)}] ` : '';
        if (!option.q) ctx.out(`${stampText}${size + 8} bytes from ${from}: icmp_seq=${sent} ttl=${ttl} time=${time < 1 ? three(time) : time < 10 ? time.toFixed(2) : time < 100 ? time.toFixed(1) : time.toFixed(0)} ms\n`);
      } else if (option.O && !option.q) ctx.out(`no answer yet for icmp_seq=${sent}\n`);
      if (sent >= most) break;
      if (ctx.sh.host.instant && most === Infinity && limit === Infinity && sent === 3) { await pause(300); ctx.out('^C'); break; }
      if (m.now() + interval * 1000 > limit) { await pause(limit - m.now()); break; }
      await pause(last + interval * 1000 - m.now());
    }
    if (times.length < sent && most !== Infinity) await pause(Math.min(Number(option.W ?? 10) * 1000, waiting.length ? Math.max(0, giveUp - m.now()) + 1 : Infinity, limit - m.now()));
  } catch (error) { if (!(error instanceof Killed) || error.signal !== 2) throw error; ctx.out(ctx.sh.caret); }
  const lost = sent - times.length;
  ctx.out(`\n--- ${name} ping statistics ---\n${sent} packets transmitted, ${times.length} received, ${errors ? `+${errors} errors, ` : ''}${Number((lost / sent * 100).toFixed(4))}% packet loss, time ${Math.round(last - began)}ms\n`);
  if (times.length) {
    const mean = times.reduce((a, b) => a + b, 0) / times.length, dev = Math.sqrt(Math.max(0, times.reduce((a, b) => a + b * b, 0) / times.length - mean * mean));
    ctx.out(`rtt min/avg/max/mdev = ${three(Math.min(...times))}/${three(mean)}/${three(Math.max(...times))}/${three(dev)} ms\n`);
  } else ctx.out(deepest > 1 ? `pipe ${deepest}\n` : '\n');
  return times.length ? 0 : 1;
}

// traceroute, tracepath
interface Trace { ip: string; hops: (string | null)[]; refused?: boolean }
// The routers that answer on the way; null where nothing comes back.
function trace(ctx: Ctx, ip: string): Trace {
  const { m } = ctx;
  if (isHere(m, ip)) return { ip, hops: [ip] };
  const link = arp(m, ip), way = route(m, ip), found = reach(m, ip);
  if (link !== 'ok') return { ip, hops: [] };
  const hops: (string | null)[] = way?.via ? [...hopsTo(ip)] : [ip];
  if (way?.via && way.via !== '192.168.1.1') return { ip, hops: [null] };
  if (!found.ok) return { ip, hops: way?.via ? ['192.168.1.1', '203.0.113.1', '203.0.113.5', '203.0.113.9', null] : [null] };
  // The last host's firewall: firewalld says no, ufw stays silent.
  const word = found.machine ? verdict(found.machine, 33434, 'udp', sourceFor(m, ip)) : 'allow';
  return word === 'drop' ? { ip, hops: [...hops.slice(0, -1), null] } : { ip, hops, ...(word === 'reject' && { refused: true }) };
}
const label = (ctx: Ctx, ip: string, numeric: boolean) => numeric ? ip : `${reverse(ctx.m, ip) ?? ip} (${ip})`;
programs({
  ping,
  async traceroute(ctx, args) {
    let numeric = false, target = '', most = 30, probes = 3;
    for (let i = 0; i < args.length; i++) {
      const arg = args[i];
      if (arg === '-n') numeric = true;
      else if (/^-[mqwpfis]/.test(arg)) { const value = arg.slice(2) || args[++i]; if (arg[1] === 'm') most = Number(value); if (arg[1] === 'q') probes = Number(value); if ('pfis'.includes(arg[1]) && arg[1] !== 'p') throw cannot(ctx, arg); }
      else if (arg === '-I' || arg === '-T') { if (!root(ctx)) throw say('You do not have enough privileges to use this traceroute method.\nsocket: Operation not permitted\n'); }
      else if (arg === '-4' || arg === '-U') continue;
      else if (arg === '--help') { ctx.out(TRACEROUTE_USAGE); return 0; }
      else if (arg.startsWith('-')) throw cannot(ctx, arg);
      else target ||= arg;
    }
    if (!target) { ctx.out(TRACEROUTE_USAGE); return 0; }
    const ip = lookup(ctx.m, target);
    if (!ip) throw say(`${target}: ${nameTrouble(ctx.m, target)}\nCannot handle "host" cmdline arg \`${target}' on position 1 (argc ${args.indexOf(target) + 1})\n`, 2);
    if (!isHere(ctx.m, ip) && !route(ctx.m, ip)) throw say('connect: Network is unreachable\n');
    ctx.out(`traceroute to ${target} (${ip}), ${most} hops max, 60 byte packets\n`);
    const { hops, refused } = trace(ctx, ip), number = (n: number) => String(n).padStart(2);
    if (!hops.length) { await ctx.sh.wait(3.06); ctx.out(` 1  ${label(ctx, sourceFor(ctx.m, ip), numeric)}  ${Array.from({ length: probes }, () => `${three(3050 + ctx.m.world.random() * 20)} ms !H`).join('  ')}\n`); return 0; }
    for (let n = 1; n <= most; n++) {
      const hop = n <= hops.length ? hops[n - 1] : null;
      if (hop === null) { await ctx.sh.wait(5 / 16 * probes); ctx.out(`${number(n)}  ${Array(probes).fill('*').join(' ')}\n`); continue; }
      const base = isHere(ctx.m, hop) ? 0.03 : n * 1.8;
      ctx.out(`${number(n)}  ${label(ctx, hop, numeric)}  ${Array.from({ length: probes }, () => `${three(base * (0.8 + ctx.m.world.random() * 0.4))} ms${refused && hop === ip ? ' !X' : ''}`).join('  ')}\n`);
      if (hop === ip) break;
    }
    return 0;
  },
  async tracepath(ctx, args) {
    let numeric = false, both = false, target = '', most = 30;
    for (let i = 0; i < args.length; i++) {
      if (args[i] === '-n') numeric = true; else if (args[i] === '-b') both = true; else if (args[i] === '-4') continue;
      else if (args[i] === '-m') most = Number(args[++i]); else if (args[i] === '-p' || args[i] === '-l') i++;
      else if (args[i] === '-V') { ctx.out('tracepath from iputils 20240117\n'); return 0; }
      else if (args[i] === '-6') throw cannot(ctx, '-6');
      else if (args[i].startsWith('-')) throw say(`tracepath: invalid option -- '${args[i][1]}'\n${TRACEPATH_USAGE}`, 255);
      else target ||= args[i];
    }
    if (!target) throw say(TRACEPATH_USAGE, 255);
    const ip = lookup(ctx.m, target);
    if (!ip) throw say(`tracepath: ${target}: ${nameTrouble(ctx.m, target)}\n`);
    if (!isHere(ctx.m, ip) && !route(ctx.m, ip)) throw say('tracepath: Network is unreachable\n');
    const { hops, refused } = trace(ctx, ip), shown = (hop: string) => (numeric ? hop : both ? label(ctx, hop, false) : reverse(ctx.m, hop) ?? hop).padEnd(53);
    ctx.out(' 1?: [LOCALHOST]                      pmtu 1500\n');
    if (!hops.length) { await ctx.sh.wait(3.06); ctx.out(` 1:  ${shown(sourceFor(ctx.m, ip))} ${three(3060 + ctx.m.world.random() * 9)}ms !H\n     Resume: pmtu 1500 \n`); return 0; }
    for (let n = 1; n <= most; n++) {
      const hop = n <= hops.length ? hops[n - 1] : null;
      if (hop === null) { await ctx.sh.wait(1); ctx.out(`${String(n).padStart(2)}:  no reply\n`); continue; }
      const line = () => ctx.out(`${String(n).padStart(2)}:  ${shown(hop)} ${three((isHere(ctx.m, hop) ? 0.03 : n * 1.8) * (0.8 + ctx.m.world.random() * 0.4))}ms ${hop === ip ? refused ? '!H' : 'reached' : ''}\n`);
      line(); if (n === 1) line();
      if (hop === ip) { ctx.out(refused ? '     Resume: pmtu 1500 \n' : `     Resume: pmtu 1500 hops ${n} back ${n} \n`); return 0; }
    }
    ctx.out('     Too many hops: pmtu 1500\n     Resume: pmtu 1500 \n');
    return 0;
  },
  ss,
});

// ss
interface Socket { netid: 'tcp' | 'udp'; state: string; recv: number; send: number; ip: string; port: number; peer: string; peerPort: number | null; who: string; own: boolean; six: boolean }
const BACKLOG: Record<string, number> = { nginx: 511, apache2: 511, httpd: 511, 'systemd-resolve': 4096, sshd: 128, nc: 1, ncat: 10, mysqld: 151, mariadbd: 80, postgres: 200 };
function sockets(ctx: Ctx): Socket[] {
  const { m } = ctx, list: Socket[] = [];
  const holders = (unit: { name: string; comm: string; pid?: number }, fd: number) => [...m.procs.values()].filter(p => p.pid === unit.pid || (unit.name !== '' && p.unit === unit.name && p.comm === unit.comm)).sort((a, b) => b.pid - a.pid).map(p => ({ text: `("${p.comm}",pid=${p.pid},fd=${fd})`, uid: p.uid }));
  const users = (found: { text: string; uid: number }[]) => { const mine = found.filter(entry => root(ctx) || entry.uid === ctx.sh.cred.uid); return { who: mine.length ? `users:(${mine.map(entry => entry.text).join(',')})` : '', own: mine.length > 0 }; };
  let fd = 14;
  for (const { proto, port, addr, unit } of listening(m)) {
    const resolved = unit.comm.startsWith('systemd-resolve');
    const by = users(holders(unit, resolved ? fd++ : unit.comm === 'nginx' ? 6 : unit.comm.startsWith('apache') || unit.comm === 'httpd' ? 4 : 3));
    const one = (ip: string, six: boolean) => list.push({ netid: proto, state: proto === 'tcp' ? 'LISTEN' : 'UNCONN', recv: 0, send: proto === 'tcp' ? (resolved || (unit.comm === 'sshd' && unit.name !== '' && m.distro === 'ubuntu') ? 4096 : BACKLOG[unit.comm] ?? 128) : 0, ip, port, peer: ip === '*' ? '*' : six ? '[::]' : '0.0.0.0', peerPort: null, six, ...by });
    if (addr === '*' || (!addr && (unit.comm === 'apache2' || unit.comm === 'httpd'))) { one('*', true); continue; }
    if (!addr) { one('0.0.0.0', false); if (unit.comm !== 'nc') one('[::]', true); } else one(addr === 'localhost' ? '127.0.0.1' : addr === '::' ? '[::]' : addr.includes('::') && !addr.startsWith('[') ? `[${addr}]` : addr, addr.includes('::'));
  }
  // The DHCP client's.
  for (const link of net(m).links) for (const a of link.addresses) if (a.dynamic && link.up) {
    const by = managerOf(m, link.name) === 'NetworkManager' ? 'NetworkManager' : 'systemd-networkd', client = [...m.procs.values()].filter(p => p.unit === `${by}.service`).map(p => ({ text: `("${p.comm}",pid=${p.pid},fd=${by === 'NetworkManager' ? 27 : 20})`, uid: p.uid }));
    list.push({ netid: 'udp', state: by === 'NetworkManager' ? 'ESTAB' : 'UNCONN', recv: 0, send: 0, ip: `${a.ip}%${link.name}`, port: 68, peer: by === 'NetworkManager' ? '192.168.1.1' : '0.0.0.0', peerPort: by === 'NetworkManager' ? 67 : null, six: false, ...users(client) });
  }
  // The login this shell came by.
  for (let at = ctx.sh.origin, here = ctx.sh.m; at; here = at.m, at = at.origin) {
    if (at.m === here) continue;
    const near = sourceFor(here, sourceFor(at.m, net(here).links.find(link => link.type !== 'loopback')?.addresses[0]?.ip ?? '127.0.0.1'));
    if (here === m) list.push({ netid: 'tcp', state: 'ESTAB', recv: 0, send: 0, ip: near, port: 22, peer: sourceFor(at.m, near), peerPort: 48522, six: false, ...users([...m.procs.values()].filter(p => p.comm.startsWith('sshd')).slice(-1).map(p => ({ text: `("${p.comm}",pid=${p.pid},fd=4)`, uid: 0 }))) });
    if (at.m === m) list.push({ netid: 'tcp', state: 'ESTAB', recv: 0, send: 0, ip: sourceFor(m, near), port: 48522, peer: near, peerPort: 22, six: false, ...users([...m.procs.values()].filter(p => p.comm === 'ssh').map(p => ({ text: `("ssh",pid=${p.pid},fd=3)`, uid: p.uid }))) });
  }
  return list;
}
const STATES: Record<string, string> = { established: 'ESTAB', listening: 'LISTEN', 'time-wait': 'TIME-WAIT', 'close-wait': 'CLOSE-WAIT', 'syn-sent': 'SYN-SENT', 'syn-recv': 'SYN-RECV', closed: 'UNCONN', 'fin-wait-1': 'FIN-WAIT-1', 'fin-wait-2': 'FIN-WAIT-2', 'last-ack': 'LAST-ACK', closing: 'CLOSING' };
function ss(ctx: Ctx, args: string[]): number {
  const on = new Set<string>(), words: string[] = [];
  const LONG: Record<string, string> = { numeric: 'n', all: 'a', listening: 'l', processes: 'p', summary: 's', ipv4: '4', ipv6: '6', tcp: 't', udp: 'u', unix: 'x', 'no-header': 'H', resolve: 'r', extended: 'e', options: 'o', help: 'h', version: 'V', oneline: 'O', info: 'i', memory: 'm' };
  for (const arg of args) {
    if (arg.startsWith('--')) { const c = LONG[arg.slice(2)]; if (!c) throw say(`ss: unrecognized option '${arg}'\n${SS_USAGE}`, 255); on.add(c); } else if (arg.startsWith('-') && arg.length > 1) for (const c of arg.slice(1)) on.add(c); else words.push(arg);
  }
  for (const c of on) if (!'nalpstuxr46HhVwOoe'.includes(c)) throw 'im0MSdbEZzKNADFTf'.includes(c) ? cannot(ctx, `-${c}`) : say(`ss: invalid option -- '${c}'\n${SS_USAGE}`, 255);
  if (on.has('h')) { ctx.out(SS_USAGE); return 0; }
  if (on.has('V')) { ctx.out(ctx.m.distro === 'ubuntu' ? 'ss utility, iproute2-6.1.0\n' : 'ss utility, iproute2-6.11.0\n'); return 0; }
  if (on.has('x')) throw cannot(ctx, '-x');
  const all = sockets(ctx);
  if (on.has('s')) {
    const count = (netid: string, six?: boolean) => all.filter(s => s.netid === netid && (six === undefined || s.six === six)).length, estab = all.filter(s => s.state === 'ESTAB' && s.netid === 'tcp').length;
    const row = (name: string, a: number, b: number, c: number) => `${name}\t  ${String(a).padEnd(10)}${String(b).padEnd(10)}${String(c).padEnd(9)}\n`;
    ctx.out(`Total: ${all.length + 86}\nTCP:   ${count('tcp')} (estab ${estab}, closed 0, orphaned 0, timewait 0)\n\nTransport Total     IP        IPv6\n${row('RAW', 0, 0, 0)}${row('UDP', count('udp'), count('udp', false), count('udp', true))}${row('TCP', count('tcp'), count('tcp', false), count('tcp', true))}${row('INET', all.length, all.filter(s => !s.six).length, all.filter(s => s.six).length)}${row('FRAG', 0, 0, 0)}\n`);
    return 0;
  }
  // The filter: "state X", then sport/dport/src/dst with = != or eq, joined by and/or.
  let state = '';
  let rest = words.join(' ').trim();
  const named = /^state\s+(\S+)\s*/.exec(rest);
  if (named) { state = named[1]; rest = rest.slice(named[0].length); if (state !== 'all' && state !== 'connected' && !STATES[state]) throw say(`ss: wrong state name: ${state}\n`, 255); }
  const terms = rest ? rest.replace(/[()]/g, ' ').split(/\s+(or|\|\|?|and|&&?)\s+/) : [];
  const test = (s: Socket): boolean => {
    let value: boolean | null = null;
    for (let i = 0; i < terms.length; i += 2) {
      const found = /^(sport|dport|src|dst)\s*(==?|eq|!=|ne|neq|>=?|<=?|ge|le|gt|lt)?\s*(\S+)$/.exec(terms[i].trim());
      if (!found) throw say(`Error: an inet prefix is expected rather than "${terms[i].trim()}".\nCannot parse dst/src address.\n`);
      const [, what, op = '=', text] = found;
      const [host, portText] = text.includes(':') ? [text.slice(0, text.lastIndexOf(':')), text.slice(text.lastIndexOf(':') + 1)] : /port$/.test(what) ? ['', text] : [text, ''];
      const port = portText && portText !== '*' ? servicePort(ctx.m, portText, s.netid) : null;
      if (portText && portText !== '*' && port === null) throw say(`Error: "${portText}" does not look like a port.\nCannot parse dst/src address.\n`);
      const own = what === 'sport' || what === 'src', here = own ? s.port : s.peerPort ?? 0;
      const same = (port === null || (/^(>|ge|gt)/.test(op) ? here > port || (/=|ge/.test(op) && here === port) : /^(<|le|lt)/.test(op) ? here < port || (/=|le/.test(op) && here === port) : here === port)) && (!host || host === '*' || host === '0.0.0.0' || inNetwork((own ? s.ip : s.peer).replace(/%.*/, ''), host));
      const one = /^(!=|ne|neq)$/.test(op) ? !same : same, join = terms[i - 1] ?? '';
      value = value === null ? one : /^(or|\|)/.test(join) ? value || one : value && one;
    }
    return value ?? true;
  };
  const kinds = ['t', 'u'].filter(c => on.has(c)).map(c => c === 't' ? 'tcp' : 'udp'), both = kinds.length !== 1;
  const shown = ['udp', 'tcp'].flatMap(netid => all.filter(s => s.netid === netid && (kinds.length === 0 || kinds.includes(netid)))).filter(s => {
    if ((on.has('4') && s.six && !on.has('6')) || (on.has('6') && !s.six)) return false;
    if (state ? !(state === 'all' || (state === 'connected' ? s.state === 'ESTAB' : s.state === STATES[state])) : !on.has('a') && (on.has('l') ? s.state === 'ESTAB' : s.state !== 'ESTAB')) return false;
    return test(s);
  }).sort((a, b) => a.netid !== b.netid ? 0 : Number(a.six) - Number(b.six));
  const port = (s: Socket, n: number | null) => n === null ? '*' : on.has('n') ? String(n) : serviceName(ctx.m, n, s.netid) ?? String(n);
  const rows = shown.map(s => [both ? s.netid : '', state && state !== 'all' && state !== 'connected' ? '' : s.state, String(s.recv), String(s.send), `${s.ip}:`, port(s, s.port), `${s.peer}:`, port(s, s.peerPort), on.has('p') ? s.who : '']);
  const HEAD = ['Netid', 'State', 'Recv-Q', 'Send-Q', 'Local Address:', 'Port', 'Peer Address:', 'Port', 'Process'];
  const off = HEAD.map((_, i) => (i === 0 && !both) || (i === 1 && state !== '' && state !== 'all' && state !== 'connected'));
  ctx.out(columns(on.has('H') ? rows : [HEAD, ...rows], off, ctx.outTty ? ctx.sh.host.columns : -1));
  return 0;
}
// ss lays its columns out over the terminal's width, sharing out what is left over (render_calc_width in its source).
function columns(rows: string[][], off: boolean[], screen: number): string {
  const RIGHT = [4, 6], DELIM = ['', ' ', ' ', ' ', ' ', '', ' ', '', ''];
  let first = true;
  const width = DELIM.map((delim, i) => { const most = off[i] ? 0 : Math.max(0, ...rows.map(row => row[i].length)); const w = most ? most + (first ? 0 : delim.length) : 0; if (w) first = false; return w; });
  const breaks = new Set<number>();
  if (screen > 0) {
    let len = 0, count = 0, eol = -1;
    for (let c = 0; c < width.length; c++) {
      if (!width[c]) continue;
      count++; len += width[c];
      const last = width.slice(c + 1).every(w => !w);
      if (!last && len < screen) continue;
      if (len !== screen) {
        if (len > screen && count > 1) { len -= width[c]; c--; count--; }
        const pad = Math.max(0, screen - len), spacing = Math.floor(pad / count);
        let rem = pad % count;
        for (let t = c; t > eol; t--) if (width[t]) { width[t] += spacing; if (rem) { width[t]++; rem--; } }
      }
      eol = c; len = 0; count = 0; breaks.add(c);
    }
  }
  return rows.map(row => {
    let line = '', started = false;
    for (let i = 0; i < width.length; i++) {
      if (off[i]) continue;
      let cell = started ? DELIM[i] : '';
      started = true;
      if (RIGHT.includes(i)) cell += ' '.repeat(Math.max(0, width[i] - row[i].length - cell.length));
      cell += row[i];
      if (!RIGHT.includes(i)) cell = cell.padEnd(width[i]);
      line += cell;
      if (breaks.has(i) && width.slice(i + 1).some(Boolean)) line += '\n';
    }
    return `${line}\n`;
  }).join('');
}

prepare(m => {
  m.put('/etc/hosts', m.distro === 'ubuntu'
    ? `127.0.0.1 localhost\n127.0.1.1 ${m.hostname}\n192.168.1.20 server01.example.lan server01\n\n# The following lines are desirable for IPv6 capable hosts\n::1     ip6-localhost ip6-loopback\nfe00::0 ip6-localnet\nff00::0 ip6-mcastprefix\nff02::1 ip6-allnodes\nff02::2 ip6-allrouters\n`
    : '127.0.0.1   localhost localhost.localdomain localhost4 localhost4.localdomain4\n::1         localhost localhost.localdomain localhost6 localhost6.localdomain6\n192.168.1.10 pc01.example.lan pc01\n');
  m.put('/etc/services', SERVICES); m.put('/etc/protocols', PROTOCOLS);
  m.put('/etc/host.conf', m.distro === 'ubuntu' ? '# The "order" line is only used by old versions of the C library.\norder hosts,bind\nmulti on\n' : 'multi on\n');
  if (m.distro === 'ubuntu') {
    m.put('/etc/hosts.allow', '# /etc/hosts.allow: list of hosts that are allowed to access the system.\n#                   See the manual pages hosts_access(5) and hosts_options(5).\n#\n# Example:    ALL: LOCAL @some_netgroup\n#             ALL: .foobar.edu EXCEPT terminalserver.foobar.edu\n#\n# If you\'re going to protect the portmapper use the name "rpcbind" for the\n# daemon name. See rpcbind(8) and rpc.mountd(8) for further information.\n#\n\n');
    m.put('/etc/hosts.deny', '# /etc/hosts.deny: list of hosts that are _not_ allowed to access the system.\n#                  See the manual pages hosts_access(5) and hosts_options(5).\n#\n# Example:    ALL: some.host.name, .some.domain\n#             ALL EXCEPT in.fingerd: other.host.name, .other.domain\n#\n# If you\'re going to protect the portmapper use the name "rpcbind" for the\n# daemon name. See rpcbind(8) and rpc.mountd(8) for further information.\n#\n# The PARANOID wildcard matches any host whose name does not match its\n# address.\n#\n# You may wish to enable this to ensure any programs that don\'t\n# validate looked up hostnames still leave understandable logs. In past\n# versions of Debian this has been the default.\n# ALL: PARANOID\n\n');
  }
  if (!m.fs.has('/etc/nsswitch.conf')) m.put('/etc/nsswitch.conf', m.distro === 'ubuntu'
    ? '# /etc/nsswitch.conf\n#\n# Example configuration of GNU Name Service Switch functionality.\n# If you have the `glibc-doc-reference\' and `info\' packages installed, try:\n# `info libc "Name Service Switch"\' for information about this file.\n\npasswd:         files systemd\ngroup:          files systemd\nshadow:         files systemd\ngshadow:        files systemd\n\nhosts:          files dns\nnetworks:       files\n\nprotocols:      db files\nservices:       db files\nethers:         db files\nrpc:            db files\n\nnetgroup:       nis\n'
    : '# /etc/nsswitch.conf （練習用に短くしてあります）\n\npasswd:     sss files systemd\nshadow:     files\ngroup:      sss files systemd\nhosts:      files dns myhostname\nservices:   files sss\nnetgroup:   sss\nautomount:  files sss\n\naliases:    files\nethers:     files\ngshadow:    files\nnetworks:   files dns\nprotocols:  files\npublickey:  files\nrpc:        files\n');
});
