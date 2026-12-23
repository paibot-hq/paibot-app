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
- The Linux terminal's emulator and boot images: see `public/linux/NOTICE.md`.
- The digit images in `src/tools/workshop/labs/digits-net.json` (and what its network learned from) are from "Optical Recognition of
  Handwritten Digits" by E. Alpaydin and C. Kaynak, UCI Machine Learning Repository, CC BY 4.0.
- The shares of households by income in `src/tools/workshop-stats/labs/income-math.ts` are from the Ministry of Health, Labour and
  Welfare's 2025 Comprehensive Survey of Living Conditions (厚生労働省「2025（令和7）年 国民生活基礎調査の概況」), and the four data sets in
  `study-math.ts` there from F. J. Anscombe, "Graphs in Statistical Analysis" (1973).
- The cat walking game's models, textures, sounds and three.js: see `public/cat-walk/NOTICE.md`. Its code (`public/cat-walk/js/`,
  `public/cat-walk/game.html`) is MIT, like the rest of the code.
- npm dependencies: each package's own license (`package-lock.json`).

## 日本語の要約

- コードは MIT ライセンスです。
- 問題・解説・事故一覧などのデータ、サイトの文章、画像、文書は CC BY-NC 4.0 です。出典(「PAIBOT.app」とリンク)を示せば、
  非営利の目的で自由に共有・改変できます。広告・課金・販売で収益を得るサイトやアプリでの利用には許可が必要です。
- 「PAIBOT」の名前とロゴは、どちらのライセンスの対象でもありません。
- 総務省の FAQ データ、Linux 端末の素材、手書き数字の画像（UCI、CC BY 4.0）、「作って学ぶ統計」の所得の分布（厚生労働省）とアンスコムのデータ、猫の散歩ゲームの模型・写真・音、npm の依存パッケージは、それぞれ元の条件に従います。
