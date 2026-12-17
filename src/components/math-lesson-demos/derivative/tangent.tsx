import { useId, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { CURVES, PRESET_KS, P_X, secantSlope } from './tangent-math';

// derivative/tangent's secant demo (step 1): the secant through P and Q(1 + h, f(1 + h)) on y = x² (or the cubic of the
// next step), and the tangent at P. Scrub the figure sideways, use the slider, or a preset h; from either side the
// secant's slope heads for f′(1).

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const T = {
  ja: {
    title: 'h を 0 に近づけると、割線が接線に重なる',
    aria: (h: string, s: string) => `曲線と、点 P、点 Q を通る割線（実線）と P での接線（点線）の図。h = ${h}。${s}`,
    secant: '割線の傾き', tangent: '接線の傾き', diff: '差', zero: 'h = 0 では P と Q が重なり、割線は引けません。h を 0 に近づけた先が接線です。',
    scrub: '図を横になぞっても h を動かせます。', sep: '、',
  },
  en: {
    title: 'Bring h to 0 and the secant line lies on the tangent line',
    aria: (h: string, s: string) => `A curve with the secant line through P and Q (solid) and the tangent line at P (dotted). h = ${h}. ${s}`,
    secant: 'Slope of the secant line', tangent: 'Slope of the tangent line', diff: 'Difference', zero: 'At h = 0, P and Q coincide and no secant line can be drawn. Where it heads as h approaches 0 is the tangent line.',
    scrub: 'You can also slide sideways across the figure to change h.', sep: ', ',
  },
  zh: {
    title: '让 h 趋近于 0，割线就与切线重合',
    aria: (h: string, s: string) => `曲线、过点 P 和点 Q 的割线（实线）以及 P 处切线（虚线）的图。h = ${h}。${s}`,
    secant: '割线的斜率', tangent: '切线的斜率', diff: '差', zero: 'h = 0 时 P 与 Q 重合，画不出割线。h 趋近于 0 的去处就是切线。',
    scrub: '在图上横向滑动也能改变 h。', sep: '，',
  },
};

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

function Secant() {
  const t = T[useLang()];
  const [which, setWhich] = useState(0);
  const curve = CURVES[which];
  const [k, setK] = useState(curve.k0);
  const clipId = useId();
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = width, h = 240;
  const g = { l: 28, r: 8, t: 8, b: 22 };
  const { x: [x0, x1], y: [y0, y1] } = curve.view;
  const X = (x: number) => g.l + (x - x0) / (x1 - x0) * (w - g.l - g.r);
  const Y = (y: number) => h - g.b - (y - y0) / (y1 - y0) * (h - g.t - g.b);
  const hv = k / 20, qx = P_X + hv, py = curve.f(P_X), qy = curve.f(qx);
  const slope = secantSlope(curve, k);
  const line = (m: number) => `M${X(x0)},${Y(py + m * (x0 - P_X))}L${X(x1)},${Y(py + m * (x1 - P_X))}`;
  let path = '';
  for (let i = 0; i <= 200; i++) {
    const x = x0 + (x1 - x0) * i / 200;
    path += `${i ? 'L' : 'M'}${X(x).toFixed(1)},${clamp(Y(curve.f(x)), -1000, 1000).toFixed(1)}`;
  }
  const hText = fmt(hv), qText = `(${fmt(qx)}, ${fmt(qy, 4)})`;
  const state = slope === null ? t.zero : `${t.secant} ${fmt(slope, 3)}${t.sep}${t.tangent} ${curve.slope}`;

  const drag = useRef<{ x: number; y: number; id: number; on: boolean; k0: number } | null>(null);
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    if (!d.on) {
      const dx = Math.abs(event.clientX - d.x), dy = Math.abs(event.clientY - d.y);
      if (dx < 6 || dx < dy) return;
      d.on = true;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    }
    // Q follows the finger: 1 in x is (w − margins)/(x1 − x0) px.
    const perStep = (w - g.l - g.r) / (x1 - x0) / 20;
    setK(clamp(d.k0 + Math.round((event.clientX - d.x) / perStep), curve.kMin, curve.kMax));
  };
  const stop = () => { drag.current = null; };
  // A press that left the figure and was let go outside never sends pointerup here: drop it once no button is held.
  const onMove = (event: ReactPointerEvent<HTMLDivElement>) => { if (!event.buttons) { stop(); return; } onPointerMove(event); };
  const pick = (i: number) => { setWhich(i); setK(CURVES[i].k0); };

  return (
    <DemoCard title={t.title}>
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`}
        onPointerDown={event => { if (!event.button) drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, on: false, k0: k }; }}
        onPointerMove={onMove} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onPointerLeave={stop}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.aria(hText, state)}>
          <defs><clipPath id={clipId}><rect x={g.l} y={g.t} width={w - g.l - g.r} height={h - g.t - g.b} /></clipPath></defs>
          <line x1={g.l} x2={w - g.r} y1={Y(0)} y2={Y(0)} className={f.sMuted} />
          <line x1={X(0)} x2={X(0)} y1={g.t} y2={h - g.b} className={f.sMuted} />
          <text x={w - g.r - 2} y={Y(0) - 5} textAnchor="end" className={f.tMuted}>x</text>
          <text x={X(0) + 5} y={g.t + 11} className={f.tMuted}>y</text>
          <text x={X(1)} y={Math.min(h - 6, Y(0) + 15)} textAnchor="middle" className={f.tMuted}>1</text>
          <g clipPath={`url(#${clipId})`}>
            <path d={path} className={f.sText} strokeWidth={2} />
            <path d={line(curve.slope)} className={slope === null ? f.sOk : `${f.sOk} ${f.dash}`} strokeWidth={slope === null ? 2.5 : 2} />
            {slope !== null && <path d={line(slope)} className={f.sAccent} strokeWidth={2.5} />}
          </g>
          {slope !== null && <circle cx={X(qx)} cy={Y(qy)} r={6} style={{ fill: 'var(--bg)', stroke: 'var(--accent)', strokeWidth: 2.5 }} />}
          <circle cx={X(P_X)} cy={Y(py)} r={6} className={f.fText} />
          <text x={X(P_X) - 9} y={Y(py) - 9} textAnchor="end" className={f.tText}>P</text>
          {slope !== null && Math.abs(hv) > 0.15 && <text x={X(qx) + 9} y={Y(qy) + (hv > 0 ? 16 : -9)} className={f.tAccent}>Q</text>}
        </svg>
      </div>
      <DemoStepper label="h" valueText={hText} min={curve.kMin / 20} max={curve.kMax / 20} step={0.05} value={hv}
        onChange={x => setK(clamp(Math.round(x * 20), curve.kMin, curve.kMax))} />
      <div className={f.row} role="group" aria-label="f(x)">
        {CURVES.map((c, i) => <button key={c.key} type="button" className={f.button} aria-pressed={which === i} onClick={() => pick(i)}>{c.label}</button>)}
      </div>
      <div className={f.row}>
        {PRESET_KS.map(p => <button key={p} type="button" className={f.button} aria-pressed={k === p} onClick={() => setK(p)}>h = {fmt(p / 20, p % 20 === 0 ? 0 : p % 10 === 0 ? 1 : 2)}</button>)}
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>h = <b>{hText}</b>　P(1, {fmt(py, 0)}){slope !== null && <>　Q{qText}</>}</span>
        {slope === null ? <span className={f.big}>{t.zero}</span> : <>
          <span className={f.big}>{t.secant} = {fmt(slope, 3)}</span>
          <span className={f.line}>{t.tangent} f′(1) = <b>{curve.slope}</b>　{t.diff} {fmt(slope - curve.slope, 3)}</span>
        </>}
        <span className={f.line}>{t.scrub}</span>
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'secant': () => <Secant />,
};
