import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt } from '../../ai-ds/demos/shared';
import type { WorkshopLab } from '../../workshop/labs';
import { Bar, Choices, DataTable, Plot, clamp, curve, type PlotScale } from '../../workshop/labs/parts';
import { NumbersField, halo, readNumbers } from './parts';
import { mean, sd } from './random';
import { ALL_SUMMER, ANSCOMBE, BILLS, HOURS_SCORES, SQUARE, STUDENTS, SUMMER, cloud, correlation, covariance, xs, ys, type Point } from './study-math';

// 課題3「勉強時間と点数は関係ある？」's demos:
//   scatter   eight students, a point each (lesson 1)
//   quadrants which of the four rooms around the means each is in, and the product of its distances (lesson 2)
//   units     hours or minutes: the covariance changes, the correlation does not (lesson 3)
//   dial      what each correlation looks like (lesson 3)
//   outlier   one point drags the correlation of five (lesson 4)
//   anscombe  four sets with the same correlation (lesson 4)
//   summer    ice cream and swimmers in trouble, all days or days alike (lesson 5)
//   own       the correlation of the reader's own two columns (lesson 5)

const TEST = { x: [0, 10] as const, y: [40, 85] as const, ratio: 0.85, xTicks: [0, 2, 4, 6, 8, 10], yTicks: [40, 50, 60, 70, 80], xLabel: '勉強時間（時間）', yLabel: '点数' };
const HOURS = mean(xs(HOURS_SCORES)), SCORE = mean(ys(HOURS_SCORES));

// Students whose letter goes to the left of the point, where another is close by.
const LEFT = ['B', 'D'];
function Students({ scale: { X, Y }, picked, onPick }: { scale: PlotScale; picked?: number; onPick?: (i: number) => void }) {
  return <>{STUDENTS.map((s, i) => <g key={s.name} onClick={onPick && (() => onPick(i))} style={onPick && { cursor: 'pointer' }}>
    <circle cx={X(s.hours)} cy={Y(s.score)} r={i === picked ? 8 : 5.5} className={i === picked ? f.fAccent : f.fText} />
    <text x={X(s.hours) + (LEFT.includes(s.name) ? -9 : 9)} y={Y(s.score) + 4} textAnchor={LEFT.includes(s.name) ? 'end' : 'start'} style={halo} className={i === picked ? f.tAccent : f.tText}>{s.name}</text>
  </g>)}</>;
}
const points = (at: readonly Point[], { X, Y }: PlotScale, className = f.fText, r = 5) => at.map(([x, y], i) => <circle key={i} cx={X(x)} cy={Y(y)} r={r} className={className} />);

function Scatter() {
  const [picked, setPicked] = useState<number | null>(null);
  const s = picked === null ? null : STUDENTS[picked];
  return <DemoCard title="1人を、1つの点にする">
    <Plot {...TEST} label="8人の勉強時間と点数の散布図" over={scale => <Students scale={scale} picked={picked ?? undefined} onPick={setPicked} />}>
      {({ X, Y }) => s && <><line x1={X(s.hours)} x2={X(s.hours)} y1={Y(40)} y2={Y(s.score)} className={`${f.sMuted} ${f.dash}`} /><line x1={X(0)} x2={X(s.hours)} y1={Y(s.score)} y2={Y(s.score)} className={`${f.sMuted} ${f.dash}`} /></>}
    </Plot>
    <Choices label="生徒" options={STUDENTS.map((student, i) => [`${student.name}さん`, i] as const)} isPicked={v => v === picked} onPick={setPicked} />
    <p className={f.status} aria-live="polite">{s ? `${s.name}さん：${s.hours}時間 勉強して、${s.score}点` : '生徒を選ぶと、時間と点数が出ます'}</p>
    <p className={f.readout}>8人のデータは、練習用に作ったものです。</p>
  </DemoCard>;
}

