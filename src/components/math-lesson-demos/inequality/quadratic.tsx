import { useId, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles, figureStyles as f, useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { disc, exact, num, roots, solve, type Op, type Solution } from './quadratic-math';

// inequality/quadratic's demos: the parabola y = x² − 4x + k moved up and down by k (the slider, or a sideways scrub on the
// graph). shift (inequality/quadratic step 4) shades the solution of x² − 4x + k (op) 0 on the x-axis; shift:discriminant
// (quadratic/discriminant step 2) shows only the common points and D, k read as H ÷ 5 for the ball at the start.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
const BADGE = { ja: '動かして体感', en: 'Try it', zh: '动手试试' };
function Card({ lang, title, children }: { lang: Lang; title: string; children: ReactNode }) {
  return <section className={demoStyles.card} aria-label={title}>
    <div className={demoStyles.head}><span className={demoStyles.badge}>{BADGE[lang]}</span><h3>{title}</h3></div>
    {children}
  </section>;
}
function Stepper({ lang, label, valueText, value, min, max, step, onChange }: { lang: Lang; label: string; valueText: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void }) {
  const id = useId();
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v / step) * step)));
  const down = { ja: `${label}を ${step} 減らす`, en: `Decrease ${label} by ${step}`, zh: `${label}减 ${step}` }[lang];
  const up = { ja: `${label}を ${step} 増やす`, en: `Increase ${label} by ${step}`, zh: `${label}加 ${step}` }[lang];
  return <div className={f.stepper}>
    <label htmlFor={id}>{label} <output htmlFor={id}>{valueText}</output></label>
    <button type="button" className={f.button} aria-label={down} disabled={value <= min} onClick={() => set(value - step)}>−</button>
    <input id={id} type="range" min={min} max={max} step={step} value={value} onChange={e => set(Number(e.target.value))} />
    <button type="button" className={f.button} aria-label={up} disabled={value >= max} onClick={() => set(value + step)}>＋</button>
  </div>;
}

type Variant = 'shift' | 'discriminant';
const T = {
  title: {
    shift: { ja: '定数項 k を動かして、x² − 4x + k の符号を見る', en: 'Move the constant k and watch the sign of x² − 4x + k', zh: '改变常数项 k，看 x² − 4x + k 的符号' },
    discriminant: { ja: '放物線と x 軸の共有点と、判別式 D', en: 'Where the parabola meets the x-axis, and the discriminant D', zh: '抛物线与 x 轴的公共点，以及判别式 D' },
  },
  two: { ja: 'x 軸と2点で交わる', en: 'Crosses the x-axis at two points', zh: '与 x 轴交于两点' },
  touch: { ja: 'x 軸に接する', en: 'Touches the x-axis', zh: '与 x 轴相切' },
  none: { ja: 'x 軸と交わらない', en: 'Does not meet the x-axis', zh: '与 x 轴没有交点' },
  twoD: { ja: 'x 軸と2点で交わる（異なる2つの実数解）', en: 'Crosses the x-axis at two points (two different real solutions)', zh: '与 x 轴交于两点（两个不同的实数根）' },
  touchD: { ja: 'x 軸に接する（重解 x = 2）', en: 'Touches the x-axis (a double root x = 2)', zh: '与 x 轴相切（重根 x = 2）' },
  noneD: { ja: 'x 軸と共有点がない（実数解はない）', en: 'No common point with the x-axis (no real solution)', zh: '与 x 轴没有公共点（没有实数根）' },
  noReal: { ja: '実数解はない', en: 'No real solution', zh: '没有实数根' },
  double: { ja: 'x = 2（重解）', en: 'x = 2 (a double root)', zh: 'x = 2（重根）' },
  eq0: { ja: '= 0 の解', en: 'Solutions of = 0', zh: '= 0 的解' },
  sol: { ja: '解', en: 'Solution', zh: '解集' },
  all: { ja: 'すべての実数', en: 'all real numbers', zh: '全体实数' },
  allBut2: { ja: 'x ≠ 2 のすべての実数', en: 'all real numbers with x ≠ 2', zh: 'x ≠ 2 的全体实数' },
  noSol: { ja: '解はない', en: 'no solution', zh: '无解' },
  or: { ja: 'または', en: 'or', zh: '或' },
  presetTwo: { ja: '2点で交わる', en: 'Two points', zh: '交于两点' },
  presetTouch: { ja: '接する', en: 'Touches', zh: '相切' },
  presetNone: { ja: '交わらない', en: 'No points', zh: '没有交点' },
  scrub: { ja: 'グラフを横になぞっても k を変えられます。', en: 'You can also change k by scrubbing sideways on the graph.', zh: '在图上左右滑动也能改变 k。' },
  ball: (lang: Lang, k: number) => ({
    ja: `k = H ÷ 5 と見ると、冒頭のボールが高さ H m に届く時刻 t（t は 0〜4）。いまは H = ${num(5 * k)} m。`,
    en: `Read k as H ÷ 5, and these are the times t (0 to 4) when the ball from the start reaches a height of H m. Now H = ${num(5 * k)} m.`,
    zh: `把 k 看成 H ÷ 5，就是开头的球达到高度 H m 的时刻 t（t 在 0～4）。现在 H = ${num(5 * k)} m。`,
  })[lang],
};

