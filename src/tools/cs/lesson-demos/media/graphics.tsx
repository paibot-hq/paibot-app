import { useEffect, useMemo, useRef, useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoMetrics, DemoStepper, MiniTable, Note, Segments, Status, f, fmt, useElementWidth } from '../kit';
import { MOVES, SHAPE, TIP, apply, journey, project, rasterize, same, stage, together, type Move, type Point } from './graphics-math';

// media/graphics' demos. transform (step 3, and again in step 4): a shape moved by the steps the reader lines up, the same steps in the
// other order dashed beside it. render (step 6): two solids made into pixels one stage at a time, turned, on a coarser or finer grid.

const REACH = 8, MOST = 4;
// Whole and half numbers as they are, longer ones cut to two places.
const num = (x: number) => fmt(x, Number.isInteger(x) ? 0 : Number.isInteger(x * 2) ? 1 : 2);
const place = ([x, y]: Point) => `(${num(x)},\u00a0${num(y)})`;

function Transform() {
  const [moves, setMoves] = useState<readonly Move[]>([]);
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(260, Math.min(width, 440)), unit = w / (2 * REACH + 1);
  const X = (x: number) => w / 2 + x * unit, Y = (y: number) => w / 2 - y * unit;
  const all = together(moves), other = together([...moves].reverse()), path = journey(moves, TIP), last = path[path.length - 1];
  const outline = (points: readonly Point[]) => points.map(([x, y]) => `${X(x).toFixed(1)},${Y(y).toFixed(1)}`).join(' ');
  const shown = SHAPE.map(p => apply(all, p)), differs = moves.length > 1 && !same(all, other), outside = shown.some(p => p.some(v => Math.abs(v) > REACH + 0.5));
  const status = moves.length === 0 ? '灰色が元の図形です。下のボタンで、動かす手順を足してください。'
    : outside ? '図形が図の外まで出ました。「半分」を足すか、手順を減らしてください。'
      : moves.length === 1 ? `「${MOVES[moves[0]].label}」で、丸を付けた角は ${place(TIP)} から ${place(last)} へ移りました。`
        : differs ? '同じ手順でも、逆の順番（破線）では違う場所に着きます。' : 'この手順は、逆の順番にしても同じ場所に着きます。';
  return <DemoCard title="手順を並べて、図形を動かす">
    <div ref={ref} className={f.svgWrap}>
      <svg width={w} height={w} viewBox={`0 0 ${w} ${w}`} role="img" aria-label={`元の図形と、${moves.map(move => MOVES[move].label).join('、') || '何もしない'}の結果`}>
        {Array.from({ length: 2 * REACH + 1 }, (_, i) => i - REACH).map(k => <g key={k}>
          <line x1={X(k)} x2={X(k)} y1={0} y2={w} className={k ? f.sLine : f.sMuted} strokeWidth={k ? 0.7 : 1.5} />
          <line y1={Y(k)} y2={Y(k)} x1={0} x2={w} className={k ? f.sLine : f.sMuted} strokeWidth={k ? 0.7 : 1.5} />
        </g>)}
        <text x={w - 4} y={Y(0) - 5} textAnchor="end" className={f.tMuted}>x</text><text x={X(0) + 6} y={12} className={f.tMuted}>y</text>
        <polygon points={outline(SHAPE)} className={f.sMuted} strokeWidth={1.8} style={{ fill: 'var(--muted)', fillOpacity: .22 }} />
        {differs && <polygon points={outline(SHAPE.map(p => apply(other, p)))} className={`${f.sError} ${f.dash}`} strokeWidth={2} />}
        {moves.length > 0 && <polygon points={outline(shown)} className={f.sAccent} strokeWidth={2.4} style={{ fill: 'var(--accent)', fillOpacity: .28 }} />}
        <circle cx={X(TIP[0])} cy={Y(TIP[1])} r={3.5} className={f.fMuted} />
        {[-5, 5].map(k => <g key={k}><text x={X(k)} y={Y(0) + 14} textAnchor="middle" className={f.tMuted} paintOrder="stroke" stroke="var(--surface)" strokeWidth={3}>{num(k)}</text><text x={X(0) - 5} y={Y(k) + 4} textAnchor="end" className={f.tMuted} paintOrder="stroke" stroke="var(--surface)" strokeWidth={3}>{num(k)}</text></g>)}
        {moves.length > 0 && <circle cx={X(last[0])} cy={Y(last[1])} r={4.5} className={f.fAccent} />}
      </svg>
    </div>
    <Status tone={outside ? 'warn' : undefined}>{status}</Status>
    <div className={f.row} role="group" aria-label="手順を足す">
      {(Object.keys(MOVES) as Move[]).map(move => <button key={move} type="button" className={f.button} disabled={moves.length >= MOST} onClick={() => setMoves([...moves, move])}>{MOVES[move].label}</button>)}
    </div>
    <MiniTable label="手順ごとの、丸を付けた角の座標" head={['手順', '計算', '点']} rows={[['はじめ', '', place(path[0])], ...moves.map((move, i) => [MOVES[move].label, MOVES[move].rule, place(path[i + 1])])]} tone={(row, column) => column === 2 && row === moves.length ? 'on' : undefined} />
    <div className={f.row}>
      <button type="button" className={f.button} disabled={moves.length < 2} onClick={() => setMoves([...moves].reverse())}>順番を逆にする</button>
      <button type="button" className={f.button} disabled={moves.length === 0} onClick={() => setMoves(moves.slice(0, -1))}>1つ取り消す</button>
      <button type="button" className={f.button} disabled={moves.length === 0} onClick={() => setMoves([])}>全部消す</button>
    </div>
    <details className={f.more}><summary>1つの行列にまとめると</summary>
      <MiniTable compact label="手順をまとめた3行3列の行列" head={['x に', 'y に', '1 に']} rows={[[all[0], all[1], all[2]].map(num), [all[3], all[4], all[5]].map(num), ['0', '0', '1']]} />
      <Note>1行目が新しい x、2行目が新しい y の計算です。手順がいくつあっても、点ごとの計算はこの表1つで済みます。</Note>
    </details>
  </DemoCard>;
}

