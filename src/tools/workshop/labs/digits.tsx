import { useRef, useState, type PointerEvent } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt } from '../../ai-ds/demos/shared';
import netFile from './digits-net.json';
import { DETECTORS, DETECTOR_B, TEST_IMAGES, TINY, TINY_RATE, TINY_T, TINY_X, dot, multiply, rasterize, readDigit, relu, runTiny, slopesTiny, stepTiny, type NetFile, type Point } from './digits-math';
import type { WorkshopLab } from './index';
import { Bar, Choices, DataTable, Plot, polyline } from './parts';

// 課題4「手書き数字を読む」's demos:
//   draw      the finished reader: draw a digit, a real small network reads it (lesson 1)
//   pixels    a digit as 8 × 8 numbers (lesson 1)
//   neuron    one neuron looking for a bar in a 3 × 3 picture (lesson 2)
//   matrix    a matrix times a vector, row by row (lesson 3)
//   layers    what each layer of the real network says about a digit (lesson 3)
//   chain     a nudge of a weight passed on through two gears (lesson 4)
//   update    the smallest two-layer network trained by hand (lesson 5)
//   growth    how the real network got better, and what it still misreads (lesson 5)

const NET: NetFile = netFile;

function Pixels({ values, size = 160, numbers = false, label }: { values: readonly number[]; size?: number; numbers?: boolean; label: string }) {
  const side = Math.sqrt(values.length);
  return <svg viewBox={`0 0 ${side} ${side}`} width={size} height={size} role="img" aria-label={label} style={{ display: 'block', maxWidth: '100%', height: 'auto', border: '1px solid var(--line)', borderRadius: 4 }}>
    {values.map((v, i) => <g key={i}>
      <rect x={i % side} y={Math.floor(i / side)} width={1.01} height={1.01} className={f.fText} fillOpacity={v / 16} />
      {numbers && <text x={i % side + 0.5} y={Math.floor(i / side) + 0.66} textAnchor="middle" fontSize={0.46} fill={v > 8 ? 'var(--bg)' : 'var(--text)'}>{v}</text>}
    </g>)}
  </svg>;
}

function ScoreBars({ scores, digit, all = false }: { scores: readonly number[]; digit: number; all?: boolean }) {
  const top = Math.max(...scores), low = Math.min(...scores);
  const order = scores.map((score, d) => ({ score, d }));
  if (!all) order.sort((a, b) => b.score - a.score).splice(3);
  return <div style={{ display: 'grid', gap: '.25rem' }}>
    {order.map(({ score, d }) => <Bar key={d} label={`「${d}」の点数`} share={top === low ? 0 : (score - low) / (top - low)} value={fmt(score, 1)} tone={d === digit ? 'accent' : 'muted'} strong={d === digit} />)}
  </div>;
}

