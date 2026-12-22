import { useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, DemoMetrics, GraphView, MiniTable, Note, PlayerButtons, Segments, Status, f, fmt, treeGraph, usePlayer, type BinaryNode } from '../kit';
import { CHECKS, GROUPS, averageLength, codesOf, encode, flip, joining, lettersOf, onesIn, pointed, type Mix, type Pile } from './coding-math';

// theory/coding's demos. huffman (step 2): the two lightest piles joined until one is left, then the codes read off the tree. hamming
// (step 5): seven bits to break by hand, the three groups that notice, and the place they point at.

const node = (pile: Pile): BinaryNode => ({ key: pile.key, label: pile.left ? `${pile.weight}` : pile.key, left: pile.left && node(pile.left), right: pile.right && node(pile.right) });
const keysOf = (pile: Pile): string[] => [pile.key, ...(pile.left ? keysOf(pile.left) : []), ...(pile.right ? keysOf(pile.right) : [])];
const called = (pile: Pile) => pile.left ? `${pile.weight} の山` : `${pile.key}（${pile.weight}）`;

function Huffman() {
  const [mix, setMix] = useState<Mix>('some');
  const letters = lettersOf(mix), states = joining(letters), player = usePlayer(states.length, mix), { piles, made } = states[player.at];
  const root = states[states.length - 1].piles[0], codes = codesOf(root), graph = treeGraph(node(root)), shown = new Set(piles.flatMap(keysOf));
  const lit = new Set(made ? [made.key, made.left!.key, made.right!.key] : []);
  const nodes = graph.nodes.filter(n => shown.has(n.id)).map(n => {
    const letter = letters.find(l => l.name === n.id);
    // A little room under the lowest leaves for their numbers.
    return { ...n, y: n.y * 0.93, badge: letter && `${letter.weight}`, badgeAt: 'below' as const, tone: n.id === made?.key ? 'on' as const : lit.has(n.id) ? 'now' as const : letter ? undefined : 'dim' as const };
  });
  const edges = graph.edges.filter(e => shown.has(e.from)).map(e => {
    const to = graph.nodes.find(n => n.id === e.to)!, from = graph.nodes.find(n => n.id === e.from)!;
    return { ...e, label: player.last ? (to.x < from.x ? '0' : '1') : undefined, tone: e.from === made?.key ? 'on' as const : undefined };
  });
  const average = averageLength(letters, codes);
  const status = !made ? '数字は、100文字の中に出てくる個数です。いちばん少ない2つを探してください。'
    : `${player.last ? '残った' : 'いちばん少ない'} ${called(made.left!)}と ${called(made.right!)}をくっつけて、${made.weight} の山にしました。${player.last ? '完成です。根から左が 0、右が 1 です。' : ''}`;
  return <DemoCard title="少ない2つを、くり返しくっつける">
    <Segments label="割合" value={mix} onChange={setMix} options={[{ value: 'some', label: '偏りあり' }, { value: 'much', label: 'かなり偏る' }, { value: 'none', label: 'どれも同じ' }]} />
    <GraphView nodes={nodes} edges={edges} height={mix === 'none' ? 235 : 285} radius={15} label={`作りかけの木。残っている山は ${piles.map(called).join('、')}`} />
    <Status tone={player.last ? 'ok' : undefined}>{status}</Status>
    <PlayerButtons player={player} />
    {player.last
      ? <MiniTable label="符号の表" head={['文字', '個数', '符号', '長さ']} rows={letters.map(l => [l.name, l.weight, codes[l.name], codes[l.name].length])} />
      : <Cells from={null} label="残っている山" cells={piles.map(p => ({ text: p.left ? p.weight : `${p.key} ${p.weight}`, tone: p === made ? 'on' as const : undefined }))} />}
    <DemoMetrics items={[{ label: '同じ長さにそろえる', value: '3 ビット' }, { label: 'ハフマン符号の平均', value: player.last ? `${fmt(average)} ビット` : '？', accent: true }]} />
  </DemoCard>;
}

