import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { MAX, MIN, judge, resizeX, resizeY, yName } from './injective-math';

// mapping/injective's demos: a map f from X = {1, …} to Y = {a, …} as arrows. arrows (step 1): tap an x, then a y, to
// move its arrow; two arrows into one y (red) break injectivity, a y with none (hollow) breaks surjectivity.
// arrows:counts (step 5): the same, from |X| > |Y|, with the counts and what they rule out to the fore.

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
  title: { ja: '矢印で写像の単射・全射を確かめる', en: 'Injective and surjective maps as arrows', zh: '用箭头检验映射的单射、满射' },
  countsTitle: { ja: '要素の数で決まること', en: 'What the counts decide', zh: '由元素个数决定的事' },
  yes: { ja: 'はい', en: 'yes', zh: '是' },
  no: { ja: 'いいえ', en: 'no', zh: '否' },
  injective: { ja: '単射', en: 'Injective', zh: '单射' },
  surjective: { ja: '全射', en: 'Surjective', zh: '满射' },
  verdictLabel: { ja: '判定', en: 'Verdict', zh: '判定' },
  missed: (lang: Lang, y: string) => ({ ja: `${y} に来る要素がない`, en: `nothing maps to ${y}`, zh: `没有元素对应到 ${y}` })[lang],
  verdicts: {
    inj: { ja: '単射であるが全射ではない', en: 'Injective but not surjective', zh: '是单射但不是满射' },
    sur: { ja: '全射であるが単射ではない', en: 'Surjective but not injective', zh: '是满射但不是单射' },
    bij: { ja: '全単射', en: 'Bijective (injective and surjective)', zh: '是双射（既单射又满射）' },
    neither: { ja: '単射でも全射でもない', en: 'Neither injective nor surjective', zh: '既不是单射也不是满射' },
  },
  noInj: { ja: '要素の数から、単射にはなれない', en: 'From the counts, it cannot be injective', zh: '由元素个数可知，不可能是单射' },
  noSur: { ja: '要素の数から、全射にはなれない', en: 'From the counts, it cannot be surjective', zh: '由元素个数可知，不可能是满射' },
  same: {
    ja: '個数が同じなので、単射と全射は同時に成り立つか、同時に成り立たない',
    en: 'With equal counts, injective and surjective hold together or fail together',
    zh: '个数相同，所以单射和满射要么同时成立，要么同时不成立',
  },
  inverse: { ja: '逆写像を見る', en: 'Show the inverse', zh: '看逆映射' },
  back: { ja: 'もとの f に戻す', en: 'Back to f', zh: '回到 f' },
  how: { ja: 'X の丸をタップして選び、Y の丸をタップすると、矢印の行き先が変わります。', en: 'Tap a circle in X to pick it, then a circle in Y to move its arrow.', zh: '先点按 X 中的圆选中，再点按 Y 中的圆，箭头的去向就会改变。' },
  picked: (lang: Lang, x: number) => ({ ja: `${x} を選択中：行き先の Y をタップ`, en: `${x} picked: tap where in Y it goes`, zh: `已选中 ${x}：点按 Y 中的去向` })[lang],
  sizeX: { ja: 'X の要素の数', en: 'Elements of X', zh: 'X 的元素个数' },
  sizeY: { ja: 'Y の要素の数', en: 'Elements of Y', zh: 'Y 的元素个数' },
  less: (lang: Lang, s: string) => ({ ja: `${s}を1減らす`, en: `Decrease ${s} by 1`, zh: `${s}减 1` })[lang],
  more: (lang: Lang, s: string) => ({ ja: `${s}を1増やす`, en: `Increase ${s} by 1`, zh: `${s}加 1` })[lang],
};

const W = 360, CX = 80, CY = 280, R = 16, GAP = 44, TOP = 46;

