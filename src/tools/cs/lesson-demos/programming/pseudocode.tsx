import { useMemo, useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, DemoStepper, MiniTable, Note, PlayerButtons, ProgramView, Segments, Status, f, usePlayer } from '../kit';
import { DATA, MOVES, boxesAfter, halveTrace, lostValue, maxTrace, moveText, nestedTrace, swapped, type Box, type Move, type ProgramName, type Trace } from './pseudocode-math';

// programming/pseudocode's demos. swap (step 2): put assignments one after another until the contents of a and b are swapped. trace
// (step 7): three small programs, a line a step, with the trace table; or answer what the next line does before it is run.

const BOXES: readonly Box[] = ['a', 'b', 'tmp'];

function Swap() {
  const [moves, setMoves] = useState<readonly Move[]>([]);
  const [say, setSay] = useState<string | null>(null);
  const boxes = boxesAfter(moves), last = moves.at(-1), done = swapped(boxes), lost = lostValue(boxes);
  const press = (move: Move) => {
    if (boxes[move.from] === null) { setSay('tmp には、まだ何も入っていません。先に何かを写してください。'); return; }
    setSay(null);
    setMoves([...moves, move]);
  };
  const before = boxesAfter(moves.slice(0, -1));
  const status = say ?? (!last ? 'a の 7 と b の 3 を入れ替えます。最初の行はどれにしますか。'
    : done ? `入れ替わりました。使ったのは ${moves.length} 行です。`
      : lost !== null ? `${last.to} に ${boxes[last.to]} を入れました。${lost} は、もうどの箱にも残っていません。「1行消す」で、消える前まで戻りましょう。`
        : before[last.to] === boxes[last.to] ? `${last.to} には、もともと ${boxes[last.to]} が入っていました。何も変わっていません。`
          : `${last.from} の ${boxes[last.to]} を ${last.to} に写しました。${last.from} の中身は、そのままです。`);
  return <DemoCard title="2つの箱の中身を入れ替える">
    <Cells label="箱の中身" from={null} cells={BOXES.map(box => ({ text: boxes[box] ?? '空', mark: box, tone: done && box !== 'tmp' ? 'ok' : last?.to === box ? 'now' : boxes[box] === null ? 'dim' : undefined }))} />
    <div className={f.row} style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 8rem))' }} role="group" aria-label="次に実行する行">
      {MOVES.map(move => <button key={moveText(move)} type="button" className={f.button} disabled={done || moves.length >= 8} onClick={() => press(move)}>{moveText(move)}</button>)}
    </div>
    <Status tone={done ? 'ok' : say !== null || lost !== null ? 'warn' : undefined}>{status}</Status>
    {moves.length > 0 && <ProgramView code={moves.map(moveText).join('\n')} at={moves.length} />}
    <div className={f.row}>
      <button type="button" className={f.button} disabled={moves.length === 0} onClick={() => { setSay(null); setMoves(moves.slice(0, -1)); }}>1行消す</button>
      <button type="button" className={f.button} disabled={moves.length === 0} onClick={() => { setSay(null); setMoves([]); }}>最初から</button>
    </div>
    {done && moves.length === 3 && <Note>もう1つ、{moveText(MOVES[moves[0].from === 'a' ? 3 : 2])} から始める3行でも入れ替えられます。試してみますか。</Note>}
  </DemoCard>;
}

type Mode = 'watch' | 'guess';

