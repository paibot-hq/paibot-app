# 練習用クラスタで使えるもの

授業を書く人のための一覧。土台は `scripts/infra/containers/write.md`。家族ごとに節がある。

## どの種類にも共通（kubectl.ts・manifest.ts・merge.ts・selector.ts・quantity.ts）

- `-l`: `=`・`==`・`!=`・`in (…)`・`notin (…)`・`key`・`!key`・`>`・`<` をコンマでつなぐ。`get`・`describe`・`logs`・`label`・`delete`・`set`・`drain --pod-selector` など全部同じ。書き方の間違いは `unable to parse requirement: …`
- `apply` は「前に書いたもの・今のファイル・実物」の3つを見比べる。ファイルから消した項目とラベルは消え、手で足したラベルや `scale` した数（ファイルに書いていないとき）は残る。同じファイルなら `unchanged`。`run`・`create` で作った物への最初の `apply` には、`last-applied-configuration annotation` が無いという Warning が出る（本物と同じ）
- Pod は、`apply`・`edit`・`patch`・`set image` でイメージとラベルだけ変えられる。イメージを変えるとコンテナが作り直されて `RESTARTS` が1増える（取得できずに待っていたものは0のまま）。ほかの項目は `spec: Forbidden: pod updates may not change fields…`。`replace --force -f`・`apply --force -f` は消して作り直す（`sleep` だけの Pod は消えるまで30秒）
- 量は本物の形に直って入る: `0.5`→`500m`、`1000m`→`1`、`1024Mi`→`1Gi`、`1.5Gi`→`1536Mi`。だからファイルに `0.5` と書いてあると、2回目の `apply` も `configured` になる（本物と同じ）。`check.state` では直った形とくらべる
- 型の間違いは断る: ラベル・`args`・`env` の `value`・ConfigMap の `data` に数や true/false、`containerPort: "80"`（`json: cannot unmarshal number into Go struct field …`）。ラベルの値の空白や日本語も断る
- `kubectl run`・`expose` の `--overrides='JSON'`（`--override-type=merge|strategic`。merge では `containers` が丸ごと置きかわる）。`metadata.generation` は `spec` が変わるたびに増える
- 1つの Pod で同じポートを使うサーバーが2つあると、あとから始まったほうが `Address already in use` で落ちる（`CrashLoopBackOff`）。`kubectl debug --target` の `ps` には nginx の master と worker、httpd の4つが出る
- イメージはダイジェスト（`nginx@sha256:…`、`registry.example.com/…@sha256:…`）でも指定できる。クラスタだけにあるイメージ（hello・redis など）はタグだけ
- `-o jsonpath`・`custom-columns`・`--sort-by`: `.a.b`・`[0]`・`[-1:]`・`[0:2]`・`[*]`・`['a','b']`・`..image`（どこにあっても）・`[?(@.a=="b")]`（`!=`・`<`・`>`・`>=`・`<=` と、`[?(@.a)]` も）。読めない書き方は日本語で断る。`custom-columns` のリストは本物と同じ `[ReadWriteOnce]`
- `logs`: `-c`・`-p`・`-f`（いくつでもいっしょに。5つをこえると `--max-log-requests` が要る）・`--tail`・`--since=10s`・`--since-time`・`--timestamps`・`--prefix`・`--all-containers`・`--all-pods`・`--ignore-errors`・`-l`。`deployment/名前` で Pod が2つ以上あると、先に `Found 3 pods, using pod/…` が標準エラーに出る
- `delete`: `--field-selector status.phase=Failed`・`-l`・`--all`・`--ignore-not-found`・`-o name`・`--dry-run`。無い名前が混ざっていても、ある物は消える（NotFound は最後に出る）
- `replace -f` はファイルのとおりに置きかえる。ファイルに無いラベルと注釈は、`last-applied-configuration` も含めて消える（コントローラーが書く注釈は残る）。`last-applied-configuration` は `-o yaml` で `: |` と次の行の JSON の2行になる
- Node も `patch`・`edit`・`apply`・`replace` で変えられる（ラベル・taint・`unschedulable`）。`create` で足すことはできない
- イベントのうち、スケジューラーが書くもの（`Scheduled`・`FailedScheduling`）は `eventTime` だけで、`lastTimestamp` は空。`--sort-by=.lastTimestamp` では先頭に集まる
- `describe node` の `Allocated resources` には requests と limits の列があり、`ephemeral-storage` などの行も出る
- `edit` は `KUBE_EDITOR="sed -i 's/a/b/'"` のように引数や引用符のあるエディターも使える。`apply view-last-applied|edit-last-applied|set-last-applied`（注釈だけが変わり、物は変わらない）
- `patch`・`edit` の `--subresource=resize`: 動いている Pod の cpu と memory だけを、再起動なしで変える（QoS が変わる変更と、ノードの空きをこえる変更はできない）
- `memory: 400m` は `Warning: … fractional byte value "400m" is invalid, must be an integer` を出して通る
- `get apiservices`・`get leases -n kube-system|kube-node-lease` は見るだけ（作る・消すは断る）。`version -o yaml|json`
- `--dry-run` は `apply`・`create`・`run`・`expose`・`delete`・`scale`・`set`・`label`・`annotate`・`patch`・`replace`・`rollout undo` で効く。`drain`・`cordon`・`taint` などでは断る
- 使えないと断るもの: `set subject`・`set env --resolve`、`--override-type=json`、`get --raw` の `/metrics`・`?verbose`・`pods/名前/log` など

## ネットワーク（network）

ファイルは `kube/network.ts`（Service・CNI・CoreDNS・port-forward）、`gateway.ts`（Ingress・Gateway API）、`policy.ts`、`dns.ts`、`traffic.ts`（通信の道すじ）、`clients.ts`（Pod の中の curl など）、`switches.ts`。

**setup だけで使う切りかえ** `practice-cluster`（root だけが動かせる。本物には無いので、授業と実技の文には書かない）。入れたあと `sleep 5` で動き出す。

