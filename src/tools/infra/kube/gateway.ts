// The ways in by names and paths: Ingress with a made-up ingress controller, and the Gateway API with a made-up gateway controller. Neither controller is there
// until a lab puts it in (`practice-cluster ingress`, `practice-cluster gateway`), and the kinds of the Gateway API are not either (`gateway-api`).
import { add, addKind, all, BOOT, CONTROLLERS, find, IMAGES, isReady, KINDS, remove, SYNC, tell, type Cluster, type Kind, type Thing } from './cluster.ts';
import { CREATE, make, VALUED } from './kubectl.ts';
import { COMPLETE, names, plainThing, Refused, SHAPES, TOP, type Shape } from './manifest.ts';
import { AGE, eventsOf, field, lines, NAME, notes, REPORTS, TABLES } from './print.ts';
import { few, install, program, reach, up } from './network.ts';
import { chosen } from './policy.ts';
import { SWITCHES } from './switches.ts';
import { balancerIps, behind, connect, errorPage, network, nodeIp, PROGRAMS, replyOf, type Asked, type Cert, type Page, type ServicePort } from './traffic.ts';
import type { Obj, Value } from './yaml.ts';

const HOST = /^(\*\.)?[a-z0-9]([-a-z0-9]*[a-z0-9])?(\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$/;
const bare = (host: string) => host.replace(/:\d+$/, '').toLowerCase();
// How well a name fits a pattern: 0 not at all; a name itself before *.…, and of those the longer. `deep`: * stands for several words (Gateway API).
const namely = (pattern: string | undefined, host: string, deep = false) => !pattern || pattern === '*' ? 1 : pattern === host ? 10_000 : pattern.startsWith('*.') && host.endsWith(pattern.slice(1)) && (deep || !host.slice(0, -pattern.length + 1).includes('.')) ? 1 + pattern.length : 0;
// Whether a path fits: Prefix goes by whole words between the slashes.
const along = (type: string, path: string, asked: string) => { const at = asked.replace(/[?#].*$/, ''), clean = path.replace(/\/+$/, ''); return type === 'Exact' ? at === path : at === clean || at.startsWith(`${clean}/`) || clean === ''; };

// Hands a request on to a service, as a proxy does that goes to the pods itself: its answer, or what the proxy says when there is none.
function pass(k: Cluster, from: Thing, service: Thing | undefined, port: ServicePort | undefined, asked: Asked, server: string): Page {
  const list = service && port ? behind(k, service, port) : [];
  if (!list.length) return errorPage(503, server);
  const state = network(k), key = `${service!.metadata.uid} ${from.metadata.uid}`, n = state.counts[key] = (state.counts[key] ?? -1) + 1, to = list[n % list.length];
  const link = connect(k, to.ip, to.port, from, { picked: true }), got = link.error ? link : replyOf(k, link, { ...asked, secure: false, source: link.source });
  return 'page' in got ? { status: got.status, body: got.page, headers: got.headers.filter(([name]) => !/^(date|server|content-(type|length))$/i.test(name)), type: got.headers.find(([name]) => name === 'Content-Type')?.[1], server, wait: got.wait } : got.error === 'timeout' ? { ...errorPage(504, server), wait: 5 } : errorPage(502, server);
}
const forwarded = (asked: Asked): [string, string][] => [...asked.headers, ['X-Forwarded-For', asked.source], ['X-Forwarded-Proto', asked.secure ? 'https' : 'http'], ['X-Forwarded-Host', bare(asked.host)]];
// The name in a certificate made for the practice cluster (see `practice-cluster cert`), or that of the secret.
function certOf(secret: Thing | undefined): Cert | null {
  const text = secret?.data?.['tls.crt'];
  if (!text) return null;
  let subject = secret!.metadata.name;
  try { subject = /CN ?= ?([^\s,;/]+)/.exec(atob(atob(text).replace(/-----[^-]+-----|\s/g, '')))?.[1] ?? subject; } catch { /* a real one: its name stays unread */ }
  return { subject, issuer: subject, names: [subject] };
}
const tlsSecret = (k: Cluster, name: string, namespace: string) => { const one = find(k, 'Secret', name, namespace); return one?.type === 'kubernetes.io/tls' && one.metadata.namespace === namespace ? one : undefined; };

// Ingress
interface Backend { service?: { name: string; port?: { number?: number; name?: string } }; resource?: Obj }
interface IngressSpec { ingressClassName?: string; defaultBackend?: Backend; rules?: { host?: string; http?: { paths: { path?: string; pathType?: string; backend: Backend }[] } }[]; tls?: { hosts?: string[]; secretName?: string }[] }
const specOf = (t: Thing) => t.spec as unknown as IngressSpec, classOf = (t: Thing) => (t.spec as unknown as { controller: string; parameters?: Obj });
addKind('Ingress', 'ingresses', 'ing', 'networking.k8s.io'); addKind('IngressClass', 'ingressclasses', '', 'networking.k8s.io', { namespaced: false });
const BACKEND: Shape = { service: { name: null, port: names('number name') }, resource: names('apiGroup kind name') };
SHAPES.Ingress = { ...TOP, spec: { ingressClassName: null, defaultBackend: BACKEND, tls: names('hosts secretName'), rules: { host: null, http: { paths: { path: null, pathType: null, backend: BACKEND } } } } };
SHAPES.IngressClass = { ...TOP, spec: { controller: null, parameters: names('apiGroup kind name namespace scope') } };
const DEFAULT_CLASS = 'ingressclass.kubernetes.io/is-default-class', CONTROLLER = 'example.com/ingress-controller';
COMPLETE.IngressClass = (_, thing, faults, had) => { const { controller } = classOf(thing); if (!controller) faults.push('spec.controller: Required value'); else if (!/^[^/]+\.[^/]+\/.+$/.test(controller)) faults.push(`spec.controller: Invalid value: "${controller}": must be a domain-prefixed path (such as "acme.io/foo")`); if (had && classOf(had).controller !== controller) faults.push(`spec.controller: Invalid value: "${controller}": field is immutable`); };
function backendFaults(backend: Backend | undefined, path: string, faults: string[]) {
  if (!backend || (!backend.service && !backend.resource)) { faults.push(`${path}: Required value: must provide \`service\` or \`resource\``); return; }
  if (backend.resource) throw new Refused(`${path}.resource: resource のバックエンドは、練習用の環境では使えません`);
  const { name, port } = backend.service!;
  if (!name) faults.push(`${path}.service.name: Required value`);
  if (!port || (port.number === undefined && !port.name)) faults.push(`${path}: Required value: port name or number is required`);
  else if (port.number !== undefined && port.name) faults.push(`${path}: Invalid value: "": cannot set both port name & port number`);
}
COMPLETE.Ingress = (k, thing, faults, had) => {
  const spec = specOf(thing);
  if (!spec.rules?.length && !spec.defaultBackend) faults.push('spec: Invalid value: []: either `defaultBackend` or `rules` must be specified');
  if (spec.defaultBackend) backendFaults(spec.defaultBackend, 'spec.defaultBackend', faults);
  spec.rules?.forEach((rule, i) => {
    if (rule.host && /^\d+(\.\d+){3}$/.test(rule.host)) faults.push(`spec.rules[${i}].host: Invalid value: "${rule.host}": must be a DNS name, not an IP address`);
    else if (rule.host && !HOST.test(rule.host)) faults.push(`spec.rules[${i}].host: Invalid value: "${rule.host}": a lowercase RFC 1123 subdomain must consist of lower case alphanumeric characters, '-' or '.', and must start and end with an alphanumeric character (e.g. 'example.com', regex used for validation is '[a-z0-9]([-a-z0-9]*[a-z0-9])?(\\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*')`);
    if (rule.http && !rule.http.paths?.length) faults.push(`spec.rules[${i}].http.paths: Required value`);
    rule.http?.paths?.forEach((one, n) => {
      const path = `spec.rules[${i}].http.paths[${n}]`;
      if (!one.pathType) faults.push(`${path}.pathType: Required value: pathType must be specified`);
      else if (!['Exact', 'ImplementationSpecific', 'Prefix'].includes(one.pathType)) faults.push(`${path}.pathType: Unsupported value: "${one.pathType}": supported values: "Exact", "ImplementationSpecific", "Prefix"`);
      if (one.pathType !== 'ImplementationSpecific' && !one.path?.startsWith('/')) faults.push(`${path}.path: Invalid value: "${one.path ?? ''}": must be an absolute path`);
      else if (one.path && /\/\/|\/\.\.?(\/|$)|%2f/i.test(one.path)) faults.push(`${path}.path: Invalid value: "${one.path}": must not contain '//'`);
      backendFaults(one.backend, `${path}.backend`, faults);
    });
  });
  // The class of those that name none: the one marked as the default, given when they are made.
  if (!had && !spec.ingressClassName) {
    const marked = all(k, 'IngressClass').filter(c => c.metadata.annotations?.[DEFAULT_CLASS] === 'true');
    if (marked.length) spec.ingressClassName = marked.sort((a, b) => b.metadata.creationTimestamp.localeCompare(a.metadata.creationTimestamp) || a.metadata.name.localeCompare(b.metadata.name))[0].metadata.name;
  }
  if (!had) thing.status = { loadBalancer: {} } as Thing['status'];
};
const portWord = (b: Backend) => b.service?.port?.name ?? String(b.service?.port?.number ?? '');
const portOf = (service: Thing | undefined, b: Backend) => service?.spec.ports?.find(p => b.service?.port?.name ? p.name === b.service.port.name : p.port === b.service?.port?.number);
const isTls = (t: Thing) => !!specOf(t).tls?.length;
TABLES.Ingress = { columns: [NAME, ['CLASS', t => specOf(t).ingressClassName ?? '<none>'], ['HOSTS', t => few([...new Set((specOf(t).rules ?? []).map(r => r.host || '*'))]) || '*'], ['ADDRESS', t => balancerIps(t).join(',')], ['PORTS', t => isTls(t) ? '80, 443' : '80'], AGE] };
TABLES.IngressClass = { columns: [NAME, ['CONTROLLER', t => classOf(t).controller], ['PARAMETERS', t => { const { parameters: p } = classOf(t); return p ? `${p.apiGroup ? `${p.kind as string}.${p.apiGroup as string}` : p.kind as string}/${p.name as string}` : '<none>'; }], AGE] };
REPORTS.IngressClass = (k, t) => field('Name', t.metadata.name, 14) + field('Labels', lines(t.metadata.labels, 14), 14) + field('Annotations', notes(t, 14), 14) + field('Controller', classOf(t).controller, 14) + eventsOf(k, t, 14);
REPORTS.Ingress = (k, t) => {
  const { metadata: meta } = t, spec = specOf(t), w = 18, rules = (spec.rules ?? []).filter(r => r.http);
  const backend = (b: Backend) => { const service = find(k, 'Service', b.service!.name, meta.namespace), word = `${b.service!.name}:${portWord(b)}`; if (!service) return `${word} (<error: services "${b.service!.name}" not found>)`; // One it does not find counts for kubectl as one without a name.
    const port = portOf(service, b) ?? service.spec.ports?.find(p => !p.name); return `${word} (${port ? reach(k, service, port) : ''})`; };
  const last = spec.defaultBackend ? backend(spec.defaultBackend) : '<default>', hosts = Math.max(4, ...rules.map(r => (r.host || '*').length)) + 2, paths = Math.max(4, ...rules.flatMap(r => r.http!.paths.map(p => (p.path ?? '').length + 1))) + 2;
  return field('Name', meta.name, w) + field('Labels', lines(meta.labels, w), w) + field('Namespace', meta.namespace!, w) + field('Address', balancerIps(t).join(','), w) + field('Ingress Class', spec.ingressClassName ?? '<none>', w) + field('Default backend', last, w)
    + (spec.tls?.length ? `TLS:\n${spec.tls.map(one => `  ${one.secretName ?? 'SNI routes'} terminates ${one.hosts?.join(',') ?? ''}\n`).join('')}` : '')
    + `Rules:\n  ${'Host'.padEnd(hosts)}${'Path'.padEnd(paths)}Backends\n  ${'----'.padEnd(hosts)}${'----'.padEnd(paths)}--------\n`
    + (rules.length ? rules.map(r => `  ${r.host || '*'}\n${r.http!.paths.map(p => `  ${' '.repeat(hosts)}${`${p.path ?? ''} `.padEnd(paths)}${backend(p.backend)}\n`).join('')}`).join('') : `  ${'*'.padEnd(hosts)}${'*'.padEnd(paths)}${last}\n`)
    + field('Annotations', notes(t, w - 4), w - 4) + eventsOf(k, t, w - 4);
};
for (const name of ['rule', 'class', 'default-backend', 'annotation']) VALUED.add(name);
CREATE.ingress = CREATE.ing = (c, [name]) => {
  const rules: NonNullable<IngressSpec['rules']> = [], tls: NonNullable<IngressSpec['tls']> = [], asked = c.flags.rule ?? [], last = c.flag('default-backend');
  if (!asked.length && !last) throw new Refused('error: not enough information provided: every ingress has to either specify a default-backend (which catches all traffic) or a list of rules (which catch specific paths)');
  const backend = (text: string, whole: string): Backend => { const [service, port, more] = text.split(':'); if (!service || !port || more !== undefined) throw new Refused(`error: ${whole === last ? 'default-backend should be in format servicename:serviceport' : `rule ${whole} is invalid and should be in format host/path=svcname:svcport[,tls[=secret]]`}`); return { service: { name: service, port: /^\d+$/.test(port) ? { number: Number(port) } : { name: port } } }; };
  for (const text of asked) {
    const m = /^([^/]*)(\/[^=]*)=([^,]+)(?:,\s*tls(?:=(.*))?)?$/.exec(text);
    if (!m) throw new Refused(`error: rule ${text} is invalid and should be in format host/path=svcname:svcport[,tls[=secret]]`);
    const [, host, path, to, secret] = m, wide = path.endsWith('*'), one = { backend: backend(to, text), path: wide ? path.slice(0, -1) || '/' : path, pathType: wide ? 'Prefix' : 'Exact' }, had = rules.find(r => (r.host ?? '') === host);
    if (had) had.http!.paths.push(one); else rules.push({ ...(host && { host }), http: { paths: [one] } });
    if (/,\s*tls(=|$)/.test(text)) { const same = tls.find(entry => entry.secretName === (secret || undefined)); if (same) { if (host && !same.hosts?.includes(host)) (same.hosts ??= []).push(host); } else tls.push({ ...(host && { hosts: [host] }), ...(secret && { secretName: secret }) }); }
  }
  const annotations = Object.fromEntries((c.flags.annotation ?? []).map(one => { const [key, value] = one.split(/=(.*)/s); return [key, value ?? '']; }));
  make(c, { apiVersion: 'networking.k8s.io/v1', kind: 'Ingress', metadata: { ...(c.flags.annotation && { annotations }), name }, spec: { ...(last && { defaultBackend: backend(last, last) as unknown as Obj }), ...(c.flag('class') && { ingressClassName: c.flag('class')! }), ...(rules.length && { rules: rules as unknown as Value }), ...(tls.length && { tls: tls as unknown as Value }) }, status: { loadBalancer: {} } });
};

// The made-up ingress controller: a Deployment and a Service, that serve the Ingresses of the classes naming it.
const SPACE = 'ingress-system', INGRESS = 'ingress-controller', LABELS = { app: INGRESS };
IMAGES[`registry.example.com/${INGRESS}`] = { tags: /^1\.0$/, log: () => ['ingress controller started', 'listening on :80 and :443'] };
const served = (k: Cluster) => all(k, 'Ingress').filter(t => { const name = specOf(t).ingressClassName; return name !== undefined && all(k, 'IngressClass').some(c => c.metadata.name === name && classOf(c).controller === CONTROLLER); });
const older = (a: Thing, b: Thing) => a.metadata.creationTimestamp.localeCompare(b.metadata.creationTimestamp) || `${a.metadata.namespace}/${a.metadata.name}`.localeCompare(`${b.metadata.namespace}/${b.metadata.name}`);
PROGRAMS[`registry.example.com/${INGRESS}`] = {
  ports: () => [80, 443],
  cert: (k, _, port, host) => {
    if (port !== 443) return null;
    const found = served(k).sort(older).flatMap(t => (specOf(t).tls ?? []).filter(one => (one.hosts ?? specOf(t).rules?.map(r => r.host ?? '*') ?? []).some(name => namely(name, bare(host)) > 1)).map(one => certOf(tlsSecret(k, one.secretName ?? '', t.metadata.namespace!)))).find(Boolean);
    return found ?? { subject: 'Ingress Controller Fake Certificate', issuer: 'Ingress Controller Fake Certificate', names: [] };
  },
  page: (k, pod, _, asked) => {
    const host = bare(asked.host), list = served(k).sort(older), rules = list.flatMap(t => (specOf(t).rules ?? []).filter(r => r.http).map(r => ({ t, host: r.host, paths: r.http!.paths, fit: namely(r.host, host) }))).filter(r => r.fit), best = Math.max(0, ...rules.map(r => r.fit));
    const paths = rules.filter(r => r.fit === best).flatMap(r => r.paths.map(p => ({ t: r.t, p }))).filter(({ p }) => along(p.pathType!, p.path || '/', asked.path)).sort((a, b) => (b.p.path ?? '').length - (a.p.path ?? '').length || Number(b.p.pathType === 'Exact') - Number(a.p.pathType === 'Exact'));
    const last = best <= 1 ? list.find(t => specOf(t).defaultBackend) : rules.find(r => r.fit === best && specOf(r.t).defaultBackend)?.t, to = paths[0] ? { t: paths[0].t, b: paths[0].p.backend } : last && { t: last, b: specOf(last).defaultBackend! };
    if (!to) return errorPage(404, INGRESS);
    const service = find(k, 'Service', to.b.service!.name, to.t.metadata.namespace);
    return pass(k, pod, service, portOf(service, to.b), { ...asked, headers: forwarded(asked) }, INGRESS);
  },
};
CONTROLLERS.push(k => {
  const pod = all(k, 'Pod', SPACE).find(p => isReady(p) && p.metadata.labels?.app === INGRESS);
  if (!pod) return false;
  const service = find(k, 'Service', INGRESS, SPACE), mine = served(k), ips = service?.spec.type === 'LoadBalancer' ? balancerIps(service) : service?.spec.type === 'NodePort' ? [nodeIp(k, pod.spec.nodeName)!] : [];
  let moved = false;
  for (const t of all(k, 'Ingress')) {
    const own = mine.includes(t), want = own ? ips : t.metadata.annotations?.['example.com/seen'] ? [] : balancerIps(t);
    if (own && !k.events.some(e => e.reason === 'Sync' && e.object === `ingress/${t.metadata.name}` && e.namespace === t.metadata.namespace)) { tell(k, t, 'Sync', 'Scheduled for sync', INGRESS); moved = true; }
    if (want.join() === balancerIps(t).join()) continue;
    t.status = { loadBalancer: want.length ? { ingress: want.map(ip => ({ ip })) } : {} } as unknown as Thing['status'];
    moved = true;
  }
  return moved;
});
const nodePorts = (k: Cluster) => { const used = new Set(all(k, 'Service').flatMap(s => (s.spec.ports ?? []).map(p => p.nodePort))); return (port: number): Obj => used.has(port) ? {} : { nodePort: port }; };
SWITCHES.ingress = { help: '架空の Ingress コントローラーと IngressClass `practice` を入れる（load-balancer が先にあれば LoadBalancer、無ければ NodePort 30080・30443）。`default` を付けると既定のクラスにする', run: (k, words) => {
  const free = nodePorts(k), balanced = find(k, 'Deployment', 'load-balancer', 'load-balancer');
  install(k, [...program(INGRESS, SPACE, `registry.example.com/${INGRESS}:1.0`, [{ containerPort: 80, name: 'http' }, { containerPort: 443, name: 'https' }]),
    { apiVersion: 'v1', kind: 'Service', metadata: { labels: LABELS, name: INGRESS, namespace: SPACE }, spec: { ports: [{ name: 'http', port: 80, targetPort: 'http', ...free(30080) }, { name: 'https', port: 443, targetPort: 'https', ...free(30443) }], selector: LABELS, type: balanced ? 'LoadBalancer' : 'NodePort' } },
    { apiVersion: 'networking.k8s.io/v1', kind: 'IngressClass', metadata: { ...(words.includes('default') && { annotations: { [DEFAULT_CLASS]: 'true' } }), name: 'practice' }, spec: { controller: CONTROLLER } }]);
} };

// Gateway API
const GROUP = 'gateway.networking.k8s.io', GATEWAY_API: Omit<Kind, 'version'>[] = [['GatewayClass', 'gatewayclasses', 'gc', false], ['Gateway', 'gateways', 'gtw', true], ['HTTPRoute', 'httproutes', '', true], ['ReferenceGrant', 'referencegrants', 'refgrant', true]].map(([kind, plural, short, namespaced]) => ({ kind: kind as string, plural: plural as string, short: short ? [short as string] : [], group: GROUP, namespaced: namespaced as boolean }));
// The kinds are there for a cluster that has them: put into the list, or out of it, whenever a cluster is looked at.
const kindsFor = (k: Cluster) => { for (const one of GATEWAY_API) {
  const at = KINDS.findIndex(had => had.kind === one.kind && had.group === GROUP), on = find(k, 'CustomResourceDefinition', `${one.plural}.${GROUP}`) !== undefined;
  if (on && at < 0) KINDS.push({ ...one, version: 'v1' }); else if (!on && at >= 0) KINDS.splice(at, 1);
  // With its definition the objects of a kind go too.
  if (!on && k.things.some(t => t.kind === one.kind)) for (const t of all(k, one.kind)) remove(k, t);
} };
SYNC.push(kindsFor); BOOT.push(kindsFor); CONTROLLERS.push(kindsFor);
interface Condition { type: string; status: string; reason: string; message: string; observedGeneration?: number; lastTransitionTime?: string }
interface Ref { group?: string; kind?: string; name: string; namespace?: string }
interface Listener { name: string; hostname?: string; port: number; protocol: string; tls?: { mode?: string; certificateRefs?: Ref[] }; allowedRoutes?: { namespaces?: { from?: string; selector?: Parameters<typeof chosen>[1] }; kinds?: Obj[] } }
interface GatewaySpec { gatewayClassName: string; listeners: Listener[] }
interface GatewayStatus { addresses?: { type: string; value: string }[]; conditions?: Condition[]; listeners?: { name: string; attachedRoutes: number; supportedKinds: Obj[]; conditions: Condition[] }[] }
interface PathMatch { type?: string; value?: string }
interface Match { path?: PathMatch; headers?: { type?: string; name: string; value: string }[]; queryParams?: { type?: string; name: string; value: string }[]; method?: string }
interface Changed { set?: { name: string; value: string }[]; add?: { name: string; value: string }[]; remove?: string[] }
interface PathChange { type: string; replaceFullPath?: string; replacePrefixMatch?: string }
interface Filter { type: string; requestHeaderModifier?: Changed; responseHeaderModifier?: Changed; requestRedirect?: { scheme?: string; hostname?: string; path?: PathChange; port?: number; statusCode?: number }; urlRewrite?: { hostname?: string; path?: PathChange } }
interface RouteRule { name?: string; matches?: Match[]; filters?: Filter[]; backendRefs?: (Ref & { port?: number; weight?: number })[] }
interface RouteSpec { parentRefs?: (Ref & { sectionName?: string; port?: number })[]; hostnames?: string[]; rules?: RouteRule[] }
interface GrantSpec { from: { group: string; kind: string; namespace: string }[]; to: { group: string; kind: string; name?: string }[] }
const gatewayOf = (t: Thing) => t.spec as unknown as GatewaySpec, statusOf = (t: Thing) => (t.status ?? {}) as unknown as GatewayStatus, routeOf = (t: Thing) => t.spec as unknown as RouteSpec;
const REFS = names('group kind name namespace sectionName port'), PATH = names('type replaceFullPath replacePrefixMatch'), CHANGED: Shape = { set: names('name value'), add: names('name value'), remove: null };
const FILTER: Shape = { type: null, requestHeaderModifier: CHANGED, responseHeaderModifier: CHANGED, requestRedirect: { ...names('scheme hostname port statusCode'), path: PATH }, urlRewrite: { hostname: null, path: PATH }, requestMirror: null, cors: null, extensionRef: null };
SHAPES.GatewayClass = { ...TOP, spec: { controllerName: null, description: null, parametersRef: null } };
SHAPES.Gateway = { ...TOP, spec: { gatewayClassName: null, addresses: null, infrastructure: null, allowedListeners: null, tls: null, listeners: { ...names('name hostname port protocol'), tls: { mode: null, options: null, certificateRefs: REFS }, allowedRoutes: { kinds: names('group kind'), namespaces: { from: null, selector: names('matchLabels matchExpressions') } } } } };
SHAPES.HTTPRoute = { ...TOP, spec: { hostnames: null, useDefaultGateways: null, parentRefs: REFS, rules: { name: null, timeouts: null, retry: null, sessionPersistence: null, filters: FILTER, matches: { path: names('type value'), headers: names('type name value'), queryParams: names('type name value'), method: null }, backendRefs: { ...names('group kind name namespace port weight'), filters: null } } } };
SHAPES.ReferenceGrant = { ...TOP, spec: { from: names('group kind namespace'), to: names('group kind name') } };
const required = (value: unknown, path: string, faults: string[]) => { if (value === undefined || value === '' || (Array.isArray(value) && !value.length)) faults.push(`${path}: Required value`); };
const among = (value: string | undefined, list: string[], path: string, faults: string[]) => { if (value !== undefined && !list.includes(value)) faults.push(`${path}: Unsupported value: "${value}": supported values: ${list.map(one => `"${one}"`).join(', ')}`); };
const absent = (spec: object, fields: string[], path: string) => { for (const name of fields) if (name in spec) throw new Refused(`${path}.${name}: このフィールドは、練習用の環境では使えません`); };
COMPLETE.GatewayClass = (_, thing, faults, had) => { const { controllerName } = thing.spec as unknown as { controllerName: string }; required(controllerName, 'spec.controllerName', faults); if (had && (had.spec as unknown as { controllerName: string }).controllerName !== controllerName) faults.push('spec.controllerName: Invalid value: "string": Value is immutable'); if (!had) thing.status = { conditions: [{ type: 'Accepted', status: 'Unknown', reason: 'Pending', message: 'Waiting for controller', lastTransitionTime: '1970-01-01T00:00:00Z' }] }; };
COMPLETE.Gateway = (_, thing, faults, had) => {
  const spec = gatewayOf(thing);
  absent(spec, ['addresses', 'infrastructure', 'allowedListeners', 'tls'], 'spec');
  required(spec.gatewayClassName, 'spec.gatewayClassName', faults); required(spec.listeners, 'spec.listeners', faults);
  spec.listeners?.forEach((one, i) => {
    const path = `spec.listeners[${i}]`;
    required(one.name, `${path}.name`, faults); required(one.port, `${path}.port`, faults); required(one.protocol, `${path}.protocol`, faults);
    if (one.protocol && !['HTTP', 'HTTPS'].includes(one.protocol)) throw new Refused(`${path}.protocol: ${one.protocol} は、練習用の環境では使えません（HTTP と HTTPS が使えます）`);
    if (spec.listeners.findIndex(other => other.name === one.name) < i) faults.push('spec.listeners: Invalid value: "array": Listener name must be unique within the Gateway');
    if (one.protocol === 'HTTP' && one.tls) faults.push("spec.listeners: Invalid value: \"array\": tls must not be specified for protocols ['HTTP', 'TCP', 'UDP']");
    if (one.protocol === 'HTTPS' && one.tls) one.tls.mode ??= 'Terminate';
    if (one.tls?.mode === 'Passthrough') faults.push("spec.listeners: Invalid value: \"array\": tls mode must be Terminate for protocol HTTPS");
    if (one.hostname && !HOST.test(one.hostname)) faults.push(`${path}.hostname: Invalid value: "${one.hostname}": ${path}.hostname in body should match '^(\\*\\.)?[a-z0-9]([-a-z0-9]*[a-z0-9])?(\\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$'`);
    for (const ref of one.tls?.certificateRefs ?? []) { ref.group ??= ''; ref.kind ??= 'Secret'; }
    one.allowedRoutes ??= {}; one.allowedRoutes.namespaces = { ...one.allowedRoutes.namespaces, from: one.allowedRoutes.namespaces?.from ?? 'Same' };
    among(one.allowedRoutes.namespaces.from, ['All', 'Selector', 'Same'], `${path}.allowedRoutes.namespaces.from`, faults);
  });
  if (!had) thing.status = { conditions: [['Accepted', 'Pending'], ['Programmed', 'Pending']].map(([type, reason]) => ({ type, status: 'Unknown', reason, message: 'Waiting for controller', lastTransitionTime: '1970-01-01T00:00:00Z' })) };
};
COMPLETE.HTTPRoute = (_, thing, faults) => {
  const spec = routeOf(thing);
  absent(spec, ['useDefaultGateways'], 'spec');
  for (const [i, host] of (spec.hostnames ?? []).entries()) if (!HOST.test(host) || /^\d+(\.\d+){3}$/.test(host)) faults.push(`spec.hostnames[${i}]: Invalid value: "${host}": spec.hostnames[${i}] in body should match '^(\\*\\.)?[a-z0-9]([-a-z0-9]*[a-z0-9])?(\\.[a-z0-9]([-a-z0-9]*[a-z0-9])?)*$'`);
  spec.parentRefs?.forEach((ref, i) => { ref.group ??= GROUP; ref.kind ??= 'Gateway'; required(ref.name, `spec.parentRefs[${i}].name`, faults); });
  spec.rules ??= [{ matches: [{ path: { type: 'PathPrefix', value: '/' } }] }];
  spec.rules.forEach((rule, i) => {
    const path = `spec.rules[${i}]`;
    absent(rule, ['timeouts', 'retry', 'sessionPersistence'], path);
    rule.matches ??= [{}];
    rule.matches.forEach((m, n) => {
      m.path = { type: 'PathPrefix', value: '/', ...m.path };
      among(m.path.type, ['Exact', 'PathPrefix', 'RegularExpression'], `${path}.matches[${n}].path.type`, faults); among(m.method, ['GET', 'HEAD', 'POST', 'PUT', 'DELETE', 'CONNECT', 'OPTIONS', 'TRACE', 'PATCH'], `${path}.matches[${n}].method`, faults);
      if (m.path.type !== 'RegularExpression' && !m.path.value!.startsWith('/')) faults.push(`${path}.matches[${n}].path: Invalid value: "object": value must be an absolute path and start with '/' when type one of ['Exact', 'PathPrefix']`);
      for (const one of [...m.headers ?? [], ...m.queryParams ?? []]) one.type ??= 'Exact';
    });
    const kinds = (rule.filters ?? []).map(f => f.type);
    rule.filters?.forEach((f, n) => {
      among(f.type, ['CORS', 'ExtensionRef', 'RequestHeaderModifier', 'RequestMirror', 'RequestRedirect', 'ResponseHeaderModifier', 'URLRewrite'], `${path}.filters[${n}].type`, faults);
      if (['CORS', 'ExtensionRef', 'RequestMirror'].includes(f.type)) throw new Refused(`${path}.filters[${n}].type: ${f.type} は、練習用の環境では使えません`);
      const own = f.type === 'URLRewrite' ? 'urlRewrite' : `${f.type?.[0]?.toLowerCase()}${f.type?.slice(1)}`;
      if (f.type && !(own in f)) faults.push(`${path}.filters[${n}]: Invalid value: "object": filter.${own} must be specified for ${f.type} filter.type`);
      if (f.requestRedirect) { f.requestRedirect.statusCode ??= 302; if (![301, 302, 303, 307, 308].includes(f.requestRedirect.statusCode)) faults.push(`${path}.filters[${n}].requestRedirect.statusCode: Unsupported value: ${f.requestRedirect.statusCode}: supported values: "301", "302", "303", "307", "308"`); }
    });
    if (kinds.includes('RequestRedirect') && kinds.includes('URLRewrite')) faults.push(`${path}.filters: Invalid value: "array": May specify either httpRouteFilterRequestRedirect or httpRouteFilterRequestRewrite, but not both`);
    if (kinds.includes('RequestRedirect') && rule.backendRefs?.length) faults.push(`${path}: Invalid value: "object": RequestRedirect filter must not be used together with backendRefs`);
    rule.backendRefs?.forEach((ref, n) => { ref.group ??= ''; ref.kind ??= 'Service'; ref.weight ??= 1; required(ref.name, `${path}.backendRefs[${n}].name`, faults); if (ref.kind === 'Service' && ref.port === undefined) faults.push(`${path}.backendRefs[${n}]: Invalid value: "object": Must have port for Service reference`); absent(ref, ['filters'], `${path}.backendRefs[${n}]`); });
  });
};
COMPLETE.ReferenceGrant = (_, thing, faults) => { const spec = thing.spec as unknown as GrantSpec; required(spec.from, 'spec.from', faults); required(spec.to, 'spec.to', faults); };
const conditionOf = (list: Condition[] | undefined, type: string) => list?.find(c => c.type === type)?.status ?? 'Unknown';
TABLES.GatewayClass = { columns: [NAME, ['CONTROLLER', t => (t.spec as unknown as { controllerName: string }).controllerName], ['ACCEPTED', t => conditionOf(statusOf(t).conditions, 'Accepted')], AGE], wide: [['DESCRIPTION', t => (t.spec as unknown as { description?: string }).description ?? '']] };
TABLES.Gateway = { columns: [NAME, ['CLASS', t => gatewayOf(t).gatewayClassName], ['ADDRESS', t => statusOf(t).addresses?.map(a => a.value).join(',') ?? ''], ['PROGRAMMED', t => conditionOf(statusOf(t).conditions, 'Programmed')], AGE] };
TABLES.HTTPRoute = { columns: [NAME, ['HOSTNAMES', t => routeOf(t).hostnames ? JSON.stringify(routeOf(t).hostnames) : ''], AGE] };
TABLES.ReferenceGrant = { columns: [NAME, AGE] };
// An object of a kind that a CRD brought is described field by field.
const title = (key: string) => key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/^./, c => c.toUpperCase());
function outline(value: Obj, pad: string): string {
  const keys = Object.keys(value).sort(), wide = Math.max(...keys.filter(key => value[key] === null || typeof value[key] !== 'object').map(key => title(key).length), 0) + 3;
  return keys.map(key => { const one = value[key], name = title(key); if (Array.isArray(one)) return one.length && typeof one[0] === 'object' ? `${pad}${name}:\n${one.map(entry => outline(entry as Obj, `${pad}  `)).join('')}` : `${pad}${name}:\n${one.map(entry => `${pad}  ${String(entry)}\n`).join('')}`; if (one && typeof one === 'object') return `${pad}${name}:\n${outline(one, `${pad}  `)}`; return `${pad}${`${name}:`.padEnd(wide)}${String(one)}\n`; }).join('');
}
export const outlineOf = (k: Cluster, t: Thing) => {
  const { spec, status, metadata: meta } = plainThing(t) as Obj & { spec?: Obj; status?: Obj; metadata: Obj }, w = 14;
  return field('Name', t.metadata.name, w) + field('Namespace', t.metadata.namespace ?? '', w) + field('Labels', lines(t.metadata.labels, w), w) + field('Annotations', notes(t, w), w) + field('API Version', t.apiVersion, w) + field('Kind', t.kind, w) + `Metadata:\n  Creation Timestamp:  ${String(meta.creationTimestamp)}\n  UID:                 ${String(meta.uid)}\n` + (spec ? `Spec:\n${outline(spec, '  ')}` : '') + (status ? `Status:\n${outline(status, '  ')}` : '') + eventsOf(k, t, w);
};
for (const { kind } of GATEWAY_API) REPORTS[kind] = outlineOf;

const GATEWAYS = 'gateway-system', DRIVER = 'gateway-controller', PROXY = 'registry.example.com/gateway', DRIVEN = `example.com/${DRIVER}`, OWNER = `${GROUP}/gateway-name`;
IMAGES[`registry.example.com/${DRIVER}`] = { tags: /^1\.0$/, log: () => ['gateway controller started'] };
IMAGES[PROXY] = { tags: /^1\.0$/, log: () => ['gateway proxy started'] };
const spaceOf = (ref: Ref, t: Thing) => ref.namespace ?? t.metadata.namespace!;
// Whether a namespace lets others point at what it holds.
const granted = (k: Cluster, from: Thing, ref: Ref) => spaceOf(ref, from) === from.metadata.namespace || all(k, 'ReferenceGrant', ref.namespace).some(g => { const spec = g.spec as unknown as GrantSpec; return spec.from.some(f => f.group === GROUP && f.kind === from.kind && f.namespace === from.metadata.namespace) && spec.to.some(to => (to.group ?? '') === (ref.group ?? '') && to.kind === ref.kind && (!to.name || to.name === ref.name)); });
const joined = (listener: string | undefined, route: string) => !listener || namely(listener, route, true) > 0 || namely(route, listener, true) > 0;
// The listeners of a gateway that take a route in, or why none does.
function taken(k: Cluster, gateway: Thing, route: Thing, ref: NonNullable<RouteSpec['parentRefs']>[number]): Listener[] | { reason: string; message: string } {
  const near = gatewayOf(gateway).listeners.filter(l => (!ref.sectionName || l.name === ref.sectionName) && (!ref.port || l.port === ref.port));
  if (!near.length) return { reason: 'NoMatchingParent', message: 'No listeners match this parent ref' };
  const { namespace } = route.metadata, open = near.filter(l => { const { from, selector } = l.allowedRoutes!.namespaces!; return from === 'All' || (from === 'Same' ? namespace === gateway.metadata.namespace : chosen({ 'kubernetes.io/metadata.name': namespace!, ...find(k, 'Namespace', namespace!)?.metadata.labels }, selector)); });
  if (!open.length) return { reason: 'NotAllowedByListeners', message: 'No listeners included by this parent ref allowed this attachment.' };
  const { hostnames } = routeOf(route), named = open.filter(l => !hostnames?.length || hostnames.some(host => joined(l.hostname, host)));
  return named.length ? named : { reason: 'NoMatchingListenerHostname', message: 'There were no hostname intersections between the HTTPRoute and this parent ref\'s Listener(s).' };
}
const driven = (k: Cluster, gateway: Thing) => { const one = find(k, 'GatewayClass', gatewayOf(gateway).gatewayClassName); return !!one && (one.spec as unknown as { controllerName: string }).controllerName === DRIVEN; };
const refsOf = (route: Thing, gateway: Thing) => (routeOf(route).parentRefs ?? []).filter(ref => ref.kind === 'Gateway' && ref.name === gateway.metadata.name && spaceOf(ref, route) === gateway.metadata.namespace);
// What is wrong with the backends of a route, or null.
function unresolved(k: Cluster, route: Thing): { reason: string; message: string } | null {
  for (const ref of (routeOf(route).rules ?? []).flatMap(rule => rule.backendRefs ?? [])) {
    if (ref.kind !== 'Service' || ref.group) return { reason: 'InvalidKind', message: `Unsupported backend kind ${ref.kind}` };
    if (!granted(k, route, ref)) return { reason: 'RefNotPermitted', message: `Backend ref to Service ${spaceOf(ref, route)}/${ref.name} not permitted by any ReferenceGrant.` };
    const service = find(k, 'Service', ref.name, spaceOf(ref, route));
    if (!service) return { reason: 'BackendNotFound', message: `Service ${spaceOf(ref, route)}/${ref.name} not found` };
    if (!service.spec.ports?.some(p => p.port === ref.port)) return { reason: 'BackendNotFound', message: `Port ${ref.port} not found on Service ${spaceOf(ref, route)}/${ref.name}` };
  }
  return null;
}
const tlsFault = (k: Cluster, gateway: Thing, l: Listener): { reason: string; message: string } | null => {
  if (l.protocol !== 'HTTPS') return null;
  const [ref] = l.tls?.certificateRefs ?? [];
  if (!ref) return { reason: 'InvalidCertificateRef', message: 'Listener must have at least 1 certificate ref' };
  if (!granted(k, gateway, ref)) return { reason: 'RefNotPermitted', message: `Certificate ref to secret ${spaceOf(ref, gateway)}/${ref.name} not permitted by any ReferenceGrant.` };
  return tlsSecret(k, ref.name, spaceOf(ref, gateway)) ? null : { reason: 'InvalidCertificateRef', message: `Secret ${spaceOf(ref, gateway)}/${ref.name} does not exist or is not of type kubernetes.io/tls.` };
};
const same = (had: unknown, want: unknown) => JSON.stringify(had) === JSON.stringify(want);
const told = (k: Cluster, had: Condition[] | undefined, type: string, wrong: { reason: string; message: string } | null, good: string, message: string): Condition => {
  const next = { type, status: wrong ? 'False' : 'True', reason: wrong?.reason ?? good, message: wrong?.message ?? message }, old = had?.find(c => c.type === type);
  return { ...next, lastTransitionTime: old?.status === next.status ? old.lastTransitionTime : new Date(k.at).toISOString().replace(/\.\d+Z$/, 'Z') };
};
CONTROLLERS.push(k => {
  if (!up(k, GATEWAYS, { app: DRIVER })) return false;
  let moved = false;
  const set = (t: Thing, status: unknown) => { if (same(t.status, status)) return; t.status = status as Thing['status']; moved = true; };
  for (const one of all(k, 'GatewayClass')) if ((one.spec as unknown as { controllerName: string }).controllerName === DRIVEN) set(one, { conditions: [told(k, statusOf(one).conditions, 'Accepted', null, 'Accepted', 'Valid GatewayClass')] });
  const gateways = all(k, 'Gateway'), routes = all(k, 'HTTPRoute');
  // Each gateway gets a proxy of its own, and a service in front of it.
  for (const s of k.things.filter(t => t.kind === 'Gateway' && !t.metadata.deletionTimestamp && driven(k, t))) {
    const { metadata: meta } = s, name = `${meta.name}-${gatewayOf(s).gatewayClassName}`, labels = { [OWNER]: meta.name }, owner = [{ apiVersion: s.apiVersion, kind: s.kind, name: meta.name, uid: meta.uid, controller: true }];
    const ports = [...new Map(gatewayOf(s).listeners.map(l => [l.port, l])).values()].map(l => ({ name: l.name, port: l.port, protocol: 'TCP', targetPort: l.port }));
    let service = find(k, 'Service', name, meta.namespace);
    if (!service) {
      install(k, [...program(name, meta.namespace!, `${PROXY}:1.0`, ports.map(p => ({ containerPort: p.port })), labels).slice(1), { apiVersion: 'v1', kind: 'Service', metadata: { labels, name, namespace: meta.namespace! }, spec: { ports, selector: labels, type: 'LoadBalancer' } }]);
      service = find(k, 'Service', name, meta.namespace)!;
      for (const t of [service, find(k, 'Deployment', name, meta.namespace)!]) t.metadata.ownerReferences = owner;
      moved = true;
    } else if (!same(service.spec.ports.map(p => [p.name, p.port]), ports.map(p => [p.name, p.port]))) { const was = structuredClone(service); service.spec.ports = ports.map(p => ({ ...p, nodePort: was.spec.ports.find(o => o.port === p.port)?.nodePort })); COMPLETE.Service(k, service, [], was); moved = true; }
    const addresses = balancerIps(service).map(value => ({ type: 'IPAddress', value })), had = statusOf(s), ready = up(k, meta.namespace!, labels), faults = gatewayOf(s).listeners.map(l => tlsFault(k, s, l));
    const listeners = gatewayOf(s).listeners.map((l, i) => { const was = had.listeners?.find(o => o.name === l.name)?.conditions, wrong = faults[i]; return { attachedRoutes: routes.filter(r => refsOf(r, s).some(ref => { const got = taken(k, s, r, ref); return Array.isArray(got) && got.some(one => one.name === l.name); })).length, conditions: [told(k, was, 'Accepted', null, 'Accepted', 'Listener is accepted'), told(k, was, 'Programmed', wrong && { reason: 'Invalid', message: 'Listener is invalid, see other Conditions for details.' }, 'Programmed', 'Listener is programmed'), told(k, was, 'ResolvedRefs', wrong, 'ResolvedRefs', 'All references are resolved')], name: l.name, supportedKinds: [{ group: GROUP, kind: 'HTTPRoute' }] }; });
    const lacking = !addresses.length ? { reason: 'AddressNotAssigned', message: 'No addresses have been assigned to the Gateway' } : !ready ? { reason: 'Pending', message: 'Waiting for the proxy to become ready' } : faults.every(Boolean) ? { reason: 'Invalid', message: 'No listener is programmed' } : null;
    set(s, { ...(addresses.length && { addresses }), conditions: [told(k, had.conditions, 'Accepted', null, 'Accepted', 'Gateway is accepted'), told(k, had.conditions, 'Programmed', lacking, 'Programmed', 'Gateway is programmed')], listeners });
  }
  for (const route of routes) {
    const had = (route.status as unknown as { parents?: { parentRef: Obj; conditions: Condition[] }[] }).parents, wrong = unresolved(k, route);
    const parents = (routeOf(route).parentRefs ?? []).flatMap(ref => {
      const gateway = gateways.find(g => g.metadata.name === ref.name && g.metadata.namespace === spaceOf(ref, route));
      if (!gateway || ref.kind !== 'Gateway' || !driven(k, gateway)) return [];
      const got = taken(k, gateway, route, ref), was = had?.find(p => same(p.parentRef, ref))?.conditions;
      return [{ conditions: [told(k, was, 'Accepted', Array.isArray(got) ? null : got, 'Accepted', 'Route is accepted'), told(k, was, 'ResolvedRefs', wrong, 'ResolvedRefs', 'All references are resolved')], controllerName: DRIVEN, parentRef: { ...ref } }];
    });
    set(route, parents.length ? { parents } : {});
  }
  return moved;
});

// The proxy of a gateway: listeners by port and name, then the best match among the rules of the routes attached there.
const gatewayBehind = (k: Cluster, pod: Thing) => find(k, 'Gateway', pod.metadata.labels?.[OWNER] ?? '', pod.metadata.namespace);
const listenersAt = (k: Cluster, gateway: Thing, port: number, host: string) => gatewayOf(gateway).listeners.filter(l => l.port === port && !tlsFault(k, gateway, l)).map(l => ({ l, fit: namely(l.hostname, host, true) })).filter(one => one.fit).sort((a, b) => b.fit - a.fit).map(one => one.l);
const holds = (one: { type?: string; value: string }, got: string | undefined) => got !== undefined && (one.type === 'RegularExpression' ? new RegExp(`^(?:${one.value})$`).test(got) : got === one.value);
const suits = (m: Match, asked: Asked) => { const query = new URLSearchParams(asked.path.split('?')[1] ?? ''), { type, value } = m.path!; return (type === 'RegularExpression' ? new RegExp(`^(?:${value})$`).test(asked.path.replace(/\?.*$/, '')) : along(type === 'Exact' ? 'Exact' : 'Prefix', value!, asked.path)) && (!m.method || m.method === asked.method) && (m.headers ?? []).every(h => holds(h, asked.headers.find(([key]) => key.toLowerCase() === h.name.toLowerCase())?.[1])) && (m.queryParams ?? []).every(q => holds(q, query.get(q.name) ?? undefined)); };
const rank = (m: Match) => [m.path!.type === 'Exact' ? 2 : 1, m.path!.value!.length, m.method ? 1 : 0, m.headers?.length ?? 0, m.queryParams?.length ?? 0];
const change = (headers: [string, string][], { set = [], add: more = [], remove: gone = [] }: Changed): [string, string][] => { const drop = new Set([...set.map(h => h.name.toLowerCase()), ...gone.map(name => name.toLowerCase())]); return [...headers.filter(([key]) => !drop.has(key.toLowerCase())), ...set.map(h => [h.name, h.value] as [string, string]), ...more.map(h => [h.name, h.value] as [string, string])]; };
const replaced = (path: string, to: PathChange | undefined, prefix: string) => { if (!to) return path; const [at, query] = path.split(/(?=\?)/), tail = query ?? ''; if (to.type === 'ReplaceFullPath') return `${to.replaceFullPath ?? '/'}${tail}`; const rest = at.slice(prefix.replace(/\/$/, '').length); return `${`${(to.replacePrefixMatch ?? '/').replace(/\/$/, '')}${rest && !rest.startsWith('/') ? '/' : ''}${rest}` || '/'}${tail}`; };
PROGRAMS[PROXY] = {
  ports: (k, pod) => { const gateway = gatewayBehind(k, pod); return gateway ? [...new Set(gatewayOf(gateway).listeners.filter(l => !tlsFault(k, gateway, l)).map(l => l.port))] : []; },
  cert: (k, pod, port, host) => { const gateway = gatewayBehind(k, pod), l = gateway && (listenersAt(k, gateway, port, bare(host))[0] ?? gatewayOf(gateway).listeners.find(one => one.port === port)); if (l?.protocol !== 'HTTPS') return null; const [ref] = l.tls?.certificateRefs ?? []; return certOf(tlsSecret(k, ref?.name ?? '', ref ? spaceOf(ref, gateway!) : '')); },
  page: (k, pod, port, asked) => {
    const gateway = gatewayBehind(k, pod)!, host = bare(asked.host), [listener] = listenersAt(k, gateway, port, host);
    if (!listener) return errorPage(404, 'gateway');
    const found = all(k, 'HTTPRoute').filter(route => refsOf(route, gateway).some(ref => { const got = taken(k, gateway, route, ref); return Array.isArray(got) && got.some(l => l.name === listener.name); })).sort(older)
      .flatMap(route => { const fit = routeOf(route).hostnames?.length ? Math.max(...routeOf(route).hostnames!.map(name => namely(name, host, true))) : 1; return fit ? (routeOf(route).rules ?? []).flatMap(rule => rule.matches!.filter(m => suits(m, asked)).map(m => ({ route, rule, m, fit }))) : []; })
      .sort((a, b) => b.fit - a.fit || rank(b.m).map((n, i) => n - rank(a.m)[i]).find(Boolean) || 0)[0];
    if (!found) return errorPage(404, 'gateway');
    const { route, rule, m } = found, prefix = m.path!.value!, redirect = rule.filters?.find(f => f.requestRedirect)?.requestRedirect;
    if (redirect) {
      const scheme = redirect.scheme ?? (asked.secure ? 'https' : 'http'), at = redirect.port ?? (redirect.scheme ? redirect.scheme === 'https' ? 443 : 80 : port), usual = at === (scheme === 'https' ? 443 : 80);
      return { status: redirect.statusCode ?? 302, body: '', server: 'gateway', headers: [['Location', `${scheme}://${redirect.hostname ?? host}${usual ? '' : `:${at}`}${replaced(asked.path, redirect.path, prefix)}`]] };
    }
    const next: Asked = { ...asked, headers: forwarded(asked) };
    for (const f of rule.filters ?? []) { if (f.requestHeaderModifier) next.headers = change(next.headers, f.requestHeaderModifier); if (f.urlRewrite) { next.path = replaced(next.path, f.urlRewrite.path, prefix); if (f.urlRewrite.hostname) next.host = f.urlRewrite.hostname; } }
    const refs = rule.backendRefs ?? [], total = refs.reduce((n, ref) => n + ref.weight!, 0);
    if (!total) return errorPage(500, 'gateway');
    // By turns that keep to the weights, evenly mixed: chance in a real one.
    const { counts } = network(k), key = (i: number) => `${route.metadata.uid} ${routeOf(route).rules!.indexOf(rule)} ${i}`;
    refs.forEach((one, i) => { counts[key(i)] = (counts[key(i)] ?? 0) + one.weight!; });
    const best = refs.reduce((top, _, i) => counts[key(i)] > counts[key(top)] ? i : top, refs.findIndex(one => one.weight)), ref = refs[best];
    counts[key(best)] -= total;
    const service = granted(k, route, ref) ? find(k, 'Service', ref.name, spaceOf(ref, route)) : undefined, to = service?.spec.ports?.find(p => p.port === ref.port);
    if (!service || !to) return errorPage(500, 'gateway');
    const got = pass(k, pod, service, to, next, 'gateway');
    for (const f of rule.filters ?? []) if (f.responseHeaderModifier) got.headers = change(got.headers ?? [], f.responseHeaderModifier);
    return got;
  },
};
const CRDS = (kinds: typeof GATEWAY_API): Obj[] => kinds.map(one => ({ apiVersion: 'apiextensions.k8s.io/v1', kind: 'CustomResourceDefinition', metadata: { annotations: { 'gateway.networking.k8s.io/bundle-version': 'v1.7.1', 'gateway.networking.k8s.io/channel': 'standard' }, name: `${one.plural}.${GROUP}` }, spec: { group: GROUP, names: { kind: one.kind, listKind: `${one.kind}List`, plural: one.plural, ...(one.short.length && { shortNames: one.short }), singular: one.kind.toLowerCase() }, scope: one.namespaced ? 'Namespaced' : 'Cluster', versions: [{ name: 'v1', served: true, storage: true }] } }));
SWITCHES['gateway-api'] = { help: 'Gateway API の種類（GatewayClass・Gateway・HTTPRoute・ReferenceGrant）の CRD を入れる', run: k => { for (const crd of CRDS(GATEWAY_API)) if (!find(k, 'CustomResourceDefinition', (crd.metadata as { name: string }).name)) { const t = add(k, structuredClone(crd) as unknown as Thing); t.status = { conditions: [{ type: 'NamesAccepted', status: 'True' }, { type: 'Established', status: 'True' }] }; } kindsFor(k); } };
SWITCHES.gateway = { help: '架空の Gateway コントローラーと GatewayClass `practice` を入れる（CRD も入る。アドレスが付くには load-balancer も要る）', run: (k, words, ctx) => {
  SWITCHES['gateway-api'].run(k, words, ctx);
  install(k, [...program(DRIVER, GATEWAYS, `registry.example.com/${DRIVER}:1.0`, []), { apiVersion: `${GROUP}/v1`, kind: 'GatewayClass', metadata: { name: 'practice' }, spec: { controllerName: DRIVEN } }]);
} };

// An application that says what reached it: for rewritten paths, added headers, and the address a request comes from.
const ECHO = 'registry.example.com/echo';
IMAGES[ECHO] = { user: 1000, tags: /^1\.0$/, log: () => ['echo listening on :8080'] };
PROGRAMS[ECHO] = { ports: () => [8080], page: (_, pod, __, { method, path, host, headers, source }) => ({ status: 200, body: `${method} ${path}\nHost: ${host}\n${headers.filter(([key]) => !/^(user-agent|accept)$/i.test(key)).map(([key, value]) => `${key}: ${value}\n`).join('')}client: ${source}\npod: ${pod.metadata.name}\n` }) };

// A certificate and its key as files, for `kubectl create secret tls`: made up, with the name in it, and good for this cluster alone.
SWITCHES.cert = { help: '`cert 名前 [置き場所]`: その名前の、練習用の証明書 tls.crt と鍵 tls.key を作る（既定は /home/student）', run: (_, [name, dir = '/home/student'], ctx) => {
  if (!name) throw new Refused('cert: 名前（例 shop.example.com）を書いてください');
  const wrap = (text: string) => btoa(text).replace(/(.{64})(?=.)/g, '$1\n'), owner = ctx.m.fs.has(dir);
  for (const [file, text, mode] of [['tls.crt', `-----BEGIN CERTIFICATE-----\n${wrap(`practice certificate; CN=${name}; not a real certificate, only for the practice cluster of paibot.app `.repeat(3))}\n-----END CERTIFICATE-----\n`, 0o644], ['tls.key', `-----BEGIN PRIVATE KEY-----\n${wrap(`practice key; CN=${name}; not a real key, only for the practice cluster of paibot.app `.repeat(3))}\n-----END PRIVATE KEY-----\n`, 0o600]] as const) ctx.m.put(`${dir}/${file}`, text, { mode, uid: owner?.uid ?? 0, gid: owner?.gid ?? 0 });
} };
