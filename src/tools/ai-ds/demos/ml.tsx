import { useState } from 'react';
import { useLang, type Lang } from '../lesson-demos/lang';
import { DemoBar, DemoCard, DemoMetrics, DemoSlider, demoStyles as styles } from './shared';

type Mode = 'supervised' | 'unsupervised' | 'rl';
type ModeInfo = { label: string; goal: string; examples: string; hint: string };

const LEARNING_TYPES_JA = {
  title: 'タスクの種類を切り替えて、学習に必要なものと代表例を比べる',
  modes: { supervised: '教師あり学習', unsupervised: '教師なし学習', rl: '強化学習' } as Record<Mode, string>,
  given: '与える情報', goal: '目的', examples: '代表例',
  info: {
    supervised: {
      label: '正解ラベルあり',
      goal: '入力 x から正解 y を予測',
      examples: '家賃予測（回帰）・スパム判定（分類）',
      hint: '「問題と答えのペア」を大量に見せてルールを学ばせます。',
    },
    unsupervised: {
      label: '正解ラベルなし',
      goal: 'データの構造やグループを発見',
      examples: '顧客セグメント分け（k-means）・PCA 次元削減',
      hint: '答えを教えずに「似ているもの同士をまとめる」「大事な軸を見つける」学習です。',
    },
    rl: {
      label: '報酬のみ（遅延あり）',
      goal: '累積報酬が最大になる行動方策を学習',
      examples: '囲碁 AI・ロボット制御・LLM の RLHF',
      hint: '1 手ごとの正解は教えず、結果のスコア（報酬）を手がかりに試行錯誤で賢くなります。',
    },
  } as Record<Mode, ModeInfo>,
};

const LEARNING_TYPES: Record<Lang, typeof LEARNING_TYPES_JA> = {
  ja: LEARNING_TYPES_JA,
  en: {
    title: 'Switch the type of task and compare what learning needs, with typical examples',
    modes: { supervised: 'Supervised learning', unsupervised: 'Unsupervised learning', rl: 'Reinforcement learning' },
    given: 'Information given', goal: 'Goal', examples: 'Typical examples',
    info: {
      supervised: {
        label: 'Correct labels',
        goal: 'Predict the answer y from the input x',
        examples: 'Rent prediction (regression), spam detection (classification)',
        hint: 'Show it lots of "question and answer" pairs so that it learns the rule.',
      },
      unsupervised: {
        label: 'No correct labels',
        goal: 'Discover structure and groups in the data',
        examples: 'Customer segmentation (k-means), PCA dimensionality reduction',
        hint: 'Learning without being told the answers: "group similar things together" and "find the important axes."',
      },
      rl: {
        label: 'Rewards only (delayed)',
        goal: 'Learn a policy of actions that maximizes the cumulative reward',
        examples: 'Go AI, robot control, RLHF for LLMs',
        hint: "It isn't told the right answer for each move; it gets smarter by trial and error, guided by the resulting score (reward).",
      },
    },
  },
  zh: {
    title: '切换任务类型，比较学习所需的东西和典型例子',
    modes: { supervised: '监督学习', unsupervised: '无监督学习', rl: '强化学习' },
    given: '给出的信息', goal: '目的', examples: '典型例子',
    info: {
      supervised: {
        label: '有正确标签',
        goal: '由输入 x 预测正确答案 y',
        examples: '租金预测（回归）、垃圾邮件判定（分类）',
        hint: '给模型看大量“题目与答案的组合”，让它学到规律。',
      },
      unsupervised: {
        label: '没有正确标签',
        goal: '发现数据的结构和分组',
        examples: '客户细分（k-means）、PCA 降维',
        hint: '不告诉答案，而是“把相似的东西归到一起”“找出重要的轴”的学习。',
      },
      rl: {
        label: '只有奖励（有延迟）',
        goal: '学习使累积奖励最大的行动策略',
        examples: '围棋 AI、机器人控制、LLM 的 RLHF',
        hint: '不告诉每一步的正确答案，而是以结果的得分（奖励）为线索，通过试错变得聪明。',
      },
    },
  },
};

