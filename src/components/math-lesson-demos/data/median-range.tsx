import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles, figureStyles as f, useElementWidth } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { mean, median, tenths, values } from './median-range-math';

// data/median-range's demo. pull-mean (step 0): five readers' books on a number line, four fixed at 2, 3, 3, 4 and the
// fifth dragged (or set with the slider) from 4 to 30; the mean (triangle) follows it, the median (line) stays at 3.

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
  title: { ja: '飛びぬけた値に、平均だけが引っぱられる', en: 'Only the mean is pulled by a value that stands out', zh: '只有平均数被突出的值拉走' },
  fifth: { ja: '5人目の読書量', en: "The 5th person's books", zh: '第5个人的阅读量' },
  mean: { ja: '平均', en: 'mean', zh: '平均数' },
  median: { ja: '中央値', en: 'median', zh: '中位数' },
  unit: { ja: 'さつ', en: 'books', zh: '本' },
  drag: { ja: '5人目の点（赤）は、横にドラッグしても動かせます。', en: 'You can also drag the 5th point (red) sideways.', zh: '第5个点（红色）也可以左右拖动。' },
};
const readout = (lang: Lang, m: string, md: number) =>
  ({ ja: `平均 ${m} さつ、中央値 ${md} さつ`, en: `Mean ${m} books, median ${md} books`, zh: `平均数 ${m} 本，中位数 ${md} 本` })[lang];

const MIN = 4, MAX = 30;

function PullMean() {
  const lang = useLang();
  const [fifth, setFifth] = useState(28);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>(340);
  const v = values(fifth), m = mean(v), md = median(v);
  const w = Math.max(300, width), px = Math.min(10, (w - 40) / 30), x0 = (w - 30 * px) / 2;
  const X = (b: number) => x0 + b * px;
  const base = 92, h = 150;

  // Stack equal values: the k-th point of a value sits k steps up.
  const seen = new Map<number, number>();
  const dots = v.map((b, i) => { const k = seen.get(b) ?? 0; seen.set(b, k + 1); return { b, k, i }; });

  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<number | null>(null);
  const toValue = (event: ReactPointerEvent) => {
    const rect = svgRef.current!.getBoundingClientRect();
    const x = (event.clientX - rect.left) * (w / rect.width);
    return Math.min(MAX, Math.max(MIN, Math.round((x - x0) / px)));
  };
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (event.button || !(event.target as Element).closest?.('[data-grip]')) return;
    event.preventDefault();
    drag.current = event.pointerId;
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => { if (drag.current === event.pointerId) setFifth(toValue(event)); };
  const onPointerEnd = () => { drag.current = null; };
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const stop = (event: TouchEvent) => { if ((event.target as Element).closest?.('[data-grip]')) event.preventDefault(); };
    svg.addEventListener('touchstart', stop, { passive: false });
    return () => svg.removeEventListener('touchstart', stop);
  }, []);
  const onKey = (event: KeyboardEvent) => {
    const d = event.key === 'ArrowRight' || event.key === 'ArrowUp' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 0;
    if (!d) return;
    event.preventDefault();
    setFifth(x => Math.min(MAX, Math.max(MIN, x + d)));
  };

  const mText = tenths(m);
  return (
    <Card lang={lang} title={T.title[lang]}>
      <p className={f.readout} aria-live="polite"><span className={f.big}>{readout(lang, mText, md)}</span></p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg ref={svgRef} width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${v.join(', ')} ${T.unit[lang]}: ${readout(lang, mText, md)}`}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd}>
          <line x1={X(0)} x2={X(30)} y1={base} y2={base} className={f.sText} strokeWidth={1.5} />
          {Array.from({ length: 31 }, (_, b) => <line key={b} x1={X(b)} x2={X(b)} y1={base - (b % 5 ? 3 : 6)} y2={base + (b % 5 ? 3 : 6)} className={b % 5 ? f.sLine : f.sMuted} />)}
          {[0, 5, 10, 15, 20, 25, 30].map(b => <text key={b} x={X(b)} y={base + 20} textAnchor="middle" className={f.tMuted}>{b}</text>)}
          {/* the median: a vertical line, its label above */}
          <line x1={X(md)} x2={X(md)} y1={22} y2={base + 26} className={f.sOk} strokeWidth={2} />
          <text x={X(md)} y={16} textAnchor="middle" className={f.tOk}>{T.median[lang]} {md}</text>
          {/* the mean: a triangle under the line, its label under it */}
          <polygon points={`${X(m)},${base + 26} ${X(m) - 7},${base + 38} ${X(m) + 7},${base + 38}`} className={f.fAccent} />
          <text x={Math.min(w - 30, Math.max(30, X(m)))} y={base + 54} textAnchor="middle" className={f.tAccent}>{T.mean[lang]} {mText}</text>
          {dots.map(({ b, k, i }) => {
            const cy = base - 9 - k * 9;
            if (i < 4) return <circle key={i} cx={X(b)} cy={cy} r={4} className={f.fText} />;
            return <g key={i}>
              <circle cx={X(b)} cy={cy} r={5} style={{ fill: 'var(--error)' }} />
              <circle cx={X(b)} cy={cy} r={22} fill="transparent" data-grip="" className={f.grip} style={{ cursor: 'ew-resize' }}
                tabIndex={0} role="slider" aria-label={T.fifth[lang]} aria-valuemin={MIN} aria-valuemax={MAX} aria-valuenow={fifth} onKeyDown={onKey} />
            </g>;
          })}
        </svg>
      </div>
      <label className={f.slider}>{T.fifth[lang]}{lang === 'en' ? ': ' : '：'}<b>{fifth} {T.unit[lang]}</b>
        <input type="range" min={MIN} max={MAX} step={1} value={fifth} onChange={e => setFifth(Number(e.target.value))} />
      </label>
      <p className={f.readout}>{T.drag[lang]}</p>
    </Card>
  );
}

export const demos: LessonDemos = {
  'pull-mean': () => <PullMean />,
};
