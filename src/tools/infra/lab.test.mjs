import assert from 'node:assert/strict';
import test from 'node:test';
import { asRoot, newWorld, openLab, twin } from './lab.ts';
import { makeWorld, openScript, runLines, runSetup, ScriptHost } from './shell/driver.ts';
import { openShell } from './shell/world.ts';

const task = (check, answer = ':') => ({ ask: 'a', hint: 'h', done: 'd', answer, check });
const lab = (tasks, more = {}) => ({ title: 't', tasks, ...more });
// Opens a lab and types lines into it, as the page does: what `at` is after each.
async function play(l, lines) {
  const host = new ScriptHost(), run = await openLab(l, host), at = [];
  for (const line of lines) {
    run.before(run.sh);
    const [{ run: typed, out }] = await runLines(run.sh, host, [line]);
    await run.after(typed, run.sh, out);
    at.push(run.at);
  }
  return { run, host, at };
}
const typed = (run, ...type) => ({ run, type });

test('a task counts as done by what the computer is like', async () => {
  const l = lab([task({ state: 'test -d /home/student/a' }), task({ shell: '[ "$x" = 5 ]' }), task({ out: true }, 'wc -l < f'), task({ ran: '^man\\b' })], { setup: 'printf "1\\n2\\n" > /home/student/f' });
  const { at } = await play(l, ['ls', 'mkdir a', 'x=4', 'x=5', 'cat f', 'cat f | wc -l', 'nosuch', 'man -w ls']);
  assert.deepEqual(at, [0, 1, 1, 2, 2, 3, 3, 4]);
});
test('what a test does leaves no trace', async () => {
  const { run } = await play(lab([task({ state: 'rm -rf /home/student; false' }), task({ shell: 'cd /; false' })]), ['ls']);
  assert.ok(run.sh.m.fs.has('/home/student'));
  assert.equal(run.sh.cwd, '/home/student');
});
test('a computer keeps its place in a lab when its hostname changes', async () => {
  const l = lab([task({ state: '[ "$(hostname)" = web01 ]' }), task({ state: 'test -e /tmp/x' }), task({ shell: 'test -e /tmp/y' }), task({ out: true }, 'hostname')]);
  const { at, run } = await play(l, ['sudo hostnamectl set-hostname web01', 'touch /tmp/x', 'touch /tmp/y', 'cat /etc/hostname']);
  assert.deepEqual(at, [1, 2, 3, 4]);
  assert.equal((await asRoot(run.world, 'hostname')).out, 'web01\n');
  // By name it is found under the new one.
  assert.equal(run.world.find('pc01'), undefined);
  assert.equal(run.world.find('web01'), run.world.machine('pc01'));
});
test('a lab on both computers, each renamed', async () => {
  const l = lab([task({ state: 'test -e /tmp/there', on: 'server01' })], { machine: 'server01', setup: { pc01: 'hostnamectl set-hostname a', server01: 'hostnamectl set-hostname b' } });
  assert.deepEqual((await play(l, ['hostname', 'touch /tmp/there'])).at, [0, 1]);
});

const stopped = { shell: "jobs | grep -q 'Stopped.*sleep 300'" }, running = { shell: "jobs | grep -q 'Running.*sleep 300'" };
test('jobs are seen by a test: stopped, going on, gone', async () => {
  const l = lab([task(stopped), task(running), task({ shell: '[ -z "$(jobs -p)" ]' })]);
  const { at } = await play(l, [typed('sleep 300', '<C-c>'), 'sleep 300 &', typed('fg', '<C-z>'), 'jobs', 'bg', 'kill %1; sleep 0.1']);
  assert.deepEqual(at, [0, 0, 1, 1, 2, 3]);
});
test('jobs stopped another way count too', async () => {
  const { at } = await play(lab([task(stopped), task(running)]), ['sleep 300 &', 'kill -STOP %1', 'kill -CONT %1']);
  assert.deepEqual(at, [0, 1, 2]);
});
test("a copy of the learner's shell has its jobs, and leaves them alone", async () => {
  const { run } = await play(lab([task(stopped)]), ['sleep 300 &', typed('sleep 400', '<C-z>')]);
  const copy = twin(run.sh);
  const results = await runLines(copy.sh, copy.host, ['jobs', 'jobs | wc -l', 'x=$(jobs -r); echo "$x"', 'bg', 'jobs -s', 'kill %1', 'jobs']);
  assert.deepEqual(results.map(r => r.out), [
    '[1]-  Running                 sleep 300 &\n[2]+  Stopped                 sleep 400\n', '2\n', '[1]-  Running                 sleep 300 &\n', '[2]+ sleep 400 &\n', '', '',
    '[1]-  Terminated              sleep 300\n[2]+  Running                 sleep 400 &\n',
  ]);
  const [{ out }] = await runLines(run.sh, run.sh.host, ['jobs']);
  assert.equal(out, '[1]-  Running                 sleep 300 &\n[2]+  Stopped                 sleep 400\n');
});
test('what a setup starts goes on by itself', async () => {
  const world = newWorld();
  await asRoot(world, `printf '#!/bin/bash\\nwhile :; do :; done\\n' > /usr/local/bin/busy; cp /usr/local/bin/busy /usr/local/bin/idle; printf '#!/bin/bash\\nsleep $1\\n' > /usr/local/bin/idle; chmod +x /usr/local/bin/*; su student -c 'busy &'; su student -c 'idle 5000 > /dev/null 2>&1 &'`);
  const { out } = await asRoot(world, 'ps -C busy,idle -o ppid=,stat=,pcpu=,args=');
  assert.equal(out, '      1 R    99.2 /bin/bash /usr/local/bin/busy\n      1 S     0.0 /bin/bash /usr/local/bin/idle 5000\n');
});