const PAD = 100;
function Draw() {
  const [strokes, setStrokes] = useState<Point[][]>([]);
  const drawing = useRef(false);
  const at = (event: PointerEvent<SVGSVGElement>): Point => {
    const box = event.currentTarget.getBoundingClientRect();
    return [(event.clientX - box.left) / box.width * PAD, (event.clientY - box.top) / box.height * PAD];
  };
  const down = (event: PointerEvent<SVGSVGElement>) => {
    const p = at(event);
    drawing.current = true;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    setStrokes(all => [...all, [p]]);
  };
  const move = (event: PointerEvent<SVGSVGElement>) => {
    if (!drawing.current) return;
    const p = at(event);
    setStrokes(all => {
      const last = all[all.length - 1], end = last?.[last.length - 1];
      return !end || Math.hypot(p[0] - end[0], p[1] - end[1]) < 1.5 ? all : [...all.slice(0, -1), [...last, p]];
    });
  };
  const up = () => { drawing.current = false; };
  const pixels = rasterize(strokes), empty = strokes.length === 0;
  const { scores, digit } = readDigit(NET, pixels);
  return <DemoCard title="完成形：数字を1つ書いてみる">
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '.9rem', alignItems: 'end' }}>
      <div>
        <p className={f.readout}>ここに指やマウスで書く</p>
        <svg viewBox={`0 0 ${PAD} ${PAD}`} width={180} height={180} role="img" aria-label="数字を書く欄"
          onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
          style={{ display: 'block', touchAction: 'none', cursor: 'crosshair', border: '2px solid var(--accent)', borderRadius: 8, background: 'var(--bg)' }}>
          {strokes.map((stroke, i) => stroke.length === 1 ? <circle key={i} cx={stroke[0][0]} cy={stroke[0][1]} r={3.5} className={f.fText} />
            : <polyline key={i} points={stroke.map(p => p.join(',')).join(' ')} className={f.sText} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />)}
        </svg>
      </div>
      <div>
        <p className={f.readout}>AIに見えているもの</p>
        <Pixels values={pixels} size={110} label="書いた数字を 8 × 8 に縮めたもの" />
      </div>
    </div>
    <p className={f.status} aria-live="polite">{empty ? '0〜9 のどれか1つを、大きめに書いてください。' : `AIの答え：「${digit}」`}</p>
    {!empty && <ScoreBars scores={scores} digit={digit} />}
    <div className={f.row}><button type="button" className={f.button} onClick={() => setStrokes([])}>消して書き直す</button></div>
    <p className={f.readout}>書いた数字は、この画面の中だけで使います。</p>
  </DemoCard>;
}

const DIGITS = NET.samples.map((_, d) => [`${d}`, d] as const);
function PixelNumbers() {
  const [d, setD] = useState(3);
  return <DemoCard title="AIの目には、数の表に見えている">
    <Choices label="見る数字" options={DIGITS} isPicked={v => v === d} onPick={setD} />
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', justifyItems: 'center' }}><Pixels values={NET.samples[d]} size={300} numbers label={`人が書いた「${d}」の、64個の濃さ`} /></div>
    <p className={f.readout} style={{ overflowWrap: 'anywhere' }}>1列に並べると：({NET.samples[d].slice(0, 24).join(', ')}, …)　全部で64個</p>
    <p className={f.readout}>0 は何も書かれていないマス、16 はいちばん濃く書かれたマス。画像：UCI「Optical Recognition of Handwritten Digits」（Alpaydin・Kaynak、CC BY 4.0）</p>
  </DemoCard>;
}

type Detector = keyof typeof DETECTORS;
const PICTURES: readonly (readonly [string, readonly number[]])[] = [
  ['縦棒の絵', [0, 1, 0, 0, 1, 0, 0, 1, 0]], ['横棒の絵', [0, 0, 0, 1, 1, 1, 0, 0, 0]], ['全部ぬる', Array<number>(9).fill(1)], ['全部けす', Array<number>(9).fill(0)],
];
function Neuron() {
  const [kind, setKind] = useState<Detector>('縦棒');
  const [picture, setPicture] = useState<readonly number[]>(PICTURES[0][1]);
  const weights = DETECTORS[kind], z = dot(weights, picture) + DETECTOR_B, out = relu(z);
  return <DemoCard title="1個のニューロンに、絵を見せる">
    <Choices label="探す形" options={(Object.keys(DETECTORS) as Detector[]).map(k => [`${k}を探す`, k] as const)} isPicked={v => v === kind} onPick={setKind} />
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '1.2rem' }}>
      <div>
        <p className={f.readout}>絵（マスを押すと変わる）</p>
        <div role="group" aria-label="3 × 3 の絵" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 46px)', gap: 2, marginTop: 4 }}>
          {picture.map((v, i) => <button key={i} type="button" aria-pressed={v === 1} aria-label={`${Math.floor(i / 3) + 1}行${i % 3 + 1}列`}
            onClick={() => setPicture(picture.map((old, j) => (j === i ? 1 - old : old)))}
            style={{ height: 46, border: '1px solid var(--line)', borderRadius: 4, background: v ? 'var(--text)' : 'var(--bg)', color: v ? 'var(--bg)' : 'var(--text)', font: 'inherit', cursor: 'pointer' }}>{v}</button>)}
        </div>
      </div>
      <div>
        <p className={f.readout}>重み</p>
        <div aria-hidden="true" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 46px)', gap: 2, marginTop: 4 }}>
          {weights.map((w, i) => <span key={i} style={{ height: 46, display: 'grid', placeItems: 'center', borderRadius: 4, border: '1px solid var(--line)', fontWeight: 700, color: w > 0 ? 'var(--success)' : 'var(--error)' }}>{fmt(w, 0)}</span>)}
        </div>
      </div>
    </div>
    <div className={f.row}>{PICTURES.map(([name, value]) => <button key={name} type="button" className={f.button} onClick={() => setPicture(value)}>{name}</button>)}</div>
    <p className={f.readout}>重みをかけて足す：{fmt(z - DETECTOR_B, 0)}　b = {fmt(DETECTOR_B, 0)} を足す：{fmt(z, 0)}</p>
    <p className={f.status} data-tone={out > 0 ? 'ok' : undefined} aria-live="polite">出力 {fmt(out, 0)}{out > 0 ? `。「${kind}だ！」と反応しています` : '。反応なし'}</p>
  </DemoCard>;
}

