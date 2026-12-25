// kubectl for the practice cluster (./cluster.ts). What it prints follows the real one's (1.37) as far as the lessons use it; an option or a
// kind that it does not have here is told in Japanese, never passed over.
import { Input, Killed, type Ctx } from '../shell/shell.ts';
import { FsError } from '../shell/vfs.ts';
import { all, apiDown, apiVersion, cluster, endpoints, envOf, fetchPage, find, findKind, isReady, KINDS, lacks, matches, qosOf, remove, resolve, revision, step, VERSION, type Box, type Cluster, type Container, type Kind, type Spec, type Thing } from './cluster.ts';
import { checkLabels, completePod, count, labelValue, LAST, lastOf, plainThing, put, readThing, Refused, WARNED, type Read } from './manifest.ts';
import { copy, isMap, stable, strategic } from './merge.ts';
import { bytesOf } from './files.ts';
import { versionOn } from './apt.ts';
import { boxesOf, Interrupted, outside, session, type Io } from './pod-shell.ts';
import { meets, readSelector } from './selector.ts';
import { describe, eventTable, eventThing, getTable, goText, jsonPath, kindOf, pick, refOf, slices, table, templateText } from './print.ts';
import { readYaml, writeYaml, YamlError, type Obj, type Value } from './yaml.ts';