- `practice-cluster load-balancer`: LoadBalancer の Service に 192.168.1.200 から順にアドレスが付く。入れなければ `<pending>` のまま
- `practice-cluster ingress [default]`: 架空の Ingress コントローラー（名前空間 `ingress-system`）と IngressClass `practice`。先に load-balancer を入れると、その Service が 192.168.1.200 をもらう。無ければ NodePort 30080（http）・30443（https）。入れなければ Ingress を作っても何も起きない
- `practice-cluster gateway-api`: CRD だけ（入れるまで `gateways` などの種類そのものが無い）。`practice-cluster gateway`: 加えて架空のコントローラー（`gateway-system`）と GatewayClass `practice`。Gateway を作ると `<名前>-practice` の Deployment と Service ができる。アドレスが付くには load-balancer も要る
- `practice-cluster cert shop.example.com [置き場所]`: `tls.crt` と `tls.key` を `/home/student` に置く。`kubectl create secret tls 名前 --cert=tls.crt --key=tls.key` に使う
- `practice-cluster cni calico|flannel|none`: 始めは calico。flannel は NetworkPolicy を作れても効かない。none はプラグイン無しで、ノードが `NotReady`、CoreDNS が `Pending`。`practice-cluster manifest flannel > cni.yaml` を学ぶ人に `kubectl apply -f` させると直る

**使える種類とコマンド**

- Service: 4つの type、ヘッドレス、名前付きの targetPort、複数ポート、`externalTrafficPolicy`（LoadBalancer の Local には `healthCheckNodePort` が付く。番号だけで、つながらない）・`internalTrafficPolicy`・`sessionAffinity`・`publishNotReadyAddresses`、selector 無し＋手で書く EndpointSlice。`kubectl create service clusterip|nodeport|loadbalancer|externalname`（`--tcp`・`--node-port`・`--clusterip=None`・`--external-name`）、`kubectl expose`（`--cluster-ip`・`--session-affinity` も）
- Ingress（host・`*.` の host・Exact/Prefix/ImplementationSpecific・defaultBackend・TLS）、`kubectl create ingress a --class=practice --rule="shop.example.com/api*=web:80,tls=shop" --default-backend=web:80`。規則に合わないと 404、Service や Pod が無いと 503、targetPort 違いは 502、NetworkPolicy で切ると 504
- GatewayClass・Gateway（HTTP/HTTPS、`allowedRoutes`）・HTTPRoute（path・headers・queryParams・method、RequestHeaderModifier・ResponseHeaderModifier・RequestRedirect・URLRewrite、`weight`）・ReferenceGrant。すべて `v1`。`status` の `Accepted`・`Programmed`・`ResolvedRefs` が付く。backend が無いと 500
- NetworkPolicy: `podSelector`・`namespaceSelector`・`ipBlock`/`except`・`ports`/`endPort`。名前空間には `kubernetes.io/metadata.name` のラベルが始めから付いている。CoreDNS は kube-system の `k8s-app=kube-dns`（53番 UDP/TCP）
- `kubectl port-forward svc/web 8080:80 &` → `curl localhost:8080` → `kill %1`
- pc01 の `curl`: ノードの NodePort（192.168.1.31:30080 など）、LoadBalancer のアドレス、`-H 'Host: …'`、`--resolve 名前:443:アドレス`、`-k`。`cluster: 'nodes'` のときは、ノードの上から ClusterIP と Pod のアドレスにも届き、`curl localhost:10249/proxyMode` も使える（ConfigMap `kube-proxy` の `mode` を変えても、そのノードの kube-proxy が始まり直すまで前のまま）
- Pod の中: busybox に `wget`・`nslookup`・`nc -zv`・`ping -c`、ほかのイメージに `curl`（`-s -o /dev/null -w '%{http_code}' -m -v -i -I -k -L -f -H -X --resolve`）。`dig`（`+short`・`+search`・`-x`・SRV）は `registry.k8s.io/e2e-test-images/jessie-dnsutils:1.3`（`--command -- sleep infinity` で動かす）だけ

**用意してある名前**: イメージ `registry.example.com/echo:1.0`（8080番。届いたパス・Host・ヘッダー・相手のアドレス・Pod の名前を返す。書きかえや `externalTrafficPolicy` を見るのに使う）。クラスタの外は `www.example.com`（192.0.2.10）、社内の DNS 192.168.1.53（`wiki.corp.example.net` = 192.168.1.60、`db.corp.example.net` = 192.168.1.70 の5432番）。社内の名前は、Corefile に `corp.example.net:53 { forward . 192.168.1.53 }` を足すまで引けない

**CoreDNS で壊すとき**: `kubectl -n kube-system scale deploy coredns --replicas=0`。Corefile を壊した ConfigMap を入れると、動いている Pod は前の設定で動きつづけてログに `[ERROR]` を出し（約1分後）、作り直した Pod は `CrashLoopBackOff` になる。`rollout restart` では、新しい Pod が readinessProbe（`/ready`）を通らず、古い Pod が1つ残って答えつづける。すぐ全部壊すには `kubectl -n kube-system delete pod -l k8s-app=kube-dns`。正しい変更も約1分か `rollout restart` で効く。効くプラグインは `kubernetes`・`rewrite name`・`hosts`・`forward`（`except` も）・ゾーンの分け方と、`log`（聞かれた名前が `kubectl logs` に出る）。`cache` などは書けるが動きは変わらない

