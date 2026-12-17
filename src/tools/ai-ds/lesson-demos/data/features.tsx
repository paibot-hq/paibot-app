import { useState, type CSSProperties } from 'react';
import { DemoCard, DemoStepper, figureStyles as f, fmt, useElementWidth, useReducedMotion } from '../../demos/shared';
import type { LessonDemos } from '../index';
import { CLOCK_PRESETS, FEATURES, angleDiff, circleDistance, clockPoint, leakScore, rawDiff } from './features-math';

// data/features' demos. clock-encoding (step 2): two hours on a 24-hour clock (0 at the top, clockwise) and on the number line
// 0-23 (A a filled dot labelled above the line, B a hollow ring labelled below it, so that neighbouring hours stay readable),
// with the raw difference, the angle and the distance between the (sin, cos) points. leak-check (step 3): seven
// candidate features of a churn model switched on and off, with the validation and production accuracies (made up).

function ClockEncoding() {
  const [a, setA] = useState(23);
  const [b, setB] = useState(0);
  const [wrapRef, width] = useElementWidth<HTMLDivElement>();
  const w = Math.max(260, width);
  const size = Math.min(w, 300), R = size / 2 - 34, cx = w / 2, cy = size / 2;
  const lineY = size + 34, padX = 18, bottom = lineY + 58;
  const LX = (h: number) => padX + (h / 23) * (w - 2 * padX);
  const P = (h: number) => { const [s, c] = clockPoint(h); return [cx + R * s, cy - R * c] as const; };
  const [ax, ay] = P(a), [bx, by] = P(b);
  const same = a === b;
  // The short arc from a to b.
  const ccw = (((b - a) % 24) + 24) % 24 > 12;
  const arc = same ? '' : `M${ax.toFixed(1)} ${ay.toFixed(1)} A${R} ${R} 0 0 ${ccw ? 0 : 1} ${bx.toFixed(1)} ${by.toFixed(1)}`;
  const [sa, ca] = clockPoint(a), [sb, cb] = clockPoint(b);
  const label = (h: number, x: number, y: number, name: string) => {
    const [s, c] = clockPoint(h);
    return <text x={x + s * 16} y={y - c * 16 + 4} textAnchor="middle" className={f.tAccent}>{name}</text>;
  };

  return (
    <DemoCard title="2つの時刻を選んで、円の上と数直線の上の離れ方を比べる">
      <div ref={wrapRef} className={f.svgWrap}>
        <svg width={w} height={bottom} viewBox={`0 0 ${w} ${bottom}`} role="img" aria-label="24時間の時計の円と、0から23の数直線に置いた2つの時刻">
          <circle cx={cx} cy={cy} r={R} className={f.sMuted} strokeWidth={1.2} />
          {Array.from({ length: 24 }, (_, h) => {
            const [s, c] = clockPoint(h), major = h % 6 === 0;
            return <g key={h}>
              <line x1={cx + (R - (major ? 8 : 4)) * s} y1={cy - (R - (major ? 8 : 4)) * c} x2={cx + R * s} y2={cy - R * c} className={f.sMuted} />
              {major && <text x={cx + (R - 22) * s} y={cy - (R - 22) * c + 4} textAnchor="middle" className={f.tMuted}>{h}時</text>}
            </g>;
          })}
          {!same && <path d={arc} className={f.sAccent} strokeWidth={4} strokeOpacity={0.45} />}
          {!same && <line x1={ax} y1={ay} x2={bx} y2={by} className={f.sAccent} strokeWidth={2} />}
          <circle cx={ax} cy={ay} r={7} className={f.fAccent} />
          <circle cx={bx} cy={by} r={same ? 4 : 6} fill="var(--surface)" stroke="var(--text)" strokeWidth={2} />
          {label(a, ax, ay, 'A')}
          {!same && <text x={bx + clockPoint(b)[0] * 16} y={by - clockPoint(b)[1] * 16 + 4} textAnchor="middle" className={f.tText}>B</text>}
          <line x1={padX} x2={w - padX} y1={lineY} y2={lineY} className={f.sMuted} />
          {Array.from({ length: 24 }, (_, h) => <line key={`t${h}`} x1={LX(h)} x2={LX(h)} y1={lineY - (h % 6 === 0 ? 6 : 3)} y2={lineY + (h % 6 === 0 ? 6 : 3)} className={f.sMuted} />)}
          {[0, 6, 12, 18, 23].map(h => <text key={`n${h}`} x={LX(h)} y={lineY + 44} textAnchor="middle" className={f.tMuted}>{h}</text>)}
          {!same && <line x1={LX(a)} x2={LX(b)} y1={lineY} y2={lineY} className={f.sAccent} strokeWidth={4} strokeOpacity={0.45} />}
          <circle cx={LX(a)} cy={lineY} r={7} className={f.fAccent} />
          <circle cx={LX(b)} cy={lineY} r={same ? 4 : 6} fill="var(--surface)" stroke="var(--text)" strokeWidth={2} />
          <text x={LX(a)} y={lineY - 12} textAnchor="middle" className={f.tAccent}>A</text>
          {!same && <text x={LX(b)} y={lineY + 24} textAnchor="middle" className={f.tText}>B</text>}
        </svg>
      </div>
      <p className={f.status} data-tone={same ? 'ok' : undefined} aria-live="polite">
        {same ? '同じ時刻です（距離 0）' : `${a}時と${b}時：数のままでは ${rawDiff(a, b)} 離れ、円の上では ${angleDiff(a, b)}° 離れています`}
      </p>
      <div className={f.readout}>
        <div>数のままの差 |A−B|：<b>{rawDiff(a, b)}</b></div>
        <div>角度の差（円の上で短い側）：<b>{angleDiff(a, b)}°</b></div>
        <div>sin・cos の2列での距離 2|sin(π(A−B)/24)|：<b>{fmt(circleDistance(a, b), 3)}</b></div>
        <div>A（塗りの点）= (sin, cos) = ({fmt(sa)}, {fmt(ca)})　B（白抜きの輪）= ({fmt(sb)}, {fmt(cb)})</div>
      </div>
      <div className={f.row}>
        {CLOCK_PRESETS.map(p => <button key={p.label} type="button" className={f.button} aria-pressed={a === p.a && b === p.b}
          onClick={() => { setA(p.a); setB(p.b); }}>{p.label}</button>)}
      </div>
      <DemoStepper label="時刻 A" valueText={`${a}時`} min={0} max={23} step={1} value={a} onChange={setA} />
      <DemoStepper label="時刻 B" valueText={`${b}時`} min={0} max={23} step={1} value={b} onChange={setB} />
    </DemoCard>
  );
}

