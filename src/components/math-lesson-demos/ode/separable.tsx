import { useEffect, useId, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f, fmt, useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { EQUATIONS, START_X, blowUp, blowUpText, branch, field, short, snapStart, type EqKey } from './separable-math';

// ode/separable's slope-field demos: the direction field of y′ = f(x, y) (short segments, drawn along the screen's own
// slope so that the solution touches them) and one solution curve from a starting point on x = 0, dragged up and down
// (0.1 steps). slope-field (separable step 1): the coffee's T′ = −0.1(T − 20), and y′ = y²; slope-field:blowup (step 4):
// the same from y′ = y², y(0) = 1/3; slope-field:linear (ode/linear-first step 5): the drip y′ = 2 − 0.5y and
// y′ = −0.5y + 2 sin x, with their particular solutions dotted.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const T = {
  ja: {
    c: '：',
    title: { separable: '始点を動かして、解の曲線をたどる', blowup: '始点を動かすと、解が無限大になる位置が変わる', linear: 'どの始点からでも、同じ特殊解の曲線に近づく' },
    aria: (e: string, v: string) => `${e} の方向場と、始点 ${v} を通る解の曲線`,
    grip: '始点の値', equation: '方程式', initial: '初期値', solution: '解',
    domain: '解が定義される範囲', allX: 'すべての x', constant: (s: string) => `定数解 ${s}`,
    up: (x: string) => `x = ${x} で限りなく大きくなる`, down: (x: string) => `x = ${x} で限りなく小さくなる`, start: '始点',
    homog: (at: string) => `同次の部分の ${at} での値`, particular: '特殊解そのものです（同次の部分は 0）',
    dotted: '点線は特殊解', hint: (x: string) => `始点の丸（${x} = 0 の上）を上下にドラッグして動かせます。`,
  },
  en: {
    c: ': ',
    title: { separable: 'Move the starting point and follow the solution curve', blowup: 'Move the starting point and the place where the solution blows up moves', linear: 'From any starting point, the solution approaches the same particular solution\'s curve' },
    aria: (e: string, v: string) => `The direction field of ${e} and the solution curve through the starting point ${v}`,
    grip: 'Starting value', equation: 'Equation', initial: 'Initial value', solution: 'Solution',
    domain: 'Where the solution is defined', allX: 'every x', constant: (s: string) => `Constant solution ${s}`,
    up: (x: string) => `It grows without bound at x = ${x}`, down: (x: string) => `It falls without bound at x = ${x}`, start: 'Starting value',
    homog: (at: string) => `The homogeneous part at ${at}`, particular: 'This is the particular solution itself (the homogeneous part is 0)',
    dotted: 'The dotted curve is the particular solution.', hint: (x: string) => `Drag the starting circle (on ${x} = 0) up or down to move it.`,
  },
  zh: {
    c: ': ',
    title: { separable: '移动起点，追踪解曲线', blowup: '移动起点，解变成无穷大的位置随之改变', linear: '无论从哪个起点出发，都趋近于同一条特解曲线' },
    aria: (e: string, v: string) => `${e} 的方向场，以及经过起点 ${v} 的解曲线`,
    grip: '起点的值', equation: '方程', initial: '初始值', solution: '解',
    domain: '解有定义的范围', allX: '所有 x', constant: (s: string) => `常数解 ${s}`,
    up: (x: string) => `在 x = ${x} 处无限增大`, down: (x: string) => `在 x = ${x} 处无限减小`, start: '起点',
    homog: (at: string) => `齐次部分在 ${at} 处的值`, particular: '这就是特解本身（齐次部分为 0）',
    dotted: '虚线是特解。', hint: (x: string) => `上下拖动起点圆点（在 ${x} = 0 上）即可移动它。`,
  },
};

