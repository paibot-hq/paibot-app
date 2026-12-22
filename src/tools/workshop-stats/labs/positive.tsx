import { useRef, useState } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth } from '../../ai-ds/demos/shared';
import type { WorkshopLab } from '../../workshop/labs';
import { Bar, Choices, DataTable } from '../../workshop/labs/parts';
import { BAGS, BAG_SEED, EXAMPLE, MAIL, after, answers, bagOdds, groups, pickBag, toShare, wholeOdds, type Bag, type Test } from './positive-math';
import { seeded, type Random } from './random';

// 課題6「陽性なら本当に病気？」's demos:
//   crowd   a thousand people, tested: who is positive (lesson 1)
//   whole   the same people out of two different wholes (lesson 2)
//   prior   how common the illness is changes what a positive means (lesson 3)
//   again   a second and a third test, by multiplying the odds (lesson 4)
//   bags    which bag is it? The odds after each ball (lesson 5)
//   judge   the reader's own question (lesson 5)

const percent = (p: number, digits = 1) => `${fmt(100 * p, digits)}%`;
const NOTE = '病気も検査も数字も、考え方を練習するために作ったもので、実際の病気や検査の話ではありません。';

type Kind = 'hit' | 'miss' | 'alarm' | 'clear';
const NAMES: Record<Kind, string> = { hit: '病気で、陽性', miss: '病気だが、陰性', alarm: '病気ではないが、陽性', clear: '病気ではなく、陰性' };
const COLOURS: Record<Kind, string> = { hit: 'var(--error)', miss: 'color-mix(in srgb, var(--error) 45%, var(--bg))', alarm: 'var(--accent)', clear: 'var(--line)' };
const KINDS: readonly Kind[] = ['hit', 'miss', 'alarm', 'clear'];

// A thousand squares, 40 to a row, the ill first.
function People({ test, faded }: { test: Test; faded?: (kind: Kind) => boolean }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(280, width), s = w / 40, g = groups(test);
  const ends: [Kind, number][] = [];
  let at = 0;
  for (const kind of KINDS) { at += Math.round(g[kind]); ends.push([kind, at]); }
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={s * 25} viewBox={`0 0 ${w} ${s * 25}`} role="img" aria-label={`1000人のうち、${KINDS.map(kind => `${NAMES[kind]} ${Math.round(g[kind])}人`).join('、')}`}>
      {Array.from({ length: 1000 }, (_, i) => {
        const kind = ends.find(([, end]) => i < end)?.[0] ?? 'clear';
        return <rect key={i} x={s * (i % 40) + s * 0.1} y={s * Math.floor(i / 40) + s * 0.1} width={s * 0.8} height={s * 0.8} rx={s * 0.15} style={{ fill: COLOURS[kind] }} opacity={faded?.(kind) ? 0.15 : 1} />;
      })}
    </svg>
  </div>;
}
function Legend({ test, kinds = KINDS }: { test: Test; kinds?: readonly Kind[] }) {
  const g = groups(test);
  return <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: '.3rem 1rem', fontSize: '.88rem' }}>
    {kinds.map(kind => <li key={kind} style={{ display: 'flex', alignItems: 'center', gap: '.35rem' }}>
      <span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: 2, background: COLOURS[kind], border: '1px solid var(--muted)' }} />{NAMES[kind]} {fmt(g[kind], 0)}人
    </li>)}
  </ul>;
}

function Crowd() {
  const [tested, setTested] = useState(false);
  const before: Test = { prior: EXAMPLE.prior, found: 1, wrong: 0 }, g = groups(EXAMPLE);
  return <DemoCard title="1000人の町で、全員が検査を受ける">
    <Choices label="検査の前と後" options={[['検査の前', false], ['検査をする', true]] as const} isPicked={v => v === tested} onPick={setTested} />
    <People test={tested ? EXAMPLE : before} />
    {tested ? <Legend test={EXAMPLE} /> : <p className={f.readout}>赤いマスが、病気の10人です。残りの990人は、病気ではありません。</p>}
    <p className={f.status} aria-live="polite">{tested ? `陽性は全部で ${fmt(g.hit + g.alarm, 0)}人。そのうち病気の人は ${fmt(g.hit, 0)}人` : '検査をすると、だれが陽性になるでしょう'}</p>
    <p className={f.readout}>{NOTE}</p>
  </DemoCard>;
}

