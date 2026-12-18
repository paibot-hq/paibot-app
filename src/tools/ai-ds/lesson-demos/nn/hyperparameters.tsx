import { useState } from 'react';
import { DemoCard, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { useLang, type Lang } from '../lang';
import { TRIALS, gridPoints, perf, randomPoints, summary } from './hyperparameters-math';

// nn/hyperparameters's demos. grid-vs-random (step 4): the performance over an important hyperparameter (across) and an
// unimportant one (up), shaded; the points a grid or a random search tries, their values on the important axis below
// (k for a k × k grid, as many as the trials for random), and the best performance found.

const FIRST_SEED = 1;
const COLS = 40, ROWS = 8;

interface Words {
  title: string; grid: string; random: string; trials: string; big: (n: number, best: string) => string;
  gridWhy: (k: number, trials: number, n: number) => string; randomWhy: (trials: number, n: number) => string;
  compare: (trials: number, g: string, r: string) => string; aria: (grid: boolean, trials: number, n: number) => string;
  xAxis: string; yAxis: string; legend: string; again: string; caution: string;
}
const T = {
  ja: {
    title: 'グリッドとランダムで、試す点の散らばり方を比べる', grid: 'グリッド', random: 'ランダム', trials: '試行回数',
    big: (n, b) => `横軸の値 ${n} 通り・最良の性能 ${b}`,
    gridWhy: (k, tr, n) => `${k} × ${k} の格子なので、${tr} 回試しても重要な軸の値は ${n} 通りです。`,
    randomWhy: (tr, n) => `${tr} 回とも別の値になるので、重要な軸の値を ${n} 通り試せます。`,
    compare: (tr, g, r) => `同じ ${tr} 回で比べると：グリッド ${g}、ランダム ${r}`,
    aria: (g, tr, n) => `性能の濃淡と、${g ? 'グリッド' : 'ランダム'}で試す ${tr} 点。重要な軸の値は ${n} 通り`,
    xAxis: '重要なハイパーパラメータ →', yAxis: '重要でないハイパーパラメータ',
    legend: '横軸は重要なハイパーパラメータ（例：学習率の対数）、縦軸は重要でないハイパーパラメータです。色が濃いほど性能が高く、横方向で大きく変わり、縦方向ではほとんど変わりません。丸で囲んだ点が見つかった最良の点、図の下端の目盛りが試した横軸の値です。',
    again: 'もう一度ランダムに',
    caution: 'ランダムは毎回結果が変わります。有利になりやすいのであって、必ず勝つわけではありません。',
  },
  en: {
    title: 'Compare how the points tried are spread out, with a grid and at random', grid: 'Grid', random: 'Random', trials: 'Trials',
    big: (n, b) => `${n} values on the horizontal axis · best performance ${b}`,
    gridWhy: (k, tr, n) => `It is a ${k} × ${k} grid, so even with ${tr} trials the important axis gets only ${n} values.`,
    randomWhy: (tr, n) => `All ${tr} trials get different values, so the important axis gets ${n} values tried.`,
    compare: (tr, g, r) => `With the same ${tr} trials: grid ${g}, random ${r}`,
    aria: (g, tr, n) => `Performance as shading, and the ${tr} points tried by ${g ? 'grid search' : 'random search'}. ${n} values on the important axis`,
    xAxis: 'Important hyperparameter →', yAxis: 'Unimportant hyperparameter',
    legend: 'The horizontal axis is an important hyperparameter (for example, the log of the learning rate); the vertical axis is an unimportant one. The darker the color, the higher the performance: it changes a lot from left to right and hardly at all from bottom to top. The circled point is the best point found, and the ticks at the bottom are the horizontal-axis values tried.',
    again: 'Random again',
    caution: 'Random search gives a different result every time. It tends to have the edge, but it does not always win.',
  },
  zh: {
    title: '比较网格和随机两种方式所试的点如何分布', grid: '网格', random: '随机', trials: '尝试次数',
    big: (n, b) => `横轴的值 ${n} 种 · 最佳性能 ${b}`,
    gridWhy: (k, tr, n) => `这是 ${k} × ${k} 的网格，所以即使尝试 ${tr} 次，重要轴上的值也只有 ${n} 种。`,
    randomWhy: (tr, n) => `${tr} 次的值都各不相同，所以重要轴上能试 ${n} 种值。`,
    compare: (tr, g, r) => `同样尝试 ${tr} 次进行比较：网格 ${g}，随机 ${r}`,
    aria: (g, tr, n) => `性能的深浅，以及用${g ? '网格' : '随机'}方式尝试的 ${tr} 个点。重要轴上的值有 ${n} 种`,
    xAxis: '重要的超参数 →', yAxis: '不重要的超参数',
    legend: '横轴是重要的超参数（例如学习率的对数），纵轴是不重要的超参数。颜色越深性能越高：沿横向变化很大，沿纵向几乎不变。圈起来的点是找到的最佳点，图下端的刻度是试过的横轴取值。',
    again: '再随机一次',
    caution: '随机方式每次结果都不同。它只是更容易占优，并不一定总能胜出。',
  },
} satisfies Record<Lang, Words>;

function GridVsRandom() {
  const t: Words = T[useLang()];
  const [mode, setMode] = useState<'grid' | 'random'>('grid');
  const [trials, setTrials] = useState<number>(9);
  const [seed, setSeed] = useState(FIRST_SEED);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(280, Math.min(width, 420));
  const g = { l: 22, r: 8, t: 6 };
  const side = w - g.l - g.r;
  const X = (x: number) => g.l + x * side, Y = (y: number) => g.t + (1 - y) * side;
  const stripTop = g.t + side + 12, stripH = 26, h = stripTop + stripH + 26;

  const grid = gridPoints(trials), rand = randomPoints(trials, seed);
  const pts = mode === 'grid' ? grid : rand;
  const s = summary(pts), sg = summary(grid), sr = summary(rand);
  const xs = [...new Set(pts.map(p => p[0]))];

  const cells = [];
  for (let i = 0; i < COLS; i++) for (let j = 0; j < ROWS; j++) {
    const x = (i + 0.5) / COLS, y = (j + 0.5) / ROWS;
    cells.push(<rect key={`${i}-${j}`} x={X(i / COLS)} y={Y((j + 1) / ROWS)} width={side / COLS + 0.5} height={side / ROWS + 0.5}
      className={f.fAccent} fillOpacity={0.04 + 0.5 * perf(x, y) / 1.02} />);
  }

  return (
    <DemoCard title={t.title}>
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={mode === 'grid'} onClick={() => setMode('grid')}>{t.grid}</button>
        <button type="button" className={f.button} aria-pressed={mode === 'random'} onClick={() => setMode('random')}>{t.random}</button>
      </div>
      <div className={f.row} style={{ alignItems: 'center' }}>
        <span style={{ fontSize: '.9rem' }}>{t.trials}</span>
        {TRIALS.map(n => <button key={n} type="button" className={f.button} aria-pressed={trials === n} onClick={() => setTrials(n)}>{n}</button>)}
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>{t.big(s.distinctX, fmt(s.bestPerf, 3))}</span>
        <span className={f.line}>{mode === 'grid' ? t.gridWhy(Math.round(Math.sqrt(trials)), trials, s.distinctX)
          : t.randomWhy(trials, s.distinctX)}</span>
        <span className={f.line}>{t.compare(trials, fmt(sg.bestPerf, 3), fmt(sr.bestPerf, 3))}</span>
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={t.aria(mode === 'grid', trials, s.distinctX)}>
          {cells}
          <rect x={X(0)} y={Y(1)} width={side} height={side} className={f.sLine} />
          {pts.map((p, i) => <g key={i}>
            <line x1={X(p[0])} x2={X(p[0])} y1={Y(p[1])} y2={stripTop} className={`${f.sMuted} ${f.dash}`} strokeWidth={0.8} strokeOpacity={0.6} />
            <circle cx={X(p[0])} cy={Y(p[1])} r={i === s.best ? 7 : 5} className={i === s.best ? f.fOk : f.fText} stroke="none" />
          </g>)}
          <circle cx={X(pts[s.best][0])} cy={Y(pts[s.best][1])} r={10} className={f.sOk} strokeWidth={2} />
          <line x1={X(0)} x2={X(1)} y1={stripTop + stripH / 2} y2={stripTop + stripH / 2} className={f.sMuted} />
          {xs.map(x => <line key={x} x1={X(x)} x2={X(x)} y1={stripTop + 3} y2={stripTop + stripH - 3} className={f.sText} strokeWidth={2} />)}
          <text x={X(0.5)} y={h - 6} textAnchor="middle" className={f.tMuted}>{t.xAxis}</text>
          <text transform={`translate(${g.l - 7} ${Y(0.5)}) rotate(-90)`} textAnchor="middle" className={f.tMuted}>{t.yAxis}</text>
        </svg>
      </div>
      <p className={f.readout}>{t.legend}</p>
      {mode === 'random' && <div className={f.row}>
        <button type="button" className={f.button} onClick={() => setSeed(seed + 1)}>{t.again}</button>
      </div>}
      <p className={f.readout}>{t.caution}</p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'grid-vs-random': () => <GridVsRandom />,
};