type Variant = 'separable' | 'blowup' | 'linear';
const PAIRS: Record<Variant, [EqKey, EqKey]> = { separable: ['cooling', 'square'], blowup: ['cooling', 'square'], linear: ['drip', 'wave'] };
const FIRST: Record<Variant, EqKey> = { separable: 'cooling', blowup: 'square', linear: 'drip' };
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
// A halo in the page's background colour, so a label stays legible where a line crosses it.
const HALO = { paintOrder: 'stroke', stroke: 'var(--bg)', strokeWidth: 4, strokeLinejoin: 'round' } as const;

// The starting value: tenths m, or exactly 1/3 (y′ = y²'s button).
type Start = { m: number } | { third: true };
const startOf = (key: EqKey): Start => (key === 'square' ? { third: true } : { m: Math.round(EQUATIONS[key].y0 * 10) });
const valueOf = (s: Start) => ('third' in s ? 1 / 3 : s.m / 10);
const startText = (s: Start) => ('third' in s ? '1/3' : short(s.m / 10));
// "a + be^(−kx)" with b's sign written out (b = 0 drops the term).
const plusExp = (head: string, b: number, exp: string) => (Math.abs(b) < 1e-9 ? head : `${head} ${b < 0 ? '−' : '+'} ${short(Math.abs(b))}e^(${exp})`);

