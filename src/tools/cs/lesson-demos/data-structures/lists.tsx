import { useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, DemoMetrics, GraphView, Note, PlayerButtons, Segments, Status, f, usePlayer, type Cell, type GraphEdge, type GraphNode } from '../kit';
import { CHAIN, arrayCost, arrayRun, listCost, listRun, lost, placeOf, relink, walk, type LinkOp, type RaceOp } from './lists-math';

// data-structures/lists' demos. relink (step 4): the two arrows of an insertion, set in either order; the wrong one loses the rest of
// the list. race (step 5): the same insertion or reading on an array and on a linked list, and what it takes for a million elements.

// Where each stands across the figure. X waits below; the others leave room above them for the badges.
const ACROSS: Record<string, number> = { A: 0, B: 0.33, C: 0.67, D: 1, X: 0.67 };

function Relink() {
  const [mode, setMode] = useState<'insert' | 'remove'>('insert');
  const [ops, setOps] = useState<LinkOp[]>([]);
  const next = ops.reduce(relink, CHAIN);
  const { order, loop } = walk(next), gone = lost(next);
  const ids = mode === 'insert' ? ['A', 'B', 'C', 'D', 'X'] : ['A', 'B', 'C', 'D'];
  const nodes: GraphNode[] = ids.map(id => ({
    id, x: ACROSS[id], y: id === 'X' ? 1 : mode === 'insert' ? 0.12 : 0.24, badge: id === 'A' ? '先頭' : id === 'D' ? '最後' : undefined, badgeAt: 'above',
    tone: order.includes(id) ? (id === 'X' ? 'ok' : undefined) : gone.includes(id) && mode === 'insert' ? 'bad' : 'dim',
  }));
  const changed = (id: string) => next[id] !== CHAIN[id];
  const edges: GraphEdge[] = ids.flatMap(from => {
    const to = next[from];
    return to === null ? [] : [{ from, to, directed: true, tone: changed(from) ? 'on' as const : undefined, bend: mode === 'remove' && from === 'B' && to === 'D' ? 34 : 0 }];
  });
  const done = mode === 'insert' ? ops.length === 2 : ops.length === 1;
  const status = mode === 'remove'
    ? (done ? 'C を飛ばしました。C からの矢印は残っていても、先頭からはもうたどり着けません。' : 'C を取り除きます。書き換える矢印は1本だけです。')
    : ops.length === 0 ? 'X を B と C の間に入れます。どちらの矢印から先につなぎますか。'
      : loop ? 'X の矢印が X 自身を指しました。たどると X から出られず、C と D も失われています。'
        : done ? '成功です。矢印を2本つなぐだけで、X が間に入りました。'
          : ops[0] === 'b-next' ? 'B は X を指しましたが、C の場所を知る矢印が無くなりました。C と D にはもう行けません。' : 'X が C を指しました。先頭からの道は、まだ元のままです。';
  const act = (op: LinkOp, label: string) => <button type="button" className={f.button} disabled={ops.includes(op)} onClick={() => setOps([...ops, op])}>{label}</button>;
  return <DemoCard title="矢印をつなぎ替える">
    <Segments label="すること" value={mode} onChange={value => { setMode(value); setOps([]); }} options={[{ value: 'insert', label: 'X を入れる' }, { value: 'remove', label: 'C を取り除く' }]} />
    <GraphView nodes={nodes} edges={edges} height={mode === 'insert' ? 190 : 126} label={`先頭からたどると ${order.join('、')}${loop ? ' のあと同じ所を回り続ける' : ''}`} />
    <div className={f.row}>
      {mode === 'insert' ? <>{act('x-next', 'X の次 ← B の次')}{act('b-next', 'B の次 ← X')}</> : act('skip', 'B の次 ← C の次')}
      <button type="button" className={f.button} disabled={ops.length === 0} onClick={() => setOps([])}>やり直す</button>
    </div>
    <Status tone={mode === 'insert' && gone.length > 0 ? 'warn' : done ? 'ok' : undefined}>{status}</Status>
    <Cells from={null} label="先頭から矢印をたどった順" cells={[...order.map((id): Cell => ({ text: id, tone: id === 'X' ? 'ok' : undefined })), ...(loop ? [{ text: 'X', tone: 'bad' as const }, { text: 'X', tone: 'bad' as const }, { text: '…', tone: 'bad' as const }] : [])]} />
    {mode === 'insert' && <Note>「B の次」と書いてあるのは、いま B の矢印が指している相手のことです。両方の順番を試してください。</Note>}
  </DemoCard>;
}

