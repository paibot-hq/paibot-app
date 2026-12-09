---
publishedOn: "2026-12-08"
title: "Cloudflare Workersの本番デプロイが止まった日"
description: "起動確認に失敗し、配信設定は旧版に戻りました。アップロード済みの新版が未デプロイのまま残り、次のリリースも止まりました。"
category: "infra"
tags: ["Cloudflare","Workers","デプロイ","CI","障害対応"]
minutes: 9
type: "障害の記録"
level: "Cloudflare Workers に CI からデプロイしている人向け"
takeaway: "段階的デプロイの「0%で新しい版を試す」確認は、設定が各地のデータセンターに届くまで効きません。失敗すると、アップロードした版が「最新だがデプロイされていない」まま残り、Cloudflare は鍵の変更を拒みます。デプロイのたびに鍵を入れ直す手順は、そこで全部止まります。"
order: 23
sources:
  - { title: "Cloudflare Workers — Gradual deployments", url: "https://developers.cloudflare.com/workers/configuration/versions-and-deployments/gradual-deployments/" }
  - { title: "Cloudflare Workers — Versions & deployments", url: "https://developers.cloudflare.com/workers/configuration/versions-and-deployments/" }
  - { title: "Cloudflare Workers — Secrets", url: "https://developers.cloudflare.com/workers/configuration/secrets/" }
  - { title: "Workers Logs", url: "https://developers.cloudflare.com/workers/observability/logs/workers-logs/" }
---

## 先に結果

