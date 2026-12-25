import assert from 'node:assert/strict';
import test from 'node:test';
import { clusterWorld } from './lab.ts';
import { openScript, runLines } from './shell/driver.ts';

// Who may do what, kubeconfig, explain, Kustomize, Helm, custom kinds and pod security in the practice cluster (./kube/access.ts and the files beside it).
// The expected behaviour is the documented one; no real cluster was compared.
const type = async (...lines) => { const { sh, host } = await openScript(await clusterWorld()); return (await runLines(sh, host, lines)).map(r => r.out); };
const last = async (...lines) => (await type(...lines)).at(-1).trim();
const statusOf = async (...lines) => { const { sh, host } = await openScript(await clusterWorld()); return (await runLines(sh, host, lines)).at(-1).status; };
const HELLO = 'registry.example.com/hello';
const file = (name, text) => `cat > ${name} <<'Y'\n${text.trim()}\nY`;

const ROLE = ['kubectl create ns dev', 'kubectl create role reader --verb=get,list,watch --resource=pods,pods/log,deploy -n dev', 'kubectl create rolebinding rb --role=reader --user=dev-user --serviceaccount=dev:app -n dev'];
test('a role lets its subjects do what it says, in its namespace, and nothing else', async () => {
  const as = '--as dev-user', out = await type(...ROLE, `kubectl get pods -n dev ${as}`, `kubectl get pods ${as}`, `kubectl get pods -A ${as}`, `kubectl run a --image=nginx:1.29 -n dev ${as}`, 'kubectl auth can-i list pods -n dev --as system:serviceaccount:dev:app', `kubectl auth can-i delete pods -n dev ${as}`);
  assert.equal(out[3], 'No resources found in dev namespace.\n');
  assert.equal(out[4], 'Error from server (Forbidden): pods is forbidden: User "dev-user" cannot list resource "pods" in API group "" in the namespace "default"\n');
  assert.match(out[5], /cannot list resource "pods" in API group "" at the cluster scope$/m);
  assert.match(out[6], /cannot create resource "pods"/);
  assert.deepEqual(out.slice(7), ['yes\n', 'no\n']);
  assert.equal(await statusOf(...ROLE, `kubectl auth can-i delete pods -n dev ${as}`), 1);
});
test('subresources: logs, exec and scale are asked for by themselves', async () => {
  const up = [...ROLE, 'kubectl create deployment web --image=nginx:1.29 -n dev', 'sleep 3'];
  assert.match(await last(...up, 'kubectl logs deploy/web -n dev --as dev-user'), /start worker processes$/);
  assert.match(await last(...up, 'kubectl exec deploy/web -n dev --as dev-user -- env'), /cannot create resource "pods\/exec"/);
  assert.match(await last(...up, 'kubectl scale deploy web --replicas=2 -n dev --as dev-user'), /cannot patch resource "deployments\/scale" in API group "apps"/);
  assert.match(await last(...up, 'kubectl delete deploy web -n dev --as dev-user'), /cannot delete resource "deployments"/);
});
test('resourceNames, view and edit, and a binding to a role that is not there', async () => {
  assert.equal(await last('kubectl create role one --verb=get --resource=configmaps --resource-name=a', 'kubectl create rolebinding one --role=one --user=u', 'kubectl create cm a', 'kubectl create cm b', 'kubectl get cm a --as u -o name'), 'configmap/a');
  assert.match(await last('kubectl create role one --verb=get --resource=configmaps --resource-name=a', 'kubectl create rolebinding one --role=one --user=u', 'kubectl create cm b', 'kubectl get cm b --as u'), /configmaps "b" is forbidden/);
  const can = (role, what) => last(`kubectl create rolebinding x --clusterrole=${role} --user=u`, `kubectl auth can-i ${what} --as u`);
  assert.equal(await can('view', 'get pods'), 'yes'); assert.equal(await can('view', 'get secrets'), 'no'); assert.equal(await can('edit', 'get secrets'), 'yes'); assert.equal(await can('edit', 'create rolebindings'), 'no'); assert.equal(await can('admin', 'create rolebindings'), 'yes');
  assert.match(await last('kubectl create rolebinding x --role=nope --user=u', 'kubectl get pods --as u'), /: RBAC: role\.rbac\.authorization\.k8s\.io "nope" not found$/);
  // A role made later with the label becomes part of view.
  assert.equal(await last('kubectl create rolebinding x --clusterrole=view --user=u', 'kubectl create clusterrole more --verb=get --resource=secrets', 'kubectl label clusterrole more rbac.authorization.k8s.io/aggregate-to-view=true', 'sleep 1', 'kubectl auth can-i get secrets --as u'), 'yes');
});
test('roleRef cannot be changed, and nobody hands on more than they have', async () => {
  assert.match(await last(...ROLE, 'kubectl get rolebinding rb -n dev -o yaml | sed "s/name: reader/name: other/" | kubectl apply -f -'), /roleRef: Invalid value: .*: cannot change roleRef$/);
  assert.match(await last('kubectl create rolebinding x --clusterrole=admin --user=u', 'kubectl create role r --verb=get --resource=nodes --as u'), /is attempting to grant RBAC permissions not currently held:\n\{APIGroups:\[""\], Resources:\["nodes"\], Verbs:\["get"\]\}$/);
});
test('mistakes in making roles', async () => {
  const out = await type('kubectl create role a --verb=get', 'kubectl create role a --resource=pods', 'kubectl create role a --verb=get --resource=podz', 'kubectl create rolebinding a --user=u', 'kubectl create rolebinding a --role=r --serviceaccount=app', 'kubectl auth can-i get podz');
  assert.match(out[0], /at least one resource must be specified/); assert.match(out[1], /at least one verb must be specified/); assert.match(out[2], /doesn't have a resource type "podz"/); assert.match(out[3], /exactly one of clusterrole or role/); assert.match(out[4], /<namespace>:<name>/); assert.match(out[5], /^Warning: the server doesn't have a resource type 'podz'/);
});

