import { useState, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles as ds, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { factors, pairs, squarest, tileSize } from './divisors-math';

// divisors/divisors's demo. rectangles (step 1): n square tiles laid as an a × b rectangle; the ways to do it are the factor
// pairs of n, listed as buttons. Changing n picks the pair closest to a square.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
const BADGE = { ja: '動かして体感', en: 'Try it', zh: '动手试试' };
function Card({ lang, title, children }: { lang: Lang; title: string; children: ReactNode }) {
  return <section className={ds.card} aria-label={title}>
    <div className={ds.head}><span className={ds.badge}>{BADGE[lang]}</span><h3>{title}</h3></div>{children}
  </section>;
}
function Pm({ label, text, canDec, canInc, onDec, onInc }: { label: string; text: string; canDec: boolean; canInc: boolean; onDec: () => void; onInc: () => void }) {
  return <div className={f.row} style={{ alignItems: 'center', flexWrap: 'nowrap' }}>
    <span style={{ flex: 1, fontSize: '.92rem' }}>{label} <b style={{ fontVariantNumeric: 'tabular-nums' }}>{text}</b></span>
    <button type="button" className={f.button} aria-label={`${label} −1`} disabled={!canDec} onClick={onDec}>−</button>
    <button type="button" className={f.button} aria-label={`${label} +1`} disabled={!canInc} onClick={onInc}>＋</button>
  </div>;
}

const T = {
  title: { ja: 'タイルを長方形にならべる方法が、約数の組', en: 'Ways to lay the tiles in a rectangle are the factor pairs', zh: '把方砖摆成长方形的方法，就是因数的组合' },
  n: { ja: 'タイルの枚数 n', en: 'Number of tiles n', zh: '方砖块数 n' },
  pairs: { ja: '約数の組', en: 'Factor pairs', zh: '因数的组合' },
};

function Rectangles() {
  const lang = useLang();
  const [n, setN] = useState(24);
  const [pick, setPick] = useState(squarest(24));
  const ps = pairs(n), fs = factors(n);
  const [a, b] = ps[Math.min(pick, ps.length - 1)];
  const setNumber = (m: number) => { setN(m); setPick(squarest(m)); };
  const tile = tileSize(b), W = b * tile, H = a * tile;
  const t = (k: keyof typeof T) => T[k][lang];
  const sep = lang === 'en' ? ', ' : '、';
  const list = { ja: `${n} の約数：${fs.join(sep)}（${fs.length}個）`, en: `Factors of ${n}: ${fs.join(sep)} (${fs.length})`, zh: `${n} 的因数：${fs.join(sep)}（共${fs.length}个）` }[lang];
  let note = '';
  if (n === 1) note = { ja: '1 の約数は 1 だけ（1個）', en: 'The only factor of 1 is 1 (1 factor)', zh: '1 的因数只有 1（1个）' }[lang];
  else if (ps.length === 1) note = { ja: `1 と ${n} のほかに約数はありません（1列にしかならべられません）`, en: `There are no factors other than 1 and ${n} (the tiles only make a single row)`, zh: `除了 1 和 ${n} 没有别的因数（只能摆成一排）` }[lang];
  else if (a === b) note = { ja: `${a}×${a}（同じ数の組なので、${a} は1回だけ数える）`, en: `${a}×${a} (a pair of the same number, so ${a} is counted once)`, zh: `${a}×${a}（是相同的数，${a} 只数一次）` }[lang];
  return (
    <Card lang={lang} title={t('title')}>
      <div className={f.svgWrap}>
        <svg viewBox={`-2 -2 ${Math.max(W, 40) + 4} ${H + 4}`} width={Math.max(W, 40) + 4} style={{ maxWidth: '100%' }} role="img"
          aria-label={`${n} = ${a} × ${b}`}>
          <rect x={0} y={0} width={W} height={H} className={f.fSoft} style={{ fillOpacity: 0.3 }} />
          {Array.from({ length: b - 1 }, (_, i) => <line key={`c${i}`} x1={(i + 1) * tile} x2={(i + 1) * tile} y1={0} y2={H} className={f.sMuted} strokeWidth={tile < 8 ? 0.5 : 1} />)}
          {Array.from({ length: a - 1 }, (_, i) => <line key={`r${i}`} x1={0} x2={W} y1={(i + 1) * tile} y2={(i + 1) * tile} className={f.sMuted} strokeWidth={tile < 8 ? 0.5 : 1} />)}
          <rect x={0} y={0} width={W} height={H} className={f.sAccent} strokeWidth={2} />
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{n} = {a} × {b}</span>
        <span className={f.line}>{list}</span>
        {note && <span className={f.line}>{note}</span>}
      </p>
      <div role="group" aria-label={t('pairs')} style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: '.5rem' }}>
        {ps.map(([x, y], i) => <button key={x} type="button" className={f.button} aria-pressed={i === pick} onClick={() => setPick(i)}>{x}×{y}</button>)}
      </div>
      <Pm label={t('n')} text={String(n)} canDec={n > 1} canInc={n < 60} onDec={() => setNumber(n - 1)} onInc={() => setNumber(n + 1)} />
      <div className={f.row}>
        {[16, 45].map(m => <button key={m} type="button" className={f.button} aria-pressed={n === m} onClick={() => setNumber(m)}>n = {m}</button>)}
      </div>
    </Card>
  );
}

export const demos: LessonDemos = {
  'rectangles': Rectangles,
};