const MATRIX = [[1, 2], [3, -1]] as const;
function Matrix() {
  const [x, setX] = useState<readonly [number, number]>([2, 1]);
  const [row, setRow] = useState(0);
  const y = multiply(MATRIX, x), r = MATRIX[row];
  const cell = (on: boolean) => ({ padding: '.4rem .7rem', textAlign: 'center' as const, borderRadius: 6, minWidth: '1.6em', background: on ? 'color-mix(in srgb, var(--accent) 20%, transparent)' : undefined, fontWeight: on ? 700 : 400 });
  const bracket = { borderLeft: '2px solid var(--text)', borderRight: '2px solid var(--text)', borderRadius: 8, padding: '.2rem', display: 'grid', gap: 2 };
  return <DemoCard title="行列とベクトルのかけ算を、1行ずつ">
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '.6rem', fontSize: '1.15rem', fontVariantNumeric: 'tabular-nums' }}>
      <div style={bracket}>{MATRIX.map((line, i) => <div key={i} style={{ display: 'flex', gap: 2 }}>{line.map((v, j) => <span key={j} style={cell(i === row)}>{fmt(v, 0)}</span>)}</div>)}</div>
      <div style={bracket}>{x.map((v, j) => <span key={j} style={cell(true)}>{fmt(v, 0)}</span>)}</div>
      <span>=</span>
      <div style={bracket}>{y.map((v, i) => <span key={i} style={cell(i === row)}>{fmt(v, 0)}</span>)}</div>
    </div>
    <Choices label="見る行" options={[['1行目（ニューロン1）', 0], ['2行目（ニューロン2）', 1]] as const} isPicked={v => v === row} onPick={setRow} />
    <p className={f.status} aria-live="polite">{row + 1}行目：{r[0]} × {fmt(x[0], 0)} + {r[1] < 0 ? `(${fmt(r[1], 0)})` : r[1]} × {fmt(x[1], 0)} = {fmt(y[row], 0)}</p>
    <DemoStepper label="入力 1つ目" valueText={fmt(x[0], 0)} min={0} max={5} step={1} value={x[0]} onChange={v => setX([v, x[1]])} />
    <DemoStepper label="入力 2つ目" valueText={fmt(x[1], 0)} min={0} max={5} step={1} value={x[1]} onChange={v => setX([x[0], v])} />
  </DemoCard>;
}

