import { useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, Note, PlayerButtons, Segments, Status, f, usePlayer, type Cell } from '../kit';
import { EMPTY, EXPRESSIONS, GOALS, ITEMS, goalState, putIn, rpnRun, takeOut } from './stacks-queues-math';

// data-structures/stacks-queues' demos. order (step 2): the same ins and outs on a stack and on a queue, with an order to aim at
// (one of them cannot be had). rpn (step 4): a reverse Polish expression on a stack, and what goes wrong when the two values
// taken out are put the wrong way round.

const said = (order: string) => [...order].join('、');

function Order() {
  const [state, setState] = useState(EMPTY);
  const [goal, setGoal] = useState(GOALS[0]);
  const full = state.put >= ITEMS.length, empty = state.stack.length === 0;
  const now = goalState(state, goal);
  const stack: Cell[] = state.stack.map((x, i) => ({ text: x, ...(i === state.stack.length - 1 && { mark: '次に出る', tone: 'now' as const }) }));
  const queue: Cell[] = state.queue.map((x, i) => ({ text: x, ...(i === 0 && { mark: '次に出る', tone: 'now' as const }) }));
  const out = (xs: readonly string[], aim?: string): Cell[] => xs.map((x, i) => ({ text: x, tone: aim === undefined ? undefined : x === aim[i] ? 'ok' : 'bad' }));
  const status = now.kind === 'done' ? `できました。スタックから ${said(goal)} の順に出せました。`
    : now.kind === 'wrong' ? 'スタックの順が目標と変わりました。やり直して、出すタイミングを変えてみましょう。'
      : now.kind === 'buried' ? `次に出したい ${now.want} の上に ${now.above} が乗っています。この続きでは、${said(goal)} の順は作れません。`
        : state.put === 0 ? `A、B、C をこの順に入れ、好きなときに出します。スタックから ${said(goal)} の順に出すのが目標です。` : `スタックから ${said(goal)} の順に出すのが目標です。`;
  return <DemoCard title="同じように出し入れしてみる">
    <Segments label="スタックから出す順の目標" value={goal} onChange={value => { setGoal(value); setState(EMPTY); }} options={GOALS.map(value => ({ value, label: [...value].join('→') }))} />
    <div className={f.row}>
      <button type="button" className={f.button} disabled={full} onClick={() => setState(putIn(state))}>{full ? '全部入れた' : `${ITEMS[state.put]} を入れる`}</button>
      <button type="button" className={f.button} disabled={empty} onClick={() => setState(takeOut(state))}>1つ出す</button>
      <button type="button" className={f.button} disabled={state.put === 0} onClick={() => setState(EMPTY)}>やり直す</button>
    </div>
    <Cells from={null} label="スタック（右端が上）" cells={stack} />
    <Cells from={null} label="スタックから出た順" cells={out(state.stackOut, goal)} empty="まだ無い" />
    <Cells from={null} label="キュー（左端が先頭）" cells={queue} />
    <Cells from={null} label="キューから出た順" cells={out(state.queueOut)} empty="まだ無い" />
    <Status tone={now.kind === 'done' ? 'ok' : now.kind === 'open' ? undefined : 'warn'}>{status}</Status>
    <Note>目標のうち1つは、どう操作しても作れません。キューのほうは、いつ出しても A、B、C の順です。</Note>
  </DemoCard>;
}

// The word joiner keeps a minus sign on the line of its number.
const show = (x: number) => String(Number(x.toFixed(3))).replace('-', '－\u2060');
const bracketed = (x: number) => x < 0 ? `(${show(x)})` : show(x);

function Rpn() {
  const [index, setIndex] = useState(0);
  const [side, setSide] = useState<'right' | 'left'>('right');
  const { infix, rpn } = EXPRESSIONS[index], tokens = rpn.split(' ');
  const states = rpnRun(rpn, side === 'left'), answer = rpnRun(rpn).at(-1)!.stack[0];
  const player = usePlayer(states.length, `${index} ${side}`);
  const s = states[player.at];
  const cells: Cell[] = tokens.map((text, i) => ({ text, tone: i === s.at ? 'now' : s.at !== null && i < s.at ? 'dim' : undefined }));
  const stack: Cell[] = s.stack.map((x, i) => ({ text: show(x), ...(i === s.stack.length - 1 && { mark: '上', tone: 'on' as const }) }));
  const value = s.stack[0], right = player.last && value === answer;
  const status = s.at === null ? '左から1つずつ読みます。数なら積み、記号なら2つ取り出して計算します。'
    : s.did === null ? `${tokens[s.at]} は数なので、スタックに積みます。`
      : `${s.did.op} なので2つ取り出し、${show(s.did.left)} ${s.did.op} ${bracketed(s.did.right)} ＝ ${show(s.did.result)} を積みます。${player.last ? (right ? 'これが答えです。' : `正しい答えは ${show(answer)} なので、違ってしまいました。`) : ''}`;
  return <DemoCard title="後ろに記号を書いた式を計算する">
    <Segments label="もとの式" value={index} onChange={setIndex} options={EXPRESSIONS.map((e, value) => ({ value, label: e.infix }))} />
    <Cells from={null} label={`「${infix}」を書きかえた式`} cells={cells} />
    <Cells from={null} label="スタック（右端が上）" cells={stack} />
    <Status tone={player.last ? (right ? 'ok' : 'warn') : undefined}>{status}</Status>
    <PlayerButtons player={player} />
    <Segments label="先に取り出した値を置く側" value={side} onChange={setSide} options={[{ value: 'right', label: '先に出た値を右に' }, { value: 'left', label: 'わざと左に' }]} />
    {side === 'left' && <Note>足し算と掛け算だけの式では、左右を逆にしても答えが同じなので、間違いに気づけません。引き算や割り算の式でも試してください。</Note>}
  </DemoCard>;
}

export const demos: LessonDemos = {
  'order': Order,
  'rpn': Rpn,
};
