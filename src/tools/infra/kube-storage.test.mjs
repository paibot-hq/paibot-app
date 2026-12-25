import assert from 'node:assert/strict';
import test from 'node:test';
import { asRoot, clusterWorld } from './lab.ts';
import { openScript, runLines } from './shell/driver.ts';

// Volumes, claims and the files inside the pods (./kube/storage.ts, files.ts, pod-shell.ts, config.ts). The expected behaviour is Kubernetes' documented one;
// no real cluster was compared.
const type = async (...lines) => { const { sh, host } = await openScript(await clusterWorld()); return (await runLines(sh, host, lines)).map(r => r.out); };
const last = async (...lines) => (await type(...lines)).at(-1).trim();
const file = (name, text) => `cat > ${name} <<'Y'\n${text}\nY`;
const apply = text => `cat <<'Y' | kubectl apply -f -\n${text}\nY`;
const CSI = 'kubectl apply -f /opt/practice/storage.yaml';
const claim = (name, { size = '1Gi', mode = 'ReadWriteOnce', cls, more = '' } = {}) => `apiVersion: v1\nkind: PersistentVolumeClaim\nmetadata:\n  name: ${name}\nspec:\n  accessModes: [${mode}]\n  resources:\n    requests:\n      storage: ${size}${cls === undefined ? '' : `\n  storageClassName: "${cls}"`}${more}`;
const volume = (name, { size = '1Gi', mode = 'ReadWriteOnce', cls = 'manual', policy = 'Retain', source = '  hostPath:\n    path: /mnt/data', labels = '' } = {}) => `apiVersion: v1\nkind: PersistentVolume\nmetadata:\n  name: ${name}${labels && `\n  labels: ${labels}`}\nspec:\n  capacity:\n    storage: ${size}\n  accessModes: [${mode}]\n  persistentVolumeReclaimPolicy: ${policy}\n  storageClassName: "${cls}"\n${source}`;
const pod = (name, { image = 'busybox:1.37', command = '["sleep","3600"]', mounts = '', volumes = '', more = '', own = '' } = {}) => `apiVersion: v1\nkind: Pod\nmetadata:\n  name: ${name}\nspec:${more}\n  containers:\n  - name: ${name}\n    image: ${image}${command && `\n    command: ${command}`}${own}${mounts && `\n    volumeMounts:\n${mounts}`}${volumes && `\n  volumes:\n${volumes}`}`;
const on = (path, more = '', name = 'v') => `    - {name: ${name}, mountPath: ${path}${more}}`;
const using = (name, id = 'v') => `  - name: ${id}\n    persistentVolumeClaim:\n      claimName: ${name}`;
const cell = (what, n) => `kubectl get ${what} --no-headers | awk '{print $${n}}'`;

test('a claim gets a volume of its class once a pod wants it, and the data outlives the pod', async () => {
  const out = await type(CSI, apply(claim('data')), cell('pvc data', 2), 'kubectl describe pvc data', apply(pod('a', { mounts: on('/data'), volumes: using('data') })), 'sleep 8', cell('pvc data', 2), cell('pod a', 3), "kubectl exec a -- sh -c 'echo kept > /data/x'", 'kubectl delete pod a --now', apply(pod('b', { mounts: on('/data'), volumes: using('data') })), 'sleep 8', 'kubectl exec b -- cat /data/x', 'kubectl delete pod b --now', 'kubectl delete pvc data', 'sleep 5', 'kubectl get pv');
  assert.equal(out[2], 'Pending\n');
  assert.match(out[3], /WaitForFirstConsumer .*waiting for first consumer to be created before binding/);
  assert.equal(out[6] + out[7], 'Bound\nRunning\n');
  assert.equal(out[12], 'kept\n');
  assert.equal(out[16], 'No resources found\n');
});

