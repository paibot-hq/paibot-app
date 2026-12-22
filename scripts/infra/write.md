# Linux の授業・実技・問題を書く人へ

paibot.app の「Linux 問題集」（/infra/linux）の学習項目を、頼まれた分だけ仕上げる。1項目につき作るものは3つ。

1. 授業 `src/tools/infra/linux/lessons/<unit>/<item>.json`
2. 実技（ブラウザの中の端末） `src/tools/infra/linux/labs/<unit>/<item>.json`
3. 練習問題5問の下書き `.infra-work/<unit>/<item>.json` → `python3 scripts/infra/bank.py put <unit>/<item>` で問題バンクに入る（`src/tools/infra/linux/data/*.json` は直接さわらない）

最初に見本を全部読む: `lessons/shell/redirects.json`、`labs/shell/redirects.json`、`data/shell.json` の shell-011〜015。次に `scripts/infra/verify.mjs` の冒頭（コマンドと答えの確かめ方）と `src/tools/infra/lab-types.ts`（実技の型）。`src/lib/practice.ts` に授業の型がある。扱う内容（topics）は `messages/ja.json` の `App.infraLinux.units.<unit>.items.<item>`、対応する出題範囲の番号は `src/tools/infra/linux/catalog.ts`。

出題範囲は LPI-Japan の公式ページ https://linuc.org/linuc1/range/101.html と 102.html（WebFetch で読む）の **Version 11.0**。自分の番号（1.04.3 など）の「重要な知識範囲」「重要なファイル、用語、ユーティリティ」に挙がる物は、担当の項目のどこかで必ず触れる。項目の分け方は catalog を見る（ほかの項目にある物には深入りしない）。範囲は抜けを見つけるためだけに使い、文章は写さない。古い物（ifconfig、yum、ntpd、iptables、SysVinit）を主役にしない。

## 読者

基礎に自信のない大人。スマホで読む。教科書は退屈だと感じ、でも厳密さもほしい。だから授業は二層。「つかむ」で具体的な場面から1歩ずつ、「きっちり」で同じことを正確な定義・書き方・条件に直す。授業を読めば、下の5問がすべて解けるようにする。コマンドの一覧表を読ませるのではなく、「困った場面 → 打つ → 何が起きたか → なぜか」で進める。

## 練習用のコンピューター

ブラウザの中だけで動くまね（`src/tools/infra/shell/`）で、出力は本物にそろえてある。書く前に、自分の項目のコマンドを必ず打ってみる:

    export PATH=/opt/node24/bin:$PATH
    node scripts/infra/try.mjs [--real] [--root] [--on server01] [--cwd 場所] [--setup 'rootで先に動かす行'] 'コマンド' 'コマンド' ...

`--real` は本物の Ubuntu 24.04（コンテナ）でも打って、違う所だけ `≠ REAL` と出す。入力を聞かれるときは `'vi memo <<< ihello<Esc>:wq<Enter>'` のように ` <<< ` の後ろに書く（パスワードなど）。

- pc01: Ubuntu 24.04、192.168.1.10（enp0s3、systemd-networkd）。ふだんの端末。空のディスク sdb（10G）・sdc（5G）、`sudo practice-usb plug` で USB メモリが挿さる。
- server01: AlmaLinux 9、192.168.1.20（enp1s0、NetworkManager、firewalld）。同じく sdb・sdc。
- どちらも利用者は student（パスワードも student、sudo はパスワードなし）。rootで始める実技は `"user": "root"`。
- 名前が引ける相手は example.com / example.net / example.lan の数個だけ（`files.example.net` にファイル置き場。`/mirror/words.txt` はわざとチェックサムが合わない）。時計は 2027-01-18 09:00 JST から進む。
- 知っておくこと: tree・nmap・jq・nginx などは、先に入れないと無い。pc01 の docker は `apt install docker.io`。`yes` は、ファイルやパイプへは1万行で止まる（`> /dev/null` なら回り続ける）。長い一覧は本物と同じく less が開くので、授業に見せる出力には `--no-pager` を付けるか `| head` にする。server01 の chronyd は、始めから `ntp.example.lan` に合わせている。`pr` `cpio` `zip` `strings` は無い。SELinux は無い。
- 足りないコマンドやオプション、本物との違いを見つけたら、**まね側は直さず** `.infra-work/issues.md` に1行足し（打った行、本物の出力、練習用の出力）、その項目では別の書き方にする。どうしても要るものは報告に「必要」と書く。

## 授業（JSON）

