import { useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, DemoMetrics, DemoStepper, Note, PlayerButtons, Segments, Status, usePlayer, type Cell } from '../kit';
import { SHUFFLED, SORTED, binaryTrace, linearTrace, worstBinary, worstLinear } from './searching-math';

// algorithms/searching's demos. halving (step 2): linear and binary search over fifteen cards, one comparison a step.
// growth (step 3): the most comparisons of each as the number of items doubles.

function Halving() {
  const [method, setMethod] = useState<'linear' | 'binary'>('binary');
  const [order, setOrder] = useState<'sorted' | 'shuffled'>('sorted');
  const [target, setTarget] = useState(52);
  const data = order === 'sorted' ? SORTED : SHUFFLED;
  const states = (method === 'binary' ? binaryTrace : linearTrace)(data, target);
  const player = usePlayer(states.length, `${method} ${order} ${target}`);
  const s = states[player.at];
  const value = s.mid === null ? null : data[s.mid - 1];
  const cells: Cell[] = data.map((x, i) => {
    const at = i + 1, out = at < s.low || at > s.high;
    const marks = method === 'binary' ? [at === s.low && 'low', at === s.mid && 'mid', at === s.high && 'high'].filter(Boolean).join(' ') : at === s.mid ? 'i' : '';
    return { text: x, mark: marks, tone: at === s.mid ? (s.result === 'found' ? 'ok' : 'now') : out ? 'dim' : undefined };
  });
  const really = data.includes(target);
  let status = `${target} を探します。「1手進む」で1枚ずつ見ていきます。`;
  if (value !== null) {
    status = s.result === 'found' ? `${s.mid}枚目は ${value}。${s.looked}枚見て見つかりました。`
      : s.result === 'missing' ? (really ? `${s.looked}枚見て「無い」と答えました。本当は ${data.indexOf(target) + 1}枚目にあります。` : `${s.looked}枚見て、「無い」と分かりました。`)
        : method === 'linear' ? `${s.mid}枚目は ${value}。違うので次へ。`
          : value < target ? `${s.mid}枚目は ${value} で、${target} より小さい。ここから左は捨てます。` : `${s.mid}枚目は ${value} で、${target} より大きい。ここから右は捨てます。`;
  }
  return <DemoCard title="15枚のカードから探す">
    <Segments label="探し方" value={method} onChange={setMethod} options={[{ value: 'binary', label: '真ん中から' }, { value: 'linear', label: '前から順に' }]} />
    <Segments label="探す番号" value={target} onChange={setTarget} options={[52, 3, 80, 50].map(value => ({ value, label: value === 50 ? '50（無い番号）' : `${value}` }))} />
    <Cells cells={cells} label="カード" />
    <Status tone={s.result === 'found' ? 'ok' : s.result === 'missing' && really ? 'warn' : undefined}>{status}</Status>
    <PlayerButtons player={player} />
    <Segments label="並び" value={order} onChange={setOrder} options={[{ value: 'sorted', label: '番号順' }, { value: 'shuffled', label: 'ばらばら' }]} />
    {order === 'shuffled' && <Note>並んでいない列では、「真ん中から」探すと、あるはずの番号を見落とすことがあります。</Note>}
  </DemoCard>;
}

function Growth() {
  const [power, setPower] = useState(4);
  const n = 2 ** power;
  return <DemoCard title="件数を2倍、2倍と増やしてみる">
    <DemoStepper label="件数" valueText={`${n.toLocaleString('ja-JP')} 件`} min={4} max={20} step={1} value={power} onChange={setPower} />
    <DemoMetrics items={[
      { label: '前から順に（最悪）', value: `${worstLinear(n).toLocaleString('ja-JP')} 回` },
      { label: '真ん中から（最悪）', value: `${worstBinary(n)} 回`, accent: true },
    ]} />
    <Note>件数が2倍になるたびに、前から順に見る回数は2倍、真ん中から見る回数は1回だけ増えます。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'halving': Halving,
  'growth': Growth,
};
