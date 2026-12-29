import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoMetrics, DemoStepper, MiniTable, Note, PlayerButtons, Segments, Status, TimeChart, f, useElementWidth, usePlayer } from '../kit';
import { RIVAL, START, WAYS, clocksOf, milliseconds, mips, schedule, verdict, type Cpu, type Row, type Way } from './performance-math';

// architecture/performance's demos. race (step 2): two CPUs run the same work; the clock, the CPI and the instructions of one can be changed.
// pipeline (steps 4 to 6): four instructions through four stages, one at a time, overlapped, held up by data or a branch, two abreast.

function Race() {
  const [a, setA] = useState<Cpu>(START);
  const mine = milliseconds(a), theirs = milliseconds(RIVAL), end = Math.ceil(Math.max(mine, theirs) / 200) * 200;
  const { won, text } = verdict(a);
  return <DemoCard title="同じ仕事を、先に終えるのは？">
    <TimeChart label="同じ仕事にかかる時間" end={end} unit="ms" rows={[
      { name: 'A', spans: [{ from: 0, to: mine, text: `${Math.round(mine)}`, tone: won === 'a' ? 'ok' : 'on' }] },
      { name: 'B', spans: [{ from: 0, to: theirs, text: `${Math.round(theirs)}`, tone: won === 'b' ? 'ok' : 'on' }] }]} />
    <Status tone={won === 'a' ? 'ok' : won === 'b' ? 'warn' : undefined}>{text}</Status>
    <DemoStepper label="A のクロック" valueText={`${a.clock.toFixed(1)} GHz`} min={2} max={5} step={0.5} value={a.clock} onChange={clock => setA({ ...a, clock })} />
    <DemoStepper label="A の CPI" valueText={a.cpi.toFixed(1)} min={1} max={3} step={0.2} value={a.cpi} onChange={cpi => setA({ ...a, cpi })} />
    <DemoStepper label="A の命令数" valueText={`${a.count}億`} min={6} max={16} step={2} value={a.count} onChange={count => setA({ ...a, count })} />
    <MiniTable label="A と B の比べ" head={['', 'GHz', 'CPI', '命令数', 'MIPS']}
      rows={[['A', a.clock.toFixed(1), a.cpi.toFixed(1), `${a.count}億`, Math.round(mips(a))], ['B', RIVAL.clock.toFixed(1), RIVAL.cpi.toFixed(1), `${RIVAL.count}億`, Math.round(mips(RIVAL))]]} />
    <Note>B は変わりません。命令数が違うのは、同じ仕事でも、命令の種類や翻訳のしかたで命令の数が変わるからです。</Note>
  </DemoCard>;
}

// Rows of instructions against clocks: what is done is pale, what goes on now is solid, what is to come is an outline.
const COLUMNS = 16;
function Stages({ rows, now }: { rows: readonly Row[]; now: number }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(250, Math.min(width, 520)), left = 44, step = (w - left - 2) / COLUMNS, rowH = 28, h = rows.length * rowH + 22;
  return <div ref={ref} className={f.svgWrap}>
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`${rows.map(row => `${row.name}：${row.slots.map(slot => `${slot.clock}クロック目は${slot.text}`).join('、')}`).join('。')}`}>
      <rect x={left + (now - 1) * step} y={0} width={step} height={h - 18} className={f.fSoft} />
      {Array.from({ length: COLUMNS }, (_, i) => (i === 0 || (i + 1) % 4 === 0) && <text key={i} x={left + (i + 0.5) * step} y={h - 4} textAnchor="middle" className={f.tMuted} style={{ fontSize: 11 }}>{i + 1}</text>)}
      {rows.map((row, r) => <g key={r}>
        <text x={left - 6} y={r * rowH + 19} textAnchor="end" className={row.useful ? f.tText : f.tMuted} style={{ fontSize: 12 }}>{row.name}</text>
        {row.slots.map(({ clock, text, kind }) => {
          const x = left + (clock - 1) * step, live = clock === now, past = clock < now;
          const color = kind === 'lost' ? 'var(--error)' : kind === 'wait' ? 'var(--muted)' : 'var(--accent)';
          return <g key={clock}>
            <rect x={x + 0.8} y={r * rowH + 3} width={step - 1.6} height={rowH - 6} rx={3} strokeWidth={1} strokeDasharray={kind === 'wait' ? '3 2' : undefined}
              style={{ stroke: color, strokeOpacity: past || live ? 1 : 0.35, fill: live && kind !== 'wait' ? color : `color-mix(in srgb, ${color} ${past && kind !== 'wait' ? 22 : 0}%, var(--surface))` }} />
            <text x={x + step / 2} y={r * rowH + 18.5} textAnchor="middle" style={{ fontSize: Math.min(13, step - 2.4), fontWeight: live && kind !== 'wait' ? 700 : 400, fill: live && kind !== 'wait' ? 'var(--surface)' : 'var(--text)', fillOpacity: past || live ? 1 : 0.45 }}>{text}</text>
          </g>;
        })}
      </g>)}
    </svg>
  </div>;
}

const EXPLAIN: Record<Way, string> = {
  single: '前の命令がすっかり終わってから、次の命令を始めます。4つの係のうち、働いているのはいつも1つだけです。',
  pipeline: '1クロックごとに、次の命令を流し込みます。4クロック目からは、4つの係が同時に働いています。',
  data: '命令2は、命令1の答えを使います。この CPU では、命令1が「書」を終えるまで、「解」に進めません。',
  branch: '行き先は「実」が終わるまで決まりません。そのあいだに流し込んだ2つの命令が外れだったので、捨てています。',
  wide: '同じ流れをもう1本用意し、1クロックに2つずつ流し込みます。2つの命令が互いの答えを待たないときだけ、うまくいきます。',
};

function Pipeline() {
  const [way, setWay] = useState<Way>('single');
  const rows = schedule(way), clocks = clocksOf(rows), player = usePlayer(clocks, way), now = player.at + 1;
  const done = rows.filter(row => row.useful && row.slots[row.slots.length - 1].clock <= now).length;
  const busy = rows.flatMap(row => row.slots).filter(slot => slot.clock === now && slot.kind === 'work').length;
  return <DemoCard title="4つの命令を、4つの係に流す">
    <Segments label="流し方" value={way} onChange={setWay} options={WAYS} />
    <Stages rows={rows} now={now} />
    <Note>取：取り出す、解：読み解く、実：実行する、書：答えを書く</Note>
    <Status>{now}クロック目：{busy === 0 ? '進んでいる命令はありません' : `${busy}つの命令が進んでいます`}。{done === 4 ? 'これで4つとも終わりました。' : done === 0 ? 'まだ1つも終わっていません。' : `終わったのは${done}つです。`}</Status>
    <PlayerButtons player={player} unit="拍" />
    <Note>{EXPLAIN[way]}</Note>
    <DemoMetrics items={[{ label: '4つ終わるまで', value: `${clocks} クロック`, accent: true }, { label: '1命令あたり（平均）', value: `${clocks / 4} クロック` }]} />
  </DemoCard>;
}

export const demos: LessonDemos = {
  'race': Race,
  'pipeline': Pipeline,
};
