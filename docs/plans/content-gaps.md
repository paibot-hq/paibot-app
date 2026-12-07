# 足りない問題と解説（2026-12-07 時点）

数学問題集（`/math`）と AI・データサイエンス問題集（`/ai-ds`）の、問題・解説（レッスン）・要点の有無をまとめたもの。
数え方: 問題は `published` のもの、解説は `reviewedAt` のあるもの、要点は `src/data/item-formulas.json` にあるもの。

## 全体

| | 学習項目 | 問題あり | 解説あり | 要点あり |
| --- | --- | --- | --- | --- |
| 数学 | 286 | 286（どれも1セット5問） | 278 | 286 |
| AI・DS | 89 | 50 | 50 | -（仕組みなし） |

## 1. 数学: 問題はあるが解説がない（8項目）

統計検定3級・2級で足した17項目は、要点（公式）をすべて足し、解説は9項目が Codex のレビューを通った
（standard-score, regression, causation, variance-test, poisson, geometric-exponential, sum-clt, anova, study-design）。
残る8項目は下書きとレビューの指摘が `.math-work/lesson-drafts.json` にあり、`npm run math:lessons -- --review <unit/item> ...` で続きから直せる。

| 単元 | 項目 |
| --- | --- |
| distributions | normal-approx |
| inference | sample-mean, t-test, two-sample, chi-square-test, test-errors |
| prob-models | hypergeometric |
| linear-models | regression-analysis |

## 2. 数学: 問題の数が少ない

286項目すべてが練習1セット（5問）だけ。テストは項目をまたいで引くので回せるが、同じ項目を練習し直すと同じ5問になる。
2セット目を足すのは、利用が増えてから（GA4 で `/math` の再訪問を見る）。

## 3. 数学: 学習項目がない範囲

### 数検（[math-kentei.md](math-kentei.md)）

| 級 | 項目がない |
| --- | --- |
| 11級 | 量の比較（長さ・広さ・かさ）、位置と方向、個数の簡単なグラフ |
| 5級 | 空間の直線と平面の位置関係、直角座標 |
| 2級（一部） | 3次関数のグラフ（増減表） |
| 準1級 | 分数関数・無理関数、逆関数・合成関数 |
| 1級 | 複素解析、曲線と曲面、二次形式、代数方程式、回帰分析、数値解析、アルゴリズムの基礎、自然科学への応用 |

### 統計検定

| 級 | 項目がない |
| --- | --- |
| 4級 | PPDACサイクル、量的・質的データ、増減率・指数・移動平均 |
| 3級 | 尺度（名義・順序・間隔・比例）、実験研究と観察研究、時系列（指数・移動平均）、モザイク図 |
| 2級 | 公的統計、歪度・尖度・ジニ係数、時系列（幾何平均・コレログラム）、重回帰、統計ソフトの出力 |
| DS基礎 | 管理図、乱数によるシミュレーション、Excel の関数とピボットテーブル |
| DS発展 | CSV・XML・JSON と NoSQL、オープンデータと Web API、Python・R |
| DSエキスパート | 積率母関数・チェビシェフ、ガンマ・ベータ等の分布、尤度比・ノンパラメトリック検定、多重比較、計算統計（ブートストラップ・MCMC・EM）、数値計算（LU・QR・数値積分）、最適化（ラグランジュ・線形計画）、時系列モデル（ARIMA 等）、生存時間解析、質的データ解析、カーネル密度推定 |

## 4. AI・DS: 問題も解説もない（39項目）

ほとんどが知識問題（計算で検算できず、盲検レビューだけが頼り）。括弧は対象の試験（ds: DS検定、g: G検定、e: E資格）。

| 単元 | 項目 |
| --- | --- |
| data | data-types (ds), preprocessing (ds,g・計算), features (ds,g,e), bias (ds,g), visualization (ds) |
| dataeng | sql-basics, sql-aggregation, sql-joins (ds・SQL), table-design, platforms, security (ds) |
| business | problem-definition, analysis-design (計算), use-cases, value-creation (ds) |
| practice | projects, data-pipeline, operations (ds,g) |
| ethics | privacy-law, guidelines, fairness-safety, generative-ai-risks (ds,g), intellectual-property, contracts (g) |
| history | what-is-ai, debates, search, knowledge-representation, deep-learning-history (g) |
| apps | nlp (ds,g,e), image-recognition, detection-segmentation, speech, generative-models, deep-rl, learning-methods, explainability, efficiency (g,e), multimodal (g) |

試験ごとの埋まり方:

| 試験 | 項目 | 問題あり |
| --- | --- | --- |
| DS検定 | 36 | 13 |
| G検定 | 71 | 44 |
| E資格 | 52 | 42 |

DS検定は計算以外（データの扱い、SQL、ビジネス、倫理）がほぼ空。SQL の3項目は検算の仕組み（`check: sql`）もまだない。

## 優先順位の案

1. 数学の統計8項目の解説（下書きとレビューの指摘が残っている）
2. DS検定の空き（data・dataeng・business・ethics・practice の約23項目）。知識問題なので盲検レビュー頼み。SQL は検算の仕組みから
3. G検定の history・apps（約15項目）
4. 項目がない範囲のうち作りやすいもの: 統計検定4級・3級の抜け（データの種類、移動平均、実験研究）、数検5級の直角座標
5. 問題の2セット目、数検1級・DSエキスパートの抜けは、利用が増えてから
