import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { CURVES, areaReport, type Verdict } from './area-math';

// integral/area's signed demo (step 3): y = x² − 1 (or x³ − 4x² + 3x) on a ≤ x ≤ b, the part above the x-axis blue and the
// part below red. Drag the ends a and b on the axis (0.1 steps), or use their sliders; once the interval crosses a zero,
// the definite integral and the area part ways.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const T = {
  ja: {
    c: '：',
    title: '区間の端を動かして、定積分と面積を比べる',
    aria: (c: string, a: string, b: string, v: string) => `${c} のグラフ。区間 ${a} ≤ x ≤ ${b}。${v}`,
    end: (e: string) => `区間の端 ${e}`, interval: '区間', integral: '定積分', above: 'x 軸より上の部分の面積', below: '下の部分の面積', total: '面積の合計',
    verdict: { equal: '定積分 = 面積', negative: '定積分 = −（面積）', split: '定積分 ≠ 面積：交点で区間を分けて足す' } satisfies Record<Verdict, string>,
    hint: 'x 軸の上の a・b の丸をつかんで動かせます。',
  },
  en: {
    c: ': ',
    title: 'Move the ends of the interval and compare the definite integral with the area',
    aria: (c: string, a: string, b: string, v: string) => `The graph of ${c}. Interval ${a} ≤ x ≤ ${b}. ${v}`,
    end: (e: string) => `End ${e} of the interval`, interval: 'Interval', integral: 'Definite integral', above: 'Area above the x-axis', below: 'Area below', total: 'Total area',
    verdict: { equal: 'Definite integral = area', negative: 'Definite integral = −(area)', split: 'Definite integral ≠ area: split the interval at the crossing points and add' } satisfies Record<Verdict, string>,
    hint: 'Grab the circles a and b on the x-axis to move them.',
  },
  zh: {
    c: ': ',
    title: '移动区间的端点，比较定积分与面积',
    aria: (c: string, a: string, b: string, v: string) => `${c} 的图象。区间 ${a} ≤ x ≤ ${b}。${v}`,
    end: (e: string) => `区间的端点 ${e}`, interval: '区间', integral: '定积分', above: 'x 轴上方部分的面积', below: '下方部分的面积', total: '面积之和',
    verdict: { equal: '定积分 = 面积', negative: '定积分 = −（面积）', split: '定积分 ≠ 面积，要在交点处把区间分开再相加' } satisfies Record<Verdict, string>,
    hint: '可以抓住 x 轴上的 a、b 圆点来移动它们。',
  },
};

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const tenth = (k: number) => fmt(k / 10, 1);

