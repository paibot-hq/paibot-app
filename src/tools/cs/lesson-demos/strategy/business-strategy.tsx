import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, Note, PlayerButtons, Segments, Status, f, useElementWidth, usePlayer } from '../kit';
import {
  BUSINESSES, CRITERIA, FAST, INVEST, MAX_WEIGHT, MOST, PROPOSALS, WEIGHTS, YEARS, quadrant, run, weighted, winners,
  type Business,
} from './business-strategy-math';

// strategy/business-strategy's demos. portfolio (step 3): four businesses of a bakery on the growth-share map; the reader picks
// where the money goes and plays five years. proposals (step 6): three proposals, their scores weighted by the reader.

const MAX_GROWTH = 22;
function GrowthShare({ now, targets, cash }: { now: readonly Business[]; targets: readonly string[]; cash: readonly number[] }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(270, Math.min(width, 480)), h = 286, left = 22, right = 6, top = 6, bottom = 24;
  // Relative share on a log scale, the larger on the left, as the map is usually drawn: 4 to 0.2.
  const x = (share: number) => left + (Math.log(4.6) - Math.log(share)) / (Math.log(4.6) - Math.log(0.17)) * (w - left - right);
  const y = (growth: number) => h - bottom - growth / MAX_GROWTH * (h - top - bottom);
  const x1 = x(1), y1 = y(FAST), r = (b: Business) => 7 + Math.sqrt(b.sales) * 0.42;
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`市場の成長率と相対市場占有率の地図。${now.map(b => `${b.name}は${quadrant(b)}`).join('、')}`}>
      <rect x={left} y={top} width={w - left - right} height={h - top - bottom} className={f.sLine} strokeWidth={1.5} />
      <rect x={left} y={y1} width={x1 - left} height={h - bottom - y1} className={f.fSoft} />
      <line x1={x1} y1={top} x2={x1} y2={h - bottom} className={f.sMuted} strokeWidth={1.2} />
      <line x1={left} y1={y1} x2={w - right} y2={y1} className={f.sMuted} strokeWidth={1.2} />
      <text x={left + 6} y={top + 16} className={f.tMuted}>花形</text>
      <text x={w - right - 6} y={top + 16} textAnchor="end" className={f.tMuted}>問題児</text>
      <text x={left + 6} y={y1 + 16} className={f.tMuted}>金のなる木</text>
      <text x={w - right - 6} y={y1 + 16} textAnchor="end" className={f.tMuted}>負け犬</text>
      <text x={14} y={(top + h - bottom) / 2} textAnchor="middle" transform={`rotate(-90 14 ${(top + h - bottom) / 2})`} className={f.tMuted}>市場の成長 → 高い</text>
      <text x={left} y={h - 7} className={f.tMuted}>大きい ← 相対市場占有率</text>
      <text x={w - right} y={h - 7} textAnchor="end" className={f.tMuted}>小さい</text>
      {now.map((b, i) => {
        const cx = x(b.share), cy = y(b.growth), on = targets.includes(b.id), radius = r(b), beside = cx + radius + 52 < w - right;
        const at = cy + radius > h - bottom - 4 ? h - bottom - radius - 2 : cy;
        return <g key={b.id}>
          <circle cx={cx} cy={at} r={radius} style={{ fill: on ? 'var(--accent)' : 'var(--muted)', fillOpacity: on ? 0.42 : 0.26 }} />
          <circle cx={cx} cy={at} r={radius} className={on ? f.sAccent : f.sMuted} strokeWidth={on ? 2.4 : 1.2} />
          <text x={beside ? cx + radius + 4 : cx - radius - 4} y={at} textAnchor={beside ? 'start' : 'end'} className={f.tText} paintOrder="stroke" stroke="var(--surface)" strokeWidth={3} style={{ fontWeight: 700 }}>{b.short}</text>
          <text x={beside ? cx + radius + 4 : cx - radius - 4} y={at + 14} textAnchor={beside ? 'start' : 'end'} className={cash[i] < 0 ? f.tError : f.tOk} paintOrder="stroke" stroke="var(--surface)" strokeWidth={3}>{cash[i] < 0 ? `−${-cash[i]}` : `＋${cash[i]}`}</text>
        </g>;
      })}
    </svg>
  </div>;
}

function Portfolio() {
  const [targets, setTargets] = useState<readonly string[]>([]);
  const years = run(targets), player = usePlayer(years.length, targets.join());
  const now = years[player.at], start = years[0].total + targets.length * INVEST;
  const pick = (id: string) => setTargets(targets.includes(id) ? targets.filter(t => t !== id) : [...targets, id].slice(-MOST));
  const names = BUSINESSES.filter(b => targets.includes(b.id)).map(b => b.name).join('と');
  const end = now.businesses.map((b, i) => ({ b, from: quadrant(BUSINESSES[i]), to: quadrant(b) })).filter(m => m.from !== m.to);
  return <DemoCard title="どの商売にお金を回す？">
    <Note>お金を回す商売を{MOST}つまで選び、1年ずつ進めます（1つにつき毎年{INVEST}万円）。</Note>
    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '.4rem' }} role="group" aria-label="お金を回す商売">
      {BUSINESSES.map(b => <button key={b.id} type="button" className={f.button} style={{ padding: '.35rem .3rem', fontSize: '.92rem' }} aria-pressed={targets.includes(b.id)} onClick={() => pick(b.id)}>{b.name}</button>)}
    </div>
    <GrowthShare now={now.businesses} targets={targets} cash={now.cash} />
    <Status>{player.at === 0
      ? `いま：${targets.length ? `${names}にお金を回します。残る現金は年${now.total}万円。` : `4つ合わせて年${now.total}万円の現金が残ります。`}`
      : !player.last ? `${player.at}年目：残る現金は年${now.total}万円。${player.at === 1 ? '伸びていた市場も、少しずつ落ち着いてきます。' : ''}`
        : `${YEARS}年目：残る現金は年${start}万円から${now.total}万円に。${end.length ? `${end.map(m => `${m.b.short}は${m.to}に`).join('、')}なりました。` : ''}`}</Status>
    <PlayerButtons player={player} unit="年" />
    <Note>円の大きさは売上、数字はその年に残る（足りない）現金で、単位は万円です。数字の動き方は、このお話のために決めたものです。</Note>
  </DemoCard>;
}

