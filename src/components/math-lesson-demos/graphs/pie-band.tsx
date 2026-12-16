import { useState } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { MAX, PRESETS, START, bandRows, order, percents, spread } from './pie-band-math';

// graphs/pie-band's demo. band-pie (step 1): four counts as a band graph (percent bar graph) and a pie chart cut in the same proportions,
// the largest first and "other" last; percentages rounded, and adjusted on the largest item when they miss 100.

type Lang = 'ja' | 'en' | 'zh';
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const NAMES = [
  { ja: 'おにごっこ', en: 'Tag', zh: '捉人游戏' },
  { ja: 'ドッジボール', en: 'Dodgeball', zh: '躲避球' },
  { ja: 'なわとび', en: 'Jump rope', zh: '跳绳' },
  { ja: 'その他', en: 'Other', zh: '其他' },
];
const T = {
  title: { ja: '帯グラフと円グラフを同じ割合で区切る', en: 'A percent bar graph and a pie chart cut in the same proportions', zh: '百分比条形图和扇形统计图按相同比例分割' },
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

  // Band: parts left to right; a label that does not fit goes below with a short line, on rows chosen so that no label
  // overlaps another and no leader line runs through a label (bandRows).
  let acc = 0;
  const parts = ord.map(i => { const x = BX + (acc / p.total) * BW; acc += counts[i]; return { i, x, w: (counts[i] / p.total) * BW }; });
  const inside = parts.map(({ i, w }) => single || (p.shown[i] >= SMALL && Math.max(textWidth(NAMES[i][lang], 11), textWidth(pctText(i), 12)) <= w - 4));
  const below = parts.filter((_, k) => !inside[k]);
  const rows = bandRows(below.map(({ i, x, w }) => ({ cx: x + w / 2, w: textWidth(`${NAMES[i][lang]} ${pctText(i)}`, 11) })), W);
  const bandLabels = parts.map(({ i, x, w }, k) => {
    if (inside[k]) return { i, inside: true, cx: x + w / 2, tx: x + w / 2, row: 0, anchor: 'middle' as const };
    const r = rows[below.findIndex(b => b.i === i)];
    return { i, inside: false, cx: x + w / 2, tx: r.x, row: r.row, anchor: r.anchor };
  });
  const belowRows = Math.max(0, ...bandLabels.filter(l => !l.inside).map(l => l.row + 1));
  const bandTop = 10, pieTop = bandTop + BH + 16 + belowRows * 16 + (belowRows ? 18 : 0) + 30;
  const cx = W / 2, cy = pieTop + R;

  // Pie: from the top, clockwise. A label goes inside (at 0.6R) when it fits the slice's chord there; otherwise outside,
  // in two lines beside the pie (left or right of it), the labels of each side pushed at least 30px apart.
  let start = 0;
  const pt = (a: number, r: number) => [cx + r * Math.sin(a * 2 * Math.PI), cy - r * Math.cos(a * 2 * Math.PI)];
  const slices = ord.map(i => {
    const a0 = start, a1 = start + counts[i] / p.total; start = a1;
    const mid = (a0 + a1) / 2;
    const [x0, y0] = pt(a0, R), [x1, y1] = pt(a1, R);
    const d = `M ${cx} ${cy} L ${x0} ${y0} A ${R} ${R} 0 ${a1 - a0 > 0.5 ? 1 : 0} 1 ${x1} ${y1} Z`;
    const chord = a1 - a0 >= 0.5 ? Infinity : 2 * 0.6 * R * Math.sin((a1 - a0) * Math.PI);
    const small = Math.max(textWidth(NAMES[i][lang], 11), textWidth(pctText(i), 12)) > chord - 6;
    const [lx, ly] = pt(mid, R * 0.6);
    const [ex, ey] = pt(mid, R + 2), [, oy] = pt(mid, R + 14);
    const right = Math.sin(mid * 2 * Math.PI) >= 0;
    return { i, d, lx, ly, small, right, ex, ey, oy };
  });
  const outside = slices.filter(s => s.small);
  for (const right of [true, false]) {
    const side = outside.filter(s => s.right === right);
    const ys = spread(side.map(s => s.oy), 30, pieTop - 10, cy + R + 30);
    side.forEach((s, k) => { s.oy = ys[k]; });
  }
  const outX = (s: (typeof slices)[number]) => {
    const w = Math.max(textWidth(NAMES[s.i][lang], 11), textWidth(pctText(s.i), 11));
    return s.right ? Math.min(cx + R + 16, W - 2 - w) : Math.max(cx - R - 16, w + 2);
  };
  const H = cy + R + 50;

  return (
    <DemoCard title={T.title[lang]}>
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
                <text x={l.tx} y={bandTop + BH + 20 + l.row * 16} textAnchor={l.anchor} className={f.tText} style={{ fontSize: 11 }}>{NAMES[l.i][lang]} {pctText(l.i)}</text>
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
                  <polyline points={`${s.ex},${s.ey} ${s.right ? cx + R + 12 : cx - R - 12},${s.oy} ${s.right ? outX(s) - 3 : outX(s) + 3},${s.oy}`} fill="none" className={f.sMuted} />
                  <text x={outX(s)} y={s.oy - 2} textAnchor={s.right ? 'start' : 'end'} className={f.tText} style={{ fontSize: 11 }}>{NAMES[s.i][lang]}</text>
                  <text x={outX(s)} y={s.oy + 12} textAnchor={s.right ? 'start' : 'end'} className={f.tText} style={{ fontSize: 11, fontWeight: 700 }}>{pctText(s.i)}</text>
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
          <button type="button" className={f.button} style={{ minHeight: 44 }} aria-label={T.more(lang, name[lang])} disabled={counts[i] >= MAX} onClick={() => set(i, 1)}>{lang === 'ja' ? '＋' : '+'}</button>
        </div>)}
      </div>
      <div className={f.row} role="group">
        <button type="button" className={f.button} onClick={() => setCounts([...START])}>{T.presets.start[lang]}</button>
        <button type="button" className={f.button} onClick={() => setCounts([...PRESETS.over])}>{T.presets.over[lang]}</button>
        <button type="button" className={f.button} onClick={() => setCounts([...PRESETS.three])}>{T.presets.three[lang]}</button>
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'band-pie': () => <BandPie />,
};