const OPS: { op: Op; text: string }[] = [{ op: '>', text: '> 0' }, { op: '>=', text: '≥ 0' }, { op: '<', text: '< 0' }, { op: '<=', text: '≤ 0' }];
const OP_SIGN: Record<Op, string> = { '>': '>', '>=': '≥', '<': '<', '<=': '≤' };

function solutionText(lang: Lang, s: Solution) {
  if (s.kind === 'all') return T.all[lang];
  if (s.kind === 'allBut2') return T.allBut2[lang];
  if (s.kind === 'none') return T.noSol[lang];
  if (s.kind === 'only2') return 'x = 2';
  const lt = s.closed ? '≤' : '<', gt = s.closed ? '≥' : '>';
  return s.kind === 'between' ? `${s.lo} ${lt} x ${lt} ${s.hi}` : `x ${lt} ${s.lo} ${T.or[lang]} x ${gt} ${s.hi}`;
}
const poly = (k: number) => `x² − 4x${k > 0 ? ` + ${num(k)}` : k < 0 ? ` − ${num(-k)}` : ''}`;

const XMIN = -1.5, XMAX = 5.5, YMIN = -7, YMAX = 9;

function Parabola({ variant }: { variant: Variant }) {
  const lang = useLang();
  const isShift = variant === 'shift';
  const kMin = isShift ? -2 : 0;
  const [k, setK] = useState(isShift ? 3 : 1);
  const [op, setOp] = useState<Op>('<');
  const [wrapRef, width] = useElementWidth<HTMLDivElement>(340);
  const w = Math.max(300, width), h = 300, padL = 26, padB = 10, padT = 8;
  const X = (x: number) => padL + ((x - XMIN) / (XMAX - XMIN)) * (w - padL - 8);
  const Y = (y: number) => padT + ((YMAX - y) / (YMAX - YMIN)) * (h - padT - padB);
  const D = disc(k), r = roots(k), e = exact(k), s = solve(k, op);
  const clipId = useId().replace(/:/g, '');

  let curve = '';
  for (let i = 0; i <= 140; i++) { const x = XMIN + (i / 140) * (XMAX - XMIN); curve += `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(x * x - 4 * x + k).toFixed(1)}`; }

  // A sideways scrub: 24px a step of 0.5 (a tap changes nothing).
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
    setK(Math.min(7, Math.max(kMin, d.k0 + Math.round((event.clientX - d.x) / 24) * 0.5)));
  };
  const stop = () => { drag.current = null; };

  // The shaded solution on the x-axis.
  const y0 = Y(0), thick = { stroke: 'var(--accent)', strokeWidth: 7, strokeLinecap: 'butt' as const, opacity: 0.85 };
  const dot = (x: number, filled: boolean) => <circle key={`d${x}`} cx={X(x)} cy={y0} r={6} style={{ fill: filled ? 'var(--text)' : 'var(--bg)', stroke: 'var(--text)', strokeWidth: 2 }} />;
  let shade: ReactNode = null;
  if (isShift) {
    if (s.kind === 'all') shade = <line x1={X(XMIN)} x2={X(XMAX)} y1={y0} y2={y0} style={thick} />;
    else if (s.kind === 'allBut2') shade = <><line x1={X(XMIN)} x2={X(XMAX)} y1={y0} y2={y0} style={thick} />{dot(2, false)}</>;
    else if (s.kind === 'only2') shade = dot(2, true);
    else if (s.kind !== 'none' && r) shade = s.kind === 'between'
      ? <><line x1={X(r.lo)} x2={X(r.hi)} y1={y0} y2={y0} style={thick} />{dot(r.lo, s.closed)}{dot(r.hi, s.closed)}</>
      : <><line x1={X(XMIN)} x2={X(r.lo)} y1={y0} y2={y0} style={thick} /><line x1={X(r.hi)} x2={X(XMAX)} y1={y0} y2={y0} style={thick} />{dot(r.lo, s.closed)}{dot(r.hi, s.closed)}</>;
  }
  const crossings = r ? (r.double ? [r.lo] : [r.lo, r.hi]) : [];
  const near = r && !r.double && r.hi - r.lo < 1.5;

  const shape = D > 0 ? (isShift ? T.two : T.twoD) : D === 0 ? (isShift ? T.touch : T.touchD) : (isShift ? T.none : T.noneD);
  const dSign = D > 0 ? '> 0' : D === 0 ? '= 0' : '< 0';
  const rootsText = !r ? T.noReal[lang] : r.double ? T.double[lang]
    : r.whole ? `x = ${e![0]}, ${e![1]}` : `x = ${e![0]} ≈ ${num(r.lo)}, ${e![1]} ≈ ${num(r.hi)}`;
  const presets = (isShift ? [[3, T.presetTwo], [4, T.presetTouch], [6, T.presetNone]] : [[3, T.presetTwo], [4, T.presetTouch], [5, T.presetNone]]) as [number, Record<Lang, string>][];
  const colon = lang === 'en' ? ': ' : '：';

  return (
    <Card lang={lang} title={T.title[variant][lang]}>
      <div className={f.readout} aria-live="polite">
        <span className={f.big}>y = {poly(k)}</span>
        <span className={f.line}><b>D = 16 − 4k = {num(D)} {dSign}</b>{colon}{shape[lang]}</span>
        <span className={f.line}>{isShift ? `${T.eq0[lang]}${colon}` : ''}{rootsText}</span>
        {isShift && <span className={f.line} style={{ color: 'var(--accent)', fontWeight: 700 }}>{poly(k)} {OP_SIGN[op]} 0 {T.sol[lang]}{colon}{solutionText(lang, s)}</span>}
      </div>
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`}
        onPointerDown={event => { if (!event.button) drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, on: false, k0: k }; }}
        onPointerMove={onPointerMove} onPointerUp={stop} onPointerCancel={stop}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`y = ${poly(k)}. ${shape[lang]}. ${rootsText}`}>
          <defs><clipPath id={clipId}><rect x={padL} y={padT} width={w - padL - 8} height={h - padT - padB} /></clipPath></defs>
          {Array.from({ length: 7 }, (_, i) => i - 1).map(x => <line key={`x${x}`} x1={X(x)} x2={X(x)} y1={Y(YMAX)} y2={Y(YMIN)} className={f.sLine} strokeWidth={0.6} />)}
          {Array.from({ length: 17 }, (_, i) => i - 7).map(y => <line key={`y${y}`} x1={X(XMIN)} x2={X(XMAX)} y1={Y(y)} y2={Y(y)} className={f.sLine} strokeWidth={0.6} />)}
          <line x1={X(XMIN)} x2={X(XMAX)} y1={y0} y2={y0} className={f.sText} strokeWidth={1.5} />
          <line x1={X(0)} x2={X(0)} y1={Y(YMAX)} y2={Y(YMIN)} className={f.sText} strokeWidth={1.5} />
          {[-6, -3, 3, 6, 9].map(y => <text key={y} x={X(0) - 4} y={Y(y) + 4} textAnchor="end" className={f.tMuted}>{num(y)}</text>)}
          <text x={X(XMAX) - 2} y={y0 - 6} textAnchor="end" className={f.tMuted}>x</text>
          <text x={X(0) + 5} y={Y(YMAX) + 12} className={f.tMuted}>y</text>
          <path d={curve} className={f.sAccent} strokeWidth={2.5} clipPath={`url(#${clipId})`} />
          {shade}
          {crossings.map((x, i) => <g key={i}>
            <line x1={X(x)} x2={X(x)} y1={y0 - 6} y2={y0 + 6} className={f.sError} strokeWidth={2.5} />
            <text x={X(x) - (near && i === 0 ? 16 : 0)} y={y0 + 22} textAnchor="middle" className={f.tText}>{num(x)}</text>
          </g>)}
          <text x={X(2)} y={k < 4 ? Y(k - 4) + 18 : Y(k - 4) - 8} textAnchor="middle" className={f.tMuted} clipPath={`url(#${clipId})`}>({'2'}, {num(k - 4)})</text>
        </svg>
      </div>
      <Stepper lang={lang} label="k" valueText={num(k)} value={k} min={kMin} max={7} step={0.5} onChange={setK} />
      {isShift && <div className={f.row} role="group" aria-label={T.sol[lang]}>
        {OPS.map(o => <button key={o.op} type="button" className={f.button} aria-pressed={op === o.op} onClick={() => setOp(o.op)}>{o.text}</button>)}
      </div>}
      <div className={f.row}>
        {presets.map(([pk, name]) => <button key={pk} type="button" className={f.button} aria-pressed={k === pk} onClick={() => setK(pk)}>{name[lang]} k = {pk}</button>)}
      </div>
      {!isShift && <p className={f.readout}>{T.ball(lang, k)}</p>}
      <p className={f.readout}>{T.scrub[lang]}</p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'shift': () => <Parabola variant="shift" />,
  'shift:discriminant': () => <Parabola variant="discriminant" />,
};
