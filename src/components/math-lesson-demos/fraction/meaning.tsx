import { useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import MathText from '../../math-text';
import type { LessonDemos } from '../index';
import { mixedOf, nearestNumerator } from './meaning-math';

// fraction/meaning's number-line demos. number-line (meaning, step 2): 0 to 2 cut every 1/d, the point n spaces from 0
// labelled n/d. number-line:mixed (mixed, step 1): 0 to 3, the improper fraction above the point and the mixed number
// below it. d and n with −/＋; scrub the figure sideways (or drag the point) to move n.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
// − and ＋ that stop at the bounds (so a button is disabled there, which DemoStepper's are not).
function Pm({ label, text, canDec, canInc, onDec, onInc }: { label: string; text: string; canDec: boolean; canInc: boolean; onDec: () => void; onInc: () => void }) {
  const lang = useLang();
  const less = { ja: `${label}を 1 減らす`, en: `Decrease ${label} by 1`, zh: `将${label}减少 1` }[lang];
  const more = { ja: `${label}を 1 増やす`, en: `Increase ${label} by 1`, zh: `将${label}增加 1` }[lang];
  return <div className={f.row} style={{ alignItems: 'center', flexWrap: 'nowrap' }}>
    <span style={{ flex: 1, fontSize: '.92rem' }}>{label} <b style={{ fontVariantNumeric: 'tabular-nums' }}>{text}</b></span>
    <button type="button" className={f.button} aria-label={less} disabled={!canDec} onClick={onDec}>−</button>
    <button type="button" className={f.button} aria-label={more} disabled={!canInc} onClick={onInc}>+</button>
  </div>;
}
// A fraction drawn upright in the SVG, centred on x, its bar at y.
function SvgFrac({ x, y, n, d, cls, bar, size = 14 }: { x: number; y: number; n: number; d: number; cls: string; bar: string; size?: number }) {
  const w = Math.max(String(n).length, String(d).length) * size * 0.62 + 4;
  return <g>
    <text x={x} y={y - 3} textAnchor="middle" className={cls} style={{ fontSize: size }}>{n}</text>
    <line x1={x - w / 2} x2={x + w / 2} y1={y} y2={y} className={bar} strokeWidth={1.3} />
    <text x={x} y={y + size} textAnchor="middle" className={cls} style={{ fontSize: size }}>{d}</text>
  </g>;
}

const T = {
  title: { ja: '数直線の上の分数', en: 'Fractions on a number line', zh: '数轴上的分数' },
  titleMixed: { ja: '仮分数と帯分数は、同じ位置', en: 'An improper fraction and its mixed number are at the same point', zh: '假分数和带分数在同一个位置' },
  den: { ja: '分母', en: 'Denominator', zh: '分母' },
  num: { ja: '分子', en: 'Numerator', zh: '分子' },
  point: { ja: '点', en: 'Point', zh: '点' },
};
const fr = (n: number, d: number) => `$\\frac{${n}}{${d}}$`;

function readLine(n: number, d: number, lang: Lang): string {
  if (n === 0) return { ja: '0 こ分なので 0', en: '0 of them, so 0', zh: '0 个，所以是 0' }[lang];
  const base = { ja: `1 を ${d} 等分した1つ分（${fr(1, d)}）の ${n} こ分`, en: `${n} of ${fr(1, d)} (one of ${d} equal parts of 1)`, zh: `把 1 平均分成 ${d} 份的一份（${fr(1, d)}）的 ${n} 个` }[lang];
  const colon = lang === 'ja' ? '：' : ': ';
  if (n === d) return `${base}${colon}${fr(d, d)} = 1`;
  if (n === 2 * d) return `${base}${colon}${fr(n, d)} = 2`;
  return base;
}

function mixedLine(n: number, d: number, lang: Lang): string {
  const { q, r } = mixedOf(n, d);
  if (n < d) return { ja: `真分数（1 より小さい）：${fr(1, d)} が ${n} こ分`, en: `A proper fraction (less than 1): ${n} of ${fr(1, d)}`, zh: `真分数（比 1 小）: ${n} 个 ${fr(1, d)}` }[lang];
  if (n === d) return `${fr(d, d)} = 1`;
  if (r === 0) return `${fr(n, d)} = ${q}`;
  return { ja: `${n} ÷ ${d} = ${q} あまり ${r} なので、${fr(n, d)} = $${q}\\frac{${r}}{${d}}$`, en: `${n} ÷ ${d} = ${q} R ${r}, so ${fr(n, d)} = $${q}\\frac{${r}}{${d}}$`, zh: `${n} ÷ ${d} = ${q} 余 ${r}，所以 ${fr(n, d)} = $${q}\\frac{${r}}{${d}}$` }[lang];
}

function FractionLine({ mixed = false }: { mixed?: boolean }) {
  const lang = useLang();
  const top = mixed ? 3 : 2, dMax = mixed ? 6 : 10, nMin = mixed ? 1 : 0;
  const [d, setD] = useState(mixed ? 3 : 4);
  const [n, setN] = useState(mixed ? 5 : 3);
  const nMax = top * d;
  const W = 360, L = 20, R = 20, Y = mixed ? 58 : 62, H = mixed ? 128 : 96;
  const X = (v: number) => L + v / top * (W - L - R);
  const setDen = (d2: number) => { setN(nearestNumerator(n, d, d2, nMin, top * d2)); setD(d2); };
  const t = (k: keyof typeof T) => T[k][lang];

  // Scrub sideways (or drag the point): n follows the finger to the nearest mark once it has moved 6px sideways.
  const drag = useRef<{ x: number; y: number; id: number; on: boolean } | null>(null);
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    const g = drag.current;
    if (!g || event.pointerId !== g.id) return;
    if (!g.on) {
      const dx = Math.abs(event.clientX - g.x), dy = Math.abs(event.clientY - g.y);
      if (dx < 6 || dx < dy) return;
      g.on = true;
      try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
    }
    const rect = event.currentTarget.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (W / (rect.width || W));
    setN(Math.min(nMax, Math.max(nMin, Math.round((x - L) / (W - L - R) * nMax))));
  };
  const onKey = (event: KeyboardEvent) => {
    const step = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
    if (!step) return;
    event.preventDefault();
    setN(Math.min(nMax, Math.max(nMin, n + step)));
  };

  const { q, r } = mixedOf(n, d);
  const px = X(n / d), whole = n % d === 0;
  const aria = mixed ? `${n}/${d}${r && n > d ? ` = ${q} ${r}/${d}` : ''}` : n === 0 ? '0' : `${n}/${d}`;
  const presets = mixed ? [[9, 4], [13, 6]] : [[7, 10], [11, 8]];
  return (
    <DemoCard title={mixed ? t('titleMixed') : t('title')}>
      <div className={`${f.svgWrap} ${f.scrub}`}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 520 }} role="group" aria-label={aria}
          onPointerDown={event => { drag.current = { x: event.clientX, y: event.clientY, id: event.pointerId, on: false }; }}
          onPointerMove={onPointerMove} onPointerUp={() => { drag.current = null; }} onPointerCancel={() => { drag.current = null; }} onLostPointerCapture={() => { drag.current = null; }}
          onPointerLeave={() => { if (!drag.current?.on) drag.current = null; }}>
          <line x1={L} x2={W - R} y1={Y} y2={Y} className={f.sText} strokeWidth={1.5} />
          {n > 0 && <line x1={X(0)} x2={px} y1={Y} y2={Y} className={f.sAccent} strokeWidth={6} strokeLinecap="round" />}
          {Array.from({ length: nMax + 1 }, (_, i) => {
            const isWhole = i % d === 0;
            return <line key={i} x1={X(i / d)} x2={X(i / d)} y1={Y - (isWhole ? 9 : 5)} y2={Y + (isWhole ? 9 : 5)} className={isWhole ? f.sText : f.sMuted} strokeWidth={isWhole ? 2 : 1} />;
          })}
          {Array.from({ length: top + 1 }, (_, k) => <text key={k} x={X(k)} y={Y + 26} textAnchor="middle" className={mixed && whole && n / d === k ? f.tAccent : f.tText}
            style={{ fontWeight: mixed && whole && n / d === k ? 700 : undefined, fontSize: 14 }}>{k}</text>)}
          <circle cx={px} cy={Y} r={7} className={f.fAccent} />
          {n === 0
            ? <text x={px} y={Y - 16} textAnchor="middle" className={f.tAccent} style={{ fontSize: 15 }}>0</text>
            : <SvgFrac x={Math.min(W - 10, Math.max(10, px))} y={Y - 30} n={n} d={d} cls={f.tAccent} bar={f.sAccent} />}
          {mixed && n > d && r > 0 && <g>
            <line x1={px} x2={px} y1={Y + 9} y2={Y + 36} className={`${f.sMuted} ${f.dash}`} />
            <text x={px - 4} y={Y + 58} textAnchor="end" className={f.tAccent} style={{ fontSize: 18 }}>{q}</text>
            <SvgFrac x={px + 7} y={Y + 52} n={r} d={d} cls={f.tAccent} bar={f.sAccent} size={12} />
          </g>}
          <circle cx={px} cy={Y} r={22} fill="transparent" className={f.grip} tabIndex={0} role="slider" aria-label={t('point')}
            aria-valuemin={nMin} aria-valuemax={nMax} aria-valuenow={n} aria-valuetext={aria} onKeyDown={onKey} />
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}><MathText text={mixed ? mixedLine(n, d, lang) : readLine(n, d, lang)} /></span>
        {!mixed && n > d && <span className={f.line}><MathText text={{ ja: `1 より大きい（1 は ${fr(d, d)}）`, en: `Greater than 1 (1 is ${fr(d, d)})`, zh: `比 1 大（1 是 ${fr(d, d)}）` }[lang]} /></span>}
      </p>
      <Pm label={t('den')} text={String(d)} canDec={d > 2} canInc={d < dMax} onDec={() => setDen(d - 1)} onInc={() => setDen(d + 1)} />
      <Pm label={t('num')} text={String(n)} canDec={n > nMin} canInc={n < nMax} onDec={() => setN(n - 1)} onInc={() => setN(n + 1)} />
      <div className={f.row}>
        {presets.map(([pn, pd]) => <button key={pn} type="button" className={f.button} aria-pressed={n === pn && d === pd}
          onClick={() => { setD(pd); setN(pn); }}><MathText text={fr(pn, pd)} /></button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'number-line': () => <FractionLine />,
  'number-line:mixed': () => <FractionLine mixed />,
};
