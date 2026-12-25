import assert from 'node:assert/strict';
import test from 'node:test';
import { asRoot, clusterWorld, newWorld } from './lab.ts';
import { openScript, runLines } from './shell/driver.ts';

// The network of the practice cluster (./kube/network.ts, gateway.ts, policy.ts, dns.ts, traffic.ts, clients.ts). The expected behaviour is the documented
// one of Kubernetes, CoreDNS and the Gateway API; no real cluster was compared.
const typed = async (setup, ...lines) => { const world = await clusterWorld(); if (setup) assert.equal((await asRoot(world, setup)).out, ''); const { sh, host } = await openScript(world); return (await runLines(sh, host, lines)).map(r => r.out.replace(/\x1b\[[\d;]*[mK]/g, '').trimEnd()); };
const type = (...lines) => typed('', ...lines), last = async (...lines) => (await type(...lines)).at(-1);
const HELLO = 'registry.example.com/hello', ECHO = 'registry.example.com/echo:1.0', apply = text => `kubectl apply -f - <<'Y'\n${text}\nY`, silent = line => `${line} >/dev/null`;
const WEB = [`kubectl create deployment web --image=${HELLO}:1.0 --replicas=2`, 'kubectl expose deployment web --port=80 --target-port=8080', 'kubectl run client --image=busybox:1.37 --labels=role=client -- sleep 36000', 'sleep 4'];
const inside = (words, ns = 'default', pod = 'client') => `kubectl -n ${ns} exec ${pod} -- ${words}`;
const service = (spec, name = 'x') => apply(`apiVersion: v1\nkind: Service\nmetadata: {name: ${name}}\nspec: ${spec}`);

test('a service of each type shows its addresses', async () => {
  const out = await type(...WEB, 'kubectl create service externalname away --external-name=www.example.com', service('{clusterIP: None, selector: {app: web}, ports: [{port: 8080}]}', 'bare'), 'kubectl expose deployment web --name=wide --port=80 --type=LoadBalancer', 'kubectl get service', inside('nslookup bare'), inside('nslookup away'), 'kubectl describe service bare');
  assert.match(out[7], /away +ExternalName +<none> +www\.example\.com +<none>/);
  assert.match(out[7], /bare +ClusterIP +None +<none> +8080\/TCP/);
  assert.match(out[7], /wide +LoadBalancer +10\.\S+ +<pending> +80:3\d{4}\/TCP/);
  assert.equal(out[8].match(/^Address: 10\.244\.\d\.\d+$/gm).length, 2);
  assert.match(out[9], /canonical name = www\.example\.com\nName:\twww\.example\.com\nAddress: 192\.0\.2\.10/);
  assert.match(out[10], /^IP: +None$[\s\S]*^Endpoints: +10\.244\.\d\.\d+:8080,10\.244\.\d\.\d+:8080$[\s\S]*^Internal Traffic Policy: +Cluster$/m);
});

test('a service with a mistake is refused', async () => {
  for (const [spec, words] of [
    ['{type: ExternalName}', /spec\.externalName: Required value/], ['{selector: {a: b}}', /spec\.ports: Required value/], ['{type: Nodeport, ports: [{port: 80}]}', /spec\.type: Unsupported value: "Nodeport": supported values: "ClusterIP", "ExternalName", "LoadBalancer", "NodePort"/],
    ['{ports: [{port: 80}, {port: 81}]}', /spec\.ports\[0\]\.name: Required value[\s\S]*spec\.ports\[1\]\.name: Required value/], ['{ports: [{port: 80, nodePort: 30001}]}', /nodePort: Forbidden: may not be used when `type` is 'ClusterIP'/],
    ['{type: NodePort, ports: [{port: 80, nodePort: 80}]}', /The range of valid ports is 30000-32767/], ['{externalTrafficPolicy: Local, ports: [{port: 80}]}', /may only be set for externally-accessible services/], ['{sessionAffinity: Yes, ports: [{port: 80}]}', /spec\.sessionAffinity: Unsupported value/],
  ]) assert.match(await last(service(spec)), words, spec);
  assert.match(await last(service('{ports: [{port: 80}]}'), service('{clusterIP: None, ports: [{port: 80}]}')), /may not change once set/);
});

test('a target port goes by its name, and a service without a selector by the slice written for it', async () => {
  const pods = apply('apiVersion: v1\nkind: Pod\nmetadata: {name: a, labels: {app: a}}\nspec: {containers: [{name: a, image: "registry.example.com/hello:1.0", ports: [{name: http, containerPort: 8080}]}]}');
  const out = await type(...WEB, pods, service('{selector: {app: a}, ports: [{name: one, port: 80, targetPort: http}, {name: two, port: 81, targetPort: htp}]}', 'a'), service('{ports: [{port: 80}]}', 'outer'),
    inside('wget -T 2 -qO- outer'), apply("apiVersion: discovery.k8s.io/v1\nkind: EndpointSlice\nmetadata: {name: outer-1, labels: {kubernetes.io/service-name: outer}}\naddressType: IPv4\nports: [{port: 80}]\nendpoints: [{addresses: ['192.168.1.60']}]"), 'sleep 3', inside('wget -qO- a'), inside('wget -T 2 -qO- a:81'), inside('wget -qO- outer'), 'kubectl get endpointslices outer-1', 'kubectl delete endpointslice outer-1', inside('wget -T 2 -qO- outer'));
  assert.match(out[7], /can't connect to remote host \(10\.\S+\): Connection refused/);
  assert.equal(out[10], 'hello 1.0 from a');
  assert.match(out[11], /Connection refused/);
  assert.equal(out[12], '<h1>wiki</h1>');
  assert.match(out[13], /outer-1 +IPv4 +80 +192\.168\.1\.60/);
  assert.match(out[15], /Connection refused/);
});

test('the practice computer reaches node ports and load balancers', async () => {
  const out = await typed('practice-cluster load-balancer; sleep 4', `kubectl create deployment e --image=${ECHO}`, 'kubectl create service nodeport e --tcp=80:8080 --node-port=30080', 'kubectl expose deployment e --name=b --port=80 --target-port=8080 --type=LoadBalancer', 'sleep 4', 'curl -s http://192.168.1.31:30080/a?b=1', 'curl -s http://192.168.1.200/', 'curl http://192.168.1.32:30081',
    `kubectl get pods -o jsonpath='{.items[0].spec.nodeName}'`, `kubectl get service b -o yaml | sed 's/externalTrafficPolicy: Cluster/externalTrafficPolicy: Local/' | kubectl apply -f - 2>&1 | tail -1`, 'curl -s http://192.168.1.200/ | grep client', 'curl -s -o /dev/null -w "%{http_code}\\n" http://192.168.1.200/', 'kubectl delete service b', 'curl -m 2 http://192.168.1.200/', 'kubectl describe service e | grep NodePort:');
  assert.match(out[4], /^GET \/a\?b=1\nHost: 192\.168\.1\.31:30080\nclient: (192\.168\.1\.31|10\.244\.1\.0)\npod: e-/);
  assert.match(out[5], /^GET \/\nHost: 192\.168\.1\.200\n/);
  assert.match(out[6], /curl: \(7\) Failed to connect to 192\.168\.1\.32 port 30081/);
  assert.equal(out[9], 'client: 192.168.1.10', 'Local keeps the address it came from');
  assert.equal(out[10], '200');
  assert.match(out[12], /No route to host|curl: \((7|28)\)/);
  assert.match(out[13], /80-8080 +30080\/TCP/);
  // Nothing of it in a world without a cluster.
  const { sh, host } = await openScript(newWorld());
  assert.match((await runLines(sh, host, ['curl -m 1 http://192.168.1.31:30080', 'curl --resolve a:80:192.0.2.10 http://a/'])).map(r => r.out).join(''), /Connection timed out|Couldn't connect[\s\S]*--resolve: このオプションは練習用の環境では使えません/);
});

test('sessionAffinity keeps a client with one pod, and internalTrafficPolicy Local with its node', async () => {
  const ask = `for i in 1 2 3 4; do ${inside('wget -T 1 -qO- web')}; done | sort -u | wc -l`;
  assert.equal(await last(...WEB, ask), '2');
  assert.equal(await last(...WEB, `kubectl get service web -o yaml | sed 's/sessionAffinity: None/sessionAffinity: ClientIP/' > w.yaml; kubectl replace -f w.yaml`, ask), '1');
  assert.equal(await last(...WEB, `kubectl get service web -o yaml | sed 's/internalTrafficPolicy: Cluster/internalTrafficPolicy: Local/' > w.yaml; kubectl replace -f w.yaml`, ask), '1');
});

const INGRESS = 'practice-cluster load-balancer; practice-cluster ingress; sleep 5', SHOP = [`kubectl create deployment e --image=${ECHO}`, 'kubectl expose deployment e --port=80 --target-port=8080', 'kubectl create deployment n --image=nginx:1.29', 'kubectl expose deployment n --port=80', 'sleep 4'];
const code = (path, host = 'shop.example.com') => `curl -s -o /dev/null -w '%{http_code}' -H 'Host: ${host}' http://192.168.1.200${path}`;
test('an ingress without a controller does nothing, and with one sends requests on by name and path', async () => {
  const bare = await type(...SHOP, 'kubectl create ingress a --class=practice --rule="shop.example.com/*=e:80"', 'sleep 5', 'kubectl get ingress a');
  assert.match(bare.at(-1), /^NAME.*\na +practice +shop\.example\.com +80 +5s$/);
  const out = await typed(INGRESS, ...SHOP, 'kubectl create ingress a --class=practice --rule="shop.example.com/api*=e:80" --rule="shop.example.com/one=e:80" --rule="shop.example.com/gone*=nope:80" --rule="*.example.net/*=n:80"', 'sleep 1', 'kubectl get ingress a', code('/api'), code('/api/v1'), code('/apis'), code('/one'), code('/one/'), code('/gone'), code('/', 'a.example.net'), code('/', 'a.b.example.net'), code('/api', 'other.example.com'),
    "curl -s -H 'Host: shop.example.com' http://192.168.1.200/api/v1", 'kubectl describe ingress a', 'kubectl scale deployment e --replicas=0', 'sleep 3', code('/api'));
  assert.match(out[7], /a +practice +shop\.example\.com,\*\.example\.net +192\.168\.1\.200 +80 /);
  assert.deepEqual(out.slice(8, 17), ['200', '200', '404', '200', '404', '503', '200', '404', '404']);
  assert.match(out[17], /^GET \/api\/v1\nHost: shop\.example\.com\nX-Forwarded-For: /);
  assert.match(out[18], /\/gone +nope:80 \(<error: services "nope" not found>\)/);
  assert.equal(out[21], '503');
});

test('ingress: classes, the default backend, TLS, and what is refused', async () => {
  const out = await typed(`${INGRESS}; practice-cluster cert shop.example.com`, ...SHOP, 'kubectl create ingress none --rule="/*=e:80"', code('/'), 'kubectl get ingress none', 'kubectl annotate ingressclass practice ingressclass.kubernetes.io/is-default-class=true', 'kubectl create ingress all --default-backend=n:80', code('/'), 'kubectl get ingress all',
    'kubectl create secret tls shop --cert=tls.crt --key=tls.key', 'kubectl create ingress safe --class=practice --rule="shop.example.com/*=e:80,tls=shop"', 'kubectl describe ingress safe', 'curl -v --resolve shop.example.com:443:192.168.1.200 https://shop.example.com/', 'curl -sk --resolve shop.example.com:443:192.168.1.200 https://shop.example.com/ | grep Proto', 'curl -skv --resolve other.example.com:443:192.168.1.200 https://other.example.com/ 2>&1 | grep subject', 'kubectl create secret tls bad --cert=tls.key --key=tls.crt');
  assert.equal(out[6], '404'); assert.match(out[7], /none +<none> +\* +80/);
  assert.equal(out[10], '200'); assert.match(out[11], /all +practice +\*/);
  assert.match(out[14], /TLS:\n +shop terminates shop\.example\.com\n/);
  assert.match(out[15], /curl: \(60\) SSL certificate problem: self-signed certificate/);
  assert.equal(out[16], 'X-Forwarded-Proto: https');
  assert.match(out[17], /Ingress Controller Fake Certificate/);
  assert.match(out[18], /tls: failed to find/);
  const ingress = spec => last(apply(`apiVersion: networking.k8s.io/v1\nkind: Ingress\nmetadata: {name: a}\nspec: ${spec}`)), to = '{service: {name: web, port: {number: 80}}}';
  assert.match(await ingress(`{rules: [{http: {paths: [{path: /, backend: ${to}}]}}]}`), /pathType: Required value: pathType must be specified/);
  assert.match(await ingress(`{rules: [{http: {paths: [{path: a, pathType: Prefix, backend: ${to}}]}}]}`), /path: Invalid value: "a": must be an absolute path/);
  assert.match(await ingress('{rules: [{http: {paths: [{path: /, pathType: Prefix, backend: {serviceName: web, servicePort: 80}}]}}]}'), /unknown field "spec\.rules\[0\]\.http\.paths\[0\]\.backend\.serviceName"/);
  assert.match(await ingress('{ingressClassName: practice}'), /either `defaultBackend` or `rules` must be specified/);
  assert.match(await last('kubectl create ingress a'), /every ingress has to either specify a default-backend/);
});

const gateway = (listeners, more = '') => apply(`apiVersion: gateway.networking.k8s.io/v1\nkind: Gateway\nmetadata: {name: gw}\nspec: {gatewayClassName: practice, listeners: [${listeners}]}${more}`);
const route = (rules, { hosts = '[shop.example.com]', name = 'r', parent = '{name: gw}', ns = 'default' } = {}) => apply(`apiVersion: gateway.networking.k8s.io/v1\nkind: HTTPRoute\nmetadata: {name: ${name}, namespace: ${ns}}\nspec: {parentRefs: [${parent}], hostnames: ${hosts}, rules: ${rules}}`);
const HTTP = '{name: http, port: 80, protocol: HTTP}', GATEWAY = 'practice-cluster load-balancer; practice-cluster gateway; sleep 5', status = (name = 'r', ns = 'default') => `kubectl -n ${ns} get httproute ${name} -o jsonpath='{range .status.parents[0].conditions[*]}{.type}={.reason} {end}'`;
test('the kinds of the Gateway API come with their CRDs', async () => {
  assert.match(await last('kubectl get gateways'), /the server doesn't have a resource type "gateways"/);
  assert.match(await last(gateway(HTTP)), /no matches for kind "Gateway" in version "gateway\.networking\.k8s\.io\/v1"\nensure CRDs are installed first/);
  const out = await typed('practice-cluster gateway-api', 'kubectl get gatewayclass', gateway(HTTP), 'sleep 5', 'kubectl get gtw');
  assert.match(out[0], /No resources found/);
  assert.match(out[3], /gw +practice +Unknown +5s/);
  // Another cluster does not have them for it.
  assert.match(await last('kubectl get httproute'), /doesn't have a resource type/);
});

test('a gateway and its routes: matches, filters, weights, conditions', async () => {
  const E = 'backendRefs: [{name: e, port: 80}]', rules = `[{matches: [{path: {type: PathPrefix, value: /old}}], filters: [{type: URLRewrite, urlRewrite: {path: {type: ReplacePrefixMatch, replacePrefixMatch: /new}}}, {type: RequestHeaderModifier, requestHeaderModifier: {set: [{name: X-Env, value: test}]}}], ${E}}, {matches: [{path: {type: Exact, value: /go}}], filters: [{type: RequestRedirect, requestRedirect: {scheme: https, statusCode: 301}}]}, {matches: [{headers: [{name: X-Who, value: me}]}], ${E}}, {backendRefs: [{name: n, port: 80}]}]`;
  const out = await typed(GATEWAY, ...SHOP, gateway(HTTP), route(rules), 'sleep 5', 'kubectl get gateway,httproute', "curl -s -H 'Host: shop.example.com' 'http://192.168.1.200/old/a?b=1'", "curl -sI -H 'Host: shop.example.com' http://192.168.1.200/go | grep Location", "curl -s -H 'Host: shop.example.com' -H 'X-Who: me' http://192.168.1.200/ | head -1", "curl -s -H 'Host: shop.example.com' http://192.168.1.200/ | head -1", code('/', 'x.example.com'), status());
  assert.match(out[8], /gateway\.gateway\.networking\.k8s\.io\/gw +practice +192\.168\.1\.200 +True [\s\S]*httproute\.gateway\.networking\.k8s\.io\/r +\["shop\.example\.com"\]/);
  assert.match(out[9], /^GET \/new\/a\?b=1\n[\s\S]*X-Env: test/);
  assert.match(out[10], /Location\S*: https:\/\/shop\.example\.com\/go/);
  assert.equal(out[11], 'GET /'); assert.equal(out[12], '<!DOCTYPE html>'); assert.equal(out[13], '404');
  assert.match(out[14], /Accepted=Accepted ResolvedRefs=ResolvedRefs/);
  const split = await typed(GATEWAY, `kubectl create deployment a --image=${HELLO}:1.0`, `kubectl create deployment b --image=${HELLO}:2.0`, 'for d in a b; do kubectl expose deployment $d --port=80 --target-port=8080; done', gateway(HTTP), route('[{backendRefs: [{name: a, port: 80, weight: 80}, {name: b, port: 80, weight: 20}]}]'), 'sleep 5', "for i in $(seq 20); do curl -s -H 'Host: shop.example.com' http://192.168.1.200/; done | grep -c 'hello 2.0'");
  assert.equal(split.at(-1), '4');
});

test('a route that may not or cannot is told in its conditions', async () => {
  const to = (name, ns) => `[{backendRefs: [{name: ${name}, port: 80${ns ? `, namespace: ${ns}` : ''}}]}]`, reason = async (...lines) => (await typed(GATEWAY, ...SHOP, 'kubectl create ns other', gateway(HTTP), ...lines, 'sleep 3', status())).at(-1);
  assert.match(await reason(route(to('nope'))), /ResolvedRefs=BackendNotFound/);
  assert.match(await reason('kubectl create service clusterip far --tcp=80 -n other', route(to('far', 'other'))), /ResolvedRefs=RefNotPermitted/);
  assert.match(await reason('kubectl create service clusterip far --tcp=80 -n other', apply('apiVersion: gateway.networking.k8s.io/v1\nkind: ReferenceGrant\nmetadata: {name: g, namespace: other}\nspec: {from: [{group: gateway.networking.k8s.io, kind: HTTPRoute, namespace: default}], to: [{group: "", kind: Service}]}'), route(to('far', 'other'))), /ResolvedRefs=ResolvedRefs/);
  const other = await typed(GATEWAY, ...SHOP, 'kubectl create ns other', gateway(HTTP), route(to('e'), { ns: 'other', parent: '{name: gw, namespace: default}' }), 'sleep 3', status('r', 'other'), gateway('{name: http, port: 80, protocol: HTTP, allowedRoutes: {namespaces: {from: All}}}'), 'sleep 3', status('r', 'other'));
  assert.match(other[9], /Accepted=NotAllowedByListeners/); assert.match(other[12], /Accepted=Accepted/);
  assert.equal((await typed(GATEWAY, ...SHOP, gateway(HTTP), route(to('nope')), 'sleep 4', code('/'))).at(-1), '500');
  assert.match((await typed(GATEWAY, gateway('{name: https, port: 443, protocol: HTTPS, tls: {certificateRefs: [{name: none}]}}'), 'sleep 4', "kubectl get gateway gw -o jsonpath='{.status.listeners[0].conditions[?(@.type==\"ResolvedRefs\")].reason}'")).at(-1), /InvalidCertificateRef/);
});

const policy = (spec, name = 'p') => silent(`cat > p.yaml <<'Y'\napiVersion: networking.k8s.io/v1\nkind: NetworkPolicy\nmetadata: {name: ${name}}\nspec: ${spec}\nY\nkubectl apply -f p.yaml`), GET = inside('wget -T 1 -qO- web'), OK = /^hello/, SHUT = /download timed out/;
test('network policies: who, where to, and in which direction', async () => {
  const other = ['kubectl create ns other', 'kubectl -n other run c2 --image=busybox:1.37 -- sleep 36000', 'sleep 3'], far = inside('wget -T 1 -qO- web.default', 'other', 'c2'), web = 'podSelector: {matchLabels: {app: web}}', on = (spec, ...asks) => type(...WEB, ...other, policy(spec), ...asks).then(out => out.slice(-asks.length));
  let out = await on(`{${web}}`, GET); assert.match(out[0], SHUT);
  out = await on(`{${web}, ingress: [{}]}`, GET, far); assert.match(out[0], OK); assert.match(out[1], OK);
  out = await on(`{${web}, ingress: [{from: [{podSelector: {matchLabels: {role: client}}}]}]}`, GET, far); assert.match(out[0], OK); assert.match(out[1], SHUT);
  // One entry with both selectors is "and", two entries are "or".
  out = await on(`{${web}, ingress: [{from: [{namespaceSelector: {matchLabels: {kubernetes.io/metadata.name: other}}, podSelector: {matchLabels: {role: client}}}]}]}`, GET, far); assert.match(out[0], SHUT); assert.match(out[1], SHUT);
  out = await on(`{${web}, ingress: [{from: [{namespaceSelector: {matchLabels: {kubernetes.io/metadata.name: other}}}, {podSelector: {matchLabels: {role: client}}}]}]}`, GET, far); assert.match(out[0], OK); assert.match(out[1], OK);
  // The port is the pod's, not the service's.
  out = await on(`{${web}, ingress: [{ports: [{port: 80}]}]}`, GET); assert.match(out[0], SHUT);
  out = await on(`{${web}, ingress: [{ports: [{port: 8000, endPort: 8090}]}]}`, GET); assert.match(out[0], OK);
  // Out: what is not named is shut, names included.
  const to = `{to: [{${web}}]}`, client = 'podSelector: {matchLabels: {role: client}}, policyTypes: [Egress]';
  out = await on(`{${client}, egress: [${to}]}`, GET, inside('nslookup web'), "kubectl exec client -- wget -T 1 -qO- $(kubectl get service web -o jsonpath='{.spec.clusterIP}')"); assert.match(out[0], /bad address 'web'/); assert.match(out[1], /connection timed out; no servers could be reached/); assert.match(out[2], OK);
  out = await on(`{${client}, egress: [${to}, {to: [{namespaceSelector: {}}], ports: [{port: 53, protocol: UDP}]}]}`, GET); assert.match(out[0], OK);
  out = await on(`{${client}, egress: [{to: [{ipBlock: {cidr: 0.0.0.0/0, except: [192.0.2.0/24]}}]}]}`, GET, inside('wget -T 1 -qO- http://www.example.com')); assert.match(out[0], OK); assert.match(out[1], SHUT);
  assert.deepEqual(await on(`{${web}, egress: []}`, "kubectl get netpol p -o jsonpath='{.spec.policyTypes}'"), ['["Ingress"]']);
});

test('network policies: the plugin has to act on them, and what is refused', async () => {
  const world = await clusterWorld(), run = async (...lines) => { const { sh, host } = await openScript(world); return (await runLines(sh, host, lines)).map(r => r.out.trimEnd()); };
  assert.match((await run(...WEB, policy('{podSelector: {}}'), GET)).at(-1), /bad address|timed out/);
  await asRoot(world, 'practice-cluster cni flannel; sleep 5');
  assert.match((await run(GET))[0], OK);
  const refused = async spec => last(apply(`apiVersion: networking.k8s.io/v1\nkind: NetworkPolicy\nmetadata: {name: p}\nspec: ${spec}`));
  assert.match(await refused('{podSelector: {}, ingress: [{from: [{ipBlock: {cidr: 10.0.0.0/8, except: [192.168.0.0/24]}}]}]}'), /must be a strict subset of `cidr`/);
  assert.match(await refused('{podSelector: {}, ingress: [{ports: [{port: 90, endPort: 80}]}]}'), /must be greater than or equal to `port`/);
  assert.match(await refused('{podSelector: {}, ingress: [{from: [{podSelector: {}, ipBlock: {cidr: 10.0.0.0/8}}]}]}'), /may not specify both ipBlock and another peer/);
  assert.match(await refused('{podselector: {}}'), /unknown field "spec\.podselector"/);
});

test('names: search lists, ndots, dnsPolicy, dnsConfig, pods and their services', async () => {
  const pod = (name, spec) => apply(`apiVersion: v1\nkind: Pod\nmetadata: {name: ${name}, labels: {app: ${name}}}\nspec: {containers: [{name: a, image: "busybox:1.37", args: [sleep, "36000"]}], ${spec}}`);
  const out = await type(...WEB, pod('own', 'dnsPolicy: None, dnsConfig: {nameservers: [10.96.0.10], searches: [default.svc.cluster.local], options: [{name: ndots, value: "2"}]}'), pod('plain', 'dnsPolicy: Default'), pod('named', 'hostname: one, subdomain: team'), service('{clusterIP: None, selector: {app: named}, ports: [{port: 80}]}', 'team'), 'sleep 4',
    ...['own', 'plain'].flatMap(name => [inside('cat /etc/resolv.conf', 'default', name), inside('nslookup web', 'default', name)]), inside('nslookup one.team'), inside('nslookup web.default.svc'), inside('nslookup nothing.default'), inside('nslookup www.example.com'), inside('nslookup 10-244-1-9.default.pod.cluster.local'), inside('dig web'));
  assert.equal(out[9], 'search default.svc.cluster.local\nnameserver 10.96.0.10\noptions ndots:2'); assert.match(out[10], /Name:\tweb\.default\.svc\.cluster\.local/);
  assert.equal(out[11], 'nameserver 192.168.1.1'); assert.match(out[12], /can't find web: NXDOMAIN/);
  assert.match(out[13], /Name:\tone\.team\.default\.svc\.cluster\.local\nAddress: 10\.244\./);
  assert.match(out[14], /Address: 10\.96\./); assert.match(out[15], /NXDOMAIN/); assert.match(out[16], /Address: 192\.0\.2\.10/); assert.match(out[17], /Address: 10\.244\.1\.9/);
  assert.match(out[18], /"dig": executable file not found/);
  assert.match(await last(pod('x', 'dnsPolicy: None')), /must provide `dnsConfig` when `dnsPolicy` is None/);
  const tools = await type('kubectl run tools --image=registry.k8s.io/e2e-test-images/jessie-dnsutils:1.3 --command -- sleep infinity', 'sleep 3', ...['dig +short kubernetes.default.svc.cluster.local', 'dig +short kubernetes', 'dig +short +search kubernetes', 'dig +short -x 10.96.0.10', 'dig +short _https._tcp.kubernetes.default.svc.cluster.local SRV'].map(words => inside(words, 'default', 'tools')));
  assert.deepEqual(tools.slice(2), ['10.96.0.1', '', '10.96.0.1', 'kube-dns.kube-system.svc.cluster.local.', '0 100 443 kubernetes.default.svc.cluster.local.']);
});

const corefile = script => `kubectl -n kube-system get configmap coredns -o yaml > c.yaml; ${script}; kubectl apply -f c.yaml 2>&1 | tail -1`, FRESH = ['kubectl -n kube-system rollout restart deployment coredns', 'sleep 40'];
test('CoreDNS is a deployment and a file: scaled to none, broken, and changed', async () => {
  const ask = inside('nslookup web');
  assert.match(await last('kubectl -n kube-system get deployment coredns --no-headers'), /^coredns +2\/2 +2 +2/);
  assert.match(await last(...WEB, 'kubectl -n kube-system scale deployment coredns --replicas=0', 'sleep 3', ask), /no servers could be reached/);
  // A file with a mistake: those that run go on as before, those that start anew do not come up.
  const broken = await type(...WEB, corefile("sed -i 's/forward/foward/' c.yaml"), 'sleep 90', ask, 'kubectl -n kube-system logs -l k8s-app=kube-dns --tail=1 | head -1', 'kubectl -n kube-system delete pod -l k8s-app=kube-dns', 'sleep 30', 'kubectl -n kube-system get pods -l k8s-app=kube-dns', 'kubectl -n kube-system logs deployment/coredns', ask);
  assert.match(broken[6], /Address: 10\.96\./); assert.match(broken[7], /Corefile changed but reload failed: .*Unknown directive 'foward'/); assert.match(broken[10], /CrashLoopBackOff/); assert.match(broken[11], /^Found 2 pods, using pod\/coredns-\S+\n\/etc\/coredns\/Corefile:\d+ - Error during parsing: Unknown directive 'foward'/); assert.match(broken[12], /no servers could be reached/);
  const changed = await type(...WEB, corefile("sed -i 's/^        ready/        ready\\n        rewrite name old.default.svc.cluster.local web.default.svc.cluster.local\\n        hosts {\\n          192.0.2.10 legacy.example.org\\n          fallthrough\\n        }/' c.yaml"), ...FRESH, inside('wget -qO- old'), inside('nslookup legacy.example.org'), ask);
  assert.match(changed[7], OK); assert.match(changed[8], /Address: 192\.0\.2\.10/); assert.match(changed[9], /Address: 10\.96\./);
  // Without fallthrough, `hosts` keeps every other name to itself.
  assert.match(await last(...WEB, corefile("sed -i 's/^        ready/        ready\\n        hosts {\\n          192.0.2.10 legacy.example.org\\n        }/' c.yaml"), ...FRESH, ask), /SERVFAIL/);
  const stub = "sed -i 's/^kind: ConfigMap/    corp.example.net:53 {\\n        errors\\n        forward . 192.168.1.53\\n    }\\nkind: ConfigMap/' c.yaml";
  assert.match(await last(...WEB, inside('nslookup wiki.corp.example.net')), /NXDOMAIN/);
  assert.match(await last(...WEB, corefile("sed -i 's/^        errors/        errors\\n        log/' c.yaml"), ...FRESH, ask, 'kubectl -n kube-system logs -l k8s-app=kube-dns --tail=1 | grep -v CoreDNS'), /"A IN web\.default\.svc\.cluster\.local\. udp \d+ false 512" NOERROR/);
  assert.match(await last(...WEB, corefile(stub), ...FRESH, inside('nslookup wiki.corp.example.net')), /Address: 192\.168\.1\.60/);
});

test('port-forward runs behind and is reached at this computer', async () => {
  const out = await type(...WEB, 'kubectl port-forward service/web 8080:80 &', 'curl -s localhost:8080', 'kubectl port-forward service/web 8080:80', 'kill %1', 'curl localhost:8080', 'kubectl port-forward service/web 8080:81', { run: 'kubectl port-forward deployment/web 8080' }, 'kubectl port-forward pod/client 9000 &', 'curl localhost:9000');
  assert.match(out[4], /Forwarding from 127\.0\.0\.1:8080 -> 8080\nForwarding from \[::1\]:8080 -> 8080/);
  assert.match(out[5], /^hello 1\.0 from web-\S+\nHandling connection for 8080$/);
  assert.match(out[6], /Unable to listen on port 8080: [\s\S]*address already in use[\s\S]*error: unable to listen on any of the requested ports: \[\{8080 8080\}\]/);
  assert.match(out[8], /curl: \(7\)/);
  assert.match(out[9], /error: Service web does not have a service port 81/);
  assert.match(out[10], /Forwarding from 127\.0\.0\.1:8080 -> 8080[\s\S]*\^C/);
  assert.match(out[12], /curl: \(52\) Empty reply from server[\s\S]*error: lost connection to pod/);
});

test('without a CNI plugin the nodes are not ready and CoreDNS waits, until one is applied', async () => {
  const out = await typed('practice-cluster cni none; practice-cluster manifest flannel > /home/student/cni.yaml', 'kubectl get nodes --no-headers', 'kubectl -n kube-system get pods -l k8s-app=kube-dns --no-headers', 'kubectl describe node node01 | grep "Ready  "', 'kubectl apply -f cni.yaml', 'sleep 20', 'kubectl get nodes --no-headers', 'kubectl -n kube-system get pods -l k8s-app=kube-dns --no-headers', 'kubectl -n kube-flannel get pods --no-headers | wc -l');
  assert.equal(out[0].match(/NotReady/g).length, 3); assert.equal(out[1].match(/Pending/g).length, 2); assert.match(out[2], /cni plugin not initialized/);
  assert.doesNotMatch(out[5], /NotReady/); assert.equal(out[6].match(/1\/1 +Running/g).length, 2); assert.equal(out[7], '3');
});

test('curl and wget in a pod', async () => {
  const out = await type(...WEB, 'kubectl run n --image=nginx:1.29', 'kubectl expose pod n --port=80', 'sleep 3', inside("curl -s -o /dev/null -w '%{http_code}\\n' http://web/", 'default', 'n'), inside('curl -m 2 http://web:81/', 'default', 'n'), inside("curl -s -o /dev/null -w '%{http_code}\\n' http://localhost/none", 'default', 'n'), inside('curl -v http://web/', 'default', 'n'), inside('curl http://nope/', 'default', 'n'), inside('curl --http3 http://web/', 'default', 'n'), inside('wget -qO- http://n/none'), inside('wget -O- http://web'), inside('ping -c 1 web'), 'kubectl exec client -- ping -c 1 $(kubectl get pod n -o jsonpath={.status.podIP})', inside('nc -zv web 80'));
  assert.equal(out[7], '200'); assert.match(out[8], /curl: \(28\) Connection timed out after 2001 milliseconds/); assert.equal(out[9], '404');
  assert.match(out[10], /> GET \/ HTTP\/1\.1\n> Host: web\n[\s\S]*< HTTP\/1\.1 200 OK/); assert.match(out[11], /curl: \(6\) Could not resolve host: nope/); assert.match(out[12], /--http3: この使い方は、練習用の Pod の中では使えません/);
  assert.match(out[13], /wget: server returned error: HTTP\/1\.1 404 Not Found/); assert.match(out[14], /Connecting to web \(10\.\S+:80\)/); assert.match(out[15], /100% packet loss/); assert.match(out[16], /1 packets received, 0% packet loss/); assert.match(out[17], /web \(10\.\S+:80\) open/);
});

test('a load balancer or a policy between the parts: 504 when a policy shuts the controller out, and the range of a node', async () => {
  const out = await typed(INGRESS, ...SHOP, 'kubectl create ingress a --class=practice --default-backend=e:80', policy('{podSelector: {matchLabels: {app: e}}}'), 'sleep 1', code('/'), policy('{podSelector: {matchLabels: {app: e}}, ingress: [{from: [{namespaceSelector: {matchLabels: {kubernetes.io/metadata.name: ingress-system}}}]}]}'), code('/'), "kubectl get nodes -o jsonpath='{.items[*].spec.podCIDR}'", 'kubectl logs deployment/n --tail=1', 'kubectl port-forward deployment/n 8080:80 >/dev/null &', 'curl -s localhost:8080 | head -1', 'kubectl logs deployment/n --tail=1');
  assert.equal(out[8], '504'); assert.equal(out[10], '200');
  assert.equal(out[11], '10.244.0.0/24 10.244.1.0/24 10.244.2.0/24');
  assert.match(out[15], /^127\.0\.0\.1 - - \[.*\] "GET \/ HTTP\/1\.1" 200 /);
});

test('on the computer of a node its services answer too', async () => {
  const world = await clusterWorld('pc01', 'nodes'), run = async (machine, ...lines) => { const { sh, host } = await openScript(world, { machine }); return (await runLines(sh, host, lines)).map(r => r.out.trimEnd()); };
  const [ip] = (await run('pc01', `kubectl create deployment web --image=${HELLO}:1.0`, 'kubectl create service nodeport web --tcp=80:8080 --node-port=30080', 'sleep 5', "kubectl get service web -o jsonpath='{.spec.clusterIP}'")).slice(-1);
  const out = await run('node01', `curl -s ${ip}`, 'curl -s localhost:30080', 'curl -s localhost:10249/proxyMode', 'curl -sk https://192.168.1.30:6443/livez');
  assert.match(out[0], OK); assert.match(out[1], OK); assert.equal(out[2], 'iptables'); assert.equal(out[3], 'ok');
  assert.match((await run('pc01', 'curl -s http://192.168.1.31:30080'))[0], OK);
  assert.match((await run('pc01', `curl -m 1 ${ip}`))[0], /timed out/);
});

test('nginx that listens at 127.0.0.1 alone is found only inside its pod; its page for what is not there', async () => {
  const conf = apply("apiVersion: v1\nkind: ConfigMap\nmetadata: {name: conf}\ndata:\n  default.conf: 'server { listen 127.0.0.1:80; listen 8081; location / { root /usr/share/nginx/html; } }'\n---\napiVersion: v1\nkind: Pod\nmetadata: {name: n, labels: {app: n}}\nspec:\n  volumes: [{name: c, configMap: {name: conf}}]\n  containers: [{name: n, image: 'nginx:1.29', volumeMounts: [{name: c, mountPath: /etc/nginx/conf.d}]}]");
  const out = await type(...WEB, conf, 'sleep 5', 'IP=$(kubectl get pod n -o jsonpath={.status.podIP})', inside('wget -qO- -T 2 http://$IP'), inside('wget -qO- -T 2 http://$IP:8081'), inside('curl -s localhost/nope', 'default', 'n') + ' | wc -c', service('{selector: {app: n}, ports: [{port: 80, targetPort: nope}]}', 'n'), 'kubectl describe svc n');
  assert.match(out[7], /Connection refused/); assert.match(out[8], /Welcome to nginx/); assert.equal(out[9].trim(), '153'); assert.match(out[11], /^Endpoints: +10\.244\.\d\.\d+$/m);
});
test('a load balancer that keeps to the node has a port for its checks', async () => {
  const local = policy => service(`{type: LoadBalancer, externalTrafficPolicy: ${policy}, selector: {app: web}, ports: [{port: 80, targetPort: 8080}]}`), port = "kubectl get svc x -o jsonpath='{.spec.healthCheckNodePort}'";
  const out = await type(local('Local'), port, local('Local'), port, 'kubectl describe svc x', local('Cluster'), port);
  assert.match(out[1], /^3\d{4}$/); assert.equal(out[3], out[1]); assert.match(out[4], /^HealthCheck NodePort: +3\d{4}$/m); assert.equal(out[6], '');
});
test('a Corefile with a mistake stops a rollout half way, and the names are answered still', async () => {
  const out = await type(...WEB, corefile("sed -i 's/forward/foward/' c.yaml"), 'kubectl -n kube-system rollout restart deploy coredns', 'sleep 60', 'kubectl -n kube-system get pods -l k8s-app=kube-dns --no-headers', inside('nslookup web'));
  assert.equal(out[7].match(/ 1\/1 +Running/g).length, 1); assert.match(out[7], /CrashLoopBackOff/); assert.match(out[8], /Address: 10\.96\./);
});
test('dig takes the type before the name', async () => {
  const out = await type('kubectl run d --image=registry.k8s.io/e2e-test-images/jessie-dnsutils:1.7 -- sleep 36000', 'sleep 4', inside('dig +short SRV _https._tcp.kubernetes.default.svc.cluster.local', 'default', 'd'));
  assert.match(out[2], /^0 100 443 kubernetes\.default\.svc\.cluster\.local\.$/m);
});
test('kube-proxy goes on as it began until it is started anew', async () => {
  const world = await clusterWorld('pc01', 'nodes'), { sh, host } = await openScript(world), mode = "ssh node01 curl -s localhost:10249/proxyMode", out = (await runLines(sh, host, [mode, "kubectl -n kube-system get cm kube-proxy -o yaml | sed 's/mode: \"\"/mode: ipvs/' | kubectl replace -f -", mode, 'kubectl -n kube-system rollout restart ds kube-proxy', 'sleep 60', mode, 'kubectl -n kube-system logs ds/kube-proxy | grep Proxier'])).map(r => r.out);
  assert.equal(out[0], 'iptables'); assert.match(out[1], /replaced/); assert.equal(out[2], 'iptables'); assert.equal(out[5], 'ipvs'); assert.match(out[6], /Using ipvs/);
});
test('a listener that is added leaves the others of a gateway open', async () => {
  const add = `kubectl patch gateway gw --type=json -p '[{"op":"add","path":"/spec/listeners/-","value":{"name":"more","port":8080,"protocol":"HTTP"}}]'`, ip = 'IP=$(kubectl get gateway gw -o jsonpath={.status.addresses[0].value})';
  const out = await typed(GATEWAY, ...WEB, gateway(HTTP), route('[{backendRefs: [{name: web, port: 80}]}]'), 'sleep 10', ip, 'curl -s -H "Host: shop.example.com" http://$IP/', add, 'curl -s -H "Host: shop.example.com" http://$IP/', 'sleep 5', 'curl -s -H "Host: shop.example.com" http://$IP:8080/');
  for (const n of [8, 10, 12]) assert.match(out[n], /^hello 1\.0 from web/);
});

test('describe ingress: a port that the service does not have shows the pods all the same, unless the ports have names', async () => {
  const out = await type(`kubectl create deployment guide --image=${HELLO}:1.0`, 'kubectl expose deployment guide --port=8000 --target-port=8080', 'kubectl create service clusterip named --tcp=8000:8080', `kubectl patch service named -p '{"spec":{"selector":{"app":"guide"}}}'`, 'kubectl create ingress a --rule=a.example.com/g=guide:80 --rule=a.example.com/n=named:80 --rule=a.example.com/m=named:8000', 'sleep 4', 'kubectl describe ingress a');
  assert.match(out[6], /\/g +guide:80 \(10\.244\.\d\.\d+:8080\)/); assert.match(out[6], /\/n +named:80 \(\)/); assert.match(out[6], /\/m +named:8000 \(10\.244\.\d\.\d+:8080\)/);
});

test('the value of a DNS option is a string', async () => {
  const patch = value => `kubectl patch deployment a -p '{"spec":{"template":{"spec":{"dnsConfig":{"options":[{"name":"ndots","value":${value}}]}}}}}'`, out = await type('kubectl create deployment a --image=nginx:1.29', patch('2'), patch('"2"'));
  assert.match(out[1], /json: cannot unmarshal number into Go struct field PodDNSConfigOption\.spec\.template\.spec\.dnsConfig\.options\.value of type string/); assert.match(out[2], /patched/);
});
