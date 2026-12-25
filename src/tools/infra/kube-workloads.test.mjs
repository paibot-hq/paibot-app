import assert from 'node:assert/strict';
import test from 'node:test';
import { asRoot, clusterWorld } from './lab.ts';
import { openScript, runLines } from './shell/driver.ts';

// The kinds that run pods, probes, scheduling, autoscaling and bounds (./kube/workloads.ts, probes.ts, scheduling.ts, autoscale.ts). The expected behaviour is
// Kubernetes' documented one; no real cluster was compared.
const HELLO = 'registry.example.com/hello';
// Types lines on a new cluster; `files`: manifests that lie ready, by name.
const play = async (files, ...lines) => {
  const world = await clusterWorld();
  for (const [name, text] of Object.entries(files)) await asRoot(world, `cat > /home/student/${name}.yaml <<'EOF'\n${text}\nEOF`);
  const { sh, host } = await openScript(world);
  return (await runLines(sh, host, lines)).map(r => r.out);
};
const type = (...lines) => play({}, ...lines);
const last = async (...lines) => (await type(...lines)).at(-1).trim();
const pod = (name, spec, meta = '') => `apiVersion: v1\nkind: Pod\nmetadata: {name: ${name}${meta && `, ${meta}`}}\nspec: ${spec}`;
const one = (rest = '', image = `${HELLO}:1.0`) => `{name: a, image: '${image}'${rest && `, ${rest}`}}`;
const deploy = (name, box, more = '', pods = '') => `apiVersion: apps/v1\nkind: Deployment\nmetadata: {name: ${name}}\nspec:\n  selector: {matchLabels: {app: ${name}}}\n${more ? `  ${more}\n` : ''}  template: {metadata: {labels: {app: ${name}}}, spec: {containers: [${box}]${pods && `, ${pods}`}}}`;
const STATUS = "kubectl get pods --no-headers | awk '{print $1, $2, $3}'";

test('a job runs to its end, tries again, and gives up', async () => {
  const job = (name, spec, box, policy = 'Never') => `apiVersion: batch/v1\nkind: Job\nmetadata: {name: ${name}}\nspec: {${spec}${spec && ', '}template: {spec: {restartPolicy: ${policy}, containers: [${box}]}}}`;
  const sh = (line) => one(`command: [sh, -c, '${line}']`, 'busybox:1.37');
  const out = await play({ ok: job('ok', 'completions: 5, parallelism: 2', sh('echo done; sleep 2')), bad: job('bad', 'backoffLimit: 2', sh('exit 1')), slow: job('slow', 'activeDeadlineSeconds: 5', sh('sleep 100')), index: job('index', 'completions: 3, parallelism: 3, completionMode: Indexed', sh('echo I am $JOB_COMPLETION_INDEX')), gone: job('gone', 'ttlSecondsAfterFinished: 10', sh('true')), again: job('again', 'backoffLimit: 3', sh('exit 1'), 'OnFailure') },
    'kubectl apply -f ok.yaml -f bad.yaml -f slow.yaml -f index.yaml -f gone.yaml -f again.yaml', 'sleep 3', 'kubectl get job ok gone', 'kubectl wait --for=condition=complete job/ok', 'kubectl get job ok --no-headers', "kubectl get pods -l job-name=index -o name | sed 's/-[^-]*$//'", 'kubectl logs -l batch.kubernetes.io/job-name=index', 'sleep 100', 'kubectl get jobs --no-headers | awk \'{print $1, $2, $3}\'', "kubectl get job bad slow again -o jsonpath='{.items[*].status.conditions[?(@.type==\"Failed\")].reason}'", 'kubectl get pods -l job-name=bad --no-headers | wc -l', 'kubectl describe job bad');
  assert.match(out[2], /^NAME +STATUS +COMPLETIONS +DURATION +AGE\nok +Running +[0-4]\/5 +3s +3s\n/);
  assert.equal(out[3], 'job.batch/ok condition met\n');
  assert.match(out[4], /^ok +Complete +5\/5 /);
  assert.deepEqual(out[5].trim().split('\n').sort(), ['pod/index-0', 'pod/index-1', 'pod/index-2']);
  assert.deepEqual(out[6].trim().split('\n').sort(), ['I am 0', 'I am 1', 'I am 2']);
  assert.equal(out[8], 'again Failed 0/1\nbad Failed 0/1\nindex Complete 3/3\nok Complete 5/5\nslow Failed 0/1\n');
  assert.equal(out[9].trim(), 'BackoffLimitExceeded DeadlineExceeded BackoffLimitExceeded'.split(' ').join(' '));
  assert.equal(out[10].trim(), '3');
  assert.match(out[11], /Warning +BackoffLimitExceeded .*Job has reached the specified backoff limit/);
  const [refused] = await play({ a: job('a', '', sh('true'), 'Always') }, 'kubectl apply -f a.yaml');
  assert.equal(refused, 'The Job "a" is invalid: spec.template.spec.restartPolicy: Required value: valid values: "OnFailure", "Never"\n');
});

