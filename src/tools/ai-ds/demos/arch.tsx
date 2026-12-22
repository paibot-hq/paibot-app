import { useState } from 'react';
import { useLang, type Lang } from '../lesson-demos/lang';
import { DemoBar, DemoCard, DemoMetrics, DemoSlider, demoStyles as styles } from './shared';

const CONVOLUTION_JA = {
  title: '畳み込みの出力サイズとパラメータ数をリアルタイム計算',
  input: '入力サイズ H',
  kernel: 'カーネル K',
  padding: 'パディング p',
  stride: 'ストライド s',
  cin: '入力チャネル C_in',
  cout: '出力チャネル C_out',
  out: '出力サイズ H_out',
  params: 'パラメータ総数（バイアス込）',
};
const CONVOLUTION: Record<Lang, typeof CONVOLUTION_JA> = {
  ja: CONVOLUTION_JA,
  en: {
    title: 'Compute a convolution’s output size and parameter count as you go',
    input: 'Input size H',
    kernel: 'Kernel K',
    padding: 'Padding p',
    stride: 'Stride s',
    cin: 'Input channels C_in',
    cout: 'Output channels C_out',
    out: 'Output size H_out',
    params: 'Total parameters (incl. bias)',
  },
  zh: {
    title: '实时计算卷积的输出大小和参数量',
    input: '输入大小 H',
    kernel: '卷积核 K',
    padding: '填充 p',
    stride: '步幅 s',
    cin: '输入通道 C_in',
    cout: '输出通道 C_out',
    out: '输出大小 H_out',
    params: '参数总数（含偏置）',
  },
};

function ConvolutionDemo() {
  const t = CONVOLUTION[useLang()];
  const [h, setH] = useState(32);
  const [k, setK] = useState(3);
  const [p, setP] = useState(1);
  const [s, setS] = useState(1);
  const [cin, setCin] = useState(3);
  const [cout, setCout] = useState(16);
  const out = Math.floor((h + 2 * p - k) / s) + 1;
  const params = cin * cout * k * k + cout;
  return (
    <DemoCard title={t.title}>
      <div className={styles.grid}>
        <div className={styles.controls}>
          <DemoSlider label={t.input} valueText={`${h}×${h}`} min={8} max={64} step={1} value={h} onChange={setH} />
          <DemoSlider label={t.kernel} valueText={`${k}×${k}`} min={1} max={7} step={2} value={k} onChange={setK} />
          <DemoSlider label={t.padding} valueText={`${p}`} min={0} max={3} value={p} onChange={setP} />
        </div>
        <div className={styles.controls}>
          <DemoSlider label={t.stride} valueText={`${s}`} min={1} max={4} value={s} onChange={setS} />
          <DemoSlider label={t.cin} valueText={`${cin}`} min={1} max={64} value={cin} onChange={setCin} />
          <DemoSlider label={t.cout} valueText={`${cout}`} min={1} max={128} value={cout} onChange={setCout} />
        </div>
      </div>
      <DemoMetrics items={[
        { label: t.out, value: `${out} × ${out}`, accent: true },
        { label: t.params, value: `${params.toLocaleString()}` },
      ]} />
    </DemoCard>
  );
}

const POOLING_JA = {
  title: '2×2 領域の 1 マスを変えたときの Max / Average Pooling の違い',
  corner: '右下の値（他は 1, 3, 2）',
  learnable: '学習パラメータ数',
  none: '0 個',
  hint: 'Max Pooling は強い特徴（最大値）だけをそのまま通し、Average Pooling は領域全体の平均を取ります。右下が 3 以下の間は、最大値は 3 のままです。',
};
const POOLING: Record<Lang, typeof POOLING_JA> = {
  ja: POOLING_JA,
  en: {
    title: 'How Max and Average Pooling differ when you change 1 cell of a 2×2 region',
    corner: 'Bottom-right value (the others are 1, 3, 2)',
    learnable: 'Learnable parameters',
    none: '0',
    hint: 'Max pooling passes only the strongest feature (the maximum) straight through, while average pooling takes the mean of the whole region. While the bottom-right is 3 or less, the maximum stays at 3.',
  },
  zh: {
    title: '改变 2×2 区域中的 1 格时，Max / Average Pooling 的区别',
    corner: '右下角的值（其他为 1, 3, 2）',
    learnable: '可学习参数数',
    none: '0 个',
    hint: '最大池化只把最强的特征（最大值）原样传下去，平均池化则取整个区域的平均。右下角在 3 以下时，最大值一直是 3。',
  },
};

