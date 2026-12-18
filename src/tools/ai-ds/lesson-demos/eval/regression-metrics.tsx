import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { type Lang, useLang } from '../lang';
import { ERR_MAX, ERR_MIN, clampErr, fifthByButton, metrics } from './regression-metrics-math';

// eval/regression-metrics's demos. residuals (step 4): five errors (actual − predicted), each changed by its −1 / +1
// buttons; each one's absolute error as a bar and its squared error as a square, at one scale, so that one big miss makes
// its square (and the RMSE) jump while the MAE grows a little.

const PRED = [20, 24, 18, 22, 26]; // the predictions; the actual values are these plus the errors
const Y_LO = 8, Y_HI = 36; // every actual value within ±10 of its prediction fits
const PRESETS: { label: Record<Lang, string>; e: number[] }[] = [
  { label: { ja: '誤差がそろう', en: 'Even errors', zh: '误差一致' }, e: [1, -1, 1, -1, 1] },
  { label: { ja: '1件だけ大外れ', en: 'One big miss', zh: '只有 1 条大偏差' }, e: [1, -1, 1, -1, 9] },
  { label: { ja: '打ち消し合う', en: 'Cancel out', zh: '相互抵消' }, e: [3, -3, 0, 0, 0] },
];
const JA = {
  title: '1件の誤差を大きくして、MAE と RMSE を比べる',
  gap: '　',
  mean: '誤差の単純平均',
  cancel: '（プラスとマイナスが打ち消し合っています）',
  equal: '（誤差の絶対値がすべて同じなので等しい）',
  valuesAria: '5件の実測値（丸）と予測値（横線）、その差の誤差の図',
  item: (i: number) => `${i}件目`,
  valuesNote: '丸が実測値、横線が予測値、点線がその差（誤差 = 実測値 − 予測値）です。',
  inc: (i: number) => `${i}件目の誤差を 1 増やす`,
  dec: (i: number) => `${i}件目の誤差を 1 減らす`,
  fifth: '5件目の誤差',
  squaresAria: '各件の絶対誤差の棒と二乗誤差の正方形（同じ縮尺）',
  squaresNote: '左の棒が絶対誤差 |誤差|（MAE はこの平均）、右の正方形が二乗誤差 誤差²（MSE はこの面積の平均）です。どちらも同じ縮尺です。',
};
const T: Record<Lang, typeof JA> = {
  ja: JA,
  en: {
    title: 'Make one error bigger and compare MAE and RMSE',
    gap: '\u2003',
    mean: 'Plain mean of the errors',
    cancel: ' (the pluses and minuses cancel out)',
    equal: ' (equal, because every error has the same absolute value)',
    valuesAria: 'The 5 actual values (dots), the predictions (lines), and the errors between them',
    item: (i: number) => `#${i}`,
    valuesNote: 'Dots are the actual values, lines the predictions, and the dotted lines the difference between them (error = actual − predicted).',
    inc: (i: number) => `Increase error #${i} by 1`,
    dec: (i: number) => `Decrease error #${i} by 1`,
    fifth: 'Error #5',
    squaresAria: "Each item's absolute error as a bar and squared error as a square (same scale)",
    squaresNote: 'The bars on the left are the absolute errors |error| (MAE is their mean); the squares on the right are the squared errors error² (MSE is the mean of their areas). Both use the same scale.',
  },
  zh: {
    title: '把 1 条数据的误差调大，比较 MAE 和 RMSE',
    gap: '　',
    mean: '误差的简单平均',
    cancel: '（正负相互抵消）',
    equal: '（所有误差的绝对值都相同，所以相等）',
    valuesAria: '5 条数据的实测值（圆点）、预测值（横线）以及两者之差即误差的示意图',
    item: (i: number) => `第 ${i} 条`,
    valuesNote: '圆点是实测值，横线是预测值，虚线是两者之差（误差 = 实测值 − 预测值）。',
    inc: (i: number) => `第 ${i} 条的误差加 1`,
    dec: (i: number) => `第 ${i} 条的误差减 1`,
    fifth: '第 5 条的误差',
    squaresAria: '各条数据的绝对误差柱与平方误差正方形（同一比例）',
    squaresNote: '左边的柱是绝对误差 |误差|（MAE 是它们的平均），右边的正方形是平方误差 误差²（MSE 是这些面积的平均）。两者比例相同。',
  },
};
const RED = { stroke: 'var(--error)' };
const signed = (e: number) => (e > 0 ? `+${e}` : `${e}`).replace('-', '−');

