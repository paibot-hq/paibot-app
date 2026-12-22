import { useState } from 'react';
import { DemoCard, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { EMPTY, LEVELS, MAX_SHOWN, MAX_TOTAL, MU, NO_INTERVALS, SIGMA, SIZES, addIntervals, halfWidth, rainSummary, type RainState } from './sampling-math';

// stats/sampling's demos. ci-rain (step 4): confidence intervals x̄ ± z·σ/√n made again and again from N(50, 10²), stacked
// newest on top; those that miss the true mean 50 are red. The counts run until a reset (or a change of level or n).

const X_MIN = 15, X_MAX = 85; // fixed, so that the intervals' length changes with the level and n
// px per interval: 3px lines with no gap, every other one fainter, so that the newest 100 fit in 304px with no scrolling
// inside the figure (a box that scrolls inside would hold the page still under a finger on a phone).
const T = {
  ja: {
    title: '区間をたくさん作って、真の平均を外した区間を数える', make: (c: number) => `${c}本作る`, reset: 'リセット',
    axisAria: '横軸（標本平均の値）と真の平均 50 の位置',
    bodyAria: (rows: number) => `信頼区間 ${rows} 本の図。新しいものが上。真の平均を外した区間は赤`,
    legend: (misses: number | null) => `青は真の平均 μ = 50 を含んだ区間、赤は外した区間です${misses !== null ? `（外した区間：累計 ${misses} 本）` : ''}。`,
    length: '区間の長さ', full: (max: number) => `上限の ${max} 本に達しました。続けるにはリセットしてください。`,
    meaning: (level: number) => `計算済みの1本の区間に μ が ${level}% の確率で入る、という意味ではありません（μ は動かない定数です）。`,
    levelGroup: '信頼係数', level: (level: number, z: number) => `${level}%（z = ${z}）`, sizeGroup: '標本の大きさ n',
    resetNote: '信頼係数か n を変えると、累計は 0 に戻ります。',
  },
  en: {
    title: 'Build many intervals and count the ones that miss the true mean', make: (c: number) => `Build ${c}`, reset: 'Reset',
    axisAria: 'Horizontal axis (values of the sample mean) and the true mean 50',
    bodyAria: (rows: number) => `${rows} confidence intervals, newest on top. Intervals that miss the true mean are red`,
    legend: (misses: number | null) => `Blue intervals contain the true mean μ = 50; red ones miss it${misses !== null ? ` (${misses} missed in all)` : ''}.`,
    length: 'Interval length', full: (max: number) => `Reached the limit of ${max} intervals. Reset to continue.`,
    meaning: (level: number) => `It doesn't mean that μ falls in one already computed interval with probability ${level}% (μ is a fixed constant).`,
    levelGroup: 'Confidence level', level: (level: number, z: number) => `${level}% (z = ${z})`, sizeGroup: 'Sample size n',
    resetNote: 'Changing the confidence level or n resets the totals to 0.',
  },
  zh: {
    title: '构造很多区间，数一数没有覆盖真实平均的区间', make: (c: number) => `构造 ${c} 个`, reset: '重置',
    axisAria: '横轴（样本均值的值）和真实平均 50 的位置',
    bodyAria: (rows: number) => `${rows} 个置信区间的图，新的在上。没有覆盖真实平均的区间为红色`,
    legend: (misses: number | null) => `蓝色是包含真实平均 μ = 50 的区间，红色是没有覆盖的区间${misses !== null ? `（没有覆盖的区间：累计 ${misses} 个）` : ''}。`,
    length: '区间长度', full: (max: number) => `已达到上限 ${max} 个。要继续请重置。`,
    meaning: (level: number) => `这并不是说 μ 以 ${level}% 的概率落在已经算出的某一个区间里（μ 是不变的常数）。`,
    levelGroup: '置信水平', level: (level: number, z: number) => `${level}%（z = ${z}）`, sizeGroup: '样本量 n',
    resetNote: '改变置信水平或 n，累计会归零。',
  },
} satisfies Record<Lang, Record<string, unknown>>;

const PITCH = 3;
const BAR = 3;

function CiRain() {
  const lang = useLang(), t = T[lang];
  const [level, setLevel] = useState<number>(95);
  const [n, setN] = useState<number>(25);
  const [rain, setRain] = useState<RainState>(EMPTY);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(240, width);
  const g = { l: 12, r: 12 };
  const X = (v: number) => g.l + (Math.min(X_MAX, Math.max(X_MIN, v)) - X_MIN) / (X_MAX - X_MIN) * (w - g.l - g.r);
  const z = LEVELS.find(x => x.level === level)!.z;

  // Intervals are made only on a press, never in the server's render, so they come from Math.random: a fixed seed would give
  // everyone the same first 100 (91 of them hitting, four points under 95%) every time.
  const add = (count: number) => setRain(state => addIntervals(state, count, Math.random, n, z));
  const full = rain.total >= MAX_TOTAL;
  const rows = rain.shown.length;
  const bodyH = Math.max(Math.min(rows, MAX_SHOWN) * PITCH + 4, 40);
  const ticks = [20, 30, 40, 50, 60, 70, 80];
  const misses = rain.total - rain.hits;

  return (
    <DemoCard title={t.title}>
      <div className={`${f.row} ${f.strip}`}>
        <button type="button" className={f.button} disabled={full} onClick={() => add(1)}>{t.make(1)}</button>
        <button type="button" className={f.button} disabled={full} onClick={() => add(20)}>{t.make(20)}</button>
        <button type="button" className={f.button} disabled={full} onClick={() => add(100)}>{t.make(100)}</button>
        <button type="button" className={f.button} disabled={rain.total === 0} onClick={() => setRain(EMPTY)}>{t.reset}</button>
      </div>
      <p className={f.status} aria-live="polite">{rainSummary(rain, lang)}</p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={30} viewBox={`0 0 ${w} 30`} role="img" aria-label={t.axisAria}>
          <line x1={g.l} x2={w - g.r} y1={26} y2={26} className={f.sMuted} />
          {ticks.map(v => <g key={v}>
            <line x1={X(v)} x2={X(v)} y1={22} y2={26} className={f.sMuted} />
            <text x={X(v)} y={16} textAnchor="middle" className={v === MU ? f.tText : f.tMuted}>{v === MU ? 'μ = 50' : v}</text>
          </g>)}
        </svg>
        <svg width={w} height={bodyH} viewBox={`0 0 ${w} ${bodyH}`} role="img"
          aria-label={rows ? t.bodyAria(rows) : NO_INTERVALS[lang]}>
          <line x1={X(MU)} x2={X(MU)} y1={0} y2={bodyH} className={f.sText} strokeWidth={1.5} />
          {rain.shown.map((x, i) => {
            const y = 2 + i * PITCH + BAR / 2;
            // Counted from the oldest, so that a line keeps its shade as newer ones push it down.
            return <line key={rain.total - i} x1={X(x.lo)} x2={X(x.hi)} y1={y} y2={y}
              className={x.hit ? f.sAccent : f.sError} strokeWidth={BAR} strokeOpacity={(rain.total - i) % 2 ? 1 : 0.55} />;
          })}
        </svg>
      </div>
      <p className={f.readout}>
        <span className={f.line}>{t.legend(rain.total > 0 ? misses : null)}</span>
        <span className={f.line}>{t.length} 2·z·σ/√n = 2 × {z} × {SIGMA} / √{n} = <b>{fmt(2 * halfWidth(z, n))}</b></span>
        {full && <span className={f.warnLine}>{t.full(MAX_TOTAL)}</span>}
      </p>
      <p className={f.readout}>{t.meaning(level)}</p>
      <div className={`${f.row} ${f.strip}`} role="group" aria-label={t.levelGroup}>
        {LEVELS.map(x => <button key={x.level} type="button" className={f.button} aria-pressed={level === x.level}
          onClick={() => { setLevel(x.level); setRain(EMPTY); }}>{t.level(x.level, x.z)}</button>)}
      </div>
      <div className={`${f.row} ${f.strip}`} role="group" aria-label={t.sizeGroup}>
        {SIZES.map(size => <button key={size} type="button" className={f.button} aria-pressed={n === size}
          onClick={() => { setN(size); setRain(EMPTY); }}>n = {size}</button>)}
      </div>
      <p className={f.readout}>{t.resetNote}</p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'ci-rain': () => <CiRain />,
};
