// The computers of the Linux lessons, as they stand before a lab's own setup: pc01, an Ubuntu 24.04 machine, and server01, an
// AlmaLinux 9 one on the same network. What each family of commands needs (services, packages, disks, ...) is added by that
// family (./commands/*, `prepare`), so that this file holds only the common ground.
import { Machine, World, type User } from './machine.ts';
import { PROGRAMS, Shell, type Host } from './shell.ts';
import { normalize, ROOT } from './vfs.ts';

export type Distro = 'ubuntu' | 'rhel';
// Each family's files and state for a new machine, in the order the families are loaded.
const PREPARE: ((m: Machine) => void)[] = [];
export const prepare = (fn: (m: Machine) => void) => { PREPARE.push(fn); };
// Run after every family's: what looks at all the files (locate's list).
const LAST: ((m: Machine) => void)[] = [];
export const prepareLast = (fn: (m: Machine) => void) => { LAST.push(fn); };
// Programs that live in /usr/sbin, and those only one of the two systems has.
const SBIN = new Set<string>();
const ONLY = new Map<string, Distro>();
export const sbin = (...names: string[]) => names.forEach(name => SBIN.add(name));
export const only = (distro: Distro, ...names: string[]) => names.forEach(name => ONLY.set(name, distro));

const PASSWD: Record<Distro, string> = {
  ubuntu: `root:x:0:0:root:/root:/bin/bash
daemon:x:1:1:daemon:/usr/sbin:/usr/sbin/nologin
bin:x:2:2:bin:/bin:/usr/sbin/nologin
sys:x:3:3:sys:/dev:/usr/sbin/nologin
sync:x:4:65534:sync:/bin:/bin/sync
man:x:6:12:man:/var/cache/man:/usr/sbin/nologin
mail:x:8:8:mail:/var/mail:/usr/sbin/nologin
www-data:x:33:33:www-data:/var/www:/usr/sbin/nologin
backup:x:34:34:backup:/var/backups:/usr/sbin/nologin
_apt:x:42:65534::/nonexistent:/usr/sbin/nologin
nobody:x:65534:65534:nobody:/nonexistent:/usr/sbin/nologin
systemd-network:x:998:998:systemd Network Management:/:/usr/sbin/nologin
systemd-timesync:x:996:996:systemd Time Synchronization:/:/usr/sbin/nologin
messagebus:x:100:101::/nonexistent:/usr/sbin/nologin
syslog:x:101:102::/nonexistent:/usr/sbin/nologin
systemd-resolve:x:991:991:systemd Resolver:/:/usr/sbin/nologin
sshd:x:102:65534::/run/sshd:/usr/sbin/nologin
student:x:1000:1000:Student,,,:/home/student:/bin/bash
`,
  rhel: `root:x:0:0:root:/root:/bin/bash
bin:x:1:1:bin:/bin:/sbin/nologin
daemon:x:2:2:daemon:/sbin:/sbin/nologin
adm:x:3:4:adm:/var/adm:/sbin/nologin
lp:x:4:7:lp:/var/spool/lpd:/sbin/nologin
sync:x:5:0:sync:/sbin:/bin/sync
shutdown:x:6:0:shutdown:/sbin:/sbin/shutdown
halt:x:7:0:halt:/sbin:/sbin/halt
mail:x:8:12:mail:/var/spool/mail:/sbin/nologin
operator:x:11:0:operator:/root:/sbin/nologin
games:x:12:100:games:/usr/games:/sbin/nologin
ftp:x:14:50:FTP User:/var/ftp:/sbin/nologin
nobody:x:65534:65534:Kernel Overflow User:/:/sbin/nologin
systemd-coredump:x:999:997:systemd Core Dumper:/:/sbin/nologin
dbus:x:81:81:System message bus:/:/sbin/nologin
polkitd:x:998:996:User for polkitd:/:/sbin/nologin
sshd:x:74:74:Privilege-separated SSH:/usr/share/empty.sshd:/usr/sbin/nologin
chrony:x:997:995:chrony system user:/var/lib/chrony:/sbin/nologin
student:x:1000:1000:Student:/home/student:/bin/bash
`,
};
const GROUP: Record<Distro, string> = {
  ubuntu: 'root:x:0:\ndaemon:x:1:\nbin:x:2:\nsys:x:3:\nadm:x:4:syslog,student\ntty:x:5:\ndisk:x:6:\nmail:x:8:\nman:x:12:\nsudo:x:27:student\naudio:x:29:\nwww-data:x:33:\nbackup:x:34:\nshadow:x:42:\nutmp:x:43:\nvideo:x:44:\nstaff:x:50:\ngames:x:60:\nusers:x:100:student\nnogroup:x:65534:\nsystemd-journal:x:999:\nsystemd-network:x:998:\ncrontab:x:997:\nsystemd-timesync:x:996:\nsystemd-resolve:x:991:\nmessagebus:x:101:\nsyslog:x:102:\n_ssh:x:103:\nstudent:x:1000:\n',
  rhel: 'root:x:0:\nbin:x:1:\ndaemon:x:2:\nsys:x:3:\nadm:x:4:\ntty:x:5:\ndisk:x:6:\nlp:x:7:\nmem:x:8:\nkmem:x:9:\nwheel:x:10:student\ncdrom:x:11:\nmail:x:12:\nman:x:15:\ndialout:x:18:\ngames:x:20:\nutmp:x:22:\ntape:x:33:\nvideo:x:39:\nftp:x:50:\nlock:x:54:\naudio:x:63:\nusers:x:100:\nnobody:x:65534:\nssh_keys:x:101:\nsystemd-journal:x:190:\nsystemd-coredump:x:997:\ndbus:x:81:\npolkitd:x:996:\nsshd:x:74:\nchrony:x:995:\nstudent:x:1000:\n',
};
const OS: Record<Distro, string> = {
  ubuntu: 'PRETTY_NAME="Ubuntu 24.04.5 LTS"\nNAME="Ubuntu"\nVERSION_ID="24.04"\nVERSION="24.04.5 LTS (Noble Numbat)"\nVERSION_CODENAME=noble\nID=ubuntu\nID_LIKE=debian\nHOME_URL="https://www.ubuntu.com/"\nSUPPORT_URL="https://help.ubuntu.com/"\nBUG_REPORT_URL="https://bugs.launchpad.net/ubuntu/"\nPRIVACY_POLICY_URL="https://www.ubuntu.com/legal/terms-and-policies/privacy-policy"\nUBUNTU_CODENAME=noble\nLOGO=ubuntu-logo\n',
  rhel: 'NAME="AlmaLinux"\nVERSION="9.6 (Sage Margay)"\nID="almalinux"\nID_LIKE="rhel centos fedora"\nVERSION_ID="9.6"\nPLATFORM_ID="platform:el9"\nPRETTY_NAME="AlmaLinux 9.6 (Sage Margay)"\nANSI_COLOR="0;34"\nLOGO="fedora-logo-icon"\nCPE_NAME="cpe:/o:almalinux:almalinux:9::baseos"\nHOME_URL="https://almalinux.org/"\nDOCUMENTATION_URL="https://wiki.almalinux.org/"\nBUG_REPORT_URL="https://bugs.almalinux.org/"\n',
};
export const KERNEL: Record<Distro, string> = { ubuntu: '6.8.0-90-generic', rhel: '5.14.0-570.12.1.el9_6.x86_64' };

