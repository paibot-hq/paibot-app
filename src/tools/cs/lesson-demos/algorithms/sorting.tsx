import { useMemo, useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, DemoMetrics, DemoStepper, Note, PlayerButtons, Segments, Status, f, useElementWidth, usePlayer, type Cell } from '../kit';
import { HANDS, cardName, cardRun, isStable, race, type Card, type Hand, type Order, type Pivot, type Simple } from './sorting-math';

// algorithms/sorting's demos. cards (step 3): the three simple sorts over seven cards, one comparison or move a step, two equal
// cards told apart. race (step 7): the comparisons of all six sorts, by the number of items and the order they come in.

const METHOD_NAMES: { value: Simple; label: string }[] = [{ value: 'selection', label: '選択' }, { value: 'insertion', label: '挿入' }, { value: 'bubble', label: 'バブル' }];

function Cards() {
  const [method, setMethod] = useState<Simple>('selection');
  const [hand, setHand] = useState<Hand>('mixed');
  const states = useMemo(() => cardRun(method, HANDS[hand]), [method, hand]);
  const player = usePlayer(states.length, `${method} ${hand}`);
  const s = states[player.at];
  const cells: Cell[] = s.cards.map((card, at) => ({
    text: card ? cardName(card) : '　',
    tone: s.now.includes(at) ? 'now' : s.moved.includes(at) ? 'on' : s.done.includes(at) ? 'ok' : card ? undefined : 'dim',
  }));
  const kept = s.end && isStable(s.cards.filter((card): card is Card => card !== null));
  return <DemoCard title="7枚の札を1手ずつ並べる">
    <Segments label="方法" value={method} onChange={setMethod} options={METHOD_NAMES} />
    <Cells cells={cells} label="机の札（小さい順に並べる）" />
    {method === 'insertion' && <Note>手に持っている札：{s.held ? cardName(s.held) : 'なし'}</Note>}
    <Status tone={s.end ? (kept ? 'ok' : 'warn') : undefined}>{s.say}</Status>
    <PlayerButtons player={player} />
    <DemoMetrics items={[
      { label: '見比べた回数', value: `${s.compared} 回`, accent: true },
      { label: method === 'insertion' ? '右へずらした回数' : '入れ替えた回数', value: `${s.moves} 回` },
    ]} />
    <Segments label="はじめの並び" value={hand} onChange={setHand} options={[{ value: 'mixed', label: 'ばらばら' }, { value: 'nearly', label: 'ほぼ順番どおり' }, { value: 'reversed', label: '逆順' }]} />
    <Note>5a と 5b は、同じ「5」の札です。もとの順番を見分けるために印を付けました。</Note>
  </DemoCard>;
}

const ORDERS: { value: Order; label: string }[] = [{ value: 'mixed', label: 'ばらばら' }, { value: 'sorted', label: '整列済み' }, { value: 'reversed', label: '逆順' }];

function Race() {
  const [power, setPower] = useState(6);
  const [order, setOrder] = useState<Order>('mixed');
  const [pivot, setPivot] = useState<Pivot>('first');
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const n = 2 ** power;
  const rows = useMemo(() => race(n, order, pivot), [n, order, pivot]);
  const most = Math.max(...rows.map(row => row.compared)), least = rows.reduce((best, row) => row.compared < best.compared ? row : best);
  const quick = rows[rows.length - 1], worst = quick.compared === rows[0].compared;
  const w = Math.max(260, Math.min(width, 560)), left = 66, right = 64, rowH = 30;
  return <DemoCard title="6つの方法で、見比べる回数を競う">
    <DemoStepper label="枚数" valueText={`${n.toLocaleString('ja-JP')} 枚`} min={4} max={10} step={1} value={power} onChange={setPower} />
    <Segments label="はじめの並び" value={order} onChange={setOrder} options={ORDERS} />
    <div ref={ref} className={f.svgWrap}>
      <svg width={w} height={rows.length * rowH} viewBox={`0 0 ${w} ${rows.length * rowH}`} role="img" aria-label={rows.map(row => `${row.name}ソートは${row.compared}回`).join('、')}>
        {rows.map((row, r) => {
          const bar = Math.max(2, row.compared / most * (w - left - right)), best = row.id === least.id;
          return <g key={row.id}>
            <text x={left - 8} y={r * rowH + 20} textAnchor="end" className={f.tText}>{row.name}</text>
            <rect x={left} y={r * rowH + 6} width={bar} height={rowH - 12} rx={3} className={best ? f.fOk : row.id === 'quick' && worst ? f.fText : f.fAccent} />
            <text x={left + bar + 6} y={r * rowH + 20} className={best ? f.tOk : f.tText}>{row.compared.toLocaleString('ja-JP')}</text>
          </g>;
        })}
      </svg>
    </div>
    <Status tone={worst ? 'warn' : undefined}>{`いちばん少ないのは${least.name}ソートの ${least.compared.toLocaleString('ja-JP')} 回。`}{worst
      ? 'クイックソートは左右に分かれず、選択ソートと同じ回数まで増えました。'
      : `いちばん多い方法は、その約 ${Math.round(most / least.compared).toLocaleString('ja-JP')} 倍です。`}</Status>
    <Segments label="クイックソートの基準" value={pivot} onChange={setPivot} options={[{ value: 'first', label: 'クイックの基準は先頭' }, { value: 'middle', label: '基準は真ん中' }]} />
    <Note>値を見比べる回数だけを数えています。実際の速さには、値を動かす手間やメモリの使い方も関わります。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'cards': Cards,
  'race': Race,
};