- `hook`: title は、答えを知りたくなる具体的な問いか場面（定義から始めない。40字まで）。lead は1〜3段落で「なぜ知りたいか」。どこかで身近な場面か、本物の仕事・AI・サーバーにつなぐ。
- `steps`（つかむ）: 4〜6個（3〜7まで可）。1ステップ1アイデア。`paragraphs` は1〜3段落、各段落は2〜3文（4文まで。？と！も1文と数える）。話しかける敬体。まず打って見せ、それから名前を出す。比喩は1つの考えに1つまでで、必ず本物の言い方に戻す。
  - `blocks` は最初の段落のすぐ後に描かれる（全部の段落の後ではない）。本文から指すときは「この端末」「この結果」など。
  - `quick`（ちょっと確認）は毎ステップ1問。本文を読めば数秒で答えられる。`choices` は2〜4個（`answer` はそのどれかと完全一致）か null（`answer` は数だけ）。正解だけ長い、正解が2つ読める、は不可。コマンドで決まる答えには `check` を付ける。
  - `demo`: 打てる端末を1項目に1〜2個。`{"id": "<unit>/<item>:短い名前", "spec": "何を打って何が分かるか1文"}`。ほかは null。中身は labs の `demos.短い名前`。
- `formal`（きっちり）: 3〜6節。最初の節は `"fold": null`。各節は「さっきの「○○」は、正確には△△です。」の形で始めて、つかむの話と結びつける（言い回しは少しずつ変えてよい）。`paragraphs` → `blocks` → `after` の順に描かれる。よくある誤りは「取り違えやすい点：」で始まる段落に。`after` の中の「発展：」で始まる段落は畳まれる。節ごと畳むなら `"fold": "advanced"`。ディストリビューションで違う所（Debian系とRHEL系の設定ファイルの場所など）はここに書く。
- `examples`: 2〜3題、やさしい順。`{"title", "prompt", "steps": [1〜6個], "blocks"?, "answer", "check"?}`。具体的な困りごとを解く。
- `summary`: ちょうど3行。
- topics に挙がった事項は、必ずどこかで説明する。CS 問題集に同じ話の理論がある所（OS のプロセス、IP アドレスの計算など）は、ここでは打って確かめるほうに絞る。
- `reviewedAt` は書かない（レビューのあとに付く）。

## コマンドと出力（blocks）

`{"code", "lang", "caption"?, "run"?}` か `{"table": [["見出し", ...], ["値", ...]], "head"?: false, "caption"?}`。lang は shell（`$ コマンド` と出力）、bash（スクリプトや、出力なしのコマンド）、ini、conf、yaml、text。
- shell のブロックは必ず `run` を付ける（`{}` でよい）。`{"setup"?: rootで先に動かす, "user"?, "machine"?, "cwd"?, "type"?: [[...]], "ignore"?: [正規表現], "unreal"?: "理由"}`。verify.mjs が練習用と本物の両方で打って、出力が書いたとおりかを確かめる。root で打つ行は `# ` で始める。出力を省く所は `…` だけの行。動かせないものだけ `{"skip": "理由"}`。
- bash・ini・conf・yaml は5行以上で行番号が付く（shell と text には付かない）。
- 日付・時刻・PID・inode のような毎回変わるものは、`ignore` に最小の正規表現を書くか、`…` で省く。
- 1行は半角80字まで（全角は2字）、読みやすいのは40字まで。出力は、話に要る行だけが出るコマンドにする（長い出力をそのまま貼らない）。
- 表は360pxで読むので3列まで。表のマスの中でも `code` が使える。

## 実技（labs）

`{"demos": {"名前": Lab}, "drill": Lab}`。Lab は `{"title", "intro"?, "machine"?, "user"?, "cwd"?, "setup"?, "clock"?, "tasks": [...], "unreal"?, "ignore"?}`。
- demos は授業の途中で打つ小さな端末（作業1〜3個）。drill は授業のあとの「実技」で、授業で学んだことを使う4〜6個。1つの場面（引き継いだサーバー、散らかったフォルダー、つながらない朝…）でつなげる。前の作業の結果を次で使ってもよい。
- 作業は `{"ask", "hint", "answer", "check", "done"}`。ask は「何をどうしたいか」（使うコマンド名を言うかは難しさで決める。drill では授業で出た範囲で、名前を言わないものを混ぜる）。答えが1つに決まるよう、ファイル名・場所・権限の値まで書く。hint は答えの1歩手前。answer は打つ行（複数なら配列、聞かれて入力するなら `{"run", "type": [...]}`。前で動いているコマンドへの Ctrl+C・Ctrl+Z は `{"run": "sleep 300", "type": ["<C-z>"]}`）。done は「何が起きたか」を1〜2文で。
- `check` は**やり方ではなく結果**で判定する。`state`（root が別の場所で動かすテスト。複製の上で動くので何をしても壊れない。`~` は root のホームなので `/home/student/...` と書く）、`shell`（打つ人のシェルの中のテスト。変数・エイリアス・今いる場所・ジョブ。ジョブは `jobs | grep -q 'Stopped.*sleep 300'` のように。`( )` の中の `jobs` には、本物と同じく何も出ない）、`out: true`（出力が模範解答と同じ。`ls` の色などは無視される）、`ran`（打った行の正規表現。man・history など跡が残らないものだけ。広めに書く）、`fails: true`（失敗してよい）。別のコマンドや書き方（`chmod 640` と `chmod u=rw,g=r,o=`）でもできた人が進めること。
- 判定は1行打つたびに行われる。打つ前から満たしている check、答えの途中の行で満たす check は不可（verify.mjs が見る）。
- `"clock": true` で「時計を進める」ボタンが出る（cron・タイマー・ログ）。模範解答の中で時間を進めるには `sleep 60` と打つ（練習用の時計だけが進む）。
- setup は root で動く。学ぶ人のファイルは `chown student:` を忘れない。
- 本物のコンテナでは試せないもの（server01、2台、ディスク、ネットワーク設定、時計、USB、docker）は `"unreal": "理由"`。それ以外は本物でも通すこと。

