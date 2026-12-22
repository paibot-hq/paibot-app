# ネットワークの授業・実技・問題を書く人へ

paibot.app の「ネットワーク問題集」（/infra/network）の学習項目を、頼まれた分だけ仕上げる。1項目につき作るものは3つ。

1. 授業 `src/tools/infra/network/lessons/<unit>/<item>.json`
2. 図・実技・ドリル `src/tools/infra/network/labs/<unit>/<item>.json`
3. 練習問題5問の下書き `.infra-work/network/<unit>/<item>.json` → `python3 scripts/infra/bank.py --book network put <unit>/<item>` で問題バンクに入る（`src/tools/infra/network/data/*.json` は直接さわらない）

先に読むもの: 見本 `lessons/routing/static.json`・`labs/routing/static.json`・`data/routing.json`、`scripts/infra/net/verify.mjs` の冒頭（コマンドと答えの確かめ方）、`src/tools/infra/net/lab-types.ts`、`src/tools/infra/net/device.ts` の `DeviceSpec` と `Topology`、`src/lib/practice.ts` の授業の型。そして **`scripts/infra/write.md`（Linux 版の手引き）の「読者」「授業」「練習問題」「文字の約束」はそのまま守る**。ここには違う所だけを書く。

扱う内容（topics）は `messages/ja.json` の `App.infraNetwork.units.<unit>.items.<item>`、対応する出題トピックの番号は `src/tools/infra/network/catalog.ts` と `docs/plans/network-practice.md`。トピックに挙がる物は、担当の項目のどこかで必ず触れる。IP アドレスやTCPの理論は `/cs`（コンピュータサイエンス問題集）にもあるので、ここでは**設定する・計算する・表示を読む・直す**ほうに絞る。

## 練習用のネットワーク

`src/tools/infra/net/` は、ルーター・スイッチ・パソコンがページの中だけで動くまね。命令と表示は IOS XE 17 にならう。書く前に、自分の項目の命令を必ず打ってみる:

    export PATH=/opt/node22/bin:/opt/node24/bin:$PATH
    node scripts/infra/net/try.mjs routing/static#office @R1 'show ip route' 'configure terminal' 'ip route 10.0.9.0 255.255.255.0 10.0.12.2' 'end' @PC1 'ping 192.168.2.10'
    node scripts/infra/net/try.mjs /tmp/自分の名前/topo.json --setup R1 '設定（改行で区切る）' @R1 '...'
    node scripts/infra/net/try.mjs --calc "network('192.168.1.50/26')" "hosts(27)"

