# Linux 問題集の計画

> 2026年12月22日作成。「Linux 問題集」（`/infra/linux`）の範囲、作り、確かめ方と、このあと作る CCNA・AWS への使い回し方をまとめます。画面と授業の仕組みは AI・データサイエンス問題集（`docs/plans/ai-ds-practice.md`）、コンピュータサイエンス問題集（`docs/plans/cs-practice.md`）と同じです。アプリの一覧には載せず、検索にも出していません。

## 1. 方針

- 範囲は「LinuC レベル1 Version 11.0」（101・102、2027年1月12日開始）の公開されている出題範囲を参考にする。`ip`・`dnf`・`chrony`・`firewalld` が主役で、`ifconfig`・`yum`・`ntpd`・`iptables` は扱わない。Version 10.0 の試験は2028年1月まで残る。
- LinuC は LPI-Japan の認定試験。過去の試験問題・市販の教材は使わず、問題はすべて自作する。ページには非公式と書く。
- 読むだけでなく、ブラウザの中の端末でコマンドを打って覚える。OS やネットワークの理論は `/cs` にあるので、ここでは打って確かめるほうに絞る。

## 2. 練習用のコンピューター（`src/tools/infra/shell/`）

ページの中だけで動くまねで、外には何もつながらず、打った内容も送らない。pc01（Ubuntu 24.04）と server01（AlmaLinux 9）の2台。本物の小さな Linux を動かす `/linux`（v86）では、systemd・apt・dnf・2台の通信・決まった初期状態からの採点ができないので、別に作った。

- `shell.ts` ほか: bash の本体、inode のファイルシステム、時計。`commands/` に家族ごとのコマンド。書き方は `scripts/infra/commands.md`。
- 端末の画面は `terminal.tsx`、実技（データ）の型は `lab-types.ts`、判定は `lab.ts`。作業ができたかは、やり方ではなく結果（root のテスト、シェルの中のテスト、模範解答と同じ出力）で見る。
- 端末を開いたときだけ読み込む（圧縮後およそ0.75MB）。

本物との主な違い: 時計は2027年1月18日から始まる。`man` は日本語の短いもの。置いてある設定ファイル・パッケージの一覧は短くしてある。対応していないオプションは「練習用の環境では使えません」と出る。知られている細かな違いは授業では使っていない。

## 3. 確かめ方

| 何を | どうやって |
| --- | --- |
| コマンドの出力 | `scripts/infra/compare.mjs` が、同じ行を本物の Ubuntu 24.04（コンテナ、`scripts/infra/real/`）で打って比べる。本物の出力は `src/tools/infra/cases/` に残し、`npm test` が毎回照らし合わせる |
| 授業・実技・問題のコマンド | `scripts/infra/verify.mjs [--real]` が、載せているコマンドを全部打つ。実技は、打つ前はできていない・模範解答でできる、を確かめ、問題は正解の選択肢だけが条件を満たすことを確かめる |
| 形と言葉 | `scripts/verify_infra.py` |
| 内容 | 書いたのとは別の Claude のセッションが、答えを伏せて解き、一次資料で確かめて直した（`scripts/infra/review.md`）。別の会社のモデルによるレビューはしていない |
| 画面 | `tests/e2e/linux.mjs` |

**本物で確かめていないもの**: AlmaLinux の多くの動き（コンテナの基本イメージにないもの）、ディスクの分割と LVM の一部、USB、カーネルモジュール、2台の通信、時計を進める動き、docker。これらは仕様と手引き、似た環境での確認に基づく。実技と問題には、その理由が `unreal` に書いてある。

## 4. 項目と出題範囲