const SHORT: Record<string, string> = { n: 'namespace', A: 'all-namespaces', o: 'output', l: 'selector', f: 'filename', w: 'watch', c: 'container', p: 'previous', i: 'stdin', t: 'tty', r: 'recursive', L: 'label-columns', k: 'kustomize' };
// Options that take a value; the others stand alone.
export const VALUED = new Set('namespace output selector filename container image port replicas type name target-port node-port labels env restart timeout for tail to-revision revision dry-run cascade grace-period from-literal from-file context current-replicas sort-by command-text record-text tcp clusterip field-selector since since-time max-log-requests requests limits overrides override-type'.split(' '));
export const ALONE = new Set('all-namespaces watch previous stdin tty rm all show-labels no-headers force wait now overwrite follow command save-config recursive record current help list client short quiet server-side ignore-not-found all-containers all-pods timestamps ignore-errors create-annotation'.split(' ')).add('logs prefix');
interface Args { words: string[]; flags: Record<string, string[]>; rest: string[] | null }
function parse(args: string[]): Args {
  const out: Args = { words: [], flags: {}, rest: null };
  const set = (name: string, value: string) => { (out.flags[name] ??= []).push(value); };
  for (let i = 0; i < args.length; i++) {
    const word = args[i];
    if (word === '--') { out.rest = args.slice(i + 1); break; }
    if (word.startsWith('--')) {
      const [name, ...given] = word.slice(2).split('='), value = given.join('=');
      // An option of one subcommand only stands in the lists with it ('config raw').
      const alone = ALONE.has(name) || ALONE.has(`${out.words[0]} ${name}`);
      if (given.length) { if (!VALUED.has(name) && !alone) throw unknown(word); set(name, value); }
      else if (name === 'dry-run') set(name, 'client');
      else if (alone) set(name, 'true');
      else if (VALUED.has(name)) { if (++i >= args.length) throw new Refused(`error: flag needs an argument: ${word}`); set(name, args[i]); }
      else throw unknown(word);
    } else if (/^-\w/.test(word)) {
      for (let j = 1; j < word.length; j++) {
        const name = word[j] === 'f' && out.words[0] === 'logs' ? 'follow' : word[j] === 'p' && out.words[0] === 'patch' ? 'patch' : word[j] === 'q' ? 'quiet' : word[j] === 'l' && out.words[0] === 'run' ? 'labels' : word[j] === 'r' && out.words[0] === 'create' ? 'replicas' : word[j] === 'p' && out.words[0] === 'patch' ? 'patch' : SHORT[word[j]];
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
  // The subcommand; and whether the user may do this to these objects: throws Refused if not (`sub`: a subresource, as log).
  what: string; may: May; who?: { name: string; groups: string[]; id?: string };
  // What the server checks in an object, or writes on it, that depends on who brings it.
  stamp?: (thing: Thing) => void;
  // Set by `get`, which shows what there is and then tells what is not.
  missing?: string[] }
export type May = (verb: string, kind: Kind, at?: { name?: string; ns?: string; sub?: string }) => void;
// Why the API server does not answer this computer now, in kubectl's words, or null (./nodes.ts).
// Why the API server cannot ask the kubelet of a node for a pod's log or for a command in it, or null ('Unauthorized': it is not let in).
export const LINES: ((k: Cluster, node: string) => string | null)[] = [];
const CLOSED = (what: string) => `error: You must be logged in to the server (the server has asked for the client to provide credentials${what})`;
export const GATES: ((m: Ctx['m'], k: Cluster) => string | null)[] = [(_m, k) => apiDown(k) ? 'The connection to the server 192.168.1.30:6443 was refused - did you specify the right host or port?' : null];
// Who asks, and in which namespace, read from the kubeconfig and the options (./access.ts puts it here).
export const SESSION: { open: (ctx: Ctx, k: Cluster, what: string, words: string[], flags: Args['flags']) => { ns: string; may: May; who?: Call['who']; stamp?: Call['stamp'] } } = { open: (_ctx, _k, _what, _words, flags) => ({ ns: flags.namespace?.at(-1) ?? 'default', may: () => {} }) };
// What a subcommand does to the objects that `named` finds for it, beside reading them ('patch', 'patch/scale'), and to the pod that `podOf` finds.
export const VERBS: Record<string, string[] | ((words: string[]) => string[])> = { delete: ['delete'], edit: ['patch'], label: ['patch'], annotate: ['patch'], patch: ['patch'], set: ['patch'], taint: ['patch'], cordon: ['patch'], uncordon: ['patch'], drain: ['patch'], scale: ['patch/scale'], rollout: ([what]) => /^(undo|restart|pause|resume)$/.test(what) ? ['patch'] : [] };
export const PODS: Record<string, string> = { logs: 'get/log', exec: 'create/exec', attach: 'create/attach', cp: 'create/exec', 'port-forward': 'create/portforward', debug: 'patch/ephemeralcontainers' };
const does = (c: Call, kind: Kind, t: Thing, verbs: string[]) => { for (const one of verbs) { const [verb, sub] = one.split('/'); c.may(verb, kind, { name: t.metadata.name, ns: t.metadata.namespace, sub }); } };
const verbsOf = (c: Call) => { const verbs = VERBS[c.what] ?? []; return typeof verbs === 'function' ? verbs(c.words) : verbs; };
export const notFound = (kind: Kind, name: string) => new Refused(`Error from server (NotFound): ${kind.plural}${kind.group ? `.${kind.group}` : ''} "${name}" not found`);
export const kindFor = (word: string): Kind => {
  const kind = findKind(word);
  if (kind) return kind;
  if (/^(ep|endpoints?)$/.test(word)) return KINDS.find(one => one.kind === 'EndpointSlice')!;
  if (/^(sts|statefulsets?|ds|daemonsets?|jobs?|cj|cronjobs?|pvc?|persistentvolume(claim)?s?|sc|storageclass(es)?|hpa)$/.test(word)) throw new Refused(`${word}: この種類は、練習用の環境ではまだ使えません`);
  throw new Refused(`error: the server doesn't have a resource type "${word}"`);
};
// Kinds of which nothing is kept: what there is of them is worked out (./served.ts).
export const LISTED: Record<string, (k: Cluster, namespace?: string) => Thing[]> = {};
export const allOf = (k: Cluster, kind: Kind, namespace?: string) => (LISTED[kind.kind] ? LISTED[kind.kind](k, namespace) : kind.kind === 'EndpointSlice' ? slices(k, namespace) : kind.kind === 'Event' ? k.events.filter(e => !namespace || e.namespace === namespace).map(eventThing) : all(k, kind.kind, namespace)).sort((a, b) => (a.metadata.namespace ?? '').localeCompare(b.metadata.namespace ?? '') || (a.metadata.name < b.metadata.name ? -1 : 1));
export const selectorOf = (text: string) => { const list = readSelector(text); return (t: Thing) => meets(t.metadata.labels, list); };
// The objects that words name: "pods", "pod a b", "deploy/web svc/web", "pods,svc", with -l, --all, -f.
export async function named(c: Call, words: string[], { every = false } = {}): Promise<{ kind: Kind; things: Thing[]; asked: boolean }[]> {
  const { k, ns } = c, scope = c.on('all-namespaces') ? undefined : ns;
  // What is not there is kept for the end (`missing`), where something else is.
  const each = <A, B>(list: A[], of: (one: A) => B): B[] => { const out = list.flatMap(one => { try { return [of(one)]; } catch (error) { if (!c.missing || !(error instanceof Refused) || list.length === 1) throw error; c.missing.push(error.message); return []; } }); if (list.length && !out.length) throw new Refused(c.missing!.splice(0).join('\n')); return out; };
  if (c.flags.filename || c.flags.kustomize) return each(await manifests(c), ({ kind, thing }) => { does(c, kind, thing, [...(c.what === 'delete' ? [] : ['get']), ...verbsOf(c)]); const t = find(k, kind.kind, thing.metadata.name, thing.metadata.namespace); if (!t) throw notFound(kind, thing.metadata.name); return { kind, things: [t], asked: true }; });
  if (!words.length) throw new Refused('error: You must specify the type of resource to get. Use "kubectl api-resources" for a complete list of supported resources.');
  // What is deleted by name is not read first.
  const first = c.what === 'delete' ? 'delete' : 'get', get = (kind: Kind, name: string) => { c.may(first, kind, { name, ns }); const t = allOf(k, kind, ns).find(one => one.metadata.name === name || (kind.kind === 'EndpointSlice' && one.metadata.labels?.['kubernetes.io/service-name'] === name)); if (!t) throw notFound(kind, name); does(c, kind, t, verbsOf(c)); return t; };
  if (words[0].includes('/')) return each(words, word => { const [type, name] = word.split('/'); if (!name) throw new Refused('error: arguments in resource/name form must have a single resource and name'); const kind = kindFor(type); return { kind, things: [get(kind, name)], asked: true }; });
  const kinds = words[0].split(',').flatMap(word => word === 'all' ? ['Pod', 'Service', 'DaemonSet', 'Deployment', 'ReplicaSet', 'StatefulSet', 'HorizontalPodAutoscaler', 'CronJob', 'Job'].flatMap(name => KINDS.find(one => one.kind === name) ?? []) : [kindFor(word)]), names = words.slice(1), selector = c.flag('selector');
  if (names.length) {
    return [{ kind: kinds[0], things: each(names, name => get(kinds[0], name)), asked: true }];
  }
  if (every && !selector && !c.flag('field-selector') && !c.on('all') && words[0] !== 'all') throw new Refused('error: resource(s) were provided, but no name was specified');
  const chosen = selector ? selectorOf(selector) : () => true, fields = c.flag('field-selector') ? fieldsOf(c.flag('field-selector')!) : () => true;
  return kinds.flatMap(kind => {
    try { c.may('list', kind, { ns: scope }); } catch (error) { if (!c.missing || kinds.length === 1 || !(error instanceof Refused)) throw error; c.missing.push(error.message); return []; }
    const things = allOf(k, kind, scope).filter(chosen).filter(t => fields(t, kind));
    for (const t of things) does(c, kind, t, verbsOf(c));
    return [{ kind, things, asked: false }];
  });
}
// status.phase=Running,spec.nodeName!=node01
const fieldsOf = (text: string) => {
  const parts = text.split(',').map(part => { const m = /^([\w.]+)(==|=|!=)(.*)$/.exec(part.trim()); if (!m) throw new Refused(`Error from server (BadRequest): invalid field selector: "${text}"; can't understand '${part}'`); return m; });
  return (t: Thing, kind: Kind) => parts.every(([, path, how, value]) => {
    if (!/^metadata\.(name|namespace)$/.test(path) && !(kind.kind === 'Pod' && /^(status\.(phase|podIP)|spec\.(nodeName|restartPolicy|schedulerName|serviceAccountName))$/.test(path)) && !(kind.kind === 'Node' && path === 'spec.unschedulable') && !(kind.kind === 'Secret' && path === 'type') && !(kind.kind === 'Event' && /^(type|reason|source|reportingComponent|involvedObject\.(kind|name|namespace|uid))$/.test(path))) throw new Refused(`Error from server (BadRequest): Unable to find "${kind.group ? kind.group : ''}/${kind.version}, Resource=${kind.plural}" that match label selector "", field selector "${text}": field label not supported: ${path}`);
    return (jsonPath(`{.${path}}`, plainThing(t)) === value) === (how !== '!=');
  });
};
// Files that the practice internet has: what `-f https://…` brings.
export const REMOTE: Record<string, () => string> = {};
// The documents of a directory with a kustomization.yaml (./kustomize.ts).
export const KUSTOMIZE: { build: (ctx: Ctx, dir: string) => Value[] } = { build: () => { throw new Refused('-k: 練習用の環境では使えません'); } };
// `faults`: the documents that cannot be read are told there, and the others are given.
export async function manifests(c: Call, faults?: string[]): Promise<Read[]> {
  const { ctx } = c, { m, sh } = ctx, texts: [string, string][] = [];
  if (c.flags.kustomize) return KUSTOMIZE.build(ctx, c.flags.kustomize.at(-1)!).map(doc => readThing(doc, c.flags.kustomize.at(-1)!, c.ns));
  for (const path of c.flags.filename.flatMap(one => one.split(','))) {
    if (path === '-') { texts.push(['STDIN', await ctx.in.all()]); continue; }
    if (REMOTE[path]) { texts.push([path, REMOTE[path]()]); continue; }
    if (/^https?:/.test(path)) throw new Refused(`${path}: 練習用の環境からは、外のサイトのファイルを取ってこられません`);
    const node = m.fs.has(path, sh.cred, sh.cwd);
    if (!node) throw new Refused(`error: the path "${path}" does not exist`);
    if (node.type === 'd') texts.push(...m.fs.list(node).filter(name => /\.(ya?ml|json)$/.test(name)).map(name => [`${path.replace(/\/$/, '')}/${name}`, m.fs.read(`${path}/${name}`, sh.cred, sh.cwd)] as [string, string]));
    else texts.push([path, m.fs.read(path, sh.cred, sh.cwd)]);
  }
  const out = texts.flatMap(([from, text]) => {
    let docs: Value[];
    try { docs = readYaml(text); } catch (error) { if (error instanceof YamlError) throw new Refused(`error: error parsing ${from}: error converting YAML to JSON: ${error.message}`); throw error; }
    // A List is the objects in it.
    docs = docs.flatMap(doc => doc && typeof doc === 'object' && !Array.isArray(doc) && doc.kind === 'List' && Array.isArray(doc.items) ? doc.items : [doc]);
    return docs.flatMap(doc => { try { return [readThing(doc, from, c.ns)]; } catch (error) { if (!faults || !(error instanceof Refused)) throw error; faults.push(error.message); return []; } });
  });
  if (!out.length && !faults?.length) throw new Refused('error: no objects passed to apply');
  return out;
}
// Puts an object in as this user, if they may, with the server's warnings.
export function place(c: Call, read: Read, how: 'apply' | 'create' | 'replace', dry = false): ReturnType<typeof put> {
  const { kind, thing, from } = read, at = { name: thing.metadata.name, ns: thing.metadata.namespace }, file = from && from !== 'STDIN' ? from : c.flags.filename ? 'STDIN' : '';
  const had = find(c.k, kind.kind, at.name, at.ns), about = (error: unknown, words: string) => error instanceof Refused && file && /^Error from server \(\w+\): (?!error when)/.test(error.message) ? new Refused(error.message.replace(/: /, () => `: ${words}`)) : error;
  WARNED.length = 0;
  if (how === 'apply') try { c.may('get', kind, at); } catch (error) { throw about(error, `error when retrieving current configuration of:\nResource: "${apiVersion(kind)}, Resource=${kind.plural}", GroupVersionKind: "${apiVersion(kind)}, Kind=${kind.kind}"\nName: "${at.name}", Namespace: "${at.ns ?? ''}"\nfrom server for: "${file}": `); }
  try {
    c.may(how === 'replace' ? 'update' : how === 'apply' && had ? 'patch' : 'create', kind, how === 'apply' && !had || how === 'create' ? { ns: at.ns } : at);
    if (how !== 'apply' && c.on('save-config')) thing.metadata.annotations = { ...thing.metadata.annotations, [LAST]: lastOf(thing) };
    c.stamp?.(thing);
    const what = put(c.k, read, how, dry);
    for (const word of WARNED.splice(0)) c.ctx.err(`Warning: ${word}\n`);
    return what;
  } catch (error) { throw about(error, how === 'apply' && had ? `error when applying patch:\nfor: "${file}": ` : how === 'replace' ? `error when replacing "${file}": ` : `error when creating "${file}": `); }
}
function print(c: Call, groups: { kind: Kind; things: Thing[]; asked?: boolean }[]) {
  const { ctx, k } = c, how = c.flag('output') ?? '', order = c.flag('sort-by')?.replace(/^\{?\.?/, '{.').replace(/\}?$/, '}');
  if (!groups.length) return;
  if (order) for (const g of groups) { const by = new Map(g.things.map(t => [t, jsonPath(order, plainThing(t))])); g.things = [...g.things].sort((a, b) => { const [x, y] = [by.get(a)!, by.get(b)!]; return x !== '' && y !== '' && !Number.isNaN(bytesOf(x)) && !Number.isNaN(bytesOf(y)) ? bytesOf(x) - bytesOf(y) : x < y ? -1 : x > y ? 1 : 0; }); }
  const things = groups.flatMap(g => g.things);
  if (how === 'name') { ctx.out(things.map(t => `${refOf(t)}\n`).join('')); return; }
  if (how === 'yaml' || how === 'json' || how.startsWith('jsonpath=')) {
    const one = things.length === 1 && groups[0].asked, value: Obj = one ? plainThing(things[0]) : { apiVersion: 'v1', items: things.map(plainThing), kind: 'List', metadata: { resourceVersion: '' } };
    ctx.out(how === 'yaml' ? writeYaml(value) : how === 'json' ? `${JSON.stringify(sorted(value), null, 4)}\n` : jsonPath(how.slice(9), value));
    return;
  }
  if (how.startsWith('custom-columns=')) {
    const columns = how.slice(15).split(',').map(part => { const at = part.indexOf(':'); if (at < 1) throw new Refused(`error: unexpected custom-columns spec: ${part}, expected <header>:<json-path-expr>`); return [part.slice(0, at), part.slice(at + 1).replace(/^\{?\.?(?!\.)/, '.').replace(/\}$/, '')]; });
    ctx.out(table([...(c.on('no-headers') ? [] : [columns.map(([title]) => title)]), ...things.map(t => columns.map(([, path]) => pick(path, plainThing(t)).map(goText).join(',') || '<none>'))]));
    return;
  }
  if (how && how !== 'wide') throw new Refused(`-o ${how}: この出力の形は練習用の環境では使えません（wide、yaml、json、name、jsonpath、custom-columns が使えます）`);
  const full = groups.filter(g => g.things.length), everywhere = c.on('all-namespaces');
  if (!full.length) { ctx.err(everywhere || !groups[0].kind.namespaced ? 'No resources found\n' : `No resources found in ${c.ns} namespace.\n`); return; }
  ctx.out(full.map(g => getTable(k, g.kind, g.things, { wide: how === 'wide', everywhere, labels: c.on('show-labels'), columns: (c.flags['label-columns'] ?? []).flatMap(one => one.split(',')), prefix: groups.length > 1 || /,|^all$/.test(c.words[0] ?? ''), header: !c.on('no-headers') })).join('\n'));
}
const sorted = (value: Value): Value => Array.isArray(value) ? value.map(sorted) : value && typeof value === 'object' ? Object.fromEntries(Object.keys(value).sort().map(key => [key, sorted(value[key])])) : value;
// Looks again and again until it holds; false when the time is up.
export async function until(c: Call, seconds: number, holds: () => boolean): Promise<boolean> {
  for (let left = seconds; ; left -= 0.5) { cluster(c.ctx.m); if (holds()) return true; if (left <= 0) return false; await c.ctx.sh.wait(0.5); }
}
export const seconds = (text: string | undefined, otherwise: number) => text === undefined || text === '' ? otherwise : /^\d+$/.test(text) ? Number(text) : duration(text, 'timeout');

// `kubectl create <type>` of a kind that a family adds: gets the words after the type.
export const CREATE: Record<string, (c: Call, words: string[]) => Promise<void> | void> = {};
// What the server says to new labels on an object, before they are there: the warnings; throws Refused.
export const LABELED: ((k: Cluster, t: Thing, labels: Record<string, string>) => string[])[] = [];
// Programs inside a container that a family adds: true or a status when it answered.
export const INSIDE: Record<string, (c: Call, pod: Thing, args: string[]) => Promise<number | null> | number | null> = {};
// Makes an object that a command describes with its options, or only shows it (--dry-run=client -o yaml).
export function make(c: Call, thing: Obj, said = 'created') {
  const read = readThing(thing, 'STDIN', c.ns), dry = c.flag('dry-run');
  if (dry && dry !== 'none') {
    const { ctx } = c;
    if (c.flag('output') === 'yaml') { const shown = structuredClone(thing); shown.metadata = { ...(shown.metadata as Obj), ...(c.flag('namespace') && { namespace: c.ns }) }; ctx.out(writeYaml(shown)); return null; }
    if (dry === 'server') place(c, read, 'create', true);
    ctx.out(`${refOf(read.thing)} ${said} (${dry === 'server' ? 'server dry run' : 'dry run'})\n`);
    return null;
  }
  try { place(c, read, 'create'); } catch (error) {
    // Some of the creators put their own words before the server's.
    if (error instanceof Refused && /^(Deployment|ConfigMap|Secret|Service|ServiceAccount|RoleBinding|ClusterRoleBinding|Ingress|Job|CronJob)$/.test(read.kind.kind) && c.what === 'create') throw new Refused(error.message.replace(/^Error from server \(\w+\)/, `error: failed to create ${read.kind.kind === 'Service' ? `${read.thing.spec.type} service` : read.kind.kind.toLowerCase()}`));
    throw error;
  }
  if (c.flag('output')) print(c, [{ kind: read.kind, things: [read.thing], asked: true }]); else c.ctx.out(`${refOf(read.thing)} ${said}\n`);
  return read.thing;
}
export const pairs = (list: string[] = []) => Object.fromEntries(list.flatMap(one => one.split(',')).map(one => { const at = one.indexOf('='); if (at < 1) throw new Refused(`error: invalid argument "${one}": expected key=value`); return [one.slice(0, at), one.slice(at + 1)]; }));

// `kubectl get events --field-selector`: involvedObject is kept as kind/name, in small letters.
function eventsWhere(selector: string | undefined) {
  type Event = Cluster['events'][number];
  const read: Record<string, (e: Event) => string> = { type: e => e.type, reason: e => e.reason, 'metadata.namespace': e => e.namespace, 'involvedObject.namespace': e => e.namespace, 'involvedObject.name': e => e.object.replace(/^[^/]*\//, ''), 'involvedObject.kind': e => e.object.replace(/\/.*$/, '') };
  const tests = (selector ?? '').split(',').filter(Boolean).map(term => {
    const [, key, sign, value] = /^([^=!]+)(!=|==?)(.*)$/.exec(term) ?? [];
    if (!key) throw new Refused(`Error from server (BadRequest): invalid selector: '${selector}'; can't understand '${term}'`);
    if (!Object.hasOwn(read, key)) throw new Refused(`イベントの --field-selector の ${key} は、練習用の環境では使えません（type・reason・involvedObject.kind・involvedObject.name）`);
    const wanted = key === 'involvedObject.kind' ? value.toLowerCase() : value;
    return (e: Event) => (read[key](e) === wanted) === (sign !== '!=');
  });
  return (e: Event) => tests.every(test => test(e));
}
// `kubectl get --raw`: the page at a path of the API server.
export const RAW: Record<string, (k: Cluster) => string> = {};
// The others, with what is asked behind the `?` (./explain.ts); null: there is none.
export const PAGES: { at: (c: Call, path: string, asked: string) => string | null } = { at: () => null };
// `kubectl rollout` for a kind that a family adds: the action, and the object.
export const ROLLOUTS: Record<string, (c: Call, what: string, t: Thing) => Promise<void>> = {};
// Takes an object away; `grace`: the seconds a pod is given.
function discard(k: Cluster, t: Thing, grace?: number | string | undefined) { remove(k, t); if (t.kind === 'Pod' && t.run && grace !== undefined && grace !== '') t.run.gone = k.at + Number(grace) * 1000; }
// `apply --force`: what may not be changed is taken away and made anew.
async function forced(c: Call, read: Read) {
  const { kind, thing } = read, had = find(c.k, kind.kind, thing.metadata.name, thing.metadata.namespace), said = copy(thing);
  try { return place(c, read, 'apply'); } catch (error) {
    if (!had || !(error instanceof Refused) || !/ is invalid: /.test(error.message)) throw error;
    c.may('delete', kind, { name: thing.metadata.name, ns: thing.metadata.namespace });
    discard(c.k, had);
    if (!await until(c, 300, () => !c.k.things.includes(had))) throw new Refused('error: timed out waiting for the condition');
    read.thing = said;
    place(c, read, 'apply');
    return 'configured';
  }
}
// Puts a changed copy of an object in its place, for the parts of `set`: nothing is said when nothing has changed.
export function change(c: Call, t: Thing, edit: (next: Thing) => void, said: string) {
  const now = plainThing(t), next = copy(now), dry = c.flag('dry-run') ?? 'none', how = c.flag('output');
  edit(next as unknown as Thing);
  if (JSON.stringify(next) === JSON.stringify(now)) return;
  delete next.status;
  const read = readThing(next, 'STDIN', c.ns); delete read.from; read.kind = kindOf(t);
  c.stamp?.(read.thing);
  if (dry !== 'client') put(c.k, read, 'replace', dry !== 'none');
  for (const word of WARNED.splice(0)) c.ctx.err(`Warning: ${word}\n`);
  if (how) print(c, [{ kind: read.kind, things: [dry === 'none' ? t : read.thing], asked: true }]); else c.ctx.out(`${refOf(t)} ${said}${dry === 'none' ? '' : dry === 'server' ? ' (server dry run)' : ' (dry run)'}\n`);
}
// --overrides, laid over what `run` or `expose` would make.
function overridden(c: Call, thing: Obj): Obj {
  const text = c.flag('overrides'), how = c.flag('override-type') ?? 'merge';
  if (text === undefined) return thing;
  if (how === 'json') throw new Refused('--override-type=json: 練習用の環境では使えません（merge、strategic が使えます）');
  if (how !== 'merge' && how !== 'strategic') throw new Refused(`error: invalid override type: ${how}`);
  let over: Value;
  try { over = JSON.parse(text) as Value; } catch { throw new Refused('error: Invalid JSON Patch'); }
  if (!isMap(over)) throw new Refused('error: Invalid JSON Patch');
  // What is left out counts as not said, not as nothing.
  return strategic(JSON.parse(JSON.stringify(thing)) as Obj, over, { lists: how === 'strategic' }) as Obj;
}
export const dryText = (dry: string) => dry === 'none' ? '' : dry === 'server' ? ' (server dry run)' : ' (dry run)';
// The learner's editor on a file: its words are parted at the spaces, and one with quotes in it is left to a shell, as kubectl does.
export async function openIn(ctx: Ctx, path: string) {
  const editor = ctx.sh.get('KUBE_EDITOR') || ctx.sh.get('EDITOR') || 'vi';
  await ctx.sh.invoke(/ /.test(editor) && /["'\\]/.test(editor) ? ['bash', '-c', `${editor} "${path}"`] : [...editor.split(' ').filter(Boolean), path]);
}
// Errors without those of what is not there, for --ignore-not-found.
const notMissed = (c: Call, text: string) => c.on('ignore-not-found') ? text.split('\n').filter(line => !/ \(NotFound\): /.test(line)).join('\n') : text;
// '1h30m' in seconds, for an option that is read as Go does.
export function duration(text: string, option: string): number {
  if (/^0$|^((\d+\.?\d*|\.\d+)(h|ms|m|s))+$/.test(text)) return [...text.matchAll(/([\d.]+)(h|ms|m|s)/g)].reduce((sum, [, n, unit]) => sum + Number(n) * { h: 3600, m: 60, s: 1, ms: 0.001 }[unit as 'h' | 'm' | 's' | 'ms'], 0);
  throw new Refused(`error: invalid argument "${text}" for "--${option}" flag: time: ${/^[\d.]+$/.test(text) ? 'missing unit in' : 'invalid'} duration "${text}"`);
}
export const COMMANDS: Record<string, (c: Call) => Promise<number | void>> = {
  async get(c) {
    const { ctx, k } = c, [first] = c.words;
    if (c.flag('raw')) { const [path, asked = ''] = c.flag('raw')!.split('?'), known = Object.hasOwn(RAW, path), page = known ? RAW[path](k) : PAGES.at(c, path, asked); if (known && asked) throw new Refused(`${path}?${asked}: ? から後ろは、練習用の環境では使えません`); if (page === null) throw new Refused('Error from server (NotFound): the server could not find the requested resource'); ctx.out(page); return; }
    if (first && /^(ev|events?)$/.test(first) && !c.flag('output')) { c.may('list', kindFor('ev'), { ns: c.on('all-namespaces') ? undefined : c.ns }); const text = eventTable(k, c.on('all-namespaces') ? undefined : c.ns, undefined, eventsWhere(c.flag('field-selector')), { order: c.flag('sort-by'), header: !c.on('no-headers') }); if (text) ctx.out(text); else ctx.err(`No resources found in ${c.ns} namespace.\n`); return; }
    if (first && /^(ep|endpoints?)$/.test(first)) {
      c.may('list', { ...kindFor('pod'), kind: 'Endpoints', plural: 'endpoints' }, { ns: c.ns });
      ctx.err('Warning: v1 Endpoints is deprecated in v1.33+; use discovery.k8s.io/v1 EndpointSlice\n');
      const services = c.words[1] ? [find(k, 'Service', c.words[1], c.ns)] : allOf(k, kindFor('svc'), c.ns);
      if (!services[0]) throw new Refused(`Error from server (NotFound): endpoints "${c.words[1]}" not found`);
      ctx.out(table([['NAME', 'ENDPOINTS'], ...services.map(s => [s!.metadata.name, endpoints(k, s!).join(',') || '<none>'])]));
      return;
    }
    if (c.flags.filename || c.flags.kustomize) { print(c, await named(c, [])); return; }
    if (!c.on('watch')) {
      let groups;
      c.missing = [];
      try { groups = await named(c, c.words); } catch (error) { if (c.on('ignore-not-found')) return; throw error; }
      print(c, groups);
      if (notMissed(c, c.missing.join('\n'))) throw new Refused(notMissed(c, c.missing.join('\n')));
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
    c.may('list', kindFor('ev'), { ns: c.on('all-namespaces') ? undefined : c.ns });
    const about = c.flag('for')?.replace(/^(po|pods)\//, 'pod/').replace(/^(deploy|deployments)\//, 'deployment/').replace(/^(svc|services)\//, 'service/'), types = c.flag('types')?.split(','), text = eventTable(c.k, c.on('all-namespaces') ? undefined : c.ns, about, e => !types || types.some(type => type.toLowerCase() === e.type.toLowerCase()), { header: !c.on('no-headers') });
    if (text) c.ctx.out(text); else c.ctx.err(`No events found in ${c.ns} namespace.\n`);
  },
  async describe(c) {
    if (c.words.length === 1 && !c.words[0].includes('/') && !c.words[0].includes(',')) { const kind = kindFor(c.words[0]); c.may('list', kind, { ns: c.on('all-namespaces') ? undefined : c.ns }); const things = allOf(c.k, kind, c.ns).filter(c.flag('selector') ? selectorOf(c.flag('selector')!) : () => true); if (!things.length) { c.ctx.err(`No resources found in ${c.ns} namespace.\n`); return; } c.ctx.out(things.map(t => describe(c.k, t)).join('\n\n')); return; }
    c.ctx.out((await named(c, c.words)).flatMap(g => g.things).map(t => describe(c.k, t)).join('\n\n'));
  },
  async apply(c) {
    if (c.words.length) { await lastApplied(c); return; }
    if (!c.flags.filename && !c.flags.kustomize) throw new Refused('error: must specify one of -f and -k');
    const dry = c.flag('dry-run') ?? 'none', faults: string[] = [];
    // One object that is refused does not keep the others out.
    for (const read of await manifests(c, faults)) try { const got = c.on('force') && dry === 'none' ? await forced(c, read) : place(c, read, 'apply', dry !== 'none'), what = dry === 'client' && got === 'unchanged' ? 'configured' : got; if (c.flag('output')) print(c, [{ kind: read.kind, things: [read.thing], asked: true }]); else c.ctx.out(`${refOf(read.thing)} ${c.on('server-side') ? 'serverside-applied' : what}${dry === 'none' ? '' : dry === 'server' ? ' (server dry run)' : ' (dry run)'}\n`); } catch (error) { if (!(error instanceof Refused)) throw error; faults.push(error.message); }
    if (faults.length) throw new Refused(faults.join('\n'));
  },
  async replace(c) {
    if (!c.flags.filename && !c.flags.kustomize) throw new Refused('error: must specify one of -f and -k');
    const { k, ctx } = c, reads = await manifests(c), dry = c.flag('dry-run') ?? 'none', done = dry === 'none' ? '' : dry === 'server' ? ' (server dry run)' : ' (dry run)', there = ({ kind, thing }: Read) => find(k, kind.kind, thing.metadata.name, thing.metadata.namespace);
    if (!c.on('force')) { if (c.flag('grace-period')) throw new Refused('error: --grace-period must have --force specified'); for (const read of reads) { if (!there(read)) throw notFound(read.kind, read.thing.metadata.name); place(c, read, 'replace', dry !== 'none'); ctx.out(`${refOf(read.thing)} replaced${done}\n`); } return; }
    if (done) throw new Refused('replace --force と --dry-run は、練習用の環境ではいっしょに使えません');
    // All of them go first, and are made anew when the last is gone.
    const old = reads.flatMap(read => there(read) ?? []);
    for (const t of old) { c.may('delete', kindOf(t), { name: t.metadata.name, ns: t.metadata.namespace }); discard(k, t, c.flag('grace-period') && Math.max(1, Number(c.flag('grace-period')))); ctx.out(`${refOf(t).replace('/', ' "')}" deleted${t.metadata.namespace ? ` from ${t.metadata.namespace} namespace` : ''}\n`); }
    if (!await until(c, seconds(c.flag('timeout'), 300), () => !old.some(t => k.things.includes(t)))) throw new Refused('error: timed out waiting for the condition');
    for (const read of reads) { place(c, read, 'create'); ctx.out(`${refOf(read.thing)} replaced\n`); }
  },
  async create(c) {
    if (c.flags.filename || c.flags.kustomize) {
      const faults: string[] = [], dry = c.flag('dry-run') ?? 'none';
      for (const read of await manifests(c, faults)) try { place(c, read, 'create', dry !== 'none'); if (c.flag('output')) print(c, [{ kind: read.kind, things: [read.thing], asked: true }]); else c.ctx.out(`${refOf(read.thing)} created${dry === 'none' ? '' : dry === 'server' ? ' (server dry run)' : ' (dry run)'}\n`); } catch (error) { if (!(error instanceof Refused)) throw error; faults.push(error.message); }
      if (faults.length) throw new Refused(faults.join('\n'));
      return;
    }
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
      if (secret && words[0] === 'tls' && CREATE.tls) { await CREATE.tls(c, words.slice(1)); return; }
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
    const given = c.rest ?? more, words = c.on('stdin') && !given.length ? ['sh'] : given, port = c.flag('port'), restart = c.flag('restart') ?? 'Always';
    const box: Obj = { image, name, resources: {}, ...(port && { ports: [{ containerPort: Number(port) }] }), ...(c.flags.env && { env: Object.entries(pairs(c.flags.env)).map(([key, value]) => ({ name: key, value })) }), ...(words.length && { [c.on('command') ? 'command' : 'args']: words }) };
    const thing: Obj = overridden(c, { apiVersion: 'v1', kind: 'Pod', metadata: { labels: c.flags.labels ? pairs(c.flags.labels) : { run: name }, name }, spec: { containers: [box], dnsPolicy: 'ClusterFirst', restartPolicy: restart }, status: {} });
    if (!c.on('stdin')) { make(c, thing); return; }
    // Attached: what the command prints comes here, and with --rm the pod goes away after it.
    const asked = thing.spec as Obj, [first, ...others] = (Array.isArray(asked?.containers) && isMap(asked.containers[0]) ? asked.containers : [box]) as Obj[];
    if (c.flag('overrides')) { Object.assign(box, first); const all_ = [...(first.command ?? []) as string[], ...(first.args ?? []) as string[]]; if (all_.length) words.splice(0, words.length, ...all_); }
    const read = readThing({ ...thing, spec: { ...asked, containers: [{ ...first, args: ['sleep', '3600'], command: undefined as never }, ...others] } }, 'STDIN', c.ns);
    place(c, read, 'create');
    const up = await until(c, 60, () => isReady(read.thing));
    if (up && c.on('tty') && /^(\/bin\/)?(ba|a)?sh$/.test(words[0]) && words.length === 1) ctx.err("If you don't see a command prompt, try pressing enter.\n");
    const status = up ? await inside(c, read.thing, words) : 1;
    if (!up) ctx.err('error: timed out waiting for the condition\n');
    // What it was asked to run is over, and so is the container.
    const [own] = read.thing.spec.containers, [ran] = read.thing.run?.containers ?? [];
    delete own.args; Object.assign(own, box);
    if (up && ran?.state === 'running') { Object.assign(ran, { until: k.at, code: status }); step(k); }
    if (c.on('rm')) { k.things = k.things.filter(t => t !== read.thing); ctx.out(`pod "${name}" deleted from ${c.ns} namespace\n`); }
    return status;
  },
  async expose(c) {
    const { kind, things: [t] } = (await named(c, c.words))[0], pod = t.spec.template?.spec ?? t.spec, own: { port: number; protocol?: string }[] = kind.kind === 'Service' ? t.spec.ports : (pod.containers ?? []).flatMap(one => one.ports ?? []).map(p => ({ port: p.containerPort, protocol: p.protocol }));
    if (!['Pod', 'Service', 'ReplicaSet', 'Deployment'].includes(kind.kind)) throw new Refused(`error: cannot expose a ${kind.kind}${kind.group ? `.${kind.group}` : ''}`);
    const list = c.flag('port')?.split(',').map(port => ({ port: Number(port), protocol: c.flag('protocol') ?? 'TCP' })) ?? own;
    if (!list.length && c.flag('cluster-ip') !== 'None') throw new Refused("error: couldn't find port via --port flag or introspection\nSee 'kubectl expose -h' for help and examples");
    const selector = c.flag('selector') ? pairs([c.flag('selector')!]) : kind.kind === 'Pod' ? t.metadata.labels : kind.kind === 'Service' ? t.spec.selector : t.spec.selector.matchLabels, target = c.flag('target-port');
    if (!selector || !Object.keys(selector).length) throw new Refused("error: couldn't retrieve selectors via --selector flag or introspection: the pod has no labels and cannot be exposed\nSee 'kubectl expose -h' for help and examples");
    const name = c.flag('name') ?? t.metadata.name, type = c.flag('type'), labels = c.flags.labels ? pairs(c.flags.labels) : t.metadata.labels;
    make(c, overridden(c, { apiVersion: 'v1', kind: 'Service', metadata: { ...(labels && { labels }), name }, spec: { ...(c.flag('cluster-ip') && { clusterIP: c.flag('cluster-ip')! }), ports: list.map(({ port, protocol }, i) => ({ ...(list.length > 1 && { name: `port-${i + 1}` }), port, protocol: protocol ?? 'TCP', targetPort: target === undefined ? port : /^\d+$/.test(target) ? Number(target) : target })), selector: selector as Obj, ...(c.flag('session-affinity') && { sessionAffinity: c.flag('session-affinity')! }), ...(type && { type }) } }), 'exposed');
  },
  async scale(c) {
    const to = c.flag('replicas');
    if (to === undefined || !/^\d+$/.test(to)) throw new Refused('error: required flag(s) "replicas" not set');
    const now = c.flag('current-replicas'), dry = c.flag('dry-run') ?? 'none';
    for (const { kind, things } of await named(c, c.words, { every: true })) for (const t of things) { if (!['Deployment', 'ReplicaSet', 'StatefulSet'].includes(kind.kind)) throw new Refused('Error from server (NotFound): the server could not find the requested resource'); if (now !== undefined && Number(now) !== t.spec.replicas) throw new Refused(`error: Expected replicas to be ${now}, was ${t.spec.replicas}`); if (dry === 'none') { t.spec.replicas = Number(to); step(c.k); } c.ctx.out(`${refOf(t)} scaled${dryText(dry)}\n`); }
  },
  async set(c) {
    const [what, ...words] = c.words;
    if (what !== 'image') throw new Refused(`set ${what ?? ''}: 練習用の環境では set image、set env、set resources、set selector、set serviceaccount が使えます`);
    const at = words.findIndex(word => word.includes('=')), images = pairs(words.slice(at));
    if (at < 0 || (!at && !c.flags.filename)) throw new Refused('error: at least one image update is required');
    for (const { kind, things } of await named(c, words.slice(0, at))) for (const t of things) change(c, t, next => {
      const spec = kind.kind === 'Pod' ? next.spec : (next.spec as Spec & { jobTemplate?: { spec: Spec } })?.jobTemplate?.spec.template.spec ?? next.spec?.template?.spec;
      if (!spec?.containers) throw new Refused(`error: ${refOf(t)} にはコンテナがありません`);
      for (const [name, image] of Object.entries(images)) { const box = [...spec.initContainers ?? [], ...spec.containers].filter(one => one.name === name || name === '*'); if (!box.length) throw new Refused(`error: unable to find container named "${name}"`); for (const one of box) one.image = image; }
    }, 'image updated');
  },
  async rollout(c) {
    const { ctx, k } = c, [what, ...words] = c.words;
    if (!['status', 'history', 'undo', 'restart', 'pause', 'resume'].includes(what)) throw new Refused(`rollout ${what ?? ''}: status、history、undo、restart、pause、resume のどれかを書いてください`);
    const { kind, things: [d] } = (await named(c, words))[0], ref = refOf(d), { name } = d.metadata;
    const dry = c.flag('dry-run') ?? 'none';
    if (dry !== 'none' && what !== 'undo') throw new Refused(`error: unknown flag: --dry-run\nSee 'kubectl rollout ${what} --help' for usage.`);
    if (ROLLOUTS[kind.kind]) { await ROLLOUTS[kind.kind](c, what, d); return; }
    if (kind.kind !== 'Deployment') throw new Refused(`error: ${ref.split('/')[0]} "${name}" ${({ status: 'rollout status', history: 'history viewing', undo: 'rolling back', restart: 'restarting', pause: 'pausing', resume: 'resuming' } as Record<string, string>)[what]} is not supported`);
    if (d.spec.paused && what === 'undo') throw new Refused(`error: you cannot rollback a paused deployment; resume it first with 'kubectl rollout resume deployment/${name}' and try again`);
    if (d.spec.paused && what === 'restart') throw new Refused(`error: ${ref.split('/')[0]} "${name}" can't restart paused deployment (run rollout resume first)`);
    const sets = () => all(k, 'ReplicaSet', c.ns).filter(rs => rs.metadata.ownerReferences?.[0].uid === d.metadata.uid).sort((a, b) => revision(a) - revision(b));
    if (what === 'status') {
      // It is watched, not only read.
      for (const verb of ['list', 'watch']) c.may(verb, kind, { name, ns: c.ns });
      let said = '';
      const done = await until(c, seconds(c.flag('timeout'), 86_400), () => {
        const { replicas = 0, updatedReplicas = 0, availableReplicas = 0 } = d.status, want = d.spec.replicas;
        const line = updatedReplicas < want ? `Waiting for deployment "${name}" rollout to finish: ${updatedReplicas} out of ${want} new replicas have been updated...` : replicas > updatedReplicas ? `Waiting for deployment "${name}" rollout to finish: ${replicas - updatedReplicas} old replicas are pending termination...` : availableReplicas < updatedReplicas ? `Waiting for deployment "${name}" rollout to finish: ${availableReplicas} of ${updatedReplicas} updated replicas are available...` : '';
        if (line && line !== said) ctx.out(`${said = line}\n`);
        if (line && d.status.conditions?.some(one => one.type === 'Progressing' && one.reason === 'ProgressDeadlineExceeded')) throw new Refused(`error: deployment "${name}" exceeded its progress deadline`);
        return !line;
      });
      if (!done) throw new Refused('error: timed out waiting for the condition');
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
      if (dry !== 'none') { ctx.out(`${ref} ${dry === 'server' ? 'rolled back (server dry run)' : `${templateText(template)} (dry run)`}\n`); return; }
      d.spec.template = template;
      // The reason goes back with it.
      const { 'kubernetes.io/change-cause': _, ...others } = d.metadata.annotations ?? {}, cause = rs.metadata.annotations?.['kubernetes.io/change-cause'];
      d.metadata.annotations = { ...others, ...(cause && { 'kubernetes.io/change-cause': cause }) };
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
    c.missing = [];
    if (c.on('all') && (c.flag('selector') || c.flag('field-selector'))) throw new Refused(`error: cannot set --all and --${c.flag('selector') ? 'selector' : 'field-selector'} at the same time`);
    if (c.flag('output') !== undefined && c.flag('output') !== 'name') throw new Refused(`error: unexpected -o output mode: ${c.flag('output')}. We only support '-o name'`);
    if (c.on('force') && Number(c.flag('grace-period') ?? 0) > 0) throw new Refused('error: --force and --grace-period greater than 0 cannot be specified together');
    const dry = c.flag('dry-run') ?? 'none', left = (text: string) => notMissed(c, text);
    try { groups = await named(c, c.words, { every: true }); } catch (error) { if (error instanceof Refused && !left(error.message)) { ctx.out('No resources found\n'); return; } throw error; }
    if (groups.some(g => LISTED[g.kind.kind])) throw new Refused(`${groups.find(g => LISTED[g.kind.kind])!.kind.kind} の削除は、練習用の環境では使えません（見るだけです）`);
    const things = groups.flatMap(g => g.things).filter(t => k.things.includes(t) || t.kind === 'EndpointSlice'), lacking = left(c.missing.join('\n'));
    if (!things.length) { if (lacking) throw new Refused(lacking); ctx.out('No resources found\n'); return; }
    for (const t of things) {
      if (t.kind === 'Namespace' && ['default', 'kube-system', 'kube-public'].includes(t.metadata.name)) throw new Refused(`Error from server (Forbidden): namespaces "${t.metadata.name}" is forbidden: this namespace may not be deleted`);
      if (t.kind === 'Node' && !k.statics) throw new Refused(`${t.kind.toLowerCase()} の削除は、練習用の環境ではまだ使えません`);
      const told = c.flag('output') === 'name' ? refOf(t) : `${refOf(t).replace('/', ' "')}" ${c.on('force') ? 'force ' : ''}deleted${t.metadata.namespace ? ` from ${t.metadata.namespace} namespace` : ''}${dryText(dry)}`;
      if (dry !== 'none') { ctx.out(`${told}\n`); continue; }
      // What it owns stays, and belongs to nobody (or to whoever takes it in).
      if (c.flag('cascade') === 'orphan') for (const one of k.things) if (one.metadata.ownerReferences?.[0]?.uid === t.metadata.uid) delete one.metadata.ownerReferences;
      remove(k, t);
      if (t.kind === 'Pod' && (c.on('now') || c.on('force') || c.flag('grace-period')) && t.run) t.run.gone = k.at + (c.on('force') ? 0 : Number(c.flag('grace-period') ?? 1) * 1000);
      ctx.out(`${told}\n`);
    }
    if (dry === 'none' && c.flag('wait') !== 'false') await until(c, 60, () => !things.some(t => k.things.includes(t)));
    if (lacking) throw new Refused(lacking);
  },
  async logs(c) {
    const { ctx, k } = c, word = c.words[0], selector = c.flag('selector');
    if (!word && !selector) throw new Refused("error: expected 'logs [-f] [-p] (POD | TYPE/NAME) [-c CONTAINER]'.\nPOD or TYPE/NAME is a required argument for the logs command\nSee 'kubectl logs -h' for help and examples");
    if (c.flag('container') && c.words[1]) throw new Refused('error: only one of -c or an inline [CONTAINER] arg is allowed');
    if ((c.flag('container') ?? c.words[1]) && c.on('all-containers')) throw new Refused(`error: --all-containers=true should not be specified with container name ${c.flag('container') ?? c.words[1]}`);
    if (c.flag('since') && c.flag('since-time')) throw new Refused('error: at most one of `sinceTime` or `sinceSeconds` may be specified');
    if (c.flag('since-time') && Number.isNaN(Date.parse(c.flag('since-time')!))) throw new Refused(`error: parsing time "${c.flag('since-time')}" as "2006-01-02T15:04:05Z07:00": cannot parse "${c.flag('since-time')}" as "2006"`);
    if (c.flag('tail') !== undefined && !/^-?\d+$/.test(c.flag('tail')!)) throw new Refused(`error: invalid argument "${c.flag('tail')}" for "--tail" flag: strconv.ParseInt: parsing "${c.flag('tail')}": invalid syntax`);
    const span = c.flag('since') === undefined ? 0 : Math.ceil(duration(c.flag('since')!, 'since')), from = span ? k.at - span * 1000 : c.flag('since-time') ? Date.parse(c.flag('since-time')!) : 0, tail = Number(c.flag('tail') ?? (selector ? 10 : -1)), many = c.on('all-containers'), named_ = c.on('prefix') || c.on('all-pods');
    if (selector) c.may('list', kindFor('pod'), { ns: c.ns });
    const first = selector ? undefined : podOf(c, word), pods = selector ? all(k, 'Pod', c.ns).filter(selectorOf(selector)) : c.on('all-pods') && word.includes('/') ? podsOf(c, word) : [first!];
    if (pods.length > 1) for (const pod of pods) c.may('get', kindFor('pod'), { name: pod.metadata.name, ns: c.ns, sub: 'log' });
    else if (selector && pods[0]) c.may('get', kindFor('pod'), { name: pods[0].metadata.name, ns: c.ns, sub: 'log' });
    if (selector && !pods.length) { ctx.err(`No resources found in ${c.ns} namespace.\n`); return; }
    if (first && pods.length === 1 && word.includes('/') && podsOf(c, word).length > 1) ctx.err(`Found ${podsOf(c, word).length} pods, using pod/${first.metadata.name}\n`);
    type Line = Box['log'][number];
    const streams: { box: Box; show: (list: Line[]) => string }[] = [];
    for (const pod of pods) {
      const list = boxesOf(pod), usual = pod.metadata.annotations?.['kubectl.kubernetes.io/default-container'], want = c.flag('container') ?? c.words[1], own = pod.spec.containers;
      const chosen = many ? list : [list.find(([one]) => one.name === (want ?? usual)) ?? (want ? undefined : list.find(([one]) => one === own[0]))];
      if (!chosen[0]) throw new Refused(`error: container ${want} is not valid for pod ${pod.metadata.name}`);
      if (!many && !want && !usual && list.length > 1) ctx.err(`Defaulted container "${own[0].name}" out of: ${[...own.map(one => one.name), ...(pod.spec.initContainers ?? []).map(one => `${one.name} (init)`)].join(', ')}\n`);
      for (const [one, box] of chosen as [Container, Box | undefined][]) {
        const lost = pod.spec.nodeName && box ? LINES.map(ask => ask(k, pod.spec.nodeName)).find(Boolean) : null, asked = [c.on('follow') && 'follow=true', c.on('previous') && 'previous=true', c.flag('tail') && Number(c.flag('tail')) >= 0 && `tailLines=${c.flag('tail')}`, c.on('timestamps') && 'timestamps=true'].filter(Boolean).join('&');
        if (lost) throw new Refused(lost === 'Unauthorized' ? CLOSED(` ( pods/log ${pod.metadata.name})`) : `Error from server: Get "https://${/tcp (\S+):/.exec(lost)?.[1]}/containerLogs/${pod.metadata.namespace}/${pod.metadata.name}/${one.name}${asked && `?${asked}`}": ${lost}`);
        const why = !pod.spec.nodeName || !box ? `pod ${pod.metadata.name} does not have a host assigned`
          : box.state === 'waiting' && !box.last ? `container "${one.name}" in pod "${pod.metadata.name}" is waiting to start: ${box.reason === 'ImagePullBackOff' || box.reason === 'ErrImagePull' ? "trying and failing to pull image" : box.reason}`
          : c.on('previous') && !box.old.length && !box.restarts ? `previous terminated container "${one.name}" in pod "${pod.metadata.name}" not found` : '';
        if (why && c.on('ignore-errors')) { ctx.out(`Error from server (BadRequest): ${why}\n`); continue; }
        if (why) throw new Refused(`Error from server (BadRequest): ${why}`);
        streams.push({ box: box!, show: list => list.map(line => `${named_ ? `[pod/${pod.metadata.name}/${one.name}] ` : ''}${c.on('timestamps') ? `${new Date(line.at + 9 * 3_600_000).toISOString().replace('Z', '')}000000+09:00 ` : ''}${line.text}\n`).join('') });
      }
    }
    const most = Number(c.flag('max-log-requests') ?? 5);
    if (c.on('follow') && streams.length > most) throw new Refused(`error: you are attempting to follow ${streams.length} log streams, but maximum allowed concurrency is ${most}, use --max-log-requests to increase the limit`);
    for (const { box, show } of streams) { const lines = (c.on('previous') ? box.old : box.log).filter(line => line.at >= from); ctx.out(show(lines.slice(tail >= 0 ? Math.max(0, lines.length - tail) : 0))); }
    if (!c.on('follow') || c.on('previous')) return;
    // Until the last of them has ended.
    const open = streams.filter(({ box }) => box.state === 'running').map(one => ({ ...one, shown: one.box.log.length }));
    while (open.some(({ box }) => box.state === 'running')) {
      await ctx.sh.wait(0.5); cluster(ctx.m);
      for (const one of open) { ctx.out(one.show(one.box.log.slice(one.shown))); one.shown = one.box.log.length; }
    }
  },
  async exec(c) {
    const words = c.rest ?? c.words.slice(1);
    if (!c.words[0]) throw new Refused('error: pod, type/name or --filename must be specified');
    if (!words.length) throw new Refused('error: you must specify at least one command for the container');
    const pod = podOf(c, c.words[0]);
    boxIn(c, pod);
    const status = await inside(c, pod, words);
    if (status) c.ctx.err(`command terminated with exit code ${status}\n`);
    return status;
  },
  async label(c) {
    const at = c.words.findIndex((word, i) => i > 0 && (word.includes('=') || word.endsWith('-'))), changes = c.words.slice(at);
    if (at < 1) throw new Refused('error: at least one label update is required');
    for (const change of changes) {
      const parts = change.split('='), why = parts.length > 1 ? labelValue(parts[1]) : null;
      if (parts.length > 2) throw new Refused(`error: invalid label spec: ${change}`);
      if (why) throw new Refused(`error: invalid label value: "${change}": ${why}`);
      if (parts.length < 2 && !change.endsWith('-')) throw new Refused(`error: unknown label spec: ${change}`);
      if (parts.length < 2 && changes.some(other => other.startsWith(`${change.slice(0, -1)}=`))) throw new Refused('error: can not both modify and remove a label in the same command');
    }
    for (const { things } of await named(c, c.words.slice(0, at), { every: true })) for (const t of things) {
      const labels = { ...t.metadata.labels };
      for (const change of changes) {
        const [key, value] = change.split('=');
        if (value === undefined) { delete labels[key.slice(0, -1)]; continue; }
        if (key in labels && labels[key] !== value && !c.on('overwrite')) throw new Refused(`error: '${key}' already has a value (${labels[key]}), and --overwrite is false`);
        labels[key] = value;
      }
      const faults: string[] = [];
      checkLabels(labels, 'metadata.labels', faults);
      if (faults.length) throw new Refused(`The ${t.kind} "${t.metadata.name}" is invalid: ${faults.length > 1 ? `\n${faults.map(f => `* ${f}`).join('\n')}` : faults[0]}`);
      const off = changes.every(change => !change.includes('=')), same = JSON.stringify(labels) === JSON.stringify(t.metadata.labels ?? {}), dry = c.flag('dry-run') ?? 'none';
      for (const word of LABELED.flatMap(ask => ask(c.k, t, labels))) c.ctx.err(`Warning: ${word}\n`);
      if (dry === 'none') { t.metadata.labels = labels; step(c.k); }
      c.ctx.out(`${refOf(t)} ${same ? 'not labeled' : off ? 'unlabeled' : 'labeled'}${dry === 'none' ? '' : dry === 'server' ? ' (server dry run)' : ' (dry run)'}\n`);
    }
  },
  async edit(c) {
    const { ctx } = c, { kind, things: [t] } = (await named(c, c.words))[0], path = `/tmp/kubectl-edit-${c.k.made + 1000}.yaml`, shown = plainThing(t);
    delete (shown.metadata as Obj).ownerReferences;
    const annotations = (shown.metadata as Obj).annotations as Obj | undefined;
    const last = annotations?.[LAST];
    if (last) delete annotations[LAST];
    const sub = c.flag('subresource');
    if (sub && sub !== 'resize') throw new Refused(`--subresource=${sub}: kubectl edit では、練習用の環境では使えません（resize が使えます）`);
    const doc = await edited(c, path, `# Please edit the object below. Lines beginning with a '#' will be ignored,\n# and an empty file will abort the edit. If an error occurs while saving this file will be\n# reopened with the relevant failures.\n#\n${writeYaml(shown)}`);
    if (doc === undefined) return;
    // What `apply` keeps there is not shown, and stays.
    if (last && isMap(doc) && isMap(doc.metadata)) doc.metadata.annotations = { ...(doc.metadata.annotations as Obj), [LAST]: last };
    if (sub) resize(c, t, readThing(doc, path, c.ns).thing); else put(c.k, { ...readThing(doc, path, c.ns), kind }, 'replace');
    for (const word of WARNED.splice(0)) ctx.err(`Warning: ${word}\n`);
    ctx.m.fs.unlink(path, ctx.sh.cred);
    ctx.out(`${refOf(t)} edited\n`);
  },
  async wait(c) {
    const how = c.flag('for') ?? '', m = /^condition=([\w-]+)(?:=(\w+))?$/i.exec(how), path = /^jsonpath=(\{.*\})(?:=(.*))?$/s.exec(how);
    if (!m && !path && how !== 'delete') throw new Refused(how ? `--for=${how}: 練習用の環境では condition=名前、jsonpath='{…}'=値、delete が使えます` : 'error: --for must be specified');
    let things: Thing[];
    try { things = (await named(c, c.words)).flatMap(g => g.things); } catch (error) { if (how === 'delete' && error instanceof Refused && /NotFound/.test(error.message)) return 0; throw error; }
    if (!things.length) { if (how === 'delete') return 0; throw new Refused('error: no matching resources found'); }
    const good = (t: Thing) => how === 'delete' ? !c.k.things.includes(t) : path ? (value => path[2] === undefined ? value !== '' : value === path[2])(jsonPath(path[1], plainThing(t)))
      : t.kind === 'Pod' && /^ready$/i.test(m![1]) ? isReady(t) === ((m![2] ?? 'true').toLowerCase() === 'true') : !!t.status?.conditions?.some(one => one.type.toLowerCase() === m![1].toLowerCase() && one.status.toLowerCase() === (m![2] ?? 'true').toLowerCase());
    const met = new Set<Thing>(), ok = await until(c, seconds(c.flag('timeout'), 30), () => { for (const t of things) if (!met.has(t) && good(t)) { met.add(t); c.ctx.out(`${refOf(t)} condition met\n`); } return met.size === things.length; });
    if (!ok) for (const t of things) if (!met.has(t)) c.ctx.err(`error: timed out waiting for the condition on ${kindOf(t).plural}/${t.metadata.name}\n`);
    return ok ? 0 : 1;
  },
  async version(c) {
    const how = c.flag('output'), client = c.ctx.m.parts.has('kube-node') ? versionOn(c.ctx.m, 'kubectl') : VERSION;
    if (how !== undefined && how !== 'json' && how !== 'yaml') throw new Refused("error: --output must be 'yaml' or 'json'");
    if (how) {
      // The client says nothing of what it would emulate.
      const server = JSON.parse(RAW['/version'](c.k)) as Obj, own = (JSON.parse(RAW['/version']({ ...c.k, version: client })) as Obj), told: Obj = { clientVersion: Object.fromEntries(Object.entries(own).filter(([key]) => !/^(emulation|minCompat)/.test(key))), kustomizeVersion: 'v5.7.1', ...(!c.on('client') && { serverVersion: server }) };
      c.ctx.out(how === 'yaml' ? writeYaml(told) : `${JSON.stringify(told, null, 2)}\n`);
      return;
    }
    c.ctx.out(`Client Version: ${client}\nKustomize Version: v5.7.1\n${c.on('client') ? '' : `Server Version: ${c.k.version ?? VERSION}\n`}`);
  },
  async 'cluster-info'(c) { c.ctx.out('Kubernetes control plane is running at https://192.168.1.30:6443\nCoreDNS is running at https://192.168.1.30:6443/api/v1/namespaces/kube-system/services/kube-dns:dns/proxy\n\nTo further debug and diagnose cluster problems, use \'kubectl cluster-info dump\'.\n'); },
};
// The pods behind a deployment, a job or a service ('deploy/web'), the ready ones first.
function podsOf(c: Call, word: string): Thing[] {
  const [type, name] = word.split('/'), kind = kindFor(type), t = find(c.k, kind.kind, name, c.ns);
  if (!t) throw notFound(kind, name);
  return kind.kind === 'Pod' ? [t] : all(c.k, 'Pod', c.ns).filter(p => matches(p.metadata.labels, kind.kind === 'Service' ? t.spec.selector : t.spec.selector?.matchLabels)).sort((a, b) => Number(isReady(b)) - Number(isReady(a)));
}
// Lets the learner change a text in the editor and reads it back; undefined when nothing came of it, which is told.
async function edited(c: Call, path: string, text: string): Promise<Value | undefined> {
  const { ctx } = c;
  ctx.m.fs.write(path, text, ctx.sh.cred);
  await openIn(ctx, path);
  const now = ctx.m.fs.read(path, ctx.sh.cred), said = (one: string) => one.replace(/^#.*\n?/gm, '');
  if (said(now) === said(text)) { ctx.err('Edit cancelled, no changes made.\n'); return undefined; }
  if (!said(now).trim()) { ctx.err('Edit cancelled, saved file was empty.\n'); return undefined; }
  try { return readYaml(now)[0]; } catch (error) { throw new Refused(`error: ${(error as Error).message}\nA copy of your changes has been stored to "${path}"\nerror: Edit cancelled, no valid changes were saved.`); }
}
// `kubectl apply view-last-applied`, edit-last-applied and set-last-applied: what `apply` keeps of the file on the object. The object itself stays as it is.
async function lastApplied(c: Call) {
  const [what, ...words] = c.words, { ctx } = c;
  if (!/^(view|edit|set)-last-applied$/.test(what)) throw new Refused(`error: Unexpected args: [${c.words.join(' ')}]\nSee 'kubectl apply -h' for help and examples`);
  if (what === 'set-last-applied') {
    if (!c.flags.filename) throw new Refused('error: must specify one of -f');
    for (const { kind, thing } of await manifests(c)) {
      const t = find(c.k, kind.kind, thing.metadata.name, thing.metadata.namespace);
      if (!t) throw notFound(kind, thing.metadata.name);
      c.may('patch', kind, { name: thing.metadata.name, ns: thing.metadata.namespace });
      if (!t.metadata.annotations?.[LAST] && !c.on('create-annotation')) throw new Refused(`error: no last-applied-configuration annotation found on resource: ${thing.metadata.name}, to create the annotation, run the command with --create-annotation`);
      t.metadata.annotations = { ...t.metadata.annotations, [LAST]: lastOf(thing) };
      ctx.out(`${refOf(t)} configured\n`);
    }
    return;
  }
  const things = (await named(c, words)).flatMap(g => g.things), how = c.flag('output') ?? 'yaml';
  if (how !== 'yaml' && how !== 'json') throw new Refused(`error: Unexpected -o output mode: ${how}, the flag 'output' must be one of yaml|json`);
  for (const t of things) {
    const text = t.metadata.annotations?.[LAST];
    if (!text) throw new Refused(what === 'view-last-applied' ? `error: no last-applied-configuration annotation found on resource: ${t.metadata.name}` : 'error: no last-applied-configuration annotation found on resources, to create the annotation, use command `kubectl apply set-last-applied --create-annotation`');
    const now = JSON.parse(text) as Obj, shown = how === 'json' ? `${JSON.stringify(sorted(now), null, 2)}\n` : writeYaml(now);
    if (what === 'view-last-applied') { ctx.out(shown); continue; }
    c.may('patch', kindOf(t), { name: t.metadata.name, ns: t.metadata.namespace });
    const path = `/tmp/kubectl-edit-${c.k.made + 1000}.${how}`, doc = await edited(c, path, `# Please edit the 'last-applied-configuration' annotations below.\n# Lines beginning with a '#' will be ignored, and an empty file will abort the edit.\n#\n${shown}`);
    if (doc === undefined) continue;
    t.metadata.annotations![LAST] = lastOf(readThing(doc, path, c.ns).thing);
    ctx.m.fs.unlink(path, ctx.sh.cred);
    ctx.out(`${refOf(t)} edited\n`);
  }
}
// `--subresource=resize`: another share of cpu and memory for the containers of a pod that runs, without a new start.
export function resize(c: Call, t: Thing, next: Thing, dry = false) {
  if (t.kind !== 'Pod') throw new Refused('Error from server (NotFound): the server could not find the requested resource');
  c.may('patch', kindOf(t), { name: t.metadata.name, ns: t.metadata.namespace, sub: 'resize' });
  const rest = (spec: Spec) => stable({ ...spec, containers: spec.containers.map(one => ({ ...one, resources: null })), initContainers: spec.initContainers?.map(one => one.restartPolicy === 'Always' ? { ...one, resources: null } : one) }), faults: string[] = [], bad = (why: string) => new Refused(`The Pod "${t.metadata.name}" is invalid: ${why}`);
  completePod(next.spec, 'spec', faults);
  if (faults.length) throw bad(faults.length > 1 ? `\n${faults.map(f => `* ${f}`).join('\n')}` : faults[0]);
  if (rest(next.spec) !== rest(t.spec)) throw bad('spec: Forbidden: only cpu and memory resources are mutable');
  if (qosOf(next) !== qosOf(t)) throw bad(`spec: Invalid value: "${qosOf(next)}": Pod QOS Class may not change as a result of resizing`);
  if (t.spec.nodeName && lacks(c.k, { ...t, spec: next.spec }, t.spec.nodeName, [t]).length) throw new Refused('ノードの空きより大きくする resize（PodResizePending になる場合）は、練習用の環境では使えません');
  if (!dry) { t.spec = { ...next.spec, nodeName: t.spec.nodeName }; step(c.k); }
}
export function podOf(c: Call, word: string): Thing {
  const [type, name] = word.includes('/') ? word.split('/') : ['pod', word], kind = kindFor(type), allowed = (pod: Thing) => { if (PODS[c.what]) does(c, kindFor('pod'), pod, [PODS[c.what]]); return pod; };
  c.may('get', kind, { name, ns: c.ns });
  const t = find(c.k, kind.kind, name, c.ns);
  if (!t) throw notFound(kind, name);
  if (kind.kind === 'Pod') return allowed(t);
  const pods = podsOf(c, word);
  if (!pods.length) throw new Refused(`error: timed out waiting for the condition`);
  return allowed(pods[0]);
}
// A container of a pod by its name (-c), or the first one, and how it stands.
export function boxIn(c: Call, pod: Thing, tell = true): [Container, Box] {
  const want = c.flag('container'), list = boxesOf(pod), usual = pod.metadata.annotations?.['kubectl.kubernetes.io/default-container'], own = pod.spec.containers, found = list.find(([one]) => one.name === (want ?? usual ?? own[0].name)) ?? (want ? undefined : list.find(([one]) => one === own[0]));
  if (!found) throw new Refused(`Error from server (BadRequest): container ${want} is not valid for pod ${pod.metadata.name}`);
  if (!want && !usual && list.length > 1 && tell) c.ctx.err(`Defaulted container "${own[0].name}" out of: ${[...own.map(one => one.name), ...(pod.spec.initContainers ?? []).map(one => `${one.name} (init)`)].join(', ')}\n`);
  if (!pod.spec.nodeName) throw new Refused(`Error from server (BadRequest): pod ${pod.metadata.name} does not have a host assigned`);
  if (/^(Succeeded|Failed)$/.test(pod.status.phase ?? '')) throw new Refused(`error: cannot exec into a container in a completed pod; current phase is ${pod.status.phase}`);
  const lost = LINES.map(ask => ask(c.k, pod.spec.nodeName)).find(Boolean);
  if (lost) throw new Refused(lost === 'Unauthorized' ? 'error: Internal error occurred: unable to upgrade connection: Unauthorized' : `Error from server: error dialing backend: ${lost}`);
  if (found[1]?.state !== 'running') throw new Refused(`error: Internal error occurred: unable to upgrade connection: container not found ("${found[0].name}")`);
  return found as [Container, Box];
}
// A command inside a container: what runs there is in ./pod-shell.ts; the programs of other families (INSIDE) come before its own.
export async function inside(c: Call, pod: Thing, words: string[]): Promise<number> {
  const { ctx, k } = c, [one, box] = boxIn(c, pod, false), typing = c.on('stdin') && c.on('tty') && ctx.in.tty, { since } = box;
  const io: Io = { in: { text: c.on('stdin') && !ctx.in.tty ? await ctx.in.all() : '', pos: 0 }, out: text => ctx.out(text), err: text => ctx.err(text), tty: c.on('tty') && ctx.outTty };
  let waited = 0, stopped = false;
  const wait = async (seconds: number) => {
    for (let left = seconds; left > 0; left -= 1) { await ctx.sh.wait(Math.min(left, 1)); if (stopped) { stopped = false; throw new Interrupted(); } cluster(ctx.m); if (!k.things.includes(pod) || box.state !== 'running' || box.since !== since) return false; if (ctx.sh.host.instant && ++waited > 20_000) return false; }
    return true;
  };
  // Typed into a terminal, Ctrl+C goes to what runs in the container, not to kubectl.
  const root = ctx.sh.root(), was = root.relay;
  if (typing) root.relay = signal => { if (signal === 2) { stopped = true; root.host.write('^C'); } };
  try { return await session(k, pod, one, box, words, io, {
    wait,
    call: async (name, args, at) => {
      const added = await INSIDE[name]?.({ ...c, ctx: { ...ctx, out: at.out, err: at.err, in: new Input(at.in.text.slice(at.in.pos)) } }, pod, args);
      if (typeof added === 'number') return added;
      const got = outside(k, pod, one, box, name, args, at);
      if (got?.took) await wait(got.took);
      return got?.status ?? null;
    },
    fault: why => { throw new Refused(`error: Internal error occurred: Internal error occurred: error executing command in container: failed to exec in container: failed to start exec "${pod.metadata.uid.replace(/-/g, '')}": OCI runtime exec failed: exec failed: unable to start container process: ${why}`); },
  }, typing ? async prompt => { try { return await ctx.sh.host.ask(prompt); } catch (error) { if (error instanceof Killed && error.signal === 2) return '\x03'; throw error; } } : undefined); } catch (error) { if (error instanceof Interrupted) { ctx.out('\n'); return 130; } throw error; } finally { root.relay = was; }
}

export async function kubectl(ctx: Ctx, args: string[]): Promise<number> {
  const k = cluster(ctx.m);
  if (!k) return ctx.fail('練習用のクラスタが用意されていません', 1);
  try {
    const parsed = parse(args), [name, ...words] = parsed.words, flag = (key: string) => parsed.flags[key]?.at(-1), on = (key: string) => flag(key) === 'true';
    if (!name || on('help')) { ctx.out('練習用の kubectl で使えるもの: ' + Object.keys(COMMANDS).join('、') + '\n'); return 0; }
    const run = COMMANDS[name];
    for (const t of k.things) count(t);
    if (!run) { ctx.err(`${name}: このサブコマンドは、練習用の環境ではまだ使えません（使えるもの: ${Object.keys(COMMANDS).join('、')}）\n`); return 2; }
    if (!/^(apply|create|run|expose|delete|scale|autoscale|rollout|set|label|annotate|patch|replace)$/.test(name) && (flag('dry-run') ?? 'none') !== 'none') throw new Unknown(`--dry-run: kubectl ${name} では、練習用の環境では使えません`);
    return await run({ ...parsed, words, ctx, k, flag, on, what: name, ...SESSION.open(ctx, k, name, words, parsed.flags) }) ?? 0;
  } catch (error) {
    if (error instanceof Refused || error instanceof Unknown) { ctx.err(`${error.message}\n`); return error instanceof Unknown ? 2 : 1; }
    if (error instanceof FsError) { ctx.err(`error: ${error.message}\n`); return 1; }
    throw error;
  }
}
export type { Spec };