test('why a claim waits stands in its events', async () => {
  const why = async (...lines) => last(...lines, 'sleep 2', 'kubectl describe pvc c');
  assert.match(await why(apply(claim('c'))), /Normal +FailedBinding .*no persistent volumes available for this claim and no storage class is set/);
  assert.match(await why(CSI, apply(claim('c', { cls: 'fast' }))), /Warning +ProvisioningFailed .*storageclass\.storage\.k8s\.io "fast" not found/);
  assert.match(await why(CSI, apply(claim('c', { cls: '' }))), /StorageClass: +\n[\s\S]*no storage class is set/);
  assert.match(await why(apply('apiVersion: storage.k8s.io/v1\nkind: StorageClass\nmetadata:\n  name: s\nprovisioner: nothing.example.com'), apply(claim('c', { cls: 's' }))), /ExternalProvisioning .*external provisioner 'nothing\.example\.com' or manually/);
  assert.match(await why(CSI, apply(claim('c', { mode: 'ReadWriteMany' })), apply(pod('a', { mounts: on('/d'), volumes: using('c') }))), /ProvisioningFailed .*ReadWriteMany is not supported/);
  assert.match(await why(apply(volume('v1')), apply(claim('c', { size: '5Gi', cls: 'manual', more: '\n  volumeName: v1' }))), /VolumeMismatch .*Cannot bind to requested volume "v1": requested PV is too small/);
});

test('volumes sorted by what they hold', async () => {
  assert.equal(await last(...['10Gi', '500Mi', '2Gi'].map((size, i) => apply(volume(`v${i}`, { size }))), 'kubectl get pv --sort-by=.spec.capacity.storage -o name'), 'persistentvolume/v1\npersistentvolume/v2\npersistentvolume/v0');
});

test('volumes made by hand: size, mode, class, labels; the smallest that fits', async () => {
  const bound = async (want, ...volumes) => last(...volumes.map(apply), apply(want), 'sleep 1', "kubectl get pvc c -o jsonpath='{.status.phase} {.spec.volumeName}'");
  const big = volume('big', { size: '10Gi', labels: '{disk: ssd}' }), small = volume('small', { size: '2Gi' });
  assert.equal(await bound(claim('c', { cls: 'manual' }), big, small), 'Bound small');
  assert.equal(await bound(claim('c', { cls: 'manual', size: '3Gi' }), big, small), 'Bound big');
  assert.equal(await bound(claim('c', { cls: 'manual', more: '\n  selector:\n    matchLabels: {disk: ssd}' }), big, small), 'Bound big');
  assert.equal(await bound(claim('c', { cls: 'manual', mode: 'ReadWriteMany' }), big, small), 'Pending');
  assert.equal(await bound(claim('c', { cls: '' }), big, small), 'Pending');
  assert.equal(await bound(claim('c', { cls: '' }), volume('v', { cls: '' })), 'Bound v');
});

test('Retain keeps a released volume to itself until its claimRef goes; Delete of a host path fails', async () => {
  const up = [apply(volume('v')), apply(claim('c', { cls: 'manual' })), 'sleep 1', 'kubectl delete pvc c', 'sleep 1'];
  const out = await type(...up, cell('pv v', 5), apply(claim('d', { cls: 'manual' })), 'sleep 1', cell('pvc d', 2), `kubectl patch pv v -p '{"spec":{"claimRef":null}}'`, 'sleep 1', cell('pv v', 5), cell('pvc d', 2));
  assert.equal(out[5], 'Released\n'); assert.equal(out[8], 'Pending\n');
  assert.equal(out[11] + out[12], 'Bound\nBound\n');
  const failed = await type(apply(volume('v', { policy: 'Delete' })), apply(claim('c', { cls: 'manual' })), 'sleep 1', 'kubectl delete pvc c', 'sleep 1', cell('pv v', 5), 'kubectl describe pv v');
  assert.equal(failed[5], 'Failed\n');
  assert.match(failed[6], /VolumeFailedDelete .*host_path deleter only supports \/tmp\/\.\+ but received provided \/mnt\/data/);
});

