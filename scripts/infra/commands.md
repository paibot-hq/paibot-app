# 練習用シェルのコマンドを書く人へ

paibot.app の Linux の授業（/infra/linux）には、ブラウザの中だけで動く練習用のシェルがある。本物の Linux ではなく、ファイル・プロセス・サービス・ネットワークのまねで、外には何もつながらない。学ぶ人はここでコマンドを打ち、出力を読んで覚える。だから、出力・エラー文・終了ステータスは、本物の Ubuntu 24.04（と、dnf などは AlmaLinux 9）と同じにする。

## 作り

- `src/tools/infra/shell/shell.ts`（bash の本体）、`builtins.ts`、`vfs.ts`（inode のファイルシステム）、`machine.ts`（コンピューター1台と、時計・複数台の World）、`world.ts`（pc01 = Ubuntu、server01 = AlmaLinux の初期状態）、`state.ts`（サービス・ログ・ネットワーク・ファイアウォール・パッケージなど、家族をまたぐ状態）。まずこれらを全部読む。
- コマンドは `src/tools/infra/shell/commands/<家族>.ts` に `programs({ 名前(ctx, args) {...} })` で登録する。`commands/shell.ts` が見本。`ctx.out` `ctx.err` `ctx.fail` `ctx.in.all()` `ctx.in.readLine()` `ctx.outTty`、`ctx.m`（機械）、`ctx.sh`（シェル。`cred` `cwd` `env()` `wait()` `host.ask()` `host.screen()`）。戻り値が終了ステータス。
- `world.ts` の `sbin('useradd', ...)`（/usr/sbin に置く）、`only('ubuntu', 'apt', ...)`（片方だけにある）、`prepare(m => {...})`（起動時のファイルや状態を置く）を使う。`prepare` で置く設定ファイルは、本物の内容をもとに、学習に要る行が見えるように短くしてよい（短くしたファイルの先頭にそう書く）。
- 状態は `m.part('名前', ...)` に、ただのデータで持つ（関数・クラス・Map は不可。複製できなければならない）。サービス・ポート・ログ・パッケージ・ネットワークは必ず `state.ts` の関数を通す。足りない項目は `state.ts` に足してよい（ほかの家族も同時に触るので、小さく足し、既存の形を変えない）。
- ファイルやパイプの中身は JS の文字列で、UTF-8 でないバイトは1つが1文字 U+DC80〜U+DCFF になる。バイトで扱うときは `vfs.ts` の `bin`（1バイト1文字 U+0000〜U+00FF にする）と `unbin`（元に戻す）を通し、バイト列をそのまま `ctx.out` やファイルに渡さない。終わりのない入力（/dev/zero など）は `Input.bytes(n)` で必要な分だけ取る。
- 時刻は `m.now()`、乱数は `m.world.random()`。`Date.now()` `Math.random()` は使わない。待つのは `ctx.sh.wait(秒)`。
- 画面全体を使うもの（less、vi、top）は `Screen` を作って `ctx.sh.host.screen(app)`。キーは 'a' 'Enter' 'Esc' 'Up' 'PageDown' 'C-c' などの文字列。
- 本物の動きを全部はまねできない。学ぶ人が打ちそうなオプション（下の出題範囲と、よく使うもの）は正しく動かし、対応していないオプションは、本物と同じ「invalid option」ではなく `このオプションは練習用の環境では使えません` と日本語で標準エラーに出して終了ステータス 2 にする（黙って無視しない）。
- 練習用に作った固定の値（CPU の型番、ディスクの大きさなど）は、互いに食い違わないこと（lsblk と df と /proc と lscpu）。

## 確かめ方（必ず）

1. 本物の Ubuntu 24.04 がコンテナで動いている。名前は頼みに書いてある。`docker exec <名前> ...` で自由に調べてよい（壊してもよい。作り直しは `bash /home/claude/lab/mk.sh <名前>`）。AlmaLinux は `docker run --rm almalinux:9 ...`（外のリポジトリには届かない）。
2. 打ちそうなコマンド列を `src/tools/infra/cases/<家族>.json` に書き（形は `core.json` と `scripts/infra/compare.mjs` の冒頭）、`export PATH=/opt/node24/bin:$PATH; node scripts/infra/compare.mjs <名前> src/tools/infra/cases/<家族>.json` で本物と比べる。食い違いは、まね側を直す。練習用にわざと変えた所だけ `skip` に理由を書く。日時・PID・inode など実行ごとに変わるものは `ignore` の正規表現で吸収する（広げすぎない）。
3. 全部合ったら `--record` を付けて本物の出力を残す。`node --test src/tools/infra/shell.test.mjs` が通ること。
4. 100 行以上のコマンド列を目安に、正しい使い方だけでなく、よくある打ち間違い（ファイルがない、権限がない、引数が足りない、ディレクトリを指定した）も入れる。
5. `npx tsc --noEmit -p tsconfig.json 2>&1 | grep tools/infra`（`.react-router` の型がないという誤りは無視してよい）で自分のファイルに誤りがないこと。strict。`any` と未使用の変数は不可。enum・namespace・コンストラクタの引数プロパティなど、型を消すだけでは動かない書き方は不可。import は相対パスに `.ts` を付ける。

## 約束

- コードの流儀はまわりのファイルに合わせる（短い関数、必要な所だけの英語コメント、長めの行）。
- 自分の家族のファイルだけを書く。`shell.ts` `builtins.ts` `vfs.ts` `machine.ts` `world.ts` に誤りや足りないものを見つけたら、小さな修正なら直してよい（ほかの人も同時に使っているので、直前に読み直し、形を変えない）。大きければ報告に書く。`commands/index.ts` には自分の import を1行足す。
- 本物のサイト名・IP・会社名を使わない。例は example.com / example.lan / 192.0.2.0/24・198.51.100.0/24・203.0.113.0/24 と、192.168.1.0/24 の2台（pc01 = .10、server01 = .20、ルーター = .1）。
- git のコマンドで変更を加えない（commit・stash・checkout をしない）。`mcp__hearthbot__` で始まるツールを使わない。npm / pip のパッケージを入れない。自分のコンテナ以外のコンテナを止めない。ほかの人の作業中のファイルで動かないときは、少し待って試し直す。
- 報告は短く: 対応したコマンドと主なオプション、わざと本物と変えた所、できなかった所。
