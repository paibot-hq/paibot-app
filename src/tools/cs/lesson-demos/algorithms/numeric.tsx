import { useMemo, useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, DemoMetrics, DemoStepper, MiniTable, PlayerButtons, Segments, Status, f, useElementWidth, usePlayer } from '../kit';
import { agreed, errorText, halvings, newtonRun, tileSteps, type NewtonStep, type TileStep } from './numeric-math';

// algorithms/numeric's demos. tiles (step 1): a floor covered with the largest squares, then the strip that is left, down to the largest
// square tile that fits it all. newton (step 4): a square root by tangents, the figure enlarged at every step.

function Floor({ w, h, steps, tile }: { w: number; h: number; steps: readonly TileStep[]; tile: number | null }) {
  const [ref, width] = useElementWidth<HTMLDivElement>(280);
  const W = Math.min(width, 420), s = (W - 4) / w, H = h * s + 4;
  const lines = (length: number) => tile ? Array.from({ length: length / tile - 1 }, (_, k) => (k + 1) * tile) : [];
  const left = steps.length ? steps[steps.length - 1].left : null;
  return <div ref={ref} className={f.svgWrap}>
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`横${w}、縦${h}の床`}>
      <g transform="translate(2 2)">
        {steps.map((step, k) => step.squares.map((q, j) => <g key={`${k}-${j}`}>
          <rect x={q.x * s} y={q.y * s} width={q.size * s} height={q.size * s} fill="var(--accent)" fillOpacity={k % 2 ? 0.34 : 0.16} />
          <rect x={q.x * s} y={q.y * s} width={q.size * s} height={q.size * s} className={f.sAccent} strokeWidth={k === steps.length - 1 ? 2.5 : 1} />
          {!tile && q.size * s >= 18 && <text x={(q.x + q.size / 2) * s} y={(q.y + q.size / 2) * s + 5} textAnchor="middle" className={f.tText} style={{ fontWeight: 700 }}>{q.size}</text>}
        </g>))}
        {left && <rect x={left.x * s} y={left.y * s} width={left.w * s} height={left.h * s} className={`${f.sError} ${f.dash}`} strokeWidth={2} />}
        {lines(w).map(x => <line key={`x${x}`} x1={x * s} y1={0} x2={x * s} y2={h * s} className={f.sOk} strokeWidth={1.2} />)}
        {lines(h).map(y => <line key={`y${y}`} x1={0} y1={y * s} x2={w * s} y2={y * s} className={f.sOk} strokeWidth={1.2} />)}
        <rect x={0} y={0} width={w * s} height={h * s} className={f.sText} strokeWidth={2} />
      </g>
    </svg>
  </div>;
}

function Tiles() {
  const [a, setA] = useState(48), [b, setB] = useState(18);
  const all = useMemo(() => tileSteps(a, b), [a, b]);
  // The last state draws the tile found over the whole floor.
  const player = usePlayer(all.length + 2, `${a} ${b}`), done = player.at > all.length;
  const shown = all.slice(0, player.at), now = done ? undefined : shown[shown.length - 1], tile = all[all.length - 1].short;
  const [w, h] = [Math.max(a, b), Math.min(a, b)];
  const status = done ? `1辺 ${tile} cm のタイルなら、床全体を ${(w * h / tile ** 2).toLocaleString('ja-JP')} 枚でぴったり敷けます。${tile} が ${w} と ${h} の最大公約数です。`
    : !now ? `${w}×${h} cm の床です。短い辺に合わせた、いちばん大きい正方形を並べてみます。`
      : now.rest ? `${now.long} ÷ ${now.short} = ${now.quotient} 余り ${now.rest}。${now.short}×${now.rest} cm のすき間が残りました。`
        : `${now.long} ÷ ${now.short} = ${now.quotient} でぴったり。余りが0になりました。`;
  return <DemoCard title="床を大きな正方形で埋める">
    <DemoStepper label="横" valueText={`${a} cm`} min={6} max={60} step={1} value={a} onChange={setA} />
    <DemoStepper label="縦" valueText={`${b} cm`} min={6} max={60} step={1} value={b} onChange={setB} />
    <Floor w={w} h={h} steps={shown} tile={done ? tile : null} />
    <Status tone={done ? 'ok' : undefined}>{status}</Status>
    <Cells label="割り算の余り" from={null} empty="まだ割っていません" cells={shown.map((step, k) => ({ text: step.rest, tone: step.rest === 0 ? 'ok' : k === shown.length - 1 ? 'now' : undefined }))} />
    <PlayerButtons player={player} unit="回" />
    <Segments label="例" value={`${a} ${b}`} onChange={value => { const [x, y] = value.split(' ').map(Number); setA(x); setB(y); }}
      options={[{ value: '48 18', label: '48と18' }, { value: '60 36', label: '60と36' }, { value: '55 34', label: '55と34' }]} />
  </DemoCard>;
}

