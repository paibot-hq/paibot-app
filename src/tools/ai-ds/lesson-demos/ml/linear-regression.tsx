import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { LAMBDA10_MAX, Z10, clampLambda10, lasso, lassoAllZero, lassoZero, ridge } from './linear-regression-math';

// ml/linear-regression's demo. shrink-path (step 4): the three coefficients under Ridge and under Lasso as λ goes up, with the
// unregularized z marked; Lasso's coefficients reach exactly 0 one by one, Ridge's only shrink.

const PRESETS = [['λ = 0（正則化なし）', 0], ['λ = 1', 10], ['λ = 2.5', 25]] as const;
const RANGE = 3; // the bars' axis runs from −3 to 3
const NAMES = ['w₁', 'w₂', 'w₃'];

function Bars({ title, values, zero, width }: { title: string; values: number[]; zero?: boolean[]; width: number }) {
  const g = { l: 12, r: 12, t: 26, b: 24 }, row = 48;
  const h = g.t + row * values.length + g.b;
  const X = (v: number) => g.l + (v + RANGE) / (2 * RANGE) * (width - g.l - g.r);
  return (
    <svg width={width} height={h} viewBox={`0 0 ${width} ${h}`} role="img" aria-label={`${title}の係数の棒グラフ`}>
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
            {NAMES[i]} = {isZero ? '0（この変数は消えた）' : fmt(v)}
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
  const [lambda10, setLambda10] = useState(0);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const side = width >= 480;
  const chartWidth = side ? Math.floor((width - 12) / 2) : width;
  const r = ridge(lambda10), l = lasso(lambda10), zero = lassoZero(lambda10), allZero = lassoAllZero(lambda10);
  const zeroCount = zero.filter(Boolean).length;
  const status = allZero ? 'すべての係数が 0 になりました（Lasso）。Ridge の係数は縮むだけで、0 にはなりません。'
    : zeroCount > 0 ? `Lasso では ${zeroCount} 個の係数がちょうど 0 になりました。Ridge はどれも 0 ではありません。`
      : lambda10 === 0 ? 'λ = 0 では、どちらも正則化なしの係数 z と同じです。'
        : 'λ を上げると、どちらの係数も 0 の方へ縮みます。';

  return (
    <DemoCard title="λ を上げて、Ridge と Lasso の係数の縮み方を比べる">
      <p className={f.readout}>この図は残差二乗和に 1/2 を付けた形（Lasso の閾値が λ になる書き方）で計算しています。</p>
      <div ref={wrapRef} className={f.svgWrap} style={{ display: 'flex', flexWrap: side ? 'nowrap' : 'wrap', gap: 12 }}>
        <Bars title="Ridge（L2）" values={r} width={chartWidth} />
        <Bars title="Lasso（L1）" values={l} zero={zero} width={chartWidth} />
      </div>
      <p className={f.readout}>点線は正則化なしの係数 z = (2.5, −0.8, 1.2) の位置。</p>
      <p className={f.status} data-tone={allZero ? 'warn' : undefined} aria-live="polite">{status}</p>
      <DemoStepper label="λ" valueText={fmt(lambda10 / 10, 1)} min={0} max={LAMBDA10_MAX / 10} step={0.1} value={lambda10 / 10}
        onChange={x => setLambda10(clampLambda10(x * 10))} />
      <div className={f.row}>
        {PRESETS.map(([label, value]) => <button key={label} type="button" className={f.button} aria-pressed={lambda10 === value}
          onClick={() => setLambda10(value)}>{label}</button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'shrink-path': () => <ShrinkPath />,
};