type Whole = 'all' | 'ill' | 'positive';
function Wholes() {
  const [whole, setWhole] = useState<Whole>('all');
  const inside: Record<Whole, (kind: Kind) => boolean> = { all: () => true, ill: kind => kind === 'hit' || kind === 'miss', positive: kind => kind === 'hit' || kind === 'alarm' };
  const g = groups(EXAMPLE);
  return <DemoCard title="だれの中での割合？">
    <Choices label="全体とみなす人たち" options={[['町の全員', 'all'], ['病気の人の中で', 'ill'], ['陽性の人の中で', 'positive']] as const} isPicked={v => v === whole} onPick={setWhole} />
    <People test={EXAMPLE} faded={kind => !inside[whole](kind)} />
    <Legend test={EXAMPLE} kinds={KINDS.filter(inside[whole])} />
    <p className={f.status} aria-live="polite">{whole === 'all' ? '割合を考える前に、全体を選んでください'
      : whole === 'ill' ? `病気の人 ${fmt(g.ill, 0)}人のうち、陽性は ${fmt(g.hit, 0)}人：${percent(g.hit / g.ill, 0)}`
        : `陽性の人 ${fmt(g.hit + g.alarm, 0)}人のうち、病気は ${fmt(g.hit, 0)}人：${percent(g.hit / (g.hit + g.alarm))}`}</p>
    <p className={f.readout}>{NOTE}</p>
  </DemoCard>;
}

function Prior() {
  const [ill, setIll] = useState(10);
  const test = { ...EXAMPLE, prior: ill / 1000 }, g = groups(test), a = answers(test);
  return <DemoCard title="病気の人の多さを変える">
    <People test={test} />
    <Legend test={test} />
    <DemoStepper label="1000人のうち、病気の人" valueText={`${ill}人`} min={10} max={500} step={10} bump={10} value={ill} onChange={setIll} />
    <Bar labelWidth="9em" label="陽性 → 病気" share={a.ifPositive} value={percent(a.ifPositive)} tone="error" strong />
    <Bar labelWidth="9em" label="陰性 → 病気でない" share={a.ifNegative} value={percent(a.ifNegative)} tone="success" />
    <p className={f.status} aria-live="polite">陽性 {fmt(g.hit + g.alarm, 0)}人のうち、病気の人は {fmt(g.hit, 0)}人（{percent(a.ifPositive)}）</p>
    <p className={f.readout}>棒は、陽性の人が病気である割合と、陰性の人が病気でない割合。検査の性能は変えていません。見つける割合は 90%、間違えて陽性にする割合は 10% のままです。{NOTE}</p>
  </DemoCard>;
}

const against = (results: readonly boolean[]) => wholeOdds(results).join(' 対 ');
function Again() {
  const [results, setResults] = useState<readonly boolean[]>([]);
  const odds = after(EXAMPLE, results);
  const rows = [['検査の前', '', against([]), percent(EXAMPLE.prior)], ...results.map((positive, i) => {
    const o = after(EXAMPLE, results.slice(0, i + 1));
    return [`${i + 1}回目：${positive ? '陽性' : '陰性'}`, positive ? '× 9' : '÷ 9', against(results.slice(0, i + 1)), percent(toShare(o))];
  })];
  return <DemoCard title="結果が出るたびに、オッズを更新する">
    <DataTable head={['', '倍率', 'オッズ', '確率']} rows={rows} marked={rows.length - 1} />
    <div className={f.row}>
      <button type="button" className={f.button} disabled={results.length >= 5} onClick={() => setResults([...results, true])}>陽性が出た</button>
      <button type="button" className={f.button} disabled={results.length >= 5} onClick={() => setResults([...results, false])}>陰性が出た</button>
      <button type="button" className={f.button} onClick={() => setResults([])}>はじめから</button>
    </div>
    <Bar label="病気の確率" share={toShare(odds)} value={percent(toShare(odds))} tone="error" strong />
    <p className={f.status} aria-live="polite">{results.length === 0 ? '検査の前：1000人に10人なので 1 対 99' : `${results.length}回の検査のあと：${against(results)}、確率 ${percent(toShare(odds))}`}</p>
    <p className={f.readout}>オッズは「病気 対 病気でない」の比です。1回ごとの間違いが、前の間違いと無関係に起こる場合の計算です。</p>
    <p className={f.readout}>{NOTE}</p>
  </DemoCard>;
}