const BASHRC: Record<Distro, string> = {
  ubuntu: `# ~/.bashrc: 対話的に開いた bash が読む設定です（練習用に短くしてあります）。

# 対話的に使っていないときは、何もしない
case $- in
    *i*) ;;
      *) return;;
esac

HISTCONTROL=ignoreboth
shopt -s histappend
HISTSIZE=1000
HISTFILESIZE=2000

PS1='\\u@\\h:\\w\\$ '

alias ls='ls --color=auto'
alias grep='grep --color=auto'
alias ll='ls -alF'
alias la='ls -A'
alias l='ls -CF'
`,
  rhel: `# .bashrc （練習用に短くしてあります）

# Source global definitions
if [ -f /etc/bashrc ]; then
    . /etc/bashrc
fi

alias ll='ls -l --color=auto'
alias ls='ls --color=auto'
alias grep='grep --color=auto'
`,
};

export function makeMachine(world: World, hostname: string, distro: Distro): Machine {
  const m = new Machine(world, hostname, distro);
  const { fs } = m;
  const real = world.clock;
  // The system was installed some weeks before.
  world.clock = Date.UTC(2026, 11, 1, 1, 0, 0);
  for (const dir of ['/boot', '/dev/pts', '/dev/shm', '/etc', '/home', '/media', '/mnt', '/opt', '/proc', '/run', '/srv', '/sys', '/usr/bin', '/usr/sbin', '/usr/lib', '/usr/lib64', '/usr/local/bin', '/usr/local/sbin', '/usr/local/lib', '/usr/share/doc', '/usr/include', '/usr/src',
    '/var/cache', '/var/lib', '/var/log', '/var/mail', '/var/opt', '/var/spool', '/etc/skel', '/etc/opt', '/etc/profile.d']) fs.mkdirp(dir);
  if (distro === 'ubuntu') fs.mkdirp('/usr/games');
  for (const [path, mode] of [['/tmp', 0o1777], ['/var/tmp', 0o1777], ['/root', distro === 'ubuntu' ? 0o700 : 0o550], ['/dev/shm', 0o1777], ['/proc', 0o555], ['/sys', 0o555]] as const) { fs.mkdirp(path); fs.has(path)!.mode = mode; }
  for (const dir of ['/proc', '/sys']) fs.has(dir)!.size = 0;
  for (const [link, target] of [['/bin', 'usr/bin'], ['/sbin', 'usr/sbin'], ['/lib', 'usr/lib'], ['/lib64', 'usr/lib64'], ['/var/run', '/run'], ['/var/lock', '/run/lock']]) fs.symlink(target, link, ROOT);
  fs.mkdirp('/run/lock');
  const device = (path: string, major: number, minor: number, mode = 0o666, type: 'c' | 'b' = 'c', gid = 0) => {
    const { dir, name } = fs.parent(path, ROOT, '/');
    const node = fs.create(type, mode, ROOT);
    node.rdev = [major, minor]; node.gid = gid;
    fs.link(dir, name, node);
  };
  device('/dev/null', 1, 3); device('/dev/zero', 1, 5); device('/dev/full', 1, 7); device('/dev/random', 1, 8); device('/dev/urandom', 1, 9);
  device('/dev/tty', 5, 0, 0o666, 'c', 5); device('/dev/console', 5, 1, 0o600); device('/dev/pts/0', 136, 0, 0o620, 'c', 5);
  for (const [name, target] of [['stdin', '/proc/self/fd/0'], ['stdout', '/proc/self/fd/1'], ['stderr', '/proc/self/fd/2'], ['fd', '/proc/self/fd']]) fs.symlink(target, `/dev/${name}`, ROOT);

  m.put('/etc/passwd', PASSWD[distro]); m.put('/etc/group', GROUP[distro]);
  m.put('/usr/lib/os-release', OS[distro]); fs.symlink('../usr/lib/os-release', '/etc/os-release', ROOT);
  if (distro === 'rhel') { m.put('/etc/almalinux-release', 'AlmaLinux release 9.6 (Sage Margay)\n'); fs.symlink('almalinux-release', '/etc/redhat-release', ROOT); }
  else { m.put('/etc/lsb-release', 'DISTRIB_ID=Ubuntu\nDISTRIB_RELEASE=24.04\nDISTRIB_CODENAME=noble\nDISTRIB_DESCRIPTION="Ubuntu 24.04.5 LTS"\n'); m.put('/etc/debian_version', 'trixie/sid\n'); m.put('/etc/issue', 'Ubuntu 24.04.5 LTS \\n \\l\n\n'); }
  m.put('/etc/hostname', `${hostname}\n`);
  m.put('/etc/shells', '# /etc/shells: valid login shells\n/bin/sh\n/usr/bin/sh\n/bin/bash\n/usr/bin/bash\n/bin/dash\n/usr/bin/dash\n');
  fs.symlink('/usr/share/zoneinfo/Asia/Tokyo', '/etc/localtime', ROOT);
  if (distro === 'ubuntu') m.put('/etc/timezone', 'Asia/Tokyo\n');

  m.put('/etc/profile', `# /etc/profile: ログインシェルが最初に読む、全員に共通の設定です（練習用に短くしてあります）。

if [ "\${PS1-}" ] && [ -f ${distro === 'ubuntu' ? '/etc/bash.bashrc' : '/etc/bashrc'} ]; then
  . ${distro === 'ubuntu' ? '/etc/bash.bashrc' : '/etc/bashrc'}
fi

if [ -d /etc/profile.d ]; then
  for i in /etc/profile.d/*.sh; do
    if [ -r $i ]; then
      . $i
    fi
  done
  unset i
fi
`);
  m.put(distro === 'ubuntu' ? '/etc/bash.bashrc' : '/etc/bashrc', distro === 'ubuntu'
    ? "# 対話的に開いた bash が読む、全員に共通の設定です。\nPS1='\\u@\\h:\\w\\$ '\n" : "# 対話的に開いた bash が読む、全員に共通の設定です。\nPS1='[\\u@\\h \\W]\\$ '\n");
  m.put('/etc/profile.d/01-locale-fix.sh', '# ロケールが決まっていなければ C.UTF-8 にする\n: "${LANG:=C.UTF-8}"\n');
  const skel: Record<string, string> = {
    '.bashrc': BASHRC[distro],
    '.bash_logout': '# ~/.bash_logout: ログインシェルを終えるときに読む\n',
    [distro === 'ubuntu' ? '.profile' : '.bash_profile']: distro === 'ubuntu'
      ? '# ~/.profile: ログインシェルが読む（~/.bash_profile や ~/.bash_login があれば読まない）\n\nif [ -n "$BASH_VERSION" ]; then\n    if [ -f "$HOME/.bashrc" ]; then\n        . "$HOME/.bashrc"\n    fi\nfi\n\nif [ -d "$HOME/bin" ] ; then\n    PATH="$HOME/bin:$PATH"\nfi\n\nif [ -d "$HOME/.local/bin" ] ; then\n    PATH="$HOME/.local/bin:$PATH"\nfi\n'
      : '# .bash_profile\n\n# Get the aliases and functions\nif [ -f ~/.bashrc ]; then\n    . ~/.bashrc\nfi\n',
  };
  for (const [name, text] of Object.entries(skel)) m.put(`/etc/skel/${name}`, text);
  const home = fs.mkdirp('/home/student'); home.mode = distro === 'ubuntu' ? 0o750 : 0o700;
  for (const [name, text] of Object.entries(skel)) { m.put(`/home/student/${name}`, text, { uid: 1000, gid: 1000 }); m.put(`/root/${name}`, text); }
  if (distro === 'ubuntu') m.put('/home/student/.sudo_as_admin_successful', '', { uid: 1000, gid: 1000 });
  home.uid = home.gid = 1000;

  // A program's file: what runs it, and a size that only looks right.
  let size = 14000;
  const install = (name: string, path: string, mode = 0o755) => { const node = m.put(path, '', { mode }); node.bin = name; node.size = (size = (size * 7919 + 104729) % 180000) + 14472; };
  for (const name of [...PROGRAMS.keys()].sort()) if (name !== 'sh' && (!ONLY.has(name) || ONLY.get(name) === distro)) install(name, `/usr/${SBIN.has(name) ? 'sbin' : 'bin'}/${name}`);
  if (fs.has('/usr/bin/bash')) fs.has('/usr/bin/bash')!.size = 1446024;
  // sh is a link: to dash on Ubuntu, to bash on AlmaLinux.
  if (!fs.has('/usr/bin/sh')) fs.symlink(distro === 'ubuntu' ? 'dash' : 'bash', '/usr/bin/sh', ROOT);
  for (const fn of [...PREPARE, ...LAST]) fn(m);
  world.clock = real;
  world.machines.push(m);
  return m;
}

