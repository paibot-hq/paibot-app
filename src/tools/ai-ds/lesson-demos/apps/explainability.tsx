import { useEffect, useState, type ReactNode } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth, useReducedMotion } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { type Lang, useLang } from '../lang';
import { bilinear, F, gradCam, integratedGradients, where, type Grid } from './explainability-math';

// apps/explainability's demos. grad-cam-grid (steps[3]): Grad-CAM worked through on two 3×3 feature maps, in four stages
// (the gradients' spatial means, the weighted sum, ReLU, the map enlarged to the image). ig-saturation (steps[5]): on
// F(x) = 1 − ReLU(1 − x) the gradient at x = 2 is 0 though F went from 0 to 1; Integrated Gradients sums the gradients along
// the path from the baseline x' = 0 and gets the 1 back.

// Up to `digits` decimals without trailing zeros; "−" for minus, never "−0".
const trim = (x: number, digits = 3) => {
  const s = fmt(x, digits);
  return s.includes('.') ? s.replace(/\.?0+$/, '') : s;
};
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

// ---------- grad-cam-grid ----------

const A1: Grid = [[0, 1, 2], [0, 2, 3], [0, 1, 1]];
const A2: Grid = [[2, 1, 0], [3, 1, 0], [1, 0, 0]];
const MAPS = [A1, A2];
const GRADS: Record<'cat' | 'dog', { label: Record<Lang, string>; name: Record<Lang, string>; grads: Grid[] }> = {
  cat: { label: { ja: '猫', en: 'Cat', zh: '猫' }, name: { ja: '猫', en: 'cat', zh: '猫' }, grads: [[[0.2, 0.3, 0.4], [0.2, 0.3, 0.4], [0.2, 0.3, 0.4]], [[-0.1, -0.1, -0.1], [-0.1, -0.1, -0.1], [-0.1, -0.1, -0.1]]] },
  dog: { label: { ja: '犬', en: 'Dog', zh: '狗' }, name: { ja: '犬', en: 'dog', zh: '狗' }, grads: [[[-0.2, -0.2, -0.2], [-0.2, -0.2, -0.2], [-0.2, -0.2, -0.2]], [[0.5, 0.4, 0.3], [0.5, 0.4, 0.3], [0.5, 0.4, 0.3]]] },
};

