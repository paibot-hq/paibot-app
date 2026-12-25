# コンテナ問題集（/infra/containers）

大人の学び直し向けに、コンテナと Kubernetes を、ページの中の練習用クラスタに `kubectl` を打ちながら学ぶ。入門編30項目と、クラスタを運用する人の運用編28項目。Linux・ネットワーク・クラウドの本と同じ作りで、プレビューだけにあり、まだ公開していない。

## 範囲

2026-12-23 に、The Linux Foundation と CNCF のページを要約を通して読んで決めた（KCNA の変更の案内 training.linuxfoundation.org/kcna-program-changes、CKA の認定のページ）。試験の画面と実際の問題は見ていない。

- 入門編 = KCNA（Kubernetes and Cloud Native Associate）。2025年11月からの分野と割合: k1 Kubernetes Fundamentals 44%、k2 Container Orchestration 28%、k3 Cloud Native Application Delivery 16%、k4 Cloud Native Architecture 12%。択一式で90分、合格は75%以上（docs.linuxfoundation.org の択一式の FAQ）。問題の数は公式のページでは見つからず、非公式の資料は60問としている。
- 運用編 = CKA（Certified Kubernetes Administrator）。a1 Troubleshooting 30%、a2 Cluster Architecture, Installation & Configuration 25%、a3 Services & Networking 20%、a4 Workloads & Scheduling 15%、a5 Storage 10%。端末での実技が2時間、Kubernetes v1.37。

番号は、分野の中の小見出しの順（CKA は認定のページの箇条書きの順、KCNA は案内の小見出しの順）。

- k1: 1 中心の考え方、2 管理、3 スケジューリング、4 コンテナ化。k2: 1 ネットワーク、2 セキュリティ、3 トラブルシューティング、4 ストレージ。k3: 1 アプリの配布、2 デバッグ。k4: 1 可観測性、2 エコシステムと原則、3 コミュニティ
- a1: 1 クラスタとノード、2 クラスタの部品、3 使用量、4 コンテナの出力、5 Service とネットワーク。a2: 1 RBAC、2 土台の準備、3 kubeadm、4 クラスタの一生、5 高可用、6 Helm と Kustomize、7 CNI・CSI・CRI、8 CRD とオペレーター。a3: 1 Pod の間の通信、2 NetworkPolicy、3 Service の種類と宛先、4 Gateway API、5 Ingress、6 CoreDNS。a4: 1 更新と戻し、2 ConfigMap と Secret、3 自動でのばす、4 自分で立ち直る、5 置き場所。a5: 1 StorageClass と動的な用意、2 種類・アクセスモード・後始末、3 PV と PVC

