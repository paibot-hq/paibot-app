import { useId, useState, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { CELLS, EVENTS, EVENT_KEYS, counts, over36, type EventKey } from './probability-math';

// combinatorics/probability's demo. dice-grid (step 4): the 36 outcomes of a big and a small die as a 6 × 6 grid, two
// events A and B hatched on it, n(A ∪ B) = n(A) + n(B) − n(A ∩ B), and the complement of A on request.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
const BADGE = { ja: '動かして体感', en: 'Try it', zh: '动手试试' };
function Card({ lang, title, children }: { lang: Lang; title: string; children: ReactNode }) {
  return <section className={demoStyles.card} aria-label={title}>
    <div className={demoStyles.head}><span className={demoStyles.badge}>{BADGE[lang]}</span><h3>{title}</h3></div>
    {children}
  </section>;
}

const EVENT_NAMES: Record<EventKey, Record<Lang, string>> = {
  sum7: { ja: '和が 7', en: 'Sum is 7', zh: '和为 7' },
  sum10: { ja: '和が 10 以上', en: 'Sum is 10 or more', zh: '和为 10 以上' },
  doubles: { ja: 'ぞろ目', en: 'Doubles', zh: '点数相同' },
  six: { ja: '少なくとも一方が 6', en: 'At least one 6', zh: '至少一个是 6' },
  bigEven: { ja: '大の目が偶数', en: 'Big die even', zh: '大骰子是偶数' },
  prod6: { ja: '目の積が 6 以下', en: 'Product 6 or less', zh: '点数之积不大于 6' },
};
const T = {
  title: { ja: '「A または B」を 36 マスで数える', en: 'Count "A or B" on the 36 outcomes', zh: '在 36 格中数“A 或 B”' },
  big: { ja: '大の目', en: 'Big die', zh: '大骰子' },
  small: { ja: '小の目', en: 'Small die', zh: '小骰子' },
  exclusive: { ja: '排反なので P(A ∪ B) = P(A) + P(B)', en: 'Mutually exclusive, so P(A ∪ B) = P(A) + P(B)', zh: '互斥，所以 P(A ∪ B) = P(A) + P(B)' },
  complement: { ja: 'A の余事象', en: 'Complement of A', zh: 'A 的对立事件' },
};

const C = 44, L = 26, TOP = 22;

function DiceGrid() {
  const lang = useLang();
  const uid = useId().replace(/:/g, '');
  const [a, setA] = useState<EventKey>('sum10');
  const [b, setB] = useState<EventKey>('doubles');
  const [comp, setComp] = useState(false);
  const k = counts(a, b);
  const W = L + 6 * C + 2, H = TOP + 6 * C + 2;

  const picker = (which: 'A' | 'B', value: EventKey, set: (e: EventKey) => void) => (
    <div role="group" aria-label={which} style={{ display: 'grid', gridTemplateColumns: 'auto 1fr 1fr', gap: '.3rem', alignItems: 'center' }}>
      <b style={{ gridRow: 'span 3', color: which === 'A' ? 'var(--accent)' : 'var(--success)', padding: '0 .3rem' }}>{which}</b>
      {EVENT_KEYS.map(e => <button key={e} type="button" className={f.button} style={{ minHeight: 40 }} aria-pressed={value === e} onClick={() => set(e)}>{EVENT_NAMES[e][lang]}</button>)}
    </div>
  );

  const complement = 36 - k.a;
  return (
    <Card lang={lang} title={T.title[lang]}>
      {picker('A', a, setA)}
      <div className={f.svgWrap}>
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ maxWidth: W }} role="img"
          aria-label={`n(A) = ${k.a}, n(B) = ${k.b}, n(A ∩ B) = ${k.both}`}>
          <defs>
            <pattern id={`${uid}a`} width={8} height={8} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1={0} y1={0} x2={0} y2={8} style={{ stroke: 'var(--accent)', strokeWidth: 3 }} />
            </pattern>
            <pattern id={`${uid}b`} width={8} height={8} patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
              <line x1={0} y1={0} x2={0} y2={8} style={{ stroke: 'var(--success)', strokeWidth: 3 }} />
            </pattern>
          </defs>
          <text x={L + 3 * C} y={12} textAnchor="middle" className={f.tMuted} style={{ fontSize: 11 }}>{T.big[lang]} →</text>
          <text x={10} y={TOP + 3 * C} textAnchor="middle" className={f.tMuted} style={{ fontSize: 11 }} transform={`rotate(-90 10 ${TOP + 3 * C})`}>{T.small[lang]} →</text>
          {CELLS.map(({ big, small }) => {
            const x = L + (big - 1) * C, y = TOP + (small - 1) * C;
            const inA = EVENTS[a](big, small), inB = EVENTS[b](big, small);
            const both = inA && inB;
            return <g key={`${big}${small}`}>
              <rect x={x + 1} y={y + 1} width={C - 2} height={C - 2} rx={3}
                style={{ fill: comp && !inA ? 'color-mix(in srgb, var(--muted) 45%, transparent)' : 'transparent', stroke: both && !comp ? 'var(--text)' : 'var(--line)', strokeWidth: both && !comp ? 2.5 : 1 }} />
              {inA && <rect x={x + 2} y={y + 2} width={C - 4} height={C - 4} fill={`url(#${uid}a)`} opacity={0.55} />}
              {inB && <rect x={x + 2} y={y + 2} width={C - 4} height={C - 4} fill={`url(#${uid}b)`} opacity={comp ? 0.15 : 0.55} />}
              <text x={x + C / 2} y={y + C / 2 + 4} textAnchor="middle" className={f.tText} style={{ fontSize: 10, paintOrder: 'stroke', stroke: 'var(--bg)', strokeWidth: 3 }}>({big}, {small})</text>
            </g>;
          })}
        </svg>
      </div>
      {picker('B', b, setB)}
      <p className={f.readout} aria-live="polite">
        {comp ? <>
          <span className={f.line}>n(A) = {k.a}</span>
          <span className={f.line}>n(Ā) = 36 − n(A) = 36 − {k.a} = {complement}</span>
          <span className={f.big} style={{ fontSize: '1rem' }}>P(Ā) = 1 − P(A) = 1 − {k.a}/36 = {over36(complement)}</span>
        </> : <>
          <span className={f.line}>n(A) = {k.a}{lang === 'en' ? ', ' : '、'}n(B) = {k.b}{lang === 'en' ? ', ' : '、'}n(A ∩ B) = {k.both}</span>
          <span className={f.line}>n(A ∪ B) = n(A) + n(B) − n(A ∩ B) = {k.a} + {k.b} − {k.both} = {k.union}</span>
          <span className={f.big} style={{ fontSize: '1rem' }}>P(A ∪ B) = {over36(k.union)}</span>
          {k.both === 0 && <span className={f.line}>{T.exclusive[lang]}</span>}
        </>}
      </p>
      <label style={{ display: 'inline-flex', alignItems: 'center', gap: '.35rem', minHeight: 44 }}>
        <input type="checkbox" checked={comp} onChange={e => setComp(e.target.checked)} /> {T.complement[lang]}
      </label>
    </Card>
  );
}

export const demos: LessonDemos = {
  'dice-grid': () => <DiceGrid />,
};