// The three groups over the seven places, narrower than a MiniTable: which bits each group holds, red where their 1s are odd.
function GroupTable({ word }: { word: readonly number[] }) {
  const cell = (tone?: 'ok' | 'bad') => ({ textAlign: 'center', padding: '.35rem 0', border: '1px solid var(--line)', fontWeight: tone ? 700 : 400, background: tone && `color-mix(in srgb, var(--${tone === 'ok' ? 'success' : 'error'}) 17%, transparent)` }) as const;
  return <table aria-label="3つの組に入る席の値と、1 の個数" style={{ width: '100%', tableLayout: 'fixed', borderCollapse: 'collapse', fontSize: '.88rem', fontVariantNumeric: 'tabular-nums' }}>
    <colgroup><col style={{ width: '17%' }} />{word.map((_, i) => <col key={i} />)}<col style={{ width: '17%' }} /></colgroup>
    <thead><tr>{['席', ...word.map((_, i) => i + 1), '1 は'].map((text, i) => <th key={i} scope="col" style={{ ...cell(), color: 'var(--muted)', fontWeight: 600 }}>{text}</th>)}</tr></thead>
    <tbody>{CHECKS.map(check => {
      const odd = onesIn(word, check) % 2 === 1;
      return <tr key={check}><th scope="row" style={{ ...cell(), fontWeight: 600 }}>{check}の組</th>
        {word.map((bit, i) => { const inside = GROUPS[check].includes(i + 1); return <td key={i} style={cell(inside && odd ? 'bad' : undefined)}>{inside ? bit : ''}</td>; })}
        <td style={cell(odd ? 'bad' : 'ok')}>{odd ? '奇数' : '偶数'}</td></tr>;
    })}</tbody>
  </table>;
}

const DATA = ['1011', '0100', '1110'];
function Hamming() {
  const [data, setData] = useState(DATA[0]);
  const [broken, setBroken] = useState<readonly number[]>([]);
  const sent = encode([...data].map(Number)), word = broken.reduce(flip, sent), at = pointed(word), odd = CHECKS.filter(check => onesIn(word, check) % 2 === 1);
  const press = (place: number) => setBroken(broken.includes(place) ? broken.filter(b => b !== place) : [...broken, place].sort((a, b) => a - b));
  const sum = odd.length > 1 ? `${odd.join(' + ')} = ${at}` : `${at}`;
  const status = broken.length === 0 ? '壊れていません。3つの組は、どれも 1 が偶数個です。'
    : broken.length === 1 ? `奇数の組の番号から、${sum} 番が壊れたと分かります。ひっくり返せば元どおりです。`
      : at === 0 ? `${broken.join('、')}番が壊れているのに、3つの組とも偶数です。誤りに気づけません。`
        : broken.length === 2 ? `壊したのは ${broken.join('、')}番なのに、組は ${sum} 番を指します。直すつもりが、3か所目を壊してしまいます。`
          : `${broken.length}か所も壊すと、組が指す ${sum} 番は${broken.includes(at) ? '壊れた席の1つにすぎず、直しても元に戻りません' : '壊れていない席で、当てになりません'}。`;
  return <DemoCard title="1つ壊して、どこかを当てさせる">
    <Segments label="データ（3・5・6・7番に入る）" value={data} onChange={value => { setData(value); setBroken([]); }} options={DATA.map(value => ({ value, label: `データ ${value}` }))} />
    <Cells label="届いた7つの席（押すとひっくり返る）" cells={word.map((bit, i) => ({ text: bit, tone: broken.includes(i + 1) ? 'bad' as const : undefined, mark: [1, 2, 4].includes(i + 1) ? '検査' : '' }))} onPick={i => press(i + 1)} />
    <GroupTable word={word} />
    <Status tone={broken.length === 0 || broken.length === 1 ? 'ok' : 'warn'}>{status}</Status>
    <div className={f.row}>
      <button type="button" className={f.button} disabled={at === 0} onClick={() => press(at)}>{at === 0 ? '直す席は無い' : `${at}番をひっくり返して直す`}</button>
      <button type="button" className={f.button} disabled={broken.length === 0} onClick={() => setBroken([])}>元に戻す</button>
    </div>
    <Note>赤い席が、壊した場所です。受け取る側にこの色は見えません。手がかりは、組ごとの偶数・奇数だけです。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'huffman': Huffman,
  'hamming': Hamming,
};