function LearningTypesDemo() {
  const t = LEARNING_TYPES[useLang()];
  const [mode, setMode] = useState<Mode>('supervised');
  const info = t.info[mode];

  return (
    <DemoCard title={t.title}>
      <div className={styles.presets}>
        <button type="button" aria-pressed={mode === 'supervised'} onClick={() => setMode('supervised')}>{t.modes.supervised}</button>
        <button type="button" aria-pressed={mode === 'unsupervised'} onClick={() => setMode('unsupervised')}>{t.modes.unsupervised}</button>
        <button type="button" aria-pressed={mode === 'rl'} onClick={() => setMode('rl')}>{t.modes.rl}</button>
      </div>
      <DemoMetrics items={[
        { label: t.given, value: info.label, accent: true },
        { label: t.goal, value: info.goal },
        { label: t.examples, value: info.examples },
      ]} />
      <p className={styles.hint}>{info.hint}</p>
    </DemoCard>
  );
}

const LINEAR_REGRESSION_JA = {
  title: '直線 ŷ = a + bx の傾き b と切片 a を動かして、最小二乗法（誤差の 2 乗和）を最小にする',
  best: '最適解（傾き b = 1.9、切片 a = 0.0）', off: 'ズレた直線',
  slope: '傾き b', intercept: '切片 a',
  sse: '残差平方和 SSE', mse: '平均二乗誤差 MSE',
  hint: '4 点 (1,2), (2,4), (3,5), (4,8) に対して、傾き b = 1.9・切片 a = 0.0 のとき残差平方和が最小（0.70）になります。',
};

const LINEAR_REGRESSION: Record<Lang, typeof LINEAR_REGRESSION_JA> = {
  ja: LINEAR_REGRESSION_JA,
  en: {
    title: 'Move the slope b and intercept a of the line ŷ = a + bx to minimize the least-squares criterion (the sum of squared errors)',
    best: 'Best fit (slope b = 1.9, intercept a = 0.0)', off: 'A line that misses',
    slope: 'Slope b', intercept: 'Intercept a',
    sse: 'Sum of squared residuals SSE', mse: 'Mean squared error MSE',
    hint: 'For the 4 points (1,2), (2,4), (3,5), (4,8), the sum of squared residuals is smallest (0.70) at slope b = 1.9 and intercept a = 0.0.',
  },
  zh: {
    title: '移动直线 ŷ = a + bx 的斜率 b 和截距 a，使最小二乘法的目标（误差的平方和）最小',
    best: '最优解（斜率 b = 1.9，截距 a = 0.0）', off: '偏离的直线',
    slope: '斜率 b', intercept: '截距 a',
    sse: '残差平方和 SSE', mse: '均方误差 MSE',
    hint: '对于 4 个点 (1,2), (2,4), (3,5), (4,8)，斜率 b = 1.9、截距 a = 0.0 时残差平方和最小（0.70）。',
  },
};

