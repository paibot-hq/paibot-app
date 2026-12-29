// The two firewalls: ufw on Ubuntu and firewalld's firewall-cmd on AlmaLinux. What they keep is state.ts's `firewall`, whose
// `verdict` decides whether curl, ssh, nc and nmap from the other computer get through.
import { programs, Usage, type Ctx } from '../shell.ts';
import { firewall, isIp, net, ON_BOOT, SERVICE_PORTS, startUnit, UNIT_CHECKS, findUnit, type Firewall, type FirewallRule, type Zone } from '../state.ts';
import type { Machine } from '../machine.ts';
import { formatDate } from '../zone.ts';
import { only, prepare, sbin } from '../world.ts';
import { cannot, linkOf, networkOf, root, say, servicePort } from './net-lib.ts';
import { UFW_USAGE } from './net-text.ts';

// ufw
type Rule = FirewallRule;
const syntax = () => say(`ERROR: Invalid syntax\n${UFW_USAGE}`);
const wrong = (text: string) => say(`ERROR: ${text}\n`);
async function sure(ctx: Ctx, question: string): Promise<boolean> {
  const answer = ctx.in.tty ? await ctx.sh.host.ask(question) : (ctx.out(question), await ctx.in.readLine());
  return /^y(es)?$/i.test((answer ?? '').trim());
}
// The profiles packages leave in /etc/ufw/applications.d.
interface App { name: string; title: string; description: string; ports: string[] }
function apps(m: Machine): App[] {
  const dir = m.fs.has('/etc/ufw/applications.d'), list: App[] = [];
  if (dir?.type === 'd') for (const file of m.fs.list(dir)) for (const part of m.text(`/etc/ufw/applications.d/${file}`).split(/^(?=\[)/m)) {
    const name = /^\[(.+)\]/.exec(part)?.[1], field = (key: string) => new RegExp(`^${key}=(.*)$`, 'm').exec(part)?.[1] ?? '';
    if (name) list.push({ name, title: field('title'), description: field('description'), ports: field('ports').split('|').filter(Boolean) });
  }
  return list.sort((a, b) => a.name < b.name ? -1 : 1);
}
const goodPorts = (text: string) => text.split(',').every(part => { const [low, high = low] = part.split(':'); return /^\d+$/.test(low) && /^\d+$/.test(high) && Number(low) >= 1 && Number(high) <= 65535 && Number(low) <= Number(high); });
const address = (text: string, what: string): string | undefined => {
  if (text === 'any' || text === '0.0.0.0/0') return undefined;
  const [ip, bits] = text.split('/');
  if (text.includes(':')) return text;
  if (!isIp(ip) || (bits !== undefined && !(Number(bits) >= 0 && Number(bits) <= 32) && !isIp(bits))) throw wrong(`Bad ${what} address`);
  return bits === undefined || bits === '32' ? ip : `${networkOf(ip, Number(bits))}/${bits}`;
};
// A port as written: 22, 22/tcp, 6000:6010/tcp, 80,443/tcp, or a name of /etc/services.
function portOf(ctx: Ctx, text: string): { ports: string; proto?: 'tcp' | 'udp' } | null {
  const [word, proto] = text.split('/');
  if (proto !== undefined && proto !== 'tcp' && proto !== 'udp') throw wrong('Bad port');
  if (/^[\d:,]+$/.test(word)) {
    if (!goodPorts(word)) throw wrong('Bad port');
    if (/[:,]/.test(word) && !proto) throw wrong("Must specify 'tcp' or 'udp' with multiple ports");
    return { ports: word, ...(proto && { proto: proto as 'tcp' | 'udp' }) };
  }
  const tcp = servicePort(ctx.m, word, 'tcp'), udp = servicePort(ctx.m, word, 'udp');
  if (tcp === null && udp === null) return null;
  const kind = proto ?? (tcp !== null && udp !== null ? undefined : tcp !== null ? 'tcp' : 'udp');
  return { ports: String(tcp ?? udp), ...(kind && { proto: kind as 'tcp' | 'udp' }) };
}
function parseRule(ctx: Ctx, action: string, words: string[]): Rule {
  const rule: Rule = { action: action as Rule['action'], label: '' };
  let rest = [...words];
  const comment = rest.indexOf('comment');
  if (comment >= 0) { if (rest[comment + 1] === undefined) throw syntax(); rule.comment = rest[comment + 1]; rest.splice(comment, 2); }
  if (rest[0] === 'in' || rest[0] === 'out') { if (rest[0] === 'out') rule.out = true; rest = rest.slice(1); if (rest[0] === 'on') { rule.dev = rest[1]; rest = rest.slice(2); if (!rule.dev) throw wrong('Invalid interface clause'); if (!rest.length) return rule; } }
  if (rest[0] === 'log' || rest[0] === 'log-all') { rule.log = rest[0]; rest = rest.slice(1); }
  if (!rest.length) throw syntax();
  const useApp = (name: string): boolean => {
    const app = apps(ctx.m).find(entry => entry.name === name) ?? apps(ctx.m).find(entry => entry.name.toLowerCase() === name.toLowerCase());
    if (!app) return false;
    rule.app = app.name;
    const kinds = [...new Set(app.ports.map(port => port.split('/')[1]))];
    rule.ports = app.ports.map(port => port.split('/')[0]).join(','); if (kinds.length === 1 && kinds[0]) rule.proto = kinds[0] as 'tcp' | 'udp';
    return true;
  };
  if (!rest.some(word => ['to', 'from', 'proto', 'port', 'app'].includes(word))) {
    if (rest.length > 1) throw wrong("Need 'to' or 'from' clause");
    const port = /^[\d:,]+(\/|$)/.test(rest[0]) ? portOf(ctx, rest[0]) : useApp(rest[0]) ? null : portOf(ctx, rest[0]);
    if (port) Object.assign(rule, port); else if (!rule.app) throw wrong(`Could not find a profile matching '${rest[0]}'`);
    return rule;
  }
  let at = '';
  for (let i = 0; i < rest.length; i += 2) {
    const word = rest[i], value = rest[i + 1];
    if (!['to', 'from', 'proto', 'port', 'app'].includes(word)) throw wrong(/^\d/.test(word) || i === 0 ? "Need 'to' or 'from' clause" : `Invalid token '${word}'`);
    if (value === undefined) throw wrong('Wrong number of arguments');
    if (word === 'proto') { if (value === 'any') continue; if (value !== 'tcp' && value !== 'udp') throw wrong(['ah', 'esp', 'gre', 'ipv6', 'igmp'].includes(value) ? `練習用の環境では proto ${value} は使えません` : `Unsupported protocol '${value}'`); rule.proto = value; }
    else if (word === 'from') { at = 'from'; const from = address(value, 'source'); if (from) rule.from = from; }
    else if (word === 'to') { at = 'to'; const to = address(value, 'destination'); if (to) rule.to = to; }
    else if (word === 'app') { if (!useApp(value)) throw wrong(`Could not find a profile matching '${value}'`); }
    else {
      if (!at) throw wrong("Need 'from' or 'to' with 'port'");
      const given = rest.includes('proto') ? rest[rest.indexOf('proto') + 1] : undefined, port = portOf(ctx, value.includes('/') || !given ? value : `${value}/${given}`);
      if (!port) throw wrong(`Bad port '${value}'`);
      if (at === 'to') rule.ports = port.ports; else rule.fromPort = port.ports;
      if (port.proto) rule.proto = port.proto;
    }
  }
  return rule;
}
const same = (a: Rule, b: Rule) => (['ports', 'proto', 'from', 'fromPort', 'to', 'app', 'dev', 'out', 'v6'] as const).every(key => (a[key] ?? '') === (b[key] ?? ''));
// How a rule would be typed.
function typed(rule: Rule): string {
  const quote = (name: string) => /\s/.test(name) ? `'${name}'` : name, way = rule.dev ? ` ${rule.out ? 'out' : 'in'} on ${rule.dev}` : rule.out ? ' out' : '';
  const head = `${rule.action}${way}${rule.log ? ` ${rule.log}` : ''}`, tail = rule.comment ? ` comment '${rule.comment}'` : '';
  if (!rule.from && !rule.to && !rule.dev && !rule.fromPort) return `${head} ${rule.app ? quote(rule.app) : `${rule.ports}${rule.proto ? `/${rule.proto}` : ''}`}${tail}`;
  const from = rule.from || rule.fromPort ? ` from ${rule.from ?? 'any'}${rule.fromPort ? ` port ${rule.fromPort}` : ''}` : '', to = rule.to || rule.ports ? ` to ${rule.to ?? 'any'}${rule.app ? ` app ${quote(rule.app)}` : rule.ports ? ` port ${rule.ports}` : ''}` : '';
  return `${head}${from}${to}${rule.proto && !rule.app ? ` proto ${rule.proto}` : ''}${tail}`;
}
function row(rule: Rule, form: 'plain' | 'verbose' | 'numbered'): string {
  const six = rule.v6 ? ' (v6)' : '', proto = rule.proto ? `/${rule.proto}` : '';
  const ports = rule.app ? form === 'verbose' ? `${rule.ports}${proto} (${rule.app}${six})` : `${rule.app}${six}` : rule.ports ? `${rule.ports}${proto}${six}` : '';
  const on = rule.dev ? ` on ${rule.dev}` : '';
  const to = `${rule.to ? `${rule.to}${ports ? ` ${ports}` : ''}` : ports || `Anywhere${rule.ports ? '' : proto}${six}`}${rule.out ? '' : on}`;
  const from = `${rule.from ?? (rule.fromPort ? '' : `Anywhere${six}`)}${rule.fromPort ? `${rule.from ? ' ' : ''}${rule.fromPort}${proto}${six}` : ''}${rule.out ? on : ''}`;
  const extra = `${rule.log ? ` (${rule.log})` : ''}${form === 'numbered' && rule.out ? ' (out)' : ''}${rule.comment ? ` # ${rule.comment}` : ''}`;
  return `${to.padEnd(26)} ${`${rule.action.toUpperCase()}${form !== 'plain' || rule.out ? rule.out ? ' OUT' : ' IN' : ''}`.padEnd(12)}${from.padEnd(26)}${extra}\n`;
}
const running = (m: Machine, fw: Firewall) => fw.on && (findUnit(m, fw.kind)?.active ?? 'active') === 'active';
function saveUfw(m: Machine) {
  const fw = firewall(m);
  m.put('/etc/ufw/ufw.conf', `# /etc/ufw/ufw.conf\n#\n\n# Set to yes to start on boot. If setting this remotely, be sure to add a rule\n# to allow your remote connection before starting ufw. Eg: 'ufw allow 22/tcp'\nENABLED=${fw.on ? 'yes' : 'no'}\n\n# Please use the 'ufw' command to set the loglevel. Eg: 'ufw logging medium'.\n# See 'man ufw' for details.\nLOGLEVEL=${fw.logging}\n`);
  for (const six of [false, true]) {
    const any = six ? '::/0' : '0.0.0.0/0', chain = six ? 'ufw6' : 'ufw';
    const lines = fw.rules.filter(rule => Boolean(rule.v6) === six).map(rule => {
      const kinds = rule.proto ? [rule.proto] : ['tcp', 'udp'], target = { allow: 'ACCEPT', deny: 'DROP', reject: 'REJECT', limit: `${chain}-user-limit-accept` }[rule.action];
      return `### tuple ### ${rule.action} ${rule.proto ?? 'any'} ${rule.ports ?? 'any'} ${rule.to ?? any} ${rule.fromPort ?? 'any'} ${rule.from ?? any}${rule.app ? ` ${rule.app.replace(/ /g, '%20')} -` : ''} ${rule.out ? 'out' : 'in'}${rule.dev ? `_${rule.dev}` : ''}\n${(rule.ports ? kinds.map(kind => ` -p ${kind}${/[,:]/.test(rule.ports!) ? ' -m multiport --dports' : ' --dport'} ${rule.ports}`) : [rule.proto ? ` -p ${rule.proto}` : '']).map(part => `-A ${chain}-user-${rule.out ? 'output' : 'input'}${rule.dev ? ` ${rule.out ? '-o' : '-i'} ${rule.dev}` : ''}${part}${rule.from ? ` -s ${rule.from}` : ''}${rule.to ? ` -d ${rule.to}` : ''} -j ${target}\n`).join('')}\n`;
    });
    m.put(`/etc/ufw/user${six ? '6' : ''}.rules`, `# （練習用に短くしてあります。ufw コマンドで足した規則がここに入ります）\n*filter\n### RULES ###\n\n${lines.join('')}### END RULES ###\nCOMMIT\n`, { mode: 0o640 });
  }
}
async function ufw(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx, fw = firewall(m);
  let force = false;
  while (args[0]?.startsWith('--')) { const word = args.shift()!; if (word === '--force') force = true; else if (word === '--version') { ctx.out('ufw 0.36.2\nCopyright 2008-2023 Canonical Ltd.\n'); return 0; } else if (word === '--help') { ctx.out(UFW_USAGE); return 0; } else throw word === '--dry-run' ? cannot(ctx, word) : syntax(); }
  if (args[0] === 'version') { ctx.out('ufw 0.36.2\nCopyright 2008-2023 Canonical Ltd.\n'); return 0; }
  if (args[0] === 'help') { ctx.out(UFW_USAGE); return 0; }
  if (!args.length) throw say(`ERROR: not enough args\n${UFW_USAGE}`);
  if (!root(ctx)) throw wrong('You need to be root to run this script');
  let verb = args[0].toLowerCase(), rest = args.slice(1);
  if (verb === 'rule') { verb = (rest[0] ?? '').toLowerCase(); rest = rest.slice(1); }
  const save = () => { saveUfw(m); };
  if (verb === 'enable') {
    if (rest.length) throw syntax();
    // Over ssh it asks first, since it may cut the line it is typed on.
    const remote = ctx.sh.env('SSH_CONNECTION') !== undefined || (ctx.sh.origin !== undefined && ctx.sh.origin.m !== m);
    if (remote && !force && !await sure(ctx, 'Command may disrupt existing ssh connections. Proceed with operation (y|n)? ')) { ctx.out('Aborted\n'); return 0; }
    fw.on = true; if (findUnit(m, 'ufw') && findUnit(m, 'ufw')!.active !== 'active') startUnit(m, 'ufw');
    save(); ctx.out('Firewall is active and enabled on system startup\n');
    return 0;
  }
  if (verb === 'disable') { if (rest.length) throw syntax(); fw.on = false; save(); ctx.out('Firewall stopped and disabled on system startup\n'); return 0; }
  if (verb === 'reload') { ctx.out(fw.on ? 'Firewall reloaded\n' : 'Firewall not enabled (skipping reload)\n'); return 0; }
  if (verb === 'reset') {
    if (!force && !await sure(ctx, 'Resetting all rules to installed defaults. Proceed with operation (y|n)? ')) { ctx.out('Aborted\n'); return 0; }
    const stamp = formatDate(m, null, m.now(), '%Y%m%d_%H%M%S');
    for (const name of ['user.rules', 'before.rules', 'after.rules', 'user6.rules', 'before6.rules', 'after6.rules']) { const node = m.fs.has(`/etc/ufw/${name}`); m.put(`/etc/ufw/${name}.${stamp}`, node ? m.fs.text(node) : '', { mode: 0o640 }); ctx.out(`Backing up '${name}' to '/etc/ufw/${name}.${stamp}'\n`); }
    Object.assign(fw, { on: false, rules: [] });
    save(); ctx.out('\n');
    return 0;
  }
  if (verb === 'status') {
    const form = rest[0] ?? 'plain';
    if (rest.length > 1 || !['plain', 'verbose', 'numbered'].includes(form)) throw syntax();
    if (!running(m, fw)) { ctx.out('Status: inactive\n'); return 0; }
    let out = 'Status: active\n';
    if (form === 'verbose') out += `Logging: ${fw.logging === 'off' ? 'off' : `on (${fw.logging})`}\nDefault: ${fw.incoming} (incoming), ${fw.outgoing} (outgoing), deny (routed)\nNew profiles: skip\n`;
    if (fw.rules.length) {
      const list = [...fw.rules.filter(rule => !rule.v6), ...fw.rules.filter(rule => rule.v6)], pad = form === 'numbered' ? '     ' : '';
      out += `\n${pad}${'To'.padEnd(26)} ${'Action'.padEnd(12)}From\n${pad}${'--'.padEnd(26)} ${'------'.padEnd(12)}----\n`;
      if (form === 'numbered') out += `${list.map((rule, i) => `[${String(i + 1).padStart(2)}] ${row(rule, 'numbered')}`).join('')}\n`;
      else for (const part of [list.filter(rule => !rule.out), list.filter(rule => rule.out)]) if (part.length) out += `${part.map(rule => row(rule, form as 'plain' | 'verbose')).join('')}\n`;
    }
    ctx.out(out);
    return 0;
  }
  if (verb === 'show') {
    if (rest[0] === 'added') { const list = fw.rules.filter(rule => !rule.v6 || !fw.rules.some(other => !other.v6 && same({ ...other, v6: true }, rule))); ctx.out(`Added user rules (see 'ufw status' for running firewall):\n${list.length ? list.map(rule => `ufw ${typed(rule)}\n`).join('') : '(None)\n'}`); return 0; }
    if (!rest[0]) throw syntax();
    throw cannot(ctx, `show ${rest[0]}`);
  }
  if (verb === 'default') {
    const policy = rest[0]?.toLowerCase(), way = (rest[1] ?? 'incoming').toLowerCase();
    if (!['allow', 'deny', 'reject'].includes(policy ?? '') || !['incoming', 'outgoing', 'routed', 'input', 'output', 'in', 'out'].includes(way)) throw syntax();
    if (/^in/.test(way)) fw.incoming = policy as Firewall['incoming']; else if (/^out/.test(way)) fw.outgoing = policy as Firewall['outgoing'];
    save(); ctx.out(`Default ${/^in/.test(way) ? 'incoming' : /^out/.test(way) ? 'outgoing' : 'routed'} policy changed to '${policy}'\n(be sure to update your rules accordingly)\n`);
    return 0;
  }
  if (verb === 'logging') {
    const level = rest[0]?.toLowerCase();
    if (!['on', 'off', 'low', 'medium', 'high', 'full'].includes(level ?? '')) throw syntax();
    fw.logging = level === 'on' ? fw.logging === 'off' ? 'low' : fw.logging : level!;
    save(); ctx.out(level === 'off' ? 'Logging disabled\n' : 'Logging enabled\n');
    return 0;
  }
  if (verb === 'app') {
    const [what, name] = rest;
    if (what === 'list' && !name) { ctx.out(`Available applications:\n${apps(m).map(app => `  ${app.name}\n`).join('')}`); return 0; }
    if (what === 'info' && name) {
      const app = apps(m).find(entry => entry.name === name);
      if (!app) throw wrong(`Could not find profile '${name}'`);
      ctx.out(`Profile: ${app.name}\nTitle: ${app.title}\nDescription: ${app.description}\n\n${app.ports.length > 1 || /,/.test(app.ports[0] ?? '') ? 'Ports' : 'Port'}:\n${app.ports.map(port => `  ${port}\n`).join('')}`);
      return 0;
    }
    if (what === 'update' && name) return 0;
    throw syntax();
  }
  // Rules: allow ..., delete allow ..., delete 3, insert 1 allow ...
  let place: number | null = null, removing = false;
  if (verb === 'delete') {
    if (!rest.length) throw syntax();
    if (/^\d+$/.test(rest[0]) && rest.length === 1) {
      const list = [...fw.rules.filter(rule => !rule.v6), ...fw.rules.filter(rule => rule.v6)], rule = list[Number(rest[0]) - 1];
      if (!rule) throw wrong(`Could not find rule '${rest[0]}'`);
      if (!force && !await sure(ctx, `Deleting:\n ${typed(rule)}\nProceed with operation (y|n)? `)) { ctx.out('Aborted\n'); return 0; }
      fw.rules = fw.rules.filter(other => other !== rule);
      save(); ctx.out(`${running(m, fw) ? 'Rule deleted' : 'Rules updated'}${rule.v6 ? ' (v6)' : ''}\n`);
      return 0;
    }
    removing = true; verb = rest[0].toLowerCase(); rest = rest.slice(1);
  } else if (verb === 'insert' || verb === 'prepend') {
    if (verb === 'insert') { if (!/^\d+$/.test(rest[0] ?? '') || Number(rest[0]) < 1) throw rest.length ? wrong(`Cannot insert rule at position '${rest[0]}'`) : syntax(); place = Number(rest[0]); rest = rest.slice(1); } else place = 1;
    verb = (rest[0] ?? '').toLowerCase(); rest = rest.slice(1);
  }
  if (verb === 'route') throw cannot(ctx, 'route');
  if (!['allow', 'deny', 'reject', 'limit'].includes(verb)) throw syntax();
  const rule = parseRule(ctx, verb, rest), four = !(rule.from ?? rule.to ?? '').includes(':'), six = !isIp((rule.from ?? '').split('/')[0]) && !isIp((rule.to ?? '').split('/')[0]);
  const count = fw.rules.length;
  if (place !== null && place > Math.max(1, count)) throw wrong(`Invalid position '${place}'`);
  let status = 0;
  for (const v6 of [false, true]) {
    if (v6 ? !six : !four) continue;
    const next: Rule = { ...rule, ...(v6 && { v6: true }) }, note = v6 ? ' (v6)' : '', old = fw.rules.find(other => same(other, next));
    if (removing) {
      if (!old || old.action !== next.action) { ctx.out(`Could not delete non-existent rule${note}\n`); continue; }
      fw.rules = fw.rules.filter(other => other !== old);
      ctx.out(running(m, fw) ? `Rule deleted${note}\n` : `Rules updated${note}\n`);
      continue;
    }
    if (old && old.action === next.action && (old.log ?? '') === (next.log ?? '') && ((old.comment ?? '') === (next.comment ?? '') || !next.comment)) { ctx.out(`${place !== null ? 'Skipping inserting existing rule' : 'Skipping adding existing rule'}${note}\n`); continue; }
    if (old) { Object.assign(old, { action: next.action, log: next.log, comment: next.comment }); ctx.out(running(m, fw) ? `Rule updated${note}\n` : `Rules updated${note}\n`); continue; }
    const mine = fw.rules.filter(other => Boolean(other.v6) === v6), others = fw.rules.filter(other => Boolean(other.v6) !== v6);
    mine.splice(place === null ? mine.length : Math.min(place - 1, mine.length), 0, next);
    fw.rules = v6 ? [...others, ...mine] : [...mine, ...others];
    ctx.out(running(m, fw) ? `Rule ${place === null ? 'added' : 'inserted'}${note}\n` : `Rules updated${note}\n`);
  }
  status = 0;
  save();
  return status;
}

// firewall-cmd
Object.assign(SERVICE_PORTS, {
  'http3': ['443/udp'], mdns: ['5353/udp'], 'samba-client': ['137/udp', '138/udp'], pop3: ['110/tcp'], pop3s: ['995/tcp'], imap: ['143/tcp'], imaps: ['993/tcp'], smtps: ['465/tcp'], 'smtp-submission': ['587/tcp'], ldap: ['389/tcp'], ldaps: ['636/tcp'], dhcp: ['67/udp'], dhcpv6: ['547/udp'], tftp: ['69/udp'],
  snmp: ['161/tcp', '161/udp'], syslog: ['514/udp'], telnet: ['23/tcp'], 'vnc-server': ['5900-5903/tcp'], rdp: ['3389/tcp', '3389/udp'], redis: ['6379/tcp'], mongodb: ['27017/tcp'], 'rpc-bind': ['111/tcp', '111/udp'], mountd: ['20048/tcp', '20048/udp'], nfs3: ['2049/tcp', '2049/udp'], ipp: ['631/tcp', '631/udp'], 'ipp-client': ['631/udp'],
  squid: ['3128/tcp'], git: ['9418/tcp'], prometheus: ['9090/tcp'], grafana: ['3000/tcp'], kerberos: ['88/tcp', '88/udp'], openvpn: ['1194/udp'], wireguard: ['51820/udp'], 'docker-registry': ['5000/tcp'], elasticsearch: ['9200/tcp', '9300/tcp'], 'zabbix-agent': ['10050/tcp'], 'zabbix-server': ['10051/tcp'], rsyncd: ['873/tcp', '873/udp'], 'iscsi-target': ['3260/tcp', '3260/udp'],
});
const ZONES: Record<string, Zone> = {
  block: { services: [], ports: [], target: '%%REJECT%%' }, dmz: { services: ['ssh'], ports: [] }, drop: { services: [], ports: [], target: 'DROP' }, external: { services: ['ssh'], ports: [], masquerade: true },
  home: { services: ['cockpit', 'dhcpv6-client', 'mdns', 'samba-client', 'ssh'], ports: [] }, internal: { services: ['cockpit', 'dhcpv6-client', 'mdns', 'samba-client', 'ssh'], ports: [] }, 'nm-shared': { services: ['dhcp', 'dns', 'ssh'], ports: [], target: 'ACCEPT', rich: ['rule priority="32767" reject'] },
  public: { services: ['cockpit', 'dhcpv6-client', 'ssh'], ports: [] }, trusted: { services: [], ports: [], target: 'ACCEPT' }, work: { services: ['cockpit', 'dhcpv6-client', 'ssh'], ports: [] },
};
const red = (ctx: Ctx, text: string) => ctx.outTty ? `\x1b[91m${text}\x1b[00m` : text;
// -q: only the exit status tells, but for what is wrong with the command line itself.
function quietly(ctx: Ctx, args: string[]): number {
  if (!args.some(arg => arg === '-q' || arg === '--quiet')) return firewallCmd(ctx, args);
  const silent = Object.assign(Object.create(ctx) as Ctx, { out() { /* not shown */ }, err() { /* not shown */ } });
  try { return firewallCmd(silent, args); } catch (error) { if (error instanceof Usage && !/unrecognized arguments|expected one argument|練習用/.test(error.message)) return error.status; throw error; }
}
const comparePorts = (a: string, b: string) => parseInt(a, 10) - parseInt(b, 10) || (a < b ? -1 : 1);
const usage = "usage: 'firewall-cmd --help' for usage information or see firewall-cmd(1) man page\n";
const SINGLE = ['zone', 'timeout', 'set-default-zone', 'get-zone-of-interface', 'get-zone-of-source', 'info-service', 'info-zone', 'new-zone', 'delete-zone', 'set-target', 'add-service', 'remove-service', 'query-service', 'add-port', 'remove-port', 'query-port', 'add-rich-rule', 'remove-rich-rule', 'query-rich-rule', 'add-source', 'remove-source', 'query-source', 'add-interface', 'remove-interface', 'query-interface', 'change-interface'];
const PLAIN = ['permanent', 'state', 'version', 'help', 'reload', 'complete-reload', 'runtime-to-permanent', 'check-config', 'get-default-zone', 'get-active-zones', 'get-zones', 'get-services', 'list-all', 'list-all-zones', 'list-services', 'list-ports', 'list-rich-rules', 'list-interfaces', 'list-sources', 'get-target', 'add-masquerade', 'remove-masquerade', 'query-masquerade', 'panic-on', 'panic-off', 'query-panic', 'quiet'];
function firewallCmd(ctx: Ctx, args: string[]): number {
  const { m } = ctx, fw = firewall(m), given: [string, string][] = [];
  for (let i = 0; i < args.length; i++) {
    const [name, value] = args[i].replace(/^--?/, '').split(/=(.*)/s), short = ({ '-h': 'help', '-V': 'version', '-q': 'quiet' } as Record<string, string>)[args[i]];
    if (short) { given.push([short, '']); continue; }
    if (!args[i].startsWith('--')) throw say(`${usage}firewall-cmd: error: unrecognized arguments: ${args[i]}\n`, 2);
    if (PLAIN.includes(name)) given.push([name, '']);
    else if (SINGLE.includes(name)) { const text = value ?? args[++i]; if (text === undefined) throw say(`${usage}firewall-cmd: error: argument --${name}: expected one argument\n`, 2); given.push([name, text]); }
    else if (/^(add|remove|query|list|get|new|delete|info|path|load|set|direct|policy|ipset|lockdown)(-|$)/.test(name)) throw cannot(ctx, `--${name}`);
    else throw say(`${usage}firewall-cmd: error: unrecognized arguments: ${args[i]}\n`, 2);
  }
  const has = (name: string) => given.some(([key]) => key === name), value = (name: string) => given.find(([key]) => key === name)?.[1];
  const on = running(m, fw), error = (text: string, status: number) => say(`${red(ctx, `Error: ${text}`)}\n`, status), warn = (text: string) => ctx.err(`${red(ctx, `Warning: ${text}`)}\n`), done = () => { ctx.out('success\n'); return 0; };
  if (has('help')) { ctx.out('Usage: firewall-cmd [OPTIONS...]\n\nこの練習用の環境で使えるオプション（くわしい説明は man で読めます）:\n  --state  --reload  --runtime-to-permanent  --permanent  --zone=ゾーン\n  --get-default-zone  --set-default-zone=ゾーン  --get-active-zones  --get-zones  --get-services\n  --list-all  --list-all-zones  --list-services  --list-ports  --info-service=サービス\n  --add-service=  --remove-service=  --query-service=  --add-port=ポート/プロトコル  --remove-port=  --query-port=\n  --add-rich-rule=  --add-source=  --add-interface=  --add-masquerade  --timeout=秒\n'); return 0; }
  if (has('version')) { ctx.out('1.3.4\n'); return 0; }
  const own = given.filter(([key]) => !['permanent', 'zone', 'timeout', 'quiet'].includes(key));
  if (!own.length) throw say(`${red(ctx, `${on && root(ctx) ? 'State: running\n\n' : ''}No options specified\n${usage}`.trimEnd())}\n`, 2);
  if (has('state') && !on) { ctx.out(`${red(ctx, 'not running')}\n`); return 252; }
  if (!on) throw say(`${red(ctx, 'FirewallD is not running')}\n`, 252);
  if (has('get-default-zone') && own.length === 1) { ctx.out(`${fw.zone}\n`); return 0; }
  if (!root(ctx)) throw say(`${red(ctx, 'Authorization failed.\n    Make sure polkit agent is running or run the application as superuser.')}\n`, 253);
  if (has('state') && !has('permanent')) { ctx.out('running\n'); return 0; }
  const kinds = new Set(own.map(([key]) => key));
  if (kinds.size > 1) { const [first, second] = [...kinds]; throw say(`${usage}firewall-cmd: error: argument --${second}: not allowed with argument --${first}\n`, 2); }
  const permanent = has('permanent'), zones = permanent ? fw.saved : fw.now, chosen = value('zone') ?? fw.zone;
  const [verb, first] = own[0];
  if (permanent && ['state', 'reload', 'complete-reload', 'runtime-to-permanent', 'get-active-zones', 'set-default-zone', 'panic-on', 'panic-off', 'query-panic', 'check-config'].includes(verb)) throw say(`${red(ctx, `${usage}Can't use stand-alone options with other options.`)}\n`, 2);
  const interfaces = (name: string) => net(m).links.filter(link => link.type !== 'loopback' && link.up && zoneOf(fw, link.name) === name).map(link => link.name);
  if (verb === 'reload' || verb === 'complete-reload') { fw.now = structuredClone(fw.saved); return done(); }
  if (verb === 'runtime-to-permanent') { fw.saved = structuredClone(fw.now); saveZones(m); return done(); }
  if (verb === 'check-config' || verb === 'panic-off') return done();
  if (verb === 'panic-on' || verb === 'query-panic') { if (verb === 'panic-on') throw cannot(ctx, '--panic-on'); ctx.out('no\n'); return 1; }
  if (verb === 'get-zones') { ctx.out(`${Object.keys(zones).sort().join(' ')}\n`); return 0; }
  if (verb === 'get-services') { ctx.out(`${Object.keys(SERVICE_PORTS).sort().join(' ')}\n`); return 0; }
  if (verb === 'get-active-zones') { ctx.out(Object.keys(fw.now).sort().map(name => { const held = interfaces(name), from = fw.now[name].sources ?? []; return held.length || from.length ? `${name}\n${held.length ? `  interfaces: ${held.join(' ')}\n` : ''}${from.length ? `  sources: ${from.join(' ')}\n` : ''}` : ''; }).join('')); return 0; }
  if (verb === 'set-default-zone') {
    if (!fw.now[first]) throw error(`INVALID_ZONE: ${first}`, 112);
    if (fw.zone === first) warn(`ZONE_ALREADY_SET: ${first}`);
    fw.zone = first; saveZones(m); return done();
  }
  if (verb === 'info-service') { const list = SERVICE_PORTS[first]; if (!list) throw error(`INVALID_SERVICE: ${first}`, 101); ctx.out(`${first}\n  ports: ${list.join(' ')}\n  protocols: \n  source-ports: \n  modules: \n  destination: ${first === 'dhcpv6-client' ? 'ipv6:fe80::/64' : ''}\n  includes: \n  helpers: \n`); return 0; }
  if (verb === 'new-zone' || verb === 'delete-zone') {
    if (!permanent) throw say(`${red(ctx, `${usage}Option can be used only with --permanent.`)}\n`, 2);
    if (verb === 'new-zone') { if (fw.saved[first]) throw error(`NAME_CONFLICT: new_zone(): '${first}'`, 26); if (!/^[A-Za-z0-9_-]{1,17}$/.test(first)) throw error(`INVALID_NAME: ${first}`, 116); fw.saved[first] = { services: [], ports: [] }; } else { if (!fw.saved[first]) throw error(`INVALID_ZONE: ${first}`, 112); if (ZONES[first]) throw error(`BUILTIN_ZONE: '${first}' is built-in zone`, 23); delete fw.saved[first]; }
    saveZones(m); return done();
  }
  if (verb === 'get-zone-of-interface') { if (!linkOf(m, first) || linkOf(m, first)!.type === 'loopback') { ctx.err(`${red(ctx, 'no zone')}\n`); return 2; } ctx.out(`${zoneOf(fw, first)}\n`); return 0; }
  if (verb === 'get-zone-of-source') { const name = Object.keys(fw.now).find(zone => fw.now[zone].sources?.includes(first)); if (!name) { ctx.err(`${red(ctx, 'no zone')}\n`); return 2; } ctx.out(`${name}\n`); return 0; }
  const show = (name: string) => { const zone = zones[name], held = permanent ? zone.interfaces ?? [] : interfaces(name); return `${name}${!permanent && (held.length || zone.sources?.length) ? ' (active)' : ''}\n  target: ${zone.target ?? 'default'}\n  icmp-block-inversion: no\n  interfaces: ${held.join(' ')}\n  sources: ${(zone.sources ?? []).join(' ')}\n  services: ${[...zone.services].sort().join(' ')}\n  ports: ${[...zone.ports].sort(comparePorts).join(' ')}\n  protocols: ${name === 'nm-shared' ? 'icmp ipv6-icmp' : ''}\n  forward: ${name === 'nm-shared' ? 'no' : 'yes'}\n  masquerade: ${zone.masquerade ? 'yes' : 'no'}\n  forward-ports: \n  source-ports: \n  icmp-blocks: \n  rich rules: \n${(zone.rich ?? []).map(rule => `\t${rule}\n`).join('')}`; };
  if (verb === 'list-all-zones') { ctx.out(Object.keys(zones).sort().map(name => `${show(name)}\n`).join('')); return 0; }
  if (verb === 'info-zone') { if (!zones[first]) throw error(`INVALID_ZONE: ${first}`, 112); ctx.out(show(first)); return 0; }
  const zone = zones[chosen];
  if (!zone) throw error(`INVALID_ZONE: ${chosen}`, 112);
  if (verb === 'list-all') { ctx.out(show(chosen)); return 0; }
  if (verb === 'list-services') { ctx.out(`${[...zone.services].sort().join(' ')}\n`); return 0; }
  if (verb === 'list-ports') { ctx.out(`${[...zone.ports].sort(comparePorts).join(' ')}\n`); return 0; }
  if (verb === 'list-rich-rules') { ctx.out((zone.rich ?? []).map(rule => `${rule}\n`).join('')); return 0; }
  if (verb === 'list-interfaces') { ctx.out(`${(permanent ? zone.interfaces ?? [] : interfaces(chosen)).join(' ')}\n`); return 0; }
  if (verb === 'list-sources') { ctx.out(`${(zone.sources ?? []).join(' ')}\n`); return 0; }
  if (verb === 'get-target' || verb === 'set-target') {
    if (!permanent) throw say(`${red(ctx, `${usage}Option can be used only with --permanent.`)}\n`, 2);
    if (verb === 'get-target') { ctx.out(`${zone.target ?? 'default'}\n`); return 0; }
    if (!['default', 'ACCEPT', 'DROP', 'REJECT', '%%REJECT%%'].includes(first)) throw error(`INVALID_TARGET: '${first}'`, 110);
    zone.target = first === 'REJECT' ? '%%REJECT%%' : first as Zone['target']; saveZones(m); return done();
  }
  if (verb === 'add-masquerade' || verb === 'remove-masquerade') { zone.masquerade = verb === 'add-masquerade'; if (permanent) saveZones(m); return done(); }
  if (verb === 'query-masquerade') { ctx.out(zone.masquerade ? 'yes\n' : 'no\n'); return zone.masquerade ? 0 : 1; }
  // add-, remove- and query- of a list
  const [act, kind] = verb.split(/-(.*)/s), words = own.map(([, text]) => text);
  const list = kind === 'service' ? zone.services : kind === 'port' ? zone.ports : kind === 'rich-rule' ? zone.rich ??= [] : kind === 'source' ? zone.sources ??= [] : zone.interfaces ??= [];
  let status = 0;
  for (let word of words) {
    if (kind === 'service' && act !== 'query' && !SERVICE_PORTS[word]) throw error(permanent && act === 'add' ? `INVALID_SERVICE: Zone '${chosen}': '${word}' not among existing services` : `INVALID_SERVICE: ${word}`, 101);
    if (kind === 'port') {
      const [range, proto] = word.split('/');
      if (!proto) throw error('INVALID_PORT: bad port (most likely missing protocol), correct syntax is portid[-portid]/protocol', 102);
      if (!/^\d+(-\d+)?$/.test(range) || range.split('-').some(port => Number(port) > 65535)) throw error(`INVALID_PORT: ${range}`, 102);
      if (!['tcp', 'udp', 'sctp', 'dccp'].includes(proto)) throw error(`INVALID_PROTOCOL: '${proto}' not in {'tcp'|'udp'|'sctp'|'dccp'}`, 103);
    }
    if (kind === 'rich-rule') {
      if (!/^rule(\s|$)/.test(word)) throw error(`INVALID_RULE: rule has to start with 'rule'`.replace("rule has to start with 'rule'", word), 122);
      // Kept the way firewalld writes it: values in quotes, the family first.
      word = word.trim().replace(/(\w[\w-]*)=(?:"([^"]*)"|'([^']*)'|(\S+))/g, (_, key: string, a?: string, b?: string, c?: string) => `${key}="${a ?? b ?? c}"`).replace(/\s+/g, ' ');
    }
    if (kind === 'source' && !isIp(word.split('/')[0])) throw error(`INVALID_ADDR: ${word}`, 105);
    if (act === 'change') { for (const other of Object.values(zones)) other.interfaces = other.interfaces?.filter(name => name !== word); (zone.interfaces ??= []).push(word); continue; }
    const had = kind === 'interface' && !permanent ? interfaces(chosen).includes(word) : list.includes(word), shown = kind === 'port' ? word.replace('/', ':') : word;
    if (act === 'query') { ctx.out(had ? 'yes\n' : 'no\n'); status = had ? 0 : 1; continue; }
    if (act === 'add') {
      if (had) warn(permanent ? `ALREADY_ENABLED: ${shown}` : `ALREADY_ENABLED: '${shown}' already in '${chosen}'`);
      else {
        if ((kind === 'interface' || kind === 'source') && Object.entries(zones).some(([name, other]) => name !== chosen && (kind === 'interface' ? other.interfaces : other.sources)?.includes(word))) throw error(`ZONE_CONFLICT: '${word}' already bound to a zone`, 27);
        list.push(word);
        const seconds = parseSeconds(value('timeout'));
        if (seconds && !permanent) m.at(m.now() + seconds * 1000, () => { const live = firewall(m).now[chosen]; if (kind === 'service') live.services = live.services.filter(entry => entry !== word); else if (kind === 'port') live.ports = live.ports.filter(entry => entry !== word); else if (kind === 'rich-rule') live.rich = live.rich?.filter(entry => entry !== word); });
      }
    } else if (!had) warn(permanent ? `NOT_ENABLED: ${shown}` : `NOT_ENABLED: '${shown}' not in '${chosen}'`);
    else list.splice(list.indexOf(word), 1);
  }
  if (act === 'query') return status;
  if (permanent) saveZones(m);
  return done();
}
const parseSeconds = (text?: string) => { const found = /^(\d+)([smh]?)$/.exec(text ?? ''); return found ? Number(found[1]) * ({ m: 60, h: 3600 } as Record<string, number>)[found[2]] || Number(found[1]) : 0; };
const zoneOf = (fw: Firewall, dev: string) => Object.keys(fw.now).find(name => fw.now[name].interfaces?.includes(dev)) ?? fw.zone;
// /etc/firewalld: the default zone, and a file for each zone that differs from the shipped one.
function saveZones(m: Machine) {
  const fw = firewall(m);
  m.put('/etc/firewalld/firewalld.conf', `# firewalld config file （練習用に短くしてあります）\n\n# default zone\n# The default zone used if an empty zone string is used.\n# Default: public\nDefaultZone=${fw.zone}\n\nLogDenied=off\nFirewallBackend=nftables\n`);
  for (const [name, zone] of Object.entries(fw.saved)) {
    if (ZONES[name] && JSON.stringify(ZONES[name]) === JSON.stringify(zone) && !m.fs.has(`/etc/firewalld/zones/${name}.xml`)) continue;
    m.put(`/etc/firewalld/zones/${name}.xml`, `<?xml version="1.0" encoding="utf-8"?>\n<zone${zone.target && zone.target !== 'default' ? ` target="${zone.target}"` : ''}>\n  <short>${name[0].toUpperCase()}${name.slice(1)}</short>\n${(zone.interfaces ?? []).map(dev => `  <interface name="${dev}"/>\n`).join('')}${(zone.sources ?? []).map(from => `  <source address="${from}"/>\n`).join('')}${zone.services.map(service => `  <service name="${service}"/>\n`).join('')}${zone.ports.map(port => `  <port port="${port.split('/')[0]}" protocol="${port.split('/')[1]}"/>\n`).join('')}${zone.masquerade ? '  <masquerade/>\n' : ''}  <forward/>\n</zone>\n`);
  }
}

// iptables, nft: only a look at what the tools above have set.
const CHAINS = ['INPUT', 'FORWARD', 'OUTPUT'];
const NOTE = (ctx: Ctx) => ctx.err(`${ctx.name}: ${firewall(ctx.m).kind === 'ufw' ? 'ufw' : 'firewalld'} が作る規則はとても長いので、この練習用の環境では表示しません。規則は ${firewall(ctx.m).kind === 'ufw' ? 'ufw status verbose' : 'firewall-cmd --list-all'} で見られます。\n`);
programs({
  ufw, 'firewall-cmd': quietly,
  iptables(ctx, args) {
    const flags = args.filter(arg => arg.startsWith('-')).join(' '), chain = args.find(arg => !arg.startsWith('-'));
    if (/^(-V|--version)$/.test(flags)) { ctx.out('iptables v1.8.10 (nf_tables)\n'); return 0; }
    if (!args.length) throw say("iptables v1.8.10 (nf_tables): no command specified\nTry `iptables -h' or 'iptables --help' for more information.\n", 2);
    if (!root(ctx)) throw say('iptables v1.8.10 (nf_tables): Could not fetch rule set generation id: Permission denied (you must be root)\n\n', 4);
    if (!/-(L|-list|S|[nv]*L[nv]*)/.test(flags) || /-[AIDFPXN]\b/.test(flags)) throw cannot(ctx, args[0]);
    if (running(ctx.m, firewall(ctx.m))) { NOTE(ctx); return 2; }
    if (chain && !CHAINS.includes(chain)) throw say(`iptables: No chain/target/match by that name.\n`);
    if (args.includes('-S')) { ctx.out(CHAINS.filter(name => !chain || name === chain).map(name => `-P ${name} ACCEPT\n`).join('')); return 0; }
    ctx.out(CHAINS.filter(name => !chain || name === chain).map(name => `Chain ${name} (policy ACCEPT${/v/.test(flags) ? ' 0 packets, 0 bytes' : ''})\n${/line/.test(flags) ? 'num  ' : ''}${/v/.test(flags.replace(/--\S+/g, '')) ? ' pkts bytes target     prot opt in     out     source               destination         \n' : 'target     prot opt source               destination         \n'}`).join('\n'));
    return 0;
  },
  nft(ctx, args) {
    if (args[0] === '-v' || args[0] === '--version') { ctx.out('nftables v1.0.9 (Old Doc Yak #3)\n'); return 0; }
    if (args.join(' ') !== 'list ruleset' && args.join(' ') !== 'list tables') throw cannot(ctx, args.join(' ') || 'nft');
    if (!root(ctx)) throw say('Operation not permitted (you must be root)\n');
    if (running(ctx.m, firewall(ctx.m))) { NOTE(ctx); return 2; }
    return 0;
  },
});
sbin('ufw', 'iptables', 'nft');
only('ubuntu', 'ufw'); only('rhel', 'firewall-cmd');
UNIT_CHECKS['firewalld.service'] = (m, _unit, action) => { const fw = firewall(m); if (fw.kind === 'firewalld' && Object.keys(fw.saved).length > 1) { if (action === 'start' || action === 'reload') fw.now = structuredClone(fw.saved); fw.on = true; } return null; };
ON_BOOT.push(m => { const fw = firewall(m); if (fw.kind === 'firewalld') fw.now = structuredClone(fw.saved); });
prepare(m => {
  const fw = firewall(m);
  if (fw.kind === 'firewalld') { fw.now = structuredClone(ZONES); fw.saved = structuredClone(ZONES); saveZones(m); m.fs.mkdirp('/etc/firewalld/zones'); return; }
  if (!m.fs.has('/etc/ufw/applications.d/openssh-server')) m.put('/etc/ufw/applications.d/openssh-server', '[OpenSSH]\ntitle=Secure shell server, an rshd replacement\ndescription=OpenSSH is a free implementation of the Secure Shell protocol.\nports=22/tcp\n');
  m.put('/etc/default/ufw', '# /etc/default/ufw （練習用に短くしてあります）\n\nIPV6=yes\nDEFAULT_INPUT_POLICY="DROP"\nDEFAULT_OUTPUT_POLICY="ACCEPT"\nDEFAULT_FORWARD_POLICY="DROP"\nDEFAULT_APPLICATION_POLICY="SKIP"\nMANAGE_BUILTINS=no\n');
  for (const name of ['before.rules', 'after.rules', 'before6.rules', 'after6.rules']) m.put(`/etc/ufw/${name}`, `# /etc/ufw/${name} （練習用に短くしてあります）\n*filter\nCOMMIT\n`, { mode: 0o640 });
  saveUfw(m);
});
