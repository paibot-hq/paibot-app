import { useState, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles as ds, figureStyles as f, useReducedMotion } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { clampN, divide } from './remainder-math';

// division-remainder/remainder's demo. groups (step 0): n dots in rows of b, each full row boxed (one bag), the dots that
// do not make a row on a last row in another colour (the remainder). Adding 1 at a time, the remainder grows to b − 1 and
// then the next dot completes a row: the remainder goes back to 0.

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
  title: { ja: 'わられる数を 1 ずつふやすと、あまりは？', en: 'What happens to the remainder as the dividend grows by 1?', zh: '被除数一次增加 1，余数会怎样？' },
  n: { ja: 'わられる数', en: 'Dividend', zh: '被除数' },
  b: { ja: 'わる数（1ふくろの数）', en: 'Divisor (per bag)', zh: '除数（每袋的个数）' },
};

const D = 16, G = 4, P = D + G, ROW = 22, LEFT = 4;

function Groups() {
  const lang = useLang();
  const reduced = useReducedMotion();
  const [b, setB] = useState(3), [n, setN] = useState(14);
  const { q, r } = divide(n, b);
  const t = (k: keyof typeof T) => T[k][lang];
  const W = LEFT + 9 * P + 12, H = (q + (r ? 1 : 0)) * ROW + (r ? 26 : 6);
  const dots = Array.from({ length: n }, (_, i) => {
    const row = Math.floor(i / b), col = i % b, rest = row >= q;
    return <circle key={i} cx={0} cy={0} r={D / 2} className={rest ? f.fOk : f.fAccent}
      style={{ transform: `translate(${LEFT + 4 + col * P + D / 2}px, ${3 + row * ROW + ROW / 2}px)`, transition: reduced ? undefined : 'transform .35s ease' }} />;
  });
  const restLabel = { ja: `あまり ${r} こ（${b} こより少ない）`, en: `${r} left over (fewer than ${b})`, zh: `余 ${r} 个（比 ${b} 个少）` }[lang];
  const main = r === 0
    ? { ja: `${n} ÷ ${b} = ${q}（わりきれる）`, en: `${n} ÷ ${b} = ${q} (divides evenly)`, zh: `${n} ÷ ${b} = ${q}（除尽）` }[lang]
    : { ja: `${n} ÷ ${b} = ${q} あまり ${r}`, en: `${n} ÷ ${b} = ${q} R ${r}`, zh: `${n} ÷ ${b} = ${q} 余 ${r}` }[lang];
  const check = { ja: `確かめ：${b} × ${q} + ${r} = ${n}`, en: `Check: ${b} × ${q} + ${r} = ${n}`, zh: `验算：${b} × ${q} + ${r} = ${n}` }[lang];
  const setDivisor = (nb: number) => { setB(nb); setN(clampN(n, nb)); };
  return (
    <Card lang={lang} title={t('title')}>
      <div className={f.svgWrap}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 300 }} role="img" aria-label={`${main}. ${check}`}>
          {Array.from({ length: q }, (_, row) => <rect key={row} x={LEFT} y={3 + row * ROW + 1} width={b * P + 4} height={ROW - 2} rx={6} className={f.sAccent} strokeWidth={1.5} />)}
          {dots}
          {r > 0 && <text x={LEFT} y={3 + (q + 1) * ROW + 16} className={f.tOk}>↑ {restLabel}</text>}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{main}</span>
        <span className={f.line}>{check}</span>
      </p>
      <Pm label={t('n')} text={String(n)} canDec={n > b} canInc={n < 10 * b - 1} onDec={() => setN(n - 1)} onInc={() => setN(n + 1)} />
      <label className={f.slider}>{t('n')}{lang === 'en' ? ': ' : '：'}<b>{n}</b>
        <input type="range" min={b} max={10 * b - 1} step={1} value={n} onChange={event => setN(Number(event.target.value))} />
      </label>
      <Pm label={t('b')} text={String(b)} canDec={b > 2} canInc={b < 9} onDec={() => setDivisor(b - 1)} onInc={() => setDivisor(b + 1)} />
      <div className={f.row}>
        {[[29, 9], [35, 5]].map(([x, y]) => <button key={x} type="button" className={f.button} aria-pressed={n === x && b === y}
          onClick={() => { setB(y); setN(x); }}>{x} ÷ {y}</button>)}
      </div>
    </Card>
  );
}

export const demos: LessonDemos = {
  'groups': Groups,
};
