import { Fragment, useState, type CSSProperties } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, GraphView, Note, Segments, Status, f, type GraphEdge } from '../kit';
import { EMPTY, FIGURES, NAMES, START, columnSums, connected, degree, draw, flip, isTree, nextNodes, oddNodes, rowSums, symmetric, undo } from './graphs-math';

// discrete/graphs's demos. one-stroke (step 3): draw a figure node by node, then see its degrees. matrix (step 5): an adjacency matrix and
// its graph, changed together.

// The edges are what these figures are about: drawn in the darker grey, not in the faint one of borders.
const PLAIN_EDGES = { '--line': 'var(--muted)' } as CSSProperties;

function OneStroke() {
  const [id, setId] = useState('house');
  const [stroke, setStroke] = useState(EMPTY);
  const [counted, setCounted] = useState(false);
  const figure = FIGURES.find(x => x.id === id)!, next = nextNodes(figure, stroke), odd = oddNodes(figure);
  const at = stroke.path.at(-1), total = figure.edges.length, used = stroke.used.length, done = used === total, stuck = !done && !next.length;
  const go = (to: string) => setStroke(draw(figure, stroke, to));
  const status = !at ? '始める頂点を選んでください。'
    : done ? `できました！ ${stroke.path[0]} から始めて、${at === stroke.path[0] ? '同じ頂点に戻りました' : `${at} で終わりました`}。`
      : stuck ? `${at} から先へ進めません。${total - used}本が残りました。`
        : `いま ${at}。${total}本のうち ${used}本を通りました。`;
  const rule = odd.length === 0 ? '奇数の頂点は0個。どこから始めても描けて、出発点に戻ります。'
    : odd.length === 2 ? `奇数の頂点は ${odd.join(' と ')} の2個。その一方から始めれば、もう一方で終わります。`
      : `奇数の頂点は ${odd.join('、')} の${odd.length}個。出発点と終点で引き受けられるのは2個までなので、描ききれません。`;
  return <DemoCard title="ペンを離さず、どの線も1回だけ">
    <Segments label="図形" value={id} onChange={value => { setId(value); setStroke(EMPTY); }} options={FIGURES.map(x => ({ value: x.id, label: x.label }))} />
    <div style={PLAIN_EDGES}><GraphView label={`${figure.label}の図形。${total}本の辺のうち${used}本を通った`} height={250} radius={22} onPick={go}
      nodes={figure.nodes.map(n => ({ ...n, label: counted ? `${n.id}:${degree(figure, n.id)}` : n.id, tone: n.id === at ? 'on' : at && next.includes(n.id) ? 'now' : undefined }))}
      edges={figure.edges.map((edge, k) => ({ from: edge.a, to: edge.b, bend: edge.bend, tone: stroke.used.includes(k) ? 'on' : undefined }))} /></div>
    <Status tone={done ? 'ok' : stuck ? 'warn' : undefined}>{status}</Status>
    {next.length > 0 && <Segments label={at ? '次に進む頂点' : '始める頂点'} value={null} onChange={go} options={next.map(value => ({ value, label: value }))} />}
    <div className={f.row}>
      <button type="button" className={f.button} disabled={!at} onClick={() => setStroke(undo(stroke))}>1本戻る</button>
      <button type="button" className={f.button} disabled={!at} onClick={() => setStroke(EMPTY)}>やりなおす</button>
      <button type="button" className={f.button} aria-pressed={counted} onClick={() => setCounted(!counted)}>次数を見る</button>
    </div>
    <Note>{counted ? `A:${degree(figure, 'A')} は、A の次数が ${degree(figure, 'A')} という印です。${rule}` : '図の頂点か、下のボタンを順に押すと線を引けます。文字の無い交差点では曲がれません。'}</Note>
  </DemoCard>;
}

const NODE_AT = [[0, 0], [1, 0], [1, 1], [0, 1]] as const;