const REQUEST = ['openssl genrsa -out dev.key 2048 2>/dev/null', 'openssl req -new -key dev.key -out dev.csr -subj "/CN=dev-user/O=team"', 'cat > csr.yaml <<Y\napiVersion: certificates.k8s.io/v1\nkind: CertificateSigningRequest\nmetadata:\n  name: dev\nspec:\n  request: $(base64 -w0 dev.csr)\n  signerName: kubernetes.io/kube-apiserver-client\n  usages: [client auth]\nY', 'kubectl apply -f csr.yaml'];
test('a certificate asked for, approved and put into the kubeconfig is another user', async () => {
  const out = await type(...ROLE, ...REQUEST, 'kubectl get csr --no-headers', 'kubectl certificate approve dev', "kubectl get csr dev -o jsonpath='{.status.certificate}' | base64 -d > dev.crt", 'kubectl config set-credentials dev-user --client-certificate=dev.crt --client-key=dev.key --embed-certs', 'kubectl config set-context dev --cluster=practice --user=dev-user --namespace=dev', 'kubectl config use-context dev', 'kubectl auth whoami', 'kubectl get pods', 'kubectl get svc', 'kubectl config use-context practice', 'kubectl get svc');
  assert.match(out[7], /Pending$/m); assert.match(out[13], /Username +dev-user\nGroups +\[team system:authenticated\]/); assert.match(out[14], /No resources found in dev namespace/); assert.match(out[15], /User "dev-user" cannot list resource "services"/); assert.match(out[17], /kubernetes +ClusterIP/);
  assert.match(await last(...REQUEST, 'kubectl certificate deny dev', 'kubectl get csr dev -o jsonpath="{.status.certificate}"; kubectl get csr --no-headers'), /Denied$/);
});
test('kubeconfig: the namespace, other files, and what a wrong one says', async () => {
  assert.equal(await last('kubectl config set-context --current --namespace=kube-system', 'kubectl config view --minify -o jsonpath="{.contexts[0].context.namespace}"'), 'kube-system');
  assert.match(await last('kubectl config set-context --current --namespace=kube-system', 'kubectl get pods'), /etcd-cp01/);
  assert.match(await last('KUBECONFIG=/nope kubectl get pods'), /^The connection to the server localhost:8080 was refused/);
  assert.match(await last('kubectl config set-cluster practice --server=https://192.168.1.30:6444', 'kubectl get pods'), /192\.168\.1\.30:6444 was refused - did you specify the right host or port\?$/);
  assert.match(await last('kubectl config set-context --current --user=nobody', 'kubectl get pods'), /auth info "nobody" does not exist/);
  assert.match(await last('kubectl --context=x get pods'), /context "x" does not exist/);
  assert.match(await last('cp ~/.kube/config other', 'kubectl --kubeconfig=other config set-context --current --namespace=kube-system', 'kubectl get pods; kubectl --kubeconfig other get pods'), /^No resources found in default namespace\.\n[\s\S]*etcd-cp01/);
});
test('a token of a service account', async () => {
  const up = ['kubectl create sa app', 'kubectl create rolebinding app --clusterrole=view --serviceaccount=default:app', 'T=$(kubectl create token app)'];
  assert.match(await last(...up, 'kubectl config set-credentials app --token=$T; kubectl --user=app auth whoami'), /system:serviceaccount:default:app/);
  assert.match(await last(...up, 'kubectl delete sa app', 'kubectl config set-credentials app --token=$T; kubectl --user=app get pods'), /You must be logged in to the server \(Unauthorized\)$/);
  assert.match(await last('kubectl create token nope'), /failed to create token: serviceaccounts "nope" not found/);
});

