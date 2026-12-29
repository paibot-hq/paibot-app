import { useMemo, useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, MiniTable, Note, PlayerButtons, ProgramView, Segments, Status, f, useElementWidth, usePlayer } from '../kit';
import { CALLS, PASS_CODE, PAY_CODE, PAY_LINES, allOrders, bothRight, passRun, payAfter, right, type PassMode, type PassProgram, type PassState, type Task, type Where } from './functions-math';

// programming/functions' demos. passing (step 3): the boxes of the caller and of the function, by value or by reference, a line a step.
// reenter (step 5): two tasks inside the same function, a line of either at each press, with the work in a global or a local variable.

const BOX_W = 72, BOX_H = 38, ROW = 66;

function Boxes({ state, mode, rows }: { state: PassState; mode: PassMode; rows: number }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(250, Math.min(width, 420)), h = 26 + rows * ROW + 20;
  const outer = Object.entries(state.outer), inner = state.inner ?? [];
  const leftX = 6, rightX = w - BOX_W - 6, y = (row: number) => 44 + row * ROW;
  const at = (name: string) => outer.findIndex(([n]) => n === name);
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`呼び出した側は ${outer.map(([n, v]) => `${n} が ${v}`).join('、')}。${inner.length ? `関数の中は ${inner.map(b => b.of ? `${b.name} が ${b.of} の別名` : `${b.name} が ${b.value}`).join('、')}` : '関数の中は空'}`}>
      <text x={leftX} y={14} className={f.tMuted}>呼び出した側</text>
      <text x={w - 6} y={14} textAnchor="end" className={f.tMuted}>関数の中</text>
      <line x1={w / 2} y1={24} x2={w / 2} y2={h - 22} className={f.sLine} strokeWidth={1.5} strokeDasharray="4 4" />
      {outer.map(([name, value], row) => <g key={name}>
        <text x={leftX} y={y(row) - 5} className={f.tText}>{name}</text>
        <rect x={leftX} y={y(row)} width={BOX_W} height={BOX_H} rx={6} className={state.changed === name ? f.fSoft : undefined} style={state.changed === name ? undefined : { fill: 'var(--bg)' }} />
        <rect x={leftX} y={y(row)} width={BOX_W} height={BOX_H} rx={6} className={state.changed === name ? f.sAccent : f.sMuted} strokeWidth={state.changed === name ? 3 : 1.5} />
        <text x={leftX + BOX_W / 2} y={y(row) + 25} textAnchor="middle" className={f.tText} style={{ fontWeight: 700 }}>{value}</text>
      </g>)}
      {inner.map((box, row) => {
        const lit = state.changed === `in:${box.name}` || (box.of !== null && state.changed === box.of);
        const x1 = rightX - 4, y1 = y(row) + BOX_H / 2, caller = box.of ?? box.copyOf, target = caller ? at(caller) : row;
        const x2 = leftX + BOX_W + 8, y2 = y(target) + BOX_H / 2 + (row !== target ? 9 : 0), turn = Math.atan2(y1 - y2, x1 - x2) * 180 / Math.PI;
        return <g key={box.name}>
          <text x={rightX} y={y(row) - 5} className={f.tText}>{box.name}</text>
          <rect x={rightX} y={y(row)} width={BOX_W} height={BOX_H} rx={6} className={lit ? f.sAccent : f.sMuted} strokeWidth={lit ? 3 : 1.5} strokeDasharray={box.of ? '5 4' : undefined} />
          <text x={rightX + BOX_W / 2} y={y(row) + 25} textAnchor="middle" className={box.of ? f.tAccent : f.tText} style={{ fontWeight: 700 }}>{box.of ? `＝ ${box.of}` : box.value}</text>
          {box.of && <><line x1={x1} y1={y1} x2={x2 + 6} y2={y2} className={f.sAccent} strokeWidth={2.5} />
            <circle cx={x2 + 2} cy={y2} r={4.5} className={f.fAccent} /></>}
          {box.copyOf && state.copied && <><line x1={x2 - 2} y1={y2} x2={x1 - 6} y2={y1} className={f.sMuted} strokeWidth={2} strokeDasharray="5 4" />
            <polygon points={`${x1},${y1} ${x1 - 12},${y1 - 4.5} ${x1 - 12},${y1 + 4.5}`} transform={`rotate(${turn} ${x1} ${y1})`} className={f.fMuted} />
            <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 7} textAnchor="middle" className={f.tMuted} paintOrder="stroke" stroke="var(--surface)" strokeWidth={4}>写し</text></>}
        </g>;
      })}
      {state.inner === null && <text x={w - 6} y={y(0) + 25} textAnchor="end" className={f.tMuted}>（箱はない）</text>}
      {mode === 'reference' && inner.some(box => box.of) && <text x={w / 2} y={h - 6} textAnchor="middle" className={f.tMuted} paintOrder="stroke" stroke="var(--surface)" strokeWidth={4}>点線は、呼び出した側の箱の別名</text>}
    </svg>
  </div>;
}

