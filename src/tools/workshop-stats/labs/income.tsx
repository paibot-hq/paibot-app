import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt } from '../../ai-ds/demos/shared';
import type { WorkshopLab } from '../../workshop/labs';
import { Choices, Plot } from '../../workshop/labs/parts';
import { COMPANIES, FRIENDS, HOUSEHOLDS, HOUSEHOLD_BELOW_MEAN, HOUSEHOLD_MEAN, HOUSEHOLD_MEDIAN, MIXED, PRESIDENT, pull, summary } from './income-math';
import { Histogram, NumbersField, StackedDots, count, halo, readNumbers, type Mark } from './parts';
import { mean, median } from './random';

// 課題1「年収の平均は実感より高い？」's demos:
//   party     nine friends, and a president who joins them: the mean jumps (lesson 1)
//   balance   the mean as the point where a plank balances (lesson 2)
//   lineup    line up and send both ends home, down to the middle one (lesson 3)
//   top       the highest income grows: the mean follows, the median stays (lesson 3)
//   national  Japan's household income: the classes, and three ways to say "ordinary" (lesson 4)
//   ads       two companies with the same mean (lesson 5)
//   own       mean and median of the reader's own numbers (lesson 5)

const man = (x: number, digits = 0) => `${fmt(x, digits)}万円`;

// People as columns of their income; the mean as a line across.
function People({ pay, label, line }: { pay: readonly number[]; label: string; line: number }) {
  const top = Math.max(1000, ...pay) * 1.08;
  const ticks = top > 3000 ? [0, 1000, 2000, 3000, 4000] : [0, 200, 400, 600, 800, 1000];
  return <Plot label={label} x={[0, pay.length]} y={[0, top]} yTicks={ticks} yLabel="年収（万円）" ratio={0.58}
    over={({ X, Y }) => <>
      <line x1={X(0)} x2={X(pay.length)} y1={Y(line)} y2={Y(line)} className={f.sError} strokeWidth={2.5} strokeDasharray="6 4" />
      <text x={X(0) + 4} y={Y(line) - 6} className={f.tError}>平均 {fmt(line, 0)}</text>
    </>}>
    {({ X, Y }) => pay.map((v, i) => <rect key={i} x={X(i) + 3} width={X(i + 1) - X(i) - 6} y={Y(v)} height={Y(0) - Y(v)} className={v < line ? f.fAccent : f.fOk} opacity={0.85} />)}
  </Plot>;
}

function Party() {
  const [joined, setJoined] = useState(false);
  const pay = joined ? [...FRIENDS, PRESIDENT] : FRIENDS;
  const s = summary(pay);
  return <DemoCard title="飲み会に、社長がやって来る">
    <People pay={pay} line={s.mean} label={`${pay.length}人の年収。平均 ${man(s.mean)}`} />
    <Choices label="社長を呼ぶかどうか" options={[['友だち9人だけ', false], ['社長も来た', true]] as const} isPicked={v => v === joined} onPick={setJoined} />
    <p className={f.status} aria-live="polite">{pay.length}人の平均 {man(s.mean)}　平均より下の人 {s.below}人</p>
    <p className={f.readout}>青い棒は平均より下、緑の棒は平均以上の人です。年収は、練習用に作った数字です。</p>
  </DemoCard>;
}

const WEIGHTS = [200, 300, 400] as const;
function Balance() {
  const [last, setLast] = useState(500);
  const values = [...WEIGHTS, last], m = mean(values), { left, right } = pull(values, m);
  return <DemoCard title="つり合う場所が、平均">
    <Plot label={`4人の年収 ${values.join('、')}万円。つり合う場所は ${man(m)}`} x={[0, 1700]} y={[0, 4]} ratio={0.34} xTicks={[0, 400, 800, 1200, 1600]} xLabel="年収（万円）"
      over={scale => <>
        <StackedDots values={values} scale={{ ...scale, Y: v => scale.Y(v + 1.2) }} r={7} marked={(_, i) => i === 3} markedClass={f.fOk} />
        <line x1={scale.X(0)} x2={scale.X(1700)} y1={scale.Y(1.2)} y2={scale.Y(1.2)} className={f.sText} strokeWidth={3} />
        <path d={`M${scale.X(m)} ${scale.Y(1.15)}l-11 18h22Z`} className={f.fText} />
      </>}>{() => null}</Plot>
    <p className={f.status} aria-live="polite">平均 {man(m)}　左の距離の合計 {fmt(left, 0)}　右の距離の合計 {fmt(right, 0)}</p>
    <DemoStepper label="緑の人の年収（万円）" valueText={`${last}`} min={100} max={1700} step={20} bump={100} value={last} onChange={setLast} />
    <p className={f.readout}>三角が、板がちょうどつり合う場所です。</p>
  </DemoCard>;
}