問題データを追加した変更が、開発環境までは届いたものの、[paibot.app](https://paibot.app/) の本番には出ませんでした。最初の失敗は、新しい版が起動するかを確かめる段階でした。

このサイトは、mainにマージするとCIが検査し、開発、本番の順にCloudflare Workersに出す構成です。

<figure class="diagram"><svg viewBox="0 0 400 442" role="img" aria-labelledby="ds-t"><title id="ds-t">本番デプロイが止まるまで</title><defs><filter id="ds-sh" x="-10%" y="-20%" width="120%" height="150%"><feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-color="#000" flood-opacity=".10"/></filter><linearGradient id="ds-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--accent);stop-opacity:.09"/><stop offset="1" style="stop-color:var(--accent);stop-opacity:0"/></linearGradient><marker id="ds-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M1 1.5L9 5L1 8.5z" class="d-arrowhead"/></marker></defs><g class="k-n"><rect x="24" y="8" width="352" height="52" rx="11" class="d-node" filter="url(#ds-sh)"/><circle cx="48" cy="34" r="14" class="d-badge"/></g><g class="k-n"><g transform="translate(39,25) scale(.75)" class="d-ico"><path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/></g></g><text x="70" y="32" class="d-ntitle">鍵を入れる(secret put)</text><text x="70" y="47" class="d-nsub">毎回。入れるたびに版ができ、100%で出る</text><path d="M200 62 V80" class="d-path" marker-end="url(#ds-a)"/><circle r="3" class="d-dot" opacity="0"><animateMotion dur="1.4s" begin="1s" repeatCount="indefinite" path="M200 62 V80"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.15;.85;1" dur="1.4s" begin="1s" repeatCount="indefinite"/></circle><g class="k-a"><rect x="24" y="82" width="352" height="52" rx="11" class="d-node" filter="url(#ds-sh)"/><circle cx="48" cy="108" r="14" class="d-badge"/></g><g class="k-a"><g transform="translate(39,99) scale(.75)" class="d-ico"><path d="M7 18a4 4 0 0 1-.5-8 5.5 5.5 0 0 1 10.7 1.2A3.4 3.4 0 0 1 17 18z"/></g></g><text x="70" y="106" class="d-ntitle">新しい版をアップロード</text><text x="70" y="121" class="d-nsub">まだ誰にも配らない</text><path d="M200 136 V154" class="d-path" marker-end="url(#ds-a)"/><circle r="3" class="d-dot" opacity="0"><animateMotion dur="1.4s" begin="1.5s" repeatCount="indefinite" path="M200 136 V154"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.15;.85;1" dur="1.4s" begin="1.5s" repeatCount="indefinite"/></circle><g class="k-a"><rect x="24" y="156" width="352" height="52" rx="11" class="d-node" filter="url(#ds-sh)"/><circle cx="48" cy="182" r="14" class="d-badge"/></g><g class="k-a"><g transform="translate(39,173) scale(.75)" class="d-ico"><path d="M12 3l9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/></g></g><text x="70" y="180" class="d-ntitle">前の版 100% + 新しい版 0%</text><text x="70" y="195" class="d-nsub">この設定が、各地のデータセンターに届いていく</text><path d="M200 210 V228" class="d-path" marker-end="url(#ds-a)"/><circle r="3" class="d-dot" opacity="0"><animateMotion dur="1.4s" begin="0s" repeatCount="indefinite" path="M200 210 V228"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.15;.85;1" dur="1.4s" begin="0s" repeatCount="indefinite"/></circle><g class="k-w"><rect x="24" y="230" width="352" height="52" rx="11" class="d-node" filter="url(#ds-sh)"/><circle cx="48" cy="256" r="14" class="d-badge"/></g><g class="k-w"><g transform="translate(39,247) scale(.75)" class="d-ico"><path d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5L20 20"/></g></g><text x="70" y="254" class="d-ntitle">新しい版を名指しして確認</text><text x="70" y="269" class="d-nsub">IADには届いておらず、前の版が6回答えた</text><path d="M200 284 V302" class="d-path" marker-end="url(#ds-a)"/><circle r="3" class="d-dot" opacity="0"><animateMotion dur="1.4s" begin="0.5s" repeatCount="indefinite" path="M200 284 V302"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.15;.85;1" dur="1.4s" begin="0.5s" repeatCount="indefinite"/></circle><g class="k-w"><rect x="24" y="304" width="352" height="52" rx="11" class="d-node" filter="url(#ds-sh)"/><circle cx="48" cy="330" r="14" class="d-badge"/></g><g class="k-w"><g transform="translate(39,321) scale(.75)" class="d-ico"><path d="M4 5h16v5H4zM4 14h16v5H4zM7.5 7.5h.01M7.5 16.5h.01"/></g></g><text x="70" y="328" class="d-ntitle">前の版 100% に戻す</text><text x="70" y="343" class="d-nsub">アップロードした版は、最新のまま残る</text><path d="M200 358 V376" class="d-path" marker-end="url(#ds-a)"/><circle r="3" class="d-dot" opacity="0"><animateMotion dur="1.4s" begin="1s" repeatCount="indefinite" path="M200 358 V376"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.15;.85;1" dur="1.4s" begin="1s" repeatCount="indefinite"/></circle><g class="k-d"><rect x="24" y="378" width="352" height="52" rx="11" class="d-node" filter="url(#ds-sh)"/><circle cx="48" cy="404" r="14" class="d-badge"/></g><g class="k-d"><g transform="translate(39,395) scale(.75)" class="d-ico"><path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/></g></g><text x="70" y="402" class="d-ntitle">次のデプロイ:鍵を入れる</text><text x="70" y="417" class="d-nsub">最新の版が出ていない → code 10215</text><g class="k-w"><rect x="262" y="217" width="114" height="22" rx="11" class="d-pill"/></g><text x="319" y="232" class="d-tagtext" text-anchor="middle">10秒で時間切れ</text><g class="k-d"><rect x="262" y="365" width="114" height="22" rx="11" class="d-pill"/></g><text x="319" y="380" class="d-tagtext" text-anchor="middle">ここで全部止まる</text></svg><figcaption>図1 起動確認の時間切れで、アップロードした版が「最新だがデプロイされていない」まま残った。その状態では鍵の変更が拒まれ、毎回まず鍵を入れていたデプロイは、すべてそこで止まった。</figcaption></figure>

起きたことは、3つの連鎖でした。

- **新しい版の起動確認が、時間切れになった**。デプロイツールは、新しい版を 0% で加えて、その版を名指しで呼んで確かめます。けれど、0% の設定が CI に近いデータセンターに届く前に確認が終わり、古い版が答えた。ツールは約10秒で諦めて、前の版に戻した
- **新しい版が「最新だがデプロイされていない」まま残った**。この状態では、Cloudflare は Worker の鍵(Secrets)の変更を拒む
- **デプロイの手順が、毎回まず鍵を入れ直していた**。そのため再実行も、その後のデプロイも、すべて鍵のところで止まった

新しい版のコードは、一度も呼ばれていません。利用者には前の版がずっと答えていたので、サイトは止まっていません。止まったのは、リリースだけです。

手で新しい版を 0% → 100% と出して戻し、鍵は「ないときだけ」入れる、起動確認が失敗したら30秒待って1回やり直す、の2つを直しました。

## 構成:マージから本番まで

本番に出るまでの流れは、次のとおりです。デプロイには Void というツールを使っていて、Worker のアップロードから切り替えまでを1つのコマンドで行います。

```text
main にマージ
  → 検査(型・単体テスト・ビルド・ブラウザテスト)
  → 開発環境にデプロイして確認
  → リリース判定:DBのマイグレーションを含むときだけ、人の承認を待つ
  → 本番:ビルド → マイグレーション → 鍵を入れる → デプロイ → 反映待ち → 確認テスト → タグ
```

Void の本番デプロイは、Cloudflare の**段階的デプロイ**(gradual deployments)を使って、新しい版を安全に出します。

1. 新しい版をアップロードする(まだ誰にも配らない)
2. 「前の版 100% + 新しい版 0%」のデプロイを作る
3. 新しい版を名指しするヘッダーを付けて、起動確認の URL を呼ぶ
4. 新しい版が答えたら 100% に切り替える。答えなければ、前の版 100% に戻す

3 で使うのは `Cloudflare-Workers-Version-Overrides` というヘッダーです。0% の版でも、名指しすればその版で処理されます。利用者に配る前に、本番の環境で新しい版が起動するかを確かめられます。

## 1回目:古い版が答えた

CI のログには、起動確認が通らなかったとだけ出ていました。新しい版のコードが壊れていたのか、確認の仕組みの問題なのかは、ログからはわかりません。

<figure class="diagram"><svg viewBox="0 0 400 372" role="img" aria-labelledby="oc-t"><title id="oc-t">0%の版を名指ししても、古い版が答えるとき</title><defs><filter id="oc-sh" x="-10%" y="-20%" width="120%" height="150%"><feDropShadow dx="0" dy="2" stdDeviation="2.5" flood-color="#000" flood-opacity=".10"/></filter><linearGradient id="oc-g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style="stop-color:var(--accent);stop-opacity:.09"/><stop offset="1" style="stop-color:var(--accent);stop-opacity:0"/></linearGradient><marker id="oc-a" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="6" markerHeight="6" orient="auto"><path d="M1 1.5L9 5L1 8.5z" class="d-arrowhead"/></marker></defs><g class="k-n"><rect x="24" y="8" width="352" height="50" rx="11" class="d-node" filter="url(#oc-sh)"/><circle cx="48" cy="33" r="14" class="d-badge"/></g><g class="k-n"><g transform="translate(39,24) scale(.75)" class="d-ico"><path d="M5 6h14v9H5zM3 19h18"/></g></g><text x="70" y="31" class="d-ntitle">CI(GitHub Actions、米国)</text><text x="70" y="46" class="d-nsub">新しい版を名指しするヘッダー付きで呼ぶ</text><path d="M110 60 V110" class="d-path" marker-end="url(#oc-a)"/><circle r="3" class="d-dot" opacity="0"><animateMotion dur="1.6s" begin="1.5s" repeatCount="indefinite" path="M110 60 V110"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.15;.85;1" dur="1.6s" begin="1.5s" repeatCount="indefinite"/></circle><text x="118" y="86" class="d-nsub">今回</text><path d="M290 60 V110" class="d-path" marker-end="url(#oc-a)"/><circle r="3" class="d-dot" opacity="0"><animateMotion dur="1.6s" begin="0s" repeatCount="indefinite" path="M290 60 V110"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.15;.85;1" dur="1.6s" begin="0s" repeatCount="indefinite"/></circle><text x="298" y="86" class="d-nsub">前回</text><rect x="8" y="96" width="384" height="268" rx="14" fill="url(#oc-g)" class="d-group"/><text x="24" y="352" class="d-gtitle">Cloudflareのデータセンター</text><g class="k-w"><rect x="30" y="112" width="160" height="72" rx="11" class="d-node" filter="url(#oc-sh)"/><circle cx="110" cy="133" r="13" class="d-badge"/></g><g class="k-w"><g transform="translate(101,124) scale(.75)" class="d-ico"><path d="M4 5h16v5H4zM4 14h16v5H4zM7.5 7.5h.01M7.5 16.5h.01"/></g></g><text x="110" y="160" class="d-ntitle" text-anchor="middle">IAD</text><text x="110" y="174" class="d-nsub" text-anchor="middle">0%の設定がまだない</text><g class="k-ok"><rect x="210" y="112" width="160" height="72" rx="11" class="d-node" filter="url(#oc-sh)"/><circle cx="290" cy="133" r="13" class="d-badge"/></g><g class="k-ok"><g transform="translate(281,124) scale(.75)" class="d-ico"><path d="M4 5h16v5H4zM4 14h16v5H4zM7.5 7.5h.01M7.5 16.5h.01"/></g></g><text x="290" y="160" class="d-ntitle" text-anchor="middle">PDX</text><text x="290" y="174" class="d-nsub" text-anchor="middle">設定が届いている</text><path d="M110 186 V236" class="d-path" marker-end="url(#oc-a)"/><circle r="3" class="d-dot" opacity="0"><animateMotion dur="1.4s" begin="0.5s" repeatCount="indefinite" path="M110 186 V236"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.15;.85;1" dur="1.4s" begin="0.5s" repeatCount="indefinite"/></circle><path d="M290 186 V236" class="d-path" marker-end="url(#oc-a)"/><circle r="3" class="d-dot" opacity="0"><animateMotion dur="1.4s" begin="1s" repeatCount="indefinite" path="M290 186 V236"/><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;.15;.85;1" dur="1.4s" begin="1s" repeatCount="indefinite"/></circle><g class="k-w"><rect x="30" y="238" width="160" height="72" rx="11" class="d-node" filter="url(#oc-sh)"/><circle cx="110" cy="259" r="13" class="d-badge"/></g><g class="k-w"><g transform="translate(101,250) scale(.75)" class="d-ico"><path d="M12 3l9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/></g></g><text x="110" y="286" class="d-ntitle" text-anchor="middle">前の版が答える</text><text x="110" y="300" class="d-nsub" text-anchor="middle">ヘッダーは無視</text><g class="k-ok"><rect x="210" y="238" width="160" height="72" rx="11" class="d-node" filter="url(#oc-sh)"/><circle cx="290" cy="259" r="13" class="d-badge"/></g><g class="k-ok"><g transform="translate(281,250) scale(.75)" class="d-ico"><path d="M5 12.5l4.5 4.5L19 7"/></g></g><text x="290" y="286" class="d-ntitle" text-anchor="middle">新しい版が答える</text><text x="290" y="300" class="d-nsub" text-anchor="middle">0.7秒で確認が通る</text></svg><figcaption>図2 名指しのヘッダーは、新しい版を含むデプロイがそのデータセンターに届いてから効く。届く前に当たると、ヘッダーは無視されて前の版が答える。</figcaption></figure>

そこで、Worker のログ(Workers Logs)を、Cloudflare の CLI(`cf`)で読みました。デプロイの時刻で絞ると、1件ずつ、どの版が、どのデータセンターで答えたかが見えます。

```bash
export CLOUDFLARE_ACCOUNT_ID=<アカウントID>
cf o11y telemetry query --query-id adhoc --view events --limit 60 \
  --timeframe-from <開始のミリ秒> --timeframe-to <終了のミリ秒> \
  --parameters-filters '[{"key":"$metadata.service","operation":"eq","type":"string","value":"<Worker名>"}]'
```

events の中の `$workers.scriptVersion.id` が答えた版、`$workers.event.request.cf.colo` がデータセンター(空港コード)です。リクエストのヘッダーも残っています。

| 時刻(UTC) | データセンター | 名指しした版 | 答えた版 |
| --- | --- | --- | --- |
| 10:05:23 | | | 0% のデプロイができる |
| 10:05:24〜34 | IAD(米国東部) | 新しい版 | **前の版**(6回) |
| 10:05:34 | | | 起動確認が通らず、前の版 100% に戻る |

確認の6回は、すべて名指しが効かず、前の版が答えていました。新しい版のコードは、一度も呼ばれていません。

名指しのヘッダーが効くのは、**そのデータセンターが、新しい版を含むデプロイをもう知っているとき**だけです。デプロイの設定は、世界中のデータセンターに少しずつ届きます。CI(GitHub Actions、米国)から届いた IAD には、10秒たっても 0% の設定が届いていませんでした。知らない版を名指しされたデータセンターは、ヘッダーを無視して、知っているデプロイ(前の版 100%)で答えます。

前回のリリースのログも見ると、同じ確認は PDX(米国西部)に届いていて、0.7秒で新しい版が答えていました。どのデータセンターに当たるか、そこに設定がいつ届くかで、通ったり落ちたりする確認だったわけです。

## 2回目:鍵の更新が拒まれた

一時的な遅れなら、やり直せば通るはずです。CI を再実行すると、今度はデプロイの手前、鍵を入れる手順で失敗しました。

```text CIのログ(要点)
Cloudflare command failed (secret.put, exit 1):
  [code: 10215] Secret edit failed. You attempted to modify a secret, but the
  latest version of your Worker isn't currently deployed.
```

`wrangler secret put` は、鍵を変えるたびに、中身が同じで鍵だけ違う新しい版を作り、100% で出します。そのため Cloudflare は、**最新の版がデプロイされていないと、鍵の変更を拒みます**。デプロイされていない最新の版を、鍵の変更が勝手に飛ばしてしまわないようにするためです。

1回目で、Void がアップロードした新しい版が、まさにその状態で残っていました。Void は前の版 100% に戻しましたが、アップロードした版は消しません。

そして、このサイトのデプロイ手順は、毎回まず鍵(ログインサービスの公開鍵と秘密鍵)を入れ直していました。以前、鍵が手で一度入れたきりで、どこにも記録がなかったことがあり、「毎回入れ直せば安全」としていたものです。`secret put` は同じ値なら何度やっても害がない、という前提でした。その前提が、ここで崩れました。再実行も、後から来たリリースも、すべて同じ鍵の手順で止まります。

## 手で戻す

最新の版がデプロイされていない状態を解けば、鍵の手順も通るようになります。新しい版は確認が通らなかっただけで、壊れているとは限りません。そこで、Void がやろうとしたことを、手で、時間をかけてやりました。

```bash
# 1. 新しい版を 0% で加える。利用者には前の版のまま
npx wrangler versions deploy <前の版>@100% <新しい版>@0% --message "..." --yes

# 2. 新しい版を名指しして呼ぶ。少し待ってから。versionId が新しい版なら起動している
curl -s -H 'Cloudflare-Workers-Version-Overrides: <Worker名>="<新しい版>"' https://paibot.app/__void/ready

# 3. 問題がなければ 100% に
npx wrangler versions deploy <新しい版>@100% --message "..." --yes
```

2 では、新しい版の ID が返り、主なページも200でした。3 で切り替えた直後に、1件だけ 404 が返りましたが、切り替えが届く途中の1件で、すぐ200に戻りました。

この状態でも、利用者はずっと前の版を見ていました。止まっていたのはリリースだけなので、急いで 100% にする必要はありません。新しい版がおかしければ、0% のまま置いておき、直したコミットを普通に出せば、それが最新になります。

## 同じ止まり方をしないように

直したのは、次の2つです。

- **鍵は、Worker にないときだけ入れる**。`wrangler secret list` で、入っている鍵の**名前だけ**を確かめます(Cloudflare は値を返しません)。鍵を変えたときは、本番のワークフローを手で動かし、「鍵を入れ直す」を選ぶ
- **起動確認が失敗したら、30秒待って1回だけやり直す**。Void の出力に起動確認の失敗が出ていれば、待ってからもう一度デプロイします。前の版が動き続けているので、やり直しで利用者に影響は出ません。2回目のデプロイが新しい版を最新にするので、鍵が拒まれる状態も解けます

そのあとのリリースで、新しい版は一度で起動確認を通り、鍵の手順は飛ばされました。

あわせて、リリースの承認の決まりも見直しました。それまで、Worker の設定・CI・依存の変更も、人の承認を待つことにしていました。けれど、どれも開発環境で同じ検査を通り、古いコミットを出し直せば戻せます。一方で、承認を待つあいだ、後ろのリリースが全部止まります。この日も、依存の更新の承認待ちの後ろで、問題データだけの変更が半日止まっていました。承認を待つのは、出し直しても戻らない DB のマイグレーションだけにしました。

## おまけ:広告で落ちた確認テスト

直した変更を出すと、デプロイは通ったのに、その後の確認テストが落ちました。トップページから「ゲーム」の一覧へのリンクを押し、URL が変わるのを待つところで、30秒の時間切れです。

ブラウザで同じページを開いてリンクを押すと、URL に `#google_vignette` が付き、画面全体を広告が覆いました。前の日に配信が始まった AdSense の全画面広告(vignette)です。ページを移るときに出るので、テストのクリックは広告に当たり、ページは移りません。

広告は、こちらがテストするものではありません。テストのブラウザ(Playwright の Chromium)が、広告の配信元に届かないようにしました。

```js tests/e2e/lib/browser.mjs
import { chromium } from 'playwright';

export const AD_HOSTS = ['*.googlesyndication.com', '*.doubleclick.net', '*.googleadservices.com', '*.adtrafficquality.google', 'fundingchoicesmessages.google.com'];

export function launchBrowser(options = {}) {
  const rules = AD_HOSTS.map(host => `MAP ${host} ~NOTFOUND`).join(', ');
  return chromium.launch({ ...options, args: [...(options.args ?? []), `--host-resolver-rules=${rules}`] });
}
```

`--host-resolver-rules` は、Chromium の名前解決を書き換えるオプションです。`~NOTFOUND` にした名前は、存在しないものとして扱われます。ページごとに `page.route` で止めるのと違い、ブラウザを起動する1か所に書けば、どのページ、どのコンテキストにも効きます。ページが広告を読み込もうとしているかは、これまでどおり HTML の `<script>` で確かめています。

## 学んだこと

- 段階的デプロイの「0% で名指しして確かめる」は、設定が各地に届くまで効かない。確認が早すぎると、新しい版が壊れていなくても落ちる
- 確認に失敗したデプロイは、アップロードした版を残す。その版が「最新だがデプロイされていない」と、鍵の変更が拒まれる
- 「何度やっても害がない」はずの手順を毎回の流れに入れると、その前提が崩れたときに、全部のリリースが止まる。必要なときだけ動かす
- CI のログで原因がわからないときは、Worker のログを時刻で絞る。どの版が、どのデータセンターで答えたかまで見える
- 本番に対するブラウザテストは、本番にしかないもの(広告)の影響を受ける。テストのブラウザから外しておく
