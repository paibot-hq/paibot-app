import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { LEFT, MATCH, NAMES, SHAPE, SIDES, START, clampAt, flipped, placeCopy, status, turned, type Pt } from './congruent-math';

// shapes/congruent's demo. overlay (step 1): triangle ABC (left, coloured vertices) and a congruent triangle DEF (right,
// flipped and turned). Slide DEF by dragging it, turn it 30° at a time and flip it; when it fits on ABC it snaps on, and
// the corresponding vertices and sides are named. Side lengths are not shown.

type Lang = 'ja' | 'en' | 'zh';
const T = {
  ja: {
    title: '右の三角形を、左の三角形にぴったり重ねる',
    left: '左に 30° 回す', right: '右に 30° 回す', flip: '裏返す', reset: '最初から',
    pairs: `A と ${MATCH.A}、B と ${MATCH.B}、C と ${MATCH.C} が対応しています`,
    sides: SIDES.map(([p, q]) => `辺 ${p} と辺 ${q}`).join('、') + ' が対応しています',
    needFlip: '裏返すと重なります。',
    needFlipTurn: '裏返して、回すと重なります。',
    needTurn: '回して向きを合わせると重なります。',
    hint: '右の三角形をドラッグしてずらし、ボタンで回したり裏返したりして、左の三角形に重ねてみましょう。',
    copy: '右の三角形 DEF（矢印キーでずらせます）',
    fig: (fit: boolean) => `三角形ABC と、それと合同な三角形DEF。${fit ? 'ぴったり重なっています。' : ''}`,
  },
  en: {
    title: 'Put the triangle on the right exactly on the one on the left',
    left: 'Turn 30° left', right: 'Turn 30° right', flip: 'Flip over', reset: 'Start over',
    pairs: `A and ${MATCH.A}, B and ${MATCH.B}, C and ${MATCH.C} correspond`,
    sides: SIDES.map(([p, q]) => `side ${p} and side ${q}`).join(', ').replace(/^s/, 'S') + ' correspond',
    needFlip: 'Flip it over and it will fit.',
    needFlipTurn: 'Flip it over, then turn it, and it will fit.',
    needTurn: 'Turn it to match and it will fit.',
    hint: 'Drag the triangle on the right to slide it, and use the buttons to turn or flip it, until it sits on the one on the left.',
    copy: 'Triangle DEF on the right (arrow keys slide it)',
    fig: (fit: boolean) => `Triangle ABC and a congruent triangle DEF.${fit ? ' They fit exactly on each other.' : ''}`,
  },
  zh: {
    title: '把右边的三角形和左边的三角形完全叠在一起',
    left: '向左转 30°', right: '向右转 30°', flip: '翻过来', reset: '重新开始',
    pairs: `A 和 ${MATCH.A}、B 和 ${MATCH.B}、C 和 ${MATCH.C} 对应`,
    sides: SIDES.map(([p, q]) => `边 ${p} 和边 ${q}`).join('、') + ' 对应',
    needFlip: '翻过来就能重合。',
    needFlipTurn: '翻过来，再旋转就能重合。',
    needTurn: '旋转对准方向就能重合。',
    hint: '拖动右边的三角形来平移，用按钮旋转或翻过来，叠到左边的三角形上试试。',
    copy: '右边的三角形 DEF（用方向键平移）',
    fig: (fit: boolean) => `三角形 ABC 和与它全等的三角形 DEF。${fit ? '两个完全重合了。' : ''}`,
  },
};
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const W = 320, H = 260;
const COLOURS = ['var(--error)', 'var(--accent)', 'var(--success)']; // A red, B blue, C green
const halo: CSSProperties = { paintOrder: 'stroke', stroke: 'var(--surface-strong)', strokeWidth: 4, strokeLinejoin: 'round' };
const pts = (p: readonly Pt[]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
// A label d px from vertex v, away from the centroid c.
const away = (v: Pt, c: Pt, d: number): Pt => { const dx = v[0] - c[0], dy = v[1] - c[1], n = Math.hypot(dx, dy) || 1; return [v[0] + (dx / n) * d, v[1] + (dy / n) * d + 4]; };

function Overlay() {
  const lang = useLang(), t = T[lang];
  const [at, setAt] = useState<Pt>(START.at);
  const [pose, setPose] = useState({ turn: START.turn, flip: START.flip });
  const st = status(at, pose.turn, pose.flip);
  const fit = st === 'fit';
  const shown: Pt = fit ? LEFT : at;
  const left = SHAPE.map(([x, y]) => [LEFT[0] + x, LEFT[1] + y] as const);
  const copy = placeCopy(shown, fit ? 0 : pose.turn, pose.flip);

  // Dragging the copy: only the triangle itself stops the page from scrolling.
  const svgRef = useRef<SVGSVGElement>(null);
  const now = useRef(at);
  now.current = at;
  const drag = useRef<{ x: number; y: number; id: number; start: Pt } | null>(null);
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!(event.target as Element).closest?.('[data-copy]') || event.button) return;
    event.preventDefault();
    drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, start: now.current };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    const k = W / (svgRef.current!.getBoundingClientRect().width || W);
    setAt(clampAt([d.start[0] + (event.clientX - d.x) * k, d.start[1] + (event.clientY - d.y) * k]));
  };
  const onPointerEnd = () => {
    drag.current = null;
    if (status(now.current, pose.turn, pose.flip) === 'fit') setAt(LEFT);
  };
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const stop = (event: TouchEvent) => { if ((event.target as Element).closest?.('[data-copy]')) event.preventDefault(); };
    svg.addEventListener('touchstart', stop, { passive: false });
    return () => svg.removeEventListener('touchstart', stop);
  }, []);
  const onKey = (event: KeyboardEvent) => {
    const step: Record<string, Pt> = { ArrowLeft: [-10, 0], ArrowRight: [10, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] };
    const s = step[event.key];
    if (!s) return;
    event.preventDefault();
    setAt(clampAt([shown[0] + s[0], shown[1] + s[1]]));
  };
  const turnBy = (by: number) => { setPose(p => ({ ...p, turn: turned(p.turn, by) })); if (fit) setAt(LEFT); };

  return (
    <DemoCard title={t.title}>
      <div className={f.svgWrap}>
        <svg ref={svgRef} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={t.fig(fit)}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd} onLostPointerCapture={onPointerEnd}>
          <polygon points={pts(left)} style={{ fill: 'var(--muted)', fillOpacity: 0.12, stroke: 'var(--text)', strokeWidth: 2, strokeLinejoin: 'round' }} />
          <polygon points={pts(copy)} data-copy="" className={f.grip} tabIndex={0} role="button" aria-label={t.copy} onKeyDown={onKey}
            style={{ fill: 'var(--accent)', fillOpacity: fit ? 0.25 : 0.18, stroke: fit ? 'var(--success)' : 'var(--accent)', strokeWidth: fit ? 3 : 2.2, strokeLinejoin: 'round' }} />
          {left.map((v, i) => {
            const [x, y] = away(v, LEFT, 12);
            return <g key={i}>
              <circle cx={v[0]} cy={v[1]} r={5.5} style={{ fill: COLOURS[i] }} />
              <text x={x} y={y} textAnchor="middle" style={{ ...halo, fill: COLOURS[i], fontSize: 14, fontWeight: 700 }}>{'ABC'[i]}</text>
            </g>;
          })}
          {copy.map((v, i) => {
            const [x, y] = away(v, shown, fit ? 27 : 12);
            return <g key={i} pointerEvents="none">
              <circle cx={v[0]} cy={v[1]} r={fit ? 4 : 4.5} style={fit ? { fill: COLOURS[i], stroke: 'var(--surface-strong)', strokeWidth: 1.5 } : { fill: 'var(--surface-strong)', stroke: 'var(--text)', strokeWidth: 1.8 }} />
              <text x={x} y={y} textAnchor="middle" className={fit ? undefined : f.tText}
                style={fit ? { ...halo, fill: COLOURS[i], fontSize: 14, fontWeight: 700 } : { ...halo, fontWeight: 700 }}>{NAMES[i]}</text>
            </g>;
          })}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        {fit
          ? <><span className={f.big} style={{ color: 'var(--success)' }}>{t.pairs}</span><span className={f.line}><b>{t.sides}</b></span></>
          : <span className={f.line}><b>{st === 'flip' ? t.needFlip : st === 'flipTurn' ? t.needFlipTurn : st === 'turn' ? t.needTurn : t.hint}</b></span>}
      </p>
      <div className={f.row}>
        <button type="button" className={f.button} onClick={() => turnBy(-30)}>{t.left}</button>
        <button type="button" className={f.button} onClick={() => turnBy(30)}>{t.right}</button>
        <button type="button" className={f.button} onClick={() => { setPose(p => flipped(p)); if (fit) setAt(LEFT); }}>{t.flip}</button>
        <button type="button" className={f.button} onClick={() => { setAt(START.at); setPose({ turn: START.turn, flip: START.flip }); }}>{t.reset}</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'overlay': () => <Overlay />,
};
