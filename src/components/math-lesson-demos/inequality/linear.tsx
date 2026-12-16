import { useEffect, useId, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles, figureStyles as f, useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { A_RANGE, C_RANGE, num, sign, snap } from './linear-math';

// inequality/linear's demo. flip (step 3): points P (a) and Q (b) on the upper number line, dragged in halves within
// −5..5, and their images P′ (c·a) and Q′ (c·b) on the lower one; multiplying by a negative c swaps their order.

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

const T = {
  title: { ja: '両辺に同じ数 c をかけると、大小はどうなる？', en: 'Multiply both sides by the same c: what happens to the order?', zh: '两边乘同一个数 c，大小会怎样？' },
  c: { ja: 'かける数 c', en: 'Multiplier c', zh: '乘数 c' },
  flip: { ja: '負の数をかけたので向きが逆になりました', en: 'Multiplying by a negative number flipped the direction', zh: '乘了负数，方向反过来了' },
  zero: { ja: '0 = 0：0 をかけると大小の区別が消えます（0 をかけて不等式を変形することはできません）', en: '0 = 0: multiplying by 0 erases the difference (you cannot transform an inequality by multiplying by 0)', zh: '0 = 0：乘 0 后大小的区别消失了（不能用乘 0 来变形不等式）' },
  same: { ja: '正の数をかけても、向きはそのままです', en: 'Multiplying by a positive number keeps the direction', zh: '乘正数，方向不变' },
  neg1: { ja: '−1 をかける', en: 'Multiply by −1', zh: '乘 −1' },
  half: { ja: '正の数を変える', en: 'Another positive number', zh: '换一个正数' },
  times0: { ja: '0 をかける', en: 'Multiply by 0', zh: '乘 0' },
  drag: { ja: '上の数直線の P と Q は、ドラッグでも動かせます。', en: 'You can also drag P and Q on the upper line.', zh: '上面数轴上的 P 和 Q 也可以拖动。' },
};

const Q_FILL = { fill: 'var(--success)' };

function Flip() {
  const lang = useLang();
  const [a, setA] = useState(1);
  const [b, setB] = useState(4);
  const [c, setC] = useState(2);
  const [last, setLast] = useState<'P' | 'Q'>('Q');
  const [wrapRef, width] = useElementWidth<HTMLDivElement>(340);
  const w = Math.max(300, width), h = 196, pad = 16;
  const X = (v: number) => pad + ((v + 10) / 20) * (w - 2 * pad);
  const y1 = 62, y2 = 150;
  const ca = c * a, cb = c * b;
  const s1 = sign(a, b), s2 = sign(ca, cb);

  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<{ which: 'P' | 'Q'; id: number } | null>(null);
  const value = (event: ReactPointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (w / rect.width);
    return snap(((x - pad) / (w - 2 * pad)) * 20 - 10);
  };
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    const grip = (event.target as Element).closest?.('[data-grip]');
    if (event.button || !grip) return;
    event.preventDefault();
    const which = grip.getAttribute('data-grip') as 'P' | 'Q';
    drag.current = { which, id: event.pointerId };
    setLast(which);
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const d = drag.current;
    if (!d || d.id !== event.pointerId) return;
    (d.which === 'P' ? setA : setB)(value(event));
  };
  const onPointerEnd = () => { drag.current = null; };
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const stop = (event: TouchEvent) => { if ((event.target as Element).closest?.('[data-grip]')) event.preventDefault(); };
    svg.addEventListener('touchstart', stop, { passive: false });
    return () => svg.removeEventListener('touchstart', stop);
  }, []);
  const key = (which: 'P' | 'Q') => (event: KeyboardEvent) => {
    const d = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 0.5 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -0.5 : 0;
    if (!d) return;
    event.preventDefault();
    setLast(which);
    (which === 'P' ? setA : setB)(v => snap(v + d));
  };

  // Labels: one raised 18px when the points are less than 1 apart, one "P, Q" when they coincide.
  const labels = (u: number, v: number, y: number, up: boolean, names: [string, string]) => {
    const dy = up ? -16 : 24;
    if (u === v) return <text x={X(u)} y={y + dy} textAnchor="middle" className={f.tText}>{names.join(', ')}</text>;
    const close = Math.abs(u - v) < 1;
    return <>
      <text x={X(u)} y={y + dy - (close && last === 'P' ? (up ? 18 : -18) : 0)} textAnchor="middle" className={f.tAccent}>{names[0]}</text>
      <text x={X(v)} y={y + dy - (close && last === 'Q' ? (up ? 18 : -18) : 0)} textAnchor="middle" className={f.tOk}>{names[1]}</text>
    </>;
  };
  const point = (which: 'P' | 'Q', v: number) => <g key={which}>
    <circle cx={X(v)} cy={y1} r={8} className={which === 'P' ? f.fAccent : undefined} style={which === 'Q' ? Q_FILL : undefined} />
    <circle cx={X(v)} cy={y1} r={16} fill="transparent" data-grip={which} className={f.grip} style={{ cursor: 'ew-resize' }}
      tabIndex={0} role="slider" aria-label={which === 'P' ? 'P (a)' : 'Q (b)'} aria-valuemin={-A_RANGE} aria-valuemax={A_RANGE} aria-valuenow={v} onKeyDown={key(which)} />
  </g>;
  const order = last === 'P' ? (['Q', 'P'] as const) : (['P', 'Q'] as const);
  const signColor = c < 0 ? 'var(--error)' : 'var(--accent)';
  const nl = (y: number) => <>
    <line x1={pad} x2={w - pad} y1={y} y2={y} className={f.sText} strokeWidth={1.5} />
    {Array.from({ length: 21 }, (_, i) => i - 10).map(v => <line key={v} x1={X(v)} x2={X(v)} y1={y - (v % 5 ? 3 : 6)} y2={y + (v % 5 ? 3 : 6)} className={v % 5 ? f.sLine : f.sMuted} />)}
    {[-10, -5, 0, 5, 10].map(v => <text key={v} x={X(v)} y={y + 20} textAnchor="middle" className={f.tMuted}>{num(v)}</text>)}
  </>;

  const pm = (label: string, v: number, set: (x: number) => void, which: 'P' | 'Q') => (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '.3rem' }}>
      <button type="button" className={f.button} aria-label={`${label} −0.5`} disabled={v <= -A_RANGE} onClick={() => { setLast(which); set(snap(v - 0.5)); }}>−</button>
      <b style={{ minWidth: '3.2em', textAlign: 'center' }}>{label} = {num(v)}</b>
      <button type="button" className={f.button} aria-label={`${label} +0.5`} disabled={v >= A_RANGE} onClick={() => { setLast(which); set(snap(v + 0.5)); }}>＋</button>
    </span>
  );

  return (
    <Card lang={lang} title={T.title[lang]}>
      <div className={f.readout} aria-live="polite">
        <span className={f.big}>{num(a)} <span style={{ color: 'var(--accent)' }}>{s1}</span> {num(b)}</span>
        <span className={f.big}>{num(c)}×{num(a)} = {num(ca)} <span style={{ color: s2 === '=' ? undefined : signColor }}>{s2}</span> {num(cb)} = {num(c)}×{num(b)}</span>
        {c === 0 ? <span className={f.line}>{T.zero[lang]}</span>
          : a !== b && (c < 0 ? <span className={f.warnLine}>{T.flip[lang]}</span> : <span className={f.line}>{T.same[lang]}</span>)}
      </div>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg ref={svgRef} width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={`${num(a)} ${s1} ${num(b)}; ${num(ca)} ${s2} ${num(cb)}`}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
          {nl(y1)}
          {nl(y2)}
          <line x1={X(a)} x2={X(ca)} y1={y1} y2={y2} className={`${f.sAccent} ${f.dash}`} strokeWidth={1} />
          <line x1={X(b)} x2={X(cb)} y1={y1} y2={y2} className={`${f.sOk} ${f.dash}`} strokeWidth={1} />
          {labels(a, b, y1, true, ['P', 'Q'])}
          {labels(ca, cb, y2, false, ['P′', 'Q′'])}
          <circle cx={X(ca)} cy={y2} r={7} className={f.fAccent} />
          <circle cx={X(cb)} cy={y2} r={7} style={Q_FILL} fillOpacity={ca === cb ? 0.6 : 1} />
          {order.map(which => point(which, which === 'P' ? a : b))}
        </svg>
      </div>
      <div className={f.row} style={{ columnGap: '1rem' }}>
        {pm('a', a, setA, 'P')}
        {pm('b', b, setB, 'Q')}
      </div>
      <Stepper lang={lang} label={T.c[lang]} valueText={num(c)} value={c} min={-C_RANGE} max={C_RANGE} step={0.5} onChange={setC} />
      <div className={f.row}>
        {([['neg1', -1], ['half', 0.5], ['times0', 0]] as const).map(([k, v]) => (
          <button key={k} type="button" className={f.button} aria-pressed={c === v} onClick={() => setC(v)}>{T[k][lang]}</button>
        ))}
      </div>
      <p className={f.readout}>{T.drag[lang]}</p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'flip': () => <Flip />,
};
