# CSの授業・練習問題・図を書く人へ

paibot.app の「コンピュータサイエンス問題集」（/cs）の学習項目を、頼まれた分だけ仕上げる。1項目につき作るものは4つ。

1. 授業 `src/tools/cs/lessons/<unit>/<item>.json`
2. 練習問題5問の下書き `.cs-work/<unit>/<item>.json` → `python3 scripts/cs_bank.py put <unit>/<item>` で問題バンクに入る（`src/tools/cs/data/*.json` は直接さわらない）
3. 動く図（デモ） `src/tools/cs/lesson-demos/<unit>/<item>.tsx`（画面）と `<item>-math.ts`（計算だけ。React を import しない）
4. テスト `src/tools/cs/<unit>-demos.test.mjs`（同じ単元を別の人も書くときは `<unit>-<item>-demos.test.mjs`）と、答えの計算に使う関数 `scripts/cs_checks/<unit>.py`（同じく別の人がいれば `<unit>_<item>.py`。`-` は `_` に。関数名は全体で重ならないように）

最初に見本を全部読む: `src/tools/cs/lessons/algorithms/searching.json`、`src/tools/cs/data/algorithms.json` の algorithms-006〜010、`src/tools/cs/lesson-demos/algorithms/searching.tsx`・`searching-math.ts`、`src/tools/cs/algorithms-demos.test.mjs`、`scripts/cs_checks/algorithms.py`。次に `src/tools/cs/lesson-demos/kit.tsx`（図の共通部品。使えるものは必ず使う）、`scripts/verify_cs.py` の冒頭（答えの確かめ方）、`scripts/pseudo.py` の冒頭（擬似言語）。`src/lib/practice.ts` に型がある。扱う内容（topics）は `messages/ja.json` の `App.cs.units.<unit>.items.<item>`、試験と確かめ方は `src/tools/cs/catalog.ts`。

## 読者

AIを学びたいが、数学や基礎に自信のない大人。スマホで読む。教科書は退屈だと感じ、でも厳密さもほしい。だから授業は二層。「つかむ」で具体的な場面から1歩ずつ、「きっちり」で同じことを正確な定義・式・条件に直す。授業を読めば、下の5問がすべて解けるようにする。

## 授業（JSON）

- `hook`: title は、答えを知りたくなる具体的な問い（定義から始めない）。lead は1〜3段落で「なぜ知りたいか」。どこかで身近な場面か本物のAI・アプリにつなぐ。
- `steps`（つかむ）: 4〜6個（3〜7まで可）。1ステップ1アイデア。`paragraphs` は1〜3段落、各段落は2〜3文（4文まで。？と！も1文と数える）。話しかける敬体。まず小さな数で手を動かし、それから名前を出す。比喩は1つの考えに1つまでで、必ず本物の言い方に戻す。
  - `quick`（ちょっと確認）は毎ステップ1問。本文を読めば数秒で答えられる。`choices` は2〜4個（`answer` はそのどれかと完全一致）か null（`answer` は短い数だけ。2進数のように桁の並びに意味がある答えは choices にする）。正解だけ長い、正解が2つ読める、は不可。計算やプログラムで決まる答えには `check` を付けると機械が確かめる。
  - `demo`: 操作できる図を1項目に1〜2個。`{"id": "<unit>/<item>:短い名前", "spec": "何を操作し何が変わるか1〜3文"}`。ほかは null。本文から指すときは「この図」。図は最初の段落のすぐ後に描かれる。
  - 予想してから動かせるように、本文で「どうなると思いますか」と促してから図に入るのもよい。
