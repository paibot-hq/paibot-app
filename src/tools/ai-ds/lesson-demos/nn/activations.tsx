import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { LOG_MIN, chain, chainText, logPos, sig3, slope, type Act } from './activations-math';

// nn/activations's demos. derivative-chain (step 3): n layers with the same input z; each layer's slope f'(z) as a bar and
// their product on a log scale, which for a sigmoid shrinks as 0.25ⁿ at best (the vanishing gradient).

const ACTS: { key: Act; label: Record<Lang, string>; formula: Record<Lang, string> }[] = [
  { key: 'sigmoid', label: { ja: 'シグモイド', en: 'Sigmoid', zh: 'sigmoid' },
    formula: { ja: 'σ′(z) = σ(z)(1 − σ(z))', en: 'σ′(z) = σ(z)(1 − σ(z))', zh: 'σ′(z) = σ(z)(1 − σ(z))' } },
  { key: 'tanh', label: { ja: 'tanh', en: 'tanh', zh: 'tanh' },
    formula: { ja: 'tanh′(z) = 1 − tanh²(z)', en: 'tanh′(z) = 1 − tanh²(z)', zh: 'tanh′(z) = 1 − tanh²(z)' } },
  { key: 'relu', label: { ja: 'ReLU', en: 'ReLU', zh: 'ReLU' },
    formula: { ja: 'ReLU′(z) = 1（z > 0）、0（z < 0）', en: 'ReLU′(z) = 1 (z > 0), 0 (z < 0)', zh: 'ReLU′(z) = 1（z > 0），0（z < 0）' } },
];

interface Words {
  title: string; undefinedAt0: string; zero: string; flat: (p: string) => string; prod: (p: string, pinned: boolean) => string;
  slopes: (z: string) => string; undef: string; nProd: (n: number) => string; sep: string; barsAria: (n: number) => string;
  layer: (i: number) => string; logAria: (v: string) => string; logAxis: string; nLabel: string; zLabel: string;
  note1: string; note2: string;
}
const T = {
  ja: {
    title: '層の数と活性化関数を変えて、微分の積を見る',
    undefinedAt0: '原点では微分が定義されない（実装の規約で 0 か 1 を使う）',
    zero: '0（勾配が流れない）',
    flat: p => `微分の積 = ${p}：勾配はほとんど縮みません。`,
    prod: (p, pinned) => `微分の積 = ${p}${pinned ? '（10⁻⁷ より小さいので、目盛りの左端に張り付けています）' : ''}`,
    slopes: z => `各層の微分 f′(${z})`,
    undef: '定義されない',
    nProd: n => `${n} 層の積`,
    sep: '　',
    barsAria: n => `${n} 層それぞれの微分 f′(z) の棒`,
    layer: i => `層${i}`,
    logAria: v => `微分の積の対数目盛：${v}`,
    logAxis: '微分の積（対数目盛）',
    nLabel: '層の数 n',
    zLabel: '各層への入力 z',
    note1: '重みは考えず、活性化関数の微分だけを掛けています。',
    note2: 'ここでは全層の z をそろえていますが、実際には層ごとに z が違うので、積はここで見る最大値よりさらに小さくなりえます。',
  },
  en: {
    title: 'Change the number of layers and the activation function, and watch the product of the derivatives',
    undefinedAt0: 'The derivative is not defined at the origin (implementations use 0 or 1 by convention)',
    zero: '0 (no gradient flows)',
    flat: p => `Product of the derivatives = ${p}: the gradient barely shrinks.`,
    prod: (p, pinned) => `Product of the derivatives = ${p}${pinned ? ' (smaller than 10⁻⁷, so it is pinned to the left end of the scale)' : ''}`,
    slopes: z => `Each layer's derivative f′(${z})`,
    undef: 'not defined',
    nProd: n => `Product over ${n} layers`,
    sep: ' · ',
    barsAria: n => `Bars of the derivative f′(z) for each of the ${n} layers`,
    layer: i => `L${i}`,
    logAria: v => `Product of the derivatives on a log scale: ${v}`,
    logAxis: 'Product of the derivatives (log scale)',
    nLabel: 'Number of layers n',
    zLabel: 'Input to each layer z',
    note1: 'The weights are left out; only the derivatives of the activation function are multiplied.',
    note2: 'Here every layer gets the same z, but in a real network z differs from layer to layer, so the product can be even smaller than the maximum you see here.',
  },
  zh: {
    title: '改变层数和激活函数，观察导数的乘积',
    undefinedAt0: '在原点处导数没有定义（实现中按约定取 0 或 1）',
    zero: '0（梯度传不过去）',
    flat: p => `导数的乘积 = ${p}：梯度几乎没有缩小。`,
    prod: (p, pinned) => `导数的乘积 = ${p}${pinned ? '（小于 10⁻⁷，所以固定在刻度的左端）' : ''}`,
    slopes: z => `各层的导数 f′(${z})`,
    undef: '没有定义',
    nProd: n => `${n} 层的乘积`,
    sep: '　',
    barsAria: n => `${n} 层各自的导数 f′(z) 的柱`,
    layer: i => `层${i}`,
    logAria: v => `导数乘积的对数刻度：${v}`,
    logAxis: '导数的乘积（对数刻度）',
    nLabel: '层数 n',
    zLabel: '各层的输入 z',
    note1: '这里不考虑权重，只把激活函数的导数相乘。',
    note2: '这里让所有层的 z 都相同，但实际上每层的 z 都不同，所以乘积可能比这里看到的最大值还要小。',
  },
} satisfies Record<Lang, Words>;
const SUP = ['⁰', '¹', '²', '³', '⁴', '⁵', '⁶', '⁷'];