const CAM_T = {
  ja: {
    title: 'クラスを切り替えて、Grad-CAM の4つの段を追う',
    classGroup: 'クラス',
    nothing: 'このクラスを押し上げる領域はありません。',
    status: (label: string, at: string, max: string, side: 'right' | 'left' | 'center') =>
      `${label}：${at}が最も強く（${max}）、${{ right: '右側', left: '左側', center: '中央' }[side]}が強調されます。`,
    s0: '最後の畳み込み層の特徴マップ',
    s0text: 'A¹ は右側の部品、A² は左側の部品に反応するチャネルです（色が濃いほど大きい）。',
    mapAria: (sup: string) => `特徴マップ A${sup}`,
    s1: '① 勾配の空間平均 α',
    s1text: [(name: string) => `${name}のスコアをチャネル k の特徴マップで微分した勾配（9マス）を平均して、1つの数 α`, ' にします。'] as const,
    gradAria: (k: number) => `チャネル${k}の勾配のマップ`,
    unmean: '9マスに戻す',
    doMean: '9マスを平均する',
    s2: '② 重み付き和 α₁A¹ + α₂A²',
    s2text: (a1: string, a2: string) => `α₁ = ${a1}、α₂ = ${a2} を掛けて足します。`,
    s2neg: (n: number) => `赤いマス（${n}個）は負：このクラスのスコアを下げる向きの場所です。`,
    sumAria: '重み付き和のマップ',
    s3: '③ ReLU（負のマスを 0 に）',
    s3text: (name: string) => `負だったマス（赤の点線）は 0 になり、${name}を押し上げる場所だけが残ります。`,
    reluAria: 'ReLU 後のマップ',
    s4: '④ 入力画像の大きさに拡大したヒートマップ',
    s4text: (at: string, max: string) => `3×3 をなめらかに拡大して重ねます（色が濃いほど注目）。最大は${at}の ${max} です。`,
    heatAria: (name: string, at: string | null) => `${name}のヒートマップ。${at ? `${at}が最も強い` : '強調される場所なし'}`,
  },
  en: {
    title: 'Switch the class and follow the 4 stages of Grad-CAM',
    classGroup: 'Class',
    nothing: 'No region pushes up the score of this class.',
    status: (label: string, at: string, max: string, side: 'right' | 'left' | 'center') =>
      `${label}: ${at} is strongest (${max}), so ${{ right: 'the right side', left: 'the left side', center: 'the center' }[side]} is highlighted.`,
    s0: 'Feature maps of the last convolutional layer',
    s0text: 'A¹ is a channel that responds to parts on the right, and A² to parts on the left (the darker, the larger).',
    mapAria: (sup: string) => `Feature map A${sup}`,
    s1: '① Spatial mean of the gradients, α',
    s1text: [(name: string) => `Average the gradient (9 cells) of the ${name} score with respect to channel k's feature map into a single number, α`, '.'] as const,
    gradAria: (k: number) => `Gradient map of channel ${k}`,
    unmean: 'Back to 9 cells',
    doMean: 'Average the 9 cells',
    s2: '② Weighted sum α₁A¹ + α₂A²',
    s2text: (a1: string, a2: string) => `Multiply by α₁ = ${a1} and α₂ = ${a2} and add. `,
    s2neg: (n: number) => `The red cells (${n}) are negative: places that push this class's score down.`,
    sumAria: 'Map of the weighted sum',
    s3: '③ ReLU (negative cells to 0)',
    s3text: (name: string) => `The cells that were negative (dotted red) become 0, and only the places that push up ${name} remain.`,
    reluAria: 'Map after ReLU',
    s4: '④ Heat map enlarged to the size of the input image',
    s4text: (at: string, max: string) => `The 3×3 map is smoothly enlarged and overlaid (the darker, the more focus). The maximum is ${max}, at ${at}.`,
    heatAria: (name: string, at: string | null) => `Heat map for ${name}. ${at ? `Strongest at ${at}` : 'Nothing highlighted'}`,
  },
  zh: {
    title: '切换类别，跟踪 Grad-CAM 的 4 个阶段',
    classGroup: '类别',
    nothing: '没有推高该类别得分的区域。',
    status: (label: string, at: string, max: string, side: 'right' | 'left' | 'center') =>
      `${label}：${at}最强（${max}），${{ right: '右侧', left: '左侧', center: '中央' }[side]}被突出显示。`,
    s0: '最后一个卷积层的特征图',
    s0text: 'A¹ 是对右侧部件起反应的通道，A² 是对左侧部件起反应的通道（颜色越深，值越大）。',
    mapAria: (sup: string) => `特征图 A${sup}`,
    s1: '① 梯度的空间平均 α',
    s1text: [(name: string) => `把${name}的得分对通道 k 的特征图求导得到的梯度（9 格）取平均，变成 1 个数 α`, '。'] as const,
    gradAria: (k: number) => `通道 ${k} 的梯度图`,
    unmean: '恢复为 9 格',
    doMean: '对 9 格取平均',
    s2: '② 加权和 α₁A¹ + α₂A²',
    s2text: (a1: string, a2: string) => `乘以 α₁ = ${a1}、α₂ = ${a2} 后相加。`,
    s2neg: (n: number) => `红色的格子（${n} 个）为负：是使该类别得分下降的位置。`,
    sumAria: '加权和的图',
    s3: '③ ReLU（负的格子变为 0）',
    s3text: (name: string) => `原本为负的格子（红色点线）变为 0，只留下推高${name}的位置。`,
    reluAria: 'ReLU 之后的图',
    s4: '④ 放大到输入图像大小的热力图',
    s4text: (at: string, max: string) => `把 3×3 平滑地放大后叠加（颜色越深，越受关注）。最大值是${at}的 ${max}。`,
    heatAria: (name: string, at: string | null) => `${name}的热力图。${at ? `${at}最强` : '没有被突出显示的位置'}`,
  },
} satisfies Record<Lang, unknown>;
const SUB = ['₁', '₂'], SUP = ['¹', '²'];