## 練習問題（5問）

`{"problems": [{"tier", "question", "blocks"?, "choices", "answerIndex", "explanation", "check"?}]}`。tier は順に 1, 1, 2, 2, 3。
- 4択、正解はちょうど1つ。ほかの3つは、学ぶ人が実際にする誤り（似たオプション、順番、対象の取り違え、消えるか残るか）から作り、条件を読めば確実に誤りと言えるものに。存在しないオプションばかりにしない。「すべて正しい」は使わない。選択肢はコマンドなら `code` で囲む。
- 答えが1つに決まる条件（利用者は誰か、今いる場所、ディストリビューション、ファイルの有無）を書く。
- 正解の位置は問題ごとにばらつかせ、長さや言い回しで分からないようにそろえる。
- 解説は2〜4文。なぜ正解か、主な誤答がなぜ違うか（それを打つと何が起きるか）。
- 5問は種類を散らす: 意味を問う、出力を予想する、目的に合うコマンドを選ぶ、設定ファイルの行を読む・直す、原因を見つける。暗記だけの問い（「○○するオプションは？」）は1問まで。
- コマンドで決まる問いには必ず `check`。catalog の check が shell の項目は5問中3問以上（できるだけ全部）。`{"kind": "out", "run", "values"?}`（出力が正解だけと一致）か `{"kind": "choice", "test" か "out" か "shell"}`（各選択肢を実際に打ち、正解だけがテストを満たす）。答えを書き写しただけの check（`echo 3`）は不可。
- 授業の例・「ちょっと確認」・実技と同じ問いにしない。**すべて自作。過去問・市販の問題集・ほかのサイトの問題文や例を写さない。**

## 文字の約束

- 文章はプレーンテキストと `` `コード` `` と `$...$` の TeX だけ。コマンド名・オプション・ファイル名・パス・出力の一部は必ず `` ` `` で囲む。改行・ほかの Markdown（**、#、箇条書き記号）は不可。「」は言葉の強調と引用だけに使う。
- 使わない言葉: 「上の図」「下の図」「試験に出る」「頻出」「ひっかけ」「過去問」。試験名（LinuC・LPIC）を授業・実技・問題に書かない。
- 標準的で正確な内容だけ。既定値・ファイルの場所・バージョンで変わる動きは、try.mjs --real か、本物の man（`try.mjs --real 'man ls | col -b | head -50'`）、公式の文書（WebSearch / WebFetch）で確かめる。確かめられないことは書かない。
- 日本語として自然に。同じ言い回しを項目のあいだで使い回さない。hook の形も変える。実在の会社・人・サイトの名前や IP アドレスを使わない（例の番号は 192.168.1.0/24、192.0.2.0/24、198.51.100.0/24、203.0.113.0/24）。

## 終わる前に

1. `python3 scripts/verify_infra.py <unit>/<item>` が PASS
2. `node scripts/infra/verify.mjs --real <unit>/<item>` が PASS（まず `--real` なしで。1項目10〜30秒）
3. 自分で5問を解き直し、授業だけを読んで5問と実技が解けるか、topics と出題範囲に抜けがないかを見る
4. drill の各作業を、模範解答と**違うやり方**でも試す（try.mjs に `--setup` と check の中身を渡す）。よくある別解で進めないなら check を直す

ほかの人が同時に別の項目を書いている。自分の項目のファイル以外は変えない（`.infra-work/issues.md` に足すのはよい）。git のコマンドで変更を加えない。`mcp__hearthbot__` で始まるツールを使わない。パッケージを入れない。コンテナは try.mjs と verify.mjs に任せる（自分で docker の rm・stop をしない）。1つの見本や道具に誤りがあれば、直さずに報告に書く。

報告は短く: 仕上げた項目、verify の結果の行、自信のない事実、練習用に足りなかったもの。
