import { useState, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { A_MAX, A_MIN, UNIT, X_MAX, X_MIN, expandText, factorText, mergeText, squareText, term } from './formulas-math';

// expansion/formulas's demos: (x + a)(x + b) as a rectangle cut into x², bx, ax and ab. area (expansion/formulas step 1);
// area:square (expansion/square step 1), the square with b = a; area:square-factor (factorization/perfect-square step 1),
// the same square read from x² + 2ax + a² to (x + a)². x stays a letter; its drawn length is only a guide.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
const BADGE = { ja: '動かして体感', en: 'Try it', zh: '动手试试' };
function Card({ lang, title, children }: { lang: Lang; title: string; children: ReactNode }) {
  return <section className={demoStyles.card} aria-label={title}>
    <div className={demoStyles.head}><span className={demoStyles.badge}>{BADGE[lang]}</span><h3>{title}</h3></div>
    {children}
  </section>;
}
function Counter({ lang, label, value, min, max, onChange }: { lang: Lang; label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  const down = { ja: `${label}を1減らす`, en: `Decrease ${label} by 1`, zh: `${label}减 1` }[lang];
  const up = { ja: `${label}を1増やす`, en: `Increase ${label} by 1`, zh: `${label}加 1` }[lang];
  return <div style={{ display: 'flex', alignItems: 'center', gap: '.4rem' }}>
    <span style={{ minWidth: '3.2em', fontVariantNumeric: 'tabular-nums' }}>{label} = <b>{value}</b></span>
    <button type="button" className={f.button} aria-label={down} disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
    <button type="button" className={f.button} aria-label={up} disabled={value >= max} onClick={() => onChange(value + 1)}>＋</button>
  </div>;
}

type Variant = 'rect' | 'square' | 'factor';
const T = {
  title: {
    rect: { ja: '(x + a)(x + b) を長方形の面積で見る', en: '(x + a)(x + b) as the area of a rectangle', zh: '用长方形的面积看 (x + a)(x + b)' },
    square: { ja: '(x + a)² を正方形の面積で見る', en: '(x + a)² as the area of a square', zh: '用正方形的面积看 (x + a)²' },
    factor: { ja: 'x² + 2ax + a² を正方形にまとめる', en: 'Put x² + 2ax + a² together into a square', zh: '把 x² + 2ax + a² 拼成正方形' },
  },
  merge: { ja: 'まとめる', en: 'Combine', zh: '合并' },
  xLen: { ja: 'x の見た目の長さ（目安）', en: 'How long x is drawn (a guide)', zh: 'x 画出的长度（示意）' },
  strips: { ja: '同じ色の2本の帯は、どちらも x の項です。', en: 'The two strips of the same colour are both x terms.', zh: '颜色相同的两条长带，都是含 x 的项。' },
  twins: { ja: '2つの長方形はいつも同じ大きさです。', en: 'The two rectangles are always the same size.', zh: '两个长方形总是一样大。' },
  note: {
    rect: { ja: 'a、b が負の数でも、式の上では同じ公式が成り立ちます。', en: 'Even when a or b is negative, the same formula holds in the algebra.', zh: 'a、b 是负数时，在式子上同样的公式也成立。' },
    square: { ja: '(x − a)² は、本文のステップ3のように式で考えます。', en: 'For (x − a)², work with the expression, as in the lesson\'s step 3.', zh: '(x − a)² 要像正文第3步那样用式子来思考。' },
    factor: null,
  },
};

const FILL = { sq: { fill: 'var(--accent)', fillOpacity: 0.22 }, strip: { fill: 'var(--success)', fillOpacity: 0.25 }, ab: { fill: 'var(--muted)', fillOpacity: 0.28 } };
const PRESETS: Record<Variant, readonly (readonly [number, number])[]> = {
  rect: [[4, 6], [1, 9], [9, 9]],
  square: [[2, 2], [9, 9], [1, 1]],
  factor: [[7, 7], [9, 9], [1, 1]],
};

function AreaFormula({ variant }: { variant: Variant }) {
  const lang = useLang();
  const [a, setA] = useState(PRESETS[variant][0][0]);
  const [bOwn, setB] = useState(PRESETS[variant][0][1]);
  const [xLen, setXLen] = useState(5);
  const [merged, setMerged] = useState(false);
  const b = variant === 'rect' ? bOwn : a;
  const lines = variant === 'rect' ? expandText(a, b) : variant === 'square' ? squareText(a) : factorText(a);
  const presetLabel = (pa: number, pb: number) => (variant === 'rect' ? `(x + ${pa})(x + ${pb})` : variant === 'square' ? `(x + ${pa})²` : factorText(pa)[0]);

  // The figure: x then a down, x then b across; 16px a mark. Labels of a 1-wide strip go outside, 4px off, with a line.
  const L = 22, TOP = 20, X = xLen * UNIT, wa = a * UNIT, wb = b * UNIT;
  const W = L + (X_MAX + A_MAX) * UNIT + 4 + 34, H = TOP + (X_MAX + A_MAX) * UNIT + 30;
  const right = L + X + wb, bottom = TOP + X + wa;
  const outRight = b === 1, outBelow = a === 1, outCorner = a === 1 || b === 1;
  const lab = { x2: 'x²', bx: term(b), ax: term(a), ab: String(a * b) };

  const pick = (pa: number, pb: number) => { setA(pa); setB(pb); setMerged(false); };
  return (
    <Card lang={lang} title={T.title[variant][lang]}>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{lines[0]} = {lines[1]}</span>
        <span className={f.big}>= {lines[2]}</span>
        {merged && <span className={f.line} style={{ color: 'var(--success)', fontWeight: 700 }}>{mergeText(a, b)}</span>}
      </p>
      <div className={f.svgWrap}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${lines[0]} = ${lines[1]} = ${lines[2]}`}>
          <rect x={L} y={TOP} width={X} height={X} style={FILL.sq} />
          <rect x={L + X} y={TOP} width={wb} height={X} style={FILL.strip} />
          <rect x={L} y={TOP + X} width={X} height={wa} style={FILL.strip} />
          <rect x={L + X} y={TOP + X} width={wb} height={wa} style={FILL.ab} />
          {merged && <>
            <rect x={L + X} y={TOP} width={wb} height={X} className={f.sOk} strokeWidth={3} />
            <rect x={L} y={TOP + X} width={X} height={wa} className={f.sOk} strokeWidth={3} />
          </>}
          <rect x={L} y={TOP} width={X + wb} height={X + wa} className={f.sText} strokeWidth={1.5} />
          <line x1={L + X} x2={L + X} y1={TOP} y2={bottom} className={f.sText} />
          <line x1={L} x2={right} y1={TOP + X} y2={TOP + X} className={f.sText} />
          {/* the sides */}
          <text x={L + X / 2} y={TOP - 6} textAnchor="middle" className={f.tMuted}>x</text>
          <text x={L + X + wb / 2} y={TOP - 6} textAnchor="middle" className={f.tMuted}>{b}</text>
          <text x={L - 6} y={TOP + X / 2 + 4} textAnchor="end" className={f.tMuted}>x</text>
          <text x={L - 6} y={TOP + X + wa / 2 + 4} textAnchor="end" className={f.tMuted}>{a}</text>
          {/* the areas */}
          <text x={L + X / 2} y={TOP + X / 2 + 5} textAnchor="middle" className={f.tAccent}>{lab.x2}</text>
          {outRight ? <>
            <line x1={right} x2={right + 4} y1={TOP + X / 2} y2={TOP + X / 2} className={f.sMuted} />
            <text x={right + 6} y={TOP + X / 2 + 4} className={f.tOk}>{lab.bx}</text>
          </> : <text x={L + X + wb / 2} y={TOP + X / 2 + 5} textAnchor="middle" className={f.tOk}>{lab.bx}</text>}
          {outBelow ? <>
            <line x1={L + X / 2} x2={L + X / 2} y1={bottom} y2={bottom + 6} className={f.sMuted} />
            <text x={L + X / 2} y={bottom + 18} textAnchor="middle" className={f.tOk}>{lab.ax}</text>
          </> : <text x={L + X / 2} y={TOP + X + wa / 2 + 5} textAnchor="middle" className={f.tOk}>{lab.ax}</text>}
          {outCorner ? <>
            <line x1={L + X + wb / 2} y1={TOP + X + wa / 2} x2={right + 4} y2={bottom + 6} className={f.sMuted} />
            <text x={right + 6} y={bottom + 18} className={f.tText}>{lab.ab}</text>
          </> : <text x={L + X + wb / 2} y={TOP + X + wa / 2 + 5} textAnchor="middle" className={f.tText}>{lab.ab}</text>}
        </svg>
      </div>
      <p className={f.readout}>{variant === 'rect' ? T.strips[lang] : T.twins[lang]}</p>
      <div className={f.row} style={{ columnGap: '1rem' }}>
        <Counter lang={lang} label="a" value={a} min={A_MIN} max={A_MAX} onChange={v => { setA(v); setMerged(false); }} />
        {variant === 'rect' && <Counter lang={lang} label="b" value={b} min={A_MIN} max={A_MAX} onChange={v => { setB(v); setMerged(false); }} />}
        <button type="button" className={f.button} aria-pressed={merged} onClick={() => setMerged(m => !m)}>{T.merge[lang]}</button>
      </div>
      <div className={f.row}>
        {PRESETS[variant].map(([pa, pb]) => (
          <button key={`${pa}-${pb}`} type="button" className={f.button} aria-pressed={a === pa && b === pb} onClick={() => pick(pa, pb)}>{presetLabel(pa, pb)}</button>
        ))}
      </div>
      <label className={f.slider}>{T.xLen[lang]}{lang === 'en' ? ': ' : '：'}<b>{xLen}</b>
        <input type="range" min={X_MIN} max={X_MAX} step={1} value={xLen} onChange={e => setXLen(Number(e.target.value))} />
      </label>
      {T.note[variant] && <p className={f.readout}>{T.note[variant]![lang]}</p>}
    </Card>
  );
}

export const demos: LessonDemos = {
  'area': () => <AreaFormula variant="rect" />,
  'area:square': () => <AreaFormula variant="square" />,
  'area:square-factor': () => <AreaFormula variant="factor" />,
};