const cell = (state: 'out' | 'in' | 'middle') => ({
  flex: '1 1 0', minWidth: 0, padding: '.5rem 0', borderRadius: 6, textAlign: 'center' as const, fontSize: '.85rem', fontVariantNumeric: 'tabular-nums' as const,
  border: `1px solid var(--${state === 'middle' ? 'success' : 'line'})`, opacity: state === 'out' ? 0.3 : 1,
  background: state === 'middle' ? 'color-mix(in srgb, var(--success) 18%, transparent)' : 'var(--bg)', fontWeight: state === 'middle' ? 700 : 400,
});
function Lineup() {
  const [sorted, setSorted] = useState(false);
  const [gone, setGone] = useState(0);
  const people = sorted ? FRIENDS : MIXED, last = (FRIENDS.length - 1) / 2, found = sorted && gone === last;
  return <DemoCard title="並べて、両端から1人ずつ帰ってもらう">
    <div style={{ display: 'flex', gap: 3 }}>
      {people.map((v, i) => <span key={v} style={cell(i < gone || i >= people.length - gone ? 'out' : found ? 'middle' : 'in')}>{v}</span>)}
    </div>
    <div className={f.row}>
      <button type="button" className={f.button} disabled={sorted} onClick={() => setSorted(true)}>低い順に並べる</button>
      <button type="button" className={f.button} disabled={!sorted || found} onClick={() => setGone(gone + 1)}>両端の1人ずつが帰る</button>
      <button type="button" className={f.button} onClick={() => { setSorted(false); setGone(0); }}>はじめから</button>
    </div>
    <p className={f.status} data-tone={found ? 'ok' : undefined} aria-live="polite">{found ? `最後に残ったのは ${man(FRIENDS[last])}の人。これが中央値です` : sorted ? `残り ${people.length - 2 * gone}人` : 'まだ、ばらばらに並んでいます'}</p>
  </DemoCard>;
}

function Top() {
  const [top, setTop] = useState(500);
  const pay = [...FRIENDS.slice(0, -1), top], s = summary(pay);
  return <DemoCard title="いちばん高い人の年収だけを上げる">
    <Plot label={`9人の年収。平均 ${man(s.mean)}、中央値 ${man(s.median)}`} x={[200, 5200]} y={[0, 5]} ratio={0.5} maxHeight={190} xTicks={[1000, 2000, 3000, 4000, 5000]} xLabel="年収（万円）"
      over={scale => <>
        {([['平均', s.mean, f.sError, 4.4], ['中央値', s.median, f.sOk, 3.4]] as const).map(([name, at, stroke, level]) => <g key={name}>
          <line x1={scale.X(at)} x2={scale.X(at)} y1={scale.Y(0)} y2={scale.Y(level)} className={stroke} strokeWidth={2.5} />
        </g>)}
        <StackedDots values={pay} scale={scale} r={4} />
        <text x={scale.X(s.mean) + 6} y={scale.Y(4.4) + 6} className={f.tError} style={halo}>平均 {fmt(s.mean, 0)}</text>
        <text x={scale.X(s.median) + 6} y={scale.Y(3.4) + 6} className={f.tOk} style={halo}>中央値 {fmt(s.median, 0)}</text>
      </>}>{({ X, Y }) => <line x1={X(200)} x2={X(5200)} y1={Y(0)} y2={Y(0)} className={f.sText} />}</Plot>
    <p className={f.status} aria-live="polite">平均 {man(s.mean)}　中央値 {man(s.median)}</p>
    <DemoStepper label="いちばん高い人の年収（万円）" valueText={`${top}`} min={500} max={5000} step={100} bump={500} value={top} onChange={setTop} />
  </DemoCard>;
}

type Word = 'none' | 'mode' | 'median' | 'mean';
const WORDS: Record<Word, { mark: Mark[]; says: string }> = {
  none: { mark: [], says: '棒の高さは、その範囲に入る世帯の割合です。' },
  mode: { mark: [{ at: 250, name: 'いちばん多い範囲', tone: 'text' }], says: 'いちばん多いのは 200万〜300万円の世帯で、13.5% です。' },
  median: { mark: [{ at: HOUSEHOLD_MEDIAN, name: '中央値 451万円', tone: 'ok' }], says: '中央値は 451万円。半分の世帯はこれより下、半分は上です。' },
  mean: { mark: [{ at: HOUSEHOLD_MEAN, name: '平均 575万2千円', tone: 'error' }], says: `平均は 575万2千円。平均以下の世帯は ${HOUSEHOLD_BELOW_MEAN}% です。` },
};
const NATIONAL = { from: 0, width: 100, counts: HOUSEHOLDS, top: 13.5, xTicks: [0, 500, 1000, 1500, 2000], yTicks: [0, 5, 10], xLabel: '1年の所得（万円）', yLabel: '世帯の割合（%）' };
function National() {
  const [word, setWord] = useState<Word>('none');
  const { mark, says } = WORDS[word];
  return <DemoCard title="日本の世帯の所得を、100万円ごとに区切ると">
    <Histogram {...NATIONAL} label={`日本の世帯の所得の分布。${says}`} marks={mark}
      soft={left => (word === 'mode' ? left !== 200 : word === 'mean' ? left >= 575 : word === 'median' ? left >= 450 : false)} />
    <Choices label="何を見るか" options={[['全体', 'none'], ['いちばん多い範囲', 'mode'], ['中央値', 'median'], ['平均', 'mean']] as const} isPicked={v => v === word} onPick={setWord} />
    <p className={f.status} aria-live="polite">{says}</p>
    <p className={f.readout}>厚生労働省「2025（令和7）年 国民生活基礎調査」から作成。2024年の1年間の、世帯全員の所得を合わせた額です。右端の棒は 2000万円以上をまとめたものです。</p>
  </DemoCard>;
}

