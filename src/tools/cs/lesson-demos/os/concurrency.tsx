import { useState, type ReactNode } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoMetrics, GraphView, MiniTable, Note, Segments, Status, f, type GraphEdge, type GraphNode, type Tone } from '../kit';
import { ADDS, LOCK_DONE, START, lockOrder, lockPress, lockStart, raceDone, raceOutcomes, racePress, raceStart, raceSteps, stuck, type LockName, type LockOrder, type LockState, type RaceState, type Who } from './concurrency-math';

// os/concurrency's demos. race (step 2): two payments into one balance, each press one step of one of them, without and with a lock.
// deadlock (step 5): two transfers over two locks, drawn as who holds and who waits; a ring of arrows is a deadlock.

const NAMES = ['A', 'B'] as const;
const Plain = ({ children }: { children: ReactNode }) => <span style={{ whiteSpace: 'nowrap' }}>{children}</span>;
const yen = (n: number) => `${n.toLocaleString('ja-JP')}円`;
const RIGHT = START + ADDS[0] + ADDS[1];

function sayRace(s: RaceState, locked: boolean) {
  if (raceDone(s, locked)) {
    if (s.balance === RIGHT) return `2人とも終わり、残高は ${yen(s.balance)}。正しい金額です。`;
    const lost = s.balance === START + ADDS[0] ? 1 : 0;
    return `2人とも終わったのに、残高は ${yen(s.balance)}。${NAMES[lost]}が足した ${yen(ADDS[lost])}が消えました。`;
  }
  if (!s.last) return '残高は1万円。AとBを、好きな順に1手ずつ進めてください。';
  const { who, step, blocked } = s.last, name = NAMES[who], note = yen(s.note[who] ?? 0);
  if (blocked) return `鍵は${NAMES[1 - who]}が持っています。${name}は待つしかありません。`;
  if (step === '読む') return `${name}が残高を読み、手元に ${note}と控えました。`;
  if (step === '足す') return `${name}が手元の数に足して ${note}に。残高はまだ変わりません。`;
  if (step === '書く') return `${name}が残高を ${note}に書き換えました。`;
  return step === '鍵を取る' ? `${name}が鍵を取りました。` : `${name}が鍵を返しました。`;
}

function Race() {
  const [locked, setLocked] = useState(false);
  const [s, setS] = useState(raceStart);
  const [all, setAll] = useState(false);
  const steps = raceSteps(locked), done = raceDone(s, locked);
  const restart = (lock: boolean) => { setLocked(lock); setS(raceStart()); };
  const outcomes = raceOutcomes(locked);
  const orders = outcomes.reduce((sum, o) => sum + o.orders, 0);
  const waiting = s.last?.blocked ? s.last.who : null;
  return <DemoCard title="2人が、同じ残高へ振り込む">
    <Segments label="進め方" value={locked ? 'lock' : 'free'} onChange={value => restart(value === 'lock')} options={[{ value: 'free', label: '鍵なし' }, { value: 'lock', label: '鍵あり' }]} />
    <DemoMetrics items={[{ label: 'いまの残高', value: yen(s.balance), accent: true }]} />
    <MiniTable label="2人の進みぐあい" head={['手順', ...([0, 1] as const).map(who => <Plain key={who}>{NAMES[who]}<br />＋{yen(ADDS[who])}</Plain>)]}
      tone={(row, column): Tone | undefined => column === 0 || row === steps.length ? undefined : s.pc[column - 1] > row ? 'ok' : s.pc[column - 1] === row ? (waiting === column - 1 ? 'bad' : 'now') : 'dim'}
      rows={[...steps.map((step, row) => [<Plain key="step">{step}</Plain>, ...([0, 1] as const).map(who => s.pc[who] > row ? '済み' : s.pc[who] === row ? (waiting === who ? '待ち' : '次') : '—')]),
        [<Plain key="note">手元の数</Plain>, ...s.note.map(note => note === null ? '—' : yen(note))]]} />
    <Status tone={done ? (s.balance === RIGHT ? 'ok' : 'warn') : waiting !== null ? 'warn' : undefined}>{sayRace(s, locked)}</Status>
    <div className={f.row}>
      {([0, 1] as const).map(who => <button key={who} type="button" className={f.button} disabled={s.pc[who] === steps.length} onClick={() => setS(racePress(s, who, locked))}>{NAMES[who]}を1手</button>)}
      <button type="button" className={f.button} disabled={!s.last} onClick={() => setS(raceStart())}>やり直す</button>
    </div>
    <button type="button" className={f.button} aria-pressed={all} onClick={() => setAll(!all)}>ありえる順番を全部数える</button>
    {all && <>
      <MiniTable label="順番ごとの最後の残高" head={['最後の残高', '順番の数']} tone={row => outcomes[row].balance === RIGHT ? 'ok' : 'bad'}
        rows={outcomes.map(o => [yen(o.balance), `${orders}通りのうち ${o.orders}通り`])} />
      <Note>{locked ? '鍵を取った人が返すまで、もう1人は進めません。残る順番は「Aが先」と「Bが先」だけです。' : '正しくなるのは、片方が書き終えてから、もう片方が読む順番だけです。'}</Note>
    </>}
  </DemoCard>;
}

