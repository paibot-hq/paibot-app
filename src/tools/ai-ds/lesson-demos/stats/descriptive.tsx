import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { LINE_MAX, LINE_MIN, PRESETS, START, boxStats, snapValue, stackLevels } from './descriptive-math';

// stats/descriptive's demos. box-strip (step 4): ten points on a number line 0-50, dragged sideways (whole numbers; equal or
// near values stacked so that every dot can be grabbed), with their box plot right under them; a point beyond a fence
// (Q1 − 1.5·IQR, Q3 + 1.5·IQR) turns red, and the mean (▲) moves with it while the median stays.

const T = {
  ja: {
    collapsed: '箱がつぶれているので、少しの違いでも外れ値になります。',
    outliers: (list: string, upper: string | null, lower: string | null) => `赤い点（${list}）は外れ値：${upper !== null ? `上側の境界 ${upper} より大きい` : ''}${upper !== null && lower !== null ? '・' : ''}${lower !== null ? `下側の境界 ${lower} より小さい` : ''}値です。`,
    listSep: '、', none: (lo: string, hi: string) => `外れ値はありません（境界 ${lo} 〜 ${hi} の内側）。`,
    title: '点を横にドラッグして、箱ひげ図と外れ値の変化を見る', aria: (n: number) => `数直線上の ${n} 個の点と、その箱ひげ図`,
    outlier: '外れ値', mean: '平均（▲）', median: '中央値', sd: '標準偏差', byN: '（n で割る）', gap: '　',
    quartiles: (q1: string, q3: string, lo: string, hi: string) => `Q1 = ${q1}、Q3 = ${q3}、境界 Q1 − 1.5·IQR = ${lo}、Q3 + 1.5·IQR = ${hi}`,
    move: '選んだ点をボタンで動かす', tap: '図の点をタップすると選べます。', selected: '選んだ点',
  },
  en: {
    collapsed: 'The box has collapsed, so even a small difference makes an outlier.',
    outliers: (list: string, upper: string | null, lower: string | null) => `The red points (${list}) are outliers: values ${upper !== null ? `greater than the upper fence ${upper}` : ''}${upper !== null && lower !== null ? ' or ' : ''}${lower !== null ? `less than the lower fence ${lower}` : ''}.`,
    listSep: ', ', none: (lo: string, hi: string) => `No outliers (all within the fences ${lo} to ${hi}).`,
    title: 'Drag the points sideways and watch the box plot and the outliers', aria: (n: number) => `${n} points on a number line, and their box plot`,
    outlier: 'Outlier', mean: 'Mean (▲)', median: 'Median', sd: 'Standard deviation', byN: ' (divided by n)', gap: '   ',
    quartiles: (q1: string, q3: string, lo: string, hi: string) => `Q1 = ${q1}, Q3 = ${q3}, fences Q1 − 1.5·IQR = ${lo}, Q3 + 1.5·IQR = ${hi}`,
    move: 'Move the selected point with buttons', tap: 'Tap a point in the figure to select it.', selected: 'Selected point',
  },
  zh: {
    collapsed: '箱子被压扁了，所以即使很小的差别也会成为离群值。',
    outliers: (list: string, upper: string | null, lower: string | null) => `红色的点（${list}）是离群值：${upper !== null ? `大于上侧界限 ${upper}` : ''}${upper !== null && lower !== null ? '或' : ''}${lower !== null ? `小于下侧界限 ${lower}` : ''}的值。`,
    listSep: '、', none: (lo: string, hi: string) => `没有离群值（都在界限 ${lo} ～ ${hi} 之内）。`,
    title: '横向拖动点，看箱线图和离群值如何变化', aria: (n: number) => `数轴上的 ${n} 个点及其箱线图`,
    outlier: '离群值', mean: '平均数（▲）', median: '中位数', sd: '标准差', byN: '（除以 n）', gap: '　',
    quartiles: (q1: string, q3: string, lo: string, hi: string) => `Q1 = ${q1}，Q3 = ${q3}，界限 Q1 − 1.5·IQR = ${lo}，Q3 + 1.5·IQR = ${hi}`,
    move: '用按钮移动选中的点', tap: '点击图中的点即可选中。', selected: '选中的点',
  },
} satisfies Record<Lang, Record<string, unknown>>;

const DOT = 6, LEVEL = 16, GRAB = 24;
const sameValues = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((x, i) => x === b[i]);

