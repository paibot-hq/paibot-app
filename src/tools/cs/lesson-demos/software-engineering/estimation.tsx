import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoMetrics, DemoStepper, GraphView, MiniTable, Note, Status, f, fmt, useElementWidth } from '../kit';
import { FEATURES, KINDS, MOST, PER_MONTH, WORK, count, factor, pairs, plain, real, total } from './estimation-math';

// software-engineering/estimation's demos. people (step 2): the same work shared by more and more people, with the lines between them, and
// the months it takes with and without the time they need for each other. points (step 4): the functions of an app counted as points.

function Months({ n }: { n: number }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(256, Math.min(width, 460)), h = 168, left = 28, top = 12, bottom = 26, high = 14;
  const x = (k: number) => left + 6 + (k - 2) / (MOST - 2) * (w - left - 16), y = (months: number) => top + (1 - months / high) * (h - top - bottom);
  const line = (of: (k: number) => number) => Array.from({ length: MOST - 1 }, (_, k) => `${k ? 'L' : 'M'} ${x(k + 2)} ${y(of(k + 2))}`).join(' ');
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`人数と期間のグラフ。${n}人のとき、割り算では ${fmt(plain(n), 1)} か月、相談の時間を入れると ${fmt(real(n), 1)} か月`}>
      {[0, 4, 8, 12].map(m => <g key={m}>
        <line x1={left} x2={w - 4} y1={y(m)} y2={y(m)} className={f.sLine} strokeWidth={1} />
        <text x={left - 5} y={y(m) + 4} textAnchor="end" className={f.tMuted}>{m}</text>
      </g>)}
      {[2, 4, 6, 8, 10, 12, 14, 16].map(k => <text key={k} x={x(k)} y={h - 8} textAnchor="middle" className={f.tMuted}>{k}</text>)}
      <path d={line(plain)} className={`${f.sMuted} ${f.dash}`} strokeWidth={2} />
      <path d={line(real)} className={f.sAccent} strokeWidth={3} />
      <line x1={x(n)} x2={x(n)} y1={y(real(n))} y2={y(plain(n))} className={f.sError} strokeWidth={2} />
      <circle cx={x(n)} cy={y(plain(n))} r={4.5} className={f.fMuted} />
      <circle cx={x(n)} cy={y(real(n))} r={6.5} className={f.fAccent} />
    </svg>
  </div>;
}

function People() {
  const [n, setN] = useState(4);
  const gain = n < MOST ? real(n) - real(n + 1) : 0, slower = n > 2 && real(n) > real(n - 1) + 1e-9;
  const nodes = Array.from({ length: n }, (_, k) => { const a = 2 * Math.PI * k / n - Math.PI / 2; return { id: `${k}`, label: '', x: 0.5 + 0.38 * Math.cos(a), y: 0.5 + 0.5 * Math.sin(a), tone: 'on' as const }; });
  const edges = nodes.flatMap((_, a) => nodes.slice(a + 1).map(node => ({ from: `${a}`, to: node.id })));
  return <DemoCard title={`${WORK}人月の仕事を、何人で？`}>
    <DemoStepper label="人数" valueText={`${n} 人`} min={2} max={MOST} step={1} value={n} onChange={setN} />
    <GraphView nodes={nodes} edges={edges} height={190} radius={8} label={`${n}人が、たがいに相談する線が ${pairs(n)} 本`} />
    <DemoMetrics items={[{ label: '相談の線', value: `${pairs(n)} 本` }, { label: '割り算だけの期間', value: `${fmt(plain(n), 1)} か月` }, { label: '相談の時間を入れた期間', value: `${fmt(real(n), 1)} か月`, accent: true }]} />
    <Months n={n} />
    <Note>横は人数、縦は期間（か月）。点線は割り算だけ、実線は相談の時間を入れた期間です。</Note>
    <Status tone={slower ? 'warn' : undefined}>{slower ? `${n - 1}人のときより、かえって長くかかります。増えた手よりも、相談に消える時間のほうが大きいからです。`
      : gain < 0.05 ? 'ここから先は、人を増やしても、ほとんど早くなりません。' : `もう1人増やすと、${fmt(gain, 1)} か月ほど早くなります。`}</Status>
    <Note>この図では、仲間が1人増えるごとに、だれもが自分の時間の5%を相談に使うとしています。</Note>
  </DemoCard>;
}

function Points() {
  const [chosen, setChosen] = useState<readonly number[]>([0, 1]);
  const [influence, setInfluence] = useState(35);
  const counts = count(chosen), sum = total(counts), adjusted = sum * factor(influence);
  const toggle = (k: number) => setChosen(list => list.includes(k) ? list.filter(x => x !== k) : [...list, k].sort());
  return <DemoCard title="家計簿アプリの大きさを、機能で数える">
    <Note>付ける機能を選んでください。</Note>
    <div className={f.row}>
      {FEATURES.map(({ name }, k) => <button key={name} type="button" className={f.button} aria-pressed={chosen.includes(k)} onClick={() => toggle(k)}>{name}</button>)}
    </div>
    <MiniTable label="機能の種類ごとの点数" head={['種類', '個数', '重み', '点']} rows={KINDS.map(({ short, weight }, k) => [short, counts[k], `×${weight}`, counts[k] * weight])}
      tone={(row, column) => counts[row] === 0 ? 'dim' : column === 3 ? 'on' : undefined} />
    <DemoStepper label="作りの難しさ（影響度の合計）" valueText={`${influence}`} min={0} max={70} step={1} value={influence} onChange={setInfluence} />
    <DemoMetrics items={[{ label: '数えた点数', value: `${sum}` }, { label: `調整後（×${fmt(factor(influence), 2)}）`, value: fmt(adjusted, 1), accent: true }, { label: `工数（1人月に${PER_MONTH}点なら）`, value: `${fmt(adjusted / PER_MONTH, 1)} 人月` }]} />
    <Status>{!chosen.length ? '機能を1つも選んでいないので、0点です。' : `画面の見た目やプログラムの行数を知らなくても、機能の一覧から ${sum} 点と数えられました。`}</Status>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'people': People,
  'points': Points,
};
