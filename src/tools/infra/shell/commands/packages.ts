// Packages: apt and dpkg on Ubuntu, dnf and rpm on AlmaLinux. This file puts them on a new computer; the rest is in ./packages-*.ts.
import type { Machine } from '../machine.ts';
import { PROGRAMS } from '../shell.ts';
import { packages } from '../state.ts';
import { ROOT } from '../vfs.ts';
import { only, prepare, sbin } from '../world.ts';
import './packages-apt.ts';
import './packages-dpkg.ts';
import './packages-dnf.ts';
import './packages-rpm.ts';
import { offerDocker } from './packages-docker.ts';
import './packages-jq.ts';
import './packages-toys.ts';
import './packages-web.ts';
import { ALTERNATIVES, baseName, catalog, drop, effectOf, entryOf, filesOf, needs, programsOf, remember, settingsOf, setUp, specOf, unpackPackage, work, writeFiles, type Spec } from './packages-model.ts';
import { listName, sources } from './packages-source.ts';

only('ubuntu', 'debconf-show', 'apt', 'apt-get', 'apt-cache', 'apt-mark', 'apt-file', 'add-apt-repository', 'dpkg', 'dpkg-query', 'dpkg-deb', 'dpkg-reconfigure', 'apache2', 'apache2ctl', 'a2ensite', 'a2dissite', 'a2enmod', 'a2dismod', 'a2enconf', 'a2disconf');
only('rhel', 'httpd', 'dnf', 'rpm');
sbin('dpkg-reconfigure', 'nginx', 'apache2', 'apache2ctl', 'apachectl', 'httpd', 'a2ensite', 'a2dissite', 'a2enmod', 'a2dismod', 'a2enconf', 'a2disconf');
offerDocker();

// Not there until they are installed, though the shell knows the command.
const LATER = new Set(['tree', 'nmap', 'nmap-common', 'git', 'git-core', 'jq', 'htop', 'sl', 'cowsay', 'figlet', 'ncdu', 'apt-file', 'nginx', 'nginx-core', 'nginx-common', 'apache2', 'apache2-bin', 'apache2-utils', 'httpd', 'httpd-core', 'httpd-tools', 'docker.io', 'docker-ce', 'docker-ce-cli', 'epel-release']);
const where = (m: Machine, path: string): string | null => {
  const name = baseName(path), other = !path.startsWith('/usr/bin/') ? `/usr/bin/${name}` : `/usr/sbin/${name}`;
  return m.fs.has(path) ? path : m.fs.has(other) ? other : null;
};
// Tells the package list what is there.
function stock(m: Machine, here: Spec[]) {
  for (const spec of here) {
    // Only the files that are really there, and its documents.
    const programsHere = programsOf(spec).map(path => where(m, path)).filter(path => path !== null), docs = filesOf(m, spec).filter(path => path.startsWith('/usr/share/doc/') || path.startsWith('/usr/share/licenses/'));
    if (spec.i === false) writeFiles(m, spec);
    for (const path of docs) if (!m.fs.has(path)) m.put(path, `${spec.n}: ${spec.t}\n${spec.h ?? ''}\n`);
    const rest = filesOf(m, spec).filter(path => !programsOf(spec).includes(path) && !docs.includes(path) && m.fs.has(path));
    for (const path of settingsOf(m, spec)) if (m.fs.has(path)) remember(m, path);
    packages(m).list.push({ ...entryOf(m, spec), version: spec.up ? spec.o! : spec.v, installed: true, auto: /^lib/.test(spec.n) && !spec.n.startsWith('libselinux-'), files: [...new Set([...programsHere, ...rest, ...docs])], installedAt: m.now() });
  }
  // A library that nothing in the list needs was asked for by hand, as far as this list can tell.
  const wanted = new Set(here.flatMap(spec => needs(spec).flat()));
  for (const entry of packages(m).list) if (entry.auto && !wanted.has(entry.name)) entry.auto = false;
}
prepare(m => {
  const list = [...catalog(m).values()], later = new Set<string>(), here: Spec[] = [];
  for (const spec of list) if (spec.i !== false || (!LATER.has(spec.n) && programsOf(spec).some(path => PROGRAMS.has(baseName(path)) && where(m, path)))) here.push(spec); else later.add(spec.n);
  // What those that are there need is there too.
  for (let at = 0; at < here.length; at++) if (here[at].i === false) for (const group of needs(here[at])) for (const name of group) if (later.has(name) && !LATER.has(name)) { later.delete(name); here.push(specOf(m, name)!); }
  for (const name of later) for (const path of programsOf(specOf(m, name)!)) { const at = where(m, path); if (at && PROGRAMS.has(baseName(path)) && !here.some(spec => programsOf(spec).includes(path))) drop(m, at); }
  // Other names of what is not there, and programs that only a container (./container-image.ts) or the other system has.
  const none = ['apk', ...m.distro === 'rhel' ? ['dash', 'mkfs.btrfs'] : []];
  for (const name of [...later].flatMap(one => (ALTERNATIVES[one] ?? '').split(' ')).concat(none)) { const at = name && where(m, `/usr/bin/${name}`); if (at && !here.some(spec => programsOf(spec).includes(at) || (ALTERNATIVES[spec.n] ?? '').split(' ').includes(name))) drop(m, at); }
  stock(m, here);
  if (m.distro === 'ubuntu') ubuntu(m); else almalinux(m);
});

