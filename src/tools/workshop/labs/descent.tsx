import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt } from '../../ai-ds/demos/shared';
import { DATA, RATE, TARGET, descend, gradient, loss, path, slope, slopeOver, train, trainLoss, type Line } from './descent-math';
import type { WorkshopLab } from './index';
import { Choices, DataTable, Plot, clamp, curve, polyline, type PlotScale } from './parts';

// 課題2「予測を良くする」's demos:
//   hill     one weight, its squared error as a valley (lesson 1)
//   fog      the same valley with only the ground around your feet to see (lesson 1)
//   zoom     the slope between w = 5 and w = 5 + h as h shrinks (lesson 2)
//   slopes   the tangent and its slope at any w (lesson 3)
//   descend  gradient descent step by step, with the learning rate to choose (lesson 4)
//   train    w and b learning the eight rooms of 課題1 (lesson 5)

const W: [number, number] = [-1, 7], L: [number, number] = [0, 16];
const valley = (scale: PlotScale) => <path d={curve(loss, W[0], W[1], scale)} className={f.sAccent} strokeWidth={2.5} />;
const axes = { x: W, y: L, xTicks: [0, 1, 2, 3, 4, 5, 6], yTicks: [0, 4, 8, 12, 16], xLabel: '重み w', yLabel: '二乗誤差 L' };

function Hill() {
  const [w, setW] = useState(5);
  return <DemoCard title="重みを動かすと、誤差は谷の形になる">
    <Plot {...axes} label={`二乗誤差のグラフ。w = ${fmt(w, 1)} のとき ${fmt(loss(w))}`}
      over={({ X, Y }) => <circle cx={X(w)} cy={Y(loss(w))} r={8} className={f.fText} />}>
      {scale => <>{valley(scale)}<line x1={scale.X(w)} x2={scale.X(w)} y1={scale.Y(0)} y2={scale.Y(loss(w))} className={`${f.sMuted} ${f.dash}`} /></>}
    </Plot>
    <p className={f.status} aria-live="polite">予測 {fmt(w, 1)}万円、実際 {TARGET}万円　→　二乗誤差 L = {fmt(loss(w))}</p>
    <DemoStepper label="重み w" valueText={fmt(w, 1)} min={-1} max={7} step={0.1} value={w} onChange={setW} />
  </DemoCard>;
}

const FOG_START = 6.4;
function Fog() {
  const [w, setW] = useState(FOG_START);
  const [steps, setSteps] = useState(0);
  const [clear, setClear] = useState(false);
  const move = (by: number) => { setW(clamp(Number((w + by).toFixed(2)), -1, 7)); setSteps(steps + 1); };
  const there = Math.abs(w - TARGET) < 0.05;
  const s = slope(w);
  return <DemoCard title="霧の中で、谷底をめざす">
    <Plot {...axes} label="霧で足元しか見えない二乗誤差のグラフ"
      over={({ X, Y }) => <circle cx={X(w)} cy={Y(loss(w))} r={8} className={f.fText} />}>
      {scale => clear ? valley(scale)
        : <path d={curve(loss, w - 0.35, w + 0.35, scale, 20)} className={f.sAccent} strokeWidth={4} strokeLinecap="round" />}
    </Plot>
    <p className={f.status} data-tone={there ? 'ok' : undefined} aria-live="polite">
      {there ? `谷底に着きました（${steps}歩）。足元の傾きは、ほぼ 0 です。`
        : `足元は、右へ行くほど${s > 0 ? '上り' : '下り'}です（${steps}歩）。`}
    </p>
    <div className={f.row}>
      <button type="button" className={f.button} onClick={() => move(-1)}>← 大きく左へ</button>
      <button type="button" className={f.button} onClick={() => move(-0.2)}>← 小さく左へ</button>
      <button type="button" className={f.button} onClick={() => move(0.2)}>小さく右へ →</button>
      <button type="button" className={f.button} onClick={() => move(1)}>大きく右へ →</button>
    </div>
    <div className={f.row}>
      <button type="button" className={f.button} aria-pressed={clear} onClick={() => setClear(!clear)}>霧を晴らす</button>
      <button type="button" className={f.button} onClick={() => { setW(FOG_START); setSteps(0); setClear(false); }}>はじめから</button>
    </div>
  </DemoCard>;
}

