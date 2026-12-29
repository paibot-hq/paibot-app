import { useState } from 'react';
import type { LessonDemos } from '../index';
import { DemoCard, DemoMetrics, DemoStepper, Note, Segments, Status, TimeChart, f, fmt, useElementWidth } from '../kit';
import { BUDGET, CAFE, PLANNED, PRICE, SCREENS, changed, earned, isCritical, plan, type Plan, type Arrow } from './projects-math';

// management/projects's demos. path (step 3): make one task of the cafe shorter or longer, and see whether the opening day moves.
// evm (step 5): the work done and the money paid on day 5, against the plan.

const NAMES: Record<string, string> = { A: '間取り', B: '内装工事', C: '取り寄せ', D: 'メニュー', E: '据え付け', F: '練習' };
// Where each node stands (0-1 across, pixels down) and on which side its two times are written.
const AT: Record<number, { x: number; y: number; above?: boolean }> = { 1: { x: 0, y: 92 }, 2: { x: 0.25, y: 92, above: true }, 3: { x: 0.41, y: 152 }, 4: { x: 0.56, y: 92, above: true }, 5: { x: 0.79, y: 92 }, 6: { x: 1, y: 92 } };
const R = 13;

function ArrowDiagram({ arrows, p }: { arrows: readonly Arrow[]; p: Plan }) {
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(270, Math.min(width, 460)), h = 196, pad = 20;
  const x = (n: number) => pad + AT[n].x * (w - 2 * pad), y = (n: number) => AT[n].y;
  return <div ref={ref} className={f.svgWrap}><svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`アローダイアグラム。全体を決めている道は ${p.paths.join('、')} で、${p.total}日`}>
    {arrows.map(a => {
      const critical = isCritical(p, a), arc = a.from === 1 && a.to === 5;
      const [x1, y1, x2, y2] = [x(a.from), y(a.from), x(a.to), y(a.to)];
      // The long arrow from 1 to 5 goes over the others.
      const angle = arc ? Math.atan2(y2 - 4, 46) : Math.atan2(y2 - y1, x2 - x1);
      const start = arc ? -angle : angle;
      const [sx, sy, ex, ey] = [x1 + Math.cos(start) * R, y1 + Math.sin(start) * R, x2 - Math.cos(angle) * (R + 8), y2 - Math.sin(angle) * (R + 8)];
      const point = (turn: number, r: number) => `${ex + Math.cos(angle + turn) * r},${ey + Math.sin(angle + turn) * r}`;
      const mid = arc ? [(x1 + x2) / 2, 14] : a.to === 3 ? [(x1 + x2) / 2 - 16, (y1 + y2) / 2 + 12] : a.from === 5 ? [(x1 + x2) / 2 - 3, y1 - 10] : [(x1 + x2) / 2 - 3, y1 + 19];
      return <g key={`${a.from}-${a.to}`}>
        <path d={arc ? `M ${sx} ${sy} C ${x1 + 46} 10, ${x2 - 46} 10, ${ex} ${ey}` : `M ${sx} ${sy} L ${ex} ${ey}`} className={`${critical ? f.sAccent : f.sMuted} ${a.dummy ? f.dash : ''}`} strokeWidth={critical ? 3.5 : 1.8} />
        <polygon points={`${point(0, 7)} ${point(2.2, 6)} ${point(-2.2, 6)}`} className={critical ? f.fAccent : f.fMuted} />
        {!a.dummy && <text x={mid[0]} y={mid[1] + (arc ? 4 : 0)} textAnchor="middle" className={critical ? f.tAccent : f.tText} paintOrder="stroke" stroke="var(--surface)" strokeWidth={5}>{a.id} {a.days}</text>}
      </g>;
    })}
    {Object.keys(AT).map(Number).map(n => <g key={n}>
      <circle cx={x(n)} cy={y(n)} r={R} className={p.early[n] === p.late[n] ? f.sAccent : f.sMuted} style={{ fill: 'var(--surface)' }} strokeWidth={p.early[n] === p.late[n] ? 2.5 : 1.5} />
      <text x={x(n)} y={y(n) + 4.5} textAnchor="middle" className={f.tText} style={{ fontWeight: 700 }}>{n}</text>
      <text x={x(n)} y={AT[n].above ? y(n) - R - 7 : y(n) + R + 16} textAnchor="middle" className={f.tMuted}>{p.early[n]}/{p.late[n]}</text>
    </g>)}
  </svg></div>;
}

