import { useMemo, useState } from 'react';
import type { LessonDemos } from '../index';
import { Cells, DemoCard, DemoStepper, Note, PlayerButtons, PressGrid, Segments, Status, f, usePlayer, type Tone } from '../kit';
import { COINS, attacks, coinTable, coinsOf, greedyCoins, queenRun } from './design-math';

// algorithms/design's demos. coins (step 2): the largest coin first against a table filled from 0 yen up. queens (step 6): queens on
// a small board, by hand or by backtracking, one try a step.

function Coins() {
  const [id, setId] = useState<string>('odd');
  const [amount, setAmount] = useState(14);
  const { coins } = COINS.find(set => set.id === id) ?? COINS[0];
  const table = useMemo(() => coinTable(coins, amount), [coins, amount]);
  const player = usePlayer(amount + 1, `${id} ${amount}`);
  const now = table[player.at], greedy = greedyCoins(coins, amount), best = coinsOf(table, amount);
  let status = '0円は0枚。ここから1円ずつ、最少の枚数を書き込みます。';
  if (player.at > 0) {
    status = `${now.amount}円：${now.tried.map(({ coin, from, total }) => `${coin}円玉を足すなら ${from}円の${total - 1}枚＋1＝${total}枚`).join('、')}。${now.tried.length > 1 ? `最少は${now.fewest}枚です。` : ''}`;
  }
  const verdict = greedy.length > best.length ? `大きいほうから出すと${greedy.length}枚、表を使うと${best.length}枚。差は${greedy.length - best.length}枚です。`
    : `どちらも${best.length}枚。この金額では、大きいほうから出しても最少です。`;
  return <DemoCard title="いちばん少ない枚数で払う">
    <Segments label="使える硬貨" value={id} onChange={setId} options={COINS.map(set => ({ value: set.id, label: set.label }))} />
    <DemoStepper label="払う金額" valueText={`${amount} 円`} min={1} max={20} step={1} value={amount} onChange={setAmount} />
    <Cells label={`大きいほうから出す（${greedy.length}枚）`} from={null} cells={greedy.map(coin => ({ text: coin }))} />
    <Cells label={`${amount}円までの最少枚数の表（上の小さな数字が金額）`} from={0} cells={table.map(entry => {
      const from = now.tried.some(t => t.from === entry.amount), chosen = now.last !== null && entry.amount === now.amount - now.last;
      return { text: entry.amount <= player.at ? entry.fewest : '・', tone: entry.amount === player.at ? 'on' : chosen ? 'ok' : from ? 'now' : entry.amount > player.at ? 'dim' : undefined } as { text: string | number; tone?: Tone };
    })} />
    <Status>{status}</Status>
    <PlayerButtons player={player} unit="円" />
    {player.last && <Cells label={`表から読み取った最少の払い方（${best.length}枚）`} from={null} cells={best.map(coin => ({ text: coin, tone: 'ok' }))} />}
    {player.last && <Status tone={greedy.length > best.length ? 'warn' : 'ok'}>{verdict}</Status>}
  </DemoCard>;
}

function Board({ n, at, onPick }: { n: number; at: (row: number, column: number) => { text?: string; tone?: Tone }; onPick?: (row: number, column: number) => void }) {
  const names = Array.from({ length: n }, (_, k) => `${k + 1}`);
  return <PressGrid label={`${n}×${n} の盤`} corner="" rows={names} columns={names} cell={(r, c) => ({ text: '\u00a0', ...at(r + 1, c + 1) })}
    onPick={onPick && ((r, c) => onPick(r + 1, c + 1))} name={(r, c) => `${r + 1}行${c + 1}列`} />;
}

