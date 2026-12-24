// kubectl for the practice cluster (./cluster.ts). What it prints follows the real one's (1.37) as far as the lessons use it; an option or a
// kind that it does not have here is told in Japanese, never passed over.
import type { Ctx } from '../shell/shell.ts';
import { FsError } from '../shell/vfs.ts';
import { all, apiVersion, cluster, endpoints, envOf, fetchPage, find, findKind, isReady, KINDS, matches, remove, resolve, revision, step, VERSION, type Cluster, type Kind, type Spec, type Thing } from './cluster.ts';
import { plainThing, put, readThing, Refused } from './manifest.ts';
import { describe, eventTable, getTable, jsonPath, kindOf, refOf, slices, table } from './print.ts';
import { readYaml, writeYaml, YamlError, type Obj, type Value } from './yaml.ts';

const SHORT: Record<string, string> = { n: 'namespace', A: 'all-namespaces', o: 'output', l: 'selector', f: 'filename', w: 'watch', c: 'container', p: 'previous', i: 'stdin', t: 'tty', r: 'recursive', L: 'label-columns' };
// Options that take a value; the others stand alone.
export const VALUED = new Set('namespace output selector filename container image port replicas type name target-port node-port labels env restart timeout for tail to-revision revision dry-run cascade grace-period from-literal from-file context current-replicas sort-by command-text record-text tcp clusterip field-selector since requests limits overrides'.split(' '));
export const ALONE = new Set('all-namespaces watch previous stdin tty rm all show-labels no-headers force wait now overwrite follow command save-config recursive record current help list client short quiet server-side ignore-not-found'.split(' '));
interface Args { words: string[]; flags: Record<string, string[]>; rest: string[] | null }
function parse(args: string[]): Args {
  const out: Args = { words: [], flags: {}, rest: null };
  const set = (name: string, value: string) => { (out.flags[name] ??= []).push(value); };
  for (let i = 0; i < args.length; i++) {
    const word = args[i];
    if (word === '--') { out.rest = args.slice(i + 1); break; }
    if (word.startsWith('--')) {
      const [name, ...given] = word.slice(2).split('='), value = given.join('=');
      if (given.length) { if (!VALUED.has(name) && !ALONE.has(name)) throw unknown(word); set(name, value); }
      else if (name === 'dry-run') set(name, 'client');
      else if (ALONE.has(name)) set(name, 'true');
      else if (VALUED.has(name)) { if (++i >= args.length) throw new Refused(`error: flag needs an argument: ${word}`); set(name, args[i]); }
      else throw unknown(word);
    } else if (/^-\w/.test(word)) {
      for (let j = 1; j < word.length; j++) {
        const name = word[j] === 'f' && out.words[0] === 'logs' ? 'follow' : word[j] === 'r' && out.words[0] === 'create' ? 'replicas' : SHORT[word[j]];
        if (!name) throw unknown(`-${word[j]}`);
        if (ALONE.has(name)) { set(name, 'true'); continue; }
        const value = word.slice(j + 1).replace(/^=/, '') || args[++i];
        if (value === undefined) throw new Refused(`error: flag needs an argument: '${word[j]}' in ${word}`);
        set(name, value); break;
      }
    } else out.words.push(word);
  }
  return out;
}
class Unknown extends Error {}
const unknown = (word: string) => new Unknown(`${word}: このオプションは練習用の環境では使えません`);

export interface Call extends Args { ctx: Ctx; k: Cluster; ns: string; flag: (name: string) => string | undefined; on: (name: string) => boolean;
  // Set by `get`, which shows what there is and then tells what is not.
  missing?: string[] }
