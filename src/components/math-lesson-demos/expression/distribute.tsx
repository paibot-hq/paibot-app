import { useState, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { MAX, MIN, UNIT, X_LENGTH, distributeText } from './distribute-math';

// expression/distribute's demo. area (step 1): a(b + c) = ab + ac as a rectangle a tall and b + c wide, cut by a dashed
// line into b and c; with "b is x" the left part is x wide (drawn 5 long) and the lines are the expression with x.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
const BADGE = { ja: '動かして体感', en: 'Try it', zh: '动手试试' };
function Card({ lang, title, children }: { lang: Lang; title: string; children: ReactNode }) {
  return <section className={demoStyles.card} aria-label={title}>
    <div className={demoStyles.head}><span className={demoStyles.badge}>{BADGE[lang]}</span><h3>{title}</h3></div>
    {children}
  </section>;
}
// A value with − and ＋ (no slider): a small whole number.
function Counter({ lang, label, value, min, max, disabled, onChange }: { lang: Lang; label: string; value: number | string; min: number; max: number; disabled?: boolean; onChange: (d: number) => void }) {
  const n = typeof value === 'number' ? value : NaN;
  const down = { ja: `${label}を1減らす`, en: `Decrease ${label} by 1`, zh: `${label}减 1` }[lang];
  const up = { ja: `${label}を1増やす`, en: `Increase ${label} by 1`, zh: `${label}加 1` }[lang];
  return <div style={{ display: 'flex', alignItems: 'center', gap: '.4rem' }}>
    <span style={{ minWidth: '3.2em', fontVariantNumeric: 'tabular-nums' }}>{label} = <b>{value}</b></span>
    <button type="button" className={f.button} aria-label={down} disabled={disabled || !(n > min)} onClick={() => onChange(-1)}>−</button>
    <button type="button" className={f.button} aria-label={up} disabled={disabled || !(n < max)} onClick={() => onChange(1)}>＋</button>
  </div>;
}

const T = {
  title: { ja: '縦 a、横 b + c の長方形を2つに分ける', en: 'Split a rectangle a tall and b + c wide in two', zh: '把高 a、宽 b + c 的长方形分成两块' },
  toX: { ja: 'b を x にする', en: 'Make b into x', zh: '把 b 换成 x' },
  xNote: { ja: 'x（長さは目安）', en: 'x (length is a guide)', zh: 'x（长度仅为示意）' },
  negative: {
    ja: '負の数をかけるときも、式の上では同じ法則が成り立ちます（本文の3番目のステップ）。',
    en: 'When you multiply by a negative number, the same law still holds in the algebra (the lesson\'s 3rd step).',
    zh: '乘以负数时，在式子上同样的法则也成立（正文的第3步）。',
  },
  same: { ja: '1つの長方形として見ても、2つに分けて足しても、面積は同じです。', en: 'One rectangle or two added together: the area is the same.', zh: '看成一个长方形，或分成两个再相加，面积都一样。' },
};

function DistributeArea() {
  const lang = useLang();
  const [a, setA] = useState(5);
  const [b, setB] = useState(4);
  const [c, setC] = useState(2);
  const [isX, setIsX] = useState(true);
  const bLen = isX ? X_LENGTH : b;
  const text = distributeText(a, isX ? 'x' : b, c);
  const clamp = (v: number) => Math.min(MAX, Math.max(MIN, v));

  // The figure: 17px a unit, the height label on the left, the widths above, the areas below.
  const L = 26, TOP = isX ? 36 : 22, wb = bLen * UNIT, wc = c * UNIT, hh = a * UNIT;
  const W = L + 18 * UNIT + 8, H = TOP + 9 * UNIT + 52;
  const cb = L + wb / 2, cc = L + wb + wc / 2;
  const shift = (bLen + c) * (UNIT / 2) < 36 ? 18 : 0;
  const ab = isX ? (a === 1 ? 'x' : `${a}x`) : String(a * b), ac = String(a * c);
  const yLab = TOP + hh + 20;

  const load = (na: number, nb: number | 'x', nc: number) => { setA(na); setC(nc); if (nb === 'x') setIsX(true); else { setIsX(false); setB(nb); } };
  const is = (na: number, nb: number | 'x', nc: number) => a === na && c === nc && (nb === 'x' ? isX : !isX && b === nb);

  return (
    <Card lang={lang} title={T.title[lang]}>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{text.top}</span>
        {text.bottom && <span className={f.big}>{text.bottom}</span>}
      </p>
      <div className={f.svgWrap}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`${text.top}${text.bottom ? `, ${text.bottom}` : ''}`}>
          <rect x={L} y={TOP} width={wb} height={hh} className={f.fSoft} />
          <rect x={L + wb} y={TOP} width={wc} height={hh} style={{ fill: 'var(--success)', fillOpacity: 0.18 }} />
          <rect x={L} y={TOP} width={wb + wc} height={hh} className={f.sText} strokeWidth={1.5} />
          <line x1={L + wb} x2={L + wb} y1={TOP} y2={TOP + hh} className={`${f.sText} ${f.dash}`} strokeWidth={1.5} />
          <text x={L - 6} y={TOP + hh / 2 + 4} textAnchor="end" className={f.tText}>{a}</text>
          {isX && <text x={cb} y={TOP - 20} textAnchor="middle" className={f.tMuted}>{T.xNote[lang]}</text>}
          <text x={cb} y={TOP - 6} textAnchor="middle" className={f.tAccent}>{isX ? 'x' : b}</text>
          <text x={cc} y={TOP - 6} textAnchor="middle" className={f.tOk}>{c}</text>
          <text x={cb} y={yLab} textAnchor="middle" className={f.tAccent}>{ab}</text>
          <text x={cc} y={yLab + shift} textAnchor="middle" className={f.tOk}>{ac}</text>
        </svg>
      </div>
      <p className={f.readout}>{T.same[lang]}</p>
      <div className={f.row} style={{ columnGap: '1rem' }}>
        <Counter lang={lang} label="a" value={a} min={MIN} max={MAX} onChange={d => setA(clamp(a + d))} />
        <Counter lang={lang} label="b" value={isX ? 'x' : b} min={MIN} max={MAX} disabled={isX} onChange={d => setB(clamp(b + d))} />
        <Counter lang={lang} label="c" value={c} min={MIN} max={MAX} onChange={d => setC(clamp(c + d))} />
      </div>
      <label style={{ display: 'flex', alignItems: 'center', gap: '.5rem', minHeight: 44 }}>
        <input type="checkbox" checked={isX} onChange={e => setIsX(e.target.checked)} style={{ width: 22, height: 22 }} />{T.toX[lang]}
      </label>
      <div className={f.row}>
        {([[5, 'x', 2], [3, 4, 6], [7, 'x', 1]] as const).map(([na, nb, nc]) => (
          <button key={`${na}${nb}${nc}`} type="button" className={f.button} aria-pressed={is(na, nb, nc)} onClick={() => load(na, nb, nc)}>
            {nb === 'x' ? `${na}(x + ${nc})` : `${na} × (${nb} + ${nc})`}
          </button>
        ))}
      </div>
      <p className={f.readout}>{T.negative[lang]}</p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'area': () => <DistributeArea />,
};