function Residuals() {
  const lang = useLang(), t = T[lang];
  const [errors, setErrors] = useState([1, -1, 1, -1, 1]);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(280, width);
  const set = (i: number, e: number) => setErrors(list => list.map((x, j) => j === i ? clampErr(e) : x));
  const m = metrics(errors);
  const allZero = errors.every(e => e === 0);

  // The values: one column a case.
  const h = 190, g = { l: 30, r: 6, t: 10, b: 22 };
  const col = (w - g.l - g.r) / 5;
  const CX = (i: number) => g.l + col * (i + 0.5);
  const Y = (v: number) => g.t + (Y_HI - v) / (Y_HI - Y_LO) * (h - g.t - g.b);

  // The bars and squares: an error of 10 makes a square a third of the width.
  const u = w / 3 / 10, labelW = 50, gap = 10;
  const rowH = errors.map(e => Math.max(26, Math.abs(e) * u) + 8);
  const sh = rowH.reduce((s, x) => s + x, 0) + 4;
  const rowY = rowH.map((_, i) => rowH.slice(0, i).reduce((s, x) => s + x, 0) + 4);

  const metric = (name: string, value: number, note?: string) => <span className={f.line}><b>{name}</b> = {allZero ? '0' : fmt(value)}{note}</span>;

  return (
    <DemoCard title={t.title}>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>MAE = {allZero ? '0' : fmt(m.mae)}{t.gap}RMSE = {allZero ? '0' : fmt(m.rmse)}</span>
        {metric(t.mean, m.mean, m.mean === 0 && !allZero ? t.cancel : '')}
        {metric('MSE', m.mse)}
        {metric('RMSE − MAE', m.gap, allZero ? '' : m.gap < 1e-9 ? t.equal : '')}
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.valuesAria}>
          {[10, 20, 30].map(v => <g key={v}>
            <line x1={g.l} x2={w - g.r} y1={Y(v)} y2={Y(v)} className={f.sLine} />
            <text x={g.l - 5} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{v}</text>
          </g>)}
          {errors.map((e, i) => {
            const x = CX(i), yp = Y(PRED[i]), ya = Y(PRED[i] + e);
            return <g key={i}>
              <line x1={x} x2={x} y1={yp} y2={ya} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.5} />
              <line x1={x - col * 0.32} x2={x + col * 0.32} y1={yp} y2={yp} style={RED} strokeWidth={3} strokeLinecap="round" />
              <circle cx={x} cy={ya} r={6} className={f.fAccent} />
              <text x={x} y={h - 6} textAnchor="middle" className={f.tMuted}>{t.item(i + 1)}</text>
            </g>;
          })}
        </svg>
      </div>
      <p className={f.readout}>{t.valuesNote}</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 1fr))', gap: '.25rem', textAlign: 'center' }}>
        {errors.map((e, i) => <div key={i} style={{ display: 'grid', gap: '.25rem', justifyItems: 'center' }}>
          <span className={f.readout}><b>{signed(e)}</b></span>
          <button type="button" className={f.button} style={{ padding: 0, width: 44 }} disabled={e >= ERR_MAX}
            aria-label={t.inc(i + 1)} onClick={() => set(i, e + 1)}>+1</button>
          <button type="button" className={f.button} style={{ padding: 0, width: 44 }} disabled={e <= ERR_MIN}
            aria-label={t.dec(i + 1)} onClick={() => set(i, e - 1)}>−1</button>
        </div>)}
      </div>
      <DemoStepper label={t.fifth} valueText={signed(errors[4])} min={0} max={10} step={1} value={Math.max(0, errors[4])}
        onChange={(x, from) => set(4, from === 'button' ? fifthByButton(errors[4], x) : x)} />
      <div className={f.svgWrap}>
        <svg width={w} height={sh} viewBox={`0 0 ${w} ${sh}`} role="img" aria-label={t.squaresAria}>
          {errors.map((e, i) => {
            const a = Math.abs(e) * u, y = rowY[i], mid = y + (rowH[i] - 8) / 2;
            const bx = labelW, qx = labelW + w / 3 + gap;
            return <g key={i}>
              <text x={0} y={mid + 4} className={f.tText}>{t.item(i + 1)}</text>
              {e === 0 ? <text x={bx} y={mid + 4} className={f.tMuted}>0</text> : <>
                <rect x={bx} y={mid - 4} width={a} height={8} className={f.fMuted} />
                <rect x={qx} y={y} width={a} height={a} className={f.fSoft} />
                <rect x={qx} y={y} width={a} height={a} className={f.sAccent} strokeWidth={1.5} />
                <text x={qx + a + 5} y={mid + 4} className={f.tMuted}>{e * e}</text>
              </>}
            </g>;
          })}
        </svg>
      </div>
      <p className={f.readout}>{t.squaresNote}</p>
      <div className={f.row}>
        {PRESETS.map(p => <button key={p.label.ja} type="button" className={f.button} aria-pressed={p.e.every((x, i) => x === errors[i])}
          onClick={() => setErrors([...p.e])}>{p.label[lang]}</button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'residuals': () => <Residuals />,
};
