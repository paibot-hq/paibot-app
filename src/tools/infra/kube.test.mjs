import assert from 'node:assert/strict';
import test from 'node:test';
import { clusterWorld, newWorld } from './lab.ts';
import { canonical } from './kube/quantity.ts';
import { readYaml, writeYaml } from './kube/yaml.ts';
import { openScript, runLines } from './shell/driver.ts';

// The practice cluster (./kube) and its kubectl. The expected behaviour is Kubernetes' documented one; no real cluster was compared.
const type = async (...lines) => { const { sh, host } = await openScript(await clusterWorld()); return (await runLines(sh, host, lines)).map(r => r.out); };
const last = async (...lines) => (await type(...lines)).at(-1).trim();
const HELLO = 'registry.example.com/hello';
const rows = text => text.trim().split('\n').slice(1).map(line => line.split(/\s{2,}/));

test('YAML: maps, lists, blocks, flow, several documents, and what is written reads back the same', () => {
  const text = 'a: 1\nb:\n- x: "1"\n  y: [p, {q: r}]\n-\n  z: null\nc: |\n  one\n    two\nd: >-\n  a\n  b\ne: "it\'s"  # note\nf: http://x:80/#a\n';
  const [value] = readYaml(text);
  assert.deepEqual(value, { a: 1, b: [{ x: '1', y: ['p', { q: 'r' }] }, { z: null }], c: 'one\n  two\n', d: 'a b', e: "it's", f: 'http://x:80/#a' });
  assert.deepEqual(readYaml(writeYaml(value)), [value]);
  assert.equal(readYaml('---\na: 1\n---\n# nothing\n---\nb: 2\n').length, 2);
  for (const [bad, line] of [['a:\n  b: 1\n c: 2\n', 3], ['a: 1\n  b: 2\n', 2], ['a: [1, 2\n', 1], ['\ta: 1\n', 1], ['a: b: c\n', 1]]) assert.throws(() => readYaml(bad), new RegExp(`yaml: line ${line}: `), bad);
  // A key that has lost its colon runs on into the next line; one within a map does not.
  for (const bad of ['a\nb: 1\n', 's:\n  a\n  - b:\n', 's:\n  a\n    b: 1\n']) assert.throws(() => readYaml(bad), /yaml: line \d: mapping values are not allowed in this context/, bad);
  assert.throws(() => readYaml('a: 1\nb\n- c\nd: 2\n'), /yaml: line 2: could not find expected ':'/);
  assert.deepEqual(readYaml('a:\n  one\n  two\n'), [{ a: 'one two' }]);
});

test('a cluster belongs only to the world that asked for it', async () => {
  await clusterWorld();
  assert.equal(newWorld().machine('pc01').parts.has('kube'), false);
  assert.equal(newWorld().machine('pc01').fs.has('/usr/bin/kubectl'), null);
});

test('a pod goes from pending to running, and stays gone when deleted', async () => {
  const out = await type('kubectl run web --image=nginx:1.29', 'kubectl get pods', 'sleep 3', 'kubectl get pods', 'kubectl delete pod web', 'kubectl get pods');
  assert.equal(out[0], 'pod/web created\n');
  assert.deepEqual(rows(out[1])[0].slice(1, 3), ['0/1', 'ContainerCreating']);
  assert.deepEqual(rows(out[3])[0], ['web', '1/1', 'Running', '0', '3s']);
  assert.equal(out[5], 'No resources found in default namespace.\n');
});

test('why a pod does not run shows in its status', async () => {
  const status = name => `kubectl get pod ${name} --no-headers | awk '{print $3}'`;
  assert.equal(await last('kubectl run a --image=nginx:0.1', 'sleep 10', status('a')), 'ImagePullBackOff');
  assert.equal(await last("kubectl run a --image=busybox:1.37 -- sh -c 'echo no; exit 2'", 'sleep 15', status('a')), 'CrashLoopBackOff');
  assert.equal(await last("kubectl run a --image=busybox:1.37 -- sh -c 'echo no; exit 2'", 'sleep 15', 'kubectl logs a'), 'no');
  assert.equal(await last('kubectl run a --image=busybox:1.37 --restart=Never -- echo hi', 'sleep 5', status('a')), 'Completed');
  const pod = extra => `printf 'apiVersion: v1\\nkind: Pod\\nmetadata:\\n  name: a\\nspec:\\n  containers:\\n  - name: a\\n    image: nginx:1.29\\n${extra}' | kubectl apply -f -`;
  assert.equal(await last(pod('    envFrom:\\n    - configMapRef:\\n        name: none\\n'), 'sleep 4', status('a')), 'CreateContainerConfigError');
  assert.match(await last(pod('    resources:\\n      requests:\\n        cpu: "3"\\n'), 'kubectl describe pod a'), /FailedScheduling.*2 Insufficient cpu/);
});

