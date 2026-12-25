// The images `docker` can fetch here, and the small computer a container made from one is. It has its own files, users, network
// address and processes, and shares only the kernel's version with the computer it runs on.
import { Machine, type World } from '../machine.ts';
import { PROGRAMS } from '../shell.ts';
import { firewall, net, services, type Unit } from '../state.ts';
import { ROOT } from '../vfs.ts';
import { furnish } from './packages.ts';
import type { Built } from './container-build.ts';

export interface Image {
  name: string; tags: string[]; id: string; digest: string; layers: string[]; mb: number; packed: number; days: number;
  cmd: string[]; entry?: string[]; env?: string[]; port?: number; stop?: string;
  make?: (m: Machine) => void;
  // Made here by a Dockerfile (./container-build.ts).
  built?: Built;
}
// Set once ./container-build.ts is there: what makes an image of what it built.
export const MAKER: { revive?: (built: Built) => Image } = {};
// Numbers that look like a hash, always the same for the same words.
export function hashOf(text: string, length = 64): string {
  let a = 0x811c9dc5, b = 0x1b873593, out = '';
  for (let round = 0; out.length < length; round++) {
    for (const c of `${text}/${round}`) { a = Math.imul(a ^ c.charCodeAt(0), 16777619) >>> 0; b = Math.imul(b + a, 2246822519) >>> 0; b = (b ^ (b >>> 13)) >>> 0; }
    out += a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
  }
  return out.slice(0, length);
}
const image = (name: string, tags: string[], layers: number, mb: number, packed: number, days: number, rest: Pick<Image, 'cmd' | 'make'> & Partial<Image>): Image => ({ name, tags, id: hashOf(`image ${name}:${tags[0]}`), digest: hashOf(`digest ${name}:${tags[0]}`), layers: Array.from({ length: layers }, (_, i) => hashOf(`layer ${name}:${tags[0]} ${i}`, 12)), mb, packed, days, ...rest });

const UBUNTU = 'apt base-files base-passwd bash bsdutils coreutils dash debconf debianutils diffutils dpkg e2fsprogs findutils grep gzip hostname init-system-helpers libc-bin libc6 login logsave mawk mount ncurses-base ncurses-bin passwd perl-base procps sed sensible-utils sysvinit-utils tar ubuntu-keyring util-linux libacl1 libapt-pkg6.0t64 libbz2-1.0 libcrypt1 libgcc-s1 liblzma5 libpam0g libselinux1 libssl3t64 libstdc++6 libsystemd0 libtinfo6 libzstd1 zlib1g'.split(' ');
const DEBIAN = UBUNTU.filter(name => !['procps', 'ubuntu-keyring'].includes(name));
const ALMA = 'almalinux-release almalinux-repos almalinux-gpg-keys basesystem bash coreutils crypto-policies curl dnf dnf-data filesystem findutils gawk glibc glibc-common grep gzip hostname iputils less ncurses-base ncurses-libs openssl-libs pam rootfiles rpm rpm-libs sed setup shadow-utils tar tzdata util-linux vim-minimal xz yum zlib'.split(' ');
const BUSY = 'sh ls cat echo grep egrep fgrep sed awk ps top vi wget ping ip id whoami hostname uname mkdir rmdir rm cp mv touch ln chmod chown find sort uniq wc head tail tar gzip gunzip zcat date sleep kill killall env printf test [ cut tr tee df du free mount pwd more less nslookup nc netstat tty true false seq basename dirname readlink realpath stat md5sum sha256sum xargs which dmesg uptime su passwd adduser addgroup sync yes watch diff rev od'.split(' ');