test('explain, api-resources, raw pages and field selectors', async () => {
  assert.match(await last('kubectl explain deploy.spec.replicas'), /GROUP: +apps[\s\S]*FIELD: replicas <integer>[\s\S]*Defaults to 1/);
  assert.match(await last('kubectl explain pod.spec.contaners'), /field "contaners" does not exist/);
  assert.match(await last('kubectl explain pod.spec.containers --recursive'), /livenessProbe\t<Probe>\n {4}exec\t<ExecAction>/);
  assert.match(await last('kubectl api-resources --api-group=rbac.authorization.k8s.io -o name'), /^clusterrolebindings\.rbac/);
  assert.equal(await last('kubectl get --raw /healthz'), 'ok');
  assert.equal(await last('kubectl run a --image=nginx:1.29', 'sleep 3', 'kubectl get pods -A --field-selector status.phase!=Running'), 'No resources found');
  assert.match(await last('kubectl run a --image=nginx:1.29 -l app=x', 'kubectl get pods -L app'), /APP\na .* x$/);
  const { undocumented } = await import('./kube/explain.ts');
  await clusterWorld();
  // Fields that a kind takes here because its shape is shared with another's.
  assert.deepEqual(undocumented().filter(path => !/\.status$|\.items\.(fieldRef|resourceFieldRef)$|deprecatedTopology$|DaemonSet\.spec\.updateStrategy|StatefulSet\.spec\.updateStrategy/.test(path)), []);
});

const BASE = ['mkdir -p base prod', file('base/kustomization.yaml', 'resources: [deploy.yaml]\nconfigMapGenerator:\n- name: conf\n  literals: [MODE=dev]'), file('base/deploy.yaml', `apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: web\nspec:\n  selector:\n    matchLabels: {app: web}\n  template:\n    metadata:\n      labels: {app: web}\n    spec:\n      containers:\n      - name: hello\n        image: ${HELLO}:1.0\n        envFrom:\n        - configMapRef: {name: conf}`),
  file('prod/kustomization.yaml', `namespace: prod\nnamePrefix: prod-\nresources: [../base]\nlabels:\n- pairs: {env: prod}\n  includeSelectors: true\nimages:\n- name: ${HELLO}\n  newTag: "2.0"\nreplicas:\n- name: web\n  count: 2\nconfigMapGenerator:\n- name: conf\n  behavior: merge\n  literals: [MODE=prod]\npatches:\n- target: {kind: Deployment}\n  patch: |-\n    - op: add\n      path: /metadata/annotations\n      value: {team: a}\n- patch: |-\n    apiVersion: apps/v1\n    kind: Deployment\n    metadata:\n      name: web\n    spec:\n      template:\n        spec:\n          containers:\n          - name: hello\n            resources:\n              limits: {memory: 64Mi}`), 'kubectl create ns prod'];
