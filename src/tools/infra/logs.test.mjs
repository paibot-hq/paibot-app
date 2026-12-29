import assert from 'node:assert/strict';
import test from 'node:test';
import './shell/commands/index.ts';
import { makeWorld, openScript, runLines } from './shell/driver.ts';

// What needs two computers, AlmaLinux or a restart, and so is not in ./cases.
const open = async (world, machine) => { const { sh, host } = await openScript(world, { machine, user: 'root' }); return async run => (await runLines(sh, host, [run]))[0]; };

test('one computer sends its log to the other, when that one listens and its firewall lets it in', async () => {
  const world = makeWorld(), pc = await open(world, 'pc01'), server = await open(world, 'server01');
  await pc("echo '*.* @@192.168.1.20:514' > /etc/rsyslog.d/90-remote.conf; systemctl restart rsyslog; logger -t fw one");
  assert.match((await pc('cat /var/log/syslog')).out, /cannot connect to 192\.168\.1\.20:514/);
  await server("printf 'module(load=\"imtcp\")\\ninput(type=\"imtcp\" port=\"514\")\\n' > /etc/rsyslog.d/tcp.conf; systemctl restart rsyslog");
  await pc('sleep 31; logger -t fw two');
  assert.equal((await server('grep -c fw: /var/log/messages')).out, '0\n');
  await server('firewall-cmd --add-port=514/tcp');
  await pc('sleep 31; logger -t fw three');
  assert.match((await server('grep fw: /var/log/messages | cat')).out, /^Jan 18 09:01:02 pc01 fw: three\n$/);
});
test('AlmaLinux keeps the journal in memory until /var/log/journal is made', async () => {
  const world = makeWorld(), run = await open(world, 'server01');
  await run('logger -t keep one; reboot');
  assert.equal((await run('journalctl -t keep -q')).out, '');
  assert.match((await run('cat /var/log/messages')).out, /keep\[\d+\]: one/);
  await run('mkdir /var/log/journal; systemctl restart systemd-journald; logger -t keep two; reboot');
  assert.equal((await run('journalctl -b -1 -t keep -o cat | cat')).out, 'two\n');
  assert.equal((await run('journalctl --list-boots | wc -l')).out, '3\n');
});
test('AlmaLinux sorts its log by kind, and turns it over with the date', async () => {
  const world = makeWorld(), run = await open(world, 'server01');
  await run('logger -t a plain; logger -p authpriv.info -t b secret; logger -p cron.info -t c job; logger -p mail.info -t d mail');
  for (const [file, word] of [['messages', 'plain'], ['secure', 'secret'], ['cron', 'job'], ['maillog', 'mail']]) assert.match((await run(`tail -n 1 /var/log/${file}`)).out, new RegExp(`: ${word}\n$`));
  await run('logrotate -f /etc/logrotate.conf; logger -t a new');
  assert.match((await run('ls /var/log/messages*')).out, /messages-20270118/);
  assert.match((await run('cat /var/log/messages')).out, /a\[\d+\]: new/);
});
test('the logs turn over by themselves at midnight', async () => {
  const world = makeWorld(), run = await open(world, 'pc01');
  await run('sleep 7d; logger -t a new');
  assert.match((await run('ls /var/log')).out, /syslog\.1/);
  assert.match((await run('tail -n 1 /var/log/syslog')).out, /a: new\n$/);
});
test('a copy of the world starts and stops its own units', async () => {
  const world = makeWorld(), copy = world.clone(), run = await open(copy, 'pc01');
  await run('kill -9 $(pidof cron); sleep 1');
  assert.match((await run('journalctl -u cron -n 9 -o cat')).out, /Main process exited, code=killed, status=9\/KILL/);
  assert.doesNotMatch((await (await open(world, 'pc01'))('journalctl -u cron -o cat')).out, /killed/);
});
