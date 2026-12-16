import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocale } from 'use-intl';
import { demoStyles, figureStyles as f, useReducedMotion } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { PRESETS, START, mean, tenths, total } from './average-math';

// data/average's demo. level-bars (step 0): five cups of water (dL), each changed with its own ＋ and −; "even out" pours
// the water above the mean into the emptier cups (1 s, or at once with reduced motion) until every cup is at the mean.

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
  title: { ja: 'ならすと、平均の高さにそろう', en: 'Even out the water, and every cup is at the mean', zh: '移多补少，都变成平均数的高度' },
  even: { ja: 'ならす', en: 'Even out', zh: '移多补少' },
  undo: { ja: 'もとにもどす', en: 'Undo', zh: '还原' },
  start: { ja: 'はじめの数', en: 'Start values', zh: '最初的数' },
  zero: { ja: '0 をふくむ', en: 'With a 0', zh: '含有 0' },
  one: { ja: '1つだけ多い', en: 'One much fuller', zh: '只有1个特别多' },
  mean: { ja: '平均', en: 'mean', zh: '平均' },
  cup: { ja: 'コップ', en: 'Cup', zh: '杯子' },
  allZero: { ja: '全部 0 なので、ならしても 0 です', en: 'All are 0, so evening out still gives 0', zh: '全部是 0，移多补少后还是 0' },
  same: { ja: 'もうそろっています', en: 'They are already level', zh: '已经一样多了' },
  levelled: { ja: '全部が平均の高さにそろいました。合計は変わりません。', en: 'Every cup is now at the mean. The total has not changed.', zh: '全部变成了平均数的高度。总量没有变。' },
};
const line = (lang: Lang, v: readonly number[]) => {
  const s = total(v), m = tenths(mean(v));
  return { ja: `合計 ${s} dL ÷ 5 = 平均 ${m} dL`, en: `Total ${s} dL ÷ 5 = mean ${m} dL`, zh: `总量 ${s} dL ÷ 5 = 平均 ${m} dL` }[lang];
};

// The figure: 320px wide, 28px of labels, five 40px bars 14px apart, 36px on the right; 1 dL = 20px.
const W = 320, LEFT = 28, BAR = 40, GAP = 14, TOP = 14, PX = 20, H = TOP + 10 * PX + 8;
const barX = (i: number) => LEFT + 4 + i * (BAR + GAP);
const Y = (v: number) => TOP + (10 - v) * PX;

function LevelBars() {
  const lang = useLang();
  const reduced = useReducedMotion();
  const [values, setValues] = useState<number[]>([...START]);
  const [t, setT] = useState(0); // 0: as poured, 1: evened out
  const [target, setTarget] = useState(0);
  const m = mean(values);
  const allZero = values.every(v => v === 0), same = values.every(v => v === values[0]);

  // Animate t toward the target over 1 s (at once with reduced motion).
  const tRef = useRef(t);
  tRef.current = t;
  useEffect(() => {
    if (reduced) { setT(target); return; }
    let raf = 0, last = performance.now();
    const frame = (now: number) => {
      const step = (now - last) / 1000;
      last = now;
      const cur = tRef.current, next = target > cur ? Math.min(target, cur + step) : Math.max(target, cur - step);
      setT(next);
      if (next !== target) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [target, reduced]);

  const load = (v: readonly number[]) => { setValues([...v]); setTarget(0); setT(0); };
  const bump = (i: number, d: number) => load(values.map((v, j) => (j === i ? Math.min(10, Math.max(0, v + d)) : v)));
  const heights = values.map(v => v + (m - v) * t);
  const labelBelow = m >= 9;

  return (
    <Card lang={lang} title={T.title[lang]}>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{line(lang, values)}</span>
        {t === 1 && !same && <span className={f.line}>{T.levelled[lang]}</span>}
        {allZero ? <span className={f.line}>{T.allZero[lang]}</span> : same && <span className={f.line}>{T.same[lang]}</span>}
      </p>
      <div style={{ width: W, maxWidth: '100%', margin: '0 auto' }}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" style={{ display: 'block', maxWidth: '100%', height: 'auto' }}
          aria-label={`${values.map(v => `${v} dL`).join(', ')} → ${T.mean[lang]} ${tenths(m)} dL`}>
          {Array.from({ length: 11 }, (_, k) => <g key={k}>
            <line x1={LEFT} x2={W - 36} y1={Y(k)} y2={Y(k)} className={f.sLine} strokeWidth={k % 5 ? 0.6 : 1} />
            {k % 2 === 0 && <text x={LEFT - 6} y={Y(k) + 4} textAnchor="end" className={f.tMuted}>{k}</text>}
          </g>)}
          {heights.map((h, i) => <g key={i}>
            <rect x={barX(i)} y={Y(10)} width={BAR} height={10 * PX} rx={3} className={f.sMuted} strokeWidth={1} />
            {h > 0 && <rect x={barX(i) + 1} y={Y(h)} width={BAR - 2} height={h * PX} className={f.fAccent} fillOpacity={0.75} />}
          </g>)}
          <line x1={LEFT} x2={W} y1={Y(m)} y2={Y(m)} className={`${f.sText} ${f.dash}`} strokeWidth={1.5} />
          <text x={W - 2} y={labelBelow ? Y(m) + 14 : Y(m) - 18} textAnchor="end" className={f.tText} style={{ fontSize: 12 }}>{T.mean[lang]}</text>
          <text x={W - 2} y={labelBelow ? Y(m) + 28 : Y(m) - 4} textAnchor="end" className={f.tText} style={{ fontSize: 12 }}>{tenths(m)} dL</text>
        </svg>
        <div style={{ position: 'relative', height: 92 }}>
          {values.map((v, i) => <div key={i} style={{ position: 'absolute', left: `${(barX(i) / W) * 100}%`, width: BAR, display: 'grid', gap: 4 }}>
            <button type="button" className={f.button} style={{ minWidth: BAR, width: BAR, padding: 0 }} disabled={v >= 10}
              aria-label={`${T.cup[lang]} ${i + 1}: ${v} dL ＋1`} onClick={() => bump(i, 1)}>＋</button>
            <button type="button" className={f.button} style={{ minWidth: BAR, width: BAR, padding: 0 }} disabled={v <= 0}
              aria-label={`${T.cup[lang]} ${i + 1}: ${v} dL −1`} onClick={() => bump(i, -1)}>−</button>
          </div>)}
        </div>
      </div>
      <div className={f.row}>
        <button type="button" className={f.button} disabled={allZero || same || target === 1} onClick={() => setTarget(1)}>{T.even[lang]}</button>
        <button type="button" className={f.button} disabled={target === 0 && t === 0} onClick={() => setTarget(0)}>{T.undo[lang]}</button>
      </div>
      <div className={f.row}>
        {([['start', START], ['zero', PRESETS.zero], ['one', PRESETS.one]] as const).map(([key, v]) => (
          <button key={key} type="button" className={f.button} aria-pressed={v.every((x, i) => x === values[i])} onClick={() => load(v)}>{T[key][lang]}</button>
        ))}
      </div>
    </Card>
  );
}

export const demos: LessonDemos = {
  'level-bars': () => <LevelBars />,
};