test('kustomize: an overlay over a base', async () => {
  const { contentHash } = await import('./kube/kustomize.ts');
  // The names in the documentation of Kubernetes.
  assert.equal(contentHash({ kind: 'ConfigMap', metadata: { name: 'example-configmap-1' }, data: { 'application.properties': 'FOO=Bar\n' } }), '8mbdf7882g');
  assert.equal(contentHash({ kind: 'ConfigMap', metadata: { name: 'example-configmap-2' }, data: { FOO: 'Bar' } }), 'g2hdhfc6tk');
  const out = await last(...BASE, 'kubectl kustomize prod');
  const name = /name: (prod-conf-\w{10})\n/.exec(out)[1];
  assert.equal(out.split(name).length, 3); // Its own name and the reference to it.
  for (const part of ['image: registry.example.com/hello:2.0', 'replicas: 2', 'name: prod-web', 'memory: 64Mi', 'team: a', 'MODE: prod', '      env: prod']) assert.ok(out.includes(part), part);
  assert.match(await last(...BASE, 'kubectl apply -k prod', 'sleep 3', 'kubectl get deploy -n prod --no-headers'), /^prod-web +2\/2/);
  assert.equal(await statusOf(...BASE, 'kubectl apply -k prod', 'kubectl diff -k prod'), 0);
  assert.match(await last(...BASE, 'kubectl apply -k prod', 'sed -i "s/count: 2/count: 3/" prod/kustomization.yaml', 'kubectl diff -k prod'), /-  replicas: 2\n\+  replicas: 3/);
  assert.match(await last(...BASE, 'kubectl apply -k prod', 'kubectl delete -k prod', 'kubectl get cm,deploy -n prod'), /No resources found/);
});
test('kustomize: mistakes', async () => {
  assert.match(await last('mkdir a', 'kubectl kustomize a'), /unable to find one of 'kustomization\.yaml'/);
  assert.match(await last(...BASE, 'sed -i s/deploy.yaml/web.yaml/ base/kustomization.yaml', 'kubectl kustomize base'), /open \/home\/student\/base\/web\.yaml: no such file or directory/);
  assert.match(await last(...BASE, 'sed -i s/namePrefix/nameprefix/ prod/kustomization.yaml', 'kubectl apply -k prod'), /unknown field "nameprefix"/);
  assert.match(await last(...BASE, 'sed -i "s/      name: web/      name: wab/" prod/kustomization.yaml', 'kubectl apply -k prod'), /no matches for Id Deployment\.v1\.apps\/wab/);
});
test('kubectl patch and annotate', async () => {
  const up = 'kubectl create deployment web --image=nginx:1.29', image = "kubectl get deploy web -o jsonpath='{.spec.template.spec.containers[*].image} {.spec.replicas}'";
  assert.equal(await last(up, `kubectl patch deploy web -p '{"spec":{"template":{"spec":{"containers":[{"name":"b","image":"redis:8"}]}}}}'`, image), 'nginx:1.29 redis:8 1');
  assert.equal(await last(up, `kubectl patch deploy web --type merge -p '{"spec":{"template":{"spec":{"containers":[{"name":"b","image":"redis:8"}]}}}}'`, image), 'redis:8 1');
  assert.equal(await last(up, `kubectl patch deploy web --type json -p '[{"op":"replace","path":"/spec/replicas","value":4}]'`, image), 'nginx:1.29 4');
  assert.match(await last(up, 'kubectl annotate deploy web kubernetes.io/change-cause="first"', 'kubectl rollout history deploy web'), /1 +first$/);
});