test('a claim that a pod uses stays, Terminating, until the pod is gone; so does a bound volume', async () => {
  const out = await type(apply(volume('v')), apply(claim('c', { cls: 'manual' })), apply(pod('a', { mounts: on('/d'), volumes: using('c') })), 'sleep 4', 'kubectl delete pvc c --wait=false', cell('pvc c', 2), 'kubectl describe pvc c', 'kubectl delete pv v --wait=false', cell('pv v', 5), 'kubectl delete pod a --now', 'sleep 2', 'kubectl get pvc,pv');
  assert.equal(out[5] + out[8], 'Terminating\nTerminating\n');
  assert.match(out[6], /Finalizers: +\[kubernetes\.io\/pvc-protection\]/);
  assert.match(out[11], /No resources found/);
});

test('a pod whose claim is missing or unbound is not placed, and says why', async () => {
  const wait = async (...lines) => last(...lines, 'sleep 1', 'kubectl describe pod a');
  const a = apply(pod('a', { mounts: on('/d'), volumes: using('c') }));
  assert.match(await wait(a), /FailedScheduling .*0\/3 nodes are available: persistentvolumeclaim "c" not found\./);
  assert.match(await wait(apply(claim('c', { cls: 'manual' })), a), /0\/3 nodes are available: pod has unbound immediate PersistentVolumeClaims\./);
  // And goes on when the claim comes.
  assert.equal(await last(a, 'sleep 2', apply(volume('v')), apply(claim('c', { cls: 'manual' })), 'sleep 6', cell('pod a', 3)), 'Running');
});

test('growing a claim: only where its class allows it, and never smaller', async () => {
  const size = (name, to) => `kubectl patch pvc ${name} -p '{"spec":{"resources":{"requests":{"storage":"${to}"}}}}'`, up = [CSI, apply(claim('c')), apply(pod('a', { mounts: on('/d'), volumes: using('c') })), 'sleep 8'];
  const out = await type(...up, size('c', '2Gi'), 'sleep 6', "kubectl get pvc c -o jsonpath='{.status.capacity.storage}'", 'kubectl exec a -- df -h /d', size('c', '1Gi'));
  assert.equal(out[6], '2Gi'); assert.match(out[7], /1\.9G|2\.0G/); assert.match(out[8], /field can not be less than status\.capacity/);
  assert.match(await last(apply(volume('v')), apply(claim('c', { cls: 'manual' })), 'sleep 1', size('c', '2Gi')), /is forbidden: only dynamically provisioned pvc can be resized and the storageclass that provisions the pvc must support resize/);
});

test('a disk hangs on one node at a time; shared files on many; ReadWriteOncePod on one pod', async () => {
  const at = (name, node, volumes) => pod(name, { more: `\n  nodeSelector: {kubernetes.io/hostname: ${node}}`, mounts: on('/d'), volumes });
  const out = await type(CSI, apply(claim('c')), apply(at('a', 'node01', using('c'))), 'sleep 8', apply(at('b', 'node01', using('c'))), apply(at('z', 'node02', using('c'))), 'sleep 8', cell('pod b', 3), cell('pod z', 3), 'kubectl describe pod z', 'kubectl delete pod a b --now', 'sleep 8', cell('pod z', 3), cell('volumeattachment', 4));
  assert.equal(out[7] + out[8], 'Running\nContainerCreating\n');
  assert.match(out[9], /FailedAttachVolume .*attachdetach-controller +Multi-Attach error for volume "pvc-[-0-9a-f]+" Volume is already used by pod\(s\) a, b/);
  assert.equal(out[12] + out[13], 'Running\nnode02\n');
  const shared = await type(CSI, apply(claim('c', { cls: 'shared', mode: 'ReadWriteMany' })), 'sleep 3', apply(at('a', 'node01', using('c'))), apply(at('z', 'node02', using('c'))), 'sleep 6', "kubectl exec a -- sh -c 'echo hi > /d/x'", 'kubectl exec z -- cat /d/x');
  assert.equal(shared[7], 'hi\n');
  assert.match(await last(CSI, apply(claim('c', { mode: 'ReadWriteOncePod' })), apply(pod('a', { mounts: on('/d'), volumes: using('c') })), 'sleep 8', apply(pod('b', { mounts: on('/d'), volumes: using('c') })), 'sleep 1', 'kubectl describe pod b'), /ReadWriteOncePod access mode/);
});

