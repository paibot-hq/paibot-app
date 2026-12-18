import { useState, type CSSProperties, type KeyboardEvent } from 'react';
import { DemoCard, figureStyles as f, useElementWidth } from '../../demos/shared';
import type { LessonDemos } from '../index';
import {
  ANNEX3_ORIGINAL, FIRST_MONTH, LESSON_DAY, MONTH_COUNT, RISK_SEED, annex3Note, applied, appliedText, dateText, dayNumber, milestones,
  monthDay, monthIndex, riskCards, tiers, type Day, type Tier,
} from './guidelines-math';
import { CardSorter } from './privacy-law';
import { useLang, type Lang } from '../lang';

const JA = {
  mainRule: (duty: string) => `主な扱い：${duty}`,
  sortTitle: 'AI の利用例を、EU の AI 法の4区分に振り分ける',
  jumpForce: '発効日', jumpLesson: '2026年12月（この授業の時点）', jumpAnnex3: '附属書 III の適用日',
  timelineTitle: '日付を動かして、何が適用されているかを見る',
  axis: (date: string) => `2024年8月から2028年までの時間軸。いまの位置は ${date}`,
  annex3Original: '附属書 III 当初',
  goTo: (label: string, date: string) => `${label}（${date}）へ`,
  slider: '日付（月ごと）',
  datesNote: '日付は主な適用日のみ。既存のシステム向けの経過措置などは省略。',
  forceToday: 'この日に発効', inForce: '発効済み', beforeForce: (days: number) => `発効前（あと ${days} 日）`,
  rowLabel: (label: string, date: string, status: string) => `${label}、${date}、${status}。タップでこの日へ`,
  gap: '　',
  originally: ['当初は ', ' の予定。'] as [string, string],
};
const T: Record<Lang, typeof JA> = {
  ja: JA,
  en: {
    mainRule: (duty: string) => `Main rule: ${duty}`,
    sortTitle: 'Sort AI uses into the EU AI Act\'s 4 tiers',
    jumpForce: 'Entry into force', jumpLesson: 'December 2026 (this lesson)', jumpAnnex3: 'Annex III applies',
    timelineTitle: 'Move the date and see what applies',
    axis: (date: string) => `Time axis from August 2024 to 2028. The current position is ${date}`,
    annex3Original: 'Annex III (original)',
    goTo: (label: string, date: string) => `Go to ${label} (${date})`,
    slider: 'Date (by month)',
    datesNote: 'Only the main application dates. Transitional measures for existing systems and the like are omitted.',
    forceToday: 'Enters into force on this day', inForce: 'In force', beforeForce: (days: number) => `Not yet in force (${days} ${days === 1 ? 'day' : 'days'} to go)`,
    rowLabel: (label: string, date: string, status: string) => `${label}, ${date}, ${status}. Tap to go to this day`,
    gap: ' ',
    originally: ['Originally planned for ', '. '],
  },
  zh: {
    mainRule: (duty: string) => `主要要求：${duty}`,
    sortTitle: '把 AI 的使用例子，分到 EU AI 法的4个类别中',
    jumpForce: '生效日', jumpLesson: '2026年12月（本课的时间点）', jumpAnnex3: '附件 III 的适用日',
    timelineTitle: '移动日期，看看哪些规定已经适用',
    axis: (date: string) => `从2024年8月到2028年的时间轴。当前位置是 ${date}`,
    annex3Original: '附件 III 原定',
    goTo: (label: string, date: string) => `跳到${label}（${date}）`,
    slider: '日期（按月）',
    datesNote: '日期仅为主要的适用日期，省略了针对已有系统的过渡措施等。',
    forceToday: '在这一天生效', inForce: '已生效', beforeForce: (days: number) => `尚未生效（还有 ${days} 天）`,
    rowLabel: (label: string, date: string, status: string) => `${label}，${date}，${status}。点击跳到这一天`,
    gap: '　',
    originally: ['原定于 ', '。'],
  },
};

// ethics/guidelines's demos. eu-risk-sort (step 4): AI uses sorted into the EU AI Act's four tiers. eu-timeline (step 5):
// a date on a time axis from 2024-08 to 2028, and which parts of the Act apply on it.

function EuRiskSort() {
  const lang = useLang(), t = T[lang], TIERS = tiers(lang);
  const notes = Object.fromEntries(TIERS.map(x => [x.id, t.mainRule(x.duty)])) as Record<Tier, string>;
  return <CardSorter title={t.sortTitle} boxes={TIERS} cards={riskCards(lang)} notes={notes} seed={RISK_SEED} />;
}

