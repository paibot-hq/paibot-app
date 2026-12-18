import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { LAMBDA10_MAX, Z10, clampLambda10, lasso, lassoAllZero, lassoZero, ridge } from './linear-regression-math';

// ml/linear-regression's demo. shrink-path (step 4): the three coefficients under Ridge and under Lasso as λ goes up, with the
// unregularized z marked; Lasso's coefficients reach exactly 0 one by one, Ridge's only shrink.

const JA = {
  title: 'λ を上げて、Ridge と Lasso の係数の縮み方を比べる',
  note: 'この図は残差二乗和に 1/2 を付けた形（Lasso の閾値が λ になる書き方）で計算しています。',
  zLine: '点線は正則化なしの係数 z = (2.5, −0.8, 1.2) の位置。',
  bars: (title: string) => `${title}の係数の棒グラフ`, gone: '0（この変数は消えた）',
  allZero: 'すべての係数が 0 になりました（Lasso）。Ridge の係数は縮むだけで、0 にはなりません。',
  someZero: (n: number) => `Lasso では ${n} 個の係数がちょうど 0 になりました。Ridge はどれも 0 ではありません。`,
  atZero: 'λ = 0 では、どちらも正則化なしの係数 z と同じです。',
  shrink: 'λ を上げると、どちらの係数も 0 の方へ縮みます。',
  noReg: 'λ = 0（正則化なし）', ridge: 'Ridge（L2）', lasso: 'Lasso（L1）',
};
const T: Record<Lang, typeof JA> = {
  ja: JA,
  en: {
    title: 'Raise λ and compare how Ridge and Lasso shrink the coefficients',
    note: 'This figure computes with ½ in front of the sum of squared residuals (the form in which Lasso\'s threshold is λ).',
    zLine: 'The dotted lines mark the unregularized coefficients z = (2.5, −0.8, 1.2).',
    bars: (title: string) => `Bar chart of the ${title} coefficients`, gone: '0 (this variable dropped out)',
    allZero: 'Every coefficient is now 0 (Lasso). Ridge\'s coefficients only shrink; they never reach 0.',
    someZero: (n: number) => `In Lasso, ${n} ${n === 1 ? 'coefficient is' : 'coefficients are'} now exactly 0. None of Ridge's is 0.`,
    atZero: 'At λ = 0, both are the same as the unregularized coefficients z.',
    shrink: 'As you raise λ, both sets of coefficients shrink toward 0.',
    noReg: 'λ = 0 (no regularization)', ridge: 'Ridge (L2)', lasso: 'Lasso (L1)',
  },
  zh: {
    title: '增大 λ，比较 Ridge 与 Lasso 系数的收缩方式',
    note: '这张图按在残差平方和前加上 1/2 的形式计算（这种写法下 Lasso 的阈值正好是 λ）。',
    zLine: '虚线是未正则化的系数 z = (2.5, −0.8, 1.2) 的位置。',
    bars: (title: string) => `${title}系数的条形图`, gone: '0（这个变量消失了）',
    allZero: '所有系数都变成了 0（Lasso）。Ridge 的系数只会收缩，不会变成 0。',
    someZero: (n: number) => `在 Lasso 中，有 ${n} 个系数正好变成了 0。Ridge 的系数都不是 0。`,
    atZero: 'λ = 0 时，两者都与未正则化的系数 z 相同。',
    shrink: '增大 λ，两边的系数都会向 0 收缩。',
    noReg: 'λ = 0（无正则化）', ridge: 'Ridge（L2）', lasso: 'Lasso（L1）',
  },
};

const PRESETS = [[null, 0], ['λ = 1', 10], ['λ = 2.5', 25]] as const;
const RANGE = 3; // the bars' axis runs from −3 to 3
const NAMES = ['w₁', 'w₂', 'w₃'];

function Bars({ title, values, zero, width }: { title: string; values: number[]; zero?: boolean[]; width: number }) {
  const t = T[useLang()];
  const g = { l: 12, r: 12, t: 26, b: 24 }, row = 48;
  const h = g.t + row * values.length + g.b;
  const X = (v: number) => g.l + (v + RANGE) / (2 * RANGE) * (width - g.l - g.r);
  return (
    <svg width={width} height={h} viewBox={`0 0 ${width} ${h}`} role="img" aria-label={t.bars(title)}>
      <text x={g.l} y={16} className={f.tText} fontWeight={700}>{title}</text>
      {[-3, -2, -1, 0, 1, 2, 3].map(k => <g key={k}>
        <line x1={X(k)} x2={X(k)} y1={g.t} y2={h - g.b} className={k === 0 ? f.sMuted : f.sLine} />
        <text x={X(k)} y={h - 6} textAnchor="middle" className={f.tMuted}>{fmt(k, 0)}</text>
      </g>)}
      {values.map((v, i) => {
        const y = g.t + i * row, isZero = zero?.[i] ?? false;
        const x0 = X(0), x1 = X(v);
        return <g key={i}>
          <text x={g.l} y={y + 15} className={isZero ? f.tMuted : f.tText}>
            {NAMES[i]} = {isZero ? t.gone : fmt(v)}
          </text>
          {!isZero && <rect x={Math.min(x0, x1)} y={y + 22} width={Math.max(1, Math.abs(x1 - x0))} height={16} className={f.fAccent} rx={2} />}
          {isZero && <rect x={x0 - 1.5} y={y + 22} width={3} height={16} className={f.fMuted} />}
          <line x1={X(Z10[i] / 10)} x2={X(Z10[i] / 10)} y1={y + 18} y2={y + 42} className={`${f.sText} ${f.dash}`} strokeWidth={1.5} />
        </g>;
      })}
    </svg>
  );
}

function ShrinkPath() {
  const t = T[useLang()];
  const [lambda10, setLambda10] = useState(0);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const side = width >= 480;
  const chartWidth = side ? Math.floor((width - 12) / 2) : width;
  const r = ridge(lambda10), l = lasso(lambda10), zero = lassoZero(lambda10), allZero = lassoAllZero(lambda10);
  const zeroCount = zero.filter(Boolean).length;
  const status = allZero ? t.allZero
    : zeroCount > 0 ? t.someZero(zeroCount)
      : lambda10 === 0 ? t.atZero
        : t.shrink;

  return (
    <DemoCard title={t.title}>
      <p className={f.readout}>{t.note}</p>
      <div ref={wrapRef} className={f.svgWrap} style={{ display: 'flex', flexWrap: side ? 'nowrap' : 'wrap', gap: 12 }}>
        <Bars title={t.ridge} values={r} width={chartWidth} />
        <Bars title={t.lasso} values={l} zero={zero} width={chartWidth} />
      </div>
      <p className={f.readout}>{t.zLine}</p>
      <p className={f.status} data-tone={allZero ? 'warn' : undefined} aria-live="polite">{status}</p>
      <DemoStepper label="λ" valueText={fmt(lambda10 / 10, 1)} min={0} max={LAMBDA10_MAX / 10} step={0.1} value={lambda10 / 10}
        onChange={x => setLambda10(clampLambda10(x * 10))} />
      <div className={f.row}>
        {PRESETS.map(([label, value]) => <button key={value} type="button" className={f.button} aria-pressed={lambda10 === value}
          onClick={() => setLambda10(value)}>{label ?? t.noReg}</button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'shrink-path': () => <ShrinkPath />,
};
