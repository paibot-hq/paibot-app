# 練習用クラスタで見つかった、本物との違い（未対応）

- docker: `docker run -d -u 1000 nginx:1.29` / 本物: `mkdir() "/var/cache/nginx/client_temp" failed (13: Permission denied)` で終わる（知識による） / 練習用: そのまま動く
- docker: `docker exec <alpine> top -b -n1` / 本物: busybox の形 / 練習用: Ubuntu の `top` の形
- `kubectl describe node node01` の calico-node: 本物の calico.yaml では cpu 250m を予約している / 練習用は 0（CoreDNS は 100m・70Mi に直した。calico も合わせると1台の空きが 1650m になり、scheduling/resources の「900m の Pod は1台に2つ、2台で4つ」が崩れるので残した。直すなら授業の数もいっしょに）
