import { useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt } from '../../ai-ds/demos/shared';
import type { WorkshopLab } from './index';
import { Bar, Choices, Plot, clamp, curve, type PlotScale } from './parts';
import { FILTER, MAILS, RATE, WORDS, countWords, crossEntropy, gradient, odds, probability, score, sigmoid, sort, straightLine, surprise, train, type Model } from './spam-math';

// 課題3「スパムを見分ける」's demos:
//   filter     the finished filter: put suspicious words in a mail, read the probability (lesson 1)
//   straight   課題1's straight line put through 0 and 1 leaves the range of a probability (lesson 1)
//   odds       the score turned into odds, then a probability (lesson 2)
//   sigmoid    the same as a curve, with the twelve mails (lesson 2)
//   logs       a product of probabilities against the sum of their −log (lesson 3)
//   surprise   the loss −log p of one mail (lesson 3)
//   train      logistic regression learning the twelve mails (lesson 4)
//   threshold  where to put the line, and the two kinds of mistake (lesson 5)
//   tryit      the filter on the reader's own text (lesson 5)

const percent = (p: number, digits = 0) => `${fmt(100 * p, digits)}%`;
const verdict = (p: number) => (p > 0.5 ? 'スパムらしい' : p < 0.5 ? '普通のメールらしい' : 'どちらとも言えない');

function Filter() {
  const [on, setOn] = useState<readonly string[]>(['無料', '今すぐ']);
  const p = probability(FILTER, on.length);
  return <DemoCard title="完成形のフィルター：メールに言葉を入れる">
    <div className={f.row} role="group" aria-label="メールに入れる、あやしい言葉">
      {WORDS.map(word => <button key={word} type="button" className={f.button} aria-pressed={on.includes(word)}
        onClick={() => setOn(on.includes(word) ? on.filter(w => w !== word) : [...on, word])}>{word}</button>)}
    </div>
    <p className={f.readout}>あやしい言葉の数：<b>{on.length}</b></p>
    <Bar label="スパムの確率" share={p} value={percent(p)} tone={p > 0.5 ? 'error' : 'success'} strong />
    <p className={f.status} aria-live="polite">{verdict(p)}（確率 {fmt(p)}）</p>
  </DemoCard>;
}

// The twelve mails as dots on 0 and 1; dots on the same place are set side by side.
function dots({ X, Y }: PlotScale) {
  const seen = new Map<string, number>();
  return MAILS.map((m, i) => {
    const key = `${m.x}/${m.spam}`, at = seen.get(key) ?? 0;
    seen.set(key, at + 1);
    return <circle key={i} cx={X(m.x) + at * 9} cy={Y(m.spam)} r={5} className={m.spam ? f.sError : f.sOk} strokeWidth={2.5} />;
  });
}

const LINE = straightLine();
function Straight() {
  const [x, setX] = useState(4);
  const y = LINE.a * x + LINE.b;
  const broken = y > 1 + 1e-9;
  return <DemoCard title="0 と 1 に、直線を当てはめると">
    <Plot label={`スパムを 1、普通を 0 としたデータと直線。${x}個のとき ${fmt(y)}`} x={[-0.5, 12.5]} y={[-0.2, 2.1]} xTicks={[0, 2, 4, 6, 8, 10, 12]} yTicks={[0, 0.5, 1, 1.5, 2]} xLabel="あやしい言葉の数" yLabel="予測"
      over={scale => <>{dots(scale)}<circle cx={scale.X(x)} cy={scale.Y(y)} r={7} className={f.fText} /></>}>
      {scale => <path d={curve(v => LINE.a * v + LINE.b, -0.5, 12.5, scale, 2)} className={f.sAccent} strokeWidth={2.5} />}
    </Plot>
    <p className={f.readout}>赤い輪はスパム（1）、緑の輪は普通のメール（0）。</p>
    <p className={f.status} data-tone={broken ? 'warn' : undefined} aria-live="polite">{x}個のとき、予測は {fmt(y)}{broken ? `。確率 ${percent(y)} はありえません` : ''}</p>
    <DemoStepper label="あやしい言葉の数" valueText={`${x}`} min={0} max={12} step={1} value={x} onChange={setX} />
  </DemoCard>;
}

function Odds() {
  const [z, setZ] = useState(0);
  const o = odds(z), p = sigmoid(z);
  return <DemoCard title="点数を、オッズと確率に直す">
    <DemoStepper label="点数 z" valueText={fmt(z, 0)} min={-4} max={4} step={1} value={z} onChange={setZ} />
    <p className={f.status} aria-live="polite">オッズ：スパム {o < 0.1 ? fmt(o, 3) : fmt(o, 2)} 対 普通 1</p>
    <p className={f.readout}>{z === 0 ? '点数 0 は、ちょうど半々です。' : z > 0 ? `1 に 2.72 を ${z}回かけると、およそ ${fmt(o, 2)} です。` : `1 を 2.72 で ${-z}回割ると、およそ ${o < 0.1 ? fmt(o, 3) : fmt(o, 2)} です。`}</p>
    <Bar label="スパム" share={p} value={percent(p, 1)} tone="error" />
    <Bar label="普通" share={1 - p} value={percent(1 - p, 1)} tone="success" />
    <p className={f.readout}>スパムの確率 = {o < 0.1 ? fmt(o, 3) : fmt(o, 2)} ÷ ({o < 0.1 ? fmt(o, 3) : fmt(o, 2)} + 1) = {fmt(p, 3)}</p>
  </DemoCard>;
}