function SlopeField({ variant }: { variant: Variant }) {
  const t = T[useLang()];
  const [key, setKey] = useState<EqKey>(FIRST[variant]);
  const eq = EQUATIONS[key];
  const [start, setStart] = useState<Start>(() => startOf(FIRST[variant]));
  const ids = useId();
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = width, h = 260;
  const g = { l: 34, r: 22, t: 10, b: 22 }; // room on the right for the axis name past the last tick
  const { x: [x0, x1], y: [y0, y1] } = eq.view;
  const sx = (w - g.l - g.r) / (x1 - x0), sy = (h - g.t - g.b) / (y1 - y0);
  const X = (x: number) => g.l + (x - x0) * sx;
  const Y = (y: number) => h - g.b - (y - y0) * sy;
  const v0 = valueOf(start);
  const [smin, smax] = eq.start;
  const right = branch(eq, v0, 1), left = START_X > x0 ? branch(eq, v0, -1) : [];
  const toPath = (pts: [number, number][]) => pts.map(([x, y], i) => `${i ? 'L' : 'M'}${X(x).toFixed(1)},${clamp(Y(y), -3000, 3000).toFixed(1)}`).join('');
  let particular = '';
  if (eq.particular) for (let i = 0; i <= 200; i++) {
    const x = x0 + (x1 - x0) * i / 200;
    particular += `${i ? 'L' : 'M'}${X(x).toFixed(1)},${Y(eq.particular(x)).toFixed(1)}`;
  }
  const [xn, yn] = eq.names;
  const initText = `${yn}(0) = ${startText(start)}`;

  // The readout's solution, by equation.
  let solution = '', constant: string | null = null, domain: string | null = null;
  let blow: { x: number; up: boolean; text: string; approx: string | null } | null = null;
  let homog: { at: string; value: number } | null = null, isParticular = false;
  if (key === 'cooling') {
    solution = plusExp('T = 20', v0 - 20, '−0.1t');
    if (Math.abs(v0 - 20) < 1e-9) constant = 'T = 20';
  } else if (key === 'square') {
    // Where it blows up, x = 1/y(0), written exactly (3 for 1/3, 10/7 for 0.7), never a rounded decimal as if exact.
    const c = blowUp(v0), at = 'third' in start ? { exact: '3', approx: null } : blowUpText(start.m);
    if (c === null || at === null) { solution = 'y = 0'; constant = 'y = 0'; domain = t.allX; } else {
      const size = at.exact.replace('−', '');
      solution = c > 0 ? `y = 1/(${size} − x)` : `y = −1/(x + ${size})`;
      domain = `x ${c > 0 ? '<' : '>'} ${at.exact}`;
      if (c >= x0 && c <= x1) blow = { x: c, up: c > 0, text: at.exact, approx: at.approx };
    }
  } else if (key === 'drip') {
    solution = plusExp('y = 4', v0 - 4, '−0.5t');
    homog = { at: 't = 16', value: (v0 - 4) * Math.exp(-8) };
    isParticular = Math.abs(v0 - 4) < 1e-9;
  } else {
    solution = plusExp('y = 0.8 sin x − 1.6 cos x', v0 + 1.6, '−0.5x');
    homog = { at: 'x = 12', value: (v0 + 1.6) * Math.exp(-6) };
    isParticular = Math.abs(v0 + 1.6) < 1e-9;
  }

  // The grip follows the finger up and down (snapped to 0.1); the rest of the figure scrolls the page.
  const svgRef = useRef<SVGSVGElement>(null);
  // `off`: how far (in y) the finger landed from the grip's centre, kept while it drags so that the grip does not jump.
  const drag = useRef<{ id: number; off: number } | null>(null);
  const setValue = (v: number) => setStart({ m: snapStart(eq, v) });
  const valueAt = (event: ReactPointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect();
    return y0 + (h - g.b - (event.clientY - rect.top) * (h / (rect.height || h))) / sy;
  };
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!(event.target as Element).closest?.('[data-grip]') || event.button) return;
    event.preventDefault();
    drag.current = { id: event.pointerId, off: valueAt(event) - v0 };
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    setValue(valueAt(event) - d.off);
  };
  const onPointerEnd = () => { drag.current = null; };
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const stop = (event: TouchEvent) => { if ((event.target as Element).closest?.('[data-grip]')) event.preventDefault(); };
    svg.addEventListener('touchstart', stop, { passive: false });
    return () => svg.removeEventListener('touchstart', stop);
  }, []);
  const onKey = (event: ReactKeyboardEvent) => {
    const step = event.key === 'ArrowUp' || event.key === 'ArrowRight' ? 1 : event.key === 'ArrowDown' || event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    setValue('third' in start ? (step > 0 ? 0.4 : 0.3) : start.m / 10 + step * eq.snap);
  };
  const pick = (k: EqKey) => { setKey(k); setStart(startOf(k)); };
  const xTicks = key === 'cooling' ? [0, 10, 20, 30, 40] : key === 'square' ? [-4, -2, 0, 2, 4] : key === 'drip' ? [0, 4, 8, 12, 16] : [0, 3, 6, 9, 12];
  const yTicks = key === 'cooling' ? [0, 20, 40, 60, 80, 100] : key === 'drip' ? [0, 2, 4, 6] : [-4, -2, 0, 2, 4];
  const gx = X(START_X), gy = Y(v0);
  // The blow-up line's label: just "x = …" (the sentence is in the readout), on whichever side of the line it fits, low
  // when the curve goes up (it is then above the axis) and high when it goes down.
  const blowLabel = blow && (() => {
    const text = `x = ${blow.text}`, width = text.length * 7.5 + 4, lx = X(blow.x);
    const right = lx + 4 + width <= w - g.r;
    return { text, x: right ? lx + 4 : Math.max(g.l + width, lx - 4), anchor: right ? 'start' as const : 'end' as const, y: blow.up ? h - g.b - 6 : g.t + 30 };
  })();

  return (
    <DemoCard title={t.title[variant]}>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg ref={svgRef} width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="group" aria-label={t.aria(eq.label, initText)}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd} onLostPointerCapture={onPointerEnd}>
          <defs><clipPath id={ids}><rect x={g.l} y={g.t} width={w - g.l - g.r} height={h - g.t - g.b} /></clipPath></defs>
          {yTicks.map(v => <g key={`y${v}`}>
            <line x1={g.l} x2={w - g.r} y1={Y(v)} y2={Y(v)} className={v === 0 ? f.sMuted : f.sLine} />
            <text x={g.l - 5} y={Y(v) + 4} textAnchor="end" className={f.tMuted}>{fmt(v, 0)}</text>
          </g>)}
          {xTicks.map(v => <text key={`x${v}`} x={X(v)} y={h - 6} textAnchor="middle" className={f.tMuted}>{fmt(v, 0)}</text>)}
          {x0 < 0 && <line x1={X(0)} x2={X(0)} y1={g.t} y2={h - g.b} className={f.sMuted} />}
          <text x={w - 4} y={h - 6} textAnchor="end" className={f.tText}>{xn}</text>
          <text x={g.l + 4} y={g.t + 12} className={f.tText}>{yn}</text>
          {field(eq).map(({ x, y, m }, i) => {
            const len = Math.hypot(sx, sy * m), ux = 9 * sx / len, uy = -9 * sy * m / len;
            return <line key={i} x1={X(x) - ux} y1={Y(y) - uy} x2={X(x) + ux} y2={Y(y) + uy} className={f.sMuted} strokeWidth={1.3} strokeLinecap="round" />;
          })}
          <g clipPath={`url(#${ids})`}>
            {particular && <path d={particular} className={`${f.sOk} ${f.dash}`} strokeWidth={2} />}
            <path d={toPath(right)} className={f.sAccent} strokeWidth={3} />
            {left.length > 1 && <path d={toPath(left)} className={f.sAccent} strokeWidth={3} />}
          </g>
          {blow && blowLabel && <>
            <line x1={X(blow.x)} x2={X(blow.x)} y1={g.t} y2={h - g.b} className={`${f.sError} ${f.dash}`} strokeWidth={1.5} />
            <text x={blowLabel.x} y={blowLabel.y} textAnchor={blowLabel.anchor} className={f.tError} style={HALO}>{blowLabel.text}</text>
          </>}
          <g data-grip="" className={f.grip} tabIndex={0} role="slider" aria-label={t.grip} aria-valuemin={smin} aria-valuemax={smax}
            aria-valuenow={v0} aria-valuetext={initText} onKeyDown={onKey} style={{ outline: 'none', cursor: 'ns-resize' }}>
            <circle cx={gx} cy={gy} r={22} fill="transparent" />
            <circle cx={gx} cy={gy} r={10} style={{ fill: 'var(--bg)', stroke: 'var(--accent)', strokeWidth: 3 }} />
          </g>
        </svg>
      </div>
      <div className={f.row} role="group" aria-label={t.equation}>
        {PAIRS[variant].map(k => <button key={k} type="button" className={f.button} aria-pressed={key === k} onClick={() => pick(k)}>{EQUATIONS[k].label}</button>)}
        {key === 'square' && <button type="button" className={f.button} aria-pressed={'third' in start} onClick={() => setStart({ third: true })}>y(0) = 1/3</button>}
      </div>
      {eq.presets && <div className={f.row} role="group" aria-label={t.start}>
        {eq.presets.map(v => <button key={v} type="button" className={f.button} aria-pressed={'m' in start && start.m === v * 10}
          onClick={() => setStart({ m: v * 10 })}>{yn}(0) = {v}</button>)}
      </div>}
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>{t.equation}{t.c}<b>{eq.label}</b>　{t.initial}{t.c}<b>{initText}</b></span>
        <span className={f.big}>{t.solution}{t.c}{solution}</span>
        {domain && <span className={f.line}>{t.domain}{t.c}<b>{domain}</b></span>}
        {blow && <span className={f.warnLine}>{(blow.up ? t.up : t.down)(blow.approx ? `${blow.text} ≈ ${blow.approx}` : blow.text)}</span>}
        {constant && <span className={f.line}><b>{t.constant(constant)}</b></span>}
        {homog && (isParticular ? <span className={f.line}><b>{t.particular}</b></span>
          : <span className={f.line}>{t.homog(homog.at)}{t.c}<b>{fmt(homog.value, 4)}</b></span>)}
        {eq.particular && <span className={f.line}>{t.dotted}</span>}
        <span className={f.line}>{t.hint(xn)}</span>
      </p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'slope-field': () => <SlopeField variant="separable" />,
  'slope-field:blowup': () => <SlopeField variant="blowup" />,
  'slope-field:linear': () => <SlopeField variant="linear" />,
};