function Proposals() {
  const [weights, setWeights] = useState<readonly number[]>(WEIGHTS[0].weights);
  const [screen, setScreen] = useState(false);
  const top = winners(weights, screen), most = Math.max(1, ...PROPOSALS.map(p => weighted(p.scores, weights)));
  const preset = WEIGHTS.find(p => p.weights.every((x, i) => x === weights[i]))?.label ?? null;
  const change = (at: number, by: number) => setWeights(weights.map((x, i) => i === at ? Math.max(0, Math.min(MAX_WEIGHT, x + by)) : x));
  const none = weights.every(x => x === 0);
  const head = { fontSize: '.8rem', color: 'var(--muted)', fontWeight: 600, textAlign: 'center' } as const;
  return <DemoCard title="3社の提案に点をつける">
    <Segments label="重みの決め方" value={preset} onChange={label => setWeights(WEIGHTS.find(p => p.label === label)!.weights)} options={WEIGHTS.map(p => ({ value: p.label, label: p.label }))} />
    <div style={{ display: 'grid', gridTemplateColumns: 'auto 112px repeat(3, minmax(26px, 1fr))', alignItems: 'center', rowGap: '.3rem', columnGap: '.25rem', fontVariantNumeric: 'tabular-nums' }}>
      <span style={head}>項目</span><span style={head}>重み</span>{PROPOSALS.map(p => <span key={p.name} style={head}>{p.name[0]}</span>)}
      {CRITERIA.map((name, i) => [
        <span key={name} style={{ fontSize: '.92rem', fontWeight: 600 }}>{name}</span>,
        <span key={`${name}-w`} style={{ display: 'grid', gridTemplateColumns: '44px 1fr 44px', alignItems: 'center', textAlign: 'center' }}>
          <button type="button" className={f.button} style={{ padding: 0 }} disabled={weights[i] === 0} aria-label={`${name}の重みを減らす`} onClick={() => change(i, -1)}>−</button>
          <b>{weights[i]}</b>
          <button type="button" className={f.button} style={{ padding: 0 }} disabled={weights[i] === MAX_WEIGHT} aria-label={`${name}の重みを増やす`} onClick={() => change(i, 1)}>＋</button>
        </span>,
        ...PROPOSALS.map(p => <span key={`${name}-${p.name}`} style={{ textAlign: 'center', opacity: screen && !p.must ? 0.4 : 1 }}>{p.scores[i]}</span>),
      ])}
    </div>
    <button type="button" className={f.button} aria-pressed={screen} onClick={() => setScreen(!screen)}>アレルギー表示ができない会社は、先に外す</button>
    <div style={{ display: 'grid', gap: '.3rem' }} role="group" aria-label="合計点">
      {PROPOSALS.map(p => {
        const sum = weighted(p.scores, weights), out = screen && !p.must, best = !none && top.includes(p.name);
        return <div key={p.name} style={{ display: 'grid', gridTemplateColumns: '2.4em 1fr 4.6em', gap: '.4rem', alignItems: 'center', opacity: out ? 0.5 : 1 }}>
          <b style={{ textDecoration: out ? 'line-through' : undefined }}>{p.name}</b>
          <span style={{ height: 16, borderRadius: 4, background: 'color-mix(in srgb, var(--muted) 14%, var(--bg))' }}><span style={{ display: 'block', height: '100%', borderRadius: 4, width: `${sum / most * 100}%`, background: best ? 'var(--accent)' : 'var(--muted)' }} /></span>
          <span style={{ fontVariantNumeric: 'tabular-nums', fontWeight: best ? 700 : 500 }}>{out ? '対象外' : `${sum}点${best ? ' 1位' : ''}`}</span>
        </div>;
      })}
    </div>
    <Status tone={!none && top.length === 1 && top[0] === 'A社' ? 'warn' : undefined}>{none ? '重みがすべて0では、比べられません。'
      : top.length > 1 ? `${top.join('と')}が同点です。重みの差が、そのまま会社の選び方の差になります。`
        : top[0] === 'A社' ? '1位はA社。ただしA社の案は、必ず要るはずのアレルギー表示ができません。' : `1位は${top[0]}。重みを変えると、1位も入れ替わります。`}</Status>
    <Note>点は5点満点。どの会社の点も変わっていないのに、合計の順位は重みで変わります。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'portfolio': Portfolio,
  'proposals': Proposals,
};