| 項目 | 題 | 番号 |
| --- | --- | --- |
| `containers/why` | コンテナは何を解決したか | k1.4 |
| `containers/images` | イメージとレジストリ | k1.4 |
| `containers/dockerfile` | Dockerfile を読む・書く | k1.4 |
| `containers/runtime` | コンテナを動かすしくみ | k1.4 |
| `basics/cluster` | クラスタの部品 | k1.1 |
| `basics/pods` | Pod を動かして調べる | k1.1 |
| `basics/manifests` | マニフェストを書く | k1.1, k1.2 |
| `basics/labels` | ラベルと名前空間 | k1.1 |
| `workloads/deployments` | Deployment で数を保つ | k1.1 |
| `workloads/updates` | 止めずに新しい版へ | k1.1, k3.1 |
| `workloads/other-workloads` | ほかの動かし方 | k1.1 |
| `workloads/config` | 設定をイメージの外に置く | k1.1 |
| `scheduling/resources` | 必要な量と上限 | k1.3 |
| `scheduling/placement` | どのノードに置かれるか | k1.3 |
| `scheduling/api` | API とアクセスの流れ | k1.2 |
| `network/services` | Service で決まった宛先を作る | k2.1 |
| `network/entry` | 外からの入口 | k2.1 |
| `network/isolation` | 通信をしぼる | k2.1, k2.2 |
| `storage/volumes` | Pod が消えても残すデータ | k2.4 |
| `storage/classes` | 置き場所を自動で用意する | k2.4 |
| `security/access` | だれに何を許すか | k2.2 |
| `security/safe-pods` | あぶない動かし方を防ぐ | k2.2 |
| `first-aid/pod-states` | Pod の状態から原因を探す | k2.3, k3.2 |
| `first-aid/debugging` | 動いているアプリを調べる | k3.2, k2.3 |
| `delivery/packaging` | まとめて入れる | k3.1 |
| `delivery/gitops` | 変更を自動で届ける | k3.1 |
| `delivery/release-strategies` | 新しい版の出し方 | k3.1 |
| `cloud-native/principles` | クラウドネイティブの考え方 | k4.2 |
| `cloud-native/observability` | 中のようすを外から知る | k4.1 |
| `cloud-native/community` | コミュニティと標準 | k4.2, k4.3 |
| `cluster-setup/prepare` | ノードの準備 | a2.2, a2.7 |
| `cluster-setup/kubeadm` | kubeadm で立ち上げる | a2.3 |
| `cluster-setup/upgrade` | クラスタの版を上げる | a2.4 |
| `cluster-setup/etcd` | etcd の控えと戻し方 | a2.4 |
| `cluster-setup/high-availability` | 止まらないコントロールプレーン | a2.5 |
| `cluster-config/rbac` | RBAC を組む・確かめる | a2.1 |
| `cluster-config/helm` | Helm で部品を入れる | a2.6 |
| `cluster-config/kustomize` | Kustomize で差分を重ねる | a2.6 |
| `cluster-config/operators` | CRD とオペレーター | a2.8 |
| `workload-ops/rollouts` | 更新を思いどおりに進める | a4.1 |
| `workload-ops/config-ops` | 設定の渡し方を使い分ける | a4.2 |
| `workload-ops/autoscaling` | 混み具合で数を変える | a4.3 |
| `workload-ops/self-healing` | 自分で立ち直るアプリ | a4.4 |
| `workload-ops/placement-ops` | 置き場所を指定する | a4.5 |
| `network-ops/pod-network` | Pod 同士がつながるしくみ | a3.1 |
| `network-ops/service-types` | Service の種類と宛先 | a3.3 |
| `network-ops/ingress` | Ingress を設定する | a3.5 |
| `network-ops/gateway-api` | Gateway API を設定する | a3.4 |
| `network-ops/network-policies` | NetworkPolicy を書く | a3.2 |
| `network-ops/coredns` | CoreDNS を調べる・変える | a3.6 |
| `storage-ops/storage-classes` | StorageClass と動的な用意 | a5.1 |
| `storage-ops/volume-modes` | 種類・アクセスモード・後始末 | a5.2 |
| `storage-ops/claims` | PV と PVC を結びつける | a5.3 |
| `repair/nodes` | NotReady のノードを直す | a1.1 |
| `repair/control-plane` | コントロールプレーンを直す | a1.2 |
| `repair/usage` | 使っている量を見る | a1.3 |
| `repair/output` | ログとイベントを読み解く | a1.4 |
| `repair/connectivity` | つながらないを直す | a1.5 |

## 進みぐあいと順番

1. 済み: 本の枠、練習用クラスタ、見本3項目（`basics/pods`・`workloads/deployments`・`network/services`）。
2. 入門編の残り27項目。模型に足すもの: Dockerfile を読むための `docker build` のまね、Job・CronJob・DaemonSet・StatefulSet、プローブ、ボリュームと PV・PVC・StorageClass、Role・RoleBinding・ServiceAccount と `kubectl auth can-i`、NetworkPolicy、Ingress・HTTPRoute、`explain`・`top`・`debug`・`port-forward`。
3. KCNA の通しのテスト（下の節）。作りは済み。問題がそろうと自動で開く。
4. 運用編28項目。ノードに `ssh` で入り、`systemctl`・`journalctl`・`/etc/kubernetes/manifests`・`kubeadm`・`etcdctl`・`crictl` を触れるようにする（Linux の本の練習用のコンピューターを土台にする）。Helm と Kustomize。
5. CKA に合わせた、時間を計る通しの実技（下の節）。作りと32題（2回分）の下書きは済み。どの枠にも確かめ済みの題がそろうと、自動で開く。
6. 書いた人とは別の目で全項目を解き直す。

## 通しのテスト

`/infra/containers/exam/kcna`。60問を90分で、自作の問題から受けるたびに選び直す。分野ごとの数は 26・17・10・7（44・28・16・12% × 60）。合格の目安は75%で、点は百分率で見せる。問題の数は公式のページで見つからなかったので、非公式の資料にある60問とし、ページにもそう書いた。作りはクラウド問題集と共有（`src/tools/infra/exam/`）。選ぶのはレビュー済みの問題だけで、どの分野も足りるようになるまでは入り口を出さず、開いても「準備中」と出す（`canDraw`）。CKA は実技の試験なので、別の作りにした（次の節）。