export const notFound = (kind: Kind, name: string) => new Refused(`Error from server (NotFound): ${kind.plural}${kind.group ? `.${kind.group}` : ''} "${name}" not found`);
export const kindFor = (word: string): Kind => {
  const kind = findKind(word);
  if (kind) return kind;
  if (/^(ep|endpoints?)$/.test(word)) return KINDS.find(one => one.kind === 'EndpointSlice')!;
  if (/^(sts|statefulsets?|ds|daemonsets?|jobs?|cj|cronjobs?|ing|ingress(es)?|netpol|networkpolic(y|ies)|pvc?|persistentvolume(claim)?s?|sc|storageclass(es)?|roles?|rolebindings?|clusterroles?|clusterrolebindings?|sa|serviceaccounts?|hpa|gateways?|httproutes?|crds?)$/.test(word)) throw new Refused(`${word}: この種類は、練習用の環境ではまだ使えません`);
  throw new Refused(`error: the server doesn't have a resource type "${word}"`);
};
const allOf = (k: Cluster, kind: Kind, namespace?: string) => (kind.kind === 'EndpointSlice' ? slices(k, namespace) : all(k, kind.kind, namespace)).sort((a, b) => (a.metadata.namespace ?? '').localeCompare(b.metadata.namespace ?? '') || (a.metadata.name < b.metadata.name ? -1 : 1));
const selectorOf = (text: string) => (t: Thing) => text.split(',').every(part => {
  const m = /^([^=!]+)(==|=|!=)(.*)$/.exec(part.trim()), { labels = {} } = t.metadata;
  if (!m) return part.startsWith('!') ? !(part.slice(1) in labels) : part in labels;
  return m[2] === '!=' ? labels[m[1]] !== m[3] : labels[m[1]] === m[3];
});
// The objects that words name: "pods", "pod a b", "deploy/web svc/web", "pods,svc", with -l, --all, -f.
export async function named(c: Call, words: string[], { every = false } = {}): Promise<{ kind: Kind; things: Thing[]; asked: boolean }[]> {
  const { k, ns } = c, scope = c.on('all-namespaces') ? undefined : ns;
  if (c.flags.filename) return (await manifests(c)).map(({ kind, thing }) => { const t = find(k, kind.kind, thing.metadata.name, thing.metadata.namespace); if (!t) throw notFound(kind, thing.metadata.name); return { kind, things: [t], asked: true }; });
  if (!words.length) throw new Refused('error: You must specify the type of resource to get. Use "kubectl api-resources" for a complete list of supported resources.');
  const get = (kind: Kind, name: string) => { const t = allOf(k, kind, ns).find(one => one.metadata.name === name || (kind.kind === 'EndpointSlice' && one.metadata.labels?.['kubernetes.io/service-name'] === name)); if (!t) throw notFound(kind, name); return t; };
  if (words[0].includes('/')) return words.map(word => { const [type, name] = word.split('/'); if (!name) throw new Refused('error: arguments in resource/name form must have a single resource and name'); const kind = kindFor(type); return { kind, things: [get(kind, name)], asked: true }; });
  const kinds = words[0] === 'all' ? ['Pod', 'Service', 'Deployment', 'ReplicaSet'].map(name => KINDS.find(one => one.kind === name)!) : words[0].split(',').map(kindFor), names = words.slice(1), selector = c.flag('selector');
  if (names.length) {
    const things: Thing[] = [];
    for (const name of names) { try { things.push(get(kinds[0], name)); } catch (error) { if (!c.missing || !(error instanceof Refused) || names.length === 1) throw error; c.missing.push(error.message); } }
    if (!things.length) throw new Refused(c.missing!.join('\n'));
    return [{ kind: kinds[0], things, asked: true }];
  }
  if (every && !selector && !c.on('all') && words[0] !== 'all') throw new Refused('error: resource(s) were provided, but no name was specified');
  return kinds.map(kind => ({ kind, things: allOf(k, kind, scope).filter(selector ? selectorOf(selector) : () => true), asked: false }));
}
export async function manifests(c: Call) {
  const { ctx } = c, { m, sh } = ctx, texts: [string, string][] = [];
  for (const path of c.flags.filename.flatMap(one => one.split(','))) {
    if (path === '-') { texts.push(['STDIN', await ctx.in.all()]); continue; }
    if (/^https?:/.test(path)) throw new Refused(`${path}: 練習用の環境からは、外のサイトのファイルを取ってこられません`);
    const node = m.fs.has(path, sh.cred, sh.cwd);
    if (!node) throw new Refused(`error: the path "${path}" does not exist`);
    if (node.type === 'd') texts.push(...m.fs.list(node).filter(name => /\.(ya?ml|json)$/.test(name)).map(name => [`${path.replace(/\/$/, '')}/${name}`, m.fs.read(`${path}/${name}`, sh.cred, sh.cwd)] as [string, string]));
    else texts.push([path, m.fs.read(path, sh.cred, sh.cwd)]);
  }
  const out = texts.flatMap(([from, text]) => {
    let docs: Value[];
    try { docs = readYaml(text); } catch (error) { if (error instanceof YamlError) throw new Refused(`error: error parsing ${from}: error converting YAML to JSON: ${error.message}`); throw error; }
    return docs.map(doc => readThing(doc, from, c.ns));
  });
  if (!out.length) throw new Refused('error: no objects passed to apply');
  return out;
}
function print(c: Call, groups: { kind: Kind; things: Thing[]; asked?: boolean }[]) {
  const { ctx, k } = c, how = c.flag('output') ?? '', things = groups.flatMap(g => g.things);
  if (how === 'name') { ctx.out(things.map(t => `${refOf(t)}\n`).join('')); return; }
  if (how === 'yaml' || how === 'json' || how.startsWith('jsonpath=')) {
    const one = things.length === 1 && groups[0].asked, value: Obj = one ? plainThing(things[0]) : { apiVersion: 'v1', items: things.map(plainThing), kind: 'List', metadata: { resourceVersion: '' } };
    ctx.out(how === 'yaml' ? writeYaml(value) : how === 'json' ? `${JSON.stringify(sorted(value), null, 4)}\n` : jsonPath(how.slice(9), value));
    return;
  }
  if (how && how !== 'wide') throw new Refused(`-o ${how}: この出力の形は練習用の環境では使えません（wide、yaml、json、name、jsonpath が使えます）`);
  const full = groups.filter(g => g.things.length), everywhere = c.on('all-namespaces');
  if (!full.length) { ctx.err(everywhere || !groups[0].kind.namespaced ? 'No resources found\n' : `No resources found in ${c.ns} namespace.\n`); return; }
  ctx.out(full.map(g => getTable(k, g.kind, g.things, { wide: how === 'wide', everywhere, labels: c.on('show-labels'), prefix: groups.length > 1, header: !c.on('no-headers') })).join('\n'));
}
const sorted = (value: Value): Value => Array.isArray(value) ? value.map(sorted) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, sorted(value[key])])) : value;
// Looks again and again until it holds; false when the time is up.
export async function until(c: Call, seconds: number, holds: () => boolean): Promise<boolean> {
  for (let left = seconds; ; left -= 0.5) { cluster(c.ctx.m); if (holds()) return true; if (left <= 0) return false; await c.ctx.sh.wait(0.5); }
}
export const seconds = (text: string | undefined, otherwise: number) => { const m = /^(\d+)(ms|s|m|h)?$/.exec(text ?? ''); return m ? Number(m[1]) * ({ ms: 0.001, s: 1, m: 60, h: 3600 }[m[2] ?? 's'] ?? 1) : otherwise; };