// y = x² − a near the root, the tangent at x and where it crosses the axis, wide enough for the three.
function Tangent({ a, step }: { a: number; step: NewtonStep }) {
  const [ref, width] = useElementWidth<HTMLDivElement>(280);
  const W = Math.min(width, 420), H = 190, root = Math.sqrt(a), low = Math.min(step.x, step.next, root), high = Math.max(step.x, step.next, root), span = high - low;
  const from = low - span * 0.2, to = high + span * 0.2, value = (x: number) => (x - root) * (x + root);
  const top = Math.max(value(to), value(step.x)), bottom = Math.min(value(from), value(step.x), -top * 0.25), pad = 8;
  const X = (x: number) => pad + (x - from) / (to - from) * (W - 2 * pad), Y = (y: number) => pad + (top - y) / (top - bottom) * (H - 2 * pad);
  const curve = Array.from({ length: 41 }, (_, k) => from + (to - from) * k / 40).map((x, k) => `${k ? 'L' : 'M'} ${X(x)} ${Y(value(x))}`).join(' ');
  const slope = 2 * step.x, line = (x: number) => value(step.x) + slope * (x - step.x), above = value(step.x) > 0;
  const x0 = X(step.x), x1 = X(step.next), xr = X(root), clash = Math.abs(x1 - xr) < 58;
  const anchor = (x: number) => x < 40 ? 'start' : x > W - 40 ? 'end' : 'middle';
  return <div ref={ref} className={f.svgWrap}>
    <svg width={W} height={H + 34} viewBox={`0 0 ${W} ${H + 34}`} role="img" aria-label={`x² − ${a} のグラフと、${step.x.toFixed(4)} での接線`} style={{ overflow: 'hidden' }}>
      <line x1={0} y1={Y(0)} x2={W} y2={Y(0)} className={f.sMuted} strokeWidth={1.5} />
      <path d={curve} className={f.sText} strokeWidth={2.5} />
      <path d={`M ${X(from)} ${Y(line(from))} L ${X(to)} ${Y(line(to))}`} className={f.sAccent} strokeWidth={2} />
      <line x1={x0} y1={Y(0)} x2={x0} y2={Y(value(step.x))} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.5} />
      <circle cx={x0} cy={Y(value(step.x))} r={5} className={f.fAccent} />
      <circle cx={xr} cy={Y(0)} r={5} className={f.fOk} />
      <circle cx={x1} cy={Y(0)} r={5} className={f.sAccent} strokeWidth={3} />
      <rect x={0} y={H} width={W} height={34} fill="var(--surface)" />
      <text x={x0} y={above ? Y(0) + 18 : Y(0) - 8} textAnchor={anchor(x0)} className={f.tText} paintOrder="stroke" stroke="var(--surface)" strokeWidth={4}>いま</text>
      <text x={x1} y={Y(0) - 11} textAnchor={clash ? (x1 >= xr ? 'start' : 'end') : anchor(x1)} className={f.tAccent} paintOrder="stroke" stroke="var(--surface)" strokeWidth={4}>次</text>
      <text x={xr} y={Y(0) + 20} textAnchor={anchor(xr)} className={f.tOk} paintOrder="stroke" stroke="var(--surface)" strokeWidth={4}>√{a}</text>
      <text x={W / 2} y={H + 20} textAnchor="middle" className={f.tMuted}>この図の横幅は {errorText(to - from)}</text>
    </svg>
  </div>;
}

// Below this a difference shows the rounding of the numbers themselves more than the method.
const TINY = 1e-12;
function Newton() {
  const [a, setA] = useState(2), [start, setStart] = useState(1);
  const steps = useMemo(() => newtonRun(a, start), [a, start]);
  const player = usePlayer(steps.length, `${a} ${start}`), step = steps[player.at], root = Math.sqrt(a);
  const rows = [{ n: 0, x: start, error: Math.abs(start - root) }, ...steps.slice(0, player.at + 1).map((s, k) => ({ n: k + 1, x: s.next, error: s.error }))];
  const digits = (x: number) => { const [same, other] = agreed(x, root, 8); return <span><b style={{ color: 'var(--success)' }}>{same}</b>{other}</span>; };
  const status = player.last ? `${steps.length}回で √${a} との差が10億分の1以下になりました。` : `いまの点で接線を引き、横軸とぶつかる所を次の値にします。緑の数字は、もう正しい桁です。`;
  return <DemoCard title="接線をたどって √ に近づく">
    <Segments label="求めるもの" value={a} onChange={setA} options={[2, 10, 50].map(value => ({ value, label: `√${value}` }))} />
    <Segments label="最初の値" value={start} onChange={setStart} options={[1, 5, 20].map(value => ({ value, label: `${value} から` }))} />
    <Tangent a={a} step={step} />
    <MiniTable label="回数ごとの値と誤差" head={['回', '値', '誤差']} rows={rows.map(row => [row.n, digits(row.x), row.error < TINY ? '10⁻¹² 未満' : errorText(row.error)])} tone={r => r === rows.length - 1 ? 'on' : undefined} />
    <Status tone={player.last ? 'ok' : undefined}>{status}</Status>
    <PlayerButtons player={player} unit="回" />
    <DemoMetrics items={[{ label: '接線を使った回数', value: `${player.at + 1} 回`, accent: true }, { label: '範囲を半分ずつ縮める方法なら', value: `${halvings(a, Math.max(step.error, TINY))} 回` }]} />
  </DemoCard>;
}

export const demos: LessonDemos = {
  'tiles': Tiles,
  'newton': Newton,
};
