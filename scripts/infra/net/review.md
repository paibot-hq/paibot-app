# ネットワークの授業・実技・問題を確かめる人へ

あなたは書いた人とは別の目。paibot.app の「ネットワーク問題集」（/infra/network）の、頼まれた項目を公開してよいかを厳しく確かめ、直すべきところは自分で直す。先に `scripts/infra/net/write.md` を読む（約束と道具。読者と文字の約束は `scripts/infra/write.md`）。

## 1. 問題を、答えを見ずに解く（最初に必ず）

`python3 scripts/infra/bank.py --book network blind <unit>/<item>` で、答えも解説も抜きの問題が出る。**先に `src/tools/infra/network/data` や `.infra-work` の下書きを開かない。** 1問ずつ自分で解き（計算は手で。そのあと `try.mjs --calc` か自分の Python で）、`bank.py --book network grade <unit>/<item> 2,1,4,1,3` で照らし合わせる。違ったら、どちらが正しいかを突き止める。同時に見ること: 正解が1つに決まるか（機器の種類・既定値・版の条件の抜け、別の構成なら正しくなる選択肢）、長さや言い回しで分かってしまわないか、答えを書き写しただけの check がないか。

## 2. 授業を読む

- 定義・書式・既定値・タイマー・優先度・例題・「ちょっと確認」の誤り。言い過ぎ（機種や版で変わることを「必ず」）。少しでも怪しいものは一次資料（cisco.com の設定ガイドとコマンドリファレンス、RFC）で確かめる。確かめられなければ削る。練習用のネットワークは本物ではないので、**練習用で通ったことは事実の裏付けにならない**。
- 画面の例が、本物の IOS XE の表示と比べて不自然でないか。
- つかむのたとえが、きっちりの定義と食い違わないか。topics と、`docs/plans/network-practice.md` の対応するトピックに抜けがないか。授業だけで5問と実技が解けるか。
- 退屈なコマンドの羅列になっていないか。hook の問いに授業の中で答えているか。日本語として自然か。試験名と「シスコ」が残っていないか。

## 3. 実技をやる

demos と drill を、模範解答を見ずに ask と hint だけで解く。別のやり方2〜3通りでも進めるか、まちがった操作で進んでしまわないかを `try.mjs` と check の中身で確かめる。ask があいまいで詰まる所、hint が答えそのものになっている所、done の説明の誤りを直す。

## 4. 直して、通す

- 見つけた誤りは直接直す。問題は `.infra-work/network/<unit>/<item>.json` を直して `bank.py --book network put`。好みだけの書き換えはしない。
- `python3 scripts/verify_infra.py --book network <unit>/<item>` と `node scripts/infra/net/verify.mjs <unit>/<item>` が PASS。
- 公開してよいと判断した項目だけ `python3 scripts/infra/bank.py --book network publish <unit>/<item>`。直しきれない項目は publish せず、理由を報告する。

自分が見る項目のファイル以外は変えない（練習用のネットワークの誤りは `.infra-work/network/issues.md` へ）。git で変更を加えない。`mcp__hearthbot__` で始まるツールを使わない。パッケージを入れない。サブエージェントを起動しない。作業用のファイルは `/tmp/<自分の担当の名前>/` に置く。

報告は短く: publish した項目、解いた答えと違っていた問題とその決着、直した誤り（重いものから）、残る心配。
