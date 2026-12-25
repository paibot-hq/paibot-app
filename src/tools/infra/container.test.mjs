import assert from 'node:assert/strict';
import test from 'node:test';
import './shell/commands/index.ts';
import { makeWorld, openScript, runLines, runSetup } from './shell/driver.ts';
import { IMAGES } from './shell/commands/container-image.ts';

const DOCKER = 'apt-get install -y docker.io >/dev/null 2>&1';
async function open({ user = 'root', setup = DOCKER, world = makeWorld(), machine } = {}) {
  await runSetup(world, setup, machine);
  const { sh, host } = await openScript(world, { user, machine });
  const run = async (line, ...type) => { const [{ out, status }] = await runLines(sh, host, [{ run: line, type }]); return { out: out.replace(/\x1b\[[\d;]*m/g, ''), status }; };
  return { world, sh, host, run };
}

test('docker is not there until its package is', async () => {
  const { run } = await open({ setup: '' });
  assert.deepEqual(await run('docker ps'), { out: 'bash: docker: command not found\n', status: 127 });
  assert.match((await run('podman ps')).out, /podman: command not found/);
  await run('apt-get install -y docker.io >/dev/null 2>&1');
  assert.match((await run('docker --version')).out, /^Docker version 29\.1\.3, build 29\.1\.3-0ubuntu3~24\.04\.2\n$/);
  assert.equal((await run('docker ps')).out, 'CONTAINER ID   IMAGE     COMMAND   CREATED   STATUS    PORTS     NAMES\n');
});

test('only root and the docker group may use it', async () => {
  const { run, world } = await open({ user: 'student' });
  assert.deepEqual(await run('docker ps'), { out: 'permission denied while trying to connect to the docker API at unix:///var/run/docker.sock\n', status: 1 });
  assert.equal((await run('docker run hello-world')).status, 126);
  assert.equal((await run('sudo docker ps')).status, 0);
  await run('sudo usermod -aG docker student');
  assert.equal((await run('docker ps')).status, 1);
  const again = await openScript(world, { user: 'student' });
  assert.equal((await runLines(again.sh, again.host, ['docker ps']))[0].status, 0);
});

test('hello-world', async () => {
  const { run } = await open();
  const first = await run('docker run hello-world');
  assert.match(first.out, /^Unable to find image 'hello-world:latest' locally\nlatest: Pulling from library\/hello-world\n[\da-f]{12}: Pull complete\nDigest: sha256:[\da-f]{64}\nStatus: Downloaded newer image for hello-world:latest\n\nHello from Docker!/);
  assert.match((await run('docker run hello-world')).out, /^\nHello from Docker!/);
  assert.match((await run('docker ps -a')).out, /hello-world   "\/hello"   .*Exited \(0\)/);
  assert.equal((await run('docker rmi hello-world')).status, 1);
  assert.match((await run('docker container prune -f')).out, /^Deleted Containers:\n([\da-f]{64}\n){2}\nTotal reclaimed space: 0B\n$/);
  assert.match((await run('docker rmi hello-world')).out, /^Untagged: hello-world:latest\nDeleted: sha256:/);
});

test('a shell in a container is on another computer with the same kernel', async () => {
  const { run } = await open();
  const inside = await run('docker run -it --name box ubuntu bash', 'hostname', 'whoami', 'uname -r', 'ls /home', 'ps -e | wc -l', 'systemctl', 'echo hi > /root/note', 'exit 3');
  assert.equal(inside.status, 3);
  const id = (await run('docker ps -aq')).out.trim();
  assert.ok(inside.out.includes(`root@${id}:/# \n${id}\n`), inside.out);
  assert.ok(inside.out.includes((await run('uname -r')).out));
  assert.match(inside.out, /bash: systemctl: command not found/);
  assert.equal((await run('ls /root/note')).status, 2);
  // It stops with its first process, keeps its files, and goes on when it is started again.
  assert.match((await run('docker ps -a')).out, /Exited \(3\)/);
  assert.match((await run('docker exec box cat /root/note')).out, /^Error response from daemon: container [\da-f]{64} is not running\n$/);
  await run('docker start box');
  assert.equal((await run('docker exec box cat /root/note')).out, 'hi\n');
});

test('a new container starts from the image again', async () => {
  const { run } = await open();
  await run('docker run ubuntu touch /tmp/a');
  assert.deepEqual(await run('docker run --rm ubuntu ls /tmp'), { out: '', status: 0 });
  assert.equal((await run('docker ps -aq | wc -l')).out, '1\n');
});

test('exit status and errors', async () => {
  const { run } = await open({ setup: `${DOCKER}; docker pull -q ubuntu` });
  assert.deepEqual(await run("docker run --rm ubuntu bash -c 'exit 3'"), { out: '', status: 3 });
  assert.equal((await run('docker run ubuntu nosuchcmd')).out, 'docker: Error response from daemon: failed to create task for container: failed to create shim task: OCI runtime create failed: runc create failed: unable to start container process: error during container init: exec: "nosuchcmd": executable file not found in $PATH\n\nRun \'docker run --help\' for more information\n');
  assert.equal((await run('docker run ubuntu nosuchcmd')).status, 127);
  assert.equal((await run('docker run --rm ubuntu /etc/passwd')).status, 126);
  assert.deepEqual(await run('docker run'), { out: "docker: 'docker run' requires at least 1 argument\n\nUsage:  docker run [OPTIONS] IMAGE [COMMAND] [ARG...]\n\nSee 'docker run --help' for more information\n", status: 1 });
  assert.deepEqual(await run('docker run --foo ubuntu'), { out: "unknown flag: --foo\n\nUsage:  docker run [OPTIONS] IMAGE [COMMAND] [ARG...]\n\nRun 'docker run --help' for more information\n", status: 125 });
  assert.deepEqual(await run('docker foo'), { out: "docker: unknown command: docker foo\n\nRun 'docker --help' for more information\n", status: 1 });
  assert.deepEqual(await run('docker ps foo'), { out: "docker: 'docker ps' accepts no arguments\n\nUsage:  docker ps [OPTIONS]\n\nRun 'docker ps --help' for more information\n", status: 1 });
  assert.deepEqual(await run('docker rm nosuch'), { out: 'Error response from daemon: No such container: nosuch\n', status: 1 });
  assert.deepEqual(await run('docker start nosuch'), { out: 'Error response from daemon: No such container: nosuch\nfailed to start containers: nosuch\n', status: 1 });
  assert.deepEqual(await run('docker inspect nosuch'), { out: '[]\nerror: no such object: nosuch\n', status: 1 });
  assert.deepEqual(await run('docker rmi nosuch'), { out: 'Error response from daemon: No such image: nosuch:latest\n', status: 1 });
  assert.match((await run('docker run nosuchimage')).out, /pull access denied for nosuchimage, repository does not exist or may require 'docker login'/);
  for (const flag of ['--memory-swap 1g', '--pids-limit 9', '--init']) assert.match((await run(`docker run ${flag} ubuntu ls`)).out, /このオプションは練習用の環境では使えません/);
  assert.match((await run('docker run --rm -p abc:80 ubuntu ls')).out, /^docker: invalid hostPort: abc\n/);
});

test('a web server behind a published port', async () => {
  const { run } = await open();
  assert.match((await run('docker run -d --name web -p 8080:80 nginx 2>/dev/null')).out, /^[\da-f]{64}\n$/);
  assert.match((await run('docker ps')).out, /nginx     "\/docker-entrypoint\.…"   .*   0\.0\.0\.0:8080->80\/tcp, \[::\]:8080->80\/tcp   web\n$/);
  assert.match((await run('curl -s localhost:8080')).out, /Welcome to nginx!/);
  assert.match((await run('curl -s 172.17.0.2')).out, /Welcome to nginx!/);
  assert.match((await run('ss -ltnp')).out, /0\.0\.0\.0:8080 [\s\S]*docker-proxy/);
  assert.match((await run('docker logs web 2>/dev/null')).out, /172\.17\.0\.1 - - .*"GET \/ HTTP\/1\.1" 200/);
  assert.equal((await run('docker port web')).out, '80/tcp -> 0.0.0.0:8080\n80/tcp -> [::]:8080\n');
  await run("docker exec web sh -c 'echo changed > /usr/share/nginx/html/index.html'");
  assert.equal((await run('curl -s localhost:8080')).out, 'changed\n');
  const second = await run('docker run -d --name web2 -p 8080:80 nginx');
  assert.equal(second.status, 125);
  assert.match(second.out, /endpoint web2 \([\da-f]{64}\): Bind for 0\.0\.0\.0:8080 failed: port is already allocated/);
  assert.match((await run('docker ps -a')).out, /Created +web2/);
  assert.match((await run('docker run -d --name web nginx')).out, /The container name "\/web" is already in use by container/);
  assert.match((await run('docker rm web')).out, /cannot remove container "web": container is running/);
  assert.equal((await run('docker stop web')).out, 'web\n');
  assert.equal((await run('curl -s localhost:8080')).status, 7);
  assert.match((await run('docker ps -a')).out, /Exited \(0\) /);
  await run('docker start web');
  assert.equal((await run('curl -s localhost:8080')).out, 'changed\n');
  assert.equal((await run('docker rm -f web web2')).out, 'web\nweb2\n');
  assert.equal((await run('ss -ltn | grep -c 8080')).out, '0\n');
});

test('directories and volumes shared with a container', async () => {
  const { run } = await open();
  await run('mkdir /srv/site; echo mine > /srv/site/index.html');
  await run('docker run -d --name web -p 80:80 -v /srv/site:/usr/share/nginx/html:ro nginx >/dev/null 2>&1');
  assert.equal((await run('curl -s localhost')).out, 'mine\n');
  await run('echo newer > /srv/site/index.html');
  assert.equal((await run('curl -s localhost')).out, 'newer\n');
  await run('docker run --rm -v notes:/data ubuntu sh -c "echo kept > /data/a" 2>/dev/null');
  assert.equal((await run('docker run --rm -v notes:/data ubuntu cat /data/a')).out, 'kept\n');
  assert.equal((await run('docker volume ls')).out, 'DRIVER    VOLUME NAME\nlocal     notes\n');
  assert.equal((await run('cat /var/lib/docker/volumes/notes/_data/a')).out, 'kept\n');
  assert.equal((await run('docker volume rm notes')).out, 'notes\n');
  assert.deepEqual(await run('docker volume rm notes'), { out: 'Error response from daemon: get notes: no such volume\n', status: 1 });
});

test('containers that run behind', async () => {
  const { run } = await open({ setup: `${DOCKER}; docker pull -q ubuntu; docker pull -q mariadb` });
  await run("docker run -d --name loop ubuntu bash -c 'n=0; while true; do echo tick $((n+=1)); sleep 1; done'");
  await run('sleep 3');
  assert.match((await run('docker logs loop')).out, /^tick 1\ntick 2\ntick 3\n/);
  assert.match((await run('docker logs --tail 1 loop')).out, /^tick \d\n$/);
  assert.match((await run('docker top loop')).out, /^UID +PID +PPID +C +STIME +TTY +TIME +CMD\nroot /);
  await run('docker stop loop');
  assert.match((await run('docker ps -a')).out, /Exited \(137\) /);
  await run('docker run -d --name nap ubuntu sleep 5');
  assert.match((await run('docker ps')).out, /"sleep 5"/);
  assert.equal((await run('docker wait nap')).out, '0\n');
  assert.equal((await run('docker ps -q')).out, '');
  // A shell with nothing to read ends at once.
  await run('docker run -d --name quick ubuntu');
  assert.match((await run('docker ps -a --filter name=quick')).out, /Exited \(0\)/);
  await run('docker run -d --name db mariadb');
  assert.match((await run('docker logs db 2>&1')).out, /Database is uninitialized and password option is not specified/);
  await run('docker run -d --name db2 -e MARIADB_ROOT_PASSWORD=example mariadb');
  assert.match((await run('docker ps')).out, /3306\/tcp +db2/);
});

test('looking at one, copying, names', async () => {
  const { run } = await open({ setup: `${DOCKER}; docker run -d --name web -e COLOR=blue nginx` });
  assert.equal((await run("docker inspect -f '{{.State.Status}} {{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}' web")).out, 'running 172.17.0.2\n');
  assert.equal(JSON.parse((await run('docker inspect web')).out)[0].Name, '/web');
  assert.match((await run('docker inspect web')).out, /^\[\n    \{\n        "Id": "[\da-f]{64}",/);
  assert.match((await run('docker exec web env')).out, /^COLOR=blue$/m);
  await run('echo copied > /tmp/a; docker cp /tmp/a web:/tmp/b');
  assert.equal((await run('docker exec web cat /tmp/b')).out, 'copied\n');
  assert.match((await run('docker cp web:/etc/nginx/nginx.conf /tmp/')).out, /^Successfully copied \S+ \(transferred \S+\) to \/tmp\/\n$/);
  assert.equal((await run('test -s /tmp/nginx.conf')).status, 0);
  assert.equal((await run("docker ps --format '{{.Names}}: {{.Image}}'")).out, 'web: nginx\n');
  await run('docker rename web site');
  assert.equal((await run("docker ps --format 'table {{.Names}}\\t{{.Status}}' | tail -1 | cut -c1-4")).out, 'site\n');
});

test('packages in a container', async () => {
  const { run } = await open();
  const { out } = await run('docker run --rm -it ubuntu', 'apt-get install -y curl | tail -1', 'apt-get update | tail -1', 'apt-get install -y curl 2>&1 | grep "Setting up curl"', 'curl -s http://www.example.com | head -1', 'exit');
  assert.match(out, /E: Unable to locate package curl/);
  assert.match(out, /Setting up curl \(/);
  assert.match(out, /<!DOCTYPE html>/);
  assert.match((await run('docker run --rm almalinux rpm -q bash 2>/dev/null')).out, /^bash-5\.1\.8-9\.el9\.x86_64\n$/);
  assert.equal((await run('docker run --rm almalinux uname -r')).out, (await run('uname -r')).out);
});

test('without a network an image cannot be fetched', async () => {
  const { run } = await open({ setup: `${DOCKER}; ip link set enp0s3 down` });
  const { out, status } = await run('docker pull ubuntu');
  assert.equal(status, 1);
  assert.match(out, /^Error response from daemon: failed to resolve reference "docker\.io\/library\/ubuntu:latest"/);
});

test('every image can be made and run, and a copied World keeps its containers', async () => {
  const { run, world } = await open();
  for (const { name, make } of IMAGES) if (make) assert.match((await run(`docker run --rm ${name} cat /etc/os-release 2>/dev/null`)).out, /^ID=/m, name);
  await run('docker run -d --name web -p 8080:80 nginx');
  const copy = world.clone(), { sh, host } = await openScript(copy, { user: 'root' });
  await run('docker rm -f web');
  const [ps, curl] = await runLines(sh, host, ['docker ps', 'curl -s localhost:8080']);
  assert.match(ps.out, /web\n$/);
  assert.match(curl.out, /Welcome to nginx!/);
});

const ready = `${DOCKER}; for i in alpine:3.22 debian:12 nginx:1.29; do docker pull -q $i; done`;
test('as whom: numbers that the image does not know, and a group', async () => {
  const { run } = await open({ setup: ready });
  for (const image of ['alpine:3.22', 'debian:12']) assert.equal((await run(`docker run --rm -u 1000 ${image} id`)).out, 'uid=1000 gid=0(root) groups=0(root)\n');
  assert.equal((await run('docker run --rm -u 1000:2000 debian:12 id')).out, 'uid=1000 gid=2000 groups=2000\n');
  assert.equal((await run('docker run --rm -u nobody alpine:3.22 id -un')).out, 'nobody\n');
  assert.deepEqual(await run('docker run --rm -u 1000 alpine:3.22 whoami'), { out: 'whoami: unknown uid 1000\n', status: 1 });
  assert.match((await run('docker run --rm -it -u 1000 debian:12 bash', 'id', 'exit')).out, /I have no name!@[\da-f]{12}:\/\$ .*\nuid=1000 gid=0\(root\) groups=0\(root\)\n/);
  await run('docker run -d --name nap -u 1000 alpine:3.22 sleep 100');
  assert.equal((await run('docker exec nap id -u; docker exec -u 0 nap id -u')).out, '1000\n0\n');
  assert.match((await run('docker run --rm -u 1000:nosuch alpine:3.22 id')).out, /unable to find group nosuch: no matching entries in group file/);
});

test("the nginx in a container is its image's", async () => {
  const { run } = await open({ setup: `${ready}; docker run -d --name web nginx:1.29` });
  assert.equal((await run('docker exec web nginx -v')).out, 'nginx version: nginx/1.29.4\n');
  assert.match((await run('docker run --rm nginx:1.29 nginx -v')).out, /^\/docker-entrypoint\.sh: [\s\S]*ready for start up\nnginx version: nginx\/1\.29\.4\n$/);
  assert.match((await run('docker exec web nginx -s reload')).out, /練習用の環境のコンテナでは使えません/);
  await run('docker exec web nginx -s quit');
  assert.match((await run('docker ps -a')).out, /Exited \(0\)/);
});

test('layers that are here already, and images by their digest', async () => {
  const push = n => `printf 'FROM nginx:1.29\\nRUN echo ${n} > /n\\n' > Dockerfile; docker build -q -t registry.example.com/a . >/dev/null 2>&1; docker push -q registry.example.com/a; docker images -q --no-trunc registry.example.com/a > d${n}`;
  const { run } = await open({ setup: `${ready}; mkdir /tmp/g; cd /tmp/g; ${push(1)}; ${push(2)}; docker rmi registry.example.com/a` });
  await run('cd /tmp/g');
  const first = (await run('docker pull registry.example.com/a')).out;
  assert.equal(first.match(/: Already exists/g).length, 7); assert.equal(first.match(/: Pull complete/g).length, 1);
  const old = (await run('docker pull registry.example.com/a@$(cat d1)')).out, digest = (await run('cat d1')).out.trim();
  assert.ok(old.startsWith(`registry.example.com/a@${digest}: Pulling from a\n`) && old.endsWith(`Digest: ${digest}\nStatus: Downloaded newer image for registry.example.com/a@${digest}\nregistry.example.com/a@${digest}\n`), old);
  assert.match((await run('docker pull registry.example.com/a@$(cat d1)')).out, /Image is up to date/);
  assert.equal((await run('docker run --rm registry.example.com/a@$(cat d1) cat /n; docker run --rm registry.example.com/a cat /n')).out, '1\n2\n');
  // Without a tag it is only among all of them.
  assert.equal((await run("docker images --format '{{.Tag}}' registry.example.com/a; docker images -a --format '{{.Tag}}' registry.example.com/a")).out, 'latest\n<none>\nlatest\n');
  assert.match((await run('docker rmi registry.example.com/a@$(cat d1)')).out, /^Untagged: registry\.example\.com\/a@sha256:.*\nDeleted: /);
  assert.match((await run(`docker pull nginx@sha256:${'0'.repeat(64)}`)).out, /docker\.io\/library\/nginx@sha256:0{64}: not found\n$/);
  assert.equal((await run('docker pull nginx@sha256:12')).out, 'invalid reference format\n');
  assert.equal((await run("docker run --rm $(docker inspect -f '{{range .RepoDigests}}{{.}}{{end}}' nginx:1.29) cat /etc/debian_version | wc -l")).out, '1\n');
});

test("busybox's ps", async () => {
  const { run } = await open({ setup: `${ready}; docker run -d --name nap alpine:3.22 sleep 100` });
  for (const args of ['', ' aux', ' -ef']) assert.match((await run(`docker exec nap ps${args}`)).out, new RegExp(`^PID   USER     TIME  COMMAND\\n    1 root      0:00 sleep 100\\n +\\d+ root      0:00 ps${args}\\n$`));
  assert.match((await run('docker exec nap ps -o pid,comm')).out, /^PID   COMMAND\n    1 sleep\n/);
  assert.match((await run('docker exec nap ps -p 1')).out, /^ps: unrecognized option: p\n/);
  assert.match((await run('docker run --rm almalinux ps -o pid 2>/dev/null || ps -o pid')).out, / +PID\n/);
});

test('a signal to the first process: only one that it has a use for, or KILL from outside', async () => {
  const { run } = await open({ setup: ready }), up = async name => (await run(`docker ps --format '{{.Names}}' | grep -cx ${name}`)).out === '1\n', how = async name => (await run(`docker inspect -f '{{.State.ExitCode}}' ${name}`)).out;
  await run('docker run -d --name nap alpine:3.22 sleep 1000');
  await run("docker run -d --name loop alpine:3.22 sh -c 'while true; do sleep 1; done'");
  for (const line of ['kill $(pgrep -x sleep)', 'pkill -f "while true"', 'docker exec nap kill 1', 'docker exec nap kill -9 1', 'docker exec loop kill -9 1', 'docker kill -s TERM nap loop']) { await run(line); await run('sleep 2'); assert.ok(await up('nap') && await up('loop'), line); }
  await run('kill -9 $(pgrep -f "sleep 1000")');
  assert.equal(await how('nap'), '137\n');
  await run('docker kill loop');
  const lines = (await run('docker logs loop | wc -l')).out; await run('sleep 5'); assert.equal((await run('docker logs loop | wc -l')).out, lines);
  // A trap takes it, so docker stop need not wait.
  await run(`docker run -d --name trap debian:12 bash -c 'trap "echo bye; exit 3" TERM; while true; do sleep 1; done'`);
  const before = Number((await run('date +%s')).out); await run('docker stop trap');
  assert.ok(Number((await run('date +%s')).out) - before < 4);
  assert.equal(await how('trap'), '3\n'); assert.equal((await run('docker logs trap')).out, 'bye\n');
  assert.equal((await run("docker run --rm alpine:3.22 sh -c 'kill $$; kill -9 $$; echo alive'")).out, 'alive\n');
  for (const line of ['kill $(pgrep -f "nginx: master")', 'docker kill -s QUIT web']) { await run('docker rm -f web; docker run -d --name web nginx:1.29'); await run(line); assert.ok(!await up('web'), line); assert.equal(await how('web'), '0\n'); }
});

test('limits of memory and processors', async () => {
  const { run } = await open({ setup: ready });
  await run('docker run -d --name web -m 128m --cpus 1.5 nginx:1.29');
  assert.equal((await run("docker inspect -f '{{.HostConfig.Memory}} {{.HostConfig.MemorySwap}} {{.HostConfig.NanoCpus}}' web")).out, '134217728 268435456 1500000000\n');
  assert.match((await run('docker stats --no-stream web')).out, /web +0\.00% +[\d.]+MiB \/ 128MiB +8\.\d\d%/);
  assert.equal((await run('docker exec web cat /sys/fs/cgroup/memory.max /sys/fs/cgroup/cpu.max')).out, '134217728\n150000 100000\n');
  await run('docker run -d --name hog --memory 64m alpine:3.22 tail /dev/zero; sleep 2');
  assert.equal((await run("docker inspect -f '{{.State.Status}} {{.State.OOMKilled}} {{.State.ExitCode}}' hog web")).out, 'exited true 137\nrunning false 0\n');
  assert.equal((await run('docker run --rm -m 64m alpine:3.22 tail /dev/zero')).status, 137);
  assert.equal((await run("docker run --rm -m 64m alpine:3.22 sh -c 'tail /dev/zero; echo $?'")).out, 'Killed\n137\n');
  assert.match((await run('docker run --rm alpine:3.22 tail /dev/zero')).out, /メモリの上限/);
  await run("docker run -d --name half --cpus 0.5 alpine:3.22 sh -c 'while true; do :; done'; docker run -d --name full alpine:3.22 sh -c 'while true; do :; done'");
  const { out } = await run('docker stats --no-stream'); assert.match(out, /half +50\.00%/); assert.match(out, /full +99\.20%/);
  await run('docker rm -f half full');
  assert.match((await run('docker run -m 1m alpine:3.22')).out, /Minimum memory limit allowed is 6MB/);
  assert.match((await run('docker run -m x alpine:3.22')).out, /^invalid argument "x" for "-m, --memory" flag: invalid size: 'x'\n/);
  assert.match((await run('docker run --cpus 3 alpine:3.22')).out, /range of CPUs is from 0\.01 to 2\.00/);
});

test('a server that may not write to its places gives up; busybox has a top of its own; history in the form asked for', async () => {
  const { run } = await open({ user: 'root', setup: DOCKER });
  await run('mkdir -m 777 /c /r; docker run -d --name aa -u 1000 nginx:1.29; docker run -d --name bb -u 1000 -v /c:/var/cache/nginx -v /r:/run nginx:1.29; docker run -d --name cc alpine:3.22 sleep 300');
  assert.equal((await run("docker inspect -f '{{.State.Status}} {{.State.ExitCode}}' aa bb")).out, 'exited 1\nrunning 0\n');
  assert.match((await run('docker logs aa')).out, /\[emerg\] 1#1: mkdir\(\) "\/var\/cache\/nginx\/client_temp" failed \(13: Permission denied\)/);
  assert.match((await run('docker exec cc top -b -n1')).out, /^Mem: \d+K used[^]*\n {2}PID {2}PPID USER +STAT +VSZ %VSZ CPU %CPU COMMAND\n +1 +0 root +S .* sleep 300\n/);
  assert.match((await run('docker exec cc top')).out, /使えません/);
  assert.match((await run("docker history --format '{{.Size}} {{.CreatedBy}}' nginx:1.29 | head -1")).out, /^0B EXPOSE map\[80\/tcp:\{\}\]\n$/);
});