function Quadrants() {
  const [picked, setPicked] = useState(7);
  const [all, setAll] = useState(false);
  const s = STUDENTS[picked], dx = s.hours - HOURS, dy = s.score - SCORE;
  const tone = dx * dy > 0 ? '同じ向き' : dx * dy < 0 ? '逆向き' : 'どちらでもない';
  return <DemoCard title="平均で、4つの部屋に分ける">
    <Plot {...TEST} label="平均の線で4つに分けた散布図" over={scale => <Students scale={scale} picked={picked} onPick={setPicked} />}>
      {({ X, Y }) => <>
        <rect x={X(HOURS)} y={Y(85)} width={X(10) - X(HOURS)} height={Y(SCORE) - Y(85)} className={f.fSoft} />
        <rect x={X(0)} y={Y(SCORE)} width={X(HOURS) - X(0)} height={Y(40) - Y(SCORE)} className={f.fSoft} />
        <line x1={X(HOURS)} x2={X(HOURS)} y1={Y(40)} y2={Y(85)} className={`${f.sText} ${f.dash}`} /><line x1={X(0)} x2={X(10)} y1={Y(SCORE)} y2={Y(SCORE)} className={`${f.sText} ${f.dash}`} />
      </>}
    </Plot>
    <Choices label="生徒" options={STUDENTS.map((student, i) => [student.name, i] as const)} isPicked={v => v === picked} onPick={setPicked} />
    <p className={f.status} aria-live="polite">{s.name}さん：時間の差 {fmt(dx, 0)}　点数の差 {fmt(dy, 0)}　かけると {fmt(dx * dy, 0)}（{tone}）</p>
    <p className={f.readout}>点線は平均（5時間と 60点）。色のついた部屋では、かけ算がプラスになります。</p>
    <div className={f.row}><button type="button" className={f.button} aria-pressed={all} onClick={() => setAll(!all)}>8人全員の答えを見る</button></div>
    {all && <p className={f.readout}>8人のかけ算：{STUDENTS.map(t => fmt((t.hours - HOURS) * (t.score - SCORE), 0)).join('、')}。平均は <b>{fmt(covariance(HOURS_SCORES), 0)}</b>。</p>}
  </DemoCard>;
}

function Units() {
  const [minutes, setMinutes] = useState(false);
  const by = minutes ? 60 : 1, data = HOURS_SCORES.map(([x, y]) => [x * by, y] as const);
  return <DemoCard title="時間で測るか、分で測るか">
    <Choices label="勉強時間の単位" options={[['時間で測る', false], ['分で測る', true]] as const} isPicked={v => v === minutes} onPick={setMinutes} />
    <Plot {...TEST} x={[0, 10 * by]} xTicks={TEST.xTicks.map(v => v * by)} xLabel={`勉強時間（${minutes ? '分' : '時間'}）`} label="8人の散布図" over={scale => points(data, scale)} />
    <DataTable head={['', '値']} rows={[
      ['共分散', fmt(covariance(data), 0)],
      [`勉強時間の標準偏差（${minutes ? '分' : '時間'}）`, fmt(sd(xs(data)), 0)],
      ['点数の標準偏差（点）', fmt(sd(ys(data)), 0)],
    ]} />
    <p className={f.status} aria-live="polite">{fmt(covariance(data), 0)} ÷ ({fmt(sd(xs(data)), 0)} × {fmt(sd(ys(data)), 0)}) = {fmt(correlation(data), 1)}</p>
  </DemoCard>;
}

const FRAME = { x: [-3.2, 3.2] as const, y: [-3.2, 3.2] as const, square: true, maxHeight: 300 };
const words = (r: number) => (Math.abs(r) > 0.995 ? '一直線に並びます' : Math.abs(r) >= 0.7 ? 'はっきりした傾向があります' : Math.abs(r) >= 0.4 ? 'ゆるやかな傾向があります' : Math.abs(r) >= 0.2 ? 'かすかな傾向があります' : '直線的な傾向は、ほとんど見えません');
function Dial() {
  const [r, setR] = useState(0);
  return <DemoCard title="相関係数を動かして、散らばり方を見る">
    <Plot {...FRAME} label={`相関係数 ${fmt(r, 1)} の散布図`} over={scale => points(cloud(r), scale, f.fAccent)}>
      {({ X, Y }) => <><line x1={X(-3.2)} x2={X(3.2)} y1={Y(0)} y2={Y(0)} className={f.sLine} /><line x1={X(0)} x2={X(0)} y1={Y(-3.2)} y2={Y(3.2)} className={f.sLine} /></>}
    </Plot>
    <p className={f.status} aria-live="polite">相関係数 {fmt(r, 1)}：{words(r)}</p>
    <DemoStepper label="相関係数" valueText={fmt(r, 1)} min={-1} max={1} step={0.1} value={r} onChange={setR} />
  </DemoCard>;
}

