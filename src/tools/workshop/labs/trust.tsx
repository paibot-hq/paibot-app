import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt } from '../../ai-ds/demos/shared';
import type { WorkshopLab } from './index';
import { Bar, Choices, DataTable, Plot, curve } from './parts';
import { ROOMS } from './rent-math';
import { FILTERS, MAILS, NEW_ROOMS, SPAM, TRIALS, TRUE_RATE, accuracy, difference, errorOn, fit, pValue, precision, recall, shuffled, standardError, takeTest } from './trust-math';

// 課題8「結果を信じていいか」's demos:
//   accuracy  a hundred mails: 95% right without finding a single spam (lesson 1)
//   overfit   curves of degree 1 to 7 on 課題1's rooms, and on rooms they never saw (lesson 2)
//   sample    the same AI takes many tests of n questions (lesson 3)
//   shuffle   an A/B test's difference against differences made by chance (lesson 4)
//   claims    three claims, and the question each one calls for (lesson 5)

const percent = (p: number, digits = 0) => `${fmt(100 * p, digits)}%`;

function Accuracy() {
  const [at, setAt] = useState(0);
  const filter = FILTERS[at], hit = precision(filter);
  // The first mails are the spam (caught ones first), then the ordinary ones (those thrown away first).
  const kind = (i: number) => (i < filter.caught ? 'caught' : i < SPAM ? 'missed' : i < SPAM + filter.wrongly ? 'wrongly' : 'fine');
  const look = {
    caught: { background: 'var(--success)', border: '2px solid var(--success)' }, missed: { background: 'var(--error)', border: '2px solid var(--error)' },
    wrongly: { background: 'transparent', border: '2px solid var(--error)' }, fine: { background: 'var(--line)', border: '2px solid var(--line)' },
  } as const;
  return <DemoCard title="100通のメールで、答え合わせ">
    <Choices label="AI" options={FILTERS.map((x, i) => [x.name, i] as const)} isPicked={v => v === at} onPick={setAt} />
    <div role="img" aria-label={`スパム${SPAM}通のうち${filter.caught}通を見つけ、普通のメール${filter.wrongly}通をスパムと間違えた`} style={{ display: 'grid', gridTemplateColumns: 'repeat(20, 1fr)', gap: 3 }}>
      {Array.from({ length: MAILS }, (_, i) => <span key={i} style={{ aspectRatio: '1', borderRadius: 3, boxSizing: 'border-box', ...look[kind(i)] }} />)}
    </div>
    <p className={f.readout}>緑：見つけたスパム {filter.caught}通　赤：見逃したスパム {SPAM - filter.caught}通　赤い枠：スパムと間違えた普通のメール {filter.wrongly}通　灰色：普通のメール</p>
    <Bar label="正解率" labelWidth="5em" share={accuracy(filter)} value={percent(accuracy(filter))} tone="muted" />
    <Bar label="再現率" labelWidth="5em" share={recall(filter)} value={percent(recall(filter))} />
    <Bar label="適合率" labelWidth="5em" share={hit ?? 0} value={hit === null ? 'なし' : percent(hit)} />
    <p className={f.status} aria-live="polite">{MAILS}通のうち {Math.round(accuracy(filter) * MAILS)}通に正解。見つけたスパムは {filter.caught}通</p>
  </DemoCard>;
}

const CURVES = [1, 2, 3, 4, 5, 6, 7].map(degree => { const fn = fit(degree); return { degree, fn, seen: errorOn(fn, ROOMS), fresh: errorOn(fn, NEW_ROOMS) }; });
function Overfit() {
  const [degree, setDegree] = useState(1);
  const [fresh, setFresh] = useState(false);
  const { fn, seen, fresh: freshError } = CURVES[degree - 1];
  return <DemoCard title="曲がれるほど、よい予測になる？">
    <Plot label={`${degree}回まで曲がれる曲線`} x={[15, 55]} y={[2, 16]} xTicks={[20, 30, 40, 50]} yTicks={[4, 8, 12, 16]} xLabel="広さ（m²）" yLabel="家賃（万円）"
      over={({ X, Y }) => <>
        {ROOMS.map((r, i) => <circle key={i} cx={X(r.area)} cy={Y(r.rent)} r={5} className={f.fText} />)}
        {fresh && NEW_ROOMS.map((r, i) => <circle key={i} cx={X(r.area)} cy={Y(r.rent)} r={5} className={f.sError} strokeWidth={2.5} />)}
      </>}>
      {scale => <path d={curve(fn, 15, 55, scale, 240)} className={f.sAccent} strokeWidth={2.5} />}
    </Plot>
    <DemoStepper label="曲がりやすさ（1 は直線）" valueText={`${degree}`} min={1} max={7} step={1} value={degree} onChange={setDegree} />
    <div className={f.row}><button type="button" className={f.button} aria-pressed={fresh} onClick={() => setFresh(!fresh)}>新しい8部屋（赤い輪）で確かめる</button></div>
    <p className={f.status} aria-live="polite">学習に使った8部屋の誤差 {fmt(seen + 1e-9, 3)}{fresh && `　新しい8部屋の誤差 ${fmt(freshError, 3)}`}</p>
    {fresh && <DataTable head={['曲がりやすさ', '学習した部屋', '新しい部屋']} marked={degree - 1} rows={CURVES.map(c => [c.degree, fmt(c.seen + 1e-9, 3), fmt(c.fresh, 3)])} />}
  </DemoCard>;
}

