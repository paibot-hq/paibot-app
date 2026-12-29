import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, MiniTable, Note, Segments, Status, f, useElementWidth } from '../kit';
import { BOARD, PAIR, add, crash, happen, type Board, type Event, type Kind, type Move, type Name, type Pair } from './processes-math';

// os/processes's demos. states (step 2): three processes and one CPU; press what happens and watch who moves where, and which move
// does not exist. share (step 6): two threads or two processes adding to a counter, and what a crash takes with it.

const MOVES: Record<Move, string> = { dispatch: '順番が来た', timeout: '時間切れ', request: '入出力を頼む', done: '入出力が終わった' };

function Diagram({ board }: { board: Board }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(270, Math.min(width, 420)), boxH = 62, h = 262, low = h - boxH - 22, side = Math.min(128, w * 0.43);
  const boxes = {
    running: { x: (w - 104) / 2, y: 2, w: 104, name: '実行中', who: board.running ? [board.running] : [] },
    ready: { x: 1, y: low, w: side, name: '実行可能', who: board.ready },
    waiting: { x: w - side - 1, y: low, w: side, name: '待ち', who: board.waiting },
  };
  const did = (move: Move) => board.moves.some(m => m.move === move);
  const cx = w / 2, midL = side / 2, midR = w - side / 2;
  // Each arrow: from, to, and where its words go.
  const arrows: { move: Move; from: [number, number]; to: [number, number]; text: [number, number]; anchor: 'start' | 'middle' | 'end' }[] = [
    { move: 'dispatch', from: [midL - 26, low - 3], to: [cx - 44, boxH + 8], text: [0, 96], anchor: 'start' },
    { move: 'timeout', from: [cx - 14, boxH + 5], to: [midL + 22, low - 6], text: [cx - 22, 146], anchor: 'start' },
    { move: 'request', from: [cx + 34, boxH + 5], to: [midR + 6, low - 6], text: [w, 96], anchor: 'end' },
    { move: 'done', from: [w - side - 4, low + boxH / 2], to: [side + 7, low + boxH / 2], text: [cx, h - 5], anchor: 'middle' },
  ];
  const said = `実行中は${board.running ?? '空き'}、実行可能は${board.ready.join('、') || 'なし'}、待ちは${board.waiting.join('、') || 'なし'}`;
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={said}>
      {arrows.map(({ move, from: [x1, y1], to: [x2, y2], text: [tx, ty], anchor }) => {
        const on = did(move), angle = Math.atan2(y2 - y1, x2 - x1), p = (a: number, r: number) => `${x2 + Math.cos(angle + a) * r},${y2 + Math.sin(angle + a) * r}`;
        return <g key={move}>
          <line x1={x1} y1={y1} x2={x2} y2={y2} className={on ? f.sAccent : f.sMuted} strokeWidth={on ? 4 : 1.8} />
          <polygon points={`${p(0, on ? 8 : 6)} ${p(2.4, 8)} ${p(-2.4, 8)}`} className={on ? f.fAccent : f.fMuted} />
          <text x={tx} y={ty} textAnchor={anchor} className={on ? f.tAccent : f.tMuted} paintOrder="stroke" stroke="var(--surface)" strokeWidth={5}>{MOVES[move]}</text>
        </g>;
      })}
      {Object.entries(boxes).map(([key, box]) => <g key={key}>
        <rect x={box.x} y={box.y} width={box.w} height={boxH} rx={10} className={key === 'running' ? f.sAccent : f.sMuted} strokeWidth={key === 'running' ? 2.5 : 1.5} style={{ fill: 'var(--surface)' }} />
        <text x={box.x + box.w / 2} y={box.y + 19} textAnchor="middle" className={f.tText} style={{ fontWeight: 600 }}>{box.name}</text>
        {box.who.length === 0 && <text x={box.x + box.w / 2} y={box.y + 46} textAnchor="middle" className={f.tMuted}>{key === 'running' ? 'CPUは空き' : 'なし'}</text>}
        {box.who.map((who, k) => {
          const x = box.x + box.w / 2 + (k - (box.who.length - 1) / 2) * 34, moved = board.moves.some(m => m.who === who), bad = board.refused === who;
          return <g key={who}>
            <circle cx={x} cy={box.y + 42} r={14} strokeWidth={2} style={{ fill: key === 'running' ? 'var(--accent)' : 'var(--surface)', stroke: bad ? 'var(--error)' : moved ? 'var(--accent)' : 'var(--muted)' }} />
            <text x={x} y={box.y + 47} textAnchor="middle" className={f.tText} style={{ fontWeight: 700, fill: key === 'running' ? 'var(--surface)' : bad ? 'var(--error)' : undefined }}>{who}</text>
          </g>;
        })}
      </g>)}
    </svg>
  </div>;
}

