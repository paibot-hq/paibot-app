import { useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, DemoMetrics, MiniTable, Note, PlayerButtons, ProgramView, Segments, Status, usePlayer } from '../kit';
import { ADD_ONE, BLANK, CONTRARY, STOP, WANDER, contrary, runTape, written, type Verdict } from './computability-math';

// theory/computability's demos. tape (step 2): two Turing machines on a few inputs, the rule about to be used lit; the second halts
// on some tapes and not on others. contrary (step 4): whatever the judge of halting says, the program does the other thing.

const MACHINES = {
  add: { rules: ADD_ONE, inputs: ['1011', '111', '100'] },
  wander: { rules: WANDER, inputs: ['000', '001', '1'] },
};
const MOVES = { '-1': '左', 0: '−', 1: '右' };

function Tape() {
  const [which, setWhich] = useState<keyof typeof MACHINES>('add');
  const [input, setInput] = useState(MACHINES.add.inputs[0]);
  const { rules, inputs } = MACHINES[which], run = runTape(rules, input), player = usePlayer(run.moments.length, `${which} ${input}`);
  const m = run.moments[player.at], rule = m.rule === null ? null : rules[m.rule], halted = m.rule === null;
  const cells = Array.from({ length: run.to - run.from + 1 }, (_, i) => i + run.from).map(at => ({
    text: m.tape[at] || '\u00a0', mark: at === m.head ? '▲' : undefined, tone: at === m.head ? (halted ? 'ok' as const : 'now' as const) : undefined,
  }));
  const seen = rule && (rule.read === BLANK ? '空白' : rule.read), gives = rule && rule.write !== rule.read ? `${rule.write} に書きかえて、` : '';
  const status = halted ? `${player.at} 手で停止しました。${which === 'add' ? `テープは ${written(m)}。${input} に1を足した数です。` : '文字の外の空白に出たからです。'}`
    : player.last ? `${player.at} 手動かしても止まりません。同じ2マスを行き来していて、この先も止まりません。`
      : `状態「${m.state}」で${seen}を読みました。${gives}${rule?.next === STOP ? '停止します。' : `${rule?.move === 1 ? '右' : '左'}へ動きます。`}`;
  return <DemoCard title="1マス読む、書く、動く。それだけの機械">
    <Segments label="機械" value={which} onChange={value => { setWhich(value); setInput(MACHINES[value].inputs[0]); }} options={[{ value: 'add', label: '2進数に1を足す' }, { value: 'wander', label: '0なら右、1なら左' }]} />
    <Segments label="はじめのテープ" value={input} onChange={setInput} options={inputs.map(value => ({ value, label: value }))} />
    <Cells from={null} label="テープ（▲がいま見ているマス）" cells={cells} />
    <Status tone={halted ? 'ok' : player.last ? 'warn' : undefined}>{status}</Status>
    <PlayerButtons player={player} />
    <MiniTable label="規則の表" head={['状態', '読む', '書く', '動く', '次']} rows={rules.map(r => [r.state, r.read || '空白', r.write || '空白', MOVES[r.move], r.next])} tone={row => row === m.rule ? 'on' : undefined} />
    <Note>{which === 'add' ? '色の付いた行が、次に使う規則です。規則は6行だけですが、何けたの数でも足せます。' : '同じ機械でも、テープが 000 なら止まり、001 なら止まりません。1 ではどうなるでしょう。'}</Note>
  </DemoCard>;
}

const VERDICTS: { value: Verdict; label: string }[] = [{ value: 'stops', label: '「終わる」' }, { value: 'runs', label: '「終わらない」' }, { value: 'silent', label: '答えが出ない' }];
const SAYS = { stops: '終わる', runs: '終わらない', silent: '（返事なし）' };
function Contrary() {
  const [verdict, setVerdict] = useState<Verdict>('stops');
  const lines = contrary(verdict), player = usePlayer(lines.length, verdict), { line, end } = lines[player.at];
  const status = end === 'forever' ? '3行目と4行目を永遠にくり返します。「終わる」という判定は外れました。'
    : end === 'stopped' ? '6行目まで来て終わりました。「終わらない」という判定は外れました。'
      : end === 'waiting' ? 'halts が答えを返さないので、ここから進みません。必ず答えるという約束を守れていません。'
        : line === 1 ? 'contrary に、contrary 自身の文面を渡して動かします。'
          : line === 2 ? `2行目で判定機 halts に聞くと、「${SAYS[verdict]}」という答えです。${verdict === 'stops' ? 'if の中へ進みます。' : 'if の中は飛ばします。'}` : `条件がいつも true なので、${line === 3 ? '中へ入ります' : '3行目へ戻ります'}。`;
  return <DemoCard title="判定機の答えの、必ず逆をする">
    <Note>「contrary に contrary 自身を渡したら終わる？」と聞かれた判定機の答えを選びます。</Note>
    <Segments label="「contrary に contrary を渡すと？」への判定機の答え" value={verdict} onChange={setVerdict} options={VERDICTS} />
    <ProgramView code={CONTRARY} at={line} />
    <Status tone={end ? 'warn' : undefined}>{status}</Status>
    <PlayerButtons player={player} />
    <DemoMetrics items={[
      { label: '判定機の答え', value: SAYS[verdict] },
      { label: '実際', value: end === 'forever' ? '終わらない' : end === 'stopped' ? '終わる' : end === 'waiting' ? '判定機が失格' : '？', accent: true },
    ]} />
    <Note>答えを変えても、判定機が正しくなる場合はありません。3つとも試してみてください。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'tape': Tape,
  'contrary': Contrary,
};