function Path() {
  const [task, setTask] = useState('B');
  const [by, setBy] = useState(0);
  const before = plan(CAFE), arrows = changed(CAFE, task, by), p = plan(arrows), move = p.total - before.total;
  const name = `${task}（${NAMES[task]}）`, now = `いま全体を決めている道は ${p.paths.join(' と ')} です。`;
  const status = by === 0 ? `そのままなら ${p.total}日。${now}`
    : by < 0 ? (move === 0 ? `${name}を${-by}日短くしても、開店は1日も早まりません。${now}` : move === by ? `${name}を${-by}日短くすると、開店も${-move}日早まります。${now}` : `${name}を${-by}日短くしたのに、開店は${-move}日しか早まりません。${now}`)
      : move === 0 ? `${name}が${by}日延びても、開店は遅れません。${now}` : move === by ? `${name}が${by}日延びると、開店も${move}日遅れます。${now}` : `${name}が${by}日延びると、開店は${move}日遅れます。${now}`;
  return <DemoCard title="どの作業を手伝ってもらう？">
    <Segments label="日数を変える作業" value={task} onChange={value => { setTask(value); setBy(0); }} options={['B', 'C', 'D'].map(value => ({ value, label: `${value} ${NAMES[value]}` }))} />
    <DemoStepper label={`${task} の日数`} valueText={`${arrows.find(a => a.id === task)!.days} 日（${by === 0 ? 'そのまま' : by < 0 ? `${-by}日短く` : `${by}日長く`}）`} min={-3} max={8} step={1} value={by} onChange={setBy} />
    <DemoMetrics items={[{ label: '開店まで', value: `${p.total} 日`, accent: true }, { label: '元の14日と比べて', value: move === 0 ? '同じ' : move < 0 ? `${-move}日早い` : `${move}日遅い` }]} />
    <Status tone={move < 0 ? 'ok' : move > 0 ? 'warn' : undefined}>{status}</Status>
    <ArrowDiagram arrows={arrows} p={p} />
    <TimeChart end={22} unit="日" label="それぞれの作業を、始められる日いっぱいから始めたときの予定" rows={arrows.filter(a => !a.dummy).map(a => {
      const from = p.early[a.from], to = from + a.days, slack = p.slack[a.id];
      return { name: a.id, spans: [{ from, to, tone: slack === 0 ? undefined : 'ok' as const, text: `${a.days}` }, ...(slack ? [{ from: to, to: to + slack, tone: 'dim' as const, text: slack > 3 ? `余裕${slack}` : `${slack}` }] : [])] };
    })} />
    <Note>太い矢印が、全体を決めている道です。緑の棒は余裕のある作業で、うすい部分が余裕です。丸のそばの「3/5」は、「早ければ3日目の終わりに着き、遅くとも5日目の終わりに着けば間に合う」という意味です。点線は、待ち合わせだけを表す0日の矢印です。</Note>
  </DemoCard>;
}

function Evm() {
  const [done, setDone] = useState(10);
  const [paid, setPaid] = useState(20);
  const v = earned(done, paid);
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(270, Math.min(width, 460)), top = 60, scale = (w - 12) / top, x = (money: number) => 6 + money * scale;
  const pace = v.sv < 0 ? `予定より${PLANNED - done}枚遅れ` : v.sv > 0 ? `予定より${done - PLANNED}枚先` : '進みは予定どおり';
  const cost = v.cv < 0 ? `できた分に対して${-v.cv}万円の使いすぎです` : v.cv > 0 ? `できた分に対して${v.cv}万円の節約です` : 'お金は、できた分にちょうど見合っています';
  const long = v.eac > top;
  const row = (label: string, y: number, number: string) => <text x={6} y={y} className={f.tText}>{label}<tspan dx={6} style={{ fontWeight: 700 }}>{number}</tspan></text>;
  return <DemoCard title="5日目の夕方。順調と言っていい？">
    <DemoStepper label="できた画面" valueText={`${done} 枚（全部で${SCREENS}枚）`} min={4} max={SCREENS} step={1} value={done} onChange={setDone} />
    <DemoStepper label="払ったお金" valueText={`${paid} 万円`} min={8} max={40} step={1} value={paid} onChange={setPaid} />
    <div ref={ref} className={f.svgWrap}><svg width={w} height={214} viewBox={`0 0 ${w} 214`} role="img" aria-label={`予定の値打ち${v.pv}万円、できた分の値打ち${v.ev}万円、払ったお金${paid}万円`}>
      {row('予定した分の値打ち', 16, `${v.pv}万円`)}
      <rect x={x(0)} y={23} width={v.pv * scale} height={18} rx={3} className={f.fMuted} />
      {row('できた分の値打ち', 66, `${v.ev}万円`)}
      {Array.from({ length: SCREENS }, (_, n) => <rect key={n} x={x(n * PRICE) + 0.75} y={73} width={PRICE * scale - 1.5} height={18} rx={2} className={n < done ? f.fOk : f.sLine} strokeWidth={1.2} />)}
      {row('払ったお金', 116, `${paid}万円`)}
      <rect x={x(0)} y={123} width={paid * scale} height={18} rx={3} className={f.fAccent} />
      {[23, 73, 123].map(y => <line key={y} x1={x(v.pv)} x2={x(v.pv)} y1={y - 1} y2={y + 22} className={f.sText} strokeWidth={2} />)}
      {row('このペースなら、全部で', 170, `${fmt(v.eac, 1).replace('.0', '')}万円`)}
      <rect x={x(0)} y={177} width={Math.min(v.eac, top) * scale} height={18} rx={3} className={f.fSoft} />
      <rect x={x(0)} y={177} width={Math.min(v.eac, top) * scale} height={18} rx={3} className={f.sAccent} strokeWidth={1.3} />
      {long && <text x={x(top) - 6} y={190} textAnchor="end" className={f.tAccent}>→</text>}
      <line x1={x(BUDGET)} x2={x(BUDGET)} y1={173} y2={199} className={f.sText} strokeWidth={2} />
      <text x={x(BUDGET)} y={212} textAnchor="middle" className={f.tMuted}>予算 {BUDGET}</text>
    </svg></div>
    <Status tone={v.sv < 0 || v.cv < 0 ? 'warn' : 'ok'}>{pace}。{cost}。</Status>
    <DemoMetrics items={[{ label: '進み具合（できた÷予定）', value: fmt(v.spi, 2) }, { label: 'お金の効率（できた÷払った）', value: fmt(v.cpi, 2) }]} />
    <Note>縦の線が、5日目までの予定です。1枚の予定は2万円、1日に2枚です。払ったお金を予定どおりの20万円にしたまま、「遅れているのに使いすぎ」の状態を作れるか試してみてください。</Note>
  </DemoCard>;
}

export const demos: LessonDemos = {
  'path': Path,
  'evm': Evm,
};
