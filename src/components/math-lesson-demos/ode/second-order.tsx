import { useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { criticalC, damping, roots, solution, type Damping } from './second-order-math';

// ode/second-order's damping demo (step 5): the spring y″ + cy′ + ky = 0 released from y = 1 (top), and the two roots of
// λ² + cλ + k = 0 in the complex plane (bottom). Change the resistance c (slider, or scrub the top graph sideways) and the
// spring constant k; at c = 2√k the two roots meet on the real axis: critical damping.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const T = {
  ja: {
    colon: '：',
    title: '抵抗 c を動かして、揺れが止まる境目を探す',
    graph: (s: string) => `ばねの振動 y(t) のグラフ。${s}`,
    plane: '特性方程式の解を複素数平面に描いた図',
    c: '抵抗 c', k: 'ばね定数 k', critical: '臨界減衰にする',
    eq: '特性方程式', disc: '判別式', roots: '解', state: '状態', at10: 't = 10 での y',
    two: (a: string, b: string) => `2つの実数解 λ = ${a}, ${b}`, double: (a: string) => `重解 λ = ${a}`, pair: (a: string, b: string) => `λ = ${a} ± ${b}i`,
    kinds: { simple: '単振動', under: '減衰振動', critical: '臨界減衰', over: '過減衰' } satisfies Record<Damping, string>,
    doubleMark: '重解', re: '実部', im: '虚部', hint: '上の図を横になぞっても c を変えられます。',
  },
  en: {
    colon: ': ',
    title: 'Move the resistance c and find where the bouncing stops',
    graph: (s: string) => `The spring's motion y(t). ${s}`,
    plane: 'The roots of the characteristic equation in the complex plane',
    c: 'Resistance c', k: 'Spring constant k', critical: 'Make it critical damping',
    eq: 'Characteristic equation', disc: 'Discriminant', roots: 'Roots', state: 'State', at10: 'y at t = 10',
    two: (a: string, b: string) => `two real roots λ = ${a}, ${b}`, double: (a: string) => `repeated root λ = ${a}`, pair: (a: string, b: string) => `λ = ${a} ± ${b}i`,
    kinds: { simple: 'Simple harmonic motion', under: 'Damped oscillation (underdamping)', critical: 'Critical damping', over: 'Overdamping' } satisfies Record<Damping, string>,
    doubleMark: 'repeated root', re: 'Re', im: 'Im', hint: 'You can also slide sideways across the top graph to change c.',
  },
  zh: {
    colon: ': ',
    title: '移动阻力 c，寻找振动停止的分界',
    graph: (s: string) => `弹簧振动 y(t) 的图像。${s}`,
    plane: '在复平面上画出的特征方程的根',
    c: '阻力 c', k: '弹簧常数 k', critical: '设为临界阻尼',
    eq: '特征方程', disc: '判别式', roots: '根', state: '状态', at10: 't = 10 时的 y',
    two: (a: string, b: string) => `两个实数根 λ = ${a}, ${b}`, double: (a: string) => `重根 λ = ${a}`, pair: (a: string, b: string) => `λ = ${a} ± ${b}i`,
    kinds: { simple: '简谐振动', under: '阻尼振动', critical: '临界阻尼', over: '过阻尼' } satisfies Record<Damping, string>,
    doubleMark: '重根', re: '实部', im: '虚部', hint: '在上方的图上横向滑动也能改变 c。',
  },
};

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const cText = (c: number) => (Math.abs(c - Math.round(c * 10) / 10) < 1e-9 ? fmt(c, 1) : fmt(c, 3));