function Outlier() {
  const [at, setAt] = useState(2);
  const r = correlation([...SQUARE, [at, at]]);
  return <DemoCard title="1つの点だけを、遠くへ動かす">
    <Plot label={`5つの点と、動かせる1つの点。相関係数 ${fmt(r)}`} x={[0, 11]} y={[0, 11]} square maxHeight={300} over={scale => <>{points(SQUARE, scale, f.fText, 6)}<circle cx={scale.X(at)} cy={scale.Y(at)} r={8} className={f.sError} strokeWidth={3} /></>}>
      {({ X, Y }) => <><line x1={X(0)} x2={X(11)} y1={Y(0)} y2={Y(0)} className={f.sText} /><line x1={X(0)} x2={X(0)} y1={Y(0)} y2={Y(11)} className={f.sText} /></>}
    </Plot>
    <p className={f.status} data-tone={r > 0.7 ? 'warn' : undefined} aria-live="polite">相関係数 {fmt(r)}</p>
    <DemoStepper label="赤い輪の点の位置（右上へ）" valueText={`${at}`} min={2} max={10} step={1} value={at} onChange={setAt} />
    <p className={f.readout}>黒い5つの点は、まったく動いていません。</p>
  </DemoCard>;
}

function Anscombe() {
  const [at, setAt] = useState(0);
  const data = ANSCOMBE[at];
  return <DemoCard title="相関係数が同じ、4組のデータ">
    <Choices label="データの組" options={ANSCOMBE.map((_, i) => [`${i + 1}組目`, i] as const)} isPicked={v => v === at} onPick={setAt} />
    <Plot label={`${at + 1}組目の散布図`} x={[2, 20]} y={[2, 14]} xTicks={[5, 10, 15, 20]} yTicks={[4, 8, 12]} over={scale => points(data, scale, f.fAccent, 6)}>
      {scale => <path d={curve(x => 3 + 0.5 * x, 2, 20, scale, 2)} className={f.sMuted} strokeWidth={2} />}
    </Plot>
    <p className={f.status} aria-live="polite">横の平均 {fmt(mean(xs(data)), 1)}　縦の平均 {fmt(mean(ys(data)), 1)}　相関係数 {fmt(correlation(data))}</p>
    <p className={f.readout}>統計学者のアンスコムが1973年の論文で、図の大切さを示すために作ったデータです。灰色の線は、点の間を通る直線。4組とも、ほぼ同じ直線になります。</p>
  </DemoCard>;
}

const SHOWN = [['全部の日', -1], ...SUMMER.map((day, i) => [`${day.kind}だけ`, i] as const)] as const;
const TONES = [f.fOk, f.fMuted, f.fAccent] as const;
function Summer() {
  const [at, setAt] = useState<number>(-1);
  const data: readonly Point[] = at < 0 ? ALL_SUMMER : SUMMER[at].points, r = correlation(data);
  return <DemoCard title="アイスの売り上げと、水の事故">
    <Choices label="どの日を見るか" options={SHOWN} isPicked={v => v === at} onPick={setAt} />
    <Plot label={`アイスの売り上げと水の事故の散布図。相関係数 ${fmt(r)}`} x={[0, 60]} y={[0, 9]} xTicks={[0, 20, 40, 60]} yTicks={[0, 2, 4, 6, 8]} xLabel="アイスの売り上げ（個）" yLabel="水の事故（件）"
      over={scale => SUMMER.map((day, i) => <g key={day.kind} opacity={at < 0 || at === i ? 1 : 0.15}>{points(day.points, scale, TONES[i], 6)}</g>)} />
    <p className={f.readout}>緑は涼しい日、灰色は暖かい日、青は暑い日。考え方を見るために作った数字で、実際の記録ではありません。</p>
    <p className={f.status} aria-live="polite">{at < 0 ? '全部の日' : SUMMER[at].kind}の相関係数 {fmt(r)}</p>
  </DemoCard>;
}