const FIRST_BAG = pickBag(seeded(BAG_SEED));
function Bags() {
  const random = useRef<Random | null>(null);
  // The generator goes on from the coin that picked the first bag.
  const next = () => { if (!random.current) { random.current = seeded(BAG_SEED); pickBag(random.current); } return random.current; };
  const [bag, setBag] = useState<Bag>(FIRST_BAG);
  const [draws, setDraws] = useState<readonly boolean[]>([]);
  const [open, setOpen] = useState(false);
  const p = toShare(bagOdds(draws));
  return <DemoCard title="どっちの袋？">
    <div className={f.row}>
      <button type="button" className={f.button} disabled={open || draws.length >= 12} onClick={() => setDraws([...draws, next()() < BAGS[bag]])}>玉を1個引いて、戻す</button>
      <button type="button" className={f.button} disabled={open || draws.length === 0} onClick={() => setOpen(true)}>袋の正体を見る</button>
      <button type="button" className={f.button} onClick={() => { setBag(pickBag(next())); setDraws([]); setOpen(false); }}>別の袋で遊ぶ</button>
    </div>
    <p className={f.readout} style={{ minHeight: '1.8em' }}>引いた玉：{draws.length === 0 ? 'まだありません' : draws.map((isRed, i) => <span key={i} title={isRed ? '赤' : '青'} style={{ display: 'inline-block', width: 20, height: 20, lineHeight: '20px', margin: '0 2px', borderRadius: 999, textAlign: 'center', fontSize: 11, color: 'var(--bg)', background: isRed ? 'var(--error)' : 'var(--accent)' }}>{isRed ? '赤' : '青'}</span>)}</p>
    <Bar labelWidth="7em" label="赤い袋の確率" share={p} value={percent(p)} tone="error" strong />
    <Bar labelWidth="7em" label="青い袋の確率" share={1 - p} value={percent(1 - p)} />
    <p className={f.status} data-tone={open ? 'ok' : undefined} aria-live="polite">{open ? `正体は、${bag === 'red' ? '赤い' : '青い'}袋でした` : draws.length === 0 ? 'まだ半々です' : `${draws.length}個引いて、赤い袋の確率 ${percent(p)}`}</p>
    <p className={f.readout}>赤い袋は10個のうち8個が赤、青い袋は10個のうち4個が赤。どちらの袋かは、コインで決めました。</p>
  </DemoCard>;
}

const TASKS = [
  ['迷惑メールの「当選」', { test: MAIL, sign: '「当選」がある', truth: '迷惑メール' }],
  ['検査の例', { test: EXAMPLE, sign: '陽性になる', truth: '病気' }],
  ['カードの不正利用の警告', { test: { prior: 0.001, found: 0.99, wrong: 0.02 }, sign: '警告が出る', truth: '不正利用' }],
] as const;
function Judge() {
  const [at, setAt] = useState(0);
  const [test, setTest] = useState<Test>(MAIL);
  const { sign, truth } = TASKS[at][1], a = answers(test), per = test.prior < 0.01 ? 10000 : 1000, g = groups(test, per);
  const digits = (x: number) => (Math.abs(x - Math.round(x)) < 0.05 ? 0 : 1);
  return <DemoCard title="ベイズ計算機">
    <Choices label="場面" options={TASKS.map(([name], i) => [name, i] as const)} isPicked={v => v === at} onPick={v => { setAt(v); setTest(TASKS[v][1].test); }} />
    <DemoStepper label={`もともと「${truth}」である割合`} valueText={percent(test.prior)} min={0.001} max={0.5} step={0.001} bump={0.01} value={test.prior} onChange={prior => setTest({ ...test, prior })} />
    <DemoStepper label={`「${truth}」のとき、${sign}割合`} valueText={percent(test.found, 0)} min={0.01} max={0.99} step={0.01} bump={0.05} value={test.found} onChange={found => setTest({ ...test, found })} />
    <DemoStepper label={`「${truth}」ではないのに、${sign}割合`} valueText={percent(test.wrong, 0)} min={0.01} max={0.99} step={0.01} bump={0.05} value={test.wrong} onChange={wrong => setTest({ ...test, wrong })} />
    <DataTable head={[`${sign}もの`, `${per}件中`]} rows={[
      [`本物の${truth}`, fmt(g.hit, digits(g.hit))], ['空振り', fmt(g.alarm, digits(g.alarm))], ['合計', fmt(g.hit + g.alarm, digits(g.hit + g.alarm))],
    ]} />
    <Bar labelWidth="6em" label={truth} share={a.ifPositive} value={percent(a.ifPositive)} tone="error" strong />
    <p className={f.status} aria-live="polite">{sign}とき、本当に「{truth}」である確率は {percent(a.ifPositive)}</p>
    <p className={f.readout}>最初に入っている数字は、どれも練習用に作ったものです。実際の検査の結果を判断するためのものではありません。</p>
  </DemoCard>;
}

export const lab: WorkshopLab = {
  demos: { crowd: Crowd, whole: Wholes, prior: Prior, again: Again, bags: Bags, judge: Judge },
  Preview: () => <People test={EXAMPLE} />,
};