function Damped() {
  const t = T[useLang()];
  const [c, setC] = useState(1);
  const [k, setK] = useState(9);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = width, h1 = 220;
  const g = { l: 34, r: 10, t: 8, b: 20 };
  const X = (tt: number) => g.l + tt / 10 * (w - g.l - g.r);
  const Y = (y: number) => h1 - g.b - (y + 1.2) / 2.4 * (h1 - g.t - g.b);
  // The complex plane, Re −10 … 1 and Im −4.5 … 4.5, with one scale for both (at most 200px high, centred across).
  const ps = Math.min((w - g.l - g.r) / 11, (200 - g.t - g.b) / 9), h2 = Math.round(9 * ps + g.t + g.b);
  const pl = g.l + (w - g.l - g.r - 11 * ps) / 2;
  const PX = (re: number) => pl + (re + 10) * ps;
  const PY = (im: number) => g.t + (4.5 - im) * ps;
  const r = roots(c, k), kind = damping(c, k);
  let path = '';
  for (let i = 0; i <= 400; i++) {
    const tt = 10 * i / 400;
    path += `${i ? 'L' : 'M'}${X(tt).toFixed(1)},${Y(solution(c, k, tt)).toFixed(1)}`;
  }
  const points: [number, number][] = r.kind === 'real' ? [[r.l1!, 0], [r.l2!, 0]] : r.kind === 'double' ? [[r.l!, 0]] : [[r.alpha!, r.beta!], [r.alpha!, -r.beta!]];
  const rootsText = r.kind === 'real' ? t.two(fmt(r.l1!), fmt(r.l2!)) : r.kind === 'double' ? t.double(fmt(r.l!)) : t.pair(fmt(r.alpha!), fmt(r.beta!));
  const cShown = cText(c);
  const equation = `λ² ${c === 0 ? '' : `+ ${cShown}λ `}+ ${k} = 0`;

  const drag = useRef<{ x: number; y: number; id: number; on: boolean; c0: number } | null>(null);
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d || event.pointerId !== d.id) return;
    if (!d.on) {
      const dx = Math.abs(event.clientX - d.x), dy = Math.abs(event.clientY - d.y);
      if (dx < 6 || dx < dy) return;
      d.on = true;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    }
    setC(clamp(Math.round(d.c0 * 10 + (event.clientX - d.x) / 4) / 10, 0, 10));
  };
  const stop = () => { drag.current = null; };
  // A press that left the figure and was let go outside never sends pointerup here: drop it once no button is held.
  const onMove = (event: ReactPointerEvent<HTMLDivElement>) => { if (!event.buttons) { stop(); return; } onPointerMove(event); };

  return (
    <DemoCard title={t.title}>
      <div ref={wrapRef} className={`${f.svgWrap} ${f.scrub}`}
        onPointerDown={event => { if (!event.button) drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, on: false, c0: c }; }}
        onPointerMove={onMove} onPointerUp={stop} onPointerCancel={stop} onLostPointerCapture={stop} onPointerLeave={stop}>
        <svg width={w} height={h1} viewBox={`0 0 ${w} ${h1}`} role="img" aria-label={t.graph(t.kinds[kind])}>
          {[-1, 0, 1].map(v => <g key={v}>
            <line x1={g.l} x2={w - g.r} y1={Y(v)} y2={Y(v)} className={v === 0 ? f.sMuted : f.sLine} />
            <text x={g.l - 5} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{fmt(v, 0)}</text>
          </g>)}
          {[0, 2, 4, 6, 8, 10].map(v => <text key={v} x={X(v)} y={h1 - 5} textAnchor="middle" className={f.tMuted}>{v}</text>)}
          <text x={w - g.r} y={Y(0) - 5} textAnchor="end" className={f.tMuted}>t</text>
          <text x={g.l + 4} y={g.t + 12} className={f.tMuted}>y</text>
          <path d={path} className={f.sAccent} strokeWidth={3} />
        </svg>
      </div>
      <div className={f.svgWrap}>
        <svg width={w} height={h2} viewBox={`0 0 ${w} ${h2}`} role="img" aria-label={`${t.plane}${t.colon}${rootsText}`}>
          <line x1={PX(-10)} x2={PX(1)} y1={PY(0)} y2={PY(0)} className={f.sMuted} />
          <line x1={PX(0)} x2={PX(0)} y1={PY(4.5)} y2={PY(-4.5)} className={f.sMuted} />
          {[-10, -8, -6, -4, -2, 0].map(v => <text key={v} x={PX(v)} y={h2 - 5} textAnchor="middle" className={f.tMuted}>{fmt(v, 0)}</text>)}
          {[-4, -2, 2, 4].map(v => <text key={v} x={PX(0) + 4} y={PY(v) + 4} className={f.tMuted}>{fmt(v, 0)}i</text>)}
          <text x={PX(-10)} y={PY(0) - 5} className={f.tMuted}>{t.re}</text>
          <text x={PX(0) - 4} y={g.t + 10} textAnchor="end" className={f.tMuted}>{t.im}</text>
          {points.map(([re, im], i) => <circle key={i} cx={PX(re)} cy={PY(im)} r={5} className={f.fAccent} />)}
          {r.kind === 'double' && <>
            <circle cx={PX(r.l!)} cy={PY(0)} r={9} className={f.sAccent} strokeWidth={2} />
            <text x={PX(r.l!)} y={PY(0) - 14} textAnchor="middle" className={f.tAccent}>{t.doubleMark}</text>
          </>}
        </svg>
      </div>
      <DemoStepper label={t.c} valueText={cShown} min={0} max={10} step={0.1} value={c} onChange={v => setC(clamp(v, 0, 10))} />
      <DemoStepper label={t.k} valueText={String(k)} min={1} max={16} step={1} value={k} onChange={v => setK(clamp(Math.round(v), 1, 16))} />
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={kind === 'critical'} onClick={() => setC(criticalC(k))}>{t.critical} (c = 2√{k}{Number.isInteger(Math.sqrt(k)) ? ` = ${2 * Math.sqrt(k)}` : ''})</button>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>{t.eq}{t.colon}<b>{equation}</b>　{t.disc} D = c² − 4k = <b>{fmt(r.D)}</b></span>
        <span className={f.line}>{t.roots}{t.colon}<b>{rootsText}</b></span>
        <span className={f.big}>{t.state}{t.colon}{t.kinds[kind]}</span>
        <span className={f.line}>{t.at10}{t.colon}<b>{fmt(solution(c, k, 10), 4)}</b></span>
        <span className={f.line}>{t.hint}</span>
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'damping': () => <Damped />,
};
