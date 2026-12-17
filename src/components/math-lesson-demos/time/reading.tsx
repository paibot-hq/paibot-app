import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from 'react';
import { useLocale } from 'use-intl';
import { DemoCard, figureStyles as f } from '../../../tools/ai-ds/demos/shared';
import type { LessonDemos } from '../index';
import { PRESETS, START, dragTo, hourAngle, minuteAngle, reading, step } from './reading-math';

// time/reading's demo. clock-hands (step 2): drag the long hand (it snaps to the minute marks) or use the buttons; the
// short hand follows, and the three lines under the clock read the time.

type Lang = 'ja' | 'en' | 'zh';
type R = ReturnType<typeof reading>;
const T = {
  ja: {
    title: '長い針は目もりを数えて「何分」を読む',
    hour: (r: R) => (r.hour.kind === 'on' ? `短い針：${r.hour.n} を指している → ${r.h} 時` : `短い針：${r.hour.a} と ${r.hour.b} の間 → ${r.h} 時`),
    minute: (r: R) => (r.minute.kind === 'twelve' ? '長い針：12 → 0 分（ちょうど）'
      : r.minute.kind === 'on' ? `長い針：${r.minute.n} を指している → 5 ずつ数えて ${r.m} 分`
      : `長い針：${r.minute.a} と ${r.minute.b} の間 → ${r.minute.base} 分から ${r.minute.past} 目もり進んで ${r.m} 分`),
    time: (r: R) => (r.m === 0 ? `${r.h}時ちょうど（${r.digital}）` : `${r.h}時${r.m}分（${r.digital}）`),
    steps: ['−5分', '−1分', '+1分', '+5分'],
    stepLabel: (s: string) => `長い針を ${s.slice(1)}${s.startsWith('−') ? 'もどす' : '進める'}`,
    presets: { start: '10時20分', half: '6時30分（6時半）', b: '1時45分', c: '12時10分' } as Record<string, string>,
    more: 'ほかの時刻にする',
    hand: '長い針',
    hint: '長い針の先をドラッグして動かします。',
    fig: (r: R) => `時計。${r.h}時${r.m}分を指しています。`,
  },
  en: {
    title: 'The long hand counts tick marks to show the minutes',
    hour: (r: R) => (r.hour.kind === 'on' ? `Short hand: on ${r.hour.n} → ${r.h} o'clock` : `Short hand: between ${r.hour.a} and ${r.hour.b} → the hour is ${r.h}`),
    minute: (r: R) => (r.minute.kind === 'twelve' ? 'Long hand: on 12 → 0 minutes (exactly)'
      : r.minute.kind === 'on' ? `Long hand: on ${r.minute.n} → count by 5s: ${r.m} minutes`
      : `Long hand: between ${r.minute.a} and ${r.minute.b} → ${r.minute.past} ${r.minute.past === 1 ? 'mark' : 'marks'} past ${r.minute.base}: ${r.m} minutes`),
    time: (r: R) => (r.m === 0 ? `${r.h} o'clock (${r.digital})` : `${r.h}:${String(r.m).padStart(2, '0')}`),
    steps: ['−5 min', '−1 min', '+1 min', '+5 min'],
    stepLabel: (s: string) => `Move the long hand ${s.startsWith('−') ? 'back' : 'forward'} ${s.slice(1)}`,
    presets: { start: '10:20', half: '6:30 (half past 6)', b: '1:45', c: '12:10' } as Record<string, string>,
    more: 'Try other times',
    hand: 'Long hand',
    hint: 'Drag the tip of the long hand to move it.',
    fig: (r: R) => `A clock showing ${r.digital}.`,
  },
  zh: {
    title: '分针数小格，读“几分”',
    hour: (r: R) => (r.hour.kind === 'on' ? `时针指着 ${r.hour.n} → ${r.h} 时` : `时针在 ${r.hour.a} 和 ${r.hour.b} 之间 → ${r.h} 时`),
    minute: (r: R) => (r.minute.kind === 'twelve' ? '分针指着 12 → 0 分（整）'
      : r.minute.kind === 'on' ? `分针指着 ${r.minute.n} → 5 个 5 个地数，${r.m} 分`
      : `分针在 ${r.minute.a} 和 ${r.minute.b} 之间 → 从 ${r.minute.base} 分再走 ${r.minute.past} 小格，${r.m} 分`),
    time: (r: R) => (r.m === 0 ? `${r.h}时整（${r.digital}）` : `${r.h}时${r.m}分（${r.digital}）`),
    steps: ['−5分', '−1分', '+1分', '+5分'],
    stepLabel: (s: string) => `分针${s.startsWith('−') ? '往回拨' : '往前拨'} ${s.slice(1)}`,
    presets: { start: '10时20分', half: '6时30分（6时半）', b: '1时45分', c: '12时10分' } as Record<string, string>,
    more: '换成别的时刻',
    hand: '分针',
    hint: '拖动分针的尖端来拨动它。',
    fig: (r: R) => `钟面，指着 ${r.h}时${r.m}分。`,
  },
};
const useLang = (): Lang => { const l = useLocale(); return l === 'en' || l === 'zh' ? l : 'ja'; };

