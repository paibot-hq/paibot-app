import { useRef, useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt } from '../../ai-ds/demos/shared';
import type { WorkshopLab } from '../../workshop/labs';
import { Bar, Choices, Plot, polyline } from '../../workshop/labs/parts';
import { SHOP, difference, effect, experiment, pValue, power, shuffle, significant, watch, type Trial } from './button-math';
import { Histogram, WholeField, count } from './parts';
import { seeded, type Random } from './random';

// 課題5「新しいボタンで本当に売れた？」's demos:
//   same     two identical buttons: a difference shows up all the same (lesson 1)
//   shuffle  a world where the button does nothing: deal the buyers out again and again (lesson 2)
//   pvalue   how many bought with the new button, and the p-value (lesson 3)
//   alarms   a hundred experiments with identical buttons (lesson 4)
//   size     how many people it takes to notice a real difference (lesson 4)
//   peek     looking every day and stopping at the first good news (lesson 5)
//   judge    the reader's own experiment (lesson 5)

const percent = (p: number, digits = 1) => `${fmt(100 * p, digits)}%`;
const pText = (p: number) => (p < 0.001 ? '0.1% より小さい' : percent(p));
const signed = (x: number) => (x > 0 ? `+${x}` : x < 0 ? `−${-x}` : '0');

function useRandom(seed: number) {
  const random = useRef<Random | null>(null);
  return { next: () => (random.current ??= seeded(seed)), reset: () => { random.current = null; } };
}

function Same() {
  const random = useRandom(12);
  const [runs, setRuns] = useState<{ a: number; b: number }[]>([]);
  const last = runs.at(-1);
  return <DemoCard title="まったく同じボタンを、2つのグループに見せる">
    <Bar labelWidth="7em" label="グループ1" share={(last?.a ?? 0) / 160} value={last ? `${last.a}人` : '−'} />
    <Bar labelWidth="7em" label="グループ2" share={(last?.b ?? 0) / 160} value={last ? `${last.b}人` : '−'} />
    <div className={f.row}>
      <button type="button" className={f.button} onClick={() => { const { a, b } = experiment(random.next(), 1000, 0.1, 0.1); setRuns([...runs, { a, b }].slice(-12)); }}>1000人ずつに見せる</button>
      <button type="button" className={f.button} onClick={() => { random.reset(); setRuns([]); }}>はじめから</button>
    </div>
    <p className={f.status} aria-live="polite">{last ? `買った人の差：${Math.abs(last.b - last.a)}人` : 'まだ見せていません'}</p>
    {runs.length > 1 && <p className={f.readout}>これまでの差：{runs.map(r => `${Math.abs(r.b - r.a)}人`).join('、')}</p>}
    <p className={f.readout}>どちらのグループも、1人が買う確率は 10%。お店も数字も、練習用に作ったものです。</p>
  </DemoCard>;
}

const SEEN = SHOP.b - SHOP.a;
function Shuffle() {
  const random = useRandom(3);
  const [gaps, setGaps] = useState<number[]>([]);
  const add = (times: number) => { const next = random.next(); setGaps([...gaps, ...Array.from({ length: times }, () => shuffle(next))]); };
  const counts = count(gaps, -64, 4, 32), far = gaps.filter(g => Math.abs(g) >= SEEN).length;
  return <DemoCard title="買った225人を、配り直す">
    <Histogram label={`${gaps.length}回の配り直しで出た差の分布`} from={-64} width={4} counts={counts} top={Math.max(5, ...counts)} xTicks={[-50, -25, 0, 25, 50]} tick={v => signed(v)} xLabel="新しいボタン側が何人多いか" yLabel="回数"
      soft={(left, right) => Math.abs((left + right) / 2) < SEEN} />
    <div className={f.row}>
      {[1, 100, 1000].map(times => <button key={times} type="button" className={f.button} disabled={gaps.length + times > 10000} onClick={() => add(times)}>{times}回配り直す</button>)}
      <button type="button" className={f.button} onClick={() => { random.reset(); setGaps([]); }}>はじめから</button>
    </div>
    <p className={f.status} aria-live="polite">{gaps.length === 0 ? 'まだ配り直していません' : `${gaps.length}回のうち、差が25人以上ついたのは ${far}回（${percent(far / gaps.length)}）`}</p>
    {gaps.length > 0 && <p className={f.readout}>最後の配り直しの差：{signed(gaps.at(-1)!)}人。濃い棒が、左右どちらかに25人以上の差がついた回です。</p>}
  </DemoCard>;
}