| 単元 | 項目 | 主題 |
| --- | --- | --- |
| コマンドの基本 | `shell/first-steps` はじめの一歩 | 1.03.2、1.04.1 |
| コマンドの基本 | `shell/command-line` シェルの使い方 | 1.04.1 |
| コマンドの基本 | `shell/redirects` リダイレクトとパイプ | 1.04.3 |
| コマンドの基本 | `shell/filters` 文字を加工するコマンド | 1.04.2 |
| コマンドの基本 | `shell/regex` 正規表現で探す | 1.04.4 |
| コマンドの基本 | `shell/editor` vi でファイルを編集する | 1.04.5 |
| ファイルとディレクトリ | `files/operations` ファイルの操作 | 1.03.2 |
| ファイルとディレクトリ | `files/permissions` パーミッションと所有者 | 1.03.1 |
| ファイルとディレクトリ | `files/special-permissions` umask と特別な権限 | 1.03.1 |
| ファイルとディレクトリ | `files/links` ハードリンクとシンボリックリンク | 1.03.3 |
| ファイルとディレクトリ | `files/locations` 置き場所の決まりと探し方 | 1.03.4、1.03.2 |
| ファイルとディレクトリ | `files/archives` まとめる・圧縮する | 1.03.2 |
| プロセスと起動 | `processes/processes` プロセスを見る・止める | 1.02.2 |
| プロセスと起動 | `processes/jobs` ジョブとバックグラウンド | 1.02.2 |
| プロセスと起動 | `processes/systemd` 起動の流れと systemd | 1.02.1 |
| シェルの設定とスクリプト | `scripting/environment` シェルの環境を整える | 1.08.1 |
| シェルの設定とスクリプト | `scripting/basics` シェルスクリプトを作る | 1.08.2 |
| シェルの設定とスクリプト | `scripting/control` 条件・くり返し・関数 | 1.08.2 |
| ユーザーと権限の管理 | `accounts/users` ユーザーとグループ | 1.10.1 |
| ユーザーと権限の管理 | `accounts/privileges` sudo とアカウントの守り方 | 1.12.1 |
| ソフトウェアの管理 | `packages/debian` apt と dpkg（Debian系） | 1.05.1 |
| ソフトウェアの管理 | `packages/rpm` dnf と rpm（RHEL系） | 1.05.2 |
| ハードウェアとディスク | `disks/hardware` ハードウェアとカーネルモジュール | 1.06.1 |
| ハードウェアとディスク | `disks/partitions` パーティションと LVM | 1.06.2 |
| ハードウェアとディスク | `disks/filesystems` ファイルシステムとマウント | 1.06.3 |
| ネットワーク | `network/protocols` アドレスとポート | 1.09.1 |
| ネットワーク | `network/configuration` ネットワークの設定 | 1.09.2 |
| ネットワーク | `network/troubleshooting` つながらないときの調べ方 | 1.09.3 |
| ネットワーク | `network/transfer` ファイルを送る・取ってくる | 1.09.4 |
| システムの運用 | `operations/scheduling` 決まった時刻に動かす | 1.10.2 |
| システムの運用 | `operations/logging` ログを読む・まとめる | 1.11.2 |
| システムの運用 | `operations/time` 時刻を合わせる | 1.11.1 |
| システムの運用 | `operations/localization` 言語と文字コード | 1.10.3 |
| セキュリティ | `security/services` 開いているポートを閉じる | 1.12.2 |
| セキュリティ | `security/ssh-keys` SSH の公開鍵認証 | 1.12.3 |
| セキュリティ | `security/gpg` GnuPG で暗号化と署名 | 1.12.3 |
| はじめるための準備 | `setup/access` つなぐ・切る・電源を切る | 1.01.1 |
| はじめるための準備 | `setup/install` Linux を入れる | 1.01.2 |
| はじめるための準備 | `setup/desktop` デスクトップ環境 | 1.01.3 |
| 仮想化とクラウド | `cloud/containers` 仮想マシンとコンテナ | 1.13.1 |
| 仮想化とクラウド | `cloud/cloud` クラウドで Linux を使う | 1.13.2 |
| オープンソース | `culture/licenses` オープンソースとライセンス | 1.07.1 |

## 5. CCNA・AWS への使い回し

- 本を1冊足すのに要るもの: `src/tools/infra/<本>/`（`catalog.ts`、`lessons.ts`、`problems.ts`、薄いページ4つ、`data/`・`lessons/`・`labs/`）、`src/routes.ts` の5行、`messages/*.json` の `App.<本>`。noindex は `/infra` 全体にかかっている。
- 端末の画面（`terminal.tsx`・`term-buffer.ts`）と実技の型は、Linux に限らない。CCNA のルーター・スイッチの操作は別の「機械」を書き、`openLab` にあたるものを差し替える。Linux 側の `network` 単元の状態（`net-*.ts`）は、つながる相手として使える。
- 書く人・確かめる人への頼み方（`scripts/infra/write.md`・`review.md`）と道具（`bank.py`・`verify.mjs`・`try.mjs`）は、本の場所を変えればそのまま使える。
- 進め方: 見本を1項目作って道具を通す → 手分けして書く → 練習用の足りない所を直す → 別の目で答えを伏せて解く → 公開の印を付ける。