const featureCard = (on: boolean): CSSProperties => ({
  border: `1px solid ${on ? 'var(--accent)' : 'var(--line)'}`, borderRadius: 8, padding: '.35rem .5rem', display: 'grid', gap: '.2rem',
  background: 'var(--surface)', opacity: on ? 1 : 0.75,
});
const textButton: CSSProperties = {
  flex: '1 1 auto', minHeight: 44, textAlign: 'left', background: 'none', border: 'none', color: 'var(--text)', font: 'inherit',
  fontSize: '.9rem', cursor: 'pointer', padding: 0,
};

function LeakCheck() {
  const [used, setUsed] = useState<Record<string, boolean>>(() => Object.fromEntries(FEATURES.map(x => [x.id, true])));
  const [open, setOpen] = useState<string | null>(null);
  const reduced = useReducedMotion();
  const score = leakScore(used);
  const bar = (label: string, value: number) => <div style={{ display: 'grid', gap: '.15rem' }}>
    <span className={f.readout}>{label}：<b>{value}%</b></span>
    <div style={{ height: 18, borderRadius: 4, background: 'var(--line)', overflow: 'hidden' }}>
      <div style={{ height: '100%', width: `${value}%`, background: 'var(--accent)', transition: reduced ? undefined : 'width .8s ease' }} />
    </div>
  </div>;

  return (
    <DemoCard title="特徴量を1枚ずつ「使う／使わない」に切り替える">
      <p className={f.readout}>来月解約する会員を予測するモデルの、特徴量の候補です。文字を押すと理由が出ます。</p>
      <div style={{ display: 'grid', gap: '.4rem' }}>
        {FEATURES.map(x => <div key={x.id} style={featureCard(used[x.id])}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '.5rem' }}>
            <button type="button" style={textButton} aria-expanded={open === x.id} onClick={() => setOpen(open === x.id ? null : x.id)}>{x.label}</button>
            <button type="button" className={f.button} aria-pressed={used[x.id]} style={{ flex: '0 0 auto' }}
              aria-label={`${x.label}：${used[x.id] ? '使う' : '使わない'}`} onClick={() => setUsed({ ...used, [x.id]: !used[x.id] })}>
              {used[x.id] ? '使う' : '使わない'}
            </button>
          </div>
          {open === x.id && <span className={f.readout}>{x.why}</span>}
        </div>)}
      </div>
      <div aria-live="polite" style={{ display: 'grid', gap: '.5rem' }}>
        {score ? <>
          {bar('検証の正解率', score.valid)}
          {bar('本番で期待できる正解率', score.prod)}
          <p className={f.status} data-tone={score.leak ? 'warn' : 'ok'}>{score.leak ? '予測時点で手に入らない情報が入っている（リーク）' : 'リークなし'}</p>
        </> : <p className={f.status}>特徴量が1つもありません</p>}
      </div>
      <p className={f.readout} style={{ fontSize: '.8rem' }}>正解率は説明用の架空の値です。</p>
    </DemoCard>
  );
}

export const demos: LessonDemos = {
  'clock-encoding': () => <ClockEncoding />,
  'leak-check': () => <LeakCheck />,
};
