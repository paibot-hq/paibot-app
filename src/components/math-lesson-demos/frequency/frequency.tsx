import { useState, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { DATA, WIDTHS, classes, polygon, type Width } from './frequency-math';

// frequency/frequency's demo. bin-width (step 1): the 20 commute times as dots, their histogram with classes 2, 5 or 10
// minutes wide from 0 (a value on a boundary goes up a class, and its dot takes that class's colour), counts or relative
// frequencies, the frequency polygon on request, and the table.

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
  title: { ja: '階級の幅を変えてヒストグラムを見る', en: 'Change the class width of a histogram', zh: '改变组距看直方图' },
  width: (lang: Lang, w: number) => ({ ja: `${w} 分`, en: `${w} min`, zh: `${w} 分钟` })[lang],
  widthLabel: { ja: '階級の幅', en: 'Class width', zh: '组距' },
  count: { ja: '度数', en: 'Frequency', zh: '频数' },
  rel: { ja: '相対度数', en: 'Relative frequency', zh: '频率' },
  polygon: { ja: '度数折れ線を重ねる', en: 'Overlay the frequency polygon', zh: '叠加频数折线' },
  cls: { ja: '通学時間（分）', en: 'Commute (min)', zh: '上学时间（分钟）' },
  people: { ja: '度数（人）', en: 'Frequency', zh: '频数（人）' },
  range: (lang: Lang, lo: number, hi: number) => ({ ja: `${lo} 以上 ${hi} 未満`, en: `at least ${lo} and less than ${hi}`, zh: `${lo} 以上、不足 ${hi}` })[lang],
  total: { ja: '計', en: 'Total', zh: '合计' },
  minutes: { ja: '（分）', en: '(min)', zh: '（分钟）' },
  summary: (lang: Lang, w: number, k: number) => ({ ja: `階級の幅 ${w} 分、階級の数 ${k}、度数の合計 20 人`, en: `Class width ${w} min, ${k} classes, 20 people in all`, zh: `组距 ${w} 分钟，组数 ${k}，频数合计 20 人` })[lang],
  dots: { ja: '下の丸は1人ひとりの通学時間です。境目の値は上の階級に入ります。', en: 'Each dot below is one person. A value on a boundary goes in the upper class.', zh: '下面的圆点是每个人的上学时间。恰好在分界处的值归入上一组。' },
};

const COLORS = ['var(--accent)', 'var(--success)'];
const W = 360, PL = 44, PW = 300, TOP = 22, PH = 200;

