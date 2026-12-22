import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt } from '../../ai-ds/demos/shared';
import type { WorkshopLab } from '../../workshop/labs';
import { Bar, Choices, DataTable, Plot, curve, type PlotScale } from '../../workshop/labs/parts';
import { NumbersField, StackedDots, count, readNumbers } from './parts';
import { mean, sd, variance } from './random';
import { DIARY, LINES, bellDays, hensachi, onTime, share, standard, within } from './trains-math';

// 課題2「どっちの電車が遅れにくい？」's demos:
//   diary     ten mornings of two lines, as noted and as dots (lesson 1)
//   margin    leave some minutes earlier: how many days in time (lesson 1)
//   squares   the distance of each day from the mean, squared into a real square (lesson 2)
//   band      the mean ± one standard deviation (lesson 3)
//   bell      more and more days of a line like A線, and the shares within 1 and 2 (lesson 4)
//   shape     B線 against the bell (lesson 4)
//   rare      the same delay on both lines, in standard deviations and 偏差値 (lesson 5)
//   own       mean and standard deviation of the reader's own numbers (lesson 5)

const AXIS = { x: [-1, 20] as const, xTicks: [0, 5, 10, 15, 20], xLabel: '遅れ（分）' };
const base = ({ X, Y }: PlotScale, from: number, to: number) => <line x1={X(from)} x2={X(to)} y1={Y(0)} y2={Y(0)} className={f.sText} />;

// One line's ten days; `red` marks days, `lines` draws the mean.
function Days({ at, red, average = true, band = 0, height = 0.38 }: { at: 0 | 1; red?: (late: number) => boolean; average?: boolean; band?: number; height?: number }) {
  const { name, late } = LINES[at], m = mean(late), s = sd(late);
  return <div>
    <p className={f.readout}><b>{name}</b>　10日分の遅れ</p>
    <Plot {...AXIS} x={band > 0 ? [-3, 20] : AXIS.x} label={`${name}の10日分の遅れ：${late.join('、')}分`} y={[0, 4]} ratio={height} maxHeight={124}
      over={scale => <>
        {average && <line x1={scale.X(m)} x2={scale.X(m)} y1={scale.Y(0)} y2={scale.Y(4)} className={`${f.sText} ${f.dash}`} strokeWidth={2} />}
        <StackedDots values={late} scale={scale} r={5.5} marked={v => !!red?.(v)} markedClass={f.sError} />
      </>}>
      {scale => <>
        {band > 0 && <rect x={scale.X(m - band * s)} width={scale.X(m + band * s) - scale.X(m - band * s)} y={scale.Y(4)} height={scale.Y(0) - scale.Y(4)} className={f.fSoft} />}
        {base(scale, -3, 20)}
      </>}
    </Plot>
  </div>;
}

function Diary() {
  const [view, setView] = useState<'table' | 'dots'>('table');
  return <DemoCard title="2つの路線の、10日分の記録">
    <Choices label="見方" options={[['メモのまま見る', 'table'], ['点にして並べる', 'dots']] as const} isPicked={v => v === view} onPick={setView} />
    {view === 'table' ? <DataTable head={['日', 'A線（分）', 'B線（分）']} rows={[...DIARY.map((d, i) => [`${i + 1}日目`, d.a, d.b] as const), ['平均', 5, 5] as const]} marked={10} />
      : <><Days at={0} /><Days at={1} /></>}
    <p className={f.readout}>{view === 'table' ? 'どちらも、遅れの平均は 5分です。記録は、練習用に作ったものです。' : '点1つが1日です。点線は平均の 5分。A線は平均のまわりに集まり、B線は大きく散らばっています。'}</p>
  </DemoCard>;
}

function Margin() {
  const [margin, setMargin] = useState(3);
  return <DemoCard title="何分早く出れば、間に合う？">
    {([0, 1] as const).map(at => <Days key={at} at={at} red={v => v > margin} average={false} />)}
    <DemoStepper label="余裕をもって早く出る時間" valueText={`${margin}分`} min={0} max={20} step={1} value={margin} onChange={setMargin} />
    <p className={f.readout}>赤い輪は、遅刻した日です。</p>
    {LINES.map(line => <Bar key={line.name} label={line.name} share={onTime(line.late, margin) / 10} value={`${onTime(line.late, margin)}日`} strong />)}
    <p className={f.status} aria-live="polite">{margin}分の余裕：10日のうち間に合うのは、A線 {onTime(LINES[0].late, margin)}日、B線 {onTime(LINES[1].late, margin)}日</p>
  </DemoCard>;
}

