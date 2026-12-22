# Licensing

This repository holds two kinds of work under two licenses. The name and logo are under neither.

| What | License |
| --- | --- |
| Code: `src/` (except the content below), `scripts/`, `tests/`, `workers/`, `infra/`, `migrations/`, `.github/` and the configuration files | [MIT](LICENSE) |
| Content: `src/data/` (math problems and their solutions, key points, quiz questions, the incident list), `messages/` (the site's text in three languages), the images and sounds in `public/`, and `docs/` | [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) |
| The name "PAIBOT" and its logo (`public/icon.svg`, `public/apple-icon.png`, `public/opengraph-image.png`) | Not licensed. Do not use them for another site or product. |

CC BY-NC 4.0 lets anyone share and adapt the content for non-commercial purposes, with credit ("PAIBOT.app, https://paibot.app") and a
link to the license. A site or app that earns money from it (advertising, subscriptions, sales) needs permission.

## Third-party material

These keep their own terms and are not covered by the licenses above:

- `src/data/govfaq.json`, `src/data/govfaq-vectors.meta.json` and `public/govfaq-vectors.bin`: built from the Govbot FAQ data published
  by the Ministry of Internal Affairs and Communications (総務省). Source: the page and file named in `govfaq.json`'s `source`. Its use
  follows the terms of use of the Ministry's website.
- The questions in `src/tools/kakomon/problems.json` (`body`, `choices` and `answer`): past questions of the Information Technology
  Engineers Examination, copyright Information-technology Promotion Agency, Japan (IPA). Used under the conditions on
  [IPA's page](https://www.ipa.go.jp/shiken/faq.html): the source is shown with each question, and so is any change. The explanations are
  this site's own content.
- The Linux terminal's emulator and boot images: see `public/linux/NOTICE.md`.
- npm dependencies: each package's own license (`package-lock.json`).

## 日本語の要約

- コードは MIT ライセンスです。
- 問題・解説・事故一覧などのデータ、サイトの文章、画像、文書は CC BY-NC 4.0 です。出典(「PAIBOT.app」とリンク)を示せば、
  非営利の目的で自由に共有・改変できます。広告・課金・販売で収益を得るサイトやアプリでの利用には許可が必要です。
- 「PAIBOT」の名前とロゴは、どちらのライセンスの対象でもありません。
- 総務省の FAQ データ、基本情報技術者試験の過去問題（`src/tools/kakomon/problems.json` の問題文・選択肢・正解。著作権は IPA）、Linux 端末の素材、npm の依存パッケージは、それぞれ元の条件に従います。
