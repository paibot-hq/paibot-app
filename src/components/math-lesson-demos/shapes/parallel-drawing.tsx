import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { H, LINE_A, MAX_SLIDE, MAX_SLIDE_TURNING, RULER2, STATIONS, STEP, UP, W, clipLine, cmText, gaps, ruler1, turnAt, withLine, type Line, type Pt } from './parallel-drawing-math';

// shapes/parallel-drawing's demo. slide (step 2): line a, triangle ruler 2 (grey) held as a rail perpendicular to it, and
// triangle ruler 1 (blue) sliding along the rail without turning; "Draw a line" leaves a line along ruler 1's long leg, and
// the widths between neighbouring lines, measured at two places, come out the same. "What if it turns?" makes ruler 1 turn
// 3° every 10px it slides (about the end of its short leg, which stays on the rail): its lines are then not parallel (the
// two widths differ).

type Lang = 'ja' | 'en' | 'zh';
const T = {
  ja: {
    title: '2枚目をレールにして、平行な線をひく',
    up: '上へ', down: '下へ', draw: '線をひく', turning: '回してしまうと？', reset: 'やり直す', a: 'ア',
    slid: (cm: string) => `1枚目を直線アから ${cm} cm すべらせました`,
    turned: (deg: number) => `（${deg}° 回ってしまっています）`,
    narrow: '線の間がせまいので、もう少しはなしてひいてください。',
    compare: '2か所で測ったはばを比べてみましょう。',
    parallel: 'どこで測っても、はばは同じです。だから平行です。',
    hint: '1枚目（青）をドラッグするか「上へ」「下へ」でずらして、「線をひく」を押します。',
    needSlide: 'もう少し上へすべらせてから、線をひきます。',
    ruler: '1枚目の三角定規',
    fig: (n: number) => `直線アと、2枚の三角定規。ひいた線は ${n} 本。`,
  },
  en: {
    title: 'Draw parallel lines using ruler 2 as a rail',
    up: 'Up', down: 'Down', draw: 'Draw a line', turning: 'What if it turns?', reset: 'Start over', a: 'a',
    slid: (cm: string) => `Ruler 1 has slid ${cm} cm from line a`,
    turned: (deg: number) => ` (it has turned ${deg}°)`,
    narrow: 'The lines are too close together. Draw them a little farther apart.',
    compare: 'Compare the widths measured at the 2 places.',
    parallel: 'The width is the same wherever you measure it. So the lines are parallel.',
    hint: 'Drag ruler 1 (blue), or use Up and Down, then press Draw a line.',
    needSlide: 'Slide it up a little more before you draw a line.',
    ruler: 'Triangle ruler 1',
    fig: (n: number) => `Line a and two triangle rulers. ${n} ${n === 1 ? 'line' : 'lines'} drawn.`,
  },
  zh: {
    title: '把第二把三角尺当作轨道，画平行线',
    up: '向上', down: '向下', draw: '画线', turning: '如果转动了会怎样？', reset: '重来', a: 'a',
    slid: (cm: string) => `第一把从直线 a 滑动了 ${cm} cm`,
    turned: (deg: number) => `（已经转了 ${deg}°）`,
    narrow: '线和线之间太近了，请再隔开一点画。',
    compare: '比较一下在两个地方量出的宽度。',
    parallel: '在哪里量，宽度都一样。所以是平行的。',
    hint: '拖动第一把（蓝色），或者用“向上”“向下”移动，再按“画线”。',
    needSlide: '再往上滑一点，然后画线。',
    ruler: '第一把三角尺',
    fig: (n: number) => `直线 a 和两把三角尺。画了 ${n} 条线。`,
  },
};
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const halo: CSSProperties = { paintOrder: 'stroke', stroke: 'var(--surface-strong)', strokeWidth: 4, strokeLinejoin: 'round' };
const xy = (p: Pt) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`;
const pointAt = (x: number, up: number): Pt => { // the point `up` px up the rail direction from line a, above page-x x
  const t = (x - LINE_A.p[0]) / LINE_A.dir[0];
  return [LINE_A.p[0] + LINE_A.dir[0] * t + UP[0] * up, LINE_A.p[1] + LINE_A.dir[1] * t + UP[1] * up];
};

function Slide() {
  const lang = useLang(), t = T[lang];
  const [slide, setSlide] = useState(0);
  const [turning, setTurning] = useState(false);
  const [lines, setLines] = useState<readonly Line[]>([]);
  const max = turning ? MAX_SLIDE_TURNING : MAX_SLIDE;
  const set = (x: number) => setSlide(Math.min(max, Math.max(0, Math.round(x / STEP) * STEP)));
  const turn = turnAt(slide, turning);
  const r1 = ruler1(slide, turn);
  const canDraw = !turning || slide >= 2 * STEP;

  // Dragging ruler 1: only the ruler stops the page from scrolling; it follows the finger along the rail, 10px at a time.
  const svgRef = useRef<SVGSVGElement>(null);
  const now = useRef(slide);
  now.current = slide;
  const drag = useRef<{ x: number; y: number; id: number; start: number } | null>(null);
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!(event.target as Element).closest?.('[data-ruler]') || event.button) return;
    event.preventDefault();
    drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, start: now.current };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    const k = W / (svgRef.current!.getBoundingClientRect().width || W);
    set(d.start + ((event.clientX - d.x) * UP[0] + (event.clientY - d.y) * UP[1]) * k);
  };
  const onPointerEnd = () => { drag.current = null; };
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const stop = (event: TouchEvent) => { if ((event.target as Element).closest?.('[data-ruler]')) event.preventDefault(); };
    svg.addEventListener('touchstart', stop, { passive: false });
    return () => svg.removeEventListener('touchstart', stop);
  }, []);
  const onKey = (event: KeyboardEvent) => {
    const d = event.key === 'ArrowUp' ? STEP : event.key === 'ArrowDown' ? -STEP : 0;
    if (!d) return;
    event.preventDefault();
    set(slide + d);
  };

  const all = gaps(lines);
  const narrow = all.some(g => !g.labelled);
  const crooked = all.some(g => !g.parallel);
  const fine = all.length > 0 && all.every(g => g.parallel && g.labelled);
  const lineA = clipLine(LINE_A);

  return (
    <DemoCard title={t.title}>
      <div className={f.svgWrap}>
        <svg ref={svgRef} width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="group" aria-label={t.fig(lines.length)}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd} onLostPointerCapture={onPointerEnd}>
          <g aria-hidden="true">
          {lineA && <line x1={lineA[0][0]} y1={lineA[0][1]} x2={lineA[1][0]} y2={lineA[1][1]} className={f.sText} strokeWidth={2.5} />}
          {lineA && <text x={lineA[1][0] - 8} y={lineA[1][1] + 16} textAnchor="end" className={f.tText} style={{ ...halo, fontWeight: 700 }}>{t.a}</text>}
          {lines.map((line, i) => {
            const c = clipLine(line);
            return c && <line key={i} x1={c[0][0]} y1={c[0][1]} x2={c[1][0]} y2={c[1][1]} className={f.sAccent} strokeWidth={2} />;
          })}
          <polygon points={`${xy(RULER2.corner)} ${xy(RULER2.long)} ${xy(RULER2.short)}`} style={{ fill: 'var(--muted)', fillOpacity: 0.22, stroke: 'var(--muted)', strokeWidth: 1.5, strokeLinejoin: 'round' }} />
          <text x={(RULER2.corner[0] + RULER2.long[0] + RULER2.short[0]) / 3} y={(RULER2.corner[1] + RULER2.long[1] + RULER2.short[1]) / 3 + 4} textAnchor="middle" className={f.tMuted}>2</text>
          </g>
          <polygon points={`${xy(r1.corner)} ${xy(r1.long)} ${xy(r1.short)}`} data-ruler="" className={f.grip} tabIndex={0} role="slider"
            aria-label={t.ruler} aria-valuemin={0} aria-valuemax={max} aria-valuenow={slide} aria-valuetext={`${cmText(slide)} cm`} onKeyDown={onKey}
            style={{ fill: 'var(--accent)', fillOpacity: 0.28, stroke: 'var(--accent)', strokeWidth: 2, strokeLinejoin: 'round' }} />
          <text x={(r1.corner[0] + r1.long[0] + r1.short[0]) / 3} y={(r1.corner[1] + r1.long[1] + r1.short[1]) / 3 + 4} textAnchor="middle" className={f.tAccent} pointerEvents="none" aria-hidden="true">1</text>
          <g aria-hidden="true">
          {all.map((g, i) => STATIONS.map((x, k) => {
            if (!g.labelled) return null;
            const p = pointAt(x, g.fromAt[k]), q = pointAt(x, g.fromAt[k] + g.widths[k]);
            const bad = !g.parallel, mid: Pt = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
            return <g key={`${i}-${k}`}>
              <line x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} className={`${bad ? f.sError : f.sMuted} ${f.dash}`} strokeWidth={1.6} />
              <text x={mid[0] + (k === 0 ? 5 : -5)} y={mid[1] + 4} textAnchor={k === 0 ? 'start' : 'end'} className={bad ? f.tError : f.tText}
                style={{ ...halo, fontSize: 12 }}>{cmText(g.widths[k])} cm</text>
            </g>;
          }))}
          </g>
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}><b>{t.slid(cmText(slide))}{turning ? t.turned(turn) : ''}</b></span>
        {/* The widths (red when they differ) show it; the sentence that says why is the quick check's answer. */}
        {crooked && <span className={f.line}>{t.compare}</span>}
        {narrow && <span className={f.warnLine}>{t.narrow}</span>}
        {fine && !crooked && <span className={f.line} style={{ color: 'var(--success)', fontWeight: 700 }}>{t.parallel}</span>}
        {!canDraw && <span className={f.line}>{t.needSlide}</span>}
        {lines.length === 0 && canDraw && <span className={f.line}>{t.hint}</span>}
      </p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={slide >= max} onClick={() => set(slide + STEP)}>{t.up}</button>
        <button type="button" className={f.button} disabled={slide <= 0} onClick={() => set(slide - STEP)}>{t.down}</button>
        <button type="button" className={f.button} disabled={!canDraw} onClick={() => setLines(l => withLine(l, { p: r1.corner, dir: r1.dir }))}>{t.draw}</button>
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={turning} onClick={() => { setTurning(!turning); setSlide(0); setLines([]); }}>{t.turning}</button>
        <button type="button" className={f.button} onClick={() => { setSlide(0); setLines([]); }}>{t.reset}</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'slide': () => <Slide />,
};