function Signed() {
  const t = T[useLang()];
  const [which, setWhich] = useState(0);
  const curve = CURVES[which];
  const [ka, setKa] = useState(curve.ka0);
  const [kb, setKb] = useState(curve.kb0);
  const ids = useId();
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = width, h = 220;
  const g = { l: 26, r: 8, t: 8, b: 40 }; // room under the axis for the grips
  const { x: [x0, x1], y: [y0, y1] } = curve.view;
  const X = (x: number) => g.l + (x - x0) / (x1 - x0) * (w - g.l - g.r);
  const Y = (y: number) => h - g.b - (y - y0) / (y1 - y0) * (h - g.t - g.b);
  const a = ka / 10, b = kb / 10, rep = areaReport(curve, ka, kb);
  let path = '', fill = '';
  for (let i = 0; i <= 200; i++) {
    const x = x0 + (x1 - x0) * i / 200;
    path += `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(curve.f(x)).toFixed(1)}`;
  }
  for (let i = 0; i <= 120; i++) {
    const x = a + (b - a) * i / 120;
    fill += `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(curve.f(x)).toFixed(1)}`;
  }
  fill += `L${X(b)},${Y(0)}L${X(a)},${Y(0)}Z`;
  const ay = Y(0), by = Y(0) + (kb - ka < 6 ? 32 : 0);

  const setEnds = (nextA: number, nextB: number) => {
    setKa(clamp(nextA, curve.kMin, curve.kMax - 1));
    setKb(clamp(nextB, curve.kMin + 1, curve.kMax));
  };
  const moveA = (v: number) => setKa(clamp(v, curve.kMin, kb - 1));
  const moveB = (v: number) => setKb(clamp(v, ka + 1, curve.kMax));

  // A grip follows the finger along the axis (snapped to 0.1) once it has moved; the rest of the figure scrolls the page.
  const svgRef = useRef<SVGSVGElement>(null);
  // `off`: how far (in x) the finger landed from the grip's centre, kept while it drags so that the grip does not jump.
  const drag = useRef<{ end: 'a' | 'b'; id: number; off: number } | null>(null);
  const xAt = (event: ReactPointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return x0 + ((event.clientX - rect.left) * (w / (rect.width || w)) - g.l) / (w - g.l - g.r) * (x1 - x0);
  };
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    const grip = (event.target as Element).closest?.('[data-end]');
    if (!grip || event.button) return;
    event.preventDefault();
    const end = grip.getAttribute('data-end') as 'a' | 'b';
    drag.current = { end, id: event.pointerId, off: xAt(event) - (end === 'a' ? ka : kb) / 10 };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    const k = Math.round((xAt(event) - d.off) * 10);
    if (d.end === 'a') moveA(k); else moveB(k);
  };
  const onPointerEnd = () => { drag.current = null; };
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const stop = (event: TouchEvent) => { if ((event.target as Element).closest?.('[data-end]')) event.preventDefault(); };
    svg.addEventListener('touchstart', stop, { passive: false });
    return () => svg.removeEventListener('touchstart', stop);
  }, []);
  const onKey = (end: 'a' | 'b') => (event: ReactKeyboardEvent) => {
    const step = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    if (end === 'a') moveA(ka + step); else moveB(kb + step);
  };
  const pick = (i: number) => { setWhich(i); setEnds(CURVES[i].ka0, CURVES[i].kb0); };
  const grip = (end: 'a' | 'b', k: number, cy: number) => <g data-end={end} className={f.grip} tabIndex={0} role="slider" aria-label={t.end(end)}
    aria-valuemin={curve.kMin / 10} aria-valuemax={curve.kMax / 10} aria-valuenow={k / 10} aria-valuetext={`${end} = ${tenth(k)}`}
    onKeyDown={onKey(end)} style={{ outline: 'none', cursor: 'ew-resize' }}>
    {cy !== Y(0) && <line x1={X(k / 10)} x2={X(k / 10)} y1={Y(0)} y2={cy} className={f.sMuted} />}
    <circle cx={X(k / 10)} cy={cy} r={22} fill="transparent" />
    <circle cx={X(k / 10)} cy={cy} r={14} style={{ fill: 'var(--bg)', stroke: 'var(--text)', strokeWidth: 2 }} />
    <text x={X(k / 10)} y={cy + 4} textAnchor="middle" className={f.tText}>{end}</text>
  </g>;
  const yTicks = curve.key === 'square' ? [-1, 0, 1, 2, 3] : [-3, -2, -1, 0, 1, 2, 3, 4, 5];

  return (
    <DemoCard title={t.title}>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg ref={svgRef} width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="group" aria-label={t.aria(curve.label, tenth(ka), tenth(kb), t.verdict[rep.verdict])}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd} onLostPointerCapture={onPointerEnd}>
          <defs>
            <clipPath id={`${ids}u`}><rect x={0} y={0} width={w} height={Y(0)} /></clipPath>
            <clipPath id={`${ids}d`}><rect x={0} y={Y(0)} width={w} height={h} /></clipPath>
          </defs>
          {yTicks.map(v => <text key={v} x={g.l - 5} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{fmt(v, 0)}</text>)}
          <path d={fill} clipPath={`url(#${ids}u)`} style={{ fill: 'var(--accent)', fillOpacity: 0.35, stroke: 'none' }} />
          <path d={fill} clipPath={`url(#${ids}d)`} style={{ fill: 'var(--error)', fillOpacity: 0.35, stroke: 'none' }} />
          <line x1={g.l} x2={w - g.r} y1={Y(0)} y2={Y(0)} className={f.sMuted} />
          <line x1={X(0)} x2={X(0)} y1={g.t} y2={Y(y0)} className={f.sMuted} />
          <line x1={X(a)} x2={X(a)} y1={g.t} y2={Y(0)} className={`${f.sMuted} ${f.dash}`} />
          <line x1={X(b)} x2={X(b)} y1={g.t} y2={Y(0)} className={`${f.sMuted} ${f.dash}`} />
          <path d={path} className={f.sText} strokeWidth={2} />
          {rep.inside.map(z => <g key={z}>
            <circle cx={X(z)} cy={Y(0)} r={5} style={{ fill: 'var(--bg)', stroke: 'var(--text)', strokeWidth: 2 }} />
            {Math.abs(z - a) > 0.2 + 1e-9 && Math.abs(z - b) > 0.2 + 1e-9 && <text x={X(z)} y={Y(0) - 9} textAnchor="middle" className={f.tText}>{fmt(z, 0)}</text>}
          </g>)}
          {grip('a', ka, ay)}
          {grip('b', kb, by)}
        </svg>
      </div>
      <DemoStepper label="a" valueText={tenth(ka)} min={curve.kMin / 10} max={curve.kMax / 10} step={0.1} value={a} onChange={v => moveA(Math.round(v * 10))} />
      <DemoStepper label="b" valueText={tenth(kb)} min={curve.kMin / 10} max={curve.kMax / 10} step={0.1} value={b} onChange={v => moveB(Math.round(v * 10))} />
      <div className={f.row} role="group" aria-label="f(x)">
        {CURVES.map((c, i) => <button key={c.key} type="button" className={f.button} aria-pressed={which === i} onClick={() => pick(i)}>{c.label}</button>)}
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>{t.interval}{t.c}<b>{tenth(ka)} ≤ x ≤ {tenth(kb)}</b></span>
        <span className={f.line}>{t.integral} ∫f(x)dx = <b>{fmt(rep.integral, 3)}</b></span>
        <span className={f.line}><span style={{ color: 'var(--accent)' }}>{t.above}</span> {fmt(rep.above, 3)}　<span style={{ color: 'var(--error)' }}>{t.below}</span> {fmt(rep.below, 3)}</span>
        <span className={f.line}>{t.total} ∫|f(x)|dx = <b>{fmt(rep.total, 3)}</b></span>
        <span className={rep.verdict === 'split' ? f.warnLine : f.big}>{t.verdict[rep.verdict]}</span>
        <span className={f.line}>{t.hint}</span>
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'signed': () => <Signed />,
};
