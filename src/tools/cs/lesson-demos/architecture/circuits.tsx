import { useState, type ReactNode } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, Note, PlayerButtons, PressGrid, Segments, Status, f, useElementWidth, usePlayer } from '../kit';
import { CLOCK_START, LATCH_START, clocked, latch, ripple, valueOf, type Adder, type Bit, type Clocked, type Latch } from './circuits-math';

// architecture/circuits's demos. adder (step 3): four full adders in a row, one place at a time, with the gates of that place and what
// runs on each wire. memory (steps 5 and 6): two gates in a loop that keep a bit, then one that takes its input only as the clock rises.

// A wire carrying `on`: thick and in the accent colour when it is 1.
function Wire({ d, on }: { d: string; on: Bit }) {
  return <path d={d} className={on ? f.sAccent : f.sMuted} strokeWidth={on ? 3 : 1.4} strokeLinejoin="round" />;
}
const Dot = ({ x, y, on }: { x: number; y: number; on: Bit }) => <circle cx={x} cy={y} r={3} className={on ? f.fAccent : f.fMuted} />;
// A gate as circuit diagrams draw it, 44 wide and 34 high around (x, y), the inputs at y ± 9; NOR has the little circle that inverts.
const SHAPES = {
  AND: 'M -22 -17 H 2 A 20 17 0 0 1 2 17 H -22 Z',
  OR: 'M -22 -17 H -8 Q 12 -17 22 0 Q 12 17 -8 17 H -22 Q -12 0 -22 -17 Z',
  XOR: 'M -22 -17 H -8 Q 12 -17 22 0 Q 12 17 -8 17 H -22 Q -12 0 -22 -17 Z M -27 -17 Q -17 0 -27 17',
} as const;
function Gate({ x, y, kind }: { x: number; y: number; kind: 'AND' | 'OR' | 'XOR' | 'NOR' }) {
  const shape = kind === 'NOR' ? 'OR' : kind;
  return <g transform={`translate(${x} ${y})`}>
    <path d={SHAPES[shape]} className={f.sText} strokeWidth={1.6} style={{ fill: 'var(--surface)' }} />
    {kind === 'NOR' && <circle cx={26} cy={0} r={4} className={f.sText} strokeWidth={1.6} style={{ fill: 'var(--surface)' }} />}
    <text x={kind === 'AND' ? -2 : 1} y={4} textAnchor="middle" className={f.tText} style={{ fontSize: 11, fontWeight: 700 }}>{kind}</text>
  </g>;
}
const BitText = ({ x, y, name, bit, end }: { x: number; y: number; name?: string; bit: Bit; end?: boolean }) =>
  <text x={x} y={y} textAnchor={end ? 'end' : 'start'} className={bit ? f.tAccent : f.tMuted} paintOrder="stroke" stroke="var(--surface)" strokeWidth={4} style={{ fontSize: 13 }}>{name && `${name} `}{bit}</text>;

