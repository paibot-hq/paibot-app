import { useState } from 'react';
import { useLang, type Lang } from '../lesson-demos/lang';
import { DemoBar, DemoCard, DemoMetrics, DemoSlider, demoStyles as styles } from './shared';

const VALIDATION_JA = {
  title: 'K 分割交差検証で K を変えると、学習データ量と計算回数はどう変わる？',
  k5: '5-fold（定番）', k10: '10-fold', k2: '2-fold',
  n: '全データ数 N', k: '分割数 K',
  items: (n: number) => `${n} 件`, folds: (k: number) => `${k} 分割`, times: (k: number) => `${k} 回`,
  about: '約 ',
  train: '1 回あたりの学習データ', val: '1 回あたりの検証データ', runs: 'モデル学習回数',
  hint: 'K を増やすほど1回に使える学習データは増えますが、学習を K 回繰り返すので計算はおよそ K 倍になります。',
};

const VALIDATION: Record<Lang, typeof VALIDATION_JA> = {
  ja: VALIDATION_JA,
  en: {
    title: 'Change K in K-fold cross-validation: how do the amount of training data and the number of runs change?',
    k5: '5-fold (standard)', k10: '10-fold', k2: '2-fold',
    n: 'Total data N', k: 'Number of folds K',
    items: (n: number) => `${n} items`, folds: (k: number) => `${k} folds`, times: (k: number) => `${k} times`,
    about: 'about ',
    train: 'Training data per round', val: 'Validation data per round', runs: 'Times the model is trained',
    hint: 'The larger K is, the more training data each round can use, but training is repeated K times, so the computation is about K times as much.',
  },
  zh: {
    title: '改变 K 折交叉验证的 K，训练数据量和计算次数会怎样变化？',
    k5: '5 折（常用）', k10: '10 折', k2: '2 折',
    n: '数据总数 N', k: '折数 K',
    items: (n: number) => `${n} 条`, folds: (k: number) => `${k} 折`, times: (k: number) => `${k} 次`,
    about: '约 ',
    train: '每次的训练数据', val: '每次的验证数据', runs: '模型训练次数',
    hint: 'K 越大，每次能用的训练数据越多，但训练要重复 K 次，所以计算量大约变为 K 倍。',
  },
};