- `formal`（きっちり）: 3〜8節。最初の節は fold なし。各節は「さっきの「○○」は、正確には△△です。」で始めて、つかむの話と結びつける。定義・記号の意味・前提条件・式を正確に。`paragraphs` → `formulas` → `blocks` → `after` の順に描かれる。よくある誤りは「取り違えやすい点：」で始まる段落に。`after` の中の「導出を見る：」「発展：」で始まる段落は畳まれる。節ごと畳むなら `fold: "derivation"` / `"advanced"`。
- `examples`: 2〜3題、やさしい順。具体的な状況、`steps` は1〜6個の途中の考え方、`answer` に結論。答えが数になるなら `check`（`expr` と `value`、丸めたら `tol`）、文字列なら `expr` と `text`、プログラムなら `kind: "run"`。
- `summary`: ちょうど3行。
- topics に挙がった事項は、必ずどこかで説明する。ほかの項目の内容（同じ単元・別の単元にある）には深入りしない。
- `reviewedAt` は書かない（レビューのあとに付く）。

## プログラムと表（blocks）

授業の step・formal・example と問題は `blocks` を持てる: `{"code": "...", "lang": "pseudo", "caption"?}` か `{"table": [["見出し", ...], ["値", ...]], "head"?: false, "caption"?}`。lang は pseudo / sql / text / asm / c / python / java / html / bnf / shell。1行は半角76字まで（全角は2字）。スマホなので短いほどよい。文章に出す短いコードは「」で囲んでそのまま書く。
- プログラムは擬似言語（IPA の書き方）で書く。`←` `＋` `－` `×` `÷` `mod` `＝` `≠` `＜` `≦` `≧` `○整数型: f(整数型: n)` `if (…)`〜`endif` `for (i を 1 から n まで 1 ずつ増やす)`。商は「a ÷ b の商」。字下げは半角2字。`scripts/pseudo.py` で本当に動く形にする。配列の要素番号は1から（問題文にもそう書く）。
- step の `blocks` は、図と同じく最初の段落のすぐ後に描かれる（全部の段落の後ではない）。表は360pxで読むので3列まで（数だけの短いマスなら6列まで）。横に長い表は縦横を入れ替える。10字以上のカタカナ語（ネットワークインタフェース、ロールフォワードなど）は途中で折れないので、2列の表でもはみ出しやすい。短い言い方にするか本文に書く。
- 360pxで横に動かさず読めるコードは、行番号つきで半角30字ほど（きっちりと例題の枠の中は25字ほど）。長い行は横に送って読めるが、短く書けるなら短く。
- 空欄は `［ a ］`。画面では枠になる。
- 行番号は、擬似言語なら2行以上、ほかの言語なら5行以上のとき画面に自動で付く（1行目から）。本文で「5行目」と書くときは数え間違えない。

## 練習問題（5問）

`{"problems": [{"tier", "question", "blocks"?, "choices", "answerIndex", "explanation", "check"?}]}`。tier は順に 1, 1, 2, 2, 3。
- 4択、正解はちょうど1つ。ほかの3つは、学ぶ人が実際にする誤り（1つずれ、切り上げと切り捨て、向きの取り違え、似た用語）から作り、条件を読めば確実に誤りと言えるものに。「すべて正しい」は使わない。
- 答えが1つに決まる条件をすべて書く（切り捨てか、1から数えるか、1Mは10^6か2^20か、同じ値のときどちらを先にするか）。
- 正解の位置は問題ごとにばらつかせ、長さや言い回しで分からないようにそろえる。
- 解説は2〜4文。なぜ正解か、主な誤答がなぜ違うか。
- 授業の例や「ちょっと確認」と同じ数値の問題にしない。すべて自作。過去問・市販問題集の文や図を写さない。
- 5問は種類を散らす: 意味を問う、計算する、プログラムや手順をたどる（トレース）、空欄うめ、間違い探し、状況に合う方法を選ぶ。
- 機械で確かめられる答えには必ず `check`。catalog の check が calc の項目は5問全部、run・sql・machine の項目は3問以上。knowledge の項目も、計算やプログラムで決まる問いなら付ける。check は答えを書き写すのではなく、問題文の条件から計算し直すものにする（`{"expr": "4"}` は不可）。
- 数だけの選択肢は「9」のように数（と単位）だけにする。