function Passing() {
  const [program, setProgram] = useState<PassProgram>('double');
  const [mode, setMode] = useState<PassMode>('value');
  const states = useMemo(() => passRun(program, mode), [program, mode]);
  const player = usePlayer(states.length, `${program} ${mode}`);
  const s = states[player.at];
  return <DemoCard title="渡したのは写しか、箱そのものか">
    <Segments label="プログラム" value={program} onChange={setProgram} options={[{ value: 'double', label: '2倍にする' }, { value: 'swap', label: '入れ替える' }, { value: 'same', label: '同じ変数を2つ渡す' }]} />
    <Segments label="渡し方" value={mode} onChange={setMode} options={[{ value: 'value', label: '値渡し' }, { value: 'reference', label: '参照渡し' }]} />
    <ProgramView code={PASS_CODE[program]} at={s.line} />
    <Boxes state={s} mode={mode} rows={Math.max(...states.map(x => Math.max(x.inner?.length ?? 0, Object.keys(x.outer).length)))} />
    <Status tone={player.last ? 'ok' : undefined}>{s.say}</Status>
    <PlayerButtons player={player} unit="行" />
  </DemoCard>;
}

const TASKS: readonly Task[] = ['A', 'B'];
function Reenter() {
  const [where, setWhere] = useState<Where>('global');
  const [order, setOrder] = useState<readonly Task[]>([]);
  const s = payAfter(order, where), last = order.at(-1), finished = order.length === 6;
  const good = useMemo(() => allOrders().filter(o => bothRight(payAfter(o, where))).length, [where]);
  const show = (value: number | null) => value === null ? '' : value.toLocaleString('ja-JP');
  const wrong = TASKS.filter(task => s.returned[task] !== null && s.returned[task] !== right(task));
  let status = 'A と B が、同じ関数を同時に使います。どちらを先に進めますか。';
  if (last) {
    const step = s.done[last], other: Task = last === 'A' ? 'B' : 'A';
    const mine = `${last} が${PAY_LINES[step - 1]}行目を実行しました。`;
    status = finished ? (wrong.length ? `${wrong.join('と')} の答えが違います。相手の計算が混ざりました。` : `A は ${show(right('A'))}、B は ${show(right('B'))}。どちらも正しく返りました。`)
      : step === 3 ? `${mine}${show(s.returned[last])} を返します。${s.returned[last] === right(last) ? '' : `正しくは ${show(right(last))} です。`}`
        : `${mine}${where === 'global' ? '1つしかない work' : `${last} 用の work`} は ${show(s.work[last])} です。${where === 'global' && step === 1 && s.done[other] > 0 && s.done[other] < 3 ? `${other} の途中の値は消えました。` : ''}`;
  }
  const choose = (value: Where) => { setWhere(value); setOrder([]); };
  return <DemoCard title="2人が同じ関数の中にいる">
    <Segments label="work の置き場所" value={where} onChange={choose} options={[{ value: 'global', label: 'work は大域変数' }, { value: 'local', label: 'work は局所変数' }]} />
    <ProgramView code={PAY_CODE[where]} at={last ? PAY_LINES[s.done[last] - 1] : null} />
    <MiniTable label="AとBのようす" head={['', '注文', '見える work', '戻り値']}
      rows={TASKS.map(task => [task, `${CALLS[task].price}×${CALLS[task].count}`, show(s.work[task]), show(s.returned[task])])}
      tone={(row, column) => column === 3 && s.returned[TASKS[row]] !== null ? (s.returned[TASKS[row]] === right(TASKS[row]) ? 'ok' : 'bad') : column === 2 && last === TASKS[row] && s.done[last] < 3 ? 'on' : undefined} />
    <Status tone={finished ? (wrong.length ? 'warn' : 'ok') : undefined}>{status}</Status>
    <div className={f.row}>
      {TASKS.map(task => <button key={task} type="button" className={f.button} disabled={s.done[task] >= 3} onClick={() => setOrder([...order, task])}>{task} を1行進める</button>)}
      <button type="button" className={f.button} disabled={order.length === 0} onClick={() => setOrder([])}>最初から</button>
    </div>
    {order.length > 0 && <Note>進めた順番：{order.join(' → ')}</Note>}
    {finished && <Note>進め方は全部で {allOrders().length}通り。work が{where === 'global' ? '大域' : '局所'}変数のとき、両方とも正しくなるのは {good}通りです。</Note>}
  </DemoCard>;
}

export const demos: LessonDemos = {
  'passing': Passing,
  'reenter': Reenter,
};
