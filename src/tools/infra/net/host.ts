// The computers of the practice network: a Windows 11, a Linux (Ubuntu) or a macOS command line with the network commands only.
import { globals, value, type Device, type DnsRecord } from './device.ts';
import { inNet, ip6Text, ipText, lengthOf, linkLocalOf, maskOf, networkOf, broadcastOf, parseIp, parseIp6 } from './ip.ts';
import type { Net } from './net.ts';
import { isNetwork, macOf } from './device.ts';

export interface HostTalk { net: Net; dev: Device; connect(user: string | null, dst: string, port: 22 | 23): string }
const colons = (mac: string, by = ':') => mac.match(/../g)!.join(by);
const me = (net: Net, dev: Device) => net.l3(dev)[0];
const gatewayOf = (dev: Device) => dev.spec.gateway ? parseIp(dev.spec.gateway) : dev.got.eth0?.gateway || null;
export const dnsOf = (dev: Device): number | null => dev.spec.dns ? parseIp(dev.spec.dns) : dev.got.eth0?.dns || (isNetwork(dev) ? parseIp(value(globals(dev), 'ip name-server') ?? '') : null);

// Asks the device's DNS server. A string: why there is no answer.
export function ask(net: Net, dev: Device, name: string, type: DnsRecord['type'] = 'A', at?: number): { server: number; records: DnsRecord[]; found: boolean } | string {
  const server = at ?? dnsOf(dev);
  if (server === null || server === 0) return 'none';
  const src = net.source(dev, server) ?? 0, result = net.exchange(dev, { src, dst: server, proto: 'udp', sport: 50000 + dev.index, dport: 53, ttl: 128 });
  if (!result.ok || !result.at?.spec.records) return 'timeout';
  const all = result.at.spec.records, out: DnsRecord[] = [];
  let wanted = name.toLowerCase().replace(/\.$/, '');
  if (/^\d+\.\d+\.\d+\.\d+$/.test(wanted)) { wanted = `${wanted.split('.').reverse().join('.')}.in-addr.arpa`; type = 'PTR'; }
  const found = all.some(r => r.name.toLowerCase() === wanted);
  for (let step = 0; step < 5; step++) {
    const hits = all.filter(r => r.name.toLowerCase() === wanted && r.type === type);
    if (hits.length) { out.push(...hits); break; }
    const alias = all.find(r => r.name.toLowerCase() === wanted && r.type === 'CNAME');
    if (!alias || type === 'CNAME') break;
    out.push(alias); wanted = alias.value.toLowerCase();
  }
  return { server, records: out, found };
}
export function resolveName(net: Net, dev: Device, text: string): number | null {
  const ip = parseIp(text);
  if (ip !== null) return ip;
  const answer = ask(net, dev, text);
  return typeof answer === 'string' ? null : parseIp(answer.records.find(r => r.type === 'A')?.value ?? '');
}
const ttlOf = (dev: Device | undefined, hops: number) => (dev && isNetwork(dev) ? 255 : dev?.spec.os === 'windows' ? 128 : 64) - Math.max(0, hops - 1);
// Each router up to the destination, as traceroute asks for them.
export function trace(net: Net, dev: Device, dst: number, src?: number): { hop: number | null; mark: string; end: boolean }[] {
  const out: { hop: number | null; mark: string; end: boolean }[] = [];
  for (let ttl = 1; ttl <= 30; ttl++) {
    const r = net.ping(dev, dst, src, ttl);
    if (r.ok) { out.push({ hop: dst, mark: '', end: true }); return out; }
    if (r.why === 'ttl' && r.from !== undefined) { out.push({ hop: r.from, mark: '', end: false }); continue; }
    if ((r.why === 'unreachable' || r.why === 'prohibited') && r.from !== undefined) { out.push({ hop: r.from, mark: r.why === 'prohibited' ? '!X' : '!H', end: true }); return out; }
    out.push({ hop: null, mark: '', end: false });
    if (out.length > 5 && out.slice(-4).every(x => x.hop === null)) return out;
  }
  return out;
}
const CUT = '（この先も同じ行が続くので、練習用の環境ではここで打ち切ります）';