const WIDTHS = [1, 0.5, 0.1, 0.01] as const;
function Zoom() {
  const [h, setH] = useState<number>(1);
  const digits = h < 0.05 ? 4 : 2;
  return <DemoCard title="幅を縮めて、w = 5 の傾きを測る">
    <Plot label={`w = 5 と w = ${5 + h} のあいだの傾き`} x={[4, 6.5]} y={[0, 12]} xTicks={[4, 5, 6]} yTicks={[0, 4, 8, 12]} xLabel="重み w" yLabel="二乗誤差 L"
      over={({ X, Y }) => <>
        <circle cx={X(5)} cy={Y(4)} r={6} className={f.fText} />
        <circle cx={X(5 + h)} cy={Y(loss(5 + h))} r={6} className={f.fOk} />
      </>}>
      {scale => <>
        <path d={curve(loss, 4, 6.5, scale)} className={f.sAccent} strokeWidth={2.5} />
        <path d={polyline([[4, 4 - slopeOver(5, h)], [6.5, 4 + 1.5 * slopeOver(5, h)]], scale)} className={f.sOk} strokeWidth={2} />
      </>}
    </Plot>
    <Choices label="幅 h" options={WIDTHS.map(v => [`幅 ${v}`, v] as const)} isPicked={v => v === h} onPick={setH} />
    <p className={f.readout}>w = 5 → {fmt(5 + h, h < 0.05 ? 2 : 1)}　L = 4 → {fmt(loss(5 + h), digits)}</p>
    <p className={f.status} aria-live="polite">傾き = {fmt(loss(5 + h) - 4, digits)} ÷ {h} = {fmt(slopeOver(5, h), 2)}</p>
    <DataTable head={['幅', '傾き']} marked={WIDTHS.findIndex(v => v === h)} rows={WIDTHS.map(v => [v, fmt(slopeOver(5, v), 2)])} />
  </DemoCard>;
}

function Slopes() {
  const [w, setW] = useState(5);
  const s = slope(w);
  return <DemoCard title="いろいろな場所で、傾きを読む">
    <Plot {...axes} label={`w = ${fmt(w, 1)} での接線。傾きは ${fmt(s, 1)}`}
      over={({ X, Y }) => <circle cx={X(w)} cy={Y(loss(w))} r={7} className={f.fText} />}>
      {scale => <>{valley(scale)}
        <path d={polyline([[w - 1.3, loss(w) - 1.3 * s], [w + 1.3, loss(w) + 1.3 * s]], scale)} className={s > 0.05 ? f.sError : s < -0.05 ? f.sOk : f.sText} strokeWidth={3} />
      </>}
    </Plot>
    <p className={f.status} aria-live="polite">w = {fmt(w, 1)} での傾きは {fmt(s, 1)}　{s > 0.05 ? '→ 減らすと誤差が減る' : s < -0.05 ? '→ 増やすと誤差が減る' : '→ ここが谷底'}</p>
    <DemoStepper label="重み w" valueText={fmt(w, 1)} min={-1} max={7} step={0.1} bump={1} value={w} onChange={setW} />
  </DemoCard>;
}

