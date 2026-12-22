import { useState } from 'react';
import { useLang, type Lang } from '../lesson-demos/lang';
import { DemoBar, DemoCard, DemoMetrics, DemoSlider, demoStyles as styles } from './shared';

const PERCEPTRON_JA = {
  title: '重み w₁, w₂ とバイアス b を動かして AND / OR ゲートを作る',
  and: 'AND ゲート',
  or: 'OR ゲート',
  nand: 'NAND ゲート',
  bias: 'バイアス b',
  output: (o: number) => `出力 ${o}`,
  hint: '単層パーセプトロンは直線 1 本（w₁x₁ + w₂x₂ + b = 0）で 0/1 を分けるため、AND・OR・NAND は作れますが XOR（(0,1),(1,0) だけ 1）は 1 本の直線では分けられません。',
};
const PERCEPTRON: Record<Lang, typeof PERCEPTRON_JA> = {
  ja: PERCEPTRON_JA,
  en: {
    title: 'Move the weights w₁, w₂ and the bias b to build AND / OR gates',
    and: 'AND gate',
    or: 'OR gate',
    nand: 'NAND gate',
    bias: 'Bias b',
    output: o => `Output ${o}`,
    hint: 'A single-layer perceptron separates 0 from 1 with 1 straight line (w₁x₁ + w₂x₂ + b = 0), so it can make AND, OR and NAND, but not XOR (1 only for (0,1) and (1,0)): no single straight line can separate it.',
  },
  zh: {
    title: '调整权重 w₁、w₂ 和偏置 b，做出 AND / OR 门',
    and: 'AND 门',
    or: 'OR 门',
    nand: 'NAND 门',
    bias: '偏置 b',
    output: o => `输出 ${o}`,
    hint: '单层感知机用 1 条直线（w₁x₁ + w₂x₂ + b = 0）把 0 和 1 分开，所以能做出 AND、OR、NAND，但 XOR（只有 (0,1)、(1,0) 为 1）无法用 1 条直线分开。',
  },
};