const REPO = 'helm repo add practice https://charts.example.com';
test('helm: install, upgrade, roll back, uninstall', async () => {
  const up = [REPO, 'helm install web practice/web --version 1.0.0 --set replicaCount=2'], image = "kubectl get deploy web -o jsonpath='{.spec.replicas} {.spec.template.spec.containers[0].image}'";
  assert.match(await last(...up), /^NAME: web\nLAST DEPLOYED: .*\nNAMESPACE: default\nSTATUS: deployed\nREVISION: 1\nDESCRIPTION: Install complete\nTEST SUITE: None\nNOTES:/);
  assert.equal(await last(...up, image), `2 ${HELLO}:1.0`);
  // Without new values the old ones stay; with some, only with --reuse-values.
  assert.equal(await last(...up, 'helm upgrade web practice/web', image), `2 ${HELLO}:3.0`);
  assert.equal(await last(...up, 'helm upgrade web practice/web --set image.tag=2.0', image), `1 ${HELLO}:2.0`);
  assert.equal(await last(...up, 'helm upgrade web practice/web --set image.tag=2.0 --reuse-values', image), `2 ${HELLO}:2.0`);
  assert.equal(await last(...up, 'helm upgrade web practice/web', 'helm rollback web 1', image), `2 ${HELLO}:1.0`);
  assert.match(await last(...up, 'helm upgrade web practice/web', 'helm rollback web', 'helm history web'), /superseded[\s\S]*superseded[\s\S]*3 .*deployed.*Rollback to 1/);
  assert.match(await last(...up, 'helm uninstall web', 'kubectl get deploy,svc,secret --no-headers'), /^service\/kubernetes[^\n]*$/);
});
test('helm: a chart of one\'s own', async () => {
  assert.match(await last('helm create shop', 'helm lint shop'), /1 chart\(s\) linted, 0 chart\(s\) failed$/);
  assert.match(await last('helm create shop', 'helm template demo shop --set service.port=8080'), /# Source: shop\/templates\/service\.yaml[\s\S]*name: demo-shop[\s\S]*port: 8080/);
  assert.match(await last('helm create shop', 'sed -i "s/{{ .Values.replicaCount }}/{{ .Values.none.x }}/" shop/templates/deployment.yaml', 'helm install a shop'), /^Error: INSTALLATION FAILED: template: shop\/templates\/deployment\.yaml:8:\d+: executing .* nil pointer evaluating interface \{\}\.x$/);
  assert.match(await last('helm create shop', 'helm install a shop --wait', 'kubectl get deploy --no-headers'), /^a-shop +1\/1/);
  assert.match(await last('helm create shop', 'helm install a shop', 'helm upgrade a shop --set image.tag=0.1 --rollback-on-failure --timeout 20s', 'helm list'), /a +\tdefault +\t3/);
});
test('helm: metrics-server in the place of the one that a cluster has', async () => {
  // Its release may have any name.
  assert.match(await last('sudo practice-cluster metrics-server off', REPO, "helm install metrics practice/metrics-server -n kube-system --set 'args={--kubelet-insecure-tls}'", 'sleep 60', 'kubectl top nodes'), /^NAME +CPU\(cores\)/);
});
test('helm: mistakes', async () => {
  for (const [line, says] of [['helm install web practice/web -n nope', /namespaces "nope" not found/], ['helm install practice/web', /must either provide a name or specify --generate-name/], ['helm install a other/web', /repo other not found/], ['helm install a practice/web --version 9.9.9', /no chart version found for web-9\.9\.9/], ['helm upgrade a practice/web', /UPGRADE FAILED: "a" has no deployed releases/], ['helm rollback a', /release: not found/], ['helm repo add x https://x.example.org', /is not a valid chart repository or cannot be reached/], ['kubectl create svc clusterip a-web --tcp=80; helm install a practice/web', /cannot be imported into the current release: invalid ownership metadata/]]) assert.match(await last(REPO, line), says, line);
});

const CRD = file('crd.yaml', 'apiVersion: apiextensions.k8s.io/v1\nkind: CustomResourceDefinition\nmetadata:\n  name: backups.data.example.com\nspec:\n  group: data.example.com\n  scope: Namespaced\n  names: {kind: Backup, plural: backups, shortNames: [bk]}\n  versions:\n  - name: v1\n    served: true\n    storage: true\n    additionalPrinterColumns:\n    - {name: Keep, type: integer, jsonPath: .spec.keep}\n    schema:\n      openAPIV3Schema:\n        type: object\n        properties:\n          spec:\n            type: object\n            required: [schedule]\n            properties:\n              schedule: {type: string, description: When it runs.}\n              keep: {type: integer, minimum: 1, default: 3}'), backup = spec => file('b.yaml', `apiVersion: data.example.com/v1\nkind: Backup\nmetadata:\n  name: db\nspec: ${spec}`);
test('a kind of one\'s own: made, checked, and gone with its definition', async () => {
  const up = [CRD, 'kubectl apply -f crd.yaml'], apply = 'kubectl apply -f b.yaml';
  assert.match(await last(backup('{schedule: daily}'), apply), /no matches for kind "Backup" in version "data\.example\.com\/v1"\nensure CRDs are installed first$/);
  assert.match(await last(...up, backup('{schedule: daily}'), apply, 'kubectl get bk'), /^NAME +KEEP\ndb +3$/);
  assert.match(await last(...up, backup('{keep: 2}'), apply), /The Backup "db" is invalid: spec\.schedule: Required value$/);
  assert.match(await last(...up, backup('{schedule: daily, keep: many}'), apply), /spec\.keep in body must be of type integer: "string"$/);
  assert.match(await last(...up, backup('{schedule: daily, keep: 0}'), apply), /should be greater than or equal to 1$/);
  assert.match(await last(...up, backup('{schedule: daily, kep: 1}'), apply), /unknown field "spec\.kep"$/);
  assert.match(await last(...up, 'kubectl explain backup.spec.schedule'), /When it runs\./);
  assert.match(await last(...up, backup('{schedule: daily}'), apply, 'kubectl delete crd backups.data.example.com', 'kubectl get backups'), /doesn't have a resource type "backups"$/);
  assert.equal(await last(...up, backup('{schedule: daily}'), apply, 'kubectl delete -f crd.yaml', 'kubectl apply -f crd.yaml', 'kubectl get backups'), 'No resources found in default namespace.');
  assert.match(await last(CRD, 'sed -i "s/name: backups/name: backup/" crd.yaml', 'kubectl apply -f crd.yaml'), /must be spec\.names\.plural\+"\."\+spec\.group$/);
  // One cluster does not know the kinds of another.
  assert.match(await last('kubectl get backups'), /doesn't have a resource type/);
});
test('the operator makes a site out of a Website, as long as it runs', async () => {
  const site = file('s.yaml', 'apiVersion: web.example.com/v1\nkind: Website\nmetadata:\n  name: blog\nspec:\n  version: "1.0"\n  replicas: 2'), count = 'kubectl get deploy --no-headers', up = 'kubectl apply -f /opt/practice/website-operator.yaml';
  assert.match(await last(up, site, 'kubectl apply -f s.yaml', 'sleep 6', count), /^blog +2\/2/);
  assert.match(await last(up, site, 'kubectl apply -f s.yaml', 'sleep 6', 'kubectl scale deploy blog --replicas=5', 'sleep 3', count), /^blog +2\/2/);
  assert.match(await last(up, 'kubectl scale deploy website-operator -n website-system --replicas=0', site, 'kubectl apply -f s.yaml', 'sleep 6', count), /No resources found/);
  assert.match(await last(up, 'kubectl delete clusterrolebinding website-operator', site, 'kubectl apply -f s.yaml', 'sleep 6', 'kubectl logs -n website-system deploy/website-operator'), /User "system:serviceaccount:website-system:website-operator" cannot list resource "websites"/);
  assert.match(await last(REPO, 'helm install op practice/website-operator -n website-system --create-namespace', site, 'kubectl apply -f s.yaml', 'sleep 6', 'kubectl get site --no-headers'), /^blog +1\.0 +2 +2/);
});

test('pod security: what a namespace refuses and warns of', async () => {
  const ns = ['kubectl create ns safe', 'kubectl label ns safe pod-security.kubernetes.io/enforce=restricted'];
  assert.match(await last(...ns, 'kubectl run a --image=nginx:1.29 -n safe'), /^Error from server \(Forbidden\): pods "a" is forbidden: violates PodSecurity "restricted:latest": allowPrivilegeEscalation != false \(container "a" must set securityContext\.allowPrivilegeEscalation=false\), unrestricted capabilities/);
  assert.match(await last(...ns, 'kubectl create deployment a --image=nginx:1.29 -n safe'), /^Warning: would violate PodSecurity "restricted:latest": [\s\S]*deployment\.apps\/a created$/);
  assert.match(await last(...ns, 'kubectl create deployment a --image=nginx:1.29 -n safe', 'sleep 2', 'kubectl get events -n safe; kubectl get pods -n safe'), /FailedCreate +replicaset\/a-\S+ +Error creating: pods [\s\S]*No resources found/);
  assert.match(await last('kubectl run a --image=nginx:1.29', 'kubectl label ns default pod-security.kubernetes.io/enforce=restricted'), /^Warning: existing pods in namespace "default" violate the new PodSecurity enforce level "restricted:latest"\nWarning: a: allowPrivilegeEscalation != false/);
  const baseline = ['kubectl create ns base', 'kubectl label ns base pod-security.kubernetes.io/enforce=baseline'];
  assert.match(await last(...baseline, 'kubectl run a --image=nginx:1.29 -n base'), /pod\/a created/);
  assert.match(await last(...baseline, file('p.yaml', 'apiVersion: v1\nkind: Pod\nmetadata:\n  name: a\n  namespace: base\nspec:\n  hostNetwork: true\n  containers:\n  - name: a\n    image: nginx:1.29\n    securityContext: {privileged: true}'), 'kubectl apply -f p.yaml'), /host namespaces \(hostNetwork=true\), privileged \(container "a" must not set securityContext\.privileged=true\)$/);
});
test('security contexts: a user other than root, a file system that cannot be written', async () => {
  const pod = (image, extra) => [file('p.yaml', `apiVersion: v1\nkind: Pod\nmetadata:\n  name: a\nspec:\n  containers:\n  - name: a\n    image: ${image}\n    securityContext: ${extra}`), 'kubectl apply -f p.yaml', 'sleep 4'], state = 'kubectl get pod a --no-headers | awk \'{print $3}\'';
  assert.equal(await last(...pod('nginx:1.29', '{runAsNonRoot: true}'), state), 'CreateContainerConfigError');
  assert.match(await last(...pod('nginx:1.29', '{runAsNonRoot: true}'), 'kubectl describe pod a'), /Error: container has runAsNonRoot and image will run as root/);
  assert.equal(await last(...pod(`${HELLO}:1.0`, '{runAsNonRoot: true, readOnlyRootFilesystem: true}'), state), 'Running');
  assert.match(await last(...pod('nginx:1.29', '{readOnlyRootFilesystem: true}'), 'kubectl logs a'), /mkdir\(\) "\/var\/cache\/nginx\/client_temp" failed \(30: Read-only file system\)/);
});
test('a pod needs its service account', async () => {
  const pod = file('p.yaml', 'apiVersion: v1\nkind: Pod\nmetadata:\n  name: a\nspec:\n  serviceAccountName: app\n  containers:\n  - name: a\n    image: nginx:1.29');
  assert.match(await last(pod, 'kubectl apply -f p.yaml'), /error looking up service account default\/app: serviceaccount "app" not found$/);
  assert.equal(await last(pod, 'kubectl create sa app', 'kubectl apply -f p.yaml', "kubectl get pod a -o jsonpath='{.spec.serviceAccountName}'"), 'app');
  assert.equal(await last('kubectl run a --image=nginx:1.29', "kubectl get pod a -o jsonpath='{.spec.serviceAccountName}'"), 'default');
});
test('kubectl debug: a container beside, a copy, a node', async () => {
  const up = ['kubectl run web --image=nginx:1.29', 'sleep 3'];
  assert.match(await last(...up, 'kubectl debug web -it --image=busybox:1.37 --target=web -- wget -qO- localhost'), /^Targeting container "web"[\s\S]*Defaulting debug container name to debugger-\w{5}\.\n[\s\S]*Welcome to nginx!/);
  assert.match(await last(...up, 'kubectl debug web -it --image=busybox:1.37 --copy-to=web2 -- hostname'), /web2$/);
  assert.match(await last(...up, 'kubectl debug node/node01 -it --image=busybox:1.37 -- hostname'), /^Creating debugging pod node-debugger-node01-\w{5} with container debugger on node node01\./);
  assert.match(await last(...up, 'kubectl debug web -it --image=busybox:1.37 --target=wab -- ls'), /target container "wab" not found/);
});

test('rollout status is watched, and so needs more than get', async () => {
  const up = verbs => ['kubectl create deploy a --image=nginx:1.29', `kubectl create role r --verb=${verbs} --resource=deployments`, 'kubectl create rolebinding r --role=r --user=mika', 'kubectl rollout status deploy/a --as=mika'];
  assert.match(await last(...up('get,patch')), /cannot list resource "deployments"/); assert.match(await last(...up('get,list,watch')), /successfully rolled out/);
});
test('a value that has not been given yet leaves its column of a custom kind empty; 10:00 is quoted', async () => {
  assert.match(await last('kubectl apply -f /opt/practice/website-operator.yaml', file('kustomization.yaml', 'configMapGenerator:\n- name: c\n  literals: [OPEN=10:00]'), 'kubectl kustomize .'), /OPEN: "10:00"/);
  const crd = file('w.yaml', 'apiVersion: apiextensions.k8s.io/v1\nkind: CustomResourceDefinition\nmetadata: {name: tasks.data.example.com}\nspec:\n  group: data.example.com\n  scope: Namespaced\n  names: {kind: Task, plural: tasks}\n  versions:\n  - name: v1\n    served: true\n    storage: true\n    additionalPrinterColumns: [{name: Ready, type: integer, jsonPath: .status.ready}, {name: N, type: integer, jsonPath: .spec.n}]\n    schema: {openAPIV3Schema: {type: object, properties: {spec: {type: object, properties: {n: {type: integer}}}, status: {type: object, properties: {ready: {type: integer}}}}}}');
  assert.match(await last(crd, 'kubectl apply -f w.yaml', file('t.yaml', 'apiVersion: data.example.com/v1\nkind: Task\nmetadata: {name: t}\nspec: {n: 3}'), 'kubectl apply -f t.yaml', 'kubectl get tasks'), /^NAME +READY +N\nt +3$/);
});

test('who may view may see the figures of metrics-server too, as long as there is one', async () => {
  const out = await type('kubectl get clusterrole system:aggregated-metrics-reader -o jsonpath={.rules[0].resources}', 'kubectl create rolebinding v --clusterrole=view --user=x', 'kubectl run a --image=nginx:1.29', 'sleep 30', 'kubectl top pods --as=x', 'sudo practice-cluster metrics-server off', 'sleep 2', 'kubectl describe clusterrole edit | grep -c metrics.k8s.io');
  assert.equal(out[0], '["pods","nodes"]'); assert.match(out[4], /^a +\d+m/m); assert.equal(out[7], '0\n');
});