function PValue() {
  const [b, setB] = useState(125);
  const trial = { ...SHOP, b }, p = pValue(trial), low = p < 0.05;
  return <DemoCard title="新しいボタンで買った人数を変える">
    <Bar labelWidth="7.5em" label="今のボタン" share={SHOP.a / 200} value={`${SHOP.a}人`} tone="muted" />
    <Bar labelWidth="7.5em" label="新しいボタン" share={b / 200} value={`${b}人`} />
    <DemoStepper label="新しいボタンで買った人（1000人のうち）" valueText={`${b}人`} min={60} max={160} step={1} bump={5} value={b} onChange={setB} />
    <p className={f.status} data-tone={low ? 'ok' : undefined} aria-live="polite">p値 {pText(p)}　{low ? '5% より小さい：偶然だけでは起こりにくい差' : '5% 以上：偶然だけでも、起こりうる差'}</p>
    <Bar labelWidth="7.5em" label="p値" share={p} value={p < 0.001 ? '0.1%未満' : percent(p)} tone={low ? 'success' : 'muted'} strong />
  </DemoCard>;
}

const alarms = (random: Random) => Array.from({ length: 100 }, () => significant(experiment(random, 1000, 0.1, 0.1)));
function Alarms() {
  const random = useRandom(9);
  const [all, setAll] = useState<readonly boolean[] | null>(null);
  const [past, setPast] = useState<number[]>([]);
  const wrong = all?.filter(Boolean).length ?? 0;
  return <DemoCard title="同じボタンどうしの実験を、100回">
    <div role="img" aria-label={all ? `100回のうち${wrong}回が「差がある」` : 'まだ実験していません'} style={{ display: 'grid', gridTemplateColumns: 'repeat(20, 1fr)', gap: 3 }}>
      {Array.from({ length: 100 }, (_, i) => <span key={i} style={{ aspectRatio: '1', borderRadius: 3, background: all?.[i] ? 'var(--error)' : 'var(--line)' }} />)}
    </div>
    <div className={f.row}><button type="button" className={f.button} onClick={() => { const next = alarms(random.next()); setAll(next); setPast([...past, next.filter(Boolean).length].slice(-10)); }}>100回実験する</button></div>
    <p className={f.status} aria-live="polite">{all ? `「差がある」と出てしまった実験：${wrong}回` : '赤いマスが、「差がある」と出た実験です'}</p>
    {past.length > 1 && <p className={f.readout}>これまで：{past.map(v => `${v}回`).join('、')}</p>}
  </DemoCard>;
}

const GROUPS = [500, 1000, 2000, 4000, 8000] as const;
function Size() {
  const [better, setBetter] = useState(0.125);
  return <DemoCard title="本当に差があるとき、気づける確率">
    <Choices label="新しいボタンの本当の実力" options={[['10% → 12.5%', 0.125], ['10% → 11%', 0.11]] as const} isPicked={v => v === better} onPick={setBetter} />
    {GROUPS.map(n => <Bar key={n} labelWidth="6.5em" label={`${n}人ずつ`} share={power(n, 0.1, better)} value={percent(power(n, 0.1, better), 0)} tone={power(n, 0.1, better) >= 0.8 ? 'success' : 'accent'} />)}
    <p className={f.status} aria-live="polite">1000人ずつの実験で気づける確率は {percent(power(1000, 0.1, better), 0)}</p>
    <p className={f.readout}>p値が 5% を下回る確率です。80% を超えると緑になります。</p>
  </DemoCard>;
}