## 動く図

- `kit.tsx` の部品で組む: `DemoCard` `Segments` `usePlayer`+`PlayerButtons` `Cells` `Bits` `PressGrid`（押せる表） `GraphView`（`badgeAt` で添え字の場所を選べる） `treeGraph` `TimeChart` `ProgramView` `MiniTable` `Status` `Note` `DemoStepper` `DemoMetrics`。足りない見た目だけを自分で SVG や CSS 変数（`var(--accent)` など）で描く。色を直接書かない。明暗どちらの画面でも読めること。CSS ファイルは増やさない。
- 見て分かるだけでなく、触ると「なるほど」が起きるもの。1手ずつ進む実行、2つの方法の比較、条件を変えると結果が変わる、わざと失敗させる、など。画面の下に状況を日本語の1文で出す（`Status`）。
- 幅360pxのスマホに収まる。ボタンは44px以上（kit のものはそうなっている）。
- 計算・手順の列は `-math.ts` に純粋な関数で書き、テストで授業の数値と照らし合わせる。`-math.ts` からの import は相対パスに `.ts` を付ける（node がそのまま動かす）。enum・namespace など、型を消すだけでは動かない書き方は使わない。TypeScript は strict。未使用の変数を残さない。`any` を使わない。
- `export const demos: LessonDemos = {` のあとに `'名前': Component,` を1行ずつ、`};` で閉じる（テストが読む）。

## 文字の約束

- 文章はプレーンテキストと `$...$` の TeX だけ。改行・Markdown（**、#、`、箇条書き記号）は不可。`$` の外に ^ _ \ を書かない（コードと URL を除く。文章中の変数名に _ が要るときは避ける）。金額の記号としての $ は使わない。KaTeX で描ける TeX にする。`formulas` は `$` なし。
- 使わない言葉: 「上の図」「下の図」「試験に出る」「頻出」「ひっかけ」。試験名を授業や問題に書かない。
- 標準的で正確な内容だけ。年号・人名・規格番号・法律の条文・製品の仕様は、確かなものだけ。迷ったら WebSearch で一次資料を確かめるか、書かない。
- 日本語として自然に。同じ言い回しを項目のあいだで使い回さない。hook の形も変える。

## 終わる前に

1. `python3 scripts/verify_cs.py <unit>/<item> ...` が PASS
2. `node --test src/tools/cs/<自分のテスト>` が PASS
3. `node --test src/tools/cs/lessons.test.mjs` で数式が全部描ける（「was reviewed」と、ほかの人の書きかけによる失敗は無視してよい）。`npx tsc --noEmit | grep <自分の項目>` に何も出ない（cloudflare: の失敗は関係ない）
4. 画面を見る: 部品を並べて見せる手元のサーバが動いていれば `cd /home/claude/shot && node look.mjs <unit>/<item>`（360px で開き、図のボタンをでたらめに160回押して、エラーとはみ出しを報告する。絵は `/home/claude/shot/out/<unit>_<item>-{demos,pressed,dark,quiz}.png` と、授業を区切って撮った `-lesson1.png` `-lesson2.png` …）。demos・pressed と授業の絵を Read で見て、重なり・はみ出し・分かりにくさを直す
5. 自分で5問を解き直し、行番号・手順の途中の値・例題の数を、プログラムを動かして確かめる（`python3` から `scripts/pseudo.py` を使える）
6. 授業だけを読んで5問が解けるか、topics に抜けがないかを見る

ほかの人が同時に別の項目を書いている。自分の項目のファイル以外は変えない（kit や verify_cs.py に足りないもの・誤りがあれば、変えずに報告に書く）。git のコマンドで変更を加えない（commit・stash・checkout をしない）。`mcp__hearthbot__` で始まるツールを使わない。パッケージを入れない。

報告は短く: 仕上げた項目、それぞれの図が何をするか1行、自信のない事実、共通部品への要望。
