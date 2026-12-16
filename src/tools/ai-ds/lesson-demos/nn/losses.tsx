import { useEffect, useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { LIM, clampPt, contrastiveDiff, contrastiveSame, dist, lossText, triplet, type Pt } from './losses-math';

// nn/losses's demos. triplet-plane (step 5): the anchor a, the positive p and the negative n on the plane (drag them); round
// a, circles of radius d(a,p) and d(a,p) + m. The triplet loss is 0 (green) once n is outside the outer circle. Also the
// squared-distance version, and the same points read as pairs (contrastive loss).

type Key = 'a' | 'p' | 'n';
const START: Record<Key, [number, number]> = { a: [0, 0], p: [0.6, 0.8], n: [1.2, 0.9] };
const NAMES: Record<Key, string> = { a: 'アンカー a', p: 'ポジティブ p', n: 'ネガティブ n' };
const OK = 'var(--success)', BAD = 'var(--error)';

function TripletPlane() {
  const [pts, setPts] = useState<Record<Key, [number, number]>>(START);
  const [order, setOrder] = useState<Key[]>(['a', 'p', 'n']); // drawn in this order: the last touched on top
  const [m, setM] = useState(1);
  const [squared, setSquared] = useState(false);
  const [pairs, setPairs] = useState(false);
  const [pick, setPick] = useState<Key>('n');
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const clipId = `triplet${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const size = Math.max(260, Math.min(width, 400));
  const sc = (size - 16) / (2 * LIM), c0 = size / 2;
  const X = (x: number) => c0 + x * sc, Y = (y: number) => c0 - y * sc;

  const t = triplet(pts.a, pts.p, pts.n, m, squared);
  const safe = t.loss === 0;
  const tone = safe ? OK : BAD;
  const move = (k: Key, p: Pt) => setPts(s => ({ ...s, [k]: clampPt([Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100]) }));
  const raise = (k: Key) => setOrder(o => [...o.filter(x => x !== k), k]);

  // Dragging a point by its grip (44px across); the page does not scroll under a grip.
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ k: Key; id: number } | null>(null);
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const stop = (event: TouchEvent) => { if ((event.target as Element).closest?.('[data-grip]')) event.preventDefault(); };
    svg.addEventListener('touchstart', stop, { passive: false });
    return () => svg.removeEventListener('touchstart', stop);
  }, []);
  const toPlane = (event: ReactPointerEvent): Pt => {
    const rect = svgRef.current!.getBoundingClientRect();
    const px = (event.clientX - rect.left) * (size / rect.width), py = (event.clientY - rect.top) * (size / rect.height);
    return [(px - c0) / sc, (c0 - py) / sc];
  };
  const onDown = (k: Key) => (event: ReactPointerEvent<SVGGElement>) => {
    if (event.button) return;
    drag.current = { k, id: event.pointerId };
    raise(k); setPick(k);
    try { svgRef.current?.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    event.preventDefault();
  };
  const onMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    move(d.k, toPlane(event));
  };
  const onEnd = () => { drag.current = null; };

  const dan = dist(pts.a, pts.n), dap = dist(pts.a, pts.p);
  const style: Record<Key, { fill: string }> = { a: { fill: 'var(--text)' }, p: { fill: 'var(--accent)' }, n: { fill: tone } };
  const formula = squared
    ? `max(0, ${fmt(dap * dap)} − ${fmt(dan * dan)} + ${fmt(m, 1)}) = ${lossText(t.loss)}`
    : `max(0, ${fmt(dap)} − ${fmt(dan)} + ${fmt(m, 1)}) = ${lossText(t.loss)}`;

  return (
    <DemoCard title="3つの点を動かして、Triplet loss が 0 になる位置を探す">
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={!squared} onClick={() => setSquared(false)}>距離そのまま</button>
        <button type="button" className={f.button} aria-pressed={squared} onClick={() => setSquared(true)}>二乗距離</button>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}><b>d(a, p)</b> = {fmt(dap)}　<b>d(a, n)</b> = {fmt(dan)}</span>
        <span className={f.big}>Triplet loss = {lossText(t.loss)}</span>
        <span className={f.line}>{squared ? '‖a−p‖² − ‖a−n‖² + m：' : 'd(a, p) − d(a, n) + m：'}{formula}</span>
      </p>
      <p className={f.status} data-tone={safe ? 'ok' : 'warn'}>
        {safe ? 'n が外側の円の外（または円の上）にあるので、損失は 0 です。' : 'n が外側の円の内側にあるので、損失が出ます（n を押し離す）。'}
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg ref={svgRef} width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img"
          aria-label={`平面上のアンカー a、ポジティブ p、ネガティブ n と、a を中心とする半径 d(a,p) と ${squared ? '√(d(a,p)² + m)' : 'd(a,p) + m'} の円`}
          onPointerMove={onMove} onPointerUp={onEnd} onPointerCancel={onEnd}>
          <defs><clipPath id={clipId}><rect x={X(-LIM)} y={Y(LIM)} width={2 * LIM * sc} height={2 * LIM * sc} /></clipPath></defs>
          {[-2, -1, 0, 1, 2].map(k => <g key={k}>
            <line x1={X(k)} x2={X(k)} y1={Y(LIM)} y2={Y(-LIM)} className={k === 0 ? f.sMuted : f.sLine} />
            <line x1={X(-LIM)} x2={X(LIM)} y1={Y(k)} y2={Y(k)} className={k === 0 ? f.sMuted : f.sLine} />
            {k !== 0 && <text x={X(k) + 3} y={Y(0) + 13} className={f.tMuted}>{fmt(k, 0)}</text>}
            {k !== 0 && <text x={X(0) + 4} y={Y(k) + 4} className={f.tMuted}>{fmt(k, 0)}</text>}
          </g>)}
          <g clipPath={`url(#${clipId})`}>
            {pairs && m > 0 && <circle cx={X(pts.a[0])} cy={Y(pts.a[1])} r={m * sc} className={`${f.sMuted} ${f.dash}`} strokeWidth={1} />}
            <circle cx={X(pts.a[0])} cy={Y(pts.a[1])} r={dap * sc} className={`${f.sAccent} ${f.dash}`} strokeWidth={1.5} />
            <circle cx={X(pts.a[0])} cy={Y(pts.a[1])} r={t.radius * sc} style={{ stroke: tone, fill: tone, fillOpacity: 0.07 }} strokeWidth={2} />
            <line x1={X(pts.a[0])} y1={Y(pts.a[1])} x2={X(pts.p[0])} y2={Y(pts.p[1])} className={f.sAccent} strokeWidth={1.5} />
            <line x1={X(pts.a[0])} y1={Y(pts.a[1])} x2={X(pts.n[0])} y2={Y(pts.n[1])} style={{ stroke: tone }} strokeWidth={1.5} />
          </g>
          {order.map(k => {
            const [x, y] = pts[k];
            return <g key={k} data-grip="" className={f.grip} onPointerDown={onDown(k)}>
              <circle cx={X(x)} cy={Y(y)} r={22} fill="transparent" />
              <circle cx={X(x)} cy={Y(y)} r={k === 'a' ? 8 : 7} style={style[k]} />
              <text x={X(x) + 10} y={Y(y) - 9} className={f.tText} style={{ fontWeight: 700 }}>{k}</text>
            </g>;
          })}
        </svg>
      </div>
      <p className={f.readout}>
        点線の円は半径 d(a, p)、色の付いた円は半径 {squared ? '√(d(a, p)² + m)' : 'd(a, p) + m'}。n がこの外に出ると損失 0（緑）、内側なら損失あり（赤）。
      </p>
      <DemoStepper label="マージン m" valueText={fmt(m, 1)} min={0} max={2} step={0.1} value={m} onChange={x => setM(Math.round(x * 10) / 10)} />
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={pairs} onClick={() => setPairs(!pairs)}>ペアで見る（Contrastive）</button>
        <button type="button" className={f.button} onClick={() => { setPts(START); setOrder(['a', 'p', 'n']); }}>初期配置に戻す</button>
      </div>
      {pairs && <p className={f.readout} aria-live="polite">
        <span className={f.line}><b>a と p（同じクラス）</b>：½·d² = ½ × {fmt(dap)}² = {fmt(contrastiveSame(dap))}</span>
        <span className={f.line}><b>a と n（違うクラス）</b>：½·max(0, m − d)² = ½ × max(0, {fmt(m, 1)} − {fmt(dan)})² = {fmt(contrastiveDiff(dan, m))}</span>
        <span className={f.line}>細い点線の円が半径 m。違うクラスのペアは、この内側にあるときだけ押し離されます。</span>
      </p>}
      <details className={f.more}>
        <summary>座標を数字で動かす</summary>
        <div className={f.row}>
          {(['a', 'p', 'n'] as const).map(k => <button key={k} type="button" className={f.button} aria-pressed={pick === k}
            onClick={() => { setPick(k); raise(k); }}>{NAMES[k]}</button>)}
        </div>
        <div className={f.pair}>
          <DemoStepper label={`${pick} の x`} valueText={fmt(pts[pick][0], 1)} min={-LIM} max={LIM} step={0.1} value={pts[pick][0]}
            onChange={x => move(pick, [x, pts[pick][1]])} />
          <DemoStepper label={`${pick} の y`} valueText={fmt(pts[pick][1], 1)} min={-LIM} max={LIM} step={0.1} value={pts[pick][1]}
            onChange={y => move(pick, [pts[pick][0], y])} />
        </div>
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'triplet-plane': () => <TripletPlane />,
};