const passwd = (extra = '') => `root:x:0:0:root:/root:/bin/bash\ndaemon:x:1:1:daemon:/usr/sbin:/usr/sbin/nologin\nbin:x:2:2:bin:/bin:/usr/sbin/nologin\nsys:x:3:3:sys:/dev:/usr/sbin/nologin\nmail:x:8:8:mail:/var/mail:/usr/sbin/nologin\nwww-data:x:33:33:www-data:/var/www:/usr/sbin/nologin\nnobody:x:65534:65534:nobody:/nonexistent:/usr/sbin/nologin\n_apt:x:42:65534::/nonexistent:/usr/sbin/nologin\n${extra}`;
const group = (extra = '') => `root:x:0:\ndaemon:x:1:\nbin:x:2:\nsys:x:3:\nadm:x:4:\ntty:x:5:\ndisk:x:6:\nmail:x:8:\nshadow:x:42:\nwww-data:x:33:\nstaff:x:50:\nusers:x:100:\nnogroup:x:65534:\n${extra}`;
const BASHRC = "[ -z \"$PS1\" ] && return\nPS1='\\u@\\h:\\w\\$ '\nalias ls='ls --color=auto'\nalias grep='grep --color=auto'\nalias ll='ls -alF'\nalias la='ls -A'\nalias l='ls -CF'\n";

function debian(m: Machine, names: string[], release: string, extra: { users?: string; groups?: string } = {}) {
  m.put('/etc/passwd', passwd(extra.users)); m.put('/etc/group', group(extra.groups));
  m.put('/usr/lib/os-release', release); m.put('/etc/debian_version', 'trixie/sid\n');
  furnish(m, names);
  m.put('/etc/bash.bashrc', "[ -z \"$PS1\" ] && return\nPS1='\\u@\\h:\\w\\$ '\n");
  m.put('/root/.bashrc', BASHRC); m.put('/root/.profile', '# ~/.profile\n[ -f ~/.bashrc ] && . ~/.bashrc\n');
}
const osRelease = (name: string, id: string, version: string, code: string) => `PRETTY_NAME="${name} ${version}"\nNAME="${name}"\nVERSION_ID="${version.split(' ')[0].split('.').slice(0, 2).join('.')}"\nVERSION="${version}"\nVERSION_CODENAME=${code}\nID=${id}\n`;
const server = (m: Machine, unit: Pick<Unit, 'name' | 'comm' | 'exec'> & Partial<Unit>) => services(m).units.push({ description: unit.comm, path: '', type: 'simple', active: 'inactive', sub: 'dead', enabled: 'static', preset: 'enabled', ...unit });
const program = (m: Machine, path: string, bin?: string) => { const node = m.put(path, bin ? '' : '#!/bin/sh\n# （練習用に中身を省いてあります）\n', { mode: 0o755 }); if (bin && PROGRAMS.has(bin)) node.bin = bin; if (bin) node.size = 65000 + bin.length * 731; };