const RACE: { value: RaceOp; label: string }[] = [
  { value: 'front', label: '先頭に入れる' }, { value: 'middle', label: '真ん中に入れる' }, { value: 'end', label: '末尾に入れる' }, { value: 'read', label: '真ん中を読む' },
];
const MILLION = 1_000_000;
// What X's arrow is set to: the element now at that place, or none.
const songAt = (order: readonly string[], place: number) => order[place - 1] ?? '無';

function Race() {
  const [op, setOp] = useState<RaceOp>('front');
  const array = arrayRun(op), list = listRun(op);
  const player = usePlayer(Math.max(array.length, list.length), op);
  const a = array[Math.min(player.at, array.length - 1)], l = list[Math.min(player.at, list.length - 1)];
  const [aDone, lDone] = [player.at >= array.length - 1, player.at >= list.length - 1];
  const arrayCells: Cell[] = a.slots.map((x, i) => ({ text: x ?? '', tone: x === 'X' ? 'ok' : i + 1 === a.at ? (aDone ? 'ok' : 'now') : undefined }));
  const listCells: Cell[] = l.order.map((x, i) => ({
    text: i === l.order.length - 1 ? x : `${x}→`, tone: x === 'X' ? 'ok' : i + 1 === l.at ? (op === 'read' && lDone ? 'ok' : 'now') : undefined,
  }));
  if (l.held !== 'none') listCells.push({ text: l.held === 'linked' ? `X→${songAt(l.order, placeOf(op, l.order.length))}` : 'X', tone: l.held === 'linked' ? 'on' : 'dim' });
  const said = {
    start: '', move: `${a.at}番目へ1つずらす。`, write: '空いた所に X を書く。', read: `場所を計算して、すぐに ${a.at}番目を読む。`,
  }[a.act];
  const told = {
    start: '', look: `${l.at}番目を見る。`, 'x-next': placeOf(op, l.order.length) > l.order.length ? 'X を「次は無い」にする。' : 'X の矢印をつなぐ。', 'prev-next': l.at === 1 ? '先頭の印を X へ。' : '手前の矢印を X へ。',
  }[l.act];
  const status = player.first ? '「1手進む」で、配列と連結リストが同時に1手ずつ進みます。'
    : `配列：${aDone && player.at > array.length - 1 ? '終わっています。' : said} リスト：${lDone && player.at > list.length - 1 ? '終わっています。' : told}`;
  const count = (n: number) => `${n.toLocaleString('ja-JP')} 手`;
  return <DemoCard title="配列とリスト、どちらが早く終わる？">
    <Segments label="すること" value={op} onChange={setOp} options={RACE} />
    <Cells cells={arrayCells} label={`配列（${Math.min(player.at, array.length - 1)}手）`} />
    <Cells cells={listCells} from={null} label={`連結リスト（${Math.min(player.at, list.length - 1)}手）`} />
    <Status>{status}</Status>
    <PlayerButtons player={player} />
    <DemoMetrics items={[
      { label: '100万件なら 配列', value: count(arrayCost(op, MILLION)), accent: arrayCost(op, MILLION) < listCost(op, MILLION) - 1 },
      { label: '100万件なら リスト', value: count(listCost(op, MILLION)), accent: listCost(op, MILLION) < arrayCost(op, MILLION) - 1 },
    ]} />
    <Note>値を1つ動かす・書く・読む、要素を1つ見る、矢印を1本つなぐのを、それぞれ1手と数えています。</Note>
  </DemoCard>;
}
export const demos: LessonDemos = {
  'relink': Relink,
  'race': Race,
};
