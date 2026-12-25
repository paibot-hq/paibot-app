// Fetching pages and knocking on ports: curl, wget, nc (OpenBSD's on Ubuntu, Ncat on AlmaLinux), ncat, nmap.
import { Killed, programs, type Ctx } from '../shell.ts';
import { byteLength, FsError } from '../vfs.ts';
import { formatIn, formatDate } from '../zone.ts';
import { isIp, listeners, listening, lookup, net, reach, route, webPage, type Listener, type Unit } from '../state.ts';
import type { Machine } from '../machine.ts';
import { arp, cannot, contact, isHere, nameTrouble, reverse, root, say, servicePort, sourceFor, type Contact } from './net-lib.ts';
import { sums } from './net-files.ts';
import { CURL_HELP, NC_HELP, NC_USAGE, NMAP_USAGE } from './net-text.ts';

const isAlma = (ctx: Ctx) => ctx.m.distro === 'rhel';
// HTTP
export interface Page { status: number; reason: string; headers: [string, string][]; body: string }
const REASONS: Record<number, string> = { 200: 'OK', 206: 'Partial Content', 301: 'Moved Permanently', 403: 'Forbidden', 404: 'Not Found', 405: 'Not Allowed', 416: 'Requested Range Not Satisfiable' };
const KINDS: Record<string, string> = { html: 'text/html', htm: 'text/html', txt: 'text/plain', css: 'text/css', js: 'application/javascript', json: 'application/json', png: 'image/png', xml: 'text/xml' };
const gmt = (ms: number) => formatIn('UTC', ms, '%a, %d %b %Y %H:%M:%S GMT');
const webUnit = (m: Machine, port: number): Unit | undefined => listening(m).find(entry => entry.port === port && entry.proto === 'tcp' && (entry.unit.root || entry.unit.serves || /^(nginx|httpd|apache2|lighttpd|caddy)$/.test(entry.unit.comm)))?.unit;
// What the server at the other end answers. Null when what listens there does not speak HTTP.
async function serve(ctx: Ctx, found: Contact, port: number, method: string, path: string, from = 0, { host = found.ip ?? '', headers: said = [], secure = false }: { host?: string; headers?: [string, string][]; secure?: boolean } = {}): Promise<Page | null> {
  if (!found.ok) return null;
  if (found.far) { const got = found.far.page({ method, path, host, headers: said, secure }); if (got?.wait) await ctx.sh.wait(got.wait); return got; }
  port = found.port ?? port;
  const now = ctx.m.now(), clean = path.replace(/[?#].*$/, '') || '/';
  let body: string | undefined, server = 'nginx/1.24.0 (Ubuntu)', changed = Date.UTC(2026, 11, 1, 1, 0, 0), status = 200;
  const page = (code: number) => { status = code; body = `<html>\n<head><title>${code} ${REASONS[code]}</title></head>\n<body>\n<center><h1>${code} ${REASONS[code]}</h1></center>\n<hr><center>${server}</center>\n</body>\n</html>\n`; };
  let folder = false;
  if (found.machine) {
    const unit = webUnit(found.machine, port);
    if (!unit) return null;
    server = unit.server ?? unit.comm;
    const got = webPage(found.machine, unit, path);
    status = got.status; body = got.body;
    const node = unit.root ? found.machine.fs.has(`${unit.root}${clean}`) : null, name = node?.type === 'd' ? (unit.index ?? ['index.html']).map(entry => `${unit.root}${clean.replace(/\/$/, '')}/${entry}`).find(entry => found.machine!.fs.has(entry)) : undefined;
    folder = node?.type === 'd' && !clean.endsWith('/');
    changed = (name ? found.machine.fs.has(name)! : node)?.mtime ?? changed;
    record(found.machine, unit, sourceFor(ctx.m, found.ip), now, `${method} ${path} HTTP/1.1`, folder ? 301 : status, byteLength(body), ctx.name);
  } else {
    const { outside } = found;
    if (!outside || ![80, 443].includes(port)) return null;
    if (outside.ip === '192.168.1.1') { server = 'nginx'; body = clean === '/' ? '<h1>router</h1>\n' : undefined; }
    else { if (clean.endsWith('/SHA256SUMS') && outside.names.includes('files.example.net')) await sums(); body = outside.pages?.[clean.endsWith('/index.html') ? clean.slice(0, -10) : clean]; folder = body === undefined && outside.pages?.[`${clean}/`] !== undefined; }
    if (body === undefined && !folder) page(404); else if (body !== undefined && method === 'POST') page(405);
  }
  if (folder) page(301);
  const size = byteLength(body!), fine = status === 200, tag = `"${Math.floor(changed / 1000).toString(16)}-${size.toString(16)}"`;
  const type = !fine ? 'text/html' : KINDS[/\.(\w+)$/.exec(clean)?.[1] ?? (clean.endsWith('/') ? 'html' : '')] ?? (/\/[^/.]*$/.test(clean) && !found.machine ? 'text/plain' : 'application/octet-stream');
  const head: [string, string][] = [['Server', server], ['Date', gmt(now)]];
  const apache = /^Apache/.test(server);
  if (fine && from > 0) {
    if (from >= size) { page(416); return { status, reason: REASONS[status], body: body!, headers: [...head, ['Content-Type', 'text/html'], ['Content-Length', String(byteLength(body!))], ['Connection', 'keep-alive'], ['Content-Range', `bytes */${size}`]] }; }
    const rest = new TextDecoder().decode(new TextEncoder().encode(body!).slice(from));
    return { status: 206, reason: REASONS[206], body: rest, headers: [...head, ['Content-Type', type], ['Content-Length', String(size - from)], ['Last-Modified', gmt(changed)], ['Connection', 'keep-alive'], ['ETag', tag], ['Content-Range', `bytes ${from}-${size - 1}/${size}`]] };
  }
  const headers: [string, string][] = apache
    ? [['Date', gmt(now)], ['Server', server], ...(fine ? [['Last-Modified', gmt(changed)], ['ETag', tag], ['Accept-Ranges', 'bytes']] as [string, string][] : []), ...(status === 301 ? [['Location', `http://${found.ip}${clean}/`]] as [string, string][] : []), ['Content-Length', String(size)], ['Content-Type', fine ? type === 'text/html' ? 'text/html' : type : 'text/html; charset=iso-8859-1']]
    : [...head, ['Content-Type', type], ['Content-Length', String(size)], ...(fine ? [['Last-Modified', gmt(changed)]] as [string, string][] : []), ['Connection', 'keep-alive'], ...(status === 301 ? [['Location', `${clean}/`]] as [string, string][] : []), ...(fine ? [['ETag', tag], ['Accept-Ranges', 'bytes']] as [string, string][] : [])];
  return { status, reason: REASONS[status] ?? 'OK', headers, body: body! };
}
// The server's own access log.
function record(m: Machine, unit: Unit, from: string, now: number, request: string, status: number, size: number, agent: string) {
  const path = unit.comm === 'nginx' ? '/var/log/nginx/access.log' : unit.comm === 'apache2' ? '/var/log/apache2/access.log' : unit.comm === 'httpd' ? '/var/log/httpd/access_log' : '';
  if (path && m.fs.has(path.slice(0, path.lastIndexOf('/')))) m.append(path, `${from} - - [${formatDate(m, null, now, '%d/%b/%Y:%H:%M:%S %z')}] "${request}" ${status} ${size} "-" "${agent === 'curl' ? m.distro === 'ubuntu' ? 'curl/8.5.0' : 'curl/7.76.1' : agent === 'wget' ? 'Wget/1.21.4' : agent}"\n`, 0o640);
}
interface Url { scheme: string; host: string; port: number; path: string; user?: string; shown: string }
function parseUrl(text: string): Url | null {
  const found = /^(?:([a-z][a-z0-9+.-]*):\/\/)?(?:([^@/]*)@)?(\[[^\]]*\]|[^:/?#]*)(?::(\d+))?([/?#].*)?$/i.exec(text);
  if (!found) return null;
  const scheme = (found[1] ?? 'http').toLowerCase(), path = found[5] ?? '/';
  return { scheme, host: found[3], port: found[4] ? Number(found[4]) : scheme === 'https' ? 443 : 80, path: (path.startsWith('/') ? path : `/${path}`).replace(/#.*$/, ''), user: found[2], shown: text };
}
// Only the made-up outside sites have a certificate that anyone vouches for.
const trusted = (found: Contact) => found.ok && Boolean(found.outside) && found.ip !== '192.168.1.1';
const follow = (from: Url, to: string) => /^https?:/.test(to) ? to : `${from.scheme}://${from.host}${[80, 443].includes(from.port) ? '' : `:${from.port}`}${to}`;
const failed = (ctx: Ctx, error: unknown) => { if (error instanceof FsError) return error.message; void ctx; throw error; };
const store = (ctx: Ctx, path: string, data: string, append = false) => { ctx.m.fs.write(path, data, ctx.sh.cred, ctx.sh.cwd, { append, mode: 0o666 & ~ctx.sh.umask }); };

// curl
const VALUES: Record<string, string> = { o: 'output', X: 'request', H: 'header', d: 'data', m: 'max-time', w: 'write-out', A: 'user-agent', e: 'referer', u: 'user', C: 'continue-at', x: 'proxy', T: 'upload-file', F: 'form', b: 'cookie', c: 'cookie-jar', r: 'range', z: 'time-cond' };
const SWITCHES: Record<string, string> = { O: 'remote-name', I: 'head', i: 'include', L: 'location', s: 'silent', S: 'show-error', v: 'verbose', f: 'fail', k: 'insecure', '#': 'progress-bar', J: 'remote-header-name', g: 'globoff', N: 'no-buffer', G: 'get', '4': 'ipv4', V: 'version', h: 'help', R: 'remote-time' };
const LONG_VALUES = new Set([...Object.values(VALUES), 'connect-timeout', 'retry', 'retry-delay', 'data-raw', 'data-binary', 'data-urlencode', 'resolve', 'cacert', 'max-redirs', 'url', 'output-dir']);
const LONG_SWITCHES = new Set([...Object.values(SWITCHES), 'create-dirs', 'compressed', 'http1.1', 'fail-with-body', 'no-progress-meter']);
const REFUSED = ['proxy', 'upload-file', 'form', 'cookie', 'cookie-jar', 'range', 'time-cond', 'resolve', 'cacert', 'data-urlencode', 'remote-header-name'];
const TRY = "curl: try 'curl --help' or 'curl --manual' for more information\n";
async function curl(ctx: Ctx, args: string[]): Promise<number> {
  const on = new Set<string>(), value: Record<string, string> = {}, headers: string[] = [], data: string[] = [], urls: string[] = [], outputs: (string | null)[] = [], places: string[] = [];
  const put = (name: string, text: string) => { if (name === 'resolve' && ctx.m.parts.has('kube')) { places.push(text); return; } if (REFUSED.includes(name)) throw cannot(ctx, `--${name}`); if (name === 'header') headers.push(text); else if (name.startsWith('data')) data.push(text); else if (name === 'url') urls.push(text); else if (name === 'output') outputs.push(text); else value[name] = text; };
  const flip = (name: string) => { if (REFUSED.includes(name)) throw cannot(ctx, `--${name}`); if (name === 'remote-name') outputs.push(null); on.add(name); };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith('--')) {
      const name = arg.slice(2);
      if (LONG_VALUES.has(name)) { if (args[i + 1] === undefined) throw say(`curl: option ${arg}: requires parameter\n${TRY}`, 2); put(name, args[++i]); } else if (LONG_SWITCHES.has(name)) flip(name); else throw say(`curl: option ${arg}: is unknown\n${TRY}`, 2);
    } else if (arg.startsWith('-') && arg.length > 1) {
      for (let j = 1; j < arg.length; j++) {
        const c = arg[j];
        if (VALUES[c]) { const text = arg.slice(j + 1) || args[++i]; if (text === undefined) throw say(`curl: option ${arg}: requires parameter\n${TRY}`, 2); put(VALUES[c], text); break; }
        if (!SWITCHES[c]) throw say(`curl: option ${arg}: is unknown\n${TRY}`, 2);
        flip(SWITCHES[c]);
      }
    } else urls.push(arg);
  }
  if (on.has('help')) { ctx.out(CURL_HELP); return 0; }
  if (on.has('version')) { ctx.out(isAlma(ctx) ? 'curl 7.76.1 (x86_64-redhat-linux-gnu) libcurl/7.76.1 OpenSSL/3.2.2 zlib/1.2.11 nghttp2/1.43.0\nRelease-Date: 2021-04-14\nProtocols: file ftp ftps http https\nFeatures: alt-svc AsynchDNS HSTS HTTP2 HTTPS-proxy IPv6 Largefile libz SPNEGO SSL UnixSockets\n' : 'curl 8.5.0 (x86_64-pc-linux-gnu) libcurl/8.5.0 OpenSSL/3.0.13 zlib/1.3 brotli/1.1.0 zstd/1.5.5 libidn2/2.3.7 libpsl/0.21.2 (+libidn2/2.3.7) libssh/0.10.6/openssl/zlib nghttp2/1.59.0 librtmp/2.3 OpenLDAP/2.6.10\nRelease-Date: 2023-12-06, security patched: 8.5.0-2ubuntu10.17\nProtocols: dict file ftp ftps gopher gophers http https imap imaps ldap ldaps mqtt pop3 pop3s rtmp rtsp scp sftp smb smbs smtp smtps telnet tftp\nFeatures: alt-svc AsynchDNS brotli GSS-API HSTS HTTP2 HTTPS-proxy IDN IPv6 Kerberos Largefile libz NTLM PSL SPNEGO SSL threadsafe TLS-SRP UnixSockets zstd\n'); return 0; }
  if (!urls.length) throw say(isAlma(ctx) ? `curl: try 'curl --help' or 'curl --manual' for more information\n` : outputs.length || on.size || Object.keys(value).length ? `curl: (2) no URL specified\n${TRY}` : TRY, 2);
  let status = 0;
  for (const [k, url] of urls.entries()) status = await fetchOne(ctx, url, outputs[k], { on, value, headers, data, places });
  return status;
}
// `places`: --resolve name:port:address.
interface Curl { on: Set<string>; value: Record<string, string>; headers: string[]; data: string[]; places: string[] }
async function fetchOne(ctx: Ctx, url: string, output: string | null | undefined, { on, value, headers, data, places }: Curl): Promise<number> {
  const quiet = on.has('silent') && !on.has('show-error'), chat = (text: string) => { if (on.has('verbose')) ctx.err(text); };
  const fail = (code: number, message: string) => { if (!quiet) ctx.err(`curl: (${code}) ${message}\n`); return code; };
  let at = parseUrl(url);
  if (!at || !at.host) return fail(3, 'URL rejected: No host part in the URL');
  if (!['http', 'https'].includes(at.scheme)) return ['ftp', 'ftps', 'file', 'sftp', 'scp'].includes(at.scheme) ? (ctx.err(`curl: ${at.scheme}://: 練習用の環境では http と https だけが使えます\n`), 2) : fail(1, `Protocol "${at.scheme}" ${isAlma(ctx) ? 'not supported or disabled in libcurl' : 'not supported or disabled in libcurl'}`);
  let name: string | null = output === null ? at.path.replace(/\?.*$/, '').split('/').pop()! : output ?? null;
  const toFile = output !== undefined && name !== '-';
  if (output === null && !name) { if (!quiet) ctx.err('curl: Remote file name has no length\n'); return fail(23, 'Failed writing received data to disk/application'); }
  if (value['output-dir'] && name) name = `${value['output-dir']}/${name}`;
  const resume = value['continue-at'] !== undefined && toFile ? value['continue-at'] === '-' ? sizeOf(ctx, name!) : Number(value['continue-at']) : 0;
  const most = value['max-time'] !== undefined ? Number(value['max-time']) : Infinity, connect = value['connect-timeout'] !== undefined ? Number(value['connect-timeout']) : Infinity;
  const body = data.length ? data.map(part => part.startsWith('@') ? ctx.m.fs.read(part.slice(1), ctx.sh.cred, ctx.sh.cwd).replace(/[\r\n]/g, '') : part).join('&') : undefined;
  let method = value.request ?? (on.has('head') ? 'HEAD' : body !== undefined && !on.has('get') ? 'POST' : 'GET');
  if (on.has('get') && body !== undefined) at.path += `${at.path.includes('?') ? '&' : '?'}${body}`;
  // The progress table shows when the page itself does not go to the terminal.
  const meter = !on.has('silent') && !on.has('no-progress-meter') && (toFile || !ctx.outTty), bar = on.has('progress-bar') && !on.has('silent') && toFile;
  if (meter && !bar) ctx.err('  % Total    % Received % Xferd  Average Speed   Time    Time     Time  Current\n                                 Dload  Upload   Total   Spent    Left  Speed\n');
  const EMPTY = '  0     0    0     0    0     0      0      0 --:--:-- --:--:-- --:--:--     0\n';
  let shown = '', redirects = 0;
  for (;;) {
    const { host, port, scheme } = at, began = ctx.m.now(), ip = places.map(place => /^([^:]+):(\d+):([\d.]+)$/.exec(place)).find(m => m?.[1].toLowerCase() === host.toLowerCase() && Number(m[2]) === port)?.[3] ?? lookup(ctx.m, host);
    const stop = (code: number, message: string) => { if (meter && !bar) ctx.err(EMPTY); return fail(code, message); };
    if (!ip) { chat(`* Could not resolve host: ${host}\n* Closing connection\n`); return stop(6, `Could not resolve host: ${host}`); }
    chat(isIp(host) ? `*   Trying ${ip}:${port}...\n` : `* Host ${host}:${port} was resolved.\n* IPv6: ${host === 'localhost' ? '::1' : '(none)'}\n* IPv4: ${ip}\n*   Trying ${ip}:${port}...\n`);
    const found = await contact(ctx, ip, port, { most: Math.min(most, connect) }), spent = Math.round(ctx.m.now() - began);
    if (!found.ok) {
      if (found.why === 'timeout') {
        if (most <= connect && most !== Infinity) { chat('* Closing connection\n'); return stop(28, `Connection timed out after ${spent + 1} milliseconds`); }
        chat(`* ${connect === Infinity ? `connect to ${ip} port ${port} from ${sourceFor(ctx.m, ip)} port 41872 failed: Connection timed out` : 'ipv4 connect timeout after 1000ms, move on!'}\n* Closing connection\n`);
        return stop(28, `Failed to connect to ${host} port ${port} after ${spent + 1} ms: ${connect === Infinity ? "Couldn't connect to server" : 'Timeout was reached'}`);
      }
      const why = found.trouble === 'net' ? 'Network is unreachable' : found.trouble === 'host' ? 'No route to host' : 'Connection refused';
      const message = `Failed to connect to ${host} port ${port}${isAlma(ctx) ? `: ${why}` : ` after ${spent} ms: Couldn't connect to server`}`;
      chat(`* connect to ${ip} port ${port} from ${sourceFor(ctx.m, ip)} port 41872 failed: ${why}\n* ${message}\n* Closing connection\n`);
      return stop(7, message);
    }
    chat(`* Connected to ${host} (${ip}) port ${port}\n`);
    if (scheme === 'https') {
      const end = found.port ?? port, shown = found.far?.cert(host), speaks = found.far ? shown !== null : end === 443 && (found.outside !== undefined || webUnit(found.machine!, end) !== undefined), own = !shown || shown.issuer === shown.subject, why = own ? 'self-signed certificate' : 'unable to get local issuer certificate';
      if (!speaks) { chat('* TLSv1.3 (OUT), TLS handshake, Client hello (1):\n* OpenSSL/3.0.13: error:0A00010B:SSL routines::wrong version number\n* Closing connection\n'); return stop(35, 'OpenSSL/3.0.13: error:0A00010B:SSL routines::wrong version number'); }
      const good = trusted(found);
      chat(`* ALPN: curl offers h2,http/1.1\n* TLSv1.3 (OUT), TLS handshake, Client hello (1):\n${on.has('insecure') ? '' : '*  CAfile: /etc/ssl/certs/ca-certificates.crt\n*  CApath: /etc/ssl/certs\n'}* TLSv1.3 (IN), TLS handshake, Server hello (2):\n* TLSv1.3 (IN), TLS handshake, Encrypted Extensions (8):\n* TLSv1.3 (IN), TLS handshake, Certificate (11):\n`);
      if (!good && !on.has('insecure')) {
        chat(`* TLSv1.3 (OUT), TLS alert, unknown CA (560):\n* SSL certificate problem: ${why}\n* Closing connection\n`);
        if (meter && !bar) ctx.err(EMPTY);
        if (!quiet) ctx.err(`curl: (60) SSL certificate problem: ${why}\nMore details here: https://curl.se/docs/sslcerts.html\n\ncurl failed to verify the legitimacy of the server and therefore could not\nestablish a secure connection to it. To learn more about this situation and\nhow to fix it, please visit the web page mentioned above.\n`);
        return 60;
      }
      const subject = shown?.subject ?? (found.outside ? found.outside.names.at(-1)! : found.machine!.hostname);
      chat(`* TLSv1.3 (IN), TLS handshake, CERT verify (15):\n* TLSv1.3 (IN), TLS handshake, Finished (20):\n* TLSv1.3 (OUT), TLS change cipher, Change cipher spec (1):\n* TLSv1.3 (OUT), TLS handshake, Finished (20):\n* SSL connection using TLSv1.3 / TLS_AES_256_GCM_SHA384 / X25519 / RSASSA-PSS\n* ALPN: server did not agree on a protocol. Uses default.\n* Server certificate:\n*  subject: CN=${subject}\n*  start date: Dec  1 01:00:00 2026 GMT\n*  expire date: Mar  1 01:00:00 2027 GMT\n${good ? `*  subjectAltName: host "${host}" matched cert's "${host}"\n*  issuer: O=Practice CA; CN=Practice Root CA\n*  SSL certificate verify ok.\n` : `*  issuer: CN=${shown?.issuer ?? subject}\n*  SSL certificate verify result: ${own ? 'self-signed certificate (18)' : 'unable to get local issuer certificate (20)'}, continuing anyway.\n`}*   Certificate level 0: Public key type RSA (2048/112 Bits/secBits), signed using sha256WithRSAEncryption\n${good ? '*   Certificate level 1: Public key type RSA (2048/112 Bits/secBits), signed using sha256WithRSAEncryption\n' : ''}* using HTTP/1.x\n`);
    }
    const own = (key: string) => headers.find(line => line.toLowerCase().startsWith(`${key}:`));
    const login = value.user ?? at.user, request = [`${method} ${at.path} HTTP/1.1`, own('host') ?? `Host: ${host}${port === (scheme === 'https' ? 443 : 80) ? '' : `:${port}`}`, ...(login ? [`Authorization: Basic ${btoa(login)}`] : []), ...(resume ? [`Range: bytes=${resume}-`] : []), own('user-agent') ?? `User-Agent: ${value['user-agent'] ?? (isAlma(ctx) ? 'curl/7.76.1' : 'curl/8.5.0')}`, own('accept') ?? 'Accept: */*', ...(value.referer ? [`Referer: ${value.referer}`] : []), ...headers.filter(line => !/^(host|user-agent|accept):/i.test(line)), ...(body !== undefined && method !== 'GET' ? [`Content-Length: ${byteLength(body)}`, ...(own('content-type') ? [] : ['Content-Type: application/x-www-form-urlencoded'])] : [])];
    chat(`${request.map(line => `> ${line}\n`).join('')}> \n`);
    const page = await serve(ctx, found, port, method, at.path, resume, { host: request[1].replace(/^host:\s*/i, ''), headers: request.slice(2).map(line => { const [key, text] = line.split(/:\s*(.*)/s); return [key, text ?? ''] as [string, string]; }), secure: scheme === 'https' });
    if (page && found.ok && found.far && ctx.m.now() - began > most * 1000) return stop(28, `Operation timed out after ${Math.round(most * 1000)} milliseconds with 0 bytes received`);
    if (!page) {
      const banner = bannerOf(found, port);
      if (banner && !/^HTTP/.test(banner)) { chat('* Received HTTP/0.9 when not allowed\n* Closing connection\n'); return stop(1, 'Received HTTP/0.9 when not allowed'); }
      knock(found, port, `${request.join('\r\n')}\r\n\r\n${body ?? ''}`);
      chat('* Empty reply from server\n* Closing connection\n');
      return stop(52, 'Empty reply from server');
    }
    if (scheme === 'https') chat('* TLSv1.3 (IN), TLS handshake, Newsession Ticket (4):\n* TLSv1.3 (IN), TLS handshake, Newsession Ticket (4):\n* old SSL session ID is stale, removing\n');
    const answer = [`HTTP/1.1 ${page.status} ${page.reason}`, ...page.headers.map(([key, text]) => `${key}: ${text}`)];
    chat(`${answer.map(line => `< ${line}\n`).join('')}< \n`);
    const next = page.headers.find(([key]) => key === 'Location')?.[1], moving = on.has('location') && next !== undefined;
    if (on.has('head') || on.has('include')) shown += `${ctx.outTty && !toFile ? answer.map((line, i) => i ? line.replace(/^([^:]+):/, '\x1b[1m$1\x1b[0m:') : line).join('\r\n') : answer.join('\r\n')}\r\n\r\n`;
    if (moving && redirects++ < 50) {
      if (method === 'POST' && !value.request) method = 'GET';
      chat(`* Ignoring the response-body\n* Connection #0 to host ${host} left intact\n* Issue another request to this URL: '${follow(at, next!)}'\n`);
      at = parseUrl(follow(at, next!))!;
      continue;
    }
    if (page.status >= 400 && on.has('fail')) { chat(`* The requested URL returned error: ${page.status}\n* Closing connection\n`); return stop(22, `The requested URL returned error: ${page.status}${isAlma(ctx) ? ` ${page.reason}` : ''}`); }
    const text = shown + (method === 'HEAD' ? '' : page.body), size = byteLength(method === 'HEAD' ? '' : page.body);
    if (toFile) {
      if (on.has('create-dirs') && name!.includes('/')) ctx.m.fs.mkdirp(ctx.sh.path(name!.slice(0, name!.lastIndexOf('/'))), 0o750, ctx.sh.cred);
      try { store(ctx, name!, text.replace(/\r\n/g, on.has('head') ? '\r\n' : '\n'), resume > 0); } catch (error) {
        const why = failed(ctx, error);
        if (!on.has('silent')) ctx.err(`Warning: Failed to open the file ${name}: ${why}\n`);
        if (meter && !bar) ctx.err(`  0 ${String(size).padStart(5)}    0     0    0     0      0      0 --:--:-- --:--:-- --:--:--     0\n`);
        return fail(23, 'Failure writing output to destination');
      }
    } else ctx.out(text.replace(/\r\n/g, '\n'));
    await ctx.sh.wait(0.02);
    if (bar) ctx.err(`${'#'.repeat(72)} 100.0%\n`);
    else if (meter) { const speed = Math.round(size / 0.02), short = (n: number) => n >= 1e5 ? `${Math.round(n / 1024)}k` : String(n); ctx.err(`100 ${String(size).padStart(5)}  100 ${String(size).padStart(5)}    0     0 ${short(speed).padStart(6)}      0 --:--:-- --:--:-- --:--:-- ${short(Math.round(speed * 1.1)).padStart(5)}\n`); }
    if (value['write-out']) ctx.out(value['write-out'].replace(/%\{(\w+)\}/g, (_, key: string) => ({ http_code: String(page.status).padStart(3, '0'), response_code: String(page.status), size_download: String(size), time_total: ((ctx.m.now() - began) / 1000).toFixed(6), time_connect: '0.000912', time_namelookup: '0.000604', url_effective: `${at!.scheme}://${at!.host}${at!.path}`, remote_ip: ip, remote_port: String(port), content_type: page.headers.find(([name]) => name === 'Content-Type')?.[1] ?? '', num_redirects: String(redirects), scheme: at!.scheme.toUpperCase(), method, redirect_url: next ? follow(at!, next) : '', exitcode: '0' } as Record<string, string>)[key] ?? '').replace(/\\n/g, '\n').replace(/\\t/g, '\t').replace(/\\r/g, '\r').replace(/%%/g, '%'));
    chat(`* Connection #0 to host ${host} left intact\n`);
    return 0;
  }
}
function sizeOf(ctx: Ctx, name: string): number { const node = ctx.m.fs.has(name, ctx.sh.cred, ctx.sh.cwd); return node?.type === 'f' ? ctx.m.fs.sizeOf(node) : 0; }

// wget
async function wget(ctx: Ctx, args: string[]): Promise<number> {
  const on = new Set<string>(), value: Record<string, string> = {}, urls: string[] = [];
  const SHORT: Record<string, string> = { q: 'quiet', c: 'continue', S: 'server-response', h: 'help', V: 'version', b: 'background', N: 'timestamping', v: 'verbose', x: 'force-directories', '4': 'inet4-only', r: 'recursive', p: 'page-requisites', k: 'convert-links', m: 'mirror' }, WITH: Record<string, string> = { O: 'output-document', o: 'output-file', P: 'directory-prefix', T: 'timeout', t: 'tries', i: 'input-file', w: 'wait', U: 'user-agent', a: 'append-output', l: 'level' };
  const TAIL = "Usage: wget [OPTION]... [URL]...\n\nTry `wget --help' for more options.\n";
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith('--')) {
      const [name, text] = arg.slice(2).split(/=(.*)/s);
      if (Object.values(WITH).includes(name)) value[name] = text ?? args[++i];
      else if ([...Object.values(SHORT), 'spider', 'no-check-certificate', 'no-clobber', 'no-verbose', 'no-cache', 'show-progress'].includes(name)) on.add(name);
      else throw say(`wget: unrecognized option '${arg}'\n${TAIL}`, 2);
    } else if (/^-n[cv]$/.test(arg)) on.add(arg === '-nc' ? 'no-clobber' : 'no-verbose');
    else if (arg.startsWith('-') && arg.length > 1) for (let j = 1; j < arg.length; j++) {
      const c = arg[j];
      if (WITH[c]) { const text = arg.slice(j + 1) || args[++i]; if (text === undefined) throw say(`wget: option requires an argument -- '${c}'\n${TAIL}`, 2); value[WITH[c]] = text; break; }
      if (!SHORT[c]) throw say(`wget: invalid option -- '${c}'\n${TAIL}`, 2);
      on.add(SHORT[c]);
    } else urls.push(arg);
  }
  for (const name of ['background', 'recursive', 'page-requisites', 'convert-links', 'mirror', 'force-directories', 'timestamping']) if (on.has(name)) throw cannot(ctx, `--${name}`);
  for (const name of ['input-file', 'level', 'append-output']) if (value[name] !== undefined) throw cannot(ctx, `--${name}`);
  if (on.has('version')) { ctx.out(`GNU Wget ${isAlma(ctx) ? '1.21.1' : '1.21.4'} built on linux-gnu.\n`); return 0; }
  if (on.has('help')) { ctx.out(`GNU Wget ${isAlma(ctx) ? '1.21.1' : '1.21.4'}, a non-interactive network retriever.\nUsage: wget [OPTION]... [URL]...\n\nこの練習用の環境で使えるオプション（くわしい説明は man で読めます）:\n  -O ファイル   保存する名前（- なら標準出力）\n  -P 場所       保存するディレクトリ\n  -q, -nv       何も表示しない、短く表示する\n  -c            途中までのファイルの続きを取る\n  -nc           同じ名前のファイルがあれば取らない\n  -S, --spider  応答のヘッダーを表示する、取らずにあるかだけ確かめる\n  -t 回数, -T 秒, --no-check-certificate\n`); return 0; }
  if (!urls.length) throw say(`wget: missing URL\n${TAIL}`);
  const lines: string[] = [], loud = !on.has('quiet') && !on.has('no-verbose'), tell = (text: string) => { if (value['output-file']) lines.push(text); else ctx.err(text); }, note = (text: string) => { if (loud) tell(text); };
  const stamp = () => formatDate(ctx.m, ctx.sh, ctx.m.now(), '%Y-%m-%d %H:%M:%S');
  let status = 0;
  if (value['output-document'] !== undefined && value['output-document'] !== '-') try { if (!on.has('continue')) store(ctx, value['output-document'], ''); } catch (error) { ctx.err(`${value['output-document']}: ${failed(ctx, error)}\n`); return 1; }
  const one = async (given: string): Promise<number> => {
    let text = given;
    if (!/^[a-z]+:\/\//i.test(text)) { text = `http://${text}`; if (loud) tell(`Prepended http:// to '${given}'\n`); }
    let at = parseUrl(text), again = false;
    if (!at || !['http', 'https'].includes(at.scheme)) { ctx.err(`${given}: Unsupported scheme ‘${at?.scheme ?? ''}’.\n`); return 1; }
    for (let hops = 0; ; hops++) {
      const { host, port, scheme, path } = at, full = `${scheme}://${host}${port === (scheme === 'https' ? 443 : 80) ? '' : `:${port}`}${path}`;
      const base = path.replace(/\?.*$/, '').split('/').pop() || 'index.html', dir = value['directory-prefix'] ? `${value['directory-prefix'].replace(/\/$/, '')}/` : '';
      const first = `${dir}${(hops ? parseUrl(text)!.path.replace(/\?.*$/, '').split('/').pop() : '') || base}`;
      if (on.has('no-clobber') && value['output-document'] === undefined && ctx.m.fs.has(first, ctx.sh.cred, ctx.sh.cwd)) { note(`File ‘${first}’ already there; not retrieving.\n\n`); return 0; }
      if (on.has('spider') && !again && hops === 0) note('Spider mode enabled. Check if remote file exists.\n');
      note(`--${stamp()}--  ${full}\n`);
      if (hops) note(`Reusing existing connection to ${host}:${port}.\n`);
      else {
        const ip = lookup(ctx.m, host), shown = isIp(host) ? `${host}` : `${host} (${host})|${ip}|`;
        if (!isIp(host)) { note(`Resolving ${host} (${host})... `); if (!ip) { const why = nameTrouble(ctx.m, host); note(`failed: ${why}.\n`); if (!on.has('quiet')) tell(`wget: unable to resolve host address ‘${host}’\n`); return 4; } note(`${ip}\n`); }
        const tries = Number(value.tries ?? 20) || Infinity;
        for (let n = 1; ; n++) {
          note(`Connecting to ${shown}:${port}... `);
          const found = await contact(ctx, ip!, port, { most: Number(value.timeout) || Infinity });
          if (found.ok) { note('connected.\n'); break; }
          const why = found.why === 'timeout' ? 'Connection timed out' : found.trouble === 'net' ? 'Network is unreachable' : found.trouble === 'host' ? 'No route to host' : 'Connection refused';
          if (loud) tell(`failed: ${why}.\n`); else if (on.has('no-verbose')) tell(`failed: ${why}.\n`);
          if (found.why !== 'timeout') return 4;
          if (n >= tries) { note('Giving up.\n\n'); return 4; }
          note(`Retrying.\n\n`); await ctx.sh.wait(Math.min(n, 10));
          note(`--${stamp()}--  (try:${String(n + 1).padStart(2)})  ${full}\n`);
        }
      }
      const found: Contact = reach(ctx.m, host, port);
      if (scheme === 'https' && !trusted(found)) {
        const word = on.has('no-check-certificate') ? 'WARNING' : 'ERROR', subject = found.ok && found.machine ? found.machine.hostname : host;
        if (!on.has('quiet')) tell(`${word}: cannot verify ${host}'s certificate, issued by ‘CN=${subject}’:\n  Self-signed certificate encountered.\n${subject === host ? '' : `    ${word}: certificate common name ‘${subject}’ doesn't match requested host name ‘${host}’.\n`}`);
        if (word === 'ERROR') { if (!on.has('quiet')) tell(`To connect to ${host} insecurely, use \`--no-check-certificate'.\n`); return 5; }
      }
      const to = value['output-document'] ?? first, had = on.has('continue') ? sizeOf(ctx, to) : 0;
      const page = await serve(ctx, found, port, on.has('spider') ? 'HEAD' : 'GET', path, had, { host: `${host}${port === (scheme === 'https' ? 443 : 80) ? '' : `:${port}`}`, secure: scheme === 'https' });
      note('HTTP request sent, awaiting response... ');
      if (!page) { note('200 No headers, assuming HTTP/0.9\nLength: unspecified\n'); return 4; }
      if (on.has('server-response')) tell(`\n  HTTP/1.1 ${page.status} ${page.reason}\n${page.headers.map(([key, line]) => `  ${key}: ${line}\n`).join('')}`); else note(`${page.status} ${page.reason}\n`);
      if (page.status === 416) { note('\n    The file is already fully retrieved; nothing to do.\n\n'); return 0; }
      const next = page.headers.find(([key]) => key === 'Location')?.[1];
      if (next && hops < 20) { note(`Location: ${next} [following]\n`); again = true; at = parseUrl(follow(at, next))!; continue; }
      if (on.has('spider') && page.status === 200) { const type = page.headers.find(([key]) => key === 'Content-Type')![1]; note(`Length: ${byteLength(page.body)} [${type}]\n${type === 'text/html' ? 'Remote file exists and could contain further links,\nbut recursion is disabled -- not retrieving.\n\n' : 'Remote file exists.\n\n'}`); if (on.has('no-verbose')) tell(`${stamp()} URL: ${full} ${page.status} ${page.reason}\n`); return 0; }
      if (page.status >= 400) { if (on.has('spider')) note('Remote file does not exist -- broken link!!!\n\n'); else if (!on.has('quiet')) tell(`${loud ? '' : `${full}:\n`}${stamp()} ERROR ${page.status}: ${page.reason}.\n${loud ? '\n' : ''}`); return 8; }
      const size = byteLength(page.body), total = size + (page.status === 206 ? had : 0), type = page.headers.find(([key]) => key === 'Content-Type')![1];
      let name = to;
      if (value['output-document'] === undefined && !on.has('continue')) for (let n = 1; ctx.m.fs.has(name, ctx.sh.cred, ctx.sh.cwd); n++) name = `${to}.${n}`;
      const human = (n: number) => n < 1024 ? '' : n < 1048576 ? ` (${(n / 1024).toFixed(n < 10240 ? 1 : 0)}K)` : ` (${(n / 1048576).toFixed(1)}M)`;
      note(`Length: ${total}${human(total)}${page.status === 206 ? `, ${size}${human(size)} remaining` : ''} [${type}]\nSaving to: ‘${name === '-' ? 'STDOUT' : name}’\n\n`);
      if (name === '-') ctx.out(page.body);
      else {
        try { if (dir) ctx.m.fs.mkdirp(ctx.sh.path(dir), 0o777 & ~ctx.sh.umask, ctx.sh.cred); store(ctx, name, page.body, page.status === 206 || value['output-document'] !== undefined); } catch (error) { tell(`${name}: ${failed(ctx, error)}\n\nCannot write to ‘${name}’ (${failed(ctx, error)}).\n`); return 3; }
      }
      const shown = name.split('/').pop()!, speed = `${(size / 40_000 + 1.2 + ctx.m.world.random()).toFixed(2)} MB/s`, big = total < 1024 ? String(total) : `${(total / 1024).toFixed(2)}K`;
      const wide = 19, skipped = Math.floor((total - size) / total * 19);
      note(`${(shown.length > wide ? shown.slice(0, wide) : shown).padEnd(wide)} 100%[${'+'.repeat(skipped)}${'='.repeat(19 - skipped)}>] ${big.padStart(7)}  --.-KB/s    in 0s      \n\n${stamp()} (${speed}) - ${name === '-' ? 'written to stdout' : `‘${name}’ saved`} [${total}/${total}]\n\n`);
      if (on.has('no-verbose')) tell(`${stamp()} URL:${full} [${total}/${total}] -> "${name}" [1]\n`);
      return 0;
    }
  };
  for (const url of urls) { const code = await one(url); if (code) status = status && status !== code ? Math.min(status, code) : code; }
  if (value['output-file']) store(ctx, value['output-file'], lines.join(''));
  return status;
}

// nc, ncat
const KNOCK = 100;
// Sends text to a program waiting with `nc -l`, and wakes it.
function knock(found: Contact, port: number, text: string, close = true, from?: string): boolean {
  if (!found.ok || !found.machine) return false;
  port = found.port ?? port;
  const waiting = listeners(found.machine).find(entry => entry.port === port && !entry.done && !entry.via);
  if (!waiting) return false;
  waiting.inbox += text; if (from) waiting.from = from;
  if (close) waiting.done = true;
  found.machine.procs.get(waiting.pid)?.signal?.(KNOCK);
  return true;
}
// What a service says first to whoever connects.
function bannerOf(found: Contact, port: number): string {
  if (!found.ok) return '';
  port = found.port ?? port;
  const comm = found.machine ? listening(found.machine).find(entry => entry.port === port)?.unit.comm ?? '' : '';
  if (comm.startsWith('sshd')) return `SSH-2.0-OpenSSH_${found.machine!.distro === 'ubuntu' ? '9.6p1 Ubuntu-3ubuntu13.14' : '8.7'}\r\n`;
  if (/^(master|exim4?|sendmail)$/.test(comm)) return `220 ${found.machine!.hostname}.example.lan ESMTP Postfix\r\n`;
  if (found.outside && [25, 587].includes(port)) return `220 ${found.outside.names[0]} ESMTP\r\n`;
  return '';
}
async function listen(ctx: Ctx, port: number, addr: string | undefined, keep: boolean, proto: 'tcp' | 'udp', loud = false): Promise<number> {
  const { m, sh } = ctx, pid = sh.running?.pid ?? 0;
  const entry: Listener = { proto, port, ...(addr && { addr }), pid, comm: ctx.name, inbox: '', done: false };
  listeners(m).push(entry);
  const take = () => { if (loud && entry.from) ctx.err(ctx.name === 'nc' ? `Connection received on ${entry.from.startsWith('127.') ? 'localhost' : reverse(m, entry.from) ?? entry.from} ${32768 + Math.floor(m.world.random() * 28000)}\n` : `Ncat: Connection from ${entry.from}:${32768 + Math.floor(m.world.random() * 28000)}.\n`); entry.from = undefined; if (entry.inbox) ctx.out(entry.inbox.replace(/\r\n/g, '\n')); entry.inbox = ''; };
  try {
    for (;;) {
      // Nobody can connect to one that a test runs in the foreground: it is ended as by Ctrl+C.
      if (sh.host.instant && !(sh.job ?? sh.root().frontJob)?.behind) throw new Killed(2);
      try { await sh.wait(Infinity); } catch (error) { if (!(error instanceof Killed) || error.signal !== KNOCK) throw error; }
      take();
      if (entry.done) { if (!keep) return 0; entry.done = false; }
    }
  } finally { const list = listeners(m), at = list.indexOf(entry); if (at >= 0) list.splice(at, 1); }
}
// Carries what is typed (or piped in) to the other side, and shows what comes back.
async function talk(ctx: Ctx, found: Contact, port: number, { crlf = false, close = true } = {}): Promise<number> {
  const banner = bannerOf(found, port);
  if (banner) ctx.out(banner.replace(/\r\n/g, '\n'));
  const end = found.ok ? found.port ?? port : port, http = found.ok && (found.machine ? webUnit(found.machine, end) !== undefined : end === 80);
  let request = '';
  knock(found, port, '', false, found.ok ? sourceFor(ctx.m, found.ip) : '');
  const answer = async () => { const [method = '', path = '/'] = request.split(/\r?\n/)[0].split(' '); request = ''; const page = await serve(ctx, found, port, method || 'GET', path); if (page) ctx.out(`HTTP/1.1 ${page.status} ${page.reason}\n${page.headers.map(([key, text]) => `${key}: ${text}\n`).join('')}\n${method === 'HEAD' ? '' : page.body}`); };
  for (;;) {
    const line = await ctx.in.readLine();
    if (line === null) break;
    if (http) { request += `${line}\n`; if (line.replace(/\r$/, '') === '' && request.trim()) { await answer(); if (/HTTP\/1\.0/.test(request)) return 0; } continue; }
    if (!knock(found, port, `${line}${crlf ? '\r\n' : '\n'}`, false) && banner) { if (banner.startsWith('SSH')) { ctx.out('Invalid SSH identification string.\n'); return 0; } if (/^quit/i.test(line)) { ctx.out('221 2.0.0 Bye\n'); return 0; } ctx.out(/^(ehlo|helo)/i.test(line) ? `250 ${found.ok && found.outside ? found.outside.names[0] : 'localhost'}\n` : '502 5.5.2 Error: command not recognized\n'); }
  }
  if (request.trim()) await answer();
  if (close) { knock(found, port, ''); return 0; }
  // OpenBSD's nc stays connected after its input ends, until the other side closes (-N makes it close first).
  const other = found.ok && found.machine && listeners(found.machine).some(entry => entry.port === port);
  if (other) { if (ctx.sh.host.instant && !(ctx.sh.job ?? ctx.sh.root().frontJob)?.behind) throw new Killed(2); await ctx.sh.wait(Infinity); }
  return 0;
}
const ports = (ctx: Ctx, words: string[], proto: string): number[] => words.flatMap(word => { const range = /^(\d+)-(\d+)$/.exec(word); if (range) return Array.from({ length: Math.max(0, Number(range[2]) - Number(range[1]) + 1) }, (_, i) => Number(range[1]) + i); const port = servicePort(ctx.m, word, proto); return port === null || port < 1 ? [-1] : [port]; });
async function nc(ctx: Ctx, args: string[]): Promise<number> {
  if (isAlma(ctx)) return ncat(ctx, args);
  const on = new Set<string>(), rest: string[] = [];
  let own = 0, most = Infinity;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (!arg.startsWith('-') || arg === '-') { rest.push(arg); continue; }
    for (let j = 1; j < arg.length; j++) {
      const c = arg[j];
      if ('wpsqiIOTXxPMmVW'.includes(c)) { const text = arg.slice(j + 1) || args[++i]; if (text === undefined) throw say(`nc: option requires an argument -- '${c}'\n${NC_USAGE}`); if (c === 'w') { most = Number(text); if (!Number.isFinite(most)) throw say('nc: timeout cannot be negative or not a number\n'.replace('cannot be negative or not a number', `invalid: ${text}`)); } else if (c === 'p') own = Number(text); else if (c === 'q') on.add('N'); else if (c !== 's' && c !== 'i') throw cannot(ctx, `-${c}`); break; }
      if ('46CNklnuvzd'.includes(c)) on.add(c); else if (c === 'h') { ctx.err(`OpenBSD netcat (Debian patchlevel 1.226-1ubuntu2)\n${NC_HELP}`); return 0; } else if ('bDFrStUZ'.includes(c)) throw cannot(ctx, `-${c}`); else throw say(`nc: invalid option -- '${c}'\n${NC_USAGE}`);
    }
  }
  const proto = on.has('u') ? 'udp' : 'tcp';
  if (on.has('l')) {
    const [first, second] = rest, word = second ?? (own ? String(own) : first);
    if (word === undefined) throw say('nc: missing port number\n');
    const port = servicePort(ctx.m, word, proto);
    if (port === null) throw say(`nc: service "${word}" unknown\n`);
    if (port < 1024 && !root(ctx)) throw say('nc: Permission denied\n');
    if (listening(ctx.m).some(entry => entry.port === port && entry.proto === proto && !entry.addr?.startsWith('127.'))) throw say('nc: Address already in use\n');
    if (on.has('v')) ctx.err(`Listening on ${second ? first : '0.0.0.0'} ${port}\n`);
    return listen(ctx, port, second ? lookup(ctx.m, first) ?? first : undefined, on.has('k'), proto, on.has('v'));
  }
  if (rest.length < 2) throw say(rest.length ? `nc: missing port number\n` : NC_USAGE);
  const [host, ...words] = rest, ip = lookup(ctx.m, host);
  if (!ip) throw say(`nc: getaddrinfo for host "${host}" port ${words[0]}: ${nameTrouble(ctx.m, host)}\n`);
  let status = 1;
  const list = ports(ctx, words, proto), shown = isIp(host) ? host : `${host} (${ip})`;
  if (list.includes(-1)) throw say(`nc: port number invalid: ${words.find(word => ports(ctx, [word], proto).includes(-1))}\n`);
  for (const port of list) {
    const found = await contact(ctx, ip, port, { proto, most });
    if (!found.ok) {
      const why = found.why === 'timeout' ? most === Infinity ? 'failed: Connection timed out' : 'timed out: Operation now in progress' : found.trouble === 'net' ? 'failed: Network is unreachable' : found.trouble === 'host' ? 'failed: No route to host' : 'failed: Connection refused';
      if (on.has('v') && proto === 'tcp') ctx.err(`nc: connect to ${shown} port ${port} (${proto}) ${why}\n`);
      continue;
    }
    status = 0;
    if (on.has('v') || on.has('z')) { const line = new RegExp(`^([\\w.+-]+)\\s+${port}/${proto}`, 'm').exec(ctx.m.text('/etc/services')); ctx.err(`Connection to ${shown} ${port} port [${proto}/${on.has('n') ? '*' : line?.[1] ?? '*'}] succeeded!\n`); }
    if (!on.has('z')) return talk(ctx, found, port, { crlf: on.has('C'), close: on.has('N') });
  }
  return status;
}
async function ncat(ctx: Ctx, args: string[]): Promise<number> {
  const on = new Set<string>(), rest: string[] = [], version = isAlma(ctx) ? '7.92' : '7.94SVN';
  let most = Infinity;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--version') { ctx.err(`Ncat: Version ${version} ( https://nmap.org/ncat )\n`); return 0; }
    if (arg === '--help' || arg === '-h') { ctx.out(`Ncat ${version} ( https://nmap.org/ncat )\nUsage: ncat [options] [hostname] [port]\n\nこの練習用の環境で使えるオプション（くわしい説明は man で読めます）:\n  -4  -C  -k  -l  -n  -u  -v  -w 秒  -z  --recv-only  --send-only\n`); return 0; }
    if (['--listen', '--verbose', '--udp', '--keep-open', '--send-only', '--recv-only'].includes(arg)) { on.add(({ '--listen': 'l', '--verbose': 'v', '--udp': 'u', '--keep-open': 'k' } as Record<string, string>)[arg] ?? arg); continue; }
    if (arg.startsWith('--')) throw cannot(ctx, arg);
    if (!arg.startsWith('-') || arg === '-') { rest.push(arg); continue; }
    for (let j = 1; j < arg.length; j++) {
      const c = arg[j];
      if ('wpicesgGdox'.includes(c)) { const text = arg.slice(j + 1) || args[++i] || ''; if (c === 'w' || c === 'i') most = parseFloat(text); else if (c === 'p') rest.push(text); else throw cannot(ctx, `-${c}`); break; }
      if ('46Cklnuvz'.includes(c)) on.add(c); else throw say(`${ctx.name === 'nc' ? 'nc' : 'ncat'}: invalid option -- '${c}'\nNcat: Try \`--help' or man(1) ncat for more information, usage options and help. QUITTING.\n`, 2);
    }
  }
  const proto = on.has('u') ? 'udp' : 'tcp', loud = on.has('v'), quit = (text: string, status = 2) => say(`Ncat: ${text} QUITTING.\n`, status);
  if (loud) ctx.err(`Ncat: Version ${version} ( https://nmap.org/ncat )\n`);
  if (on.has('l')) {
    const word = rest.at(-1) ?? '31337', port = Number(word), host = rest.length > 1 ? rest[0] : undefined;
    if (!Number.isInteger(port) || port < 1 || port > 65535) throw quit(`Invalid port number "${word}".`);
    if (port < 1024 && !root(ctx)) throw quit(`bind to 0.0.0.0:${port}: Permission denied.`);
    if (listening(ctx.m).some(entry => entry.port === port && entry.proto === proto)) throw quit(`bind to 0.0.0.0:${port}: Address already in use.`);
    if (loud) ctx.err(`Ncat: Listening on [::]:${port}\nNcat: Listening on 0.0.0.0:${port}\n`);
    return listen(ctx, port, host && (lookup(ctx.m, host) ?? host), on.has('k'), proto, loud);
  }
  if (!rest.length) throw quit('You must specify a host to connect to.');
  const [host, word = '31337'] = rest, port = Number(word);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw quit(`Invalid port number "${word}".`);
  const ip = lookup(ctx.m, host);
  if (!ip) throw quit(`Could not resolve hostname "${host}": ${nameTrouble(ctx.m, host)}.`);
  const found = await contact(ctx, ip, port, { proto, most: Math.min(most, 10) });
  if (!found.ok) { ctx.err(`Ncat: ${found.why === 'timeout' ? 'TIMEOUT' : found.trouble === 'net' ? 'Network is unreachable' : found.trouble === 'host' ? 'No route to host' : 'Connection refused'}.\n`); return 1; }
  if (loud) ctx.err(`Ncat: Connected to ${ip}:${port}.\n`);
  if (on.has('z')) { if (loud) ctx.err('Ncat: 0 bytes sent, 0 bytes received in 0.03 seconds.\n'); return 0; }
  return talk(ctx, found, port, { crlf: on.has('C') });
}

// nmap
const NAMES: Record<number, string> = { 20: 'ftp-data', 21: 'ftp', 22: 'ssh', 23: 'telnet', 25: 'smtp', 37: 'time', 53: 'domain', 79: 'finger', 80: 'http', 81: 'hosts2-ns', 88: 'kerberos-sec', 110: 'pop3', 111: 'rpcbind', 113: 'ident', 119: 'nntp', 135: 'msrpc', 139: 'netbios-ssn', 143: 'imap', 179: 'bgp', 389: 'ldap', 443: 'https', 445: 'microsoft-ds', 465: 'smtps', 514: 'shell', 515: 'printer', 587: 'submission', 631: 'ipp', 636: 'ldapssl', 873: 'rsync', 993: 'imaps', 995: 'pop3s', 1234: 'hotline', 1433: 'ms-sql-s', 1521: 'oracle', 2049: 'nfs', 2222: 'EtherNetIP-1', 3000: 'ppp', 3128: 'squid-http', 3306: 'mysql', 3389: 'ms-wbt-server', 4444: 'krb524', 5000: 'upnp', 5001: 'commplex-link', 5432: 'postgresql', 5900: 'vnc', 6000: 'X11', 7000: 'afs3-fileserver', 7777: 'cbt', 8000: 'http-alt', 8008: 'http', 8080: 'http-proxy', 8081: 'blackice-icecap', 8443: 'https-alt', 8888: 'sun-answerbook', 9000: 'cslistener', 9090: 'zeus-admin', 9100: 'jetdirect', 9999: 'abyss', 10000: 'snet-sensor-mgmt', 12345: 'netbus', 6379: 'redis', 27017: 'mongod' };
// Ports of the list that the usual scan of 1000 leaves out.
const RARE = new Set([6379, 27017]);
const VERSIONS = (ctx: Ctx, found: Contact, port: number): string => {
  if (!found.ok) return '';
  port = found.port ?? port;
  const unit = found.machine ? listening(found.machine).find(entry => entry.port === port)?.unit : undefined;
  void ctx;
  if (found.outside) return [80, 443].includes(port) ? 'nginx 1.24.0 (Ubuntu)' : '';
  if (unit?.comm.startsWith('sshd')) return found.machine!.distro === 'ubuntu' ? 'OpenSSH 9.6p1 Ubuntu 3ubuntu13.14 (Ubuntu Linux; protocol 2.0)' : 'OpenSSH 8.7 (protocol 2.0)';
  const server = /^(nginx|Apache)\/([\d.]+)(?: (\(.*\)))?/.exec(unit?.server ?? '');
  return server ? `${server[1] === 'Apache' ? 'Apache httpd' : 'nginx'} ${server[2]}${server[3] ? ` (${server[1] === 'Apache' ? `(${server[3].slice(1, -1)})` : server[3].slice(1, -1)})` : ''}` : unit?.comm === 'mysqld' || unit?.comm === 'mariadbd' ? 'MySQL (unauthorized)' : '';
};
const arpFails = (m: Machine, ip: string) => arp(m, ip) !== 'ok';
async function nmap(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx, targets: string[] = [];
  let list = '', scan = '', version = false, ping = true, onlyPing = false, fast = false, open = false, names = true;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '-p' || /^-p./.test(arg)) list = arg.slice(2) || args[++i] || ''; else if (arg === '-sV') version = true; else if (arg === '-sn' || arg === '-sP') onlyPing = true; else if (arg === '-Pn' || arg === '-P0') ping = false; else if (arg === '-F') fast = true; else if (arg === '-n') names = false; else if (arg === '--open') open = true;
    else if (/^-s[STU]$/.test(arg)) scan = arg[2]; else if (/^-T[0-5]$/.test(arg) || arg === '-4') continue;
    else if (arg === '-V' || arg === '--version') { ctx.out('Nmap version 7.94SVN ( https://nmap.org )\nPlatform: x86_64-pc-linux-gnu\n'); return 0; }
    else if (arg === '-h' || arg === '--help') { ctx.out(NMAP_USAGE); return 0; }
    else if (arg.startsWith('-')) throw cannot(ctx, arg); else targets.push(arg);
  }
  if (!targets.length) { ctx.out(NMAP_USAGE); return 255; }
  if ((scan === 'S' || scan === 'U') && !root(ctx)) throw say('You requested a scan type which requires root privileges.\nQUITTING!\n');
  const began = m.now(), raw = root(ctx) && scan !== 'T', kind = scan === 'U' ? 'udp' : 'tcp';
  ctx.out(`Starting Nmap ${isAlma(ctx) ? '7.92' : '7.94SVN'} ( https://nmap.org ) at ${formatDate(m, ctx.sh, began, '%Y-%m-%d %H:%M %Z')}\n`);
  let total = 0, up = 0;
  const wanted = list === '-' ? null : list ? [...new Set(list.split(',').flatMap(part => { const [low, high] = part.split('-'); if (high !== undefined) return Array.from({ length: Math.max(0, Number(high || 65535) - Number(low || 1) + 1) }, (_, i) => Number(low || 1) + i); if (/^\d+$/.test(part)) return [Number(part)]; return Object.entries(NAMES).filter(([, name]) => name === part).map(([port]) => Number(port)); }))].sort((a, b) => a - b) : null;
  if (list && list !== '-' && (!wanted!.length || wanted!.some(port => !(port >= 0 && port <= 65535)))) throw say(`Found no matches for the service mask '${list}' and your specified protocols\nQUITTING!\n`);
  let services = false;
  for (const target of targets) {
    const [name, bits] = target.split('/');
    const start = lookup(m, name);
    if (!start) { ctx.err(`Failed to resolve "${target}".\n`); continue; }
    const hosts = bits === undefined ? [start] : allIn(start, Number(bits));
    total += hosts.length;
    for (const ip of hosts) {
      const found: Contact = reach(m, ip);
      // Without root's rights it can only knock on ports 80 and 443 to see whether a host is there.
      const answers = (port: number) => { const result = reach(m, ip, port); return result.ok || result.why === 'refused'; };
      const there = found.ok && arp(m, ip) === 'ok' && (isHere(m, ip) || (route(m, ip) !== null && (root(ctx) || !ping || answers(80) || answers(443))));
      if (!there && ping) { if (hosts.length === 1) await ctx.sh.wait(found.ok && !arpFails(m, ip) ? 0.01 : 3); continue; }
      up++;
      const host = bits === undefined && !isIp(name) ? name : names ? reverse(m, ip) : null;
      let out = `Nmap scan report for ${host ? `${host} (${ip})` : ip}\nHost is up${there ? ` (${((isHere(m, ip) ? 0.00003 : ip.startsWith('192.168.') ? 0.0004 : 0.012) * (0.8 + m.world.random() * 0.5)).toPrecision(2)}s latency)` : ''}.\n`;
      const card = raw && !isHere(m, ip) ? m.world.machines.flatMap(other => net(other).links).find(link => link.addresses.some(a => a.ip === ip))?.mac ?? (ip === '192.168.1.1' ? '52:54:00:12:34:01' : '') : '', mac = card ? `MAC Address: ${card.toUpperCase()} (QEMU virtual NIC)\n` : '';
      if (onlyPing) { ctx.out(out + mac); continue; }
      const pool = wanted ?? (list === '-' ? null : Object.keys(NAMES).map(Number).filter(port => !RARE.has(port))), size = wanted ? wanted.length : list === '-' ? 65535 : fast ? 100 : 1000;
      const known = found.ok && found.machine ? listening(found.machine).map(entry => entry.port) : found.ok && found.outside ? found.outside.ports : [];
      const states = new Map<number, string>();
      let closed = 0, filtered = 0, why = '';
      const look = (port: number) => { const result: Contact = there ? reach(m, ip, port, kind) : { ok: false, why: 'timeout', ip }; if (result.ok) return 'open'; if (result.why === 'refused') return 'closed'; why = result.why === 'timeout' ? 'no-response' : raw ? 'admin-prohibited' : 'host-unreach'; return kind === 'udp' && result.why === 'timeout' ? 'open|filtered' : 'filtered'; };
      for (const port of new Set(pool ?? known)) states.set(port, look(port));
      if (!wanted && !pool) for (const port of [1]) states.set(port, look(port));
      // Those with the commonest answer are only counted, when there are many.
      const other = look(pool?.find(port => !known.includes(port)) ?? 7);
      const rest = size - [...states.values()].filter(state => state !== other).length;
      if (other === 'closed') closed = rest; else filtered = rest;
      const hide = size > 25;
      const rows = [...states].filter(([, state]) => (!hide || state !== other) && (!open || state === 'open')).sort((a, b) => a[0] - b[0]).map(([port, state]) => [`${port}/${kind}`, state, NAMES[port] ?? 'unknown', version && state === 'open' ? VERSIONS(ctx, found, port) : '']);
      if (filtered && why === 'no-response') await ctx.sh.wait(size > 25 ? 4.6 : 1.2);
      if (version && rows.some(row => row[1] === 'open')) { await ctx.sh.wait(6); services = true; }
      if (hide && rows.length) out += `Not shown: ${closed || filtered} ${closed ? 'closed' : filtered ? other : ''} ${kind} ports (${closed ? kind === 'udp' ? 'port-unreach' : raw ? 'reset' : 'conn-refused' : why})\n`;
      if (hide && !rows.length) out += `All ${size} scanned ports on ${host ? `${host} (${ip})` : ip} are in ignored states.\nNot shown: ${closed || filtered} ${closed ? 'closed' : other} ${kind} ports (${closed ? raw ? 'reset' : 'conn-refused' : why})\n`;
      if (rows.length) {
        const all = [['PORT', 'STATE', 'SERVICE', 'VERSION'], ...rows], width = [0, 1, 2].map(i => Math.max(...all.map(row => row[i].length)));
        out += `${hide ? '' : '\n'}${all.map(row => `${row[0].padEnd(width[0])} ${row[1].padEnd(width[1])} ${version ? `${row[2].padEnd(width[2])} ${row[3]}`.trimEnd() : row[2]}\n`).join('')}`;
      }
      out += mac;
      if (version && rows.some(row => /Linux|Ubuntu/.test(row[3]))) out += 'Service Info: OS: Linux; CPE: cpe:/o:linux:linux_kernel\n';
      ctx.out(`${out}\n`);
    }
  }
  if (!total) ctx.err('WARNING: No targets were specified, so 0 hosts scanned.\n');
  if (total && !up && targets.length === 1 && total === 1) ctx.out('Note: Host seems down. If it is really up, but blocking our ping probes, try -Pn\n');
  if (total > 1 && targets.length === 1) await ctx.sh.wait(2.4);
  if (services) ctx.out('Service detection performed. Please report any incorrect results at https://nmap.org/submit/ .\n');
  ctx.out(`Nmap done: ${total} IP address${total === 1 ? '' : 'es'} (${up} host${up === 1 ? '' : 's'} up) scanned in ${Math.max(0.03, (m.now() - began) / 1000 + 0.03).toFixed(2)} seconds\n`);
  return 0;
}
function allIn(ip: string, prefix: number): string[] {
  const size = 2 ** (32 - Math.max(16, prefix)), first = ip.split('.').reduce((n, part) => n * 256 + Number(part), 0), from = Math.floor(first / size) * size;
  return Array.from({ length: size }, (_, i) => [24, 16, 8, 0].map(shift => Math.floor((from + i) / 2 ** shift) % 256).join('.'));
}
programs({ curl, wget, nc, ncat, nmap });