function Squares() {
  const [at, setAt] = useState<0 | 1>(0);
  const [day, setDay] = useState(9);
  const { name, late } = LINES[at], m = mean(late), gap = late[day] - m;
  return <DemoCard title="平均との差を、正方形にする">
    <Choices label="路線" options={[['A線', 0], ['B線', 1]] as const} isPicked={v => v === at} onPick={setAt} />
    <Plot label={`${name}の${late[day]}分の日。平均との差 ${gap}、二乗 ${gap * gap}`} x={[-1, 20]} y={[-1, 15]} square maxHeight={300} xTicks={[0, 5, 10, 15, 20]} xLabel="遅れ（分）"
      over={({ X, Y }) => <>
        <line x1={X(m)} x2={X(m)} y1={Y(-1)} y2={Y(15)} className={`${f.sText} ${f.dash}`} strokeWidth={2} />
        {late.map((v, i) => <circle key={i} cx={X(v)} cy={Y(-0.4) - late.slice(0, i).filter(u => u === v).length * 7} r={i === day ? 7 : 4.5} className={i === day ? f.fAccent : f.fText} />)}
      </>}>
      {({ X, Y }) => <rect x={X(Math.min(m, late[day]))} width={X(Math.abs(gap)) - X(0)} y={Y(Math.abs(gap))} height={Y(0) - Y(Math.abs(gap))} className={f.fAccent} opacity={0.35} />}
    </Plot>
    <DemoStepper label="日を選ぶ（遅れの小さい順）" valueText={`${day + 1}番目`} min={0} max={9} step={1} value={day} onChange={setDay} />
    <p className={f.status} aria-live="polite">{late[day]}分の日：差は {fmt(gap, 0)}分、二乗すると {fmt(gap * gap, 0)}</p>
    <p className={f.readout}>{name}の二乗：{late.map(v => fmt((v - m) ** 2, 0)).join('、')}</p>
    <p className={f.readout}>10日分を平均すると <b>{fmt(variance(late), 0)}</b>。これが{name}の分散です。</p>
  </DemoCard>;
}

function Band() {
  const [times, setTimes] = useState(1);
  return <DemoCard title="平均から、標準偏差の分だけ左右に広げる">
    <Choices label="広げる幅" options={[['標準偏差1つ分', 1], ['2つ分', 2]] as const} isPicked={v => v === times} onPick={setTimes} />
    {([0, 1] as const).map(at => <Days key={at} at={at} band={times} />)}
    <p className={f.status} aria-live="polite">{times === 1 ? '標準偏差' : '標準偏差の2つ分'}は、A線 {2 * times}分、B線 {6 * times}分</p>
    <p className={f.readout}>色のついた範囲に入る日：A線 {within(LINES[0].late, times)}日、B線 {within(LINES[1].late, times)}日（10日のうち）。</p>
  </DemoCard>;
}

const percent = (p: number) => `${fmt(100 * p, p === 1 ? 0 : 1)}%`;
const density = (x: number) => Math.exp(-((x - 5) ** 2) / 8) / (2 * Math.sqrt(2 * Math.PI));
function Bell() {
  const [days, setDays] = useState(10);
  const values = bellDays(days), counts = count(values, -3, 1, 16);
  const top = Math.max(0.22, ...counts.map(c => c / days)) * 1.08;
  return <DemoCard title="記録する日を、どんどん増やす">
    <Plot label={`${days}日分の遅れの分布`} x={[-3, 13]} y={[0, top]} xTicks={[-1, 1, 3, 5, 7, 9, 11]} tick={v => fmt(v, 0)} xLabel="遅れ（分。マイナスは早く着いた日）" ratio={0.5}>
      {scale => <>
        <rect x={scale.X(1)} width={scale.X(9) - scale.X(1)} y={scale.Y(top)} height={scale.Y(0) - scale.Y(top)} className={f.fSoft} />
        {counts.map((c, i) => <rect key={i} x={scale.X(i - 3) + 1} width={scale.X(1) - scale.X(0) - 2} y={scale.Y(c / days)} height={scale.Y(0) - scale.Y(c / days)} className={i - 3 >= 3 && i - 3 < 7 ? f.fAccent : f.fMuted} opacity={0.8} />)}
        <path d={curve(density, -3, 13, scale)} className={f.sText} strokeWidth={2} />
      </>}
    </Plot>
    <Choices label="記録する日数" options={[10, 100, 1000, 10000].map(d => [`${d}日`, d] as const)} isPicked={v => v === days} onPick={setDays} />
    <Bar labelWidth="10.5em" label="3〜7分（1つ分）" share={share(values, 1)} value={percent(share(values, 1))} />
    <Bar labelWidth="10.5em" label="1〜9分（2つ分）" share={share(values, 2)} value={percent(share(values, 2))} strong />
    <p className={f.readout}>平均 5分、標準偏差 2分の電車を、コンピュータで作りました。黒い曲線が、日数を増やしていくと近づく形です。</p>
  </DemoCard>;
}