test('a deployment keeps its number, rolls to a new version, and back', async () => {
  const up = `kubectl create deployment web --image=${HELLO}:1.0 --replicas=3`, count = 'kubectl get pods --no-headers | wc -l';
  assert.equal(await last(up, 'sleep 3', 'kubectl delete $(kubectl get pods -o name | head -1)', 'sleep 3', count), '3');
  assert.equal(await last(up, 'sleep 3', 'kubectl scale deployment web --replicas=5', 'sleep 3', count), '5');
  const image = "kubectl get pods -o jsonpath='{.items[*].spec.containers[0].image}'";
  assert.equal(await last(up, 'sleep 3', `kubectl set image deployment/web hello=${HELLO}:2.0`, 'kubectl rollout status deployment/web', 'sleep 2', image), Array(3).fill(`${HELLO}:2.0`).join(' '));
  // A version that is not there: the old pods go on.
  assert.equal(await last(up, 'sleep 3', `kubectl set image deployment/web hello=${HELLO}:9.0`, 'sleep 30', 'kubectl get deployment web --no-headers | awk \'{print $2, $3}\''), '3/3 1');
  assert.equal(await last(up, 'sleep 3', `kubectl set image deployment/web hello=${HELLO}:9.0`, 'sleep 9', 'kubectl rollout undo deployment/web', 'sleep 3', image), Array(3).fill(`${HELLO}:1.0`).join(' '));
  // Looking at it in an editor and saving a number makes no new version.
  assert.equal(await last(up, 'sleep 3', { run: 'kubectl edit deployment web', type: ['/replicas: 3<Enter>A<Backspace>4<Esc>:wq<Enter>'] }, 'sleep 3', "kubectl get rs --no-headers | awk '{print $2}'"), '4');
});

test('a service reaches the ready pods its labels choose', async () => {
  const up = [`kubectl create deployment web --image=${HELLO}:1.0 --replicas=2`, 'sleep 3', 'kubectl expose deployment web --port=80 --target-port=8080'], ask = (url, ns = 'default') => `kubectl -n ${ns} run t --rm -it --restart=Never --image=busybox:1.37 -- wget -qO- ${url}`;
  assert.match(await last(...up, ask('web')), /^hello 1\.0 from web-/);
  assert.match(await last(...up, 'kubectl create ns other', ask('http://web.default.svc.cluster.local', 'other')), /^hello 1\.0 from web-/);
  assert.match(await last(...up, 'kubectl create ns other', ask('http://web', 'other')), /bad address 'web'/);
  assert.match(await last(...up, 'kubectl label pod -l app=web app=x --overwrite', 'kubectl scale deployment web --replicas=0', 'kubectl describe service web'), /Endpoints: +\n/);
});

test('a manifest with a mistake is refused, in the words of the real one', async () => {
  const good = 'apiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: web\nspec:\n  selector:\n    matchLabels:\n      app: web\n  template:\n    metadata:\n      labels:\n        app: web\n    spec:\n      containers:\n      - name: a\n        image: nginx:1.29\n';
  const apply = async (from, to) => last(`cat > a.yaml <<'Y'\n${good.replace(from, to)}Y`, 'kubectl apply -f a.yaml');
  assert.equal(await apply('', ''), 'deployment.apps/web created');
  assert.match(await apply('  selector:', '  replica: 3\n  selector:'), /strict decoding error: unknown field "spec\.replica"$/);
  assert.match(await apply('        app: web\n    spec', '        app: wab\n    spec'), /`selector` does not match template `labels`$/);
  assert.match(await apply('apps/v1', 'v1'), /no matches for kind "Deployment" in version "v1"/);
  assert.match(await apply('name: a', 'name:a'), /yaml: line 16: mapping values are not allowed in this context$/);
});

test('several names, short options and too many names', async () => {
  const out = await type('kubectl create deployment web --image=nginx:1.29 -r 2', 'kubectl create deployment a b --image=nginx:1.29', 'kubectl get deployment nope web', 'kubectl events --for deploy/web');
  assert.equal(out[1], 'error: exactly one NAME is required, got 2\n');
  assert.match(out[2], /web +\d\/2 [\s\S]*Error from server \(NotFound\): deployments\.apps "nope" not found\n$/);
  assert.match(out[3], /ScalingReplicaSet +deployment\/web/);
});

