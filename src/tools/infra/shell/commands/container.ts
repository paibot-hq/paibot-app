// docker: images, and containers made from them, each a small computer of its own (./container-image.ts).
import { signalNumber } from '../builtins.ts';
import { CPU } from '../hardware.ts';
import { BEFORE_RUN, FIRST, type Machine, type User } from '../machine.ts';
import { ExitShell, Input, Killed, programs, Shell, type Ctx, type Host, type Output } from '../shell.ts';
import { findPackage, findUnit, listeners, listening, net, ON_REACH, services, startUnit, UNIT_CHECKS } from '../state.ts';
import { FsError, normalize, ROOT, type Vfs } from '../vfs.ts';
import { openShell } from '../world.ts';
import type { Built, Layer } from './container-build.ts';
import { ABSENT, build, hashOf, hubImage, IMAGES, imageFor, MAKER, refOf, wordOf, type Image } from './container-image.ts';
import { compare, settle } from './packages-model.ts';
import { unreachable } from './packages-source.ts';
import { runAs, silentShell } from './systemd.ts';

interface Publish { host: number; container: number; proto: 'tcp' | 'udp'; ip: string }
interface Bind { from: string; to: string; ro: boolean; volume?: string }
interface Container {
  id: string; name: string; image: string; key: string; cmd: string[]; entry: string[]; created: number; started?: number; finished?: number;
  state: 'created' | 'running' | 'paused' | 'exited'; exit: number; ports: Publish[]; exposed: number[]; env: string[]; binds: Bind[]; rm: boolean; tty: boolean; open: boolean; user: string; dir: string; hostname: string; restart: string; network: string;
  log: { at: number; text: string; err?: boolean }[]; pid?: number; until?: number; ip?: string;
  // Its limits: bytes of memory, processors.
  memory?: number; cpus?: number;
  // What its image is, when that was made here.
  built?: Built;
}
interface Docker { images: { name: string; tag: string; id: string }[]; containers: Container[]; volumes: { name: string; at: number }[]; made: number; daemon?: number;
  // The images made here by their id, and the steps that need not be done again (./container-build.ts).
  built?: Record<string, Built>; cache?: Record<string, Layer> }
const docker = (m: Machine): Docker => m.part('docker', () => ({ images: [], containers: [], volumes: [], made: 0 }));

// An error the daemon or the program itself reports, and the exit status.
class Fault extends Error { status: number; constructor(message: string, status = 1) { super(message); this.status = status; } }
const daemonSays = (message: string, status = 1) => new Fault(`Error response from daemon: ${message}`, status);
const missing = (name: string) => daemonSays(`No such container: ${name}`);
const short = (id: string) => id.slice(0, 12);
// What the container's own computer says of itself; `oom`: something in it was ended for want of memory.
interface Boxed { id: string; memory?: number; oom?: boolean }
const boxed = (box: Machine | undefined) => box?.parts.get('container') as Boxed | undefined;
const machineOf = (m: Machine, c: Container) => m.world.machines.find(other => (other.parts.get('container') as { id: string } | undefined)?.id === c.id);
const imageOf = (c: { key: string; built?: Built }): Image => IMAGES.find(one => one.id === c.key) ?? MAKER.revive!(c.built!);
const imageById = (m: Machine, id: string): Image => imageOf({ key: id, built: docker(m).built?.[id] });
const ageOf = (m: Machine, image: Image) => image.built ? m.now() - image.built.made : image.days * 86400_000;

function find(m: Machine, word: string): Container {
  const { containers } = docker(m), hit = containers.find(c => c.name === word || c.id === word) ?? (/^[\da-f]+$/.test(word) ? containers.filter(c => c.id.startsWith(word)) : []);
  if (!Array.isArray(hit)) return hit;
  if (hit.length > 1) throw daemonSays(`multiple IDs found with provided prefix: ${word}`);
  if (!hit.length) throw missing(word);
  return hit[0];
}

// The daemon
const SOCKET = '/run/docker.sock', BRIDGE = '172.17.0.1';
function wake(m: Machine) {
  const { links, routes } = net(m), gid = m.group('docker')?.gid ?? 0;
  if (!links.some(link => link.name === 'docker0')) { links.push({ name: 'docker0', mac: '02:42:5e:11:7a:20', type: 'bridge', up: true, addresses: [{ ip: BRIDGE, prefix: 16 }], mtu: 1500 }); routes.push({ to: '172.17.0.0/16', dev: 'docker0', proto: 'kernel', src: BRIDGE }); }
  if (!m.fs.has(SOCKET)) { const { dir, name } = m.fs.parent(SOCKET, ROOT, '/'), node = m.fs.create('s', 0o660, ROOT); node.gid = gid; m.fs.link(dir, name, node); }
}
UNIT_CHECKS['docker.service'] = m => { wake(m); return null; };
async function daemon(ctx: Ctx): Promise<Docker> {
  const { m, sh } = ctx, service = findUnit(m, 'docker.service'), socket = findUnit(m, 'docker.socket'), node = m.fs.has(SOCKET);
  if (!service || (service.active !== 'active' && socket?.active !== 'active')) throw new Fault('Cannot connect to the Docker daemon at unix:///var/run/docker.sock. Is the docker daemon running?');
  const gid = m.group('docker')?.gid;
  if (sh.cred.uid !== 0 && (gid === undefined || !sh.cred.groups.includes(gid)) && !(node && node.mode & 0o002)) throw new Fault('permission denied while trying to connect to the docker API at unix:///var/run/docker.sock');
  // Asking through the socket starts it.
  if (service.active !== 'active') { startUnit(m, 'docker.service'); await settle(); }
  wake(m);
  refresh(m);
  return docker(m);
}
// What has happened to the containers since: the clock ran out on one, its process was killed, or the daemon was started anew.
function refresh(m: Machine) {
  const service = findUnit(m, 'docker.service'), d = docker(m), anew = d.daemon !== undefined && d.daemon !== service?.pid, since = Math.min(m.now(), service?.since ?? 0);
  d.daemon = service?.pid;
  for (const c of [...d.containers]) {
    if (c.state !== 'running') continue;
    if (anew) { const { restart } = c; halt(m, c, 255, since); if (/^(always|unless-stopped)/.test(restart)) launch(m, c); continue; }
    if (c.until !== undefined && m.now() >= c.until) { halt(m, c, 0, c.until); continue; }
    if (c.pid !== undefined && !m.procs.has(c.pid)) halt(m, c, 137);
  }
}

// Files shared between the computer and a container are copied over before and after anything runs in it.
function copyTree(from: Vfs, source: string, to: Vfs, target: string) {
  const node = from.has(source, ROOT, '/', false);
  if (!node) return;
  if (node.type !== 'd') {
    const there = to.has(target, ROOT, '/', false);
    if (there && (there.ctime === node.ctime && there.data === node.data && there.mode === node.mode)) return;
    if (there) to.unlink(target, ROOT);
    if (node.type === 'l') { to.symlink(node.target!, target, ROOT); return; }
    const copy = to.write(target, node.data, ROOT);
    Object.assign(copy, { mode: node.mode, uid: node.uid, gid: node.gid, mtime: node.mtime, atime: node.atime, ctime: node.ctime, bin: node.bin, size: node.size });
    return;
  }
  const dir = to.mkdirp(target);
  Object.assign(dir, { mode: node.mode, uid: node.uid, gid: node.gid, mtime: node.mtime, ctime: node.ctime });
  const names = from.list(node).filter(name => name !== '.' && name !== '..');
  for (const name of to.list(dir)) if (name !== '.' && name !== '..' && !names.includes(name)) remove(to, `${target}/${name}`);
  for (const name of names) copyTree(from, `${source}/${name}`, to, `${target}/${name}`);
}
function remove(fs: Vfs, path: string) {
  const node = fs.has(path, ROOT, '/', false);
  if (!node) return;
  if (node.type !== 'd') { fs.unlink(path, ROOT); return; }
  for (const name of fs.list(node)) if (name !== '.' && name !== '..') remove(fs, `${path}/${name}`);
  fs.rmdir(path, ROOT);
}
const shareIn = (m: Machine, c: Container) => { const box = machineOf(m, c); if (box) for (const { from, to } of c.binds) copyTree(m.fs, from, box.fs, to); };
ON_REACH.push(box => { const id = (box.parts.get('container') as { id: string } | undefined)?.id; if (id) for (const m of box.world.machines) for (const c of (m.parts.get('docker') as Docker | undefined)?.containers ?? []) if (c.id === id) shareIn(m, c); });
const shareOut = (m: Machine, c: Container) => { const box = machineOf(m, c); if (box) for (const { from, to, ro } of c.binds) if (!ro) copyTree(box.fs, to, m.fs, from); };

// Images
const sizeText = (mb: number) => mb >= 1000 ? `${Number((mb / 1000).toPrecision(3))}GB` : mb >= 1 ? `${Number(mb.toPrecision(3))}MB` : `${Number((mb * 1000).toPrecision(3))}kB`;
async function pull(ctx: Ctx, word: string, out: (text: string) => void, { quiet = false, tell = true } = {}): Promise<void> {
  const { m } = ctx, ref = refOf(word), { name, tag, digest } = ref, from = hubImage(ref), d = docker(m), label = wordOf(ref);
  if (!/^[a-z\d]+([._/-]+[a-z\d]+)*$/.test(name)) throw new Fault(/[A-Z]/.test(name) ? `invalid reference format: repository name (library/${name}) must be lowercase` : 'invalid reference format');
  if (digest !== undefined && !/^sha256:[\da-f]{64}$/.test(digest)) throw new Fault('invalid reference format');
  // Layers that another image here has too are not fetched again.
  const have = new Set([...d.images.map(one => imageById(m, one.id)), ...d.containers.map(imageOf)].flatMap(one => one.layers));
  const holds = (id: string) => d.images.some(one => one.name === name && one.id === id && (digest !== undefined || one.tag === tag));
  const done = (image: Image, had: boolean) => out(`Digest: sha256:${image.digest}\nStatus: ${had ? 'Image is up to date' : 'Downloaded newer image'} for ${label}\n`);
  // One asked for by its digest has no tag.
  const keep = (id: string) => { if (digest === undefined) d.images = [...d.images.filter(one => one.name !== name || one.tag !== tag), { name, tag, id }]; else if (!holds(id)) d.images = [...d.images, { name, tag: '<none>', id }]; };
  if (name.startsWith('registry.example.com/')) {
    // What was pushed to the lessons' registry.
    const { pushedImage } = await import('./container-build.ts'), image = pushedImage(m.world, word);
    await ctx.sh.wait(0.6);
    if (!image?.built) throw daemonSays(`failed to resolve reference "${label}": ${label}: not found`);
    const had = holds(image.id);
    if (!quiet) { out(`${digest === undefined ? tag : label}: Pulling from ${name.replace(/^[^/]+\//, '')}\n`); if (!had) for (const layer of image.layers) out(`${layer}: ${have.has(layer) ? 'Already exists' : 'Pull complete'}\n`); done(image, had); }
    d.built = { ...d.built, [image.id]: structuredClone(image.built) };
    keep(image.id);
    if (tell) out(`${label}\n`);
    return;
  }
  const why = unreachable(m, 'registry-1.docker.io', 443), at = `failed to resolve reference "docker.io/library/${label}": `, head = `${at}failed to do request: Head "https://registry-1.docker.io/v2/library/${name}/manifests/${digest ?? tag}": dial tcp`;
  if (why) throw daemonSays(/resolv/i.test(why) ? `${head}: lookup registry-1.docker.io: Temporary failure in name resolution` : `${head} 192.0.2.80:443: i/o timeout`);
  if (!quiet && tell && !/:[^/]+$/.test(word)) out(`Using default tag: latest\n`);
  await ctx.sh.wait(0.6);
  if (!from) {
    if (ABSENT.has(name) || name.includes('/')) throw new Fault(`${name}: このイメージは練習用の環境にはありません（あるのは ${IMAGES.map(one => one.name).join('、')}）`);
    if (IMAGES.some(one => one.name === name)) throw daemonSays(`${at}docker.io/library/${label}: not found`);
    throw daemonSays(`pull access denied for ${name}, repository does not exist or may require 'docker login'`);
  }
  const had = holds(from.id);
  if (!quiet) {
    out(`${digest === undefined ? tag : `docker.io/library/${label}`}: Pulling from library/${name}\n`);
    if (!d.images.some(one => one.id === from.id)) for (const layer of from.layers) { if (have.has(layer)) { out(`${layer}: Already exists\n`); continue; } await ctx.sh.wait(Math.min(1.5, from.packed / from.layers.length / 25)); out(`${layer}: Pull complete\n`); }
    done(from, had);
  }
  keep(from.id);
  if (tell) out(`docker.io/library/${label}\n`);
}
const heldFor = (m: Machine, word: string) => { const { name, tag, digest } = refOf(word), { images } = docker(m); return images.find(one => one.name === name && (digest === undefined ? one.tag === tag : `sha256:${imageById(m, one.id).digest}` === digest)) ?? (/^(sha256:)?[\da-f]{4,64}$/.test(word) ? images.find(one => one.id.startsWith(word.replace('sha256:', ''))) : undefined); };