function Shape() {
  const [at, setAt] = useState<0 | 1>(0);
  const { name, late } = LINES[at], m = mean(late), s = sd(late);
  const bell = (x: number) => 10 * 2 * Math.exp(-((x - m) ** 2) / (2 * s * s)) / (s * Math.sqrt(2 * Math.PI));
  return <DemoCard title="釣り鐘の形に、合っている？">
    <Choices label="路線" options={[['A線', 0], ['B線', 1]] as const} isPicked={v => v === at} onPick={setAt} />
    <Plot label={`${name}の10日分と、平均5分・標準偏差${s}分の釣り鐘形`} x={[-8, 21]} y={[0, 5.4]} xTicks={[-5, 0, 5, 10, 15, 20]} yTicks={[0, 1, 2, 3, 4, 5]} xLabel="遅れ（分）" tick={v => fmt(v, 0)} yLabel="日数（2分ごと）" ratio={0.5}>
      {scale => <>
        {count(late, -1, 2, 11).map((c, i) => <rect key={i} x={scale.X(2 * i - 1) + 1} width={scale.X(2) - scale.X(0) - 2} y={scale.Y(c)} height={scale.Y(0) - scale.Y(c)} className={f.fAccent} opacity={0.75} />)}
        <path d={curve(bell, -8, 21, scale)} className={f.sError} strokeWidth={2.5} />
      </>}
    </Plot>
    <p className={f.readout}>赤い曲線は、平均 5分、標準偏差 {fmt(s, 0)}分の釣り鐘の形です。</p>
    <p className={f.status} data-tone={at ? 'warn' : 'ok'} aria-live="polite">{at ? 'B線：山は左端にあり、右へ長いすそ。釣り鐘とは違います' : 'A線：平均のあたりに山があり、釣り鐘に近い形です'}</p>
  </DemoCard>;
}

function Rare() {
  const [late, setLate] = useState(9);
  return <DemoCard title="その遅れ、ふだんからどれくらい外れている？">
    <DemoStepper label="今日の遅れ" valueText={`${late}分`} min={0} max={20} step={1} value={late} onChange={setLate} />
    <DataTable head={['', '平均との差', '標準得点', '偏差値']} rows={LINES.map(line => {
      const z = standard(late, line.late);
      return [line.name, `${fmt(late - 5, 0)}分`, fmt(z, 1), fmt(hensachi(z), 0)];
    })} />
    <p className={f.status} aria-live="polite">{late}分の遅れは、A線では標準偏差 {fmt(standard(late, LINES[0].late), 1)}個分、B線では {fmt(standard(late, LINES[1].late), 1)}個分</p>
    <p className={f.readout}>平均はどちらも 5分、標準偏差はA線が 2分、B線が 6分です。標準得点は「標準偏差いくつ分か」、偏差値は次で説明します。</p>
  </DemoCard>;
}

function Own() {
  const [text, setText] = useState('0 0 1 1 1 3 4 10 11 19');
  const values = readNumbers(text), ok = values.length >= 2;
  const m = ok ? mean(values) : 0, s = ok ? sd(values) : 0;
  const farthest = ok ? values.reduce((a, b) => (Math.abs(b - m) > Math.abs(a - m) ? b : a)) : 0;
  return <DemoCard title="ばらつき計算機">
    <NumbersField label="数字を入れる（スペースか改行で区切る。1,200 のような桁のコンマは入れない）" value={text} onChange={setText} />
    {ok ? <>
      <p className={f.status} aria-live="polite">{values.length}個　平均 {fmt(m, 1)}　標準偏差 {fmt(s, 1)}</p>
      <p className={f.readout}>平均から標準偏差1つ分の範囲：{fmt(m - s, 1)} 〜 {fmt(m + s, 1)}。ここに {values.filter(v => Math.abs(v - m) <= s + 1e-9).length}個が入っています。</p>
      {s > 0 && <p className={f.readout}>平均からいちばん遠いのは {fmt(farthest, Number.isInteger(farthest) ? 0 : 1)}。標準偏差 {fmt(Math.abs(farthest - m) / s, 1)}個分、離れています。</p>}
      <p className={f.readout}>分散は、二乗の合計を個数で割って計算しています。表計算ソフトの STDEV.S は「個数 − 1」で割るので、少し大きい値になります。</p>
    </> : <p className={f.status}>数字を2個以上入れてください。</p>}
    <p className={f.readout}>入れた数字はこの画面の中だけで使い、どこにも送りません。</p>
  </DemoCard>;
}

export const lab: WorkshopLab = {
  demos: { diary: Diary, margin: Margin, squares: Squares, band: Band, bell: Bell, shape: Shape, rare: Rare, own: Own },
  Preview: () => <><Days at={0} /><Days at={1} /></>,
};
