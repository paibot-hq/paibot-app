import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles as ds, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import MathText from '../../math-text';
import type { LessonDemos } from '../index';
import { BASES, digitChar, digitsOf, maxValue, rebase, step, valueOf, weights } from './base-n-math';

// integers/base-n's demo. counter (step 1): a 5-digit number in base n, each digit with its place value above it. A
// digit's own ＋/− changes only that digit; "+1" and "−1" count, carrying into (or borrowing from) the next place, the
// places that changed lit for 0.6 s. The readout adds up digit × place value.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
const BADGE = { ja: '動かして体感', en: 'Try it', zh: '动手试试' };
function Card({ lang, title, children }: { lang: Lang; title: string; children: ReactNode }) {
  return <section className={ds.card} aria-label={title}>
    <div className={ds.head}><span className={ds.badge}>{BADGE[lang]}</span><h3>{title}</h3></div>{children}
  </section>;
}

const T = {
  title: { ja: 'n 集まると次の位へ（くり上がり）', en: 'Collect n, move to the next place (carrying)', zh: '满 n 进一位（进位）' },
  base: { ja: '基数', en: 'Base', zh: '基数' },
  max: { ja: '5けたで表せる最大の数です', en: 'This is the largest number 5 places can show', zh: '这是 5 位能表示的最大的数' },
  min: { ja: '0 より小さい数は扱いません', en: 'Numbers below 0 are not used here', zh: '这里不考虑比 0 小的数' },
  noFit: { ja: 'この値は5けたに入りません', en: 'This value does not fit in 5 places', zh: '这个值放不进 5 位' },
};
const placeLabel = (lang: Lang, w: number, up: boolean) => ({
  ja: `重み ${w} のけたを 1 ${up ? '増やす' : '減らす'}`,
  en: `Place worth ${w}: ${up ? 'add' : 'take away'} 1`,
  zh: `权 ${w} 的那一位${up ? '加' : '减'} 1`,
})[lang];
const PRESETS = [{ n: 10, v: 999, label: { ja: '10進法 999', en: 'Base 10: 999', zh: '十进制 999' } },
  { n: 16, v: 255, label: { ja: '16進法 FF', en: 'Base 16: FF', zh: '十六进制 FF' } },
  { n: 2, v: 15, label: { ja: '2進法 01111', en: 'Base 2: 01111', zh: '二进制 01111' } }];

function Counter() {
  const lang = useLang();
  const [n, setN] = useState(2);
  const [digits, setDigits] = useState([1, 0, 1, 1, 0]);
  const [lit, setLit] = useState<number[]>([]);
  const [note, setNote] = useState('');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const t = (k: keyof typeof T) => T[k][lang];
  const v = valueOf(digits, n), ws = weights(n);

  const count = (by: 1 | -1) => {
    const next = step(digits, n, by);
    if (!next) return;
    setDigits(next.digits); setNote('');
    setLit([...next.changed, digits.length - 1]);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setLit([]), 600);
  };
  const setDigit = (i: number, d: number) => { setDigits(digits.map((x, j) => (j === i ? d : x))); setLit([]); setNote(''); };
  const setBase = (n2: number) => {
    const r = rebase(digits, n, n2);
    setN(n2); setDigits(r.digits); setLit([]); setNote(r.fits ? '' : t('noFit'));
  };
  const load = (pn: number, pv: number) => { setN(pn); setDigits(digitsOf(pv, pn)); setLit([]); setNote(''); };

  const text = digits.map(digitChar).join('');
  const terms = digits.map((d, i) => `${digitChar(d)}${d >= 10 ? `(${d})` : ''}×${ws[i]}`).join(' + ');
  return (
    <Card lang={lang} title={t('title')}>
      <div className={f.row} role="group" aria-label={t('base')}>
        {BASES.map(b => <button key={b} type="button" className={f.button} aria-pressed={n === b} onClick={() => setBase(b)}>{b}</button>)}
      </div>
      <div role="group" aria-label={`${text} (${n})`} style={{ display: 'grid', gridTemplateColumns: 'repeat(5, minmax(0, 56px))', justifyContent: 'center', gap: 4 }}>
        {digits.map((d, i) => <div key={i} style={{ display: 'grid', gap: 4, justifyItems: 'stretch', textAlign: 'center' }}>
          <small style={{ color: 'var(--muted)', fontSize: 12, fontVariantNumeric: 'tabular-nums' }}>{ws[i]}</small>
          <button type="button" className={f.button} style={{ minWidth: 0, minHeight: 44, padding: 0 }} aria-label={placeLabel(lang, ws[i], true)} disabled={d >= n - 1} onClick={() => setDigit(i, d + 1)}>＋</button>
          <div style={{ border: '1px solid var(--line)', borderRadius: 8, padding: '.35rem 0', fontSize: '1.6rem', fontWeight: 700, fontVariantNumeric: 'tabular-nums',
            color: lit.includes(i) ? 'var(--accent)' : 'var(--text)', background: lit.includes(i) ? 'color-mix(in srgb, var(--accent) 14%, transparent)' : undefined }}>{digitChar(d)}</div>
          <button type="button" className={f.button} style={{ minWidth: 0, minHeight: 44, padding: 0 }} aria-label={placeLabel(lang, ws[i], false)} disabled={d <= 0} onClick={() => setDigit(i, d - 1)}>−</button>
        </div>)}
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}><MathText text={`$${text}_{(${n})} = ${v}_{(10)}$`} /></span>
        <span className={f.line} style={{ overflowWrap: 'anywhere' }}>{terms} = {v}</span>
        {v === maxValue(n) && <span className={f.line}>{t('max')}</span>}
        {v === 0 && <span className={f.line}>{t('min')}</span>}
        {note && <span className={f.warnLine}>{note}</span>}
      </p>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={v >= maxValue(n)} onClick={() => count(1)}>＋1</button>
        <button type="button" className={f.button} disabled={v <= 0} onClick={() => count(-1)}>−1</button>
      </div>
      <div className={f.row}>
        {PRESETS.map(p => <button key={p.n} type="button" className={f.button} aria-pressed={n === p.n && v === p.v} onClick={() => load(p.n, p.v)}>{p.label[lang]}</button>)}
      </div>
    </Card>
  );
}

export const demos: LessonDemos = {
  'counter': Counter,
};