function DerivativeChain() {
  const lang = useLang(), t: Words = T[lang];
  const [n, setN] = useState(4);
  const [act, setAct] = useState<Act>('sigmoid');
  const [z, setZ] = useState(0);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(280, width);
  const d = slope(act, z);
  const prod = chain(act, z, n);
  const info = ACTS.find(a => a.key === act)!;

  // The slopes, one bar a layer, on a scale of 0 to 1.
  const h = 150, g = { l: 34, r: 8, t: 10, b: 24 };
  const slot = (w - g.l - g.r) / n, bw = Math.min(30, slot * 0.6);
  const Y = (v: number) => g.t + (1 - v) * (h - g.t - g.b);
  // The product on a log scale from 10⁻⁷ to 1.
  const lh = 64, lx0 = 14, lx1 = w - 14;
  const LX = (p: number) => lx0 + p * (lx1 - lx0);
  const lp = prod !== null && prod > 0 ? logPos(prod) : null;

  let status: string, tone: 'ok' | 'warn' | undefined;
  if (prod === null) { status = t.undefinedAt0; tone = undefined; }
  else if (prod === 0) { status = t.zero; tone = 'warn'; }
  else if (prod >= 0.5) { status = t.flat(sig3(prod)); tone = 'ok'; }
  else { status = t.prod(sig3(prod), !!lp?.pinned); tone = prod < 0.01 ? 'warn' : undefined; }

  return (
    <DemoCard title={t.title}>
      <div className={f.row}>
        {ACTS.map(a => <button key={a.key} type="button" className={f.button} aria-pressed={act === a.key} onClick={() => setAct(a.key)}>{a.label[lang]}</button>)}
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>{info.formula[lang]}</span>
        <span className={f.line}><b>{t.slopes(fmt(z, 1))}</b> = {d === null ? t.undef : sig3(d)}{t.sep}<b>{t.nProd(n)}</b> = {prod === null || d === null ? '—' : d > 0 ? chainText(d, n) : '0'}</span>
      </p>
      <p className={f.status} data-tone={tone} aria-live="polite">{status}</p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.barsAria(n)}>
          {[0, 0.25, 0.5, 0.75, 1].map(v => <g key={v}>
            <line x1={g.l} x2={w - g.r} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={g.l - 5} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{v}</text>
          </g>)}
          {Array.from({ length: n }, (_, i) => {
            const cx = g.l + slot * (i + 0.5);
            return <g key={i}>
              {d !== null && d > 0 && <rect x={cx - bw / 2} y={Y(d)} width={bw} height={Y(0) - Y(d)} className={f.fAccent} />}
              {d === null && <text x={cx} y={Y(0) - 6} textAnchor="middle" className={f.tMuted}>?</text>}
              {d === 0 && <text x={cx} y={Y(0) - 6} textAnchor="middle" className={f.tMuted}>0</text>}
              <text x={cx} y={h - 6} textAnchor="middle" className={f.tMuted}>{n <= 6 ? t.layer(i + 1) : i + 1}</text>
            </g>;
          })}
        </svg>
      </div>
      <div className={f.svgWrap}>
        <svg width={w} height={lh} viewBox={`0 0 ${w} ${lh}`} role="img" aria-label={t.logAria(prod === null ? t.undef : sig3(prod))}>
          <rect x={lx0} y={10} width={lx1 - lx0} height={16} className={f.sLine} />
          {lp && !lp.pinned && <rect x={lx0} y={10} width={Math.max(2, LX(lp.pos) - lx0)} height={16} className={f.fAccent} />}
          {lp?.pinned && <line x1={lx0 + 1} x2={lx0 + 1} y1={6} y2={30} className={f.sAccent} strokeWidth={3} />}
          {Array.from({ length: -LOG_MIN + 1 }, (_, k) => {
            const e = LOG_MIN + k, x = LX(k / -LOG_MIN);
            return <g key={e}>
              <line x1={x} x2={x} y1={26} y2={31} className={f.sMuted} />
              {(w >= 340 || k % 2 === 0 || e === 0) && <text x={x} y={46} textAnchor="middle" className={f.tMuted}>{e === 0 ? '1' : `10${'⁻' + SUP[-e]}`}</text>}
            </g>;
          })}
          <text x={lx1} y={lh - 3} textAnchor="end" className={f.tMuted}>{t.logAxis}</text>
        </svg>
      </div>
      <DemoStepper label={t.nLabel} valueText={`${n}`} min={1} max={10} step={1} value={n} onChange={setN} />
      <DemoStepper label={t.zLabel} valueText={fmt(z, 1)} min={-4} max={4} step={0.1} value={z} onChange={x => setZ(Math.round(x * 10) / 10)} />
      <p className={f.readout}>
        <span className={f.line}>{t.note1}</span>
        <span className={f.line}>{t.note2}</span>
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'derivative-chain': () => <DerivativeChain />,
};
