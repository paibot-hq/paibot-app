import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f, useReducedMotion } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { COLS, ROWS, START, angles, corner, gatheredStarts, isRight, moveVertex, shownAngles, snap, type P } from './angle-sum-math';

// shapes/angle-sum's demo. drag-vertex (step 0): a triangle on a grid; drag a vertex (it snaps to the grid) and the three
// angles change but always add up to 180°. "Cut and gather" moves the three corners (1 s) to one point on a dotted line
// under the grid, where they make a straight line.

type Lang = 'ja' | 'en' | 'zh';
const T = {
  ja: {
    title: '3つの角を集めると、一直線（180°）',
    gather: '切って集める',
    back: 'もどす',
    line: '3つの角が、すき間なく一直線に並びました。一直線の角は 180° です。',
    hint: '頂点（丸）をドラッグして、三角形の形を変えてみましょう。',
    vertex: (i: number) => `頂点 ${i + 1}`,
    fig: (a: number[]) => `方眼の上の三角形。角は ${a[0]}°、${a[1]}°、${a[2]}°。`,
  },
  en: {
    title: 'Gather the 3 angles: a straight line (180°)',
    gather: 'Cut and gather',
    back: 'Put back',
    line: 'The 3 angles line up with no gaps and make a straight line. A straight angle is 180°.',
    hint: 'Drag a vertex (a circle) to change the shape of the triangle.',
    vertex: (i: number) => `Vertex ${i + 1}`,
    fig: (a: number[]) => `A triangle on a grid. Its angles are ${a[0]}°, ${a[1]}° and ${a[2]}°.`,
  },
  zh: {
    title: '把 3 个角拼在一起，成了一条直线（180°）',
    gather: '剪下来拼在一起',
    back: '放回去',
    line: '3 个角不留空隙地排成了一条直线。平角是 180°。',
    hint: '拖动顶点（圆点），改变三角形的形状试试。',
    vertex: (i: number) => `顶点 ${i + 1}`,
    fig: (a: number[]) => `方格上的三角形。3 个角是 ${a[0]}°、${a[1]}°、${a[2]}°。`,
  },
};
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const W = 320, H = 240, CELL = 28, OX = 20, OY = 12 + ROWS * CELL; // the grid's bottom-left corner
const SECTOR = 40, GX = 160, GY = 226; // where the corners are gathered
const X = (x: number) => OX + x * CELL;
const Y = (y: number) => OY - y * CELL;
const COLOURS = ['var(--accent)', 'var(--success)', 'var(--error)'];
const halo: CSSProperties = { paintOrder: 'stroke', stroke: 'var(--surface-strong)', strokeWidth: 4, strokeLinejoin: 'round' };
const ease = (k: number) => (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) * (1 - k));
const rad = (d: number) => (d * Math.PI) / 180;
// The shortest turn from a to b (degrees).
const turn = (a: number, b: number) => { let d = (b - a) % 360; if (d <= -180) d += 360; if (d > 180) d -= 360; return d; };

// A sector of radius r and `size` degrees, from 0° counter-clockwise (screen y points down).
const sectorPath = (r: number, size: number) =>
  `M0,0 L${r},0 A${r},${r} 0 0 0 ${(r * Math.cos(rad(size))).toFixed(2)},${(-r * Math.sin(rad(size))).toFixed(2)} Z`;

