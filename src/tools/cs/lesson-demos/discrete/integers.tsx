import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoMetrics, Note, Segments, Status, f, useElementWidth } from '../kit';
import { RING_BITS, SHIFT_BITS, bitsOf, moveOf, patternOf, read, shiftOf, textOf, type Reading, type Shift, type ShiftKind } from './integers-math';

// discrete/integers's demos. wheel (step 3): the sixteen patterns of four bits in a ring, read as unsigned or two's complement, with
// the border where the values jump. shift (step 6): eight bits moved one place at a time, what falls off and what comes in marked.

const minus = (x: number) => String(x).replace('-', '−');

function Ring({ at, from, reading }: { at: number; from: number | null; reading: Reading }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(264, Math.min(width, 380)), c = w / 2, outer = c - 18, inner = outer - 33, size = 2 ** RING_BITS;
  const place = (index: number, r: number) => { const a = (index / size) * 2 * Math.PI - Math.PI / 2; return [c + Math.cos(a) * r, c + Math.sin(a) * r] as const; };
  const border = reading === 'signed' ? size / 2 - 0.5 : size - 0.5, [bx1, by1] = place(border, inner - 18), [bx2, by2] = place(border, c - 1);
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={w} viewBox={`0 0 ${w} ${w}`} role="img" aria-label={`4ビットの16通りの輪。いまは ${textOf(at, RING_BITS)}、値は ${minus(read(at, RING_BITS, reading))}`}>
      <circle cx={c} cy={c} r={outer} className={f.sLine} strokeWidth={2} />
      <line x1={bx1} y1={by1} x2={bx2} y2={by2} className={`${f.sError} ${f.dash}`} strokeWidth={2.5} />
      {Array.from({ length: size }, (_, pattern) => {
        const [x, y] = place(pattern, outer), [tx, ty] = place(pattern, inner), value = read(pattern, RING_BITS, reading), now = pattern === at;
        return <g key={pattern}>
          <circle cx={x} cy={y} r={15} style={{ fill: 'var(--bg)' }} />
          <circle cx={x} cy={y} r={15} className={now ? f.fAccent : value < 0 ? f.fSoft : undefined} style={now || value < 0 ? undefined : { fill: 'none' }} />
          <circle cx={x} cy={y} r={15} className={pattern === from ? f.sAccent : f.sLine} strokeWidth={pattern === from ? 2.5 : 1.5} />
          <text x={x} y={y + 5} textAnchor="middle" className={f.tText} style={now ? { fill: 'var(--surface-strong)', fontWeight: 700 } : undefined}>{minus(value)}</text>
          <text x={tx} y={ty + 4} textAnchor="middle" className={now ? f.tAccent : f.tMuted} style={{ fontSize: 11 }}>{textOf(pattern, RING_BITS)}</text>
        </g>;
      })}
      <text x={c} y={c - 4} textAnchor="middle" className={f.tText} style={{ fontSize: 24, fontWeight: 700 }}>{textOf(at, RING_BITS)}</text>
      <text x={c} y={c + 22} textAnchor="middle" className={f.tAccent} style={{ fontSize: 18 }}>＝ {minus(read(at, RING_BITS, reading))}</text>
    </svg>
  </div>;
}

function Wheel() {
  const [reading, setReading] = useState<Reading>('signed');
  const [at, setAt] = useState(5);
  const [last, setLast] = useState<{ from: number; delta: number } | null>(null);
  const go = (delta: number) => { setLast({ from: at, delta }); setAt(patternOf(at + delta, RING_BITS)); };
  const move = last && moveOf(last.from, last.delta, reading);
  const sum = last && move ? `${minus(move.before)} ${last.delta < 0 ? '−' : '＋'} ${Math.abs(last.delta)}` : '';
  return <DemoCard title="4ビットの輪を回る">
    <Segments label="読み方" value={reading} onChange={setReading} options={[{ value: 'signed', label: '2の補数で読む' }, { value: 'unsigned', label: '符号なしで読む' }]} />
    <Ring at={at} from={last?.from ?? null} reading={reading} />
    <Status tone={move?.crossed ? 'warn' : undefined}>{!move ? 'いまは 0101、どちらの読み方でも 5 です。＋1 を続けて押してみてください。'
      : move.crossed ? `${sum} の本当の答えは ${minus(move.truth)} ですが、境目をまたいだので ${minus(move.after)} になりました。ずれはちょうど 16 です。`
        : `${sum} ＝ ${minus(move.after)}。境目をまたいでいないので、正しい答えです。`}</Status>
    <div className={f.row}>
      {[-1, 1, 5].map(delta => <button key={delta} type="button" className={f.button} onClick={() => go(delta)}>{delta < 0 ? `−${-delta}` : `＋${delta}`}</button>)}
    </div>
    <Note>赤い点線が、読める値の端と端の境目です。読み方を変えると、0と1の並びはそのままで、境目の場所だけが動きます。</Note>
  </DemoCard>;
}

const NAMES: Record<ShiftKind, string> = { left: '左シフト', logical: '論理右シフト', arithmetic: '算術右シフト' };

