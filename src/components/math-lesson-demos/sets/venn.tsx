import { useState, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles, figureStyles as f, useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { START, U_MAX, abRange, regions, setCount, uMin, type Counts } from './venn-math';

// sets/venn's demo. counts (step 1): a Venn diagram of fixed size whose four regions show their counts, set by four
// sliders (n(U), n(A), n(B), n(A∩B)) kept so that no region goes negative.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
const BADGE = { ja: '動かして体感', en: 'Try it', zh: '动手试试' };
function Card({ lang, title, children }: { lang: Lang; title: string; children: ReactNode }) {
  return <section className={demoStyles.card} aria-label={title}>
    <div className={demoStyles.head}><span className={demoStyles.badge}>{BADGE[lang]}</span><h3>{title}</h3></div>
    {children}
  </section>;
}

const T = {
  title: { ja: 'ベン図の4つの部分の人数', en: 'The counts in the four regions of a Venn diagram', zh: '韦恩图 4 个部分的人数' },
  onlyA: { ja: 'A だけ', en: 'only A', zh: '只在 A' },
  onlyB: { ja: 'B だけ', en: 'only B', zh: '只在 B' },
  both: { ja: '両方', en: 'both', zh: '两者都在' },
  neither: { ja: 'どちらでもない', en: 'neither', zh: '两者都不在' },
  area: { ja: '円の大きさは人数を表しません。', en: 'The size of a circle does not show the count.', zh: '圆的大小不表示人数。' },
  range: (lang: Lang, lo: number, hi: number) => ({ ja: `重なりは ${lo} 以上 ${hi} 以下`, en: `The overlap can be ${lo} to ${hi}`, zh: `重叠部分在 ${lo} 以上 ${hi} 以下` })[lang],
  empty: { ja: '共通部分は空集合', en: 'The intersection is the empty set', zh: '交集是空集' },
  aInB: { ja: 'A は B にふくまれる', en: 'A is contained in B', zh: 'A 包含于 B' },
  bInA: { ja: 'B は A にふくまれる', en: 'B is contained in A', zh: 'B 包含于 A' },
  equal: { ja: 'A と B は等しい', en: 'A and B are equal', zh: 'A 与 B 相等' },
  start: { ja: '冒頭の 30 人', en: 'The 30 at the start', zh: '开头的 30 人' },
  min: { ja: '重なり最小', en: 'Least overlap', zh: '重叠最小' },
  max: { ja: '重なり最大', en: 'Most overlap', zh: '重叠最大' },
  onlyOne: { ja: 'どちらか一方だけ', en: 'Exactly one', zh: '只在其中一个' },
};

function VennCounts() {
  const lang = useLang();
  const [c, setC] = useState<Counts>(START);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>(320);
  const r = regions(c), range = abRange(c), union = c.a + c.b - c.ab;
  const w = Math.min(360, Math.max(280, width)), h = 190;
  const R = 62, cy = 92, ca = w / 2 - 38, cb = w / 2 + 38;
  const note = c.ab === 0 ? T.empty[lang] : null;
  const contain = c.a >= 1 && c.b >= 1 && r.onlyA === 0 && r.onlyB === 0 ? T.equal[lang]
    : c.a >= 1 && c.b >= 1 && r.onlyA === 0 ? T.aInB[lang] : c.a >= 1 && c.b >= 1 && r.onlyB === 0 ? T.bInA[lang] : null;
  const colon = lang === 'en' ? ': ' : '：';
  const big = { fontSize: 24, fontWeight: 700 } as const;

  const slider = (key: keyof Counts, label: string, min: number, max: number) => (
    <label className={f.slider}>{label}{colon}<b>{c[key]}</b>
      <input type="range" min={min} max={max} step={1} value={c[key]} onChange={e => setC(setCount(c, key, Number(e.target.value)))} />
    </label>
  );
  const set = (ab: number) => setC({ ...c, ab });
  const summary = `n(A∪B) = ${union}`;

  return (
    <Card lang={lang} title={T.title[lang]}>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={`${T.onlyA[lang]} ${r.onlyA}, ${T.both[lang]} ${r.both}, ${T.onlyB[lang]} ${r.onlyB}, ${T.neither[lang]} ${r.neither}`}>
          <rect x={4} y={4} width={w - 8} height={h - 8} rx={6} className={f.sText} strokeWidth={1.5} />
          <text x={14} y={24} className={f.tText}>U</text>
          <circle cx={ca} cy={cy} r={R} className={f.fSoft} />
          <circle cx={cb} cy={cy} r={R} style={{ fill: 'var(--success)', fillOpacity: 0.12 }} />
          <circle cx={ca} cy={cy} r={R} className={f.sAccent} strokeWidth={2} />
          <circle cx={cb} cy={cy} r={R} className={f.sOk} strokeWidth={2} />
          <text x={ca - R + 6} y={cy - R + 12} className={f.tAccent}>A</text>
          <text x={cb + R - 16} y={cy - R + 12} className={f.tOk}>B</text>
          <text x={ca - 32} y={cy + 9} textAnchor="middle" className={f.tText} style={big}>{r.onlyA}</text>
          <text x={w / 2} y={cy + 9} textAnchor="middle" className={f.tText} style={big}>{r.both}</text>
          <text x={cb + 32} y={cy + 9} textAnchor="middle" className={f.tText} style={big}>{r.onlyB}</text>
          <text x={w - 18} y={h - 16} textAnchor="end" className={f.tText} style={big}>{r.neither}</text>
          <text x={w - 18} y={h - 44} textAnchor="end" className={f.tMuted}>{T.neither[lang]}</text>
        </svg>
      </div>
      <p className={f.readout}>{T.area[lang]}</p>
      <div className={f.readout} aria-live="polite">
        <span className={f.big}>n(A∪B) = n(A) + n(B) − n(A∩B) = {c.a} + {c.b} − {c.ab} = {union}</span>
        <span className={f.line}>{T.neither[lang]} = n(U) − n(A∪B) = {c.u} − {union} = {r.neither}</span>
        <span className={f.line}>{T.onlyOne[lang]} = {r.onlyA} + {r.onlyB} = {r.onlyA + r.onlyB}</span>
        <span className={f.line}>{r.onlyA} + {r.both} + {r.onlyB} + {r.neither} = n(U) = {c.u}</span>
        {(note || contain) && <span className={f.line} style={{ color: 'var(--accent)', fontWeight: 700 }}>{[note, contain].filter(Boolean).join(lang === 'en' ? '; ' : '。')}</span>}
      </div>
      <div style={{ display: 'grid', gap: '.3rem' }} aria-label={summary}>
        {slider('u', 'n(U)', uMin(c), U_MAX)}
        {slider('a', 'n(A)', 0, c.u)}
        {slider('b', 'n(B)', 0, c.u)}
        {slider('ab', 'n(A∩B)', range.lo, range.hi)}
        <span className={f.readout}>{T.range(lang, range.lo, range.hi)}</span>
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={c.u === START.u && c.a === START.a && c.b === START.b && c.ab === START.ab} onClick={() => setC(START)}>{T.start[lang]}</button>
        <button type="button" className={f.button} aria-pressed={c.ab === range.lo} onClick={() => set(range.lo)}>{T.min[lang]}</button>
        <button type="button" className={f.button} aria-pressed={c.ab === range.hi} onClick={() => set(range.hi)}>{T.max[lang]}</button>
      </div>
    </Card>
  );
}

export const demos: LessonDemos = {
  'counts': () => <VennCounts />,
};