- 機器: router（`g0/0/0`〜`g0/0/2`。はじめは shutdown）、switch（`g1/0/1`〜`g1/0/8`。L2。`ip routing` でL3スイッチ）、pc（`os`: windows・linux・mac）、server（`tcp`: 開いているポート、`records`: DNS、`users`+`key`: RADIUS/TACACS+、`files`: SCP で置けるファイル、`pool`: DHCPサーバー、`rogue`: にせのDHCPサーバー）、hub、ap、phone。`locked: true` は画面を開けない機器（よその会社のルーターなど）、`label` は図での名前。`ports` で口の数を変えられる。
- 図の置き場所 `at: [横, 縦]` は 0 から。横は最大5台（0〜4）で、スマホで見るので3〜4台までが読みやすい。線は `"R1 g0/0/0 - SW1 g1/0/1"`、パソコンは名前だけ。`"…, cut"` は断線、`", crc"` は傷んだ線、`", fiber"` は光。線が重なったり機器の上を通ったりしない置き方にする。
- `config` と `setup` は、設定モードで打つ行（短く書いてよい）。`!exec clear ...` の行は特権モードの命令。
- できること: VLAN・トランク・DTP、EtherChannel（LACP・on）、Rapid PVST+（役割・コスト・優先度・ガード類）、SVI とサブインターフェイス、静的ルート、OSPFv2/v3（1エリア）、HSRP・VRRP、DHCP（サーバー・リレー・クライアント）、NAT・PAT、ACL、ポートセキュリティ、DHCPスヌーピング、DAI、ストーム制御・RAガード（設定と表示だけ）、PoE、CDP・LLDP、SSH・Telnet・AAA、SCP/SFTP の copy、syslog・SNMP（設定と表示だけ）、ping・拡張ping・traceroute、`| include` など。
- できないこと: 時間のかかる動き（すぐ落ち着いた状態になる）、debug、PAgP、VTP、MST の中身、OSPF の複数エリアと認証、無線の電波、IPsec、QoS、IPv6 の ACL・DHCP、SNMP の問い合わせ。
- 機器の時計は 2027-01-18 00:10 UTC から、1行打つごとに4秒進む。表示の中の時刻・経過時間・ID番号は変わりうるので、`ignore`（最小の正規表現）か `…` で省く。
- パソコンの表示: windows は日本語版。`ipconfig`（/all /release /renew）、`ping`、`tracert`、`arp -a`、`nslookup [-type=mx]`、`route print`、`netsh interface ip set address "イーサネット" static …`、`ssh`、`telnet`、`curl`。linux は `ip`・`ping`・`traceroute`・`dig`・`nslookup`・`nc -vz`。mac は `ifconfig`・`ipconfig getifaddr en0`・`networksetup`・`netstat -rn`。
- 足りない命令や、本物の IOS XE と違う動きを見つけたら、**まね側は直さず** `.infra-work/network/issues.md` に1行足し（打った行、本物ならどうなるか、練習用の出力、必要か）、別の書き方にする。どうしても要るものは報告に「必要」と書く。

## 授業（JSON）

Linux 版と同じ。違うのは `blocks` の `run` と `demo`。
- 画面のブロックは `{"code", "lang": "shell", "caption"?, "run"}`。1行目は `R1#show ip route` のようなプロンプトつきの行（`>`・`#`・`(config)#`）。Windows は `C:\Users\student>ping …` と書き、`run.on` にパソコンの名前を入れる。`run` は `{"topology": 名前, "setup"?, "before"?: [["R1", "configure terminal", …], …], "on"?, "secrets"?, "ignore"?}`。verify.mjs が打って、出力が書いたとおりかを見る。省く所は `…` だけの行。`show ip route` の長い凡例や `show running-config` は、`| include` や `| section` を付けるか `…` で短くする。動かせないものだけ `{"skip": "理由"}`。
- 設定だけを見せるブロック（出力なし）は `"lang": "conf"`。長くても12行。1行は半角80字まで、読みやすいのは60字まで。
- 表は360pxで読むので3列まで。
- `demo` は `{"id": "<unit>/<item>:短い名前", "spec": "…"}`。中身は labs の `demos.短い名前`（打つ実技）か `drills.短い名前`（自動で出るサブネット計算）。1項目に1〜2個。`check: 'knowledge'` の項目は、意味があるときだけ。

## 図と実技（labs）