**本物と違う所**: 選ばれる Pod は乱数でなく順番、`weight` もきっちりの割合。`externalTrafficPolicy: Cluster` の NodePort・LoadBalancer で見える送り手は、受けたノードに Pod があれば calico ではそのノードの番地（flannel では `10.244.1.1` など）、別のノードにあればトンネルの端の `10.244.1.0` など。だれも答えない相手をあきらめるのは Pod の中では5秒（DNS は10秒）。busybox の `nslookup` は、点のある短い名前（`web.default`）でも探す範囲を試し、結果を1つだけ出す（本物は試さず、ほかの NXDOMAIN も並べる）。Pod のアドレスは calico でも 10.244.<ノード>.x。kube-proxy を止めても Service は通じる。TLS の証明書は中身を調べず、いつも「信用できない」になるので `-k` が要る。TLS を付けた Ingress も http から https へ送り直さない。Gateway の TCP・TLS・GRPC、`requestMirror`、`timeouts` は使えないと断る。`kubectl get endpoints` は動くが、新しい書き方は `endpointslices`

## 置き場所とファイル（storage）

ファイルは `kube/storage.ts`（PV・PVC・StorageClass・CSI）、`files.ts`（Pod の中のファイルとボリューム）、`pod-shell.ts`（コンテナの中で動くシェルとコマンド）、`config.ts`（ConfigMap・Secret の作成と `kubectl cp`）。

**用意してある名前**: `/opt/practice/storage.yaml`（pc01）。始めは入っていないので、動的に用意する実技では setup に `kubectl apply -f /opt/practice/storage.yaml` と書く。

- ドライバー `csi.example.com`: 1つのノードにつなぐディスク。RWO・RWOP だけ（RWX を頼むと `ProvisioningFailed`）。`files.csi.example.com`: 共有フォルダ。RWX も使え、何台のノードからでも同じ中身
- StorageClass `standard (default)`（ディスク、Delete、WaitForFirstConsumer、拡張できる）と `shared`（共有、Immediate）。学ぶ人が自分で StorageClass を書くときは、`provisioner:` にこの2つの名前を書かせる。CSIDriver が無いと `ExternalProvisioning` のまま待つ

**使える種類とフィールド**

- PV（csi・hostPath・local＋nodeAffinity・nfs。`claimRef`・ラベル・Retain/Delete/Recycle）、PVC（accessModes・storageClassName（`""` も）・selector・volumeName・volumeMode）、StorageClass（既定の注釈・allowVolumeExpansion・parameters・reclaimPolicy・volumeBindingMode）。CSIDriver・VolumeAttachment は `get` で見る
- 使っている Pod があるあいだ、消した PVC は `Terminating`（`kubernetes.io/pvc-protection`）。Retain の PV は `Released` のまま。`kubectl patch pv 名前 -p '{"spec":{"claimRef":null}}'` で `Available` に戻り、データは残っている。hostPath の Delete は `/tmp/` の下だけできて、ほかは `Failed`
- 拡張は PVC の `requests.storage` を大きくする。ディスクは、Pod が動いていれば4秒ほどで `CAPACITY` と `df` が変わり、動いていなければ `FileSystemResizePending` で待つ
- Pod の `volumes`: emptyDir（`medium: Memory`・`sizeLimit`。こえると `Evicted`）、configMap・secret（items・defaultMode・optional）、projected、downwardAPI、hostPath（全部の type）、persistentVolumeClaim、nfs、ephemeral。`volumeMounts` の subPath・subPathExpr・readOnly
- ConfigMap を直すと、マウントしたファイルは60秒後に変わる。subPath と環境変数は変わらない。`immutable: true` は直せない。消して同じ名前で作り直しても、前からいる Pod のファイルは前のまま
- `kubectl create configmap --from-literal/--from-file(名前=ファイル、フォルダ)/--from-env-file`、`create secret generic/tls/docker-registry`、`kubectl cp`（両方向、フォルダも、`-c`）

**Pod の中**

- `kubectl exec POD [-c C] -- コマンド`、`-- sh -c '…'`、`-it POD -- sh`（1行ずつ。Tab・上矢印・vi は無い）、`-i`（パイプから読む）、`kubectl run t --rm -it --image=busybox:1.37 --restart=Never -- sh`
- シェル: `;` `&&` `||` `|` `&` `>` `>>` `<` `2>&1` `<<E`、変数、`$(…)`、`$((…))`、if・for・while・until・case、`trap … TERM`。関数と `[[ ]]` は使えない
- コマンド: cat ls echo printf touch mkdir rm cp mv ln chmod chown df du mount grep wc head tail(-f/-F) sort uniq cut tr sed(`s/…/…/` だけ) tee date sleep test find seq dd truncate stat env id ps kill timeout base64 など。busybox と alpine に bash と curl は無く、nginx（Debian）に wget は無い
- `command`/`args` に書いたスクリプトも同じシェルで、時間とともに進む（ファイル・ログ・終了ステータスに効く）。ConfigMap に置いたスクリプトを `sh /scripts/a.sh` で動かせる
- nginx・httpd は、置いてあるファイルを返す。nginx は `/etc/nginx/conf.d/*.conf` の `listen`（`127.0.0.1:80` なら Pod の中からだけ届く。いくつ書いてもよい）・`root`・`location`・`return 200 "…"` を読む。まちがった設定では `[emerg]` を出して終わる。`nginx -t`・`nginx -s reload` も使える
- コンテナだけを作り直させる: `kubectl exec POD -- kill 1`（nginx など）。コンテナの中の変更は消え、emptyDir は残る

**実技で壊すとき**

- PVC が `Pending`: `selector` を書いた PVC（動的には作られず、`claim Selector is not supported`）、storageClassName の打ち間違い、大きすぎる requests、accessModes のちがい、既定のクラスなし。わけは `kubectl describe pvc` のイベントに出る
- Pod が `ContainerCreating`: 無い ConfigMap/Secret/キーをマウントする（`FailedMount`）、`type: Directory` の無い hostPath。無い PVC なら `Pending`（`FailedScheduling`）
- 別のノードの Pod が同じ RWO の PVC を使う: `FailedAttachVolume`（Multi-Attach）。`nodeSelector: {kubernetes.io/hostname: node02}` でノードを分ける
- ファイル1つの場所（`/etc/nginx/nginx.conf`）に subPath なしで ConfigMap をマウントする: `StartError`