function PerceptronDemo() {
  const t = PERCEPTRON[useLang()];
  const [w1, setW1] = useState(1.0);
  const [w2, setW2] = useState(1.0);
  const [b, setB] = useState(-1.5);

  const inputs: [number, number][] = [[0, 0], [0, 1], [1, 0], [1, 1]];
  const outputs = inputs.map(([x1, x2]) => (w1 * x1 + w2 * x2 + b >= 0 ? 1 : 0));

  return (
    <DemoCard title={t.title}>
      <div className={styles.presets}>
        <button type="button" onClick={() => { setW1(1); setW2(1); setB(-1.5); }}>{t.and}</button>
        <button type="button" onClick={() => { setW1(1); setW2(1); setB(-0.5); }}>{t.or}</button>
        <button type="button" onClick={() => { setW1(-1); setW2(-1); setB(1.5); }}>{t.nand}</button>
      </div>
      <div className={styles.grid}>
        <DemoSlider label="w₁" valueText={w1.toFixed(1)} min={-2} max={2} step={0.5} value={w1} onChange={setW1} />
        <DemoSlider label="w₂" valueText={w2.toFixed(1)} min={-2} max={2} step={0.5} value={w2} onChange={setW2} />
      </div>
      <DemoSlider label={t.bias} valueText={b.toFixed(1)} min={-2.5} max={2.5} step={0.5} value={b} onChange={setB} />
      <DemoMetrics items={inputs.map(([x1, x2], i) => ({
        label: `(${x1}, ${x2})`,
        value: t.output(outputs[i]),
        accent: outputs[i] === 1,
      }))} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const ACTIVATIONS_JA = {
  title: '入力 x を動かして、活性化関数の出力と微分（勾配）を比べる',
  neg: 'x = -4（負の大きい値）',
  zero: 'x = 0（中心）',
  pos: 'x = 4（正の大きい値）',
  input: '入力 x',
  deriv: '微分',
  convention: '0（規約）',
  hint: 'x = ±4 ではシグモイドの微分は約 0.018、tanh は約 0.001 まで小さくなります。層を重ねるとこの小さな値が掛け合わされ、勾配消失が起きます。一方 ReLU は x > 0 で微分が常に 1 のまま保たれます（ただし x < 0 では 0 になる Dying ReLU に注意）。',
};
const ACTIVATIONS: Record<Lang, typeof ACTIVATIONS_JA> = {
  ja: ACTIVATIONS_JA,
  en: {
    title: 'Move the input x and compare the outputs and derivatives (gradients) of activation functions',
    neg: 'x = -4 (large negative)',
    zero: 'x = 0 (center)',
    pos: 'x = 4 (large positive)',
    input: 'Input x',
    deriv: 'derivative',
    convention: '0 (by convention)',
    hint: 'At x = ±4, the sigmoid’s derivative shrinks to about 0.018 and tanh’s to about 0.001. Stacking layers multiplies these small values together, which causes vanishing gradients. ReLU, on the other hand, keeps its derivative at 1 for all x > 0 (but watch out for dying ReLU: for x < 0 it is 0).',
  },
  zh: {
    title: '移动输入 x，比较激活函数的输出和导数（梯度）',
    neg: 'x = -4（较大的负值）',
    zero: 'x = 0（中心）',
    pos: 'x = 4（较大的正值）',
    input: '输入 x',
    deriv: '导数',
    convention: '0（约定）',
    hint: '在 x = ±4 处，sigmoid 的导数缩小到约 0.018，tanh 缩小到约 0.001。层数叠加后，这些小值会连乘，引发梯度消失。而 ReLU 在 x > 0 时导数始终保持为 1（但要注意 x < 0 时导数为 0 的 dying ReLU）。',
  },
};

function ActivationsDemo() {
  const t = ACTIVATIONS[useLang()];
  const [x, setX] = useState(1.0);
  const relu = Math.max(0, x);
  // At x = 0 ReLU has no derivative; by convention it is taken as 0 (the slider's 0 may be off by a rounding error).
  const atZero = Math.abs(x) < 1e-9;
  const dRelu = x > 0 && !atZero ? 1 : 0;
  const sig = 1 / (1 + Math.exp(-x));
  const dSig = sig * (1 - sig);
  const tanhVal = Math.tanh(x);
  const dTanh = 1 - tanhVal * tanhVal;

  return (
    <DemoCard title={t.title}>
      <div className={styles.presets}>
        <button type="button" onClick={() => setX(-4)}>{t.neg}</button>
        <button type="button" onClick={() => setX(0)}>{t.zero}</button>
        <button type="button" onClick={() => setX(4)}>{t.pos}</button>
      </div>
      <DemoSlider label={t.input} valueText={x.toFixed(1)} min={-6} max={6} step={0.2} value={x} onChange={setX} />
      <DemoMetrics items={[
        { label: `ReLU(x) / ${t.deriv}`, value: `${relu.toFixed(2)} / ${atZero ? t.convention : dRelu.toFixed(2)}`, accent: dRelu === 1 },
        { label: `Sigmoid(x) / ${t.deriv}`, value: `${sig.toFixed(2)} / ${dSig.toFixed(3)}` },
        { label: `tanh(x) / ${t.deriv}`, value: `${tanhVal.toFixed(2)} / ${dTanh.toFixed(3)}` },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const LOSSES_JA = {
  title: '予測誤差 e = y − ŷ が大きくなると、MSE・MAE・Huber はどう増える？',
  small: '小さな誤差 (0.5)',
  medium: '中くらいの誤差 (2.0)',
  outlier: '外れ値 (5.0)',
  error: '誤差 |y − ŷ|',
  hint: '外れ値（誤差 5.0）では MSE が 25.0 まで跳ね上がりますが、MAE は 5.0、Huber は 4.5 に抑えられます。外れ値に強くしたいときは MAE や Huber を使います。',
};
const LOSSES: Record<Lang, typeof LOSSES_JA> = {
  ja: LOSSES_JA,
  en: {
    title: 'As the prediction error e = y − ŷ grows, how do MSE, MAE and Huber grow?',
    small: 'Small error (0.5)',
    medium: 'Medium error (2.0)',
    outlier: 'Outlier (5.0)',
    error: 'Error |y − ŷ|',
    hint: 'For an outlier (error 5.0), MSE jumps all the way to 25.0, while MAE stays at 5.0 and Huber at 4.5. When you want robustness to outliers, use MAE or Huber.',
  },
  zh: {
    title: '预测误差 e = y − ŷ 变大时，MSE、MAE、Huber 如何增长？',
    small: '小误差 (0.5)',
    medium: '中等误差 (2.0)',
    outlier: '离群值 (5.0)',
    error: '误差 |y − ŷ|',
    hint: '遇到离群值（误差 5.0）时，MSE 一下子跳到 25.0，而 MAE 只有 5.0，Huber 只有 4.5。想让模型不易受离群值影响时，就用 MAE 或 Huber。',
  },
};

function LossesDemo() {
  const t = LOSSES[useLang()];
  const [err, setErr] = useState(1.5);
  const mse = err * err;
  const mae = Math.abs(err);
  const delta = 1.0;
  const huber = mae <= delta ? 0.5 * err * err : delta * (mae - 0.5 * delta);

  return (
    <DemoCard title={t.title}>
      <div className={styles.presets}>
        <button type="button" onClick={() => setErr(0.5)}>{t.small}</button>
        <button type="button" onClick={() => setErr(2.0)}>{t.medium}</button>
        <button type="button" onClick={() => setErr(5.0)}>{t.outlier}</button>
      </div>
      <DemoSlider label={t.error} valueText={err.toFixed(1)} min={0} max={6} step={0.1} value={err} onChange={setErr} />
      <DemoMetrics items={[
        { label: 'MSE (e²)', value: mse.toFixed(2), accent: err >= 3 },
        { label: 'MAE (|e|)', value: mae.toFixed(2) },
        { label: 'Huber (δ=1)', value: huber.toFixed(2) },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const BACKPROP_JA = {
  title: '入力 x = 2、正解 t = 6 のとき、重み w を動かすと勾配はどう伝わる？',
  weight: '重み w（正解は 3.00）',
  forward: '順伝播 y = w·x',
  loss: '損失 L = ½(y−6)²',
  chain: '連鎖律 ∂L/∂w = (y−6)·x',
  gradient: '勾配',
  stop: '。',
  still: '勾配が 0 なので、w はこれ以上動きません。',
  step: (w: string, next: string) => <>学習率 0.1 で 1 歩更新すると w は {w} → <strong>{next}</strong> と正解（3.00）へ近づきます。</>,
};
const BACKPROP: Record<Lang, typeof BACKPROP_JA> = {
  ja: BACKPROP_JA,
  en: {
    title: 'With input x = 2 and correct answer t = 6, how does the gradient flow as you move the weight w?',
    weight: 'Weight w (correct: 3.00)',
    forward: 'Forward y = w·x',
    loss: 'Loss L = ½(y−6)²',
    chain: 'Chain rule ∂L/∂w = (y−6)·x',
    gradient: 'Gradient',
    stop: '. ',
    still: 'The gradient is 0, so w won’t move any further.',
    step: (w, next) => <>One update with learning rate 0.1 moves w from {w} → <strong>{next}</strong>, closer to the correct value (3.00).</>,
  },
  zh: {
    title: '输入 x = 2、正确答案 t = 6 时，移动权重 w，梯度如何传递？',
    weight: '权重 w（正确值为 3.00）',
    forward: '前向传播 y = w·x',
    loss: '损失 L = ½(y−6)²',
    chain: '链式法则 ∂L/∂w = (y−6)·x',
    gradient: '梯度',
    stop: '。',
    still: '梯度为 0，所以 w 不会再移动。',
    step: (w, next) => <>以学习率 0.1 更新 1 步，w 从 {w} → <strong>{next}</strong>，向正确值（3.00）靠近。</>,
  },
};

function BackpropDemo() {
  const t = BACKPROP[useLang()];
  const [w, setW] = useState(1.0);
  const x = 2.0;
  const target = 6.0;
  const y = w * x;
  const loss = 0.5 * (y - target) ** 2;
  const dLdy = y - target;
  const dydw = x;
  const dLdw = dLdy * dydw;
  const nextW = w - 0.1 * dLdw;

  return (
    <DemoCard title={t.title}>
      <DemoSlider label={t.weight} valueText={w.toFixed(2)} min={0} max={5} step={0.1} value={w} onChange={setW} />
      <DemoMetrics items={[
        { label: t.forward, value: `y = ${y.toFixed(2)}` },
        { label: t.loss, value: `L = ${loss.toFixed(2)}` },
        { label: t.chain, value: dLdw.toFixed(2), accent: true },
      ]} />
      <p className={styles.hint}>
        {t.gradient} ∂L/∂w = ({dLdy.toFixed(2)}) × ({dydw}) = <strong>{dLdw.toFixed(2)}</strong>{t.stop}
        {Math.abs(dLdw) < 1e-9 ? t.still : t.step(w.toFixed(2), nextW.toFixed(2))}
      </p>
    </DemoCard>
  );
}

const OPTIMIZERS_JA = {
  title: '同じ勾配 g に対して、SGD・Momentum・Adam の 1 歩の幅を比べる',
  lr: '学習率 η',
  grad: '勾配 g',
  momentum: 'モメンタム係数 α',
  sgd: 'SGD の更新幅',
  mom: 'Momentum（定常時）',
  adam: 'Adam（勾配正規化後）',
  hint: 'Momentum は同じ向きの勾配が続くほど勢いがつきます（最大 1/(1−α) 倍）。同じ向きの勾配が続くとき、Adam の1歩は勾配の大きさによらずほぼ η になります。',
};
const OPTIMIZERS: Record<Lang, typeof OPTIMIZERS_JA> = {
  ja: OPTIMIZERS_JA,
  en: {
    title: 'Compare the size of 1 step of SGD, Momentum and Adam for the same gradient g',
    lr: 'Learning rate η',
    grad: 'Gradient g',
    momentum: 'Momentum coefficient α',
    sgd: 'SGD step size',
    mom: 'Momentum (steady state)',
    adam: 'Adam (gradient normalized)',
    hint: 'Momentum builds up speed the longer the gradient keeps pointing the same way (up to 1/(1−α) times). While the gradient keeps pointing the same way, Adam’s step is about η, whatever the size of the gradient.',
  },
  zh: {
    title: '对同一梯度 g，比较 SGD、Momentum、Adam 迈出 1 步的大小',
    lr: '学习率 η',
    grad: '梯度 g',
    momentum: '动量系数 α',
    sgd: 'SGD 的更新幅度',
    mom: 'Momentum（稳态时）',
    adam: 'Adam（梯度归一化后）',
    hint: '同方向的梯度持续越久，Momentum 的势头就越大（最多 1/(1−α) 倍）。同方向的梯度持续时，无论梯度大小，Adam 的 1 步都约为 η。',
  },
};

function OptimizersDemo() {
  const t = OPTIMIZERS[useLang()];
  const [lr, setLr] = useState(0.1);
  const [beta, setBeta] = useState(0.9);
  const [grad, setGrad] = useState(2.0);
  const sgdStep = -lr * grad;
  // Steady-state velocity for constant gradient: v = g / (1 - beta)
  const momStep = -lr * (grad / Math.max(0.05, 1 - beta));
  // Adam normalized step ~ -lr * sign(grad)
  const adamStep = -lr * Math.sign(grad);

  return (
    <DemoCard title={t.title}>
      <div className={styles.grid}>
        <DemoSlider label={t.lr} valueText={lr.toFixed(2)} min={0.01} max={0.3} step={0.01} value={lr} onChange={setLr} />
        <DemoSlider label={t.grad} valueText={grad.toFixed(1)} min={0.1} max={5} step={0.1} value={grad} onChange={setGrad} />
      </div>
      <DemoSlider label={t.momentum} valueText={beta.toFixed(2)} min={0} max={0.95} step={0.05} value={beta} onChange={setBeta} />
      <DemoMetrics items={[
        { label: t.sgd, value: sgdStep.toFixed(3) },
        { label: t.mom, value: momStep.toFixed(3) },
        { label: t.adam, value: adamStep.toFixed(3), accent: true },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const INITIALIZATION_JA = {
  title: 'ReLU ネットワークを深くしたとき、初期値の選び方で信号の大きさはどうなる？',
  small: '小さい乱数 (σ=0.01)',
  xavier: 'Xavier (2/(n+n)=1/n)',
  he: 'He 初期化 (2/n)',
  layers: '層数 L',
  layerCount: (n: number) => `${n} 層`,
  perLayer: '1 層あたりの分散倍率',
  times: (x: string) => `${x} 倍`,
  stdAfter: (n: number) => `${n} 層後の標準偏差`,
  vanished: '< 0.0001（消失）',
  hint: 'ReLU は負の領域を 0 にするため分散が半分になります。He 初期化（分散 2/n）にすると 1 層ごとの倍率がちょうど 1.0 になり、30 層でも信号が消えません。',
};
const INITIALIZATION: Record<Lang, typeof INITIALIZATION_JA> = {
  ja: INITIALIZATION_JA,
  en: {
    title: 'As a ReLU network gets deeper, how does the choice of initial values change the size of the signal?',
    small: 'Small random values (σ=0.01)',
    xavier: 'Xavier (2/(n+n)=1/n)',
    he: 'He initialization (2/n)',
    layers: 'Layers L',
    layerCount: n => `${n} ${n === 1 ? 'layer' : 'layers'}`,
    perLayer: 'Variance multiplier per layer',
    times: x => `${x}×`,
    stdAfter: n => `Standard deviation after ${n} ${n === 1 ? 'layer' : 'layers'}`,
    vanished: '< 0.0001 (vanished)',
    hint: 'ReLU sets the negative region to 0, so the variance is halved. With He initialization (variance 2/n), the multiplier per layer is exactly 1.0, and the signal doesn’t vanish even after 30 layers.',
  },
  zh: {
    title: 'ReLU 网络变深时，初始值的选法会让信号的大小如何变化？',
    small: '小随机数 (σ=0.01)',
    xavier: 'Xavier (2/(n+n)=1/n)',
    he: 'He 初始化 (2/n)',
    layers: '层数 L',
    layerCount: n => `${n} 层`,
    perLayer: '每层的方差倍率',
    times: x => `${x} 倍`,
    stdAfter: n => `${n} 层后的标准差`,
    vanished: '< 0.0001（消失）',
    hint: 'ReLU 把负的区域变为 0，所以方差减半。使用 He 初始化（方差 2/n）后，每层的倍率正好是 1.0，即使到 30 层信号也不会消失。',
  },
};

function InitializationDemo() {
  const t = INITIALIZATION[useLang()];
  const [depth, setDepth] = useState(10);
  const [scheme, setScheme] = useState<'small' | 'xavier' | 'he'>('he');
  const fanIn = 256;
  // ReLU keeps ~half the variance per layer: Var(out) = (fanIn/2) * Var(w) * Var(in)
  const varW =
    scheme === 'small' ? 0.01 * 0.01 : scheme === 'xavier' ? 1 / fanIn : 2 / fanIn;
  const factor = (fanIn / 2) * varW;
  const finalStd = Math.pow(factor, depth / 2);

  return (
    <DemoCard title={t.title}>
      <div className={styles.presets}>
        <button type="button" aria-pressed={scheme === 'small'} onClick={() => setScheme('small')}>{t.small}</button>
        <button type="button" aria-pressed={scheme === 'xavier'} onClick={() => setScheme('xavier')}>{t.xavier}</button>
        <button type="button" aria-pressed={scheme === 'he'} onClick={() => setScheme('he')}>{t.he}</button>
      </div>
      <DemoSlider label={t.layers} valueText={t.layerCount(depth)} min={1} max={30} value={depth} onChange={setDepth} />
      <DemoMetrics items={[
        { label: t.perLayer, value: t.times(factor.toFixed(3)) },
        { label: t.stdAfter(depth), value: finalStd < 0.0001 ? t.vanished : finalStd.toFixed(3), accent: scheme === 'he' },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const REGULARIZATION_JA = {
  title: '正則化強度 λ と Dropout 率を動かして、重みとスケーリングの変化を見る',
  lambda: '正則化 λ',
  dropout: 'Dropout 率 p',
  l2: 'L2 正則化後の重み',
  l1: 'L1 正則化後の重み',
  sparse: '0.00（スパース化）',
  inverted: 'Inverted Dropout 倍率',
  times: (x: string) => `${x} 倍`,
  hint: '元の損失を ½(w − 1.2)² としたとき、罰則を足した目的関数を最小にする重みを表示しています。L1 は λ が大きいと重みをちょうど 0 にして不要な特徴を削り（スパース化）、L2 は 0 にはせず全体を滑らかに縮めます。Dropout では学習時に出力を 1/(1−p) 倍して推論時と期待値を揃えます。',
};
const REGULARIZATION: Record<Lang, typeof REGULARIZATION_JA> = {
  ja: REGULARIZATION_JA,
  en: {
    title: 'Move the regularization strength λ and the dropout rate, and watch the weights and the scaling change',
    lambda: 'Regularization λ',
    dropout: 'Dropout rate p',
    l2: 'Weight after L2 regularization',
    l1: 'Weight after L1 regularization',
    sparse: '0.00 (sparse)',
    inverted: 'Inverted dropout multiplier',
    times: x => `${x}×`,
    hint: 'Taking the original loss as ½(w − 1.2)², this shows the weight that minimizes the objective with the penalty added. When λ is large, L1 sets the weight to exactly 0 and cuts features you don’t need (sparsity), while L2 never makes it 0 but shrinks everything smoothly. With dropout, outputs are multiplied by 1/(1−p) during training so that the expected value matches inference.',
  },
  zh: {
    title: '调整正则化强度 λ 和 Dropout 率，观察权重和缩放的变化',
    lambda: '正则化 λ',
    dropout: 'Dropout 率 p',
    l2: 'L2 正则化后的权重',
    l1: 'L1 正则化后的权重',
    sparse: '0.00（稀疏化）',
    inverted: 'Inverted Dropout 倍率',
    times: x => `${x} 倍`,
    hint: '设原来的损失为 ½(w − 1.2)²，这里显示的是使加上惩罚项后的目标函数最小的权重。λ 较大时，L1 会把权重恰好变为 0，削去不需要的特征（稀疏化）；L2 不会把它变为 0，而是让整体平滑地缩小。Dropout 在训练时把输出乘以 1/(1−p)，使期望值与推理时一致。',
  },
};

function RegularizationDemo() {
  const t = REGULARIZATION[useLang()];
  const [lam, setLam] = useState(0.5);
  const [dropout, setDropout] = useState(0.2);
  const wRaw = 1.2;
  const wL2 = wRaw / (1 + lam);
  const wL1 = Math.max(0, wRaw - lam);
  const scale = 1 / Math.max(0.1, 1 - dropout);

  return (
    <DemoCard title={t.title}>
      <div className={styles.grid}>
        <DemoSlider label={t.lambda} valueText={lam.toFixed(2)} min={0} max={1.5} step={0.1} value={lam} onChange={setLam} />
        <DemoSlider label={t.dropout} valueText={`${Math.round(dropout * 100)}%`} min={0} max={0.8} step={0.1} value={dropout} onChange={setDropout} />
      </div>
      <DemoMetrics items={[
        { label: t.l2, value: wL2.toFixed(2) },
        { label: t.l1, value: wL1 === 0 ? t.sparse : wL1.toFixed(2), accent: wL1 === 0 },
        { label: t.inverted, value: t.times(scale.toFixed(2)) },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const NORMALIZATION_JA = {
  title: '入力分布がズレても、正規化＋γ, β でどう整えられるか試す',
  mean: '元の平均',
  spread: '元の広がり',
  gamma: '学習パラメータ γ',
  beta: '学習パラメータ β',
  raw: '元の値 (3 サンプル)',
  normalized: '正規化後の値',
  hint: '元の平均や広がりがどれだけ変わっても、一度「平均 0・分散 1」に揃えたあと学習可能な γ・β で最適なスケールに戻すため、深い層でも学習が安定します。',
};
const NORMALIZATION: Record<Lang, typeof NORMALIZATION_JA> = {
  ja: NORMALIZATION_JA,
  en: {
    title: 'See how normalization plus γ, β tidies up the input even when its distribution shifts',
    mean: 'Original mean',
    spread: 'Original spread',
    gamma: 'Learnable parameter γ',
    beta: 'Learnable parameter β',
    raw: 'Original values (3 samples)',
    normalized: 'Values after normalization',
    hint: 'However much the original mean and spread change, the values are first aligned to “mean 0, variance 1” and then brought back to the best scale with the learnable γ and β, so training stays stable even in deep layers.',
  },
  zh: {
    title: '即使输入分布发生偏移，试试归一化＋γ、β 如何把它调整好',
    mean: '原来的均值',
    spread: '原来的分散程度',
    gamma: '可学习参数 γ',
    beta: '可学习参数 β',
    raw: '原始值（3 个样本）',
    normalized: '归一化后的值',
    hint: '无论原来的均值和分散程度怎么变，都会先统一为“均值 0、方差 1”，再用可学习的 γ、β 恢复到最合适的尺度，所以即使在深层，学习也很稳定。',
  },
};

function NormalizationDemo() {
  const t = NORMALIZATION[useLang()];
  const [shift, setShift] = useState(10);
  const [spread, setSpread] = useState(4);
  const [gamma, setGamma] = useState(1.0);
  const [beta, setBeta] = useState(0.0);

  const raw = [-1, 0, 1].map(z => shift + spread * z);
  const mean = raw.reduce((a, b) => a + b, 0) / raw.length;
  const std = Math.sqrt(raw.reduce((a, v) => a + (v - mean) ** 2, 0) / raw.length) || 1;
  const norm = raw.map(v => gamma * ((v - mean) / std) + beta);

  return (
    <DemoCard title={t.title}>
      <div className={styles.grid}>
        <DemoSlider label={t.mean} valueText={shift.toFixed(0)} min={-20} max={20} value={shift} onChange={setShift} />
        <DemoSlider label={t.spread} valueText={spread.toFixed(1)} min={0.5} max={10} step={0.5} value={spread} onChange={setSpread} />
      </div>
      <div className={styles.grid}>
        <DemoSlider label={t.gamma} valueText={gamma.toFixed(1)} min={0.5} max={3} step={0.1} value={gamma} onChange={setGamma} />
        <DemoSlider label={t.beta} valueText={beta.toFixed(1)} min={-3} max={3} step={0.5} value={beta} onChange={setBeta} />
      </div>
      <DemoMetrics items={[
        { label: t.raw, value: raw.map(v => v.toFixed(1)).join(', ') },
        { label: t.normalized, value: norm.map(v => v.toFixed(2)).join(', '), accent: true },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const HYPERPARAMETERS_JA = {
  title: 'データ数・バッチサイズ・エポック数から、重みの更新回数（ステップ数）を計算',
  batch: (n: number) => `バッチ ${n}`,
  data: 'データ数 N',
  dataCount: (n: string) => `${n} 件`,
  epochs: 'エポック数',
  epochCount: (n: number) => `${n} epoch`,
  perEpoch: '1 エポックの更新回数',
  total: '合計更新回数',
  steps: (n: string) => `${n} step`,
  hint: 'バッチサイズを大きくすると1エポックあたりの更新回数が減ります。割り切れないときは、端数のミニバッチも1回と数えています（切り上げ）。',
};
const HYPERPARAMETERS: Record<Lang, typeof HYPERPARAMETERS_JA> = {
  ja: HYPERPARAMETERS_JA,
  en: {
    title: 'Compute the number of weight updates (steps) from the number of data points, the batch size and the number of epochs',
    batch: n => `Batch ${n}`,
    data: 'Data points N',
    dataCount: n => n,
    epochs: 'Epochs',
    epochCount: n => `${n} ${n === 1 ? 'epoch' : 'epochs'}`,
    perEpoch: 'Updates per epoch',
    total: 'Total updates',
    steps: n => `${n} ${n === '1' ? 'step' : 'steps'}`,
    hint: 'A larger batch size means fewer updates per epoch. When the data doesn’t divide evenly, the leftover mini-batch also counts as 1 update (rounding up).',
  },
  zh: {
    title: '由数据数、批大小和轮次数，计算权重的更新次数（步数）',
    batch: n => `批大小 ${n}`,
    data: '数据数 N',
    dataCount: n => `${n} 条`,
    epochs: '轮次数',
    epochCount: n => `${n} 轮`,
    perEpoch: '1 个轮次的更新次数',
    total: '总更新次数',
    steps: n => `${n} 步`,
    hint: '批大小越大，每个轮次的更新次数就越少。除不尽时，剩下的零头小批量也算作 1 次（向上取整）。',
  },
};

function HyperparametersDemo() {
  const t = HYPERPARAMETERS[useLang()];
  const [dataset, setDataset] = useState(10000);
  const [batch, setBatch] = useState(64);
  const [epochs, setEpochs] = useState(10);
  const stepsPerEpoch = Math.ceil(dataset / batch);
  const totalSteps = stepsPerEpoch * epochs;

  return (
    <DemoCard title={t.title}>
      <div className={styles.presets}>
        <button type="button" onClick={() => setBatch(32)}>{t.batch(32)}</button>
        <button type="button" onClick={() => setBatch(64)}>{t.batch(64)}</button>
        <button type="button" onClick={() => setBatch(256)}>{t.batch(256)}</button>
      </div>
      <div className={styles.grid}>
        <DemoSlider label={t.data} valueText={t.dataCount(dataset.toLocaleString())} min={1000} max={50000} step={1000} value={dataset} onChange={setDataset} />
        <DemoSlider label={t.epochs} valueText={t.epochCount(epochs)} min={1} max={50} value={epochs} onChange={setEpochs} />
      </div>
      <DemoMetrics items={[
        { label: t.perEpoch, value: t.steps(`${stepsPerEpoch}`) },
        { label: t.total, value: t.steps(totalSteps.toLocaleString()), accent: true },
      ]} />
      <p className={styles.hint}>{t.hint}</p>
    </DemoCard>
  );
}

const HARDWARE_JA = {
  title: 'モデル規模と量子化（FP32 / FP16 / INT8 / 4bit）で必要な GPU メモリはどう変わる？',
  params: 'パラメータ数',
  paramCount: (b: number) => `${b}B（${b * 10}億）`,
  share: 'RTX 4090 (VRAM 24GB) に対する重みの占有率',
  hint: (gb: string) => `推論時の重みだけで ${gb} GB 必要です（学習時は勾配や最適化手法の状態の分が加わり、さらに増えます）。1パラメータあたりのビット数を半分にすると、重みのメモリも半分になります。`,
};
const HARDWARE: Record<Lang, typeof HARDWARE_JA> = {
  ja: HARDWARE_JA,
  en: {
    title: 'How does the GPU memory you need change with model size and quantization (FP32 / FP16 / INT8 / 4bit)?',
    params: 'Parameters',
    paramCount: b => `${b}B (${b} billion)`,
    share: 'Share of an RTX 4090 (24GB VRAM) taken by the weights',
    hint: gb => `The weights alone need ${gb} GB at inference (training adds the gradients and the optimizer’s state, so it needs even more). Halving the bits per parameter halves the weights’ memory too.`,
  },
  zh: {
    title: '模型规模和量化（FP32 / FP16 / INT8 / 4bit）会让所需的 GPU 内存如何变化？',
    params: '参数量',
    paramCount: b => `${b}B（${b * 10} 亿）`,
    share: '权重占 RTX 4090（显存 24GB）的比例',
    hint: gb => `仅推理时的权重就需要 ${gb} GB（训练时还要加上梯度和优化方法的状态，所需内存更多）。把每个参数的位数减半，权重的内存也会减半。`,
  },
};

function HardwareDemo() {
  const t = HARDWARE[useLang()];
  const [paramsB, setParamsB] = useState(3);
  const [bits, setBits] = useState<32 | 16 | 8 | 4>(32);
  const bytesPerParam = bits / 8;
  const weightsGb = paramsB * bytesPerParam;
  const pct24 = Math.min(100, (weightsGb / 24) * 100);

  return (
    <DemoCard title={t.title}>
      <div className={styles.presets}>
        <button type="button" aria-pressed={bits === 32} onClick={() => setBits(32)}>FP32 (4B)</button>
        <button type="button" aria-pressed={bits === 16} onClick={() => setBits(16)}>FP16/BF16 (2B)</button>
        <button type="button" aria-pressed={bits === 8} onClick={() => setBits(8)}>INT8 (1B)</button>
        <button type="button" aria-pressed={bits === 4} onClick={() => setBits(4)}>4bit (0.5B)</button>
      </div>
      <DemoSlider label={t.params} valueText={t.paramCount(paramsB)} min={1} max={70} value={paramsB} onChange={setParamsB} />
      <DemoBar label={t.share} pct={pct24} detail={`${weightsGb.toFixed(1)} GB / 24 GB`} />
      <p className={styles.hint}>{t.hint(weightsGb.toFixed(1))}</p>
    </DemoCard>
  );
}

export function renderNnDemo(key: string) {
  switch (key) {
    case 'nn/perceptron': return <PerceptronDemo />;
    case 'nn/activations': return <ActivationsDemo />;
    case 'nn/losses': return <LossesDemo />;
    case 'nn/backpropagation': return <BackpropDemo />;
    case 'nn/optimizers': return <OptimizersDemo />;
    case 'nn/initialization': return <InitializationDemo />;
    case 'nn/regularization': return <RegularizationDemo />;
    case 'nn/normalization': return <NormalizationDemo />;
    case 'nn/hyperparameters': return <HyperparametersDemo />;
    case 'nn/hardware': return <HardwareDemo />;
    default: return null;
  }
}
