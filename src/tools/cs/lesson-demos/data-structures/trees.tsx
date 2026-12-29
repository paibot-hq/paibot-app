import { useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, DemoMetrics, GraphView, Note, PlayerButtons, Segments, Status, treeGraph, usePlayer } from '../kit';
import { ASCENDING, FORMULA, LETTERS, MIXED, RECORDS, TARGETS, build, height, recorded, searchPath, tour, type Compared, type Order } from './trees-math';

// data-structures/trees' demos. walk (step 3): one walk around a tree passes each node three times, and which of them is written down
// makes the three orders; the order can be switched without leaving the place. bst (step 4, again in step 6): a binary search tree
// built from the same numbers in two orders, and what a search in it compares.

const ORDERS: { value: Order; label: string }[] = [{ value: 'pre', label: '先行順' }, { value: 'in', label: '中間順' }, { value: 'post', label: '後行順' }];
const TREES = { letters: LETTERS, formula: FORMULA };
const COUNT = ['', '1回目', '2回目', '3回目'];

function Walk() {
  const [which, setWhich] = useState<'letters' | 'formula'>('letters');
  const [order, setOrder] = useState<Order>('pre');
  const passes = tour(TREES[which]);
  const player = usePlayer(passes.length + 1, which);
  const pass = player.first ? null : passes[player.at - 1];
  const out = recorded(passes, player.at, order), graph = treeGraph(TREES[which]);
  const nodes = graph.nodes.map(node => {
    const rank = out.findIndex(p => p.key === node.id);
    return { ...node, badge: rank >= 0 ? `${rank + 1}` : undefined, tone: node.id === pass?.key ? 'now' as const : rank >= 0 ? 'ok' as const : undefined };
  });
  const why = pass && (pass.visit === 1 ? '初めて来ました' : pass.visit === 2 ? (pass.child ? '左側を回って戻りました' : '左には何も無いので、そのまま2回目です') : pass.child ? '右側も回って戻りました' : '右にも何も無いので、そのまま3回目です');
  const status = !pass ? '根から出発して、左側、右側の順に木のまわりを1周します。'
    : `${pass.label} の${COUNT[pass.visit]}。${why}。${pass.visit === RECORDS[order] ? 'ここで書き出します。' : pass.visit > RECORDS[order] ? 'もう書き出しました。' : 'まだ書き出しません。'}`;
  return <DemoCard title="同じ道を歩いて、3通りに書き出す">
    <Segments label="書き出すとき" value={order} onChange={setOrder} options={ORDERS} />
    <GraphView nodes={nodes} edges={graph.edges} height={200} label={`二分木。書き出した順：${out.map(p => p.label).join('、') || 'まだ無い'}`} />
    <Cells from={null} label={`${ORDERS.find(o => o.value === order)!.label}（${COUNT[RECORDS[order]]}に通るとき書き出す）`} cells={out.map(p => ({ text: p.label, tone: p === pass ? 'now' as const : undefined }))} empty="まだ無い" />
    <Status tone={player.last ? 'ok' : undefined}>{status}</Status>
    <PlayerButtons player={player} />
    <Segments label="木" value={which} onChange={setWhich} options={[{ value: 'letters', label: '文字の木' }, { value: 'formula', label: '(8－2)×3 の木' }]} />
    <Note>{which === 'formula' ? '式の木を後行順で書き出すと、記号が後ろに来る逆ポーランド記法になります。' : '途中で順を切り替えても、歩く場所は変わりません。変わるのは、書き出すタイミングだけです。'}</Note>
  </DemoCard>;
}

const step = (c: Compared, x: number) => c.go === 'found' ? `${c.key} と一致` : `${c.key} より${x < c.key ? '小さいので左' : '大きいので右'}`;

function Bst() {
  const [order, setOrder] = useState<'mixed' | 'ascending'>('mixed');
  const [mode, setMode] = useState<'build' | 'search'>('build');
  const [target, setTarget] = useState(TARGETS[0]);
  const keys = order === 'mixed' ? MIXED : ASCENDING, whole = build(keys), path = searchPath(whole, target);
  const player = usePlayer(mode === 'build' ? keys.length : path.length + 1, `${order} ${mode} ${target}`);
  const inside = mode === 'build' ? keys.slice(0, player.at + 1) : keys;
  const graph = treeGraph(whole), added = mode === 'build' ? keys[player.at] : null;
  // The way down: of the number just put in (its parents), or of the search so far.
  const way = mode === 'search' ? path.slice(0, player.at) : added === null ? [] : searchPath(build(keys.slice(0, player.at)), added);
  const last = way[way.length - 1], done = mode === 'search' && player.last;
  const nodes = graph.nodes.filter(node => inside.includes(Number(node.id))).map(node => {
    const key = Number(node.id), on = way.some(c => c.key === key);
    return { ...node, tone: key === added || (done && last?.go === 'found' && key === target) ? 'ok' as const : mode === 'search' && key === last?.key ? 'now' as const : on ? 'on' as const : undefined };
  });
  const lit = new Set([...way.map(c => c.key), ...(added === null ? [] : [added])].map(String));
  const edges = graph.edges.filter(e => nodes.some(n => n.id === e.to)).map(e => ({ ...e, tone: lit.has(e.from) && lit.has(e.to) ? 'on' as const : undefined }));
  const status = added !== null
    ? way.length === 0 ? `${keys.join('、')} の順に入れます。最初の ${added} が根になりました。` : `${added} は、${way.map(c => step(c, added)).join('、')}。空いた所に入ります。`
    : player.first ? `根から ${target} を探します。` : `${step(last, target)}。${done ? (last.go === 'found' ? `${way.length}回比べて見つかりました。` : `その先は空なので、${target} は無いと分かりました。`) : ''}`;
  return <DemoCard title="小さければ左、大きければ右">
    <Segments label="すること" value={mode} onChange={setMode} options={[{ value: 'build', label: '木を作る' }, { value: 'search', label: '数を探す' }]} />
    {mode === 'search' && <Segments label="探す数" value={target} onChange={setTarget} options={TARGETS.map(value => ({ value, label: value === 65 ? '65（無い数）' : `${value}` }))} />}
    <GraphView nodes={nodes} edges={edges} height={order === 'mixed' ? 180 : 330} radius={16} label={`二分探索木。入っている数：${inside.join('、') || '無し'}`} />
    <Status tone={done ? 'ok' : undefined}>{status}</Status>
    <PlayerButtons player={player} />
    <Segments label="入れる順" value={order} onChange={setOrder} options={[{ value: 'mixed', label: 'ばらばらの順' }, { value: 'ascending', label: '小さい順' }]} />
    <DemoMetrics items={[
      { label: 'でき上がる木の段の数', value: `${height(whole) + 1} 段` },
      { label: `${target} を探すとき比べる回数`, value: `${path.length} 回`, accent: true },
    ]} />
  </DemoCard>;
}

export const demos: LessonDemos = {
  'walk': Walk,
  'bst': Bst,
};
