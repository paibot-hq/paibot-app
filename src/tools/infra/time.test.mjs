// The clock and what runs by it. These cannot be compared with a real container, which shares its clock with the computer under it.
import assert from 'node:assert/strict';
import test from 'node:test';
import './shell/commands/index.ts';
import { makeWorld, openScript, runLines } from './shell/driver.ts';

async function open({ user = 'root', world = makeWorld(), machine } = {}) {
  const { sh, host } = await openScript(world, { user, machine });
  const run = async (line, ...type) => (await runLines(sh, host, [{ run: line, type }]))[0].out.replace(/\x1b\[[\d;]*[mK]/g, '');
  return { world, run };
}
const HM = "date '+%F %H:%M'";

test('a clock set by hand is put right by timesyncd, and stays while that is off', async () => {
  const { run } = await open();
  assert.equal(await run(`date -s '2027-03-01 12:00:00' >/dev/null; ${HM}`), '2027-03-01 12:00\n');
  assert.equal(await run(`sleep 1100; ${HM}`), '2027-01-18 09:18\n');
  assert.equal(await run("timedatectl set-time '2027-05-05 10:00:00'"), 'Failed to set time: Automatic time synchronization is enabled\n');
  assert.equal(await run(`timedatectl set-ntp false; timedatectl set-time '2027-05-05 10:00:00'; sleep 3000; ${HM}`), '2027-05-05 10:50\n');
  assert.match(await run('timedatectl'), /RTC time: Wed 2027-05-05 01:50:00\n[\s\S]*System clock synchronized: no\n +NTP service: inactive/);
  assert.equal(await run(`timedatectl set-ntp true; sleep 60; ${HM}`), '2027-01-18 10:09\n');
});

test('hwclock copies the two clocks onto each other', async () => {
  const { run } = await open();
  await run('timedatectl set-ntp false');
  assert.equal(await run(`date -s 11:00 >/dev/null; hwclock -s; ${HM}`), '2027-01-18 09:00\n');
  assert.equal(await run('date -s 11:00 >/dev/null; hwclock -w; hwclock -r'), '2027-01-18 11:00:00.000000+09:00\n');
});

test('chronyd follows the server it is given', async () => {
  const { run } = await open({ machine: 'server01' });
  assert.match(await run('chronyc sources'), /^\^\* ntp\.example\.lan /m);
  await run("sed -i '/^server/d' /etc/chrony.conf; systemctl restart chronyd; sleep 20");
  assert.equal((await run('chronyc -n sources')).split('\n').length, 3);
  await run("echo 'server 192.168.1.1 iburst' >> /etc/chrony.conf; systemctl restart chronyd; sleep 20");
  assert.match(await run('chronyc -n sources'), /^\^\* 192\.168\.1\.1 /m);
  assert.match(await run('chronyc tracking'), /Leap status     : Normal/);
  assert.equal(await run(`date -s '+5 min' >/dev/null; chronyc makestep; ${HM}`), '200 OK\n2027-01-18 09:00\n');
});

test('cron runs jobs as the clock passes them and mails what they print', async () => {
  const { run } = await open({ user: 'student' });
  await run("(echo '*/2 * * * * echo hi'; echo '* * * * * date +\\%H:\\%M >> ~/log') | crontab -; sleep 250");
  assert.equal(await run('cat log'), '09:01\n09:02\n09:03\n09:04\n');
  const mail = await run('cat /var/mail/student');
  assert.equal(mail.match(/^Subject: Cron <student@pc01> echo hi$/gm).length, 2);
  assert.match(mail, /\n\nhi\n/);
  assert.match(await run('sudo grep CMD /var/log/syslog | tail -1'), /CRON\[\d+\]: \(student\) CMD \(.*\)\n$/);
});

test('no jobs while cron is stopped; @reboot ones when the computer starts', async () => {
  const { run } = await open();
  await run("(echo '* * * * * echo x >> ~/log'; echo '@reboot echo up >> ~/boot') | crontab -; systemctl stop cron; sleep 300");
  assert.match(await run('cat log'), /No such file/);
  await run('systemctl start cron; sleep 61');
  assert.equal(await run('cat log'), 'x\n');
  assert.match(await run('cat boot'), /No such file/);
  await run('reboot'); await run('sleep 5');
  assert.equal(await run('cat boot'), 'up\n');
});

test('with both days given, either will do', async () => {
  const { run } = await open();
  // 2027-01-18 is a Monday; the 20th a Wednesday.
  await run("timedatectl set-ntp false; (echo '0 12 20 * 5 date +\\%d >> ~/either'; echo '0 12 * * 5 date +\\%d >> ~/friday'; echo '0 0 30 2 * touch ~/never') | crontab -; sleep 6d");
  assert.equal(await run('cat either friday; ls never 2>/dev/null'), '20\n22\n22\n');
});

test('a copied world goes on with its own jobs', async () => {
  const { run, world } = await open();
  await run("echo '* * * * * echo x >> ~/log' | crontab -; echo 'echo at >> ~/log' | at now + 3 minutes 2>/dev/null; sleep 90");
  const copy = await open({ world: world.clone() });
  await copy.run('sleep 100');
  assert.equal(await copy.run('sort log | uniq -c'), '      1 at\n      3 x\n');
  assert.equal(await run('cat log'), 'x\n');
  assert.match(await run('atq'), /^\d+\t.* a root\n$/);
});

test('crond without a mail program logs the output', async () => {
  const { run } = await open({ machine: 'server01' });
  await run("echo '* * * * * echo hi' | crontab -; sleep 121");
  assert.match(await run('tail -3 /var/log/cron'), /\(root\) CMD \(echo hi\)\n.*\(root\) CMDOUT \(hi\)\n.*\(root\) CMDEND \(echo hi\)\n$/);
});

test('update-locale changes the language of dates from the next login', async () => {
  const { run, world } = await open();
  await run('locale-gen ja_JP.UTF-8 >/dev/null; update-locale LANG=ja_JP.UTF-8');
  assert.equal(await run("date -d 2027-01-18 '+%b %a'; su - student -c \"date -d 2027-01-18 '+%b %a'\""), 'Jan Mon\n 1月 月\n');
  assert.equal(await (await open({ world })).run("date -d 2027-01-18 '+%b %a'"), ' 1月 月\n');
});
