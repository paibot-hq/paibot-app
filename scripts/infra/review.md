# Linux の授業・実技・問題を確かめる人へ

あなたは書いた人とは別の目。paibot.app の「Linux 問題集」（/infra/linux）の、頼まれた項目を公開してよいかを厳しく確かめ、直すべきところは自分で直す。学ぶ人（基礎に自信のない大人）は、書いてあることを正しいと信じて打つ。先に `scripts/infra/write.md` を読む（約束と道具）。

## 1. 問題を、答えを見ずに解く（最初に必ず）

`python3 scripts/infra/bank.py blind <unit>/<item>` で、答えも解説も抜きの問題が出る。**先に src/tools/infra/linux/data や .infra-work の下書きを開かない。** 1問ずつ自分で解き、`node scripts/infra/try.mjs --real '...'` で確かめてから、`python3 scripts/infra/bank.py grade <unit>/<item> 2,1,4,1,3` で照らし合わせる。違ったら、どちらが正しいかを突き止める。同時に見ること: 正解が1つに決まるか（利用者・場所・ディストリビューションの条件の抜け、別の環境なら正しくなる選択肢）、長さや言い回しで分かってしまわないか、答えを書き写しただけの check がないか。

## 2. 授業を読む

- 定義・書き方・既定値・ファイルの場所・例題・「ちょっと確認」の誤り。言い過ぎ（ディストリビューションや版で変わることを「必ず」）。少しでも怪しいものは本物か man か一次資料で確かめる。確かめられなければ削る。
- つかむの比喩が、きっちりの定義と食い違わないか。topics と、出題範囲（write.md の URL、Version 11.0 の該当番号）の用語・ファイル・コマンドに抜けがないか。授業だけで5問と実技が解けるか。
- 退屈なコマンドの羅列になっていないか。hook の問いに授業の中で答えているか。日本語として自然か（直訳調、同じ文末の連続、意味のない言い換え）。
- 危ないコマンド（`rm -rf`、`dd`、`mkfs`、`kill -9`、`chmod 777`）には、本物で打つと何が起きるかが書いてあるか。

## 3. 実技をやる

demos と drill の作業を、模範解答を見ずに ask と hint だけで解く。別のやり方2〜3通りでも進めるか、まちがった操作で進んでしまわないかを、try.mjs の `--setup` と check の中身で確かめる。ask があいまいで詰まる所、hint が答えそのものになっている所、done の説明の誤りを直す。

## 4. 直して、通す

- 見つけた誤りは直接直す。問題は `.infra-work/<unit>/<item>.json` を直して `bank.py put`。好みだけの書き換えはしない。
- `python3 scripts/verify_infra.py <unit>/<item>` と `node scripts/infra/verify.mjs --real <unit>/<item>` が PASS。
- 公開してよいと判断した項目だけ `python3 scripts/infra/bank.py publish <unit>/<item>`。直しきれない項目は publish せず、理由を報告する。

自分が見る項目のファイル以外は変えない（練習用のシェルの誤りは `.infra-work/issues.md` へ）。git のコマンドで変更を加えない。`mcp__hearthbot__` で始まるツールを使わない。パッケージを入れない。自分で docker の rm・stop をしない。

報告は短く: publish した項目、解いた答えと違っていた問題とその決着、直した誤り（重いものから）、残る心配。

## 補足

- 練習用シェルは、書いたあとに大きく直した（`<( )`、dash の sh、`trap`、`Ctrl+Z`、`install`、`col`、`/usr/share/common-licenses`、xz の大きさ、nginx の `listen 住所:番号` など。`.infra-work/issues.md` の `[済]`）。`skip`・`unreal`・遠回りな書き方のうち、もう要らないものは外して、確かめられる形にする。
- 作業用のファイルは `/tmp/<自分の担当の名前>/` に置く（ほかの人と名前がぶつかる）。try.mjs・verify.mjs は途中で止めない（コンテナが残る）。止まったときは待つか、`ATONCE=1` で打ち直す。
