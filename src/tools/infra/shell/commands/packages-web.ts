// The web servers a package brings: nginx and Apache (apache2, httpd). They read their settings files, so that a changed port, a new
// site and a mistyped line do what they would; the pages come from the site's directory (`webPage` in ../state.ts).
import type { Machine } from '../machine.ts';
import { programs, type Ctx } from '../shell.ts';
import { findUnit, listening, lookup, net, UNIT_CHECKS, UNIT_STARTED, type Unit } from '../state.ts';
import { globRegex } from '../expand.ts';
import { ROOT } from '../vfs.ts';
import { compare, unsupported } from './packages-model.ts';

interface Site { port: number; names: string[]; root: string; file: string; line: number }
interface Listen { port: number; addr: string }
interface Read { sites: Site[]; ports: Listen[]; error?: string; user?: string; warnings: string[] }

// The files an include names, which may hold * in its last part.
function matching(m: Machine, pattern: string): string[] {
  if (!/[*?[]/.test(pattern)) return [pattern];
  const at = pattern.lastIndexOf('/'), dir = m.fs.has(pattern.slice(0, at) || '/');
  if (dir?.type !== 'd') return [];
  const re = globRegex(pattern.slice(at + 1));
  return m.fs.list(dir).filter(name => !name.startsWith('.') && re.test(name)).map(name => `${pattern.slice(0, at)}/${name}`).filter(path => m.fs.has(path)?.type === 'f');
}

// nginx
interface Directive { name: string; args: string[]; block?: Directive[]; file: string; line: number }
class Wrong extends Error {}
const BLOCKS = new Set(['events', 'http', 'server', 'location', 'upstream', 'types', 'if', 'map', 'geo', 'limit_except', 'stream', 'split_clients']);
const SIMPLE = new Set(('user worker_processes error_log pid include worker_connections multi_accept use sendfile tcp_nopush tcp_nodelay types_hash_max_size server_tokens keepalive_timeout keepalive_requests default_type ssl_protocols ssl_prefer_server_ciphers ssl_ciphers ssl_certificate ssl_certificate_key ssl_session_cache ssl_session_timeout ssl_session_tickets ssl_dhparam http2 log_format access_log gzip gzip_vary gzip_proxied gzip_comp_level gzip_buffers gzip_http_version gzip_types gzip_min_length listen root index server_name try_files error_page return rewrite proxy_pass proxy_set_header proxy_http_version proxy_redirect proxy_read_timeout proxy_connect_timeout proxy_buffering proxy_cache proxy_cache_path fastcgi_pass fastcgi_param fastcgi_index fastcgi_split_path_info autoindex alias allow deny auth_basic auth_basic_user_file add_header expires client_max_body_size client_body_buffer_size server_names_hash_bucket_size server_name_in_redirect charset set internal deny_all resolver limit_req limit_req_zone limit_conn limit_conn_zone stub_status daemon master_process load_module worker_rlimit_nofile large_client_header_buffers client_header_buffer_size send_timeout client_body_timeout client_header_timeout open_file_cache server ip_hash least_conn weight keepalive break error_log_not_found log_not_found etag sub_filter real_ip_header set_real_ip_from').split(' '));
const ONE = new Set(['root', 'alias', 'pid', 'default_type', 'keepalive_requests', 'worker_processes', 'worker_connections', 'proxy_pass', 'sendfile', 'tcp_nopush', 'tcp_nodelay', 'gzip', 'autoindex', 'server_tokens', 'client_max_body_size', 'include', 'ssl_certificate', 'ssl_certificate_key', 'types_hash_max_size', 'auth_basic_user_file']);
const PLACES: Record<string, string> = { events: '', http: '', server: 'http upstream', location: 'server location', listen: 'server', server_name: 'server', root: 'http server location if', index: 'http server location', worker_connections: 'events', upstream: 'http', try_files: 'server location', return: 'server location if', proxy_pass: 'location if limit_except' };

function parseNginx(m: Machine, file: string, context: string, depth = 0): Directive[] {
  const node = m.fs.has(file);
  if (node?.type !== 'f' || depth > 10) throw new Wrong(`open() "${file}" failed (2: No such file or directory)`);
  const source = m.fs.text(node);
  let at = 0, line = 1;
  const token = (): { text: string; line: number; quoted?: boolean } | null => {
    for (;;) {
      const c = source[at];
      if (c === undefined) return null;
      if (c === '\n') { line++; at++; } else if (/\s/.test(c)) at++; else if (c === '#') { while (at < source.length && source[at] !== '\n') at++; } else break;
    }
    const from = line, c = source[at];
    if ('{};'.includes(c)) { at++; return { text: c, line: from }; }
    if (c === '"' || c === "'") {
      let out = '';
      for (at++; at < source.length && source[at] !== c; at++) { if (source[at] === '\n') line++; if (source[at] === '\\') at++; out += source[at]; }
      at++;
      return { text: out, line: from, quoted: true };
    }
    let out = '';
    while (at < source.length && !/[\s;]/.test(source[at]) && !(source[at] === '{' && !out.endsWith('$'))) out += source[at++];
    return { text: out, line: from };
  };
  const block = (inside: string, open: boolean): Directive[] => {
    const out: Directive[] = [];
    for (;;) {
      const words: string[] = [];
      let first = 0, end = '';
      for (;;) {
        const next = token();
        if (!next) { if (words.length || open) throw new Wrong(`unexpected end of file, expecting "${words.length ? ';" or "}' : '}'}" in ${file}:${line}`); return out; }
        if (!next.quoted && '{};'.includes(next.text)) {
          if (next.text === '}') { if (words.length || !open) throw new Wrong(`unexpected "}" in ${file}:${next.line}`); return out; }
          if (!words.length) throw new Wrong(`unexpected "${next.text}" in ${file}:${next.line}`);
          end = next.text; first = next.line;
          break;
        }
        words.push(next.text);
      }
      const [name, ...args] = words;
      if (inside === 'types' || inside === 'map' || inside === 'geo' || inside === 'split_clients') { out.push({ name, args, file, line: first }); continue; }
      const known = BLOCKS.has(name) || SIMPLE.has(name);
      if (!known) throw new Wrong(`unknown directive "${name}" in ${file}:${first}`);
      if (PLACES[name] !== undefined && !PLACES[name].split(' ').includes(inside)) throw new Wrong(`"${name}" directive is not allowed here in ${file}:${first}`);
      const blocky = BLOCKS.has(name) && !(name === 'server' && inside === 'upstream');
      if (blocky && end !== '{') throw new Wrong(`directive "${name}" has no opening "{" in ${file}:${first}`);
      if (!blocky && end === '{') throw new Wrong(`directive "${name}" is not terminated by ";" in ${file}:${first}`);
      if (ONE.has(name) ? args.length !== 1 : name === 'listen' || name === 'location' || name === 'server_name' || name === 'index' ? args.length < 1 : false) throw new Wrong(`invalid number of arguments in "${name}" directive in ${file}:${first}`);
      if (name === 'include') {
        const path = args[0].startsWith('/') ? args[0] : `/etc/nginx/${args[0]}`;
        for (const one of matching(m, path)) out.push(...parseNginx(m, one, inside, depth + 1));
        continue;
      }
      out.push({ name, args, file, line: first, ...(blocky && { block: block(name, true) }) });
    }
  };
  return block(context, false);
}
export function readNginx(m: Machine): Read {
  const sites: Site[] = [], ports: Listen[] = [], warnings: string[] = [];
  let user = '';
  try {
    const top = parseNginx(m, '/etc/nginx/nginx.conf', '');
    user = top.find(one => one.name === 'user')?.args[0] ?? '';
    if (user && !m.user(user)) throw new Wrong(`getpwnam("${user}") failed in ${top.find(one => one.name === 'user')!.file}:${top.find(one => one.name === 'user')!.line}`);
    if (!top.some(one => one.name === 'events')) throw new Wrong('no "events" section in configuration');
    const http = top.find(one => one.name === 'http')?.block ?? [], common = http.find(one => one.name === 'root')?.args[0] ?? '/usr/share/nginx/html';
    const defaults = new Map<string, Directive>();
    for (const server of http.filter(one => one.name === 'server')) {
      const inside = server.block ?? [], listens = inside.filter(one => one.name === 'listen');
      const root = inside.find(one => one.name === 'root')?.args[0] ?? inside.find(one => one.name === 'location' && one.args.at(-1) === '/')?.block?.find(one => one.name === 'root')?.args[0] ?? common;
      const names = inside.filter(one => one.name === 'server_name').flatMap(one => one.args);
      for (const one of listens.length ? listens : [{ args: ['80'], file: server.file, line: server.line }]) {
        const text = one.args[0], port = Number(/^\d+$/.test(text) ? text : /:(\d+)$/.exec(text)?.[1] ?? (/^[\d.*[\]:a-z]+$/i.test(text) ? 80 : NaN));
        if (!(port > 0 && port < 65536)) throw new Wrong(`invalid port in "${text}" of the "listen" directive in ${one.file}:${one.line}`);
        if (one.args.includes('default_server')) { if (defaults.has(text)) throw new Wrong(`a duplicate default server for ${/^\d+$/.test(text) ? `0.0.0.0:${port}` : text} in ${one.file}:${one.line}`); defaults.set(text, server); }
        const host = /^\d+$/.test(text) ? '' : text.replace(/:\d+$/, ''), addr = host === '' || host === '*' ? '0.0.0.0' : host.startsWith('[') || host.includes(':') ? host : lookup(m, host);
        if (!addr) throw new Wrong(`host not found in "${text}" of the "listen" directive in ${one.file}:${one.line}`);
        if (!ports.some(other => other.port === port && other.addr === addr)) ports.push({ port, addr });
        const site = { port, names, root: root.replace(/\/$/, ''), file: server.file, line: server.line };
        if (one.args.includes('default_server')) sites.unshift(site); else sites.push(site);
      }
    }
  } catch (error) { if (!(error instanceof Wrong)) throw error; return { sites, ports: [], error: error.message, warnings }; }
  // An address of its own needs no socket when the same port is open on all of them.
  return { sites, ports: ports.filter(one => /^(0\.0\.0\.0|\[)/.test(one.addr) || !ports.some(other => other.port === one.port && other.addr === '0.0.0.0')), warnings, user };
}
const use = (unit: Unit, read: Read) => { unit.ports = read.ports.sort((a, b) => a.port - b.port).map(({ port, addr }) => ({ proto: 'tcp' as const, port, ...(addr && { addr }) })); unit.sites = read.sites.map(({ port, names, root }) => ({ port, names, root })); };
const all = (addr = '') => /^(0\.0\.0\.0|\*|\[?::\]?|)$/.test(addr);
// What keeps the server from opening a port: another program that has it, or an address this computer has not got.
function blocked(m: Machine, unit: Unit, ports: Listen[]): { port: number; addr: string; why: string } | undefined {
  for (const { port, addr } of ports) {
    const at = addr || '0.0.0.0', own = all(addr) || addr.startsWith('[') || addr.startsWith('127.') || net(m).links.some(link => link.addresses.some(a => a.ip === addr));
    if (!own) return { port, addr: at, why: '(99: Cannot assign requested address)' };
    if (listening(m).some(other => other.port === port && other.proto === 'tcp' && other.unit.name !== unit.name && (all(addr) || all(other.addr) || other.addr === addr))) return { port, addr: at, why: '(98: Address already in use)' };
  }
}
const clock = (ctx: Ctx) => { const d = new Date(ctx.m.now() + 9 * 3600_000).toISOString(); return `${d.slice(0, 10).replace(/-/g, '/')} ${d.slice(11, 19)}`; };

UNIT_CHECKS['nginx.service'] = (m, unit, action) => {
  const read = readNginx(m);
  if (read.error) return [`nginx: [emerg] ${read.error}`, 'nginx: configuration file /etc/nginx/nginx.conf test failed'];
  const bad = blocked(m, unit, read.ports);
  if (bad) return action === 'reload' ? null : [`nginx: [emerg] bind() to ${bad.addr}:${bad.port} failed ${bad.why}`, ...(bad.why.startsWith('(98') ? ['nginx: [emerg] still could not bind()'] : [])];
  use(unit, read);
  return null;
};

// Apache: a line is a directive or the start or end of a <Section>.
const APACHE_KNOWN = new Set(('ServerRoot Listen Include IncludeOptional User Group ServerAdmin ServerName ServerAlias DocumentRoot DirectoryIndex ErrorLog LogLevel LogFormat CustomLog AddDefaultCharset EnableSendfile AllowOverride Require Options Order Allow Deny ErrorDocument Alias ScriptAlias LoadModule TypesConfig AddType AddHandler AddCharset AddEncoding SetHandler Timeout KeepAlive MaxKeepAliveRequests KeepAliveTimeout HostnameLookups PidFile DefaultRuntimeDir AccessFileName Mutex ServerTokens ServerSignature TraceEnable Header RequestHeader RewriteEngine RewriteCond RewriteRule Redirect RedirectMatch RedirectPermanent SSLEngine SSLCertificateFile SSLCertificateKeyFile SSLProtocol SSLCipherSuite SSLHonorCipherOrder ProxyPass ProxyPassReverse ProxyPreserveHost ProxyRequests AuthType AuthName AuthUserFile AuthGroupFile AuthBasicProvider SetEnv SetEnvIf PassEnv Protocols FileETag ExpiresActive ExpiresByType IndexOptions MaxRequestWorkers StartServers ThreadsPerChild UserDir LimitRequestBody Define UnDefine AddIcon ReadmeName HeaderName IndexIgnore AddOutputFilterByType FilterDeclare BrowserMatch CGIMapExtension MIMEMagicFile Use').toLowerCase().split(' '));
const SECTIONS = new Set(['virtualhost', 'directory', 'directorymatch', 'files', 'filesmatch', 'location', 'locationmatch', 'ifmodule', 'ifdefine', 'ifversion', 'limit', 'limitexcept', 'if', 'elseif', 'else', 'requireall', 'requireany', 'requirenone', 'proxy', 'proxymatch']);
export function readApache(m: Machine): Read {
  const ubuntu = m.distro === 'ubuntu', main = ubuntu ? '/etc/apache2/apache2.conf' : '/etc/httpd/conf/httpd.conf', root = ubuntu ? '/etc/apache2' : '/etc/httpd';
  const sites: Site[] = [], ports: Listen[] = [], warnings: string[] = [];
  let common = ubuntu ? '/var/www/html' : '/var/www/html', named = false, user = 'www-data';
  const modules = new Set<string>();
  const env: Record<string, string> = {};
  for (const [, name, value] of m.text('/etc/apache2/envvars').matchAll(/^(?:export )?(\w+)=(\S+)/gm)) env[name] = value;
  const fill = (text: string) => text.replace(/\$\{(\w+)\}/g, (whole, name: string) => env[name] ?? whole);
  const file = (path: string, depth = 0) => {
    const node = m.fs.has(path);
    if (node?.type !== 'f' || depth > 10) throw new Wrong(`AH00526: Syntax error on line 1 of ${main}:\nCould not open configuration file ${path}: No such file or directory`);
    const open: { name: string; shown: string; line: number; off: boolean; site?: Site[] }[] = [];
    const lines = m.fs.text(node).split('\n');
    for (let n = 0; n < lines.length; n++) {
      let text = lines[n], from = n + 1;
      while (text.endsWith('\\') && n + 1 < lines.length) text = `${text.slice(0, -1)} ${lines[++n].trim()}`;
      from = n + 1;
      text = text.trim();
      if (!text || text.startsWith('#')) continue;
      const wrong = (why: string) => { throw new Wrong(`AH00526: Syntax error on line ${from} of ${path}:\n${why}`); };
      const start = /^<(\w+)\s*([^>]*)>?$/.exec(text), end = /^<\/(\w+)>$/.exec(text), off = open.some(one => one.off);
      if (end) {
        const last = open.pop();
        if (!last) wrong(`</${end[1]}> without matching <${end[1]}> section`);
        if (last!.name !== end[1].toLowerCase()) wrong(`Expected </${last!.shown}> but saw </${end[1]}>`);
        continue;
      }
      if (start) {
        if (!SECTIONS.has(start[1].toLowerCase())) wrong(`Invalid command '<${start[1]}', perhaps misspelled or defined by a module not included in the server configuration`);
        if (!text.endsWith('>')) wrong(`<${start[1]}> directive missing closing '>'`);
        const name = start[1].toLowerCase(), arg = start[2].trim();
        const site = name === 'virtualhost' && !off ? arg.split(/\s+/).map(one => ({ port: Number(/:(\d+)$/.exec(one)?.[1] ?? 80), names: [], root: '', file: path, line: from })) : undefined;
        if (site) sites.push(...site);
        open.push({ name, shown: start[1], line: from, off: name === 'ifmodule' && (arg.startsWith('!') ? modules.has(arg.slice(1).replace(/^mod_|_module$|\.c$/g, '')) : !modules.has(arg.replace(/^mod_|_module$|\.c$/g, ''))), site });
        continue;
      }
      if (off) continue;
      const words = fill(text).match(/"[^"]*"|\S+/g)!.map(word => word.replace(/^"|"$/g, '')), key = words[0].toLowerCase(), value = words[1] ?? '';
      if (!APACHE_KNOWN.has(key)) wrong(`Invalid command '${words[0]}', perhaps misspelled or defined by a module not included in the server configuration`);
      const module = ({ rewriteengine: 'rewrite', rewriterule: 'rewrite', rewritecond: 'rewrite', sslengine: 'ssl', sslcertificatefile: 'ssl', proxypass: 'proxy', proxypassreverse: 'proxy', header: 'headers' } as Record<string, string>)[key];
      if (ubuntu && module && !modules.has(module)) wrong(`Invalid command '${words[0]}', perhaps misspelled or defined by a module not included in the server configuration`);
      const here = open.findLast(one => one.site)?.site;
      if (key === 'loadmodule') modules.add(value.replace(/_module$/, ''));
      else if (key === 'include' || key === 'includeoptional') { const full = value.startsWith('/') ? value : `${root}/${value}`; for (const one of matching(m, full)) if (key === 'include' || m.fs.has(one)) file(one, depth + 1); } else if (key === 'listen') { const port = Number(/(\d+)$/.exec(value)?.[1]); if (!(port > 0 && port < 65536)) wrong('Port must be specified'); const host = value.replace(/:?\d+$/, ''), addr = host === '0.0.0.0' || !host ? host : host === '*' ? '' : lookup(m, host) ?? host; if (!ports.some(one => one.port === port && one.addr === addr)) ports.push({ port, addr }); } else if (key === 'documentroot') { const at = value.replace(/\/$/, ''); if (here) for (const site of here) site.root = at; else common = at; if (!m.fs.has(at)) warnings.push(`AH00112: Warning: DocumentRoot [${at}] does not exist`); } else if (key === 'servername') { if (here) for (const site of here) site.names.unshift(value); else named = true; } else if (key === 'serveralias') { if (here) for (const site of here) site.names.push(...words.slice(1)); } else if (key === 'user') user = value;
    }
    const left = open.at(-1);
    if (left) throw new Wrong(depth ? `AH00526: Syntax error on line ${left.line} of ${path}:\n<${left.shown}> was not closed.` : `AH00526: Syntax error on line ${left.line} of ${path}:\n<${left.shown}> was not closed.`);
  };
  try {
    file(main);
    if (!ports.length) throw new Wrong('no listening sockets available, shutting down');
  } catch (error) { if (!(error instanceof Wrong)) throw error; return { sites: [], ports: [], error: error.message, warnings }; }
  for (const site of sites) site.root ||= common;
  for (const { port } of ports) if (!sites.some(site => site.port === port)) sites.push({ port, names: [], root: common, file: main, line: 0 });
  if (!named) warnings.push(`AH00558: ${ubuntu ? 'apache2' : 'httpd'}: Could not reliably determine the server's fully qualified domain name, using ${ubuntu ? '127.0.1.1' : 'fe80::5054:ff:fe12:3420'}. Set the 'ServerName' directive globally to suppress this message`);
  return { sites, ports, warnings, user };
}
for (const name of ['apache2.service', 'httpd.service']) UNIT_CHECKS[name] = (m, unit, action) => {
  const read = readApache(m);
  if (read.error) return read.error.split('\n');
  const bad = blocked(m, unit, read.ports);
  if (bad) return action === 'reload' ? null : [...read.warnings.filter(text => text.startsWith('AH00558')), `${bad.why.replace(/^\((\d+): (.*)\)$/, '($1)$2')}: AH00072: make_sock: could not bind to address ${bad.addr}:${bad.port}`, 'no listening sockets available, shutting down', 'AH00015: Unable to open logs'];
  use(unit, read);
  return null;
};

async function control(ctx: Ctx, action: string, unit: string): Promise<number> {
  return ctx.sh.invoke(['systemctl', action, unit], { functions: false, builtin: false });
}
async function apache(ctx: Ctx, args: string[]): Promise<number> {
  const ubuntu = ctx.m.distro === 'ubuntu', name = ubuntu ? 'apache2' : 'httpd', flag = args[0] === '-k' ? args[1] : args[0];
  const test = () => { const read = readApache(ctx.m); if (!read.error) for (const text of read.warnings) ctx.err(`${text}\n`); return read; };
  switch (flag) {
    case '-v': ctx.out(ubuntu ? 'Server version: Apache/2.4.58 (Ubuntu)\nServer built:   2026-12-10T14:31:23\n' : 'Server version: Apache/2.4.62 (AlmaLinux)\nServer built:   Jan 29 2025 00:00:00\n'); return 0;
    case 'configtest': case '-t': {
      const { error } = test();
      if (error) { ctx.err(`${error}\n`); return 1; }
      ctx.err('Syntax OK\n');
      return 0;
    }
    case '-S': {
      const { error, sites } = test();
      if (error) { ctx.err(`${error}\n`); return 1; }
      ctx.out('VirtualHost configuration:\n');
      for (const site of sites.filter(one => one.line)) ctx.out(`${`*:${site.port}`.padEnd(23)}${site.names[0] ?? `${ctx.m.hostname}.example.lan`} (${site.file}:${site.line})\n`);
      ctx.out(`ServerRoot: "${ubuntu ? '/etc/apache2' : '/etc/httpd'}"\nMain DocumentRoot: "${sites.at(-1)?.root ?? '/var/www/html'}"\n`);
      return 0;
    }
    case 'start': case 'stop': case 'restart': case 'graceful': case 'graceful-stop': {
      const action = flag === 'graceful' ? 'reload' : flag === 'graceful-stop' ? 'stop' : flag;
      if (ubuntu && action !== 'reload') ctx.out(`Invoking 'systemctl ${action} apache2'.\nUse 'systemctl status apache2' for more info.\n`);
      return control(ctx, action, name);
    }
    case 'status': return control(ctx, 'status', name);
  }
  if (flag === undefined && ubuntu) { ctx.out('Usage: /usr/sbin/apache2ctl start|stop|restart|graceful|graceful-stop|configtest|status|fullstatus|help\n       /usr/sbin/apache2ctl <apache2 args>\n       /usr/sbin/apache2ctl -h            (for help on <apache2 args>)\n'); return 1; }
  return unsupported(ctx, flag ?? '');
}

// a2ensite and its kin: links between ...-available and ...-enabled.
function toggle(kind: 'site' | 'mod' | 'conf', on: boolean) {
  return (ctx: Ctx, args: string[]): number => {
    const { m } = ctx, dir = `/etc/apache2/${kind}s`, ending = kind === 'mod' ? '.load' : '.conf', Kind = { site: 'Site', mod: 'Module', conf: 'Conf' }[kind], word = { site: 'site', mod: 'module', conf: 'conf' }[kind];
    const list = (which: string) => { const node = m.fs.has(which); return node ? m.fs.list(node).filter(name => name.endsWith(ending)).map(name => name.slice(0, -ending.length)).sort(compare) : []; };
    if (!args.length) { ctx.out(`Your choices are: ${list(`${dir}-${on ? 'available' : 'enabled'}`).join(' ')}\nWhich ${word}(s) do you want to ${on ? 'enable' : 'disable'} (wildcards ok)?\n`); return 0; }
    let status = 0, changed = false;
    for (const raw of args) {
      const name = raw.replace(/\.(conf|load)$/, ''), from = `${dir}-available/${name}${ending}`, to = `${dir}-enabled/${name}${ending}`;
      if (!m.fs.has(from)) { ctx.err(`ERROR: ${Kind} ${name} does not exist!\n`); status = 1; continue; }
      const there = m.fs.has(to, ROOT, '/', false);
      if (Boolean(there) === on) { ctx.out(`${Kind} ${name} already ${on ? 'enabled' : 'disabled'}\n`); continue; }
      if (on) ctx.out(`Enabling ${word} ${name}.\n`);
      try { if (on) m.fs.symlink(`../${kind}s-available/${name}${ending}`, to, ctx.sh.cred); else m.fs.unlink(to, ctx.sh.cred); } catch (error) { ctx.err(on ? `Could not create ${to}: ${(error as Error).message}\n` : `Could not remove ${to}: ${(error as Error).message}\n`); status = 1; continue; }
      if (!on) ctx.out(`${Kind} ${name} disabled.\n`);
      changed = true;
    }
    if (changed) ctx.out(`To activate the new configuration, you need to run:\n  systemctl ${kind === 'mod' ? 'restart' : 'reload'} apache2\n`);
    return status;
  };
}

async function nginx(ctx: Ctx, args: string[]): Promise<number> {
  const { m } = ctx, box = m.parts.has('container'), version = (box && findUnit(m, 'nginx.service')?.server) || (m.distro === 'ubuntu' ? 'nginx/1.24.0 (Ubuntu)' : 'nginx/1.20.1'), main = '/etc/nginx/nginx.conf';
  const [flag, value] = args;
  if (flag === '-v' || flag === '-V') { ctx.err(`nginx version: ${version}\n`); return 0; }
  if (flag === '-t' || flag === '-T') {
    const read = readNginx(m), stamp = clock(ctx), pid = ctx.sh.running?.pid ?? 1, quiet = args.includes('-q');
    if (ctx.sh.cred.uid !== 0 && read.user) ctx.err(`nginx: [warn] the "user" directive makes sense only if the master process runs with super-user privileges, ignored in ${main}:${m.text(main).split('\n').findIndex(line => /^user\b/.test(line)) + 1}\n`);
    if (read.error) { ctx.err(`${stamp} [emerg] ${pid}#${pid}: ${read.error}\nnginx: configuration file ${main} test failed\n`); return 1; }
    if (!quiet) ctx.err(`nginx: the configuration file ${main} syntax is ok\n`);
    if (ctx.sh.cred.uid !== 0) { ctx.err(`${stamp} [emerg] ${pid}#${pid}: open() "/run/nginx.pid" failed (13: Permission denied)\nnginx: configuration file ${main} test failed\n`); return 1; }
    const unit = findUnit(m, 'nginx.service'), bad = unit && blocked(m, unit, read.ports);
    if (bad?.why.startsWith('(99')) { ctx.err(`nginx: [emerg] bind() to ${bad.addr}:${bad.port} failed ${bad.why}\nnginx: configuration file ${main} test failed\n`); return 1; }
    if (!quiet) ctx.err(`nginx: configuration file ${main} test is successful\n`);
    if (flag === '-T') ctx.out(`# configuration file ${main}:\n${m.text(main)}\n`);
    return 0;
  }
  const running = findUnit(m, 'nginx.service')?.active === 'active';
  if (flag === '-s') {
    if (!['reload', 'stop', 'quit', 'reopen'].includes(value ?? '')) { ctx.err(value ? `nginx: invalid option: "-s ${value}"\n` : 'nginx: option "-s" requires parameter\n'); return 1; }
    if (!running) { ctx.err(`${clock(ctx)} [error] 1#1: open() "/run/nginx.pid" failed (2: No such file or directory)\n`.replace(/1#1/, () => { const pid = ctx.sh.running?.pid ?? 1; return `${pid}#${pid}`; })); return 1; }
    if (ctx.sh.cred.uid !== 0) { ctx.err('nginx: [alert] kill(1, 1) failed (1: Operation not permitted)\n'); return 1; }
    if (box) {
      if (value === 'reload' || value === 'reopen') { ctx.err(`nginx: -s ${value}: 練習用の環境のコンテナでは使えません（設定を変えたら docker restart で始め直してください）\n`); return 2; }
      const pid = ctx.sh.running?.pid ?? 1;
      ctx.err(`${clock(ctx)} [notice] ${pid}#${pid}: signal process started\n`); m.kill(1, value === 'stop' ? 15 : 3); return 0;
    }
    return value === 'reopen' ? 0 : control(ctx, value === 'reload' ? 'reload' : 'stop', 'nginx');
  }
  if (flag === undefined) {
    if (running) { const first = readNginx(m).ports[0] ?? { addr: '0.0.0.0', port: 80 }; for (let i = 0; i < 5; i++) ctx.err(`nginx: [emerg] bind() to ${first.addr}:${first.port} failed (98: Address already in use)\n`); ctx.err('nginx: [emerg] still could not bind()\n'); return 1; }
    if (box) { ctx.err('nginx: コンテナの中で手で始めることは、練習用の環境ではできません（docker run で始めてください）\n'); return 2; }
    return control(ctx, 'start', 'nginx');
  }
  ctx.err(/^-[?hcgpqe]/.test(flag) ? `nginx: ${flag}: このオプションは練習用の環境では使えません\n` : `nginx: invalid option: "${flag}"\n`);
  return 1;
}

// The processes that answer, each as the user the settings name.
const workers = (args: (unit: Unit) => string, count: number) => (m: Machine, unit: Unit) => {
  const user = m.user(m.distro === 'ubuntu' ? 'www-data' : unit.comm === 'nginx' ? 'nginx' : 'apache');
  for (let i = 0; i < count; i++) m.spawn({ args: args(unit), comm: unit.comm, ppid: unit.pid, uid: user?.uid ?? 33, stat: 'S', unit: unit.name, rss: 4100, vsz: 12800 });
};
UNIT_STARTED['nginx.service'] = workers(() => 'nginx: worker process', 2);
UNIT_STARTED['apache2.service'] = workers(unit => unit.exec, 2);
UNIT_STARTED['httpd.service'] = workers(unit => unit.exec, 4);
programs({
  nginx, apache2ctl: apache, apachectl: apache, apache2: apache, httpd: apache,
  a2ensite: toggle('site', true), a2dissite: toggle('site', false), a2enmod: toggle('mod', true), a2dismod: toggle('mod', false), a2enconf: toggle('conf', true), a2disconf: toggle('conf', false),
});
