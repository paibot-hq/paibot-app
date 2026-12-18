import { useState } from 'react';
import { useLang, type Lang } from '../lesson-demos/lang';
import { DemoCard, DemoMetrics, DemoSlider, demoStyles as styles } from './shared';

const ENTROPY_JA = {
  title: 'コインの表が出る確率 p を変えると、エントロピー（迷い度）はどう変わる？',
  even: '半々 (50%)',
  biased: '偏りあり (80%)',
  certain: 'ほぼ確実 (99%)',
  heads: '表の確率 p',
  headsText: (heads: number, tails: number) => `${heads}%（裏 ${tails}%）`,
  entropy: 'エントロピー H(X)',
  surprise: '表が出たときの驚き −log₂p',
  hint: '50%・50% で最も予測しにくいときに最大（1.000 bit）になり、どちらかに偏るほど 0 に近づきます。',
};
const ENTROPY: Record<Lang, typeof ENTROPY_JA> = {
  ja: ENTROPY_JA,
  en: {
    title: 'How does the entropy (uncertainty) change as you change the probability p that a coin lands heads?',
    even: 'Even (50%)',
    biased: 'Biased (80%)',
    certain: 'Almost certain (99%)',
    heads: 'Probability of heads p',
    headsText: (heads, tails) => `${heads}% (tails ${tails}%)`,
    entropy: 'Entropy H(X)',
    surprise: 'Surprise at heads −log₂p',
    hint: 'It is largest (1.000 bit) at 50% / 50%, when the outcome is hardest to predict, and gets closer to 0 the more the coin leans one way.',
  },
  zh: {
    title: '改变硬币正面朝上的概率 p，熵（不确定程度）会如何变化？',
    even: '各半 (50%)',
    biased: '有偏 (80%)',
    certain: '几乎确定 (99%)',
    heads: '正面的概率 p',
    headsText: (heads, tails) => `${heads}%（反面 ${tails}%）`,
    entropy: '熵 H(X)',
    surprise: '出现正面时的惊讶 −log₂p',
    hint: '在 50%、50% 最难预测时取最大值（1.000 bit），越偏向某一边就越接近 0。',
  },
};