// `kubectl create <type>` of a kind that a family adds: gets the words after the type.
export const CREATE: Record<string, (c: Call, words: string[]) => Promise<void> | void> = {};
// Programs inside a container that a family adds: true or a status when it answered.
export const INSIDE: Record<string, (c: Call, pod: Thing, args: string[]) => Promise<number | null> | number | null> = {};
// Makes an object that a command describes with its options, or only shows it (--dry-run=client -o yaml).
export function make(c: Call, thing: Obj, said = 'created') {
  const read = readThing(thing, 'STDIN', c.ns), dry = c.flag('dry-run');
  if (dry && dry !== 'none') {
    const { ctx } = c;
    if (c.flag('output') === 'yaml') { const shown = structuredClone(thing); shown.metadata = { ...(shown.metadata as Obj), ...(c.flag('namespace') && { namespace: c.ns }) }; ctx.out(writeYaml(shown)); return null; }
    put(c.k, read, 'create', true);
    ctx.out(`${refOf(read.thing)} ${said} (${dry === 'server' ? 'server dry run' : 'dry run'})\n`);
    return null;
  }
  put(c.k, read, 'create');
  if (c.flag('output')) print(c, [{ kind: read.kind, things: [read.thing], asked: true }]); else c.ctx.out(`${refOf(read.thing)} ${said}\n`);
  return read.thing;
}
export const pairs = (list: string[] = []) => Object.fromEntries(list.flatMap(one => one.split(',')).map(one => { const at = one.indexOf('='); if (at < 1) throw new Refused(`error: invalid argument "${one}": expected key=value`); return [one.slice(0, at), one.slice(at + 1)]; }));