function AdderCircuit({ digit: g }: { digit: Adder }) {
  return <div className={f.svgWrap}>
    <svg width={288} height={204} viewBox="0 0 288 204" role="img" aria-label={`全加算器の中身。A は ${g.a}、B は ${g.b}、下からの桁上がりは ${g.carryIn}。和は ${g.sum}、上への桁上がりは ${g.carryOut}`}>
      <rect x={50} y={27} width={62} height={172} rx={8} className={f.fSoft} />
      <rect x={137} y={27} width={78} height={120} rx={8} className={f.fSoft} />
      <text x={81} y={196} textAnchor="middle" className={f.tMuted} style={{ fontSize: 11 }}>半加算器1</text>
      <text x={177} y={144} textAnchor="middle" className={f.tMuted} style={{ fontSize: 11 }}>半加算器2</text>
      <Wire d="M 54 14 H 150 V 124 H 166" on={g.carryIn} />
      <Wire d="M 150 46 H 162" on={g.carryIn} />
      <Wire d="M 24 46 H 66" on={g.a} />
      <Wire d="M 45 46 V 151 H 62" on={g.a} />
      <Wire d="M 24 64 H 66" on={g.b} />
      <Wire d="M 34 64 V 169 H 62" on={g.b} />
      <Wire d="M 106 55 H 126 V 64 H 162" on={g.half} />
      <Wire d="M 126 64 V 106 H 166" on={g.half} />
      <Wire d="M 208 55 H 256" on={g.sum} />
      <Wire d="M 208 115 H 222 V 146 H 230" on={g.carry2} />
      <Wire d="M 104 160 H 222 V 164 H 230" on={g.carry1} />
      <Wire d="M 268 155 H 274" on={g.carryOut} />
      <Dot x={150} y={46} on={g.carryIn} /><Dot x={45} y={46} on={g.a} /><Dot x={34} y={64} on={g.b} /><Dot x={126} y={64} on={g.half} />
      <Gate x={84} y={55} kind="XOR" /><Gate x={82} y={160} kind="AND" />
      <Gate x={186} y={55} kind="XOR" /><Gate x={186} y={115} kind="AND" /><Gate x={246} y={155} kind="OR" />
      <BitText x={0} y={18} name="下から" bit={g.carryIn} />
      <BitText x={0} y={50} name="A" bit={g.a} /><BitText x={0} y={68} name="B" bit={g.b} />
      <BitText x={114} y={48} bit={g.half} /><BitText x={114} y={154} bit={g.carry1} /><BitText x={217} y={108} bit={g.carry2} />
      <BitText x={260} y={59} name="和" bit={g.sum} />
      <BitText x={278} y={159} bit={g.carryOut} />
      <text x={286} y={184} textAnchor="end" className={f.tMuted} style={{ fontSize: 12 }}>上の桁へ</text>
    </svg>
  </div>;
}

const PLACES = [8, 4, 2, 1];
function AdderDemo() {
  const [a, setA] = useState<readonly Bit[]>([0, 1, 1, 1]);
  const [b, setB] = useState<readonly Bit[]>([0, 0, 0, 1]);
  const digits = ripple(a, b);
  const player = usePlayer(4, `${a.join('')} ${b.join('')}`);
  const flip = (bits: readonly Bit[], at: number) => bits.map((bit, i): Bit => i === at ? (bit ? 0 : 1) : bit);
  const digit = digits[player.at], done = (column: number) => 3 - column <= player.at;
  const total = digit.a + digit.b + digit.carryIn;
  const sum = digits.map(d => d.sum).reverse(), out = digits[3].carryOut;
  const written = `${out ? '1' : ''}${sum.join('')}`;
  return <DemoCard title="1桁ずつ、下から足していく">
    <PressGrid label="4桁の足し算。A と B のマスを押すと変わる" rows={['下から', 'A', 'B', '和']} columns={PLACES.map(p => `${p}の位`)}
      cell={(row, column) => {
        const now = 3 - column === player.at;
        if (row === 1 || row === 2) { const bit = (row === 1 ? a : b)[column]; return { text: bit, tone: now ? 'now' : undefined }; }
        if (!done(column)) return { text: '', tone: 'dim' };
        const d = digits[3 - column], bit = row === 0 ? d.carryIn : d.sum;
        return { text: bit, tone: bit ? (row === 0 ? 'on' : 'ok') : now ? 'now' : undefined };
      }}
      name={(row, column) => `${PLACES[column]}の位の${['下から', 'A', 'B', '和'][row]}${row === 1 || row === 2 ? `、いま ${(row === 1 ? a : b)[column]}。押すと変わる` : 'を中身の図で見る'}`}
      onPick={(row, column) => { if (row === 1) setA(flip(a, column)); else if (row === 2) setB(flip(b, column)); else if (done(column)) player.go(3 - column); }} />
    <PlayerButtons player={player} unit="桁" />
    <Status>{PLACES[3 - player.at]}の位：{digit.a} ＋ {digit.b} ＋ 下から {digit.carryIn} ＝ {total}。2進数で {total >> 1}{total & 1} なので、{digit.sum} を残し、上へ {digit.carryOut} を送ります。</Status>
    <AdderCircuit digit={digit} />
    <Note>{player.last
      ? `答え：${a.join('')} ＋ ${b.join('')} ＝ ${written}（${valueOf(a)} ＋ ${valueOf(b)} ＝ ${valueOf(a) + valueOf(b)}）。${out ? 'いちばん上から1があふれ、5桁目になりました。' : ''}`
      : '太い線が1、細い線が0です。上の桁は、この桁の答えが届くまで決まりません。'}</Note>
  </DemoCard>;
}