const DAYS = 14;
function Peek() {
  const random = useRandom(2);
  const [path, setPath] = useState<readonly number[]>([]);
  const [tally, setTally] = useState({ runs: 0, last: 0, any: 0 });
  const run = (times: number) => {
    const next = random.next();
    let { runs, last, any } = tally, walk: readonly number[] = path;
    for (let i = 0; i < times; i++) {
      walk = watch(next, DAYS);
      runs++;
      if (Math.abs(walk[DAYS - 1]) > 1.96) last++;
      if (walk.some(z => Math.abs(z) > 1.96)) any++;
    }
    setPath(walk);
    setTally({ runs, last, any });
  };
  const share = (n: number) => (tally.runs > 0 ? n / tally.runs : 0);
  return <DemoCard title="毎日のぞくと、何が起きる？">
    <Plot label="差の大きさの、14日間の動き" x={[0, DAYS]} y={[-4, 4]} xTicks={[2, 4, 6, 8, 10, 12, 14]} xLabel="日目" yLabel="差の大きさ（偶然のゆらぎの何倍か）" yTicks={[-2, 0, 2]} tick={v => fmt(v, 0)} ratio={0.45}
      over={scale => path.map((z, i) => <circle key={i} cx={scale.X(i + 1)} cy={scale.Y(Math.max(-3.9, Math.min(3.9, z)))} r={4.5} className={Math.abs(z) > 1.96 ? f.sError : f.fAccent} strokeWidth={3} />)}>
      {scale => <>
        {[-1.96, 1.96].map(v => <line key={v} x1={scale.X(0)} x2={scale.X(DAYS)} y1={scale.Y(v)} y2={scale.Y(v)} className={f.sError} strokeWidth={2} strokeDasharray="6 4" />)}
        <path d={polyline(path.map((z, i) => [i + 1, z] as const), scale)} className={f.sAccent} strokeWidth={2} />
      </>}
    </Plot>
    <p className={f.readout}>2つは、まったく同じボタンです。赤い点線の外に出た日は、p値が 5% を下回っています。</p>
    <div className={f.row}>
      {[1, 100].map(times => <button key={times} type="button" className={f.button} disabled={tally.runs + times > 5000} onClick={() => run(times)}>{times}回実験する</button>)}
      <button type="button" className={f.button} onClick={() => { random.reset(); setPath([]); setTally({ runs: 0, last: 0, any: 0 }); }}>はじめから</button>
    </div>
    <Bar labelWidth="11em" label="最後の日だけ見て間違える" share={share(tally.last)} value={percent(share(tally.last), 0)} tone="success" />
    <Bar labelWidth="11em" label="毎日見て間違える" share={share(tally.any)} value={percent(share(tally.any), 0)} tone="error" />
    <p className={f.status} aria-live="polite">{tally.runs}回の実験で、最後の日だけなら {tally.last}回、毎日見ると {tally.any}回の間違い</p>
  </DemoCard>;
}

function Judge() {
  const [t, setT] = useState<Trial>(SHOP);
  const p = pValue(t), { d, from, to } = effect(t), low = p < 0.05;
  const points = (x: number) => `${x > 0 ? '+' : ''}${fmt(100 * x, Math.abs(d) < 0.01 ? 2 : 1)}`;
  const few = Math.min(t.a, t.b, t.na - t.a, t.nb - t.b) < 10;
  return <DemoCard title="A/Bテスト判定機">
    <div className={f.pair}>
      <WholeField label="今のボタンを見た人" value={t.na} min={10} max={200000} onChange={na => setT({ ...t, na, a: Math.min(t.a, na) })} />
      <WholeField label="そのうち買った人" value={t.a} min={0} max={t.na} onChange={a => setT({ ...t, a })} />
      <WholeField label="新しいボタンを見た人" value={t.nb} min={10} max={200000} onChange={nb => setT({ ...t, nb, b: Math.min(t.b, nb) })} />
      <WholeField label="そのうち買った人" value={t.b} min={0} max={t.nb} onChange={b => setT({ ...t, b })} />
    </div>
    <Choices label="例を入れる" options={[['1000人ずつ', SHOP], ['2000人ずつ', { na: 2000, a: 200, nb: 2000, b: 250 }], ['10万人ずつ', { na: 100000, a: 10000, nb: 100000, b: 10300 }]] as const satisfies readonly (readonly [string, Trial])[]}
      isPicked={v => v.na === t.na && v.a === t.a && v.nb === t.nb && v.b === t.b} onPick={v => setT(v)} />
    <p className={f.readout}>買った割合：{percent(t.a / t.na)} → {percent(t.b / t.nb)}（差 {points(difference(t))}ポイント）</p>
    <p className={f.status} data-tone={low ? 'ok' : undefined} aria-live="polite">p値 {pText(p)}：{low ? '偶然だけでは起こりにくい差です' : '偶然だけでも、起こりうる差です'}</p>
    <p className={f.readout}>{few ? '買った人（または買わなかった人）が10人より少ないので、差の信頼区間は出せません。' : <>差の95% 信頼区間：<b>{points(from)} 〜 {points(to)}</b> ポイント（まんなかは {points(d)}）</>}</p>
  </DemoCard>;
}

const STILL = (() => { const random = seeded(3); return count(Array.from({ length: 2000 }, () => shuffle(random)), -64, 4, 32); })();
export const lab: WorkshopLab = {
  demos: { same: Same, shuffle: Shuffle, pvalue: PValue, alarms: Alarms, size: Size, peek: Peek, judge: Judge },
  Preview: () => <Histogram label="ボタンに効果がない世界で出る差の分布" from={-64} width={4} counts={STILL} xTicks={[-50, -25, 0, 25, 50]} tick={v => signed(v)} xLabel="買った人の差（人）" yLabel="回数" soft={(left, right) => Math.abs((left + right) / 2) < SEEN} />,
};
