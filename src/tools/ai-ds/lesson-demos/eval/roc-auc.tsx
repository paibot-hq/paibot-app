import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { PRESET_ITEMS, aucPairs, counts, rocAt, rocPoints, type Scored } from './roc-auc-math';

// eval/roc-auc's demos. roc-builder (step 3): the scores of 3 positives (circles) and 4 negatives (squares) on a line, a
// threshold, and the ROC curve they make, its area counted as pairs. Tap a point to pick it, then move its score with the
// slider or ±0.05 (or drag it sideways).

const T_MAX = 105; // the threshold may go above every score: the point (0, 0)
const PRESETS = [
  { key: 'separate', label: '完全に分かれる' },
  { key: 'tied', label: '全部同点' },
  { key: 'reverse', label: '逆向き' },
  { key: 'example', label: '例題' },
] as const;
const RED = { fill: 'var(--error)' };
const GRAB = 16; // px around a point that picks it

// The index of the point nearest (x, y) within `r`, or −1.
function nearest(points: readonly { cx: number; cy: number }[], x: number, y: number, r: number) {
  let best = -1, bd = r;
  points.forEach((p, i) => { const d = Math.hypot(p.cx - x, p.cy - y); if (d <= bd) { bd = d; best = i; } });
  return best;
}

const names = (items: readonly Scored[]) => {
  let p = 0, n = 0;
  return items.map(x => x.pos ? `陽性${++p}` : `陰性${++n}`);
};
const num = (x: number) => Number.isInteger(x) ? `${x}` : x.toFixed(1);