function EntropyDemo() {
  const t = ENTROPY[useLang()];
  const [p, setP] = useState(0.5);
  const q = 1 - p;
  const h = -(p > 0 ? p * Math.log2(p) : 0) - (q > 0 ? q * Math.log2(q) : 0);
  const infoHead = p > 0 ? -Math.log2(p) : 0;
  return (
    <DemoCard title={t.title}>
      <div className={styles.presets}>
        <button type="button" onClick={() => setP(0.5)}>{t.even}</button>
        <button type="button" onClick={() => setP(0.8)}>{t.biased}</button>
        <button type="button" onClick={() => setP(0.99)}>{t.certain}</button>
      </div>
      <DemoSlider label={t.heads} valueText={t.headsText(Math.round(p * 100), Math.round(q * 100))} min={1} max={99} value={Math.round(p * 100)} onChange={v => setP(v / 100)} />
      <DemoMetrics items={[
        { label: t.entropy, value: `${h.toFixed(3)} bit`, accent: true },
        { label: t.surprise, value: `${infoHead.toFixed(2)} bit` },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const CROSS_ENTROPY_JA = {
  good: 'ほぼ当たり！罰（損失）はとても小さいです。',
  mid: '迷っています。中くらいの罰がかかります。',
  bad: '自信満々に大外し！罰（−ln q）が一気に跳ね上がります。',
  title: '正解が「猫」のとき、AI の予測確率で罰（損失）はどう変わる？',
  nearly: 'ほぼ当たり (90%)',
  half: '半信半疑 (50%)',
  mostlyWrong: 'ほぼ外れ (10%)',
  wayOff: '自信満々に大外し (1%)',
  prob: 'AI の予測「猫」の確率 q',
  probText: (cat: number, dog: number) => `${cat}%（犬 ${dog}%）`,
  loss: '交差エントロピー損失 −ln(q)',
  graph: 'y = -ln(q) のグラフ',
  axis: '正解への予測確率 q (0 → 1)',
};
const CROSS_ENTROPY: Record<Lang, typeof CROSS_ENTROPY_JA> = {
  ja: CROSS_ENTROPY_JA,
  en: {
    good: 'Nearly right! The penalty (loss) is very small.',
    mid: 'It’s unsure. A medium penalty applies.',
    bad: 'Confidently way off! The penalty (−ln q) shoots up.',
    title: 'When the correct answer is “cat,” how does the penalty (loss) change with the AI’s predicted probability?',
    nearly: 'Nearly right (90%)',
    half: 'Half sure (50%)',
    mostlyWrong: 'Mostly wrong (10%)',
    wayOff: 'Confidently way off (1%)',
    prob: 'AI’s predicted probability of “cat” q',
    probText: (cat, dog) => `${cat}% (dog ${dog}%)`,
    loss: 'Cross-entropy loss −ln(q)',
    graph: 'Graph of y = -ln(q)',
    axis: 'Probability q for the correct answer (0 → 1)',
  },
  zh: {
    good: '基本猜对！惩罚（损失）非常小。',
    mid: '犹豫不决，会受到中等程度的惩罚。',
    bad: '信心满满却大错特错！惩罚（−ln q）一下子飙升。',
    title: '正确答案是“猫”时，惩罚（损失）如何随 AI 的预测概率变化？',
    nearly: '基本猜对 (90%)',
    half: '半信半疑 (50%)',
    mostlyWrong: '基本猜错 (10%)',
    wayOff: '信心满满却大错 (1%)',
    prob: 'AI 预测为“猫”的概率 q',
    probText: (cat, dog) => `${cat}%（狗 ${dog}%）`,
    loss: '交叉熵损失 −ln(q)',
    graph: 'y = -ln(q) 的图像',
    axis: '对正确答案的预测概率 q (0 → 1)',
  },
};

function CrossEntropyDemo() {
  const t = CROSS_ENTROPY[useLang()];
  const [pCat, setPCat] = useState(0.9);
  const loss = -Math.log(pCat);
  const pOther = Math.max(0, 1 - pCat);
  const severity = loss < 0.3 ? 'good' : loss < 1.2 ? 'mid' : 'bad';
  const verdict =
    pCat >= 0.8 ? t.good
      : pCat >= 0.4 ? t.mid
        : t.bad;

  const W = 300;
  const H = 140;
  const padL = 32;
  const padR = 12;
  const padT = 12;
  const padB = 24;
  const maxLoss = 5.0;
  const toX = (q: number) => padL + q * (W - padL - padR);
  const toY = (l: number) => padT + (1 - Math.min(l, maxLoss) / maxLoss) * (H - padT - padB);
  const points = Array.from({ length: 100 }, (_, i) => {
    const q = (i + 1) / 100;
    return `${toX(q).toFixed(1)},${toY(-Math.log(q)).toFixed(1)}`;
  });

  return (
    <DemoCard title={t.title}>
      <div className={styles.presets}>
        <button type="button" onClick={() => setPCat(0.9)}>{t.nearly}</button>
        <button type="button" onClick={() => setPCat(0.5)}>{t.half}</button>
        <button type="button" onClick={() => setPCat(0.1)}>{t.mostlyWrong}</button>
        <button type="button" onClick={() => setPCat(0.01)}>{t.wayOff}</button>
      </div>
      <div className={styles.grid}>
        <div className={styles.controls}>
          <DemoSlider label={t.prob} valueText={t.probText(Math.round(pCat * 100), Math.round(pOther * 100))} min={1} max={99} value={Math.round(pCat * 100)} onChange={v => setPCat(v / 100)} />
          <div className={styles.metricRow} data-tone={severity}>
            <div>
              <span className={styles.metricLabel}>{t.loss}</span>
              <strong className={styles.metricValue}>{loss.toFixed(2)}</strong>
            </div>
            <p className={styles.verdict}>{verdict}</p>
          </div>
        </div>
        <svg className={styles.chart} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.graph}>
          <line x1={padL} y1={toY(0)} x2={W - padR} y2={toY(0)} className={styles.axis} />
          <line x1={padL} y1={padT} x2={padL} y2={toY(0)} className={styles.axis} />
          <text x={padL - 6} y={toY(0) + 4} textAnchor="end" className={styles.tick}>0</text>
          <text x={padL - 6} y={toY(4) + 4} textAnchor="end" className={styles.tick}>4</text>
          <text x={toX(0.5)} y={H - 4} textAnchor="middle" className={styles.tick}>{t.axis}</text>
          <polyline fill="none" points={points.join(' ')} className={styles.curve} />
          <line x1={toX(pCat)} y1={toY(0)} x2={toX(pCat)} y2={toY(loss)} className={styles.guide} />
          <circle cx={toX(pCat)} cy={toY(loss)} r={5.5} className={styles.dot} data-tone={severity} />
        </svg>
      </div>
    </DemoCard>
  );
}

const MUTUAL_INFO_JA = {
  title: '天気 X と傘 Y の一致率を変えると、相互情報量 I(X; Y) はどう変わる？',
  independent: '無関係・独立 (50%)',
  strong: '強い関係 (85%)',
  almost: 'ほぼ完全一致 (99%)',
  agree: 'X と Y が一致する割合',
  before: '元の迷い H(X)',
  mi: '相互情報量 I(X; Y)',
  remaining: '残る迷い H(X|Y)',
  hint: '独立（50%）なら Y を知っても何も分からず I(X;Y)=0。一致率が上がるほど H(X|Y) が減り I(X;Y) が 1 bit に近づきます。',
};
const MUTUAL_INFO: Record<Lang, typeof MUTUAL_INFO_JA> = {
  ja: MUTUAL_INFO_JA,
  en: {
    title: 'How does the mutual information I(X; Y) change as you change how often the weather X and the umbrella Y match?',
    independent: 'Unrelated, independent (50%)',
    strong: 'Strongly related (85%)',
    almost: 'Almost always match (99%)',
    agree: 'Matching rate of X and Y',
    before: 'Original uncertainty H(X)',
    mi: 'Mutual information I(X; Y)',
    remaining: 'Remaining uncertainty H(X|Y)',
    hint: 'If they are independent (50%), knowing Y tells you nothing, and I(X;Y)=0. The higher the matching rate, the more H(X|Y) drops and the closer I(X;Y) gets to 1 bit.',
  },
  zh: {
    title: '改变天气 X 与带伞 Y 的一致率，互信息 I(X; Y) 会如何变化？',
    independent: '无关、独立 (50%)',
    strong: '强相关 (85%)',
    almost: '几乎完全一致 (99%)',
    agree: 'X 与 Y 一致的比例',
    before: '原来的不确定性 H(X)',
    mi: '互信息 I(X; Y)',
    remaining: '剩下的不确定性 H(X|Y)',
    hint: '独立（50%）时，知道 Y 也得不到任何信息，I(X;Y)=0。一致率越高，H(X|Y) 越小，I(X;Y) 越接近 1 bit。',
  },
};

function MutualInfoDemo() {
  const t = MUTUAL_INFO[useLang()];
  const [agree, setAgree] = useState(0.5);
  // Symmetric 2x2 joint table with marginals 0.5, 0.5: P(0,0)=P(1,1)=agree/2, P(0,1)=P(1,0)=(1-agree)/2
  const pSame = agree / 2;
  const pDiff = (1 - agree) / 2;
  const term = (p: number) => (p > 0 ? p * Math.log2(p / 0.25) : 0);
  const mi = 2 * term(pSame) + 2 * term(pDiff);
  return (
    <DemoCard title={t.title}>
      <div className={styles.presets}>
        <button type="button" onClick={() => setAgree(0.5)}>{t.independent}</button>
        <button type="button" onClick={() => setAgree(0.85)}>{t.strong}</button>
        <button type="button" onClick={() => setAgree(0.99)}>{t.almost}</button>
      </div>
      <DemoSlider label={t.agree} valueText={`${Math.round(agree * 100)}%`} min={50} max={99} value={Math.round(agree * 100)} onChange={v => setAgree(v / 100)} />
      <DemoMetrics items={[
        { label: t.before, value: '1.000 bit' },
        { label: t.mi, value: `${mi.toFixed(3)} bit`, accent: true },
        { label: t.remaining, value: `${Math.max(0, 1 - mi).toFixed(3)} bit` },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const MATRICES_JA = {
  title: '2つのベクトル a, b を動かして内積・ノルム・アダマール積を比べる',
  dot: '内積 a · b',
  hadamard: 'アダマール積 a ⊙ b',
  norms: 'a の L1 / L2 ノルム',
};
const MATRICES: Record<Lang, typeof MATRICES_JA> = {
  ja: MATRICES_JA,
  en: {
    title: 'Move the 2 vectors a, b and compare the inner product, the norms and the Hadamard product',
    dot: 'Inner product a · b',
    hadamard: 'Hadamard product a ⊙ b',
    norms: 'L1 / L2 norm of a',
  },
  zh: {
    title: '调整 2 个向量 a、b，比较内积、范数和阿达马积',
    dot: '内积 a · b',
    hadamard: '阿达马积 a ⊙ b',
    norms: 'a 的 L1 / L2 范数',
  },
};

function MatricesDemo() {
  const t = MATRICES[useLang()];
  const [a1, setA1] = useState(2);
  const [a2, setA2] = useState(1);
  const [b1, setB1] = useState(3);
  const [b2, setB2] = useState(-1);
  const dot = a1 * b1 + a2 * b2;
  const l1 = Math.abs(a1) + Math.abs(a2);
  const l2 = Math.hypot(a1, a2);
  return (
    <DemoCard title={t.title}>
      <div className={styles.grid}>
        <div className={styles.controls}>
          <DemoSlider label="a₁" valueText={`${a1}`} min={-5} max={5} value={a1} onChange={setA1} />
          <DemoSlider label="a₂" valueText={`${a2}`} min={-5} max={5} value={a2} onChange={setA2} />
        </div>
        <div className={styles.controls}>
          <DemoSlider label="b₁" valueText={`${b1}`} min={-5} max={5} value={b1} onChange={setB1} />
          <DemoSlider label="b₂" valueText={`${b2}`} min={-5} max={5} value={b2} onChange={setB2} />
        </div>
      </div>
      <DemoMetrics items={[
        { label: t.dot, value: `${dot}`, accent: true },
        { label: t.hadamard, value: `(${a1 * b1}, ${a2 * b2})` },
        { label: t.norms, value: `${l1} / ${l2.toFixed(2)}` },
      ]} />
    </DemoCard>
  );
}

const EIGEN_JA = {
  title: '共分散行列の相関（非対角成分）を変えると、固有値と PCA 寄与率はどう変わる？',
  diag: '対角成分（各軸の分散）',
  off: '非対角成分（共分散）',
  l1: '最大固有値 λ₁',
  l2: '最小固有値 λ₂',
  ratio: '第1主成分 寄与率',
  hint: '共分散が大きいほどデータが1方向に伸び、第1主成分だけで説明できる割合（寄与率）が一気に高まります。',
};
const EIGEN: Record<Lang, typeof EIGEN_JA> = {
  ja: EIGEN_JA,
  en: {
    title: 'How do the eigenvalues and the PCA explained variance ratio change as you change the correlation (the off-diagonal entries) of the covariance matrix?',
    diag: 'Diagonal entries (variance of each axis)',
    off: 'Off-diagonal entries (covariance)',
    l1: 'Largest eigenvalue λ₁',
    l2: 'Smallest eigenvalue λ₂',
    ratio: 'Explained variance ratio of the 1st principal component',
    hint: 'The larger the covariance, the more the data stretches in 1 direction, and the share the first principal component alone can explain (the explained variance ratio) rises sharply.',
  },
  zh: {
    title: '改变协方差矩阵的相关性（非对角元素），特征值和 PCA 贡献率会如何变化？',
    diag: '对角元素（各轴的方差）',
    off: '非对角元素（协方差）',
    l1: '最大特征值 λ₁',
    l2: '最小特征值 λ₂',
    ratio: '第一主成分 贡献率',
    hint: '协方差越大，数据越沿 1 个方向伸展，只用第一主成分就能解释的比例（贡献率）会一下子升高。',
  },
};

function EigenDemo() {
  const t = EIGEN[useLang()];
  const [diag, setDiag] = useState(5);
  const [off, setOff] = useState(3);
  // Symmetric [[diag, off], [off, diag]]: eigenvalues are diag + |off| and diag - |off|
  const l1 = diag + Math.abs(off);
  const l2 = diag - Math.abs(off);
  const ratio = l1 + l2 > 0 ? (l1 / (l1 + l2)) * 100 : 50;
  return (
    <DemoCard title={t.title}>
      <DemoSlider label={t.diag} valueText={`${diag}`} min={2} max={10} value={diag} onChange={setDiag} />
      <DemoSlider label={t.off} valueText={`${off}`} min={0} max={diag - 1} value={Math.min(off, diag - 1)} onChange={setOff} />
      <DemoMetrics items={[
        { label: t.l1, value: `${l1}`, accent: true },
        { label: t.l2, value: `${l2}` },
        { label: t.ratio, value: `${ratio.toFixed(1)}%` },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const GRADIENTS_JA = {
  title: '2変数関数 L(w₁, w₂) = (w₁−3)² + 2(w₂+1)² の勾配と 1 歩更新',
  w1: 'w₁（正解は 3）',
  w2: 'w₂（正解は −1）',
  lr: '学習率 η',
  loss: '現在の損失 L',
  grad: '勾配 ∇L = (∂L/∂w₁, ∂L/∂w₂)',
  step: '1歩更新後 w − η∇L',
};
const GRADIENTS: Record<Lang, typeof GRADIENTS_JA> = {
  ja: GRADIENTS_JA,
  en: {
    title: 'The gradient of the 2-variable function L(w₁, w₂) = (w₁−3)² + 2(w₂+1)² and a 1-step update',
    w1: 'w₁ (correct: 3)',
    w2: 'w₂ (correct: −1)',
    lr: 'Learning rate η',
    loss: 'Current loss L',
    grad: 'Gradient ∇L = (∂L/∂w₁, ∂L/∂w₂)',
    step: 'After 1 step w − η∇L',
  },
  zh: {
    title: '二元函数 L(w₁, w₂) = (w₁−3)² + 2(w₂+1)² 的梯度与更新 1 步',
    w1: 'w₁（正确值为 3）',
    w2: 'w₂（正确值为 −1）',
    lr: '学习率 η',
    loss: '当前损失 L',
    grad: '梯度 ∇L = (∂L/∂w₁, ∂L/∂w₂)',
    step: '更新 1 步后 w − η∇L',
  },
};

function GradientsDemo() {
  const t = GRADIENTS[useLang()];
  const [w1, setW1] = useState(5);
  const [w2, setW2] = useState(0);
  const [lr, setLr] = useState(0.2);
  const loss = (w1 - 3) ** 2 + 2 * (w2 + 1) ** 2;
  const g1 = 2 * (w1 - 3);
  const g2 = 4 * (w2 + 1);
  return (
    <DemoCard title={t.title}>
      <div className={styles.grid}>
        <DemoSlider label={t.w1} valueText={w1.toFixed(1)} min={-2} max={8} step={0.5} value={w1} onChange={setW1} />
        <DemoSlider label={t.w2} valueText={w2.toFixed(1)} min={-5} max={4} step={0.5} value={w2} onChange={setW2} />
      </div>
      <DemoSlider label={t.lr} valueText={lr.toFixed(2)} min={0.05} max={0.6} step={0.05} value={lr} onChange={setLr} />
      <DemoMetrics items={[
        { label: t.loss, value: loss.toFixed(2) },
        { label: t.grad, value: `(${g1.toFixed(1)}, ${g2.toFixed(1)})`, accent: true },
        { label: t.step, value: `(${(w1 - lr * g1).toFixed(2)}, ${(w2 - lr * g2).toFixed(2)})` },
      ]} />
    </DemoCard>
  );
}

const DISTANCES_JA = {
  title: 'ベクトルの「角度」と「長さ」を変えると、距離とコサイン類似度はどう違う？',
  angle: 'なす角 θ',
  scale: '長さの倍率',
  scaleText: (x: string) => `${x}倍`,
  cosine: 'コサイン類似度',
  euclid: 'ユークリッド距離 (L2)',
  manhattan: 'マンハッタン距離 (L1)',
  hint: '「長さの倍率」を動かしてもコサイン類似度は一切変わりません（向きだけで決まるため）。',
};
const DISTANCES: Record<Lang, typeof DISTANCES_JA> = {
  ja: DISTANCES_JA,
  en: {
    title: 'Change a vector’s “angle” and “length”: how do distance and cosine similarity differ?',
    angle: 'Angle θ',
    scale: 'Length multiplier',
    scaleText: x => `${x}×`,
    cosine: 'Cosine similarity',
    euclid: 'Euclidean distance (L2)',
    manhattan: 'Manhattan distance (L1)',
    hint: 'Moving the “Length multiplier” doesn’t change the cosine similarity at all (it depends only on the direction).',
  },
  zh: {
    title: '改变向量的“角度”和“长度”，距离和余弦相似度有何不同？',
    angle: '夹角 θ',
    scale: '长度倍率',
    scaleText: x => `${x} 倍`,
    cosine: '余弦相似度',
    euclid: '欧氏距离 (L2)',
    manhattan: '曼哈顿距离 (L1)',
    hint: '即使调整“长度倍率”，余弦相似度也完全不变（因为它只由方向决定）。',
  },
};

function DistancesDemo() {
  const t = DISTANCES[useLang()];
  const [scale, setScale] = useState(1);
  const [angleDeg, setAngleDeg] = useState(30);
  const rad = (angleDeg * Math.PI) / 180;
  const u = [3, 0];
  const v = [3 * scale * Math.cos(rad), 3 * scale * Math.sin(rad)];
  const l2 = Math.hypot(u[0] - v[0], u[1] - v[1]);
  const l1 = Math.abs(u[0] - v[0]) + Math.abs(u[1] - v[1]);
  const cos = Math.cos(rad);
  return (
    <DemoCard title={t.title}>
      <div className={styles.grid}>
        <DemoSlider label={t.angle} valueText={`${angleDeg}°`} min={0} max={180} step={5} value={angleDeg} onChange={setAngleDeg} />
        <DemoSlider label={t.scale} valueText={t.scaleText(scale.toFixed(1))} min={0.5} max={3} step={0.1} value={scale} onChange={setScale} />
      </div>
      <DemoMetrics items={[
        { label: t.cosine, value: cos.toFixed(2), accent: true },
        { label: t.euclid, value: l2.toFixed(2) },
        { label: t.manhattan, value: l1.toFixed(2) },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

export function renderInfoLinalgDemo(key: string) {
  switch (key) {
    case 'info/entropy': return <EntropyDemo />;
    case 'info/cross-entropy': return <CrossEntropyDemo />;
    case 'info/mutual-information': return <MutualInfoDemo />;
    case 'linalg/matrices': return <MatricesDemo />;
    case 'linalg/eigen': return <EigenDemo />;
    case 'linalg/gradients': return <GradientsDemo />;
    case 'linalg/distances': return <DistancesDemo />;
    default: return null;
  }
}
