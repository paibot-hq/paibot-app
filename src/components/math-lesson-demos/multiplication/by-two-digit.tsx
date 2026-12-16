import { useState, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles as ds, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { columnRows, partials } from './by-two-digit-math';

// multiplication/by-two-digit's demo. area (step 1): a grid q rows tall and p columns wide (lines every 10), split into the
// tens part of q (top) and its ones part (bottom): p × q = p × (tens) + p × (ones). Beside it, the column method, its two
// rows in the two parts' colours.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
const BADGE = { ja: '動かして体感', en: 'Try it', zh: '动手试试' };
function Card({ lang, title, children }: { lang: Lang; title: string; children: ReactNode }) {
  return <section className={ds.card} aria-label={title}>
    <div className={ds.head}><span className={ds.badge}>{BADGE[lang]}</span><h3>{title}</h3></div>{children}
  </section>;
}

const T = {
  title: { ja: 'かける数を、十の位と一の位に分ける', en: 'Split the multiplier into tens and ones', zh: '把乘数分成十位和个位' },
  p: { ja: 'かけられる数（横）', en: 'Multiplicand (across)', zh: '被乘数（横）' },
  q: { ja: 'かける数（たて）', en: 'Multiplier (down)', zh: '乘数（竖）' },
};
const TOP = 'var(--accent)', BOTTOM = 'var(--success)';

function Area() {
  const lang = useLang();
  const [p, setP] = useState(24), [q, setQ] = useState(36);
  const { tens, ones, top, bottom, total } = partials(p, q);
  const { first, second } = columnRows(p, q);
  const s = 260 / Math.max(p, q), X0 = 10, Y0 = 8;
  const w = p * s, hTop = tens * s, hBot = ones * s;
  const narrow = w < 120, thin = hBot < 20;
  const W = 300, H = Y0 + q * s + (ones && thin && !narrow ? 24 : 6);
  const t = (k: keyof typeof T) => T[k][lang];
  const ok = (v: number) => v >= 11 && v <= 99;
  const topLabel = `${p} × ${tens} = ${top}`, botLabel = `${p} × ${ones} = ${bottom}`;

  // The labels: inside each part, or (a part too narrow or too thin) outside it with a thin line to it.
  const labels = [];
  if (narrow) {
    const ly1 = Y0 + hTop / 2, ly2 = Math.max(ly1 + 24, Y0 + hTop + hBot / 2);
    labels.push(<g key="t"><line x1={X0 + w} x2={X0 + w + 12} y1={ly1} y2={ly1} className={f.sMuted} /><text x={X0 + w + 15} y={ly1 + 4} style={{ fill: TOP, fontSize: 13, fontWeight: 700 }}>{topLabel}</text></g>);
    if (ones) labels.push(<g key="b"><line x1={X0 + w} x2={X0 + w + 12} y1={Y0 + hTop + hBot / 2} y2={ly2} className={f.sMuted} /><text x={X0 + w + 15} y={ly2 + 4} style={{ fill: BOTTOM, fontSize: 13, fontWeight: 700 }}>{botLabel}</text></g>);
  } else {
    labels.push(<text key="t" x={X0 + w / 2} y={Y0 + hTop / 2 + 5} textAnchor="middle" style={{ fill: TOP, fontSize: 14, fontWeight: 700 }}>{topLabel}</text>);
    if (ones) labels.push(thin
      ? <g key="b"><line x1={X0 + 24} x2={X0 + 24} y1={Y0 + hTop + hBot / 2} y2={Y0 + q * s + 8} className={f.sMuted} /><text x={X0 + 28} y={Y0 + q * s + 19} style={{ fill: BOTTOM, fontSize: 13, fontWeight: 700 }}>{botLabel}</text></g>
      : <text key="b" x={X0 + w / 2} y={Y0 + hTop + hBot / 2 + 5} textAnchor="middle" style={{ fill: BOTTOM, fontSize: 14, fontWeight: 700 }}>{botLabel}</text>);
  }

  // The column method, digits right-aligned at x = 100, 14px apart.
  const col = (text: string, y: number, color?: string, zero?: boolean) => [...text].reverse().map((ch, i) =>
    <text key={`${y}-${i}`} x={100 - (i + (zero ? 1 : 0)) * 14} y={y} textAnchor="middle" style={{ fill: color ?? 'var(--text)', fontSize: 17, fontWeight: color ? 700 : 400 }}>{ch}</text>);
  const column = <svg viewBox="0 0 112 140" width={112} role="img" aria-label={`${p} × ${q}: ${first} + ${second}0 = ${total}`}>
    {col(String(p), 20)}
    <text x={100 - 3 * 14} y={42} textAnchor="middle" className={f.tText} style={{ fontSize: 17 }}>×</text>
    {col(String(q), 42)}
    <line x1={30} x2={110} y1={50} y2={50} className={f.sText} strokeWidth={1.5} />
    {col(String(first), 70, BOTTOM)}
    {col(String(second), 92, TOP, true)}
    <text x={100} y={92} textAnchor="middle" className={f.tMuted} style={{ fontSize: 12 }}>0</text>
    <line x1={30} x2={110} y1={100} y2={100} className={f.sText} strokeWidth={1.5} />
    {col(String(total), 122)}
  </svg>;

  const step = (of: 'p' | 'q', d: number) => {
    const v = (of === 'p' ? p : q) + d;
    return <button key={d} type="button" className={f.button} aria-label={`${of === 'p' ? p : q} ${d > 0 ? '+' : '−'}${Math.abs(d)}`} disabled={!ok(v)}
      onClick={() => (of === 'p' ? setP(v) : setQ(v))}>{d > 0 ? `＋${d}` : `−${-d}`}</button>;
  };
  const row = (of: 'p' | 'q') => <div className={f.row} style={{ alignItems: 'center', flexWrap: 'nowrap', gap: '.3rem' }}>
    <span style={{ flex: 1, fontSize: '.85rem' }}>{t(of)} <b>{of === 'p' ? p : q}</b></span>
    {[-10, -1, 1, 10].map(d => step(of, d))}
  </div>;

  return (
    <Card lang={lang} title={t('title')}>
      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', justifyContent: 'center', gap: '.6rem' }}>
        <svg viewBox={`0 0 ${W} ${H}`} width="100%" style={{ maxWidth: 360, flex: '1 1 240px' }} role="img"
          aria-label={`${q} × ${p}: ${topLabel}, ${ones ? botLabel : ''}`}>
          <rect x={X0} y={Y0} width={w} height={hTop} style={{ fill: TOP, fillOpacity: 0.18 }} />
          {ones > 0 && <rect x={X0} y={Y0 + hTop} width={w} height={hBot} style={{ fill: BOTTOM, fillOpacity: 0.25 }} />}
          {Array.from({ length: Math.floor((p - 1) / 10) }, (_, i) => <line key={`v${i}`} x1={X0 + (i + 1) * 10 * s} x2={X0 + (i + 1) * 10 * s} y1={Y0} y2={Y0 + q * s} className={f.sLine} />)}
          {Array.from({ length: Math.floor((q - 1) / 10) }, (_, i) => <line key={`h${i}`} x1={X0} x2={X0 + w} y1={Y0 + (i + 1) * 10 * s} y2={Y0 + (i + 1) * 10 * s} className={f.sLine} />)}
          <rect x={X0} y={Y0} width={w} height={q * s} className={f.sText} strokeWidth={1.5} />
          {ones > 0 && <line x1={X0 - 4} x2={X0 + w + 4} y1={Y0 + hTop} y2={Y0 + hTop} className={f.sText} strokeWidth={2.5} />}
          {ones > 0 && hBot < 6 && <polygon points={`${X0 - 2},${Y0 + hTop + hBot / 2} ${X0 - 9},${Y0 + hTop + hBot / 2 - 4} ${X0 - 9},${Y0 + hTop + hBot / 2 + 4}`} style={{ fill: BOTTOM }} />}
          {labels}
        </svg>
        {column}
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{ones ? `${p} × ${q} = ${top} + ${bottom} = ${total}` : `${p} × ${q} = ${total}`}</span>
        {!ones && <span className={f.line}>{{ ja: `一の位が 0 なので 1行目は 0。${p} × ${tens / 10} を 10 倍した数が答え`, en: `The ones digit is 0, so the first row is 0: the answer is ${p} × ${tens / 10} times 10`, zh: `个位是 0，所以第 1 行是 0。${p} × ${tens / 10} 的 10 倍就是答案` }[lang]}</span>}
        <span className={f.line}>{{ ja: `たて ${q} 行 × 横 ${p} 列のます目（線は 10 ごと）`, en: `A grid of ${q} rows × ${p} columns (a line every 10)`, zh: `竖 ${q} 行 × 横 ${p} 列的方格（每 10 格一条线）` }[lang]}</span>
      </p>
      {row('p')}
      {row('q')}
      <div className={f.row}>
        {[[35, 42], [19, 50]].map(([x, y]) => <button key={x} type="button" className={f.button} aria-pressed={p === x && q === y}
          onClick={() => { setP(x); setQ(y); }}>{x} × {y}</button>)}
      </div>
    </Card>
  );
}

export const demos: LessonDemos = {
  'area': Area,
};