const TITLES = ['振込1', '振込2'] as const;
function sayLock(s: LockState, order: LockOrder) {
  if (stuck(s)) return 'デッドロックです。相手が鍵を返すのを、2つとも待っています。どちらを押しても、もう進みません。';
  if (s.pc.every(pc => pc === LOCK_DONE)) return 'どちらの振込も終わりました。';
  if (!s.last) return `振込1は${lockOrder(order, 0).join('、')}の順、振込2は${lockOrder(order, 1).join('、')}の順に鍵を取ります。1手ずつ進めてください。`;
  const { who, blocked, pc } = s.last;
  if (pc === 2) return `${TITLES[who]}がお金を動かし、鍵を2つとも返しました。`;
  const lock = lockOrder(order, who)[pc];
  return blocked ? `鍵${lock}は使われています。${TITLES[who]}は待ちます。` : `${TITLES[who]}が鍵${lock}を取りました。`;
}

// An edge's word, pushed off the slanting line with wide spaces on the line's side.
const beside = (word: string, down: boolean) => down ? `${word}\u3000\u3000` : `\u3000\u3000${word}`;

function Deadlock() {
  const [order, setOrder] = useState<LockOrder>('own');
  const [s, setS] = useState(lockStart);
  const dead = stuck(s);
  const next = (who: Who) => s.pc[who] === LOCK_DONE ? '終わり' : s.pc[who] === 2 ? 'お金を動かす' : `鍵${lockOrder(order, who)[s.pc[who]]}を取る`;
  const edges: GraphEdge[] = [
    ...(['A', 'B'] as const).flatMap((lock: LockName): GraphEdge[] => s.holder[lock] === null ? [] : [{ from: lock, to: `w${s.holder[lock]}`, label: beside('持つ', lock === 'A'), directed: true, tone: dead ? 'bad' : 'ok' }]),
    ...([0, 1] as const).flatMap((who): GraphEdge[] => s.waits[who] === null ? [] : [{ from: `w${who}`, to: s.waits[who]!, label: beside('待つ', s.waits[who] === 'B'), directed: true, tone: dead ? 'bad' : 'now' }]),
  ];
  const nodes: GraphNode[] = [
    { id: 'A', x: 0.5, y: 0, label: '鍵A', tone: s.holder.A === null ? undefined : dead ? 'bad' : 'ok' },
    { id: 'B', x: 0.5, y: 1, label: '鍵B', tone: s.holder.B === null ? undefined : dead ? 'bad' : 'ok' },
    ...([0, 1] as const).map((who): GraphNode => ({ id: `w${who}`, x: who ? 0.95 : 0.05, y: 0.5, label: TITLES[who], tone: dead ? 'bad' : s.pc[who] === LOCK_DONE ? 'dim' : 'now' })),
  ];
  return <DemoCard title="2つの振込が、2つの鍵を取り合う">
    <Segments label="鍵を取る順番" value={order} onChange={value => { setOrder(value); setS(lockStart()); }} options={[{ value: 'own', label: '引く口座から' }, { value: 'same', label: 'いつもAから' }]} />
    <GraphView nodes={nodes} edges={edges} height={230} radius={25} label={`鍵と振込の関係。${sayLock(s, order)}`} />
    <MiniTable label="次の手" head={['振込', '次の手']} tone={(who, column) => column === 1 && s.waits[who] !== null ? 'bad' : undefined}
      rows={([0, 1] as const).map(who => [<Plain key="who">{TITLES[who]}（{who ? 'B→A' : 'A→B'}）</Plain>, s.waits[who] === null ? next(who) : `鍵${s.waits[who]}を待つ`])} />
    <Status tone={dead ? 'warn' : s.pc.every(pc => pc === LOCK_DONE) ? 'ok' : undefined}>{sayLock(s, order)}</Status>
    <div className={f.row}>
      {([0, 1] as const).map(who => <button key={who} type="button" className={f.button} disabled={s.pc[who] === LOCK_DONE} onClick={() => setS(lockPress(s, who, order))}>{TITLES[who]}を1手</button>)}
      <button type="button" className={f.button} disabled={!s.last} onClick={() => setS(lockStart())}>やり直す</button>
    </div>
    <Note>矢印は「鍵→持っている振込」「振込→待っている鍵」。矢印が輪になったら、誰も進めません。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'race': Race,
  'deadlock': Deadlock,
};