**本物と違う所**: 用意・つなぐ・外すの時間は1〜2秒で決まっている。`cluster: 'nodes'` では hostPath がノードのファイルそのもの（`ssh node01` で見える）、`cluster: true` ではクラスタが持つ別のファイル。`volumeMode: Block`・スナップショット・csi のインライン・`image` ボリューム・VolumeAttributesClass は使えない。PVC の `get` の `VOLUMEATTRIBUTESCLASS` はいつも `<unset>`。

## 動かし方と置き場所の決まり（workloads）

ファイルは `kube/workloads.ts`（Job・CronJob・DaemonSet・StatefulSet）、`scheduling.ts`（置き場所・PriorityClass・PDB・taint・drain）、`autoscale.ts`（metrics-server・top・HPA・LimitRange・ResourceQuota）、`probes.ts`、`usage.ts`（作りものの使用量）。kubelet と Deployment は `cluster.ts`。

**使える種類とコマンド**

- Job（completions・parallelism・completionMode Indexed・backoffLimit・activeDeadlineSeconds・ttlSecondsAfterFinished・suspend）、`kubectl create job a --image=busybox:1.37 -- sh -c '…'`、`create job a --from=cronjob/b`。CronJob（schedule・timeZone・suspend・concurrencyPolicy・startingDeadlineSeconds・履歴の数）、`create cronjob a --image=… --schedule='*/5 * * * *' -- コマンド`
- DaemonSet（RollingUpdate の maxUnavailable・OnDelete）、StatefulSet（`web-0` からの順番・Parallel・serviceName・volumeClaimTemplates・partition・OnDelete）。StatefulSet の `web-0.web` は、ヘッドレスの Service があれば引ける
- Deployment: maxSurge・maxUnavailable・minReadySeconds・progressDeadlineSeconds・revisionHistoryLimit・Recreate。`kubectl rollout status|history(--revision)|undo(--to-revision)|restart|pause|resume`、`set image|resources|env|serviceaccount|selector`（selector は Service だけ。env は `--list`・`--from`・`--keys`・`--prefix` も。resources と env は、`-c` を付けないと initContainers も変わる。どれも `--dry-run` が効く）、maxSurge と maxUnavailable を両方0にする、Recreate に `rollingUpdate` を残す、は断られる。`scale`、`autoscale`、`wait --for=condition=…|jsonpath=…|delete`、`delete --cascade=orphan`
- Pod: いくつものコンテナ、initContainers、サイドカー（initContainers の `restartPolicy: Always`）、startup・readiness・liveness の httpGet・tcpSocket・exec、lifecycle の preStop、terminationGracePeriodSeconds、requests と limits、QoS
- 置き場所: nodeName・nodeSelector・nodeAffinity・podAffinity・podAntiAffinity・topologySpreadConstraints（`nodeTaintsPolicy`・`nodeAffinityPolicy` も）・tolerations・hostPort・PriorityClass（追い出しも）。`kubectl taint nodes node01 a=b:NoSchedule`（外すのは最後に `-`）、`cordon`・`uncordon`・`drain`（`--ignore-daemonsets`・`--delete-emptydir-data`・`--force`・`--grace-period`・`--timeout`・`--pod-selector`・`--disable-eviction`）、`create priorityclass|pdb|quota`
- `kubectl top nodes|pods`（`-A`・`-l`・`--containers`・`--sort-by=cpu|memory`）、HPA（autoscaling/v2、Resource の cpu・memory、`behavior`）、LimitRange、ResourceQuota、PodDisruptionBudget
- `kubectl get events --field-selector type=Warning`（`reason`・`involvedObject.kind`・`involvedObject.name` も。`-o` といっしょでも使える）

**用意してある名前**

- `registry.example.com/hello:1.0`・`2.0`・`3.0`（8080番。`/`・`/healthz`・`/readyz` に答え、ほかは 404）。`2.1` はいつまでも準備ができない（`/readyz` が 503）。`3.1` は20秒たつと `/healthz` が 500。どちらも、それを見る probe を書かなければ「動いている」ように見える
- hello の環境変数: `START_DELAY=30`（聞きはじめるまでの秒数。startupProbe の話に）、`HEALTHY_FOR=60`（元気でいる秒数）、`READY=false`
- `registry.example.com/hog:1.0`: `MEMORY=200Mi` と `CPU=700m` のとおりに使う。limits より多いメモリで `OOMKilled`
- どのイメージでも、Pod（または Deployment のひな形）の注釈 `practice.example.com/cpu: 300m`・`practice.example.com/memory: 100Mi` で、最初のコンテナの使用量を決められる（setup 用。授業の文には書かない）
- 負荷: `kubectl run load --image=busybox:1.37 -- sh -c 'while sleep 0.01; do wget -q -O- http://web; done'`。1つの Pod が Service に聞きつづけると、うしろの Pod 全部で 390m 分の仕事になる（Pod が2つなら195m ずつ）。requests が cpu 100m、目標50% なら、1〜2分で増え、load を消して5分ほどで減る
- metrics-server は始めから cp01 で動いている（kubeadm で作った `bare` を除く）。`practice-cluster metrics-server off`（setup だけ）で無くなり、`top` はエラー、HPA は `<unknown>` になる
- ノードは node01 と node02 が 2 CPU・4Gi ずつ。それぞれ CoreDNS が cpu 100m・memory 70Mi を予約しているので、置けるのは cpu 1900m まで（calico-node の予約は、本物の 250m と違って 0）。cp01 には NoSchedule の taint

**実技で壊すとき**