export const COMMANDS: Record<string, (c: Call) => Promise<number | void>> = {
  async get(c) {
    const { ctx, k } = c, [first] = c.words;
    if (first && /^(ev|events?)$/.test(first)) { const text = eventTable(k, c.on('all-namespaces') ? undefined : c.ns); if (text) ctx.out(text); else ctx.err(`No resources found in ${c.ns} namespace.\n`); return; }
    if (first && /^(ep|endpoints?)$/.test(first)) {
      ctx.err('Warning: v1 Endpoints is deprecated in v1.33+; use discovery.k8s.io/v1 EndpointSlice\n');
      const services = c.words[1] ? [find(k, 'Service', c.words[1], c.ns)] : allOf(k, kindFor('svc'), c.ns);
      if (!services[0]) throw new Refused(`Error from server (NotFound): endpoints "${c.words[1]}" not found`);
      ctx.out(table([['NAME', 'ENDPOINTS'], ...services.map(s => [s!.metadata.name, endpoints(k, s!).join(',') || '<none>'])]));
      return;
    }
    if (c.flags.filename) { print(c, await named(c, [])); return; }
    if (!c.on('watch')) {
      let groups;
      c.missing = [];
      try { groups = await named(c, c.words); } catch (error) { if (c.on('ignore-not-found')) return; throw error; }
      print(c, groups);
      if (c.missing.length) throw new Refused(c.missing.join('\n'));
      return;
    }
    // One line for each change, until Ctrl+C.
    const seen = new Map<string, string>();
    for (let header = true; ; await ctx.sh.wait(0.5)) {
      cluster(ctx.m);
      const { kind, things } = (await named(c, c.words))[0], show = (t: Thing) => getTable(k, kind, [t], { wide: c.flag('output') === 'wide', header: false }).trimEnd();
      const changed = things.filter(t => { const line = show(t).replace(/\s\S+$/, '').replace(/\(.*?\)/, ''), had = seen.get(t.metadata.name); seen.set(t.metadata.name, line); return had !== line; });
      if (changed.length) { const text = getTable(k, kind, changed, { wide: c.flag('output') === 'wide' }); ctx.out(header ? text : text.slice(text.indexOf('\n') + 1)); header = false; }
    }
  },
  async events(c) {
    const about = c.flag('for')?.replace(/^(po|pods)\//, 'pod/').replace(/^(deploy|deployments)\//, 'deployment/').replace(/^(svc|services)\//, 'service/'), text = eventTable(c.k, c.on('all-namespaces') ? undefined : c.ns, about);
    if (text) c.ctx.out(text); else c.ctx.err(`No events found in ${c.ns} namespace.\n`);
  },
  async describe(c) {
    if (c.words.length === 1 && !c.words[0].includes('/')) { const kind = kindFor(c.words[0]), things = allOf(c.k, kind, c.ns).filter(c.flag('selector') ? selectorOf(c.flag('selector')!) : () => true); if (!things.length) { c.ctx.err(`No resources found in ${c.ns} namespace.\n`); return; } c.ctx.out(things.map(t => describe(c.k, t)).join('\n\n')); return; }
    c.ctx.out((await named(c, c.words)).flatMap(g => g.things).map(t => describe(c.k, t)).join('\n\n'));
  },
  async apply(c) {
    if (!c.flags.filename) throw new Refused('error: must specify one of -f and -k');
    const dry = c.flag('dry-run');
    for (const read of await manifests(c)) { const what = put(c.k, read, 'apply', !!dry && dry !== 'none'); c.ctx.out(`${refOf(read.thing)} ${what}${dry && dry !== 'none' ? dry === 'server' ? ' (server dry run)' : ' (dry run)' : ''}\n`); }
  },
  async replace(c) { for (const read of await manifests(c)) { if (!find(c.k, read.kind.kind, read.thing.metadata.name, read.thing.metadata.namespace)) throw notFound(read.kind, read.thing.metadata.name); put(c.k, read, 'replace'); c.ctx.out(`${refOf(read.thing)} replaced\n`); } },
  async create(c) {
    if (c.flags.filename) { for (const read of await manifests(c)) { put(c.k, read, 'create'); c.ctx.out(`${refOf(read.thing)} created\n`); } return; }
    const [type, ...words] = c.words, name = words.at(-1);
    if (!type) throw new Refused('error: must specify one of -f and -k');
    if (!name) throw new Refused('error: exactly one NAME is required, got 0');
    const { ctx } = c, most = /^(secret|svc|service)$/.test(type) ? 2 : 1;
    if (words.length > most) throw new Refused(`error: exactly one NAME is required, got ${words.length - most + 1}`);
    if (CREATE[type]) await CREATE[type](c, words);
    else if (/^deploy(ment)?s?$/.test(type)) {
      const image = c.flag('image');
      if (!image) throw new Refused('error: required flag(s) "image" not set');
      const port = c.flag('port'), box = { image, name: image.replace(/^.*\//, '').replace(/[:@].*$/, ''), resources: {}, ...(port && { ports: [{ containerPort: Number(port) }] }), ...(c.rest && { command: c.rest }) };
      make(c, { apiVersion: 'apps/v1', kind: 'Deployment', metadata: { labels: { app: name }, name }, spec: { replicas: Number(c.flag('replicas') ?? 1), selector: { matchLabels: { app: name } }, strategy: {}, template: { metadata: { labels: { app: name } }, spec: { containers: [box] } } }, status: {} });
    } else if (/^(ns|namespace)$/.test(type)) make(c, { apiVersion: 'v1', kind: 'Namespace', metadata: { name } });
    else if (/^(cm|configmap|secret)$/.test(type)) {
      const secret = type === 'secret';
      if (secret && words[0] !== 'generic') throw new Refused(`secret ${words[0]}: 練習用の環境で作れるのは generic だけです`);
      const files = Object.fromEntries((c.flags['from-file'] ?? []).map(one => { const m = /^(?:([^=]+)=)?(.+)$/.exec(one)!; return [m[1] ?? m[2].replace(/^.*\//, ''), ctx.m.fs.read(m[2], ctx.sh.cred, ctx.sh.cwd)]; }));
      const data = { ...pairs((c.flags['from-literal'] ?? []).map(one => one.replace(/,/g, '\u0000'))), ...files } as Record<string, string>;
      for (const key of Object.keys(data)) data[key] = data[key].replace(/\0/g, ',');
      make(c, secret ? { apiVersion: 'v1', data: Object.fromEntries(Object.entries(data).map(([key, value]) => [key, btoa(value)])), kind: 'Secret', metadata: { name }, type: 'Opaque' } : { apiVersion: 'v1', data, kind: 'ConfigMap', metadata: { name } });
    } else if (/^(svc|service)$/.test(type)) {
      const kinds: Record<string, string> = { clusterip: 'ClusterIP', nodeport: 'NodePort', loadbalancer: 'LoadBalancer' }, [port, target] = (c.flag('tcp') ?? '').split(':');
      if (!kinds[words[0]] || !port) throw new Refused('error: Must specify a type and --tcp=port:targetPort');
      make(c, { apiVersion: 'v1', kind: 'Service', metadata: { labels: { app: name }, name }, spec: { ports: [{ name: `${port}-${target ?? port}`, port: Number(port), protocol: 'TCP', targetPort: Number(target ?? port) }], selector: { app: name }, type: kinds[words[0]] } });
    } else throw new Refused(`create ${type}: 練習用の環境ではまだ使えません`);
  },
  async run(c) {
    const { ctx, k } = c, [name, ...more] = c.words, image = c.flag('image');
    if (!name) throw new Refused('error: NAME is required for run');
    if (!image) throw new Refused('error: required flag(s) "image" not set');
    const words = c.rest ?? more, port = c.flag('port'), restart = c.flag('restart') ?? 'Always';
    const box: Obj = { image, name, resources: {}, ...(port && { ports: [{ containerPort: Number(port) }] }), ...(c.flags.env && { env: Object.entries(pairs(c.flags.env)).map(([key, value]) => ({ name: key, value })) }), ...(words.length && { [c.on('command') ? 'command' : 'args']: words }) };
    const thing: Obj = { apiVersion: 'v1', kind: 'Pod', metadata: { labels: c.flags.labels ? pairs(c.flags.labels) : { run: name }, name }, spec: { containers: [box], dnsPolicy: 'ClusterFirst', restartPolicy: restart }, status: {} };
    if (!c.on('stdin') || !words.length) { if (c.on('stdin')) throw new Refused(`kubectl run -it は、練習用の環境では -- のあとにコマンドを1つ書いてください（例: -- wget -qO- web）`); make(c, thing); return; }
    // Attached: what the command prints comes here, and with --rm the pod goes away after it.
    const read = readThing({ ...thing, spec: { ...(thing.spec as Obj), containers: [{ ...box, args: ['sleep', '3600'], command: undefined as never }] } }, 'STDIN', c.ns);
    put(k, read, 'create');
    const up = await until(c, 60, () => isReady(read.thing));
    const status = up ? await inside(c, read.thing, words) : 1;
    if (!up) ctx.err('error: timed out waiting for the condition\n');
    if (c.on('rm')) { k.things = k.things.filter(t => t !== read.thing); ctx.out(`pod "${name}" deleted from ${c.ns} namespace\n`); }
    return status;
  },
  async expose(c) {
    const { things: [t] } = (await named(c, c.words))[0], port = c.flag('port') ?? t.spec.template?.spec.containers[0].ports?.[0]?.containerPort ?? t.spec.containers?.[0].ports?.[0]?.containerPort;
    if (!port) throw new Refused("error: couldn't find port via --port flag or introspection\nSee 'kubectl expose -h' for help and examples");
    const selector = t.kind === 'Pod' ? t.metadata.labels : t.kind === 'Service' ? t.spec.selector : t.spec.selector.matchLabels, target = c.flag('target-port') ?? String(port);
    const name = c.flag('name') ?? t.metadata.name, type = c.flag('type');
    make(c, { apiVersion: 'v1', kind: 'Service', metadata: { ...(t.metadata.labels && { labels: t.metadata.labels }), name }, spec: { ports: [{ port: Number(port), protocol: 'TCP', targetPort: /^\d+$/.test(target) ? Number(target) : target }], selector: selector as Obj, ...(type && { type }) } }, 'exposed');
  },
  async scale(c) {
    const to = c.flag('replicas');
    if (to === undefined || !/^\d+$/.test(to)) throw new Refused('error: required flag(s) "replicas" not set');
    for (const { kind, things } of await named(c, c.words, { every: true })) for (const t of things) { if (!['Deployment', 'ReplicaSet'].includes(kind.kind)) throw new Refused('Error from server (NotFound): the server could not find the requested resource'); t.spec.replicas = Number(to); step(c.k); c.ctx.out(`${refOf(t)} scaled\n`); }
  },
  async set(c) {
    const [what, ...words] = c.words;
    if (what !== 'image') throw new Refused(`set ${what ?? ''}: 練習用の環境では set image だけが使えます`);
    const at = words.findIndex(word => word.includes('=')), images = pairs(words.slice(at));
    if (at < 1) throw new Refused('error: at least one image update is required');
    for (const { kind, things } of await named(c, words.slice(0, at))) for (const t of things) {
      const spec = kind.kind === 'Pod' ? t.spec : t.spec.template.spec, before = JSON.stringify(spec);
      for (const [name, image] of Object.entries(images)) { const box = spec.containers.filter(one => one.name === name || name === '*'); if (!box.length) throw new Refused(`error: unable to find container named "${name}"`); for (const one of box) one.image = image; }
      if (JSON.stringify(spec) === before) continue;
      if (kind.kind === 'Pod') for (const box of t.run?.containers ?? []) Object.assign(box, { state: 'waiting', reason: 'ContainerCreating', since: c.k.at, exit: undefined, ready: false });
      step(c.k);
      c.ctx.out(`${refOf(t)} image updated\n`);
    }
  },
  async rollout(c) {
    const { ctx, k } = c, [what, ...words] = c.words;
    if (!['status', 'history', 'undo', 'restart', 'pause', 'resume'].includes(what)) throw new Refused(`rollout ${what ?? ''}: status、history、undo、restart、pause、resume のどれかを書いてください`);
    const { kind, things: [d] } = (await named(c, words))[0], ref = refOf(d), { name } = d.metadata;
    if (kind.kind !== 'Deployment') throw new Refused(`error: ${kind.plural} "${name}" ${what} is not supported`);
    const sets = () => all(k, 'ReplicaSet', c.ns).filter(rs => rs.metadata.ownerReferences?.[0].uid === d.metadata.uid).sort((a, b) => revision(a) - revision(b));
    if (what === 'status') {
      let said = '';
      const done = await until(c, seconds(c.flag('timeout'), 600), () => {
        const { replicas = 0, updatedReplicas = 0, availableReplicas = 0 } = d.status, want = d.spec.replicas;
        const line = updatedReplicas < want ? `Waiting for deployment "${name}" rollout to finish: ${updatedReplicas} out of ${want} new replicas have been updated...` : replicas > updatedReplicas ? `Waiting for deployment "${name}" rollout to finish: ${replicas - updatedReplicas} old replicas are pending termination...` : availableReplicas < updatedReplicas ? `Waiting for deployment "${name}" rollout to finish: ${availableReplicas} of ${updatedReplicas} updated replicas are available...` : '';
        if (line && line !== said) ctx.out(`${said = line}\n`);
        return !line;
      });
      if (!done) throw new Refused(c.flag('timeout') ? 'error: timed out waiting for the condition' : `error: deployment "${name}" exceeded its progress deadline`);
      ctx.out(`deployment "${name}" successfully rolled out\n`);
      return;
    }
    if (what === 'history') {
      const one = c.flag('revision');
      if (one) { const rs = sets().find(set => revision(set) === Number(one)); if (!rs) throw new Refused(`error: unable to find the specified revision`); ctx.out(`${ref} with revision #${one}\n${describe(k, rs).replace(/^[\s\S]*?(?=Pod Template:)/, '').replace(/^Events:[\s\S]*/m, '')}\n`); return; }
      ctx.out(`${ref} \nREVISION  CHANGE-CAUSE\n${sets().map(rs => `${String(revision(rs)).padEnd(10)}${rs.metadata.annotations?.['kubernetes.io/change-cause'] ?? '<none>'}\n`).join('')}\n`);
      return;
    }
    if (what === 'undo') {
      const list = sets(), to = Number(c.flag('to-revision') ?? 0), rs = to ? list.find(set => revision(set) === to) : list.at(-2);
      if (!rs) throw new Refused(to ? `error: unable to find specified revision ${to} in history` : `error: no rollout history found for deployment "${name}"`);
      if (rs === list.at(-1)) { ctx.out(`${ref} skipped rollback (current template already matches revision ${to})\n`); return; }
      const { template } = structuredClone(rs.spec);
      delete template.metadata.labels!['pod-template-hash'];
      d.spec.template = template;
      step(k); ctx.out(`${ref} rolled back\n`);
      return;
    }
    if (what === 'restart') { d.spec.template.metadata = { ...d.spec.template.metadata, annotations: { ...d.spec.template.metadata.annotations, 'kubectl.kubernetes.io/restartedAt': new Date(k.at).toISOString() } }; step(k); ctx.out(`${ref} restarted\n`); return; }
    if (Boolean(d.spec.paused) === (what === 'pause')) throw new Refused(`error: ${kind.plural}.apps "${name}" is ${what === 'pause' ? 'already' : 'not'} paused`);
    if (what === 'pause') d.spec.paused = true; else delete d.spec.paused;
    step(k); ctx.out(`${ref} ${what}d\n`);
  },
  async delete(c) {
    const { ctx, k } = c;
    let groups;
    try { groups = await named(c, c.words, { every: true }); } catch (error) { if (c.on('ignore-not-found')) return; throw error; }
    const things = groups.flatMap(g => g.things).filter(t => k.things.includes(t));
    if (!things.length) { ctx.err('No resources found\n'); return; }
    for (const t of things) {
      if (t.kind === 'Namespace' && ['default', 'kube-system', 'kube-public'].includes(t.metadata.name)) throw new Refused(`Error from server (Forbidden): namespaces "${t.metadata.name}" is forbidden: this namespace may not be deleted`);
      if (['Node', 'EndpointSlice'].includes(t.kind)) throw new Refused(`${t.kind.toLowerCase()} の削除は、練習用の環境ではまだ使えません`);
      remove(k, t);
      if (t.kind === 'Pod' && (c.on('now') || c.on('force') || c.flag('grace-period')) && t.run) t.run.gone = k.at + (c.on('force') ? 0 : Number(c.flag('grace-period') ?? 1) * 1000);
      ctx.out(`${refOf(t).replace('/', ' "')}" ${c.on('force') ? 'force ' : ''}deleted${t.metadata.namespace ? ` from ${t.metadata.namespace} namespace` : ''}\n`);
    }
    if (c.flag('wait') !== 'false') await until(c, 60, () => !things.some(t => k.things.includes(t)));
  },
  async logs(c) {
    const { ctx, k } = c, word = c.words[0], selector = c.flag('selector');
    if (!word && !selector) throw new Refused("error: expected 'logs [-f] [-p] (POD | TYPE/NAME) [-c CONTAINER]'.\nPOD or TYPE/NAME is a required argument for the logs command\nSee 'kubectl logs -h' for help and examples");
    const pods = selector ? all(k, 'Pod', c.ns).filter(selectorOf(selector)) : [podOf(c, word)];
    for (const pod of pods) {
      const want = c.flag('container') ?? c.words[1], at = want ? pod.spec.containers.findIndex(one => one.name === want) : 0;
      if (at < 0) throw new Refused(`error: container ${want} is not valid for pod ${pod.metadata.name}`);
      if (!want && pod.spec.containers.length > 1) ctx.err(`Defaulted container "${pod.spec.containers[0].name}" out of: ${pod.spec.containers.map(one => one.name).join(', ')}\n`);
      const box = pod.run?.containers[at];
      if (!pod.spec.nodeName || !box) throw new Refused(`Error from server (BadRequest): pod ${pod.metadata.name} does not have a host assigned`);
      if (box.state === 'waiting' && !box.last) throw new Refused(`Error from server (BadRequest): container "${pod.spec.containers[at].name}" in pod "${pod.metadata.name}" is waiting to start: ${box.reason === 'ImagePullBackOff' || box.reason === 'ErrImagePull' ? "trying and failing to pull image" : box.reason}`);
      if (c.on('previous') && !box.old.length && !box.restarts) throw new Refused(`Error from server (BadRequest): previous terminated container "${pod.spec.containers[at].name}" in pod "${pod.metadata.name}" not found`);
      const lines = c.on('previous') ? box.old : box.log, tail = Number(c.flag('tail') ?? (selector ? 10 : -1));
      ctx.out(lines.slice(tail >= 0 ? Math.max(0, lines.length - tail) : 0).map(line => `${line.text}\n`).join(''));
      if (c.on('follow') && box.state === 'running') { let shown = box.log.length; while (box.state === 'running') { await ctx.sh.wait(0.5); cluster(ctx.m); ctx.out(box.log.slice(shown).map(line => `${line.text}\n`).join('')); shown = box.log.length; } }
    }
  },
  async exec(c) {
    const words = c.rest ?? c.words.slice(1);
    if (!c.words[0]) throw new Refused('error: pod, type/name or --filename must be specified');
    if (!words.length) throw new Refused('error: you must specify at least one command for the container');
    const pod = podOf(c, c.words[0]);
    if (!isReady(pod)) throw new Refused(pod.run?.containers[0].state === 'running' ? 'error: pod is being deleted' : `error: Internal error occurred: unable to upgrade connection: container not found ("${pod.spec.containers[0].name}")`);
    return inside(c, pod, words);
  },
  async label(c) {
    const at = c.words.findIndex((word, i) => i > 0 && (word.includes('=') || word.endsWith('-'))), changes = c.words.slice(at);
    if (at < 1) throw new Refused('error: at least one label update is required');
    for (const { things } of await named(c, c.words.slice(0, at), { every: true })) for (const t of things) {
      const labels = { ...t.metadata.labels };
      for (const change of changes) {
        const [key, value] = change.split('=');
        if (value === undefined) { delete labels[key.slice(0, -1)]; continue; }
        if (key in labels && labels[key] !== value && !c.on('overwrite')) throw new Refused(`error: '${key}' already has a value (${labels[key]}), and --overwrite is false`);
        labels[key] = value;
      }
      const off = changes.every(change => !change.includes('=')), same = JSON.stringify(labels) === JSON.stringify(t.metadata.labels ?? {});
      t.metadata.labels = labels; step(c.k);
      c.ctx.out(`${refOf(t)} ${same ? 'not labeled' : off ? 'unlabeled' : 'labeled'}\n`);
    }
  },
  async edit(c) {
    const { ctx } = c, { kind, things: [t] } = (await named(c, c.words))[0], path = `/tmp/kubectl-edit-${c.k.made + 1000}.yaml`, shown = plainThing(t);
    delete (shown.metadata as Obj).ownerReferences;
    const annotations = (shown.metadata as Obj).annotations as Obj | undefined;
    if (annotations) delete annotations['kubectl.kubernetes.io/last-applied-configuration'];
    const text = `# Please edit the object below. Lines beginning with a '#' will be ignored,\n# and an empty file will abort the edit. If an error occurs while saving this file will be\n# reopened with the relevant failures.\n#\n${writeYaml(shown)}`;
    ctx.m.fs.write(path, text, ctx.sh.cred);
    await ctx.sh.invoke([ctx.sh.get('KUBE_EDITOR') ?? ctx.sh.get('EDITOR') ?? 'vi', path]);
    const now = ctx.m.fs.read(path, ctx.sh.cred);
    if (now === text) { ctx.out('Edit cancelled, no changes made.\n'); return; }
    let doc: Value;
    try { [doc] = readYaml(now); } catch (error) { throw new Refused(`error: ${(error as Error).message}\nA copy of your changes has been stored to "${path}"\nerror: Edit cancelled, no valid changes were saved.`); }
    put(c.k, { ...readThing(doc, path, c.ns), kind }, 'replace');
    ctx.m.fs.unlink(path, ctx.sh.cred);
    ctx.out(`${refOf(t)} edited\n`);
  },
  async wait(c) {
    const how = c.flag('for') ?? '', m = /^condition=(\w+)$/i.exec(how), groups = await named(c, c.words), things = groups.flatMap(g => g.things);
    if (!m && how !== 'delete') throw new Refused(`--for=${how}: 練習用の環境では condition=Ready、condition=Available、delete が使えます`);
    const good = (t: Thing) => how === 'delete' ? !c.k.things.includes(t) : t.kind === 'Pod' ? isReady(t) : t.kind === 'Deployment' ? (t.status.availableReplicas ?? 0) >= t.spec.replicas : true;
    if (!things.length) throw new Refused('error: no matching resources found');
    const ok = await until(c, seconds(c.flag('timeout'), 30), () => things.every(good));
    for (const t of things) if (good(t)) c.ctx.out(`${refOf(t)} condition met\n`); else c.ctx.err(`error: timed out waiting for the condition on ${kindOf(t).plural}/${t.metadata.name}\n`);
    return ok ? 0 : 1;
  },
  async config(c) {
    const { ctx, k } = c, [what] = c.words;
    if (what === 'current-context') ctx.out('practice\n');
    else if (what === 'set-context') { if (c.flag('namespace')) k.namespace = c.flag('namespace')!; ctx.out('Context "practice" modified.\n'); }
    else if (what === 'get-contexts') ctx.out(`CURRENT   NAME       CLUSTER    AUTHINFO   NAMESPACE\n*         practice   practice   student    ${k.namespace === 'default' ? '' : k.namespace}`.trimEnd() + '\n');
    else throw new Refused(`config ${what ?? ''}: 練習用の環境では current-context、get-contexts、set-context --current が使えます`);
  },
  async version(c) { c.ctx.out(`Client Version: ${VERSION}\nKustomize Version: v5.7.1\n${c.on('client') ? '' : `Server Version: ${VERSION}\n`}`); },
  async 'cluster-info'(c) { c.ctx.out('Kubernetes control plane is running at https://192.168.1.30:6443\nCoreDNS is running at https://192.168.1.30:6443/api/v1/namespaces/kube-system/services/kube-dns:dns/proxy\n\nTo further debug and diagnose cluster problems, use \'kubectl cluster-info dump\'.\n'); },
  async 'api-resources'(c) { c.ctx.out(table([['NAME', 'SHORTNAMES', 'APIVERSION', 'NAMESPACED', 'KIND'], ...KINDS.map(one => [one.plural, one.short.join(','), apiVersion(one), String(one.namespaced), one.kind])])); },
};
export function podOf(c: Call, word: string): Thing {
  const [type, name] = word.includes('/') ? word.split('/') : ['pod', word], kind = kindFor(type), t = find(c.k, kind.kind, name, c.ns);
  if (!t) throw notFound(kind, name);
  if (kind.kind === 'Pod') return t;
  const pods = all(c.k, 'Pod', c.ns).filter(p => matches(p.metadata.labels, kind.kind === 'Service' ? t.spec.selector : t.spec.selector.matchLabels)).sort((a, b) => Number(isReady(b)) - Number(isReady(a)));
  if (!pods.length) throw new Refused(`error: timed out waiting for the condition`);
  return pods[0];
}
// A command inside a container: a few small ones, enough to look at names, variables and what other pods answer.
export async function inside(c: Call, pod: Thing, words: string[]): Promise<number> {
  const { ctx, k } = c, { env } = envOf(k, pod, pod.spec.containers[0]), ns = pod.metadata.namespace!;
  const vars: [string, string][] = [['PATH', '/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin'], ['HOSTNAME', pod.metadata.name], ...env, ['KUBERNETES_SERVICE_HOST', '10.96.0.1'], ['KUBERNETES_SERVICE_PORT', '443'], ['HOME', '/root']];
  const [name, ...args] = /^(\/bin\/)?(ba)?sh$/.test(words[0]) && words[1] === '-c' ? words[2].trim().replace(/\$\{?(\w+)\}?/g, (_, key: string) => vars.find(([v]) => v === key)?.[1] ?? '').split(/\s+/).map(w => w.replace(/^["']|["']$/g, '')) : words;
  const added = await INSIDE[name.replace(/^.*\//, '')]?.(c, pod, args);
  if (typeof added === 'number') return added;
  switch (name.replace(/^.*\//, '')) {
    case 'env': case 'printenv': if (args[0]) { const got = vars.find(([v]) => v === args[0]); if (got) ctx.out(`${got[1]}\n`); return got ? 0 : 1; } ctx.out(vars.map(([v, value]) => `${v}=${value}\n`).join('')); return 0;
    case 'hostname': ctx.out(`${args[0] === '-i' ? pod.status.podIP : pod.metadata.name}\n`); return 0;
    case 'echo': ctx.out(`${args.join(' ')}\n`); return 0;
    case 'cat': if (args[0] === '/etc/resolv.conf') { ctx.out(`search ${ns}.svc.cluster.local svc.cluster.local cluster.local\nnameserver 10.96.0.10\noptions ndots:5\n`); return 0; } break;
    case 'nslookup': {
      const found = resolve(k, args[0] ?? '', ns);
      ctx.out(`Server:\t\t10.96.0.10\nAddress:\t10.96.0.10:53\n\n${found ? `Name:\t${found.full}\nAddress: ${found.ip}\n\n` : `** server can't find ${args[0]}: NXDOMAIN\n\n`}`);
      return found ? 0 : 1;
    }
    case 'wget': case 'curl': {
      const curl = name.endsWith('curl'), url = args.find((word, i) => !word.startsWith('-') && !/^-[Tm]$|^--(max-time|connect-timeout)$/.test(args[i - 1] ?? ''));
      if (!url) return ctx.fail('URL を書いてください', 1);
      const image = pod.spec.containers[0].image;
      if (curl === /busybox/.test(image)) { ctx.err(`error: Internal error occurred: error executing command in container: exec: "${name}": executable file not found in $PATH\n`); return 1; }
      const m = /^(?:http:\/\/)?([^/:]+)(?::(\d+))?(?:\/.*)?$/.exec(url);
      if (!m) { ctx.err(curl ? 'curl: (3) URL rejected: Port number was not a decimal number between 0 and 65535\n' : `wget: bad port '${url.replace(/^.*:/, '')}'\n`); return curl ? 3 : 1; }
      const port = Number(m[2] ?? 80), got = fetchPage(k, /^(localhost|127\.0\.0\.1)$/.test(m[1]) ? pod.status.podIP! : m[1], port, ns, pod);
      if ('page' in got) { ctx.out(got.page); return 0; }
      if (got.error === 'timeout') await ctx.sh.wait(5);
      if (curl) { ctx.err(got.error === 'name' ? `curl: (6) Could not resolve host: ${m[1]}\n` : got.error === 'refused' ? `curl: (7) Failed to connect to ${m[1]} port ${port} after 0 ms: Could not connect to server\n` : `curl: (28) Connection timed out after 5001 milliseconds\n`); return got.error === 'name' ? 6 : got.error === 'refused' ? 7 : 28; }
      ctx.err(got.error === 'name' ? `wget: bad address '${m[1]}${m[2] ? `:${m[2]}` : ''}'\n` : got.error === 'refused' ? `wget: can't connect to remote host (${resolve(k, m[1], ns)?.ip ?? m[1]}): Connection refused\n` : 'wget: download timed out\n');
      return 1;
    }
  }
  ctx.err(`${name}: このコマンドは、練習用の Pod の中では使えません（env、hostname、echo、nslookup、wget、curl が使えます）\n`);
  return 2;
}

export async function kubectl(ctx: Ctx, args: string[]): Promise<number> {
  const k = cluster(ctx.m);
  if (!k) return ctx.fail('練習用のクラスタが用意されていません', 1);
  try {
    const parsed = parse(args), [name, ...words] = parsed.words, flag = (key: string) => parsed.flags[key]?.at(-1), on = (key: string) => flag(key) === 'true';
    if (!name || on('help')) { ctx.out('練習用の kubectl で使えるもの: ' + Object.keys(COMMANDS).join('、') + '\n'); return 0; }
    const run = COMMANDS[name];
    if (!run) { ctx.err(`${name}: このサブコマンドは、練習用の環境ではまだ使えません（使えるもの: ${Object.keys(COMMANDS).join('、')}）\n`); return 2; }
    const ns = flag('namespace') ?? k.namespace;
    return await run({ ...parsed, words, ctx, k, ns, flag, on }) ?? 0;
  } catch (error) {
    if (error instanceof Refused || error instanceof Unknown) { ctx.err(`${error.message}\n`); return error instanceof Unknown ? 2 : 1; }
    if (error instanceof FsError) { ctx.err(`error: ${error.message}\n`); return 1; }
    throw error;
  }
}
export type { Spec };