function RocBuilder() {
  const [items, setItems] = useState<Scored[]>(PRESET_ITEMS.example);
  const [sel, setSel] = useState(0);
  const [t, setT] = useState(50);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(280, width);
  const label = names(items);

  // The number line: points with the same score stacked upward, 14px apart.
  const lx0 = 18, lx1 = w - 18;
  const LX = (s: number) => lx0 + s / T_MAX * (lx1 - lx0);
  const stackAt: number[] = [];
  const seen = new Map<number, number>();
  items.forEach((x, i) => { const k = seen.get(x.s) ?? 0; stackAt[i] = k; seen.set(x.s, k + 1); });
  const maxStack = Math.max(...seen.values());
  const lh = 62 + (maxStack - 1) * 14, base = lh - 30;
  const pointAt = (i: number) => ({ cx: LX(items[i].s), cy: base - 10 - stackAt[i] * 14 });

  const setScore = (i: number, s: number) => setItems(list => list.map((x, j) => j === i ? { ...x, s: Math.max(0, Math.min(100, Math.round(s))) } : x));

  // A tap on a point picks it; moving 6px sideways (more than up or down) drags its score. The point nearest the press
  // (within GRAB px) is the one picked, so that stacked points 14px apart are each reachable.
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ i: number; x: number; y: number; id: number; on: boolean } | null>(null);
  const onDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button) return;
    const rect = svgRef.current!.getBoundingClientRect();
    const px = (event.clientX - rect.left) * (w / rect.width), py = (event.clientY - rect.top) * (lh / rect.height);
    const i = nearest(items.map((_, j) => pointAt(j)), px, py, GRAB);
    if (i < 0) return;
    setSel(i);
    drag.current = { i, x: event.clientX, y: event.clientY, id: event.pointerId, on: false };
  };
  const onMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    if (!d.on) {
      const dx = Math.abs(event.clientX - d.x), dy = Math.abs(event.clientY - d.y);
      if (dx < 6 || dx < dy) { if (dy > 10) drag.current = null; return; }
      d.on = true;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    }
    const rect = svgRef.current!.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (w / rect.width);
    setScore(d.i, (x - lx0) / (lx1 - lx0) * T_MAX);
  };
  const onEnd = () => { drag.current = null; };

  // The ROC plane.
  const size = Math.min(w, 340), pad = { l: 38, r: 12, t: 10, b: 36 };
  const side = size - pad.l - pad.r;
  const PX = (v: number) => pad.l + v * side, PY = (v: number) => pad.t + (1 - v) * side;
  const pts = rocPoints(items);
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${PX(p.fpr).toFixed(1)} ${PY(p.tpr).toFixed(1)}`).join('');
  const area = `${path}L${PX(1)} ${PY(0)}L${PX(0)} ${PY(0)}Z`;
  const at = rocAt(items, t);
  const auc = aucPairs(items);
  const { p, n } = counts(items);
  const top = Math.max(...items.map(x => x.s)), bottom = Math.min(...items.map(x => x.s));

  const load = (key: keyof typeof PRESET_ITEMS) => setItems(PRESET_ITEMS[key].map(x => ({ ...x })));
  const current = PRESETS.find(pr => PRESET_ITEMS[pr.key].every((x, i) => items[i]?.s === x.s && items[i]?.pos === x.pos));

  return (
    <DemoCard title="スコアの並びを変えて、ROC 曲線と AUC を見る">
      <div ref={wrapRef} className={f.svgWrap}>
        <svg ref={svgRef} width={w} height={lh} viewBox={`0 0 ${w} ${lh}`} role="img"
          aria-label="陽性（丸）と陰性（四角）のスコアを並べた数直線と、しきい値の縦線"
          onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onEnd} onPointerCancel={onEnd}>
          <line x1={lx0} x2={lx1} y1={base} y2={base} className={f.sMuted} />
          {[0, 25, 50, 75, 100].map(s => <g key={s}>
            <line x1={LX(s)} x2={LX(s)} y1={base} y2={base + 5} className={f.sMuted} />
            <text x={LX(s)} y={base + 19} textAnchor="middle" className={f.tMuted}>{(s / 100).toFixed(2)}</text>
          </g>)}
          <rect x={LX(t)} y={4} width={Math.max(0, lx1 - LX(t))} height={base - 4} className={f.fSoft} />
          <line x1={LX(t)} x2={LX(t)} y1={4} y2={base + 4} className={f.sText} strokeWidth={2} />
          {items.map((x, i) => {
            const { cx, cy } = pointAt(i), on = i === sel;
            return <g key={i} style={{ cursor: 'pointer' }}>
              <circle cx={cx} cy={cy} r={GRAB} fill="transparent" />
              {on && <circle cx={cx} cy={cy} r={9.5} className={f.sText} strokeWidth={2} />}
              {x.pos ? <circle cx={cx} cy={cy} r={6} className={f.fAccent} />
                : <rect x={cx - 5.5} y={cy - 5.5} width={11} height={11} style={RED} />}
            </g>;
          })}
        </svg>
      </div>
      <p className={f.readout}>丸が陽性、四角が陰性。しきい値の縦線から右（薄く塗った側）を陽性と判定します。点をタップして選びます。</p>
      <div className={`${f.row} ${f.strip}`}>
        {items.map((x, i) => <button key={i} type="button" className={f.button} aria-pressed={i === sel} onClick={() => setSel(i)}>
          {label[i]} {(x.s / 100).toFixed(2)}
        </button>)}
      </div>
      <DemoStepper label={`${label[sel]}のスコア`} valueText={(items[sel].s / 100).toFixed(2)} min={0} max={1} step={0.01} bump={0.05}
        value={items[sel].s / 100} onChange={x => setScore(sel, x * 100)} />
      <DemoStepper label="しきい値" valueText={(t / 100).toFixed(2)} min={0} max={T_MAX / 100} step={0.01} value={t / 100}
        onChange={x => setT(Math.max(0, Math.min(T_MAX, Math.round(x * 100))))} />
      <p className={f.readout} aria-live="polite">
        <span className={f.line}><b>しきい値 {(t / 100).toFixed(2)}</b>：TP {at.tp}・FN {at.fn}・FP {at.fp}・TN {at.tn} → (FPR, TPR) = ({at.fp}/{n}, {at.tp}/{p}) = ({fmt(at.fpr)}, {fmt(at.tpr)})</span>
        {t > top && <span className={f.line}>しきい値が最大のスコアより上なので、全件が陰性：(0, 0)</span>}
        {t <= bottom && <span className={f.line}>しきい値が最小のスコア以下なので、全件が陽性：(1, 1)</span>}
      </p>
      <div className={f.svgWrap}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={`ROC 曲線。AUC は ${fmt(auc.auc, 3)}`}>
          {[0, 0.25, 0.5, 0.75, 1].map(v => <g key={v}>
            <line x1={PX(v)} x2={PX(v)} y1={PY(0)} y2={PY(1)} className={f.sLine} />
            <line x1={PX(0)} x2={PX(1)} y1={PY(v)} y2={PY(v)} className={f.sLine} />
            <text x={PX(v)} y={PY(0) + 15} textAnchor="middle" className={f.tMuted}>{v}</text>
            <text x={PX(0) - 5} y={PY(v) + 4} textAnchor="end" className={f.tMuted}>{v}</text>
          </g>)}
          <path d={area} className={f.fSoft} />
          <line x1={PX(0)} y1={PY(0)} x2={PX(1)} y2={PY(1)} className={`${f.sMuted} ${f.dash}`} />
          <path d={path} className={f.sAccent} strokeWidth={2.5} strokeLinejoin="round" />
          <circle cx={PX(at.fpr)} cy={PY(at.tpr)} r={6} className={f.fText} />
          <text x={pad.l + side / 2} y={size - 4} textAnchor="middle" className={f.tText}>FPR（偽陽性率）</text>
          <text x={pad.l + 4} y={pad.t + 14} className={f.tText}>TPR</text>
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>AUC = {fmt(auc.auc, 3)}</span>
        <span className={f.line}>AUC = (陽性が上の組 {auc.above} + 同点の組 {auc.ties} × 0.5) ÷ 全組数 {auc.total} = {num(auc.above + auc.ties / 2)}/{auc.total} ≈ {fmt(auc.auc, 3)}</span>
        <span className={f.line}>曲線上の ● が今のしきい値の (FPR, TPR)、点線は AUC = 0.5 の対角線です。</span>
      </p>
      <div className={f.row}>
        {PRESETS.map(pr => <button key={pr.key} type="button" className={f.button} aria-pressed={current?.key === pr.key}
          onClick={() => load(pr.key)}>{pr.label}</button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'roc-builder': () => <RocBuilder />,
};