export function makeWorld(): World {
  const world = new World();
  makeMachine(world, 'pc01', 'ubuntu');
  makeMachine(world, 'server01', 'rhel');
  return world;
}

// A shell on a machine for a user, its start-up files read as bash reads them.
// `who`: also one that /etc/passwd does not have (docker run -u 1000).
export async function openShell(m: Machine, host: Host, who: string | User, { login = false, cwd = '' } = {}): Promise<Shell> {
  const user = typeof who === 'string' ? m.user(who) : who;
  if (!user) throw new Error(`no user ${who}`);
  const sh = new Shell(m, host, user);
  sh.process = m.spawn({ pid: sh.pid, args: login ? '-bash' : 'bash', comm: 'bash', uid: user.uid, tty: sh.tty, stat: 'Ss', rss: 5300, vsz: 8700 });
  sh.adopt(sh.process);
  if (cwd) { sh.cwd = cwd; sh.set('PWD', cwd, true); }
  sh.interactive = true; sh.login = login;
  if (login) sh.name = '-bash';
  // A login at a terminal or over ssh, not in a window.
  sh.set('XDG_SESSION_TYPE', 'tty', true);
  await startup(sh);
  return sh;
}
// A login shell reads /etc/profile and the first of three files at home; another interactive one reads the system's bashrc and ~/.bashrc.
// `rcfile`: what is read in place of ~/.bashrc and the system's.
export async function startup(sh: Shell, rcfile = '') {
  const { m } = sh;
  const home = sh.get('HOME') ?? '/';
  if (sh.interactive) {
    if (!sh.get('PS1')) sh.set('PS1', '\\s-\\v\\$ ');
    if (sh.get('HISTFILE') === undefined) { sh.set('HISTFILE', `${home}/.bash_history`); sh.set('HISTFILESIZE', '500'); sh.set('HISTSIZE', '500'); }
  }
  const read = async (path: string) => { const node = m.fs.has(path, sh.cred); if (node?.type === 'f' && m.fs.can(node, 4, sh.cred)) await sh.invoke(['source', path]); };
  if (sh.login) {
    await read('/etc/profile');
    for (const name of ['.bash_profile', '.bash_login', '.profile']) if (m.fs.has(`${home}/${name}`, sh.cred)) { await read(`${home}/${name}`); break; }
  } else if (rcfile) await read(normalize(rcfile, sh.cwd));
  else { await read(m.distro === 'ubuntu' ? '/etc/bash.bashrc' : '/etc/bashrc'); await read(`${home}/.bashrc`); }
  sh.status = 0; sh.line = 0;
  const file = sh.interactive && !sh.history.length ? sh.get('HISTFILE') : undefined, node = file ? m.fs.has(file, sh.cred) : null;
  if (node?.type === 'f' && m.fs.can(node, 4, sh.cred)) { sh.history = m.fs.text(node).split('\n').filter(Boolean); sh.trimHistory(); sh.historySaved = sh.history.length; }
}