function MatrixDemo() {
  const [directed, setDirected] = useState(false);
  const [matrix, setMatrix] = useState(START);
  const [last, setLast] = useState<readonly [number, number] | null>(null);
  const rows = rowSums(matrix), columns = columnSums(matrix), ones = rows.reduce((a, b) => a + b, 0);
  const edges: GraphEdge[] = matrix.flatMap((row, i) => row.flatMap((x, j): GraphEdge[] => !x || (!directed && j < i) ? []
    : [{ from: NAMES[i], to: NAMES[j], directed, bend: directed && matrix[j][i] ? 12 : 0, tone: last && ((i === last[0] && j === last[1]) || (!directed && i === last[1] && j === last[0])) ? 'on' : undefined }]));
  const changed = last && (directed
    ? `${NAMES[last[0]]}行${NAMES[last[1]]}列だけが ${matrix[last[0]][last[1]]} になりました。`
    : `${NAMES[last[0]]}行${NAMES[last[1]]}列と${NAMES[last[1]]}行${NAMES[last[0]]}列が、そろって ${matrix[last[0]][last[1]]} になりました。`);
  const status = `${changed ?? ''}${directed ? `1は ${ones}個、矢印も ${ones}本です。` : `1は ${ones}個で、辺 ${ones / 2}本の2倍です。`}`;
  const shape = directed ? '横の合計は出ていく矢印（出次数）、縦の合計は入ってくる矢印（入次数）の数です。'
    : isTree(matrix) ? 'つながっていて輪が無いので、いまのグラフは木です。どれか1本を消すと2つに分かれます。'
      : connected(matrix) ? '横の合計が次数です。つながっていますが、輪があるので木ではありません。輪の辺を消していくと木になります。'
        : '横の合計が次数です。いまは、つながっていない頂点があります。';
  const total = { textAlign: 'center', fontWeight: 700 } as const;
  return <DemoCard title="表のマスを押すと、線が付いたり消えたり">
    <Segments label="辺の向き" value={directed ? 'yes' : 'no'} onChange={value => { setDirected(value === 'yes'); setLast(null); if (value === 'no') setMatrix(symmetric(matrix)); }} options={[{ value: 'no', label: '向きなし' }, { value: 'yes', label: '向きあり' }]} />
    <div style={PLAIN_EDGES}><GraphView label={`グラフ。${edges.map(edge => edge.from + edge.to).join('、') || '辺は無い'}`} height={190} radius={20} edges={edges} nodes={NAMES.map((id, k) => ({ id, x: 0.15 + NODE_AT[k][0] * 0.7, y: NODE_AT[k][1] }))} /></div>
    <div role="group" aria-label="隣接行列" style={{ display: 'grid', gridTemplateColumns: '1.4rem repeat(4, 44px) 2.4rem', gap: 4, alignItems: 'center' }}>
      <span aria-hidden="true" />
      {NAMES.map(to => <span key={to} aria-hidden="true" className={f.readout} style={{ textAlign: 'center' }}>{to}</span>)}
      <span className={f.readout} style={{ textAlign: 'center' }}>合計</span>
      {NAMES.map((from, i) => <Fragment key={from}>
        <span aria-hidden="true" className={f.readout}>{from}</span>
        {NAMES.map((to, j) => <button key={to} type="button" className={f.button} style={{ padding: 0 }} disabled={i === j} aria-pressed={matrix[i][j] === 1} aria-label={`${from}行${to}列、いま ${matrix[i][j]}`}
          onClick={() => { setMatrix(flip(matrix, i, j, directed)); setLast([i, j]); }}>{matrix[i][j]}</button>)}
        <span style={total}>{rows[i]}</span>
      </Fragment>)}
      {directed && <>
        <span aria-hidden="true" />
        {columns.map((sum, j) => <span key={j} style={total}>{sum}</span>)}
        <span className={f.readout} style={{ textAlign: 'center' }}>縦</span>
      </>}
    </div>
    <Status>{status}</Status>
    <Note>{shape}</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'one-stroke': OneStroke,
  'matrix': MatrixDemo,
};
