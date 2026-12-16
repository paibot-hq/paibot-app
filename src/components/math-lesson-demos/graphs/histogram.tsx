import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { DATA, START, WIDTHS, classes, yTop } from './histogram-math';

// graphs/histogram's demo. bin-width (step 3): the 24 softball throws as a histogram with classes 2, 5 or 10 m wide from
// 10 m ("a or more, less than b"); tap a bar to list its records. The total stays 24 whatever the width.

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
  title: { ja: '階級の幅を変えて柱状グラフを見る', en: 'Change the class width of the histogram', zh: '改变组距看直方图' },
  width: (lang: Lang, w: number) => `${w} m`,
  widthLabel: { ja: '階級の幅', en: 'Class width', zh: '组距' },
  people: { ja: '（人）', en: '(people)', zh: '（人）' },
  range: (lang: Lang, lo: number, hi: number) => ({ ja: `${lo} m 以上 ${hi} m 未満`, en: `from ${lo} m to less than ${hi} m`, zh: `${lo} m 以上、不满 ${hi} m` })[lang],
  members: (lang: Lang, range: string, k: number) => ({ ja: `${range}：${k} 人`, en: `${range}: ${k} ${k === 1 ? 'person' : 'people'}`, zh: `${range}：${k} 人` })[lang],
  none: { ja: 'この階級の記録はありません', en: 'No records in this class', zh: '这一组没有成绩' },
  summary: (lang: Lang, w: number, k: number) => ({ ja: `階級の幅 ${w} m、階級の数 ${k} こ、度数の合計 24 人`, en: `Class width ${w} m, ${k} classes, 24 people in all`, zh: `组距 ${w} m，组数 ${k} 个，频数合计 24 人` })[lang],
  tap: { ja: '柱をタップすると、その階級に入る記録が出ます。', en: 'Tap a bar to see the records in its class.', zh: '点按直条，可以看到这一组的成绩。' },
};

const W = 360, PL = 32, PW = 320, TOP = 24, PH = 180;

function BinWidth() {
  const lang = useLang();
  const [width, setWidth] = useState(5);
  const [picked, setPicked] = useState<number | null>(null);
  const cls = classes(width);
  const top = yTop(width);
  const end = cls[cls.length - 1].hi;
  const X = (v: number) => PL + ((v - START) / (end - START)) * (PW - 8);
  const Y = (v: number) => TOP + PH - (v / top) * PH;
  const axisY = TOP + PH, H = axisY + 34;
  const ticks = Array.from({ length: top / 2 + 1 }, (_, i) => i * 2);
  const labels = cls.map(c => c.lo).concat(end).filter(v => width !== 2 || (v - START) % 4 === 0);
  const key = (i: number) => (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setPicked(i); } };
  const sel = picked !== null ? cls[picked] : null;

  return (
    <Card lang={lang} title={T.title[lang]}>
      <div className={f.row} role="group" aria-label={T.widthLabel[lang]}>
        {WIDTHS.map(w => <button key={w} type="button" className={f.button} style={{ minHeight: 44 }} aria-pressed={width === w}
          onClick={() => { setWidth(w); setPicked(null); }}>{T.widthLabel[lang]} {T.width(lang, w)}</button>)}
      </div>
      <div className={f.svgWrap}>
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ maxWidth: W }} role="group" aria-label={T.title[lang]}>
          {ticks.map(t => <g key={t}>
            <line x1={PL} x2={PL + PW - 8} y1={Y(t)} y2={Y(t)} className={f.sLine} strokeWidth={0.6} />
            <text x={PL - 6} y={Y(t) + 4} textAnchor="end" className={f.tMuted} style={{ fontSize: 11 }}>{t}</text>
          </g>)}
          <text x={2} y={TOP - 10} className={f.tMuted} style={{ fontSize: 11 }}>{T.people[lang]}</text>
          {cls.map((c, i) => {
            const x = X(c.lo), w = X(c.hi) - X(c.lo), on = picked === i;
            return <g key={c.lo} role="button" tabIndex={0} aria-pressed={on} aria-label={T.members(lang, T.range(lang, c.lo, c.hi), c.count)}
              style={{ cursor: 'pointer' }} onClick={() => setPicked(i)} onKeyDown={key(i)}>
              <rect x={x} y={TOP} width={w} height={PH} fill="transparent" />
              {c.count > 0 && <rect x={x} y={Y(c.count)} width={w} height={axisY - Y(c.count)}
                style={{ fill: on ? 'var(--accent)' : 'var(--success)', fillOpacity: on ? 0.55 : 0.35, stroke: on ? 'var(--accent)' : 'var(--success)', strokeWidth: 1.2 }} />}
              <text x={x + w / 2} y={Y(c.count) - 4} textAnchor="middle" className={on ? f.tAccent : f.tText} style={{ fontSize: 11 }}>{c.count}</text>
            </g>;
          })}
          <line x1={PL} x2={PL + PW - 8} y1={axisY} y2={axisY} className={f.sText} strokeWidth={1.5} />
          <line x1={PL} x2={PL} y1={TOP} y2={axisY} className={f.sText} strokeWidth={1.2} />
          {labels.map(v => <text key={v} x={X(v)} y={axisY + 16} textAnchor="middle" className={f.tMuted} style={{ fontSize: 11 }}>{v}</text>)}
          <text x={PL + PW} y={axisY + 30} textAnchor="end" className={f.tMuted} style={{ fontSize: 11 }}>(m)</text>
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big} style={{ fontSize: '1rem' }}>{T.summary(lang, width, cls.length)}</span>
        {sel ? <>
          <span className={f.line}>{T.members(lang, T.range(lang, sel.lo, sel.hi), sel.count)}</span>
          <span className={f.line}>{sel.count ? [...sel.members].sort((a, b) => a - b).map(v => `${v} m`).join(lang === 'en' ? ', ' : '、') : T.none[lang]}</span>
        </> : <span className={f.line}>{T.tap[lang]}</span>}
      </p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'bin-width': () => <BinWidth />,
};
