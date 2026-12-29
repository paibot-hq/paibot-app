import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoMetrics, DemoStepper, Note, Segments, Status, f, useElementWidth } from '../kit';
import { STEPS_A_SECOND, countOf, inJapanese, mostItems, squares, type Growth, type Work } from './complexity-math';

// algorithms/complexity's demos. pairs (step 2): a square for each unit of work, for three ways of going through
// n people, with what twice as many people add in another colour.
// budget (step 4): how many items each growth can take, on a faster computer or with a longer wait.

const WORKS: { value: Work; label: string }[] = [
  { value: 'pairs', label: '総当たり' },
  { value: 'each', label: '1人ずつ見る' },
  { value: 'halving', label: '半分ずつ減らす' },
];

function Pairs() {
  const [work, setWork] = useState<Work>('pairs');
  const [n, setN] = useState(5);
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const left = 24, w = Math.max(260, Math.min(width, 380)), size = Math.min(40, (w - left - 4) / (2 * n));
  const now = countOf(work, n), twice = countOf(work, 2 * n);
  const times = Number((twice / now).toFixed(1));
  // The job over 2n people, in which the job over n is the part painted first: the n-th people's square, or all rows but the first.
  const cells = squares(work, 2 * n), rows = Math.max(...cells.map(cell => cell.row)), h = left + (rows + (work === 'pairs' ? 1 : 0)) * size + 4;
  const extra = (row: number, col: number) => work === 'halving' ? row === 1 : col > n;
  const named = (k: number) => size >= 18 || k === 1 || k % 5 === 0;   // small squares: only some have room for their number
  return <DemoCard title="1回の作業を1マスで塗る">
    <Segments label="作業の種類" value={work} onChange={setWork} options={WORKS} />
    <DemoStepper label="人数 n" valueText={`${n} 人`} min={2} max={10} step={1} value={n} onChange={setN} />
    <div ref={ref} className={f.svgWrap}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${n}人のとき${now}マス、2倍の${2 * n}人にすると${twice}マス`}>
        {Array.from({ length: 2 * n }, (_, k) => <g key={k}>
          {named(k + 1) && <text x={left + (k + 0.5) * size} y={left - 8} textAnchor="middle" className={f.tMuted}>{k + 1}</text>}
          {work === 'pairs' && named(k + 1) && <text x={left - 6} y={left + (k + 0.5) * size + 4} textAnchor="end" className={f.tMuted}>{k + 1}</text>}
        </g>)}
        {work === 'pairs' && <rect x={left} y={left} width={2 * n * size} height={2 * n * size} className={f.sLine} strokeWidth={1.5} />}
        {cells.map(cell => <rect key={`${cell.row}-${cell.col}`} x={left + (cell.col - 1) * size + 1} y={left + (cell.row - 1) * size + 1}
          width={size - 2} height={size - 2} rx={3} className={!cell.did ? f.fSoft : extra(cell.row, cell.col) ? f.fOk : f.fAccent} style={cell.did && extra(cell.row, cell.col) ? { fillOpacity: 0.6 } : undefined} />)}
      </svg>
    </div>
    <DemoMetrics items={[
      { label: `${n}人（青）`, value: `${now} 回` },
      { label: `${2 * n}人（青と緑）`, value: `${twice} 回` },
      { label: '増え方', value: work === 'halving' ? `＋${twice - now} 回` : `${times} 倍`, accent: true },
    ]} />
    <Status>{work === 'pairs' ? `縦の人と横の人を見比べるたびに1マス。人数を2倍にすると、回数は ${times} 倍になります。`
      : work === 'each' ? '1人につき1マス。人数を2倍にすると、回数もちょうど2倍です。'
        : '濃いマスが1回の作業、薄いマスは残っている人。人数を2倍にしても、最初の1回が増えるだけです。'}</Status>
    {work === 'pairs' && <Note>人数が多くなるほど、倍率は4に近づきます。1,000人を2,000人にすると約4.002倍です。</Note>}
  </DemoCard>;
}

const GROWTHS: { id: Growth; name: string; hint: string }[] = [
  { id: 'n', name: 'n 回', hint: '1件ずつ見る' },
  { id: 'nlogn', name: 'n log n 回', hint: '速い並べ替え' },
  { id: 'n2', name: 'n² 回', hint: '総当たりなど' },
  { id: '2n', name: '2ⁿ 回', hint: '選び方をすべて試す' },
];
const SPEEDS = [{ value: 1, label: 'もとの速さ' }, { value: 10, label: '10倍' }, { value: 100, label: '100倍' }, { value: 10_000, label: '1万倍' }];
const WAITS = [{ value: 1, label: '1秒' }, { value: 60, label: '1分' }, { value: 86_400, label: '1日' }];

function Budget() {
  const [speed, setSpeed] = useState(1);
  const [wait, setWait] = useState(1);
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(260, Math.min(width, 560)), rowH = 58, full = 16;
  const x = (n: number) => Math.max(3, Math.log10(n) / full * (w - 2));
  const more = speed * wait;
  const rows = GROWTHS.map(growth => ({ ...growth, before: mostItems(growth.id, STEPS_A_SECOND), after: mostItems(growth.id, STEPS_A_SECOND * more) }));
  const [square, power] = [rows[2], rows[3]];
  return <DemoCard title="速いパソコンで、何件まで扱える？">
    <Segments label="パソコンの速さ" value={speed} onChange={setSpeed} options={SPEEDS} />
    <Segments label="待てる時間" value={wait} onChange={setWait} options={WAITS} />
    <div ref={ref} className={f.svgWrap}>
      <svg width={w} height={rows.length * rowH} viewBox={`0 0 ${w} ${rows.length * rowH}`} role="img"
        aria-label={rows.map(row => `${row.name}の処理は${inJapanese(row.after)}件まで`).join('、')}>
        {rows.map((row, r) => <g key={row.id} transform={`translate(0 ${r * rowH})`}>
          <text x={0} y={16} className={f.tText} style={{ fontWeight: 700 }}>{row.name}<tspan className={f.tMuted} style={{ fontWeight: 400 }}>　{row.hint}</tspan></text>
          <text x={w} y={16} textAnchor="end" className={f.tAccent}>{inJapanese(row.after)} 件</text>
          <rect x={0} y={24} width={x(row.after)} height={18} rx={4} className={f.fOk} style={{ fillOpacity: 0.6 }} />
          <rect x={0} y={24} width={x(row.before)} height={18} rx={4} className={f.fAccent} />
        </g>)}
      </svg>
    </div>
    <Status>{more === 1 ? '1秒に1,000万回できるパソコンで、1秒以内に終わる最大の件数です。'
      : `できる回数は ${inJapanese(more)}倍。扱える件数は、n² 回の処理で約${inJapanese(Math.round(square.after / square.before))}倍、2ⁿ 回の処理では ${power.after - power.before} 件増えただけです。`}</Status>
    <Note>緑は、もとより増えた分です。棒の長さは件数の桁の多さを表すので、少し伸びただけでも件数は大きく増えています。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'pairs': Pairs,
  'budget': Budget,
};