type Tone = 'neg' | 'zeroed' | 'max' | undefined;
// A map as numbered cells. shade(i, j) in 0…1 tints a cell; tone marks it (red for negative, dashed red for "was negative").
function Cells({ grid, cell, digits = 1, shade, tone, label }: {
  grid: Grid; cell: number; digits?: number; shade?: (x: number) => number; tone?: (i: number, j: number) => Tone; label: string;
}) {
  const n = grid.length, size = cell * n + 2;
  return <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} style={{ flex: '0 0 auto' }}>
    {grid.map((row, i) => row.map((x, j) => {
      const t = tone?.(i, j), x0 = 1 + j * cell, y0 = 1 + i * cell;
      return <g key={`${i}${j}`}>
        <rect x={x0} y={y0} width={cell} height={cell} className={f.fAccent} fillOpacity={shade ? clamp(shade(x), 0, 1) * 0.5 : 0} />
        <rect x={x0 + 0.5} y={y0 + 0.5} width={cell - 1} height={cell - 1}
          className={`${t === 'neg' || t === 'zeroed' ? f.sError : t === 'max' ? f.sAccent : f.sLine} ${t === 'zeroed' ? f.dash : ''}`}
          strokeWidth={t ? 2 : 1} />
        <text x={x0 + cell / 2} y={y0 + cell / 2 + 4.5} textAnchor="middle" className={t === 'neg' ? f.tError : t === 'max' ? f.tAccent : f.tText}
          style={cell < 38 ? { fontSize: 11 } : undefined}>{trim(x, digits)}</text>
      </g>;
    }))}
  </svg>;
}

// A gradient map whose nine cells slide together into one, their mean, as t goes 0 → 1.
function MeanCells({ grid, mean, t, cell, label }: { grid: Grid; mean: number; t: number; cell: number; label: string }) {
  const size = cell * 3 + 2, centre = 1 + cell;
  return <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} style={{ flex: '0 0 auto' }}>
    {grid.map((row, i) => row.map((x, j) => {
      const x0 = 1 + j * cell + (centre - (1 + j * cell)) * t, y0 = 1 + i * cell + (centre - (1 + i * cell)) * t;
      const fade = i === 1 && j === 1 ? 1 : 1 - t;
      return <g key={`${i}${j}`} opacity={fade}>
        <rect x={x0 + 0.5} y={y0 + 0.5} width={cell - 1} height={cell - 1} className={f.sLine} />
        {t < 0.5 && <text x={x0 + cell / 2} y={y0 + cell / 2 + 4} textAnchor="middle" className={f.tText} style={{ fontSize: 11 }}>{trim(x, 1)}</text>}
      </g>;
    }))}
    {t >= 0.5 && <g opacity={Math.min(1, (t - 0.5) * 2)}>
      <rect x={centre - 4} y={centre - 4} width={cell + 8} height={cell + 8} rx={4} className={f.sAccent} strokeWidth={2} />
      <text x={centre + cell / 2} y={centre + cell / 2 + 4.5} textAnchor="middle" className={f.tAccent}>{trim(mean, 2)}</text>
    </g>}
  </svg>;
}

function Stage({ title, children, text }: { title: ReactNode; children: ReactNode; text?: ReactNode }) {
  return <div style={{ borderTop: '1px solid var(--line)', paddingTop: 8, display: 'grid', gap: 6 }}>
    <b style={{ fontSize: '.95rem' }}>{title}</b>
    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}>{children}</div>
    {text && <p className={f.readout}>{text}</p>}
  </div>;
}

