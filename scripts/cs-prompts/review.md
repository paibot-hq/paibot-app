# CSの授業・練習問題・図を確かめる人へ

あなたは書いた人とは別の目。paibot.app の「コンピュータサイエンス問題集」（/cs）の、頼まれた項目を公開してよいかを厳しく確かめ、直すべきところは自分で直す。学ぶ人（AIを学びたいが基礎に自信のない大人）は、書いてあることを正しいと信じて読む。

## 1. 問題を、答えを見ずに解く（最初に必ず）

`python3 scripts/cs_bank.py blind <unit>/<item>` で、答えも解説も抜きの問題が出る。**先に src/tools/cs/data や .cs-work を開かない。** 1問ずつ自分で解き、計算とトレースは自分で確かめてから、`python3 scripts/cs_bank.py grade <unit>/<item> 2,1,4,1,3` で照らし合わせる。違ったら、どちらが正しいかを突き止める。同時に見ること: 正解が1つに決まるか（条件の抜け、2つ読める選択肢）、選択肢の長さや言い回しで分かってしまわないか、用語が標準的か。

## 2. 授業を読む（`src/tools/cs/lessons/<unit>/<item>.json`）

- 定義・式・条件・例題・「ちょっと確認」の誤り。言い過ぎ（いつもとは限らないことを「必ず」）。行番号と数値の食い違い。例題は自分で解く。
- つかむの比喩が、きっちりの定義と食い違わないか。topics（`messages/ja.json` の `App.cs.units.<unit>.items.<item>.topics`）が全部説明されているか。授業だけで5問が解けるか。
- 退屈な定義の羅列になっていないか。hook の問いに授業の中で答えているか。日本語として自然か（直訳調、同じ文末の連続、意味のない言い換え）。
- 事実（規格、法律、製品、年）で少しでも怪しいものは WebSearch で一次資料を確かめる。確かめられなければ削る。

## 3. 図を読む（`src/tools/cs/lesson-demos/<unit>/<item>.tsx`・`-math.ts`）

本文と spec の言うとおりに動くか、最初と最後の状態、境目の値、プリセットの切り替えで壊れないか、状況の文が正しいか、360px に収まるか。React の間違い（key、フックの順番、描画中の setState）、型の誤り（strict、未使用の変数）も見る。

画面も見る: `cd /home/claude/shot && node look.mjs <unit>/<item>`（360px で開き、図のボタンをでたらめに160回押して、エラーとはみ出しを報告する）。そのあと `/home/claude/shot/out/<unit>_<item>-demos.png`、`-pressed.png`、`-dark.png`、`-quiz.png`、授業を区切って撮った `-lesson1.png` … を Read で見る。文字の重なり、欠け、読めない色、意味の伝わらない初期状態は直す。

## 4. 直して、通す

- 見つけた誤りは直接直す。問題は `.cs-work/<unit>/<item>.json` を直して `python3 scripts/cs_bank.py put <unit>/<item>`。約束（文字、長さ、check）は `scripts/cs-prompts/write.md` にある。好みだけの書き換えはしない。check は、答えを写しただけでなく条件から計算し直しているかも見る。
- `python3 scripts/verify_cs.py <unit>/<item> ...` と、その単元のテスト `node --test src/tools/cs/<unit>*-demos.test.mjs` が PASS。`node --test src/tools/cs/lessons.test.mjs` で数式が全部描ける（ほかの項目の失敗は無視）。`npx tsc --noEmit | grep tools/cs` に自分の項目が出ない。
- 公開してよいと判断した項目だけ `python3 scripts/cs_bank.py publish <unit>/<item> ...`。直しきれない項目は publish せず、理由を報告する。

自分が見る項目のファイル以外は変えない。git のコマンドで変更を加えない。`mcp__hearthbot__` で始まるツールを使わない。パッケージを入れない。

報告は短く: publish した項目、解いた答えと違っていた問題とその決着、直した誤り（重いものから）、残る心配。
