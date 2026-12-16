import { useState } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f, useReducedMotion } from '../../../tools/ai-ds/demos/shared';
import MathText from '../../math-text';
import type { LessonDemos } from '../index';
import { congruent, divmod } from './congruence-math';

// integers/congruence's demo. clock (step 0): 0 … m − 1 round a circle (0 at the top, clockwise). Counting from 0 up to
// a lands on a's remainder r, after q full laps: a = m × q + r, a ≡ r (mod m). The step's text leaves negative numbers
// to the next step, so a runs over 0 … 60 here (the spec's −20 … 60 range and its −7 preset are not used).

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
// − and ＋ that stop at the bounds (so a button is disabled there, which DemoStepper's are not).
function Pm({ label, text, canDec, canInc, onDec, onInc }: { label: string; text: string; canDec: boolean; canInc: boolean; onDec: () => void; onInc: () => void }) {
  const lang = useLang();
  const less = { ja: `${label}を 1 減らす`, en: `Decrease ${label} by 1`, zh: `将${label}减少 1` }[lang];
  const more = { ja: `${label}を 1 増やす`, en: `Increase ${label} by 1`, zh: `将${label}增加 1` }[lang];
  return <div className={f.row} style={{ alignItems: 'center', flexWrap: 'nowrap' }}>
    <span style={{ flex: 1, fontSize: '.92rem' }}>{label} <b style={{ fontVariantNumeric: 'tabular-nums' }}>{text}</b></span>
    <button type="button" className={f.button} style={{ minHeight: 44 }} aria-label={less} disabled={!canDec} onClick={onDec}>−</button>
    <button type="button" className={f.button} style={{ minHeight: 44 }} aria-label={more} disabled={!canInc} onClick={onInc}>+</button>
  </div>;
}

const T = {
  title: { ja: '余りが同じ数は、時計の同じ位置', en: 'Same remainder, same place on the clock', zh: '余数相同的数，在钟面的同一位置' },
  m: { ja: '法 m', en: 'Modulus m', zh: '模 m' },
  a: { ja: '整数 a', en: 'Integer a', zh: '整数 a' },
};
const LO = 0, HI = 60, R = 120, C = 160;

function laps(lang: Lang, a: number, m: number) {
  const { q, r } = divmod(a, m);
  if (a === 0) return { ja: '0 の位置（動いていません）', en: 'At 0 (no move yet)', zh: '在 0 的位置（没有移动）' }[lang];
  if (a < m) return { ja: `時計回りに ${a} 目盛りで ${a} の位置`, en: `${a} steps clockwise, landing on ${a}`, zh: `顺时针走 ${a} 格，到 ${a} 的位置` }[lang];
  if (r === 0) return { ja: `時計回りにちょうど ${q} 周して 0 の位置`, en: `Exactly ${q} ${q === 1 ? 'lap' : 'laps'} clockwise, landing on 0`, zh: `顺时针正好转 ${q} 圈，到 0 的位置` }[lang];
  return { ja: `時計回りに ${q} 周して ${r} の位置`, en: `${q} ${q === 1 ? 'lap' : 'laps'} clockwise, then on to ${r}`, zh: `顺时针转 ${q} 圈后，到 ${r} 的位置` }[lang];
}

function Clock() {
  const lang = useLang();
  const reduced = useReducedMotion();
  const [m, setM] = useState(7), [a, setA] = useState(16);
  const t = (k: keyof typeof T) => T[k][lang];
  const { q, r } = divmod(a, m);
  const at = (k: number, rad: number) => {
    const th = (2 * Math.PI * k) / m;
    return [C + rad * Math.sin(th), C - rad * Math.cos(th)];
  };
  const [mx, my] = at(r, R);
  const { list, before, after } = congruent(a, m, LO, HI);
  const sep = lang === 'en' ? ', ' : '、';
  const eq = lang === 'en' ? `${a} = ${m} × ${q} + ${r} (0 ≤ ${r} < ${m})` : `${a} = ${m} × ${q} + ${r}（0 ≤ ${r} < ${m}）`;
  const listHead = { ja: `${m} で割った余りが ${r} の数（${LO}〜${HI}）：`, en: `Numbers with remainder ${r} when divided by ${m} (${LO} to ${HI}): `, zh: `除以 ${m} 余 ${r} 的数（${LO}～${HI}）: ` }[lang];
  const lap = laps(lang, a, m);
  return (
    <DemoCard title={t('title')}>
      <div className={f.svgWrap}>
        <svg viewBox="0 0 320 320" width="100%" style={{ maxWidth: 300 }} role="img" aria-label={`${eq}. ${lap}`}>
          <circle cx={C} cy={C} r={R} fill="none" className={f.sLine} strokeWidth={2} />
          {Array.from({ length: m }, (_, k) => {
            const [x, y] = at(k, R), [tx, ty] = at(k, R + 18);
            return <g key={k}>
              <circle cx={x} cy={y} r={4} className={k === r ? f.fAccent : f.fMuted} />
              <text x={tx} y={ty} textAnchor="middle" dominantBaseline="central" className={k === r ? f.tAccent : f.tText}
                style={{ fontSize: 14, fontWeight: k === r ? 700 : 400 }}>{k}</text>
            </g>;
          })}
          <circle cx={0} cy={0} r={13} fill="none" className={f.sAccent} strokeWidth={3}
            style={{ transform: `translate(${mx}px, ${my}px)`, transition: reduced ? undefined : 'transform .3s ease' }} />
          <text x={C} y={C - 6} textAnchor="middle" className={f.tAccent} style={{ fontSize: 22, fontWeight: 700 }}>a = {a}</text>
          <text x={C} y={C + 18} textAnchor="middle" className={f.tMuted} style={{ fontSize: 13 }}>mod {m}</text>
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>{lap}</span>
        <span className={f.big}>{eq}</span>
        <span className={f.line}><MathText text={`$${a}\\equiv ${r}\\pmod{${m}}$`} /></span>
        <span className={f.line}>{listHead}{before && `…${sep}`}{list.map((x, i) => <span key={x}>{i > 0 && sep}{x === a ? <b style={{ color: 'var(--accent)' }}>{x}</b> : x}</span>)}{after && `${sep}…`}</span>
      </p>
      <label className={f.slider}>{t('a')}{lang === 'ja' ? '：' : ': '}<b>{a}</b>
        <input type="range" min={LO} max={HI} step={1} value={a} onChange={event => setA(Number(event.target.value))} />
      </label>
      <Pm label={t('a')} text={String(a)} canDec={a > LO} canInc={a < HI} onDec={() => setA(a - 1)} onInc={() => setA(a + 1)} />
      <Pm label={t('m')} text={String(m)} canDec={m > 2} canInc={m < 12} onDec={() => setM(m - 1)} onInc={() => setM(m + 1)} />
      <div className={f.row}>
        {[[12, 15], [7, 9]].map(([pm, pa]) => <button key={pm} type="button" className={f.button} aria-pressed={m === pm && a === pa}
          onClick={() => { setM(pm); setA(pa); }}>m = {pm}, a = {pa}</button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'clock': Clock,
};