function ByHand({ n }: { n: number }) {
  const [queens, setQueens] = useState<readonly (readonly [number, number])[]>([]);
  const clash = (row: number, column: number) => queens.some(([r, c]) => !(r === row && c === column) && attacks(r, c, row, column));
  const has = (row: number, column: number) => queens.some(([r, c]) => r === row && c === column);
  const bad = queens.some(([r, c]) => clash(r, c)), left = n - queens.length;
  // Each row needs its own queen: a row without one and without a free cell is a dead end.
  const all = Array.from({ length: n }, (_, k) => k + 1), stuck = all.find(row => all.every(column => !has(row, column) && clash(row, column)));
  const status = bad ? '取り合うクイーンがあります。どれかを押して取り除いてください。' : left <= 0 ? `できました。${n}個とも、互いに取り合いません。`
    : stuck ? `${stuck}行目に置けるマスがもうありません。行き止まりです。どれかを取り除きましょう。` : `あと${left}個。「・」のマスは、置くと取り合ってしまう場所です。`;
  return <>
    <Board n={n} onPick={(row, column) => setQueens(has(row, column) ? queens.filter(([r, c]) => !(r === row && c === column)) : [...queens, [row, column]])}
      at={(row, column) => has(row, column) ? { text: 'Q', tone: clash(row, column) ? 'bad' : left <= 0 ? 'ok' : 'on' } : clash(row, column) ? { text: '・', tone: 'dim' } : {}} />
    <Status tone={bad || stuck ? 'warn' : left <= 0 ? 'ok' : undefined}>{status}</Status>
    <div className={f.row}><button type="button" className={f.button} disabled={queens.length === 0} onClick={() => setQueens([])}>全部取り除く</button></div>
  </>;
}

function ByRun({ n }: { n: number }) {
  const states = useMemo(() => queenRun(n), [n]);
  const player = usePlayer(states.length, n), s = states[player.at];
  const status = s.event === 'start' ? '1行目から順に、左の列から試します。'
    : s.event === 'clash' ? `${s.row}行${s.column}列は、${s.with}行目のクイーンと取り合うので置けません。${s.column === n ? 'この行はもう試す列がありません。' : ''}`
      : s.event === 'back' ? `${s.row + 1}行目は行き止まり。${s.row}行目へ戻り、${s.column}列のクイーンを取り除いて次の列を試します。`
        : s.event === 'done' ? `${s.row}行${s.column}列に置いて完成。${s.tried}回試して見つかりました。` : `${s.row}行${s.column}列に置けました。次の行へ進みます。`;
  return <>
    <Board n={n} at={(row, column) => {
      const queen = s.placed[row - 1] === column, tried = s.row === row && s.column === column;
      if (tried && s.event === 'clash') return { text: '×', tone: 'bad' };
      if (tried && s.event === 'back') return { text: '戻', tone: 'dim' };
      return queen ? { text: 'Q', tone: s.event === 'done' ? 'ok' : s.event === 'clash' && s.with === row ? 'now' : 'on' } : {};
    }} />
    <Status tone={s.event === 'done' ? 'ok' : s.event === 'back' ? 'warn' : undefined}>{status}</Status>
    <Note>試した回数：{s.tried} 回（各行に1個ずつ置く並べ方は、全部で {(n ** n).toLocaleString('ja-JP')} 通り）</Note>
    <PlayerButtons player={player} />
  </>;
}

function Queens() {
  const [n, setN] = useState(4);
  const [mode, setMode] = useState<'hand' | 'run'>('hand');
  return <DemoCard title="取り合わないクイーンの置き方">
    <Segments label="進め方" value={mode} onChange={setMode} options={[{ value: 'hand', label: '自分で置く' }, { value: 'run', label: '手順を見る' }]} />
    <Segments label="盤の大きさ" value={n} onChange={setN} options={[4, 5].map(value => ({ value, label: `${value}×${value}` }))} />
    {mode === 'hand' ? <ByHand key={n} n={n} /> : <ByRun n={n} />}
  </DemoCard>;
}

export const demos: LessonDemos = {
  'coins': Coins,
  'queens': Queens,
};