function BoxStrip() {
  const lang = useLang(), t = T[lang];
  const [values, setValues] = useState<number[]>([...START]);
  const [selected, setSelected] = useState<number | null>(null);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(260, width), g = { l: 16, r: 16 };
  const unit = (w - g.l - g.r) / (LINE_MAX - LINE_MIN);
  const X = (v: number) => g.l + (v - LINE_MIN) * unit;

  const s = boxStats(values);
  const gap = (2 * DOT + 2) / unit; // dots closer than this stack too
  const levels = stackLevels(values, gap);
  const stack = Math.max(3, ...levels.map(l => l + 1));
  const yAxis = 24 + stack * LEVEL + 4;
  const dotY = (level: number) => yAxis - 12 - level * LEVEL;
  const boxTop = yAxis + 36, boxH = 22, boxMid = boxTop + boxH / 2;
  const h = boxTop + boxH + 12;

  // Grabbing: the point nearest the finger within 24px. It follows once the finger has moved 6px sideways (more than up or
  // down); a tap only selects it, and a vertical move is left to the page's scrolling.
  const svgRef = useRef<SVGSVGElement>(null);
  const now = useRef(values);
  now.current = values;
  const drag = useRef<{ idx: number; id: number; x: number; y: number; start: number; on: boolean } | null>(null);
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button) return;
    const rect = svgRef.current!.getBoundingClientRect();
    const px = (event.clientX - rect.left) * (w / rect.width), py = (event.clientY - rect.top) * (h / rect.height);
    const lv = stackLevels(now.current, gap);
    let best: { idx: number; d: number } | null = null;
    now.current.forEach((v, idx) => {
      const d = Math.hypot(X(v) - px, dotY(lv[idx]) - py);
      if (d <= GRAB && (!best || d < best.d)) best = { idx, d };
    });
    const found = best as { idx: number; d: number } | null;
    if (!found) return;
    setSelected(found.idx);
    drag.current = { idx: found.idx, id: event.pointerId, x: event.clientX, y: event.clientY, start: now.current[found.idx], on: false };
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    const dx = event.clientX - d.x, dy = event.clientY - d.y;
    if (!d.on) {
      if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { drag.current = null; return; }
      if (Math.abs(dx) < 6 || Math.abs(dx) <= Math.abs(dy)) return;
      d.on = true;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    }
    const rect = svgRef.current!.getBoundingClientRect();
    const v = snapValue(d.start + dx * (w / rect.width) / unit);
    if (v !== now.current[d.idx]) setValues(now.current.map((x, i) => (i === d.idx ? v : x)));
  };
  const onPointerEnd = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!drag.current || event.pointerId !== drag.current.id) return;
    drag.current = null;
    try { event.currentTarget.releasePointerCapture(event.pointerId); } catch { /* not captured */ }
  };

  // "外れ値" once over each red stack, skipping one that would overlap the last.
  const outlierValues = [...new Set(values.filter((_, i) => s.outlier[i]))].sort((a, b) => a - b);
  const labels: { v: number; top: number }[] = [];
  for (const v of outlierValues) {
    if (labels.length && X(v) - X(labels[labels.length - 1].v) < 44) continue;
    labels.push({ v, top: Math.max(...levels.filter((_, i) => values[i] === v)) });
  }
  const clampX = (x: number) => Math.min(w - 22, Math.max(22, x));
  const ticks: number[] = [];
  for (let v = LINE_MIN; v <= LINE_MAX; v += 5) ticks.push(v);
  const fenceShown = (v: number) => v >= LINE_MIN && v <= LINE_MAX;

  const outlierList = values.filter((_, i) => s.outlier[i]).sort((a, b) => a - b);
  let status: string, tone: 'ok' | 'warn' | undefined;
  if (s.collapsed) { status = t.collapsed; tone = 'warn'; }
  else if (outlierList.length) {
    const above = outlierList.some(x => x > s.upper), below = outlierList.some(x => x < s.lower);
    status = t.outliers(outlierList.join(t.listSep), above ? fmt(s.upper) : null, below ? fmt(s.lower) : null);
    tone = 'warn';
  } else { status = t.none(fmt(s.lower), fmt(s.upper)); tone = 'ok'; }

  const sel = selected === null ? null : Math.min(selected, values.length - 1);
  const setOne = (idx: number, v: number) => setValues(values.map((x, i) => (i === idx ? snapValue(v) : x)));

  return (
    <DemoCard title={t.title}>
      <div className={f.row}>
        {PRESETS.map(preset => <button key={preset.label.ja} type="button" className={f.button} aria-pressed={sameValues(values, preset.values)}
          onClick={() => { setValues([...preset.values]); setSelected(null); }}>{preset.label[lang]}</button>)}
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg ref={svgRef} width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={t.aria(values.length)}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
          {/* the number line */}
          <line x1={X(LINE_MIN)} x2={X(LINE_MAX)} y1={yAxis} y2={yAxis} className={f.sMuted} strokeWidth={1.2} />
          {ticks.map(v => <g key={v}>
            <line x1={X(v)} x2={X(v)} y1={yAxis - 4} y2={yAxis + 4} className={f.sMuted} />
            <text x={X(v)} y={yAxis + 27} textAnchor="middle" className={f.tMuted}>{v}</text>
          </g>)}
          {/* the mean */}
          <polygon points={`${X(s.mean)},${yAxis + 1} ${X(s.mean) - 6},${yAxis + 12} ${X(s.mean) + 6},${yAxis + 12}`} className={f.fAccent} />
          {/* the fences, dotted, across the points and the box */}
          {[s.lower, s.upper].filter(fenceShown).map((v, i) => <line key={i} x1={X(v)} x2={X(v)} y1={18} y2={boxTop + boxH + 4}
            className={`${f.sMuted} ${f.dash}`} strokeWidth={1.2} />)}
          {/* the box plot */}
          <line x1={X(s.whiskerLo)} x2={X(s.q1)} y1={boxMid} y2={boxMid} className={f.sText} strokeWidth={1.5} />
          <line x1={X(s.q3)} x2={X(s.whiskerHi)} y1={boxMid} y2={boxMid} className={f.sText} strokeWidth={1.5} />
          {[s.whiskerLo, s.whiskerHi].map((v, i) => <line key={i} x1={X(v)} x2={X(v)} y1={boxTop + 5} y2={boxTop + boxH - 5} className={f.sText} strokeWidth={1.5} />)}
          <rect x={X(s.q1)} y={boxTop} width={Math.max(1.5, X(s.q3) - X(s.q1))} height={boxH} className={f.fSoft} />
          <rect x={X(s.q1)} y={boxTop} width={Math.max(0, X(s.q3) - X(s.q1))} height={boxH} className={f.sAccent} strokeWidth={1.5} />
          <line x1={X(s.median)} x2={X(s.median)} y1={boxTop - 3} y2={boxTop + boxH + 3} className={f.sAccent} strokeWidth={3} />
          {outlierValues.map(v => <circle key={v} cx={X(v)} cy={boxMid} r={4.5} fill="none" stroke="var(--error)" strokeWidth={1.8} />)}
          {/* the points */}
          {values.map((v, i) => <circle key={i} cx={X(v)} cy={dotY(levels[i])} r={DOT}
            style={{ fill: s.outlier[i] ? 'var(--error)' : 'var(--text)', fillOpacity: s.outlier[i] ? 1 : 0.8 }}
            stroke={i === sel ? 'var(--accent)' : 'none'} strokeWidth={3} />)}
          {labels.map(({ v, top }) => <text key={v} x={clampX(X(v))} y={dotY(top) - 11} textAnchor="middle" className={f.tError}>{t.outlier}</text>)}
        </svg>
      </div>
      <p className={f.status} data-tone={tone} aria-live="polite">{status}</p>
      <div className={f.readout}>
        <div><b>{t.mean}</b> {fmt(s.mean)}{t.gap}<b>{t.median}</b> {fmt(s.median)}</div>
        <div><b>{t.sd}</b> {fmt(s.sd)}{t.byN}{t.gap}<b>IQR</b> {fmt(s.iqr)}</div>
        <div>{t.quartiles(fmt(s.q1), fmt(s.q3), fmt(s.lower), fmt(s.upper))}</div>
      </div>
      <details className={f.more}>
        <summary>{t.move}</summary>
        {sel === null ? <p className={f.readout}>{t.tap}</p>
          : <DemoStepper label={t.selected} valueText={String(values[sel])} min={LINE_MIN} max={LINE_MAX} step={1}
            value={values[sel]} onChange={v => setOne(sel, v)} />}
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'box-strip': () => <BoxStrip />,
};