// Two rows of eight bits, before and after, a line from each bit to where it went. A column on either side for the bit that falls off.
function ShiftRows({ pattern, last }: { pattern: number; last: Shift | null }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(270, Math.min(width, 460)), cell = w / (SHIFT_BITS + 2), box = cell - 4, h = last ? 150 : 56;
  const x = (index: number) => cell * (index + 1) + 2, by = last?.kind === 'left' ? -1 : 1, top = 6, low = h - box - 6;
  const draw = (bit: number, index: number, y: number, tone?: 'out' | 'into') => <g key={`${y}-${index}`}>
    <rect x={x(index)} y={y} width={box} height={box} rx={5} style={{ fill: 'var(--bg)' }} />
    <rect x={x(index)} y={y} width={box} height={box} rx={5} className={tone === 'out' ? f.sError : tone === 'into' ? f.sAccent : f.sLine} strokeWidth={tone ? 3 : 1.5} />
    <text x={x(index) + box / 2} y={y + box / 2 + 5} textAnchor="middle" className={tone === 'out' ? f.tError : tone === 'into' ? f.tAccent : f.tText} style={{ fontSize: 15, fontWeight: 700 }}>{bit}</text>
  </g>;
  const label = last ? `${textOf(last.from, SHIFT_BITS)} を${NAMES[last.kind]}して ${textOf(last.to, SHIFT_BITS)}` : textOf(pattern, SHIFT_BITS);
  if (!last) return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>{bitsOf(pattern, SHIFT_BITS).map((bit, index) => draw(bit, index, top))}</svg>
  </div>;
  const gone = last.kind === 'left' ? 0 : SHIFT_BITS - 1, fresh = last.kind === 'left' ? SHIFT_BITS - 1 : 0;
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label}>
      {bitsOf(last.from, SHIFT_BITS).map((_, index) => <line key={index} x1={x(index) + box / 2} y1={top + box} x2={x(index + by) + box / 2} y2={low}
        className={index === gone ? `${f.sError} ${f.dash}` : f.sMuted} strokeWidth={1.5} />)}
      {bitsOf(last.from, SHIFT_BITS).map((bit, index) => draw(bit, index, top, index === gone ? 'out' : undefined))}
      {bitsOf(last.to, SHIFT_BITS).map((bit, index) => draw(bit, index, low, index === fresh ? 'into' : undefined))}
      <text x={x(gone + by) + box / 2} y={low + box / 2 + 5} textAnchor="middle" className={f.tError} style={{ fontSize: 15 }}>{last.out}</text>
    </svg>
  </div>;
}

const STARTS = [20, -20, 100, -5];

function ShiftDemo() {
  const [start, setStart] = useState<number>(20);
  const [pattern, setPattern] = useState(20);
  const [last, setLast] = useState<Shift | null>(null);
  const begin = (value: number) => { setStart(value); setPattern(patternOf(value, SHIFT_BITS)); setLast(null); };
  const shift = (kind: ShiftKind) => { const next = shiftOf(pattern, kind); setLast(next); setPattern(next.to); };
  const value = read(pattern, SHIFT_BITS, 'signed');
  let status = `${minus(value)} から始めます。どちらかへ1桁ずらしてください。`, warn = false;
  if (last) {
    const before = read(last.from, SHIFT_BITS, 'signed'), arrow = `${minus(before)} → ${minus(value)}。`;
    if (last.kind === 'left') {
      warn = value !== before * 2;
      status = warn ? `${arrow}2倍の ${minus(before * 2)} は8ビットに入らず、あふれました。` : `${arrow}ちょうど2倍です。`;
    } else if (last.kind === 'logical' && before < 0) {
      warn = true;
      status = `${arrow}左端に 0 が入り、負の数が正の数に化けました。`;
    } else status = value * 2 === before ? `${arrow}ちょうど半分です。` : `${arrow}半分の ${minus(before / 2)} から、小さいほうの整数になりました。`;
  }
  return <DemoCard title="8ビットを1桁ずつずらす">
    <Segments label="はじめの数" value={start} onChange={begin} options={STARTS.map(value => ({ value, label: minus(value) }))} />
    <ShiftRows pattern={pattern} last={last} />
    <Status tone={warn ? 'warn' : undefined}>{status}</Status>
    <div className={f.row}>
      {(['left', 'arithmetic', 'logical'] as const).map(kind => <button key={kind} type="button" className={f.button} onClick={() => shift(kind)}>{NAMES[kind]}</button>)}
      <button type="button" className={f.button} disabled={!last} onClick={() => begin(start)}>最初から</button>
    </div>
    <DemoMetrics items={[
      { label: '2の補数で読むと', value: minus(value), accent: true },
      { label: '符号なしで読むと', value: `${read(pattern, SHIFT_BITS, 'unsigned')}` },
    ]} />
    {last && <Note>赤が捨てられたビット、青が空いた場所に入ったビットです。</Note>}
  </DemoCard>;
}

export const demos: LessonDemos = {
  'wheel': Wheel,
  'shift': ShiftDemo,
};