`{"topologies": {"名前": Topology}, "demos": {"名前": Lab}, "drills"?: {"名前": ["network", …]}, "drill": Lab}`。
- Lab は `{"title", "intro"?, "topology": 名前, "start"?: はじめに開く機器, "setup"?: {機器: 設定}, "tasks"}`。demos は作業1〜3個、drill は4〜6個。1つの場面（新しい部屋に線を引いた、前の担当者の設定が動かない、など）でつなげる。drill には、**自分で設定する作業と、わざと入れた不具合を見つけて直す作業**を両方入れる（計算の項目を除く）。
- 作業は `{"ask", "hint", "answer", "check", "done"}`。answer は `[["R1", "configure terminal", "interface g0/0/0", …], ["PC1", "ping 192.168.2.10"]]`。聞かれたことへの答えは `"> "` で始める（`copy running-config startup-config` のあとの Enter は `"> "`）。答えの**最後の行**で作業が終わるようにする（途中で満たしてしまう check は不可）。前の作業が設定モードで終わっていたら、次は `end` から始める。
- `check` は**やり方ではなく結果**で判定する。1つか配列（全部満たす）。`ping: ["PC1", "192.168.2.10"]`（`ok: false` で「届かないこと」）、`tcp: ["PC1", "192.168.2.10", 80]`、`config: "R1", in: "interface GigabitEthernet0/0/0", has/not`（正式な綴りの設定の行に対する正規表現）、`on: "SW1", show: "vlan brief", has/not`（show の出力。「show」は書かない。パソコンなら打つ命令そのもの）、`ran: "^show ip route"`（正式な綴りに直した行。見るだけの作業にだけ使い、`on` も付ける）、`saved: "R1"`。別の書き方でもできた人が進めること。
- ask には、答えが1つに決まるだけの名前・番号・アドレスを書く。命令名を言うかは難しさで決める。
- 図の機器の名前は R1・SW1・PC1 の形。場面に合わせて `label` を付けてもよい（例: 「本社」）。`label` を付けた機器も、設定のプロンプトは名前のまま。

## 練習問題（5問）

Linux 版と同じ約束（tier は 1, 1, 2, 2, 3。正解の位置と長さをばらつかせる）。
- `check: 'calc'` の項目は5問とも `{"kind": "calc", "expr", "values"?}`。答えを書き写しただけの式は不可。`'lab'` の項目は5問中3問以上に `try` か `which`（計算なら `calc`）。知識の項目は、計算できるものだけ。
- 設定や表示を読ませる問いを中心にする。`blocks` に `show` の出力や設定を入れ、「届かない理由は？」「次に打つのは？」と聞く。出力は必ず練習用で打ったもの（`run` を付ける）。
- 図が要る問いは、つなぎ方を文章か表で書く（問題には図が出ない）。
- 選択肢の設定は1行か、短い2〜3行を ` → ` ではなく「`a` と `b`」のように文章で。複数行を試すときは check の `commands` に改行で書く。

## 文字の約束（追加）

- 試験名（CCNA など）と「シスコ」を授業・実技・問題に書かない。CDP・HSRP は、特定の会社の機器で使われる方式だと書いてよい（「この会社の機器どうし」ではなく「IOS の機器で使われる独自の方式」）。
- 言葉: 「口」＝ポート・インターフェイス。はじめに「口（インターフェイス）」と結び、その後は正式な言葉も使う。「スイッチポート」「ネイバー」「ネクストホップ」は一度言いかえてから使う。勝手なあだ名を作らない。
- 例のアドレスは `10.0.0.0/8`・`172.16.0.0/12`・`192.168.0.0/16`、外の世界は `192.0.2.0/24`・`198.51.100.0/24`・`203.0.113.0/24`、IPv6 は `2001:db8::/32`。名前は `example.com`・`example.lan`。
- 事実は公式の文書（cisco.com の設定ガイド・コマンドリファレンス、RFC）を WebSearch / WebFetch で確かめる。既定値と、版で変わる動きに注意。確かめられないことは書かない。文章や例を写さない。実際の試験問題・市販の問題集・ほかのサイトの問題を参考にしない。

## 終わる前に

1. `python3 scripts/verify_infra.py --book network <unit>/<item>` が PASS
2. `node scripts/infra/net/verify.mjs <unit>/<item>` が PASS
3. 自分で5問を解き直し、授業だけを読んで5問と実技が解けるか、トピックに抜けがないかを見る
4. drill の設定の作業を、模範解答と**違うやり方**でも試す（try.mjs で）。よくある別解で進めないなら check を直す

ほかの人が同時に別の項目を書いている。自分の項目のファイル以外は変えない（`issues.md` に足すのはよい）。git で変更を加えない。`mcp__hearthbot__` で始まるツールを使わない。パッケージを入れない。サブエージェントを起動しない。

報告は短く: 仕上げた項目、2つの検査の結果の行、自信のない事実、練習用に足りなかったもの。