const NGINX_PAGE = `<!DOCTYPE html>
<html>
<head>
<title>Welcome to nginx!</title>
<style>
html { color-scheme: light dark; }
body { width: 35em; margin: 0 auto;
font-family: Tahoma, Verdana, Arial, sans-serif; }
</style>
</head>
<body>
<h1>Welcome to nginx!</h1>
<p>コンテナの nginx が返した、練習用のページです。</p>

<p><em>Thank you for using nginx.</em></p>
</body>
</html>
`;
export const IMAGES: Image[] = [
  image('hello-world', ['latest', 'linux'], 1, 0.0259, 0.00953, 130, { cmd: ['/hello'], make: undefined }),
  image('ubuntu', ['latest', '24.04', 'noble'], 1, 119, 31.7, 8, { cmd: ['/bin/bash'], make: m => debian(m, UBUNTU, osRelease('Ubuntu', 'ubuntu', '24.04.5 LTS', 'noble')) }),
  image('debian', ['latest', '12', 'bookworm'], 1, 186, 52.5, 11, { cmd: ['bash'], make: m => debian(m, DEBIAN, osRelease('Debian GNU/Linux', 'debian', '12 (bookworm)', 'bookworm')) }),
  image('almalinux', ['latest', '9'], 1, 288, 76.8, 20, { cmd: ['/bin/bash'], make: m => {
    m.put('/etc/passwd', 'root:x:0:0:root:/root:/bin/bash\nbin:x:1:1:bin:/bin:/sbin/nologin\ndaemon:x:2:2:daemon:/sbin:/sbin/nologin\nnobody:x:65534:65534:Kernel Overflow User:/:/sbin/nologin\n'); m.put('/etc/group', 'root:x:0:\nbin:x:1:\ndaemon:x:2:\nsys:x:3:\ntty:x:5:\nwheel:x:10:\nnobody:x:65534:\n');
    m.put('/usr/lib/os-release', 'NAME="AlmaLinux"\nVERSION="9.6 (Sage Margay)"\nID="almalinux"\nID_LIKE="rhel centos fedora"\nVERSION_ID="9.6"\nPLATFORM_ID="platform:el9"\nPRETTY_NAME="AlmaLinux 9.6 (Sage Margay)"\n'); m.put('/etc/almalinux-release', 'AlmaLinux release 9.6 (Sage Margay)\n'); m.fs.symlink('almalinux-release', '/etc/redhat-release', ROOT);
    furnish(m, ALMA);
    m.put('/etc/bashrc', "PS1='[\\u@\\h \\W]\\$ '\n"); m.put('/root/.bashrc', '# .bashrc\n. /etc/bashrc\n'); m.put('/root/.bash_profile', '# .bash_profile\n. ~/.bashrc\n');
  } }),
  image('alpine', ['latest', '3.22'], 1, 13.3, 3.86, 40, { cmd: ['/bin/sh'], make: m => {
    m.put('/etc/passwd', 'root:x:0:0:root:/root:/bin/sh\nbin:x:1:1:bin:/bin:/sbin/nologin\ndaemon:x:2:2:daemon:/sbin:/sbin/nologin\nguest:x:405:100:guest:/dev/null:/sbin/nologin\nnobody:x:65534:65534:nobody:/:/sbin/nologin\n'); m.put('/etc/group', 'root:x:0:root\nbin:x:1:root,bin,daemon\ndaemon:x:2:root,bin,daemon\ntty:x:5:\nwheel:x:10:root\nusers:x:100:guest\nnobody:x:65534:\n');
    m.put('/usr/lib/os-release', 'NAME="Alpine Linux"\nID=alpine\nVERSION_ID=3.22.2\nPRETTY_NAME="Alpine Linux v3.22"\n'); m.put('/etc/alpine-release', '3.22.2\n');
    for (const name of BUSY) if (PROGRAMS.has(name)) program(m, `/usr/bin/${name}`, name);
    program(m, '/usr/sbin/apk', 'apk');
  } }),
  image('nginx', ['latest', '1.29', 'stable'], 7, 225, 59.8, 13, { cmd: ['nginx', '-g', 'daemon off;'], entry: ['/docker-entrypoint.sh'], env: ['NGINX_VERSION=1.29.4'], port: 80, stop: 'quick', make: m => {
    debian(m, [...DEBIAN, 'curl'], osRelease('Debian GNU/Linux', 'debian', '13 (trixie)', 'trixie'), { users: 'nginx:x:101:101:nginx user:/nonexistent:/bin/false\n', groups: 'nginx:x:101:\n' });
    m.put('/etc/nginx/nginx.conf', '\nuser  nginx;\nworker_processes  auto;\n\nerror_log  /var/log/nginx/error.log notice;\npid        /run/nginx.pid;\n\n\nevents {\n    worker_connections  1024;\n}\n\n\nhttp {\n    include       /etc/nginx/mime.types;\n    default_type  application/octet-stream;\n\n    access_log  /var/log/nginx/access.log;\n\n    sendfile        on;\n    keepalive_timeout  65;\n\n    include /etc/nginx/conf.d/*.conf;\n}\n');
    m.put('/etc/nginx/conf.d/default.conf', 'server {\n    listen       80;\n    listen  [::]:80;\n    server_name  localhost;\n\n    location / {\n        root   /usr/share/nginx/html;\n        index  index.html index.htm;\n    }\n\n    error_page   500 502 503 504  /50x.html;\n    location = /50x.html {\n        root   /usr/share/nginx/html;\n    }\n}\n');
    m.put('/etc/nginx/mime.types', '# 練習用に短くしてあります\ntypes {\n    text/html  html htm;\n    text/css   css;\n}\n');
    m.put('/usr/share/nginx/html/index.html', NGINX_PAGE); m.put('/usr/share/nginx/html/50x.html', '<!DOCTYPE html>\n<html>\n<head>\n<title>Error</title>\n</head>\n<body>\n<h1>An error occurred.</h1>\n</body>\n</html>\n');
    m.put('/var/log/nginx/access.log', ''); m.put('/var/log/nginx/error.log', '');
    program(m, '/docker-entrypoint.sh'); program(m, '/usr/sbin/nginx', 'nginx');
    server(m, { name: 'nginx.service', comm: 'nginx', exec: 'nginx: master process nginx -g daemon off;', user: 'nginx', ports: [{ proto: 'tcp', port: 80 }], root: '/usr/share/nginx/html', index: ['index.html', 'index.htm'], server: 'nginx/1.29.4' });
  } }),
  image('httpd', ['latest', '2.4'], 6, 177, 45.2, 16, { cmd: ['httpd-foreground'], env: ['HTTPD_PREFIX=/usr/local/apache2', 'HTTPD_VERSION=2.4.66'], port: 80, stop: 'quick', make: m => {
    debian(m, DEBIAN, osRelease('Debian GNU/Linux', 'debian', '13 (trixie)', 'trixie'));
    m.put('/usr/local/apache2/conf/httpd.conf', '# 練習用に短くしてあります\nServerRoot "/usr/local/apache2"\nListen 80\nUser www-data\nGroup www-data\nDocumentRoot "/usr/local/apache2/htdocs"\n<Directory "/usr/local/apache2/htdocs">\n    Options Indexes FollowSymLinks\n    AllowOverride None\n    Require all granted\n</Directory>\n');
    m.put('/usr/local/apache2/htdocs/index.html', '<html><body><h1>It works!</h1></body></html>\n');
    program(m, '/usr/local/bin/httpd-foreground');
    server(m, { name: 'httpd.service', comm: 'httpd', exec: 'httpd -DFOREGROUND', user: 'www-data', ports: [{ proto: 'tcp', port: 80 }], root: '/usr/local/apache2/htdocs', index: ['index.html'], server: 'Apache/2.4.66 (Unix)' });
  } }),
  image('mariadb', ['latest', '11.8', 'lts'], 8, 466, 105, 25, { cmd: ['mariadbd'], entry: ['docker-entrypoint.sh'], env: ['MARIADB_VERSION=1:11.8.5+maria~ubu2404'], port: 3306, make: m => {
    debian(m, DEBIAN, osRelease('Ubuntu', 'ubuntu', '24.04.5 LTS', 'noble'), { users: 'mysql:x:999:999::/home/mysql:/bin/sh\n', groups: 'mysql:x:999:\n' });
    m.fs.mkdirp('/var/lib/mysql'); m.fs.mkdirp('/docker-entrypoint-initdb.d'); program(m, '/usr/local/bin/docker-entrypoint.sh'); program(m, '/usr/sbin/mariadbd');
    server(m, { name: 'mariadb.service', comm: 'mariadbd', exec: 'mariadbd', user: 'mysql', ports: [{ proto: 'tcp', port: 3306 }] });
  } }),
];
// Real images that are not here, so that the refusal can say so.
export const ABSENT = new Set('python node golang ruby php java openjdk rust redis postgres mysql mongo wordpress busybox fedora centos rockylinux registry traefik caddy memcached rabbitmq elasticsearch jenkins gitlab grafana prom prometheus haproxy perl amazonlinux archlinux tomcat maven gradle'.split(' '));