function ValidationDemo() {
  const t = VALIDATION[useLang()];
  const [n, setN] = useState(1000);
  const [k, setK] = useState(5);
  const valSize = Math.round(n / k);
  const trainSize = n - valSize;
  // When K does not divide N the folds differ by one; the counts shown are rounded.
  const about = n % k !== 0 ? t.about : '';

  return (
    <DemoCard title={t.title}>
      <div className={styles.presets}>
        <button type="button" onClick={() => setK(5)}>{t.k5}</button>
        <button type="button" onClick={() => setK(10)}>{t.k10}</button>
        <button type="button" onClick={() => setK(2)}>{t.k2}</button>
      </div>
      <div className={styles.grid}>
        <DemoSlider label={t.n} valueText={t.items(n)} min={100} max={5000} step={100} value={n} onChange={setN} />
        <DemoSlider label={t.k} valueText={t.folds(k)} min={2} max={20} value={k} onChange={setK} />
      </div>
      <DemoMetrics items={[
        { label: t.train, value: `${about}${t.items(trainSize)} (${Math.round((trainSize / n) * 100)}%)` },
        { label: t.val, value: `${about}${t.items(valSize)}` },
        { label: t.runs, value: t.times(k), accent: true },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const CLASSIFICATION_JA = {
  title: '混同行列（TP / FP / FN / TN）を動かして、正解率の罠と F1 を体感',
  allNeg: '全部「陰性」予測（正解率の罠）', balanced: 'バランス型', noMiss: '見逃しゼロ重視',
  tp: 'TP（正しく陽性）', fp: 'FP（誤検知）', fn: 'FN（見逃し）', tn: 'TN（正しく陰性）',
  undefinedNote: '（未定義。ここでは 0 とします）',
  acc: '正解率 Accuracy', prec: '適合率 Precision', rec: '再現率 Recall', f1: 'F1 スコア',
  hint: '「全部陰性予測」ボタンを押してみてください。不均衡データでは正解率が 95% なのに F1 は 0% になるため、Precision・Recall・F1 の確認が不可欠です。',
};

const CLASSIFICATION: Record<Lang, typeof CLASSIFICATION_JA> = {
  ja: CLASSIFICATION_JA,
  en: {
    title: 'Move the confusion matrix (TP / FP / FN / TN) and get a feel for the accuracy trap and F1',
    allNeg: 'Predict all negative (the accuracy trap)', balanced: 'Balanced', noMiss: 'Zero misses first',
    tp: 'TP (correctly positive)', fp: 'FP (false alarm)', fn: 'FN (miss)', tn: 'TN (correctly negative)',
    undefinedNote: ' (undefined; shown as 0 here)',
    acc: 'Accuracy', prec: 'Precision', rec: 'Recall', f1: 'F1 score',
    hint: 'Try pressing the "Predict all negative" button. On unbalanced data the accuracy is 95% but F1 is 0%, so checking precision, recall and F1 is essential.',
  },
  zh: {
    title: '移动混淆矩阵（TP / FP / FN / TN），体会准确率的陷阱和 F1',
    allNeg: '全部预测为阴性（准确率陷阱）', balanced: '平衡型', noMiss: '重视零漏检',
    tp: 'TP（正确判为阳性）', fp: 'FP（误报）', fn: 'FN（漏检）', tn: 'TN（正确判为阴性）',
    undefinedNote: '（未定义，这里记为 0）',
    acc: '准确率 Accuracy', prec: '精确率 Precision', rec: '召回率 Recall', f1: 'F1 分数',
    hint: '请按一下“全部预测为阴性”按钮。在不均衡的数据上，准确率是 95%，F1 却是 0%，所以必须确认 Precision、Recall 和 F1。',
  },
};

function ClassificationMetricsDemo() {
  const t = CLASSIFICATION[useLang()];
  const [tp, setTp] = useState(8);
  const [fp, setFp] = useState(2);
  const [fn, setFn] = useState(2);
  const [tn, setTn] = useState(88);

  const total = tp + fp + fn + tn;
  const acc = total > 0 ? (tp + tn) / total : 0;
  // With no positive predictions (TP + FP = 0) precision is undefined, with no actual positives (TP + FN = 0) recall is;
  // they are shown as 0, and said so. F1 = 2TP / (2TP + FP + FN) is undefined only when both are.
  const prec = tp + fp > 0 ? tp / (tp + fp) : 0;
  const rec = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = 2 * tp + fp + fn > 0 ? (2 * tp) / (2 * tp + fp + fn) : 0;
  const shown = (x: number, defined: boolean) =>
    total === 0 ? '—' : `${(x * 100).toFixed(1)}%${defined ? '' : t.undefinedNote}`;

  return (
    <DemoCard title={t.title}>
      <div className={styles.presets}>
        <button type="button" onClick={() => { setTp(0); setFp(0); setFn(5); setTn(95); }}>{t.allNeg}</button>
        <button type="button" onClick={() => { setTp(8); setFp(2); setFn(2); setTn(88); }}>{t.balanced}</button>
        <button type="button" onClick={() => { setTp(10); setFp(20); setFn(0); setTn(70); }}>{t.noMiss}</button>
      </div>
      <div className={styles.grid}>
        <DemoSlider label={t.tp} valueText={`${tp}`} min={0} max={50} value={tp} onChange={setTp} />
        <DemoSlider label={t.fp} valueText={`${fp}`} min={0} max={50} value={fp} onChange={setFp} />
      </div>
      <div className={styles.grid}>
        <DemoSlider label={t.fn} valueText={`${fn}`} min={0} max={50} value={fn} onChange={setFn} />
        <DemoSlider label={t.tn} valueText={`${tn}`} min={0} max={100} value={tn} onChange={setTn} />
      </div>
      <DemoMetrics items={[
        { label: t.acc, value: shown(acc, true) },
        { label: t.prec, value: shown(prec, tp + fp > 0) },
        { label: t.rec, value: shown(rec, tp + fn > 0) },
        { label: t.f1, value: shown(f1, 2 * tp + fp + fn > 0), accent: true },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const ROC_JA = {
  title: '分類のしきい値 t を動かして、TPR（真陽性率）と FPR（偽陽性率）のトレードオフを見る',
  threshold: 'しきい値 t',
  tpr: 'TPR（陽性を正しく拾えた割合）', fpr: 'FPR（陰性を誤って陽性にした割合）',
  hint: 'しきい値を下げると TPR（拾い上げ）は上がりますが FPR（誤報）も増えます。すべてのしきい値での (FPR, TPR) を描いた曲線が ROC 曲線、その下の面積が AUC です。',
};

const ROC: Record<Lang, typeof ROC_JA> = {
  ja: ROC_JA,
  en: {
    title: 'Move the classification threshold t and see the trade-off between TPR (true positive rate) and FPR (false positive rate)',
    threshold: 'Threshold t',
    tpr: 'TPR (share of positives correctly caught)', fpr: 'FPR (share of negatives wrongly called positive)',
    hint: 'Lowering the threshold raises TPR (catching more), but FPR (false alarms) goes up too. The curve that plots (FPR, TPR) at every threshold is the ROC curve, and the area under it is the AUC.',
  },
  zh: {
    title: '移动分类阈值 t，观察 TPR（真阳性率）与 FPR（假阳性率）的权衡',
    threshold: '阈值 t',
    tpr: 'TPR（正确找出阳性的比例）', fpr: 'FPR（把阴性误判为阳性的比例）',
    hint: '降低阈值，TPR（找出率）会上升，但 FPR（误报）也会增加。把所有阈值下的 (FPR, TPR) 画出来的曲线就是 ROC 曲线，曲线下方的面积就是 AUC。',
  },
};

function RocAucDemo() {
  const w = ROC[useLang()];
  const [threshold, setThreshold] = useState(0.5);
  // Fixed scores for 5 positives and 5 negatives
  const pos = [0.92, 0.81, 0.68, 0.54, 0.35];
  const neg = [0.62, 0.44, 0.31, 0.19, 0.08];
  // The slider's steps carry rounding errors (0.35 may be 0.35000000000000003): compare with the threshold rounded.
  const t = Math.round(threshold * 100) / 100;
  const tpr = pos.filter(s => s >= t).length / pos.length;
  const fpr = neg.filter(s => s >= t).length / neg.length;

  return (
    <DemoCard title={w.title}>
      <DemoSlider label={w.threshold} valueText={threshold.toFixed(2)} min={0.05} max={0.95} step={0.05} value={threshold} onChange={setThreshold} />
      <div className={styles.attGrid}>
        <DemoBar label={w.tpr} pct={tpr * 100} detail={`${Math.round(tpr * 5)} / 5`} />
        <DemoBar label={w.fpr} pct={fpr * 100} detail={`${Math.round(fpr * 5)} / 5`} />
      </div>
      <p className={styles.hint}>{w.hint}</p>
    </DemoCard>
  );
}

const REGRESSION_JA = {
  title: '5 件中 1 件だけ外れ値の誤差を増やすと、MAE・RMSE はどう変わる？',
  outlier: '外れ値 1 件の誤差',
  hint: '誤差を 2 乗する RMSE は、1 件の大きな外れ値に強く引っ張られて MAE より大きく跳ね上がります。',
};

const REGRESSION: Record<Lang, typeof REGRESSION_JA> = {
  ja: REGRESSION_JA,
  en: {
    title: 'Increase the error of just 1 outlier out of 5 items: how do MAE and RMSE change?',
    outlier: 'Error of the 1 outlier',
    hint: 'RMSE, which squares the errors, is pulled hard by 1 large outlier and jumps up far more than MAE.',
  },
  zh: {
    title: '5 条中只增大 1 条离群值的误差，MAE 和 RMSE 会怎样变化？',
    outlier: '1 条离群值的误差',
    hint: '把误差平方的 RMSE 会被 1 个大的离群值强烈拉高，比 MAE 跳升得多。',
  },
};

function RegressionMetricsDemo() {
  const t = REGRESSION[useLang()];
  const [outlierErr, setOutlierErr] = useState(2);
  const errs = [1, 1, 1, 1, outlierErr];
  const mae = errs.reduce((a, b) => a + Math.abs(b), 0) / errs.length;
  const mse = errs.reduce((a, b) => a + b * b, 0) / errs.length;
  const rmse = Math.sqrt(mse);

  return (
    <DemoCard title={t.title}>
      <DemoSlider label={t.outlier} valueText={`${outlierErr}`} min={1} max={12} step={1} value={outlierErr} onChange={setOutlierErr} />
      <DemoMetrics items={[
        { label: 'MAE', value: mae.toFixed(2) },
        { label: 'RMSE', value: rmse.toFixed(2), accent: outlierErr >= 6 },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const OVERFITTING_JA = {
  title: 'モデルの複雑さ（多項式の次数）を上げると、訓練誤差と検証誤差はどう離れる？',
  degree: '多項式の次数 d', deg: (d: number) => `${d} 次`,
  under: '未学習', right: 'ちょうど良い', over: '過学習',
  train: '訓練誤差', val: '検証誤差', state: '状態',
  hint: '次数を上げると訓練誤差は下がり続けますが、検証誤差は 4 次付近を底に再び悪化します。この乖離が過学習のサインです。',
};

const OVERFITTING: Record<Lang, typeof OVERFITTING_JA> = {
  ja: OVERFITTING_JA,
  en: {
    title: "Raise the model's complexity (the degree of the polynomial): how do the training error and the validation error drift apart?",
    degree: 'Degree of the polynomial d', deg: (d: number) => `degree ${d}`,
    under: 'Underfitting', right: 'Just right', over: 'Overfitting',
    train: 'Training error', val: 'Validation error', state: 'State',
    hint: 'As you raise the degree, the training error keeps going down, but the validation error bottoms out around degree 4 and gets worse again. This gap is the sign of overfitting.',
  },
  zh: {
    title: '提高模型的复杂度（多项式的次数），训练误差和验证误差会怎样拉开？',
    degree: '多项式的次数 d', deg: (d: number) => `${d} 次`,
    under: '欠拟合', right: '刚刚好', over: '过拟合',
    train: '训练误差', val: '验证误差', state: '状态',
    hint: '提高次数，训练误差会一直下降，而验证误差在 4 次附近见底后又会变差。这种背离就是过拟合的信号。',
  },
};

function OverfittingDemo() {
  const t = OVERFITTING[useLang()];
  const [deg, setDeg] = useState(3);
  const trainErr = Math.max(0.04, 1.2 * Math.exp(-0.35 * deg));
  // Illustrative curves: validation error never below training error, lowest at degree 4 (0.448; degree 5 is 0.449).
  const valErr = 0.30 + 0.045 * Math.pow(deg - 4, 2) + trainErr * 0.5;
  const state = deg <= 2 ? t.under : deg <= 5 ? t.right : t.over;

  return (
    <DemoCard title={t.title}>
      <DemoSlider label={t.degree} valueText={t.deg(deg)} min={1} max={10} value={deg} onChange={setDeg} />
      <DemoMetrics items={[
        { label: t.train, value: trainErr.toFixed(2) },
        { label: t.val, value: valErr.toFixed(2), accent: true },
        { label: t.state, value: state },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const TASK_METRICS_JA = {
  title: '物体検出の IoU と、言語モデルの Perplexity を動かして体感',
  overlap: '2 つの枠の重なり率', ce: '言語モデルの交差エントロピー',
  iou: 'IoU（重なり ÷ 和集合）', words: (ppl: string) => `${ppl} 語相当`,
  hint: 'IoU は通常 0.5 以上で「検出成功」とみなされます。Perplexity は「次の単語を平均何択まで絞り込めているか」を表す指標で、小さいほど優秀です。',
};

const TASK_METRICS: Record<Lang, typeof TASK_METRICS_JA> = {
  ja: TASK_METRICS_JA,
  en: {
    title: 'Move IoU for object detection and perplexity for language models, and get a feel for them',
    overlap: 'Overlap of the 2 boxes', ce: "The language model's cross-entropy",
    iou: 'IoU (overlap ÷ union)', words: (ppl: string) => `like ${ppl} words`,
    hint: 'IoU of 0.5 or more is usually counted as a "successful detection." Perplexity measures "how many choices, on average, the model has narrowed the next word down to"; the smaller, the better.',
  },
  zh: {
    title: '移动目标检测的 IoU 和语言模型的困惑度（Perplexity），体会一下',
    overlap: '2 个框的重叠率', ce: '语言模型的交叉熵',
    iou: 'IoU（重叠 ÷ 并集）', words: (ppl: string) => `相当于 ${ppl} 个词`,
    hint: 'IoU 通常在 0.5 以上就算“检测成功”。困惑度（Perplexity）表示“平均能把下一个词缩小到几选一”，越小越好。',
  },
};

function TaskMetricsDemo() {
  const t = TASK_METRICS[useLang()];
  const [overlap, setOverlap] = useState(60);
  const [ce, setCe] = useState(1.5);
  // Two 100-area boxes overlapping by `overlap`
  const iou = overlap / (200 - overlap);
  const ppl = Math.exp(ce);

  return (
    <DemoCard title={t.title}>
      <div className={styles.grid}>
        <DemoSlider label={t.overlap} valueText={`${overlap}%`} min={0} max={100} value={overlap} onChange={setOverlap} />
        <DemoSlider label={t.ce} valueText={ce.toFixed(2)} min={0.1} max={4.0} step={0.1} value={ce} onChange={setCe} />
      </div>
      <DemoMetrics items={[
        { label: t.iou, value: iou.toFixed(2), accent: iou >= 0.5 },
        { label: 'Perplexity = exp(CE)', value: t.words(ppl.toFixed(1)) },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

// Annual incomes are kept in units of 万円 (10,000 yen), as in the Japanese text; English shows them as millions of yen.
const DESCRIPTIVE_JA = {
  title: '5 人の年収のうち 1 人だけ超高額にすると、平均値と中央値はどう違う？',
  normal: '普通 (500万)', rich: '富裕層 (2000万)', veryRich: '超富裕層 (1億円)',
  fifth: '5 人目の年収', money: (man: number) => `${man.toLocaleString()} 万円`,
  mean: '平均値（Mean）', median: '中央値（Median）',
  hint: '5 人目を 400 万円以上にしている間は、1 億円になっても中央値は 400 万円のまま動きませんが、平均値は一気に 2,300 万円まで跳ね上がります。歪んだ分布では中央値や四分位範囲が重要です。',
};

const DESCRIPTIVE: Record<Lang, typeof DESCRIPTIVE_JA> = {
  ja: DESCRIPTIVE_JA,
  en: {
    title: "Make just 1 of 5 people's annual incomes very high: how do the mean and the median differ?",
    normal: 'Typical (¥5 million)', rich: 'Wealthy (¥20 million)', veryRich: 'Very wealthy (¥100 million)',
    fifth: "The 5th person's annual income", money: (man: number) => `¥${(man / 100).toLocaleString('en-US')} million`,
    mean: 'Mean', median: 'Median',
    hint: 'As long as the 5th person earns ¥4 million or more, the median stays at ¥4 million even at ¥100 million, but the mean jumps all the way up to ¥23 million. For skewed distributions, the median and the interquartile range matter.',
  },
  zh: {
    title: '5 个人的年收入中只让 1 个人特别高，平均数和中位数有什么不同？',
    normal: '普通 (500万)', rich: '富裕 (2000万)', veryRich: '超级富裕 (1亿日元)',
    fifth: '第 5 个人的年收入', money: (man: number) => `${man.toLocaleString()} 万日元`,
    mean: '平均数（Mean）', median: '中位数（Median）',
    hint: '只要第 5 个人的年收入在 400 万日元以上，即使达到 1 亿日元，中位数也一直是 400 万日元不变，而平均数则一下子跳到 2,300 万日元。对于偏斜的分布，中位数和四分位距很重要。',
  },
};

function DescriptiveDemo() {
  const t = DESCRIPTIVE[useLang()];
  const [outlier, setOutlier] = useState(500);
  const data = [300, 350, 400, 450, outlier].sort((a, b) => a - b);
  const mean = data.reduce((a, b) => a + b, 0) / data.length;
  const median = data[2];

  return (
    <DemoCard title={t.title}>
      <div className={styles.presets}>
        <button type="button" onClick={() => setOutlier(500)}>{t.normal}</button>
        <button type="button" onClick={() => setOutlier(2000)}>{t.rich}</button>
        <button type="button" onClick={() => setOutlier(10000)}>{t.veryRich}</button>
      </div>
      <DemoSlider label={t.fifth} valueText={t.money(outlier)} min={300} max={10000} step={100} value={outlier} onChange={setOutlier} />
      <DemoMetrics items={[
        { label: t.mean, value: t.money(Math.round(mean)), accent: outlier >= 2000 },
        { label: t.median, value: t.money(median) },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

// strength: 0 strong, 1 moderate, 2 weak, 3 almost none.
const CORRELATION_JA = {
  title: '相関係数 r を動かして、強さ（R²）と符号の意味を確認',
  r: '相関係数 r',
  verdict: (positive: boolean, strength: number) =>
    `${positive ? '正の' : '負の'}${['強い相関', '中程度の相関', '弱い相関', 'ほぼ無相関'][strength]}`,
  verdictLabel: '判定の目安', r2: '決定係数 r²（説明できる分散）',
  hint: 'r = 0.7 のとき説明できる分散の割合 r² は約 49% です。また相関が 0.9 でも「因果関係」とは限らず、背後に交絡因子がある可能性に注意が必要です。',
};

const CORRELATION: Record<Lang, typeof CORRELATION_JA> = {
  ja: CORRELATION_JA,
  en: {
    title: 'Move the correlation coefficient r and check what its strength (R²) and its sign mean',
    r: 'Correlation coefficient r',
    verdict: (positive: boolean, strength: number) =>
      strength === 3 ? 'Almost no correlation' : `${['Strong', 'Moderate', 'Weak'][strength]} ${positive ? 'positive' : 'negative'} correlation`,
    verdictLabel: 'Rough verdict', r2: 'Coefficient of determination r² (variance explained)',
    hint: 'At r = 0.7, the share of the variance explained, r², is about 49%. Also, even a correlation of 0.9 doesn\'t necessarily mean "causation"; watch out for a possible confounder behind it.',
  },
  zh: {
    title: '移动相关系数 r，确认强度（R²）和符号的含义',
    r: '相关系数 r',
    verdict: (positive: boolean, strength: number) =>
      strength === 3 ? '几乎不相关' : `${['强', '中等', '弱'][strength]}${positive ? '正' : '负'}相关`,
    verdictLabel: '判定参考', r2: '决定系数 r²（能解释的方差）',
    hint: 'r = 0.7 时，能解释的方差比例 r² 约为 49%。另外，即使相关系数达到 0.9，也不一定是“因果关系”，要注意背后可能存在混杂因素。',
  },
};

function CorrelationDemo() {
  const t = CORRELATION[useLang()];
  const [r, setR] = useState(0.7);
  const r2 = r * r;
  const strength = Math.abs(r) >= 0.7 ? 0 : Math.abs(r) >= 0.4 ? 1 : Math.abs(r) >= 0.2 ? 2 : 3;

  return (
    <DemoCard title={t.title}>
      <DemoSlider label={t.r} valueText={r.toFixed(2)} min={-1} max={1} step={0.05} value={r} onChange={setR} />
      <DemoMetrics items={[
        { label: t.verdictLabel, value: t.verdict(r >= 0, strength) },
        { label: t.r2, value: `${Math.round(r2 * 100)}%`, accent: true },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const PROBABILITY_JA = {
  title: 'P(A), P(B), 重なり P(A∩B) から和事象と条件付き確率を計算',
  overlap: '重なり P(A∩B)', union: '和事象 P(A∪B)', cond: '条件付き P(A|B)', indep: '独立なら P(A)P(B)',
  hint: 'P(A∩B) が P(A)P(B) と一致するとき A と B は独立で、このとき条件付き確率 P(A|B) は P(A) と一致します。',
};

const PROBABILITY: Record<Lang, typeof PROBABILITY_JA> = {
  ja: PROBABILITY_JA,
  en: {
    title: 'Compute the union and the conditional probability from P(A), P(B) and the overlap P(A∩B)',
    overlap: 'Overlap P(A∩B)', union: 'Union P(A∪B)', cond: 'Conditional P(A|B)', indep: 'If independent, P(A)P(B)',
    hint: 'When P(A∩B) equals P(A)P(B), A and B are independent, and then the conditional probability P(A|B) equals P(A).',
  },
  zh: {
    title: '由 P(A)、P(B) 和重叠部分 P(A∩B) 计算和事件与条件概率',
    overlap: '重叠 P(A∩B)', union: '和事件 P(A∪B)', cond: '条件概率 P(A|B)', indep: '若独立则为 P(A)P(B)',
    hint: '当 P(A∩B) 与 P(A)P(B) 相等时，A 与 B 相互独立，此时条件概率 P(A|B) 与 P(A) 相等。',
  },
};

function ProbabilityDemo() {
  const t = PROBABILITY[useLang()];
  const [pa, setPa] = useState(0.4);
  const [pb, setPb] = useState(0.5);
  const [pab, setPab] = useState(0.2);
  const maxAb = Math.min(pa, pb);
  const clampedAb = Math.min(pab, maxAb);
  const union = Math.min(1, pa + pb - clampedAb);
  const cond = pb > 0 ? clampedAb / pb : 0;

  return (
    <DemoCard title={t.title}>
      <div className={styles.grid}>
        <DemoSlider label="P(A)" valueText={pa.toFixed(2)} min={0.1} max={0.9} step={0.05} value={pa} onChange={setPa} />
        <DemoSlider label="P(B)" valueText={pb.toFixed(2)} min={0.1} max={0.9} step={0.05} value={pb} onChange={setPb} />
      </div>
      <DemoSlider label={t.overlap} valueText={clampedAb.toFixed(2)} min={0} max={Number(maxAb.toFixed(2))} step={0.05} value={clampedAb} onChange={setPab} />
      <DemoMetrics items={[
        { label: t.union, value: union.toFixed(2) },
        { label: t.cond, value: cond.toFixed(2), accent: true },
        { label: t.indep, value: (pa * pb).toFixed(2) },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const BAYES_JA = {
  title: 'ベイズの定理：有病率 1% の病気で検査が陽性だったとき、本当に病気の確率は？',
  rare: '珍しい病気 (1%)', epidemic: '流行期 (20%)',
  prior: '事前確率（有病率）', fpr: '偽陽性率（誤検知）',
  posterior: '事後確率 P(本当に病気 | 検査陽性)',
  hint: '精度 95% の検査でも、有病率が 1% だと「健康な人からの誤検知」の人数の方が多くなり、陽性でも本当に病気の確率は約 16% にとどまります。これが事前確率の威力です。',
};

const BAYES: Record<Lang, typeof BAYES_JA> = {
  ja: BAYES_JA,
  en: {
    title: "Bayes' theorem: for a disease with 1% prevalence, if the test comes back positive, what's the probability you really have it?",
    rare: 'Rare disease (1%)', epidemic: 'Epidemic season (20%)',
    prior: 'Prior probability (prevalence)', fpr: 'False positive rate (false alarms)',
    posterior: 'Posterior probability P(really sick | positive test)',
    hint: 'Even with a 95% accurate test, at 1% prevalence there are more "false alarms from healthy people," so even with a positive result the probability of really being sick stays at about 16%. That is the power of the prior probability.',
  },
  zh: {
    title: '贝叶斯定理：患病率为 1% 的疾病，检测呈阳性时，真的患病的概率是多少？',
    rare: '罕见疾病 (1%)', epidemic: '流行期 (20%)',
    prior: '先验概率（患病率）', fpr: '假阳性率（误报）',
    posterior: '后验概率 P(真的患病 | 检测阳性)',
    hint: '即使检测的准确度是 95%，在患病率为 1% 时，“健康人被误报”的人数反而更多，所以即使呈阳性，真的患病的概率也只有约 16%。这就是先验概率的威力。',
  },
};

function BayesDemo() {
  const t = BAYES[useLang()];
  const [prior, setPrior] = useState(0.01);
  const [sens, setSens] = useState(0.95);
  const [fpr, setFpr] = useState(0.05);

  const pPosGivenSick = sens;
  const pPos = prior * pPosGivenSick + (1 - prior) * fpr;
  const posterior = pPos > 0 ? (prior * pPosGivenSick) / pPos : 0;

  return (
    <DemoCard title={t.title}>
      <div className={styles.presets}>
        <button type="button" onClick={() => { setPrior(0.01); setSens(0.95); setFpr(0.05); }}>{t.rare}</button>
        <button type="button" onClick={() => { setPrior(0.2); setSens(0.95); setFpr(0.05); }}>{t.epidemic}</button>
      </div>
      <div className={styles.grid}>
        <DemoSlider label={t.prior} valueText={`${(prior * 100).toFixed(1)}%`} min={0.5} max={50} step={0.5} value={prior * 100} onChange={v => setPrior(v / 100)} />
        <DemoSlider label={t.fpr} valueText={`${(fpr * 100).toFixed(0)}%`} min={1} max={20} value={fpr * 100} onChange={v => setFpr(v / 100)} />
      </div>
      <DemoBar label={t.posterior} pct={posterior * 100} detail={`${(posterior * 100).toFixed(1)}%`} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

// band: 0 within ±1σ, 1 within ±2σ, 2 within ±3σ, 3 beyond.
const DISTRIBUTIONS_JA = {
  title: '正規分布 N(μ, σ²) の標準化（z スコア）と 68-95-99.7 ルールを試す',
  x: '観測値 x', sigma: '標準偏差 σ',
  z: 'z スコア = (x−μ)/σ', tScore: '偏差値 (50 + 10z)', where: '位置の目安',
  bands: ['±1σ 内（約 68%）', '±2σ 内（約 95%）', '±3σ 内（約 99.7%）', '±3σ 超（極めて稀）'],
  hint: (mu: number, sigma: number) => `平均 μ=${mu}・標準偏差 σ=${sigma} の分布は、z=(x−μ)/σ で変換すると必ず標準正規分布 N(0, 1) に揃います。`,
};

const DISTRIBUTIONS: Record<Lang, typeof DISTRIBUTIONS_JA> = {
  ja: DISTRIBUTIONS_JA,
  en: {
    title: 'Try standardizing a normal distribution N(μ, σ²) (the z-score) and the 68-95-99.7 rule',
    x: 'Observed value x', sigma: 'Standard deviation σ',
    z: 'z-score = (x−μ)/σ', tScore: 'T-score (50 + 10z)', where: 'Where it lies',
    bands: ['Within ±1σ (about 68%)', 'Within ±2σ (about 95%)', 'Within ±3σ (about 99.7%)', 'Beyond ±3σ (extremely rare)'],
    hint: (mu: number, sigma: number) => `A distribution with mean μ=${mu} and standard deviation σ=${sigma}, transformed by z=(x−μ)/σ, always lines up with the standard normal distribution N(0, 1).`,
  },
  zh: {
    title: '试试正态分布 N(μ, σ²) 的标准化（z 分数）和 68-95-99.7 法则',
    x: '观测值 x', sigma: '标准差 σ',
    z: 'z 分数 = (x−μ)/σ', tScore: 'T 分数 (50 + 10z)', where: '位置参考',
    bands: ['±1σ 以内（约 68%）', '±2σ 以内（约 95%）', '±3σ 以内（约 99.7%）', '超出 ±3σ（极为罕见）'],
    hint: (mu: number, sigma: number) => `平均 μ=${mu}、标准差 σ=${sigma} 的分布，用 z=(x−μ)/σ 变换后，一定会变成标准正态分布 N(0, 1)。`,
  },
};

function DistributionsDemo() {
  const t = DISTRIBUTIONS[useLang()];
  const [x, setX] = useState(70);
  const [mu, setMu] = useState(50);
  const [sigma, setSigma] = useState(10);
  const z = (x - mu) / sigma;
  const absZ = Math.abs(z);
  const band = t.bands[absZ <= 1 ? 0 : absZ <= 2 ? 1 : absZ <= 3 ? 2 : 3];

  return (
    <DemoCard title={t.title}>
      <div className={styles.grid}>
        <DemoSlider label={t.x} valueText={`${x}`} min={10} max={90} value={x} onChange={setX} />
        <DemoSlider label={t.sigma} valueText={`${sigma}`} min={2} max={25} value={sigma} onChange={setSigma} />
      </div>
      <DemoMetrics items={[
        { label: t.z, value: z.toFixed(2), accent: true },
        { label: t.tScore, value: (50 + 10 * z).toFixed(1) },
        { label: t.where, value: band },
      ]} />
      <p className={styles.hint}>{t.hint(mu, sigma)}</p>
    </DemoCard>
  );
}

const SAMPLING_JA = {
  title: 'サンプルサイズ n を増やすと、標本平均のブレ（標準誤差 σ/√n）はどう縮む？',
  x4: 'n = 64（4倍）', x16: 'n = 256（16倍）',
  n: 'サンプルサイズ n', items: (n: number) => `${n} 件`,
  popSigma: '母標準偏差 σ', se: '標本平均の標準誤差 σ/√n',
  hint: '標準誤差を半分にするには、サンプル数を 2 倍ではなく「4 倍」にする必要があります（√n の法則）。',
};

const SAMPLING: Record<Lang, typeof SAMPLING_JA> = {
  ja: SAMPLING_JA,
  en: {
    title: 'Increase the sample size n: how does the wobble of the sample mean (the standard error σ/√n) shrink?',
    x4: 'n = 64 (4×)', x16: 'n = 256 (16×)',
    n: 'Sample size n', items: (n: number) => `${n} items`,
    popSigma: 'Population standard deviation σ', se: 'Standard error of the sample mean σ/√n',
    hint: 'To halve the standard error, you need not 2 times but "4 times" as many samples (the √n law).',
  },
  zh: {
    title: '增大样本量 n，样本均值的波动（标准误差 σ/√n）会怎样缩小？',
    x4: 'n = 64（4 倍）', x16: 'n = 256（16 倍）',
    n: '样本量 n', items: (n: number) => `${n} 个`,
    popSigma: '总体标准差 σ', se: '样本均值的标准误差 σ/√n',
    hint: '要把标准误差减半，样本数不是增加到 2 倍，而是要增加到“4 倍”（√n 法则）。',
  },
};

function SamplingDemo() {
  const t = SAMPLING[useLang()];
  const [n, setN] = useState(25);
  const popSigma = 20;
  const se = popSigma / Math.sqrt(n);

  return (
    <DemoCard title={t.title}>
      <div className={styles.presets}>
        <button type="button" onClick={() => setN(16)}>n = 16</button>
        <button type="button" onClick={() => setN(64)}>{t.x4}</button>
        <button type="button" onClick={() => setN(256)}>{t.x16}</button>
      </div>
      <DemoSlider label={t.n} valueText={t.items(n)} min={4} max={400} step={4} value={n} onChange={setN} />
      <DemoMetrics items={[
        { label: t.popSigma, value: `${popSigma}` },
        { label: t.se, value: se.toFixed(2), accent: true },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const TESTING_JA = {
  title: 'p 値と有意水準 α を比べて、帰無仮説 H₀ の棄却判定を試す',
  p: '観測された p 値', decision: '判定 (p < α)',
  reject: '帰無仮説 H₀ を棄却（有意差あり）', keep: '棄却できない（有意差なし）',
  hint: 'p 値は「もし本当に差がない（H₀ が正しい）のに、偶然これ以上の差が出る確率」です。「H₀ が正しい確率」ではない点に注意しましょう。',
};

const TESTING: Record<Lang, typeof TESTING_JA> = {
  ja: TESTING_JA,
  en: {
    title: 'Compare the p-value with the significance level α and try deciding whether to reject the null hypothesis H₀',
    p: 'Observed p-value', decision: 'Decision (p < α)',
    reject: 'Reject the null hypothesis H₀ (significant difference)', keep: 'Cannot reject (no significant difference)',
    hint: 'The p-value is "the probability of getting a difference at least this large by chance, if there really is no difference (H₀ is true)." Note that it is not "the probability that H₀ is true."',
  },
  zh: {
    title: '比较 p 值与显著性水平 α，试着判定是否拒绝原假设 H₀',
    p: '观测到的 p 值', decision: '判定 (p < α)',
    reject: '拒绝原假设 H₀（有显著差异）', keep: '不能拒绝（无显著差异）',
    hint: 'p 值是“如果真的没有差异（H₀ 正确），偶然出现这么大或更大差异的概率”。要注意，它不是“H₀ 正确的概率”。',
  },
};

function TestingDemo() {
  const t = TESTING[useLang()];
  const [pVal, setPVal] = useState(0.03);
  const [alpha, setAlpha] = useState(0.05);
  const reject = pVal < alpha;

  return (
    <DemoCard title={t.title}>
      <div className={styles.presets}>
        <button type="button" aria-pressed={alpha === 0.05} onClick={() => setAlpha(0.05)}>α = 0.05 (5%)</button>
        <button type="button" aria-pressed={alpha === 0.01} onClick={() => setAlpha(0.01)}>α = 0.01 (1%)</button>
      </div>
      <DemoSlider label={t.p} valueText={pVal.toFixed(3)} min={0.001} max={0.15} step={0.002} value={pVal} onChange={setPVal} />
      <DemoMetrics items={[
        { label: t.decision, value: reject ? t.reject : t.keep, accent: reject },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const ESTIMATION_JA = {
  title: '信頼水準とサンプル数 n を変えると、信頼区間の幅はどう変わる？',
  n: 'サンプル数 n', items: (n: number) => `${n} 件`,
  interval: (conf: number) => `${conf}% 信頼区間`, margin: '誤差幅 ±margin',
  hint: '信頼水準を 95%→99% に上げると区間は広がり（慎重になり）、サンプル数 n を増やすと区間は狭く（精密に）なります。',
};

const ESTIMATION: Record<Lang, typeof ESTIMATION_JA> = {
  ja: ESTIMATION_JA,
  en: {
    title: 'Change the confidence level and the sample size n: how does the width of the confidence interval change?',
    n: 'Sample size n', items: (n: number) => `${n} items`,
    interval: (conf: number) => `${conf}% confidence interval`, margin: 'Margin of error ±margin',
    hint: 'Raising the confidence level from 95% to 99% widens the interval (more cautious), and increasing the sample size n narrows it (more precise).',
  },
  zh: {
    title: '改变置信水平和样本数 n，置信区间的宽度会怎样变化？',
    n: '样本数 n', items: (n: number) => `${n} 个`,
    interval: (conf: number) => `${conf}% 置信区间`, margin: '误差范围 ±margin',
    hint: '把置信水平从 95% 提高到 99%，区间会变宽（更谨慎）；增加样本数 n，区间会变窄（更精确）。',
  },
};

function EstimationDemo() {
  const t = ESTIMATION[useLang()];
  const [n, setN] = useState(100);
  const [conf, setConf] = useState<90 | 95 | 99>(95);
  const z = conf === 90 ? 1.645 : conf === 95 ? 1.96 : 2.576;
  const mean = 50;
  const sigma = 10;
  const margin = z * (sigma / Math.sqrt(n));

  return (
    <DemoCard title={t.title}>
      <div className={styles.presets}>
        <button type="button" aria-pressed={conf === 90} onClick={() => setConf(90)}>90% (z=1.645)</button>
        <button type="button" aria-pressed={conf === 95} onClick={() => setConf(95)}>95% (z=1.96)</button>
        <button type="button" aria-pressed={conf === 99} onClick={() => setConf(99)}>99% (z=2.576)</button>
      </div>
      <DemoSlider label={t.n} valueText={t.items(n)} min={16} max={400} step={4} value={n} onChange={setN} />
      <DemoMetrics items={[
        { label: t.interval(conf), value: `[${(mean - margin).toFixed(2)}, ${(mean + margin).toFixed(2)}]`, accent: true },
        { label: t.margin, value: `±${margin.toFixed(2)}` },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const TIME_SERIES_JA = {
  title: '移動平均の窓幅 k を変えて、ノイズ平滑化と遅れ（ラグ）のバランスを見る',
  window: '窓幅 k', points: (k: number) => `${k} 時点`,
  raw: '元データ（直近 4 点）', ma: (k: number) => `${k} 点移動平均（直近 4 点）`,
  hint: '窓幅 k を大きくするとギザギザしたノイズは滑らかになりますが、最新の急上昇への反応が遅れる（ラグが大きくなる）トレードオフがあります。',
};

const TIME_SERIES: Record<Lang, typeof TIME_SERIES_JA> = {
  ja: TIME_SERIES_JA,
  en: {
    title: 'Change the moving-average window k and see the balance between smoothing out noise and delay (lag)',
    window: 'Window k', points: (k: number) => `${k} time points`,
    raw: 'Original data (last 4 points)', ma: (k: number) => `${k}-point moving average (last 4 points)`,
    hint: 'A larger window k smooths out jagged noise, but there is a trade-off: it reacts later to the latest sharp rise (the lag gets larger).',
  },
  zh: {
    title: '改变移动平均的窗口宽度 k，观察平滑噪声与延迟（滞后）之间的平衡',
    window: '窗口宽度 k', points: (k: number) => `${k} 个时间点`,
    raw: '原始数据（最近 4 个点）', ma: (k: number) => `${k} 点移动平均（最近 4 个点）`,
    hint: '窗口宽度 k 越大，锯齿状的噪声就越平滑，但对最新的急剧上升反应得越慢（滞后越大），这是一种权衡。',
  },
};

function TimeSeriesDemo() {
  const t = TIME_SERIES[useLang()];
  const [windowK, setWindowK] = useState(3);
  const raw = [10, 14, 11, 18, 15, 22, 19, 25];
  const ma: number[] = [];
  for (let i = windowK - 1; i < raw.length; i++) {
    let sum = 0;
    for (let j = 0; j < windowK; j++) sum += raw[i - j];
    ma.push(sum / windowK);
  }

  return (
    <DemoCard title={t.title}>
      <DemoSlider label={t.window} valueText={t.points(windowK)} min={1} max={5} value={windowK} onChange={setWindowK} />
      <DemoMetrics items={[
        { label: t.raw, value: raw.slice(-4).join(' → ') },
        { label: t.ma(windowK), value: ma.slice(-4).map(v => v.toFixed(1)).join(' → '), accent: true },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

export function renderEvalStatsDemo(key: string) {
  switch (key) {
    case 'eval/validation': return <ValidationDemo />;
    case 'eval/classification-metrics': return <ClassificationMetricsDemo />;
    case 'eval/roc-auc': return <RocAucDemo />;
    case 'eval/regression-metrics': return <RegressionMetricsDemo />;
    case 'eval/overfitting': return <OverfittingDemo />;
    case 'eval/task-metrics': return <TaskMetricsDemo />;
    case 'stats/descriptive': return <DescriptiveDemo />;
    case 'stats/correlation': return <CorrelationDemo />;
    case 'stats/probability': return <ProbabilityDemo />;
    case 'stats/bayes': return <BayesDemo />;
    case 'stats/distributions': return <DistributionsDemo />;
    case 'stats/sampling': return <SamplingDemo />;
    case 'stats/testing': return <TestingDemo />;
    case 'stats/estimation': return <EstimationDemo />;
    case 'stats/time-series': return <TimeSeriesDemo />;
    default: return null;
  }
}
