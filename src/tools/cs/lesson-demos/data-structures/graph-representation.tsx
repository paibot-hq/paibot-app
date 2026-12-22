import { useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, DemoMetrics, DemoStepper, GraphView, MiniTable, Note, Segments, Status, type GraphNode, type Tone } from '../kit';
import { COUNT, LESSON_EDGES, bytesText, has, listOf, matrixOf, memory, peopleText, percentText, toggle, type Edge } from './graph-representation-math';

// data-structures/graph-representation's demos. draw (step 3): five vertices whose edges are put in and taken out by picking two of
// them, with the adjacency matrix and the lists following, undirected or directed. memory (step 6): the size of the two forms.

const PLACES: readonly (readonly [number, number])[] = [[0.5, 0], [0.05, 0.42], [0.95, 0.42], [0.8, 1], [0.2, 1]];
const VERTICES = Array.from({ length: COUNT }, (_, k) => k + 1);

function Draw() {
  const [edges, setEdges] = useState<readonly Edge[]>(LESSON_EDGES);
  const [directed, setDirected] = useState(false);
  const [first, setFirst] = useState<number | null>(null);
  const [changed, setChanged] = useState<{ from: number; to: number; added: boolean } | null>(null);
  const matrix = matrixOf(edges, directed), lists = listOf(edges, directed);
  const ones = matrix.flat().filter(Boolean).length;
  const pick = (v: number) => {
    if (first === null) { setFirst(v); setChanged(null); return; }
    setFirst(null);
    if (first === v) return;
    setChanged({ from: first, to: v, added: !has(edges, first, v, directed) });
    setEdges(toggle(edges, first, v, directed));
  };
  const turn = (value: boolean) => { setDirected(value); setFirst(null); setChanged(null); };
  const isChanged = (i: number, j: number) => changed !== null && ((i === changed.from && j === changed.to) || (!directed && i === changed.to && j === changed.from));
  const tone: Tone | undefined = changed ? (changed.added ? 'ok' : 'bad') : undefined;
  // An edge is drawn once; two edges between the same vertices, one each way, are bent apart.
  const drawn = directed ? edges : edges.filter(([a, b], k) => !edges.slice(0, k).some(([c, d]) => c === b && d === a));
  const nodes: GraphNode[] = VERTICES.map((v, k) => ({ id: `${v}`, x: PLACES[k][0], y: PLACES[k][1], tone: v === first ? 'on' : undefined }));
  const status = first !== null ? `${first}番を選びました。もう1つ選ぶと、${directed ? `${first}番から出る` : 'その2つを結ぶ'}線がつきます（もうあれば消えます）。`
    : changed === null ? `いま線は ${drawn.length}本、行列の 1 は ${ones}個、リストに書いた番号も ${ones}個です。`
      : `${changed.from} ${directed ? '→' : 'と'} ${changed.to} の線を${changed.added ? 'つけました' : '消しました'}。行列で変わったのは ${directed ? `${changed.from}行${changed.to}列の1か所` : `${changed.from}行${changed.to}列と${changed.to}行${changed.from}列の2か所`}です。`;
  return <DemoCard title="線を引くと、表とリストも変わる">
    <Segments label="線の種類" value={directed ? 'directed' : 'undirected'} onChange={value => turn(value === 'directed')} options={[{ value: 'undirected', label: '向きなし（友だち）' }, { value: 'directed', label: '向きあり（フォロー）' }]} />
    <GraphView label="5つの点と、それを結ぶ線" height={210} nodes={nodes} onPick={id => pick(Number(id))}
      edges={drawn.map(([a, b]) => ({ from: `${a}`, to: `${b}`, directed, bend: directed && has(edges, b, a, true) ? 12 : 0, tone: isChanged(a, b) ? 'ok' : 'now' }))} />
    <Cells from={null} label="点を2つ続けて選ぶと、線がつく（あれば消える）" onPick={at => pick(at + 1)} cells={VERTICES.map(v => ({ text: v, tone: v === first ? 'on' : undefined }))} />
    <Status>{status}</Status>
    <Note>行列：{directed ? '行の番号から列の番号へ' : '行と列の番号のあいだに'}線があれば 1</Note>
    <MiniTable label="隣接行列" head={['', ...VERTICES]} rows={matrix.map((row, i) => [<b key="head">{i + 1}</b>, ...row])}
      tone={(r, c) => c === 0 ? undefined : isChanged(r + 1, c) ? tone : matrix[r][c - 1] ? 'on' : 'dim'} />
    <Note>リスト：それぞれの点から{directed ? '線が出ていく先' : 'つながる相手'}</Note>
    <MiniTable label="隣接リスト" head={['点', directed ? '出ていく先' : 'つながる相手']} rows={lists.map((list, i) => [i + 1, list.length ? list.join('、') : '（無し）'])}
      tone={r => changed && (r + 1 === changed.from || (!directed && r + 1 === changed.to)) ? tone : undefined} />
  </DemoCard>;
}

function Memory() {
  const [power, setPower] = useState(2);
  const [degree, setDegree] = useState(5);
  const n = 10 ** power, m = memory(n, degree), ratio = m.matrix / m.list;
  const times = (x: number) => x >= 1e4 ? peopleText(Math.round(x / 1e4) * 1e4) : x >= 10 ? Math.round(x).toLocaleString('ja-JP') : x.toFixed(1);
  return <DemoCard title="人数を10倍ずつ増やしてみる">
    <DemoStepper label="人数" valueText={`${peopleText(n)} 人`} min={1} max={8} step={1} value={power} onChange={setPower} />
    <Segments label="1人あたりの友だち" value={degree} onChange={setDegree} options={[{ value: 5, label: '5人ずつ' }, { value: 200, label: '200人ずつ' }, { value: Infinity, label: '全員と友だち' }]} />
    <DemoMetrics items={[
      { label: '行列', value: bytesText(m.matrix), accent: ratio > 1 },
      { label: 'リスト', value: bytesText(m.list), accent: ratio < 1 },
      { label: '行列で 1 が入るマス', value: percentText(m.filled) },
    ]} />
    <Status>{ratio > 1 ? `リストのほうが小さく、行列はその約${times(ratio)}倍です。` : ratio < 1 ? `行列のほうが小さく、リストはその約${times(1 / ratio)}倍です。` : '同じ大きさです。'}</Status>
    <Note>行列は1マスを1バイト、リストは番号1つを4バイトとし、リストの始まりの位置にも1人4バイトを使います。{degree !== Infinity && m.each < degree && `${peopleText(n)}人しかいないので、友だちは${m.each}人ずつになります。`}</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'draw': Draw,
  'memory': Memory,
};