function tell(s: Board): string {
  if (s.refused) return `${s.refused} はCPUを使えません。待ちが終わっても、いったん実行可能の列に並びます。`;
  if (s.moves.length === 0) return 'Aが実行中です。何かを起こしてみてください。';
  const [{ move, who }, next] = s.moves;
  const first = move === 'timeout' ? `${who} は時間切れで、列の後ろへ。` : move === 'request' ? `${who} は入出力を頼んで、待ちへ。` : `${who} の入出力が終わり、列の後ろへ。`;
  return first + (next ? (next.who === who && move === 'timeout' ? 'ほかに誰もいないので、またCPUをもらいました。' : `${next.who} がCPUをもらいました。`) : s.running === null ? '走れる人がいないので、CPUは空いたままです。' : `実行中は ${s.running} のままです。`);
}

const NAMES: readonly Name[] = ['A', 'B', 'C'];
function States() {
  const [board, setBoard] = useState(BOARD);
  const button = (label: string, event: Event, disabled: boolean) =>
    <button key={label} type="button" className={f.button} disabled={disabled} onClick={() => setBoard(s => happen(s, event))}>{label}</button>;
  return <DemoCard title="CPUは1つ、プロセスは3つ">
    <Diagram board={board} />
    <Status tone={board.refused ? 'warn' : undefined}>{tell(board)}</Status>
    <Note>実行中のプロセスに起こすこと</Note>
    <div className={f.row}>{button('時間切れ', { kind: 'timeout' }, board.running === null)}{button('入出力を頼む', { kind: 'request' }, board.running === null)}</div>
    <Note>待ちのプロセスの入出力</Note>
    <div className={f.row}>
      {NAMES.map(who => button(`${who}が完了`, { kind: 'done', who }, !board.waiting.includes(who)))}
      {button('待ちから、すぐ実行中へ', { kind: 'jump' }, board.waiting.length === 0)}
    </div>
    <div className={f.row}><button type="button" className={f.button} disabled={board === BOARD} onClick={() => setBoard(BOARD)}>最初から</button></div>
  </DemoCard>;
}

function sayPair(p: Pair, kind: Kind): string {
  if (!p.last) return 'AとBに、かわるがわる足させてみてください。';
  const name = p.last.who === 0 ? 'A' : 'B', other = p.last.who === 0 ? 'B' : 'A';
  if (p.last.did === 'crash') return kind === 'threads' ? `${name} の失敗でプロセスごと終わり、${other} も巻き込まれました。`
    : p.alive[1 - p.last.who] ? `${name} は終わりましたが、別のプロセスの ${other} は動き続けています。` : '両方とも終わりました。';
  if (!p.alive[1 - p.last.who]) return `${name} の count が ${p.count[p.last.who]} に。${other} が終わっても、${name} は動き続けています。`;
  return kind === 'threads' ? `${name} が足すと、${other} から見える count も ${p.count[0]} になりました。` : `${name} の count だけが ${p.count[p.last.who]} に。${other} の count は変わりません。`;
}

function Share() {
  const [kind, setKind] = useState<Kind>('threads');
  const [p, setP] = useState(PAIR);
  const together = kind === 'threads';
  const show = (who: 0 | 1, value: number) => p.alive[who] ? value : '終了';
  return <DemoCard title="2人で数えると、いくつになる？">
    <Segments label="AとBの関係" value={kind} onChange={next => { setKind(next); setP(PAIR); }} options={[{ value: 'threads', label: 'スレッド2つ' }, { value: 'processes', label: 'プロセス2つ' }]} />
    <MiniTable label="AとBから見えるもの" head={['', 'Aから', 'Bから']} tone={(row, column) => column === 0 ? undefined : !p.alive[column - 1] ? 'bad' : p.last?.did === 'add' && (p.last.who === column - 1 || (together && row === 0)) ? 'on' : undefined}
      rows={[['count（大域変数）', show(0, p.count[0]), show(1, p.count[1])], ['自分の足した回数（スタック）', show(0, p.own[0]), show(1, p.own[1])]]} />
    <Note>{together ? 'count は、プロセスに1つだけ。AとBは同じものを見ています。' : 'count は、プロセスごとに1つずつ。名前が同じでも別のものです。'}</Note>
    <Status tone={p.last?.did === 'crash' ? 'warn' : undefined}>{sayPair(p, kind)}</Status>
    <div className={f.row}>
      <button type="button" className={f.button} disabled={!p.alive[0]} onClick={() => setP(x => add(x, 0, kind))}>Aが1足す</button>
      <button type="button" className={f.button} disabled={!p.alive[1]} onClick={() => setP(x => add(x, 1, kind))}>Bが1足す</button>
      <button type="button" className={f.button} disabled={!p.alive[0]} onClick={() => setP(x => crash(x, 0, kind))}>Aが異常終了</button>
      <button type="button" className={f.button} disabled={p === PAIR} onClick={() => setP(PAIR)}>最初から</button>
    </div>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'states': States,
  'share': Share,
};