function GradCamGrid() {
  const lang = useLang(), tx = CAM_T[lang];
  const [cls, setCls] = useState<'cat' | 'dog'>('cat');
  const [t, setT] = useState(0); // the averaging animation, 0 (nine cells) → 1 (their mean)
  const [playing, setPlaying] = useState(false);
  const reducedMotion = useReducedMotion();
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const grads = GRADS[cls].grads, label = GRADS[cls].label[lang], name = GRADS[cls].name[lang];
  const cam = gradCam(MAPS, grads);
  const heat = Math.max(150, Math.min(width, 240));
  const sub = 30, px = heat / sub;

  useEffect(() => {
    if (!playing || reducedMotion) return;
    let raf = 0;
    const start = performance.now();
    const frame = (time: number) => {
      const p = Math.min(1, (time - start) / 1100);
      setT(p < 0.15 ? 0 : (p - 0.15) / 0.85);
      if (p < 1) raf = requestAnimationFrame(frame); else setPlaying(false);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [playing, reducedMotion]);
  const choose = (key: 'cat' | 'dog') => { setCls(key); setPlaying(false); setT(0); };

  const featureShade = (x: number) => x / 3;
  const top = Math.max(1e-9, ...cam.sum.flat().map(Math.abs));
  const negatives = cam.sum.flat().filter(x => x < 0).length;
  const heatCells: { i: number; j: number; v: number }[] = [];
  for (let i = 0; i < sub; i++) for (let j = 0; j < sub; j++) {
    heatCells.push({ i, j, v: bilinear(cam.cam, (j + 0.5) / sub * 3 - 0.5, (i + 0.5) / sub * 3 - 0.5) });
  }

  return (
    <DemoCard title={tx.title}>
      <div className={f.row} role="group" aria-label={tx.classGroup}>
        {(['cat', 'dog'] as const).map(key => <button key={key} type="button" className={f.button} aria-pressed={cls === key}
          onClick={() => choose(key)}>{GRADS[key].label[lang]}</button>)}
      </div>
      <p className={f.status} data-tone={cam.nothing ? 'warn' : 'ok'} aria-live="polite">
        {cam.nothing ? tx.nothing
          : tx.status(label, cam.at ? where(cam.at, lang) : '', trim(cam.max, 2), cam.at && cam.at[1] === 2 ? 'right' : cam.at && cam.at[1] === 0 ? 'left' : 'center')}
      </p>
      <div ref={wrapRef} style={{ display: 'grid', gap: 10 }}>
        <Stage title={tx.s0}
          text={<>{tx.s0text}</>}>
          {MAPS.map((map, k) => <div key={k} style={{ display: 'grid', gap: 2, justifyItems: 'start' }}>
            <span className={f.readout}>A{SUP[k]}</span>
            <Cells grid={map} cell={40} digits={0} shade={featureShade} label={tx.mapAria(SUP[k])} />
          </div>)}
        </Stage>
        <Stage title={<>{tx.s1}<sub>k</sub></>}
          text={<>{tx.s1text[0](name)}<sub>k</sub>{tx.s1text[1]}</>}>
          {grads.map((g, k) => <div key={k} style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <MeanCells grid={g} mean={cam.alphas[k]} t={reducedMotion ? 0 : t} cell={34} label={tx.gradAria(k + 1)} />
            <span className={f.readout} style={{ whiteSpace: 'nowrap' }}>→ <b>α{SUB[k]} = {trim(cam.alphas[k], 2)}</b></span>
          </div>)}
          {!reducedMotion && <button type="button" className={f.button} disabled={playing}
            onClick={() => { if (t >= 1) setT(0); else setPlaying(true); }}>{t >= 1 ? tx.unmean : tx.doMean}</button>}
        </Stage>
        <Stage title={tx.s2}
          text={<>{tx.s2text(trim(cam.alphas[0], 2), trim(cam.alphas[1], 2))}{negatives > 0
            ? tx.s2neg(negatives) : ''}</>}>
          <Cells grid={cam.sum} cell={44} digits={2} shade={x => Math.max(0, x) / top}
            tone={(i, j) => (cam.sum[i][j] < 0 ? 'neg' : undefined)} label={tx.sumAria} />
        </Stage>
        <Stage title={tx.s3}
          text={<>{tx.s3text(name)}</>}>
          <Cells grid={cam.cam} cell={44} digits={2} shade={x => x / Math.max(1e-9, cam.max)}
            tone={(i, j) => (cam.sum[i][j] < 0 ? 'zeroed' : cam.at && cam.at[0] === i && cam.at[1] === j ? 'max' : undefined)} label={tx.reluAria} />
        </Stage>
        <Stage title={tx.s4}
          text={cam.nothing ? tx.nothing
            : <>{tx.s4text(cam.at ? where(cam.at, lang) : '', trim(cam.max, 2))}</>}>
          <div className={f.svgWrap} style={{ width: 'auto' }}>
            <svg width={heat} height={heat} viewBox={`0 0 ${heat} ${heat}`} role="img"
              aria-label={tx.heatAria(name, cam.at ? where(cam.at, lang) : null)} style={{ margin: 0 }}>
              <rect x={0.5} y={0.5} width={heat - 1} height={heat - 1} className={f.sLine} />
              {heatCells.map(({ i, j, v }) => v > 1e-9 && <rect key={`${i}-${j}`} x={j * px} y={i * px} width={px + 0.4} height={px + 0.4}
                className={f.fAccent} fillOpacity={0.85 * v / Math.max(1e-9, cam.max)} />)}
              {[1, 2].map(k => <g key={k}>
                <line x1={k * heat / 3} x2={k * heat / 3} y1={0} y2={heat} className={`${f.sMuted} ${f.dash}`} strokeOpacity={0.5} />
                <line y1={k * heat / 3} y2={k * heat / 3} x1={0} x2={heat} className={`${f.sMuted} ${f.dash}`} strokeOpacity={0.5} />
              </g>)}
            </svg>
          </div>
        </Stage>
      </div>
    </DemoCard>
  );
}

// ---------- ig-saturation ----------

const X_MAX = 3;

const IG_T = {
  ja: {
    zero: 'x = 0：入力がベースラインと同じなので帰属は 0 です。',
    below: (v: string) => `x < 1 では入力での勾配も 1 で、IG と勾配×入力がどちらも ${v} で一致します。`,
    above: (v: string) => `入力での勾配は 0（出力が頭打ち）ですが、F は 0 から ${v} に変わっています。IG はこの変化を拾います。`,
    title: '入力 x と分割数 m を動かして、勾配と IG を比べる',
    gradAt: '入力での勾配 ∂F/∂x = ',
    gti: '勾配×入力',
    open: '（', close: '）',
    igNote: '（入力が x′ = 0 から x に変わって、出力 F が変わった分）',
    aria: (m: number) => `F(x) = 1 − ReLU(1 − x) のグラフと、0 から x までの直線上の ${m} 個の点の勾配の棒`,
    strip: '直線上の各点の勾配（1 か 0）',
    input: '入力 x',
    summary: 'm 個の点で近似する',
    explain: 'IG は、x′ = 0 から x までの直線上の勾配を平均して (x − x′) を掛けたものです。直線上の m 個の点で近似すると：',
    approx: 'IG の近似',
    grad: '勾配',
    exact: '正確な値',
    diff: '差',
    gap: '　',
    m1: 'm = 1：直線上の点が x だけなので、勾配×入力と同じです。',
    bound: '（m を増やすと、上下しながら正確な値に近づきます）',
    steps: '分割数 m',
  },
  en: {
    zero: 'x = 0: the input is the same as the baseline, so the attribution is 0.',
    below: (v: string) => `For x < 1, the gradient at the input is also 1, and IG and gradient × input both equal ${v}.`,
    above: (v: string) => `The gradient at the input is 0 (the output has leveled off), yet F changed from 0 to ${v}. IG picks up this change.`,
    title: 'Move the input x and the number of steps m, and compare the gradient with IG',
    gradAt: 'Gradient at the input ∂F/∂x = ',
    gti: 'gradient × input',
    open: ' (', close: ')',
    igNote: '(how much the output F changed as the input went from x′ = 0 to x)',
    aria: (m: number) => `Graph of F(x) = 1 − ReLU(1 − x), and bars for the gradients at ${m} points on the straight line from 0 to x`,
    strip: 'Gradient at each point on the line (1 or 0)',
    input: 'Input x',
    summary: 'Approximate with m points',
    explain: 'IG is the average of the gradients along the straight line from x′ = 0 to x, multiplied by (x − x′). Approximated with m points on the line:',
    approx: 'Approximate IG',
    grad: 'gradient',
    exact: 'Exact value',
    diff: 'Difference',
    gap: '  ',
    m1: 'm = 1: the only point on the line is x, so this is the same as gradient × input.',
    bound: ' (as m grows, it approaches the exact value, going up and down)',
    steps: 'Number of steps m',
  },
  zh: {
    zero: 'x = 0：输入与基线相同，所以归因为 0。',
    below: (v: string) => `x < 1 时，输入处的梯度也是 1，IG 与梯度×输入都等于 ${v}。`,
    above: (v: string) => `输入处的梯度为 0（输出已经到顶），但 F 从 0 变成了 ${v}。IG 能捕捉到这个变化。`,
    title: '移动输入 x 和分割数 m，比较梯度与 IG',
    gradAt: '输入处的梯度 ∂F/∂x = ',
    gti: '梯度×输入',
    open: '（', close: '）',
    igNote: '（输入从 x′ = 0 变为 x 时，输出 F 变化的量）',
    aria: (m: number) => `F(x) = 1 − ReLU(1 − x) 的图像，以及从 0 到 x 的直线上 ${m} 个点的梯度柱`,
    strip: '直线上各点的梯度（1 或 0）',
    input: '输入 x',
    summary: '用 m 个点近似',
    explain: 'IG 是把从 x′ = 0 到 x 的直线上的梯度取平均，再乘以 (x − x′)。用直线上的 m 个点近似：',
    approx: 'IG 的近似',
    grad: '梯度',
    exact: '精确值',
    diff: '差',
    gap: '　',
    m1: 'm = 1：直线上的点只有 x，所以与梯度×输入相同。',
    bound: '（增大 m，会上下波动地逼近精确值）',
    steps: '分割数 m',
  },
} satisfies Record<Lang, unknown>;

function IgSaturation() {
  const tx = IG_T[useLang()];
  const [x10, setX10] = useState(20);
  const [m, setM] = useState(10);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const x = x10 / 10;
  const ig = integratedGradients(x10, m);

  const w = Math.max(260, width), g = { l: 34, r: 14, t: 14 };
  const graphH = 150, stripTop = graphH + 34, stripH = 46, h = stripTop + stripH + 30;
  const X = (v: number) => g.l + v / X_MAX * (w - g.l - g.r);
  const Y = (v: number) => g.t + (1.2 - v) / 1.2 * (graphH - g.t);
  const S = (v: number) => stripTop + stripH - v * stripH;
  const spacing = (X(x) - X(0)) / Math.max(1, m);
  const barW = clamp(spacing * 0.6, 2, 10);

  const notes: string[] = [];
  if (x10 === 0) notes.push(tx.zero);
  else if (x10 < 10) notes.push(tx.below(trim(x)));
  else notes.push(tx.above(trim(F(x))));

  return (
    <DemoCard title={tx.title}>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{tx.gradAt}{ig.gradient}</span>
        <span className={f.line}>{tx.open}{tx.gti} = {ig.gradient} × {x.toFixed(1)} = {trim(ig.gradTimesInput)}{tx.close}</span>
        <span className={f.big}>IG = F(x) − F(0) = {trim(ig.exact)}</span>
        <span className={f.line}>{tx.igNote}</span>
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={tx.aria(m)}>
          {[0, 0.5, 1].map(v => <g key={v}>
            <line x1={g.l} x2={w - g.r} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={g.l - 6} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{v}</text>
          </g>)}
          {[0, 1, 2, 3].map(v => <text key={v} x={X(v)} y={graphH + 16} textAnchor="middle" className={f.tMuted}>{v}</text>)}
          <line x1={g.l} x2={w - g.r} y1={Y(0)} y2={Y(0)} className={f.sMuted} />
          <text x={w - g.r} y={g.t + 2} textAnchor="end" className={f.tText}>F(x)</text>
          <polyline points={`${X(0)},${Y(0)} ${X(1)},${Y(1)} ${X(3)},${Y(1)}`} className={f.sAccent} strokeWidth={2.5} fill="none" />
          <text x={X(0) + 4} y={Y(0) - 6} className={f.tMuted}>x′ = 0</text>
          {x10 > 0 && <rect x={X(0)} y={Y(0) - 3} width={X(x) - X(0)} height={6} className={f.fSoft} />}
          {ig.points.map(q => <circle key={q.k} cx={X(q.x)} cy={Y(F(q.x))} r={m > 25 ? 2.5 : 3.5} className={f.fText} fillOpacity={0.75} />)}
          <line x1={X(x)} x2={X(x)} y1={Y(1.15)} y2={S(0)} className={`${f.sError} ${f.dash}`} strokeWidth={1.2} />
          <circle cx={X(x)} cy={Y(F(x))} r={7} className={f.fAccent} />
          <text x={clamp(X(x) + (x > 2.4 ? -8 : 8), 0, w)} y={Y(1.15) + 4} textAnchor={x > 2.4 ? 'end' : 'start'} className={f.tAccent}>x = {x.toFixed(1)}</text>
          <text x={g.l} y={stripTop - 8} className={f.tText}>{tx.strip}</text>
          <line x1={g.l} x2={w - g.r} y1={S(0)} y2={S(0)} className={f.sMuted} />
          <line x1={g.l} x2={w - g.r} y1={S(1)} y2={S(1)} className={`${f.sLine} ${f.dash}`} />
          <text x={g.l - 6} y={S(1) + 4} textAnchor="end" className={f.tMuted}>1</text>
          <text x={g.l - 6} y={S(0) + 4} textAnchor="end" className={f.tMuted}>0</text>
          {ig.points.map(q => q.grad
            ? <rect key={q.k} x={X(q.x) - barW / 2} y={S(1)} width={barW} height={stripH} className={f.fAccent} fillOpacity={0.7} />
            : <rect key={q.k} x={X(q.x) - barW / 2} y={S(0) - 3} width={barW} height={3} className={f.fMuted} />)}
          {[0, 1, 2, 3].map(v => <text key={v} x={X(v)} y={S(0) + 16} textAnchor="middle" className={f.tMuted}>{v}</text>)}
        </svg>
      </div>
      <p className={f.readout}>{notes.map(note => <span key={note} className={f.line}>{note}</span>)}</p>
      <DemoStepper label={tx.input} valueText={x.toFixed(1)} min={0} max={X_MAX} step={0.1} value={x}
        onChange={v => setX10(clamp(Math.round(v * 10), 0, 30))} />
      <details className={f.more}>
        <summary>{tx.summary}</summary>
        <p className={f.readout}>
          <span className={f.line}>{tx.explain}</span>
          <span className={f.line}><b>{tx.approx}</b> (x − x′) × (1/m) Σ {tx.grad} = {x.toFixed(1)} × {ig.points.reduce((s, q) => s + q.grad, 0)}/{m} = <b>{trim(ig.approx)}</b></span>
          <span className={f.line}><b>{tx.exact}</b> F(x) − F(0) = min(x, 1) = {trim(ig.exact)}{tx.gap}<b>{tx.diff}</b> = {trim(ig.diff)}</span>
          {m === 1 && <span className={f.line}>{tx.m1}</span>}
          <span className={f.line} style={{ fontSize: '.8rem' }}>|{tx.diff}| ≤ (x − x′)/m = {trim(ig.bound)}{tx.gap}{tx.bound}</span>
        </p>
        <DemoStepper label={tx.steps} valueText={String(m)} min={1} max={50} step={1} value={m}
          onChange={v => setM(clamp(Math.round(v), 1, 50))} />
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'grad-cam-grid': () => <GradCamGrid />,
  'ig-saturation': () => <IgSaturation />,
};