function PoolingDemo() {
  const t = POOLING[useLang()];
  const [peak, setPeak] = useState(8);
  const vals = [1, 3, 2, peak];
  const maxV = Math.max(...vals);
  const avgV = vals.reduce((a, b) => a + b, 0) / vals.length;
  return (
    <DemoCard title={t.title}>
      <DemoSlider label={t.corner} valueText={`${peak}`} min={0} max={12} value={peak} onChange={setPeak} />
      <DemoMetrics items={[
        { label: 'Max Pooling', value: `${maxV}`, accent: true },
        { label: 'Average Pooling', value: avgV.toFixed(2) },
        { label: t.learnable, value: t.none },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const SKIP_JA = {
  title: '層が深くなったとき、スキップ結合の有無で勾配の届き方はどう変わる？',
  depth: '層の深さ L',
  layerCount: (n: number) => `${n} 層`,
  factor: '1 層あたりの勾配倍率',
  plain: 'スキップなし (r^L)',
  skip: 'スキップあり（y = F(x) + x）',
  identity: '恒等経路の倍率は 1（合計は ∏(1+a_i)）',
  hint: (n: number, vanished: boolean) => `スキップなしでは ${n} 層で勾配が ${vanished ? 'ほぼ 0 に消失' : '大きく減衰'} しますが、y = F(x) + x なら倍率 1 の道が必ず残ります（ブロックごとの倍率は 1 + a_i で、a_i は F を通る分）。`,
};
const SKIP: Record<Lang, typeof SKIP_JA> = {
  ja: SKIP_JA,
  en: {
    title: 'As the layers get deeper, how does a skip connection change the way the gradient gets through?',
    depth: 'Depth L',
    layerCount: n => `${n} layers`,
    factor: 'Gradient multiplier per layer',
    plain: 'Without skip (r^L)',
    skip: 'With skip (y = F(x) + x)',
    identity: 'The identity path’s multiplier is 1 (total ∏(1+a_i))',
    hint: (n, vanished) => `Without skips, after ${n} layers the gradient ${vanished ? 'almost vanishes to 0' : 'is greatly weakened'}, but with y = F(x) + x a path with multiplier 1 always remains (each block’s multiplier is 1 + a_i, where a_i is the part that goes through F).`,
  },
  zh: {
    title: '层数变深时，有无跳跃连接会让梯度的传递方式如何变化？',
    depth: '层的深度 L',
    layerCount: n => `${n} 层`,
    factor: '每层的梯度倍率',
    plain: '无跳跃连接 (r^L)',
    skip: '有跳跃连接（y = F(x) + x）',
    identity: '恒等路径的倍率为 1（总计为 ∏(1+a_i)）',
    hint: (n, vanished) => `没有跳跃连接时，经过 ${n} 层后梯度${vanished ? '几乎消失为 0' : '大幅衰减'}；而 y = F(x) + x 一定会留下一条倍率为 1 的路径（每个块的倍率为 1 + a_i，a_i 是经过 F 的部分）。`,
  },
};

function SkipConnectionsDemo() {
  const t = SKIP[useLang()];
  const [depth, setDepth] = useState(20);
  const [factor, setFactor] = useState(0.8);
  const plain = factor ** depth;
  return (
    <DemoCard title={t.title}>
      <div className={styles.grid}>
        <DemoSlider label={t.depth} valueText={t.layerCount(depth)} min={2} max={50} value={depth} onChange={setDepth} />
        <DemoSlider label={t.factor} valueText={factor.toFixed(2)} min={0.5} max={0.98} step={0.02} value={factor} onChange={setFactor} />
      </div>
      <DemoMetrics items={[
        { label: t.plain, value: plain < 0.0001 ? plain.toExponential(1) : plain.toFixed(4) },
        { label: t.skip, value: t.identity, accent: true },
      ]} />
      <p className={styles.hint}>{t.hint(depth, plain < 0.01)}</p>
    </DemoCard>
  );
}

const RNN_JA = {
  kept: '維持',
  vanishing: '勾配消失（指数関数的に 0 へ）',
  exploding: '勾配爆発（指数関数的に増える）',
  title: 'BPTT でステップ数をさかのぼると、勾配はどう減衰・爆発する？',
  vanishPreset: '消失 (w=0.5)',
  keepPreset: '維持 (w=1.0)',
  explodePreset: '爆発 (w=1.3)',
  steps: 'さかのぼるステップ数 T',
  stepCount: (n: number) => `${n} ステップ`,
  perStep: '1 ステップの倍率 w',
  multiplier: 'T ステップ前の勾配倍率 w^T',
  status: '状態',
};
const RNN: Record<Lang, typeof RNN_JA> = {
  ja: RNN_JA,
  en: {
    kept: 'Preserved',
    vanishing: 'Vanishing gradient (exponentially toward 0)',
    exploding: 'Exploding gradient (grows exponentially)',
    title: 'Going back step by step in BPTT, how does the gradient decay or explode?',
    vanishPreset: 'Vanish (w=0.5)',
    keepPreset: 'Preserve (w=1.0)',
    explodePreset: 'Explode (w=1.3)',
    steps: 'Steps back T',
    stepCount: n => `${n} ${n === 1 ? 'step' : 'steps'}`,
    perStep: 'Multiplier per step w',
    multiplier: 'Gradient multiplier T steps back, w^T',
    status: 'Status',
  },
  zh: {
    kept: '保持',
    vanishing: '梯度消失（呈指数趋向 0）',
    exploding: '梯度爆炸（呈指数增长）',
    title: '在 BPTT 中逐步回溯，梯度会如何衰减或爆炸？',
    vanishPreset: '消失 (w=0.5)',
    keepPreset: '保持 (w=1.0)',
    explodePreset: '爆炸 (w=1.3)',
    steps: '回溯步数 T',
    stepCount: n => `${n} 步`,
    perStep: '每步的倍率 w',
    multiplier: 'T 步之前的梯度倍率 w^T',
    status: '状态',
  },
};

function RnnDemo() {
  const t = RNN[useLang()];
  const [steps, setSteps] = useState(10);
  const [w, setW] = useState(0.7);
  const grad = w ** steps;
  // Only w = 1 keeps the gradient; any w below 1 shrinks it exponentially, any above 1 grows it (the slider's 1 may be off by a rounding error).
  const status = Math.abs(w - 1) < 1e-9 ? t.kept : w < 1 ? t.vanishing : t.exploding;
  return (
    <DemoCard title={t.title}>
      <div className={styles.presets}>
        <button type="button" onClick={() => setW(0.5)}>{t.vanishPreset}</button>
        <button type="button" onClick={() => setW(1.0)}>{t.keepPreset}</button>
        <button type="button" onClick={() => setW(1.3)}>{t.explodePreset}</button>
      </div>
      <div className={styles.grid}>
        <DemoSlider label={t.steps} valueText={t.stepCount(steps)} min={1} max={30} value={steps} onChange={setSteps} />
        <DemoSlider label={t.perStep} valueText={w.toFixed(2)} min={0.3} max={1.5} step={0.05} value={w} onChange={setW} />
      </div>
      <DemoMetrics items={[
        { label: t.multiplier, value: grad > 1000 || grad < 0.001 ? grad.toExponential(2) : grad.toFixed(3), accent: true },
        { label: t.status, value: status },
      ]} />
    </DemoCard>
  );
}

const LSTM_JA = {
  title: 'LSTM の忘却ゲート f と入力ゲート i でセル状態（記憶）を操作する',
  forget: '忘却ゲート f（昔の記憶を残す割合）',
  input: '入力ゲート i（新しい情報を入れる割合）',
  prev: '前の記憶 c_{t-1}',
  candidate: '新候補 c̃_t',
  next: '更新後の記憶 c_t = f·c_{t-1} + i·c̃_t',
  hint: 'f=1, i=0 にすると昔の記憶が一切減衰せずそのまま保持されます。',
};
const LSTM: Record<Lang, typeof LSTM_JA> = {
  ja: LSTM_JA,
  en: {
    title: 'Control the cell state (memory) with the LSTM’s forget gate f and input gate i',
    forget: 'Forget gate f (share of old memory kept)',
    input: 'Input gate i (share of new information let in)',
    prev: 'Previous memory c_{t-1}',
    candidate: 'New candidate c̃_t',
    next: 'Updated memory c_t = f·c_{t-1} + i·c̃_t',
    hint: 'With f=1, i=0, the old memory is kept as it is, without decaying at all.',
  },
  zh: {
    title: '用 LSTM 的遗忘门 f 和输入门 i 操控细胞状态（记忆）',
    forget: '遗忘门 f（保留旧记忆的比例）',
    input: '输入门 i（加入新信息的比例）',
    prev: '之前的记忆 c_{t-1}',
    candidate: '新候选值 c̃_t',
    next: '更新后的记忆 c_t = f·c_{t-1} + i·c̃_t',
    hint: '设 f=1、i=0 时，旧记忆完全不衰减，原样保留。',
  },
};

function LstmGruDemo() {
  const t = LSTM[useLang()];
  const [f, setF] = useState(0.8);
  const [i, setI] = useState(0.5);
  const cPrev = 4.0;
  const cCand = 1.0;
  const cNext = f * cPrev + i * cCand;
  return (
    <DemoCard title={t.title}>
      <div className={styles.grid}>
        <DemoSlider label={t.forget} valueText={f.toFixed(2)} min={0} max={1} step={0.05} value={f} onChange={setF} />
        <DemoSlider label={t.input} valueText={i.toFixed(2)} min={0} max={1} step={0.05} value={i} onChange={setI} />
      </div>
      <DemoMetrics items={[
        { label: t.prev, value: cPrev.toFixed(1) },
        { label: t.candidate, value: cCand.toFixed(1) },
        { label: t.next, value: cNext.toFixed(2), accent: true },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const ATTENTION_JA = {
  title: 'Query と各 Key のスコアから、Attention 重みと文脈ベクトルを作る',
  score: (n: number, v: number) => `単語${n} スコア (Value=${v})`,
  weight: (n: number, alpha: string) => `単語${n} の重み ${alpha}`,
  output: '出力（加重平均 Σ α_i v_i）',
};
const ATTENTION: Record<Lang, typeof ATTENTION_JA> = {
  ja: ATTENTION_JA,
  en: {
    title: 'Build the Attention weights and the context vector from the scores of the Query against each Key',
    score: (n, v) => `Word ${n} score (Value=${v})`,
    weight: (n, alpha) => `Weight of word ${n}, ${alpha}`,
    output: 'Output (weighted average Σ α_i v_i)',
  },
  zh: {
    title: '由 Query 与各 Key 的分数，得到 Attention 权重和上下文向量',
    score: (n, v) => `词 ${n} 的分数 (Value=${v})`,
    weight: (n, alpha) => `词 ${n} 的权重 ${alpha}`,
    output: '输出（加权平均 Σ α_i v_i）',
  },
};

function AttentionSimpleDemo() {
  const t = ATTENTION[useLang()];
  const [s1, setS1] = useState(3);
  const [s2, setS2] = useState(1);
  const [s3, setS3] = useState(0);
  const exps = [Math.exp(s1), Math.exp(s2), Math.exp(s3)];
  const sum = exps[0] + exps[1] + exps[2];
  const w = exps.map(e => e / sum);
  const vals = [10, 5, 0];
  const ctx = w[0] * vals[0] + w[1] * vals[1] + w[2] * vals[2];
  return (
    <DemoCard title={t.title}>
      <div className={styles.grid}>
        <DemoSlider label={t.score(1, 10)} valueText={`${s1}`} min={-2} max={5} step={0.5} value={s1} onChange={setS1} />
        <DemoSlider label={t.score(2, 5)} valueText={`${s2}`} min={-2} max={5} step={0.5} value={s2} onChange={setS2} />
      </div>
      <DemoSlider label={t.score(3, 0)} valueText={`${s3}`} min={-2} max={5} step={0.5} value={s3} onChange={setS3} />
      <div className={styles.attGrid}>
        <DemoBar label={t.weight(1, 'α₁')} pct={w[0] * 100} />
        <DemoBar label={t.weight(2, 'α₂')} pct={w[1] * 100} />
        <DemoBar label={t.weight(3, 'α₃')} pct={w[2] * 100} />
      </div>
      <DemoMetrics items={[{ label: t.output, value: ctx.toFixed(2), accent: true }]} />
    </DemoCard>
  );
}

const TRANSFORMER_JA = {
  tokens: ['猫（主語）', '魚（目的語）', '昨日（時間）'],
  title: '「食べた」がどの単語に注目する？ √d_k スケーリングの効果を試す',
  divide: '√d_k で割る：',
  on: 'ON（標準）',
  off: 'OFF（張り付き注意）',
  dot: (dot: string, score: string) => `内積 q·k = ${dot} → スコア ${score}`,
  attention: (pct: number) => `注目度 ${pct}%`,
  scaled: (root: number) => `√d_k = ${root} で割ることで極端な偏りが和らぎ、他の単語にも勾配が流れやすくなります。`,
  unscaled: '√d_k で割らないと、内積が大きいときに Softmax がほぼ 100% / 0% に張り付き、勾配がほぼ 0 になって学習が止まりやすくなります。',
  note: '実際には d_k が大きいほど内積そのものが大きく振れます（標準偏差が √d_k 倍）。d_k = 64 では内積のスライダーも大きくして比べてください。',
};
const TRANSFORMER: Record<Lang, typeof TRANSFORMER_JA> = {
  ja: TRANSFORMER_JA,
  en: {
    tokens: ['cat (subject)', 'fish (object)', 'yesterday (time)'],
    title: 'Which word does “ate” attend to? Try the effect of √d_k scaling',
    divide: 'Divide by √d_k: ',
    on: 'ON (standard)',
    off: 'OFF (may saturate)',
    dot: (dot, score) => `Inner product q·k = ${dot} → score ${score}`,
    attention: pct => `Attention ${pct}%`,
    scaled: root => `Dividing by √d_k = ${root} softens extreme lopsidedness, so the gradient flows more easily to the other words too.`,
    unscaled: 'Without dividing by √d_k, a large inner product makes Softmax stick at almost 100% / 0%, the gradient becomes almost 0, and learning tends to stall.',
    note: 'In practice, the larger d_k is, the more the inner product itself swings (its standard deviation grows √d_k times). At d_k = 64, turn the inner product sliders up too when you compare.',
  },
  zh: {
    tokens: ['猫（主语）', '鱼（宾语）', '昨天（时间）'],
    title: '“吃了”会关注哪个词？试试 √d_k 缩放的效果',
    divide: '除以 √d_k：',
    on: 'ON（标准）',
    off: 'OFF（注意饱和）',
    dot: (dot, score) => `内积 q·k = ${dot} → 分数 ${score}`,
    attention: pct => `注意力 ${pct}%`,
    scaled: root => `除以 √d_k = ${root} 后，极端的偏斜得到缓和，梯度也更容易流向其他词。`,
    unscaled: '不除以 √d_k 时，内积一大，Softmax 就几乎贴在 100% / 0% 上，梯度几乎为 0，学习容易停滞。',
    note: '实际上 d_k 越大，内积本身的波动也越大（标准差变为 √d_k 倍）。在 d_k = 64 时，请把内积的滑块也调大再比较。',
  },
};

function TransformerDemo() {
  const t = TRANSFORMER[useLang()];
  const [scores, setScores] = useState<[number, number, number]>([6, 2, 0]);
  const [dk, setDk] = useState(64);
  const [useScale, setUseScale] = useState(true);
  const tokens = t.tokens;
  const scale = useScale ? Math.sqrt(dk) : 1;
  const scaled = scores.map(s => s / scale);
  const maxS = Math.max(...scaled);
  const exps = scaled.map(s => Math.exp(s - maxS));
  const sumExp = exps.reduce((a, b) => a + b, 0);
  const weights = exps.map(e => e / sumExp);

  function updateScore(idx: number, val: number) {
    setScores(prev => {
      const next: [number, number, number] = [...prev];
      next[idx] = val;
      return next;
    });
  }

  return (
    <DemoCard title={t.title}>
      <div className={styles.presets}>
        <button type="button" aria-pressed={useScale} className={useScale ? styles.toggleOn : undefined} onClick={() => setUseScale(v => !v)}>
          {t.divide}{useScale ? t.on : t.off}
        </button>
        <button type="button" onClick={() => setDk(4)} aria-pressed={dk === 4}>d_k = 4</button>
        <button type="button" onClick={() => setDk(64)} aria-pressed={dk === 64}>d_k = 64</button>
      </div>
      <div className={styles.attGrid}>
        {tokens.map((label, i) => (
          <div key={i} className={styles.tokenRow}>
            <div className={styles.tokenHead}>
              <strong>{label}</strong>
              <span>{t.dot(scores[i].toFixed(1), scaled[i].toFixed(2))}</span>
            </div>
            <input type="range" min={-4} max={12} step={0.5} value={scores[i]} onChange={e => updateScore(i, Number(e.target.value))} />
            <div className={styles.barWrap}>
              <div className={styles.barFill} style={{ width: `${Math.round(weights[i] * 100)}%` }} />
              <span className={styles.barText}>{t.attention(Math.round(weights[i] * 100))}</span>
            </div>
          </div>
        ))}
      </div>
      <p className={styles.hint}>
        {useScale ? t.scaled(Math.sqrt(dk)) : t.unscaled}
        {' '}{t.note}
      </p>
    </DemoCard>
  );
}

const AUGMENTATION_JA = {
  title: 'MixUp の混合率 λ を動かしてソフトラベルの変化を見る',
  ratio: '混合率 λ（猫の割合）',
  ratioText: (cat: number, dog: number) => `${cat}%（犬 ${dog}%）`,
  cat: '教師ラベル：猫',
  dog: '教師ラベル：犬',
  hint: (a: string, b: string) => `画像だけでなく正解ラベルも (${a}, ${b}) のソフトラベルに混ぜることで、過信を抑え決定境界が滑らかになります。`,
};
const AUGMENTATION: Record<Lang, typeof AUGMENTATION_JA> = {
  ja: AUGMENTATION_JA,
  en: {
    title: 'Move MixUp’s mixing ratio λ and watch the soft label change',
    ratio: 'Mixing ratio λ (share of cat)',
    ratioText: (cat, dog) => `${cat}% (dog ${dog}%)`,
    cat: 'Target label: cat',
    dog: 'Target label: dog',
    hint: (a, b) => `Mixing not only the images but also the correct labels into the soft label (${a}, ${b}) curbs overconfidence and smooths the decision boundary.`,
  },
  zh: {
    title: '调整 MixUp 的混合比例 λ，观察软标签的变化',
    ratio: '混合比例 λ（猫的比例）',
    ratioText: (cat, dog) => `${cat}%（狗 ${dog}%）`,
    cat: '目标标签：猫',
    dog: '目标标签：狗',
    hint: (a, b) => `不仅混合图像，也把正确标签混合成 (${a}, ${b}) 的软标签，这样能抑制过度自信，让决策边界更平滑。`,
  },
};

function AugmentationDemo() {
  const t = AUGMENTATION[useLang()];
  const [lam, setLam] = useState(0.7);
  return (
    <DemoCard title={t.title}>
      <DemoSlider label={t.ratio} valueText={t.ratioText(Math.round(lam * 100), Math.round((1 - lam) * 100))} min={0} max={100} value={Math.round(lam * 100)} onChange={v => setLam(v / 100)} />
      <div className={styles.attGrid}>
        <DemoBar label={t.cat} pct={lam * 100} />
        <DemoBar label={t.dog} pct={(1 - lam) * 100} />
      </div>
      <p className={styles.hint}>{t.hint(lam.toFixed(2), (1 - lam).toFixed(2))}</p>
    </DemoCard>
  );
}

export function renderArchDemo(key: string) {
  switch (key) {
    case 'arch/convolution': return <ConvolutionDemo />;
    case 'arch/pooling': return <PoolingDemo />;
    case 'arch/skip-connections': return <SkipConnectionsDemo />;
    case 'arch/rnn': return <RnnDemo />;
    case 'arch/lstm-gru': return <LstmGruDemo />;
    case 'arch/attention': return <AttentionSimpleDemo />;
    case 'arch/transformer': return <TransformerDemo />;
    case 'arch/augmentation': return <AugmentationDemo />;
    default: return null;
  }
}