- `CrashLoopBackOff`: `busybox` に `-- sh -c 'echo 設定がありません; exit 1'`。`OOMKilled`: hog に MEMORY より小さい limits。再起動をくり返す: hello:3.1 に `/healthz` の livenessProbe、または `START_DELAY` より短い liveness。Service に入らない: hello:2.1 か、readinessProbe のポート違い
- `Init:0/1`・`Init:CrashLoopBackOff`: initContainers で無い Service を待つか、失敗させる
- 更新が止まる: readinessProbe のある Deployment で `set image` を 2.1 か無いタグにする。progressDeadlineSeconds（既定600秒）で `rollout status` がエラーになる。直しは `rollout undo`
- `Pending`: 大きすぎる requests、無いラベルの nodeSelector、toleration の無い taint、2台しかないところの podAntiAffinity 3つ。わけは `FailedScheduling`
- Pod そのものができない: ResourceQuota か LimitRange を先に置く（LimitRange の `default` より大きい requests だけを書いた Pod も断られる）。わけは `kubectl describe rs` の `FailedCreate`
- drain が終わらない: `minAvailable` が今の数と同じ PDB。HPA が `<unknown>`: Deployment に cpu の requests が無い、または metrics-server が無い
- ノードの `NotReady`: `cluster: 'nodes'` で `ssh node01 sudo systemctl stop kubelet`。約40秒で NotReady、そこから5分で Pod が別のノードに作り直される（古い方は `Terminating` のまま）

**本物と違う所**: 時間は0.5秒きざみ。使用量はすべて作りもので、CPU の limits をこえる分は頭打ちになるが、動きは遅くならない。イメージの取得はいつも1秒ほど。優先度による追い出しは PDB を見ない。使えないと断るもの: Job の podFailurePolicy・successPolicy・backoffLimitPerIndex・manualSelector、DaemonSet の maxSurge、StatefulSet の maxUnavailable・ordinals・PVC を自動で消す指定、grpc と HTTPS の probe、サイドカー以外のコンテナごとの restartPolicy、namespaceSelector・matchLabelKeys・minDomains・schedulingGates、HPA の Resource 以外の指標、ResourceQuota の scopes。

## アクセス・設定・部品（access.ts・explain.ts・kustomize.ts・helm.ts・custom.ts）

### だれが何をしてよいか

- 種類: Role・ClusterRole・RoleBinding・ClusterRoleBinding・ServiceAccount（各名前空間に `default`）・CertificateSigningRequest（`csr`）。`view`・`edit`・`admin` はラベル `rbac.authorization.k8s.io/aggregate-to-view` などを付けた ClusterRole を集めて作られる。
- `kubectl create role|clusterrole`（`--verb` `--resource` `--resource-name` `--non-resource-url` `--aggregation-rule`）、`rolebinding|clusterrolebinding`（`--role` `--clusterrole` `--user` `--group` `--serviceaccount=名前空間:名前`）、`serviceaccount`、`token`（`--duration`）。`kubectl auth can-i 動詞 種類[/名前]`（`--as` `--as-group` `--subresource` `-A` `--list` `-q`、だめなときは終了ステータス1）、`auth whoami`。
- `--as` はすべてのサブコマンドで効き（`rollout status` には `get` のほかに `list`・`watch` も要る）、本当に許可を調べる。`pods/log`・`pods/exec`・`deployments/scale` は別の許可。結び付けた Role が無いと、断りの文の終わりに `RBAC: … not found` が付く。roleRef は変えられない。自分が持たない許可は配れない。
- 最初の利用者は `student`（グループ `kubeadm:cluster-admins`）。別の利用者を作る流れ: `openssl genrsa` → `openssl req -new -subj "/CN=名前/O=グループ"` → CSR（`signerName: kubernetes.io/kube-apiserver-client`、`usages: [client auth]`）→ `kubectl certificate approve|deny` → `.status.certificate` を `base64 -d` → `kubectl config set-credentials`（`--embed-certs` も）→ `set-context`。証明書と鍵は見た目だけで、暗号ではない。
- `~/.kube/config` は本当のファイル。`kubectl config` の view（`--minify` `--raw`）・get-contexts・current-context・use-context・set-context（`--current`）・delete-context・rename-context・set-credentials・get-users・delete-user・set-cluster・get-clusters・delete-cluster・set・unset、`--context` `--kubeconfig` `--user` `--cluster` `--token` `--server`、`KUBECONFIG`（`:` でつなげる）。
- 壊し方: `kubectl config set-cluster practice --server=https://192.168.1.30:6444`（refused）、`set-context --current --user=nobody`、期限の切れた証明書（Unauthorized）、結び付けの名前空間・`subjects` の名前・動詞（`list` 抜き）の間違い、ServiceAccount の無い Pod（Deployment なら `FailedCreate` のイベント）。

### Pod の安全

- 名前空間のラベル `pod-security.kubernetes.io/enforce|warn|audit`（privileged・baseline・restricted、`-version`）。Pod は断られ、Deployment などは `Warning: would violate PodSecurity …` を出して作られ、Pod ができない。前からいる Pod はラベルを付けたときに警告だけ。audit は記録に残らない。
- `runAsNonRoot: true` で root のイメージは `CreateContainerConfigError`。root でないイメージ: `registry.example.com/hello`（UID 1000）、`nginxinc/nginx-unprivileged:1.29`（UID 101、8080番）。`nginx`・`httpd` は、root 以外・`readOnlyRootFilesystem: true`・`drop: ["ALL"]` だと起動に失敗してログに理由が出る。nginx は `/var/cache/nginx` と `/var/run`（または `/run`）に emptyDir を置くと動く。
- `kubectl debug POD -it --image=busybox:1.37 [--target=コンテナ] [-- コマンド]`、`--copy-to=名前`（`--set-image` `--share-processes` `--same-node` `--replace`）、`kubectl debug node/node01 -it --image=busybox:1.37`（ノードのファイルは `/host`。`chroot` は無い）。

### 調べる・差分・直す

