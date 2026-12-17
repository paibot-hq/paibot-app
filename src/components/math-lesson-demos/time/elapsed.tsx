import { useState, type CSSProperties } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import {
  NOON, PRESETS, START, axis, clockText, equation, hourText, labelEvery, lengthText, minorTicks, moves, noonText, segments, total, type Lang,
} from './elapsed-math';

// time/elapsed's demo. timeline (step 2): a time number line from the start time to the end time, split at the o'clock
// times; move either time by an hour or 5 minutes, and the parts and their sum update.

const T = {
  ja: {
    title: 'ちょうどの時刻で区切って数える',
    start: '始まり', end: '終わり', rowLabel: (which: string) => `${which}：`,
    steps: ['−1時間', '−5分', '+5分', '+1時間'],
    stepLabel: (row: string, s: string) => `${row}を ${s.slice(1)}${s.startsWith('−') ? 'もどす' : '進める'}`,
    presets: { start: '午前7時50分〜午前8時25分', same: '午前10時5分〜午前10時40分', noon: '午前11時25分〜午後1時10分' } as Record<string, string>,
    more: 'ほかの時刻にする',
    fig: (a: string, b: string, len: string) => `時間の数直線。${a}から${b}まで、${len}。`,
  },
  en: {
    title: "Split at the o'clock times and count",
    start: 'Start', end: 'End', rowLabel: (which: string) => `${which}: `,
    steps: ['−1 hour', '−5 min', '+5 min', '+1 hour'],
    stepLabel: (row: string, s: string) => `${row} time ${s.startsWith('−') ? 'back' : 'forward'} ${s.slice(1)}`,
    presets: { start: '7:50 a.m. to 8:25 a.m.', same: '10:05 a.m. to 10:40 a.m.', noon: '11:25 a.m. to 1:10 p.m.' } as Record<string, string>,
    more: 'Try other times',
    fig: (a: string, b: string, len: string) => `A time number line from ${a} to ${b}: ${len}.`,
  },
  zh: {
    title: '在整时处分段来数',
    start: '开始', end: '结束', rowLabel: (which: string) => `${which}时刻是 `,
    steps: ['−1小时', '−5分', '+5分', '+1小时'],
    stepLabel: (row: string, s: string) => `${row}时刻${s.startsWith('−') ? '往前' : '往后'} ${s.slice(1)}`,
    presets: { start: '上午7时50分～上午8时25分', same: '上午10时5分～上午10时40分', noon: '上午11时25分～下午1时10分' } as Record<string, string>,
    more: '换成别的时刻',
    fig: (a: string, b: string, len: string) => `时间数轴，从${a}到${b}，${len}。`,
  },
};
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const W = 340, H = 132, X0 = 20, X1 = 320, LINE_Y = 86;
// A part narrower than this gets its length one row higher (NARROW_Y), with a short leader down to it.
const NARROW_PX = 40, NARROW_Y = 52;
const halo: CSSProperties = { paintOrder: 'stroke', stroke: 'var(--surface-strong)', strokeWidth: 4, strokeLinejoin: 'round' };
const TONES = ['var(--accent)', 'var(--success)'];