test('kubectl create job and cronjob; a cron job makes jobs, keeps some, and can be held', async () => {
  const out = await type("kubectl create cronjob hi --image=busybox:1.37 --schedule='*/2 * * * *' -- echo hi", 'sleep 130', 'kubectl get cj hi', 'kubectl create job now --from=cronjob/hi', 'sleep 5', "kubectl get job now -o jsonpath='{.metadata.annotations}'", 'sleep 1000', 'kubectl get jobs --no-headers | grep -vc now', `kubectl patch cronjob hi -p '{"spec":{"suspend":true}}'`, 'kubectl get cj hi --no-headers', 'kubectl create cronjob x --image=busybox:1.37 --schedule="* * *"', 'kubectl create job x', 'kubectl create job x --from=cronjob/none', 'kubectl create cronjob x --image=busybox:1.37', 'kubectl delete cj hi', 'kubectl get jobs');
  assert.match(out[2], /NAME +SCHEDULE +TIMEZONE +SUSPEND +ACTIVE +LAST SCHEDULE +AGE\nhi +\*\/2 \* \* \* \* +<none> +False +0 +10s +2m10s/);
  assert.equal(out[3], 'job.batch/now created\n');
  assert.match(out[5], /"cronjob.kubernetes.io\/instantiate":"manual"/);
  assert.equal(out[7].trim(), '3');
  assert.match(out[9], /True/);
  assert.match(out[10], /spec\.schedule: Invalid value: "\* \* \*": expected exactly 5 fields, found 3: \[\* \* \*\]/);
  assert.equal(out[11], 'error: either --image or --from must be specified\n');
  assert.equal(out[12], 'Error from server (NotFound): cronjobs.batch "none" not found\n');
  assert.equal(out[13], 'error: required flag(s) "schedule" not set\n');
  assert.equal(out[15], 'No resources found in default namespace.\n');
  // The next one while the last still runs: beside it, not at all, or in its place.
  const slow = policy => `apiVersion: batch/v1\nkind: CronJob\nmetadata: {name: c}\nspec: {schedule: '* * * * *', concurrencyPolicy: ${policy}, jobTemplate: {spec: {template: {spec: {restartPolicy: Never, containers: [${one("command: [sleep, '150']", 'busybox:1.37')}]}}}}}`;
  const active = async policy => (await play({ c: slow(policy) }, 'kubectl apply -f c.yaml', 'sleep 125', "kubectl get cj c --no-headers | awk '{print $9}'", 'kubectl describe cj c')).slice(2);
  assert.equal((await active('Allow'))[0].trim(), '2');
  const forbid = await active('Forbid');
  assert.equal(forbid[0].trim(), '1'); assert.match(forbid[1], /JobAlreadyActive/);
  const replace = await active('Replace');
  assert.equal(replace[0].trim(), '1'); assert.match(replace[1], /SuccessfulDelete.*Deleted job c-/);
});

test('a daemon set stands on every node that lets it, and rolls', async () => {
  const set = (tolerations = '') => `apiVersion: apps/v1\nkind: DaemonSet\nmetadata: {name: agent}\nspec:\n  selector: {matchLabels: {app: agent}}\n  template: {metadata: {labels: {app: agent}}, spec: {containers: [${one()}]${tolerations}}}`;
  const all = ', tolerations: [{key: node-role.kubernetes.io/control-plane, operator: Exists, effect: NoSchedule}]', nodes = "kubectl get pods -l app=agent -o jsonpath='{.items[*].spec.nodeName}'";
  const out = await play({ a: set(), b: set(all) }, 'kubectl apply -f a.yaml', 'sleep 4', nodes, 'kubectl apply -f b.yaml', 'kubectl rollout status ds/agent', nodes, 'kubectl get ds', `kubectl set image ds/agent a=${HELLO}:2.0`, 'kubectl rollout status daemonset agent', 'kubectl rollout history ds/agent', 'kubectl rollout undo ds/agent', 'kubectl rollout status ds/agent', "kubectl get pods -o jsonpath='{.items[*].spec.containers[0].image}'", 'kubectl rollout pause ds/agent', 'kubectl delete ds agent; sleep 2', 'kubectl get pods');
  assert.deepEqual(out[2].split(' ').sort(), ['node01', 'node02']);
  assert.deepEqual(out[5].split(' ').sort(), ['cp01', 'node01', 'node02']);
  assert.match(out[6], /NAME +DESIRED +CURRENT +READY +UP-TO-DATE +AVAILABLE +NODE SELECTOR +AGE\nagent +3 +3 +3 +3 +3 +<none>/);
  assert.match(out[8], /Waiting for daemon set "agent" rollout to finish: \d out of 3 new pods have been updated\.\.\.\n[\s\S]*daemon set "agent" successfully rolled out\n$/);
  assert.match(out[9], /^daemonset\.apps\/agent \nREVISION +CHANGE-CAUSE\n1 .*\n2 .*\n3 /);
  assert.equal(out[12], Array(3).fill(`${HELLO}:1.0`).join(' '));
  assert.match(out[13], /pausing is not supported/);
  assert.equal(out[15], 'No resources found in default namespace.\n');
});

test('a stateful set goes up and down in order, keeps names, and updates from the last', async () => {
  const set = (more = '') => `apiVersion: apps/v1\nkind: StatefulSet\nmetadata: {name: web}\nspec:\n  serviceName: web\n  replicas: 3\n${more}  selector: {matchLabels: {app: web}}\n  template: {metadata: {labels: {app: web}}, spec: {containers: [${one()}]}}`;
  const svc = 'apiVersion: v1\nkind: Service\nmetadata: {name: web}\nspec: {clusterIP: None, selector: {app: web}, ports: [{port: 8080}]}', images = "kubectl get pods -o jsonpath='{range .items[*]}{.metadata.name}={.spec.containers[0].image}{\"\\n\"}{end}' | sed 's/=.*:/ /'";
  const out = await play({ a: `${svc}\n---\n${set()}`, p: set('  updateStrategy: {type: RollingUpdate, rollingUpdate: {partition: 2}}\n') }, 'kubectl apply -f a.yaml', 'sleep 1', STATUS, 'kubectl rollout status sts/web', STATUS, 'kubectl run t --rm -it --restart=Never --image=busybox:1.37 -- wget -qO- http://web-1.web:8080', 'kubectl delete pod web-1', 'sleep 4', STATUS, 'kubectl apply -f p.yaml', `kubectl set image sts/web a=${HELLO}:2.0`, 'kubectl rollout status sts/web', images, 'kubectl scale sts web --replicas=1', 'sleep 6', STATUS, 'kubectl get sts web', 'kubectl describe sts web');
  assert.match(out[2], /^web-0 0\/1 ContainerCreating\n$/);
  assert.match(out[3], /Waiting for 3 pods to be ready\.\.\.\n[\s\S]*statefulset rolling update complete 3 pods at revision web-\w+\.\.\.\n$/);
  assert.equal(out[4], 'web-0 1/1 Running\nweb-1 1/1 Running\nweb-2 1/1 Running\n');
  assert.match(out[5], /^hello 1\.0 from web-1\n/);
  assert.equal(out[8], out[4]);
  assert.match(out[11], /partitioned roll out complete: 1 new pods have been updated/);
  assert.equal(out[12], 'web-0 1.0\nweb-1 1.0\nweb-2 2.0\n');
  assert.equal(out[15], 'web-0 1/1 Running\n');
  assert.match(out[16], /^NAME +READY +AGE\nweb +1\/1 /);
  assert.match(out[17], /delete Pod web-2 in StatefulSet web successful[\s\S]*delete Pod web-1 in StatefulSet web successful/);
  const [, refused] = await play({ a: set(), b: set().replace('serviceName: web', 'serviceName: other') }, 'kubectl apply -f a.yaml', 'kubectl apply -f b.yaml');
  assert.match(refused, /updates to statefulset spec for fields other than 'replicas'/);
});