- `kubectl explain 種類.フィールド`（`--recursive`。説明は教材で書いた短い英語）、`api-resources`（`--namespaced` `--verbs` `--api-group` `-o name|wide`）、`api-versions`、`get --raw /healthz|/livez|/readyz|/version|/api|/apis|/api/v1|/apis/apps/v1` と、一覧・1つの物（`/api/v1/namespaces/default/pods[/名前]`、`?labelSelector=` だけ）。
- `get` の `-L ラベル` `--field-selector` `--sort-by` `-o custom-columns=`、`get events --sort-by`、`kubectl events --for --types`。`kubectl diff -f|-k`（違いがあると終了ステータス1。`generation` の行も変わる。Secret の値は `***`）、`patch`（`--type strategic|merge|json` `--patch-file`）、`annotate`。
- `kubectl kustomize ディレクトリ`、`apply|delete|diff -k`。使えるフィールド: resources・namespace・namePrefix・nameSuffix・labels（includeSelectors・includeTemplates）・commonAnnotations・images・replicas・patches（strategic と JSON 6902、target）・configMapGenerator・secretGenerator・generatorOptions。名前に付くハッシュの値は、本物と違うことがある（教材にハッシュの値そのものは書かない）。components・replacements・helmCharts は使えない。

### Helm（4.3.3 の形）

- `helm repo add practice https://charts.example.com`（ほかの URL は届かない）。チャート: `web` 1.0.0・1.1.0・2.0.0（`hello` の 1.0・2.0・3.0。値は replicaCount・image.tag・service.type/port・ingress・env・resources）、`metrics-server` 3.12.2・3.13.0（リリースの名前は何でもよい。最初から動いている物と重なるので、先に `practice-cluster metrics-server off`）、`ingress-controller` 1.0.0（`-n ingress-system --create-namespace` で入れる。`practice-cluster ingress` と同じ物）、`website-operator` 0.1.0・0.2.0（CRD 付き）。
- repo add/list/update/remove、search repo（`--versions`）、show chart/values/all、pull `--untar`、install、upgrade（`--install` `--reuse-values` `--reset-values` `--reset-then-reuse-values`）、rollback、uninstall（`--keep-history`）、list、status、history、get values/manifest/notes/metadata/all、template、create、lint。オプション: `--set` `--set-string` `--set-json` `--set-file` `-f` `-n` `--create-namespace` `--version` `--dry-run=client|server` `--wait` `--timeout` `--rollback-on-failure`。
- 値を何も書かない upgrade は前の値を引き継ぎ、1つでも書くと引き継がない（`--reuse-values` が要る）。フック・依存チャート・package・OCI は使えない。手で変えたフィールドは、衝突のエラーにならず黙ってチャートの値に戻る（本物の server-side apply は断ることがある）。
- 壊し方: 無いタグ（`--set image.tag=9.9`）、`helm create` したひな形のインデントや `.Values` の名前を崩す、同じ名前の Service を先に作る。

### CRD とオペレーター

- CustomResourceDefinition を apply すると、その種類・短い名前・`additionalPrinterColumns` の列・`explain`・スキーマの検査（型・required・enum・minimum・maximum・pattern・default）が使える。消すと物も消える。同じファイルに CRD と物を入れると、本物と同じく1回目は物だけ断られる。CEL（x-kubernetes-validations）と、もとからある種類と同じ名前は使えない。
- 架空のオペレーター: `kubectl apply -f /opt/practice/website-operator.yaml`（`https://charts.example.com/website-operator/install.yaml` でも）か Helm。種類 `Website`（`web.example.com/v1`、短い名前 `site`、`spec.version` "1.0"〜"3.0"・`replicas` 0〜5・`port`）から、同じ名前の Deployment と Service を作り、手の変更を戻す。`website-system` の Deployment `website-operator` を0にすると何も起きなくなり、ClusterRoleBinding を消すとログに forbidden が出る。

## ノードの中・kubeadm・etcd（nodes）

ファイルは `kube/nodes.ts`（ノードのマシンと kubelet）、`static.ts`（静的 Pod とコントロールプレーン）、`health.ts`（ノードの状態）、`crictl.ts`、`etcd.ts`、`certs.ts`、`kubeadm.ts`、`apt.ts`（パッケージ）。

**`cluster` の書き方**（実技・授業のブロックの `run`・問題の `check` のどれにも書ける。`true` より開くのが0.1〜0.3秒ほど遅いだけ）

- `"nodes"`: cp01（192.168.1.30）・node01（.31）・node02（.32）のマシンが付く。Ubuntu 24.04。pc01 から `ssh node01`、パスワードなし。`sudo` も使える。`"old"`: 同じものが v1.36.2 で動いている（更新の実技用）。`"bare"`: 何も入れていない3台（クラスタも kubectl の設定も無い）
- `setup` は `{"pc01": "…", "cp01": "…"}` と台ごとに書ける。`check.state` には `"on": "cp01"` を付けられる。`"machine": "cp01"` でノードから始めることもできる。ノードに長い命令を送るときは `ssh cp01 'sudo bash -s' <<'EOF'` の形
- `bare` の各ノードには setup 用の `/opt/practice/prepare-node.sh [1.36]`（kubeadm の前の準備を全部する）がある。`kubeadm join` だけの実技は、`nodes` の setup で node02 を `kubeadm reset -f` し、`kubectl delete node node02` すると短い

**使えるもの**