function Run({ trace, mode, name }: { trace: Trace; mode: Mode; name: string }) {
  const player = usePlayer(trace.steps.length, name);
  const [wrong, setWrong] = useState<{ at: number; option: string } | null>(null);
  const [score, setScore] = useState({ right: 0, missed: 0 });
  const s = trace.steps[player.at], next = trace.steps[player.at + 1], ask = mode === 'guess' ? next?.ask : null;
  const missed = wrong?.at === player.at;
  const answer = (option: string) => {
    if (!ask) return;
    if (option !== ask.answer) { if (!missed) setScore({ ...score, missed: score.missed + 1 }); setWrong({ at: player.at, option }); return; }
    if (!missed) setScore({ ...score, right: score.right + 1 });
    player.go(player.at + 1);
  };
  const from = Math.max(0, player.at - 4), shown = trace.steps.slice(from, player.at + 1);
  const text = (value: number | null) => value === null ? '' : `${value}`.replace('-', '−');
  return <>
    <ProgramView code={trace.code} at={s.line} />
    {trace.data && <Cells label="data" cells={trace.data.map((x, k) => ({ text: text(x), mark: s.vars.i === k + 1 ? 'i' : '', tone: s.vars.i === k + 1 ? 'now' : undefined }))} />}
    <MiniTable label="トレース表" head={['行', ...trace.names, '出力']}
      rows={shown.map(step => [`${step.line}`, ...trace.names.map(v => text(step.vars[v])), text(step.out)])}
      tone={(row, column) => row === shown.length - 1 && column > 0 && trace.names[column - 1] === shown[row].changed ? 'on' : row < shown.length - 1 ? 'dim' : undefined} />
    <Status tone={player.last ? 'ok' : undefined}>{s.line}行目：{s.say}</Status>
    {ask && next && <>
      <Note>{missed ? `「${wrong.option.replace('-', '−')}」ではありません。${ask.hint}` : <><strong>{next.line}行目に進みます。</strong>{ask.text}</>}</Note>
      <Segments label={ask.text} value={missed ? wrong.option : null} onChange={answer} options={ask.options.map(value => ({ value, label: value.replace('-', '−') }))} />
    </>}
    {mode === 'watch' ? <PlayerButtons player={player} unit="行" /> : <div className={f.row}>
      {!ask && <button type="button" className={f.button} disabled={player.last} onClick={() => player.go(player.at + 1)}>1行進む</button>}
      <button type="button" className={f.button} disabled={player.first} onClick={() => { player.go(0); setWrong(null); setScore({ right: 0, missed: 0 }); }}>最初から</button>
    </div>}
    {mode === 'guess' && player.last && <Note>{score.right + score.missed}問のうち、1回で当てたのは {score.right}問でした。</Note>}
  </>;
}

function TraceDemo() {
  const [program, setProgram] = useState<ProgramName>('halve');
  const [mode, setMode] = useState<Mode>('watch');
  const [start, setStart] = useState(13);
  const [data, setData] = useState(0);
  const [size, setSize] = useState(3);
  const trace = useMemo(() => program === 'halve' ? halveTrace(start) : program === 'max' ? maxTrace(DATA[data]) : nestedTrace(size), [program, start, data, size]);
  const name = `${program} ${start} ${data} ${size} ${mode}`;
  return <DemoCard title="1行ずつ動かして、表に書く">
    <Segments label="プログラム" value={program} onChange={setProgram} options={[{ value: 'halve', label: '半分にする' }, { value: 'max', label: '最大を探す' }, { value: 'nested', label: '二重のくり返し' }]} />
    <Segments label="進め方" value={mode} onChange={setMode} options={[{ value: 'watch', label: '動きを見る' }, { value: 'guess', label: '自分で当てる' }]} />
    {program === 'halve' && <DemoStepper label="はじめの n" valueText={`${start}`} min={1} max={20} step={1} value={start} onChange={setStart} />}
    {program === 'max' && <Segments label="配列の中身" value={data} onChange={setData} options={DATA.map((xs, value) => ({ value, label: xs.map(x => `${x}`.replace('-', '−')).join(', ') }))} />}
    {program === 'nested' && <DemoStepper label="外側の回数" valueText={`${size}`} min={1} max={4} step={1} value={size} onChange={setSize} />}
    <Run key={name} trace={trace} mode={mode} name={name} />
  </DemoCard>;
}

export const demos: LessonDemos = {
  'swap': Swap,
  'trace': TraceDemo,
};