function BinWidth() {
  const lang = useLang();
  const [width, setWidth] = useState<Width>(5);
  const [relative, setRelative] = useState(false);
  const [poly, setPoly] = useState(false);
  const cls = classes(DATA, 0, width);
  const [x0, x1] = poly ? [-5, 35] : [0, 30];
  const X = (v: number) => PL + ((v - x0) / (x1 - x0)) * PW;
  const yMax = relative ? 0.5 : 10;
  const val = (c: number) => (relative ? c / DATA.length : c);
  const Y = (v: number) => TOP + PH - (v / yMax) * PH;
  const axisY = TOP + PH;
  const dotY = axisY + 40;
  const H = dotY + 28;
  const fmt2 = (v: number) => v.toFixed(2);

  // Dots: one per value, stacked, coloured as their class.
  const seen = new Map<number, number>();
  const dots = DATA.map((v, i) => { const k = seen.get(v) ?? 0; seen.set(v, k + 1); return { v, k, i }; });
  const pts = polygon(cls);
  const ticks = relative ? [0, 0.1, 0.2, 0.3, 0.4, 0.5] : [0, 2, 4, 6, 8, 10];
  const xLabels = Array.from({ length: (x1 - x0) / 5 + 1 }, (_, i) => x0 + i * 5);

  return (
    <Card lang={lang} title={T.title[lang]}>
      <div className={f.row} role="group" aria-label={T.widthLabel[lang]}>
        {WIDTHS.map(w => <button key={w} type="button" className={f.button} style={{ minHeight: 44 }} aria-pressed={width === w} onClick={() => setWidth(w)}>{T.width(lang, w)}</button>)}
      </div>
      <div className={f.svgWrap}>
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ maxWidth: W }} role="img"
          aria-label={cls.map(c => `${T.range(lang, c.lo, c.hi)}: ${relative ? fmt2(val(c.count)) : c.count}`).join(', ')}>
          {ticks.map(t => <g key={t}>
            <line x1={PL} x2={PL + PW} y1={Y(t)} y2={Y(t)} className={f.sLine} strokeWidth={0.6} />
            <text x={PL - 6} y={Y(t) + 4} textAnchor="end" className={f.tMuted} style={{ fontSize: 11 }}>{relative ? t.toFixed(1) : t}</text>
          </g>)}
          <text x={4} y={TOP - 8} className={f.tMuted} style={{ fontSize: 11 }}>{relative ? T.rel[lang] : T.people[lang]}</text>
          {cls.map((c, i) => {
            const x = X(c.lo), w = X(c.hi) - X(c.lo), v = val(c.count);
            return <g key={c.lo}>
              {c.count > 0 && <rect x={x} y={Y(v)} width={w} height={axisY - Y(v)} style={{ fill: COLORS[i % 2], fillOpacity: 0.35, stroke: COLORS[i % 2], strokeWidth: 1.2 }} />}
              <text x={x + w / 2} y={Y(v) - 4} textAnchor="middle" className={f.tText} style={{ fontSize: width === 2 && relative ? 9 : 11 }}>
                {relative && c.count ? fmt2(v) : c.count}
              </text>
            </g>;
          })}
          {poly && <polyline points={pts.map(([x, c]) => `${X(x)},${Y(val(c))}`).join(' ')} fill="none" className={f.sError} strokeWidth={2} />}
          {poly && pts.map(([x, c], i) => <circle key={i} cx={X(x)} cy={Y(val(c))} r={3} style={{ fill: 'var(--error)' }} />)}
          <line x1={PL} x2={PL + PW} y1={axisY} y2={axisY} className={f.sText} strokeWidth={1.5} />
          <line x1={PL} x2={PL} y1={TOP} y2={axisY} className={f.sText} strokeWidth={1.2} />
          {xLabels.map(t => <g key={t}>
            <line x1={X(t)} x2={X(t)} y1={axisY} y2={axisY + 4} className={f.sMuted} />
            <text x={X(t)} y={axisY + 16} textAnchor="middle" className={f.tMuted} style={{ fontSize: 11 }}>{t}</text>
          </g>)}
          <text x={PL + PW} y={axisY + 30} textAnchor="end" className={f.tMuted} style={{ fontSize: 11 }}>{T.minutes[lang]}</text>
          <line x1={PL} x2={PL + PW} y1={dotY + 5} y2={dotY + 5} className={f.sLine} />
          {dots.map(d => {
            const c = Math.floor(d.v / width);
            return <circle key={d.i} cx={X(d.v)} cy={dotY - d.k * 9} r={4} style={{ fill: COLORS[c % 2] }} />;
          })}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite"><span className={f.line}>{T.summary(lang, width, cls.length)}</span></p>
      <div className={f.row} role="group">
        <button type="button" className={f.button} aria-pressed={!relative} onClick={() => setRelative(false)}>{T.count[lang]}</button>
        <button type="button" className={f.button} aria-pressed={relative} onClick={() => setRelative(true)}>{T.rel[lang]}</button>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: '.35rem', minHeight: 44 }}>
          <input type="checkbox" checked={poly} onChange={e => setPoly(e.target.checked)} /> {T.polygon[lang]}
        </label>
      </div>
      <table style={{ borderCollapse: 'collapse', margin: '0 auto', fontVariantNumeric: 'tabular-nums', fontSize: '.9rem' }}>
        <thead><tr>
          <th style={{ padding: '0 8px', textAlign: 'left' }}>{T.cls[lang]}</th>
          <th style={{ padding: '0 8px' }}>{T.count[lang]}</th>
          <th style={{ padding: '0 8px' }}>{T.rel[lang]}</th>
        </tr></thead>
        <tbody>
          {cls.map((c, i) => <tr key={c.lo} style={{ height: 22, borderTop: '1px solid var(--line)' }}>
            <td style={{ padding: '0 8px' }}><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: COLORS[i % 2], marginRight: 6 }} />{T.range(lang, c.lo, c.hi)}</td>
            <td style={{ padding: '0 8px', textAlign: 'right' }}>{c.count}</td>
            <td style={{ padding: '0 8px', textAlign: 'right' }}>{fmt2(c.count / DATA.length)}</td>
          </tr>)}
          <tr style={{ height: 22, borderTop: '2px solid var(--line)', fontWeight: 700 }}>
            <td style={{ padding: '0 8px' }}>{T.total[lang]}</td>
            <td style={{ padding: '0 8px', textAlign: 'right' }}>20</td>
            <td style={{ padding: '0 8px', textAlign: 'right' }}>1.00</td>
          </tr>
        </tbody>
      </table>
      <p className={f.readout}>{T.dots[lang]}</p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'bin-width': () => <BinWidth />,
};
