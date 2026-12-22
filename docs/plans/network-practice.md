# ネットワーク問題集（/infra/network）

大人の学び直し向けに、ネットワークの設定・計算・切り分けを、ページの中で動く練習用ネットワークで練習する。CCNA（200-301）の範囲を目安にする。

## 範囲

CCNA 200-301 **v2.0** の出題トピック（2027-02-03 から。v1.1 は 2027-02-02 まで）に合わせた。公式PDFは要約を通して読み、試験の画面・配点の細目・実際の問題は見ていない。

| 章 | 項目 → トピック |
| --- | --- |
| basics | devices 1.1/2.2 ・ cli 2.4 ・ cables 1.1（速度・デュプレックス・光/銅・エラーの数） |
| addressing | ipv4・subnets・design 1.3 ・ ipv6 1.4（EUI-64、アドレスの種類） |
| switching | vlans 2.2 ・ trunks 2.1（802.1Q）・ inter-vlan 2.1（SVI、ルータオンアスティック）・ etherchannel 2.1（LACP L2/L3）・ spanning-tree 2.5 ・ stp-guards 2.5 ・ edge-ports 2.2（AP・電話・仮想ホスト・PoE）・ neighbors 2.3 |
| wireless | radio 1.5 ・ security 1.5/2.2 |
| routing | table 3.1 ・ static 3.2 ・ static-ipv6 3.2 ・ ospf 3.3 ・ ospf-tuning 3.3（DR/BDR、ルーターID、p2p）・ ospfv3 3.3 ・ redundancy 3.4（HSRP・VRRP） |
| services | dhcp 1.7 ・ dns 4.4 ・ nat 4.3 |
| security | device-access 4.1 ・ standard-acl・extended-acl 4.6 ・ port-security 4.7 ・ snooping 4.7（DHCPスヌーピング・DAI・ストーム制御・RAガード）・ vpn 4.5 |
| operations | troubleshooting 1.3/2.4 ・ clients 1.6 ・ files 4.2 ・ monitoring 5.4/5.6 ・ automation 5.3/5.5 ・ ai 5.1/5.2 ・ virtualization 1.2 |

## 名前

Cisco の商標の手引きは、自社の商標を製品名・サービス名・ドメインに使わないよう求め、事実としての言及は許している。だから書名は「ネットワーク問題集」、URL は `/infra/network`。CCNA は書名・授業・問題には使わず、範囲の説明の1か所だけで、非公式であることと商標の持ち主を添えて触れる。問題はすべて自作で、試験の問題も市販の問題も使わない。

## 練習用のネットワーク

`src/tools/infra/net/`。設定（IOS 風の行）だけを持ち、状態は毎回そこから計算する。時間の流れ・無線の電波・IPsec・QoS はない。本物の機器とは比べていないので、確かめ方は次の3つ。

1. 表示の形を、公開されている読み取り用テンプレート（ntc-templates）で読む: `scripts/infra/net/formats.mjs`・`formats.py`
2. 経路は FRR 8.4 と350通り、スパニングツリーは Linux のブリッジと355通りの構成で比べ、違いを直した（`scripts/infra/net/compare/`。一部を `src/tools/infra/net/real.json` に残し、`npm test` で比べる）。IPv6 の経路は、比べる環境に IPv6 がなく、IPv4 の結果との突き合わせだけ
3. 授業・実技・問題に出る操作は、`scripts/infra/net/verify.mjs` が全部打って確かめる

## 書く・確かめる

書く人は `scripts/infra/net/write.md`、確かめる人（書いた人とは別）は `review.md`。確かめ終わった授業だけ `reviewedAt` が付き、ページに出る。
