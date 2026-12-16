import { useState } from 'react';
import { DemoCard, figureStyles as f, fmt, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { TRIALS, gridPoints, perf, randomPoints, summary } from './hyperparameters-math';

// nn/hyperparameters's demos. grid-vs-random (step 4): the performance over an important hyperparameter (across) and an
// unimportant one (up), shaded; the points a grid or a random search tries, their values on the important axis below
// (k for a k × k grid, as many as the trials for random), and the best performance found.

const FIRST_SEED = 1;
const COLS = 40, ROWS = 8;

function GridVsRandom() {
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
    <DemoCard title="グリッドとランダムで、試す点の散らばり方を比べる">
      <div className={f.row}>
        <button type="button" className={f.button} aria-pressed={mode === 'grid'} onClick={() => setMode('grid')}>グリッド</button>
        <button type="button" className={f.button} aria-pressed={mode === 'random'} onClick={() => setMode('random')}>ランダム</button>
      </div>
      <div className={f.row} style={{ alignItems: 'center' }}>
        <span style={{ fontSize: '.9rem' }}>試行回数</span>
        {TRIALS.map(t => <button key={t} type="button" className={f.button} aria-pressed={trials === t} onClick={() => setTrials(t)}>{t}</button>)}
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.big}>横軸の値 {s.distinctX} 通り・最良の性能 {fmt(s.bestPerf, 3)}</span>
        <span className={f.line}>{mode === 'grid' ? `${Math.round(Math.sqrt(trials))} × ${Math.round(Math.sqrt(trials))} の格子なので、${trials} 回試しても重要な軸の値は ${s.distinctX} 通りです。`
          : `${trials} 回とも別の値になるので、重要な軸の値を ${s.distinctX} 通り試せます。`}</span>
        <span className={f.line}>同じ {trials} 回で比べると：グリッド {fmt(sg.bestPerf, 3)}、ランダム {fmt(sr.bestPerf, 3)}</span>
      </p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img"
          aria-label={`性能の濃淡と、${mode === 'grid' ? 'グリッド' : 'ランダム'}で試す ${trials} 点。重要な軸の値は ${s.distinctX} 通り`}>
          {cells}
          <rect x={X(0)} y={Y(1)} width={side} height={side} className={f.sLine} />
          {pts.map((p, i) => <g key={i}>
            <line x1={X(p[0])} x2={X(p[0])} y1={Y(p[1])} y2={stripTop} className={`${f.sMuted} ${f.dash}`} strokeWidth={0.8} strokeOpacity={0.6} />
            <circle cx={X(p[0])} cy={Y(p[1])} r={i === s.best ? 7 : 5} className={i === s.best ? f.fOk : f.fText} stroke="none" />
          </g>)}
          <circle cx={X(pts[s.best][0])} cy={Y(pts[s.best][1])} r={10} className={f.sOk} strokeWidth={2} />
          <line x1={X(0)} x2={X(1)} y1={stripTop + stripH / 2} y2={stripTop + stripH / 2} className={f.sMuted} />
          {xs.map(x => <line key={x} x1={X(x)} x2={X(x)} y1={stripTop + 3} y2={stripTop + stripH - 3} className={f.sText} strokeWidth={2} />)}
          <text x={X(0.5)} y={h - 6} textAnchor="middle" className={f.tMuted}>重要なハイパーパラメータ →</text>
          <text transform={`translate(${g.l - 7} ${Y(0.5)}) rotate(-90)`} textAnchor="middle" className={f.tMuted}>重要でないハイパーパラメータ</text>
        </svg>
      </div>
      <p className={f.readout}>横軸は重要なハイパーパラメータ（例：学習率の対数）、縦軸は重要でないハイパーパラメータです。色が濃いほど性能が高く、横方向で大きく変わり、縦方向ではほとんど変わりません。丸で囲んだ点が見つかった最良の点、図の下端の目盛りが試した横軸の値です。</p>
      {mode === 'random' && <div className={f.row}>
        <button type="button" className={f.button} onClick={() => setSeed(seed + 1)}>もう一度ランダムに</button>
      </div>}
      <p className={f.readout}>ランダムは毎回結果が変わります。有利になりやすいのであって、必ず勝つわけではありません。</p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'grid-vs-random': () => <GridVsRandom />,
};
