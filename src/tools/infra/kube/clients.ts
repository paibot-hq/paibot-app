// The programs in a container that go out on the network: nslookup, dig, wget (busybox's), curl, nc, ping. `ask` works out what one prints and how long it took,
// without waiting and without writing: whoever runs it does (`outside` in ./pod-shell.ts, for `kubectl exec`, a container's own script and the probes).
import type { Cluster, Thing } from './cluster.ts';
import { addressesOf, lookup, query, resolvOf, type Answer, type Record as Line } from './dns.ts';
import { connect, localhost, replyOf, type Reply } from './traffic.ts';

export interface Got { status: number; took: number; out: string; err: string;
  // A file it writes, and the address it asked.
  into?: { path: string; text: string }; asked?: string }
const got = (status: number, out = '', err = '', took = 0): Got => ({ status, took, out, err }), isIp = (text: string) => /^\d+(\.\d+){3}$/.test(text);
class Odd extends Error {}
// Options into a map: `valued` are those that take a value, `alone` those that do not; others are told.
function read(name: string, args: string[], valued: Record<string, string>, alone: Record<string, string>) {
  const set: Record<string, string[]> = {}, words: string[] = [], put = (key: string, value: string) => { (set[key] ??= []).push(value); };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith('--')) {
      const [key, value] = arg.slice(2).split(/=(.*)/s);
      if (Object.values(valued).includes(key)) put(key, value ?? args[++i] ?? ''); else if (Object.values(alone).includes(key)) put(key, 'true'); else throw new Odd(`${name}: ${arg}`);
    } else if (/^-./.test(arg)) for (let j = 1; j < arg.length; j++) {
      const c = arg[j];
      if (valued[c]) { put(valued[c], arg.slice(j + 1) || args[++i] || ''); break; }
      if (!alone[c]) throw new Odd(`${name}: -${c}`);
      put(alone[c], 'true');
    } else words.push(arg);
  }
  return { words, of: (key: string) => set[key]?.at(-1), all: (key: string) => set[key] ?? [], on: (key: string) => key in set };
}
interface Url { secure: boolean; host: string; port: number; path: string }
const urlOf = (text: string): Url | null => { const m = /^(?:(https?):\/\/)?([^/:?]+)(?::(\d+))?([/?].*)?$/i.exec(text); return m && Number(m[3] ?? 80) < 65536 ? { secure: m[1]?.toLowerCase() === 'https', host: m[2], port: Number(m[3] ?? (m[1]?.toLowerCase() === 'https' ? 443 : 80)), path: m[4] ? m[4].startsWith('/') ? m[4] : `/${m[4]}` : '/' } : null; };
type Way = { ip: string; dns?: undefined } | { ip?: undefined; dns: Answer };
const wayTo = (k: Cluster, pod: Thing, host: string): Way => { if (localhost(host)) return { ip: '127.0.0.1' }; if (isIp(host)) return { ip: host }; const found = lookup(k, pod, host), [ip] = addressesOf(found); return ip ? { ip } : { dns: found }; };
function page(k: Cluster, pod: Thing, ip: string, url: Url, method: string, headers: [string, string][]): Reply {
  const link = connect(k, ip, url.port, pod), host = headers.find(([key]) => /^host$/i.test(key))?.[1] ?? `${url.host}${url.port === (url.secure ? 443 : 80) ? '' : `:${url.port}`}`;
  return link.error ? { error: link.error, ip } : replyOf(k, link, { method, path: url.path, host, headers: headers.filter(([key]) => !/^host$/i.test(key)), source: link.source, secure: url.secure }, pod);
}
const moved = (url: Url, to: string): Url => urlOf(/^https?:/.test(to) ? to : `${url.secure ? 'https' : 'http'}://${url.host}:${url.port}${to}`)!;
const header = (text: string): [string, string] => { const [key, value] = text.split(/:\s*(.*)/s); return [key, value ?? '']; };
// How long one waits for a connection that nobody answers, when it is not told: shorter here than the two minutes of a real one.
const PATIENCE = 5, NAMELESS = 10;