// "1000", "nobody", "1000:2000": also numbers that its /etc/passwd does not have. A text: why not.
function person(box: Machine, word: string): (User & { alone?: true }) | string {
  const [name, group] = word.split(':'), known = box.user(name) ?? (/^\d+$/.test(name) ? box.user(Number(name)) : undefined), gid = group === undefined ? undefined : box.group(group)?.gid ?? (/^\d+$/.test(group) ? Number(group) : -1);
  if (!known && !/^\d+$/.test(name)) return `unable to find user ${name}: no matching entries in passwd file`;
  if (gid === -1) return `unable to find group ${group}: no matching entries in group file`;
  return { ...known ?? { name, uid: Number(name), gid: 0, gecos: '', home: '/', shell: '/bin/sh' }, ...(gid !== undefined && { gid, alone: true as const }) };
}
// The same where the word was looked at before (hello-world has no /etc/passwd).
const personIn = (box: Machine, word: string): User & { alone?: true } => { const who = person(box, word); return typeof who === 'string' ? { name: 'root', uid: 0, gid: 0, gecos: '', home: '/root', shell: '/bin/sh' } : who; };
// With a group of its own choosing one is in no other.
const seated = (sh: Shell, who: User & { alone?: true }) => { if (who.alone) sh.cred = { uid: who.uid, gid: who.gid, groups: [who.gid] }; return sh; };

// Starting and stopping
const ADJECTIVES = 'admiring brave calm clever dazzling eager elegant focused friendly gallant happy hopeful jolly keen kind laughing lucid modest nifty optimistic peaceful quirky relaxed serene sharp stoic trusting upbeat vibrant wizardly'.split(' ');
const NAMES = 'archimedes bohr curie darwin euclid euler fermat galileo gauss hopper hypatia kepler lovelace mendel newton noether pascal ride shannon turing volta wilson'.split(' ');
const nameFor = (m: Machine): string => { for (;;) { const pick = (list: string[]) => list[Math.floor(m.world.random() * list.length)], name = `${pick(ADJECTIVES)}_${pick(NAMES)}`; if (!docker(m).containers.some(c => c.name === name)) return name; } };
const stampOf = (at: number) => new Date(at).toISOString();
const write = (c: Container, at: number, text: string, err = false) => { for (const line of text.replace(/\n$/, '').split('\n')) c.log.push({ at, text: line, ...(err && { err }) }); };

function create(m: Machine, c: Container) {
  const d = docker(m), box = build(m.world, m, c.id, imageOf(c), c.hostname);
  m.world.machines.push(box);
  d.containers.push(c);
  box.put('/etc/hostname', `${c.hostname}\n`);
  boxed(box)!.memory = c.memory;
  if (imageOf(c).make) { box.put('/sys/fs/cgroup/memory.max', `${c.memory ?? 'max'}\n`); box.put('/sys/fs/cgroup/cpu.max', `${c.cpus ? Math.round(c.cpus * 100000) : 'max'} 100000\n`); }
  if (c.dir !== '/') box.fs.mkdirp(c.dir);
  for (const bind of c.binds) {
    if (!m.fs.has(bind.from)) m.fs.mkdirp(bind.from);
    const here = m.fs.has(bind.from)!, there = box.fs.has(bind.to);
    // An empty volume starts with what the image has there.
    if (bind.volume && here.type === 'd' && !m.fs.list(here).some(name => name !== '.' && name !== '..') && there?.type === 'd') copyTree(box.fs, bind.to, m.fs, bind.from);
    if (here.type === 'd') box.fs.mkdirp(bind.to); else box.fs.mkdirp(bind.to.slice(0, bind.to.lastIndexOf('/')) || '/');
  }
}
// Gives it its address and its first process. Throws when it cannot start.
function launch(m: Machine, c: Container) {
  const box = machineOf(m, c)!, n = net(box), d = docker(m), inUse = new Set(d.containers.filter(other => other.state === 'running').map(other => other.ip));
  for (const { host, proto, container } of c.ports) {
    if (!listening(m).some(one => one.port === host && one.proto === proto)) continue;
    const taken = d.containers.some(other => other.state === 'running' && other.ports.some(one => one.host === host && one.proto === proto)), where = `failed to set up container networking: driver failed programming external connectivity on endpoint ${c.name} (${hashOf(`${c.id} endpoint`)}): `;
    throw daemonSays(taken ? `${where}Bind for 0.0.0.0:${host} failed: port is already allocated` : `${where}failed to bind host port 0.0.0.0:${host}/${proto}: address already in use`.replace(`/${proto}:`, `:172.17.0.2:${container}/${proto}:`), 125);
  }
  let last = 2;
  while (inUse.has(`172.17.0.${last}`)) last++;
  c.ip = c.network === 'bridge' ? `172.17.0.${last}` : undefined;
  n.links = [n.links[0], ...c.ip ? [{ name: 'eth0', mac: `02:42:ac:11:00:${last.toString(16).padStart(2, '0')}`, type: 'ethernet' as const, up: true, addresses: [{ ip: c.ip, prefix: 16 }], mtu: 1500 }] : []];
  n.routes = c.ip ? [{ to: 'default', via: BRIDGE, dev: 'eth0' }, { to: '172.17.0.0/16', dev: 'eth0', proto: 'kernel', src: c.ip }] : [];
  box.put('/etc/hosts', `127.0.0.1\tlocalhost\n::1\tlocalhost ip6-localhost ip6-loopback\n${c.ip ? `${c.ip}\t${c.hostname}\n` : ''}`);
  box.put('/etc/resolv.conf', '# Generated by Docker Engine.\nnameserver 192.168.1.1\n');
  const words = [...c.entry, ...c.cmd], unit = serves(c) ? services(box).units[0] : undefined, args = unit?.exec ?? words.join(' '), { uid } = personIn(box, c.user);
  const shim = m.spawn({ args: `/usr/bin/containerd-shim-runc-v2 -namespace moby -id ${c.id} -address /run/containerd/containerd.sock`, comm: 'containerd-shim', stat: 'Sl', rss: 14200, vsz: 1238000 });
  c.pid = m.spawn({ args, ppid: shim.pid, uid, stat: 'Ss', tty: c.tty ? 'pts/0' : '?' }).pid;
  box.procs.clear();
  box.spawn({ pid: 1, ppid: 0, args, uid, stat: 'Ss', tty: c.tty ? 'pts/0' : '?' });
  delete boxed(box)!.oom;
  c.state = 'running'; c.started = m.now(); c.finished = undefined; c.exit = 0;
  if (unit) { unit.active = 'active'; unit.sub = 'running'; unit.pid = 1; unit.since = m.now(); if (unit.comm !== 'mariadbd') for (let i = 0; i < 2; i++) { const more = { args: unit.comm === 'nginx' ? 'nginx: worker process' : 'httpd -DFOREGROUND', uid: box.user(unit.user ?? 'root')?.uid ?? 0 }; box.spawn({ ...more, ppid: 1 }); m.spawn({ ...more, ppid: c.pid }); } }
  for (const { host, container, proto, ip } of c.ports) { const proxy = m.spawn({ args: `/usr/bin/docker-proxy -proto ${proto} -host-ip ${ip} -host-port ${host} -container-ip ${c.ip} -container-port ${container} -use-listen-fd`, comm: 'docker-proxy', stat: 'Sl', ppid: findUnit(m, 'docker.service')?.pid ?? 1 }); listeners(m).push({ proto, port: host, addr: ip, pid: proxy.pid, comm: 'docker-proxy', inbox: '', done: false, via: { machine: box.hostname, host: '127.0.0.1', port: container } }); }
  shareIn(m, c);
  plugged(m);
}
const plugged = (m: Machine) => { const link = net(m).links.find(one => one.name === 'docker0'); if (link) link.carrier = docker(m).containers.some(c => c.state === 'running' && c.ip !== undefined); };
const serves = (c: Container) => { const from = imageOf(c); return from.port !== undefined && c.cmd.join(' ') === from.cmd.join(' ') && c.entry.join(' ') === (from.entry ?? []).join(' '); };
function halt(m: Machine, c: Container, exit: number, at = m.now()) {
  const box = machineOf(m, c);
  if (c.state === 'running') shareOut(m, c);
  if (c.pid !== undefined) { const p = m.procs.get(c.pid); if (p) { for (const [pid, other] of m.procs) if (other.ppid === c.pid) m.procs.delete(pid); m.procs.delete(c.pid); m.procs.delete(p.ppid); } }
  const list = listeners(m);
  for (let i = list.length - 1; i >= 0; i--) if (list[i].comm === 'docker-proxy' && list[i].via?.machine === box?.hostname) { m.procs.delete(list[i].pid); list.splice(i, 1); }
  if (box) { for (const p of [...box.procs.values()]) p.signal?.(9, true); box.procs.clear(); for (const unit of services(box).units) { unit.active = 'inactive'; unit.sub = 'dead'; } net(box).links.forEach(link => { if (link.name !== 'lo') link.up = false; }); }
  Object.assign(c, { state: 'exited', exit, finished: at, pid: undefined, until: undefined });
  plugged(m);
  if (c.rm) discard(m, c);
}
function discard(m: Machine, c: Container) {
  const d = docker(m), box = machineOf(m, c);
  d.containers = d.containers.filter(other => other !== c);
  if (box) m.world.machines = m.world.machines.filter(other => other !== box);
}

// What a server that is the first process does on a signal: the status it ends with, or null when it goes on.
function ends(m: Machine, c: Container, signal: number): number | null {
  const box = machineOf(m, c), unit = box && services(box).units[0];
  // A Go program that does not ask for signals.
  if (unit?.name === 'app.service') return [1, 2, 3, 15].includes(signal) ? 2 : null;
  return ({ nginx: [2, 3, 15], httpd: [2, 15, 28] }[unit?.comm ?? ''] ?? [3, 15]).includes(signal) ? 0 : null;
}
// A signal other than KILL to its first process. One that has no use for it does not notice, as the kernel keeps it from that.
function reach(m: Machine, c: Container, signal: number) {
  if (!serves(c)) { machineOf(m, c)?.procs.get(1)?.signal?.(signal); return; }
  const exit = ends(m, c, signal);
  if (exit !== null) finish(m, c, exit);
}
FIRST.kill = (m, p, signal) => {
  if (m.parts.has('container')) {
    if (p.pid !== 1) return false;
    const { id } = boxed(m)!;
    // From inside, not even KILL and STOP.
    if (![9, 18, 19].includes(signal)) for (const host of m.world.machines) { const c = (host.parts.get('docker') as Docker | undefined)?.containers.find(one => one.id === id && one.state === 'running'); if (c) reach(host, c, signal); }
    return true;
  }
  const c = (m.parts.get('docker') as Docker | undefined)?.containers.find(one => one.state === 'running' && one.pid === p.pid);
  if (!c || [9, 18, 19].includes(signal) || p.stat[0] === 'T') return false;
  reach(m, c, signal);
  return true;
};
// How much of a processor it takes, in percent.
const load = (m: Machine, c: Container) => Math.min((c.cpus ?? CPU.count) * 100, [...machineOf(m, c)?.procs.values() ?? []].reduce((sum, p) => sum + p.cpu, 0));
BEFORE_RUN.push(m => { for (const c of (m.parts.get('docker') as Docker | undefined)?.containers ?? []) { const p = c.state === 'running' ? m.procs.get(c.pid!) : undefined; if (p) { p.cpu = load(m, c); if (p.cpu) p.stat = p.stat.replace(/^S/, 'R'); else p.stat = p.stat.replace(/^R/, 'S'); } } });

// What a server image writes as it starts, and what makes it give up.
const PREPARES = ['/docker-entrypoint.d/ is not empty, will attempt to perform configuration', 'Looking for shell scripts in /docker-entrypoint.d/', 'Launching /docker-entrypoint.d/20-envsubst-on-templates.sh', 'Launching /docker-entrypoint.d/30-tune-worker-processes.sh', 'Configuration complete; ready for start up'].map(text => `/docker-entrypoint.sh: ${text}`).join('\n');
// Whether something is laid over a place in the container that who runs there may write to.
const laid = (m: Machine, c: Container, path: string) => c.binds.some(bind => { const node = m.fs.has(bind.from), { uid } = person(machineOf(m, c)!, c.user) as User; return path.startsWith(`${bind.to.replace(/^\/var\/run/, '/run').replace(/\/$/, '')}/`) && !!node && !!(node.uid === uid ? node.mode & 0o200 : node.mode & 0o002); });
function greeting(m: Machine, c: Container): number | null {
  const { name } = imageOf(c), at = m.now(), day = stampOf(at), lesser = !/^(root|0)?(:|$)/.test(c.user);
  if (name === 'nginx') {
    const note = (text: string) => `${day.slice(0, 10).replace(/-/g, '/')} ${day.slice(11, 19)} [notice] 1#1: ${text}`;
    write(c, at, PREPARES);
    // Anyone but root may not write to the places of its image that it needs.
    const barred = lesser ? ['/var/cache/nginx/client_temp', '/run/nginx.pid'].find(path => !laid(m, c, path)) : undefined;
    if (barred) { const why = `${barred.endsWith('pid') ? 'open()' : 'mkdir()'} "${barred}" failed (13: Permission denied)`; write(c, at, `${note('').replace('[notice]', '[emerg]')}${why}\nnginx: [emerg] ${why}`, true); return 1; }
    write(c, at, ['using the "epoll" event method', 'nginx/1.29.4', 'start worker processes'].map(note).join('\n'), true);
  } else if (name === 'httpd' && lesser && !laid(m, c, '/usr/local/apache2/logs/httpd.pid')) { write(c, at, '(13)Permission denied: AH00099: could not create /usr/local/apache2/logs/httpd.pid.aBcDeF\nAH00100: httpd could not log pid to file /usr/local/apache2/logs/httpd.pid', true); return 1; } else if (name === 'httpd') write(c, at, `AH00558: httpd: Could not reliably determine the server's fully qualified domain name, using ${c.ip ?? '127.0.0.1'}. Set the 'ServerName' directive globally to suppress this message\n[${new Date(at).toUTCString().replace(/^(\w+), (\d+) (\w+) (\d+) ([\d:]+).*/, '$1 $3 $2 $5.120483 $4')}] [mpm_event:notice] [pid 1:tid 1] AH00489: Apache/2.4.66 (Unix) configured -- resuming normal operations`, true);
  else if (name === 'mariadb') {
    const note = (kind: string, text: string) => `${day.slice(0, 10)} ${day.slice(11, 19)}+00:00 [${kind}] [Entrypoint]: ${text}`;
    write(c, at, note('Note', 'Entrypoint script for MariaDB Server 1:11.8.5+maria~ubu2404 started.'));
    if (!c.env.some(one => /^(MARIADB|MYSQL)_(ROOT_PASSWORD(_HASH)?|ALLOW_EMPTY_(ROOT_)?PASSWORD|RANDOM_ROOT_PASSWORD)=./.test(one))) { write(c, at, `${note('ERROR', 'Database is uninitialized and password option is not specified')}\n\tYou need to specify one of MARIADB_ROOT_PASSWORD, MARIADB_ROOT_PASSWORD_HASH, MARIADB_ALLOW_EMPTY_ROOT_PASSWORD and MARIADB_RANDOM_ROOT_PASSWORD`, true); return 1; }
    write(c, at, `${note('Note', 'Database files initialized')}\n${note('Note', 'MariaDB init process done. Ready for start up.')}`);
    write(c, at, `${day.slice(0, 10)} ${day.slice(11, 19)} 0 [Note] mariadbd: ready for connections.`, true);
  }
  return null;
}
const HELLO = `
Hello from Docker!  (practice version)
This text comes from a program inside a container.

What happened:
 1. The docker client asked the docker daemon to run the image "hello-world".
 2. The daemon fetched the image, because it was not on this computer yet.
 3. The daemon made a container from it and ran its one program.
 4. The program wrote this text, and the daemon passed it on to you.

Next, try a whole Ubuntu in a container:
 $ docker run -it ubuntu bash

`;

