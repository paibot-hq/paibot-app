import { useState, type CSSProperties, type KeyboardEvent } from 'react';
import { DemoCard, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  ANNEX3_NOTE, ANNEX3_ORIGINAL, FIRST_MONTH, LESSON_DAY, MILESTONES, MONTH_COUNT, RISK_CARDS, RISK_SEED, TIERS, applied, appliedText,
  dateText, dayNumber, monthDay, monthIndex, type Day, type Tier,
} from './guidelines-math';
import { CardSorter } from './privacy-law';

// ethics/guidelines's demos. eu-risk-sort (step 4): AI uses sorted into the EU AI Act's four tiers. eu-timeline (step 5):
// a date on a time axis from 2024-08 to 2028, and which parts of the Act apply on it.

function EuRiskSort() {
  const notes = Object.fromEntries(TIERS.map(t => [t.id, `主な扱い：${t.duty}`])) as Record<Tier, string>;
  return <CardSorter title="AI の利用例を、EU の AI 法の4区分に振り分ける" boxes={TIERS} cards={RISK_CARDS} notes={notes} seed={RISK_SEED} />;
}

const AXIS_END: Day = { y: 2029, m: 1, d: 1 };
const row: CSSProperties = { display: 'grid', gridTemplateColumns: '1.6em 1fr', gap: '.4rem', alignItems: 'start', width: '100%', textAlign: 'left',
  borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--line)', borderRadius: 8, padding: '.4rem .5rem', background: 'var(--surface)', color: 'var(--text)', font: 'inherit', fontSize: '.9rem', cursor: 'pointer', minHeight: 44 };
const NUM = ['①', '②', '③', '④', '⑤'];

function EuTimeline() {
  const [at, setAt] = useState<Day>(LESSON_DAY);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(290, Math.min(width, 560)), h = 116, l = 14, r = 14, axisY = 52;
  const d0 = dayNumber(FIRST_MONTH), d1 = dayNumber(AXIS_END);
  const X = (t: Day) => l + (dayNumber(t) - d0) / (d1 - d0) * (w - l - r);
  const key = (t: Day) => (event: KeyboardEvent) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setAt(t); } };
  const jumps: { label: string; t: Day }[] = [
    { label: '発効日', t: MILESTONES[0].date }, { label: '2026年12月（この授業の時点）', t: LESSON_DAY }, { label: '附属書 III の適用日', t: MILESTONES[4].date },
  ];
  const same = (a: Day, b: Day) => dayNumber(a) === dayNumber(b);

  return (
    <DemoCard title="日付を動かして、何が適用されているかを見る">
      <p className={f.readout}><span className={f.big}>{dateText(at)}</span></p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`2024年8月から2028年までの時間軸。いまの位置は ${dateText(at)}`}>
          <line x1={l} x2={w - r} y1={axisY} y2={axisY} className={f.sMuted} strokeWidth={2} />
          {[2025, 2026, 2027, 2028, 2029].map(y => {
            const x = X({ y, m: 1, d: 1 });
            return <g key={y}><line x1={x} x2={x} y1={axisY - 5} y2={axisY + 5} className={f.sMuted} />
              {y < 2029 && <text x={x} y={axisY + 20} textAnchor="middle" className={f.tMuted}>{y}</text>}</g>;
          })}
          {/* Annex III's first date, struck out */}
          <g opacity={0.7}>
            <circle cx={X(ANNEX3_ORIGINAL)} cy={axisY + 38} r={6} className={`${f.sMuted} ${f.dash}`} strokeWidth={1.5} />
            <line x1={X(ANNEX3_ORIGINAL) - 9} x2={X(ANNEX3_ORIGINAL) + 9} y1={axisY + 38} y2={axisY + 38} className={f.sMuted} strokeWidth={2} />
            <text x={X(ANNEX3_ORIGINAL) + 10} y={axisY + 42} className={f.tMuted} style={{ textDecoration: 'line-through' }}>附属書 III 当初</text>
          </g>
          {/* the date chosen */}
          <line x1={X(at)} x2={X(at)} y1={axisY - 30} y2={axisY + 8} className={f.sAccent} strokeWidth={2.5} />
          <polygon points={`${X(at) - 6},${axisY - 36} ${X(at) + 6},${axisY - 36} ${X(at)},${axisY - 28}`} className={f.fAccent} />
          {MILESTONES.map((m, i) => {
            const x = X(m.date), on = dayNumber(m.date) <= dayNumber(at);
            return <g key={m.id} role="button" tabIndex={0} aria-label={`${m.label}（${dateText(m.date)}）へ`} onClick={() => setAt(m.date)} onKeyDown={key(m.date)} style={{ cursor: 'pointer' }}>
              <rect x={x - 12} y={axisY - 22} width={24} height={44} fill="transparent" />
              <circle cx={x} cy={axisY} r={7} className={on ? f.fOk : f.fMuted} />
              <text x={x} y={axisY - 12} textAnchor="middle" className={on ? f.tOk : f.tMuted} style={{ fontSize: 12 }}>{NUM[i]}</text>
            </g>;
          })}
        </svg>
      </div>
      <label className={f.slider}>日付（月ごと）
        <input type="range" min={0} max={MONTH_COUNT - 1} step={1} value={monthIndex(at)} onChange={event => setAt(monthDay(Number(event.target.value)))} />
      </label>
      <p className={f.readout}>日付は主な適用日のみ。既存のシステム向けの経過措置などは省略。</p>
      <div className={`${f.row} ${f.strip}`}>
        {jumps.map(j => <button key={j.label} type="button" className={f.button} aria-pressed={same(at, j.t)} onClick={() => setAt(j.t)}>{j.label}</button>)}
      </div>
      <div style={{ display: 'grid', gap: '.35rem' }} aria-live="polite">
        {MILESTONES.map((m, i) => {
          const a = applied(at, m.date), on = a.state !== 'before';
          const status = m.provision ? appliedText(a) : on ? (a.state === 'today' ? 'この日に発効' : '発効済み') : `発効前（あと ${a.state === 'before' ? a.days : 0} 日）`;
          return <button key={m.id} type="button" style={{ ...row, borderColor: on ? 'var(--success)' : 'var(--line)' }} onClick={() => setAt(m.date)}
            aria-label={`${m.label}、${dateText(m.date)}、${status}。タップでこの日へ`}>
            <span style={{ color: on ? 'var(--success)' : 'var(--muted)', fontWeight: 700 }}>{NUM[i]}</span>
            <span>
              <b>{m.label}</b>　<small style={{ color: 'var(--muted)' }}>{dateText(m.date)}</small><br />
              <span style={{ color: on ? 'var(--success)' : 'var(--muted)', fontWeight: 700 }}>{status}</span>
              {m.id === 'annex3' && <><br /><small style={{ color: 'var(--muted)' }}>当初は <s>{dateText(ANNEX3_ORIGINAL)}</s> の予定。{ANNEX3_NOTE}</small></>}
            </span>
          </button>;
        })}
      </div>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'eu-risk-sort': () => <EuRiskSort />,
  'eu-timeline': () => <EuTimeline />,
};