function Ads() {
  const [at, setAt] = useState<0 | 1 | null>(null);
  const company = at === null ? null : COMPANIES[at], s = company && summary(company.pay);
  return <DemoCard title="どちらも「平均年収 600万円」の会社">
    <Choices label="中をのぞく会社" options={COMPANIES.map((c, i) => [`${c.name}の中を見る`, i as 0 | 1] as const)} isPicked={v => v === at} onPick={setAt} />
    {company && s ? <>
      <Plot label={`${company.name}の10人の年収。中央値 ${man(s.median)}`} x={[200, 2300]} y={[0, 3]} ratio={0.45} maxHeight={170} xTicks={[400, 800, 1200, 1600, 2000]} xLabel="年収（万円）"
        over={scale => <>
          <line x1={scale.X(s.mean)} x2={scale.X(s.mean)} y1={scale.Y(0)} y2={scale.Y(2.5)} className={f.sError} strokeWidth={2.5} />
          <text x={scale.X(s.mean) + 6} y={scale.Y(2.4)} className={f.tError}>平均 {fmt(s.mean, 0)}</text>
          <StackedDots values={company.pay} scale={scale} r={6} />
        </>}>{({ X, Y }) => <line x1={X(200)} x2={X(2300)} y1={Y(0)} y2={Y(0)} className={f.sText} />}</Plot>
      <p className={f.status} aria-live="polite">{company.name}：平均 {man(s.mean)}　中央値 {man(s.median)}</p>
      <p className={f.readout}>10人の年収：{company.pay.join('、')}（万円）。会社も数字も、練習用に作ったものです。</p>
    </> : <p className={f.status}>会社を選ぶと、社員10人の年収が見えます。</p>}
  </DemoCard>;
}

function Own() {
  const [text, setText] = useState('300 320 340 350 360 380 400 450 900 2200');
  const values = readNumbers(text);
  const m = values.length > 0 ? mean(values) : 0, mid = values.length > 0 ? median(values) : 0;
  const low = Math.min(...values), high = Math.max(...values), width = (high - low) / 10;
  const digits = values.every(Number.isInteger) && Math.abs(m) >= 100 ? 0 : 1;
  const verdict = Math.abs(m - mid) <= 0.1 * Math.max(Math.abs(mid), 0.05 * (high - low)) ? '平均と中央値は近く、どちらを使っても答えはあまり変わりません。'
    : m > mid ? '平均のほうが大きめ。飛び抜けて大きい数が、平均を引き上げていそうです。' : '平均のほうが小さめ。飛び抜けて小さい数が、平均を引き下げていそうです。';
  return <DemoCard title="平均と中央値を、いっしょに出す計算機">
    <NumbersField label="数字を入れる（スペースか改行で区切る。1,200 のような桁のコンマは入れない）" value={text} onChange={setText} />
    {values.length < 2 ? <p className={f.status}>数字を2個以上入れてください。</p> : <>
      {width > 0 && <Histogram label="入れた数字の分布" from={low} width={width} counts={count(values, low, width, 10)} xTicks={[low, (low + high) / 2, high]} yLabel="個数" ratio={0.55}
        tick={v => fmt(v, digits)} marks={[{ at: m, name: `平均 ${fmt(m, digits)}`, tone: 'error' }, { at: mid, name: `中央値 ${fmt(mid, digits)}`, tone: 'ok' }]} />}
      <p className={f.status} aria-live="polite">{values.length}個　平均 {fmt(m, digits)}　中央値 {fmt(mid, digits)}</p>
      <p className={f.readout}>{verdict}</p>
    </>}
    <p className={f.readout}>入れた数字はこの画面の中だけで使い、どこにも送りません。</p>
  </DemoCard>;
}

export const lab: WorkshopLab = {
  demos: { party: Party, balance: Balance, lineup: Lineup, top: Top, national: National, ads: Ads, own: Own },
  Preview: () => <Histogram {...NATIONAL} label="日本の世帯の所得の分布と、中央値、平均"
    marks={[{ at: HOUSEHOLD_MEAN, name: '平均', tone: 'error' }, { at: HOUSEHOLD_MEDIAN, name: '中央値', tone: 'ok' }]} />,
};