const SOURCES = `# See http://help.ubuntu.com/community/UpgradeNotes for how to upgrade to
# newer versions of the distribution.

## Ubuntu distribution repository （説明は練習用に短くしてあります）
##   Types: deb-src を足すと、ソースパッケージも取得する
##   Suites: <name>-updates は公開後の修正、<name>-backports は新しい版
##   Components: main と restricted は Ubuntu、universe と multiverse は有志が保守する
Types: deb
URIs: http://archive.ubuntu.com/ubuntu/
Suites: noble noble-updates noble-backports
Components: main universe restricted multiverse
Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg

## Ubuntu security updates. Aside from URIs and Suites,
## this should mirror your choices in the previous section.
Types: deb
URIs: http://security.ubuntu.com/ubuntu/
Suites: noble-security
Components: main universe restricted multiverse
Signed-By: /usr/share/keyrings/ubuntu-archive-keyring.gpg
`;
function ubuntu(m: Machine) {
  m.put('/etc/apt/sources.list', '# Ubuntu sources have moved to the /etc/apt/sources.list.d/ubuntu.sources\n# file, which uses the deb822 format. Use deb822-formatted .sources files\n# to manage package sources in the /etc/apt/sources.list.d/ directory.\n# See the sources.list(5) manual page for details.\n');
  m.put('/etc/apt/sources.list.d/ubuntu.sources', SOURCES);
  for (const dir of ['/etc/apt/apt.conf.d', '/etc/apt/auth.conf.d', '/etc/apt/keyrings', '/etc/apt/preferences.d', '/etc/apt/trusted.gpg.d', '/var/lib/apt/lists/partial', '/var/lib/dpkg/info', '/var/cache/apt/archives/partial', '/var/log/apt']) m.fs.mkdirp(dir);
  m.put('/etc/apt/apt.conf.d/01autoremove', 'APT\n{\n  NeverAutoRemove\n  {\n\t"^firmware-linux.*";\n\t"^linux-firmware$";\n\t"^linux-image-[a-z0-9]*$";\n\t"^linux-image-[a-z0-9]*-[a-z0-9]*$";\n  };\n};\n');
  m.put('/etc/apt/apt.conf.d/20auto-upgrades', 'APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\n');
  m.put('/etc/apt/apt.conf.d/70debconf', '// Pre-configure all packages with debconf before they are installed.\nDPkg::Pre-Install-Pkgs {"/usr/sbin/dpkg-preconfigure --apt || true";};\n');
  for (const [path, size] of [['/usr/share/keyrings/ubuntu-archive-keyring.gpg', 3607], ['/usr/share/keyrings/ubuntu-archive-removed-keys.gpg', 1227], ['/usr/share/keyrings/ubuntu-master-keyring.gpg', 1191], ['/etc/apt/trusted.gpg.d/ubuntu-keyring-2012-cdimage.gpg', 1165], ['/etc/apt/trusted.gpg.d/ubuntu-keyring-2018-archive.gpg', 1167]] as const) m.put(path, '\udc99\u0001（練習用の鍵）').size = size;
  for (const path of ['/var/lib/dpkg/lock', '/var/lib/dpkg/lock-frontend', '/var/lib/apt/lists/lock', '/var/cache/apt/archives/lock']) m.put(path, '', { mode: 0o640 });
  for (const path of ['/var/log/apt/history.log', '/var/log/dpkg.log', '/var/log/apt/term.log']) m.put(path, '');
  for (const source of sources(m).list) { m.put(listName(source, ''), `Origin: Ubuntu\nSuite: ${source.suite}\nCodename: noble\n`); for (const comp of source.comps) m.put(listName(source, comp), `# ${source.suite}/${comp} の一覧（練習用に中身は省いてあります）\n`); }
}