const X_AXIS = { x: [-0.6, 6.8] as const, y: [-0.12, 1.12] as const, xTicks: [0, 1, 2, 3, 4, 5, 6], yTicks: [0, 0.5, 1], xLabel: 'あやしい言葉の数', yLabel: 'スパムの確率' };
const modelCurve = (model: Model, scale: PlotScale) => <path d={curve(v => probability(model, v), -0.6, 6.8, scale)} className={f.sAccent} strokeWidth={2.5} />;

function Sigmoid() {
  const [w, setW] = useState(1);
  const [middle, setMiddle] = useState(3);
  const model = { w, b: -w * middle };
  return <DemoCard title="S字の曲線を動かす">
    <Plot {...X_AXIS} label={`シグモイド曲線。${fmt(middle, 1)}個で確率 0.5`} over={dots}>
      {scale => <>{modelCurve(model, scale)}
        <line x1={scale.X(middle)} x2={scale.X(middle)} y1={scale.Y(0)} y2={scale.Y(0.5)} className={`${f.sMuted} ${f.dash}`} /></>}
    </Plot>
    <p className={f.status} aria-live="polite">z = {fmt(w, 1)}x {model.b < 0 ? '−' : '+'} {fmt(Math.abs(model.b), 1)}　（{fmt(middle, 1)}個で確率 0.5）</p>
    <DemoStepper label="w（曲線の急さ）" valueText={fmt(w, 1)} min={0.2} max={4} step={0.2} value={w} onChange={setW} />
    <DemoStepper label="確率 0.5 になる数" valueText={fmt(middle, 1)} min={0} max={6} step={0.5} value={middle} onChange={setMiddle} />
    <p className={f.readout}>5個のとき z = {fmt(score(model, 5), 1)}、確率は {fmt(probability(model, 5), 3)}。</p>
  </DemoCard>;
}

function Logs() {
  const [n, setN] = useState(1);
  const product = 0.8 ** n;
  return <DemoCard title="かけ算を、足し算に変える">
    <DemoStepper label="メールの数（どれも、正解につけた確率が 0.8）" valueText={`${n}通`} min={1} max={1000} step={1} bump={1} value={n} onChange={setN} />
    <Choices label="メールの数を選ぶ" options={[1, 2, 10, 100, 1000].map(v => [`${v}通`, v] as const)} isPicked={v => v === n} onPick={setN} />
    <p className={f.readout}>確率をかける：0.8 を {n}回かけると</p>
    <p className={f.status}>{product >= 0.001 ? fmt(product, 3) : `0.${'0'.repeat(Math.min(24, Math.floor(-Math.log10(product))))}…（小数点のあとに 0 が ${Math.floor(-Math.log10(product))}個）`}</p>
    <p className={f.readout}>−log を足す：0.223 を {n}回足すと</p>
    <p className={f.status} data-tone="ok" aria-live="polite">{fmt(surprise(0.8, 1) * n, n >= 100 ? 1 : 3)}</p>
  </DemoCard>;
}

function Surprise() {
  const [p, setP] = useState(0.9);
  const [spam, setSpam] = useState<0 | 1>(1);
  const right = spam ? p : 1 - p, loss = surprise(p, spam);
  return <DemoCard title="自信をもって間違えると、どうなる？">
    <Choices label="本当の答え" options={[['本当はスパム', 1], ['本当は普通', 0]] as const} isPicked={v => v === spam} onPick={setSpam} />
    <Plot label={`損失 −log。正解につけた確率 ${fmt(right)} のとき ${fmt(loss)}`} x={[0, 1]} y={[0, 5]} xTicks={[0, 0.25, 0.5, 0.75, 1]} yTicks={[0, 1, 2, 3, 4, 5]} xLabel="正解につけた確率" yLabel="損失"
      over={({ X, Y }) => <circle cx={X(right)} cy={Y(loss)} r={7} className={f.fText} />}>
      {scale => <path d={curve(v => -Math.log(v), 0.004, 1, scale, 300)} className={f.sAccent} strokeWidth={2.5} />}
    </Plot>
    <p className={f.status} data-tone={loss > 1.5 ? 'warn' : undefined} aria-live="polite">正解につけた確率 {fmt(right)}　→　損失 {fmt(loss)}</p>
    <DemoStepper label="AIが言った「スパムの確率」" valueText={fmt(p)} min={0.01} max={0.99} step={0.01} bump={0.1} value={p} onChange={setP} />
  </DemoCard>;
}