function Layers() {
  const [d, setD] = useState(3);
  const { hidden, scores, digit } = readDigit(NET, NET.samples[d]);
  const top = Math.max(...hidden);
  return <DemoCard title="本物のネットの中をのぞく">
    <Choices label="見せる数字" options={DIGITS} isPicked={v => v === d} onPick={setD} />
    <p className={f.readout}>① 入力：64個の数</p>
    <div style={{ display: 'grid', justifyItems: 'center' }}><Pixels values={NET.samples[d]} size={120} label={`人が書いた「${d}」`} /></div>
    <p className={f.readout}>② 1層目：24個のニューロンの出力（色がはっきりしているほど強く反応、色なしは 0）</p>
    <div role="img" aria-label={`24個のうち ${hidden.filter(h => h > 0).length}個が反応`} style={{ display: 'grid', gridTemplateColumns: 'repeat(12, 1fr)', gap: 3 }}>
      {hidden.map((h, i) => <span key={i} style={{ height: 24, borderRadius: 4, border: '1px solid var(--line)', overflow: 'hidden' }}>
        <span style={{ display: 'block', height: '100%', background: 'var(--accent)', opacity: h / top }} />
      </span>)}
    </div>
    <p className={f.readout}>③ 2層目：10個の点数</p>
    <ScoreBars scores={scores} digit={digit} all />
    <p className={f.status} aria-live="polite">点数がいちばん高い「{digit}」が答え</p>
  </DemoCard>;
}

const NUDGE = 0.01;
function Chain() {
  const [which, setWhich] = useState<'w1' | 'w2'>('w1');
  const [on, setOn] = useState(false);
  const net = on ? { ...TINY, [which]: TINY[which] + NUDGE } : TINY;
  const before = runTiny(TINY), now = runTiny(net), g = slopesTiny(TINY);
  const change = (a: number, b: number) => (Math.abs(a - b) < 1e-12 ? '変化なし' : `+${fmt(a - b, 4)}`);
  return <DemoCard title="重みを少し動かすと、変化が伝わっていく">
    <Choices label="動かす重み" options={[['w1 を動かす', 'w1'], ['w2 を動かす', 'w2']] as const} isPicked={v => v === which} onPick={v => { setWhich(v); setOn(false); }} />
    <DataTable head={['', '式', '値', '変化']} rows={[
      ['h', `w1 × ${TINY_X}`, fmt(now.h, 2), change(now.h, before.h)],
      ['y', 'w2 × h', fmt(now.y, 2), change(now.y, before.y)],
      ['誤差 L', `(y − ${TINY_T})²`, fmt(now.loss, 4), change(now.loss, before.loss)],
    ]} />
    <div className={f.row}><button type="button" className={f.button} aria-pressed={on} onClick={() => setOn(!on)}>{which} を 0.01 増やす</button></div>
    <p className={f.status} aria-live="polite">{on ? `誤差の変化 ${fmt(now.loss - before.loss, 4)} ÷ 0.01 = 約 ${fmt((now.loss - before.loss) / NUDGE, 1)} 倍` : `w1 = ${TINY.w1}、w2 = ${TINY.w2}、正解は ${TINY_T}`}</p>
    <p className={f.readout}>{which === 'w1' ? `倍率のかけ算：y は h の ${TINY.w2}倍、L は y の ${g.dy}倍動く　→　${TINY.w2} × ${g.dy} = ${g.dw1}` : `倍率のかけ算：y は w2 の h = ${before.h}倍、L は y の ${g.dy}倍動く　→　${before.h} × ${g.dy} = ${g.dw2}`}</p>
  </DemoCard>;
}

