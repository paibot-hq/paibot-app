// 統計検定's data science exams (CBT: データサイエンス基礎, 発展, エキスパート) as learning items. Their ranges reach past statistics into
// data handling, computing and machine learning, so a topic names items from three books: the math catalog (`unit/item`,
// src/lib/math-catalog.ts), AI and data science practice (`ai-ds:unit/item`, src/tools/ai-ds/catalog.ts) and computer science practice
// (`cs:unit/item`, src/tools/cs/catalog.ts). Topics follow each exam's 出題範囲表 by its 大項目 or 小項目; `missing` are those no item
// covers yet. This site's reading of the published ranges, a guide only. The data science chapter of docs/plans/math-kentei.md is
// generated from this (scripts/math-toukei-doc.mjs); nothing on the site uses it yet.
import type { ToukeiTopic } from './math-toukei.ts';

export type DsBook = 'math' | 'ai-ds' | 'cs';
export interface DsLevel { id: string; name: string; syllabus: string; below: readonly string[]; topics: readonly ToukeiTopic[]; missing: readonly string[] }

export const TOUKEI_DS_LEVELS: readonly DsLevel[] = [
  { id: 'ds-basic', name: 'データサイエンス基礎', below: [], syllabus: 'https://www.toukei-kentei.jp/hubfs/files/grade_range/grade11_hani_20230104.pdf', topics: [
    { name: 'データマネジメント: 構造化データ、欠測値、データの結合・形式の変換、無作為抽出', items: ['ai-ds:data/preprocessing', 'ai-ds:dataeng/table-design', 'sampling/population-sample'] },
    { name: 'データの種類と尺度、層別、標準化（Z変換）・偏差値', items: ['ai-ds:data/data-types', 'statistics/standard-score'] },
    { name: 'データの可視化: 円・棒・折れ線・帯グラフ、ヒストグラム、箱ひげ図', items: ['graphs/bar-graph', 'graphs/line-graph', 'graphs/pie-band', 'graphs/histogram', 'quartiles/boxplot', 'ai-ds:data/visualization'] },
    { name: '1変量の質的データ: パレート図、構成割合、累積相対度数', items: ['graphs/tables', 'frequency/frequency'] },
    { name: '2変量以上の質的データ: クロス集計表、期待度数とカイ二乗統計量', items: ['graphs/two-way-table', 'inference/chi-square-test'] },
    { name: '1変量の量的データ: 度数分布表、平均・標準偏差・四分位数、変動係数、外れ値', items: ['frequency/frequency', 'data/average', 'data/median-range', 'statistics/variance', 'quartiles/quartiles', 'ai-ds:stats/descriptive'] },
    { name: '2変量以上のデータ: 相関係数、散布図、単回帰・重回帰分析、残差', items: ['statistics/correlation', 'statistics/regression', 'linear-models/regression-analysis', 'ai-ds:stats/correlation', 'ai-ds:ml/linear-regression'] },
    { name: '確率と確率分布: 条件付き確率、ベイズの定理、期待値、二項分布、正規分布', items: ['combinatorics/conditional', 'combinatorics/expectation', 'distributions/binomial', 'distributions/normal', 'ai-ds:stats/bayes'] },
    { name: '推定: 信頼区間、標準誤差、母平均・母比率', items: ['inference/sample-mean', 'inference/estimation', 'ai-ds:stats/estimation'] },
    { name: '検定: 帰無仮説と対立仮説、p値、2種類の過誤、Z検定・t検定・カイ二乗検定、ABテスト', items: ['inference/testing', 'inference/t-test', 'inference/chi-square-test', 'inference/test-errors', 'ai-ds:stats/testing'] },
    { name: '時系列データ: 指数、移動平均、成長率、季節調整', items: ['ai-ds:stats/time-series'] },
    { name: 'テキストマイニング: 単語・品詞の出現頻度', items: ['ai-ds:apps/nlp'] },
  ], missing: ['管理図', '確率的シミュレーション（乱数）', 'Excel の関数とピボットテーブル'] },
  { id: 'ds-advanced', name: 'データサイエンス発展', below: ['ds-basic'], syllabus: 'https://www.toukei-kentei.jp/hubfs/files/grade_range/grade12_hani_20240830.pdf', topics: [
    { name: '社会におけるデータ・AI利活用: ビッグデータ、活用領域、生成AI・大規模言語モデル', items: ['ai-ds:history/what-is-ai', 'ai-ds:business/use-cases', 'ai-ds:business/value-creation', 'ai-ds:apps/generative-models'] },
    { name: 'データサイエンスのサイクル: 課題の定式化から結果の共有・提案まで', items: ['ai-ds:business/problem-definition', 'ai-ds:practice/projects'] },
    { name: 'データ・AIを扱う上での留意事項: ELSI、個人情報保護、AI社会原則、バイアス、ハルシネーション', items: ['ai-ds:ethics/privacy-law', 'ai-ds:ethics/guidelines', 'ai-ds:ethics/fairness-safety', 'ai-ds:ethics/generative-ai-risks', 'ai-ds:data/bias'] },
    { name: 'データを守る上での留意事項: 情報セキュリティの3要素、暗号化、認証', items: ['ai-ds:dataeng/security', 'cs:security/fundamentals', 'cs:security/cryptography', 'cs:security/authentication'] },
    { name: '相関と因果: 交絡、偏相関係数', items: ['statistics/causation', 'ai-ds:stats/correlation'] },
    { name: '回帰: 重回帰分析、ロジスティック回帰分析、モデルの評価', items: ['linear-models/regression-analysis', 'ai-ds:ml/logistic-regression', 'ai-ds:eval/regression-metrics'] },
    { name: '母集団と標本抽出（層別抽出・多段抽出・クラスター抽出）、データの比較（A/Bテスト、ランダム化比較試験）', items: ['linear-models/study-design', 'inference/sample-mean'] },
    { name: 'データの表現: 散布図、ヒートマップ、不適切なグラフ表現', items: ['ai-ds:data/visualization'] },
    { name: 'ベクトル: 内積、直交性、ノルム', items: ['vector/components', 'vector/dot-product', 'vector/space'] },
    { name: '行列: 行列の積、逆行列、行列式、線形独立、部分空間', items: ['matrix/operations', 'matrix/inverse', 'matrix/determinant', 'vector-space/independence', 'vector-space/basis', 'ai-ds:linalg/matrices'] },
    { name: '指数関数、対数関数、三角関数', items: ['exp-log/exponent', 'exp-log/log', 'trig/values'] },
    { name: '微分と積分: 合成関数の微分、最大最小、積分と微分の関係、偏微分、重積分', items: ['derivative/chain-rule', 'derivative/extrema', 'integral/definite', 'multivariable/partial', 'multivariable/double-integral'] },
    { name: '数列の和、Σ記号、極限', items: ['sequence/sigma', 'limit/sequence'] },
    { name: '数と表現: 2進数、情報量の単位、文字コード、デジタル化', items: ['cs:discrete/bases', 'cs:media/characters', 'cs:media/digitization'] },
    { name: '集合と命題: 否定、論理和、論理積', items: ['sets/operations', 'logic/truth-table', 'cs:discrete/logic'] },
    { name: '有効数字、浮動小数点、丸め誤差', items: ['cs:discrete/reals'] },
    { name: 'アルゴリズム: フローチャート、順次・選択・繰り返し、並べ替えと探索', items: ['cs:programming/pseudocode', 'cs:algorithms/sorting', 'cs:algorithms/searching'] },
    { name: 'プログラミング基礎: 配列とリスト、連想配列、関数', items: ['cs:data-structures/lists', 'cs:data-structures/hashing', 'cs:programming/functions'] },
    { name: 'データベース: リレーショナルデータベース、正規化、SQL', items: ['cs:databases/relational', 'cs:databases/normalization', 'cs:databases/sql-queries', 'ai-ds:dataeng/sql-basics', 'ai-ds:dataeng/sql-joins'] },
    { name: 'データクレンジングとデータ加工: 表記の揺れ、名寄せ、抽出・並べ替え', items: ['ai-ds:data/preprocessing'] },
    { name: '順列と組合せ', items: ['combinatorics/permutations', 'combinatorics/combinations'] },
    { name: '確率分布の概念: 確率変数、同時分布・周辺分布、共分散', items: ['distributions/random-variables', 'ai-ds:stats/probability'] },
    { name: '主要な確率分布: ポアソン分布、指数分布、正規分布', items: ['prob-models/poisson', 'prob-models/geometric-exponential', 'distributions/normal', 'ai-ds:stats/distributions'] },
    { name: '標本分布: 独立同一分布、標本平均', items: ['inference/sample-mean', 'prob-models/sum-clt'] },
    { name: '点推定: 最尤法、不偏推定量、バイアス', items: ['ai-ds:stats/estimation'] },
    { name: '仮説検定の考え方: 2種の誤り、検出力、p値', items: ['statistics/hypothesis', 'inference/testing', 'inference/test-errors'] },
    { name: '時系列データ解析: トレンド、周期、季節調整、移動平均', items: ['ai-ds:stats/time-series'] },
    { name: 'テキスト解析: 形態素解析、n-gram、言語モデル', items: ['ai-ds:apps/nlp'] },
    { name: '画像解析: 画像認識、画像分類、物体検出', items: ['ai-ds:apps/image-recognition', 'ai-ds:apps/detection-segmentation'] },
    { name: '教師あり学習・教師なし学習の実践例', items: ['ai-ds:ml/learning-types', 'ai-ds:ml/trees-ensembles', 'ai-ds:ml/clustering', 'ai-ds:eval/validation'] },
  ], missing: ['データ形式（CSV・XML・JSON）と NoSQL', 'オープンデータ、Web API、統計法と基幹統計', 'Python・R でのプログラミング'] },
  { id: 'ds-expert', name: 'データサイエンスエキスパート', below: ['ds-advanced'], syllabus: 'https://www.toukei-kentei.jp/hubfs/files/grade_range/grade13_hani_20260101.pdf', topics: [
    { name: '確率と確率分布: 確率変数、積率', items: ['distributions/random-variables'] },
    { name: '主要な確率分布: 超幾何分布、多変量正規分布ほか', items: ['prob-models/hypergeometric', 'prob-models/geometric-exponential', 'prob-models/poisson'] },
    { name: '確率変数の漸近的性質: 大数の法則、中心極限定理', items: ['prob-models/sum-clt'] },
    { name: '標本分布: カイ二乗分布、t分布、F分布', items: ['inference/t-test', 'inference/variance-test', 'inference/two-sample'] },
    { name: '点推定、区間推定: 一致性、信頼区間', items: ['inference/estimation', 'ai-ds:stats/estimation'] },
    { name: '種々の検定: 一元配置・二元配置分散分析、適合度検定', items: ['linear-models/anova', 'inference/chi-square-test'] },
    { name: 'ベイズ理論: 事前分布・事後分布、ベイズ判別', items: ['ai-ds:stats/bayes'] },
    { name: '行列: 逆行列、基本変形、ランク', items: ['matrix/inverse', 'matrix/general-determinant', 'linear-system/elimination', 'vector-space/rank'] },
    { name: 'データ記述と線形代数: 偏差ベクトルの内積、射影', items: ['vector/dot-product', 'inner-product/orthogonal'] },
    { name: '固有値と固有ベクトル: 対称行列の対角化', items: ['eigen/eigenvalues', 'eigen/eigenvectors', 'eigen/diagonalize', 'ai-ds:linalg/eigen'] },
    { name: 'n次元ユークリッド空間: 部分空間と基底、正規直交基底、シュミットの直交化', items: ['vector-space/basis', 'linear-map/kernel-image', 'inner-product/gram-schmidt'] },
    { name: '1変数関数の微分法: 極大・極小、テイラー展開', items: ['derivative/extrema', 'series/taylor'] },
    { name: '1変数関数の積分法: 広義積分', items: ['improper-integral/improper'] },
    { name: '多変数関数の微分法: 勾配、偏導関数', items: ['multivariable/partial', 'ai-ds:linalg/gradients'] },
    { name: '多変数関数の積分法: 重積分、極座標変換', items: ['multivariable/double-integral', 'multivariable/polar'] },
    { name: '連続最適化: 最急降下法', items: ['ai-ds:nn/optimizers'] },
    { name: '数値計算: 方程式の数値的解法', items: ['cs:algorithms/numeric'] },
    { name: 'コンピュータの構成・動作・性能', items: ['cs:architecture/performance', 'cs:architecture/memory'] },
    { name: 'データ表現: 画像・音声の符号化、標本化・量子化、圧縮', items: ['cs:media/digitization', 'cs:theory/coding'] },
    { name: 'データ構造: グラフ、木構造、二分木、ヒープ', items: ['cs:data-structures/trees', 'cs:data-structures/heaps', 'cs:data-structures/graph-representation'] },
    { name: 'データベース: テーブル定義、主キーと外部キー、DML・DDL、SQL', items: ['cs:databases/relational', 'cs:databases/sql-definitions', 'cs:databases/sql-queries'] },
    { name: '通信技術とサイバーセキュリティ', items: ['cs:networks/applications', 'cs:security/fundamentals'] },
    { name: 'アルゴリズム: ソート、幅優先・深さ優先探索、貪欲法、分割統治法、ビッグO記法', items: ['cs:algorithms/sorting', 'cs:algorithms/graph-algorithms', 'cs:algorithms/design', 'cs:algorithms/complexity'] },
    { name: 'プログラミング: モジュール化、オブジェクト指向', items: ['cs:programming/oop'] },
    { name: 'AIの歴史と応用分野: 推論、探索、エキスパートシステム', items: ['ai-ds:history/what-is-ai', 'ai-ds:history/search', 'ai-ds:history/knowledge-representation'] },
    { name: 'モデル作成とデータ分析の進め方: 仮説検証サイクル、ランダム化比較試験、実験計画法', items: ['linear-models/study-design', 'ai-ds:practice/projects'] },
    { name: '線形回帰分析: 回帰係数の検定、自由度調整済み決定係数', items: ['linear-models/regression-analysis', 'ai-ds:ml/linear-regression'] },
    { name: '質的回帰分析: ロジスティック回帰、オッズ比', items: ['ai-ds:ml/logistic-regression'] },
    { name: '判別分析: SVM、カーネル', items: ['ai-ds:ml/svm'] },
    { name: '正則化法とモデル選択: バイアスとバリアンス、リッジ回帰、lasso', items: ['ai-ds:eval/overfitting', 'ai-ds:nn/regularization'] },
    { name: '決定木とアンサンブル学習', items: ['ai-ds:ml/trees-ensembles'] },
    { name: 'クラスター分析: k-平均法、階層クラスタリング、類似度', items: ['ai-ds:ml/clustering', 'ai-ds:linalg/distances'] },
    { name: '主成分分析: 寄与率、次元削減', items: ['ai-ds:ml/dimensionality-reduction'] },
    { name: '強化学習、Q学習', items: ['ai-ds:ml/reinforcement-learning'] },
    { name: '時系列データの特徴: 周期性、自己相関', items: ['ai-ds:stats/time-series'] },
    { name: 'テキストデータの数値化: tf-idf、単語埋め込み', items: ['ai-ds:apps/nlp'] },
  ], missing: ['積率母関数・歪度・尖度、チェビシェフの不等式', 'ガンマ分布・ベータ分布・対数正規分布・負の二項分布', '尤度比検定とノンパラメトリック検定', '多重比較（ボンフェロニ補正）', '計算統計（ブートストラップ、MCMC、モンテカルロ積分、EM法）', '数値計算（LU分解・QR分解、数値積分）', '制約付き最適化（ラグランジュ乗数法）、線形計画法、組合せ最適化', '時系列モデル（AR・ARMA・ARIMA、状態空間モデル）', '生存時間解析（カプラン・マイヤー法）', '質的データ解析（対応分析、数量化理論）', 'カーネル密度推定'] },
];

// The book an item key belongs to, and the key within that book.
export function dsItemBook(key: string): { book: DsBook; key: string } {
  const at = key.indexOf(':');
  return at < 0 ? { book: 'math', key } : { book: key.slice(0, at) as DsBook, key: key.slice(at + 1) };
}
