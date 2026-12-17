import { useId, useState } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { commonFactors, fitSide, gcd, tiling } from './gcd-lcm-math';

// divisors/gcd-lcm's demo. tiles (step 0): an h cm × w cm sheet and s cm square tiles laid from the top-left corner. When
// s divides both h and w the tiles cover it exactly; otherwise what is left at the bottom and on the right is hatched.
// Under the controls, the common factors of h and w, the current s marked.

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

const T = {
  title: { ja: '同じ大きさの正方形で、あまりなくしきつめる', en: 'Covering the sheet with equal squares, nothing left over', zh: '用同样大小的正方形铺满，没有剩余' },
  h: { ja: 'たて', en: 'Height', zh: '竖边' },
  w: { ja: '横', en: 'Width', zh: '横边' },
  s: { ja: '正方形の1辺', en: 'Side of the square', zh: '正方形的边长' },
  common: { ja: '公約数', en: 'Common factors', zh: '公因数' },
  greatest: { ja: 'これが一番大きい正方形（最大公約数）', en: 'This is the biggest square (the greatest common factor)', zh: '这是最大的正方形（最大公因数）' },
  onlyOne: { ja: '1 cm の正方形でしか、しきつめられません', en: 'Only 1 cm squares can cover it', zh: '只能用 1 cm 的正方形铺满' },
};

function Tiles() {
  const lang = useLang();
  const hatch = useId().replace(/:/g, '');
  const [h, setH] = useState(12), [w, setW] = useState(18), [s, setS] = useState(3);
  const { down, across, restH, restW } = tiling(h, w, s);
  const fits = restH === 0 && restW === 0;
  const g = gcd(h, w), cf = commonFactors(h, w);
  // 1 cm is always 10 px and the frame is always 300 × 300 (the sheet at most 30 cm), the sheet in its middle: the figure
  // keeps its size, so the buttons under it stay where they are.
  const k = 10, WW = w * k, HH = h * k, ox = (300 - WW) / 2, oy = (300 - HH) / 2;
  const t = (key: keyof typeof T) => T[key][lang];
  const setHeight = (v: number) => { setH(v); setS(fitSide(s, v, w)); };
  const setWidth = (v: number) => { setW(v); setS(fitSide(s, h, v)); };

  let say: string;
  if (fits) say = {
    ja: `たて ${h} ÷ ${s} = ${down} 枚、横 ${w} ÷ ${s} = ${across} 枚、${down} × ${across} = ${down * across} 枚でしきつめられます`,
    en: `${h} ÷ ${s} = ${down} down, ${w} ÷ ${s} = ${across} across: ${down} × ${across} = ${down * across} squares cover it`,
    zh: `竖边 ${h} ÷ ${s} = ${down} 张，横边 ${w} ÷ ${s} = ${across} 张，${down} × ${across} = ${down * across} 张就能铺满`,
  }[lang];
  else if (restH && restW) say = { ja: `たてに ${restH} cm、横に ${restW} cm あまります`, en: `${restH} cm is left over down the side and ${restW} cm across`, zh: `竖边剩 ${restH} cm，横边剩 ${restW} cm` }[lang];
  else if (restH) say = { ja: `たてに ${restH} cm あまります`, en: `${restH} cm is left over down the side`, zh: `竖边剩 ${restH} cm` }[lang];
  else say = { ja: `横に ${restW} cm あまります`, en: `${restW} cm is left over across`, zh: `横边剩 ${restW} cm` }[lang];

  return (
    <DemoCard title={t('title')}>
      <div className={f.svgWrap}>
        <svg viewBox="-2 -2 304 304" width="100%" style={{ maxWidth: 304 }} role="img" aria-label={`${h} cm × ${w} cm, ${s} cm: ${say}`}>
          <defs>
            <pattern id={hatch} width={6} height={6} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1={0} x2={0} y1={0} y2={6} className={f.sMuted} strokeWidth={1.5} />
            </pattern>
          </defs>
          <g transform={`translate(${ox} ${oy})`}>
            <rect x={0} y={0} width={across * s * k} height={down * s * k} className={f.fSoft} style={{ fillOpacity: 0.3 }} />
            {Array.from({ length: down }, (_, i) => Array.from({ length: across }, (_, j) =>
              <rect key={`${i}-${j}`} x={j * s * k} y={i * s * k} width={s * k} height={s * k} className={fits && s === g ? f.sOk : f.sAccent} strokeWidth={s * k < 12 ? 0.6 : 1.2} />))}
            {restH > 0 && <rect x={0} y={down * s * k} width={WW} height={restH * k} fill={`url(#${hatch})`} />}
            {restW > 0 && <rect x={across * s * k} y={0} width={restW * k} height={down * s * k} fill={`url(#${hatch})`} />}
            <rect x={0} y={0} width={WW} height={HH} className={f.sText} strokeWidth={2} />
          </g>
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{say}</span>
        {fits && s === g && <span className={f.line} style={{ color: 'var(--success)' }}>{t('greatest')}</span>}
        {g === 1 && <span className={f.line}>{t('onlyOne')}</span>}
      </p>
      <Pm label={`${t('h')} (cm)`} text={String(h)} canDec={h > 2} canInc={h < 30} onDec={() => setHeight(h - 1)} onInc={() => setHeight(h + 1)} />
      <Pm label={`${t('w')} (cm)`} text={String(w)} canDec={w > 2} canInc={w < 30} onDec={() => setWidth(w - 1)} onInc={() => setWidth(w + 1)} />
      <Pm label={`${t('s')} (cm)`} text={String(s)} canDec={s > 1} canInc={s < Math.min(h, w)} onDec={() => setS(s - 1)} onInc={() => setS(s + 1)} />
      <p className={f.readout}>
        {t('common')}{lang === 'ja' ? '：' : ': '}{cf.map((c, i) => <span key={c}>{i > 0 && (lang === 'en' ? ', ' : '、')}<b style={c === s ? { color: 'var(--accent)', textDecoration: 'underline' } : { fontWeight: 400 }}>{c}</b></span>)}
      </p>
      <div className={f.row}>
        {[[20, 30], [21, 35]].map(([x, y]) => <button key={x} type="button" className={f.button} aria-pressed={h === x && w === y}
          onClick={() => { setH(x); setW(y); setS(fitSide(s, x, y)); }}>{x} × {y}</button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'tiles': Tiles,
};