// A histogram of values in `bins` equal steps over [from, to].
function Histogram({ values, from, to, bins, ticks, label, xLabel, mark, tick }: { values: readonly number[]; from: number; to: number; bins: number; ticks: readonly number[]; label: string; xLabel: string; mark?: (value: number) => boolean; tick: (value: number) => string }) {
  const width = (to - from) / bins, counts = Array<number>(bins).fill(0);
  for (const v of values) counts[Math.min(bins - 1, Math.max(0, Math.floor((v - from) / width + 1e-9)))]++;
  const top = Math.max(1, ...counts);
  return <Plot label={label} x={[from, to]} y={[0, top * 1.05]} xTicks={ticks} xLabel={xLabel} ratio={0.45} tick={tick}>
    {({ X, Y }) => counts.map((c, i) => <rect key={i} x={X(from + i * width) + 0.5} width={Math.max(1, X(from + width) - X(from) - 1)} y={Y(c)} height={Y(0) - Y(c)} className={mark?.(from + (i + 0.5) * width) ? f.fAccent : f.fMuted} />)}
  </Plot>;
}

function Sample() {
  const [n, setN] = useState(10);
  const [scores, setScores] = useState<readonly number[]>([]);
  const se = standardError(TRUE_RATE, n), low = Math.min(...scores), high = Math.max(...scores);
  return <DemoCard title="本当の実力が 90% のAIに、何度もテストを受けさせる">
    <Choices label="1回のテストの問題数" options={[10, 100, 1000].map(v => [`${v}問のテスト`, v] as const)} isPicked={v => v === n} onPick={v => { setN(v); setScores([]); }} />
    <div className={f.row}>
      <button type="button" className={f.button} onClick={() => setScores([...scores, takeTest(n, Math.random)])}>1回受ける</button>
      <button type="button" className={f.button} onClick={() => setScores([...scores, ...Array.from({ length: 200 }, () => takeTest(n, Math.random))])}>200回受ける</button>
    </div>
    <Histogram values={scores} from={0.495} to={1.005} bins={51} ticks={[0.5, 0.6, 0.7, 0.8, 0.9, 1]} tick={v => percent(v)} xLabel="テストの点" label={`${scores.length}回分のテストの点の散らばり`} mark={v => Math.abs(v - TRUE_RATE) < 0.005} />
    <p className={f.status} aria-live="polite">{scores.length === 0 ? 'まだ受けていません' : `最後のテスト ${percent(scores[scores.length - 1], n === 1000 ? 1 : 0)}。${scores.length}回の最低 ${percent(low, n === 1000 ? 1 : 0)}、最高 ${percent(high, n === 1000 ? 1 : 0)}`}</p>
    <p className={f.readout}>{n}問のテストの標準誤差は {percent(se, 1)}。青い棒が、本当の実力の 90% です。</p>
  </DemoCard>;
}

