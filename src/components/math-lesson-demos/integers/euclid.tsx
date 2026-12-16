import { useState } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { divisions, squares } from './euclid-math';

// integers/euclid's demo. squares (step 1): a b-tall, a-wide rectangle (a ≥ b). Each "next division" cuts as many
// squares as fit off the long side (one colour per division) and writes a = b × q + r below; when the remainder is 0,
// the last square's side is the greatest common divisor.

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
  title: { ja: '長方形から正方形を切り取っていく（互除法）', en: 'Cutting squares off a rectangle (the Euclidean algorithm)', zh: '从长方形上不断切下正方形（辗转相除法）' },
  a: { ja: '横 a', en: 'Width a', zh: '宽 a' },
  b: { ja: '縦 b', en: 'Height b', zh: '高 b' },
  next: { ja: '次の割り算', en: 'Next division', zh: '下一次除法' },
  reset: { ja: '最初から', en: 'Start over', zh: '从头开始' },
  all: { ja: '最後まで', en: 'Go to the end', zh: '直接到最后' },
};
const MAX = 40, W = 300, ROWS = 7;
// The squares of each division in turn: colour and opacity, set in style (a figure class would take the outline away).
const FILLS = [{ fill: 'var(--accent)', fillOpacity: 0.35 }, { fill: 'var(--success)', fillOpacity: 0.35 }, { fill: 'var(--accent)', fillOpacity: 0.12 }, { fill: 'var(--muted)', fillOpacity: 0.35 }];

function Squares() {
  const lang = useLang();
  const [a, setA] = useState(30), [b, setB] = useState(21), [shown, setShown] = useState(0);
  const t = (k: keyof typeof T) => T[k][lang];
  const divs = divisions(a, b), sq = squares(a, b);
  const done = shown >= divs.length, g = divs[divs.length - 1].b;
  const u = W / a, H = b * u;
  const visible = sq.filter(s => s.step < shown);
  const last = done ? visible[visible.length - 1] : undefined;
  const change = (na: number, nb: number) => { setA(na); setB(nb); setShown(0); };
  const line = (d: { a: number; b: number; q: number; r: number }) => (d.r ? `${d.a} = ${d.b} × ${d.q} + ${d.r}` : `${d.a} = ${d.b} × ${d.q}`);
  const result = !done ? '' : g === 1
    ? { ja: '1辺 1 の正方形まで切り取ることになり、最大公約数は 1（互いに素）', en: 'The cutting goes all the way down to squares of side 1: the greatest common divisor is 1 (relatively prime)', zh: '一直切到边长为 1 的正方形，最大公约数是 1（互质）' }[lang]
    : { ja: `最後の正方形の1辺 ${g} が最大公約数`, en: `The side of the last square, ${g}, is the greatest common divisor`, zh: `最后一个正方形的边长 ${g} 就是最大公约数` }[lang];
  const label = { ja: `横 ${a}、縦 ${b} の長方形`, en: `Rectangle ${a} wide and ${b} tall`, zh: `宽 ${a}、高 ${b} 的长方形` }[lang];
  return (
    <DemoCard title={t('title')}>
      <div className={f.svgWrap}>
        <svg viewBox={`-2 -2 ${W + 4} ${H + 4}`} width="100%" style={{ maxWidth: W + 4 }} role="img"
          aria-label={[label, ...divs.slice(0, shown).map(line), result].filter(Boolean).join('. ')}>
          <rect x={0} y={0} width={W} height={H} fill="none" className={f.sLine} strokeWidth={1.5} />
          {visible.map((s, i) => {
            const side = s.side * u, big = side >= 24;
            return <g key={i}>
              <rect x={s.x * u} y={s.y * u} width={side} height={side}
                style={{ ...FILLS[s.step % FILLS.length], stroke: 'var(--text)', strokeWidth: big ? 1.5 : 1 }} />
              {big && <text x={s.x * u + side / 2} y={s.y * u + side / 2} textAnchor="middle" dominantBaseline="central" className={f.tText} style={{ fontSize: 12 }}>{s.side}</text>}
            </g>;
          })}
          {last && <rect x={last.x * u} y={last.y * u} width={last.side * u} height={last.side * u} fill="none" stroke="var(--accent)" strokeWidth={4} />}
        </svg>
      </div>
      <div aria-live="polite" style={{ fontSize: 14, lineHeight: '20px', minHeight: ROWS * 20, fontVariantNumeric: 'tabular-nums' }}>
        {divs.slice(0, shown).map((d, i) => <div key={i}>{line(d)}</div>)}
      </div>
      {result && <p className={f.readout} aria-live="polite"><span className={f.big} style={{ fontSize: '1rem' }}>{result}</span></p>}
      <div className={f.row}>
        <button type="button" className={f.button} disabled={done} onClick={() => setShown(shown + 1)}>{t('next')}</button>
        <button type="button" className={f.button} disabled={shown === 0} onClick={() => setShown(0)}>{t('reset')}</button>
        <button type="button" className={f.button} disabled={done} onClick={() => setShown(divs.length)}>{t('all')}</button>
      </div>
      <Pm label={t('a')} text={String(a)} canDec={a > 1 && a > b} canInc={a < MAX} onDec={() => change(a - 1, b)} onInc={() => change(a + 1, b)} />
      <Pm label={t('b')} text={String(b)} canDec={b > 1} canInc={b < a} onDec={() => change(a, b - 1)} onInc={() => change(a, b + 1)} />
      <div className={f.row}>
        {[[34, 21], [40, 24]].map(([pa, pb]) => <button key={pa} type="button" className={f.button} aria-pressed={a === pa && b === pb}
          onClick={() => change(pa, pb)}>{{ ja: `${pa} と ${pb}`, en: `${pa} and ${pb}`, zh: `${pa} 和 ${pb}` }[lang]}</button>)}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'squares': Squares,
};