export function hostPrompt(dev: Device): string { return dev.spec.os === 'windows' ? 'C:\\Users\\student>' : dev.spec.os === 'mac' ? `student@${dev.name} ~ % ` : `student@${dev.name}:~$ `; }
export function hostCommand(talk: HostTalk, line: string): string {
  const { net, dev } = talk, words = line.trim().split(/\s+/);
  if (words[0] === 'sudo') words.shift();
  const [command, ...args] = words, os = dev.spec.os ?? 'linux', i = me(net, dev);
  if (!command) return '';
  const name = command.toLowerCase().replace(/\.exe$/, '');
  if (name === 'ping') return ping(talk, args);
  if (name === (os === 'windows' ? 'tracert' : 'traceroute')) return traceroute(talk, args);
  if (name === 'nslookup') return nslookup(talk, args);
  if (name === 'ssh') { const target = args.find((a, k) => !a.startsWith('-') && args[k - 1] !== '-l') ?? '', at = target.lastIndexOf('@'), user = at >= 0 ? target.slice(0, at) : args[args.indexOf('-l') + 1] ?? 'student'; return target ? talk.connect(user, target.slice(at + 1), 22) : 'usage: ssh [-l login_name] destination'; }
  if (name === 'telnet') return args[0] ? talk.connect(null, args[0], 23) : 'usage: telnet host';
  if (name === 'hostname') return dev.name;
  if (name === 'curl') return curl(talk, args);
  if (name === 'arp') return arpTable(net, dev, args);
  if (name === 'help' || name === '?') return os === 'windows' ? '使えるコマンド: ipconfig, ping, tracert, arp -a, nslookup, route print, netsh interface ip set address, ssh, telnet, curl, hostname, cls' : os === 'mac' ? '使えるコマンド: ifconfig, ipconfig, networksetup, netstat -rn, ping, traceroute, arp -a, nslookup, ssh, telnet, curl, hostname, clear' : '使えるコマンド: ip, ping, traceroute, nslookup, dig, ssh, telnet, curl, hostname, clear';
  if (os === 'windows') {
    if (name === 'ipconfig') return ipconfig(talk, args);
    if (name === 'route' && args[0]?.toLowerCase() === 'print') return routePrint(net, dev);
    if (name === 'netsh') return netsh(talk, args, line);
    return `'${command}' は、内部コマンドまたは外部コマンド、\n操作可能なプログラムまたはバッチ ファイルとして認識されていません。`;
  }
  const up = i?.up, mac = colons(macOf(dev, 'eth0')), ll = ip6Text(linkLocalOf(macOf(dev, 'eth0')), false);
  if (os === 'mac') {
    if (name === 'ifconfig') return [`en0: flags=8863<UP,BROADCAST,SMART,RUNNING,SIMPLEX,MULTICAST> mtu 1500`, `\tether ${mac}`, up && `\tinet6 ${ll}%en0 prefixlen 64 secured scopeid 0x4`, i?.ip != null && `\tinet ${ipText(i.ip)} netmask 0x${maskOf(i.length).toString(16).padStart(8, '0')} broadcast ${ipText(broadcastOf(i.ip, i.length))}`, ...(i?.v6 ?? []).map(a => `\tinet6 ${ip6Text(a.ip, false)} prefixlen ${a.length}`), `\tstatus: ${up ? 'active' : 'inactive'}`].filter(Boolean).join('\n');
    if (name === 'ipconfig' && args[0] === 'getifaddr') return i?.ip != null ? ipText(i.ip) : '';
    if (name === 'ipconfig' && args[0] === 'getpacket') return dev.got.eth0 ? `op = BOOTREPLY\nyiaddr = ${ipText(dev.got.eth0.ip)}\nserver_identifier (ip): ${ipText(dev.got.eth0.server)}\nsubnet_mask (ip): ${ipText(maskOf(dev.got.eth0.length))}\nrouter (ip_mult): {${ipText(dev.got.eth0.gateway)}}\ndomain_name_server (ip_mult): {${ipText(dev.got.eth0.dns)}}` : '';
    if (name === 'netstat' && /r/.test(args[0] ?? '')) return ['Routing tables', '', 'Internet:', 'Destination        Gateway            Flags               Netif Expire', ...(gatewayOf(dev) ? [`default            ${ipText(gatewayOf(dev)!).padEnd(18)} UGScg                 en0`] : []), '127                127.0.0.1          UCS                   lo0', ...(i?.ip != null ? [`${ipText(networkOf(i.ip, i.length)).replace(/(\.0)+$/, '').padEnd(18)} link#4             UCS                   en0      !`] : [])].join('\n');
    if (name === 'scutil' && args[0] === '--dns') { const dns = dnsOf(dev); return dns ? `DNS configuration\n\nresolver #1\n  nameserver[0] : ${ipText(dns)}\n  if_index : 4 (en0)\n  flags    : Request A records, Request AAAA records\n  reach    : 0x00020002 (Reachable,Directly Reachable Address)` : 'No DNS configuration available'; }
    if (name === 'networksetup') {
      const [what, , ip, mask, gateway] = args;
      if (/^-getinfo$/i.test(what ?? '')) return [dev.spec.ip === 'dhcp' ? 'DHCP Configuration' : 'Manual Configuration', `IP address: ${i?.ip != null ? ipText(i.ip) : 'none'}`, `Subnet mask: ${i?.ip != null ? ipText(maskOf(i.length)) : '(null)'}`, `Router: ${gatewayOf(dev) ? ipText(gatewayOf(dev)!) : '(null)'}`, 'IPv6: Automatic', `Ethernet Address: ${mac}`].join('\n');
      if (/^-setmanual$/i.test(what ?? '')) return setAddress(net, dev, ip, mask, gateway) ? '' : '** Error: The parameters were not valid.';
      if (/^-setdhcp$/i.test(what ?? '')) { dhcp(net, dev); return ''; }
      if (/^-getdnsservers$/i.test(what ?? '')) return dev.spec.dns && dev.spec.ip !== 'dhcp' ? dev.spec.dns : `There aren't any DNS Servers set on ${ip ? args[1] : args[1] ?? 'Ethernet'}.`;
      if (/^-setdnsservers$/i.test(what ?? '')) { dev.spec.dns = ip; return ''; }
    }
    return `zsh: command not found: ${command}`;
  }
  const dns = dnsOf(dev);
  if (name === 'cat' && args[0] === '/etc/resolv.conf') return dns ? `nameserver ${ipText(dns)}` : '# No DNS servers known.';
  if (name === 'resolvectl' && (!args[0] || args[0] === 'status')) return ['Global', '       Protocols: -LLMNR -mDNS -DNSOverTLS DNSSEC=no/unsupported', '', 'Link 2 (eth0)', `    Current Scopes: ${dns ? 'DNS' : 'none'}`, '         Protocols: +DefaultRoute -LLMNR -mDNS -DNSOverTLS DNSSEC=no/unsupported', ...(dns ? [`Current DNS Server: ${ipText(dns)}`, `       DNS Servers: ${ipText(dns)}`] : [])].join('\n');
  if (name === 'resolvectl' && args[0] === 'dns') return `Global:\nLink 2 (eth0):${dns ? ` ${ipText(dns)}` : ''}`;
  if (name === 'ip') return ipCommand(talk, args);
  if (name === 'dig') return dig(talk, args);
  if (name === 'dhclient') { const renew = !args.includes('-r'); if (renew) dhcp(net, dev); else { delete dev.got.eth0; net.changed(); } return ''; }
  if (name === 'nc') { const [target, port] = args.filter(a => !a.startsWith('-')), ip = resolveName(net, dev, target ?? ''); if (ip === null) return `nc: getaddrinfo for host "${target}" port ${port}: Name or service not known`; const state = net.connect(dev, ip, Number(port)); return state === 'open' ? `Connection to ${target} ${port} port [tcp/*] succeeded!` : `nc: connect to ${target} port ${port} (tcp) failed: ${state === 'refused' ? 'Connection refused' : state === 'prohibited' ? 'No route to host' : 'Connection timed out'}`; }
  return `${command}: command not found`;
}
const dhcp = (net: Net, dev: Device) => { dev.spec.ip = 'dhcp'; delete dev.spec.gateway; delete dev.spec.dns; net.changed(); return net.lease(dev, 'eth0'); };
function setAddress(net: Net, dev: Device, ip = '', mask = '', gateway?: string): boolean {
  const a = parseIp(ip), m = parseIp(mask), length = m === null ? null : lengthOf(m);
  if (a === null || length === null || (gateway && gateway !== 'none' && parseIp(gateway) === null)) return false;
  const dns = dev.spec.dns ?? (dev.got.eth0?.dns ? ipText(dev.got.eth0.dns) : undefined);
  dev.spec.ip = `${ip}/${length}`; if (dns) dev.spec.dns = dns;
  if (gateway && gateway !== 'none') dev.spec.gateway = gateway; else delete dev.spec.gateway;
  delete dev.got.eth0; dev.arp = []; net.changed();
  return true;
}