// Signals over time, one step a change; `mark` draws a line where something happens.
const SHOWN = 12;
function Waves({ rows, marks, label }: { rows: readonly { name: string; bits: readonly Bit[]; accent?: boolean }[]; marks?: readonly boolean[]; label: string }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(270, Math.min(width, 520)), left = 74, rowH = 36, h = rows.length * rowH + 6, step = (w - left - 6) / SHOWN;
  const level = (row: number, bit: Bit) => row * rowH + (bit ? 9 : 31);
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>
      {marks?.map((mark, i) => mark && <line key={i} x1={left + i * step} y1={2} x2={left + i * step} y2={h - 2} className={`${f.sError} ${f.dash}`} strokeWidth={1.4} />)}
      {rows.map(({ name, bits, accent }, r) => <g key={name}>
        <line x1={left} y1={level(r, 0) + 2.5} x2={w - 6} y2={level(r, 0) + 2.5} className={f.sLine} strokeWidth={1} />
        <text x={left - 8} y={r * rowH + 25} textAnchor="end" className={accent ? f.tAccent : f.tText}>{name}</text>
        <path d={bits.map((bit, i) => `${i ? 'L' : 'M'} ${left + i * step} ${level(r, bit)} H ${left + (i + 1) * step}`).join(' ')} className={accent ? f.sAccent : f.sText} strokeWidth={accent ? 3 : 2} />
      </g>)}
    </svg>
  </div>;
}

function LatchCircuit({ state: g }: { state: Latch }) {
  return <div className={f.svgWrap}>
    <svg width={300} height={176} viewBox="0 0 300 176" role="img" aria-label={`互いの出力を受け取る2つの NOR ゲート。R は ${g.r}、S は ${g.s}、Q は ${g.q}、もう一方の出力は ${g.notQ}`}>
      <Wire d="M 44 34 H 122" on={g.r} />
      <Wire d="M 44 142 H 122" on={g.s} />
      <Wire d="M 170 43 H 256" on={g.q} />
      <Wire d="M 170 133 H 256" on={g.notQ} />
      <Wire d="M 214 43 V 72 L 94 104 V 124 H 122" on={g.q} />
      <Wire d="M 214 133 V 104 L 94 72 V 52 H 122" on={g.notQ} />
      <Dot x={214} y={43} on={g.q} /><Dot x={214} y={133} on={g.notQ} />
      <Gate x={140} y={43} kind="NOR" /><Gate x={140} y={133} kind="NOR" />
      <BitText x={38} y={38} name="R" bit={g.r} end /><BitText x={38} y={146} name="S" bit={g.s} end />
      <BitText x={262} y={48} name="Q" bit={g.q} />
      <BitText x={262} y={138} bit={g.notQ} />
    </svg>
  </div>;
}

const Actions = ({ children, label }: { children: ReactNode; label: string }) => <div className={f.row} role="group" aria-label={label}>{children}</div>;
const Press = ({ children, onClick, pressed }: { children: ReactNode; onClick: () => void; pressed?: boolean }) => <button type="button" className={f.button} aria-pressed={pressed} onClick={onClick}>{children}</button>;