function Timeline() {
  const lang = useLang(), t = T[lang];
  const [times, setTimes] = useState(START);
  const { start, end } = times;
  const { from, to } = axis(start, end), hours = (to - from) / 60;
  const x = (m: number) => X0 + ((m - from) / (to - from)) * (X1 - X0);
  const parts = segments(start, end);
  const every = labelEvery(hours);
  const clampX = (v: number, half: number) => Math.min(W - half, Math.max(half, v));
  const timeLabel = (m: number, y: number, key: string) => {
    const text = clockText(lang, m), half = (lang === 'en' ? 3.4 : 6.5) * text.length;
    return <g key={key}>
      <line x1={x(m)} x2={x(m)} y1={y + 4} y2={LINE_Y - 12} className={`${f.sMuted} ${f.dash}`} strokeWidth={1} />
      <text x={clampX(x(m), half)} y={y} textAnchor="middle" className={f.tText} style={{ ...halo, fontSize: 13, fontWeight: 700 }}>{text}</text>
    </g>;
  };
  const marker = (m: number, key: string) => <path key={key} d={`M${x(m) - 6},${LINE_Y - 13} L${x(m) + 6},${LINE_Y - 13} L${x(m)},${LINE_Y - 1} Z`} className={f.fText} />;

  const ticks = [];
  for (let m = from; m <= to; m += minorTicks(hours) ? 10 : 60) {
    const major = m % 60 === 0;
    ticks.push(<line key={`t${m}`} x1={x(m)} x2={x(m)} y1={LINE_Y} y2={LINE_Y + (major ? 10 : 5)} className={f.sText} strokeWidth={major ? 1.6 : 1} />);
    if (major && ((m - from) / 60) % every === 0)
      ticks.push(<text key={`l${m}`} x={clampX(x(m), 14)} y={LINE_Y + 24} textAnchor="middle" className={f.tText} style={{ fontSize: 12 }}>{hourText(lang, m)}</text>);
  }
  const hasNoon = from <= NOON && NOON <= to;
  const noonHalf = (lang === 'en' ? 3.2 : 6) * noonText(lang).length;

  const row = (which: 'start' | 'end') => (
    <div className={f.row} style={{ alignItems: 'center' }}>
      <span style={{ minWidth: '100%', fontSize: '.95rem' }}>{t.rowLabel(t[which])}<b>{clockText(lang, times[which])}</b></span>
      {moves(which, times).map((v, i) => (
        <button key={i} type="button" className={f.button} disabled={v === null} aria-label={t.stepLabel(t[which], t.steps[i])}
          onClick={() => v !== null && setTimes(old => ({ ...old, [which]: v }))}>{t.steps[i]}</button>
      ))}
    </div>
  );

  return (
    <DemoCard title={t.title}>
      <div className={f.svgWrap}>
        <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={t.fig(clockText(lang, start), clockText(lang, end), lengthText(lang, total(start, end)))}>
          <line x1={X0} x2={X1} y1={LINE_Y} y2={LINE_Y} className={f.sMuted} strokeWidth={2} />
          {parts.map((p, i) => <line key={`s${i}`} x1={x(p.from)} x2={x(p.to)} y1={LINE_Y} y2={LINE_Y} style={{ stroke: TONES[i % 2], strokeWidth: 7 }} />)}
          {ticks}
          {hasNoon && <text x={clampX(x(NOON), noonHalf)} y={LINE_Y + 40} textAnchor="middle" className={f.tAccent} style={{ fontSize: 12, fontWeight: 700 }}>{noonText(lang)}</text>}
          {timeLabel(start, 14, 'a')}{timeLabel(end, 32, 'b')}
          {parts.map((p, i) => {
            const mid = (x(p.from) + x(p.to)) / 2, text = lengthText(lang, p.to - p.from), style = { ...halo, fill: TONES[i % 2], fontSize: 12, fontWeight: 700 };
            if (x(p.to) - x(p.from) >= NARROW_PX) return <text key={`p${i}`} x={mid} y={LINE_Y - 18} textAnchor="middle" style={style}>{text}</text>;
            const half = (lang === 'en' ? 3.4 : 6.5) * text.length;
            return <g key={`p${i}`}>
              <line x1={mid} x2={mid} y1={NARROW_Y + 4} y2={LINE_Y - 14} style={{ stroke: TONES[i % 2], strokeWidth: 1.5 }} />
              <text x={clampX(mid, half)} y={NARROW_Y} textAnchor="middle" style={style}>{text}</text>
            </g>;
          })}
          {marker(start, 'ma')}{marker(end, 'mb')}
        </svg>
      </div>
      <p className={f.readout} aria-live="polite"><span className={f.big}>{equation(lang, start, end)}</span></p>
      {row('start')}
      {row('end')}
      <details className={f.more}>
        <summary>{t.more}</summary>
        <div className={f.row}>
          {PRESETS.map(p => <button key={p.key} type="button" className={f.button} aria-pressed={start === p.start && end === p.end}
            onClick={() => setTimes({ start: p.start, end: p.end })}>{t.presets[p.key]}</button>)}
        </div>
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'timeline': () => <Timeline />,
};