function ping({ net, dev }: HostTalk, args: string[]): string {
  const os = dev.spec.os ?? 'linux', flag = os === 'windows' ? '-n' : '-c', at = args.findIndex(a => a.toLowerCase() === flag), count = Math.min(20, at >= 0 ? Number(args[at + 1]) || 4 : 4);
  const target = args.find((a, k) => !a.startsWith('-') && !(k > 0 && /^-[ncltwiW]$/.test(args[k - 1])));
  if (!target) return os === 'windows' ? '使用法: ping [-t] [-n 要求数] ターゲット名' : 'ping: usage error: Destination address required';
  const six = parseIp6(target.split('%')[0]);
  if (six !== null && target.includes(':')) {
    const r = net.ping6(dev, six, six >> 118n === 0x3fan ? 'eth0' : undefined), shown = ip6Text(six, false);
    if (os === 'windows') return [`\n${shown} に ping を送信しています 32 バイトのデータ:`, ...Array(count).fill(r.ok ? `${shown} からの応答: 時間 <1ms` : r.why === 'unreachable' || r.why === 'source' ? '宛先ネットワークに到達できません。' : '要求がタイムアウトしました。'), '', `${shown} の ping 統計:`, `    パケット数: 送信 = ${count}、受信 = ${r.ok ? count : 0}、損失 = ${r.ok ? 0 : count} (${r.ok ? 0 : 100}% の損失)、`].join('\n');
    return [`PING ${target}(${shown}) 56 data bytes`, ...(r.ok ? Array.from({ length: count }, (_, n) => `64 bytes from ${shown}: icmp_seq=${n + 1} ttl=${65 - r.hops.length} time=0.${512 + n * 13} ms`) : []), '', `--- ${target} ping statistics ---`, `${count} packets transmitted, ${r.ok ? count : 0} received, ${r.ok ? 0 : 100}% packet loss, time ${(count - 1) * 1024}ms`].join('\n');
  }
  const ip = resolveName(net, dev, target);
  if (ip === null) return os === 'windows' ? `ping 要求ではホスト ${target} が見つかりませんでした。ホスト名を確認してもう一度実行してください。` : `ping: ${target}: ${os === 'mac' ? 'Unknown host' : 'Name or service not known'}`;
  const shown = ipText(ip), named = target === shown, r = net.ping(dev, ip), i = me(net, dev), ttl = ttlOf(r.at, r.back?.hops.length ?? 1);
  for (let i = 1; i < Math.min(count, 5); i++) net.ping(dev, ip);
  if (os === 'windows') {
    const row = r.ok ? `${shown} からの応答: バイト数 =32 時間 <1ms TTL=${ttl}` : r.from !== undefined && r.at !== dev ? `${ipText(r.from)} からの応答: ${r.why === 'prohibited' ? '宛先ネットワークに到達できません。' : r.why === 'ttl' ? '転送中に TTL が期限切れになりました。' : '宛先ホストに到達できません。'}` : i?.ip == null || !i.up || r.why === 'source' ? 'PING: 転送に失敗しました。一般エラーです。' : inNet(ip, i.ip, i.length) || !net.segment(i).size ? `${ipText(i.ip)} からの応答: 宛先ホストに到達できません。` : r.at === dev ? `${ipText(i.ip)} からの応答: 宛先ホストに到達できません。` : '要求がタイムアウトしました。';
    const heard = r.ok || / からの応答/.test(row);
    return [`\n${named ? shown : `${target} [${shown}]`} に ping を送信しています 32 バイトのデータ:`, ...Array(count).fill(row), '', `${shown} の ping 統計:`, `    パケット数: 送信 = ${count}、受信 = ${heard ? count : 0}、損失 = ${heard ? 0 : count} (${heard ? 0 : 100}% の損失)、`, ...(r.ok ? ['ラウンド トリップの概算時間 (ミリ秒):', '    最小 = 0ms、最大 = 0ms、平均 = 0ms'] : [])].join('\n');
  }
  if (r.why === 'source' || !i?.up) return os === 'mac' ? `PING ${target} (${shown}): 56 data bytes\nping: sendto: No route to host` : 'ping: connect: Network is unreachable';
  const head = os === 'mac' ? `PING ${target} (${shown}): 56 data bytes` : `PING ${target} (${shown}) 56(84) bytes of data.`;
  const rows = Array.from({ length: count }, (_, n) => r.ok ? `64 bytes from ${shown}: icmp_seq=${n + (os === 'mac' ? 0 : 1)} ttl=${ttl} time=0.${412 + n * 17} ms` : r.from !== undefined && r.at !== dev ? `From ${ipText(r.from)} icmp_seq=${n + 1} ${r.why === 'prohibited' ? 'Packet filtered' : r.why === 'ttl' ? 'Time to live exceeded' : 'Destination Host Unreachable'}` : r.at === dev && os === 'linux' ? `From ${ipText(i.ip!)} icmp_seq=${n + 1} Destination Host Unreachable` : os === 'mac' ? n < count - 1 ? `Request timeout for icmp_seq ${n}` : '' : '').filter(Boolean);
  const errors = !r.ok && rows.some(text => text.startsWith('From'));
  return [head, ...rows, '', `--- ${target} ping statistics ---`, os === 'mac' ? `${count} packets transmitted, ${r.ok ? count : 0} packets received, ${r.ok ? '0.0' : '100.0'}% packet loss` : `${count} packets transmitted, ${r.ok ? count : 0} received, ${errors ? `+${count} errors, ` : ''}${r.ok ? 0 : 100}% packet loss, time ${(count - 1) * 1024}ms`].join('\n');
}
function traceroute({ net, dev }: HostTalk, args: string[]): string {
  const os = dev.spec.os ?? 'linux', target = args.find(a => !a.startsWith('-')) ?? '', ip = resolveName(net, dev, target);
  if (ip === null) return os === 'windows' ? `ターゲット システム名 ${target} を解決できません。` : `traceroute: unknown host ${target}`;
  const hops = trace(net, dev, ip), done = hops.at(-1)?.end;
  if (os === 'windows') return [`\n${target === ipText(ip) ? '' : `${target} [`}${ipText(ip)}${target === ipText(ip) ? '' : ']'} へのルートをトレースしています。経由するホップ数は最大 30 です\n`, ...hops.map((h, n) => h.hop === null ? `${String(n + 1).padStart(3)}     *        *        *     要求がタイムアウトしました。` : h.mark ? `${String(n + 1).padStart(3)}  ${ipText(h.hop)}  レポート: 宛先${h.mark === '!X' ? 'ネットワーク' : 'ホスト'}に到達できません。` : `${String(n + 1).padStart(3)}    <1 ms    <1 ms    <1 ms  ${ipText(h.hop)} `), ...(done ? ['\nトレースを完了しました。'] : [CUT])].join('\n');
  return [`traceroute to ${target} (${ipText(ip)}), ${os === 'mac' ? '64 hops max, 40' : '30 hops max, 60'} byte packets`, ...hops.map((h, n) => `${String(n + 1).padStart(2)}  ${h.hop === null ? '* * *' : `${ipText(h.hop)} (${ipText(h.hop)})  0.4${n}1 ms${h.mark ? ` ${h.mark}` : ''}  0.3${n}8 ms${h.mark ? ` ${h.mark}` : ''}  0.3${n}2 ms${h.mark ? ` ${h.mark}` : ''}`}`), ...(done ? [] : [CUT])].join('\n');
}
function nslookup({ net, dev }: HostTalk, args: string[]): string {
  const win = dev.spec.os === 'windows', flag = args.find(a => /^-(q|type|query|querytype)=/i.test(a)), type = (flag?.split('=')[1].toUpperCase() ?? 'A') as DnsRecord['type'], [name, server] = args.filter(a => !a.startsWith('-'));
  if (!name) return '練習用の環境では「nslookup 名前」か「nslookup -type=mx 名前」の形で使えます。';
  const at = server ? parseIp(server) ?? resolveName(net, dev, server) ?? undefined : undefined, answer = ask(net, dev, name, type, at), dns = at ?? dnsOf(dev);
  if (typeof answer === 'string') return win ? `DNS request timed out.\n    timeout was 2 seconds.\nサーバー:  UnKnown\nAddress:  ${dns ? ipText(dns) : '(設定なし)'}\n\nDNS request timed out.\n    timeout was 2 seconds.\n*** UnKnown への要求がタイムアウトしました` : ';; connection timed out; no servers could be reached';
  const host = net.data.devices.flatMap(d => d.spec.records ?? []).find(r => r.type === 'PTR' && r.name === `${ipText(answer.server).split('.').reverse().join('.')}.in-addr.arpa`)?.value ?? 'UnKnown';
  const head = win ? [`サーバー:  ${host}`, `Address:  ${ipText(answer.server)}`, ''] : [`Server:\t\t${ipText(answer.server)}`, `Address:\t${ipText(answer.server)}#53`, ''];
  const real = answer.records.filter(r => r.type !== 'CNAME' || type === 'CNAME'), alias = answer.records.filter(r => r.type === 'CNAME');
  if (!answer.records.length) return [...head, win ? `*** ${host} が ${name} を見つけられません: ${answer.found ? 'No answer' : 'Non-existent domain'}`.replace(/が (.+) を見つけられません: No answer/, (_, n) => `に ${n} の ${type} レコードはありません`) : answer.found ? `*** Can't find ${name}: No answer` : `** server can't find ${name}: NXDOMAIN`].join('\n');
  if (type === 'MX') return [...head, ...real.map(r => { const [n, h] = r.value.split(' '); return win ? `${r.name}\tMX preference = ${n}, mail exchanger = ${h}` : `${r.name}\tmail exchanger = ${n} ${h}.`; })].join('\n');
  if (type === 'NS') return [...head, ...real.map(r => win ? `${r.name}\tnameserver = ${r.value}` : `${r.name}\tnameserver = ${r.value}.`)].join('\n');
  if (type === 'CNAME') return [...head, ...real.map(r => win ? `${r.name}\tcanonical name = ${r.value}` : `${r.name}\tcanonical name = ${r.value}.`)].join('\n');
  if (real[0]?.type === 'PTR') return win ? [...head, `名前:    ${real[0].value}`, `Address:  ${name}`].join('\n') : `${real[0].name}\tname = ${real[0].value}.`;
  const last = real[0]?.name ?? alias.at(-1)!.value;
  return win ? [...head, `名前:    ${last}`, real.length > 1 ? `Addresses:  ${real.map(r => r.value).join('\n          ')}` : `Address:  ${real[0]?.value ?? ''}`, ...(alias.length ? [`Aliases:  ${alias.map(r => r.name).join('\n          ')}`] : [])].join('\n')
    : [...head, ...alias.map(r => `${r.name}\tcanonical name = ${r.value}.`), ...real.flatMap(r => [`Name:\t${r.name}`, `Address: ${r.value}`])].join('\n');
}
function dig({ net, dev }: HostTalk, args: string[]): string {
  const server = args.find(a => a.startsWith('@'))?.slice(1), short = args.includes('+short'), reverse = args.includes('-x'), rest = args.filter(a => !/^[@+-]/.test(a)), type = (rest.find(a => /^(a|aaaa|mx|ns|cname|ptr)$/i.test(a))?.toUpperCase() ?? 'A') as DnsRecord['type'], name = rest.find(a => !/^(a|aaaa|mx|ns|cname|ptr)$/i.test(a)) ?? '';
  const answer = ask(net, dev, name, reverse ? 'PTR' : type, server ? parseIp(server) ?? undefined : undefined);
  if (typeof answer === 'string') return `;; communications error to ${ipText(dnsOf(dev) ?? 0)}#53: timed out\n;; no servers could be reached`;
  const dot = (r: DnsRecord) => /^(CNAME|NS|PTR|MX)$/.test(r.type) ? `${r.value}.` : r.value;
  if (short) return answer.records.map(dot).join('\n');
  return [`;; ->>HEADER<<- opcode: QUERY, status: ${answer.found ? 'NOERROR' : 'NXDOMAIN'}, id: 24680`, '', ';; QUESTION SECTION:', `;${name}.\t\t\tIN\t${type}`, '', ...(answer.records.length ? [';; ANSWER SECTION:', ...answer.records.map(r => `${r.name}.\t\t3600\tIN\t${r.type}\t${dot(r)}`), ''] : []), `;; SERVER: ${ipText(answer.server)}#53(${ipText(answer.server)}) (UDP)`].join('\n');
}
function curl({ net, dev }: HostTalk, args: string[]): string {
  const url = args.find(a => !a.startsWith('-')) ?? '', m = /^(?:(https?):\/\/)?([^/:]+)(?::(\d+))?/.exec(url), port = Number(m?.[3] ?? (m?.[1] === 'https' ? 443 : 80)), ip = m && resolveName(net, dev, m[2]);
  if (ip === null || !m) return `curl: (6) Could not resolve host: ${m?.[2] ?? url}`;
  const state = net.connect(dev, ip, port);
  return state === 'open' ? `<html><body><h1>It works! (${ipText(ip)}:${port})</h1></body></html>` : state === 'refused' ? `curl: (7) Failed to connect to ${m[2]} port ${port}: Connection refused` : `curl: (28) Failed to connect to ${m[2]} port ${port}: Connection timed out`;
}
function arpTable(net: Net, dev: Device, args: string[]): string {
  const i = me(net, dev), os = dev.spec.os;
  if (!args.length || !/a/.test(args[0])) return os === 'windows' ? '使用法: arp -a' : 'usage: arp -a';
  if (os === 'windows') return dev.arp.length ? ['', `インターフェイス: ${ipText(i.ip ?? 0)} --- 0xb`, '  インターネット アドレス 物理アドレス           種類', ...dev.arp.map(e => `  ${ipText(e.ip).padEnd(22)}${colons(e.mac, '-').padEnd(22)}動的        `)].join('\n') : 'ARP エントリが見つかりませんでした。';
  return dev.arp.map(e => `? (${ipText(e.ip)}) at ${colons(e.mac)} on ${os === 'mac' ? 'en0 ifscope' : '[ether] on eth0'} [ethernet]`.replace(' on [ether]', ' [ether]').replace(' [ethernet]', os === 'mac' ? ' [ethernet]' : '')).join('\n');
}
function ipconfig({ net, dev }: HostTalk, args: string[]): string {
  const flag = (args[0] ?? '').toLowerCase().replace('-', '/');
  if (flag === '/release') { delete dev.got.eth0; net.changed(); }
  else if (flag === '/renew') { if (dev.spec.ip !== 'dhcp') return '\nWindows IP 構成\n\nこの操作をイーサネットに対して実行できません。このアダプターは DHCP に対して有効になっていません。'; if (!net.lease(dev, 'eth0')) return '\nWindows IP 構成\n\nインターフェイス イーサネット の更新中にエラーが発生しました: DHCP サーバーに接続できません。要求がタイムアウトしました。'; }
  else if (flag === '/flushdns') return '\nWindows IP 構成\n\nDNS リゾルバー キャッシュは正常にフラッシュされました。';
  const i = me(net, dev), all = flag === '/all', lease = dev.spec.ip === 'dhcp' ? dev.got.eth0 : undefined, gateway = gatewayOf(dev), dns = dnsOf(dev), mac = macOf(dev, 'eth0');
  const row = (label: string, text: string) => `   ${label}: ${text}`;
  if (!i?.up) return ['', 'Windows IP 構成', '', '', 'イーサネット アダプター イーサネット:', '', row('メディアの状態. . . . . . . . . . . .', 'メディアは接続されていません'), row('接続固有の DNS サフィックス . . . . .', '')].join('\n');
  // Without an answer from a DHCP server Windows gives itself an address.
  const auto = i.ip === null, own = i.ip !== null ? ipText(i.ip) : `169.254.${20 + dev.index}.${100 + dev.index}`;
  return ['', 'Windows IP 構成', '', ...(all ? [row('ホスト名. . . . . . . . . . . . . . . .', dev.name), row('プライマリ DNS サフィックス . . . . .', ''), ''] : []), '', 'イーサネット アダプター イーサネット:', '', row('接続固有の DNS サフィックス . . . . .', lease?.domain ?? ''), ...(all ? [row('説明. . . . . . . . . . . . . . . . . .', 'Ethernet Adapter'), row('物理アドレス. . . . . . . . . . . . . .', colons(mac, '-').toUpperCase()), row('DHCP 有効 . . . . . . . . . . . . . .', dev.spec.ip === 'dhcp' ? 'はい' : 'いいえ'), row('自動構成有効. . . . . . . . . . . . . .', 'はい')] : []),
    ...i.v6.map(a => row('IPv6 アドレス . . . . . . . . . . . .', ip6Text(a.ip, false))), row('リンクローカル IPv6 アドレス. . . . .', `${ip6Text(i.ll!, false)}%11`), row(auto ? '自動構成 IPv4 アドレス. . . . . . . .' : 'IPv4 アドレス . . . . . . . . . . . .', own), row('サブネット マスク . . . . . . . . . .', auto ? '255.255.0.0' : ipText(maskOf(i.length))), row('デフォルト ゲートウェイ . . . . . . .', gateway ? ipText(gateway) : ''),
    ...(all ? [...(lease ? [row('DHCP サーバー . . . . . . . . . . . .', ipText(lease.server))] : []), row('DNS サーバー. . . . . . . . . . . . . .', dns ? ipText(dns) : '')] : [])].join('\n');
}
function routePrint(net: Net, dev: Device): string {
  const i = me(net, dev), gateway = gatewayOf(dev), rows: string[][] = [];
  if (gateway) rows.push(['0.0.0.0', '0.0.0.0', ipText(gateway), ipText(i.ip ?? 0), '25']);
  if (i?.ip != null) rows.push([ipText(networkOf(i.ip, i.length)), ipText(maskOf(i.length)), 'リンク上', ipText(i.ip), '281'], [ipText(i.ip), '255.255.255.255', 'リンク上', ipText(i.ip), '281']);
  return ['===========================================================================', 'IPv4 ルート テーブル', '===========================================================================', 'アクティブ ルート:', 'ネットワーク宛先        ネットマスク          ゲートウェイ       インターフェイス  メトリック', ...rows.map(([a, b, c, d, e]) => `${a.padStart(17)} ${b.padStart(16)} ${c.padStart(c === 'リンク上' ? 12 : 16)} ${d.padStart(16)} ${e.padStart(6)}`)].join('\n');
}
function netsh({ net, dev }: HostTalk, args: string[], line: string): string {
  const rest = line.replace(/"[^"]*"/, 'NIC').trim().split(/\s+/).slice(1).join(' ').replace(/(name|source|addr|address|mask|gateway)=/gi, '');
  const m = /^interface (?:ip|ipv4) set address \S+ (?:static (\S+) (\S+)(?: (\S+))?|(dhcp))$/i.exec(rest), d = /^interface (?:ip|ipv4) set dns(?:servers)? \S+ static (\S+)/i.exec(rest);
  if (d) { dev.spec.dns = d[1]; return ''; }
  if (!m) return '練習用の環境では、次の形で使えます。\nnetsh interface ip set address "イーサネット" static IPアドレス マスク ゲートウェイ\nnetsh interface ip set address "イーサネット" dhcp';
  if (m[4]) { dhcp(net, dev); return ''; }
  void args;
  return setAddress(net, dev, m[1], m[2], m[3]) ? '' : 'パラメーターが間違っています。';
}
function ipCommand({ net, dev }: HostTalk, args: string[]): string {
  const flags = args.filter(a => a.startsWith('-')), [what = '', verb = 'show', ...rest] = args.filter(a => !a.startsWith('-')), i = me(net, dev), mac = colons(macOf(dev, 'eth0')), is = (word: string) => what !== '' && word.startsWith(what);
  const state = i?.up ? 'UP' : 'DOWN', ll = ip6Text(linkLocalOf(macOf(dev, 'eth0')), false), gateway = gatewayOf(dev);
  if (is('address') && /^(show|s|list|ls|eth0|dev)/.test(verb)) {
    if (flags.includes('-br')) return [`lo               UNKNOWN        127.0.0.1/8 ::1/128 `, `eth0             ${state.padEnd(14)} ${i?.ip != null ? `${ipText(i.ip)}/${i.length} ` : ''}${(i?.v6 ?? []).map(a => `${ip6Text(a.ip, false)}/${a.length} `).join('')}${i?.up ? `${ll}/64 ` : ''}`].join('\n');
    return ['1: lo: <LOOPBACK,UP,LOWER_UP> mtu 65536 qdisc noqueue state UNKNOWN group default qlen 1000', '    link/loopback 00:00:00:00:00:00 brd 00:00:00:00:00:00', '    inet 127.0.0.1/8 scope host lo', '       valid_lft forever preferred_lft forever', `2: eth0: <${i?.up ? 'BROADCAST,MULTICAST,UP,LOWER_UP' : 'NO-CARRIER,BROADCAST,MULTICAST,UP'}> mtu 1500 qdisc fq_codel state ${state} group default qlen 1000`, `    link/ether ${mac} brd ff:ff:ff:ff:ff:ff`, ...(i?.ip != null ? [`    inet ${ipText(i.ip)}/${i.length} brd ${ipText(broadcastOf(i.ip, i.length))} scope global ${dev.spec.ip === 'dhcp' ? 'dynamic ' : ''}eth0`, `       valid_lft ${dev.spec.ip === 'dhcp' ? '86212sec preferred_lft 86212sec' : 'forever preferred_lft forever'}`] : []), ...(i?.v6 ?? []).flatMap(a => [`    inet6 ${ip6Text(a.ip, false)}/${a.length} scope global `, '       valid_lft forever preferred_lft forever']), ...(i?.up ? [`    inet6 ${ll}/64 scope link `, '       valid_lft forever preferred_lft forever'] : [])].join('\n');
  }
  if (is('address')) {
    const [ip, size] = (rest[0] ?? '').split('/');
    if (verb === 'add') { if (parseIp(ip ?? '') === null || !size) return 'Error: any valid prefix is expected rather than "' + (rest[0] ?? '') + '".'; const old = dev.spec.gateway; setAddress(net, dev, ip, ipText(maskOf(Number(size))), old); return ''; }
    if (verb.startsWith('del') || verb === 'flush') { delete dev.spec.ip; delete dev.spec.gateway; delete dev.got.eth0; net.changed(); return ''; }
  }
  if (is('route')) {
    if (verb === 'add' || verb === 'replace') { const via = rest[rest.indexOf('via') + 1]; if (rest[0] !== 'default' || parseIp(via ?? '') === null) return '練習用の環境では「ip route add default via ゲートウェイ」の形で使えます。'; if (i?.ip == null || !inNet(parseIp(via)!, i.ip, i.length)) return 'Error: Nexthop has invalid gateway.'; if (gateway && verb === 'add') return 'RTNETLINK answers: File exists'; dev.spec.gateway = via; net.changed(); return ''; }
    if (verb.startsWith('del')) { if (!gateway) return 'RTNETLINK answers: No such process'; delete dev.spec.gateway; if (dev.got.eth0) dev.got.eth0.gateway = 0; net.changed(); return ''; }
    return [gateway && i?.up ? `default via ${ipText(gateway)} dev eth0 ${dev.spec.ip === 'dhcp' ? `proto dhcp src ${ipText(i.ip!)} metric 100 ` : 'proto static '}` : null, i?.ip != null && i.up ? `${ipText(networkOf(i.ip, i.length))}/${i.length} dev eth0 proto kernel scope link src ${ipText(i.ip)} ` : null].filter(Boolean).join('\n');
  }
  if (is('neighbour') || is('neighbor')) return dev.arp.map(e => `${ipText(e.ip)} dev eth0 lladdr ${colons(e.mac)} REACHABLE `).join('\n');
  if (is('link')) return `2: eth0: <${i?.up ? 'BROADCAST,MULTICAST,UP,LOWER_UP' : 'NO-CARRIER,BROADCAST,MULTICAST,UP'}> mtu 1500 qdisc fq_codel state ${state} mode DEFAULT group default qlen 1000\n    link/ether ${mac} brd ff:ff:ff:ff:ff:ff`;
  return `Object "${what}" is unknown, try "ip help".`;
}