const SIZE = 300, C = 150, R0 = 130, MINUTE_LEN = 116, HOUR_LEN = 70;
const rad = (d: number) => (d * Math.PI) / 180;
const at = (deg: number, r: number) => [C + r * Math.sin(rad(deg)), C - r * Math.cos(rad(deg))] as const;
const halo: CSSProperties = { paintOrder: 'stroke', stroke: 'var(--surface-strong)', strokeWidth: 4, strokeLinejoin: 'round' };

function ClockHands() {
  const lang = useLang(), t = T[lang];
  const [time, setTime] = useState(START);
  const svgRef = useRef<SVGSVGElement>(null);
  const drag = useRef<number | null>(null);
  const onPointerDown = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (!(event.target as Element).closest?.('[data-k]') || event.button) return;
    event.preventDefault();
    drag.current = event.pointerId;
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* not capturable */ }
  };
  const onPointerMove = (event: ReactPointerEvent<SVGSVGElement>) => {
    if (drag.current !== event.pointerId) return;
    const rect = svgRef.current!.getBoundingClientRect(), k = SIZE / (rect.width || SIZE);
    const dx = (event.clientX - rect.left) * k - C, dy = (event.clientY - rect.top) * k - C;
    if (Math.hypot(dx, dy) < 12) return; // too near the middle to tell the direction
    const deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
    setTime(old => dragTo(old, deg));
  };
  const onPointerEnd = () => { drag.current = null; };
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const stop = (event: TouchEvent) => { if ((event.target as Element).closest?.('[data-k]')) event.preventDefault(); };
    svg.addEventListener('touchstart', stop, { passive: false });
    return () => svg.removeEventListener('touchstart', stop);
  }, []);
  const onKey = (event: KeyboardEvent) => {
    const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 5, PageDown: -5 }[event.key];
    if (!d) return;
    event.preventDefault();
    setTime(old => step(old, d));
  };

  const r = reading(time);
  const mTip = at(minuteAngle(time), MINUTE_LEN), hTip = at(hourAngle(time), HOUR_LEN), grip = at(minuteAngle(time), MINUTE_LEN);

  return (
    <DemoCard title={t.title}>
      <div className={f.svgWrap}>
        <svg ref={svgRef} width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} role="group" aria-label={t.fig(r)}
          onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerEnd} onPointerCancel={onPointerEnd} onLostPointerCapture={onPointerEnd}>
          <g aria-hidden="true">
          <circle cx={C} cy={C} r={R0} style={{ fill: 'var(--surface-strong)', stroke: 'var(--text)', strokeWidth: 3 }} />
          {Array.from({ length: 60 }, (_, i) => {
            const major = i % 5 === 0, p = at(i * 6, R0 - (major ? 13 : 7)), q = at(i * 6, R0 - 2);
            return <line key={i} x1={p[0]} y1={p[1]} x2={q[0]} y2={q[1]} className={major ? f.sText : f.sMuted} strokeWidth={major ? 2.4 : 1.2} />;
          })}
          {Array.from({ length: 12 }, (_, i) => {
            const n = i + 1, p = at(n * 30, R0 - 30);
            return <text key={n} x={p[0]} y={p[1] + 7} textAnchor="middle" className={f.tText} style={{ fontSize: 20, fontWeight: 700 }}>{n}</text>;
          })}
          <line x1={C} y1={C} x2={hTip[0]} y2={hTip[1]} style={{ stroke: 'var(--text)', strokeWidth: 8, strokeLinecap: 'round' }} />
          <line x1={C} y1={C} x2={mTip[0]} y2={mTip[1]} style={{ stroke: 'var(--accent)', strokeWidth: 5, strokeLinecap: 'round' }} />
          <circle cx={C} cy={C} r={7} className={f.fText} />
          <circle cx={grip[0]} cy={grip[1]} r={8} style={{ fill: 'none', stroke: 'var(--accent)', strokeWidth: 3 }} />
          <line x1={C} y1={C} x2={mTip[0]} y2={mTip[1]} stroke="transparent" strokeWidth={24} data-k="" className={f.grip} />
          </g>
          <circle cx={grip[0]} cy={grip[1]} r={24} fill="transparent" data-k="" className={f.grip} tabIndex={0} role="slider" aria-label={t.hand}
            aria-valuemin={0} aria-valuemax={59} aria-valuenow={r.m} aria-valuetext={t.time(r)} onKeyDown={onKey} />
        </svg>
      </div>
      <p className={f.readout} aria-live="polite">
        <span className={f.line}>{t.hour(r)}</span>
        <span className={f.line}>{t.minute(r)}</span>
        <span className={f.big}>{t.time(r)}</span>
      </p>
      <div className={f.row} style={{ flexWrap: 'nowrap' }}>
        {[-5, -1, 1, 5].map((d, i) => <button key={d} type="button" className={f.button} style={{ flex: 1 }} aria-label={t.stepLabel(t.steps[i])}
          onClick={() => setTime(old => step(old, d))}>{t.steps[i]}</button>)}
      </div>
      <p className={f.readout}>{t.hint}</p>
      <details className={f.more}>
        <summary>{t.more}</summary>
        <div className={f.row}>
          {PRESETS.map(p => <button key={p.key} type="button" className={f.button} aria-pressed={time === p.t} onClick={() => setTime(p.t)}>{t.presets[p.key]}</button>)}
        </div>
      </details>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'clock-hands': () => <ClockHands />,
};
