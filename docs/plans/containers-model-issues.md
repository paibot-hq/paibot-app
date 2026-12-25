# 練習用クラスタで見つかった、本物との違い（未対応）

- `kubectl describe node node01` の calico-node: 本物の calico.yaml では cpu 250m を予約している / 練習用は 0（CoreDNS は 100m・70Mi に直した。calico も合わせると1台の空きが 1650m になり、scheduling/resources の「900m の Pod は1台に2つ、2台で4つ」が崩れるので残した。直すなら授業の数もいっしょに）
- `kubectl set subject`: 練習用は使えないと断る
- `kubectl exec POD(nginx) -- df -h`: 本物の nginx は Debian なので見出しが `Size  Used Avail Use% Mounted on` で、1Gi の ext4 は 974M ほど / 練習用は busybox と同じ `Used Available`、1001M（storage-ops/storage-classes。授業には出力を載せていない）
- `kubectl auth reconcile -f`: 本物にある / 練習用は無い（使えるものの一覧が出る。cluster-config/rbac では説明だけにした）
- `externalTrafficPolicy: Local` の LoadBalancer の `healthCheckNodePort`: 本物はその番号に `curl` すると、そのノードの Pod の数が返る / 練習用は番号が付くだけで、つながらない
- `immutable: true` の ConfigMap を消して作り直したあとの新しい Pod: 本物は、前の Pod が同じノードに残っているあいだは前の中身になることがある / 練習用はいつも新しい中身
- `kubectl patch pod --subresource=resize` でノードの空きをこえる大きさ: 本物は受け付けて `PodResizePending` になる / 練習用は使えないと断る。`resizePolicy` も無い
- `kubectl drain`・`cordon`・`taint` の `--dry-run`: 本物は使える / 練習用は使えないと断る
- CRD のいちばん外側に `x-kubernetes-preserve-unknown-fields: true` だけを書いたスキーマ: 本物は何でも受け付ける / 練習用は `unknown field "spec"` で断る
- `etcdctl endpoint status -w table`: 本物の 3.6 からは `STORAGE VERSION`・`IN USE`・`QUOTA` などの列が増えた（知識による） / 練習用は 3.5 までの列
- `kubeadm init`・`join`・`upgrade apply`（containerd の `sandbox` が `pause:3.10.1`）: 本物は `detected that the sandbox image … is inconsistent with that used by kubeadm` と警告する（知識による） / 練習用は何も出さない（授業の出力に行が増えるので残した）
- `kubeadm token list`（`--upload-certs` のあと）: 本物は `Proxy for managing TTL for the kubeadm-certs secret` の行も並ぶ（知識による） / 練習用は無い
- kubeadm v1.37 の CoreDNS: release-1.37 の constants.go では `v1.14.6`（`v1.36` は `v1.14.2`） / 練習用はどちらも `v1.14.7`
- `kubectl debug node/node01 -it --image=busybox:1.37 -- ps`: 本物はノードのプロセスが全部並ぶ（hostPID） / 練習用は自分のものだけ
