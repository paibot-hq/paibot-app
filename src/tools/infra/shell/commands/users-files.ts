// The files about accounts a new machine has, and who has logged in on it before. The practice user's password is "student";
// root has none on Ubuntu (as installed) and "root" on AlmaLinux.
import type { Machine } from '../machine.ts';
import { logins, ON_BOOT } from '../state.ts';
import { ROOT } from '../vfs.ts';
import { KERNEL, prepare } from '../world.ts';
import { DAY, GROUP, GSHADOW, hashPassword, PASSWD, rows, SHADOW, today } from './users-db.ts';

const SHORT = '（練習用に短くしてあります）';
const LOGIN_DEFS = (rhel: boolean) => `#
# /etc/login.defs - Configuration control definitions for the login package.
# useradd や passwd などが読む設定です${SHORT}。
#
MAIL_DIR        ${rhel ? '/var/spool/mail' : '/var/mail'}

# 新しいホームディレクトリの権限（UMASK より HOME_MODE が優先）
UMASK           022
HOME_MODE       ${rhel ? '0700' : '0750'}

# Password aging controls:
#
#	PASS_MAX_DAYS	Maximum number of days a password may be used.
#	PASS_MIN_DAYS	Minimum number of days allowed between password changes.
#	PASS_WARN_AGE	Number of days warning given before a password expires.
#
PASS_MAX_DAYS	99999
PASS_MIN_DAYS	0
PASS_WARN_AGE	7

#
# Min/max values for automatic uid selection in useradd
#
UID_MIN                  1000
UID_MAX                 60000
# System accounts
${rhel ? '' : '#'}SYS_UID_MIN               ${rhel ? 201 : 100}
${rhel ? '' : '#'}SYS_UID_MAX               999

#
# Min/max values for automatic gid selection in groupadd
#
GID_MIN                  1000
GID_MAX                 60000
# System accounts
${rhel ? '' : '#'}SYS_GID_MIN               ${rhel ? 201 : 100}
${rhel ? '' : '#'}SYS_GID_MAX               999

# ユーザーと同じ名前のグループを作る（userdel のときは消す）
USERGROUPS_ENAB yes
${rhel ? '\n# useradd がホームディレクトリを作る（-m を付けなくても）\nCREATE_HOME	yes\n' : ''}
ENCRYPT_METHOD SHA512
`;
const USERADD: Record<'ubuntu' | 'rhel', string> = {
  ubuntu: `# Default values for useradd(8)
#
# The SHELL variable specifies the default login shell on your
# system.
# Similar to DSHELL in adduser. However, we use "sh" here because
# useradd is a low level utility and should be as general
# as possible
SHELL=/bin/sh
#
# The default group for users
# GROUP=100
#
# The default home directory. Same as DHOME for adduser
# HOME=/home
#
# The number of days after a password expires until the account 
# is permanently disabled
# INACTIVE=-1
#
# The default expire date
# EXPIRE=
#
# The SKEL variable specifies the directory containing "skeletal" user
# files; in other words, files such as a sample .profile that will be
# copied to the new user's home directory when it is created.
# SKEL=/etc/skel
#
# Defines whether the mail spool should be created while
# creating the account
# CREATE_MAIL_SPOOL=no
`,
  rhel: '# useradd defaults file\nGROUP=100\nHOME=/home\nINACTIVE=-1\nEXPIRE=\nSHELL=/bin/bash\nSKEL=/etc/skel\nCREATE_MAIL_SPOOL=yes\n',
};
const SUDOERS: Record<'ubuntu' | 'rhel', string> = {
  ubuntu: `#
# This file MUST be edited with the 'visudo' command as root.
#
# Please consider adding local content in /etc/sudoers.d/ instead of
# directly modifying this file.
#
# See the man page for details on how to write a sudoers file.
#
Defaults	env_reset
Defaults	mail_badpass
Defaults	secure_path="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/snap/bin"
Defaults	use_pty

# Host alias specification

# User alias specification

# Cmnd alias specification

# User privilege specification
root	ALL=(ALL:ALL) ALL

# Members of the admin group may gain root privileges
%admin ALL=(ALL) ALL

# Allow members of group sudo to execute any command
%sudo	ALL=(ALL:ALL) ALL

# See sudoers(5) for more information on "@include" directives:

@includedir /etc/sudoers.d
`,
  rhel: `## Sudoers allows particular users to run various commands as
## the root user, without needing the root password.
## This file must be edited with the 'visudo' command.

## Host Aliases
# Host_Alias     FILESERVERS = fs1, fs2

## User Aliases
# User_Alias ADMINS = jsmith, mikem

## Command Aliases
# Cmnd_Alias SERVICES = /sbin/service, /sbin/chkconfig, /usr/bin/systemctl start, /usr/bin/systemctl stop

Defaults   !visiblepw
Defaults    always_set_home
Defaults    match_group_by_gid
Defaults    always_query_group_plugin
Defaults    env_reset
Defaults    env_keep =  "COLORS DISPLAY HOSTNAME HISTSIZE KDEDIR LS_COLORS"
Defaults    secure_path = /sbin:/bin:/usr/sbin:/usr/bin

## Allow root to run any commands anywhere
root	ALL=(ALL) 	ALL

## Allows people in group wheel to run all commands
%wheel	ALL=(ALL)	ALL

## Same thing without a password
# %wheel	ALL=(ALL)	NOPASSWD: ALL

## Read drop-in files from /etc/sudoers.d (the # here does not mean a comment)
#includedir /etc/sudoers.d
`,
};