function wget(k: Cluster, pod: Thing, args: string[]): Got {
  const { words, of, all, on } = read('wget', args, { O: 'output-document', T: 'timeout', t: 'tries', U: 'user-agent', P: 'directory-prefix', Y: 'proxy', o: 'output-file', '': 'header', ' ': 'post-data' }, { q: 'quiet', S: 'server-response', c: 'continue', '': 'spider', ' ': 'no-check-certificate' });
  if (!words[0]) return got(1, '', "BusyBox v1.37.0 multi-call binary.\n\nUsage: wget [-cqS] [--spider] [-O FILE] [-o LOGFILE] [--header STR]\n\t[--post-data STR | --post-file FILE] [-Y on/off]\n\t[--no-check-certificate] [-P DIR] [-U AGENT] [-T SEC] URL...\n");
  let url = urlOf(words[0]), took = 0;
  if (!url) return got(1, '', `wget: bad port '${words[0].replace(/^.*:/, '')}'\n`);
  let err = '';
  for (let hops = 0; ; hops++) {
    const { host, port } = url, shown = `${host}${port === (url.secure ? 443 : 80) ? '' : `:${port}`}`, way = wayTo(k, pod, host), asked = `${host}:${port}`;
    if (way.dns) return { ...got(1, '', `${err}wget: bad address '${shown}'\n`, took + (way.dns.status === 'TIMEOUT' ? NAMELESS : 0)), asked };
    if (!on('quiet')) err += `Connecting to ${shown} (${way.ip}:${port})\n`;
    const reply = page(k, pod, way.ip!, url, of('post-data') !== undefined ? 'POST' : 'GET', [...all('header').map(header), ['User-Agent', of('user-agent') ?? 'Wget']]), patience = Number(of('timeout') ?? PATIENCE);
    if ('error' in reply) return { ...(reply.error === 'timeout' ? got(1, '', `${err}wget: download timed out\n`, took + patience) : got(1, '', `${err}wget: ${reply.error === 'tls' ? 'error getting response: Connection reset by peer' : `can't connect to remote host (${way.ip}): Connection refused`}\n`, took)), asked };
    if (reply.wait) { if (reply.wait > patience && of('timeout')) return { ...got(1, '', `${err}wget: download timed out\n`, took + patience), asked }; took += reply.wait; }
    if (url.secure && !on('no-check-certificate')) err += 'wget: note: TLS certificate validation not implemented\n';
    if (on('server-response')) err += `  HTTP/1.1 ${reply.status} ${reply.reason}\n${reply.headers.map(([key, value]) => `  ${key}: ${value}\n`).join('')}  \n`;
    const next = reply.headers.find(([key]) => key === 'Location')?.[1];
    if (next && reply.status < 400 && hops < 5) { url = moved(url, next); continue; }
    if (reply.status >= 400) return { ...got(1, '', `${err}wget: server returned error: HTTP/1.1 ${reply.status} ${reply.reason}\n`, took), asked };
    if (on('spider')) return { ...got(0, '', `${err}${on('quiet') ? '' : 'remote file exists\n'}`, took), asked };
    const to = of('output-document') ?? (url.path.replace(/\?.*$/, '').split('/').pop() || 'index.html'), size = reply.page.length, bar = (name: string) => `${name.padEnd(21)}100% |********************************| ${String(size).padStart(5)}  0:00:00 ETA\n`;
    if (!on('quiet')) err += to === '-' ? `writing to stdout\n${bar('-')}written to stdout\n` : `saving to '${to}'\n${bar(to.split('/').pop()!)}'${to}' saved\n`;
    return { ...got(0, to === '-' ? reply.page : '', err, took), asked, ...(to !== '-' && { into: { path: of('directory-prefix') && !to.includes('/') ? `${of('directory-prefix')}/${to}` : to, text: reply.page } }) };
  }
}

const CURL = 'curl/8.14.1';
function curl(k: Cluster, pod: Thing, args: string[]): Got {
  const { words, of, all, on } = read('curl', args, { o: 'output', w: 'write-out', m: 'max-time', H: 'header', X: 'request', d: 'data', A: 'user-agent', ' ': 'connect-timeout', '': 'resolve', '1': 'retry', '2': 'cacert', '3': 'url', u: 'user', '4': 'retry-delay' }, { s: 'silent', S: 'show-error', v: 'verbose', i: 'include', I: 'head', k: 'insecure', L: 'location', f: 'fail', O: 'remote-name', '': 'compressed', N: 'no-buffer', g: 'globoff' });
  if (on('user')) throw new Odd('curl: --user');
  const first = words[0] ?? of('url');
  if (!first) return got(2, '', "curl: (2) no URL specified\ncurl: try 'curl --help' or 'curl --manual' for more information\n");
  let url = urlOf(first), took = 0, err = '', out = '';
  const quiet = on('silent') && !on('show-error'), chat = (text: string) => { if (on('verbose')) err += text; };
  const most = Number(of('max-time') ?? Infinity), knock = Math.min(most, Number(of('connect-timeout') ?? Infinity)), total = () => took + 0.002;
  const after = (code: number, size: number, ip = '') => (of('write-out') ?? '').replace(/%\{(\w+)\}/g, (_, key: string) => ({ http_code: String(code).padStart(3, '0'), response_code: String(code).padStart(3, '0'), size_download: String(size), time_total: total().toFixed(6), time_connect: '0.000512', time_namelookup: '0.000318', remote_ip: ip, remote_port: String(url!.port), url_effective: `${url!.secure ? 'https' : 'http'}://${url!.host}${url!.path}`, num_redirects: '0', exitcode: '0', scheme: url!.secure ? 'HTTPS' : 'HTTP' } as Record<string, string>)[key] ?? '').replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/%%/g, '%');
  const fail = (code: number, message: string): Got => got(code, out + after(0, 0), `${err}${quiet ? '' : `curl: (${code}) ${message}\n`}`, took);
  if (!url) return got(3, '', 'curl: (3) URL rejected: Port number was not a decimal number between 0 and 65535\n');
  const headers = [...all('header').map(header)], body = all('data').join('&'), method = of('request') ?? (on('head') ? 'HEAD' : on('data') ? 'POST' : 'GET');
  for (let hops = 0; ; hops++) {
    const { host, port, secure } = url, asked = `${host}:${port}`, put = all('resolve').map(one => /^([^:]+):(\d+):([\d.]+)$/.exec(one)).find(m => m?.[1] === host && Number(m[2]) === port)?.[3], way: Way = put ? { ip: put } : wayTo(k, pod, host);
    if (way.dns) { const slow = way.dns.status === 'TIMEOUT'; took += slow ? Math.min(knock, NAMELESS) : 0; chat(`* Could not resolve host: ${host}\n* closing connection #0\n`); return { ...(slow && knock < NAMELESS ? fail(28, `Resolving timed out after ${knock * 1000} milliseconds`) : fail(6, `Could not resolve host: ${host}`)), asked }; }
    const { ip } = way;
    chat(`${isIp(host) ? '' : `* Host ${host}:${port} was resolved.\n* IPv6: ${localhost(host) ? '::1' : '(none)'}\n* IPv4: ${ip}\n`}*   Trying ${ip}:${port}...\n`);
    const reply = page(k, pod, ip!, url, method, [...headers, ...(headers.some(([key]) => /^user-agent$/i.test(key)) ? [] : [['User-Agent', of('user-agent') ?? CURL] as [string, string]]), ...(headers.some(([key]) => /^accept$/i.test(key)) ? [] : [['Accept', '*/*'] as [string, string]])]);
    if ('error' in reply) {
      if (reply.error === 'timeout') { const spent = Math.min(knock, PATIENCE); took += spent; chat(`* Connection timed out after ${spent * 1000 + 1} milliseconds\n* closing connection #0\n`); return { ...fail(28, knock === Infinity ? `Failed to connect to ${host} port ${port} after ${spent * 1000 + 1} ms: Could not connect to server` : `Connection timed out after ${spent * 1000 + 1} milliseconds`), asked }; }
      if (reply.error === 'tls') { chat(`* Connected to ${host} (${ip}) port ${port}\n* TLSv1.3 (OUT), TLS handshake, Client hello (1):\n* TLS connect error: error:0A0000C6:SSL routines::packet length too long\n* closing connection #0\n`); return { ...fail(35, 'TLS connect error: error:0A0000C6:SSL routines::packet length too long'), asked }; }
      chat(`* connect to ${ip} port ${port} from ${pod.status.podIP} port 41872 failed: Connection refused\n* Failed to connect to ${host} port ${port} after 0 ms: Could not connect to server\n* closing connection #0\n`);
      return { ...fail(7, `Failed to connect to ${host} port ${port} after 0 ms: Could not connect to server`), asked };
    }
    chat(`* Connected to ${host} (${ip}) port ${port}\n`);
    if (secure) {
      const { subject, issuer } = reply.cert ?? { subject: host, issuer: host }, why = subject === issuer ? 'self-signed certificate' : 'unable to get local issuer certificate';
      chat('* TLSv1.3 (OUT), TLS handshake, Client hello (1):\n* TLSv1.3 (IN), TLS handshake, Server hello (2):\n* TLSv1.3 (IN), TLS handshake, Certificate (11):\n');
      if (!reply.trusted && !on('insecure') && !on('cacert')) { chat(`* SSL certificate problem: ${why}\n* closing connection #0\n`); return { ...fail(60, `SSL certificate problem: ${why}\nMore details here: https://curl.se/docs/sslcerts.html\n\ncurl failed to verify the legitimacy of the server and therefore could not\nestablish a secure connection to it. To learn more about this situation and\nhow to fix it, please visit the webpage mentioned above.`), asked }; }
      chat(`* SSL connection using TLSv1.3 / TLS_AES_128_GCM_SHA256 / x25519 / RSASSA-PSS\n* Server certificate:\n*  subject: CN=${subject}\n*  issuer: CN=${issuer}\n`);
    }
    const hostLine = headers.find(([key]) => /^host$/i.test(key))?.[1] ?? `${host}${port === (secure ? 443 : 80) ? '' : `:${port}`}`;
    chat(`> ${method} ${url.path} HTTP/1.1\n> Host: ${hostLine}\n> User-Agent: ${of('user-agent') ?? CURL}\n> Accept: */*\n${headers.filter(([key]) => !/^(host|user-agent|accept)$/i.test(key)).map(([key, value]) => `> ${key}: ${value}\n`).join('')}${body ? `> Content-Length: ${body.length}\n` : ''}> \n* Request completely sent off\n`);
    if (reply.wait) { if (took + reply.wait > most) { took = most; return { ...fail(28, `Operation timed out after ${most * 1000} milliseconds with 0 bytes received`), asked }; } took += reply.wait; }
    const lines = [`HTTP/1.1 ${reply.status} ${reply.reason}`, ...reply.headers.map(([key, value]) => `${key}: ${value}`)], next = reply.headers.find(([key]) => key === 'Location')?.[1];
    chat(`${lines.map(line => `< ${line}\n`).join('')}< \n`);
    if (on('include') || on('head')) out += `${lines.join('\n')}\n\n`;
    if (next && on('location') && hops < 50) { chat(`* Ignoring the response-body\n* Connection #${hops} to host ${host} left intact\n`); url = moved(url, next); continue; }
    if (reply.status >= 400 && on('fail')) { const end = after(reply.status, 0, ip); return { ...got(22, end, `${err}${quiet ? '' : `curl: (22) The requested URL returned error: ${reply.status}\n`}`, took), asked }; }
    chat(`* Connection #${hops} to host ${host} left intact\n`);
    const text = method === 'HEAD' ? '' : reply.page, to = of('output') ?? (on('remote-name') ? url.path.split('/').pop() : undefined), file = to !== undefined && to !== '-', size = text.length;
    // Its table of progress, when the page does not go to the terminal.
    if (file && !on('silent')) err += `  % Total    % Received % Xferd  Average Speed   Time    Time     Time  Current\n                                 Dload  Upload   Total   Spent    Left  Speed\n100 ${String(size).padStart(5)}  100 ${String(size).padStart(5)}    0     0 ${String(size * 500).padStart(6)}      0 --:--:-- --:--:-- --:--:-- ${String(size * 500).padStart(5)}\n`;
    return { ...got(0, (file ? '' : out + text) + after(reply.status, size, ip), err, took), asked, ...(file && { into: { path: to!, text: out + text } }) };
  }
}

// Asking for names
const server = (pod: Thing, args: string[]) => args.find(one => one.startsWith('@'))?.slice(1) ?? resolvOf(pod).servers[0] ?? '127.0.0.1';
const backwards = (ip: string) => `${ip.split('.').reverse().join('.')}.in-addr.arpa`, DEAD = ';; connection timed out; no servers could be reached\n\n';
function nslookup(k: Cluster, pod: Thing, args: string[], bind: boolean): Got {
  const type = (args.find(one => /^-(query)?type=|^-q=/.test(one))?.split('=')[1] ?? 'A').toUpperCase(), [name, at] = args.filter(one => !one.startsWith('-'));
  if (!name) return bind ? got(0) : got(1, '', 'BusyBox v1.37.0 multi-call binary.\n\nUsage: nslookup [-type=QUERY_TYPE] [-debug] HOST [DNS_SERVER]\n');
  const to = at && !isIp(at) ? addressesOf(lookup(k, pod, at))[0] : at, ptr = isIp(name), asked = to ?? server(pod, []);
  const told = ptr ? query(k, pod, asked, backwards(name), 'PTR') : to ? query(k, pod, to, name, type) : lookup(k, pod, name, undefined, type), full = 'full' in told ? (told as { full: string }).full : name;
  if (told.status === 'TIMEOUT') return got(1, '', DEAD, NAMELESS);
  const head = `Server:\t\t${told.server}\nAddress:\t${told.server}${bind ? '#' : ':'}53\n\n`;
  if (told.status !== 'NOERROR') return got(1, `${head}** server can't find ${ptr ? backwards(name) : bind ? full : name}: ${told.status}\n\n`);
  const line = ({ name: own, type: kind, data }: Line) => kind === 'A' ? `Name:\t${own}\nAddress: ${data}\n` : kind === 'CNAME' ? `${own}\tcanonical name = ${data.replace(/\.$/, bind ? '.' : '')}\n` : kind === 'PTR' ? `${own}\tname = ${data.replace(/\.$/, bind ? '.' : '')}\n` : `${own}\tservice = ${data.replace(/\.$/, bind ? '.' : '')}\n`;
  return got(0, `${head}${told.records.length ? told.records.map(line).join('') : `*** Can't find ${name}: No answer\n`}\n`);
}
function dig(k: Cluster, pod: Thing, args: string[]): Got {
  const flags = args.filter(one => one.startsWith('+')), back = args.indexOf('-x'), odd = args.find((one, i) => one.startsWith('-') && !['-x', '-t', '-4'].includes(one) && args[i - 1] !== '-t') ?? flags.find(one => !/^\+(short|search|noall|answer|nocmd|nocomments|noquestion|nostats|tries=\d+|time=\d+|timeout=\d+)$/.test(one));
  if (odd) throw new Odd(`dig: ${odd}`);
  const plain = args.filter((one, i) => !/^[-+@]/.test(one) && args[i - 1] !== '-x' && args[i - 1] !== '-t'), kinds = ['A', 'AAAA', 'CNAME', 'SRV', 'PTR', 'ANY', 'MX', 'NS', 'SOA', 'TXT'], type = back >= 0 ? 'PTR' : (args[args.indexOf('-t') + 1 || args.length] ?? plain.find(one => kinds.includes(one.toUpperCase())) ?? 'A').toUpperCase();
  const name = back >= 0 ? backwards(args[back + 1] ?? '') : plain.find(one => !kinds.includes(one.toUpperCase())) ?? '.', at = server(pod, args), to = isIp(at) ? at : addressesOf(lookup(k, pod, at))[0];
  const told = !to ? null : flags.includes('+search') ? lookup(k, pod, name, undefined, type) : query(k, pod, to, name, type), short = flags.includes('+short');
  const banner = `\n; <<>> DiG 9.18.33 <<>> ${args.join(' ')}\n;; global options: +cmd\n`;
  if (!told || told.status === 'TIMEOUT') return got(9, `${short ? '' : banner}${`;; communications error to ${to ?? at}#53: timed out\n`.repeat(3)}${short ? '' : '\n'};; no servers could be reached\n${short ? '' : '\n'}`, '', 15);
  const { records } = told, full = `${'full' in told ? (told as { full: string }).full : name.replace(/\.$/, '')}.`;
  if (short) return got(0, records.map(r => `${r.data}\n`).join(''));
  const rows = records.map(r => `${`${r.name}.`.padEnd(23)} ${r.ttl}\tIN\t${r.type}\t${r.data}\n`).join('');
  if (flags.includes('+noall')) return got(0, flags.includes('+answer') ? rows : '');
  return got(0, `${banner};; Got answer:\n;; ->>HEADER<<- opcode: QUERY, status: ${told.status}, id: ${10000 + (k.made * 7919) % 50000}\n;; flags: qr aa rd; QUERY: 1, ANSWER: ${records.length}, AUTHORITY: ${told.status === 'NXDOMAIN' ? 1 : 0}, ADDITIONAL: 1\n;; WARNING: recursion requested but not available\n\n;; OPT PSEUDOSECTION:\n; EDNS: version: 0, flags:; udp: 1232\n;; QUESTION SECTION:\n;${full}\t\tIN\t${type}\n\n${rows ? `;; ANSWER SECTION:\n${rows}\n` : ''}${told.status === 'NXDOMAIN' ? ';; AUTHORITY SECTION:\ncluster.local.\t\t30\tIN\tSOA\tns.dns.cluster.local. hostmaster.cluster.local. 1798070400 7200 1800 86400 30\n\n' : ''};; Query time: 0 msec\n;; SERVER: ${told.server}#53(${told.server}) (UDP)\n;; WHEN: ${new Date(k.at).toUTCString().replace(/^(\w+), (\d+) (\w+) (\d+) ([\d:]+).*$/, '$1 $3 $2 $5 UTC $4')}\n;; MSG SIZE  rcvd: ${full.length * 2 + 34}\n\n`);
}

function nc(k: Cluster, pod: Thing, args: string[]): Got | null {
  if (args.some(one => /^-\w*l/.test(one))) return null;
  const { words: [host, port], of, on } = read('nc', args, { w: 'w', p: 'p' }, { z: 'z', v: 'v', n: 'n', u: 'u' });
  if (!host || !port) return got(1, '', 'nc: missing host or port\n');
  const way = wayTo(k, pod, host);
  if (way.dns) return got(1, '', `nc: bad address '${host}'\n`, way.dns.status === 'TIMEOUT' ? NAMELESS : 0);
  const link = connect(k, way.ip!, Number(port), pod, { protocol: on('u') ? 'UDP' : 'TCP' }), reply = link.error ? link : replyOf(k, link, { method: 'GET', path: '/', host, headers: [], source: link.source });
  const names = link.outside !== undefined || (link.pod?.metadata.labels?.['k8s-app'] === 'kube-dns' && link.port === 53), why = names || 'page' in reply || (!('error' in reply) && !link.error) ? '' : 'error' in reply ? reply.error : '', told = `${host} (${way.ip}:${port})`, asked = `${host}:${port}`;
  if (!why || why === 'tls') return { ...got(0, '', on('v') ? `${told} open\n` : ''), asked };
  return { ...got(1, '', why === 'timeout' ? on('v') || !on('z') ? `nc: ${told}: Connection timed out\n` : '' : on('v') || !on('z') ? `nc: ${told}: Connection refused\n` : '', why === 'timeout' ? Number(of('w') ?? PATIENCE) : 0), asked };
}
function ping(k: Cluster, pod: Thing, args: string[]): Got {
  const { words: [host], of } = read('ping', args, { c: 'c', W: 'W', w: 'w', i: 'i', s: 's' }, { q: 'q', '4': '4' }), count = Number(of('c') ?? 0);
  if (!host) return got(1, '', 'ping: missing host\n');
  if (!count) throw new Odd('ping（-c で回数を書いてください。例: ping -c 3 …）');
  const way = wayTo(k, pod, host);
  if (way.dns) return got(1, '', `ping: bad address '${host}'\n`, way.dns.status === 'TIMEOUT' ? NAMELESS : 0);
  // An address of a service is only a rule for connections: nobody is there to answer a ping.
  const link = connect(k, way.ip!, 0, pod, { protocol: 'ICMP' }), own = way.ip === pod.status.podIP || way.ip === '127.0.0.1', ok = own || (link.pod !== undefined && !link.error) || link.error === 'refused', near = link.pod?.spec.nodeName === pod.spec.nodeName;
  const times = Array.from({ length: count }, (_, i) => (own ? 0.041 : near ? 0.086 : 0.412) + ((i * 37) % 11) / 1000), head = `PING ${host} (${way.ip}): 56 data bytes\n`, tail = (n: number) => `\n--- ${host} ping statistics ---\n${count} packets transmitted, ${n} packets received, ${n ? 0 : 100}% packet loss\n`;
  if (!ok) return got(1, `${head}${tail(0)}`, '', count - 1 + Number(of('W') ?? 10));
  return got(0, `${head}${times.map((t, i) => `64 bytes from ${way.ip}: seq=${i} ttl=${own || near ? 64 : 62} time=${t.toFixed(3)} ms\n`).join('')}${tail(count)}round-trip min/avg/max = ${Math.min(...times).toFixed(3)}/${(times.reduce((a, b) => a + b, 0) / count).toFixed(3)}/${Math.max(...times).toFixed(3)} ms\n`, '', count - 1);
}

// What a program prints when a container of `pod` runs it, or null when it is none of these.
export function ask(k: Cluster, pod: Thing, name: string, args: string[], image = pod.spec.containers[0].image): Got | null {
  try {
    switch (name.replace(/^.*\//, '')) {
      case 'nslookup': return nslookup(k, pod, args, /dnsutils|agnhost/.test(image));
      case 'dig': return dig(k, pod, args);
      case 'wget': return wget(k, pod, args);
      case 'curl': return curl(k, pod, args);
      case 'nc': return nc(k, pod, args);
      case 'ping': return ping(k, pod, args);
    }
  } catch (error) { if (error instanceof Odd) return got(2, '', `${error.message}: この使い方は、練習用の Pod の中では使えません\n`); throw error; }
  return null;
}