// As on the page: the clock goes by itself, and keys come from outside.
async function page(setup = '') {
  const world = makeWorld(), rest = async (n = 6) => { for (let i = 0; i < n; i++) await new Promise(resolve => setTimeout(resolve, 1)); };
  if (setup) await runSetup(world, setup);
  let text = '', asked = null;
  const host = { columns: 80, write(more) { text += more; }, ask: prompt => new Promise(resolve => { text += prompt; asked = resolve; }), screen: async () => {}, clear() {} };
  const sh = await openShell(world.machine('pc01'), host, 'student');
  sh.set('PS1', '$ ');
  void sh.interact();
  return {
    async type(line) { await rest(); assert.ok(asked, `no prompt for ${line}:\n${text}`); const answer = asked; asked = null; text += `${line}\n`; answer(line); await rest(); },
    async key(signal) { sh.key(signal); await rest(); },
    async pass(seconds) { for (let i = 0; i < seconds; i++) { await world.advance(1000); await rest(2); } },
    since() { const was = text; text = ''; return was.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, ''); },
  };
}
test('Ctrl+C and Ctrl+Z on the page', async () => {
  const p = await page("printf '#!/bin/bash\\ntrap \"echo bye\" EXIT\\nsleep 5\\necho end\\n' > /usr/local/bin/t; chmod +x /usr/local/bin/t; echo root:pw | chpasswd");
  await p.type('sleep 100; echo no'); await p.key(2);
  assert.equal(p.since(), '$ sleep 100; echo no\n^C\n$ ');
  await p.type('sleep 100'); await p.pass(3); await p.key(20); await p.type('bg'); await p.type('fg'); await p.key(2); await p.type('jobs');
  assert.equal(p.since(), 'sleep 100\n^Z\n[1]+  Stopped                 sleep 100\n$ bg\n[1]+ sleep 100 &\n$ fg\nsleep 100\n^C\n$ jobs\n$ ');
  await p.type('t'); await p.key(2); await p.type('t'); await p.pass(6);
  assert.equal(p.since(), 't\n^Cbye\n\n$ t\nend\nbye\n$ ');
  // In a shell inside the shell the keys go to what runs there.
  await p.type('su'); await p.type('pw'); await p.type('PS1="# "'); p.since();
  await p.type('sleep 100'); await p.key(20); await p.type('exit'); await p.type('exit'); await p.type('echo $?');
  assert.equal(p.since(), 'sleep 100\n^Z\n[1]+  Stopped                 sleep 100\n# exit\nexit\nThere are stopped jobs.\n# exit\nexit\n$ echo $?\n1\n$ ');
});
test('a shell in tmux gets its keys', async () => {
  const p = await page();
  await p.type('tmux new -s w'); await p.type('PS1="% "'); p.since();
  await p.type('sleep 100'); await p.key(2); await p.type('echo $?');
  assert.equal(p.since(), 'sleep 100\n^C\n% echo $?\n130\n% ');
});

test('a machine is found by the name it had first', async () => {
  const world = makeWorld();
  world.machine('server01').hostname = 'other';
  const { sh, host } = await openScript(world, { machine: 'server01' });
  assert.equal((await runLines(sh, host, ['hostname']))[0].out, 'other\n');
});
