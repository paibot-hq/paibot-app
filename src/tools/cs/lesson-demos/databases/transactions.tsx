import { useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, GraphView, MiniTable, Note, Segments, Status, f } from '../kit';
import { BUYS, RIGHT, SEATS, finished, isBlocked, isDeadlock, locksStart, locksStep, plan, rollBack, seatsDone, seatsOutcomes, seatsStart, seatsStep, type Locks, type Order, type Seats, type Who } from './transactions-math';

// databases/transactions' demos. interleave (step 2, again in step 3): two buyers' steps in the order you press them, with or without
// a lock. deadlock (step 5): two transactions lock two things, in crossed orders or in the same one, with the wait-for graph.

const WHO: Who[] = ['A', 'B'];

function Interleave() {
  const [locked, setLocked] = useState(false);
  const [s, setS] = useState<Seats>(seatsStart);
  const steps = plan(locked), done = seatsDone(s, locked);
  const status = done
    ? s.left === RIGHT ? `残席は ${s.left}。${SEATS} － ${BUYS.A} － ${BUYS.B} ＝ ${RIGHT} なので、正しい結果です。`
      : `残席は ${s.left}。正しくは ${RIGHT} です。${s.left === SEATS - BUYS.B ? `Aの${BUYS.A}枚` : `Bの${BUYS.B}枚`}を引いた記録が、上書きで消えました。`
    : s.last || `Aは${BUYS.A}枚、Bは${BUYS.B}枚買います。ボタンで、どちらを先に進めるかを決めてください。`;
  return <DemoCard title={`残り${SEATS}席を、2人が同時に買う`}>
    <Segments label="ロック" value={locked ? 'on' : 'off'} onChange={v => { setLocked(v === 'on'); setS(seatsStart); }} options={[{ value: 'off', label: 'ロックなし' }, { value: 'on', label: 'ロックあり' }]} />
    <div className={f.row} style={{ gap: '1.2rem' }}>
      <Cells from={null} label="残席" cells={[{ text: s.left, tone: done ? (s.left === RIGHT ? 'ok' : 'bad') : 'now' }]} />
      {WHO.map(who => <Cells key={who} from={null} label={`${who}のメモ`} cells={[{ text: s.read[who] ?? '－', tone: s.read[who] === null ? 'dim' : s.read[who] !== s.left && s.step[who] < steps.length - 1 ? 'bad' : undefined }]} />)}
    </div>
    <div className={f.row}>
      {WHO.map(who => <button key={who} type="button" className={f.button} disabled={s.step[who] >= steps.length} onClick={() => setS(seatsStep(s, who, locked))}>{who}を1手進める</button>)}
      <button type="button" className={f.button} disabled={s.log.length === 0} onClick={() => setS(seatsStart)}>最初から</button>
    </div>
    <Status tone={done ? (s.left === RIGHT ? 'ok' : 'warn') : s.waiting ? 'warn' : undefined}>{status}</Status>
    {s.log.length > 0 && <MiniTable label="起きた順" head={['順', `A（${BUYS.A}枚）`, `B（${BUYS.B}枚）`]} rows={s.log.map((e, n) => [n + 1, e.who === 'A' ? e.text : '', e.who === 'B' ? e.text : ''])}
      tone={(r, c) => s.log[r].wait && c === (s.log[r].who === 'A' ? 1 : 2) ? 'bad' : undefined} />}
    {done && <Note>{locked ? 'ロックありでは、どんな順でボタンを押しても、結果はいつも同じです。' : `ロックなしでは、押す順によって残席が ${seatsOutcomes(false).join('、')} のどれかになります。別の順も試してください。`}</Note>}
  </DemoCard>;
}

function Deadlock() {
  const [order, setOrder] = useState<Order>('crossed');
  const [s, setS] = useState<Locks>(locksStart);
  const stuck = isDeadlock(s), all = finished(s, 'A') && finished(s, 'B'), tone = stuck ? 'bad' as const : 'now' as const;
  const name = (who: Who) => finished(s, who) ? '確定' : s.waits[who] ? (isBlocked(s, who) ? '待ち' : '再開できる') : s.step[who] ? '進行中' : '開始前';
  return <DemoCard title="座席と駐車場、両方そろったら予約完了">
    <Segments label="ロックを取る順" value={order} onChange={v => { setOrder(v); setS(locksStart); }} options={[{ value: 'crossed', label: '取る順が逆' }, { value: 'same', label: '取る順が同じ' }]} />
    <Note><b>A</b>：座席 → 駐車場<br /><b>B</b>：{order === 'crossed' ? '駐車場 → 座席' : '座席 → 駐車場'}</Note>
    <div className={f.row} style={{ gap: '1.2rem' }}>
      {(['座席', '駐車場'] as const).map(thing => <Cells key={thing} from={null} label={`${thing}のロック`} cells={[{ text: s.holder[thing] ? `${s.holder[thing]}が持つ` : 'なし', tone: s.holder[thing] ? (stuck ? 'bad' : 'on') : 'dim' }]} />)}
    </div>
    <GraphView height={110} radius={20} label={`待ちの矢印。Aは${name('A')}、Bは${name('B')}`}
      nodes={WHO.map((who, n) => ({ id: who, x: n ? 0.8 : 0.2, y: 0.35, badge: name(who), badgeAt: 'below', tone: finished(s, who) ? 'ok' : stuck ? 'bad' : undefined }))}
      edges={WHO.filter(who => isBlocked(s, who)).map(who => ({ from: who, to: who === 'A' ? 'B' : 'A', directed: true, tone, bend: stuck ? 16 : 0 }))} />
    <Status tone={stuck ? 'warn' : all ? 'ok' : undefined}>{all ? `2人とも予約が終わりました。${s.undone ? `途中で${s.undone}回、取り消してやり直しています。` : s.waited ? '片方が少し待っただけで、輪にはなりませんでした。' : 'たまたま、取り合いにならずに済みました。'}` : s.last || '交互に進めると、どうなるでしょう。'}</Status>
    <div className={f.row}>
      {WHO.map(who => <button key={who} type="button" className={f.button} disabled={stuck || finished(s, who)} onClick={() => setS(locksStep(s, who, order))}>{who}を1手進める</button>)}
      {stuck && <button type="button" className={f.button} onClick={() => setS(rollBack(s, 'B'))}>Bを取り消す</button>}
      <button type="button" className={f.button} disabled={s === locksStart} onClick={() => setS(locksStart)}>最初から</button>
    </div>
    <Note>矢印は「待っている相手」を指します。矢印が輪になったら、デッドロックです。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'interleave': Interleave,
  'deadlock': Deadlock,
};