const START: Model = { w: 0, b: 0 };
function Train() {
  const [model, setModel] = useState(START);
  const [count, setCount] = useState(0);
  const go = (steps: number) => { setModel(train(model, steps)); setCount(count + steps); };
  const g = gradient(model), done = Math.hypot(g.w, g.b) < 0.002;
  return <DemoCard title="S字の曲線を、AIに見つけさせる">
    <Plot {...X_AXIS} label={`${count}回学習した曲線と12通のメール`} over={dots}>{scale => modelCurve(model, scale)}</Plot>
    <div className={f.row}>
      <button type="button" className={f.button} onClick={() => go(1)}>1回学習</button>
      <button type="button" className={f.button} onClick={() => go(10)}>10回学習</button>
      <button type="button" className={f.button} onClick={() => go(100)}>100回学習</button>
      <button type="button" className={f.button} onClick={() => { setModel(START); setCount(0); }}>はじめから</button>
    </div>
    <p className={f.status} data-tone={done ? 'ok' : undefined} aria-live="polite">{count}回学習：損失の平均 {fmt(crossEntropy(model), 3)}{done ? '。もうほとんど減りません' : ''}</p>
    <p className={f.readout}>z = {fmt(model.w)}x {model.b > 0 ? '+' : '−'} {fmt(Math.abs(model.b))}　傾き：w は {fmt(g.w, 3)}、b は {fmt(g.b, 3)}（学習率 {RATE}）</p>
  </DemoCard>;
}

function Threshold() {
  const [t, setT] = useState(0.5);
  const { caught, wrongly, missed } = sort(t);
  const line = clamp(t, 0.05, 0.95);
  return <DemoCard title="迷惑メールフォルダに入れる線を決める">
    <Plot {...X_AXIS} label={`しきい値 ${fmt(t)} のとき、12通の分け方`} over={({ X, Y }) => {
      const seen = new Map<string, number>();
      return MAILS.map((m, i) => {
        const at = seen.get(`${m.x}`) ?? 0;
        seen.set(`${m.x}`, at + 1);
        const wrong = caught.includes(m) !== !!m.spam;
        return <circle key={i} cx={X(m.x) + at * 13 - 6} cy={Y(probability(FILTER, m.x))} r={5.5} strokeWidth={2.5}
          className={wrong ? (m.spam ? f.fText : f.fAccent) : m.spam ? f.sError : f.sOk} />;
      });
    }}>
      {scale => <>{modelCurve(FILTER, scale)}<line x1={scale.X(-0.6)} x2={scale.X(6.8)} y1={scale.Y(line)} y2={scale.Y(line)} className={f.sText} strokeWidth={2} strokeDasharray="6 4" /></>}
    </Plot>
    <p className={f.readout}>赤い輪はスパム、緑の輪は普通のメール。塗りつぶした点が、間違えたメールです。</p>
    <p className={f.status} aria-live="polite">普通のメールを捨てた：{wrongly}通　スパムを通した：{missed}通</p>
    <DemoStepper label="確率がこれ以上なら、迷惑メールへ" valueText={fmt(t)} min={0.05} max={0.95} step={0.05} bump={0.1} value={t} onChange={setT} />
  </DemoCard>;
}

const SAMPLES = [
  ['当選のお知らせ', 'おめでとうございます！当選しました。賞金の受け取りは今すぐ下のリンクをクリック。登録は無料、本日限定です。'],
  ['友だちから', '来週の飲み会、19時に駅前でどう？ 無料の駐車場もあるよ。'],
  ['お店から', '本日限定！送料無料。今すぐクリックして、クーポンを受け取ってください。'],
] as const;
function TryIt() {
  const [text, setText] = useState<string>(SAMPLES[1][1]);
  const x = countWords(text), p = probability(FILTER, x);
  return <DemoCard title="自分の文章で試す">
    <Choices label="見本を入れる" options={SAMPLES} isPicked={v => v === text} onPick={setText} />
    <textarea value={text} onChange={event => setText(event.target.value)} rows={4} aria-label="メールの文章"
      style={{ width: '100%', boxSizing: 'border-box', padding: '.6rem', border: '1px solid var(--line)', borderRadius: 8, background: 'var(--bg)', color: 'var(--text)', font: 'inherit', fontSize: 16, resize: 'vertical' }} />
    <p className={f.readout}>数えている言葉：{WORDS.join('、')}。入れた文章はこの画面の中だけで使い、どこにも送りません。</p>
    <Bar label="スパムの確率" share={p} value={percent(p)} tone={p > 0.5 ? 'error' : 'success'} strong />
    <p className={f.status} aria-live="polite">あやしい言葉 {x}個　→　{verdict(p)}</p>
  </DemoCard>;
}

export const lab: WorkshopLab = {
  demos: { filter: Filter, straight: Straight, odds: Odds, sigmoid: Sigmoid, logs: Logs, surprise: Surprise, train: Train, threshold: Threshold, tryit: TryIt },
  // The finished filter's curve with the twelve mails.
  Preview: () => <Plot {...X_AXIS} label="あやしい言葉の数と、スパムの確率のS字曲線" over={dots}>{scale => modelCurve(FILTER, scale)}</Plot>,
};