function Shuffle() {
  const [at, setAt] = useState(0);
  const [made, setMade] = useState<readonly number[]>([]);
  const trial = TRIALS[at], gap = difference(trial), wide = at === 0 ? 0.2 : 0.08;
  const extreme = made.filter(d => Math.abs(d) >= gap - 1e-9).length;
  return <DemoCard title="「たまたま」だけで、どれくらいの差が出る？">
    <Choices label="試した人数" options={TRIALS.map((x, i) => [x.name, i] as const)} isPicked={v => v === at} onPick={v => { setAt(v); setMade([]); }} />
    <DataTable head={['ボタン', '見た人', '買った人', '割合']} rows={[['A（今のボタン）', trial.people, trial.a, percent(trial.a / trial.people)], ['B（新しいボタン）', trial.people, trial.b, percent(trial.b / trial.people)]]} />
    <p className={f.readout}>実際の差は {percent(gap)}。買った {trial.a + trial.b}人を、ボタンに関係なくくじ引きで2組に分け直すと、差はどうなるでしょう。</p>
    <div className={f.row}>
      <button type="button" className={f.button} onClick={() => setMade([...made, shuffled(trial, Math.random)])}>1回くじ引き</button>
      <button type="button" className={f.button} onClick={() => setMade([...made, ...Array.from({ length: 1000 }, () => shuffled(trial, Math.random))])}>1000回くじ引き</button>
    </div>
    <Histogram values={made} from={-wide - 0.005} to={wide + 0.005} bins={at === 0 ? 41 : 85} ticks={at === 0 ? [-0.2, -0.1, 0, 0.1, 0.2] : [-0.08, -0.04, 0, 0.04, 0.08]} tick={v => percent(v)} xLabel="くじ引きだけで出た差" label={`${made.length}回のくじ引きで出た差`} mark={v => Math.abs(v) >= gap - 0.0012} />
    <p className={f.status} aria-live="polite">{made.length === 0 ? 'くじ引きを試してください' : `${made.length}回のうち、差が ${percent(gap)} 以上になったのは ${extreme}回（${percent(extreme / made.length, 1)}）`}</p>
    <p className={f.readout}>青い棒が、実際の差と同じか、それより大きい差です（どちらの組が多い場合も数えます）。計算で求めた割合（p値）は {pValue(trial) < 0.001 ? '0.1% 未満' : `約${percent(pValue(trial))}`} です。</p>
  </DemoCard>;
}

const QUESTIONS = ['何と比べて？', '学習に使っていないデータで測った？', '何件で試した？', '比べた2組の条件は同じ？'] as const;
const CLAIMS = [
  { text: '「1000個に5個しかない不良品を、正解率 99% で見つけるAI」', ask: 0, why: '全部「良品」と答えるだけでも、正解率は 99.5% です。99% は、何もしないより低い数字です。見つけた割合（再現率）を聞きましょう。' },
  { text: '「過去10年のデータで学習し、その10年の売上を誤差ほぼ 0 で再現」', ask: 1, why: '学習に使ったデータで測っています。丸暗記でも誤差は 0 になります。学習に使っていない、新しい時期の成績を聞きましょう。' },
  { text: '「新しい画面で、申し込みが2倍に！（5人中1人 → 5人中2人）」', ask: 2, why: '違いは、たった1人です。5人ずつでは、たまたまでも簡単に2倍になります。もっと多くの人で試す必要があります。' },
  { text: '「AI研修を希望した社員は、しなかった社員より成績がよい」', ask: 3, why: '自分から希望した人は、もともと熱心だったのかもしれません。研修の効果を知るには、くじ引きで2組に分けて比べます。' },
] as const;
function Claims() {
  const [at, setAt] = useState(0);
  const [asked, setAsked] = useState<number | null>(null);
  const claim = CLAIMS[at], right = asked === claim.ask;
  return <DemoCard title="その数字、信じていい？">
    <Choices label="宣伝を選ぶ" options={CLAIMS.map((_, i) => [`宣伝${i + 1}`, i] as const)} isPicked={v => v === at} onPick={v => { setAt(v); setAsked(null); }} />
    <p className={f.status}>{claim.text}</p>
    <p className={f.readout}>まず聞きたい質問はどれですか？</p>
    <Choices label="質問を選ぶ" options={QUESTIONS.map((q, i) => [q, i] as const)} isPicked={v => v === asked} onPick={setAsked} />
    <p className={f.readout} aria-live="polite">{asked === null ? '' : right ? <b>いい質問です。{claim.why}</b> : 'それも大事ですが、この宣伝にはもっと先に聞きたいことがあります。別の質問も選んでみてください。'}</p>
  </DemoCard>;
}

export const lab: WorkshopLab = {
  demos: { accuracy: Accuracy, overfit: Overfit, sample: Sample, shuffle: Shuffle, claims: Claims },
  // The curve that passes through every room it learned.
  Preview: () => <Plot label="学習した点をすべて通る、くねくねした曲線" x={[15, 55]} y={[2, 16]} xTicks={[20, 30, 40, 50]} yTicks={[4, 8, 12, 16]} xLabel="広さ（m²）" yLabel="家賃（万円）"
    over={({ X, Y }) => ROOMS.map((r, i) => <circle key={i} cx={X(r.area)} cy={Y(r.rent)} r={5} className={f.fText} />)}>
    {scale => <path d={curve(CURVES[6].fn, 15, 55, scale, 240)} className={f.sAccent} strokeWidth={2.5} />}
  </Plot>,
};
