// crictl on a node of the practice cluster: the containers, the pods and the images as containerd has them, which is what is left to look at when the API server
// does not answer. All of it is worked out from the cluster (./cluster.ts) and the names ./nodes.ts gives to the containers.
import { programs, type Ctx } from '../shell/shell.ts';
import { hashOf } from '../shell/commands/container-image.ts';
import { cluster, imageOf, fullImage, iso, WORLDS, type Box, type Cluster, type Container, type Thing } from './cluster.ts';
import { versionOn } from './apt.ts';
import { boxesOf, byErr, cidOf, dirOf, nodePart, noRuntime, podsOn, sandboxOf, SOCKET } from './nodes.ts';
import { klog } from './static.ts';

class Fatal extends Error {}
class Absent extends Error {}
interface Ran { id: string; pod: Thing; c: Container; attempt: number; state: 'Running' | 'Exited'; from: number; to?: number; exit: number; reason?: string; log: Box['log'] }
const table = (rows: string[][]) => { const wide = rows[0].map((_, i) => Math.max(20, ...rows.map(row => row[i].length + 3))); return rows.map(row => `${row.map((cell, i) => i === row.length - 1 ? cell : cell.padEnd(wide[i])).join('')}\n`).join(''); };
// "12 days ago", "About a minute ago"
export function ago(ms: number): string {
  const s = Math.floor(ms / 1000), m = Math.floor(s / 60), h = Math.round(m / 60);
  return `${s < 1 ? 'Less than a second' : s === 1 ? '1 second' : s < 60 ? `${s} seconds` : m === 1 ? 'About a minute' : m < 60 ? `${m} minutes` : h === 1 ? 'About an hour' : h < 48 ? `${h} hours` : h < 336 ? `${Math.floor(h / 24)} days` : `${Math.floor(h / 168)} weeks`} ago`;
}
export const imageId = (image: string) => hashOf(`image ${fullImage(image)}`);
export const sizeMb = (image: string) => { const name = image.replace(/^.*\//, '').replace(/:.*$/, ''); return ({ 'kube-apiserver': 27.1, 'kube-controller-manager': 22.8, 'kube-scheduler': 17.4, 'kube-proxy': 26, etcd: 22.9, coredns: 22.4, pause: 0.32, nginx: 72.2, busybox: 2.2, redis: 51.4, httpd: 45.2, hello: 4.1 } as Record<string, number>)[name] ?? 38; };
const short = (id: string) => id.slice(0, 13);

function ranOn(k: Cluster, node: string): Ran[] {
  const at = WORLDS.get(k)?.machine(node), gone = at && nodePart(at).removed;
  return podsOn(k, node).flatMap(pod => boxesOf(pod).flatMap(({ c, box }) => {
    const now: Ran[] = box.state === 'running' ? [{ id: cidOf(pod, c, box.restarts), pod, c, attempt: box.restarts, state: 'Running', from: box.since, exit: 0, log: box.log }] : [];
    // The one before it, or the one that ended last.
    const attempt = box.state === 'running' ? box.restarts - 1 : box.restarts;
    if (box.last && attempt >= 0) now.push({ id: cidOf(pod, c, attempt), pod, c, attempt, state: 'Exited', from: box.last.from, to: box.last.to, exit: box.last.exit, reason: box.last.reason, log: box.state === 'running' ? box.old : box.log });
    return now.filter(one => !gone?.[one.id]);
  })).sort((a, b) => b.from - a.from || a.c.name.localeCompare(b.c.name));
}
const VALUED = new Set(['name', 'state', 'pod', 'label', 'image', 'last', 'latest', 'output', 'namespace', 'tail', 'since', 'template', 'runtime-endpoint', 'image-endpoint', 'timeout', 'config', 'creds']);
const SHORT: Record<string, Record<string, string>> = {
  ps: { a: 'all', q: 'quiet', o: 'output', p: 'pod', s: 'state', n: 'last', l: 'latest' }, pods: { q: 'quiet', o: 'output', s: 'state', n: 'last', l: 'latest', v: 'verbose' }, images: { q: 'quiet', o: 'output', v: 'verbose' }, logs: { f: 'follow', p: 'previous', t: 'timestamps' },
  inspect: { o: 'output', q: 'quiet' }, inspectp: { o: 'output', q: 'quiet' }, inspecti: { o: 'output', q: 'quiet' }, rm: { a: 'all', f: 'force', k: 'keep-logs' }, rmi: { a: 'all', q: 'prune' }, stop: { t: 'grace' }, '': { r: 'runtime-endpoint', i: 'image-endpoint', t: 'timeout', c: 'config', D: 'debug', h: 'help' },
};
const KNOWN: Record<string, string> = { ps: 'all quiet output pod state last latest name image no-trunc', pods: 'quiet output state last latest name namespace no-trunc', images: 'quiet output no-trunc', logs: 'tail follow timestamps', inspect: 'output', inspectp: 'output', inspecti: 'output', rm: 'all force keep-logs', rmi: 'prune', stop: 'grace', '': 'runtime-endpoint image-endpoint timeout config debug help', pull: '', version: '', info: '', stopp: '', rmp: 'force' };
function parse(name: string, args: string[]) {
  const flags: Record<string, string> = {}, rest: string[] = [], known = new Set((KNOWN[name] ?? '').split(' '));
  for (let i = 0; i < args.length; i++) {
    const hit = /^--?([\w-]+)(?:=(.*))?$/.exec(args[i]);
    if (!hit) { rest.push(args[i]); if (name === '') { rest.push(...args.slice(i + 1)); break; } continue; }
    const words = args[i].startsWith('--') || hit[1] in (SHORT[name] ?? {}) || known.has(hit[1]) ? [hit[1]] : [...hit[1]];
    for (const word of words) {
      const key = SHORT[name]?.[word] ?? word;
      if (!known.has(key)) throw new Absent(`crictl ${name}: ${args[i]}: このオプションは練習用の環境では使えません`);
      flags[key] = VALUED.has(key) && key !== 'latest' ? hit[2] ?? args[++i] ?? '' : 'true';
    }
  }
  return { flags, rest };
}
const pick = <T extends { id: string }>(list: T[], word: string, what: string, does: string): T => { const got = list.filter(one => one.id.startsWith(word)); if (!got.length) throw new Fatal(`${does} "${word}": rpc error: code = NotFound desc = an error occurred when try to find ${what} "${word}": not found`); return got[0]; };
const stamped = (at: number) => `${new Date(at + 9 * 3_600_000).toISOString().replace('Z', '')}000000+09:00`;

const halt = (ctx: Ctx, one: Ran) => { const pid = nodePart(ctx.m).pids[one.id]; if (pid !== undefined) ctx.m.procs.delete(pid); };
const COMMANDS: Record<string, (ctx: Ctx, k: Cluster, args: string[]) => Promise<number | void> | number | void> = {
  ps(ctx, k, args) {
    const { flags, rest } = parse('ps', args), node = ctx.m.hostname;
    let list = ranOn(k, node).filter(one => (flags.all || flags.last || flags.state || one.state === 'Running') && (!flags.name || new RegExp(flags.name).test(one.c.name)) && (!flags.pod || sandboxOf(one.pod).startsWith(flags.pod)) && (!flags.state || one.state.toLowerCase() === flags.state.toLowerCase()) && (!flags.image || one.c.image.includes(flags.image)));
    if (rest.length) throw new Absent(`crictl ps ${rest[0]}: 名前で選ぶときは --name を使ってください`);
    if (flags.latest) list = list.slice(0, 1); if (flags.last) list = list.slice(0, Number(flags.last));
    if (flags.quiet) { ctx.out(list.map(one => `${one.id}\n`).join('')); return; }
    if (flags.output && flags.output !== 'table' && flags.output !== 'wide') throw new Absent(`crictl ps -o ${flags.output}: この出力の形は練習用の環境では使えません`);
    ctx.out(table([['CONTAINER', 'IMAGE', 'CREATED', 'STATE', 'NAME', 'ATTEMPT', 'POD ID', 'POD', 'NAMESPACE'], ...list.map(one => [flags['no-trunc'] ? one.id : short(one.id), short(imageId(one.c.image)), ago(k.at - one.from), one.state, one.c.name, String(one.attempt), short(sandboxOf(one.pod)), one.pod.metadata.name, one.pod.metadata.namespace!])]));
  },
  pods(ctx, k, args) {
    const { flags } = parse('pods', args);
    let list = podsOn(k, ctx.m.hostname).filter(pod => pod.status.podIP && (!flags.name || new RegExp(flags.name).test(pod.metadata.name)) && (!flags.namespace || pod.metadata.namespace === flags.namespace)).sort((a, b) => b.metadata.creationTimestamp.localeCompare(a.metadata.creationTimestamp));
    if (flags.latest) list = list.slice(0, 1); if (flags.last) list = list.slice(0, Number(flags.last));
    const state = (pod: Thing) => pod.status.phase === 'Succeeded' || pod.status.phase === 'Failed' ? 'NotReady' : 'Ready';
    if (flags.state) list = list.filter(pod => state(pod).toLowerCase() === flags.state.toLowerCase());
    if (flags.quiet) { ctx.out(list.map(pod => `${sandboxOf(pod)}\n`).join('')); return; }
    ctx.out(table([['POD ID', 'CREATED', 'STATE', 'NAME', 'NAMESPACE', 'ATTEMPT', 'RUNTIME'], ...list.map(pod => [short(sandboxOf(pod)), ago(k.at - Date.parse(pod.metadata.creationTimestamp)), state(pod), pod.metadata.name, pod.metadata.namespace!, '0', '(default)'])]));
  },
  images(ctx, k, args) {
    const { flags, rest } = parse('images', args), node = ctx.m.hostname;
    const names = [...new Set(Object.keys(k.pulled).filter(key => key.startsWith(`${node} `)).map(key => fullImage(key.slice(node.length + 1))))].filter(name => !rest[0] || name.includes(rest[0])).sort();
    if (flags.quiet) { ctx.out(names.map(name => `sha256:${imageId(name)}\n`).join('')); return; }
    ctx.out(table([['IMAGE', 'TAG', 'IMAGE ID', 'SIZE'], ...names.map(name => { const at = name.lastIndexOf(':'), mb = sizeMb(name); return [name.slice(0, at), name.slice(at + 1), short(imageId(name)), mb < 1 ? `${mb * 1000}kB` : `${mb}MB`]; })]));
  },
  async logs(ctx, k, args) {
    const { flags, rest: [id] } = parse('logs', args);
    if (!id) throw new Fatal('requires at least 1 argument');
    const one = pick(ranOn(k, ctx.m.hostname), id, 'container', 'container status of'), tail = flags.tail === undefined ? -1 : Number(flags.tail);
    const say = (lines: Box['log']) => { for (const line of lines) (byErr(one.c, line) ? ctx.err : ctx.out)(`${flags.timestamps ? `${stamped(line.at)} ` : ''}${line.text}\n`); };
    say(one.log.slice(tail >= 0 ? Math.max(0, one.log.length - tail) : 0));
    if (flags.follow && one.state === 'Running') for (let shown = one.log.length; !ctx.sh.host.instant;) { await ctx.sh.wait(0.5); cluster(ctx.m); say(one.log.slice(shown)); shown = one.log.length; }
  },
  inspect(ctx, k, args) {
    const { rest: [id] } = parse('inspect', args);
    if (!id) throw new Fatal('requires at least 1 argument');
    const one = pick(ranOn(k, ctx.m.hostname), id, 'container', 'getting the status of the container'), { pod, c } = one;
    ctx.out(`${JSON.stringify({ status: { id: one.id, metadata: { attempt: one.attempt, name: c.name }, state: one.state === 'Running' ? 'CONTAINER_RUNNING' : 'CONTAINER_EXITED', createdAt: iso(one.from), startedAt: iso(one.from), finishedAt: one.to === undefined ? '1970-01-01T00:00:00Z' : iso(one.to), exitCode: one.exit, image: { image: fullImage(c.image) }, imageRef: `sha256:${imageId(c.image)}`, reason: one.reason ?? '', message: '', labels: { 'io.kubernetes.container.name': c.name, 'io.kubernetes.pod.name': pod.metadata.name, 'io.kubernetes.pod.namespace': pod.metadata.namespace, 'io.kubernetes.pod.uid': pod.metadata.uid }, mounts: [], logPath: `/var/log/pods/${dirOf(pod)}/${c.name}/${one.attempt}.log` },
      info: { sandboxID: sandboxOf(pod), pid: (ctx.m.parts.get('kube-node') as { pids: Record<string, number> }).pids[one.id] ?? 0, config: { command: c.command ?? [], args: c.args ?? [] } } }, null, 2)}\n`);
  },
  inspectp(ctx, k, args) {
    const { rest: [id] } = parse('inspectp', args), pod = pick(podsOn(k, ctx.m.hostname).map(one => ({ id: sandboxOf(one), one })), id ?? '', 'sandbox', 'getting the status of the pod sandbox').one;
    ctx.out(`${JSON.stringify({ status: { id: sandboxOf(pod), metadata: { attempt: 0, name: pod.metadata.name, namespace: pod.metadata.namespace, uid: pod.metadata.uid }, state: 'SANDBOX_READY', createdAt: pod.metadata.creationTimestamp, network: { additionalIps: [], ip: pod.status.podIP ?? '' }, labels: pod.metadata.labels ?? {} } }, null, 2)}\n`);
  },
  async pull(ctx, k, args) {
    const { rest: [image] } = parse('pull', args);
    if (!image) throw new Fatal('Image path cannot be empty');
    await ctx.sh.wait(1.5);
    if (!imageOf(image)) {
      const why = `rpc error: code = NotFound desc = failed to pull and unpack image "${fullImage(image)}": failed to resolve reference "${fullImage(image)}": ${fullImage(image)}: not found`;
      ctx.err(`${klog(ctx.m.now(), `log.go:32] "PullImage from image service failed" err=${JSON.stringify(why)} image="${image}"`, 'E', ctx.sh.pid)}\n`);
      throw new Fatal(`pulling image: ${why}`);
    }
    k.pulled[`${ctx.m.hostname} ${image}`] = true;
    ctx.out(`Image is up to date for sha256:${imageId(image)}\n`);
  },
  stop(ctx, k, args) {
    const { rest } = parse('stop', args);
    if (!rest.length) throw new Fatal('ID cannot be empty');
    for (const id of rest) { halt(ctx, pick(ranOn(k, ctx.m.hostname), id, 'container', 'stopping the container')); ctx.out(`${id}\n`); }
  },
  // What is taken away here the kubelet makes anew, as after any other end.
  rm(ctx, k, args) {
    const { flags, rest } = parse('rm', args), list = flags.all ? ranOn(k, ctx.m.hostname) : rest.map(id => pick(ranOn(k, ctx.m.hostname), id, 'container', 'getting container status'));
    if (!flags.all && !rest.length) throw new Fatal('ID cannot be empty');
    for (const [i, one] of list.entries()) {
      const id = rest[i] ?? one.id;
      if (one.state === 'Running') { if (!flags.force) throw new Fatal(`container "${id}" is running, please stop it first`); halt(ctx, one); }
      (nodePart(ctx.m).removed ??= {})[one.id] = true;
      ctx.out(`${id}\n`);
    }
  },
  version(ctx) { ctx.out('Version:  0.1.0\nRuntimeName:  containerd\nRuntimeVersion:  2.2.1\nRuntimeApiVersion:  v1\n'); },
};
programs({
  async crictl(ctx, args) {
    const at = args[0] === '--version' || args[0] === '-v';
    if (at) { ctx.out('crictl version v1.37.0\n'); return 0; }
    try {
      const { flags, rest: [word, ...more] } = parse('', args), name = ({ image: 'images', img: 'images', p: 'pods' } as Record<string, string>)[word] ?? word;
      if (!name || flags.help) { ctx.out(`練習用の crictl で使えるもの: ${Object.keys(COMMANDS).join('、')}\n`); return 0; }
      const run = COMMANDS[name];
      if (!run) throw new Absent(`crictl ${name}: このサブコマンドは練習用の環境では使えません（使えるもの: ${Object.keys(COMMANDS).join('、')}）`);
      const k = cluster(ctx.m), where = (flags['runtime-endpoint'] ?? /^runtime-endpoint:\s*"?([^\s"]+)/m.exec(ctx.m.text('/etc/crictl.yaml'))?.[1] ?? `unix://${SOCKET}`).replace(/^unix:\/\//, '').replace(/^\/var\/run\//, '/run/');
      const cannot = (why: string) => new Fatal(`validate service connection: validate CRI v1 runtime API for endpoint "unix://${where}": ${why}`), mute = noRuntime(ctx.m, where);
      if (ctx.m.fs.has(where) && ctx.sh.cred.uid !== 0) throw cannot(`rpc error: code = Unavailable desc = connection error: desc = "transport: Error while dialing: dial unix ${where}: connect: permission denied"`);
      if (mute) throw cannot(mute);
      return await run(ctx, k ?? ({ at: ctx.m.now(), things: [], pulled: {} } as unknown as Cluster), more) ?? 0;
    } catch (error) {
      if (error instanceof Absent) { ctx.err(`${error.message}\n`); return 2; }
      if (error instanceof Fatal) { ctx.err(`FATA[0000] ${error.message} \n`); return 1; }
      throw error;
    }
  },
  kubelet(ctx, args) { if (args[0] === '--version') { ctx.out(`Kubernetes ${versionOn(ctx.m, 'kubelet')}\n`); return 0; } ctx.err('kubelet: systemd から動かしてください（sudo systemctl start kubelet）。手で動かすことは、練習用の環境ではできません\n'); return 2; },
  containerd(ctx, args) { return containerd(ctx, args); },
  runc(ctx) { ctx.err('runc: このコマンドは練習用の環境では使えません\n'); return 2; },
});
// Set by ./kubeadm.ts: `containerd config default`.
export let containerd: (ctx: Ctx, args: string[]) => number = ctx => { ctx.err('containerd: このコマンドは練習用の環境では使えません\n'); return 2; };
export const setContainerd = (run: typeof containerd) => { containerd = run; };