test('a local volume keeps its pod on its node', async () => {
  const local = volume('v', { cls: 'local', source: '  local:\n    path: /mnt/disk\n  nodeAffinity:\n    required:\n      nodeSelectorTerms:\n      - matchExpressions:\n        - {key: kubernetes.io/hostname, operator: In, values: [node02]}' });
  const cls = apply('apiVersion: storage.k8s.io/v1\nkind: StorageClass\nmetadata:\n  name: local\nprovisioner: kubernetes.io/no-provisioner\nvolumeBindingMode: WaitForFirstConsumer'), a = more => apply(pod('a', { more, mounts: on('/d'), volumes: using('c') }));
  assert.equal(await last(cls, apply(local), apply(claim('c', { cls: 'local' })), a(''), 'sleep 1', "kubectl get pod a -o jsonpath='{.spec.nodeName}'"), 'node02');
  assert.match(await last(cls, apply(local), apply(claim('c', { cls: 'local' })), a('\n  nodeSelector: {kubernetes.io/hostname: node01}'), 'sleep 1', 'kubectl describe pod a'), /1 node\(s\) didn't find available persistent volumes to bind/);
  // The directory has to be there.
  assert.match(await last(cls, apply(local), apply(claim('c', { cls: 'local' })), a(''), 'sleep 3', 'kubectl describe pod a'), /FailedMount .*path "\/mnt\/disk" does not exist/);
});

test('ConfigMaps and Secrets as files: keys, modes, one key in place, and what is not there', async () => {
  const cm = "kubectl create configmap app --from-literal=app.conf='color=red' --from-literal=b=2", vols = text => `  - name: v\n    ${text}`;
  const out = await type(cm, 'kubectl create secret generic s --from-literal=pw=日本', apply(pod('a', { mounts: `${on('/config')}\n${on('/secret', '', 's')}\n${on('/etc/app.conf', ', subPath: app.conf')}`, volumes: `${vols('configMap: {name: app}')}\n  - name: s\n    secret: {secretName: s, defaultMode: 0400}` })), 'sleep 4', 'kubectl exec a -- ls /config', 'kubectl exec a -- cat /config/app.conf', 'kubectl exec a -- cat /secret/pw', 'kubectl exec a -- ls -lL /secret/..data/pw', "kubectl exec a -- sh -c 'echo x > /config/y'", 'kubectl exec a -- ls -l /config/app.conf', 'kubectl exec a -- cat /etc/app.conf');
  assert.equal(out[4], 'app.conf\nb\n'); assert.equal(out[5], 'color=red'); assert.equal(out[6], '日本'); assert.match(out[7], /^-r--------/);
  assert.match(out[8], /^sh: can't create \/config\/y: Read-only file system\ncommand terminated with exit code 1\n$/);
  assert.match(out[9], /^lrwx.*app\.conf -> \.\.data\/app\.conf\n$/); assert.equal(out[10], 'color=red');
  const held = async (...lines) => last(...lines, 'sleep 3', 'kubectl describe pod a');
  assert.match(await held(apply(pod('a', { mounts: on('/c'), volumes: vols('configMap: {name: none}') }))), /ContainerCreating[\s\S]*FailedMount .*MountVolume\.SetUp failed for volume "v" : configmap "none" not found/);
  assert.match(await held(cm, apply(pod('a', { mounts: on('/c'), volumes: vols('configMap: {name: app, items: [{key: nope, path: x}]}') }))), /references non-existent config key: nope/);
  assert.equal(await last(apply(pod('a', { mounts: on('/c'), volumes: vols('configMap: {name: none, optional: true}') })), 'sleep 3', cell('pod a', 3)), 'Running');
  assert.equal(await last(apply(pod('a', { mounts: on('/c'), volumes: vols('configMap: {name: app}') })), 'sleep 9', cm, 'sleep 3', 'kubectl exec a -- cat /c/b'), '2');
  // A directory over a file of the image.
  assert.match(await held(cm, apply(pod('a', { image: 'nginx:1.29', command: '', mounts: on('/etc/nginx/nginx.conf'), volumes: vols('configMap: {name: app}') }))), /not a directory: unknown: Are you trying to mount a directory onto a file/);
});

test('a changed ConfigMap reaches the mounted files after about a minute, not subPath nor the environment', async () => {
  const out = await type('kubectl create configmap app --from-literal=color=red', apply(pod('a', { own: '\n    envFrom:\n    - configMapRef: {name: app}', mounts: `${on('/config')}\n${on('/one', ', subPath: color')}`, volumes: '  - name: v\n    configMap: {name: app}' })), 'sleep 5', `kubectl patch configmap app -p '{"data":{"color":"blue"}}'`, 'sleep 10', 'kubectl exec a -- cat /config/color', 'sleep 70', "kubectl exec a -- sh -c 'cat /config/color; echo; cat /one; echo; echo $color'");
  assert.equal(out[5], 'red'); assert.equal(out[7], 'blue\nred\nred\n');
  const fixed = 'apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: app\nimmutable: true\ndata:\n  color: ';
  assert.match(await last(apply(`${fixed}red`), apply(`${fixed}blue`)), /The ConfigMap "app" is invalid: data: Forbidden: field is immutable when `immutable` is set$/);
});

test('two containers share an emptyDir, which outlives a restart but not the pod', async () => {
  const two = `${pod('a', { mounts: on('/d'), command: `["sh","-c","while true; do date +%T >> /d/log; sleep 5; done"]` })}\n  - name: web\n    image: nginx:1.29\n    volumeMounts:\n    - {name: v, mountPath: /usr/share/nginx/html}\n  volumes:\n  - name: v\n    emptyDir: {}`;
  const out = await type(apply(two), 'sleep 13', "kubectl exec a -c web -- sh -c 'wc -l < /usr/share/nginx/html/log; echo gone > /tmp/x; echo new > /usr/share/nginx/html/index.html'", 'kubectl exec a -c web -- curl -s localhost', 'kubectl exec a -c web -- kill 1', 'sleep 3', cell('pod a', 4), 'kubectl exec a -c web -- curl -s localhost/index.html', 'kubectl exec a -c web -- ls /tmp', 'kubectl delete pod a --now', apply(two), 'sleep 3', 'kubectl exec a -c web -- ls /usr/share/nginx/html');
  assert.equal(out[2], '3\n'); assert.equal(out[3], 'new\n'); assert.equal(out[6], '1\n'); assert.equal(out[7], 'new\n'); assert.equal(out[8], ''); assert.equal(out[12], 'log\n');
});

test("a container's own command: its files, its log, its end", async () => {
  const logs = async command => last(apply(pod('a', { command })), 'sleep 12', 'kubectl logs a');
  assert.equal(await logs(`["sh","-c","echo hi > /tmp/x; cat /tmp/x; sleep 3600"]`), 'hi');
  assert.equal(await logs(`["sh","-c","n=0; while [ $n -lt 3 ]; do n=$((n+1)); echo tick $n; sleep 2; done; sleep 60"]`), 'tick 1\ntick 2\ntick 3');
  assert.equal(await logs(`["sh","-c","for f in a b; do echo $f; done | sort -r; test -f /none || echo no; if true; then echo yes; fi; sleep 99"]`), 'b\na\nno\nyes');
  assert.match(await logs(`["sh","-c","cat /config/app.conf"]`), /^cat: can't open '\/config\/app\.conf': No such file or directory$/);
  assert.equal(await last(apply(pod('a', { command: `["sh","-c","echo a > /f; tail -f /f"]` })), 'sleep 3', "kubectl exec a -- sh -c 'echo b >> /f'", 'sleep 1', 'kubectl logs a'), 'a\nb');
  assert.match(await last(apply(pod('a', { command: '["slep","3600"]' })), 'sleep 4', 'kubectl describe pod a'), /exec: "slep": executable file not found in \$PATH/);
  // Init containers leave files for the others.
  assert.equal(await last(apply(`${pod('a', { image: 'nginx:1.29', command: '', more: `\n  initContainers:\n  - name: i\n    image: busybox:1.37\n    command: ["sh","-c","echo made > /w/index.html"]\n    volumeMounts:\n    - {name: v, mountPath: /w}`, mounts: on('/usr/share/nginx/html'), volumes: '  - name: v\n    emptyDir: {}' })}`), 'sleep 8', 'kubectl exec a -c a -- curl -s localhost'), 'made');
});

test('nginx answers by its files and its settings', async () => {
  const conf = text => [file('default.conf', text), 'kubectl create configmap conf --from-file=default.conf', apply(pod('a', { image: 'nginx:1.29', command: '', mounts: on('/etc/nginx/conf.d'), volumes: '  - name: v\n    configMap: {name: conf}' })), 'sleep 4'];
  const out = await type(...conf('server {\n  listen 8080;\n  location / { return 200 "hello\\n"; }\n}'), 'kubectl exec a -- curl -s localhost:8080', 'kubectl exec a -- curl -s localhost', 'kubectl exec a -- nginx -t');
  assert.equal(out[4], 'hello\n'); assert.match(out[5], /exit code 7/); assert.match(out[6], /syntax is ok/);
  assert.match(await last(...conf('server {\n  listen 8080\n  location / { return 200 "x"; }\n}'), 'kubectl logs a'), /\[emerg\]/);
  assert.match(await last('kubectl run w --image=nginx:1.29', 'sleep 3', 'kubectl exec w -- rm /usr/share/nginx/html/index.html', 'kubectl exec w -- curl -s localhost'), /403 Forbidden/);
});

test('the shell inside a pod, typed into and piped into', async () => {
  const up = [apply(pod('a')), 'sleep 3'];
  const [, , typed, piped, code, not] = await type(...up, { run: 'kubectl exec -it a -- sh', type: ['cd /tmp', 'echo hi > x', 'cat x', 'for i in 1 2', 'do echo $i; done', 'nope', 'exit'] }, "echo from here | kubectl exec -i a -- sh -c 'cat > /tmp/y; wc -c < /tmp/y'", "kubectl exec a -- sh -c 'cat /tmp/x | grep -c hi && ls /tmp; exit 4'", 'kubectl exec -it a -- bash');
  assert.match(typed, /\/ # \n\/tmp # \n\/tmp # \nhi\n\/tmp # \n> \n1\n2\n\/tmp # \nsh: nope: not found\n\/tmp # \ncommand terminated with exit code 127/);
  assert.equal(piped, '10\n'); assert.equal(code, '1\nx\ny\ncommand terminated with exit code 4\n');
  assert.match(not, /exec: "bash": executable file not found in \$PATH/);
});

test('kubectl cp, both ways', async () => {
  const out = await type(apply(pod('a')), 'sleep 3', 'echo one > f; mkdir d; echo two > d/g', 'kubectl cp f a:/tmp/f', 'kubectl cp d a:/tmp', 'kubectl exec a -- cat /tmp/f /tmp/d/g', 'kubectl cp a:/tmp/d back', 'cat back/g', 'kubectl cp nofile a:/tmp', 'kubectl cp f a:/no/such/', 'kubectl cp f g');
  assert.equal(out[5], 'one\ntwo\n'); assert.equal(out[7], 'two\n');
  assert.match(out[8], /nofile doesn't exist in local filesystem/); assert.match(out[9], /can't change directory to '\/no\/such'/); assert.match(out[10], /one of src or dest must be a local file specification/);
});

test('ConfigMaps and Secrets from files, and a secret read back', async () => {
  const out = await type('mkdir conf; echo a=1 > conf/a.env; echo x > conf/b; printf "# note\\nA=1\\n\\nB=two words\\n" > e', 'kubectl create configmap d --from-file=conf', "kubectl get cm d -o jsonpath='{.data.b}'", 'kubectl create configmap e --from-env-file=e', "kubectl get cm e -o jsonpath='{.data.B}'", 'kubectl create configmap k --from-file=name=conf/b --dry-run=client -o yaml', 'kubectl create secret generic s --from-literal=pw=日本', "kubectl get secret s -o jsonpath='{.data.pw}' | base64 -d", 'kubectl create secret docker-registry r --docker-server=registry.example.com --docker-username=u --docker-password=p', 'kubectl get secret r', 'kubectl create configmap x --from-file=nofile', 'kubectl create configmap x --from-literal=a');
  assert.equal(out[2], 'x\n'); assert.equal(out[4], 'two words'); assert.match(out[5], /^data:\n {2}name: \|\n {4}x\n/m); assert.equal(out[7], '日本'); assert.match(out[9], /kubernetes\.io\/dockerconfigjson +1/);
  assert.match(out[10], /error reading nofile: no such file or directory/); assert.match(out[11], /invalid literal source a, expected key=value/);
});

test('a manifest with a wrong volume is refused', async () => {
  const bad = async text => last(apply(text));
  assert.match(await bad(pod('a', { mounts: on('/d', '', 'dat'), volumes: '  - name: data\n    emptyDir: {}' })), /spec\.containers\[0\]\.volumeMounts\[0\]\.name: Not found: "dat"$/);
  assert.match(await bad(pod('a', { mounts: on('/d'), volumes: '  - name: v\n    persistentVolumeClaim:\n      claim: x' })), /unknown field "spec\.volumes\[0\]\.persistentVolumeClaim\.claim"/);
  assert.match(await bad(claim('c', { mode: 'ReadWriteonce' })), /spec\.accessModes: Unsupported value: "ReadWriteonce": supported values: "ReadOnlyMany", "ReadWriteMany", "ReadWriteOnce", "ReadWriteOncePod"/);
  assert.match(await bad(claim('c', { size: '5GB' })), /quantities must match the regular expression/);
  assert.match(await last(CSI, apply(claim('c')), apply(claim('c', { cls: 'shared' }))), /spec is immutable after creation/);
  assert.match(await last(CSI, "sed 's/WaitForFirstConsumer/Immediate/' /opt/practice/storage.yaml | kubectl apply -f -"), /The StorageClass "standard" is invalid: volumeBindingMode: Invalid value: "Immediate": field is immutable/);
});

test('an emptyDir over its limit ends the pod; a full disk says so; a lab in the middle of it can be copied', async () => {
  assert.match(await last(apply(pod('a', { mounts: on('/d'), volumes: '  - name: v\n    emptyDir: {sizeLimit: 10Mi}' })), 'sleep 3', 'kubectl exec a -- dd if=/dev/zero of=/d/big bs=1M count=20', 'sleep 2', 'kubectl get pod a; kubectl describe pod a'), /Evicted[\s\S]*Usage of EmptyDir volume "v" exceeds the limit "10Mi"\./);
  assert.match(await last(CSI, apply(claim('c', { size: '10Mi' })), apply(pod('a', { mounts: on('/d'), volumes: using('c') })), 'sleep 8', 'kubectl exec a -- dd if=/dev/zero of=/d/big bs=1M count=20'), /No space left on device/);
  const world = await clusterWorld(), { sh, host } = await openScript(world);
  await runLines(sh, host, [apply(pod('a', { command: `["sh","-c","for i in 1 2 3; do echo $i; sleep 5; done; sleep 99"]` })), 'sleep 8']);
  const copy = world.clone(); await copy.advance(10_000);
  assert.equal((await asRoot(copy, 'kubectl logs a')).out, '1\n2\n3\n');
  assert.equal((await asRoot(world, 'kubectl logs a')).out, '1\n2\n');
});

test("with the nodes' computers, a host path is their own directory", async () => {
  const { sh, host } = await openScript(await clusterWorld('pc01', 'nodes'));
  const out = (await runLines(sh, host, ["ssh node01 'sudo mkdir /mnt/data; echo theirs | sudo tee /mnt/data/a'", apply(pod('a', { more: '\n  nodeName: node01', mounts: on('/d'), volumes: '  - name: v\n    hostPath: {path: /mnt/data, type: Directory}' })), 'sleep 4', "kubectl exec a -- sh -c 'cat /d/a; echo mine > /d/b; rm /d/a'", "ssh node01 'ls /mnt/data; cat /mnt/data/b'"])).map(r => r.out);
  assert.equal(out[3], 'theirs\n'); assert.equal(out[4], 'b\nmine\n');
});

test('a volume is edited whatever the order it was written in; its source stays', async () => {
  const nfs = volume('disk', { source: '  nfs:\n    server: 192.168.1.20\n    path: /srv' }), out = await type(CSI, apply(nfs), apply(claim('data')), 'KUBE_EDITOR="sed -i s/Retain/Delete/" kubectl edit pv disk', 'KUBE_EDITOR="sed -i s,/srv,/other," kubectl edit pv disk', apply(claim('made', { mode: 'ReadWriteMany', cls: 'shared' })), 'sleep 5', 'KUBE_EDITOR="sed -i s/Delete/Retain/" kubectl edit pv $(kubectl get pvc made -o jsonpath={.spec.volumeName})', "kubectl get pv -o custom-columns=P:.spec.persistentVolumeReclaimPolicy,M:.spec.accessModes --no-headers");
  assert.match(out[3], /^persistentvolume\/disk edited/); assert.match(out[4], /immutable after creation/); assert.match(out[7], /edited$/m); assert.match(out[8], /^Retain +\[ReadWriteMany\]$/m);
});
test('no volume is made for a claim that chooses by labels', async () => {
  const out = await type(CSI, apply(claim('pick', { mode: 'ReadWriteMany', cls: 'shared', more: '\n  selector: {matchLabels: {kind: old}}' })), 'sleep 10', cell('pvc pick', 2), 'kubectl describe pvc pick');
  assert.equal(out[3], 'Pending\n'); assert.match(out[4], /claim Selector is not supported/);
});
test('a ConfigMap that may not change stays in the pods that have it, though another takes its place', async () => {
  const map = text => apply(`apiVersion: v1\nkind: ConfigMap\nmetadata: {name: c}\nimmutable: true\ndata: {a: ${text}}`), of = name => apply(pod(name, { mounts: on('/c'), volumes: '  - name: v\n    configMap: {name: c}' }));
  const out = await type(map('one'), of('a'), 'sleep 5', 'kubectl delete cm c', map('two'), 'sleep 150', 'kubectl exec a -- cat /c/a', of('b'), 'sleep 5', 'kubectl exec b -- cat /c/a', 'kubectl exec a -- printenv HOSTNAME nope PATH');
  assert.equal(out[6].trim(), 'one'); assert.equal(out[9].trim(), 'two'); assert.match(out[10], /^a\n\/usr.*\ncommand terminated with exit code 1/);
});

test('what makes a class what it is cannot be changed', async () => {
  const out = await type(CSI, `kubectl patch sc standard -p '{"provisioner":"x.example.com"}'`, `kubectl patch sc standard -p '{"parameters":{"a":"b"},"reclaimPolicy":"Retain"}'`, `kubectl patch sc standard -p '{"allowVolumeExpansion":false}'`);
  assert.equal(out[1], 'The StorageClass "standard" is invalid: provisioner: Invalid value: "x.example.com": field is immutable\n');
  assert.match(out[2], /\* parameters: Invalid value: \{"a":"b"\}: field is immutable\n\* reclaimPolicy: Invalid value: "Retain": field is immutable/); assert.match(out[3], /patched/);
});
