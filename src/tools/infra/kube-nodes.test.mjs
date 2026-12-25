import assert from 'node:assert/strict';
import test from 'node:test';
import { clusterWorld, newWorld, openLab } from './lab.ts';
import { openScript, runLines, ScriptHost } from './shell/driver.ts';

// The computers behind the nodes of the practice cluster (./kube/nodes.ts, static.ts, crictl.ts, etcd.ts, kubeadm.ts) and docker build (./kube/build.ts). The
// expected behaviour is the documented one; no real cluster was compared.
const type = async (kind, ...lines) => { const { sh, host } = await openScript(await clusterWorld('pc01', kind)); return (await runLines(sh, host, lines)).map(r => r.out.replace(/\x1b\[[\d;]*[mK]/g, '')); };
const last = async (...lines) => (await type('nodes', ...lines)).at(-1).trim();
// A script run by root on a node.
const on = (node, script) => ({ run: `ssh ${node} 'sudo bash -s' <<'EOF'\n${script}\nEOF` });
const line = (text, word) => text.split('\n').find(one => one.includes(word)) ?? '';
const REFUSED = 'The connection to the server 192.168.1.30:6443 was refused - did you specify the right host or port?';
const MANIFEST = '/etc/kubernetes/manifests';

test('the nodes are computers only where a lab asks for them; they are reached without a password, and share one cluster', async () => {
  assert.deepEqual(newWorld().machines.map(m => m.id), ['pc01', 'server01']);
  assert.deepEqual((await clusterWorld()).machines.map(m => m.id), ['pc01', 'server01']);
  const out = await type('nodes', 'ssh node01 hostname', 'ssh cp01 sudo id -u', 'kubectl create ns seen', 'ssh cp01 kubectl get ns seen --no-headers', 'ssh cp01 sudo kubectl --kubeconfig /etc/kubernetes/admin.conf get ns seen --no-headers', 'ssh node01 kubectl get nodes');
  assert.equal(out[0], 'node01\n'); assert.equal(out[1], '0\n');
  assert.match(out[3], /^seen +Active/); assert.match(out[4], /^seen +Active/);
  assert.match(out[5], /refused/);
});

test('a stopped kubelet: NotReady after a while, unknown, and well again', async () => {
  const out = await type('nodes', 'ssh node01 sudo systemctl stop kubelet', 'sleep 30', 'kubectl get node node01 --no-headers', 'sleep 20', 'kubectl get node node01 --no-headers', 'kubectl describe node node01', 'ssh node01 sudo systemctl start kubelet', 'sleep 2', 'kubectl get node node01 --no-headers');
  assert.match(out[2], / Ready /); assert.match(out[4], / NotReady /);
  assert.match(out[5], /node\.kubernetes\.io\/unreachable:NoSchedule/); assert.match(out[5], /Ready +Unknown .*NodeStatusUnknown +Kubelet stopped posting node status\./);
  assert.match(out[8], / Ready /);
});

test('a kubelet with wrong settings gives up, says why in the log, and is started again and again', async () => {
  const broken = async (script, word, undo) => {
    const out = await type('nodes', on('node01', `${script}\nsystemctl restart kubelet`), 'sleep 55', 'kubectl get node node01 --no-headers', 'ssh node01 systemctl is-active kubelet', 'ssh node01 sudo journalctl -u kubelet --no-pager', on('node01', undo), 'sleep 11', 'kubectl get node node01 --no-headers');
    assert.match(out[2], /NotReady/, script); assert.equal(out[3], 'activating\n', script); assert.match(out[4], word, script); assert.match(out[4], /Scheduled restart job, restart counter is at 5/, script); assert.match(out[7], / Ready /, script);
  };
  const file = '/var/lib/kubelet/config.yaml';
  await broken(`sed -i s/ca.crt/CA.crt/ ${file}`, /unable to load client CA file \/etc\/kubernetes\/pki\/CA\.crt: open .*no such file or directory/, `sed -i s/CA.crt/ca.crt/ ${file}`);
  await broken(`sed -i 's/^clusterDomain:/clusterDomain/' ${file}`, /failed to load Kubelet config file .*error failed to decode: .*yaml: line \d+/, `sed -i 's/^clusterDomain/clusterDomain:/' ${file}`);
  await broken(`sed -i s/10248/abc/ ${file}`, /json: cannot unmarshal string into Go struct field KubeletConfiguration\.healthzPort of type int32/, `sed -i s/abc/10248/ ${file}`);
  await broken(`sed -i s/10248/99999/ ${file}`, /invalid configuration: healthzPort \(--healthz-port\) 99999 must be between 1 and 65535, inclusive/, `sed -i s/99999/10248/ ${file}`);
  await broken('fallocate -l 512M /swap; chmod 600 /swap; mkswap /swap; swapon /swap', /running with swap on is not supported/, 'swapoff -a');
  await broken('systemctl stop containerd', /validate CRI v1 runtime API for endpoint/, 'systemctl start containerd');
  const program = '/usr/lib/systemd/system/kubelet.service.d/10-kubeadm.conf';
  await broken(`sed -i s,ExecStart=/usr/bin,ExecStart=/usr/local/bin, ${program}; systemctl daemon-reload`, /Failed to locate executable \/usr\/local\/bin\/kubelet/, `sed -i s,/usr/local/bin,/usr/bin, ${program}; systemctl daemon-reload; systemctl restart kubelet`);
  // Running, but asking at the wrong door.
  const out = await type('nodes', on('node01', 'sed -i s/6443/6553/ /etc/kubernetes/kubelet.conf; systemctl restart kubelet'), 'sleep 50', 'kubectl get node node01 --no-headers', 'ssh node01 systemctl is-active kubelet', 'ssh node01 journalctl -u kubelet -n 1 --no-pager');
  assert.match(out[2], /NotReady/); assert.equal(out[3], 'active\n'); assert.match(out[4], /dial tcp 192\.168\.1\.30:6553: connect: connection refused/);
});

test('a kubelet passes over a field it does not know, with a warning, and does without it', async () => {
  const file = '/var/lib/kubelet/config.yaml', run = name => `kubectl run ${name} --image=busybox:1.37 --overrides='{"spec":{"nodeName":"node01"}}' -- sleep 9999`;
  const out = await type('nodes', on('node01', `sed -i s/clusterDNS/clusterDns/ ${file}; systemctl restart kubelet; journalctl -u kubelet --no-pager | grep lenient`), run('a'), 'sleep 50', 'kubectl get node node01 --no-headers', 'kubectl exec a -- cat /etc/resolv.conf', 'kubectl describe pod a', on('node01', `sed -i s/clusterDns/clusterDNS/ ${file}; systemctl restart kubelet`), run('b'), 'sleep 5', 'kubectl exec b -- cat /etc/resolv.conf',
    on('node01', `sed -i s/clientCAFile/clientCaFile/ ${file}; systemctl restart kubelet; journalctl -u kubelet --no-pager | tail -9`), 'kubectl logs b');
  assert.match(out[0], /"Using lenient decoding as strict decoding failed" err="strict decoding error: unknown field \\"clusterDns\\""/); assert.match(out[3], / Ready /);
  assert.equal(out[4], 'nameserver 192.168.1.1\n'); assert.match(out[5], /MissingClusterDNS/); assert.match(out[9], /nameserver 10\.96\.0\.10/);
  assert.match(out[10], /unknown field \\"authentication\.x509\.clientCaFile/); assert.match(out[11], /You must be logged in to the server/);
});

test('logs and exec need the kubelet of the node; a container runtime without its CRI answers nobody', async () => {
  const pod = `kubectl run web --image=nginx:1.29 --overrides='{"spec":{"nodeName":"node01"}}'`, config = '/etc/containerd/config.toml';
  const out = await type('nodes', pod, 'sleep 4', 'ssh node01 sudo systemctl stop kubelet', 'kubectl logs web --tail=1', 'kubectl exec web -- ls', 'kubectl port-forward web 8080:80', 'ssh node01 sudo systemctl start kubelet', 'kubectl exec web -- nginx -v',
    on('node01', `sed -i "s/^disabled_plugins.*/disabled_plugins = ['io.containerd.grpc.v1.cri']/" ${config}; systemctl restart containerd; crictl ps`), 'sleep 15', 'kubectl describe node node01', 'ssh node01 sudo journalctl -u kubelet --no-pager -n 5', on('node01', `sed -i "s/^disabled_plugins.*/disabled_plugins = []/" ${config}; systemctl restart containerd; crictl ps`), 'sleep 2', 'kubectl get node node01 --no-headers');
  assert.match(out[3], /^Error from server: Get "https:\/\/192\.168\.1\.31:10250\/containerLogs\/default\/web\/web\?tailLines=1": dial tcp 192\.168\.1\.31:10250: connect: connection refused/);
  assert.match(out[4], /^Error from server: error dialing backend: dial tcp 192\.168\.1\.31:10250: connect: connection refused/); assert.match(out[5], /^error: error upgrading connection: error dialing backend/); assert.match(out[7], /nginx version/);
  assert.match(out[8], /^FATA.*unknown service runtime\.v1\.RuntimeService/); assert.match(out[10], /container runtime is down/); assert.match(out[11], /PLEG[^]*Unimplemented[^]*Skipping pod synchronization/); assert.match(out[12], /Running +web/); assert.match(out[14], / Ready /);
});

test('without the API server the scheduler and the controllers lose their lease, start once more and wait for it', async () => {
  const out = await type('nodes', `ssh cp01 sudo mv ${MANIFEST}/kube-apiserver.yaml /tmp/`, 'sleep 60', "ssh cp01 \"sudo crictl ps -a --name 'sched|manager'\"", 'ssh cp01 "sudo crictl logs \\$(sudo crictl ps -aq --state exited --name sched) 2>&1"', 'ssh cp01 "sudo crictl logs \\$(sudo crictl ps -q --name manager) 2>&1"', `ssh cp01 sudo mv /tmp/kube-apiserver.yaml ${MANIFEST}/`, 'sleep 20', 'kubectl create deployment web --image=nginx:1.29', 'sleep 5', 'kubectl get deploy web --no-headers', 'kubectl get pod -n kube-system kube-scheduler-cp01 --no-headers');
  assert.equal(out[2].match(/Running +kube-\S+ +1 /g).length, 2); assert.equal(out[2].match(/Exited +kube-\S+ +0 /g).length, 2);
  assert.match(out[3], /failed to renew lease[^]*"Leaderelection lost"/); assert.match(out[4], /error retrieving resource lock/); assert.doesNotMatch(out[4], /acquired lease/);
  assert.match(out[9], /1\/1/); assert.match(out[10], /1\/1 +Running +1 \(/);
});

test('metrics-server must be told not to look at the certificates that the kubelets made themselves', async () => {
  const out = await type('nodes', 'kubectl -n kube-system get deploy metrics-server -o yaml | grep -v insecure-tls > m.yaml; kubectl -n kube-system delete deploy metrics-server; kubectl apply -f m.yaml', 'sleep 40', 'kubectl -n kube-system get pods -l k8s-app=metrics-server --no-headers', 'kubectl -n kube-system logs deploy/metrics-server', 'kubectl top nodes',
    `kubectl -n kube-system patch deploy metrics-server --type=json -p '[{"op":"add","path":"/spec/template/spec/containers/0/args/-","value":"--kubelet-insecure-tls"}]'`, 'sleep 20', 'kubectl top nodes');
  assert.match(out[2], /0\/1 +Running/); assert.match(out[3], /x509: cannot validate certificate for 192\.168\.1\.31 because it doesn't contain any IP SANs/); assert.match(out[4], /Metrics API not available/); assert.match(out[7], /^node01/m);
});

test('containerd stopped, a full disk, too little memory', async () => {
  const down = await type('nodes', 'ssh node02 sudo systemctl stop containerd', 'sleep 2', 'kubectl describe node node02', 'ssh node02 sudo crictl ps', 'ssh node02 sudo systemctl start containerd', 'sleep 2', 'kubectl get node node02 --no-headers');
  assert.match(down[2], /Ready +False .*KubeletNotReady +container runtime is down/); assert.match(down[3], /^FATA.*connection refused/); assert.match(down[6], / Ready /);
  const disk = await type('nodes', 'kubectl create deployment web --image=nginx:1.29 --replicas=4', 'sleep 5', 'ssh node01 sudo fallocate -l 28G /var/lib/big', 'sleep 40', 'kubectl describe node node01', 'kubectl get pods -o wide', 'ssh node01 sudo rm /var/lib/big', 'sleep 270', 'kubectl describe node node01', 'sleep 40', 'kubectl describe node node01', 'kubectl get pods --no-headers | grep -c Evicted');
  assert.match(disk[4], /disk-pressure:NoSchedule/); assert.match(disk[4], /DiskPressure +True .*KubeletHasDiskPressure/);
  assert.match(disk[5], /Evicted .*node01/); assert.equal(disk[5].match(/Running/g).length, 4); 
  // It speaks of the pressure for five minutes more, and puts out nobody for that; one that is started anew has forgotten it.
  assert.match(disk[8], /disk-pressure:NoSchedule/); assert.match(disk[8], /DiskPressure +True /); assert.doesNotMatch(disk[10], /disk-pressure:/); assert.match(disk[10], /DiskPressure +False .*KubeletHasNoDiskPressure/); assert.equal(disk[11], `${disk[5].match(/Evicted/g).length}\n`);
  const anew = await type('nodes', on('node01', 'fallocate -l 28G /var/lib/big; sleep 15; rm /var/lib/big; sleep 2'), 'kubectl describe node node01', 'ssh node01 sudo systemctl restart kubelet', 'sleep 2', 'kubectl describe node node01');
  assert.match(anew[1], /DiskPressure +True /); assert.match(anew[4], /DiskPressure +False /); assert.match(anew[4], /Taints: +<none>/);
  const memory = await type('nodes', on('node01', "printf 'evictionHard:\\n  memory.available: 3800Mi\\n' >> /var/lib/kubelet/config.yaml; systemctl restart kubelet"), 'sleep 5', 'kubectl describe node node01');
  assert.match(memory[2], /MemoryPressure +True /);
});

test('the parts of the control plane are what the files in the manifests directory say', async () => {
  const api = `${MANIFEST}/kube-apiserver.yaml`;
  const out = await type('nodes', on('cp01', `sed -i s/--etcd-servers/--etcd-serverz/ ${api}`), 'sleep 30', 'kubectl get nodes', 'ssh cp01 sudo crictl ps -a --name kube-apiserver', on('cp01', 'crictl logs $(crictl ps -a -q --name kube-apiserver | head -1); cat /var/log/containers/kube-apiserver-*'), on('cp01', `sed -i s/--etcd-serverz/--etcd-servers/ ${api}`), 'sleep 20', 'kubectl get pod -n kube-system kube-apiserver-cp01 --no-headers');
  assert.equal(out[2].trim(), REFUSED); assert.match(out[3], /Exited +kube-apiserver/); assert.match(out[4], /^Error: unknown flag: --etcd-serverz/); assert.match(out[4], /stderr F Error: unknown flag/); assert.match(out[7], /1\/1 +Running/);
  // Without the scheduler a pod waits, and nothing is said of it; without the controllers nobody counts.
  const sched = await type('nodes', `ssh cp01 sudo mv ${MANIFEST}/kube-scheduler.yaml /tmp/`, 'sleep 6', 'kubectl run a --image=nginx:1.29', 'sleep 5', 'kubectl get pod a --no-headers', 'kubectl events --for pod/a', `ssh cp01 sudo mv /tmp/kube-scheduler.yaml ${MANIFEST}/`, 'sleep 20', 'kubectl get pod a --no-headers');
  assert.match(sched[4], /Pending/); assert.match(sched[5], /No events/); assert.match(sched[8], /Running/);
  const count = 'kubectl get deploy web --no-headers';
  const manager = await type('nodes', 'kubectl create deployment web --image=nginx:1.29', 'sleep 3', `ssh cp01 sudo mv ${MANIFEST}/kube-controller-manager.yaml /tmp/`, 'sleep 6', 'kubectl scale deployment web --replicas=3', 'sleep 9', count, `ssh cp01 sudo mv /tmp/kube-controller-manager.yaml ${MANIFEST}/`, 'sleep 20', count);
  assert.match(manager[6], /1\/3/); assert.match(manager[9], /3\/3/);
  // No etcd, no API server; and it comes back by itself.
  const etcd = await type('nodes', on('cp01', `sed -i s/127.0.0.1:2379/127.0.0.1:2378/ ${MANIFEST}/etcd.yaml`), 'sleep 20', 'kubectl get nodes', on('cp01', `sed -i s/127.0.0.1:2378/127.0.0.1:2379/ ${MANIFEST}/etcd.yaml`), 'sleep 60', 'kubectl get nodes');
  assert.equal(etcd[2].trim(), REFUSED); assert.match(etcd[5], /cp01 +Ready/);
  // A file that cannot be read is told in the kubelet's log.
  const yaml = await type('nodes', on('cp01', `sed -i 's/^    image:/   image:/' ${MANIFEST}/kube-scheduler.yaml`), 'sleep 12', 'ssh cp01 sudo journalctl -u kubelet -n 1 --no-pager');
  assert.match(yaml[2], /can't process config file .*kube-scheduler\.yaml: couldn't parse as pod\(yaml: line \d+/);
});

test('a static pod of a worker: its mirror comes back, and it goes with its file', async () => {
  const out = await type('nodes', "kubectl run web --image=nginx:1.29 --dry-run=client -o yaml | ssh node01 'sudo tee /etc/kubernetes/manifests/web.yaml' > /dev/null", 'sleep 8', 'kubectl get pods --no-headers', 'kubectl delete pod web-node01', 'kubectl get pods --no-headers', 'ssh node01 sudo rm /etc/kubernetes/manifests/web.yaml', 'sleep 6', 'kubectl get pods');
  assert.match(out[2], /^web-node01 +1\/1 +Running/); assert.match(out[4], /^web-node01 +1\/1 +Running/); assert.match(out[7], /No resources found/);
});

test('what containers are on a node shows in crictl, ps and the logs, and a killed one starts again', async () => {
  const out = await type('nodes', 'kubectl run web --image=nginx:1.29 --overrides=\'{"spec":{"nodeName":"node01"}}\'', 'sleep 4', 'ssh node01 sudo crictl ps', 'ssh node01 crictl ps', 'ssh node01 ps -e -o args', 'ssh node01 sudo ls /var/log/pods', 'ssh node01 sudo crictl images', 'ssh node01 sudo crictl pull nginx:0.1', 'ssh node01 "sudo kill -9 \\$(pgrep -f \'nginx: master\')"', 'sleep 5', 'kubectl get pod web --no-headers', 'ssh node01 sudo ss -ltn');
  assert.match(out[2], /Running +web +0 .*web +default/); assert.match(out[3], /^FATA.*permission denied/); assert.match(out[4], /^nginx: master process/m); assert.match(out[5], /^default_web_/m); assert.match(out[6], /nginx +1\.29/); assert.match(out[7], /not found/);
  assert.match(out[10], /1\/1 +Running +1 /); assert.match(out[11], /:10250/);
});

const ETCD = '--endpoints=https://127.0.0.1:2379 --cacert=/etc/kubernetes/pki/etcd/ca.crt --cert=/etc/kubernetes/pki/etcd/server.crt --key=/etc/kubernetes/pki/etcd/server.key';
test('etcd: a snapshot brings back what was deleted, once etcd reads the directory it was restored to', async () => {
  const out = await type('nodes', 'kubectl create deployment web --image=nginx:1.29', 'sleep 3', on('cp01', `etcdctl ${ETCD} snapshot save /opt/snap.db`), on('cp01', 'etcdutl snapshot status /opt/snap.db -w table'), 'kubectl delete deployment web', 'kubectl create ns later', 'sleep 3',
    on('cp01', 'etcdutl snapshot restore /opt/snap.db --data-dir /var/lib/etcd'), on('cp01', 'etcdutl snapshot restore /opt/snap.db --data-dir /var/lib/etcd-new'), 'kubectl get deploy', on('cp01', `sed -i 's,path: /var/lib/etcd$,path: /var/lib/etcd-new,' ${MANIFEST}/etcd.yaml`), 'sleep 20', 'kubectl get deploy web --no-headers', 'kubectl get ns');
  assert.match(out[2], /Snapshot saved at \/opt\/snap\.db/); assert.match(out[3], /\| +HASH +\| REVISION \| TOTAL KEYS \| TOTAL SIZE \|/); assert.match(out[7], /not empty/); assert.match(out[9], /No resources/);
  assert.match(out[12], /1\/1/); assert.doesNotMatch(out[13], /later/);
  const bare = await type('nodes', on('cp01', 'etcdctl snapshot save /opt/a.db'), on('cp01', `etcdctl ${ETCD.replace(/--cacert=\S+/, '')} member list`), on('cp01', `etcdctl ${ETCD} member list`), 'ssh cp01 sudo etcdctl snapshot restore /opt/a.db');
  assert.match(bare[0], /Error: context deadline exceeded/); assert.match(bare[1], /certificate signed by unknown authority/); assert.match(bare[2], /started, cp01, https:\/\/192\.168\.1\.30:2380/); assert.match(bare[3], /unknown command "restore"/);
});

test('etcdctl in the container of etcd needs the certificates too, and sees only what is laid into it', async () => {
  const inside = 'kubectl -n kube-system exec etcd-cp01 --', certs = ETCD.replace(/--endpoints=\S+ /, '');
  const out = await type('nodes', `${inside} etcdctl version`, `${inside} etcdctl endpoint health`, `${inside} etcdctl ${certs} endpoint health`, `${inside} etcdctl ${certs} snapshot save /var/lib/etcd/a.db`, 'ssh cp01 sudo etcdutl snapshot status /var/lib/etcd/a.db', `${inside} etcdctl ${certs} snapshot save /tmp/b.db`, 'ssh cp01 ls /tmp/b.db', `${inside} etcdctl --cacert=/etc/kubernetes/pki/ca.crt endpoint health`, `${inside} sh`);
  assert.match(out[0], /etcdctl version: 3\.7\.0\nAPI version: 3\.7/); assert.match(out[1], /unhealthy cluster/); assert.match(out[2], /is healthy/); assert.match(out[3], /Snapshot saved at \/var\/lib\/etcd\/a\.db/); assert.match(out[4], /MB/);
  assert.match(out[5], /Snapshot saved/); assert.match(out[6], /No such file/); assert.match(out[7], /open \/etc\/kubernetes\/pki\/ca\.crt: no such file/); assert.match(out[8], /executable file not found/);
  assert.match((await type(true, `${inside} etcdctl endpoint health`))[0], /使えません/);
});

test('what a program wrote to standard error is told from the rest on its node; a web server has its workers there', async () => {
  const at = name => `--overrides='{"spec":{"nodeName":"node01"}}'`, out = await type('nodes', `kubectl run talk --image=busybox:1.37 ${at()} -- sh -c 'echo one; echo two >&2; sleep 9999'`, `kubectl run web --image=nginx:1.29 ${at()}`, 'sleep 4', "ssh node01 'sudo cat /var/log/pods/default_talk*/talk/0.log'", "ssh node01 'sudo crictl logs $(sudo crictl ps -q --name talk) 2>/dev/null'", 'kubectl logs talk', 'ssh node01 pgrep -a nginx', 'ssh node01 pkill -o -9 nginx; ssh node01 sudo pkill -o -9 nginx', 'sleep 3', 'ssh node01 pgrep -c nginx',
    'kubectl debug web -it --image=busybox:1.37 -- ps', "ssh node01 'sudo cat /sys/class/dmi/id/product_uuid; ls -d /var/backups'");
  assert.match(out[3], /stdout F one\n.*stderr F two\n/); assert.equal(out[4], 'one\n'); assert.match(out[5], /^one\ntwo\n/); assert.match(out[6], /master process[^]*worker process\n[^]*worker process\n/); assert.equal(out[9], '3\n');
  assert.match(out[10], /^ +1 root +0:00 ps$/m); assert.match(out[11], /^[\da-f]{8}-[\da-f-]{27}\n\/var\/backups/);
});

// What a node needs before kubeadm, as the documentation has it.
const PREPARE = `swapoff -a
echo net.ipv4.ip_forward=1 > /etc/sysctl.d/k8s.conf; sysctl --system > /dev/null
apt-get update -qq; apt-get install -y -qq containerd > /dev/null
mkdir -p /etc/containerd /etc/apt/keyrings; containerd config default | sed 's/SystemdCgroup = false/SystemdCgroup = true/' > /etc/containerd/config.toml; systemctl restart containerd
curl -fsSL https://pkgs.k8s.io/core:/stable:/v1.37/deb/Release.key | gpg --dearmor -o /etc/apt/keyrings/kubernetes-apt-keyring.gpg
echo 'deb [signed-by=/etc/apt/keyrings/kubernetes-apt-keyring.gpg] https://pkgs.k8s.io/core:/stable:/v1.37/deb/ /' > /etc/apt/sources.list.d/kubernetes.list
apt-get update -qq; apt-get install -y -qq kubelet kubeadm kubectl > /dev/null; apt-mark hold kubelet kubeadm kubectl`;
const CONFIG = 'mkdir -p ~/.kube; ssh cp01 sudo cat /etc/kubernetes/admin.conf > ~/.kube/config';

test('kubeadm makes a cluster of bare computers, takes one in, and takes it apart', async () => {
  const out = await type('bare', 'kubectl get nodes', 'ssh cp01 kubeadm version', on('cp01', PREPARE), on('node01', PREPARE), 'ssh cp01 sudo kubeadm init --pod-network-cidr=10.244.0.0/16', CONFIG, 'kubectl get nodes --no-headers', 'kubectl get pods -n kube-system --no-headers',
    'sudo practice-cluster manifest calico | kubectl apply -f -', 'ssh node01 sudo $(ssh cp01 sudo kubeadm token create --print-join-command)', 'sleep 15', 'kubectl get nodes --no-headers', 'kubectl get pods -n kube-system --no-headers', 'ssh node01 sudo kubeadm reset -f', 'sleep 50', 'kubectl get nodes --no-headers', 'kubectl delete node node01', 'ssh cp01 sudo kubeadm reset -f', 'kubectl get nodes');
  assert.match(out[0], /localhost:8080 was refused/); assert.match(out[1], /command not found/); assert.match(out[2], /kubelet set on hold/);
  assert.match(out[4], /Your Kubernetes control-plane has initialized successfully!/);
  assert.match(out[6], /^cp01 +NotReady +control-plane +\d+s +v1\.37\.0\n$/); assert.match(out[7], /coredns\S+ +0\/1 +Pending/);
  assert.match(out[9], /This node has joined the cluster:/); assert.match(out[11], /cp01 +Ready[^]*node01 +Ready/); assert.doesNotMatch(out[12], /Pending|ContainerCreating/);
  assert.match(out[15], /node01 +NotReady/); assert.match(out[16], /deleted/); assert.match(out[18], /was refused/);
});

test('kubeadm says what is missing before it starts, and what is left when it could not finish', async () => {
  const half = PREPARE.split('\n').slice(2).join('\n'), out = await type('bare', on('cp01', half), 'ssh cp01 sudo systemctl stop containerd', 'ssh cp01 sudo kubeadm init', 'ssh cp01 sudo systemctl start containerd', 'ssh cp01 sudo kubeadm init', 'ssh cp01 sudo sysctl -w net.ipv4.ip_forward=1', 'ssh cp01 sudo kubeadm init', 'ssh cp01 sudo journalctl -u kubelet --no-pager', 'ssh cp01 sudo swapoff -a', 'ssh cp01 sudo kubeadm init', 'ssh cp01 kubeadm init --dry-run');
  assert.match(out[2], /failed to create new CRI runtime service/); assert.match(out[4], /WARNING Swap[^]*ERROR FileContent--proc-sys-net-ipv4-ip_forward/);
  assert.match(out[6], /The kubelet is not healthy after 4m0/); assert.match(out[7], /running with swap on is not supported/);
  assert.match(out[9], /ERROR FileAvailable--etc-kubernetes-manifests-kube-apiserver\.yaml/); assert.match(out[10], /使えません/);
});

test('a second control plane joins with the certificate key; a wrong token or hash is refused', async () => {
  const hosts = `${PREPARE}\necho 192.168.1.30 k8s-api.example.lan >> /etc/hosts`, HASH = '--discovery-token-ca-cert-hash';
  const out = await type('bare', on('cp01', hosts), on('node01', hosts), 'ssh cp01 sudo kubeadm init --control-plane-endpoint=k8s-api.example.lan:6443 --pod-network-cidr=10.244.0.0/16 --token abcdef.0123456789abcdef > /dev/null', CONFIG,
    `ssh node01 sudo kubeadm join k8s-api.example.lan:6443 --token zzzzzz.0123456789abcdef ${HASH} sha256:1`, `ssh node01 sudo kubeadm join k8s-api.example.lan:6443 --token abcdef.0123456789abcdef ${HASH} sha256:1`,
    "KEY=$(ssh cp01 sudo kubeadm init phase upload-certs --upload-certs | tail -1)", 'ssh node01 sudo $(ssh cp01 sudo kubeadm token create --print-join-command --certificate-key $KEY)', 'sleep 10', 'ssh cp01 kubeadm token list', 'ssh node01 sudo kubectl --kubeconfig /etc/kubernetes/admin.conf get nodes --no-headers', 'ssh node01 sudo kubectl --kubeconfig /etc/kubernetes/admin.conf get pods -n kube-system --no-headers', "ssh cp01 'cd /etc/kubernetes; sudo sed -n s/^.*server:.//p admin.conf controller-manager.conf scheduler.conf'");
  assert.match(out[4], /could not find a JWS signature/); assert.match(out[5], /none of the public keys/); assert.match(out[7], /a new control plane instance was created/);
  assert.match(out[9], /permission denied/); assert.match(out[10], /node01 +NotReady +control-plane/); assert.match(out[11], /etcd-node01 +1\/1 +Running/);
  // The scheduler and the controllers go to their own computer's API server, not by the common name.
  assert.equal(out[12], 'https://k8s-api.example.lan:6443\nhttps://192.168.1.30:6443\nhttps://192.168.1.30:6443\n');
});

test('who a pod sees behind a NodePort: the node, by the address of its way to the pod', async () => {
  const make = `kubectl run web --image=nginx:1.29 --overrides='{"spec":{"nodeName":"node01"}}'; kubectl expose pod web --type=NodePort --port=80; sleep 4; kubectl patch svc web -p '{"spec":{"ports":[{"port":80,"nodePort":30080}]}}'`, ask = 'curl -s -o /dev/null http://192.168.1.31:30080; curl -s -o /dev/null http://192.168.1.32:30080; kubectl logs web --tail=2 | cut -d" " -f1';
  const out = await type('nodes', make, ask, 'sudo practice-cluster cni flannel; sleep 5', ask, `kubectl patch svc web -p '{"spec":{"externalTrafficPolicy":"Local"}}'`, 'curl -s -o /dev/null http://192.168.1.31:30080; kubectl logs web --tail=1 | cut -d" " -f1');
  assert.equal(out[1], '192.168.1.31\n10.244.2.0\n'); assert.equal(out[3], '10.244.1.1\n10.244.2.0\n'); assert.equal(out[5], '192.168.1.10\n');
});

test('the uploaded certificates are gone after two hours, and a token when its time is up', async () => {
  const out = await type('nodes', 'ssh cp01 sudo kubeadm init phase upload-certs --upload-certs', 'ssh cp01 sudo kubeadm token create --ttl 1h', 'sleep 3500', 'kubectl -n kube-system get secrets --no-headers', 'sleep 4000', 'kubectl -n kube-system get secrets');
  assert.match(out[3], /bootstrap-token-[^]*kubeadm-certs/); assert.match(out[5], /No resources found/);
});

test('certificates run out and are renewed', async () => {
  const { sh, host } = await openScript(await clusterWorld('pc01', 'nodes')), run = async (...lines) => (await runLines(sh, host, lines)).map(r => r.out);
  const out = await run('sudo practice-cluster certs-expired', 'kubectl get nodes', 'ssh cp01 sudo kubeadm certs check-expiration', 'ssh cp01 sudo kubeadm certs renew all', 'sleep 5', 'kubectl get nodes --no-headers', 'ssh cp01 sudo kubeadm certs check-expiration');
  assert.match(out[1], /certificate has expired/); assert.match(line(out[2], 'apiserver '), /<invalid>/); assert.match(out[3], /Done renewing certificates/); assert.match(out[5], /^cp01 +Ready/); assert.match(line(out[6], 'apiserver '), /364d|365d/);
});

test('from one version to the next: kubeadm first, then the control plane, then each kubelet', async () => {
  const up = name => `sed -i s/v1.36/v1.37/ /etc/apt/sources.list.d/kubernetes.list; apt-get update -qq; apt-mark unhold ${name}; apt-get install -y -qq ${name}='1.37.0-*'; apt-mark hold ${name}`;
  const out = await type('old', 'kubectl get nodes --no-headers', 'ssh cp01 sudo kubeadm upgrade apply v1.37.0 -y', on('cp01', up('kubeadm')), 'ssh cp01 apt-cache madison kubeadm', 'ssh cp01 sudo kubeadm upgrade plan', 'ssh cp01 sudo kubeadm upgrade apply v1.37.0 -y', 'kubectl version', 'kubectl get node cp01 --no-headers', on('cp01', up('kubelet')), 'kubectl get node cp01 --no-headers', 'ssh cp01 sudo systemctl restart kubelet', 'sleep 2', 'kubectl get node cp01 --no-headers', 'kubectl get pod kube-apiserver-cp01 -n kube-system -o jsonpath={.spec.containers[0].image}', on('node01', up('kubeadm')), 'ssh node01 sudo kubeadm upgrade node');
  assert.equal(out[0].match(/v1\.36\.2/g).length, 3); assert.match(out[1], /higher than the kubeadm minor release \(37 > 36\)/); assert.match(out[3], /kubeadm \| 1\.37\.0-1\.1 \| https:\/\/pkgs\.k8s\.io\/core:\/stable:\/v1\.37\/deb {2}Packages/);
  assert.match(out[4], /kubeadm upgrade apply v1\.37\.0/); assert.match(out[5], /SUCCESS! Your cluster was upgraded to "v1\.37\.0"/); assert.match(out[6], /Server Version: v1\.37\.0/);
  assert.match(out[7], /v1\.36\.2/); assert.match(out[9], /v1\.36\.2/); assert.match(out[12], /v1\.37\.0/); assert.match(out[13], /kube-apiserver:v1\.37\.0/); assert.match(out[15], /successfully upgraded!/);
});

test('the images that a kubeadm brings, and etcd that goes up with the control plane; a package on hold only when told so', async () => {
  const newer = 'sed -i s/v1.36/v1.37/ /etc/apt/sources.list.d/kubernetes.list; apt-get update -qq';
  const out = await type('old', 'ssh cp01 sudo kubeadm config images list', 'ssh cp01 sudo kubeadm upgrade plan', on('cp01', `${newer}; apt-get install -y kubeadm=1.37.0-1.1`), on('cp01', 'apt-get install -y --allow-change-held-packages kubeadm=1.37.0-1.1; apt-mark showhold'), 'ssh cp01 sudo kubeadm config images list', 'ssh cp01 sudo kubeadm upgrade plan', 'ssh cp01 sudo kubeadm upgrade apply -y v1.37.0', "kubectl -n kube-system get pod etcd-cp01 -o jsonpath='{.spec.containers[0].image}'");
  assert.match(out[0], /etcd:3\.6\.8-0/); assert.match(out[1], /remote version is much newer: v1\.37\.0; falling back to: stable-1\.36[^]*up-to-date/); assert.match(out[2], /E: Held packages were changed/);
  assert.match(out[3], /The following held packages will be changed:\n {2}kubeadm[^]*Setting up kubeadm \(1\.37\.0-1\.1\)[^]*\nkubeadm\n/); assert.match(out[4], /pause:3\.10\.2\n.*etcd:3\.7\.0-0/); assert.match(out[5], /etcd +cp01 +3\.6\.8-0 +3\.7\.0-0/);
  assert.match(out[6], /Component "etcd" upgraded successfully!/); assert.equal(out[7], 'registry.k8s.io/etcd:3.7.0-0');
});

// Docker's own image building, on pc01 beside the cluster.
const DOCKER = 'sudo apt-get update -qq; sudo apt-get install -y -qq docker.io > /dev/null; sudo chmod 666 /run/docker.sock';
const file = (path, text) => ({ run: `cat > ${path} <<'EOF'\n${text}\nEOF` });
test('docker build: layers, what is cached, and a container of the new image', async () => {
  const out = await type(true, DOCKER, 'mkdir web; echo "<h1>one</h1>" > web/index.html', file('web/Dockerfile', 'FROM nginx:1.29\nRUN echo built > /built\nCOPY index.html /usr/share/nginx/html/\nLABEL team=shop'), 'docker build -t web:1.0 web', 'docker build -t web:1.0 web', 'echo "<h1>two</h1>" > web/index.html; docker build -t web:1.1 web',
    'docker run -d --name web -p 8080:80 web:1.1', 'curl -s localhost:8080', 'docker exec web cat /built', 'docker images --format "{{.Repository}}:{{.Tag}}"', 'docker history web:1.1', "docker inspect -f '{{json .Config}}' web:1.1", 'docker build -t bad -f nothing web', file('web/D', 'FROM alpine\nCOPY no.txt /\n'), 'docker build -f web/D web', file('web/D', 'FROM alpine\nRUN nosuch\n'), 'docker build -f web/D web');
  assert.match(out[3], /\[\+\] Building .*FINISHED/); assert.doesNotMatch(out[3], /CACHED/); assert.match(out[3], /naming to docker\.io\/library\/web:1\.0/);
  assert.match(out[4], /CACHED \[2\/3\] RUN[^]*CACHED \[3\/3\] COPY/); assert.match(out[5], /CACHED \[2\/3\] RUN[^]*=> \[3\/3\] COPY/);
  assert.equal(out[7], '<h1>two</h1>\n'); assert.equal(out[8], 'built\n'); assert.equal(out[9], 'web:1.0\nweb:1.1\n'); assert.match(out[10], /COPY index\.html .*# bui/); assert.match(out[11], /"Labels":\{"team":"shop"\}/);
  assert.match(out[12], /failed to read dockerfile: open nothing: no such file or directory/); assert.match(out[14], /"\/no\.txt": not found/); assert.match(out[16], /process "\/bin\/sh -c nosuch" did not complete successfully: exit code: 127/);
});

test('docker build in stages; what is pushed the cluster can run', async () => {
  const GO = 'package main\n\nimport ("fmt"; "net/http")\n\nfunc main() {\n\thttp.HandleFunc("/", func(w http.ResponseWriter, r *http.Request) { fmt.Fprintln(w, "hello") })\n\thttp.ListenAndServe(":8080", nil)\n}', IMAGE = 'registry.example.com/shop/app:1.0';
  const out = await type(true, DOCKER, 'mkdir app; cd app; echo "module shop/app" > go.mod', file('main.go', GO), file('Dockerfile', 'FROM golang:1.26-alpine AS build\nWORKDIR /src\nCOPY . .\nRUN go build -o /out/app .\nFROM alpine:3.22\nARG VERSION=dev\nENV APP_VERSION=$VERSION\nRUN adduser -D me\nCOPY --from=build /out/app /usr/local/bin/app\nUSER me\nEXPOSE 8080\nENTRYPOINT ["app"]'), `docker build -t ${IMAGE} --build-arg VERSION=7 .`, 'docker images', `kubectl run early --image=${IMAGE}`, 'sleep 3', 'kubectl get pod early --no-headers', `docker push ${IMAGE}`, `docker push ${IMAGE}`, 'docker tag registry.example.com/shop/app:1.0 app; docker push app',
    `kubectl create deployment app --image=${IMAGE} --replicas=2`, 'kubectl expose deployment app --port=80 --target-port=8080', 'sleep 5', 'kubectl run t --rm -i --image=busybox:1.37 --restart=Never -- wget -qO- app', 'kubectl exec deploy/app -- env', `docker rmi ${IMAGE} app; docker run -d ${IMAGE}; docker ps`);
  assert.match(out[4], /\[build 4\/4\] RUN go build[^]*\[stage-1 3\/3\] COPY --from=build/); assert.match(out[5], /shop\/app:1\.0 .* 2\d(\.\d)?MB/);
  assert.match(out[8], /ErrImagePull|ImagePullBackOff/); assert.match(out[9], /: Pushed\n1\.0: digest: sha256:/); assert.match(out[10], /Layer already exists/); assert.match(out[11], /push access denied/);
  assert.match(out[15], /^hello\n/); assert.match(out[16], /APP_VERSION=7/); assert.match(out[17], /Downloaded newer image[^]*"app"/);
});

test('an image by its digest; a user by name is no proof of not being root', async () => {
  const A = 'registry.example.com/a', build = (n, more) => `mkdir -p a; printf 'FROM alpine:3.22\nRUN adduser -D app\nRUN echo ${n} > /n\nUSER app\nCMD ["sleep","3600"]\n' > a/Dockerfile; docker build -q -t ${A}:1 a > /dev/null; ${more}`;
  const sure = where => `printf 'apiVersion: v1\nkind: Pod\nmetadata: {name: ${where}}\nspec:\n${where === 'pod' ? '  securityContext: {runAsNonRoot: true}\n' : ''}  containers:\n  - name: a\n    image: ${A}:1\n${where === 'box' ? '    securityContext: {runAsNonRoot: true}\n' : ''}' | kubectl apply -f -`;
  const out = await type(true, DOCKER, `D=$(docker pull nginx:1.29 | awk '/^Digest/ {print $2}')`, build('one', `P=$(docker push ${A}:1 | awk '/digest/ {print $3}')`), build('two', `docker push ${A}:1 > /dev/null`), 'kubectl run n --image=nginx@$D; kubectl run old --image=registry.example.com/a@$P; kubectl run none --image=nginx@${D%?????}00000', sure('pod'), sure('box'), 'sleep 6', "kubectl get pods --no-headers | awk '{print $1, $3}'", 'kubectl exec old -- cat /n', 'kubectl describe pod pod | grep -c "image has non-numeric user (app), cannot verify user is non-root"', 'kubectl exec n -- nginx -v');
  assert.equal(out[8], 'box CreateContainerConfigError\nn Running\nnone ImagePullBackOff\nold Running\npod CreateContainerConfigError\n');
  assert.equal(out[9], 'one\n'); assert.equal(out[10], '1\n'); assert.match(out[11], /nginx\/1\.29/);
});

test('what the parts of the cluster ask for shows on the nodes', async () => {
  const text = await last('kubectl describe node node01; kubectl -n kube-system get deploy coredns -o jsonpath={.spec.template.spec.containers[0].resources}');
  assert.match(text, /^  Namespace {19}Name +CPU Requests +CPU Limits +Memory Requests +Memory Limits +Age\n/m); assert.match(text, /coredns-\S+ +100m \(5%\) +0 \(0%\) +70Mi \(1%\) +170Mi \(4%\) +12d/);
  assert.match(text, /Allocated resources:\n  \(Total limits may be over 100 percent, i\.e\., overcommitted\.\)\n  Resource           Requests   Limits\n  --------           --------   ------\n  cpu                100m \(5%\)  0 \(0%\)\n  memory             70Mi \(1%\)  170Mi \(4%\)\n  ephemeral-storage  0 \(0%\)     0 \(0%\)\n/); assert.match(text, /\{"limits":\{"memory":"170Mi"\},"requests":\{"cpu":"100m","memory":"70Mi"\}\}$/);
});

test('a lab may set up each of the computers, and begin on one of them', async () => {
  const host = new ScriptHost(), run = await openLab({ title: '-', cluster: 'nodes', machine: 'cp01', setup: { pc01: 'kubectl create ns shop > /dev/null', cp01: `mv ${MANIFEST}/kube-scheduler.yaml /root/`, node01: 'systemctl stop kubelet' }, tasks: [{ ask: '-', hint: '-', answer: 'sudo mv /root/kube-scheduler.yaml /etc/kubernetes/manifests/', check: { state: `test -f ${MANIFEST}/kube-scheduler.yaml`, on: 'cp01' }, done: '-' }] }, host);
  run.before(run.sh);
  const [first, second] = await runLines(run.sh, host, ['hostname', 'kubectl get ns shop --no-headers']);
  assert.equal(first.out, 'cp01\n'); assert.match(second.out, /Active/);
  assert.equal(await run.after('ls', run.sh, ''), false);
  await runLines(run.sh, host, ['sudo mv /root/kube-scheduler.yaml /etc/kubernetes/manifests/']);
  assert.equal(await run.after('sudo mv', run.sh, ''), true);
});

test('containerd does not start with a short name among the plugins it is to leave out', async () => {
  const config = '/etc/containerd/config.toml', out = await type('nodes', on('node01', `sed -i "s/^disabled_plugins.*/disabled_plugins = ['cri']/" ${config}; systemctl restart containerd; systemctl is-active containerd; journalctl -u containerd --no-pager | tail -5; crictl ps`), on('node01', `sed -i '/^version/d' ${config}; systemctl restart containerd; systemctl is-active containerd; crictl ps`));
  assert.match(out[0], /^failed$/m); assert.match(out[0], /containerd: invalid disabled plugin URI "cri" expect io\.containerd\.x\.vx/); assert.match(out[0], /Main process exited/); assert.match(out[0], /connection refused/);
  assert.match(out[1], /^active$/m); assert.match(out[1], /unknown service runtime\.v1\.RuntimeService/);
});

test('the scheduler and the controllers go on with the certificate they started with, until they start anew', async () => {
  const plane = 'kubectl get pods -n kube-system -l tier=control-plane --no-headers', log = 'kubectl logs -n kube-system kube-scheduler-cp01';
  const out = await type('nodes', 'sudo practice-cluster certs-expired', 'sleep 40', 'ssh cp01 "sudo crictl logs $(ssh cp01 sudo crictl ps -q --name sched) 2>&1"', 'ssh cp01 sudo kubeadm certs renew all', 'sleep 60', plane, log, 'kubectl create deploy web --image=nginx:1.29', 'sleep 10', 'kubectl get deploy web --no-headers',
    'ssh cp01 "sudo crictl rm $(ssh cp01 sudo crictl ps -q --name sched)"', `ssh cp01 'sudo crictl rm -f $(sudo crictl ps -q --name "sched|manager")'`, 'ssh cp01 sudo crictl ps -a --name sched', 'sleep 30', plane, log, 'kubectl get deploy web --no-headers');
  assert.match(out[2], /x509: certificate has expired or is not yet valid: current time 2027-01-18T\S+ is after/); assert.doesNotMatch(out[2], /acquired lease/);
  assert.match(line(out[5], 'scheduler'), /0\/1 +Running +1 /); assert.match(line(out[5], 'controller'), /1\/1 +Running +1 /); assert.match(line(out[5], 'apiserver'), /1\/1 +Running +0 /);
  assert.match(out[6], /error retrieving resource lock kube-system\/kube-scheduler: Unauthorized$/m); assert.match(out[9], /0\/1 +0 +0/);
  assert.match(out[10], /^FATA.*is running, please stop it first/); assert.equal(out[11].trim().split('\n').length, 2); assert.doesNotMatch(out[12], /kube-scheduler +1 /);
  assert.match(line(out[14], 'scheduler'), /1\/1 +Running +2 /); assert.match(out[15], /acquired lease/); assert.match(out[16], /1\/1 +1 +1/);
});

test('one certificate that has run out stops only the scheduler, and one renewed before it starts is the one it reads', async () => {
  const stop = `ssh cp01 sudo mv ${MANIFEST}/kube-scheduler.yaml /tmp/`, back = `ssh cp01 sudo mv /tmp/kube-scheduler.yaml ${MANIFEST}/`;
  const out = await type('nodes', 'sudo practice-cluster certs-expired scheduler.conf', 'sleep 40', 'kubectl run a --image=nginx:1.29', 'sleep 20', 'kubectl get pod a --no-headers', stop, 'sleep 10', back, 'ssh cp01 sudo kubeadm certs renew scheduler.conf', 'sleep 40', 'kubectl get pod a --no-headers', 'kubectl get pod -n kube-system kube-scheduler-cp01 --no-headers');
  assert.match(out[4], /Pending/); assert.match(out[10], /Running/); assert.match(out[11], /1\/1 +Running +0 /);
});

test('a node that is short of memory puts out first what uses more than it asked for, then what matters least', async () => {
  const pod = (name, memory, asked, more = '') => `kubectl run ${name} --image=registry.example.com/hog:1.0 --env=MEMORY=${memory} --overrides='{"spec":{"nodeName":"node01"${more},"containers":[{"name":"${name}","image":"registry.example.com/hog:1.0","env":[{"name":"MEMORY","value":"${memory}"}],"resources":{"requests":{"memory":"${asked}"}}}]}}'`;
  const out = await type('nodes', 'kubectl create priorityclass high --value=1000', pod('within', '100Mi', '200Mi'), pod('over', '120Mi', '100Mi'), pod('far', '300Mi', '100Mi'), pod('dear', '400Mi', '100Mi', ',"priorityClassName":"high"'), 'sleep 5', on('node01', "printf 'evictionHard:\\n  memory.available: 3900Mi\\n' >> /var/lib/kubelet/config.yaml; systemctl restart kubelet"), 'sleep 60', "kubectl get events --field-selector reason=Evicted -o jsonpath='{range .items[*]}{.firstTimestamp} {.involvedObject.name}{\"\\n\"}{end}' | sort", 'kubectl describe pod far');
  assert.deepEqual(out[8].trim().split('\n').map(one => one.split(' ')[1]), ['far', 'over', 'dear', 'within']);
  assert.match(out[9], /Container far was using 307200Ki, request is 100Mi, has larger consumption of memory/);
});

test('a node is changed like any other object', async () => {
  const out = await type('nodes', `kubectl patch node node01 -p '{"spec":{"unschedulable":true}}'`, 'kubectl get node node01 --no-headers', `kubectl patch node node01 -p '{"spec":{"unschedulable":false,"taints":[{"key":"a","value":"b","effect":"NoSchedule"}]}}'`, 'kubectl describe node node01 | grep Taints', `KUBE_EDITOR='sed -i s/NoSchedule/NoSched/' kubectl edit node node01`, `KUBE_EDITOR='sed -i /^\\ \\ taints/,/value:.b/d' kubectl edit node node01`, 'kubectl get node node01 -o jsonpath={.spec.taints}', 'kubectl get node node02 -o yaml > n.yaml; sed -i s/^\\ \\ labels:/"&\\n    disk: ssd"/ n.yaml; kubectl apply -f n.yaml', 'kubectl get node -l disk=ssd --no-headers', `kubectl patch node node01 -p '{"spec":{"nope":1}}'`, "sed -i 's/name: node02/name: node09/' n.yaml; kubectl create -f n.yaml");
  assert.equal(out[0], 'node/node01 patched\n'); assert.match(out[1], /SchedulingDisabled/); assert.match(out[3], /a=b:NoSchedule/);
  assert.match(out[4], /The Node "node01" is invalid: spec\.taints\[0\]\.effect: Unsupported value: "NoSched"/); assert.match(out[5], /node\/node01 edited/); assert.equal(out[6], ''); assert.match(out[7], /node\/node02 configured/); assert.match(out[8], /^node02 +Ready/);
  assert.match(out[9], /unknown field "spec\.nope"/); assert.match(out[10], /練習用の環境ではできません/);
});

test('each kubeadm brings its own CoreDNS', async () => {
  assert.match(await last('ssh cp01 kubeadm config images list'), /coredns\/coredns:v1\.14\.6/);
  const old = await type('old', 'kubectl -n kube-system get deploy coredns -o wide --no-headers', 'ssh cp01 kubeadm config images list');
  assert.match(old[0], /coredns:v1\.14\.2/); assert.match(old[1], /coredns:v1\.14\.2/);
});
