import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { N, PARTITION_START, START, classes, laws, size, symmetrize, withDiagonal, type Rel } from './equivalence-math';

// mapping/equivalence's demos: a relation R on A = {1, 2, 3, 4} as a grid of ordered pairs (tap a cell to put it in or
// take it out) and as a diagram of four points. relation (step 2): the three laws, each with its first counterexample,
// and the classes of an equivalence relation. relation:partition (step 5): starts as an equivalence relation, and adds
// that the squares of the class sizes add up to |R|.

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
  title: { ja: '関係 R をマス目と図で見る', en: 'A relation R as a grid and a diagram', zh: '用方格和图看关系 R' },
  partTitle: { ja: '同値類と R の要素数', en: 'Equivalence classes and the size of R', zh: '等价类与 R 的元素个数' },
  holds: { ja: '成り立つ', en: 'holds', zh: '成立' },
  fails: { ja: '成り立たない', en: 'fails', zh: '不成立' },
  reflexive: { ja: '反射律', en: 'Reflexive', zh: '自反性' },
  symmetric: { ja: '対称律', en: 'Symmetric', zh: '对称性' },
  transitive: { ja: '推移律', en: 'Transitive', zh: '传递性' },
  missing: (lang: Lang, p: string) => ({ ja: `${p} がない`, en: `${p} is missing`, zh: `没有 ${p}` })[lang],
  but: (lang: Lang, have: string, miss: string) => ({ ja: `${have} はあるが ${miss} がない`, en: `${have} is in R but ${miss} is not`, zh: `有 ${have}，但没有 ${miss}` })[lang],
  and: { ja: ' と ', en: ' and ', zh: ' 和 ' },
  equivalence: { ja: '同値関係', en: 'An equivalence relation', zh: '是等价关系' },
  notEq: { ja: '同値関係ではない', en: 'Not an equivalence relation', zh: '不是等价关系' },
  classes: { ja: '同値類', en: 'Classes', zh: '等价类' },
  squares: (lang: Lang, sum: string, total: number) => ({
    ja: `同値類の要素数の2乗の和 = ${sum} = ${total} = R の要素数`,
    en: `Sum of the squares of the class sizes = ${sum} = ${total} = the number of pairs in R`,
    zh: `各等价类元素个数的平方和 = ${sum} = ${total} = R 的元素个数`,
  })[lang],
  count: (lang: Lang, n: number) => ({ ja: `R の要素数 = ${n}`, en: `Pairs in R = ${n}`, zh: `R 的元素个数 = ${n}` })[lang],
  clear: { ja: 'すべて消す', en: 'Clear all', zh: '全部清除' },
  diag: { ja: '反射律の分を足す', en: 'Add the diagonal', zh: '补上对角线' },
  sym: { ja: '対称にする', en: 'Make symmetric', zh: '使之对称' },
  how: { ja: 'マスをタップすると、その順序対を R に入れたり外したりできます（行が a、列が b）。', en: 'Tap a cell to put that ordered pair in R or take it out (row a, column b).', zh: '点按方格，可以把该有序对放入 R 或从 R 中去掉（行为 a，列为 b）。' },
};

const CLASS_COLORS = ['var(--accent)', 'var(--success)', 'color-mix(in srgb, var(--error) 70%, var(--accent))', 'var(--muted)'];
const pair = (a: number, b: number) => `(${a}, ${b})`;
const CELL = 40;
// The four points of the diagram: 1 2 on top, 4 3 below.
const PTS = [[90, 50], [250, 50], [250, 170], [90, 170]];