test('readiness keeps visitors away, liveness starts anew, startup gives time', async () => {
  const web = (path, more = '') => one(`readinessProbe: {httpGet: {path: ${path}, port: 8080}, periodSeconds: 5}${more}`);
  const ready = await play({ a: deploy('web', web('/readyz')) }, 'kubectl apply -f a.yaml', 'sleep 4', 'kubectl expose deployment web --port=80 --target-port=8080', "kubectl set image deployment web a=registry.example.com/hello:2.1", 'sleep 20', STATUS, 'kubectl rollout status deployment web --timeout=5s', 'kubectl get events', 'kubectl rollout undo deployment web', 'sleep 3', 'kubectl get pods --no-headers | wc -l');
  assert.match(ready[5], /1\/1 Running[\s\S]*0\/1 Running|0\/1 Running[\s\S]*1\/1 Running/);
  assert.match(ready[6], /1 old replicas are pending termination\.\.\.\nerror: timed out waiting for the condition/);
  assert.match(ready[7], /Readiness probe failed: HTTP probe failed with statuscode: 503/);
  assert.equal(ready[10].trim(), '1');
  const wrong = await play({ a: pod('a', `{containers: [${web('/ready')}]}`), n: pod('n', `{containers: [${one('livenessProbe: {tcpSocket: {port: 81}, periodSeconds: 3}', 'nginx:1.29')}]}`) }, 'kubectl apply -f a.yaml -f n.yaml', 'sleep 25', STATUS, 'kubectl describe pod a', 'kubectl describe pod n');
  assert.match(wrong[2], /^a 0\/1 Running\nn [01]\/1 (Running|CrashLoopBackOff|Completed)\n$/);
  assert.match(wrong[3], /Readiness: +http-get http:\/\/:8080\/ready delay=0s timeout=1s period=5s #success=1 #failure=3[\s\S]*statuscode: 404/);
  assert.match(wrong[4], /Restart Count: +[1-9][\s\S]*Liveness probe failed: dial tcp 10\.244\.\d\.\d+:81: connect: connection refused[\s\S]*Container a failed liveness probe, will be restarted/);
  // Ill after 20 seconds, and well again after a start.
  const live = await play({ a: pod('a', `{containers: [${one('livenessProbe: {httpGet: {path: /healthz, port: 8080}, periodSeconds: 5, failureThreshold: 1}', `${HELLO}:3.1`)}]}`) }, 'kubectl apply -f a.yaml', 'sleep 15', "kubectl get pod a -o jsonpath='{.status.containerStatuses[0].restartCount}'", 'sleep 20', "kubectl get pod a -o jsonpath='{.status.containerStatuses[0].restartCount}'", STATUS);
  assert.deepEqual([live[2], live[4], live[5]], ['0', '1', 'a 1/1 Running\n']);
  // Slow to listen: a liveness probe alone ends it again and again; a startup probe lets it get there.
  const slow = async extra => (await play({ a: pod('a', `{containers: [${one(`env: [{name: START_DELAY, value: '25'}], livenessProbe: {httpGet: {path: /healthz, port: 8080}, periodSeconds: 5, failureThreshold: 2}${extra}`)}]}`) }, 'kubectl apply -f a.yaml', 'sleep 60', "kubectl get pod a -o jsonpath='{.status.containerStatuses[0].restartCount}'"))[2];
  assert.notEqual(await slow(''), '0');
  assert.equal(await slow(', startupProbe: {httpGet: {path: /healthz, port: 8080}, periodSeconds: 5, failureThreshold: 10}'), '0');
  // The one of the official guide: a file that goes away.
  const file = await play({ a: pod('a', `{terminationGracePeriodSeconds: 3, containers: [${one("args: [/bin/sh, -c, 'touch /tmp/healthy; sleep 30; rm -f /tmp/healthy; sleep 600'], livenessProbe: {exec: {command: [cat, /tmp/healthy]}, initialDelaySeconds: 5, periodSeconds: 5}", 'busybox:1.37')}]}`) }, 'kubectl apply -f a.yaml', 'sleep 30', 'kubectl get pod a --no-headers', 'sleep 20', 'kubectl describe pod a');
  assert.match(file[2], /1\/1 +Running +0/);
  assert.match(file[4], /Last State: +Terminated\n +Reason: +Error\n +Exit Code: +137[\s\S]*Liveness probe failed: cat: can't open '\/tmp\/healthy': No such file or directory/);
  const [bad] = await play({ a: pod('a', `{containers: [${one('livenessProbe: {periodSeconds: 5, httpget: {port: 80}}')}]}`) }, 'kubectl apply -f a.yaml');
  assert.match(bad, /unknown field "spec\.containers\[0\]\.livenessProbe\.httpget"/);
  assert.match((await play({ a: pod('a', `{containers: [${one('livenessProbe: {periodSeconds: 5}')}]}`) }, 'kubectl apply -f a.yaml'))[0], /livenessProbe: Required value: must specify a handler type/);
});

test('init containers go one after the other, a sidecar goes on beside', async () => {
  const wait = (name, line, more = '') => `{name: ${name}, image: 'busybox:1.37', command: [sh, -c, '${line}']${more}}`;
  const out = await play({ a: pod('a', `{initContainers: [${wait('first', 'echo one; sleep 3')}, ${wait('db', 'until nslookup db; do echo waiting; sleep 2; done')}], containers: [${one()}]}`), bad: pod('bad', `{initContainers: [${wait('x', 'echo broken; exit 1')}], containers: [${one()}]}`), never: pod('never', `{restartPolicy: Never, initContainers: [${wait('x', 'exit 1')}], containers: [${one()}]}`) },
    'kubectl apply -f a.yaml -f bad.yaml -f never.yaml', 'sleep 3', STATUS, 'sleep 7', STATUS, 'kubectl logs bad -c x', 'kubectl logs a', 'kubectl create service clusterip db --tcp=5432', 'sleep 5', 'kubectl get pod a --no-headers', 'kubectl describe pod a');
  assert.match(out[2], /^a 0\/1 Init:0\/2\nbad 0\/1 Init:(0\/1|Error|CrashLoopBackOff)\nnever 0\/1 Init:Error\n$/);
  assert.match(out[4], /^a 0\/1 Init:1\/2\nbad 0\/1 Init:CrashLoopBackOff\nnever 0\/1 Init:Error\n$/);
  assert.equal(out[5], 'broken\n');
  assert.match(out[6], /container "a" in pod "a" is waiting to start: PodInitializing/);
  assert.match(out[9], /^a +1\/1 +Running/);
  assert.match(out[10], /Init Containers:\n  first:[\s\S]*Reason: +Completed\n +Exit Code: +0[\s\S]*Containers:\n  a:/);
  const side = `apiVersion: batch/v1\nkind: Job\nmetadata: {name: j}\nspec: {template: {spec: {restartPolicy: Never, initContainers: [${wait('log', 'while true; do sleep 1; done', ', restartPolicy: Always')}], containers: [${wait('main', 'sleep 5')}]}}}`;
  const job = await play({ j: side }, 'kubectl apply -f j.yaml', 'sleep 5', STATUS, 'sleep 10', 'kubectl get job j --no-headers', STATUS);
  assert.match(job[2], /^j-\w+ 2\/2 Running\n$/);
  assert.match(job[4], /^j +Complete +1\/1/);
  assert.match(job[5], /^j-\w+ 0\/2 Completed\n$/);
});

test('memory over the limit is killed; the class of service follows from requests and limits', async () => {
  const hog = (use, limit) => one(`env: [{name: MEMORY, value: ${use}}], resources: {limits: {memory: ${limit}}}`, 'registry.example.com/hog:1.0');
  const out = await play({ a: pod('a', `{containers: [${hog('300Mi', '200Mi')}]}`), b: pod('b', `{containers: [${hog('150Mi', '200Mi')}]}`), g: pod('g', `{containers: [${one('resources: {limits: {cpu: 100m, memory: 100Mi}}')}]}`) }, 'kubectl apply -f a.yaml -f b.yaml -f g.yaml', 'sleep 12', STATUS, 'kubectl describe pod a', "kubectl get pods -o jsonpath='{.items[*].status.qosClass}'", "kubectl get pod g -o jsonpath='{.spec.containers[0].resources.requests}'", 'sleep 10', 'kubectl top pod b --no-headers');
  assert.match(out[2], /^a 0\/1 (OOMKilled|CrashLoopBackOff)\nb 1\/1 Running\n/);
  assert.match(out[3], /Reason: +OOMKilled\n +Exit Code: +137/);
  assert.equal(out[4], 'Burstable Burstable Guaranteed');
  assert.deepEqual(JSON.parse(out[5]), { cpu: '100m', memory: '100Mi' });
  assert.match(out[7], /^b +1m +150Mi/);
});

test('where a pod may stand: labels, affinity, spreading, taints, a node by name', async () => {
  const box = one(), near = (kind, body) => `affinity: {${kind}: {requiredDuringSchedulingIgnoredDuringExecution: ${body}}}`, node = 'kubectl get pods -o wide --no-headers | awk \'{print $1, $3, $7}\'';
  const out = await play({ s: pod('s', `{nodeSelector: {disk: ssd}, containers: [${box}]}`), n: pod('n', `{${near('nodeAffinity', '{nodeSelectorTerms: [{matchExpressions: [{key: disk, operator: In, values: [hdd, ssd]}]}]}')}, containers: [${box}]}`), d: pod('d', `{nodeName: node01, containers: [${box}]}`), x: pod('x', `{nodeName: node09, containers: [${box}]}`), w: pod('w', `{affinity: {nodeAffinity: {preferredDuringSchedulingIgnoredDuringExecution: [{weight: 1, preference: {matchExpressions: [{key: disk, operator: Exists}]}}]}}, containers: [${box}]}`) },
    'kubectl apply -f s.yaml -f n.yaml -f d.yaml -f x.yaml', 'sleep 4', node, 'kubectl describe pod s', 'kubectl label node node02 disk=ssd', 'sleep 4', 'kubectl apply -f w.yaml', 'sleep 3', node);
  assert.equal(out[2], 'd Running node01\nn Pending <none>\ns Pending <none>\nx Pending node09\n');
  assert.match(out[3], /0\/3 nodes are available: 1 node\(s\) had untolerated taint\(s\), 2 node\(s\) didn't match Pod's node affinity\/selector\. preemption: 0\/3 nodes are available: 3 Preemption is not helpful for scheduling\./);
  assert.equal(out[8], 'd Running node01\nn Running node02\ns Running node02\nw Running node02\nx Pending node09\n');
  const apart = near('podAntiAffinity', '[{labelSelector: {matchLabels: {app: web}}, topologyKey: kubernetes.io/hostname}]'), spread = 'topologySpreadConstraints: [{maxSkew: 1, topologyKey: kubernetes.io/hostname, whenUnsatisfiable: DoNotSchedule, labelSelector: {matchLabels: {app: web}}}]';
  for (const [rule, why] of [[apart, "didn't match pod anti-affinity rules"], [spread, "didn't match pod topology spread constraints"]]) {
    const got = await play({ a: deploy('web', box, 'replicas: 3', rule) }, 'kubectl apply -f a.yaml', 'sleep 4', 'kubectl get deployment web --no-headers | awk \'{print $2}\'', 'kubectl get events');
    assert.equal(got[2].trim(), '2/3'); assert.ok(got[3].includes(why), got[3]);
  }
  const taint = await play({ t: pod('t', `{tolerations: [{key: team, operator: Equal, value: a, effect: NoSchedule}], containers: [${box}]}`), soft: pod('soft', `{tolerations: [{key: gone, operator: Exists, effect: NoExecute, tolerationSeconds: 20}], containers: [${box}], nodeName: node02}`) }, 'kubectl taint nodes node01 node02 team=a:NoSchedule', 'kubectl run p --image=nginx:1.29', 'kubectl apply -f t.yaml', 'sleep 3', node, 'kubectl taint node node01 team=b:NoSchedule', 'kubectl taint nodes node01 node02 team-', 'kubectl taint nodes node01 team-', 'kubectl taint nodes node01 team=a:Never', 'kubectl apply -f soft.yaml', 'sleep 3', 'kubectl taint nodes node02 gone:NoExecute', 'sleep 5', "kubectl get pod soft --no-headers | awk '{print $3}'", 'sleep 25', 'kubectl get pod soft');
  assert.equal(taint[0], 'node/node01 tainted\nnode/node02 tainted\n');
  assert.match(taint[4], /^p Pending <none>\nt Running node0[12]\n$/);
  assert.equal(taint[5], 'error: node node01 already has team taint(s) with same effect(s) and --overwrite is false\n');
  assert.equal(taint[6], 'node/node01 untainted\nnode/node02 untainted\n');
  assert.equal(taint[7], 'error: taint "team" not found\n');
  assert.equal(taint[8], 'error: invalid taint effect: Never, unsupported taint effect\n');
  assert.equal(taint[13].trim(), 'Running');
  assert.match(taint[15], /pods "soft" not found/);
});

test('a pod of higher priority takes the place of a lower one', async () => {
  const big = (name, extra = '') => pod(name, `{containers: [${one("resources: {requests: {cpu: '1500m'}}")}]${extra}}`);
  const out = await play({ a: big('a'), b: big('b'), c: big('c', ', priorityClassName: high'), d: big('d', ', priorityClassName: none') }, 'kubectl create priorityclass high --value=1000 --description=x', 'kubectl apply -f a.yaml -f b.yaml', 'sleep 4', 'kubectl apply -f c.yaml', 'sleep 5', STATUS, 'kubectl events | cat', 'kubectl apply -f d.yaml', 'kubectl get pc', "kubectl get pod c -o jsonpath='{.spec.priority} {.spec.preemptionPolicy}'");
  assert.equal(out[0], 'priorityclass.scheduling.k8s.io/high created\n');
  assert.match(out[5], /^[ab] 1\/1 Running\nc 1\/1 Running\n$/);
  assert.match(out[6], /Preempted by pod \S+ on node node0[12]/);
  assert.equal(out[7], 'Error from server (Forbidden): error when creating "d.yaml": pods "d" is forbidden: no PriorityClass with name none was found\n');
  assert.match(out[8], /NAME +VALUE +GLOBAL-DEFAULT +AGE +PREEMPTIONPOLICY\nhigh +1000 +false +\d+s +PreemptLowerPriority\nsystem-cluster-critical +2000000000 /);
  assert.equal(out[9], '1000 PreemptLowerPriority');
});

test('a node is cleared, within the budget', async () => {
  const out = await play({ a: deploy('web', one(), 'replicas: 4'), own: pod('own', `{nodeName: node01, volumes: [{name: v, emptyDir: {}}], containers: [${one('volumeMounts: [{name: v, mountPath: /v}]')}]}`) }, 'kubectl apply -f a.yaml -f own.yaml', 'kubectl create pdb web --selector=app=web --min-available=3', 'sleep 4', 'kubectl get pdb', 'kubectl drain node01', 'kubectl drain node01 --ignore-daemonsets --delete-emptydir-data --force', "kubectl get pods -o jsonpath='{.items[*].spec.nodeName}'", 'kubectl get nodes --no-headers | grep node01', 'kubectl uncordon node01', 'kubectl uncordon node01');
  assert.match(out[3], /NAME +MIN AVAILABLE +MAX UNAVAILABLE +ALLOWED DISRUPTIONS +AGE\nweb +3 +N\/A +1 /);
  assert.match(out[4], /^node\/node01 cordoned\nerror: unable to drain node "node01" due to error: \[cannot delete DaemonSet-managed Pods \(use --ignore-daemonsets to ignore\): [^\]]*cannot delete Pods with local storage \(use --delete-emptydir-data to override\): default\/own, cannot delete Pods that declare no controller \(use --force to override\): default\/own\], continuing command\.\.\.\nThere are pending nodes to be drained:\n node01\n/);
  assert.match(out[5], /^node\/node01 already cordoned\nWarning: [\s\S]*error when evicting pods\/"web-\S+" -n "default" \(will retry after 5s\): Cannot evict pod as it would violate the pod's disruption budget\.[\s\S]*node\/node01 drained\n$/);
  assert.deepEqual([...new Set(out[6].split(' '))], ['node02']);
  assert.match(out[7], /Ready,SchedulingDisabled/);
  assert.deepEqual(out.slice(8), ['node/node01 uncordoned\n', 'node/node01 already uncordoned\n']);
  const [, , stuck] = await play({ a: deploy('web', one(), 'replicas: 2') }, 'kubectl apply -f a.yaml', 'kubectl create pdb web --selector=app=web --max-unavailable=0; sleep 4', 'kubectl drain node01 node02 --ignore-daemonsets --timeout=12s');
  assert.match(stuck, /global timeout reached: 12s/);
});

test('the pods of a node that is lost are made anew elsewhere after five minutes', async () => {
  const world = await clusterWorld(), { sh, host } = await openScript(world), k = () => world.machine('pc01').parts.get('kube'), run = async (...lines) => (await runLines(sh, host, lines)).map(r => r.out);
  // The cluster moves when something looks at it.
  await run('kubectl create deployment web --image=nginx:1.29 --replicas=2', 'sleep 4', 'kubectl get pods');
  k().health.node01 = { silent: k().at };
  const [, nodes, pods] = await run('sleep 120', 'kubectl get nodes', STATUS), later = (await run('sleep 300', 'kubectl get pods -o wide --no-headers | awk \'{print $3, $7}\' | sort')).at(-1);
  assert.match(nodes, /node01 +NotReady/);
  assert.equal(pods.match(/Running/g)?.length, 2, pods);
  assert.equal(later, 'Running node02\nRunning node02\nTerminating node01\n');
  delete k().health.node01;
  assert.equal((await run('sleep 5', 'kubectl get pods --no-headers | wc -l')).at(-1).trim(), '2');
});

test('the autoscaler follows the load, up at once and down after five minutes', async () => {
  const up = [`kubectl create deployment web --image=${HELLO}:1.0`, 'kubectl set resources deployment web --requests=cpu=200m', 'kubectl expose deployment web --port=80 --target-port=8080', 'kubectl autoscale deployment web --min=1 --max=10 --cpu=50%'], replicas = "kubectl get deployment web -o jsonpath='{.spec.replicas}'";
  const out = await type(...up, 'sleep 40', 'kubectl get hpa', "kubectl run load --image=busybox:1.37 -- sh -c 'while sleep 0.01; do wget -q -O- http://web; done'", 'sleep 60', replicas, 'kubectl describe hpa web', 'kubectl delete pod load --now', 'sleep 120', replicas, 'sleep 300', replicas);
  assert.equal(out[3], 'horizontalpodautoscaler.autoscaling/web autoscaled\n');
  assert.match(out[5], /NAME +REFERENCE +TARGETS +MINPODS +MAXPODS +REPLICAS +AGE\nweb +Deployment\/web +cpu: 0%\/50% +1 +10 +1 /);
  assert.equal(out[8], '4');
  assert.match(out[9], /SuccessfulRescale .*New size: 4; reason: cpu resource utilization \(percentage of request\) above target/);
  assert.deepEqual([out[12], out[14]], ['4', '1']);
  const none = await type(up[0], 'kubectl autoscale deployment web --max=3 --cpu-percent=50', 'sleep 40', 'kubectl get hpa web --no-headers', 'kubectl describe hpa web', 'kubectl autoscale deployment web', 'kubectl autoscale deployment web --min=5 --max=3');
  assert.match(none[1], /^Flag --cpu-percent has been deprecated/);
  assert.match(none[3], /cpu: <unknown>\/50%/);
  assert.match(none[4], /missing request for cpu in container hello of Pod web-/);
  assert.match(none[5], /^error: --max=MAXPODS is required and must be at least 1/);
  assert.match(none[6], /^error: --max=MAXPODS must be larger or equal to --min=MINPODS, max: 3, min: 5/);
});

test('kubectl top, with and without a metrics-server', async () => {
  const hog = (name, cpu, memory) => pod(name, `{containers: [${one(`env: [{name: CPU, value: ${cpu}}, {name: MEMORY, value: ${memory}}]`, 'registry.example.com/hog:1.0')}, {name: b, image: 'nginx:1.29'}]}`);
  const world = await clusterWorld(), { sh, host } = await openScript(world), run = async (...lines) => (await runLines(sh, host, lines)).map(r => r.out);
  await asRoot(world, `cat > /home/student/a.yaml <<'EOF'\n${hog('a', '300m', '50Mi')}\n---\n${hog('b', '100m', '500Mi')}\nEOF`);
  const out = await run('kubectl apply -f a.yaml', 'sleep 3', 'kubectl top pod', 'sleep 20', 'kubectl top pods --sort-by=cpu', 'kubectl top pods --sort-by=memory --no-headers | head -1', 'kubectl top pod a --containers', 'kubectl top node', 'kubectl top pods --sort-by=name', 'kubectl top pods -n kube-system -l k8s-app=kube-dns');
  assert.equal(out[2], 'error: metrics not available yet\n');
  assert.match(out[4], /^NAME +CPU\(cores\) +MEMORY\(bytes\)\na +301m +56Mi\nb +101m +506Mi\n$/);
  assert.match(out[5], /^b /);
  assert.match(out[6], /^POD +NAME +CPU\(cores\) +MEMORY\(bytes\)\na +a +300m +50Mi\na +b +1m +6Mi\n$/);
  assert.match(out[7], /^NAME +CPU\(cores\) +CPU\(%\) +MEMORY\(bytes\) +MEMORY\(%\)\ncp01 /);
  assert.equal(out[8], 'error: --sort-by accepts only cpu or memory\n');
  assert.equal(out[9].trim().split('\n').length, 3);
  await asRoot(world, 'practice-cluster metrics-server off');
  assert.equal((await run('kubectl top nodes'))[0], 'error: Metrics API not available\n');
});

test('the bounds of a namespace: defaults, limits, quotas', async () => {
  const range = 'apiVersion: v1\nkind: LimitRange\nmetadata: {name: r}\nspec: {limits: [{type: Container, default: {memory: 512Mi}, defaultRequest: {memory: 256Mi}, max: {memory: 1Gi}, min: {memory: 100Mi}}]}', box = memory => pod('m', `{containers: [${one(`resources: {limits: {memory: ${memory}}, requests: {memory: ${memory}}}`)}]}`);
  const out = await play({ r: range, big: box('2Gi'), small: box('50Mi') }, 'kubectl apply -f r.yaml', 'kubectl run a --image=nginx:1.29', "kubectl get pod a -o jsonpath='{.spec.containers[0].resources}'", 'kubectl apply -f big.yaml', 'kubectl apply -f small.yaml', 'kubectl describe limitrange r');
  assert.deepEqual(JSON.parse(out[2]), { limits: { memory: '512Mi' }, requests: { memory: '256Mi' } });
  assert.match(out[3], /^Error from server \(Forbidden\): error when creating "big\.yaml": pods "m" is forbidden: \[?maximum memory usage per Container is 1Gi, but limit is 2Gi/);
  assert.match(out[4], /minimum memory usage per Container is 100Mi, but request is 50Mi/);
  assert.match(out[5], /Type +Resource +Min +Max +Default Request +Default Limit +Max Limit\/Request Ratio\n[ -]+\nContainer +memory +100Mi +1Gi +256Mi +512Mi +-/);
  const quota = await play({ d: deploy('web', one('resources: {requests: {cpu: 400m}}'), 'replicas: 4') }, 'kubectl create quota q --hard=requests.cpu=1,pods=3,count/deployments.apps=1', 'kubectl run a --image=nginx:1.29', 'kubectl apply -f d.yaml', 'sleep 4', "kubectl get deployment web --no-headers | awk '{print $2}'", 'kubectl get events', 'kubectl describe quota q', 'kubectl create deployment two --image=nginx:1.29', 'kubectl get quota q');
  assert.equal(quota[0], 'resourcequota/q created\n');
  assert.match(quota[1], /pods "a" is forbidden: failed quota: q: must specify requests\.cpu for: a\n$/);
  assert.equal(quota[4].trim(), '2/4');
  assert.match(quota[5], /Error creating: pods "web-\S+" is forbidden: exceeded quota: q, requested: requests\.cpu=400m, used: requests\.cpu=800m, limited: requests\.cpu=1/);
  assert.match(quota[6], /pods +2 +3\n +requests\.cpu +800m +1|requests\.cpu +800m +1/);
  assert.match(quota[7], /deployments\.apps "two" is forbidden: exceeded quota: q, requested: count\/deployments\.apps=1, used: count\/deployments\.apps=1, limited: count\/deployments\.apps=1/);
  assert.match(quota[8], /^NAME +REQUEST +LIMIT +AGE\nq +count\/deployments\.apps: 1\/1, pods: 2\/3, requests\.cpu: 800m\/1 /);
});

test('how a deployment rolls: its speed, its deadline, its past, a pause', async () => {
  const strategy = text => deploy('web', one(), `replicas: 4\n  ${text}`), pods = "kubectl get pods --no-headers | wc -l";
  const out = await play({ a: strategy('strategy: {type: Recreate}'), b: strategy('minReadySeconds: 10'), c: strategy('progressDeadlineSeconds: 20'), h: strategy('revisionHistoryLimit: 1') }, 'kubectl apply -f a.yaml', 'sleep 4', `kubectl set image deployment web a=${HELLO}:2.0`, 'sleep 0.5', "kubectl get pods --no-headers | awk '{print $3}' | sort -u", 'kubectl rollout status deployment web', 'kubectl delete deployment web', 'sleep 2',
    'kubectl apply -f b.yaml', 'sleep 5', "kubectl get deployment web --no-headers | awk '{print $2, $3, $4}'", 'sleep 10', "kubectl get deployment web --no-headers | awk '{print $2, $3, $4}'", 'kubectl delete deployment web', 'sleep 2',
    'kubectl apply -f c.yaml', 'sleep 4', `kubectl set image deployment web a=${HELLO}:9.9`, 'kubectl rollout status deployment web', "kubectl get deployment web -o jsonpath='{.status.conditions[?(@.type==\"Progressing\")].reason}'", 'kubectl delete deployment web', 'sleep 2',
    'kubectl apply -f h.yaml', 'sleep 4', `kubectl set image deployment web a=${HELLO}:2.0`, 'sleep 15', `kubectl set image deployment web a=${HELLO}:3.0`, 'sleep 15', 'kubectl get rs --no-headers | wc -l', 'kubectl rollout pause deployment web', `kubectl set image deployment web a=${HELLO}:1.0`, 'kubectl scale deployment web --replicas=5', 'sleep 4', pods, "kubectl get pods -o jsonpath='{.items[0].spec.containers[0].image}'", 'kubectl rollout undo deployment web', 'kubectl rollout resume deployment web', 'kubectl rollout status deployment web; sleep 2', "kubectl get pods -o jsonpath='{.items[0].spec.containers[0].image}'");
  assert.equal(out[4], 'Terminating\n');
  assert.match(out[5], /successfully rolled out\n$/);
  assert.equal(out[10], '4/4 4 0\n'); assert.equal(out[12], '4/4 4 4\n');
  assert.match(out[18], /error: deployment "web" exceeded its progress deadline\n$/);
  assert.equal(out[19], 'ProgressDeadlineExceeded');
  assert.equal(out[28].trim(), '2');
  assert.equal(out[33].trim(), '5'); assert.equal(out[34], `${HELLO}:3.0`);
  assert.match(out[35], /cannot rollback a paused deployment/);
  assert.equal(out[38], `${HELLO}:1.0`);
});

test('changing objects in place: patch, annotate, environment, resources', async () => {
  const out = await type(`kubectl create deployment web --image=${HELLO}:1.0`, `kubectl patch deployment web -p '{"spec":{"replicas":2,"template":{"spec":{"containers":[{"name":"hello","image":"${HELLO}:2.0"}]}}}}'`, `kubectl patch deployment web --type=json -p '[{"op":"replace","path":"/spec/replicas","value":3}]'`, `kubectl patch deployment web --type=merge -p '{"spec":{"minReadySeconds":5}}'`, "kubectl get deployment web -o jsonpath='{.spec.replicas} {.spec.template.spec.containers[0].image} {.spec.minReadySeconds}'", 'kubectl annotate deployment web owner=me', 'kubectl annotate deployment web owner=you', 'kubectl set env deployment/web MODE=test', 'kubectl set env deployment/web --list', 'kubectl set env deployment/web MODE-', 'kubectl set env deployment/web --list', "kubectl set resources deployment web --limits=cpu=200m,memory=64Mi", "kubectl get deployment web -o jsonpath='{.spec.template.spec.containers[0].resources.limits}'");
  assert.equal(out[4], `3 ${HELLO}:2.0 5`);
  assert.match(out[5], /annotated/); assert.match(out[6], /--overwrite is false/);
  assert.match(out[8], /MODE=test/); assert.doesNotMatch(out[10], /MODE/);
  assert.deepEqual(JSON.parse(out[12]), { cpu: '200m', memory: '64Mi' });
});

test('the annotations of a template are on its pods, and those of the lessons count', async () => {
  const files = { a: deploy('a', one()).replace(/template: \{metadata: \{/, "template: {metadata: {annotations: {practice.example.com/cpu: 300m, team: blue}, ") };
  const out = await play(files, 'kubectl apply -f a.yaml', 'sleep 60', "kubectl get pods -o jsonpath='{.items[0].metadata.annotations.team}'", 'kubectl top pods --no-headers');
  assert.equal(out[2], 'blue'); assert.match(out[3], /^a-\S+ +300m /);
});

test('two servers on one port in a pod: the later one falls', async () => {
  const two = (name, image) => `apiVersion: v1\nkind: Pod\nmetadata: {name: ${name}}\nspec: {containers: [{name: n, image: 'nginx:1.29'}, {name: h, image: '${image}'}]}`;
  const out = await play({ a: two('a', 'httpd:2.4'), b: two('b', 'nginx:1.28'), c: two('c', `${HELLO}:1.0`) }, 'kubectl apply -f a.yaml -f b.yaml -f c.yaml', 'sleep 12', 'kubectl get pods --no-headers', 'kubectl logs a -c h', 'kubectl logs b -c h -p');
  assert.match(out[2], /^a +1\/2 +CrashLoopBackOff[^\n]*\nb +1\/2 +(CrashLoopBackOff|Error)[^\n]*\nc +2\/2 +Running/);
  assert.match(out[3], /^\(98\)Address already in use: AH00072: make_sock: could not bind to address \[::\]:80\n/);
  assert.match(out[4], /\[emerg\] 1#1: bind\(\) to 0\.0\.0\.0:80 failed \(98: Address already in use\)\n/);
});

test('ps from beside a server shows its processes', async () => {
  const out = await type('kubectl run a --image=nginx:1.29', 'kubectl run b --image=httpd:2.4', 'sleep 4', 'kubectl debug -it a --image=busybox:1.37 --target=a -- ps', 'kubectl debug -it b --image=busybox:1.37 --target=b -- ps');
  assert.match(out[3], / 1 root +0:00 nginx: master process nginx -g daemon off;\n +\d+ 101 +0:00 nginx: worker process\n/);
  assert.match(out[4], / 1 root +0:00 httpd -DFOREGROUND\n/);
});

test('a request above the usual limit of a namespace is refused, for a pod and for a deployment', async () => {
  const range = 'apiVersion: v1\nkind: LimitRange\nmetadata: {name: l}\nspec: {limits: [{type: Container, default: {cpu: 300m}}]}', big = one('resources: {requests: {cpu: 400m}}');
  const out = await play({ range, p: pod('p', `{containers: [${big}]}`), d: deploy('d', big) }, 'kubectl apply -f range.yaml', 'kubectl apply -f p.yaml', 'kubectl apply -f d.yaml', 'sleep 3', 'kubectl describe rs');
  assert.match(out[1], /^The Pod "p" is invalid: spec\.containers\[0\]\.resources\.requests: Invalid value: "400m": must be less than or equal to cpu limit of 300m/);
  assert.match(out[4], /FailedCreate .*Pod "d-\S+" is invalid: .*cpu limit of 300m/);
});
test('spread: nodes whose taint keeps the pods away count, unless nodeTaintsPolicy says Honor', async () => {
  const spread = policy => deploy('w', one(), 'replicas: 4', `topologySpreadConstraints: [{maxSkew: 1, topologyKey: kubernetes.io/hostname, whenUnsatisfiable: DoNotSchedule, labelSelector: {matchLabels: {app: w}}${policy}}]`), running = "kubectl get pods --no-headers | grep -c Running";
  const out = async policy => (await play({ w: spread(policy) }, 'kubectl apply -f w.yaml', 'sleep 5', running)).at(-1).trim();
  assert.equal(await out(''), '2'); assert.equal(await out(', nodeTaintsPolicy: Honor'), '4');
  assert.match((await play({ w: spread(', nodeTaintsPolicy: Yes') }, 'kubectl apply -f w.yaml'))[0], /nodeTaintsPolicy: Unsupported value: "Yes": supported values: "Honor", "Ignore"/);
});
test('set env reaches the init containers too, takes some keys and puts a word before them', async () => {
  const d = deploy('d', one(), '', "initContainers: [{name: wait, image: 'busybox:1.37', command: ['true']}]");
  const out = await play({ d }, 'kubectl apply -f d.yaml', 'kubectl create cm c --from-literal=user=a --from-literal=host=b', 'kubectl set env deploy/d -c wait X=1', 'kubectl set env deploy/d --from=cm/c --keys=user --prefix DB_', 'kubectl set env deploy/d --list', 'kubectl set env deploy/d -c nope X=1');
  assert.match(out[4], /container a\n# DB_USER from configmap c, key user\n# deployments d, container wait\nX=1\n/); assert.doesNotMatch(out[4], /HOST/);
  assert.match(out[5], /does not have any containers matching "nope"/);
});
