import { useId, useState } from 'react';
import { useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { dec, fixed } from '../linear-function/kit/format';
import { C, Card, Clipped, Label, Plane, Stepper, curve, f, frame, lineAcross, useLoc, type T3 } from '../linear-function/kit/plane';
import { POINTS, aThroughMean, lOnMeanLine, residuals } from './regression-math';

// statistics/regression, step 1 (least-squares): five fixed points and the line y = a + bx; each residual is drawn (blue
// above the line, red below), its square as a bar, and their sum L below. Through the mean point, L is a parabola in b.

const W = {
  title: { ja: '残差の2乗の和 L がいちばん小さい直線', en: 'The line with the smallest sum of squared residuals L', zh: '残差平方和 L 最小的直线' },
  fig: { ja: '5つの点と直線 y = a + bx、残差', en: 'Five points, the line y = a + bx and the residuals', zh: '5 个点、直线 y = a + bx 与残差' },
  bars: { ja: '各点の残差の2乗', en: 'Squared residual of each point', zh: '各点残差的平方' },
  slope: { ja: '傾き b', en: 'Slope b', zh: '斜率 b' },
  icpt: { ja: '切片 a', en: 'Intercept a', zh: '截距 a' },
  mean: { ja: '平均の点を通す', en: 'Through the mean point', zh: '过平均点' },
  best: { ja: '最小にする', en: 'Make it smallest', zh: '使之最小' },
  sum: { ja: '残差の2乗の和', en: 'Sum of squared residuals', zh: '残差平方和' },
  none: { ja: 'これより小さい L の直線はありません', en: 'No line has a smaller L', zh: '没有 L 更小的直线' },
  curve: { ja: 'b を動かしたときの L（a = 4 − 3b）', en: 'L as b changes (a = 4 − 3b)', zh: 'b 变化时的 L（a = 4 − 3b）' },
} satisfies Record<string, T3>;
const n6 = (x: number) => Number(x.toFixed(6));

function LeastSquares() {
  const loc = useLoc(), t = (k: keyof typeof W) => W[k][loc];
  const [b, setB] = useState(1);
  const [aFree, setA] = useState(1);
  const [throughMean, setThrough] = useState(false);
  const boxId = useId();
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.min(width, 440);
  const fr = frame({ x: [0, 6], y: [-1, 8] }, w, { equal: false, h: Math.round(w * 0.85) });
  const { X, Y } = fr;
  const a = throughMean ? n6(aThroughMean(b)) : aFree;
  const { r, sq, L } = residuals(a, b);
  const isBest = Math.abs(b - 0.6) < 1e-9 && Math.abs(a - 2.2) < 1e-9;
  const toggle = (on: boolean) => { setThrough(on); if (!on) setA(Math.min(6, Math.max(-2, a))); };
  // The bars of the squares, 0…30.
  const bh = 120, bp = 18, slot = (w - 40) / 5;
  const BY = (v: number) => bp + (bh - bp - 16) * (1 - Math.min(v, 30) / 30);
  // The small plot of L(b) through the mean point.
  const mini = frame({ x: [-1, 2], y: [0, 30] }, Math.min(w, 300), { equal: false, h: 130 });
  return (
    <Card title={t('title')}>
      <div ref={wrapRef} className={f.svgWrap}>
        <Plane fr={fr} label={`${t('fig')}: y = ${dec(a)} + ${dec(b)}x, L = ${fixed(L, 2)}`} grid={{ label: 1 }}>
          <Clipped><line {...lineAcross(fr, b, a)} style={{ stroke: C.text }} strokeWidth={2.4} /></Clipped>
          {POINTS.map(([x, y], i) => {
            const yh = a + b * x, e = r[i];
            if (Math.abs(e) < 1e-9) return null;
            const color = e > 0 ? C.blue : C.red;
            const yc = Math.min(fr.y1, Math.max(fr.y0, yh)), cut = yc !== yh;
            const dir = yh > fr.y1 ? -1 : 1; // the triangle points up off the top, down off the bottom
            return <g key={i}>
              <line x1={X(x)} y1={Y(y)} x2={X(x)} y2={Y(yc)} style={{ stroke: color }} strokeWidth={3} />
              {cut && <polygon points={`${X(x)},${Y(yc) + dir * 2} ${X(x) - 6},${Y(yc) - dir * 8} ${X(x) + 6},${Y(yc) - dir * 8}`} style={{ fill: color }} />}
            </g>;
          })}
          {throughMean && <>
            <circle cx={X(3)} cy={Y(4)} r={7} style={{ fill: C.bg, stroke: C.text }} strokeWidth={2.5} />
            <Label x={X(3) + 10} y={Y(4) + 18}>M(3, 4)</Label>
          </>}
          {POINTS.map(([x, y]) => <circle key={x} cx={X(x)} cy={Y(y)} r={6} style={{ fill: C.text, stroke: C.bg }} strokeWidth={2} />)}
        </Plane>
      </div>
      <svg width={w} height={bh} viewBox={`0 0 ${w} ${bh}`} role="img" aria-label={`${t('bars')}: ${sq.map(v => fixed(v, 2)).join(', ')}`}>
        <line x1={30} y1={BY(0)} x2={w - 4} y2={BY(0)} className={f.sMuted} />
        <text x={26} y={BY(0) + 4} textAnchor="end" className={f.tMuted} style={{ fontSize: 11 }}>0</text>
        <text x={26} y={BY(30) + 4} textAnchor="end" className={f.tMuted} style={{ fontSize: 11 }}>30</text>
        <line x1={30} y1={BY(30)} x2={w - 4} y2={BY(30)} className={f.sLine} strokeDasharray="3 4" />
        {sq.map((v, i) => {
          const x = 34 + slot * i;
          return <g key={i}>
            <rect x={x} y={BY(v)} width={slot * 0.7} height={BY(0) - BY(v)} style={{ fill: r[i] >= 0 ? C.blue : C.red }} opacity={0.75} />
            <text x={x + slot * 0.35} y={Math.max(12, BY(v) - 4)} textAnchor="middle" style={{ fontSize: 11, fill: C.text }}>{fixed(v, 2)}</text>
            <text x={x + slot * 0.35} y={bh - 2} textAnchor="middle" className={f.tMuted} style={{ fontSize: 11 }}>x = {POINTS[i][0]}</text>
          </g>;
        })}
      </svg>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>y = {dec(a)} + {b < 0 ? `(${dec(b)})` : dec(b)}x</span>
        <span className={f.big}>{t('sum')} L = {fixed(L, 2)}</span>
        {isBest && <span className={f.line}><b>{t('none')}</b></span>}
      </p>
      <Stepper label={t('slope')} valueText={dec(b)} value={b} min={-1} max={2} step={0.05} onChange={setB} />
      <Stepper label={t('icpt')} valueText={dec(a)} value={Math.min(6, a)} min={-2} max={6} step={0.05} onChange={setA} disabled={throughMean} />
      <label htmlFor={boxId} style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, cursor: 'pointer' }}>
        <input id={boxId} type="checkbox" checked={throughMean} onChange={e => toggle(e.target.checked)} style={{ width: 22, height: 22 }} />
        {t('mean')}
      </label>
      <div className={f.row}>
        <button type="button" className={f.button} onClick={() => { setB(0.6); setA(2.2); }}>{t('best')}</button>
      </div>
      {throughMean && (
        <div>
          <p className={f.readout}>{t('curve')}: L = 10b² − 12b + 6</p>
          <Plane fr={mini} label={`${t('curve')}: b = ${dec(b)}, L = ${fixed(lOnMeanLine(b), 2)}`} grid={{ step: 0.5, label: 1, yStep: 10, yLabel: 10, axisNames: ['b', 'L'] }}>
            <Clipped><path d={curve(mini, lOnMeanLine)} style={{ fill: 'none', stroke: C.text }} strokeWidth={2} /></Clipped>
            <circle cx={mini.X(b)} cy={mini.Y(Math.min(30, lOnMeanLine(b)))} r={6} style={{ fill: C.blue, stroke: C.bg }} strokeWidth={2} />
          </Plane>
        </div>
      )}
    </Card>
  );
}

export const demos: LessonDemos = {
  'least-squares': () => <LeastSquares />,
};