- kubelet: `systemctl status|stop|start|restart|enable kubelet`、`journalctl -u kubelet`、`/var/lib/kubelet/config.yaml`、`/var/lib/kubelet/kubeadm-flags.env`、`/etc/kubernetes/kubelet.conf`、`/etc/default/kubelet`。変えたら restart するまで効かない。止めると、そのノードの Pod への `kubectl logs`・`exec`・`port-forward` は `dial tcp 192.168.1.31:10250: connect: connection refused`。`healthzPort` を変えると聞く番号も変わる
- `crictl ps [-a]`・`pods`・`logs`・`images`・`inspect`・`inspectp`・`pull`・`stop`・`rm [-f] [-a]`（sudo が要る。`rm` は動いているものを `-f` 無しでは消さない。止めたり消したりしたコンテナは、kubelet が次の `ATTEMPT` で始め直す）。`ps`・`pgrep`（nginx・httpd は働き手のプロセスも）・`ss`・`/var/log/pods`・`/var/log/containers`（標準エラーに書いた行は `stderr F`。`crictl logs` も分けて出す）・`/etc/cni/net.d`・`/sys/class/dmi/id/product_uuid`・`/var/backups` も本物と同じ場所
- 静的 Pod: `/etc/kubernetes/manifests/*.yaml` を直すと約4秒で作り直しが始まる。apiserver が答えるまでは約15秒。node01 に置いたふつうの Pod も `web-node01` として見える
- kubeadm: `init`（`--pod-network-cidr` `--control-plane-endpoint` `--upload-certs` `--config` `--apiserver-cert-extra-sans` `--ignore-preflight-errors` ほか）、`init phase certs|kubeconfig|etcd local|control-plane|upload-certs`、`token create [--print-join-command] [--ttl]|list|delete`、`join`（`--control-plane --certificate-key` も）、`reset [-f]`、`upgrade plan|apply|node`、`certs check-expiration|renew`、`config images list|pull`・`print init-defaults|join-defaults`・`validate`、`version [-o short]`
- パッケージ: `pkgs.k8s.io/core:/stable:/v1.36|v1.37/deb/`（鍵は `curl … Release.key | sudo gpg --dearmor -o …`）、`apt-cache madison kubeadm`、`apt-get install kubeadm='1.37.0-*'`、`apt-mark hold|unhold`、`--allow-change-held-packages`（hold のまま入れかえる）。kubelet は入れかえたあと restart するまで `get nodes` の VERSION が変わらない
- CNI は `sudo practice-cluster manifest calico|flannel > cni.yaml` を setup で置いておき、学ぶ人に `kubectl apply -f` させる。入れるまでノードは `NotReady`、CoreDNS は `Pending`
- etcd: cp01 に `etcdctl`（`snapshot save`・`endpoint health|status`・`member list`・`get --prefix --keys-only`）と `etcdutl`（`snapshot status|restore`）。証明書の3つのオプションが無いと本物のように断られる。戻すのは、別の `--data-dir` に restore して etcd.yaml の hostPath を直す。v1.37 の kubeadm は etcd 3.7.0-0・pause 3.10.2・CoreDNS v1.14.6、v1.36 は 3.6.8-0・3.10.2・v1.14.2 で、`upgrade apply` は etcd と CoreDNS も上げる。3.6 から `etcdctl snapshot restore` は無い。`kubectl -n kube-system exec etcd-cp01 -- etcdctl …` も使える（証明書の3つのオプションが要る。`sh` は無い）
- `kubectl delete node`・`openssl x509 -in … -noout -dates|-subject|-text`

**実技で壊すとき**

- kubelet: `systemctl stop kubelet`（45秒ほどで `NotReady`、状態は `Unknown`）、config.yaml を YAML として読めなくする（コロン抜けなど）か値をまちがえる（`healthzPort: abc`・`99999`、`syncFrequency: 10`、`topologyManagerPolicy` の打ちまちがい）、`clientCAFile` の名前、kubelet.conf の `server:` の番号ちがい、`swapon`、`systemctl stop containerd`、config.toml を `disabled_plugins = ['io.containerd.grpc.v1.cri']` にして containerd を restart（短い `'cri'` だと、`version = 3` のファイルでは containerd そのものが起動しない。`crictl` は `unknown service runtime.v1.RuntimeService`、kubelet のログに `GenericPLEG` などのエラーが10秒ごと）
- **kubelet の項目名のまちがいでは倒れない**（本物と同じ）: ログに `Using lenient decoding as strict decoding failed` と出して、その項目が無いものとして動く。`clusterDns` なら、そのあと作った Pod がノードの DNS を使い、Service の名前を引けない（イベント `MissingClusterDNS`）。`clientCaFile` なら `kubectl logs` が `You must be logged in to the server`、`staticPodpath` なら静的 Pod が消える
- metrics-server: `args` から `--kubelet-insecure-tls` を抜いて作り直すと、ログに `x509: cannot validate certificate`、`READY` は `0/1`、`top` は `Metrics API not available`。チャート `practice/metrics-server` は初めから付いていないので、`--set 'args={--kubelet-insecure-tls}'` が要る。動いているものから抜いただけなら、前の Pod が残るので `top` は使える
- 資源: `fallocate -l 28G /var/lib/big`（`DiskPressure`。Pod が `Evicted`。空きを戻しても、5分は `DiskPressure` と taint が残る。kubelet を restart するとすぐ消える。長さは config.yaml の `evictionPressureTransitionPeriod`）、config.yaml に `evictionHard: {memory.available: 3800Mi}`（`MemoryPressure`）。追い出す順は、使用量が requests をこえているもの → 優先度の低いもの → こえた量の多いもの
- コントロールプレーン: kube-scheduler.yaml を動かす（新しい Pod が、イベントも無く `Pending`）、kube-controller-manager.yaml（Deployment を作っても Pod ができない）、kube-apiserver.yaml のオプション名・`--etcd-servers` の番号・証明書の道（kubectl は refused。わけは `crictl ps -a` と `crictl logs`。20秒ほどでスケジューラーとコントローラーマネージャーもリーダーの更新に失敗して一度終わり、`ATTEMPT` 1 で API サーバーを待つ。戻ると働きだす）、etcd.yaml の `--data-dir`
- 期限切れ: `practice-cluster certs-expired [名前…|all]`（setup だけ。何も書かなければ etcd の分のほかすべて）。`kubectl` は `x509: certificate has expired`。`kubeadm certs renew all` で `kubectl` は戻るが、スケジューラーとコントローラーマネージャーは始まったときの証明書を持ちつづける（`Running` のまま、ログに `Unauthorized`。スケジューラーは `0/1`）。静的 Pod を始め直すまで、新しい Pod は `Pending` か、作られもしない。`certs-expired` のあと20秒ほどで、この2つは一度終わって `ATTEMPT` 1 になる。`~/.kube/config` は写し直しが要る（cp01 だけ。pc01 の設定は別の証明書）
- kubeadm: `ip_forward` が 0・containerd が無い・前の init の残り → preflight のエラー。swap は警告だけで、そのあと kubelet が起きずに止まる。`--pod-network-cidr` を忘れて flannel を入れると、flannel が `CrashLoopBackOff`