function almalinux(m: Machine) {
  m.put('/etc/dnf/dnf.conf', '[main]\ngpgcheck=1\ninstallonly_limit=3\nclean_requirements_on_remove=True\nbest=True\nskip_if_unavailable=False\n');
  drop(m, '/etc/yum.conf'); m.fs.symlink('dnf/dnf.conf', '/etc/yum.conf', ROOT);
  if (!m.fs.has('/usr/bin/yum')) m.fs.symlink('dnf-3', '/usr/bin/yum', ROOT);
  const dnf = m.fs.has('/usr/bin/dnf');
  if (dnf && !m.fs.has('/usr/bin/dnf-3')) m.fs.hardlink(dnf, '/usr/bin/dnf-3', ROOT);
  for (const [id, title, on] of [['BaseOS', 'BaseOS', 1], ['AppStream', 'AppStream', 1], ['CRB', 'CRB', 0], ['extras', 'Extras', 1]] as const) {
    const low = id.toLowerCase(), section = (suffix: string, name: string, enabled: number) => `[${low}${suffix}]\nname=AlmaLinux $releasever - ${title}${name}\nmirrorlist=https://mirrors.almalinux.org/mirrorlist/$releasever/${low}${suffix}\n# baseurl=https://repo.almalinux.org/almalinux/$releasever/${id}/${suffix ? 'debug/' : ''}$basearch/${suffix ? '' : 'os/'}\nenabled=${enabled}\ngpgcheck=1\ncountme=1\ngpgkey=file:///etc/pki/rpm-gpg/RPM-GPG-KEY-AlmaLinux-9\nmetadata_expire=86400\nenabled_metadata=${enabled}\n`;
    m.put(`/etc/yum.repos.d/almalinux-${low}.repo`, `${section('', '', on)}\n${section('-debuginfo', ' - Debug', 0)}`);
    remember(m, `/etc/yum.repos.d/almalinux-${low}.repo`);
  }
  m.put('/etc/pki/rpm-gpg/RPM-GPG-KEY-AlmaLinux-9', '-----BEGIN PGP PUBLIC KEY BLOCK-----\n（練習用）\n-----END PGP PUBLIC KEY BLOCK-----\n');
  work(m).keys.push('gpg-pubkey-b86b3716-61e69f29');
  for (const dir of ['/var/cache/dnf', '/var/lib/rpm', '/var/lib/dnf']) m.fs.mkdirp(dir);
  for (const path of ['/var/log/dnf.log', '/var/log/dnf.rpm.log']) m.put(path, '');
  const repos = packages(m).list.find(entry => entry.name === 'almalinux-repos');
  if (repos) repos.files.push(...['appstream', 'baseos', 'crb', 'extras'].map(name => `/etc/yum.repos.d/almalinux-${name}.repo`).filter(path => !repos.files.includes(path)));
  const own = (name: string, ...paths: string[]) => { const entry = packages(m).list.find(one => one.name === name); if (entry) entry.files.push(...paths.filter(path => !entry.files.includes(path))); };
  own('dnf-data', '/etc/dnf/dnf.conf'); own('yum', '/etc/yum.conf', '/usr/bin/yum'); own('almalinux-gpg-keys', '/etc/pki/rpm-gpg/RPM-GPG-KEY-AlmaLinux-9'); own('dnf', '/usr/bin/dnf-3');
  // The installation itself is the first entry of the history.
  work(m).history.push({ at: m.now(), command: '', user: 'System <unset>', done: packages(m).list.map(entry => ['Install', entry.name, entry.version, entry.arch, 'anaconda', 'User'] as [string, string, string, string, string, string]) });
}

// The packages of a container image (./container-image.ts): their programs, their other files, and the settings of apt or dnf. Lists
// of what can be had are not there yet, as in a real image.
export function furnish(m: Machine, names: readonly string[]) {
  const here = [...catalog(m).values()].filter(spec => names.includes(spec.n));
  let size = 20000;
  for (const spec of here) {
    for (const path of programsOf(spec)) { const name = baseName(path), node = m.put(path, '', { mode: 0o755 }); if (PROGRAMS.has(name)) node.bin = name; node.size = (size = (size * 7919 + 104729) % 180000) + 14472; }
    for (const path of settingsOf(m, spec)) if (!m.fs.has(path)) m.put(path, effectOf(m, spec.n)?.files?.[path] ?? '');
  }
  stock(m, here.map(spec => ({ ...spec, up: false })));
  if (m.distro === 'ubuntu') { ubuntu(m); for (const name of m.fs.list(m.fs.has('/var/lib/apt/lists')!)) if (name.includes('_')) m.fs.unlink(`/var/lib/apt/lists/${name}`, ROOT); } else { almalinux(m); if (m.fs.has('/usr/bin/bash') && !m.fs.has('/usr/bin/sh')) m.fs.symlink('bash', '/usr/bin/sh', ROOT); }
}

// For a lab's own setup: installs a package with no output, dependencies and service included.
export async function installQuietly(m: Machine, name: string): Promise<void> {
  const spec = specOf(m, name);
  if (!spec || packages(m).list.some(entry => entry.name === name && entry.installed)) return;
  for (const group of needs(spec)) for (const one of group) if (catalog(m).has(one)) { await installQuietly(m, one); break; }
  unpackPackage(m, spec);
  await setUp(m, name);
}