function Own() {
  const [a, setA] = useState(xs(HOURS_SCORES).join(' '));
  const [b, setB] = useState(ys(HOURS_SCORES).join(' '));
  const x = readNumbers(a), y = readNumbers(b);
  const ok = x.length === y.length && x.length >= 3 && sd(x) > 0 && sd(y) > 0;
  const data = ok ? x.map((v, i) => [v, y[i]] as const) : [], r = ok ? correlation(data) : 0;
  const range = (v: readonly number[]) => { const lo = Math.min(...v), hi = Math.max(...v), pad = (hi - lo) * 0.1; return [lo - pad, hi + pad] as const; };
  const digits = (v: readonly number[]) => (v.every(Number.isInteger) ? 0 : 1);
  return <DemoCard title="相関係数の計算機">
    <NumbersField label="横の数字（スペースか改行で区切る。1,200 のような桁のコンマは入れない）" value={a} onChange={setA} />
    <NumbersField label="縦の数字（横と同じ順番で）" value={b} onChange={setB} />
    {ok ? <>
      <Plot label={`入れたデータの散布図。相関係数 ${fmt(r)}`} x={range(x)} y={range(y)} xTicks={[Math.min(...x), Math.max(...x)]} yTicks={[Math.min(...y), Math.max(...y)]} tick={v => fmt(v, Math.max(digits(x), digits(y)))} over={scale => points(data, scale, f.fAccent)} />
      <Bar label="関係の強さ" share={clamp(Math.abs(r), 0, 1)} value={fmt(r)} strong labelWidth="6em" />
      <p className={f.status} aria-live="polite">{x.length}組　相関係数 {fmt(r)}：{words(r)}</p>
      {x.length < 10 && <p className={f.readout}>組の数が少ないと、関係がなくても大きな相関係数が出ることがあります。</p>}
    </> : <p className={f.status}>{x.length !== y.length ? `個数がそろっていません（横 ${x.length}個、縦 ${y.length}個）` : x.length < 3 ? '3組以上入れてください。' : '片方の数字が全部同じだと、相関係数は計算できません。'}</p>}
    <p className={f.readout}>入れた数字はこの画面の中だけで使い、どこにも送りません。</p>
  </DemoCard>;
}

function Bills() {
  const [shown, setShown] = useState(false);
  return <DemoCard title="気温と、1か月の電気代">
    <Plot label={`気温と電気代の散布図。U の字の形${shown ? '。相関係数は 0' : ''}`} x={[-2, 32]} y={[0, 17]} xTicks={[0, 10, 20, 30]} yTicks={[0, 5, 10, 15]} xLabel="平均気温（℃）" yLabel="電気代（千円）" over={scale => points(BILLS, scale, f.fAccent, 6)} />
    <div className={f.row}><button type="button" className={f.button} aria-pressed={shown} onClick={() => setShown(!shown)}>相関係数を見る</button></div>
    <p className={f.status} aria-live="polite">{shown ? `相関係数 ${fmt(correlation(BILLS))}` : '図の形を見て、予想してから押してください'}</p>
    <p className={f.readout}>考え方を見るために作った数字です。</p>
  </DemoCard>;
}

export const lab: WorkshopLab = {
  demos: { scatter: Scatter, quadrants: Quadrants, units: Units, dial: Dial, outlier: Outlier, bills: Bills, anscombe: Anscombe, summer: Summer, own: Own },
  Preview: () => <Plot {...TEST} label="8人の勉強時間と点数の散布図" over={scale => <Students scale={scale} />} />,
};