function Arrows({ counts }: { counts: boolean }) {
  const lang = useLang();
  const [map, setMap] = useState<number[]>(counts ? [0, 1, 0] : [1, 0, 1]);
  const [ySize, setYSize] = useState(counts ? 2 : 3);
  const [picked, setPicked] = useState<number | null>(null);
  const [inverse, setInverse] = useState(false);
  const j = judge(map, ySize);
  const bij = j.injective && j.surjective;
  const showInverse = inverse && bij;
  const n = map.length;
  const rows = Math.max(n, ySize);
  const H = TOP + (rows - 1) * GAP + R + 20;
  const yAt = (i: number, count: number) => TOP + i * GAP + ((rows - count) * GAP) / 2;
  const sep = lang === 'en' ? ': ' : '：';
  const paren = (s: string) => (lang === 'en' ? ` (${s})` : `（${s}）`);

  const change = (next: number[], m = ySize) => { setMap(next); setYSize(m); setInverse(false); };
  const pickY = (y: number) => {
    if (picked === null) return;
    const next = map.slice(); next[picked] = y; change(next); setPicked(null);
  };
  const keyed = (act: () => void) => (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(); } };

  // An arrow from x to y (reversed for the inverse), stopping at the circles' edges, with its head drawn as a path.
  const arrow = (i: number, t: number) => {
    const red = j.clash !== null && j.into[t].length >= 2;
    let x1 = CX + R + 2, y1 = yAt(i, n), x2 = CY - R - 2, y2 = yAt(t, ySize);
    if (showInverse) [x1, y1, x2, y2] = [CY - R - 2, y2, CX + R + 2, y1];
    const len = Math.hypot(x2 - x1, y2 - y1), ux = (x2 - x1) / len, uy = (y2 - y1) / len;
    const hx = x2 - ux * 10, hy = y2 - uy * 10;
    const cls = red ? f.sError : f.sText;
    return <g key={i}>
      <line x1={x1} y1={y1} x2={hx} y2={hy} className={cls} strokeWidth={red ? 2.5 : 1.8} />
      <path d={`M ${x2} ${y2} L ${hx - uy * 5} ${hy + ux * 5} L ${hx + uy * 5} ${hy - ux * 5} Z`} style={{ fill: red ? 'var(--error)' : 'var(--text)' }} />
    </g>;
  };

  const verdict = bij ? 'bij' : j.injective ? 'inj' : j.surjective ? 'sur' : 'neither';
  const injLine = `${T.injective[lang]}${sep}${j.injective ? T.yes[lang] : T.no[lang] + paren(`${j.clash!.xs.map(x => `f(${x})`).join(' = ')} = ${yName(j.clash!.y)}`)}`;
  const surLine = `${T.surjective[lang]}${sep}${j.surjective ? T.yes[lang] : T.no[lang] + paren(T.missed(lang, yName(j.missed!)))}`;

  const sizeButtons = (label: string, value: number, set: (v: number) => void) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: '.4rem', fontWeight: counts ? 700 : undefined, fontSize: counts ? '1.05em' : undefined }}>
      <span style={{ minWidth: '7.5em' }}>{label} <b>{value}</b></span>
      <button type="button" className={f.button} aria-label={T.less(lang, label)} disabled={value <= MIN} onClick={() => set(value - 1)}>−</button>
      <button type="button" className={f.button} aria-label={T.more(lang, label)} disabled={value >= MAX} onClick={() => set(value + 1)}>＋</button>
    </div>
  );
  const sizes = <div className={f.row} style={{ flexDirection: 'column', alignItems: 'flex-start', gap: '.4rem' }}>
    {sizeButtons(T.sizeX[lang], n, v => { change(resizeX(map, v)); setPicked(null); })}
    {sizeButtons(T.sizeY[lang], ySize, v => { change(resizeY(map, v), v); })}
  </div>;

  return (
    <Card lang={lang} title={counts ? T.countsTitle[lang] : T.title[lang]}>
      {counts && sizes}
      <div className={f.svgWrap}>
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ maxWidth: W }} role="img" aria-label={`f: ${map.map((t, i) => `${i + 1} → ${yName(t)}`).join(', ')}`}>
          <text x={CX} y={18} textAnchor="middle" className={f.tText} fontWeight={700}>X</text>
          <text x={CY} y={18} textAnchor="middle" className={f.tText} fontWeight={700}>Y</text>
          <text x={(CX + CY) / 2} y={18} textAnchor="middle" className={f.tMuted}>{showInverse ? 'f⁻¹' : 'f'}</text>
          {map.map((t, i) => arrow(i, t))}
          {map.map((_, i) => {
            const sel = picked === i;
            return <g key={`x${i}`} role="button" tabIndex={0} aria-pressed={sel} aria-label={`X ${i + 1}`} style={{ cursor: 'pointer' }}
              onClick={() => setPicked(sel ? null : i)} onKeyDown={keyed(() => setPicked(sel ? null : i))}>
              <circle cx={CX} cy={yAt(i, n)} r={18} fill="transparent" />
              <circle cx={CX} cy={yAt(i, n)} r={R} style={{ fill: 'var(--accent)', fillOpacity: sel ? 0.45 : 0.15, stroke: 'var(--accent)', strokeWidth: sel ? 3 : 1.5 }} />
              <text x={CX} y={yAt(i, n) + 5} textAnchor="middle" className={f.tText}>{i + 1}</text>
            </g>;
          })}
          {Array.from({ length: ySize }, (_, t) => {
            const count = j.into[t].length, red = count >= 2, empty = count === 0;
            return <g key={`y${t}`} role="button" tabIndex={0} aria-label={`Y ${yName(t)}`} style={{ cursor: picked === null ? 'default' : 'pointer' }}
              onClick={() => pickY(t)} onKeyDown={keyed(() => pickY(t))}>
              <circle cx={CY} cy={yAt(t, ySize)} r={18} fill="transparent" />
              <circle cx={CY} cy={yAt(t, ySize)} r={R} style={empty ? { fill: 'var(--bg)', stroke: 'var(--muted)', strokeWidth: 1.5, strokeDasharray: '3 3' }
                : { fill: red ? 'var(--error)' : 'var(--success)', fillOpacity: red ? 0.3 : 0.18, stroke: red ? 'var(--error)' : 'var(--success)', strokeWidth: 1.5 }} />
              <text x={CY} y={yAt(t, ySize) + 5} textAnchor="middle" className={empty ? f.tMuted : red ? f.tError : f.tText}>{yName(t)}</text>
            </g>;
          })}
        </svg>
      </div>
      <p className={f.readout}>{picked === null ? T.how[lang] : T.picked(lang, picked + 1)}</p>
      <p className={f.readout} aria-live="polite">
        <span className={j.injective ? f.line : f.warnLine}>{injLine}</span>
        <span className={j.surjective ? f.line : f.warnLine}>{surLine}</span>
        <span className={f.big}>{T.verdictLabel[lang]}{sep}{T.verdicts[verdict][lang]}</span>
        {n > ySize && <span className={f.line} style={counts ? { fontWeight: 700 } : undefined}>{T.noInj[lang]}</span>}
        {n < ySize && <span className={f.line} style={counts ? { fontWeight: 700 } : undefined}>{T.noSur[lang]}</span>}
        {counts && n === ySize && <span className={f.line}>{T.same[lang]}</span>}
      </p>
      {bij && <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={showInverse} onClick={() => setInverse(!showInverse)}>{showInverse ? T.back[lang] : T.inverse[lang]}</button>
      </div>}
      {showInverse && <table style={{ borderCollapse: 'collapse', margin: '0 auto', fontVariantNumeric: 'tabular-nums' }}>
        <tbody>
          {Array.from({ length: ySize }, (_, t) => <tr key={t}>
            <td style={{ padding: '2px 10px' }}>f⁻¹({yName(t)})</td><td style={{ padding: '2px 10px' }}>= {j.into[t][0]}</td>
          </tr>)}
        </tbody>
      </table>}
      {!counts && sizes}
    </Card>
  );
}

export const demos: LessonDemos = {
  'arrows': () => <Arrows counts={false} />,
  'arrows:counts': () => <Arrows counts />,
};