**本物と違う所**: `kubeadm init` は cp01 でだけ使える。`--control-plane` で足した2台目は見た目だけで、cp01 が止まると API も止まる。Pod のアドレスは、別の範囲を書いてもいつも 10.244.x.x。`renew` のあと、API サーバーは始め直さなくても新しい証明書を使う（本物も自分で読み直す）。kubeadm の長い待ち（4分など）は数秒で終わる。`SystemdCgroup = false` のままでも動く（containerd 2 と v1.34 以降では kubelet が合わせる。推奨は true）。`br_netfilter` が無くても preflight は通る（今の文書どおり）。containerd の `ctr` は使えない

## docker build（shell/commands/container-build.ts、クラスタ側は kube/build.ts）

setup は `apt-get update -qq; apt-get install -y -qq docker.io; usermod -aG docker student`（出力は `> /dev/null 2>&1` へ）。`cluster: true` でも `nodes` でも使える。

- Dockerfile: FROM（`AS`）・RUN・COPY（`--from` `--chown` `--chmod`）・ADD（手もとの tar は開く）・WORKDIR・ENV・ARG・LABEL・EXPOSE・USER・CMD・ENTRYPOINT、`.dockerignore`。HEALTHCHECK・VOLUME・SHELL・`<<EOF`・`RUN --mount`・URL の ADD は使えないと言う
- `docker build`（`-t` `-f` `--build-arg` `--target` `--no-cache` `--progress=plain` `-q` `--label`）、`docker history`（`--format` も）、`tag`、`push`、`inspect`。2回目は `CACHED`。COPY したファイルの中身が変わると、そこから下が作り直しになる
- 土台のイメージ: nginx:1.29・httpd:2.4・alpine:3.22・debian:12・ubuntu:24.04・almalinux:9・busybox:1.37・golang:1.26-alpine・scratch。python や node は無い。`apk add` は curl・bash・jq・git・tree・ca-certificates・tzdata・vim・openssl・bind-tools・rsync・make、`apt-get install` は Linux の本と同じ
- 段を分ける例は Go で書く: `RUN go build -o /out/app .` は main.go の `ListenAndServe(":8080"…)` の番号と、最初の `Fprintln(w, "…")` の文だけを読み、`/` にその文を返すプログラムを作る（go.mod が要る）。golang の約360MB が alpine なら約20MB、scratch なら約8MB になる
- push できるのは `registry.example.com/…` だけ（ログイン不要）。push したものは `kubectl run|create deployment --image=…` で動く。push を忘れると `ImagePullBackOff`。ENV・USER・WORKDIR・ENTRYPOINT・CMD・中のファイルがそのまま効き、Pod の `command`・`args` で置きかわる
- `docker pull`: 手もとのほかのイメージと同じ層は `Already exists`。`docker pull|run 名前@sha256:…` も使え、レジストリでタグを貼りかえたあとも、前のダイジェストで前のイメージが届く（クラスタの `--image=registry.example.com/…@sha256:…` も）。ダイジェストは `docker push` の終わりの行、`docker images --no-trunc -q 名前`、`docker inspect -f '{{.RepoDigests}}'` で分かる。タグの無いイメージは `docker images -a` にだけ出る
- `-u 1000`・`-u 1000:2000`・`-u 名前`（`run` と `exec`）。nginx と httpd を root でない利用者で動かすと、自分のファイルを書けずに終わる（書けるフォルダーを `-v` でかぶせると動く）。alpine・busybox・golang の `ps` は busybox の形で、`-o` は user,group,comm,args,pid,ppid,pgid,time,stat だけ、`top` は `-b` だけ。debian・nginx・httpd のイメージに `ps` は無い（本物と同じ）
- 合図: コンテナの PID 1 には、受け取る用意のある合図だけが届く。`sleep` やふつうのシェルは、`docker exec 名前 kill 1`（`-9` も）、外からの `sudo kill 番号`、`docker kill -s TERM` では止まらず、`docker stop` は10秒待って 137。外からの `sudo kill -9 番号` と `docker kill` なら 137 で終わる。`trap '…; exit 0' TERM` を書いたシェルは、すぐ止まる。nginx・httpd は 0、go で作ったサーバーは 2 で終わる。`docker run --init` は使えない
- 上限: `docker run -m 64m`（`--memory`。6m 以上、mariadb は 256m 以上）、`--cpus 0.5`（2 まで）。`docker stats --no-stream` の `LIMIT`・`MEM %`・`CPU %`、`docker inspect` の `.HostConfig.Memory`・`.MemorySwap`・`.NanoCpus`、中の `/sys/fs/cgroup/memory.max`・`cpu.max` に出る。CPU を使いつづける例は `sh -c 'while true; do :; done'`（`--cpus 0.5` なら 50.00%。付けなければ 99.20%）
- メモリの上限で止まる例は `docker run -d --name hog -m 64m alpine:3.22 tail /dev/zero` だけ（1秒ほどで終了 137、`docker inspect -f '{{.State.OOMKilled}}' hog` は `true`）。ほかの方法でメモリを使っても止まらない。`-m` が無いと使えないと言う。`--memory-swap`・`--pids-limit`・`--cpu-shares`・`docker update` も使えない
- コンテナの中の nginx: `-v`・`-t`・`-s stop|quit` は使える。`-s reload` は使えないと言う
- 本物と違う所: Ubuntu の docker.io だけでも BuildKit の表示になる（本物は docker-buildx も要る）。秒数・大きさ・ダイジェストは作りもの。表示の「[+] Building」は終わってから一度に出る
