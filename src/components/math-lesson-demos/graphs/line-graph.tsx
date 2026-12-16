import { useState, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { AXIS, BREAK, HOURS, SCALES, STEPS, TEMPS, biggest, diffs, height } from './line-graph-math';

// graphs/line-graph's demo. stretch (step 3): the same six temperatures on three vertical scales; the lines look steeper,
// but the change between neighbouring points (written under the time axis) and the biggest change stay the same.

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
  title: { ja: 'たての目もりを変えると、かたむきの見え方が変わる', en: 'A different vertical scale changes how steep the lines look', zh: '改变纵轴的刻度，倾斜程度看起来会变' },
  scales: [
    { ja: '0〜30 度・1目もり 5 度', en: '0–30°, 5° a mark', zh: '0～30 度，每格 5 度' },
    { ja: '波線で 10〜30 度・1目もり 2 度', en: 'Break, 10–30°, 2° a mark', zh: '用波浪线，10～30 度，每格 2 度' },
    { ja: '波線で 10〜26 度・1目もり 1 度', en: 'Break, 10–26°, 1° a mark', zh: '用波浪线，10～26 度，每格 1 度' },
  ],
  diff: (lang: Lang, d: number) => `${Math.abs(d)}${lang === 'en' ? '°' : '度'}${d > 0 ? '↑' : d < 0 ? '↓' : ''}`,
  degrees: { ja: '（度）', en: '(°C)', zh: '（度）' },
  hours: { ja: '（時）', en: '(h)', zh: '（时）' },
  always: { ja: 'どの目もりでも、いちばん大きく変わったのは8時から 10 時の5度です', en: 'On every scale, the biggest change is 5 degrees, from 8:00 to 10:00', zh: '无论哪种刻度，变化最大的都是 8 时到 10 时的 5 度' },
};

const W = 360, PL = 44, PW = 300, TOP = 18, SEG = 60;

function Stretch() {
  const lang = useLang();
  const [k, setK] = useState(0);
  const scale = SCALES[k];
  const bottom = TOP + AXIS;
  const Y = (v: number) => bottom - height(scale, v);
  const X = (i: number) => PL + 0 + i * SEG;
  const big = biggest();
  const d = diffs();
  const H = bottom + 48;
  // Minor marks: every STEPS[k] degrees from 0 (unbroken) or 10 (broken) to the top.
  const from = scale.broken ? 10 : 0;
  const marks = Array.from({ length: (scale.top - from) / STEPS[k] + 1 }, (_, i) => from + i * STEPS[k]);
  const zig = `M ${PL} ${bottom} L ${PL} ${bottom - 6} L ${PL - 5} ${bottom - 9} L ${PL + 5} ${bottom - 13} L ${PL - 5} ${bottom - 17} L ${PL} ${bottom - 20} L ${PL} ${bottom - BREAK}`;

  return (
    <Card lang={lang} title={T.title[lang]}>
      <div className={f.row} role="group">
        {T.scales.map((s, i) => <button key={i} type="button" className={f.button} style={{ minHeight: 44 }} aria-pressed={k === i} onClick={() => setK(i)}>{s[lang]}</button>)}
      </div>
      <div className={f.svgWrap}>
        <svg width="100%" viewBox={`0 0 ${W} ${H}`} style={{ maxWidth: W }} role="img"
          aria-label={HOURS.map((h, i) => `${h}: ${TEMPS[i]}`).join(', ')}>
          {marks.map(v => <line key={v} x1={PL} x2={PL + PW} y1={Y(v)} y2={Y(v)} className={f.sLine} strokeWidth={scale.labels.includes(v) ? 0.9 : 0.4} />)}
          <line x1={PL} x2={PL + PW} y1={bottom} y2={bottom} className={f.sText} strokeWidth={1.5} />
          {scale.broken
            ? <><path d={zig} fill="none" className={f.sText} strokeWidth={1.5} /><line x1={PL} x2={PL} y1={TOP} y2={bottom - BREAK} className={f.sText} strokeWidth={1.5} /></>
            : <line x1={PL} x2={PL} y1={TOP} y2={bottom} className={f.sText} strokeWidth={1.5} />}
          {scale.labels.map(v => <text key={v} x={PL - 8} y={Y(v) + 4} textAnchor="end" className={f.tMuted} style={{ fontSize: 12 }}>{v}</text>)}
          <text x={4} y={TOP - 6} className={f.tMuted} style={{ fontSize: 11 }}>{T.degrees[lang]}</text>
          {HOURS.map((h, i) => <text key={h} x={X(i)} y={bottom + 16} textAnchor="middle" className={f.tMuted} style={{ fontSize: 12 }}>{h}</text>)}
          <text x={PL + PW} y={bottom + 44} textAnchor="end" className={f.tMuted} style={{ fontSize: 11 }}>{T.hours[lang]}</text>
          {d.map((v, i) => <text key={i} x={(X(i) + X(i + 1)) / 2} y={bottom + 34} textAnchor="middle" className={i === big ? f.tError : f.tText} style={{ fontSize: 12, fontWeight: i === big ? 700 : 400 }}>{T.diff(lang, v)}</text>)}
          {TEMPS.slice(1).map((t, i) => <line key={i} x1={X(i)} y1={Y(TEMPS[i])} x2={X(i + 1)} y2={Y(t)} className={i === big ? f.sError : f.sAccent} strokeWidth={i === big ? 4 : 2} />)}
          {TEMPS.map((t, i) => <circle key={i} cx={X(i)} cy={Y(t)} r={4} className={f.fAccent} />)}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite"><span className={f.line}>{T.always[lang]}</span></p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'stretch': () => <Stretch />,
};