const AXIS_END: Day = { y: 2029, m: 1, d: 1 };
const row: CSSProperties = { display: 'grid', gridTemplateColumns: '1.6em 1fr', gap: '.4rem', alignItems: 'start', width: '100%', textAlign: 'left',
  borderWidth: 1, borderStyle: 'solid', borderColor: 'var(--line)', borderRadius: 8, padding: '.4rem .5rem', background: 'var(--surface)', color: 'var(--text)', font: 'inherit', fontSize: '.9rem', cursor: 'pointer', minHeight: 44 };
const NUM = ['①', '②', '③', '④', '⑤'];

function EuTimeline() {
  const lang = useLang(), t = T[lang], MILESTONES = milestones(lang);
  const date = (d: Day) => dateText(d, lang);
  const [at, setAt] = useState<Day>(LESSON_DAY);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(290, Math.min(width, 560)), h = 116, l = 14, r = 14, axisY = 52;
  const d0 = dayNumber(FIRST_MONTH), d1 = dayNumber(AXIS_END);
  const X = (t: Day) => l + (dayNumber(t) - d0) / (d1 - d0) * (w - l - r);
  const key = (t: Day) => (event: KeyboardEvent) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); setAt(t); } };
  const jumps: { label: string; t: Day }[] = [
    { label: t.jumpForce, t: MILESTONES[0].date }, { label: t.jumpLesson, t: LESSON_DAY }, { label: t.jumpAnnex3, t: MILESTONES[4].date },
  ];
  const same = (a: Day, b: Day) => dayNumber(a) === dayNumber(b);

  return (
    <DemoCard title={t.timelineTitle}>
      <p className={f.readout}><span className={f.big}>{date(at)}</span></p>
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={t.axis(date(at))}>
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
            <text x={X(ANNEX3_ORIGINAL) + 10} y={axisY + 42} className={f.tMuted} style={{ textDecoration: 'line-through' }}>{t.annex3Original}</text>
          </g>
          {/* the date chosen */}
          <line x1={X(at)} x2={X(at)} y1={axisY - 30} y2={axisY + 8} className={f.sAccent} strokeWidth={2.5} />
          <polygon points={`${X(at) - 6},${axisY - 36} ${X(at) + 6},${axisY - 36} ${X(at)},${axisY - 28}`} className={f.fAccent} />
          {MILESTONES.map((m, i) => {
            const x = X(m.date), on = dayNumber(m.date) <= dayNumber(at);
            return <g key={m.id} role="button" tabIndex={0} aria-label={t.goTo(m.label, date(m.date))} onClick={() => setAt(m.date)} onKeyDown={key(m.date)} style={{ cursor: 'pointer' }}>
              <rect x={x - 12} y={axisY - 22} width={24} height={44} fill="transparent" />
              <circle cx={x} cy={axisY} r={7} className={on ? f.fOk : f.fMuted} />
              <text x={x} y={axisY - 12} textAnchor="middle" className={on ? f.tOk : f.tMuted} style={{ fontSize: 12 }}>{NUM[i]}</text>
            </g>;
          })}
        </svg>
      </div>
      <label className={f.slider}>{t.slider}
        <input type="range" min={0} max={MONTH_COUNT - 1} step={1} value={monthIndex(at)} onChange={event => setAt(monthDay(Number(event.target.value)))} />
      </label>
      <p className={f.readout}>{t.datesNote}</p>
      <div className={`${f.row} ${f.strip}`}>
        {jumps.map(j => <button key={j.label} type="button" className={f.button} aria-pressed={same(at, j.t)} onClick={() => setAt(j.t)}>{j.label}</button>)}
      </div>
      <div style={{ display: 'grid', gap: '.35rem' }} aria-live="polite">
        {MILESTONES.map((m, i) => {
          const a = applied(at, m.date), on = a.state !== 'before';
          const status = m.provision ? appliedText(a, lang) : on ? (a.state === 'today' ? t.forceToday : t.inForce) : t.beforeForce(a.state === 'before' ? a.days : 0);
          return <button key={m.id} type="button" style={{ ...row, borderColor: on ? 'var(--success)' : 'var(--line)' }} onClick={() => setAt(m.date)}
            aria-label={t.rowLabel(m.label, date(m.date), status)}>
            <span style={{ color: on ? 'var(--success)' : 'var(--muted)', fontWeight: 700 }}>{NUM[i]}</span>
            <span>
              <b>{m.label}</b>{t.gap}<small style={{ color: 'var(--muted)' }}>{date(m.date)}</small><br />
              <span style={{ color: on ? 'var(--success)' : 'var(--muted)', fontWeight: 700 }}>{status}</span>
              {m.id === 'annex3' && <><br /><small style={{ color: 'var(--muted)' }}>{t.originally[0]}<s>{date(ANNEX3_ORIGINAL)}</s>{t.originally[1]}{annex3Note(lang)}</small></>}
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