function LoopView() {
  const [past, setPast] = useState<readonly Latch[]>([LATCH_START]);
  const now = past[past.length - 1], before = past[past.length - 2];
  const set = (s: Bit, r: Bit) => setPast([...past, latch(now, s, r)].slice(-SHOWN));
  const forbidden = now.s === 1 && now.r === 1;
  const status = forbidden ? 'S と R を同時に 1 にすると、2つの出力が両方 0 になってしまいます。この使い方は禁止です。'
    : now.s ? 'S が 1 なので、Q は 1 になりました。では、S を離すとどうなるでしょう。'
      : now.r ? 'R が 1 なので、Q は 0 になりました。R を離しても 0 のままです。'
        : before ? `S も R も 0 ですが、Q は ${now.q} のまま。2つの出力が、互いに支え合っています。` : 'S も R も 0 で、Q は 0 です。まず S を押してみてください。';
  return <>
    <Actions label="入力">
      <Press pressed={now.s === 1} onClick={() => set(now.s ? 0 : 1, now.r)}>{now.s ? 'S を離す' : 'S を押す'}</Press>
      <Press pressed={now.r === 1} onClick={() => set(now.s, now.r ? 0 : 1)}>{now.r ? 'R を離す' : 'R を押す'}</Press>
      <Press onClick={() => setPast([LATCH_START])}>最初から</Press>
    </Actions>
    <LatchCircuit state={now} />
    <Status tone={forbidden ? 'warn' : undefined}>{status}</Status>
    <Waves label="S、R、Q の移り変わり" rows={[{ name: 'S', bits: past.map(p => p.s) }, { name: 'R', bits: past.map(p => p.r) }, { name: 'Q', bits: past.map(p => p.q), accent: true }]} />
    <Note>太い線が1、細い線が0です。下の段は、左から右へ時間が進みます。</Note>
  </>;
}

function ClockView() {
  const [past, setPast] = useState<readonly Clocked[]>([CLOCK_START]);
  const now = past[past.length - 1], before = past[past.length - 2];
  const set = (clock: Bit, d: Bit) => setPast([...past, clocked(now, clock, d)].slice(-SHOWN));
  const rose = before && before.clock === 0 && now.clock === 1, moved = before && before.d !== now.d;
  const status = !before ? 'D を 1 にしてから、クロックを上げてみてください。'
    : rose ? `クロックが 0 から 1 に上がった瞬間です。どちらの回路も、D の ${now.d} を取り込みました。`
      : moved && now.clock ? `クロックが 1 のあいだに D が ${now.d} に。「瞬間」の Q は ${now.edge} のままで、「ずっと」の Q はつられて ${now.level} になりました。`
        : moved ? `D が ${now.d} に変わりましたが、クロックは 0 なので、どちらの Q も動きません。` : 'クロックが 0 に戻りました。どちらの Q も、次の合図まで動きません。';
  return <>
    <Actions label="入力">
      <Press onClick={() => set(now.clock, now.d ? 0 : 1)}>D を {now.d ? 0 : 1} にする</Press>
      <Press onClick={() => set(now.clock ? 0 : 1, now.d)}>クロックを{now.clock ? '下げる' : '上げる'}</Press>
      <Press onClick={() => setPast([CLOCK_START])}>最初から</Press>
    </Actions>
    <Waves label="クロック、D、2つの回路の Q の移り変わり" marks={past.map((p, i) => i > 0 && past[i - 1].clock === 0 && p.clock === 1)} rows={[
      { name: 'クロック', bits: past.map(p => p.clock) }, { name: 'D', bits: past.map(p => p.d) },
      { name: '瞬間の Q', bits: past.map(p => p.edge), accent: true }, { name: 'ずっとの Q', bits: past.map(p => p.level) }]} />
    <Status>{status}</Status>
    <Note>「瞬間」はクロックが上がった瞬間（点線）だけ D を取り込む回路、「ずっと」はクロックが 1 のあいだ D を通し続ける回路です。</Note>
  </>;
}

function Memory() {
  const [view, setView] = useState<'loop' | 'clock'>('loop');
  return <DemoCard title="1ビットを覚える回路">
    <Segments label="回路" value={view} onChange={setView} options={[{ value: 'loop', label: '輪で覚える' }, { value: 'clock', label: '合図で覚える' }]} />
    {view === 'loop' ? <LoopView /> : <ClockView />}
  </DemoCard>;
}

export const demos: LessonDemos = {
  'adder': AdderDemo,
  'memory': Memory,
};