function LinearRegressionDemo() {
  const t = LINEAR_REGRESSION[useLang()];
  // ŷ = a + b·x as in the lesson: a is the intercept, b the slope.
  const [b, setB] = useState(1.5);
  const [a, setA] = useState(0.5);
  const pts: [number, number][] = [[1, 2], [2, 4], [3, 5], [4, 8]];
  // Optimal OLS: slope b = 1.9, intercept a = 0.0
  const sse = pts.reduce((acc, [x, y]) => acc + (y - (a + b * x)) ** 2, 0);
  const mse = sse / pts.length;

  return (
    <DemoCard title={t.title}>
      <div className={styles.presets}>
        <button type="button" onClick={() => { setB(1.9); setA(0.0); }}>{t.best}</button>
        <button type="button" onClick={() => { setB(1.0); setA(1.0); }}>{t.off}</button>
      </div>
      <div className={styles.grid}>
        <DemoSlider label={t.slope} valueText={b.toFixed(1)} min={0} max={3} step={0.1} value={b} onChange={setB} />
        <DemoSlider label={t.intercept} valueText={a.toFixed(1)} min={-2} max={3} step={0.1} value={a} onChange={setA} />
      </div>
      <DemoMetrics items={[
        { label: t.sse, value: sse.toFixed(2), accent: sse < 1.0 },
        { label: t.mse, value: mse.toFixed(2) },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const LOGISTIC_REGRESSION_JA = {
  title: '線形結合 z = w·x + b を動かして、シグモイド確率とオッズを確認',
  logit: 'ロジット z = w·x + b', prob: '陽性クラスである予測確率 σ(z)',
  odds: 'オッズ p/(1−p) = e^z', decision: '判定 (しきい値 0.5)', pos: '陽性 (1)', neg: '陰性 (0)',
  hint: 'z = 0 がちょうど確率 50% の決定境界です。z が 1 増えるごとにオッズは e 倍（約 2.72 倍）になります。',
};

const LOGISTIC_REGRESSION: Record<Lang, typeof LOGISTIC_REGRESSION_JA> = {
  ja: LOGISTIC_REGRESSION_JA,
  en: {
    title: 'Move the linear combination z = w·x + b and check the sigmoid probability and the odds',
    logit: 'Logit z = w·x + b', prob: 'Predicted probability of the positive class σ(z)',
    odds: 'Odds p/(1−p) = e^z', decision: 'Decision (threshold 0.5)', pos: 'Positive (1)', neg: 'Negative (0)',
    hint: 'z = 0 is the decision boundary, where the probability is exactly 50%. Each time z goes up by 1, the odds are multiplied by e (about 2.72).',
  },
  zh: {
    title: '移动线性组合 z = w·x + b，确认 sigmoid 概率和几率',
    logit: 'logit z = w·x + b', prob: '属于阳性类的预测概率 σ(z)',
    odds: '几率 p/(1−p) = e^z', decision: '判定（阈值 0.5）', pos: '阳性 (1)', neg: '阴性 (0)',
    hint: 'z = 0 正是概率为 50% 的决策边界。z 每增加 1，几率就变为 e 倍（约 2.72 倍）。',
  },
};

function LogisticRegressionDemo() {
  const t = LOGISTIC_REGRESSION[useLang()];
  const [z, setZ] = useState(0.0);
  const p = 1 / (1 + Math.exp(-z));
  const odds = Math.exp(z);

  return (
    <DemoCard title={t.title}>
      <DemoSlider label={t.logit} valueText={z.toFixed(1)} min={-5} max={5} step={0.2} value={z} onChange={setZ} />
      <DemoBar label={t.prob} pct={p * 100} detail={`${(p * 100).toFixed(1)}%`} />
      <DemoMetrics items={[
        { label: t.odds, value: odds > 100 ? '> 100' : odds.toFixed(2) },
        { label: t.decision, value: p >= 0.5 ? t.pos : t.neg, accent: p >= 0.5 },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const SVM_JA = {
  title: 'ソフトマージン SVM のコストパラメータ C を動かして、マージン幅との関係を体感',
  loose: 'C = 0.1（ゆるい）', standard: 'C = 1.0（標準）', strict: 'C = 20（厳しい）',
  penalty: 'ペナルティ C', width: '幅の目安（相対）', tendency: 'モデルの傾向',
  wide: 'マージン広め（外れ値を許容・汎化重視）', balanced: 'バランス型', hard: 'ハードマージン寄り（誤分類を厳しく罰する・過学習注意）',
  hint: 'この数字は実際のデータで学習した値ではなく、C と幅の関係の向きを示すための目安です。C が大きいほど訓練データの誤分類を許さなくなるため、マージンが狭くなり外れ値に引っ張られやすくなります。',
};

const SVM: Record<Lang, typeof SVM_JA> = {
  ja: SVM_JA,
  en: {
    title: 'Move the cost parameter C of a soft-margin SVM and get a feel for how it relates to the margin width',
    loose: 'C = 0.1 (lenient)', standard: 'C = 1.0 (standard)', strict: 'C = 20 (strict)',
    penalty: 'Penalty C', width: 'Rough width (relative)', tendency: "The model's tendency",
    wide: 'Wider margin (tolerates outliers, favors generalization)', balanced: 'Balanced', hard: 'Close to a hard margin (punishes misclassification harshly, watch for overfitting)',
    hint: "This number isn't a value learned from real data; it's a rough guide showing the direction of the relation between C and the width. The larger C is, the less misclassification of the training data is tolerated, so the margin gets narrower and is more easily pulled by outliers.",
  },
  zh: {
    title: '移动软间隔 SVM 的代价参数 C，体会它与间隔宽度的关系',
    loose: 'C = 0.1（宽松）', standard: 'C = 1.0（标准）', strict: 'C = 20（严格）',
    penalty: '惩罚 C', width: '宽度参考（相对值）', tendency: '模型的倾向',
    wide: '间隔偏宽（容忍离群值，重视泛化）', balanced: '平衡型', hard: '接近硬间隔（严厉惩罚误分类，注意过拟合）',
    hint: '这个数字不是用实际数据学习得到的值，只是表示 C 与宽度关系方向的参考。C 越大，越不容许训练数据被误分类，因此间隔变窄，更容易被离群值拉偏。',
  },
};

function SvmDemo() {
  const t = SVM[useLang()];
  const [cVal, setCVal] = useState(1.0);
  const normW = 0.5 + 0.35 * Math.log10(cVal * 10);
  const margin = 2 / normW;
  const tendency = cVal < 0.5 ? t.wide : cVal <= 5 ? t.balanced : t.hard;

  return (
    <DemoCard title={t.title}>
      <div className={styles.presets}>
        <button type="button" onClick={() => setCVal(0.1)}>{t.loose}</button>
        <button type="button" onClick={() => setCVal(1.0)}>{t.standard}</button>
        <button type="button" onClick={() => setCVal(20)}>{t.strict}</button>
      </div>
      <DemoSlider label={t.penalty} valueText={cVal.toFixed(1)} min={0.1} max={25} step={0.1} value={cVal} onChange={setCVal} />
      <DemoMetrics items={[
        { label: t.width, value: margin.toFixed(2), accent: true },
        { label: t.tendency, value: tendency },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const TREES_JA = {
  title: '決定木のノード内のクラス比率を変えて、ジニ不純度とエントロピーを見る',
  half: '半々（最も不純）', mostly: '8:2（やや純粋）', pure: '100%（完全に純粋）',
  share: 'クラス A の割合 p', gini: 'ジニ不純度 1−p²−(1−p)²', entropy: 'エントロピー H(p)',
  hint: '決定木は分割後にこの不純度が最も大きく下がる特徴量としきい値を選びます。100% 単一クラスになると不純度は 0 です。',
};

const TREES: Record<Lang, typeof TREES_JA> = {
  ja: TREES_JA,
  en: {
    title: 'Change the class proportions in a decision tree node and watch the Gini impurity and the entropy',
    half: 'Half and half (most impure)', mostly: '8:2 (fairly pure)', pure: '100% (perfectly pure)',
    share: 'Proportion of class A, p', gini: 'Gini impurity 1−p²−(1−p)²', entropy: 'Entropy H(p)',
    hint: 'A decision tree picks the feature and threshold that lower this impurity the most after the split. When a node is 100% one class, the impurity is 0.',
  },
  zh: {
    title: '改变决策树节点内的类别比例，观察基尼不纯度和熵',
    half: '各占一半（最不纯）', mostly: '8:2（比较纯）', pure: '100%（完全纯）',
    share: '类别 A 的比例 p', gini: '基尼不纯度 1−p²−(1−p)²', entropy: '熵 H(p)',
    hint: '决策树会选择分割后使这个不纯度下降最多的特征和阈值。节点 100% 为单一类别时，不纯度为 0。',
  },
};

function TreesEnsemblesDemo() {
  const t = TREES[useLang()];
  const [p, setP] = useState(0.5);
  const q = 1 - p;
  const gini = 2 * p * q;
  const entropy = -(p > 0 ? p * Math.log2(p) : 0) - (q > 0 ? q * Math.log2(q) : 0);

  return (
    <DemoCard title={t.title}>
      <div className={styles.presets}>
        <button type="button" onClick={() => setP(0.5)}>{t.half}</button>
        <button type="button" onClick={() => setP(0.8)}>{t.mostly}</button>
        <button type="button" onClick={() => setP(1.0)}>{t.pure}</button>
      </div>
      <DemoSlider label={t.share} valueText={`${Math.round(p * 100)}%`} min={0} max={100} value={Math.round(p * 100)} onChange={v => setP(v / 100)} />
      <DemoMetrics items={[
        { label: t.gini, value: gini.toFixed(3), accent: gini === 0 },
        { label: t.entropy, value: entropy.toFixed(3) },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

type Color = 'red' | 'blue';

const KNN_JA = {
  title: '近傍数 k を変えると、多数決の予測結果はどう変わる？',
  color: { red: '赤', blue: '青' } as Record<Color, string>,
  tally: (k: number) => `近い順 ${k} 件の内訳`,
  votes: (red: number, blue: number) => `赤 ${red} 票 / 青 ${blue} 票`,
  vote: '多数決の予測',
  pred: (color: string) => `${color} クラス`,
  hint: 'k が小さいと、いちばん近い数点の色だけで予測が決まります。k = 5 にすると、より広い範囲の多数派（青）で予測します。',
};

const KNN: Record<Lang, typeof KNN_JA> = {
  ja: KNN_JA,
  en: {
    title: 'How does the majority-vote prediction change when you change the number of neighbors k?',
    color: { red: 'red', blue: 'blue' },
    tally: (k: number) => `The ${k} closest, by color`,
    votes: (red: number, blue: number) => `red ${red} votes / blue ${blue} votes`,
    vote: 'Majority-vote prediction',
    pred: (color: string) => `class ${color}`,
    hint: 'When k is small, the prediction is decided by the colors of just the few closest points. At k = 5, it predicts with the majority (blue) of a wider area.',
  },
  zh: {
    title: '改变近邻数 k，多数表决的预测结果会怎样变化？',
    color: { red: '红', blue: '蓝' },
    tally: (k: number) => `最近的 ${k} 个的构成`,
    votes: (red: number, blue: number) => `红 ${red} 票 / 蓝 ${blue} 票`,
    vote: '多数表决的预测',
    pred: (color: string) => `${color}类`,
    hint: 'k 较小时，预测只由最近几个点的颜色决定。k = 5 时，则按更大范围内的多数（蓝）来预测。',
  },
};

function KnnDemo() {
  const t = KNN[useLang()];
  const [k, setK] = useState(3);
  // 7 nearest neighbors sorted by distance: 1st & 2nd are red, 3rd-7th are mostly blue
  const neighbors: Color[] = ['red', 'red', 'blue', 'blue', 'blue', 'red', 'blue'];
  const picked = neighbors.slice(0, k);
  const red = picked.filter(c => c === 'red').length;
  const blue = k - red;
  const pred: Color = red > blue ? 'red' : 'blue';

  return (
    <DemoCard title={t.title}>
      <div className={styles.presets}>
        {[1, 3, 5, 7].map(val => (
          <button key={val} type="button" aria-pressed={k === val} onClick={() => setK(val)}>k = {val}</button>
        ))}
      </div>
      <DemoMetrics items={[
        { label: t.tally(k), value: t.votes(red, blue) },
        { label: t.vote, value: t.pred(t.color[pred]), accent: true },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const CLUSTERING_JA = {
  title: 'k-means のクラスタ数 K とクラスタ内誤差平方和（エルボー法）を見る',
  k: 'クラスタ数 K', wcss: 'クラスタ内誤差平方和 WCSS（低いほど密）',
  hint: 'K = 1→2→3 で誤差が急激に下がり、K = 3 以降は下がり幅が急に緩やかになります。この「肘（エルボー）」のように折れ曲がる K = 3 が適切なクラスタ数の目安です。',
};

const CLUSTERING: Record<Lang, typeof CLUSTERING_JA> = {
  ja: CLUSTERING_JA,
  en: {
    title: 'Look at the number of k-means clusters K and the within-cluster sum of squared errors (the elbow method)',
    k: 'Number of clusters K', wcss: 'Within-cluster sum of squared errors WCSS (lower is tighter)',
    hint: 'The error drops sharply for K = 1→2→3, and from K = 3 on, the decrease suddenly slows down. K = 3, where the curve bends like an "elbow," is a guide to the right number of clusters.',
  },
  zh: {
    title: '观察 k-means 的簇数 K 与簇内误差平方和（肘部法）',
    k: '簇数 K', wcss: '簇内误差平方和 WCSS（越低越紧凑）',
    hint: 'K = 1→2→3 时误差急剧下降，K = 3 以后下降幅度突然变缓。像“肘部”一样弯折的 K = 3 就是合适簇数的参考。',
  },
};

function ClusteringDemo() {
  const t = CLUSTERING[useLang()];
  const [k, setK] = useState(3);
  // Typical elbow curve WCSS where true clusters = 3
  const wcssTable = [0, 420, 195, 62, 51, 44, 39, 36];
  const wcss = wcssTable[k];

  return (
    <DemoCard title={t.title}>
      <DemoSlider label={t.k} valueText={`K = ${k}`} min={1} max={7} value={k} onChange={setK} />
      <DemoBar label={t.wcss} pct={(wcss / 420) * 100} detail={`${wcss}`} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const DIM_REDUCTION_JA = {
  title: 'PCA で残す主成分の数を選ぶと、元の情報（累積寄与率）は何%残る？',
  keep: '残す主成分の数（元は 4 次元）', dims: (d: number) => `${d} 次元に圧縮`,
  cum: '累積寄与率（残せた分散の割合）', detail: (cum: number, parts: string) => `${cum}%（内訳: ${parts}%）`,
  hint: '4 次元データを半分の 2 次元に圧縮しても、第 1・第 2 主成分だけで全体の 87% の情報（分散）を保持できます。',
};

const DIM_REDUCTION: Record<Lang, typeof DIM_REDUCTION_JA> = {
  ja: DIM_REDUCTION_JA,
  en: {
    title: 'Choose how many principal components PCA keeps: what % of the original information (cumulative explained variance ratio) remains?',
    keep: 'Principal components kept (originally 4 dimensions)', dims: (d: number) => `compressed to ${d} dim.`,
    cum: 'Cumulative explained variance ratio (share of the variance kept)', detail: (cum: number, parts: string) => `${cum}% (breakdown: ${parts}%)`,
    hint: 'Even if you compress 4-dimensional data to half, 2 dimensions, the 1st and 2nd principal components alone keep 87% of the information (variance).',
  },
  zh: {
    title: '选择 PCA 保留的主成分个数，原来的信息（累积贡献率）还剩百分之几？',
    keep: '保留的主成分个数（原为 4 维）', dims: (d: number) => `压缩到 ${d} 维`,
    cum: '累积贡献率（保留下来的方差比例）', detail: (cum: number, parts: string) => `${cum}%（构成：${parts}%）`,
    hint: '即使把 4 维数据压缩到一半的 2 维，仅第 1、第 2 主成分就能保留全部 87% 的信息（方差）。',
  },
};

function DimReductionDemo() {
  const t = DIM_REDUCTION[useLang()];
  const [dims, setDims] = useState(2);
  // Variance ratios of 4 principal components summing to 100%
  const ratios = [58, 29, 9, 4];
  const cum = ratios.slice(0, dims).reduce((a, b) => a + b, 0);

  return (
    <DemoCard title={t.title}>
      <DemoSlider label={t.keep} valueText={t.dims(dims)} min={1} max={4} value={dims} onChange={setDims} />
      <DemoBar label={t.cum} pct={cum} detail={t.detail(cum, ratios.slice(0, dims).join('% + '))} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const RECOMMENDATION_JA = {
  title: '協調フィルタリング：ユーザー A（アクション 5・恋愛 1）との好みが近いほど類似度が上がる',
  action: 'ユーザー B のアクション評価', romance: 'ユーザー B の恋愛評価',
  sim: 'ユーザー A と B のコサイン類似度',
  hint: '好みが似ているユーザー（類似度が高い人）が高評価している未視聴アイテムを優先的に推薦するのがユーザーベース協調フィルタリングです。',
};

const RECOMMENDATION: Record<Lang, typeof RECOMMENDATION_JA> = {
  ja: RECOMMENDATION_JA,
  en: {
    title: 'Collaborative filtering: the closer the taste to user A (action 5, romance 1), the higher the similarity',
    action: "User B's action rating", romance: "User B's romance rating",
    sim: 'Cosine similarity of users A and B',
    hint: 'User-based collaborative filtering recommends first the unwatched items rated highly by users with similar taste (people with high similarity).',
  },
  zh: {
    title: '协同过滤：与用户 A（动作片 5、爱情片 1）的喜好越接近，相似度越高',
    action: '用户 B 对动作片的评分', romance: '用户 B 对爱情片的评分',
    sim: '用户 A 与 B 的余弦相似度',
    hint: '优先推荐喜好相似的用户（相似度高的人）给出高评价、而自己尚未观看的物品，这就是基于用户的协同过滤。',
  },
};

function RecommendationDemo() {
  const t = RECOMMENDATION[useLang()];
  const [bAction, setBAction] = useState(5);
  const [bRomance, setBRomance] = useState(1);
  // User A likes Action (5) and dislikes Romance (1)
  const a = [5, 1];
  const b = [bAction, bRomance];
  const dot = a[0] * b[0] + a[1] * b[1];
  const sim = dot / (Math.hypot(a[0], a[1]) * Math.hypot(b[0], b[1]));

  return (
    <DemoCard title={t.title}>
      <div className={styles.grid}>
        <DemoSlider label={t.action} valueText={`★${bAction}`} min={1} max={5} value={bAction} onChange={setBAction} />
        <DemoSlider label={t.romance} valueText={`★${bRomance}`} min={1} max={5} value={bRomance} onChange={setBRomance} />
      </div>
      <DemoBar label={t.sim} pct={sim * 100} detail={sim.toFixed(3)} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const RL_JA = {
  title: '割引率 γ を動かして、「目の前の +1」と「4 手先の +10」の価値を比べる',
  myopic: '近視眼的 (γ=0.2)', standard: '標準 (γ=0.9)', longTerm: '長期重視 (γ=0.99)',
  gamma: '割引率 γ', future: '4 手先の +10 の現在価値', ret: '累積割引報酬 G₀',
  hint: 'γ が小さいと将来の大報酬がほぼ無視されて目先の報酬だけを追うようになり、γ を 1 に近づけるほど長期的なゴールを見据えた行動を学習します。',
};

const RL: Record<Lang, typeof RL_JA> = {
  ja: RL_JA,
  en: {
    title: 'Move the discount rate γ and compare the value of "+1 right away" with "+10 in 4 moves"',
    myopic: 'Short-sighted (γ=0.2)', standard: 'Standard (γ=0.9)', longTerm: 'Long-term (γ=0.99)',
    gamma: 'Discount rate γ', future: 'Present value of the +10 in 4 moves', ret: 'Discounted return G₀',
    hint: 'When γ is small, the big future reward is almost ignored and only the immediate reward is chased; the closer γ gets to 1, the more it learns actions that keep the long-term goal in view.',
  },
  zh: {
    title: '调整折扣率 γ，比较“马上得到的 +1”和“4 步之后的 +10”的价值',
    myopic: '短视 (γ=0.2)', standard: '标准 (γ=0.9)', longTerm: '重视长期 (γ=0.99)',
    gamma: '折扣率 γ', future: '4 步之后的 +10 的现值', ret: '累积折扣回报 G₀',
    hint: 'γ 较小时，未来的大奖励几乎被忽略，只会追逐眼前的奖励；γ 越接近 1，越能学到着眼于长期目标的行动。',
  },
};

function RlDemo() {
  const t = RL[useLang()];
  const [gamma, setGamma] = useState(0.9);
  // Rewards: +1 immediately, +10 at step 4
  const rewards = [1, 0, 0, 0, 10];
  const discountedReturn = rewards.reduce((acc, r, step) => acc + r * Math.pow(gamma, step), 0);
  const futureVal = 10 * Math.pow(gamma, 4);

  return (
    <DemoCard title={t.title}>
      <div className={styles.presets}>
        <button type="button" onClick={() => setGamma(0.2)}>{t.myopic}</button>
        <button type="button" onClick={() => setGamma(0.9)}>{t.standard}</button>
        <button type="button" onClick={() => setGamma(0.99)}>{t.longTerm}</button>
      </div>
      <DemoSlider label={t.gamma} valueText={gamma.toFixed(2)} min={0} max={0.99} step={0.01} value={gamma} onChange={setGamma} />
      <DemoMetrics items={[
        { label: t.future, value: futureVal.toFixed(2), accent: futureVal > 1 },
        { label: t.ret, value: discountedReturn.toFixed(2) },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

export function renderMlDemo(key: string) {
  switch (key) {
    case 'ml/learning-types': return <LearningTypesDemo />;
    case 'ml/linear-regression': return <LinearRegressionDemo />;
    case 'ml/logistic-regression': return <LogisticRegressionDemo />;
    case 'ml/svm': return <SvmDemo />;
    case 'ml/trees-ensembles': return <TreesEnsemblesDemo />;
    case 'ml/knn': return <KnnDemo />;
    case 'ml/clustering': return <ClusteringDemo />;
    case 'ml/dimensionality-reduction': return <DimReductionDemo />;
    case 'ml/recommendation': return <RecommendationDemo />;
    case 'ml/reinforcement-learning': return <RlDemo />;
    default: return null;
  }
}
