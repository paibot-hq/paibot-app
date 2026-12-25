# 練習用クラスタで見つかった、本物との違い（未対応）

- docker: `docker run -d -u 1000 nginx:1.29` / 本物: `mkdir() "/var/cache/nginx/client_temp" failed (13: Permission denied)` で終わる（知識による） / 練習用: そのまま動く
- docker: `docker exec <alpine> top -b -n1` / 本物: busybox の形 / 練習用: Ubuntu の `top` の形
- `kubectl describe node node01` の calico-node: 本物の calico.yaml では cpu 250m を予約している / 練習用は 0（CoreDNS は 100m・70Mi に直した。calico も合わせると1台の空きが 1650m になり、scheduling/resources の「900m の Pod は1台に2つ、2台で4つ」が崩れるので残した。直すなら授業の数もいっしょに）
- `kubectl get --raw /version`: 本物（v1.37）は `minor` のあとに `emulationMajor`・`emulationMinor`・`minCompatibilityMajor`・`minCompatibilityMinor` がある / 練習用は無い
- `kubectl explain cronjob.spec.concurrencyPolicy`: 本物は `ENUM:` のあとに値が1行ずつ / 練習用は `enum: …` の1行
- `memory: 400m` の `apply`: 本物は `Warning: … fractional byte value "400m" is invalid, must be an integer` / 練習用は何も出ない（scheduling/resources の授業は「警告が出る」）
- Pod の nginx の 404: 本物の本文は 153 バイト / 練習用は 146
- `KUBE_EDITOR="sed -i …" kubectl edit …`: 本物は空白で分けて動かす / 練習用は `No such file or directory`
- `kubectl debug`（`--target` なし）`-- ps`: 本物は `ps` が PID 1 / 練習用は 42
- `kubectl logs deployment/web`（Pod が2つ以上）: 本物は `Found 3 pods, using pod/…` が先に出る / 練習用は出ない
- `--subresource=resize`・`kubectl set subject`: 練習用は使えないと断る
- docker: `docker history --format` / 練習用は使えないと断る
- ノードの `pgrep -a nginx`: 本物は worker process も並ぶ / 練習用は master の1行
