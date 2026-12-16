import { useState } from 'react';
import { DemoCard, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { EMPTY, LEVELS, MAX_SHOWN, MAX_TOTAL, MU, SIGMA, SIZES, addIntervals, halfWidth, rainSummary, type RainState } from './sampling-math';

// stats/sampling's demos. ci-rain (step 4): confidence intervals x̄ ± z·σ/√n made again and again from N(50, 10²), stacked
// newest on top; those that miss the true mean 50 are red. The counts run until a reset (or a change of level or n).

const X_MIN = 15, X_MAX = 85; // fixed, so that the intervals' length changes with the level and n
// px per interval: 3px lines with no gap, every other one fainter, so that the newest 100 fit in 304px with no scrolling
// inside the figure (a box that scrolls inside would hold the page still under a finger on a phone).
const PITCH = 3;
const BAR = 3;

function CiRain() {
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
    <DemoCard title="区間をたくさん作って、真の平均を外した区間を数える">
      <div className={`${f.row} ${f.strip}`}>
        <button type="button" className={f.button} disabled={full} onClick={() => add(1)}>1本作る</button>
        <button type="button" className={f.button} disabled={full} onClick={() => add(20)}>20本作る</button>
        <button type="button" className={f.button} disabled={full} onClick={() => add(100)}>100本作る</button>
        <button type="button" className={f.button} disabled={rain.total === 0} onClick={() => setRain(EMPTY)}>リセット</button>
      </div>
      <p className={f.status} aria-live="polite">{rainSummary(rain)}</p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={30} viewBox={`0 0 ${w} 30`} role="img" aria-label="横軸（標本平均の値）と真の平均 50 の位置">
          <line x1={g.l} x2={w - g.r} y1={26} y2={26} className={f.sMuted} />
          {ticks.map(t => <g key={t}>
            <line x1={X(t)} x2={X(t)} y1={22} y2={26} className={f.sMuted} />
            <text x={X(t)} y={16} textAnchor="middle" className={t === MU ? f.tText : f.tMuted}>{t === MU ? 'μ = 50' : t}</text>
          </g>)}
        </svg>
        <svg width={w} height={bodyH} viewBox={`0 0 ${w} ${bodyH}`} role="img"
          aria-label={rows ? `信頼区間 ${rows} 本の図。新しいものが上。真の平均を外した区間は赤` : 'まだ区間がありません'}>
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
        <span className={f.line}>青は真の平均 μ = 50 を含んだ区間、赤は外した区間です{rain.total > 0 && `（外した区間：累計 ${misses} 本）`}。</span>
        <span className={f.line}>区間の長さ 2·z·σ/√n = 2 × {z} × {SIGMA} / √{n} = <b>{fmt(2 * halfWidth(z, n))}</b></span>
        {full && <span className={f.warnLine}>上限の {MAX_TOTAL} 本に達しました。続けるにはリセットしてください。</span>}
      </p>
      <p className={f.readout}>計算済みの1本の区間に μ が {level}% の確率で入る、という意味ではありません（μ は動かない定数です）。</p>
      <div className={`${f.row} ${f.strip}`} role="group" aria-label="信頼係数">
        {LEVELS.map(x => <button key={x.level} type="button" className={f.button} aria-pressed={level === x.level}
          onClick={() => { setLevel(x.level); setRain(EMPTY); }}>{x.level}%（z = {x.z}）</button>)}
      </div>
      <div className={`${f.row} ${f.strip}`} role="group" aria-label="標本の大きさ n">
        {SIZES.map(size => <button key={size} type="button" className={f.button} aria-pressed={n === size}
          onClick={() => { setN(size); setRain(EMPTY); }}>n = {size}</button>)}
      </div>
      <p className={f.readout}>信頼係数か n を変えると、累計は 0 に戻ります。</p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'ci-rain': () => <CiRain />,
};