const NOTE = `cat > note.yaml <<'Y'\napiVersion: v1\nkind: Pod\nmetadata:\n  name: note\n  labels:\n    app: note\n    env: dev\nspec:\n  containers:\n  - name: note\n    image: nginx:1.29\n    resources:\n      requests:\n        cpu: 0.5\n        memory: 0.5Gi\nY`;
test('selectors: in, notin, a key alone and !key, for every command that takes -l', async () => {
  const pods = ['kubectl run a --image=nginx:1.29 -l app=a,env=dev', 'kubectl run web --image=nginx:1.29 -l app=web,env=prod', 'kubectl run z --image=nginx:1.29 -l x=1', 'sleep 3'];
  const names = async text => (await last(...pods, `kubectl get pods -l '${text}' -o name`)).replace(/pod\//g, '').split('\n').join(' ');
  for (const [text, want] of [['app in (a,web)', 'a web'], ['env notin (dev)', 'web z'], ['env in (dev,prod),app=a', 'a'], ['env in (dev, prod), app!=a', 'web'], ['!app', 'z'], ['app', 'a web'], ['app,env!=dev', 'web'], ['x>0', 'z']]) assert.equal(await names(text), want, text);
  const out = await type(...pods, "kubectl label pods -l 'app in (a)' new=1", "kubectl logs -l 'app notin (web),app' --tail=1", "kubectl delete pods -l '!app'", "kubectl get pods -l 'app in a'", "kubectl get pods -l 'app in (b)'", "kubectl create pdb p --selector='app in (a,web)' --min-available=1", 'kubectl get pdb p -o jsonpath={.spec.selector}');
  assert.deepEqual(out.slice(4), ['pod/a labeled\n', 'start worker processes\n', 'pod "z" deleted from default namespace\n', "Error from server (BadRequest): unable to parse requirement: found 'a' expected: '('\n", 'No resources found in default namespace.\n', 'poddisruptionbudget.policy/p created\n', '{"matchExpressions":[{"key":"app","operator":"In","values":["a","web"]}]}']);
});

test('apply a second time: a pod is unchanged, or gets its new image and labels; the rest may not change, unless by force', async () => {
  const swap = (from, to) => `sed -i 's/${from}/${to}/' note.yaml`, apply = 'kubectl apply -f note.yaml';
  const out = await type(NOTE, swap('0.5Gi', '512Mi'), swap('cpu: 0.5', 'cpu: 500m'), apply, apply, 'sleep 4', apply, 'kubectl diff -f note.yaml', 'kubectl label pod note keep=me', swap('nginx:1.29', 'nginx:1.28'), swap('env: dev', 'tier: x'), 'kubectl diff -f note.yaml', apply, 'sleep 4', 'kubectl get pod note --show-labels --no-headers', apply, swap('500m', '600m'), apply, 'kubectl diff -f note.yaml', 'kubectl replace --force -f note.yaml', "kubectl get pod note -o jsonpath='{.spec.containers[0].resources.requests.cpu} {.status.qosClass}'", apply, swap('600m', '700m'), 'kubectl apply --force -f note.yaml');
  assert.deepEqual([3, 4, 6, 7].map(i => out[i]), ['pod/note created\n', 'pod/note unchanged\n', 'pod/note unchanged\n', '']);
  assert.match(out[11], /-  generation: 1\n\+  generation: 2\n[\s\S]*-    env: dev\n[\s\S]*\+    tier: x\n[\s\S]*-  - image: nginx:1\.29\n\+  - image: nginx:1\.28\n/);
  assert.equal(out[12], 'pod/note configured\n');
  assert.match(out[14], /^note +1\/1 +Running +1 \(\d+s ago\) +\S+ +app=note,keep=me,tier=x\n$/);
  assert.equal(out[15], 'pod/note unchanged\n');
  for (const i of [17, 18]) assert.match(out[i], /^The Pod "note" is invalid: spec: Forbidden: pod updates may not change fields/);
  assert.equal(out[19], 'pod "note" deleted from default namespace\npod/note replaced\n');
  assert.equal(out[20], '600m Burstable');
  assert.match(out[21], /^Warning: resource pods\/note is missing the kubectl\.kubernetes\.io\/last-applied-configuration annotation[^\n]*\npod\/note configured\n$/);
  assert.equal(out[23], 'pod/note configured\n');
});

test('quantities are kept in their usual form, and a pod that waits has its class', async () => {
  assert.deepEqual([0.5, '0.5', '1000m', '1024Mi', '1.5Gi', '0.1Gi', '1000Mi', '0.5Ki', '1000M', '1e3', '0', 'x', '64MiB'].map(canonical), ['500m', '500m', '1', '1Gi', '1536Mi', '107374182400m', '1000Mi', '512', '1G', '1e3', '0', null, null]);
  const get = "kubectl get pod note -o jsonpath='{.spec.containers[0].resources.requests} {.status.qosClass}'";
  assert.equal(await last(NOTE, 'kubectl apply -f note.yaml', get), '{"cpu":"500m","memory":"512Mi"} Burstable');
  // As with the real one: what stands in the file is not what is kept, so it is never "unchanged".
  assert.equal(await last(NOTE, 'kubectl apply -f note.yaml', 'kubectl apply -f note.yaml'), 'pod/note configured');
  assert.equal(await last(NOTE, "sed -i 's/0.5Gi/900Gi/' note.yaml", 'kubectl apply -f note.yaml', 'sleep 2', "kubectl get pod note -o jsonpath='{.status.phase} {.status.qosClass}'"), 'Pending Burstable');
});

test('labels and types are checked as the server does', async () => {
  const say = async (from, to) => last(NOTE, `sed -i 's/${from}/${to}/' note.yaml`, 'kubectl apply -f note.yaml'), type_ = (what, path, want) => new RegExp(`cannot be handled as a Pod: json: cannot unmarshal ${what} into Go struct field ${path} of type ${want}$`);
  assert.match(await say('app: note', 'app: 1'), type_('number', 'ObjectMeta\\.metadata\\.labels', 'string'));
  assert.match(await say('image: nginx:1.29', 'image: nginx:1.29\\n    ports: [{containerPort: "80"}]'), type_('string', 'ContainerPort\\.spec\\.containers\\.ports\\.containerPort', 'int32'));
  assert.match(await say('image: nginx:1.29', 'image: nginx:1.29\\n    args: [sleep, 5]'), type_('number', 'Container\\.spec\\.containers\\.args', 'string'));
  assert.match(await say('app: note', 'app: a b'), /^The Pod "note" is invalid: metadata\.labels: Invalid value: "a b": a valid label must be an empty string or consist of/);
  const out = await type(NOTE, 'kubectl apply -f note.yaml', 'kubectl label pod note "memo=hello world"', "kubectl label pod note 'a b=1'", 'kubectl get pod note --show-labels --no-headers');
  assert.match(out[2], /^error: invalid label value: "memo=hello world": a valid label must/);
  assert.match(out[3], /^The Pod "note" is invalid: metadata\.labels: Invalid value: "a b": name part must consist of/);
  assert.match(out[4], /app=note,env=dev\n$/);
});

test('set selector and serviceaccount, set env --list, and set --dry-run', async () => {
  const env = `'{"spec":{"template":{"spec":{"containers":[{"name":"hello","env":[{"name":"A","value":"x"},{"name":"PHONE","valueFrom":{"configMapKeyRef":{"name":"guide","key":"PHONE"}}},{"name":"P","valueFrom":{"secretKeyRef":{"name":"s","key":"p"}}},{"name":"N","valueFrom":{"fieldRef":{"fieldPath":"metadata.name"}}}]}]}}}}'`;
  const out = await type(`kubectl create deployment web --image=${HELLO}:1.0`, 'kubectl expose deployment web --port=80 --target-port=8080', 'kubectl set selector service web app=web-green', "kubectl get svc web -o jsonpath='{.spec.selector}'", 'kubectl create sa board', 'kubectl set serviceaccount deployment/web board', "kubectl get deploy web -o jsonpath='{.spec.template.spec.serviceAccountName}'", `kubectl patch deployment web -p ${env}`, 'kubectl set env deployment/web --list', `kubectl set image deployment/web hello=${HELLO}:2.0 --dry-run=client`, "kubectl get deploy web -o jsonpath='{.spec.template.spec.containers[0].image}'", 'kubectl set selector deployment web a=b');
  assert.equal(out[2], 'service/web selector updated\n'); assert.equal(out[3], '{"app":"web-green"}');
  assert.equal(out[5], 'deployment.apps/web serviceaccount updated\n'); assert.equal(out[6], 'board');
  assert.match(out[8], /container hello\nA=x\n# PHONE from configmap guide, key PHONE\n# P from secret s, key p\n# N from field path metadata\.name\n$/);
  assert.equal(out[9], 'deployment.apps/web image updated (dry run)\n'); assert.equal(out[10], `${HELLO}:1.0`);
  assert.equal(out[11], 'error: setting a selector is only supported for Services\n');
});

test('run --overrides lies over what run makes; what is no JSON is refused', async () => {
  const run = (over, more = '') => `kubectl run d --image=nginx:1.29 --overrides='${over}' ${more}`;
  assert.equal(await last(run('{"spec":{"nodeSelector":{"disk":"ssd"}}}'), 'sleep 1', "kubectl get pod d -o jsonpath='{.spec.nodeSelector.disk} {.spec.containers[0].image} {.status.phase}'"), 'ssd nginx:1.29 Pending');
  assert.match(await last(run('{"spec":{"containers":[{"name":"d"}]}}')), /spec\.containers\[0\]\.image: Required value/);
  assert.equal(await last(run('{"spec":{"containers":[{"name":"d","workingDir":"/tmp"}]}}', '--override-type=strategic'), "kubectl get pod d -o jsonpath='{.spec.containers[0].image} {.spec.containers[0].workingDir}'"), 'nginx:1.29 /tmp');
  assert.equal(await last(run('{')), 'error: Invalid JSON Patch');
});

test('text of several lines in a list is written with |, and can be edited', async () => {
  for (const text of ['one\ntwo\n', 'one\ntwo', '  one\ntwo\n', 'one\n\n', '\none\n', 'a \nb\n']) assert.deepEqual(readYaml(writeYaml({ a: [text, { b: text }], c: text })), [{ a: [text, { b: text }], c: text }], JSON.stringify(text));
  const out = await type("kubectl create deployment web --image=busybox:1.37 -- sh -c 'echo one\nsleep 1000\n'", "kubectl get deploy web -o yaml | sed -n '/- -c/,+3p'", { run: 'kubectl edit deployment web', type: ['/replicas: 1<Enter>A<Backspace>2<Esc>:wq<Enter>'] }, "kubectl get deploy web -o jsonpath='{.spec.replicas} {.spec.template.spec.containers[0].command[2]}'");
  assert.equal(out[1], '        - -c\n        - |\n          echo one\n          sleep 1000\n');
  assert.equal(out[2], 'deployment.apps/web edited\n'); assert.equal(out[3], '2 echo one\nsleep 1000\n');
});

test('get --raw: what a group holds, lists, single objects', async () => {
  const out = await type('kubectl run a --image=nginx:1.29', 'kubectl run b --image=nginx:1.29', 'kubectl get --raw /apis/apps/v1', "kubectl get --raw '/api/v1/namespaces/default/pods?labelSelector=run%3Da'", 'kubectl get --raw /api/v1/namespaces/default/pods/b', 'kubectl get --raw /apis/none/v1', 'kubectl get --raw /metrics');
  const [group, list, one] = out.slice(2, 5).map(text => JSON.parse(text));
  assert.deepEqual([group.kind, group.groupVersion, group.resources.find(r => r.name === 'deployments').shortNames], ['APIResourceList', 'apps/v1', ['deploy']]);
  assert.deepEqual([list.kind, list.items.map(p => p.metadata.name), list.items[0].kind], ['PodList', ['a'], undefined]);
  assert.deepEqual([one.kind, one.metadata.name], ['Pod', 'b']);
  assert.match(out[5], /NotFound/); assert.match(out[6], /練習用の環境では見られません/);
});

test('diff: the generation counts up, the revision stays; a Secret is masked', async () => {
  const web = `kubectl create deployment web --image=${HELLO}:1.0 --dry-run=client -o yaml > web.yaml`;
  const text = await last(web, 'kubectl apply -f web.yaml', "sed -i 's/hello:1.0/hello:2.0/' web.yaml", 'kubectl diff -f web.yaml');
  assert.match(text, /\n-  generation: 1\n\+  generation: 2\n/); assert.doesNotMatch(text, /[-+] +deployment\.kubernetes\.io\/revision/);
  const secret = pass => `kubectl create secret generic s --from-literal=p=${pass} --dry-run=client -o yaml > s.yaml`;
  assert.match(await last(secret('one'), 'kubectl apply -f s.yaml', secret('two'), 'kubectl diff -f s.yaml'), /-  p: '\*\*\* \(before\)'\n\+  p: '\*\*\* \(after\)'/);
});

const TRIO = `cat > d.yaml <<'Y'\napiVersion: apps/v1\nkind: Deployment\nmetadata: {name: web}\nspec:\n  replicas: 3\n  selector: {matchLabels: {app: web}}\n  template:\n    metadata: {labels: {app: web}}\n    spec:\n      initContainers:\n      - {name: wait, image: 'busybox:1.37', command: [sh, -c, 'echo ready']}\n      containers:\n      - {name: app, image: '${HELLO}:1.0', env: [{name: A, valueFrom: {configMapKeyRef: {name: x, key: y, optional: true}}}]}\n      - {name: side, image: 'busybox:1.37', command: [sh, -c, 'while true; do echo tick; sleep 5; done']}\nY`;
test('logs: of one pod among several, of every container, with names and times, and only the latest', async () => {
  const out = await type(TRIO, 'kubectl apply -f d.yaml', 'sleep 20', 'kubectl logs deploy/web', 'kubectl logs deploy/web --all-containers --prefix', 'kubectl logs deploy/web -c side --since=8s', 'kubectl logs deploy/web -c side --timestamps --tail=1', 'kubectl logs -l app=web --all-containers --prefix --tail=1', 'kubectl logs deploy/web --since=10', 'kubectl logs deploy/web -c side --all-containers', 'kubectl logs -f -l app=web --all-containers', 'kubectl logs deploy/web --all-pods -c wait');
  assert.match(out[3], /^Found 3 pods, using pod\/(web-\S+)\nDefaulted container "app" out of: app, side, wait \(init\)\nhello 1\.0 listening/);
  assert.match(out[4], /^Found.*\n\[pod\/web-\S+\/wait\] ready\n\[pod\/web-\S+\/app\] hello.*\n(\[pod\/web-\S+\/side\] tick\n)+$/);
  assert.match(out[5], /^Found.*\n(tick\n){1,2}$/);
  assert.match(out[6], /\n\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{9}\+09:00 tick\n$/);
  assert.equal(out[7].match(/\/side\] tick$/gm).length, 3);
  assert.match(out[8], /invalid argument "10" for "--since" flag: time: missing unit in duration "10"/);
  assert.match(out[9], /--all-containers=true should not be specified with container name side/);
  assert.match(out[10], /attempting to follow 9 log streams, but maximum allowed concurrency is 5/);
  assert.equal(out[11].match(/^\[pod\/web-\S+\/wait\] ready$/gm).length, 3);
});
test('delete: by a field, with a name that is not there, and only tried', async () => {
  const RUN = ['kubectl run bad --image=busybox:1.37 --restart=Never -- sh -c "exit 1"', 'kubectl run good --image=nginx:1.29', 'sleep 5'];
  const out = await type(...RUN, 'kubectl delete pods --field-selector status.phase=Failed', 'kubectl get pods -o name', 'kubectl delete pod nope good --dry-run=client', 'kubectl delete pod nope good -o name', 'kubectl get pods', 'kubectl delete pod nope --ignore-not-found', 'kubectl delete pods', 'kubectl delete pods --all -l a=b');
  assert.equal(out[3], 'pod "bad" deleted from default namespace\n'); assert.equal(out[4], 'pod/good\n');
  assert.equal(out[5], 'pod "good" deleted from default namespace (dry run)\nError from server (NotFound): pods "nope" not found\n');
  assert.equal(out[6], 'pod/good\nError from server (NotFound): pods "nope" not found\n'); assert.match(out[7], /^No resources found/);
  assert.equal(out[8], 'No resources found\n'); assert.match(out[9], /no name was specified/); assert.match(out[10], /cannot set --all and --selector at the same time/);
});
test('jsonpath and custom-columns: wherever a field stands, parts of lists, and Go\'s words for them', async () => {
  const out = await type(TRIO, 'kubectl apply -f d.yaml', "kubectl get deploy web -o jsonpath='{..image}'", "kubectl get deploy web -o jsonpath='{.spec.template.spec.containers[?(@.name!=\"app\")].name} {.spec.template.spec.containers[0:1].name} {.spec.template.spec.containers[-1:].name}'", 'kubectl get node cp01 -o custom-columns=A:.status.addresses[*].type,B:.spec.taints,C:.spec.nope --no-headers', "kubectl get deploy web -o jsonpath='{.spec[}'");
  assert.equal(out[2], `${HELLO}:1.0 busybox:1.37 busybox:1.37`); assert.equal(out[3], 'side app side');
  assert.match(out[4], /^InternalIP,Hostname +\[map\[effect:NoSchedule key:node-role\.kubernetes\.io\/control-plane\]\] +<none>\n$/);
  assert.match(out[5], /練習用の環境では使えない/);
});
test('rollouts: what does not go together is refused, and an undo that is only tried changes nothing', async () => {
  const how = text => `kubectl patch deploy web -p '{"spec":{"strategy":${text}}}'`;
  const out = await type('kubectl create deploy web --image=nginx:1.28', how('{"rollingUpdate":{"maxSurge":0,"maxUnavailable":0}}'), how('{"type":"Recreate"}'), how('{"rollingUpdate":{"maxSurge":"x"}}'), how('{"type":"Recreate","rollingUpdate":null}'), 'kubectl set image deploy/web nginx=nginx:1.29', 'kubectl rollout undo deploy/web --dry-run=client', 'kubectl rollout undo deploy/web --dry-run=server', "kubectl get deploy web -o jsonpath='{..image}'", 'kubectl rollout restart deploy/web --dry-run=client', 'kubectl scale deploy web --replicas=4 --dry-run=client', "kubectl get deploy web -o jsonpath='{.spec.replicas}'", 'kubectl cordon node01 --dry-run=client');
  assert.match(out[1], /maxUnavailable: Invalid value: 0: may not be 0 when `maxSurge` is 0/); assert.match(out[2], /rollingUpdate: Forbidden: may not be specified when strategy `type` is 'Recreate'/); assert.match(out[3], /maxSurge: Invalid value: "x"/); assert.match(out[4], /patched/);
  assert.match(out[6], /^deployment\.apps\/web Pod Template:\n[\s\S]*nginx:1\.28[\s\S]*\(dry run\)\n$/); assert.equal(out[7], 'deployment.apps/web rolled back (server dry run)\n'); assert.equal(out[8], 'nginx:1.29');
  assert.match(out[9], /unknown flag: --dry-run/); assert.match(out[10], /scaled \(dry run\)/); assert.equal(out[11], '1'); assert.match(out[12], /練習用の環境では使えません/);
});
test('an editor with words of its own, the last applied file, and JSON over several lines', async () => {
  const out = await type(TRIO, 'kubectl apply -f d.yaml', `KUBE_EDITOR="sed -i 's/replicas: 3/replicas: 2/'" kubectl edit deploy web`, 'KUBE_EDITOR="sed -i s/replicas:.*/replicas:\\ 1/" kubectl edit deploy web', "kubectl get deploy web -o jsonpath='{.spec.replicas}'", 'KUBE_EDITOR=true kubectl edit deploy web',
    `KUBE_EDITOR="sed -i 's/replicas: 3/replicas: 5/'" kubectl apply edit-last-applied deploy/web`, 'kubectl apply view-last-applied deploy/web | grep replicas', "kubectl get deploy web -o jsonpath='{.spec.replicas}'", 'kubectl apply nonsense', `kubectl patch deploy web -p '{"spec":\n{"replicas": 4,\n "paused": false}}'`, 'kubectl get deploy web -o json > w.json; kubectl replace -f w.json', 'kubectl describe deploy web | grep optional -i', 'kubectl explain cronjob.spec.concurrencyPolicy', 'kubectl version -o json | tr -d ,');
  assert.match(out[2], /edited/); assert.match(out[3], /edited/); assert.equal(out[4], '1'); assert.equal(out[5], 'Edit cancelled, no changes made.\n');
  assert.match(out[6], /edited/); assert.match(out[7], /5/); assert.equal(out[8], '1'); assert.match(out[9], /Unexpected args: \[nonsense\]/); assert.match(out[10], /patched/); assert.match(out[11], /replaced/);
  assert.match(out[12], /Optional.*true/); assert.match(out[13], /FIELD: concurrencyPolicy <string>\nENUM:\n {4}Allow\n {4}Forbid\n {4}Replace\n\nDESCRIPTION/); assert.match(out[14], /"emulationMajor": "1"\n.*"emulationMinor": "37"/);
});
test('a pod that runs gets another share without a new start; leases and API services are there to be seen', async () => {
  const pod = `kubectl apply -f - <<'Y'\napiVersion: v1\nkind: Pod\nmetadata: {name: p}\nspec: {containers: [{name: p, image: 'nginx:1.29', resources: {requests: {cpu: 100m, memory: 400m}}}]}\nY`, size = text => `kubectl patch pod p --subresource=resize -p '{"spec":{"containers":[{"name":"p",${text}}]}}'`;
  const out = await type(pod, 'sleep 3', size('"resources":{"requests":{"cpu":"250m"}}'), "kubectl get pod p -o jsonpath='{..requests.cpu} {..restartCount}'", size('"image":"nginx:1.28"'), size('"resources":{"requests":{"cpu":"64"}}'), 'kubectl get apiservices v1beta1.metrics.k8s.io v1.apps --no-headers', 'kubectl get lease -n kube-system', 'kubectl delete lease node01 -n kube-node-lease');
  assert.match(out[0], /^Warning: spec\.containers\[0\]\.resources\.requests\[memory\]: fractional byte value "400m" is invalid, must be an integer\npod\/p created/);
  assert.match(out[2], /patched/); assert.equal(out[3], '250m 0'); assert.match(out[4], /only cpu and memory resources are mutable/); assert.match(out[5], /練習用の環境では使えません/);
  assert.match(out[6], /^v1beta1\.metrics\.k8s\.io +kube-system\/metrics-server +True +12d\nv1\.apps +Local +True/); assert.match(out[7], /^kube-scheduler +cp01_/m); assert.match(out[8], /練習用の環境では使えません/);
});

test('replace puts the file in the place of the object, notes and labels too; what apply keeps is written on two lines', async () => {
  const file = `cat > a.yaml <<'Y'\napiVersion: apps/v1\nkind: Deployment\nmetadata:\n  name: web\n  labels: {a: b}\nspec:\n  replicas: 2\n  selector:\n    matchLabels: {app: web}\n  template:\n    metadata:\n      labels: {app: web}\n    spec:\n      containers:\n      - name: web\n        image: nginx:1.29\nY`, notes = "kubectl get deploy web -o jsonpath='{.metadata.annotations}'";
  const out = await type(file, 'kubectl apply -f a.yaml', 'kubectl get deploy web -o yaml | sed -n "/last-applied/,+1p"', 'kubectl apply -f a.yaml', 'kubectl annotate deploy web x=y', `kubectl patch deploy web -p '{"metadata":{"annotations":{"x":null}}}'`, notes, "KUBE_EDITOR='sed -i s/replicas:.*/replicas:\\ 3/' kubectl edit deploy web", 'kubectl apply view-last-applied deploy/web', "sed -i '/labels: {a: b}/d' a.yaml; kubectl replace -f a.yaml", notes, "kubectl get deploy web -o jsonpath='{.metadata.labels}{.spec.replicas}'", 'kubectl apply view-last-applied deploy/web', 'kubectl apply -f a.yaml', 'kubectl replace --save-config -f a.yaml', notes);
  assert.match(out[2], /last-applied-configuration: \|\n {6}\{"apiVersion":"apps\/v1","kind":"Deployment","metadata":\{"annotations":\{\},"labels":/); assert.match(out[3], /unchanged/); assert.doesNotMatch(out[6], /"x"/); assert.match(out[6], /last-applied/);
  assert.match(out[8], /replicas: 2/); assert.equal(out[10], '{"deployment.kubernetes.io/revision":"1"}'); assert.equal(out[11], '2'); assert.match(out[12], /no last-applied-configuration annotation found/); assert.match(out[13], /missing the kubectl[^]*configured/); assert.match(out[15], /last-applied/);
});

test('the events of the scheduler have an eventTime and no lastTimestamp', async () => {
  const out = await type('kubectl run a --image=nginx:1.29', 'sleep 5', 'kubectl get events --sort-by=.lastTimestamp --no-headers', `kubectl get events -o jsonpath='{range .items[?(@.reason=="Scheduled")]}{.lastTimestamp}|{.eventTime}{end}'`);
  assert.match(out[2], /^\S+ +Normal +Scheduled/); assert.match(out[3], /^\|2027-01-18T\d\d:\d\d:\d\d\.\d{6}Z$/);
});

test('times with a part of an hour or a minute', async () => {
  const out = await type("kubectl create token default --duration=0.5h | cut -d. -f2", 'kubectl create token default --duration=1h30', 'kubectl run a --image=nginx:1.29', 'kubectl wait pod/a --for=condition=Ready --timeout=0.25m', 'kubectl wait pod/a --for=condition=Ready --timeout=abc');
  const { iat, exp } = JSON.parse(atob(out[0].trim().replace(/-/g, '+').replace(/_/g, '/'))); assert.equal(exp - iat, 1800);
  assert.match(out[1], /invalid duration "1h30"/); assert.match(out[3], /condition met/); assert.match(out[4], /invalid argument "abc" for "--timeout" flag/);
});