const RATES = [0.01, 0.1, 0.5, 1, 1.1] as const;
function Descend() {
  const [rate, setRate] = useState<number>(0.1);
  const [walk, setWalk] = useState<number[]>([5]);
  const w = walk[walk.length - 1];
  const far = w < W[0] || w > W[1];
  const step = (count: number) => {
    const next = [...walk];
    for (let i = 0; i < count && Math.abs(next[next.length - 1]) < 50; i++) next.push(descend(next[next.length - 1], rate));
    setWalk(next);
  };
  return <DemoCard title="一歩ずつ谷を下りる">
    <Plot {...axes} label={`${walk.length - 1}歩進んで w = ${fmt(w, 3)}`}
      over={({ X, Y }) => far ? null : <circle cx={X(w)} cy={Y(loss(w))} r={7} className={f.fText} />}>
      {scale => <>{valley(scale)}
        <path d={polyline(walk.map(v => [v, loss(v)] as const), scale)} className={f.sOk} strokeWidth={1.5} />
        {walk.slice(0, -1).map((v, i) => <circle key={i} cx={scale.X(v)} cy={scale.Y(loss(v))} r={3.5} className={f.fOk} />)}
      </>}
    </Plot>
    <Choices label="学習率" options={RATES.map(v => [`学習率 ${v}`, v] as const)} isPicked={v => v === rate} onPick={v => { setRate(v); setWalk([5]); }} />
    <div className={f.row}>
      <button type="button" className={f.button} onClick={() => step(1)}>1歩進む</button>
      <button type="button" className={f.button} onClick={() => step(10)}>10歩進む</button>
      <button type="button" className={f.button} onClick={() => setWalk([5])}>w = 5 に戻す</button>
    </div>
    <p className={f.status} data-tone={far ? 'warn' : Math.abs(w - TARGET) < 0.01 ? 'ok' : undefined} aria-live="polite">
      {walk.length - 1}歩目：w = {fmt(w, 3)}、二乗誤差 {fmt(loss(w), 3)}{far ? '。谷から飛び出しました' : Math.abs(w - TARGET) < 0.01 ? '。谷底に着きました' : ''}
    </p>
    <p className={f.readout}>{far ? '「w = 5 に戻す」を押して、別の学習率を試してください。'
      : `次の1歩：${fmt(w, 2)} − ${rate} × ${slope(w) < 0 ? `（${fmt(slope(w), 2)}）` : fmt(slope(w), 2)} = ${fmt(descend(w, rate), 2)}`}</p>
  </DemoCard>;
}

const START: Line = { w: 0, b: 0 };
const BEST_LOSS = trainLoss({ w: 2, b: 2 });
function Train() {
  const [line, setLine] = useState(START);
  const [count, setCount] = useState(0);
  const go = (steps: number) => { setLine(train(line, steps)); setCount(count + steps); };
  const now = trainLoss(line), g = gradient(line);
  const done = now < BEST_LOSS + 0.001;
  return <DemoCard title="AIに、自分で直線を探させる">
    <Plot label={`8部屋のデータと直線 y = ${fmt(line.w)}x + ${fmt(line.b)}`} x={[1, 6]} y={[0, 16]} xTicks={[1, 2, 3, 4, 5, 6]} yTicks={[0, 4, 8, 12, 16]} xLabel="広さ（10m² で 1）" yLabel="家賃（万円）"
      over={({ X, Y }) => DATA.map((p, i) => <circle key={i} cx={X(p.x)} cy={Y(p.y)} r={5} className={f.fText} />)}>
      {({ X, Y }) => <>
        {DATA.map((p, i) => <line key={i} x1={X(p.x)} x2={X(p.x)} y1={Y(p.y)} y2={Y(line.w * p.x + line.b)} className={f.sError} strokeWidth={2} />)}
        <line x1={X(1)} x2={X(6)} y1={Y(line.w + line.b)} y2={Y(6 * line.w + line.b)} className={f.sAccent} strokeWidth={3} />
      </>}
    </Plot>
    <div className={f.row}>
      <button type="button" className={f.button} onClick={() => go(1)}>1回学習</button>
      <button type="button" className={f.button} onClick={() => go(10)}>10回学習</button>
      <button type="button" className={f.button} onClick={() => go(100)}>100回学習</button>
      <button type="button" className={f.button} onClick={() => { setLine(START); setCount(0); }}>はじめから</button>
    </div>
    <p className={f.status} data-tone={done ? 'ok' : undefined} aria-live="polite">
      {count}回学習：y = {fmt(line.w)}x + {fmt(line.b)}、平均二乗誤差 {fmt(now, 3)}{done ? '。これ以上はほとんど減りません' : ''}
    </p>
    <p className={f.readout}>いまの傾き：w は {fmt(g.w)}、b は {fmt(g.b)}（学習率 {RATE}）</p>
  </DemoCard>;
}

export const lab: WorkshopLab = {
  demos: { hill: Hill, fog: Fog, zoom: Zoom, slopes: Slopes, descend: Descend, train: Train },
  // The valley with the first steps down it.
  Preview: () => {
    const walk = path(6.5, 0.12, 12);
    return <Plot {...axes} label="二乗誤差の谷を、一歩ずつ下りていく様子"
      over={({ X, Y }) => walk.map((w, i) => <circle key={i} cx={X(w)} cy={Y(loss(w))} r={i === walk.length - 1 ? 7 : 4} className={i === walk.length - 1 ? f.fText : f.fOk} />)}>
      {valley}
    </Plot>;
  },
};