// Running something in a container
interface Way { words: string[]; user: string; dir: string; env: string[]; tty: boolean; stdin: boolean; first: boolean }
const PATH = '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin';
function environment(box: Machine, c: Container, way: Way): Record<string, string> {
  const env: Record<string, string> = { PATH, HOSTNAME: c.hostname, ...(way.tty && { TERM: 'xterm' }) };
  for (const one of [...imageOf(c).env ?? [], ...c.env, ...way.env]) { const at = one.indexOf('='); if (at > 0) env[one.slice(0, at)] = one.slice(at + 1); }
  return { ...env, HOME: personIn(box, way.user).home };
}
function check(box: Machine, way: Way, sh: Shell): string | null {
  const word = way.words[0], found = sh.find(word);
  if (typeof found !== 'string') return null;
  const node = word.includes('/') ? box.fs.has(word, ROOT, way.dir) : null;
  return `unable to start container process: ${way.first ? 'error during container init: ' : ''}exec: "${word}": ${word.includes('/') ? node ? 'permission denied' : `stat ${word}: no such file or directory` : 'executable file not found in $PATH'}`;
}
function shellIn(ctx: Ctx, box: Machine, c: Container, way: Way): Shell {
  const user = personIn(box, way.user), sh = seated(new Shell(box, ctx.sh.host, user), user);
  sh.vars = new Map();
  for (const [name, text] of Object.entries(environment(box, c, way))) sh.set(name, text, true);
  sh.cwd = way.dir; sh.set('PWD', way.dir, true); sh.set('IFS', ' \t\n'); sh.set('PS2', '> '); sh.set('PS4', '+ ');
  return sh;
}
// In the foreground, on this terminal: returns its exit status.
async function attach(ctx: Ctx, c: Container, way: Way): Promise<number> {
  const { m } = ctx, box = machineOf(m, c)!, sh = shellIn(ctx, box, c, way), word = way.words[0].split('/').pop()!, isShell = /^(ba|da|a|)sh$/.test(word) && way.words.length === 1;
  const terminal: Output = { write: text => { ctx.sh.host.write(text); if (way.first) keep(text); }, tty: true };
  let rest = '';
  const keep = (text: string) => { const lines = (rest + text).split('\n'); rest = lines.pop()!; for (const line of lines) c.log.push({ at: m.now(), text: line }); };
  // With -t both outputs are the terminal the container was given; docker sends what came there on to its own output, lines ending as a terminal's.
  const own = ctx.io.get(1) as Output | undefined, given: Output = own && !own.tty ? { write: text => { own.write(text.replace(/\n/g, '\r\n')); if (way.first) keep(text); }, tty: true } : terminal;
  const pipe = (fd: number): Output => way.tty ? given : { write: text => { (ctx.io.get(fd) as Output | undefined)?.write(text); if (way.first) keep(text); }, tty: false };
  const open = async () => { let turns = () => 1; const shell = await openShell(box, word === 'bash' ? ctx.sh.host : plainer(ctx.sh.host, c.key === imageFor('alpine', 'latest')!.id ? 'ash' : 'sh', () => turns()), personIn(box, way.user)); turns = () => shell.history.length; return seated(shell, personIn(box, way.user)); };
  let status = 0;
  try {
    if (way.first && isShell && way.tty && way.stdin) {
      // The shell is the container's first process.
      box.procs.delete(1);
      const shell = await open();
      status = await converse(ctx, box, c, way, shell, word, 1);
    } else if (isShell && way.tty && way.stdin) {
      const shell = await open();
      status = await converse(ctx, box, c, way, shell, word, shell.pid);
    } else {
      sh.base = ctx.sh.root(); if (ctx.sh.job) sh.job = ctx.sh.job;
      const main = way.first ? box.procs.get(1)! : box.spawn({ args: way.words.join(' '), ppid: 0, uid: sh.cred.uid, tty: way.tty ? 'pts/0' : '?' });
      sh.pid = main.pid; sh.adopt(main, ctx.sh.life); sh.only = main; sh.tty = way.tty ? 'pts/0' : '?';
      sh.io = new Map<number, Output | Input>([[0, way.stdin ? ctx.in : new Input()], [1, pipe(1)], [2, pipe(2)]]);
      try { status = await sh.isolated(() => sh.invoke(way.words, { functions: false, builtin: false })); } finally { if (way.first) sh.life.end(); else box.procs.delete(main.pid); }
    }
  } catch (error) {
    // What ended was in the container, not this.
    if (error instanceof ExitShell) status = error.status; else if (error instanceof Killed && error.life?.m === box && ![2, 3, 20].includes(error.signal)) status = 128 + error.signal; else if (error instanceof Killed) { if (way.first && c.state === 'running') finish(m, c, 128 + error.signal); throw error; } else throw error;
  }
  if (rest && way.first) c.log.push({ at: m.now(), text: rest });
  return status;
}
// What dash and busybox's shell call themselves in an error.
function plainer(host: Host, name: string, turn: () => number): Host {
  const fix = (text: string) => text.replace(/^bash: (?:line \d+: )?(.*?): (?:command )?not found$/gm, (_, word: string) => name === 'sh' ? `sh: ${turn()}: ${word}: not found` : `/bin/sh: ${word}: not found`);
  return { write: text => host.write(fix(text)), ask: (prompt, options) => host.ask(prompt, options), screen: app => host.screen(app), clear: () => host.clear(), columns: host.columns, instant: host.instant, press: within => host.press?.(within) ?? null, before: host.before && ((line, shell) => host.before!(line, shell)), after: host.after && ((line, shell) => host.after!(line, shell)) };
}
async function converse(ctx: Ctx, box: Machine, c: Container, way: Way, shell: Shell, word: string, pid: number): Promise<number> {
  box.procs.delete(shell.pid);
  shell.pid = pid;
  shell.process = box.spawn({ pid, ppid: 0, args: way.words.join(' '), comm: word, uid: shell.cred.uid, tty: 'pts/0', stat: 'Ss' });
  shell.adopt(shell.process, null);
  shell.origin = ctx.sh; shell.cwd = way.dir; shell.set('PWD', way.dir, true);
  for (const name of ['USER', 'LOGNAME', 'SHELL', 'LANG']) shell.vars.delete(name);
  for (const [name, text] of Object.entries(environment(box, c, way))) shell.set(name, text, true);
  if (word !== 'bash') { shell.set('PS1', c.key === imageFor('alpine', 'latest')!.id ? '\\w \\$ ' : '\\$ '); shell.name = word; shell.aliases.clear(); }
  try { return await shell.interact(ctx.sh); } finally { shell.life.end(); box.procs.delete(pid); }
}
const finish = (m: Machine, c: Container, exit: number) => { if (docker(m).containers.includes(c) && c.state === 'running') halt(m, c, exit); };
// Behind, with its output kept for `docker logs`.
function behind(m: Machine, c: Container, way: Way) {
  const box = machineOf(m, c)!, user = personIn(box, way.user), { pid } = c, main = box.procs.get(1)!, sleep = /^sleep$/.test(way.words[0]) ? way.words[1] : way.words.join(' ') === 'tail -f /dev/null' ? 'infinity' : null;
  // Only waiting: remembered as a time, so that nothing has to run.
  if (sleep !== null && /^(infinity|\d+[smhd]?)$/.test(sleep ?? '')) { c.until = sleep === 'infinity' ? undefined : m.now() + parseInt(sleep, 10) * ({ m: 60, h: 3600, d: 86400 }[sleep.slice(-1)] ?? 1) * 1000; return; }
  // A shell with nobody to talk to ends at once, but waits when it has a terminal of its own.
  if (/^(.*\/)?(ba|da|a|)sh$/.test(way.words[0]) && way.words.length === 1) { if (!way.tty && !way.stdin) halt(m, c, 0); return; }
  const { sh, flush } = silentShell(box, user, environment(box, c, way), (text, err) => c.log.push({ at: m.now(), text, ...(err && { err }) }));
  seated(sh, user).cwd = way.dir;
  void runAs(sh, main, way.words).then(({ status }) => { flush(); if (c.pid === pid) finish(m, c, status); });
}

// Options, as the docker command takes them: "-it", "-p 80:80", "-p80:80", "--name=web". Those after the first plain word belong to it.
type Flags = Record<string, 'on' | 'value' | 'none'>;
interface Given { on: Set<string>; get(key: string): string | undefined; all(key: string): string[]; rest: string[] }
function parse(name: string, args: string[], usage: string, flags: Flags, long: Record<string, string> = {}, first = false): Given {
  const list: [string, string][] = [], rest: string[] = [], line = `\n\nUsage:  docker ${name}${usage ? ` ${usage}` : ''}\n\nRun 'docker ${name} --help' for more information`;
  const none = (flag: string) => { throw new Fault(`docker ${name}: ${flag}: このオプションは練習用の環境では使えません`, 2); };
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') { rest.push(...args.slice(i + 1)); break; }
    if (!arg.startsWith('-') || arg === '-') { if (first) { rest.push(...args.slice(i)); break; } rest.push(arg); continue; }
    if (arg.startsWith('--')) {
      const [word, value] = [arg.slice(2).replace(/=.*/s, ''), arg.includes('=') ? arg.slice(arg.indexOf('=') + 1) : undefined], key = long[word] ?? word, kind = flags[key];
      if (word === 'help') throw new Fault('help', 0);
      if (!kind) throw new Fault(`unknown flag: --${word}${line}`, 125);
      if (kind === 'none') none(`--${word}`);
      if (kind === 'on') { if (value !== 'false') list.push([key, '']); continue; }
      const given = value ?? args[++i];
      if (given === undefined) throw new Fault(`flag needs an argument: --${word}${line}`, 125);
      list.push([key, given]); continue;
    }
    for (let k = 1; k < arg.length; k++) {
      const key = arg[k], kind = flags[key];
      if (!kind) throw new Fault(`unknown shorthand flag: '${key}' in ${arg}${line}`, 125);
      if (kind === 'none') none(`-${key}`);
      if (kind === 'on') { list.push([key, '']); continue; }
      const given = arg.slice(k + 1).replace(/^=/, '') || args[++i];
      if (given === undefined) throw new Fault(`flag needs an argument: '${key}' in ${arg}${line}`, 125);
      list.push([key, given]); break;
    }
  }
  return { on: new Set(list.map(([key]) => key)), get: key => list.findLast(([k]) => k === key)?.[1], all: key => list.filter(([k]) => k === key).map(([, value]) => value), rest };
}
const need = (name: string, usage: string, rest: string[], least: number, most = Infinity) => {
  if (rest.length >= least && rest.length <= most) return;
  const fixed = least === most, words = most === 0 ? 'accepts no arguments' : `requires ${fixed ? '' : 'at least '}${least} argument${least === 1 ? '' : 's'}`;
  throw new Fault(`docker: 'docker ${name}' ${words}\n\nUsage:  docker ${name} ${usage}\n\n${fixed ? 'Run' : 'See'} 'docker ${name} --help' for more information`);
};

