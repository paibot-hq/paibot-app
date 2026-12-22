import { useMemo, useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, Note, PlayerButtons, ProgramView, Segments, Status, f, useElementWidth, usePlayer } from '../kit';
import { ACTS, FILTERS, MAPS, REDUCES, START, act, pipeline, type Act, type First, type Lists } from './functional-math';

// programming/functional's demos. pipeline (step 2): a filter and a map in either order, then a reduce taking one value a step.
// sharing (step 5): two names on one list, changed in place or replaced by a new list.

const ops = (list: readonly { label: string }[]) => list.map(({ label }, value) => ({ value, label }));

function Pipeline() {
  const [filter, setFilter] = useState(0);
  const [map, setMap] = useState(1);
  const [reduce, setReduce] = useState(0);
  const [first, setFirst] = useState<First>('filter');
  const { code, states, result } = useMemo(() => pipeline({ filter, map, reduce, first }), [filter, map, reduce, first]);
  const other = useMemo(() => pipeline({ filter, map, reduce, first: first === 'filter' ? 'map' : 'filter' }).result, [filter, map, reduce, first]);
  const player = usePlayer(states.length, code);
  const s = states[player.at];
  return <DemoCard title="選ぶ、変える、まとめる">
    <Segments label="選び方" value={filter} onChange={setFilter} options={ops(FILTERS)} />
    <Segments label="変え方" value={map} onChange={setMap} options={ops(MAPS)} />
    <Segments label="まとめ方" value={reduce} onChange={setReduce} options={ops(REDUCES)} />
    <Segments label="順番" value={first} onChange={setFirst} options={[{ value: 'filter', label: '選んでから変える' }, { value: 'map', label: '変えてから選ぶ' }]} />
    <ProgramView code={code} at={s.line} />
    {s.rows.map((row, at) => <Cells key={row.name} label={row.name} from={null} empty="1つも残りません" cells={row.values.map((x, k) => ({
      text: x, tone: row.kept ? (row.kept[k] ? 'ok' : 'dim') : at === 2 && s.acc !== null ? (k === s.taken - 1 ? 'now' : k < s.taken ? 'dim' : undefined) : undefined }))} />)}
    {s.acc !== null && <Cells label="途中結果" from={null} cells={[{ text: s.acc, tone: 'on' }]} />}
    <Status tone={player.last ? 'ok' : undefined}>{s.say}</Status>
    <PlayerButtons player={player} />
    {player.last && <Note>{result === other ? `順番を逆にしても、この組み合わせでは同じ ${other} になります。` : `順番を逆にすると、結果は ${other} に変わります。`}</Note>}
  </DemoCard>;
}

function Names({ lists, lit }: { lists: Lists; lit: boolean }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(250, Math.min(width, 440)), left = 56, room = w - left - 40, longest = Math.max(lists.a.length, lists.b.length);
  const cell = Math.min(34, Math.floor(room / longest)), h = 118, y = { a: 32, b: 86 } as const, listX = left + 34;
  const row = (values: readonly number[], cy: number, now: boolean) => values.map((x, k) => <g key={k}>
    <rect x={listX + k * cell} y={cy - 17} width={cell} height={34} className={now ? f.sAccent : f.sMuted} strokeWidth={now ? 2.6 : 1.5} style={{ fill: 'var(--bg)' }} />
    <text x={listX + (k + 0.5) * cell} y={cy + 5} textAnchor="middle" className={f.tText} style={{ fontWeight: 700 }}>{x}</text>
  </g>);
  const arrow = (from: number, to: number) => {
    const x1 = 38, x2 = listX - 5, angle = Math.atan2(to - from, x2 - x1), p = (turn: number) => `${x2 - Math.cos(angle + turn) * 10},${to - Math.sin(angle + turn) * 10}`;
    return <><line x1={x1} y1={from} x2={x2 - Math.cos(angle) * 7} y2={to - Math.sin(angle) * 7} className={f.sText} strokeWidth={2} /><polygon points={`${x2},${to} ${p(0.45)} ${p(-0.45)}`} className={f.fText} /></>;
  };
  const targetB = lists.same ? y.a + 9 : y.b;
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`a は ${lists.a.join('、')}。b は ${lists.b.join('、')}。${lists.same ? '同じ1つの一覧を指している' : '別々の一覧を指している'}`}>
      {(['a', 'b'] as const).map(name => <g key={name}>
        <rect x={6} y={y[name] - 16} width={30} height={32} rx={6} className={f.sText} strokeWidth={1.6} />
        <text x={21} y={y[name] + 5} textAnchor="middle" className={f.tText} style={{ fontWeight: 700 }}>{name}</text>
      </g>)}
      {row(lists.a, y.a, lit && lists.same)}
      {!lists.same && row(lists.b, y.b, lit)}
      {arrow(y.a, lists.same ? y.a - 6 : y.a)}
      {arrow(y.b, targetB)}
    </svg>
  </div>;
}

function Sharing() {
  const [lists, setLists] = useState<Lists>(START);
  const [done, setDone] = useState<readonly string[]>([]);
  const [last, setLast] = useState<Act | null>(null);
  const press = (next: Act) => { setLists(act(lists, next)); setDone([...done, next.text]); setLast(next); };
  const again = () => { setLists(START); setDone([]); setLast(null); };
  const status = !last ? 'a と b は、同じ1つの一覧を指しています。b を変えると、a はどうなるでしょう。'
    : last.inPlace ? (lists.same ? `${last.text} は、一覧そのものを書き換えます。a から見ても変わりました。` : `${last.text} は b の一覧を書き換えました。もう別の一覧なので、a は無事です。`)
      : `${last.text} は、新しい一覧を作って b に付け替えました。a の一覧は、そのままです。`;
  return <DemoCard title="b を変えたら、a はどうなる？">
    <Names lists={lists} lit={last !== null} />
    <div className={f.row} role="group" aria-label="b への操作">
      {ACTS.map(next => <button key={next.text} type="button" className={f.button} disabled={done.length >= 4} onClick={() => press(next)}>{next.text}</button>)}
    </div>
    <Status tone={last?.inPlace && lists.same ? 'warn' : last ? 'ok' : undefined}>{status}</Status>
    <ProgramView code={['a = [3, 1, 2]', 'b = a', ...done].join('\n')} at={null} />
    <div className={f.row}><button type="button" className={f.button} disabled={!last} onClick={again}>最初から</button></div>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'pipeline': Pipeline,
  'sharing': Sharing,
};