const STAGES = [
  { value: 1, label: '点', says: 'モデルの中身は、角の点の座標だけです。遠近をつけて、画面のどこに来るかを計算しました。' },
  { value: 2, label: '線', says: '点と点の結び方もモデルに書いてあります。裏側の線まで、全部見えています。' },
  { value: 3, label: '面', says: '面を三角形に分け、中心が内側に入る画素を塗りました。遠近を見ずに塗るので、後から塗った青がいつも上に来ます。' },
  { value: 4, label: '奥', says: '画素ごとに「いちばん近い面」だけを残しました。前後は正しくなりましたが、まだ平らに見えます。' },
  { value: 5, label: '光', says: '面の向きと光の向きから、明るさを計算しました。色の濃さが変わるだけで、急に立体に見えます。' },
] as const;
const SIZES = [{ value: 24, label: '24画素' }, { value: 48, label: '48画素' }, { value: 192, label: '192画素' }];

function Render() {
  const [step, setStep] = useState(1);
  const [size, setSize] = useState(48);
  const [degrees, setDegrees] = useState(305);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scene = useMemo(() => stage(degrees), [degrees]);
  const picture = useMemo(() => rasterize(scene, size, { depth: step >= 4, light: step >= 5 }), [scene, size, step]);
  useEffect(() => {
    const context = canvas.current?.getContext('2d');
    if (!context) return;
    const image = context.createImageData(size, size);
    image.data.set(picture.pixels);
    context.putImageData(image, 0, 0);
  }, [picture, size, step]);
  const dots = scene.points.map(point => project(point).map(v => v * 100) as [number, number]);
  const label = `オレンジの箱と青い柱。工程は「${STAGES[step - 1].label}」まで`;
  const box = { display: 'block', width: '100%', maxWidth: 300, aspectRatio: '1', margin: '0 auto', background: 'var(--bg)', border: '1px solid var(--line)', borderRadius: 8 } as const;
  return <DemoCard title="座標の表が、絵になるまで">
    <Segments label="どの工程まで進めるか" value={step} onChange={setStep} options={STAGES} />
    {step <= 2
      ? <svg viewBox="0 0 100 100" role="img" aria-label={label} style={box}>
        {step === 2 && scene.edges.map(([a, b], i) => <line key={i} x1={dots[a][0]} y1={dots[a][1]} x2={dots[b][0]} y2={dots[b][1]} className={f.sText} strokeWidth={0.6} />)}
        {dots.map(([x, y], i) => <circle key={i} cx={x} cy={y} r={1.5} className={i < 8 ? f.fText : f.fAccent} />)}
      </svg>
      : <canvas ref={canvas} key={size} width={size} height={size} role="img" aria-label={label} style={{ ...box, imageRendering: 'pixelated' }} />}
    <Status>{STAGES[step - 1].says}</Status>
    <DemoStepper label="回す角度" valueText={`${degrees}°`} min={0} max={355} step={5} wrap value={degrees} onChange={value => setDegrees((value + 360) % 360)} />
    {step >= 3 && <Segments label="画面の細かさ" value={size} onChange={setSize} options={SIZES} />}
    <DemoMetrics items={[
      { label: 'モデルの点の数', value: `${scene.points.length} 個` },
      { label: '塗った画素の数', value: step >= 3 ? `${picture.filled.toLocaleString('ja-JP')} 個` : 'まだ 0 個', accent: true },
    ]} />
    <Note>角度や画面の細かさを変えても、モデルの点は16個のままです。そのつど、座標から絵を作り直しています。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'transform': Transform,
  'render': Render,
};
