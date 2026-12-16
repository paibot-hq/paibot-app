import { useState, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { MAX, PRESETS, START, order, percents } from './pie-band-math';

// graphs/pie-band's demo. band-pie (step 1): four counts as a band graph and a pie chart cut in the same proportions,
// the largest first and "other" last; percentages rounded, and adjusted on the largest item when they miss 100.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };
const BADGE = { ja: '動かして体感', en: 'Try it', zh: '动手试试' };
function Card({ lang, title, children }: { lang: Lang; title: string; children: ReactNode }) {
  return <section className={demoStyles.card} aria-label={title}>
    <div className={demoStyles.head}><span className={demoStyles.badge}>{BADGE[lang]}</span><h3>{title}</h3></div>
    {children}
  </section>;
}

const NAMES = [
  { ja: 'おにごっこ', en: 'Tag', zh: '捉人游戏' },
  { ja: 'ドッジボール', en: 'Dodgeball', zh: '躲避球' },
  { ja: 'なわとび', en: 'Jump rope', zh: '跳绳' },
  { ja: 'その他', en: 'Other', zh: '其他' },
];
const T = {
  title: { ja: '帯グラフと円グラフを同じ割合で区切る', en: 'A band graph and a pie chart cut in the same proportions', zh: '百分比条形图和扇形统计图按相同比例分割' },
  people: (lang: Lang, n: number) => ({ ja: `${n} 人`, en: `${n}`, zh: `${n} 人` })[lang],
  total: (lang: Lang, n: number) => ({ ja: `全体 ${n} 人`, en: `${n} people in all`, zh: `总人数 ${n} 人` })[lang],
  sum: (lang: Lang, s: number) => ({ ja: `合計 ${s}%`, en: `Total ${s}%`, zh: `合计 ${s}%` })[lang],
  fix: (lang: Lang, s: number) => ({
    ja: `四捨五入のため合計が ${s}% になりました。いちばん大きい項目（同じ大きさなら先の項目）で調整して 100% にします`,
    en: `Rounding made the total ${s}%. Adjust the largest item (the earlier one if tied) to make 100%`,
    zh: `由于四舍五入，合计变成了 ${s}%。调整最大的一项（一样大时取前面的一项），使合计为 100%`,
  })[lang],
  less: (lang: Lang, name: string) => ({ ja: `${name}を1人減らす`, en: `One fewer for ${name}`, zh: `${name}减 1 人` })[lang],
  more: (lang: Lang, name: string) => ({ ja: `${name}を1人増やす`, en: `One more for ${name}`, zh: `${name}加 1 人` })[lang],
  under1: { ja: '（1% 未満）', en: ' (under 1%)', zh: '（不足 1%）' },
  presets: {
    start: { ja: 'はじめ', en: 'Start', zh: '初始' },
    over: { ja: '合計が 101% になる例', en: 'A total of 101%', zh: '合计为 101% 的例子' },
    three: { ja: '3つが同じ人数', en: 'Three the same', zh: '三项人数相同' },
  },
};

const COLORS = ['var(--accent)', 'var(--success)', 'color-mix(in srgb, var(--accent) 50%, var(--error))', 'var(--muted)'];
const W = 360, BX = 20, BW = 320, BH = 48, R = 90;
const SMALL = 8;
// A rough width of a label, to know whether it fits inside its part.
const textWidth = (s: string, size: number) => [...s].reduce((w, ch) => w + (ch.charCodeAt(0) > 255 ? size : size * 0.58), 0);

function BandPie() {
  const lang = useLang();
  const [counts, setCounts] = useState<number[]>([...START]);
  const p = percents(counts);
  const ord = order(counts);
  const single = ord.length === 1;
  const pctText = (i: number) => {
    const s = `${p.shown[i]}%${p.shown[i] === 0 ? T.under1[lang] : ''}`;
    return p.fixed === i ? `${s}${lang === 'en' ? ` (${p.adjusted[i]}%)` : `（${p.adjusted[i]}%）`}` : s;
  };
  const set = (i: number, d: number) => setCounts(c => c.map((v, j) => (j === i ? v + d : v)));

  // Band: parts left to right; a label that does not fit (or is under 8%) goes below with a short line, stepped by 16px.
  let acc = 0;
  const parts = ord.map(i => { const x = BX + (acc / p.total) * BW; acc += counts[i]; return { i, x, w: (counts[i] / p.total) * BW }; });
  let lastBelow = -Infinity, lastRow = 0;
  const bandLabels = parts.map(({ i, x, w }) => {
    const name = NAMES[i][lang], pct = pctText(i);
    const fits = p.shown[i] >= SMALL && Math.max(textWidth(name, 11), textWidth(pct, 12)) <= w - 4;
    if (single || fits) return { i, inside: true, cx: x + w / 2, row: 0 };
    const cx = x + w / 2;
    const row = cx - lastBelow < 70 ? (lastRow + 1) % 3 : 0;
    lastBelow = cx; lastRow = row;
    return { i, inside: false, cx, row };
  });
  const belowRows = Math.max(0, ...bandLabels.filter(l => !l.inside).map(l => l.row + 1));
  const bandTop = 10, pieTop = bandTop + BH + 16 + belowRows * 16 + (belowRows ? 18 : 0) + 30;
  const cx = W / 2, cy = pieTop + R;

  // Pie: from the top, clockwise.
  let start = 0;
  const pt = (a: number, r: number) => [cx + r * Math.sin(a * 2 * Math.PI), cy - r * Math.cos(a * 2 * Math.PI)];
  let lastOut: number[] | null = null;
  const slices = ord.map(i => {
    const a0 = start, a1 = start + counts[i] / p.total; start = a1;
    const mid = (a0 + a1) / 2;
    const [x0, y0] = pt(a0, R), [x1, y1] = pt(a1, R);
    const d = `M ${cx} ${cy} L ${x0} ${y0} A ${R} ${R} 0 ${a1 - a0 > 0.5 ? 1 : 0} 1 ${x1} ${y1} Z`;
    const small = p.shown[i] < SMALL;
    let [lx, ly] = pt(mid, small ? R + 22 : R * 0.6);
    if (small && lastOut && Math.hypot(lx - lastOut[0], ly - lastOut[1]) < 30) ly += 16;
    if (small) lastOut = [lx, ly];
    const [ex, ey] = pt(mid, R + 2), [ix, iy] = pt(mid, R + 12);
    return { i, d, lx, ly, small, edge: [ex, ey, ix, iy] };
  });
  const H = cy + R + 50;

  return (
    <Card lang={lang} title={T.title[lang]}>
      <div className={f.svgWrap}>
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ maxWidth: W }} role="img"
          aria-label={ord.map(i => `${NAMES[i][lang]} ${pctText(i)}`).join(', ')}>
          {parts.map(({ i, x, w }) => <rect key={i} x={x} y={bandTop} width={w} height={BH} style={{ fill: COLORS[i], fillOpacity: 0.4, stroke: 'var(--text)', strokeWidth: 1 }} />)}
          {bandLabels.map(l => l.inside
            ? <g key={l.i}>
                <text x={single ? BX + BW / 2 : l.cx} y={bandTop + 20} textAnchor="middle" className={f.tText} style={{ fontSize: 11 }}>{NAMES[l.i][lang]}</text>
                <text x={single ? BX + BW / 2 : l.cx} y={bandTop + 38} textAnchor="middle" className={f.tText} style={{ fontSize: 12, fontWeight: 700 }}>{pctText(l.i)}</text>
              </g>
            : <g key={l.i}>
                <line x1={l.cx} x2={l.cx} y1={bandTop + BH} y2={bandTop + BH + 8 + l.row * 16} className={f.sMuted} />
                <text x={Math.min(Math.max(l.cx, 50), W - 50)} y={bandTop + BH + 20 + l.row * 16} textAnchor="middle" className={f.tText} style={{ fontSize: 11 }}>{NAMES[l.i][lang]} {pctText(l.i)}</text>
              </g>)}
          {single
            ? <circle cx={cx} cy={cy} r={R} style={{ fill: COLORS[ord[0]], fillOpacity: 0.4, stroke: 'var(--text)', strokeWidth: 1 }} />
            : slices.map(s => <path key={s.i} d={s.d} style={{ fill: COLORS[s.i], fillOpacity: 0.4, stroke: 'var(--text)', strokeWidth: 1 }} />)}
          {single
            ? <g>
                <text x={cx} y={cy - 4} textAnchor="middle" className={f.tText} style={{ fontSize: 12 }}>{NAMES[ord[0]][lang]}</text>
                <text x={cx} y={cy + 14} textAnchor="middle" className={f.tText} style={{ fontSize: 12, fontWeight: 700 }}>{pctText(ord[0])}</text>
              </g>
            : slices.map(s => s.small
              ? <g key={s.i}>
                  <line x1={s.edge[0]} y1={s.edge[1]} x2={s.edge[2]} y2={s.edge[3]} className={f.sMuted} />
                  <text x={s.lx} y={s.ly + 4} textAnchor={s.lx < cx - 4 ? 'end' : s.lx > cx + 4 ? 'start' : 'middle'} className={f.tText} style={{ fontSize: 11 }}>{NAMES[s.i][lang]} {pctText(s.i)}</text>
                </g>
              : <g key={s.i}>
                  <text x={s.lx} y={s.ly - 3} textAnchor="middle" className={f.tText} style={{ fontSize: 11 }}>{NAMES[s.i][lang]}</text>
                  <text x={s.lx} y={s.ly + 13} textAnchor="middle" className={f.tText} style={{ fontSize: 12, fontWeight: 700 }}>{pctText(s.i)}</text>
                </g>)}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>{T.total(lang, p.total)}{lang === 'en' ? ', ' : '、'}{T.sum(lang, p.sum)}</span>
        {p.sum !== 100 && <span className={f.warnLine}>{T.fix(lang, p.sum)}{lang === 'en' ? ` (${NAMES[p.fixed!].en} ${p.shown[p.fixed!]}% → ${p.adjusted[p.fixed!]}%).` : `（${NAMES[p.fixed!][lang]} ${p.shown[p.fixed!]}% → ${p.adjusted[p.fixed!]}%）。`}</span>}
      </p>
      <div style={{ display: 'grid', gap: '.3rem' }}>
        {NAMES.map((name, i) => <div key={i} style={{ display: 'grid', gridTemplateColumns: '1fr auto auto auto', alignItems: 'center', gap: '.4rem' }}>
          <span><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 2, background: COLORS[i], opacity: 0.7, marginRight: 6 }} />{name[lang]}</span>
          <button type="button" className={f.button} style={{ minHeight: 44 }} aria-label={T.less(lang, name[lang])} disabled={counts[i] <= 0 || p.total <= 1} onClick={() => set(i, -1)}>−</button>
          <b style={{ minWidth: '3.5em', textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{T.people(lang, counts[i])}</b>
          <button type="button" className={f.button} style={{ minHeight: 44 }} aria-label={T.more(lang, name[lang])} disabled={counts[i] >= MAX} onClick={() => set(i, 1)}>＋</button>
        </div>)}
      </div>
      <div className={f.row} role="group">
        <button type="button" className={f.button} onClick={() => setCounts([...START])}>{T.presets.start[lang]}</button>
        <button type="button" className={f.button} onClick={() => setCounts([...PRESETS.over])}>{T.presets.over[lang]}</button>
        <button type="button" className={f.button} onClick={() => setCounts([...PRESETS.three])}>{T.presets.three[lang]}</button>
      </div>
    </Card>
  );
}

export const demos: LessonDemos = {
  'band-pie': () => <BandPie />,
};
