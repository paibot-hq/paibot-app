import { useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, GraphView, MiniTable, Note, PlayerButtons, Segments, Status, treeGraph, usePlayer, type Tone } from '../kit';
import { LESSON_HEAP, SLOTS_HEAP, addTrace, broken, family, heapTree, parentOf, takeTrace, type HeapState } from './heaps-math';

// data-structures/heaps' demos. slots (step 3): an element of the array or the tree, and the numbers of its parent and children.
// queue (step 5): a live heap to add to and take from, one swap a step; going down past the larger child breaks it.

function Slots() {
  const [origin, setOrigin] = useState<0 | 1>(1);
  const [place, setPlace] = useState(2); // counted from 0, whatever the numbering shown
  const n = SLOTS_HEAP.length, i = place + origin, kin = family(i, n, origin);
  const tone = (k: number): Tone | undefined => k === i ? 'now' : k === kin.parent ? 'ok' : k === kin.left || k === kin.right ? 'on' : undefined;
  const { nodes, edges } = treeGraph(heapTree(SLOTS_HEAP));
  const at = (id: string) => Number(id) - 1 + origin;
  const value = (k: number | null) => k === null ? '無い' : SLOTS_HEAP[k - origin];
  const rows: [string, string, number | null][] = origin === 1
    ? [['親', `${i} ÷ 2 の商`, kin.parent], ['左の子', `${i} × 2`, kin.left], ['右の子', `${i} × 2 ＋ 1`, kin.right]]
    : [['親', i === 0 ? '（根なので無い）' : `(${i} － 1) ÷ 2 の商`, kin.parent], ['左の子', `${i} × 2 ＋ 1`, kin.left], ['右の子', `${i} × 2 ＋ 2`, kin.right]];
  if (origin === 1 && i === 1) rows[0][1] = '（根なので無い）';
  return <DemoCard title="番号だけで親子をたどる">
    <Cells cells={SLOTS_HEAP.map((x, k) => ({ text: x, tone: tone(k + origin) }))} from={origin} label="配列（1つタップしてください）" onPick={setPlace} />
    <GraphView label="同じ中身を木として描いたもの" height={230} radius={16} onPick={id => setPlace(Number(id) - 1)}
      nodes={nodes.map(node => ({ ...node, tone: tone(at(node.id)), badge: `${at(node.id)}` }))}
      edges={edges.map(edge => ({ ...edge, tone: at(edge.from) === i || at(edge.to) === i ? 'on' : undefined }))} />
    <Status>{`${i}番の ${value(i)} を選んでいます。`}{kin.left === null ? '子はいません。' : `子は ${value(kin.left)}${kin.right === null ? ' だけ' : ` と ${value(kin.right)} `}です。`}</Status>
    <MiniTable label="親と子の番号" head={['', '番号の計算', '番号', '値']} rows={rows.map(([name, how, k]) => [name, how, k ?? '－', value(k)])}
      tone={r => rows[r][2] === null ? 'dim' : undefined} />
    <Segments label="番号のつけ方" value={origin} onChange={setOrigin} options={[{ value: 1, label: '1から数える' }, { value: 0, label: '0から数える' }]} />
  </DemoCard>;
}

type Move = { add: number } | 'take' | null;
const MOST = 12;

function Queue() {
  const [run, setRun] = useState<{ start: readonly number[]; move: Move; count: number }>({ start: LESSON_HEAP, move: null, count: 0 });
  const [pick, setPick] = useState<'smaller' | 'larger'>('smaller');
  const { start, move } = run;
  const states: HeapState[] = move === null ? [{ heap: [...start], at: null, other: null, swaps: 0, taken: null, what: 'start' }]
    : move === 'take' ? takeTrace(start, pick) : addTrace(start, move.add);
  const player = usePlayer(states.length, `${run.count} ${move === 'take' ? pick : ''}`);
  const s = states[player.at], after = states[states.length - 1].heap;
  const bad = player.last ? broken(s.heap) : [], spoiled = broken(after).length > 0;
  const begin = (next: Move) => setRun({ start: after, move: next, count: run.count + 1 });
  const tone = (i: number): Tone | undefined => bad.includes(i) || bad.some(k => parentOf(k) === i) ? 'bad' : i === s.at ? 'now' : i === s.other ? 'on' : undefined;
  const { nodes, edges } = treeGraph(heapTree(s.heap));
  const value = (i: number | null) => i === null ? '' : s.heap[i - 1];
  const down = move === 'take';
  const status = move === null ? '数を追加するか、取り出してみてください。いちばん小さい数が、いつも根（いちばん上）にいます。'
    : s.what === 'start' ? (down ? `根の ${start[0]} を取り出します。「1手進む」で見ていきます。` : `${(move as { add: number }).add} を追加します。「1手進む」で見ていきます。`)
      : s.what === 'placed' ? `まず、いちばん後ろに ${value(s.at)} を置きます。`
        : s.what === 'moved-last' ? (s.heap.length ? `${s.taken} が出ていき、最後にいた ${value(1)} を根へ移します。` : `${s.taken} が出ていき、空になりました。`)
          : s.what === 'swapped' ? `${value(s.at)} は${down ? '子の' : '親の'} ${value(s.other)} より${down ? '大きい' : '小さい'}ので、入れ替えます（${s.swaps}回目）。`
            : bad.length ? `終わりましたが、${value(parentOf(bad[0]))} の下に ${value(bad[0])} がいます。約束が破れました。`
              : s.what === 'stopped' ? `${down ? '子' : '親'}の ${value(s.other)} と比べて、もう入れ替えは要りません。入れ替え${s.swaps}回で完了です。`
                : s.heap.length ? `${value(s.at)} は${down ? '子のいない所まで下りました' : '根まで上がりました'}。入れ替え${s.swaps}回で完了です。` : '空になりました。';
  return <DemoCard title="追加と取り出しを1手ずつ">
    <Segments label="操作" value={null} onChange={(key: string) => key === 'reset' ? setRun({ start: LESSON_HEAP, move: null, count: run.count + 1 }) : begin(key === 'take' ? 'take' : { add: Number(key) })}
      options={spoiled ? [{ value: 'reset', label: '元のヒープに戻す' }]
        : [...(after.length < MOST ? [1, 4, 10].map(x => ({ value: `${x}`, label: `${x} を追加` })) : []), ...(after.length ? [{ value: 'take', label: '取り出す' }] : [])]} />
    <GraphView label="ヒープの木" height={230} radius={16}
      nodes={nodes.map(node => ({ ...node, tone: tone(Number(node.id)) }))}
      edges={edges.map(edge => ({ ...edge, tone: bad.includes(Number(edge.to)) ? 'bad' : [s.at, s.other].includes(Number(edge.from)) && [s.at, s.other].includes(Number(edge.to)) ? 'on' : undefined }))} />
    <Cells cells={s.heap.map((x, k) => ({ text: x, tone: tone(k + 1) }))} label="配列での中身" />
    <Status tone={bad.length ? 'warn' : player.last && move ? 'ok' : undefined}>{status}</Status>
    <PlayerButtons player={player} />
    {down && <>
      <Segments label="下りるときに入れ替える相手" value={pick} onChange={setPick} options={[{ value: 'smaller', label: '小さいほうの子' }, { value: 'larger', label: '大きいほうの子' }]} />
      <Note>同じ取り出しを、わざと「大きいほうの子」と比べてやり直せます。</Note>
    </>}
  </DemoCard>;
}

export const demos: LessonDemos = {
  'slots': Slots,
  'queue': Queue,
};