function DragVertex() {
  const lang = useLang(), t = T[lang];
  const [pts, setPts] = useState<readonly P[]>(START);
  const [gathered, setGathered] = useState(false);
  const [k, setK] = useState(0);
  const reduced = useReducedMotion();
  const kNow = useRef(k);
  kNow.current = k;

  useEffect(() => {
    const target = gathered ? 1 : 0;
    if (reduced) { setK(target); return; }
    const from = kNow.current;
    if (from === target) return;
    let raf = 0;
    const start = performance.now();
    const frame = (time: number) => {
      const u = Math.min(1, (time - start) / 1000);
      setK(from + (target - from) * ease(u));
      if (u < 1) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [gathered, reduced]);

  // Dragging a vertex: only its 44px circle stops the page from scrolling; it snaps to the nearest grid point.
  const svgRef = useRef<SVGSVGElement>(null);
  const now = useRef(pts);
  now.current = pts;
  const drag = useRef<{ i: number; id: number } | null>(null);
  const toGrid = (event: ReactPointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const sx = ((event.clientX - rect.left) * W) / (rect.width || W), sy = ((event.clientY - rect.top) * H) / (rect.height || H);
    return snap((sx - OX) / CELL, (OY - sy) / CELL);
  };
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    const grip = (event.target as Element).closest?.('[data-v]');
    if (!grip || event.button || gathered) return;
    event.preventDefault();
    drag.current = { i: Number(grip.getAttribute('data-v')), id: event.pointerId };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    const q = toGrid(event), p = now.current[d.i];
    if (q[0] !== p[0] || q[1] !== p[1]) setPts(moveVertex(now.current, d.i, q));
  };
  const onPointerEnd = () => { drag.current = null; };
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const stop = (event: TouchEvent) => { if ((event.target as Element).closest?.('[data-v]')) event.preventDefault(); };
    svg.addEventListener('touchstart', stop, { passive: false });
    return () => svg.removeEventListener('touchstart', stop);
  }, []);
  const onKey = (i: number) => (event: KeyboardEvent) => {
    const step: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, 1], ArrowDown: [0, -1] };
    const s = step[event.key];
    if (!s || gathered) return;
    event.preventDefault();
    const [x, y] = pts[i];
    setPts(moveVertex(pts, i, snap(x + s[0], y + s[1])));
  };

  const exact = angles(pts), shown = shownAngles(exact);
  const corners = [0, 1, 2].map(i => corner(pts, i));
  const targets = gatheredStarts(corners.map(c => c.size));

  return (
    <DemoCard title={t.title}>
      <div className={f.svgWrap}>
        <svg ref={svgRef} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={t.fig(shown)}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd} onLostPointerCapture={onPointerEnd}>
          <g aria-hidden="true">
          {Array.from({ length: COLS + 1 }, (_, i) => <line key={`v${i}`} x1={X(i)} x2={X(i)} y1={Y(0)} y2={Y(ROWS)} className={f.sLine} />)}
          {Array.from({ length: ROWS + 1 }, (_, i) => <line key={`h${i}`} x1={X(0)} x2={X(COLS)} y1={Y(i)} y2={Y(i)} className={f.sLine} />)}
          <line x1={20} x2={W - 20} y1={GY} y2={GY} className={`${k === 1 ? f.sText : f.sMuted} ${f.dash}`} strokeWidth={k === 1 ? 2 : 1.2} />
          <polygon points={pts.map(([x, y]) => `${X(x)},${Y(y)}`).join(' ')} style={{ fill: 'var(--accent)', fillOpacity: 0.06, stroke: 'var(--text)', strokeWidth: 2.5, strokeLinejoin: 'round', opacity: k > 0 ? 0.45 : 1 }} />
          {corners.map((c, i) => {
            const [vx, vy] = pts[i], right = isRight(c.size) && k === 0;
            const x = X(vx) + (GX - X(vx)) * k, y = Y(vy) + (GY - Y(vy)) * k;
            const start = c.start + turn(c.start, targets[i]) * k;
            const r = right ? 0 : 14 + (SECTOR - 14) * k;
            const mid = rad(c.start + c.size / 2), lr = c.size < 30 ? 36 : 24;
            return <g key={i}>
              {right
                ? <path d={`M${X(vx)},${Y(vy)} m${12 * Math.cos(rad(c.start))},${-12 * Math.sin(rad(c.start))} l${12 * Math.cos(rad(c.start + 90))},${-12 * Math.sin(rad(c.start + 90))} l${-12 * Math.cos(rad(c.start))},${12 * Math.sin(rad(c.start))}`}
                  style={{ fill: 'none', stroke: COLOURS[i], strokeWidth: 2.5 }} />
                : <path d={sectorPath(r, c.size)} transform={`translate(${x.toFixed(2)},${y.toFixed(2)}) rotate(${(-start).toFixed(2)})`}
                  style={{ fill: COLOURS[i], fillOpacity: k > 0 ? 0.55 : 0.3, stroke: COLOURS[i], strokeWidth: 1.5 }} />}
              {k === 0 && <text x={X(vx) + lr * Math.cos(mid)} y={Y(vy) - lr * Math.sin(mid) + 4} textAnchor="middle"
                style={{ ...halo, fill: COLOURS[i], fontSize: 13, fontWeight: 700 }}>{shown[i]}°</text>}
            </g>;
          })}
          {k === 1 && <text x={GX} y={GY + 13} textAnchor="middle" className={f.tText} style={halo}>180°</text>}
          </g>
          {k === 0 && pts.map(([x, y], i) => <g key={i}>
            <circle cx={X(x)} cy={Y(y)} r={6} aria-hidden="true" style={{ fill: 'var(--surface-strong)', stroke: 'var(--text)', strokeWidth: 2.5 }} />
            <circle cx={X(x)} cy={Y(y)} r={22} fill="transparent" data-v={i} className={f.grip} tabIndex={0} role="slider"
              aria-label={t.vertex(i)} aria-valuetext={`(${x}, ${y})`} aria-valuenow={x} aria-valuemin={0} aria-valuemax={COLS} onKeyDown={onKey(i)} />
          </g>)}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>
          {shown.map((a, i) => <span key={i}><span style={{ color: COLOURS[i] }}>{a}°</span>{i < 2 ? (lang === 'ja' ? ' ＋ ' : ' + ') : ''}</span>)}
          {lang === 'ja' ? ' ＝ 180°' : ' = 180°'}
        </span>
        <span className={f.line}>{k === 1 ? t.line : t.hint}</span>
      </p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={gathered} onClick={() => setGathered(true)}>{t.gather}</button>
        <button type="button" className={f.button} disabled={!gathered} onClick={() => setGathered(false)}>{t.back}</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'drag-vertex': () => <DragVertex />,
};