// Tables, times
function table(rows: string[][], least = 10): string { const widths = rows[0].map((_, i) => Math.max(least, ...rows.map(row => row[i].length + 3))); return rows.map(row => `${row.map((cell, i) => i === row.length - 1 ? cell : cell.padEnd(widths[i])).join('')}\n`).join(''); }
function ago(ms: number): string {
  const s = Math.floor(ms / 1000), m = Math.floor(s / 60), h = Math.round(s / 3600);
  return s < 1 ? 'Less than a second' : s === 1 ? '1 second' : s < 60 ? `${s} seconds` : m === 1 ? 'About a minute' : m < 60 ? `${m} minutes` : h === 1 ? 'About an hour' : h < 48 ? `${h} hours` : h < 336 ? `${Math.floor(h / 24)} days` : h < 1440 ? `${Math.floor(h / 168)} weeks` : `${Math.floor(h / 720)} months`;
}
const statusOf = (m: Machine, c: Container) => c.state === 'created' ? 'Created' : c.state === 'exited' ? `Exited (${c.exit}) ${ago(m.now() - c.finished!)} ago` : `Up ${ago(m.now() - c.started!)}${c.state === 'paused' ? ' (Paused)' : ''}`;
const portsOf = (c: Container) => c.state !== 'running' ? '' : [...c.ports.map(({ ip, host, container, proto }) => `${ip}:${host}->${container}/${proto}${ip === '0.0.0.0' ? `, [::]:${host}->${container}/${proto}` : ''}`), ...c.exposed.filter(port => !c.ports.some(one => one.container === port)).map(port => `${port}/tcp`)].join(', ');
const commandOf = (c: Container, whole = false) => { const text = [...c.entry, ...c.cmd].map(word => /[\s'"$;|&<>()*]/.test(word) ? `'${word.replace(/'/g, `'"'"'`)}'` : word).join(' '); return `"${whole || text.length <= 20 ? text : `${text.slice(0, 19)}…`}"`; };

// {{.Names}}, {{json .State}}, {{range .X}}...{{end}}
type Value = string | number | boolean | null | Value[] | { [key: string]: Value };
function template(text: string, data: Value, top = true): string {
  const at = (path: string, from: Value): Value => path === '.' ? from : path.split('.').slice(1).reduce<Value>((v, key, i) => { if (v !== null && typeof v === 'object' && !Array.isArray(v) && key in v) return v[key]; throw new Fault(top ? `\ntemplate parsing error: template: :1:${text.indexOf('{{') + 3 + (i ? 5 : 0)}: executing "" at <${path}>: map has no entry for key "${key}"` : ''); }, from);
  const show = (v: Value): string => v === null ? '<no value>' : typeof v === 'object' ? Array.isArray(v) ? `[${v.map(show).join(' ')}]` : `map[${Object.entries(v).map(([key, one]) => `${key}:${show(one)}`).join(' ')}]` : String(v);
  return text.replace(/\{\{range (\.[\w.]*)\}\}([\s\S]*?)\{\{end\}\}/g, (_, path: string, body: string) => Object.values(at(path, data) as Record<string, Value>).map(one => template(body, one, false)).join(''))
    .replace(/\{\{\s*(json\s+)?(\.[\w.]*)\s*\}\}/g, (_, json: string | undefined, path: string) => json ? JSON.stringify(at(path, data)) : show(at(path, data))).replace(/\\n/g, '\n').replace(/\\t/g, '\t');
}
function details(m: Machine, c: Container): Value {
  const running = c.state === 'running', [path, ...args] = [...c.entry, ...c.cmd], ports = Object.fromEntries([...new Set([...c.exposed, ...c.ports.map(one => one.container)])].map(port => [`${port}/tcp`, running ? c.ports.filter(one => one.container === port).flatMap(one => [{ HostIp: one.ip, HostPort: String(one.host) }, ...one.ip === '0.0.0.0' ? [{ HostIp: '::', HostPort: String(one.host) }] : []]) : null]).map(([key, list]) => [key, Array.isArray(list) && !list.length ? null : list])) as Value;
  const here = { Gateway: running && c.ip ? BRIDGE : '', IPAddress: running ? c.ip ?? '' : '', MacAddress: running && c.ip ? `02:42:ac:11:00:${Number(c.ip.split('.')[3]).toString(16).padStart(2, '0')}` : '', IPPrefixLen: running && c.ip ? 16 : 0 };
  return {
    Id: c.id, Created: stampOf(c.created), Path: path, Args: args,
    State: { Status: c.state, Running: running, Paused: false, Restarting: false, OOMKilled: boxed(machineOf(m, c))?.oom ?? false, Dead: false, Pid: c.pid ?? 0, ExitCode: c.exit, Error: '', StartedAt: c.started ? stampOf(c.started) : '0001-01-01T00:00:00Z', FinishedAt: c.finished ? stampOf(c.finished) : '0001-01-01T00:00:00Z' },
    Image: `sha256:${c.key}`, Name: `/${c.name}`, RestartCount: 0, Driver: 'overlayfs', Platform: 'linux',
    HostConfig: { Binds: c.binds.length ? c.binds.map(bind => `${bind.volume ?? bind.from}:${bind.to}${bind.ro ? ':ro' : ''}`) : null, NetworkMode: c.network, PortBindings: Object.fromEntries(c.ports.map(one => [`${one.container}/${one.proto}`, [{ HostIp: one.ip === '0.0.0.0' ? '' : one.ip, HostPort: String(one.host) }]])), RestartPolicy: { Name: c.restart, MaximumRetryCount: 0 }, AutoRemove: c.rm, NanoCpus: Math.round((c.cpus ?? 0) * 1e9), Memory: c.memory ?? 0, MemorySwap: (c.memory ?? 0) * 2 },
    Mounts: c.binds.map(bind => ({ Type: bind.volume ? 'volume' : 'bind', ...(bind.volume && { Name: bind.volume }), Source: bind.from, Destination: bind.to, Mode: bind.ro ? 'ro' : '', RW: !bind.ro })),
    Config: { Hostname: c.hostname, User: c.user === 'root' ? '' : c.user, Tty: c.tty, OpenStdin: c.open, Env: [...c.env, `PATH=${PATH}`, ...imageOf(c).env ?? []], Cmd: c.cmd, Image: c.image, WorkingDir: c.dir === '/' ? '' : c.dir, Entrypoint: c.entry.length ? c.entry : null },
    NetworkSettings: { Ports: ports, Networks: { [c.network]: here } },
  };
}
const imageDetails = (m: Machine, held: { name: string; tag: string; id: string }): Value => { const from = imageById(m, held.id), { built } = from; return { Id: `sha256:${from.digest}`, RepoTags: docker(m).images.filter(one => one.id === held.id && one.tag !== '<none>').map(one => `${one.name}:${one.tag}`), RepoDigests: [`${built ? held.name : from.name}@sha256:${from.digest}`], Created: stampOf(m.now() - ageOf(m, from)), Architecture: 'amd64', Os: 'linux', Size: Math.round(from.packed * 1e6), Config: { Env: [`PATH=${PATH}`, ...from.env ?? []], Cmd: from.cmd, Entrypoint: built ? built.entry.length ? built.entry : null : from.entry ?? null, ...(built ? { ...(built.ports.length && { ExposedPorts: Object.fromEntries(built.ports.map(port => [`${port}/tcp`, {}])) }), User: built.user, WorkingDir: built.dir, Labels: Object.keys(built.labels).length ? built.labels : null } : from.port && { ExposedPorts: { [`${from.port}/tcp`]: {} } }) }, RootFS: { Type: 'layers', Layers: from.layers.map(layer => `sha256:${hashOf(layer)}`) } }; };

const RUN: Flags = { d: 'on', i: 'on', t: 'on', rm: 'on', P: 'on', name: 'value', p: 'value', v: 'value', e: 'value', w: 'value', u: 'value', h: 'value', restart: 'value', network: 'value', entrypoint: 'value', 'env-file': 'value', pull: 'value', platform: 'value', l: 'value', m: 'value', cpus: 'value', init: 'none', 'memory-swap': 'none', 'memory-reservation': 'none', 'memory-swappiness': 'none', 'cpu-shares': 'none', c: 'none', 'cpu-period': 'none', 'cpu-quota': 'none', 'cpuset-cpus': 'none', 'cpuset-mems': 'none', 'pids-limit': 'none', 'oom-kill-disable': 'none', 'oom-score-adj': 'none', mount: 'none', privileged: 'none', 'cap-add': 'none', 'cap-drop': 'none', link: 'none', 'add-host': 'none', dns: 'none', tmpfs: 'none', 'read-only': 'none', 'health-cmd': 'none', gpus: 'none', device: 'none', a: 'none', q: 'none', ip: 'none', expose: 'none', 'stop-timeout': 'none', 'stop-signal': 'none', 'log-driver': 'none', 'log-opt': 'none', ulimit: 'none', 'shm-size': 'none', cidfile: 'none', 'volumes-from': 'none', sysctl: 'none', pid: 'none', ipc: 'none', userns: 'none', runtime: 'none', 'security-opt': 'none', 'net-alias': 'none', 'network-alias': 'none', 'detach-keys': 'none', 'sig-proxy': 'none' };
const RUN_LONG = { detach: 'd', interactive: 'i', tty: 't', 'publish-all': 'P', publish: 'p', volume: 'v', env: 'e', workdir: 'w', user: 'u', hostname: 'h', net: 'network', label: 'l', memory: 'm', attach: 'a', quiet: 'q' };
// "64m", "1.5g", "1000000": bytes.
function bytesOf(text: string): number | null { const hit = /^(\d+(?:\.\d+)?) ?(?:([kmgt])i?)?b?$/i.exec(text); return hit && Math.floor(Number(hit[1]) * 1024 ** (hit[2] ? 'kmgt'.indexOf(hit[2].toLowerCase()) + 1 : 0)); }
const binary = (n: number) => { let i = 0; for (; n >= 1024 && i < 3; i++) n /= 1024; return `${Number(n.toPrecision(4))}${['B', 'KiB', 'MiB', 'GiB'][i]}`; };
async function run(ctx: Ctx, args: string[], start: boolean): Promise<number> {
  const { m, sh } = ctx, name = start ? 'run' : 'create', d0 = parse(name, args, '[OPTIONS] IMAGE [COMMAND] [ARG...]', RUN, RUN_LONG, true), { on, get, all, rest } = d0;
  need(name, '[OPTIONS] IMAGE [COMMAND] [ARG...]', rest, 1);
  const refuse = (message: string, status = 125) => { ctx.err(`docker: ${message}\n\nRun 'docker ${name} --help' for more information\n`); return status; };
  const memory = bytesOf(get('m') ?? '0'), cpus = Number(get('cpus') ?? 0);
  const wrong = (flag: string, why: string) => { ctx.err(`invalid argument ${flag} flag: ${why}\n\nUsage:  docker ${name} [OPTIONS] IMAGE [COMMAND] [ARG...]\n\nRun 'docker ${name} --help' for more information\n`); return 125; };
  if (memory === null) return wrong(`"${get('m')}" for "-m, --memory"`, `invalid size: '${get('m')}'`);
  if (!/^\d*\.?\d*$/.test(get('cpus') ?? '0') || Number.isNaN(cpus) || get('cpus') === '') return wrong(`"${get('cpus')}" for "--cpus"`, `failed to parse ${get('cpus')} as a rational number`);
  let d: Docker;
  try { d = await daemon(ctx); } catch (error) { if (!(error instanceof Fault)) throw error; return refuse(error.message, /permission/.test(error.message) ? 126 : 125); }
  const [word, ...words] = rest;
  if (/[A-Z]/.test(refOf(word).name)) return refuse(`invalid reference format: repository name (library/${refOf(word).name}) must be lowercase`);
  const ports: Publish[] = [];
  for (const text of all('p')) {
    const [body, proto = 'tcp'] = text.split('/'), parts = body.split(':'), container = parts.pop()!, host = parts.pop(), ip = parts.join(':') || '0.0.0.0';
    if (!/^\d+$/.test(container) || Number(container) > 65535) return refuse(`invalid containerPort: ${container}`);
    if (host && (!/^\d+$/.test(host) || Number(host) > 65535)) return refuse(`invalid hostPort: ${host}`);
    ports.push({ host: host ? Number(host) : 32768 + d.made + ports.length, container: Number(container), proto: proto === 'udp' ? 'udp' : 'tcp', ip });
  }
  const given = get('name');
  if (given !== undefined && !/^[a-zA-Z0-9][a-zA-Z0-9_.-]+$/.test(given)) return refuse(`Error response from daemon: invalid container name (${given}): only [a-zA-Z0-9][a-zA-Z0-9_.-] are allowed`);
  const binds: Bind[] = [];
  for (const text of all('v')) {
    const [a, b, mode = ''] = text.split(':'), to = b ?? a, volume = b === undefined ? hashOf(`${m.now()} ${text} ${d.made}`) : /^[./~]/.test(a) ? undefined : a;
    if (b === undefined && !a.startsWith('/')) return refuse(`Error response from daemon: invalid volume specification: '${text}': invalid mount config for type "volume": invalid mount path: '${a}' mount path must be absolute`);
    if (!to.startsWith('/')) return refuse(`Error response from daemon: invalid volume specification: '${text}': invalid mount config for type "volume": invalid mount path: '${to}' mount path must be absolute`);
    if (volume && !d.volumes.some(one => one.name === volume)) { d.volumes.push({ name: volume, at: m.now() }); m.fs.mkdirp(`/var/lib/docker/volumes/${volume}/_data`); }
    binds.push({ from: volume ? `/var/lib/docker/volumes/${volume}/_data` : normalize(a, sh.cwd), to: to.replace(/(.)\/$/, '$1'), ro: mode.split(',').includes('ro'), ...(volume && { volume }) });
  }
  const network = get('network') ?? 'bridge';
  if (!['bridge', 'none'].includes(network)) { if (network === 'host') { ctx.err('docker run: --network host: このオプションは練習用の環境では使えません\n'); return 2; } return refuse(`Error response from daemon: failed to set up container networking: network ${network} not found`); }
  let held = heldFor(m, word);
  if (!held) {
    const image = wordOf(refOf(word));
    ctx.err(`Unable to find image '${image}' locally\n`);
    if (get('pull') === 'never') return refuse(`Error response from daemon: No such image: ${image}`);
    try { await pull(ctx, word, text => ctx.err(text), { tell: false }); } catch (error) { if (!(error instanceof Fault)) throw error; return refuse(error.message); }
    held = heldFor(m, word)!;
  }
  if (memory && memory < 6 * 1024 ** 2) return refuse('Error response from daemon: Minimum memory limit allowed is 6MB');
  if (cpus && (cpus < 0.01 || cpus > CPU.count)) return refuse(`Error response from daemon: range of CPUs is from 0.01 to ${CPU.count}.00, as there are only ${CPU.count} CPUs available`);
  if (memory && memory < 256 * 1024 ** 2 && imageById(m, held.id).name === 'mariadb') { ctx.err('docker run: mariadb に 256m より小さい --memory を付けることは、練習用の環境ではできません（足りないときの動きを再現していません）\n'); return 2; }
  const taken = given && d.containers.find(c => c.name === given);
  if (taken) return refuse(`Error response from daemon: Conflict. The container name "/${given}" is already in use by container "${taken.id}". You have to remove (or rename) that container to be able to reuse that name.`);
  const from = imageById(m, held.id), { built } = from, open = built?.ports ?? (from.port ? [from.port] : []), id = hashOf(`container ${m.now()} ${d.made++} ${Math.floor(m.world.random() * 1e9)}`), entry = get('entrypoint');
  if (on.has('P') && !ports.length) open.forEach((container, i) => ports.push({ host: 32768 + d.made + i, container, proto: 'tcp', ip: '0.0.0.0' }));
  const env = all('e').flatMap(one => one.includes('=') ? [one] : sh.env(one) !== undefined ? [`${one}=${sh.env(one)}`] : []);
  for (const file of all('env-file')) { let text = ''; try { text = m.fs.read(file, sh.cred, sh.cwd); } catch (error) { if (!(error instanceof FsError)) throw error; return refuse(`open ${file}: ${error.message.toLowerCase()}`); } env.unshift(...text.split('\n').filter(line => line && !line.startsWith('#'))); }
  const c: Container = {
    id, name: given ?? nameFor(m), image: word, key: held.id, cmd: words.length ? words : entry !== undefined ? [] : [...from.cmd], entry: entry !== undefined ? entry ? [entry] : [] : [...from.entry ?? []], created: m.now(), state: 'created', exit: 0, ports, exposed: open, env, binds, ...(built && { built }), ...(memory && { memory }), ...(cpus && { cpus }),
    rm: on.has('rm'), tty: on.has('t'), open: on.has('i'), user: get('u') || built?.user || 'root', dir: get('w') ?? built?.dir ?? '/', hostname: get('h') ?? short(id), restart: get('restart') ?? 'no', network, log: [],
  };
  create(m, c);
  if (from.make) {
    const box = machineOf(m, c)!, who = person(box, c.user);
    if (typeof who === 'string') { discard(m, c); return refuse(`Error response from daemon: ${who}`); }
    c.user = c.user.replace(/^\d+/, digits => box.user(Number(digits))?.name ?? digits);
  }
  if (!start) { ctx.out(`${id}\n`); return 0; }
  if (on.has('i') && on.has('t') && !on.has('d') && !ctx.in.tty) { discard(m, c); ctx.err('the input device is not a TTY\n'); return 1; }
  try { return await begin(ctx, c, !on.has('d')); } catch (error) {
    if (!(error instanceof Fault)) throw error;
    if (on.has('d')) ctx.out(`${id}\n`);
    if (c.rm) discard(m, c);
    return refuse(error.message, error.status);
  }
}
const wayOf = (c: Container): Way => ({ words: [...c.entry, ...c.cmd], user: c.user, dir: c.dir, env: [], tty: c.tty, stdin: c.open, first: true });
// Starts it, and with `watch` stays until it ends.
async function begin(ctx: Ctx, c: Container, watch: boolean): Promise<number> {
  const { m } = ctx, way = wayOf(c), box = machineOf(m, c)!;
  if (!imageOf(c).make) {
    launch(m, c);
    write(c, m.now(), HELLO);
    if (!watch) ctx.out(`${c.id}\n`); else ctx.out(HELLO);
    finish(m, c, 0);
    return 0;
  }
  // The entry point of a server image runs any other command as it is.
  if (!serves(c) && c.entry.length && !imageOf(c).built?.steps.some(one => one.by.startsWith('ENTRYPOINT')) && c.entry.join(' ') === (imageOf(c).entry ?? []).join(' ')) way.words = [...c.cmd];
  // nginx's has its say before nginx itself, whatever that is told to do.
  const says = !serves(c) && imageOf(c).name === 'nginx' && way.words[0] === 'nginx' && c.entry[0] === '/docker-entrypoint.sh';
  const wrong = serves(c) ? null : check(box, way, shellIn(ctx, box, c, way));
  if (wrong) { c.exit = /not found|no such/.test(wrong) ? 127 : 126; throw daemonSays(`failed to create task for container: failed to create shim task: OCI runtime create failed: runc create failed: ${wrong}`, c.exit); }
  launch(m, c);
  await ctx.sh.wait(0.3);
  if (serves(c)) {
    const given = greeting(m, c);
    if (!watch) ctx.out(`${c.id}\n`); else for (const line of c.log) (line.err ? ctx.err : ctx.out)(`${line.text}\n`);
    if (given !== null) { finish(m, c, given); return watch ? given : 0; }
    if (!watch) return 0;
    // It holds the terminal until Ctrl+C.
    if (!ctx.sh.host.instant) try { await ctx.sh.wait(Infinity); } catch (error) { if (!(error instanceof Killed)) throw error; }
    finish(m, c, 0);
    return 0;
  }
  if (says) { write(c, m.now(), PREPARES); if (watch) ctx.out(`${PREPARES}\n`); }
  if (!watch) { ctx.out(`${c.id}\n`); behind(m, c, way); await settle(); await m.world.settle(); return 0; }
  const status = await attach(ctx, c, way);
  finish(m, c, status);
  return status;
}

const pick = async (ctx: Ctx, words: string[], act: (c: Container, word: string) => void | string | Promise<void | string>, tail = ''): Promise<number> => {
  const { m } = ctx, bad: string[] = [];
  for (const word of words) {
    try { ctx.out(`${await act(find(m, word), word) ?? word}\n`); } catch (error) { if (!(error instanceof Fault)) throw error; ctx.err(`${error.message}\n`); bad.push(word); }
  }
  if (bad.length && tail) ctx.err(`${tail}: ${bad.join(', ')}\n`);
  return bad.length ? 1 : 0;
};
// SIGTERM, then ten seconds later SIGKILL: a shell or sleep as the first process does not listen to the first.
async function stop(ctx: Ctx, c: Container, seconds: number) {
  const { m } = ctx, { pid } = c, still = () => c.state === 'running' && c.pid === pid;
  if (c.state !== 'running') return;
  if (serves(c)) { await ctx.sh.wait(0.2); finish(m, c, ends(m, c, 15) ?? 137); return; }
  const listens = machineOf(m, c)?.procs.get(1)?.signal, end = m.now() + seconds * 1000;
  listens?.(15);
  while (still() && m.now() < end) { await ctx.sh.wait(Math.max(0.001, Math.min(listens ? 0.2 : Infinity, (Math.min(end, c.until ?? end) - m.now()) / 1000))); refresh(m); }
  if (still()) finish(m, c, 137);
}

const LIST = 'container ls', LIST_USE = '[OPTIONS]';
const COMMANDS: Record<string, (ctx: Ctx, args: string[], name: string) => Promise<number> | number> = {
  run: (ctx, args) => run(ctx, args, true),
  create: (ctx, args) => run(ctx, args, false),
  async pull(ctx, args, name) {
    const { on, rest } = parse(name, args, '[OPTIONS] NAME[:TAG|@DIGEST]', { q: 'on', a: 'none', platform: 'none' }, { quiet: 'q', 'all-tags': 'a' });
    need(name, '[OPTIONS] NAME[:TAG|@DIGEST]', rest, 1, 1);
    await daemon(ctx);
    await pull(ctx, rest[0], text => ctx.out(text), { quiet: on.has('q') });
    return 0;
  },
  async ps(ctx, args, name) {
    const { on, get, all, rest } = parse(name, args, LIST_USE, { a: 'on', q: 'on', l: 'on', s: 'none', n: 'value', f: 'value', format: 'value', 'no-trunc': 'on' }, { all: 'a', quiet: 'q', latest: 'l', size: 's', last: 'n', filter: 'f' });
    need(name, LIST_USE, rest, 0, 0);
    const { m } = ctx, d = await daemon(ctx), whole = on.has('no-trunc');
    let list = [...d.containers].reverse().filter(c => on.has('a') || on.has('l') || on.has('n') || c.state === 'running' || all('f').some(one => one.startsWith('status=')));
    for (const text of all('f')) { const [key, value = ''] = text.split('='); if (key === 'name') list = list.filter(c => new RegExp(value).test(c.name)); else if (key === 'status') list = list.filter(c => c.state === value); else if (key === 'ancestor') list = list.filter(c => heldFor(m, value)?.id === c.key); else if (key === 'exited') list = list.filter(c => c.state === 'exited' && c.exit === Number(value)); else throw daemonSays(`invalid filter '${key}'`); }
    if (on.has('l')) list = list.slice(0, 1); if (get('n')) list = list.slice(0, Number(get('n')));
    if (on.has('q')) { ctx.out(list.map(c => `${whole ? c.id : short(c.id)}\n`).join('')); return 0; }
    const row = (c: Container): Record<string, string> => ({ ID: whole ? c.id : short(c.id), Image: whole ? c.image : c.image.replace(/@sha256:.*/, ''), Command: commandOf(c, whole), CreatedAt: `${stampOf(c.created).slice(0, 19).replace('T', ' ')} +0000 UTC`, RunningFor: `${ago(m.now() - c.created)} ago`, Status: statusOf(m, c), State: c.state, Ports: portsOf(c), Names: c.name, Mounts: c.binds.map(bind => bind.volume ?? bind.from).join(','), Networks: c.network });
    ctx.out(formatted(get('format'), list.map(row), { ID: 'CONTAINER ID', Image: 'IMAGE', Command: 'COMMAND', RunningFor: 'CREATED', Status: 'STATUS', Ports: 'PORTS', Names: 'NAMES', State: 'STATE', CreatedAt: 'CREATED AT', Networks: 'NETWORKS', Mounts: 'MOUNTS' }, ['ID', 'Image', 'Command', 'RunningFor', 'Status', 'Ports', 'Names']));
    return 0;
  },
  async start(ctx, args, name) {
    const use = '[OPTIONS] CONTAINER [CONTAINER...]', { on, rest } = parse(name, args, use, { a: 'on', i: 'on' }, { attach: 'a', interactive: 'i' });
    need(name, use, rest, 1);
    await daemon(ctx);
    if (on.has('a') || on.has('i')) { const c = find(ctx.m, rest[0]); if (c.state !== 'running') return begin(ctx, c, true); ctx.err('docker start: 動いているコンテナへの再接続は、練習用の環境では docker exec を使ってください\n'); return 2; }
    return pick(ctx, rest, async c => { if (c.state !== 'running') { const quiet = { ...ctx, out() {} }; await begin(quiet, c, false); } }, 'failed to start containers');
  },
  async stop(ctx, args, name) {
    const use = '[OPTIONS] CONTAINER [CONTAINER...]', { get, rest } = parse(name, args, use, { t: 'value', s: 'none' }, { timeout: 't', time: 't', signal: 's' });
    need(name, use, rest, 1);
    await daemon(ctx);
    return pick(ctx, rest, c => stop(ctx, c, Number(get('t') ?? 10)));
  },
  async restart(ctx, args, name) {
    const use = '[OPTIONS] CONTAINER [CONTAINER...]', { get, rest } = parse(name, args, use, { t: 'value', s: 'none' }, { timeout: 't', time: 't', signal: 's' });
    need(name, use, rest, 1);
    await daemon(ctx);
    return pick(ctx, rest, async c => { const { rm } = c; c.rm = false; await stop(ctx, c, Number(get('t') ?? 10)); c.rm = rm; await begin({ ...ctx, out() {} }, c, false); });
  },
  async kill(ctx, args, name) {
    const use = '[OPTIONS] CONTAINER [CONTAINER...]', { get, rest } = parse(name, args, use, { s: 'value' }, { signal: 's' }), signal = signalNumber(get('s') ?? 'KILL');
    need(name, use, rest, 1);
    await daemon(ctx);
    if (signal < 1) throw daemonSays(`invalid signal: ${get('s')}`);
    if ([18, 19].includes(signal)) { ctx.err(`docker kill: -s ${get('s')}: このシグナルは練習用の環境では使えません\n`); return 2; }
    return pick(ctx, rest, (c, word) => { if (c.state !== 'running') throw daemonSays(`cannot kill container: ${word}: container ${c.id} is not running`); if (signal === 9) finish(ctx.m, c, 137); else reach(ctx.m, c, signal); });
  },
  async rm(ctx, args, name) {
    const use = '[OPTIONS] CONTAINER [CONTAINER...]', { on, rest } = parse(name, args, use, { f: 'on', v: 'on', l: 'none' }, { force: 'f', volumes: 'v', link: 'l' });
    need(name, use, rest, 1);
    const { m } = ctx, d = await daemon(ctx);
    return pick(ctx, on.has('f') ? rest.filter(word => { try { find(m, word); return true; } catch { return false; } }) : rest, (c, word) => {
      if (c.state === 'running') { if (!on.has('f')) throw daemonSays(`cannot remove container "${c.name}": container is running: stop the container before removing or force remove`); c.rm = false; halt(m, c, 137); }
      discard(m, c);
      if (on.has('v')) for (const bind of c.binds) if (bind.volume && /^[\da-f]{64}$/.test(bind.volume)) { d.volumes = d.volumes.filter(one => one.name !== bind.volume); remove(m.fs, `/var/lib/docker/volumes/${bind.volume}`); }
      return word;
    });
  },
  async logs(ctx, args, name) {
    const use = '[OPTIONS] CONTAINER', { on, get, rest } = parse(name, args, use, { f: 'on', t: 'on', n: 'value', since: 'none', until: 'none', details: 'none' }, { follow: 'f', timestamps: 't', tail: 'n' });
    need(name, use, rest, 1, 1);
    await daemon(ctx);
    const { m } = ctx, c = find(m, rest[0]);
    let shown = get('n') !== undefined && /^\d+$/.test(get('n')!) ? Math.max(0, lines(m, c).length - Number(get('n'))) : 0;
    const show = () => { const list = lines(m, c); for (; shown < list.length; shown++) (list[shown].err ? ctx.err : ctx.out)(`${on.has('t') ? `${stampOf(list[shown].at).replace('Z', '000000Z')} ` : ''}${list[shown].text}\n`); };
    show();
    if (on.has('f')) while (c.state === 'running') { await ctx.sh.wait(1); refresh(m); show(); if (ctx.sh.host.instant) break; }
    return 0;
  },
  async exec(ctx, args, name) {
    const use = '[OPTIONS] CONTAINER COMMAND [ARG...]', { on, get, all, rest } = parse(name, args, use, { d: 'on', i: 'on', t: 'on', e: 'value', u: 'value', w: 'value', privileged: 'none', 'env-file': 'none' }, { detach: 'd', interactive: 'i', tty: 't', env: 'e', user: 'u', workdir: 'w' }, true);
    need(name, use, rest, 2);
    if (on.has('i') && on.has('t') && !ctx.in.tty) { ctx.err('the input device is not a TTY\n'); return 1; }
    await daemon(ctx);
    const { m } = ctx, c = find(m, rest[0]), way: Way = { words: rest.slice(1), user: get('u') ?? c.user, dir: get('w') ?? c.dir, env: all('e'), tty: on.has('t'), stdin: on.has('i'), first: false };
    if (c.state !== 'running') throw daemonSays(`container ${c.id} is not running`);
    const box = machineOf(m, c)!;
    const who = person(box, way.user);
    if (typeof who === 'string') throw daemonSays(who);
    shareIn(m, c);
    const wrong = check(box, way, shellIn(ctx, box, c, way));
    if (wrong) { ctx.err(`OCI runtime exec failed: exec failed: ${wrong}\n`); return /not found|no such/.test(wrong) ? 127 : 126; }
    if (on.has('d')) { const { sh } = silentShell(box, who, environment(box, c, way), () => {}); seated(sh, who).cwd = way.dir; void runAs(sh, box.spawn({ args: way.words.join(' '), ppid: 0, uid: who.uid }), way.words); return 0; }
    // When the container ends, so does what was started in it.
    try { const status = await attach(ctx, c, way); return c.state === 'running' ? status : 137; } finally { shareOut(m, c); reread(box); }
  },
  async inspect(ctx, args, name) {
    const use = '[OPTIONS] NAME|ID [NAME|ID...]', { get, rest } = parse(name, args, use, { f: 'value', type: 'value', s: 'none' }, { format: 'f', size: 's' });
    need(name, use, rest, 1);
    await daemon(ctx);
    return show(ctx, rest, get('f'), word => { try { return details(ctx.m, find(ctx.m, word)); } catch (error) { if (!(error instanceof Fault)) throw error; } const held = heldFor(ctx.m, word); return held ? imageDetails(ctx.m, held) : null; }, word => `error: no such object: ${word}`);
  },
  async images(ctx, args, name) {
    const use = '[OPTIONS] [REPOSITORY[:TAG]]', { on, get, rest } = parse(name, args, use, { q: 'on', a: 'on', f: 'none', format: 'value', 'no-trunc': 'on', digests: 'none', tree: 'none' }, { quiet: 'q', all: 'a', filter: 'f' });
    need(name, use, rest, 0, 1);
    const d = await daemon(ctx), ref = rest[0] ? refOf(rest[0]) : null, whole = on.has('no-trunc');
    const list = d.images.filter(one => (on.has('a') || one.tag !== '<none>') && (!ref || (one.name === ref.name && (!rest[0].includes(':') || one.tag === ref.tag)))).sort((a, b) => compare(a.name, b.name) || compare(a.tag, b.tag)), of = (one: { id: string }) => imageById(ctx.m, one.id), idOf = (one: { id: string }) => whole ? `sha256:${of(one).digest}` : of(one).digest.slice(0, 12);
    if (on.has('q')) { ctx.out(list.map(one => `${idOf(one)}\n`).join('')); return 0; }
    if (get('format')) { ctx.out(formatted(get('format'), list.map(one => ({ Repository: one.name, Tag: one.tag, ID: idOf(one), CreatedSince: `${ago(ageOf(ctx.m, of(one)))} ago`, Size: sizeText(of(one).mb) })), { Repository: 'REPOSITORY', Tag: 'TAG', ID: 'IMAGE ID', CreatedSince: 'CREATED', Size: 'SIZE' }, [])); return 0; }
    const used = (one: { id: string }) => d.containers.some(c => c.key === one.id), rows = [...list.map(one => [`${one.name}:${one.tag}`, idOf(one), sizeText(of(one).mb), sizeText(of(one).packed), used(one) ? 'U' : ''])], wide = Math.max(5, ...rows.map(row => row[0].length)), id = whole ? 71 : 12;
    if (ctx.outTty) ctx.out(`${' '.repeat(Math.max(0, ctx.sh.host.columns - 20))}\x1b[1mi\x1b[0m \x1b[96mInfo → \x1b[0m \x1b[38;5;0m\x1b[48;5;14m U \x1b[0m In Use\n`);
    const heading = (text: string) => ctx.outTty ? `\x1b[1m${text}\x1b[0m` : text;
    ctx.out(`${heading('IMAGE')}${' '.repeat(wide - 2)}${heading('ID')}${' '.repeat(id + 1)}${heading('DISK USAGE')}   ${heading('CONTENT SIZE')}   ${heading('EXTRA')}\n${rows.map(row => `${row[0].padEnd(wide)}   ${row[1]}   ${row[2].padStart(10)}   ${row[3].padStart(12)}   ${row[4].padEnd(5)}`.replace(/ +$/, whole ? '' : '$&')).join('\n')}${rows.length ? '\n' : ''}`);
    return 0;
  },
  async rmi(ctx, args, name) {
    const use = '[OPTIONS] IMAGE [IMAGE...]', { on, rest } = parse(name, args, use, { f: 'on', 'no-prune': 'on' }, { force: 'f' });
    need(name, use, rest, 1);
    const { m } = ctx, d = await daemon(ctx);
    let status = 0;
    for (const word of rest) {
      const held = heldFor(m, word), ref = refOf(word);
      if (!held) { ctx.err(`Error response from daemon: No such image: ${wordOf(ref)}\n`); status = 1; continue; }
      const user = d.containers.find(c => c.key === held.id), alone = d.images.filter(one => one.id === held.id).length === 1, id = imageById(m, held.id).digest;
      if (user && alone && (!on.has('f') || user.state === 'running')) { ctx.err(`Error response from daemon: conflict: unable to delete ${held.name}:${held.tag} (${user.state === 'running' ? 'cannot be forced' : 'must be forced'}) - container ${short(user.id)} is using its referenced image ${id.slice(0, 12)}\n`); status = 1; continue; }
      d.images = d.images.filter(one => one !== held);
      ctx.out(`Untagged: ${held.tag === '<none>' ? `${held.name}@sha256:${id}` : `${held.name}:${held.tag}`}\n${alone ? `Deleted: sha256:${id}\n` : ''}`);
    }
    return status;
  },
  async tag(ctx, args, name) {
    const use = 'SOURCE_IMAGE[:TAG] TARGET_IMAGE[:TAG]', { rest } = parse(name, args, use, {});
    need(name, use, rest, 2, 2);
    const d = await daemon(ctx), held = heldFor(ctx.m, rest[0]), to = refOf(rest[1]);
    if (!held) throw daemonSays(`No such image: ${refOf(rest[0]).name}:${refOf(rest[0]).tag}`);
    if (to.digest !== undefined) throw new Fault('refusing to create a tag with a digest reference');
    d.images = [...d.images.filter(one => one.name !== to.name || one.tag !== to.tag), { ...to, id: held.id }];
    return 0;
  },
  async top(ctx, args, name) {
    const use = 'CONTAINER [ps OPTIONS]', { rest } = parse(name, args, use, {}, {}, true);
    need(name, use, rest, 1);
    await daemon(ctx);
    const { m } = ctx, c = find(m, rest[0]);
    if (c.state !== 'running') throw daemonSays(`container ${c.id} is not running`);
    const row = (cells: string[]) => `${cells.map((cell, i) => i === cells.length - 1 ? cell : cell.padEnd(20)).join('')}\n`, main = m.procs.get(c.pid ?? 0);
    ctx.out(row(['UID', 'PID', 'PPID', 'C', 'STIME', 'TTY', 'TIME', 'CMD']) + [...m.procs.values()].filter(p => p === main || p.ppid === main?.pid).map(p => row([machineOf(m, c)!.userName(p.uid), String(p.pid), String(p.ppid), '0', stampOf(p.start + 9 * 3600_000).slice(11, 16), p.tty, '00:00:00', p.args])).join(''));
    return 0;
  },
  async stats(ctx, args, name) {
    const { on, rest } = parse(name, args, '[OPTIONS] [CONTAINER...]', { a: 'on', 'no-stream': 'on', format: 'none', 'no-trunc': 'none' }, { all: 'a' }), { m } = ctx;
    const d = await daemon(ctx), list = rest.length ? rest.map(word => find(m, word)) : d.containers.filter(c => c.state === 'running');
    const text = () => table([['CONTAINER ID', 'NAME', 'CPU %', 'MEM USAGE / LIMIT', 'MEM %', 'NET I/O', 'BLOCK I/O', 'PIDS'], ...list.map(c => { const box = machineOf(m, c), n = box?.procs.size ?? 0, all = [...box?.procs.values() ?? []].reduce((sum, p) => sum + p.rss, 0) / 1024, most = (c.memory ?? 0) / 1024 ** 2, mb = most ? Math.min(all, most * 0.98) : all; return [short(c.id), c.name, `${load(m, c).toFixed(2)}%`, `${mb.toFixed(3)}MiB / ${most ? binary(c.memory!) : '3.83GiB'}`, `${(most ? mb / most * 100 : mb / 39.2).toFixed(2)}%`, '1.05kB / 126B', '0B / 0B', String(n)]; })]);
    ctx.out(text());
    if (!on.has('no-stream') && !ctx.sh.host.instant) for (;;) { await ctx.sh.wait(2); refresh(m); if (ctx.outTty) ctx.out('\x1b[H\x1b[J'); ctx.out(text()); }
    return 0;
  },
  async port(ctx, args, name) {
    const { rest } = parse(name, args, 'CONTAINER [PRIVATE_PORT[/PROTO]]', {});
    need(name, 'CONTAINER [PRIVATE_PORT[/PROTO]]', rest, 1);
    await daemon(ctx);
    const c = find(ctx.m, rest[0]), list = c.state === 'running' ? c.ports.filter(one => !rest[1] || `${one.container}/${one.proto}` === (rest[1].includes('/') ? rest[1] : `${rest[1]}/tcp`)) : [];
    if (rest[1] && !list.length) { ctx.err(`error: no public port '${rest[1]}' published for ${rest[0]}\n`); return 1; }
    for (const one of list) for (const ip of one.ip === '0.0.0.0' ? ['0.0.0.0', '[::]'] : [one.ip]) ctx.out(`${rest[1] ? '' : `${one.container}/${one.proto} -> `}${ip}:${one.host}\n`);
    return 0;
  },
  async rename(ctx, args, name) {
    const { rest } = parse(name, args, 'CONTAINER NEW_NAME', {});
    need(name, 'CONTAINER NEW_NAME', rest, 2, 2);
    const d = await daemon(ctx);
    let c: Container;
    try { c = find(ctx.m, rest[0]); } catch (error) { if (error instanceof Fault) throw new Fault(`failed to rename container: ${error.message}`); throw error; }
    const taken = d.containers.find(other => other.name === rest[1]);
    if (taken) throw daemonSays(`Error when allocating new name: Conflict. The container name "/${rest[1]}" is already in use by container "${taken.id}". You have to remove (or rename) that container to be able to reuse that name.`);
    c.name = rest[1];
    return 0;
  },
  async wait(ctx, args, name) {
    const { rest } = parse(name, args, 'CONTAINER [CONTAINER...]', {});
    need(name, 'CONTAINER [CONTAINER...]', rest, 1);
    await daemon(ctx);
    for (const word of rest) { const c = find(ctx.m, word); while (c.state === 'running') { const left = c.until === undefined ? 1 : Math.max(0.001, (c.until - ctx.m.now()) / 1000); if (ctx.sh.host.instant && c.until === undefined) break; await ctx.sh.wait(left); refresh(ctx.m); } ctx.out(`${c.exit}\n`); }
    return 0;
  },
  async cp(ctx, args, name) {
    const use = 'CONTAINER:SRC_PATH DEST_PATH|-\n\tdocker cp [OPTIONS] SRC_PATH|- CONTAINER:DEST_PATH', { rest } = parse(name, args, use, { a: 'on', L: 'none', q: 'on' }, { archive: 'a', 'follow-link': 'L', quiet: 'q' });
    need(name, `[OPTIONS] ${use}`, rest, 2, 2);
    const { m, sh } = ctx, side = (word: string) => /^([\w.-]+):(.+)$/.exec(word), from = side(rest[0]), to = side(rest[1]);
    if (!from && !to) { ctx.err('must specify at least one container source\n'); return 1; }
    if (from && to) { ctx.err('copying between containers is not supported\n'); return 1; }
    await daemon(ctx);
    const c = find(m, (from ?? to)![1]), box = machineOf(m, c)!, [a, b] = from ? [box.fs, m.fs] : [m.fs, box.fs], source = from ? normalize(from[2], '/') : sh.path(rest[0]), into = to ? normalize(to[2], '/') : sh.path(rest[1]), node = a.has(source, from ? ROOT : sh.cred);
    if (!node) { if (from) throw daemonSays(`Could not find the file ${from[2]} in container ${from[1]}`); ctx.err(`lstat ${source}: no such file or directory\n`); return 1; }
    const there = b.has(into), target = there?.type === 'd' ? `${into === '/' ? '' : into}/${source.split('/').pop()}` : into;
    if (!there && !b.has(into.slice(0, into.lastIndexOf('/')) || '/')) { if (to) throw daemonSays(`Could not find the file ${into.slice(0, into.lastIndexOf('/'))} in container ${to[1]}`); ctx.err(`invalid output path: directory "${into.slice(0, into.lastIndexOf('/'))}" does not exist\n`); return 1; }
    if (from && !b.can(there?.type === 'd' ? there : b.has(into.slice(0, into.lastIndexOf('/')) || '/')!, 2, sh.cred)) { ctx.err(`open ${target}: permission denied\n`); return 1; }
    copyTree(a, source, b, target);
    if (from) own(b, target, sh.cred.uid, sh.cred.gid);
    if (to) reread(box);
    const bytes = weigh(a, source), human = (n: number) => n >= 1e6 ? `${Number((n / 1e6).toPrecision(3))}MB` : n >= 1000 ? `${Number((n / 1000).toPrecision(3))}kB` : `${n}B`;
    ctx.err(`Successfully copied ${human(bytes)} (transferred ${human((Math.ceil(bytes / 512) + 3) * 512)}) to ${from ? rest[1] : `${to![1]}:${to![2]}`}\n`);
    return 0;
  },
  async diff(ctx, args, name) { const { rest } = parse(name, args, 'CONTAINER', {}); need(name, 'CONTAINER', rest, 1, 1); return absent(ctx, name); },
  async info(ctx, args, name) {
    parse(name, args, '[OPTIONS]', { f: 'none' }, { format: 'f' });
    const { m } = ctx, v = version(m);
    ctx.out(`Client:${v.community ? ' Docker Engine - Community' : ''}\n Version:    ${v.version}\n Context:    default\n Debug Mode: false\n\nServer:\n`);
    let d: Docker;
    try { d = await daemon(ctx); } catch (error) { if (!(error instanceof Fault)) throw error; ctx.err(`${error.message}\n`); return 1; }
    const count = (state: string) => d.containers.filter(c => c.state === state).length;
    ctx.out(` Containers: ${d.containers.length}\n  Running: ${count('running')}\n  Paused: 0\n  Stopped: ${count('exited') + count('created')}\n Images: ${new Set(d.images.map(one => one.id)).size}\n Server Version: ${v.version}\n Storage Driver: overlayfs\n Logging Driver: json-file\n Cgroup Driver: systemd\n Cgroup Version: 2\n Kernel Version: ${m.text('/proc/sys/kernel/osrelease').trim()}\n Operating System: ${/PRETTY_NAME="(.*)"/.exec(m.text('/etc/os-release'))?.[1] ?? ''}\n OSType: linux\n Architecture: x86_64\n CPUs: 2\n Total Memory: 3.83GiB\n Name: ${m.hostname}\n Docker Root Dir: /var/lib/docker\n（練習用に短くしてあります）\n`);
    return 0;
  },
  async version(ctx, args, name) {
    parse(name, args, '[OPTIONS]', { f: 'none' }, { format: 'f' });
    const v = version(ctx.m), lines = (pad: string) => `${pad}Version:           ${v.version}\n${pad}API version:       1.52${pad === '  ' ? ' (minimum version 1.44)' : ''}\n${pad}Go version:        go1.24.4\n${pad}Git commit:        ${v.build}\n`;
    ctx.out(`Client:${v.community ? ' Docker Engine - Community' : ''}\n${lines(' ')} OS/Arch:           linux/amd64\n Context:           default\n`);
    await daemon(ctx);
    ctx.out(`\nServer:${v.community ? ' Docker Engine - Community' : ''}\n Engine:\n${lines('  ')}  OS/Arch:          linux/amd64\n  Experimental:     false\n（練習用に短くしてあります）\n`);
    return 0;
  },
  // Making images (./container-build.ts, loaded only when it is asked for).
  async build(ctx, args, name) {
    const use = '[OPTIONS] PATH | URL | -', { on, get, all, rest } = parse(name, args, use, { t: 'value', f: 'value', q: 'on', 'build-arg': 'value', label: 'value', target: 'value', 'no-cache': 'on', pull: 'on', progress: 'value', load: 'on', platform: 'none', push: 'none', secret: 'none', ssh: 'none', 'cache-from': 'none', 'cache-to': 'none', output: 'none', o: 'none', network: 'none', provenance: 'none', sbom: 'none', iidfile: 'none' }, { tag: 't', file: 'f', quiet: 'q' });
    if (rest.length !== 1) throw new Fault(`ERROR: docker: 'docker buildx build' requires 1 argument\n\nUsage:  docker buildx build [OPTIONS] PATH | URL | -\n\nRun 'docker buildx build --help' for more information`);
    if (rest[0] === '-' || /^(https?|git):/.test(rest[0])) { ctx.err('docker build: 練習用の環境では、ビルドコンテキストにはフォルダを書いてください\n'); return 2; }
    const d = await daemon(ctx), { buildImage } = await import('./container-build.ts');
    return buildImage(ctx, d, { dir: rest[0], file: get('f'), tags: all('t'), args: all('build-arg'), labels: all('label'), target: get('target'), fresh: on.has('no-cache'), quiet: on.has('q'), plain: get('progress') === 'plain' || !ctx.outTty }, word => { const held = heldFor(ctx.m, word); return held && imageById(ctx.m, held.id); });
  },
  buildx(ctx, [verb, ...rest]) { return verb === 'build' ? COMMANDS.build(ctx, rest, 'buildx build') : absent(ctx, `buildx${verb ? ` ${verb}` : ''}`); },
  async history(ctx, args, name) {
    const use = '[OPTIONS] IMAGE', { on, get, rest } = parse(name, args, use, { q: 'on', 'no-trunc': 'on', H: 'none', format: 'value' }, { quiet: 'q', human: 'H' });
    need(name, use, rest, 1, 1);
    await daemon(ctx);
    const held = heldFor(ctx.m, rest[0]), { history } = await import('./container-build.ts');
    if (!held) throw daemonSays(`No such image: ${refOf(rest[0]).name}:${refOf(rest[0]).tag}`);
    history(ctx, imageById(ctx.m, held.id), ago, { whole: on.has('no-trunc'), quiet: on.has('q'), ...(get('format') && { shape: (rows: Record<string, string>[]) => formatted(get('format'), rows, { ID: 'IMAGE', CreatedSince: 'CREATED', CreatedAt: 'CREATED AT', CreatedBy: 'CREATED BY', Size: 'SIZE', Comment: 'COMMENT' }, ['ID', 'CreatedSince', 'CreatedBy', 'Size', 'Comment']) }) });
    return 0;
  },
  async push(ctx, args, name) {
    const use = '[OPTIONS] NAME[:TAG]', { on, rest } = parse(name, args, use, { q: 'on', a: 'none', platform: 'none' }, { quiet: 'q', 'all-tags': 'a' });
    need(name, use, rest, 1, 1);
    await daemon(ctx);
    const held = heldFor(ctx.m, rest[0]), { push } = await import('./container-build.ts'), ref = refOf(rest[0]);
    if (ref.digest !== undefined) throw new Fault('cannot push a digest reference');
    if (!on.has('q') && !/:[^/]+$/.test(rest[0])) ctx.out('Using default tag: latest\n');
    if (!held) { ctx.out(`The push refers to repository [${ref.name.includes('.') ? ref.name : `docker.io/${ref.name.includes('/') ? '' : 'library/'}${ref.name}`}]\n`); ctx.err(`An image does not exist locally with the tag: ${ref.name}\n`); return 1; }
    const wrong = await push(ctx, imageById(ctx.m, held.id), rest[0], { quiet: on.has('q') });
    if (wrong) { ctx.err(`${wrong}\n`); return 1; }
    return 0;
  },
  attach: (ctx, _, name) => absent(ctx, name), pause: (ctx, _, name) => absent(ctx, name), unpause: (ctx, _, name) => absent(ctx, name), update: (ctx, _, name) => absent(ctx, name), commit: (ctx, _, name) => absent(ctx, name), bake: (ctx, _, name) => absent(ctx, name), login: (ctx, _, name) => absent(ctx, name), logout: (ctx, _, name) => absent(ctx, name), search: (ctx, _, name) => absent(ctx, name), save: (ctx, _, name) => absent(ctx, name), load: (ctx, _, name) => absent(ctx, name), export: (ctx, _, name) => absent(ctx, name), import: (ctx, _, name) => absent(ctx, name), events: (ctx, _, name) => absent(ctx, name), compose: (ctx, _, name) => absent(ctx, name), builder: (ctx, _, name) => absent(ctx, name), context: (ctx, _, name) => absent(ctx, name), manifest: (ctx, _, name) => absent(ctx, name), plugin: (ctx, _, name) => absent(ctx, name), swarm: (ctx, _, name) => absent(ctx, name),
};
const absent = (ctx: Ctx, name: string) => { ctx.err(`docker ${name}: このコマンドは練習用の環境では使えません\n`); return 2; };
// The settings of nginx or httpd in the container are not read again, but its pages are; what the server logs is its output.
const reread = (box: Machine) => { for (const unit of services(box).units) unit.serves = undefined; };
function lines(m: Machine, c: Container) {
  const box = machineOf(m, c), access = box?.text('/var/log/nginx/access.log') || box?.text('/var/log/httpd/access_log') || '';
  return [...c.log, ...access.split('\n').filter(Boolean).map(text => ({ at: c.started ?? c.created, text: text.replace(/^127\.0\.0\.1 /, `${BRIDGE} `), err: false }))];
}
function own(fs: Vfs, path: string, uid: number, gid: number) { const node = fs.has(path, ROOT, '/', false); if (!node) return; node.uid = uid; node.gid = gid; if (node.type === 'd') for (const name of fs.list(node)) if (name !== '.' && name !== '..') own(fs, `${path}/${name}`, uid, gid); }
function weigh(fs: Vfs, path: string): number { const node = fs.has(path, ROOT, '/', false); return !node ? 0 : node.type === 'd' ? fs.list(node).reduce((n, name) => name === '.' || name === '..' ? n : n + weigh(fs, `${path}/${name}`), 0) : fs.sizeOf(node); }
function version(m: Machine) { const ce = findPackage(m, 'docker-ce-cli') ?? findPackage(m, 'docker-ce'), entry = ce ?? findPackage(m, 'docker.io'), full = (entry?.version ?? '29.1.3').replace(/^\d+:/, ''); return { version: full.split('-')[0], build: ce ? 'f52814d' : full, community: Boolean(ce) }; }
function formatted(format: string | undefined, rows: Record<string, string>[], heads: Record<string, string>, columns: string[]): string {
  if (!format || format === 'table') return table([columns.map(key => heads[key]), ...rows.map(row => columns.map(key => row[key]))]);
  if (format === 'json' || format === '{{json .}}') return rows.map(row => `${JSON.stringify(row)}\n`).join('');
  const body = format.replace(/^table /, ''), cells = (row: Record<string, string>) => template(body, row).split('\t');
  return format.startsWith('table ') ? table([cells(heads), ...rows.map(cells)]) : rows.map(row => `${template(body, row)}\n`).join('');
}
function show(ctx: Ctx, words: string[], format: string | undefined, get: (word: string) => Value | null, lost: (word: string) => string): number {
  const found: Value[] = [], bad: string[] = [];
  for (const word of words) { const got = get(word); if (got) found.push(got); else bad.push(lost(word)); }
  if (format) for (const one of found) ctx.out(`${format === 'json' ? JSON.stringify(one) : template(format, one)}\n`); else ctx.out(`${JSON.stringify(found, null, 4)}\n`);
  if (bad.length) ctx.err(`${bad.join('\n')}\n`);
  return bad.length ? 1 : 0;
}

// `docker container ls`, `docker image rm`, ...: the same commands under their longer names.
const GROUPS: Record<string, { about: string; commands: Record<string, [does: string, about: string]> }> = {
  container: { about: 'Manage containers', commands: { cp: ['cp', 'Copy files/folders between a container and the local filesystem'], create: ['create', 'Create a new container'], exec: ['exec', 'Execute a command in a running container'], inspect: ['inspect', 'Display detailed information on one or more containers'], kill: ['kill', 'Kill one or more running containers'], logs: ['logs', 'Fetch the logs of a container'], ls: ['ps', 'List containers'], port: ['port', 'List port mappings or a specific mapping for the container'], prune: ['prune', 'Remove all stopped containers'], rename: ['rename', 'Rename a container'], restart: ['restart', 'Restart one or more containers'], rm: ['rm', 'Remove one or more containers'], run: ['run', 'Create and run a new container from an image'], start: ['start', 'Start one or more stopped containers'], stats: ['stats', 'Display a live stream of container(s) resource usage statistics'], stop: ['stop', 'Stop one or more running containers'], top: ['top', 'Display the running processes of a container'], wait: ['wait', 'Block until one or more containers stop, then print their exit codes'] } },
  image: { about: 'Manage images', commands: { build: ['build', 'Build an image from a Dockerfile'], history: ['history', 'Show the history of an image'], push: ['push', 'Upload an image to a registry'], inspect: ['inspect', 'Display detailed information on one or more images'], ls: ['images', 'List images'], prune: ['prune', 'Remove unused images'], pull: ['pull', 'Download an image from a registry'], rm: ['rmi', 'Remove one or more images'], tag: ['tag', 'Create a tag TARGET_IMAGE that refers to SOURCE_IMAGE'] } },
  volume: { about: 'Manage volumes', commands: { create: ['', 'Create a volume'], inspect: ['', 'Display detailed information on one or more volumes'], ls: ['', 'List volumes'], prune: ['', 'Remove unused local volumes'], rm: ['', 'Remove one or more volumes'] } },
  network: { about: 'Manage networks', commands: { inspect: ['', 'Display detailed information on one or more networks'], ls: ['', 'List networks'] } },
  system: { about: 'Manage Docker', commands: { info: ['info', 'Display system-wide information'], prune: ['prune', 'Remove unused data'] } },
};
const SHORTER: Record<string, string> = { 'container ps': 'ls', 'container list': 'ls', 'container remove': 'rm', 'image list': 'ls', 'image remove': 'rm', 'volume list': 'ls', 'volume remove': 'rm', 'network list': 'ls' };
async function yes(ctx: Ctx, args: string[], name: string, warning: string): Promise<boolean> {
  const { on } = parse(name, args, '[OPTIONS]', { f: 'on', a: 'on', filter: 'none', volumes: 'none' }, { force: 'f', all: 'a' });
  if (on.has('f')) return true;
  ctx.out(`WARNING! ${warning}\n`);
  const answer = ctx.in.tty ? await ctx.sh.host.ask('Are you sure you want to continue? [y/N] ') : await ctx.in.readLine();
  return /^y$/i.test(answer?.trim() ?? '');
}
async function prune(ctx: Ctx, kind: string, args: string[]): Promise<number> {
  const { m } = ctx, d = await daemon(ctx), all = args.includes('-a') || args.includes('--all') || args.includes('-af') || args.includes('-fa'), name = `${kind} prune`;
  const texts: Record<string, string> = { container: 'This will remove all stopped containers.', image: all ? 'This will remove all images without at least one container associated to them.' : 'This will remove all dangling images.', volume: 'This will remove anonymous local volumes not used by at least one container.', system: 'This will remove:\n  - all stopped containers\n  - all networks not used by at least one container\n  - all dangling images\n  - unused build cache\n' };
  if (!await yes(ctx, args, name, texts[kind])) return 0;
  let freed = 0;
  if (kind === 'container' || kind === 'system') { const gone = d.containers.filter(c => c.state !== 'running'); if (gone.length) ctx.out(`Deleted Containers:\n${gone.map(c => `${c.id}\n`).join('')}\n`); gone.forEach(c => discard(m, c)); }
  if ((kind === 'image' || kind === 'system') && all) { const gone = d.images.filter(one => !d.containers.some(c => c.key === one.id)); if (gone.length) ctx.out(`Deleted Images:\n${gone.map(one => { freed += imageById(m, one.id).mb; return `untagged: ${one.name}:${one.tag}\ndeleted: sha256:${imageById(m, one.id).digest}\n`; }).join('')}\n`); d.images = d.images.filter(one => !gone.includes(one)); }
  if (kind === 'volume') { const gone = d.volumes.filter(one => (all || /^[\da-f]{64}$/.test(one.name)) && !d.containers.some(c => c.binds.some(bind => bind.volume === one.name))); if (gone.length) ctx.out(`Deleted Volumes:\n${gone.map(one => `${one.name}\n`).join('')}\n`); gone.forEach(one => remove(m.fs, `/var/lib/docker/volumes/${one.name}`)); d.volumes = d.volumes.filter(one => !gone.includes(one)); }
  ctx.out(`Total reclaimed space: ${freed ? sizeText(freed) : '0B'}\n`);
  return 0;
}
async function volume(ctx: Ctx, verb: string, args: string[]): Promise<number> {
  const { m } = ctx, name = `volume ${verb}`, { on, get, rest } = parse(name, args, '[OPTIONS]', { q: 'on', f: 'on', d: 'none', format: 'value' }, { quiet: 'q', force: 'f', driver: 'd' }), d = await daemon(ctx), used = (word: string) => d.containers.filter(c => c.binds.some(bind => bind.volume === word));
  if (verb === 'ls') { ctx.out(on.has('q') ? d.volumes.map(one => `${one.name}\n`).join('') : table([['DRIVER', 'VOLUME NAME'], ...[...d.volumes].sort((a, b) => compare(a.name, b.name)).map(one => ['local', one.name])])); return 0; }
  if (verb === 'create') { const word = rest[0] ?? hashOf(`${m.now()} ${d.made++}`); if (!/^[a-zA-Z0-9][\w.-]*$/.test(word)) throw daemonSays(`create ${word}: "${word}" includes invalid characters for a local volume name, only "[a-zA-Z0-9][a-zA-Z0-9_.-]" are allowed. If you intended to pass a host directory, use absolute path`); if (!d.volumes.some(one => one.name === word)) { d.volumes.push({ name: word, at: m.now() }); m.fs.mkdirp(`/var/lib/docker/volumes/${word}/_data`); } ctx.out(`${word}\n`); return 0; }
  need(name, '[OPTIONS] VOLUME [VOLUME...]', rest, 1);
  if (verb === 'inspect') return show(ctx, rest, get('format'), word => { const one = d.volumes.find(other => other.name === word); return one ? { CreatedAt: stampOf(one.at).replace(/\.\d+/, ''), Driver: 'local', Labels: null, Mountpoint: `/var/lib/docker/volumes/${word}/_data`, Name: word, Options: null, Scope: 'local' } : null; }, word => `Error response from daemon: get ${word}: no such volume`);
  let status = 0;
  for (const word of rest) {
    if (!d.volumes.some(one => one.name === word)) { ctx.err(`Error response from daemon: get ${word}: no such volume\n`); status = 1; continue; }
    if (used(word).length) { ctx.err(`Error response from daemon: remove ${word}: volume is in use - [${used(word).map(c => c.id).join(', ')}]\n`); status = 1; continue; }
    d.volumes = d.volumes.filter(one => one.name !== word); remove(m.fs, `/var/lib/docker/volumes/${word}`); ctx.out(`${word}\n`);
  }
  return status;
}
const NETWORKS = ['bridge', 'host', 'none'];
async function network(ctx: Ctx, verb: string, args: string[]): Promise<number> {
  const { on, get, rest } = parse(`network ${verb}`, args, '[OPTIONS]', { q: 'on', f: 'value', format: 'f' as 'value' }, { quiet: 'q' }), d = await daemon(ctx), idOf = (name: string) => hashOf(`network ${name}`);
  if (verb === 'ls') { ctx.out(on.has('q') ? NETWORKS.map(name => `${short(idOf(name))}\n`).join('') : table([['NETWORK ID', 'NAME', 'DRIVER', 'SCOPE'], ...NETWORKS.map(name => [short(idOf(name)), name, name === 'none' ? 'null' : name, 'local'])])); return 0; }
  need('network inspect', '[OPTIONS] NETWORK [NETWORK...]', rest, 1);
  return show(ctx, rest, get('f'), word => NETWORKS.includes(word) ? { Name: word, Id: idOf(word), Scope: 'local', Driver: word === 'none' ? 'null' : word, IPAM: { Driver: 'default', Config: word === 'bridge' ? [{ Subnet: '172.17.0.0/16', Gateway: BRIDGE }] : [] }, Containers: Object.fromEntries(d.containers.filter(c => c.state === 'running' && c.network === word).map(c => [c.id, { Name: c.name, IPv4Address: c.ip ? `${c.ip}/16` : '' }])) } : null, word => `Error response from daemon: network ${word} not found`);
}
const HELP = `Usage:  docker [OPTIONS] COMMAND

A self-sufficient runtime for containers

Common Commands:
  run         Create and run a new container from an image
  exec        Execute a command in a running container
  ps          List containers
  build       Build an image from a Dockerfile
  pull        Download an image from a registry
  push        Upload an image to a registry
  images      List images
  version     Show the Docker version information
  info        Display system-wide information

Management Commands:
  container   Manage containers
  image       Manage images
  network     Manage networks
  system      Manage Docker
  volume      Manage volumes

Commands:
  cp          Copy files/folders between a container and the local filesystem
  create      Create a new container
  history     Show the history of an image
  inspect     Return low-level information on Docker objects
  kill        Kill one or more running containers
  logs        Fetch the logs of a container
  port        List port mappings or a specific mapping for the container
  rename      Rename a container
  restart     Restart one or more containers
  rm          Remove one or more containers
  rmi         Remove one or more images
  start       Start one or more stopped containers
  stats       Display a live stream of container(s) resource usage statistics
  stop        Stop one or more running containers
  tag         Create a tag TARGET_IMAGE that refers to SOURCE_IMAGE
  top         Display the running processes of a container
  wait        Block until one or more containers stop, then print their exit codes

（練習用の環境で使えるコマンドだけを載せています）

Run 'docker COMMAND --help' for more information on a command.
`;
async function main(ctx: Ctx, args: string[]): Promise<number> {
  if (!args.length || args[0] === 'help' || args[0] === '--help' || args[0] === '-h') { ctx.out(HELP); return 0; }
  const v = version(ctx.m), [word, ...rest] = args;
  if (word === '--version' || word === '-v') { ctx.out(`Docker version ${v.version}, build ${v.build}\n`); return 0; }
  if (word.startsWith('-')) { ctx.err(/^(-c|--context|-H|--host|-D|--debug|-l|--log-level|--config|--tls.*)$/.test(word.replace(/=.*/, '')) ? `docker: ${word}: このオプションは練習用の環境では使えません\n` : `unknown ${word.startsWith('--') ? `flag: ${word}` : `shorthand flag: '${word[1]}' in ${word}`}\n\nUsage:  docker [OPTIONS] COMMAND [ARG...]\n\nRun 'docker --help' for more information\n`); return /使えません/.test(word) ? 2 : 125; }
  const group = GROUPS[word];
  if (group) {
    const [verb, ...more] = rest, name = SHORTER[`${word} ${verb}`] ?? verb, does = group.commands[name];
    if (!verb || verb === '--help') { const wide = Math.max(...Object.keys(group.commands).map(key => key.length)) + 4; ctx.out(`Usage:  docker ${word} COMMAND\n\n${group.about}\n\nCommands:\n${Object.entries(group.commands).map(([key, [, about]]) => `  ${key.padEnd(Math.max(12, wide))}${about}\n`).join('')}\nRun 'docker ${word} COMMAND --help' for more information on a command.\n`); return 0; }
    if (!does) { if (/^(attach|commit|diff|export|pause|unpause|update|build|history|import|load|push|save|connect|create|disconnect|prune|rm|df|events|dial-stdio)$/.test(verb)) return absent(ctx, `${word} ${verb}`); ctx.err(`docker: unknown command: docker ${word} ${verb}\n\nUsage:  docker ${word}\n\nRun 'docker ${word} --help' for more information\n`); return 1; }
    if (name === 'prune') return prune(ctx, word, more);
    if (word === 'volume') return volume(ctx, name, more);
    if (word === 'network') return network(ctx, name, more);
    return COMMANDS[does[0]](ctx, more, name === 'ls' && word === 'container' ? LIST : `${word} ${name}`);
  }
  const command = Object.hasOwn(COMMANDS, word) ? COMMANDS[word] : undefined;
  if (!command) { ctx.err(`docker: unknown command: docker ${word}\n\nRun 'docker --help' for more information\n`); return 1; }
  return command(ctx, rest, word);
}
programs({
  async docker(ctx, args) {
    try { return await main(ctx, args); } catch (error) {
      if (!(error instanceof Fault)) throw error;
      if (error.message === 'help') { ctx.out(`docker ${args.filter(arg => arg !== '--help').join(' ')}: 説明の一覧は練習用に省いてあります。使えるコマンドは docker --help で見られます。\n`); return 0; }
      ctx.err(`${error.message}\n`);
      return error.status;
    }
  },
  apk(ctx) { ctx.err('apk: このコマンドは練習用の環境では使えません\n'); return 2; },
});
