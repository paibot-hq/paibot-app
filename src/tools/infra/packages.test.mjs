import assert from 'node:assert/strict';
import test from 'node:test';
import './shell/commands/index.ts';
import { PROGRAMS } from './shell/shell.ts';
import { findPackage, findUnit, packages } from './shell/state.ts';
import { makeWorld, openScript, runLines } from './shell/driver.ts';
import { catalog, needs, programsOf } from './shell/commands/packages-model.ts';
import { installQuietly } from './shell/commands/packages.ts';

async function open(machine, user = 'root', world = makeWorld()) {
  const { sh, host } = await openScript(world, { machine, user });
  const run = async (line, ...type) => { const [{ out, status }] = await runLines(sh, host, [{ run: line, type }]); return { out: out.replace(/\x1b\[[\d;]*m/g, ''), status }; };
  return { world, m: world.find(machine), run };
}

for (const [machine, ask] of [['pc01', 'dpkg -S'], ['server01', 'rpm -qf']]) {
  test(`${machine}: every program belongs to a package`, async () => {
    const { m, run } = await open(machine), paths = [];
    for (const dir of ['/usr/bin', '/usr/sbin', '/usr/games']) { const node = m.fs.has(dir); if (node) for (const name of m.fs.list(node)) { const file = m.fs.has(`${dir}/${name}`); if (file?.bin && PROGRAMS.has(file.bin)) paths.push(`${dir}/${name}`); } }
    assert.ok(paths.length > 200);
    // Links that update-alternatives made belong to none, as in a real one; and two names of the practice computer's own.
    const free = new Set('awk nc vi view vim editor pager which traceroute locate updatedb iptables practice-usb'.split(' '));
    const { out } = await run(`${ask} ${paths.filter(path => !free.has(path.split('/').pop())).join(' ')} 2>&1 | grep -E 'no path found|not owned'`);
    assert.equal(out, '');
  });
  test(`${machine}: what a package needs is known, and there when it is`, () => {
    const m = makeWorld().find(machine), all = catalog(m);
    for (const entry of packages(m).list) for (const group of needs(all.get(entry.name))) if (group.some(name => all.has(name))) assert.ok(group.some(name => findPackage(m, name)?.installed), `${entry.name} needs ${group}`);
  });
  test(`${machine}: every package can be installed, and taken away again`, async () => {
    const world = makeWorld(), m = world.find(machine), here = new Set(packages(m).list.map(entry => entry.name));
    for (const spec of catalog(m).values()) {
      if (here.has(spec.n)) continue;
      const copy = world.clone(), other = copy.find(machine);
      await installQuietly(other, spec.n);
      assert.ok(findPackage(other, spec.n)?.installed, spec.n);
      for (const path of programsOf(spec)) assert.ok(other.fs.has(path), `${spec.n}: ${path}`);
      const { run } = await open(machine, 'root', copy);
      const { status, out } = await run(machine === 'pc01' ? `apt-get purge -y ${spec.n}` : `dnf remove -y ${spec.n}`);
      assert.equal(status, 0, `${spec.n}: ${out}`);
      assert.ok(!findPackage(other, spec.n)?.installed, spec.n);
    }
  });
}

test('a server runs at once on Ubuntu, and only when it is told to on AlmaLinux', async () => {
  const a = await open('pc01'), b = await open('server01');
  await a.run('apt-get install -y nginx');
  assert.equal(findUnit(a.m, 'nginx').active, 'active');
  assert.match((await a.run('curl -s localhost')).out, /Welcome to nginx!/);
  await b.run('dnf install -y nginx');
  assert.equal(findUnit(b.m, 'nginx').active, 'inactive');
  assert.equal(findUnit(b.m, 'nginx').enabled, 'disabled');
  assert.equal((await b.run('curl -s localhost')).status, 7);
});

test('EPEL', async () => {
  const { run } = await open('server01');
  assert.match((await run('dnf install -y htop')).out, /Error: Unable to find a match: htop\n$/);
  assert.match((await run('dnf install -y epel-release')).out, /Complete!\n$/);
  assert.match((await run('dnf repolist')).out, /^epel +Extra Packages for Enterprise Linux 9 - x86_64$/m);
  assert.match((await run('dnf install htop', 'y', 'y')).out, /Importing GPG key 0x3228467C:[\s\S]*Key imported successfully[\s\S]*Complete!\n$/);
  assert.equal((await run('rpm -q htop')).out, 'htop-3.3.0-1.el9.x86_64\n');
  assert.match((await run('dnf history')).out, /3 \| install htop/);
});

test('updates wait on both systems', async () => {
  const a = await open('pc01'), b = await open('server01');
  // What the lists of the installation do not tell yet.
  assert.equal((await a.run('apt list --upgradable 2>/dev/null')).out, 'Listing... Done\n');
  await a.run('apt-get update');
  assert.match((await a.run('apt list --upgradable 2>/dev/null')).out, /^curl\/noble-updates,noble-security 8\.5\.0-\S+ amd64 \[upgradable from: 8\.5\.0-2ubuntu10\]$/m);
  await a.run('apt-get upgrade -y');
  assert.equal((await a.run('apt list --upgradable 2>/dev/null')).out, 'Listing... Done\n');
  assert.equal((await b.run('dnf check-update')).status, 100);
  assert.match((await b.run('dnf upgrade -y')).out, /^Upgraded:$/m);
  assert.equal((await b.run('dnf check-update')).status, 0);
});

test('without a name server nothing can be fetched', async () => {
  const a = await open('pc01'), b = await open('server01');
  await a.run('ip link set enp0s3 down');
  assert.match((await a.run('apt-get update')).out, /Temporary failure resolving 'archive\.ubuntu\.com'/);
  await b.run('ip link set enp1s0 down');
  assert.match((await b.run('dnf install -y tree')).out, /Error: Failed to download metadata for repo 'appstream': Cannot prepare internal mirrorlist: Curl error \(6\): Couldn't resolve host name/);
});

test("docker's own repositories", async () => {
  const a = await open('pc01'), b = await open('server01');
  await a.run('curl -fsSL https://files.example.net/docker/ubuntu/gpg -o /etc/apt/keyrings/docker.asc');
  await a.run("echo 'deb [arch=amd64 signed-by=/etc/apt/keyrings/docker.asc] https://files.example.net/docker/ubuntu noble stable' > /etc/apt/sources.list.d/docker.list; apt-get update");
  assert.equal((await a.run('apt-get install -y docker-ce docker-ce-cli containerd.io')).status, 0);
  assert.equal((await a.run('docker ps')).status, 0);
  await b.run('dnf config-manager --add-repo https://files.example.net/docker-ce.repo');
  assert.equal((await b.run('dnf install -y docker-ce docker-ce-cli containerd.io')).status, 0);
  assert.match((await b.run('docker ps')).out, /Cannot connect to the Docker daemon/);
});

test('rpm tells what was changed', async () => {
  const { run } = await open('server01');
  await run('dnf install -y httpd');
  assert.deepEqual(await run('rpm -V httpd-core'), { out: '', status: 0 });
  await run("sleep 2; echo '# mine' >> /etc/httpd/conf/httpd.conf");
  assert.match((await run('rpm -V httpd-core')).out, /^S\.5\.\.\.\.T\.  c \/etc\/httpd\/conf\/httpd\.conf\n$/);
  assert.equal((await run('rpm -qc httpd-core | grep conf/httpd.conf')).out, '/etc/httpd/conf/httpd.conf\n');
});
