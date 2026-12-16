import { useState, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles as ds, figureStyles as f, useReducedMotion } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { repeated, turned } from './times-table-math';

// multiplication/times-table's demo. array (step 2): b rows of a dots (a × b); "turn 90°" turns the whole array into a
// rows of b (b × a), the count the same. Adding a row shows the new row in another colour (the answer grows by a).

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
  title: { ja: '並びを回しても、● の数は同じ', en: 'Turning the array does not change the number of dots', zh: '旋转排列，● 的个数不变' },
  a: { ja: 'かけられる数（1行の数）', en: 'Number in each row', zh: '被乘数（每行的个数）' },
  b: { ja: 'かける数（行の数）', en: 'Number of rows', zh: '乘数（行数）' },
  turn: { ja: '90° 回す', en: 'Turn 90°', zh: '旋转 90°' },
  back: { ja: 'もとの向きに戻す', en: 'Turn back', zh: '转回原来的方向' },
  same: { ja: '並べ方を変えても ● の数は同じ', en: 'Arranged differently, the number of dots is the same', zh: '排法变了，● 的个数还是一样' },
  square: { ja: '回しても同じ形です', en: 'Turned, it is the same shape', zh: '转过来还是同样的形状' },
};

const D = 18, GAP = 8, P = D + GAP, SIZE = 9 * D + 8 * GAP;

function DotArray() {
  const lang = useLang();
  const reduced = useReducedMotion();
  const [a, setA] = useState(3), [b, setB] = useState(5);
  const [turnedOn, setTurned] = useState(false);
  const [grew, setGrew] = useState(false);
  const t = (k: keyof typeof T) => T[k][lang];
  const set = (na: number, nb: number, growing = false) => { setA(na); setB(nb); setTurned(false); setGrew(growing); };

  const rows = turnedOn ? a : b, cols = turnedOn ? b : a;
  const ox = (SIZE - (cols * D + (cols - 1) * GAP)) / 2, oy = (SIZE - (rows * D + (rows - 1) * GAP)) / 2;
  const dots = [];
  for (let i = 0; i < b; i++) for (let j = 0; j < a; j++) {
    const at = turnedOn ? turned(i, j, b) : { row: i, col: j };
    const fresh = grew && !turnedOn && i === b - 1;
    dots.push(<circle key={`${i}-${j}`} cx={0} cy={0} r={D / 2} className={fresh ? f.fOk : f.fAccent}
      style={{ transform: `translate(${ox + at.col * P + D / 2}px, ${oy + at.row * P + D / 2}px)`, transition: reduced ? undefined : 'transform .6s ease' }} />);
  }

  let line: string;
  if (turnedOn) line = `${b} × ${a} = ${a * b}`;
  else if (b === 1) line = { ja: `${a} × 1 = ${a}（1つ分のまま）`, en: `${a} × 1 = ${a} (just one group)`, zh: `${a} × 1 = ${a}（就是 1 份）` }[lang];
  else if (a === 1) line = `1 × ${b} = ${repeated(1, b)} = ${b}`;
  else line = `${a} × ${b} = ${repeated(a, b)} = ${a * b}`;
  const note = turnedOn ? (a === b ? t('square') : t('same'))
    : grew && b > 1 ? { ja: `${a} × ${b - 1} = ${a * (b - 1)} に ${a} をたして ${a * b}（かける数が 1 ふえると、答えは ${a} ふえる）`,
      en: `${a} × ${b - 1} = ${a * (b - 1)}, plus ${a}, makes ${a * b} (one more row adds ${a})`,
      zh: `${a} × ${b - 1} = ${a * (b - 1)} 再加 ${a} 得 ${a * b}（乘数增加 1，积就增加 ${a}）` }[lang] : '';
  return (
    <Card lang={lang} title={t('title')}>
      <div className={f.svgWrap}>
        <svg viewBox={`-4 -4 ${SIZE + 8} ${SIZE + 8}`} width="100%" style={{ maxWidth: 300 }} role="img"
          aria-label={turnedOn ? `${a} × ${b} → ${b} × ${a} = ${a * b}` : `${a} × ${b} = ${a * b}`}>{dots}</svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{line}</span>
        {note && <span className={f.line}>{note}</span>}
      </p>
      <Pm label={t('a')} text={String(a)} canDec={a > 1} canInc={a < 9} onDec={() => set(a - 1, b)} onInc={() => set(a + 1, b)} />
      <Pm label={t('b')} text={String(b)} canDec={b > 1} canInc={b < 9} onDec={() => set(a, b - 1)} onInc={() => set(a, b + 1, true)} />
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={turnedOn} onClick={() => { setTurned(!turnedOn); setGrew(false); }}>{turnedOn ? t('back') : t('turn')}</button>
        {[[2, 8], [5, 6]].map(([x, y]) => <button key={x} type="button" className={f.button} aria-pressed={a === x && b === y && !turnedOn}
          onClick={() => set(x, y)}>{x} × {y}</button>)}
      </div>
    </Card>
  );
}

export const demos: LessonDemos = {
  'array': DotArray,
};