function Update() {
  const [history, setHistory] = useState([TINY]);
  const net = history[history.length - 1], { h, y, loss } = runTiny(net), g = slopesTiny(net);
  const go = (steps: number) => { const next = [...history]; for (let i = 0; i < steps; i++) next.push(stepTiny(next[next.length - 1])); setHistory(next); };
  return <DemoCard title="いちばん小さなネットを学習させる">
    <Plot label={`${history.length - 1}回学習したあとの予測 ${fmt(y, 3)}`} x={[0, Math.max(10, history.length - 1)]} y={[4.5, 6.2]} xTicks={history.length <= 11 ? [0, 5, 10] : [0, history.length - 1]} yTicks={[4.5, 5, 5.5, 6]} xLabel="学習した回数" yLabel="予測 y"
      over={({ X, Y }) => <circle cx={X(history.length - 1)} cy={Y(y)} r={6} className={f.fText} />}>
      {scale => <>
        <line x1={scale.X(0)} x2={scale.w} y1={scale.Y(TINY_T)} y2={scale.Y(TINY_T)} className={`${f.sOk} ${f.dash}`} strokeWidth={2} />
        <path d={polyline(history.map((n, i) => [i, runTiny(n).y] as const), scale)} className={f.sAccent} strokeWidth={2.5} />
      </>}
    </Plot>
    <p className={f.status} data-tone={loss < 0.001 ? 'ok' : undefined} aria-live="polite">{history.length - 1}回目：予測 {fmt(y, 4)}（正解 {TINY_T}）、誤差 {fmt(loss, 4)}</p>
    <p className={f.readout}>w1 = {fmt(net.w1, 4)}、w2 = {fmt(net.w2, 4)}、h = {fmt(h, 4)}</p>
    <p className={f.readout}>傾き：w1 は {fmt(g.dw1, 3)}、w2 は {fmt(g.dw2, 3)}（学習率 {TINY_RATE}）</p>
    <div className={f.row}>
      <button type="button" className={f.button} onClick={() => go(1)}>1回学習</button>
      <button type="button" className={f.button} onClick={() => go(5)}>5回学習</button>
      <button type="button" className={f.button} onClick={() => setHistory([TINY])}>はじめから</button>
    </div>
  </DemoCard>;
}

function Growth() {
  const [at, setAt] = useState(0);
  const [epoch, right] = NET.history[at];
  const last = NET.history[NET.history.length - 1][0];
  return <DemoCard title="本物のネットの成長記録">
    <Plot label={`${epoch}周学習したとき、${TEST_IMAGES}枚のうち ${right}枚に正解`} x={[0, last]} y={[0, 100]} xTicks={[0, 20, 40, 60, 80, 100, 120]} yTicks={[0, 25, 50, 75, 100]} xLabel="学習した回数（全部の画像を1周で 1回）" yLabel="正解率（%）"
      over={({ X, Y }) => <circle cx={X(epoch)} cy={Y(100 * right / TEST_IMAGES)} r={6} className={f.fText} />}>
      {scale => <path d={polyline(NET.history.map(([e, r]) => [e, 100 * r / TEST_IMAGES] as const), scale)} className={f.sAccent} strokeWidth={2.5} />}
    </Plot>
    <p className={f.status} aria-live="polite">{epoch}周：初めて見る{TEST_IMAGES}枚のうち {right}枚に正解（{fmt(100 * right / TEST_IMAGES, 1)}%）</p>
    <DemoStepper label="学習した回数" valueText={`${epoch}周`} min={0} max={NET.history.length - 1} step={1} value={at} onChange={setAt} />
    <p className={f.readout}>最後まで間違えた {NET.wrong.length}枚。あなたなら読めますか？</p>
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(78px, 1fr))', gap: '.5rem' }}>
      {NET.wrong.map((w, i) => <figure key={i} style={{ margin: 0, fontSize: '.78rem', textAlign: 'center' }}>
        <div style={{ display: 'grid', justifyItems: 'center' }}><Pixels values={w.pixels} size={60} label={`正解は「${w.answer}」`} /></div>
        <figcaption>AI「{w.said}」<br />正解「{w.answer}」</figcaption>
      </figure>)}
    </div>
  </DemoCard>;
}

export const lab: WorkshopLab = {
  demos: { draw: Draw, pixels: PixelNumbers, neuron: Neuron, matrix: Matrix, layers: Layers, chain: Chain, update: Update, growth: Growth },
  // Ten digits people wrote, as the network sees them.
  Preview: () => <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '.5rem', justifyItems: 'center' }}>
    {NET.samples.map((values, d) => <Pixels key={d} values={values} size={52} label={`人が書いた「${d}」`} />)}
  </div>,
};