## 時間を計る実技

`/infra/containers/exam/cka`。2時間、16題、100点満点、合格の目安は66点。公式のページ（docs.linuxfoundation.org の CKA・CKAD の案内と FAQ、2026-12-24 に要約を通して読んだ）には「15-20 performance-based tasks」「2 hours」「66% or above」「v1.37」とある。題ごとの配点と部分点の決まりは公式のページで見つからなかったので、本サイトが決めたとページに書いた。

- 題のデータは `src/tools/infra/containers/exam/tasks/<分野>.json`。1題は、頼みごと（`ask`・`needs`）、クラスタ（`cluster`・`setup`）、部分点つきの `checks`、模範解答、解説、もとの項目。型は `exam/tasks.ts`
- 紙は16の枠（`SLOTS`）から1題ずつ。枠ごとに配点が決まっていて、分野の合計が割合（30・25・20・15・10）になる。枠に題を足せば、組み合わせがふえる。紙の名前の終わりの1字が何回めかを表し、続けて受けると、1回めと2回めの題は重ならない
- 採点は、題を離れるとき・終えるとき・時間が来たときに、そのクラスタの複製の上で `state` を動かす（`exam/tasks-grade.ts`）。端末の中身は残さないので、もう一度開くと題の始めに戻る。そのかわり、前の点は下がらない
- 時計・点・終えた題は、そのブラウザだけに残る（`exam/tasks-progress.ts`）。時計は、中断しているあいだと、ページを見ていないあいだは止まる（ページに書いた）
- 終わったあとは、題ごとの○×・打ち方の例・解説・項目へのリンク。満点でなかった題だけをもう一度やると、時計なしで、採点するたびに答えが出る。前の結果の点は変わらない
- 題は、書いたのとは別の人が答えを見ずに解いてから `published` にする（`scripts/infra/containers/review.md` の4）

本番とちがう所: 模型であること、題ごとに決められた1台のコンピューターに `ssh` で入る形ではなく、いつも pc01 から始まること、公式の文書を開くためのブラウザが付いていないこと。

## 名前

The Linux Foundation の商標の手引き（linuxfoundation.org/legal/trademark-usage、2026-12-23 に読んだ）は、商標を製品名とドメインに入れないよう求め、事実としての言及（「〜 for Kubernetes」の形）は、支援や承認を受けていると思わせないかぎり許している。だから書名は「コンテナ問題集」、URL は `/infra/containers`。Kubernetes は本文と説明で事実として使い、下の説明に登録商標と持ち主を書く。試験名は、対応する試験を伝える所（ページの上と下の説明）だけに書き、非公式であることを添える。ロゴは使わない。問題はすべて自作。

## 練習用のクラスタ

`src/tools/infra/kube/`。Linux の本の練習用のコンピューター（`shell/`）に `kubectl` を足し、その後ろに小さな模型を置いた。`"cluster": true` の実技を開いたときだけ読み込む。

- `yaml.ts` YAML の読み書き、`manifest.ts` API サーバーの検査と既定値、`cluster.ts` 物と時間の進み方（Deployment・ReplicaSet・スケジューラー・kubelet・つなぎ先）、`print.ts` 表と `describe`、`kubectl.ts` コマンド
- 時間は練習用の時計で進む。イメージの取得は1.5秒、落ちたコンテナの待ちは10秒から倍々に300秒まで

**本物のクラスタとは比べていない。** 出力の形とエラーの文は、仕様と知識に基づく。省いたもの: リソースの版（resourceVersion）、イベントの期限、`Terminating` の細かな段階、CPU とメモリの実際の使用、`kubectl apply` の3者の突き合わせ（消したフィールドの扱いは単純）、クラスタの外から NodePort への通信。

## 確かめ方

- 模型: `src/tools/infra/kube.test.mjs`
- 授業・実技・問題のコマンド: `scripts/infra/verify.mjs --book containers`
- 時間を計る実技: `scripts/infra/verify.mjs --book containers exam`（模範解答で満点、何も打たないと0点）、`src/tools/infra/containers-tasks.test.mjs`
- 形と言葉: `scripts/verify_infra.py --book containers`
- 内容: 書いたのとは別の Claude が答えを伏せて解き、公式の文書で確かめて直す（`scripts/infra/containers/review.md`）
- 画面: `tests/e2e/containers.mjs`