// `nginx`, `docker.io/library/nginx:latest`: the image's name and tag.
// `digest`: what follows an @, which then says which image it is, whatever the tag.
export interface Ref { name: string; tag: string; digest?: string }
export const refOf = (text: string): Ref => { const [plain, digest] = text.replace(/^(docker\.io\/)?(library\/)?/, '').split('@'), at = plain.lastIndexOf(':'); return { ...(at > plain.lastIndexOf('/') ? { name: plain.slice(0, at), tag: plain.slice(at + 1) } : { name: plain, tag: 'latest' }), ...(digest !== undefined && { digest }) }; };
export const wordOf = ({ name, tag, digest }: Ref) => digest === undefined ? `${name}:${tag}` : `${name}@${digest}`;
// The one that Docker Hub has under a name.
export const hubImage = ({ name, tag, digest }: Ref) => digest === undefined ? imageFor(name, tag) : IMAGES.find(one => one.name === name && `sha256:${one.digest}` === digest);
export const imageFor = (name: string, tag: string) => IMAGES.find(one => one.name === name && one.tags.includes(tag));

// The container's own computer.
export function build(world: World, host: Machine, id: string, from: Image, hostname: string): Machine {
  const m = new Machine(world, hostname, from.name === 'almalinux' ? 'rhel' : 'ubuntu'), { fs } = m, real = world.clock;
  world.clock = real - from.days * 86400_000;
  m.nextPid = 7; m.bootedAt = host.bootedAt;
  m.parts.set('container', { id, host: host.hostname, kernel: host.distro });
  if (from.make) {
    for (const dir of ['/boot', '/dev/pts', '/dev/shm', '/etc', '/home', '/media', '/mnt', '/opt', '/proc', '/root', '/run', '/srv', '/sys', '/usr/bin', '/usr/sbin', '/usr/lib', '/usr/local/bin', '/usr/share', '/var/cache', '/var/lib', '/var/log', '/var/tmp', '/tmp']) fs.mkdirp(dir);
    for (const [path, mode] of [['/tmp', 0o1777], ['/var/tmp', 0o1777], ['/root', 0o700], ['/proc', 0o555], ['/sys', 0o555]] as const) fs.has(path)!.mode = mode;
    for (const [link, target] of [['/bin', 'usr/bin'], ['/sbin', 'usr/sbin'], ['/lib', 'usr/lib']]) fs.symlink(target, link, ROOT);
    for (const [name, major, minor] of [['null', 1, 3], ['zero', 1, 5], ['full', 1, 7], ['random', 1, 8], ['urandom', 1, 9], ['tty', 5, 0], ['pts/0', 136, 0]] as const) { const { dir, name: last } = fs.parent(`/dev/${name}`, ROOT, '/'), node = fs.create('c', name === 'pts/0' ? 0o620 : 0o666, ROOT); node.rdev = [major, minor]; fs.link(dir, last, node); }
    for (const [name, target] of [['stdin', '/proc/self/fd/0'], ['stdout', '/proc/self/fd/1'], ['stderr', '/proc/self/fd/2'], ['fd', '/proc/self/fd']]) fs.symlink(target, `/dev/${name}`, ROOT);
    from.make(m);
    if (!fs.has('/etc/os-release')) fs.symlink('../usr/lib/os-release', '/etc/os-release', ROOT); else if (fs.has('/etc/os-release', ROOT, '/', false)?.type === 'f') { fs.unlink('/etc/os-release', ROOT); fs.symlink('../usr/lib/os-release', '/etc/os-release', ROOT); }
    // What /proc tells is the kernel's, so the same as outside.
    for (const name of ['version', 'cpuinfo', 'meminfo', 'loadavg', 'uptime']) { const text = host.text(`/proc/${name}`); if (text) m.put(`/proc/${name}`, text, { mode: 0o444 }); }
  }
  world.clock = real;
  if (from.make) m.put('/.dockerenv', '', { mode: 0o755 });
  firewall(m).on = false;
  Object.assign(net(m), { links: [net(m).links[0]], routes: [], dns: ['192.168.1.1'] });
  return m;
}
