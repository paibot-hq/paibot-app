// The files of cron, at and anacron as each system first has them.
import type { Machine } from '../machine.ts';
import { journal, log } from '../state.ts';
import { ROOT } from '../vfs.ts';
import { prepare, prepareLast } from '../world.ts';
import { formatDate } from '../zone.ts';
import { atDir } from './schedule-at.ts';
import { spoolDir, watchFrom } from './schedule-cron.ts';

export const TEMPLATE = `# Edit this file to introduce tasks to be run by cron.
# 
# Each task to run has to be defined through a single line
# indicating with different fields when the task will be run
# and what command to run for the task
# 
# To define the time you can provide concrete values for
# minute (m), hour (h), day of month (dom), month (mon),
# and day of week (dow) or use '*' in these fields (for 'any').
# 
# Notice that tasks will be started based on the cron's system
# daemon's notion of time and timezones.
# 
# Output of the crontab jobs (including errors) is sent through
# email to the user the crontab file belongs to (unless redirected).
# 
# For example, you can run a backup of all your user accounts
# at 5 a.m every week with:
# 0 5 * * 1 tar -zcf /var/backups/home.tgz /home/
# 
# For more information see the manual pages of crontab(5) and cron(8)
# 
# m h  dom mon dow   command
`;
const EXAMPLE = `# Example of job definition:
# .---------------- minute (0 - 59)
# |  .------------- hour (0 - 23)
# |  |  .---------- day of month (1 - 31)
# |  |  |  .------- month (1 - 12) OR jan,feb,mar,apr ...
# |  |  |  |  .---- day of week (0 - 6) (Sunday=0 or 7) OR sun,mon,tue,wed,thu,fri,sat
# |  |  |  |  |
# *  *  *  *  * user-name`;
const ANACRON_SCRIPT = (name: string) => `#!/bin/sh
#
# anacron's cron script
#
# This script updates anacron time stamps. It is called through run-parts
# either by anacron itself or by cron.
#
# The script is called "0anacron" to assure that it will be executed
# _before_ all other scripts.

test -x /usr/sbin/anacron || exit 0
anacron -u ${name}
`;
const BY_TIMER = (command: string) => `#!/bin/sh
# （練習用に短くしてあります）

# systemd がある今は、同じ仕事をするタイマーにまかせて、何もしない
if [ -d /run/systemd/system ]; then
    exit 0
fi

${command}
`;
function ubuntu(m: Machine) {
  m.put('/etc/crontab', `# /etc/crontab: system-wide crontab
# Unlike any other crontab you don't have to run the \`crontab'
# command to install the new version when you edit this file
# and files in /etc/cron.d. These files also have username fields,
# that none of the other crontabs do.

SHELL=/bin/sh
# You can also override PATH, but by default, newer versions inherit it from the environment
#PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin

${EXAMPLE} command to be executed
17 *\t* * *\troot\tcd / && run-parts --report /etc/cron.hourly
25 6\t* * *\troot\ttest -x /usr/sbin/anacron || { cd / && run-parts --report /etc/cron.daily; }
47 6\t* * 7\troot\ttest -x /usr/sbin/anacron || { cd / && run-parts --report /etc/cron.weekly; }
52 6\t1 * *\troot\ttest -x /usr/sbin/anacron || { cd / && run-parts --report /etc/cron.monthly; }
#
`);
  for (const dir of ['d', 'hourly', 'daily', 'weekly', 'monthly', 'yearly']) m.put(`/etc/cron.${dir}/.placeholder`, '# DO NOT EDIT OR REMOVE\n# This file is a simple placeholder to keep dpkg from removing this directory\n');
  m.put('/etc/cron.d/anacron', '# /etc/cron.d/anacron: crontab entries for the anacron package\n\nSHELL=/bin/sh\n\n30 7-23 * * *   root\t[ -x /etc/init.d/anacron ] && if [ ! -d /run/systemd/system ]; then /usr/sbin/invoke-rc.d anacron start >/dev/null; fi\n');
  m.put('/etc/cron.d/e2scrub_all', '30 3 * * 0 root test -e /run/systemd/system || SERVICE_MODE=1 /usr/lib/x86_64-linux-gnu/e2fsprogs/e2scrub_all_cron\n10 3 * * * root test -e /run/systemd/system || SERVICE_MODE=1 /sbin/e2scrub_all -A -r\n');
  for (const [path, text] of [
    ...['daily', 'weekly', 'monthly'].map(name => [`${name}/0anacron`, ANACRON_SCRIPT(`cron.${name}`)]), ['daily/apt-compat', BY_TIMER('exec /usr/lib/apt/apt.systemd.daily')],
    ['daily/dpkg', '#!/bin/sh\n\n# Skip if systemd is running.\nif [ -d /run/systemd/system ]; then\n  exit 0\nfi\n\n/usr/libexec/dpkg/dpkg-db-backup\n'], ['daily/man-db', BY_TIMER('/usr/bin/mandb --no-purge --quiet')], ['daily/plocate', BY_TIMER('/usr/sbin/updatedb.plocate')], ['weekly/man-db', BY_TIMER('/usr/bin/mandb --quiet')],
    ['daily/logrotate', '#!/bin/sh\n\n# skip in favour of systemd timer\nif [ -d /run/systemd/system ]; then\n    exit 0\nfi\n\n# this cronjob persists removals (but not purges)\nif [ ! -x /usr/sbin/logrotate ]; then\n    exit 0\nfi\n\n/usr/sbin/logrotate /etc/logrotate.conf\nEXITVALUE=$?\nif [ $EXITVALUE != 0 ]; then\n    /usr/bin/logger -t logrotate "ALERT exited abnormally with [$EXITVALUE]"\nfi\nexit $EXITVALUE\n'],
  ]) if (!m.fs.has(`/etc/cron.${path}`)) m.put(`/etc/cron.${path}`, text, { mode: 0o755 });
  m.put('/etc/anacrontab', "# /etc/anacrontab: configuration file for anacron\n\n# See anacron(8) and anacrontab(5) for details.\n\nSHELL=/bin/sh\nHOME=/root\nLOGNAME=root\n\n# These replace cron's entries\n1\t5\tcron.daily\trun-parts --report /etc/cron.daily\n7\t10\tcron.weekly\trun-parts --report /etc/cron.weekly\n@monthly\t15\tcron.monthly\trun-parts --report /etc/cron.monthly\n");
  m.put('/etc/default/cron', '# This file has been deprecated. Please add custom options for cron using\n# $ systemctl edit cron.service\n# or\n# $ systemctl edit --full cron.service\n');
  m.put('/etc/default/anacron', '# Environment File for anacron\n# （説明は練習用に短くしてあります）\n\n# バッテリーで動いているときも anacron を動かすか\nANACRON_RUN_ON_BATTERY_POWER=no\n\n# -s: 仕事を1つずつ順に行う\nANACRON_ARGS=-s\n');
  m.put('/etc/at.deny', 'alias backup bin daemon ftp games gnats guest irc lp mail man nobody operator proxy qmaild qmaill qmailp qmailq qmailr qmails sync sys www-data'.split(' ').map(name => `${name}\n`).join(''), { mode: 0o640, gid: 1 });
}
function rhel(m: Machine) {
  const head = 'SHELL=/bin/bash\nPATH=/sbin:/bin:/usr/sbin:/usr/bin\nMAILTO=root\n';
  m.put('/etc/crontab', `${head}\n# For details see man 4 crontabs\n\n${EXAMPLE.replace(/user-name$/, 'user-name  command to be executed')}\n\n`);
  for (const dir of ['d', 'hourly', 'daily', 'weekly', 'monthly']) m.fs.mkdirp(`/etc/cron.${dir}`);
  m.put('/etc/cron.d/0hourly', `# Run the hourly jobs\n${head}01 * * * * root run-parts /etc/cron.hourly\n`);
  m.put('/etc/cron.hourly/0anacron', '#!/usr/bin/sh\n# Check whether 0anacron was run today already\nif test -r /var/spool/anacron/cron.daily; then\n    day=`cat /var/spool/anacron/cron.daily`\nfi\nif [ `date +%Y%m%d` = "$day" ]; then\n    exit 0\nfi\n\n# （バッテリーで動いているかを調べる所は、練習用に省いてあります）\n/usr/sbin/anacron -s\n', { mode: 0o755 });
  m.put('/etc/anacrontab', `# /etc/anacrontab: configuration file for anacron\n\n# See anacron(8) and anacrontab(5) for details.\n\nSHELL=/bin/sh\nPATH=/sbin:/bin:/usr/sbin:/usr/bin\nMAILTO=root\n# the maximal random delay added to the base delay of the jobs\nRANDOM_DELAY=45\n# the jobs will be started during the following hours only\nSTART_HOURS_RANGE=3-22\n\n#period in days   delay in minutes   job-identifier   command\n1\t5\tcron.daily\t\tnice run-parts /etc/cron.daily\n7\t25\tcron.weekly\t\tnice run-parts /etc/cron.weekly\n@monthly 45\tcron.monthly\t\tnice run-parts /etc/cron.monthly\n`);
  m.put('/etc/cron.deny', '', { mode: 0o600 }); m.put('/etc/at.deny', '');
  m.put('/etc/sysconfig/crond', '# Settings for the CRON daemon.\n# CRONDARGS= :  any extra command-line startup arguments for crond\nCRONDARGS=\n'); m.put('/etc/sysconfig/atd', '# specify additional command line arguments for atd\n');
}
prepare(m => {
  const own = m.distro === 'ubuntu', gid = (name: string, other: number) => m.group(name)?.gid ?? other;
  if (own) ubuntu(m); else rhel(m);
  const dir = (path: string, mode: number, uid: number, group: number) => { const node = m.fs.mkdirp(path); node.mode = mode; node.uid = uid; node.gid = group; };
  dir('/var/spool/cron', own ? 0o755 : 0o700, 0, 0);
  if (own) dir(spoolDir(m), 0o1730, 0, gid('crontab', 997));
  const daemon = m.user('daemon')?.uid ?? 1;
  dir(atDir(m), own ? 0o1770 : 0o700, daemon, gid('daemon', 1)); dir(own ? '/var/spool/cron/atspool' : '/var/spool/at/spool', own ? 0o1770 : 0o700, daemon, gid('daemon', 1));
  dir('/var/spool/anacron', 0o755, 0, 0);
  // The mail directory, by both of its names.
  const [real, link, target] = own ? ['/var/mail', '/var/spool/mail', '../mail'] : ['/var/spool/mail', '/var/mail', 'spool/mail'], old = m.fs.has(link, ROOT, '/', false);
  if (old?.type === 'd' && !old.entries!.size) m.fs.rmdir(link, ROOT);
  if (!m.fs.has(link, ROOT, '/', false)) m.fs.symlink(target, link, ROOT);
  dir(real, own ? 0o2775 : 0o775, 0, gid('mail', own ? 8 : 12));
  const as = (name: string, mode: number, uid: number, group: number) => { const node = m.fs.has(`/usr/bin/${name}`); if (node) { node.mode = mode; node.uid = uid; node.gid = group; } };
  as('crontab', own ? 0o2755 : 0o4755, 0, own ? gid('crontab', 997) : 0); as('at', own ? 0o6755 : 0o4755, own ? 1 : 0, own ? 1 : 0);
});
// What anacron and cron have done since the computer was started, an hour and a half ago; from here on they go by the clock.
prepareLast(m => {
  const at = m.bootedAt + 66 * 60_000, stamp = (ms: number) => `${formatDate(m, null, ms, '%Y%m%d')}\n`, { entries } = journal(m);
  for (const [name, days] of [['cron.daily', 0], ['cron.weekly', 3], ['cron.monthly', 17]] as const) { const node = m.put(`/var/spool/anacron/${name}`, stamp(at - days * 86400_000), { mode: 0o600 }); node.mtime = node.ctime = at - days * 86400_000; }
  const own = m.distro === 'ubuntu', ident = own ? 'CRON' : 'CROND', minute = own ? 17 : 1;
  for (let t = Math.ceil((m.bootedAt - minute * 60_000) / 3600_000) * 3600_000 + minute * 60_000 + 1000; t < m.bootedAt + 93 * 60_000; t += 3600_000) {
    const say = (name: string, message: string, pid: number, facility = 'cron') => log(m, name, message, { pid, facility, at: t, unit: own ? 'cron.service' : 'crond.service' }), pid = m.nextPid++;
    if (own) { say(ident, 'pam_unix(cron:session): session opened for user root(uid=0) by root(uid=0)', pid, 'authpriv'); say(ident, '(root) CMD (cd / && run-parts --report /etc/cron.hourly)', m.nextPid++); say(ident, 'pam_unix(cron:session): session closed for user root', pid, 'authpriv'); } else {
      say(ident, '(root) CMD (run-parts /etc/cron.hourly)', pid);
      say('run-parts', '(/etc/cron.hourly) starting 0anacron', pid); say('run-parts', '(/etc/cron.hourly) finished 0anacron', pid); say(ident, '(root) CMDEND (run-parts /etc/cron.hourly)', pid);
    }
  }
  entries.sort((a, b) => a.boot - b.boot || a.at - b.at);
  watchFrom(m, m.bootedAt + 93 * 60_000);
});
