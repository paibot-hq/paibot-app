# 数検(実用数学技能検定)・統計検定の出題範囲と学習項目の対応

数検の各級の出題範囲に対して(統計検定は末尾の章)、数学ドリルの学習項目(`src/lib/math-catalog.ts`)が、どこまで覆っているかのチェックリスト。級と学年の対応は `src/lib/math-kentei.ts`、学年は `src/lib/math-curriculum-jp.ts`。

- 作成: 2026年10月5日。出題範囲は、公式サイトの各級のページ([検定の概要](https://www.su-gaku.net/suken/examination/summary/))に載っている「出題範囲」の項目名を、短い言葉にまとめた。
- **暫定**: 公式の「検定基準」の本文とは、1つずつ突き合わせていない(ページの要約から作った)。対応は、**学習項目の名前と説明からの判断**で、問題の中身までは確認していない。数検対策と名乗る前に、公式の検定基準(PDF)で、確かめること。
- **各級は、その級の学年に加えて、下の学年の内容も含む**(各級のページの「検定の内容」が、複数の学年の区分を持つ)。下の表のとおり。以降の表は、その級の学年で新しく出る項目を挙げる。下の学年の抜けは、その学年の級の表を見る(たとえば、2級の範囲は、2級の表と準2級の表)。

| 級 | その級の学年 | 加えて含む学年 |
| --- | --- | --- |
| 11級 | 小1 | - |
| 10級 | 小2 | 小1 |
| 9級 | 小3 | 小2 |
| 8級 | 小4 | 小3 |
| 7級 | 小5 | 小4 |
| 6級 | 小6 | 小5 |
| 5級 | 中1 | 小6、小5 |
| 4級 | 中2 | 中1、小6 |
| 3級 | 中3 | 中2、中1 |
| 準2級 | 高1(数学I・A) | 中3 |
| 2級 | 高2(数学II・B) | 高1(数学I・A) |
| 準1級 | 高3(数学III・C) | 高2(数学II・B) |
| 1級 | 大学 | - |

この対応は、コードの `src/lib/math-kentei.ts`(`grades` と `below`)に持ち、数学の一覧の「数検の級」の絞り込みが使う。
- 数検の解答は、計算や記述が中心で、このドリルは4択。範囲を覆っていても、同じ形式の対策ではない。

状態: ✅ 対応する項目がある / △ 一部(項目はあるが、範囲の一部、または確かめきれていない) / ❌ 対応する項目がない

## 抜けのまとめ

| 級 | 抜け(❌) | 一部(△) |
| --- | --- | --- |
| 11級 | 量の比較(長さ・広さ・かさ)、位置と方向(前後・左右)、個数の簡単なグラフ | 形の構成 |
| 8・7級 | そろばん(4択に向かないので、対象外にしてよい) | - |
| 5級 | 空間の直線と平面の位置関係、直角座標(座標平面の基本) | 柱体の表面積 |
| 4級 | - | 文字式の利用(説明する問題) |
| 2級 | (なし。分数式は、`rational-expression` を足して対応した) | 高次関数(3次関数のグラフ) |
| 準1級 | 分数関数・無理関数、逆関数、合成関数(関数としての扱い) | 一次変換 |
| 1級 | 複素解析、曲線と曲面、二次形式、代数方程式、回帰分析、数値解析、アルゴリズムの基礎、自然科学への応用 | 線形計画法、多項式、初等整数論 |

小学校から準2級までは、抜けが少ない。抜けが集中するのは、**11級(最初の入門)**と、**2級から1級**。

## 11級(小1)

| 出題範囲 | 学習項目 | 状態 |
| --- | --- | --- |
| 個数と順番、整数の意味と表し方 | `place-value/to-100` | ✅ |
| 整数のたし算・ひき算 | `addition/within-10`、`addition/carry` | ✅ |
| 長さ・広さ・水のかさの比較 | - | ❌ |
| 時計の読み方 | `time/reading` | ✅ |
| 身の回りの形、物の分類 | `shapes/solids-basic` | ✅ |
| 形の構成 | `shapes/solids-basic` | △ |
| 位置と方向(前後・左右) | - | ❌ |
| 個数を表す簡単なグラフ | - | ❌ |

## 10級(小2)

| 出題範囲 | 学習項目 | 状態 |
| --- | --- | --- |
| 百の位までのたし算・ひき算 | `addition/two-digit` | ✅ |
| かけ算の意味、九九 | `multiplication/times-table` | ✅ |
| 簡単な分数 | `fraction/unit-fractions` | ✅ |
| 長さ・かさと単位 | `measurement/length-capacity` | ✅ |
| 時間と時計 | `time/reading`(11級の項目) | △ |
| 三角形・四角形・正方形・長方形・直角三角形 | `shapes/basic-shapes` | ✅ |
| 箱の形 | `shapes/boxes` | ✅ |
| 表とグラフ | `graphs/tables` | ✅ |
| 代金・おつりなどの文章題 | `arith/simple-word-problems` | ✅ |

## 9級(小3)

| 出題範囲 | 学習項目 | 状態 |
| --- | --- | --- |
| 整数の表し方 | `place-value/ten-thousands` | ✅ |
| 整数のたし算・ひき算、かけ算、1けたのわり算 | `addition/column`、`multiplication/*`、`division/*` | ✅ |
| 小数・分数の意味と加減 | `decimal/add-sub-tenths`、`fraction/meaning`、`fraction/add-sub-like` | ✅ |
| 長さ・重さ・時間の単位と計算 | `measurement/weight`、`time/elapsed` | ✅ |
| 円と球、二等辺・正三角形 | `shapes/circles`、`shapes/triangles` | ✅ |
| 式で表す(□を使う) | `unknowns/box` | ✅ |
| 表と棒グラフ | `graphs/bar-graph` | ✅ |

## 8級(小4)

| 出題範囲 | 学習項目 | 状態 |
| --- | --- | --- |
| 整数の四則混合計算 | `arith/order-of-operations`、`arith/rules` | ✅ |
| 小数の加減、同分母分数の加減 | `decimal/add-sub`、`fraction/add-sub-like` | ✅ |
| 概数 | `rounding/rounding`、`rounding/estimate` | ✅ |
| 単位と計算、面積 | `measurement/area-units`、`measurement/rect-area` | ✅ |
| 角の大きさ、平行・垂直 | `shapes/angles`、`shapes/perpendicular-parallel` | ✅ |
| 平行四辺形・ひし形・台形 | `shapes/quadrilaterals` | ✅ |
| 基本的な立体 | `shapes/cuboids` | ✅ |
| 表と折れ線グラフ、伴って変わる2つの量 | `graphs/line-graph`、`relations/change` | ✅ |
| そろばん | - | ❌(対象外) |

## 7級(小5)

| 出題範囲 | 学習項目 | 状態 |
| --- | --- | --- |
| 小数の四則混合計算 | `decimal/mul-div` | ✅ |
| 約数・倍数、分数の加減 | `divisors/*`、`fraction/add-sub` | ✅ |
| 三角形・四角形の面積、体積、円周 | `measurement/area`、`measurement/volume`、`measurement/circumference` | ✅ |
| 単位量あたりの大きさ | `rate/per-unit` | ✅ |
| 内角の和、合同、角柱・円柱 | `shapes/angle-sum`、`shapes/congruent`、`shapes/prisms` | ✅ |
| 多角形 | `shapes/angle-sum`(三角形・四角形まで) | △ |
| 平均、簡単な比例、割合・百分率 | `data/average`、`relations/simple-proportion`、`ratio/percent` | ✅ |
| 帯グラフ・円グラフ | `graphs/pie-band` | ✅ |
| そろばん | - | ❌(対象外) |

## 6級(小6)

| 出題範囲 | 学習項目 | 状態 |
| --- | --- | --- |
| 分数を含む四則混合計算 | `fraction/mul-div`、`arith/order-of-operations` | △ |
| 円の面積、角柱・円柱の体積 | `measurement/circle-area`、`measurement/prism-volume` | ✅ |
| 縮図・拡大図、対称 | `symmetry/*` | ✅ |
| 比、比例・反比例 | `ratio/ratio`、`relations/proportion` | ✅ |
| 資料の整理、グラフ | `data/median-range`、`graphs/histogram` | ✅ |
| 割合・百分率 | `ratio/percent`、`ratio/word-problems` | ✅ |
| 簡単な文字と式 | `unknowns/letters` | ✅ |

## 5級(中1)

| 出題範囲 | 学習項目 | 状態 |
| --- | --- | --- |
| 正負の数を含む四則混合計算 | `signed/four-operations` | ✅ |
| 文字を用いた式、一次式の加減 | `expression/*` | ✅ |
| 一元一次方程式 | `linear-equation/*` | ✅ |
| 基本的な作図、平行・対称・回転移動 | `geometric-reasoning/construction`、`transformations/moves` | ✅ |
| 空間における直線・平面の位置関係 | - | ❌ |
| 扇形の弧の長さと面積 | `circle-solid/sector` | ✅ |
| 空間図形の構成、投影・展開 | `circle-solid/solid-views` | ✅ |
| 柱体・錐体・球の表面積と体積 | `circle-solid/solid`、`measurement/prism-volume` | △ |
| 直角座標 | - | ❌ |
| 負の数を含む比例・反比例 | `linear-function/proportion` | ✅ |
| 度数分布とヒストグラム | `frequency/frequency` | ✅ |

## 4級(中2)

| 出題範囲 | 学習項目 | 状態 |
| --- | --- | --- |
| 文字式の四則混合計算、等式の変形 | `expression/polynomials`、`expression/rearrange` | ✅ |
| 文字式の利用(説明する問題) | `expression/*`(文章からの立式は、一次方程式のみ) | △ |
| 連立方程式 | `simultaneous/*` | ✅ |
| 平行線の性質、三角形の合同条件、四角形の性質 | `angles/parallel`、`congruence/*` | ✅ |
| 一次関数 | `linear-function/*` | ✅ |
| 確率の基礎、統計 | `probability/basic`、`quartiles/*` | ✅ |

## 3級(中3)

| 出題範囲 | 学習項目 | 状態 |
| --- | --- | --- |
| 平方根 | `sqrt/*` | ✅ |
| 展開、因数分解 | `expansion/*`、`factorization/*`、`factoring/common-factor` | ✅ |
| 二次方程式 | `quadratic/*` | ✅ |
| 三平方の定理 | `pythagoras/sides`、`pythagoras-applications/applications` | ✅ |
| 円の性質、相似、面積比・体積比 | `similarity/*` | ✅ |
| 簡単な二次関数 | `square-function/*` | ✅ |
| 標本調査・統計 | `sampling/*` | ✅ |

## 準2級(高1: 数学I・A)

| 出題範囲 | 学習項目 | 状態 |
| --- | --- | --- |
| 数と集合 | `sets/*` | ✅ |
| 数と式、展開・因数分解 | `expansion/three-terms`、`factoring/*`、`sqrt/double-radical` | ✅ |
| 二次方程式、二次関数、二次不等式 | `quadratic/discriminant`、`quadratic-function/*`、`inequality/quadratic` | ✅ |
| 三角比 | `triangle-trig/*` | ✅ |
| 円の性質、図形の性質、相似と比 | `triangle-properties/*` | ✅ |
| 順列・組合せ、確率 | `combinatorics/*` | ✅ |
| 整数の性質、n進法 | `integers/*` | ✅ |
| データの分析 | `statistics/*` | ✅ |

## 2級(高2: 数学II・B)

| 出題範囲 | 学習項目 | 状態 |
| --- | --- | --- |
| 式と証明 | `identities/*` | ✅ |
| 分数式 | `rational-expression/simplify`、`rational-expression/add-sub` | ✅(2026-10-05に追加) |
| 高次方程式 | `polynomial-equations/*` | ✅ |
| 指数関数・対数関数 | `exp-log/*` | ✅ |
| 三角関数 | `trig/*` | ✅ |
| 高次関数 | `derivative/extrema`(極値) | △ |
| 点と直線、円の方程式、軌跡と領域 | `coordinate-geometry/*` | ✅ |
| 微分係数と導関数、不定積分と定積分 | `derivative/*`、`integral/*` | ✅ |
| 複素数と方程式 | `complex/arithmetic`、`complex/quadratic-roots` | ✅ |
| 確率分布と統計的な推測 | `distributions/*`、`inference/*` | ✅ |
| (数列) | `sequence/*` | ✅ |

## 準1級(高3: 数学III・C。2級の内容を含む)

| 出題範囲 | 学習項目 | 状態 |
| --- | --- | --- |
| 数列と極限、関数と極限 | `limit/*` | ✅ |
| 分数関数・無理関数 | - | ❌ |
| 合成関数・逆関数 | `derivative/chain-rule`(微分としてのみ) | ❌(関数としての扱い) |
| 微分法・積分法 | `derivative/*`、`integral/*` | ✅ |
| 行列の演算 | `matrix/operations` | ✅ |
| 一次変換 | `linear-map/matrix-rep`(大学2年の項目) | △ |
| いろいろな曲線 | `conic/*` | ✅ |
| 複素数平面 | `complex/plane` | ✅ |
| 基礎的統計処理 | `statistics/*`、`distributions/*` | ✅ |

## 1級(大学程度)

| 出題範囲 | 学習項目 | 状態 |
| --- | --- | --- |
| 微分法・積分法、微分方程式 | `derivative/*`、`integral/*`、`ode/*`、`improper-integral/*`、`series/*` | ✅ |
| 多変数関数(偏微分・重積分) | `multivariable/*` | ✅ |
| 複素解析 | - | ❌ |
| 線形方程式、行列、行列式 | `linear-system/*`、`matrix/*` | ✅ |
| 線形変換、線形空間、計量線形空間 | `linear-map/*`、`vector-space/*`、`inner-product/*` | ✅ |
| 固有値 | `eigen/*` | ✅ |
| 曲線と曲面 | - | ❌ |
| 線形計画法 | `coordinate-geometry/region`(領域のみ) | △ |
| 二次形式 | - | ❌ |
| 多項式、代数方程式 | `polynomial-equations/*`(高校の範囲) | △ / ❌ |
| 初等整数論 | `integers/*`(高校の範囲) | △ |
| 確率、確率分布、相関係数 | `inference/random-variables`、`statistics/correlation` | ✅ |
| 回帰分析 | - | ❌ |
| 数値解析、アルゴリズムの基礎 | - | ❌ |
| 自然科学への応用 | - | ❌ |

## 次の一手(案)

1. **公式の検定基準(PDF)と、1つずつ突き合わせる**。この表は、ページの要約から作ったもの。
2. **抜けを埋める優先順位**: 利用が多い級(小学校から中学校)に抜けは少ない。2級の分数式は、追加した(2項目、10問)。足すなら、準1級の分数関数・無理関数と逆関数、5級の座標と空間の位置関係が、現実的。2級の「高次関数」は、3次関数の極値(`derivative/extrema`)が一部を覆う。グラフの形(増減表)を問う項目を足すかは、図の描画の対応も含めて、判断が要る。1級は、範囲が広く、別の計画が要る。
3. 11級の「量の比較」「位置と方向」「簡単なグラフ」は、図の描画が要る(`math-shape` で描ける範囲か、確認が必要)。

<!-- toukei:start (generated by scripts/math-toukei-doc.mjs from src/lib/math-toukei.ts; do not edit) -->
## 統計検定

統計検定（統計質保証推進協会）の4級・3級・2級の出題範囲表の項目ごとに、それを扱う学習項目を並べた目安。数検と違い、級は学年ではなく項目で決まるので、
級ごとに項目を `src/lib/math-toukei.ts` に持つ。数学の一覧の「統計検定の級で絞り込む」と、テスト（`/math/test/toukei-4`、`toukei-3`、`toukei-2`）がこれを使う。
上の級は下の級の内容も含む（3級・2級のテストはその級の項目から7問、下の級の項目から3問）。この章は自動生成なので、手で書き換えない。
1級・準1級は対象外。

### 統計検定2級

[出題範囲表](https://www.toukei-kentei.jp/hubfs/files/grade_range/grade2_hani_20181214.pdf)（3級の内容も含む）

| 出題範囲 | 学習項目 | 学年の目安 | 状態 |
| --- | --- | --- | --- |
| 推測のためのデータ収集法: 観察研究と実験研究、標本抽出法、実験計画（フィッシャーの3原則） | 標本抽出法と実験計画（`linear-models/study-design`） | 大学1年 | ✅ |
| 確率変数: 確率変数の和と差、2変数の共分散 | 確率変数の和と中心極限定理（`prob-models/sum-clt`） | 大学1年 | ✅ |
| 確率分布: ポアソン分布、幾何分布、指数分布、超幾何分布 | ポアソン分布（`prob-models/poisson`）、幾何分布・指数分布（`prob-models/geometric-exponential`）、超幾何分布（`prob-models/hypergeometric`） | 大学1年 | ✅ |
| 標本分布: 大数の法則、中心極限定理、t分布・カイ二乗分布・F分布 | 確率変数の和と中心極限定理（`prob-models/sum-clt`）、t分布による推定と検定（`inference/t-test`）、母分散の推定と検定（`inference/variance-test`） | 大学1年 | ✅ |
| 推定: 母平均・母分散・母比率の区間推定、2つの母集団の区間推定 | t分布による推定と検定（`inference/t-test`）、母分散の推定と検定（`inference/variance-test`）、2標本の検定（`inference/two-sample`） | 大学1年 | ✅ |
| 仮説検定: p値、第1種・第2種の過誤と検出力、1標本・2標本の検定 | p値と2種類の過誤（`inference/test-errors`）、t分布による推定と検定（`inference/t-test`）、母分散の推定と検定（`inference/variance-test`）、2標本の検定（`inference/two-sample`） | 大学1年 | ✅ |
| 適合度検定と独立性の検定 | 適合度検定・独立性の検定（`inference/chi-square-test`） | 大学1年 | ✅ |
| 回帰分析: 最小二乗法、決定係数、回帰係数の検定 | 回帰分析と決定係数（`linear-models/regression-analysis`） | 大学2年 | ✅ |
| 実験計画: 一元配置の分散分析、F比 | 分散分析（`linear-models/anova`） | 大学2年 | ✅ |
| 公的統計などのデータソース | - | | ❌ |
| 分布の形（歪度・尖度）、ローレンツ曲線・ジニ係数 | - | | ❌ |
| 時系列データ（幾何平均、系列相関・コレログラム） | - | | ❌ |
| 重回帰分析（偏回帰係数、多重共線性、ダミー変数） | - | | ❌ |
| 統計ソフトウェアの出力の読み方 | - | | ❌ |

### 統計検定3級

[出題範囲表](https://www.toukei-kentei.jp/hubfs/files/grade_range/grade3_hani_20181214.pdf)（4級の内容も含む）

| 出題範囲 | 学習項目 | 学年の目安 | 状態 |
| --- | --- | --- | --- |
| データの散らばり: 分散・標準偏差、偏差値、変動係数 | 分散・標準偏差（`statistics/variance`）、偏差値・変動係数（`statistics/standard-score`） | 数学I | ✅ |
| 相関と回帰: 共分散・相関係数、相関と因果、回帰直線 | 相関係数（`statistics/correlation`）、散布図と相関・因果（`statistics/causation`）、回帰直線（`statistics/regression`） | 数学I | ✅ |
| 確率: 独立な試行、条件付き確率 | 確率（`combinatorics/probability`）、独立な試行・反復試行（`combinatorics/independent`）、条件付き確率（`combinatorics/conditional`） | 数学A | ✅ |
| 確率分布: 確率変数、二項分布、正規分布、二項分布の正規近似 | 確率変数と期待値・分散（`distributions/random-variables`）、二項分布（`distributions/binomial`）、正規分布（`distributions/normal`）、二項分布の正規近似（`distributions/normal-approx`） | 数学B | ✅ |
| 統計的な推測: 標本分布、区間推定、仮説検定 | 標本平均の分布（`inference/sample-mean`）、推定（`inference/estimation`）、検定（`inference/testing`）、仮説検定の考え方（`statistics/hypothesis`） | 数学B・数学I | ✅ |
| データの種類（名義・順序・間隔・比例尺度） | - | | ❌ |
| 実験（実験研究と観察研究、処理群と対照群） | - | | ❌ |
| 時系列データ（指数・移動平均） | - | | ❌ |
| 2変数のグラフ（モザイク図など） | - | | ❌ |

### 統計検定4級

[出題範囲表](https://www.toukei-kentei.jp/hubfs/files/grade_range/grade4_hani_20181214.pdf)

| 出題範囲 | 学習項目 | 学年の目安 | 状態 |
| --- | --- | --- | --- |
| データの収集: 標本調査 | 母集団と標本（`sampling/population-sample`）、標本からの推定（`sampling/estimate`） | 中3 | ✅ |
| 統計グラフ: 基本的なグラフの見方・読み方 | 表とグラフ（`graphs/tables`）、棒グラフ（`graphs/bar-graph`）、折れ線グラフ（`graphs/line-graph`）、帯グラフと円グラフ（`graphs/pie-band`） | 小2・小3・小4・小5 | ✅ |
| データの集計: 度数分布表、ヒストグラム | 度数分布と相対度数（`frequency/frequency`）、柱状グラフ（`graphs/histogram`） | 中1・小6 | ✅ |
| データの要約: 代表値、散らばりの尺度、箱ひげ図 | 平均（`data/average`）、中央値・範囲（`data/median-range`）、四分位数（`quartiles/quartiles`）、箱ひげ図（`quartiles/boxplot`） | 小5・小6・中2 | ✅ |
| クロス集計表（2次元の度数分布表） | 二次元の表（`graphs/two-way-table`） | 小4 | ✅ |
| 確率の基礎: 確率、樹形図 | 多数回の試行と確率（`probability/relative-frequency`）、確率の基本（`probability/basic`）、並べ方（`counting/arrangements`）、組み合わせ（`counting/combinations`） | 中1・中2・小6 | ✅ |
| 統計的問題解決の方法（PPDACサイクル） | - | | ❌ |
| データの種類（量的データ・質的データ） | - | | ❌ |
| 時間的・空間的データ（増減率・指数・移動平均） | - | | ❌ |

## 統計検定 データサイエンス（CBT）

データサイエンス基礎・発展・エキスパートの出題範囲表の項目ごとに、それを扱う学習項目を並べた目安（`src/lib/toukei-ds.ts`）。統計だけでなくデータの扱い・
計算機・機械学習に及ぶので、数学問題集のほか、AI・データサイエンス問題集（[AI・DS]、`/ai-ds`）とコンピュータサイエンス問題集（[CS]、`/cs`）の項目も挙げる。
サイトの絞り込みやテストにはまだ使っていない。

### データサイエンス基礎

[出題範囲表](https://www.toukei-kentei.jp/hubfs/files/grade_range/grade11_hani_20230104.pdf)

| 出題範囲 | 学習項目 | 状態 |
| --- | --- | --- |
| データマネジメント: 構造化データ、欠測値、データの結合・形式の変換、無作為抽出 | [AI・DS] 前処理（`ai-ds:data/preprocessing`）、[AI・DS] テーブルの設計（`ai-ds:dataeng/table-design`）、母集団と標本（`sampling/population-sample`） | ✅ |
| データの種類と尺度、層別、標準化（Z変換）・偏差値 | [AI・DS] データの種類（`ai-ds:data/data-types`）、偏差値・変動係数（`statistics/standard-score`） | ✅ |
| データの可視化: 円・棒・折れ線・帯グラフ、ヒストグラム、箱ひげ図 | 棒グラフ（`graphs/bar-graph`）、折れ線グラフ（`graphs/line-graph`）、帯グラフと円グラフ（`graphs/pie-band`）、柱状グラフ（`graphs/histogram`）、箱ひげ図（`quartiles/boxplot`）、[AI・DS] 可視化（`ai-ds:data/visualization`） | ✅ |
| 1変量の質的データ: パレート図、構成割合、累積相対度数 | 表とグラフ（`graphs/tables`）、度数分布と相対度数（`frequency/frequency`） | ✅ |
| 2変量以上の質的データ: クロス集計表、期待度数とカイ二乗統計量 | 二次元の表（`graphs/two-way-table`）、適合度検定・独立性の検定（`inference/chi-square-test`） | ✅ |
| 1変量の量的データ: 度数分布表、平均・標準偏差・四分位数、変動係数、外れ値 | 度数分布と相対度数（`frequency/frequency`）、平均（`data/average`）、中央値・範囲（`data/median-range`）、分散・標準偏差（`statistics/variance`）、四分位数（`quartiles/quartiles`）、[AI・DS] 代表値とばらつき（`ai-ds:stats/descriptive`） | ✅ |
| 2変量以上のデータ: 相関係数、散布図、単回帰・重回帰分析、残差 | 相関係数（`statistics/correlation`）、回帰直線（`statistics/regression`）、回帰分析と決定係数（`linear-models/regression-analysis`）、[AI・DS] 相関と因果（`ai-ds:stats/correlation`）、[AI・DS] 線形回帰と正則化（`ai-ds:ml/linear-regression`） | ✅ |
| 確率と確率分布: 条件付き確率、ベイズの定理、期待値、二項分布、正規分布 | 条件付き確率（`combinatorics/conditional`）、期待値（`combinatorics/expectation`）、二項分布（`distributions/binomial`）、正規分布（`distributions/normal`）、[AI・DS] ベイズの定理（`ai-ds:stats/bayes`） | ✅ |
| 推定: 信頼区間、標準誤差、母平均・母比率 | 標本平均の分布（`inference/sample-mean`）、推定（`inference/estimation`）、[AI・DS] パラメータ推定（`ai-ds:stats/estimation`） | ✅ |
| 検定: 帰無仮説と対立仮説、p値、2種類の過誤、Z検定・t検定・カイ二乗検定、ABテスト | 検定（`inference/testing`）、t分布による推定と検定（`inference/t-test`）、適合度検定・独立性の検定（`inference/chi-square-test`）、p値と2種類の過誤（`inference/test-errors`）、[AI・DS] 仮説検定（`ai-ds:stats/testing`） | ✅ |
| 時系列データ: 指数、移動平均、成長率、季節調整 | [AI・DS] 時系列（`ai-ds:stats/time-series`） | ✅ |
| テキストマイニング: 単語・品詞の出現頻度 | [AI・DS] 自然言語処理（`ai-ds:apps/nlp`） | ✅ |
| 管理図 | - | ❌ |
| 確率的シミュレーション（乱数） | - | ❌ |
| Excel の関数とピボットテーブル | - | ❌ |

### データサイエンス発展

[出題範囲表](https://www.toukei-kentei.jp/hubfs/files/grade_range/grade12_hani_20240830.pdf)（データサイエンス基礎の内容も含む）

| 出題範囲 | 学習項目 | 状態 |
| --- | --- | --- |
| 社会におけるデータ・AI利活用: ビッグデータ、活用領域、生成AI・大規模言語モデル | [AI・DS] 人工知能とは（`ai-ds:history/what-is-ai`）、[AI・DS] データ・AI の活用事例（`ai-ds:business/use-cases`）、[AI・DS] 価値創造（`ai-ds:business/value-creation`）、[AI・DS] 生成モデル（`ai-ds:apps/generative-models`） | ✅ |
| データサイエンスのサイクル: 課題の定式化から結果の共有・提案まで | [AI・DS] 課題の定義（`ai-ds:business/problem-definition`）、[AI・DS] AI プロジェクトの進め方（`ai-ds:practice/projects`） | ✅ |
| データ・AIを扱う上での留意事項: ELSI、個人情報保護、AI社会原則、バイアス、ハルシネーション | [AI・DS] 個人情報保護（`ai-ds:ethics/privacy-law`）、[AI・DS] AI のガイドライン（`ai-ds:ethics/guidelines`）、[AI・DS] 公平性・プライバシー・安全性（`ai-ds:ethics/fairness-safety`）、[AI・DS] 生成 AI の注意点（`ai-ds:ethics/generative-ai-risks`）、[AI・DS] データの偏り（`ai-ds:data/bias`） | ✅ |
| データを守る上での留意事項: 情報セキュリティの3要素、暗号化、認証 | [AI・DS] セキュリティの基礎（`ai-ds:dataeng/security`）、[CS] セキュリティの基本（`cs:security/fundamentals`）、[CS] 暗号（`cs:security/cryptography`）、[CS] 認証と PKI（`cs:security/authentication`） | ✅ |
| 相関と因果: 交絡、偏相関係数 | 散布図と相関・因果（`statistics/causation`）、[AI・DS] 相関と因果（`ai-ds:stats/correlation`） | ✅ |
| 回帰: 重回帰分析、ロジスティック回帰分析、モデルの評価 | 回帰分析と決定係数（`linear-models/regression-analysis`）、[AI・DS] ロジスティック回帰（`ai-ds:ml/logistic-regression`）、[AI・DS] 回帰の指標（`ai-ds:eval/regression-metrics`） | ✅ |
| 母集団と標本抽出（層別抽出・多段抽出・クラスター抽出）、データの比較（A/Bテスト、ランダム化比較試験） | 標本抽出法と実験計画（`linear-models/study-design`）、標本平均の分布（`inference/sample-mean`） | ✅ |
| データの表現: 散布図、ヒートマップ、不適切なグラフ表現 | [AI・DS] 可視化（`ai-ds:data/visualization`） | ✅ |
| ベクトル: 内積、直交性、ノルム | 成分と大きさ（`vector/components`）、内積（`vector/dot-product`）、空間ベクトル（`vector/space`） | ✅ |
| 行列: 行列の積、逆行列、行列式、線形独立、部分空間 | 行列の和と積（`matrix/operations`）、逆行列（`matrix/inverse`）、2×2 の行列式（`matrix/determinant`）、1次独立（`vector-space/independence`）、基底と次元（`vector-space/basis`）、[AI・DS] ベクトルと行列の計算（`ai-ds:linalg/matrices`） | ✅ |
| 指数関数、対数関数、三角関数 | 指数法則（`exp-log/exponent`）、対数の計算（`exp-log/log`）、三角関数の値（`trig/values`） | ✅ |
| 微分と積分: 合成関数の微分、最大最小、積分と微分の関係、偏微分、重積分 | 合成関数・積・商の微分（`derivative/chain-rule`）、極値（`derivative/extrema`）、定積分（`integral/definite`）、偏微分（`multivariable/partial`）、重積分（`multivariable/double-integral`） | ✅ |
| 数列の和、Σ記号、極限 | Σ の計算（`sequence/sigma`）、数列の極限（`limit/sequence`） | ✅ |
| 数と表現: 2進数、情報量の単位、文字コード、デジタル化 | [CS] 基数変換（`cs:discrete/bases`）、[CS] 文字コード（`cs:media/characters`）、[CS] 画像・音声のデジタル化（`cs:media/digitization`） | ✅ |
| 集合と命題: 否定、論理和、論理積 | 和集合・共通部分・補集合（`sets/operations`）、真理値表（`logic/truth-table`）、[CS] 論理演算（`cs:discrete/logic`） | ✅ |
| 有効数字、浮動小数点、丸め誤差 | [CS] 実数の表現（`cs:discrete/reals`） | ✅ |
| アルゴリズム: フローチャート、順次・選択・繰り返し、並べ替えと探索 | [CS] 擬似言語の読み方（`cs:programming/pseudocode`）、[CS] 整列（`cs:algorithms/sorting`）、[CS] 探索（`cs:algorithms/searching`） | ✅ |
| プログラミング基礎: 配列とリスト、連想配列、関数 | [CS] 配列とリスト（`cs:data-structures/lists`）、[CS] ハッシュ（`cs:data-structures/hashing`）、[CS] 関数と引数（`cs:programming/functions`） | ✅ |
| データベース: リレーショナルデータベース、正規化、SQL | [CS] 関係モデル（`cs:databases/relational`）、[CS] データモデルと正規化（`cs:databases/normalization`）、[CS] SQL（問合せ）（`cs:databases/sql-queries`）、[AI・DS] SQL の基本（`ai-ds:dataeng/sql-basics`）、[AI・DS] 結合（`ai-ds:dataeng/sql-joins`） | ✅ |
| データクレンジングとデータ加工: 表記の揺れ、名寄せ、抽出・並べ替え | [AI・DS] 前処理（`ai-ds:data/preprocessing`） | ✅ |
| 順列と組合せ | 順列（`combinatorics/permutations`）、組合せ（`combinatorics/combinations`） | ✅ |
| 確率分布の概念: 確率変数、同時分布・周辺分布、共分散 | 確率変数と期待値・分散（`distributions/random-variables`）、[AI・DS] 確率の基礎（`ai-ds:stats/probability`） | ✅ |
| 主要な確率分布: ポアソン分布、指数分布、正規分布 | ポアソン分布（`prob-models/poisson`）、幾何分布・指数分布（`prob-models/geometric-exponential`）、正規分布（`distributions/normal`）、[AI・DS] 確率分布（`ai-ds:stats/distributions`） | ✅ |
| 標本分布: 独立同一分布、標本平均 | 標本平均の分布（`inference/sample-mean`）、確率変数の和と中心極限定理（`prob-models/sum-clt`） | ✅ |
| 点推定: 最尤法、不偏推定量、バイアス | [AI・DS] パラメータ推定（`ai-ds:stats/estimation`） | ✅ |
| 仮説検定の考え方: 2種の誤り、検出力、p値 | 仮説検定の考え方（`statistics/hypothesis`）、検定（`inference/testing`）、p値と2種類の過誤（`inference/test-errors`） | ✅ |
| 時系列データ解析: トレンド、周期、季節調整、移動平均 | [AI・DS] 時系列（`ai-ds:stats/time-series`） | ✅ |
| テキスト解析: 形態素解析、n-gram、言語モデル | [AI・DS] 自然言語処理（`ai-ds:apps/nlp`） | ✅ |
| 画像解析: 画像認識、画像分類、物体検出 | [AI・DS] 画像認識（`ai-ds:apps/image-recognition`）、[AI・DS] 物体検出とセグメンテーション（`ai-ds:apps/detection-segmentation`） | ✅ |
| 教師あり学習・教師なし学習の実践例 | [AI・DS] 機械学習の分類（`ai-ds:ml/learning-types`）、[AI・DS] 決定木とアンサンブル（`ai-ds:ml/trees-ensembles`）、[AI・DS] クラスタリング（`ai-ds:ml/clustering`）、[AI・DS] 検証の方法（`ai-ds:eval/validation`） | ✅ |
| データ形式（CSV・XML・JSON）と NoSQL | - | ❌ |
| オープンデータ、Web API、統計法と基幹統計 | - | ❌ |
| Python・R でのプログラミング | - | ❌ |

### データサイエンスエキスパート

[出題範囲表](https://www.toukei-kentei.jp/hubfs/files/grade_range/grade13_hani_20260101.pdf)（データサイエンス発展の内容も含む）

| 出題範囲 | 学習項目 | 状態 |
| --- | --- | --- |
| 確率と確率分布: 確率変数、積率 | 確率変数と期待値・分散（`distributions/random-variables`） | ✅ |
| 主要な確率分布: 超幾何分布、多変量正規分布ほか | 超幾何分布（`prob-models/hypergeometric`）、幾何分布・指数分布（`prob-models/geometric-exponential`）、ポアソン分布（`prob-models/poisson`） | ✅ |
| 確率変数の漸近的性質: 大数の法則、中心極限定理 | 確率変数の和と中心極限定理（`prob-models/sum-clt`） | ✅ |
| 標本分布: カイ二乗分布、t分布、F分布 | t分布による推定と検定（`inference/t-test`）、母分散の推定と検定（`inference/variance-test`）、2標本の検定（`inference/two-sample`） | ✅ |
| 点推定、区間推定: 一致性、信頼区間 | 推定（`inference/estimation`）、[AI・DS] パラメータ推定（`ai-ds:stats/estimation`） | ✅ |
| 種々の検定: 一元配置・二元配置分散分析、適合度検定 | 分散分析（`linear-models/anova`）、適合度検定・独立性の検定（`inference/chi-square-test`） | ✅ |
| ベイズ理論: 事前分布・事後分布、ベイズ判別 | [AI・DS] ベイズの定理（`ai-ds:stats/bayes`） | ✅ |
| 行列: 逆行列、基本変形、ランク | 逆行列（`matrix/inverse`）、n次の行列式（余因子展開・クラメルの公式）（`matrix/general-determinant`）、掃き出し法（`linear-system/elimination`）、階数（`vector-space/rank`） | ✅ |
| データ記述と線形代数: 偏差ベクトルの内積、射影 | 内積（`vector/dot-product`）、直交と正規直交基底（`inner-product/orthogonal`） | ✅ |
| 固有値と固有ベクトル: 対称行列の対角化 | 2×2 の固有値（`eigen/eigenvalues`）、固有ベクトル（`eigen/eigenvectors`）、対角化（`eigen/diagonalize`）、[AI・DS] 固有値と特異値（`ai-ds:linalg/eigen`） | ✅ |
| n次元ユークリッド空間: 部分空間と基底、正規直交基底、シュミットの直交化 | 基底と次元（`vector-space/basis`）、核と像（`linear-map/kernel-image`）、グラム・シュミットの直交化（`inner-product/gram-schmidt`） | ✅ |
| 1変数関数の微分法: 極大・極小、テイラー展開 | 極値（`derivative/extrema`）、テイラー展開（`series/taylor`） | ✅ |
| 1変数関数の積分法: 広義積分 | 広義積分（`improper-integral/improper`） | ✅ |
| 多変数関数の微分法: 勾配、偏導関数 | 偏微分（`multivariable/partial`）、[AI・DS] 微分と勾配（`ai-ds:linalg/gradients`） | ✅ |
| 多変数関数の積分法: 重積分、極座標変換 | 重積分（`multivariable/double-integral`）、極座標変換（`multivariable/polar`） | ✅ |
| 連続最適化: 最急降下法 | [AI・DS] 最適化（`ai-ds:nn/optimizers`） | ✅ |
| 数値計算: 方程式の数値的解法 | [CS] 数値計算（`cs:algorithms/numeric`） | ✅ |
| コンピュータの構成・動作・性能 | [CS] プロセッサの性能（`cs:architecture/performance`）、[CS] メモリ階層（`cs:architecture/memory`） | ✅ |
| データ表現: 画像・音声の符号化、標本化・量子化、圧縮 | [CS] 画像・音声のデジタル化（`cs:media/digitization`）、[CS] 情報と符号（`cs:theory/coding`） | ✅ |
| データ構造: グラフ、木構造、二分木、ヒープ | [CS] 木構造（`cs:data-structures/trees`）、[CS] ヒープと優先度付きキュー（`cs:data-structures/heaps`）、[CS] グラフの表し方（`cs:data-structures/graph-representation`） | ✅ |
| データベース: テーブル定義、主キーと外部キー、DML・DDL、SQL | [CS] 関係モデル（`cs:databases/relational`）、[CS] SQL（定義と更新）（`cs:databases/sql-definitions`）、[CS] SQL（問合せ）（`cs:databases/sql-queries`） | ✅ |
| 通信技術とサイバーセキュリティ | [CS] アプリケーション層（`cs:networks/applications`）、[CS] セキュリティの基本（`cs:security/fundamentals`） | ✅ |
| アルゴリズム: ソート、幅優先・深さ優先探索、貪欲法、分割統治法、ビッグO記法 | [CS] 整列（`cs:algorithms/sorting`）、[CS] グラフのアルゴリズム（`cs:algorithms/graph-algorithms`）、[CS] アルゴリズムの設計法（`cs:algorithms/design`）、[CS] 計算量（`cs:algorithms/complexity`） | ✅ |
| プログラミング: モジュール化、オブジェクト指向 | [CS] オブジェクト指向（`cs:programming/oop`） | ✅ |
| AIの歴史と応用分野: 推論、探索、エキスパートシステム | [AI・DS] 人工知能とは（`ai-ds:history/what-is-ai`）、[AI・DS] 探索と推論（`ai-ds:history/search`）、[AI・DS] 知識表現（`ai-ds:history/knowledge-representation`） | ✅ |
| モデル作成とデータ分析の進め方: 仮説検証サイクル、ランダム化比較試験、実験計画法 | 標本抽出法と実験計画（`linear-models/study-design`）、[AI・DS] AI プロジェクトの進め方（`ai-ds:practice/projects`） | ✅ |
| 線形回帰分析: 回帰係数の検定、自由度調整済み決定係数 | 回帰分析と決定係数（`linear-models/regression-analysis`）、[AI・DS] 線形回帰と正則化（`ai-ds:ml/linear-regression`） | ✅ |
| 質的回帰分析: ロジスティック回帰、オッズ比 | [AI・DS] ロジスティック回帰（`ai-ds:ml/logistic-regression`） | ✅ |
| 判別分析: SVM、カーネル | [AI・DS] サポートベクターマシン（`ai-ds:ml/svm`） | ✅ |
| 正則化法とモデル選択: バイアスとバリアンス、リッジ回帰、lasso | [AI・DS] 過学習とモデル選択（`ai-ds:eval/overfitting`）、[AI・DS] 正則化（`ai-ds:nn/regularization`） | ✅ |
| 決定木とアンサンブル学習 | [AI・DS] 決定木とアンサンブル（`ai-ds:ml/trees-ensembles`） | ✅ |
| クラスター分析: k-平均法、階層クラスタリング、類似度 | [AI・DS] クラスタリング（`ai-ds:ml/clustering`）、[AI・DS] 距離と類似度（`ai-ds:linalg/distances`） | ✅ |
| 主成分分析: 寄与率、次元削減 | [AI・DS] 次元削減（`ai-ds:ml/dimensionality-reduction`） | ✅ |
| 強化学習、Q学習 | [AI・DS] 強化学習の基礎（`ai-ds:ml/reinforcement-learning`） | ✅ |
| 時系列データの特徴: 周期性、自己相関 | [AI・DS] 時系列（`ai-ds:stats/time-series`） | ✅ |
| テキストデータの数値化: tf-idf、単語埋め込み | [AI・DS] 自然言語処理（`ai-ds:apps/nlp`） | ✅ |
| 積率母関数・歪度・尖度、チェビシェフの不等式 | - | ❌ |
| ガンマ分布・ベータ分布・対数正規分布・負の二項分布 | - | ❌ |
| 尤度比検定とノンパラメトリック検定 | - | ❌ |
| 多重比較（ボンフェロニ補正） | - | ❌ |
| 計算統計（ブートストラップ、MCMC、モンテカルロ積分、EM法） | - | ❌ |
| 数値計算（LU分解・QR分解、数値積分） | - | ❌ |
| 制約付き最適化（ラグランジュ乗数法）、線形計画法、組合せ最適化 | - | ❌ |
| 時系列モデル（AR・ARMA・ARIMA、状態空間モデル） | - | ❌ |
| 生存時間解析（カプラン・マイヤー法） | - | ❌ |
| 質的データ解析（対応分析、数量化理論） | - | ❌ |
| カーネル密度推定 | - | ❌ |

<!-- toukei:end -->