function history(m: Machine) {
  const list = logins(m), hour = 3600_000, boot = m.bootedAt, user = (tty: string, from: string, at: number, end: number, how?: 'down') => list.push({ kind: 'user', user: 'student', tty, from, at, end, how });
  const from = m.distro === 'ubuntu' ? ':0' : '192.168.1.10';
  for (const days of [4, 3]) {
    const at = boot - days * DAY + 11 * 60_000 * days, end = at + 8.4 * hour + days * 7 * 60_000;
    list.push({ kind: 'boot', user: 'reboot', tty: 'system boot', from: KERNEL[m.distro], at, end, how: 'down' });
    user('pts/0', from, at + 4 * 60_000, at + 2.2 * hour);
    if (days === 3) user('pts/0', from, at + 3.1 * hour, end, 'down');
  }
  // Someone out there trying names.
  if (m.distro === 'rhel') for (const [k, name] of ['root', 'admin', 'root', 'test', 'oracle', 'root'].entries()) list.push({ kind: 'failed', user: name, tty: 'ssh:notty', from: '203.0.113.45', at: boot - 2.6 * DAY + k * 4300, end: boot - 2.6 * DAY + k * 4300 });
  else list.push({ kind: 'failed', user: 'student', tty: 'pts/0', from: '', at: boot - 2.8 * DAY, end: boot - 2.8 * DAY });
  list.push({ kind: 'boot', user: 'reboot', tty: 'system boot', from: KERNEL[m.distro], at: boot });
}

prepare(m => {
  const ubuntu = m.distro === 'ubuntu', old = String(today(m)), shadow = ubuntu ? { mode: 0o640, gid: 42 } : { mode: 0, gid: 0 };
  const hash = (name: string) => name === 'student' ? hashPassword(m, 'student') : name === 'root' && !ubuntu ? hashPassword(m, 'root') : /^(systemd-|polkitd|dbus|sshd|chrony)/.test(name) ? ubuntu ? '!*' : '!!' : '*';
  m.put(SHADOW, rows(m, PASSWD).map(([name]) => `${[name, hash(name), old, ...hash(name).startsWith('!') ? ['', '', ''] : ['0', '99999', '7'], '', '', ''].join(':')}\n`).join(''), shadow);
  m.put(GSHADOW, rows(m, GROUP).map(([name, , , members]) => `${name}:${name === 'student' ? '!' : ubuntu ? '*' : ''}::${members}\n`).join(''), shadow);
  for (const file of [PASSWD, GROUP]) m.put(`${file}-`, m.text(file));
  for (const file of [SHADOW, GSHADOW]) m.put(`${file}-`, m.text(file), shadow);
  for (const file of ['/etc/subuid', '/etc/subgid']) m.put(file, 'student:100000:65536\n');
  m.put('/etc/login.defs', LOGIN_DEFS(!ubuntu));
  m.put('/etc/default/useradd', USERADD[m.distro]);
  if (ubuntu) {
    m.put('/etc/adduser.conf', `# /etc/adduser.conf: \`adduser' configuration${SHORT}。\n# See adduser(8) and adduser.conf(5) for full documentation.\n\n#DSHELL=/bin/bash\n#DHOME=/home\n#SKEL=/etc/skel\n#FIRST_UID=1000\n#LAST_UID=59999\n#DIR_MODE=0750\n`);
    m.put('/etc/environment', 'PATH="/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin:/usr/games:/usr/local/games:/snap/bin"\n');
  } else m.put('/etc/environment', '');
  m.put('/etc/sudoers', SUDOERS[m.distro], { mode: 0o440 });
  m.put('/etc/sudoers.d/student', '# 練習の途中でパスワードを聞かれないようにする設定です。\nstudent ALL=(ALL) NOPASSWD:ALL\n', { mode: 0o440 });
  m.fs.has('/etc/sudoers.d')!.mode = ubuntu ? 0o755 : 0o750;
  if (ubuntu) m.put('/etc/sudoers.d/README', '#\n# /etc/sudoers の @includedir は、このディレクトリのファイルを読みます。\n# 名前に . が入るものと ~ で終わるものは読みません。編集は visudo -f で。\n#\n', { mode: 0o440 });
  // The same program under another name.
  if (!ubuntu && m.fs.has('/usr/sbin/adduser')) { m.fs.unlink('/usr/sbin/adduser', ROOT); m.fs.symlink('useradd', '/usr/sbin/adduser', ROOT); }
  const group = m.group('utmp')?.gid ?? 0;
  for (const [name, mode] of [['wtmp', 0o664], ['btmp', 0o660], ['lastlog', 0o664]] as const) m.put(`/var/log/${name}`, '\u0000'.repeat(384), { mode, gid: group });
  m.put('/run/utmp', '\u0000'.repeat(384), { mode: 0o664, gid: group });
  history(m);
});

// Another start: what was open ended with the last one.
ON_BOOT.push(m => {
  for (const entry of logins(m)) if (entry.end === undefined) { entry.end = m.now(); entry.how = 'down'; }
  logins(m).push({ kind: 'boot', user: 'reboot', tty: 'system boot', from: KERNEL[m.distro], at: m.bootedAt });
});