function Relation({ partition }: { partition: boolean }) {
  const lang = useLang();
  const [rel, setRel] = useState<Rel>(partition ? PARTITION_START : START);
  const L = laws(rel);
  const cls = L.equivalence ? classes(rel) : null;
  const colorOf = (p: number) => (cls ? CLASS_COLORS[cls.findIndex(c => c.includes(p + 1))] : 'var(--text)');
  const sep = lang === 'en' ? ': ' : '：';
  const paren = (s: string) => (lang === 'en' ? ` (${s})` : `（${s}）`);
  const toggle = (a: number, b: number) => setRel(r => r.map((row, i) => row.map((v, j) => (i === a && j === b ? !v : v))));
  const keyed = (a: number, b: number) => (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(a, b); } };

  const lines = [
    `${T.reflexive[lang]}${sep}${L.reflexive === null ? T.holds[lang] : T.fails[lang] + paren(T.missing(lang, pair(L.reflexive, L.reflexive)))}`,
    `${T.symmetric[lang]}${sep}${L.symmetric === null ? T.holds[lang] : T.fails[lang] + paren(T.but(lang, pair(...L.symmetric), pair(L.symmetric[1], L.symmetric[0])))}`,
    `${T.transitive[lang]}${sep}${L.transitive === null ? T.holds[lang] : T.fails[lang] + paren(T.but(lang,
      pair(L.transitive[0], L.transitive[1]) + T.and[lang] + pair(L.transitive[1], L.transitive[2]), pair(L.transitive[0], L.transitive[2])))}`,
  ];
  const ok = [L.reflexive === null, L.symmetric === null, L.transitive === null];

  // The diagram: a loop for (a, a), one two-headed line for (a, b) and (b, a), an arrow for (a, b) alone.
  const head = (x2: number, y2: number, ux: number, uy: number, key: string) => {
    const hx = x2 - ux * 10, hy = y2 - uy * 10;
    return <path key={key} d={`M ${x2} ${y2} L ${hx - uy * 5} ${hy + ux * 5} L ${hx + uy * 5} ${hy - ux * 5} Z`} style={{ fill: 'var(--text)' }} />;
  };
  const edges: ReactNode[] = [];
  for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) {
    const ab = rel[a][b], ba = rel[b][a];
    if (!ab && !ba) continue;
    const [x1, y1] = PTS[a], [x2, y2] = PTS[b];
    const len = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / len, uy = (y2 - y1) / len;
    const sx = x1 + ux * 16, sy = y1 + uy * 16, ex = x2 - ux * 16, ey = y2 - uy * 16;
    edges.push(<line key={`l${a}${b}`} x1={sx} y1={sy} x2={ex} y2={ey} className={f.sText} strokeWidth={1.6} />);
    if (ab) edges.push(head(ex, ey, ux, uy, `h${a}${b}`));
    if (ba) edges.push(head(sx, sy, -ux, -uy, `h${b}${a}`));
  }
  const loops = PTS.map(([x, y], a) => {
    if (!rel[a][a]) return null;
    const up = y < 100;
    const cy = up ? y - 21 : y + 21;
    return <circle key={`o${a}`} cx={x} cy={cy} r={10} fill="none" className={f.sText} strokeWidth={1.6} />;
  });

  const squares = cls ? cls.map(c => c.length * c.length).join(' + ') : '';

  return (
    <Card lang={lang} title={partition ? T.partTitle[lang] : T.title[lang]}>
      <div className={f.svgWrap}>
        <svg width={CELL * 5} height={CELL * 5} viewBox={`0 0 ${CELL * 5} ${CELL * 5}`} role="group" aria-label="R">
          <text x={CELL / 2} y={CELL / 2 + 5} textAnchor="middle" className={f.tMuted}>a\b</text>
          {Array.from({ length: N }, (_, i) => <g key={`h${i}`}>
            <text x={CELL * (i + 1.5)} y={CELL / 2 + 5} textAnchor="middle" className={f.tText} fontWeight={700}>{i + 1}</text>
            <text x={CELL / 2} y={CELL * (i + 1.5) + 5} textAnchor="middle" className={f.tText} fontWeight={700}>{i + 1}</text>
          </g>)}
          {rel.map((row, a) => row.map((v, b) => <g key={`${a}${b}`} role="button" tabIndex={0} aria-pressed={v} aria-label={pair(a + 1, b + 1)}
            style={{ cursor: 'pointer' }} onClick={() => toggle(a, b)} onKeyDown={keyed(a, b)}>
            <rect x={CELL * (b + 1) + 1} y={CELL * (a + 1) + 1} width={CELL - 2} height={CELL - 2} rx={4}
              style={{ fill: v ? (cls ? colorOf(a) : 'var(--accent)') : 'transparent', fillOpacity: v ? 0.55 : 1, stroke: 'var(--muted)', strokeWidth: 1 }} />
            {a === b && !v && <circle cx={CELL * (b + 1.5)} cy={CELL * (a + 1.5)} r={2} style={{ fill: 'var(--muted)' }} />}
          </g>))}
        </svg>
      </div>
      <p className={f.readout}>{T.how[lang]}</p>
      <div className={f.svgWrap}>
        <svg width={340} height={220} viewBox="0 0 340 220" role="img"
          aria-label={`R = {${rel.flatMap((row, a) => row.flatMap((v, b) => (v ? [pair(a + 1, b + 1)] : []))).join(', ')}}`}>
          {loops}
          {edges}
          {PTS.map(([x, y], a) => <g key={`p${a}`}>
            <circle cx={x} cy={y} r={14} style={{ fill: colorOf(a), fillOpacity: cls ? 0.35 : 0.08, stroke: colorOf(a), strokeWidth: 2 }} />
            <text x={x} y={y + 5} textAnchor="middle" className={f.tText} fontWeight={700}>{a + 1}</text>
          </g>)}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        {lines.map((l, i) => <span key={i} className={ok[i] ? f.line : f.warnLine}>{l}</span>)}
        <span className={f.big}>{L.equivalence ? T.equivalence[lang] : T.notEq[lang]}</span>
        {cls && <span className={f.line}>{T.classes[lang]}{sep}{cls.map((c, i) => <span key={i} style={{ color: CLASS_COLORS[i], fontWeight: 700 }}>{i ? ', ' : ''}{`{${c.join(', ')}}`}</span>)}</span>}
        {partition && (cls ? <span className={f.line}>{T.squares(lang, squares, size(rel))}</span> : <span className={f.line}>{T.count(lang, size(rel))}</span>)}
      </p>
      <div className={f.row}>
        <button type="button" className={f.button} onClick={() => setRel(r => r.map(row => row.map(() => false)))}>{T.clear[lang]}</button>
        <button type="button" className={f.button} onClick={() => setRel(withDiagonal)}>{T.diag[lang]}</button>
        <button type="button" className={f.button} onClick={() => setRel(symmetrize)}>{T.sym[lang]}</button>
      </div>
    </Card>
  );
}

export const demos: LessonDemos = {
  'relation': () => <Relation partition={false} />,
  'relation:partition': () => <Relation partition />,
};
