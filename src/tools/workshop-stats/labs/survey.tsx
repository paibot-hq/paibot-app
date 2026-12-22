import { useRef, useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../ai-ds/demos/shared';
import type { WorkshopLab } from '../../workshop/labs';
import { Bar, Choices, Plot } from '../../workshop/labs/parts';
import { Histogram, WholeField, count } from './parts';
import { seeded, type Random } from './random';
import { FOLLOWERS, TRUTH, covers, hundredSurveys, interval, standardError, surveys } from './survey-math';

// 課題4「100人の調査で全国がわかる？」's demos:
//   sample     ask 100 people of a town, again and again (lesson 1)
//   many       the answers of many surveys pile up (lesson 2)
//   size       the same with more people asked: the pile narrows (lesson 3)
//   intervals  a hundred surveys with their intervals, and how many hold the truth (lesson 4)
//   bias       asking only the bakery's followers, however many (lesson 5)
//   report     yes out of n, turned into a report with its margin (lesson 5)

const percent = (p: number, digits = 0) => `${fmt(100 * p, digits)}%`;

// The generator of a demo: the same start everywhere, then it goes on from press to press.
function useRandom(seed: number) {
  const random = useRef<Random | null>(null);
  return { next: () => (random.current ??= seeded(seed)), reset: () => { random.current = null; } };
}

// 100 people as a 20 × 5 crowd, `yes` of them filled.
function Crowd({ yes }: { yes: number }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.min(420, Math.max(280, width)), s = w / 20;
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={s * 5} viewBox={`0 0 ${w} ${s * 5}`} role="img" aria-label={`100人のうちパン派は${yes}人`}>
      {Array.from({ length: 100 }, (_, i) => <circle key={i} cx={s * (i % 20 + 0.5)} cy={s * (Math.floor(i / 20) + 0.5)} r={s * 0.36} className={i < yes ? f.fAccent : f.sMuted} strokeWidth={1.5} />)}
    </svg>
  </div>;
}

function Sample() {
  const random = useRandom(13);
  const [results, setResults] = useState<number[]>([]);
  const last = results.at(-1);
  return <DemoCard title="町の100人に聞く">
    {last === undefined ? <p className={f.readout}>ボタンを押すと、町の1万人からくじ引きで100人を選んで聞きます。</p> : <Crowd yes={last} />}
    <div className={f.row}>
      <button type="button" className={f.button} onClick={() => setResults([...results, ...surveys(random.next(), 1, 100)].slice(-12))}>100人を選んで聞く</button>
      <button type="button" className={f.button} onClick={() => { random.reset(); setResults([]); }}>はじめから</button>
    </div>
    <p className={f.status} aria-live="polite">{last === undefined ? 'まだ調べていません' : `今回の100人では、パン派が ${last}人（${last}%）`}</p>
    {results.length > 1 && <p className={f.readout}>これまでの結果：{results.map(v => `${v}%`).join('、')}</p>}
    <p className={f.readout}>町も住民も、練習用に作ったものです。</p>
  </DemoCard>;
}

function Many() {
  const random = useRandom(7);
  const [shares, setShares] = useState<number[]>([]);
  const add = (times: number) => setShares([...shares, ...surveys(random.next(), times, 100)]);
  const counts = count(shares, 40, 2, 20), inside = shares.filter(v => v >= 50 && v <= 70).length;
  return <DemoCard title="同じ調査を、何度もやってみる">
    <Histogram label={`${shares.length}回の調査の結果の分布`} from={40} width={2} counts={counts} top={Math.max(5, ...counts)} xTicks={[40, 50, 60, 70, 80]} xLabel="100人のうちのパン派（%）" yLabel="調査の回数" marks={[{ at: 60, name: '本当の割合 60%', tone: 'ok' }]} />
    <div className={f.row}>
      {[1, 10, 100].map(times => <button key={times} type="button" className={f.button} disabled={shares.length + times > 5000} onClick={() => add(times)}>{times}回調査する</button>)}
      <button type="button" className={f.button} onClick={() => { random.reset(); setShares([]); }}>はじめから</button>
    </div>
    <p className={f.status} aria-live="polite">{shares.length}回の調査{shares.length > 0 ? `：いちばん低い結果 ${Math.min(...shares)}%、いちばん高い結果 ${Math.max(...shares)}%` : ''}</p>
    {shares.length > 0 && <p className={f.readout}>50〜70% におさまった調査：{inside}回（{percent(inside / shares.length)}）</p>}
  </DemoCard>;
}

const SIZES = [25, 100, 400, 2400] as const;
function Size() {
  const [n, setN] = useState<number>(100);
  const e = standardError(TRUTH, n), shares = surveys(seeded(n), 1000, n).map(yes => 100 * yes / n);
  // 25 people give a share every 4%, so their bars are as wide.
  const width = n === 25 ? 4 : 1, counts = count(shares, 30, width, 60 / width), top = Math.max(...counts);
  return <DemoCard title="聞く人数を増やすと、結果のばらつきは？">
    <Choices label="1回の調査で聞く人数" options={SIZES.map(v => [`${v}人`, v] as const)} isPicked={v => v === n} onPick={setN} />
    <Histogram label={`${n}人の調査を1000回した結果の分布`} from={30} width={width} counts={counts} top={top} xTicks={[30, 40, 50, 60, 70, 80, 90]} xLabel="パン派の割合（%）" yLabel="1000回の調査" />
    <p className={f.readout}>√(0.6 × 0.4 ÷ {n}) = {fmt(e, 3)}</p>
    <p className={f.status} aria-live="polite">{n}人に聞くと、標準誤差は {fmt(100 * e, 1)}ポイント</p>
  </DemoCard>;
}

function Intervals() {
  const random = useRandom(33);
  const [all, setAll] = useState<readonly number[]>(hundredSurveys);
  const missed = all.filter(yes => !covers(yes, 100)).length;
  return <DemoCard title="100回の調査と、100本の区間">
    <Plot label={`100本の信頼区間。本当の割合を外したのは${missed}本`} x={[36, 84]} y={[0, 101]} ratio={1} maxHeight={420} xTicks={[40, 50, 60, 70, 80]} xLabel="パン派の割合（%）">
      {({ X, Y }) => <>
        {all.map((yes, i) => {
          const { from, to } = interval(yes, 100), hit = covers(yes, 100);
          return <g key={i}><line x1={X(100 * from)} x2={X(100 * to)} y1={Y(100 - i)} y2={Y(100 - i)} className={hit ? f.sMuted : f.sError} strokeWidth={hit ? 1.5 : 3} /><circle cx={X(yes)} cy={Y(100 - i)} r={1.6} className={f.fText} /></g>;
        })}
        <line x1={X(60)} x2={X(60)} y1={Y(0)} y2={Y(101)} className={f.sOk} strokeWidth={2.5} />
      </>}
    </Plot>
    <p className={f.readout}>横線1本が、1回の調査の信頼区間。緑の線は本当の割合 60% です。</p>
    <p className={f.status} aria-live="polite">60% を含む区間 {100 - missed}本　外した区間（赤） {missed}本</p>
    <div className={f.row}><button type="button" className={f.button} onClick={() => setAll(surveys(random.next(), 100, 100))}>もう100回、調査する</button></div>
  </DemoCard>;
}

function Bias() {
  const [n, setN] = useState<number>(100);
  const [fair, setFair] = useState(false);
  const p = fair ? TRUTH : FOLLOWERS, yes = Math.round(n * p), { from, to } = interval(yes, n);
  return <DemoCard title="だれに聞くか、何人に聞くか">
    <Choices label="聞く相手" options={[['パン屋のSNSで募集する', false], ['全国からくじで選ぶ', true]] as const} isPicked={v => v === fair} onPick={setFair} />
    <Choices label="人数" options={[100, 1000, 10000].map(v => [`${v}人`, v] as const)} isPicked={v => v === n} onPick={setN} />
    <Plot label={`信頼区間 ${percent(from, 1)}から${percent(to, 1)}`} x={[45, 95]} y={[0, 3]} ratio={0.24} xTicks={[50, 60, 70, 80, 90]} xLabel="パン派の割合（%）"
      over={({ X, Y }) => <>
        <line x1={X(60)} x2={X(60)} y1={Y(0)} y2={Y(2.6)} className={f.sOk} strokeWidth={2.5} /><text x={X(60) - 6} y={Y(2.35)} textAnchor="end" className={f.tOk}>本当は 60%</text>
        <line x1={X(100 * from)} x2={X(100 * to)} y1={Y(1.2)} y2={Y(1.2)} className={fair ? f.sAccent : f.sError} strokeWidth={9} /><circle cx={X(100 * p)} cy={Y(1.2)} r={4} className={f.fText} />
      </>}>{({ X, Y }) => <line x1={X(45)} x2={X(95)} y1={Y(0)} y2={Y(0)} className={f.sText} />}</Plot>
    <p className={f.status} data-tone={fair ? 'ok' : 'warn'} aria-live="polite">{n}人に聞いた結果 {percent(p)}、信頼区間 {percent(from, 1)} 〜 {percent(to, 1)}</p>
    <p className={f.readout}>{fair ? '図は、ちょうど 60% という結果が出たときの区間です。くじで選べば、人数を増やすほど、本当の割合のまわりに絞られていきます。' : 'SNSを見るのはパン好きが多く、その8割がパン派だとします。人数を増やすほど、間違った場所に自信満々で絞られていきます。'}</p>
  </DemoCard>;
}

function Report() {
  const [n, setN] = useState(100);
  const [yes, setYes] = useState(63);
  const hit = Math.min(yes, n), { p, from, to, margin } = interval(hit, n);
  const rough = Math.min(hit, n - hit) < 10;
  return <DemoCard title="調査レポートを作る">
    <WholeField label="聞いた人数" value={n} min={10} max={1000000} onChange={v => { setN(v); setYes(Math.min(yes, v)); }} />
    <WholeField label="そのうち「はい」の人数" value={hit} min={0} max={n} onChange={setYes} />
    <Bar label="はい" share={p} value={percent(p, 1)} strong />
    <p className={f.status} aria-live="polite">{rough ? '「はい」か「いいえ」が10人より少ないので、この計算は使えません' : `${percent(p, 1)}（誤差 ±${fmt(100 * margin, 1)}ポイント、${percent(from, 1)} 〜 ${percent(to, 1)}）`}</p>
    <p className={f.readout}>くじ引きのように、全体からかたよりなく選んで聞いた場合の誤差です。</p>
    <DemoStepper label="同じ割合のまま、聞く人数を変えたら" valueText={`${n}人`} min={100} max={5000} step={100} bump={100} value={Math.min(5000, Math.max(100, n))} onChange={v => { setYes(Math.round(p * v)); setN(v); }} />
  </DemoCard>;
}

const STILL = count(surveys(seeded(100), 1000, 100), 40, 2, 20);
export const lab: WorkshopLab = {
  demos: { sample: Sample, many: Many, size: Size, intervals: Intervals, bias: Bias, report: Report },
  Preview: () => <Histogram label="100人の調査を1000回したときの、結果の分布" from={40} width={2} counts={STILL} xTicks={[40, 50, 60, 70, 80]} xLabel="調査ごとのパン派の割合（%）" yLabel="調査の回数" marks={[{ at: 60, name: '本当の割合', tone: 'ok' }]} />,
};
