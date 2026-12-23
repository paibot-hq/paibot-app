import assert from 'node:assert/strict';
import test from 'node:test';
import { clusterWorld, newWorld } from './lab.ts';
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
